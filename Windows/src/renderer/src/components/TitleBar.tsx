import { useEffect, useRef, useState } from 'react'
import { Check, ChevronDown, Globe, Minus, Square, Copy, X } from 'lucide-react'
import { OryvexLogo } from './common'
import { t, toLocalizedDigits, type Lang } from '../i18n'

interface Props {
  status: string
  healthOk?: boolean
  version?: string
  language?: Lang
  onLanguageChange?: (lang: Lang) => void
  onCloseRequest?: () => void
}

const LANG_OPTIONS: { code: Lang; short: string; label: string; fontClass: string; dir: 'ltr' | 'rtl' }[] = [
  { code: 'en', short: 'EN', label: 'English', fontClass: 'oryvex-lang-en', dir: 'ltr' },
  { code: 'fa', short: 'FA', label: 'فارسی', fontClass: 'oryvex-lang-fa', dir: 'rtl' },
  { code: 'ru', short: 'RU', label: 'Русский', fontClass: 'oryvex-lang-ru', dir: 'ltr' },
  { code: 'zh', short: '中文', label: '简体中文', fontClass: 'oryvex-lang-zh', dir: 'ltr' }
]

export function TitleBar({ status, healthOk, version, language = 'en', onLanguageChange, onCloseRequest }: Props) {
  const [maximized, setMaximized] = useState(false)
  const [langOpen, setLangOpen] = useState(false)
  const [langRendered, setLangRendered] = useState(false)
  const [langClosing, setLangClosing] = useState(false)
  const menuRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (langOpen) {
      setLangRendered(true)
      setLangClosing(false)
      return
    }
    if (!langRendered) return
    setLangClosing(true)
    const timer = setTimeout(() => {
      setLangRendered(false)
      setLangClosing(false)
    }, 150)
    return () => clearTimeout(timer)
  }, [langOpen, langRendered])

  const isOn = status === 'connected' || status === 'running'
  const isUnresponsive = isOn && healthOk === false
  const isStopping = status === 'stopping'
  const isBusy = status === 'connecting' || status === 'reconnecting' || status === 'starting' || isStopping
  const dot = isUnresponsive
    ? 'bg-amber-400'
    : isOn
      ? 'bg-emerald-500'
      : isBusy
        ? 'bg-amber-400 animate-pulse'
        : 'bg-slate-500'
  const statusLabel = isUnresponsive
    ? t('Server not responding')
    : isOn
      ? t('Protected')
      : isStopping
        ? t('Disconnecting…')
        : isBusy
          ? t('Connecting…')
          : t('Disconnected')

  const activeLang = LANG_OPTIONS.find((l) => l.code === language) ?? LANG_OPTIONS[0]

  useEffect(() => {
    if (!langOpen) return
    const onDown = (e: MouseEvent) => {
      if (!menuRef.current?.contains(e.target as Node)) setLangOpen(false)
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setLangOpen(false)
    }
    window.addEventListener('mousedown', onDown)
    window.addEventListener('keydown', onKey)
    return () => {
      window.removeEventListener('mousedown', onDown)
      window.removeEventListener('keydown', onKey)
    }
  }, [langOpen])

  const toggleMax = async () => {
    const next = await window.oryvex.winMaximize()
    setMaximized(next)
  }

  return (
    <header
      className="oryvex-titlebar flex h-11 shrink-0 items-center justify-between border-b border-[#1F1F26] bg-[#050507] px-3.5 select-none"
      style={{ WebkitAppRegion: 'drag' } as any}
    >
      <div className="flex min-w-0 items-center gap-2.5">
        <OryvexLogo className="h-6 w-6 shrink-0 rounded-md" />
        <span className="oryvex-lang-en text-xs font-bold tracking-wide text-slate-100 whitespace-nowrap" dir="ltr">
          OryvexVPN
        </span>
        {version && (
          <span
            className="rounded border border-[#1F1F26] bg-[#121217] px-1.5 py-0.5 font-mono text-[10px] text-slate-300 whitespace-nowrap"
            dir={language === 'fa' ? 'rtl' : 'ltr'}
          >
            {language === 'fa' ? `نسخه ${toLocalizedDigits(version)}` : `v${version}`}
          </span>
        )}
        <span className="hidden sm:inline-flex items-center gap-1.5 rounded-full border border-[#1F1F26] bg-[#0A0A0D] px-2.5 py-0.5 text-[11px] font-medium text-slate-200 whitespace-nowrap">
          <span className={`h-1.5 w-1.5 shrink-0 rounded-full ${dot}`} />
          <span>{statusLabel}</span>
        </span>
      </div>

      <div className="flex items-center gap-1" style={{ WebkitAppRegion: 'no-drag' } as any}>
        {onLanguageChange && (
          <div ref={menuRef} className="relative me-1.5">
            <button
              type="button"
              onClick={() => setLangOpen((o) => !o)}
              aria-label={t('Switch language')}
              title={t('Switch language')}
              aria-expanded={langOpen}
              className="flex h-7 cursor-pointer items-center gap-1.5 rounded-md border border-[#1F1F26] bg-[#0A0A0D] px-2 text-[11px] font-medium text-slate-200 hover:border-primary/50 hover:bg-[#121217] hover:text-white transition-colors"
            >
              <Globe className="h-3.5 w-3.5 shrink-0 text-brand" />
              <span className={activeLang.fontClass}>{activeLang.label}</span>
              <ChevronDown className={`h-3 w-3 shrink-0 text-slate-400 transition-transform ${langOpen ? 'rotate-180' : ''}`} />
            </button>
            {langRendered && (
              <div className={`${langClosing ? 'oryvex-popover-exit' : 'oryvex-popover-enter'} absolute end-0 top-8 z-50 min-w-[152px] rounded-xl border border-[#1F1F26] bg-[#0D0D12] p-1.5`}>
                {LANG_OPTIONS.map((opt) => {
                  const selected = opt.code === language
                  return (
                    <button
                      key={opt.code}
                      type="button"
                      lang={opt.code === 'zh' ? 'zh-CN' : opt.code}
                      onClick={() => {
                        setLangOpen(false)
                        if (opt.code !== language) onLanguageChange(opt.code)
                      }}
                      className={`flex w-full cursor-pointer items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 text-start text-xs transition-colors ${
                        selected
                          ? 'bg-primary/20 font-semibold text-white'
                          : 'text-slate-300 hover:bg-[#121217] hover:text-white'
                      }`}
                    >
                      <span dir={opt.dir} className={`${opt.fontClass} text-start`}>{opt.label}</span>
                      {selected && <Check className="h-3.5 w-3.5 shrink-0 text-brand" />}
                    </button>
                  )
                })}
              </div>
            )}
          </div>
        )}

        <button
          type="button"
          onClick={() => void window.oryvex.winMinimize()}
          className="flex h-7 w-8 cursor-pointer items-center justify-center rounded-md text-slate-400 hover:bg-[#121217] hover:text-slate-100 transition-colors"
          aria-label={t('Minimize')}
          title={t('Minimize')}
        >
          <Minus className="h-3.5 w-3.5" />
        </button>
        <button
          type="button"
          onClick={() => void toggleMax()}
          className="flex h-7 w-8 cursor-pointer items-center justify-center rounded-md text-slate-400 hover:bg-[#121217] hover:text-slate-100 transition-colors"
          aria-label={maximized ? t('Restore') : t('Maximize')}
          title={maximized ? t('Restore') : t('Maximize')}
        >
          {maximized ? <Copy className="h-3 w-3" /> : <Square className="h-3 w-3" />}
        </button>
        <button
          type="button"
          onClick={() => (onCloseRequest ? onCloseRequest() : void window.oryvex.winClose())}
          className="flex h-7 w-8 cursor-pointer items-center justify-center rounded-md text-slate-400 hover:bg-red-600 hover:text-white transition-colors"
          aria-label={t('Close')}
          title={t('Close')}
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>
    </header>
  )
}
