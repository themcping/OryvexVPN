// Discord activity ("Rich Presence"): shows OryvexVPN's connection status on the user's Discord
// profile. Talks to the Discord desktop app on this PC over its local named pipe
// (\\?\pipe\discord-ipc-N), so nothing goes over the internet. The protocol is small: each
// message is an opcode and a length (both little-endian int32) followed by JSON.
import { randomUUID } from 'node:crypto'
import { connect, type Socket } from 'node:net'
import type { DiscordRpcStatus } from '../shared/types'

/** OryvexVPN application in the Discord developer portal (set via Mirror/discord-rpc.json or ORYVEX_DISCORD_CLIENT_ID). */
export const DISCORD_CLIENT_ID = (process.env.ORYVEX_DISCORD_CLIENT_ID || '1583062078174789664').trim()

/** Base retry interval for smart backoff when Discord isn't running yet. */
const RETRY_BASE_MS = 5_000
const RETRY_MAX_MS = 60_000
const HANDSHAKE_TIMEOUT_MS = 4_000
const ACTION_COOLDOWN_MS = 1_200

const enum Op {
  Handshake = 0,
  Frame = 1,
  Close = 2,
  Ping = 3,
  Pong = 4
}

/** What Discord shows under the user's name. See Discord's SET_ACTIVITY. */
export interface DiscordActivity {
  details?: string
  state?: string
  /** Milliseconds since the epoch; Discord counts up from it ("01:23 elapsed"). */
  timestamps?: { start?: number }
  /** Images: keys uploaded under Rich Presence → Art Assets, or https URLs. The small one sits on the large one's corner. */
  assets?: { large_image?: string; large_text?: string; small_image?: string; small_text?: string }
  buttons?: { label: string; url: string }[]
}

export function encodeFrame(op: number, data: unknown): Buffer {
  const json = Buffer.from(JSON.stringify(data))
  const head = Buffer.alloc(8)
  head.writeInt32LE(op, 0)
  head.writeInt32LE(json.length, 4)
  return Buffer.concat([head, json])
}

/** Splits complete frames off the front of `buf`; returns them and what is left. */
export function decodeFrames(buf: Buffer): { frames: { op: number; data: any }[]; rest: Buffer } {
  const frames: { op: number; data: any }[] = []
  while (buf.length >= 8) {
    const len = buf.readInt32LE(4)
    if (len < 0 || len > 4 * 1024 * 1024) break
    if (buf.length < 8 + len) break
    let data: unknown
    try {
      data = JSON.parse(buf.subarray(8, 8 + len).toString())
    } catch {
      data = undefined
    }
    frames.push({ op: buf.readInt32LE(0), data })
    buf = buf.subarray(8 + len)
  }
  return { frames, rest: buf }
}

export function discordPipe(n: number): string {
  return process.platform === 'win32' ? `\\\\?\\pipe\\discord-ipc-${n}` : `${process.env.XDG_RUNTIME_DIR || process.env.TMPDIR || '/tmp'}/discord-ipc-${n}`
}

/**
 * Keeps one activity on Discord while enabled: connects when Discord is running (and again
 * whenever it restarts if autoReconnect is on), resends the current activity after each connect,
 * supports explicit Disconnect and Reconnect/Restart without leaking pipe handles or timers,
 * and clears presence cleanly when disabled or when the app exits.
 */
export class DiscordPresence {
  private enabled = false
  private autoReconnect = true
  private manuallyDisconnected = false
  private socket?: Socket
  private ready = false
  private state: DiscordRpcStatus['state'] = 'disabled'
  private activity: DiscordActivity | null = null
  /** The activity Discord has now (JSON), so unchanged updates aren't resent. */
  private sent?: string
  private retry?: NodeJS.Timeout
  private handshakeTimer?: NodeJS.Timeout
  private retryCount = 0
  private connecting = false
  private actionInFlight = false
  private lastActionAt = 0
  private warned = false
  private connectedUser = ''
  private lastError = ''
  private lastErrorCode = ''
  private lastSyncedAt?: number

  constructor(
    private log: (text: string, level?: 'info' | 'warn') => void,
    private clientId = DISCORD_CLIENT_ID,
    private pipe = discordPipe
  ) {}

