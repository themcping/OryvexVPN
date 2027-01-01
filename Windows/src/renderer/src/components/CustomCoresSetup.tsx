import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Check, Copy, KeyRound, LoaderCircle, Play, Radar, Save, Trash2, Upload } from 'lucide-react'
import type {
  NimbexSetup,
  OryDrivePollProfile,
  OryDriveRouteMode,
  OryDriveSetup,
  OryDriveUtlsProfile,
  OwnWaysInfo
} from '../../../shared/types'
import { api, type PageProps } from '../App'
import { t, toLocalizedDigits } from '@/i18n'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { Input, Textarea } from '@/components/ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Switch } from '@/components/ui/switch'
import { Badge } from '@/components/ui/badge'

interface CoreSetupProps {
  info?: OwnWaysInfo
  onInfo: (next: OwnWaysInfo) => void
  run: PageProps['run']
  compact?: boolean
}

function StepBox({
  step,
  title,
  subtitle,
  accent,
  children
}: {
  step: number
  title: string
  subtitle?: string
  accent: string
  children: ReactNode
}) {
  return (
    <div className="rounded-xl border border-white/[0.07] bg-white/[0.02] p-3.5 transition-colors hover:border-white/[0.11]">
      <div className="mb-3 flex items-start gap-2.5">
        <span
          className={cn(
            'grid size-6 shrink-0 place-items-center rounded-lg border text-[11px] font-bold tabular-nums',
            accent
          )}
        >
          {toLocalizedDigits(step)}
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-[12.5px] font-semibold text-foreground">{title}</p>
          {subtitle && <p className="mt-0.5 text-[11.5px] leading-relaxed text-muted-foreground">{subtitle}</p>}
        </div>
      </div>
      <div className="flex flex-col gap-3 ps-0 sm:ps-8">{children}</div>
    </div>
  )
}

function FieldLabel({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex items-center justify-between gap-2">
        <span className="text-[12px] font-medium text-foreground">{label}</span>
        {hint && <span className="text-[11px] text-muted-foreground">{hint}</span>}
      </div>
      {children}
    </div>
  )
}

function ToggleRow({
  label,
  hint,
  checked,
  onCheckedChange
}: {
  label: string
  hint?: string
  checked: boolean
  onCheckedChange: (v: boolean) => void
}) {
  return (
    <div className="flex items-center justify-between gap-3 rounded-lg border border-white/[0.06] bg-black/25 px-3 py-2">
      <div className="min-w-0">
        <p className="text-[12px] font-medium text-foreground">{label}</p>
        {hint && <p className="mt-0.5 text-[11px] text-muted-foreground">{hint}</p>}
      </div>
      <Switch checked={checked} onCheckedChange={onCheckedChange} />
    </div>
  )
}

