import { ChevronDown } from 'lucide'
import { MEALS, type Plan } from '../../../packages/contracts/plan.ts'
import { button, type Child, el, icon, pressed, sheet, t } from '../ui.ts'
import { stepper } from './stepper.ts'
import { BUDGET, PEOPLE, type Wish } from './wish.ts'
import { mealName, people, peso } from './words.ts'

type Options = {
  /** Countries the collection has dishes from. */
  countries: string[]
  origin: (country: string) => string
  change: (next: Wish) => void
}
const anywhere = () => t('anywhere', 'kahit saan', 'ovunque')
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

/** The request as one sentence. Every part of it opens the same short form. */
export function brief({ countries, origin, change }: Options) {
  const root = el('p', 'brief')
  let wish: Wish | null = null
  function edit() {
    if (!wish) return
    const before = JSON.stringify(wish)
    const draft: Wish = { ...wish }
    // Closing by any route applies the change once, so the dishes move a single time.
    const panel = sheet(t('Your plan', 'Ang plano mo', 'Il tuo piano'), 'plan-sheet', () => {
      if (JSON.stringify(draft) !== before) change(draft)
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
      value: draft.budget ?? BUDGET.least,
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
          place === 'auto'
            ? auto()
            : place === 'any'
              ? t('Anywhere', 'Kahit saan', 'Ovunque')
              : origin(place),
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
        () => panel.close(),
        t('Show dishes', 'Ipakita ang mga putahe', 'Mostra i piatti'),
      ),
    )
  }
  const say = (text: string) => button('say', null, edit, el('span', '', text), icon(ChevronDown, 14))
  return {
    root,
    /** `plan` says what "auto" turned into, once the server has answered. */
    update(next: Wish, plan: Plan | null) {
      wish = next
      root.hidden = next.budget === null
      if (next.budget === null) return
      const meal =
        next.meal === 'auto'
          ? plan
            ? mealName(plan.meal)
            : t('Next meal', 'Susunod na kainan', 'Prossimo pasto')
          : mealName(next.meal)
      const from = next.origin === 'auto' ? (plan?.origin ?? 'any') : next.origin
      root.replaceChildren(
        say(peso(next.budget, true)),
        ` ${t('for', 'para sa', 'per')} `,
        say(people(next.adults, next.kids)),
        '. ',
        say(meal),
        `, ${t('food from', 'pagkain mula sa', 'cucina di')} `,
        say(from === 'any' ? anywhere() : origin(from)),
        '.',
      )
    },
  }
}
