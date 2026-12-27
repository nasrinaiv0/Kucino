import {
  AddEquation,
  CustomBlending,
  HalfFloatType,
  Mesh,
  NoBlending,
  OneFactor,
  OrthographicCamera,
  PlaneGeometry,
  Scene,
  ShaderMaterial,
  type WebGLRenderer,
  WebGLRenderTarget,
} from 'three'

/** Even counts, so the soft key light and the surrounding dome get equal shares. */
export const SAMPLES = { full: 48, lite: 24 } as const
const TRIAL = 4
const SLOWEST_SAMPLE = 45
const vertexShader = 'varying vec2 at; void main(){ at = uv; gl_Position = vec4(position.xy, 0., 1.); }'
// Clamping each sample stops single sparkling pixels from surviving the average.
const addShader = `uniform sampler2D frame; uniform float part; varying vec2 at;
void main(){ gl_FragColor = min(texture2D(frame, at), vec4(6.)) * part; }`
const showShader = `uniform sampler2D base; uniform sampler2D sum; uniform float gain; uniform float blend;
varying vec2 at;
void main(){
  vec4 c = mix(texture2D(base, at), texture2D(sum, at) * gain, blend);
  float a = clamp(c.a, 0., 1.);
  gl_FragColor = vec4(a > 0.0005 ? c.rgb / a : vec3(0.), 1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  gl_FragColor = vec4(gl_FragColor.rgb * a, a);
}`

export function halton(index: number, base: number) {
  let result = 0
  for (let i = index, f = 1 / base; i > 0; i = Math.floor(i / base), f /= base) result += f * (i % base)
  return result
}

/**
 * Averages many differently lit frames of a still dish, the way a photograph
 * gathers light. It only runs at rest, and any movement discards it.
 */
export class Develop {
  #renderer: WebGLRenderer
  #frame = new WebGLRenderTarget(1, 1, { type: HalfFloatType })
  #base = new WebGLRenderTarget(1, 1, { type: HalfFloatType, samples: 4 })
  #sum = new WebGLRenderTarget(1, 1, { type: HalfFloatType, depthBuffer: false })
  #lens = new OrthographicCamera(-1, 1, 1, -1, 0, 1)
  #add = new ShaderMaterial({
    vertexShader,
    fragmentShader: addShader,
    uniforms: { frame: { value: this.#frame.texture }, part: { value: 1 } },
    blending: CustomBlending,
    blendEquation: AddEquation,
    blendSrc: OneFactor,
    blendDst: OneFactor,
    depthTest: false,
    depthWrite: false,
    toneMapped: false,
  })
  #show = new ShaderMaterial({
    vertexShader,
    fragmentShader: showShader,
    uniforms: {
      base: { value: this.#base.texture },
      sum: { value: this.#sum.texture },
      gain: { value: 1 },
      blend: { value: 0 },
    },
    blending: NoBlending,
    depthTest: false,
    depthWrite: false,
  })
  #quad = new Mesh(new PlaneGeometry(2, 2), this.#add)
  #stage = new Scene()
  #count = 0
  #started = 0
  readonly #samples: number
  readonly #slowest: number

  constructor(renderer: WebGLRenderer, samples: number, slowest = SLOWEST_SAMPLE) {
    this.#slowest = slowest
    this.#renderer = renderer
    this.#samples = samples
    const { part } = this.#add.uniforms
    if (part) part.value = 1 / samples
    this.#quad.frustumCulled = false
    this.#stage.add(this.#quad)
  }
  get count() {
    return this.#count
  }
  get done() {
    return this.#count >= this.#samples
  }
  /** True when this device needs too long per sample; the plain frame then stays. */
  tooSlow(now: number) {
    return this.#count === TRIAL && (now - this.#started) / TRIAL > this.#slowest
  }
  #pass(material: ShaderMaterial, target: WebGLRenderTarget | null) {
    this.#quad.material = material
    this.#renderer.setRenderTarget(target)
    this.#renderer.render(this.#stage, this.#lens)
  }
  #into(target: WebGLRenderTarget, draw: () => void) {
    this.#renderer.setRenderTarget(target)
    this.#renderer.clear()
    draw()
  }
  /** What the frames are gathered in. Drawing into it needs shaders of its own (studio.ts). */
  get target() {
    return this.#frame
  }
  /** Time spent waiting for the person says nothing about how fast this device is. */
  waited(ms: number) {
    this.#started += ms
  }
  begin(draw: () => void) {
    const { width, height } = this.#renderer.domElement
    for (const target of [this.#frame, this.#base, this.#sum]) target.setSize(width, height)
    this.#count = 0
    this.#started = performance.now()
    this.#into(this.#sum, () => {})
    this.#into(this.#base, draw)
    this.#renderer.setRenderTarget(null)
  }
  add(draw: () => void) {
    this.#into(this.#frame, draw)
    const auto = this.#renderer.autoClear
    this.#renderer.autoClear = false
    this.#pass(this.#add, this.#sum)
    this.#renderer.autoClear = auto
    this.#count++
  }
  present() {
    const share = this.#count / this.#samples
    const { gain, blend } = this.#show.uniforms
    if (gain) gain.value = 1 / Math.max(share, 1 / this.#samples)
    if (blend) blend.value = share * share * (3 - 2 * share)
    this.#pass(this.#show, null)
  }
  dispose() {
    for (const target of [this.#frame, this.#base, this.#sum]) target.dispose()
    this.#quad.geometry.dispose()
    this.#add.dispose()
    this.#show.dispose()
  }
}
