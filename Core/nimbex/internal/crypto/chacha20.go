package crypto

import (
	"crypto/hmac"
	"crypto/rand"
	"crypto/sha256"
	"crypto/subtle"
	"encoding/base64"
	"encoding/binary"
	"encoding/hex"
	"errors"
	"fmt"
	"math/bits"
)

const (
	ProtocolVersion byte = 0x01
	NonceSize            = 12
	TagSize              = 32
	SecretSize           = 32
	MinWireSize          = 1 + NonceSize + TagSize
)

// Cipher implements Encrypt-then-MAC using RFC 8439 ChaCha20 + HMAC-SHA256.
// It is byte-for-byte compatible with server/Code.gs.
type Cipher struct {
	encKey [32]byte
	macKey [32]byte
}

// NewCipher derives domain-separated encryption and MAC keys from a 64-char hex secret.
func NewCipher(secretHex string) (*Cipher, error) {
	secretBytes, err := hex.DecodeString(secretHex)
	if err != nil {
		return nil, fmt.Errorf("invalid hex secret: %w", err)
	}
	if len(secretBytes) != SecretSize {
		return nil, fmt.Errorf("secret must be %d bytes (%d hex chars), got %d bytes", SecretSize, SecretSize*2, len(secretBytes))
	}

	encHash := sha256.New()
	encHash.Write(secretBytes)
	encHash.Write([]byte("nimbex-enc-v1"))

	macHash := sha256.New()
	macHash.Write(secretBytes)
	macHash.Write([]byte("nimbex-mac-v1"))

	c := &Cipher{}
	copy(c.encKey[:], encHash.Sum(nil))
	copy(c.macKey[:], macHash.Sum(nil))
	return c, nil
}

// GenerateSecret returns a cryptographically random 64-character hex secret.
func GenerateSecret() (string, error) {
	buf := make([]byte, SecretSize)
	if _, err := rand.Read(buf); err != nil {
		return "", err
	}
	return hex.EncodeToString(buf), nil
}

// Seal encrypts and authenticates plaintext, returning a base64 envelope.
func (c *Cipher) Seal(plaintext []byte) (string, error) {
	var nonce [NonceSize]byte
	if _, err := rand.Read(nonce[:]); err != nil {
		return "", fmt.Errorf("generate nonce: %w", err)
	}
	return c.SealWithNonce(plaintext, nonce), nil
}

// SealWithNonce encrypts and authenticates plaintext using an explicit 12-byte nonce (used in tests).
func (c *Cipher) SealWithNonce(plaintext []byte, nonce [NonceSize]byte) string {
	ciphertext := ChaCha20XOR(c.encKey, nonce, 1, plaintext)

	wire := make([]byte, 1+NonceSize+len(ciphertext)+TagSize)
	wire[0] = ProtocolVersion
	copy(wire[1:1+NonceSize], nonce[:])
	copy(wire[1+NonceSize:1+NonceSize+len(ciphertext)], ciphertext)

	mac := hmac.New(sha256.New, c.macKey[:])
	mac.Write(wire[:1+NonceSize+len(ciphertext)])
	copy(wire[1+NonceSize+len(ciphertext):], mac.Sum(nil))

	return base64.StdEncoding.EncodeToString(wire)
}

// Open verifies the HMAC-SHA256 tag and decrypts a base64 envelope.
func (c *Cipher) Open(b64Envelope string) ([]byte, error) {
	wire, err := base64.StdEncoding.DecodeString(b64Envelope)
	if err != nil {
		return nil, fmt.Errorf("base64 decode: %w", err)
	}
	if len(wire) < MinWireSize {
		return nil, errors.New("envelope too short")
	}
	if wire[0] != ProtocolVersion {
		return nil, fmt.Errorf("unsupported protocol version: %d", wire[0])
	}

	macOffset := len(wire) - TagSize
	headerAndCipher := wire[:macOffset]
	receivedTag := wire[macOffset:]

	mac := hmac.New(sha256.New, c.macKey[:])
	mac.Write(headerAndCipher)
	expectedTag := mac.Sum(nil)

	if subtle.ConstantTimeCompare(receivedTag, expectedTag) != 1 {
		return nil, errors.New("authentication failed: invalid HMAC tag")
	}

	var nonce [NonceSize]byte
	copy(nonce[:], wire[1:1+NonceSize])
	ciphertext := wire[1+NonceSize : macOffset]

	return ChaCha20XOR(c.encKey, nonce, 1, ciphertext), nil
}

// ChaCha20XOR applies the RFC 8439 ChaCha20 stream cipher to input.
func ChaCha20XOR(key [32]byte, nonce [12]byte, counter uint32, input []byte) []byte {
	out := make([]byte, len(input))
	var block [64]byte
	blkCounter := counter

	for offset := 0; offset < len(input); offset += 64 {
		chacha20Block(key, blkCounter, nonce, &block)
		blkCounter++
		end := offset + 64
		if end > len(input) {
			end = len(input)
		}
		for i := offset; i < end; i++ {
			out[i] = input[i] ^ block[i-offset]
		}
	}
	return out
}

func chacha20Block(key [32]byte, counter uint32, nonce [12]byte, out *[64]byte) {
	var s [16]uint32
	s[0] = 0x61707865
	s[1] = 0x3320646e
	s[2] = 0x79622d32
	s[3] = 0x6b206574
	for i := 0; i < 8; i++ {
		s[4+i] = binary.LittleEndian.Uint32(key[i*4 : i*4+4])
	}
	s[12] = counter
	s[13] = binary.LittleEndian.Uint32(nonce[0:4])
	s[14] = binary.LittleEndian.Uint32(nonce[4:8])
	s[15] = binary.LittleEndian.Uint32(nonce[8:12])

	x := s
	for r := 0; r < 10; r++ {
		// Column rounds
		quarterRound(&x, 0, 4, 8, 12)
		quarterRound(&x, 1, 5, 9, 13)
		quarterRound(&x, 2, 6, 10, 14)
		quarterRound(&x, 3, 7, 11, 15)
		// Diagonal rounds
		quarterRound(&x, 0, 5, 10, 15)
		quarterRound(&x, 1, 6, 11, 12)
		quarterRound(&x, 2, 7, 8, 13)
		quarterRound(&x, 3, 4, 9, 14)
	}

	for i := 0; i < 16; i++ {
		binary.LittleEndian.PutUint32(out[i*4:i*4+4], x[i]+s[i])
	}
}

func quarterRound(x *[16]uint32, a, b, c, d int) {
	x[a] += x[b]
	x[d] = bits.RotateLeft32(x[d]^x[a], 16)
	x[c] += x[d]
	x[b] = bits.RotateLeft32(x[b]^x[c], 12)
	x[a] += x[b]
	x[d] = bits.RotateLeft32(x[d]^x[a], 8)
	x[c] += x[d]
	x[b] = bits.RotateLeft32(x[b]^x[c], 7)
}
