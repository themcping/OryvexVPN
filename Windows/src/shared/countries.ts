/**
 * Resolves a server's ISO-3166 alpha-2 country code immediately upon fetch/parse from:
 *  1) Flag emoji ("🇩🇪 Germany"),
 *  2) Country or city names in English, Persian, Russian, or Simplified Chinese,
 *  3) Standalone uppercase 2-letter ISO codes ("DE-1", "NL | Reality"),
 *  4) URI fragment / VMess remark (`ps`) / hostname ccTLD fallback (e.g. `.de`, `.nl`).
 * Mirror of Android's Regions.kt so Android and Windows resolve identical flags & countries before connecting.
 */

const COUNTRY_PATTERNS: ReadonlyArray<[string, RegExp]> = [
  ['DE', /(?:^|[^\p{L}])(?:germany|deutschland|frankfurt|berlin|falkenstein|nuremberg|nürnberg|munich|münchen|آلمان|فرانکفورت|برلین|германия|франкфурт)(?:$|[^\p{L}])|(?:德国|法兰克福)/iu],
  ['NL', /(?:^|[^\p{L}])(?:netherlands|holland|amsterdam|rotterdam|هلند|آمستردام|нидерланды|амстердам)(?:$|[^\p{L}])|(?:荷兰|阿姆斯特丹)/iu],
  ['FI', /(?:^|[^\p{L}])(?:finland|helsinki|فنلاند|هلسینکی|финляндия|хельсинки)(?:$|[^\p{L}])|(?:芬兰|赫尔辛基)/iu],
  ['FR', /(?:^|[^\p{L}])(?:france|paris|marseille|strasbourg|فرانسه|پاریس|франция|париж)(?:$|[^\p{L}])|(?:法国|巴黎)/iu],
  ['GB', /(?:^|[^\p{L}])(?:united kingdom|england|london|britain|manchester|انگلیس|انگلستان|لندن|بریتانیا|великобритания|лондон)(?:$|[^\p{L}])|(?:英国|伦敦)/iu],
  ['US', /(?:^|[^\p{L}])(?:united states|usa|america|new york|los angeles|chicago|dallas|miami|seattle|san jose|ashburn|atlanta|phoenix|silicon valley|آمریکا|امریکا|نیویورک|сша|нью-йорк)(?:$|[^\p{L}])|(?:美国|洛杉矶|纽约|西雅图)/iu],
  ['CA', /(?:^|[^\p{L}])(?:canada|toronto|montreal|vancouver|کانادا|تورنتو|مونترال|канада|торонто)(?:$|[^\p{L}])|(?:加拿大|多伦多)/iu],
  ['TR', /(?:^|[^\p{L}])(?:turkey|türkiye|turkiye|istanbul|ankara|izmir|ترکیه|استانبول|турция|стамбул)(?:$|[^\p{L}])|(?:土耳其|伊斯坦布尔)/iu],
  ['SE', /(?:^|[^\p{L}])(?:sweden|stockholm|سوئد|استکهلم|швеция|стокгольм)(?:$|[^\p{L}])|(?:瑞典|斯德哥尔摩)/iu],
  ['CH', /(?:^|[^\p{L}])(?:switzerland|zurich|zürich|geneva|سوئیس|زوریخ|швейцария|цюрих)(?:$|[^\p{L}])|(?:瑞士|苏黎世)/iu],
  ['AT', /(?:^|[^\p{L}])(?:austria|vienna|wien|اتریش|وین|австрия|вена)(?:$|[^\p{L}])|(?:奥地利|维也纳)/iu],
  ['PL', /(?:^|[^\p{L}])(?:poland|warsaw|لهستان|ورشو|польша|варшава)(?:$|[^\p{L}])|(?:波兰|华沙)/iu],
  ['SG', /(?:^|[^\p{L}])(?:singapore|سنگاپور|сингапур)(?:$|[^\p{L}])|(?:新加坡)/iu],
  ['JP', /(?:^|[^\p{L}])(?:japan|tokyo|osaka|ژاپن|توکیو|япония|токио)(?:$|[^\p{L}])|(?:日本|东京|大阪)/iu],
  ['HK', /(?:^|[^\p{L}])(?:hong kong|hongkong|هنگ‌کنگ|هنگ کنگ|гонконг)(?:$|[^\p{L}])|(?:香港)/iu],
  ['TW', /(?:^|[^\p{L}])(?:taiwan|taipei|تایوان|тайвань)(?:$|[^\p{L}])|(?:台湾|台北)/iu],
  ['AE', /(?:^|[^\p{L}])(?:united arab emirates|uae|dubai|امارات|دبی|دوبی|оаэ|дубай)(?:$|[^\p{L}])|(?:阿联酋|迪拜)/iu],
  ['IT', /(?:^|[^\p{L}])(?:italy|milan|milano|rome|ایتالیا|میلان|италия|милан)(?:$|[^\p{L}])|(?:意大利|米兰)/iu],
  ['ES', /(?:^|[^\p{L}])(?:spain|madrid|barcelona|اسپانیا|مادرید|испания|мадрид)(?:$|[^\p{L}])|(?:西班牙|马德里)/iu],
  ['NO', /(?:^|[^\p{L}])(?:norway|oslo|نروژ|اسلو|норвегия|осло)(?:$|[^\p{L}])|(?:挪威|奥斯陆)/iu],
  ['DK', /(?:^|[^\p{L}])(?:denmark|copenhagen|دانمارک|کپنهاگ|дания|копенгаген)(?:$|[^\p{L}])|(?:丹麦|哥本哈根)/iu],
  ['AU', /(?:^|[^\p{L}])(?:australia|sydney|melbourne|استرالیا|سیدنی|австралия|сидней)(?:$|[^\p{L}])|(?:澳大利亚|悉尼)/iu],
  ['KR', /(?:^|[^\p{L}])(?:korea|seoul|کره|سئول|корея|сеул)(?:$|[^\p{L}])|(?:韩国|首尔)/iu],
  ['IN', /(?:^|[^\p{L}])(?:india|mumbai|bangalore|delhi|هند|بمبئی|индия|мумбаи)(?:$|[^\p{L}])|(?:印度|孟买)/iu],
  ['BR', /(?:^|[^\p{L}])(?:brazil|sao paulo|são paulo|برزیل|бразилия)(?:$|[^\p{L}])|(?:巴西)/iu],
  ['RU', /(?:^|[^\p{L}])(?:russia|moscow|saint petersburg|روسیه|مسکو|россия|москва)(?:$|[^\p{L}])|(?:俄罗斯|莫斯科)/iu],
  ['UA', /(?:^|[^\p{L}])(?:ukraine|kyiv|kiev|اوکراین|украина)(?:$|[^\p{L}])|(?:乌克兰)/iu],
  ['RO', /(?:^|[^\p{L}])(?:romania|bucharest|رومانی|румыния)(?:$|[^\p{L}])|(?:罗马尼亚)/iu],
  ['BG', /(?:^|[^\p{L}])(?:bulgaria|sofia|بلغارستان|болгария)(?:$|[^\p{L}])|(?:保加利亚)/iu],
  ['CZ', /(?:^|[^\p{L}])(?:czech|prague|چک|پراگ|чехия|прага)(?:$|[^\p{L}])|(?:捷克|布拉格)/iu],
  ['HU', /(?:^|[^\p{L}])(?:hungary|budapest|مجارستان|венгрия)(?:$|[^\p{L}])|(?:匈牙利)/iu],
  ['IE', /(?:^|[^\p{L}])(?:ireland|dublin|ایرلند|دوبلین|ирландия|дублин)(?:$|[^\p{L}])|(?:爱尔兰|都柏林)/iu],
  ['BE', /(?:^|[^\p{L}])(?:belgium|brussels|بلژیک|بروکسل|бельгия|брюссель)(?:$|[^\p{L}])|(?:比利时|布鲁塞尔)/iu],
  ['PT', /(?:^|[^\p{L}])(?:portugal|lisbon|پرتغال|лиссабон|португалия)(?:$|[^\p{L}])|(?:葡萄牙)/iu],
  ['GR', /(?:^|[^\p{L}])(?:greece|athens|یونان|آتن|греция|афины)(?:$|[^\p{L}])|(?:希腊|雅典)/iu],
  ['EE', /(?:^|[^\p{L}])(?:estonia|tallinn|استونی|эстония)(?:$|[^\p{L}])|(?:爱沙尼亚)/iu],
  ['LV', /(?:^|[^\p{L}])(?:latvia|riga|لتونی|латвия)(?:$|[^\p{L}])|(?:拉脱维亚)/iu],
  ['LT', /(?:^|[^\p{L}])(?:lithuania|vilnius|لیتوانی|литва)(?:$|[^\p{L}])|(?:立陶宛)/iu],
  ['SK', /(?:^|[^\p{L}])(?:slovakia|bratislava|اسلواکی|словакия)(?:$|[^\p{L}])|(?:斯洛伐克)/iu],
  ['HR', /(?:^|[^\p{L}])(?:croatia|zagreb|کرواسی|хорватия)(?:$|[^\p{L}])|(?:克罗地亚)/iu],
  ['RS', /(?:^|[^\p{L}])(?:serbia|belgrade|صربستان|сербия)(?:$|[^\p{L}])|(?:塞尔维亚)/iu],
  ['AL', /(?:^|[^\p{L}])(?:albania|tirana|آلبانی|албания)(?:$|[^\p{L}])|(?:阿尔巴尼亚)/iu],
  ['MD', /(?:^|[^\p{L}])(?:moldova|chisinau|مولداوی|молдова)(?:$|[^\p{L}])|(?:摩尔多瓦)/iu],
  ['NZ', /(?:^|[^\p{L}])(?:new zealand|auckland|نیوزیلند|новая зеландия)(?:$|[^\p{L}])|(?:新西兰)/iu],
  ['MX', /(?:^|[^\p{L}])(?:mexico|مکزیک|мексика)(?:$|[^\p{L}])|(?:墨西哥)/iu],
  ['CL', /(?:^|[^\p{L}])(?:chile|santiago|شیلی|чили)(?:$|[^\p{L}])|(?:智利)/iu],
  ['CO', /(?:^|[^\p{L}])(?:colombia|bogota|کلمبیا|колумбия)(?:$|[^\p{L}])|(?:哥伦比亚)/iu],
  ['PE', /(?:^|[^\p{L}])(?:peru|lima|پرو|перу)(?:$|[^\p{L}])|(?:秘鲁)/iu],
  ['ID', /(?:^|[^\p{L}])(?:indonesia|jakarta|اندونزی|индонезия)(?:$|[^\p{L}])|(?:印度尼西亚)/iu],
  ['MY', /(?:^|[^\p{L}])(?:malaysia|kuala lumpur|مالزی|малайзия)(?:$|[^\p{L}])|(?:马来西亚)/iu],
  ['TH', /(?:^|[^\p{L}])(?:thailand|bangkok|تایلند|таиланд)(?:$|[^\p{L}])|(?:泰国|曼谷)/iu],
  ['PH', /(?:^|[^\p{L}])(?:philippines|manila|فیلیپین|филиппины)(?:$|[^\p{L}])|(?:菲律宾)/iu],
  ['IL', /(?:^|[^\p{L}])(?:israel|tel aviv|اسرائیل|израиль)(?:$|[^\p{L}])|(?:以色列)/iu],
  ['ZA', /(?:^|[^\p{L}])(?:south africa|johannesburg|آفریقای جنوبی|юар)(?:$|[^\p{L}])|(?:南非)/iu],
  ['AM', /(?:^|[^\p{L}])(?:armenia|yerevan|ارمنستان|армения)(?:$|[^\p{L}])|(?:亚美尼亚)/iu],
  ['GE', /(?:^|[^\p{L}])(?:georgia|tbilisi|گرجستان|грузия)(?:$|[^\p{L}])|(?:格鲁吉亚)/iu],
  ['KZ', /(?:^|[^\p{L}])(?:kazakhstan|almaty|قزاقستان|казахстан)(?:$|[^\p{L}])|(?:哈萨克斯坦)/iu],
  ['LU', /(?:^|[^\p{L}])(?:luxembourg|لوکزامبورگ|люксембург)(?:$|[^\p{L}])|(?:卢森堡)/iu],
  ['IS', /(?:^|[^\p{L}])(?:iceland|reykjavik|ایسلند|исландия)(?:$|[^\p{L}])|(?:冰岛)/iu]
]

