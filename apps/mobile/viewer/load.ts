import { LoadingManager, Mesh, type Texture } from 'three'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { clearModel } from './figure.ts'
import { dress } from './surface.ts'
import { texturesOf } from './textures.ts'

/** Lets go of pictures whose material was replaced. Nobody else would, and each is megabytes. */
function discard(brought: Set<Texture>, kept: Set<Texture>) {
  const shown = new Set([...kept].map(({ source }) => source))
  for (const texture of brought) {
    if (kept.has(texture)) continue
    texture.dispose()
    const { data }: { data: unknown } = texture.source
    if (!shown.has(texture.source) && data instanceof ImageBitmap) data.close()
  }
}
export async function loadModel(buffer: ArrayBuffer, shadow: boolean, signal?: AbortSignal) {
  const manager = new LoadingManager()
  manager.setURLModifier((url) => {
    if (!url.startsWith(`blob:${location.origin}/`)) throw new Error('External model reference')
    return url
  })
  // The importer admits only indexed, self-contained glTF binaries.
  const loader = new GLTFLoader(manager).setMeshoptDecoder(MeshoptDecoder)
  const { scene } = await loader.parseAsync(buffer, '')
  if (signal?.aborted) {
    clearModel(scene)
    signal.throwIfAborted()
  }
  const brought = texturesOf(scene)
  dress(scene)
  discard(brought, texturesOf(scene))
  scene.traverse((node) => {
    if (!(node instanceof Mesh)) return
    node.castShadow = shadow && (!node.material.transparent || node.userData.casts === true)
    node.receiveShadow = shadow
  })
  return scene
}