  setClientId(id: string): void {
    const clean = id.trim()
    if (!/^\d{17,20}$/.test(clean) && clean !== '') return
    if (clean === this.clientId) return
    this.clientId = clean
    if (this.enabled && !this.manuallyDisconnected) {
      this.clearTimers()
      this.clearActivityAndClose()
      if (this.clientId) void this.connect(false)
    }
  }

  setAutoReconnect(on: boolean): void {
    this.autoReconnect = on
    if (!on) {
      this.clearRetry()
    } else if (this.enabled && !this.manuallyDisconnected && !this.ready && !this.connecting && !this.socket && this.clientId) {
      this.scheduleRetry()
    }
  }

  setEnabled(on: boolean): void {
    if (on === this.enabled) return
    this.enabled = on
    if (on) {
      this.manuallyDisconnected = false
      this.retryCount = 0
      this.lastError = ''
      this.lastErrorCode = ''
      if (this.clientId) {
        this.state = 'connecting'
        void this.connect(false)
      } else {
        this.state = 'error'
        this.lastErrorCode = 'client_id_missing'
        this.lastError = 'Discord Client ID is not configured yet'
      }
    } else {
      this.manuallyDisconnected = false
      this.clearTimers()
      this.clearActivityAndClose()
      this.lastError = ''
      this.lastErrorCode = ''
      this.state = 'disabled'
    }
  }

  /** Explicitly disconnects the active IPC pipe and clears Discord presence without turning off the master toggle. */
  async disconnect(): Promise<DiscordRpcStatus> {
    if (this.actionInFlight) return this.getStatus()
    this.actionInFlight = true
    try {
      this.manuallyDisconnected = true
      this.clearTimers()
      this.clearActivityAndClose()
      this.lastError = ''
      this.lastErrorCode = ''
      this.state = this.enabled ? 'disconnected' : 'disabled'
      this.log('Discord activity: disconnected by user')
      return this.getStatus()
    } finally {
      this.lastActionAt = Date.now()
      this.actionInFlight = false
    }
  }

  /** Fully tears down any existing pipe/timers and establishes a fresh Discord IPC session, re-sending live VPN activity. */
  async reconnect(): Promise<DiscordRpcStatus> {
    if (!this.enabled) return this.getStatus()
    const now = Date.now()
    if (this.actionInFlight || now - this.lastActionAt < ACTION_COOLDOWN_MS) {
      return this.getStatus()
    }
    this.actionInFlight = true
    try {
      this.manuallyDisconnected = false
      this.retryCount = 0
      this.lastError = ''
      this.lastErrorCode = ''
      this.clearTimers()
      this.clearActivityAndClose()

      if (!this.clientId) {
        this.state = 'error'
        this.lastErrorCode = 'client_id_missing'
        this.lastError = 'Discord Client ID is not configured yet'
        return this.getStatus()
      }

      this.state = 'reconnecting'
      await this.connectAndWait(true)
      return this.getStatus()
    } finally {
      this.lastActionAt = Date.now()
      this.actionInFlight = false
    }
  }

  /** The activity to show, or null to show none. Sent now if connected, else on the next connect. */
  update(activity: DiscordActivity | null): void {
    this.activity = activity
    if (this.ready) this.send(activity)
  }

  getStatus(): DiscordRpcStatus {
    return {
      enabled: this.enabled,
      connected: this.ready,
      state: this.state,
      autoReconnect: this.autoReconnect,
      username: this.connectedUser || undefined,
      clientId: this.clientId,
      lastError: this.lastError || undefined,
      lastErrorCode: this.lastErrorCode || undefined,
      lastSyncedAt: this.lastSyncedAt
    }
  }

