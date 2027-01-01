/**
 * OryvexVPN Cloudflared Remote Share AES-256-GCM + Base58 `RS-` Invite Codec
 * & Xray VLESS+WS Host/Guest config builder.
 * Wire-compatible byte-for-byte with OryvexVPN original Dart `RemoteShareCrypto`.
 */
import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto'

export const RS_PREFIX = 'RS-'
const RS_VERSION = 0x01
const RS_KEY = Buffer.from([
  0x4f, 0x72, 0x79, 0x76, 0x65, 0x78, 0x52, 0x65,
  0x6d, 0x6f, 0x74, 0x65, 0x53, 0x68, 0x61, 0x72,
  0x65, 0x2d, 0x41, 0x45, 0x53, 0x32, 0x35, 0x36,
  0x47, 0x43, 0x4d, 0x2d, 0x76, 0x31, 0x21, 0x9a
])
const RS_AAD = Buffer.from('oryvex-rs-v1', 'utf8')
const B58_ALPHABET = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz'

export interface RemoteShareInvitePayload {
  subdomain: string
  uuid: string
  path: string
  fullHost: string
}

export function normalizeSubdomain(hostOrSub: string): string {
  const clean = hostOrSub
    .trim()
    .replace(/^https?:\/\//i, '')
    .split('/')[0]
    .toLowerCase()
  return clean.endsWith('.trycloudflare.com') ? clean.slice(0, -'.trycloudflare.com'.length) : clean
}

export function base58Encode(bytes: Buffer): string {
  let num = 0n
  for (const b of bytes) num = (num << 8n) | BigInt(b)
  let out = ''
  while (num > 0n) {
    const rem = Number(num % 58n)
    out = B58_ALPHABET[rem] + out
    num /= 58n
  }
  for (const b of bytes) {
    if (b === 0) out = '1' + out
    else break
  }
  return out || '1'
}

export function base58Decode(str: string): Buffer {
  let num = 0n
  for (const ch of str) {
    const idx = B58_ALPHABET.indexOf(ch)
    if (idx < 0) throw new Error(`Invalid Base58 character: ${ch}`)
    num = num * 58n + BigInt(idx)
  }
  const bytes: number[] = []
  while (num > 0n) {
    bytes.push(Number(num & 0xffn))
    num >>= 8n
  }
  bytes.reverse()
  let leadingZeros = 0
  for (const ch of str) {
    if (ch === '1') leadingZeros++
    else break
  }
  return Buffer.concat([Buffer.alloc(leadingZeros, 0), Buffer.from(bytes)])
}

function uuidToBytes(uuid: string): Buffer {
  const hex = uuid.replace(/-/g, '').trim().toLowerCase()
  if (!/^[0-9a-f]{32}$/.test(hex)) throw new Error('Invalid UUID format')
  return Buffer.from(hex, 'hex')
}

function bytesToUuid(buf: Buffer): string {
  const hex = buf.toString('hex')
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20, 32)}`
}

export function encodeRsInvite(subdomain: string, uuid: string, wsPath: string): string {
  const sub = normalizeSubdomain(subdomain)
  const path = wsPath.startsWith('/') ? wsPath : `/${wsPath}`
  const subBuf = Buffer.from(sub, 'utf8')
  const uuidBuf = uuidToBytes(uuid)
  const pathBuf = Buffer.from(path, 'utf8')
  if (subBuf.length === 0 || subBuf.length > 255) throw new Error('Invalid subdomain length')
  if (pathBuf.length === 0 || pathBuf.length > 255) throw new Error('Invalid WebSocket path length')

  const plaintext = Buffer.concat([
    Buffer.from([RS_VERSION, subBuf.length]),
    subBuf,
    uuidBuf,
    Buffer.from([pathBuf.length]),
    pathBuf
  ])

  const nonce = randomBytes(12)
  const cipher = createCipheriv('aes-256-gcm', RS_KEY, nonce)
  cipher.setAAD(RS_AAD)
  const encrypted = Buffer.concat([cipher.update(plaintext), cipher.final()])
  const tag = cipher.getAuthTag()
  const envelope = Buffer.concat([nonce, encrypted, tag])
  return RS_PREFIX + base58Encode(envelope)
}

export function decodeRsInvite(code: string): RemoteShareInvitePayload {
  const trimmed = code.trim()
  if (!trimmed.toUpperCase().startsWith(RS_PREFIX)) {
    throw new Error('Invite code must start with RS-')
  }
  const body = trimmed.slice(RS_PREFIX.length).trim()
  let envelope: Buffer
  try {
    envelope = base58Decode(body)
  } catch {
    envelope = Buffer.from(body, 'base64url')
  }
  if (envelope.length < 12 + 16 + 20) throw new Error('Invite code payload too short')

  const nonce = envelope.subarray(0, 12)
  const tag = envelope.subarray(envelope.length - 16)
  const ciphertext = envelope.subarray(12, envelope.length - 16)

  const decipher = createDecipheriv('aes-256-gcm', RS_KEY, nonce)
  decipher.setAAD(RS_AAD)
  decipher.setAuthTag(tag)
  const plain = Buffer.concat([decipher.update(ciphertext), decipher.final()])

  if (plain[0] !== RS_VERSION) throw new Error(`Unsupported RS invite version: ${plain[0]}`)
  let off = 1
  const subLen = plain[off++]
  const subdomain = plain.subarray(off, off + subLen).toString('utf8')
  off += subLen
  const uuid = bytesToUuid(plain.subarray(off, off + 16))
  off += 16
  const pathLen = plain[off++]
  const path = plain.subarray(off, off + pathLen).toString('utf8')
  return {
    subdomain,
    uuid,
    path: path.startsWith('/') ? path : `/${path}`,
    fullHost: `${subdomain}.trycloudflare.com`
  }
}

/** Build a ready-to-connect VLESS+WS+TLS URI for Guest mode (with optional Cloudflare Clean IP). */
export function buildGuestVlessUri(invite: RemoteShareInvitePayload, cleanIp?: string, cleanPort = 443): string {
  const target = (cleanIp || '').trim() || invite.fullHost
  const port = (cleanIp || '').trim() ? Math.min(65535, Math.max(1, cleanPort || 443)) : 443
  const nonTlsPorts = new Set([80, 8080, 8880, 2052, 2082, 2086, 2095])
  const security = (cleanIp || '').trim() && nonTlsPorts.has(port) ? 'none' : 'tls'
  const params = new URLSearchParams({
    encryption: 'none',
    security,
    type: 'ws',
    host: invite.fullHost,
    path: invite.path
  })
  if (security === 'tls') {
    params.set('sni', invite.fullHost)
    params.set('alpn', 'http/1.1')
    params.set('fp', 'chrome')
  }
  const label = encodeURIComponent(`OryvexVPN Remote Share (${invite.subdomain.slice(0, 8)})`)
  return `vless://${invite.uuid}@${target}:${port}?${params.toString()}#${label}`
}

