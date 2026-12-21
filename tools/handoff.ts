import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import {
  closeSync,
  constants,
  lstatSync,
  mkdirSync,
  openSync,
  readlinkSync,
  readSync,
  writeFileSync,
} from 'node:fs'
import { join } from 'node:path'

export type Result = { command: string; status: 'passed' | 'failed' | 'unavailable'; durationMs?: number }
const hash = (text: string) => createHash('sha256').update(text).digest('hex')
function file(root: string, path: string) {
  const at = join(root, path)
  const st = lstatSync(at, { throwIfNoEntry: false })
  if (!st) return { path, kind: 'removed', digest: '–' }
  if (st.isSymbolicLink()) return { path, kind: 'link', digest: hash(readlinkSync(at)) }
  if (!st.isFile()) return { path, kind: 'inspect separately', digest: '–' }
  const digest = createHash('sha256'),
    buffer = Buffer.alloc(65536)
  const fd = openSync(at, constants.O_RDONLY | constants.O_NOFOLLOW)
  try {
    let n = readSync(fd, buffer)
    while (n) {
      digest.update(buffer.subarray(0, n))
      n = readSync(fd, buffer)
    }
  } finally {
    closeSync(fd)
  }
  return { path, kind: st.mode & 0o111 ? 'executable' : 'file', digest: digest.digest('hex') }
}
export function changes(root: string, ref?: string) {
  const git = (...args: string[]) =>
    execFileSync('git', args, {
      cwd: root,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'pipe'],
      maxBuffer: 32 * 1024 * 1024,
    })
  const rev = (value: string) => git('rev-parse', '--verify', '--end-of-options', `${value}^{commit}`).trim()
  const head = rev('HEAD'),
    branch = git('branch', '--show-current').trim()
  let base: string
  if (ref) base = rev(ref)
  else {
    try {
      base = git('merge-base', 'main', 'HEAD').trim()
      if (base === head) base = rev('HEAD^')
    } catch {
      base = head
    }
  }
  const names = (...args: string[]) =>
    git(...args)
      .split('\0')
      .filter(Boolean)
  const paths = new Set([
    ...names('diff', '--no-ext-diff', '--name-only', '--no-renames', '-z', base, '--'),
    ...names('diff', '--cached', '--no-ext-diff', '--name-only', '--no-renames', '-z', head, '--'),
    ...names('ls-files', '--others', '--exclude-standard', '-z'),
  ])
  const files = Array.from(paths)
    .sort()
    .map((path) => file(root, path))
  const index = hash(git('ls-files', '--stage', '-z'))
  const dirty = !!git('status', '--porcelain', '-z', '--untracked-files=normal')
  return { base, head, branch, files, dirty, id: hash(JSON.stringify([base, head, index, files])) }
}
// Only path metadata and checksums enter reports. Escape Markdown and direction controls.
const clean = (s: string) =>
  s.replace(/[\p{Cc}\p{Cf}`<>|]/gu, (c) => encodeURIComponent(c).replace('|', '%7C'))
export function record(root: string, before: ReturnType<typeof changes>, checks: Result[] = []) {
  const now = changes(root, before.base),
    changed = now.id !== before.id
  const dir = join(root, '.cache', 'handoffs')
  mkdirSync(dir, { recursive: true, mode: 0o700 })
  const path = join(dir, `${now.head}-${now.id.slice(0, 16)}-${Date.now()}.md`)
  const text = [
    '# Kucino change handoff',
    '',
    new Date().toISOString(),
    '',
    'Local branch `' +
      clean(now.branch || 'detached') +
      '`. Base `' +
      now.base +
      '`. Head `' +
      now.head +
      '`.',
    now.dirty ? 'Working changes included. This is not an exact-commit run.' : 'The working tree is clean.',
    `Snapshot \`${now.id}\`. ${now.files.length} affected paths.`,
    changed ? '**Stale results.** Files or revision changed during verification. Run a fresh review.' : '',
    '## Local evidence',
    '',
    ...(checks.length
      ? checks.map(
          (c) =>
            '- `' +
            clean(c.command) +
            '` — ' +
            c.status +
            (c.durationMs !== undefined ? ` (${c.durationMs} ms)` : ''),
        )
      : ['No checks run for this capture.']),
    '',
    '## File inventory',
    '',
    '| Relative path | State | SHA-256 |',
    '|---|---|---|',
    ...now.files.map((f) => `| \`${clean(f.path)}\` | ${f.kind} | ${f.digest} |`),
    '',
    '## Review and release',
    '',
    'See docs/engineering/agent-handoff.md for scope, accountable lead, decisions, tests, risks, evidence and open reviews. Include the scoped engineering record with this inventory. Review new and deleted paths and binary assets. Any unrecorded checks, independent review, CI, legal, native and release gates remain outstanding. This local record grants no release authority.',
    '',
  ].join('\n')
  writeFileSync(path, text, { mode: 0o600, flag: 'wx' })
  writeFileSync(join(dir, 'latest.md'), text, { mode: 0o600 })
  return path
}
if (import.meta.main) {
  const root = process.cwd()
  console.log(record(root, changes(root, process.argv[2])))
}
