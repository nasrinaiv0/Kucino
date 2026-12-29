import assert from 'node:assert/strict'
import { test } from 'node:test'
import { DEFAULTS, readPlain, readSettings } from '../../packages/contracts/settings.ts'

const kept: unknown[] = [
  undefined,
  null,
  7,
  'on',
  [],
  {},
  DEFAULTS,
  { parts: { chat: false, planner: 'no', hearts: 0, voice: null, steam: false, more: true } },
  { limits: { hearts: null, days: 7 } },
  { limits: { hearts: 501, days: 0 } },
  { limits: { hearts: 2.5, days: '3' } },
  { limits: { hearts: 1, days: 8 } },
  { dishes: { hidden: ['adobo', 'pad_thai'], premium: ['adobo'], picks: [] } },
  { dishes: { hidden: ['adobo', 'adobo'], premium: ['Adobo'], picks: 'adobo' } },
  { dishes: { hidden: ['adobo', 7], premium: [''], picks: Array.from({ length: 25 }, (_, n) => `d${n}`) } },
  { dishes: { picks: Array.from({ length: 24 }, (_, n) => `d${n}`) } },
  { notice: { en: '  Closed on Monday ', fil: '', it: '', until: '2027-01-31' } },
  { notice: { en: 'Open', fil: 'Bukas', it: 'Aperto', until: null } },
  { notice: { en: 'Open', fil: '', it: '' } },
  { notice: { en: 'Open', fil: '', it: '', until: 'soon' } },
  { notice: { en: 'Open', fil: '', it: '', until: '2027-02-31' } },
  { notice: { en: 'Open', fil: '', it: '', until: '2027-13-01' } },
  { notice: { en: '<b>Open</b>', fil: '', it: '', until: null } },
  { notice: { en: 'Open\nnow', fil: '', it: '', until: null } },
  { notice: { en: 'x'.repeat(141), fil: '', it: '', until: null } },
  { notice: { en: 'x'.repeat(140), fil: '', it: '', until: null } },
  { notice: { en: 'Open', fil: '', it: '', until: null, more: 1 } },
  { look: { palette: 'olive', theme: 'dark' } },
  { look: { palette: 'gold', theme: 1 } },
  { plans: { required: true, freeDays: 30 } },
  { plans: { required: 'true', freeDays: 31 } },
  { plans: { required: 1, freeDays: 0 } },
  { parts: [], limits: 'none', dishes: null, notice: 3, look: [], plans: true },
]
test('the page’s own reader and the catalogue read everything alike, and what the server read stays as it is', () => {
  for (const one of kept) {
    const read = readSettings(one)
    assert.deepEqual(readPlain(one), read, JSON.stringify(one))
    // What the server sends, and what the page keeps of it, is read once more without change.
    assert.deepEqual(readPlain(JSON.parse(JSON.stringify(read))), read)
  }
  assert.deepEqual(readPlain(undefined), DEFAULTS)
})
