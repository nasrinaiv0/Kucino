import {
  type Color,
  Data3DTexture,
  LinearFilter,
  LinearMipmapLinearFilter,
  type Matrix4,
  MeshPhysicalMaterial,
  RepeatWrapping,
  RGBAFormat,
  ShaderChunk,
} from 'three'

/** How a food looks beyond its painted maps. Every share runs from 0 to 1. */
export type Nature = {
  /** Light that enters the flesh and leaves nearby, warmest where it fades. */
  soft: number
  /** Light that passes right through thin pieces such as leaves. */
  thin: number
  /** Fine surface grain, and larger uneven patches of colour and shine. */
  pores: number
  patches: number
  /** Colour strength. Real food is quieter than painted food. */
  vivid: number
  tint: Color
  /** How much painted-on stock to take out of the parts that sit in it. */
  steeped: number
  /** Softens harsh painted detail, in mipmap levels. */
  blur: number
}
/** Clear stock or syrup. Whatever lies below its level is seen through it. */
export type Bath = { level: number; color: Color; density: Color; vessel: boolean }

const CELLS = 32
let grain: Uint8Array<ArrayBuffer> | null = null
/** Tiling noise. Fixed seed, so a dish looks the same every time. */
function noise() {
  if (grain) return grain
  grain = new Uint8Array(CELLS ** 3 * 4)
  let seed = 20261222
  for (let i = 0; i < grain.length; i++) {
    seed = (Math.imul(seed ^ (seed >>> 15), 0x2c1b3c6d) + 0x9e3779b9) | 0
    grain[i] = (seed >>> 13) & 255
  }
  return grain
}
function poreTexture() {
  const texture = new Data3DTexture(noise(), CELLS, CELLS, CELLS)
  texture.format = RGBAFormat
  texture.wrapS = texture.wrapT = texture.wrapR = RepeatWrapping
  texture.magFilter = LinearFilter
  // Mipmaps fade the grain out with distance, so it never shimmers.
  texture.minFilter = LinearMipmapLinearFilter
  texture.generateMipmaps = true
  texture.needsUpdate = true
  return texture
}

export function swap(source: string, from: string, to: string) {
  if (!source.includes(from)) throw new Error(`Shader changed: ${from}`)
  return source.replace(from, to)
}
const DIFFUSE = 'reflectedLight.directDiffuse += irradiance * diffuseBRDF * ( 1.0 - F );'
// Light wraps furthest in red, which gives flesh its warm edge between lit and dark.
const softened = /* glsl */ `
  float facing = dot( mix( geometryNormal, foodSmooth, uSoft * .55 ), directLight.direction );
  vec3 wrap = uSoft * vec3( .72, .4, .24 );
  vec3 entered = saturate( ( facing + wrap ) / ( ( 1. + wrap ) * ( 1. + wrap ) ) );
  vec3 through = saturate( -facing ) * uThin * diffuseBRDF * vec3( 1.1, 1.15, .6 );
  reflectedLight.directDiffuse += directLight.color * ( entered * diffuseBRDF + through ) * ( 1.0 - F );`
const colour = /* glsl */ `
  vec4 fine = texture( uPores, vFood * 72. );
  vec4 broad = texture( uPores, vFood.zxy * 7.3 + .31 ) * .62 + texture( uPores, vFood.yzx * 17.9 ) * .38;
  float luma = dot( diffuseColor.rgb, vec3( .2126, .7152, .0722 ) );
  diffuseColor.rgb = max( mix( vec3( luma ), diffuseColor.rgb, uVivid ), 0. ) * uTint;
  diffuseColor.rgb *= 1. + ( broad.a - .5 ) * uPatches * vec3( .8, 1., 1.25 ) + ( fine.a - .5 ) * uPores2;`
const sunken = /* glsl */ `
  // The outside of the bowl is below the level too, but it is dry.
  float under = ( uLevel - vFood.y ) * mix( 1., smoothstep( 0., .12, vFoodSide.y ), uVessel );
  float seen = 1.;
  if ( under > 0. ) {
    float slant = max( .4, abs( dot( normalize( vFoodUp ), vec3( 0., 0., 1. ) ) ) );
    // The models are painted with stock where they sit in it. The stock now does
    // that itself, so most of the painted tint is taken back out.
    float plain = dot( diffuseColor.rgb, vec3( .3, .5, .2 ) );
    diffuseColor.rgb = mix( diffuseColor.rgb, plain * vec3( 1.22, 1.12, .96 ), uSteeped * ( 1. - uVessel ) * smoothstep( 0., .003, under ) );
    vec3 clear = exp( -uDensity * under / slant );
    // Light has crossed the stock twice by the time it returns from the bottom.
    diffuseColor.rgb = mix( uBath, diffuseColor.rgb * .9, clear );
    seen = 0.;
  }`

