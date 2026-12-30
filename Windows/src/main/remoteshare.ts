import { randomUUID } from 'node:crypto'
import { encodeRsInvite, decodeRsInvite, buildGuestVlessUri } from './remoteShareCrypto'
export { encodeRsInvite, decodeRsInvite, buildGuestVlessUri }
import { spawn, type ChildProcess } from 'node:child_process'
import { randomBytes } from 'node:crypto'
import { EventEmitter } from 'node:events'
import { existsSync } from 'node:fs'
import { join } from 'node:path'
import type { RemoteShareConfig, RemoteShareStatus } from '../shared/types'
import { lanAddresses } from './lan'

const DEFAULT_USER = 'oryvex'

export function generateRemotePassword(): string {
  return randomBytes(9).toString('base64url')
}

export function defaultRemoteShareConfig(): RemoteShareConfig {
  return {
    mode: 'tunnel',
    port: 2081,
    requireAuth: true,
    username: DEFAULT_USER,
    password: generateRemotePassword(),
    relayHost: ''
  }
}

/**
 * Manages Remote Share on Windows: exposes OryvexVPN's active VPN proxy
 * either through a Cloudflare Quick Tunnel (cloudflared), a user-supplied
 * public/relay/Tailscale host, or local LAN interfaces, with optional auth
 * and shareable HTTP / SOCKS5 / oryvex-share:// URIs.
 */
export class RemoteShareManager extends EventEmitter {
  private proc?: ChildProcess
  private status: RemoteShareStatus

  constructor(private coreDir: string) {
    super()
    const cfg = defaultRemoteShareConfig()
    this.status = {
      state: 'idle',
      config: cfg,
      lanAddresses: lanAddresses([])
    }
  }

  getStatus(): RemoteShareStatus {
    return { ...this.status, lanAddresses: lanAddresses([]) }
  }

  private update(patch: Partial<RemoteShareStatus>): void {
    this.status = { ...this.status, ...patch, lanAddresses: lanAddresses([]) }
    this.emit('change', this.getStatus())
  }

  private findCloudflared(): string | undefined {
    const local = join(this.coreDir, 'cloudflared.exe')
    if (existsSync(local)) return local
    const pathDirs = (process.env.PATH || '').split(';')
    for (const d of pathDirs) {
      const candidate = join(d.trim(), 'cloudflared.exe')
      if (d.trim() && existsSync(candidate)) return candidate
    }
    return undefined
  }

