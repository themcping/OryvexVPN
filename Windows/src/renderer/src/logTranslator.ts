import type { Lang } from './i18n'
import { toLocalizedDigits } from './i18n'

type PatternRule = [RegExp, Record<Exclude<Lang, 'en'>, string | ((...args: string[]) => string)>]

const RULES: PatternRule[] = [
  [/inbound connection from (\S+)/i, {
    fa: (_, a) => `اتصال ورودی از ${a}`,
    ru: (_, a) => `Входящее подключение от ${a}`,
    zh: (_, a) => `入站连接来自 ${a}`,
  }],
  [/inbound connection to (\S+)/i, {
    fa: (_, a) => `اتصال ورودی به ${a}`,
    ru: (_, a) => `Входящее подключение к ${a}`,
    zh: (_, a) => `入站连接目标 ${a}`,
  }],
  [/outbound connection to (\S+)/i, {
    fa: (_, a) => `اتصال خروجی به ${a}`,
    ru: (_, a) => `Исходящее подключение к ${a}`,
    zh: (_, a) => `出站连接至 ${a}`,
  }],
  [/found process path:\s*(.+)/i, {
    fa: (_, p) => `مسیر برنامه شناسایی شد: ${p}`,
    ru: (_, p) => `Найден путь процесса: ${p}`,
    zh: (_, p) => `检测到进程路径：${p}`,
  }],
  [/Real connectivity verified on attempt (\d+)\/(\d+)\s*\((\d+)\s*ms\)/i, {
    fa: (_, a, b, ms) => `اتصال واقعی اینترنت در تلاش ${toLocalizedDigits(a)}/${toLocalizedDigits(b)} تایید شد (${toLocalizedDigits(ms)} میلی‌ثانیه)`,
    ru: (_, a, b, ms) => `Реальное подключение подтверждено с попытки ${a}/${b} (${ms} мс)`,
    zh: (_, a, b, ms) => `第 ${a}/${b} 次尝试验证真实连通性成功（${ms} 毫秒）`,
  }],
  [/wg candidate ok\s+(?:endpoint=)?(\S+:\d+)(?:.*?rtt=([\d.]+)(ms|s))?/i, {
    fa: (_, ep, rtt, u) => `اندپوینت سالم WARP پیدا شد: ${ep}${rtt ? ` (پینگ ${toLocalizedDigits(rtt)} ${u === 's' ? 'ثانیه' : 'میلی‌ثانیه'})` : ''}`,
    ru: (_, ep, rtt, u) => `Найден рабочий эндпоинт WARP: ${ep}${rtt ? ` (${rtt} ${u === 's' ? 'с' : 'мс'})` : ''}`,
    zh: (_, ep, rtt, u) => `发现可用 WARP 端点：${ep}${rtt ? `（延迟 ${rtt}${u === 's' ? '秒' : '毫秒'}）` : ''}`,
  }],
  [/scan mode=(\w+).*candidates=(\d+)/i, {
    fa: (_, m, n) => `شروع اسکن WARP (حالت ${m} · ${toLocalizedDigits(n)} کاندیدا)`,
    ru: (_, m, n) => `Запуск сканирования WARP (режим ${m} · ${n} кандидатов)`,
    zh: (_, m, n) => `开始扫描 WARP（模式 ${m} · ${n} 个候选）`,
  }],
  [/using cloudflare edge (\S+)/i, {
    fa: (_, ep) => `اتصال به لبه کلودفلر ${ep}`,
    ru: (_, ep) => `Подключение к узлу Cloudflare ${ep}`,
    zh: (_, ep) => `正在使用 Cloudflare 边缘节点 ${ep}`,
  }],
  [/TLS handshake:\s*context canceled/i, {
    fa: 'دست‌دهی TLS لغو شد (قطع موقت مسیر)',
    ru: 'TLS-рукопожатие отменено',
    zh: 'TLS 握手已取消',
  }],
  [/Access is denied\.?\s*\(os error 5\)/i, {
    fa: 'خطای دسترسی فایل در ویندوز (os error 5)',
    ru: 'Отказано в доступе (os error 5)',
    zh: '拒绝访问（os error 5）',
  }],
  [/connection reset by peer/i, {
    fa: 'اتصال توسط سرور مقابل ریست شد',
    ru: 'Соединение сброшено удалённой стороной',
    zh: '连接被对端重置',
  }],
  [/connection refused/i, {
    fa: 'اتصال رد شد (پورت بسته است)',
    ru: 'В подключении отказано',
    zh: '连接被拒绝',
  }],
  [/i\/o timeout|context deadline exceeded/i, {
    fa: 'زمان انتظار اتصال به پایان رسید (Timeout)',
    ru: 'Превышено время ожидания подключения',
    zh: '连接超时',
  }],
  [/no such host/i, {
    fa: 'نام دامنه پیدا نشد (خطای DNS)',
    ru: 'Хост не найден (ошибка DNS)',
    zh: '找不到主机（DNS 错误）',
  }],
  [/operation was canceled/i, {
    fa: 'عملیات اتصال لغو شد',
    ru: 'Операция отменена',
    zh: '操作已取消',
  }],
  [/Connecting was cancelled/i, {
    fa: 'فرآیند اتصال لغو شد',
    ru: 'Подключение отменено',
    zh: '连接已取消',
  }],
  [/core started \(local API port (\d+)\)/i, {
    fa: (_, p) => `هسته اجرا شد (پورت محلی API: ${toLocalizedDigits(p)})`,
    ru: (_, p) => `Ядро запущено (локальный порт API: ${p})`,
    zh: (_, p) => `核心已启动（本地 API 端口 ${p}）`,
  }],
  [/the core stopped \(exit code (\d+)\)/i, {
    fa: (_, c) => `هسته متوقف شد (کد خروج ${toLocalizedDigits(c)})`,
    ru: (_, c) => `Ядро остановлено (код выхода ${c})`,
    zh: (_, c) => `核心已停止（退出码 ${c}）`,
  }],
  [/Public configs:\s*the lists can't be reached directly, trying through WARP/i, {
    fa: 'کانفیگ‌های عمومی: دسترسی مستقیم به لیست‌ها ممکن نیست، تلاش از طریق WARP',
    ru: 'Публичные конфиги: нет прямого доступа к спискам, пробуем через WARP',
    zh: '公共配置：无法直连列表，正在通过 WARP 尝试',
  }],
  [/Public configs WARP fetch skipped:\s*(.+)/i, {
    fa: (_, e) => `دریافت کانفیگ‌های عمومی از طریق WARP رد شد: ${e}`,
    ru: (_, e) => `Загрузка публичных конфигов через WARP пропущена: ${e}`,
    zh: (_, e) => `已跳过通过 WARP 获取公共配置：${e}`,
  }],
  [/^Connecting to (.+)$/i, {
    fa: (_, x) => `در حال اتصال به ${x}`,
    ru: (_, x) => `Подключение к ${x}`,
    zh: (_, x) => `正在连接到 ${x}`,
  }],
  [/^Connected to (.+)$/i, {
    fa: (_, x) => `متصل شد به ${x}`,
    ru: (_, x) => `Подключено к ${x}`,
    zh: (_, x) => `已连接到 ${x}`,
  }],
  [/^Starting the VPN adapter$/i, {
    fa: 'در حال راه‌اندازی آداپتور شبکه VPN',
    ru: 'Запуск сетевого адаптера VPN',
    zh: '正在启动 VPN 虚拟网卡',
  }],
  [/^Starting the VPN$/i, {
    fa: 'در حال راه‌اندازی VPN',
    ru: 'Запуск VPN',
    zh: '正在启动 VPN',
  }],
  [/^Checking your network$/i, {
    fa: 'در حال بررسی وضعیت شبکه شما',
    ru: 'Проверка вашей сети',
    zh: '正在检测您的网络',
  }],
  [/^Mirror sync/i, {
    fa: 'همگام‌سازی میرور',
    ru: 'Синхронизация зеркала',
    zh: '镜像同步',
  }],
]

