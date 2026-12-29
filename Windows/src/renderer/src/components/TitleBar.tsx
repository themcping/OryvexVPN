import { useState } from 'react'
import { Minus, Square, Copy, X } from 'lucide-react'
import logoUrl from '../assets/oryvex-logo-mark.svg'
import { t } from '../i18n'

interface Props {
  status: string
}

export function TitleBar({ status }: Props) {
  const [maximized, setMaximized] = useState(false)
  const dot =
    (status === 'connected' || status === 'running')
      ? 'bg-emerald-400 shadow-[0_0_8px_#34d399]'
      : (status === 'connecting' || status === 'reconnecting' || status === 'starting')
        ? 'bg-amber-400 animate-pulse'
        : 'bg-zinc-500'

  const toggleMax = async () => {
    const next = await window.bridge.winMaximize()
    setMaximized(next)
  }

  return (
    <header
      className="oryvex-titlebar flex h-10 shrink-0 items-center justify-between border-b border-[#26272E] bg-[#08080A] px-3 select-none"
      style={{ WebkitAppRegion: 'drag' } as any}
    >
      <div className="flex items-center gap-2.5">
        <img src={logoUrl} alt="OryvexVPN" className="h-5 w-5 rounded" />
        <span className="text-xs font-bold tracking-wide text-zinc-100">OryvexVPN</span>
        <span className="hidden sm:inline-flex items-center gap-1.5 rounded-full border border-[#26272E] bg-[#141418] px-2 py-0.5 text-[10px] text-zinc-300">
          <span className={`h-1.5 w-1.5 rounded-full ${dot}`} />
          {(status === 'connected' || status === 'running') ? t('Protected') : (status === 'connecting' || status === 'starting') ? t('Connecting') : t('Disconnected')}
        </span>
      </div>

      <div className="flex items-center gap-1" style={{ WebkitAppRegion: 'no-drag' } as any}>
        <button
          type="button"
          onClick={() => void window.bridge.winMinimize()}
          className="flex h-7 w-8 items-center justify-center rounded-md text-zinc-400 hover:bg-zinc-800 hover:text-zinc-100 transition-colors"
          aria-label="Minimize"
        >
          <Minus className="h-3.5 w-3.5" />
        </button>
        <button
          type="button"
          onClick={() => void toggleMax()}
          className="flex h-7 w-8 items-center justify-center rounded-md text-zinc-400 hover:bg-zinc-800 hover:text-zinc-100 transition-colors"
          aria-label="Maximize"
        >
          {maximized ? <Copy className="h-3 w-3" /> : <Square className="h-3 w-3" />}
        </button>
        <button
          type="button"
          onClick={() => void window.bridge.winClose()}
          className="flex h-7 w-8 items-center justify-center rounded-md text-zinc-400 hover:bg-red-600 hover:text-white transition-colors"
          aria-label="Close"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>
    </header>
  )
}
