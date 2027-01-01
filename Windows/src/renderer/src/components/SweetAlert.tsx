import { useEffect, useRef, useState } from 'react'
import { Check, Copy, Globe, RefreshCw, ScrollText, Server, Shield, SlidersHorizontal, Wrench, X } from 'lucide-react'
import type { DiagnosticAlert, DiagnosticAlertActionId, DiagnosticAlertTone } from '../../../shared/types'
import { toast } from 'sonner'
import { t, toLocalizedDigits } from '../i18n'
import { errorMessage } from '../format'

interface Props {
  alert?: DiagnosticAlert | null
  onDismiss?: () => void
  onClose?: () => void
  onAction: (actionId: DiagnosticAlertActionId) => void | Promise<void>
}

const PALETTES: Record<
  DiagnosticAlertTone,
  {
    accent: string
    bg: string
    ring: string
    border: string
    topBar: string
    glow: string
    btn: string
  }
> = {
  error: {
    accent: '#EF4444',
    bg: 'bg-[#EF4444]/15',
    ring: 'ring-[#EF4444]/30',
    border: 'border-[#EF4444]/30',
    topBar: 'from-[#EF4444]/0 via-[#EF4444] to-[#EF4444]/0',
    glow: 'radial-gradient(ellipse 70% 45% at 50% 0%, rgba(239,68,68,0.16), transparent 72%)',
    btn: 'bg-[#EF4444] hover:bg-[#DC2626] text-white shadow-[0_6px_18px_-4px_rgba(239,68,68,0.45)]'
  },
  warning: {
    accent: '#F59E0B',
    bg: 'bg-[#F59E0B]/15',
    ring: 'ring-[#F59E0B]/30',
    border: 'border-[#F59E0B]/30',
    topBar: 'from-[#F59E0B]/0 via-[#F59E0B] to-[#F59E0B]/0',
    glow: 'radial-gradient(ellipse 70% 45% at 50% 0%, rgba(245,158,11,0.16), transparent 72%)',
    btn: 'bg-[#F59E0B] hover:bg-[#D97706] text-white shadow-[0_6px_18px_-4px_rgba(245,158,11,0.42)]'
  },
  info: {
    accent: '#60A5FA',
    bg: 'bg-primary/15',
    ring: 'ring-primary/35',
    border: 'border-primary/30',
    topBar: 'from-[#60A5FA]/0 via-[#60A5FA] to-[#60A5FA]/0',
    glow: 'radial-gradient(ellipse 70% 45% at 50% 0%, rgba(96,165,250,0.16), transparent 72%)',
    btn: 'bg-primary hover:opacity-92 text-white shadow-[0_6px_18px_-4px_rgba(37,99,235,0.45)]'
  },
  success: {
    accent: '#22C55E',
    bg: 'bg-[#22C55E]/15',
    ring: 'ring-[#22C55E]/30',
    border: 'border-[#22C55E]/30',
    topBar: 'from-[#22C55E]/0 via-[#22C55E] to-[#22C55E]/0',
    glow: 'radial-gradient(ellipse 70% 45% at 50% 0%, rgba(34,197,94,0.16), transparent 72%)',
    btn: 'bg-[#22C55E] hover:bg-[#16A34A] text-white shadow-[0_6px_18px_-4px_rgba(34,197,94,0.42)]'
  }
}

function ActionIcon({ id }: { id: DiagnosticAlertActionId }) {
  const cls = 'h-3.5 w-3.5 shrink-0'
  switch (id) {
    case 'retry-connect':
      return <RefreshCw className={cls} />
    case 'switch-system-proxy':
      return <Shield className={cls} />
    case 'open-warp-tools':
      return <Globe className={cls} />
    case 'open-servers':
      return <Server className={cls} />
    case 'open-settings':
      return <SlidersHorizontal className={cls} />
    case 'open-logs':
      return <ScrollText className={cls} />
    case 'dismiss':
      return <X className={cls} />
    default:
      return <Wrench className={cls} />
  }
}

