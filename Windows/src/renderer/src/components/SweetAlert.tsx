import { useEffect, useRef, useState } from 'react'
import { X, Wrench } from 'lucide-react'
import type { DiagnosticAlert, DiagnosticAlertActionId, DiagnosticAlertTone } from '../../../shared/types'
import { toast } from 'sonner'
import { t } from '../i18n'
import { errorMessage } from '../format'

interface Props {
  alert?: DiagnosticAlert | null
  onDismiss?: () => void
  onClose?: () => void
  onAction: (actionId: DiagnosticAlertActionId) => void | Promise<void>
}

const PALETTES: Record<DiagnosticAlertTone, { accent: string; bg: string; btn: string }> = {
  error: {
    accent: '#EF4444',
    bg: 'bg-[#EF4444]/14',
    btn: 'bg-[#EF4444] hover:bg-[#DC2626] text-white'
  },
  warning: {
    accent: '#F59E0B',
    bg: 'bg-[#F59E0B]/14',
    btn: 'bg-[#F59E0B] hover:bg-[#D97706] text-white'
  },
  info: {
    accent: '#60A5FA',
    bg: 'bg-primary/14',
    btn: 'bg-primary hover:opacity-90 text-white'
  },
  success: {
    accent: '#22C55E',
    bg: 'bg-[#22C55E]/14',
    btn: 'bg-[#22C55E] hover:bg-[#16A34A] text-white'
  }
}

/** Minimalist circular vector icon — no nested squares, borders, or pulsing halos. */
export function SweetAlertBadge({ tone, size = 48 }: { tone: DiagnosticAlertTone; size?: number }) {
  const palette = PALETTES[tone] ?? PALETTES.info
  const stroke = palette.accent

  return (
    <div
      style={{ width: size, height: size }}
      className={`shrink-0 flex items-center justify-center rounded-full ${palette.bg}`}
    >
      <svg
        width={Math.round(size * 0.52)}
        height={Math.round(size * 0.52)}
        viewBox="0 0 24 24"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
      >
        {tone === 'success' && (
          <path d="M5.5 12.5L10 17L18.5 7.5" stroke={stroke} strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
        )}
        {tone === 'error' && (
          <path d="M7.5 7.5L16.5 16.5M16.5 7.5L7.5 16.5" stroke={stroke} strokeWidth="2.4" strokeLinecap="round" />
        )}
        {tone === 'warning' && (
          <>
            <path d="M12 6.5V13.5" stroke={stroke} strokeWidth="2.4" strokeLinecap="round" />
            <circle cx="12" cy="17.2" r="1.35" fill={stroke} />
          </>
        )}
        {tone === 'info' && (
          <>
            <circle cx="12" cy="7.2" r="1.35" fill={stroke} />
            <path d="M12 11V17.5" stroke={stroke} strokeWidth="2.4" strokeLinecap="round" />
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
      toast.dismiss()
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
  const palette = PALETTES[tone] ?? PALETTES.info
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
      className={`fixed inset-0 z-50 flex items-center justify-center bg-[#05080F]/55 backdrop-blur-[2px] p-4 ${
        closing ? 'oryvex-backdrop-exit' : 'oryvex-backdrop-enter'
      }`}
      onClick={() => runExit(dismiss)}
    >
      <div
        className={`relative w-full max-w-[360px] overflow-hidden rounded-[22px] border border-[#1E293B] bg-[#111827] shadow-[0_20px_50px_rgba(0,0,0,0.6)] ${
          closing ? 'oryvex-sweet-exit' : 'oryvex-sweet-enter'
        }`}
        onClick={(e) => e.stopPropagation()}
      >
        <button
          type="button"
          onClick={() => runExit(dismiss)}
          className="absolute top-3.5 end-3.5 flex size-7 cursor-pointer items-center justify-center rounded-full bg-[#162033]/80 text-slate-400 transition-colors hover:bg-[#1E293B] hover:text-white"
          aria-label={t('Close')}
        >
          <X className="h-3.5 w-3.5" />
        </button>

        <div className="flex flex-col items-center px-6 pt-7 pb-5 text-center">
          <SweetAlertBadge tone={tone} size={52} />

          <h3 className="mt-4 text-[16px] font-bold leading-snug text-[#F8FAFC]">
            {t(shown.title, shown.vars)}
          </h3>

          <p className="mt-2 text-[13.5px] leading-relaxed text-[#CBD5E1]">
            {t(shown.message, shown.vars)}
          </p>

          {shown.detail && (
            <div dir="auto" className="mt-3.5 w-full rounded-xl border border-[#1E293B] bg-[#0B0F17] px-3 py-2 text-start text-xs text-slate-300 leading-relaxed break-words">
              {errorMessage(shown.detail)}
            </div>
          )}

          <div className="mt-5 flex w-full flex-col gap-2">
            {actions.map((act) => (
              <button
                key={act.id}
                type="button"
                onClick={() => runExit(() => void onAction(act.id))}
                className={`flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl px-3.5 py-2.5 text-[13px] font-semibold transition-all active:scale-95 ${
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
              className="w-full cursor-pointer rounded-xl border border-[#1E293B] bg-[#162033] px-3.5 py-2.5 text-[13px] font-medium text-slate-300 hover:bg-[#1E293B] transition-all active:scale-95"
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
