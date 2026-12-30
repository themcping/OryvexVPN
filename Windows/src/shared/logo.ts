// OryvexVPN open-orbit logo geometry, shared by the app (SVG) and scripts/make-icon.ts.

/** Brand blue tile color. */
export const LOGO_COLOR = '#2563EB'

/** Rounded tile path in a 512 x 512 box. */
export const LOGO_TILE = 'M114 0 H398 Q512 0 512 114 V398 Q512 512 398 512 H114 Q0 512 0 398 V114 Q0 0 114 0 Z'

/** Open-orbit arc path in 512 x 512 coordinates (strokeWidth 78, linecap round). */
export const ORYVEX_ARC_PATH = 'M361.93,263.82 A118,118 0 1,1 248.18,150.07'

/** Outer orbit dot in 512 x 512 coordinates. */
export const ORYVEX_DOT = { cx: 368.45, cy: 143.55, r: 46 } as const
