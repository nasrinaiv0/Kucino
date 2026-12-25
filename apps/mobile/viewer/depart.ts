import { Box3, Vector3 } from 'three'
import type { Leaving } from './choreo.ts'
import { between, carry, easeIn } from './curves.ts'
import type { Figure, Part } from './figure.ts'
import { mix } from './motion.ts'

// How each cooked part leaves its dish. Food is picked up. A sauce draws back on its plate
// and a stock sinks in its bowl, because neither could be lifted out in one piece.

export type Fact = {
  kind: Leaving
  /** How high the middle of the part sits in the dish, in metres. */
  height: number
  /** How far a stock falls before it is gone. */
  depth: number
}
/** A sauce lies flat, covers a good share of the plate and sits low in the dish. */
const FLAT = 0.22
const BROAD = 0.42
const LOW = 0.5
/** The stock stands on the base of its bowl, which takes up this share of its height. */
const BOWL_BASE = 0.15
/** A piece is whole while it is first lifted, and gone a little before its ingredient is full size. */
const HOLDS = 0.18
/** A sauce has drawn back before its time is up, so none is left on a plate that is moving away. */
const DRAWN_BY = 0.8
const GONE = 0.001

/** Finds the parts of a dish by name, with the place each was made at and its size. */
export function separate(figure: Figure, names: readonly string[]) {
  figure.asset.updateWorldMatrix(true, true)
  const inverse = figure.asset.matrixWorld.clone().invert()
  const sizes: Vector3[] = []
  const parts = names.map((name): Part => {
    const node = figure.asset.getObjectByName(name)
    if (!node || node.parent !== figure.asset) throw new Error('Invalid assembly tree')
    const box = new Box3().setFromObject(node, true)
    sizes.push(box.getSize(new Vector3()))
    return {
      node,
      center: box.getCenter(new Vector3()).applyMatrix4(inverse),
      start: node.position.clone(),
      scale: node.scale.clone(),
      turn: node.quaternion.clone(),
    }
  })
  return { parts, sizes }
}

/** Decides how each part leaves. `liquid` is the part that is a stock, or -1. */
export function survey(parts: readonly Part[], sizes: readonly Vector3[], liquid: number, extent: Box3) {
  const tall = extent.max.y - extent.min.y
  const broad = Math.max(extent.max.x - extent.min.x, extent.max.z - extent.min.z)
  return parts.map(({ center }, i): Fact => {
    const size = sizes[i] ?? new Vector3()
    const across = Math.max(size.x, size.z)
    const height = center.y - extent.min.y
    const sauce = size.y < across * FLAT && across > broad * BROAD && height < tall * LOW
    return {
      kind: i === liquid ? 'drain' : sauce ? 'recede' : 'lift',
      height,
      depth: height * (1 - BOWL_BASE),
    }
  })
}

/**
 * Puts one part where it is at `share` of leaving, from 0 to 1. `drift` is how far a
 * lifted piece has been carried, in the dish's own space. At 0 it is exactly as made.
 */
export function depart(part: Part, fact: Fact, share: number, drift: Vector3) {
  const { node, start, scale, center } = part
  if (fact.kind === 'lift') {
    // Shrinks about its own middle, so it stays on the path its ingredient takes over.
    const kept = 1 - easeIn(between(share, HOLDS, 1))
    node.visible = kept > GONE
    node.scale.copy(scale).multiplyScalar(kept)
    node.position
      .copy(start)
      .lerp(center, 1 - kept)
      .add(drift)
    return
  }
  // The level falls and the surface narrows with the bowl. A sauce only draws inwards.
  const sunk = fact.kind === 'drain' ? carry(share) : 0
  const kept = fact.kind === 'drain' ? Math.sqrt(1 - sunk * sunk) : 1 - carry(between(share, 0, DRAWN_BY))
  node.visible = kept > GONE
  node.scale.set(scale.x * kept, scale.y, scale.z * kept)
  node.position.set(mix(center.x, start.x, kept), start.y - fact.depth * sunk, mix(center.z, start.z, kept))
}
