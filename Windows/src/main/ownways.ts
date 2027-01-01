// Ways the user sets up once, for days when the free ones don't open: Psiphon through a friend abroad who
// runs Conduit, the user's own script on Google, and a tunnel inside DNS questions to the user's own server.
// What they need is kept in own-ways.json in OryvexVPN's data folder and never leaves this computer, except
// in a link or a kit file the user makes to share.
//
// Psiphon through a friend is Psiphon's own "personal pairing", so it runs in the Psiphon program OryvexVPN
// already has. The other two are programs of their own (see scripts/fetch-core.mjs, fetchOwnWays).
import { createSocket } from 'node:dgram'
import { execFile } from 'node:child_process'
import { randomBytes } from 'node:crypto'
import { getServers } from 'node:dns'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { connect, createServer, type Server, type Socket } from 'node:net'
import { join } from 'node:path'
import type { DnsFound, DnsSetup, GoogleSetup, NimbexInfo, NimbexSetup, OryDriveInfo, OryDrivePollProfile, OryDriveRouteMode, OryDriveSetup, OryDriveUtlsProfile, OwnWaysInfo } from '../shared/types'
import type { OwnKind } from '../shared/ways'
import { answers, quickPing, trustOn } from './speedtest'
import { freePort } from './system'
import type { FreeWays, OpenOptions, Opened } from './ways'

interface SavedOryDrive {
  configText: string
  routeMode: OryDriveRouteMode
  googleIp: string
  frontSni: string
  sniRotation: boolean
  utlsProfile: OryDriveUtlsProfile
  tlsFragment: boolean
  fragmentBytes: number
  fragmentDelayMs: number
  autoScanEdgeIp: boolean
  pollProfile: OryDrivePollProfile
  burstPollMs: number
  pollMs: number
  transport: 'muxv5' | 'muxv4'
  timeoutSeconds: number
}

interface SavedNimbex {
  endpoints: string[]
  secret: string
  autoMode: boolean
  edgeIp: string
  sni: string
  tlsFragment: boolean
  fragmentBytes: number
  fragmentDelayMs: number
  mitmHttps: boolean
  installCa: boolean
  timeoutSec: number
  bypassDirect: string[]
}

interface Saved {
  friend?: { id: string; name?: string }
  google?: { ids: string[]; key: string }
  dns?: DnsSetup & { resolvers?: string[]; foundAt?: number }
  orydrive?: SavedOryDrive
  nimbex?: SavedNimbex
}

const ORYDRIVE_READY_MS = 60_000
const NIMBEX_READY_MS = 45_000
const DEFAULT_NIMBEX_BYPASS = ['*.ir', '*.local', '*.lan', 'localhost']

function normalizeNimbexEndpoints(raw: string[] | string): string[] {
  const parts = Array.isArray(raw) ? raw : String(raw ?? '').split(/[\r\n,\s]+/)
  const out: string[] = []
  for (const item of parts) {
    const t = String(item ?? '').trim()
    if (!t) continue
    if (/^https:\/\/script\.google\.com\/macros\/s\/[A-Za-z0-9_-]+\/exec/i.test(t)) {
      out.push(t)
    } else if (/^AKfyc[A-Za-z0-9_-]{20,200}$/.test(t)) {
      out.push(`https://script.google.com/macros/s/${t}/exec`)
    } else if (/^https?:\/\//i.test(t)) {
      out.push(t)
    }
  }
  return [...new Set(out)].slice(0, 16)
}

function waitForTcpListen(port: number, timeoutMs = 1500): Promise<boolean> {
  return new Promise((resolve) => {
    const sock = connect({ host: '127.0.0.1', port })
    let done = false
    const finish = (ok: boolean) => {
      if (done) return
      done = true
      clearTimeout(timer)
      sock.destroy()
      resolve(ok)
    }
    const timer = setTimeout(() => finish(false), timeoutMs)
    sock.once('connect', () => finish(true))
    sock.once('error', () => finish(false))
  })
}

/** The public key Psiphon signs its server list with: an overlay of the settings has to repeat it. */
const PSIPHON_ENTRY_KEY = 'sHuUVTWaRyh5pZwy4UguSgkwmBe0EHtJJkoF5WrxmvA='

const DNS_READY_MS = 90_000
const GOOGLE_READY_MS = 40_000
/** The certificate the Google relay makes on this computer, under this name. */
const GOOGLE_CA = 'MasterHttpRelayVPN'

/**
 * Open resolvers in Iran and abroad. When the international line is cut, the ones inside are often still
 * allowed to ask servers abroad; which ones changes, so each is tried (see findDns).
 */
const RESOLVERS = [
  '178.22.122.100', '185.51.200.2', '78.157.42.100', '78.157.42.101', '10.202.10.10', '10.202.10.11', '10.202.10.202', '10.202.10.102', '185.55.226.26', '185.55.225.25',
  '85.15.1.14', '85.15.1.15', '5.202.100.100', '5.202.100.101', '217.218.127.127', '217.218.155.155', '8.8.8.8', '1.1.1.1', '9.9.9.9'
]

