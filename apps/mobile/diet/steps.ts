/** The three questions. Each fills its own part of the draft and says when it is answered. */
import { ALLERGENS, type Allergen } from '../../../packages/contracts/nutrition.ts'
import { DIETS, type Diet, suits } from '../../../packages/domain/diet.ts'
import { allergenName, labelNote } from '../facts/allergy.ts'
import { framed } from '../gallery/framed.ts'
import type { Soon } from '../menu/dishes.ts'
import { tile } from '../plan/food-sheet.ts'
import { MARKS } from '../plan/pictures.ts'
import { button, el, icon, pressed, t } from '../ui.ts'
import type { Land } from './countries.ts'
import type { Answers } from './kept.ts'
import { photoTile } from './tiles.ts'

export type Draft = Answers & { allergies: Allergen[] }
export type Question = {
  title: string
  body: HTMLElement
  /** The one button, where a tap on an answer does not go on by itself. */
  go: string | null
  /** The quiet way on: what it says and what it answers. */
  pass: { label: string; does: () => void }
}
type Set = (change: Partial<Draft>) => void

/** A dish for each way of eating. Any other that suits stands in while one is not on the menu. */
const FACES: Record<Diet, string> = {
  any: 'bibimbap',
  vegetarian: 'palak_paneer',
  halal: 'lamb_karahi',
}
/** What a way of eating is called, here and on its row in the settings. */
export function dietName(diet: Diet) {
  switch (diet) {
    case 'any':
      return t('Anything', 'Kahit ano', 'Di tutto')
    case 'vegetarian':
      return t('Vegetarian', 'Vegetarian', 'Vegetariano')
    case 'halal':
      return t('Halal', 'Halal', 'Halal')
  }
}
/** Before the first answer no tile is ticked: "Anything" is what a skip means, not what was said. */
export function eating(
  draft: Draft,
  soon: readonly Soon[],
  set: Set,
  next: () => void,
  answered: boolean,
): Question {
  const dishes = soon.filter(({ finished }) => finished)
  const tiles = DIETS.map((diet) => {
    const dish = dishes.find(({ id }) => id === FACES[diet]) ?? dishes.find((dish) => suits(dish.suits, diet))
    const photo = dish?.photos[0]
    const face = { name: dietName(diet), image: photo && framed(photo), tone: photo?.tone }
    const node = photoTile('wide', { ...face, on: answered && draft.eat === diet }, () => {
      for (const one of tiles) pressed(one, one === node)
      set({ eat: diet })
      next()
    })
    return node
  })
  return {
    title: t('How do you eat?', 'Ano ang kinakain mo?', 'Come mangi?'),
    body: el('div', 'ask-diets', ...tiles, el('p', 'quiet', kept())),
    go: null,
    pass: { label: t('Skip', 'Laktawan', 'Salta'), does: () => set({ eat: 'any' }) },
  }
}
/** Where these answers go. It is said while they are asked for, because they are about health and belief. */
const kept = () =>
  t(
    'Kept only on this device. Sent to Kucino just to make your plan, never stored there.',
    'Nasa device mo lang ito. Ipinapadala sa Kucino para lang gawin ang plano mo, at hindi iniimbak doon.',
    'Resta solo su questo dispositivo. Arriva a Kucino solo per fare il tuo piano e non viene salvato.',
  )
export function allergies(draft: Draft, set: Set): Question {
  let chosen = draft.allergies
  const tiles = ALLERGENS.map((name) =>
    tile(allergenName(name), icon(MARKS[name], 40), chosen.includes(name), (on) => {
      chosen = ALLERGENS.filter((one) => (one === name ? on : chosen.includes(one)))
      set({ allergies: chosen })
    }),
  )
  return {
    title: t('Any allergies?', 'May allergy ka ba?', 'Hai allergie?'),
    body: el(
      'div',
      'ask-allergies',
      el('div', 'tiles', ...tiles),
      el('p', 'quiet', labelNote(), ' ', kept()),
    ),
    go: t('Next', 'Susunod', 'Avanti'),
    pass: {
      label: t('No allergies', 'Walang allergy', 'Nessuna allergia'),
      does: () => set({ allergies: [] }),
    },
  }
}
/** Six rows of two on a phone. The rest wait behind one press. */
const FIRST = 12
export function countries(
  draft: Draft,
  lands: readonly Land[],
  origin: (country: string) => string,
  set: Set,
  go: string,
): Question {
  // A country with nothing left to show this person is let go of.
  let chosen = draft.countries.filter((one) => lands.some(({ country }) => country === one))
  set({ countries: chosen })
  const tiles = lands.map(({ country, image, tone }, at) => {
    const on = chosen.includes(country)
    const node = photoTile('', { name: origin(country), image, tone, on }, (now) => {
      pressed(node, now)
      chosen = now ? [...chosen, country] : chosen.filter((one) => one !== country)
      set({ countries: chosen })
    })
    node.hidden = at >= FIRST && !on
    return node
  })
  const rest = tiles.filter(({ hidden }) => hidden)
  const more = button(
    'plain ask-more',
    null,
    () => {
      for (const node of rest) node.hidden = false
      more.remove()
      rest[0]?.focus({ preventScroll: true })
    },
    t('More', 'Higit pa', 'Altro'),
  )
  return {
    title: t('Which food do you love?', 'Anong pagkain ang gusto mo?', 'Quali cucine ami?'),
    body: el('div', '', el('div', 'ask-countries', ...tiles), rest.length > 0 && more),
    go,
    pass: {
      label: t('All countries', 'Lahat ng bansa', 'Tutti i paesi'),
      does: () => set({ countries: [] }),
    },
  }
}
