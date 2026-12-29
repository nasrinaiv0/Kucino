import { randomUUID } from 'node:crypto'
import { expect, type Page, test } from '@playwright/test'
import { build } from 'esbuild'
import type { Offline, Submit } from '../../apps/mobile/offline.ts'
import type { Session } from '../../packages/contracts/cooking.ts'
import { snapshot } from '../storage/fixture.ts'

declare global {
  interface Window {
    recovery: { Offline: typeof Offline }
    offline: Offline
    calls: Parameters<Submit>[]
  }
}

const target = 'http://127.0.0.1:4173/recovery-test'
const session: Session = {
  id: randomUUID(),
  snapshot: snapshot(),
  currentStep: 'prepare',
  revision: 1,
  state: 'in_progress',
  hash: 'a'.repeat(64),
  completedSteps: [],
  timers: [],
  playbackMs: 0,
}
const start = async (page: Page) => {
  const source = await build({
    entryPoints: ['apps/mobile/offline.ts'],
    bundle: true,
    write: false,
    platform: 'browser',
    format: 'iife',
    globalName: 'recovery',
  })
  const script = source.outputFiles[0]?.text
  if (!script) throw Error('Missing offline bundle')
  await page.route('**/*', (route) => {
    const url = route.request().url()
    if (url === target)
      return route.fulfill({
        contentType: 'text/html',
        body: '<!doctype html><script src="/offline.js"></script>',
      })
    if (url === 'http://127.0.0.1:4173/offline.js')
      return route.fulfill({ contentType: 'text/javascript', body: script })
    return route.abort()
  })
  await page.goto(target)
  await page.evaluate(async (session) => {
    const now = Date.now()
    window.calls = []
    const offline = await window.recovery.Offline.open(
      { account: 'account-a', serverNow: now, until: now + 86400000 },
      async (...args) => {
        window.calls.push(args)
        throw new TypeError('offline')
      },
    )
    if (!offline?.persistent) throw Error('Expected IndexedDB')
    window.offline = offline
    await offline.remember(session)
    await offline.set('preference', 'private-text')
  }, session)
}

test('encrypted browser data survives reload and retries the exact attempted finish', async ({ page }) => {
  await start(page)
  const before = await page.evaluate(async (session) => {
    const checked = await window.offline.apply(session, { kind: 'check', stepId: 'verify', done: true })
    await window.offline.apply(checked, {
      confirmCooked: true,
      actualPortions: '2',
      consumePantry: false,
      notes: 'private-note',
    })
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open('kucino-offline')
      request.onsuccess = () => resolve(request.result)
      request.onerror = () => reject(request.error)
    })
    const read = async () =>
      new Promise<{ key: CryptoKey; body: ArrayBuffer; iv: Uint8Array }>((resolve, reject) => {
        const request = db.transaction('secure').objectStore('secure').get('profile')
        request.onsuccess = () => resolve(request.result)
        request.onerror = () => reject(request.error)
      })
    const box = await read()
    await window.offline.set('preference', 'private-text')
    const second = await read()
    db.close()
    const raw = JSON.stringify(box) + new TextDecoder().decode(box.body)
    return {
      extractable: box.key.extractable,
      algorithm: box.key.algorithm.name,
      iv: box.iv.length,
      fresh: box.iv.some((v, i) => v !== second.iv[i]),
      leaks: ['private-note', 'account-a', 'private-text', session.id].filter((token) => raw.includes(token)),
      first: window.calls[0],
    }
  }, session)
  expect(before.extractable).toBe(false)
  expect(before.algorithm).toBe('AES-GCM')
  expect(before.iv).toBe(12)
  expect(before.fresh).toBe(true)
  expect(before.leaks).toEqual([])
  await page.reload()
  const after = await page.evaluate(async (session) => {
    const calls: Parameters<Submit>[] = []
    const client = await window.recovery.Offline.open(null, async (...args) => {
      calls.push(args)
      const [, , revision, action] = args
      return {
        ...session,
        revision: revision + 1,
        completedSteps: ['verify'],
        state: 'kind' in action ? 'in_progress' : 'completed',
      }
    })
    if (!client) throw Error('Offline grant missing')
    const note = (await client.recoverable(session.id))?.notes
    const preference = await client.get('preference')
    const count = await client.pending()
    const state = (await client.sessions())[0]?.state
    await client.sync()
    return {
      note,
      preference,
      count,
      state,
      calls,
      pending: await client.pending(),
      active: await client.sessions(),
    }
  }, session)
  expect(after.note).toBe('private-note')
  expect(after.preference).toBe('private-text')
  expect(after.count).toBe(2)
  expect(after.state).toBe('in_progress')
  expect(after.calls[0]).toEqual(before.first)
  expect(after.calls.map((args) => args[2])).toEqual([1, 2])
  expect(after.pending).toBe(0)
  expect(after.active).toEqual([])
})

