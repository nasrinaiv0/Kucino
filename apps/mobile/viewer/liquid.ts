import { type Matrix4, MeshPhysicalMaterial } from 'three'
import { swap } from './food.ts'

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

/**
 * The surface of a clear stock: reflections at full strength over almost no body,
 * with the drops of fat that make a broth look rich.
 */
export class LiquidMaterial extends MeshPhysicalMaterial {
  readonly #place: Matrix4
  readonly #fat: number
  readonly #edge: number
  constructor(body: number, place: Matrix4, fat: number, edge: number) {
    super()
    this.#edge = edge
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
    shader.uniforms.uEdge = { value: this.#edge }
    shader.vertexShader = swap(
      swap(
        shader.vertexShader,
        '#include <common>',
        '#include <common>\nuniform mat4 uPlace; varying vec3 vFood; varying vec3 vAcross; varying vec3 vAlong;',
      ),
      '#include <project_vertex>',
      `#include <project_vertex>
  vFood = ( uPlace * vec4( transformed, 1. ) ).xyz;
  vAcross = normalMatrix * vec3( uPlace[0][0], uPlace[1][0], uPlace[2][0] );
  vAlong = normalMatrix * vec3( uPlace[0][2], uPlace[1][2], uPlace[2][2] );`,
    )
    let fragment = swap(
      shader.fragmentShader,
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
    // Reflections must not fade with the body, so the blend is applied by hand.
    fragment = swap(fragment, '#include <premultiplied_alpha_fragment>', '')
    shader.fragmentShader = fragment
  }
  override customProgramCacheKey() {
    return 'liquid'
  }
}
