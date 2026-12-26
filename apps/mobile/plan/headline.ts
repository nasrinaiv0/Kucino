import type { Plan } from '../../../packages/contracts/plan.ts'
import { allergenName } from '../facts/allergy.ts'
import { fill, inSentence, t, tn, writing } from '../ui.ts'
import { mealIn, peso } from './words.ts'

/** Some languages put the meal first, and a sentence starts with a capital. */
const begun = (text: string) => text.replace(/^\p{L}/u, (letter) => letter.toLocaleUpperCase(writing))
/**
 * How many dishes answer, or why none does. The budget, the people and the meal are not said
 * again: the sentence under this one already shows them (plan/brief.ts).
 */
export function headline(plan: Plan, title: (recipeId: string) => string) {
  const { request, dishes } = plan
  const [best] = dishes
  // Where something else is left out as well, allergies are not the whole reason.
  if (!best && plan.leftOut > 0 && !request.avoid.length)
    return begun(
      fill(
        t(
          'Every {meal} dish here has or may have {foods}. Try another meal.',
          'May o maaaring may {foods} ang lahat ng putaheng pang-{meal} dito. Subukan ang ibang kainan.',
          'Ogni piatto per {meal} qui ha o può avere {foods}. Prova un altro pasto.',
        ),
        {
          meal: mealIn(plan.meal),
          foods: new Intl.ListFormat(writing, { type: 'disjunction' }).format(
            request.allergies.map((name) => inSentence(allergenName(name))),
          ),
        },
      ),
    )
  if (!best)
    return fill(
      t(
        'No {meal} dish matches yet. Try another country.',
        'Wala pang putaheng pang-{meal} na tugma. Subukan ang ibang bansa.',
        'Nessun piatto per {meal} corrisponde. Prova un altro paese.',
      ),
      { meal: mealIn(plan.meal) },
    )
  if (best.fits === 'over') {
    // Closest is the lowest till of those shown: a comparison, not a sum.
    const closest = dishes.reduce((low, dish) => (dish.total_minor < low.total_minor ? dish : low), best)
    return fill(
      t(
        'Nothing fits {budget}. {dish} comes closest.',
        'Walang kasya sa {budget}. Pinakamalapit ang {dish}.',
        'Niente rientra in {budget}. {dish} è il più vicino.',
      ),
      { budget: peso(request.budget?.amount_minor ?? 0, true), dish: title(closest.recipeId) },
    )
  }
  if (request.sort === 'cheapest')
    return tn(
      dishes.length,
      ['{n} dish for you.', '{n} putahe para sa iyo.', '{n} piatto per te.'],
      ['{n} dishes, cheapest first.', '{n} putahe, pinakamura muna.', '{n} piatti, dal più economico.'],
    )
  if (request.sort === 'home')
    return tn(
      dishes.length,
      ['{n} dish for you.', '{n} putahe para sa iyo.', '{n} piatto per te.'],
      ['{n} dishes from what you have.', '{n} putahe mula sa mayroon ka.', '{n} piatti con ciò che hai.'],
    )
  return tn(
    dishes.length,
    ['{n} dish for you.', '{n} putahe para sa iyo.', '{n} piatto per te.'],
    ['{n} dishes, best first.', '{n} putahe, pinakamainam muna.', '{n} piatti, il migliore per primo.'],
  )
}
