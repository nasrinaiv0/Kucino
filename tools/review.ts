// One local review pass. No publishing, Git mutation, signing or automatic approval.
import { spawnSync } from 'node:child_process'
import { mkdirSync, writeFileSync } from 'node:fs'
import { changes, type Result, record } from './handoff.ts'

const root = process.cwd()
const snapshot = changes(root, process.argv[2])
const results: Result[] = []
mkdirSync('artifacts', { recursive: true })
function run(command: string, args: string[], options: { out?: string; label?: string } = {}) {
  const label = options.label ?? [command, ...args].join(' ')
  console.log(`\nChecking ${label}`)
  const start = performance.now()
  const result = spawnSync(command, args, {
    cwd: root,
    encoding: 'utf8',
    stdio: options.out ? ['ignore', 'pipe', 'inherit'] : 'inherit',
    maxBuffer: 32 * 1024 * 1024,
  })
  const status = result.error ? 'unavailable' : result.status === 0 ? 'passed' : 'failed'
  if (options.out && status === 'passed') writeFileSync(options.out, result.stdout)
  results.push({ command: label, status, durationMs: Math.round(performance.now() - start) })
  console.log(`${label} — ${status}`)
  return status === 'passed'
}
const tools = process.env.KUCINO_ANDROID_TOOLS
try {
  const built = run('npm', ['run', 'build'])
  for (const target of ['typecheck', 'lint']) run('npm', ['run', target])
  run('npm', ['sbom', '--sbom-format=cyclonedx'], { out: 'artifacts/components.cdx.json' })
  run('node', ['tools/check-files.ts'])
  for (const file of [
    'tests/asset-raw/test_raw.py',
    'tests/asset-cooked/test_cooked.py',
    'tools/studio/test_studio.py',
  ])
    run('python3', ['-B', file])
  if (built) {
    run('npm', ['test'])
    run('npm', ['run', 'test:e2e'])
  } else results.push({ command: 'Node and browser tests need a fresh build', status: 'unavailable' })
  const apk = 'artifacts/recipe-unsigned.apk'
  const unsigned =
    tools &&
    run('python3', ['-B', 'apps/native/android/build.py', '--tools', tools, '--out', apk], {
      label: 'Build unsigned Android package using verified local tools',
    })
  run('python3', ['-B', 'tests/native/check.py', ...(unsigned ? ['--apk', apk] : [])])
  if (tools)
    run('python3', ['-B', 'tests/native/host/run.py', '--tools', tools], {
      label: 'Android Activity host tests',
    })
  else
    results.push({
      command: 'Set KUCINO_ANDROID_TOOLS for the unsigned build and Android host tests',
      status: 'unavailable',
    })
} finally {
  const path = record(root, snapshot, results)
  const fresh = changes(root, snapshot.base).id === snapshot.id
  console.table(results)
  console.log('Review record', path)
  console.log(
    'Device checks, independent review, CI and release approvals are separate. No remote action taken.',
  )
  if (!fresh || results.some((r) => r.status !== 'passed')) process.exitCode = 1
}
