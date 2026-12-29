/** Draws a part of the page as it was read (sketch.ts), on one piece of paper that is used again. */
import { type Box, grown } from './behind.ts'
import { LAP } from './chip.ts'
import type { Sketch } from './sketch.ts'

export function easel(page: HTMLElement) {
  const paper = document.createElement('canvas')
  // Kept beside the page's own work: it is read at once, for the graphics chip.
  const pen = paper.getContext('2d', { willReadFrequently: true })
  /** Draws these parts of one row, `fine` dots for each px, with the page's own colour under them. */
  return ({ strokes }: Sketch, parts: readonly Box[], fine: number, under: boolean) => {
    if (!pen) throw new Error('No canvas')
    const [left, top] = [Math.min(...parts.map(({ x }) => x)), Math.min(...parts.map(({ y }) => y))]
    const right = Math.max(...parts.map(({ x, width }) => x + width))
    const foot = Math.max(...parts.map(({ y, height }) => y + height))
    const [width, height] = [right - left + 2 * LAP, foot - top + 2 * LAP]
    // Setting a size also empties the paper.
    paper.width = width * fine
    paper.height = height * fine
    pen.scale(fine, fine)
    pen.translate(LAP - left, LAP - top)
    // Between two buttons there is much that no glass will show.
    pen.beginPath()
    for (const part of parts) {
      const { x, y, width, height } = grown(part, LAP, LAP)
      pen.rect(x, y, width, height)
    }
    pen.clip()
    if (under) {
      pen.fillStyle = plain(page)
      pen.fillRect(left - LAP, top - LAP, width, height)
    }
    for (const stroke of strokes) stroke(pen)
    return paper
  }
}
/** The colour a page lies on: its own, or that of the nearest thing around it that has one. */
function plain(page: HTMLElement) {
  for (let node: Element | null = page; node; node = node.parentElement) {
    const { backgroundColor } = getComputedStyle(node)
    if (backgroundColor !== 'rgba(0, 0, 0, 0)' && backgroundColor !== 'transparent') return backgroundColor
  }
  return '#fff'
}
