import {
  type Box3,
  CanvasTexture,
  DataTexture,
  DataUtils,
  DirectionalLight,
  EquirectangularReflectionMapping,
  HalfFloatType,
  HemisphereLight,
  LinearSRGBColorSpace,
  Mesh,
  MeshBasicMaterial,
  NeutralToneMapping,
  OrthographicCamera,
  PCFShadowMap,
  PlaneGeometry,
  PMREMGenerator,
  RGBAFormat,
  Scene,
  Vector3,
  WebGLRenderer,
  type WebGLRenderTarget,
} from 'three'
import { Develop, halton, SAMPLES } from './develop.ts'
import { degrees, type Pose } from './figure.ts'
import type { Rect } from './space.ts'
import { Table } from './table.ts'

// Original linear HDR studio. Large rectangular windows for reflected detail in
// glaze and narrow rim highlights on oil and ceramic. Prefilter just once per view.
const soften = (n: number) => {
  const x = Math.max(0, Math.min(1, n))
  return x * x * (3 - 2 * x)
}
function studioMap(renderer: WebGLRenderer, small: boolean) {
  const width = small ? 256 : 512,
    height = width / 2
  const pixels = new Uint16Array(width * height * 4)
  for (let y = 0; y < height; y++) {
    const v = (y + 0.5) / height
    for (let x = 0; x < width; x++) {
      const u = (x + 0.5) / width
      const window = (a: number, b: number, w: number, h: number) =>
        soften((w - Math.abs(u - a)) * 26) * soften((h - Math.abs(v - b)) * 18)
      const fill = 0.12 + v * v * 0.7
      const warm = window(0.85, 0.65, 0.064, 0.108) * 6 + window(0.19, 0.71, 0.045, 0.058) * 5
      const sky = window(0.57, 0.62, 0.027, 0.09) * 2.6 + window(0.43, 0.9, 0.095, 0.04)
      const i = (y * width + x) * 4
      pixels[i] = DataUtils.toHalfFloat(fill + warm * 1.05 + sky * 0.84)
      pixels[i + 1] = DataUtils.toHalfFloat(fill + warm + sky * 0.93)
      pixels[i + 2] = DataUtils.toHalfFloat(fill + warm * 0.9 + sky)
      pixels[i + 3] = DataUtils.toHalfFloat(1)
    }
  }
  const hdr = new DataTexture(pixels, width, height, RGBAFormat, HalfFloatType)
  hdr.mapping = EquirectangularReflectionMapping
  hdr.colorSpace = LinearSRGBColorSpace
  hdr.needsUpdate = true
  const generator = new PMREMGenerator(renderer)
  try {
    return generator.fromEquirectangular(hdr)
  } finally {
    hdr.dispose()
    generator.dispose()
  }
}
function falloff() {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 128
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('Shadow surface unavailable')
  const radial = ctx.createRadialGradient(64, 64, 1, 64, 64, 64)
  for (const [position, opacity] of [
    [0, 1],
    [0.46, 0.96],
    [0.61, 0.79],
    [0.72, 0.47],
    [0.87, 0.12],
    [1, 0],
  ] as const)
    radial.addColorStop(position, `rgba(0,0,0,${opacity})`)
  ctx.fillStyle = radial
  ctx.fillRect(0, 0, 128, 128)
  return new CanvasTexture(canvas)
}
const axis = new Vector3(1, 0, 0)
const KEY = new Vector3(-3, 5, 3)
const KEY_INTENSITY = 2.32
const HEMISPHERE = 1
// At rest, part of the flat fill is replaced by light sampled over a dome, which
// the dish itself can block. That is what darkens the gaps between pieces.
const REST = { key: 2.2, dome: 1.9, hemisphere: 0.18, softness: 1.15, blob: 0.35 } as const
export class Studio {
  readonly renderer: WebGLRenderer
  readonly scene = new Scene()
  readonly camera = new OrthographicCamera(-1, 1, 1, -1, 1, 10000)
  readonly key = new DirectionalLight(0xfff6ec, KEY_INTENSITY)
  readonly rim = new DirectionalLight(0xfff4e4, 1.65)
  readonly bounce = new HemisphereLight(0xfff8ef, 0xc4b9ad, HEMISPHERE)
  #environment: WebGLRenderTarget | null = null
  #texture = falloff()
  #plane = new PlaneGeometry(1, 1)
  // Keyed by slot: ingredients that have not started moving cast none, and the
  // gaps that leaves in an array crashed the next frame.
  #shadows = new Map<number, Mesh<PlaneGeometry, MeshBasicMaterial>>()
  #develop: Develop | null = null
  #ground = new Table()
  #small: boolean
  #tabled = true
  #pitch = 0
  #fill = HEMISPHERE
  #width = 0
  #height = 0
  #ratio = 0
  #light = 0
  #dispose = false
  constructor(canvas: HTMLCanvasElement, small: boolean, capture = false) {
    const context = canvas.getContext('webgl2', {
      alpha: true,
      antialias: true,
      preserveDrawingBuffer: capture,
      powerPreference: 'default',
      stencil: false,
    })
    if (!context) throw new Error('WebGL 2 unavailable')
    const renderer = new WebGLRenderer({
      canvas,
      context,
      alpha: true,
      antialias: true,
      preserveDrawingBuffer: capture,
    })
    this.renderer = renderer
    renderer.toneMapping = NeutralToneMapping
    renderer.toneMappingExposure = 0.91
    renderer.shadowMap.type = PCFShadowMap
    // Small devices cast shadows only while the resting picture is refined.
    renderer.shadowMap.enabled = true
    this.#small = small
    this.camera.position.z = 5000
    this.key.castShadow = true
    this.key.shadow.mapSize.set(1024, 1024)
    this.key.shadow.bias = -0.00018
    this.key.shadow.radius = 2
    this.scene.add(this.key, this.rim, this.bounce)
    try {
      if (
        context.getExtension('EXT_color_buffer_float') ||
        context.getExtension('EXT_color_buffer_half_float')
      ) {
        this.#environment = studioMap(renderer, small)
        this.scene.environment = this.#environment.texture
        this.scene.environmentIntensity = 0.52
        if (!capture) this.#develop = new Develop(renderer, small ? SAMPLES.lite : SAMPLES.full)
      } else {
        this.#fill = 1.72
      }
    } catch {
      this.#fill = 1.72
    }
    this.bounce.intensity = this.#fill
    this.scene.add(this.#ground)
  }
  resize(w: number, h: number, ratio: number) {
    if (this.#width === w && this.#height === h && this.#ratio === ratio) return
    this.#width = w
    this.#height = h
    this.#ratio = ratio
    Object.assign(this.camera, { left: -w / 2, right: w / 2, top: h / 2, bottom: -h / 2 })
    this.camera.updateProjectionMatrix()
    this.renderer.setDrawingBufferSize(w, h, ratio)
  }
  /** `wide` lights the whole view, for ingredients laid out across it. */
  light(pose: Pose, box: Box3, cast: boolean, wide = false) {
    const scale = wide
      ? Math.max(this.#width, this.#height) / 2
      : Math.max(64, (box.max.x - box.min.x) / 2, (box.max.y - box.min.y) / 2)
    const rad = pose.pitch * degrees
    this.#pitch = rad
    this.key.position.copy(KEY).applyAxisAngle(axis, rad).multiplyScalar(scale)
    this.rim.position.set(1, 1.4, -1.6).applyAxisAngle(axis, rad).multiplyScalar(scale)
    this.bounce.position.set(0, 1, 0).applyAxisAngle(axis, rad)
    this.scene.environmentRotation.x = rad - 0.64
    this.key.castShadow = cast
    if (this.#light !== scale && cast) {
      const side = scale * 1.57
      const view = this.key.shadow.camera
      this.key.shadow.normalBias = scale * 0.005
      Object.assign(view, {
        left: -side,
        right: side,
        bottom: -side,
        top: side,
        near: scale * 2,
        far: scale * 10,
      })
      view.updateProjectionMatrix()
      this.#light = scale
    }
    for (const shadow of this.#shadows.values()) shadow.visible = false
  }
  contact(index: number, b: Rect, pitch: number, strength: number, cooked = false) {
    if (strength < 0.01) return
    let obj = this.#shadows.get(index)
    if (!obj) {
      obj = new Mesh(
        this.#plane,
        new MeshBasicMaterial({
          transparent: true,
          depthWrite: false,
          map: this.#texture,
          toneMapped: false,
        }),
      )
      this.scene.add(obj)
      this.#shadows.set(index, obj)
    }
    const span = cooked ? b.w * 1.19 : b.w * 0.92
    const depth = cooked ? span * (0.09 + 0.9 * Math.sin(pitch * degrees)) : Math.min(b.h * 0.6, span * 0.35)
    obj.visible = true
    obj.material.opacity = (cooked ? 0.7 : 0.46) * strength
    // The falloff is clear at the quad's edges. Ending the quad at the bottom of
    // the canvas lets the shadow fade out there instead of being sliced off.
    const centre = this.#height / 2 - b.y - b.h + depth * (cooked ? 0.336 : 0.22)
    const low = Math.max(centre - depth / 2, -this.#height / 2)
    const high = centre + depth / 2
    obj.scale.set(span, high - low, 1)
    obj.position.set(b.x + b.w * (cooked ? 0.538 : 0.51) - this.#width / 2, (low + high) / 2, -1500)
  }
  draw() {
    this.renderer.render(this.scene, this.camera)
  }
  /** Lays the table the resting dish throws its real shadow on. */
  table(pose: Pose, shown: boolean) {
    this.#tabled = shown
    this.#ground.position
      .set(0, -pose.base * pose.scale, 0)
      .applyAxisAngle(axis, this.#pitch)
      .add({ x: pose.x - this.#width / 2, y: this.#height / 2 - pose.y, z: 0 })
    this.#ground.rotation.x = this.#pitch - Math.PI / 2
    this.#ground.fit(this.#light, this.#height * this.#ratio * 0.16)
  }
  get canDevelop() {
    return !!this.#develop && this.key.castShadow
  }
  startDevelop() {
    this.#develop?.begin(() => this.draw())
  }
  /** Adds one differently lit frame. Returns true once the picture is finished. */
  developStep() {
    const develop = this.#develop
    if (!develop) return true
    if (develop.tooSlow(performance.now())) {
      // This device showed it cannot keep up. Do not try again for this dish.
      develop.dispose()
      this.#develop = null
      this.draw()
      return true
    }
    // A capable GPU takes two samples per frame. Smaller ones stay cool with one.
    if (!this.#small) this.#sample(develop)
    this.#sample(develop)
    develop.present()
    return develop.done
  }
  #sample(develop: Develop) {
    if (develop.done) return
    this.#pose(develop.count)
    develop.add(() => this.draw())
    this.#unpose()
  }
  #pose(index: number) {
    const n = Math.floor(index / 2) + 1
    const a = halton(n, 2),
      b = halton(n, 3)
    const turn = b * Math.PI * 2
    const distance = KEY.length()
    const dome = index % 2 === 1
    if (dome) {
      // Cosine-weighted, but kept above the horizon where shadows leave the map.
      const out = Math.sqrt(a) * 0.86
      this.key.position.set(Math.cos(turn) * out, Math.sqrt(1 - out * out), Math.sin(turn) * out)
      this.key.position.multiplyScalar(distance)
    } else {
      const out = Math.sqrt(a) * REST.softness
      this.key.position.copy(KEY)
      this.key.position.x += Math.cos(turn) * out
      this.key.position.z += Math.sin(turn) * out
      this.key.position.setLength(distance)
    }
    this.key.position.applyAxisAngle(axis, this.#pitch).multiplyScalar(this.#light)
    this.key.intensity = 2 * (dome ? REST.dome : REST.key)
    this.bounce.intensity = REST.hemisphere
    // Laid-out pieces share no table, so each keeps its own soft contact shadow.
    this.#ground.visible = this.#tabled
    if (this.#tabled) for (const shadow of this.#shadows.values()) shadow.material.opacity *= REST.blob
    const x = halton(index + 1, 2) - 0.5
    const y = halton(index + 1, 3) - 0.5
    this.camera.setViewOffset(
      this.#width,
      this.#height,
      x / this.#ratio,
      y / this.#ratio,
      this.#width,
      this.#height,
    )
  }
  #unpose() {
    this.camera.clearViewOffset()
    this.key.intensity = KEY_INTENSITY
    this.bounce.intensity = this.#fill
    this.#ground.visible = false
    if (this.#tabled) for (const shadow of this.#shadows.values()) shadow.material.opacity /= REST.blob
  }
  dispose() {
    if (this.#dispose) return
    this.#dispose = true
    this.scene.environment = null
    this.#environment?.dispose()
    this.key.shadow.dispose()
    this.#develop?.dispose()
    this.#ground.dispose()
    this.#plane.dispose()
    this.#texture.dispose()
    for (const obj of this.#shadows.values()) obj.material.dispose()
    this.scene.clear()
    this.renderer.dispose()
    this.renderer.forceContextLoss()
  }
}
