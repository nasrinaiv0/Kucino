import type { Line } from '../../../packages/contracts/cooking.ts'
import type { Macro, Nutrient, Nutrition } from '../../../packages/contracts/nutrition.ts'
import { quantityLabel } from '../amounts.ts'
import { ChevronDown } from '../icons.ts'
import { el, fill, icon, link, motion, t, writing } from '../ui.ts'

/** What is shown: energy and the macros always, the rest where somebody worked it out. */
type Shown = Omit<Nutrition, 'amounts' | 'source'> & {
  amounts: Record<'energy' | Macro, number> & Partial<Record<Nutrient, number>>
  source: Nutrition['source'] | null
  /** Whether the dish has a health ring, which is explained here. */
  scored?: boolean
}
const plain = new Intl.NumberFormat(writing)
const grams = new Intl.NumberFormat(writing, { style: 'unit', unit: 'gram' })

/** "12 g", or "12+ g" where there is more than could be counted. The unit signs are the same everywhere. */
function amount(name: Nutrient, { amounts, atLeast }: Shown) {
  const value = amounts[name] ?? 0
  const more = atLeast.includes(name) ? '+' : ''
  if (name === 'energy') return `${plain.format(value)}${more} kcal`
  if (name === 'sodium') return `${plain.format(value)}${more} mg`
  const parts = grams.formatToParts(value)
  const last = parts.findLastIndex(({ type }) => type === 'integer')
  return parts.map((part, i) => part.value + (i === last ? more : '')).join('')
}
function macro(name: Macro, label: string, made: Shown) {
  const bar = el('span', 'macro-bar', el('i'))
  bar.style.setProperty('--share', String(made.shares[name] / 100))
  bar.setAttribute('aria-hidden', 'true')
  return el('div', 'macro', el('dt', '', label), el('dd', '', amount(name, made)), bar)
}
/** The bars fill once, when they are first seen. */
function fillWhenSeen(section: HTMLElement) {
  if (!motion()) return section.classList.add('seen')
  const watch = new IntersectionObserver(
    ([entry]) => {
      if (!entry?.isIntersecting) return
      section.classList.add('seen')
      watch.disconnect()
    },
    { threshold: 0.4 },
  )
  watch.observe(section)
}
function details(made: Shown, lines: readonly (Line & { label: string })[]) {
  const names = (ids: string[]) =>
    new Intl.ListFormat(writing).format(lines.flatMap(({ id, label }) => (ids.includes(id) ? [label] : [])))
  const rows: [Nutrient, string][] = [
    ['saturated', t('Saturated fat', 'Saturated fat', 'Grassi saturi')],
    ['fibre', t('Fibre', 'Fiber', 'Fibre')],
    ['sugar', t('Sugar', 'Asukal', 'Zuccheri')],
    ['sodium', t('Sodium', 'Sodium', 'Sodio')],
  ]
  const says = [
    made.uncounted.length > 0 &&
      fill(t('Not counted: {list}.', 'Hindi binilang: {list}.', 'Non contati: {list}.'), {
        list: names(made.uncounted),
      }),
    made.similar.length > 0 &&
      fill(
        t(
          'Counted as a similar food: {list}.',
          'Binilang bilang katulad na pagkain: {list}.',
          'Contati come un alimento simile: {list}.',
        ),
        { list: names(made.similar) },
      ),
    made.estimated &&
      made.servings !== null &&
      fill(
        t(
          'The recipe does not say how many it feeds. We count {amount}.',
          'Hindi sinasabi ng resipe kung ilan ang mapapakain. Ang bilang namin ay {amount}.',
          'La ricetta non dice per quanti è. Ne contiamo {amount}.',
        ),
        { amount: quantityLabel(made.servings, String(made.servings)) },
      ),
    made.scored &&
      t(
        'The score comes from the energy, saturated fat, sugar, salt, fibre, protein and vegetables in 100 g.',
        'Galing ang iskor sa enerhiya, saturated fat, asukal, asin, fiber, protina at gulay sa 100 g.',
        'Il punteggio viene da energia, grassi saturi, zuccheri, sale, fibre, proteine e verdure in 100 g.',
      ),
    t('Not medical advice.', 'Hindi ito payong medikal.', 'Non è un consiglio medico.'),
  ]
  return el(
    'details',
    'nutrition-more',
    el('summary', '', t('More', 'Higit pa', 'Altro'), icon(ChevronDown, 16)),
    el(
      'dl',
      '',
      ...rows
        .filter(([name]) => made.amounts[name] !== undefined)
        .map(([name, label]) => el('div', '', el('dt', '', label), el('dd', '', amount(name, made)))),
    ),
    ...says.map((text) => text && el('p', 'quiet', text)),
    made.source && el('p', 'quiet', link(made.source.url, made.source.title)),
  )
}
/** Calories first, three macros under them, and the rest behind one tap. */
export function nutritionFacts(made: Shown, lines: readonly (Line & { label: string })[] = []) {
  const title = el('h2', '', t('Nutrition facts', 'Nutrisyon', 'Valori nutrizionali'))
  title.id = 'nutrition'
  // The health ring leads here (health/ring.ts).
  title.tabIndex = -1
  const section = el(
    'section',
    'nutrition',
    el('div', 'nutrition-top', title, el('span', 'quiet', quantityLabel(made.servings, '1'))),
    el('p', 'energy', amount('energy', made)),
    el(
      'dl',
      'macros',
      macro('protein', t('Protein', 'Protina', 'Proteine'), made),
      macro('carbs', t('Carbs', 'Carbs', 'Carboidrati'), made),
      macro('fat', t('Fat', 'Taba', 'Grassi'), made),
    ),
    details(made, lines),
    el(
      'p',
      'nutrition-note',
      t(
        'Estimates only. The nutrients and macros you get are not guaranteed to be the same.',
        'Tantiya lang ito. Hindi garantisadong pareho ang nutrisyon at macros na makukuha mo.',
        'Sono solo stime. I nutrienti e i macro che ottieni possono non essere gli stessi.',
      ),
    ),
  )
  section.setAttribute('aria-labelledby', title.id)
  fillWhenSeen(section)
  return section
}
