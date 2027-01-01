import { TitleBar } from './components/TitleBar'
import { CloseConfirmModal } from './components/CloseConfirmModal'
import { getOryvexTheme } from '../../shared/themes'
import { memo, startTransition, useCallback, useEffect, useMemo, useRef, useState, type ReactElement, type ReactNode } from 'react'
import { ArrowDown, ArrowUp, Download, Globe, Loader2, Sliders, Zap } from 'lucide-react'
import { Planet, PlugsConnected, WifiHigh, ShieldCheck, SlidersHorizontal, SquaresFour, TerminalWindow, Wrench, type Icon as PhosphorIcon } from '@phosphor-icons/react'
import { toast } from 'sonner'
import type { AppState, CoreStatus, DiagnosticAlert, DiagnosticAlertActionId, LogLine, TrafficStats, UpdateStatus } from '../../shared/types'
import { errorMessage, speed } from './format'
import { cn } from '@/lib/utils'
import { setLanguage, t, type Lang } from './i18n'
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

const MemoHome = memo(Home)
const MemoFree = memo(Free)
const MemoServers = memo(Servers)
const MemoApps = memo(Apps)
const MemoShare = memo(RemoteSharePage)
const MemoTools = memo(Tools)
const MemoLogs = memo(Logs)
const MemoSettings = memo(SettingsPage)
const EMPTY_LOGS: LogLine[] = []
const MAX_RENDERER_LOGS = 1500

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
  /** Switches the app language with a smooth In & Out loader overlay. */
  onLanguageChange?: (lang: Lang) => void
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
  const [mountedPages, setMountedPages] = useState<Set<Page>>(() => new Set<Page>(['home']))
  const [tab, setTab] = useState<string>()
  const pageRef = useRef(page)
  pageRef.current = page
  const go = useCallback((p: Page, nextTab?: string) => {
    setPage(p)
    setTab(nextTab)
    startTransition(() => {
      setMountedPages((prev) => {
        if (prev.has(p)) return prev
        const next = new Set(prev)
        next.add(p)
        return next
      })
    })
  }, [])
  const [state, setState] = useState<AppState>()
  const [status, setStatus] = useState<CoreStatus>({ state: 'stopped' })
  const [stats, setStats] = useState<TrafficStats>()
  const [logs, setLogs] = useState<LogLine[]>([])
  const [alertQueue, setAlertQueue] = useState<DiagnosticAlert[]>([])
  const lastAlertAtRef = useRef(0)
  const [update, setUpdate] = useState<UpdateStatus>({
    state: 'idle',
    current: ''
  })
  const [showUpdateModal, setShowUpdateModal] = useState(false)
  const [closeModalOpen, setCloseModalOpen] = useState(false)
  const [langLoader, setLangLoader] = useState<{ target: Lang; exiting: boolean } | null>(null)
  const langTimerRef = useRef<number[]>([])

  useEffect(() => {
    const off = (window.oryvex as any).onWinCloseRequest?.(() => setCloseModalOpen(true))
    return () => { off?.() }
  }, [])

  const switchLanguage = useCallback((next: Lang) => {
    langTimerRef.current.forEach((id) => window.clearTimeout(id))
    langTimerRef.current = []
    setLangLoader({ target: next, exiting: false })
    const t1 = window.setTimeout(() => {
      void api.updateSettings({ language: next })
      const t2 = window.setTimeout(() => {
        setLangLoader((cur) => (cur ? { ...cur, exiting: true } : null))
        const t3 = window.setTimeout(() => setLangLoader(null), 210)
        langTimerRef.current.push(t3)
      }, 260)
      langTimerRef.current.push(t2)
    }, 180)
    langTimerRef.current.push(t1)
  }, [])

  useEffect(() => () => {
    langTimerRef.current.forEach((id) => window.clearTimeout(id))
  }, [])
  const [dismissedUpdateVer, setDismissedUpdateVer] = useState<string | null>(null)
  useEffect(() => {
    const ver = update.update?.version
    if (ver && (update.state === 'available' || update.state === 'downloading' || update.state === 'installing') && dismissedUpdateVer !== ver) {
      setShowUpdateModal(true)
    }
  }, [update.state, update.update?.version, dismissedUpdateVer])

  useEffect(() => {
    void api.getState().then(setState)
    void api.getStatus().then(setStatus)
    void api.getLogs().then((lines) => setLogs(lines.length > MAX_RENDERER_LOGS ? lines.slice(-MAX_RENDERER_LOGS) : lines))
    void api.getUpdate().then(setUpdate)
    const offs = [
      api.onState(setState),
      api.onStatus((s) => {
        setStatus(s)
        if (s.state === 'stopped') setStats(undefined)
        if (s.error && pageRef.current !== 'home') toast.error(t(s.error), errorToast(() => go('logs')))
      }),
      api.onStats(setStats),
      api.onLogs((lines) => setLogs((prev) => { const next = [...prev, ...lines]; return next.length > MAX_RENDERER_LOGS ? next.slice(-MAX_RENDERER_LOGS) : next })),
      api.onResync(() => {
        void api.getStatus().then((s) => {
          setStatus(s)
          if (s.state === 'stopped') setStats(undefined)
        })
        void api.getLogs().then((lines) => setLogs(lines.length > MAX_RENDERER_LOGS ? lines.slice(-MAX_RENDERER_LOGS) : lines))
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
    if (actionId === 'open-free') {
      go('free')
      return
    }
    if (actionId === 'open-warp-tools') {
      go('tools')
      return
    }
    if (actionId === 'open-servers') {
      go('servers')
      return
    }
    if (actionId === 'open-settings') {
      go('settings')
      return
    }
    if (actionId === 'open-logs') {
      go('logs')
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
      toast.error(errorMessage(e), errorToast(() => go('logs')))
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
    logs: EMPTY_LOGS,
    update,
    run,
    go,
    tab,
    onLanguageChange: switchLanguage
  }
  const logProps: PageProps = { ...props, logs }

  const summary = connectionSummary(status)
  const server = state.servers.find((s) => s.id === (status.serverId ?? state.selectedServerId))

  return (
    <TooltipProvider delayDuration={300}>
      <div className="flex h-screen flex-col overflow-hidden bg-background">
        <TitleBar
          status={status.state}
          healthOk={status.health?.server?.ok}
          version={update.current}
          language={state.settings.language ?? 'en'}
          onLanguageChange={switchLanguage}
          onCloseRequest={() => setCloseModalOpen(true)}
        />

        {/* OryvexVPN Top Pill Navigation Header */}
        <nav className="oryvex-nav-scroll flex shrink-0 items-center justify-between gap-3 border-b border-border bg-[#050507] px-3 sm:px-5 py-2 overflow-x-auto">
          <div className="flex items-center gap-1.5">
            {NAV.map(({ id, label, icon: Icon }) => {
              const active = page === id
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => props.go(id)}
                  className={cn(
                    'flex h-9 shrink-0 cursor-pointer items-center gap-2 rounded-xl px-3 text-xs font-semibold whitespace-nowrap transition-colors',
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
            <UpdateCard update={update} run={run} collapsed onShowNotes={() => { setDismissedUpdateVer(null); setShowUpdateModal(true) }} />
          </div>
        </nav>

        <main className="min-w-0 flex-1 overflow-x-hidden overflow-y-auto">
          <div className="mx-auto max-w-5xl px-4 sm:px-6 lg:px-8 pt-4 sm:pt-5 pb-7">
            {mountedPages.has('home') && <div className={page === 'home' ? 'animate-page-in' : 'hidden'}><MemoHome {...props} /></div>}
            {mountedPages.has('free') && <div className={page === 'free' ? 'animate-page-in' : 'hidden'}><MemoFree {...props} /></div>}
            {mountedPages.has('servers') && <div className={page === 'servers' ? 'animate-page-in' : 'hidden'}><MemoServers {...props} /></div>}
            {mountedPages.has('apps') && <div className={page === 'apps' ? 'animate-page-in' : 'hidden'}><MemoApps {...props} /></div>}
            {mountedPages.has('share') && <div className={page === 'share' ? 'animate-page-in' : 'hidden'}><MemoShare {...props} /></div>}
            {page === 'logs' && <div className="animate-page-in"><MemoLogs {...logProps} /></div>}
            {mountedPages.has('tools') && <div className={page === 'tools' ? 'animate-page-in' : 'hidden'}><MemoTools {...props} /></div>}
            {mountedPages.has('settings') && <div className={page === 'settings' ? 'animate-page-in' : 'hidden'}><MemoSettings {...props} /></div>}
          </div>
        </main>

        {/* OryvexVPN Bottom Telemetry & Quick-Action Footer */}
        <footer className="flex h-11 shrink-0 items-center justify-between gap-4 border-t border-border bg-[#050507] px-3 sm:px-5 text-xs">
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
      <UpdateModal
        open={showUpdateModal && Boolean(update.update) && ['available', 'downloading', 'installing', 'error'].includes(update.state)}
        update={update}
        onClose={() => {
          if (update.state === 'downloading' || update.state === 'installing') return
          setShowUpdateModal(false)
          if (update.update?.version) setDismissedUpdateVer(update.update.version)
        }}
        onInstall={() => void run(() => api.installUpdate())}
      />
      <CloseConfirmModal
        open={closeModalOpen}
        connected={status.state === 'running' || status.state === 'starting'}
        onCancel={() => setCloseModalOpen(false)}
        onMinimizeToTray={() => {
          setCloseModalOpen(false)
          void (window.oryvex as any).winHideToTray?.()
        }}
        onQuitCompletely={async () => {
          await (window.oryvex as any).winQuitFull?.()
        }}
      />
      {langLoader && <LanguageSwitchOverlay target={langLoader.target} exiting={langLoader.exiting} />}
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
          onClick={() => (onShowNotes ? onShowNotes() : void run(() => api.installUpdate()))}
          aria-label={t('Install update')}
          className="border-brand/30 bg-primary/8 text-brand relative flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg border"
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
      </div>
      {update.state === 'available' ? (
        <Button size="sm" className="mt-2.5 w-full" onClick={() => (onShowNotes ? onShowNotes() : void run(() => api.installUpdate()))}>
          {t('Install and restart')}
        </Button>
      ) : (
        <>
          <Progress value={pct} className="mt-2.5" />
          <div className="text-muted-foreground tabular mt-1.5">
            {update.state === 'installing' ? t('Installing, OryvexVPN will reopen…') : t('Updating to OryvexVPN {version}… {pct}%', { version: u.version, pct })}
          </div>
        </>
      )}
    </div>
  )
}

function UpdateModal({
  open,
  update,
  onClose,
  onInstall,
}: {
  open: boolean
  update: UpdateStatus
  onClose: () => void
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

  const busy = update.state === 'downloading' || update.state === 'installing'

  useEffect(() => {
    if (!rendered || closing || busy) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [rendered, closing, busy, onClose])

  if (!rendered || !update.update) return null
  const u = update.update
  const pct = Math.max(0, Math.min(100, Math.round((update.progress ?? 0) * 100)))
  const sizeMb = u.size ? `${(u.size / (1024 * 1024)).toFixed(1)} MB` : ''

  return (
    <div
      className={`fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm ${closing ? 'oryvex-backdrop-exit' : 'oryvex-backdrop-enter'}`}
      onClick={() => !busy && onClose()}
      role="dialog"
      aria-modal="true"
    >
      <div
        className={`w-full max-w-md overflow-hidden rounded-2xl border border-border/90 bg-gradient-to-b from-[#0E0E13] to-[#050507] p-6 text-center ${closing ? 'oryvex-modal-exit' : 'oryvex-modal-enter'}`}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mx-auto mb-4 grid size-14 place-items-center rounded-2xl border border-primary/35 bg-primary/15 text-brand">
          <Download className={cn('size-6', busy && 'animate-bounce')} />
        </div>
        <h3 className="text-base font-bold text-foreground">{t('Update available')}</h3>
        <div className="mt-2 inline-flex items-center gap-2 rounded-full border border-border/70 bg-background/60 px-3 py-1 font-mono text-xs text-brand" dir="ltr">
          <span>v{update.current}</span>
          <span className="text-muted-foreground">→</span>
          <span className="font-semibold">v{u.version}</span>
          {sizeMb && <span className="text-muted-foreground">· {sizeMb}</span>}
        </div>
        <p className="mt-3 text-xs leading-relaxed text-muted-foreground">
          {t('OryvexVPN {version} is available: install and restart', { version: u.version })}
        </p>

        {busy ? (
          <div className="mt-5 text-start">
            <div className="mb-2 flex items-center justify-between text-xs">
              <span className="font-medium text-foreground">
                {update.state === 'installing'
                  ? t('Installing, OryvexVPN will reopen…')
                  : t('Updating to OryvexVPN {version}… {pct}%', { version: u.version, pct })}
              </span>
              <span className="font-mono font-semibold text-brand tabular" dir="ltr">
                {pct}%
              </span>
            </div>
            <Progress value={update.state === 'installing' ? 100 : pct} className="h-2.5" />
          </div>
        ) : update.state === 'error' ? (
          <div className="mt-4 space-y-3">
            <div className="rounded-xl border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs text-destructive">
              {update.error || t('Update failed')}
            </div>
            <div className="flex items-center gap-2.5">
              <Button variant="outline" size="sm" className="flex-1" onClick={onClose}>
                {t('Close')}
              </Button>
              <Button size="sm" className="flex-1" onClick={onInstall}>
                {t('Try again')}
              </Button>
            </div>
          </div>
        ) : (
          <div className="mt-6 flex items-center gap-2.5">
            <Button variant="outline" size="sm" className="flex-1" onClick={onClose}>
              {t('Close')}
            </Button>
            <Button size="sm" className="flex-1" onClick={onInstall}>
              <Download className="size-4" />
              {t('Install and restart')}
            </Button>
          </div>
        )}
      </div>
    </div>
  )
}

const LANG_LOADING_COPY: Record<Lang, { title: string; subtitle: string; fontClass: string; dir: 'ltr' | 'rtl' }> = {
  en: { title: 'Changing app language…', subtitle: 'Please wait a moment…', fontClass: 'oryvex-lang-en', dir: 'ltr' },
  fa: { title: 'در حال تغییر زبان برنامه…', subtitle: 'لطفاً چند لحظه صبر کنید…', fontClass: 'oryvex-lang-fa', dir: 'rtl' },
  ru: { title: 'Смена языка приложения…', subtitle: 'Пожалуйста, подождите…', fontClass: 'oryvex-lang-ru', dir: 'ltr' },
  zh: { title: '正在切换应用语言…', subtitle: '请稍候…', fontClass: 'oryvex-lang-zh', dir: 'ltr' },
}

function LanguageSwitchOverlay({ target, exiting }: { target: Lang; exiting: boolean }) {
  const copy = LANG_LOADING_COPY[target] ?? LANG_LOADING_COPY.en
  return (
    <div
      dir={copy.dir}
      className={cn(
        'fixed inset-0 z-[100] flex items-center justify-center bg-black/80 p-4 backdrop-blur-md',
        exiting ? 'oryvex-lang-overlay-exit' : 'oryvex-lang-overlay-enter'
      )}
      role="status"
      aria-live="polite"
    >
      <div
        className={cn(
          'flex w-full max-w-xs flex-col items-center gap-3.5 rounded-2xl border border-border bg-card px-6 py-6 text-center shadow-2xl',
          copy.fontClass,
          exiting ? 'oryvex-modal-exit' : 'oryvex-modal-enter'
        )}
      >
        <div className="relative flex size-14 items-center justify-center rounded-2xl border border-primary/35 bg-primary/12 text-brand">
          <Globe className="size-6" />
          <Loader2 className="absolute -inset-1 size-16 animate-spin text-primary/70" strokeWidth={1.5} />
        </div>
        <div className="space-y-1">
          <div className="text-sm font-semibold text-foreground">{copy.title}</div>
          <div className="text-xs text-muted-foreground">{copy.subtitle}</div>
        </div>
      </div>
    </div>
  )
}
