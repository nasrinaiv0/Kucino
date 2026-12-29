/** What is said at the end of what is kept without signing in: once, plainly, and never while cooking. */

import { count } from '../plan/words.ts'
import { theSettings } from '../plans/state.ts'
import { afterClose } from '../shell/after.ts'
import { button, el, fill, sheet, t } from '../ui.ts'
import { ACCOUNT, theDoor, theLimits } from './door.ts'
import { signInName } from './names.ts'
import { notNow } from './words.ts'

type Instead = { label: string; take: () => void }
function limit(title: string, instead: Instead = { label: notNow(), take: () => {} }) {
  const panel = sheet(title, 'set-sheet limit-sheet')
  const { person } = theDoor()
  // Signing in lifts the limit only while no plan is asked for. Otherwise nothing is promised here.
  const lifts = !person && !theSettings().plans.required
  const later = button('plain', null, () => afterClose(panel, instead.take), instead.label)
  if (person) {
    panel.body.append(later)
    later.focus({ preventScroll: true })
    return
  }
  const enter = button(
    'primary',
    null,
    () =>
      afterClose(panel, () => {
        location.hash = ACCOUNT
      }),
    signInName(),
  )
  const promise = t(
    'Sign in and there is no limit. It is free.',
    'Mag-sign in at wala nang limit. Libre ito.',
    'Accedi e non c’è limite. È gratis.',
  )
  panel.body.append(...(lifts ? [el('p', '', promise)] : []), enter, later)
  enter.focus({ preventScroll: true })
}
export const heartsLimit = () =>
  limit(
    fill(t('You saved {n} dishes', 'Naka-save ka na ng {n} putahe', 'Hai salvato {n} piatti'), {
      n: count(theLimits()?.hearts ?? 0),
    }),
  )
/** `keep`: a whole week was made, and its first days may still be kept. */
export function daysLimit(keep?: () => void) {
  const n = count(theLimits()?.days ?? 0)
  limit(
    fill(t('You can plan {n} days', 'Makakapagplano ka ng {n} araw', 'Puoi pianificare {n} giorni'), { n }),
    keep && { label: fill(t('Keep {n} days', 'Itago ang {n} araw', 'Tieni {n} giorni'), { n }), take: keep },
  )
}
