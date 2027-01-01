// 5-Layer Smart Tor Engine for OryvexVPN Windows Desktop (1:1 parity with Android).
// Includes: TorBridgeRefresh (JSON + TXT + AMP-cache Snowflake), TorBridgeScoreStore (per-ISP
// scoring + 2-fail 30-min cooldown), TorWavePlan (Waves 1..5 mixed transport), TorFragmentProxy
// (local SOCKS5 TLS ClientHello splitter), and TorControlClient (ControlPort helper).
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { createServer, connect, type Server, type Socket } from 'node:net'
import { dirname } from 'node:path'

export interface BridgePool {
  webtunnel: string[]
  obfs4: string[]
  snowflake: string[]
}

export const SNOWFLAKE_AMP_FALLBACK =
  'snowflake 192.0.2.3:80 2B280B23E1107BB62ABFC40DDCC8824814F80A72 fingerprint=2B280B23E1107BB62ABFC40DDCC8824814F80A72 url=https://snowflake-broker.torproject.net.global.prod.fastly.net/ fronts=cdn.sstatic.net,www.phpmyadmin.net ice=stun:stun.l.google.com:19302,stun:stun.antisip.com:3478,stun:stun.bluesip.net:3478,stun:stun.dus.net:3478,stun:stun.epygi.com:3478,stun:stun.sonetel.com:3478,stun:stun.uls.co.za:3478,stun:stun.voipgate.com:3478,stun:stun.voys.nl:3478 utls-imitate=hellorandomizedalpn ampcache=https://cdn.ampproject.org/'

const BRIDGE_LINE_RE = /^(webtunnel|obfs4|snowflake|meek_lite)\s+(\d{1,3}(?:\.\d{1,3}){3}|\[[0-9a-fA-F:]+\]):\d{1,5}(?:\s+[\x21-\x7e]+)+$/

export function normalizeBridgeLine(raw: string): string | undefined {
  const clean = raw.trim().replace(/^Bridge\s+/i, '').trim()
  if (!clean || clean.startsWith('#')) return undefined
  return BRIDGE_LINE_RE.test(clean) ? clean : undefined
}

export function fingerprintOfBridge(line: string): string {
  const m = line.match(/\b([0-9A-Fa-f]{40})\b/)
  return m ? m[1].toUpperCase() : line.slice(0, 64)
}

export function parseBridgeText(raw: string): BridgePool {
  const wt = new Set<string>()
  const obfs = new Set<string>()
  const sf = new Set<string>()
  for (const line of raw.split(/\r?\n/)) {
    const norm = normalizeBridgeLine(line)
    if (!norm) continue
    if (norm.startsWith('webtunnel ')) wt.add(norm)
    else if (norm.startsWith('obfs4 ')) obfs.add(norm)
    else if (norm.startsWith('snowflake ')) sf.add(norm)
  }
  return { webtunnel: [...wt], obfs4: [...obfs], snowflake: [...sf] }
}

export function parseBridgeJson(raw: string): BridgePool {
  try {
    const obj = JSON.parse(raw)
    const lines: string[] = []
    if (Array.isArray(obj.webtunnel)) lines.push(...obj.webtunnel)
    if (Array.isArray(obj.obfs4)) lines.push(...obj.obfs4)
    if (Array.isArray(obj.snowflake)) lines.push(...obj.snowflake)
    if (Array.isArray(obj.settings)) {
      for (const s of obj.settings) {
        if (Array.isArray(s?.bridges?.bridge_strings)) {
          lines.push(...s.bridges.bridge_strings)
        }
      }
    }
    return parseBridgeText(lines.join('\n'))
  } catch {
    return { webtunnel: [], obfs4: [], snowflake: [] }
  }
}

export function mergeBridgePools(...pools: BridgePool[]): BridgePool {
  const wt = new Set<string>()
  const obfs = new Set<string>()
  const sf = new Set<string>()
  for (const p of pools) {
    for (const l of p.webtunnel) wt.add(l)
    for (const l of p.obfs4) obfs.add(l)
    for (const l of p.snowflake) sf.add(l)
  }
  if (sf.size === 0) sf.add(SNOWFLAKE_AMP_FALLBACK)
  return { webtunnel: [...wt], obfs4: [...obfs], snowflake: [...sf] }
}

