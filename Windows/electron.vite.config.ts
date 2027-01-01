import { resolve } from 'node:path'
import { bytecodePlugin, defineConfig, externalizeDepsPlugin } from 'electron-vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

// Compile Electron main & preload into native V8 bytecode (.jsc) on Windows release builds
// (or when ORYVEX_BYTECODE=1 is set), while keeping Linux headless CI builds fast and clean.
const useBytecode = process.platform === 'win32' || process.env.ORYVEX_BYTECODE === '1'

export default defineConfig({
  main: {
    plugins: [
      externalizeDepsPlugin(),
      ...(useBytecode ? [bytecodePlugin({ transformArrowFunctions: true, removeBundleJS: true })] : [])
    ],
    build: {
      sourcemap: false,
      minify: 'esbuild'
    }
  },
  preload: {
    plugins: [
      externalizeDepsPlugin(),
      ...(useBytecode ? [bytecodePlugin({ transformArrowFunctions: true, removeBundleJS: true })] : [])
    ],
    build: {
      sourcemap: false,
      minify: 'esbuild'
    }
  },
  renderer: {
    resolve: { alias: { '@': resolve(__dirname, 'src/renderer/src'), '@assets': resolve(__dirname, '../Assets') } },
    server: { fs: { allow: [resolve(__dirname, '..')] } },
    plugins: [react(), tailwindcss()],
    build: {
      sourcemap: false,
      minify: 'esbuild'
    },
    esbuild: {
      drop: ['debugger'],
      legalComments: 'none'
    }
  }
})
