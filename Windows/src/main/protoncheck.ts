// Proton's own check that a person is signing in (its captcha), on Proton's page, in an isolated
// OryvexVPN window. The page goes through the same way in as the sign-in (`proxyPort`): Proton's site
// is filtered in Iran, and its token only counts from the address that asked for it. The window has an
// in-memory session of its own, so nothing persists and nothing else in OryvexVPN goes through that proxy.
//
// The page posts its answer as a message to the window:
// HUMAN_VERIFICATION_SUCCESS with the token, CLOSE, or ERROR. OryvexVPN listens for those messages in the
// page and hands them over through the page's console, with a mark of its own.
import { BrowserWindow, dialog, session } from 'electron'
import type { ProtonCheckAnswer } from './proton'

const MARK = 'ORYVEX-PROTON-HV '
const PARTITION = 'proton-check'
const CHROME_UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36'

/** Domains allowed to load/navigate inside Proton's human verification challenge. */
const ALLOWED_NAV_HOST =
  /^https:\/\/(([a-z0-9-]+\.)*(proton\.me|protonvpn\.com|hcaptcha\.com|recaptcha\.net|gstatic\.com)|challenges\.cloudflare\.com|www\.google\.com\/recaptcha)\b/i

/** Runs in Proton's page once it has loaded: forwards window messages to console with OryvexVPN's mark. */
const LISTEN = `(() => {
  if (window.__oryvexHv) return
  window.__oryvexHv = true
  window.addEventListener('message', (e) => {
    try {
      const text = typeof e.data === 'string' ? e.data : JSON.stringify(e.data)
      if (text && text.length < 20000) console.log(${JSON.stringify(MARK)} + text)
    } catch {}
  })
})()`

interface Texts {
  dir: 'rtl' | 'ltr'
  acceptLang: string
  title: string
  loading: string
  loadingHint: string
  retry: string
  loadErrorTitle: string
  problem: (why: string) => string
  stopQuestion: string
  stop: string
  keepGoing: string
}

function texts(lang: string | boolean): Texts {
  const code = typeof lang === 'boolean' ? (lang ? 'fa' : 'en') : lang
  if (code === 'fa') {
    return {
      dir: 'rtl',
      acceptLang: 'fa-IR,fa;q=0.9,en-US;q=0.8,en;q=0.7',
      title: 'تأیید هویت انسانی Proton',
      loading: 'در حال بارگذاری صفحه تأیید Proton…',
      loadingHint: 'اتصال از طریق تونل امن برقرار است؛ لطفاً چند لحظه صبر کنید.',
      retry: 'تلاش مجدد',
      loadErrorTitle: 'صفحه تأیید بارگذاری نشد',
      problem: (why) => `بررسی به مشکل خورد: ${why}`,
      stopQuestion: 'ورود به Proton VPN متوقف شود؟',
      stop: 'توقف',
      keepGoing: 'ادامه'
    }
  }
  if (code === 'ru') {
    return {
      dir: 'ltr',
      acceptLang: 'ru-RU,ru;q=0.9,en-US;q=0.8,en;q=0.7',
      title: 'Проверка Proton',
      loading: 'Загрузка проверки Proton…',
      loadingHint: 'Подключение через безопасный туннель, подождите немного.',
      retry: 'Повторить',
      loadErrorTitle: 'Не удалось загрузить страницу проверки',
      problem: (why) => `Ошибка проверки: ${why}`,
      stopQuestion: 'Остановить вход в Proton VPN?',
      stop: 'Остановить',
      keepGoing: 'Продолжить'
    }
  }
  if (code === 'zh') {
    return {
      dir: 'ltr',
      acceptLang: 'zh-CN,zh;q=0.9,en-US;q=0.8,en;q=0.7',
      title: 'Proton 人机验证',
      loading: '正在加载 Proton 验证页面…',
      loadingHint: '正在通过安全隧道连接，请稍候。',
      retry: '重试',
      loadErrorTitle: '验证页面加载失败',
      problem: (why) => `验证出错：${why}`,
      stopQuestion: '停止登录 Proton VPN？',
      stop: '停止',
      keepGoing: '继续'
    }
  }
  return {
    dir: 'ltr',
    acceptLang: 'en-US,en;q=0.9',
    title: 'Proton Human Verification',
    loading: 'Loading Proton verification…',
    loadingHint: 'Connecting through the secure tunnel; this may take a moment.',
    retry: 'Retry',
    loadErrorTitle: 'Could not load verification page',
    problem: (why) => `Verification error: ${why}`,
    stopQuestion: 'Stop signing in to Proton VPN?',
    stop: 'Stop',
    keepGoing: 'Keep going'
  }
}

