import { type Shelving, shelves } from '../explore/facets.ts'
import { familyOf } from '../meats/family.ts'
import { type Chef, chefs } from './chefs.ts'

/** The chefs who cook this dish too, whichever meat it is cooked with here. */
export function chefsOf(
  dish: string,
  from: readonly Chef[] = chefs,
  all: Record<string, Shelving> = shelves,
) {
  const family = familyOf(dish, all)
  return from.filter(({ dishes }) => dishes.some((one) => familyOf(one, all) === family))
}
type Options = { all?: Record<string, Shelving>; most?: number | undefined }
/**
 * What there is to see of a chef's cooking: recipes, then dishes whose recipe is still to come.
 * A chef without any gets a few from their country, which are not theirs (`own` is false).
 */
export function platesOf<
  Card extends { id: string; country: string },
  Dish extends { id: string; country: string[] },
>(
  { country, dishes }: Pick<Chef, 'country' | 'dishes'>,
  cards: readonly Card[],
  soon: readonly Dish[],
  { all = shelves, most = 4 }: Options = {},
) {
  if (!dishes.length) {
    const recipes = cards.filter((card) => card.country === country).slice(0, most)
    const later = soon.filter((dish) => dish.country.includes(country)).slice(0, most - recipes.length)
    return { own: false, recipes, later }
  }
  return {
    own: true,
    recipes: dishes.flatMap(
      (dish) => cards.find(({ id }) => familyOf(id, all) === familyOf(dish, all)) ?? [],
    ),
    later: dishes.flatMap((dish) => soon.find(({ id }) => id === dish) ?? []),
  }
}
