import {
  type Box3,
  CanvasTexture,
  CustomToneMapping,
  DataTexture,
  DataUtils,
  DirectionalLight,
  EquirectangularReflectionMapping,
  HalfFloatType,
  HemisphereLight,
  LinearSRGBColorSpace,
  Mesh,
  MeshBasicMaterial,
  type Object3D,
  OrthographicCamera,
  PCFShadowMap,
  PlaneGeometry,
  PMREMGenerator,
  RGBAFormat,
  Scene,
  ShaderChunk,
  Vector3,
  WebGLRenderer,
  type WebGLRenderTarget,
} from 'three'
import { Develop, halton, SAMPLES } from './develop.ts'
import { degrees, type Pose } from './figure.ts'
import { swap } from './food.ts'
import type { Rect } from './space.ts'
import { texturesOf } from './textures.ts'

/** Where the lamp stands around the table: to the left and just behind, as food is lit. */
const KEY = new Vector3(-4, 4.7, -0.9)
const LAMP = KEY.clone().normalize()
/** Lets the page answer a finger before the work goes on. */
export const breath = () => new Promise((resolve) => setTimeout(resolve))
// The room the food reflects, laid out around the table: x to the right, y up, z to the
// viewer. Every light in it is a glow that fades away on all sides. Anything with an edge
// shows up in a glaze as a window or a lamp.
const dim = (n: number) => Math.exp(-n * n)
function room(x: number, y: number, z: number, into: [number, number, number]) {
  // The ceiling is brighter than the walls.
  const up = (1 + y) / 2
  const fill = 0.13 + 0.38 * up * up
  // A dark side opposite the lamp is what gives round food its shape.
  const side = 1 - 0.5 * (0.5 + 0.5 * Math.tanh((x + 0.1) * 2.2))
  const away = Math.hypot(x - LAMP.x, y - LAMP.y, z - LAMP.z)
  const lamp = 12 * dim(away / 0.15) + 4.5 * dim(away / 0.3)
  // A long, low glow behind the food, which is what makes stock and glaze look wet.
  const behind = z < 0 ? 1.6 * dim((x + 0.3) / 0.3) * dim((y - 0.84) / 0.1) * Math.min(1, -z * 3) : 0
  // A faint one from the right keeps the dark side from going dead.
  const edge = 0.9 * dim(Math.hypot(x - 0.8, y - 0.42, z + 0.42) / 0.5)
  const base = fill * side + edge
  into[0] = base * 1.07 + lamp + behind
  into[1] = base + lamp * 0.965 + behind * 0.975
  into[2] = base * 0.88 + lamp * 0.89 + behind * 0.93
}
const rooms = new Map<number, Uint16Array>()
const roomWidth = (small: boolean) => (small ? 256 : 512)
/**
 * The room is the same for every dish, so it is worked out once and kept: a megabyte at most.
 * It stops wherever the page may want to do something else in between.
 */
