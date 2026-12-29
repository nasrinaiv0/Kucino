import type { Settings } from '../../../packages/contracts/settings.ts'
import { ChevronRight } from '../../mobile/icons.ts'
import { button, el, group, icon } from '../dom.ts'
import { count, SECTION_NAMES } from '../words.ts'
import type { Keeper } from './keep.ts'
import type { Group } from './page.ts'
import { pickSheet } from './pick.ts'

export type ListOf = keyof Settings['dishes']
export const LISTS = [
  { key: 'hidden', name: 'Hidden', about: 'Shown to nobody', most: 600, ordered: false },
  {
    key: 'premium',
    name: 'Only with a plan',
    about: 'Shown to people with Premium',
    most: 600,
    ordered: false,
  },
  { key: 'picks', name: 'Chef’s picks', about: 'In your order', most: 24, ordered: true },
] as const satisfies readonly { key: ListOf; name: string; about: string; most: number; ordered: boolean }[]
export type List = (typeof LISTS)[number]

/** The three lists of dishes. Each opens a sheet to search and pick in. */
export function dishesGroup(keeper: Keeper<'dishes'>): Group {
  const rows = LISTS.map((list) => {
    const now = el('span', 'row-now')
    const draw = () => {
      const { length } = keeper.value[list.key]
      now.textContent = length ? count(length, 'dish', 'dishes') : list.ordered ? 'Kucino’s own' : 'None'
    }
    const name = el('span', 'row-name', list.name, el('small', '', list.about))
    const node = button('row', () => pickSheet(list, keeper, show), name, now, icon(ChevronRight, 20))
    return { node, draw }
  })
  const show = () => {
    for (const { draw } of rows) draw()
  }
  show()
  return { node: group(SECTION_NAMES.dishes, el('div', 'rows-of', ...rows.map(({ node }) => node))) }
}