export class FoodMaterial extends MeshPhysicalMaterial {
  readonly pores = poreTexture()
  readonly #nature: Nature
  readonly #place: Matrix4
  readonly #bath: Bath | null
  constructor(nature: Nature, place: Matrix4, bath: Bath | null) {
    super()
    this.#nature = nature
    this.#place = place
    this.#bath = bath
  }
  override onBeforeCompile(shader: Parameters<MeshPhysicalMaterial['onBeforeCompile']>[0]) {
    const nature = this.#nature
    const bath = this.#bath
    Object.assign(shader.uniforms, {
      uPlace: { value: this.#place },
      uPores: { value: this.pores },
      uPores2: { value: nature.pores * 0.5 },
      uGrain: { value: nature.pores },
      uPatches: { value: nature.patches },
      uVivid: { value: nature.vivid },
      uTint: { value: nature.tint },
      uBlur: { value: nature.blur },
      uSoft: { value: nature.soft },
      uThin: { value: nature.thin },
      ...(bath && {
        uLevel: { value: bath.level },
        uBath: { value: bath.color },
        uVessel: { value: bath.vessel ? 1 : 0 },
        uSteeped: { value: nature.steeped },
        uDensity: { value: bath.density },
      }),
    })
    let vertex = shader.vertexShader
    vertex = swap(
      vertex,
      '#include <common>',
      '#include <common>\nuniform mat4 uPlace; varying vec3 vFood; varying vec3 vFoodUp; varying vec3 vFoodSide;',
    )
    vertex = swap(
      vertex,
      '#include <project_vertex>',
      `#include <project_vertex>
  vFood = ( uPlace * vec4( transformed, 1. ) ).xyz;
  vFoodUp = normalize( normalMatrix * vec3( uPlace[0][1], uPlace[1][1], uPlace[2][1] ) );
  vFoodSide = normalize( mat3( uPlace ) * objectNormal );`,
    )
    shader.vertexShader = vertex
    let fragment = shader.fragmentShader
    fragment = swap(
      fragment,
      '#include <common>',
      `#include <common>
precision highp sampler3D;
uniform sampler3D uPores; uniform float uPores2, uGrain, uPatches, uVivid, uSoft, uThin, uBlur; uniform vec3 uTint;
${bath ? 'uniform float uLevel, uVessel, uSteeped; uniform vec3 uBath, uDensity;' : ''}
varying vec3 vFood; varying vec3 vFoodUp; varying vec3 vFoodSide; vec3 foodSmooth;`,
    )
    fragment = swap(
      fragment,
      '#include <lights_physical_pars_fragment>',
      swap(ShaderChunk.lights_physical_pars_fragment, DIFFUSE, softened),
    )
    fragment = swap(
      fragment,
      '#include <map_fragment>',
      swap(ShaderChunk.map_fragment, 'texture2D( map, vMapUv )', 'texture2D( map, vMapUv, uBlur )'),
    )
    fragment = swap(
      fragment,
      '#include <color_fragment>',
      `#include <color_fragment>\n${colour}\n${bath ? sunken : ''}`,
    )
    fragment = swap(
      fragment,
      '#include <roughnessmap_fragment>',
      `#include <roughnessmap_fragment>
  roughnessFactor = clamp( roughnessFactor * ( 1. + ( broad.r - .5 ) * uPatches * 2.4 ), .04, 1. );
  ${bath ? 'roughnessFactor = mix( 1., roughnessFactor, seen );' : ''}`,
    )
    fragment = swap(
      fragment,
      '#include <normal_fragment_maps>',
      `foodSmooth = normal;
  #include <normal_fragment_maps>
  normal = normalize( normal + ( fine.rgb - .5 ) * uGrain );`,
    )
    if (bath)
      fragment = swap(
        fragment,
        '#include <lights_physical_fragment>',
        `#include <lights_physical_fragment>
  // Wet shine belongs to the surface of the stock, not to what is under it.
  material.specularF90 *= seen;
  material.specularColor *= seen;
  material.specularColorBlended *= seen;
  #ifdef USE_CLEARCOAT
    material.clearcoat *= seen;
  #endif`,
      )
    shader.fragmentShader = fragment
  }
  override customProgramCacheKey() {
    return this.#bath ? 'food-bath' : 'food'
  }
}
