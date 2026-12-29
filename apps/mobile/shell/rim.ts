/**
 * The edge of the drop over the tabs (drop.ts) in Safari: at its rim the page above and below the
 * bar, the bar itself and the marks bend and part in colours. Only the rim is drawn. Further in
 * the glass is clear, and what lies there is the page itself. It runs while the drop is up, and
 * what lies behind is only drawn once a finger is down.
 */
import { type Box, grown } from './behind.ts'
import { drop } from './bend.ts'
import { mark, type Pen } from './brush.ts'
import { type Chip, chip, type Laid, type Look, type Pair } from './chip.ts'
import { channels } from './colour.ts'
import { RIM } from './shaders.ts'

/** As far as the drop reaches past the bar when it is pulled. */
const ROOM = 32
/** Dots for each px: of the page behind the rim, and of the rim itself. */
const [FINE, FINEST] = [2, 2]
/** What the glass of the bar shows is soft and needs fewer. */
const SOFT = 0.5

type Told = {
  /** What lies behind it, once that is drawn. */
  behind(rim: Rim): readonly Laid[] | null
  /** The glass of the bar as it is drawn now, if it is. */
  look(): Look | undefined
  /** The finger has come down, and the rim needs what lies behind it. */
  wanted(): void
  /** Runs this, and gives the drawn glass up for good if it fails. */
  careful(work: () => void): void
}
type Parts = { bead: HTMLElement; bar: HTMLElement }
export type Rim = { box: Box; optics: Chip }
const boxOf = (node: Element): Box => {
  const { left, top, width, height } = node.getBoundingClientRect()
  return { x: left, y: top, width, height }
}

