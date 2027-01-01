import { Check, Palette } from 'lucide-react'
import { ORYVEX_THEMES } from '../../../shared/themes'
import { isRtl, t } from '../i18n'

interface Props {
  value?: string
  onChange: (themeId: string) => void
}

export function OryvexThemePicker({ value = 'royal_blue', onChange }: Props) {
  const rtl = isRtl()
  return (
    <section className="rounded-2xl border border-[#26272E] bg-[#0D0D10] p-4 space-y-3">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Palette className="h-4 w-4 text-[var(--oryvex-hi,#60A5FA)]" />
          <h3 className="text-sm font-bold text-zinc-100">{t('OryvexVPN Themes')}</h3>
        </div>
        <span className="text-xs text-zinc-400">{rtl ? '۲۰ تم اختصاصی' : '20 Signature Themes'}</span>
      </div>
      <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-5 gap-2">
        {ORYVEX_THEMES.map((theme) => {
          const active = value === theme.id
          return (
            <button
              key={theme.id}
              type="button"
              onClick={() => onChange(theme.id)}
              className={`group flex items-center gap-2 rounded-xl border px-2.5 py-2 text-start transition-all duration-150 active:scale-95 ${
                active
                  ? 'border-white/40 bg-[#141418] shadow-md'
                  : 'border-[#26272E] bg-[#08080A] hover:border-zinc-600'
              }`}
            >
              <span
                className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg shadow-inner"
                style={{ background: `linear-gradient(135deg, ${theme.hi}, ${theme.primary}, ${theme.deep})` }}
              >
                {active && <Check className="h-3.5 w-3.5 text-white drop-shadow" />}
              </span>
              <span className="truncate text-xs font-medium text-zinc-200">{rtl ? theme.nameFa : theme.name}</span>
            </button>
          )
        })}
      </div>
    </section>
  )
}
