import { Power, Shield, ShieldCheck, Loader2 } from 'lucide-react'
import { cn } from '@/lib/utils'
import { t } from '@/i18n'
import type { ButtonStyle } from '../../../shared/types'

export type ConnectState = 'off' | 'busy' | 'on'

/**
 * OryvexVPN Circular Orbital Power Core — dynamically adapts to ALL 20 OryvexVPN themes.
 * Clean matte Slate-Dark concentric rings, solid theme primary / emerald accents, zero neon glow.
 */
export function ConnectButton({ look = 'dashboard', ...props }: { look?: ButtonStyle; state: ConnectState; label: string; disabled: boolean; onClick: () => void }) {
  return look === 'classic' ? <ShieldTileButton {...props} /> : <CommandPowerButton {...props} />
}

function CommandPowerButton({ state, label, disabled, onClick }: { state: ConnectState; label: string; disabled: boolean; onClick: () => void }) {
  const on = state === 'on'
  const busy = state === 'busy'
  return (
    <div className="flex shrink-0 flex-col items-center gap-3">
      <div
        className={cn(
          'relative flex size-44 items-center justify-center rounded-full border-2 p-3 transition-all duration-200',
          on
            ? 'border-[#10B981]/60 bg-[#0B1720]'
            : busy
              ? 'border-primary/70 bg-[#0F172A]'
              : 'border-border bg-background hover:border-primary/50'
        )}
      >
        {busy && (
          <svg className="pointer-events-none absolute inset-0 size-full animate-spin" viewBox="0 0 176 176">
            <circle
              cx="88"
              cy="88"
              r="85"
              fill="none"
              stroke="currentColor"
              strokeWidth="3"
              strokeLinecap="round"
              strokeDasharray="110 430"
              className="text-primary"
            />
          </svg>
        )}
        <button
          onClick={onClick}
          disabled={disabled}
          aria-label={on ? t('Disconnect') : busy ? label : t('Connect')}
          aria-pressed={on}
          className={cn(
            'group relative flex size-full cursor-pointer flex-col items-center justify-center gap-2 rounded-full border outline-none transition-all duration-200',
            'focus-visible:ring-2 focus-visible:ring-ring active:scale-[0.96] disabled:cursor-not-allowed disabled:opacity-50',
            on
              ? 'border-[#10B981] bg-[#10B981] text-white'
              : busy
                ? 'border-primary/60 bg-card text-brand'
                : 'border-border bg-card text-foreground hover:border-primary hover:bg-muted'
          )}
        >
          <div
            className={cn(
              'flex size-14 items-center justify-center rounded-full transition-colors duration-200',
              on
                ? 'bg-white/20 text-white'
                : busy
                  ? 'bg-primary/20 text-brand'
                  : 'bg-primary text-white group-hover:opacity-90'
            )}
          >
            {busy ? (
              <Loader2 className="size-7 animate-spin" strokeWidth={2.25} />
            ) : on ? (
              <ShieldCheck className="size-8" strokeWidth={2.1} />
            ) : (
              <Power className="size-7" strokeWidth={2.25} />
            )}
          </div>
          <span className="text-xs font-bold tracking-tight">{label}</span>
        </button>
      </div>

      <span
        aria-hidden
        className={cn(
          'flex items-center gap-1.5 rounded-full border px-3 py-1 text-[10.5px] font-semibold tracking-wider uppercase',
          on
            ? 'border-[#10B981]/40 bg-[#10B981]/15 text-[#34D399]'
            : busy
              ? 'border-primary/40 bg-primary/15 text-brand'
              : 'border-border bg-card text-muted-foreground'
        )}
      >
        <span
          className={cn(
            'size-1.5 rounded-full',
            on ? 'bg-[#34D399]' : busy ? 'animate-pulse bg-brand' : 'bg-muted-foreground'
          )}
        />
        {on ? t('Protected') : busy ? t('Connecting') : t('Ready')}
      </span>
    </div>
  )
}

function ShieldTileButton({ state, label, disabled, onClick }: { state: ConnectState; label: string; disabled: boolean; onClick: () => void }) {
  const on = state === 'on'
  const busy = state === 'busy'
  return (
    <button
      onClick={onClick}
      disabled={disabled}
      aria-label={on ? t('Disconnect') : busy ? label : t('Connect')}
      aria-pressed={on}
      className={cn(
        'group relative flex size-44 cursor-pointer flex-col items-center justify-center gap-3 rounded-full border-2 outline-none transition-all duration-200',
        'focus-visible:ring-2 focus-visible:ring-ring active:scale-[0.96] disabled:cursor-not-allowed disabled:opacity-50',
        on
          ? 'border-primary bg-primary text-white'
          : busy
            ? 'border-primary bg-muted text-brand'
            : 'border-border bg-card text-foreground hover:border-primary hover:bg-muted'
      )}
    >
      {busy ? (
        <Loader2 className="size-10 animate-spin" strokeWidth={2.2} />
      ) : on ? (
        <ShieldCheck className="size-10" strokeWidth={2} />
      ) : (
        <Shield className="size-10 text-primary" strokeWidth={2} />
      )}
      <span className="text-xs font-semibold">{label}</span>
    </button>
  )
}
