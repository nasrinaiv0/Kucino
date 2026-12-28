/**
 * The glass itself, drawn by the graphics chip (WebGL 2). A part of the page is softened once,
 * when it arrives. A frame then only lays the one or two behind the glass side by side, at the
 * size of the page, and looks at them through the curve of curve.ts, at the size of the screen.
 */
import type { Box } from './behind.ts'
import { pane } from './bend.ts'

/** Parts reach over each other by this much, or their edges would show once they are soft. */
export const LAP = 8
/** So long the programs may take, in ms, where the browser does not say when they are done. */
const MAKING = 150
/** Parts that are given back are kept for the next, up to this many. */
const SPARE = 6

const PLACE = `#version 300 es
uniform vec4 to, from; uniform float up; out vec2 uv;
void main() {
  vec2 corner = vec2(gl_VertexID & 1, gl_VertexID >> 1);
  uv = from.xy + corner * from.zw;
  vec2 at = (to.xy + corner * to.zw) * 2. - 1.;
  gl_Position = vec4(at.x, at.y * up, 0, 1);
}`
const HEAD = `#version 300 es
precision highp float; uniform sampler2D map; in vec2 uv; out vec4 dot_;
`
/** A blur of 2 px in five looks that each take two dots at once, and how much of it bend.ts wants. */
const SOFT = pane(0).blur / 2
const SOFTEN = `${HEAD}uniform vec2 along;
void main() {
  dot_ = texture(map, uv) * .2042
    + (texture(map, uv + along * 1.4073) + texture(map, uv - along * 1.4073)) * .3040
    + (texture(map, uv + along * 3.2943) + texture(map, uv - along * 3.2943)) * .0940;
}`
/** The same colours as the CSS filters `saturate` and `brightness`, and then the veil on top. */
const GLASS = `${HEAD}
uniform vec2 size, share, light; uniform vec4 shape, veil;
const vec3 GREY = vec3(.213, .715, .072);
void main() {
  float round_ = shape.x, depth = shape.y, reach = shape.z;
  vec2 p = (uv - .5) * size, q = abs(p) - (size * .5 - round_);
  bool corner = q.x > 0. && q.y > 0.;
  float far = corner ? length(q) : max(q.x, q.y);
  float steep = clamp(1. + (far - round_) / depth, 0., 1.);
  float bent = 1. - sqrt(1. - steep * steep);
  vec2 way = corner ? q / far : q.x > q.y ? vec2(1, 0) : vec2(0, 1);
  vec2 at = p - sign(p) * way * bent * reach;
  vec3 c = texture(map, (at / size + .5) * share).rgb;
  c = clamp(mix(vec3(dot(c, GREY)), c, light.x), 0., 1.) * light.y;
  dot_ = vec4(mix(min(c, 1.), veil.rgb, veil.a), 1);
}`

type Program = { use: WebGLProgram; at: (name: string) => WebGLUniformLocation | null }
export type Look = {
  radius: number
  depth: number
  reach: number
  rich: number
  dim: number
  veil: readonly number[]
}
/** A part of the page as the glass has it, with its size in dots. */
export type Taken = { texture: WebGLTexture; w: number; h: number }
/** Such a part, and where it lies behind the glass, in shares of the glass. */
export type Laid = Taken & { stamp: number; to: Box; clip: Box }
export type Optics = ReturnType<typeof optics>

/** One canvas and what draws on it. Every piece of glass has its own: a copy of one drawing for each
    piece made the page wait 6 ms in every frame, and this 0.1 ms. */
