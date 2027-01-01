// Asks once, shortly after OryvexVPN opens, whether the user wants to follow the Telegram channel
// for news and updates. Redesigned obsidian-glass modal with smooth coordinated IN & OUT animation.
import { useCallback, useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { ArrowUpRight, BellRing, Send, ShieldCheck, Sparkles, X } from 'lucide-react'
import { t } from '@/i18n'
import { cn } from '@/lib/utils'

export const TELEGRAM_CHANNEL = 'https://t.me/oryvexprojects'
const ASKED = 'oryvex.telegramAsked'
const DELAY_MS = 8_000

export function getTelegramChannel(): string {
  try {
    const v = localStorage.getItem('oryvex.mirror.telegramUrl')?.trim()
    if (v && /^https?:\/\//i.test(v)) return v
  } catch {
    // ignore
  }
  return TELEGRAM_CHANNEL
}

export function openTelegram(): void {
  window.open(getTelegramChannel(), '_blank')
}

export function TelegramInvite() {
  const [open, setOpen] = useState(false)
  const [mounted, setMounted] = useState(false)
  const [closing, setClosing] = useState(false)

  useEffect(() => {
    if (localStorage.getItem(ASKED)) return
    const timer = window.setTimeout(() => setOpen(true), DELAY_MS)
    return () => window.clearTimeout(timer)
  }, [])

  useEffect(() => {
    if (open) {
      setMounted(true)
      setClosing(false)
      return
    }
    if (!mounted) return
    setClosing(true)
    const timer = window.setTimeout(() => {
      setMounted(false)
      setClosing(false)
    }, 180)
    return () => window.clearTimeout(timer)
  }, [open, mounted])

  const close = useCallback(() => {
    localStorage.setItem(ASKED, '1')
    setOpen(false)
  }, [])

  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') close()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open, close])

  if (!mounted || typeof document === 'undefined') return null

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="oryvex-telegram-title"
      className={cn(
        'fixed inset-0 z-[115] flex items-center justify-center bg-black/75 p-4 backdrop-blur-md',
        closing ? 'oryvex-backdrop-exit' : 'oryvex-backdrop-enter'
      )}
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) close()
      }}
    >
      <div
        className={cn(
          'relative w-full max-w-[430px] overflow-hidden rounded-3xl border border-white/[0.11] bg-[#090D16] shadow-[0_28px_80px_-20px_rgba(0,0,0,0.92)]',
          closing ? 'oryvex-modal-exit' : 'oryvex-modal-enter'
        )}
      >
        {/* Top ambient Telegram sky aura */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 -top-24 h-56"
          style={{
            background:
              'radial-gradient(ellipse 72% 65% at 50% 25%, rgba(42, 171, 238, 0.28) 0%, rgba(34, 158, 217, 0.08) 52%, transparent 100%)'
          }}
        />
        {/* Crisp top hairline highlight */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-0 h-[1.5px] bg-gradient-to-r from-transparent via-[#2AABEE]/80 to-transparent"
        />

        {/* Close button */}
        <button
          type="button"
          onClick={close}
          aria-label={t('Not now')}
          className="absolute end-3.5 top-3.5 z-10 grid size-8 cursor-pointer place-items-center rounded-xl border border-white/[0.08] bg-white/[0.04] text-slate-400 transition-colors hover:bg-white/[0.10] hover:text-white"
        >
          <X className="size-4" />
        </button>

        <div className="relative flex flex-col items-center px-6 pt-8 pb-6 text-center">
          {/* Layered Telegram emblem */}
          <div className="relative mb-5">
            <div
              aria-hidden="true"
              className="absolute -inset-2 rounded-[26px] bg-gradient-to-br from-[#2AABEE]/30 to-[#229ED9]/5 blur-md"
            />
            <div className="relative grid size-16 place-items-center rounded-[20px] border border-[#2AABEE]/45 bg-gradient-to-br from-[#2AABEE] to-[#1D8CC4] text-white shadow-[0_12px_30px_-8px_rgba(42,171,238,0.65)]">
              <Send className="size-7 -translate-x-[1px] translate-y-[1px]" />
            </div>
            <span className="absolute -bottom-1 -end-1 grid size-6 place-items-center rounded-full border-2 border-[#090D16] bg-emerald-500 text-white">
              <Sparkles className="size-3" />
            </span>
          </div>

          <span className="mb-2 inline-flex items-center gap-1.5 rounded-full border border-[#2AABEE]/30 bg-[#2AABEE]/10 px-3 py-0.5 text-[11px] font-semibold tracking-wide text-[#5CC6FA]">
            <BellRing className="size-3" />
            {t('Telegram channel')}
          </span>

          <h2 id="oryvex-telegram-title" className="text-lg font-bold tracking-tight text-white">
            {t('Follow OryvexVPN on Telegram')}
          </h2>

          <p className="mt-2 max-w-[340px] text-[13px] leading-relaxed text-slate-400">
            {t('News, new versions, and new ways through the filtering reach the channel first.')}
          </p>

          {/* Handle card */}
          <button
            type="button"
            onClick={() => {
              openTelegram()
              close()
            }}
            dir="ltr"
            className="group mt-5 flex w-full cursor-pointer items-center justify-between gap-3 rounded-2xl border border-white/[0.09] bg-white/[0.03] px-4 py-3 text-start transition-all hover:border-[#2AABEE]/45 hover:bg-[#2AABEE]/[0.08]"
          >
            <div className="flex min-w-0 items-center gap-3">
              <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-[#2AABEE]/15 text-[#38B6F6]">
                <ShieldCheck className="size-4.5" />
              </span>
              <div className="min-w-0">
                <div className="truncate font-mono text-[13px] font-semibold text-white">@oryvexprojects</div>
                <div className="truncate font-mono text-[11px] text-slate-400">t.me/oryvexprojects</div>
              </div>
            </div>
            <ArrowUpRight className="size-4 shrink-0 text-slate-400 transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-[#5CC6FA]" />
          </button>

          {/* Actions */}
          <div className="mt-5 flex w-full flex-col-reverse gap-2.5 sm:flex-row">
            <button
              type="button"
              onClick={close}
              className="flex h-11 flex-1 cursor-pointer items-center justify-center rounded-xl border border-white/[0.09] bg-white/[0.03] px-4 text-[13px] font-medium text-slate-300 transition-colors hover:bg-white/[0.08] hover:text-white"
            >
              {t('Not now')}
            </button>
            <button
              type="button"
              onClick={() => {
                openTelegram()
                close()
              }}
              className="flex h-11 flex-[1.35] cursor-pointer items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#2AABEE] to-[#1D8CC4] px-4 text-[13px] font-semibold text-white shadow-[0_10px_24px_-8px_rgba(42,171,238,0.6)] transition-all hover:brightness-110 active:scale-[0.98]"
            >
              <Send className="size-4" />
              <span>{t('Join the channel')}</span>
            </button>
          </div>
        </div>
      </div>
    </div>,
    document.body
  )
}
