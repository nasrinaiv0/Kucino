import type { Amount, Locale } from '../contracts/cooking.ts'

/** What a kitchen scale and a measuring spoon can show: nobody weighs 91/40 kg or cuts 5/16 of an onion. */
const FINE = 1000
const SPOONS = ['tsp', 'tbsp', 'cup']
const METRIC = ['g', 'kg', 'ml']
/** Parts a spoon or a knife can make, for a small and for a larger amount. */
const PARTS = { spoon: [8, 4], whole: [4, 2] } as const
const EASY = [1, 2, 3, 4]
type Fraction = [n: number, d: number]

const lowest = ([n, d]: Fraction): Fraction => {
  let [a, b] = [n, d]
  while (b) [a, b] = [b, a % b]
  return [n / a, d / a]
}
/** The same amount as it can be measured: exact where it is easy, else the nearest that is. */
export function handy([n, d]: Fraction, unit: Amount['unit']): Fraction {
  const value = n / d
  if (METRIC.includes(unit)) {
    // A kilogram is told as finely as a big heap of grams.
    const step = unit === 'kg' || value < 1 ? 100 : value < 100 ? 10 : 1
    return lowest([Math.max(1, Math.round(value * step)), step])
  }
  const spoon = SPOONS.includes(unit)
  if (EASY.includes(d) || (spoon && d === 8)) return [n, d]
  if (unit === 'leaf') return [Math.max(1, Math.round(value)), 1]
  const [small, large] = PARTS[spoon ? 'spoon' : 'whole']
  const part = value < (spoon ? 1 : 2) ? small : large
  return lowest([Math.max(1, Math.round(value * part)), part])
}
/** Metric amounts read as decimals, "1.3 kg", never as fractions. */
export const decimal = (unit: Amount['unit']) => METRIC.includes(unit)
export const written = ([n, d]: Fraction, locale: Locale) =>
  String(Math.round((n / d) * FINE) / FINE).replace('.', locale === 'it' ? ',' : '.')