  async testConnection(): Promise<{ ok: boolean; username?: string; error?: string; errorCode?: string }> {
    if (!this.clientId) return { ok: false, errorCode: 'client_id_missing', error: 'Discord Client ID is not configured yet' }
    if (this.ready) {
      this.lastSyncedAt = Date.now()
      return { ok: true, username: this.connectedUser || 'Discord' }
    }
    try {
      let sock: Socket | undefined
      for (let n = 0; n < 10 && !sock; n++) sock = await this.open(this.pipe(n))
      if (!sock) return { ok: false, errorCode: 'discord_not_running', error: 'Discord desktop app is not running' }
      return await new Promise((resolve) => {
        let settled = false
        let buf: Buffer = Buffer.alloc(0)
        const done = (res: { ok: boolean; username?: string; error?: string; errorCode?: string }) => {
          if (settled) return
          settled = true
          clearTimeout(timer)
          try {
            sock?.destroy()
          } catch {}
          resolve(res)
        }
        const timer = setTimeout(() => done({ ok: false, errorCode: 'handshake_timeout', error: 'Discord IPC handshake timed out' }), HANDSHAKE_TIMEOUT_MS)
        sock.on('data', (chunk: Buffer) => {
          const { frames, rest } = decodeFrames(Buffer.concat([buf, chunk]))
          buf = rest
          for (const f of frames) {
            if (f.op === Op.Frame && f.data?.evt === 'READY') {
              done({ ok: true, username: f.data?.data?.user?.username || 'Discord' })
              return
            }
            if (f.op === Op.Close || f.data?.evt === 'ERROR') {
              done({
                ok: false,
                errorCode: 'handshake_rejected',
                error: f.data?.message || f.data?.data?.message || 'Discord rejected handshake'
              })
              return
            }
          }
        })
        sock.on('error', (e) => done({ ok: false, errorCode: 'connection_closed', error: e.message }))
        sock.write(encodeFrame(Op.Handshake, { v: 1, client_id: this.clientId }))
      })
    } catch (e) {
      return { ok: false, errorCode: 'connection_closed', error: e instanceof Error ? e.message : String(e) }
    }
  }

  /** Clean shutdown on app exit: clears active presence immediately and disposes all timers and pipe handles. */
  dispose(): void {
    this.enabled = false
    this.manuallyDisconnected = false
    this.clearTimers()
    this.clearActivityAndClose()
    this.state = 'disabled'
  }

  private clearActivityAndClose(): void {
    if (this.ready && this.socket && !this.socket.destroyed) {
      try {
        this.sent = undefined
        this.socket.write(encodeFrame(Op.Frame, { cmd: 'SET_ACTIVITY', args: { pid: process.pid, activity: null }, nonce: randomUUID() }))
      } catch {}
    }
    this.close()
  }

  private send(activity: DiscordActivity | null): void {
    const json = JSON.stringify(activity)
    if (json === this.sent || !this.socket || this.socket.destroyed) return
    try {
      this.sent = json
      this.socket.write(encodeFrame(Op.Frame, { cmd: 'SET_ACTIVITY', args: { pid: process.pid, activity }, nonce: randomUUID() }))
      this.lastSyncedAt = Date.now()
    } catch {
      this.close()
    }
  }

  private async connectAndWait(isReconnect: boolean): Promise<void> {
    await this.connect(isReconnect)
    if (!this.socket || this.ready) return
    // Wait up to HANDSHAKE_TIMEOUT_MS for READY or close/error so UI gets an immediate accurate status
    await new Promise<void>((resolve) => {
      const start = Date.now()
      const poll = setInterval(() => {
        if (this.ready || !this.socket || this.state === 'error' || this.state === 'disconnected' || Date.now() - start >= HANDSHAKE_TIMEOUT_MS) {
          clearInterval(poll)
          resolve()
        }
      }, 100)
    })
  }

  private async connect(isReconnect: boolean): Promise<void> {
    if (this.connecting || this.socket || !this.enabled || this.manuallyDisconnected || !this.clientId) return
    this.connecting = true
    this.state = isReconnect ? 'reconnecting' : 'connecting'
    let socket: Socket | undefined
    try {
      // Discord takes the first free pipe of discord-ipc-0..9 (more than one when Canary / PTB run too).
      for (let n = 0; n < 10 && !socket; n++) socket = await this.open(this.pipe(n))
    } finally {
      this.connecting = false
    }
    if (!this.enabled || this.manuallyDisconnected) {
      socket?.destroy()
      return
    }
    if (!socket) {
      this.lastErrorCode = 'discord_not_running'
      this.lastError = 'Discord desktop app is not running'
      this.state = 'error'
      if (this.autoReconnect) this.scheduleRetry()
      return
    }
    this.socket = socket
    let buf: Buffer = Buffer.alloc(0)
    this.clearHandshakeTimer()
    this.handshakeTimer = setTimeout(() => {
      if (this.socket === socket && !this.ready) {
        this.lastErrorCode = 'handshake_timeout'
        this.lastError = 'Discord IPC handshake timed out'
        this.state = 'error'
        this.close()
        if (this.autoReconnect && !this.manuallyDisconnected) this.scheduleRetry()
      }
    }, HANDSHAKE_TIMEOUT_MS)
    this.handshakeTimer.unref?.()

    socket.on('data', (chunk: Buffer) => {
      if (this.socket !== socket) return
      const { frames, rest } = decodeFrames(Buffer.concat([buf, chunk]))
      buf = rest
      for (const f of frames) this.onFrame(f.op, f.data)
    })
    socket.on('close', () => {
      if (this.socket !== socket) return
      this.clearHandshakeTimer()
      const wasReady = this.ready
      this.close()
      if (!this.enabled) {
        this.state = 'disabled'
      } else if (this.manuallyDisconnected) {
        this.state = 'disconnected'
      } else if (this.autoReconnect) {
        this.state = wasReady ? 'reconnecting' : 'error'
        this.scheduleRetry()
      } else {
        this.state = 'disconnected'
      }
    })
    socket.on('error', () => undefined)
    try {
      socket.write(encodeFrame(Op.Handshake, { v: 1, client_id: this.clientId }))
    } catch {
      this.close()
      this.lastErrorCode = 'connection_closed'
      this.lastError = 'Failed to write Discord IPC handshake'
      this.state = 'error'
      if (this.autoReconnect && !this.manuallyDisconnected) this.scheduleRetry()
    }
  }

