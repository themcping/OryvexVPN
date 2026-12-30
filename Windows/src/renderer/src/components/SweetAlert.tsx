import { useEffect, useRef, useState } from 'react'
import { X, Wrench } from 'lucide-react'
import type { DiagnosticAlert, DiagnosticAlertActionId, DiagnosticAlertTone } from '../../../shared/types'
import { t } from '../i18n'

interface Props {
  alert?: DiagnosticAlert | null
  onDismiss?: () => void
  onClose?: () => void
  onAction: (actionId: DiagnosticAlertActionId) => void | Promise<void>
}

const PALETTES: Record<DiagnosticAlertTone, { accent: string; border: string; bg: string; btn: string; bar: string }> = {
  error: {
    accent: '#EF4444',
    border: 'border-[#EF4444]/35',
    bg: 'bg-[#EF4444]/12',
    btn: 'bg-[#EF4444] hover:bg-[#DC2626] text-white',
    bar: 'from-[#EF4444]/90 to-[#EF4444]/20'
  },
  warning: {
    accent: '#F59E0B',
    border: 'border-[#F59E0B]/35',
    bg: 'bg-[#F59E0B]/12',
    btn: 'bg-[#F59E0B] hover:bg-[#D97706] text-white',
    bar: 'from-[#F59E0B]/90 to-[#F59E0B]/20'
  },
  info: {
    accent: '#60A5FA',
    border: 'border-primary/40',
    bg: 'bg-primary/12',
    btn: 'bg-primary hover:opacity-90 text-white',
    bar: 'from-primary/90 to-primary/20'
  },
  success: {
    accent: '#22C55E',
    border: 'border-[#22C55E]/35',
    bg: 'bg-[#22C55E]/12',
    btn: 'bg-[#22C55E] hover:bg-[#16A34A] text-white',
    bar: 'from-[#22C55E]/90 to-[#22C55E]/20'
  }
}

