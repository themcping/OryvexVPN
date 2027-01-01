import { mirrorUrls } from './mirror'
import { normalizeLocationCode } from '../shared/countries'
import { buildTorWaves, mergeBridgePools, parseBridgeText, preScanBridges, SNOWFLAKE_AMP_FALLBACK, TorBridgeScoreStore, TorFragmentProxy } from './torEngine'
// VeePN's and 1VPN's free locations, VPN Gate's volunteer servers, and Tor: networks that each end
// as a local SOCKS5 port, for sing-box to use or for another tunnel to run inside or around (see openHop
// in core.ts).
//
// VeePN, 1VPN and VPN Gate run in oryvex-free.exe (native/free). Tor is the Tor Project's own tor.exe with its
// lyrebird.exe for bridges. All are separate programs; none is made, sponsored or endorsed by the
// companies and the project behind those networks.
import { spawn, type ChildProcess } from 'node:child_process'
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import type { PlacesKind, ServerProfile } from '../shared/types'
import { WAY_NAMES, type FreeKind, type Hop, type OwnKind, type Relay } from '../shared/ways'
import { answers, quickPing } from './speedtest'
import { lookupExit } from './geo'
import { freePort } from './system'

/** How long Lantern gets to fetch its servers and connect: its config can take a while on a filtered line. */
const LANTERN_READY_MS = 120_000
/** How many of Lantern's last lines go to the log when it stops. */
const LANTERN_TAIL = 6
/** A Go crash's first line: what killed it. */
const LANTERN_CRASH = /^(panic:|fatal error:|runtime: |Exception |signal )/

/** The advanced connection's link, and the ones of the networks: only a mark, they can't be shared. */
const LINKS: Record<FreeKind | OwnKind | 'emergency' | 'chain' | 'autofree', string> = { onevpn: 'onevpn://vpn', autofree: 'oryvex://free-auto', friend: 'psiphon://friend', google: 'oryvex://google', dns: 'oryvex://dns', orydrive: 'oryvex://orydrive', nimbex: 'oryvex://nimbex', emergency: 'oryvex://emergency', psiphon: 'psiphon://network', veepn: 'veepn://vpn', vpngate: 'vpngate://network', lantern: 'lantern://network', proton: 'proton://vpn', tor: 'tor://network', chain: 'oryvex://combined' }

/** The server entry of one of these networks, or the advanced connection's (`chain`, always with two hops). */
export function newWayServer(id: string, hops: Hop[], relay?: Relay, chain = hops.length > 1): ServerProfile {
  const kind = chain ? 'chain' : !hops.length ? 'emergency' : (hops[0].kind as FreeKind | OwnKind)
  const name = kind === 'chain' ? 'Advanced connection' : kind === 'emergency' ? 'Emergency mode' : WAY_NAMES[kind]
  return { id, name, protocol: kind, server: name, port: 0, link: LINKS[kind], outbound: { type: kind }, way: { hops, relay } }
}

/** "Auto connection": the installed free ways in turn until one connects (see viaAutoFree in core.ts). It has no hops of its own. */
export function newAutoFreeServer(id: string): ServerProfile {
  return { id, name: 'Auto connection', protocol: 'autofree', server: 'Auto connection', port: 0, link: LINKS.autofree, outbound: { type: 'autofree' }, way: { hops: [] } }
}

export function isAutoFree(s: ServerProfile): boolean {
  return s.protocol === 'autofree'
}

/** OryvexVPN tries every way itself and moves on when one is blocked (see emergency.ts). */
export function isEmergency(s: ServerProfile): boolean {
  return s.protocol === 'emergency'
}

export function isWay(s: ServerProfile): boolean {
  return !!s.way
}

export interface FreePlace {
  code: string
  country?: string
  name: string
  exits?: number
}

/** An open tunnel: its local SOCKS port, and how to end it. */
export interface Opened {
  port: number
  stop: () => Promise<void>
  /** The program behind it, to notice when it ends by itself. */
  child?: ChildProcess
  /** Which way into the network it took, when there are several. */
  via?: string
  /** Its program says that its traffic is dropped. */
  stalled?: () => boolean
}

export interface OpenOptions {
  /** The local SOCKS port of the tunnel it runs inside; missing uses this computer's own line. */
  through?: number
  /** What that tunnel is. */
  inside?: string
  cancelled: () => boolean
  /** Nothing else is being opened: plain WARP takes the time, and the last resort, that connecting has. */
  patient?: boolean
  /** Set for a Tor that only carries a sign-in: it keeps its files apart, since another Tor may be running. */
  apart?: string
  progress?: (text: string) => void
  /** Suppresses internal WARP fallback when openRelayed is already racing WARP in parallel. */
  noWarpFallback?: boolean
}

interface FreeEvent {
  type: 'log' | 'locations' | 'ready' | 'error' | 'bridge'
  text?: string
  warn?: boolean
  locations?: FreePlace[]
  name?: string
  ms?: number
  signIn?: boolean
}

/** The network's own API didn't answer, or gave this line no server, so there was none to try. */
export class SignInError extends Error {}

