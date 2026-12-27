import { Mesh, type Object3D, Texture } from 'three'

/** Every picture on a model, each once. */
export function texturesOf(model: Object3D) {
  const found = new Set<Texture>()
  model.traverse((node) => {
    if (!(node instanceof Mesh)) return
    for (const material of [node.material].flat())
      for (const value of Object.values(material)) if (value instanceof Texture) found.add(value)
  })
  return found
}
