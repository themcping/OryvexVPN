export interface OryvexThemePreset {
  id: string
  name: string
  nameFa: string
  primary: string
  hi: string
  deep: string
}

export const ORYVEX_DARK_SURFACE = {
  canvas: '#000000',
  tile: '#0A0A0D',
  tileHi: '#121217',
  border: '#1F1F26'
} as const

export const ORYVEX_THEMES: OryvexThemePreset[] = [
  { id: 'royal_blue', name: 'Blue & Black', nameFa: 'آبی سلطنتی', primary: '#2563EB', hi: '#60A5FA', deep: '#1D4ED8' },
  { id: 'emerald', name: 'Green & Black', nameFa: 'زمردی', primary: '#10B981', hi: '#34D399', deep: '#047857' },
  { id: 'cyan', name: 'Cyan & Black', nameFa: 'فیروزه‌ای', primary: '#06B6D4', hi: '#22D3EE', deep: '#0E7490' },
  { id: 'crimson', name: 'Crimson & Black', nameFa: 'قرمز زرشکی', primary: '#EF4444', hi: '#F87171', deep: '#B91C1C' },
  { id: 'amber', name: 'Amber & Black', nameFa: 'کهربایی', primary: '#F59E0B', hi: '#FBBF24', deep: '#B45309' },
  { id: 'rose', name: 'Rose & Black', nameFa: 'رز صورتی', primary: '#F43F5E', hi: '#FB7185', deep: '#BE123C' },
  { id: 'teal', name: 'Teal & Black', nameFa: 'سبز آبی', primary: '#14B8A6', hi: '#2DD4BF', deep: '#0F766E' },
  { id: 'indigo', name: 'Indigo & Black', nameFa: 'نیلی', primary: '#6366F1', hi: '#818CF8', deep: '#4338CA' },
  { id: 'orange', name: 'Sunset & Black', nameFa: 'نارنجی غروب', primary: '#F97316', hi: '#FB923C', deep: '#C2410C' },
  { id: 'lime', name: 'Lime & Black', nameFa: 'لیمویی', primary: '#84CC16', hi: '#A3E635', deep: '#4D7C0F' },
  { id: 'sky', name: 'Arctic Sky & Black', nameFa: 'آسمانی یخی', primary: '#0EA5E9', hi: '#38BDF8', deep: '#0369A1' },
  { id: 'magenta', name: 'Magenta & Black', nameFa: 'سرخابی', primary: '#EC4899', hi: '#F472B6', deep: '#BE185D' },
  { id: 'mint', name: 'Mint & Black', nameFa: 'نعنایی', primary: '#34D399', hi: '#6EE7B7', deep: '#059669' },
  { id: 'coral', name: 'Coral & Black', nameFa: 'مرجانی', primary: '#FB7185', hi: '#FDA4AF', deep: '#E11D48' },
  { id: 'cobalt', name: 'Cobalt & Black', nameFa: 'کبالتی', primary: '#3B82F6', hi: '#93C5FD', deep: '#1E40AF' },
  { id: 'gold', name: 'Solar Gold & Black', nameFa: 'طلایی خورشیدی', primary: '#EAB308', hi: '#FACC15', deep: '#A16207' },
  { id: 'jade', name: 'Forest Jade & Black', nameFa: 'یشمی جنگلی', primary: '#22C55E', hi: '#4ADE80', deep: '#15803D' },
  { id: 'steel', name: 'Titanium & Black', nameFa: 'تیتانیوم', primary: '#94949E', hi: '#D4D4D8', deep: '#52525B' },
  { id: 'violet', name: 'Violet & Black', nameFa: 'بنفش', primary: '#8B5CF6', hi: '#A78BFA', deep: '#6D28D9' },
  { id: 'lava', name: 'Lava & Black', nameFa: 'گدازه', primary: '#EA580C', hi: '#F97316', deep: '#9A3412' }
]

export function getOryvexTheme(id?: string): OryvexThemePreset {
  return ORYVEX_THEMES.find((t) => t.id === id) ?? ORYVEX_THEMES[0]
}
