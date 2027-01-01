// Exclusive Mirror loader & sync manager for OryvexVPN.
// All server lists, country catalogs, SNI lists, Cloudflare IP ranges, Tor bridges/countries,
// and Discord RPC config are loaded from Mirror/ with multi-CDN fallback and Electron net.fetch
// proxy awareness so syncing works reliably both directly and over an active VPN tunnel.

export const ORYVEX_REPO = 'TheMcPing/OryvexVPN'
export const MIRROR_BASE = `https://raw.githubusercontent.com/${ORYVEX_REPO}/main/Mirror`
export const MIRROR_CDN = `https://cdn.jsdelivr.net/gh/${ORYVEX_REPO}@main/Mirror`
export const MIRROR_CDN_FASTLY = `https://fastly.jsdelivr.net/gh/${ORYVEX_REPO}@main/Mirror`
export const MIRROR_CDN_GCORE = `https://gcore.jsdelivr.net/gh/${ORYVEX_REPO}@main/Mirror`
export const MIRROR_CDN_CF = `https://testingcf.jsdelivr.net/gh/${ORYVEX_REPO}@main/Mirror`

const CORE_MIRROR_FILES = [
  'mirror-manifest.json',
  'app-config.json',
  'psiphon-countries.json',
  'lantern-countries.json',
  'lantern-servers.json',
  'veepn-servers.json',
  'onevpn-servers.json',
  'vpngate-places.json',
  'warp-countries.json',
  'warp.txt',
  'sni.txt',
  'cloudflare-ip-ranges.json',
  'tor-bridges.json',
  'tor-bridges.txt',
  'tor-countries.json',
  'public-configs.txt',
  'discord-rpc.json'
] as const

let customMirrorBase = ''

export interface AppMirrorConfig {
  telegram: { channelUrl: string; handle: string; displayHost: string }
  updates: { githubRepo: string; releasesApiUrl: string; releasesListApiUrl: string; releasesPageUrl: string; customManifestUrl: string }
  diagnostics: { defaultTestUrl: string; fallbackTestUrls: string[]; realConnectivityUrls: string[] }
  links: { repoUrl: string; issuesUrl: string }
}

const DEFAULT_APP_MIRROR_CONFIG: AppMirrorConfig = {
  telegram: {
    channelUrl: 'https://t.me/oryvexprojects',
    handle: '@oryvexprojects',
    displayHost: 't.me/oryvexprojects'
  },
  updates: {
    githubRepo: ORYVEX_REPO,
    releasesApiUrl: `https://api.github.com/repos/${ORYVEX_REPO}/releases/latest`,
    releasesListApiUrl: `https://api.github.com/repos/${ORYVEX_REPO}/releases?per_page=5`,
    releasesPageUrl: `https://github.com/${ORYVEX_REPO}/releases`,
    customManifestUrl: ''
  },
  diagnostics: {
    defaultTestUrl: 'https://www.gstatic.com/generate_204',
    fallbackTestUrls: ['https://cp.cloudflare.com/generate_204', 'https://connectivitycheck.gstatic.com/generate_204'],
    realConnectivityUrls: ['https://www.gstatic.com/generate_204', 'https://cp.cloudflare.com/generate_204']
  },
  links: {
    repoUrl: `https://github.com/${ORYVEX_REPO}`,
    issuesUrl: `https://github.com/${ORYVEX_REPO}/issues`
  }
}

let activeAppMirrorConfig: AppMirrorConfig = DEFAULT_APP_MIRROR_CONFIG

export function getAppMirrorConfig(): AppMirrorConfig {
  return activeAppMirrorConfig
}

