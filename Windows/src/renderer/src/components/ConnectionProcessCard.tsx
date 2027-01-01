import { useEffect, useState } from 'react'
import { Check, Loader2, Radio, Globe, AlertCircle, Shield, Waypoints } from 'lucide-react'
import type { CoreStatus, ServerProfile } from '../../../shared/types'
import { isRtl, t, toLocalizedDigits } from '../i18n'
import { msText } from '../format'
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
  const [exitGraceDone, setExitGraceDone] = useState(false)

  useEffect(() => {
    if (status.state !== 'running' || status.exit) {
      setExitGraceDone(false)
      return
    }
    const delayMs = status.health?.server?.ok ? 5000 : 12000
    const timer = setTimeout(() => setExitGraceDone(true), delayMs)
    return () => clearTimeout(timer)
  }, [status.state, status.startedAt, status.switchedAt, status.exit, status.health?.server?.ok])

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
  const latencyLabel = status.health?.server?.latency ? msText(status.health.server.latency) : undefined
  const pctSuffix = isRtl() ? '٪' : '%'

  const directSteps: StepItem[] = [
    {
      id: 'cache',
      label: t('Checking saved endpoints'),
      state: connected || /scan|connect|race|verify|fast-track|edge|handshake|h2|h3|wireguard|sni|probe/i.test(progressText) ? 'done' : 'active',
    },
    {
      id: 'scan',
      label: t('Parallel endpoint scan & race'),
      meta: latencyLabel,
      state: connected
        ? 'done'
        : /verify|handshake|ready|core|tunnel/i.test(progressText)
          ? 'done'
          : /scan|auto-test|race|looking|trying|fast-track|edge|h2|h3|wireguard|sni|probe/i.test(progressText)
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
      state: connected ? (status.exit || exitGraceDone ? 'done' : 'active') : 'pending',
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
      meta: torPct !== undefined ? `${toLocalizedDigits(torPct)}${pctSuffix}` : undefined,
      state: torBootstrapDone ? 'done' : torPreScanDone ? 'active' : 'pending',
    },
    {
      id: 'circuit',
      label: t('Verifying connection & exit'),
      meta: status.exit?.country ? `${status.exit.country}` : undefined,
      state: connected ? (status.exit || exitGraceDone ? 'done' : 'active') : (torPct ?? 0) >= 90 ? 'active' : 'pending',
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
      meta: latencyLabel,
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
      state: connected ? (status.exit || exitGraceDone ? 'done' : 'active') : /verify/i.test(progressText) ? 'active' : 'pending',
    },
  ]

  const steps = direct ? directSteps : tor ? torSteps : genericSteps
  const pct = tor ? (torPct ?? 0) : connected ? 100 : Math.min(95, steps.filter((s) => s.state === 'done').length * 25 + 15)
  const footerLine = status.progress ? cleanStageText(translateProgress(status.progress)) : ''

  return (
    <div
      className={cn(
        'relative overflow-hidden rounded-2xl border bg-[#07090F]/95 p-4 text-start transition-colors duration-300',
        connected ? 'border-success/35' : 'border-white/[0.09]',
        exiting ? 'oryvex-card-exit' : 'oryvex-card-enter'
      )}
    >
      {/* Header */}
      <div className="mb-3 flex items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-2.5">
          <span
            className={cn(
              'grid size-7 shrink-0 place-items-center rounded-lg border',
              connected
                ? 'border-success/35 bg-success/12 text-success'
                : 'border-brand/30 bg-primary/12 text-brand'
            )}
          >
            {direct ? (
              <Shield className="size-3.5" />
            ) : tor ? (
              <Radio className="size-3.5" />
            ) : (
              <Waypoints className="size-3.5" />
            )}
          </span>
          <span className="truncate text-[12.5px] font-bold text-foreground">
            {t('Connection progress')}
          </span>
        </div>
        <span
          className={cn(
            'shrink-0 rounded-full border px-2.5 py-0.5 text-[11px] font-bold tabular-nums',
            connected
              ? 'border-success/35 bg-success/12 text-success'
              : 'border-brand/30 bg-primary/12 text-brand'
          )}
        >
          {toLocalizedDigits(pct)}{pctSuffix}
        </span>
      </div>

      {/* Smooth gradient progress rail */}
      <div className="mb-3.5 h-1.5 w-full overflow-hidden rounded-full bg-white/[0.06]">
        <div
          className={cn(
            'h-full rounded-full transition-[width] duration-300 ease-out',
            connected
              ? 'bg-gradient-to-r from-[#059669] to-[#34D399]'
              : 'bg-gradient-to-r from-primary to-brand'
          )}
          style={{ width: `${pct}%` }}
        />
      </div>

      {/* Modern vertical timeline stepper */}
      <div className="relative space-y-1.5">
        {steps.map((step, idx) => {
          const isLast = idx === steps.length - 1
          const isActive = step.state === 'active'
          const isDone = step.state === 'done'
          return (
            <div
              key={step.id}
              className={cn(
                'relative flex items-center justify-between gap-2 rounded-xl px-2.5 py-1.5 text-xs transition-colors duration-200',
                isActive && 'border border-brand/25 bg-primary/[0.07]'
              )}
            >
              {/* Connecting vertical track line */}
              {!isLast && (
                <span
                  aria-hidden="true"
                  className={cn(
                    'pointer-events-none absolute start-[19px] top-[26px] h-[16px] w-[1.5px] rounded-full transition-colors duration-300',
                    isDone ? 'bg-success/55' : 'bg-white/[0.08]'
                  )}
                />
              )}
              <div className="flex min-w-0 items-center gap-2.5">
                {isDone ? (
                  <span className="relative z-10 flex size-[18px] shrink-0 items-center justify-center rounded-full border border-success/50 bg-success/18 text-success">
                    <Check className="size-2.5" strokeWidth={2.8} />
                  </span>
                ) : isActive ? (
                  <span className="relative z-10 flex size-[18px] shrink-0 items-center justify-center rounded-full border border-brand/50 bg-primary/20">
                    <Loader2 className="size-3 animate-spin text-brand" />
                  </span>
                ) : step.state === 'error' ? (
                  <AlertCircle className="relative z-10 size-[18px] shrink-0 text-destructive" />
                ) : (
                  <span className="relative z-10 size-[18px] shrink-0 rounded-full border border-white/12 bg-white/[0.03]" />
                )}
                <span
                  className={cn(
                    'truncate text-[12px]',
                    isDone
                      ? 'text-slate-200'
                      : isActive
                        ? 'font-semibold text-white'
                        : 'text-slate-500'
                  )}
                >
                  {step.label}
                </span>
              </div>
              {step.meta && (
                <span
                  className={cn(
                    'shrink-0 rounded-md border px-2 py-0.5 text-[10.5px] font-semibold tabular-nums',
                    isDone
                      ? 'border-success/30 bg-success/10 text-success'
                      : 'border-white/10 bg-white/[0.05] text-slate-300'
                  )}
                >
                  {step.meta}
                </span>
              )}
            </div>
          )
        })}
      </div>

      {!connected && footerLine && (
        <div className="mt-3 flex items-center gap-2 rounded-xl border border-white/[0.06] bg-white/[0.025] px-3 py-2 text-[11px] text-slate-300">
          <Globe className="size-3.5 shrink-0 text-brand" />
          <span className="truncate">{footerLine}</span>
        </div>
      )}
    </div>
  )
}
