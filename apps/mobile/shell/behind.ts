/**
 * The arithmetic of what lies behind a piece of glass, for the browsers that cannot bend the page
 * themselves (pane.ts). Nothing here knows the page: only boxes, in px, and the words of CSS.
 */
import { channels } from './colour.ts'

export type Box = { x: number; y: number; width: number; height: number }
export type Point = { x: number; y: number }

export const meet = (a: Box, b: Box) =>
  a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height
export const grown = ({ x, y, width, height }: Box, across: number, down: number): Box => ({
  x: x - across,
  y: y - down,
  width: width + 2 * across,
  height: height + 2 * down,
})
export const moved = (box: Box, { x, y }: Point): Box => ({ ...box, x: box.x + x, y: box.y + y })
/** What two boxes share, or null. */
export function shared(a: Box, b: Box): Box | null {
  if (!meet(a, b)) return null
  const [x, y] = [Math.max(a.x, b.x), Math.max(a.y, b.y)]
  return {
    x,
    y,
    width: Math.min(a.x + a.width, b.x + b.width) - x,
    height: Math.min(a.y + a.height, b.y + b.height) - y,
  }
}
/** How far two boxes are apart up and down, and sideways where that is more. */
export const apart = (a: Box, b: Box) =>
  Math.max(b.y - a.y - a.height, a.y - b.y - b.height, b.x - a.x - a.width, a.x - b.x - b.width, 0)

/** The page is copied in squares of this size, in px. */
export const TILE = 256
/** The squares that cover an area. One can lie left of or above the page: it is then plain. */
export function tilesOver({ x, y, width, height }: Box): Box[] {
  const tiles: Box[] = []
  for (let row = Math.floor(y / TILE); row * TILE < y + height; row++)
    for (let column = Math.floor(x / TILE); column * TILE < x + width; column++)
      tiles.push({ x: column * TILE, y: row * TILE, width: TILE, height: TILE })
  return tiles
}

/** A length of CSS: a share of `whole`, or px. */
function length(text: string | undefined, whole: number) {
  const value = Number.parseFloat(text ?? '')
  if (!Number.isFinite(value)) return null
  return text?.endsWith('%') ? (value / 100) * whole : value
}
/** Where a picture lies for `object-fit` and `object-position`. It may reach past its box. */
export function fitted(
  box: Box,
  natural: { width: number; height: number },
  fit: string,
  position: string,
): Box {
  const across = box.width / natural.width
  const down = box.height / natural.height
  const scale =
    fit === 'cover'
      ? Math.max(across, down)
      : fit === 'contain'
        ? Math.min(across, down)
        : fit === 'scale-down'
          ? Math.min(across, down, 1)
          : 1
  const { width, height } =
    fit === 'fill' ? box : { width: natural.width * scale, height: natural.height * scale }
  return { ...placed(box, { width, height }, position), width, height }
}
function placed(box: Box, size: { width: number; height: number }, position: string): Point {
  const [left, top] = position.split(' ')
  return {
    x: box.x + (length(left, box.width - size.width) ?? 0),
    y: box.y + (length(top, box.height - size.height) ?? 0),
  }
}
/** The part of a box that a background covers, for its size and position. */
export function laid(box: Box, size: string, position: string): Box {
  const [across, down] = size.split(' ')
  const width = length(across, box.width) ?? box.width
  const height = length(down, box.height) ?? box.height
  return { ...placed(box, { width, height }, position), width, height }
}

/** Divides a list of CSS at its own commas, not at those inside brackets. */
export function listed(css: string) {
  const parts: string[] = []
  let deep = 0
  let from = 0
  for (const [at, sign] of [...css].entries()) {
    if (sign === '(') deep++
    else if (sign === ')') deep--
    else if (sign === ',' && !deep) {
      parts.push(css.slice(from, at).trim())
      from = at + 1
    }
  }
  return [...parts, css.slice(from).trim()]
}
export type Fade = { turn: number; stops: { at: number; colour: number[] }[] }
const TURNS: Readonly<Record<string, number>> = {
  'to top': 0,
  'to right': 90,
  'to bottom': 180,
  'to left': 270,
}
/** Reads a `linear-gradient` as the browser reports it. Null for any other picture. */
export function fade(css: string): Fade | null {
  const inside = /^linear-gradient\((.*)\)$/s.exec(css)?.[1]
  if (inside === undefined) return null
  const parts = listed(inside)
  const first = parts[0] ?? ''
  const turn = TURNS[first] ?? (/^-?[\d.]+deg$/.test(first) ? Number.parseFloat(first) : null)
  if (turn !== null) parts.shift()
  const stops = parts.map((part, index) => {
    const at = /\s(-?[\d.]+)%$/.exec(part)
    return {
      at: at ? Number(at[1]) / 100 : index / Math.max(1, parts.length - 1),
      colour: channels(at ? part.slice(0, at.index) : part),
      plain: /^(rgba?|color)\([^()]*\)$/.test(at ? part.slice(0, at.index) : part),
    }
  })
  if (stops.length < 2 || stops.some(({ plain, at }) => !plain || at < 0 || at > 1)) return null
  // CSS fades to a clear colour without darkening. A canvas would pass through black, so a clear
  // stop takes the colour beside it.
  const clear = stops.map(({ at, colour }, index) => {
    if (colour[3] !== 0) return { at, colour }
    const beside = [stops[index - 1], stops[index + 1]].find((stop) => stop && stop.colour[3] !== 0)
    return { at, colour: [...(beside?.colour ?? colour).slice(0, 3), 0] }
  })
  return { turn: turn ?? 180, stops: clear }
}
/** Where the line of a gradient starts and ends in a box, as CSS has it. */
export function line({ x, y, width, height }: Box, turn: number): [number, number, number, number] {
  const angle = (turn * Math.PI) / 180
  const [across, down] = [Math.sin(angle), -Math.cos(angle)]
  const half = (Math.abs(width * across) + Math.abs(height * down)) / 2
  const [middle, centre] = [x + width / 2, y + height / 2]
  return [middle - across * half, centre - down * half, middle + across * half, centre + down * half]
}
