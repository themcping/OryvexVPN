import { TitleBar } from './components/TitleBar'
import { getOryvexTheme } from '../../shared/themes'
import { useCallback, useEffect, useRef, useState, type ReactElement, type ReactNode } from 'react'
import { ArrowDown, ArrowUp, Download, Sliders, Zap } from 'lucide-react'
import { Planet, PlugsConnected, WifiHigh, ShieldCheck, SlidersHorizontal, SquaresFour, TerminalWindow, Wrench, type Icon as PhosphorIcon } from '@phosphor-icons/react'
import { toast } from 'sonner'
import type { AppState, CoreStatus, DiagnosticAlert, DiagnosticAlertActionId, LogLine, TrafficStats, UpdateStatus } from '../../shared/types'
import { errorMessage, speed } from './format'
import { cn } from '@/lib/utils'
import { setLanguage, t } from './i18n'
import { Flag, StatusDot, WarpMark, warpLocation, type Tone } from '@/components/common'
import { hopName } from '@/components/Ways'
import { Toaster } from '@/components/ui/misc'
import { TelegramInvite } from '@/components/TelegramInvite'
import { SweetAlertModal } from '@/components/SweetAlert'
import { MarkdownNotes } from '@/components/MarkdownNotes'
import { Button } from '@/components/ui/button'
import { Progress } from '@/components/ui/progress'
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip'
import { Home } from './pages/Home'
import { Servers } from './pages/Servers'
import { Free } from './pages/Free'
import { Apps } from './pages/Apps'
import { Logs } from './pages/Logs'
import { Tools } from './pages/Tools'
import { RemoteSharePage } from './pages/RemoteShare'
import { SettingsPage } from './pages/Settings'

export const api = window.oryvex

export type Page = 'home' | 'free' | 'servers' | 'apps' | 'share' | 'tools' | 'logs' | 'settings'

export interface PageProps {
  state: AppState
  status: CoreStatus
  stats?: TrafficStats
  logs: LogLine[]
  update: UpdateStatus
  /** Runs an action; shows its error, or the success message if given, as a toast. */
  run: <T>(fn: () => Promise<T>, success?: (r: T) => string | undefined) => Promise<void>
  /** Opens a page; `tab` picks one of its tabs (the Logs page: "apps"). */
  go: (page: Page, tab?: string) => void
  /** The tab the page was opened on, if any. */
  tab?: string
}

/** OryvexVPN Top Navigation pages (including dedicated LAN / Hotspot sharing section). */
const NAV: { id: Page; label: string; icon: PhosphorIcon }[] = [
  { id: 'home', label: 'Home', icon: ShieldCheck },
  { id: 'free', label: 'Connections', icon: PlugsConnected },
  { id: 'servers', label: 'Nodes', icon: Planet },
  { id: 'apps', label: 'App Routing', icon: SquaresFour },
  { id: 'share', label: 'LAN / Hotspot', icon: WifiHigh },
  { id: 'tools', label: 'Toolkit', icon: Wrench },
  { id: 'logs', label: 'Activity', icon: TerminalWindow },
  { id: 'settings', label: 'Settings', icon: SlidersHorizontal }
]

export function connectionSummary(status: CoreStatus): {
  tone: Tone
  label: string
} {
  if (status.state === 'running') {
    if (status.health?.server?.ok === false) return { tone: 'warning', label: t('Server not responding') }
    return { tone: 'success', label: t('Protected') }
  }
  if (status.state === 'starting') return { tone: 'primary', label: t('Connecting…') }
  if (status.state === 'stopping') return { tone: 'primary', label: t('Disconnecting…') }
  return { tone: 'muted', label: t('Not connected') }
}

function SideTip({ show, label, children }: { show: boolean; label: ReactNode; children: ReactElement }) {
  if (!show) return children
  return (
    <Tooltip>
      <TooltipTrigger asChild>{children}</TooltipTrigger>
      <TooltipContent side="bottom">{label}</TooltipContent>
    </Tooltip>
  )
}

function errorToast(openLogs: () => void) {
  return { duration: 8000, closeButton: true, action: { label: t('Logs'), onClick: openLogs } }
}

