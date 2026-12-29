import { StoreError } from '../storage/errors.ts'
import type { Project } from './project.ts'

/** The project did not answer in time, or not in a way that can be read. Guests never meet this. */
export const away = () => new StoreError(503, 'accounts_unavailable')

const LIMIT = 4000
const LONGEST = 1_500_000
type Asked = { method?: string; token?: string; body?: unknown; prefer?: string; limit?: number }
export type Answer = { status: number; body: unknown }

/**
 * One request to the project. It goes to the configured address and nowhere else, follows no
 * redirect, waits four seconds at most and reads a bounded answer. What it throws says nothing
 * of what was sent or what came back.
 */
export async function ask(project: Project, path: string, asked: Asked = {}): Promise<Answer> {
  const url = new URL(path, project.origin)
  if (url.origin !== project.origin || !path.startsWith('/')) throw away()
  const headers: Record<string, string> = { apikey: project.key, accept: 'application/json' }
  if (asked.token) headers.authorization = `Bearer ${asked.token}`
  if (asked.body !== undefined) headers['content-type'] = 'application/json'
  if (asked.prefer) headers.prefer = asked.prefer
  try {
    const answer = await fetch(url, {
      method: asked.method ?? 'GET',
      headers,
      body: asked.body === undefined ? undefined : JSON.stringify(asked.body),
      redirect: 'error',
      signal: AbortSignal.timeout(asked.limit ?? LIMIT),
    })
    const text = await answer.text()
    if (text.length > LONGEST) throw away()
    return { status: answer.status, body: text ? JSON.parse(text) : null }
  } catch {
    throw away()
  }
}
