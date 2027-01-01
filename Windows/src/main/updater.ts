// Checks GitHub Releases for a newer OryvexVPN and installs it when the user asks.
import { spawn } from 'node:child_process'
import { app } from 'electron'
import type { UpdateStatus } from '../shared/types'
import { isNewer } from '../shared/version'
import type { Fetcher } from './download'
import { getAppMirrorConfig } from './mirror'

const REPO = 'TheMcPing/OryvexVPN'

interface GithubRelease {
  tag_name: string
  name?: string
  body?: string
  html_url: string
  draft?: boolean
  prerelease?: boolean
  assets: { name: string; browser_download_url: string; size: number; digest?: string | null }[]
}

export interface Release {
  version: string
  title: string
  notes: string
  pageUrl: string
  installerUrl?: string
  size?: number
  /** What GitHub worked out itself when the file was uploaded. */
  sha256?: string
}

function toRelease(r: GithubRelease): Release {
  const version = r.tag_name.replace(/^v/, '')
  const asset =
    r.assets.find((a) => /^(OryvexVPN|OryvexVPN)[ .]Setup.*\.exe$/i.test(a.name)) ??
    r.assets.find((a) => /\.exe$/i.test(a.name))
  return {
    version,
    title: r.name || `OryvexVPN ${version}`,
    notes: r.body || '',
    pageUrl: r.html_url,
    installerUrl: asset?.browser_download_url,
    size: asset?.size,
    sha256: asset?.digest?.match(/^sha256:([0-9a-f]{64})$/i)?.[1]
  }
}

/** The latest release, asked over `get`. Falls back to /releases?per_page=1 if /releases/latest returns 404. */
export async function latestRelease(get: Fetcher): Promise<Release | null> {
  const headers = { Accept: 'application/vnd.github+json', 'User-Agent': `OryvexVPN/${app.getVersion()}` }
  const cfg = getAppMirrorConfig().updates
  const latestUrl = cfg.releasesApiUrl || `https://api.github.com/repos/${cfg.githubRepo || REPO}/releases/latest`
  const listUrl = cfg.releasesListApiUrl || `https://api.github.com/repos/${cfg.githubRepo || REPO}/releases?per_page=5`
  const res = await get(latestUrl, { headers })
  if (res.ok) {
    return toRelease((await res.json()) as GithubRelease)
  }
  if (res.status === 404) {
    const listRes = await get(listUrl, { headers })
    if (listRes.status === 404) return null
    if (!listRes.ok) throw new Error(`GitHub answered HTTP ${listRes.status}`)
    const list = (await listRes.json()) as GithubRelease[]
    const candidate = list.find((r) => !r.draft)
    return candidate ? toRelease(candidate) : null
  }
  throw new Error(`GitHub answered HTTP ${res.status}`)
}

/** Asks GitHub for the latest release. Returns the update when it is newer than this build. */
export async function checkForUpdate(get: Fetcher, current = app.getVersion()): Promise<UpdateStatus> {
  const update = await latestRelease(get)
  if (!update) {
    return { state: 'latest', current, checkedAt: Date.now() }
  }
  return {
    state: isNewer(update.version, current) ? 'available' : 'latest',
    current,
    checkedAt: Date.now(),
    ...(isNewer(update.version, current) ? { update } : {})
  }
}

/**
 * Runs the installer silently over the current install and starts OryvexVPN again afterwards
 * (electron-builder's NSIS supports /S and --force-run). The caller quits the app right after.
 */
export function runInstaller(file: string): void {
  spawn(file, ['/S', '--force-run'], { detached: true, stdio: 'ignore' }).unref()
}
