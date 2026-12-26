import type { Amount, Locale, Recipe, Scaled, Unit } from '../contracts/cooking.ts'
import type { Draft, ServedDraft } from '../contracts/draft.ts'
import type { Local } from '../contracts/recipe.ts'

export function validPortions(recipe: Pick<Recipe, 'servings'>, portions: string) {
  if (typeof portions !== 'string') return false
  return recipe.servings === null
    ? /^(?:[1-8]|[0-7]\.5)$/.test(portions)
    : /^(?:[1-9]|1\d|2[0-4])$/.test(portions)
}
type Ratio = [bigint, bigint]
function reduce(n: bigint, d: bigint): Ratio {
  if (d === 0n) throw new RangeError('Missing denominator')
  let a = n,
    b = d
  while (b !== 0n) [a, b] = [b, a % b]
  return [n / a, d / a]
}
export function rational(value: string): Ratio {
  if (typeof value !== 'string' || !/^(?:0|[1-9]\d{0,11})(?:\.\d{1,9}|\/[1-9]\d{0,11})?$/.test(value))
    throw new RangeError('Invalid quantity')
  const [whole = '', fraction = ''] = value.split(/[./]/)
  if (value.includes('/')) return reduce(BigInt(whole), BigInt(fraction))
  return reduce(BigInt(whole + fraction), 10n ** BigInt(fraction.length))
}
const symbols: Record<string, string> = {
  '1/2': '½',
  '1/3': '⅓',
  '2/3': '⅔',
  '1/4': '¼',
  '3/4': '¾',
  '1/8': '⅛',
  '3/8': '⅜',
  '5/8': '⅝',
  '7/8': '⅞',
}
function readable(value: string) {
  const [n, d] = rational(value)
  const whole = n / d,
    remainder = n % d
  if (!remainder) return whole.toString()
  const fraction = `${remainder}/${d}`
  const symbol = symbols[fraction]
  return (whole ? whole.toString() + (symbol ? '' : ' ') : '') + (symbol ?? fraction)
}
const units: Record<Unit, [string, string, string]> = {
  piece: ['piece', 'pieces', 'piraso'],
  clove: ['clove', 'cloves', 'butil'],
  leaf: ['leaf', 'leaves', 'dahon'],
  tsp: ['tsp', 'tsp', 'kutsarita'],
  tbsp: ['tbsp', 'tbsp', 'kutsara'],
  cup: ['cup', 'cups', 'tasa'],
  ml: ['ml', 'ml', 'ml'],
  kg: ['kg', 'kg', 'kg'],
  g: ['g', 'g', 'g'],
  lb: ['lb', 'lb', 'lb'],
  head: ['head', 'heads', 'ulo'],
  pack: ['pack', 'packs', 'pakete'],
  scoop: ['scoop', 'scoops', 'sandok'],
  cube: ['cube', 'cubes', 'kubo'],
  '': ['', '', ''],
}
const italian: Record<Unit, [string, string]> = {
  piece: ['pezzo', 'pezzi'],
  clove: ['spicchio', 'spicchi'],
  leaf: ['foglia', 'foglie'],
  tsp: ['cucchiaino', 'cucchiaini'],
  tbsp: ['cucchiaio', 'cucchiai'],
  cup: ['tazza', 'tazze'],
  ml: ['ml', 'ml'],
  kg: ['kg', 'kg'],
  g: ['g', 'g'],
  lb: ['lb', 'lb'],
  head: ['testa', 'teste'],
  pack: ['confezione', 'confezioni'],
  scoop: ['pallina', 'palline'],
  cube: ['cubetto', 'cubetti'],
  '': ['', ''],
}
function measure(amount: Amount | null, locale: Locale) {
  if (!amount) return locale === 'it' ? 'Quanto basta' : locale === 'fil' ? 'Ayon sa kailangan' : 'As needed'
  const { min, max, unit } = amount
  const words = units[unit]
  const [n, d] = rational(max ?? min)
  const term =
    locale === 'fil'
      ? words[2]
      : locale === 'it'
        ? italian[unit][n <= d ? 0 : 1]
        : n <= d
          ? words[0]
          : words[1]
  return `${readable(min) + (max ? `–${readable(max)}` : '')} ${term}`.trim()
}
/** One amount for another number of portions, exact, and as it is read out. */
function scaler(recipe: Pick<Recipe, 'servings'>, portions: string, locale: Locale) {
  if (!validPortions(recipe, portions)) throw new RangeError('Invalid portions')
  const [multiplier, denominator] = rational(portions)
  function scale(value: string) {
    const [p, q] = rational(value)
    const [n, d] = reduce(p * multiplier, q * denominator * BigInt(recipe.servings ?? 1))
    return d === 1n ? n.toString() : `${n}/${d}`
  }
  return (amount: Amount | null) => {
    const scaled = amount && {
      ...{ unit: amount.unit, min: scale(amount.min) },
      ...(amount.max ? { max: scale(amount.max) } : {}),
    }
    return { scaled, measurement: measure(scaled, locale) }
  }
}
// Only the API constructs canonical quantities. Keep exact fractions in transport and storage.
export function scaleRecipe(recipe: Recipe, portions: string, locale: Locale): Scaled {
  const scaled = scaler(recipe, portions, locale)
  const lines = recipe.ingredients.map((line) => ({
    ...line,
    label: line.name[locale] ?? line.name.en,
    ...scaled(line.amount),
  }))
  return { recipe, portions, locale, lines }
}
/** The recipe of a dish from a menu, in one language and for this many people. */
export function serveDraft(draft: Draft, portions: string, locale: Locale): ServedDraft {
  const scaled = scaler({ servings: draft.serves }, portions, locale)
  const say = (text: Local) => text[locale] ?? text.en
  return {
    ...{ id: draft.id, portions, locale, serves: draft.serves, minutes: draft.minutes },
    ...{ about: say(draft.about), drink: say(draft.drink), safety: say(draft.safety) },
    parts: draft.parts.map(({ name, lines }) => ({
      name: name && say(name),
      lines: lines.map(({ food, how, amount }) => ({
        ...{ food: say(food), how: how ? say(how) : '', measurement: scaled(amount).measurement },
      })),
    })),
    steps: draft.steps.map(({ text, minutes }) => ({ text: say(text), minutes })),
  }
}
