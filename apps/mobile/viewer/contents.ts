import { Box3, Color, Mesh, type Object3D, Quaternion, Vector3, Vector4 } from 'three'
import type { Part } from './figure.ts'
import { LiquidMaterial } from './liquid.ts'
import { NATURES, type Nature, Sway } from './sway.ts'

// What a dish holds, and how that moves: which part is the liquid, where the bowl's
// curve is centred, and what would run over the rim.
type Runny = { name: RegExp; color: string; body: number }
const RUNNY: readonly Runny[] = [
  { name: /^reduced soy|^soy and vinegar/i, color: '#4a2411', body: 0.86 },
  { name: /peanut sauce/i, color: '#b8662a', body: 0.96 },
  { name: /syrup/i, color: '#b57a38', body: 0.55 },
  { name: /milk|ice/i, color: '#f2ece2', body: 0.9 },
  { name: /oil/i, color: '#c9a03a', body: 0.6 },
]
const FALLBACK: Runny = { name: /$/, color: '#8a5a2c', body: 0.8 }
const BROTH = 0.5
/** A soup raised from its photograph is one thick surface, with no clear stock to swing on its own. */
const THICK = /^pictured soup/i
/** How far above such a soup the middle of its bowl's curve lies, as a share of its width. */
const ROUND = 0.8
/** Share of the way to the rim that a surface may be drawn at. */
const BRIM = 0.86
/** A spinning liquid rises by the square of its speed over twice gravity, here a little less. */
const HOLLOW = 0.6 / (2 * 9.81)
const UP = new Vector3(0, 1, 0)
const tilt = new Quaternion()
const twist = new Quaternion()

export type Rim = { radius: number; height: number; table: number }
export type Contents = {
  nature: Nature
  /** The part that carries the liquid, or -1. */
  liquid: number
  /** Contents turn about this point of the asset, so they stay inside the bowl's curve. */
  pivot: Vector3
  /** How high the surface lies, how wide it is, and how far below the rim it stops. */
  level: number
  reach: number
  spare: number
  rim: Rim
  color: Color
  body: number
  /** Shared by the liquid and the wet wall behind it. */
  tide: Vector4
}
const meshes = (root: Object3D) => {
  const found: Mesh[] = []
  root.traverse((node) => {
    if (node instanceof Mesh && node.visible) found.push(node)
  })
  return found
}
/** `low` and `high` bound the whole asset in its own space, `mid` is their middle. */
export function contentsOf(asset: Object3D, parts: readonly Part[], extent: Box3, mid: Vector3): Contents {
  const surface = meshes(asset).find((mesh) => mesh.material instanceof LiquidMaterial)
  const material = surface?.material
  const radius = (extent.max.x - extent.min.x + extent.max.z - extent.min.z) / 4
  const rim: Rim = { radius, height: extent.max.y - mid.y, table: extent.min.y - mid.y }
  if (surface && material instanceof LiquidMaterial && material.soup) {
    const { level, edge } = material
    const vessel = asset.children.find((node) => node.name === 'vessel')
    const top = vessel ? new Box3().setFromObject(vessel, true).max.y + mid.y : extent.max.y
    const climb = Math.max(0.004, top - level)
    // The sphere that passes through both the waterline and the rim.
    const centre = level + (radius ** 2 - edge ** 2 + climb ** 2) / (2 * climb)
    return {
      nature: NATURES.soup,
      liquid: parts.findIndex(({ node }) => meshes(node).includes(surface)),
      pivot: new Vector3(0, Math.min(level + edge * 1.6, Math.max(level + edge * 0.5, centre)), 0),
      level,
      reach: edge,
      spare: climb,
      rim: { ...rim, height: top - mid.y },
      color: material.color.clone(),
      body: BROTH,
      tide: material.tide,
    }
  }
  const names = meshes(asset).flatMap(({ material }) => (Array.isArray(material) ? material : [material]))
  const runny = RUNNY.find(({ name }) => names.some((m) => name.test(m.name))) ?? FALLBACK
  const thick = meshes(asset).find(({ material }) => !Array.isArray(material) && THICK.test(material.name))
  const bowl = thick && new Box3().setFromObject(thick, true)
  return {
    nature: bowl ? NATURES.stew : NATURES.dry,
    liquid: -1,
    pivot: bowl
      ? new Vector3(mid.x, bowl.min.y + mid.y + ((bowl.max.x - bowl.min.x) / 2) * ROUND, mid.z)
      : new Vector3(mid.x, extent.min.y, mid.z),
    level: extent.min.y,
    reach: radius,
    spare: Number.POSITIVE_INFINITY,
    rim,
    color: new Color(runny.color),
    body: runny.body,
    tide: new Vector4(),
  }
}

/** Moves the food and liquid of one dish by its sway. */
export class Tide {
  readonly sway: Sway
  readonly contents: Contents
  readonly #parts: readonly Part[]
  readonly #flat = new Vector3()
  constructor(contents: Contents, parts: readonly Part[]) {
    this.contents = contents
    this.#parts = parts
    // One for the liquid, then one for every ingredient.
    this.sway = new Sway(contents.nature, parts.length + 1)
  }
  /** Call after each part has its own place. `yaw` is the dish's turn in radians. */
  apply(yaw: number, share: number) {
    const { sway } = this
    const { pivot, liquid, tide, level, reach } = this.contents
    for (const [i, { node, turn }] of this.#parts.entries()) {
      node.quaternion.copy(turn)
      const swing = sway.parts[i === liquid ? 0 : i + 1]
      if (!swing || !sway.moving || share <= 0) continue
      this.#lie(swing, share, yaw)
      tilt.setFromUnitVectors(UP, this.#flat)
      tilt.multiply(twist.setFromAxisAngle(UP, sway.twist * share))
      node.position.sub(pivot).applyQuaternion(tilt).add(pivot)
      node.quaternion.premultiply(tilt)
    }
    const liquidSwing = sway.parts[0]
    if (liquid < 0 || !liquidSwing) return
    this.#lie(liquidSwing, share, yaw)
    const { x, y, z } = this.#flat
    const hollow = Math.min(sway.spin ** 2 * share * HOLLOW, (0.3 * this.contents.spare) / reach ** 2)
    tide.set(-x / y, -z / y, (level - pivot.y) * (1 / y - 1) - 0.5 * hollow * reach ** 2, hollow)
  }
  /** The normal of a surface that rises `x` to the right and `z` towards the viewer, seen from the dish. */
  #lie({ x, z }: { x: number; z: number }, share: number, yaw: number) {
    // What would stand above the rim has already run over it.
    const { spare, reach } = this.contents
    const most = (spare / reach) * BRIM
    const kept = share * Math.min(1, most / Math.max(Math.hypot(x, z), 1e-6))
    this.#flat
      .set(-x * kept, 1, -z * kept)
      .normalize()
      .applyAxisAngle(UP, -yaw)
  }
  /** How much should run over the rim now, from 0 to 1, and towards which side. */
  get over() {
    const { spare, reach } = this.contents
    const { sway } = this
    const swing = sway.parts[0]
    const wet = Number.isFinite(spare)
    const amount = wet
      ? (sway.rise(reach) - spare * 0.92) / (spare * 0.5)
      : ((Math.abs(sway.lean) - 0.17) / 0.12) * 0.3
    const side = wet && swing ? Math.atan2(swing.z, swing.x) : sway.lean > 0 ? Math.PI : 0
    return { amount: Math.max(0, Math.min(1, amount)), side }
  }
}
