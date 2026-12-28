import { MACROS, type Macro, NUTRIENTS, type Nutrient, type Nutrition } from '../contracts/nutrition.ts'
import type { Line, Recipe, Unit } from '../contracts/recipe.ts'
import { rational } from './scale.ts'

export type Food = {
  /** For 100 g of the part that is eaten. Nothing where the table leaves a blank. */
  per100: Record<Nutrient, number | null>
  /** How much of a bought piece is eaten, once peel, bone and stem are gone. */
  edible?: number | undefined
  /** Grams in one ml. */
  density?: number | undefined
  /** Grams in one recipe unit, where the planner's prices do not already say. */
  measures?: Partial<Record<string, number>> | undefined
  /** The table lists a similar food and not this one. */
  similar?: boolean | undefined
  /** Fruit, vegetables, pulses and nuts, for the health percentage. Dried ones count double. */
  produce?: 'fresh' | 'dried' | undefined
  /** Grams it weighs once boiled and drained, for one gram dry. */
  swells?: number | undefined
}
export type FoodBook = {
  source: Nutrition['source']
  foods: Record<string, Food>
  /** Ingredients that bring nothing worth counting. */
  nothing: readonly string[]
  /** By recipe, the lines that are cooked with and mostly thrown away. */
  discarded: Record<string, readonly string[]>
  /** By recipe, an ingredient that is better counted as another food. */
  instead: Record<string, Record<string, string>>
  /** What an ingredient would clearly have added, for when it has to be left out. */
  adds: Record<string, readonly Nutrient[]>
  /** By recipe, the dry lines boiled in water that is poured away: they weigh more when eaten. */
  boiled?: Record<string, readonly string[]> | undefined
}
/** What the planner already knows about the size of one unit. */
export type Sizes = Record<string, { unit: string; measures: Record<string, string> }>

const GRAMS: Partial<Record<Unit, number>> = { g: 1, kg: 1000, lb: 453.592 }
/** Millilitres in a spoon. */
const SPOONS: Partial<Record<Unit, number>> = { tsp: 5, tbsp: 15 }
/** Bought whole, so peel and bone still have to come off. A cup or a spoon holds what is eaten. */
const WHOLE: readonly Unit[] = ['g', 'kg', 'lb', 'piece', 'head', 'clove']
const ENERGY: Record<Macro, number> = { protein: 4, carbs: 4, fat: 9 }
/** A blank in the table matters once it could hide this much in a serving, in grams. */
const WORTH_SAYING = 1