const KNOWN_CODES = new Set<string>([...COUNTRY_PATTERNS.map(([c]) => c), 'UK'])

function flagIn(text: string): string | undefined {
  const cps = Array.from(text, (ch) => ch.codePointAt(0) ?? 0)
  for (let i = 0; i < cps.length - 1; i++) {
    const a = cps[i] - 0x1f1e6
    const b = cps[i + 1] - 0x1f1e6
    if (a >= 0 && a <= 25 && b >= 0 && b <= 25) {
      const code = String.fromCharCode(65 + a, 65 + b)
      if (code !== 'IR') return code
    }
  }
  return undefined
}

export function guessCountryFromName(name?: string): string | undefined {
  if (!name || !name.trim()) return undefined
  const byFlag = flagIn(name)
  if (byFlag) return byFlag
  for (const [code, rx] of COUNTRY_PATTERNS) {
    if (rx.test(name)) return code
  }
  for (const m of name.matchAll(/(?:^|[^A-Za-z])([A-Z]{2})(?:$|[^A-Za-z])/g)) {
    const code = m[1]
    if (KNOWN_CODES.has(code)) return code === 'UK' ? 'GB' : code
  }
  return undefined
}

export function guessCountryFromHost(host?: string): string | undefined {
  if (!host) return undefined
  const clean = host.trim().replace(/^\[|\]$/g, '').toLowerCase()
  if (!clean || /^[0-9.:]+$/.test(clean)) return undefined
  const parts = clean.split('.')
  const tld = parts[parts.length - 1]?.toUpperCase()
  if (tld && KNOWN_CODES.has(tld)) return tld === 'UK' ? 'GB' : tld
  const first = parts[0] ?? ''
  const prefix = first.match(/^([a-z]{2})[-_]?\d+$/)?.[1]?.toUpperCase()
  if (prefix && KNOWN_CODES.has(prefix)) return prefix === 'UK' ? 'GB' : prefix
  return undefined
}

