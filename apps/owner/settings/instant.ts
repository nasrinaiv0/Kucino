import type { Section, Settings } from '../../../packages/contracts/settings.ts'
import { TROUBLE, type Trouble } from '../words.ts'
import type { Keeper } from './keep.ts'

type Told = { show: () => void; say: (text: string) => void; words?: Partial<Record<Trouble, string>> }

/**
 * A switch, a choice or a stepper saves by itself: shown at once, written behind it, and put
 * back with a plain line if it is refused. One write at a time, so that quick presses do not
 * trip over each other's revision; what was pressed meanwhile goes in the next one.
 */
export class Instant<S extends Section> {
  #keeper: Keeper<S>
  #told: Told
  #shown: Settings[S]
  #timer = 0
  #writing = false
  constructor(keeper: Keeper<S>, told: Told) {
    this.#keeper = keeper
    this.#told = told
    this.#shown = keeper.value
  }
  get value() {
    return this.#shown
  }
  /** `wait`: so many milliseconds without another press, for a stepper that is pressed many times. */
  change(value: Settings[S], wait = 0) {
    this.#shown = value
    this.#told.say('')
    this.#told.show()
    clearTimeout(this.#timer)
    if (wait) this.#timer = window.setTimeout(() => void this.#write(), wait)
    else void this.#write()
  }
  /** The page is being left: what still waits is sent now. */
  flush() {
    clearTimeout(this.#timer)
    void this.#write(true)
  }
  async #write(last = false) {
    if (this.#writing) return
    this.#writing = true
    while (this.#shown !== this.#keeper.value) {
      const sent = this.#shown
      const saved = await this.#keeper.save(sent, last)
      if (saved.kind === 'saved') {
        if (this.#shown === sent) this.#shown = this.#keeper.value
        continue
      }
      this.#shown = this.#keeper.value
      this.#told.say(
        saved.kind === 'elsewhere'
          ? 'This was changed somewhere else. This is how it is now.'
          : (this.#told.words?.[saved.code] ?? TROUBLE[saved.code]),
      )
      this.#told.show()
    }
    this.#writing = false
  }
}
