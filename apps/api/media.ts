import { createHash, createHmac, randomBytes, timingSafeEqual } from 'node:crypto'
import { z } from 'zod'
import type { Recipe } from '../../packages/contracts/recipe.ts'
import type { Binding, FileRef, Metric, Packed, Scene, Tier } from '../../packages/contracts/scene.ts'
import { freeze } from '../../packages/domain/catalog.ts'

export function digest(bytes: Buffer | string) {
  return createHash('sha256').update(bytes).digest('hex')
}
const hex = z.string().regex(/^[a-f0-9]{64}$/)
const ref = z.strictObject({
  sha256: hex,
  bytes: z
    .int()
    .positive()
    .max(12 * 1024 ** 2),
})
const names = z.array(z.string().min(1).max(96)).min(1).max(64)
const model = ref.extend({
  texels: z
    .int()
    .nonnegative()
    .max(10 * 1024 ** 2),
  draws: z.int().positive().max(64),
  nodes: names,
  materials: names,
  triangles: z.int().positive().max(140000),
})
export const librarySchema = z.record(
  z.string().regex(/^(?:raw|cooked)\/[a-z][a-z0-9_]{0,47}$/),
  z.strictObject({ source: hex, lite: model, full: model }),
)
type Policy = { allowed: boolean; restricted: boolean; expiresAt: number | null }
type Access = (actor: string, id: string, version: string) => Policy
type MediaRecord = { id: string; version: string; file: Omit<FileRef, 'url'>; image: boolean }
type Preview = Omit<FileRef, 'url'>
export const cameraDefaults: Record<string, number> = { adobo: 39, halo: 25 }
const mixed: Record<string, string> = {
  adobo: 'soy',
  sinigang: 'tamarind',
  sinigang_beef: 'tamarind',
  sinigang_chicken: 'tamarind',
  sinigang_lamb: 'tamarind',
  tinola: 'rice_wash',
  pancit: 'bihon',
  kare: 'peanuts',
  halo: 'ice',
  aglio: 'spaghetti',
  gelato: 'lemon',
  pears: 'powdered_sugar',
}
const route = (s: Scene) => `/media/${s.recipeId}/${s.recipeVersion}/${s.assetVersion}/`

export function verifyBindings(scene: Scene, recipe: Recipe) {
  if (
    scene.schema !== 1 ||
    scene.recipeVersion !== recipe.version ||
    scene.recipeId !== recipe.id ||
    scene.ingredients.length !== recipe.ingredients.length ||
    !scene.vessel.length
  )
    throw new Error('Wrong version or incomplete scene')
  const assertFile = (asset: FileRef) => {
    const [path] = asset.url.split('?')
    if (path !== route(scene) + hex.parse(asset.sha256)) throw new Error('Unsafe media reference')
  }
  assertFile(scene.finished)
  if (scene.preview) assertFile(scene.preview)
  const parts = new Set(scene.finished.nodes)
  for (const name of scene.vessel)
    if (!parts.has(name) || !name.startsWith('vessel')) throw new Error('Missing vessel')
  for (const [i, line] of scene.ingredients.entries()) {
    const source = recipe.ingredients[i]
    if (
      line.lineId !== source?.id ||
      line.ingredientId !== source.ingredientId ||
      line.deconstructed.slot !== i ||
      !line.cookedNodes.length ||
      line.cookedNodes.some((n) => !parts.has(n) || scene.vessel.includes(n))
    )
      throw new Error('Broken scene binding')
    if (line.raw) assertFile(line.raw)
    if (line.thumb) assertFile(line.thumb)
  }
}