function decodeBase64Safe(b64: string): string | undefined {
  try {
    const norm = b64.replace(/-/g, '+').replace(/_/g, '/')
    const pad = norm.length % 4 ? '='.repeat(4 - (norm.length % 4)) : ''
    if (typeof atob === 'function') {
      const bin = atob(norm + pad)
      return new TextDecoder().decode(Uint8Array.from(bin, (c) => c.charCodeAt(0)))
    }
    const nodeBuf = (globalThis as { Buffer?: { from(s: string, enc: string): { toString(enc: string): string } } }).Buffer
    if (nodeBuf) return nodeBuf.from(norm + pad, 'base64').toString('utf8')
  } catch {
    return undefined
  }
  return undefined
}

export function guessCountryFromLink(link?: string): string | undefined {
  if (!link) return undefined
  const trimmed = link.trim()
  if (!trimmed) return undefined
  if (/^vmess:\/\//i.test(trimmed)) {
    const body = trimmed.slice('vmess://'.length).split('#')[0]
    const decoded = decodeBase64Safe(body)
    if (decoded) {
      try {
        const j = JSON.parse(decoded) as { ps?: string; add?: string }
        const fromPs = guessCountryFromName(j.ps)
        if (fromPs) return fromPs
        const fromAdd = guessCountryFromHost(j.add)
        if (fromAdd) return fromAdd
      } catch {
        // ignore invalid json
      }
    }
  }
  const hashIdx = trimmed.indexOf('#')
  if (hashIdx >= 0 && hashIdx + 1 < trimmed.length) {
    const rawFrag = trimmed.slice(hashIdx + 1)
    let frag = rawFrag
    try {
      frag = decodeURIComponent(rawFrag)
    } catch {
      // keep raw fragment
    }
    const fromFrag = guessCountryFromName(frag)
    if (fromFrag) return fromFrag
  }
  const afterScheme = trimmed.split('://')[1]?.split('#')[0]?.split('?')[0] ?? ''
  const hostPart = afterScheme.split('@').pop()?.split('/')[0]?.split(':')[0]
  return guessCountryFromHost(hostPart)
}

