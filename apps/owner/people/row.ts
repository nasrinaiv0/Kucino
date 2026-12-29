import type { OwnerPerson } from '../../../packages/contracts/owner.ts'
import { ago } from '../dates.ts'
import { el } from '../dom.ts'
import { hrefOf } from '../route.ts'

/** One person in the list: the address, when they were last here, and the plan in a word. */
export function row(first: OwnerPerson) {
  let now = first
  const seen = el('small')
  const plan = el('span', 'plan-word')
  const link = el('a', 'row person', el('span', 'row-name address', first.email, seen), plan)
  link.href = hrefOf({ page: 'people', id: first.id })
  const show = (person: OwnerPerson) => {
    now = person
    seen.textContent = person.lastSeen
      ? `Last seen: ${ago(new Date(person.lastSeen), new Date())}`
      : 'Not seen yet'
    plan.textContent = person.plan === 'premium' ? 'Premium' : 'Free'
    plan.toggleAttribute('data-premium', person.plan === 'premium')
  }
  show(first)
  return {
    node: el('li', '', link),
    link,
    show,
    person: () => now,
    mark(on: boolean) {
      if (on) link.setAttribute('aria-current', 'true')
      else link.removeAttribute('aria-current')
    },
  }
}
export type Row = ReturnType<typeof row>