const number = (value: string) => {
  const [n, d] = rational(value)
  return Number(n) / Number(d)
}
/** The grams of a line that are eaten. A range counts at its middle. */
export function eaten(line: Pick<Line, 'ingredientId' | 'amount'>, food: Food, sizes: Sizes): number | null {
  if (!line.amount) return null
  const { min, max, unit } = line.amount
  const priced = sizes[line.ingredientId]
  const bought = priced?.measures[unit]
  const grams =
    GRAMS[unit] ??
    food.measures?.[unit] ??
    (unit === 'ml' ? food.density : null) ??
    (SPOONS[unit] && food.density ? SPOONS[unit] * food.density : null) ??
    (bought && priced.unit === 'g' ? number(bought) : null) ??
    (bought && priced.unit === 'ml' && food.density ? number(bought) * food.density : null)
  if (grams === null) return null
  const count = (number(min) + number(max ?? min)) / 2
  return count * grams * (WHOLE.includes(unit) ? (food.edible ?? 1) : 1)
}
/** The most a blank could be hiding: sugar and fibre are carbohydrates, saturated fat is fat. */
function hidden(name: Nutrient, per100: Food['per100']) {
  const { carbs, fibre, fat } = per100
  if (name === 'sugar') return (carbs ?? 0) - (fibre ?? 0)
  return name === 'fibre' ? (carbs ?? 0) : name === 'saturated' ? (fat ?? 0) : 0
}
const forEach = (value: (name: Nutrient) => number): Record<Nutrient, number> => ({
  energy: value('energy'),
  protein: value('protein'),
  carbs: value('carbs'),
  fat: value('fat'),
  saturated: value('saturated'),
  fibre: value('fibre'),
  sugar: value('sugar'),
  sodium: value('sodium'),
})
/** What a pile of food holds, and what it weighs. `blanks` is the most the table's gaps could hide. */
export type Pile = {
  totals: Record<Nutrient, number>
  blanks: Record<Nutrient, number>
  grams: number
  /** Of the grams, fruit, vegetables, pulses and nuts: fresh, and dried. */
  produce: { fresh: number; dried: number }
}
export const pile = (): Pile => ({
  totals: forEach(() => 0),
  blanks: forEach(() => 0),
  grams: 0,
  produce: { fresh: 0, dried: 0 },
})
/** Puts this many grams of a food on the pile. The one place where food values are added up. */
export function heap(onto: Pile, food: Food, grams: number) {
  onto.grams += grams
  if (food.produce) onto.produce[food.produce] += grams
  for (const name of NUTRIENTS) {
    const value = food.per100[name]
    onto.totals[name] += ((value ?? 0) * grams) / 100
    if (value === null) onto.blanks[name] += (hidden(name, food.per100) * grams) / 100
  }
}
/** As finely as the estimate deserves, the way food labels round. */
export function round(name: Nutrient, value: number) {
  const step = name === 'energy' || name === 'sodium' ? (value < 50 ? 5 : 10) : 1
  return Math.round(value / step) * step
}
/** Whole percents that make a hundred, unless there is nothing to share. */
export function shareOut(amounts: Record<Macro, number>): Record<Macro, number> {
  const total = MACROS.reduce((sum, name) => sum + amounts[name] * ENERGY[name], 0)
  const part = (name: Macro) => (total ? Math.round((amounts[name] * ENERGY[name] * 100) / total) : 0)
  const shares = { protein: part('protein'), carbs: part('carbs'), fat: part('fat') }
  const largest = MACROS.reduce<Macro>((a, b) => (shares[b] > shares[a] ? b : a), 'protein')
  if (total) shares[largest] += 100 - shares.protein - shares.carbs - shares.fat
  return shares
}
/** A recipe's ingredients on one pile, and the lines that could not be put there. */
export type Gathered = {
  pile: Pile
  counted: number
  uncounted: string[]
  similar: string[]
  more: Set<Nutrient>
  /** Water or ice the dish keeps, without an amount: nobody can say what the dish weighs. */
  unweighed: boolean
  /** Lines that are eaten and could not be counted. */
  unplaced: number
}
/**
 * Adds up what the raw ingredients hold. Nothing is guessed: a line without an amount, or without
 * a food in the tables, is named and left out. Water brings weight and nothing else.
 */
export function gather(recipe: Recipe, book: FoodBook, sizes: Sizes): Gathered {
  const onto = pile()
  const found: Gathered = {
    pile: onto,
    counted: 0,
    uncounted: [],
    similar: [],
    more: new Set(),
    unweighed: false,
    unplaced: 0,
  }
  for (const line of recipe.ingredients) {
    const id = book.instead[recipe.id]?.[line.ingredientId] ?? line.ingredientId
    const food = book.foods[id]
    const kept = !book.discarded[recipe.id]?.includes(line.id)
    const grams = food && kept ? eaten(line, food, sizes) : null
    if (book.nothing.includes(id)) {
      if (food && grams !== null) heap(onto, food, grams)
      else if (kept) found.unweighed = true
      continue
    }
    if (!food || grams === null) {
      found.uncounted.push(line.id)
      if (kept) found.unplaced++
      for (const name of book.adds[id] ?? []) found.more.add(name)
      continue
    }
    found.counted++
    if (food.similar) found.similar.push(line.id)
    heap(onto, food, grams)
    const swollen = book.boiled?.[recipe.id]?.includes(line.id) ? (food.swells ?? 1) - 1 : 0
    if (swollen > 0) onto.grams += grams * swollen
  }
  return found
}
/** What one serving holds, from what the raw ingredients hold, divided by the people it feeds. */
export function nutritionOf(
  recipe: Recipe,
  book: FoodBook,
  sizes: Sizes,
  feeds: number | null,
): Nutrition | null {
  const { pile, counted, uncounted, similar, more } = gather(recipe, book, sizes)
  const { totals, blanks } = pile
  if (!counted) return null
  const servings = recipe.servings ?? feeds
  const people = servings ?? 1
  return {
    amounts: forEach((name) => round(name, totals[name] / people)),
    shares: shareOut(totals),
    atLeast: NUTRIENTS.filter((name) => more.has(name) || blanks[name] / people >= WORTH_SAYING),
    servings,
    estimated: recipe.servings === null && servings !== null,
    uncounted,
    similar,
    source: book.source,
  }
}
