import { useEffect, useState } from 'react'
import { Check, Loader2, Radio, Globe, AlertCircle, Shield, Waypoints } from 'lucide-react'
import type { CoreStatus, ServerProfile } from '../../../shared/types'
import { t, toLocalizedDigits } from '../i18n'
import { progressText as translateProgress } from '../pages/Home'
import { cn } from '../lib/utils'

interface Props {
  status: CoreStatus
  server?: ServerProfile
}

interface StepItem {
  id: string
  label: string
  state: 'done' | 'active' | 'pending' | 'error'
  meta?: string
}

function parseTorPercent(progress?: string): number | undefined {
  if (!progress) return undefined
  const m = progress.match(/(\d{1,3})%/)
  return m ? Math.min(100, Math.max(0, Number(m[1]))) : undefined
}

function isDirectMode(status: CoreStatus, server?: ServerProfile): boolean {
  // Only treat as WARP Direct when the selected/connecting server IS WARP (never bleed onto VPN Gate or other ways)
  if (server) {
    return server.protocol === 'warp' || server.engine === 'aether'
  }
  return status.state === 'running' && !!status.warp
}

function isTorMode(status: CoreStatus, server?: ServerProfile): boolean {
  if (server) {
    return server.protocol === 'tor' || !!server.way?.hops.some((h) => h.kind === 'tor')
  }
  return !!status.hops?.some((h) => h.kind === 'tor')
}

/** Strips internal engine/core names from live status subtitles so only clean stage info is displayed. */
export function cleanStageText(raw?: string): string {
  if (!raw) return ''
  return raw
    .replace(/\b(?:Aether|oryvex-pt|lyrebird|sing-box|Xray)\b/gi, '')
    .replace(/\bWARP\s*\([^)]*\)\s*:/gi, '')
    .replace(/\bWARP\s*\+\s*Aether\b/gi, '')
    .replace(/\s{2,}/g, ' ')
    .replace(/^[:\-·\s]+/, '')
    .trim()
}

