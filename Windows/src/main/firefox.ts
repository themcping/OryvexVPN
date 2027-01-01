// Firefox VPN: Mozilla's free proxies (the VPN built into Firefox), reached through Arman VPN's core
// (github.com/armanlife/arman-vpn-client, GPL-3.0). OryvexVPN ships arman-vpn-core.exe renamed to
// oryvex-fox.exe, otherwise unmodified, runs it as a separate program, drives it through its local
// control API (core/doc/DASHBOARD.md), and points sing-box at the SOCKS5 port it opens. The user signs in with their own Mozilla account; Arman keeps
// the account in OryvexVPN's own folder for it. Not made, owned, sponsored or endorsed by Mozilla.
import { spawn, type ChildProcess } from 'node:child_process'
import { existsSync, mkdirSync, readdirSync, readFileSync, unlinkSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import type { FirefoxAccount, FirefoxInfo, FirefoxLocation, FirefoxSignIn, ServerProfile } from '../shared/types'

export const FIREFOX_LINK = 'firefox://vpn'
/** How long the core gets to open its control API after it starts. */
const START_MS = 20_000
/** How long a connect may take: the first one may sign in again and pick a server. */
export const FIREFOX_CONNECT_MS = 60_000
/** What connecting says when no Mozilla account is ready to be used. */
export const FIREFOX_SIGN_IN = 'Sign in to Firefox VPN first: Free page, Firefox VPN'
/** Opening the Firefox VPN card measures the locations by itself at most this often. */
const PING_AGAIN_MS = 10 * 60 * 1000

export function newFirefoxServer(id: string): ServerProfile {
  return {
    id,
    name: 'Firefox VPN',
    protocol: 'firefox',
    server: 'Firefox VPN',
    port: 0,
    link: FIREFOX_LINK,
    // Only a placeholder: OryvexVPN connects through the core's local SOCKS port.
    outbound: { type: 'firefox' },
    firefox: {}
  }
}

export function isFirefox(s: ServerProfile): boolean {
  return !!s.firefox
}

/** "127.0.0.1:10810" -> 10810. */
function portOf(listen: string | undefined, fallback: number): number {
  const n = Number(listen?.split(':').pop())
  return Number.isInteger(n) && n > 0 ? n : fallback
}

type Json = Record<string, unknown>

export class FirefoxVpn {
  private child?: ChildProcess
  private starting?: Promise<void>
  private token = ''
  private panelPort = 10820
  private attachedExternal = false
  private lastFailedAt = 0
  private failCount = 0

  constructor(
    private readonly exe: string | undefined,
    private readonly dataDir: string,
    private readonly log: (text: string, level?: 'info' | 'warn' | 'error') => void
  ) {}

  get installed(): boolean {
    return !!this.exe && existsSync(this.exe)
  }

  hasSavedAccount(): boolean {
    return existsSync(join(this.dataDir, 'config.json')) || existsSync(join(this.dataDir, 'local-api.token'))
  }

  private async tryAttachExisting(tokenFile: string): Promise<boolean> {
    if (!existsSync(tokenFile)) return false
    const existingToken = readFileSync(tokenFile, 'utf8').trim()
    if (!existingToken) return false
    try {
      const config = JSON.parse(readFileSync(join(this.dataDir, 'config.json'), 'utf8')) as { dashboard?: { listen?: string } }
      this.panelPort = portOf(config.dashboard?.listen, 10820)
    } catch {
      this.panelPort = 10820
    }
    this.token = existingToken
    if (await this.call('GET', '/api/status', undefined, 2_500).then(() => true, () => false)) {
      this.child = undefined
      this.attachedExternal = true
      this.log(`Attached to running Firefox VPN core (local API port ${this.panelPort})`, 'info')
      await this.clearStaleRelay()
      return true
    }
    this.token = ''
    return false
  }

  private async clearStaleRelay(): Promise<void> {
    await this.call<{ config?: { network?: { upstream_proxy_enabled?: boolean } } }>('GET', '/api/settings')
      .then(async (r) => {
        const config = r.config
        if (!config?.network?.upstream_proxy_enabled) return
        await this.call('PUT', '/api/settings', { config: { ...config, network: { ...config.network, upstream_proxy_enabled: false, upstream_proxy: '' } } })
      })
      .catch(() => undefined)
  }

  /** Starts the core if it isn't running, and waits until its control API answers. */
  async ensure(): Promise<void> {
    if (this.child && this.child.exitCode === null && this.token) return
    if (this.attachedExternal && this.token && (await this.call('GET', '/api/status', undefined, 2_000).then(() => true, () => false))) return
    this.attachedExternal = false
    const backoffMs = Math.min(60_000, 3_000 * Math.pow(2, Math.max(0, this.failCount - 1)))
    const sinceFail = Date.now() - this.lastFailedAt
    if (this.lastFailedAt > 0 && sinceFail >= 0 && sinceFail < backoffMs) {
      await new Promise((r) => setTimeout(r, backoffMs - sinceFail))
    }
    this.starting ??= this.start()
      .then(() => { this.lastFailedAt = 0; this.failCount = 0 })
      .catch((err) => { this.lastFailedAt = Date.now(); this.failCount = Math.min(this.failCount + 1, 6); throw err })
      .finally(() => (this.starting = undefined))
    return this.starting
  }

  private async start(retried = false): Promise<void> {
    if (!this.installed) throw new Error('The Firefox VPN core (oryvex-fox.exe) is missing; reinstall OryvexVPN')
    mkdirSync(this.dataDir, { recursive: true })
    const tokenFile = join(this.dataDir, 'local-api.token')
    if (await this.tryAttachExisting(tokenFile)) return
    // Port 10820 is not alive: proactively clear any stale lock/pid files before spawning to avoid exit code 3 loops.
    try {
      for (const f of readdirSync(this.dataDir)) {
        if (f.endsWith('.lock') || f.endsWith('.pid') || f === 'instance.lock') {
          unlinkSync(join(this.dataDir, f))
        }
      }
    } catch {
      // ignore cleanup errors
    }
    this.token = ''
    this.attachedExternal = false
    // "-app": the core lives as long as its stdin stays open, so it ends with OryvexVPN.
    const child = spawn(this.exe!, ['-app', '-data-dir', this.dataDir], { stdio: ['pipe', 'pipe', 'pipe'], windowsHide: true })
    this.child = child
    if (child.pid) {
      try { writeFileSync(join(this.dataDir, 'oryvex-fox.pid'), String(child.pid)) } catch {}
    }
    let failure = ''
    const onLine = (line: string) => {
      const text = line.trim()
      if (!text) return
      if (text.startsWith('app-error:')) failure = text.slice('app-error:'.length).trim()
      this.log(`[firefox] ${text}`)
    }
    for (const stream of [child.stdout, child.stderr]) {
      let rest = ''
      stream?.setEncoding('utf8')
      stream?.on('data', (chunk: string) => {
        const lines = (rest + chunk).split(/\r?\n/)
        rest = lines.pop() ?? ''
        lines.forEach(onLine)
      })
    }
    child.once('exit', (code) => {
      if (this.child === child) this.child = undefined
      // Never clear an attached external instance's token on exit code 3 (already_running).
      if (code !== 3 && !this.attachedExternal) this.token = ''
      if (code) this.log(`Firefox VPN core stopped (exit code ${code})`, code === 3 ? 'info' : 'warn')
    })
    const deadline = Date.now() + START_MS
    let alreadyRunningAttempts = 0
    while (Date.now() < deadline) {
      // Exit code 3: another copy already serves this folder (or stale lock exists).
      if (child.exitCode !== null && child.exitCode !== 3) throw new Error(`The Firefox VPN core could not start${failure ? `: ${failure}` : ''}`)
      if (child.exitCode === 3) {
        if (await this.tryAttachExisting(tokenFile)) return
        alreadyRunningAttempts++
        if (alreadyRunningAttempts >= 3) {
          this.log('Firefox VPN core reported already_running (exit code 3) but local API is unreachable; clearing stale lock files', 'warn')
          try {
            for (const f of readdirSync(this.dataDir)) {
              if (f.endsWith('.lock') || f.endsWith('.pid') || f === 'instance.lock') {
                unlinkSync(join(this.dataDir, f))
              }
            }
          } catch {
            // ignore cleanup errors
          }
          if (!retried) {
            await new Promise((r) => setTimeout(r, 500))
            return this.start(true)
          }
          throw new Error('Firefox VPN core lock is busy (exit code 3); please retry in a moment')
        }
        await new Promise((r) => setTimeout(r, 450))
        continue
      }
      if (existsSync(tokenFile)) {
        const candidate = readFileSync(tokenFile, 'utf8').trim()
        if (candidate) {
          this.token = candidate
          try {
            const config = JSON.parse(readFileSync(join(this.dataDir, 'config.json'), 'utf8')) as { dashboard?: { listen?: string } }
            this.panelPort = portOf(config.dashboard?.listen, 10820)
          } catch {
            this.panelPort = 10820
          }
          if (await this.call('GET', '/api/status', undefined, 2_000).then(() => true, () => false)) {
            await this.clearStaleRelay()
            return
          }
        }
      }
      await new Promise((r) => setTimeout(r, 300))
    }
    try { child.kill() } catch {}
    if (this.child === child) this.child = undefined
    throw new Error('The Firefox VPN core did not answer in time')
  }

  private async call<T = Json>(method: string, path: string, body?: unknown, timeoutMs = 15_000): Promise<T> {
    const res = await fetch(`http://127.0.0.1:${this.panelPort}${path}`, {
      method,
      // The core refuses every request but GET that doesn't say JSON (415 "requests must be JSON"),
      // even one without a body, such as removing an account.
      headers: { 'X-Local-Token': this.token, ...(method === 'GET' ? {} : { 'Content-Type': 'application/json' }) },
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: AbortSignal.timeout(timeoutMs)
    })
    const text = await res.text()
    const json = (text ? JSON.parse(text) : {}) as Json
    if (!res.ok) throw new Error(typeof json.error === 'string' ? json.error : `Firefox VPN core: ${res.status} ${res.statusText}`)
    return json as T
  }

  private async api<T = Json>(method: string, path: string, body?: unknown, timeoutMs?: number): Promise<T> {
    await this.ensure()
    return this.call<T>(method, path, body, timeoutMs)
  }

  async info(): Promise<FirefoxInfo> {
    if (!this.installed) return { installed: false, accounts: [], locations: [] }
    const [acc, loc] = await Promise.all([this.api<{ accounts?: Json[] }>('GET', '/api/accounts'), this.api<{ locations?: Json[] } | Json[]>('GET', '/api/locations').catch(() => [])])
    const accounts: FirefoxAccount[] = (acc.accounts ?? []).map((a) => {
      const usage = (a.usage ?? {}) as Json
      return {
        id: String(a.id),
        email: String(a.email ?? a.name ?? ''),
        status: String(a.status ?? ''),
        active: !!a.active,
        unlimited: !!usage.unlimited,
        limitBytes: typeof usage.limit_bytes === 'number' ? usage.limit_bytes : undefined,
        remainingBytes: typeof usage.remaining_bytes === 'number' ? usage.remaining_bytes : undefined,
        resetAt: typeof usage.reset_at === 'string' ? usage.reset_at : undefined
      }
    })
    const list = Array.isArray(loc) ? loc : (loc.locations ?? [])
    // "REC" is the core's own Recommended entry; the card has its own, which sends an empty country.
    const locations: FirefoxLocation[] = list.filter((l) => String(l.code ?? '').toUpperCase() !== 'REC').map((l) => ({
      code: String(l.code ?? ''),
      name: String(l.name ?? l.code ?? ''),
      city: typeof l.city === 'string' ? l.city : undefined,
      // -1 is a location that didn't answer, as OryvexVPN shows a timeout everywhere.
      pingMs: typeof l.ping_ms === 'number' ? l.ping_ms : l.ping_error ? -1 : undefined,
      recommended: !!l.recommended
    }))
    return { installed: true, accounts, locations: this.withSavedPings(locations), pinging: !!this.pingRun }
  }

  private signInOf(j: Json): FirefoxSignIn {
    return {
      id: String(j.id),
      step: String(j.step) as FirefoxSignIn['step'],
      message: typeof j.message === 'string' ? j.message : undefined,
      error: typeof j.error === 'string' ? j.error : undefined,
      errorCode: typeof j.error_code === 'string' ? j.error_code : undefined,
      captcha: typeof j.captcha === 'string' && j.captcha.startsWith('data:image/') ? j.captcha : undefined
    }
  }

  /** Each location's last measured ping, kept across restarts of the core and of OryvexVPN (see withSavedPings). */
  private savedPings?: Record<string, number>
  private get pingsFile(): string {
    return join(this.dataDir, 'oryvex-pings.json')
  }

  /** The core forgets its pings when it restarts: a location it hasn't measured since shows the last one OryvexVPN saw. */
  private withSavedPings(locations: FirefoxLocation[]): FirefoxLocation[] {
    if (!this.savedPings) {
      try {
        this.savedPings = JSON.parse(readFileSync(this.pingsFile, 'utf8')) as Record<string, number>
      } catch {
        this.savedPings = {}
      }
    }
    const saved = this.savedPings
    let changed = false
    const out = locations.map((l) => {
      if (l.pingMs !== undefined) {
        if (saved[l.code] !== l.pingMs) {
          saved[l.code] = l.pingMs
          changed = true
        }
        return l
      }
      return saved[l.code] !== undefined ? { ...l, pingMs: saved[l.code] } : l
    })
    if (changed) {
      try {
        mkdirSync(this.dataDir, { recursive: true })
        writeFileSync(this.pingsFile, JSON.stringify(saved))
      } catch {
        // Only for showing; the next measurement writes it again.
      }
    }
    return out
  }

  private pingRun?: Promise<FirefoxInfo>
  /** When OryvexVPN last started measuring the locations (this run). */
  private pingStartedAt = 0

  get pinging(): boolean {
    return !!this.pingRun
  }

  /**
   * Measures each location's real delay. Connected through Firefox VPN, the core measures through
   * its tunnel; otherwise it gets a pass of its own with the signed-in account (Arman 1.0.22,
   * Daemon.PingAll), so no connection is needed. Takes up to two minutes; a measurement already
   * running is shared. `fresh` also measures locations that were slow lately (the button).
   */
  pingLocations(fresh: boolean): Promise<FirefoxInfo> {
    this.pingStartedAt = Date.now()
    this.pingRun ??= this.api('POST', '/api/locations/ping', { fresh }, 150_000)
      .then(async () => {
        this.pingRun = undefined
        return this.info()
      })
      .finally(() => (this.pingRun = undefined))
    return this.pingRun
  }

  /** Worth measuring by itself: an account that can connect, and no measurement in the last PING_AGAIN_MS. */
  async wantsPing(): Promise<boolean> {
    if (!this.installed || this.pingRun || Date.now() - this.pingStartedAt < PING_AGAIN_MS) return false
    const { accounts } = await this.info()
    return accounts.some((a) => a.status === 'ready' || a.active)
  }

  async signIn(email: string, password: string): Promise<FirefoxSignIn> {
    // A combined tunnel that ended may have left the core dialing through a local port that is gone now.
    await this.setThrough(undefined).catch(() => undefined)
    return this.signInOf(await this.api('POST', '/api/signin', { email, password }))
  }

  async signInStep(id: string): Promise<FirefoxSignIn> {
    return this.signInOf(await this.api('GET', `/api/signin/${encodeURIComponent(id)}`))
  }

  async signInAnswer(id: string, value: string): Promise<FirefoxSignIn> {
    return this.signInOf(await this.api('POST', `/api/signin/${encodeURIComponent(id)}`, { value }))
  }

  async signInCancel(id: string): Promise<void> {
    await this.api('DELETE', `/api/signin/${encodeURIComponent(id)}`).catch(() => undefined)
  }

  async removeAccount(id: string): Promise<void> {
    await this.api('DELETE', `/api/accounts/${encodeURIComponent(id)}`)
  }

  /** Sends everything the core dials through the local SOCKS proxy on `port` (another tunnel), or straight out again without one. */
  private async setThrough(port: number | undefined): Promise<void> {
    type Network = { upstream_proxy_enabled?: boolean; upstream_proxy_type?: string; upstream_proxy?: string }
    const { config } = await this.api<{ config?: Json & { network?: Network } }>('GET', '/api/settings')
    const n = config?.network
    if (!config || !n) {
      if (port) throw new Error('This Firefox VPN core can not run inside another tunnel')
      return
    }
    const address = port ? `127.0.0.1:${port}` : ''
    if (!!n.upstream_proxy_enabled === !!port && (!port || n.upstream_proxy === address)) return
    await this.api('PUT', '/api/settings', { config: { ...config, network: { ...n, upstream_proxy_enabled: !!port, upstream_proxy: address } } })
  }

  /**
   * Turns the proxy on (in `country`, or the recommended one) and returns its local SOCKS port once
   * a request gets through it; `ping` makes that request.
   */
  async connect(country: string | undefined, ping: (port: number) => Promise<boolean>, cancelled: () => boolean, timeoutMs = FIREFOX_CONNECT_MS, through?: number): Promise<number> {
    const { accounts } = await this.info()
    if (!accounts.some((a) => a.status === 'ready' || a.active)) throw new Error(FIREFOX_SIGN_IN)
    await this.setThrough(through)
    await this.api('POST', '/api/location', { country: country ?? '' })
    if (cancelled()) throw new Error('Cancelled')
    await this.api('POST', '/api/power', { on: true })
    const deadline = Date.now() + timeoutMs
    while (Date.now() < deadline) {
      if (cancelled()) throw new Error('Cancelled')
      const s = await this.api<{ proxy?: { listen?: string }; connect_failure?: Json | string | null; state?: { message?: string } }>('GET', '/api/status')
      if (s.connect_failure) {
        const f = s.connect_failure
        throw new Error(`Firefox VPN could not connect: ${typeof f === 'string' ? f : String(f.message ?? f.code ?? 'unknown reason')}`)
      }
      const port = portOf(s.proxy?.listen, 10810)
      if (await ping(port)) return port
      await new Promise((r) => setTimeout(r, 1500))
    }
    throw new Error('Firefox VPN did not connect in time')
  }

  /** Turns the proxy off; the core keeps running for the Firefox VPN card. */
  async disconnect(): Promise<void> {
    if (!this.child || !this.token) return
    await this.call('POST', '/api/power', { on: false }).catch(() => undefined)
    // Without the tunnel it went through, the core shouldn't keep dialing through its old port.
    await this.setThrough(undefined).catch(() => undefined)
  }

  /** Ends the core when OryvexVPN quits. */
  async quit(): Promise<void> {
    if (!this.child) return
    await this.call('POST', '/api/app/exit', {}).catch(() => undefined)
    this.child?.stdin?.end()
  }
}