export function resolveServerCountry(name?: string, host?: string, link?: string, exit?: string): string | undefined {
  return exit || guessCountryFromName(name) || guessCountryFromLink(link) || guessCountryFromHost(host)
}

/**
 * Removes Unicode Regional Indicator flag emojis (e.g. 🇩🇪, 🇺🇸) from a server name so Windows
 * never renders ugly tiny 2-letter glyphs ("DE") next to our crisp SVG <Flag>/<RoundFlag> icon,
 * and cleans up leftover empty pipe separators ("ZEUS |  | DLJ" -> "ZEUS | DLJ").
 */
export function cleanServerDisplayName(name?: string): string {
  if (!name) return ''
  const stripped = name
    .replace(/[\u{1F1E6}-\u{1F1FF}]{2}/gu, '')
    .replace(/\s*\|\s*\|\s*/g, ' | ')
    .replace(/^\s*\|\s*|\s*\|\s*$/g, '')
    .replace(/\s{2,}/g, ' ')
    .trim()
  return stripped || name.trim()
}

const AUTO_LOCATION_TOKENS = new Set([
  '',
  'auto',
  'automatic',
  'fastest',
  'any',
  'recommended',
  'خودکار',
  'سریع‌ترین',
  'سریعترین',
  'هر کشوری',
  'پیشنهادی',
  'авто',
  'быстрый',
  'любая',
  '自动',
  '最快',
  '任意'
])