const cache = new Map<string, string>()
const inflight = new Map<string, Promise<string>>()
const MAX_CACHE = 800
let activeRequests = 0
const queue: Array<() => void> = []

function enqueue<T>(task: () => Promise<T>): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const run = () => {
      activeRequests++
      task()
        .then(resolve, reject)
        .finally(() => {
          activeRequests--
          const next = queue.shift()
          if (next) next()
        })
    }
    if (activeRequests < 2) run()
    else queue.push(run)
  })
}

function apiLangCode(lang: Lang): string {
  if (lang === 'zh') return 'zh-CN'
  return lang
}

/** Instant offline rule-based translation. Returns { text, matched }. */
export function translateLogInstant(line: string, lang: Lang): { text: string; matched: boolean } {
  if (lang === 'en' || !line.trim()) return { text: line, matched: true }
  const cacheKey = `${lang}:${line}`
  const cached = cache.get(cacheKey)
  if (cached) return { text: cached, matched: true }

  let out = line
  let matched = false
  for (const [re, map] of RULES) {
    if (re.test(out)) {
      const repl = map[lang]
      out = typeof repl === 'function' ? out.replace(re, repl) : out.replace(re, repl)
      matched = true
    }
  }
  if (matched) {
    if (cache.size >= MAX_CACHE) {
      const first = cache.keys().next().value
      if (first) cache.delete(first)
    }
    cache.set(cacheKey, out)
  }
  return { text: out, matched }
}

