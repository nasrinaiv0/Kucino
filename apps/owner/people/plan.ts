import type { OwnerPerson } from '../../../packages/contracts/owner.ts'
import { endOfDay, longDay, monthsOn } from '../dates.ts'
import { STORES } from '../words.ts'

/** What can be done about somebody's plan, and the lines that say how it stands. Pure. */
export type Standing =
  { kind: 'free'; about: string } | { kind: 'gift'; about: string } | { kind: 'bought'; about: string }

export function standingOf({ plan, source, until }: OwnerPerson): Standing {
  const end = until ? longDay(new Date(until)) : null
  if (plan === 'free') return { kind: 'free', about: end ? `Premium ended on ${end}.` : '' }
  if (source === 'apple' || source === 'google') {
    const store = STORES[source]
    const paid = end ? `, paid until ${end}` : ''
    return { kind: 'bought', about: `Bought in ${store}${paid}. It can only be changed there.` }
  }
  return { kind: 'gift', about: end ? `A gift, until ${end}.` : 'A gift, with no end.' }
}
export const SPANS = [
  { key: 'month', name: 'A month' },
  { key: 'year', name: 'A year' },
  { key: 'day', name: 'Until a day' },
  { key: 'always', name: 'No end' },
] as const
export type Span = (typeof SPANS)[number]['key']
export type End = { kind: 'at'; until: Date } | { kind: 'never' } | { kind: 'missing' }

/** When a gift ends: always at the end of a day, so that it is good for the whole of it. */
export function endOf(span: Span, day: Date | null, now: Date): End {
  if (span === 'always') return { kind: 'never' }
  if (span === 'day')
    return day && endOfDay(day) > now ? { kind: 'at', until: endOfDay(day) } : { kind: 'missing' }
  return { kind: 'at', until: endOfDay(monthsOn(now, span === 'month' ? 1 : 12)) }
}
