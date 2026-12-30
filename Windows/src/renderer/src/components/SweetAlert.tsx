import { useEffect, useRef, useState } from 'react'
import { AlertTriangle, CheckCircle2, Info, ShieldAlert, X, Wrench } from 'lucide-react'
import type { DiagnosticAlert, DiagnosticAlertActionId, DiagnosticAlertTone } from '../../../shared/types'
import { t } from '../i18n'

interface Props {
  alert?: DiagnosticAlert | null
  onDismiss?: () => void
  onClose?: () => void
  onAction: (actionId: DiagnosticAlertActionId) => void | Promise<void>
}

const ICONS: Record<DiagnosticAlertTone, typeof Info> = {
  error: ShieldAlert,
  warning: AlertTriangle,
  info: Info,
  success: CheckCircle2
}

const COLORS: Record<DiagnosticAlertTone, { ring: string; btn: string }> = {
  error: {
    ring: 'border-[#EF4444]/40 bg-[#EF4444]/15 text-[#F87171]',
    btn: 'bg-[#EF4444] hover:bg-[#DC2626] text-white'
  },
  warning: {
    ring: 'border-[#F59E0B]/40 bg-[#F59E0B]/15 text-[#FBBF24]',
    btn: 'bg-[#F59E0B] hover:bg-[#D97706] text-white'
  },
  info: {
    ring: 'border-primary/40 bg-primary/15 text-brand',
    btn: 'bg-primary hover:opacity-90 text-white'
  },
  success: {
    ring: 'border-[#22C55E]/40 bg-[#22C55E]/15 text-[#4ADE80]',
    btn: 'bg-[#22C55E] hover:bg-[#16A34A] text-white'
  }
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
      }, 170)
    }
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current)
    }
  }, [alert])

  if (!shown) return null

  const tone: DiagnosticAlertTone = shown.tone ?? 'info'
  const Icon = ICONS[tone] ?? Info
  const palette = COLORS[tone] ?? COLORS.info
  const actions = shown.actions ?? []

  const runExit = (after: () => void) => {
    if (closing) return
    setClosing(true)
    timerRef.current = setTimeout(() => {
      setShown(null)
      setClosing(false)
      after()
    }, 170)
  }

  return (
    <div
      className={`fixed inset-0 z-50 flex items-center justify-center bg-[#05080F]/75 backdrop-blur-sm p-4 ${
        closing ? 'oryvex-backdrop-exit' : 'oryvex-backdrop-enter'
      }`}
      onClick={() => runExit(dismiss)}
    >
      <div
        className={`relative w-full max-w-md rounded-2xl border border-[#1E293B] bg-[#111827] p-6 shadow-[0_24px_60px_rgba(0,0,0,0.65)] ${
          closing ? 'oryvex-modal-exit' : 'oryvex-modal-enter'
        }`}
        onClick={(e) => e.stopPropagation()}
      >
        <button
          type="button"
          onClick={() => runExit(dismiss)}
          className="absolute top-4 end-4 flex size-8 cursor-pointer items-center justify-center rounded-lg text-slate-400 transition-colors hover:bg-[#162033] hover:text-white"
          aria-label={t('Close')}
        >
          <X className="h-4 w-4" />
        </button>

        <div className="flex flex-col items-center text-center">
          <div className={`mb-4 flex h-14 w-14 items-center justify-center rounded-2xl border ${palette.ring}`}>
            <Icon className="h-7 w-7" />
          </div>

          <h3 className="mb-2 text-lg font-bold text-[#F8FAFC]">{t(shown.title, shown.vars)}</h3>
          <p className="mb-3 text-sm leading-relaxed text-[#CBD5E1]">{t(shown.message, shown.vars)}</p>

          {shown.detail && (
            <div className="mb-5 w-full rounded-xl border border-[#1E293B] bg-[#0B0F17] px-3.5 py-2.5 text-xs text-slate-400 font-mono break-all">
              {shown.detail}
            </div>
          )}

          <div className="flex w-full flex-wrap items-center justify-center gap-2.5">
            {actions.map((act) => (
              <button
                key={act.id}
                type="button"
                onClick={() => runExit(() => void onAction(act.id))}
                className={`flex flex-1 cursor-pointer items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold transition-all active:scale-95 ${
                  act.variant === 'secondary' || act.variant === 'ghost'
                    ? 'border border-[#1E293B] bg-[#162033] text-slate-200 hover:bg-[#1E293B]'
                    : palette.btn
                }`}
              >
                <Wrench className="h-4 w-4" />
                <span>{t(act.label, shown.vars)}</span>
              </button>
            ))}
            <button
              type="button"
              onClick={() => runExit(dismiss)}
              className="flex-1 cursor-pointer rounded-xl border border-[#1E293B] bg-[#162033] px-4 py-2.5 text-sm font-medium text-slate-200 hover:bg-[#1E293B] transition-all active:scale-95"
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
