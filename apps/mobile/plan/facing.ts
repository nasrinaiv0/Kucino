/** What the dish in front has of this person's own wishes: their favourites, and its macros. */
import { MACROS, type Macro, type Macros } from '../../../packages/contracts/nutrition.ts'
import type { Dish } from '../../../packages/contracts/plan.ts'
import { ChartPie, Heart } from '../icons.ts'
import { el, fill, icon, inSentence, t, writing } from '../ui.ts'
import type { Find } from './pictures.ts'
import { listed } from './words.ts'

export function macroName(name: Macro) {
  switch (name) {
    case 'protein':
      return t('Protein', 'Protina', 'Proteine')
    case 'carbs':
      return t('Carbs', 'Carbs', 'Carboidrati')
    default:
      return t('Fat', 'Taba', 'Grassi')
  }
}
/** An answer kept by an older version of the app has no favourites in it. */
export function likedLine({ liked = [] }: Partial<Pick<Dish, 'liked'>>, find: Find) {
  if (!liked.length) return null
  // The dish itself is a favourite. Its name is in view, so it is not said again.
  const whole = liked.some((id) => id.startsWith('dish_'))
  const foods = liked.flatMap((id) => (id.startsWith('dish_') ? [] : (find(id)?.name ?? []))).map(inSentence)
  const text =
    whole || !foods.length
      ? t('One of your favourites', 'Isa sa mga paborito mo', 'Uno dei tuoi preferiti')
      : fill(t('You like {foods}', 'Gusto mo ang {foods}', 'Ti piace: {foods}'), { foods: listed(foods) })
  return el('p', 'plan-liked', icon(Heart, 16), el('span', '', text))
}
function verdict({ state, low, high }: Macros) {
  if (state === 'balanced')
    return t('Balanced, we think', 'Balanse, sa tantiya namin', 'Equilibrato, secondo noi')
  if (state === 'partly')
    return t('Some food is not counted', 'May pagkaing hindi nabilang', 'Qualcosa non è stato contato')
  const named = (names: Macro[]) => ({ macros: listed(names.map((name) => inSentence(macroName(name)))) })
  const parts = [
    low.length && fill(t('Low in {macros}', 'Kulang sa {macros}', 'Pochi: {macros}'), named(low)),
    high.length && fill(t('High in {macros}', 'Mataas sa {macros}', 'Molti: {macros}'), named(high)),
  ].filter((part) => typeof part === 'string')
  return parts.map((part, at) => (at ? inSentence(part) : part)).join(', ')
}
/** The figures are the server's. `day`: one serving of every dish of the day, taken together. */
export function macroLines(macros: Macros | null, day: boolean) {
  if (!macros)
    return el(
      'p',
      'quiet',
      t('We do not know the macros yet', 'Hindi pa namin alam ang macros', 'Non conosciamo ancora i macro'),
    )
  const grams = new Intl.NumberFormat(writing, { style: 'unit', unit: 'gram' })
  const line = verdict(macros)
  const whole = fill(t('For the day: {line}', 'Sa buong araw: {line}', 'Per la giornata: {line}'), { line })
  const figure = (name: Macro) =>
    el(
      'div',
      '',
      el('dt', '', macroName(name)),
      el('dd', '', grams.format(macros.grams[name]) + (macros.atLeast.includes(name) ? '+' : '')),
    )
  return el(
    'div',
    'plan-macros',
    el('p', 'plan-liked', icon(ChartPie, 16), el('span', '', day ? whole : line)),
    el('dl', '', ...MACROS.map(figure)),
    el('p', 'quiet', t('For one adult, estimated', 'Para sa isang matanda, tantiya', 'Per un adulto, stima')),
  )
}