// ---------- Per-ISP Bridge Score & 30-Minute Cooldown Store ----------

interface BridgeScore {
  successCount: number
  failStreak: number
  avgPingMs: number
  cooldownUntilMs: number
  lastSeenMs: number
}

export class TorBridgeScoreStore {
  private readonly cooldownMs = 30 * 60 * 1000

  constructor(private readonly file: string) {}

  private readAll(): Record<string, Record<string, BridgeScore>> {
    if (!existsSync(this.file)) return {}
    try {
      const parsed = JSON.parse(readFileSync(this.file, 'utf8'))
      return parsed && typeof parsed === 'object' ? parsed : {}
    } catch {
      return {}
    }
  }

  private writeAll(data: Record<string, Record<string, BridgeScore>>): void {
    mkdirSync(dirname(this.file), { recursive: true })
    const tmp = `${this.file}.tmp`
    writeFileSync(tmp, JSON.stringify(data, null, 2), 'utf8')
    renameSync(tmp, this.file)
  }

  recordSuccess(networkKey: string, bridgeLine: string, pingMs: number): void {
    const fp = fingerprintOfBridge(bridgeLine)
    const all = this.readAll()
    const net = all[networkKey] || (all[networkKey] = {})
    const cur = net[fp]
    const now = Date.now()
    net[fp] = {
      successCount: (cur?.successCount ?? 0) + 1,
      failStreak: 0,
      avgPingMs: cur ? Math.round((cur.avgPingMs + pingMs) / 2) : Math.max(50, Math.round(pingMs)),
      cooldownUntilMs: 0,
      lastSeenMs: now,
    }
    this.writeAll(all)
  }

  recordFailure(networkKey: string, bridgeLine: string): void {
    const fp = fingerprintOfBridge(bridgeLine)
    const all = this.readAll()
    const net = all[networkKey] || (all[networkKey] = {})
    const cur = net[fp]
    const now = Date.now()
    const streak = (cur?.failStreak ?? 0) + 1
    net[fp] = {
      successCount: cur?.successCount ?? 0,
      failStreak: streak,
      avgPingMs: cur?.avgPingMs ?? 1500,
      cooldownUntilMs: streak >= 2 ? now + this.cooldownMs : 0,
      lastSeenMs: now,
    }
    this.writeAll(all)
  }

  rank(networkKey: string, bridges: string[]): string[] {
    const net = this.readAll()[networkKey] || {}
    const now = Date.now()
    const active: string[] = []
    const cooled: string[] = []
    for (const b of bridges) {
      const s = net[fingerprintOfBridge(b)]
      if (s && s.cooldownUntilMs > now) cooled.push(b)
      else active.push(b)
    }
    const scoreOf = (b: string): number => {
      const s = net[fingerprintOfBridge(b)]
      if (!s) return 0
      return s.successCount * 100 - s.failStreak * 150 - Math.min(s.avgPingMs, 3000) / 30
    }
    active.sort((a, b) => scoreOf(b) - scoreOf(a))
    return [...active, ...cooled]
  }

  reset(): void {
    this.writeAll({})
  }
}

// ---------- Waves 1..5 Mixed-Transport Planner ----------

export interface TorWave {
  waveNumber: number
  webtunnel: string[]
  obfs4: string[]
  snowflake: string[]
  bridges: string[]
}

const WAVE_QUOTAS = [
  { wt: 8, obfs4: 3, sf: 2 },
  { wt: 10, obfs4: 3, sf: 2 },
  { wt: 12, obfs4: 4, sf: 2 },
  { wt: 14, obfs4: 4, sf: 2 },
  { wt: 16, obfs4: 4, sf: 2 },
]

function sliceWrap(list: string[], offset: number, count: number): string[] {
  if (list.length === 0 || count <= 0) return []
  const out: string[] = []
  const take = Math.min(count, list.length)
  for (let i = 0; i < take; i++) {
    out.push(list[(offset + i) % list.length])
  }
  return out
}

