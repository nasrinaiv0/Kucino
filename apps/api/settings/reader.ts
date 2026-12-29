import { DEFAULTS, readSettings, type Settings } from '../../../packages/contracts/settings.ts'
import type { Project } from '../account/project.ts'
import { ask } from '../account/wire.ts'

const MINUTE = 60_000
type Options = {
  /** Which dishes there are. An id that is none of them is dropped from every list. */
  known?: (id: string) => boolean
  now?: () => number
}

/**
 * The owner's settings as the app's server knows them. They are public: read with the
 * publishable key and no token, by the one function a guest may call.
 *
 * Nobody ever waits for them. `now()` answers at once with what was read last, and asks again
 * behind the answer when that is older than a minute. Until the first answer, and without a
 * project, the built-in settings hold; when the project does not answer, the last good ones do.
 * So for the first moments after a start a server shows Kucino as built.
 */
export class PublicSettings {
  #project: Project | null
  #known: (id: string) => boolean
  #now: () => number
  #held: Settings = DEFAULTS
  #asked = -Infinity
  #asking: Promise<void> | null = null

  constructor(project: Project | null, { known = () => true, now = Date.now }: Options = {}) {
    this.#project = project
    this.#known = known
    this.#now = now
    void this.fresh()
  }
  /** Asks the project now, whenever it was asked last. For the start, and for tests. */
  fresh(): Promise<void> {
    const project = this.#project
    if (!project) return Promise.resolve()
    this.#asked = this.#now()
    this.#asking ??= ask(project, '/rest/v1/rpc/kucino_settings', { method: 'POST', body: {} })
      .then(({ status, body }) => {
        // Anything but an object of sections is no answer: what was read before stays.
        if (status !== 200 || typeof body !== 'object' || body === null || Array.isArray(body)) return
        const read = readSettings(body)
        const there = (ids: string[]) => ids.filter((id) => this.#known(id))
        const { hidden, premium, picks } = read.dishes
        this.#held = {
          ...read,
          dishes: { hidden: there(hidden), premium: there(premium), picks: there(picks) },
        }
      })
      .catch(() => {})
      .finally(() => {
        this.#asking = null
      })
    return this.#asking
  }
  now(): Settings {
    if (this.#now() - this.#asked >= MINUTE) void this.fresh()
    return this.#held
  }
}
