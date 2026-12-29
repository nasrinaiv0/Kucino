import { count } from '../plan/words.ts'
import { fill, t } from '../ui.ts'
import { standingNow } from './state.ts'

/** Where this person stands with plans, in a few words: the row on "Me". */
export function planNow() {
  const { premium, daysLeft } = standingNow()
  if (premium) return t('You have it', 'Mayroon ka na', 'Attivo')
  return daysLeft ? daysSaid(daysLeft) : ''
}
/** Said from the first day on, so that nobody is surprised by the last one. Never called a trial. */
export const daysSaid = (left: number) =>
  left === 1
    ? t(
        'Free today. After that you need a plan.',
        'Libre ngayong araw. Pagkatapos, kailangan ng plan.',
        'Gratis oggi. Poi serve un piano.',
      )
    : fill(
        t(
          'Free for {n} more days. After that you need a plan.',
          'Libre pa nang {n} araw. Pagkatapos, kailangan ng plan.',
          'Gratis ancora per {n} giorni. Poi serve un piano.',
        ),
        { n: count(left) },
      )
