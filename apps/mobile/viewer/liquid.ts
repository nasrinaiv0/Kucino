import { type Matrix4, MeshPhysicalMaterial, type Vector4 } from 'three'
import { lamplit, swap, thinly } from './food.ts'

const head = /* glsl */ `
varying vec3 vFood; uniform float uFat, uEdge;
vec2 speck( vec2 p ) {
  vec3 q = fract( vec3( p.xyx ) * vec3( .1031, .103, .0973 ) );
  q += dot( q, q.yzx + 33.33 );
  return fract( ( q.xx + q.yz ) * q.zy );
}
float swell( vec2 p ) { return sin( p.x * 1.7 + sin( p.y * 1.1 ) * 1.3 ) * sin( p.y * 1.9 + sin( p.x * .8 ) ); }
// Flat drops of fat: one at most per cell. Returns its slope, and how much it covers.
// They drift together, so most of the surface is clear and a few patches are crowded.
vec3 drops( vec2 p, float most ) {
  vec2 cell = floor( p );
  vec3 found = vec3( 0. );
  for ( int y = -1; y <= 1; y++ ) for ( int x = -1; x <= 1; x++ ) {
    vec2 at = cell + vec2( x, y );
    vec2 lot = speck( at );
    float size = most * lot.x * lot.x * lot.x * smoothstep( -.1, .75, swell( at * .34 + most * 9. ) );
    if ( size < .05 ) continue;
    vec2 away = p - at - .5 - ( speck( at + 19.7 ) - .5 ) * .7;
    float d = length( away ) / size;
    float inside = 1. - smoothstep( .86, 1., d );
    float edge = smoothstep( .45, .93, d ) * inside;
    if ( inside > found.z ) found = vec3( away / max( length( away ), 1e-4 ) * edge, inside );
  }
  return found;
}`
const surface = /* glsl */ `
  vec2 at = vFood.xz;
  vec3 fat = drops( at * 96., .6 ) * uFat;
  vec3 fine = drops( at * 230. + 7.3, .5 ) * uFat;
  vec2 slope = fat.xy * .34 + fine.xy * .26 * ( 1. - fat.z );
  slope += .02 * vec2( swell( at * 210. ), swell( at.yx * 190. + 4. ) );
  // Long, low waves break the window's reflection into streaks.
  slope += .05 * vec2( swell( at * vec2( 62., 38. ) + 3. ), swell( at.yx * vec2( 44., 58. ) + 9. ) );
  // The stock climbs the wall a little where it meets the bowl.
  float reach = length( at );
  slope -= at / max( reach, 1e-4 ) * .5 * smoothstep( uEdge * .955, uEdge, reach );
  float oil = max( fat.z, fine.z );
  float cloud = .5 + .5 * swell( at * 74. + 2.1 ) * swell( at * 31. );
  diffuseColor.rgb = mix( diffuseColor.rgb, vec3( .72, .47, .2 ), oil * .3 );
  diffuseColor.a = clamp( opacity * ( .7 + .6 * cloud ) + oil * .1, 0., 1. );`

// The lamp's soft reflection lying on the stock, back and to the left. It is spread out by
// the waves and broken by the food standing in it, so it never has a shape of its own.
const sheen = /* glsl */ `
  vec3 across = normalize( vAcross ), along = normalize( vAlong );
  vec3 still = reflect( -geometryViewDir, normalize( cross( along, across ) ) );
  vec3 mirrored = reflect( -geometryViewDir, normal );
  vec3 tall = normalize( cross( still, vec3( 1., 0., 0. ) ) );
  vec3 meets = ( across * at.x + along * at.y ) / uEdge + mirrored * 4.5 / max( .2, dot( mirrored, still ) );
  vec2 off = vec2( meets.x + .34, dot( meets, tall ) * -sign( tall.y ) - .12 ) * vec2( 2.6, 5.5 );
  reflectedLight.directSpecular += vec3( 1., .95, .86 ) * ( .15 + .17 * uFat ) * exp( -dot( off, off ) );`

/**
 * The surface of a clear stock: reflections at full strength over almost no body,
 * with the drops of fat that make a broth look rich.
 */
export class LiquidMaterial extends MeshPhysicalMaterial {
  readonly #place: Matrix4
  readonly #fat: number
  /** Radius of the surface, and the height it rests at. */
  readonly edge: number
  readonly level: number
  /** A soup moves freely in its bowl. A spoonful of syrup stays where it was poured. */
  readonly soup: boolean
  /** Slope in both directions, change of height at the middle, and how far spinning hollows it. */
  readonly tide: Vector4
  constructor(body: number, place: Matrix4, fat: number, edge: number, level: number, tide: Vector4) {
    super()
    this.edge = edge
    this.level = level
    this.soup = fat > 0
    this.tide = tide
    this.#fat = fat
    this.#place = place
    this.transparent = true
    this.premultipliedAlpha = true
    this.depthWrite = false
    this.opacity = body
    this.roughness = 0.05
    this.ior = 1.46
    this.envMapIntensity = 1.7
  }
  override onBeforeCompile(shader: Parameters<MeshPhysicalMaterial['onBeforeCompile']>[0]) {
    shader.uniforms.uPlace = { value: this.#place }
    shader.uniforms.uFat = { value: this.#fat }
    shader.uniforms.uEdge = { value: this.edge }
    shader.uniforms.uTide = { value: this.tide }
    shader.vertexShader = swap(
      swap(
        shader.vertexShader,
        '#include <common>',
        '#include <common>\nuniform mat4 uPlace; uniform vec4 uTide; uniform float uEdge; varying vec3 vFood; varying vec3 vAcross; varying vec3 vAlong;',
      ),
      '#include <project_vertex>',
      `vFood = ( uPlace * vec4( transformed, 1. ) ).xyz;
  // Spinning hollows the middle and lifts the edge, by as much as each other. The edge
  // reaches a little further out, because the bowl widens there.
  float hollow = uTide.w * ( dot( vFood.xz, vFood.xz ) - .5 * uEdge * uEdge );
  transformed += inverse( mat3( uPlace ) ) * vec3( vFood.x * hollow / uEdge, hollow, vFood.z * hollow / uEdge );
  #include <project_vertex>
  vAcross = normalMatrix * vec3( uPlace[0][0], uPlace[1][0], uPlace[2][0] );
  vAlong = normalMatrix * vec3( uPlace[0][2], uPlace[1][2], uPlace[2][2] );`,
    )
    let fragment = swap(
      lamplit(shader.fragmentShader),
      '#include <common>',
      `#include <common>\n${head}
varying vec3 vAcross; varying vec3 vAlong;`,
    )
    fragment = swap(fragment, '#include <color_fragment>', surface)
    fragment = swap(
      fragment,
      '#include <normal_fragment_maps>',
      'normal = normalize( normal + normalize( vAcross ) * slope.x + normalize( vAlong ) * slope.y );',
    )
    fragment = swap(
      fragment,
      'vec3 totalDiffuse = reflectedLight.directDiffuse + reflectedLight.indirectDiffuse;',
      'vec3 totalDiffuse = ( reflectedLight.directDiffuse + reflectedLight.indirectDiffuse ) * diffuseColor.a;',
    )
    fragment = swap(fragment, '#include <lights_fragment_end>', `#include <lights_fragment_end>\n${sheen}`)
    // Reflections must not fade with the body, so the blend is applied by hand.
    fragment = swap(fragment, '#include <premultiplied_alpha_fragment>', '')
    shader.fragmentShader = thinly(fragment, 'vec3( .42, .27, .1 )')
  }
  override customProgramCacheKey() {
    return 'liquid'
  }
}
