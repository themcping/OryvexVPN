import { memo } from 'react'
import { Power, Shield, ShieldCheck } from 'lucide-react'
import { cn } from '@/lib/utils'
import { t } from '@/i18n'
import type { ButtonStyle } from '../../../shared/types'

export type ConnectState = 'off' | 'busy' | 'on'

/**
 * OryvexVPN 60FPS Orbital Core Connect Button — pure GPU-composited (transform + opacity only).
 * Seamlessly sculpted circular glass core with unclipped dual counter-rotating orbital arcs
 * while connecting, breathing emerald protection halo when connected, and tactile spring feedback.
 */
export const ConnectButton = memo(function ConnectButton({
  look = 'dashboard',
  ...props
}: {
  look?: ButtonStyle
  state: ConnectState
  label: string
  disabled: boolean
  onClick: () => void
}) {
  return look === 'classic' ? <CompactOrbitalButton {...props} /> : <OrbitalCoreButton {...props} />
})

function OrbitalCoreButton({
  state,
  label,
  disabled,
  onClick
}: {
  state: ConnectState
  label: string
  disabled: boolean
  onClick: () => void
}) {
  const on = state === 'on'
  const busy = state === 'busy'

  return (
    <div className="flex shrink-0 flex-col items-center gap-3.5">
      <div className="relative grid size-[204px] place-items-center">
        {/* Ambient GPU aura: emerald breathe when connected, subtle theme halo when idle/busy */}
        <div
          aria-hidden="true"
          className={cn(
            'pointer-events-none absolute inset-1 rounded-full transition-opacity duration-500',
            on
              ? 'oryvex-aura-breathe bg-[radial-gradient(circle,rgba(16,185,129,0.30)_0%,rgba(16,185,129,0.08)_52%,transparent_74%)]'
              : busy
                ? 'oryvex-aura-breathe bg-[radial-gradient(circle,color-mix(in_srgb,var(--brand)_26%,transparent)_0%,transparent_72%)]'
                : 'opacity-55 bg-[radial-gradient(circle,color-mix(in_srgb,var(--brand)_12%,transparent)_0%,transparent_70%)]'
          )}
        />

        {/* Outer precision orbital track (clean recessed dark halo) */}
        <div
          aria-hidden="true"
          className={cn(
            'pointer-events-none absolute inset-3 rounded-full border transition-colors duration-300',
            on
              ? 'border-[#34D399]/35 bg-[#10B981]/[0.05]'
              : busy
                ? 'border-brand/25 bg-primary/[0.04]'
                : 'border-white/[0.08] bg-white/[0.015]'
          )}
        />

        {/* 60FPS GPU-composited dual counter-rotating orbital arcs (padded viewBox, zero clipping) */}
        {busy && (
          <>
            <svg
              aria-hidden="true"
              viewBox="0 0 204 204"
              className="oryvex-orbit-cw pointer-events-none absolute inset-0 size-full overflow-visible"
            >
              <defs>
                <linearGradient id="oryvex-arc-grad" x1="0%" y1="0%" x2="100%" y2="0%">
                  <stop offset="0%" stopColor="var(--brand)" stopOpacity="0" />
                  <stop offset="52%" stopColor="var(--brand)" stopOpacity="0.88" />
                  <stop offset="100%" stopColor="#FFFFFF" stopOpacity="0.96" />
                </linearGradient>
              </defs>
              <circle
                cx="102"
                cy="102"
                r="90"
                fill="none"
                stroke="url(#oryvex-arc-grad)"
                strokeWidth="3.2"
                strokeLinecap="round"
                strokeDasharray="165 410"
              />
            </svg>
            <svg
              aria-hidden="true"
              viewBox="0 0 204 204"
              className="oryvex-orbit-ccw pointer-events-none absolute inset-0 size-full overflow-visible"
            >
              <circle
                cx="102"
                cy="102"
                r="83"
                fill="none"
                stroke="var(--brand)"
                strokeOpacity="0.45"
                strokeWidth="1.75"
                strokeLinecap="round"
                strokeDasharray="54 168 24 280"
              />
            </svg>
          </>
        )}

        {/* Connected live precision ring */}
        {on && (
          <svg
            aria-hidden="true"
            viewBox="0 0 204 204"
            className="pointer-events-none absolute inset-0 size-full overflow-visible"
          >
            <circle
              cx="102"
              cy="102"
              r="90"
              fill="none"
              stroke="#34D399"
              strokeOpacity="0.6"
              strokeWidth="2.4"
            />
          </svg>
        )}

        {/* Sculpted obsidian-glass circular core (seamless radial lighting, zero boxy pill sheen) */}
        <button
          type="button"
          onClick={onClick}
          disabled={disabled}
          aria-label={on ? t('Disconnect') : busy ? label : t('Connect')}
          aria-pressed={on}
          className={cn(
            'oryvex-core-btn group relative flex size-[154px] cursor-pointer select-none flex-col items-center justify-center gap-2 overflow-hidden rounded-full border-[1.5px] outline-none',
            'focus-visible:ring-2 focus-visible:ring-brand/80 disabled:cursor-not-allowed disabled:opacity-50',
            on
              ? 'border-[#A7F3D0]/70 bg-[radial-gradient(circle_at_50%_24%,#34D399_0%,#10B981_40%,#059669_76%,#064E3B_100%)] text-white shadow-[0_14px_38px_-8px_rgba(16,185,129,0.52),inset_0_1px_1.5px_rgba(255,255,255,0.42)]'
              : busy
                ? 'border-brand/65 bg-[radial-gradient(circle_at_50%_22%,#172540_0%,#0C1322_56%,#050810_100%)] text-slate-100 shadow-[0_12px_32px_-8px_color-mix(in_srgb,var(--brand)_32%,transparent),inset_0_1px_1px_rgba(255,255,255,0.16)]'
                : 'border-white/15 bg-[radial-gradient(circle_at_50%_22%,#161E2E_0%,#0A0E17_58%,#04060B_100%)] text-slate-100 shadow-[0_14px_34px_-12px_rgba(0,0,0,0.88),inset_0_1px_1px_rgba(255,255,255,0.14)] hover:border-brand/60'
          )}
        >
          {/* Seamless spherical top-rim radial glow (never boxy) */}
          <span
            aria-hidden="true"
            className={cn(
              'pointer-events-none absolute inset-0 rounded-full',
              on
                ? 'bg-[radial-gradient(circle_at_50%_0%,rgba(255,255,255,0.22)_0%,transparent_54%)]'
                : 'bg-[radial-gradient(circle_at_50%_0%,rgba(255,255,255,0.11)_0%,transparent_50%)]'
            )}
          />

          <span className="relative grid place-items-center transition-transform duration-200 group-hover:scale-105">
            {on ? (
              <ShieldCheck className="size-11 text-white drop-shadow-[0_2px_10px_rgba(255,255,255,0.35)]" strokeWidth={2.1} />
            ) : busy ? (
              <Shield className="size-11 text-brand drop-shadow-[0_0_14px_color-mix(in_srgb,var(--brand)_55%,transparent)]" strokeWidth={2.1} />
            ) : (
              <Power className="size-11 text-brand drop-shadow-[0_0_14px_color-mix(in_srgb,var(--brand)_45%,transparent)]" strokeWidth={2.2} />
            )}
          </span>
          <span className={cn('relative text-[13.5px] font-bold tracking-tight', on ? 'text-white' : 'text-slate-100')}>
            {label}
          </span>
        </button>
      </div>

      {/* Crisp localized status pill */}
      <span
        aria-hidden
        className={cn(
          'inline-flex items-center gap-2 rounded-full border px-4 py-1.5 text-[12px] font-bold transition-colors duration-300',
          on
            ? 'border-[#34D399]/40 bg-[#10B981]/14 text-[#A7F3D0]'
            : busy
              ? 'border-brand/40 bg-primary/14 text-brand'
              : 'border-white/10 bg-white/[0.04] text-slate-300'
        )}
      >
        <span
          className={cn(
            'size-2 rounded-full transition-colors duration-300',
            on ? 'bg-[#34D399] shadow-[0_0_8px_#34D399]' : busy ? 'bg-brand animate-pulse' : 'bg-slate-500'
          )}
        />
        {on ? t('Protected') : busy ? t('Connecting') : t('Ready')}
      </span>
    </div>
  )
}

