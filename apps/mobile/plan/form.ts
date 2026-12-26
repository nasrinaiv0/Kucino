import { DAILY } from '../../../packages/contracts/plan.ts'
import type { Kitchen } from '../data.ts'
import { Child, Clock, Globe, type Glyph, Moon, Person, Spoons, Sun, Sunrise, Wallet } from '../icons.ts'
import { segmented } from '../shell/segments.ts'
import { stepper } from '../shell/stepper.ts'
import { button, el, icon, pressed, sheet, t } from '../ui.ts'
import { foodIn } from './food.ts'
import { BUDGET, PEOPLE, type Wish } from './wish.ts'
import { mealName, peso } from './words.ts'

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
const LIGHT: Record<Wish['meal'], Glyph> = {
  auto: Clock,
  breakfast: Sunrise,
  lunch: Sun,
  dinner: Moon,
  snack: Spoons,
}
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
  // Pictures over words stand four in a row, or two and two where the longest word needs the room.
  if (glyph) row.append(el('div', 'pair', ...options.slice(0, 2)), el('div', 'pair', ...options.slice(2)))
  else row.append(...options)
  return segmented(row)
}
/** The first amount in what was typed, so "₱1,500 for 2 adults" is 1,500 and not 15,002. */
const pesos = (text: string) => {
  const amount = /\d[\d,]*(?:\.\d+)?|\.\d+/.exec(text)?.[0].replaceAll(',', '')
  return amount ? Math.round(Number(amount) * 100) : null
}
export const drafted = (wish: Wish): Wish => ({ ...wish, budget: wish.budget ?? FIRST_BUDGET })

/** Budget, people, meal and food from: everything a plan needs, by tapping. It writes to `draft`. */
export function planFields(draft: Wish, { countries, origin }: Places) {
  const labels = {
    budget: t('Budget', 'Badyet', 'Budget'),
    adults: t('Adults', 'Matatanda', 'Adulti'),
    kids: t('Children', 'Mga bata', 'Bambini'),
    meal: t('Meal', 'Kainan', 'Pasto'),
    from: t('Food from', 'Pagkain mula sa', 'Cucina di'),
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
  const budget = stepper({
    label: t('Budget in pesos', 'Badyet sa piso', 'Budget in pesos'),
    value: draft.budget ?? FIRST_BUDGET,
    least: BUDGET.least,
    most: BUDGET.most,
    step: BUDGET.step,
    show: (value) => peso(value, true),
    read: pesos,
    change: (value) => {
      draft.budget = value
    },
  })
  const row = (glyph: Glyph, label: string, control: HTMLElement) =>
    el('div', 'plan-row', el('span', 'plan-label', icon(glyph, 22), label), control)
  return el(
    'div',
    'plan-fields',
    row(Wallet, labels.budget, budget.root),
    row(Person, labels.adults, adults.root),
    row(Child, labels.kids, kids.root),
    pick<Wish['meal']>(
      labels.meal,
      ['auto', ...DAILY],
      (meal) => (meal === 'auto' ? auto() : mealName(meal)),
      draft.meal,
      (meal) => {
        draft.meal = meal
      },
      (meal) => LIGHT[meal],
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
export function planStart(places: Places, food: HTMLElement, change: (next: Wish) => void) {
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