export function optics() {
  const canvas = document.createElement('canvas')
  const gl = canvas.getContext('webgl2', {
    antialias: false,
    depth: false,
    stencil: false,
    powerPreference: 'low-power',
  })
  if (!gl) throw new Error('No WebGL 2')
  const build = (code: string): Program => {
    const program = gl.createProgram()
    for (const [kind, source] of [
      [gl.VERTEX_SHADER, PLACE],
      [gl.FRAGMENT_SHADER, code],
    ] as const) {
      const shader = gl.createShader(kind)
      if (!shader) throw new Error('No shader')
      gl.shaderSource(shader, source)
      gl.compileShader(shader)
      gl.attachShader(program, shader)
    }
    gl.linkProgram(program)
    const known = new Map<string, WebGLUniformLocation | null>()
    return {
      use: program,
      at(name) {
        if (!known.has(name)) known.set(name, gl.getUniformLocation(program, name))
        return known.get(name) ?? null
      },
    }
  }
  const [soften, glass] = [build(SOFTEN), build(GLASS)]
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
  const spare: Taken[] = []
  const desk = gl.createFramebuffer()
  /** Draws into a texture from here on, or onto the canvas. */
  const onto = (texture: WebGLTexture | null, width: number, height: number) => {
    gl.bindFramebuffer(gl.FRAMEBUFFER, texture && desk)
    if (texture) gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, texture, 0)
    gl.viewport(0, 0, width, height)
  }
  const draw = ({ at }: Program, to: Box, up: 1 | -1, from = { x: 0, y: 0, width: 1, height: 1 }) => {
    gl.uniform4f(at('to'), to.x, to.y, to.width, to.height)
    gl.uniform4f(at('from'), from.x, from.y, from.width, from.height)
    gl.uniform1f(at('up'), up)
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4)
  }
  const FULL = { x: 0, y: 0, width: 1, height: 1 }
  const rough = new Map<string, readonly [WebGLTexture, WebGLTexture]>()
  let bench = { texture: null as WebGLTexture | null, width: 0, height: 0 }
  gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA)
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true)

  return {
    canvas,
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
    /** Takes a part of the drawn page in, with the edge around it, and softens it. */
    take(source: HTMLCanvasElement, x: number, y: number, width: number, height: number): Taken {
      const [w, h] = [width + 2 * LAP, height + 2 * LAP]
      const size = `${w} ${h}`
      const [raw, half] = rough.get(size) ?? [sheet(w, h), sheet(w, h)]
      rough.set(size, [raw, half])
      const old = spare.findIndex((one) => one.w === w && one.h === h)
      const soft = (old >= 0 && spare.splice(old, 1)[0]?.texture) || sheet(w, h)
      gl.bindTexture(gl.TEXTURE_2D, raw)
      gl.pixelStorei(gl.UNPACK_SKIP_PIXELS, x)
      gl.pixelStorei(gl.UNPACK_SKIP_ROWS, y)
      gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, source)
      gl.useProgram(soften.use)
      for (const [to, from, across, down] of [
        [half, raw, 1 / w, 0],
        [soft, half, 0, 1 / h],
      ] as const) {
        onto(to, w, h)
        gl.bindTexture(gl.TEXTURE_2D, from)
        gl.uniform2f(soften.at('along'), across * SOFT, down * SOFT)
        draw(soften, FULL, 1)
      }
      return { texture: soft, w, h }
    },
    /** Gives a part back. */
    drop(taken: Taken) {
      if (spare.length < SPARE) spare.push(taken)
      else gl.deleteTexture(taken.texture)
    },
    /** Draws the glass, `width` by `height` px large. */
    piece(width: number, height: number, parts: readonly Laid[], look: Look) {
      const [w, h] = [Math.ceil(width), Math.ceil(height)]
      if (w > bench.width || h > bench.height) {
        if (bench.texture) gl.deleteTexture(bench.texture)
        const size = [Math.max(w, bench.width), Math.max(h, bench.height)] as const
        bench = { texture: sheet(...size), width: size[0], height: size[1] }
      }
      onto(bench.texture, w, h)
      gl.useProgram(soften.use)
      // Without a step to the side it only copies.
      gl.uniform2f(soften.at('along'), 0, 0)
      gl.enable(gl.BLEND)
      gl.enable(gl.SCISSOR_TEST)
      for (const { texture, w: across, h: down, to, clip } of parts) {
        const [left, top] = [Math.round(clip.x * w), Math.round(clip.y * h)]
        gl.scissor(
          left,
          top,
          Math.round((clip.x + clip.width) * w) - left,
          Math.round((clip.y + clip.height) * h) - top,
        )
        gl.bindTexture(gl.TEXTURE_2D, texture)
        const [x, y] = [LAP / across, LAP / down]
        draw(soften, to, 1, { x, y, width: 1 - 2 * x, height: 1 - 2 * y })
      }
      gl.disable(gl.SCISSOR_TEST)
      gl.disable(gl.BLEND)
      onto(null, canvas.width, canvas.height)
      gl.clearColor(0, 0, 0, 0)
      gl.clear(gl.COLOR_BUFFER_BIT)
      gl.useProgram(glass.use)
      gl.bindTexture(gl.TEXTURE_2D, bench.texture)
      gl.uniform2f(glass.at('size'), width, height)
      gl.uniform2f(glass.at('share'), w / bench.width, h / bench.height)
      gl.uniform2f(glass.at('light'), look.rich, look.dim)
      gl.uniform4f(glass.at('shape'), look.radius, look.depth, look.reach, 0)
      gl.uniform4f(
        glass.at('veil'),
        look.veil[0] ?? 0,
        look.veil[1] ?? 0,
        look.veil[2] ?? 0,
        look.veil[3] ?? 0,
      )
      draw(glass, FULL, -1)
    },
  }
}
