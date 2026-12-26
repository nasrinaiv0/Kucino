import type { Plan } from '../../../packages/contracts/plan.ts'
import { fill, inSentence, local, t, tn } from '../ui.ts'
import { count, listed } from './words.ts'

/** A longer list than this is left to the shopping list below. */
const MOST_NAMED = 5

/** Cooking from what is at home: which dish uses most of it, and what is still to buy. */
export function homeLines(plan: Plan, title: (recipeId: string) => string) {
  const read = plan.understood
  const [best] = plan.dishes
  const lines: string[] = []
  const named = read?.home?.map(({ word }) => word) ?? []
  if (named.length)
    lines.push(
      fill(t('At home: {foods}.', 'Nasa bahay: {foods}.', 'In casa: {foods}.'), { foods: listed(named) }),
    )
  if (plan.request.sort !== 'home' || !best) {
    if (read?.stock)
      lines.push(
        t(
          'What do you have? Try “I have chicken, rice and garlic”.',
          'Ano ang mayroon ka? Subukan ang “mayroon akong manok, kanin at bawang”.',
          'Che cosa hai? Prova “ho pollo, cipolla e aglio”.',
        ),
      )
    return lines
  }
  // Both counts come from the server. An answer kept from an older version has neither.
  const have = best.stocked?.have ?? 0
  if (have > 0)
    lines.push(
      fill(
        t(
          '{dish}: you have {n} of {of} things.',
          '{dish}: mayroon ka nang {n} sa {of}.',
          '{dish}: hai già {n} cose su {of}.',
        ),
        { dish: title(best.recipeId), n: count(have), of: count(best.stocked.of) },
      ),
    )
  const buy = best.groceries.filter((line) => line.buy && !line.home)
  if (!buy.length) lines.push(t('Nothing to buy.', 'Wala nang bibilhin.', 'Niente da comprare.'))
  else if (buy.length <= MOST_NAMED)
    lines.push(
      fill(t('To buy: {foods}.', 'Bibilhin: {foods}.', 'Da comprare: {foods}.'), {
        foods: listed(buy.map((line) => inSentence(local(line.name)))),
      }),
    )
  else
    lines.push(
      tn(
        buy.length,
        ['{n} thing to buy.', '{n} ang bibilhin.', '{n} cosa da comprare.'],
        ['{n} things to buy.', '{n} ang bibilhin.', '{n} cose da comprare.'],
      ),
    )
  return lines
}
