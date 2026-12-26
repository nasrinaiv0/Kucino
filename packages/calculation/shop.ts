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
    let amount: Ratio = [0n, 1n]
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
/** What a shop comes to, whatever there is to spend. */
export type Bill = Omit<Basket, 'left_minor' | 'fits'>
/** Shops sell whole packs, so a pinch still costs a packet. */
export function billOf(needs: Needs, book: Book, { home: owned, prices }: Kitchen): Bill {
  const groceries: Grocery[] = []
  let used: Ratio = [0n, 1n]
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
    const home = owned.includes(ingredientId)
    const own = prices[ingredientId]
    const each = own ?? item.price_minor
    const [n, d] = amount
    const count = Number(upward(n, d * BigInt(item.step)))
    const cost =
      each === null
        ? null
        : Number(upward(BigInt(each) * BigInt(item.step) * BigInt(count), BigInt(item.size)))
    if (each !== null && !home) used = plus(used, times(amount, [BigInt(each), BigInt(item.size)]))
    groceries.push({
      ingredientId,
      name,
      needs: texts,
      buy: { count, size: item.step, unit: item.unit, per: item.size },
      price: each === null ? null : { amount_minor: each, size: item.size },
      cost_minor: home ? 0 : cost,
      home,
      source: own !== undefined ? 'own' : each === null ? null : item.source,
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