function CompactOrbitalButton({
  state,
  label,
  disabled,
  onClick
}: {
  state: ConnectState
  label: string
  disabled: boolean
  onClick: () => void
}) {
  const on = state === 'on'
  const busy = state === 'busy'
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-label={on ? t('Disconnect') : busy ? label : t('Connect')}
      aria-pressed={on}
      className={cn(
        'oryvex-core-btn relative flex size-[156px] cursor-pointer select-none flex-col items-center justify-center gap-2 overflow-hidden rounded-full border-[1.5px] outline-none',
        'focus-visible:ring-2 focus-visible:ring-brand/80 disabled:cursor-not-allowed disabled:opacity-50',
        on
          ? 'border-[#A7F3D0]/70 bg-[radial-gradient(circle_at_50%_24%,#34D399_0%,#10B981_40%,#059669_76%,#064E3B_100%)] text-white shadow-[0_10px_30px_-8px_rgba(16,185,129,0.5)]'
          : busy
            ? 'border-brand/65 bg-[radial-gradient(circle_at_50%_22%,#172540_0%,#0C1322_56%,#050810_100%)] text-brand'
            : 'border-white/14 bg-[radial-gradient(circle_at_50%_22%,#161E2E_0%,#0A0E17_58%,#04060B_100%)] text-foreground hover:border-brand/60'
      )}
    >
      {on ? (
        <ShieldCheck className="size-10 text-white" strokeWidth={2.1} />
      ) : busy ? (
        <Shield className="size-10 text-brand" strokeWidth={2.1} />
      ) : (
        <Power className="size-10 text-brand" strokeWidth={2.2} />
      )}
      <span className="text-[13px] font-bold">{label}</span>
    </button>
  )
}
