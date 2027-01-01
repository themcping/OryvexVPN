import { useEffect, useState } from 'react'
import { Check, Loader2, ShieldCheck, Radio, Globe, Cpu, AlertCircle } from 'lucide-react'
import type { CoreStatus, ServerProfile } from '../../../shared/types'
import { t, toLocalizedDigits } from '../i18n'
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
  return !!status.warp || server?.protocol === 'warp' || server?.engine === 'aether'
}

function isTorMode(status: CoreStatus, server?: ServerProfile): boolean {
  return server?.protocol === 'tor' || !!status.progress?.toLowerCase().includes('tor') || !!status.hops?.some((h) => h.kind === 'tor')
}

export function ConnectionProcessCard({ status, server }: Props) {
  const active = status.state === 'starting' || status.state === 'running'
  const direct = isDirectMode(status, server)
  const tor = !direct && isTorMode(status, server)
  const shouldShow = active && (direct || tor)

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
  const torPct = tor ? (connected ? 100 : (parseTorPercent(progressText) ?? 12)) : undefined

  const directSteps: StepItem[] = [
    {
      id: 'cache',
      label: t('Endpoint cache lookup'),
      state: connected || /scan|connect|race|verify|h2|h3|wireguard|aether/i.test(progressText) ? 'done' : 'active',
    },
    {
      id: 'scan',
      label: t('Fast parallel scan & lane race'),
      meta: status.health?.server?.latency ? `${toLocalizedDigits(status.health.server.latency)} ms` : undefined,
      state: connected
        ? 'done'
        : /verify|handshake|ready|core/i.test(progressText)
          ? 'done'
          : /scan|auto-test|race|looking|trying|h2|h3|wireguard/i.test(progressText)
            ? 'active'
            : 'pending',
    },
    {
      id: 'handshake',
      label: t('Aether transport handshake'),
      state: connected ? 'done' : /verify|handshake|starting/i.test(progressText) ? 'active' : 'pending',
    },
    {
      id: 'verify',
      label: t('Real connectivity & exit verification'),
      meta: status.exit?.country ? `${status.exit.country}${status.exit.ip ? ` · ${status.exit.ip}` : ''}` : undefined,
      state: connected ? (status.exit ? 'done' : 'active') : 'pending',
    },
  ]

  const torSteps: StepItem[] = [
    {
      id: 'lanes',
      label: t('Parallel Tor lanes (Bridges · Snowflake · oryvex-pt · Direct)'),
      state: connected || (torPct ?? 0) >= 15 ? 'done' : 'active',
    },
    {
      id: 'bootstrap',
      label: t('Bridge handshake & directory bootstrap'),
      meta: torPct !== undefined ? `${toLocalizedDigits(torPct)}%` : undefined,
      state: connected || (torPct ?? 0) >= 100 ? 'done' : (torPct ?? 0) >= 15 ? 'active' : 'pending',
    },
    {
      id: 'circuit',
      label: t('Circuit readiness & traffic verification'),
      meta: status.exit?.country ? `${status.exit.country}` : undefined,
      state: connected ? (status.exit ? 'done' : 'active') : (torPct ?? 0) >= 90 ? 'active' : 'pending',
    },
  ]

  const steps = direct ? directSteps : torSteps
  const pct = tor ? (torPct ?? 0) : connected ? 100 : steps.filter((s) => s.state === 'done').length * 25 + 15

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
            <Cpu className="size-4 shrink-0 text-brand" />
          ) : (
            <Radio className="size-4 shrink-0 text-brand" />
          )}
          <span className="truncate text-xs font-semibold text-foreground">
            {direct ? t('OryvexVPN Direct (WARP + Aether)') : t('Smart Tor Engine')}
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
              <span className="shrink-0 rounded border border-border bg-muted/60 px-1.5 py-0.5 font-mono text-[10.5px] text-muted-foreground">
                {step.meta}
              </span>
            )}
          </div>
        ))}
      </div>

      {progressText && !connected && (
        <div className="mt-3 flex items-center gap-1.5 border-t border-border pt-2.5 text-[11px] text-muted-foreground">
          <Globe className="size-3.5 shrink-0 text-brand" />
          <span className="break-words">{progressText}</span>
        </div>
      )}
      {connected && (
        <div className="mt-3 flex items-center gap-1.5 border-t border-border pt-2.5 text-[11px] text-success">
          <ShieldCheck className="size-3.5 shrink-0" />
          <span>{t('Tunnel verified and carrying traffic')}</span>
        </div>
      )}
    </div>
  )
}
