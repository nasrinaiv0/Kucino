/**
 * Draws one square of the page into a small canvas: its colours, fills, pictures, marks and words,
 * in the order they lie in the page. It is what the glass of pane.ts then blurs and bends, so it
 * has to be true to colour and place, not to the last detail. What it cannot draw it reports, and
 * the glass stays frosted there.
 */
import {
  type Box,
  type Fade,
  fade,
  fitted,
  grown,
  laid,
  line,
  listed,
  meet,
  type Point,
  shared,
} from './behind.ts'
import { channels } from './colour.ts'
import type { Small } from './shrink.ts'

type Pen = CanvasRenderingContext2D
type Stroke = (pen: Pen) => void
export type Shrink = (image: HTMLImageElement, width: number, height: number) => Small
/** A part of the page as it was read, which can be drawn as often as it is needed. */
export type Sketch = {
  strokes: readonly Stroke[]
  pictures: readonly Picture[]
  /** Parts that scroll by themselves, and are drawn as pages of their own. */
  rails: readonly { node: HTMLElement; box: Box }[]
  /** Places that cannot be drawn: a dish in 3D, a film, a card that is turning. */
  blind: Box[]
  /** Cards here turn as their row is scrolled, so it is right only for where the row was. */
  turned: boolean
}
type Picture = { image: HTMLImageElement; box: Box; small: () => Small }
/** Children may stand out of their parent by this much, in px. */
const PROUD = 24
/** What is smaller than this and cannot be drawn is left out. */
const TRIFLE = 40
const LIVE = 'canvas, video, iframe, object, embed'
/** Other glass is not seen through glass, and vapour is too thin to be. */
const APART = '.material, .vapour, dialog, .sr'

const rgba = ([red = 0, green = 0, blue = 0, opacity = 1]: number[]) =>
  `rgba(${red * 255}, ${green * 255}, ${blue * 255}, ${opacity})`
