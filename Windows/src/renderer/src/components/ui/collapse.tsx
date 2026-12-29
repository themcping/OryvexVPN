import { useEffect, useState, type ReactNode } from 'react'
import { cn } from '@/lib/utils'

/**
 * Smooth IN & OUT height + opacity collapse container (CSS Grid 0fr <-> 1fr).
 * Keeps children mounted during the exit transition so OUT animation plays smoothly,
 * then unmounts cleanly to keep large server lists fast.
 */
export function AnimatedCollapse({ open, className, children }: { open: boolean; className?: string; children: ReactNode }) {
  const [rendered, setRendered] = useState(open)
  const [expanded, setExpanded] = useState(open)

  useEffect(() => {
    if (open) {
      setRendered(true)
      const raf = requestAnimationFrame(() => setExpanded(true))
      return () => cancelAnimationFrame(raf)
    } else {
      setExpanded(false)
      const timer = setTimeout(() => setRendered(false), 240)
      return () => clearTimeout(timer)
    }
  }, [open])

  if (!rendered) return null

  return (
    <div className={cn('oryvex-collapse', className)} data-open={expanded ? 'true' : 'false'}>
      <div className="oryvex-collapse-inner">{children}</div>
    </div>
  )
}
