import { MEALS } from '../../../packages/contracts/plan.ts'
import type { Kitchen } from '../data.ts'
import { CalendarHeart, Clock, Globe, type Glyph, Wallet } from '../icons.ts'
import { segmented } from '../shell/segments.ts'
import { button, el, icon, pressed, sheet, t } from '../ui.ts'
import { LIGHT } from '../week/names.ts'
import { foodIn } from './food.ts'
import { budgetStep, peopleRows, row } from './people.ts'
import { wholeWeek } from './week.ts'
import type { Wish } from './wish.ts'
import { mealName } from './words.ts'

export type Places = {
  /** Countries the collection has dishes from. */
  countries: string[]
  origin: (country: string) => string
}
export const placesOf = (kitchen: Kitchen, origin: Places['origin']): Places => ({
  countries: [...new Set(kitchen.cards.map(({ country }) => country))].sort(),
  origin,
})
/** What the form starts from when nobody has named a budget yet. */
const FIRST_BUDGET = 50_000
/** A meal is known by the light outside, for someone who would rather not read. */
const light = (meal: Wish['meal']) => (meal === 'auto' ? Clock : LIGHT[meal])
const auto = () => t('Auto', 'Awto', 'Auto')
/** One row of choices of which exactly one is on. */
function pick<Value extends string>(
  label: string,
  values: readonly Value[],
  name: (value: Value) => string,
  chosen: Value,
  choose: (value: Value) => void,
  glyph?: (value: Value) => Glyph,
) {
  const row = el('div', glyph ? 'segments drawn' : 'segments')
  row.setAttribute('role', 'group')
  row.setAttribute('aria-label', label)
  const options = values.map((value) => {
    const option = button(
      '',
      null,
      () => {
        for (const other of options) pressed(other, other === option)
        choose(value)
      },
      glyph && icon(glyph(value), 22),
      name(value),
    )
    pressed(option, value === chosen)
    return option
  })
  // Pictures over words stand in one row, or three over two where the longest word needs the room.
  if (glyph) row.append(el('div', 'trio', ...options.slice(0, 3)), el('div', 'pair', ...options.slice(3)))
  else row.append(...options)
  return segmented(row)
}
export const drafted = (wish: Wish): Wish => ({ ...wish, budget: wish.budget ?? FIRST_BUDGET })

/** Budget, people, meal and food from: everything a plan needs, by tapping. It writes to `draft`. */
export function planFields(draft: Wish, { countries, origin }: Places) {
  const labels = {
    budget: t('Budget', 'Badyet', 'Budget'),
    meal: t('Meal', 'Kainan', 'Pasto'),
    from: t('Food from', 'Pagkain mula sa', 'Cucina di'),
  }
  return el(
    'div',
    'plan-fields',
    row(
      Wallet,
      labels.budget,
      budgetStep(draft.budget ?? FIRST_BUDGET, (value) => {
        draft.budget = value
      }),
    ),
    ...peopleRows(draft),
    pick<Wish['meal']>(
      labels.meal,
      ['auto', ...MEALS],
      (meal) => (meal === 'auto' ? auto() : mealName(meal)),
      draft.meal,
      (meal) => {
        draft.meal = meal
      },
      light,
    ),
    el('div', 'plan-label', icon(Globe, 22), labels.from),
    pick(
      labels.from,
      ['auto', 'any', ...countries],
      (place) =>
        place === 'auto' ? auto() : place === 'any' ? t('Anywhere', 'Kahit saan', 'Ovunque') : origin(place),
      draft.origin,
      (place) => {
        draft.origin = place
      },
    ),
  )
}
export const showDishes = () => t('Show dishes', 'Ipakita ang mga putahe', 'Mostra i piatti')

/** The first thing on the page: the fields themselves, what this person eats, and one button. */
export function planStart(
  places: Places,
  food: HTMLElement,
  change: (next: Wish) => void,
  week: (next: Wish) => void,
) {
  const root = el('section', 'plan-start')
  let draft: Wish | null = null
  return {
    root,
    /** What has been tapped so far. A budget counts only once it is asked for. */
    draft: (wish: Wish): Wish => (draft ? { ...draft, ...foodIn(wish), budget: wish.budget } : wish),
    /** Shows what is known so far, such as people named in a message that left the budget out. */
    update(wish: Wish) {
      const mine = drafted(wish)
      draft = mine
      root.replaceChildren(
        planFields(mine, places),
        food,
        button('primary', null, () => change(mine), showDishes()),
        button('plain', null, () => week(mine), icon(CalendarHeart, 20), wholeWeek()),
      )
    },
  }
}
/**
 * The same fields in a sheet, behind the sentence and the plus. A plan that exists changes
 * once, when the sheet closes by any route. A first plan starts only from the button, so
 * looking and leaving commits to nothing.
 */
export function planForm(wish: Wish, places: Places, change: (next: Wish) => void) {
  const draft = drafted(wish)
  const before = JSON.stringify(draft)
  let asked = false
  const panel = sheet(t('Your plan', 'Ang plano mo', 'Il tuo piano'), 'plan-sheet', () => {
    if (wish.budget === null ? asked : JSON.stringify(draft) !== before) change(draft)
  })
  const done = () => {
    asked = true
    panel.close()
  }
  panel.body.append(planFields(draft, places), button('primary', null, done, showDishes()))
}
