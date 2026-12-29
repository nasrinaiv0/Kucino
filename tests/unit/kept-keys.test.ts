import assert from 'node:assert/strict'
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'

const files = (directory: string): string[] =>
  readdirSync(directory, { withFileTypes: true }).flatMap((entry) =>
    entry.isDirectory() ? files(join(directory, entry.name)) : [join(directory, entry.name)],
  )
/**
 * These read what others keep, each for a reason that is its own: the copy a person downloads
 * names every key, the iCloud copy and the look carry the choices of ui.ts, and the page starts
 * in the language chosen.
 */
const READERS = ['settings/copy.ts', 'settings/readable.ts', 'shell/cloud.ts', 'settings/look.ts', 'main.ts']

test('no two parts of the app keep different things under one name', () => {
  const owners = new Map<string, string[]>()
  for (const file of files('apps/mobile').filter((one) => /\.(ts|js)$/.test(one))) {
    if (READERS.some((reader) => file.endsWith(join('apps/mobile', reader)))) continue
    const keys = readFileSync(file, 'utf8').matchAll(/['"`](kucino-[a-z0-9-]*[a-z0-9])['"`]/g)
    for (const key of new Set([...keys].map((found) => found[1] ?? '')))
      owners.set(key, [...(owners.get(key) ?? []), file])
  }
  assert.ok(owners.size > 25)
  const shared = [...owners].filter(([, where]) => where.length > 1)
  assert.deepEqual(shared, [])
  // The plan somebody has and the wish for the chat are two things under two names.
  assert.deepEqual(owners.get('kucino-plan'), ['apps/mobile/plan/wish.ts'])
  assert.deepEqual(owners.get('kucino-premium'), ['apps/mobile/plans/state.ts'])
})
test('what the plans keep on a device is named in the copy a person downloads', () => {
  const copy = readFileSync('apps/mobile/settings/copy.ts', 'utf8')
  for (const key of ['kucino-premium', 'kucino-first-day', 'kucino-owner-set'])
    assert.ok(copy.includes(`'${key}'`), key)
})