/** Build zero-loop Host-side Xray VLESS+WS inbound -> Active VPN SOCKS5 outbound JSON config. */
export function buildHostXrayConfig(opts: {
  xrayPort: number
  uuid: string
  wsPath: string
  activeVpnPort: number
  udpForwarding?: boolean
}) {
  const normalizedPath = opts.wsPath.startsWith('/') ? opts.wsPath : `/${opts.wsPath}`
  return {
    log: { loglevel: 'warning' },
    inbounds: [
      {
        tag: 'rs-vless-in',
        listen: '127.0.0.1',
        port: opts.xrayPort,
        protocol: 'vless',
        settings: {
          clients: [{ id: opts.uuid }],
          decryption: 'none'
        },
        streamSettings: {
          network: 'ws',
          security: 'none',
          wsSettings: { path: normalizedPath }
        },
        sniffing: { enabled: true, destOverride: ['http', 'tls', 'quic'] }
      }
    ],
    outbounds: [
      {
        tag: 'active-vpn',
        protocol: 'socks',
        settings: { servers: [{ address: '127.0.0.1', port: opts.activeVpnPort }] }
      },
      { tag: 'block', protocol: 'blackhole' }
    ],
    routing: {
      domainStrategy: 'AsIs',
      rules: [
        {
          type: 'field',
          inboundTag: ['rs-vless-in'],
          ip: ['10.0.0.0/8', '127.0.0.0/8', '169.254.0.0/16', '172.16.0.0/12', '192.168.0.0/16', '::1/128', 'fc00::/7', 'fe80::/10'],
          outboundTag: 'block'
        },
        ...(opts.udpForwarding === false
          ? [{ type: 'field', inboundTag: ['rs-vless-in'], network: 'udp', outboundTag: 'block' }]
          : []),
        { type: 'field', inboundTag: ['rs-vless-in'], outboundTag: 'active-vpn' }
      ]
    }
  }
}

export const encodeRemoteShareCode = encodeRsInvite
export const decodeRemoteShareCode = decodeRsInvite
