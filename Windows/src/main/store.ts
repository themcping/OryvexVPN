// Persists app state (servers, subscriptions, app rules, theme, settings) in the internal
// OryvexVPN SQLite database (`oryvex.db`), with automatic one-time migration from legacy `state.json`.
import { randomUUID } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import type { AppState, Settings } from '../shared/types'
import { OryvexDatabase } from './db'
import { isWarp, isWarpConfig } from './warp'
import { newWayServer } from './ways'

export const DEFAULT_SETTINGS: Settings = {
  mode: 'per-app',
  proMode: false,
  mirrorUrl: '',
  mirrorAutoSync: true,
  warpMode: 'auto',
  warpNoizeProfile: 'auto',
  warpEch: false,
  warpIpStack: 'auto',
  warpCustomEndpoint: '',
  warpCustomSni: '',
  bypassIran: true,
  bypassRussia: false,
  bypassChina: false,
  mixedPort: 2080,
  lanShare: false,
  lanPassword: '',
  testUrl: 'https://www.gstatic.com/generate_204',
  healthTimeoutSec: 0,
  strictRoute: true,
  dnsMode: 'fakeip',
  tunStack: 'mixed',
  tunMtu: 0,
  logLevel: 'warn',
  autoPing: true,
  cutoffWays: false,
  autoServer: false,
  showInDiscord: true,
  language: 'en',
  buttonStyle: 'dashboard',
  warpPsiphon: '',
  through: '',
  oryvexTheme: 'royal_blue',
  realConnectivity: true,
  enableIpv6: false,
  autoConnect: false,
  autoReconnect: true,
  startWithWindows: false,
  closeToTray: true,
  discordShowServer: true,
  discordShowCountry: true,
  discordShowProtocol: true,
  discordShowTimer: true,
  discordShowIdle: false,
  discordAutoReconnect: true,
  scannerConcurrency: 24,
  scannerTimeoutMs: 800,
  scannerEarlyStop: 5,
  scannerMaxPingMs: 260,
  scannerMaxIps: 60,
  fullTestConcurrency: 4,
  endpointCacheEnabled: true,
  endpointCacheTtlHours: 24,
  torTlsFragmentEnabled: true,
  torAutoRefreshBridges: true,
  directStrategy: 'auto',
  directIpv6Enabled: true,
  directAntiDpiEnabled: true,
  settingsVersion: 6
}

export class Store {
  state: AppState
  private readonly db: OryvexDatabase

  constructor(private file: string) {
    this.db = new OryvexDatabase(join(dirname(file), 'oryvex.db'))
    this.state = this.load()
  }

  private normalize(saved: Partial<AppState>): AppState {
    const empty: AppState = { servers: [], subscriptions: [], appRules: [], settings: { ...DEFAULT_SETTINGS } }
    // Keep all known settings (including theme, mirror, WARP, and nested advanced connection settings).
    const settings: Settings = { ...DEFAULT_SETTINGS }
    for (const key of Object.keys(DEFAULT_SETTINGS) as (keyof Settings)[]) {
      if (saved.settings?.[key] !== undefined) Object.assign(settings, { [key]: saved.settings[key] })
    }
    if (saved.settings?.advanced && typeof saved.settings.advanced === 'object') {
      settings.advanced = { ...saved.settings.advanced }
    }
    const version = saved.settings?.settingsVersion ?? 1
    if (version < 2) {
      settings.dnsMode = DEFAULT_SETTINGS.dnsMode
      settings.strictRoute = DEFAULT_SETTINGS.strictRoute
    }
    if (version < 3) settings.showInDiscord = true
    settings.settingsVersion = DEFAULT_SETTINGS.settingsVersion
    const VALID_PROTOCOLS = new Set(['vless', 'vmess', 'trojan', 'shadowsocks', 'hysteria2', 'tuic', 'socks', 'http', 'warp', 'firefox', 'psiphon', 'lantern', 'proton', 'veepn', 'onevpn', 'vpngate', 'tor', 'friend', 'google', 'dns', 'orydrive', 'nimbex', 'emergency', 'chain', 'autofree'])
    const servers = (saved.servers || []).filter((s) => !(s as { otherVpn?: boolean }).otherVpn && VALID_PROTOCOLS.has(s.protocol))
    let selectedServerId = servers.some((s) => s.id === saved.selectedServerId) ? saved.selectedServerId : undefined
    if (version < 4) {
      const choice = settings.warpPsiphon
      if (choice === 'auto' || (choice && choice !== 'IR' && /^[A-Z]{2}$/.test(choice))) {
        const psiphon = servers.find((s) => s.protocol === 'psiphon') ?? newWayServer(randomUUID(), [{ kind: 'psiphon', location: choice === 'auto' ? undefined : choice }], 'auto')
        if (!servers.includes(psiphon)) servers.unshift(psiphon)
        if (servers.some((s) => s.id === selectedServerId && isWarp(s) && !isWarpConfig(s))) selectedServerId = psiphon.id
        settings.warpPsiphon = ''
      }
      for (const s of servers) if (s.protocol === 'chain') s.name = s.server = 'Advanced connection'
    }
    for (const s of servers) if (s.protocol === 'autofree' && s.name === 'Free, auto') s.name = s.server = 'Auto connection'
    return { ...empty, ...saved, servers, selectedServerId, settings }
  }

  private load(): AppState {
    const empty: AppState = { servers: [], subscriptions: [], appRules: [], settings: { ...DEFAULT_SETTINGS } }

    // 1. Primary source: internal OryvexVPN SQLite database (`oryvex.db`).
    const fromDb = this.db.loadState()
    if (fromDb) {
      return this.normalize(fromDb)
    }

    // 2. One-time automatic migration from legacy `state.json` into `oryvex.db`.
    if (!existsSync(this.file)) return empty
    try {
      const saved = JSON.parse(readFileSync(this.file, 'utf8')) as Partial<AppState>
      const normalized = this.normalize(saved)
      try {
        this.db.saveState(normalized)
      } catch {
        // Non-fatal; state.json still holds the data.
      }
      return normalized
    } catch {
      renameSync(this.file, this.file + '.broken')
      return empty
    }
  }

  save(): void {
    // Write atomically to the internal SQLite database (`oryvex.db`).
    try {
      this.db.saveState(this.state)
    } catch {
      // Non-fatal: state.json snapshot below still preserves all changes.
    }
    // Keep legacy `state.json` updated as a readable snapshot.
    try {
      mkdirSync(dirname(this.file), { recursive: true })
      const tmp = `${this.file}.${process.pid}.tmp`
      const payload = JSON.stringify(this.state, null, 2)
      writeFileSync(tmp, payload, 'utf8')
      try {
        renameSync(tmp, this.file)
      } catch {
        writeFileSync(this.file, payload, 'utf8')
      }
    } catch {
      // ignore snapshot failure if locked
    }
  }

  update(fn: (s: AppState) => void): void {
    fn(this.state)
    this.save()
  }

  close(): void {
    this.db.close()
  }
}