const FREE_READY_MS = 75_000
/** Signing in through Tor first: Tor's own start, then the sign-in. */
const TOR_READY_MS = 150_000
const TOR_INSIDE_MS = 90_000
/** When each way into Tor starts, if none is known to work here: the straight one is the fastest and the most often blocked. */
const TOR_STARTS: Record<TorWay, number> = { direct: 0, bridges: 0, snowflake: 2_500, meek: 9_000 }
/** How long the way that worked last is tried alone. */
const TOR_LAST_ALONE_MS = 3_000
const TOR_BRIDGES_WANTED = 5
const BRIDGES_FRESH_MS = 24 * 3600_000
/** The Tor Project's own service for this: the bridges it suggests for a country. */
const BRIDGES_URL = 'https://raw.githubusercontent.com/TheMcPing/OryvexVPN/main/Mirror/tor-bridges.json'

/** straight to Tor, over obfs4/webtunnel bridges that answered, and over its two ways that look like other traffic. */
type TorWay = 'direct' | 'bridges' | 'snowflake' | 'meek'

interface TorState {
  last?: TorWay
  fetchedAt?: number
  /** OryvexVPN lines from BRIDGES_URL. */
  fetched?: string[]
  /** The ones that answered their last test, fastest first. */
  answered?: string[]
}

/** A bridge line as Tor takes it; anything else (a setting, a comment) is dropped, since it goes into tor's own configuration. */
export function bridgeLines(text: string): string[] {
  return [
    ...new Set(
      text
        .split(/\r?\n/)
        .map((l) => l.trim().replace(/^Bridge\s+/i, ''))
        .filter((l) => /^(obfs4|webtunnel|snowflake|meek_lite) (\d{1,3}(\.\d{1,3}){3}|\[[0-9a-fA-F:]+\]):\d{1,5}( [\x21-\x7e]+)+$/.test(l))
    )
  ]
}

const torPath = (p: string) => `"${p.replace(/\\/g, '/').replace(/"/g, '')}"`

/** tor's settings for one way in. `exe` runs in its own folder: tor can't take a transport's path with a space in it. */
export function torrc(o: { port: number; data: string; geoip: string; country?: string; through?: number; bridges?: string[] }): string {
  return [
    `SocksPort 127.0.0.1:${o.port}`,
    `DataDirectory ${torPath(o.data)}`,
    `GeoIPFile ${torPath(o.geoip)}`,
    'ClientOnly 1',
    'AvoidDiskWrites 1',
    'UseMicrodescriptors 1',
    'ConfluxEnabled 1',
    'CircuitBuildTimeout 15',
    'LearnCircuitBuildTimeout 0',
    'KeepalivePeriod 30',
    'NumEntryGuards 2',
    `__OwningControllerProcess ${process.pid}`,
    'Log notice stdout',
    ...(o.country && /^[a-z]{2}$/i.test(o.country) ? [`ExitNodes {${o.country.toLowerCase()}}`, 'StrictNodes 1'] : []),
    // Tunnels that carry it may let only the web's ports out.
    ...(o.through ? [`Socks5Proxy 127.0.0.1:${o.through}`, 'ReachableAddresses *:443,*:80,*:8443,*:8080'] : []),
    ...(o.bridges?.length ? ['UseBridges 1', 'ClientTransportPlugin obfs4,webtunnel,meek_lite,snowflake exec lyrebird.exe', ...o.bridges.map((b) => `Bridge ${b}`)] : []),
    ''
  ].join('\n')
}

export class FreeWays {
  constructor(
    private readonly exe: string | undefined,
    private readonly torExe: string | undefined,
    /** oryvex-lantern.exe: Lantern's own client core (radiance), as a local proxy. */
    private readonly lanternExe: string | undefined,
    private readonly dataDir: string,
    private readonly log: (text: string, level?: 'info' | 'warn' | 'error') => void,
    /** Told of every program started, so a disconnect ends it. */
    private readonly track: (child: ChildProcess) => void,
    private readonly kill: (child?: ChildProcess) => Promise<void>
  ) {}

  installed(kind: Exclude<FreeKind, 'psiphon' | 'proton'>): boolean {
    const exe = kind === 'tor' ? this.torExe : kind === 'lantern' ? this.lanternExe : this.exe
    return !!exe && existsSync(exe)
  }

  /** Starts a program of a way and hands over its lines, whichever stream they come on. */
  run(exe: string, args: string[], onLine: (line: string) => void, cwd?: string): ChildProcess {
    const child = spawn(exe, args, { windowsHide: true, cwd })
    this.track(child)
    for (const stream of [child.stdout, child.stderr]) {
      let rest = ''
      stream?.setEncoding('utf8')
      stream?.on('data', (chunk: string) => {
        const lines = (rest + chunk).split(/\r?\n/)
        rest = lines.pop() ?? ''
        for (const l of lines) if (l.trim()) onLine(l.trim())
      })
    }
    // Writing to a program that has just ended must not bring OryvexVPN down.
    child.stdin?.on('error', () => undefined)
    child.on('error', (e) => this.log(`${exe}: ${e.message}`, 'error'))
    return child
  }

  private runFree(args: string[], tag: string, onEvent: (e: FreeEvent) => void): ChildProcess {
    if (!this.exe || !existsSync(this.exe)) throw new Error('oryvex-free.exe is missing; reinstall OryvexVPN')
    return this.run(this.exe, args, (line) => {
      let e: FreeEvent
      try {
        e = JSON.parse(line) as FreeEvent
      } catch {
        return this.log(`[${tag}] ${line}`)
      }
      if (e.type === 'log') this.log(`[${tag}] ${e.text}`, e.warn ? 'warn' : 'info')
      onEvent(e)
    })
  }