function escapeHtml(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
}

/** Branded matte-dark loading screen shown immediately so the window is never a blank black box. */
function loadingHtml(words: Texts): string {
  return `<!DOCTYPE html>
<html dir="${words.dir}">
<head>
<meta charset="utf-8" />
<style>
  * { box-sizing: border-box; margin: 0; padding: 0; }
  html, body {
    height: 100%; background: #0B0F17; color: #F1F5F9;
    font-family: system-ui, -apple-system, 'Segoe UI', Tahoma, sans-serif;
    display: flex; align-items: center; justify-content: center;
    user-select: none; overflow: hidden;
  }
  .box {
    text-align: center; padding: 28px 24px; max-width: 360px;
    background: #111827; border: 1px solid #1E293B; border-radius: 18px;
    animation: fadeIn 220ms cubic-bezier(0.16, 1, 0.3, 1) both;
  }
  .spinner {
    width: 36px; height: 36px; margin: 0 auto 16px;
    border: 3px solid #1E293B; border-top-color: #3B82F6;
    border-radius: 50%; animation: spin 0.8s linear infinite;
  }
  h1 { font-size: 15px; font-weight: 600; margin-bottom: 8px; }
  p { font-size: 12.5px; color: #94A3B8; line-height: 1.6; }
  @keyframes spin { to { transform: rotate(360deg); } }
  @keyframes fadeIn { from { opacity: 0; transform: translateY(6px); } to { opacity: 1; transform: none; } }
</style>
</head>
<body>
  <div class="box">
    <div class="spinner"></div>
    <h1>${escapeHtml(words.loading)}</h1>
    <p>${escapeHtml(words.loadingHint)}</p>
  </div>
</body>
</html>`
}

/** Branded error screen with a Retry button when Proton's verification page fails to load. */
function errorHtml(words: Texts, reason: string): string {
  const retryPayload = JSON.stringify(MARK + JSON.stringify({ type: 'RETRY' }))
  return `<!DOCTYPE html>
<html dir="${words.dir}">
<head>
<meta charset="utf-8" />
<style>
  * { box-sizing: border-box; margin: 0; padding: 0; }
  html, body {
    height: 100%; background: #0B0F17; color: #F1F5F9;
    font-family: system-ui, -apple-system, 'Segoe UI', Tahoma, sans-serif;
    display: flex; align-items: center; justify-content: center;
    user-select: none; overflow: hidden;
  }
  .box {
    text-align: center; padding: 28px 24px; max-width: 380px; width: calc(100% - 32px);
    background: #111827; border: 1px solid #334155; border-radius: 18px;
    animation: fadeIn 220ms cubic-bezier(0.16, 1, 0.3, 1) both;
  }
  .icon {
    width: 44px; height: 44px; margin: 0 auto 14px; border-radius: 12px;
    background: rgba(239, 68, 68, 0.14); color: #F87171;
    display: flex; align-items: center; justify-content: center; font-size: 20px; font-weight: 700;
  }
  h1 { font-size: 15px; font-weight: 600; margin-bottom: 8px; }
  p { font-size: 12.5px; color: #94A3B8; line-height: 1.6; margin-bottom: 18px; word-break: break-word; }
  button {
    background: #2563EB; color: #FFFFFF; border: none; border-radius: 10px;
    padding: 9px 20px; font-size: 13px; font-weight: 600; cursor: pointer;
    transition: background-color 150ms ease, transform 120ms ease;
  }
  button:hover { background: #1D4ED8; }
  button:active { transform: scale(0.97); }
  @keyframes fadeIn { from { opacity: 0; transform: translateY(6px); } to { opacity: 1; transform: none; } }
</style>
</head>
<body>
  <div class="box">
    <div class="icon">!</div>
    <h1>${escapeHtml(words.loadErrorTitle)}</h1>
    <p>${escapeHtml(reason)}</p>
    <button id="retryBtn">${escapeHtml(words.retry)}</button>
  </div>
  <script>
    document.getElementById('retryBtn').addEventListener('click', function () {
      console.log(${retryPayload});
    });
  </script>
</body>
</html>`
}

