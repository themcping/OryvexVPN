// Concurrent Cloudflare & WARP Clean IP Scanner for OryvexVPN.
// Loads official mirrored CIDRs exclusively from Mirror/cloudflare-ip-ranges.json.
import { connect as netConnect } from 'node:net'
import { connect as tlsConnect } from 'node:tls'
import { fetchMirrorJson } from './mirror'
import type { CfScanProgress, CfScanResult } from '../shared/types'

const FALLBACK_CF_CIDRS = [
  '104.16.0.0/13',
  '104.24.0.0/14',
  '172.64.0.0/13',
  '162.159.192.0/24',
  '162.159.193.0/24',
  '162.159.195.0/24',
  '188.114.96.0/24',
  '188.114.97.0/24',
  '188.114.98.0/24',
  '188.114.99.0/24'
]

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
  const hostBits = 32 - prefix
  const size = hostBits >= 20 ? 1 << 20 : 1 << hostBits
  const out = new Set<string>()
  for (let i = 0; i < count * 3 && out.size < count; i++) {
    const offset = Math.max(1, Math.floor(Math.random() * Math.max(2, size - 2)))
    out.add(intToIp((base + offset) >>> 0))
  }
  return [...out]
}

function probeOnce(ip: string, port: number, useTls: boolean, timeoutMs: number): Promise<number | null> {
  return new Promise((resolve) => {
    const start = Date.now()
    let settled = false
    const done = (val: number | null) => {
      if (settled) return
      settled = true
      try { sock.destroy() } catch {}
      resolve(val)
    }
    const sock = useTls
      ? tlsConnect({ host: ip, port, servername: 'speed.cloudflare.com', rejectUnauthorized: false, timeout: timeoutMs }, () => done(Date.now() - start))
      : netConnect({ host: ip, port, timeout: timeoutMs }, () => done(Date.now() - start))
    sock.once('timeout', () => done(null))
    sock.once('error', () => done(null))
  })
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
    const mode = opts.mode || 'cdn'
    const port = opts.port || (mode === 'warp' ? 2408 : 443)
    const maxIps = Math.min(200, Math.max(12, opts.maxIps || 60))
    const concurrency = Math.min(24, Math.max(4, opts.concurrency || 12))
    const timeoutMs = Math.min(5000, Math.max(800, opts.timeoutMs || 1800))
    const useTls = mode === 'cdn' && [443, 2053, 2083, 2087, 2096, 8443].includes(port)

    let cidrs = FALLBACK_CF_CIDRS
    try {
      const data = await fetchMirrorJson<{ ipv4_cidrs?: string[]; warp_cidrs?: string[] }>('cloudflare-ip-ranges.json', 8000)
      if (mode === 'warp' && Array.isArray(data.warp_cidrs) && data.warp_cidrs.length) cidrs = data.warp_cidrs
      else if (Array.isArray(data.ipv4_cidrs) && data.ipv4_cidrs.length) cidrs = data.ipv4_cidrs
    } catch {
      // keep fallback
    }

    const perCidr = Math.max(2, Math.ceil(maxIps / cidrs.length))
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
          const rtt = await probeOnce(ip, port, useTls, timeoutMs)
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
}
