import type { OryvexApi } from '../../shared/types'

declare global {
  interface Window {
    oryvex: OryvexApi
  }
}

export {}
