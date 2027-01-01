import { memo } from 'react'
import { Power, Shield, ShieldCheck } from 'lucide-react'
import { cn } from '@/lib/utils'
import { t } from '@/i18n'
import type { ButtonStyle } from '../../../shared/types'

export type ConnectState = 'off' | 'busy' | 'on'

/**
 * OryvexVPN 60FPS Orbital Core Connect Button — pure GPU-composited (transform + opacity only).
 * Dynamically adapts to all 20 OryvexVPN themes with dual counter-rotating kinetic arcs while
 * connecting, a soft breathing emerald aura when protected, and crisp tactile spring feedback.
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
      <div className="relative grid size-[196px] place-items-center">
        {/* Ambient GPU aura: emerald breathe when connected, subtle theme halo when idle/busy */}
        <div
          aria-hidden="true"
          className={cn(
            'pointer-events-none absolute inset-2 rounded-full transition-opacity duration-500',
            on
              ? 'oryvex-aura-breathe bg-[radial-gradient(circle,rgba(16,185,129,0.28)_0%,rgba(16,185,129,0.06)_55%,transparent_75%)]'
              : busy
                ? 'oryvex-aura-breathe bg-[radial-gradient(circle,color-mix(in_srgb,var(--brand)_26%,transparent)_0%,transparent_72%)]'
                : 'opacity-60 bg-[radial-gradient(circle,color-mix(in_srgb,var(--brand)_12%,transparent)_0%,transparent_70%)]'
          )}
        />

        {/* Outer precision orbital track */}
        <div
          aria-hidden="true"
          className={cn(
            'pointer-events-none absolute inset-2.5 rounded-full border transition-colors duration-300',
            on
              ? 'border-[#34D399]/35 bg-[#10B981]/[0.06]'
              : busy
                ? 'border-brand/30 bg-primary/[0.05]'
                : 'border-white/[0.09] bg-white/[0.02]'
          )}
        />

        {/* 60FPS GPU-composited dual counter-rotating kinetic orbital rings (ONLY while connecting) */}
        {busy && (
          <>
            <svg
              aria-hidden="true"
              viewBox="0 0 196 196"
              className="oryvex-orbit-cw pointer-events-none absolute inset-0 size-full"
            >
              <defs>
                <linearGradient id="oryvex-arc-grad" x1="0%" y1="0%" x2="100%" y2="0%">
                  <stop offset="0%" stopColor="var(--brand)" stopOpacity="0" />
                  <stop offset="55%" stopColor="var(--brand)" stopOpacity="0.85" />
                  <stop offset="100%" stopColor="#FFFFFF" stopOpacity="0.95" />
                </linearGradient>
              </defs>
              <circle
                cx="98"
                cy="98"
                r="87"
                fill="none"
                stroke="url(#oryvex-arc-grad)"
                strokeWidth="3"
                strokeLinecap="round"
                strokeDasharray="150 400"
              />
            </svg>
            <svg
              aria-hidden="true"
              viewBox="0 0 196 196"
              className="oryvex-orbit-ccw pointer-events-none absolute inset-0 size-full"
            >
              <circle
                cx="98"
                cy="98"
                r="81"
                fill="none"
                stroke="var(--brand)"
                strokeOpacity="0.45"
                strokeWidth="1.75"
                strokeLinecap="round"
                strokeDasharray="48 160 22 280"
              />
            </svg>
          </>
        )}

        {/* Connected live precision ring */}
        {on && (
          <svg
            aria-hidden="true"
            viewBox="0 0 196 196"
            className="pointer-events-none absolute inset-0 size-full"
          >
            <circle
              cx="98"
              cy="98"
              r="87"
              fill="none"
              stroke="#34D399"
              strokeOpacity="0.55"
              strokeWidth="2.2"
            />
          </svg>
        )}

        {/* Sculpted obsidian-glass circular core with 60FPS GPU hover/press */}
        <button
          type="button"
          onClick={onClick}
          disabled={disabled}
          aria-label={on ? t('Disconnect') : busy ? label : t('Connect')}
          aria-pressed={on}
          className={cn(
            'oryvex-core-btn group relative flex size-[152px] cursor-pointer select-none flex-col items-center justify-center gap-2 rounded-full border-[1.5px] outline-none',
            'focus-visible:ring-2 focus-visible:ring-brand/80 disabled:cursor-not-allowed disabled:opacity-50',
            on
              ? 'border-[#A7F3D0]/70 bg-[radial-gradient(circle_at_50%_20%,#34D399_0%,#10B981_38%,#059669_75%,#065F46_100%)] text-white shadow-[0_12px_36px_-8px_rgba(16,185,129,0.55),inset_0_1px_1px_rgba(255,255,255,0.45)]'
              : busy
                ? 'border-brand/70 bg-[radial-gradient(circle_at_50%_18%,#1B2946_0%,#0E1526_55%,#070A12_100%)] text-slate-100 shadow-[0_10px_30px_-8px_color-mix(in_srgb,var(--brand)_35%,transparent),inset_0_1px_1px_rgba(255,255,255,0.14)]'
                : 'border-white/15 bg-[radial-gradient(circle_at_50%_18%,#182032_0%,#0C101A_58%,#06080D_100%)] text-slate-100 shadow-[0_14px_32px_-12px_rgba(0,0,0,0.85),inset_0_1px_1px_rgba(255,255,255,0.14)] hover:border-brand/60'
          )}
        >
          {/* Specular top rim sheen */}
          <span
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-6 top-2 h-8 rounded-full bg-gradient-to-b from-white/[0.16] to-transparent"
          />

          <span className="relative grid place-items-center transition-transform duration-200 group-hover:scale-105">
            {on ? (
              <ShieldCheck className="size-11 text-white drop-shadow-[0_2px_10px_rgba(255,255,255,0.35)]" strokeWidth={2.1} />
            ) : busy ? (
              <Shield className="size-11 text-brand drop-shadow-[0_0_12px_color-mix(in_srgb,var(--brand)_55%,transparent)]" strokeWidth={2.1} />
            ) : (
              <Power className="size-11 text-brand drop-shadow-[0_0_12px_color-mix(in_srgb,var(--brand)_45%,transparent)]" strokeWidth={2.2} />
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
        'oryvex-core-btn relative flex size-[156px] cursor-pointer select-none flex-col items-center justify-center gap-2 rounded-full border-[1.5px] outline-none',
        'focus-visible:ring-2 focus-visible:ring-brand/80 disabled:cursor-not-allowed disabled:opacity-50',
        on
          ? 'border-[#A7F3D0]/70 bg-[radial-gradient(circle_at_50%_20%,#34D399_0%,#10B981_40%,#059669_80%,#065F46_100%)] text-white shadow-[0_10px_30px_-8px_rgba(16,185,129,0.5)]'
          : busy
            ? 'border-brand/70 bg-[radial-gradient(circle_at_50%_18%,#1B2946_0%,#0E1526_55%,#070A12_100%)] text-brand'
            : 'border-white/14 bg-[radial-gradient(circle_at_50%_18%,#182032_0%,#0C101A_58%,#06080D_100%)] text-foreground hover:border-brand/60'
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
