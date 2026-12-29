/**
 * What the drawn glass needs of the graphics chip (WebGL 2): a canvas of its own, programs, and
 * parts of the page as pictures. A part is softened once, when it arrives. For a frame only the
 * one or two behind a piece are laid side by side.
 */
import type { Box } from './behind.ts'
import { pane } from './bend.ts'
import { HEAD, PLACE, SOFTEN } from './shaders.ts'

/** Parts reach over each other by this much, or their edges would show once they are soft. */
export const LAP = 12
/** So long the programs may take, in ms, where the browser does not say when they are done. */
const MAKING = 150
/** How much of the blur in shaders.ts bend.ts wants. */
const SOFT = pane(0).blur / 2
/** Parts that are given back are kept for the next, up to this many. */
const SPARE = 6

export type Look = {
  radius: number
  depth: number
  reach: number
  rich: number
  /** Brighter first, which cuts off what is very bright, and then darker again. */
  lift: number
  dim: number
  veil: readonly number[]
}
/** A part of the page as the glass has it, with its size in dots. */
export type Taken = { texture: WebGLTexture; w: number; h: number }
/** Such a part, and where it lies behind the glass, in shares of the glass. */
export type Laid = Taken & { stamp: number; to: Box; clip: Box }
export type Pair = readonly [WebGLTexture, WebGLTexture]
export type Bench = { texture: WebGLTexture | null; width: number; height: number }
export type Chip = ReturnType<typeof chip>
export const FULL = { x: 0, y: 0, width: 1, height: 1 }

/** One canvas and what draws on it. Every piece of glass has its own: a copy of one drawing for each
    piece made the page wait 6 ms in every frame, and this 0.1 ms. `fine` is how many dots of the
    page it wants for each px. Below one, the page is softened as it comes. */
