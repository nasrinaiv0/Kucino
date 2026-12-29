import { DEFAULTS } from '../../../packages/contracts/settings.ts'
import { button, el, group, line } from '../dom.ts'
import { stepper } from '../fields.ts'
import { SECTION_NAMES } from '../words.ts'
import { Instant } from './instant.ts'
import type { Keeper } from './keep.ts'
import type { Group } from './page.ts'

const LIMITS = [
  { key: 'hearts', name: 'Saved dishes', most: 500 },
  { key: 'days', name: 'Planned days', most: 7 },
] as const
/** A run of presses on a stepper is one change, and one line in the history. */
export const SETTLE = 700

export function limitsGroup(keeper: Keeper<'limits'>): Group {
  const said = line('said wrong')
  const rows = LIMITS.map(({ key, name, most }) => {
    // Pressed again, "No limit" gives back the number that was there.
    let last = keeper.value[key] ?? DEFAULTS.limits[key] ?? 1
    const steps = stepper(name, 1, most, (n) => instant.change({ ...instant.value, [key]: n }, SETTLE))
    const free = button(
      'chip',
      () => instant.change({ ...instant.value, [key]: instant.value[key] === null ? last : null }),
      'No limit',
    )
    free.setAttribute('aria-label', `No limit: ${name}`)
    const node = el('div', 'row limit', el('span', 'row-name', name), free, steps.node)
    const draw = () => {
      const now = instant.value[key]
      if (now !== null) {
        last = now
        steps.show(now)
      }
      free.setAttribute('aria-pressed', String(now === null))
      steps.node.toggleAttribute('data-gone', now === null)
    }
    return { node, draw }
  })
  const show = () => {
    for (const { draw } of rows) draw()
  }
  const instant = new Instant(keeper, { show, say: (text) => (said.textContent = text) })
  show()
  const node = group(
    SECTION_NAMES.limits,
    el('p', 'quiet about', 'How much is kept for people on the free plan.'),
    el('div', 'rows-of', ...rows.map((row) => row.node)),
    said,
  )
  return { node, close: () => instant.flush() }
}
