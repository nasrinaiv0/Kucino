/** Hot dishes send vapour up. Frozen ones shed cold mist that rolls down. */
export type Air = 'hot' | 'cold'

const vertex = `#version 300 es
in vec2 at; out vec2 uv; void main(){ uv = at * .5 + .5; gl_Position = vec4(at, 0., 1.); }`
// Vapour is folded, not blurred: noise is pushed around by slower noise, and the
// folds are kept as thin bright sheets the way real steam catches light.
const fragment = `#version 300 es
precision highp float;
in vec2 uv; out vec4 color;
uniform float time, aspect, wind, burst, cold;
float hash(vec2 p){ p = fract(p * vec2(234.34, 435.35)); p += dot(p, p + 34.23); return fract(p.x * p.y); }
float noise(vec2 p){
  vec2 i = floor(p), f = fract(p); f = f * f * f * (f * (f * 6. - 15.) + 10.);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
}
float fbm(vec2 p){
  float sum = 0., part = .5;
  for (int i = 0; i < 4; i++) { sum += part * noise(p); p = mat2(1.6, 1.2, -1.2, 1.6) * p; part *= .5; }
  return sum;
}
float plume(vec2 p, float seed, float speed, float width){
  float rise = p.y;
  p.x += wind * rise * rise * .9 + (noise(vec2(rise * 1.6 - time * speed * .5, seed)) - .5) * .5 * rise;
  float reach = width * (.34 + rise * .95);
  float body = exp(-p.x * p.x / (reach * reach));
  vec2 q = vec2(p.x * 2.6, rise * 1.5 - time * speed) + seed;
  vec2 warp = vec2(fbm(q + 3.1), fbm(q + 7.7 - time * .06));
  float n = fbm(q * 1.25 + warp * 2.3);
  float sheet = pow(1. - abs(n * 2. - 1.), 5.);
  float mass = smoothstep(.36, .82, n);
  return body * (sheet * .5 + mass * .85);
}
void main(){
  vec2 p = vec2((uv.x - .5) * aspect, uv.y);
  float a;
  if (cold > .5) {
    // From the scoops, over the rim, then outwards along the table.
    float fall = 1. - uv.y;
    float spread = .2 + .36 * smoothstep(.35, .95, fall);
    p.x += wind * .4;
    vec2 q = vec2(p.x * 3. / (.6 + fall), fall * 2.1 - time * .11);
    vec2 warp = vec2(fbm(q + 1.7), fbm(q + 9.2 + time * .04));
    float n = fbm(q + warp * 2.1);
    a = 1.7 * smoothstep(.34, .8, n) * exp(-pow(p.x / spread, 2.)) * smoothstep(.04, .36, fall);
    a *= smoothstep(1., .86, fall) * (.62 + burst * .5);
  } else {
    p.y = (uv.y - .3) / .7;
    a = plume(p + vec2(.17, 0.), 2.3, .34, .2) + plume(p - vec2(.13, .02), 11.9, .41, .17)
      + plume(p - vec2(.01, -.03), 23.4, .29, .26) * .8;
    a *= smoothstep(-.12, .22, p.y) * pow(1. - smoothstep(.2, 1., p.y), 1.25);
    // Thinner right over the food, so the steam never hides it.
    a *= ( .5 + .85 * smoothstep(.12, .55, p.y) ) * ( 1. + burst );
  }
  a = 1. - exp(-a * 1.05);
  a *= smoothstep(0., .12, uv.x) * smoothstep(0., .12, 1. - uv.x);
  color = vec4(vec3(1., .985, .965) * a, a);
}`

const FRAME = 1000 / 30
/**
 * Between two frames of vapour the page is left alone for this long, so a screen of 120 frames a
 * second does not wake it for every one. On one of 60 it makes no difference that could be measured.
 */
const REST = FRAME - 7
/** Vapour has no fine edges, so a third of the screen's resolution is plenty. */
const SCALE = { full: 0.6, lite: 0.36 } as const
const STILL_TIME = 7.4
const names = ['time', 'aspect', 'wind', 'burst', 'cold'] as const

function compile(gl: WebGL2RenderingContext) {
  const program = gl.createProgram()
  for (const [type, source] of [
    [gl.VERTEX_SHADER, vertex],
    [gl.FRAGMENT_SHADER, fragment],
  ] as const) {
    const shader = gl.createShader(type)
    if (!shader) return null
    gl.shaderSource(shader, source)
    gl.compileShader(shader)
    gl.attachShader(program, shader)
    gl.deleteShader(shader)
  }
  gl.linkProgram(program)
  return program
}

