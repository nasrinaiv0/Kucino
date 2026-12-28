/** What a guest is told at the end of what a guest may keep: once, plainly, and never while cooking. */

import { count } from '../plan/words.ts'
import { afterClose } from '../shell/after.ts'
import { button, el, fill, sheet, t } from '../ui.ts'
import { ACCOUNT, theDoor } from './door.ts'
import { signInName } from './names.ts'
import { notNow } from './words.ts'

type Instead = { label: string; take: () => void }
function limit(title: string, instead: Instead = { label: notNow(), take: () => {} }) {
  const panel = sheet(title, 'set-sheet limit-sheet')
  const enter = button(
    'primary',
    null,
    () =>
      afterClose(panel, () => {
        location.hash = ACCOUNT
      }),
    signInName(),
  )
  panel.body.append(
    el(
      'p',
      '',
      t(
        'Sign in and there is no limit. It is free.',
        'Mag-sign in at wala nang limit. Libre ito.',
        'Accedi e non c’è limite. È gratis.',
      ),
    ),
    enter,
    button('plain', null, () => afterClose(panel, instead.take), instead.label),
  )
  enter.focus({ preventScroll: true })
}
export const heartsLimit = () =>
  limit(
    fill(t('You saved {n} dishes', 'Naka-save ka na ng {n} putahe', 'Hai salvato {n} piatti'), {
      n: count(theDoor().guest.saved),
    }),
  )
/** `keep`: a whole week was made, and a guest may still keep the first days of it. */
export function daysLimit(keep?: () => void) {
  const n = count(theDoor().guest.plannedDays)
  limit(
    fill(
      t('Guests plan {n} days', 'Ang guest ay nagpaplano ng {n} araw', 'Gli ospiti pianificano {n} giorni'),
      { n },
    ),
    keep && { label: fill(t('Keep {n} days', 'Itago ang {n} araw', 'Tieni {n} giorni'), { n }), take: keep },
  )
}
