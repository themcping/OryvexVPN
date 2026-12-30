// Exclusive Mirror loader & sync manager for OryvexVPN.
// All server lists, country catalogs, SNI lists, Cloudflare IP ranges, and Discord RPC config
// are loaded from Mirror/ (updated automatically every 6 hours by GitHub Actions),
// with optional user-configured custom Mirror Base URL.

export const ORYVEX_REPO = 'TheMcPing/OryvexVPN'
export const MIRROR_BASE = `https://raw.githubusercontent.com/${ORYVEX_REPO}/main/Mirror`
export const MIRROR_CDN = `https://cdn.jsdelivr.net/gh/${ORYVEX_REPO}@main/Mirror`

const CORE_MIRROR_FILES = [
  'mirror-manifest.json',
  'psiphon-countries.json',
  'lantern-countries.json',
  'lantern-servers.json',
  'opera-servers.json',
  'veepn-servers.json',
  'onevpn-servers.json',
  'vpngate-places.json',
  'warp-countries.json',
  'warp.txt',
  'sni.txt',
  'cloudflare-ip-ranges.json',
  'tor-bridges.json',
  'public-configs.txt',
  'discord-rpc.json'
] as const

let customMirrorBase = ''

export function setCustomMirrorBase(url?: string): void {
  const clean = String(url ?? '').trim().replace(/\/+$/, '')
  customMirrorBase = /^https?:\/\//i.test(clean) ? clean : ''
}

export function getCustomMirrorBase(): string {
  return customMirrorBase
}

export function mirrorUrls(filename: string): string[] {
  const clean = filename.replace(/^\/+/, '')
  const list: string[] = []
  if (customMirrorBase) list.push(`${customMirrorBase}/${clean}`)
  list.push(`${MIRROR_BASE}/${clean}`, `${MIRROR_CDN}/${clean}`)
  return [...new Set(list)]
}

export async function fetchMirrorText(filename: string, timeoutMs = 10_000): Promise<string> {
  let lastErr: unknown
  for (const url of mirrorUrls(filename)) {
    const ac = new AbortController()
    const timer = setTimeout(() => ac.abort(), timeoutMs)
    try {
      const res = await fetch(url, {
        signal: ac.signal,
        headers: { 'User-Agent': 'OryvexVPN/1.0 (+https://github.com/TheMcPing/OryvexVPN)' }
      })
      if (!res.ok) throw new Error(`HTTP ${res.status}`)
      return await res.text()
    } catch (err) {
      lastErr = err
    } finally {
      clearTimeout(timer)
    }
  }
  throw lastErr instanceof Error ? lastErr : new Error(`Failed to fetch Mirror/${filename}`)
}

export async function fetchMirrorJson<T>(filename: string, timeoutMs = 10_000): Promise<T> {
  const txt = await fetchMirrorText(filename, timeoutMs)
  return JSON.parse(txt) as T
}

export interface MirrorSyncResult {
  ok: boolean
  syncedFiles: number
  totalFiles: number
  manifestUpdatedAt?: string
  syncedAt: number
  sourceUsed: string
  error?: string
}

/** Actively syncs and verifies Mirror manifest + core server/country/SNI/bridge lists. */
export async function syncMirrorAll(
  customUrl?: string,
  timeoutMs = 10_000,
  onFile?: (file: string, text: string) => void
): Promise<MirrorSyncResult> {
  if (customUrl !== undefined) setCustomMirrorBase(customUrl)
  let syncedFiles = 0
  let manifestUpdatedAt: string | undefined
  let lastError: string | undefined
  const sourceUsed = customMirrorBase || MIRROR_BASE

  await Promise.all(
    CORE_MIRROR_FILES.map(async (file) => {
      try {
        const text = await fetchMirrorText(file, timeoutMs)
        if (text.trim().length > 0) {
          syncedFiles++
          try {
            onFile?.(file, text)
          } catch {
            // ignore consumer parse errors
          }
          if (file === 'mirror-manifest.json') {
            try {
              const parsed = JSON.parse(text) as { updatedAt?: string; generated_at?: string; updated_at?: string }
              manifestUpdatedAt = parsed.updatedAt ?? parsed.generated_at ?? parsed.updated_at
            } catch {
              // ignore non-JSON manifest
            }
          }
        }
      } catch (err) {
        lastError = err instanceof Error ? err.message : String(err)
      }
    })
  )

  return {
    ok: syncedFiles > 0,
    syncedFiles,
    totalFiles: CORE_MIRROR_FILES.length,
    manifestUpdatedAt,
    syncedAt: Date.now(),
    sourceUsed,
    error: syncedFiles === 0 ? (lastError ?? 'Mirror sync failed') : undefined
  }
}
