import type { Plan } from '../../../packages/contracts/plan.ts'
import { fill, inSentence, local, t } from '../ui.ts'
import type { Said } from './reply.ts'
import { listed, mealIn, peso } from './words.ts'

type Title = (recipeId: string) => string
/** A longer list than this is left to the shopping list below. */
const MOST_NAMED = 5

/** The day's menu, and what one shop for it saves. Every figure is one the server sent. */
export function dayLines(plan: Plan, { step, courses: before }: Said, title: Title) {
  const { menu } = plan
  const [best] = plan.dishes
  // A dish that may no longer be cooked leaves the menu. That is said, never left to be noticed.
  const now = menu?.courses.length ?? 0
  const fewer =
    now >= before
      ? []
      : [
          now
            ? t(
                'Some dishes left your menu.',
                'May mga putaheng nawala sa menu mo.',
                'Alcuni piatti non sono più nel menù.',
              )
            : t('Your menu is empty now.', 'Wala nang laman ang menu mo.', 'Il tuo menù ora è vuoto.'),
        ]
  if (!menu || menu.courses.length < 2) {
    const asked = plan.understood?.day || step?.kind === 'day'
    return asked && best && best.fits !== 'over'
      ? [
          ...fewer,
          fill(
            t(
              'Only {meal} fits for now.',
              'Ang {meal} lang ang kasya sa ngayon.',
              'Per ora ci sta solo {meal}.',
            ),
            { meal: mealIn(plan.meal) },
          ),
        ]
      : fewer
  }
  const courses = menu.courses.map((course) =>
    fill(t('{dish} ({meal})', '{dish} ({meal})', '{dish} ({meal})'), {
      dish: title(course.recipeId),
      meal: mealIn(course.meal),
    }),
  )
  const lines = [
    ...fewer,
    fill(t('{courses}. {till} in all.', '{courses}. {till} lahat.', '{courses}. {till} in tutto.'), {
      courses: listed(courses),
      till: peso(menu.total_minor),
    }),
  ]
  // Over the budget, that is what matters, and the way out is on the screen.
  if (menu.fits === 'over')
    return [
      ...lines,
      fill(
        t(
          '{short} over your {budget}. Take one meal off.',
          'Lampas nang {short} sa {budget} mo. Mag-alis ng isang kainan.',
          '{short} oltre i tuoi {budget}. Togli un pasto.',
        ),
        { short: peso(-menu.left_minor), budget: peso(plan.request.budget?.amount_minor ?? 0, true) },
      ),
    ]
  // An answer kept from an older version says nothing about the saving, so neither does this.
  const saved = menu.saved_minor ?? 0
  if (saved <= 0) return lines
  const shared = (menu.shared ?? []).map((name) => inSentence(local(name)))
  // Where a price is missing, what is saved on the ones known is the least it can be.
  const sum = menu.unpriced
    ? fill(t('at least {saved}', 'hindi bababa sa {saved}', 'almeno {saved}'), { saved: peso(saved) })
    : peso(saved)
  lines.push(
    shared.length && shared.length <= MOST_NAMED
      ? fill(
          t(
            'One shop saves {sum}: the dishes share {foods}.',
            'Makakatipid ng {sum} sa iisang pamimili: pare-pareho ang {foods}.',
            'Una sola spesa fa risparmiare {sum}: i piatti hanno in comune {foods}.',
          ),
          { sum, foods: listed(shared) },
        )
      : fill(
          t(
            'One shop saves {sum}.',
            'Makakatipid ng {sum} sa iisang pamimili.',
            'Una sola spesa fa risparmiare {sum}.',
          ),
          { sum },
        ),
  )
  return lines
}
