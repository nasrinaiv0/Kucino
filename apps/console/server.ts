/**
 * The owner's photo console. It listens on this computer only, and every change
 * needs the key printed at start-up. It is not part of the app or its API.
 */
import { execFile } from 'node:child_process'
import { createHash, randomBytes, timingSafeEqual } from 'node:crypto'
import { readdir, readFile } from 'node:fs/promises'
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http'
import { join } from 'node:path'
import { promisify } from 'node:util'
import { build } from 'esbuild'
import { z } from 'zod'
import { type Credit, Shelf, ShelfError } from './shelf.ts'

const MAX_UPLOAD = 20 * 1024 * 1024
const order = z.strictObject({ files: z.array(z.string().max(120)).max(24) })

export type Asset = { type: string; data: Buffer }
export type Options = {
  shelf: Shelf
  key: string
  names: Record<string, string>
  assets: Record<string, Asset>
  publish: () => Promise<void>
}

async function body(req: IncomingMessage, limit: number) {
  const chunks: Buffer[] = []
  let length = 0
  for await (const chunk of req) {
    length += chunk.length
    if (length > limit) throw new ShelfError(413, 'That file is larger than 20 MB.')
    chunks.push(chunk)
  }
  return Buffer.concat(chunks)
}
function send(res: ServerResponse, status: number, type: string, data: string | Buffer) {
  res.writeHead(status, { 'Content-Type': type }).end(data)
}
const json = (res: ServerResponse, value: unknown, status = 200) =>
  send(res, status, 'application/json; charset=utf-8', JSON.stringify(value))

function guard(req: IncomingMessage, res: ServerResponse) {
  res.setHeader('Cache-Control', 'no-store')
  res.setHeader('X-Content-Type-Options', 'nosniff')
  res.setHeader('Referrer-Policy', 'no-referrer')
  res.setHeader('Cross-Origin-Resource-Policy', 'same-origin')
  res.setHeader(
    'Content-Security-Policy',
    "default-src 'none'; script-src 'self'; style-src 'self'; font-src 'self'; img-src 'self' blob:; " +
      "connect-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'",
  )
  // A page elsewhere cannot reach this by pointing its own name at this computer.
  const host = req.headers.host
  if (!host || ![`127.0.0.1:${req.socket.localPort}`, `localhost:${req.socket.localPort}`].includes(host))
    throw new ShelfError(403, 'Open the console from the address it printed.')
  if (req.method !== 'GET' && req.headers.origin !== `http://${host}`)
    throw new ShelfError(403, 'That request came from another page.')
  return new URL(req.url ?? '/', `http://${host}`)
}

