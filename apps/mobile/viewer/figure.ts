import { Box3, Group, type Material, Mesh, type Object3D, Texture, Vector3 } from 'three'
import { Ground } from './ground.ts'
import { center, type Rect } from './space.ts'

export type Pose = {
  x: number
  y: number
  scale: number
  yaw: number
  pitch: number
  bounds: Box3
  base: number
}
export const degrees = Math.PI / 180

// Cylindrical support intervals use the actual mesh vertices. Projecting rotated
// cuboids alone makes flat dishes appear to breathe on every quarter turn.
export class Figure {
  readonly pivot = new Group()
  readonly asset: Group
  readonly extent = new Box3()
  readonly mid = new Vector3()
  readonly radius: number
  /** The food's own traced shadow, if it came with one. */
  readonly ground: Ground | null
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
      }
    })
    this.radius = Math.max(...this.#rings)
    if (!Number.isFinite(this.radius) || this.radius <= 0) throw new Error('Invalid bounds')
    this.ground = Ground.under(asset, this.extent.min, this.extent.max)
    if (this.ground) asset.add(this.ground)
    asset.position.sub(this.mid)
    this.pivot.add(asset)
  }
  #bounds(pitch: number) {
    const cos = Math.cos(pitch * degrees),
      sin = Math.sin(pitch * degrees),
      half = this.extent.max.y - this.mid.y
    const box = new Box3()
    for (const [i, r] of this.#rings.entries()) {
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
  pose(frame: Rect, yaw: number, pitch: number, fill: number): Pose {
    const { x, y } = center(frame),
      bounds = this.#bounds(pitch)
    const scale = fill * Math.min(frame.w / (2 * this.radius), frame.h / (bounds.max.y - bounds.min.y))
    return {
      x,
      y: y + (scale * (bounds.max.y + bounds.min.y)) / 2,
      scale,
      yaw,
      pitch,
      bounds,
      base: this.extent.max.y - this.mid.y,
    }
  }
  apply(pose: Pose, w: number, h: number) {
    const { x, y, scale, yaw, pitch, bounds } = pose
    const { pivot } = this
    pivot.position.set(x - w / 2, h / 2 - y, 0)
    pivot.rotation.set(pitch * degrees, yaw * degrees, 0, 'XYZ')
    pivot.scale.setScalar(scale)
    this.#world.copy(bounds)
    this.#world.min.multiplyScalar(scale)
    this.#world.max.multiplyScalar(scale)
    return this.#world.translate(pivot.position)
  }
}
export function inspect(bounds: Box3, w: number, h: number): Rect {
  const { min, max } = bounds
  return { x: min.x + w / 2, y: h / 2 - max.y, w: max.x - min.x, h: max.y - min.y }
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
