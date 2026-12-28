import type { Amount, Locale } from '../contracts/cooking.ts'
import type { Draft, ServedDraft } from '../contracts/draft.ts'
import type { Local } from '../contracts/recipe.ts'
import { decimal, handy, written } from './kitchen.ts'
import { shareOut } from './nutrition.ts'
import { measure, rational, scaler } from './scale.ts'

/** An amount of a menu recipe, as a scale or a spoon can measure it. */
function handled(amount: Amount | null, locale: Locale) {
  if (!amount) return measure(null, locale)
  const { unit } = amount
  const near = (value: string) => {
    const [n, d] = rational(value)
    return handy([Number(n), Number(d)], unit)
  }
  const [min, max] = [near(amount.min), amount.max && near(amount.max)]
  if (decimal(unit)) return `${written(min, locale)}${max ? `–${written(max, locale)}` : ''} ${unit}`
  return measure({ unit, min: min.join('/'), ...(max && { max: max.join('/') }) }, locale)
}
/** The recipe of a dish from a menu, in one language and for this many people. */
export function serveDraft(draft: Draft, portions: string, locale: Locale): ServedDraft {
  const scaled = scaler({ servings: draft.serves }, portions, locale)
  const say = (text: Local) => text[locale] ?? text.en
  const told = (text?: Local | null) => (text ? say(text) : null)
  const amounts = draft.nutrition
  return {
    ...{ id: draft.id, portions, locale, serves: draft.serves, minutes: draft.minutes },
    ...{ about: say(draft.about), drink: told(draft.drink), safety: say(draft.safety) },
    ...{ rest: told(draft.rest), place: told(draft.place), portion: told(draft.portion) },
    book: draft.book?.title ?? null,
    nutrition: amounts ? { amounts, shares: shareOut(amounts), source: null } : null,
    health: null,
    parts: draft.parts.map(({ name, lines }) => ({
      name: name && say(name),
      lines: lines.map(({ food, how, amount, also }) => {
        const main = handled(scaled(amount).scaled, locale)
        const measurement = also ? `${main} (${handled(scaled(also).scaled, locale)})` : main
        return { food: say(food), how: told(how) ?? '', measurement }
      }),
    })),
    steps: draft.steps.map(({ text, minutes }) => ({ text: say(text), minutes })),
  }
}