/** Circular vector badge with optional spring pop & stroke-draw animation for SweetAlerts & Toasts. */
export function SweetAlertBadge({
  tone,
  size = 48,
  animated = false
}: {
  tone: DiagnosticAlertTone
  size?: number
  animated?: boolean
}) {
  const palette = PALETTES[tone] ?? PALETTES.info
  const stroke = palette.accent

  return (
    <div
      style={{ width: size, height: size }}
      className={`relative shrink-0 flex items-center justify-center rounded-full ring-1 ${palette.bg} ${palette.ring} ${
        animated ? 'oryvex-sweet-icon-pop' : ''
      }`}
    >
      {animated && (
        <span
          className="pointer-events-none absolute inset-0 rounded-full oryvex-sweet-ring"
          style={{ border: `1.5px solid ${stroke}` }}
        />
      )}
      <svg
        width={Math.round(size * 0.5)}
        height={Math.round(size * 0.5)}
        viewBox="0 0 24 24"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
      >
        {tone === 'success' && (
          <path
            d="M5.5 12.5L10 17L18.5 7.5"
            stroke={stroke}
            strokeWidth="2.5"
            strokeLinecap="round"
            strokeLinejoin="round"
            className={animated ? 'oryvex-sweet-draw' : undefined}
          />
        )}
        {tone === 'error' && (
          <>
            <path
              d="M7.5 7.5L16.5 16.5"
              stroke={stroke}
              strokeWidth="2.5"
              strokeLinecap="round"
              className={animated ? 'oryvex-sweet-draw' : undefined}
            />
            <path
              d="M16.5 7.5L7.5 16.5"
              stroke={stroke}
              strokeWidth="2.5"
              strokeLinecap="round"
              className={animated ? 'oryvex-sweet-draw-delayed' : undefined}
            />
          </>
        )}
        {tone === 'warning' && (
          <>
            <path
              d="M12 6.5V13.5"
              stroke={stroke}
              strokeWidth="2.5"
              strokeLinecap="round"
              className={animated ? 'oryvex-sweet-draw' : undefined}
            />
            <circle cx="12" cy="17.3" r="1.4" fill={stroke} />
          </>
        )}
        {tone === 'info' && (
          <>
            <circle cx="12" cy="7.2" r="1.4" fill={stroke} />
            <path
              d="M12 11V17.5"
              stroke={stroke}
              strokeWidth="2.5"
              strokeLinecap="round"
              className={animated ? 'oryvex-sweet-draw' : undefined}
            />
          </>
        )}
      </svg>
    </div>
  )
}