/** A card that is turned away in depth still lies straight on the screen, as far as glass shows. */
const flat = (transform: string) => {
  if (transform === 'none' || transform.startsWith('matrix3d')) return true
  const [, across = 0, down = 0] = (/^matrix\((.*)\)$/.exec(transform)?.[1] ?? '0,1,1').split(',').map(Number)
  return Math.abs(across) < 0.01 && Math.abs(down) < 0.01
}
function outline({ x, y, width, height }: Box, own: CSSStyleDeclaration) {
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
function faded(pen: Pen, box: Box, mask: Fade, draw: (pen: Pen) => void) {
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
function ground(box: Box, own: CSSStyleDeclaration): Stroke[] | null {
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
function mark(svg: SVGSVGElement, box: Box): Stroke[] {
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

/** `origin` is where the page's own first dot is on the screen, `area` is measured from there. */
export function sketch(root: HTMLElement, origin: Point, area: Box, shrink: Shrink): Sketch {
  let strokes: Stroke[] = []
  let turned = false
  const pictures: Picture[] = []
  const rails: { node: HTMLElement; box: Box }[] = []
  const unknown: Box[] = []
  const near = grown(area, PROUD, PROUD)
  const range = document.createRange()
  const place = ({ left, top, width, height }: DOMRect): Box => ({
    x: left - origin.x,
    y: top - origin.y,
    width,
    height,
  })
  const blind = (box: Box) => {
    if (Math.max(box.width, box.height) > TRIFLE) unknown.push(box)
  }
  const words = (text: Text, own: CSSStyleDeclaration) => {
    const { color, direction, textTransform } = own
    const cased = (word: string) => (textTransform === 'uppercase' ? word.toUpperCase() : word)
    const font = `${own.fontStyle} ${own.fontWeight} ${own.fontSize} ${own.fontFamily}`
    const read: { word: string; box: Box }[] = []
    const write = (from: number, to: number) => {
      range.setStart(text, from)
      range.setEnd(text, to)
      const lines = range.getClientRects()
      // A long word, or a language without spaces, can run over more than one line.
      if (lines.length > 1 && to - from > 1) {
        for (let at = from; at < to; at++) write(at, at + 1)
        return
      }
      const box = lines[0] && place(lines[0])
      if (!box || !meet(box, area)) return
      read.push({ word: cased(text.data.slice(from, to)), box })
    }
    // Most words stand in one line, which is read and drawn as a whole.
    range.selectNodeContents(text)
    const [line, second] = range.getClientRects()
    if (line && !second) {
      const box = place(line)
      if (meet(box, area)) read.push({ word: cased(text.data.trim().replaceAll(/\s+/g, ' ')), box })
    } else for (const { index, 0: word } of text.data.matchAll(/\S+/g)) write(index, index + word.length)
    if (!read.length) return
    strokes.push((pen) => {
      pen.font = font
      pen.fillStyle = color
      pen.direction = direction === 'rtl' ? 'rtl' : 'ltr'
      pen.textAlign = 'left'
      const { fontBoundingBoxAscent: up, fontBoundingBoxDescent: down } = pen.measureText('x')
      for (const { word, box } of read) {
        const { width } = pen.measureText(word)
        // As long as on the page in every browser, also where the letters are set closer or wider.
        pen.save()
        pen.translate(box.x, box.y + (box.height * up) / (up + down))
        if (width) pen.scale(box.width / width, 1)
        pen.fillText(word, 0, 0)
        pen.restore()
      }
    })
  }
  const picture = (image: HTMLImageElement, box: Box, own: CSSStyleDeclaration) => {
    const { objectFit, objectPosition } = own
    const shape = outline(box, own)
    const whole = () =>
      fitted(box, { width: image.naturalWidth, height: image.naturalHeight }, objectFit, objectPosition)
    const small = () => {
      const { width, height } = whole()
      return shrink(image, width, height)
    }
    pictures.push({ image, box, small })
    strokes.push((pen) => {
      // Not there yet: the page shows what is behind it as well.
      const one = image.complete && image.naturalWidth ? small() : null
      if (!(one instanceof ImageBitmap)) return
      const { x, y, width, height } = whole()
      pen.save()
      pen.clip(shape)
      pen.drawImage(one, x, y, width, height)
      pen.restore()
    })
  }
  const walk = (node: Element) => {
    const box = place(node.getBoundingClientRect())
    const empty = !box.width || !box.height
    if ((!empty && !meet(box, near)) || node.matches(APART)) return
    const own = getComputedStyle(node)
    const { opacity, position } = own
    if (own.visibility === 'hidden' || opacity === '0' || (empty && own.display === 'none')) return
    if (position === 'sticky' || position === 'fixed') return
    if (node.matches(LIVE) || !flat(own.transform) || !/^(none|drop-shadow)/.test(own.filter))
      return blind(box)
    turned ||= own.transform.startsWith('matrix3d')
    const mask = fade(own.maskImage)
    if (!mask) return fill(node, own, box, empty)
    const around = strokes
    strokes = []
    fill(node, own, box, empty)
    const inner = strokes
    strokes = around
    strokes.push((pen) =>
      faded(pen, box, mask, (sheet) => {
        for (const stroke of inner) stroke(sheet)
      }),
    )
  }
  const fill = (node: Element, own: CSSStyleDeclaration, box: Box, empty: boolean) => {
    const { opacity, overflowX } = own
    const under = empty ? [] : ground(box, own)
    if (!under) blind(box)
    const cut = overflowX !== 'visible' && !empty && node.childElementCount > 0 ? outline(box, own) : null
    const held = cut !== null || opacity !== '1'
    if (held)
      strokes.push((pen) => {
        pen.save()
        pen.globalAlpha *= Number(opacity)
      })
    strokes.push(...(under ?? []))
    if (node instanceof SVGSVGElement) strokes.push(...mark(node, box))
    else if (node instanceof HTMLImageElement) picture(node, box, own)
    else if (node instanceof HTMLElement && overflowX !== 'visible' && scrolls(node, own))
      rails.push({ node, box })
    else {
      if (cut) strokes.push((pen) => pen.clip(cut))
      inside(node, own)
    }
    if (held) strokes.push((pen) => pen.restore())
  }
  const inside = (node: Element, own: CSSStyleDeclaration) => {
    for (const child of node.childNodes)
      if (child instanceof Element) walk(child)
      else if (child instanceof Text && child.data.trim()) words(child, own)
  }
  inside(root, getComputedStyle(root))
  return { strokes, pictures, rails, turned, blind: unknown.flatMap((box) => shared(box, area) ?? []) }
}
function scrolls(node: HTMLElement, { overflowX, overflowY }: CSSStyleDeclaration) {
  const moves = /auto|scroll/
  return (
    (moves.test(overflowX) && node.scrollWidth > node.clientWidth + 1) ||
    (moves.test(overflowY) && node.scrollHeight > node.clientHeight + 1)
  )
}
