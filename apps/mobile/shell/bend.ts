/**
 * The bend at the edge of small glass, as on iOS. The browser's own frosted glass is given the
 * shape of the piece (curve.ts), and the graphics chip bends what lies behind it while it draws
 * the page anyway. Nothing of the page is copied and nothing here runs while a finger scrolls.
 *
 * Only Chromium can do this: Android, and Chrome and Edge on a computer. Safari takes the rule and
 * draws no glass at all, so there the frosted glass stays, unless this device was asked to try the
 * glass that draws what is behind it by itself (pane.ts). The iPhone app has Apple's own.
 */
import { forget, preference, stored } from '../ui.ts'
import { type Curve, curve } from './curve.ts'
import { quiet } from './engine.ts'
import { wasSlow } from './pace.ts'
import { presence } from './presence.ts'

const SVG = 'http://www.w3.org/2000/svg'
type Size = Pick<Curve, 'width' | 'height' | 'radius'>
type Look = Pick<Curve, 'depth'> & {
  /** How far the edge looks in, in px. */
  reach: number
  blur: number
  /** How far the colours part at the edge, as a share of the reach. */
  split: number
  /** Room around it for a piece that stretches, as a share of its size. It costs, so only there. */
  spare: number
  /** Dots of the shape for each px. The page hands the shape on with every frame it scrolls: one
     dot is as cheap as frosted glass, three cost it more than twice the work. */
  fine: number
}
/** As deep and as strong for its size as React Bits' glass surface, which the owner chose. */
const DEEPEST = 20
export const pane = (thin: number): Look => ({
  depth: Math.min(DEEPEST, thin * 0.25),
  reach: Math.min(thin * 0.5, DEEPEST * 3),
  blur: 1.5,
  split: 0,
  spare: 0,
  fine: 1,
})
/** What a finger lifts off the open tab: clear, and bent so little that the edge of the bar shows
    in it as well, with a fine rainbow along it. */
export const drop = (thin: number): Look => ({
  depth: thin * 0.2,
  reach: thin * 0.09,
  blur: 0.15,
  split: 0.2,
  spare: 0.25,
  fine: 3,
})
const LOOKS = { glass: pane, lens: drop } as const
type Kind = keyof typeof LOOKS

let shelf: SVGSVGElement | undefined
const made = new Map<string, Promise<string>>()

/** Safari, and every browser on an iPhone or iPad. Not the iPhone app, which has Apple's own glass. */
function safari() {
  const { userAgent } = navigator
  return (
    /AppleWebKit\//.test(userAgent) &&
    !/Chrom(e|ium)\//.test(userAgent) &&
    !window.webkit?.messageHandlers?.glass
  )
}
/**
 * Glass in Safari is off for everybody: it costs a scroll more than twice the work, and no real
 * iPhone has shown it yet. Opening the site with `?glass=try` turns it on for this device, and
 * `?glass=off` turns it off again.
 */
