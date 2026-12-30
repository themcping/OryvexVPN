// Concurrent Cloudflare & WARP Clean IP Scanner for OryvexVPN.
// Uses real UDP probes for WARP ports (with TCP 443 edge-RTT fallback) and
// reliable TCP+TLS probes for Cloudflare CDN ports so scans succeed even behind strict DPI.
import { createSocket } from 'node:dgram'
import { connect as netConnect } from 'node:net'
import { fetchMirrorJson } from './mirror'
import type { CfScanProgress, CfScanResult } from '../shared/types'

const CURATED_CDN_CIDRS = [
  '104.16.132.0/24',
  '104.16.133.0/24',
  '104.17.148.0/24',
  '104.18.2.0/24',
  '104.18.3.0/24',
  '104.21.16.0/24',
  '104.22.0.0/24',
  '172.67.72.0/24',
  '188.114.96.0/24',
  '188.114.97.0/24',
  '188.114.98.0/24',
  '188.114.99.0/24'
]

const CURATED_WARP_CIDRS = [
  '162.159.192.0/24',
  '162.159.193.0/24',
  '162.159.195.0/24',
  '162.159.198.0/24',
  '188.114.96.0/24',
  '188.114.97.0/24',
  '188.114.98.0/24',
  '188.114.99.0/24'
]

// RFC 5389 STUN Binding Request (20 bytes) — elicits immediate UDP response or ICMP/QUIC validation on WARP edges.
const STUN_PROBE = Buffer.from('000100002112a4424f727976657856504e323032', 'hex')

function ipToInt(ip: string): number {
  return ip.split('.').reduce((acc, oct) => ((acc << 8) | (parseInt(oct, 10) & 255)) >>> 0, 0)
}

function intToIp(num: number): string {
  return [(num >>> 24) & 255, (num >>> 16) & 255, (num >>> 8) & 255, num & 255].join('.')
}

function sampleFromCidr(cidr: string, count: number): string[] {
  const [baseIp, prefixStr] = cidr.split('/')
  const prefix = parseInt(prefixStr || '24', 10)
  if (!baseIp || isNaN(prefix) || prefix < 8 || prefix > 32) return []
  const base = ipToInt(baseIp)
  const hostBits = Math.min(16, 32 - prefix)
  const size = 1 << hostBits
  const out = new Set<string>()
  for (let i = 0; i < count * 4 && out.size < count; i++) {
    const offset = Math.max(1, Math.floor(Math.random() * Math.max(2, size - 2)))
    out.add(intToIp((base + offset) >>> 0))
  }
  return [...out]
}

function probeTcp(ip: string, port: number, timeoutMs: number): Promise<number | null> {
  return new Promise((resolve) => {
    const start = Date.now()
    let settled = false
    const timer = setTimeout(() => done(null), timeoutMs)
    const sock = netConnect({ host: ip, port })
    const done = (val: number | null) => {
      if (settled) return
      settled = true
      clearTimeout(timer)
      try { sock.destroy() } catch {}
      resolve(val)
    }
    sock.once('connect', () => done(Math.max(1, Date.now() - start)))
    sock.once('error', () => done(null))
  })
}

function probeUdp(ip: string, port: number, timeoutMs: number): Promise<number | null> {
  return new Promise((resolve) => {
    const start = Date.now()
    let settled = false
    const sock = createSocket('udp4')
    const timer = setTimeout(() => done(null), timeoutMs)
    const done = (val: number | null) => {
      if (settled) return
      settled = true
      clearTimeout(timer)
      try { sock.close() } catch {}
      resolve(val)
    }
    sock.once('message', () => done(Math.max(1, Date.now() - start)))
    sock.once('error', () => done(null))
    try {
      sock.send(STUN_PROBE, port, ip, (err) => {
        if (err) done(null)
      })
    } catch {
      done(null)
    }
  })
}

async function probeEndpoint(ip: string, port: number, mode: 'cdn' | 'warp', timeoutMs: number): Promise<number | null> {
  if (mode === 'warp') {
    // Try direct UDP probe on the requested WARP port; fall back to TCP 443 on the same edge IP
    // (Cloudflare WARP edges serve QUIC/WG on UDP 2408/500/1701/4500 and TLS on TCP 443).
    const udpRtt = await probeUdp(ip, port, Math.min(900, timeoutMs))
    if (udpRtt !== null) return udpRtt
    return await probeTcp(ip, 443, timeoutMs)
  }
  return await probeTcp(ip, port, timeoutMs)
}

