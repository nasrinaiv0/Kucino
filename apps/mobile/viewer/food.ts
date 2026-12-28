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
  type Vector4,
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
  /** Radius of an open bowl of liquid, which catches a soft light. Zero for all else. */
  gleam: number
}
/** Clear stock or syrup. Whatever lies below its level is seen through it. */
export type Bath = {
  level: number
  color: Color
  density: Color
  vessel: boolean
  /** How much light the walls send back in: 1 for a deep bowl, near 0 for a plate. */
  walls: number
  /** How the surface leans and hollows as the bowl moves. See LiquidMaterial. */
  tide: Vector4
}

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

// A shader sees the lamp as a single point and would mirror it as a hard dot, or as a dozen
// dots once the resting picture averages many lamps. The reflected room already holds the
// lamp at its true, soft size, so only that is mirrored. It is also less work per pixel.
// Devices that cannot store that room keep the dot, as it is all the shine they have.
const unpointed = [
  'clearcoatSpecularDirect += ccIrradiance * BRDF_GGX_Clearcoat( directLight.direction, geometryViewDir, geometryClearcoatNormal, material );',
  'reflectedLight.directSpecular += irradiance * specularBRDF * material.multiScatteringCompensation;',
].reduce(
  (source, dot) => swap(source, dot, `\n#ifndef USE_ENVMAP\n${dot}\n#endif\n`),
  ShaderChunk.lights_physical_pars_fragment,
)
/**
 * How anything glossy mirrors the room: the lamp at full strength, as film would see it, and
 * the dim walls held back, or their even veil greys every glaze.
 */
export function lamplit(source: string) {
  const mirrored = (name: string) =>
    `${name} *= ${name} / ( ${name} + ${VEIL} ) * ( 1. + ${LAMP} * ${name} * ${name} / ( ${name} * ${name} + 1. ) );`
  return swap(
    swap(source, '#include <lights_physical_pars_fragment>', unpointed),
    '#include <lights_fragment_maps>',
    `#include <lights_fragment_maps>
  #ifdef RE_IndirectSpecular
    ${mirrored('radiance')}
    ${mirrored('clearcoatRadiance')}
  #endif`,
  )
}
/**
 * A blend is added to the picture after both have been turned into screen colours, where a
 * faint film counts for far more than it should: glass and stock lit up like lamps while a
 * dish was turned. This works out what the film should add over a backdrop like the one it
 * usually lies on. The resting picture blends in light, and there this changes nothing.
 */
export function thinly(source: string, backdrop: string) {
  return swap(
    swap(source, '#include <tonemapping_fragment>', ''),
    '#include <colorspace_fragment>',
    `vec3 behind = ${backdrop} * ( 1. - gl_FragColor.a );
  gl_FragColor.rgb += behind;
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  vec3 shown = gl_FragColor.rgb;
  gl_FragColor.rgb = ${backdrop};
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  gl_FragColor.rgb = max( shown - gl_FragColor.rgb * ( 1. - gl_FragColor.a ), 0. );`,
  )
}
export function swap(source: string, from: string, to: string) {
  if (!source.includes(from)) throw new Error(`Shader changed: ${from}`)
  return source.replace(from, to)
}
/** Soft light of the room that enters the food from every side. */
const ROOM = '.42'
const EDGE = '.4'
/** How far bright reflections are lifted above what the room map stores. */
const LAMP = '1.6'
/** Reflected light about this strong is halved. Anything much brighter is left alone. */
const VEIL = '.1'
const DIFFUSE = 'reflectedLight.directDiffuse += irradiance * diffuseBRDF * ( 1.0 - F );'
// Light wraps furthest in red, which gives flesh its warm edge between lit and dark.
const softened = /* glsl */ `
  float facing = dot( mix( geometryNormal, foodSmooth, uSoft * .55 ), directLight.direction );
  vec3 wrap = uSoft * vec3( .72, .4, .24 );
  vec3 entered = saturate( ( facing + wrap ) / ( ( 1. + wrap ) * ( 1. + wrap ) ) );
  vec3 through = saturate( -facing ) * uThin * diffuseBRDF * vec3( 1.1, 1.15, .6 );
  // The forge measured how much light crosses the food here. Deeper colours survive it best.
  through += saturate( .45 - facing * .55 ) * foodCarry * diffuseBRDF * ( .7 + .3 * diffuseBRDF * PI );
  reflectedLight.directDiffuse += directLight.color * ( entered * diffuseBRDF + through ) * ( 1.0 - F );`
