// Custom OryvexVPN Tray Popup Window (replaces native Windows tray context menu).
// Renders a frameless, transparent, dark-glass popup with bundled Vazirmatn + Geist fonts,
// full 4-language (EN/FA/RU/ZH) + RTL/LTR support, live connection state, exit info,
// Quick Connect/Disconnect, Open, and Quit.
import { BrowserWindow, screen, ipcMain } from 'electron'
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { getOryvexTheme } from '../shared/themes'

export interface TrayPopupState {
  status: string
  serverName: string
  country: string
  ip: string
  lang: string
  themeId: string
}

interface TrayStrings {
  connected: string
  connecting: string
  disconnected: string
  connect: string
  disconnect: string
  cancel: string
  open: string
  quit: string
  ready: string
}

const TRAY_I18N: Record<string, TrayStrings> = {
  en: {
    connected: 'Protected',
    connecting: 'Connecting…',
    disconnected: 'Disconnected',
    connect: 'Quick Connect',
    disconnect: 'Disconnect',
    cancel: 'Cancel',
    open: 'Open OryvexVPN',
    quit: 'Quit OryvexVPN',
    ready: 'Ready to connect'
  },
  fa: {
    connected: 'متصل و ایمن',
    connecting: 'در حال اتصال…',
    disconnected: 'قطع شده',
    connect: 'اتصال سریع',
    disconnect: 'قطع اتصال',
    cancel: 'لغو اتصال',
    open: 'باز کردن OryvexVPN',
    quit: 'خروج کامل',
    ready: 'آماده اتصال'
  },
  ru: {
    connected: 'Защищено',
    connecting: 'Подключение…',
    disconnected: 'Отключено',
    connect: 'Быстрое подключение',
    disconnect: 'Отключиться',
    cancel: 'Отмена',
    open: 'Открыть OryvexVPN',
    quit: 'Выйти из OryvexVPN',
    ready: 'Готов к подключению'
  },
  zh: {
    connected: '已保护',
    connecting: '正在连接…',
    disconnected: '已断开',
    connect: '快速连接',
    disconnect: '断开连接',
    cancel: '取消连接',
    open: '打开 OryvexVPN',
    quit: '退出 OryvexVPN',
    ready: '准备就绪'
  }
}

export class CustomTrayPopup {
  private win: BrowserWindow | null = null
  private vazirRegB64 = ''
  private vazirBoldB64 = ''
  private geistB64 = ''
  private lastBlurAt = 0
  private showSeq = 0

  constructor(
    private fontDirs: string[],
    private handlers: {
      onToggleConnect: () => void
      onShowMain: () => void
      onQuit: () => void
    }
  ) {
    this.vazirRegB64 = this.loadFont('Vazirmatn-Regular.woff2')
    this.vazirBoldB64 = this.loadFont('Vazirmatn-Bold.woff2') || this.loadFont('Vazirmatn-SemiBold.woff2') || this.vazirRegB64
    this.geistB64 = this.loadFont('Geist-Variable.woff2')

    ipcMain.removeHandler('tray:action')
    ipcMain.handle('tray:action', (_e, action: string) => {
      this.hide()
      if (action === 'toggle') this.handlers.onToggleConnect()
      else if (action === 'open') this.handlers.onShowMain()
      else if (action === 'quit') this.handlers.onQuit()
    })
  }

  private loadFont(filename: string): string {
    for (const dir of this.fontDirs) {
      const p = join(dir, filename)
      if (existsSync(p)) {
        try {
          return readFileSync(p).toString('base64')
        } catch {
          // try next dir
        }
      }
    }
    return ''
  }

  hide(): void {
    this.showSeq++
    if (this.win && !this.win.isDestroyed() && this.win.isVisible()) {
      this.win.hide()
    }
  }

  destroy(): void {
    this.showSeq++
    if (this.win && !this.win.isDestroyed()) this.win.destroy()
    this.win = null
  }

  toggle(state: TrayPopupState, anchorBounds?: { x: number; y: number; width: number; height: number }): void {
    if (this.win && !this.win.isDestroyed() && this.win.isVisible()) {
      this.hide()
      return
    }
    // On Windows, clicking the tray icon while the popup is open fires `blur`
    // just before the tray's `right-click` event. Avoid immediately reopening.
    if (Date.now() - this.lastBlurAt < 250) {
      return
    }
    this.show(state, anchorBounds)
  }

