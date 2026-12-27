/**
 * The film of the welcome: a picture for every phrase, the line being said where the picture
 * melts away, and one row with pause, how far along it is, and skip.
 */
import { Pause, Play } from '../icons.ts'
import { button, el, icon, t } from '../ui.ts'
import { captions } from './captions.ts'
import type { Reel } from './reel.ts'
import { doorway, shots } from './shots.ts'
import type { Step } from './steps.ts'

/** Words that begin higher than this share of the screen are over the picture (styles/intro.css). */
const CROWDED = 0.62
type Does = { hold(): void; resume(): void; skip(): void }

/** Every picture of the welcome is from the owner's library, which was made with AI. */
export const credit = () =>
  el(
    'p',
    'intro-credit',
    t(
      'Voice and pictures made with AI',
      'Gawa ng AI ang boses at mga larawan',
      'Voce e immagini create con l’IA',
    ),
  )

export function film(lines: readonly (readonly string[])[], reel: Reel, does: Does) {
  const entrance = doorway(reel)
  const scenes = shots(reel)
  /** It is there from the door on, under everything that is written. */
  const stage = el('div', 'intro-shots', entrance.root)
  const words = captions(lines, reel)
  const marks = lines.map(() => el('i'))
  const row = el('span', 'intro-marks', ...marks)
  row.setAttribute('aria-hidden', 'true')
  let paused = false
  const hold = button('intro-hold', '', () => (paused ? does.resume() : does.hold()))
  const skip = button('intro-skip', null, does.skip, t('Skip', 'Laktawan', 'Salta'))
  const root = el(
    'div',
    'intro-film',
    el('div', 'intro-below', words.root, credit(), el('div', 'intro-foot', hold, row, skip)),
  )

  function control(now: boolean) {
    paused = now
    const label = paused ? t('Continue', 'Ituloy', 'Continua') : t('Pause', 'Ihinto', 'Pausa')
    hold.setAttribute('aria-label', label)
    hold.title = label
    hold.replaceChildren(icon(paused ? Play : Pause, 20))
  }
  /** Lays the scene of this phrase over the one before it. Without a scene, that one goes on. */
  function cut(line: number, phrase: number) {
    const next = scenes.shot(line, phrase)
    if (!next) return
    const before = [...stage.children]
    stage.append(next.root)
    // What is underneath is taken away once it can no longer be seen.
    void next.start().then((covered) => {
      if (covered) for (const old of before) old.remove()
    })
  }
  /**
   * With very large text the words can reach up over the picture. The picture then steps back,
   * because the words are what must be readable.
   */
  function yieldTo(written: Element) {
    stage.classList.toggle('crowded', written.getBoundingClientRect().top < innerHeight * CROWDED)
  }
  control(false)
  return {
    root,
    stage,
    hold,
    yieldTo,
    /**
     * At the door only the picture behind it is fetched. The rest wait for "Come in", and are
     * then asked for one line ahead, so a slow connection is left to the app loading behind,
     * and to a person who skips.
     */
    enter() {
      entrance.enter()
      scenes.prepare(0)
    },
    /** Draws a moment of the film. The door and the way out are not its business. */
    draw(step: Step, before: Step) {
      const at = step.kind === 'held' ? step.from : step
      if (at.kind !== 'saying' && at.kind !== 'breath') return
      control(step.kind === 'held')
      words.announce(at.voice === 'silent')
      if (step.kind === 'held') return reel.hold()
      if (before.kind === 'held') return reel.roll()
      if (step.kind !== 'saying') return
      // A voice that gave way to captions is still at the same phrase.
      if (before.kind === 'saying' && before.line === step.line && before.phrase === step.phrase) return
      words.say(step.line, step.phrase)
      yieldTo(words.root)
      for (const [i, mark] of marks.entries())
        mark.dataset.at = i < step.line ? 'past' : i === step.line ? 'now' : 'later'
      cut(step.line, step.phrase)
      scenes.prepare(step.line + 1)
    },
  }
}
