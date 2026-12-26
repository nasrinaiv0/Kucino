import { LoadingManager, Mesh } from 'three'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import type { Recipe } from '../../../packages/contracts/recipe.ts'
import type { FileRef, ModelRef, Scene } from '../../../packages/contracts/scene.ts'
import { clearModel } from './figure.ts'
import { dress } from './surface.ts'

function validate(ref: FileRef, limit: number) {
  if (
    !Number.isSafeInteger(ref.bytes) ||
    ref.bytes <= 0 ||
    ref.bytes > limit ||
    !/^[a-f0-9]{64}$/.test(ref.sha256)
  )
    throw new Error('Invalid asset size or digest')
}
export function checkBindings(scene: Scene, recipe: Recipe) {
  if (
    scene.schema !== 1 ||
    scene.recipeVersion !== recipe.version ||
    scene.recipeId !== recipe.id ||
    scene.ingredients.length !== recipe.ingredients.length ||
    !scene.vessel.length ||
    !/^[a-f0-9]{64}$/.test(scene.assetVersion) ||
    (scene.rights.expiresAt !== null && scene.rights.expiresAt <= Date.now())
  )
    throw new Error('Stale scene')
  const route = `/media/${recipe.id}/${recipe.version}/${scene.assetVersion}/`
  const check = (model: ModelRef, max: number) => {
    validate(model, max)
    if (
      model.url.split('?')[0] !== route + model.sha256 ||
      model.triangles > 140000 ||
      model.draws > 64 ||
      model.texels > 10485760
    )
      throw new Error('Untrusted scene resource')
  }
  check(scene.finished, 12 * 1024 * 1024)
  const parts = new Set(scene.finished.nodes)
  for (const vessel of scene.vessel)
    if (!parts.has(vessel) || !vessel.startsWith('vessel')) throw new Error('Incorrect serving vessel')
  for (const [i, b] of scene.ingredients.entries()) {
    const line = recipe.ingredients[i]
    if (
      line?.id !== b.lineId ||
      line.ingredientId !== b.ingredientId ||
      i !== b.deconstructed.slot ||
      !b.cookedNodes.length ||
      b.cookedNodes.some((node) => !parts.has(node) || !node.startsWith('food_'))
    )
      throw new Error('Invalid component mapping')
    if (b.raw) check(b.raw, 3 * 1024 * 1024)
  }
  const c = scene.camera
  if (
    !(
      c.elevation >= 10 &&
      c.elevation <= 85 &&
      Math.abs(c.yaw) <= 360 &&
      c.minZoom >= 0.5 &&
      c.minZoom <= 1 &&
      c.maxZoom >= 1 &&
      c.maxZoom <= 2
    )
  )
    throw new Error('Invalid camera')
}
export async function modelBytes(ref: FileRef, signal: AbortSignal) {
  validate(ref, 12 * 1024 * 1024)
  const response = await fetch(ref.url, { signal, mode: 'same-origin', redirect: 'error' })
  // A web host may pack the file on its way, and then this is the packed size. The size and the
  // digest of what arrives are checked below either way.
  const packed = response.headers.has('content-encoding')
  const length = response.headers.get('content-length')
  if (
    !response.ok ||
    response.headers.get('content-type') !== 'model/gltf-binary' ||
    (!packed && length !== null && Number(length) !== ref.bytes)
  )
    throw new Error('Unavailable model')
  const buffer = await response.arrayBuffer()
  const digest = await crypto.subtle.digest('SHA-256', buffer)
  if (
    buffer.byteLength !== ref.bytes ||
    Array.from(new Uint8Array(digest), (n) => n.toString(16).padStart(2, '0')).join('') !== ref.sha256
  )
    throw new Error('Model checksum mismatch')
  signal.throwIfAborted()
  return buffer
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
  dress(scene)
  scene.traverse((node) => {
    if (!(node instanceof Mesh)) return
    node.castShadow = shadow && !node.material.transparent
    node.receiveShadow = shadow
  })
  return scene
}