  // ---------- VeePN, 1VPN and VPN Gate ----------

  private places: Partial<Record<PlacesKind, FreePlace[]>> = {}
  onPlaces?: () => void

  /** The locations a network offered last; empty until it has been asked once. */
  knownPlaces(kind: PlacesKind): FreePlace[] {
    if (!this.places[kind]) {
      try {
        this.places[kind] = (JSON.parse(readFileSync(join(this.dataDir, `${kind}.json`), 'utf8')) as { places?: FreePlace[] }).places ?? []
      } catch {
        if (kind === 'tor' && this.torExe) {
          try {
            const bundled = JSON.parse(readFileSync(join(dirname(this.torExe), 'tor-countries.json'), 'utf8')) as { places?: FreePlace[] }
            if (Array.isArray(bundled.places) && bundled.places.length) {
              this.places.tor = bundled.places
              return this.places.tor
            }
          } catch {}
        }
        return []
      }
    }
    return this.places[kind] ?? []
  }

  /** Applies freshly downloaded Mirror JSON directly into memory + disk cache for a free way. */
  applyMirrorPlaces(kind: PlacesKind, rawText: string): FreePlace[] {
    try {
      const data = JSON.parse(rawText) as { places?: FreePlace[]; countries?: Array<{ code: string; name: string }> }
      const raw = Array.isArray(data.places) && data.places.length
        ? data.places
        : Array.isArray(data.countries)
          ? data.countries.map((c) => ({ code: c.code, country: c.code, name: c.name }))
          : []
      if (raw.length) {
        this.places[kind] = raw
        try {
          mkdirSync(this.dataDir, { recursive: true })
          writeFileSync(join(this.dataDir, `${kind}.json`), JSON.stringify({ places: raw }))
        } catch {}
        this.onPlaces?.()
        return raw
      }
    } catch {}
    return []
  }

  private async fetchMirrorPlaces(kind: PlacesKind): Promise<FreePlace[]> {
    const fileMap: Record<PlacesKind, string> = {
      lantern: 'lantern-countries.json',
      veepn: 'veepn-servers.json',
      onevpn: 'onevpn-servers.json',
      vpngate: 'vpngate-places.json',
      tor: 'tor-countries.json',
    }
    const file = fileMap[kind]
    if (!file) return []
    for (const url of mirrorUrls(file)) {
      try {
        const res = await fetch(url, { signal: AbortSignal.timeout(8000) })
        if (!res.ok) continue
        const applied = this.applyMirrorPlaces(kind, await res.text())
        if (applied.length) return applied
      } catch {}
    }
    return []
  }

  /** Refreshes all free-way location lists from Mirror (overwriting stale local caches). */
  async refreshAllMirrorPlaces(): Promise<void> {
    const kinds: PlacesKind[] = ['lantern', 'veepn', 'onevpn', 'vpngate', 'tor']
    await Promise.all(kinds.map((k) => this.fetchMirrorPlaces(k).catch(() => [])))
  }

  /** Asks a network for its locations, preferring OryvexVPN Mirror first so it never hangs on blocked APIs. */
  async findPlaces(kind: PlacesKind): Promise<FreePlace[]> {
    const known = this.knownPlaces(kind)
    if (known.length) return known
    const mirrored = await this.fetchMirrorPlaces(kind)
    if (mirrored.length) return mirrored
    if (kind === 'tor') return this.places.tor ?? []
    if (!this.installed(kind)) return []
    if (kind === 'lantern') {
      await new Promise<void>((resolve) => {
        this.forgetBrokenLanternServers(join(this.dataDir, 'lantern'))
        const child = this.run(this.lanternExe!, ['--list', '--data', join(this.dataDir, 'lantern'), '--timeout', '90s'], (line) => this.lanternLine(line))
        child.once('close', () => resolve())
      })
      return this.places.lantern ?? []
    }
    await new Promise<void>((resolve) => {
      const child = this.runFree([kind, '--locations', '--dir', this.dataDir], kind, (e) => e.type === 'locations' && (this.places[kind] = e.locations))
      child.once('close', () => resolve())
    })
    return this.places[kind] ?? []
  }


