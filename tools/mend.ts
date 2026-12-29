type Vector = [number, number, number]
const take = (values: ArrayLike<number>, i: number): Vector => [
  values[i * 3] ?? 0,
  values[i * 3 + 1] ?? 0,
  values[i * 3 + 2] ?? 0,
]
const dot = (a: Vector, b: Vector) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
const cross = (a: Vector, b: Vector): Vector => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
]
/** `a` and so much of `b`. */
const plus = (a: Vector, b: Vector, share = 1): Vector => [
  a[0] + b[0] * share,
  a[1] + b[1] * share,
  a[2] + b[2] * share,
]
const unit = (a: Vector): Vector => plus([0, 0, 0], a, 1 / (Math.hypot(...a) || 1))

/** How far a corner may lean away from its faces. Fine grain leans, but not this far. */
const LEAN = 0.2
/** A corner that lights this many times more than it did. Below that it looks as it always has. */
const GROWN = 3

/** The surface around each corner, times two. */
function reach(faces: Uint32Array, places: ArrayLike<number>) {
  const sum = new Float64Array(places.length / 3)
  for (let t = 0; t < faces.length; t += 3) {
    const [a = 0, b = 0, c = 0] = faces.subarray(t, t + 3)
    const origin = take(places, a)
    const size = Math.hypot(...cross(plus(take(places, b), origin, -1), plus(take(places, c), origin, -1)))
    for (const i of [a, b, c]) sum[i] = (sum[i] ?? 0) + size
  }
  return sum
}

/**
 * Turns the corners that face away from the triangles they are left with, once a mesh is made of
 * fewer. A fine fold has some that look down. Nobody sees them, until the fold is flattened and one
 * of them lights a large triangle: that looks like a tear. Changes the values in place and tells how
 * many corners it turned.
 */
export function mend(
  before: Uint32Array,
  faces: Uint32Array,
  streams: ReadonlyMap<string, ArrayLike<number>>,
) {
  const [places, normals, spots] = ['POSITION', 'NORMAL', 'TEXCOORD_0'].map((key) => streams.get(key))
  const tangents = streams.get('TANGENT')
  if (!places || !(normals instanceof Float32Array) || !spots) throw new Error('Incomplete mesh')
  const count = places.length / 3
  const [was, is] = [reach(before, places), reach(faces, places)]
  // For each corner, the sum over its triangles: which way they face, and where the picture runs.
  const [out, along, down] = [0, 1, 2].map(() => new Float64Array(count * 3))
  if (!out || !along || !down) return 0
  for (let t = 0; t < faces.length; t += 3) {
    const [a = 0, b = 0, c = 0] = faces.subarray(t, t + 3)
    const origin = take(places, a)
    const [p, q] = [plus(take(places, b), origin, -1), plus(take(places, c), origin, -1)]
    const step = (i: number, k: number) => (spots[i * 2 + k] ?? 0) - (spots[a * 2 + k] ?? 0)
    const turn = Math.sign(step(b, 0) * step(c, 1) - step(c, 0) * step(b, 1))
    const face = cross(p, q)
    const u = plus(plus([0, 0, 0], p, step(c, 1) * turn), q, -step(b, 1) * turn)
    const v = plus(plus([0, 0, 0], q, step(b, 0) * turn), p, -step(c, 0) * turn)
    for (const i of [a, b, c]) {
      out.set(plus(take(out, i), face), i * 3)
      along.set(plus(take(along, i), u), i * 3)
      down.set(plus(take(down, i), v), i * 3)
    }
  }
  let turned = 0
  for (let i = 0; i < count; i++) {
    if ((is[i] ?? 0) <= GROWN * (was[i] ?? 0)) continue
    const [face, u, v] = [unit(take(out, i)), take(along, i), take(down, i)]
    let normal = take(normals, i)
    // The two sides of a thin leaf that shares its corners cancel out, and then nothing is known.
    const leans = Math.hypot(...face) > 0.5 && dot(normal, face) < LEAN
    if (leans) {
      normal = face
      normals.set(face, i * 3)
    }
    if (tangents instanceof Float32Array) {
      const hand = dot(cross(normal, u), v) < 0 ? -1 : 1
      const flat = unit(plus(u, normal, -dot(u, normal)))
      // Where the picture does not run anywhere, the direction the corner had is as good as any.
      if (Math.hypot(...flat) > 0.5 && (leans || hand !== tangents[i * 4 + 3]))
        tangents.set([...flat, hand], i * 4)
    }
    if (leans) turned++
  }
  return turned
}
