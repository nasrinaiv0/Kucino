import { Box3, type Mesh, Quaternion, Vector3 } from 'three'

// How pieces sit in a served dish, in metres. The published models rest most of the
// food on top of its liquid; real food sinks until only its upper part shows.
type Move = {
  /** Raises or sinks a piece. */
  y?: number
  /** Widens a surface so it still meets the wall of the bowl once it is higher. */
  spread?: number
  /** Thickens a sauce upwards from the plate. */
  deepen?: number
}
type Rule = { liquid: RegExp; moves: readonly (readonly [RegExp, Move])[] }
const PLATE = 0.0065
const RULES: readonly Rule[] = [
  {
    liquid: /^consomme/i,
    moves: [
      [/^consomme|^floating oil/i, { y: 0.0048, spread: 1.006 }],
      [/^pork belly|^poached skin/i, { y: -0.0085 }],
      [/^stock tendons|^green papaya/i, { y: -0.0065 }],
      [/^sour tomato|^tomato seed|^taro|^sliced roots|^ginger|^green chile/i, { y: -0.0035 }],
      [/^garlic fragments/i, { y: -0.006 }],
      [/^soft onion|^onion fragments/i, { y: 0.002 }],
      [/^wilted greens|^stem|^string bean/i, { y: -0.0005 }],
    ],
  },
  { liquid: /^lemon syrup/i, moves: [[/^lemon syrup/i, { y: 0.0082, spread: 1.082 }]] },
  {
    liquid: /^annatto peanut sauce/i,
    moves: [
      [/^annatto|^peanuts fragments|^garlic fragments/i, { deepen: 1.55 }],
      [/^oxtail|^marrow/i, { y: -0.005 }],
      [/^sliced roots|^banana heart/i, { y: -0.002 }],
    ],
  },
  {
    liquid: /^soy and vinegar/i,
    moves: [
      [/^soy and vinegar|^pooled glaze/i, { deepen: 1.7 }],
      [/^reduced soy|^amber tendons|^bay leaf/i, { y: -0.004 }],
      [/^stem|fragments$|^cracked peppercorn/i, { y: -0.0035 }],
    ],
  },
]
const nameOf = (mesh: Mesh) => (Array.isArray(mesh.material) ? '' : mesh.material.name)

/** Fills the gaps in a mound by laying a turned copy of its grains among them. */
function thicken(grains: Mesh, bed: Mesh) {
  const middle = new Box3().setFromObject(bed).getCenter(new Vector3())
  const turn = new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), 2.45)
  const copy = grains.clone()
  copy.quaternion.premultiply(turn)
  copy.position.sub(middle).applyQuaternion(turn).add(middle)
  copy.position.y -= 0.0004
  grains.parent?.add(copy)
}
export function arrange(meshes: Mesh[]) {
  const rule = RULES.find(({ liquid }) => meshes.some((mesh) => liquid.test(nameOf(mesh))))
  for (const mesh of meshes) {
    const move = rule?.moves.find(([pattern]) => pattern.test(nameOf(mesh)))?.[1]
    if (!move) continue
    mesh.position.y += move.y ?? 0
    if (move.spread) mesh.scale.multiply(new Vector3(move.spread, 1, move.spread))
    if (move.deepen) {
      mesh.scale.y *= move.deepen
      mesh.position.y += PLATE * (1 - move.deepen)
    }
  }
  const grains = meshes.find((mesh) => /^steamed rice/i.test(nameOf(mesh)))
  const bed = meshes.find((mesh) => /^milled grains/i.test(nameOf(mesh)))
  if (grains && bed) thicken(grains, bed)
}