  async openNetwork(kind: PlacesKind, location: string | undefined, o: OpenOptions, warpBootstrap?: () => Promise<Opened | undefined>): Promise<Opened> {
    const loc = normalizeLocationCode(kind, location)
    const canBootstrap = !o.through && (!!warpBootstrap || this.installed('tor'))
    try {
      return await this.startNetwork(kind, loc, o, undefined, !canBootstrap)
    } catch (e) {
      if (o.cancelled()) throw e
      if (o.through || !canBootstrap) throw e
      const isSignIn = e instanceof SignInError
      const targetLoc = loc
      // 1. Lightweight API sign-in bootstrap via local WARP (--api-proxy only; never tunnel through WARP when o.noWarpFallback is set).
      if ((isSignIn || !o.noWarpFallback) && warpBootstrap) {
        this.log(`${WAY_NAMES[kind]}: direct ${isSignIn ? 'sign-in' : 'connection'} failed (${e instanceof Error ? e.message : e}); bootstrapping API via local WARP`, 'warn')
        if (!o.cancelled()) o.progress?.(`Signing in to ${WAY_NAMES[kind]} through WARP`)
        const warp = await warpBootstrap().catch((why: Error) => {
          if (o.cancelled()) throw why
          this.log(`${WAY_NAMES[kind]}: local WARP bootstrap unavailable (${why.message})`, 'warn')
          return undefined
        })
        if (warp) {
          if (isSignIn) {
            try {
              const direct = await this.startNetwork(kind, targetLoc, o, warp.port, true)
              await warp.stop().catch(() => undefined)
              return direct
            } catch (directErr) {
              if (o.cancelled() || o.noWarpFallback) {
                await warp.stop().catch(() => undefined)
                throw directErr
              }
              this.log(`${WAY_NAMES[kind]}: direct servers unreachable after WARP sign-in; tunneling ${WAY_NAMES[kind]} through WARP`, 'warn')
            }
          }
          if (!o.noWarpFallback) {
            try {
              const inner = await this.startNetwork(kind, targetLoc, { ...o, through: warp.port, inside: 'warp-fallback' }, undefined, true)
              return {
                port: inner.port,
                child: inner.child,
                via: `${WAY_NAMES[kind]} via WARP`,
                stop: async () => {
                  await inner.stop().catch(() => undefined)
                  await warp.stop().catch(() => undefined)
                }
              }
            } catch (innerErr) {
              await warp.stop().catch(() => undefined)
              if (o.cancelled() || !isSignIn || !this.installed('tor')) throw innerErr
            }
          } else {
            await warp.stop().catch(() => undefined)
          }
        }
      }
      // 2. Fallback to Tor API sign-in (--api-proxy only) if WARP wasn't available.
      if (!isSignIn || !this.installed('tor')) throw e
      this.log(`${WAY_NAMES[kind]}: signing in from this network gives no server (${e.message}), so OryvexVPN signs in through Tor`, 'warn')
      if (!o.cancelled()) o.progress?.(`Signing in to ${WAY_NAMES[kind]} through Tor`)
      const tor = await this.openTor(undefined, { ...o, progress: undefined, apart: `sign-in-${kind}` }).catch((why: Error) => {
        if (o.cancelled()) throw why
        this.log(`${WAY_NAMES[kind]}: Tor didn't open either (${why.message}), so OryvexVPN goes on asking from here`, 'warn')
      })
      if (!tor) return await this.startNetwork(kind, targetLoc, o, undefined, true)
      try {
        return await this.startNetwork(kind, targetLoc, o, tor.port, true)
      } finally {
        await tor.stop()
      }
    }
  }

  private async startNetwork(kind: PlacesKind, location: string | undefined, o: OpenOptions, signInThrough?: number, patient = false): Promise<Opened> {
    mkdirSync(this.dataDir, { recursive: true })
    const port = await freePort()
    const args = [kind, '--bind', `127.0.0.1:${port}`, '--dir', this.dataDir]
    if (location) args.push('--region', location)
    if (o.through) args.push('--upstream', `127.0.0.1:${o.through}`)
    if (patient) args.push('--patient')
    if (signInThrough) args.push('--api-proxy', `127.0.0.1:${signInThrough}`)
    let ready = false
    let failure: Error | undefined
    const child = this.runFree(args, kind, (e) => {
      if (e.type === 'locations' && e.locations) {
        this.places[kind] = e.locations
        this.onPlaces?.()
      }
      if (e.type === 'ready') ready = true
      if (e.type === 'error') failure = e.signIn ? new SignInError(e.text) : new Error(e.text)
    })
    const opened = { port, child, stop: () => this.kill(child) }
    const deadline = Date.now() + FREE_READY_MS
    while (!ready) {
      if (o.cancelled() || Date.now() > deadline || child.exitCode !== null) {
        await this.kill(child)
        throw failure ?? new Error(o.cancelled() ? 'Cancelled' : `${WAY_NAMES[kind]} did not connect within ${FREE_READY_MS / 1000} s`)
      }
      await new Promise((r) => setTimeout(r, 150))
    }
    return opened
  }

  // ---------- Tor ----------

  private get torDir(): string {
    return join(this.dataDir, 'tor')
  }
  private torState(): TorState {
    try {
      return JSON.parse(readFileSync(join(this.torDir, 'state.json'), 'utf8')) as TorState
    } catch {
      return {}
    }
  }
  private saveTorState(change: Partial<TorState>): void {
    mkdirSync(this.torDir, { recursive: true })
    writeFileSync(join(this.torDir, 'state.json'), JSON.stringify({ ...this.torState(), ...change }))
  }

  /** The user's own bridges, one per line. */
  get ownBridges(): string[] {
    try {
      return bridgeLines(readFileSync(join(this.torDir, 'own-bridges.txt'), 'utf8'))
    } catch {
      return []
    }
  }
  setOwnBridges(text: string): string[] {
    const lines = bridgeLines(text)
    mkdirSync(this.torDir, { recursive: true })
    writeFileSync(join(this.torDir, 'own-bridges.txt'), lines.join('\n'))
    this.saveTorState({ answered: undefined, last: lines.length ? 'bridges' : undefined })
    return lines
  }

  /** The ones the Tor Project suggested, to take along; and taking them in from a kit (see kit.ts). */
  get suggestedBridges(): string[] {
    return this.torState().fetched ?? []
  }
  addSuggestedBridges(lines: string[]): void {
    this.saveTorState({ fetched: [...new Set([...this.suggestedBridges, ...lines])].slice(0, 200), answered: undefined })
  }
  /** How many answered the last test. */
  get bridgesAnswered(): number {
    return this.torState().answered?.length ?? 0
  }

