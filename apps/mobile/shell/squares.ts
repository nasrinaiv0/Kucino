/** What the drawn glass keeps of a page (tiles.ts): its layers, and the tiles each is cut into. */
import type { Box, Point } from './behind.ts'
import type { Chip, Taken } from './chip.ts'
import type { Sketch } from './sketch.ts'

/** What takes the parts in. */
export type Eye = Pick<Chip, 'take' | 'drop' | 'fine'>
export type Tile = {
  area: Box
  /** Its picture for each piece of glass, and those whose picture is still right. */
  pictures: Map<Eye, Taken & { part: Box }>
  fresh: Set<Eye>
  /** The page there as it was read. It is read once, and again when it has changed. */
  read: Sketch | null
  /** Pictures it waits for, and whether it waits for the page itself to show its own. */
  waits: string[]
  bare: boolean
  /** Counts up with every drawing. */
  stamp: number
  /** How far its row had scrolled then. */
  slid: number
}
/** A piece of glass: where it is on the screen, what draws it, and whether it is there but not seen. */
export type Glass = { box: Box; optics: Eye; hidden?: boolean }
export type Layer = {
  node: HTMLElement
  /** The part of its parent, or of the screen, that it shows itself in. */
  box: Box
  within: Layer | null
  tiles: Map<string, Tile>
  /** Where its own first dot is on the screen. */
  at: Point
}
export const blank = (area: Box): Tile => ({
  ...{ area, pictures: new Map(), fresh: new Set(), read: null },
  ...{ waits: [], bare: false, stamp: 0, slid: 0 },
})
export function forget(tile: Tile, optics: Eye) {
  const picture = tile.pictures.get(optics)
  if (picture) optics.drop(picture)
  tile.pictures.delete(optics)
  tile.fresh.delete(optics)
}
