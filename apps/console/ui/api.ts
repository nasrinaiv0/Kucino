/** Typed calls to the console server. The key comes from the link it printed. */
import { z } from 'zod'

const photo = z.object({
  file: z.string(),
  thumb: z.string(),
  author: z.string(),
  license: z.string(),
  title: z.string(),
})
const dish = z.object({ id: z.string(), name: z.string(), photos: z.array(photo) })
const state = z.object({ dishes: z.array(dish) })
const list = z.object({ photos: z.array(photo) })
const failure = z.object({ message: z.string() })
export type Photo = z.infer<typeof photo>
export type Dish = z.infer<typeof dish>

const fromLink = new URLSearchParams(location.hash.slice(1)).get('key')
if (fromLink) {
  sessionStorage.setItem('console-key', fromLink)
  history.replaceState(null, '', location.pathname)
}

async function call(path: string, init: RequestInit = {}): Promise<unknown> {
  const headers = { 'x-console-key': sessionStorage.getItem('console-key') ?? '' }
  const response = await fetch(path, { ...init, headers }).catch(() => {
    throw new Error('The console is not running. Start it again with npm run console.')
  })
  const data: unknown = await response.json().catch(() => null)
  if (!response.ok) {
    const known = failure.safeParse(data)
    throw new Error(known.success ? known.data.message : 'Something went wrong.')
  }
  return data
}

export const api = {
  dishes: async () => state.parse(await call('/api/state')).dishes,
  arrange: async (id: string, files: string[]) =>
    list.parse(await call(`/api/photos/${id}`, { method: 'PUT', body: JSON.stringify({ files }) })).photos,
  add: async (id: string, file: File, credit: Record<string, string>) =>
    list.parse(await call(`/api/photos/${id}?${new URLSearchParams(credit)}`, { method: 'POST', body: file }))
      .photos,
  publish: async () => {
    await call('/api/publish', { method: 'POST' })
  },
}
