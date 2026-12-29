import type { Grant } from './clock.ts'
import { type Draft, problem } from './queue.ts'

export type State = {
  generation: string
  grant: Grant
  drafts: Draft[]
  values: [string, unknown][]
  uncertain: boolean
}

type Box = { token: string; key: CryptoKey; iv: Uint8Array<ArrayBuffer>; body: ArrayBuffer }
const encoder = new TextEncoder()
let memory: State | null = null
/**
 * The newest state while the device refuses to keep its key: an iPhone that is locked, or an app
 * without access to its key chain. It is saved with the next change that the device takes, and is
 * never stored unsealed. `token` names the copy it follows, so that a newer one always wins.
 */
let held: { state: State | null; token: string | undefined } | null = null
const refusesKey = (error: unknown) => error instanceof DOMException && error.name === 'DataCloneError'

function connect(): Promise<IDBDatabase | null> {
  if (!globalThis.indexedDB || !globalThis.crypto?.subtle) return Promise.resolve(null)
  return new Promise((resolve, reject) => {
    const request = indexedDB.open('kucino-offline', 1)
    request.onupgradeneeded = () => request.result.createObjectStore('secure')
    request.onsuccess = () => {
      const db = request.result
      db.onversionchange = () => db.close()
      resolve(db)
    }
    request.onerror = () => reject(request.error)
    request.onblocked = () => reject(problem(503, 'offline_busy'))
  })
}

function readBox(db: IDBDatabase) {
  return new Promise<Box | undefined>((resolve, reject) => {
    const request = db.transaction('secure').objectStore('secure').get('profile')
    request.onerror = () => reject(request.error)
    request.onsuccess = () => resolve(request.result)
  })
}

// Crypto work happens outside an IDB transaction. Compare tokens and commit in
// one short transaction so concurrent tabs cannot replace newer edits.
function commit(db: IDBDatabase, token: string | undefined, next: Box | null) {
  return new Promise<boolean>((resolve, reject) => {
    const tx = db.transaction('secure', 'readwrite')
    const store = tx.objectStore('secure')
    let matched = false
    let refused: unknown
    tx.onabort = () => reject(refused ?? tx.error ?? problem(507, 'offline_write_failed'))
    tx.oncomplete = () => resolve(matched)
    const request = store.get('profile')
    request.onsuccess = () => {
      if (request.result?.token !== token) return
      matched = true
      try {
        if (next) store.put(next, 'profile')
        else store.delete('profile')
      } catch (error) {
        refused = error
        tx.abort()
      }
    }
  })
}

const aad = (token: string) => encoder.encode(`kucino-offline-v1/${token}`)
async function seal(bytes: Uint8Array<ArrayBuffer>, existing?: CryptoKey): Promise<Box> {
  const key =
    existing ??
    (await crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']))
  const iv = crypto.getRandomValues(new Uint8Array(12))
  const token = crypto.randomUUID()
  const body = await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: aad(token) }, key, bytes)
  return { token, key, iv, body }
}

async function unseal({ token, key, iv, body }: Box): Promise<State> {
  try {
    const bytes = await crypto.subtle.decrypt({ name: 'AES-GCM', iv, additionalData: aad(token) }, key, body)
    return JSON.parse(new TextDecoder().decode(bytes))
  } catch {
    throw problem(503, 'offline_corrupt')
  }
}

export class Vault {
  #db: IDBDatabase | null
  private constructor(db: IDBDatabase | null) {
    this.#db = db
  }
  get persistent() {
    return this.#db !== null && held === null
  }

  static async open() {
    try {
      return new Vault(await connect())
    } catch (error) {
      if (
        error instanceof DOMException &&
        (error.name === 'SecurityError' || error.name === 'InvalidStateError')
      )
        return new Vault(null)
      throw error
    }
  }

  static async clear() {
    memory = null
    held = null
    const db = await connect()
    if (!db) return
    try {
      await new Promise<void>((resolve, reject) => {
        const tx = db.transaction('secure', 'readwrite')
        tx.onabort = () => reject(tx.error)
        tx.oncomplete = () => resolve()
        tx.objectStore('secure').clear()
      })
    } finally {
      db.close()
    }
  }

  async read() {
    if (!this.#db) return structuredClone(memory)
    const box = await readBox(this.#db)
    if (held && held.token === box?.token) return structuredClone(held.state)
    return box ? unseal(box) : null
  }

  async change<T>(edit: (state: State | null) => [State | null, T]) {
    for (let attempt = 0; attempt < 5; attempt++) {
      const box = this.#db ? await readBox(this.#db) : undefined
      const waiting = held?.token === box?.token ? held : null
      const state = !this.#db
        ? structuredClone(memory)
        : waiting
          ? structuredClone(waiting.state)
          : box
            ? await unseal(box)
            : null
      const generation = state?.generation
      const [next, result] = edit(state)
      const bytes = encoder.encode(JSON.stringify(next))
      if (bytes.byteLength > 2_000_000) throw problem(507, 'offline_full')
      if (!this.#db) {
        memory = structuredClone(next)
        return result
      }
      const sealed = next ? await seal(bytes, next.generation === generation ? box?.key : undefined) : null
      try {
        if (!(await commit(this.#db, box?.token, sealed))) continue
        held = null
      } catch (error) {
        if (!refusesKey(error)) throw error
        held = { state: structuredClone(next), token: box?.token }
      }
      return result
    }
    throw problem(409, 'offline_busy')
  }
}
