import { mkdirSync } from 'node:fs'
import { readFile } from 'node:fs/promises'
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http'
import { z } from 'zod'
import { scaleRecipe, validPortions } from '../../packages/calculation/scale.ts'
import { GUEST } from '../../packages/contracts/account.ts'
import { demoAvailability } from '../../packages/domain/availability.ts'
import { publicFile } from '../../packages/domain/legal.ts'
import { Brake } from './account/brake.ts'
import { type Block, callerOf, hostedCaller } from './account/caller.ts'
import { Accounts } from './account/door.ts'
import { type Project, readProject } from './account/project.ts'
import { door, forEverybody, keptWeek, said, whoIs } from './account/routes.ts'
import { Standings } from './account/standing.ts'
import { away } from './account/wire.ts'
import { Catalog } from './catalog.ts'
import { Drafts } from './drafts.ts'
import { body, error, guard, HostedProfiles, Profiles, reply } from './http.ts'
import { digest } from './media.ts'
import { Minute } from './minute.ts'
import { ownerRoutes } from './owner/routes.ts'
import { Planner } from './plans.ts'
import * as request from './requests.ts'
import { dishOf, forPlan, hidden, mayHeart, partOff, planNeeded, shown } from './settings/apply.ts'
import { everyDish } from './settings/dishes.ts'
import { PublicSettings } from './settings/reader.ts'
import { fromStore, openShop, shopRoutes, storeNotice } from './shop/routes.ts'
import { readShop, type ShopSettings } from './shop/settings.ts'
import type { Shop } from './shop/shop.ts'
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
/**
 * Calls of one caller in a minute. There is no count for everybody together: a few callers would
 * use it up within their own, and it would stop the app for all the others.
 */
const PER_CALLER = 1200

