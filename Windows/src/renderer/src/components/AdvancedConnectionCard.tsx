import { Shield, SlidersHorizontal, Sparkles } from 'lucide-react'
import {
  DEFAULT_ADVANCED_SETTINGS,
  type AdvancedConnectionSettings,
  type WarpModePreference
} from '../../../shared/types'
import { t, toLocalizedDigits } from '../i18n'

interface Props {
  value?: AdvancedConnectionSettings
  onChange: (next: AdvancedConnectionSettings) => void
}

const WARP_MODES: { value: WarpModePreference; label: string }[] = [
  { value: 'auto', label: 'Auto (Fastest)' },
  { value: 'auto-foreign', label: 'Auto Foreign (Gool + MiM)' },
  { value: 'gool', label: 'Gool (WARP-in-WARP H2)' },
  { value: 'gool-h3', label: 'Gool H3 (WARP-in-WARP H3)' },
  { value: 'mim-h2', label: 'MiM H2 (MASQUE-in-MASQUE)' },
  { value: 'h3', label: 'MASQUE HTTP/3' },
  { value: 'h2', label: 'MASQUE HTTP/2' },
  { value: 'h2-fragment', label: 'MASQUE H2 + Fragment' },
  { value: 'h2-hidden', label: 'MASQUE H2 Hidden SNI' },
  { value: 'wireguard', label: 'WireGuard (UDP)' }
]

