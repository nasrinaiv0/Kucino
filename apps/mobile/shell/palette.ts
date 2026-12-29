import { Check } from '../icons.ts'
import { applyTheme, button, el, icon, motion, ownerLook, preference, pressed, stored, t } from '../ui.ts'
import { applyAccent } from './accent.ts'

/**
 * The theme: the colour of paper, ink and everything between, each set defined in style.css for
 * light and dark. Light or dark and the accent are separate choices that work with any of them.
 */
export const PALETTES = ['cozy', 'mono', 'olive'] as const
export type Palette = (typeof PALETTES)[number]
const KEY = 'kucino-ui-palette'
const isPalette = (value: string | null): value is Palette => PALETTES.some((palette) => palette === value)
const NAMES: Record<Palette, () => string> = {
  cozy: () => t('Cozy', 'Cozy', 'Caldo'),
  mono: () => t('Mono', 'Mono', 'Mono'),
  olive: () => t('Olive', 'Oliba', 'Oliva'),
}
export const paletteName = (palette: Palette) => NAMES[palette]()
export const chosenPalette = (): Palette => {
  const kept = stored(KEY)
  return isPalette(kept) ? kept : ownerLook.palette
}
/** Without an argument it restores the saved choice, which is what the app does as it starts. */
export function applyPalette(palette?: Palette) {
  document.documentElement.dataset.palette = palette ?? chosenPalette()
  // The browser's own bars take the colour of the new paper.
  applyTheme()
  if (palette) preference(KEY, palette)
}
/** One look fades into the other. People who prefer less motion get the new one at once. */
function fade(change: () => void) {
  if (!document.startViewTransition || !motion()) return change()
  // A second tap may cut the first fade short. The colours have still changed.
  document.startViewTransition(change).ready.catch(() => {})
}
/** Three small samples, each in its own colours. Choosing one starts from that theme's own accent. */
export function palettePicker(changed: () => void) {
  const row = el('div', 'looks')
  row.setAttribute('role', 'group')
  row.setAttribute('aria-label', t('Theme', 'Tema', 'Tema'))
  const options = PALETTES.map((palette) => {
    const option = button(
      'look',
      null,
      () =>
        fade(() => {
          applyPalette(palette)
          applyAccent('own')
          for (const other of options) pressed(other, other === option)
          changed()
        }),
      el('span', 'look-dot', icon(Check, 16)),
      el('span', '', NAMES[palette]()),
    )
    option.dataset.palette = palette
    option.dataset.accent = 'own'
    pressed(option, palette === chosenPalette())
    return option
  })
  row.append(...options)
  return row
}
