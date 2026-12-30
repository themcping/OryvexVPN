import { Power, Shield, ShieldCheck, Loader2 } from 'lucide-react'
import { cn } from '@/lib/utils'
import { t } from '@/i18n'
import type { ButtonStyle } from '../../../shared/types'

export type ConnectState = 'off' | 'busy' | 'on'

/**
 * OryvexVPN flat Shield Power Control — dynamically adapts to ALL 20 OryvexVPN themes.
 * Flat Slate-Dark surfaces, solid theme primary/emerald accents, zero gradients, zero neon glow.
 */
export function ConnectButton({ look = 'dashboard', ...props }: { look?: ButtonStyle; state: ConnectState; label: string; disabled: boolean; onClick: () => void }) {
  return look === 'classic' ? <ShieldTileButton {...props} /> : <CommandPowerButton {...props} />
}

function CommandPowerButton({ state, label, disabled, onClick }: { state: ConnectState; label: string; disabled: boolean; onClick: () => void }) {
  const on = state === 'on'
  const busy = state === 'busy'
  return (
    <div
      className={cn(
        'relative flex shrink-0 items-center justify-center rounded-[28px] border p-2.5 transition-colors duration-200',
        on
          ? 'border-[#10B981]/50 bg-[#0B1720]'
          : busy
            ? 'border-primary/60 bg-[#0F172A]'
            : 'border-border bg-background'
      )}
    >
      <button
        onClick={onClick}
        disabled={disabled}
        aria-label={on ? t('Disconnect') : busy ? label : t('Connect')}
        aria-pressed={on}
        className={cn(
          'group relative flex h-40 w-44 cursor-pointer flex-col items-center justify-center gap-3 rounded-[22px] border outline-none transition-all duration-200',
          'focus-visible:ring-2 focus-visible:ring-ring active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50',
          on
            ? 'border-[#10B981] bg-[#10B981] text-white'
            : busy
              ? 'border-primary bg-muted text-brand'
              : 'border-border bg-card text-foreground hover:border-primary hover:bg-muted'
        )}
      >
        <span
          aria-hidden
          className={cn(
            'flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[10px] font-semibold tracking-wider uppercase',
            on
              ? 'bg-white/20 text-white'
              : busy
                ? 'bg-primary/20 text-brand'
                : 'bg-secondary text-muted-foreground'
          )}
        >
          <span
            className={cn(
              'size-1.5 rounded-full',
              on ? 'bg-white' : busy ? 'animate-pulse bg-brand' : 'bg-muted-foreground'
            )}
          />
          {on ? t('Protected') : busy ? t('Connecting') : t('Ready')}
        </span>

        <div
          className={cn(
            'flex size-14 items-center justify-center rounded-2xl transition-colors duration-200',
            on
              ? 'bg-white/15 text-white'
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

        <span className="text-xs font-semibold tracking-tight">{label}</span>
      </button>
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
        'group relative flex h-40 w-44 cursor-pointer flex-col items-center justify-center gap-3 rounded-3xl border-2 outline-none transition-all duration-200',
        'focus-visible:ring-2 focus-visible:ring-ring active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50',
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
