import { type Mesh, Vector3 } from 'three'
import { type FoodMaterial, swap, thinly } from './food.ts'
import { MoistMaterial } from './moist.ts'

/** How much light a glassy noodle or a thin crust gathers inside, next to the light on its skin. */
const GLOW = '.5'
/** Heights are told apart to a thousandth of a millimetre, and a mesh has fewer faces than this. */
const [FINE, PLACES] = [1e6, 2 ** 20]
/** What lies behind such food, as the blend expects it. See thinly in food.ts. */
const BEHIND = 'vec3( .3, .24, .18 )'

/**
 * Food that the eye passes through: glass noodles, a lacy crust of batter, a film of juice, a bubble.
 * Its corners say how much each spot hides of what is behind it. At its edges it hides more, as a
 * noodle does, and its shine stays whole, or it would look like smoke.
 */
export class ClearMaterial extends MoistMaterial {
  constructor(...given: ConstructorParameters<typeof MoistMaterial>) {
    super(...given)
    this.transparent = true
    this.premultipliedAlpha = true
  }
  override onBeforeCompile(shader: Parameters<FoodMaterial['onBeforeCompile']>[0]) {
    super.onBeforeCompile(shader)
    let fragment = swap(
      shader.fragmentShader,
      '#if defined( USE_COLOR_ALPHA ) && defined( OPAQUE )',
      `#ifdef USE_COLOR_ALPHA
    foodCarry = ${GLOW} * ( 1. - vColor.a );
  #endif
  #if defined( USE_COLOR_ALPHA ) && defined( OPAQUE )`,
    )
    fragment = swap(
      fragment,
      'vec3 totalDiffuse = reflectedLight.directDiffuse + reflectedLight.indirectDiffuse;',
      `float edge = pow( 1. - saturate( abs( dot( foodSmooth, geometryViewDir ) ) ), 2.5 );
  diffuseColor.a = mix( diffuseColor.a, 1., edge * .55 * smoothstep( .0, .3, diffuseColor.a ) );
  vec3 totalDiffuse = ( reflectedLight.directDiffuse + reflectedLight.indirectDiffuse ) * diffuseColor.a;
  totalEmissiveRadiance *= diffuseColor.a;
  // Where a film ends in nothing its shine ends too.
  float there = smoothstep( .0, .12, diffuseColor.a );
  reflectedLight.directSpecular *= there;
  reflectedLight.indirectSpecular *= there;
  #ifdef USE_CLEARCOAT
    material.clearcoat *= there;
  #endif`,
    )
    // The shine must not fade with the food, so the blend is worked out by hand.
    shader.fragmentShader = thinly(swap(fragment, '#include <premultiplied_alpha_fragment>', ''), BEHIND)
  }
  override customProgramCacheKey() {
    return 'food-clear'
  }
}
/**
 * Puts the faces in order from the lowest up. A clear thing is seen through by what was drawn before
 * it, and the camera always looks down on a dish. Returns how much it hides on average.
 */
export function layered(mesh: Mesh) {
  const { index, attributes } = mesh.geometry
  const { position, color } = attributes
  if (!index || !position) return 1
  const point = new Vector3()
  const high = Float32Array.from(
    { length: position.count },
    (_, i) => point.fromBufferAttribute(position, i).applyMatrix4(mesh.matrixWorld).y,
  )
  const at = (i: number) => high[index.getX(i)] ?? 0
  const faces = index.count / 3
  // Height and place in one number: plain numbers are put in order far faster than pairs, and a
  // phone has tens of thousands of them.
  const order = Float64Array.from(
    { length: faces },
    (_, f) => Math.round((at(f * 3) + at(f * 3 + 1) + at(f * 3 + 2)) * FINE) * PLACES + f,
  ).sort()
  const next = index.clone()
  order.forEach((both, i) => {
    const f = both - Math.floor(both / PLACES) * PLACES
    for (let k = 0; k < 3; k++) next.setX(i * 3 + k, index.getX(f * 3 + k))
  })
  mesh.geometry.setIndex(next)
  if (!color || color.itemSize < 4) return 1
  let sum = 0
  for (let i = 0; i < color.count; i++) sum += color.getW(i)
  return sum / Math.max(1, color.count)
}
