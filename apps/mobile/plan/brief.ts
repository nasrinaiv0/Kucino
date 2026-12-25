import type { Plan } from '../../../packages/contracts/plan.ts'
import { ChevronDown } from '../icons.ts'
import { button, el, icon, t } from '../ui.ts'
import { type Places, planForm } from './form.ts'
import type { Wish } from './wish.ts'
import { mealName, people, peso } from './words.ts'

type Options = { places: Places; change: (next: Wish) => void }
const anywhere = () => t('anywhere', 'kahit saan', 'ovunque')

/** The request as one sentence. Every part of it opens the same short form. */
export function brief({ places, change }: Options) {
  const { origin } = places
  const root = el('p', 'brief')
  let wish: Wish | null = null
  const edit = () => wish && planForm(wish, places, change)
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
