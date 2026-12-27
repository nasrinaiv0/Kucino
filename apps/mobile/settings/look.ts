/** How the app looks: theme, light or dark, accent, and the steam over a hot dish. */
import { Palette, Wind } from '../icons.ts'
import { accentPicker } from '../shell/accent.ts'
import { palettePicker } from '../shell/palette.ts'
import { applyTheme, el, icon, setSteam, steamWanted, stored, t } from '../ui.ts'
import { pick } from './pick.ts'

const THEMES = ['system', 'light', 'dark'] as const
const chosenTheme = () => THEMES.find((theme) => theme === stored('kucino-ui-theme')) ?? 'system'

/** The three belong together, so one name and one look over all of them is enough. */
export function theme() {
  const accents = accentPicker()
  const names = {
    system: t('Auto', 'Awto', 'Auto'),
    light: t('Light', 'Maliwanag', 'Chiaro'),
    dark: t('Dark', 'Madilim', 'Scuro'),
  }
  return el(
    'section',
    '',
    el('h2', '', icon(Palette), t('Theme', 'Tema', 'Tema')),
    palettePicker(accents.mark),
    pick(
      t('Light or dark', 'Maliwanag o madilim', 'Chiaro o scuro'),
      THEMES.map((one) => [one, names[one]] as const),
      chosenTheme(),
      applyTheme,
    ),
    accents.row,
  )
}
export function steam() {
  const name = t('Steam', 'Singaw', 'Vapore')
  return el(
    'section',
    '',
    el('h2', '', icon(Wind), name),
    pick(
      name,
      [
        ['on', t('On', 'Bukas', 'Attivo')],
        ['off', t('Off', 'Sarado', 'Disattivo')],
      ],
      steamWanted() ? 'on' : 'off',
      (value) => setSteam(value === 'on'),
    ),
  )
}
