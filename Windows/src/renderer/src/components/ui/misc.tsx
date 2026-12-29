import * as React from 'react'
import * as SeparatorPrimitive from '@radix-ui/react-separator'
import * as TabsPrimitive from '@radix-ui/react-tabs'
import { CircleCheck, CircleX, Info, TriangleAlert, Loader2 } from 'lucide-react'
import { Toaster as Sonner, type ToasterProps } from 'sonner'
import { cn } from '@/lib/utils'

function Separator({ className, orientation = 'horizontal', decorative = true, ...props }: React.ComponentProps<typeof SeparatorPrimitive.Root>) {
  return (
    <SeparatorPrimitive.Root
      data-slot="separator"
      decorative={decorative}
      orientation={orientation}
      className={cn(
        'bg-border shrink-0 data-[orientation=horizontal]:h-px data-[orientation=horizontal]:w-full data-[orientation=vertical]:h-full data-[orientation=vertical]:w-px',
        className
      )}
      {...props}
    />
  )
}

function Tabs({ className, ...props }: React.ComponentProps<typeof TabsPrimitive.Root>) {
  return <TabsPrimitive.Root data-slot="tabs" className={cn('flex flex-col gap-2', className)} {...props} />
}

function TabsList({ className, ...props }: React.ComponentProps<typeof TabsPrimitive.List>) {
  return (
    <TabsPrimitive.List
      data-slot="tabs-list"
      className={cn('bg-muted text-muted-foreground inline-flex h-9 w-fit items-center justify-center rounded-lg p-[3px]', className)}
      {...props}
    />
  )
}

function TabsTrigger({ className, ...props }: React.ComponentProps<typeof TabsPrimitive.Trigger>) {
  return (
    <TabsPrimitive.Trigger
      data-slot="tabs-trigger"
      className={cn(
        'data-[state=active]:bg-background data-[state=active]:text-foreground focus-visible:border-ring focus-visible:ring-ring/50 inline-flex h-[calc(100%-1px)] flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-md border border-transparent px-3 py-1 text-sm font-medium whitespace-nowrap transition-[color,box-shadow] focus-visible:ring-[3px] disabled:pointer-events-none disabled:opacity-50 data-[state=active]:shadow-sm',
        className
      )}
      {...props}
    />
  )
}

function TabsContent({ className, ...props }: React.ComponentProps<typeof TabsPrimitive.Content>) {
  return <TabsPrimitive.Content data-slot="tabs-content" className={cn('animate-page-in flex-1 outline-none', className)} {...props} />
}

/**
 * Custom OryvexVPN pill-shaped SweetAlert toast (dark slate #131B2E, crisp border,
 * circular status outline icon, Vazirmatn + Geist font, smooth IN & OUT animation).
 */
function Toaster(props: ToasterProps) {
  return (
    <Sonner
      theme="dark"
      position="bottom-center"
      expand={false}
      gap={10}
      duration={3400}
      icons={{
        success: <CircleCheck className="size-5 shrink-0 text-[#22C55E]" strokeWidth={2.2} />,
        error: <CircleX className="size-5 shrink-0 text-[#EF4444]" strokeWidth={2.2} />,
        warning: <TriangleAlert className="size-5 shrink-0 text-[#F59E0B]" strokeWidth={2.2} />,
        info: <Info className="size-5 shrink-0 text-brand" strokeWidth={2.2} />,
        loading: <Loader2 className="size-5 shrink-0 animate-spin text-brand" strokeWidth={2.2} />
      }}
      toastOptions={{
        unstyled: true,
        classNames: {
          toast:
            'group flex items-center gap-3 rounded-full border border-[#1E293B] bg-[#131B2E] px-5 py-3 text-[13.5px] font-semibold text-[#F8FAFC] shadow-[0_14px_34px_rgba(0,0,0,0.55)] min-w-[240px] max-w-[440px]',
          title: 'text-[13.5px] font-semibold leading-snug text-[#F8FAFC]',
          description: 'text-xs font-normal text-[#94A3B8]',
          actionButton:
            'ms-auto shrink-0 cursor-pointer rounded-full bg-primary px-3 py-1 text-xs font-semibold text-white transition-opacity hover:opacity-90',
          cancelButton:
            'shrink-0 cursor-pointer rounded-full border border-[#1E293B] bg-[#1E293B] px-3 py-1 text-xs font-medium text-slate-200 hover:bg-[#334155]',
          closeButton:
            '!static !ms-1 !flex !size-6 !shrink-0 !items-center !justify-center !rounded-full !border-0 !bg-white/10 !text-slate-300 hover:!bg-white/20 hover:!text-white !transform-none'
        }
      }}
      {...props}
    />
  )
}

export { Separator, Tabs, TabsContent, TabsList, TabsTrigger, Toaster }
