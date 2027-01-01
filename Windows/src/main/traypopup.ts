// Native Windows 11 Dark Fluent System Tray Menu for OryvexVPN.
// Uses Electron's native Win32/UxTheme C++ context menu (SetPreferredAppMode AllowDark + DWM rounded corners)
// instead of a secondary Chromium BrowserWindow, eliminating popup lag, focus/DPI bugs, and RAM overhead.
import { Menu, MenuItemConstructorOptions, nativeTheme } from 'electron'

export interface TrayMenuState {
  status: string
  serverName: string
  country: string
  ip: string
  lang: string
}

export interface TrayMenuHandlers {
  onShowMain: () => void
  onToggleConnect: () => void
  onCheckUpdates: () => void
  onQuit: () => void
}

interface TrayStrings {
  show: string
  connect: string
  disconnect: string
  cancel: string
  checkUpdates: string
  connected: string
  connecting: string
  disconnected: string
  quit: string
}

const TRAY_I18N: Record<string, TrayStrings> = {
  en: {
    show: 'Show OryvexVPN',
    connect: 'Quick Connect',
    disconnect: 'Disconnect',
    cancel: 'Cancel Connection',
    checkUpdates: 'Check for Updates',
    connected: 'Protected',
    connecting: 'Connecting…',
    disconnected: 'Disconnected',
    quit: 'Quit'
  },
  fa: {
    show: 'نمایش OryvexVPN',
    connect: 'اتصال سریع',
    disconnect: 'قطع اتصال',
    cancel: 'لغو اتصال',
    checkUpdates: 'بررسی بروزرسانی',
    connected: 'متصل و ایمن',
    connecting: 'در حال اتصال…',
    disconnected: 'قطع شده',
    quit: 'خروج'
  },
  ru: {
    show: 'Показать OryvexVPN',
    connect: 'Быстрое подключение',
    disconnect: 'Отключиться',
    cancel: 'Отменить подключение',
    checkUpdates: 'Проверить обновления',
    connected: 'Защищено',
    connecting: 'Подключение…',
    disconnected: 'Отключено',
    quit: 'Выход'
  },
  zh: {
    show: '显示 OryvexVPN',
    connect: '快速连接',
    disconnect: '断开连接',
    cancel: '取消连接',
    checkUpdates: '检查更新',
    connected: '已保护',
    connecting: '正在连接…',
    disconnected: '已断开',
    quit: '退出'
  }
}

export class NativeTrayMenu {
  constructor(private readonly handlers: TrayMenuHandlers) {
    // Force Windows 11 native Win32 UxTheme Dark Mode for the tray context menu
    nativeTheme.themeSource = 'dark'
  }

  buildMenu(state: TrayMenuState): Menu {
    const lang = state.lang in TRAY_I18N ? state.lang : 'en'
    const s = TRAY_I18N[lang]
    const connected = state.status === 'connected' || state.status === 'running'
    const connecting = state.status === 'connecting' || state.status === 'reconnecting' || state.status === 'starting'

    const toggleLabel = connected ? s.disconnect : connecting ? s.cancel : s.connect
    const statusText = connected ? s.connected : connecting ? s.connecting : s.disconnected
    const locationMeta = [state.country, state.ip].filter(Boolean).join(' · ')
    const statusLine = locationMeta ? `${statusText} · ${locationMeta}` : statusText

    const template: MenuItemConstructorOptions[] = [
      {
        label: s.show,
        click: () => this.handlers.onShowMain()
      },
      {
        label: toggleLabel,
        click: () => this.handlers.onToggleConnect()
      },
      {
        label: s.checkUpdates,
        click: () => this.handlers.onCheckUpdates()
      },
      { type: 'separator' },
      {
        label: statusLine,
        enabled: false
      }
    ]

    if (state.serverName && state.serverName !== 'OryvexVPN') {
      template.push({
        label: state.serverName,
        enabled: false
      })
    }

    template.push(
      { type: 'separator' },
      {
        label: s.quit,
        click: () => this.handlers.onQuit()
      }
    )

    return Menu.buildFromTemplate(template)
  }
}
