import { Mesh, PlaneGeometry, ShadowMaterial } from 'three'

const REACH = 6
/**
 * An invisible table that shows only the shadow a dish throws on it. The shadow
 * thins out with distance and before the foot of the canvas, so it never ends in
 * a line.
 */
export class Table extends Mesh<PlaneGeometry, ShadowMaterial> {
  #foot = { value: 1 }
  constructor() {
    super(new PlaneGeometry(1, 1), new ShadowMaterial({ color: 0x2a1a12, opacity: 0.74 }))
    this.receiveShadow = true
    this.visible = false
    this.renderOrder = -1
    this.material.onBeforeCompile = (shader) => {
      shader.uniforms.foot = this.#foot
      shader.vertexShader = shader.vertexShader.replace(
        'void main() {',
        'varying vec2 onTable;\nvoid main() {\n  onTable = position.xy;',
      )
      shader.fragmentShader = shader.fragmentShader
        .replace('void main() {', 'varying vec2 onTable;\nuniform float foot;\nvoid main() {')
        .replace(
          /}\s*$/,
          `  gl_FragColor.a *= (1. - smoothstep(.13, .3, length(onTable))) * smoothstep(0., foot, gl_FragCoord.y);\n}`,
        )
    }
  }
  /** `foot` is the height of the fade in device pixels, `radius` the dish's. */
  fit(radius: number, foot: number) {
    this.scale.setScalar(radius * REACH)
    this.#foot.value = foot
  }
  dispose() {
    this.geometry.dispose()
    this.material.dispose()
  }
}