export function applyAppMirrorConfig(rawJson: string): AppMirrorConfig {
  try {
    const parsed = JSON.parse(rawJson) as Partial<AppMirrorConfig>
    activeAppMirrorConfig = {
      telegram: {
        channelUrl: parsed.telegram?.channelUrl?.trim() || DEFAULT_APP_MIRROR_CONFIG.telegram.channelUrl,
        handle: parsed.telegram?.handle?.trim() || DEFAULT_APP_MIRROR_CONFIG.telegram.handle,
        displayHost: parsed.telegram?.displayHost?.trim() || DEFAULT_APP_MIRROR_CONFIG.telegram.displayHost
      },
      updates: {
        githubRepo: parsed.updates?.githubRepo?.trim() || DEFAULT_APP_MIRROR_CONFIG.updates.githubRepo,
        releasesApiUrl: parsed.updates?.releasesApiUrl?.trim() || DEFAULT_APP_MIRROR_CONFIG.updates.releasesApiUrl,
        releasesListApiUrl: parsed.updates?.releasesListApiUrl?.trim() || DEFAULT_APP_MIRROR_CONFIG.updates.releasesListApiUrl,
        releasesPageUrl: parsed.updates?.releasesPageUrl?.trim() || DEFAULT_APP_MIRROR_CONFIG.updates.releasesPageUrl,
        customManifestUrl: parsed.updates?.customManifestUrl?.trim() || ''
      },
      diagnostics: {
        defaultTestUrl: parsed.diagnostics?.defaultTestUrl?.trim() || DEFAULT_APP_MIRROR_CONFIG.diagnostics.defaultTestUrl,
        fallbackTestUrls: Array.isArray(parsed.diagnostics?.fallbackTestUrls) && parsed.diagnostics.fallbackTestUrls.length
          ? parsed.diagnostics.fallbackTestUrls
          : DEFAULT_APP_MIRROR_CONFIG.diagnostics.fallbackTestUrls,
        realConnectivityUrls: Array.isArray(parsed.diagnostics?.realConnectivityUrls) && parsed.diagnostics.realConnectivityUrls.length
          ? parsed.diagnostics.realConnectivityUrls
          : DEFAULT_APP_MIRROR_CONFIG.diagnostics.realConnectivityUrls
      },
      links: {
        repoUrl: parsed.links?.repoUrl?.trim() || DEFAULT_APP_MIRROR_CONFIG.links.repoUrl,
        issuesUrl: parsed.links?.issuesUrl?.trim() || DEFAULT_APP_MIRROR_CONFIG.links.issuesUrl
      }
    }
  } catch {
    // keep previous valid config
  }
  return activeAppMirrorConfig
}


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
  list.push(
    `${MIRROR_BASE}/${clean}`,
    `${MIRROR_CDN}/${clean}`,
    `${MIRROR_CDN_FASTLY}/${clean}`,
    `${MIRROR_CDN_GCORE}/${clean}`,
    `${MIRROR_CDN_CF}/${clean}`
  )
  return [...new Set(list)]
}

/** Uses Electron's Chromium `net.fetch` when running inside Electron so active system/VPN proxies are respected. */
async function resilientFetch(url: string, timeoutMs: number): Promise<Response> {
  const headers = { 'User-Agent': 'OryvexVPN/1.0 (+https://github.com/TheMcPing/OryvexVPN)' }
  const ac = new AbortController()
  const timer = setTimeout(() => ac.abort(), timeoutMs)
  try {
    let electronNetFetch: ((input: string, init?: RequestInit) => Promise<Response>) | null = null
    try {
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      const electron = require('electron') as { net?: { fetch?: (input: string, init?: RequestInit) => Promise<Response> } }
      if (typeof electron?.net?.fetch === 'function') electronNetFetch = electron.net.fetch.bind(electron.net)
    } catch {
      // Not running inside Electron (e.g. unit tests)
    }

    if (electronNetFetch) {
      try {
        return await electronNetFetch(url, { signal: ac.signal, headers })
      } catch {
        // Fall back to Node fetch below
      }
    }
    return await fetch(url, { signal: ac.signal, headers })
  } finally {
    clearTimeout(timer)
  }
}

export async function fetchMirrorText(filename: string, timeoutMs = 10_000): Promise<string> {
  let lastErr: unknown
  for (const url of mirrorUrls(filename)) {
    try {
      const res = await resilientFetch(url, timeoutMs)
      if (!res.ok) throw new Error(`HTTP ${res.status}`)
      return await res.text()
    } catch (err) {
      lastErr = err
    }
  }
  const msg = lastErr instanceof Error ? lastErr.message : String(lastErr ?? '')
  if (/fetch failed|abort|timeout|ENOTFOUND|ECONN|ERR_/i.test(msg)) {
    throw new Error('Could not reach Mirror (check internet or connect VPN first)')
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
          if (file === 'app-config.json') {
            applyAppMirrorConfig(text)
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
    error: syncedFiles === 0 ? (lastError ?? 'Could not reach Mirror (check internet or connect VPN first)') : undefined
  }
}
