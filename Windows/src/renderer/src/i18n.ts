// OryvexVPN UI localization with automatic Persian digit formatting and bundled Vazirmatn font.
import { fa } from './i18n-fa'
import { ru } from './i18n-ru'
import { zh } from './i18n-zh'

export type Lang = 'en' | 'fa' | 'ru' | 'zh'

const dictionaries: Record<Lang, Record<string, string> | undefined> = { en: undefined, fa, ru, zh }
const FA_DIGITS = ['۰', '۱', '۲', '۳', '۴', '۵', '۶', '۷', '۸', '۹']

let current: Lang = 'en'

export function setLanguage(lang: Lang): void {
  current = lang
  const root = document.documentElement
  const tag = lang === 'zh' ? 'zh-CN' : lang
  if (root.lang !== tag) root.lang = tag
  const dir = lang === 'fa' ? 'rtl' : 'ltr'
  if (root.dir !== dir) root.dir = dir
}

export function language(): Lang {
  return current
}

export const isRtl = () => current === 'fa'

/** Converts ASCII digits 0-9 to Persian digits ۰-۹ when Persian UI is active. */
export function toLocalizedDigits(value: string | number): string {
  const s = String(value)
  if (current !== 'fa') return s
  return s.replace(/[0-9]/g, (d) => FA_DIGITS[d.charCodeAt(0) - 48])
}

export function t(text: string, vars?: Record<string, string | number>): string {
  let s = dictionaries[current]?.[text] ?? (current === 'en' ? (text === 'sec_unit' ? 's' : text.replace(/\bBridge\b/g, 'OryvexVPN')) : text)
  if (vars) {
    s = s.replace(/\{(\w+)\}/g, (m: string, k: string) => {
      if (!(k in vars)) return m
      return current === 'fa' ? toLocalizedDigits(vars[k]) : String(vars[k])
    })
  }
  return s
}

/** Loads bundled Vazirmatn Persian font (included directly in OryvexVPN assets). */
export function loadPersianFont(): void {
  const weights: [string, string][] = [
    ['Regular', '400'],
    ['Medium', '500'],
    ['SemiBold', '600'],
    ['Bold', '700']
  ]
  if (typeof document !== 'undefined' && document.fonts?.load) {
    void document.fonts.load('400 14px Geist')
    void document.fonts.load('600 14px Geist')
    void document.fonts.load('400 14px "Geist Mono"')
  }
  for (const [name, weight] of weights) {
    const url = new URL(`./assets/fonts/Vazirmatn-${name}.woff2`, import.meta.url).href
    const face = new FontFace('Vazirmatn', `url(${url}) format('woff2')`, { weight, display: 'swap' })
    face.load().then(
      (f) => document.fonts.add(f),
      () => undefined
    )
  }
}
