import { MEALS, type Meal, type Plan, type PlanRequest } from '../../../packages/contracts/plan.ts'
import { chosenMeat } from '../meats/choice.ts'
import { forget, language, preference, stored } from '../ui.ts'

/** What this person asked for. It stays on the device between visits. */
export type Wish = {
  /** Centavos. Nothing until a budget is named. */
  budget: number | null
  adults: number
  kids: number
  meal: Meal | 'auto'
  /** A country code, `any`, or `auto`. */
  origin: string
  avoid: string[]
  /** What is already in the kitchen. Nothing means the usual few. */
  home: string[] | null
  /** What this person pays, in centavos, where they said so. */
  prices: Record<string, number>
  menu: Partial<Record<Meal, string>>
  sort: 'value' | 'cheapest'
}
/** What the fields allow. The server has the last word on all of it. */
export const BUDGET = { least: 2_000, most: 10_000_000, step: 5_000 } as const
export const PEOPLE = 12
const KEY = 'kucino-plan'
/** Budget, household and what is avoided leave the device with the profile. */
export const forgetWish = () => forget(KEY)
// Only where the collection has dishes. Anywhere else the language's home country stands in.
const ZONES: Record<string, string> = { 'Asia/Manila': 'PH', 'Europe/Rome': 'IT', 'Europe/London': 'GB' }

export const fresh = (): Wish => ({
  budget: null,
  adults: 2,
  kids: 0,
  meal: 'auto',
  origin: 'auto',
  avoid: [],
  home: null,
  prices: {},
  menu: {},
  sort: 'value',
})
const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value)
const whole = (value: unknown, least: number, most: number): value is number =>
  typeof value === 'number' && Number.isInteger(value) && value >= least && value <= most
const slug = (value: unknown): value is string => typeof value === 'string' && /^[a-z0-9_]{1,64}$/.test(value)
const isMeal = (value: unknown): value is Meal => MEALS.some((meal) => meal === value)
const slugs = (value: unknown) => (Array.isArray(value) ? value.filter(slug) : [])

/** Reads what was kept. Anything that is not what this app wrote falls back to the default. */
export function readWish(raw: string | null = stored(KEY)): Wish {
  const base = fresh()
  let kept: unknown = null
  try {
    kept = JSON.parse(raw ?? 'null')
  } catch {
    return base
  }
  if (!isRecord(kept)) return base
  const prices = isRecord(kept.prices) ? kept.prices : {}
  const pinned = isRecord(kept.menu) ? kept.menu : {}
  const menu: Wish['menu'] = {}
  for (const meal of MEALS) {
    const id = pinned[meal]
    if (slug(id)) menu[meal] = id
  }
  const adults = whole(kept.adults, 0, PEOPLE) ? kept.adults : base.adults
  const kids = whole(kept.kids, 0, PEOPLE) ? kept.kids : base.kids
  return {
    budget: whole(kept.budget, BUDGET.least, BUDGET.most) ? kept.budget : null,
    adults: adults + kids > 0 ? adults : 1,
    kids,
    meal: isMeal(kept.meal) ? kept.meal : 'auto',
    origin:
      typeof kept.origin === 'string' && /^(auto|any|[A-Z]{2})$/.test(kept.origin) ? kept.origin : 'auto',
    avoid: slugs(kept.avoid),
    home: Array.isArray(kept.home) ? slugs(kept.home) : null,
    prices: Object.fromEntries(
      Object.entries(prices).filter(
        (entry): entry is [string, number] => slug(entry[0]) && whole(entry[1], 0, BUDGET.most),
      ),
    ),
    menu,
    sort: kept.sort === 'cheapest' ? 'cheapest' : 'value',
  }
}
export const keepWish = (wish: Wish) => preference(KEY, JSON.stringify(wish))
/** The server's reading of the request becomes what the screen shows and keeps. */
export function adopt({ request }: Plan): Wish {
  const { adults, kids, meal, origin, avoid, home, prices, menu, sort } = request
  return {
    budget: request.budget?.amount_minor ?? null,
    adults,
    kids,
    meal,
    origin,
    avoid,
    home,
    prices,
    menu,
    sort,
  }
}
/** The country the device is set to, from its time zone or language. Never a location reading. */
export function placeOf(
  zone = Intl.DateTimeFormat().resolvedOptions().timeZone,
  tongue = navigator.language,
) {
  const known = ZONES[zone]
  if (known) return known
  try {
    return new Intl.Locale(tongue).maximize().region ?? null
  } catch {
    return null
  }
}
export function asRequest(wish: Wish, text?: string): PlanRequest {
  const { budget, home, ...rest } = wish
  return {
    ...rest,
    budget: budget === null ? null : { amount_minor: budget, currency: 'PHP' },
    ...(home ? { home } : {}),
    place: placeOf(),
    hour: new Date().getHours(),
    locale: language,
    meat: chosenMeat(),
    ...(text ? { text } : {}),
  }
}
