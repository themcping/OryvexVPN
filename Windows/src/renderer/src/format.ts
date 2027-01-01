import { isRtl, language, t, toLocalizedDigits, type Lang } from './i18n'

const LRI = String.fromCharCode(0x2066)
const PDI = String.fromCharCode(0x2069)
const ltr = (s: string) => LRI + s + PDI

const SIZE_UNITS: Record<Lang, readonly [string, string, string, string, string]> = {
  en: ['B', 'KB', 'MB', 'GB', 'TB'],
  fa: ['بایت', 'کیلوبایت', 'مگابایت', 'گیگابایت', 'ترابایت'],
  ru: ['Б', 'КБ', 'МБ', 'ГБ', 'ТБ'],
  zh: ['B', 'KB', 'MB', 'GB', 'TB'],
}

const SPEED_UNITS: Record<Lang, readonly [string, string, string, string, string]> = {
  en: ['B/s', 'KB/s', 'MB/s', 'GB/s', 'TB/s'],
  fa: ['بایت/ثانیه', 'کیلوبایت/ثانیه', 'مگابایت/ثانیه', 'گیگابایت/ثانیه', 'ترابایت/ثانیه'],
  ru: ['Б/с', 'КБ/с', 'МБ/с', 'ГБ/с', 'ТБ/с'],
  zh: ['B/秒', 'KB/秒', 'MB/秒', 'GB/秒', 'TB/秒'],
}

const MBPS_UNIT: Record<Lang, string> = {
  en: 'Mbps',
  fa: 'مگابیت/ثانیه',
  ru: 'Мбит/с',
  zh: 'Mbps',
}

const MS_UNIT: Record<Lang, string> = {
  en: 'ms',
  fa: 'میلی‌ثانیه',
  ru: 'мс',
  zh: '毫秒',
}

export function num(n: number | string): string {
  return toLocalizedDigits(n)
}

export function msText(ms: number): string {
  const lang = language()
  const val = toLocalizedDigits(Math.round(ms))
  if (lang === 'fa' || lang === 'ru' || lang === 'zh') return `${val} ${MS_UNIT[lang]}`
  return `${val}ms`
}

function scaled(n: number): { text: string; idx: number } {
  const safe = Number.isFinite(n) && n > 0 ? n : 0
  if (safe < 1024) return { text: safe.toFixed(0), idx: 0 }
  let v = safe / 1024
  let idx = 1
  while (v >= 1024 && idx < 4) {
    v /= 1024
    idx++
  }
  return { text: v.toFixed(v < 10 ? 1 : 0), idx }
}

export function bytes(n: number): string {
  const lang = language()
  const { text, idx } = scaled(n)
  const out = `${toLocalizedDigits(text)} ${SIZE_UNITS[lang][idx]}`
  return lang === 'fa' ? out : ltr(out)
}

export function mbps(v: number): string {
  const lang = language()
  const safe = Number.isFinite(v) && v > 0 ? v : 0
  const out = `${toLocalizedDigits(safe.toFixed(safe < 10 ? 1 : 0))} ${MBPS_UNIT[lang]}`
  return lang === 'fa' ? out : ltr(out)
}

export function speed(n: number): string {
  const lang = language()
  const { text, idx } = scaled(n)
  const out = `${toLocalizedDigits(text)} ${SPEED_UNITS[lang][idx]}`
  return lang === 'fa' ? out : ltr(out)
}

export function duration(ms: number): string {
  const lang = language()
  const s = Math.max(0, Math.floor(ms / 1000))
  const h = Math.floor(s / 3600)
  const m = Math.floor((s % 3600) / 60)
  const sec = s % 60
  if (isRtl()) {
    return h
      ? `${toLocalizedDigits(h)} ساعت و ${toLocalizedDigits(m)} دقیقه`
      : m
        ? `${toLocalizedDigits(m)} دقیقه و ${toLocalizedDigits(sec)} ثانیه`
        : `${toLocalizedDigits(sec)} ثانیه`
  }
  if (lang === 'ru') {
    return ltr(h ? `${h} ч ${m} мин` : m ? `${m} мин ${sec} с` : `${sec} с`)
  }
  if (lang === 'zh') {
    return ltr(h ? `${h}小时 ${m}分` : m ? `${m}分 ${sec}秒` : `${sec}秒`)
  }
  return ltr(h ? `${h}h ${m}m` : m ? `${m}m ${sec}s` : `${sec}s`)
}

export function ago(time: number): string {
  return t('{time} ago', { time: duration(Date.now() - time) })
}

export function errorMessage(e: unknown): string {
  const raw = (e instanceof Error ? e.message : String(e)).replace(/^Error invoking remote method '[^']+': (Error: )?/, '').trim()
  const direct = t(raw)
  if (direct !== raw) return direct
  // Translate compound relay errors like "Proton VPN could not connect through any relay: ..."
  const relayMatch = raw.match(/^(.+?) could not connect through any relay:\s*(.+)$/)
  if (relayMatch) {
    const subParts = relayMatch[2].split(/;\s*/).map((part) => {
      const idx = part.indexOf(': ')
      if (idx === -1) return t(part)
      const left = part.slice(0, idx)
      const right = part.slice(idx + 2)
      return `${t(left)}: ${t(right)}`
    })
    return t('{name} could not connect through any relay: {detail}', { name: t(relayMatch[1]), detail: subParts.join('؛ ') })
  }
  return direct
}
