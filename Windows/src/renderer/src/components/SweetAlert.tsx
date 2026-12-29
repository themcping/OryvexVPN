import { useEffect, useState } from 'react'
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
    ring: 'border-red-500/40 bg-red-500/15 text-red-400',
    btn: 'bg-red-600 hover:bg-red-500 text-white'
  },
  warning: {
    ring: 'border-amber-500/40 bg-amber-500/15 text-amber-400',
    btn: 'bg-amber-600 hover:bg-amber-500 text-white'
  },
  info: {
    ring: 'border-blue-500/40 bg-blue-500/15 text-blue-400',
    btn: 'bg-blue-600 hover:bg-blue-500 text-white'
  },
  success: {
    ring: 'border-emerald-500/40 bg-emerald-500/15 text-emerald-400',
    btn: 'bg-emerald-600 hover:bg-emerald-500 text-white'
  }
}

export function SweetAlert({ alert = null, onDismiss, onClose, onAction }: Props) {
  const dismiss = onDismiss ?? onClose ?? (() => undefined)
  const [shown, setShown] = useState<DiagnosticAlert | null>(alert)
  const [closing, setClosing] = useState(false)

  useEffect(() => {
    if (alert) {
      setShown(alert)
      setClosing(false)
    } else if (shown) {
      setClosing(true)
      const timer = setTimeout(() => {
        setShown(null)
        setClosing(false)
      }, 180)
      return () => clearTimeout(timer)
    }
    return undefined
  }, [alert])

  if (!shown) return null

  const tone: DiagnosticAlertTone = shown.tone ?? 'info'
  const Icon = ICONS[tone] ?? Info
  const palette = COLORS[tone] ?? COLORS.info
  const actions = shown.actions ?? []

  const handleClose = () => {
    setClosing(true)
    setTimeout(() => dismiss(), 160)
  }

  const handleAct = (actionId: DiagnosticAlertActionId) => {
    setClosing(true)
    setTimeout(() => void onAction(actionId), 160)
  }

  return (
    <div
      className={`fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4 transition-opacity duration-200 ${
        closing ? 'opacity-0' : 'opacity-100'
      }`}
      onClick={handleClose}
    >
      <div
        className={`relative w-full max-w-md rounded-2xl border border-[#26272E] bg-[#0D0D10] p-6 shadow-2xl transition-all duration-200 ${
          closing ? 'scale-95 translate-y-2 opacity-0' : 'scale-100 translate-y-0 opacity-100 animate-in fade-in-0 zoom-in-95'
        }`}
        onClick={(e) => e.stopPropagation()}
      >
        <button
          type="button"
          onClick={handleClose}
          className="absolute top-4 end-4 rounded-lg p-1.5 text-zinc-400 hover:bg-zinc-800 hover:text-zinc-100 transition-colors"
          aria-label="Close"
        >
          <X className="h-4 w-4" />
        </button>

        <div className="flex flex-col items-center text-center">
          <div className={`mb-4 flex h-14 w-14 items-center justify-center rounded-full border ${palette.ring}`}>
            <Icon className="h-7 w-7" />
          </div>

          <h3 className="mb-2 text-lg font-bold text-zinc-100">{t(shown.title, shown.vars)}</h3>
          <p className="mb-3 text-sm leading-relaxed text-zinc-300">{t(shown.message, shown.vars)}</p>

          {shown.detail && (
            <div className="mb-5 w-full rounded-xl border border-[#26272E] bg-[#141418] px-3.5 py-2.5 text-xs text-zinc-400 font-mono break-all">
              {shown.detail}
            </div>
          )}

          <div className="flex w-full flex-wrap items-center justify-center gap-2.5">
            {actions.map((act) => (
              <button
                key={act.id}
                type="button"
                onClick={() => handleAct(act.id)}
                className={`flex flex-1 items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold transition-all active:scale-95 ${
                  act.variant === 'secondary' || act.variant === 'ghost'
                    ? 'border border-[#26272E] bg-[#141418] text-zinc-200 hover:bg-zinc-800'
                    : palette.btn
                }`}
              >
                <Wrench className="h-4 w-4" />
                <span>{t(act.label, shown.vars)}</span>
              </button>
            ))}
            <button
              type="button"
              onClick={handleClose}
              className="flex-1 rounded-xl border border-[#26272E] bg-[#141418] px-4 py-2.5 text-sm font-medium text-zinc-200 hover:bg-zinc-800 transition-all active:scale-95"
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
