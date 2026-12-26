import { DoubleSide, MeshPhysicalMaterial } from 'three'
import { lamplit, swap, thinly } from './food.ts'

/**
 * Clear glass: almost nothing face on, a thicker look at the edges, and reflections
 * at full strength. Cheaper than real refraction, which would draw the dish twice.
 */
export class GlassMaterial extends MeshPhysicalMaterial {
  constructor(thick: boolean) {
    super()
    this.color.set('#dfe9e6')
    this.transparent = true
    this.premultipliedAlpha = true
    this.depthWrite = false
    this.side = DoubleSide
    this.opacity = thick ? 0.09 : 0.022
    this.roughness = 0.04
    this.ior = 1.5
    this.specularIntensity = 0.8
  }
  override onBeforeCompile(shader: Parameters<MeshPhysicalMaterial['onBeforeCompile']>[0]) {
    const fragment = swap(
      lamplit(shader.fragmentShader),
      'vec3 totalDiffuse = reflectedLight.directDiffuse + reflectedLight.indirectDiffuse;',
      `diffuseColor.a = mix( opacity, .15, pow( 1. - saturate( dot( normal, geometryViewDir ) ), 3. ) );
  vec3 totalDiffuse = ( reflectedLight.directDiffuse + reflectedLight.indirectDiffuse ) * diffuseColor.a;`,
    )
    // Reflections must not fade with the glass, so the blend is applied by hand.
    shader.fragmentShader = thinly(
      swap(fragment, '#include <premultiplied_alpha_fragment>', ''),
      'vec3( .5 )',
    )
  }
  override customProgramCacheKey() {
    return 'glass'
  }
}
