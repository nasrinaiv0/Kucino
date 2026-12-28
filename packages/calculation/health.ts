import type { Draft, Stated } from '../contracts/draft.ts'
import { GOOD, type Health, MIDDLING } from '../contracts/health.ts'
import type { Nutrient, Nutrition } from '../contracts/nutrition.ts'
import type { Recipe } from '../contracts/recipe.ts'
import { eaten, type Food, type FoodBook, heap, type Pile, pile, round, type Sizes } from './nutrition.ts'

/**
 * The points of the UK nutrient profiling model of 2004/2005, for 100 g of a food as it is eaten.
 * A food gets one point for every bound it is over.
 */
const KJ = 4.184
const BAD = {
  /** In kJ. */
  energy: [335, 670, 1005, 1340, 1675, 2010, 2345, 2680, 3015, 3350],
  saturated: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10],
  sugar: [4.5, 9, 13.5, 18, 22.5, 27, 31, 36, 40, 45],
  /** In milligrams. */
  sodium: [90, 180, 270, 360, 450, 540, 630, 720, 810, 900],
} as const
const GOOD_FOR = {
  /** Fibre measured the AOAC way, which is how the USDA table measures it. */
  fibre: [0.9, 1.9, 2.8, 3.7, 4.7],
  protein: [1.6, 3.2, 4.8, 6.4, 8],
} as const
/** Fruit, vegetables and nuts, in percent of the weight: over 40 is 1 point, over 60 is 2, over 80 is 5. */
const PRODUCE = [
  [80, 5],
  [60, 2],
  [40, 1],
] as const
/** With this many bad points, protein counts only for a food that is nearly all produce. */
const MUCH = 11
const over = (value: number, bounds: readonly number[]) => bounds.filter((bound) => value > bound).length

export type Per100 = Record<'energy' | 'saturated' | 'sugar' | 'sodium' | 'fibre' | 'protein', number>
/** The points one by one. While none of them moves, the percentage cannot move. */
export function partsOf(per100: Per100, produce: number) {
  return {
    energy: over(per100.energy * KJ, BAD.energy),
    saturated: over(per100.saturated, BAD.saturated),
    sugar: over(per100.sugar, BAD.sugar),
    sodium: over(per100.sodium, BAD.sodium),
    grown: PRODUCE.find(([percent]) => produce * 100 > percent)?.[1] ?? 0,
    fibre: over(per100.fibre, GOOD_FOR.fibre),
    protein: over(per100.protein, GOOD_FOR.protein),
  }
}
/** The points: fewer is better. `produce` is the share of the weight, from 0 to 1. */
export function pointsOf(per100: Per100, produce: number) {
  const { energy, saturated, sugar, sodium, grown, fibre, protein } = partsOf(per100, produce)
  const bad = energy + saturated + sugar + sodium
  return bad - grown - fibre - (bad >= MUCH && grown < 5 ? 0 : protein)
}
/** How healthy 100 g of a food is, as a percentage: 70 less two for every point, from 1 to 100. */
export function healthOf(per100: Per100, produce: number): Health {
  const score = Math.min(100, Math.max(1, 70 - 2 * pointsOf(per100, produce)))
  return { score, level: score >= GOOD ? 'good' : score >= MIDDLING ? 'middling' : 'poor' }
}
/** Of a pile's weight, how much is fruit, vegetables, pulses and nuts. Dried ones count double. */
export function produceOf({ grams, produce }: Pile) {
  const grown = produce.fresh + 2 * produce.dried
  const other = grams - produce.fresh - produce.dried
  return grown + other > 0 ? grown / (grown + other) : 0
}
const per100 = ({ totals, grams }: Pile, add?: Pile['blanks']): Per100 => {
  const of = (name: keyof Per100) => ((totals[name] + (add?.[name] ?? 0)) * 100) / grams
  return {
    energy: of('energy'),
    saturated: of('saturated'),
    sugar: of('sugar'),
    sodium: of('sodium'),
    fibre: (totals.fibre * 100) / grams,
    protein: of('protein'),
  }
}
/**
 * How healthy a pile of food is. `unsure` is true where the blanks of the food table could hide
 * enough sugar or saturated fat to change the percentage.
 */