/**
 * Strictly separates UI display names (in any language) from canonical backend routing codes.
 * 100% mirror of Android Ways.normalizeLocation(kind, raw).
 */
export function normalizeLocationCode(kind: string, raw?: string): string | undefined {
  const trimmed = (raw ?? '').trim()
  if (!trimmed || AUTO_LOCATION_TOKENS.has(trimmed.toLowerCase())) {
    return kind === 'warp' ? 'fastest' : undefined
  }
  if (kind === 'warp') return trimmed
  if (kind === 'lantern' || kind === 'psiphon' || kind === 'proton' || kind === 'tor' || kind === 'vpngate' || kind === 'firefox') {
    if (/^[A-Za-z]{2}$/.test(trimmed)) return trimmed.toUpperCase()
    const guessed = guessCountryFromName(trimmed)
    return guessed ? guessed.toUpperCase() : trimmed.toUpperCase()
  }
  if (kind === 'veepn' || kind === 'onevpn') {
    if (/^[A-Za-z]{2}$/.test(trimmed)) return trimmed.toUpperCase()
    if (!trimmed.includes('-') && !trimmed.includes('_') && (/[^\x00-\x7F]/.test(trimmed) || trimmed.includes(' '))) {
      const guessed = guessCountryFromName(trimmed)
      if (guessed) return guessed.toUpperCase()
    }
    return trimmed
  }
  return trimmed
}
