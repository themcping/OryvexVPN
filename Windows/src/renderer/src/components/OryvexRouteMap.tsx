import { useId } from 'react'
import { Flag, countryName } from '@/components/common'
import { t, toLocalizedDigits } from '@/i18n'
import { cn } from '@/lib/utils'

interface OryvexRouteMapProps {
  connected: boolean
  connecting: boolean
  exitCountry?: string
  exitCity?: string
  delayMs?: number
  isWarp: boolean
  isMultiHop: boolean
  relayCountry?: string
  className?: string
}

const W = 720
const H = 220

function project(lat: number, lon: number): [number, number] {
  const x = Math.max(8, Math.min(W - 8, ((lon + 180) / 360) * W))
  const y = Math.max(8, Math.min(H - 8, ((82 - lat) / 142) * H))
  return [x, y]
}

const CONTINENTS: [number, number][][] = [
  // North America
  [[70, -165], [70, -130], [62, -95], [55, -60], [44, -64], [30, -81], [25, -80], [20, -87], [10, -84], [16, -96], [24, -108], [33, -118], [49, -125], [60, -148]],
  // Greenland
  [[81, -50], [81, -18], [68, -22], [60, -44], [72, -56]],
  // South America
  [[11, -75], [10, -62], [0, -50], [-6, -35], [-22, -41], [-35, -54], [-54, -68], [-45, -75], [-18, -71], [-5, -81]],
  // Europe
  [[70, 28], [68, 16], [59, 5], [54, 8], [48, -4], [37, -9], [36, -5], [43, 5], [41, 15], [38, 24], [42, 29], [46, 38], [58, 42], [68, 42]],
  // UK & Ireland
  [[58, -5], [57, -2], [51, 1], [50, -5], [54, -8]],
  // Africa
  [[36, -6], [37, 10], [31, 32], [12, 44], [11, 51], [-5, 40], [-26, 33], [-34, 20], [-18, 12], [4, 9], [5, -8], [15, -17], [28, -13]],
  // Asia
  [[68, 42], [72, 80], [71, 135], [66, 170], [54, 160], [42, 132], [32, 122], [21, 108], [10, 106], [1, 104], [15, 97], [22, 88], [8, 77], [24, 67], [26, 56], [15, 44], [30, 35], [37, 27], [42, 40], [55, 42]],
  // Japan
  [[44, 144], [36, 141], [32, 131], [38, 139]],
  // Australia
  [[-12, 131], [-11, 142], [-26, 153], [-38, 147], [-35, 116], [-22, 114]]
]

const COORDS: Record<string, [number, number]> = {
  IR: [35.7, 51.4], DE: [50.1, 8.7], NL: [52.4, 4.9], US: [39.0, -98.0], GB: [51.5, -0.1],
  FR: [48.9, 2.4], FI: [60.2, 24.9], SE: [59.3, 18.1], CH: [47.4, 8.5], AT: [48.2, 16.4],
  PL: [52.2, 21.0], IT: [41.9, 12.5], ES: [40.4, -3.7], CA: [45.4, -75.7], TR: [41.0, 29.0],
  AE: [25.2, 55.3], SG: [1.3, 103.8], JP: [35.7, 139.7], KR: [37.6, 127.0], AU: [-33.9, 151.2],
  BR: [-23.5, -46.6], IN: [28.6, 77.2], RU: [55.8, 37.6], UA: [50.4, 30.5], RO: [44.4, 26.1],
  BG: [42.7, 23.3], CZ: [50.1, 14.4], HU: [47.5, 19.0], NO: [59.9, 10.8], DK: [55.7, 12.6],
  BE: [50.8, 4.4], IE: [53.3, -6.3], PT: [38.7, -9.1], GR: [38.0, 23.7], HK: [22.3, 114.2],
  TW: [25.0, 121.5], MX: [19.4, -99.1], ZA: [-26.2, 28.0], LV: [56.9, 24.1], LT: [54.7, 25.3],
  EE: [59.4, 24.7], IS: [64.1, -21.9], LU: [49.6, 6.1], MD: [47.0, 28.9], RS: [44.8, 20.5],
  HR: [45.8, 16.0], SK: [48.1, 17.1], SI: [46.1, 14.5], AL: [41.3, 19.8], AM: [40.2, 44.5],
  AZ: [40.4, 49.9], GE: [41.7, 44.8], KZ: [51.2, 71.4], IL: [32.1, 34.8], QA: [25.3, 51.5],
  SA: [24.7, 46.7], TH: [13.8, 100.5], VN: [21.0, 105.8], ID: [-6.2, 106.8], MY: [3.1, 101.7],
  PH: [14.6, 121.0], NZ: [-36.8, 174.8], AR: [-34.6, -58.4], CL: [-33.4, -70.7], CO: [4.7, -74.1],
  PE: [-12.0, -77.0], CY: [35.2, 33.4], MT: [35.9, 14.5], BY: [53.9, 27.6]
}