export function OryDriveSetupPanel({ info, onInfo, run, compact }: CoreSetupProps) {
  const cur = info?.orydrive
  const fileRef = useRef<HTMLInputElement>(null)
  const [configText, setConfigText] = useState('')
  const [routeMode, setRouteMode] = useState<OryDriveRouteMode>(cur?.routeMode ?? 'auto')
  const [googleIp, setGoogleIp] = useState(cur?.googleIp ?? '')
  const [frontSni, setFrontSni] = useState(cur?.frontSni ?? '')
  const [sniRotation, setSniRotation] = useState(cur?.sniRotation ?? false)
  const [utlsProfile, setUtlsProfile] = useState<OryDriveUtlsProfile>(cur?.utlsProfile ?? 'chrome')
  const [tlsFragment, setTlsFragment] = useState(cur?.tlsFragment ?? false)
  const [fragmentBytes, setFragmentBytes] = useState(String(cur?.fragmentBytes ?? 40))
  const [fragmentDelayMs, setFragmentDelayMs] = useState(String(cur?.fragmentDelayMs ?? 15))
  const [autoScanEdgeIp, setAutoScanEdgeIp] = useState(cur?.autoScanEdgeIp ?? true)
  const [pollProfile, setPollProfile] = useState<OryDrivePollProfile>(cur?.pollProfile ?? 'balanced')
  const [burstPollMs, setBurstPollMs] = useState(String(cur?.burstPollMs ?? 90))
  const [pollMs, setPollMs] = useState(String(cur?.pollMs ?? 250))
  const [transport, setTransport] = useState<'muxv5' | 'muxv4'>(cur?.transport ?? 'muxv5')
  const [timeoutSeconds, setTimeoutSeconds] = useState(String(cur?.timeoutSeconds ?? 240))
  const [scanning, setScanning] = useState(false)

  useEffect(() => {
    if (!cur) return
    setRouteMode(cur.routeMode)
    setGoogleIp(cur.googleIp)
    setFrontSni(cur.frontSni)
    setSniRotation(cur.sniRotation)
    setUtlsProfile(cur.utlsProfile)
    setTlsFragment(cur.tlsFragment)
    setFragmentBytes(String(cur.fragmentBytes))
    setFragmentDelayMs(String(cur.fragmentDelayMs))
    setAutoScanEdgeIp(cur.autoScanEdgeIp)
    setPollProfile(cur.pollProfile)
    setBurstPollMs(String(cur.burstPollMs))
    setPollMs(String(cur.pollMs))
    setTransport(cur.transport)
    setTimeoutSeconds(String(cur.timeoutSeconds))
  }, [cur])

  const handleSave = async (connectAfter = false) => {
    const payload: OryDriveSetup = {
      configText: configText.trim(),
      routeMode,
      googleIp: googleIp.trim(),
      frontSni: frontSni.trim(),
      sniRotation,
      utlsProfile,
      tlsFragment,
      fragmentBytes: Number(fragmentBytes) || 40,
      fragmentDelayMs: Number(fragmentDelayMs) || 15,
      autoScanEdgeIp,
      pollProfile,
      burstPollMs: Number(burstPollMs) || 90,
      pollMs: Number(pollMs) || 250,
      transport,
      timeoutSeconds: Number(timeoutSeconds) || 240
    }
    await run(
      async () => {
        const updated = await api.setOryDrive(payload)
        onInfo(updated)
        setConfigText('')
        if (connectAfter) await api.useOwnWay('orydrive')
      },
      () => (connectAfter ? t('OryDrive saved and selected') : t('OryDrive settings saved'))
    )
  }

  const handleScan = async () => {
    setScanning(true)
    try {
      await run(
        async () => {
          const hit = await api.scanOryDriveEdgeIp(frontSni.trim() || 'www.google.com')
          if (!hit) throw new Error(t('No reachable Google Edge IP found right now'))
          setGoogleIp(hit.ip)
        },
        () => t('Fastest Google Edge IP selected')
      )
    } finally {
      setScanning(false)
    }
  }

  const handleFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return
    const reader = new FileReader()
    reader.onload = () => {
      if (typeof reader.result === 'string') setConfigText(reader.result.trim())
    }
    reader.readAsText(file)
    e.target.value = ''
  }

  const accent = 'border-emerald-500/35 bg-emerald-500/15 text-emerald-300'

  return (
    <div className={cn('flex flex-col gap-3', compact && 'pt-1')}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Badge variant={cur?.configured ? 'default' : 'outline'} className={cur?.configured ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/35' : ''}>
            {cur?.configured ? t('Configured') : t('Needs setting up')}
          </Badge>
          {cur?.configured && (
            <span className="text-[11.5px] text-muted-foreground">
              {t('Route mode')}: <strong className="text-foreground">{cur.routeMode}</strong>
            </span>
          )}
        </div>
        {cur?.configured && (
          <Button
            variant="ghost"
            size="sm"
            onClick={() =>
              void run(
                async () => onInfo(await api.removeOwnWay('orydrive')),
                () => t('Removed')
              )
            }
          >
            <Trash2 className="size-3.5" />
            {t('Remove')}
          </Button>
        )}
      </div>

      {/* Step 1: Import Profile */}
      <StepBox
        step={1}
        title={t('Import OryDrive client profile')}
        subtitle={t('Paste your client.oryvexdt token or client.json exported from your OryDrive Exit panel, or load the file directly.')}
        accent={accent}
      >
        <div className="flex flex-wrap items-center gap-2">
          <input ref={fileRef} type="file" accept=".oryvexdt,.json,.txt" className="hidden" onChange={handleFile} />
          <Button type="button" variant="outline" size="sm" onClick={() => fileRef.current?.click()}>
            <Upload className="size-3.5" />
            {t('Load profile file')}
          </Button>
          {cur?.configured && (
            <span className="inline-flex items-center gap-1 text-[11.5px] text-emerald-400">
              <Check className="size-3.5" />
              {t('Profile saved (leave empty to keep current profile)')}
            </span>
          )}
        </div>
        <Textarea
          rows={3}
          dir="ltr"
          className="font-mono text-[11.5px]"
          value={configText}
          onChange={(e) => setConfigText(e.target.value)}
          placeholder={cur?.configured ? t('Profile already saved — paste a new client.oryvexdt only to replace it') : 'oryvexdt://... or { "secret": "...", ... }'}
        />
      </StepBox>

      {/* Step 2: Route & Anti-DPI */}
      <StepBox
        step={2}
        title={t('Route mode & anti-DPI settings')}
        subtitle={t('Choose how OryDrive reaches Google Drive and configure Edge IP, SNI, uTLS fingerprint, and TLS fragmentation.')}
        accent={accent}
      >
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <FieldLabel label={t('Route mode')}>
            <Select value={routeMode} onValueChange={(v) => setRouteMode(v as OryDriveRouteMode)}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="auto">{t('Auto (Smart failover)')}</SelectItem>
                <SelectItem value="google_front_pinned">{t('Google Front (SNI)')}</SelectItem>
                <SelectItem value="google_edge">{t('Google Edge (Clean IP)')}</SelectItem>
                <SelectItem value="google_stealth">{t('Google Stealth (uTLS + Fragment)')}</SelectItem>
                <SelectItem value="direct">{t('Direct (Unfiltered)')}</SelectItem>
              </SelectContent>
            </Select>
          </FieldLabel>

          <FieldLabel label={t('uTLS fingerprint')}>
            <Select value={utlsProfile} onValueChange={(v) => setUtlsProfile(v as OryDriveUtlsProfile)}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="chrome">Chrome</SelectItem>
                <SelectItem value="firefox">Firefox</SelectItem>
                <SelectItem value="safari">Safari</SelectItem>
                <SelectItem value="ios">iOS</SelectItem>
                <SelectItem value="random">{t('Random')}</SelectItem>
              </SelectContent>
            </Select>
          </FieldLabel>

          <FieldLabel label={t('Google Edge IP')} hint={t('Optional')}>
            <div className="flex gap-1.5">
              <Input dir="ltr" value={googleIp} onChange={(e) => setGoogleIp(e.target.value)} placeholder="216.239.38.120" />
              <Button type="button" variant="outline" size="sm" disabled={scanning} onClick={() => void handleScan()}>
                {scanning ? <LoaderCircle className="size-3.5 animate-spin" /> : <Radar className="size-3.5" />}
                {t('Scan')}
              </Button>
            </div>
          </FieldLabel>

          <FieldLabel label={t('Front SNI hostname')} hint={t('Optional')}>
            <Input dir="ltr" value={frontSni} onChange={(e) => setFrontSni(e.target.value)} placeholder="www.google.com" />
          </FieldLabel>
        </div>

        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          <ToggleRow
            label={t('Auto-scan Edge IP on start')}
            hint={t('Automatically pick the lowest-latency Google Edge IP')}
            checked={autoScanEdgeIp}
            onCheckedChange={setAutoScanEdgeIp}
          />
          <ToggleRow
            label={t('SNI auto-rotation')}
            hint={t('Rotate Google front SNIs automatically on retry')}
            checked={sniRotation}
            onCheckedChange={setSniRotation}
          />
        </div>

        <ToggleRow
          label={t('TLS ClientHello fragmentation')}
          hint={t('Splits the first TLS packet to bypass DPI throttling')}
          checked={tlsFragment}
          onCheckedChange={setTlsFragment}
        />

        {tlsFragment && (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <FieldLabel label={t('Fragment size (bytes)')} hint="8 – 512">
              <Input dir="ltr" type="number" min={8} max={512} value={fragmentBytes} onChange={(e) => setFragmentBytes(e.target.value)} />
            </FieldLabel>
            <FieldLabel label={t('Fragment delay (ms)')} hint="0 – 200">
              <Input dir="ltr" type="number" min={0} max={200} value={fragmentDelayMs} onChange={(e) => setFragmentDelayMs(e.target.value)} />
            </FieldLabel>
          </div>
        )}
      </StepBox>

      {/* Step 3: Polling, Mux & Save */}
      <StepBox
        step={3}
        title={t('Polling profile, transport & activation')}
        subtitle={t('Balance speed versus Google Drive API quota, then save and select OryDrive.')}
        accent={accent}
      >
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <FieldLabel label={t('Polling profile')}>
            <Select value={pollProfile} onValueChange={(v) => setPollProfile(v as OryDrivePollProfile)}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="balanced">{t('Balanced')}</SelectItem>
                <SelectItem value="burst">{t('Drive Burst (Fast)')}</SelectItem>
                <SelectItem value="eco">{t('Drive Eco (Low usage)')}</SelectItem>
              </SelectContent>
            </Select>
          </FieldLabel>

          <FieldLabel label={t('Mux transport')}>
            <Select value={transport} onValueChange={(v) => setTransport(v as 'muxv5' | 'muxv4')}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="muxv5">Mux v5 ({t('Default')})</SelectItem>
                <SelectItem value="muxv4">Mux v4 ({t('Legacy')})</SelectItem>
              </SelectContent>
            </Select>
          </FieldLabel>

          <FieldLabel label={t('Timeout (seconds)')}>
            <Input dir="ltr" type="number" min={30} max={600} value={timeoutSeconds} onChange={(e) => setTimeoutSeconds(e.target.value)} />
          </FieldLabel>
        </div>

        <div className="flex flex-wrap items-center gap-2 pt-1">
          <Button type="button" size="sm" onClick={() => void handleSave(false)}>
            <Save className="size-3.5" />
            {t('Save OryDrive')}
          </Button>
          <Button type="button" variant="outline" size="sm" onClick={() => void handleSave(true)}>
            <Play className="size-3.5" />
            {t('Save & Use OryDrive')}
          </Button>
        </div>
      </StepBox>
    </div>
  )
}

