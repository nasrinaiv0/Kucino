/**
 * The first screen of the welcome: still and silent. A browser may not make a sound before
 * a press, so the press on "Come in" is what starts the voice. Skip is here from the start.
 */
import { button, el, t } from '../ui.ts'
import { credit } from './film.ts'

export function door(enter: () => void, skip: () => void) {
  const hint = el(
    'p',
    'intro-hint',
    t(
      'Half a minute. It may speak aloud.',
      'Kalahating minuto. Maaari itong magsalita.',
      'Mezzo minuto. Può parlare ad alta voce.',
    ),
  )
  hint.id = 'intro-hint'
  const go = button('primary', null, enter, el('span', '', t('Come in', 'Tuloy', 'Entra')))
  const not = button('intro-skip', null, skip, t('Skip', 'Laktawan', 'Salta'))
  const greeting = el('div', 'intro-greeting', el('h1', 'intro-name', 'Kucino'), hint)
  const choices = el('div', 'intro-choices', go, not, credit())
  return { root: el('div', 'intro-door', greeting, choices), hint, parts: [greeting, choices] }
}
