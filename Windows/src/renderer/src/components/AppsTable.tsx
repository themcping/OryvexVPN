import { Activity, ArrowDown, ArrowUp } from 'lucide-react'
import type { AppRule, AppTraffic } from '../../../shared/types'
import { bytes } from '../format'
import { cn } from '@/lib/utils'
import { t, toLocalizedDigits } from '@/i18n'
import { AppIcon, EmptyState, RouteBadge } from '@/components/common'

/** Busiest first: the apps with open connections, then by how much they moved. */
export function busiestApps(apps: AppTraffic[]): AppTraffic[] {
  return [...apps].sort((a, b) => b.connections - a.connections || b.download + b.upload - (a.download + a.upload))
}

/** Apps that used the network since connecting, where their traffic went and how much of it. */
export function AppsTable({ apps, rules, running }: { apps?: AppTraffic[]; rules: AppRule[]; running: boolean }) {
  if (!apps?.length)
    return (
      <EmptyState
        icon={Activity}
        title={running ? t('No traffic yet') : t('Not connected')}
        description={running ? t('Apps appear here as soon as they open connections.') : t('Connect to see which apps use the network and where their traffic goes.')}
      />
    )

  const maxBytes = Math.max(1, ...apps.map((a) => a.download + a.upload))

  return (
    <div className="@container px-3 pb-3 text-sm">
      {/* Header strip */}
      <div className="text-muted-foreground mb-1.5 grid grid-cols-[minmax(0,1fr)_116px_66px_96px_96px] @max-[36rem]:grid-cols-[minmax(0,1fr)_96px_74px_74px] @max-[25rem]:grid-cols-[minmax(0,1fr)_84px_72px] items-center gap-2.5 rounded-lg bg-white/[0.025] px-3 py-2 text-[11px] font-semibold tracking-wide">
        <span>{t('App')}</span>
        <span>{t('Route')}</span>
        <span className="text-end @max-[36rem]:hidden">{t('Open')}</span>
        <span className="flex items-center justify-end gap-1">
          <ArrowDown className="size-3 text-emerald-400/80" />
          {t('Down')}
        </span>
        <span className="flex items-center justify-end gap-1 @max-[25rem]:hidden">
          <ArrowUp className="size-3 text-sky-400/80" />
          {t('Up')}
        </span>
      </div>

      {/* App rows */}
      <div className="flex flex-col gap-1.5">
        {apps.map((a) => {
          const icon = rules.find((r) => r.path.toLowerCase() === a.path.toLowerCase())?.icon
          const total = a.download + a.upload
          const pct = Math.max(4, Math.min(100, Math.round((total / maxBytes) * 100)))
          const active = a.connections > 0

          return (
            <div
              key={a.path}
              className={cn(
                'group grid grid-cols-[minmax(0,1fr)_116px_66px_96px_96px] @max-[36rem]:grid-cols-[minmax(0,1fr)_96px_74px_74px] @max-[25rem]:grid-cols-[minmax(0,1fr)_84px_72px] items-center gap-2.5 rounded-xl border px-3 py-2.5 transition-all',
                active
                  ? 'border-white/[0.06] bg-white/[0.025] hover:border-brand/35 hover:bg-white/[0.045]'
                  : 'border-transparent bg-white/[0.012] text-muted-foreground hover:border-white/[0.06] hover:bg-white/[0.03]'
              )}
            >
              {/* App icon + name + relative traffic share bar */}
              <div className="flex min-w-0 items-center gap-2.5" title={a.path}>
                <span className={cn('relative grid size-8 shrink-0 place-items-center rounded-lg border transition-colors', active ? 'border-white/[0.09] bg-black/40' : 'border-white/[0.05] bg-black/25 opacity-75')}>
                  <AppIcon src={icon} className="size-5" />
                  {active && <span className="absolute -bottom-0.5 -end-0.5 size-2 rounded-full border border-[#0A0A0D] bg-emerald-400" />}
                </span>
                <div className="min-w-0 flex-1">
                  <div className={cn('truncate text-[13px] font-medium leading-tight', active ? 'text-foreground' : 'text-muted-foreground')}>
                    {a.path === 'sites:' ? t('Sites on VPN') : a.name}
                  </div>
                  <div className="mt-1.5 h-1 w-full max-w-[140px] overflow-hidden rounded-full bg-white/[0.06]">
                    <div
                      className={cn('h-full rounded-full transition-all duration-300', active ? 'bg-gradient-to-r from-brand to-primary' : 'bg-slate-600/60')}
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </div>
              </div>

              {/* Route pill */}
              <div className="min-w-0">
                <RouteBadge route={a.route} />
              </div>

              {/* Open connections pill */}
              <div className="flex justify-end @max-[36rem]:hidden">
                <span
                  className={cn(
                    'tabular inline-flex min-w-7 items-center justify-center rounded-md px-1.5 py-0.5 text-xs font-semibold',
                    active ? 'bg-white/[0.07] text-foreground' : 'text-muted-foreground/70'
                  )}
                >
                  {toLocalizedDigits(a.connections)}
                </span>
              </div>

              {/* Download */}
              <span className={cn('tabular truncate text-end text-xs font-semibold', active ? 'text-foreground' : 'text-muted-foreground')}>
                {bytes(a.download)}
              </span>

              {/* Upload */}
              <span className={cn('tabular truncate text-end text-xs font-medium @max-[25rem]:hidden', active ? 'text-slate-300' : 'text-muted-foreground/80')}>
                {bytes(a.upload)}
              </span>
            </div>
          )
        })}
      </div>
    </div>
  )
}
