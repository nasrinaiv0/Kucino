/** What draws one piece of glass, at the size of the screen. */
import { chip, type Laid, type Look } from './chip.ts'
import { GLASS } from './shaders.ts'

/** Dots of the page for each px. It is softened far more than this takes from it. */
const FINE = 0.5

export type Optics = ReturnType<typeof optics>

export function optics() {
  const own = chip(GLASS, FINE)
  const { gl } = own
  return {
    ...own,
    get lost() {
      return own.lost
    },
    /** Draws the glass, `width` by `height` px large. */
    piece(width: number, height: number, parts: readonly Laid[], look: Look) {
      const [w, h] = [Math.ceil(width), Math.ceil(height)]
      const bench = own.lay(w, h, parts)
      const at = own.begin()
      gl.bindTexture(gl.TEXTURE_2D, bench.texture)
      gl.uniform2f(at('size'), width, height)
      gl.uniform2f(at('share'), w / bench.width, h / bench.height)
      gl.uniform3f(at('shape'), look.radius, look.depth, look.reach)
      own.colours(look)
      own.end()
    },
  }
}