function* paintRoom(width: number) {
  const known = rooms.get(width)
  if (known) return known
  const height = width / 2
  const pixels = new Uint16Array(width * height * 4)
  const light: [number, number, number] = [0, 0, 0]
  const solid = DataUtils.toHalfFloat(1)
  for (let row = 0; row < height; row++) {
    const tilt = ((row + 0.5) / height - 0.5) * Math.PI
    const out = Math.cos(tilt)
    const y = Math.sin(tilt)
    for (let column = 0; column < width; column++) {
      const turn = ((column + 0.5) / width - 0.5) * 2 * Math.PI
      room(Math.cos(turn) * out, y, Math.sin(turn) * out, light)
      const i = (row * width + column) * 4
      pixels[i] = DataUtils.toHalfFloat(light[0])
      pixels[i + 1] = DataUtils.toHalfFloat(light[1])
      pixels[i + 2] = DataUtils.toHalfFloat(light[2])
      pixels[i + 3] = solid
    }
    yield
  }
  rooms.set(width, pixels)
  return pixels
}
/** Works the room out ahead of the dish, a little at a time. */
export async function furnish(small: boolean) {
  const work = paintRoom(roomWidth(small))
  let since = performance.now()
  while (!work.next().done) {
    if (performance.now() - since < SHARE) continue
    await breath()
    since = performance.now()
  }
}
function roomPixels(width: number) {
  const work = paintRoom(width)
  for (;;) {
    const { done, value } = work.next()
    if (done) return value
  }
}
function studioMap(renderer: WebGLRenderer, small: boolean) {
  const width = roomWidth(small)
  const hdr = new DataTexture(roomPixels(width), width, width / 2, RGBAFormat, HalfFloatType)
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
const KEY_INTENSITY = 3.8
const HEMISPHERE = 1.35
// At rest, part of the flat fill is replaced by light sampled over a dome, which
// the dish itself can block. That is what darkens the gaps between pieces.
const REST = { key: 4.1, dome: 1.8, hemisphere: 0.38, softness: 1.9 } as const
/** Told instead of an exposure, this has the food give its plain light and no film picture of it. */
const PLAIN_LIGHT = -1
/**
 * Film leaves the middle alone, sinks the darks a little and rolls the brights off slowly,
 * so white rice and pale plates keep their detail. The same curve is used while turning.
 *
 * Frames that are gathered need the light itself, not its picture on film. Both come from one
 * shader: a second set of them for the resting dish kept a phone busy for seconds. As the screen's
 * own curve is laid over whatever leaves here, plain light is given with that curve undone.
 */
ShaderChunk.tonemapping_pars_fragment = swap(
  ShaderChunk.tonemapping_pars_fragment,
  'vec3 CustomToneMapping( vec3 color ) { return color; }',
  `vec3 CustomToneMapping( vec3 color ) {
  if ( toneMappingExposure < 0. ) {
    color = max( color, 0. );
    return mix( pow( ( color + .055 ) / 1.055, vec3( 1. / .41666 ) ), color / 12.92, vec3( lessThanEqual( color, vec3( .04045 ) ) ) );
  }
  color *= toneMappingExposure;
  // The faint white film every glossy thing has is taken off, so deep colours stay deep.
  float film = min( color.r, min( color.g, color.b ) );
  color -= film < .08 ? film - 6.25 * film * film : .04;
  float luma = dot( color, vec3( .2126, .7152, .0722 ) );
  color *= pow( max( luma, 1e-4 ) * 3.8, .14 );
  float peak = max( color.r, max( color.g, color.b ) );
  if ( peak < .74 ) return color;
  float held = 1. - .0676 / ( peak - .48 );
  return mix( color * held / peak, vec3( held ), 1. - 1. / ( .12 * ( peak - held ) + 1. ) );
}`,
)
/**
 * A dish that is turned casts no shadow on itself. That is a lamp whose shadow has no strength,
 * not a lamp without one, because the latter needs a second set of shaders. Without strength the
 * shadow is not looked up either.
 */
ShaderChunk.lights_fragment_begin = swap(
  ShaderChunk.lights_fragment_begin,
  'receiveShadow ) ? getShadow( directionalShadowMap[ i ]',
  'receiveShadow && directionalLightShadow.shadowIntensity > 0. ) ? getShadow( directionalShadowMap[ i ]',
)
/** How far the lens blurs what lies nearer or further than the middle of the dish. */
const APERTURE = 0.0035
/** How long the page may be kept waiting at a time, in milliseconds. */
const SHARE = 6
/** Two samples fit in a frame while frames come at least this often, in milliseconds. */
const QUICK = 22
export class Studio {
  readonly renderer: WebGLRenderer
  readonly scene = new Scene()
  readonly camera = new OrthographicCamera(-1, 1, 1, -1, 1, 10000)
  readonly key = new DirectionalLight(0xfff6ea, KEY_INTENSITY)
  readonly bounce = new HemisphereLight(0xfff8ef, 0xdccbb8, HEMISPHERE)
  #environment: WebGLRenderTarget | null = null
  #texture = falloff()
  #plane = new PlaneGeometry(1, 1)
  // Keyed by slot: ingredients that have not started moving cast none, and the
  // gaps that leaves in an array crashed the next frame.
  #shadows = new Map<number, Mesh<PlaneGeometry, MeshBasicMaterial>>()
  #develop: Develop | null = null
  #small: boolean
  #pitch = 0
  #fill = HEMISPHERE
  #width = 0
  #height = 0
  #ratio = 0
  #light = 0
  #cast = false
  #stepped = 0
  #dispose = false
  /** `size` is width, height and dots to a pixel, if they are known already. */
  constructor(
    canvas: HTMLCanvasElement,
    small: boolean,
    capture = false,
    size: readonly [number, number, number] | null = null,
  ) {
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
    // Reading the reports makes the page wait for every shader, one by one.
    renderer.debug.checkShaderErrors = capture
    renderer.toneMapping = CustomToneMapping
    renderer.toneMappingExposure = 0.91
    renderer.shadowMap.type = PCFShadowMap
    // Small devices cast shadows only while the resting picture is refined.
    renderer.shadowMap.enabled = true
    this.#small = small
    this.camera.position.z = 5000
    // Now, while the graphics chip has nothing to do. Later the page would wait for all it is doing.
    if (size) this.resize(...size)
    this.key.castShadow = true
    this.key.shadow.mapSize.set(1024, 1024)
    this.key.shadow.bias = -0.00018
    this.key.shadow.radius = 2
    // Drawn only when the picture asks for shadows (`draw`).
    this.key.shadow.autoUpdate = false
    this.key.shadow.intensity = 0
    this.scene.add(this.key, this.bounce)
    try {
      if (
        context.getExtension('EXT_color_buffer_float') ||
        context.getExtension('EXT_color_buffer_half_float')
      ) {
        this.#environment = studioMap(renderer, small)
        this.scene.environment = this.#environment.texture
        this.scene.environmentIntensity = 0.44
        // Pictures made in the build have no frame rate to keep, so they always finish.
        this.#develop = new Develop(
          renderer,
          small ? SAMPLES.lite : SAMPLES.full,
          capture ? Number.POSITIVE_INFINITY : undefined,
        )
      } else {
        this.#fill = 1.72
      }
    } catch {
      this.#fill = 1.72
    }
    this.bounce.intensity = this.#fill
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
    // Tipped towards the viewer, like a white card held in front of the food. It opens up the
    // shadows on the near side, and unlike a brighter room it leaves no veil on a glaze.
    this.bounce.position.set(0, 1, 0.7).applyAxisAngle(axis, rad)
    this.scene.environmentRotation.x = rad
    this.#cast = cast
    this.key.shadow.intensity = cast ? 1 : 0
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
  /**
   * Has the graphics driver make the shaders on its own time. The first picture that needs one
   * would otherwise hold up the whole page until it is ready. The same ones draw a dish that
   * turns, rests and is refined. Give a model that is still to join the scene to have only its own.
   */
  async prepare(model?: Object3D) {
    const { renderer, scene, camera } = this
    await (model ? renderer.compileAsync(model, camera, scene) : renderer.compileAsync(scene, camera))
  }
  /** The two small shaders that gather and show the refined picture. */
  async prepareDevelop() {
    await this.#develop?.prepare()
  }
  /** Hands the pictures on a model to the graphics chip, a few at a time, so nothing stalls. */
  async upload(model: Object3D, signal: AbortSignal) {
    let since = performance.now()
    for (const texture of texturesOf(model)) {
      signal.throwIfAborted()
      this.renderer.initTexture(texture)
      if (performance.now() - since < SHARE) continue
      await breath()
      since = performance.now()
    }
  }
  waited(ms: number) {
    this.#develop?.waited(ms)
  }
  draw() {
    this.key.shadow.needsUpdate = this.#cast
    this.renderer.render(this.scene, this.camera)
  }
  /** Draws the light of the food into what the refined picture is gathered in. */
  #gather = () => {
    const { renderer } = this
    const exposure = renderer.toneMappingExposure
    renderer.toneMappingExposure = PLAIN_LIGHT
    try {
      this.draw()
    } finally {
      renderer.toneMappingExposure = exposure
    }
  }
  get canDevelop() {
    return !!this.#develop && this.#cast
  }
  startDevelop() {
    this.#stepped = 0
    this.#develop?.begin(this.#gather)
  }
  /** Adds one differently lit frame. Returns true once the picture is finished. */
  developStep() {
    const develop = this.#develop
    if (!develop) return true
    const now = performance.now()
    const quick = now - this.#stepped < QUICK
    this.#stepped = now
    if (develop.tooSlow(now)) {
      // This device showed it cannot keep up. Do not try again for this dish.
      develop.dispose()
      this.#develop = null
      this.draw()
      return true
    }
    // A capable GPU takes two samples per frame. Smaller ones stay cool with one, and so does
    // one that did not come back in time from the last.
    if (!this.#small && quick) this.#sample(develop)
    this.#sample(develop)
    develop.present()
    if (!develop.done) return false
    // The picture stands on the screen now. What it was gathered in is far larger than all of
    // the dish, and a phone that runs short of memory throws the whole page away.
    develop.release()
    return true
  }
  #sample(develop: Develop) {
    if (develop.done) return
    this.#pose(develop.count)
    develop.add(this.#gather)
    this.#unpose()
  }
  #pose(index: number) {
    const n = Math.floor(index / 2) + 1
    const a = halton(n, 2),
      b = halton(n, 3)
    const turn = b * Math.PI * 2
    const distance = KEY.length()
    const dome = index % 2 === 1
    let shade = 1
    if (dome) {
      // Cosine-weighted, but kept above the horizon where shadows leave the map.
      const out = Math.sqrt(a) * 0.86
      this.key.position.set(Math.cos(turn) * out, Math.sqrt(1 - out * out), Math.sin(turn) * out)
      // The side away from the lamp stays darker, as in the reflected room.
      shade -= 0.45 * this.key.position.x
      this.key.position.multiplyScalar(distance)
    } else {
      const out = Math.sqrt(a) * REST.softness
      this.key.position.copy(KEY)
      this.key.position.x += Math.cos(turn) * out
      this.key.position.z += Math.sin(turn) * out
      this.key.position.setLength(distance)
    }
    this.key.position.applyAxisAngle(axis, this.#pitch).multiplyScalar(this.#light)
    this.key.intensity = 2 * (dome ? REST.dome * shade : REST.key)
    this.bounce.intensity = REST.hemisphere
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
    // Each frame looks through another spot of the lens. Leaning the view about the middle
    // of the dish leaves that sharp and spreads the rest, which costs nothing extra.
    const bend = halton(index + 1, 5) * Math.PI * 2
    const wide = Math.sqrt(halton(index + 1, 7)) * APERTURE
    const lens = this.camera.projectionMatrix.elements
    const lean = [Math.cos(bend) * wide, Math.sin(bend) * wide] as const
    lens[8] = lean[0] * lens[0]
    lens[9] = lean[1] * lens[5]
    lens[12] += lens[8] * this.camera.position.z
    lens[13] += lens[9] * this.camera.position.z
  }
  #unpose() {
    this.camera.clearViewOffset()
    this.key.intensity = KEY_INTENSITY
    this.bounce.intensity = this.#fill
  }
  dispose() {
    if (this.#dispose) return
    this.#dispose = true
    this.scene.environment = null
    this.#environment?.dispose()
    this.key.shadow.dispose()
    this.#develop?.dispose()
    this.#plane.dispose()
    this.#texture.dispose()
    for (const obj of this.#shadows.values()) obj.material.dispose()
    this.scene.clear()
    this.renderer.dispose()
    this.renderer.forceContextLoss()
  }
}