  private open(path: string): Promise<Socket | undefined> {
    return new Promise((resolve) => {
      let settled = false
      const s = connect(path)
      const t = setTimeout(() => {
        if (settled) return
        settled = true
        s.destroy()
        resolve(undefined)
      }, 600)
      s.once('connect', () => {
        if (settled) return
        settled = true
        clearTimeout(t)
        s.removeAllListeners('error')
        resolve(s)
      })
      s.once('error', () => {
        if (settled) return
        settled = true
        clearTimeout(t)
        s.destroy()
        resolve(undefined)
      })
    })
  }

  private onFrame(op: number, data: any): void {
    if (op === Op.Ping) return void this.socket?.write(encodeFrame(Op.Pong, data))
    if (op === Op.Close) {
      this.lastErrorCode = 'connection_closed'
      this.lastError = data?.message ?? `Discord closed the connection (${data?.code ?? 'closed'})`
      this.state = 'error'
      this.log(`Discord activity: ${this.lastError}`, 'warn')
      this.socket?.destroy()
      return
    }
    if (op !== Op.Frame) return
    if (data?.evt === 'READY') {
      this.clearHandshakeTimer()
      this.ready = true
      this.retryCount = 0
      this.lastError = ''
      this.lastErrorCode = ''
      this.state = 'connected'
      this.connectedUser = data.data?.user?.username ?? ''
      this.lastSyncedAt = Date.now()
      this.sent = undefined
      if (!this.warned) this.log(`Discord activity: connected to Discord${data.data?.user?.username ? ` (${data.data.user.username})` : ''}`)
      this.warned = true
      this.send(this.activity)
    } else if (data?.evt === 'ERROR') {
      this.lastErrorCode = 'activity_rejected'
      this.lastError = data.data?.message ?? 'Discord refused the activity'
      this.log(`Discord activity: ${this.lastError}`, 'warn')
    }
  }

  private close(): void {
    const s = this.socket
    this.socket = undefined
    this.ready = false
    this.connectedUser = ''
    this.sent = undefined
    if (s) {
      try {
        s.removeAllListeners()
        s.destroy()
      } catch {}
    }
  }

  private scheduleRetry(): void {
    if (!this.enabled || !this.autoReconnect || this.manuallyDisconnected || this.retry) return
    this.retryCount = Math.min(this.retryCount + 1, 5)
    const delayMs = Math.min(RETRY_BASE_MS * (1 << (this.retryCount - 1)), RETRY_MAX_MS)
    this.retry = setTimeout(() => {
      this.retry = undefined
      if (this.enabled && this.autoReconnect && !this.manuallyDisconnected) {
        void this.connect(true)
      }
    }, delayMs)
    this.retry.unref?.()
  }

  private clearRetry(): void {
    if (this.retry) {
      clearTimeout(this.retry)
      this.retry = undefined
    }
  }

  private clearHandshakeTimer(): void {
    if (this.handshakeTimer) {
      clearTimeout(this.handshakeTimer)
      this.handshakeTimer = undefined
    }
  }

  private clearTimers(): void {
    this.clearRetry()
    this.clearHandshakeTimer()
  }
}
