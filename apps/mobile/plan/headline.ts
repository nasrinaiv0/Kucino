import type { Plan } from '../../../packages/contracts/plan.ts'
import { fill, t, tn } from '../ui.ts'
import { mealIn, peso } from './words.ts'

/**
 * How many dishes answer, or why none does. The budget, the people and the meal are not said
 * again: the sentence under this one already shows them (plan/brief.ts).
 */
export function headline(plan: Plan, title: (recipeId: string) => string) {
  const { request, dishes } = plan
  const [best] = dishes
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
