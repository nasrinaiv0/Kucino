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
test('nothing of the console or the settings names a price', () => {
  const where = ['packages/contracts', 'packages/domain', 'apps/api/owner', 'apps/api/settings', 'apps/owner']
  for (const file of where.flatMap(files).filter((one) => /(settings|owner|plan-of|standing)/.test(one))) {
    const code = readFileSync(file, 'utf8').replace(/\/\*.*?\*\/|\/\/[^\n]*/gs, '')
    assert.doesNotMatch(code, /price|amount|currency|[$€₱]\s?\d/i, file)
  }
})