export function NimbexSetupPanel({ info, onInfo, run, compact }: CoreSetupProps) {
  const cur = info?.nimbex
  const [secret, setSecret] = useState('')
  const [endpointsText, setEndpointsText] = useState(cur?.endpoints?.join('\n') ?? '')
  const [autoMode, setAutoMode] = useState(cur?.autoMode ?? true)
  const [edgeIp, setEdgeIp] = useState(cur?.edgeIp ?? '')
  const [sni, setSni] = useState(cur?.sni ?? '')
  const [tlsFragment, setTlsFragment] = useState(cur?.tlsFragment ?? false)
  const [fragmentBytes, setFragmentBytes] = useState(String(cur?.fragmentBytes ?? 40))
  const [fragmentDelayMs, setFragmentDelayMs] = useState(String(cur?.fragmentDelayMs ?? 15))
  const [mitmHttps, setMitmHttps] = useState(cur?.mitmHttps ?? true)
  const [installCa, setInstallCa] = useState(cur?.installCa ?? false)
  const [timeoutSec, setTimeoutSec] = useState(String(cur?.timeoutSec ?? 60))
  const [bypassText, setBypassText] = useState((cur?.bypassDirect ?? ['*.ir', '*.local', '*.lan', 'localhost']).join(', '))

  useEffect(() => {
    if (!cur) return
    setEndpointsText(cur.endpoints.join('\n'))
    setAutoMode(cur.autoMode)
    setEdgeIp(cur.edgeIp)
    setSni(cur.sni)
    setTlsFragment(cur.tlsFragment)
    setFragmentBytes(String(cur.fragmentBytes))
    setFragmentDelayMs(String(cur.fragmentDelayMs))
    setMitmHttps(cur.mitmHttps)
    setInstallCa(cur.installCa)
    setTimeoutSec(String(cur.timeoutSec))
    setBypassText(cur.bypassDirect.join(', '))
  }, [cur])

  const handleGenerateSecret = async () => {
    await run(
      async () => {
        const s = await api.generateNimbexSecret()
        setSecret(s)
        onInfo(await api.getOwnWays())
      },
      () => t('256-bit Nimbex secret generated')
    )
  }

  const handleCopyScript = async () => {
    await run(
      () => api.copyNimbexScript(),
      () => t('Nimbex Code.gs copied to clipboard')
    )
  }

  const handleSave = async (connectAfter = false) => {
    const endpoints = endpointsText
      .split(/[\r\n,\s]+/)
      .map((x) => x.trim())
      .filter(Boolean)
    const bypassDirect = bypassText
      .split(/[\r\n,]+/)
      .map((x) => x.trim())
      .filter(Boolean)
    const payload: NimbexSetup = {
      endpoints,
      secret: secret.trim(),
      autoMode,
      edgeIp: edgeIp.trim(),
      sni: sni.trim(),
      tlsFragment,
      fragmentBytes: Number(fragmentBytes) || 40,
      fragmentDelayMs: Number(fragmentDelayMs) || 15,
      mitmHttps,
      installCa,
      timeoutSec: Number(timeoutSec) || 60,
      bypassDirect
    }
    await run(
      async () => {
        const updated = await api.setNimbex(payload)
        onInfo(updated)
        if (connectAfter) await api.useOwnWay('nimbex')
      },
      () => (connectAfter ? t('Nimbex saved and selected') : t('Nimbex settings saved'))
    )
  }

  const accent = 'border-cyan-500/35 bg-cyan-500/15 text-cyan-300'

  return (
    <div className={cn('flex flex-col gap-3', compact && 'pt-1')}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Badge variant={cur?.configured ? 'default' : 'outline'} className={cur?.configured ? 'bg-cyan-500/20 text-cyan-300 border-cyan-500/35' : ''}>
            {cur?.configured ? t('Configured') : t('Needs setting up')}
          </Badge>
          {cur?.configured && (
            <span className="text-[11.5px] text-muted-foreground">
              {t('{count} endpoints configured', { count: toLocalizedDigits(cur.endpoints.length) })}
            </span>
          )}
        </div>
        {cur?.configured && (
          <Button
            variant="ghost"
            size="sm"
            onClick={() =>
              void run(
                async () => onInfo(await api.removeOwnWay('nimbex')),
                () => t('Removed')
              )
            }
          >
            <Trash2 className="size-3.5" />
            {t('Remove')}
          </Button>
        )}
      </div>

      {/* Step 1: Secret & Server Script */}
      <StepBox
        step={1}
        title={t('Generate secret & copy Apps Script')}
        subtitle={t('Create a 256-bit secret, paste Code.gs into script.google.com, and add NIMBEX_SECRET in Project Settings -> Script Properties.')}
        accent={accent}
      >
        <div className="flex flex-wrap items-center gap-2">
          <Button type="button" variant="outline" size="sm" onClick={() => void handleGenerateSecret()}>
            <KeyRound className="size-3.5" />
            {t('Generate secret')}
          </Button>
          <Button type="button" variant="outline" size="sm" onClick={() => void handleCopyScript()}>
            <Copy className="size-3.5" />
            {t('Copy Code.gs')}
          </Button>
          {cur?.hasSecret && !secret && (
            <span className="inline-flex items-center gap-1 text-[11.5px] text-cyan-400" dir="ltr">
              <Check className="size-3.5" />
              {cur.secretPreview}
            </span>
          )}
        </div>
        <FieldLabel label={t('Shared secret (64 hex chars)')}>
          <Input
            dir="ltr"
            className="font-mono text-[11.5px]"
            value={secret}
            onChange={(e) => setSecret(e.target.value)}
            placeholder={cur?.hasSecret ? t('Secret already saved — leave empty to keep it') : '64-character hex secret'}
          />
        </FieldLabel>
      </StepBox>

      {/* Step 2: Deploy & Endpoints */}
      <StepBox
        step={2}
        title={t('Deploy Web App & add endpoints')}
        subtitle={t('Deploy as Web App (Execute as: Me, Who has access: Anyone) and paste one or more /exec URLs below for multi-endpoint failover.')}
        accent={accent}
      >
        <Textarea
          rows={3}
          dir="ltr"
          className="font-mono text-[11.5px]"
          value={endpointsText}
          onChange={(e) => setEndpointsText(e.target.value)}
          placeholder={'https://script.google.com/macros/s/AKfycb.../exec'}
        />
      </StepBox>

      {/* Step 3: Transport, Anti-DPI & Save */}
      <StepBox
        step={3}
        title={t('Transport, anti-DPI & activation')}
        subtitle={t('Configure Edge IP pinning, SNI override, TLS fragmentation, and local HTTPS CA proxy.')}
        accent={accent}
      >
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          <ToggleRow
            label={t('Auto Edge IP / SNI tune')}
            hint={t('Automatically fallback across Google Edge IPs & SNIs')}
            checked={autoMode}
            onCheckedChange={setAutoMode}
          />
          <ToggleRow
            label={t('TLS ClientHello fragmentation')}
            hint={t('Splits initial TLS packets against DPI')}
            checked={tlsFragment}
            onCheckedChange={setTlsFragment}
          />
          <ToggleRow
            label={t('Local HTTPS proxy (MITM CA)')}
            hint={t('Enables full HTTPS over SOCKS5/HTTP proxy')}
            checked={mitmHttps}
            onCheckedChange={setMitmHttps}
          />
          <ToggleRow
            label={t('Auto-install local Root CA')}
            hint={t('Installs Nimbex Root CA into Windows trust store on start')}
            checked={installCa}
            onCheckedChange={setInstallCa}
          />
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <FieldLabel label={t('Google Edge IP')} hint={t('Optional')}>
            <Input dir="ltr" value={edgeIp} onChange={(e) => setEdgeIp(e.target.value)} placeholder="142.250.x.x" />
          </FieldLabel>
          <FieldLabel label={t('Custom SNI')} hint={t('Optional')}>
            <Input dir="ltr" value={sni} onChange={(e) => setSni(e.target.value)} placeholder="www.google.com" />
          </FieldLabel>
          <FieldLabel label={t('Timeout (seconds)')}>
            <Input dir="ltr" type="number" min={10} max={180} value={timeoutSec} onChange={(e) => setTimeoutSec(e.target.value)} />
          </FieldLabel>
        </div>

        {tlsFragment && (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <FieldLabel label={t('Fragment size (bytes)')} hint="8 – 512">
              <Input dir="ltr" type="number" min={8} max={512} value={fragmentBytes} onChange={(e) => setFragmentBytes(e.target.value)} />
            </FieldLabel>
            <FieldLabel label={t('Fragment delay (ms)')} hint="0 – 200">
              <Input dir="ltr" type="number" min={0} max={200} value={fragmentDelayMs} onChange={(e) => setFragmentDelayMs(e.target.value)} />
            </FieldLabel>
          </div>
        )}

        <FieldLabel label={t('Bypass direct domains')} hint={t('Comma-separated')}>
          <Input dir="ltr" value={bypassText} onChange={(e) => setBypassText(e.target.value)} placeholder="*.ir, *.local, *.lan, localhost" />
        </FieldLabel>

        <div className="flex flex-wrap items-center gap-2 pt-1">
          <Button type="button" size="sm" onClick={() => void handleSave(false)}>
            <Save className="size-3.5" />
            {t('Save Nimbex')}
          </Button>
          <Button type="button" variant="outline" size="sm" onClick={() => void handleSave(true)}>
            <Play className="size-3.5" />
            {t('Save & Use Nimbex')}
          </Button>
        </div>
      </StepBox>
    </div>
  )
}
