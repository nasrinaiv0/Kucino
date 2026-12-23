import {
  type Color,
  Group,
  InstancedBufferAttribute,
  InstancedMesh,
  Matrix4,
  MeshPhysicalMaterial,
  Quaternion,
  SphereGeometry,
  Vector3,
} from 'three'
import type { Rim } from './contents.ts'
import { swap } from './food.ts'
import { clamp } from './motion.ts'

const UP = new Vector3(0, 1, 0)
/** Slower than life, or the eye would miss a fall of a few centimetres. */
const FALL = 5.2
/** Drops for each millisecond of a full pour. */
const FLOW = 0.3
const TOWARDS = 0.4
const LIES = 900
const FADES = 700
type Drop = {
  at: Vector3
  speed: Vector3
  size: number
  /** How it lies once it lands: turned, and longer one way than the other. */
  turn: number
  long: number
  /** Milliseconds since it landed, or -1 while it flies. Null when it is not in use. */
  landed: number | null
}

/** Drops thrown over the rim. They fly, land, spread a little and fade into the table. */
export class Spill {
  readonly root = new Group()
  readonly #mesh: InstancedMesh<SphereGeometry, MeshPhysicalMaterial>
  readonly #drops: Drop[]
  readonly #fade: InstancedBufferAttribute
  readonly #canvas = { value: new Vector3(1, 1, 1) }
  readonly #rim: Rim
  #next = 0
  #owed = 0
  constructor(color: Color, body: number, rim: Rim, most: number) {
    this.#rim = rim
    this.#drops = Array.from({ length: most }, () => ({
      at: new Vector3(),
      speed: new Vector3(),
      size: 0,
      turn: 0,
      long: 1,
      landed: null,
    }))
    const material = new MeshPhysicalMaterial({
      color,
      transparent: true,
      opacity: body,
      roughness: 0.05,
      ior: 1.4,
      envMapIntensity: 1.2,
      premultipliedAlpha: true,
      depthWrite: false,
    })
    material.onBeforeCompile = (shader) => {
      shader.uniforms.canvas = this.#canvas
      shader.vertexShader = swap(
        swap(
          shader.vertexShader,
          '#include <common>',
          '#include <common>\nattribute float fade; varying float vFade;',
        ),
        '#include <begin_vertex>',
        '#include <begin_vertex>\nvFade = fade;',
      )
      let fragment = swap(
        shader.fragmentShader,
        '#include <common>',
        '#include <common>\nuniform vec3 canvas; varying float vFade;',
      )
      // Light passes through the middle of a drop and piles up at its edge. Its shine is
      // never thinned by the body, so the blend is applied by hand.
      fragment = swap(
        fragment,
        'vec3 totalDiffuse = reflectedLight.directDiffuse + reflectedLight.indirectDiffuse;',
        `float edge = pow( 1. - saturate( dot( normal, geometryViewDir ) ), 1.6 );
  vec2 inside = min( gl_FragCoord.xy, canvas.xy - gl_FragCoord.xy );
  float shown = vFade * smoothstep( 0., canvas.z, min( inside.x, inside.y ) );
  diffuseColor.a = shown * mix( opacity * opacity, opacity, edge );
  vec3 totalDiffuse = ( reflectedLight.directDiffuse + reflectedLight.indirectDiffuse ) * diffuseColor.a;`,
      )
      fragment = swap(
        fragment,
        '#include <opaque_fragment>',
        'outgoingLight = totalDiffuse + ( outgoingLight - totalDiffuse ) * shown;\n#include <opaque_fragment>',
      )
      shader.fragmentShader = swap(fragment, '#include <premultiplied_alpha_fragment>', '')
    }
    this.#mesh = new InstancedMesh(new SphereGeometry(1, 14, 10), material, most)
    this.#fade = new InstancedBufferAttribute(new Float32Array(most), 1)
    this.#mesh.geometry.setAttribute('fade', this.#fade)
    this.#mesh.frustumCulled = false
    this.#mesh.renderOrder = 2
    this.#mesh.visible = false
    this.root.add(this.#mesh)
  }
  /** How many are in the air or on the table. */
  get drops() {
    return this.#drops.filter((drop) => drop.landed !== null).length
  }
  /** Throws drops over the side the liquid climbed. `angle` runs from right to viewer. */
  pour(amount: number, angle: number, ms: number, lean: number) {
    this.#owed += clamp(amount) * ms * FLOW
    const { radius, height } = this.#rim
    for (; this.#owed >= 1; this.#owed--) {
      const drop = this.#drops[this.#next]
      this.#next = (this.#next + 1) % this.#drops.length
      if (!drop) return
      // Most of it runs towards the viewer, where the table shows.
      const way = angle + (Math.random() + Math.random() - 1) * 0.85 + Math.cos(angle) * TOWARDS
      const out = new Vector3(Math.cos(way), 0, Math.sin(way))
      drop.at.copy(out).multiplyScalar(radius * (0.95 + Math.random() * 0.06))
      drop.at.y = height + out.x * radius * Math.sin(lean)
      drop.speed.copy(out).multiplyScalar(radius * (0.25 + Math.random() * 1.15))
      drop.speed.y = radius * (0.5 + Math.random() * 3.2) * (0.5 + 0.5 * clamp(amount))
      // Many fine drops and a few heavy ones, as liquid breaks up.
      drop.size = radius * (0.007 + 0.034 * Math.random() ** 4)
      drop.turn = Math.random() * Math.PI
      drop.long = 1 + Math.random() * 0.7
      drop.landed = -1
    }
  }
  advance(ms: number) {
    const time = Math.min(ms, 50) / 1000
    for (const drop of this.#drops) {
      if (drop.landed === null) continue
      if (drop.landed >= 0) {
        drop.landed += ms
        if (drop.landed > LIES + FADES) drop.landed = null
        continue
      }
      drop.speed.y -= FALL * time
      drop.at.addScaledVector(drop.speed, time)
      if (drop.at.y > this.#rim.table) continue
      drop.at.y = this.#rim.table
      drop.landed = 0
    }
  }
  lay(width: number, height: number, fade: number) {
    this.#canvas.value.set(width, height, Math.max(1, fade))
    const place = new Matrix4()
    const turn = new Quaternion()
    const size = new Vector3()
    const along = new Vector3()
    let any = false
    for (const [i, drop] of this.#drops.entries()) {
      const { at, speed, landed } = drop
      if (landed === null) {
        this.#fade.setX(i, 0)
        this.#mesh.setMatrixAt(i, place.makeScale(0, 0, 0))
        continue
      }
      any = true
      if (landed < 0) {
        // A falling drop is drawn out along its path.
        const stretch = 1 + Math.min(1.6, speed.length() / (this.#rim.radius * 9))
        turn.setFromUnitVectors(UP, along.copy(speed).normalize())
        size.set(drop.size / Math.sqrt(stretch), drop.size * stretch, drop.size / Math.sqrt(stretch))
        this.#fade.setX(i, 1)
      } else {
        const spread = 1 + 0.9 * (1 - Math.exp(-landed / 70))
        turn.setFromAxisAngle(UP, drop.turn)
        size.set(drop.size * spread * drop.long, drop.size * 0.42, drop.size * spread)
        this.#fade.setX(i, 1 - clamp((landed - LIES) / FADES))
      }
      this.#mesh.setMatrixAt(i, place.compose(at, turn, size))
    }
    this.#mesh.visible = any
    this.#mesh.instanceMatrix.needsUpdate = true
    this.#fade.needsUpdate = true
  }
  clear() {
    for (const drop of this.#drops) drop.landed = null
    this.#owed = 0
    this.#mesh.visible = false
  }
  dispose() {
    this.#mesh.geometry.dispose()
    this.#mesh.material.dispose()
    this.#mesh.dispose()
    this.root.removeFromParent()
  }
}