const isIpv4 = (s: string) => /^(\d{1,3}\.){3}\d{1,3}$/.test(s) && s.split('.').every((n) => Number(n) < 256)
const isDomain = (s: string) => s.length <= 120 && /^([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,}$/i.test(s)

// ---------- links ----------

/**
 * A friend's pairing: the link Conduit shows (psiphon://pair/…), the web address around it, or the bare ID.
 * The ID is 32 bytes in base64 without padding.
 */
export function friendFrom(text: string): { id: string; name?: string } | undefined {
  const isId = (s: unknown): boolean => typeof s === 'string' && /^[A-Za-z0-9+/]{43}$/.test(s)
  const t = text.trim()
  if (isId(t)) return { id: t }
  const token = t.match(/\/pair\/([A-Za-z0-9_-]+)/)?.[1] ?? t.match(/^psiphon:\/\/pair\/?\?.*?\b(?:data|token)=([A-Za-z0-9_-]+)/)?.[1]
  if (!token) return undefined
  try {
    const { data } = JSON.parse(Buffer.from(token, 'base64url').toString('utf8')) as { data?: { id?: unknown; name?: unknown } }
    if (!isId(data?.id)) return undefined
    const name = typeof data?.name === 'string' ? data.name.replace(/[\x00-\x1f<>]/g, '').trim().slice(0, 40) : ''
    return { id: data!.id as string, name: name || undefined }
  } catch {
    return undefined
  }
}

const DNS_LINK = 'oryvex://dns/'
export function dnsLink(d: DnsSetup): string {
  return DNS_LINK + Buffer.from(JSON.stringify({ d: d.domain, k: d.key })).toString('base64url')
}

/** From the link the server's script prints, or typed by hand. Throws when it can't be right. */
export function dnsFrom(text: string | Partial<DnsSetup>): DnsSetup {
  let domain: unknown
  let key: unknown
  if (typeof text === 'string') {
    const token = text.trim().match(/^oryvex:\/\/dns\/([A-Za-z0-9_-]+)$/)?.[1]
    if (!token) throw new Error("This isn't a DNS tunnel link")
    try {
      ;({ d: domain, k: key } = JSON.parse(Buffer.from(token, 'base64url').toString('utf8')) as { d?: unknown; k?: unknown })
    } catch {
      throw new Error("This isn't a DNS tunnel link")
    }
  } else ({ domain, key } = text ?? {})
  const d = String(domain ?? '').trim().toLowerCase().replace(/\.$/, '')
  const k = String(key ?? '').trim()
  if (!isDomain(d)) throw new Error('The tunnel name has to be a domain, such as t.example.com')
  // It goes into the client's settings file between quotes.
  if (!/^[A-Za-z0-9_-]{16,64}$/.test(k)) throw new Error("The key isn't right; copy it again from the server")
  return { domain: d, key: k }
}

/** Google's IDs of the deployed script: the bare ID, or the address Google shows (…/macros/s/<ID>/exec). */
export function scriptIds(text: string): string[] {
  return [...new Set((text.match(/AKfyc[A-Za-z0-9_-]{20,200}/g) ?? []) as string[])].slice(0, 10)
}

// ---------- finding resolvers ----------

/** A DNS question for an address, as bytes. */
function question(name: string, id: number): Buffer {
  const head = Buffer.alloc(12)
  head.writeUInt16BE(id, 0)
  head.writeUInt16BE(0x0100, 2)
  head.writeUInt16BE(1, 4)
  const labels = name.split('.').map((l) => Buffer.concat([Buffer.from([l.length]), Buffer.from(l, 'ascii')]))
  return Buffer.concat([head, ...labels, Buffer.from([0, 0, 16, 0, 1])])
}

/** Whether this resolver brings questions to the tunnel's server and its answers back: only that server answers for a name made up just now. */
export function asksThrough(resolver: string, domain: string, ms: number, port = 53): Promise<number | undefined> {
  return new Promise((resolve) => {
    const id = randomBytes(2).readUInt16BE(0)
    const socket = createSocket('udp4')
    const began = Date.now()
    const end = (took?: number) => {
      clearTimeout(timer)
      clearTimeout(again)
      try {
        socket.close()
      } catch {
        // Closed already.
      }
      resolve(took)
    }
    const timer = setTimeout(end, ms)
    const ask = () => socket.send(question(`${randomBytes(6).toString('hex')}.${domain}`, id), port, resolver, (e) => e && end())
    const again = setTimeout(ask, ms / 2)
    socket.on('error', () => end())
    socket.on('message', (m) => {
      if (m.length < 12 || m.readUInt16BE(0) !== id || !(m[2] & 0x80)) return
      // SERVFAIL, REFUSED and "no such name" are the resolver's own: the question didn't get there.
      end((m[3] & 0x0f) === 0 ? Date.now() - began : undefined)
    })
    ask()
  })
}

// ---------- Google: only the web ----------

/**
 * The Google relay carries web pages only, and what isn't one it would send straight out of the computer,
 * past the VPN (Telegram, for one). So this stands before it: plain web requests and TLS on the web's ports go
 * on, everything else is refused.
 */
export class WebOnlyPort {
  private server?: Server
  private readonly sockets = new Set<Socket>()
  port = 0

  async open(target: number): Promise<number> {
    this.server = createServer((from) => {
      this.keep(from)
      from.setNoDelay(true)
      let got = Buffer.alloc(0)
      let step: 'hello' | 'request' | 'first' = 'hello'
      let request = Buffer.alloc(0)
      let web = 0
      const timer = setTimeout(() => from.destroy(), 30_000)
      from.once('close', () => clearTimeout(timer))
      const refuse = (code: number) => from.end(Buffer.from([5, code, 0, 1, 0, 0, 0, 0, 0, 0]))
      const read = (d: Buffer) => {
        got = Buffer.concat([got, d])
        if (step === 'hello') {
          if (got.length < 2 || got.length < 2 + got[1]) return
          if (got[0] !== 5) return void from.destroy()
          got = got.subarray(2 + got[1])
          step = 'request'
          from.write(Buffer.from([5, 0]))
        }
        if (step === 'request') {
          if (got.length < 5) return
          const length = got[3] === 1 ? 10 : got[3] === 4 ? 22 : got[3] === 3 ? 7 + got[4] : 0
          if (!length) return refuse(8)
          if (got.length < length) return
          request = Buffer.from(got.subarray(0, length))
          got = got.subarray(length)
          web = request.readUInt16BE(length - 2)
          if (request[1] !== 1) return refuse(7)
          if (web !== 443 && web !== 80) return refuse(2)
          step = 'first'
          // The answer comes before the relay is asked: what it is shows only in the first bytes.
          from.write(Buffer.from([5, 0, 0, 1, 0, 0, 0, 0, 0, 0]))
        }
        if (step === 'first' && got.length >= 3) {
          const fits = web === 443 ? got[0] === 0x16 && got[1] === 3 : /^[A-Z]{3}/.test(got.toString('latin1', 0, 3))
          if (!fits) return void from.destroy()
          clearTimeout(timer)
          from.off('data', read)
          from.pause()
          this.relay(from, target, request, got)
        }
      }
      from.on('data', read)
      from.on('error', () => from.destroy())
    })
    await new Promise<void>((resolve, reject) => {
      this.server!.once('error', reject)
      this.server!.listen(0, '127.0.0.1', resolve)
    })
    this.port = (this.server.address() as { port: number }).port
    return this.port
  }

  private keep(s: Socket): void {
    this.sockets.add(s)
    s.once('close', () => this.sockets.delete(s))
  }

  private relay(from: Socket, target: number, request: Buffer, first: Buffer): void {
    const to = connect({ host: '127.0.0.1', port: target }, () => to.write(Buffer.from([5, 1, 0])))
    this.keep(to)
    to.setNoDelay(true)
    to.on('error', () => from.destroy())
    to.on('close', () => from.destroy())
    from.on('close', () => to.destroy())
    let got = Buffer.alloc(0)
    let greeted = false
    const read = (d: Buffer) => {
      got = Buffer.concat([got, d])
      if (!greeted) {
        if (got.length < 2) return
        got = got.subarray(2)
        greeted = true
        to.write(request)
      }
      if (got.length < 10) return
      if (got[1] !== 0) return void from.destroy()
      const length = got[3] === 1 ? 10 : got[3] === 4 ? 22 : 7 + got[4]
      if (got.length < length) return
      to.off('data', read)
      if (got.length > length) from.write(got.subarray(length))
      to.write(first)
      from.pipe(to)
      to.pipe(from)
    }
    to.on('data', read)
  }

  close(): void {
    this.server?.close()
    for (const s of this.sockets) s.destroy()
  }
}

// ---------- the ways themselves ----------

export class OwnWays {
  constructor(
    /** The folder of their programs (resources/ownways). */
    private readonly dir: string | undefined,
    private readonly dataDir: string,
    private readonly free: FreeWays,
    private readonly log: (text: string, level?: 'info' | 'warn' | 'error') => void,
    private readonly kill: (child: Opened['child']) => Promise<void>
  ) {}

  get dnsExe(): string | undefined {
    return this.dir && join(this.dir, 'masterdnsvpn.exe')
  }
  get googleExe(): string | undefined {
    return this.dir && join(this.dir, 'mhrv-rs.exe')
  }
  get oryDriveExe(): string | undefined {
    return this.dir && join(this.dir, 'orydrive.exe')
  }
  get nimbexExe(): string | undefined {
    return this.dir && join(this.dir, 'nimbex.exe')
  }

  private get file(): string {
    return join(this.dataDir, 'own-ways.json')
  }
  private read(): Saved {
    try {
      return JSON.parse(readFileSync(this.file, 'utf8')) as Saved
    } catch {
      return {}
    }
  }
  private save(change: Partial<Saved>): void {
    mkdirSync(this.dataDir, { recursive: true })
    writeFileSync(this.file, JSON.stringify({ ...this.read(), ...change }))
  }

  /** The ways that are set up and can be opened now. */
  ready(): OwnKind[] {
    const s = this.read()
    return [
      ...(s.friend ? (['friend'] as const) : []),
      ...(s.google?.ids.length && this.googleCa() ? (['google'] as const) : []),
      ...(s.dns ? (['dns'] as const) : []),
      ...(s.orydrive?.configText?.trim() ? (['orydrive'] as const) : []),
      ...(s.nimbex?.endpoints?.length && s.nimbex?.secret?.length >= 16 ? (['nimbex'] as const) : [])
    ]
  }

  info(): OwnWaysInfo {
    const { friend, google, dns, orydrive, nimbex } = this.read()
    const orydriveInfo: OryDriveInfo | undefined = orydrive?.configText?.trim()
      ? {
          configured: true,
          routeMode: orydrive.routeMode || 'auto',
          googleIp: orydrive.googleIp || '',
          frontSni: orydrive.frontSni || '',
          sniRotation: !!orydrive.sniRotation,
          utlsProfile: orydrive.utlsProfile || 'chrome',
          tlsFragment: !!orydrive.tlsFragment,
          fragmentBytes: orydrive.fragmentBytes || 40,
          fragmentDelayMs: orydrive.fragmentDelayMs || 15,
          autoScanEdgeIp: !!orydrive.autoScanEdgeIp,
          pollProfile: orydrive.pollProfile || 'balanced',
          burstPollMs: orydrive.burstPollMs || 90,
          pollMs: orydrive.pollMs || 250,
          transport: orydrive.transport || 'muxv5',
          timeoutSeconds: orydrive.timeoutSeconds || 240
        }
      : undefined
    const nimbexInfo: NimbexInfo | undefined =
      nimbex && (nimbex.endpoints?.length || nimbex.secret)
        ? {
            configured: (nimbex.endpoints?.length ?? 0) > 0 && (nimbex.secret?.length ?? 0) >= 16,
            endpoints: nimbex.endpoints ?? [],
            hasSecret: (nimbex.secret?.length ?? 0) >= 16,
            secretPreview: nimbex.secret ? `${nimbex.secret.slice(0, 8)}...${nimbex.secret.slice(-4)}` : '',
            autoMode: nimbex.autoMode ?? true,
            edgeIp: nimbex.edgeIp || '',
            sni: nimbex.sni || '',
            tlsFragment: !!nimbex.tlsFragment,
            fragmentBytes: nimbex.fragmentBytes || 40,
            fragmentDelayMs: nimbex.fragmentDelayMs || 15,
            mitmHttps: nimbex.mitmHttps ?? true,
            installCa: !!nimbex.installCa,
            timeoutSec: nimbex.timeoutSec || 60,
            bypassDirect: nimbex.bypassDirect?.length ? nimbex.bypassDirect : DEFAULT_NIMBEX_BYPASS
          }
        : undefined
    return {
      friend: friend && { name: friend.name },
      google: google?.ids.length ? { scripts: google.ids.length, trusted: !!this.googleCa() && this.caTrusted } : undefined,
      dns: dns && { domain: dns.domain, link: dnsLink(dns), resolvers: dns.resolvers?.length },
      orydrive: orydriveInfo,
      nimbex: nimbexInfo
    }
  }

  setFriend(text: string): void {
    const friend = friendFrom(text)
    if (!friend) throw new Error("This isn't a pairing link from Conduit")
    this.save({ friend })
  }

  setDns(d: string | Partial<DnsSetup>): void {
    this.save({ dns: dnsFrom(d) })
  }

  remove(kind: OwnKind): void {
    const s = this.read()
    delete s[kind]
    mkdirSync(this.dataDir, { recursive: true })
    writeFileSync(this.file, JSON.stringify(s))
  }

  /** What a kit for the user's own other computer holds, and taking it in again (see kit.ts). */
  export(): Saved {
    const { friend, google, dns, orydrive, nimbex } = this.read()
    return { friend, google, dns: dns && { domain: dns.domain, key: dns.key }, orydrive, nimbex }
  }
  import(raw: unknown): OwnKind[] {
    const s = (raw && typeof raw === 'object' ? raw : {}) as { friend?: { id?: unknown; name?: unknown }; google?: { ids?: unknown; key?: unknown }; dns?: Partial<DnsSetup> }
    const got: OwnKind[] = []
    const friend = friendFrom(String(s.friend?.id ?? ''))
    if (friend) {
      this.save({ friend: { ...friend, name: typeof s.friend?.name === 'string' ? s.friend.name.slice(0, 40) : undefined } })
      got.push('friend')
    }
    const ids = scriptIds(Array.isArray(s.google?.ids) ? s.google.ids.join(' ') : '')
    if (ids.length && /^[A-Za-z0-9_-]{16,64}$/.test(String(s.google?.key))) {
      this.save({ google: { ids, key: String(s.google!.key) } })
      got.push('google')
    }
    if (s.dns) {
      try {
        this.save({ dns: dnsFrom(s.dns) })
        got.push('dns')
      } catch {
        // A damaged or made-up file: the rest of it still counts.
      }
    }
    const rawObj = (raw && typeof raw === 'object' ? raw : {}) as { orydrive?: Partial<SavedOryDrive>; nimbex?: Partial<SavedNimbex> }
    if (rawObj.orydrive?.configText && typeof rawObj.orydrive.configText === 'string' && rawObj.orydrive.configText.trim().length > 10) {
      try {
        this.setOryDrive(rawObj.orydrive as OryDriveSetup)
        got.push('orydrive')
      } catch {
        // ignore invalid imported orydrive entry
      }
    }
    if (rawObj.nimbex?.endpoints && rawObj.nimbex?.secret) {
      try {
        this.setNimbex(rawObj.nimbex as NimbexSetup)
        got.push('nimbex')
      } catch {
        // ignore invalid imported nimbex entry
      }
    }
    return got
  }

  // ---------- Psiphon through a friend ----------

  /** The settings that make Psiphon go only through this friend, as a file for aether's --psiphon-config. */
  friendConfig(): string {
    const { friend } = this.read()
    if (!friend) throw new Error('Set up Psiphon through a friend first, on the Free page')
    const file = join(this.dataDir, 'friend.json')
    writeFileSync(
      file,
      JSON.stringify({
        InproxyClientPersonalCompartmentID: friend.id,
        LimitTunnelProtocols: [],
        InproxyTunnelProtocolPreferProbability: 1,
        InproxyTunnelProtocolSelectionProbability: 1,
        ServerEntrySignaturePublicKey: PSIPHON_ENTRY_KEY
      })
    )
    return file
  }

  // ---------- Google ----------

  /** The script to paste at script.google.com, with a key of its own that only this OryvexVPN knows. */
  googleScript(): string {
    const key = this.read().google?.key ?? randomBytes(24).toString('base64url')
    this.save({ google: { ids: this.read().google?.ids ?? [], key } })
    const code = readFileSync(join(this.dir ?? '', 'Code.gs'), 'utf8')
    const mine = code.replace('const AUTH_KEY = "CHANGE_ME_TO_A_STRONG_SECRET";', `const AUTH_KEY = "${key}";`)
    if (mine === code) throw new Error('The script in this version of OryvexVPN is damaged; reinstall OryvexVPN')
    return mine
  }

  setGoogle(text: string): GoogleSetup {
    const ids = scriptIds(text)
    if (!ids.length) throw new Error("This isn't the address Google shows after Deploy")
    const key = this.read().google?.key
    if (!key) throw new Error('Copy the script first: it holds a key that OryvexVPN needs')
    this.save({ google: { ids, key } })
    return { scripts: ids.length, trusted: !!this.googleCa() && this.caTrusted }
  }

  private googleCa(): string | undefined {
    const file = join(process.env.APPDATA ?? '', 'mhrv-rs', 'config', 'ca', 'ca.crt')
    try {
      return readFileSync(file, 'utf8')
    } catch {
      return undefined
    }
  }
  private caTrusted = false

  /** Asks Windows whether it trusts the relay's certificate. Changes nothing. */
  async checkCert(): Promise<boolean> {
    this.caTrusted = await new Promise<boolean>((resolve) => execFile('certutil', ['-user', '-verifystore', 'Root', GOOGLE_CA], { windowsHide: true, timeout: 10_000 }, (e) => resolve(!e)))
    return this.caTrusted
  }

  /** Windows asks the user itself before it trusts a new certificate. Only on the user's own click. */
  async setCert(install: boolean): Promise<boolean> {
    const exe = this.googleExe
    if (!exe || !existsSync(exe)) throw new Error('The Google relay (mhrv-rs.exe) is missing; reinstall OryvexVPN')
    const text = await new Promise<string>((resolve) =>
      execFile(exe, ['-c', this.googleConfig(0, 0), install ? '--install-cert' : '--remove-cert'], { windowsHide: true, timeout: 120_000 }, (_, out, err) => resolve(`${out}${err}`))
    )
    const trusted = await this.checkCert()
    if (trusted !== install) {
      this.log(`[google] ${text.trim().split(/\r?\n/).slice(-3).join(' | ')}`, 'warn')
      throw new Error(install ? "Windows didn't take the certificate" : 'Windows still has the certificate; remove it again')
    }
    return trusted
  }

  private googleConfig(port: number, socks: number): string {
    const { google } = this.read()
    const list = (google?.ids ?? []).map((i) => JSON.stringify(i))
    mkdirSync(this.dataDir, { recursive: true })
    const file = join(this.dataDir, 'google.toml')
    writeFileSync(
      file,
      [
        '[relay]',
        'mode = "apps_script"',
        `script_id = ${list.length > 1 ? `[${list.join(', ')}]` : (list[0] ?? '""')}`,
        `auth_key = ${JSON.stringify(google?.key ?? '')}`,
        '[network]',
        'google_ip = "216.239.38.120"',
        'front_domain = "www.google.com"',
        'listen_host = "127.0.0.1"',
        `listen_port = ${port || 18085}`,
        `socks5_port = ${socks || 18086}`,
        'verify_ssl = true',
        '[network.hosts]',
        '[scan]',
        '[logging]',
        // One level lower it writes down every site that is opened.
        'log_level = "warn"',
        '[exit_node]',
        'enabled = false',
        ''
      ].join('\n')
    )
    return file
  }

  private async openGoogle(o: OpenOptions): Promise<Opened> {
    const exe = this.googleExe
    if (!exe || !existsSync(exe)) throw new Error('The Google relay (mhrv-rs.exe) is missing; reinstall OryvexVPN')
    if (!this.read().google?.ids.length) throw new Error('Set up the Google relay first, on the Free page')
    const inner = await freePort()
    // What Google answers when the address, or who may open it, is wrong: waiting longer changes nothing.
    let refused = 0
    const child = this.free.run(exe, ['-c', this.googleConfig(await freePort(), inner), '--no-cert-check'], (l) => {
      if (/Relay failed.*(HTTP 40[134]|no json in)/.test(l)) {
        if (refused++) return
        l = l.slice(0, 260)
      }
      this.log(`[google] ${l.replace(/\x1b\[[\d;]*m/g, '').replace(/^\[[^\]]*\]-?\[[^\]]*\]\s*/, '')}`)
    }, this.dataDir)
    const gate = new WebOnlyPort()
    const stop = async () => {
      gate.close()
      trustOn(gate.port, undefined)
      await this.kill(child)
    }
    try {
      const port = await gate.open(inner)
      await this.until(child, o, GOOGLE_READY_MS, 'The Google relay', async () => {
        // It makes its certificate when it first starts; the checks of this port have to know it.
        trustOn(port, this.googleCa())
        if (refused > 2) throw new Error("Google doesn't answer at this address. Deploy the script again with access for Anyone, and paste the new address.")
        // Not a page of Google's: those come through without the script.
        return (await quickPing(port, 12_000, 'cloudflare')) !== undefined
      })
      return { port, child, stop }
    } catch (e) {
      await stop()
      throw e
    }
  }

  // ---------- DNS ----------

  /**
   * Asks the known resolvers, this network's own first, whether they reach the tunnel's server. `near`: also
   * the neighbours of the ones inside Iran, which are often resolvers of the same provider.
   */
  async findDns(near = false, show?: (f: DnsFound) => void, stopped: () => boolean = () => false): Promise<DnsFound> {
    const { dns } = this.read()
    if (!dns) throw new Error('Set up the DNS tunnel first')
    const own = getServers().filter(isIpv4)
    const known = [...new Set([...own, ...own.map((ip) => ip.replace(/\d+$/, '1')), ...RESOLVERS])].filter((ip) => !ip.startsWith('127.'))
    const around = near ? known.filter((ip) => !['8.8.8.8', '1.1.1.1', '9.9.9.9'].includes(ip)).flatMap((ip) => Array.from({ length: 254 }, (_, i) => ip.replace(/\d+$/, String(i + 1)))) : []
    const list = [...new Set([...known, ...around])]
    const found: { ip: string; ms: number }[] = []
    const result: DnsFound = { tried: 0, total: list.length, found: 0 }
    let next = 0
    await Promise.all(
      Array.from({ length: 48 }, async () => {
        while (next < list.length && !stopped()) {
          const ip = list[next++]
          const ms = await asksThrough(ip, dns.domain, 4000)
          if (ms !== undefined) found.push({ ip, ms })
          result.tried++
          result.found = found.length
          if (result.tried % 10 === 0) show?.({ ...result })
        }
      })
    )
    found.sort((a, b) => a.ms - b.ms)
    if (found.length) this.save({ dns: { ...dns, resolvers: found.slice(0, 40).map((f) => f.ip), foundAt: Date.now() } })
    this.log(`DNS tunnel: ${found.length} of ${result.tried} resolvers reach the server${found.length ? ` (${found.slice(0, 5).map((f) => `${f.ip} ${f.ms} ms`).join(', ')})` : ''}`)
    return result
  }

  private async openDns(o: OpenOptions): Promise<Opened> {
    const exe = this.dnsExe
    if (!exe || !existsSync(exe)) throw new Error('The DNS tunnel (masterdnsvpn.exe) is missing; reinstall OryvexVPN')
    let { dns } = this.read()
    if (!dns) throw new Error('Set up the DNS tunnel first, on the Free page')
    if (!dns.resolvers?.length || Date.now() - (dns.foundAt ?? 0) > 24 * 3600_000) {
      o.progress?.('Looking for DNS servers that reach yours')
      await this.findDns(false, undefined, o.cancelled).catch(() => undefined)
      dns = this.read().dns ?? dns
    }
    const run = join(this.dataDir, 'dns')
    mkdirSync(run, { recursive: true })
    const port = await freePort()
    const set: Record<string, string> = { DOMAINS: `[${JSON.stringify(dns.domain)}]`, ENCRYPTION_KEY: JSON.stringify(dns.key), DATA_ENCRYPTION_METHOD: '5', LISTEN_IP: '"127.0.0.1"', LISTEN_PORT: String(port), LOCAL_DNS_ENABLED: 'false', SOCKS5_AUTH: 'false' }
    let config = readFileSync(join(this.dir!, 'masterdnsvpn.toml'), 'utf8')
    for (const [key, value] of Object.entries(set)) {
      const line = new RegExp(`^${key}\\s*=.*$`, 'm')
      if (!line.test(config)) throw new Error("The DNS tunnel's settings in this version of OryvexVPN are damaged; reinstall OryvexVPN")
      config = config.replace(line, () => `${key} = ${value}`)
    }
    writeFileSync(join(run, 'client_config.toml'), config)
    const test = process.env.BRIDGE_TEST_DNS
    writeFileSync(join(run, 'client_resolvers.txt'), (test ? [test] : dns.resolvers?.length ? dns.resolvers : RESOLVERS).join('\n'))
    const child = this.free.run(exe, ['-config', 'client_config.toml', '-resolvers', 'client_resolvers.txt'], (l) => /\[(WARN|ERROR)|Accepted|Total valid|Session init|error/i.test(l) && this.log(`[dns] ${l.replace(/^[\d/]+ [\d:]+ \[[^\]]*\] /, '')}`), run)
    const stop = () => this.kill(child)
    try {
      await this.until(child, o, DNS_READY_MS, 'The DNS tunnel', () => answers(port, 20_000, o.cancelled))
      return { port, child, stop }
    } catch (e) {
      // The servers that worked last may not any more.
      if (!o.cancelled()) this.save({ dns: { domain: dns.domain, key: dns.key } })
      await stop()
      throw e
    }
  }

  private async until(child: NonNullable<Opened['child']>, o: OpenOptions, ms: number, name: string, works: () => Promise<boolean>): Promise<void> {
    const deadline = Date.now() + ms
    while (Date.now() < deadline) {
      if (o.cancelled()) throw new Error('Cancelled')
      if (child.exitCode !== null) throw new Error(`${name} could not start (see Logs)`)
      if (await works()) return
      await new Promise((r) => setTimeout(r, 500))
    }
    throw new Error(`${name} did not connect within ${ms / 1000} s`)
  }

  // ---------- OryDrive (OryvexDriveTunnel) ----------

  setOryDrive(setup: OryDriveSetup): void {
    const prev = this.read().orydrive
    const configText = String(setup?.configText ?? '').trim() || prev?.configText || ''
    if (!configText) throw new Error('Paste your client.oryvexdt profile or JSON config first')
    const validModes: OryDriveRouteMode[] = ['auto', 'google_front_pinned', 'google_edge', 'google_stealth', 'direct']
    const validUtls: OryDriveUtlsProfile[] = ['chrome', 'firefox', 'safari', 'ios', 'random']
    const validPolls: OryDrivePollProfile[] = ['balanced', 'burst', 'eco']
    const routeMode = validModes.includes(setup.routeMode as OryDriveRouteMode) ? (setup.routeMode as OryDriveRouteMode) : (prev?.routeMode ?? 'auto')
    const utlsProfile = validUtls.includes(setup.utlsProfile as OryDriveUtlsProfile) ? (setup.utlsProfile as OryDriveUtlsProfile) : (prev?.utlsProfile ?? 'chrome')
    const pollProfile = validPolls.includes(setup.pollProfile as OryDrivePollProfile) ? (setup.pollProfile as OryDrivePollProfile) : (prev?.pollProfile ?? 'balanced')
    const next: SavedOryDrive = {
      configText,
      routeMode,
      googleIp: String(setup.googleIp ?? prev?.googleIp ?? '').trim(),
      frontSni: String(setup.frontSni ?? prev?.frontSni ?? '').trim(),
      sniRotation: setup.sniRotation !== undefined ? !!setup.sniRotation : (prev?.sniRotation ?? false),
      utlsProfile,
      tlsFragment: setup.tlsFragment !== undefined ? !!setup.tlsFragment : (prev?.tlsFragment ?? false),
      fragmentBytes: Math.min(512, Math.max(8, Number(setup.fragmentBytes ?? prev?.fragmentBytes ?? 40) || 40)),
      fragmentDelayMs: Math.min(200, Math.max(0, Number(setup.fragmentDelayMs ?? prev?.fragmentDelayMs ?? 15) || 15)),
      autoScanEdgeIp: setup.autoScanEdgeIp !== undefined ? !!setup.autoScanEdgeIp : (prev?.autoScanEdgeIp ?? true),
      pollProfile,
      burstPollMs: Math.min(2000, Math.max(40, Number(setup.burstPollMs ?? prev?.burstPollMs ?? 90) || 90)),
      pollMs: Math.min(10000, Math.max(100, Number(setup.pollMs ?? prev?.pollMs ?? 250) || 250)),
      transport: setup.transport === 'muxv4' ? 'muxv4' : 'muxv5',
      timeoutSeconds: Math.min(600, Math.max(30, Number(setup.timeoutSeconds ?? prev?.timeoutSeconds ?? 240) || 240))
    }
    this.save({ orydrive: next })
  }

  async scanOryDriveEdgeIp(sni = 'www.google.com'): Promise<{ ip: string; ms: number } | undefined> {
    const exe = this.oryDriveExe
    if (!exe || !existsSync(exe)) throw new Error('OryDrive core (orydrive.exe) is missing; reinstall OryvexVPN')
    const cleanSni = String(sni || 'www.google.com').trim() || 'www.google.com'
    const out = await new Promise<string>((resolve) =>
      execFile(
        exe,
        ['scan', '--sni', cleanSni, '--utls-profile', 'chrome', '--fragment'],
        { windowsHide: true, timeout: 30_000 },
        (_, stdout, stderr) => resolve(`${stdout}
${stderr}`)
      )
    )
    const m = out.match(/(\d{1,3}(?:\.\d{1,3}){3})\D{1,24}(\d{1,4})\s*ms/i)
    if (!m) return undefined
    return { ip: m[1], ms: Number(m[2]) }
  }

  private async openOryDrive(o: OpenOptions): Promise<Opened> {
    const exe = this.oryDriveExe
    if (!exe || !existsSync(exe)) throw new Error('OryDrive core (orydrive.exe) is missing; reinstall OryvexVPN')
    const cfg = this.read().orydrive
    if (!cfg?.configText?.trim()) throw new Error('Set up OryDrive first in Settings')
    const runDir = join(this.dataDir, 'orydrive')
    mkdirSync(runDir, { recursive: true })
    const isJson = cfg.configText.trim().startsWith('{')
    const configFile = join(runDir, isJson ? 'client.json' : 'client.oryvexdt')
    writeFileSync(configFile, cfg.configText.trim() + '\n', 'utf8')
    const port = await freePort()

    const args: string[] = [
      'serve-client',
      '--config', configFile,
      '--listen', `127.0.0.1:${port}`,
      '--route-mode', cfg.routeMode || 'auto',
      '--utls-profile', cfg.utlsProfile || 'chrome',
      '--transport', cfg.transport || 'muxv5',
      '--timeout-seconds', String(cfg.timeoutSeconds || 240),
      '--watch-parent-pid', String(process.pid)
    ]
    if (cfg.googleIp) args.push('--google-ip', cfg.googleIp)
    if (cfg.frontSni) args.push('--front-sni', cfg.frontSni)
    if (cfg.sniRotation) args.push('--sni-rotation')
    if (cfg.tlsFragment) {
      args.push('--tls-fragment', '--fragment-bytes', String(cfg.fragmentBytes || 40), '--fragment-delay-ms', String(cfg.fragmentDelayMs || 15))
    }
    if (cfg.autoScanEdgeIp) args.push('--auto-scan-edge-ip')
    if (cfg.pollProfile === 'burst') {
      args.push('--burst-poll', '--burst-poll-ms', String(cfg.burstPollMs || 90))
    } else if (cfg.pollProfile === 'eco') {
      args.push('--no-burst-poll', '--poll-ms', String(Math.max(1200, cfg.pollMs || 2000)))
    } else if (cfg.pollMs > 0) {
      args.push('--poll-ms', String(cfg.pollMs))
    }
    if (o.through) args.push('--upstream-proxy', `socks5h://127.0.0.1:${o.through}`)

    o.progress?.('Starting OryDrive tunnel')
    const child = this.free.run(
      exe,
      args,
      (l) => this.log(`[orydrive] ${l.replace(/\[[\d;]*m/g, '').trim()}`),
      runDir
    )
    const stop = () => this.kill(child)
    try {
      await this.until(child, o, ORYDRIVE_READY_MS, 'OryDrive', async () => {
        if (!(await waitForTcpListen(port, 1000))) return false
        return true
      })
      return { port, child, stop }
    } catch (e) {
      await stop()
      throw e
    }
  }

  // ---------- Nimbex (Serverless Google Apps Script Tunnel) ----------

  generateNimbexSecret(): string {
    const secret = randomBytes(32).toString('hex')
    const prev = this.read().nimbex
    this.save({
      nimbex: {
        endpoints: prev?.endpoints ?? [],
        secret,
        autoMode: prev?.autoMode ?? true,
        edgeIp: prev?.edgeIp ?? '',
        sni: prev?.sni ?? '',
        tlsFragment: prev?.tlsFragment ?? false,
        fragmentBytes: prev?.fragmentBytes ?? 40,
        fragmentDelayMs: prev?.fragmentDelayMs ?? 15,
        mitmHttps: prev?.mitmHttps ?? true,
        installCa: prev?.installCa ?? false,
        timeoutSec: prev?.timeoutSec ?? 60,
        bypassDirect: prev?.bypassDirect?.length ? prev.bypassDirect : DEFAULT_NIMBEX_BYPASS
      }
    })
    return secret
  }

  nimbexScript(): string {
    const candidates = [
      join(this.dir ?? '', 'NimbexCode.gs'),
      join(this.dir ?? '', '..', '..', '..', 'Core', 'nimbex', 'server', 'Code.gs')
    ]
    for (const c of candidates) {
      if (existsSync(c)) return readFileSync(c, 'utf8')
    }
    throw new Error('Nimbex server script (NimbexCode.gs) is missing; reinstall OryvexVPN')
  }

  setNimbex(setup: NimbexSetup): void {
    const prev = this.read().nimbex
    const endpoints = normalizeNimbexEndpoints(setup?.endpoints ?? prev?.endpoints ?? [])
    const secret = String(setup?.secret ?? '').trim() || prev?.secret || ''
    if (!endpoints.length) throw new Error('Enter at least one Google Apps Script /exec URL')
    if (secret.length < 16) throw new Error('Generate or paste a valid Nimbex shared secret (64 hex chars)')
    const bypass = Array.isArray(setup?.bypassDirect)
      ? setup.bypassDirect.map((x) => String(x).trim()).filter(Boolean)
      : (prev?.bypassDirect ?? DEFAULT_NIMBEX_BYPASS)
    const next: SavedNimbex = {
      endpoints,
      secret,
      autoMode: setup.autoMode !== undefined ? !!setup.autoMode : (prev?.autoMode ?? true),
      edgeIp: String(setup.edgeIp ?? prev?.edgeIp ?? '').trim(),
      sni: String(setup.sni ?? prev?.sni ?? '').trim(),
      tlsFragment: setup.tlsFragment !== undefined ? !!setup.tlsFragment : (prev?.tlsFragment ?? false),
      fragmentBytes: Math.min(512, Math.max(8, Number(setup.fragmentBytes ?? prev?.fragmentBytes ?? 40) || 40)),
      fragmentDelayMs: Math.min(200, Math.max(0, Number(setup.fragmentDelayMs ?? prev?.fragmentDelayMs ?? 15) || 15)),
      mitmHttps: setup.mitmHttps !== undefined ? !!setup.mitmHttps : (prev?.mitmHttps ?? true),
      installCa: setup.installCa !== undefined ? !!setup.installCa : (prev?.installCa ?? false),
      timeoutSec: Math.min(180, Math.max(10, Number(setup.timeoutSec ?? prev?.timeoutSec ?? 60) || 60)),
      bypassDirect: bypass.length ? bypass : DEFAULT_NIMBEX_BYPASS
    }
    this.save({ nimbex: next })
  }

  private async openNimbex(o: OpenOptions): Promise<Opened> {
    const exe = this.nimbexExe
    if (!exe || !existsSync(exe)) throw new Error('Nimbex core (nimbex.exe) is missing; reinstall OryvexVPN')
    const cfg = this.read().nimbex
    if (!cfg?.endpoints?.length || !cfg?.secret) throw new Error('Set up Nimbex first in Settings')
    const runDir = join(this.dataDir, 'nimbex')
    const caDir = join(runDir, 'ca')
    mkdirSync(caDir, { recursive: true })
    const socksPort = await freePort()
    const httpPort = await freePort()
    const configFile = join(runDir, 'nimbex.json')
    writeFileSync(
      configFile,
      JSON.stringify(
        {
          listen: `127.0.0.1:${httpPort}`,
          socks_listen: `127.0.0.1:${socksPort}`,
          secret: cfg.secret,
          endpoints: cfg.endpoints,
          timeout_sec: cfg.timeoutSec || 60,
          mitm_https: cfg.mitmHttps ?? true,
          ca_dir: caDir,
          auto_mode: cfg.autoMode ?? true,
          edge_ip: cfg.edgeIp || '',
          sni: cfg.sni || '',
          tls_fragment: !!cfg.tlsFragment,
          fragment_bytes: cfg.fragmentBytes || 40,
          fragment_delay_ms: cfg.fragmentDelayMs || 15,
          max_body_mb: 45,
          bypass_direct: cfg.bypassDirect?.length ? cfg.bypassDirect : DEFAULT_NIMBEX_BYPASS
        },
        null,
        2
      ),
      'utf8'
    )

    const args: string[] = [
      'up',
      '-c', configFile,
      '--socks', `127.0.0.1:${socksPort}`,
      '--listen', `127.0.0.1:${httpPort}`,
      '--no-tui',
      '--skip-ping'
    ]
    if (cfg.edgeIp) args.push('--edge-ip', cfg.edgeIp)
    if (cfg.sni) args.push('--sni', cfg.sni)
    if (cfg.tlsFragment) args.push('--tls-fragment')
    if (!cfg.autoMode) args.push('--no-auto')
    if (!cfg.mitmHttps) args.push('--no-mitm')
    if (cfg.installCa) args.push('--install-ca')

    o.progress?.('Starting Nimbex tunnel')
    const child = this.free.run(
      exe,
      args,
      (l) => this.log(`[nimbex] ${l.replace(/\[[\d;]*m/g, '').trim()}`),
      runDir
    )
    const stop = () => this.kill(child)
    try {
      await this.until(child, o, NIMBEX_READY_MS, 'Nimbex', async () => {
        return waitForTcpListen(socksPort, 1000)
      })
      return { port: socksPort, child, stop }
    } catch (e) {
      await stop()
      throw e
    }
  }

  open(kind: 'google' | 'dns' | 'orydrive' | 'nimbex', o: OpenOptions): Promise<Opened> {
    if (kind === 'google') return this.openGoogle(o)
    if (kind === 'dns') return this.openDns(o)
    if (kind === 'orydrive') return this.openOryDrive(o)
    return this.openNimbex(o)
  }
}

/**
 * What to paste on a fresh Linux server abroad: MasterDnsVPN's server from its own release (checked by its
 * hash), as a service on the DNS port. It prints the link for OryvexVPN at the end.
 */
export function dnsServerScript(domain: string): string {
  const d = dnsFrom({ domain, key: 'x'.repeat(32) }).domain
  return `#!/bin/bash
# The server of OryvexVPN's DNS tunnel (MasterDnsVPN ${DNS_SERVER.version}), for ${d}
set -euo pipefail
[ "$(id -u)" = 0 ] || { echo "Run this as root (sudo -i)"; exit 1; }
case "$(uname -m)" in
  x86_64) a=AMD64; h=${DNS_SERVER.amd64} ;;
  aarch64) a=ARM64; h=${DNS_SERVER.arm64} ;;
  *) echo "This kind of server isn't supported: $(uname -m)"; exit 1 ;;
esac
cd /tmp
curl -fsSL -o oryvex-dns.tar.gz "https://github.com/masterking32/MasterDnsVPN/releases/download/${DNS_SERVER.version}/MasterDnsVPN_Server_Linux_$a.tar.gz"
echo "$h  oryvex-dns.tar.gz" | sha256sum -c --quiet
rm -rf oryvex-dns && mkdir oryvex-dns && tar -xzf oryvex-dns.tar.gz -C oryvex-dns
bin=$(find oryvex-dns -type f -name 'MasterDnsVPN_Server_*' | head -n1)
conf=$(find oryvex-dns -type f -name 'server_config.toml' | head -n1)
mkdir -p /opt/oryvex-dns
systemctl stop oryvex-dns 2>/dev/null || true
install -m 755 "$bin" /opt/oryvex-dns/server
# A key made before is kept, so links already handed out go on working.
[ -s /opt/oryvex-dns/encrypt_key.txt ] || head -c 16 /dev/urandom | od -An -tx1 | tr -d ' \\n' > /opt/oryvex-dns/encrypt_key.txt
chmod 600 /opt/oryvex-dns/encrypt_key.txt
sed -e 's/^DOMAIN *=.*/DOMAIN = ["${d}"]/' -e 's/^UDP_HOST *=.*/UDP_HOST = "0.0.0.0"/' -e 's/^UDP_PORT *=.*/UDP_PORT = 53/' -e 's/^PROTOCOL_TYPE *=.*/PROTOCOL_TYPE = "SOCKS5"/' -e 's/^DATA_ENCRYPTION_METHOD *=.*/DATA_ENCRYPTION_METHOD = 5/' "$conf" > /opt/oryvex-dns/server_config.toml
# Ubuntu's own DNS helper holds the port.
if systemctl is-active --quiet systemd-resolved; then
  mkdir -p /etc/systemd/resolved.conf.d
  printf '[Resolve]\\nDNSStubListener=no\\nDNS=1.1.1.1 8.8.8.8\\n' > /etc/systemd/resolved.conf.d/oryvex-dns.conf
  systemctl restart systemd-resolved
  ln -sf /run/systemd/resolve/resolv.conf /etc/resolv.conf
fi
if ss -Hlun 'sport = :53' | grep -q .; then echo "Another program uses the DNS port (53) on this server:"; ss -lunp 'sport = :53'; exit 1; fi
cat > /etc/systemd/system/oryvex-dns.service <<'EOF'
[Unit]
Description=OryvexVPN DNS tunnel
After=network-online.target
Wants=network-online.target
[Service]
WorkingDirectory=/opt/oryvex-dns
ExecStart=/opt/oryvex-dns/server -config server_config.toml
Restart=always
RestartSec=3
LimitNOFILE=1048576
[Install]
WantedBy=multi-user.target
EOF
if command -v ufw >/dev/null && ufw status | grep -qw active; then ufw allow 53/udp >/dev/null; fi
if command -v firewall-cmd >/dev/null && firewall-cmd --state >/dev/null 2>&1; then firewall-cmd --permanent --add-port=53/udp >/dev/null; firewall-cmd --reload >/dev/null; fi
systemctl daemon-reload
systemctl enable --now oryvex-dns >/dev/null 2>&1
sleep 2
systemctl is-active --quiet oryvex-dns || { journalctl -u oryvex-dns -n 20 --no-pager; exit 1; }
key=$(tr -d '\\r\\n' < /opt/oryvex-dns/encrypt_key.txt)
echo
echo "Ready. Paste this link in OryvexVPN:"
echo "oryvex://dns/$(printf '{"d":"${d}","k":"%s"}' "$key" | base64 -w0 | tr '+/' '-_' | tr -d '=')"
`
}
const DNS_SERVER = {
  version: 'v2026.11.18.210322-7198b45',
  amd64: '3ee8168c101ad80a1cd3ef427228f3398c7e6a8a118d411b81eda94c8f8785e6',
  arm64: 'f11d4db086e700edbed4597ab8882ff2e300974bbb22b1bc4b66218ce726f3ee'
}
