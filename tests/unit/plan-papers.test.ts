/**
 * What both stores want beside a button that sells a plan, held to the source of the page. The
 * browser test (tests/e2e/plans.spec.ts) looks at the page itself.
 */
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { APPLE_TERMS } from '../../packages/domain/legal.ts'

const read = (path: string) => readFileSync(new URL(`../../${path}`, import.meta.url), 'utf8')
const PAGE = read('apps/mobile/plans/page.ts')

test('the terms and the privacy policy stand under the button to buy, by the names Apple uses', () => {
  const sale = PAGE.slice(PAGE.indexOf('function sale('), PAGE.indexOf('function parts('))
  assert.match(sale, /return \[choice, why, go, terms, papers\(\), restore\(\)\]/)
  assert.match(PAGE, /page\('#\/legal\/terms', t\('Terms of Use',/)
  assert.match(PAGE, /page\('#\/legal\/privacy', t\('Privacy Policy',/)
  assert.match(PAGE, /apple &&\s+link\(\s+APPLE_TERMS,/)
})
test('the line under the button says the plan, its length, the store’s price, and how it renews and ends', () => {
  assert.match(PAGE, /\$\{name\(\)\} · \$\{planName\(offer\)\}/)
  assert.match(PAGE, /'\{price\} \{period\}\. Renews by itself until you cancel\. Cancel any time/)
  assert.match(PAGE, /\{ price: offer\.price, period: perTime\(offer\) \}/)
  // The price is the store's own text. None is written in the page.
  for (const file of ['page', 'choice', 'words', 'now'])
    assert.doesNotMatch(read(`apps/mobile/plans/${file}.ts`), /[$€£₱]\s?\d/, file)
})
test('the iPhone app may open Apple’s agreement, and only at that exact address', () => {
  assert.ok(read('apps/native/assets/sources.txt').split('\n').includes(APPLE_TERMS))
})
test('before an account is deleted, somebody with a plan is told that the store goes on charging', () => {
  const sheet = read('apps/mobile/account/mine.ts')
  assert.match(sheet, /const goesOn = planGoesOn\(\)/)
  assert.match(sheet, /This does not cancel your plan\. The store keeps charging you/)
  // Google wants the way to end a plan in the account too, not only in the sheet.
  assert.equal(sheet.match(/^ {4}managing\(\),$/gm)?.length, 2)
})
