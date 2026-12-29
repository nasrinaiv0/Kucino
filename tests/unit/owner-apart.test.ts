import assert from 'node:assert/strict'
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'
import { OWNER_HEADERS } from '../../apps/api/owner/page.ts'

const files = (directory: string): string[] =>
  readdirSync(directory, { withFileTypes: true }).flatMap((entry) =>
    entry.isDirectory() ? files(join(directory, entry.name)) : [join(directory, entry.name)],
  )

test('the app knows nothing of the owner console: no link, no code, no place in its offline cache', () => {
  const sources = files('apps/mobile').filter((file) => /\.(ts|js|html|css)$/.test(file))
  assert.ok(sources.length > 200)
  for (const file of sources) {
    const text = readFileSync(file, 'utf8')
    assert.doesNotMatch(text, /\/owner\b|owner\/v1|apps\/owner|api\/owner/, file)
  }
  // And the console brings no script, style or address from anywhere else.
  const page = readFileSync('apps/owner/index.html', 'utf8')
  assert.match(page, /<meta name="robots" content="noindex/)
  assert.doesNotMatch(page, /https?:|<script(?![^>]*\bsrc="[a-z0-9-]+\.js")|style=|onload=|onclick=/)
  assert.doesNotMatch(OWNER_HEADERS['Content-Security-Policy'] ?? '', /unsafe|https?:|\*|blob:/)
})
/** The one sentence about prices: that they are not set here. */
const NOT_HERE = "'Prices are set in the App Store and Google Play.'"
test('nothing of the console or the settings names a price', () => {
  const where = ['packages/contracts', 'packages/domain', 'apps/api/owner', 'apps/api/settings', 'apps/owner']
  for (const file of where.flatMap(files).filter((one) => /(settings|owner|plan-of|standing)/.test(one))) {
    const code = readFileSync(file, 'utf8')
      .replace(/\/\*.*?\*\/|\/\/[^\n]*/gs, '')
      .replace(NOT_HERE, '')
    assert.doesNotMatch(code, /price|amount|currency|[$€₱]\s?\d/i, file)
  }
})
test('the console keeps to its own rules: no markup from text, no word for people that Kucino does not use', () => {
  const sources = files('apps/owner').filter((file) => /\.(ts|css|html)$/.test(file))
  assert.ok(sources.length > 30)
  for (const file of sources) {
    const text = readFileSync(file, 'utf8')
    assert.doesNotMatch(text, /innerHTML|outerHTML|insertAdjacentHTML|DOMParser|\beval\b|localStorage/, file)
    assert.doesNotMatch(text, /\bguests?\b|\badmins?\b/i, file)
    if (file.endsWith('.ts')) assert.ok(text.split('\n').length <= 160, `${file} is too long`)
    if (!file.endsWith('.css')) continue
    const rules = text.replace(/\/\*.*?\*\//gs, '')
    assert.doesNotMatch(rules, /gradient|url\(|@font-face/, file)
    // No borders, but for people whose system replaces every colour.
    const plain = rules.replace(/@media \(forced-colors: active\) \{.*?\n\}/s, '')
    assert.doesNotMatch(plain, /border(-top|-bottom|-left|-right)?:(?! 0;)/, file)
  }
})
