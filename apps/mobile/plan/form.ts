import { MEALS } from '../../../packages/contracts/plan.ts'
import type { Kitchen } from '../data.ts'
import { button, type Child, el, pressed, sheet, t } from '../ui.ts'
import { stepper } from './stepper.ts'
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
const auto = () => t('Auto', 'Awto', 'Auto')
/** One row of choices of which exactly one is on. */
function pick<Value extends string>(
  values: readonly Value[],
  name: (value: Value) => string,
  chosen: Value,
  choose: (value: Value) => void,
) {
  const row = el('div', 'segments')
  const options = values.map((value) => {
    const option = button(
      '',
      null,
      () => {
        for (const other of options) pressed(other, other === option)
        choose(value)
      },
      name(value),
    )
    pressed(option, value === chosen)
    return option
  })
  row.append(...options)
  return row
}
const pesos = (text: string) => {
  const value = Number(text.replace(/[^\d.]/g, ''))
  return text.trim() && Number.isFinite(value) ? Math.round(value * 100) : null
}

/**
 * The short form behind the sentence and behind the plus: budget, people, meal and food from.
 * A plan that exists changes once, when the form closes by any route. A first plan starts only
 * from the button, so looking at the form and leaving commits to nothing.
 */
export function planForm(wish: Wish, { countries, origin }: Places, change: (next: Wish) => void) {
  const draft: Wish = { ...wish, budget: wish.budget ?? FIRST_BUDGET }
  const before = JSON.stringify(draft)
  let asked = false
  const panel = sheet(t('Your plan', 'Ang plano mo', 'Il tuo piano'), 'plan-sheet', () => {
    if (wish.budget === null ? asked : JSON.stringify(draft) !== before) change(draft)
  })
  const kids = stepper({
    label: t('Children', 'Mga bata', 'Bambini'),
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
    label: t('Adults', 'Matatanda', 'Adulti'),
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
  const row = (label: string, control: Child) => el('div', 'plan-row', el('span', '', label), control)
  panel.body.append(
    row(t('Budget', 'Badyet', 'Budget'), budget.root),
    row(t('Adults', 'Matatanda', 'Adulti'), adults.root),
    row(t('Children', 'Mga bata', 'Bambini'), kids.root),
    el(
      'p',
      'quiet',
      t(
        'A child counts as half an adult portion.',
        'Kalahating bahagi ng matanda ang bilang ng isang bata.',
        'Un bambino conta come mezza porzione da adulto.',
      ),
    ),
    el('h3', '', t('Meal', 'Kainan', 'Pasto')),
    pick(
      ['auto', ...MEALS] as const,
      (meal) => (meal === 'auto' ? auto() : mealName(meal)),
      draft.meal,
      (meal) => {
        draft.meal = meal
      },
    ),
    el('h3', '', t('Food from', 'Pagkain mula sa', 'Cucina di')),
    pick(
      ['auto', 'any', ...countries],
      (place) =>
        place === 'auto' ? auto() : place === 'any' ? t('Anywhere', 'Kahit saan', 'Ovunque') : origin(place),
      draft.origin,
      (place) => {
        draft.origin = place
      },
    ),
    el(
      'p',
      'quiet',
      t(
        'Auto goes by the clock and the country this device is set to. It never reads your location.',
        'Sinusunod ng Awto ang orasan at ang bansang naka-set sa device. Hindi nito binabasa ang lokasyon mo.',
        'Auto segue l’orologio e il paese impostato sul dispositivo. Non legge mai la tua posizione.',
      ),
    ),
    button(
      'primary',
      null,
      () => {
        asked = true
        panel.close()
      },
      t('Show dishes', 'Ipakita ang mga putahe', 'Mostra i piatti'),
    ),
  )
}
