import { MeshPhysicalMaterial, type MeshStandardMaterial } from 'three'
import { lamplit, swap, thinly } from './food.ts'

// A drop is a small lens. Light that enters on the side of the lamp is gathered on the far side,
// so a real drop is darker towards the light and bright away from it, the reverse of a bead.
const lens = /* glsl */ `
  float dark = pow( 1. - saturate( dot( normal, geometryViewDir ) ), 3. ) * .2;
  vec3 gathered = vec3( 0. );
  #if NUM_DIR_LIGHTS > 0
    vec3 bed = normalize( vBed );
    vec3 lamp = directionalLights[ 0 ].direction;
    vec3 aside = lamp - bed * dot( lamp, bed );
    float lean = dot( normal - bed * dot( normal, bed ), aside / max( length( aside ), 1e-3 ) );
    dark += smoothstep( .02, .7, lean ) * .3;
    gathered = directionalLights[ 0 ].color * RECIPROCAL_PI * saturate( dot( bed, lamp ) ) * smoothstep( .02, .75, -lean ) * GATHERED;
  #endif
  diffuseColor.a = saturate( opacity + dark );
  vec3 totalDiffuse = ( reflectedLight.directDiffuse + reflectedLight.indirectDiffuse ) * opacity + diffuseColor.rgb * gathered;`
const STRENGTH = '.42'

/** Clear drops of water, stock or oil. The forge keeps the lie of the food under each in its colour. */
export class DewMaterial extends MeshPhysicalMaterial {
  constructor(source: MeshStandardMaterial) {
    super()
    this.color.copy(source.color)
    this.opacity = source.opacity
    this.roughness = source.roughness
    this.vertexColors = true
    this.transparent = true
    this.premultipliedAlpha = true
    this.depthWrite = false
    this.ior = 1.36
    this.envMapIntensity = 1.25
  }
  override onBeforeCompile(shader: Parameters<MeshPhysicalMaterial['onBeforeCompile']>[0]) {
    shader.vertexShader = swap(
      swap(shader.vertexShader, '#include <common>', '#include <common>\nvarying vec3 vBed;'),
      '#include <color_vertex>',
      '#include <color_vertex>\nvBed = normalMatrix * ( color.rgb * 2. - 1. );',
    )
    let fragment = swap(
      lamplit(shader.fragmentShader),
      '#include <common>',
      '#include <common>\nvarying vec3 vBed;',
    )
    fragment = swap(fragment, '#include <color_fragment>', '')
    fragment = swap(
      fragment,
      'vec3 totalDiffuse = reflectedLight.directDiffuse + reflectedLight.indirectDiffuse;',
      lens.replace('GATHERED', STRENGTH),
    )
    // Reflections must not fade with the drop, so the blend is applied by hand.
    shader.fragmentShader = thinly(
      swap(fragment, '#include <premultiplied_alpha_fragment>', ''),
      'vec3( .3 )',
    )
  }
  override customProgramCacheKey() {
    return 'dew'
  }
}