export function buildTorWaves(pool: BridgePool, scoreStore?: TorBridgeScoreStore, networkKey = 'default'): TorWave[] {
  const wtRanked = scoreStore ? scoreStore.rank(networkKey, pool.webtunnel) : pool.webtunnel
  const obfsRanked = scoreStore ? scoreStore.rank(networkKey, pool.obfs4) : pool.obfs4
  const sfRanked = scoreStore ? scoreStore.rank(networkKey, pool.snowflake) : pool.snowflake
  let wtOff = 0
  let obfsOff = 0
  let sfOff = 0
  return WAVE_QUOTAS.map((q, idx) => {
    const wt = sliceWrap(wtRanked, wtOff, q.wt)
    const obfs = sliceWrap(obfsRanked, obfsOff, q.obfs4)
    const sf = sliceWrap(sfRanked, sfOff, q.sf)
    wtOff += wt.length
    obfsOff += obfs.length
    sfOff += sf.length
    return {
      waveNumber: idx + 1,
      webtunnel: wt,
      obfs4: obfs,
      snowflake: sf,
      bridges: [...wt, ...obfs, ...sf],
    }
  })
}

// ---------- TLS Record Splitter & Local SOCKS5 Fragment Proxy ----------

export function splitTlsClientHello(data: Buffer, chunkSize = 18): Buffer[] {
  if (data.length < 6 || data[0] !== 0x16 || data[1] !== 0x03) return [data]
  const recLen = (data[3] << 8) | data[4]
  if (recLen <= chunkSize || 5 + recLen > data.length) return [data]
  const out: Buffer[] = []
  let off = 0
  while (off < recLen) {
    const len = Math.min(chunkSize, recLen - off)
    const frame = Buffer.allocUnsafe(5 + len)
    frame[0] = 0x16
    frame[1] = data[1]
    frame[2] = data[2]
    frame[3] = (len >> 8) & 0xff
    frame[4] = len & 0xff
    data.copy(frame, 5, 5 + off, 5 + off + len)
    out.push(frame)
    off += len
  }
  if (5 + recLen < data.length) {
    out.push(data.subarray(5 + recLen))
  }
  return out
}

export class TorFragmentProxy {
  private server?: Server
  public port = 0

  constructor(
    private readonly chunkSize = 18,
    private readonly delayMs = 12,
  ) {}

  async start(): Promise<number> {
    if (this.server && this.port > 0) return this.port
    return await new Promise<number>((resolve, reject) => {
      const srv = createServer((client) => this.handleClient(client))
      srv.on('error', reject)
      srv.listen(0, '127.0.0.1', () => {
        const addr = srv.address()
        if (!addr || typeof addr === 'string') {
          srv.close()
          reject(new Error('failed to bind TorFragmentProxy'))
          return
        }
        this.server = srv
        this.port = addr.port
        resolve(this.port)
      })
    })
  }

  stop(): void {
    try {
      this.server?.close()
    } catch {
      // ignore close errors
    }
    this.server = undefined
    this.port = 0
  }

