/** How many eat, and what may be spent: rows that every short form shares. */
import { Child, type Glyph, Person, Wallet } from '../icons.ts'
import { stepper } from '../shell/stepper.ts'
import { button, el, icon, sheet, t } from '../ui.ts'
import { BUDGET, PEOPLE } from './wish.ts'
import { peso } from './words.ts'

export type Table = { adults: number; kids: number }

export const row = (glyph: Glyph, label: string, control: HTMLElement) =>
  el('div', 'plan-row', el('span', 'plan-label', icon(glyph, 22), label), control)

/** Adults and children. It writes to `draft`, and somebody always eats. */
export function peopleRows(draft: Table) {
  const labels = {
    adults: t('Adults', 'Matatanda', 'Adulti'),
    kids: t('Children', 'Mga bata', 'Bambini'),
  }
  const kids = stepper({
    label: labels.kids,
    value: draft.kids,
    least: draft.adults ? 0 : 1,
    most: PEOPLE,
    step: 1,
    show: String,
    change: (value) => {
      draft.kids = value
      adults.bound(value ? 0 : 1)
    },
  })
  const adults = stepper({
    label: labels.adults,
    value: draft.adults,
    least: draft.kids ? 0 : 1,
    most: PEOPLE,
    step: 1,
    show: String,
    change: (value) => {
      draft.adults = value
      kids.bound(value ? 0 : 1)
    },
  })
  return [row(Person, labels.adults, adults.root), row(Child, labels.kids, kids.root)]
}
/** The first amount in what was typed, so "₱1,500 for 2 adults" is 1,500 and not 15,002. */
const pesos = (text: string) => {
  const amount = /\d[\d,]*(?:\.\d+)?|\.\d+/.exec(text)?.[0].replaceAll(',', '')
  return amount ? Math.round(Number(amount) * 100) : null
}
export const budgetStep = (value: number, change: (value: number) => void) =>
  stepper({
    label: t('Budget in pesos', 'Badyet sa piso', 'Budget in pesos'),
    value,
    least: BUDGET.least,
    most: BUDGET.most,
    step: BUDGET.step,
    show: (amount) => peso(amount, true),
    read: pesos,
    change,
  }).root

export type Spend = Table & { budget: number | null }
/**
 * The people a week is for and, in the chat, what it may cost. Nothing changes until the sheet
 * closes, by any route. `cost` is where the budget starts while none was named.
 */
export function weekForm(before: Spend, cost: number | null, change: (next: Spend) => void) {
  const draft = { ...before }
  const panel = sheet(t('Your week', 'Ang linggo mo', 'La tua settimana'), 'plan-sheet', () => {
    if (JSON.stringify(draft) !== JSON.stringify(before)) change(draft)
  })
  const start = before.budget ?? cost
  panel.body.append(
    el(
      'div',
      'plan-fields',
      ...(start === null
        ? []
        : [
            row(
              Wallet,
              t('Budget', 'Badyet', 'Budget'),
              budgetStep(start, (value) => {
                draft.budget = value
              }),
            ),
          ]),
      ...peopleRows(draft),
    ),
    button('primary', null, () => panel.close(), t('Done', 'Tapos', 'Fatto')),
  )
}
