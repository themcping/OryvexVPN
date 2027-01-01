import { memo } from 'react'
import { Power, Shield, ShieldCheck } from 'lucide-react'
import { cn } from '@/lib/utils'
import { t } from '@/i18n'
import type { ButtonStyle } from '../../../shared/types'

export type ConnectState = 'off' | 'busy' | 'on'

/**
 * OryvexVPN Flagship Squircle Shield Connect Button — dynamically adapts to ALL 20 OryvexVPN themes.
 * Sculpted soft-squircle core inside a translucent outer frame with a smooth perimeter beam while connecting.
 * ZERO click effects (no press scale jump, no click ripple).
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
  return look === 'classic' ? <CompactSquircleButton {...props} /> : <SquircleShieldButton {...props} />
})

function SquircleShieldButton({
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
      {/* Outer sculpted squircle frame */}
      <div
        className={cn(
          'relative grid size-[180px] place-items-center rounded-[52px] border transition-colors duration-300',
          on
            ? 'border-[#34D399]/35 bg-[#10B981]/[0.08]'
            : busy
              ? 'border-primary/35 bg-primary/[0.06]'
              : 'border-slate-400/15 bg-white/[0.025]'
        )}
      >
        {/* Smooth perimeter beam tracing the rounded-rect border ONLY while connecting (0% GPU/CPU when idle or connected) */}
        {busy && (
          <svg
            className="pointer-events-none absolute -inset-[2px] size-[calc(100%+4px)]"
            viewBox="0 0 184 184"
            aria-hidden="true"
          >
            <rect
              x="2"
              y="2"
              width="180"
              height="180"
              rx="51"
              ry="51"
              className="oryvex-beam-rect"
            />
          </svg>
        )}

        {/* Inner sculpted squircle core — ZERO click ripple, ZERO active:scale jump */}
        <button
          type="button"
          onClick={onClick}
          disabled={disabled}
          aria-label={on ? t('Disconnect') : busy ? label : t('Connect')}
          aria-pressed={on}
          className={cn(
            'relative flex size-[152px] cursor-pointer select-none flex-col items-center justify-center gap-2.5 rounded-[42px] border-[1.5px] outline-none',
            'transition-[background,border-color,box-shadow,color] duration-300',
            'focus-visible:ring-2 focus-visible:ring-brand/80 disabled:cursor-not-allowed disabled:opacity-50',
            on
              ? 'border-[#A7F3D0]/65 bg-gradient-to-br from-[#10B981] via-[#059669] to-[#047857] text-white shadow-[0_20px_48px_rgba(16,185,129,0.34),inset_0_2px_2px_rgba(255,255,255,0.28),inset_0_-10px_20px_rgba(6,78,59,0.42)]'
              : busy
                ? 'border-brand/65 bg-gradient-to-b from-[#172542] via-[#0D172C] to-[#091020] text-[#E2E8F0] shadow-[0_18px_42px_rgba(0,0,0,0.52),inset_0_1.5px_2px_rgba(255,255,255,0.14)]'
                : 'border-white/12 bg-gradient-to-b from-[#1B2845] via-[#111B31] to-[#0B1222] text-[#E2E8F0] shadow-[0_18px_40px_rgba(0,0,0,0.52),inset_0_1.5px_1px_rgba(255,255,255,0.14),inset_0_-8px_18px_rgba(0,0,0,0.45)] hover:border-brand/55'
          )}
        >
          {on ? (
            <ShieldCheck className="size-11 text-white transition-colors duration-300" strokeWidth={2.1} />
          ) : busy ? (
            <Shield className="size-11 text-brand transition-colors duration-300" strokeWidth={2.1} />
          ) : (
            <Power className="size-11 text-brand transition-colors duration-300" strokeWidth={2.15} />
          )}
          <span className={cn('text-[13.5px] font-bold tracking-tight', on ? 'text-white' : 'text-[#E2E8F0]')}>
            {label}
          </span>
        </button>
      </div>

      {/* Crisp localized status pill */}
      <span
        aria-hidden
        className={cn(
          'inline-flex items-center gap-2 rounded-full border px-3.5 py-1.5 text-[12px] font-bold transition-colors duration-300',
          on
            ? 'border-[#34D399]/40 bg-[#10B981]/14 text-[#A7F3D0]'
            : busy
              ? 'border-brand/40 bg-primary/14 text-brand'
              : 'border-slate-400/15 bg-slate-400/[0.08] text-slate-300'
        )}
      >
        <span
          className={cn(
            'size-2 rounded-full transition-colors duration-300',
            on ? 'bg-[#34D399]' : busy ? 'bg-brand' : 'bg-slate-500'
          )}
        />
        {on ? t('Protected') : busy ? t('Connecting') : t('Ready')}
      </span>
    </div>
  )
}

function CompactSquircleButton({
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
        'relative flex size-[156px] cursor-pointer select-none flex-col items-center justify-center gap-2.5 rounded-[42px] border-[1.5px] outline-none',
        'transition-[background,border-color,box-shadow,color] duration-300',
        'focus-visible:ring-2 focus-visible:ring-brand/80 disabled:cursor-not-allowed disabled:opacity-50',
        on
          ? 'border-[#A7F3D0]/65 bg-gradient-to-br from-[#10B981] via-[#059669] to-[#047857] text-white shadow-[0_18px_42px_rgba(16,185,129,0.32)]'
          : busy
            ? 'border-brand/70 bg-gradient-to-b from-[#172542] via-[#0D172C] to-[#091020] text-brand'
            : 'border-white/12 bg-gradient-to-b from-[#1B2845] via-[#111B31] to-[#0B1222] text-foreground hover:border-brand/55'
      )}
    >
      {on ? (
        <ShieldCheck className="size-10 text-white" strokeWidth={2.1} />
      ) : busy ? (
        <Shield className="size-10 text-brand" strokeWidth={2.1} />
      ) : (
        <Power className="size-10 text-brand" strokeWidth={2.15} />
      )}
      <span className="text-[13px] font-bold">{label}</span>
    </button>
  )
}