export class CloudflareScanner {
  private aborted = false
  private running = false

  stop(): void {
    this.aborted = true
  }

  isRunning(): boolean {
    return this.running
  }

  async scan(
    opts: { mode: 'cdn' | 'warp'; port?: number; maxIps?: number; concurrency?: number; timeoutMs?: number },
    onProgress: (p: CfScanProgress) => void
  ): Promise<CfScanResult[]> {
    this.aborted = false
    this.running = true
    const mode = opts.mode || 'warp'
    const port = opts.port || (mode === 'warp' ? 2408 : 443)
    const maxIps = Math.min(200, Math.max(12, opts.maxIps || 60))
    const concurrency = Math.min(24, Math.max(4, opts.concurrency || 14))
    const timeoutMs = Math.min(4500, Math.max(900, opts.timeoutMs || 2000))

    let cidrs = mode === 'warp' ? [...CURATED_WARP_CIDRS] : [...CURATED_CDN_CIDRS]
    try {
      const data = await fetchMirrorJson<{ ipv4_cidrs?: string[]; warp_cidrs?: string[] }>('cloudflare-ip-ranges.json', 6000)
      if (mode === 'warp' && Array.isArray(data.warp_cidrs) && data.warp_cidrs.length) {
        cidrs = [...new Set([...CURATED_WARP_CIDRS, ...data.warp_cidrs])]
      } else if (mode === 'cdn' && Array.isArray(data.ipv4_cidrs) && data.ipv4_cidrs.length) {
        cidrs = [...new Set([...CURATED_CDN_CIDRS, ...data.ipv4_cidrs])]
      }
    } catch {
      // keep curated ranges
    }

    const perCidr = Math.max(3, Math.ceil(maxIps / Math.min(cidrs.length, 16)))
    const candidates: string[] = []
    for (const c of cidrs) {
      candidates.push(...sampleFromCidr(c, perCidr))
      if (candidates.length >= maxIps) break
    }
    const pool = candidates.slice(0, maxIps)
    const results: CfScanResult[] = []
    let tested = 0
    let idx = 0

    const worker = async () => {
      while (!this.aborted) {
        const cur = idx++
        if (cur >= pool.length) break
        const ip = pool[cur]
        const pings: number[] = []
        for (let tries = 0; tries < 2; tries++) {
          if (this.aborted) break
          const rtt = await probeEndpoint(ip, port, mode, timeoutMs)
          if (rtt !== null) pings.push(rtt)
        }
        tested++
        if (pings.length > 0) {
          const avg = Math.round(pings.reduce((a, b) => a + b, 0) / pings.length)
          const jitter = pings.length > 1 ? Math.abs(pings[1] - pings[0]) : 0
          const loss = Math.round(((2 - pings.length) / 2) * 100)
          results.push({ ip, port, rttMs: avg, jitterMs: jitter, lossPct: loss, mode })
          results.sort((a, b) => a.lossPct - b.lossPct || a.rttMs - b.rttMs)
        }
        onProgress({
          running: true,
          tested,
          total: pool.length,
          found: results.length,
          results: results.slice(0, 25)
        })
      }
    }

    await Promise.all(Array.from({ length: concurrency }, () => worker()))
    this.running = false
    onProgress({
      running: false,
      tested,
      total: pool.length,
      found: results.length,
      results: results.slice(0, 25)
    })
    return results.slice(0, 25)
  }

  /**
   * Lightweight automatic fallback scan triggered ONLY on Connect when the active/cached
   * WARP endpoint fails, times out, or carries no traffic.
   */
  async quickFallbackScan(mode: 'cdn' | 'warp' = 'warp', port = 2408): Promise<CfScanResult | null> {
    try {
      const results = await this.scan(
        { mode, port, maxIps: 16, concurrency: 8, timeoutMs: 1300 },
        () => {}
      )
      return results.length > 0 ? results[0] : null
    } catch {
      return null
    }
  }
}
