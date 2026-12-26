import {
  CustomBlending,
  DataTexture,
  LinearFilter,
  Mesh,
  MeshBasicMaterial,
  type Object3D,
  OneFactor,
  OneMinusSrcAlphaFactor,
  PlaneGeometry,
  SRGBColorSpace,
  SrcAlphaFactor,
  Vector3,
} from 'three'
import { swap } from './food.ts'

// The forge traced how much light each food keeps off the table. Laying that under the
// food seats it: darkest where it touches, gone where light gets round.
const STRENGTH = 0.66
const WARM = [56, 32, 17] as const
const LARGEST = 128

type Shade = { size: number; span: number; data: string }
function isShade(value: unknown): value is Shade {
  if (typeof value !== 'object' || value === null) return false
  const { size, span, data }: Partial<Record<keyof Shade, unknown>> = value
  return (
    Number.isInteger(size) &&
    Number(size) > 0 &&
    Number(size) <= LARGEST &&
    Number.isFinite(span) &&
    typeof data === 'string'
  )
}
function find(root: Object3D) {
  const found: Shade[] = []
  root.traverse((node) => {
    const shade: unknown = node.userData.shade
    if (isShade(shade)) found.push(shade)
  })
  return found[0]
}
/** The shadow a food throws on the table. It turns with the food and never ends in a line. */
export class Ground extends Mesh<PlaneGeometry, MeshBasicMaterial> {
  readonly #canvas = { value: new Vector3(1, 1, 1) }
  /** Reads the shadow stored with a model, or null when it has none. */
  static under(root: Object3D, low: Vector3, high: Vector3) {
    const shade = find(root)
    if (!shade) return null
    const bytes = Uint8Array.from(atob(shade.data), (c) => c.charCodeAt(0))
    if (bytes.length !== shade.size ** 2) return null
    const pixels = new Uint8Array(bytes.length * 4)
    for (const [i, value] of bytes.entries()) pixels.set([...WARM, value], i * 4)
    const map = new DataTexture(pixels, shade.size, shade.size)
    map.colorSpace = SRGBColorSpace
    map.magFilter = map.minFilter = LinearFilter
    map.needsUpdate = true
    const ground = new Ground(
      new PlaneGeometry(1, 1).rotateX(Math.PI / 2),
      // Drawn first and untested for depth, so it can never lie over a neighbour.
      new MeshBasicMaterial({
        map,
        blending: CustomBlending,
        blendSrc: SrcAlphaFactor,
        blendDst: OneMinusSrcAlphaFactor,
        blendSrcAlpha: OneFactor,
        blendDstAlpha: OneMinusSrcAlphaFactor,
        depthTest: false,
        depthWrite: false,
        side: 2,
      }),
    )
    ground.renderOrder = -1
    ground.scale.setScalar(2 * shade.span * Math.max(high.x - low.x, high.z - low.z))
    ground.position.set((low.x + high.x) / 2, low.y, (low.z + high.z) / 2)
    return ground
  }
  constructor(geometry: PlaneGeometry, material: MeshBasicMaterial) {
    super(geometry, material)
    material.onBeforeCompile = (shader) => {
      shader.uniforms.canvas = this.#canvas
      shader.fragmentShader = swap(
        shader.fragmentShader,
        'void main() {',
        'uniform vec3 canvas;\nvoid main() {',
      )
      shader.fragmentShader = swap(
        shader.fragmentShader,
        '#include <map_fragment>',
        `#include <map_fragment>
  vec2 inside = min( gl_FragCoord.xy, canvas.xy - gl_FragCoord.xy );
  diffuseColor.a *= smoothstep( 0., canvas.z, min( inside.x, inside.y ) );`,
      )
    }
  }
  /**
   * `strength` fades the shadow as food is lifted. Width, height and fade are in device
   * pixels: the shadow thins out over the fade before any edge of the canvas.
   */
  lay(strength: number, width: number, height: number, fade: number) {
    this.material.opacity = STRENGTH * strength
    this.visible = strength > 0.01
    this.#canvas.value.set(width, height, Math.max(1, fade))
  }
}
