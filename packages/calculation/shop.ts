import type { Scaled } from '../contracts/cooking.ts'
import type { Basket, Grocery, PlanRequest } from '../contracts/plan.ts'
import { rational } from './scale.ts'

type Ratio = [bigint, bigint]
export type Price = {
  /** Nothing where no published price was found. */
  price_minor: number | null
  /** What that price buys, in `unit`. */
  size: number
  unit: string
  /** The smallest amount a shop sells. */
  step: number
  source: string | null
  /** How much one recipe unit is, in `unit`. */
  measures: Record<string, string>
  /** How much an adult portion takes where the recipe says "as needed". */
  person?: string | undefined
}
export type Book = { free: string[]; items: Record<string, Price> }
/** What is there already, and what this person pays where they said so. */
export type Kitchen = Pick<PlanRequest, 'prices'> & { home: string[] }

const NONE: Ratio = [0n, 1n]
const times = ([a, b]: Ratio, [c, d]: Ratio): Ratio => [a * c, b * d]
const plus = ([a, b]: Ratio, [c, d]: Ratio): Ratio => [a * d + c * b, b * d]
const upward = (n: bigint, d: bigint) => (n + d - 1n) / d

type Need = { name: Grocery['name']; amount: Ratio; texts: string[] }
export type Needs = Map<string, Need>
/** Everything a dish uses, in the unit its price is in. A range counts at its larger end. */
export function needsOf(scaled: Scaled, makes: number, book: Book): Needs {
  const needs: Needs = new Map()
  for (const line of scaled.lines) {
    if (line.optional) continue
    const item = book.items[line.ingredientId]
    if (!item && !book.free.includes(line.ingredientId)) throw new Error(`No entry for ${line.ingredientId}`)
    let amount = NONE
    if (item) {
      const measure = line.scaled ? item.measures[line.scaled.unit] : item.person
      if (!measure) throw new Error(`No measure for ${line.ingredientId}`)
      const count = line.scaled ? rational(line.scaled.max ?? line.scaled.min) : rational(String(makes))
      amount = times(rational(measure), count)
    }
    const known = needs.get(line.ingredientId)
    needs.set(line.ingredientId, {
      name: known?.name ?? line.name,
      amount: known ? plus(known.amount, amount) : amount,
      texts: [...(known?.texts ?? []), line.measurement],
    })
  }
  return needs
}
/** One shop for several dishes, so an opened bottle is paid for once. */
export function together(all: Needs[]) {
  const sum: Needs = new Map()
  for (const needs of all)
    for (const [id, need] of needs) {
      const known = sum.get(id)
      sum.set(
        id,
        known
          ? { ...known, amount: plus(known.amount, need.amount), texts: [...known.texts, ...need.texts] }
          : need,
      )
    }
  return sum
}
/** How many packs hold this much. */
const packs = ([n, d]: Ratio, { step }: Price) => upward(n, d * BigInt(step))
/** What this person pays for the size on the list. Nothing where nobody has named a price. */
const eachOf = (id: string, item: Price, { prices }: Kitchen) => prices[id] ?? item.price_minor
const costOf = (amount: Ratio, item: Price, each: number) =>
  Number(upward(BigInt(each) * BigInt(item.step) * packs(amount, item), BigInt(item.size)))
/**
 * How much less a shop comes to with one dish in place of another. Only what the two of them use is
 * worked out again, so many swaps can be weighed at once.
 */
export function saving(shop: Needs, out: Needs, into: Needs, book: Book, kitchen: Kitchen): number {
  let saved = 0
  for (const id of new Set([...out.keys(), ...into.keys()])) {
    const item = book.items[id]
    const each = item && eachOf(id, item, kitchen)
    if (!item || each === null || each === undefined || kitchen.home.includes(id)) continue
    const now = shop.get(id)?.amount ?? NONE
    const [less, of] = out.get(id)?.amount ?? NONE
    const next = plus(plus(now, [-less, of]), into.get(id)?.amount ?? NONE)
    saved += costOf(now, item, each) - costOf(next, item, each)
  }
  return saved
}
/** What a shop comes to, whatever there is to spend. */
export type Bill = Omit<Basket, 'left_minor' | 'fits'>
/** Shops sell whole packs, so a pinch still costs a packet. */
export function billOf(needs: Needs, book: Book, kitchen: Kitchen): Bill {
  const groceries: Grocery[] = []
  let used = NONE
  for (const [ingredientId, { name, amount, texts }] of needs) {
    const item = book.items[ingredientId]
    if (!item) {
      groceries.push({
        ingredientId,
        name,
        needs: texts,
        buy: null,
        price: null,
        cost_minor: 0,
        home: false,
        source: null,
      })
      continue
    }
    const home = kitchen.home.includes(ingredientId)
    const each = eachOf(ingredientId, item, kitchen)
    if (each !== null && !home) used = plus(used, times(amount, [BigInt(each), BigInt(item.size)]))
    groceries.push({
      ingredientId,
      name,
      needs: texts,
      buy: { count: Number(packs(amount, item)), size: item.step, unit: item.unit, per: item.size },
      price: each === null ? null : { amount_minor: each, size: item.size },
      cost_minor: home ? 0 : each === null ? null : costOf(amount, item, each),
      home,
      source: kitchen.prices[ingredientId] !== undefined ? 'own' : each === null ? null : item.source,
    })
  }
  const total = groceries.reduce((sum, one) => sum + (one.cost_minor ?? 0), 0)
  const unpriced = groceries.filter((one) => one.cost_minor === null).length
  const sold = groceries.filter((one) => one.buy)
  return {
    groceries,
    total_minor: total,
    used_minor: Number(upward(...used)),
    unpriced,
    stocked: { have: sold.filter((one) => one.home).length, of: sold.length },
  }
}
/** The same shop set beside a budget: what is left of it, and whether it covers the shop. */
export const against = (
  { total_minor, unpriced }: Bill,
  budget: number,
): Pick<Basket, 'left_minor' | 'fits'> => ({
  left_minor: budget - total_minor,
  fits: total_minor > budget ? 'over' : unpriced ? 'unsure' : 'fits',
})
