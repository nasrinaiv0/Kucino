import { Box3, Group, type Material, Mesh, type Object3D, type Quaternion, Texture, Vector3 } from 'three'
import { Ground } from './ground.ts'
import type { Rect } from './space.ts'

export type Pose = {
  x: number
  y: number
  scale: number
  yaw: number
  pitch: number
  bounds: Box3
  base: number
}
/** An empty pose to be filled in. One is kept for each thing that moves, so no frame makes new ones. */
export const blankPose = (): Pose => ({ x: 0, y: 0, scale: 1, yaw: 0, pitch: 0, bounds: new Box3(), base: 0 })
/** A piece of the dish as it was made, so it can always be put back exactly. */
export type Part = { node: Object3D; start: Vector3; scale: Vector3; turn: Quaternion; center: Vector3 }
export const degrees = Math.PI / 180
const UP = new Vector3(0, 1, 0)
/** Handles of a pan, made as a piece of their own (tools/plated). */
const HANDLES = /handles/i
const ACROSS = new Vector3(1, 0, 0)

// Cylindrical support intervals use the actual mesh vertices. Projecting rotated
// cuboids alone makes flat dishes appear to breathe on every quarter turn.
export class Figure {
  /** The table: where the figure stands and how it is seen. Things that lie beside it go here. */
  readonly pivot = new Group()
  readonly #body = new Group()
  readonly #floor = new Group()
  readonly asset: Group
  readonly extent = new Box3()
  readonly mid = new Vector3()
  readonly radius: number
  /** The radius that is fitted into a frame. Handles may reach a little into the margin, or they would keep the food far away. */
  readonly #fit: number
  /** The food's own traced shadow, if it came with one. */
  readonly ground: Ground | null
  /** Half the width of the foot it stands on, and tips over. */
  readonly foot: number
  #rings = new Float64Array(64)
  #world = new Box3()
  constructor(asset: Group) {
    this.asset = asset
    this.extent.setFromObject(asset, true)
    this.extent.getCenter(this.mid)
    const y0 = this.extent.min.y,
      span = this.extent.max.y - y0
    if (!Number.isFinite(span) || span <= 0) throw new Error('Degenerate geometry')
    const point = new Vector3()
    let body = 0
    this.#rings.fill(-1)
    asset.traverse((obj) => {
      if (!(obj instanceof Mesh)) return
      const positions = obj.geometry.attributes.position
      if (!positions) throw new Error('Missing vertex positions')
      for (let i = 0; i < positions.count; i++) {
        point.fromBufferAttribute(positions, i).applyMatrix4(obj.matrixWorld)
        const band = Math.min(
          this.#rings.length - 1,
          Math.floor(((point.y - y0) * this.#rings.length) / span),
        )
        const radius = Math.hypot(point.x - this.mid.x, point.z - this.mid.z)
        this.#rings[band] = Math.max(this.#rings[band] ?? -1, radius)
        if (!HANDLES.test(obj.name)) body = Math.max(body, radius)
      }
    })
    this.radius = Math.max(...this.#rings)
    this.#fit = Math.max(body, this.radius * 0.88)
    this.foot = Math.max(...this.#rings.subarray(0, 4))
    if (!Number.isFinite(this.radius) || this.radius <= 0) throw new Error('Invalid bounds')
    this.ground = Ground.under(asset, this.extent.min, this.extent.max)
    asset.position.sub(this.mid)
    this.#body.add(asset)
    this.pivot.add(this.#body)
    if (this.ground) {
      this.ground.position.sub(this.mid)
      this.#floor.add(this.ground)
      this.pivot.add(this.#floor)
    }
  }
  #bounds(pitch: number, box: Box3) {
    const cos = Math.cos(pitch * degrees),
      sin = Math.sin(pitch * degrees),
      half = this.extent.max.y - this.mid.y
    box.makeEmpty()
    for (let i = 0; i < this.#rings.length; i++) {
      const r = this.#rings[i] ?? -1
      if (r < 0) continue
      const lo = half * ((i * 2) / this.#rings.length - 1),
        hi = half * (((i + 1) * 2) / this.#rings.length - 1)
      // The renderer bounds elevation to [0,90]. z is depth, positive toward the lens.
      box.min.set(
        -this.radius,
        Math.min(box.min.y, lo * cos - r * sin),
        Math.min(box.min.z, lo * sin - r * cos),
      )
      box.max.set(
        this.radius,
        Math.max(box.max.y, hi * cos + r * sin),
        Math.max(box.max.z, hi * sin + r * cos),
      )
    }
    return box
  }
  /** Fits the figure into `frame`. Give `into` to fill a pose that already exists. */
  pose(frame: Rect, yaw: number, pitch: number, fill: number, into: Pose = blankPose()): Pose {
    const bounds = this.#bounds(pitch, into.bounds)
    const scale = fill * Math.min(frame.w / (2 * this.#fit), frame.h / (bounds.max.y - bounds.min.y))
    into.x = frame.x + frame.w / 2
    into.y = frame.y + frame.h / 2 + (scale * (bounds.max.y + bounds.min.y)) / 2
    into.scale = scale
    into.yaw = yaw
    into.pitch = pitch
    into.base = this.extent.max.y - this.mid.y
    return into
  }
  /** `lean` rolls the figure over the edge of its foot, as if a hand tipped it. Its shadow stays. */
  apply(pose: Pose, w: number, h: number, lean = 0) {
    const { x, y, scale, yaw, pitch, bounds } = pose
    const { pivot } = this
    pivot.position.set(x - w / 2, h / 2 - y, 0)
    pivot.rotation.set(pitch * degrees, 0, 0)
    pivot.scale.setScalar(scale)
    // Turned on the table first, then tipped over one side of the foot.
    this.#floor.rotation.y = yaw * degrees
    this.#body.rotation.set(0, yaw * degrees, lean, 'ZYX')
    const edge = -Math.sign(lean) * this.foot
    const low = this.extent.min.y - this.mid.y
    const [cos, sin] = [Math.cos(lean), Math.sin(lean)]
    this.#body.position.set(edge - edge * cos + low * sin, low - edge * sin - low * cos, 0)
    this.#world.copy(bounds)
    this.#world.min.multiplyScalar(scale)
    this.#world.max.multiplyScalar(scale)
    return this.#world.translate(pivot.position)
  }
}
/** Moves a direction on the figure to where it points on screen. */
export function seen(point: Vector3, yaw: number, pitch: number) {
  return point.applyAxisAngle(UP, yaw * degrees).applyAxisAngle(ACROSS, pitch * degrees)
}
/** The other way round: a direction on screen, as the figure would have to move to follow it. */
export function unseen(point: Vector3, yaw: number, pitch: number) {
  return point.applyAxisAngle(ACROSS, -pitch * degrees).applyAxisAngle(UP, -yaw * degrees)
}
export function inspect(bounds: Box3, w: number, h: number, into: Rect = { x: 0, y: 0, w: 0, h: 0 }): Rect {
  const { min, max } = bounds
  into.x = min.x + w / 2
  into.y = h / 2 - max.y
  into.w = max.x - min.x
  into.h = max.y - min.y
  return into
}
export function clearModel(root: Object3D) {
  const resources = new Set<{ dispose: () => void }>()
  const sources = new Set<{ close: () => void }>()
  root.traverse((obj) => {
    if (!(obj instanceof Mesh)) return
    resources.add(obj.geometry)
    const materials: Material[] = Array.isArray(obj.material) ? obj.material : [obj.material]
    for (const material of materials) {
      resources.add(material)
      for (const texture of Object.values(material)) {
        if (!(texture instanceof Texture)) continue
        resources.add(texture)
        const source = texture.source.data
        if (source && typeof source.close === 'function') sources.add(source)
      }
    }
  })
  for (const resource of resources) resource.dispose()
  for (const source of sources) source.close()
  root.removeFromParent()
}
