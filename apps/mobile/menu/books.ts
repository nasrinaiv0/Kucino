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
  /** The one or two countries it is called after, and the others in it. */
  called: string[]
  with: string[]
  /** The dish whose picture stands for it. */
  cover: string
}
export type Shape = { cover: string[]; regions: Region[] }

declare const __BOOKS__: Record<Book, Shape>
const none: Shape = { cover: [], regions: [] }
export const books: Record<Book, Shape> =
  typeof __BOOKS__ === 'undefined' ? { europe: none, vegetarian: none } : __BOOKS__

/** Each region has this many dishes, one after another. */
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
/** The dishes of each region of a menu, for as many regions as it has. A region can be empty. */
export function byRegion<Dish extends Placed>(dishes: readonly Dish[], book: Book, regions: number) {
  const all = inBook(dishes, book)
  return Array.from({ length: regions }, (_, region) =>
    all.filter(({ places }) => Math.ceil((places?.[book] ?? 0) / EACH) === region + 1),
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
