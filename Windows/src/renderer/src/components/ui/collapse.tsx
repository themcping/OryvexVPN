import { useEffect, useState, type ReactNode } from 'react'
import { cn } from '@/lib/utils'

/**
 * Smooth IN & OUT accordion/drawer collapse wrapper using CSS grid-template-rows (0fr <-> 1fr)
 * + opacity + subtle vertical slide. Keeps children mounted during the closing transition
 * so exit animations never snap or clip abruptly, and animates IN even when mounted initially open.
 */
export function AnimatedCollapse({ open, className, children }: { open: boolean; className?: string; children: ReactNode }) {
  const [mounted, setMounted] = useState(open)
  const [expanded, setExpanded] = useState(false)

  useEffect(() => {
    if (open) {
      setMounted(true)
      let raf2 = 0
      const raf1 = requestAnimationFrame(() => {
        raf2 = requestAnimationFrame(() => setExpanded(true))
      })
      return () => {
        cancelAnimationFrame(raf1)
        if (raf2) cancelAnimationFrame(raf2)
      }
    }
    setExpanded(false)
    const timer = setTimeout(() => setMounted(false), 260)
    return () => clearTimeout(timer)
  }, [open])

  if (!mounted) return null
  return (
    <div className={cn('oryvex-collapse', className)} data-open={expanded ? 'true' : 'false'}>
      <div className="oryvex-collapse-inner">{children}</div>
    </div>
  )
}