export function App() {
  const [page, setPage] = useState<Page>('home')
  const [visitedPages, setVisitedPages] = useState<Page[]>(['home'])
  const [tab, setTab] = useState<string>()
  const pageRef = useRef(page)
  pageRef.current = page
  const [state, setState] = useState<AppState>()
  const [status, setStatus] = useState<CoreStatus>({ state: 'stopped' })
  const [stats, setStats] = useState<TrafficStats>()
  const [logs, setLogs] = useState<LogLine[]>([])
  const [alertQueue, setAlertQueue] = useState<DiagnosticAlert[]>([])
  const lastAlertAtRef = useRef(0)
  const [showReleaseNotes, setShowReleaseNotes] = useState(false)
  const [update, setUpdate] = useState<UpdateStatus>({
    state: 'idle',
    current: ''
  })

  useEffect(() => {
    void api.getState().then(setState)
    void api.getStatus().then(setStatus)
    void api.getLogs().then(setLogs)
    void api.getUpdate().then(setUpdate)
    const offs = [
      api.onState(setState),
      api.onStatus((s) => {
        setStatus(s)
        if (s.state === 'stopped') setStats(undefined)
        if (s.error && pageRef.current !== 'home') toast.error(t(s.error), errorToast(() => setPage('logs')))
      }),
      api.onStats(setStats),
      api.onLogs((lines) => setLogs((prev) => [...prev, ...lines])),
      api.onResync(() => {
        void api.getStatus().then((s) => {
          setStatus(s)
          if (s.state === 'stopped') setStats(undefined)
        })
        void api.getLogs().then(setLogs)
      }),
      api.onUpdate(setUpdate),
      api.onDiagnosticAlert((alert) => {
        lastAlertAtRef.current = Date.now()
        toast.dismiss()
        setAlertQueue((prev) => {
          if (prev.length && prev[prev.length - 1].code === alert.code) return [...prev.slice(0, -1), alert]
          return [...prev, alert].slice(-5)
        })
      })
    ]
    return () => offs.forEach((off) => off())
  }, [])

  const closeCurrentAlert = useCallback(() => {
    setAlertQueue((prev) => prev.slice(1))
  }, [])

  const handleAlertAction = useCallback(async (actionId: DiagnosticAlertActionId) => {
    if (actionId === 'switch-system-proxy') {
      await api.updateSettings({ mode: 'system-proxy' })
      toast.success(t('Switched to System Proxy mode'))
      await api.connect()
      return
    }
    if (actionId === 'retry-connect') {
      await api.connect()
      return
    }
    if (actionId === 'open-warp-tools') {
      setPage('tools')
      return
    }
    if (actionId === 'open-servers') {
      setPage('servers')
      return
    }
    if (actionId === 'open-settings') {
      setPage('settings')
      return
    }
    if (actionId === 'open-logs') {
      setPage('logs')
      return
    }
  }, [])

  const run = useCallback<PageProps['run']>(async (fn, success) => {
    try {
      const r = await fn()
      const msg = success?.(r)
      if (msg) toast.success(msg)
    } catch (e) {
      // Suppress duplicate toast when a SweetAlert diagnostic modal is already presenting this failure
      if (Date.now() - lastAlertAtRef.current < 1500) return
      toast.error(errorMessage(e), errorToast(() => setPage('logs')))
    }
  }, [])

  useEffect(() => {
    const preset = getOryvexTheme(state?.settings.oryvexTheme)
    const root = document.documentElement
    root.style.setProperty('--oryvex-primary', preset.primary)
    root.style.setProperty('--oryvex-hi', preset.hi)
    root.style.setProperty('--oryvex-deep', preset.deep)
    root.style.setProperty('--primary', preset.primary)
    root.style.setProperty('--brand', preset.hi)
    root.style.setProperty('--ring', preset.hi)
    root.style.setProperty('--sidebar-primary', preset.primary)
    root.style.setProperty('--sidebar-ring', preset.hi)
  }, [state?.settings.oryvexTheme])

  if (!state) return <div className="text-muted-foreground p-10">{t('Loading…')}</div>

  setLanguage(state.settings.language ?? 'en')
  const props: PageProps = {
    state,
    status,
    stats,
    logs,
    update,
    run,
    go: (p: Page, t?: string) => {
      setVisitedPages((prev) => (prev.includes(p) ? prev : [...prev, p]))
      setPage(p)
      setTab(t)
    },
    tab
  }

  const summary = connectionSummary(status)
  const server = state.servers.find((s) => s.id === (status.serverId ?? state.selectedServerId))

  return (
    <TooltipProvider delayDuration={300}>
      <div className="flex h-screen flex-col overflow-hidden bg-background">
        <TitleBar status={status.state} version={update.current} />

        {/* OryvexVPN Top Pill Navigation Header */}
        <nav className="flex shrink-0 items-center justify-between gap-3 border-b border-border bg-[#0E1420] px-5 py-2 overflow-x-auto">
          <div className="flex items-center gap-1.5">
            {NAV.map(({ id, label, icon: Icon }) => {
              const active = page === id
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => props.go(id)}
                  className={cn(
                    'flex h-9 cursor-pointer items-center gap-2 rounded-xl px-3 text-xs font-semibold whitespace-nowrap transition-colors',
                    active
                      ? 'bg-primary text-primary-foreground'
                      : 'text-slate-300 hover:bg-muted hover:text-white'
                  )}
                >
                  <Icon className={cn('size-[17px] shrink-0', !active && 'text-brand')} weight={active ? 'fill' : 'regular'} />
                  <span>{t(label)}</span>
                </button>
              )
            })}
          </div>
          <div className="hidden xl:flex items-center gap-2 shrink-0">
            <UpdateCard update={update} run={run} collapsed onShowNotes={() => setShowReleaseNotes(true)} />
          </div>
        </nav>

        <main className="min-w-0 flex-1 overflow-x-hidden overflow-y-auto">
          <div className="mx-auto max-w-5xl px-8 pt-5 pb-7">
            {visitedPages.includes('home') && <div className={page === 'home' ? 'animate-page-in block' : 'hidden'}><Home {...props} /></div>}
            {visitedPages.includes('free') && <div className={page === 'free' ? 'animate-page-in block' : 'hidden'}><Free {...props} /></div>}
            {visitedPages.includes('servers') && <div className={page === 'servers' ? 'animate-page-in block' : 'hidden'}><Servers {...props} /></div>}
            {visitedPages.includes('apps') && <div className={page === 'apps' ? 'animate-page-in block' : 'hidden'}><Apps {...props} /></div>}
            {visitedPages.includes('share') && <div className={page === 'share' ? 'animate-page-in block' : 'hidden'}><RemoteSharePage {...props} /></div>}
            {visitedPages.includes('logs') && <div className={page === 'logs' ? 'animate-page-in block' : 'hidden'}><Logs {...props} /></div>}
            {visitedPages.includes('tools') && <div className={page === 'tools' ? 'animate-page-in block' : 'hidden'}><Tools {...props} /></div>}
            {visitedPages.includes('settings') && <div className={page === 'settings' ? 'animate-page-in block' : 'hidden'}><SettingsPage {...props} /></div>}
          </div>
        </main>

        {/* OryvexVPN Bottom Telemetry & Quick-Action Footer */}
        <footer className="flex h-11 shrink-0 items-center justify-between gap-4 border-t border-border bg-[#080C14] px-5 text-xs">
          <button
            type="button"
            onClick={() => props.go('home')}
            className="flex min-w-0 cursor-pointer items-center gap-2.5 text-start hover:opacity-90"
          >
            <StatusDot tone={summary.tone} pulse={summary.tone === 'primary'} />
            <span className="font-semibold text-slate-100 whitespace-nowrap">{summary.label}</span>
            <span className="text-slate-600">•</span>
            <div className="flex min-w-0 items-center gap-1.5 text-slate-400">
              {status.state === 'running' &&
                (status.warp ? (
                  <WarpMark code={status.exit?.countryCode ?? warpLocation(state.settings.warpPsiphon)} />
                ) : (
                  status.exit && <Flag code={status.exit.countryCode} className="h-3 w-4" />
                ))}
              <span className="truncate max-w-[220px]">
                {server
                  ? server.way
                    ? (server.way.hops.length ? server.way.hops : (status.hops ?? [])).map((h) => hopName(h, state.servers)).join(' + ') ||
                      (server.protocol === 'autofree' ? t('Auto connection') : t('Emergency mode'))
                    : server.name
                  : t('No server selected')}
              </span>
            </div>
          </button>

          <div className="flex items-center gap-4 shrink-0">
            {status.state === 'running' && (
              <div className="tabular flex items-center gap-3 text-[11px] text-slate-300">
                <span className="flex items-center gap-1" title={t('Download speed')}>
                  <ArrowDown className="size-3.5 text-brand" />
                  {stats ? speed(stats.downSpeed) : '-'}
                </span>
                <span className="flex items-center gap-1" title={t('Upload speed')}>
                  <ArrowUp className="size-3.5 text-slate-400" />
                  {stats ? speed(stats.upSpeed) : '-'}
                </span>
              </div>
            )}
            <button
              type="button"
              onClick={() => props.go('settings')}
              className="hidden sm:inline-flex cursor-pointer items-center gap-1.5 rounded-md border border-border bg-card px-2.5 py-1 text-[11px] text-slate-300 hover:text-white hover:border-primary/50 transition-colors"
            >
              <Sliders className="size-3 text-brand" />
              <span>{t('Connection Settings')}</span>
            </button>
            <span className="text-[11px] text-slate-500 whitespace-nowrap">OryvexVPN • Muvixo</span>
          </div>
        </footer>
      </div>
      <Toaster />
      <TelegramInvite />
      <SweetAlertModal alert={alertQueue[0]} onClose={closeCurrentAlert} onAction={handleAlertAction} />
      <ReleaseNotesModal
        open={showReleaseNotes && Boolean(update.update)}
        update={update}
        onClose={() => setShowReleaseNotes(false)}
        onOpenPage={() => void run(() => api.openUpdatePage())}
        onInstall={() => { setShowReleaseNotes(false); void run(() => api.installUpdate()) }}
      />
    </TooltipProvider>
  )
}

