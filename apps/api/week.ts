import { enough, halves } from '../../packages/calculation/plan.ts'
import type { Book } from '../../packages/calculation/shop.ts'
import {
  type Choice,
  type Planned,
  type Slot,
  type WeekWish,
  weekOf,
} from '../../packages/calculation/week.ts'
import type { Recipe } from '../../packages/contracts/cooking.ts'
import {
  MEALS,
  type Money,
  type Unsuited,
  type Week,
  type WeekRequest,
} from '../../packages/contracts/plan.ts'
import { covering } from './follow.ts'
import { BUDGET } from './requests.ts'

/** What the planner knows, as far as a week needs it. */
export type Collection = {
  recipes: Recipe[]
  book: Book
  range: WeekWish['range']
  /** Why these people cannot have a dish, or nothing where they can. */
  barred: (recipe: Recipe) => 'allergy' | 'avoid' | null
  choice: (recipe: Recipe) => Choice | null
  /** One version of each dish: the one that suits these people best. */
  pick: (recipes: Recipe[]) => Recipe[]
}
type Asked = WeekRequest & { home: string[] }

/** What is chosen already: the dishes to cook, and those that cannot be, each with its reason. */
function chosenIn({ days, ...asked }: Asked, { recipes, barred, choice }: Collection) {
  const chosen: (Slot & { dish: Choice })[] = []
  const unsuited: Unsuited[] = []
  for (const [day, menu] of days.entries())
    for (const meal of MEALS) {
      const recipeId = menu[meal]
      if (!recipeId) continue
      const recipe = recipes.find(({ id }) => id === recipeId)
      const dish = recipe && choice(recipe)
      const why = dish ? (barred(dish.recipe) ?? (enough(dish, halves(asked)) ? null : 'people')) : 'gone'
      if (why) unsuited.push({ day, meal, recipeId, why })
      else if (dish) chosen.push({ day, meal, dish })
    }
  return { chosen, unsuited }
}
/** Meals to fill, day by day. A dish that has left the collection leaves its meal open again. */
const openIn = ({ days, fill }: Asked, unsuited: Unsuited[]): Slot[] =>
  days.flatMap((menu, day) =>
    MEALS.filter(
      (meal) =>
        fill.includes(meal) &&
        (!menu[meal] || unsuited.some((one) => one.why === 'gone' && one.day === day && one.meal === meal)),
    ).map((meal) => ({ day, meal })),
  )
/**
 * The budget to offer in place of one that does not reach. With more to spend Kucino first looks
 * for more variety, so the week it would then give is worked out here and not taken for granted.
 */
function raised(found: Planned, again: (budget: Money) => Planned): Money | null {
  if (found.shop?.fits !== 'over') return null
  const { total_minor } = found.shop
  const budget = covering(total_minor, BUDGET.max)
  if (!budget || total_minor === found.least_minor || again(budget).shop?.fits !== 'over') return budget
  return covering(found.least_minor, BUDGET.max)
}

/** The week itself: what is cooked on each day, what is not and why, and the one shop for it. */
export function weekFor(
  asked: Asked,
  collection: Collection,
): Pick<Week, 'days' | 'unsuited' | 'open' | 'shop' | 'raise'> {
  const { chosen, unsuited } = chosenIn(asked, collection)
  const open = openIn(asked, unsuited)
  const { recipes, barred, choice, pick, book, range } = collection
  // No country is nearer than another here: over a week, more kinds of dish matter more.
  const here = ({ country }: Recipe) => ['any', 'auto', country].includes(asked.origin)
  const from = pick(recipes.filter((one) => here(one) && !barred(one))).flatMap((one) => choice(one) ?? [])
  const plan = (budget: Money | null) => weekOf(open, chosen, from, { ...asked, budget, range }, book)
  const found = plan(asked.budget)
  const served = (day: number) =>
    MEALS.flatMap((meal) => {
      const course = found.courses.find((one) => one.day === day && one.meal === meal)
      return course ? [[meal, course.serving]] : []
    })
  return {
    days: asked.days.map((_, day) => Object.fromEntries(served(day))),
    unsuited,
    open: open.length + chosen.length - found.courses.length,
    shop: found.shop,
    raise: raised(found, plan),
  }
}
