/**
 * The film of the welcome: pictures above, the line being said under them, and one row with
 * pause, how far along it is, and skip. It is dark in either theme, like the photo viewer.
 */
import type { RecipeCard } from '../../../packages/contracts/scene.ts'
import { AI_IMAGE, type Photo, photosFor } from '../gallery/photos.ts'
import { Pause, Play } from '../icons.ts'
import { chosenMeat } from '../meats/choice.ts'
import { gather } from '../meats/family.ts'
import { button, el, icon, picture, t } from '../ui.ts'
import { captions } from './captions.ts'
import { type Cast, cast } from './cast.ts'
import type { Reel } from './reel.ts'
import { type Shot, shots } from './shots.ts'
import type { Step } from './steps.ts'

/** One picture melts into the next over this long. */
const DISSOLVE = 1300
/** Words that begin higher than this share of the screen are over the picture. */
const CROWDED = 0.5
type Does = { hold(): void; resume(): void; skip(): void }

/** Photographs are other people's work, so each is credited while it is on screen. */
function creditFor(photo: Photo | null) {
  if (!photo) return ''
  if (photo.license === AI_IMAGE)
    return t(
      'AI image made for Kucino',
      'Larawang gawa ng AI para sa Kucino',
      'Immagine creata con l’IA per Kucino',
    )
  const by = `${t('Photo by', 'Larawan ni', 'Foto di')} ${photo.author}`
  return photo.source ? `${by}, ${photo.license}` : by
}

export function film(
  lines: readonly (readonly string[])[],
  reel: Reel,
  cards: () => readonly RecipeCard[],
  does: Does,
) {
  const stage = el('div', 'intro-shots')
  const credit = el('p', 'intro-credit')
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
    stage,
    el('div', 'intro-below', words.root, credit, el('div', 'intro-foot', hold, row, skip)),
  )
  let chosen: Cast | null = null
  let made: Shot[] | null = null
  let on: Shot | null = null

  /** One dish in each family, in the meat this person cooks with. Chosen once. */
  function choose() {
    if (chosen) return chosen
    const shelf = gather([...cards()], chosenMeat())
    if (shelf.length) chosen = cast(shelf, photosFor)
    return chosen
  }
  function control(now: boolean) {
    paused = now
    const label = paused ? t('Continue', 'Ituloy', 'Continua') : t('Pause', 'Ihinto', 'Pausa')
    hold.setAttribute('aria-label', label)
    hold.title = label
    hold.replaceChildren(icon(paused ? Play : Pause, 20))
  }
  /** Melts the picture of this line in over the one before it. */
  function cut(line: number) {
    prepare()
    const next = made?.[line]
    if (!next || next === on) return
    const before = on
    on = next
    stage.append(next.root)
    const fade = reel.play(next.root, { opacity: [0, 1] }, DISSOLVE, { ease: 'ease-in-out' })
    next.start()
    credit.textContent = creditFor(next.credit)
    // The picture underneath is taken away once it can no longer be seen.
    const clear = () => before?.root.remove()
    void fade?.finished.then(clear, clear)
  }
  /**
   * At the door only the first photograph is fetched. The rest wait for "Come in", so a
   * slow connection is left to the app loading behind, and to a person who skips.
   */
  function warm() {
    const first = choose()?.welcome
    if (first) picture(first.src)
  }
  /** Makes the pictures, which sets them loading, well before the lines that show them. */
  function prepare() {
    const pictures = choose()
    if (!made && pictures) made = shots(pictures, reel)
  }
  control(false)
  return {
    root,
    hold,
    warm,
    prepare,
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
      // With very large text a line can reach up over the picture. The picture then steps
      // back (styles/intro.css), because the words are what must be readable.
      root.classList.toggle('crowded', words.root.getBoundingClientRect().top < innerHeight * CROWDED)
      for (const [i, mark] of marks.entries())
        mark.dataset.at = i < step.line ? 'past' : i === step.line ? 'now' : 'later'
      // The picture changes on the last phrase of a line, which is the one that names it.
      if (step.phrase === (lines[step.line]?.length ?? 1) - 1) cut(step.line)
    },
  }
}
