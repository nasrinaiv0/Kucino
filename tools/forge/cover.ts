// Finds a place in the model for each layer that lies on a food.
import type { Laid } from './engine.ts'
import { type Model, type Part, partsOf } from './model.ts'
import type { Layer } from './recipes.ts'

const named = (parts: readonly Part[], pattern: RegExp) =>
  parts.flatMap(({ material }, i) => (pattern.test(material.name) ? [i] : []))

/**
 * Adds an empty part for each layer that brings its own material. It goes beside the first food
 * it lies on, so the two travel together when the dish comes apart.
 */
export function makeRoom(model: Model, layers: readonly Layer[]) {
  const { meshes, materials } = model.doc
  for (const { on, into } of layers) {
    if (into instanceof RegExp) continue
    const home = meshes.find((mesh) =>
      mesh.primitives.some((part) => on.test(materials[part.material]?.name ?? '')),
    )
    const shade = materials.find(({ name }) => on.test(name))?.occlusionTexture
    if (!home) throw new Error(`Nothing for ${into.name} to lie on`)
    const { name, color = [1, 1, 1], opacity, rough } = into
    const clear = opacity !== undefined
    const count = materials.push({
      name,
      pbrMetallicRoughness: {
        baseColorFactor: [...color, opacity ?? 1],
        metallicFactor: 0,
        roughnessFactor: rough,
      },
      ...(clear && { alphaMode: 'BLEND' }),
      ...(!clear && shade && { occlusionTexture: { index: shade.index } }),
    })
    home.primitives.push({ attributes: {}, indices: -1, material: count - 1 })
  }
}
/** The same layers, with each food named by its place in the model. */
export function placed(model: Model, layers: readonly Layer[]): Laid[] {
  const parts = partsOf(model)
  return layers.map(({ on, into, ...layer }) => {
    const [home] = named(parts, into instanceof RegExp ? into : new RegExp(`^${into.name}$`))
    // A film may be named after the food it covers, but it does not lie on itself.
    const hosts = named(parts, on).filter((i) => i !== home)
    if (home === undefined || !hosts.length) throw new Error(`No place for a layer on ${on}`)
    return { ...layer, hosts, into: home }
  })
}