export function pileHealth(onto: Pile): { health: Health; unsure: boolean } | null {
  if (!(onto.grams > 0)) return null
  const share = produceOf(onto)
  const health = healthOf(per100(onto), share)
  return { health, unsure: healthOf(per100(onto, onto.blanks), share).score !== health.score }
}

/** What the menu's recipes are counted with: content/menu/foods.json. */
export type MenuBook = {
  source: Nutrition['source']
  /** Named shares and amounts: salt to taste in grams a person, the share of frying oil eaten. */
  rules: Record<string, number>
  foods: Record<string, Food>
  /** A food as a recipe names it in English, and the foods of the table it is made of, in shares. */
  names: Record<string, Record<string, number>>
  /** By recipe and then by part and line ("0.4"), what was decided about a line. "*" is the dish. */
  lines: Record<string, Record<string, Decision>>
  /** The same for the priced recipes (content/recipes), by recipe and by the id of the line. */
  priced: Record<string, Record<string, Decision>>
}
export type Decision = {
  /** The line's English name when it was decided, so that a changed recipe is noticed. */
  food?: string | undefined
  /** The share that is eaten, or the name of a rule. Salt to taste is a rule in grams a person. */
  keep?: number | string | undefined
  /** Dry, and boiled in water that is poured away or not listed. */
  boiled?: true | undefined
  /** What the whole line weighs as bought, where the amount does not say. */
  grams?: number | undefined
  /** What a gram of it weighs once cooked dry: fried, grilled or baked. On "*", the whole dish. */
  shrinks?: number | undefined
  /** The food of the table it is counted as in this recipe, where its name says too little. */
  as?: string | undefined
  /**
   * The recipe gives no amount: the fewest and the most grams that could be eaten. The dish gets a
   * percentage only if it is the same from one end to the other.
   */
  between?: [number, number] | undefined
  /** Nobody can say how much of it is eaten: the dish gets no percentage. */
  unknown?: true | undefined
  why?: string | undefined
}
export type Worked = {
  health: Health | null
  /** Why there is no percentage: the line and the reason. */
  missing: string[]
  /** The table's blanks could change the percentage. */
  unsure: boolean
  /** What one serving holds, unrounded. Nothing where there is no percentage. */
  serving: Record<Nutrient, number> | null
  /** In grams, as eaten, for the whole recipe. */
  grams: number
  /** Of the weight, counted as a similar food. */
  similar: number
}
/** A line of a recipe, ready to be weighed. */
type Entry = {
  key: string
  name: string
  /** The foods it is made of, in shares. Empty where it brings nothing; null where nobody knows it. */
  made: [Food, number][] | null
  /** The grams of it that are eaten, as this food, going by the recipe's amount. */
  weigh: ((food: Food) => number | null) | null
}
type Settled = { pile: Pile; missing: string[]; similar: number; open: string[] }
/** Puts the lines on one pile, as they are eaten. `most` says which end an open line is taken at. */
function settle(
  entries: Entry[],
  decided: Record<string, Decision>,
  book: Pick<MenuBook, 'rules' | 'foods'>,
  people: number | null,
  most: (key: string) => boolean,
): Settled {
  const onto = pile()
  const missing: string[] = []
  const open: string[] = []
  let similar = 0
  if (decided['*']?.unknown) missing.push(decided['*'].why ?? 'unknown')
  for (const { key, name, made: listed, weigh } of entries) {
    const said = decided[key]
    const swapped = said?.as ? book.foods[said.as] : undefined
    const made = swapped ? ([[swapped, 1]] as [Food, number][]) : said?.as ? null : listed
    if (said?.food !== undefined && said.food !== name)
      missing.push(`${name}: the recipe changed since it was decided`)
    if (said?.unknown) {
      missing.push(`${name}: ${said.why ?? 'unknown'}`)
      continue
    }
    if (!made) {
      if (said?.keep !== 0) missing.push(`${name}: not in the list of foods`)
      continue
    }
    const rule = typeof said?.keep === 'string' ? book.rules[said.keep] : undefined
    if (typeof said?.keep === 'string' && rule === undefined) {
      missing.push(`${name}: no rule ${said.keep}`)
      continue
    }
    const perPerson = said?.keep === 'tasteSalt'
    if (perPerson && people === null) {
      missing.push(`${name}: to taste, and nobody says how many it feeds`)
      continue
    }
    const keep = perPerson ? 1 : (rule ?? (said?.keep as number | undefined) ?? 1)
    if (said?.between && made.length) open.push(key)
    for (const [food, share] of made) {
      const whole = perPerson
        ? (rule ?? 0) * (people ?? 0)
        : said?.between
          ? said.between[most(key) ? 1 : 0]
          : said?.grams !== undefined
            ? said.grams * (food.edible ?? 1)
            : (weigh?.(food) ?? null)
      if (whole === null) {
        if (said?.keep !== 0) missing.push(`${name}: ${weigh ? 'no weight for its unit' : 'no amount'}`)
        continue
      }
      const grams = whole * share * keep
      heap(onto, food, grams)
      if (food.similar) similar += grams
      if (said?.shrinks !== undefined) {
        const lost = grams * (1 - said.shrinks)
        onto.grams -= lost
        if (food.produce) onto.produce[food.produce] -= lost
      }
      if (said?.boiled && food.swells) {
        // Boiled pulses count at the weight they are eaten at, not double as dry ones do.
        const water = grams * (food.swells - 1)
        onto.grams += water
        if (food.produce === 'dried') {
          onto.produce.dried -= grams
          onto.produce.fresh += grams + water
        }
      }
    }
  }
  const dried = decided['*']?.shrinks ?? 1
  onto.grams *= dried
  onto.produce.fresh *= dried
  onto.produce.dried *= dried
  return { pile: onto, missing, similar: similar * dried, open }
}
/** More open lines than this and the dish is called unknown without trying every end. */
const OPEN = 8
/**
 * Weighs a recipe at every end of its open lines. What 100 g holds rises or falls steadily with
 * each open line, so its extremes are at the ends: if no single point moves between them, the
 * percentage is the same whatever the amounts were.
 */
