// High-concurrency, fast-fail Cloudflare CDN & WARP Clean IP Scanner for OryvexVPN.
// Features:
// - Fixed worker pool (default 24 on desktop) with non-blocking async probes
// - Two-stage probe: fast-fail single probe; 2nd probe ONLY on responsive IPs
// - Smart interleaved CIDR sampling + Early-Stop once N healthy low-ping IPs are found
// - Instant zero-leak cancellation (destroys all in-flight TCP/UDP sockets immediately)
import { createSocket, type Socket as UdpSocket } from 'node:dgram'
import { connect as netConnect, type Socket as TcpSocket } from 'node:net'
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
  '162.159.199.0/24',
  '188.114.96.0/24',
  '188.114.97.0/24',
  '188.114.98.0/24',
  '188.114.99.0/24'
]

// RFC 5389 STUN Binding Request (20 bytes)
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

function smartSample(cidrs: string[], maxIps: number): string[] {
  const shuffled = [...cidrs].sort(() => Math.random() - 0.5)
  const perCidr = Math.max(2, Math.ceil(maxIps / Math.max(1, Math.min(shuffled.length, 16))))
  const buckets = shuffled.map((c) => sampleFromCidr(c, perCidr))
  const out: string[] = []
  const seen = new Set<string>()
  let idx = 0
  while (out.length < maxIps) {
    let added = false
    for (const b of buckets) {
      if (idx < b.length && out.length < maxIps) {
        const ip = b[idx]
        if (!seen.has(ip)) {
          seen.add(ip)
          out.push(ip)
          added = true
        }
      }
    }
    if (!added) break
    idx++
  }
  return out
}

export class CloudflareScanner {
  private aborted = false
  private running = false
  private activeTcp = new Set<TcpSocket>()
  private activeUdp = new Set<UdpSocket>()

  stop(): void {
    this.aborted = true
    for (const s of this.activeTcp) {
      try { s.destroy() } catch {}
    }
    this.activeTcp.clear()
    for (const u of this.activeUdp) {
      try { u.close() } catch {}
    }
    this.activeUdp.clear()
  }

  isRunning(): boolean {
    return this.running
  }

  private probeTcp(ip: string, port: number, timeoutMs: number): Promise<number | null> {
    if (this.aborted) return Promise.resolve(null)
    return new Promise((resolve) => {
      const start = Date.now()
      let settled = false
      const sock = netConnect({ host: ip, port })
      this.activeTcp.add(sock)
      const done = (val: number | null) => {
        if (settled) return
        settled = true
        clearTimeout(timer)
        this.activeTcp.delete(sock)
        try { sock.destroy() } catch {}
        resolve(val)
      }
      const timer = setTimeout(() => done(null), timeoutMs)
      sock.once('connect', () => done(Math.max(1, Date.now() - start)))
      sock.once('error', () => done(null))
      sock.once('close', () => done(null))
    })
  }

  private probeUdp(ip: string, port: number, timeoutMs: number): Promise<number | null> {
    if (this.aborted) return Promise.resolve(null)
    return new Promise((resolve) => {
      const start = Date.now()
      let settled = false
      const sock = createSocket('udp4')
      this.activeUdp.add(sock)
      const done = (val: number | null) => {
        if (settled) return
        settled = true
        clearTimeout(timer)
        this.activeUdp.delete(sock)
        try { sock.close() } catch {}
        resolve(val)
      }
      const timer = setTimeout(() => done(null), timeoutMs)
      sock.once('message', () => done(Math.max(1, Date.now() - start)))
      sock.once('error', () => done(null))
      sock.once('close', () => done(null))
      try {
        sock.send(STUN_PROBE, port, ip, (err) => {
          if (err) done(null)
        })
      } catch {
        done(null)
      }
    })
  }

  private async probeEndpoint(ip: string, port: number, mode: 'cdn' | 'warp', timeoutMs: number): Promise<number | null> {
    if (this.aborted) return null
    if (mode === 'warp') {
      // Fast-fail TCP 443 edge RTT first (MASQUE H2), then short UDP fallback
      const tcpRtt = await this.probeTcp(ip, 443, timeoutMs)
      if (tcpRtt !== null) return tcpRtt
      if (this.aborted) return null
      return await this.probeUdp(ip, port, Math.max(300, Math.round(timeoutMs * 0.7)))
    }
    return await this.probeTcp(ip, port, timeoutMs)
  }

