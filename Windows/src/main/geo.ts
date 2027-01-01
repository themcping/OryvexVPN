// Finds where traffic leaves the VPN (exit IP, country, city), by asking public
// IP-geolocation services *through* the VPN. All provider URLs are loaded dynamically
// from Mirror/app-config.json (with resilient built-in defaults) and parsed generically
// so providers can be swapped or added from the Mirror without updating the app binary.
import { session } from 'electron'
import { lookup as dnsLookup } from 'node:dns/promises'
import { isIP } from 'node:net'
import { getAppMirrorConfig, type GeoIpExitSource } from './mirror'
import type { ExitLocation } from '../shared/types'

const regionName = new Intl.DisplayNames(['en'], { type: 'region' })
const INVALID_COUNTRY_CODES = new Set(['XX', 'T1', 'A1', 'A2'])

function validIsoCountry(raw: unknown): string | undefined {
  if (typeof raw !== 'string') return undefined
  const cc = raw.trim().toUpperCase()
  return /^[A-Z]{2}$/.test(cc) && !INVALID_COUNTRY_CODES.has(cc) ? cc : undefined
}

function cleanString(raw: unknown): string | undefined {
  if (typeof raw !== 'string') return undefined
  const s = raw.trim()
  return s.length ? s : undefined
}

/** Parses Cloudflare /cdn-cgi/trace key=value text format. */
function parseCloudflareTrace(body: string, onTorIp?: (ip: string) => void): ExitLocation | undefined {
  const kv: Record<string, string> = {}
  for (const line of body.split(/\r?\n/)) {
    const idx = line.indexOf('=')
    if (idx > 0) kv[line.slice(0, idx).trim()] = line.slice(idx + 1).trim()
  }
  const ip = cleanString(kv.ip)
  if (kv.loc?.trim().toUpperCase() === 'T1' && ip) onTorIp?.(ip)
  const code = validIsoCountry(kv.loc)
  if (!code || !ip) return undefined
  return { ip, countryCode: code, country: regionName.of(code) || code }
}

/**
 * Universal GeoIP JSON parser supporting ipwho.is, api.country.is, ipinfo.io,
 * geojs.io, api.ip.sb, freeipapi.com, ipapi.co, ifconfig.co, reallyfreegeoip.org,
 * and any standard GeoIP JSON API added to Mirror/app-config.json in the future.
 */
function parseGenericGeoJson(j: any): ExitLocation | undefined {
  if (!j || typeof j !== 'object') return undefined
  if (j.success === false || j.error === true || j.status === 'fail') return undefined
  const ip = cleanString(j.ip) ?? cleanString(j.ipAddress) ?? cleanString(j.query)
  const code =
    validIsoCountry(j.country_code) ??
    validIsoCountry(j.countryCode) ??
    validIsoCountry(j.country_iso) ??
    validIsoCountry(j.country)
  if (!code || !ip) return undefined
  const rawCountry =
    cleanString(j.country_name) ??
    cleanString(j.countryName) ??
    (typeof j.country === 'string' && j.country.trim().length > 2 ? j.country.trim() : undefined)
  const city = cleanString(j.city) ?? cleanString(j.cityName)
  return {
    ip,
    countryCode: code,
    country: rawCountry || regionName.of(code) || code,
    city
  }
}

function parseExitPayload(source: GeoIpExitSource, rawText: string, onTorIp?: (ip: string) => void): ExitLocation | undefined {
  const fmt = source.format ?? (source.url.includes('/cdn-cgi/trace') ? 'cloudflare-trace' : 'json')
  if (fmt === 'cloudflare-trace') return parseCloudflareTrace(rawText, onTorIp)
  if (fmt === 'text') {
    const code = validIsoCountry(rawText)
    return code ? { ip: '', countryCode: code, country: regionName.of(code) || code } : undefined
  }
  try {
    return parseGenericGeoJson(JSON.parse(rawText))
  } catch {
    // Some endpoints might return trace text even if format was left default
    if (rawText.includes('loc=') && rawText.includes('ip=')) {
      return parseCloudflareTrace(rawText, onTorIp)
    }
    return undefined
  }
}

function withTimeout<T>(p: Promise<T>, ms: number, controller?: AbortController): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined
  return Promise.race([
    p,
    new Promise<T>((_, reject) => {
      timer = setTimeout(() => {
        controller?.abort()
        reject(new Error('timeout'))
      }, ms)
    })
  ]).finally(() => {
    if (timer) clearTimeout(timer)
  })
}

const inFlightTextFetches = new Map<string, Promise<string>>()

/** A fetch through a local SOCKS port, for what the network blocks, with AbortController cleanup. */
export function fetcherVia(port: number): (url: string, init?: RequestInit) => Promise<Response> {
  const ses = session.fromPartition(`oryvex-lists-${port}`, { cache: false })
  const ready = ses.setProxy({ proxyRules: `socks5://127.0.0.1:${port}` })
  return (url, init) =>
    ready.then(() => {
      const ac = new AbortController()
      if (init?.signal) {
        if (init.signal.aborted) ac.abort()
        else init.signal.addEventListener('abort', () => ac.abort(), { once: true })
      }
      return withTimeout(ses.fetch(url, { ...init, signal: ac.signal }), 20_000, ac)
    })
}