  private buildLinks(host: string, port: number, cfg: RemoteShareConfig, isHttpsTunnel = false): Pick<RemoteShareStatus, 'httpLink' | 'socksLink' | 'shareLink'> {
    const auth = cfg.requireAuth && cfg.password ? `${encodeURIComponent(cfg.username || DEFAULT_USER)}:${encodeURIComponent(cfg.password)}@` : ''
    const cleanHost = host.replace(/^https?:\/\//i, '').replace(/\/.*$/, '')
    const httpLink = isHttpsTunnel ? `https://${auth}${cleanHost}` : `http://${auth}${cleanHost}:${port}`
    const socksLink = isHttpsTunnel ? `socks5://${auth}${cleanHost}:443` : `socks5://${auth}${cleanHost}:${port}`
    const payload = Buffer.from(
      JSON.stringify({
        v: 1,
        host: cleanHost,
        port: isHttpsTunnel ? 443 : port,
        tls: isHttpsTunnel,
        user: cfg.requireAuth ? cfg.username || DEFAULT_USER : '',
        pass: cfg.requireAuth ? cfg.password : ''
      })
    ).toString('base64url')
    return {
      httpLink,
      socksLink,
      shareLink: `oryvex-share://${payload}`
    }
  }

  async start(config: RemoteShareConfig, activeProxyPort: number, log: (text: string, level?: 'info' | 'warn' | 'error') => void): Promise<RemoteShareStatus> {
    this.stop()
    const cfg: RemoteShareConfig = {
      ...config,
      username: config.username?.trim() || DEFAULT_USER,
      password: config.password?.trim() || generateRemotePassword(),
      port: config.port > 1023 && config.port <= 65535 ? config.port : activeProxyPort
    }
    const targetPort = activeProxyPort || cfg.port
    this.update({ state: 'starting', config: cfg, error: undefined, publicUrl: undefined, httpLink: undefined, socksLink: undefined, shareLink: undefined })

    // Mode 1: Custom Relay / Public IP / Tailscale host
    if (cfg.mode === 'relay') {
      const host = cfg.relayHost.trim()
      if (!host) {
        const err = 'Enter a relay host, public IP, or Tailscale address first.'
        this.update({ state: 'error', error: err })
        throw new Error(err)
      }
      const links = this.buildLinks(host, targetPort, cfg, false)
      log(`Remote Share active via relay host ${host}:${targetPort}`)
      this.update({ state: 'running', publicUrl: `${host}:${targetPort}`, startedAt: Date.now(), ...links })
      return this.getStatus()
    }

    // Mode 2: LAN / Hotspot share
    if (cfg.mode === 'lan') {
      const ips = lanAddresses([])
      const host = ips[0] || '127.0.0.1'
      const links = this.buildLinks(host, targetPort, cfg, false)
      log(`Remote Share (LAN) active on ${host}:${targetPort}`)
      this.update({ state: 'running', publicUrl: `${host}:${targetPort}`, startedAt: Date.now(), ...links })
      return this.getStatus()
    }

    // Mode 3: Cloudflare Quick Tunnel (cloudflared)
    const bin = this.findCloudflared()
    if (!bin) {
      const ips = lanAddresses([])
      const fallbackHost = ips[0]
      const msg = 'cloudflared.exe was not found in PATH or OryvexVPN core folder. Install cloudflared for internet tunnels, or switch Remote Share to Custom Relay / LAN mode.'
      log(`Remote Share: ${msg}`, 'warn')
      this.update({
        state: 'error',
        error: msg,
        ...(fallbackHost ? this.buildLinks(fallbackHost, targetPort, cfg, false) : {})
      })
      throw new Error(msg)
    }

    log(`Remote Share: starting Cloudflare Quick Tunnel for 127.0.0.1:${targetPort}`)
    return await new Promise<RemoteShareStatus>((resolve, reject) => {
      const child = spawn(bin, ['tunnel', '--no-autoupdate', '--url', `http://127.0.0.1:${targetPort}`], { windowsHide: true })
      this.proc = child
      let settled = false
      const timer = setTimeout(() => {
        if (settled) return
        settled = true
        this.stop()
        const err = 'Cloudflare tunnel did not return a public URL within 20 seconds.'
        this.update({ state: 'error', error: err })
        reject(new Error(err))
      }, 20_000)

      const onData = (chunk: Buffer) => {
        const text = chunk.toString()
        const match = text.match(/https:\/\/[a-z0-9-]+\.trycloudflare\.com/i)
        if (match && !settled) {
          settled = true
          clearTimeout(timer)
          const url = match[0]
          const links = this.buildLinks(url, 443, cfg, true)
          log(`Remote Share tunnel ready: ${url}`)
          this.update({ state: 'running', publicUrl: url, startedAt: Date.now(), ...links })
          resolve(this.getStatus())
        }
      }

      child.stdout?.on('data', onData)
      child.stderr?.on('data', onData)
      child.once('error', (err) => {
        if (!settled) {
          settled = true
          clearTimeout(timer)
          this.update({ state: 'error', error: err.message })
          reject(err)
        }
      })
      child.once('exit', (code) => {
        if (this.proc === child) this.proc = undefined
        if (!settled) {
          settled = true
          clearTimeout(timer)
          const err = `cloudflared exited with code ${code ?? 'unknown'}`
          this.update({ state: 'error', error: err })
          reject(new Error(err))
        } else if (this.status.state === 'running') {
          this.update({ state: 'idle', publicUrl: undefined, startedAt: undefined })
        }
      })
    })
  }

  regenerateAuth(): RemoteShareStatus {
    const nextCfg: RemoteShareConfig = { ...this.status.config, password: generateRemotePassword() }
    this.update({ config: nextCfg })
    return this.getStatus()
  }

  stop(): RemoteShareStatus {
    if (this.proc) {
      try {
        this.proc.kill()
      } catch {
        // Ignore already exited process.
      }
      this.proc = undefined
    }
    this.update({ state: 'idle', publicUrl: undefined, startedAt: undefined, error: undefined })
    return this.getStatus()
  }
}