  show(state: TrayPopupState, anchorBounds?: { x: number; y: number; width: number; height: number }): void {
    const width = 276
    const height = 256
    const cursor = screen.getCursorScreenPoint()
    const display = screen.getDisplayNearestPoint(cursor)
    const work = display.workArea
    const ax = anchorBounds && anchorBounds.x > 0 ? anchorBounds.x + Math.floor((anchorBounds.width || 0) / 2) : cursor.x
    const ay = anchorBounds && anchorBounds.y > 0 ? anchorBounds.y : cursor.y

    const x = Math.max(work.x + 8, Math.min(ax - Math.floor(width / 2), work.x + work.width - width - 8))
    const y = ay > work.y + work.height / 2 ? Math.max(work.y + 8, work.y + work.height - height - 8) : Math.min(work.y + work.height - height - 8, ay + 12)

    if (!this.win || this.win.isDestroyed()) {
      this.win = new BrowserWindow({
        width,
        height,
        x,
        y,
        frame: false,
        transparent: true,
        resizable: false,
        movable: false,
        minimizable: false,
        maximizable: false,
        skipTaskbar: true,
        alwaysOnTop: true,
        show: false,
        hasShadow: false,
        webPreferences: {
          nodeIntegration: true,
          contextIsolation: false
        }
      })
      this.win.on('blur', () => {
        this.lastBlurAt = Date.now()
        this.hide()
      })
      this.win.on('closed', () => {
        this.win = null
      })
    } else {
      this.win.setBounds({ x, y, width, height })
    }

    const seq = ++this.showSeq
    const win = this.win
    const html = this.buildHtml(state)
    // Wait for loadURL to finish instead of `ready-to-show` (which only fires once
    // in a BrowserWindow's lifetime, preventing the popup from reopening after hide).
    void win
      .loadURL(`data:text/html;charset=utf-8,${encodeURIComponent(html)}`)
      .then(() => {
        if (seq !== this.showSeq || win.isDestroyed()) return
        win.setBounds({ x, y, width, height })
        win.setAlwaysOnTop(true, 'pop-up-menu')
        win.show()
        win.focus()
      })
      .catch(() => {
        // ignore aborted loads if popup was toggled/closed mid-load
      })
  }

