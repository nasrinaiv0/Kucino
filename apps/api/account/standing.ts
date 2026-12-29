import { FREE, type Known, type PlansTold } from '../../../packages/contracts/plan-of.ts'
import type { Settings } from '../../../packages/contracts/settings.ts'
import { HOLDS, type Standing, standing } from '../../../packages/domain/standing.ts'
import { StoreError } from '../storage/errors.ts'
import type { Signed } from './door.ts'
import type { Project } from './project.ts'
import { Rows } from './rows.ts'

const MINUTE = 60_000

/**
 * What the server knows of each signed-in person's plan, and what follows from it. The plan is
 * asked for with the person's own token, so nobody learns another's, and kept for a minute.
 *
 * The server knows no device: for it the free days count from the day the account was made. The
 * page counts from the earlier of that and its own first day, with the same rule
 * (packages/domain/standing.ts), so the page may be stricter than the server and never laxer.
 */
export class Standings {
  #project: Project
  #settings: () => Settings
  #now: () => number
  #known = new Map<string, Known>()

  constructor(project: Project, settings: () => Settings, now: () => number = Date.now) {
    this.#project = project
    this.#settings = settings
    this.#now = now
  }
  /**
   * The person's plan. Asked anew when `fresh`, or when the last answer is older than a minute.
   * When the project does not answer, the last answer this server has is given, however old:
   * the rule itself says how long it holds. Nothing: there never was an answer here.
   */
  async known(signed: Signed, fresh = false): Promise<Known | null> {
    const last = this.#known.get(signed.id) ?? null
    const now = this.#now()
    if (last && !fresh && now - last.at < MINUTE) return last
    try {
      const row = await new Rows(this.#project, signed.access, signed.id).myPlan()
      if (!row) return last
      const plan =
        row.plan === 'premium' && row.source
          ? { kind: 'premium' as const, source: row.source, until: row.until }
          : FREE
      const known = { plan, joined: row.joined, at: now }
      if (this.#known.size >= 20000)
        for (const old of [...this.#known.keys()].slice(0, 5000)) this.#known.delete(old)
      this.#known.set(signed.id, known)
      return known
    } catch (error) {
      // Signed out, or deleted: that is for the caller to say. Away: the last answer stands.
      if (error instanceof StoreError && error.code !== 'accounts_unavailable') throw error
      return last
    }
  }
  /** A purchase was just written or taken back for this person: the next question asks anew. */
  forget(person: string) {
    const last = this.#known.get(person)
    // The answer is kept for when the project is away, and marked too old to be given unasked.
    if (last) this.#known.set(person, { ...last, at: Math.min(last.at, this.#now() - MINUTE) })
  }
  /**
   * Whether a plan runs for this person. `null`: it cannot be told, because the project has not
   * said within the three days its last answer holds. Nobody is sent to buy on a `null`.
   */
  async premium(signed: Signed | null): Promise<boolean | null> {
    if (!signed) return false
    const known = await this.known(signed)
    if (!known || this.#now() - known.at > HOLDS) return null
    return (await this.of(signed)).premium
  }
  async of(signed: Signed | null, fresh = false): Promise<Standing> {
    const { plans, limits } = this.#settings()
    const now = this.#now()
    const known = signed ? await this.known(signed, fresh) : null
    // Not signed in, the days are the device's own to count: the server takes today for the first.
    return standing({
      ...{ now, firstDay: known?.joined ?? now, accounts: true, signedIn: !!signed },
      ...{ plans, limits, known },
    })
  }
  /** For `POST /v1/demo`: the switch, the days, and this person's plan as asked just now. */
  async told(signed: Signed | null): Promise<PlansTold> {
    const { required, freeDays } = this.#settings().plans
    const asked = this.#now()
    const known = signed ? await this.known(signed, true).catch(() => null) : null
    // An answer kept from before is not passed off as one of now: the page keeps its own.
    return { required, freeDays, known: known && known.at >= asked ? known : null }
  }
}