const TRY = 'kucino-glass-try'
function tried() {
  const asked = new URLSearchParams(location.search).get('glass')
  if (asked === 'try') preference(TRY, '1')
  if (asked === 'off') forget(TRY)
  // Where storage is closed, it lasts as long as the address says so.
  return asked === 'try' || stored(TRY) === '1'
}
export function bends() {
  return /Chrom(e|ium)\//.test(navigator.userAgent) && !quiet() && !wasSlow()
}
function part(name: string, values: Record<string, string | number>, ...children: Element[]) {
  const node = document.createElementNS(SVG, name)
  for (const [key, value] of Object.entries(values)) node.setAttribute(key, `${value}`)
  node.append(...children)
  return node
}
/** Red, green and blue each bend a little further than the last, and are laid together again. */
const COLOURS = [
  '1 0 0 0 0  0 0 0 0 0  0 0 0 0 0',
  '0 0 0 0 0  0 1 0 0 0  0 0 0 0 0',
  '0 0 0 0 0  0 0 0 0 0  0 0 1 0 0',
]
function bending({ reach, split }: Look) {
  const by = (share: number, result: string) =>
    part('feDisplacementMap', {
      in: 'soft',
      in2: 'shape',
      // Half of it to either side of the middle grey.
      scale: reach * share * 2,
      xChannelSelector: 'R',
      yChannelSelector: 'G',
      result,
    })
  if (!split) return [by(1, 'bent')]
  const apart = COLOURS.flatMap((only, index) => [
    by(1 + (index - 1) * split, `bent${index}`),
    part('feColorMatrix', { in: `bent${index}`, values: `${only}  0 0 0 1 0`, result: `only${index}` }),
  ])
  return [
    ...apart,
    part('feBlend', { in: 'only0', in2: 'only1', mode: 'screen', result: 'two' }),
    part('feBlend', { in: 'two', in2: 'only2', mode: 'screen' }),
  ]
}
async function make(id: string, size: Size, look: Look) {
  const { width, height } = size
  const { fine } = look
  const dots = { width: width * fine, height: height * fine }
  const pen = new OffscreenCanvas(dots.width, dots.height)
  const image = new ImageData(
    curve({ ...dots, radius: size.radius * fine, depth: look.depth * fine }),
    dots.width,
    dots.height,
  )
  pen.getContext('2d')?.putImageData(image, 0, 0)
  const href = URL.createObjectURL(await pen.convertToBlob())
  const whole = { x: 0, y: 0, width, height }
  if (!shelf) {
    shelf = document.createElementNS(SVG, 'svg')
    shelf.setAttribute('class', 'bends')
    shelf.setAttribute('aria-hidden', 'true')
    document.body.append(shelf)
  }
  const map = (result: string) => part('feImage', { ...whole, href, preserveAspectRatio: 'none', result })
  // Light goes straight through where a stretched piece is larger than its shape.
  const shaped = look.spare
    ? [
        map('curve'),
        part('feFlood', { 'flood-color': '#808080', result: 'straight' }),
        part(
          'feMerge',
          { result: 'shape' },
          part('feMergeNode', { in: 'straight' }),
          part('feMergeNode', { in: 'curve' }),
        ),
      ]
    : [map('shape')]
  shelf.append(
    part(
      'filter',
      {
        x: -width * look.spare,
        y: -height * look.spare,
        width: width * (1 + 2 * look.spare),
        height: height * (1 + 2 * look.spare),
        id,
        filterUnits: 'userSpaceOnUse',
        primitiveUnits: 'userSpaceOnUse',
        'color-interpolation-filters': 'sRGB',
      },
      part('feGaussianBlur', { in: 'SourceGraphic', stdDeviation: look.blur, result: 'soft' }),
      ...shaped,
      ...bending(look),
    ),
  )
  // Without its shape the glass would be a blank for the first frames.
  const picture = new Image()
  picture.src = href
  await picture.decode()
  return `url(#${id})`
}
/** One shape for all pieces of the same size. */
function shape(surface: HTMLElement, kind: Kind) {
  const size = {
    width: surface.offsetWidth,
    height: surface.offsetHeight,
    radius: Number.parseFloat(getComputedStyle(surface).borderTopLeftRadius) || 0,
  }
  const id = `bend-${kind}-${size.width}-${size.height}-${Math.round(size.radius)}`
  const known = made.get(id) ?? make(id, size, LOOKS[kind](Math.min(size.width, size.height)))
  made.set(id, known)
  return known
}
export function bend(surface: HTMLElement, kind: Kind = 'glass') {
  if (safari() && tried() && !quiet() && !wasSlow())
    void import('./pane.ts').then(
      ({ clear, lift }) => (kind === 'glass' ? clear(surface) : lift(surface)),
      () => {},
    )
  if (!bends()) return
  let latest = ''
  const place = async (size: string) => {
    latest = size
    const shaped = await shape(surface, kind).catch(() => null)
    if (latest !== size) return
    surface.classList.toggle('bent', shaped !== null)
    if (shaped) surface.style.setProperty('--bend', shaped)
  }
  presence(surface, {
    here: (size) => void place(size),
    resized: (size) => void place(size),
    gone() {
      latest = ''
    },
  })
}
