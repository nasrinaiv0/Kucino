import { mkdirSync } from 'node:fs'
import { readFile } from 'node:fs/promises'
import { createServer, type ServerResponse } from 'node:http'
import { z } from 'zod'
import { scaleRecipe, validPortions } from '../../packages/calculation/scale.ts'
import { demoAvailability } from '../../packages/domain/availability.ts'
import { publicFile } from '../../packages/domain/legal.ts'
import { Catalog } from './catalog.ts'
import { Drafts } from './drafts.ts'
import { body, error, guard, HostedProfiles, Profiles, reply } from './http.ts'
import { digest } from './media.ts'
import { Planner } from './plans.ts'
import * as request from './requests.ts'
import { Store, StoreError } from './store.ts'

const types: Record<string, string> = {
  css: 'text/css',
  js: 'text/javascript',
  html: 'text/html',
  woff2: 'font/woff2',
  svg: 'image/svg+xml',
  webp: 'image/webp',
  avif: 'image/avif',
  glb: 'model/gltf-binary',
  png: 'image/png',
  mp3: 'audio/mpeg',
  webmanifest: 'application/manifest+json',
  txt: 'text/plain',
  json: 'application/json',
}
async function staticFile(path: string, res: ServerResponse) {
  // The privacy policy, the terms, erasing and help have short addresses of their own.
  const file = path === '/' ? 'index.html' : (publicFile(path) ?? path.slice(1))
  const type = types[file.split('.').at(-1) ?? '']
  if (typeof type !== 'string' || !/^[a-zA-Z0-9_-]+\.[a-z0-9]+$/.test(file))
    throw new StoreError(404, 'unavailable')
  const data = await readFile(`build/web/${file}`).catch(() => null)
  if (!data) throw new StoreError(404, 'unavailable')
  res
    .writeHead(200, { 'Content-Type': type, 'Content-Length': data.length, 'Cache-Control': 'no-cache' })
    .end(data)
}
function parts(route: string, count: number) {
  return route.split('/').filter(Boolean).length === count
}
const missing = () => new StoreError(404, 'unavailable')

