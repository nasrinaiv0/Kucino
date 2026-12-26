// For people who asked for less motion nothing travels: the picture of the dish fades
// into the picture of its ingredients, and back.

const FADE_MS = 240
const timing = { duration: FADE_MS, easing: 'ease-in-out' } as const

export class Crossfade {
  readonly #surface: HTMLCanvasElement
  #held: HTMLCanvasElement | null = null
  constructor(surface: HTMLCanvasElement) {
    this.#surface = surface
  }
  get holding() {
    return !!this.#held
  }
  /** Keeps what the surface shows. It must have been drawn in this same turn, or it is blank. */
  hold() {
    this.drop()
    const { width, height } = this.#surface
    const copy = document.createElement('canvas')
    copy.width = width
    copy.height = height
    const pen = copy.getContext('2d')
    if (!pen || !width || !height) return
    pen.drawImage(this.#surface, 0, 0)
    copy.setAttribute('aria-hidden', 'true')
    Object.assign(copy.style, {
      position: 'absolute',
      inset: '0',
      width: '100%',
      height: '100%',
      pointerEvents: 'none',
    })
    this.#surface.after(copy)
    this.#held = copy
  }
  /** Call once the new picture is on the surface: the old one then fades away over it. */
  release() {
    const copy = this.#held
    if (!copy) return
    this.#held = null
    const gone = () => copy.remove()
    this.#surface.animate([{ opacity: 0 }, { opacity: 1 }], timing)
    copy.animate([{ opacity: 1 }, { opacity: 0 }], { ...timing, fill: 'forwards' }).finished.then(gone, gone)
  }
  drop() {
    this.#held?.remove()
    this.#held = null
  }
}
