import { useState } from 'react'
import { Minus, Square, Copy, X } from 'lucide-react'
import logoUrl from '../assets/oryvex-logo-mark.svg'
import { t } from '../i18n'

interface Props {
  status: string
  version?: string
}

export function TitleBar({ status, version }: Props) {
  const [maximized, setMaximized] = useState(false)
  const isOn = status === 'connected' || status === 'running'
  const isBusy = status === 'connecting' || status === 'reconnecting' || status === 'starting'
  const dot = isOn ? 'bg-emerald-500' : isBusy ? 'bg-amber-400 animate-pulse' : 'bg-slate-500'

  const toggleMax = async () => {
    const next = await window.oryvex.winMaximize()
    setMaximized(next)
  }

  return (
    <header
      className="oryvex-titlebar flex h-11 shrink-0 items-center justify-between border-b border-[#1E293B] bg-[#080C14] px-3.5 select-none"
      style={{ WebkitAppRegion: 'drag' } as any}
    >
      <div className="flex items-center gap-2.5">
        <img src={logoUrl} alt="OryvexVPN" className="h-6 w-6 rounded-md" />
        <span className="text-xs font-bold tracking-wide text-slate-100">OryvexVPN</span>
        {version && (
          <span className="rounded bg-[#162033] px-1.5 py-0.5 font-mono text-[10px] text-slate-400" dir="ltr">
            v{version}
          </span>
        )}
        <span className="hidden sm:inline-flex items-center gap-1.5 rounded-full border border-[#1E293B] bg-[#111827] px-2.5 py-0.5 text-[10px] font-medium text-slate-200">
          <span className={`h-1.5 w-1.5 rounded-full ${dot}`} />
          {isOn ? t('Protected') : isBusy ? t('Connecting') : t('Disconnected')}
        </span>
      </div>

      <div className="flex items-center gap-1" style={{ WebkitAppRegion: 'no-drag' } as any}>
        <button
          type="button"
          onClick={() => void window.oryvex.winMinimize()}
          className="flex h-7 w-8 items-center justify-center rounded-md text-slate-400 hover:bg-[#162033] hover:text-slate-100 transition-colors"
          aria-label="Minimize"
        >
          <Minus className="h-3.5 w-3.5" />
        </button>
        <button
          type="button"
          onClick={() => void toggleMax()}
          className="flex h-7 w-8 items-center justify-center rounded-md text-slate-400 hover:bg-[#162033] hover:text-slate-100 transition-colors"
          aria-label="Maximize"
        >
          {maximized ? <Copy className="h-3 w-3" /> : <Square className="h-3 w-3" />}
        </button>
        <button
          type="button"
          onClick={() => void window.oryvex.winClose()}
          className="flex h-7 w-8 items-center justify-center rounded-md text-slate-400 hover:bg-red-600 hover:text-white transition-colors"
          aria-label="Close"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>
    </header>
  )
}
