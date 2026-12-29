import { PARTS } from '../../../packages/contracts/settings.ts'
import { el, group, line } from '../dom.ts'
import { flip } from '../fields.ts'
import { PART_NAMES, SECTION_NAMES } from '../words.ts'
import { Instant } from './instant.ts'
import type { Keeper } from './keep.ts'
import type { Group } from './page.ts'

export function partsGroup(keeper: Keeper<'parts'>): Group {
  const said = line('said wrong')
  const switches = PARTS.map((part) => {
    const { name, about } = PART_NAMES[part]
    return { part, ...flip(name, about, (on) => instant.change({ ...instant.value, [part]: on })) }
  })
  const show = () => {
    for (const { part, show: draw } of switches) draw(instant.value[part])
  }
  const instant = new Instant(keeper, { show, say: (text) => (said.textContent = text) })
  show()
  const rows = el('div', 'rows-of', ...switches.map(({ node }) => node))
  return { node: group(SECTION_NAMES.parts, rows, said) }
}