export function rim(gloss: HTMLElement, { behind, look, wanted, careful }: Told) {
  let own: Rim | undefined
  let marks: WebGLTexture | undefined
  let soft: Pair | undefined
  let whole: WebGLTexture | null = null
  let share: [number, number] = [1, 1]
  let laid = ''
  let size = ''
  let running = false
  let parts: Parts | undefined
  const up = () => parts?.bar.classList.contains('held') ?? false

  /** The marks of the bar where they lie, for the rim to bend. Only their shape counts. */
  const stamp = ({ bead, bar }: Parts, { optics: { gl, sheet }, box }: Rim) => {
    const pen: Pen | null = document.createElement('canvas').getContext('2d')
    if (!pen) return
    Object.assign(pen.canvas, { width: box.width * FINEST, height: box.height * FINEST })
    pen.scale(FINEST, FINEST)
    // The drop's own copies have their full colour, the bar's say where they are.
    const copies = bead.querySelectorAll('svg')
    for (const [index, svg] of bar.querySelectorAll('svg').entries()) {
      const { x, y, width, height } = boxOf(svg)
      const copy = copies[index]
      if (!copy) continue
      for (const stroke of mark(copy, { x: x - box.x, y: y - box.y, width, height })) stroke(pen)
    }
    if (marks) gl.deleteTexture(marks)
    marks = sheet(pen.canvas.width, pen.canvas.height)
    gl.pixelStorei(gl.UNPACK_SKIP_PIXELS, 0)
    gl.pixelStorei(gl.UNPACK_SKIP_ROWS, 0)
    gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, gl.RGBA, gl.UNSIGNED_BYTE, pen.canvas)
  }
  /** Where each mark lies in the bar, and how large the drop shows it. */
  const spots = ({ bead, bar }: Parts, { box }: Rim) => {
    const copies = bead.querySelectorAll('i')
    return [...bar.querySelectorAll('svg')].flatMap((svg, index) => {
      const { x, y, width, height } = boxOf(svg)
      const larger = Number(copies[index]?.style.getPropertyValue('--larger')) || 1
      return [x + width / 2 - box.x, y + height / 2 - box.y, larger]
    })
  }
  const hide = () => own?.optics.canvas.classList.remove('seen')
  const draw = (one: Rim, squares: readonly Laid[], tint: Look) => {
    if (!parts) return
    const { bead, bar } = parts
    const { box, optics } = one
    const { gl } = optics
    const [w, h] = [Math.round(box.width * FINE), Math.round(box.height * FINE)]
    const [wide, tall] = [bead.offsetWidth, bead.offsetHeight]
    if (size !== `${wide} ${tall}`) {
      size = `${wide} ${tall}`
      Object.assign(optics.canvas, { width: wide * FINEST, height: tall * FINEST })
    }
    // While the drop is up the page lies still, so this is done once.
    const now = squares.map(({ stamp, to }) => `${stamp} ${to.x} ${to.y}`).join()
    const bench = laid === now ? null : optics.lay(w, h, squares)
    if (bench?.texture) {
      laid = now
      whole = bench.texture
      if (soft) for (const texture of soft) gl.deleteTexture(texture)
      const few = [bench.width, bench.height].map((one) => Math.ceil((one * SOFT) / FINE))
      const [across = 1, down = 1] = few
      soft = [optics.sheet(across, down), optics.sheet(across, down)]
      optics.softly(bench.texture, soft, across, down, SOFT)
      gl.activeTexture(gl.TEXTURE1)
      gl.bindTexture(gl.TEXTURE_2D, soft[1])
      gl.activeTexture(gl.TEXTURE2)
      stamp(parts, one)
      gl.activeTexture(gl.TEXTURE0)
      share = [w / bench.width, h / bench.height]
    }
    const at = optics.begin()
    // A part that has come in since for later use would be seen instead.
    gl.bindTexture(gl.TEXTURE_2D, whole)
    for (const [unit, name] of ['map', 'soft', 'marks'].entries()) gl.uniform1i(at(name), unit)
    const [drops, bars] = [boxOf(bead), boxOf(bar)]
    const round = drop(Math.min(wide, tall))
    const middle = [drops.x + drops.width / 2 - box.x, drops.y + drops.height / 2 - box.y] as const
    const [red = 0, green = 0, blue = 0, opacity = 1] = channels(getComputedStyle(bead).color)
    const corner = Number.parseFloat(getComputedStyle(bead).borderTopLeftRadius) || 0
    gl.uniform2f(at('size'), wide, tall)
    gl.uniform2f(at('whole'), box.width, box.height)
    gl.uniform2f(at('share'), ...share)
    gl.uniform2f(at('middle'), ...middle)
    gl.uniform2f(at('lens'), round.pull, round.mist)
    gl.uniform3fv(at('spots'), spots(parts, one))
    gl.uniform2f(at('stretch'), drops.width / wide, drops.height / tall)
    gl.uniform4f(at('shape'), Math.min(corner, wide / 2, tall / 2), round.depth, round.reach, round.split)
    gl.uniform4f(
      at('bar'),
      bars.x + bars.width / 2 - box.x,
      bars.y + bars.height / 2 - box.y,
      bars.width,
      bars.height,
    )
    gl.uniform3f(at('pane'), tint.radius, tint.depth, tint.reach)
    gl.uniform4f(at('ink'), red, green, blue, opacity)
    optics.colours(tint)
    optics.end()
    optics.canvas.classList.add('seen')
  }
  const step = () => {
    running = up() && own !== undefined
    if (!running || !own) return hide()
    const [squares, tint] = [behind(own), look()]
    if (squares && tint) draw(own, squares, tint)
    else hide()
    // A finger can be down before the graphics chip is ready to draw, so it is asked for again.
    if (!squares) wanted()
    requestAnimationFrame(() => careful(step))
  }
  const watch = new MutationObserver(() => {
    if (running || !up() || !own || !parts) return
    running = true
    laid = ''
    const beside = grown(boxOf(parts.bar), ROOM, ROOM)
    own.box = { ...beside, x: Math.floor(beside.x), y: Math.floor(beside.y) }
    wanted()
    // The drop has its next frame booked before this one, so its place is read once it has moved.
    requestAnimationFrame(() => careful(step))
  })
  return {
    hide,
    /** What needs to be drawn behind it. Nothing while it is not up. */
    get glass() {
      return own && up() && own.optics.ready() ? own : null
    },
    /** Makes what draws it, at a quiet moment. */
    make() {
      if (own && !own.optics.lost) return
      own?.optics.canvas.remove()
      const bead = gloss.parentElement
      const bar = bead?.previousElementSibling
      if (!bead || !(bar instanceof HTMLElement)) return
      parts = { bead, bar }
      ;[size, marks, soft] = ['', undefined, undefined]
      own = { box: boxOf(bar), optics: chip(RIM, FINE) }
      own.optics.canvas.className = 'tab-rim'
      gloss.before(own.optics.canvas)
      watch.observe(bar, { attributeFilter: ['class'] })
    },
  }
}
