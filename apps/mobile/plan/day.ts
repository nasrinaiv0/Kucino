import { type Dish, MEALS, type Meal, type Plan } from '../../../packages/contracts/plan.ts'
import { Plus, X } from '../icons.ts'
import { button, el, fill, icon, t } from '../ui.ts'
import { adding, mealIn, mealName } from './words.ts'

type Options = {
  title: (recipeId: string) => string
  /** Puts a dish on the day's menu, or with nothing takes that meal off it. */
  pin: (meal: Meal, recipeId: string | null) => void
}
/** The other meals of the day: what the same shopping could also cover, and what is chosen. */
export function day({ title, pin }: Options) {
  const list = el('ul', 'plan-meals')
  const root = el(
    'section',
    'plan-day',
    el('h2', '', t('Rest of the day', 'Natitirang araw', 'Resto della giornata')),
    list,
  )
  return {
    root,
    update(plan: Plan, front: Dish | null) {
      const chosen = new Map(plan.menu?.courses.map((course) => [course.meal, course]))
      const rows = MEALS.flatMap((meal) => {
        if (meal === plan.meal) return []
        const course = chosen.get(meal)
        const name = el('small', '', mealName(meal))
        if (course) {
          const off = fill(
            t('Take {meal} off the menu', 'Alisin ang {meal} sa menu', 'Togli {meal} dal menù'),
            { meal: mealIn(meal) },
          )
          return el(
            'li',
            'plan-meal',
            el('span', 'row-text', name, el('strong', '', title(course.recipeId))),
            el('span', 'shop-cost', t('on the menu', 'nasa menu', 'nel menù')),
            button('circle', off, () => pin(meal, null), icon(X, 18)),
          )
        }
        const offer = front?.day.find((one) => one.meal === meal)
        if (!offer?.recipeId)
          return el(
            'li',
            'plan-meal',
            el(
              'span',
              'row-text',
              name,
              el('strong', 'quiet', t('No dish yet', 'Wala pang putahe', 'Ancora nessun piatto')),
            ),
          )
        const { recipeId } = offer
        const add = fill(
          t('Add {dish} for {meal}', 'Idagdag ang {dish} sa {meal}', 'Aggiungi {dish} per {meal}'),
          { dish: title(recipeId), meal: mealIn(meal) },
        )
        const extra = el('span', 'shop-cost', adding(offer.added_minor, offer.fits))
        extra.dataset.kind = offer.fits === 'over' ? 'open' : 'known'
        return el(
          'li',
          'plan-meal',
          el('span', 'row-text', name, el('strong', '', title(recipeId))),
          extra,
          button('circle', add, () => pin(meal, recipeId), icon(Plus, 18)),
        )
      })
      root.hidden = !rows.length || (!front && !plan.menu)
      list.replaceChildren(...rows)
    },
  }
}