function coordOf(code: string): [number, number] {
  return COORDS[code.toUpperCase()] ?? [50.1, 8.7]
}

function curvedPath(from: [number, number], to: [number, number]): string {
  const midX = (from[0] + to[0]) * 0.5
  const dist = Math.hypot(to[0] - from[0], to[1] - from[1])
  const lift = Math.max(22, Math.min(H * 0.42, dist * 0.28))
  const ctrlY = Math.max(10, Math.min(from[1], to[1]) - lift)
  return `M ${from[0].toFixed(1)} ${from[1].toFixed(1)} Q ${midX.toFixed(1)} ${ctrlY.toFixed(1)} ${to[0].toFixed(1)} ${to[1].toFixed(1)}`
}

/**
 * OryvexVPN Live Route Map (Desktop) — 100% visual & functional mirror of Android OryvexRouteMap.kt.
 */
export function OryvexRouteMap({ connected, connecting, exitCountry, exitCity, delayMs, isWarp, isMultiHop, relayCountry, className }: OryvexRouteMapProps) {
  const uid = useId().replace(/:/g, '')
  const origin = project(...coordOf('IR'))
  const exitCode = exitCountry?.trim().toUpperCase().match(/^[A-Z]{2}$/)?.[0]
  const target = exitCode ? project(...coordOf(exitCode)) : connecting ? project(...coordOf('DE')) : undefined
  const relay = isMultiHop && relayCountry ? project(...coordOf(relayCountry)) : undefined

  const accentStroke = connected ? '#10B981' : connecting ? 'var(--primary)' : '#64748B'
  const accentHi = connected ? '#34D399' : connecting ? 'var(--brand)' : '#94A3B8'
  const statusLabel = connected ? t('Live route') : connecting ? t('Routing…') : t('Standby')
  const modeLabel = isWarp ? t('WARP tunnel') : isMultiHop ? t('Multi-hop') : t('Direct tunnel')

  const mainArc = target ? curvedPath(origin, target) : undefined
  const leg1Arc = relay && connected ? curvedPath(origin, relay) : undefined
  const leg2Arc = relay && target && connected ? curvedPath(relay, target) : undefined

  return (
    <div className={cn('relative overflow-hidden rounded-2xl border border-[#1E293B] bg-[#090D16]', className)}>
      <svg viewBox={`0 0 ${W} ${H}`} className="block h-[176px] w-full select-none" preserveAspectRatio="xMidYMid slice">
        <defs>
          <linearGradient id={`arc-${uid}`} x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="var(--primary)" />
            <stop offset="100%" stopColor={accentStroke} />
          </linearGradient>
        </defs>

        {/* Tactical coordinate grid */}
        {[1, 2, 3, 4].map((i) => (
          <line key={`h-${i}`} x1={0} y1={(H * i) / 5} x2={W} y2={(H * i) / 5} stroke="#1E293B" strokeOpacity={0.45} strokeWidth={1} strokeDasharray="4 6" />
        ))}
        {[1, 2, 3, 4, 5, 6, 7].map((i) => (
          <line key={`v-${i}`} x1={(W * i) / 8} y1={0} x2={(W * i) / 8} y2={H} stroke="#1E293B" strokeOpacity={0.45} strokeWidth={1} strokeDasharray="4 6" />
        ))}

        {/* Crisp vector continents */}
        {CONTINENTS.map((poly, idx) => (
          <polygon
            key={idx}
            points={poly.map(([lat, lon]) => project(lat, lon).join(',')).join(' ')}
            fill="#162033"
            stroke="#263650"
            strokeWidth={1}
            strokeLinejoin="round"
          />
        ))}

        {/* Curved Bezier route arc(s) + 60fps traveling light-pulse packet */}
        {leg1Arc && leg2Arc && relay && target ? (
          <>
            <path d={leg1Arc} fill="none" stroke="var(--primary)" strokeOpacity={0.22} strokeWidth={6} strokeLinecap="round" />
            <path id={`leg1-${uid}`} d={leg1Arc} fill="none" stroke="var(--primary)" strokeWidth={2.2} strokeLinecap="round" />
            <path d={leg2Arc} fill="none" stroke="#10B981" strokeOpacity={0.24} strokeWidth={6} strokeLinecap="round" />
            <path id={`leg2-${uid}`} d={leg2Arc} fill="none" stroke="#10B981" strokeWidth={2.2} strokeLinecap="round" />
            <circle r={3} fill="#ffffff">
              <animateMotion dur="1.7s" repeatCount="indefinite" path={leg1Arc} />
            </circle>
            <circle r={3} fill="#ffffff">
              <animateMotion dur="1.7s" begin="0.85s" repeatCount="indefinite" path={leg2Arc} />
            </circle>
            <circle cx={relay[0]} cy={relay[1]} r={4.5} fill="var(--primary)" />
            <circle cx={relay[0]} cy={relay[1]} r={2} fill="#ffffff" />
          </>
        ) : mainArc && target ? (
          <>
            <path d={mainArc} fill="none" stroke={accentStroke} strokeOpacity={0.22} strokeWidth={6} strokeLinecap="round" />
            <path
              d={mainArc}
              fill="none"
              stroke={`url(#arc-${uid})`}
              strokeWidth={2.3}
              strokeLinecap="round"
              strokeDasharray={connecting && !connected ? '8 7' : undefined}
            />
            <circle r={6} fill={accentHi} fillOpacity={0.3}>
              <animateMotion dur="1.8s" repeatCount="indefinite" path={mainArc} />
            </circle>
            <circle r={2.8} fill="#ffffff">
              <animateMotion dur="1.8s" repeatCount="indefinite" path={mainArc} />
            </circle>
          </>
        ) : null}

        {/* Dual expanding sonar rings at active exit pin */}
        {target && (
          <g>
            <circle cx={target[0]} cy={target[1]} r={5} fill="none" stroke={accentStroke} strokeWidth={1.6}>
              <animate attributeName="r" from="5" to="24" dur="2.2s" repeatCount="indefinite" />
              <animate attributeName="stroke-opacity" from="0.7" to="0" dur="2.2s" repeatCount="indefinite" />
            </circle>
            <circle cx={target[0]} cy={target[1]} r={5} fill="none" stroke={accentHi} strokeWidth={1.2}>
              <animate attributeName="r" from="5" to="24" dur="2.2s" begin="1.1s" repeatCount="indefinite" />
              <animate attributeName="stroke-opacity" from="0.5" to="0" dur="2.2s" begin="1.1s" repeatCount="indefinite" />
            </circle>
            <circle cx={target[0]} cy={target[1]} r={5.5} fill={accentStroke} />
            <circle cx={target[0]} cy={target[1]} r={2.3} fill="#ffffff" />
          </g>
        )}

        {/* Origin pin */}
        <circle cx={origin[0]} cy={origin[1]} r={7.5} fill="var(--primary)" fillOpacity={0.28} />
        <circle cx={origin[0]} cy={origin[1]} r={3.8} fill="var(--brand)" />
        <circle cx={origin[0]} cy={origin[1]} r={1.6} fill="#ffffff" />
      </svg>

      {/* Top HUD pills */}
      <div className="pointer-events-none absolute inset-x-3 top-2.5 flex items-center justify-between gap-2">
        <span
          className={cn(
            'inline-flex items-center gap-1.5 rounded-full border bg-[#0B0F17]/85 px-2.5 py-1 text-[11px] font-semibold backdrop-blur-xs',
            connected ? 'border-[#10B981]/40 text-[#34D399]' : connecting ? 'border-primary/40 text-brand' : 'border-[#243247] text-muted-foreground'
          )}
        >
          <span className={cn('size-1.5 rounded-full', connected ? 'bg-[#34D399]' : connecting ? 'animate-pulse bg-brand' : 'bg-muted-foreground')} />
          {statusLabel}
        </span>
        {(connected || connecting) && (
          <span className="inline-flex items-center rounded-full border border-[#243247] bg-[#0B0F17]/85 px-2.5 py-1 text-[11px] text-slate-300 backdrop-blur-xs">
            {modeLabel}
          </span>
        )}
      </div>

      {/* Bottom exit telemetry HUD */}
      {connected && exitCode && (
        <div className="pointer-events-none absolute start-3 bottom-2.5 inline-flex items-center gap-2 rounded-xl border border-[#10B981]/35 bg-[#0B0F17]/90 px-2.5 py-1.5 text-xs backdrop-blur-xs">
          <Flag code={exitCode} className="h-3.5 w-5 rounded-[2px]" />
          <span className="font-semibold text-slate-100">
            {countryName(exitCode)}
            {exitCity ? ` · ${exitCity}` : ''}
          </span>
          {delayMs !== undefined && delayMs > 0 && (
            <span dir="ltr" className={cn('font-mono text-[11px] font-medium', delayMs >= 800 ? 'text-destructive' : delayMs >= 300 ? 'text-amber-400' : 'text-[#34D399]')}>
              {toLocalizedDigits(`${delayMs} ms`)}
            </span>
          )}
        </div>
      )}
    </div>
  )
}
