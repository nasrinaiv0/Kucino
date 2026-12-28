/**
 * The owner's menus, and how the largest is divided. Everything about them stands in
 * content/menu/menus.json. The build turns it into this shape and gives each dish its place.
 * Pure, so it can be tested without a browser.
 */
export const BOOKS = ['europe', 'vegetarian'] as const
export type Book = (typeof BOOKS)[number]
/** Where a dish stands in each menu that has it, from 1. */
export type Places = { [book in Book]?: number }
export type Region = {
  /** As it stands in the address. */
  id: string
  /** The one or two countries it is called after, and the others in it. None for a part of the
   * world, which has a name of its own (regions.ts). */
  called: string[]
  with: string[]
  /** The dish whose picture stands for it. */
  cover: string
  /** The place of its last dish. Without it, each region has as many as the others. */
  till?: number
}
export type Shape = { cover: string[]; regions: Region[] }

declare const __BOOKS__: Record<Book, Shape>
const none: Shape = { cover: [], regions: [] }
export const books: Record<Book, Shape> =
  typeof __BOOKS__ === 'undefined' ? { europe: none, vegetarian: none } : __BOOKS__

/** Each region of a menu that does not say otherwise has this many dishes, one after another. */
export const EACH = 20
/** The menu an address names. An old address without a name is the vegetarian one. */
export const bookAt = (id: string | undefined): Book => BOOKS.find((book) => book === id) ?? 'vegetarian'
export const bookPath = (book: Book, region?: string) => `#/menu/${book}${region ? `/${region}` : ''}`

type Placed = { places?: Places }
/** The dishes of a menu, in the owner's order. */
export function inBook<Dish extends Placed>(dishes: readonly Dish[], book: Book) {
  const at = ({ places }: Dish) => places?.[book] ?? 0
  return dishes.filter((dish) => at(dish) > 0).sort((one, other) => at(one) - at(other))
}
/** The dishes of each region of a menu. A region can be empty. */
export function byRegion<Dish extends Placed>(
  dishes: readonly Dish[],
  book: Book,
  regions: readonly Pick<Region, 'till'>[],
) {
  const all = inBook(dishes, book)
  const ends = regions.map(({ till }, at) => till ?? (at + 1) * EACH)
  return ends.map((end, at) =>
    all.filter(({ places }) => {
      const place = places?.[book] ?? 0
      return place > (ends[at - 1] ?? 0) && place <= end
    }),
  )
}
/** The next region that has a dish, going round after the last. Null when no other has one. */
export function nextRegion(parts: readonly (readonly unknown[])[], from: number) {
  const round = parts.map((_, step) => (from + step + 1) % parts.length)
  return round.find((index) => index !== from && parts[index]?.length) ?? null
}
/** The region an address names, or the first. */
export const regionAt = (regions: readonly Region[], id: string | undefined) =>
  Math.max(
    0,
    regions.findIndex((region) => region.id === id),
  )
