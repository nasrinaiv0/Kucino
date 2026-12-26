/**
 * Which pictures the welcome shows. Every one is a picture the app already has: a dish's
 * photograph, its 3D still, or the stills of its raw ingredients. Nothing is made for the
 * welcome, and a shelf with few dishes, or none, still gets its words.
 */
import type { RecipeCard } from '../../../packages/contracts/scene.ts'
import type { Photo } from '../gallery/photos.ts'

export type Cast = {
  /** "The kitchen is warm": a finished dish, photographed. */
  welcome: Photo | null
  /** "Rice, garlic": two raw things, those two where the shelf has them. */
  simple: readonly string[]
  /** "Take a dish apart": one dish whole, then what it is made of. */
  whole: string | null
  parts: readonly string[]
  /** "We will plan it together": other dishes, for a table. */
  table: readonly string[]
  /** "Let us cook": the dish that was taken apart, cooked. */
  cooked: Photo | null
}
const STAPLES = ['rice', 'garlic']
const MOST_PARTS = 8
const TABLE = 3

/** The still of one raw ingredient of a dish, if it has one. */
const raw = (card: RecipeCard, ingredient: string) =>
  card.thumbnails[card.ingredients.findIndex((line) => line.ingredientId === ingredient)]?.url ?? null
/** A dish's raw stills, each ingredient once, in the order of the recipe. */
function partsOf(card: RecipeCard) {
  const ids = [...new Set(card.ingredients.map((line) => line.ingredientId))]
  return ids.flatMap((id) => raw(card, id) ?? [])
}
const staples = (card: RecipeCard) => STAPLES.filter((id) => raw(card, id)).length

export function cast(cards: readonly RecipeCard[], photos: (id: string) => readonly Photo[]): Cast {
  const stills = cards.filter((card) => card.preview)
  // The dish taken apart is the one that best shows the words: it has rice and garlic in it.
  const lead = stills.reduce<RecipeCard | null>(
    (best, card) => (!best || staples(card) > staples(best) ? card : best),
    null,
  )
  const parts = lead ? partsOf(lead).slice(0, MOST_PARTS) : []
  const named = STAPLES.flatMap((id) => cards.flatMap((card) => raw(card, id) ?? []).slice(0, 1))
  const others = cards.filter((card) => card !== lead)
  const shot = lead ? photos(lead.id) : []
  // The first picture is another dish where there is one, so no photograph is shown twice.
  const first = others.flatMap((card) => photos(card.id).slice(0, 1))[0]
  return {
    welcome: first ?? shot[1] ?? null,
    simple: named.length === STAPLES.length ? named : parts.slice(0, STAPLES.length),
    whole: lead?.preview?.url ?? null,
    parts,
    table: others.flatMap((card) => card.preview?.url ?? []).slice(0, TABLE),
    cooked: shot[0] ?? null,
  }
}
