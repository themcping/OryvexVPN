import { memo, useMemo } from 'react'
import { cn } from '@/lib/utils'

const LATIN_DIGITS = ['0', '1', '2', '3', '4', '5', '6', '7', '8', '9'] as const
const PERSIAN_DIGITS = ['۰', '۱', '۲', '۳', '۴', '۵', '۶', '۷', '۸', '۹'] as const

function digitInfo(ch: string): { value: number; digits: readonly string[] } | null {
  const code = ch.charCodeAt(0)
  if (code >= 48 && code <= 57) return { value: code - 48, digits: LATIN_DIGITS }
  if (code >= 0x06f0 && code <= 0x06f9) return { value: code - 0x06f0, digits: PERSIAN_DIGITS }
  return null
}

function isNumericRunChar(ch: string): boolean {
  return digitInfo(ch) !== null || ch === '.' || ch === ',' || ch === '٫' || ch === ':'
}

type Segment = { kind: 'num'; chars: string[] } | { kind: 'text'; text: string }

function tokenizeValue(raw: string): Segment[] {
  const chars = Array.from(raw)
  const segments: Segment[] = []
  let i = 0
  while (i < chars.length) {
    if (digitInfo(chars[i]) !== null) {
      const run: string[] = []
      while (i < chars.length && isNumericRunChar(chars[i])) {
        // Only include trailing punctuation if followed by another digit
        if (digitInfo(chars[i]) === null && (i + 1 >= chars.length || digitInfo(chars[i + 1]) === null)) {
          break
        }
        run.push(chars[i])
        i++
      }
      segments.push({ kind: 'num', chars: run })
    } else {
      let txt = ''
      while (i < chars.length && digitInfo(chars[i]) === null) {
        txt += chars[i]
        i++
      }
      segments.push({ kind: 'text', text: txt })
    }
  }
  return segments
}

/**
 * Smooth odometer / rolling-reel numeric display for live speed (KB/s, MB/s) and ping (ms).
 * Only numeric digits animate vertically on GPU-composited strips (in LTR), while non-digit
 * unit strings (Persian/Arabic/Russian/Chinese/English) remain unbroken so RTL shaping never splits.
 */
export const RollingNumber = memo(function RollingNumber({
  value,
  className
}: {
  value: string
  className?: string
}) {
  const segments = useMemo(() => tokenizeValue(value), [value])
  return (
    <span className={cn('inline-flex items-baseline tabular-nums leading-none', className)}>
      {segments.map((seg, sIdx) => {
        if (seg.kind === 'text') {
          return (
            <span key={`t-${sIdx}`} aria-hidden="true" className="whitespace-pre">
              {seg.text}
            </span>
          )
        }
        return (
          <span key={`n-${sIdx}`} dir="ltr" aria-hidden="true" className="inline-flex items-baseline">
            {seg.chars.map((ch, idx) => {
              const info = digitInfo(ch)
              if (!info) {
                return (
                  <span key={`p-${idx}`} className="inline-block">
                    {ch}
                  </span>
                )
              }
              return (
                <span
                  key={`d-${idx}`}
                  className="relative inline-block h-[1.22em] overflow-hidden align-bottom"
                >
                  <span
                    className="flex flex-col will-change-transform transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]"
                    style={{ transform: `translate3d(0, -${info.value * 10}%, 0)` }}
                  >
                    {info.digits.map((d) => (
                      <span key={d} className="flex h-[1.22em] items-center justify-center leading-none">
                        {d}
                      </span>
                    ))}
                  </span>
                </span>
              )
            })}
          </span>
        )
      })}
      <span className="sr-only">{value}</span>
    </span>
  )
})
