// Copies the authentic OryvexVPN open-orbit icon into Windows/resources/icon.png.
import { copyFileSync, existsSync, mkdirSync } from 'node:fs'
import { dirname, resolve } from 'node:path'

const src = resolve(__dirname, '../../Assets/icons/icon.png')
const dst = resolve(__dirname, '../resources/icon.png')
mkdirSync(dirname(dst), { recursive: true })
if (existsSync(src)) {
  copyFileSync(src, dst)
  console.log('Synced authentic OryvexVPN icon ->', dst)
} else {
  console.warn('Source icon missing:', src)
}
