// Finds where traffic leaves the VPN (exit IP, country, city), by asking public
// IP-geolocation services *through* the VPN. Filters out non-ISO codes such as
// Cloudflare's Tor marker ("T1") so real GeoIP providers resolve the true exit country.
import { session } from 'electron'
import { lookup as dnsLookup } from 'node:dns/promises'
import { isIP } from 'node:net'
import type { ExitLocation } from '../shared/types'

const regionName = new Intl.DisplayNames(['en'], { type: 'region' })
const INVALID_COUNTRY_CODES = new Set(['XX', 'T1', 'A1', 'A2'])

function validIsoCountry(raw: unknown): string | undefined {
  if (typeof raw !== 'string') return undefined
  const cc = raw.trim().toUpperCase()
  return /^[A-Z]{2}$/.test(cc) && !INVALID_COUNTRY_CODES.has(cc) ? cc : undefined
}

/** Tried in parallel; each returns undefined if its answer is unusable (including Tor T1). */
const SOURCES: { url: string; text?: boolean; parse: (j: any) => ExitLocation | undefined }[] = [
  {
    url: 'https://ipwho.is/',
    parse: (j) => {
      const code = validIsoCountry(j?.country_code)
      return j?.success && code && j.ip ? { ip: j.ip, countryCode: code, country: j.country || regionName.of(code) || code, city: j.city || undefined } : undefined
    }
  },
  {
    url: 'https://www.cloudflare.com/cdn-cgi/trace',
    text: true,
    parse: (body: string) => {
      const kv = Object.fromEntries(body.split(/\r?\n/).map((l) => l.split('=', 2)))
      const code = validIsoCountry(kv.loc)
      return code && kv.ip ? { ip: kv.ip, countryCode: code, country: regionName.of(code) || code } : undefined
    }
  },
  {
    url: 'https://api.country.is/',
    parse: (j) => {
      const code = validIsoCountry(j?.country)
      return code && j?.ip ? { ip: j.ip, countryCode: code, country: regionName.of(code) || code } : undefined
    }
  },
  {
    url: 'https://ipinfo.io/json',
    parse: (j) => {
      const code = validIsoCountry(j?.country)
      return code && j?.ip ? { ip: j.ip, countryCode: code, country: regionName.of(code) || code, city: j.city || undefined } : undefined
    }
  }
]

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

/** Looks up the exit location through the VPN-only SOCKS port via a cancellable 4-way parallel race (4.5s timeout). */
export async function lookupExit(probePort: number, externalSignal?: AbortSignal): Promise<ExitLocation | undefined> {
  if (externalSignal?.aborted) return undefined
  const ses = session.fromPartition('oryvex-probe', { cache: false })
  await ses.setProxy({ proxyRules: `socks5://127.0.0.1:${probePort}` })
  await ses.closeAllConnections()
  const ac = new AbortController()
  const onExternalAbort = () => ac.abort()
  externalSignal?.addEventListener('abort', onExternalAbort, { once: true })
  const raceTimer = setTimeout(() => ac.abort(), 4500)
  let torFallbackIp: string | undefined
  try {
    const winner = await Promise.any(
      SOURCES.map(async ({ url, text, parse }) => {
        const res = await ses.fetch(url, { signal: ac.signal })
        if (!res.ok) throw new Error(`HTTP ${res.status}`)
        const payload = text ? await res.text() : await res.json()
        if (text && typeof payload === 'string') {
          const kv = Object.fromEntries(payload.split(/\r?\n/).map((l) => l.split('=', 2)))
          if (kv.loc?.trim().toUpperCase() === 'T1' && kv.ip) torFallbackIp = kv.ip.trim()
        }
        const exit = parse(payload)
        if (!exit) throw new Error('unusable GeoIP response')
        return { ...exit, countryCode: exit.countryCode.toUpperCase() }
      })
    )
    // Immediately abort the 3 losing GeoIP probes so sockets never linger.
    ac.abort()
    void ses.closeAllConnections().catch(() => undefined)
    return winner
  } catch {
    ac.abort()
    void ses.closeAllConnections().catch(() => undefined)
    if (!externalSignal?.aborted && torFallbackIp) {
      return { ip: torFallbackIp, countryCode: 'TOR', country: 'Tor Network' }
    }
    return undefined
  } finally {
    clearTimeout(raceTimer)
    externalSignal?.removeEventListener('abort', onExternalAbort)
  }
}

const hostCountryCache = new Map<string, string>()

/**
 * Resolves a server host/IP to its 2-letter ISO country code over HTTPS with IP caching.
 * Mirrors Android Net.lookupHostCountry() so flags appear progressively while scanning.
 */
export async function lookupHostCountry(host: string, timeoutMs = 3500): Promise<string | undefined> {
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
  const endpoints: { url: string; text?: boolean; parse: (data: any) => string | undefined }[] = [
    { url: `https://api.country.is/${ip}`, parse: (j) => valid(j?.country) },
    { url: `https://ipwho.is/${ip}`, parse: (j) => (j?.success ? valid(j?.country_code) : undefined) },
    { url: `https://ipinfo.io/${ip}/country`, text: true, parse: (t: string) => valid(t) }
  ]
  for (const ep of endpoints) {
    try {
      const res = await withTimeout(fetch(ep.url, { headers: { 'User-Agent': 'OryvexVPN' } }), timeoutMs)
      if (!res.ok) continue
      const cc = ep.parse(ep.text ? await res.text() : await res.json())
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
