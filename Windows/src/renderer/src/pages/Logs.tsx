import { useEffect, useRef, useState } from 'react'
import { Copy, Languages, Loader2, ScrollText, Search } from 'lucide-react'
import type { LogLine } from '../../../shared/types'
import type { PageProps } from '../App'
import { cn } from '@/lib/utils'
import { language, t, toLocalizedDigits } from '@/i18n'
import { needsRemoteTranslation, splitLogTag, translateLogInstant, translateLogRemote } from '@/logTranslator'
import { EmptyState, PageHeader } from '@/components/common'
import { AppsTable, busiestApps } from '@/components/AppsTable'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Switch } from '@/components/ui/switch'

// sing-box tags each connection's lines with an id like "[123456 0ms]". A search also shows
// every line of the matching connections, so "chrome" shows where they went and why they failed.
const connId = (text: string) => text.match(/\[(\d+) [\d.]+m?s\]/)?.[1]

const levelStyle: Record<LogLine['level'], string> = {
  info: 'text-muted-foreground',
  warn: 'text-warning',
  error: 'text-destructive'
}

export function Logs(props: PageProps) {
  const [tab, setTab] = useState<'log' | 'apps'>(props.tab === 'apps' ? 'apps' : 'log')
  useEffect(() => setTab(props.tab === 'apps' ? 'apps' : 'log'), [props.tab])
  return (
    <div className="flex h-[calc(100vh-3.5rem)] flex-col">
      <PageHeader
        title={t('Activity')}
        description={tab === 'log' ? t('What the VPN core is doing. Search an app name to see its whole connections.') : t('Every app that used the network since you connected, busiest first.')}
        actions={
          <div className="bg-muted/50 flex rounded-lg border p-0.5">
            {(['log', 'apps'] as const).map((id) => (
              <button
                key={id}
                onClick={() => setTab(id)}
                className={cn('cursor-pointer rounded-md px-3 py-1.5 text-sm font-medium transition-colors', tab === id ? 'bg-card text-foreground' : 'text-muted-foreground hover:text-foreground')}
              >
                {id === 'log' ? t('Log') : t('Apps')}
              </button>
            ))}
          </div>
        }
      />
      {tab === 'log' ? (
        <LogView logs={props.logs} run={props.run} />
      ) : (
        <Card className="min-h-0 flex-1 gap-0 overflow-y-auto py-3">
          <AppsTable apps={props.stats ? busiestApps(props.stats.apps) : undefined} rules={props.state.appRules} running={props.status.state === 'running'} />
        </Card>
      )}
    </div>
  )
}

