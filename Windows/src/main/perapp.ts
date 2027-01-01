// Per-App without TUN, the way Proxifier works: oryvex-perapp.exe (OryvexVPN's own, in native/perapp)
// uses the Windows Packet Filter driver to hand only the chosen apps' connections to OryvexVPN's SOCKS
// inbounds. Routes, adapters and every other app's connections stay as they are, so connecting or
// disconnecting never drops a game that isn't on the VPN.
//
// OryvexVPN ships the driver (Windows Packet Filter, whose EULA allows including it in free products)
// and installs it offline, from its installer or the Apps page, out of Windows' list of installed
// apps: it is part of OryvexVPN, and OryvexVPN's uninstaller removes it.
import { execFile, spawn, type ChildProcess } from 'node:child_process'
import { createSocket } from 'node:dgram'
import { createServer, isIPv4 } from 'node:net'
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { createInterface } from 'node:readline'
import { promisify } from 'node:util'
import { SITE_FAKE_RANGE } from '../shared/sites'
import type { AppRule } from '../shared/types'

const exec = promisify(execFile)

/** Windows Packet Filter's driver service. */
const DRIVER = 'NDISRD'
/** The firewall rule that lets oryvex-perapp.exe take the connections it redirects (see install-driver.ps1). */
const FIREWALL_RULE = 'OryvexVPN Per-App'
/** The comment on the DNS policy rule OryvexVPN adds while connected (see pointDnsHere). */
const NRPT_COMMENT = 'OryvexVPN'

type Log = (text: string, level?: 'info' | 'warn') => void

