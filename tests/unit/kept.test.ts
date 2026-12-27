import assert from 'node:assert/strict'
import { test } from 'node:test'
import { joinMeals, marked, match, readMeals } from '../../apps/mobile/kept.ts'
import { noSaves } from '../../apps/mobile/shell/copy.ts'

const loved = (recipeId: string, version = '1.0.0') => ({ recipeId, version })
const meal = (sessionId: string, completedAt: number) => ({
  id: `h-${sessionId}`,
  sessionId,
  recipeId: 'adobo',
  version: '1.0.0',
  actualPortions: '4',
  completedAt,
})

test('a server that has forgotten everything is asked for the hearts again', () => {
  const saves = marked(noSaves(), 'adobo', '1.0.0', true, 50)
  const { loved: shown, again } = match(saves, [])
  assert.deepEqual(shown, [loved('adobo')])
  assert.deepEqual(again, [loved('adobo')])
})
test('a heart taken away stays away, even where an old server still has it', () => {
  const saves = marked(marked(noSaves(), 'adobo', '1.0.0', true, 50), 'adobo', '1.0.0', false, 60)
  assert.deepEqual(match(saves, [loved('adobo')]).loved, [])
})
test('hearts given before this device kept a list are taken over', () => {
  const first = match(noSaves(), [loved('halo'), loved('kare')])
  assert.deepEqual(first.loved, [loved('halo'), loved('kare')])
  assert.deepEqual(first.again, [])
  assert.deepEqual(match(first.saves, []).again, [loved('halo'), loved('kare')])
})
test('another edition on the server gives way to the one that was loved', () => {
  const saves = marked(noSaves(), 'adobo', '2.0.0', true, 50)
  const { loved: shown, again } = match(saves, [loved('adobo')])
  assert.deepEqual([shown, again], [[loved('adobo', '2.0.0')], [loved('adobo', '2.0.0')]])
})
test('meals outlive the server, each counted once and the newest first', () => {
  const kept = joinMeals([meal('a', 1), meal('b', 3)], [meal('b', 3), meal('c', 2)])
  assert.deepEqual(
    kept.map(({ sessionId }) => sessionId),
    ['b', 'c', 'a'],
  )
  assert.deepEqual(readMeals(JSON.stringify(kept)), kept)
  assert.equal(
    joinMeals(
      Array.from({ length: 500 }, (_, i) => meal(String(i), i)),
      [],
    ).length,
    366,
  )
})
test('a list that was damaged or changed by hand is not trusted', () => {
  assert.deepEqual(readMeals('{"a":1}'), [])
  assert.deepEqual(readMeals('nonsense'), [])
  assert.deepEqual(readMeals(null), [])
  assert.deepEqual(readMeals(JSON.stringify([{ ...meal('a', 1), version: 3 }, meal('b', 2)])), [meal('b', 2)])
})
