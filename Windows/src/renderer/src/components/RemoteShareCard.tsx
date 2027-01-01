import { useEffect, useMemo, useState } from 'react'
import { Check, Copy, Eye, EyeOff, Laptop, Loader2, QrCode, RefreshCw, ShieldCheck, Smartphone, Tv, Wifi } from 'lucide-react'
import { toast } from 'sonner'
import type { CoreStatus, RemoteShareConfig, RemoteShareStatus } from '../../../shared/types'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Switch } from '@/components/ui/switch'
import { Badge } from '@/components/ui/badge'
import { cn } from '@/lib/utils'
import { api } from '../App'
import { t, toLocalizedDigits } from '../i18n'
import { QrCodeSvg } from './QrCodeSvg'

interface RemoteShareCardProps {
  status: CoreStatus
  mixedPort: number
}

export function RemoteShareCard({ status, mixedPort }: RemoteShareCardProps) {
  const [share, setShare] = useState<RemoteShareStatus>()
  const [cfg, setCfg] = useState<RemoteShareConfig>({
    mode: 'lan',
    port: mixedPort || 2081,
    requireAuth: false,
    username: 'oryvex',
    password: '',
    relayHost: ''
  })
  const [selectedIp, setSelectedIp] = useState<string>('')
  const [qrProto, setQrProto] = useState<'socks5' | 'http'>('socks5')
  const [showPass, setShowPass] = useState(false)
  const [copied, setCopied] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const refreshStatus = async () => {
    const s = await api.getRemoteShare()
    setShare(s)
    setCfg({ ...s.config, mode: 'lan' })
    if (s.lanAddresses.length > 0) {
      setSelectedIp((prev) => (prev && s.lanAddresses.includes(prev) ? prev : s.lanAddresses[0]))
    }
  }

  useEffect(() => {
    void refreshStatus()
    return api.onRemoteShare((s) => {
      setShare(s)
      setCfg({ ...s.config, mode: 'lan' })
      if (s.lanAddresses.length > 0) {
        setSelectedIp((prev) => (prev && s.lanAddresses.includes(prev) ? prev : s.lanAddresses[0]))
      }
    })
  }, [])

  const lanIps = share?.lanAddresses ?? []
  const activeHost = selectedIp || lanIps[0] || ''
  const activePort = mixedPort || cfg.port || 2081

  const computedLinks = useMemo(() => {
    if (!activeHost) return null
    const auth =
      cfg.requireAuth && cfg.password
        ? `${encodeURIComponent(cfg.username || 'oryvex')}:${encodeURIComponent(cfg.password)}@`
        : ''
    return {
      endpoint: `${activeHost}:${activePort}`,
      socksLink: `socks5://${auth}${activeHost}:${activePort}`,
      httpLink: `http://${auth}${activeHost}:${activePort}`
    }
  }, [activeHost, activePort, cfg.requireAuth, cfg.username, cfg.password])

  const copyText = async (key: string, value: string) => {
    try {
      await navigator.clipboard.writeText(value)
      setCopied(key)
      toast.success(t('Copied to clipboard'))
      setTimeout(() => setCopied((c) => (c === key ? null : c)), 1800)
    } catch {
      toast.error(t('Could not copy'))
    }
  }

  const running = share?.state === 'running'
  const starting = share?.state === 'starting' || busy
  const connected = status.state === 'running'

  const toggleShare = async () => {
    setBusy(true)
    try {
      if (running) {
        const next = await api.stopRemoteShare()
        setShare(next)
        toast.success(t('LAN / Hotspot sharing stopped'))
      } else {
        const next = await api.startRemoteShare({ ...cfg, mode: 'lan', port: activePort, relayHost: activeHost })
        setShare(next)
        toast.success(t('LAN / Hotspot sharing is active'))
      }
    } catch (e) {
      toast.error(e instanceof Error ? e.message : String(e))
    } finally {
      setBusy(false)
    }
  }

  const regenerate = async () => {
    const next = await api.regenerateRemoteShareAuth()
    setShare(next)
    setCfg({ ...next.config, mode: 'lan' })
    toast.success(t('New password generated'))
  }

  const activeQrValue = qrProto === 'socks5' ? computedLinks?.socksLink || share?.socksLink || '' : computedLinks?.httpLink || share?.httpLink || ''

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader className="flex flex-row items-start justify-between gap-4">
          <div>
            <CardTitle className="flex items-center gap-2">
              <Wifi className="text-brand size-4" />
              {t('LAN / Hotspot')}
            </CardTitle>
            <CardDescription>
              {t('Share with devices on the same Wi-Fi or modem')}
            </CardDescription>
          </div>
          <Badge
            variant="outline"
            className={cn(
              'shrink-0',
              running
                ? 'border-success/40 bg-success/12 text-success'
                : share?.state === 'error'
                  ? 'border-destructive/40 bg-destructive/12 text-destructive'
                  : 'text-muted-foreground'
            )}
          >
            {running ? t('Active') : starting ? t('Starting…') : t('Off')}
          </Badge>
        </CardHeader>

        <CardContent className="space-y-4">
          {/* Local Network Adapters / IPs */}
          <div className="rounded-xl border border-border bg-background/50 p-3 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-medium text-foreground">
                <Wifi className="size-3.5 text-brand" />
                <span>{t('Local Network Address')}</span>
              </div>
              <Button type="button" size="sm" variant="ghost" className="h-7 px-2 text-xs" onClick={() => void refreshStatus()}>
                <RefreshCw className="me-1 size-3" />
                {t('Refresh')}
              </Button>
            </div>

            {lanIps.length > 0 ? (
              <div className="flex flex-wrap gap-2">
                {lanIps.map((ip) => {
                  const active = ip === activeHost
                  return (
                    <button
                      key={ip}
                      type="button"
                      onClick={() => setSelectedIp(ip)}
                      className={cn(
                        'cursor-pointer rounded-lg border px-3 py-1.5 font-mono text-xs transition-colors',
                        active
                          ? 'border-primary/70 bg-primary/15 text-foreground font-semibold'
                          : 'border-border bg-card text-muted-foreground hover:text-foreground'
                      )}
                      dir="ltr"
                    >
                      {toLocalizedDigits(`${ip}:${activePort}`)}
                    </button>
                  )
                })}
              </div>
            ) : (
              <div className="text-muted-foreground text-xs">
                {t('Connect to Wi-Fi or enable Windows Mobile Hotspot to detect your local IP address.')}
              </div>
            )}
          </div>

          {/* Optional Auth row */}
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border p-3">
            <div className="flex items-center gap-2.5">
              <ShieldCheck className="text-brand size-4 shrink-0" />
              <div>
                <div className="text-xs font-medium">{t('Require Username & Password')}</div>
                <div className="text-muted-foreground text-[11px]">{t('Optional protection on shared Wi-Fi networks')}</div>
              </div>
            </div>
            <Switch
              disabled={running || starting}
              checked={cfg.requireAuth}
              onCheckedChange={(v) => setCfg((c) => ({ ...c, requireAuth: v }))}
            />
          </div>

          {cfg.requireAuth && (
            <div className="flex flex-wrap items-center gap-2 rounded-xl border border-border bg-background/60 px-3 py-2 text-xs">
              <span className="text-muted-foreground">{t('Credentials')}:</span>
              <code dir="ltr" className="font-mono text-foreground select-all">
                {cfg.username || 'oryvex'} / {showPass ? cfg.password : '••••••••••••'}
              </code>
              <div className="ms-auto flex items-center gap-1">
                <Button type="button" size="sm" variant="ghost" className="h-7 px-2" onClick={() => setShowPass((v) => !v)}>
                  {showPass ? <EyeOff className="size-3.5" /> : <Eye className="size-3.5" />}
                </Button>
                <Button type="button" size="sm" variant="ghost" className="h-7 px-2" disabled={running || starting} onClick={() => void regenerate()}>
                  <RefreshCw className="size-3.5" />
                </Button>
              </div>
            </div>
          )}

          {/* Error banner */}
          {share?.error && (
            <div className="border-destructive/40 bg-destructive/10 text-destructive rounded-xl border px-3 py-2 text-xs leading-relaxed">
              {share.error}
            </div>
          )}

          {/* Active LAN / Hotspot Endpoint + Scannable QR Code */}
          {running && computedLinks && (
            <div className="grid gap-4 rounded-xl border border-primary/35 bg-primary/8 p-4 sm:grid-cols-[auto_1fr] items-center">
              <div className="flex flex-col items-center gap-2.5">
                <div className="rounded-xl bg-white p-2.5 shadow-sm">
                  <QrCodeSvg value={activeQrValue} size={168} />
                </div>
                <div className="inline-flex rounded-lg border border-border bg-card p-0.5 text-[11px]">
                  <button
                    type="button"
                    onClick={() => setQrProto('socks5')}
                    className={cn(
                      'cursor-pointer rounded-md px-2.5 py-1 font-medium transition-colors',
                      qrProto === 'socks5' ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:text-foreground'
                    )}
                  >
                    {t('SOCKS5 QR')}
                  </button>
                  <button
                    type="button"
                    onClick={() => setQrProto('http')}
                    className={cn(
                      'cursor-pointer rounded-md px-2.5 py-1 font-medium transition-colors',
                      qrProto === 'http' ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:text-foreground'
                    )}
                  >
                    {t('HTTP QR')}
                  </button>
                </div>
              </div>

              <div className="space-y-3 min-w-0">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-success">
                    <QrCode className="size-3.5" />
                    <span>{t('LAN / Hotspot Ready')}</span>
                  </div>
                  <code dir="ltr" className="text-brand font-mono text-xs font-semibold">
                    {toLocalizedDigits(computedLinks.endpoint)}
                  </code>
                </div>

                <div className="grid gap-2 sm:grid-cols-3">
                  <Button type="button" size="sm" variant="secondary" className="justify-between text-xs" onClick={() => void copyText('host', computedLinks.endpoint)}>
                    <span>{t('IP : Port')}</span>
                    {copied === 'host' ? <Check className="size-3.5 text-success" /> : <Copy className="size-3.5" />}
                  </Button>
                  <Button type="button" size="sm" variant="secondary" className="justify-between text-xs" onClick={() => void copyText('socks', computedLinks.socksLink)}>
                    <span>{t('SOCKS5')}</span>
                    {copied === 'socks' ? <Check className="size-3.5 text-success" /> : <Copy className="size-3.5" />}
                  </Button>
                  <Button type="button" size="sm" variant="secondary" className="justify-between text-xs" onClick={() => void copyText('http', computedLinks.httpLink)}>
                    <span>{t('HTTP Proxy')}</span>
                    {copied === 'http' ? <Check className="size-3.5 text-success" /> : <Copy className="size-3.5" />}
                  </Button>
                </div>

                <div dir="ltr" className="bg-background/80 text-muted-foreground truncate rounded-lg border border-border px-2.5 py-2 font-mono text-[11px] select-all">
                  {activeQrValue}
                </div>

                <p className="text-muted-foreground text-[11px] leading-relaxed">
                  {t('Scan the QR code in any VPN/proxy app on your phone, or enter the IP and Port in your device Wi-Fi HTTP proxy settings.')}
                </p>
              </div>
            </div>
          )}

          {/* Start/Stop button */}
          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <span className="text-muted-foreground text-xs">
              {connected ? t('VPN connected · ready to share on local Wi-Fi / Hotspot') : t('Connect OryvexVPN first to route shared traffic')}
            </span>
            <Button
              type="button"
              size="sm"
              variant={running ? 'destructive' : 'default'}
              disabled={starting || (!running && !connected)}
              onClick={() => void toggleShare()}
              className="min-w-[160px] cursor-pointer"
            >
              {starting && <Loader2 className="me-1.5 size-3.5 animate-spin" />}
              {running ? t('Stop LAN / Hotspot') : t('Start LAN / Hotspot')}
            </Button>
          </div>
        </CardContent>
      </Card>

      {/* Quick multi-device guide */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-sm">{t('How to connect other devices')}</CardTitle>
        </CardHeader>
        <CardContent className="grid gap-3 sm:grid-cols-3 text-xs">
          <div className="rounded-xl border border-border bg-background/40 p-3 space-y-1">
            <div className="flex items-center gap-1.5 font-semibold text-foreground">
              <Smartphone className="size-3.5 text-brand" />
              <span>{t('Android & iPhone')}</span>
            </div>
            <p className="text-muted-foreground leading-relaxed">
              {t('Connect to the same Wi-Fi or Hotspot, then open Wi-Fi settings → Manual Proxy and enter the IP & Port above, or scan the QR code.')}
            </p>
          </div>
          <div className="rounded-xl border border-border bg-background/40 p-3 space-y-1">
            <div className="flex items-center gap-1.5 font-semibold text-foreground">
              <Laptop className="size-3.5 text-brand" />
              <span>{t('Windows & macOS')}</span>
            </div>
            <p className="text-muted-foreground leading-relaxed">
              {t('Set the System HTTP or SOCKS5 proxy to the IP & Port shown above while on the same local network.')}
            </p>
          </div>
          <div className="rounded-xl border border-border bg-background/40 p-3 space-y-1">
            <div className="flex items-center gap-1.5 font-semibold text-foreground">
              <Tv className="size-3.5 text-brand" />
              <span>{t('Consoles & Smart TV')}</span>
            </div>
            <p className="text-muted-foreground leading-relaxed">
              {t('In PlayStation, Xbox, or TV network settings, enable Proxy Server and enter the IP and Port above.')}
            </p>
          </div>
        </CardContent>
      </Card>
    </div>
  )
}
