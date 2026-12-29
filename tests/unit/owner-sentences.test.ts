/** The log of the owner site in plain sentences. */
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { sentence } from '../../apps/owner/sentences.ts'
import type { LogLine } from '../../packages/contracts/owner.ts'
import { DEFAULTS, type Section, type Settings } from '../../packages/contracts/settings.ts'

const NOW = new Date('2026-12-29T10:12:00Z')
const say = (more: Partial<LogLine>) =>
  sentence(
    {
      ...{ id: 1, at: NOW.toISOString(), owner: 'boss@example.com', what: 'settings_written' as const },
      ...{ subject: null, person: null, before: null, after: null, ...more },
    },
    NOW,
    { timeZone: 'UTC' },
  )
const set = <S extends Section>(subject: S, after: Partial<Settings[S]>, before?: Partial<Settings[S]>) =>
  say({
    subject,
    before: before ? { ...DEFAULTS[subject], ...before } : null,
    after: { ...DEFAULTS[subject], ...after },
  })

test('what was done to a person', () => {
  const person = 'ana@example.com'
  const given = (until: string | null) =>
    say({ what: 'plan_given', person, after: { source: 'gift', until } })
  assert.equal(given('2027-01-29T12:00:00Z'), 'Premium given to ana@example.com until 29 Jan 2027')
  assert.equal(given(null), 'Premium given to ana@example.com with no end')
  assert.equal(say({ what: 'plan_ended', person }), 'Premium of ana@example.com ended')
  assert.equal(say({ what: 'plan_ended' }), 'Premium of somebody who is gone ended')
  assert.equal(say({ what: 'person_deleted' }), 'A person was deleted')
})
test('what was set, and how it was before', () => {
  assert.equal(set('parts', { videos: false }), 'Videos switched off')
  assert.equal(set('parts', { steam: false }, { videos: false }), 'Videos switched on. Steam switched off')
  assert.equal(set('limits', { hearts: 50 }), 'Saved dishes without a plan: 50, was 20')
  assert.equal(set('limits', { days: 2 }, { days: null }), 'Planned days without a plan: 2, was no limit')
  assert.equal(
    set('dishes', { hidden: ['adobo', 'pho'] }, { hidden: ['ramen'] }),
    'Hidden dishes: 2 added, 1 taken out',
  )
  assert.equal(
    set('dishes', { picks: ['b', 'a'] }, { picks: ['a', 'b'] }),
    'Chef’s picks put in another order',
  )
  assert.equal(set('notice', { it: 'Ciao' }), 'Notice on Home: “Ciao”')
  assert.equal(set('notice', {}, { en: 'Hello' }), 'Notice on Home taken away')
  assert.equal(
    set('notice', { en: 'Hello', until: '2027-01-02' }, { en: 'Hello' }),
    'Notice on Home: another last day',
  )
  assert.equal(set('look', { palette: 'olive', theme: 'dark' }), 'Look for new people: Olive, dark')
  assert.equal(
    set('plans', { required: true, freeDays: 14 }),
    'A plan is needed after the free days. Free days: 14, was 7',
  )
})
test('a line this page cannot read is still a line', () => {
  assert.equal(say({ subject: 'something_new', after: { a: 1 } }), 'Settings saved')
  assert.equal(say({ subject: 'parts', before: 7, after: 'odd' }), 'Settings saved')
  assert.equal(say({ what: 'plan_given', after: 'odd' }), 'Premium given to somebody who is gone with no end')
})