export function SweetAlert({ alert = null, onDismiss, onClose, onAction }: Props) {
  const dismiss = onDismiss ?? onClose ?? (() => undefined)
  const [shown, setShown] = useState<DiagnosticAlert | null>(alert)
  const [closing, setClosing] = useState(false)
  const [copied, setCopied] = useState(false)
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const copyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  useEffect(() => {
    if (timerRef.current) {
      clearTimeout(timerRef.current)
      timerRef.current = null
    }
    if (alert) {
      toast.dismiss()
      setShown(alert)
      setClosing(false)
      setCopied(false)
    } else if (shown) {
      setClosing(true)
      timerRef.current = setTimeout(() => {
        setShown(null)
        setClosing(false)
      }, 170)
    }
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current)
    }
  }, [alert])

  useEffect(() => {
    return () => {
      if (copyTimerRef.current) clearTimeout(copyTimerRef.current)
    }
  }, [])

  const runExit = (after: () => void) => {
    if (closing) return
    setClosing(true)
    timerRef.current = setTimeout(() => {
      setShown(null)
      setClosing(false)
      after()
    }, 170)
  }

  useEffect(() => {
    if (!shown) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault()
        runExit(dismiss)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [shown, closing])

  if (!shown) return null

  const tone: DiagnosticAlertTone = shown.tone ?? 'info'
  const palette = PALETTES[tone] ?? PALETTES.info
  const actions = shown.actions ?? []
  const detailText = shown.detail ? errorMessage(shown.detail) : ''

  const copyDetail = () => {
    if (!detailText) return
    void navigator.clipboard?.writeText(detailText)
    setCopied(true)
    if (copyTimerRef.current) clearTimeout(copyTimerRef.current)
    copyTimerRef.current = setTimeout(() => setCopied(false), 1800)
  }

  const primaryActions = actions.filter((a) => a.variant !== 'secondary' && a.variant !== 'ghost')
  const secondaryActions = actions.filter((a) => a.variant === 'secondary' || a.variant === 'ghost')

  return (
    <div
      role="dialog"
      aria-modal="true"
      className={`fixed inset-0 z-50 flex items-center justify-center bg-[#04070E]/68 backdrop-blur-[4px] p-4 ${
        closing ? 'oryvex-backdrop-exit' : 'oryvex-backdrop-enter'
      }`}
      onClick={() => runExit(dismiss)}
    >
      <div
        style={{ backgroundImage: palette.glow }}
        className={`relative w-full max-w-[392px] overflow-hidden rounded-[22px] border bg-[#111827] shadow-[0_24px_60px_rgba(0,0,0,0.68)] ${palette.border} ${
          closing ? 'oryvex-sweet-exit' : 'oryvex-sweet-enter'
        }`}
        onClick={(e) => e.stopPropagation()}
      >
        <div className={`h-[2px] w-full bg-gradient-to-r ${palette.topBar}`} />

        <button
          type="button"
          onClick={() => runExit(dismiss)}
          className="absolute top-3.5 end-3.5 flex size-7 cursor-pointer items-center justify-center rounded-full border border-[#1E293B] bg-[#162033]/85 text-slate-400 transition-colors hover:bg-[#1E293B] hover:text-white"
          aria-label={t('Close')}
        >
          <X className="h-3.5 w-3.5" />
        </button>

        <div className="flex flex-col items-center px-6 pt-7 pb-5 text-center">
          <SweetAlertBadge key={shown.timestamp} tone={tone} size={58} animated />

          <h3 className="mt-4 text-[16.5px] font-bold leading-snug text-[#F8FAFC]">
            {toLocalizedDigits(t(shown.title, shown.vars))}
          </h3>

          <p className="mt-2 text-[13.5px] leading-relaxed text-[#CBD5E1]">
            {toLocalizedDigits(t(shown.message, shown.vars))}
          </p>

          {detailText && (
            <div className="mt-4 w-full overflow-hidden rounded-xl border border-[#1E293B] bg-[#0B0F17]/95 text-start">
              <div className="flex items-center justify-between border-b border-[#1E293B]/80 px-3 py-1.5">
                <span className="text-[11px] font-medium text-slate-400">{t('Technical details')}</span>
                <button
                  type="button"
                  onClick={copyDetail}
                  className="inline-flex cursor-pointer items-center gap-1 rounded-md px-1.5 py-0.5 text-[11px] font-medium text-slate-300 transition-colors hover:bg-[#1E293B] hover:text-white"
                >
                  {copied ? (
                    <>
                      <Check className="h-3 w-3 text-[#22C55E]" />
                      <span className="text-[#22C55E]">{t('Copied')}</span>
                    </>
                  ) : (
                    <>
                      <Copy className="h-3 w-3" />
                      <span>{t('Copy')}</span>
                    </>
                  )}
                </button>
              </div>
              <div
                dir="ltr"
                className="max-h-28 overflow-y-auto px-3 py-2 font-mono text-[11.5px] leading-relaxed text-slate-300 select-text break-words"
              >
                {detailText}
              </div>
            </div>
          )}

          <div className="mt-5 flex w-full flex-col gap-2">
            {primaryActions.map((act) => (
              <button
                key={act.id}
                type="button"
                onClick={() => runExit(() => void onAction(act.id))}
                className={`flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-[13px] font-semibold transition-all active:scale-[0.98] ${palette.btn}`}
              >
                <ActionIcon id={act.id} />
                <span>{t(act.label, shown.vars)}</span>
              </button>
            ))}

            {secondaryActions.length > 0 && (
              <div className={secondaryActions.length === 2 ? 'grid grid-cols-2 gap-2' : 'flex flex-col gap-2'}>
                {secondaryActions.map((act) => (
                  <button
                    key={act.id}
                    type="button"
                    onClick={() => runExit(() => void onAction(act.id))}
                    className="flex w-full cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-[#1E293B] bg-[#162033] px-3 py-2.5 text-[12.5px] font-medium text-slate-200 transition-all hover:bg-[#1E293B] hover:text-white active:scale-[0.98]"
                  >
                    <ActionIcon id={act.id} />
                    <span className="truncate">{t(act.label, shown.vars)}</span>
                  </button>
                ))}
              </div>
            )}

            {actions.every((a) => a.id !== 'dismiss') && (
              <button
                type="button"
                onClick={() => runExit(dismiss)}
                className="mt-0.5 w-full cursor-pointer rounded-xl px-3.5 py-2 text-[12.5px] font-medium text-slate-400 transition-colors hover:bg-[#162033] hover:text-slate-200 active:scale-[0.98]"
              >
                {t('Dismiss')}
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}

export const SweetAlertModal = SweetAlert
