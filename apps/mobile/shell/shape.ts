/**
 * Where the tabs stand and how many panes there is room for. It follows the room a window has,
 * and only then the maker's habit: Apple has the tabs of an iPad at the top and those of an
 * iPhone Duo at its side, below the camera; Android has a rail at the side of anything wider
 * than a phone. No screen handling here, so that the rule can be tested by itself (shell/room.ts
 * reads the window).
 */
/** `foot`: across the bottom. `rail`: at the side reading begins. `left`, `right`: at that side in every language. */
export type Bars = 'foot' | 'head' | 'rail' | 'left' | 'right'
export type Maker = 'iphone' | 'ipad' | 'other'
export type Window = { width: number; height: number; maker: Maker; told?: Bars | null }
/** The bend of a folding screen while it is partly open, in the page's own points. */
export type Fold = { x: number; y: number; width: number; height: number }

/** Android's own steps: below it a phone, from it a second column, from the last a third. */
export const MEDIUM = 600
export const EXPANDED = 840
/** A phone on its side: wide enough for a rail, too low for a bar. */
const SIDEWAYS = 560
const LOW = 500

export function barsAt({ width, height, maker, told }: Window): Bars {
  // The app around the page knows: iOS says at which edge it stands its own bars.
  if (told) return told
  if (width >= SIDEWAYS && height <= LOW) return 'rail'
  if (width < MEDIUM) return 'foot'
  // The only iPhone as wide as this is a Duo that lies open.
  if (maker === 'iphone') return width > height ? 'right' : 'foot'
  return maker === 'ipad' ? 'head' : 'rail'
}
/** Two pages side by side need this much, beside the tabs. A screen folded like a book has two sides anyway. */
export const panesAt = (width: number, height: number, fold: Fold | null) =>
  (width >= EXPANDED && height > LOW) || (fold !== null && lies(fold) === 'book') ? 2 : 1

/** Folded like a book the bend stands upright; like a laptop, on a table, it lies. */
export const lies = ({ width, height }: Fold) => (height > width ? 'book' : 'table')

const NUMBER = /^-?\d{1,5}(?:\.\d{1,2})?$/
/** `x,y,width,height` as the app says it, or nothing. */
export function readFold(text: string): Fold | null {
  const parts = text.split(',')
  if (parts.length !== 4 || !parts.every((part) => NUMBER.test(part))) return null
  const [x = 0, y = 0, width = 0, height = 0] = parts.map(Number)
  return width >= 0 && height >= 0 && width + height > 0 ? { x, y, width, height } : null
}
const BARS: readonly string[] = ['foot', 'head', 'rail', 'left', 'right'] satisfies Bars[]
export const isBars = (text: string): text is Bars => BARS.includes(text)