  async scan(
    opts: {
      mode: 'cdn' | 'warp'
      port?: number
      maxIps?: number
      concurrency?: number
      timeoutMs?: number
      earlyStopCount?: number
      maxPingMs?: number
    },
    onProgress: (p: CfScanProgress) => void
  ): Promise<CfScanResult[]> {
    this.stop()
    this.aborted = false
    this.running = true
    const mode = opts.mode || 'warp'
    const port = opts.port || (mode === 'warp' ? 2408 : 443)
    const maxIps = Math.min(200, Math.max(16, opts.maxIps || 60))
    const concurrency = Math.min(48, Math.max(4, opts.concurrency || 24))
    const timeoutMs = Math.min(2500, Math.max(350, opts.timeoutMs || 800))
    const earlyStopCount = Math.min(15, Math.max(2, opts.earlyStopCount || 5))
    const maxPingMs = Math.min(600, Math.max(100, opts.maxPingMs || 260))

    let cidrs = mode === 'warp' ? [...CURATED_WARP_CIDRS] : [...CURATED_CDN_CIDRS]
    try {
      const data = await fetchMirrorJson<{ ipv4_cidrs?: string[]; warp_cidrs?: string[] }>('cloudflare-ip-ranges.json', 2500)
      if (mode === 'warp' && Array.isArray(data.warp_cidrs) && data.warp_cidrs.length) {
        cidrs = [...new Set([...CURATED_WARP_CIDRS, ...data.warp_cidrs])]
      } else if (mode === 'cdn' && Array.isArray(data.ipv4_cidrs) && data.ipv4_cidrs.length) {
        cidrs = [...new Set([...CURATED_CDN_CIDRS, ...data.ipv4_cidrs])]
      }
    } catch {
      // keep curated ranges
    }

    const pool = smartSample(cidrs, maxIps)
    const results: CfScanResult[] = []
    let tested = 0
    let healthyCount = 0
    let earlyStopped = false
    let idx = 0
    let lastEmit = 0

    const emit = (force = false, runningState = true) => {
      const now = Date.now()
      if (!force && now - lastEmit < 100) return
      lastEmit = now
      onProgress({
        running: runningState,
        tested,
        total: pool.length,
        found: results.length,
        earlyStopped,
        results: results.slice(0, 25)
      })
    }

    emit(true, true)

    const worker = async () => {
      while (!this.aborted && !earlyStopped) {
        const cur = idx++
        if (cur >= pool.length) break
        const ip = pool[cur]
        // Stage 1: Fast-fail single probe. Skip 2nd probe if dead/filtered.
        const first = await this.probeEndpoint(ip, port, mode, timeoutMs)
        if (first !== null && !this.aborted && !earlyStopped) {
          // Stage 2: Measure stability & jitter only on responsive endpoints
          const second = await this.probeEndpoint(ip, port, mode, timeoutMs)
          const avg = second !== null ? Math.round((first + second) / 2) : first
          const jitter = second !== null ? Math.abs(second - first) : 0
          const loss = second !== null ? 0 : 50
          results.push({ ip, port, rttMs: avg, jitterMs: jitter, lossPct: loss, mode })
          results.sort((a, b) => a.lossPct - b.lossPct || a.rttMs - b.rttMs || a.jitterMs - b.jitterMs)
          if (loss === 0 && avg <= maxPingMs) {
            healthyCount++
            if (healthyCount >= earlyStopCount) {
              earlyStopped = true
            }
          }
        }
        tested++
        emit(earlyStopped || tested === pool.length, true)
      }
    }

    try {
      await Promise.all(Array.from({ length: Math.min(concurrency, pool.length) }, () => worker()))
    } finally {
      this.running = false
      // Destroy any straggling sockets when early-stopped
      if (earlyStopped || this.aborted) {
        for (const s of this.activeTcp) { try { s.destroy() } catch {} }
        this.activeTcp.clear()
        for (const u of this.activeUdp) { try { u.close() } catch {} }
        this.activeUdp.clear()
      }
    }

    emit(true, false)
    return results.slice(0, 25)
  }

  /**
   * Lightweight parallel fallback scan triggered ONLY on Connect when the active/cached
   * WARP endpoint fails, times out, or carries no traffic.
   */
  async quickFallbackScan(mode: 'cdn' | 'warp' = 'warp', port = 2408): Promise<CfScanResult | null> {
    try {
      const results = await this.scan(
        { mode, port, maxIps: 20, concurrency: 12, timeoutMs: 750, earlyStopCount: 2, maxPingMs: 220 },
        () => {}
      )
      return results.length > 0 ? results[0] : null
    } catch {
      return null
    }
  }
}