const colour = /* glsl */ `
  // Opaque models keep the share of light the food blocks in alpha.
  #if defined( USE_COLOR_ALPHA ) && defined( OPAQUE )
    foodCarry = 1. - vColor.a;
  #endif
  vec4 fine = texture( uPores, vFood * 72. );
  vec4 broad = texture( uPores, vFood.zxy * 7.3 + .31 ) * .62 + texture( uPores, vFood.yzx * 17.9 ) * .38;
  float luma = dot( diffuseColor.rgb, vec3( .2126, .7152, .0722 ) );
  diffuseColor.rgb = max( mix( vec3( luma ), diffuseColor.rgb, uVivid ), 0. ) * uTint;
  diffuseColor.rgb *= 1. + ( broad.a - .5 ) * uPatches * vec3( .8, 1., 1.25 ) + ( fine.a - .5 ) * uPores2;`
// Ripples focus light into a moving web on whatever lies below them.
const web = /* glsl */ `
float foodWeb( vec2 p ) {
  p += .35 * vec2( sin( p.y * 1.3 + 1.7 ), sin( p.x * 1.1 + 4.2 ) );
  float a = sin( p.x * 1.7 + 1.3 * sin( p.y * .9 ) ) + sin( p.y * 1.9 + 1.2 * sin( p.x * .8 + 2. ) );
  float b = sin( p.x * 1.1 - p.y * 1.5 + 1.1 * sin( p.y * 1.2 ) );
  return pow( 1. - abs( a + b ) * .333, 6. );
}`
const sunken = /* glsl */ `
  // The outside of the bowl is below the level too, but it is dry.
  float tide = uLevel + dot( uTide.xy, vFood.xz ) + uTide.z + uTide.w * dot( vFood.xz, vFood.xz );
  float under = ( mix( uLevel, tide, uVessel ) - vFood.y ) * mix( 1., smoothstep( 0., .12, vFoodSide.y ), uVessel );
  float seen = 1.;
  if ( under > 0. ) {
    float slant = max( .4, abs( dot( normalize( vFoodUp ), vec3( 0., 0., 1. ) ) ) );
    // The models are painted with stock where they sit in it. The stock now does
    // that itself, so most of the painted tint is taken back out.
    float plain = dot( diffuseColor.rgb, vec3( .3, .5, .2 ) );
    diffuseColor.rgb = mix( diffuseColor.rgb, plain * vec3( 1.22, 1.12, .96 ), uSteeped * ( 1. - uVessel ) * smoothstep( 0., .003, under ) );
    vec3 clear = exp( -uDensity * under / slant );
    // Light has crossed the stock twice by the time it returns from the bottom.
    float shallow = exp( -under * 34. );
    vec3 body = uBath * mix( vec3( .58, .5, .4 ), vec3( 1.12 ), shallow );
    diffuseColor.rgb = mix( body, diffuseColor.rgb * .94, clear );
    diffuseColor.rgb *= 1. + .3 * foodWeb( vFood.xz * 120. ) * smoothstep( 0., .004, under ) * ( .35 + .65 * shallow );
    seen = 0.;
  }`

// A flat liquid would mirror one dull spot of the room. A soft light near the table gives
// it a long, gentle gleam that drifts and bends with the surface.
const gleam = /* glsl */ `
  if ( uGleam > 0. ) {
    vec3 level = reflect( -geometryViewDir, normalize( vFoodUp ) );
    vec3 mirrored = reflect( -geometryViewDir, normalize( mix( foodSmooth, normal, .4 ) ) );
    vec3 tall = normalize( cross( level, vec3( 1., 0., 0. ) ) );
    vec3 meets = vGleam + mirrored * 2.4 / max( .2, dot( mirrored, level ) );
    vec2 away = vec2( meets.x + .3, dot( meets, tall ) * -sign( tall.y ) - .24 );
    away.y += .34 * away.x * away.x;
    float shows = exp( -dot( away * vec2( 2.7, 8.5 ), away * vec2( 2.7, 8.5 ) ) );
    shows *= smoothstep( .98, .7, length( vFood.xz ) / uGleam );
    reflectedLight.directSpecular += vec3( 1., .97, .92 ) * shows * .42;
  }`
