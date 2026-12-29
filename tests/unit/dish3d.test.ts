import assert from 'node:assert/strict'
import { existsSync } from 'node:fs'
import { readdir, readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { test } from 'node:test'
import { HERE, QUEUES, queued, READY, ready, waiting } from '../../tools/dish3d/ready.ts'
import { records, SHOTS } from '../../tools/menu.ts'
import { filesOf, readPlates } from '../../tools/plates.ts'

const lists = await Promise.all(
  QUEUES.map(async (file) => [file, queued(await readFile(join(HERE, file), 'utf8'))] as const),
)
const { held } = await records('content/menu')

test('no dish has two builders, and each has a photograph from above', () => {
  const owner = new Map<string, string>()
  for (const [file, dishes] of lists)
    for (const dish of dishes) {
      assert.equal(owner.get(dish), undefined, `${dish} is in ${owner.get(dish)} and in ${file}`)
      owner.set(dish, file)
      assert.ok(
        held[dish]?.some(({ shot }) => shot === SHOTS.above),
        dish,
      )
    }
})
test('a dish that is in the app already is only built anew by the queue that made it', async () => {
  const live = await readPlates('content/plated')
  for (const [file, dishes] of lists)
    if (file !== 'queue-claude.txt')
      assert.deepEqual(
        dishes.filter((dish) => live[dish]),
        [],
        file,
      )
})
test('a dish that waits to be joined is whole and matches its photograph', async () => {
  const dishes = await waiting()
  for (const dish of dishes) await ready(dish)
  const files = dishes.flatMap((dish) => [
    ...Object.values(filesOf(dish)),
    `${dish}.json`,
    `${dish}.sheet.jpg`,
  ])
  assert.deepEqual((existsSync(READY) ? await readdir(READY) : []).sort(), files.sort())
})
test('what is written about a dish carries the name of a dish on the menu', async () => {
  for (const folder of ['bodies', 'plans'])
    for (const file of await readdir(join(HERE, folder))) {
      const dish = file.replace(/\.json$/, '')
      assert.ok(held[dish], file)
      assert.equal(typeof JSON.parse(await readFile(join(HERE, folder, file), 'utf8')), 'object')
    }
})
