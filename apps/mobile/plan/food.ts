/**
 * What this person cannot eat and likes to eat. It is kept apart from the plan, because an
 * allergy outlives a budget: starting a new plan leaves it alone, and only the person takes
 * something off it. It stays on this device and is never part of the copy in iCloud.
 */
import { ALLERGENS, type Allergen } from '../../../packages/contracts/nutrition.ts'
import type { Plan } from '../../../packages/contracts/plan.ts'
import { type Diet, isDiet } from '../../../packages/domain/diet.ts'
import { type Food as Favourite, foodOf } from '../../../packages/domain/foods.ts'
import { isRecord, slugs } from './checks.ts'

export type Food = {
  allergies: Allergen[]
  /** Favourites, by their id in the list of foods, or `dish_<id>` for a whole dish. */
  like: string[]
  /** Ingredients and dishes left out for any other reason. */
  avoid: string[]
  /** Dishes nearest to the advised share of each macro first. */
  balance: boolean
}
type Card = { id: string; ingredients: readonly { ingredientId: string }[] }

export const noFood = (): Food => ({ allergies: [], like: [], avoid: [], balance: false })
const allergensIn = (value: unknown) =>
  Array.isArray(value) ? ALLERGENS.filter((name) => value.includes(name)) : []
/** Reads what was kept. What this app did not write is left out, and the rest still counts. */
export function foodFrom(value: unknown): Food {
  if (!isRecord(value)) return noFood()
  return {
    allergies: allergensIn(value.allergies),
    like: slugs(value.like),
    avoid: slugs(value.avoid),
    balance: value.balance === true,
  }
}
/** Only this part of something larger. */
export const foodIn = ({ allergies, like, avoid, balance }: Food): Food => ({
  allergies,
  like,
  avoid,
  balance,
})
export const sameFood = (one: Food, other: Food) =>
  JSON.stringify(foodIn(one)) === JSON.stringify(foodIn(other))
type LeftOut = Pick<Food, 'allergies' | 'avoid'> & { diet?: Diet | undefined }
/**
 * Whether an answer from before already left out everything that must be left out now. One
 * that did not is never shown again, not even while a newer one is on its way.
 */
export function foodCovers(
  request: { allergies: unknown; avoid: string[]; diet?: unknown },
  { allergies, avoid, diet = 'any' }: LeftOut,
) {
  // An answer kept by an older version of the app knows nothing of allergies.
  const known = allergensIn(request.allergies)
  const answered = isDiet(request.diet) ? request.diet : 'any'
  if (diet !== 'any' && diet !== answered) return false
  return allergies.every((name) => known.includes(name)) && avoid.every((id) => request.avoid.includes(id))
}
export const covers = ({ request }: Plan, food: LeftOut) => foodCovers(request, food)
/** Adds a favourite, which also brings back what was left out of it, or takes it off the list. */
export function liking(food: Food, id: string, on: boolean, cards: readonly Card[]): Food {
  const like = food.like.filter((one) => one !== id)
  if (!on) return { ...food, like }
  const parts: Favourite['ids'] = foodOf(id)?.ids ?? []
  const inDish = (one: string) =>
    cards.some(
      (card) =>
        one === `dish_${card.id}` && card.ingredients.some((line) => parts.includes(line.ingredientId)),
    )
  return {
    ...food,
    like: [...like, id],
    avoid: food.avoid.filter((one) => one !== id && !parts.includes(one) && !inDish(one)),
  }
}