export function chip(code: string, fine: number) {
  const canvas = document.createElement('canvas')
  const gl = canvas.getContext('webgl2', {
    antialias: false,
    depth: false,
    stencil: false,
    powerPreference: 'low-power',
  })
  if (!gl) throw new Error('No WebGL 2')
  const build = (source: string) => {
    const program = gl.createProgram()
    for (const [kind, text] of [
      [gl.VERTEX_SHADER, PLACE],
      [gl.FRAGMENT_SHADER, HEAD + source],
    ] as const) {
      const shader = gl.createShader(kind)
      if (!shader) throw new Error('No shader')
      gl.shaderSource(shader, text)
      gl.compileShader(shader)
      gl.attachShader(program, shader)
    }
    gl.linkProgram(program)
    const known = new Map<string, WebGLUniformLocation | null>()
    const given = new Map<string, string>()
    return {
      use: program,
      /** Gives it values, up to four. A program keeps them, so the same ones are not sent again. */
      give(name: string, ...values: readonly number[]) {
        const now = values.join()
        if (given.get(name) === now) return
        given.set(name, now)
        const [x = 0, y = 0, z = 0, w = 0] = values
        const place = this.at(name)
        if (values.length === 1) gl.uniform1f(place, x)
        else if (values.length === 2) gl.uniform2f(place, x, y)
        else if (values.length === 3) gl.uniform3f(place, x, y, z)
        else gl.uniform4f(place, x, y, z, w)
      },
      at(name: string) {
        if (!known.has(name)) known.set(name, gl.getUniformLocation(program, name))
        return known.get(name) ?? null
      },
    }
  }
  const [soften, glass] = [build(SOFTEN), build(code)]
  // Asking whether they are done makes the page wait for it, unless the browser has this.
  const aside = gl.getExtension('KHR_parallel_shader_compile')
  const from = performance.now()
  let checked = false
  const sheet = (width: number, height: number) => {
    const texture = gl.createTexture()
    gl.bindTexture(gl.TEXTURE_2D, texture)
    gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA8, width, height)
    for (const side of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T])
      gl.texParameteri(gl.TEXTURE_2D, side, gl.CLAMP_TO_EDGE)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR)
    return texture
  }
  const desk = gl.createFramebuffer()
  /** Draws into a texture from here on, or onto the canvas. */
  const onto = (texture: WebGLTexture | null, width: number, height: number) => {
    gl.bindFramebuffer(gl.FRAMEBUFFER, texture && desk)
    if (texture) gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, texture, 0)
    gl.viewport(0, 0, width, height)
  }
  const draw = (by: typeof glass, to: Box, up: 1 | -1, of: Box = FULL) => {
    by.give('to', to.x, to.y, to.width, to.height)
    by.give('from', of.x, of.y, of.width, of.height)
    by.give('up', up)
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4)
  }
  /** Softens a picture by way of a second one into a third. Those have `each` dots for a px. */
  const softly = (raw: WebGLTexture, [half, soft]: Pair, w: number, h: number, each: number) => {
    gl.useProgram(soften.use)
    for (const [to, source, across, down] of [
      [half, raw, 1 / w, 0],
      [soft, half, 0, 1 / h],
    ] as const) {
      onto(to, w, h)
      gl.bindTexture(gl.TEXTURE_2D, source)
      soften.give('along', across * SOFT * each, down * SOFT * each)
      draw(soften, FULL, 1)
    }
  }
  const spare: Taken[] = []
  const rough = new Map<string, Pair>()
  let bench: Bench = { texture: null, width: 0, height: 0 }
  gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA)
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true)

  return {
    ...{ canvas, gl, fine, glass, sheet, softly },
    get lost() {
      return gl.isContextLost()
    },
    /** Whether the programs are made. Throws if they cannot be. */
    ready() {
      if (checked) return true
      const programs = [soften.use, glass.use]
      const done = aside
        ? programs.every((one) => gl.getProgramParameter(one, aside.COMPLETION_STATUS_KHR))
        : performance.now() - from > MAKING
      if (!done) return false
      if (!programs.every((one) => gl.getProgramParameter(one, gl.LINK_STATUS))) throw new Error('No program')
      checked = true
      return true
    },
    /** Takes a part of the drawn page in, with the edge around it. */
    take(source: HTMLCanvasElement, x: number, y: number, width: number, height: number): Taken {
      const [w, h] = [(width + 2 * LAP) * fine, (height + 2 * LAP) * fine]
      const old = spare.findIndex((one) => one.w === w && one.h === h)
      const own = (old >= 0 && spare.splice(old, 1)[0]?.texture) || sheet(w, h)
      const size = `${w} ${h}`
      const pair = fine > 1 ? null : (rough.get(size) ?? ([sheet(w, h), sheet(w, h)] as const))
      if (pair) rough.set(size, pair)
      gl.bindTexture(gl.TEXTURE_2D, pair ? pair[0] : own)
      gl.pixelStorei(gl.UNPACK_SKIP_PIXELS, x * fine)
      gl.pixelStorei(gl.UNPACK_SKIP_ROWS, y * fine)
      gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, source)
      if (pair) softly(pair[0], [pair[1], own], w, h, fine)
      return { texture: own, w, h }
    },
    /** Gives a part back. */
    drop(taken: Taken) {
      if (spare.length < SPARE) spare.push(taken)
      else gl.deleteTexture(taken.texture)
    },
    /** Lays the parts behind a piece side by side, in a picture of at least this size in dots. */
    lay(w: number, h: number, parts: readonly Laid[]): Bench {
      if (w > bench.width || h > bench.height) {
        if (bench.texture) gl.deleteTexture(bench.texture)
        const size = [Math.max(w, bench.width), Math.max(h, bench.height)] as const
        bench = { texture: sheet(...size), width: size[0], height: size[1] }
      }
      onto(bench.texture, w, h)
      gl.useProgram(soften.use)
      // Without a step to the side it only copies.
      soften.give('along', 0, 0)
      gl.enable(gl.BLEND)
      gl.enable(gl.SCISSOR_TEST)
      for (const { texture, w: across, h: down, to, clip } of parts) {
        const [left, top] = [Math.round(clip.x * w), Math.round(clip.y * h)]
        const [right, foot] = [(clip.x + clip.width) * w, (clip.y + clip.height) * h].map(Math.round)
        gl.scissor(left, top, (right ?? left) - left, (foot ?? top) - top)
        gl.bindTexture(gl.TEXTURE_2D, texture)
        const [x, y] = [(LAP * fine) / across, (LAP * fine) / down]
        draw(soften, to, 1, { x, y, width: 1 - 2 * x, height: 1 - 2 * y })
      }
      gl.disable(gl.SCISSOR_TEST)
      gl.disable(gl.BLEND)
      return bench
    },
    /** Starts the drawing on the canvas, and ends it. In between its values are given. */
    begin() {
      onto(null, canvas.width, canvas.height)
      gl.useProgram(glass.use)
      return glass
    },
    end: () => draw(glass, FULL, -1),
    /** The colours of a glass, for both kinds. */
    colours({ rich, lift, dim, veil: [red = 0, green = 0, blue = 0, opacity = 0] }: Look) {
      glass.give('light', rich, lift, dim)
      glass.give('veil', red, green, blue, opacity)
    },
  }
}
