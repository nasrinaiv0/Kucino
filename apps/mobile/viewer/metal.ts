import type { Matrix4 } from 'three'
import { FoodMaterial, type Nature, swap } from './food.ts'

/** What tools/plated/wares.py says of a metal: how much of a mirror, how worn, how clear its scratches, and their way in degrees (-1: round the middle). */
export type Marks = readonly [strong: number, worn: number, lines: number, turn: number]
export function metalOf(note: unknown): Marks | null {
  if (!Array.isArray(note)) return null
  const [strong, worn, lines, turn] = note
  return [strong, worn, lines, turn].every((v) => typeof v === 'number' && Number.isFinite(v))
    ? [strong, worn, lines, turn]
    : null
}
/** Looks at the room to each side of the mirrored spot, and how far apart these looks are. */
const LOOKS = 5
const SPREAD = '.85'

// Every scratch is a tiny round bar. A field of them mirrors a lamp not as a spot but as a long
// streak that runs across the scratches, so the room is looked up along that line.
const scratches = /* glsl */ `
  vec2 out2 = vFood.xz / max( length( vFood.xz ), 1e-5 );
  vec2 across2 = uMetal.w < 0. ? out2 : vec2( -sin( uMetal.w ), cos( uMetal.w ) );
  vec2 along2 = vec2( -across2.y, across2.x );
  // A spun plate is polished flat in its very middle, where no scratch has a way to run.
  float turned = uMetal.w < 0. ? smoothstep( .0, .012, length( vFood.xz ) ) : 1.;
  vec3 acrossView = normalize( vFoodAcross ) * across2.x + normalize( vFoodAlong ) * across2.y;
  acrossView = normalize( acrossView - normal * dot( normal, acrossView ) + 1e-5 );
  float far = uMetal.w < 0. ? length( vFood.xz ) : dot( vFood.xz, across2 );
  float run = dot( vFood.xz, along2 );
  vec2 slow = uMetal.w < 0. ? out2 * .23 : vec2( run * 2.1 );
  float hair = texture( uPores, vec3( far * 74., slow ) ).r * .45 + texture( uPores, vec3( far * 27., slow * 1.7 + .3 ) ).g * .33
    + texture( uPores, vec3( far * 9.5, slow * 2.3 + .6 ) ).b * .22 - .5;
  float stain = texture( uPores, vFood.zxy * .83 + .17 ).g * .6 + texture( uPores, vFood * 2.9 + .4 ).r * .4 - .5;
  normal = normalize( normal + acrossView * hair * uMetal.z * .16 * turned );`
const streak = /* glsl */ `
  #ifdef USE_ENVMAP
    vec3 swept = vec3( 0. ), bright = vec3( 0. ); float all = 0.;
    for ( int i = -${LOOKS}; i <= ${LOOKS}; i++ ) {
      float t = float( i ) / ${LOOKS}.;
      float part = exp( -2.6 * t * t );
      vec3 bar = normalize( normal + acrossView * t * ${SPREAD} * turned );
      vec3 one = getIBLRadiance( geometryViewDir, bar, material.roughness ) * part;
      swept += one; bright += one * one / part;
      all += part;
    }
    // A dull metal also gathers the even light of the whole room.
    radiance = ( mix( swept / all, bright / max( swept, 1e-4 ), .65 ) + getIBLIrradiance( normal ) * .1 ) * ( 1. + hair * uMetal.z * .9 + stain * uMetal.y * .5 );
  #endif`

/** Brass, bronze or steel that was brushed or turned on a wheel, and has been in use. */
export class MetalMaterial extends FoodMaterial {
  readonly #marks: Marks
  constructor(nature: Nature, place: Matrix4, marks: Marks) {
    super(nature, place, null)
    this.#marks = marks
  }
  override onBeforeCompile(shader: Parameters<FoodMaterial['onBeforeCompile']>[0]) {
    super.onBeforeCompile(shader)
    const [strong, worn, lines, turn] = this.#marks
    shader.uniforms.uMetal = { value: [strong, worn, lines, turn < 0 ? -1 : (turn * Math.PI) / 180] }
    const carried = 'varying vec3 vFood; varying vec3 vFoodAcross; varying vec3 vFoodAlong;'
    shader.vertexShader = swap(
      swap(shader.vertexShader, 'varying vec3 vFood;', carried),
      'vFoodSide = normalize(',
      `vFoodAcross = normalMatrix * vec3( uPlace[0][0], uPlace[1][0], uPlace[2][0] );
  vFoodAlong = normalMatrix * vec3( uPlace[0][2], uPlace[1][2], uPlace[2][2] );
  vFoodSide = normalize(`,
    )
    let fragment = swap(shader.fragmentShader, 'varying vec3 vFood;', `uniform vec4 uMetal; ${carried}`)
    fragment = swap(
      fragment,
      '#include <clearcoat_normal_fragment_begin>',
      `${scratches}\n#include <clearcoat_normal_fragment_begin>`,
    )
    fragment = swap(fragment, '#include <lights_fragment_maps>', `#include <lights_fragment_maps>\n${streak}`)
    // Unlike a glaze, a metal keeps its full mirror at every angle.
    fragment = swap(fragment, 'material.specularF90 *= .4;', '')
    shader.fragmentShader = fragment
  }
  override customProgramCacheKey() {
    return 'metal'
  }
}