// At rest the even fill light gives way to many small ones, and the bowl hides most of
// them from what lies in the stock. Its pale walls send some of that light back in,
// and always enough of it to keep the stock warm while the bowl is turned.
const walls = /* glsl */ `
  #if NUM_HEMI_LIGHTS > 0
    float dim = max( .34, 1. - hemisphereLights[ 0 ].skyColor.g );
    reflectedLight.indirectDiffuse += ( 1. - seen ) * dim * uWalls * vec3( 4.3, 3.3, 1.45 ) * BRDF_Lambert( diffuseColor.rgb );
  #endif`
const dry = /* glsl */ `
  // Wet shine belongs to the surface of the stock, not to what is under it.
  material.specularF90 *= seen;
  material.specularColor *= seen;
  material.specularColorBlended *= seen;
  #ifdef USE_CLEARCOAT
    material.clearcoat *= seen;
  #endif`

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
      uGleam: { value: nature.gleam },
      ...(bath && {
        uLevel: { value: bath.level },
        uTide: { value: bath.tide },
        uWalls: { value: bath.walls },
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
      '#include <common>\nuniform mat4 uPlace; uniform float uGleam; varying vec3 vGleam; varying vec3 vFood; varying vec3 vFoodUp; varying vec3 vFoodSide;',
    )
    vertex = swap(
      vertex,
      '#include <project_vertex>',
      `#include <project_vertex>
  vFood = ( uPlace * vec4( transformed, 1. ) ).xyz;
  vFoodUp = normalize( normalMatrix * vec3( uPlace[0][1], uPlace[1][1], uPlace[2][1] ) );
  vFoodSide = normalize( mat3( uPlace ) * objectNormal );
  vGleam = vFoodUp * vFood.y + normalize( normalMatrix * vec3( uPlace[0][0], uPlace[1][0], uPlace[2][0] ) ) * vFood.x
    + normalize( normalMatrix * vec3( uPlace[0][2], uPlace[1][2], uPlace[2][2] ) ) * vFood.z;
  vGleam /= max( uGleam, 1e-6 );`,
    )
    shader.vertexShader = vertex
    let fragment = shader.fragmentShader
    fragment = swap(
      fragment,
      '#include <common>',
      `#include <common>
precision highp sampler3D;
uniform sampler3D uPores; uniform float uPores2, uGrain, uPatches, uVivid, uSoft, uThin, uBlur, uGleam; uniform vec3 uTint; varying vec3 vGleam;
${bath ? 'uniform float uLevel, uVessel, uSteeped, uWalls; uniform vec3 uBath, uDensity; uniform vec4 uTide;' : ''}
varying vec3 vFood; varying vec3 vFoodUp; varying vec3 vFoodSide; vec3 foodSmooth; float foodCarry = 0.;
${bath ? web : ''}`,
    )
    fragment = swap(lamplit(fragment), DIFFUSE, softened)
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
    fragment = swap(
      fragment,
      '#include <emissivemap_fragment>',
      `#include <emissivemap_fragment>
  totalEmissiveRadiance += diffuseColor.rgb * mix( vec3( 1. ), diffuseColor.rgb, .35 ) * foodCarry * ${ROOM};`,
    )
    fragment = swap(
      fragment,
      '#include <lights_physical_fragment>',
      `#include <lights_physical_fragment>
  // At its edges a glaze mirrors the plate and its neighbours, not the bright room.
  #ifdef USE_CLEARCOAT
    material.clearcoatF90 = ${EDGE};
  #endif
  material.specularF90 *= ${EDGE};
  ${bath ? dry : ''}`,
    )
    fragment = swap(
      fragment,
      '#include <lights_fragment_end>',
      `#include <lights_fragment_end>\n${gleam}\n${bath ? walls : ''}`,
    )
    shader.fragmentShader = fragment
  }
  override customProgramCacheKey(): string {
    return this.#bath ? 'food-bath' : 'food'
  }
}