function weighed(
  entries: Entry[],
  decided: Record<string, Decision>,
  book: Pick<MenuBook, 'rules' | 'foods'>,
  people: number | null,
) {
  const least = settle(entries, decided, book, people, () => false)
  const { open, missing } = least
  if (missing.length || !open.length || !(least.pile.grams > 0))
    return { ...least, steady: true, span: null, lowest: null }
  if (open.length > OPEN) return { ...least, steady: false, span: null, lowest: null }
  const ends = Array.from({ length: 2 ** open.length }, (_, mask) =>
    settle(entries, decided, book, people, (key) => ((mask >> open.indexOf(key)) & 1) === 1),
  )
  const parts = ends.map(({ pile: one }) => partsOf(per100(one), produceOf(one)))
  const names = Object.keys(parts[0] ?? {}) as (keyof (typeof parts)[number])[]
  const steady = names.every((name) => parts.every((one) => one[name] === parts[0]?.[name]))
  const scores = ends.map(({ pile: one }) => healthOf(per100(one), produceOf(one)).score)
  const span = [Math.min(...scores), Math.max(...scores)] as const
  return { ...least, steady, span, lowest: ends[scores.indexOf(span[0])]?.pile ?? null }
}
/**
 * A priced recipe whose two ends lie at most this many percentage points apart is shown at the
 * lower one: the percentage is an estimate anyway, and the lower end never flatters the dish.
 * Further apart than this, nobody can say and there is none. Decided by the coordinating session
 * on 29 December 2026; open for Codex to confirm (review request, section 56).
 */
export const CLOSE = 6
const UNSTEADY = 'no amount, and the percentage depends on how much it is'
const told = (entries: Entry[], open: string[]) =>
  entries.filter(({ key }) => open.includes(key)).map(({ name }) => `${name}: ${UNSTEADY}`)

