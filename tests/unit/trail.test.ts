import assert from 'node:assert/strict'
import { beforeEach, test } from 'node:test'
import { above, forgetTrail, openedFrom } from '../../apps/mobile/shell/trail.ts'

const ME = '#/profile'
const SETTINGS = '#/settings'
const LOOK = '#/settings/look'
beforeEach(forgetTrail)

test('a page opened by its address alone leads to the page above it', () => {
  assert.deepEqual(openedFrom(LOOK, '', ME), { href: SETTINGS, behind: false })
  assert.deepEqual(openedFrom(SETTINGS, '', ME), { href: ME, behind: false })
  assert.equal(above('#/settings/data', ME), SETTINGS)
})
test('a page leads back to the one it was opened from, which lies right behind it', () => {
  assert.deepEqual(openedFrom(SETTINGS, ME, ME), { href: ME, behind: true })
  assert.deepEqual(openedFrom(LOOK, SETTINGS, ME), { href: SETTINGS, behind: true })
})
test('it is not always the same page: the settings opened from elsewhere lead back there', () => {
  assert.deepEqual(openedFrom(SETTINGS, '#/planner', ME), { href: '#/planner', behind: true })
})
test('coming back from a page it had opened changes nothing', () => {
  openedFrom(SETTINGS, '#/planner', ME)
  openedFrom(LOOK, SETTINGS, ME)
  assert.deepEqual(openedFrom(SETTINGS, LOOK, ME), { href: '#/planner', behind: false })
})
test('coming back from a page that was opened by its address is no way onward either', () => {
  openedFrom(LOOK, '', ME)
  assert.deepEqual(openedFrom(SETTINGS, LOOK, ME), { href: ME, behind: false })
})
test('drawing the same page again, as for another language, keeps its way back', () => {
  openedFrom(SETTINGS, ME, ME)
  assert.deepEqual(openedFrom(SETTINGS, SETTINGS, ME), { href: ME, behind: false })
})
