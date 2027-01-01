import { createMockOryvex } from './mock'

// Outside Electron (npm run dev:ui) there is no backend, so use a fake one.
// Imported first in main.tsx so `window.oryvex` exists before any other module reads it.
if (!window.oryvex) window.oryvex = createMockOryvex()
