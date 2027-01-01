package crypto

import (
	"bytes"
	"encoding/hex"
	"testing"
)

// TestChaCha20RFC8439Vector verifies ChaCha20XOR against RFC 8439 Section 2.4.2.
func TestChaCha20RFC8439Vector(t *testing.T) {
	keyHex := "000102030405060708090a0b0c0d0e0f101112131415161718191a1b1c1d1e1f"
	nonceHex := "000000000000004a00000000"
	plaintext := []byte("Ladies and Gentlemen of the class of '99: If I could offer you only one tip for the future, sunscreen would be it.")
	expectedHex := "6e2e359a2568f98041ba0728dd0d6981" +
		"e97e7aec1d4360c20a27afccfd9fae0b" +
		"f91b65c5524733ab8f593dabcd62b357" +
		"1639d624e65152ab8f530c359f0861d8" +
		"07ca0dbf500d6a6156a38e088a22b65e" +
		"52bc514d16ccf806818ce91ab7793736" +
		"5af90bbf74a35be6b40b8eedf2785e42" +
		"874d"

	keySlice, _ := hex.DecodeString(keyHex)
	nonceSlice, _ := hex.DecodeString(nonceHex)
	expected, _ := hex.DecodeString(expectedHex)

	var key [32]byte
	var nonce [12]byte
	copy(key[:], keySlice)
	copy(nonce[:], nonceSlice)

	got := ChaCha20XOR(key, nonce, 1, plaintext)
	if !bytes.Equal(got, expected) {
		t.Fatalf("RFC 8439 vector mismatch:\n got: %x\nwant: %x", got, expected)
	}
}

func TestSealAndOpenRoundTrip(t *testing.T) {
	secret, err := GenerateSecret()
	if err != nil {
		t.Fatalf("GenerateSecret: %v", err)
	}

	c, err := NewCipher(secret)
	if err != nil {
		t.Fatalf("NewCipher: %v", err)
	}

	msg := []byte(`{"action":"ping","ts":1767222000}`)
	env, err := c.Seal(msg)
	if err != nil {
		t.Fatalf("Seal: %v", err)
	}

	dec, err := c.Open(env)
	if err != nil {
		t.Fatalf("Open: %v", err)
	}
	if !bytes.Equal(dec, msg) {
		t.Fatalf("plaintext mismatch: got %q want %q", dec, msg)
	}

	// Tamper detection
	tampered := env[:len(env)-2] + "AA"
	if tampered == env {
		tampered = env[:len(env)-2] + "BB"
	}
	if _, err := c.Open(tampered); err == nil {
		t.Fatal("expected authentication error on tampered envelope, got nil")
	}
}