export class Steam {
  readonly root = document.createElement('canvas')
  #gl: WebGL2RenderingContext | null
  #program: WebGLProgram | null
  /** Tells whether the driver is done, without waiting for it. Not every browser can. */
  #parallel: KHR_parallel_shader_compile | null
  #ready = false
  #at: Partial<Record<(typeof names)[number], WebGLUniformLocation | null>> = {}
  #air: Air
  #scale: number
  #frame = 0
  #timer = 0
  #last = 0
  #time = 3
  #wind = 0
  #gust = 0
  #burst = 0
  #running = false
  #standing = false
  constructor(air: Air, tier: keyof typeof SCALE) {
    this.#air = air
    this.#scale = SCALE[tier]
    this.root.className = 'steam'
    this.root.setAttribute('aria-hidden', 'true')
    this.#gl = this.root.getContext('webgl2', {
      antialias: false,
      depth: false,
      powerPreference: 'low-power',
    })
    const gl = this.#gl
    this.#parallel = gl?.getExtension('KHR_parallel_shader_compile') ?? null
    this.#program = gl && compile(gl)
    if (!this.#program) this.#gl = null
    this.root.addEventListener('webglcontextlost', () => this.stop())
  }
  /** False until the driver has made the shader. Asking for more than that would stop the page. */
  #made(gl: WebGL2RenderingContext) {
    const program = this.#program
    if (this.#ready || !program) return this.#ready
    if (this.#parallel && !gl.getProgramParameter(program, this.#parallel.COMPLETION_STATUS_KHR)) return false
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      this.#gl = null
      return false
    }
    gl.useProgram(program)
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer())
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW)
    gl.enableVertexAttribArray(0)
    gl.vertexAttribPointer(gl.getAttribLocation(program, 'at'), 2, gl.FLOAT, false, 0, 0)
    for (const name of names) this.#at[name] = gl.getUniformLocation(program, name)
    this.#ready = true
    return true
  }
  resize(width: number, height: number) {
    const w = Math.max(1, Math.round(width * this.#scale))
    const h = Math.max(1, Math.round(height * this.#scale))
    // Setting even the same size takes new memory and wipes the picture.
    if (this.root.width === w && this.root.height === h) return
    this.root.width = w
    this.root.height = h
    this.#gl?.viewport(0, 0, this.root.width, this.root.height)
    if (!this.#running && (this.#ready || this.#standing)) this.#draw()
  }
  /** Sideways movement of the dish, in pixels, drags the vapour behind it. */
  blow(pixels: number) {
    this.#gust = Math.max(-0.9, Math.min(0.9, this.#gust + pixels * 0.006))
  }
  puff() {
    this.#burst = 1
  }
  run(moving: boolean) {
    if (!moving) {
      this.stop()
      this.#standing = true
      this.#time = Math.max(this.#time, STILL_TIME)
      this.#draw()
      return
    }
    if (this.#running || !this.#gl) return
    this.#running = true
    this.#last = performance.now()
    this.#frame = requestAnimationFrame(this.#tick)
  }
  stop() {
    this.#running = false
    this.#standing = false
    clearTimeout(this.#timer)
    cancelAnimationFrame(this.#frame)
  }
  #next(ask: () => void, wait = REST) {
    clearTimeout(this.#timer)
    this.#timer = window.setTimeout(ask, wait)
  }
  #tick = (now: number) => {
    if (!this.#running) return
    const passed = now - this.#last
    // A page that wakes may be handed the frame it has just missed, which is too early.
    if (passed < FRAME - 2) {
      this.#frame = requestAnimationFrame(this.#tick)
      return
    }
    this.#next(() => {
      this.#frame = requestAnimationFrame(this.#tick)
    })
    this.#last = now
    const step = Math.min(passed, 100) / 1000
    this.#time += step
    this.#wind += (this.#gust - this.#wind) * Math.min(1, step * 5)
    this.#gust *= Math.exp(-step * 1.6)
    this.#burst *= Math.exp(-step * 1.1)
    this.#draw()
  }
  #draw() {
    const gl = this.#gl
    if (!gl || gl.isContextLost()) return
    if (!this.#made(gl)) {
      // Vapour that stands still is drawn once, so it has to ask again.
      if (this.#standing) this.#next(() => this.#draw())
      return
    }
    const at = this.#at
    gl.uniform1f(at.time ?? null, this.#time)
    gl.uniform1f(at.aspect ?? null, this.root.width / this.root.height)
    gl.uniform1f(at.wind ?? null, this.#wind)
    gl.uniform1f(at.burst ?? null, this.#burst)
    gl.uniform1f(at.cold ?? null, this.#air === 'cold' ? 1 : 0)
    gl.drawArrays(gl.TRIANGLES, 0, 3)
  }
  dispose() {
    this.stop()
    this.#gl?.getExtension('WEBGL_lose_context')?.loseContext()
    this.#gl = null
    this.root.remove()
  }
}
