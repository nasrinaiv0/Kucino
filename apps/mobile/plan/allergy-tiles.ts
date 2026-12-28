/** What can be tapped to say "I cannot have this": the commonest first, the rest behind one press. */
import { ALLERGENS, type Allergen } from '../../../packages/contracts/nutrition.ts'
import { allergenName, allergenWord, grains } from '../facts/allergy.ts'
import { Check, Ellipsis } from '../icons.ts'
import { button, el, icon, inSentence, pressed, t } from '../ui.ts'
import { MARKS } from './pictures.ts'

/** With the tile that brings the rest, three rows of three on the smallest phone. */
const FIRST = 8

const label = (name: string, more: string) => [
  el('span', 'tile-name', name),
  ...(more ? [' ', el('span', 'tile-small', more)] : []),
]
/** A picture and its name, pressed or not. The tick says so as well as the colour. */
export function tile(name: string, art: Node | null, on: boolean, change: (on: boolean) => void, more = '') {
  const node = button(
    'tile',
    null,
    () => {
      const next = node.getAttribute('aria-pressed') !== 'true'
      pressed(node, next)
      change(next)
    },
    el('span', 'tile-art', art, el('span', 'tile-tick', icon(Check, 13))),
    ...label(name, more),
  )
  pressed(node, on)
  return node
}
/**
 * Every allergen as a tile. One that was chosen before is never hidden, and the tile that brings
 * the others names the first of them, so nobody takes a missing one for one Kucino cannot check.
 */
export function allergyTiles(
  before: readonly Allergen[],
  size: number,
  change: (chosen: Allergen[]) => void,
): HTMLElement[] {
  let chosen = before
  const tiles = ALLERGENS.map((name, at) => {
    const on = chosen.includes(name)
    const node = tile(
      allergenWord(name),
      icon(MARKS[name], size),
      on,
      (now) => {
        chosen = ALLERGENS.filter((one) => (one === name ? now : chosen.includes(one)))
        change([...chosen])
      },
      name === 'wheat' ? grains() : '',
    )
    node.hidden = at >= FIRST && !on
    return node
  })
  const rest = tiles.filter(({ hidden }) => hidden)
  if (!rest.length) return tiles
  const next = ALLERGENS.filter((_, at) => tiles[at]?.hidden).slice(0, 2)
  const more = button(
    'tile',
    null,
    () => {
      for (const node of rest) node.hidden = false
      more.remove()
      rest[0]?.focus({ preventScroll: true })
    },
    el('span', 'tile-art', icon(Ellipsis, size)),
    ...label(
      t('More', 'Higit pa', 'Altro'),
      `${next.map((name) => inSentence(allergenName(name))).join(', ')}…`,
    ),
  )
  return [...tiles, more]
}
