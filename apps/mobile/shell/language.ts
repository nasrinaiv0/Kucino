/** The sheet for choosing the app's language: a field to find one in, and the whole list. */
import { Check } from '../icons.ts'
import { button, el, icon, offered, sheet, t, tongue } from '../ui.ts'
import { search, type Tongue } from './tongues.ts'

/** Opens the list. The chooser gets the tag; closing the sheet is left to it. */
export function languageSheet(choose: (tag: string) => void) {
  const panel = sheet(t('Language', 'Wika', 'Lingua'), 'language-sheet')
  const hint = t('Find a language', 'Maghanap ng wika', 'Trova una lingua')
  const field = el('input', 'filter-find')
  field.type = 'search'
  field.placeholder = hint
  field.autocomplete = 'off'
  field.spellcheck = false
  field.setAttribute('aria-label', hint)
  const list = el('ul', 'languages')
  const none = el(
    'p',
    'quiet',
    t('No language by that name.', 'Walang wikang ganyan ang pangalan.', 'Nessuna lingua con questo nome.'),
  )
  none.setAttribute('role', 'status')
  const row = ({ tag, own, english }: Tongue) => {
    const name = el('span', 'own', own)
    // Each name is in its own language and direction, whatever the app is set to.
    name.lang = tag
    name.dir = 'auto'
    const pick = button(
      'language',
      null,
      () => choose(tag),
      name,
      ...(own === english ? [] : [el('span', 'english', english)]),
      ...(tag === tongue ? [icon(Check, 18)] : []),
    )
    if (tag === tongue) pick.setAttribute('aria-current', 'true')
    return el('li', '', pick)
  }
  const draw = () => {
    const found = search(field.value, offered)
    list.replaceChildren(...found.map(row))
    none.hidden = found.length > 0
  }
  field.addEventListener('input', draw)
  draw()
  panel.body.append(
    field,
    el(
      'p',
      'quiet',
      t(
        'English, Filipino and Italiano were written by people. The other languages were translated by a machine and no native speaker has checked them yet. In those, recipes and safety notes stay in English.',
        'Isinulat ng tao ang English, Filipino at Italiano. Isinalin ng makina ang ibang wika at wala pang katutubong nagsasalita ang sumuri. Sa mga iyon, nananatiling English ang mga resipe at paalala sa kaligtasan.',
        'English, Filipino e Italiano sono stati scritti da persone. Le altre lingue sono tradotte da una macchina e nessun madrelingua le ha ancora controllate. In quelle lingue, ricette e note di sicurezza restano in inglese.',
      ),
    ),
    list,
    none,
  )
  return panel
}
