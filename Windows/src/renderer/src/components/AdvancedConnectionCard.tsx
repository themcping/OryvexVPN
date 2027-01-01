import { Shield, SlidersHorizontal, Sparkles } from 'lucide-react'
import {
  DEFAULT_ADVANCED_SETTINGS,
  type AdvancedConnectionSettings,
  type WarpModePreference
} from '../../../shared/types'
import { t, toLocalizedDigits } from '../i18n'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'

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
      <section className="rounded-2xl border border-[#1F1F26] bg-[#0F172A] p-4 space-y-4">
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
          <label className="flex flex-col gap-1.5 rounded-xl border border-[#1F1F26] bg-[#0A0A0D] p-3">
            <span className="text-zinc-400">{t('WARP Tunnel Mode (Gool / MiM / MASQUE)')}</span>
            <Select value={cfg.warpMode} onValueChange={(v) => set('warpMode', v as WarpModePreference)}>
              <SelectTrigger className="h-9 w-full rounded-lg border-[#1F1F26] bg-[#000000] px-2.5 text-xs text-zinc-100">
                <SelectValue />
              </SelectTrigger>
              <SelectContent className="rounded-xl">
                {WARP_MODES.map((m) => (
                  <SelectItem key={m.value} value={m.value} className="text-xs">
                    {t(m.label)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </label>

          <label className="flex flex-col gap-1.5 rounded-xl border border-[#1F1F26] bg-[#0A0A0D] p-3">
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

          <label className="flex flex-col gap-1.5 rounded-xl border border-[#1F1F26] bg-[#0A0A0D] p-3">
            <span className="text-zinc-400">{t('Custom WARP Endpoint (IP:Port)')}</span>
            <input
              type="text"
              dir="ltr"
              placeholder="e.g. 162.159.192.1:2408"
              value={cfg.warpCustomEndpoint}
              onChange={(e) => set('warpCustomEndpoint', e.target.value.trim())}
              className="rounded-lg border border-[#1F1F26] bg-[#000000] px-2.5 py-1.5 text-zinc-100 font-mono"
            />
          </label>

          <label className="flex flex-col gap-1.5 rounded-xl border border-[#1F1F26] bg-[#0A0A0D] p-3">
            <span className="text-zinc-400">{t('Custom WARP SNI')}</span>
            <input
              type="text"
              dir="ltr"
              placeholder="e.g. www.chess.com"
              value={cfg.warpCustomSni}
              onChange={(e) => set('warpCustomSni', e.target.value.trim())}
              className="rounded-lg border border-[#1F1F26] bg-[#000000] px-2.5 py-1.5 text-zinc-100 font-mono"
            />
          </label>

          <label className="flex flex-col gap-1.5 rounded-xl border border-[#1F1F26] bg-[#0A0A0D] p-3 sm:col-span-2">
            <span className="text-zinc-400">{t('WARP Reserved Bytes (optional)')}</span>
            <input
              type="text"
              dir="ltr"
              placeholder="e.g. 12,34,56"
              value={cfg.warpReserved}
              onChange={(e) => set('warpReserved', e.target.value.trim())}
              className="rounded-lg border border-[#1F1F26] bg-[#000000] px-2.5 py-1.5 text-zinc-100 font-mono"
            />
          </label>
        </div>

        {/* ECH, IP Stack & Aether Obfuscation Profile */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
          <label className="flex items-center justify-between rounded-xl border border-[#1F1F26] bg-[#0A0A0D] p-3 cursor-pointer">
            <span className="text-slate-200 font-medium">{t('Encrypted ClientHello (ECH)')}</span>
            <input
              type="checkbox"
              checked={Boolean(cfg.warpEch)}
              onChange={(e) => set('warpEch', e.target.checked)}
              className="h-4 w-4 accent-[var(--oryvex-primary,#2563EB)]"
            />
          </label>

          <label className="flex flex-col gap-1.5 rounded-xl border border-[#1F1F26] bg-[#0A0A0D] p-3">
            <span className="text-slate-400">{t('IP Stack')}</span>
            <Select value={cfg.warpIpStack ?? 'auto'} onValueChange={(v) => set('warpIpStack', v as AdvancedConnectionSettings['warpIpStack'])}>
              <SelectTrigger className="h-9 w-full rounded-lg border-[#1F1F26] bg-[#000000] px-2.5 text-xs text-slate-100">
                <SelectValue />
              </SelectTrigger>
              <SelectContent className="rounded-xl">
                <SelectItem value="auto" className="text-xs">{t('Auto')}</SelectItem>
                <SelectItem value="ipv4" className="text-xs">IPv4 (-4)</SelectItem>
                <SelectItem value="ipv6" className="text-xs">IPv6 (-6)</SelectItem>
                <SelectItem value="dual" className="text-xs">{t('Dual Stack')}</SelectItem>
              </SelectContent>
            </Select>
          </label>

          <label className="flex flex-col gap-1.5 rounded-xl border border-[#1F1F26] bg-[#0A0A0D] p-3">
            <span className="text-slate-400">{t('Obfuscation Profile (Noize)')}</span>
            <Select value={cfg.warpNoizeProfile ?? 'auto'} onValueChange={(v) => set('warpNoizeProfile', v as AdvancedConnectionSettings['warpNoizeProfile'])}>
              <SelectTrigger className="h-9 w-full rounded-lg border-[#1F1F26] bg-[#000000] px-2.5 text-xs text-slate-100">
                <SelectValue />
              </SelectTrigger>
              <SelectContent className="rounded-xl">
                <SelectItem value="auto" className="text-xs">{t('Auto')}</SelectItem>
                <SelectItem value="off" className="text-xs">{t('Off')}</SelectItem>
                <SelectItem value="light" className="text-xs">{t('Light')}</SelectItem>
                <SelectItem value="firewall" className="text-xs">{t('Firewall')}</SelectItem>
                <SelectItem value="balanced" className="text-xs">{t('Balanced')}</SelectItem>
                <SelectItem value="gfw" className="text-xs">GFW</SelectItem>
                <SelectItem value="aggressive" className="text-xs">{t('Aggressive')}</SelectItem>
              </SelectContent>
            </Select>
          </label>
        </div>

        {/* WARP Noise / Junk Packets */}
        <div className="rounded-xl border border-[#1F1F26] bg-[#0A0A0D] p-3 space-y-3 text-xs">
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
                  className="rounded-lg border border-[#1F1F26] bg-[#000000] px-2.5 py-1.5 text-zinc-100 font-mono"
                />
              </label>
              <label className="flex flex-col gap-1">
                <span className="text-zinc-400">{t('Noise Size (bytes)')}</span>
                <input
                  type="text"
                  dir="ltr"
                  value={cfg.warpNoiseSize}
                  onChange={(e) => set('warpNoiseSize', e.target.value)}
                  className="rounded-lg border border-[#1F1F26] bg-[#000000] px-2.5 py-1.5 text-zinc-100 font-mono"
                />
              </label>
              <label className="flex flex-col gap-1">
                <span className="text-zinc-400">{t('Noise Delay (ms)')}</span>
                <input
                  type="text"
                  dir="ltr"
                  value={cfg.warpNoiseDelay}
                  onChange={(e) => set('warpNoiseDelay', e.target.value)}
                  className="rounded-lg border border-[#1F1F26] bg-[#000000] px-2.5 py-1.5 text-zinc-100 font-mono"
                />
              </label>
            </div>
          )}
        </div>
      </section>

      {/* Full OryvexVPN Core, DNS, Fragment & Mux Settings */}
      <section className="rounded-2xl border border-[#1F1F26] bg-[#0F172A] p-4 space-y-4">
        <div className="flex items-center gap-2">
          <SlidersHorizontal className="h-4 w-4 text-[var(--oryvex-hi,#60A5FA)]" />
          <h3 className="text-sm font-bold text-zinc-100">{t('Advanced Connection Settings')}</h3>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
          <label className="flex flex-col gap-1.5 rounded-xl border border-[#1F1F26] bg-[#0A0A0D] p-3">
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

          <label className="flex flex-col gap-1.5 rounded-xl border border-[#1F1F26] bg-[#0A0A0D] p-3">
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

          <label className="flex flex-col gap-1.5 rounded-xl border border-[#1F1F26] bg-[#0A0A0D] p-3">
            <span className="text-zinc-400">{t('DNS Strategy')}</span>
            <Select value={cfg.dnsStrategy} onValueChange={(v) => set('dnsStrategy', v as AdvancedConnectionSettings['dnsStrategy'])}>
              <SelectTrigger className="h-9 w-full rounded-lg border-[#1F1F26] bg-[#000000] px-2.5 text-xs text-zinc-100">
                <SelectValue />
              </SelectTrigger>
              <SelectContent className="rounded-xl">
                <SelectItem value="prefer_ipv4" className="text-xs">{t('Prefer IPv4')}</SelectItem>
                <SelectItem value="ipv4_only" className="text-xs">{t('IPv4 Only')}</SelectItem>
                <SelectItem value="prefer_ipv6" className="text-xs">{t('Prefer IPv6')}</SelectItem>
                <SelectItem value="auto" className="text-xs">{t('Auto')}</SelectItem>
              </SelectContent>
            </Select>
          </label>

          <label className="flex flex-col gap-1.5 rounded-xl border border-[#1F1F26] bg-[#0A0A0D] p-3">
            <span className="text-zinc-400">{t('Custom Cloudflare Clean IP')}</span>
            <input
              type="text"
              dir="ltr"
              placeholder="e.g. 162.159.193.10"
              value={cfg.customCloudflareIp}
              onChange={(e) => set('customCloudflareIp', e.target.value.trim())}
              className="rounded-lg border border-[#1F1F26] bg-[#000000] px-2.5 py-1.5 text-zinc-100 font-mono"
            />
          </label>

          <label className="flex flex-col gap-1.5 rounded-xl border border-[#1F1F26] bg-[#0A0A0D] p-3">
            <span className="text-zinc-400">{t('Remote DNS (DoH / UDP)')}</span>
            <input
              type="text"
              dir="ltr"
              value={cfg.remoteDns}
              onChange={(e) => set('remoteDns', e.target.value.trim())}
              className="rounded-lg border border-[#1F1F26] bg-[#000000] px-2.5 py-1.5 text-zinc-100 font-mono"
            />
          </label>

          <label className="flex flex-col gap-1.5 rounded-xl border border-[#1F1F26] bg-[#0A0A0D] p-3">
            <span className="text-zinc-400">{t('Direct DNS')}</span>
            <input
              type="text"
              dir="ltr"
              value={cfg.directDns}
              onChange={(e) => set('directDns', e.target.value.trim())}
              className="rounded-lg border border-[#1F1F26] bg-[#000000] px-2.5 py-1.5 text-zinc-100 font-mono"
            />
          </label>

          <label className="flex flex-col gap-1.5 rounded-xl border border-[#1F1F26] bg-[#0A0A0D] p-3">
            <span className="text-zinc-400">{t('TLS Fragment Length')}</span>
            <input
              type="text"
              dir="ltr"
              value={cfg.tlsFragmentLength}
              onChange={(e) => set('tlsFragmentLength', e.target.value)}
              className="rounded-lg border border-[#1F1F26] bg-[#000000] px-2.5 py-1.5 text-zinc-100 font-mono"
            />
          </label>

          <label className="flex flex-col gap-1.5 rounded-xl border border-[#1F1F26] bg-[#0A0A0D] p-3">
            <span className="text-zinc-400">{t('TLS Fragment Interval (ms)')}</span>
            <input
              type="text"
              dir="ltr"
              value={cfg.tlsFragmentInterval}
              onChange={(e) => set('tlsFragmentInterval', e.target.value)}
              className="rounded-lg border border-[#1F1F26] bg-[#000000] px-2.5 py-1.5 text-zinc-100 font-mono"
            />
          </label>

          <label className="flex flex-col gap-1.5 rounded-xl border border-[#1F1F26] bg-[#0A0A0D] p-3">
            <span className="text-zinc-400">{t('Mux Protocol')}</span>
            <Select value={cfg.muxProtocol} onValueChange={(v) => set('muxProtocol', v as AdvancedConnectionSettings['muxProtocol'])}>
              <SelectTrigger className="h-9 w-full rounded-lg border-[#1F1F26] bg-[#000000] px-2.5 text-xs text-zinc-100">
                <SelectValue />
              </SelectTrigger>
              <SelectContent className="rounded-xl">
                <SelectItem value="h2mux" className="text-xs">h2mux</SelectItem>
                <SelectItem value="smux" className="text-xs">smux</SelectItem>
                <SelectItem value="yamux" className="text-xs">yamux</SelectItem>
              </SelectContent>
            </Select>
          </label>

          <label className="flex flex-col gap-1.5 rounded-xl border border-[#1F1F26] bg-[#0A0A0D] p-3">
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
              className="flex items-center justify-between gap-2 rounded-xl border border-[#1F1F26] bg-[#0A0A0D] px-3 py-2.5 cursor-pointer hover:border-zinc-600 transition-colors"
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
