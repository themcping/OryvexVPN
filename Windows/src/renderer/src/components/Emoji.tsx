// Crisp vector SVG icons replacing legacy Telegram animated stickers.
import {
  CheckCircle2,
  Compass,
  FileText,
  FlaskConical,
  HelpCircle,
  Inbox,
  Megaphone,
  Rocket,
  Search,
  Sparkles,
  type LucideIcon
} from 'lucide-react'
import { cn } from '@/lib/utils'

const ICONS = {
  compass: Compass,
  inbox: Inbox,
  magnifier: Search,
  megaphone: Megaphone,
  memo: FileText,
  'party-popper': CheckCircle2,
  rocket: Rocket,
  sparkles: Sparkles,
  'test-tube': FlaskConical,
  thinking: HelpCircle
} satisfies Record<string, LucideIcon>

export type EmojiName = keyof typeof ICONS

export function Emoji({ name, className }: { name: EmojiName; className?: string }) {
  const Icon = ICONS[name]
  return <Icon aria-hidden="true" className={cn('text-brand inline-block size-5 shrink-0 select-none', className)} />
}