test('an account change or explicit clear invalidates stale handles and deletes the encrypted cache', async ({
  page,
}) => {
  await start(page)
  const result = await page.evaluate(async () => {
    const { Offline } = window.recovery
    const now = Date.now()
    const next = await Offline.open(
      { account: 'account-b', serverNow: now, until: now + 10000 },
      async () => {
        throw Error('unused')
      },
    )
    if (!next) throw Error('missing new account')
    const old = await window.offline.set('preference', 'old').then(
      () => false,
      () => true,
    )
    const absent = (await next.get('preference')) === undefined
    await Offline.clear()
    const reopened = await Offline.open(null, async () => {
      throw Error('unused')
    })
    return { old, absent, cleared: reopened === null }
  })
  expect(result).toEqual({ old: true, absent: true, cleared: true })
})

test('two connections cannot overwrite newer progress or unrelated encrypted entries', async ({ page }) => {
  await start(page)
  const result = await page.evaluate(async (session) => {
    const other = await window.recovery.Offline.open(null, async () => {
      throw new TypeError('offline')
    })
    if (!other) throw Error('no second client')
    await Promise.all([other.set('second', 2), window.offline.set('first', 1)])
    const edits = await Promise.allSettled([
      other.apply(session, { kind: 'step', stepId: 'verify' }),
      window.offline.apply(session, { kind: 'pause' }),
    ])
    return {
      first: await other.get('first'),
      second: await window.offline.get('second'),
      pending: await other.pending(),
      success: edits.filter((e) => e.status === 'fulfilled').length,
    }
  }, session)
  expect(result).toEqual({ first: 1, second: 2, pending: 1, success: 1 })
})

test('retiring one pending edition preserves other meals and clears its own detail cache', async ({
  page,
}) => {
  await start(page)
  const otherId = randomUUID()
  const result = await page.evaluate(
    async ({ session, otherId }) => {
      const other = structuredClone(session)
      other.id = otherId
      other.snapshot.recipe.version = 'v2'
      await window.offline.remember(other)
      await window.offline.remember(session)
      await window.offline.set('detail.dish.v1.en.base', 'old')
      await window.offline.set('detail.dish.v2.en.base', 'current')
      await window.offline.apply(other, { kind: 'pause' })
      await window.offline.apply(session, { kind: 'pause' })
      const sent: string[] = []
      const live = await window.recovery.Offline.open(null, async (id) => {
        sent.push(id)
        if (id === session.id) throw Object.assign(new Error('retired'), { status: 404 })
        return { ...other, revision: 2, state: 'paused' }
      })
      if (!live) throw Error('Expected offline data')
      await live.sync()
      return {
        sent,
        ids: (await live.sessions()).map((x) => x.id),
        pending: await live.pending(),
        old: (await live.get('detail.dish.v1.en.base')) ?? null,
        current: await live.get('detail.dish.v2.en.base'),
        unrelated: await live.get('preference'),
      }
    },
    { session, otherId },
  )
  expect(result.sent.sort()).toEqual([session.id, otherId].sort())
  expect(result).toMatchObject({
    ids: [otherId],
    pending: 0,
    old: null,
    current: 'current',
    unrelated: 'private-text',
  })
})

test('a device that cannot keep the key works without a copy, and stores nothing unsealed', async ({
  page,
}) => {
  // What WebKit does in an iPhone app that has no access to its key chain.
  await page.addInitScript(() => {
    const put = IDBObjectStore.prototype.put
    IDBObjectStore.prototype.put = function (value: unknown, key?: IDBValidKey) {
      if (
        typeof value === 'object' &&
        value !== null &&
        Object.values(value).some((v) => v instanceof CryptoKey)
      )
        throw new DOMException('The object can not be cloned.', 'DataCloneError')
      return put.call(this, value, key)
    }
  })
  await page.goto('/#/explore')
  await expect(page.getByRole('heading', { level: 1, name: 'Explore' })).toBeVisible()
  await expect(page.getByText('This did not open')).toHaveCount(0)
  const kept = await page.evaluate(
    () =>
      new Promise((resolve, reject) => {
        const request = indexedDB.open('kucino-offline')
        request.onerror = () => reject(request.error)
        request.onsuccess = () => {
          const all = request.result.transaction('secure').objectStore('secure').getAll()
          all.onsuccess = () => resolve(all.result)
        }
      }),
  )
  expect(kept).toEqual([])
})

test('what a locked phone could not save is kept, and saved with the next change', async ({ page }) => {
  await start(page)
  const saved = await page.evaluate(async () => {
    const put = IDBObjectStore.prototype.put
    IDBObjectStore.prototype.put = () => {
      throw new DOMException('The object can not be cloned.', 'DataCloneError')
    }
    await window.offline.set('while-locked', 'kept')
    const meanwhile = await window.offline.get('while-locked')
    IDBObjectStore.prototype.put = put
    await window.offline.set('after', 'too')
    return meanwhile
  })
  expect(saved).toBe('kept')
  await page.goto(target)
  const back = await page.evaluate(async () => {
    const offline = await window.recovery.Offline.open(null, async () => {
      throw new TypeError('offline')
    })
    return offline && [await offline.get('while-locked'), await offline.get('after'), offline.persistent]
  })
  expect(back).toEqual(['kept', 'too', true])
})