export function SweetAlertBadge({ tone, size = 44 }: { tone: DiagnosticAlertTone; size?: number }) {
  const palette = PALETTES[tone] ?? PALETTES.info
  const stroke = palette.accent

  return (
    <div
      style={{ width: size, height: size }}
      className={`relative shrink-0 flex items-center justify-center rounded-[14px] border ${palette.border} ${palette.bg}`}
    >
      <span
        className="pointer-events-none absolute inset-0 rounded-[14px] opacity-35 animate-pulse"
        style={{ boxShadow: `inset 0 0 14px ${stroke}44` }}
      />
      <svg
        width={Math.round(size * 0.6)}
        height={Math.round(size * 0.6)}
        viewBox="0 0 28 28"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className="relative z-10"
      >
        <circle cx="14" cy="14" r="11.5" stroke={stroke} strokeOpacity="0.26" strokeWidth="1.5" />
        {tone === 'success' && (
          <>
            <circle cx="14" cy="14" r="9.5" stroke={stroke} strokeWidth="2" />
            <path d="M9.7 14.3L12.7 17.3L18.6 11.1" stroke={stroke} strokeWidth="2.3" strokeLinecap="round" strokeLinejoin="round" />
          </>
        )}
        {tone === 'error' && (
          <>
            <circle cx="14" cy="14" r="9.5" stroke={stroke} strokeWidth="2" />
            <path d="M10.5 10.5L17.5 17.5M17.5 10.5L10.5 17.5" stroke={stroke} strokeWidth="2.3" strokeLinecap="round" />
          </>
        )}
        {tone === 'warning' && (
          <>
            <path d="M14 5.2L22.6 20.5H5.4L14 5.2Z" stroke={stroke} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
            <path d="M14 11V15.2" stroke={stroke} strokeWidth="2.2" strokeLinecap="round" />
            <circle cx="14" cy="18.1" r="1.2" fill={stroke} />
          </>
        )}
        {tone === 'info' && (
          <>
            <circle cx="14" cy="14" r="9.5" stroke={stroke} strokeWidth="2" />
            <circle cx="14" cy="10.2" r="1.3" fill={stroke} />
            <path d="M14 13.5V18.4" stroke={stroke} strokeWidth="2.2" strokeLinecap="round" />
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
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  useEffect(() => {
    if (timerRef.current) {
      clearTimeout(timerRef.current)
      timerRef.current = null
    }
    if (alert) {
      setShown(alert)
      setClosing(false)
    } else if (shown) {
      setClosing(true)
      timerRef.current = setTimeout(() => {
        setShown(null)
        setClosing(false)
      }, 190)
    }
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current)
    }
  }, [alert])

  if (!shown) return null

  const tone: DiagnosticAlertTone = shown.tone ?? 'info'
  const palette = PALETTES[tone] ?? PALETTES.info
  const actions = shown.actions ?? []

  const runExit = (after: () => void) => {
    if (closing) return
    setClosing(true)
    timerRef.current = setTimeout(() => {
      setShown(null)
      setClosing(false)
      after()
    }, 190)
  }

  return (
    <div
      className={`fixed inset-0 z-50 flex items-end justify-end bg-[#05080F]/45 backdrop-blur-[2px] p-4 sm:p-5 ${
        closing ? 'oryvex-backdrop-exit' : 'oryvex-backdrop-enter'
      }`}
      onClick={() => runExit(dismiss)}
    >
      <div
        className={`relative w-full max-w-[400px] overflow-hidden rounded-2xl border ${palette.border} bg-[#111827] shadow-[0_24px_60px_rgba(0,0,0,0.68)] ${
          closing ? 'oryvex-sweet-exit' : 'oryvex-sweet-enter'
        }`}
        onClick={(e) => e.stopPropagation()}
      >
        <div className={`h-[3px] w-full bg-gradient-to-r ${palette.bar}`} />
        <div className="p-5">
          <div className="mb-3 flex items-center gap-3">
            <SweetAlertBadge tone={tone} size={42} />
            <h3 className="min-w-0 flex-1 text-[15.5px] font-bold leading-snug text-[#F8FAFC]">
              {t(shown.title, shown.vars)}
            </h3>
            <button
              type="button"
              onClick={() => runExit(dismiss)}
              className="flex size-8 shrink-0 cursor-pointer items-center justify-center rounded-full bg-[#162033] text-slate-400 transition-colors hover:bg-[#1E293B] hover:text-white"
              aria-label={t('Close')}
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <p className="mb-3.5 text-[13.5px] leading-relaxed text-[#CBD5E1]">{t(shown.message, shown.vars)}</p>

          {shown.detail && (
            <div className="mb-4 w-full rounded-xl border border-[#1E293B] bg-[#0B0F17] px-3 py-2 text-xs text-slate-400 font-mono break-all">
              {shown.detail}
            </div>
          )}

          <div className="flex w-full flex-wrap items-center gap-2">
            {actions.map((act) => (
              <button
                key={act.id}
                type="button"
                onClick={() => runExit(() => void onAction(act.id))}
                className={`flex flex-1 min-w-[120px] cursor-pointer items-center justify-center gap-2 rounded-xl px-3.5 py-2.5 text-[13px] font-semibold transition-all active:scale-95 ${
                  act.variant === 'secondary' || act.variant === 'ghost'
                    ? 'border border-[#1E293B] bg-[#162033] text-slate-200 hover:bg-[#1E293B]'
                    : palette.btn
                }`}
              >
                <Wrench className="h-3.5 w-3.5 shrink-0" />
                <span>{t(act.label, shown.vars)}</span>
              </button>
            ))}
            <button
              type="button"
              onClick={() => runExit(dismiss)}
              className="flex-1 min-w-[90px] cursor-pointer rounded-xl border border-[#1E293B] bg-[#162033] px-3.5 py-2.5 text-[13px] font-medium text-slate-200 hover:bg-[#1E293B] transition-all active:scale-95"
            >
              {t('Dismiss')}
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}

export const SweetAlertModal = SweetAlert