/** A menu recipe on one pile, as it is eaten. Every doubt is named in `missing`. */
export function draftPile(draft: Draft, book: MenuBook) {
  const entries = draft.parts.flatMap((part, p) =>
    part.lines.map((line, l): Entry => {
      const names = book.names[line.food.en]
      const weight = line.also && ['g', 'kg'].includes(line.also.unit) ? line.also : line.amount
      const made = names && Object.entries(names).map(([id, share]) => [book.foods[id], share] as const)
      return {
        key: `${p}.${l}`,
        name: line.food.en,
        made: made?.every((one): one is [Food, number] => one[0] !== undefined) ? made : null,
        weigh: weight && ((food) => eaten({ ingredientId: line.food.en, amount: weight }, food, {})),
      }
    }),
  )
  const found = weighed(entries, book.lines[draft.id] ?? {}, book, draft.serves)
  const missing = found.steady ? found.missing : [...found.missing, ...told(entries, found.open)]
  return { pile: found.pile, missing, similar: found.similar, open: found.open }
}
/** How healthy a menu recipe is, and what a serving holds. Cooking for more people changes nothing. */
export function draftHealth(draft: Draft, book: MenuBook): Worked {
  const { pile: onto, missing, similar, open } = draftPile(draft, book)
  const found = missing.length ? null : pileHealth(onto)
  const share = (name: Nutrient) => onto.totals[name] / draft.serves
  return {
    health: found?.health ?? null,
    missing,
    unsure: found?.unsure ?? false,
    // With an open line the percentage is sure and the serving is not.
    serving:
      found && !open.length
        ? {
            ...{
              energy: share('energy'),
              protein: share('protein'),
              carbs: share('carbs'),
              fat: share('fat'),
            },
            ...{
              saturated: share('saturated'),
              fibre: share('fibre'),
              sugar: share('sugar'),
              sodium: share('sodium'),
            },
          }
        : null,
    grams: onto.grams,
    similar: onto.grams ? similar / onto.grams : 0,
  }
}
/** A serving as a page shows it, rounded the way food labels round. */
export function stated(serving: Record<Nutrient, number>): Required<Stated> {
  const of = (name: Nutrient) => round(name, serving[name])
  return {
    ...{ energy: of('energy'), protein: of('protein'), carbs: of('carbs'), fat: of('fat') },
    ...{ saturated: of('saturated'), fibre: of('fibre'), sugar: of('sugar'), sodium: of('sodium') },
  }
}
/**
 * How healthy a priced recipe is, with the reasons where nobody can say. The foods are those of the
 * serving the page shows (content/nutrition.json); the menu's file adds what was decided about each
 * line and the foods that table lacks. `people` is how many it feeds, for salt to taste. Where a
 * line without an amount could change the percentage, `span` says what it is at the two ends: at
 * most `CLOSE` apart the lower end is the percentage, further apart there is none.
 */
export function recipeHealth(
  recipe: Recipe,
  book: FoodBook,
  sizes: Sizes,
  menu: Pick<MenuBook, 'rules' | 'foods' | 'priced'> | null,
  people: number | null,
): { health: Health | null; missing: string[]; span: readonly [number, number] | null } {
  const entries = recipe.ingredients.map((line): Entry => {
    const id = book.instead[recipe.id]?.[line.ingredientId] ?? line.ingredientId
    const food = book.foods[id]
    return {
      key: line.id,
      name: line.name.en,
      made: food ? [[food, 1]] : book.nothing.includes(id) ? [] : null,
      weigh: line.amount && ((one) => eaten(line, one, sizes)),
    }
  })
  const decided = menu?.priced[recipe.id] ?? {}
  const found = weighed(entries, decided, menu ?? { rules: {}, foods: {} }, recipe.servings ?? people)
  const span = found.steady ? null : found.span
  if (span && found.lowest && span[1] - span[0] <= CLOSE)
    return { health: pileHealth(found.lowest)?.health ?? null, missing: [], span }
  const missing = found.steady ? found.missing : [...found.missing, ...told(entries, found.open)]
  const health = missing.length ? null : (pileHealth(found.pile)?.health ?? null)
  // The span is what the percentage is at the ends of the open lines, for whoever reviews it.
  return { health, missing, span }
}