  /** The bridges the Tor Project ships with its programs. */
  private shipped(kind: 'obfs4' | 'snowflake' | 'meek'): string[] {
    try {
      const config = JSON.parse(readFileSync(join(dirname(this.torExe!), 'pt_config.json'), 'utf8')) as { bridges?: Record<string, string[]> }
      return bridgeLines((config.bridges?.[kind] ?? []).join('\n'))
    } catch {
      return []
    }
  }

  /** Asks the Tor Project which bridges it suggests for Iran, at most once a day. `ask` is a fetch that may go through a tunnel. */
  async refreshBridges(ask: (url: string, init: RequestInit) => Promise<Response> = (u, i) => fetch(u, i)): Promise<void> {
    if (Date.now() - (this.torState().fetchedAt ?? 0) < BRIDGES_FRESH_MS) return
    try {
      const res = await ask(BRIDGES_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/vnd.api+json' },
        body: JSON.stringify({ country: 'ir', transports: ['obfs4', 'webtunnel', 'snowflake'] }),
        signal: AbortSignal.timeout(8000)
      })
      const j = (await res.json()) as { settings?: { bridges?: { bridge_strings?: string[] } }[] }
      const lines = bridgeLines((j.settings ?? []).flatMap((s) => s.bridges?.bridge_strings ?? []).join('\n'))
      if (!lines.length) return
      this.log(`Tor: the Tor Project suggested ${lines.length} bridge(s) for Iran`)
      this.saveTorState({ fetched: lines, fetchedAt: Date.now() })
    } catch {
      // Blocked on many networks in Iran: the bridges that ship with Tor are still there.
    }
  }

  private testingBridges?: Promise<{ line: string; ms: number }[]>

  /**
   * Tests the user's own bridges (or, without any, the suggested and shipped ones) with each bridge's real
   * handshake and returns the ones that answered, fastest first.
   */
  testBridges(progress?: (text: string) => void): Promise<{ line: string; ms: number }[]> {
    this.testingBridges ??= this.runBridgeTest(progress).finally(() => (this.testingBridges = undefined))
    return this.testingBridges
  }

  private async runBridgeTest(progress?: (text: string) => void): Promise<{ line: string; ms: number }[]> {
    if (!this.installed('tor')) throw new Error('Tor (tor.exe) is missing; reinstall OryvexVPN')
    const own = this.ownBridges
    if (!own.length) {
      progress?.('Tor: refreshing curated WebTunnel & obfs4 bridge pool…')
      await this.refreshBridges()
    }
    const lines = (own.length ? own : [...(this.torState().fetched ?? []), ...this.shipped('obfs4')]).filter((l) => /^(obfs4|webtunnel) /.test(l))
    if (!lines.length) return []
    progress?.(`Tor: auto-testing ${lines.length} bridges (WebTunnel / obfs4)…`)
    mkdirSync(this.torDir, { recursive: true })
    const file = join(this.torDir, 'to-test.txt')
    writeFileSync(file, lines.join('\n'))
    const found: { line: string; ms: number }[] = []
    await new Promise<void>((resolve) => {
      const child = this.runFree(['bridges', '--lyrebird', join(dirname(this.torExe!), 'lyrebird.exe'), '--file', file, '--dir', this.torDir, '--want', String(TOR_BRIDGES_WANTED)], 'tor', (e) => {
        if (e.type === 'bridge' && e.text) {
          found.push({ line: e.text, ms: e.ms ?? 0 })
          const kindLabel = e.text.startsWith('webtunnel ') ? 'WebTunnel' : 'obfs4'
          progress?.(`Tor: ${found.length}/${TOR_BRIDGES_WANTED} working bridges (${kindLabel}, ${e.ms ?? 0}ms)…`)
        }
      })
      child.once('close', () => resolve())
    })
    this.saveTorState({ answered: found.map((f) => f.line) })
    if (found.length) progress?.(`Tor: ${found.length} working bridge(s) ready — starting tunnel…`)
    return found
  }

  private async linesFor(way: TorWay, progress?: (text: string) => void): Promise<string[]> {
    const own = this.ownBridges
    const fetched = this.torState().fetched ?? []
    if (way === 'snowflake') return [...own, ...fetched, ...this.shipped('snowflake')].filter((l) => l.startsWith('snowflake ')).slice(0, 2)
    if (way === 'meek') return [...own, ...this.shipped('meek')].filter((l) => l.startsWith('meek_lite ')).slice(0, 1)
    return (await this.testBridges(progress)).slice(0, TOR_BRIDGES_WANTED).map((b) => b.line)
  }

  /**
   * Opens Tor. Straight to it, over bridges and over snowflake are tried side by side, starting with what
   * worked last; the first that really carries traffic stays. Inside another tunnel it goes straight.
   */
  // ---------- Lantern ----------

  /**
   * Lantern's own core, running as a local proxy: it fetches Lantern's servers (through its own ways
   * past filtering) and picks one itself. Without a relay it runs exactly as since 0.9.14. Inside a relay
   * (`o.through`) it gets --through: its servers are dialled through the relay's local SOCKS (OryvexVPN's
   * small hook inside its core), and that run keeps its files in lantern-relay, copied from lantern at
   * each start and never copied back, so a relay can't change how Lantern runs without one.
   */
  /** Lantern's countries, as its helper reports them; saved for the next start, as with the other networks. */
  private lanternLine(line: string): boolean {
    const found = line.match(/^(?:ORYVEX|BRIDGE)-LANTERN PLACES (.+)$/)
    if (!found) return false
    try {
      const places = JSON.parse(found[1]) as FreePlace[]
      if (places.length) {
        this.places.lantern = places
        writeFileSync(join(this.dataDir, 'lantern.json'), JSON.stringify({ places }))
        this.onPlaces?.()
      }
    } catch {
      // A line cut short: the next start reports them again.
    }
    return true
  }

  /**
   * Test 0.9.13 saved Lantern's servers pointing at a relay of its own ("bridge-upstream"), which this
   * version doesn't have, so Lantern would never connect again. Such a list is dropped; Lantern fetches
   * a fresh one. Its settings and device id stay.
   */
  private forgetBrokenLanternServers(data: string): void {
    for (const name of ['servers.json', 'servers-detours.json', 'debug-box-options.json']) {
      const file = join(data, name)
      try {
        if (existsSync(file) && readFileSync(file, 'utf8').includes('bridge-upstream')) {
          rmSync(file, { force: true })
          this.log(`Lantern: dropped its saved ${name} from test 0.9.13; it fetches a fresh one`, 'warn')
        }
      } catch {
        // Lantern will say what it can't read.
      }
    }
  }

  async openLantern(location: string | undefined, o: OpenOptions): Promise<Opened> {
    if (!this.installed('lantern')) throw new Error('Lantern (oryvex-lantern.exe) is missing; reinstall OryvexVPN')
    const loc = normalizeLocationCode('lantern', location)
    const port = await freePort()
    const data = join(this.dataDir, 'lantern')
    mkdirSync(data, { recursive: true })
    mkdirSync(this.dataDir, { recursive: true })
    this.forgetBrokenLanternServers(data)
    this.log(`Lantern: connecting${loc ? `, leaving from ${loc}` : ''}${o.through ? ` through local SOCKS ${o.through}` : ''}`)
    if (!o.cancelled()) o.progress?.('Connecting to Lantern')
    let ready = false
    let problem = ''
    // Its last lines, and a Go crash's first line, for when it stops without saying why.
    const tail: string[] = []
    let crash = ''
    const args = ['--port', String(port), '--data', data, '--timeout', `${LANTERN_READY_MS / 1000}s`, ...(loc ? ['--country', loc] : [])]
    if (o.through) args.push('--through', `127.0.0.1:${o.through}`)
    const child = this.run(this.lanternExe!, args, (line) => {
      if (!line.startsWith('ORYVEX-LANTERN ') && !line.startsWith('BRIDGE-LANTERN ')) {
        tail.push(line)
        if (tail.length > LANTERN_TAIL) tail.shift()
        if (!crash && LANTERN_CRASH.test(line)) crash = line
      }
      if (this.lanternLine(line)) return
      const cap = line.match(/^(?:ORYVEX|BRIDGE)-LANTERN CAP (.+)$/)
      if (cap) {
        try {
          const c = JSON.parse(cap[1]) as { enabled?: boolean; usage?: { bytesAllotted?: string; bytesUsed?: string; allotmentEndTime?: string } }
          const mb = (b?: string) => Math.round(Number(b ?? 0) / 1e6)
          if (c.enabled && c.usage) this.log(`Lantern: ${mb(c.usage.bytesUsed)} of ${mb(c.usage.bytesAllotted)} MB used; the free allowance renews ${c.usage.allotmentEndTime ?? 'later'}`)
        } catch {
          // Only shown in the log.
        }
        return
      }
      if (line.startsWith('ORYVEX-LANTERN READY') || line.startsWith('BRIDGE-LANTERN READY')) {
        ready = true
        return this.log(`Lantern: connected (local proxy ${port})`)
      }
      if (/could not|error|failed/i.test(line)) problem = line
      if (/could not|level=(WARN|ERROR)/.test(line)) this.log(`[lantern] ${line.slice(0, 300)}`, /could not|ERROR/.test(line) ? 'error' : 'warn')
    })
    const deadline = Date.now() + LANTERN_READY_MS + 10_000
    let verifyDeadline = 0
    while (Date.now() < deadline && !o.cancelled() && child.exitCode === null) {
      if (ready) {
        if (!verifyDeadline) {
          verifyDeadline = Math.min(deadline, Date.now() + 18_000)
          o.progress?.('Lantern: verifying tunnel traffic…')
        }
        if (Date.now() >= verifyDeadline) {
          this.log(`Lantern: local proxy ${port} came up but did not pass traffic within 18s`, 'warn')
          break
        }
        if (await answers(port, Math.min(6_000, verifyDeadline - Date.now()), o.cancelled)) {
          if (loc) {
            const locAc = new AbortController()
            const exit = await lookupExit(port, locAc.signal).catch(() => undefined)
            const actual = exit?.country?.toUpperCase()
            if (actual && actual !== loc.toUpperCase()) {
              await this.kill(child)
              throw new Error(`Lantern has no active server in ${loc} right now (routed via ${actual}). Pick another country or Fastest.`)
            }
          }
          return { port, child, stop: () => this.kill(child) }
        }
      }
      await new Promise((r) => setTimeout(r, 250))
    }
    const ended = child.exitCode !== null
    // Its last lines may still be on their way.
    if (ended) await new Promise((r) => setTimeout(r, 300))
    const code = child.exitCode ?? child.signalCode
    await this.kill(child)
    if (o.cancelled()) throw new Error('Cancelled')
    if (ended && tail.length) this.log(`Lantern stopped (exit ${code}); its last lines:\n${tail.map((l) => '  ' + l.slice(0, 300)).join('\n')}`, 'warn')
    const why = crash || problem || tail[tail.length - 1] || ''
    throw new Error(ended ? `Lantern stopped (${why ? `${why.slice(0, 200)}; ` : ''}exit ${code})` : ready ? 'Lantern connected, but nothing passed through it' : `Lantern did not connect within ${LANTERN_READY_MS / 1000} s`)
  }

  // ---------- Tor ----------

  private torScoreStore?: TorBridgeScoreStore
  private getTorScoreStore(): TorBridgeScoreStore {
    this.torScoreStore ??= new TorBridgeScoreStore(join(this.torDir, 'bridge-scores.json'))
    return this.torScoreStore
  }

  private buildSmartBridgePool(): { webtunnel: string[]; obfs4: string[]; snowflake: string[] } {
    const own = parseBridgeText(this.ownBridges.join('\n'))
    const fetched = parseBridgeText((this.torState().fetched ?? []).join('\n'))
    const shipped = parseBridgeText([...this.shipped('obfs4'), ...this.shipped('snowflake')].join('\n'))
    return mergeBridgePools(own, fetched, shipped)
  }

  async openTor(country: string | undefined, o: OpenOptions): Promise<Opened> {
    if (!this.installed('tor')) throw new Error('Tor (tor.exe) is missing; reinstall OryvexVPN')
    country = normalizeLocationCode('tor', country)
    if (o.through) return this.startTor('direct', country, o, TOR_INSIDE_MS)
    const last = this.torState().last
    if (!o.cancelled()) {
      o.progress?.('Tor: pre-scanning & racing parallel bridge waves…')
    }
    let won = false
    const ended = () => won || o.cancelled()
    const deadline = Date.now() + TOR_READY_MS
    let failed = 0
    const ways = Object.keys(TOR_STARTS) as TorWay[]
    const tries = ways.map(async (way) => {
      const begin = Date.now() + (last === undefined ? TOR_STARTS[way] : way === last ? 0 : Math.min(4_000, TOR_LAST_ALONE_MS) + TOR_STARTS[way])
      // Doesn't wait once every way that has started is out.
      while (Date.now() < begin && !ended() && failed === 0) await new Promise((r) => setTimeout(r, 150))
      if (ended()) throw new Error('not needed')
      try {
        const opened = way === 'bridges'
          ? await this.startTorBridgeWaves(country, { ...o, cancelled: ended }, deadline)
          : await this.startTor(way, country, { ...o, cancelled: ended }, deadline - Date.now())
        if (won) {
          await opened.stop()
          throw new Error('not needed')
        }
        won = true
        this.saveTorState({ last: way })
        return opened
      } catch (e) {
        failed++
        throw e
      }
    })
    return Promise.any(tries).catch((e: AggregateError) => {
      if (o.cancelled()) throw new Error('Cancelled')
      throw new Error(`Tor could not connect on this network (${e.errors.map((x, i) => `${ways[i]}: ${x instanceof Error ? x.message : x}`).join('; ')})`)
    })
  }

  /**
   * Multi-wave bridge racing:
   * 1. Parallel reachability pre-scan of WebTunnel/obfs4 candidates (3.5s cap)
   * 2. Per-network score ranking + 30-min cooldown via TorBridgeScoreStore
   * 3. Sequential Waves 1..5 with mixed transports (WebTunnel + obfs4 + Snowflake AMP-cache)
   * 4. Automatic TLS ClientHello fragmentation via TorFragmentProxy when WebTunnel is present
   */
  private async startTorBridgeWaves(country: string | undefined, o: OpenOptions, deadline: number): Promise<Opened> {
    if (!this.ownBridges.length) await this.refreshBridges().catch(() => undefined)
    const pool = this.buildSmartBridgePool()
    const scoreStore = this.getTorScoreStore()
    const netKey = 'default'
    const scanTargets = [...pool.webtunnel, ...pool.obfs4]
    if (scanTargets.length && !o.cancelled()) {
      o.progress?.(`Tor: pre-scanning ${Math.min(24, scanTargets.length)} bridges in parallel…`)
      const live = await preScanBridges(scanTargets, { maxProbe: 32, timeoutMs: 1_900, concurrency: 24, cancelled: o.cancelled })
      if (o.cancelled()) throw new Error('Cancelled')
      if (live.length) {
        this.log(`Tor: pre-scan found ${live.length}/${Math.min(24, scanTargets.length)} reachable bridge(s) (best ${live[0].ms}ms)`)
        for (const item of live.slice(0, 8)) scoreStore.recordSuccess(netKey, item.line, item.ms)
      }
    }
    if (o.cancelled()) throw new Error('Cancelled')
    const waves = buildTorWaves(pool, scoreStore, netKey).filter((w) => w.bridges.length > 0)
    if (!waves.length) throw new Error('no bridge available')
    let lastErr: unknown
    for (let idx = 0; idx < waves.length; idx++) {
      if (o.cancelled() || Date.now() >= deadline) break
      const wave = waves[idx]
      const remaining = deadline - Date.now()
      const waveBudget = idx === waves.length - 1 ? remaining : Math.min(remaining, idx === 0 ? 16_000 : 18_000)
      if (waveBudget < 8_000) break
      this.log(`Tor: wave ${wave.waveNumber}/${waves.length} — racing ${wave.bridges.length} bridge(s) (WebTunnel=${wave.webtunnel.length}, obfs4=${wave.obfs4.length}, Snowflake=${wave.snowflake.length})`)
      o.progress?.(`Tor: wave ${wave.waveNumber}/${waves.length} (${wave.bridges.length} bridges)…`)
      const t0 = Date.now()
      try {
        const opened = await this.startTor('bridges', country, o, waveBudget, wave.bridges, wave.waveNumber)
        const rtt = Math.max(50, Date.now() - t0)
        for (const b of wave.bridges.slice(0, 4)) scoreStore.recordSuccess(netKey, b, rtt)
        return opened
      } catch (err) {
        lastErr = err
        if (!o.cancelled()) {
          for (const b of wave.bridges.filter((x) => !x.startsWith('snowflake ')).slice(0, 4)) scoreStore.recordFailure(netKey, b)
          this.log(`Tor: wave ${wave.waveNumber}/${waves.length} did not bootstrap (${err instanceof Error ? err.message : err})`, 'warn')
        }
      }
    }
    throw lastErr instanceof Error ? lastErr : new Error('no bridge wave bootstrapped')
  }

  private async startTor(way: TorWay, country: string | undefined, o: OpenOptions, timeoutMs: number, explicitBridges?: string[], waveNumber?: number): Promise<Opened> {
    const bridges = explicitBridges ?? (way === 'direct' ? undefined : await this.linesFor(way, o.progress))
    if (o.cancelled()) throw new Error('Cancelled')
    if (bridges && !bridges.length) throw new Error('no bridge answered')
    const port = await freePort()
    let fragProxy: TorFragmentProxy | undefined
    let effectiveThrough = o.through
    if (!effectiveThrough && way === 'bridges' && bridges?.some((b) => b.startsWith('webtunnel '))) {
      try {
        const fp = new TorFragmentProxy()
        effectiveThrough = await fp.start()
        fragProxy = fp
      } catch {
        fragProxy = undefined
      }
    }
    // One folder belongs to one running tor.
    const data = join(this.torDir, ...(o.apart ? [o.apart] : []), o.through ? `inside-${o.inside ?? 'tunnel'}` : way)
    mkdirSync(data, { recursive: true })
    const file = join(data, 'oryvex.torrc')
    writeFileSync(file, torrc({ port, data, geoip: join(dirname(this.torExe!), 'geoip'), country, through: effectiveThrough, bridges }))
    const name = way === 'direct' ? (o.through ? 'inside the tunnel' : 'straight') : way === 'bridges' ? `over ${bridges!.length} bridge(s)` : `over ${way}`
    const wayLabel = way === 'direct'
      ? (o.through ? `via ${o.inside ?? 'relay'}` : 'Direct')
      : way === 'bridges'
        ? (waveNumber ? `Wave ${waveNumber}` : `Bridges (${bridges!.length})`)
        : way === 'snowflake'
          ? 'Snowflake'
          : 'Meek'
    this.log(`Tor: connecting ${name}${country ? `, leaving from ${country.toUpperCase()}` : ''}`)
    if (!o.cancelled()) o.progress?.(`Tor (${wayLabel}): bootstrapping…`)
    let percent = 0
    let problem = ''
    const child = this.run(
      this.torExe!,
      ['-f', file, '--defaults-torrc', 'none-here', '--ignore-missing-torrc'],
      (line) => {
        const text = line.replace(/^\w{3} \d+ [\d:.]+ /, '')
        const at = text.match(/Bootstrapped (\d+)%(?: \([^)]+\):\s*(.+))?/)
        if (at) {
          percent = Number(at[1])
          const stage = at[2]?.trim()
          o.progress?.(stage ? `Tor (${wayLabel}): ${percent}% — ${stage}` : `Tor (${wayLabel}): ${percent}%`)
          if (percent % 25 === 0 || percent === 15) this.log(`[tor ${way}] ${text.replace(/^\[\w+\] /, '')}`)
          // tor takes a Windows path written with / for a relative one, and warns; it uses it right.
        } else if (/^\[(err|warn)\]/.test(text) && !text.includes('is relative and will resolve')) {
          problem = text.replace(/^\[\w+\] /, '')
          this.log(`[tor ${way}] ${problem}`, /^\[err/.test(text) ? 'error' : 'warn')
        }
      },
      dirname(this.torExe!)
    )
    const deadline = Date.now() + timeoutMs
    while (Date.now() < deadline && !o.cancelled() && child.exitCode === null) {
      if (percent === 100 && (await answers(port, 8_000, o.cancelled))) {
        return {
          port,
          child,
          via: way === 'direct' ? undefined : way,
          stop: async () => {
            await this.kill(child)
            fragProxy?.stop()
          }
        }
      }
      await new Promise((r) => setTimeout(r, 250))
    }
    const ended = child.exitCode !== null
    await this.kill(child)
    fragProxy?.stop()
    if (o.cancelled()) throw new Error('Cancelled')
    throw new Error(ended ? `stopped${problem ? ` (${problem.slice(0, 160)})` : ''}` : `stuck at ${percent}%`)
  }
}
