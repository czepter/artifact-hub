// Screen-size presets of the viewer: the page is laid out at the preset's full size and shown scaled to fit.
// Pure functions, shared by the viewer, the compare view and the server (which only validates the key).

export type SizeKey = 'desktop' | 'laptop' | 'tablet' | 'mobile'

export interface SizePreset {
  key: SizeKey
  label: string
  /** null: fills the window (Desktop). */
  w: number | null
  h: number | null
  /** Ctrl+<digit> picks this preset. */
  digit: 1 | 2 | 3 | 4
}

export const SIZE_PRESETS: readonly SizePreset[] = [
  { key: 'desktop', label: 'Desktop', w: null, h: null, digit: 1 },
  { key: 'laptop', label: 'Laptop', w: 1440, h: 900, digit: 2 },
  { key: 'tablet', label: 'Tablet', w: 820, h: 1180, digit: 3 },
  { key: 'mobile', label: 'Mobile', w: 390, h: 844, digit: 4 },
]

export const DEFAULT_SIZE: SizeKey = 'desktop'

export const isSizeKey = (v: unknown): v is SizeKey => typeof v === 'string' && SIZE_PRESETS.some(p => p.key === v)
export const presetOf = (key: unknown): SizePreset => SIZE_PRESETS.find(p => p.key === key) ?? SIZE_PRESETS[0]!
export const presetForDigit = (digit: string): SizePreset | undefined => SIZE_PRESETS.find(p => String(p.digit) === digit)

/** "Mobile 390", or "Desktop" (which has no fixed width). */
export const sizeName = (p: SizePreset) => (p.w ? `${p.label} ${p.w}` : p.label)

/** Tooltip of a segment: "Mobile 390 × 844 · Ctrl+4". */
export const sizeTitle = (p: SizePreset) => `${p.w ? `${p.label} ${p.w} × ${p.h}` : `${p.label} (fills the window)`} · Ctrl+${p.digit}`

/** The chip on a thread: "Mobile 390 · v4". Null for comments written before sizes were stored. */
export function contextChip(size: unknown, version: number | null | undefined): string | null {
  if (!isSizeKey(size)) return null
  return version ? `${sizeName(presetOf(size))} · v${version}` : sizeName(presetOf(size))
}

export interface Frame { w: number, h: number }

/**
 * The frame a board is laid out in. Desktop (and a fill-type page) uses the window; a smaller board than the preset keeps
 * its own size and reports `narrow`, so the viewer can say so instead of stretching it.
 */
export function frameFor(preset: SizePreset, board: { w: number, h: number, fill: boolean }, window_: Frame): Frame & { narrow: boolean } {
  if (!preset.w || !preset.h) return board.fill ? { ...window_, narrow: false } : { w: board.w, h: board.h, narrow: false }
  if (!board.fill && board.w < preset.w) return { w: board.w, h: board.h, narrow: true }
  return { w: preset.w, h: preset.h, narrow: false }
}

/** Scale at which a frame fits the area with `margin` around it; never above 1 (a preset is not enlarged). */
export function fitScale(frame: Frame, area: Frame, margin = 24): number {
  const aw = area.w - margin * 2, ah = area.h - margin * 2
  if (!(frame.w > 0 && frame.h > 0 && aw > 0 && ah > 0)) return 1
  return Math.min(1, aw / frame.w, ah / frame.h)
}

/** "390 × 844 · 70 %" */
export const frameLabel = (frame: Frame, k: number) => `${Math.round(frame.w)} × ${Math.round(frame.h)} · ${Math.round(k * 100)} %`

/** "Board is 360 px wide": shown when a board is narrower than the chosen preset. */
export const narrowNote = (boardWidth: number) => `Board is ${Math.round(boardWidth)} px wide`
