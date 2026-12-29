import assert from 'node:assert/strict'
import { test } from 'node:test'
import { FREE, readKnown } from '../../packages/contracts/plan-of.ts'

test('what a device kept of somebody’s plan is read with care: anything odd is no answer', () => {
  const at = Date.UTC(2027, 0, 1)
  const good = { plan: { kind: 'premium', source: 'apple', until: at + 1000 }, joined: at, at }
  assert.deepEqual(readKnown(good), good)
  assert.deepEqual(readKnown({ ...good, plan: { kind: 'premium', source: 'gift', until: null } })?.plan, {
    ...{ kind: 'premium', source: 'gift', until: null },
  })
  assert.deepEqual(readKnown({ plan: FREE, joined: at, at }), { plan: FREE, joined: at, at })
  // A plan from nowhere, or one that names a way of paying Kucino does not have, is no plan.
  assert.deepEqual(readKnown({ ...good, plan: { kind: 'premium', source: 'web', until: null } })?.plan, FREE)
  assert.deepEqual(readKnown({ ...good, plan: { kind: 'premium', until: null } })?.plan, FREE)
  assert.deepEqual(readKnown({ ...good, plan: { kind: 'gold', source: 'apple', until: null } })?.plan, FREE)
  for (const odd of [
    null,
    7,
    'premium',
    [],
    {},
    { plan: FREE },
    { ...good, at: 'now' },
    { ...good, joined: null },
  ])
    assert.equal(readKnown(odd), null, JSON.stringify(odd))
  assert.equal(readKnown({ ...good, plan: { kind: 'premium', source: 'apple', until: 'never' } }), null)
  assert.equal(readKnown({ ...good, plan: 'premium' }), null)
})
