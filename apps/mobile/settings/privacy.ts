/** What Kucino keeps, in three short lines, and the way to take all of it away. */
import type { Kitchen } from '../data.ts'
import { forgetAnswers } from '../diet/choice.ts'
import { ShieldCheck, Trash } from '../icons.ts'
import { forgetMeat } from '../meats/choice.ts'
import { forgetWish } from '../plan/wish.ts'
import { forgetCloud } from '../shell/cloud.ts'
import { action, announce, el, icon, sheet, t } from '../ui.ts'
import { forgetWeek } from '../week/store.ts'

/** The app starts again from Home, once the step of the sheet is taken back. */
function restart() {
  const home = () => {
    history.replaceState(null, '', '#/')
    location.reload()
  }
  if (history.state?.sheet) window.addEventListener('popstate', home, { once: true })
  else home()
}
/** Asks once more in a sheet, which can be closed. It stays open if the server cannot be told. */
function erase(kitchen: Kitchen, name: string) {
  const { body } = sheet(name)
  const confirm = action(t('Yes, erase it', 'Oo, burahin', 'Sì, cancella'), Trash, async () => {
    confirm.disabled = true
    try {
      await kitchen.leave()
      forgetWish()
      forgetWeek()
      forgetMeat()
      forgetAnswers()
      await forgetCloud()
      restart()
    } catch {
      confirm.disabled = false
      announce(
        t('No connection. Try again.', 'Walang koneksyon. Subukan muli.', 'Nessuna connessione. Riprova.'),
      )
    }
  })
  body.append(
    el(
      'p',
      '',
      t(
        'You will lose your saved recipes, planner and history.',
        'Mawawala ang mga naka-save mong resipe, planner at kasaysayan.',
        'Perderai le ricette salvate, la settimana e la cronologia.',
      ),
    ),
    confirm,
  )
}
export function privacy(kitchen: Kitchen) {
  const name = t('Erase my data', 'Burahin ang datos ko', 'Cancella i miei dati')
  const offline = kitchen.recovery?.persistent
    ? t(
        'Works offline for up to 24 hours.',
        'Gumagana nang offline hanggang 24 na oras.',
        'Funziona offline fino a 24 ore.',
      )
    : t(
        'This device cannot keep things for offline use.',
        'Hindi makapag-imbak ang device para sa offline.',
        'Questo dispositivo non conserva nulla per l’uso offline.',
      )
  return el(
    'section',
    'keeps',
    el('h2', '', icon(ShieldCheck), t('Privacy', 'Privacy', 'Privacy')),
    el(
      'p',
      'quiet',
      t(
        'No account. No location. Your answers stay on this device until you erase them.',
        'Walang account. Walang lokasyon. Nasa device mo lang ang mga sagot mo hanggang burahin mo.',
        'Nessun account. Nessuna posizione. Le tue risposte restano su questo dispositivo finché non le cancelli.',
      ),
    ),
    el(
      'p',
      'quiet',
      t(
        'Hearts and cooked dishes are counted, without names.',
        'Binibilang ang mga puso at nalutong putahe, walang pangalan.',
        'Cuori e piatti cucinati si contano, senza nomi.',
      ),
    ),
    el('p', 'quiet', offline),
    action(name, Trash, () => erase(kitchen, name), 'secondary'),
  )
}