export function consoleServer(options: Options) {
  const { shelf } = options
  const expected = createHash('sha256').update(options.key).digest()
  const allowed = (req: IncomingMessage) => {
    const given = String(req.headers['x-console-key'] ?? '')
    return timingSafeEqual(createHash('sha256').update(given).digest(), expected)
  }
  let publishing = false

  async function api(req: IncomingMessage, res: ServerResponse, url: URL) {
    if (!allowed(req)) throw new ShelfError(401, 'Open the console using the full link it printed.')
    const [, , group, recipe = ''] = url.pathname.split('/')
    if (req.method === 'GET' && group === 'state') {
      const manifest = await shelf.read()
      const dishes = shelf.recipes.map((id) => ({
        id,
        name: options.names[id] ?? id,
        photos: manifest[id] ?? [],
      }))
      return json(res, { dishes })
    }
    if (req.method === 'POST' && group === 'photos') {
      const query = url.searchParams
      if (query.get('rights') !== 'yes') throw new ShelfError(400, 'Confirm that you may use this photo.')
      const credit: Credit = {
        title: query.get('title') ?? '',
        author: query.get('author')?.trim() ?? '',
        license: query.get('license') ?? '',
        licenseURL: query.get('licenseURL') || null,
        source: query.get('source') || null,
      }
      const input = await body(req, MAX_UPLOAD)
      return json(res, {
        photos: await shelf.add(recipe, input, credit, query.get('replace') ?? undefined),
      })
    }
    if (req.method === 'PUT' && group === 'photos') {
      const parsed = order.safeParse(JSON.parse((await body(req, 8192)).toString('utf8') || 'null'))
      if (!parsed.success) throw new ShelfError(400, 'That order is not valid.')
      return json(res, { photos: await shelf.arrange(recipe, parsed.data.files) })
    }
    if (req.method === 'POST' && group === 'publish') {
      if (publishing) throw new ShelfError(409, 'The app is already updating.')
      publishing = true
      try {
        await options.publish()
      } finally {
        publishing = false
      }
      return json(res, { published: true })
    }
    throw new ShelfError(404, 'Not found.')
  }

  async function route(req: IncomingMessage, res: ServerResponse) {
    const url = guard(req, res)
    if (url.pathname.startsWith('/api/')) return api(req, res, url)
    if (req.method !== 'GET') throw new ShelfError(404, 'Not found.')
    const photo = /^\/photos\/([a-z0-9]+(?:-[a-z0-9]+)*\.webp)$/.exec(url.pathname)?.[1]
    if (photo) {
      const data = await readFile(join(shelf.directory, photo)).catch(() => null)
      if (!data) throw new ShelfError(404, 'Not found.')
      return send(res, 200, 'image/webp', data)
    }
    if (url.pathname === '/favicon.ico') return send(res, 204, 'image/x-icon', '')
    const asset = Object.hasOwn(options.assets, url.pathname) ? options.assets[url.pathname] : undefined
    if (!asset) throw new ShelfError(404, 'Not found.')
    send(res, 200, asset.type, asset.data)
  }

  return createServer({ maxHeaderSize: 16384, requestTimeout: 60000 }, (req, res) => {
    route(req, res).catch((error: unknown) => {
      if (!(error instanceof ShelfError)) console.error('console request failed', req.method, error)
      if (res.headersSent) return res.destroy()
      const known = error instanceof ShelfError
      json(
        res,
        { message: known ? error.message : 'Something went wrong. Check the terminal.' },
        known ? error.status : 500,
      )
    })
  })
}

export async function assets(): Promise<Record<string, Asset>> {
  const script = await build({
    entryPoints: ['apps/console/ui/main.ts'],
    bundle: true,
    write: false,
    format: 'esm',
    target: ['chrome120', 'safari17', 'firefox120'],
  })
  const font = (name: string, axes: string) =>
    readFile(`node_modules/@fontsource-variable/${name}/files/${name}-latin-${axes}-normal.woff2`)
  return {
    '/': { type: 'text/html; charset=utf-8', data: await readFile('apps/console/ui/index.html') },
    '/console.css': { type: 'text/css', data: await readFile('apps/console/ui/style.css') },
    '/console.js': { type: 'text/javascript', data: Buffer.from(script.outputFiles[0]?.contents ?? []) },
    '/nunito.woff2': { type: 'font/woff2', data: await font('nunito', 'wght') },
    '/fraunces.woff2': { type: 'font/woff2', data: await font('fraunces', 'soft') },
  }
}

async function dishNames() {
  const names: Record<string, string> = {}
  const recipe = z.object({ title: z.object({ en: z.string() }) })
  for (const file of await readdir('content/recipes')) {
    if (!file.endsWith('.json')) continue
    const data = recipe.parse(JSON.parse(await readFile(join('content/recipes', file), 'utf8')))
    names[file.slice(0, -5)] = data.title.en
  }
  return names
}

if (import.meta.main) {
  const port = Number(process.env.CONSOLE_PORT ?? 4180)
  if (!Number.isInteger(port) || port < 1024 || port > 65535) throw new Error('Invalid port')
  const names = await dishNames()
  const key = randomBytes(24).toString('hex')
  const run = promisify(execFile)
  const server = consoleServer({
    shelf: new Shelf(process.env.KUCINO_PHOTOS ?? 'content/photos', Object.keys(names).sort()),
    key,
    names,
    assets: await assets(),
    // A fixed command: nothing from a request reaches it.
    publish: async () => {
      await run(process.execPath, ['tools/build.ts', '--web'], { timeout: 120_000 })
    },
  })
  server.listen(port, '127.0.0.1', () => console.log(`Photo console: http://127.0.0.1:${port}/#key=${key}`))
  for (const signal of ['SIGTERM', 'SIGINT']) process.once(signal, () => server.close())
}
