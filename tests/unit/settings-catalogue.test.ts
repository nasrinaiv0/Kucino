import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  DEFAULTS,
  noticeNow,
  PARTS,
  readSettings,
  SECTIONS,
  sections,
} from '../../packages/contracts/settings.ts'

test('the built-in settings are Kucino as it was: everything on, 20 and 3, nothing hidden, no plans', () => {
  assert.deepEqual(readSettings({}), DEFAULTS)
  assert.deepEqual(
    Object.values(DEFAULTS.parts),
    PARTS.map(() => true),
  )
  assert.deepEqual(Object.keys(DEFAULTS.parts).sort(), [...PARTS].sort())
  assert.deepEqual(DEFAULTS.limits, { hearts: 20, days: 3 })
  assert.deepEqual(DEFAULTS.plans, { required: false, freeDays: 7 })
  assert.deepEqual(Object.keys(DEFAULTS), [...SECTIONS])
  // Every built-in section is one the console could have written.
  for (const section of SECTIONS) assert.ok(sections[section].safeParse(DEFAULTS[section]).success, section)
})
test('whatever the project answers, settings come out, and never an error', () => {
  for (const odd of [null, undefined, 7, 'x', [], [1], { parts: 7 }, { parts: [] }, { limits: 'none' }])
    assert.deepEqual(readSettings(odd), DEFAULTS, JSON.stringify(odd))
  assert.deepEqual(readSettings({ keys: { secret: 'x' }, allergies: { off: true } }), DEFAULTS)
})
test('a broken key falls back alone and costs no other', () => {
  const read = readSettings({
    parts: { chat: false, voice: 'no', steam: 0, more: false },
    limits: { hearts: 5, days: 99 },
    dishes: { hidden: ['adobo', 'pad_thai'], premium: ['Not An Id'], picks: 'adobo' },
    look: { palette: 'olive', theme: 'neon' },
    plans: { required: 'true', freeDays: 14 },
  })
  assert.deepEqual(read.parts, { ...DEFAULTS.parts, chat: false })
  assert.deepEqual(read.limits, { hearts: 5, days: 3 })
  assert.deepEqual(read.dishes, { hidden: ['adobo', 'pad_thai'], premium: [], picks: [] })
  assert.deepEqual(read.look, { palette: 'olive', theme: 'system' })
  // Only the plain word switches plans on. The days are read all the same.
  assert.deepEqual(read.plans, { required: false, freeDays: 14 })
  assert.equal(readSettings({ plans: { required: true } }).plans.required, true)
  assert.deepEqual(readSettings({ limits: { hearts: null, days: null } }).limits, {
    hearts: null,
    days: null,
  })
  for (const days of [0, 31, 7.5, '7', null])
    assert.equal(readSettings({ plans: { freeDays: days } }).plans.freeDays, 7)
  for (const hearts of [0, -1, 501, 2.5, '20'])
    assert.equal(readSettings({ limits: { hearts } }).limits.hearts, 20)
  assert.deepEqual(readSettings({ dishes: { hidden: ['adobo', 'adobo'] } }).dishes.hidden, [])
})
test('a notice is plain text with an end, or it is not shown', () => {
  const good = {
    en: ' Closed on Sunday ',
    fil: 'Sarado sa Linggo',
    it: 'Chiuso domenica',
    until: '2027-01-31',
  }
  const read = readSettings({ notice: good }).notice
  assert.deepEqual(read, { ...good, en: 'Closed on Sunday' })
  const bad = [
    { ...good, en: '<b>Sale</b>' },
    { ...good, it: 'two\nlines' },
    { ...good, fil: 'x'.repeat(141) },
    { ...good, until: 'tomorrow' },
    { ...good, until: '2027-02-31' },
    { en: 'only one' },
    { ...good, link: 'https://example.test' },
  ]
  for (const one of bad) assert.deepEqual(readSettings({ notice: one }).notice, DEFAULTS.notice)
  const [last, after] = [Date.UTC(2027, 0, 31, 23, 59), Date.UTC(2027, 1, 1, 0, 0)]
  assert.deepEqual(noticeNow(read, last), read)
  assert.equal(noticeNow(read, after), null)
  assert.equal(noticeNow(DEFAULTS.notice, last), null)
  assert.deepEqual(noticeNow({ ...read, until: null }, after), { ...read, until: null })
})
test('what the console may write is strict: no key more, no key less', () => {
  assert.ok(sections.parts.safeParse(DEFAULTS.parts).success)
  assert.ok(!sections.parts.safeParse({ ...DEFAULTS.parts, allergyNotice: false }).success)
  assert.ok(!sections.parts.safeParse({ chat: false }).success)
  assert.ok(!sections.limits.safeParse({ hearts: 20, days: 3, premium: 1 }).success)
  assert.ok(!sections.plans.safeParse({ required: true, freeDays: 7, price: '4.99' }).success)
  assert.ok(!sections.dishes.safeParse({ hidden: [], premium: [], picks: Array(25).fill('a') }).success)
})