/**
 * Shows Proton's check and waits for it. Returns the answer, or undefined when the user stopped signing in
 * (closing the window asks first) or `signal` ended the sign-in. The window and its session are cleaned up either way.
 */
export async function showProtonCheck(
  url: string,
  proxyPort: number | undefined,
  signal: AbortSignal,
  parent: BrowserWindow | undefined,
  lang: string | boolean,
  log: (line: string) => void = () => undefined
): Promise<ProtonCheckAnswer | undefined> {
  if (signal.aborted) return undefined
  const words = texts(lang)
  const ses = session.fromPartition(PARTITION)
  ses.setUserAgent(CHROME_UA, words.acceptLang)
  // Loaded only once the proxy is in place and stale sockets are closed, so nothing leaks straight.
  await ses.setProxy(proxyPort ? { proxyRules: `socks5://127.0.0.1:${proxyPort}`, proxyBypassRules: '<-loopback>' } : { mode: 'direct' })
  await ses.closeAllConnections().catch(() => undefined)

  const win = new BrowserWindow({
    width: 480,
    height: 720,
    minWidth: 380,
    minHeight: 540,
    parent: parent && !parent.isDestroyed() ? parent : undefined,
    modal: !!parent && !parent.isDestroyed() && parent.isVisible(),
    title: words.title,
    autoHideMenuBar: true,
    backgroundColor: '#0B0F17',
    show: false,
    webPreferences: {
      session: ses,
      sandbox: true,
      contextIsolation: true,
      nodeIntegration: false,
      devTools: false
    }
  })
  win.webContents.setUserAgent(CHROME_UA)
  // Keep OryvexVPN's localized title instead of letting the remote page overwrite it.
  win.on('page-title-updated', (e) => e.preventDefault())
  // Links on the page (Proton's terms, for one) would leave the tunnel: deny external popups.
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }))
  win.webContents.on('will-navigate', (e, to) => {
    if (to.startsWith('data:text/html')) return
    if (!ALLOWED_NAV_HOST.test(to)) e.preventDefault()
  })
  win.once('ready-to-show', () => !win.isDestroyed() && win.show())
  setTimeout(() => !win.isDestroyed() && !win.isVisible() && win.show(), 600)

  const page = `${url}${url.includes('?') ? '&' : '?'}theme=1&vpn=true`

  return new Promise<ProtonCheckAnswer | undefined>((resolve) => {
    let done = false
    let showingError = false
    const finish = (answer?: ProtonCheckAnswer) => {
      if (done) return
      done = true
      signal.removeEventListener('abort', aborted)
      if (!win.isDestroyed()) win.destroy()
      void ses.clearStorageData().catch(() => undefined)
      void ses.setProxy({ mode: 'direct' }).catch(() => undefined)
      resolve(answer)
    }
    const aborted = () => finish()
    signal.addEventListener('abort', aborted)

    const started = Date.now()
    const secs = () => Math.round((Date.now() - started) / 1000)
    let drawn = false
    let reloaded = false
    let errors = 0

    const loadChallenge = () => {
      if (done || win.isDestroyed()) return
      showingError = false
      win.setTitle(words.loading)
      win.loadURL(page, { userAgent: CHROME_UA, extraHeaders: `Accept-Language: ${words.acceptLang}\n` }).catch(() => undefined)
    }

    win.webContents.on('did-fail-load', (_e, code, why, at, main) => {
      if (!main || code === -3) return // -3 = ERR_ABORTED (normal on redirect/reload)
      if (at.startsWith('data:text/html')) return
      log(`Proton VPN check: the page didn't load (${why} ${code}) after ${secs()} s: ${at.split('?')[0]}`)
      showingError = true
      if (!win.isDestroyed()) {
        if (!win.isVisible()) win.show()
        win.setTitle(words.loadErrorTitle)
        void win.loadURL(`data:text/html;charset=utf-8,${encodeURIComponent(errorHtml(words, `${why} (${code})`))}`).catch(() => undefined)
      }
    })

    win.webContents.on('did-finish-load', () => {
      const current = win.webContents.getURL()
      if (current.startsWith('data:text/html')) return
      log(`Proton VPN check: page loaded after ${secs()} s`)
      if (!win.isDestroyed()) win.setTitle(words.title)
    })

    // Proton's page draws its check itself; if nothing appears in it, reload once after 30 s.
    const watch = setInterval(() => {
      if (done || win.isDestroyed()) return clearInterval(watch)
      if (showingError) return
      const current = win.webContents.getURL()
      if (current.startsWith('data:text/html')) return
      void win.webContents
        .executeJavaScript('(document.body && document.body.innerText.trim().length) || document.querySelectorAll("iframe").length', true)
        .then((n: number) => {
          if (n) {
            if (!drawn) log(`Proton VPN check: the check appeared after ${secs()} s`)
            drawn = true
            return
          }
          if (!reloaded && secs() > 30) {
            reloaded = true
            log('Proton VPN check: the page is still empty after 30 s; loading it again')
            win.webContents.reloadIgnoringCache()
          }
        })
        .catch(() => undefined)
    }, 3000)

    win.webContents.on('dom-ready', () => void win.webContents.executeJavaScript(LISTEN, true).catch(() => undefined))
    win.webContents.on('console-message', (details) => {
      const line = details.message
      if (!line.startsWith(MARK)) {
        if (details.level === 'error' && errors++ < 5) log(`Proton VPN check: page error: ${line.slice(0, 200)}`)
        return
      }
      let o: { type?: string; payload?: { token?: string; type?: string; message?: string }; message?: string }
      try {
        o = JSON.parse(line.slice(MARK.length)) as typeof o
      } catch {
        return
      }
      if (o.type === 'RETRY') {
        reloaded = false
        drawn = false
        loadChallenge()
        return
      }
      if (o.type === 'HUMAN_VERIFICATION_SUCCESS') {
        const token = String(o.payload?.token ?? '')
        if (token && !/\s/.test(token)) finish({ token, type: String(o.payload?.type || 'captcha').replace(/\s/g, '') || 'captcha' })
      } else if (o.type === 'CLOSE') {
        finish()
      } else if (o.type === 'ERROR') {
        const why = String(o.payload?.message || o.message || '?').slice(0, 200)
        log(`Proton VPN check: the page reported a problem (${why})`)
        if (!win.isDestroyed()) win.setTitle(words.problem(why))
      }
    })

    // Closing the window by mistake shouldn't lose the sign-in: it asks first.
    win.on('close', (e) => {
      if (done) return
      e.preventDefault()
      void dialog
        .showMessageBox(win, {
          type: 'question',
          buttons: [words.stop, words.keepGoing],
          defaultId: 1,
          cancelId: 1,
          message: words.stopQuestion,
          noLink: true
        })
        .then((r) => r.response === 0 && finish())
    })
    win.webContents.once('render-process-gone', () => finish())

    // Paint branded loading screen first, then navigate to Proton's verification page so the window is never blank.
    void win
      .loadURL(`data:text/html;charset=utf-8,${encodeURIComponent(loadingHtml(words))}`)
      .catch(() => undefined)
      .finally(() => {
        if (!done && !win.isDestroyed()) {
          if (!win.isVisible()) win.show()
          loadChallenge()
        }
      })
  })
}
