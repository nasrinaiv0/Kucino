import type { Plan } from '../../../packages/contracts/plan.ts'
import { fill, t } from '../ui.ts'
import { isRecord, slugs, whole } from './checks.ts'
import { BUDGET, menuFrom, PEOPLE, type Wish } from './wish.ts'
import { peso } from './words.ts'

/** A next step Kucino offers: what it is called, and the request once it is taken. */
export type Step = {
  kind: Plan['suggestions'][number]['kind']
  label: string
  next: Wish
  /** The food a "without" step leaves out, as a sentence names it. */
  food?: string
}
/** Kinds of food a step may leave out. A kind this app has no words for is not offered. */
const FOODS: Record<string, { label: () => string; name: () => string }> = {
  pork: {
    label: () => t('Without pork', 'Walang baboy', 'Senza maiale'),
    name: () => t('pork', 'baboy', 'maiale'),
  },
  beef: {
    label: () => t('Without beef', 'Walang baka', 'Senza manzo'),
    name: () => t('beef', 'baka', 'manzo'),
  },
  chicken: {
    label: () => t('Without chicken', 'Walang manok', 'Senza pollo'),
    name: () => t('chicken', 'manok', 'pollo'),
  },
  lamb: {
    label: () => t('Without lamb', 'Walang tupa', 'Senza agnello'),
    name: () => t('lamb', 'tupa', 'agnello'),
  },
  seafood: {
    label: () => t('Without seafood', 'Walang pagkaing-dagat', 'Senza frutti di mare'),
    name: () => t('seafood', 'pagkaing-dagat', 'frutti di mare'),
  },
}
const ORDERS = {
  cheaper: { sort: 'cheapest', label: () => t('Cheaper', 'Mas mura', 'Più economico') },
  home: { sort: 'home', label: () => t('Use what I have', 'Gamitin ang mayroon ako', 'Usa quello che ho') },
  value: {
    sort: 'value',
    label: () => t('Best value', 'Pinakasulit', 'Più conveniente'),
  },
} as const

/** One step as the server sent it, checked by hand. Anything else than a step it knows is dropped. */
function read(raw: unknown, wish: Wish): Step | null {
  if (!isRecord(raw) || !isRecord(raw.change)) return null
  const { kind, change } = raw
  if (kind === 'budget') {
    const amount = isRecord(change.budget) ? change.budget.amount_minor : null
    if (!whole(amount, BUDGET.least, BUDGET.most)) return null
    const label = fill(t('Raise to {budget}', 'Itaas sa {budget}', 'Porta a {budget}'), {
      budget: peso(amount, true),
    })
    return { kind, label, next: { ...wish, budget: amount } }
  }
  if (kind === 'day') {
    const menu = menuFrom(change.menu)
    if (Object.keys(menu).length < 2) return null
    return { kind, label: t('Whole day', 'Buong araw', 'Tutta la giornata'), next: { ...wish, menu } }
  }
  if (kind === 'cheaper' || kind === 'home' || kind === 'value') {
    const { sort, label } = ORDERS[kind]
    return change.sort === sort ? { kind, label: label(), next: { ...wish, sort } } : null
  }
  if (kind === 'without') {
    const food = typeof raw.food === 'string' && Object.hasOwn(FOODS, raw.food) ? FOODS[raw.food] : undefined
    const avoid = slugs(change.avoid)
    return food && avoid.length
      ? { kind, label: food.label(), food: food.name(), next: { ...wish, avoid } }
      : null
  }
  if (kind === 'more') {
    if (!whole(change.adults, 1, PEOPLE)) return null
    const label = t('One more person', 'Isa pang tao', 'Una persona in più')
    return { kind, label, next: { ...wish, adults: change.adults } }
  }
  return null
}
/** The steps this answer offers. An answer kept from an older version has none. */
export function stepsOf(plan: Plan, wish: Wish): Step[] {
  const offered: unknown = plan.suggestions
  return Array.isArray(offered) ? offered.flatMap((raw) => read(raw, wish) ?? []) : []
}