type Options = {
  db: string
  catalog?: Catalog
  /** The addresses of a hosted copy. Its servers come and go, and none keeps anything for long. */
  hosts?: readonly string[]
}
export function app(options: Options) {
  const catalog = options.catalog ?? new Catalog()
  const profiles = options.hosts
    ? new HostedProfiles()
    : new Profiles(options.db === ':memory:' ? null : `${options.db}.profiles`)
  const store = new Store(options.db, (_, id, version) => catalog.allowed(id, version))
  const planner = new Planner(() => catalog.recipes())
  const drafts = new Drafts()
  let windowStart = 0,
    requests = 0
  const server = createServer(
    { maxHeaderSize: 8192, requestTimeout: 10000, headersTimeout: 9000 },
    async (req, res) => {
      try {
        const url = guard(req, res, options.hosts)
        const path = url.pathname,
          method = req.method
        if (Date.now() - windowStart > 60000) {
          windowStart = Date.now()
          requests = 0
        }
        if (++requests > 3600) throw new StoreError(429, 'rate_limit')
        if (path.startsWith('/media/') && method === 'GET') {
          const record = catalog.asset(req.url ?? '', profiles.actor(req) ?? 'guest')
          const { sha256, bytes } = record.file
          const data = record.preview ?? (await readFile(`build/library/${sha256}`).catch(() => null))
          if (!data || data.length !== bytes || digest(data) !== sha256) throw missing()
          const maxAge = Math.min(60, Math.floor(((record.expiresAt ?? Infinity) - Date.now()) / 1000))
          if (maxAge <= 0) throw missing()
          res.writeHead(200, {
            'Content-Type': record.image ? 'image/webp' : 'model/gltf-binary',
            'Content-Length': bytes,
            'Cache-Control': record.restricted
              ? 'private, no-store'
              : `public, max-age=${maxAge}, must-revalidate`,
            ETag: `"${sha256}"`,
          })
          res.end(data)
          return
        }
        if (!path.startsWith('/v1/')) {
          if (method !== 'GET') throw missing()
          await staticFile(path, res)
          return
        }
        const actor = profiles.actor(req)
        const expected = req.headers['x-kucino-profile']
        const privateRoute =
          path.startsWith('/v1/me/') ||
          path.startsWith('/v1/cooking-sessions') ||
          (path === '/v1/demo' && method === 'DELETE')
        // The cookie determines identity. A tab must prove it still expects
        // that identity before it can read, change, or clear private state.
        if ((privateRoute || expected !== undefined) && (!actor || actor !== expected))
          throw new StoreError(401, 'changed_profile')
        if (path === '/v1/demo') {
          if (method === 'POST') {
            await body(req, z.strictObject({}))
            const account = actor ?? profiles.open(res)
            const serverNow = Date.now(),
              until = Math.min(profiles.session(req)?.until ?? Infinity, serverNow + 86400000)
            return reply(res, {
              account,
              cards: catalog.cards(account),
              serverNow,
              until,
              availability: demoAvailability,
            })
          }
          if (method === 'DELETE') {
            if (actor) store.forget(actor)
            profiles.close(req, res)
            return reply(res, { closed: true })
          }
        }
        const [, , group = '', id = '', action = '', version = '', suffix = ''] = path.split('/')
        if (method === 'GET' && group === 'recipes') {
          if (!id) return reply(res, catalog.cards(actor ?? 'guest'))
          if (action !== 'versions' || !version || !parts(path, suffix ? 6 : 5)) throw missing()
          const recipe = catalog.recipe(id, version)
          if (suffix === 'scene') {
            const tier = z.enum(['lite', 'full']).parse(url.searchParams.get('tier') ?? 'full')
            const scene = catalog.scene(id, version, tier, actor ?? 'guest')
            if (!scene) throw missing()
            return reply(res, scene)
          }
          if (suffix) throw missing()
          const { portions, locale } = request.scale.parse({
            locale: 'en',
            portions: String(recipe.servings ?? 1),
            ...Object.fromEntries(url.searchParams),
          })
          if (!validPortions(recipe, portions)) throw new StoreError(422, 'invalid_portions')
          return reply(res, scaleRecipe(recipe, portions, locale))
        }
        if (method === 'GET' && group === 'menu' && id && parts(path, 3)) {
          const { portions, locale } = request.served.parse(Object.fromEntries(url.searchParams))
          return reply(res, drafts.serve(id, locale, portions))
        }
        if (!actor) throw new StoreError(401, 'sign_in')
        // Worked out afresh each time. Nothing about the household is kept.
        if (path === '/v1/plans/generate' && method === 'POST')
          return reply(res, await planner.plan(await body(req, z.unknown())))
        if (path === '/v1/plans/week' && method === 'POST')
          return reply(res, planner.week(await body(req, z.unknown())))
        // A hosted copy knows only the people one short-lived server has met. That is not everyone.
        if (path === '/v1/popular' && method === 'GET')
          return reply(res, options.hosts ? [] : store.popular(catalog.kin()))
        if (group === 'me' && id === 'bookmarks') {
          if (!action && method === 'GET' && parts(path, 3)) return reply(res, store.bookmarks(actor))
          if (action && parts(path, 4) && (method === 'PUT' || method === 'DELETE')) {
            const pin = method === 'PUT' ? await body(req, request.pin) : null
            store.bookmark(actor, action, pin?.version ?? null)
            return reply(res, store.bookmarks(actor))
          }
        }
        if (method === 'GET' && path === '/v1/me/cooking-history') return reply(res, store.history(actor))
        if (group === 'cooking-sessions') {
          // Another server had it. Calling it gone would make the app drop the dish, so it is
          // told to try later, and cooking goes on from the copy on the device.
          if (options.hosts && id && !store.holds(actor, id)) throw new StoreError(503, 'session_elsewhere')
          if (method === 'GET' && parts(path, id ? 3 : 2))
            return reply(res, id ? store.get(actor, id) : store.active(actor))
          if (method === 'POST') {
            const key = z.uuid().parse(req.headers['idempotency-key'])
            if (!id && parts(path, 2)) {
              const start = await body(req, request.start)
              const recipe = catalog.recipe(start.recipeId, start.version)
              if (!validPortions(recipe, start.portions)) throw new StoreError(422, 'invalid_portions')
              return reply(
                res,
                store.start(actor, key, scaleRecipe(recipe, start.portions, start.locale)),
                201,
              )
            }
            if (action === 'events' && parts(path, 4)) {
              const { expectedRevision, event } = await body(req, request.update)
              return reply(res, store.event(actor, id, key, expectedRevision, event))
            }
            if (action === 'complete' && parts(path, 4)) {
              const { expectedRevision, ...finish } = await body(req, request.complete)
              return reply(res, store.complete(actor, id, key, expectedRevision, finish))
            }
          }
        }
        throw missing()
      } catch (e) {
        error(res, e)
      }
    },
  )
  server.on('close', () => store.close())
  return server
}

if (import.meta.main) {
  const port = Number(process.env.PORT ?? 4173)
  if (!Number.isInteger(port) || port < 1024 || port > 65535) throw new Error('Invalid port')
  mkdirSync('.cache', { mode: 0o700, recursive: true })
  const server = app({ db: process.env.KUCINO_TEST === '1' ? ':memory:' : '.cache/recipes.sqlite' })
  server.listen(port, '127.0.0.1', () => console.log(`Kucino local demo http://127.0.0.1:${port}`))
  for (const signal of ['SIGTERM', 'SIGINT']) process.once(signal, () => server.close())
}
