import { el, group, line } from '../dom.ts'
import { flip, stepper } from '../fields.ts'
import { SECTION_NAMES } from '../words.ts'
import { Instant } from './instant.ts'
import type { Keeper } from './keep.ts'
import { SETTLE } from './limits.ts'
import type { Group } from './page.ts'

export function plansGroup(keeper: Keeper<'plans'>): Group {
  const said = line('said')
  const needed = flip('A plan is needed after the free days', '', (required) =>
    instant.change({ ...instant.value, required }),
  )
  const days = stepper('Free days', 1, 30, (freeDays) =>
    instant.change({ ...instant.value, freeDays }, SETTLE),
  )
  const show = () => {
    needed.show(instant.value.required)
    days.show(instant.value.freeDays)
  }
  const instant = new Instant(keeper, {
    show,
    say: (text) => (said.textContent = text),
    words: { no_purchase_yet: 'This can be switched on after the first test purchase.' },
  })
  show()
  const node = group(
    SECTION_NAMES.plans,
    el('div', 'rows-of', needed.node, said, el('div', 'row', el('span', 'row-name', 'Free days'), days.node)),
    el('p', 'quiet about', 'Prices are set in the App Store and Google Play.'),
  )
  return { node, close: () => instant.flush() }
}
