import type { Kept } from '../../../packages/contracts/owner.ts'
import type { Section, Settings } from '../../../packages/contracts/settings.ts'
import { ask } from '../api.ts'
import * as reads from '../reads.ts'
import type { Trouble } from '../words.ts'

export type Saved = { kind: 'saved' } | { kind: 'elsewhere' } | { kind: 'refused'; code: Trouble }

/**
 * One section as the server last had it. A write goes with the revision it was read at; where
 * somebody else wrote in the meantime, `kept` is what is there now, and nothing was written.
 */
export class Keeper<S extends Section> {
  readonly section: S
  kept: Kept<S>
  constructor(section: S, kept: Kept<S>) {
    this.section = section
    this.kept = kept
  }
  get value(): Settings[S] {
    return this.kept.value
  }
  async save(value: Settings[S], last = false): Promise<Saved> {
    const body = { value, revision: this.kept.revision }
    const answer = await ask(reads.written, `settings/${this.section}`, { method: 'PUT', body, last })
    if (answer.kind === 'ok') {
      this.kept = { value, revision: answer.value.revision, updatedAt: new Date().toISOString() }
      return { kind: 'saved' }
    }
    if (answer.code !== 'revision_conflict') return answer
    const now = await ask(reads.settings, 'settings')
    if (now.kind === 'refused') return now
    const sections: { [K in Section]: Kept<K> } = now.value.sections
    this.kept = sections[this.section]
    return { kind: 'elsewhere' }
  }
}
export type Keepers = { [S in Section]: Keeper<S> }