export function AdvancedConnectionCard({ value, onChange }: Props) {
  const cfg: AdvancedConnectionSettings = { ...DEFAULT_ADVANCED_SETTINGS, ...(value || {}) }
  const set = <K extends keyof AdvancedConnectionSettings>(k: K, v: AdvancedConnectionSettings[K]) =>
    onChange({ ...cfg, [k]: v })

  return (
    <div className="space-y-4">
      {/* WARP Pro & Gool (WARP-in-WARP) */}
      <section className="rounded-2xl border border-[#1E293B] bg-[#0F172A] p-4 space-y-4">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Sparkles className="h-4 w-4 text-[var(--oryvex-hi,#60A5FA)]" />
            <h3 className="text-sm font-bold text-zinc-100">{t('WARP Engine & Gool (WARP-in-WARP)')}</h3>
          </div>
          <span className="rounded-full bg-[var(--oryvex-primary,#2563EB)]/15 px-2.5 py-0.5 text-[11px] font-medium text-[var(--oryvex-hi,#60A5FA)]">
            {cfg.warpMode.toUpperCase()}
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
          <label className="flex flex-col gap-1.5 rounded-xl border border-[#1E293B] bg-[#111827] p-3">
            <span className="text-zinc-400">{t('WARP Tunnel Mode (Gool / MiM / MASQUE)')}</span>
            <select
              value={cfg.warpMode}
              onChange={(e) => set('warpMode', e.target.value as WarpModePreference)}
              className="rounded-lg border border-[#1E293B] bg-[#0B0F17] px-2.5 py-1.5 text-zinc-100"
            >
              {WARP_MODES.map((m) => (
                <option key={m.value} value={m.value}>
                  {t(m.label)}
                </option>
              ))}
            </select>
          </label>

          <label className="flex flex-col gap-1.5 rounded-xl border border-[#1E293B] bg-[#111827] p-3">
            <span className="text-zinc-400">{t('WARP MTU Size')} ({toLocalizedDigits(cfg.warpMtu)})</span>
            <input
              type="range"
              min={1200}
              max={1420}
              step={10}
              value={cfg.warpMtu}
              onChange={(e) => set('warpMtu', Number(e.target.value))}
              className="accent-[var(--oryvex-primary,#2563EB)]"
            />
          </label>

          <label className="flex flex-col gap-1.5 rounded-xl border border-[#1E293B] bg-[#111827] p-3">
            <span className="text-zinc-400">{t('Custom WARP Endpoint (IP:Port)')}</span>
            <input
              type="text"
              dir="ltr"
              placeholder="e.g. 162.159.192.1:2408"
              value={cfg.warpCustomEndpoint}
              onChange={(e) => set('warpCustomEndpoint', e.target.value.trim())}
              className="rounded-lg border border-[#1E293B] bg-[#0B0F17] px-2.5 py-1.5 text-zinc-100 font-mono"
            />
          </label>

          <label className="flex flex-col gap-1.5 rounded-xl border border-[#1E293B] bg-[#111827] p-3">
            <span className="text-zinc-400">{t('Custom WARP SNI')}</span>
            <input
              type="text"
              dir="ltr"
              placeholder="e.g. www.chess.com"
              value={cfg.warpCustomSni}
              onChange={(e) => set('warpCustomSni', e.target.value.trim())}
              className="rounded-lg border border-[#1E293B] bg-[#0B0F17] px-2.5 py-1.5 text-zinc-100 font-mono"
            />
          </label>

          <label className="flex flex-col gap-1.5 rounded-xl border border-[#1E293B] bg-[#111827] p-3 sm:col-span-2">
            <span className="text-zinc-400">{t('WARP Reserved Bytes (optional)')}</span>
            <input
              type="text"
              dir="ltr"
              placeholder="e.g. 12,34,56"
              value={cfg.warpReserved}
              onChange={(e) => set('warpReserved', e.target.value.trim())}
              className="rounded-lg border border-[#1E293B] bg-[#0B0F17] px-2.5 py-1.5 text-zinc-100 font-mono"
            />
          </label>
        </div>

        {/* ECH, IP Stack & Aether Obfuscation Profile */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
          <label className="flex items-center justify-between rounded-xl border border-[#1E293B] bg-[#111827] p-3 cursor-pointer">
            <span className="text-slate-200 font-medium">{t('Encrypted ClientHello (ECH)')}</span>
            <input
              type="checkbox"
              checked={Boolean(cfg.warpEch)}
              onChange={(e) => set('warpEch', e.target.checked)}
              className="h-4 w-4 accent-[var(--oryvex-primary,#2563EB)]"
            />
          </label>

          <label className="flex flex-col gap-1.5 rounded-xl border border-[#1E293B] bg-[#111827] p-3">
            <span className="text-slate-400">{t('IP Stack')}</span>
            <select
              value={cfg.warpIpStack ?? 'auto'}
              onChange={(e) => set('warpIpStack', e.target.value as AdvancedConnectionSettings['warpIpStack'])}
              className="rounded-lg border border-[#1E293B] bg-[#0B0F17] px-2.5 py-1.5 text-slate-100"
            >
              <option value="auto">{t('Auto')}</option>
              <option value="ipv4">IPv4 (-4)</option>
              <option value="ipv6">IPv6 (-6)</option>
              <option value="dual">{t('Dual Stack')}</option>
            </select>
          </label>

          <label className="flex flex-col gap-1.5 rounded-xl border border-[#1E293B] bg-[#111827] p-3">
            <span className="text-slate-400">{t('Obfuscation Profile (Noize)')}</span>
            <select
              value={cfg.warpNoizeProfile ?? 'auto'}
              onChange={(e) => set('warpNoizeProfile', e.target.value as AdvancedConnectionSettings['warpNoizeProfile'])}
              className="rounded-lg border border-[#1E293B] bg-[#0B0F17] px-2.5 py-1.5 text-slate-100"
            >
              <option value="auto">{t('Auto')}</option>
              <option value="off">{t('Off')}</option>
              <option value="light">Light</option>
              <option value="firewall">Firewall</option>
              <option value="balanced">Balanced</option>
              <option value="gfw">GFW</option>
              <option value="aggressive">Aggressive</option>
            </select>
          </label>
        </div>

        {/* WARP Noise / Junk Packets */}
        <div className="rounded-xl border border-[#1E293B] bg-[#111827] p-3 space-y-3 text-xs">
          <label className="flex items-center justify-between gap-2 cursor-pointer">
            <div>
              <div className="font-medium text-zinc-100">{t('WARP Noise / Junk Packets (Anti-DPI)')}</div>
              <div className="text-[11px] text-zinc-400">{t('Injects randomized handshake noise packets to bypass strict UDP/QUIC filtering')}</div>
            </div>
            <input
              type="checkbox"
              checked={cfg.warpNoiseEnabled}
              onChange={(e) => set('warpNoiseEnabled', e.target.checked)}
              className="h-4 w-4 accent-[var(--oryvex-primary,#2563EB)]"
            />
          </label>

          {cfg.warpNoiseEnabled && (
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 pt-1">
              <label className="flex flex-col gap-1">
                <span className="text-zinc-400">{t('Noise Count')}</span>
                <input
                  type="text"
                  dir="ltr"
                  value={cfg.warpNoiseCount}
                  onChange={(e) => set('warpNoiseCount', e.target.value)}
                  className="rounded-lg border border-[#1E293B] bg-[#0B0F17] px-2.5 py-1.5 text-zinc-100 font-mono"
                />
              </label>
              <label className="flex flex-col gap-1">
                <span className="text-zinc-400">{t('Noise Size (bytes)')}</span>
                <input
                  type="text"
                  dir="ltr"
                  value={cfg.warpNoiseSize}
                  onChange={(e) => set('warpNoiseSize', e.target.value)}
                  className="rounded-lg border border-[#1E293B] bg-[#0B0F17] px-2.5 py-1.5 text-zinc-100 font-mono"
                />
              </label>
              <label className="flex flex-col gap-1">
                <span className="text-zinc-400">{t('Noise Delay (ms)')}</span>
                <input
                  type="text"
                  dir="ltr"
                  value={cfg.warpNoiseDelay}
                  onChange={(e) => set('warpNoiseDelay', e.target.value)}
                  className="rounded-lg border border-[#1E293B] bg-[#0B0F17] px-2.5 py-1.5 text-zinc-100 font-mono"
                />
              </label>
            </div>
          )}
        </div>
      </section>

      {/* Full OryvexVPN Core, DNS, Fragment & Mux Settings */}
      <section className="rounded-2xl border border-[#1E293B] bg-[#0F172A] p-4 space-y-4">
        <div className="flex items-center gap-2">
          <SlidersHorizontal className="h-4 w-4 text-[var(--oryvex-hi,#60A5FA)]" />
          <h3 className="text-sm font-bold text-zinc-100">{t('Advanced Connection Settings')}</h3>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
          <label className="flex flex-col gap-1.5 rounded-xl border border-[#1E293B] bg-[#111827] p-3">
            <span className="text-zinc-400">{t('MTU Size')} ({toLocalizedDigits(cfg.mtu)})</span>
            <input
              type="range"
              min={1200}
              max={1500}
              step={10}
              value={cfg.mtu}
              onChange={(e) => set('mtu', Number(e.target.value))}
              className="accent-[var(--oryvex-primary,#2563EB)]"
            />
          </label>

          <label className="flex flex-col gap-1.5 rounded-xl border border-[#1E293B] bg-[#111827] p-3">
            <span className="text-zinc-400">{t('Dial Timeout (s)')} ({toLocalizedDigits(cfg.dialTimeoutSec)})</span>
            <input
              type="range"
              min={3}
              max={25}
              step={1}
              value={cfg.dialTimeoutSec}
              onChange={(e) => set('dialTimeoutSec', Number(e.target.value))}
              className="accent-[var(--oryvex-primary,#2563EB)]"
            />
          </label>

          <label className="flex flex-col gap-1.5 rounded-xl border border-[#1E293B] bg-[#111827] p-3">
            <span className="text-zinc-400">{t('DNS Strategy')}</span>
            <select
              value={cfg.dnsStrategy}
              onChange={(e) => set('dnsStrategy', e.target.value as AdvancedConnectionSettings['dnsStrategy'])}
              className="rounded-lg border border-[#1E293B] bg-[#0B0F17] px-2.5 py-1.5 text-zinc-100"
            >
              <option value="prefer_ipv4">{t('Prefer IPv4')}</option>
              <option value="ipv4_only">{t('IPv4 Only')}</option>
              <option value="prefer_ipv6">{t('Prefer IPv6')}</option>
              <option value="auto">{t('Auto')}</option>
            </select>
          </label>

          <label className="flex flex-col gap-1.5 rounded-xl border border-[#1E293B] bg-[#111827] p-3">
            <span className="text-zinc-400">{t('Custom Cloudflare Clean IP')}</span>
            <input
              type="text"
              dir="ltr"
              placeholder="e.g. 162.159.193.10"
              value={cfg.customCloudflareIp}
              onChange={(e) => set('customCloudflareIp', e.target.value.trim())}
              className="rounded-lg border border-[#1E293B] bg-[#0B0F17] px-2.5 py-1.5 text-zinc-100 font-mono"
            />
          </label>

          <label className="flex flex-col gap-1.5 rounded-xl border border-[#1E293B] bg-[#111827] p-3">
            <span className="text-zinc-400">{t('Remote DNS (DoH / UDP)')}</span>
            <input
              type="text"
              dir="ltr"
              value={cfg.remoteDns}
              onChange={(e) => set('remoteDns', e.target.value.trim())}
              className="rounded-lg border border-[#1E293B] bg-[#0B0F17] px-2.5 py-1.5 text-zinc-100 font-mono"
            />
          </label>

          <label className="flex flex-col gap-1.5 rounded-xl border border-[#1E293B] bg-[#111827] p-3">
            <span className="text-zinc-400">{t('Direct DNS')}</span>
            <input
              type="text"
              dir="ltr"
              value={cfg.directDns}
              onChange={(e) => set('directDns', e.target.value.trim())}
              className="rounded-lg border border-[#1E293B] bg-[#0B0F17] px-2.5 py-1.5 text-zinc-100 font-mono"
            />
          </label>

          <label className="flex flex-col gap-1.5 rounded-xl border border-[#1E293B] bg-[#111827] p-3">
            <span className="text-zinc-400">{t('TLS Fragment Length')}</span>
            <input
              type="text"
              dir="ltr"
              value={cfg.tlsFragmentLength}
              onChange={(e) => set('tlsFragmentLength', e.target.value)}
              className="rounded-lg border border-[#1E293B] bg-[#0B0F17] px-2.5 py-1.5 text-zinc-100 font-mono"
            />
          </label>

          <label className="flex flex-col gap-1.5 rounded-xl border border-[#1E293B] bg-[#111827] p-3">
            <span className="text-zinc-400">{t('TLS Fragment Interval (ms)')}</span>
            <input
              type="text"
              dir="ltr"
              value={cfg.tlsFragmentInterval}
              onChange={(e) => set('tlsFragmentInterval', e.target.value)}
              className="rounded-lg border border-[#1E293B] bg-[#0B0F17] px-2.5 py-1.5 text-zinc-100 font-mono"
            />
          </label>

          <label className="flex flex-col gap-1.5 rounded-xl border border-[#1E293B] bg-[#111827] p-3">
            <span className="text-zinc-400">{t('Mux Protocol')}</span>
            <select
              value={cfg.muxProtocol}
              onChange={(e) => set('muxProtocol', e.target.value as AdvancedConnectionSettings['muxProtocol'])}
              className="rounded-lg border border-[#1E293B] bg-[#0B0F17] px-2.5 py-1.5 text-zinc-100"
            >
              <option value="h2mux">h2mux</option>
              <option value="smux">smux</option>
              <option value="yamux">yamux</option>
            </select>
          </label>

          <label className="flex flex-col gap-1.5 rounded-xl border border-[#1E293B] bg-[#111827] p-3">
            <span className="text-zinc-400">{t('Mux Max Connections')} ({toLocalizedDigits(cfg.muxMaxConnections)})</span>
            <input
              type="range"
              min={1}
              max={16}
              step={1}
              value={cfg.muxMaxConnections}
              onChange={(e) => set('muxMaxConnections', Number(e.target.value))}
              className="accent-[var(--oryvex-primary,#2563EB)]"
            />
          </label>
        </div>

        <div className="flex items-center gap-2 pt-1">
          <Shield className="h-3.5 w-3.5 text-zinc-400" />
          <span className="text-xs font-semibold text-zinc-300">{t('Routing & Protocol Flags')}</span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-2.5 text-xs">
          {(
            [
              ['tcpFastOpen', 'TCP Fast Open'],
              ['tlsFragment', 'TLS Fragment'],
              ['mux', 'Multiplexing (Mux)'],
              ['enableSniffing', 'Traffic Sniffing'],
              ['bypassLan', 'Bypass LAN'],
              ['autoReconnect', 'Auto Reconnect'],
              ['strictRoute', 'Kill Switch / Strict Route'],
              ['allowInsecure', 'Allow Insecure TLS']
            ] as const
          ).map(([key, label]) => (
            <label
              key={key}
              className="flex items-center justify-between gap-2 rounded-xl border border-[#1E293B] bg-[#111827] px-3 py-2.5 cursor-pointer hover:border-zinc-600 transition-colors"
            >
              <span className="text-zinc-200">{t(label)}</span>
              <input
                type="checkbox"
                checked={Boolean(cfg[key])}
                onChange={(e) => set(key, e.target.checked)}
                className="h-4 w-4 accent-[var(--oryvex-primary,#2563EB)]"
              />
            </label>
          ))}
        </div>
      </section>
    </div>
  )
}
