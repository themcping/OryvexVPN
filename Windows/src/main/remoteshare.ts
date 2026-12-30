import { randomBytes } from 'node:crypto'
import { EventEmitter } from 'node:events'
import type { RemoteShareConfig, RemoteShareStatus } from '../shared/types'
import { lanAddresses } from './lan'

const DEFAULT_USER = 'oryvex'

export function generateRemotePassword(): string {
  return randomBytes(9).toString('base64url')
}

export function defaultRemoteShareConfig(): RemoteShareConfig {
  return {
    mode: 'lan',
    port: 2081,
    requireAuth: false,
    username: DEFAULT_USER,
    password: generateRemotePassword(),
    relayHost: ''
  }
}

/**
 * Manages LAN / Hotspot sharing on Windows: exposes OryvexVPN's active local proxy
 * to phones, tablets, PCs, and consoles on the same Wi-Fi or Hotspot with
 * optional auth, live local IP detection, and shareable SOCKS5 / HTTP links.
 */
export class RemoteShareManager extends EventEmitter {
  private status: RemoteShareStatus

  constructor(_coreDir: string) {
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

  private buildLinks(host: string, port: number, cfg: RemoteShareConfig): Pick<RemoteShareStatus, 'httpLink' | 'socksLink' | 'shareLink'> {
    const auth = cfg.requireAuth && cfg.password ? `${encodeURIComponent(cfg.username || DEFAULT_USER)}:${encodeURIComponent(cfg.password)}@` : ''
    const cleanHost = host.replace(/^https?:\/\//i, '').replace(/\/.*$/, '')
    const httpLink = `http://${auth}${cleanHost}:${port}`
    const socksLink = `socks5://${auth}${cleanHost}:${port}`
    return {
      httpLink,
      socksLink,
      shareLink: socksLink
    }
  }

  async start(config: RemoteShareConfig, activeProxyPort: number, log: (text: string, level?: 'info' | 'warn' | 'error') => void): Promise<RemoteShareStatus> {
    this.stop()
    const ips = lanAddresses([])
    const preferredHost = config.relayHost?.trim() && ips.includes(config.relayHost.trim()) ? config.relayHost.trim() : ips[0] || '127.0.0.1'
    const cfg: RemoteShareConfig = {
      ...config,
      mode: 'lan',
      relayHost: preferredHost,
      username: config.username?.trim() || DEFAULT_USER,
      password: config.password?.trim() || generateRemotePassword(),
      port: activeProxyPort || (config.port > 1023 && config.port <= 65535 ? config.port : 2081)
    }
    const targetPort = cfg.port
    const links = this.buildLinks(preferredHost, targetPort, cfg)
    log(`LAN / Hotspot share active on ${preferredHost}:${targetPort}`)
    this.update({
      state: 'running',
      config: cfg,
      error: undefined,
      publicUrl: `${preferredHost}:${targetPort}`,
      startedAt: Date.now(),
      ...links
    })
    return this.getStatus()
  }

  regenerateAuth(): RemoteShareStatus {
    const nextCfg: RemoteShareConfig = { ...this.status.config, mode: 'lan', password: generateRemotePassword() }
    const running = this.status.state === 'running'
    const host = nextCfg.relayHost || lanAddresses([])[0] || '127.0.0.1'
    const links = running ? this.buildLinks(host, nextCfg.port, nextCfg) : {}
    this.update({ config: nextCfg, ...links })
    return this.getStatus()
  }

  stop(): RemoteShareStatus {
    this.update({
      state: 'idle',
      publicUrl: undefined,
      httpLink: undefined,
      socksLink: undefined,
      shareLink: undefined,
      startedAt: undefined,
      error: undefined
    })
    return this.getStatus()
  }
}
