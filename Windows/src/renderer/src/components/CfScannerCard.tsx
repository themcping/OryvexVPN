import { useEffect, useRef, useState } from 'react'
import { Check, Cloud, Play, Radar, Square, X, Zap } from 'lucide-react'
import { toast } from 'sonner'
import type { CfScanProgress, CfScanResult } from '../../../shared/types'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { t, toLocalizedDigits } from '../i18n'

const EMPTY_PROGRESS: CfScanProgress = { running: false, tested: 0, total: 0, found: 0, results: [] }

function SingleScannerCard({
  mode,
  ports,
  defaultPort,
  title,
  description,
  activeValue,
  activeLabel,
  icon
}: {
  mode: 'warp' | 'cdn'
  ports: number[]
  defaultPort: number
  title: string
  description: string
  activeValue: string
  activeLabel: string
  icon: 'warp' | 'cdn'
}) {
  const [port, setPort] = useState<number>(defaultPort)
  const [progress, setProgress] = useState<CfScanProgress>(EMPTY_PROGRESS)
  const [appliedValue, setAppliedValue] = useState<string>(activeValue)
  const isOwnerRef = useRef(false)
  const autoApplyRef = useRef(false)

  useEffect(() => {
    setAppliedValue(activeValue)
  }, [activeValue])

  useEffect(() => {
    return window.oryvex.onCfScanProgress((p) => {
      if (!isOwnerRef.current) return
      setProgress(p)
      if (!p.running) {
        isOwnerRef.current = false
        if (autoApplyRef.current && p.results.length > 0) {
          autoApplyRef.current = false
          const best = p.results[0]
          const val = mode === 'warp' ? `${best.ip}:${best.port}` : best.ip
          void window.oryvex.cfApplyIp(best.ip, mode, best.port).then(() => {
            setAppliedValue(val)
            toast.success(`${t('Applied')}: ${val} (${toLocalizedDigits(best.rttMs)} ${t('ms')})`)
          })
        }
      }
    })
  }, [mode])

  const start = async (autoApply = false) => {
    isOwnerRef.current = true
    autoApplyRef.current = autoApply
    setProgress({ running: true, tested: 0, total: 60, found: 0, results: [] })
    await window.oryvex.cfScanStart({ mode, port, maxIps: 60 })
  }

  const stop = async () => {
    autoApplyRef.current = false
    isOwnerRef.current = false
    setProgress((p) => ({ ...p, running: false }))
    await window.oryvex.cfScanStop()
  }

  const apply = async (r: CfScanResult) => {
    const val = mode === 'warp' ? `${r.ip}:${r.port}` : r.ip
    await window.oryvex.cfApplyIp(r.ip, mode, r.port)
    setAppliedValue(val)
    toast.success(`${t('Applied')}: ${val}`)
  }

  const clearApplied = async () => {
    await window.oryvex.cfApplyIp('', mode)
    setAppliedValue('')
    toast.success(t('Cleared'))
  }

  const pct = !progress.running && progress.earlyStopped ? 100 : progress.total > 0 ? Math.min(100, Math.round((progress.tested / progress.total) * 100)) : 0
  const Icon = icon === 'warp' ? Radar : Cloud

  return (
    <Card>
      <CardHeader>
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0">
            <CardTitle className="flex items-center gap-2">
              <Icon className="size-4 text-brand" />
              {title}
            </CardTitle>
            <CardDescription className="mt-1.5 max-w-lg">{description}</CardDescription>
            {appliedValue && (
              <div className="mt-2 inline-flex items-center gap-2 rounded-full border border-border bg-muted/70 px-3 py-1 text-xs">
                <span className="text-muted-foreground">{activeLabel}:</span>
                <span dir="ltr" className="font-mono font-semibold text-brand">{appliedValue}</span>
                <button
                  type="button"
                  onClick={() => void clearApplied()}
                  className="text-muted-foreground hover:text-foreground transition-colors cursor-pointer"
                  aria-label={t('Clear')}
                >
                  <X className="size-3.5" />
                </button>
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Select value={String(port)} disabled={progress.running} onValueChange={(v) => setPort(Number(v))}>
              <SelectTrigger className="h-8 w-24 rounded-lg border-border bg-muted/70 px-2.5 font-mono text-xs">
                <SelectValue />
              </SelectTrigger>
              <SelectContent className="rounded-xl">
                {ports.map((p) => (
                  <SelectItem key={p} value={String(p)} className="font-mono text-xs">
                    {toLocalizedDigits(p)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>

            {progress.running ? (
              <Button variant="destructive" size="sm" onClick={() => void stop()}>
                <Square className="size-3.5" />
                {t('Stop')}
              </Button>
            ) : (
              <>
                <Button size="sm" onClick={() => void start(true)}>
                  <Zap className="size-3.5" />
                  {mode === 'warp' ? t('Auto Scan Endpoint') : t('Auto Scan CDN IP')}
                </Button>
                <Button variant="outline" size="sm" onClick={() => void start(false)}>
                  <Play className="size-3.5" />
                  {t('Start Scan')}
                </Button>
              </>
            )}
          </div>
        </div>
      </CardHeader>

      {(progress.running || progress.total > 0 || progress.results.length > 0) && (
        <CardContent className="space-y-3">
          {(progress.running || progress.total > 0) && (
            <div className="space-y-1.5">
              <div className="flex justify-between text-xs text-muted-foreground tabular">
                <span>
                  {t('Tested')}: {toLocalizedDigits(progress.tested)} / {toLocalizedDigits(progress.total)}
                </span>
                <span className="flex items-center gap-2">
                  {progress.earlyStopped && <span className="rounded bg-success/15 px-1.5 py-0.5 text-[10px] font-semibold text-success">{t('Fast finish')}</span>}
                  <span>{t('Clean found')}: {toLocalizedDigits(progress.found)}</span>
                </span>
              </div>
              <div className="h-2 w-full overflow-hidden rounded-full bg-muted">
                <div
                  className="h-full rounded-full bg-primary transition-all duration-200"
                  style={{ width: `${pct}%` }}
                />
              </div>
            </div>
          )}

          {progress.results.length > 0 && (
            <div className="divide-y divide-border overflow-hidden rounded-xl border border-border bg-background/60">
              {progress.results.slice(0, 8).map((r) => {
                const candidate = mode === 'warp' ? `${r.ip}:${r.port}` : r.ip
                const isApplied = appliedValue === candidate || appliedValue === r.ip
                return (
                  <div key={`${r.ip}:${r.port}`} className="flex items-center justify-between gap-3 px-3.5 py-2.5 text-xs">
                    <div className="flex items-center gap-3 min-w-0">
                      <span dir="ltr" className="font-mono font-semibold text-foreground">{candidate}</span>
                      <span className="rounded-md bg-success/15 px-2 py-0.5 font-mono text-[11px] font-medium text-success tabular">
                        {toLocalizedDigits(r.rttMs)} {t('ms')}
                      </span>
                    </div>
                    <Button
                      size="sm"
                      variant={isApplied ? 'secondary' : 'outline'}
                      className="h-7 px-2.5 text-xs"
                      onClick={() => void apply(r)}
                    >
                      {isApplied && <Check className="size-3.5 text-success" />}
                      {isApplied ? t('Applied') : t('Apply')}
                    </Button>
                  </div>
                )
              })}
            </div>
          )}
        </CardContent>
      )}
    </Card>
  )
}

export function WarpEndpointScannerCard({ activeEndpoint = '' }: { activeEndpoint?: string }) {
  return (
    <SingleScannerCard
      mode="warp"
      ports={[2408, 1701, 500, 4500]}
      defaultPort={2408}
      title={t('WARP Endpoint Scanner')}
      description={t('Scans clean Cloudflare WARP UDP/WireGuard endpoints on your network. Clicking Apply sets it as your active Free WARP custom endpoint.')}
      activeValue={activeEndpoint}
      activeLabel={t('Active WARP endpoint')}
      icon="warp"
    />
  )
}

export function CfCdnScannerCard({ activeIp = '' }: { activeIp?: string }) {
  return (
    <SingleScannerCard
      mode="cdn"
      ports={[443, 2053, 2083, 2087, 2096, 8443]}
      defaultPort={443}
      title={t('Cloudflare CDN IP Scanner')}
      description={t('Scans clean Cloudflare CDN edge IPs for VLESS/VMess/Trojan servers behind Cloudflare. Clicking Apply saves it as your custom Cloudflare CDN IP.')}
      activeValue={activeIp}
      activeLabel={t('Active CDN IP')}
      icon="cdn"
    />
  )
}

export function CfScannerCard() {
  return (
    <div className="flex flex-col gap-4">
      <WarpEndpointScannerCard />
      <CfCdnScannerCard />
    </div>
  )
}
