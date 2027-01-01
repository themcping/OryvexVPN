import { memo, useId } from 'react'
import { Flag, countryName } from '@/components/common'
import { RollingNumber } from '@/components/RollingNumber'
import { t, toLocalizedDigits } from '@/i18n'
import { msText } from '@/format'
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

const W = 800
const H = 320
const PAD_X = 22
const TOP_SAFE = 40
const BOTTOM_SAFE = 24

function project(lat: number, lon: number): [number, number] {
  const x = PAD_X + ((lon + 175) / 355) * (W - PAD_X * 2)
  const y = TOP_SAFE + ((80 - lat) / 138) * (H - TOP_SAFE - BOTTOM_SAFE)
  return [
    Math.max(PAD_X, Math.min(W - PAD_X, x)),
    Math.max(TOP_SAFE, Math.min(H - BOTTOM_SAFE, y))
  ]
}

// Higher-detail, smoothly joined world landmass silhouettes
const CONTINENTS: [number, number][][] = [
  // North & Central America
  [
    [71, -162], [70, -142], [68, -124], [64, -96], [60, -78], [54, -58], [46, -60], [42, -70],
    [35, -75], [25, -80], [30, -85], [28, -96], [21, -97], [21, -87], [15, -84], [9, -80],
    [8, -83], [14, -92], [19, -104], [24, -108], [32, -117], [40, -124], [49, -125], [58, -136],
    [61, -150], [56, -162], [65, -166]
  ],
  // Greenland
  [[82, -48], [82, -20], [74, -18], [66, -34], [60, -44], [66, -53], [75, -58]],
  // South America
  [
    [11, -75], [10, -62], [5, -52], [0, -49], [-6, -35], [-15, -39], [-23, -43], [-34, -53],
    [-42, -64], [-54, -68], [-53, -74], [-40, -74], [-22, -71], [-14, -76], [-4, -81], [4, -78]
  ],
  // Western, Central & Southern Europe
  [
    [54, 8], [54, 14], [55, 21], [59, 24], [60, 30], [55, 38], [47, 39], [44, 29], [41, 29],
    [38, 24], [40, 19], [45, 14], [40, 18], [38, 15], [44, 9], [43, 3], [36, -5], [37, -9],
    [43, -9], [44, -2], [48, -5], [51, 2], [53, 5]
  ],
  // Scandinavia
  [[70, 28], [69, 18], [63, 7], [59, 5], [56, 10], [56, 16], [60, 19], [65, 22], [65, 26], [61, 29], [68, 30]],
  // UK & Ireland
  [[58, -5], [57, -2], [53, 1], [50, -5], [52, -5], [54, -3], [55, -6]],
  [[55, -8], [53, -6], [51, -10], [54, -10]],
  // Africa
  [
    [36, -6], [37, 10], [33, 12], [31, 20], [31, 32], [22, 37], [12, 44], [11, 51], [2, 45],
    [-6, 39], [-16, 40], [-26, 33], [-34, 20], [-28, 15], [-17, 12], [-5, 12], [4, 9], [5, -4],
    [7, -12], [15, -17], [24, -16], [31, -10]
  ],
  // Madagascar
  [[-12, 49], [-17, 50], [-25, 47], [-25, 44], [-16, 45]],
  // Asia & Middle East
  [
    [68, 32], [70, 60], [73, 85], [73, 120], [70, 155], [66, 174], [60, 165], [52, 141],
    [42, 131], [35, 129], [38, 124], [32, 121], [22, 114], [20, 106], [10, 106], [12, 101],
    [2, 103], [8, 98], [16, 97], [22, 91], [21, 87], [8, 77], [15, 74], [23, 68], [25, 62],
    [26, 56], [29, 49], [24, 52], [22, 59], [13, 45], [20, 40], [30, 34], [36, 36], [37, 27],
    [41, 29], [42, 41], [47, 40], [56, 38]
  ],
  // Japan
  [[45, 143], [41, 141], [36, 140], [33, 130], [36, 136], [42, 140]],
  // Indonesia (Sumatra, Java, Borneo)
  [[5, 95], [-6, 106], [-8, 115], [-6, 105], [1, 101]],
  [[6, 116], [1, 118], [-3, 115], [-2, 110], [2, 110]],
  // Australia
  [[-12, 131], [-11, 142], [-20, 149], [-28, 153], [-37, 149], [-38, 141], [-34, 135], [-34, 115], [-22, 114], [-16, 123]],
  // New Zealand
  [[-35, 173], [-38, 178], [-46, 168], [-43, 170]]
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

/**
 * Computes a smooth quadratic Bezier arc whose actual apex is strictly clamped
 * inside the visible map safe zone (never clips at the top even for IR -> US/CA).
 */
function curvedPath(from: [number, number], to: [number, number]): string {
  const midX = (from[0] + to[0]) * 0.5
  const dist = Math.hypot(to[0] - from[0], to[1] - from[1])
  const desiredLift = Math.max(24, Math.min(86, dist * 0.22))
  // Apex of quadratic Bezier at t=0.5 is 0.25*y0 + 0.5*ctrlY + 0.25*y1 >= TOP_SAFE - 4
  const minPeakY = TOP_SAFE - 2
  const minCtrlY = 2 * minPeakY - 0.5 * (from[1] + to[1])
  const ctrlY = Math.max(minCtrlY, Math.min(from[1], to[1]) - desiredLift)
  return `M ${from[0].toFixed(1)} ${from[1].toFixed(1)} Q ${midX.toFixed(1)} ${ctrlY.toFixed(1)} ${to[0].toFixed(1)} ${to[1].toFixed(1)}`
}

/** Positions a compact SVG country pill next to a pin without clipping edges. */
function pinBadgePos(pt: [number, number], width: number, preferBelow: boolean): { x: number; y: number } {
  const x = Math.max(12, Math.min(W - width - 12, pt[0] - width / 2))
  const y = preferBelow
    ? Math.min(H - 26, pt[1] + 13)
    : Math.max(TOP_SAFE + 2, pt[1] - 32)
  return { x, y }
}

/**
 * OryvexVPN Live Route Map (Desktop) — fully responsive aspect-fit world map
 * with smooth unclipped Bezier arcs, live country pin tags, and multi-hop support.
 */
export const OryvexRouteMap = memo(function OryvexRouteMap({ connected, connecting, exitCountry, exitCity, delayMs, isWarp, isMultiHop, relayCountry, className }: OryvexRouteMapProps) {
  const uid = useId().replace(/:/g, '')
  const origin = project(...coordOf('IR'))
  const exitCode = exitCountry?.trim().toUpperCase().match(/^[A-Z]{2}$/)?.[0]
  const target = exitCode ? project(...coordOf(exitCode)) : connecting ? project(...coordOf('DE')) : undefined
  const relayCode = isMultiHop && relayCountry?.trim().length === 2 ? relayCountry.trim().toUpperCase() : undefined
  const relay = relayCode ? project(...coordOf(relayCode)) : undefined

  const accentStroke = connected ? '#10B981' : connecting ? 'var(--primary)' : '#64748B'
  const accentHi = connected ? '#34D399' : connecting ? 'var(--brand)' : '#94A3B8'
  const statusLabel = connected ? t('Live route') : connecting ? t('Routing…') : t('Standby')
  const modeLabel = isWarp ? t('WARP tunnel') : isMultiHop ? t('Multi-hop') : t('Direct tunnel')

  const mainArc = target ? curvedPath(origin, target) : undefined
  const leg1Arc = relay && connected ? curvedPath(origin, relay) : undefined
  const leg2Arc = relay && target && connected ? curvedPath(relay, target) : undefined

  const originTag = countryName('IR') || 'IR'
  const originTagW = Math.max(46, Math.min(88, originTag.length * 7.2 + 20))
  const originTagPos = pinBadgePos(origin, originTagW, true)

  const exitTag = exitCode ? (countryName(exitCode) || exitCode) : undefined
  const exitTagW = exitTag ? Math.max(58, Math.min(148, exitTag.length * 6.8 + 22)) : 0
  const exitTagPos = target && exitTag ? pinBadgePos(target, exitTagW, target[1] < H * 0.42) : undefined

  return (
    <div
      className={cn(
        'relative w-full overflow-hidden rounded-2xl border border-[#1F1F26] bg-[#050507]',
        'aspect-[2.5/1] min-h-[176px] max-h-[250px]',
        className
      )}
    >
      <svg viewBox={`0 0 ${W} ${H}`} className="block h-full w-full select-none" preserveAspectRatio="xMidYMid meet">
        <defs>
          <linearGradient id={`land-${uid}`} x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#1A263C" />
            <stop offset="100%" stopColor="#131D30" />
          </linearGradient>
          <linearGradient id={`arc-${uid}`} x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="var(--brand)" />
            <stop offset="50%" stopColor={accentHi} />
            <stop offset="100%" stopColor={accentStroke} />
          </linearGradient>
        </defs>

        {/* Subtle lat/lon coordinate grid */}
        {[1, 2, 3, 4].map((i) => (
          <line
            key={`h-${i}`}
            x1={0}
            y1={(H * i) / 5}
            x2={W}
            y2={(H * i) / 5}
            stroke="#1F1F26"
            strokeOpacity={0.42}
            strokeWidth={0.9}
            strokeDasharray="3 7"
          />
        ))}
        {[1, 2, 3, 4, 5, 6, 7].map((i) => (
          <line
            key={`v-${i}`}
            x1={(W * i) / 8}
            y1={0}
            x2={(W * i) / 8}
            y2={H}
            stroke="#1F1F26"
            strokeOpacity={0.42}
            strokeWidth={0.9}
            strokeDasharray="3 7"
          />
        ))}

        {/* Smooth higher-detail vector continents */}
        {CONTINENTS.map((poly, idx) => (
          <polygon
            key={idx}
            points={poly.map(([lat, lon]) => project(lat, lon).map((n) => n.toFixed(1)).join(',')).join(' ')}
            fill={`url(#land-${uid})`}
            stroke="#283A57"
            strokeWidth={1.1}
            strokeLinejoin="round"
          />
        ))}

        {/* Smooth curved Bezier route arc(s) + 60fps flowing dashes & comet pulse */}
        {leg1Arc && leg2Arc && relay && target ? (
          <>
            <path d={leg1Arc} fill="none" stroke="var(--primary)" strokeOpacity={0.22} strokeWidth={7} strokeLinecap="round" />
            <path d={leg1Arc} fill="none" stroke="var(--brand)" strokeWidth={2.4} strokeLinecap="round" />
            <path d={leg1Arc} fill="none" stroke="#ffffff" strokeOpacity={0.48} strokeWidth={1.8} strokeLinecap="round" strokeDasharray="6 12" className="oryvex-route-flow" />
            <circle r={6} fill="var(--brand)" fillOpacity={0.35}>
              <animateMotion dur="1.8s" repeatCount="indefinite" path={leg1Arc} />
            </circle>
            <circle r={2.8} fill="#ffffff">
              <animateMotion dur="1.8s" repeatCount="indefinite" path={leg1Arc} />
            </circle>

            <path d={leg2Arc} fill="none" stroke="#10B981" strokeOpacity={0.24} strokeWidth={7} strokeLinecap="round" />
            <path d={leg2Arc} fill="none" stroke="#34D399" strokeWidth={2.4} strokeLinecap="round" />
            <path d={leg2Arc} fill="none" stroke="#ffffff" strokeOpacity={0.5} strokeWidth={1.8} strokeLinecap="round" strokeDasharray="6 12" className="oryvex-route-flow" />
            <circle r={6} fill="#34D399" fillOpacity={0.38}>
              <animateMotion dur="1.8s" begin="0.9s" repeatCount="indefinite" path={leg2Arc} />
            </circle>
            <circle r={2.8} fill="#ffffff">
              <animateMotion dur="1.8s" begin="0.9s" repeatCount="indefinite" path={leg2Arc} />
            </circle>

            <circle cx={relay[0]} cy={relay[1]} r={5} fill="var(--primary)" />
            <circle cx={relay[0]} cy={relay[1]} r={2.2} fill="#ffffff" />
            {relayCode && (
              <g>
                <rect x={relay[0] - 18} y={relay[1] - 25} width={36} height={17} rx={6} fill="#050507" fillOpacity={0.92} stroke="var(--primary)" strokeWidth={1} />
                <text x={relay[0]} y={relay[1] - 13.5} textAnchor="middle" fill="#E2E8F0" fontSize={9.5} fontWeight={700}>
                  {relayCode}
                </text>
              </g>
            )}
          </>
        ) : mainArc && target ? (
          <>
            <path d={mainArc} fill="none" stroke={accentStroke} strokeOpacity={0.22} strokeWidth={8} strokeLinecap="round" />
            <path
              d={mainArc}
              fill="none"
              stroke={`url(#arc-${uid})`}
              strokeWidth={2.6}
              strokeLinecap="round"
              strokeDasharray={connecting && !connected ? '8 7' : undefined}
              className={connecting && !connected ? 'oryvex-route-flow' : undefined}
            />
            <path
              d={mainArc}
              fill="none"
              stroke="#ffffff"
              strokeOpacity={connected ? 0.45 : 0.32}
              strokeWidth={1.6}
              strokeLinecap="round"
              strokeDasharray="6 12"
              className="oryvex-route-flow"
            />
            <circle r={6.5} fill={accentHi} fillOpacity={0.36}>
              <animateMotion dur={connected ? '1.9s' : '1.4s'} repeatCount="indefinite" path={mainArc} />
            </circle>
            <circle r={2.9} fill="#ffffff">
              <animateMotion dur={connected ? '1.9s' : '1.4s'} repeatCount="indefinite" path={mainArc} />
            </circle>
          </>
        ) : null}

        {/* Active exit pin + dual smooth animated sonar rings */}
        {target && (
          <g>
            <circle cx={target[0]} cy={target[1]} r={6} fill="none" stroke={accentStroke} strokeWidth={1.6}>
              <animate attributeName="r" values="6;24" dur="2.2s" repeatCount="indefinite" />
              <animate attributeName="stroke-opacity" values="0.72;0" dur="2.2s" repeatCount="indefinite" />
            </circle>
            <circle cx={target[0]} cy={target[1]} r={6} fill="none" stroke={accentHi} strokeWidth={1.2}>
              <animate attributeName="r" values="6;24" dur="2.2s" begin="1.1s" repeatCount="indefinite" />
              <animate attributeName="stroke-opacity" values="0.52;0" dur="2.2s" begin="1.1s" repeatCount="indefinite" />
            </circle>
            <circle cx={target[0]} cy={target[1]} r={5.8} fill={accentStroke} />
            <circle cx={target[0]} cy={target[1]} r={2.4} fill="#ffffff" />
          </g>
        )}

        {/* Origin pin */}
        <circle cx={origin[0]} cy={origin[1]} r={8.5} fill="var(--primary)" fillOpacity={0.26} />
        <circle cx={origin[0]} cy={origin[1]} r={4.2} fill="var(--brand)" />
        <circle cx={origin[0]} cy={origin[1]} r={1.8} fill="#ffffff" />

        {/* On-map Origin Country Pill */}
        <g>
          <rect
            x={originTagPos.x}
            y={originTagPos.y}
            width={originTagW}
            height={19}
            rx={6.5}
            fill="#050507"
            fillOpacity={0.9}
            stroke="#2B3D5B"
            strokeWidth={1}
          />
          <text
            x={originTagPos.x + originTagW / 2}
            y={originTagPos.y + 12.8}
            textAnchor="middle"
            fill="#CBD5E1"
            fontSize={10}
            fontWeight={600}
          >
            {originTag}
          </text>
        </g>

        {/* On-map Active Exit Country Pill */}
        {target && exitTag && exitTagPos && (
          <g>
            <rect
              x={exitTagPos.x}
              y={exitTagPos.y}
              width={exitTagW}
              height={20}
              rx={7}
              fill="#09141C"
              fillOpacity={0.92}
              stroke={accentStroke}
              strokeOpacity={0.65}
              strokeWidth={1.1}
            />
            <text
              x={exitTagPos.x + exitTagW / 2}
              y={exitTagPos.y + 13.5}
              textAnchor="middle"
              fill="#F8FAFC"
              fontSize={10}
              fontWeight={700}
            >
              {exitTag}
            </text>
          </g>
        )}
      </svg>

      {/* Top HUD pills */}
      <div className="pointer-events-none absolute inset-x-3 top-2.5 flex items-center justify-between gap-2">
        <span
          className={cn(
            'inline-flex items-center gap-1.5 rounded-full border bg-[#000000]/88 px-2.5 py-1 text-[11px] font-semibold',
            connected ? 'border-[#10B981]/45 text-[#34D399]' : connecting ? 'border-primary/45 text-brand' : 'border-[#243247] text-muted-foreground'
          )}
        >
          <span className={cn('size-1.5 rounded-full', connected ? 'bg-[#34D399]' : connecting ? 'animate-pulse bg-brand' : 'bg-muted-foreground')} />
          {statusLabel}
        </span>
        {(connected || connecting) && (
          <span className="inline-flex items-center rounded-full border border-[#243247] bg-[#000000]/88 px-2.5 py-1 text-[11px] text-slate-300">
            {modeLabel}
          </span>
        )}
      </div>

      {/* Bottom exit location telemetry HUD */}
      {(connected || connecting) && exitCode && (
        <div
          className={cn(
            'pointer-events-none absolute start-3 bottom-2.5 inline-flex items-center gap-2 rounded-xl border bg-[#000000]/92 px-2.5 py-1.5 text-xs',
            connected ? 'border-[#10B981]/45' : 'border-primary/45'
          )}
        >
          <Flag code={exitCode} className="h-3.5 w-5 rounded-[2px]" />
          <span className="font-semibold text-slate-100">
            {countryName(exitCode)}
            {exitCity ? ` · ${exitCity}` : ''}
          </span>
          {connected && delayMs !== undefined && delayMs > 0 && (
            <RollingNumber
              value={msText(delayMs)}
              className={cn('font-mono text-[11px] font-semibold', delayMs >= 800 ? 'text-destructive' : delayMs >= 300 ? 'text-amber-400' : 'text-[#34D399]')}
            />
          )}
        </div>
      )}
    </div>
  )
})
