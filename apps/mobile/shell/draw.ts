import type { Glyph } from '../icons.ts'

const SVG = 'http://www.w3.org/2000/svg'
/** One icon as an SVG that takes the colour of the text around it. */
export function draw(glyph: Glyph, size: number) {
  const svg = document.createElementNS(SVG, 'svg')
  svg.setAttribute('viewBox', '0 0 256 256')
  svg.setAttribute('width', String(size))
  svg.setAttribute('height', String(size))
  svg.setAttribute('fill', 'currentColor')
  svg.setAttribute('focusable', 'false')
  svg.setAttribute('aria-hidden', 'true')
  for (const [d, soft] of glyph) {
    const path = document.createElementNS(SVG, 'path')
    path.setAttribute('d', d)
    if (soft) path.setAttribute('opacity', '0.2')
    svg.append(path)
  }
  return svg
}
