// Exclusive Mirror loader & sync manager for OryvexVPN.
// All server lists, country catalogs, SNI lists, Cloudflare IP ranges, Tor bridges/countries,
// GeoIP/connectivity/speedtest/DoH/Discord URLs are loaded from Mirror/ with multi-CDN fallback
// and Electron net.fetch proxy awareness so syncing works reliably both directly and over VPN.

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

export interface GeoIpExitSource {
  url: string
  format?: 'cloudflare-trace' | 'json' | 'text'
}

export interface GeoIpHostCountrySource {
  urlTemplate: string
  format?: 'json' | 'text'
}

export interface AppMirrorConfig {
  telegram: { channelUrl: string; handle: string; displayHost: string }
  updates: {
    githubRepo: string
    releasesApiUrl: string
    releasesListApiUrl: string
    releasesPageUrl: string
    latestReleasePageUrl: string
    customManifestUrl: string
  }
  diagnostics: {
    defaultTestUrl: string
    fallbackTestUrls: string[]
    realConnectivityUrls: string[]
    traceUrls: string[]
  }
  geoIp: {
    timeoutMs: number
    exitSources: GeoIpExitSource[]
    hostCountrySources: GeoIpHostCountrySource[]
  }
  speedtest: {
    downloadHost: string
    downloadPath: string
    uploadPath: string
    fallbackDownloadUrls: string[]
  }
  dns: {
    dohEndpoints: string[]
  }
  discord: {
    iconUrl: string
    cloudflareIconUrl: string
    iranFlagUrl: string
    flagCdnTemplate: string
  }
  mirrorBases: string[]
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
    latestReleasePageUrl: `https://github.com/${ORYVEX_REPO}/releases/latest`,
    customManifestUrl: ''
  },
  diagnostics: {
    defaultTestUrl: 'https://www.gstatic.com/generate_204',
    fallbackTestUrls: [
      'https://cp.cloudflare.com/generate_204',
      'https://connectivitycheck.gstatic.com/generate_204',
      'https://www.google.com/generate_204',
      'https://clients3.google.com/generate_204',
      'https://detectportal.firefox.com/success.txt'
    ],
    realConnectivityUrls: [
      'https://www.gstatic.com/generate_204',
      'https://cp.cloudflare.com/generate_204',
      'https://connectivitycheck.gstatic.com/generate_204',
      'https://www.google.com/generate_204'
    ],
    traceUrls: [
      'https://www.cloudflare.com/cdn-cgi/trace',
      'https://1.1.1.1/cdn-cgi/trace',
      'https://cloudflare-dns.com/cdn-cgi/trace',
      'https://one.one.one.one/cdn-cgi/trace'
    ]
  },
  geoIp: {
    timeoutMs: 9000,
    exitSources: [
      { url: 'https://www.cloudflare.com/cdn-cgi/trace', format: 'cloudflare-trace' },
      { url: 'https://1.1.1.1/cdn-cgi/trace', format: 'cloudflare-trace' },
      { url: 'https://cloudflare-dns.com/cdn-cgi/trace', format: 'cloudflare-trace' },
      { url: 'https://api.country.is/', format: 'json' },
      { url: 'https://get.geojs.io/v1/ip/geo.json', format: 'json' },
      { url: 'https://ipwho.is/', format: 'json' },
      { url: 'https://ipinfo.io/json', format: 'json' },
      { url: 'https://api.ip.sb/geoip', format: 'json' },
      { url: 'https://freeipapi.com/api/json', format: 'json' },
      { url: 'https://ipapi.co/json/', format: 'json' },
      { url: 'https://ifconfig.co/json', format: 'json' },
      { url: 'https://reallyfreegeoip.org/json/', format: 'json' }
    ],
    hostCountrySources: [
      { urlTemplate: 'https://api.country.is/{ip}', format: 'json' },
      { urlTemplate: 'https://get.geojs.io/v1/ip/country/{ip}.json', format: 'json' },
      { urlTemplate: 'https://ipwho.is/{ip}', format: 'json' },
      { urlTemplate: 'https://api.ip.sb/geoip/{ip}', format: 'json' },
      { urlTemplate: 'https://ipinfo.io/{ip}/country', format: 'text' },
      { urlTemplate: 'https://freeipapi.com/api/json/{ip}', format: 'json' }
    ]
  },
  speedtest: {
    downloadHost: 'speed.cloudflare.com',
    downloadPath: '/__down?bytes={bytes}',
    uploadPath: '/__up',
    fallbackDownloadUrls: ['https://speed.cloudflare.com/__down?bytes={bytes}', 'https://proof.ovh.net/files/1Mb.dat']
  },
  dns: {
    dohEndpoints: [
      'https://1.1.1.1/dns-query',
      'https://cloudflare-dns.com/dns-query',
      'https://8.8.8.8/dns-query',
      'https://dns.google/resolve',
      'https://9.9.9.9/dns-query'
    ]
  },
  discord: {
    iconUrl: `https://raw.githubusercontent.com/${ORYVEX_REPO}/main/Windows/resources/icon.png`,
    cloudflareIconUrl: 'https://www.cloudflare.com/img/favicon/apple-touch-icon.png',
    iranFlagUrl: `https://raw.githubusercontent.com/${ORYVEX_REPO}/main/Windows/resources/flag-ir.png`,
    flagCdnTemplate: 'https://flagcdn.com/w80/{code}.png'
  },
  mirrorBases: [MIRROR_BASE, MIRROR_CDN, MIRROR_CDN_FASTLY, MIRROR_CDN_GCORE, MIRROR_CDN_CF],
  links: {
    repoUrl: `https://github.com/${ORYVEX_REPO}`,
    issuesUrl: `https://github.com/${ORYVEX_REPO}/issues`
  }
}