type Options = {
  db: string
  catalog?: Catalog
  /** The addresses of a hosted copy. Its servers come and go, and none keeps anything for long. */
  hosts?: readonly string[]
  /** Where signed-in people are kept. Without it there are only guests, as before accounts. */
  accounts?: Project | null
  /** How long asking for a code takes, and what time it is. Only a test says otherwise. */
  pace?: number
  clock?: () => number
  /** Where the owner console's page is, and how long its password check takes. */
  ownerPages?: string
  ownerPace?: number
  /** The blocks of a proxy that stands before the host, if any (account/caller.ts). */
  proxies?: readonly Block[]
  /** In-app purchases. Without it nothing is sold, and every address of the shop says so. */
  shop?: ShopSettings | null
  /** Only a test builds the shop itself, to stand in for the stores and the table. */
  shopOf?: (changed: (person: string) => void) => Shop
}
export function app(options: Options) {
  const catalog = options.catalog ?? new Catalog()
  const profiles = options.hosts
    ? new HostedProfiles()
    : new Profiles(options.db === ':memory:' ? null : `${options.db}.profiles`)
  const store = new Store(options.db, (_, id, version) => catalog.allowed(id, version))
  const dishes = everyDish(catalog)
  const menu = new Set(dishes.map(({ id }) => id))
  // Read with the publishable key, kept a minute, and never waited for (settings/reader.ts).
  const settings = new PublicSettings(options.accounts ?? null, {
    known: (id) => menu.has(id),
    now: options.clock,
  })
  const planner = new Planner(() => shown(settings.now(), catalog.recipes()))
  const drafts = new Drafts()
  const accounts = options.accounts
    ? new Accounts(options.accounts, { secure: !!options.hosts, pace: options.pace, now: options.clock })
    : null
  const standings = options.accounts
    ? new Standings(options.accounts, () => settings.now(), options.clock)
    : null
  const owner = options.accounts
    ? ownerRoutes(options.accounts, {
        ...{ secure: !!options.hosts, dishes, changed: () => settings.fresh() },
        ...{ pages: options.ownerPages, pace: options.ownerPace, now: options.clock },
      })
    : null
  // A purchase that was written or taken back is asked for anew, not answered from a minute ago.
  const planChanged = (person: string) => standings?.forget(person)
  const shop = options.shopOf?.(planChanged) ?? openShop(options.shop ?? null, planChanged)
  const clock = options.clock ?? Date.now
  const from = (req: IncomingMessage) =>
    options.hosts
      ? hostedCaller(req.headers['x-forwarded-for'], req.headers['cf-connecting-ip'], options.proxies)
      : callerOf(req.socket.remoteAddress)
  const minute = new Minute(clock)
  const shopBrake = new Brake(clock)
  const server = createServer(
    { maxHeaderSize: 8192, requestTimeout: 10000, headersTimeout: 9000 },
    async (req, res) => {
      try {
        const url = guard(req, res, options.hosts)
        const path = url.pathname,
          method = req.method
        const caller = from(req)
        if (path.startsWith('/v1/shop/')) {
          // Switched off: not even an answer that tells a store from a stranger.
          if (!shop) throw new StoreError(404, 'shop_unavailable')
          // The stores have a count of their own (shop/routes.ts): a flood there cannot stop the
          // app, nor the app them, nor junk a store's own word.
          if (fromStore(method, path))
            return reply(res, await storeNotice(shop, req, path, caller, clock(), minute))
        }
        // By caller, so that a flood from one place ends there and takes nothing from anybody else.
        // High enough for an office behind one address, and for a proxy's address that many people
        // share (account/caller.ts). Pictures, models and pages are counted apart.
        const calls = path.startsWith('/v1/') || path.startsWith('/owner/v1/')
        const [kind, most] = calls ? ['calls', PER_CALLER] : ['files', 6 * PER_CALLER]
        if (minute.add(`${kind} ${caller}`) > most) throw new StoreError(429, 'rate_limit')
        if (path.startsWith('/media/') && method === 'GET') {
          // Pictures and models are handed out to the guest profile, which a signed-in person keeps.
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
        if (path === '/owner' || path.startsWith('/owner/')) {
          // No project, no console: not even its page.
          if (!owner) throw missing()
          return await owner(req, res, url, caller)
        }
        if (!path.startsWith('/v1/')) {
          if (method !== 'GET') throw missing()
          await staticFile(path, res)
          return
        }
        const guest = profiles.actor(req)
        // Recipes and cooking never wait for the project that keeps accounts, awake or asleep.
        const set = settings.now()
        const asked = dishOf(path)
        // Except a dish that is only for a plan: there the server has to know who asks.
        const open = forEverybody(method, path) && !(standings && asked && forPlan(set, asked))
        const signed = await whoIs(accounts, req, res, caller, !open)
        const person = signed === 'away' ? null : signed
        // Signed in, a person is who their checked token says. Otherwise the guest of this device.
        const actor = person?.id ?? guest
        const expected = req.headers['x-kucino-profile']
        const privateRoute =
          path.startsWith('/v1/me/') ||
          path.startsWith('/v1/cooking-sessions') ||
          path === '/v1/account' ||
          path.startsWith('/v1/shop/') ||
          (path === '/v1/demo' && method === 'DELETE')
        if (path === '/v1/account/leave' && signed === 'away')
          return reply(res, await door(accounts, req, res, path, null, caller))
        // The device goes on from its own copy and asks again. It must not be taken for a guest.
        if (signed === 'away' && !open && (privateRoute || expected !== undefined || path === '/v1/demo'))
          throw away()
        // The cookie determines identity. A tab must prove it still expects
        // that identity before it can read, change, or clear private state.
        // Only where everybody gets the same is a tab that cannot be told just now let through.
        if (
          (privateRoute || (expected !== undefined && !(open && signed === 'away'))) &&
          (!actor || actor !== expected)
        )
          throw new StoreError(401, 'changed_profile')
        if (path.startsWith('/v1/account'))
          return reply(res, await door(accounts, req, res, path, person, caller))
        // Only for who is signed in, as their checked token says. The page names nobody.
        if (path.startsWith('/v1/shop/'))
          return reply(res, await shopRoutes(shop, req, path, person?.id ?? null, clock(), shopBrake))
        const mine = person && accounts ? accounts.kitchen(person, catalog) : null
        const off = partOff(set, method, path)
        if (off === 'quiet') return reply(res, [])
        if (off) throw missing()
        /** A dish that is hidden is not there. One that is only for a plan needs one that runs. */
        const served = async (dish: string) => {
          if (hidden(set, dish)) throw missing()
          if (!standings || !forPlan(set, dish)) return
          // Whoever cannot be told just now is not told to buy a plan they may have.
          const runs = signed === 'away' ? null : await standings.premium(person)
          if (runs === null) throw away()
          if (!runs) throw planNeeded()
        }
        if (path === '/v1/demo') {
          if (method === 'POST') {
            await body(req, z.strictObject({}))
            const here = accounts ? await accounts.arrive(req, res, person) : null
            const profile = guest ?? profiles.open(res)
            const account = here?.id ?? profile
            const serverNow = Date.now(),
              until = Math.min(profiles.session(req)?.until ?? Infinity, serverNow + 86400000)
            return reply(res, {
              account,
              cards: shown(set, catalog.cards(profile)),
              serverNow,
              until,
              availability: demoAvailability,
              person: here && said(here),
              accounts: !!accounts,
              guest: GUEST,
              // Only where there is a project: without one the answer is as it always was.
              ...(standings ? { settings: set, plans: await standings.told(here) } : {}),
            })
          }
          if (method === 'DELETE') {
            // Erasing takes every row. The account stays, and so does the sign-in if the page asks.
            // A token of a sign-in that is over erases nothing, wherever it was ended.
            if (person) await accounts?.sure(person)
            await mine?.erase()
            if (mine && url.searchParams.get('stay') === '1') return reply(res, { closed: true })
            if (person) await accounts?.leave(req, res, person, caller)
            if (guest) store.forget(guest)
            profiles.close(req, res)
            return reply(res, { closed: true })
          }
        }
        const [, , group = '', id = '', action = '', version = '', suffix = ''] = path.split('/')
        if (method === 'GET' && group === 'recipes') {
          if (!id) return reply(res, shown(set, catalog.cards(guest ?? 'guest')))
          if (action !== 'versions' || !version || !parts(path, suffix ? 6 : 5)) throw missing()
          await served(id)
          const recipe = catalog.recipe(id, version)
          if (suffix === 'scene') {
            const tier = z.enum(['lite', 'full']).parse(url.searchParams.get('tier') ?? 'full')
            const scene = catalog.scene(id, version, tier, guest ?? 'guest')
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
          await served(id)
          return reply(res, drafts.serve(id, locale, portions))
        }
        // What follows is the same for everybody, so whoever cannot be told just now, and has no
        // guest cookie left either (it lasts a week, a sign-in sixty days), is answered all the same.
        if (!actor && !(open && signed === 'away')) throw new StoreError(401, 'sign_in')
        // Worked out afresh each time. Nothing about the household is kept.
        if (path === '/v1/plans/generate' && method === 'POST')
          return reply(res, await planner.plan(await body(req, z.unknown())))
        if (path === '/v1/plans/week' && method === 'POST')
          return reply(res, planner.week(await body(req, z.unknown())))
        // A hosted copy knows only the people one short-lived server has met. That is not everyone.
        if (path === '/v1/popular' && method === 'GET')
          return reply(res, options.hosts ? [] : store.popular(catalog.kin()))
        if (!actor) throw missing()
        // What this person may keep: asked for only where something is about to be kept.
        const held = async () => (standings ? standings.of(person) : null)
        if (path === '/v1/me/week')
          return reply(res, await keptWeek(mine, req, req.method === 'PUT' ? await held() : null))
        // A signed-in person's things are their own rows in the database, a guest's are here.
        const kept = mine ?? store
        if (group === 'me' && id === 'bookmarks') {
          if (!action && method === 'GET' && parts(path, 3)) return reply(res, await kept.bookmarks(actor))
          if (action && parts(path, 4) && (method === 'PUT' || method === 'DELETE')) {
            const pin = method === 'PUT' ? await body(req, request.pin) : null
            const may = pin ? await held() : null
            if (may?.go === 'plan' || may?.limits?.hearts)
              mayHeart(
                may,
                (await kept.bookmarks(actor)).map(({ recipeId }) => recipeId),
                action,
              )
            await kept.bookmark(actor, action, pin?.version ?? null)
            return reply(res, await kept.bookmarks(actor))
          }
        }
        if (method === 'GET' && path === '/v1/me/cooking-history')
          return reply(res, await kept.history(actor))
        if (group === 'cooking-sessions') {
          // Another server had it. Calling it gone would make the app drop the dish, so it is
          // told to try later, and cooking goes on from the copy on the device.
          if (options.hosts && id && !mine && !store.holds(actor, id))
            throw new StoreError(503, 'session_elsewhere')
          if (method === 'GET' && parts(path, id ? 3 : 2))
            return reply(res, id ? await kept.get(actor, id) : await kept.active(actor))
          if (method === 'POST') {
            const key = z.uuid().parse(req.headers['idempotency-key'])
            if (!id && parts(path, 2)) {
              const start = await body(req, request.start)
              await served(start.recipeId)
              const recipe = catalog.recipe(start.recipeId, start.version)
              if (!validPortions(recipe, start.portions)) throw new StoreError(422, 'invalid_portions')
              return reply(
                res,
                await kept.start(actor, key, scaleRecipe(recipe, start.portions, start.locale)),
                201,
              )
            }
            if (action === 'events' && parts(path, 4)) {
              const { expectedRevision, event } = await body(req, request.update)
              return reply(res, await kept.event(actor, id, key, expectedRevision, event))
            }
            if (action === 'complete' && parts(path, 4)) {
              const { expectedRevision, ...finish } = await body(req, request.complete)
              return reply(res, await kept.complete(actor, id, key, expectedRevision, finish))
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
  const db = process.env.KUCINO_TEST === '1' ? ':memory:' : '.cache/recipes.sqlite'
  // No accounts unless a project is named. A stand-in on this machine may be named here too.
  const server = app({ db, accounts: readProject(process.env, true), shop: readShop(process.env) })
  server.listen(port, '127.0.0.1', () => console.log(`Kucino local demo http://127.0.0.1:${port}`))
  for (const signal of ['SIGTERM', 'SIGINT']) process.once(signal, () => server.close())
}
