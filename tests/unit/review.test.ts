import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdtempSync, readFileSync, symlinkSync, unlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { changes, record } from '../../tools/handoff.ts'

test('handoff includes committed, staged, removed, untracked and symlink changes without values or stale results', () => {
  const dir = mkdtempSync(join(tmpdir(), 'handoff-'))
  const git = (...args: string[]) => execFileSync('git', args, { cwd: dir, stdio: 'pipe' })
  git('init', '-b', 'main')
  git('config', 'user.email', 'synthetic@example.invalid')
  git('config', 'user.name', 'Local tester')
  writeFileSync(join(dir, 'old'), 'old')
  git('add', 'old')
  git('commit', '-m', 'base')
  git('switch', '-c', 'demo')
  unlinkSync(join(dir, 'old'))
  git('commit', '-am', 'change')
  writeFileSync(join(dir, 'staged'), 'private values')
  git('add', 'staged')
  writeFileSync(join(dir, 'new ` note'), 'private text')
  symlinkSync('/dev/null', join(dir, 'pointer'))
  const before = changes(dir)
  assert.deepEqual(
    before.files.map((x) => x.path),
    ['new ` note', 'old', 'pointer', 'staged'],
  )
  writeFileSync(join(dir, 'staged'), 'modified content')
  const after = changes(dir)
  assert.notEqual(before.id, after.id)
  const path = record(dir, before, [{ command: 'lint', status: 'passed' }])
  const report = readFileSync(path, 'utf8')
  assert.match(report, /stale/i)
  assert.doesNotMatch(report, /private text|modified content|private values/)
  assert.match(report, /pointer/)
  assert.match(report, /new .* note/)
  assert.throws(() => changes(dir, '--help'))
})
