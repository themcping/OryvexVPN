import { isRtl, t, toLocalizedDigits } from './i18n'

const LRI = String.fromCharCode(0x2066)
const PDI = String.fromCharCode(0x2069)
const ltr = (s: string) => LRI + s + PDI

export function num(n: number | string): string {
  return toLocalizedDigits(n)
}

export function msText(ms: number): string {
  return isRtl() ? `${toLocalizedDigits(Math.round(ms))} میلی‌ثانیه` : `${Math.round(ms)}ms`
}

export function bytes(n: number): string {
  return ltr(toLocalizedDigits(rawBytes(n)))
}

function rawBytes(n: number): string {
  if (n < 1024) return `${n.toFixed(0)} B`
  const units = ['KB', 'MB', 'GB', 'TB']
  let v = n / 1024
  let i = 0
  while (v >= 1024 && i < units.length - 1) {
    v /= 1024
    i++
  }
  return `${v.toFixed(v < 10 ? 1 : 0)} ${units[i]}`
}

export function mbps(v: number): string {
  return ltr(toLocalizedDigits(`${v.toFixed(v < 10 ? 1 : 0)} Mbps`))
}

export function speed(n: number): string {
  return ltr(toLocalizedDigits(`${rawBytes(n)}/s`))
}

export function duration(ms: number): string {
  const s = Math.max(0, Math.floor(ms / 1000))
  const h = Math.floor(s / 3600)
  const m = Math.floor((s % 3600) / 60)
  const sec = s % 60
  if (isRtl()) {
    const parts = h
      ? `${toLocalizedDigits(h)} ساعت و ${toLocalizedDigits(m)} دقیقه`
      : m
        ? `${toLocalizedDigits(m)} دقیقه و ${toLocalizedDigits(sec)} ثانیه`
        : `${toLocalizedDigits(sec)} ثانیه`
    return parts
  }
  return ltr(h ? `${h}h ${m}m` : m ? `${m}m ${sec}s` : `${sec}s`)
}

export function ago(time: number): string {
  return t('{time} ago', { time: duration(Date.now() - time) })
}

export function errorMessage(e: unknown): string {
  const msg = e instanceof Error ? e.message : String(e)
  return t(msg.replace(/^Error invoking remote method '[^']+': (Error: )?/, ''))
}
