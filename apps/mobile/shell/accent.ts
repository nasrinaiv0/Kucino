import { Check } from '../icons.ts'
import { button, el, icon, preference, pressed, stored, t } from '../ui.ts'

/**
 * The colour that buttons, links and the open tab take. Each set is defined in style.css for
 * light and dark, and each was checked for contrast there; paper and ink never change. The first
 * is the theme's own: caramel, black or olive (shell/palette.ts).
 */
export const ACCENTS = ['own', 'berry', 'sage', 'sea', 'plum', 'graphite'] as const
export type Accent = (typeof ACCENTS)[number]
const KEY = 'kucino-ui-accent'
const isAccent = (value: string | null): value is Accent => ACCENTS.some((accent) => accent === value)
const NAMES: Record<Accent, () => string> = {
  own: () => t('Theme colour', 'Kulay ng tema', 'Colore del tema'),
  berry: () => t('Raspberry', 'Raspberry', 'Lampone'),
  sage: () => t('Sage', 'Sage', 'Salvia'),
  sea: () => t('Sea', 'Dagat', 'Mare'),
  plum: () => t('Plum', 'Plum', 'Prugna'),
  graphite: () => t('Charcoal', 'Uling', 'Carbone'),
}
export const chosenAccent = (): Accent => {
  const kept = stored(KEY)
  return isAccent(kept) ? kept : 'own'
}
/** Without an argument it restores the saved choice, which is what the app does as it starts. */
export function applyAccent(accent?: Accent) {
  document.documentElement.dataset.accent = accent ?? chosenAccent()
  if (accent) preference(KEY, accent)
}
/** A row of colours. Choosing one changes the app at once, so there is nothing to confirm. */
export function accentPicker() {
  const row = el('div', 'swatches')
  row.setAttribute('role', 'group')
  row.setAttribute('aria-label', t('Colour', 'Kulay', 'Colore'))
  const options = ACCENTS.map((accent) => {
    const option = button(
      'swatch',
      NAMES[accent](),
      () => {
        applyAccent(accent)
        for (const other of options) pressed(other, other === option)
      },
      icon(Check, 18),
    )
    // The swatch wears its own colours, whichever accent the app has on.
    option.dataset.accent = accent
    pressed(option, accent === chosenAccent())
    return option
  })
  row.append(...options)
  return {
    row,
    /** Marks the accent in use again, after something else changed it. */
    mark() {
      for (const option of options) pressed(option, option.dataset.accent === chosenAccent())
    },
  }
}