function UpdateCard({ update, run, collapsed, onShowNotes }: { update: UpdateStatus; run: PageProps['run']; collapsed: boolean; onShowNotes?: () => void }) {
  const u = update.update
  if (!u || !['available', 'downloading', 'installing'].includes(update.state)) return null
  const pct = Math.round((update.progress ?? 0) * 100)
  if (collapsed) {
    const busy = update.state !== 'available'
    return (
      <SideTip show label={busy ? t('Updating to OryvexVPN {version}… {pct}%', { version: u.version, pct }) : t('OryvexVPN {version} is available: install and restart', { version: u.version })}>
        <button
          disabled={busy}
          onClick={() => (onShowNotes && update.update?.notes ? onShowNotes() : void run(() => api.installUpdate()))}
          aria-label={t('Install update')}
          className="border-brand/30 bg-primary/8 text-brand relative flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg border disabled:cursor-default"
        >
          <Download className={cn('size-4', busy && 'animate-pulse')} />
          <span className="bg-primary absolute top-1 end-1 size-1.5 rounded-full" />
        </button>
      </SideTip>
    )
  }
  return (
    <div className="border-brand/30 bg-primary/8 rounded-lg border p-3 text-xs">
      <div className="flex items-center gap-2 text-sm font-medium">
        <Download className="text-brand size-4" />
        {t('Update available')}
      </div>
      <div className="text-muted-foreground mt-0.5 flex items-center justify-between gap-2">
        <span>OryvexVPN {u.version}</span>
        <button className="hover:text-brand cursor-pointer underline-offset-2 hover:underline" onClick={() => run(() => api.openUpdatePage())}>
          {t("What's new")}
        </button>
      </div>
      {update.state === 'available' ? (
        <Button size="sm" className="mt-2.5 w-full" onClick={() => run(() => api.installUpdate())}>
          {t('Install and restart')}
        </Button>
      ) : (
        <>
          <Progress value={pct} className="mt-2.5" />
          <div className="text-muted-foreground tabular mt-1.5">{update.state === 'installing' ? t('Installing, OryvexVPN will reopen…') : `Downloading… ${pct}%`}</div>
        </>
      )}
    </div>
  )
}

