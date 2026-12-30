import { OryvexThemePicker } from '../components/OryvexThemePicker'
import { AdvancedConnectionCard } from '../components/AdvancedConnectionCard'
import { useEffect, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { LoaderCircle, RefreshCw, Send } from 'lucide-react'
import { openTelegram } from '@/components/TelegramInvite'
import type { Settings, UpdateStatus } from '../../../shared/types'
import { LAN_USER } from '../../../shared/lan'
import { ago } from '../format'
import { api, type PageProps } from '../App'
import { cn } from '@/lib/utils'
import { t, toLocalizedDigits } from '@/i18n'
import { PageHeader } from '@/components/common'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Switch } from '@/components/ui/switch'

export function SettingsPage({ state, status, update, run }: PageProps) {
  const [draft, setDraft] = useState<Settings>(state.settings)
  useEffect(() => setDraft(state.settings), [state.settings])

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

  return (
    <div className={cn(dirty && 'pb-20')}>
      <PageHeader title={t('Settings')} description={t('Changes reconnect OryvexVPN if it\'s connected.')} />

      <div className="flex flex-col gap-4">
        <Card>
          <CardHeader>
            <CardTitle>{t('Appearance')}</CardTitle>
          </CardHeader>
          <CardContent className="divide-y">
            <Row title={t('App language')} description={t('Persian reads right to left. Logs and server names stay as they are.')}>
              <Select value={draft.language} onValueChange={(v) => set('language', v as Settings['language'])}>
                <SelectTrigger className="w-40">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="en">English</SelectItem>
                  <SelectItem value="fa">فارسی</SelectItem>
                  <SelectItem value="ru">Русский</SelectItem>
                  <SelectItem value="zh">简体中文</SelectItem>
                </SelectContent>
              </Select>
            </Row>
            <Row title={t('Connect button')} description={t('Dashboard: a round key with a status light that turns green when connected. Classic: the glowing blue button.')}>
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
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>{t('Routing')}</CardTitle>
            <CardDescription>{t('What goes through the VPN besides your app rules.')}</CardDescription>
          </CardHeader>
          <CardContent className="divide-y">
            <Row title={t('Open Iranian sites directly')} description={t('.ir domains and Iran\'s IP / domain lists skip the VPN, so local sites stay fast and reachable.')}>
              <Switch checked={draft.bypassIran} onCheckedChange={(v) => set('bypassIran', v)} />
            </Row>
            <Row title={t('Open Russian sites directly')} description={t('.ru, .su and .рф domains and Russia\'s IP / domain lists skip the VPN.')}>
              <Switch checked={!!draft.bypassRussia} onCheckedChange={(v) => set('bypassRussia', v)} />
            </Row>
            <Row title={t('Open Chinese sites directly')} description={t('.cn domains and China\'s IP / domain lists skip the VPN.')}>
              <Switch checked={!!draft.bypassChina} onCheckedChange={(v) => set('bypassChina', v)} />
            </Row>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>{t('Discord')}</CardTitle>
            <CardDescription>{t('OryvexVPN talks to the Discord app on this PC only; nothing is sent anywhere else.')}</CardDescription>
          </CardHeader>
          <CardContent className="divide-y">
            <Row
              title={t('Show in Discord')}
              description={t('While connected, your Discord profile shows the server you\'re on, the mode, where traffic exits (with its flag) and for how long. Your IP address isn\'t shown. Friends will see that you use a VPN.')}
            >
              <Switch checked={draft.showInDiscord} onCheckedChange={(v) => set('showInDiscord', v)} />
            </Row>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>{t('Servers')}</CardTitle>
            <CardDescription>{t('Keeping ping results fresh. Pick “Auto” in the server list on the Dashboard to always use the best one.')}</CardDescription>
          </CardHeader>
          <CardContent className="divide-y">
            <Row title={t('Ping servers automatically')} description={t('Tests every server when OryvexVPN starts, after subscription updates and every 10 minutes. Uses a little traffic on each server.')}>
              <Switch checked={draft.autoPing} onCheckedChange={(v) => set('autoPing', v)} />
            </Row>
            <Row
              title={t('Ways for days when the internet is cut off')}
              description={t('Adds a section to the Free page: emergency mode, a kit to take along, and ways to set up beforehand. Hiding it removes nothing you set up.')}
            >
              <Switch checked={draft.cutoffWays} onCheckedChange={(v) => set('cutoffWays', v)} />
            </Row>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>{t('DNS and compatibility')}</CardTitle>
            <CardDescription>{t('For Per-App and Full VPN. The defaults suit a PC with no other VPN or game tool open. If you use one, like EZConnect, choose Real IPs and turn Strict mode off.')}</CardDescription>
          </CardHeader>
          <CardContent className="divide-y">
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
            <Row title={t('Strict mode')} description={t('Blocks DNS outside OryvexVPN\'s adapter to stop leaks and censored answers. Turn it off if another VPN or game tool is open.')}>
              <Switch checked={draft.strictRoute} onCheckedChange={(v) => set('strictRoute', v)} />
            </Row>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>{t('VPN adapter')}</CardTitle>
            <CardDescription>{t('For Per-App and Full VPN. Use the speed test on the Tools page to compare.')}</CardDescription>
          </CardHeader>
          <CardContent className="divide-y">
            <Row title={t('Network stack')} description={t('How the adapter hands traffic to OryvexVPN. Which one is fastest depends on the PC, so change it only if the speed test says the adapter is costing speed.')}>
              <Select value={draft.tunStack} onValueChange={(v) => set('tunStack', v as Settings['tunStack'])}>
                <SelectTrigger className="w-56">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="mixed">{t('Mixed (default)')}</SelectItem>
                  <SelectItem value="system">System</SelectItem>
                  <SelectItem value="gvisor">gVisor</SelectItem>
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
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>{t('Local proxy')}</CardTitle>
            <CardDescription>{t('SOCKS5 and HTTP on 127.0.0.1, available in every mode.')}</CardDescription>
          </CardHeader>
          <CardContent className="divide-y">
            <Row title={t('Port')} description={t('Point apps here in Proxy only mode, e.g. Telegram\'s proxy settings.')}>
              <Input type="number" min={1024} max={65535} className="tabular w-28" value={draft.mixedPort} onChange={(e) => set('mixedPort', Number(e.target.value))} />
            </Row>
          </CardContent>
        </Card>

        <OryvexThemePicker
          value={draft.oryvexTheme}
          onChange={(oryvexTheme) => {
            setDraft((prev) => ({ ...prev, oryvexTheme }))
            void run(() => api.updateSettings({ oryvexTheme }), () => t('Theme updated'))
          }}
        />
        <AdvancedConnectionCard
          value={draft.advanced}
          onChange={(advanced) => set('advanced', advanced)}
        />

        <Card>
          <CardHeader>
            <CardTitle>{t('Share with other devices')}</CardTitle>
            <CardDescription>{t('Phones, TVs and computers on the same modem or cable use this computer\'s VPN while OryvexVPN is connected.')}</CardDescription>
          </CardHeader>
          <CardContent className="divide-y">
            <Row title={t('Share over LAN')} description={t('Works in every mode. Only devices on your own network get in, and they can\'t reach this computer\'s files or your modem through it.')}>
              <Switch checked={draft.lanShare} onCheckedChange={(v) => set('lanShare', v)} />
            </Row>
            {draft.lanShare && (
              <>
                <Row title={t('Password')} description={t('Turn it on if people you don\'t know use this network. Not every device can enter one: Android\'s Wi-Fi settings can\'t.')}>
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
                  <p className="text-muted-foreground">{t('Apps that ignore the device\'s proxy, and devices without a proxy setting (most game consoles\' games, some TVs), stay on their normal internet. Telegram has its own SOCKS5 setting for the same address.')}</p>
                </div>
              </>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>{t('Diagnostics')}</CardTitle>
            <CardDescription>{t('For latency tests, health checks and logs.')}</CardDescription>
          </CardHeader>
          <CardContent className="divide-y">
            <Row title={t('Real Connectivity')} description={t('Verify real internet access through the tunnel before marking connected (up to 5 retries).')}>
              <Switch checked={draft.realConnectivity !== false} onCheckedChange={(v) => set('realConnectivity', v)} />
            </Row>
            <Row title={t('Test URL')} description={t('Fetched through each server for latency and health. Should return quickly and be reachable through the VPN.')}>
              <Input className="w-80 font-mono text-xs" value={draft.testUrl} onChange={(e) => set('testUrl', e.target.value)} />
            </Row>
            <Row title={t('Core log level')} description={t("Info leaves out the line for each connection apps open; Debug shows them and more. Use Debug only while chasing a problem.")}>
              <Select value={draft.logLevel} onValueChange={(v) => set('logLevel', v as Settings['logLevel'])}>
                <SelectTrigger className="w-32">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {(['debug', 'info', 'warn', 'error'] as const).map((l) => (
                    <SelectItem key={l} value={l}>
                      {l}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Row>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>{t('Mirror Sync & Updates')}</CardTitle>
            <CardDescription>{t('OryvexVPN syncs Psiphon countries, WARP endpoints, SNI lists, Tor bridges, and public configs from Mirror.')}</CardDescription>
          </CardHeader>
          <CardContent className="divide-y">
            <Row title={t('Auto-sync Mirror on startup')} description={t('Automatically refresh Mirror lists in the background')}>
              <Switch checked={draft.mirrorAutoSync ?? true} onCheckedChange={(v) => set('mirrorAutoSync', v)} />
            </Row>
            <Row title={t('Custom Mirror Base URL (optional)')} description={t('Leave empty to use the official OryvexVPN GitHub & jsDelivr Mirror.')}>
              <div className="flex items-center gap-2">
                <Input
                  className="w-72 font-mono text-xs"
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
              description={mirrorErr ? `${t('Mirror sync failed')}: ${mirrorErr}` : mirrorInfo || t('Fetches the latest Mirror manifest, Psiphon countries, WARP endpoints, SNI list, and Tor bridges.')}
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
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>{t('About and updates')}</CardTitle>
            <CardDescription>{t('OryvexVPN looks for a new version on GitHub when it starts and a few times a day.')}</CardDescription>
          </CardHeader>
          <CardContent className="divide-y">
            <Row title={`OryvexVPN ${update.current}`} description={updateText(update)}>
              {update.state === 'available' || (update.state === 'error' && update.update) ? (
                <Button size="sm" onClick={() => run(() => api.installUpdate())}>
                  {t('Install')}{" "}{update.update!.version}
                </Button>
              ) : (
                <Button variant="outline" size="sm" disabled={['checking', 'downloading', 'installing'].includes(update.state)} onClick={() => run(() => api.checkUpdate())}>
                  {update.state === 'checking' && <LoaderCircle className="animate-spin" />}
                  {t('Check for updates')}
                </Button>
              )}
            </Row>
            <Row title={t('Telegram channel')} description={t('News, new versions, and new ways through the filtering reach the channel first.')}>
              <Button variant="outline" size="sm" onClick={openTelegram}>
                <Send />
                {t('Join the channel')}
              </Button>
            </Row>
            <Row title={t('Made by')} description={t('OryvexVPN by Muvixo: github.com/TheMcPing/OryvexVPN. All rights reserved.')}>
              {null}
            </Row>
          </CardContent>
        </Card>
      </div>

      {barMounted && typeof document !== 'undefined' && createPortal(
        <div className="pointer-events-none fixed inset-x-0 bottom-5 z-50 flex justify-center px-4">
          <div
            className={`pointer-events-auto flex items-center gap-3.5 rounded-full border border-border/90 bg-[#111827]/95 px-5 py-2.5 backdrop-blur-md shadow-[0_16px_40px_rgba(0,0,0,0.62)] ${barClosing ? 'oryvex-savebar-exit' : 'oryvex-savebar-enter'}`}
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

/** Easy to type on a phone: no letters or digits that look alike. */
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
    <div className="flex items-center justify-between gap-6 py-4 first:pt-0 last:pb-0">
      <div className="min-w-0">
        <div className="text-sm font-medium">{title}</div>
        <p className="text-muted-foreground mt-0.5 max-w-lg text-xs leading-relaxed">{description}</p>
      </div>
      <div className="shrink-0">{children}</div>
    </div>
  )
}
