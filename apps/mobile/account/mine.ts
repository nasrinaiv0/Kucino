/** The account of whoever is signed in: whose it is, signing out, and deleting it for good. */
import type { Person } from '../../../packages/contracts/account.ts'
import type { Kitchen } from '../data.ts'
import { forgetAnswers } from '../diet/choice.ts'
import { Trash } from '../icons.ts'
import { forgetMeat } from '../meats/choice.ts'
import { forgetWish } from '../plan/wish.ts'
import { endPlan, paidAt } from '../plans/state.ts'
import { startAgain } from '../shell/after.ts'
import { forgetCloud } from '../shell/cloud.ts'
import { action, button, el, sheet, t } from '../ui.ts'
import { removeAccount, signOut } from './session.ts'
import { troubleWords } from './words.ts'

const deleteName = () => t('Delete my account', 'Burahin ang account ko', 'Elimina il mio account')

/** The way to the store's page for ending a plan. Google wants it in the account as well (Subscriptions policy). */
function managing() {
  const end = endPlan()
  return end && button('secondary', null, end, t('Manage plan', 'Pamahalaan ang plan', 'Gestisci piano'))
}
/** Deleting an account ends no plan: only the store can stop charging. Said before anything is deleted. */
function planGoesOn() {
  if (!paidAt()) return null
  return el(
    'div',
    'account-plan',
    el(
      'p',
      '',
      t(
        'This does not cancel your plan. The store keeps charging you until you cancel it there.',
        'Hindi nito kinakansela ang plan mo. Patuloy kang sisingilin ng store hanggang kanselahin mo ito roon.',
        'Questo non disdice il tuo piano. Lo store continua ad addebitarlo finché non lo disdici lì.',
      ),
    ),
    managing(),
  )
}
function deleteSheet(kitchen: Kitchen) {
  let done = false
  const panel = sheet(deleteName(), 'set-sheet erase-sheet', () => done && startAgain())
  const keep = button('primary', null, () => panel.close(), t('Keep it', 'Huwag burahin', 'Conservalo'))
  const said = el('p', 'account-said')
  said.setAttribute('role', 'alert')
  const erase = action(
    t('Delete for good', 'Burahin nang tuluyan', 'Elimina per sempre'),
    Trash,
    async () => {
      erase.disabled = keep.disabled = true
      said.textContent = ''
      const answer = await removeAccount(kitchen)
      if (!answer.done) {
        erase.disabled = keep.disabled = false
        said.textContent = troubleWords(answer.why)
        return
      }
      forgetWish()
      forgetMeat()
      forgetAnswers()
      void forgetCloud()
      done = true
      const gone = el(
        'p',
        'erase-said',
        t('Your account is deleted.', 'Nabura na ang account mo.', 'Il tuo account è eliminato.'),
      )
      gone.tabIndex = -1
      panel.body.replaceChildren(
        gone,
        button('primary', null, () => panel.close(), t('Close', 'Isara', 'Chiudi')),
      )
      gone.focus({ preventScroll: true })
    },
    'danger',
  )
  const goesOn = planGoesOn()
  panel.body.append(
    el(
      'p',
      '',
      t(
        'This goes everywhere: your account, hearts, week, cooked dishes and your answers on this device.',
        'Mawawala ito saanman: ang account mo, mga puso, linggo, nalutong putahe at ang mga sagot mo sa device na ito.',
        'Va via ovunque: il tuo account, i cuori, la settimana, i piatti cucinati e le tue risposte su questo dispositivo.',
      ),
    ),
    ...(goesOn ? [goesOn] : []),
    el('p', 'quiet', t('This cannot be undone.', 'Hindi na ito maibabalik.', 'Non si può annullare.')),
    said,
    el('div', 'erase-choice', keep, erase),
  )
  keep.focus({ preventScroll: true })
}
export function mine(kitchen: Kitchen, { email }: Person) {
  const said = el('p', 'account-said')
  said.setAttribute('role', 'alert')
  const out = button(
    'secondary',
    null,
    async () => {
      out.disabled = true
      said.textContent = ''
      const answer = await signOut(kitchen)
      if (answer.done) return startAgain()
      said.textContent = troubleWords(answer.why)
      out.disabled = false
    },
    t('Sign out', 'Mag-sign out', 'Esci'),
  )
  return el(
    'div',
    'account-step',
    el('p', 'account-who', email),
    el(
      'p',
      'quiet',
      t(
        'Your hearts, week and cooked dishes are kept in your account. Allergies and how you eat stay on this device.',
        'Nasa account mo ang mga puso, linggo at nalutong putahe. Nananatili sa device na ito ang allergy at kung paano ka kumain.',
        'Cuori, settimana e piatti cucinati sono nel tuo account. Le allergie e come mangi restano su questo dispositivo.',
      ),
    ),
    said,
    managing(),
    out,
    button('plain account-delete', null, () => deleteSheet(kitchen), deleteName()),
  )
}
