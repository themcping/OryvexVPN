// Custom OryvexVPN Tray Popup Window (replaces native Windows tray context menu).
// Renders a frameless, transparent, dark-themed popup with bundled Vazirmatn font,
// full RTL/LTR support, live connection state, exit country, Connect/Disconnect, Open, and Quit.
import { BrowserWindow, screen, ipcMain } from 'electron'
import { readFileSync } from 'node:fs'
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

export class CustomTrayPopup {
  private win: BrowserWindow | null = null
  private fontBase64 = ''

  constructor(
    private fontDir: string,
    private handlers: {
      onToggleConnect: () => void
      onShowMain: () => void
      onQuit: () => void
    }
  ) {
    try {
      const buf = readFileSync(join(this.fontDir, 'Vazirmatn-Regular.woff2'))
      this.fontBase64 = buf.toString('base64')
    } catch {
      this.fontBase64 = ''
    }
    ipcMain.removeHandler('tray:action')
    ipcMain.handle('tray:action', (_e, action: string) => {
      this.hide()
      if (action === 'toggle') this.handlers.onToggleConnect()
      else if (action === 'open') this.handlers.onShowMain()
      else if (action === 'quit') this.handlers.onQuit()
    })
  }

  hide(): void {
    if (this.win && !this.win.isDestroyed()) this.win.hide()
  }

  destroy(): void {
    if (this.win && !this.win.isDestroyed()) this.win.destroy()
    this.win = null
  }

  toggle(state: TrayPopupState, anchorBounds?: { x: number; y: number; width: number; height: number }): void {
    if (this.win && !this.win.isDestroyed() && this.win.isVisible()) {
      this.win.hide()
      return
    }
    this.show(state, anchorBounds)
  }

