import { useEffect, useState } from 'react'
import { Check, Play, Radar, Square } from 'lucide-react'
import type { CfScanProgress, CfScanResult } from '../../../shared/types'
import { t, toLocalizedDigits } from '../i18n'

export function CfScannerCard() {
  const [mode, setMode] = useState<'cdn' | 'warp'>('cdn')
  const [port, setPort] = useState<number>(443)
  const [progress, setProgress] = useState<CfScanProgress>({ running: false, tested: 0, total: 0, found: 0, results: [] })
  const [appliedIp, setAppliedIp] = useState<string>('')

  useEffect(() => {
    return window.oryvex.onCfScanProgress((p) => setProgress(p))
  }, [])

  const start = async () => {
    setProgress({ running: true, tested: 0, total: 60, found: 0, results: [] })
    await window.oryvex.cfScanStart({ mode, port, maxIps: 60 })
  }

  const stop = async () => {
    await window.oryvex.cfScanStop()
  }

  const apply = async (r: CfScanResult) => {
    await window.oryvex.cfApplyIp(r.ip)
    setAppliedIp(r.ip)
  }

  const pct = progress.total > 0 ? Math.min(100, Math.round((progress.tested / progress.total) * 100)) : 0

  return (
    <section className="rounded-2xl border border-[#26272E] bg-[#0D0D10] p-4 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Radar className="h-4 w-4 text-[var(--oryvex-hi,#60A5FA)]" />
          <h3 className="text-sm font-bold text-zinc-100">{t('Cloudflare IP Scanner')}</h3>
        </div>
        <div className="flex items-center gap-2">
          <select
            value={mode}
            disabled={progress.running}
            onChange={(e) => {
              const m = e.target.value as 'cdn' | 'warp'
              setMode(m)
              setPort(m === 'warp' ? 2408 : 443)
            }}
            className="rounded-lg border border-[#26272E] bg-[#141418] px-2.5 py-1.5 text-xs text-zinc-200"
          >
            <option value="cdn">{t('Cloudflare CDN')}</option>
            <option value="warp">{t('WARP Endpoint')}</option>
          </select>
          <select
            value={port}
            disabled={progress.running}
            onChange={(e) => setPort(Number(e.target.value))}
            className="rounded-lg border border-[#26272E] bg-[#141418] px-2.5 py-1.5 text-xs text-zinc-200 font-mono"
          >
            {(mode === 'warp' ? [2408, 1701, 500, 4500] : [443, 2053, 2083, 2087, 2096, 8443]).map((p) => (
              <option key={p} value={p}>{toLocalizedDigits(p)}</option>
            ))}
          </select>
          {progress.running ? (
            <button
              type="button"
              onClick={() => void stop()}
              className="inline-flex items-center gap-1.5 rounded-lg bg-red-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-red-500 transition-colors"
            >
              <Square className="h-3.5 w-3.5" />
              {t('Stop')}
            </button>
          ) : (
            <button
              type="button"
              onClick={() => void start()}
              className="inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold text-white transition-all active:scale-95"
              style={{ backgroundColor: 'var(--oryvex-primary, #2563EB)' }}
            >
              <Play className="h-3.5 w-3.5" />
              {t('Start Scan')}
            </button>
          )}
        </div>
      </div>

      {(progress.running || progress.total > 0) && (
        <div className="space-y-1">
          <div className="flex justify-between text-[11px] text-zinc-400">
            <span>
              {t('Tested')}: {toLocalizedDigits(progress.tested)} / {toLocalizedDigits(progress.total)}
            </span>
            <span>
              {t('Clean IPs')}: {toLocalizedDigits(progress.found)} ({toLocalizedDigits(pct)}%)
            </span>
          </div>
          <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#141418]">
            <div
              className="h-full transition-all duration-200"
              style={{ width: `${pct}%`, backgroundColor: 'var(--oryvex-primary, #2563EB)' }}
            />
          </div>
        </div>
      )}

      {progress.results.length > 0 && (
        <div className="max-h-60 overflow-y-auto rounded-xl border border-[#26272E] bg-[#08080A] divide-y divide-[#26272E]">
          {progress.results.map((r) => (
            <div key={`${r.ip}:${r.port}`} className="flex items-center justify-between gap-2 px-3 py-2 text-xs">
              <div className="flex items-center gap-3 font-mono" dir="ltr">
                <span className="text-zinc-100 font-semibold">{r.ip}:{r.port}</span>
                <span className="text-emerald-400">{toLocalizedDigits(r.rttMs)} {t('ms')}</span>
                <span className="text-zinc-400">±{toLocalizedDigits(r.jitterMs)}</span>
                <span className="text-zinc-500">{toLocalizedDigits(r.lossPct)}%</span>
              </div>
              <button
                type="button"
                onClick={() => void apply(r)}
                className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-medium transition-colors ${
                  appliedIp === r.ip
                    ? 'bg-emerald-600/20 text-emerald-300 border border-emerald-500/40'
                    : 'bg-[#141418] text-zinc-200 hover:bg-zinc-800 border border-[#26272E]'
                }`}
              >
                {appliedIp === r.ip && <Check className="h-3 w-3" />}
                {appliedIp === r.ip ? t('Applied') : t('Apply')}
              </button>
            </div>
          ))}
        </div>
      )}
    </section>
  )
}