  private handleClient(client: Socket): void {
    let stage: 'greeting' | 'request' | 'relay' = 'greeting'
    let remote: Socket | undefined
    let firstClientPacket = true

    const cleanup = () => {
      client.destroy()
      remote?.destroy()
    }
    client.on('error', cleanup)
    client.on('close', () => remote?.destroy())

    client.on('data', (chunk: Buffer) => {
      if (stage === 'greeting') {
        if (chunk.length < 2 || chunk[0] !== 0x05) return cleanup()
        client.write(Buffer.from([0x05, 0x00]))
        stage = 'request'
        return
      }
      if (stage === 'request') {
        if (chunk.length < 7 || chunk[0] !== 0x05 || chunk[1] !== 0x01) return cleanup()
        const atyp = chunk[3]
        let host = ''
        let portOff = 0
        if (atyp === 0x01 && chunk.length >= 10) {
          host = `${chunk[4]}.${chunk[5]}.${chunk[6]}.${chunk[7]}`
          portOff = 8
        } else if (atyp === 0x03) {
          const dlen = chunk[4]
          if (chunk.length < 5 + dlen + 2) return cleanup()
          host = chunk.subarray(5, 5 + dlen).toString('utf8')
          portOff = 5 + dlen
        } else if (atyp === 0x04 && chunk.length >= 22) {
          const parts: string[] = []
          for (let i = 0; i < 16; i += 2) parts.push(chunk.readUInt16BE(4 + i).toString(16))
          host = parts.join(':')
          portOff = 20
        } else {
          return cleanup()
        }
        const targetPort = chunk.readUInt16BE(portOff)
        remote = connect({ host, port: targetPort })
        remote.on('error', cleanup)
        remote.on('close', () => client.destroy())
        remote.on('connect', () => {
          stage = 'relay'
          client.write(Buffer.from([0x05, 0x00, 0x00, 0x01, 0, 0, 0, 0, 0, 0]))
          remote!.on('data', (d) => client.write(d))
        })
        return
      }
      if (stage === 'relay' && remote) {
        if (firstClientPacket) {
          firstClientPacket = false
          const frames = splitTlsClientHello(chunk, this.chunkSize)
          if (frames.length > 1) {
            frames.forEach((f, idx) => {
              setTimeout(() => {
                if (remote && !remote.destroyed) remote.write(f)
              }, idx * this.delayMs)
            })
            return
          }
        }
        remote.write(chunk)
      }
    })
  }
}

// ---------- Parallel Bridge Pre-Scanner (OryvexVPN WebTunnelHandshake.scan parity) ----------

const BRIDGE_HOST_PORT_RE = /^(?:webtunnel|obfs4|meek_lite)\s+(?:\[([0-9a-fA-F:]+)\]|(\d{1,3}(?:\.\d{1,3}){3})):(\d{1,5})\b/

export function parseBridgeHostPort(line: string): { host: string; port: number } | undefined {
  const m = line.trim().match(BRIDGE_HOST_PORT_RE)
  if (!m) return undefined
  const host = m[1] || m[2]
  const port = Number(m[3])
  if (!host || !Number.isFinite(port) || port < 1 || port > 65535) return undefined
  return { host, port }
}

function probeTcpBridge(host: string, port: number, timeoutMs: number): Promise<number | undefined> {
  return new Promise((resolve) => {
    const t0 = Date.now()
    let settled = false
    const finish = (ms?: number) => {
      if (settled) return
      settled = true
      clearTimeout(timer)
      try { sock.destroy() } catch {}
      resolve(ms)
    }
    const sock = connect({ host, port })
    const timer = setTimeout(() => finish(undefined), timeoutMs)
    sock.once('connect', () => finish(Math.max(1, Date.now() - t0)))
    sock.once('error', () => finish(undefined))
  })
}

/**
 * Probes up to `maxProbe` WebTunnel/obfs4 bridges concurrently in parallel (matching OryvexVPN Smart Tor)
 * and returns reachable bridges sorted fastest-first with their measured RTT in ms.
 */
export async function preScanBridges(
  bridges: string[],
  opts?: { maxProbe?: number; timeoutMs?: number; concurrency?: number; cancelled?: () => boolean }
): Promise<{ line: string; ms: number }[]> {
  const maxProbe = opts?.maxProbe ?? 24
  const timeoutMs = opts?.timeoutMs ?? 3_500
  const concurrency = opts?.concurrency ?? 12
  const cancelled = opts?.cancelled ?? (() => false)
  const targets = bridges.filter((b) => !!parseBridgeHostPort(b)).slice(0, maxProbe)
  if (!targets.length || cancelled()) return []
  const live: { line: string; ms: number }[] = []
  let cursor = 0
  const workers = Array.from({ length: Math.min(concurrency, targets.length) }, async () => {
    while (cursor < targets.length && !cancelled()) {
      const line = targets[cursor++]
      const ep = parseBridgeHostPort(line)
      if (!ep) continue
      const ms = await probeTcpBridge(ep.host, ep.port, timeoutMs)
      if (ms !== undefined) live.push({ line, ms })
    }
  })
  await Promise.all(workers)
  live.sort((a, b) => a.ms - b.ms)
  return live
}
