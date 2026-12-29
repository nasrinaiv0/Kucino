/** How single things of a page are drawn on a canvas: backgrounds, marks, and what fades out. */
import { type Box, type Fade, fade, laid, line, listed } from './behind.ts'
import { channels } from './colour.ts'

export type Pen = CanvasRenderingContext2D
export type Stroke = (pen: Pen) => void

const rgba = ([red = 0, green = 0, blue = 0, opacity = 1]: number[]) =>
  `rgba(${red * 255}, ${green * 255}, ${blue * 255}, ${opacity})`
export function outline({ x, y, width, height }: Box, own: CSSStyleDeclaration) {
  const { borderTopLeftRadius, borderTopRightRadius, borderBottomRightRadius, borderBottomLeftRadius } = own
  const round = [
    borderTopLeftRadius,
    borderTopRightRadius,
    borderBottomRightRadius,
    borderBottomLeftRadius,
  ].map((corner) => {
    const radius = Number.parseFloat(corner) || 0
    return corner.endsWith('%') ? (radius / 100) * width : radius
  })
  const shape = new Path2D()
  shape.roundRect(x, y, width, height, round)
  return shape
}
function shade(pen: Pen, part: Box, { turn, stops }: Fade) {
  const paint = pen.createLinearGradient(...line(part, turn))
  for (const { at, colour } of stops) paint.addColorStop(at, rgba(colour))
  pen.fillStyle = paint
  pen.fillRect(part.x, part.y, part.width, part.height)
}
let layer: Pen | null = null
/** Draws something that fades out to one side: on paper of its own first, of which the clear part is
    then taken away. */
export function faded(pen: Pen, box: Box, mask: Fade, draw: (pen: Pen) => void) {
  layer ??= document.createElement('canvas').getContext('2d', { willReadFrequently: true })
  if (!layer) return
  Object.assign(layer.canvas, { width: pen.canvas.width, height: pen.canvas.height })
  layer.setTransform(pen.getTransform())
  layer.beginPath()
  layer.rect(box.x, box.y, box.width, box.height)
  layer.clip()
  draw(layer)
  layer.globalCompositeOperation = 'destination-in'
  shade(layer, box, mask)
  pen.save()
  pen.resetTransform()
  pen.drawImage(layer.canvas, 0, 0)
  pen.restore()
}
/** What draws the background of a box. Null when there is a picture in it that cannot be drawn. */
export function ground(box: Box, own: CSSStyleDeclaration): Stroke[] | null {
  const { backgroundColor, backgroundImage } = own
  const colour = channels(backgroundColor)
  const flat = colour[3] !== 0
  if (!flat && backgroundImage === 'none') return []
  const shape = outline(box, own)
  const strokes: Stroke[] = []
  if (flat)
    strokes.push((pen) => {
      pen.fillStyle = rgba(colour)
      pen.fill(shape)
    })
  if (backgroundImage === 'none') return strokes
  const fades = listed(backgroundImage).map(fade)
  const [sizes, places] = [listed(own.backgroundSize), listed(own.backgroundPosition)]
  // The first of them is on top.
  for (const [index, one] of [...fades.entries()].reverse()) {
    if (!one) return null
    const part = laid(box, sizes[index] ?? 'auto', places[index] ?? '0% 0%')
    strokes.push((pen) => {
      pen.save()
      pen.clip(shape)
      shade(pen, part, one)
      pen.restore()
    })
  }
  return strokes
}
export function mark(svg: SVGSVGElement, box: Box): Stroke[] {
  return [...svg.querySelectorAll('path')].flatMap((path) => {
    const matrix = path.getCTM()
    if (!matrix) return []
    const { fill, stroke, strokeWidth, opacity } = getComputedStyle(path)
    const shape = new Path2D(path.getAttribute('d') ?? '')
    return (pen: Pen) => {
      pen.save()
      pen.globalAlpha *= Number(opacity)
      pen.translate(box.x, box.y)
      pen.transform(matrix.a, matrix.b, matrix.c, matrix.d, matrix.e, matrix.f)
      if (fill !== 'none') {
        pen.fillStyle = fill
        pen.fill(shape)
      }
      if (stroke !== 'none') {
        pen.strokeStyle = stroke
        pen.lineWidth = Number.parseFloat(strokeWidth) || 1
        pen.stroke(shape)
      }
      pen.restore()
    }
  })
}
