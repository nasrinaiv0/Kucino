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
test('an address written short is written out before its /64 is taken', () => {
  // Two different connections: `::` stands for one empty group here, not for four.
  assert.equal(callerOf('2001:db8::5:a:b:c:d'), '2001:db8:0:5::/64')
  assert.equal(callerOf('2001:db8::6:a:b:c:d'), '2001:db8:0:6::/64')
  assert.equal(callerOf('2001:db8:0:5:a:b:c:d'), callerOf('2001:db8::5:a:b:c:d'))
  assert.equal(callerOf('::5:6:a:b:c:d'), '0:0:5:6::/64')
  assert.equal(callerOf('1::2:3:4:5:6:7'), '1:0:2:3::/64')
  assert.equal(callerOf('2001:db8:1::'), '2001:db8:1:0::/64')
  assert.equal(callerOf('2001:db8::1'), '2001:db8:0:0::/64')
  assert.equal(callerOf('::'), '0:0:0:0::/64')
  // A dotted end is two groups, and never among the first four.
  assert.equal(callerOf('2001:db8:1::203.0.113.7'), '2001:db8:1:0::/64')
  assert.equal(callerOf('64:ff9b::203.0.113.7'), '64:ff9b:0:0::/64')
  // An old address inside a new one is one caller however it is spelled.
  for (const spelled of [
    '::ffff:cb00:7107',
    '0:0:0:0:0:ffff:203.0.113.7',
    '::FFFF:CB00:7107',
    '0::ffff:203.0.113.7',
  ])
    assert.equal(callerOf(spelled), '203.0.113.7', spelled)
  assert.equal(callerOf('::fffe:cb00:7107'), '0:0:0:0::/64')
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