export function ConnectionProcessCard({ status, server }: Props) {
  const active = status.state === 'starting' || status.state === 'running'
  const direct = isDirectMode(status, server)
  const tor = !direct && isTorMode(status, server)
  const shouldShow = active

  const [mounted, setMounted] = useState(shouldShow)
  const [exiting, setExiting] = useState(false)

  useEffect(() => {
    if (shouldShow) {
      setMounted(true)
      setExiting(false)
      return
    }
    if (!mounted) return
    setExiting(true)
    const timer = setTimeout(() => {
      setMounted(false)
      setExiting(false)
    }, 180)
    return () => clearTimeout(timer)
  }, [shouldShow, mounted])

  if (!mounted) return null

  const connected = status.state === 'running'
  const progressText = status.progress || ''
  const torPct = tor ? (connected ? 100 : (parseTorPercent(progressText) ?? 10)) : undefined

  const directSteps: StepItem[] = [
    {
      id: 'cache',
      label: t('Checking saved endpoints'),
      state: connected || /scan|connect|race|verify|fast-track|edge|handshake|h2|h3|wireguard/i.test(progressText) ? 'done' : 'active',
    },
    {
      id: 'scan',
      label: t('Parallel endpoint scan & race'),
      meta: status.health?.server?.latency ? `${toLocalizedDigits(status.health.server.latency)} ms` : undefined,
      state: connected
        ? 'done'
        : /verify|handshake|ready|core|tunnel/i.test(progressText)
          ? 'done'
          : /scan|auto-test|race|looking|trying|fast-track|edge|h2|h3|wireguard/i.test(progressText)
            ? 'active'
            : 'pending',
    },
    {
      id: 'handshake',
      label: t('Establishing encrypted tunnel'),
      state: connected ? 'done' : /verify|handshake|starting|tunnel|fast-track|edge/i.test(progressText) ? 'active' : 'pending',
    },
    {
      id: 'verify',
      label: t('Verifying connection & exit'),
      meta: status.exit?.country ? `${status.exit.country}${status.exit.ip ? ` · ${status.exit.ip}` : ''}` : undefined,
      state: connected ? (status.exit ? 'done' : 'active') : 'pending',
    },
  ]

  const torPreScanDone = connected || /wave|bootstrap|circuit|\d{1,3}%/i.test(progressText) || (torPct ?? 0) >= 15
  const torWavesDone = connected || (torPct ?? 0) >= 50
  const torBootstrapDone = connected || (torPct ?? 0) >= 100

  const torSteps: StepItem[] = [
    {
      id: 'prescan',
      label: t('Pre-scanning & ranking bridges'),
      state: torPreScanDone ? 'done' : 'active',
    },
    {
      id: 'lanes',
      label: t('Testing parallel bridge waves'),
      state: torWavesDone ? 'done' : torPreScanDone ? 'active' : 'pending',
    },
    {
      id: 'bootstrap',
      label: t('Bootstrapping directory & circuits'),
      meta: torPct !== undefined ? `${toLocalizedDigits(torPct)}%` : undefined,
      state: torBootstrapDone ? 'done' : torPreScanDone ? 'active' : 'pending',
    },
    {
      id: 'circuit',
      label: t('Verifying connection & exit'),
      meta: status.exit?.country ? `${status.exit.country}` : undefined,
      state: connected ? (status.exit ? 'done' : 'active') : (torPct ?? 0) >= 90 ? 'active' : 'pending',
    },
  ]

  const genericRouteDone = connected || /verify|tunnel|starting|through|connected|sign|relay/i.test(progressText)
  const genericTunnelDone = connected || /verify/i.test(progressText)

  const genericSteps: StepItem[] = [
    {
      id: 'init',
      label: t('Initializing connection'),
      state: connected || progressText.length > 0 ? 'done' : 'active',
    },
    {
      id: 'route',
      label: t('Preparing route & relay'),
      meta: status.health?.server?.latency ? `${toLocalizedDigits(status.health.server.latency)} ms` : undefined,
      state: genericRouteDone ? 'done' : progressText.length > 0 ? 'active' : 'pending',
    },
    {
      id: 'tunnel',
      label: t('Establishing encrypted tunnel'),
      state: genericTunnelDone ? 'done' : genericRouteDone ? 'active' : 'pending',
    },
    {
      id: 'verify',
      label: t('Verifying connection & exit'),
      meta: status.exit?.country ? `${status.exit.country}${status.exit.ip ? ` · ${status.exit.ip}` : ''}` : undefined,
      state: connected ? (status.exit ? 'done' : 'active') : /verify/i.test(progressText) ? 'active' : 'pending',
    },
  ]

  const steps = direct ? directSteps : tor ? torSteps : genericSteps
  const pct = tor ? (torPct ?? 0) : connected ? 100 : Math.min(95, steps.filter((s) => s.state === 'done').length * 25 + 15)
  const footerLine = status.progress ? cleanStageText(translateProgress(status.progress)) : ''

  return (
    <div
      className={cn(
        'rounded-xl border border-border bg-card p-4 text-start transition-colors',
        exiting ? 'oryvex-card-exit' : 'oryvex-card-enter'
      )}
    >
      <div className="mb-3 flex items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-2">
          {direct ? (
            <Shield className="size-4 shrink-0 text-brand" />
          ) : tor ? (
            <Radio className="size-4 shrink-0 text-brand" />
          ) : (
            <Waypoints className="size-4 shrink-0 text-brand" />
          )}
          <span className="truncate text-xs font-semibold text-foreground">
            {t('Connection progress')}
          </span>
        </div>
        <span className="shrink-0 rounded-md border border-border bg-muted px-2 py-0.5 font-mono text-[11px] font-medium text-foreground">
          {toLocalizedDigits(pct)}%
        </span>
      </div>

      {/* Crisp flat progress bar */}
      <div className="mb-3 h-1.5 w-full overflow-hidden rounded-full bg-muted">
        <div
          className={cn(
            'h-full rounded-full transition-[width] duration-300 ease-out',
            connected ? 'bg-success' : 'bg-primary'
          )}
          style={{ width: `${pct}%` }}
        />
      </div>

      {/* Step-by-step live process rows */}
      <div className="space-y-2">
        {steps.map((step) => (
          <div key={step.id} className="flex items-center justify-between gap-2 text-xs">
            <div className="flex min-w-0 items-center gap-2">
              {step.state === 'done' ? (
                <span className="flex size-4 shrink-0 items-center justify-center rounded-full border border-success/40 bg-success/15 text-success">
                  <Check className="size-2.5" />
                </span>
              ) : step.state === 'active' ? (
                <Loader2 className="size-4 shrink-0 animate-spin text-brand" />
              ) : step.state === 'error' ? (
                <AlertCircle className="size-4 shrink-0 text-destructive" />
              ) : (
                <span className="size-4 shrink-0 rounded-full border border-border bg-muted/50" />
              )}
              <span
                className={cn(
                  'truncate',
                  step.state === 'done'
                    ? 'text-foreground'
                    : step.state === 'active'
                      ? 'font-medium text-foreground'
                      : 'text-muted-foreground'
                )}
              >
                {step.label}
              </span>
            </div>
            {step.meta && (
              <span className="shrink-0 rounded-md border border-border bg-muted px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground">
                {step.meta}
              </span>
            )}
          </div>
        ))}
      </div>

      {!connected && footerLine && (
        <div className="mt-3 flex items-center gap-2 border-t border-border/60 pt-2.5 text-[11px] text-muted-foreground">
          <Globe className="size-3.5 shrink-0 text-brand/80" />
          <span className="truncate">{footerLine}</span>
        </div>
      )}
    </div>
  )
}
