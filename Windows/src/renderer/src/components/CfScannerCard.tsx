import { useEffect, useRef, useState } from 'react'
import { Check, Play, Radar, Square, Zap } from 'lucide-react'
import { toast } from 'sonner'
import type { CfScanProgress, CfScanResult } from '../../../shared/types'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { t, toLocalizedDigits } from '../i18n'

export function CfScannerCard() {
  const [mode, setMode] = useState<'cdn' | 'warp'>('warp')
  const [port, setPort] = useState<number>(2408)
  const [progress, setProgress] = useState<CfScanProgress>({ running: false, tested: 0, total: 0, found: 0, results: [] })
  const [appliedIp, setAppliedIp] = useState<string>('')
  const autoApplyRef = useRef(false)

  useEffect(() => {
    return window.oryvex.onCfScanProgress((p) => {
      setProgress(p)
      if (!p.running && autoApplyRef.current && p.results.length > 0) {
        autoApplyRef.current = false
        const best = p.results[0]
        void window.oryvex.cfApplyIp(best.ip).then(() => {
          setAppliedIp(best.ip)
          toast.success(`${t('Applied')}: ${best.ip}:${best.port} (${toLocalizedDigits(best.rttMs)} ${t('ms')})`)
        })
      }
    })
  }, [])

  const start = async (autoApply = false) => {
    autoApplyRef.current = autoApply
    setAppliedIp('')
    const targetMode = autoApply ? 'warp' : mode
    const targetPort = autoApply ? 2408 : port
    if (autoApply) {
      setMode('warp')
      setPort(2408)
    }
    setProgress({ running: true, tested: 0, total: 60, found: 0, results: [] })
    await window.oryvex.cfScanStart({ mode: targetMode, port: targetPort, maxIps: 60 })
  }

  const stop = async () => {
    autoApplyRef.current = false
    await window.oryvex.cfScanStop()
  }

  const apply = async (r: CfScanResult) => {
    await window.oryvex.cfApplyIp(r.ip)
    setAppliedIp(r.ip)
    toast.success(`${t('Applied')}: ${r.ip}:${r.port}`)
  }

  const pct = progress.total > 0 ? Math.min(100, Math.round((progress.tested / progress.total) * 100)) : 0

  return (
    <Card>
      <CardHeader>
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0">
            <CardTitle className="flex items-center gap-2">
              <Radar className="size-4 text-brand" />
              {t('Cloudflare IP Scanner')}
            </CardTitle>
            <CardDescription className="mt-1.5 max-w-lg">
              {t('Scans clean Cloudflare CDN and WARP endpoints on your network and applies the lowest-latency IP automatically.')}
            </CardDescription>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              value={mode}
              disabled={progress.running}
              onChange={(e) => {
                const m = e.target.value as 'cdn' | 'warp'
                setMode(m)
                setPort(m === 'warp' ? 2408 : 443)
              }}
              className="h-8 rounded-lg border border-border bg-muted px-2.5 text-xs font-medium text-foreground outline-none focus:border-primary"
            >
              <option value="warp">{t('WARP Endpoint')}</option>
              <option value="cdn">{t('Cloudflare CDN')}</option>
            </select>
            <select
              value={port}
              disabled={progress.running}
              onChange={(e) => setPort(Number(e.target.value))}
              className="h-8 rounded-lg border border-border bg-muted px-2.5 font-mono text-xs text-foreground outline-none focus:border-primary"
            >
              {(mode === 'warp' ? [2408, 1701, 500, 4500] : [443, 2053, 2083, 2087, 2096, 8443]).map((p) => (
                <option key={p} value={p}>{toLocalizedDigits(p)}</option>
              ))}
            </select>

            {progress.running ? (
              <Button variant="destructive" size="sm" onClick={() => void stop()}>
                <Square className="size-3.5" />
                {t('Stop')}
              </Button>
            ) : (
              <>
                <Button size="sm" onClick={() => void start(true)}>
                  <Zap className="size-3.5" />
                  {t('Auto Scan Endpoint')}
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
                <span>
                  {t('Clean found')}: {toLocalizedDigits(progress.found)}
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
                const isApplied = appliedIp === r.ip
                return (
                  <div key={`${r.ip}:${r.port}`} className="flex items-center justify-between gap-3 px-3.5 py-2.5 text-xs">
                    <div className="flex items-center gap-3 min-w-0">
                      <span dir="ltr" className="font-mono font-semibold text-foreground">{r.ip}:{r.port}</span>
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