function LogView({ logs, run }: Pick<PageProps, 'logs' | 'run'>) {
  const lang = language()
  const [errorsOnly, setErrorsOnly] = useState(false)
  const [autoTranslate, setAutoTranslate] = useState(lang !== 'en')
  const [translatedMap, setTranslatedMap] = useState<Record<string, string>>({})
  const [search, setSearch] = useState('')
  const endRef = useRef<HTMLDivElement>(null)
  const boxRef = useRef<HTMLDivElement>(null)
  const [follow, setFollow] = useState(true)
  const [loadingLogs, setLoadingLogs] = useState(logs.length > 80)
  const [visibleCount, setVisibleCount] = useState(300)

  useEffect(() => {
    setAutoTranslate(lang !== 'en')
  }, [lang])

  useEffect(() => {
    if (!loadingLogs) return
    let raf2 = 0
    let timer = 0
    const raf1 = requestAnimationFrame(() => {
      raf2 = requestAnimationFrame(() => {
        timer = window.setTimeout(() => setLoadingLogs(false), 60)
      })
    })
    return () => {
      cancelAnimationFrame(raf1)
      cancelAnimationFrame(raf2)
      window.clearTimeout(timer)
    }
  }, [loadingLogs])

  const query = search.trim().toLowerCase()
  const ids = new Set(query ? logs.filter((l) => l.text.toLowerCase().includes(query)).map((l) => connId(l.text)).filter(Boolean) : [])
  const shown = logs.filter((l) => (!errorsOnly || l.level !== 'info') && (!query || l.text.toLowerCase().includes(query) || ids.has(connId(l.text))))
  const hiddenCount = Math.max(0, shown.length - visibleCount)
  const renderedLogs = hiddenCount > 0 ? shown.slice(-visibleCount) : shown

  // Asynchronously translate recent unmatched English log lines via free multi-API fallback
  useEffect(() => {
    if (!autoTranslate || lang === 'en' || !shown.length) return
    let cancelled = false
    const recent = shown.slice(-80)
    for (const l of recent) {
      const key = `${lang}:${l.text}`
      if (translatedMap[key]) continue
      const instant = translateLogInstant(l.text, lang)
      if (instant.matched || !needsRemoteTranslation(instant.text, lang)) continue
      void translateLogRemote(instant.text, lang).then((res) => {
        if (cancelled || res === instant.text) return
        setTranslatedMap((prev) => (prev[key] === res ? prev : { ...prev, [key]: res }))
      })
    }
    return () => {
      cancelled = true
    }
  }, [shown.length, autoTranslate, lang])

  // Keep following new lines only while the view is scrolled to the bottom.
  useEffect(() => {
    if (follow) endRef.current?.scrollIntoView({ block: 'end' })
  }, [shown.length, follow])

  const renderLogText = (raw: string): string => {
    if (!autoTranslate || lang === 'en') return raw
    const key = `${lang}:${raw}`
    if (translatedMap[key]) return translatedMap[key]
    return translateLogInstant(raw, lang).text
  }

  const copy = () =>
    run(
      () => navigator.clipboard.writeText(shown.map((l) => `${new Date(l.time).toLocaleTimeString()} ${l.text}`).join('\n')),
      () => t(shown.length === 1 ? 'Copied {n} line' : 'Copied {n} lines', { n: shown.length })
    )

  return (
    <>
      <div className="mb-3 flex flex-wrap items-center gap-4">
        <div className="relative w-72">
          <Search className="text-muted-foreground absolute top-1/2 start-3 size-4 -translate-y-1/2" />
          <Input className="ps-9" placeholder={t('Search, e.g. chrome or error')} value={search} onChange={(e) => setSearch(e.target.value)} />
        </div>
        <Label className="text-muted-foreground cursor-pointer font-normal">
          <Switch checked={errorsOnly} onCheckedChange={setErrorsOnly} />
          {t('Warnings and errors only')}
        </Label>
        {lang !== 'en' && (
          <Label className="text-muted-foreground cursor-pointer font-normal">
            <Switch checked={autoTranslate} onCheckedChange={setAutoTranslate} />
            <Languages className="size-3.5 text-brand" />
            {t('Auto-translate logs')}
          </Label>
        )}
        <span className="text-muted-foreground tabular ms-auto text-xs">
          {t('{shown} of {total} lines', { shown: shown.length, total: logs.length })}
        </span>
        <Button variant="outline" size="sm" onClick={copy} disabled={!shown.length}>
          <Copy />
          {query || errorsOnly ? t('Copy filtered') : t('Copy all')}
        </Button>
      </div>

      <Card className="min-h-0 flex-1 gap-0 overflow-hidden py-0">
        {loadingLogs ? (
          <div className="flex h-full flex-col items-center justify-center gap-3 p-8 text-center">
            <Loader2 className="text-brand size-6 animate-spin" />
            <div className="text-sm font-medium text-foreground">{t('Loading logs…')}</div>
            <div className="text-xs text-muted-foreground">{t('{n} lines ready', { n: toLocalizedDigits(logs.length) })}</div>
          </div>
        ) : !shown.length ? (
          <EmptyState icon={ScrollText} title={logs.length ? t('Nothing matches') : t('No logs yet')} description={logs.length ? t('Try another search.') : t('Logs appear when you connect.')} />
        ) : (
          <div
            ref={boxRef}
            onScroll={(e) => {
              const el = e.currentTarget
              setFollow(el.scrollHeight - el.scrollTop - el.clientHeight < 40)
              if (el.scrollTop < 120 && hiddenCount > 0) {
                setVisibleCount((c) => c + 400)
              }
            }}
            className="h-full overflow-y-auto px-4 py-3 font-mono text-xs leading-relaxed"
          >
            {hiddenCount > 0 && (
              <div className="mb-2 flex justify-center">
                <Button variant="outline" size="sm" onClick={() => setVisibleCount((c) => c + 500)}>
                  {t('Load older logs ({n} more)', { n: toLocalizedDigits(hiddenCount) })}
                </Button>
              </div>
            )}
            {renderedLogs.map((l, i) => {
              const rendered = renderLogText(l.text)
              const { tag, body } = splitLogTag(rendered)
              const hasPersian = /[\u0600-\u06FF]/.test(body)
              return (
                <div key={i} className={cn('flex items-start gap-2.5 border-s-2 border-transparent py-0.5 ps-2.5 transition-colors hover:bg-muted/20', l.level === 'error' && 'border-destructive/70 bg-destructive/5', l.level === 'warn' && 'border-warning/70 bg-warning/5')}>
                  <span dir="ltr" className="text-muted-foreground/55 tabular w-20 shrink-0 pt-0.5 text-[11px]">{toLocalizedDigits(new Date(l.time).toLocaleTimeString())}</span>
                  {tag && (
                    <span dir="ltr" className="bg-muted/70 text-muted-foreground border-border/50 shrink-0 rounded border px-1.5 py-0.2 text-[10px] font-medium">
                      {tag}
                    </span>
                  )}
                  <span
                    dir={hasPersian ? 'rtl' : 'ltr'}
                    className={cn('min-w-0 flex-1 break-words whitespace-pre-wrap text-start', l.level === 'info' ? 'text-foreground/85' : levelStyle[l.level])}
                  >
                    {body}
                  </span>
                </div>
              )
            })}
            <div ref={endRef} />
          </div>
        )}
      </Card>
    </>
  )
}
