// Exclusive Mirror loader for OryvexVPN.
// All server lists, country catalogs, SNI lists, Cloudflare IP ranges, and Discord RPC config
// are loaded ONLY from https://raw.githubusercontent.com/TheMcPing/OryvexVPN/main/Mirror/
// (updated automatically every 6 hours by GitHub Actions).

export const ORYVEX_REPO = 'TheMcPing/OryvexVPN'
export const MIRROR_BASE = `https://raw.githubusercontent.com/${ORYVEX_REPO}/main/Mirror`
export const MIRROR_CDN = `https://cdn.jsdelivr.net/gh/${ORYVEX_REPO}@main/Mirror`

export function mirrorUrls(filename: string): string[] {
  const clean = filename.replace(/^\/+/, '')
  return [`${MIRROR_BASE}/${clean}`, `${MIRROR_CDN}/${clean}`]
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