  show(state: TrayPopupState, anchorBounds?: { x: number; y: number; width: number; height: number }): void {
    const width = 264
    const height = 248
    const cursor = screen.getCursorScreenPoint()
    const display = screen.getDisplayNearestPoint(cursor)
    const work = display.workArea
    const ax = anchorBounds && anchorBounds.x > 0 ? anchorBounds.x : cursor.x
    const ay = anchorBounds && anchorBounds.y > 0 ? anchorBounds.y : cursor.y

    const x = Math.max(work.x + 8, Math.min(ax - Math.floor(width / 2), work.x + work.width - width - 8))
    const y = ay > work.y + work.height / 2 ? Math.max(work.y + 8, work.y + work.height - height - 10) : Math.min(work.y + work.height - height - 8, ay + 12)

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
        webPreferences: {
          nodeIntegration: true,
          contextIsolation: false
        }
      })
      this.win.on('blur', () => this.hide())
    } else {
      this.win.setBounds({ x, y, width, height })
    }

    const html = this.buildHtml(state)
    void this.win.loadURL(`data:text/html;charset=utf-8,${encodeURIComponent(html)}`)
    this.win.once('ready-to-show', () => {
      this.win?.show()
      this.win?.focus()
    })
  }

  private buildHtml(state: TrayPopupState): string {
    const isFa = state.lang === 'fa'
    const dir = isFa ? 'rtl' : 'ltr'
    const theme = getOryvexTheme(state.themeId)
    const connected = state.status === 'connected' || state.status === 'running'
    const connecting = state.status === 'connecting' || state.status === 'reconnecting' || state.status === 'starting'
    const statusLabel = isFa
      ? connected ? 'متصل و محافظت‌شده' : connecting ? 'در حال اتصال...' : 'قطع شده'
      : connected ? 'Connected & Protected' : connecting ? 'Connecting...' : 'Disconnected'
    const toggleLabel = isFa
      ? connected || connecting ? 'قطع اتصال' : 'اتصال سریع'
      : connected || connecting ? 'Disconnect' : 'Quick Connect'
    const openLabel = isFa ? 'باز کردن OryvexVPN' : 'Open OryvexVPN'
    const quitLabel = isFa ? 'خروج کامل' : 'Quit OryvexVPN'
    const subInfo = [state.country, state.ip].filter(Boolean).join(' • ') || (state.serverName || (isFa ? 'آماده اتصال' : 'Ready'))
    const dotColor = connected ? '#10B981' : connecting ? '#F59E0B' : '#71717A'

    const fontFace = this.fontBase64
      ? `@font-face { font-family: 'Vazirmatn'; src: url(data:font/woff2;base64,${this.fontBase64}) format('woff2'); font-weight: 400 700; }`
      : ''

    return `<!doctype html>
<html dir="${dir}" lang="${isFa ? 'fa' : 'en'}">
<head>
<meta charset="utf-8" />
<style>
${fontFace}
* { box-sizing: border-box; margin: 0; padding: 0; user-select: none; }
html, body { background: transparent; overflow: hidden; font-family: ${isFa ? "'Vazirmatn', " : ""}-apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif; }
.card {
  margin: 6px;
  background: #0D0D10;
  border: 1px solid #26272E;
  border-radius: 14px;
  padding: 14px;
  color: #F4F4F5;
  box-shadow: 0 14px 36px rgba(0,0,0,0.65);
  animation: popIn 160ms cubic-bezier(0.16, 1, 0.3, 1);
}
@keyframes popIn {
  from { opacity: 0; transform: translateY(6px) scale(0.97); }
  to { opacity: 1; transform: translateY(0) scale(1); }
}
.head { display: flex; align-items: center; justify-content: space-between; margin-bottom: 10px; }
.brand { font-weight: 700; font-size: 13px; letter-spacing: 0.2px; display: flex; align-items: center; gap: 8px; }
.badge { width: 9px; height: 9px; border-radius: 99px; background: ${dotColor}; box-shadow: 0 0 10px ${dotColor}; }
.meta { font-size: 11px; color: #A1A1AA; margin-bottom: 12px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.status-pill { font-size: 11px; padding: 2px 8px; border-radius: 99px; background: rgba(255,255,255,0.06); color: #E4E4E7; }
.btn {
  width: 100%; border: 0; border-radius: 10px; padding: 9px 12px; font-family: inherit;
  font-size: 12.5px; font-weight: 600; cursor: pointer; display: flex; align-items: center; justify-content: center; gap: 8px;
  transition: transform 120ms ease, background 150ms ease, opacity 150ms ease;
  margin-bottom: 7px;
}
.btn:active { transform: scale(0.97); }
.btn-primary { background: ${connected ? '#EF4444' : theme.primary}; color: #fff; }
.btn-primary:hover { opacity: 0.92; }
.btn-ghost { background: #141418; color: #E4E4E7; border: 1px solid #26272E; }
.btn-ghost:hover { background: #1C1C22; }
.btn-danger { background: transparent; color: #F87171; margin-bottom: 0; font-size: 12px; padding: 7px 10px; }
.btn-danger:hover { background: rgba(239, 68, 68, 0.12); }
.sep { height: 1px; background: #26272E; margin: 8px 0; }
.foot { text-align: center; font-size: 10px; color: #71717A; margin-top: 6px; }
</style>
</head>
<body>
  <div class="card">
    <div class="head">
      <div class="brand"><span class="badge"></span>OryvexVPN</div>
      <span class="status-pill">${statusLabel}</span>
    </div>
    <div class="meta">${subInfo.replace(/</g, '&lt;')}</div>
    <button class="btn btn-primary" onclick="act('toggle')">${toggleLabel}</button>
    <button class="btn btn-ghost" onclick="act('open')">${openLabel}</button>
    <div class="sep"></div>
    <button class="btn btn-danger" onclick="act('quit')">${quitLabel}</button>
    <div class="foot">Created by Muvixo</div>
  </div>
  <script>
    const { ipcRenderer } = require('electron');
    function act(a) { ipcRenderer.invoke('tray:action', a); }
    window.addEventListener('keydown', (e) => { if (e.key === 'Escape') window.close(); });
  </script>
</body>
</html>`
  }
}
