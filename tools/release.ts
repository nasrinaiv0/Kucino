/**
 * What a build says of itself in Settings: the version people see in the stores, and the commit
 * it was made from. A plus after the commit means files were changed and not yet committed.
 */
import { execFile } from 'node:child_process'
import { readFile } from 'node:fs/promises'
import { promisify } from 'node:util'
import { z } from 'zod'

const run = promisify(execFile)
const git = async (...words: string[]) => (await run('git', words)).stdout.trim()
const HASH = /^[0-9a-f]{7,40}$/

async function commit() {
  // The web host has no repository to ask, and names the commit itself.
  const named = process.env.VERCEL_GIT_COMMIT_SHA ?? ''
  if (HASH.test(named)) return named.slice(0, 7)
  try {
    const head = await git('rev-parse', 'HEAD')
    if (!HASH.test(head)) return ''
    const changed = await git('status', '--porcelain', '--untracked-files=no')
    return `${head.slice(0, 7)}${changed ? '+' : ''}`
  } catch {
    return ''
  }
}
export async function release(store = 'apps/native/store.json') {
  const { version } = z
    .object({ version: z.string().regex(/^\d+\.\d+\.\d+$/) })
    .parse(JSON.parse(await readFile(store, 'utf8')))
  return { version, build: await commit() }
}
