import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { ArrowDownToLine, Loader2, Power, ShieldAlert, X } from 'lucide-react'
import { t } from '@/i18n'
import { cn } from '@/lib/utils'

interface CloseConfirmModalProps {
  open: boolean
  connected: boolean
  onCancel: () => void
  onMinimizeToTray: () => void
  onQuitCompletely: () => Promise<void>
}

/**
 * Custom animated close dialog for OryvexVPN Windows:
 * Lets the user choose between minimizing to the system tray or fully disconnecting
 * (restoring Windows system proxy & DNS) and exiting completely.
 */
export function CloseConfirmModal({
  open,
  connected,
  onCancel,
  onMinimizeToTray,
  onQuitCompletely
}: CloseConfirmModalProps) {
  const [mounted, setMounted] = useState(open)
  const [closing, setClosing] = useState(false)
  const [quitting, setQuitting] = useState(false)

  useEffect(() => {
    if (open) {
      setMounted(true)
      setClosing(false)
      setQuitting(false)
      return
    }
    if (!mounted) return
    setClosing(true)
    const timer = setTimeout(() => {
      setMounted(false)
      setClosing(false)
    }, 170)
    return () => clearTimeout(timer)
  }, [open, mounted])

  useEffect(() => {
    if (!open || quitting) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onCancel()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open, quitting, onCancel])

  if (!mounted) return null

  const handleFullQuit = async () => {
    if (quitting) return
    setQuitting(true)
    try {
      await onQuitCompletely()
    } catch {
      setQuitting(false)
    }
  }

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="oryvex-close-modal-title"
      className={cn(
        'fixed inset-0 z-[120] flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm',
        closing ? 'oryvex-backdrop-exit' : 'oryvex-backdrop-enter'
      )}
      onMouseDown={(e) => {
        if (e.target === e.currentTarget && !quitting) onCancel()
      }}
    >
      <div
        className={cn(
          'relative w-full max-w-[400px] overflow-hidden rounded-2xl border border-white/[0.10] bg-[#080B12] p-5 text-start shadow-[0_24px_64px_-16px_rgba(0,0,0,0.9)]',
          closing ? 'oryvex-modal-exit' : 'oryvex-modal-enter'
        )}
      >
        {/* Top subtle accent line */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-0 h-[2px] bg-gradient-to-r from-transparent via-brand/70 to-transparent"
        />

        <div className="mb-4 flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <span className="grid size-10 shrink-0 place-items-center rounded-xl border border-brand/30 bg-primary/15 text-brand">
              <ShieldAlert className="size-5" />
            </span>
            <div>
              <h2 id="oryvex-close-modal-title" className="text-[15px] font-bold text-white">
                {t('Close OryvexVPN')}
              </h2>
              <p className="mt-0.5 text-[11.5px] text-slate-400">
                {connected
                  ? t('VPN is currently active')
                  : t('Choose how you want to close the app')}
              </p>
            </div>
          </div>
          {!quitting && (
            <button
              type="button"
              onClick={onCancel}
              aria-label={t('Cancel')}
              className="grid size-7 cursor-pointer place-items-center rounded-lg text-slate-400 transition-colors hover:bg-white/[0.06] hover:text-white"
            >
              <X className="size-4" />
            </button>
          )}
        </div>

        <p className="mb-5 text-[12.5px] leading-relaxed text-slate-300">
          {t('You can keep OryvexVPN running quietly in the system tray, or completely disconnect, restore Windows proxy settings, and exit.')}
        </p>

        <div className="flex flex-col gap-2.5">
          <button
            type="button"
            disabled={quitting}
            onClick={onMinimizeToTray}
            className="flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl border border-brand/40 bg-primary/20 px-4 py-2.5 text-[13px] font-semibold text-white transition-colors hover:bg-primary/30 disabled:cursor-not-allowed disabled:opacity-50"
          >
            <ArrowDownToLine className="size-4 text-brand" />
            <span>{t('Minimize to system tray')}</span>
          </button>

          <button
            type="button"
            disabled={quitting}
            onClick={() => void handleFullQuit()}
            className="flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl border border-red-500/40 bg-red-600/18 px-4 py-2.5 text-[13px] font-semibold text-red-200 transition-colors hover:bg-red-600/30 hover:text-white disabled:cursor-not-allowed disabled:opacity-60"
          >
            {quitting ? (
              <>
                <Loader2 className="size-4 animate-spin text-red-300" />
                <span>{t('Disconnecting & restoring proxy…')}</span>
              </>
            ) : (
              <>
                <Power className="size-4 text-red-400" />
                <span>{t('Disconnect & exit completely')}</span>
              </>
            )}
          </button>

          <button
            type="button"
            disabled={quitting}
            onClick={onCancel}
            className="mt-0.5 flex w-full cursor-pointer items-center justify-center rounded-xl border border-white/[0.08] bg-white/[0.03] px-4 py-2 text-[12.5px] font-medium text-slate-300 transition-colors hover:bg-white/[0.07] hover:text-white disabled:cursor-not-allowed disabled:opacity-50"
          >
            {t('Cancel')}
          </button>
        </div>
      </div>
    </div>,
    document.body
  )
}