/** Downloads a text file through a local SOCKS port (deduplicated per port+url). */
export async function fetchTextVia(port: number, url: string): Promise<string> {
  const key = `${port}:${url}`
  const existing = inFlightTextFetches.get(key)
  if (existing) return existing
  const task = (async () => {
    const res = await fetcherVia(port)(url)
    if (!res.ok) throw new Error(`HTTP ${res.status}`)
    return withTimeout(res.text(), 20_000)
  })().finally(() => {
    inFlightTextFetches.delete(key)
  })
  inFlightTextFetches.set(key, task)
  return task
}

/** Runs a parallel race across one wave of GeoIP sources through the given Electron session. */
async function raceExitWave(
  ses: Electron.Session,
  wave: GeoIpExitSource[],
  timeoutMs: number,
  externalSignal: AbortSignal | undefined,
  onTorIp: (ip: string) => void
): Promise<ExitLocation | undefined> {
  if (!wave.length || externalSignal?.aborted) return undefined
  const ac = new AbortController()
  const onExternalAbort = () => ac.abort()
  externalSignal?.addEventListener('abort', onExternalAbort, { once: true })
  const raceTimer = setTimeout(() => ac.abort(), timeoutMs)
  try {
    const winner = await Promise.any(
      wave.map(async (source) => {
        const res = await ses.fetch(source.url, {
          signal: ac.signal,
          headers: {
            'User-Agent': 'OryvexVPN/1.0',
            Accept: 'application/json, text/plain, */*'
          }
        })
        if (!res.ok) throw new Error(`HTTP ${res.status}`)
        const rawText = await res.text()
        const exit = parseExitPayload(source, rawText, onTorIp)
        if (!exit) throw new Error('unusable GeoIP response')
        return { ...exit, countryCode: exit.countryCode.toUpperCase() }
      })
    )
    ac.abort()
    void ses.closeAllConnections().catch(() => undefined)
    return winner
  } catch {
    ac.abort()
    void ses.closeAllConnections().catch(() => undefined)
    return undefined
  } finally {
    clearTimeout(raceTimer)
    externalSignal?.removeEventListener('abort', onExternalAbort)
  }
}

/**
 * Looks up the exit location through the VPN-only SOCKS port using Mirror-configured GeoIP
 * sources in two resilient parallel waves (first 6 fast providers, then fallback wave).
 */
export async function lookupExit(probePort: number, externalSignal?: AbortSignal): Promise<ExitLocation | undefined> {
  if (externalSignal?.aborted) return undefined
  const ses = session.fromPartition('oryvex-probe', { cache: false })
  await ses.setProxy({ proxyRules: `socks5://127.0.0.1:${probePort}` })
  await ses.closeAllConnections()

  const geoCfg = getAppMirrorConfig().geoIp
  const sources = geoCfg.exitSources
  const timeoutMs = geoCfg.timeoutMs || 9000
  let torFallbackIp: string | undefined
  const recordTorIp = (ip: string) => {
    if (!torFallbackIp) torFallbackIp = ip
  }

  // Wave 1: first 6 sources in parallel
  const wave1 = sources.slice(0, 6)
  const hit1 = await raceExitWave(ses, wave1, timeoutMs, externalSignal, recordTorIp)
  if (hit1) return hit1

  // Wave 2: remaining fallback sources if Wave 1 timed out or was rate-limited
  const wave2 = sources.slice(6)
  if (wave2.length && !externalSignal?.aborted) {
    const hit2 = await raceExitWave(ses, wave2, timeoutMs, externalSignal, recordTorIp)
    if (hit2) return hit2
  }

  if (!externalSignal?.aborted && torFallbackIp) {
    return { ip: torFallbackIp, countryCode: 'TOR', country: 'Tor Network' }
  }
  return undefined
}

const hostCountryCache = new Map<string, string>()

/**
 * Resolves a server host/IP to its 2-letter ISO country code over HTTPS with IP caching,
 * using Mirror-configured hostCountrySources so endpoints can be updated anytime.
 */
export async function lookupHostCountry(host: string, timeoutMs = 4500): Promise<string | undefined> {
  const clean = host.trim().replace(/^\[|\]$/g, '')
  if (!clean) return undefined
  let ip = clean
  if (!isIP(ip)) {
    try {
      ip = (await dnsLookup(clean)).address
    } catch {
      return undefined
    }
  }
  if (/^(10\.|127\.|192\.168\.|169\.254\.|::1$)/.test(ip)) return undefined
  if (hostCountryCache.has(ip)) return hostCountryCache.get(ip) || undefined

  const valid = (raw: unknown): string | undefined => {
    const cc = validIsoCountry(raw)
    return cc && cc !== 'IR' ? cc : undefined
  }
  const sources = getAppMirrorConfig().geoIp.hostCountrySources
  for (const src of sources) {
    const url = src.urlTemplate.replace('{ip}', encodeURIComponent(ip))
    try {
      const res = await withTimeout(
        fetch(url, { headers: { 'User-Agent': 'OryvexVPN/1.0', Accept: 'application/json, text/plain, */*' } }),
        timeoutMs
      )
      if (!res.ok) continue
      const body = await res.text()
      let cc: string | undefined
      if (src.format === 'text') {
        cc = valid(body)
      } else {
        try {
          const j = JSON.parse(body) as any
          if (j && j.success !== false && j.error !== true) {
            cc = valid(j.country_code ?? j.countryCode ?? j.country_iso ?? j.country)
          }
        } catch {
          cc = valid(body)
        }
      }
      if (cc) {
        hostCountryCache.set(ip, cc)
        return cc
      }
    } catch {
      // try next GeoIP provider
    }
  }
  return undefined
}
