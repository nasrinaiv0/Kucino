/**
 * The words of the welcome on screen, always, whether or not a voice reads them. A line is
 * laid out whole from its first moment, so nothing shifts when its second phrase arrives;
 * each phrase then comes in word by word as it is said.
 */
import { el, language } from '../ui.ts'
import type { Reel } from './reel.ts'

/** The next word starts this long after the one before it. */
const STAGGER = 55
/** The old line needs this long to go before the new words begin. */
const CLEAR = 220
/** How long after the film appears a screen reader is given its first line. */
const HEARING = 200

export function captions(lines: readonly (readonly string[])[], reel: Reel) {
  // Screen readers get the line as one sentence here. The words that move are for the eye.
  const heard = el('p', 'sr')
  const root = el('div', 'intro-words', heard)
  // The narration is content in a recipe language, which may not be the app's own.
  root.lang = language
  root.dir = 'auto'
  let shown = -1
  let phrases: HTMLElement[][] = []

  function write(line: number) {
    const old = root.querySelector<HTMLElement>('.intro-line')
    if (old) {
      // It fades where it stood, out of the way of the line that takes its place.
      // The words keep its height until it has gone, or a shorter line would cut its top off.
      root.style.minHeight = `${root.offsetHeight}px`
      old.classList.add('gone')
      const clear = () => {
        old.remove()
        root.style.minHeight = ''
      }
      const fade = reel.play(old, { opacity: [1, 0] }, CLEAR, { ease: 'ease-in', through: true })
      if (fade) void fade.finished.then(clear, clear)
      else clear()
    }
    const texts = lines[line] ?? []
    // A phrase that has not been said yet keeps its room in the line and stays unseen.
    phrases = texts.map((text) => text.split(' ').map((word) => el('span', 'intro-word later', word)))
    const seen = el('p', 'intro-line')
    seen.setAttribute('aria-hidden', 'true')
    // Words are separated by real spaces, so the line wraps as any sentence would.
    for (const word of phrases.flat()) seen.append(word, ' ')
    root.append(seen)
    // A screen reader only reads a change it was already listening for, and the first line
    // arrives with the film itself. So it is given a moment later.
    const tell = () => {
      heard.textContent = texts.join(' ')
    }
    if (old) tell()
    else setTimeout(tell, HEARING)
    shown = line
    return old ? CLEAR : 0
  }
  return {
    root,
    /** Brings in one phrase of a line. A new line replaces the one before it. */
    say(line: number, phrase: number) {
      const wait = line === shown ? 0 : write(line)
      const words = phrases[phrase] ?? []
      for (const [i, word] of words.entries()) {
        word.classList.remove('later')
        reel.play(word, { opacity: [0, 1], transform: ['translateY(0.5em)', 'none'] }, 900, {
          wait: wait + (reel.moves ? i * STAGGER : 0),
          through: true,
        })
      }
      // Where very large text makes the words scroll, the phrase being said is kept in view.
      words.at(-1)?.scrollIntoView({ block: 'nearest' })
    },
    /** With a voice reading, a screen reader stays quiet. Without one it reads each line. */
    announce(on: boolean) {
      heard.setAttribute('aria-live', on ? 'polite' : 'off')
    },
  }
}