let activeAppMirrorConfig: AppMirrorConfig = DEFAULT_APP_MIRROR_CONFIG

function cleanUrlList(raw: unknown, fallback: string[]): string[] {
  if (!Array.isArray(raw)) return fallback
  const valid = raw
    .map((u) => (typeof u === 'string' ? u.trim() : ''))
    .filter((u) => /^https?:\/\//i.test(u))
  return valid.length ? [...new Set(valid)] : fallback
}

function cleanExitSources(raw: unknown, fallback: GeoIpExitSource[]): GeoIpExitSource[] {
  if (!Array.isArray(raw)) return fallback
  const out: GeoIpExitSource[] = []
  const seen = new Set<string>()
  for (const item of raw) {
    if (typeof item === 'string') {
      const url = item.trim()
      if (/^https?:\/\//i.test(url) && !seen.has(url)) {
        seen.add(url)
        out.push({ url, format: url.includes('/cdn-cgi/trace') ? 'cloudflare-trace' : 'json' })
      }
    } else if (item && typeof item === 'object') {
      const rec = item as Record<string, unknown>
      const url = typeof rec.url === 'string' ? rec.url.trim() : ''
      if (/^https?:\/\//i.test(url) && !seen.has(url)) {
        seen.add(url)
        const fmt = rec.format === 'cloudflare-trace' || rec.format === 'json' || rec.format === 'text'
          ? rec.format
          : url.includes('/cdn-cgi/trace')
            ? 'cloudflare-trace'
            : 'json'
        out.push({ url, format: fmt })
      }
    }
  }
  return out.length ? out : fallback
}

function cleanHostCountrySources(raw: unknown, fallback: GeoIpHostCountrySource[]): GeoIpHostCountrySource[] {
  if (!Array.isArray(raw)) return fallback
  const out: GeoIpHostCountrySource[] = []
  const seen = new Set<string>()
  for (const item of raw) {
    if (typeof item === 'string') {
      const urlTemplate = item.trim()
      if (/^https?:\/\//i.test(urlTemplate) && urlTemplate.includes('{ip}') && !seen.has(urlTemplate)) {
        seen.add(urlTemplate)
        out.push({ urlTemplate, format: urlTemplate.endsWith('/country') ? 'text' : 'json' })
      }
    } else if (item && typeof item === 'object') {
      const rec = item as Record<string, unknown>
      const urlTemplate = typeof rec.urlTemplate === 'string' ? rec.urlTemplate.trim() : ''
      if (/^https?:\/\//i.test(urlTemplate) && urlTemplate.includes('{ip}') && !seen.has(urlTemplate)) {
        seen.add(urlTemplate)
        const fmt = rec.format === 'text' || rec.format === 'json'
          ? rec.format
          : urlTemplate.endsWith('/country')
            ? 'text'
            : 'json'
        out.push({ urlTemplate, format: fmt })
      }
    }
  }
  return out.length ? out : fallback
}

export function getAppMirrorConfig(): AppMirrorConfig {
  return activeAppMirrorConfig
}

export function applyAppMirrorConfig(rawJson: string): AppMirrorConfig {
  try {
    const parsed = JSON.parse(rawJson) as Partial<AppMirrorConfig>
    const rawTimeout = Number(parsed.geoIp?.timeoutMs)
    const geoTimeoutMs = Number.isFinite(rawTimeout)
      ? Math.min(15_000, Math.max(4500, Math.round(rawTimeout)))
      : DEFAULT_APP_MIRROR_CONFIG.geoIp.timeoutMs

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
        latestReleasePageUrl: parsed.updates?.latestReleasePageUrl?.trim() || DEFAULT_APP_MIRROR_CONFIG.updates.latestReleasePageUrl,
        customManifestUrl: parsed.updates?.customManifestUrl?.trim() || ''
      },
      diagnostics: {
        defaultTestUrl: parsed.diagnostics?.defaultTestUrl?.trim() || DEFAULT_APP_MIRROR_CONFIG.diagnostics.defaultTestUrl,
        fallbackTestUrls: cleanUrlList(parsed.diagnostics?.fallbackTestUrls, DEFAULT_APP_MIRROR_CONFIG.diagnostics.fallbackTestUrls),
        realConnectivityUrls: cleanUrlList(parsed.diagnostics?.realConnectivityUrls, DEFAULT_APP_MIRROR_CONFIG.diagnostics.realConnectivityUrls),
        traceUrls: cleanUrlList(parsed.diagnostics?.traceUrls, DEFAULT_APP_MIRROR_CONFIG.diagnostics.traceUrls)
      },
      geoIp: {
        timeoutMs: geoTimeoutMs,
        exitSources: cleanExitSources(parsed.geoIp?.exitSources, DEFAULT_APP_MIRROR_CONFIG.geoIp.exitSources),
        hostCountrySources: cleanHostCountrySources(parsed.geoIp?.hostCountrySources, DEFAULT_APP_MIRROR_CONFIG.geoIp.hostCountrySources)
      },
      speedtest: {
        downloadHost: parsed.speedtest?.downloadHost?.trim() || DEFAULT_APP_MIRROR_CONFIG.speedtest.downloadHost,
        downloadPath: parsed.speedtest?.downloadPath?.trim() || DEFAULT_APP_MIRROR_CONFIG.speedtest.downloadPath,
        uploadPath: parsed.speedtest?.uploadPath?.trim() || DEFAULT_APP_MIRROR_CONFIG.speedtest.uploadPath,
        fallbackDownloadUrls: cleanUrlList(parsed.speedtest?.fallbackDownloadUrls, DEFAULT_APP_MIRROR_CONFIG.speedtest.fallbackDownloadUrls)
      },
      dns: {
        dohEndpoints: cleanUrlList(parsed.dns?.dohEndpoints, DEFAULT_APP_MIRROR_CONFIG.dns.dohEndpoints)
      },
      discord: {
        iconUrl: parsed.discord?.iconUrl?.trim() || DEFAULT_APP_MIRROR_CONFIG.discord.iconUrl,
        cloudflareIconUrl: parsed.discord?.cloudflareIconUrl?.trim() || DEFAULT_APP_MIRROR_CONFIG.discord.cloudflareIconUrl,
        iranFlagUrl: parsed.discord?.iranFlagUrl?.trim() || DEFAULT_APP_MIRROR_CONFIG.discord.iranFlagUrl,
        flagCdnTemplate: parsed.discord?.flagCdnTemplate?.trim() || DEFAULT_APP_MIRROR_CONFIG.discord.flagCdnTemplate
      },
      mirrorBases: cleanUrlList(parsed.mirrorBases, DEFAULT_APP_MIRROR_CONFIG.mirrorBases).map((u) => u.replace(/\/+$/, '')),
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
  for (const base of activeAppMirrorConfig.mirrorBases) {
    list.push(`${base.replace(/\/+$/, '')}/${clean}`)
  }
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
