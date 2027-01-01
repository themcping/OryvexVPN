import { memo } from 'react'
import { cn } from '@/lib/utils'

const LATIN_DIGITS = ['0', '1', '2', '3', '4', '5', '6', '7', '8', '9'] as const
const PERSIAN_DIGITS = ['۰', '۱', '۲', '۳', '۴', '۵', '۶', '۷', '۸', '۹'] as const

function digitInfo(ch: string): { value: number; digits: readonly string[] } | null {
  const code = ch.charCodeAt(0)
  if (code >= 48 && code <= 57) return { value: code - 48, digits: LATIN_DIGITS }
  if (code >= 0x06f0 && code <= 0x06f9) return { value: code - 0x06f0, digits: PERSIAN_DIGITS }
  return null
}

/**
 * Smooth odometer / rolling-reel numeric display for live speed (KB/s, MB/s) and ping (ms).
 * Each numeric digit animates vertically on a GPU-composited strip while units stay rock-steady.
 */
export const RollingNumber = memo(function RollingNumber({
  value,
  className
}: {
  value: string
  className?: string
}) {
  const chars = Array.from(value)
  return (
    <span dir="ltr" className={cn('inline-flex items-baseline tabular-nums leading-none', className)}>
      {chars.map((ch, idx) => {
        const info = digitInfo(ch)
        if (!info) {
          return (
            <span key={`s-${idx}-${ch}`} className="inline-block whitespace-pre">
              {ch}
            </span>
          )
        }
        return (
          <span
            key={`d-${idx}`}
            aria-hidden="true"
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
      <span className="sr-only">{value}</span>
    </span>
  )
})
