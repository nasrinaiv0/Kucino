import type { Glyph } from '../icons.ts'

const SVG = 'http://www.w3.org/2000/svg'
const SQUARE = { width: 24, height: 24 }
/** One icon as an SVG that takes the colour of the text around it. `size` is its height. */
export function draw(glyph: Glyph, size: number, box = SQUARE) {
  const svg = document.createElementNS(SVG, 'svg')
  svg.setAttribute('viewBox', `0 0 ${box.width} ${box.height}`)
  svg.setAttribute('width', String((size * box.width) / box.height))
  svg.setAttribute('height', String(size))
  svg.setAttribute('fill', 'currentColor')
  svg.setAttribute('focusable', 'false')
  svg.setAttribute('aria-hidden', 'true')
  const path = document.createElementNS(SVG, 'path')
  path.setAttribute('d', glyph)
  svg.append(path)
  return svg
}
