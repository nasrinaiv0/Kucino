import { type Matrix4, ShaderChunk } from 'three'
import { FoodMaterial, type Nature, swap } from './food.ts'

/** Reflections of the dim room weaker than this are held back: the photograph already has its own. */
const VEIL = '.34'
/** Between these shares of light the shade is warmed, and what it does to red, green and blue. */
const [DIM, LIT] = ['.25', '.95']
const INNER = 'vec3( 1.3, 1.04, .7 )'

// The picture says how wet each spot is: a film in red, roughness in green, liquid in blue.
// A piece without a picture of it, such as a cord, is taken to be a little moist all over.
const wetness = /* glsl */ `
  #ifdef USE_ROUGHNESSMAP
    vec3 moist = texelRoughness.rgb;
  #else
    vec3 moist = vec3( .35, 1., 0. );
  #endif
  // Wet things are deeper in colour than dry ones.
  float grey = dot( diffuseColor.rgb, vec3( .2126, .7152, .0722 ) );
  diffuseColor.rgb = max( mix( vec3( grey ), diffuseColor.rgb, mix( .9, 1.16, moist.r ) ), 0. );
  // The photograph is already exposed to white. Lit a second time, its brights would burn out to
  // peach and its dark sauces sink to black, so both are brought back towards the middle first.
  float most = max( diffuseColor.r, max( diffuseColor.g, diffuseColor.b ) );
  float strong = 1. - min( diffuseColor.r, min( diffuseColor.g, diffuseColor.b ) ) / max( most, 1e-4 );
  diffuseColor.rgb *= mix( 1.42, mix( .88, .74, strong ), smoothstep( .02, .75, most ) );`
/** The film follows the grain under it, so its shine breaks into many small lights. */
const film = /* glsl */ `
  #ifdef USE_CLEARCOAT
    clearcoatNormal = normalize( mix( nonPerturbedNormal, normal, mix( .85, mix( .3, 1., uPour ), moist.b ) ) );
    clearcoatNormal = normalize( clearcoatNormal + ( broad.rgb - .5 ) * .22 * ( 1. - moist.b ) );
  #endif`

/**
 * Light that has been inside pasta, bread, meat or cooked vegetables comes out warmer, and it is what
 * lights their shaded sides. Without it a yellow noodle turns olive in its own shade, like clay.
 * Greens are left as they are, and so is anything grey.
 */
const warmth = /* glsl */ `
  float lit = dot( reflectedLight.directDiffuse + reflectedLight.indirectDiffuse, vec3( .2126, .7152, .0722 ) )
    / max( dot( diffuseColor.rgb, vec3( .2126, .7152, .0722 ) ), 1e-4 );
  float warm = ( 1. - smoothstep( ${DIM}, ${LIT}, lit ) )
    * smoothstep( .0, .14, ( diffuseColor.r - diffuseColor.g * .92 ) / max( diffuseColor.r, 1e-4 ) );
  vec3 within = mix( vec3( 1. ), ${INNER}, warm );
  reflectedLight.directDiffuse *= within;
  reflectedLight.indirectDiffuse *= within;`

/** Food raised from a photograph: moist where the forge found it wet, and dry where it did not. */
export class MoistMaterial extends FoodMaterial {
  readonly #poured: boolean
  /** `poured` when the bumps on its liquid are the liquid's own. */
  constructor(nature: Nature, place: Matrix4, poured: boolean) {
    super(nature, place, null)
    this.#poured = poured
  }
  override onBeforeCompile(shader: Parameters<FoodMaterial['onBeforeCompile']>[0]) {
    super.onBeforeCompile(shader)
    shader.uniforms.uPour = { value: this.#poured ? 1 : 0 }
    let fragment = swap(shader.fragmentShader, 'void main() {', 'uniform float uPour;\nvoid main() {')
    fragment = swap(
      fragment,
      '#include <roughnessmap_fragment>',
      `${ShaderChunk.roughnessmap_fragment}\n${wetness}`,
    )
    fragment = swap(fragment, '#include <clearcoat_normal_fragment_maps>', film)
    fragment = swap(
      fragment,
      '#include <lights_physical_fragment>',
      `#include <lights_physical_fragment>
  #ifdef USE_CLEARCOAT
    material.clearcoat *= moist.r;
    material.clearcoatRoughness = mix( material.clearcoatRoughness, .07, moist.b );
  #endif`,
    )
    fragment = swap(
      fragment,
      'vec3( 1., .97, .92 ) * shows * .42',
      'vec3( 1., .97, .92 ) * shows * .42 * moist.b',
    )
    fragment = swap(fragment, '#include <aomap_fragment>', `#include <aomap_fragment>\n${warmth}`)
    for (const name of ['radiance', 'clearcoatRadiance'])
      fragment = swap(fragment, `( ${name} + .1 )`, `( ${name} + ${VEIL} )`)
    shader.fragmentShader = fragment
  }
  override customProgramCacheKey() {
    return 'food-moist'
  }
}
