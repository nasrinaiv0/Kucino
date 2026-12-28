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
import { action, button, el, fill, forget, sheet, stored, t } from '../ui.ts'
import { forgetWeek } from '../week/store.ts'
import { type Erased, LOST } from './owed.ts'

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
    // Two short sentences, true without a connection and with a server that does not answer.
    // What happens if it can never be told is said then, by `tellLost`.
    return t(
      'Erased on this device. Kucino’s server will be told as soon as it can be reached.',
      'Nabura sa device na ito. Sasabihan ang server ng Kucino sa sandaling maabot ito.',
      'Cancellato su questo dispositivo. Il server di Kucino verrà avvisato appena sarà raggiungibile.',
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
/**
 * Said once, at a start that finds an erasing the server was never told of and cannot be told
 * of any more: the key of this device ended, or the note waited longer than the key lasts.
 */
export function tellLost() {
  const number = stored(LOST)
  if (!number) return
  try {
    const panel = sheet(eraseName(), 'set-sheet erase-sheet', () => forget(LOST))
    const lost = el('p', 'erase-said', said('unknown', number))
    lost.tabIndex = -1
    panel.body.append(
      lost,
      button('primary', null, () => panel.close(), t('Close', 'Isara', 'Chiudi')),
    )
    lost.focus({ preventScroll: true })
  } catch {
    // Another sheet is open. The number is kept, and this is said at the next start.
  }
}
/** Without a connection the app has nothing to show. Said in the sheet, and again where it would open. */
export const opensOnline = () =>
  t(
    'Kucino opens again once there is a connection.',
    'Magbubukas muli ang Kucino kapag may koneksyon.',
    'Kucino si riapre appena c’è una connessione.',
  )
export function eraseSheet(kitchen: Kitchen) {
  let done = false
  // Read before anything is cleared: afterwards nothing is on the stove.
  const cooking = kitchen.active.length > 0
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
      // iCloud is emptied now, not after the server: a server that does not answer must not
      // leave the copy as it was, to bring every heart back at the next start.
      void forgetCloud()
      const result = el('p', 'erase-said')
      result.tabIndex = -1
      result.setAttribute('role', 'status')
      // A server that is slow to answer must not look like an app that is stuck.
      const { erased, number } = await kitchen.leave(() => {
        result.textContent = t(
          'Erased on this device. Telling Kucino’s server…',
          'Nabura sa device na ito. Sinasabihan ang server ng Kucino…',
          'Cancellato su questo dispositivo. Avviso il server di Kucino…',
        )
        panel.body.replaceChildren(result)
        result.focus({ preventScroll: true })
      })
      result.textContent = said(erased, number)
      const again = action(t('Start again', 'Magsimula muli', 'Ricomincia'), Refresh, () => panel.close())
      // Without the server the app has nothing to show: better said here than found out after.
      const needs = erased === 'device' && el('p', 'quiet', opensOnline())
      panel.body.replaceChildren(result, ...(needs ? [needs] : []), again)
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
    // Only said to someone who is cooking: their dish and its timers end with the rest.
    ...(cooking
      ? [
          el(
            'p',
            '',
            t(
              'The dish you are cooking stops too.',
              'Titigil din ang niluluto mo.',
              'Si ferma anche il piatto che stai cucinando.',
            ),
          ),
        ]
      : []),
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