function ReleaseNotesModal({
  open,
  update,
  onClose,
  onOpenPage,
  onInstall,
}: {
  open: boolean
  update: UpdateStatus
  onClose: () => void
  onOpenPage: () => void
  onInstall: () => void
}) {
  const [rendered, setRendered] = useState(open)
  const [closing, setClosing] = useState(false)

  useEffect(() => {
    if (open) {
      setRendered(true)
      setClosing(false)
    } else if (rendered) {
      setClosing(true)
      const timer = window.setTimeout(() => {
        setRendered(false)
        setClosing(false)
      }, 175)
      return () => window.clearTimeout(timer)
    }
    return undefined
  }, [open, rendered])

  useEffect(() => {
    if (!rendered || closing) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [rendered, closing, onClose])

  if (!rendered || !update.update) return null
  return (
    <div
      className={`fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm ${closing ? 'oryvex-backdrop-exit' : 'oryvex-backdrop-enter'}`}
      onClick={onClose}
      role="dialog"
      aria-modal="true"
    >
      <div
        className={`w-full max-w-xl overflow-hidden rounded-2xl border border-border bg-card shadow-2xl ${closing ? 'oryvex-modal-exit' : 'oryvex-modal-enter'}`}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-3 border-b border-border px-5 py-3.5">
          <div>
            <div className="text-sm font-bold text-foreground">
              {t('Release Notes')} · OryvexVPN {update.update.version}
            </div>
            {update.update.title && <div className="text-xs text-muted-foreground">{update.update.title}</div>}
          </div>
          <Button variant="ghost" size="sm" onClick={onClose}>
            {t('Close')}
          </Button>
        </div>
        <div className="max-h-[60vh] overflow-y-auto px-5 py-4">
          <MarkdownNotes content={update.update.notes || ''} />
        </div>
        <div className="flex items-center justify-end gap-2 border-t border-border px-5 py-3">
          <Button variant="outline" size="sm" onClick={onOpenPage}>
            {t("What's new")}
          </Button>
          {update.state === 'available' && (
            <Button size="sm" onClick={onInstall}>
              {t('Install and restart')}
            </Button>
          )}
        </div>
      </div>
    </div>
  )
}
