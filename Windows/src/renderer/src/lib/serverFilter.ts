import type { ServerProfile } from '../../../shared/types'

const INFO_JUNK_RE = /(?:^|\b)(?:co?remaining|remaining|expire[ds]?|expiration|traffic|bandwidth|data\s*left|days?\s*left|status|update\s*sub|subscription\s*info)(?:\b|$)|∞\s*\|\s*∞|📊|🗓|⏳|حجم\s*باقیمانده|روز\s*باقیمانده|ترافیک\s*مصرفی|تاریخ\s*انقضا/i

/**
 * Returns true if a subscription entry is a non-routable info/traffic counter banner
 * (e.g. "coremaining | ∞ | ∞ | 📊") rather than a real proxy server.
 */
export function isInfoDummyServer(s: ServerProfile): boolean {
  if (s.way || s.firefox || s.engine === 'aether' || s.publicConfig) return false
  const name = (s.name || '').trim()
  if (!name) return false
  if (INFO_JUNK_RE.test(name)) return true
  const host = (s.server || '').trim().toLowerCase()
  if ((host === '127.0.0.1' || host === '0.0.0.0' || host === 'localhost') && /\|/.test(name) && /∞|gb|mb|tb|day/i.test(name)) {
    return true
  }
  return false
}

/**
 * Cleans a list of servers for dropdown pickers:
 * - Removes dummy subscription status/traffic counter rows.
 * - Sorts reachable/lowest-ping servers first.
 * - Deduplicates exact (name, host, port, protocol) clones while keeping the best latency.
 */
export function cleanDisplayServers(list: ServerProfile[]): ServerProfile[] {
  const real = list.filter((s) => !isInfoDummyServer(s))
  const sorted = [...real].sort((a, b) => {
    const la = typeof a.latency === 'number' && a.latency > 0 ? a.latency : 999_999
    const lb = typeof b.latency === 'number' && b.latency > 0 ? b.latency : 999_999
    if (la !== lb) return la - lb
    return (a.name || '').localeCompare(b.name || '')
  })

  const seenExact = new Set<string>()
  const seenNameCount = new Map<string, number>()
  const out: ServerProfile[] = []

  for (const s of sorted) {
    const exactKey = `${(s.name || '').trim().toLowerCase()}|${(s.server || '').toLowerCase()}|${s.port || 0}|${s.protocol}`
    if (seenExact.has(exactKey)) continue
    seenExact.add(exactKey)

    const baseName = (s.name || '').trim().toLowerCase()
    const count = (seenNameCount.get(baseName) ?? 0) + 1
    seenNameCount.set(baseName, count)
    // Cap excessive identical-name duplicates in dropdowns to top 3 fastest entries
    if (count > 3) continue
    out.push(s)
  }
  return out
}
