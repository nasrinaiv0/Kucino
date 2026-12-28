import type { Meal } from '../../../packages/contracts/plan.ts'
import type { RecipeCard } from '../../../packages/contracts/scene.ts'
import { type Caution, cautionLine } from '../facts/caution.ts'
import { dishFace } from '../home/face.ts'
import { Plus, Warning } from '../icons.ts'
import { melting } from '../shell/card.ts'
import { button, el, icon, local, t } from '../ui.ts'
import { dayName, dayShort, LIGHT } from '../week/names.ts'
import { mealName } from './words.ts'

export type Cell = { card: RecipeCard | null; caution: Caution | null }
type Options = {
  dates: readonly Date[]
  meals: readonly Meal[]
  at: (day: number, meal: Meal) => Cell
  press: (day: number, meal: Meal) => void
  /** The open meals are being chosen. */
  waiting: boolean
}
/**
 * Seven rows are seen at once, so their pictures are not left for later. A tile this small has
 * room for the colour of a dish's table, not for what lies on it.
 */
function near(card: RecipeCard) {
  const look = dishFace(card)
  return { frame: melting(look?.image), tone: look?.tone }
}
/** The whole week as pictures: a row for each day, a column for each meal. */
export function weekTable({ dates, meals, at, press, waiting }: Options) {
  const corner = el('th', '', el('span', 'sr', t('Day', 'Araw', 'Giorno')))
  corner.scope = 'col'
  const heads = meals.map((meal) => {
    const head = el('th', '', icon(LIGHT[meal], 20), el('span', 'sr', mealName(meal)))
    head.scope = 'col'
    return head
  })
  const rows = dates.map((date, day) => {
    const name = el('th', '', el('span', '', dayShort(date, day)))
    name.scope = 'row'
    const cells = meals.map((meal) => {
      const { card, caution } = at(day, meal)
      const where = `${dayName(date, day)}, ${mealName(meal)}`
      const said = card ? local(card.title) : t('No dish yet', 'Wala pang putahe', 'Ancora nessun piatto')
      const look = card && near(card)
      const node = button(
        card ? 'week-dish' : waiting ? 'week-dish ghost' : 'week-dish',
        `${said}. ${caution ? `${cautionLine(caution)}. ` : ''}${where}`,
        () => press(day, meal),
        look ? look.frame : waiting ? null : icon(Plus, 20),
        caution && icon(Warning, 18),
      )
      if (look?.tone) node.style.setProperty('--tone', look.tone)
      node.dataset.cell = `${day} ${meal}`
      return el('td', '', node)
    })
    return el('tr', '', name, ...cells)
  })
  const table = el(
    'table',
    'week-table',
    el('caption', 'sr', t('Your week', 'Ang linggo mo', 'La tua settimana')),
    el('thead', '', el('tr', '', corner, ...heads)),
    el('tbody', '', ...rows),
  )
  return table
}
