/**
 * Everything about how the app looks, on one page: the three themes, light or dark, the colour,
 * a small sample that changes with them, and one way back to the look Kucino came with.
 */
import { Heart, Undo } from '../icons.ts'
import { accentPicker, applyAccent, chosenAccent } from '../shell/accent.ts'
import { head } from '../shell/chrome.ts'
import type { Page } from '../shell/page.ts'
import { applyPalette, chosenPalette, paletteName, palettePicker } from '../shell/palette.ts'
import { action, announce, applyTheme, el, icon, stored, t } from '../ui.ts'
import { pick } from './pick.ts'

export const LOOK = '#/settings/look'
export const lookName = () => t('Appearance', 'Anyo', 'Tema e colori')
const THEMES = ['system', 'light', 'dark'] as const
const chosenTheme = () => THEMES.find((theme) => theme === stored('kucino-ui-theme')) ?? 'system'
const themeNames = () => ({
  system: t('Auto', 'Awto', 'Auto'),
  light: t('Light', 'Maliwanag', 'Chiaro'),
  dark: t('Dark', 'Madilim', 'Scuro'),
})
/** What the row in the settings shows: "Cozy · Auto". */
export const lookNow = () => `${paletteName(chosenPalette())} · ${themeNames()[chosenTheme()]}`

/** A little of the app in the colours chosen. It is a picture: nothing in it can be pressed. */
function sample() {
  const mark = icon(Heart, 22)
  mark.classList.add('look-sample-mark')
  const figure = el(
    'div',
    'look-sample',
    mark,
    el(
      'span',
      'look-sample-text',
      el('strong', '', 'Kucino'),
      el('small', '', t('Dinner for four', 'Hapunan para sa apat', 'Cena per quattro')),
    ),
    el('span', 'look-sample-button', t('Start cooking', 'Simulan ang pagluto', 'Inizia a cucinare')),
  )
  figure.setAttribute('role', 'img')
  figure.setAttribute('aria-label', t('Sample', 'Halimbawa', 'Esempio'))
  return figure
}
function part(name: string, ...kids: HTMLElement[]) {
  return el('section', 'look-part', el('h2', '', name), ...kids)
}
export function lookPage(back: HTMLElement): Page {
  const name = lookName()
  const parts = el('div', 'look-parts')
  /** Made again after a reset, so each picker shows what is chosen now. */
  function draw() {
    const accents = accentPicker()
    const names = themeNames()
    const dark = t('Light or dark', 'Maliwanag o madilim', 'Chiaro o scuro')
    parts.replaceChildren(
      part(t('Theme', 'Tema', 'Tema'), palettePicker(accents.mark)),
      part(
        dark,
        pick(
          dark,
          THEMES.map((one) => [one, names[one]] as const),
          chosenTheme(),
          applyTheme,
        ),
      ),
      part(t('Colour', 'Kulay', 'Colore'), accents.row),
    )
  }
  /** What the pickers show. Another tab may have changed it since they were made. */
  const look = () => [chosenPalette(), chosenTheme(), chosenAccent()].join()
  let drawn = look()
  draw()
  const reset = action(
    t('Reset look', 'Ibalik ang itsura', 'Ripristina aspetto'),
    Undo,
    () => {
      applyPalette('cozy')
      applyAccent('own')
      applyTheme('system')
      draw()
      announce(t('Look reset', 'Naibalik ang itsura', 'Aspetto ripristinato'))
    },
    'secondary',
  )
  const root = el(
    'main',
    'page settings look-page',
    el(
      'div',
      'page-scroll',
      el('header', 'page-head', el('h1', '', name)),
      el('div', 'look-body', sample(), parts, reset),
    ),
    head(name),
    back,
  )
  return {
    root,
    title: `${name} · Kucino`,
    refresh() {
      if (drawn === look()) return
      drawn = look()
      draw()
    },
  }
}
