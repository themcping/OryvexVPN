// Finds where traffic leaves the VPN (exit IP, country, city), by asking public
// IP-geolocation services *through* the VPN. This can differ from the server's own
// location, e.g. behind a CDN or a relay.
import { session } from 'electron'
import type { ExitLocation } from '../shared/types'

const regionName = new Intl.DisplayNames(['en'], { type: 'region' })

/** Tried in order; each returns undefined if its answer is unusable. */
const SOURCES: { url: string; text?: boolean; parse: (j: any) => ExitLocation | undefined }[] = [
  {
    url: 'https://ipwho.is/',
    parse: (j) => (j?.success && j.country_code ? { ip: j.ip, countryCode: j.country_code, country: j.country, city: j.city || undefined } : undefined)
  },
  {
    // Cloudflare's own answer: no city, but it always works over Cloudflare WARP.
    url: 'https://www.cloudflare.com/cdn-cgi/trace',
    text: true,
    parse: (body: string) => {
      const kv = Object.fromEntries(body.split(/\r?\n/).map((l) => l.split('=', 2)))
      const code = /^[A-Za-z]{2}$/.test(kv.loc || '') && kv.loc.toUpperCase() !== 'XX' ? kv.loc.toUpperCase() : undefined
      return code && kv.ip ? { ip: kv.ip, countryCode: code, country: regionName.of(code) || code } : undefined
    }
  },
  {
    url: 'https://api.country.is/',
    parse: (j) => (j?.country ? { ip: j.ip, countryCode: j.country, country: regionName.of(j.country) || j.country } : undefined)
  },
  {
    url: 'https://ipinfo.io/json',
    parse: (j) => (j?.country && j?.ip ? { ip: j.ip, countryCode: j.country, country: regionName.of(j.country) || j.country, city: j.city || undefined } : undefined)
  }
]

function withTimeout<T>(p: Promise<T>, ms: number): Promise<T> {
  return Promise.race([p, new Promise<T>((_, reject) => setTimeout(() => reject(new Error('timeout')), ms))])
}

/** A fetch through a local SOCKS port, for what the network blocks. */
export function fetcherVia(port: number): (url: string, init?: RequestInit) => Promise<Response> {
  const ses = session.fromPartition(`oryvex-lists-${port}`, { cache: false })
  const ready = ses.setProxy({ proxyRules: `socks5://127.0.0.1:${port}` })
  return (url, init) => ready.then(() => withTimeout(ses.fetch(url, init), 30000))
}

/** Downloads a text file through a local SOCKS port. */
export async function fetchTextVia(port: number, url: string): Promise<string> {
  const res = await fetcherVia(port)(url)
  if (!res.ok) throw new Error(`HTTP ${res.status}`)
  return withTimeout(res.text(), 30000)
}

/** Looks up the exit location through the VPN-only SOCKS port via a 4-way parallel race (4.5s timeout). */
export async function lookupExit(probePort: number): Promise<ExitLocation | undefined> {
  // A private session so the proxy setting never touches the app window's own requests.
  const ses = session.fromPartition('oryvex-probe', { cache: false })
  await ses.setProxy({ proxyRules: `socks5://127.0.0.1:${probePort}` })
  await ses.closeAllConnections()
  try {
    return await Promise.any(
      SOURCES.map(async ({ url, text, parse }) => {
        const res = await withTimeout(ses.fetch(url), 4500)
        if (!res.ok) throw new Error(`HTTP ${res.status}`)
        const exit = parse(text ? await res.text() : await res.json())
        if (!exit) throw new Error('unusable GeoIP response')
        return { ...exit, countryCode: exit.countryCode.toUpperCase() }
      })
    )
  } catch {
    return undefined
  }
}

import { lookup as dnsLookup } from 'node:dns/promises'
import { isIP } from 'node:net'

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
    if (typeof raw !== 'string') return undefined
    const cc = raw.trim().toUpperCase()
    return /^[A-Z]{2}$/.test(cc) && cc !== 'IR' && cc !== 'XX' && cc !== 'T1' ? cc : undefined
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
