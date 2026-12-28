import assert from 'node:assert/strict'
import { test } from 'node:test'
import { callerOf, hostedCaller } from '../../apps/api/account/caller.ts'

test('a caller is an address, and a whole /64 of the new kind is one caller', () => {
  assert.equal(callerOf('203.0.113.7'), '203.0.113.7')
  assert.equal(callerOf(' 203.0.113.7 '), '203.0.113.7')
  assert.equal(callerOf('::ffff:203.0.113.7'), '203.0.113.7')
  // One home connection has all of these.
  const home = [
    '2001:db8:1:2::1',
    '2001:0db8:0001:0002:aaaa:bbbb:cccc:dddd',
    '2001:DB8:1:2:ffff::',
    '[2001:db8:1:2::9]',
  ]
  assert.deepEqual([...new Set(home.map(callerOf))], ['2001:db8:1:2::/64'])
  assert.notEqual(callerOf('2001:db8:1:3::1'), callerOf('2001:db8:1:2::1'))
  assert.equal(callerOf('::1'), '0:0:0:0::/64')
  assert.equal(callerOf('fe80::1%eth0'), 'fe80:0:0:0::/64')
})
test('what is no address is one caller for all, so made-up words open no new count', () => {
  for (const word of [undefined, '', 'unknown', 'a, b', '999.1.1.1', '1.2.3.4:80', 'x'.repeat(500)])
    assert.equal(callerOf(word), 'unknown', word)
})
test('behind a host, the caller is the last address the host wrote, not the first a caller sent', () => {
  assert.equal(hostedCaller('203.0.113.7'), '203.0.113.7')
  assert.equal(hostedCaller('198.51.100.1, 203.0.113.7'), '203.0.113.7')
  assert.equal(hostedCaller('made up,198.51.100.1 ,\t2001:db8:1:2::1'), '2001:db8:1:2::/64')
  assert.equal(hostedCaller(['198.51.100.1', '203.0.113.7']), '203.0.113.7')
  assert.equal(hostedCaller(undefined), 'unknown')
  assert.equal(hostedCaller('203.0.113.7, '), 'unknown')
})
