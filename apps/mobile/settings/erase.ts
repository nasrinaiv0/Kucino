/**
 * "Erase my data": a sheet that says what goes and what stays, with "Keep it" as the safe
 * choice. It works without a connection. This device is cleared at once, and the person is told
 * plainly whether Kucino's server has erased too or will be told the next time it is reached.
 */
import type { Kitchen } from '../data.ts'
import { forgetAnswers } from '../diet/choice.ts'
import { Refresh, Trash } from '../icons.ts'
import { forgetMeat } from '../meats/choice.ts'
import { forgetWish } from '../plan/wish.ts'
import { forgetCloud } from '../shell/cloud.ts'
import { action, button, el, fill, sheet, t } from '../ui.ts'
import { forgetWeek } from '../week/store.ts'
import type { Erased } from './owed.ts'

export const eraseName = () => t('Erase my data', 'Burahin ang datos ko', 'Cancella i miei dati')
/** The app starts again from Home, as on a new device, once the step of the sheet is taken back. */
function restart() {
  const home = () => {
    history.replaceState(null, '', '#/')
    location.reload()
  }
  if (history.state?.sheet) window.addEventListener('popstate', home, { once: true })
  else home()
}
const said = (erased: Erased, number: string) => {
  if (erased === 'both')
    return t(
      'Erased on this device and on Kucino’s server.',
      'Nabura sa device na ito at sa server ng Kucino.',
      'Cancellato su questo dispositivo e sul server di Kucino.',
    )
  if (erased === 'device')
    return t(
      'Erased on this device. Kucino’s server could not be reached. Kucino will tell it the next time it is online, before it sends anything else.',
      'Nabura sa device na ito. Hindi naabot ang server ng Kucino. Sasabihan ito ng Kucino sa susunod na online ito, bago magpadala ng iba pa.',
      'Cancellato su questo dispositivo. Il server di Kucino non era raggiungibile. Kucino lo avviserà appena sarà online, prima di inviare altro.',
    )
  return fill(
    t(
      'Erased on this device. Kucino’s server no longer knows this device, so the app cannot erase what it may still hold. To ask for that, write to dpo@nasrinai.com with this number: {number}',
      'Nabura sa device na ito. Hindi na kilala ng server ng Kucino ang device na ito, kaya hindi mabubura ng app ang maaaring hawak pa nito. Para hilingin iyon, sumulat sa dpo@nasrinai.com kasama ang numerong ito: {number}',
      'Cancellato su questo dispositivo. Il server di Kucino non riconosce più questo dispositivo, quindi l’app non può cancellare ciò che potrebbe ancora avere. Per chiederlo, scrivi a dpo@nasrinai.com con questo numero: {number}',
    ),
    { number: number || '-' },
  )
}
export function eraseSheet(kitchen: Kitchen) {
  let done = false
  const panel = sheet(eraseName(), 'set-sheet erase-sheet', () => done && restart())
  const keep = button('primary', null, () => panel.close(), t('Keep it', 'Panatilihin', 'Tienili'))
  const erase = action(
    t('Erase it', 'Burahin', 'Cancella'),
    Trash,
    async () => {
      erase.disabled = keep.disabled = true
      // From here on there is nothing to go back to: closing the sheet starts the app again.
      done = true
      // This device first, and at once: none of it waits for the server.
      forgetWish()
      forgetWeek()
      forgetMeat()
      forgetAnswers()
      const { erased, number } = await kitchen.leave()
      await forgetCloud().catch(() => {})
      const result = el('p', 'erase-said', said(erased, number))
      result.tabIndex = -1
      panel.body.replaceChildren(
        result,
        action(t('Start again', 'Magsimula muli', 'Ricomincia'), Refresh, () => panel.close()),
      )
      result.focus({ preventScroll: true })
    },
    'danger',
  )
  panel.body.append(
    el(
      'p',
      '',
      t(
        'This goes: your answers, allergies, planner, hearts, cooked dishes and everything kept for offline use, on this device and on Kucino’s server.',
        'Mawawala: ang mga sagot mo, allergy, planner, puso, nalutong putahe at lahat ng itinago para sa offline, sa device na ito at sa server ng Kucino.',
        'Va via: le tue risposte, le allergie, la settimana, i cuori, i piatti cucinati e tutto ciò che è conservato per l’uso offline, su questo dispositivo e sul server di Kucino.',
      ),
    ),
    el(
      'p',
      '',
      t(
        'This stays: your language and the look you chose.',
        'Mananatili: ang wika mo at ang itsurang pinili mo.',
        'Resta: la lingua e l’aspetto che hai scelto.',
      ),
    ),
    el('p', 'quiet', t('This cannot be undone.', 'Hindi na ito maibabalik.', 'Non si può annullare.')),
    el('div', 'erase-choice', keep, erase),
  )
  keep.focus({ preventScroll: true })
}