  private buildHtml(state: TrayPopupState): string {
    const lang = state.lang in TRAY_I18N ? state.lang : 'en'
    const isFa = lang === 'fa'
    const dir = isFa ? 'rtl' : 'ltr'
    const s = TRAY_I18N[lang]
    const theme = getOryvexTheme(state.themeId)
    const connected = state.status === 'connected' || state.status === 'running'
    const connecting = state.status === 'connecting' || state.status === 'reconnecting' || state.status === 'starting'
    const statusLabel = connected ? s.connected : connecting ? s.connecting : s.disconnected
    const toggleLabel = connected ? s.disconnect : connecting ? s.cancel : s.connect
    const subInfo = [state.country, state.ip].filter(Boolean).join(' · ') || state.serverName || s.ready
    const dotColor = connected ? '#34D399' : connecting ? '#FBBF24' : '#64748B'

    const fonts = [
      this.vazirRegB64
        ? `@font-face { font-family: 'Vazirmatn'; src: url(data:font/woff2;base64,${this.vazirRegB64}) format('woff2'); font-weight: 400 500; font-style: normal; }`
        : '',
      this.vazirBoldB64
        ? `@font-face { font-family: 'Vazirmatn'; src: url(data:font/woff2;base64,${this.vazirBoldB64}) format('woff2'); font-weight: 600 800; font-style: normal; }`
        : '',
      this.geistB64
        ? `@font-face { font-family: 'Geist'; src: url(data:font/woff2;base64,${this.geistB64}) format('woff2'); font-weight: 100 900; font-style: normal; }`
        : ''
    ].join('\n')

    const family = lang === 'fa'
      ? "'Vazirmatn', 'Geist', -apple-system, 'Segoe UI', sans-serif"
      : lang === 'ru'
        ? "'Segoe UI', 'Roboto', 'Noto Sans', 'Geist', sans-serif"
        : lang === 'zh'
          ? "'Microsoft YaHei UI', 'PingFang SC', 'Noto Sans SC', 'Geist', sans-serif"
          : "'Geist', 'Vazirmatn', -apple-system, 'Segoe UI', sans-serif"

    const powerIcon = `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 2v10"/><path d="M18.4 6.6a9 9 0 1 1-12.77.04"/></svg>`
    const openIcon = `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="18" height="18" rx="4"/><path d="M9 3v18"/></svg>`
    const quitIcon = `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><polyline points="16 17 21 12 16 7"/><line x1="21" y1="12" x2="9" y2="12"/></svg>`

    return `<!doctype html>
<html dir="${dir}" lang="${lang}">
<head>
<meta charset="utf-8" />
<style>
${fonts}
* { box-sizing: border-box; margin: 0; padding: 0; user-select: none; }
html, body { background: transparent; overflow: hidden; font-family: ${family}; -webkit-font-smoothing: antialiased; ${lang === 'fa' || lang === 'zh' ? 'letter-spacing: 0;' : ''} }
.card {
  margin: 8px;
  background: linear-gradient(180deg, #121B30 0%, #0B1120 100%);
  border: 1px solid rgba(148, 163, 184, 0.18);
  border-radius: 16px;
  padding: 14px;
  color: #F1F5F9;
  animation: popIn 160ms cubic-bezier(0.16, 1, 0.3, 1);
}
@keyframes popIn {
  from { opacity: 0; transform: translateY(6px) scale(0.96); }
  to { opacity: 1; transform: translateY(0) scale(1); }
}
.head { display: flex; align-items: center; justify-content: space-between; gap: 8px; margin-bottom: 6px; }
.brand { font-weight: 700; font-size: 13.5px; letter-spacing: 0.1px; display: flex; align-items: center; gap: 8px; }
.badge { width: 9px; height: 9px; border-radius: 99px; background: ${dotColor}; flex-shrink: 0; }
.status-pill {
  font-size: 11px; font-weight: 600; padding: 3px 9px; border-radius: 99px;
  background: ${connected ? 'rgba(52, 211, 153, 0.14)' : connecting ? 'rgba(251, 191, 36, 0.14)' : 'rgba(148, 163, 184, 0.12)'};
  color: ${connected ? '#6EE7B7' : connecting ? '#FDE68A' : '#CBD5E1'};
  border: 1px solid ${connected ? 'rgba(52, 211, 153, 0.28)' : connecting ? 'rgba(251, 191, 36, 0.28)' : 'rgba(148, 163, 184, 0.16)'};
}
.meta { font-size: 11.5px; color: #94A3B8; margin-bottom: 13px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.btn {
  width: 100%; border: 0; border-radius: 11px; padding: 9.5px 12px; font-family: inherit;
  font-size: 12.5px; font-weight: 600; cursor: pointer; display: flex; align-items: center; justify-content: center; gap: 8px;
  transition: background 140ms ease, border-color 140ms ease, opacity 140ms ease;
  margin-bottom: 7px; outline: none;
}
.btn-primary {
  background: ${connected ? 'linear-gradient(135deg, #EF4444, #DC2626)' : theme.primary};
  color: #fff;
}
.btn-primary:hover { opacity: 0.92; }
.btn-ghost {
  background: rgba(255, 255, 255, 0.04); color: #E2E8F0;
  border: 1px solid rgba(148, 163, 184, 0.16);
}
.btn-ghost:hover { background: rgba(255, 255, 255, 0.09); border-color: rgba(148, 163, 184, 0.28); }
.sep { height: 1px; background: rgba(148, 163, 184, 0.14); margin: 8px 0; }
.btn-danger {
  background: transparent; color: #FCA5A5; margin-bottom: 0; font-size: 12px; padding: 8px 10px;
}
.btn-danger:hover { background: rgba(239, 68, 68, 0.14); color: #FECACA; }
</style>
</head>
<body>
  <div class="card">
    <div class="head">
      <div class="brand"><span class="badge"></span>OryvexVPN</div>
      <span class="status-pill">${statusLabel}</span>
    </div>
    <div class="meta">${subInfo.replace(/</g, '&lt;')}</div>
    <button class="btn btn-primary" onclick="act('toggle')">${powerIcon}<span>${toggleLabel}</span></button>
    <button class="btn btn-ghost" onclick="act('open')">${openIcon}<span>${s.open}</span></button>
    <div class="sep"></div>
    <button class="btn btn-danger" onclick="act('quit')">${quitIcon}<span>${s.quit}</span></button>
  </div>
  <script>
    const { ipcRenderer } = require('electron');
    function act(a) { ipcRenderer.invoke('tray:action', a); }
    window.addEventListener('keydown', (e) => { if (e.key === 'Escape') act('close'); });
  </script>
</body>
</html>`
  }
}