export class Media {
  #files: Record<string, Packed>
  #previews: Record<string, Preview>
  #check: Access
  #clock: () => number
  #secret = randomBytes(32)
  #paths = new Map<string, MediaRecord>()
  #revoked = new Set<string>()
  constructor(
    files: Record<string, Packed>,
    access: Access = () => ({ allowed: true, restricted: false, expiresAt: null }),
    clock = Date.now,
    previews: Record<string, Preview> = {},
  ) {
    this.#files = freeze(librarySchema.parse(files))
    this.#check = access
    this.#clock = clock
    this.#previews = freeze(z.record(z.string(), ref).parse(previews))
  }
  revoke(id: string, version: string) {
    this.#revoked.add(`${id}/${version}`)
  }
  #policy(actor: string, id: string, version: string) {
    if (this.#revoked.has(`${id}/${version}`)) return null
    const policy = this.#check(actor, id, version)
    if (!policy.allowed || (policy.expiresAt !== null && policy.expiresAt <= this.#clock())) return null
    return policy
  }
  #sign(actor: string, path: string, exp: number) {
    return createHmac('sha256', this.#secret)
      .update(JSON.stringify([actor, path, exp]))
      .digest('hex')
  }
  resolve(url: string, actor: string) {
    const [path = '', query] = url.split('?')
    const record = this.#paths.get(path)
    if (!record) return null
    const policy = this.#policy(actor, record.id, record.version)
    if (!policy) return null
    if (policy.restricted) {
      const deadline = Number(query?.match(/^until=(\d+)&signature=/)?.[1])
      if (!Number.isSafeInteger(deadline) || deadline <= this.#clock()) return null
      const expected = Buffer.from(`${path}?until=${deadline}&signature=${this.#sign(actor, path, deadline)}`)
      const received = Buffer.from(url)
      if (received.length !== expected.length || !timingSafeEqual(received, expected)) return null
    } else if (query !== undefined) return null
    return { ...record, ...policy }
  }
  #links(
    { id, version }: Recipe,
    actor: string,
    revision: string,
    policy: { restricted: boolean; expiresAt: number | null },
  ) {
    const prefix = `/media/${id}/${version}/${revision}/`
    const deadline = Math.min(this.#clock() + 60000, policy.expiresAt ?? Infinity)
    return <T extends Preview>(data: T, image = false) => {
      const path = prefix + data.sha256
      this.#paths.set(path, { id, version, image, file: { bytes: data.bytes, sha256: data.sha256 } })
      const url = policy.restricted
        ? `${path}?until=${deadline}&signature=${this.#sign(actor, path, deadline)}`
        : path
      return { ...data, url }
    }
  }
  preview(recipe: Recipe, actor: string) {
    const { id, version } = recipe
    const policy = this.#policy(actor, id, version)
    const still = this.#previews[id]
    if (!policy || !still) return null
    const revision = digest(JSON.stringify([1, recipe, still]))
    return this.#links(recipe, actor, revision, policy)(still, true)
  }
  scene(recipe: Recipe, tier: Tier, actor: string): Scene | null {
    const { id, version } = recipe
    const policy = this.#policy(actor, id, version)
    const model = this.#files[`cooked/${id}`]
    if (!policy || !model) return null
    const preview = this.#previews[id]
    const entries = recipe.ingredients.map((line) => this.#files[`raw/${line.ingredientId}`])
    const thumbs = recipe.ingredients.map((line) => this.#previews[`raw/${line.ingredientId}`])
    const revision = digest(JSON.stringify([1, recipe, model, entries, preview, thumbs]))
    const link = this.#links(recipe, actor, revision, policy)
    const finished = link(model[tier])
    const vessel = finished.nodes.filter((n) => n.startsWith('vessel'))
    // Liquids, dissolved spices and other blended inputs share their actual cooked component.
    const nodes = (ingredient: string) =>
      finished.nodes.filter((n) => n === `food_${ingredient}` || n.startsWith(`food_${ingredient}_`))
    const ingredients = recipe.ingredients.map((line, i): Binding => {
      const own = nodes(line.ingredientId),
        raw: Metric | undefined = entries[i]?.[tier]
      const thumb = thumbs[i]
      return {
        lineId: line.id,
        ingredientId: line.ingredientId,
        thumb: thumb && raw ? link(thumb, true) : null,
        raw: raw ? link(raw) : null,
        cookedNodes: own.length ? own : nodes(mixed[id] ?? ''),
        assembled: { translation: [0, 0, 0], rotation: [0, 0, 0], scale: 1 },
        deconstructed: { slot: i, rotation: [0, 0, 0], scale: 1 },
      }
    })
    const scene: Scene = {
      schema: 1,
      id: `dish.${id}`,
      recipeId: id,
      recipeVersion: version,
      assetVersion: revision,
      quality: tier,
      available: ['lite', 'full'],
      finished,
      preview: preview ? link(preview, true) : null,
      vessel,
      ingredients,
      camera: { elevation: cameraDefaults[id] ?? 40, yaw: 0, minZoom: 0.7, maxZoom: 1.55 },
      description: {
        it:
          'Vista 3D di ' +
          (recipe.title.it ?? recipe.title.en) +
          '. I modelli illustrano gli ingredienti, non le quantità.',
        en:
          'Interactive 3D serving of ' +
          recipe.title.en +
          '. Ingredient models illustrate the recipe, not portion counts.',
        fil: `3D na larawan ng ${recipe.title.fil}. Ipinapakita nito ang mga sangkap, hindi ang dami.`,
      },
      rights: {
        credit: 'Kucino demo • original procedural models',
        license: 'Local evaluation only',
        scope: policy.restricted ? 'restricted' : 'public',
        expiresAt: policy.expiresAt,
      },
    }
    verifyBindings(scene, recipe)
    return freeze(scene)
  }
}
