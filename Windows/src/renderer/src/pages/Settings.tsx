import { OryvexThemePicker } from '../components/OryvexThemePicker'
import { AdvancedConnectionCard } from '../components/AdvancedConnectionCard'
import { MarkdownNotes } from '../components/MarkdownNotes'
import { NimbexSetupPanel, OryDriveSetupPanel } from '../components/CustomCoresSetup'
import { WayIcon } from '@/components/Ways'
import { useEffect, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import {
  Activity,
  CheckCircle2,
  Cpu,
  Globe,
  Info,
  Layers,
  LoaderCircle,
  MessageSquare,
  MonitorCog,
  Palette,
  PowerOff,
  RefreshCw,
  RotateCcw,
  Send,
  Server,
  Share2,
  Shield,
  Sliders,
  XCircle,
  Zap,
  type LucideIcon
} from 'lucide-react'
import { openTelegram } from '@/components/TelegramInvite'
import type { DiscordRpcStatus, OwnWaysInfo, Settings, UpdateStatus } from '../../../shared/types'
import { LAN_USER } from '../../../shared/lan'
import { ago } from '../format'
import { api, type PageProps } from '../App'
import { cn } from '@/lib/utils'
import { t, toLocalizedDigits } from '@/i18n'
import { PageHeader } from '@/components/common'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Switch } from '@/components/ui/switch'

type SettingsCategory = 'appearance' | 'network' | 'tunnels' | 'engine' | 'servers' | 'discord' | 'diagnostics' | 'about'

const CATEGORY_META: {
  id: SettingsCategory
  label: string
  icon: LucideIcon
  accent: string
  activeBg: string
}[] = [
  {
    id: 'appearance',
    label: 'Appearance',
    icon: Palette,
    accent: 'text-blue-400 border-blue-500/30 bg-blue-500/12',
    activeBg: 'border-blue-500/45 bg-blue-500/10 text-white'
  },
  {
    id: 'network',
    label: 'Routing',
    icon: Globe,
    accent: 'text-emerald-400 border-emerald-500/30 bg-emerald-500/12',
    activeBg: 'border-emerald-500/45 bg-emerald-500/10 text-white'
  },
  {
    id: 'tunnels',
    label: 'OryDrive & Nimbex',
    icon: Layers,
    accent: 'text-emerald-400 border-emerald-500/30 bg-emerald-500/12',
    activeBg: 'border-emerald-500/45 bg-emerald-500/10 text-white'
  },
  {
    id: 'engine',
    label: 'WARP Scanner & Performance',
    icon: Zap,
    accent: 'text-amber-400 border-amber-500/30 bg-amber-500/12',
    activeBg: 'border-amber-500/45 bg-amber-500/10 text-white'
  },
  {
    id: 'servers',
    label: 'Servers',
    icon: Server,
    accent: 'text-cyan-400 border-cyan-500/30 bg-cyan-500/12',
    activeBg: 'border-cyan-500/45 bg-cyan-500/10 text-white'
  },
  {
    id: 'discord',
    label: 'Discord',
    icon: MessageSquare,
    accent: 'text-indigo-400 border-indigo-500/30 bg-indigo-500/12',
    activeBg: 'border-indigo-500/45 bg-indigo-500/10 text-white'
  },
  {
    id: 'diagnostics',
    label: 'Diagnostics',
    icon: Activity,
    accent: 'text-teal-400 border-teal-500/30 bg-teal-500/12',
    activeBg: 'border-teal-500/45 bg-teal-500/10 text-white'
  },
  {
    id: 'about',
    label: 'About and updates',
    icon: Info,
    accent: 'text-sky-400 border-sky-500/30 bg-sky-500/12',
    activeBg: 'border-sky-500/45 bg-sky-500/10 text-white'
  }
]

