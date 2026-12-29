import { strict as assert } from 'node:assert'
import { execFileSync } from 'node:child_process'
import { lstatSync, readFileSync } from 'node:fs'

const list = execFileSync('git', ['ls-files', '--cached', '--others', '--exclude-standard', '-z'], {
  encoding: 'utf8',
})
  .split('\0')
  .filter(Boolean)
/**
 * Addresses a test hands over to see them refused, which only look like a name and a password.
 * That exact text is left out, so a real credential in the same file still fails.
 */
const HARMLESS: Readonly<Record<string, string>> = {
  'tests/native/urls.txt': '127.0.0.1:4173',
  'tests/integration/account.test.ts': 'user:pass@',
}
const suspect: string[] = []
for (const name of list) {
  if (!lstatSync(name, { throwIfNoEntry: false })?.isFile()) continue
  if (
    /(^|\/)(\.env(?:\.|$)|\.cache\/|node_modules\/)|\.(?:pem|key|p12|mobileprovision|keystore|sqlite3?|apk|ipa)$/i.test(
      name,
    )
  ) {
    suspect.push(name)
    continue
  }
  if (/\.(?:png|webp|avif|glb)$/.test(name)) continue
  const data = readFileSync(name, 'utf8')
  const harmless = HARMLESS[name]
  const body = harmless ? data.replaceAll(harmless, 'left-out') : data
  if (
    /-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----|(?:gh[pousr]_|github_pat_|sk-(?:proj-)?|xox[baprs]-)[\w-]{30,}|AKIA[0-9A-Z]{16}|https?:\/\/[^/\s]{1,80}:[^/\s]{1,128}@/i.test(
      body,
    )
  )
    suspect.push(name)
}
assert.deepEqual(
  suspect,
  [],
  `Review possible secrets or private build outputs. File names only: ${suspect.join(', ')}`,
)
const lock = JSON.parse(readFileSync('package-lock.json', 'utf8'))
const licenses = new Set<string>()
for (const [name, dep] of Object.entries<{ license?: string; integrity?: string; resolved?: string }>(
  lock.packages,
)) {
  if (!name) continue
  assert(dep.license, `Missing license declaration ${name}`)
  assert(dep.integrity?.startsWith('sha512-'), `Unpinned dependency ${name}`)
  assert(dep.resolved?.startsWith('https://registry.npmjs.org/'), `Unrecognized source ${name}`)
  licenses.add(dep.license)
}
console.log('Inspected', list.length, 'paths. Lockfile declarations:', [...licenses].sort().join(', '))
