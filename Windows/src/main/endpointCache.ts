// Persistent per-network endpoint cache and 5-lane OryvexVPN Direct coordinator.
// Eliminates blocking endpoint scans by reusing verified healthy endpoints per network/ISP.
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { dirname } from 'node:path'

export type DirectLaneId = 'h2v4' | 'h2v6' | 'h3' | 'xhope' | 'wg_c6'

export interface CachedEndpoint {
  endpoint: string
  lane: string
  pingMs: number
  lastOkMs: number
  successCount: number
  failCount: number
}

export const DEFAULT_ENDPOINT_TTL_HOURS = 24
export const DEFAULT_ANTI_DPI_PROFILE = 'stun-c0'

export const NAT64_PREFIXES: readonly string[] = [
  '64:ff9b::',
  '2606:4700:64::',
  '2001:67c:2b0::',
  '2001:67c:27e4:15::',
  '2a00:1098:2b::',
]

/** Embeds an IPv4 address into a /96 NAT64 IPv6 prefix for XHope transport. */
export function embedNat64(ipv4: string, prefix: string): string | undefined {
  const parts = ipv4.trim().split('.')
  if (parts.length !== 4) return undefined
  const nums = parts.map((p) => Number(p))
  if (nums.some((n) => !Number.isInteger(n) || n < 0 || n > 255)) return undefined
  const hi = ((nums[0] << 8) | nums[1]).toString(16)
  const lo = ((nums[2] << 8) | nums[3]).toString(16)
  const cleanPrefix = prefix.endsWith('::') ? prefix : `${prefix}:`
  return `${cleanPrefix}${hi}:${lo}`
}

/** Generates all 5 NAT64 IPv6 endpoints for a given IPv4:port target. */
export function xhopeEndpoints(ipv4Endpoint: string): string[] {
  const idx = ipv4Endpoint.lastIndexOf(':')
  const host = idx > 0 ? ipv4Endpoint.slice(0, idx) : ipv4Endpoint
  const port = idx > 0 ? ipv4Endpoint.slice(idx + 1) : '2408'
  const out: string[] = []
  for (const pfx of NAT64_PREFIXES) {
    const v6 = embedNat64(host, pfx)
    if (v6) out.push(`[${v6}]:${port}`)
  }
  return out
}

/** Resolves ordered Direct lanes honoring user strategy, IPv6 availability, and anti-DPI preference. */
export function resolveDirectLanes(strategy: string, ipv6Available: boolean): DirectLaneId[] {
  const all: DirectLaneId[] = ipv6Available
    ? ['h2v4', 'h2v6', 'h3', 'xhope', 'wg_c6']
    : ['h2v4', 'h3', 'xhope', 'wg_c6']
  const norm = (strategy || 'auto').trim().toLowerCase() as DirectLaneId | 'auto'
  if (norm === 'auto' || !all.includes(norm as DirectLaneId)) return all
  return [norm as DirectLaneId, ...all.filter((l) => l !== norm)]
}

export class EndpointCacheStore {
  private readonly maxPerNetwork = 16
  private readonly maxNetworks = 24

  constructor(private readonly file: string) {}

  private readAll(): Record<string, CachedEndpoint[]> {
    if (!existsSync(this.file)) return {}
    try {
      const parsed = JSON.parse(readFileSync(this.file, 'utf8'))
      return parsed && typeof parsed === 'object' ? parsed : {}
    } catch {
      return {}
    }
  }

  private writeAll(data: Record<string, CachedEndpoint[]>): void {
    const keys = Object.keys(data)
    if (keys.length > this.maxNetworks) {
      keys
        .sort((a, b) => {
          const maxA = Math.max(0, ...(data[a] || []).map((e) => e.lastOkMs))
          const maxB = Math.max(0, ...(data[b] || []).map((e) => e.lastOkMs))
          return maxB - maxA
        })
        .slice(this.maxNetworks)
        .forEach((k) => delete data[k])
    }
    mkdirSync(dirname(this.file), { recursive: true })
    const tmp = `${this.file}.tmp`
    writeFileSync(tmp, JSON.stringify(data, null, 2), 'utf8')
    renameSync(tmp, this.file)
  }

  bestFor(networkKey: string, ttlHours = DEFAULT_ENDPOINT_TTL_HOURS, limit = 6): CachedEndpoint[] {
    const ttlMs = Math.max(1, ttlHours) * 3600_000
    const now = Date.now()
    const list = this.readAll()[networkKey] || []
    return list
      .filter((e) => now - e.lastOkMs <= ttlMs && e.failCount < 3)
      .sort((a, b) => {
        const scoreA = a.pingMs + a.failCount * 200 - Math.min(a.successCount, 10) * 15
        const scoreB = b.pingMs + b.failCount * 200 - Math.min(b.successCount, 10) * 15
        return scoreA - scoreB
      })
      .slice(0, limit)
  }

  recordSuccess(networkKey: string, endpoint: string, lane: string, pingMs: number): void {
    const ep = endpoint.trim()
    if (!ep) return
    const all = this.readAll()
    const list = all[networkKey] || []
    const existing = list.find((e) => e.endpoint === ep && e.lane.toLowerCase() === lane.toLowerCase())
    const now = Date.now()
    if (existing) {
      existing.lane = lane
      existing.pingMs = Math.max(1, Math.round((existing.pingMs + pingMs) / 2))
      existing.lastOkMs = now
      existing.successCount += 1
      existing.failCount = 0
    } else {
      list.push({
        endpoint: ep,
        lane,
        pingMs: Math.max(1, Math.round(pingMs)),
        lastOkMs: now,
        successCount: 1,
        failCount: 0,
      })
    }
    all[networkKey] = list.sort((a, b) => b.lastOkMs - a.lastOkMs).slice(0, this.maxPerNetwork)
    this.writeAll(all)
  }

  recordFailure(networkKey: string, endpoint: string, lane?: string): void {
    const ep = endpoint.trim()
    if (!ep) return
    const all = this.readAll()
    const list = all[networkKey]
    if (!list) return
    const matches = (e: CachedEndpoint) => e.endpoint === ep && (!lane || e.lane.toLowerCase() === lane.toLowerCase())
    const existing = list.find(matches)
    if (!existing) return
    existing.failCount += 1
    if (existing.failCount >= 3) {
      all[networkKey] = list.filter((e) => !matches(e))
    }
    this.writeAll(all)
  }

  count(networkKey?: string): number {
    const all = this.readAll()
    if (networkKey) return (all[networkKey] || []).length
    return Object.values(all).reduce((sum, list) => sum + list.length, 0)
  }

  clear(): void {
    this.writeAll({})
  }
}