export function SettingsPage({ state, status, update, run, onLanguageChange }: PageProps) {
  const [draft, setDraft] = useState<Settings>(state.settings)
  useEffect(() => setDraft(state.settings), [state.settings])

  const [category, setCategory] = useState<SettingsCategory>('appearance')
  const [ownWays, setOwnWays] = useState<OwnWaysInfo>()
  useEffect(() => {
    void api.getOwnWays().then(setOwnWays).catch(() => undefined)
  }, [])

  const lan = status.state === 'running' ? status.lan : undefined
  const dirty = JSON.stringify(draft) !== JSON.stringify(state.settings)
  const [barMounted, setBarMounted] = useState(dirty)
  const [barClosing, setBarClosing] = useState(false)
  useEffect(() => {
    if (dirty) {
      setBarMounted(true)
      setBarClosing(false)
      return
    }
    if (!barMounted) return
    setBarClosing(true)
    const timer = window.setTimeout(() => {
      setBarMounted(false)
      setBarClosing(false)
    }, 180)
    return () => window.clearTimeout(timer)
  }, [dirty, barMounted])

  const set = <K extends keyof Settings>(k: K, v: Settings[K]) => setDraft((d) => ({ ...d, [k]: v }))
  const [mirrorSyncing, setMirrorSyncing] = useState(false)
  const [mirrorInfo, setMirrorInfo] = useState<string>('')
  const [mirrorErr, setMirrorErr] = useState<string>('')

  // Discord RPC live status, controls & cooldown state
  const [discordStatus, setDiscordStatus] = useState<DiscordRpcStatus>()
  const [discordAction, setDiscordAction] = useState<'disconnect' | 'reconnect' | 'test' | null>(null)
  const [discordCooldown, setDiscordCooldown] = useState(false)
  const [discordFeedback, setDiscordFeedback] = useState<{ ok: boolean; text: string } | null>(null)
  const [confirmReset, setConfirmReset] = useState(false)

  const formatDiscordError = (code?: string, fallback?: string): string => {
    switch (code) {
      case 'client_id_missing':
        return t('Discord Client ID is not configured yet')
      case 'discord_not_running':
        return t('Discord desktop app is not running')
      case 'handshake_timeout':
        return t('Discord IPC handshake timed out')
      case 'handshake_rejected':
        return t('Discord rejected the RPC handshake')
      case 'activity_rejected':
        return t('Discord refused the activity update')
      case 'connection_closed':
        return t('Discord closed the RPC connection')
      default:
        return fallback || t('Discord desktop app is not running')
    }
  }

  const triggerDiscordCooldown = () => {
    setDiscordCooldown(true)
    window.setTimeout(() => setDiscordCooldown(false), 1200)
  }

  useEffect(() => {
    let alive = true
    const refresh = () => {
      void api.getDiscordStatus().then((st) => {
        if (alive) setDiscordStatus(st)
      }).catch(() => undefined)
    }
    refresh()
    const timer = window.setInterval(refresh, 3000)
    return () => {
      alive = false
      window.clearInterval(timer)
    }
  }, [state.settings.showInDiscord, state.settings.discordAutoReconnect])

  const toggleDiscordEnabled = (on: boolean) => {
    set('showInDiscord', on)
    setDiscordFeedback(null)
    void api.updateSettings({ showInDiscord: on }).then(() => api.getDiscordStatus()).then(setDiscordStatus).catch(() => undefined)
  }

  const disconnectDiscord = async () => {
    if (discordAction || discordCooldown) return
    setDiscordAction('disconnect')
    setDiscordFeedback(null)
    try {
      const st = await api.disconnectDiscordRpc()
      setDiscordStatus(st)
      setDiscordFeedback({ ok: true, text: t('Discord RPC disconnected and activity cleared') })
    } catch (e) {
      setDiscordFeedback({ ok: false, text: e instanceof Error ? e.message : String(e) })
    } finally {
      setDiscordAction(null)
      triggerDiscordCooldown()
    }
  }

  const reconnectDiscord = async () => {
    if (discordAction || discordCooldown) return
    setDiscordAction('reconnect')
    setDiscordFeedback(null)
    try {
      const st = await api.reconnectDiscordRpc()
      setDiscordStatus(st)
      if (st.connected) {
        setDiscordFeedback({ ok: true, text: t('Reconnected to Discord as {user}', { user: st.username || 'Discord' }) })
      } else {
        setDiscordFeedback({ ok: false, text: formatDiscordError(st.lastErrorCode, st.lastError) })
      }
    } catch (e) {
      setDiscordFeedback({ ok: false, text: e instanceof Error ? e.message : String(e) })
    } finally {
      setDiscordAction(null)
      triggerDiscordCooldown()
    }
  }

  const testDiscord = async () => {
    if (discordAction || discordCooldown) return
    setDiscordAction('test')
    setDiscordFeedback(null)
    try {
      const res = await api.testDiscordRpc()
      const st = await api.getDiscordStatus().catch(() => undefined)
      if (st) setDiscordStatus(st)
      if (res.ok) {
        setDiscordFeedback({ ok: true, text: t('Connected to Discord as {user}', { user: res.username || 'Discord' }) })
      } else {
        setDiscordFeedback({ ok: false, text: formatDiscordError(res.errorCode, res.error) })
      }
    } catch (e) {
      setDiscordFeedback({ ok: false, text: e instanceof Error ? e.message : String(e) })
    } finally {
      setDiscordAction(null)
      triggerDiscordCooldown()
    }
  }

  return (
    <div className={cn(dirty && 'pb-20')}>
      <PageHeader title={t('Settings')} description={t("Changes reconnect OryvexVPN if it's connected.")} />

      {/* Mobile / narrow horizontal category bar */}
      <div className="mb-4 flex gap-2 overflow-x-auto pb-1 lg:hidden">
        {CATEGORY_META.map((cat) => {
          const Icon = cat.icon
          const active = category === cat.id
          return (
            <button
              key={cat.id}
              type="button"
              onClick={() => setCategory(cat.id)}
              className={cn(
                'flex shrink-0 cursor-pointer items-center gap-2 rounded-xl border px-3 py-2 text-xs font-semibold transition-all',
                active
                  ? cat.activeBg
                  : 'border-white/[0.08] bg-[#0A0A0D] text-muted-foreground hover:border-white/[0.16] hover:text-foreground'
              )}
            >
              <Icon className="size-3.5 shrink-0" />
              <span className="whitespace-nowrap">{t(cat.label)}</span>
            </button>
          )
        })}
      </div>

      {/* Responsive Desktop Split Layout: Sticky Category Sidebar + Active Category Panel */}
      <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-[236px_minmax(0,1fr)]">
        {/* Desktop category sidebar */}
        <aside className="sticky top-4 hidden flex-col gap-1.5 rounded-2xl border border-white/[0.08] bg-[#0A0A0D] p-2.5 lg:flex">
          <div className="px-2.5 pt-1 pb-2 text-[11px] font-semibold tracking-wider text-muted-foreground uppercase">
            {t('Settings')}
          </div>
          {CATEGORY_META.map((cat) => {
            const Icon = cat.icon
            const active = category === cat.id
            return (
              <button
                key={cat.id}
                type="button"
                onClick={() => setCategory(cat.id)}
                className={cn(
                  'group flex w-full cursor-pointer items-center gap-3 rounded-xl border px-2.5 py-2.5 text-start text-[13px] font-medium transition-all',
                  active
                    ? cat.activeBg
                    : 'border-transparent bg-transparent text-muted-foreground hover:bg-white/[0.04] hover:text-foreground'
                )}
              >
                <span
                  className={cn(
                    'grid size-8 shrink-0 place-items-center rounded-lg border transition-colors',
                    active ? cat.accent : 'border-white/[0.07] bg-white/[0.03] text-muted-foreground group-hover:text-foreground'
                  )}
                >
                  <Icon className="size-4" />
                </span>
                <span className="min-w-0 flex-1 truncate">{t(cat.label)}</span>
              </button>
            )
          })}
        </aside>

        {/* Active category sections */}
        <div key={category} className="oryvex-card-enter flex min-w-0 flex-col gap-4">
          {category === 'appearance' && (
            <>
              <SectionCard
                icon={Palette}
                accent="text-blue-400 border-blue-500/30 bg-blue-500/12"
                title={t('Appearance')}
                description={t('Persian reads right to left. Logs and server names stay as they are.')}
              >
                <Row title={t('App language')} description={t('Persian reads right to left. Logs and server names stay as they are.')}>
                  <Select value={draft.language} onValueChange={(v) => { const next = v as Settings['language']; setDraft((prev) => ({ ...prev, language: next })); if (onLanguageChange) onLanguageChange(next); else set('language', next) }}>
                    <SelectTrigger className="w-40">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="en" className="oryvex-lang-en">English</SelectItem>
                      <SelectItem value="fa" className="oryvex-lang-fa">فارسی</SelectItem>
                      <SelectItem value="ru" className="oryvex-lang-ru">Русский</SelectItem>
                      <SelectItem value="zh" className="oryvex-lang-zh">简体中文</SelectItem>
                    </SelectContent>
                  </Select>
                </Row>
                <Row title={t('Connect button')} description={t('Dashboard: a round key with a status light that turns green when connected. Classic: the solid blue button.')}>
                  <Select value={draft.buttonStyle} onValueChange={(v) => set('buttonStyle', v as Settings['buttonStyle'])}>
                    <SelectTrigger className="w-40">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="dashboard">{t('Dashboard')}</SelectItem>
                      <SelectItem value="classic">{t('Classic')}</SelectItem>
                    </SelectContent>
                  </Select>
                </Row>
              </SectionCard>

              <OryvexThemePicker
                value={draft.oryvexTheme}
                onChange={(oryvexTheme) => {
                  setDraft((prev) => ({ ...prev, oryvexTheme }))
                  void run(() => api.updateSettings({ oryvexTheme }), () => t('Theme updated'))
                }}
              />

              <SectionCard
                icon={MonitorCog}
                accent="text-sky-400 border-sky-500/30 bg-sky-500/12"
                title={t('System & Startup')}
                description={t('Control how OryvexVPN launches, reconnects, and behaves in the system tray.')}
              >
                <Row title={t('Start with Windows')} description={t('Automatically launch OryvexVPN when you sign in to Windows.')}>
                  <Switch checked={!!draft.startWithWindows} onCheckedChange={(v) => set('startWithWindows', v)} />
                </Row>
                <Row title={t('Auto-connect on launch')} description={t('Automatically connect to the last selected server when OryvexVPN opens.')}>
                  <Switch checked={!!draft.autoConnect} onCheckedChange={(v) => set('autoConnect', v)} />
                </Row>
                <Row title={t('Auto-reconnect')} description={t('Automatically re-establish the tunnel if the network drops or wakes from sleep.')}>
                  <Switch checked={draft.autoReconnect !== false} onCheckedChange={(v) => set('autoReconnect', v)} />
                </Row>
                <Row title={t('Minimize to tray on close')} description={t('Keep OryvexVPN running in the Windows system tray when closing the window.')}>
                  <Switch checked={draft.closeToTray !== false} onCheckedChange={(v) => set('closeToTray', v)} />
                </Row>
              </SectionCard>
            </>
          )}

          {category === 'network' && (
            <>
              <SectionCard
                icon={Globe}
                accent="text-emerald-400 border-emerald-500/30 bg-emerald-500/12"
                title={t('Routing')}
                description={t('What goes through the VPN besides your app rules.')}
              >
                <Row title={t('Open Iranian sites directly')} description={t(".ir domains and Iran's IP / domain lists skip the VPN, so local sites stay fast and reachable.")}>
                  <Switch checked={draft.bypassIran} onCheckedChange={(v) => set('bypassIran', v)} />
                </Row>
                <Row title={t('Open Russian sites directly')} description={t(".ru, .su and .рф domains and Russia's IP / domain lists skip the VPN.")}>
                  <Switch checked={!!draft.bypassRussia} onCheckedChange={(v) => set('bypassRussia', v)} />
                </Row>
                <Row title={t('Open Chinese sites directly')} description={t(".cn domains and China's IP / domain lists skip the VPN.")}>
                  <Switch checked={!!draft.bypassChina} onCheckedChange={(v) => set('bypassChina', v)} />
                </Row>
              </SectionCard>

              <SectionCard
                icon={Shield}
                accent="text-teal-400 border-teal-500/30 bg-teal-500/12"
                title={t('DNS and compatibility')}
                description={t('For Per-App and Full VPN. The defaults suit a PC with no other VPN or game tool open. If you use one, like EZConnect, choose Real IPs and turn Strict mode off.')}
              >
                <Row title={t('IPv6 tunnel routing')} description={t('Off by default to prevent IPv6 and port 853 reject spam on IPv4-only networks.')}>
                  <Switch checked={!!draft.enableIpv6} onCheckedChange={(v) => set('enableIpv6', v)} />
                </Row>
                <Row title={t('DNS mode')} description={t('FakeIP answers instantly and lets the VPN server look up sites, but breaks tools that pick traffic by IP. Real IPs keep tools like EZConnect working.')}>
                  <Select value={draft.dnsMode} onValueChange={(v) => set('dnsMode', v as Settings['dnsMode'])}>
                    <SelectTrigger className="w-56">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="fakeip">{t('FakeIP (default)')}</SelectItem>
                      <SelectItem value="real">{t('Real IPs (for other tools)')}</SelectItem>
                    </SelectContent>
                  </Select>
                </Row>
                <Row title={t('Strict mode')} description={t("Blocks DNS outside OryvexVPN's adapter to stop leaks and censored answers. Turn it off if another VPN or game tool is open.")}>
                  <Switch checked={draft.strictRoute} onCheckedChange={(v) => set('strictRoute', v)} />
                </Row>
                <Row title={t('Network stack')} description={t('How the adapter hands traffic to OryvexVPN. Which one is fastest depends on the PC, so change it only if the speed test says the adapter is costing speed.')}>
                  <Select value={draft.tunStack} onValueChange={(v) => set('tunStack', v as Settings['tunStack'])}>
                    <SelectTrigger className="w-56">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="mixed">{t('Mixed (default)')}</SelectItem>
                      <SelectItem value="system">{t('System')}</SelectItem>
                      <SelectItem value="gvisor">{t('gVisor')}</SelectItem>
                    </SelectContent>
                  </Select>
                </Row>
                <Row title={t('MTU')} description={t('Empty is automatic (9000), which suits most networks. Find MTU on the Tools page measures your line. Allowed: 1280 to 9000.')}>
                  <Input
                    type="number"
                    min={1280}
                    max={9000}
                    placeholder={t('Automatic')}
                    className="tabular w-28"
                    value={draft.tunMtu || ''}
                    onChange={(e) => set('tunMtu', Number(e.target.value) || 0)}
                  />
                </Row>
                <Row title={t('Local proxy port')} description={t("SOCKS5 and HTTP on 127.0.0.1. Point apps here in Proxy only mode, e.g. Telegram's proxy settings.")}>
                  <Input type="number" min={1024} max={65535} className="tabular w-28" value={draft.mixedPort} onChange={(e) => set('mixedPort', Number(e.target.value))} />
                </Row>
              </SectionCard>

              <SectionCard
                icon={Share2}
                accent="text-cyan-400 border-cyan-500/30 bg-cyan-500/12"
                title={t('Share with other devices')}
                description={t("Phones, TVs and computers on the same modem or cable use this computer's VPN while OryvexVPN is connected.")}
              >
                <Row title={t('Share over LAN')} description={t("Works in every mode. Only devices on your own network get in, and they can't reach this computer's files or your modem through it.")}>
                  <Switch checked={draft.lanShare} onCheckedChange={(v) => set('lanShare', v)} />
                </Row>
                {draft.lanShare && (
                  <>
                    <Row title={t('Password')} description={t("Turn it on if people you don't know use this network. Not every device can enter one: Android's Wi-Fi settings can't.")}>
                      <div className="flex items-center gap-3">
                        {draft.lanPassword && <span dir="ltr" className="font-mono text-xs select-text">{`${LAN_USER} / ${draft.lanPassword}`}</span>}
                        <Switch checked={!!draft.lanPassword} onCheckedChange={(v) => set('lanPassword', v ? newPassword() : '')} />
                      </div>
                    </Row>
                    <div className="space-y-2 py-4 text-xs leading-relaxed last:pb-0">
                      <div className="text-sm font-medium">{t('On the other device')}</div>
                      <p className="text-muted-foreground">{t('Open the settings of its Wi-Fi or network, set the proxy to Manual, and enter:')}</p>
                      {lan?.addresses.length ? (
                        <ul className="space-y-1">
                          {lan.addresses.map((a) => (
                            <li key={a}>
                              {t('Address')} <b dir="ltr" className="font-mono select-text">{a}</b> · {t('Port')} <b dir="ltr" className="font-mono select-text">{lan.port}</b>
                            </li>
                          ))}
                        </ul>
                      ) : (
                        <p>{lan ? t('This computer has no address on a local network right now.') : t('The address shows here once you save and connect.')}</p>
                      )}
                      <p className="text-muted-foreground">{t("Apps that ignore the device's proxy, and devices without a proxy setting (most game consoles' games, some TVs), stay on their normal internet. Telegram has its own SOCKS5 setting for the same address.")}</p>
                    </div>
                  </>
                )}
              </SectionCard>
            </>
          )}

          {category === 'tunnels' && (
            <>
              <SectionCard
                icon={Layers}
                accent="text-emerald-400 border-emerald-500/30 bg-emerald-500/12"
                title={t('OryDrive')}
                description={t('Encrypted TCP/UDP tunnel routed through Google Drive API with uTLS, domain fronting, and edge IP scanning.')}
                headerExtra={
                  <span className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-1 text-[11px] font-semibold text-emerald-300">
                    <WayIcon kind="orydrive" small />
                    {ownWays?.orydrive?.configured ? t('Configured') : t('Needs setting up')}
                  </span>
                }
              >
                <div className="py-3">
                  <OryDriveSetupPanel info={ownWays} onInfo={setOwnWays} run={run} />
                </div>
              </SectionCard>

              <SectionCard
                icon={Layers}
                accent="text-cyan-400 border-cyan-500/30 bg-cyan-500/12"
                title={t('Nimbex')}
                description={t('Serverless Google Apps Script tunnel with TLS fragmentation, custom SNI, and edge IP routing.')}
                headerExtra={
                  <span className="inline-flex items-center gap-1.5 rounded-lg border border-cyan-500/30 bg-cyan-500/10 px-2.5 py-1 text-[11px] font-semibold text-cyan-300">
                    <WayIcon kind="nimbex" small />
                    {ownWays?.nimbex?.configured ? t('Configured') : t('Needs setting up')}
                  </span>
                }
              >
                <div className="py-3">
                  <NimbexSetupPanel info={ownWays} onInfo={setOwnWays} run={run} />
                </div>
              </SectionCard>
            </>
          )}

          {category === 'engine' && (
            <>
              <SectionCard
                icon={Zap}
                accent="text-amber-400 border-amber-500/30 bg-amber-500/12"
                title={t('WARP Scanner & Performance')}
                description={t('Tune high-concurrency worker pools, fast-fail timeouts, and early-stop thresholds for faster scans.')}
              >
                <Row title={t('Scanner parallel workers')} description={t('Number of concurrent probes (4–48). Default 24 gives fast results without saturating your router.')}>
                  <Input
                    type="number"
                    min={4}
                    max={48}
                    className="tabular w-24"
                    value={draft.scannerConcurrency ?? 24}
                    onChange={(e) => set('scannerConcurrency', Math.min(48, Math.max(4, Number(e.target.value) || 24)))}
                  />
                </Row>
                <Row title={t('Fast-fail timeout (ms)')} description={t('How long to wait for each IP before skipping dead or filtered endpoints (350–2500 ms).')}>
                  <Input
                    type="number"
                    min={350}
                    max={2500}
                    step={50}
                    className="tabular w-24"
                    value={draft.scannerTimeoutMs ?? 800}
                    onChange={(e) => set('scannerTimeoutMs', Math.min(2500, Math.max(350, Number(e.target.value) || 800)))}
                  />
                </Row>
                <Row title={t('Early-stop healthy endpoints')} description={t('Stop scanning immediately once this many low-ping endpoints are discovered (2–15).')}>
                  <Input
                    type="number"
                    min={2}
                    max={15}
                    className="tabular w-24"
                    value={draft.scannerEarlyStop ?? 5}
                    onChange={(e) => set('scannerEarlyStop', Math.min(15, Math.max(2, Number(e.target.value) || 5)))}
                  />
                </Row>
                <Row title={t('Early-stop max ping (ms)')} description={t('Only endpoints with ping at or below this threshold count toward early-stop (100–600 ms).')}>
                  <Input
                    type="number"
                    min={100}
                    max={600}
                    step={10}
                    className="tabular w-24"
                    value={draft.scannerMaxPingMs ?? 260}
                    onChange={(e) => set('scannerMaxPingMs', Math.min(600, Math.max(100, Number(e.target.value) || 260)))}
                  />
                </Row>
                <Row title={t('Max IPs per scan')} description={t('Maximum candidate IPs sampled across curated CIDR ranges (16–200).')}>
                  <Input
                    type="number"
                    min={16}
                    max={200}
                    className="tabular w-24"
                    value={draft.scannerMaxIps ?? 60}
                    onChange={(e) => set('scannerMaxIps', Math.min(200, Math.max(16, Number(e.target.value) || 60)))}
                  />
                </Row>
                <Row title={t('Full test parallel ways')} description={t('Maximum free ways tested simultaneously during Full Test (1–8).')}>
                  <Input
                    type="number"
                    min={1}
                    max={8}
                    className="tabular w-24"
                    value={draft.fullTestConcurrency ?? 4}
                    onChange={(e) => set('fullTestConcurrency', Math.min(8, Math.max(1, Number(e.target.value) || 4)))}
                  />
                </Row>
              </SectionCard>

              <SectionCard
                icon={Cpu}
                accent="text-orange-400 border-orange-500/30 bg-orange-500/12"
                title={t('OryvexVPN Direct (5-Lane Engine)')}
                description={`${t('Smart Tor Engine')} & ${t('Endpoint Cache')}`}
              >
                <Row title={t('OryvexVPN Direct (5-Lane Engine)')} description="H2V4, H2V6, H3, XHope (NAT64), WireGuard C6">
                  <div className="flex flex-wrap gap-1.5">
                    {(['auto', 'h2v4', 'h2v6', 'h3', 'xhope', 'wg_c6'] as const).map((lane) => (
                      <Button
                        key={lane}
                        size="sm"
                        variant={(draft.directStrategy || 'auto') === lane ? 'default' : 'outline'}
                        onClick={() => setDraft({ ...draft, directStrategy: lane })}
                      >
                        {lane.toUpperCase()}
                      </Button>
                    ))}
                  </div>
                </Row>
                <Row title={t('Enable IPv6 Lane (H2V6)')} description="MASQUE HTTP/2 over IPv6 (auto-skipped when unavailable)">
                  <Switch
                    checked={draft.directIpv6Enabled ?? true}
                    onCheckedChange={(v) => setDraft({ ...draft, directIpv6Enabled: v })}
                  />
                </Row>
                <Row title={t('Anti-DPI Noise (stun-c0 + TLS Fragment)')} description="WireGuard stun-c0 & TLS ClientHello fragmentation">
                  <Switch
                    checked={draft.directAntiDpiEnabled ?? true}
                    onCheckedChange={(v) => setDraft({ ...draft, directAntiDpiEnabled: v })}
                  />
                </Row>
                <Row title={t('Remember Healthy Endpoints')} description={t('Endpoint Cache')}>
                  <div className="flex items-center gap-2">
                    <Switch
                      checked={draft.endpointCacheEnabled ?? true}
                      onCheckedChange={(v) => setDraft({ ...draft, endpointCacheEnabled: v })}
                    />
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => run(() => api.clearEndpointCache?.() ?? Promise.resolve(), () => t('Clear Endpoint Cache'))}
                    >
                      {t('Clear Endpoint Cache')}
                    </Button>
                  </div>
                </Row>
                <Row title={t('TLS ClientHello Fragmentation (WebTunnel)')} description={t('Smart Tor Engine')}>
                  <Switch
                    checked={draft.torTlsFragmentEnabled ?? true}
                    onCheckedChange={(v) => setDraft({ ...draft, torTlsFragmentEnabled: v })}
                  />
                </Row>
                <Row title={t('Auto-Refresh Curated Bridges')} description={t('Smart Tor Engine')}>
                  <div className="flex items-center gap-2">
                    <Switch
                      checked={draft.torAutoRefreshBridges ?? true}
                      onCheckedChange={(v) => setDraft({ ...draft, torAutoRefreshBridges: v })}
                    />
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => run(() => api.resetTorBridgeScores?.() ?? Promise.resolve(), () => t('Reset Bridge Scores & Cooldown'))}
                    >
                      {t('Reset Bridge Scores & Cooldown')}
                    </Button>
                  </div>
                </Row>
              </SectionCard>

              <AdvancedConnectionCard value={draft.advanced} onChange={(advanced) => set('advanced', advanced)} />
            </>
          )}

          {category === 'servers' && (
            <>
              <SectionCard
                icon={Server}
                accent="text-cyan-400 border-cyan-500/30 bg-cyan-500/12"
                title={t('Servers')}
                description={t('Keeping ping results fresh. Pick “Auto” in the server list on the Dashboard to always use the best one.')}
              >
                <Row title={t('Ping servers automatically')} description={t('Tests every server when OryvexVPN starts, after subscription updates and every 10 minutes. Uses a little traffic on each server.')}>
                  <Switch checked={draft.autoPing} onCheckedChange={(v) => set('autoPing', v)} />
                </Row>
                <Row
                  title={t('Ways for days when the internet is cut off')}
                  description={t('Adds a section to the Free page: emergency mode, a kit to take along, and ways to set up beforehand. Hiding it removes nothing you set up.')}
                >
                  <Switch checked={draft.cutoffWays} onCheckedChange={(v) => set('cutoffWays', v)} />
                </Row>
              </SectionCard>

              <SectionCard
                icon={Layers}
                accent="text-sky-400 border-sky-500/30 bg-sky-500/12"
                title={t('Mirror Sync & Updates')}
                description={t('OryvexVPN syncs Psiphon countries, WARP endpoints, SNI lists, Tor bridges, and public configs from Mirror.')}
              >
                <Row title={t('Auto-sync Mirror on startup')} description={t('Automatically refresh Mirror lists in the background')}>
                  <Switch checked={draft.mirrorAutoSync ?? true} onCheckedChange={(v) => set('mirrorAutoSync', v)} />
                </Row>
                <Row title={t('Custom Mirror Base URL (optional)')} description={t('Leave empty to use the official OryvexVPN GitHub & jsDelivr Mirror.')}>
                  <div className="flex flex-wrap items-center gap-2">
                    <Input
                      className="w-64 font-mono text-xs sm:w-72"
                      placeholder="https://raw.githubusercontent.com/TheMcPing/OryvexVPN/main/Mirror"
                      value={draft.mirrorUrl ?? ''}
                      onChange={(e) => set('mirrorUrl', e.target.value)}
                    />
                    {draft.mirrorUrl && (
                      <Button variant="ghost" size="sm" onClick={() => set('mirrorUrl', '')}>
                        {t('Reset Default')}
                      </Button>
                    )}
                  </div>
                </Row>
                <Row
                  title={t('Sync & Update Mirror Now')}
                  description={mirrorErr ? `${t('Mirror sync failed')}: ${/fetch failed|Could not reach Mirror/i.test(mirrorErr) ? t('Could not reach Mirror (check internet or connect VPN first)') : t(mirrorErr)}` : mirrorInfo || t('Fetches the latest Mirror manifest, Psiphon countries, WARP endpoints, SNI list, and Tor bridges.')}
                >
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={mirrorSyncing}
                    onClick={() => {
                      setMirrorSyncing(true)
                      setMirrorErr('')
                      void api
                        .mirrorSync(draft.mirrorUrl)
                        .then((r) => {
                          if (r?.ok) {
                            const when = r.manifestUpdatedAt ? ` · ${r.manifestUpdatedAt.slice(0, 16).replace('T', ' ')}` : ''
                            setMirrorInfo(`${t('Last synced')}: ${toLocalizedDigits(r.syncedFiles)}/${toLocalizedDigits(r.totalFiles)}${toLocalizedDigits(when)}`)
                          } else {
                            setMirrorErr(r?.error || t('Mirror sync failed'))
                          }
                        })
                        .catch((e: unknown) => setMirrorErr(e instanceof Error ? e.message : String(e)))
                        .finally(() => setMirrorSyncing(false))
                    }}
                  >
                    {mirrorSyncing ? <LoaderCircle className="animate-spin" /> : <RefreshCw />}
                    {mirrorSyncing ? t('Syncing Mirror…') : t('Sync & Update Mirror Now')}
                  </Button>
                </Row>
              </SectionCard>
            </>
          )}

          {category === 'discord' && (
            <SectionCard
              icon={MessageSquare}
              accent="text-indigo-400 border-indigo-500/30 bg-indigo-500/12"
              title={t('Discord')}
              description={t('OryvexVPN talks to the Discord app on this PC only; nothing is sent anywhere else.')}
              headerExtra={
                <>
                  {(() => {
                    const st = discordStatus?.state ?? (draft.showInDiscord ? 'connecting' : 'disabled')
                    const isBusyState = st === 'connecting' || st === 'reconnecting' || discordAction === 'reconnect'
                    const badgeClass =
                      st === 'connected'
                        ? 'border-success/40 bg-success/10 text-success'
                        : isBusyState
                          ? 'border-warning/40 bg-warning/10 text-warning'
                          : st === 'error'
                            ? 'border-destructive/40 bg-destructive/10 text-destructive'
                            : 'border-border bg-muted/60 text-muted-foreground'
                    const dotClass =
                      st === 'connected'
                        ? 'bg-success'
                        : isBusyState
                          ? 'bg-warning animate-pulse'
                          : st === 'error'
                            ? 'bg-destructive'
                            : 'bg-slate-500'
                    const badgeLabel =
                      st === 'connected'
                        ? t('Connected ({user})', { user: discordStatus?.username || 'Discord' })
                        : st === 'reconnecting'
                          ? t('Reconnecting…')
                          : st === 'connecting'
                            ? t('Connecting…')
                            : st === 'disconnected'
                              ? t('Disconnected')
                              : st === 'error'
                                ? t('Error')
                                : t('Disabled')
                    return (
                      <span
                        className={cn(
                          'inline-flex shrink-0 items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-medium transition-colors duration-200',
                          badgeClass
                        )}
                      >
                        {isBusyState ? (
                          <LoaderCircle className="size-3 animate-spin" />
                        ) : (
                          <span className={cn('size-1.5 rounded-full transition-colors duration-200', dotClass)} />
                        )}
                        {badgeLabel}
                      </span>
                    )
                  })()}
                </>
              }
              subHeader={
                <div className="space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <Button
                        variant="outline"
                        size="sm"
                        disabled={
                          !draft.showInDiscord ||
                          discordAction !== null ||
                          discordCooldown ||
                          (!discordStatus?.connected && discordStatus?.state !== 'connecting' && discordStatus?.state !== 'reconnecting')
                        }
                        onClick={() => void disconnectDiscord()}
                      >
                        {discordAction === 'disconnect' ? <LoaderCircle className="size-3.5 animate-spin" /> : <PowerOff className="size-3.5" />}
                        {discordAction === 'disconnect' ? t('Disconnecting…') : t('Disconnect RPC')}
                      </Button>
                      <Button
                        variant="outline"
                        size="sm"
                        disabled={!draft.showInDiscord || discordAction !== null || discordCooldown}
                        onClick={() => void reconnectDiscord()}
                      >
                        <RefreshCw className={cn('size-3.5', discordAction === 'reconnect' && 'animate-spin')} />
                        {discordAction === 'reconnect' ? t('Reconnecting…') : t('Reconnect / Restart')}
                      </Button>
                      <Button
                        variant="outline"
                        size="sm"
                        disabled={discordAction !== null || discordCooldown}
                        onClick={() => void testDiscord()}
                      >
                        {discordAction === 'test' && <LoaderCircle className="size-3.5 animate-spin" />}
                        {t('Test RPC')}
                      </Button>
                    </div>
                    {discordStatus?.lastSyncedAt && (
                      <span className="tabular text-[11px] text-muted-foreground" dir="ltr">
                        {t('Last synced: {time}', {
                          time: toLocalizedDigits(
                            new Date(discordStatus.lastSyncedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })
                          )
                        })}
                      </span>
                    )}
                  </div>
                  {discordStatus?.state === 'error' && !discordFeedback && (
                    <div className="flex items-center gap-1.5 text-xs text-destructive">
                      <XCircle className="size-3.5 shrink-0" />
                      <span>{formatDiscordError(discordStatus.lastErrorCode, discordStatus.lastError)}</span>
                    </div>
                  )}
                  {discordFeedback && (
                    <div className={cn('flex items-center gap-1.5 text-xs transition-opacity duration-200', discordFeedback.ok ? 'text-success' : 'text-destructive')}>
                      {discordFeedback.ok ? <CheckCircle2 className="size-3.5 shrink-0" /> : <XCircle className="size-3.5 shrink-0" />}
                      <span>{discordFeedback.text}</span>
                    </div>
                  )}
                </div>
              }
            >
              <Row
                title={t('Show in Discord')}
                description={t("While connected, your Discord profile shows OryvexVPN's live status. Your IP address is never shown.")}
              >
                <Switch checked={draft.showInDiscord} onCheckedChange={toggleDiscordEnabled} />
              </Row>
              <div className="oryvex-collapse border-t-0" data-open={draft.showInDiscord ? 'true' : 'false'}>
                <div className="oryvex-collapse-inner divide-y divide-white/[0.06]">
                  <Row title={t('Show server name')} description={t('Display the active server or tunnel name on your Discord profile.')}>
                    <Switch checked={draft.discordShowServer !== false} onCheckedChange={(v) => set('discordShowServer', v)} />
                  </Row>
                  <Row title={t('Show country / exit region')} description={t('Display the exit country name and flag icon.')}>
                    <Switch checked={draft.discordShowCountry !== false} onCheckedChange={(v) => set('discordShowCountry', v)} />
                  </Row>
                  <Row title={t('Show protocol & mode')} description={t('Display whether you are in Per-App, Full VPN, or System Proxy mode.')}>
                    <Switch checked={draft.discordShowProtocol !== false} onCheckedChange={(v) => set('discordShowProtocol', v)} />
                  </Row>
                  <Row title={t('Show elapsed timer')} description={t('Display how long the current VPN session has been connected.')}>
                    <Switch checked={draft.discordShowTimer !== false} onCheckedChange={(v) => set('discordShowTimer', v)} />
                  </Row>
                  <Row title={t('Show idle status when disconnected')} description={t('Display an idle "Ready" status on Discord even when disconnected.')}>
                    <Switch checked={!!draft.discordShowIdle} onCheckedChange={(v) => set('discordShowIdle', v)} />
                  </Row>
                  <Row
                    title={t('Auto-reconnect Discord RPC')}
                    description={t('Automatically reconnect with smart backoff when Discord opens or restarts.')}
                  >
                    <Switch checked={draft.discordAutoReconnect !== false} onCheckedChange={(v) => set('discordAutoReconnect', v)} />
                  </Row>
                </div>
              </div>
            </SectionCard>
          )}

          {category === 'diagnostics' && (
            <SectionCard
              icon={Activity}
              accent="text-teal-400 border-teal-500/30 bg-teal-500/12"
              title={t('Diagnostics')}
              description={t('For latency tests, health checks and logs.')}
            >
              <Row title={t('Real Connectivity')} description={t('Verify real internet access through the tunnel before marking connected (up to 5 retries).')}>
                <Switch checked={draft.realConnectivity !== false} onCheckedChange={(v) => set('realConnectivity', v)} />
              </Row>
              <Row title={t('Test URL')} description={t('Fetched through each server for latency and health. Should return quickly and be reachable through the VPN.')}>
                <Input className="w-64 font-mono text-xs sm:w-80" value={draft.testUrl} onChange={(e) => set('testUrl', e.target.value)} />
              </Row>
              <Row
                title={t('Health check timeout (seconds)')}
                description={t('How long to wait for a health check before marking the server unresponsive. Set to 0 for no limit (unlimited).')}
              >
                <Input
                  type="number"
                  min={0}
                  placeholder={t('No limit (0)')}
                  className="tabular w-28"
                  value={draft.healthTimeoutSec ?? 0}
                  onChange={(e) => {
                    const raw = e.target.value
                    if (raw === '') {
                      set('healthTimeoutSec', 0)
                      return
                    }
                    const n = Math.max(0, Math.floor(Number(raw) || 0))
                    set('healthTimeoutSec', n)
                  }}
                />
              </Row>
              <Row title={t('Core log level')} description={t('Warn keeps logs clean and fast. Use Debug only while diagnosing a specific issue.')}>
                <Select value={draft.logLevel} onValueChange={(v) => set('logLevel', v as Settings['logLevel'])}>
                  <SelectTrigger className="w-32">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {([
                      ['warn', t('Warn')],
                      ['error', t('Error')],
                      ['info', t('Info')],
                      ['debug', t('Debug')]
                    ] as const).map(([l, label]) => (
                      <SelectItem key={l} value={l}>
                        {label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </Row>
            </SectionCard>
          )}

          {category === 'about' && (
            <SectionCard
              icon={Sliders}
              accent="text-sky-400 border-sky-500/30 bg-sky-500/12"
              title={t('About and updates')}
              description={t('OryvexVPN looks for a new version on GitHub when it starts and a few times a day.')}
            >
              <Row title={`OryvexVPN ${update.current}`} description={updateText(update)}>
                {update.state === 'available' || (update.state === 'error' && update.update) ? (
                  <Button size="sm" onClick={() => run(() => api.installUpdate())}>
                    {t('Install')} {update.update!.version}
                  </Button>
                ) : (
                  <Button variant="outline" size="sm" disabled={['checking', 'downloading', 'installing'].includes(update.state)} onClick={() => run(() => api.checkUpdate())}>
                    {update.state === 'checking' && <LoaderCircle className="animate-spin" />}
                    {t('Check for updates')}
                  </Button>
                )}
              </Row>
              {update.update?.notes && (
                <div className="space-y-2 py-4">
                  <div className="text-sm font-medium text-foreground">{t('Release Notes')} ({update.update.version})</div>
                  <div className="max-h-72 overflow-y-auto rounded-xl border border-border bg-background/70 p-4">
                    <MarkdownNotes content={update.update.notes} />
                  </div>
                </div>
              )}
              <Row title={t('Telegram channel')} description={t('News, new versions, and new ways through the filtering reach the channel first.')}>
                <Button variant="outline" size="sm" onClick={openTelegram}>
                  <Send />
                  {t('Join the channel')}
                </Button>
              </Row>
              <Row title={t('Made by')} description={t('OryvexVPN by Muvixo: github.com/TheMcPing/OryvexVPN. All rights reserved.')}>
                {null}
              </Row>
              <Row title={t('Reset to defaults')} description={t('Restore all network, scanner, appearance, and Discord RPC settings to recommended defaults. Your servers and subscriptions stay.')}>
                {confirmReset ? (
                  <div className="flex items-center gap-2">
                    <Button variant="ghost" size="sm" onClick={() => setConfirmReset(false)}>
                      {t('Cancel')}
                    </Button>
                    <Button
                      variant="destructive"
                      size="sm"
                      onClick={() => {
                        setConfirmReset(false)
                        void run(() => api.resetSettings(), () => t('Settings restored to defaults'))
                      }}
                    >
                      {t('Confirm Reset')}
                    </Button>
                  </div>
                ) : (
                  <Button variant="outline" size="sm" className="border-destructive/40 text-destructive hover:bg-destructive/10" onClick={() => setConfirmReset(true)}>
                    <RotateCcw className="size-3.5" />
                    {t('Reset to defaults')}
                  </Button>
                )}
              </Row>
            </SectionCard>
          )}
        </div>
      </div>

      {barMounted && typeof document !== 'undefined' && createPortal(
        <div className="pointer-events-none fixed inset-x-0 bottom-5 z-50 flex justify-center px-4">
          <div
            className={`pointer-events-auto flex items-center gap-3.5 rounded-full border border-border/90 bg-[#0A0A0D]/95 px-5 py-2.5 shadow-2xl backdrop-blur-md ${barClosing ? 'oryvex-savebar-exit' : 'oryvex-savebar-enter'}`}
          >
            <span className="text-sm font-medium text-foreground">{t('You have unsaved changes')}</span>
            <Button variant="ghost" size="sm" onClick={() => setDraft(state.settings)}>
              {t('Discard')}
            </Button>
            <Button size="sm" onClick={() => run(() => api.updateSettings(draft), () => t('Settings saved'))}>
              {t('Save changes')}
            </Button>
          </div>
        </div>,
        document.body
      )}
    </div>
  )
}

function SectionCard({
  icon: Icon,
  accent,
  title,
  description,
  headerExtra,
  subHeader,
  children
}: {
  icon: LucideIcon
  accent: string
  title: string
  description?: string
  headerExtra?: ReactNode
  subHeader?: ReactNode
  children: ReactNode
}) {
  return (
    <section className="overflow-hidden rounded-2xl border border-white/[0.08] bg-[#0A0A0D]">
      <div className="border-b border-white/[0.06] bg-white/[0.015] px-5 py-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex min-w-0 flex-1 items-start gap-3">
            <span className={cn('mt-0.5 grid size-9 shrink-0 place-items-center rounded-xl border', accent)}>
              <Icon className="size-4.5" />
            </span>
            <div className="min-w-0 flex-1">
              <h2 className="text-[15px] font-semibold tracking-tight text-foreground">{title}</h2>
              {description && <p className="mt-0.5 text-xs leading-relaxed text-muted-foreground">{description}</p>}
            </div>
          </div>
          {headerExtra}
        </div>
        {subHeader && <div className="mt-3.5 border-t border-white/[0.06] pt-3">{subHeader}</div>}
      </div>
      <div className="divide-y divide-white/[0.06] px-5 py-2">{children}</div>
    </section>
  )
}

function newPassword(): string {
  const from = 'abcdefghjkmnpqrstuvwxyz23456789'
  return Array.from(crypto.getRandomValues(new Uint32Array(10)), (n) => from[n % from.length]).join('')
}

function updateText(u: UpdateStatus): string {
  switch (u.state) {
    case 'checking':
      return t('Checking for updates…')
    case 'latest':
      return t('You have the latest version (checked {when}).', { when: u.checkedAt ? ago(u.checkedAt) : t('just now') })
    case 'available':
      return t('OryvexVPN {version} is available. Installing closes OryvexVPN for a moment and opens it again; your servers and settings stay.', { version: u.update!.version })
    case 'downloading':
      return t('Downloading OryvexVPN {version}… {pct}%', { version: u.update!.version, pct: Math.round((u.progress ?? 0) * 100) })
    case 'installing':
      return t('Installing; OryvexVPN will reopen by itself.')
    case 'error':
      return u.error || t('Could not check for updates.')
    default:
      return t('Not checked yet.')
  }
}

function Row({ title, description, children }: { title: string; description: string; children: ReactNode }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-4 py-3.5 first:pt-2.5 last:pb-2.5">
      <div className="min-w-0 flex-1">
        <div className="text-[13.5px] font-medium text-foreground">{title}</div>
        <p className="mt-0.5 max-w-lg text-xs leading-relaxed text-muted-foreground">{description}</p>
      </div>
      <div className="shrink-0">{children}</div>
    </div>
  )
}