/** Returns true if a log line still has untranslated English prose worth sending to a free translate API. */
export function needsRemoteTranslation(line: string, lang: Lang): boolean {
  if (lang === 'en') return false
  // Strip timestamps, IPs, URLs, hex/UUIDs before checking for English words
  const stripped = line
    .replace(/\b\d{4}[-/]\d{2}[-/]\d{2}\b/g, ' ')
    .replace(/\b\d{1,3}(?:\.\d{1,3}){3}(?::\d+)?\b/g, ' ')
    .replace(/[a-f0-9]{8}-[a-f0-9-]{27}/gi, ' ')
    .replace(/https?:\/\/\S+/gi, ' ')
  const words = stripped.match(/\b[A-Za-z]{3,}\b/g)
  return Boolean(words && words.length >= 2)
}

async function fetchWithTimeout(url: string, ms = 4500): Promise<Response> {
  const ctrl = new AbortController()
  const timer = window.setTimeout(() => ctrl.abort(), ms)
  try {
    return await fetch(url, { signal: ctrl.signal })
  } finally {
    window.clearTimeout(timer)
  }
}

/** Multi-API free translation fallback: Google GTX -> MyMemory -> Lingva (ml) -> Lingva (lunar). */
export async function translateLogRemote(line: string, lang: Lang): Promise<string> {
  if (lang === 'en') return line
  const cacheKey = `${lang}:${line}`
  const existing = cache.get(cacheKey)
  if (existing) return existing
  const pending = inflight.get(cacheKey)
  if (pending) return pending

  const tl = apiLangCode(lang)
  const q = encodeURIComponent(line.slice(0, 420))

  const promise = enqueue(async () => {
    const providers: Array<() => Promise<string | null>> = [
      // 1. Google Translate free GTX endpoint
      async () => {
        const res = await fetchWithTimeout(`https://translate.googleapis.com/translate_a/single?client=gtx&sl=en&tl=${tl}&dt=t&q=${q}`)
        if (!res.ok) return null
        const data = (await res.json()) as unknown
        if (!Array.isArray(data) || !Array.isArray(data[0])) return null
        const joined = (data[0] as Array<[string]>).map((p) => p?.[0] ?? '').join('').trim()
        return joined || null
      },
      // 2. MyMemory free API
      async () => {
        const res = await fetchWithTimeout(`https://api.mymemory.translated.net/get?q=${q}&langpair=en|${tl}`)
        if (!res.ok) return null
        const data = (await res.json()) as { responseData?: { translatedText?: string } }
        const text = data?.responseData?.translatedText?.trim()
        return text && !/MYMEMORY WARNING/i.test(text) ? text : null
      },
      // 3. Lingva public mirror #1
      async () => {
        const res = await fetchWithTimeout(`https://lingva.ml/api/v1/en/${tl}/${q}`)
        if (!res.ok) return null
        const data = (await res.json()) as { translation?: string }
        return data?.translation?.trim() || null
      },
      // 4. Lingva public mirror #2
      async () => {
        const res = await fetchWithTimeout(`https://lingva.lunar.icu/api/v1/en/${tl}/${q}`)
        if (!res.ok) return null
        const data = (await res.json()) as { translation?: string }
        return data?.translation?.trim() || null
      },
    ]

    for (const provider of providers) {
      try {
        const translated = await provider()
        if (translated) {
          const finalOut = lang === 'fa' ? toLocalizedDigits(translated) : translated
          if (cache.size >= MAX_CACHE) {
            const first = cache.keys().next().value
            if (first) cache.delete(first)
          }
          cache.set(cacheKey, finalOut)
          return finalOut
        }
      } catch {
        // Try next free provider
      }
    }
    return line
  }).finally(() => {
    inflight.delete(cacheKey)
  })

  inflight.set(cacheKey, promise)
  return promise
}
