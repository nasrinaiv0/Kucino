/**
 * Allergies, favourites and balanced macros, set by tapping pictures. Nothing changes until
 * the sheet closes, by any route, and then all of it does at once.
 */
import { ALLERGENS } from '../../../packages/contracts/nutrition.ts'
import type { RecipeCard } from '../../../packages/contracts/scene.ts'
import { FOODS } from '../../../packages/domain/foods.ts'
import { allergenName, labelNote } from '../facts/allergy.ts'
import { Check } from '../icons.ts'
import { toggle } from '../shell/toggle.ts'
import { button, el, icon, picture, pressed, sheet, t } from '../ui.ts'
import { type Food, foodIn, liking, sameFood } from './food.ts'
import { MARKS, shownIn } from './pictures.ts'

/** Two rows of four on a phone. The rest wait behind one press. */
const FIRST = 8

export const foodTitle = () =>
  t('Allergies and favourites', 'Allergy at mga paborito', 'Allergie e preferiti')

/** A picture and its name, pressed or not. The tick says so as well as the colour. */
export function tile(name: string, art: Node | null, on: boolean, change: (on: boolean) => void) {
  const node = button(
    'tile',
    null,
    () => {
      const next = node.getAttribute('aria-pressed') !== 'true'
      pressed(node, next)
      change(next)
    },
    el('span', 'tile-art', art, el('span', 'tile-tick', icon(Check, 13))),
    el('span', 'tile-name', name),
  )
  pressed(node, on)
  return node
}
export function foodSheet(food: Food, cards: readonly RecipeCard[], change: (next: Food) => void) {
  const find = shownIn(cards)
  let draft = foodIn(food)
  const panel = sheet(foodTitle(), 'plan-sheet food-sheet', () => {
    if (!sameFood(draft, food)) change(draft)
  })
  const allergies = ALLERGENS.map((name) =>
    tile(allergenName(name), icon(MARKS[name], 30), draft.allergies.includes(name), (on) => {
      draft = {
        ...draft,
        allergies: ALLERGENS.filter((one) => (one === name ? on : draft.allergies.includes(one))),
      }
    }),
  )
  const art = (url: string | null) => (url ? picture(url) : null)
  // A dish becomes a favourite by being typed, and can be taken off here like any other.
  const offered = [...food.like.filter((id) => id.startsWith('dish_')), ...FOODS.map(({ id }) => id)]
  const favourites = offered.flatMap((id) => {
    const shown = find(id)
    if (!shown) return []
    const on = draft.like.includes(id)
    const node = tile(shown.name, art(shown.url), on, (now) => {
      draft = liking(draft, id, now, cards)
      left()
    })
    return [{ node, on }]
  })
  const extra = favourites.filter(({ on }, at) => at >= FIRST && !on).map(({ node }) => node)
  for (const node of extra) node.hidden = true
  const more = button(
    'plain tile-more',
    null,
    () => {
      for (const node of extra) node.hidden = false
      more.remove()
      extra[0]?.focus({ preventScroll: true })
    },
    t('More', 'Higit pa', 'Altro'),
  )
  /** What is left out for any other reason. Pressing one again brings it back. */
  const out = el('section', 'food-out')
  const kept = [...food.avoid]
  function left() {
    const tiles = kept.flatMap((id) => {
      const shown = find(id)
      if (!shown) return []
      return tile(shown.name, art(shown.url), draft.avoid.includes(id), (on) => {
        draft = { ...draft, avoid: kept.filter((one) => (one === id ? on : draft.avoid.includes(one))) }
      })
    })
    out.hidden = !tiles.length
    out.replaceChildren(el('h3', '', t('Left out', 'Inalis', 'Esclusi')), el('div', 'tiles', ...tiles))
  }
  left()
  const group = (name: string, tiles: HTMLElement[], kind = '') => {
    const row = el('div', `tiles ${kind}`, ...tiles)
    row.setAttribute('role', 'group')
    row.setAttribute('aria-label', name)
    return [el('h3', '', name), row]
  }
  panel.body.append(
    ...group(t('Allergies', 'Mga allergy', 'Allergie'), allergies, 'allergies'),
    el('p', 'quiet', labelNote()),
    ...group(
      t('Favourites', 'Mga paborito', 'Preferiti'),
      favourites.map(({ node }) => node),
    ),
    ...(extra.length ? [more] : []),
    out,
    toggle(
      draft.balance,
      (on) => {
        draft = { ...draft, balance: on }
      },
      balanceName(),
    ),
    el(
      'p',
      'quiet',
      t(
        'An estimate for adults. Not medical advice.',
        'Tantiya para sa matatanda. Hindi ito payong medikal.',
        'Una stima per adulti. Non è un consiglio medico.',
      ),
    ),
    button('primary', null, panel.close, t('Done', 'Tapos', 'Fatto')),
  )
}
export const balanceName = () => t('Balanced macros', 'Balanseng macros', 'Macro equilibrati')
