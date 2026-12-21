import { randomUUID } from 'node:crypto'
import { mkdtempDisposableSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import type { TestContext } from 'node:test'
import { Store } from '../../apps/api/store.ts'
import { scaleRecipe } from '../../packages/calculation/scale.ts'
import type { Finish, Progress, Recipe, Scaled } from '../../packages/contracts/cooking.ts'

const label = { en: 'Fixture', fil: 'Halimbawa' }
export function snapshot(version = 'v1'): Scaled {
  const recipe: Recipe = {
    id: 'dish',
    version,
    title: label,
    description: label,
    cuisine: 'test',
    country: 'PH',
    difficulty: null,
    servings: 3,
    prepMinutes: null,
    cookMinutes: null,
    source: {
      url: 'https://example.invalid',
      title: 'Fixture',
      author: 'Fixture',
      license: 'CC BY-SA 4.0',
      licenseURL: 'https://example.invalid',
      changes: label,
    },
    allergens: [],
    safety: label,
    safetyURL: 'https://example.invalid',
    equipment: [],
    preparation: [],
    ingredients: [
      { id: 'rice', ingredientId: 'rice', name: label, amount: { unit: 'cup', min: '1' }, prep: label },
      { id: 'garlic', ingredientId: 'garlic', name: label, amount: { unit: 'clove', min: '3' }, prep: label },
    ],
    steps: [
      { id: 'prepare', title: label, instruction: label, lines: ['rice', 'garlic'], critical: false },
      { id: 'verify', title: label, instruction: label, lines: [], critical: true },
    ],
  }
  return scaleRecipe(recipe, '2', 'en')
}

export const finish: Finish = { confirmCooked: true, actualPortions: '2', consumePantry: false }
export const verified = { kind: 'check', stepId: 'verify', done: true } satisfies Progress
export const now = 1_800_000_000_000

export function setup(t: TestContext) {
  const temp = mkdtempDisposableSync(join(tmpdir(), 'kucino-demo-'))
  const path = join(temp.path, 'demo.sqlite')
  const clock = { time: now }
  const revoked = new Set<string>()
  const open = () =>
    new Store(
      path,
      (owner, id, version) => !revoked.has([owner, id, version].join(':')),
      () => clock.time,
    )
  const store = open()
  const db = new DatabaseSync(path)
  t.after(() => {
    db.close()
    store.close()
    temp.remove()
  })
  return { store, open, path, db, clock, revoked }
}

export function seed(db: DatabaseSync) {
  db.exec(`INSERT INTO pantry_items(owner,ingredient_id,unit,quantity,per_unit) VALUES
 ('a','rice','cup',2,3),('a','garlic','clove',2,1),
 ('b','rice','cup',12,3),('b','garlic','clove',5,1)`)
}

export function balances(db: DatabaseSync) {
  return db
    .prepare('SELECT quantity FROM pantry_items ORDER BY owner,ingredient_id')
    .all()
    .map((row) => row.quantity)
}

export const consume: Finish = { ...finish, consumePantry: true }

export function ready(store: Store, scaled = snapshot()) {
  const { id } = store.start('a', randomUUID(), scaled)
  store.event('a', id, randomUUID(), 1, verified)
  return id
}
