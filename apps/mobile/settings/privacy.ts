/** What Kucino keeps and where, in three short lines, and the way to take all of it away. */
import type { Kitchen } from '../data.ts'
import { forgetAnswers } from '../diet/choice.ts'
import { kept } from '../diet/steps.ts'
import { ShieldCheck, Trash } from '../icons.ts'
import { forgetMeat } from '../meats/choice.ts'
import { forgetWish } from '../plan/wish.ts'
import { forgetCloud } from '../shell/cloud.ts'
import { action, announce, el, icon, sheet, t } from '../ui.ts'
import { forgetWeek } from '../week/store.ts'
import { eraseName, eraseYes, noConnection } from './words.ts'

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
  const confirm = action(eraseYes(), Trash, async () => {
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
      announce(noConnection())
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
  const name = eraseName()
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
    // The same words as the first questions, and as the policy these lines stand above.
    el('p', 'quiet', kept()),
    el(
      'p',
      'quiet',
      t(
        'Hearts and cooked dishes are also on Kucino’s server, under a random number.',
        'Nasa server din ng Kucino ang mga puso at nalutong putahe, sa ilalim ng random na numero.',
        'Cuori e piatti cucinati sono anche sul server di Kucino, sotto un numero casuale.',
      ),
    ),
    el('p', 'quiet', offline),
    action(name, Trash, () => erase(kitchen, name), 'secondary'),
  )
}
