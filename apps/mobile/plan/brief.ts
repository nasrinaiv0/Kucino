import type { Plan } from '../../../packages/contracts/plan.ts'
import { ChevronDown } from '../icons.ts'
import { button, el, icon, inSentence, pieces, t } from '../ui.ts'
import { type Places, planForm } from './form.ts'
import type { Wish } from './wish.ts'
import { mealName, people, peso } from './words.ts'

type Options = { places: Places; change: (next: Wish) => void }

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
      // One whole sentence, so another language may put its parts in another order.
      root.replaceChildren(
        ...pieces(
          t(
            '{budget} for {who}. {meal}, {place}.',
            '{budget} para sa {who}. {meal}, {place}.',
            '{budget} per {who}. {meal}, {place}.',
          ),
          {
            budget: say(peso(next.budget, true)),
            who: say(people(next.adults, next.kids)),
            meal: say(meal),
            place: say(from === 'any' ? inSentence(t('Anywhere', 'Kahit saan', 'Ovunque')) : origin(from)),
          },
        ),
      )
    },
  }
}
