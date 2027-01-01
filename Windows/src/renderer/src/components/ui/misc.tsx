// Small shadcn/ui primitives: Separator, ScrollArea, Collapsible, Alert, Toaster.
import * as React from 'react'
import * as SeparatorPrimitive from '@radix-ui/react-separator'
import * as ScrollAreaPrimitive from '@radix-ui/react-scroll-area'
import * as CollapsiblePrimitive from '@radix-ui/react-collapsible'
import { cva, type VariantProps } from 'class-variance-authority'
import { Toaster as Sonner } from 'sonner'
import { cn } from '@/lib/utils'
import { isRtl } from '@/i18n'
import { SweetAlertBadge } from '@/components/SweetAlert'

function Separator({ className, orientation = 'horizontal', decorative = true, ...props }: React.ComponentProps<typeof SeparatorPrimitive.Root>) {
  return (
    <SeparatorPrimitive.Root
      data-slot="separator"
      decorative={decorative}
      orientation={orientation}
      className={cn('bg-border shrink-0 data-[orientation=horizontal]:h-px data-[orientation=horizontal]:w-full data-[orientation=vertical]:h-full data-[orientation=vertical]:w-px', className)}
      {...props}
    />
  )
}

function ScrollArea({ className, children, viewportRef, ...props }: React.ComponentProps<typeof ScrollAreaPrimitive.Root> & { viewportRef?: React.Ref<HTMLDivElement> }) {
  return (
    <ScrollAreaPrimitive.Root dir={isRtl() ? 'rtl' : 'ltr'} data-slot="scroll-area" className={cn('relative overflow-hidden', className)} {...props}>
      <ScrollAreaPrimitive.Viewport ref={viewportRef} data-slot="scroll-area-viewport" className="size-full rounded-[inherit] outline-none">
        {children}
      </ScrollAreaPrimitive.Viewport>
      <ScrollAreaPrimitive.ScrollAreaScrollbar orientation="vertical" className="flex h-full w-2.5 touch-none border-s border-s-transparent p-px transition-colors select-none">
        <ScrollAreaPrimitive.ScrollAreaThumb className="bg-foreground/15 relative flex-1 rounded-full" />
      </ScrollAreaPrimitive.ScrollAreaScrollbar>
      <ScrollAreaPrimitive.Corner />
    </ScrollAreaPrimitive.Root>
  )
}

const Collapsible = CollapsiblePrimitive.Root
const CollapsibleTrigger = CollapsiblePrimitive.Trigger

function CollapsibleContent({ className, ...props }: React.ComponentProps<typeof CollapsiblePrimitive.Content>) {
  return (
    <CollapsiblePrimitive.Content
      data-slot="collapsible-content"
      className={cn('oryvex-collapsible-content overflow-hidden', className)}
      {...props}
    />
  )
}

const alertVariants = cva(
  'relative w-full rounded-lg border px-4 py-3 text-sm grid has-[>svg]:grid-cols-[calc(var(--spacing)*4)_1fr] grid-cols-[0_1fr] has-[>svg]:gap-x-3 gap-y-0.5 items-start [&>svg]:size-4 [&>svg]:translate-y-0.5 [&>svg]:text-current',
  {
    variants: {
      variant: {
        default: 'bg-card text-card-foreground',
        primary: 'border-brand/30 bg-primary/8 text-brand [&_[data-slot=alert-description]]:text-foreground/80',
        warning: 'border-warning/30 bg-warning/8 text-warning [&_[data-slot=alert-description]]:text-foreground/80',
        destructive: 'border-destructive/30 bg-destructive/8 text-destructive [&_[data-slot=alert-description]]:text-foreground/80'
      }
    },
    defaultVariants: { variant: 'default' }
  }
)

function Alert({ className, variant, ...props }: React.ComponentProps<'div'> & VariantProps<typeof alertVariants>) {
  return <div data-slot="alert" role="alert" className={cn(alertVariants({ variant }), className)} {...props} />
}

function AlertTitle({ className, ...props }: React.ComponentProps<'div'>) {
  return <div data-slot="alert-title" className={cn('col-start-2 line-clamp-1 min-h-4 font-medium tracking-tight', className)} {...props} />
}

function AlertDescription({ className, ...props }: React.ComponentProps<'div'>) {
  return <div data-slot="alert-description" className={cn('text-muted-foreground col-start-2 grid justify-items-start gap-1 text-sm [&_p]:leading-relaxed', className)} {...props} />
}

/**
 * OryvexVPN Pill SweetAlert Toaster: flat Slate-Dark pill (#131B2E) with clean border (#1E293B),
 * circular status icons, and smooth slide/fade IN & OUT animations.
 */
function Toaster(props: React.ComponentProps<typeof Sonner>) {
  const rtl = isRtl()
  return (
    <Sonner
      theme="dark"
      dir={rtl ? 'rtl' : 'ltr'}
      position={rtl ? 'bottom-left' : 'bottom-right'}
      offset={{ bottom: 58, left: 16, right: 16 }}
      gap={10}
      duration={3400}
      icons={{
        success: <SweetAlertBadge tone="success" size={28} />,
        error: <SweetAlertBadge tone="error" size={28} />,
        warning: <SweetAlertBadge tone="warning" size={28} />,
        info: <SweetAlertBadge tone="info" size={28} />
      }}
      toastOptions={{
        unstyled: true,
        classNames: {
          toast:
            'group/toast bg-[#111827]/95 text-foreground flex w-auto min-w-[220px] max-w-[380px] items-center gap-3 rounded-[15px] border border-[#1E293B] px-3.5 py-2.5 shadow-[0_14px_34px_-8px_rgba(0,0,0,0.72)]',
          success: '!border-[#22C55E]/35',
          error: '!border-[#EF4444]/40',
          warning: '!border-[#F59E0B]/35',
          info: '!border-primary/35',
          icon: 'shrink-0 flex items-center justify-center',
          content: 'min-w-0 flex-1 gap-0.5',
          title: 'text-[13px] font-semibold leading-snug line-clamp-3 break-words',
          description: 'text-muted-foreground text-xs leading-relaxed break-words',
          actionButton: 'bg-[#1E293B] hover:bg-[#334155] text-foreground ms-auto shrink-0 cursor-pointer rounded-xl px-3 py-1.5 text-xs font-semibold transition-colors',
          closeButton: '!bg-[#111827] !border-[#1E293B] !text-muted-foreground hover:!text-foreground'
        }
      }}
      {...props}
    />
  )
}

export { Alert, AlertDescription, AlertTitle, Collapsible, CollapsibleContent, CollapsibleTrigger, ScrollArea, Separator, Toaster }