function powershell(script: string, timeout = 8000): Promise<{ stdout: string }> {
  return exec('powershell.exe', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-Command', script], { windowsHide: true, timeout })
}

let lastDriverReadyAt = 0

/** Stops any leftover oryvex-perapp.exe so no stale helper holds the NDISRD adapter filter handle. */
async function killStalePerApp(): Promise<void> {
  await exec('taskkill.exe', ['/F', '/IM', 'oryvex-perapp.exe'], { windowsHide: true, timeout: 2500 }).catch(() => undefined)
}

/**
 * "RUNNING", "STOPPED", ... or undefined when the service doesn't exist. sc.exe's words are
 * translated on some Windows languages: its exit code says the service exists, so a state it
 * can't read is "UNKNOWN", not missing.
 */
async function serviceState(name: string): Promise<string | undefined> {
  try {
    const { stdout } = await exec('sc.exe', ['query', name], { windowsHide: true })
    return stdout.match(/STATE\s*:\s*\d+\s+(\w+)/)?.[1] ?? 'UNKNOWN'
  } catch {
    return undefined
  }
}

/** Checks whether the helper itself can open the loaded Windows Packet Filter driver. */
async function driverLoadedByHelper(helper: string): Promise<boolean> {
  try {
    await exec(helper, ['-check'], { windowsHide: true, timeout: 5000 })
    return true
  } catch {
    return false
  }
}

/**
 * Ensures the NDISRD driver service is actually running and loaded before Per-App starts.
 * If the service exists in SCM but is STOPPED (e.g. after install or sleep), starts it cleanly.
 */
export async function ensurePerAppDriverStarted(helper: string, log?: Log): Promise<boolean> {
  if (!existsSync(helper)) return false
  if (Date.now() - lastDriverReadyAt < 10_000) return true
  if (await driverLoadedByHelper(helper)) {
    lastDriverReadyAt = Date.now()
    return true
  }
  const state = await serviceState(DRIVER)
  if (!state) return false
  if (state !== 'RUNNING') {
    log?.('Per-App driver service (NDISRD) is stopped; starting it automatically')
    await exec('sc.exe', ['start', DRIVER], { windowsHide: true, timeout: 6000 }).catch(() => undefined)
    for (let i = 0; i < 5; i++) {
      await new Promise((r) => setTimeout(r, 350))
      if (await driverLoadedByHelper(helper)) {
        lastDriverReadyAt = Date.now()
        log?.('Per-App driver service (NDISRD) started successfully')
        return true
      }
    }
  }
  const ok = await driverLoadedByHelper(helper)
  if (ok) lastDriverReadyAt = Date.now()
  return ok
}

/** True once the driver is installed and loaded (or its service is ready), so Per-App can run without TUN. */
export async function perAppDriverReady(helper: string): Promise<boolean> {
  if (!existsSync(helper)) return false
  if (await driverLoadedByHelper(helper)) return true
  const state = await serviceState(DRIVER)
  if (!state) return false
  if (state === 'STOPPED') {
    await exec('sc.exe', ['start', DRIVER], { windowsHide: true, timeout: 6000 }).catch(() => undefined)
    await new Promise((r) => setTimeout(r, 400))
    if (await driverLoadedByHelper(helper)) return true
  }
  return state === 'RUNNING' || state === 'START_PENDING' || state === 'UNKNOWN'
}

/** Why the installed driver can't redirect on the current network, or undefined when it can. */
export async function perAppRouteProblem(helper: string): Promise<string | undefined> {
  try {
    await exec(helper, ['-check-route'], { windowsHide: true, timeout: 5000 })
    return undefined
  } catch (e) {
    const { stdout, message } = e as { stdout?: string; message: string }
    return stdout?.trim() || message
  }
}

/** What install-driver.ps1's exit codes mean. */
const INSTALL_RESULTS: Record<number, string> = {
  3: 'The Per-App driver file that came with OryvexVPN is damaged; reinstall OryvexVPN',
  1602: 'The installation was cancelled',
  1603: 'Windows could not install the Per-App driver',
  1223: 'Windows permission was declined'
}

/**
 * Installs the driver from the file that comes with OryvexVPN (resources\perapp, see
 * scripts/install-driver.ps1), with no download, so it works where GitHub and Microsoft are
 * blocked. Windows asks for permission once; resolves with whether everything is in place.
 */
export async function installPerAppDriver(script: string, helper: string, log: Log): Promise<boolean> {
  if (!existsSync(script)) throw new Error('The Per-App driver files are missing; reinstall OryvexVPN')
  log('Installing the Per-App driver (Windows Packet Filter); Windows asks for permission')
  const quoted = script.replace(/'/g, "''")
  let code: number
  try {
    const { stdout } = await powershell(
      `$p = Start-Process -FilePath powershell.exe -Verb RunAs -Wait -PassThru -WindowStyle Hidden ` +
        `-ArgumentList '-NoProfile','-ExecutionPolicy','Bypass','-File','"${quoted}"'; $p.ExitCode`
    )
    code = Number(stdout.trim())
  } catch {
    // Start-Process fails when the permission prompt is declined.
    code = 1223
  }
  // What the script did, so it shows in OryvexVPN's Logs (an elevated run as the same user shares %TEMP%).
  try {
    const lines = readFileSync(join(process.env.TEMP || '', 'oryvex-install-driver.log'), 'utf8').trim().split(/\r?\n/)
    const start = lines.map((l) => l.includes('Installing the Per-App driver from')).lastIndexOf(true)
    for (const line of lines.slice(Math.max(start, lines.length - 30))) log(`[driver] ${line.replace(/^\S+ /, '')}`)
  } catch {
    // No log: the script never started (for example, the permission prompt was declined).
  }
  if (code === 3010) log('Windows needs a restart to finish the Per-App driver; restart, then press Install driver again', 'warn')
  else if (code !== 0) log(`${INSTALL_RESULTS[code] ?? `The Per-App driver installation failed (code ${code})`}. Details: %TEMP%\\oryvex-install-driver.log`, 'warn')
  if (!existsSync(helper)) log('oryvex-perapp.exe is missing from OryvexVPN\'s folder; an antivirus may have removed it. Allow it and reinstall OryvexVPN', 'warn')
  const ready = await perAppDriverReady(helper)
  log(ready ? 'Per-App driver is installed' : 'Per-App driver is not installed', ready ? 'info' : 'warn')
  return ready
}

/**
 * How an app is recognized: a name matches anywhere in the program's full path, so cutting the
 * path before its first version number keeps the rule working after the app updates itself into a
 * new folder (Discord's "app-1.0.9187", Store apps' "WhatsAppDesktop_2.2442.6.0_x64__...", Chrome's
 * "120.0.6099.110").
 */
export function perAppName(path: string): string {
  const cut = path.lastIndexOf('\\')
  const dirs = path.slice(0, cut + 1)
  const version = dirs.search(/\d+(?:\.\d+)+/)
  return version > 0 ? dirs.slice(0, version) : path
}

export interface PerAppOptions {
  /**
   * OryvexVPN's SOCKS inbounds for apps on the VPN, one per app (see appSlots), and the one that
   * refuses everything (Block). sing-box only sees oryvex-perapp.exe as the program behind every
   * connection, so the inbound a connection arrives on is how OryvexVPN knows which app it is.
   */
  ports: number[]
  blockPort: number
  /** The inbound for sites on the VPN (connections to fake addresses, from any app). */
  sitesPort: number
  user: string
  password: string
  rules: AppRule[]
  /** OryvexVPN's own programs, never redirected whatever the rules say. */
  exclude: string[]
  /** The VPN carries TCP only, so apps are told at once that QUIC doesn't pass. */
  noQuic?: boolean
}

/** One app on the VPN and the inbound (by its index in PerAppOptions.ports) it is handed to. */
export interface AppSlot {
  slot: number
  /** The app's path as the user chose it, for the traffic table. */
  path: string
  /** How it is recognized (perAppName). */
  name: string
}

/**
 * Gives every app set to VPN its own inbound, in the order of the app list. Apps recognized by the
 * same name share the first one's. When there are more apps than inbounds, the rest share the last
 * inbound (OryvexVPN reconnects with more inbounds; see Core.updateAppRules).
 */
export function appSlots(rules: AppRule[], slots: number): AppSlot[] {
  const seen = new Set<string>()
  const out: AppSlot[] = []
  for (const r of rules) {
    if (!r.enabled || r.action !== 'proxy') continue
    const name = perAppName(r.path)
    if (seen.has(name.toLowerCase())) continue
    seen.add(name.toLowerCase())
    out.push({ slot: Math.min(out.length, slots - 1), path: r.path, name })
  }
  return out
}

/** The rules oryvex-perapp.exe reads (its Config in native/perapp/rules.go). */
export function buildPerAppConfig(o: PerAppOptions): Record<string, unknown> {
  const blocked = [...new Set(o.rules.filter((r) => r.enabled && r.action === 'block').map((r) => perAppName(r.path)))]
  // Block first, so an app that is both (an exe inside a VPN app's folder) stays blocked.
  const proxies = [{ apps: blocked, port: o.blockPort }, ...appSlots(o.rules, o.ports.length).map((a) => ({ apps: [a.name], port: o.ports[a.slot] }))]
  return {
    user: o.user,
    password: o.password,
    // Apps set to Direct or Other VPN need nothing: whatever no rule names keeps its own route.
    proxies: proxies.filter((p) => p.apps.length),
    exclude: [...new Set(o.exclude)],
    // Always on: which sites get fake addresses is up to OryvexVPN's DNS, so the list can change while connected.
    sites: { range: SITE_FAKE_RANGE, port: o.sitesPort },
    ...(o.noQuic ? { noQuic: true } : {})
  }
}

/** Lets oryvex-perapp.exe take redirected connections (Windows Firewall would refuse them). Needs administrator rights. */
async function allowThroughFirewall(helper: string, log: Log): Promise<void> {
  try {
    const { stdout } = await exec('netsh.exe', ['advfirewall', 'firewall', 'show', 'rule', `name=${FIREWALL_RULE}`, 'verbose'], { windowsHide: true, timeout: 3500 })
    if (stdout.toLowerCase().includes(helper.toLowerCase())) return
  } catch {
    // No rule yet or firewall service slow/off.
  }
  await exec('netsh.exe', ['advfirewall', 'firewall', 'delete', 'rule', `name=${FIREWALL_RULE}`], { windowsHide: true, timeout: 3500 }).catch(() => undefined)
  await exec('netsh.exe', ['advfirewall', 'firewall', 'delete', 'rule', 'name=OryvexVPN Per-App'], { windowsHide: true, timeout: 3500 }).catch(() => undefined)
  await exec('netsh.exe', ['advfirewall', 'firewall', 'add', 'rule', `name=${FIREWALL_RULE}`, 'dir=in', 'action=allow', `program=${helper}`, 'enable=yes', 'profile=any'], { windowsHide: true, timeout: 3500 }).catch((e) =>
    log(`Could not let the Per-App helper through Windows Firewall: ${e instanceof Error ? e.message : e}`, 'warn')
  )
}

/** A running oryvex-perapp.exe. */
export interface PerAppRun {
  /** Whether QUIC passes through the server in use now (see PerAppOptions.noQuic). */
  setQuic(passes: boolean): void
  stop(): Promise<void>
}

/**
 * Starts redirecting the apps in the rules: oryvex-perapp.exe, which stops by itself when OryvexVPN
 * exits, so a crash never leaves apps redirected. Needs administrator rights.
 */
export async function startPerApp(
  helper: string,
  configFile: string,
  o: PerAppOptions,
  log: Log,
  onUnexpectedExit?: (code: number | null) => void
): Promise<PerAppRun> {
  await ensurePerAppDriverStarted(helper, log)
  // Run firewall rule check in parallel with a short cap so a slow/disabled Windows Firewall never stalls Per-App startup.
  const fw = allowThroughFirewall(helper, log).catch(() => undefined)
  await killStalePerApp()
  writeFileSync(configFile, JSON.stringify(buildPerAppConfig(o), null, 2))
  let lastError: unknown
  for (let attempt = 1; attempt <= 2; attempt++) {
    try {
      const run = await spawnPerAppOnce(helper, configFile, log, onUnexpectedExit)
      await Promise.race([fw, new Promise((r) => setTimeout(r, 800))])
      return run
    } catch (e) {
      lastError = e
      await killStalePerApp()
      if (attempt < 2) {
        log(`Per-App helper start attempt ${attempt} failed (${e instanceof Error ? e.message : e}); retrying…`, 'warn')
        await new Promise((r) => setTimeout(r, 500))
      }
    }
  }
  throw lastError instanceof Error ? lastError : new Error(String(lastError))
}

async function spawnPerAppOnce(
  helper: string,
  configFile: string,
  log: Log,
  onUnexpectedExit?: (code: number | null) => void
): Promise<PerAppRun> {
  const child = spawn(helper, ['-config', configFile, '-parent', String(process.pid)], { windowsHide: true, stdio: ['pipe', 'pipe', 'pipe'] })
  const lines: string[] = []
  const tail = () => (lines.length ? `:\n${lines.slice(-5).join('\n')}` : '')
  let ready = false
  let stopping = false
  await new Promise<void>((resolve, reject) => {
    const timer = setTimeout(() => {
      stopping = true
      child.kill()
      reject(new Error(`The Per-App driver did not start in time${tail()}`))
    }, 8000)
    const onLine = (line: string) => {
      if (line === 'ready') {
        ready = true
        clearTimeout(timer)
        resolve()
        return
      }
      lines.push(line)
      log(`[per-app] ${line}`, /fail|can't|couldn't|not installed|error/i.test(line) ? 'warn' : 'info')
    }
    createInterface({ input: child.stdout! }).on('line', onLine)
    createInterface({ input: child.stderr! }).on('line', onLine)
    child.once('error', (e) => {
      if (!ready) {
        clearTimeout(timer)
        reject(e)
      }
    })
    child.once('exit', (code) => {
      if (!ready) {
        clearTimeout(timer)
        reject(new Error(`The Per-App driver stopped (code ${code})${tail()}`))
      } else if (!stopping) {
        onUnexpectedExit?.(code)
      }
    })
  })
  // Writing to a program that just ended fails here, not in the caller; its exit is handled via onUnexpectedExit.
  child.stdin?.on('error', () => undefined)
  return {
    setQuic: (passes) => void child.stdin?.write(passes ? 'quic on\n' : 'quic off\n'),
    stop: () =>
      new Promise<void>((resolve) => {
        stopping = true
        if (child.exitCode !== null) return resolve()
        const timer = setTimeout(() => {
          child.kill()
          resolve()
        }, 3000)
        child.once('exit', () => {
          clearTimeout(timer)
          resolve()
        })
        // Closing its input is how it is asked to stop; it puts the adapter back at once.
        child.stdin?.end()
      })
  }
}

/**
 * Removes the ProxiFyre that OryvexVPN 0.6.0 and 0.6.1 installed (they used it before oryvex-perapp.exe
 * did its work); one someone set up with their own rules stays. Needs administrator rights.
 */
export async function removeOldProxiFyre(log: Log): Promise<void> {
  const dir = join(process.env.ProgramW6432 || process.env.ProgramFiles || 'C:\\Program Files', 'ProxiFyre')
  if (!existsSync(join(dir, 'ProxiFyre.exe'))) return
  try {
    if (JSON.parse(readFileSync(join(dir, 'app-config.json'), 'utf8')).writtenBy !== 'OryvexVPN') return
  } catch {
    // No rules at all: only OryvexVPN's installer put it there.
    if (existsSync(join(dir, 'app-config.json'))) return
  }
  const state = await serviceState('ProxiFyreService')
  if (state && state !== 'STOPPED') await exec('sc.exe', ['stop', 'ProxiFyreService'], { windowsHide: true }).catch(() => undefined)
  const { stdout } = await powershell(
    `$e = Get-ChildItem 'HKLM:\\SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\Uninstall' | ForEach-Object { Get-ItemProperty $_.PSPath } | ` +
      `Where-Object { $_.DisplayName -like 'ProxiFyre*' } | Select-Object -First 1; ` +
      `if ($e) { (Start-Process msiexec.exe -ArgumentList "/x $($e.PSChildName) /qn /norestart" -Wait -PassThru -WindowStyle Hidden).ExitCode }`
  ).catch(() => ({ stdout: '' }))
  if (stdout.trim()) log(`Removed ProxiFyre, which older versions of OryvexVPN installed; OryvexVPN does its work itself now (code ${stdout.trim()})`)
}

/**
 * Loopback addresses OryvexVPN can answer Windows' DNS on (Windows only asks port 53). Another local
 * DNS tool often holds 127.0.0.1:53, and any 127.x address works just as well.
 */
const DNS_ADDRESSES = ['127.0.0.1', '127.0.0.53', '127.53.53.53']

function udpFree(address: string): Promise<boolean> {
  return new Promise((resolve) => {
    const socket = createSocket('udp4')
    socket.once('error', () => resolve(false))
    socket.bind(53, address, () => socket.close(() => resolve(true)))
  })
}

function tcpFree(address: string): Promise<boolean> {
  return new Promise((resolve) => {
    const server = createServer()
    server.once('error', () => resolve(false))
    server.listen(53, address, () => server.close(() => resolve(true)))
  })
}

/** The first loopback address whose port 53 is free for both UDP and TCP (sing-box listens on both). */
export async function freeDnsAddress(): Promise<string | undefined> {
  for (const address of DNS_ADDRESSES) if ((await udpFree(address)) && (await tcpFree(address))) return address
  return undefined
}

/** Which programs hold port 53, e.g. "dnscrypt-proxy on 127.0.0.1", so the log can say. */
export async function dnsPortOwners(): Promise<string> {
  const { stdout } = await powershell(
    `@(Get-NetUDPEndpoint -LocalPort 53 -ErrorAction SilentlyContinue) + @(Get-NetTCPConnection -LocalPort 53 -State Listen -ErrorAction SilentlyContinue) | ` +
      `ForEach-Object { '{0} on {1}' -f (Get-Process -Id $_.OwningProcess -ErrorAction SilentlyContinue).ProcessName, $_.LocalAddress } | Sort-Object -Unique`
  )
  return stdout.trim().split(/\r?\n/).filter(Boolean).join(', ')
}

/**
 * Sends every Windows DNS lookup to OryvexVPN (a Name Resolution Policy rule for all names), so apps
 * on the VPN get real addresses instead of Iran's block page (10.10.34.x). Nothing about the
 * adapters changes, and no connection is dropped. Clearing the cache makes apps ask again.
 * `fallback` (the network's own DNS servers) come after OryvexVPN, so if OryvexVPN ever dies without
 * undoing this, Windows still resolves names.
 */
export async function pointDnsHere(address: string, fallback: string[]): Promise<void> {
  const servers = [address, ...fallback.filter((ip) => isIPv4(ip) && !ip.startsWith('127.'))].map((ip) => `'${ip}'`).join(',')
  await powershell(
    `Get-DnsClientNrptRule | Where-Object { $_.Comment -eq '${NRPT_COMMENT}' -or $_.Comment -eq 'OryvexVPN' } | Remove-DnsClientNrptRule -Force; ` +
      `Add-DnsClientNrptRule -Namespace '.' -NameServers ${servers} -Comment '${NRPT_COMMENT}'; Clear-DnsClientCache`,
    6000
  )
}

/**
 * A hidden PowerShell that waits for OryvexVPN to exit and then removes OryvexVPN's DNS rule. A clean
 * disconnect does that itself and ends the watchdog; it only matters when OryvexVPN crashes or is
 * killed while connected (oryvex-perapp.exe stops by itself then).
 */
export function startWatchdog(bridgePid: number): ChildProcess {
  const script =
    `try { (Get-Process -Id ${bridgePid} -ErrorAction Stop).WaitForExit() } catch {}; ` +
    `$r = @(Get-DnsClientNrptRule | Where-Object { $_.Comment -eq '${NRPT_COMMENT}' -or $_.Comment -eq 'OryvexVPN' }); if ($r.Count) { $r | Remove-DnsClientNrptRule -Force; Clear-DnsClientCache }`
  const child = spawn('powershell.exe', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-Command', script], {
    windowsHide: true,
    detached: true,
    stdio: 'ignore'
  })
  child.unref()
  return child
}

/** Undoes pointDnsHere. Safe to call when it never ran (also at startup, after a crash). */
export async function restoreDns(): Promise<boolean> {
  const { stdout } = await powershell(
    `$r = @(Get-DnsClientNrptRule | Where-Object { $_.Comment -eq '${NRPT_COMMENT}' -or $_.Comment -eq 'OryvexVPN' }); ` +
      `if ($r.Count) { $r | Remove-DnsClientNrptRule -Force; Clear-DnsClientCache }; $r.Count`,
    6000
  )
  return Number(stdout.trim()) > 0
}
