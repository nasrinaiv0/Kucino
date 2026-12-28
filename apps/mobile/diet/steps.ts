/** The three questions. Each fills its own part of the draft and says when it is answered. */
import type { Allergen } from '../../../packages/contracts/nutrition.ts'
import { DIETS, type Diet, suits } from '../../../packages/domain/diet.ts'
import { labelNote } from '../facts/allergy.ts'
import { framed } from '../gallery/framed.ts'
import type { Soon } from '../menu/dishes.ts'
import { allergyTiles } from '../plan/allergy-tiles.ts'
import { type Child, el, pressed, t } from '../ui.ts'
import type { Answers } from './kept.ts'
import { photoTile } from './tiles.ts'

export type Draft = Answers & { allergies: Allergen[] }
export type Question = {
  title: string
  body: HTMLElement
  /** The one button, where a tap on an answer does not go on by itself. */
  go: string | null
  /** The quiet way on: what it says and what it answers. None where leaving is the way out. */
  pass: { label: string; does: () => void } | null
}
export type Setter = (change: Partial<Draft>) => void

/** A dish for each way of eating. Any other that suits stands in while one is not on the menu. */
const FACES: Record<Diet, string> = {
  any: 'bibimbap',
  vegetarian: 'palak_paneer',
  halal: 'lamb_karahi',
}
/** What a way of eating is called, here and on its row in the settings and on "Me". */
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
  set: Setter,
  next: () => void,
  answered: boolean,
  /** What stands under the answers on a first visit: the way to the terms and the privacy policy. */
  papers: Child = null,
  /**
   * Only a first visit can skip, and that means "Anything". Asked again, a skip would throw
   * away "Halal" or "Vegetarian" for someone who only wanted to leave: the arrow does that.
   */
  first = true,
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
    body: el('div', 'ask-diets', ...tiles, el('p', 'quiet', kept()), papers),
    go: null,
    pass: first ? { label: t('Skip', 'Laktawan', 'Salta'), does: () => set({ eat: 'any' }) } : null,
  }
}
/** Where these answers go. It is said while they are asked for, because they are about health and belief. */
export const kept = () =>
  t(
    'Kept only on this device. Sent to Kucino just to make your plan, never stored there.',
    'Nasa device mo lang ito. Ipinapadala sa Kucino para lang gawin ang plano mo, at hindi iniimbak doon.',
    'Resta solo su questo dispositivo. Arriva a Kucino solo per fare il tuo piano e non viene salvato.',
  )
export function allergies(draft: Draft, set: Setter, go: string): Question {
  const tiles = allergyTiles(draft.allergies, 40, (allergies) => set({ allergies }))
  return {
    title: t('Any allergies?', 'May allergy ka ba?', 'Hai allergie?'),
    body: el(
      'div',
      'ask-allergies',
      el('div', 'tiles', ...tiles),
      el('p', 'quiet', labelNote(), ' ', kept()),
    ),
    go,
    pass: {
      label: t('No allergies', 'Walang allergy', 'Nessuna allergia'),
      does: () => set({ allergies: [] }),
    },
  }
}
