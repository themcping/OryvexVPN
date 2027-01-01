// Asks once, shortly after OryvexVPN opens, whether the user wants to follow the Telegram channel
// for news and updates. Settings keeps a link to it for later.
import { useEffect, useState } from 'react'
import { Send } from 'lucide-react'
import { t } from '@/i18n'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'

export const TELEGRAM_CHANNEL = 'https://t.me/oryvexprojects'
const ASKED = 'oryvex.telegramAsked'
const DELAY_MS = 8_000

export function getTelegramChannel(): string {
  try {
    const v = localStorage.getItem('oryvex.mirror.telegramUrl')?.trim()
    if (v && /^https?:\/\//i.test(v)) return v
  } catch {
    // ignore
  }
  return TELEGRAM_CHANNEL
}

export function openTelegram(): void {
  window.open(getTelegramChannel(), '_blank')
}

export function TelegramInvite() {
  const [open, setOpen] = useState(false)
  useEffect(() => {
    if (localStorage.getItem(ASKED)) return
    const timer = setTimeout(() => setOpen(true), DELAY_MS)
    return () => clearTimeout(timer)
  }, [])
  const close = () => {
    localStorage.setItem(ASKED, '1')
    setOpen(false)
  }

  return (
    <Dialog open={open} onOpenChange={(o) => !o && close()}>
      <DialogContent className="overflow-hidden sm:max-w-md">
        <DialogHeader className="relative items-center text-center sm:text-center">
          <div className="mb-3 flex size-14 items-center justify-center rounded-2xl border border-primary/40 bg-primary/15 text-brand">
            <Send className="size-7" />
          </div>
          <DialogTitle>{t('Follow OryvexVPN on Telegram')}</DialogTitle>
          <DialogDescription>{t('News, new versions, and new ways through the filtering reach the channel first.')}</DialogDescription>
        </DialogHeader>
        <div dir="ltr" className="rounded-xl border border-[#1F1F26] bg-[#000000] py-2 text-center font-mono text-xs text-slate-300">
          @oryvexprojects · t.me/oryvexprojects
        </div>
        <DialogFooter className="sm:justify-center">
          <Button variant="outline" onClick={close}>
            {t('Not now')}
          </Button>
          <Button
            onClick={() => {
              openTelegram()
              close()
            }}
          >
            <Send className="size-4" />
            {t('Join the channel')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
