/**
 * The welcome: a short film a mother narrates, shown once on a first visit and again when
 * asked for in the options. It lies over the app, which loads behind it as usual, and it can
 * be left at any moment. Nothing is said before the press on "Come in".
 */
import type { RecipeCard } from '../../../packages/contracts/scene.ts'
import { ChevronRight } from '../icons.ts'
import { applyTheme, button, el, icon, language, local, t } from '../ui.ts'
import { voiceFor } from '../voice/driver.ts'
import { director } from './director.ts'
import { door } from './door.ts'
import { film } from './film.ts'
import { fade, reel } from './reel.ts'
import { SCRIPT } from './script.ts'
import { diagnostic, remember, unseen } from './seen.ts'
import { sounds } from './sounds.ts'
import type { Step, Why } from './steps.ts'

/** The dishes, and a way to hear that they have arrived or changed. */
export type Shelf = { readonly cards: readonly RecipeCard[]; listen(changed: () => void): () => unknown }
/** The film's own dark, for the browser's bars while it plays. */
const NIGHT = '#3b261d'
let showing = false

function open(shelf: Shelf, again: boolean) {
  if (showing) return
  showing = true
  const lines = SCRIPT.map((line) => line.map((phrase) => local(phrase)))
  const root = el('dialog', 'intro-screen')
  root.setAttribute(
    'aria-label',
    t('Welcome to Kucino', 'Maligayang pagdating sa Kucino', 'Benvenuti in Kucino'),
  )
  root.setAttribute('aria-describedby', 'intro-hint')
  const moving = reel()
  const sound = sounds(language)
  const play = director(lines, {
    now: () => performance.now(),
    after(ms, run) {
      const timer = window.setTimeout(run, ms)
      return () => clearTimeout(timer)
    },
    show,
  })
  const answered = (then: () => void) => () => {
    // Coming in or skipping is an answer either way: the welcome is not offered twice.
    remember()
    then()
  }
  const screen = film(lines, moving, () => shelf.cards, {
    hold: () => play.hold('person'),
    resume: play.resume,
    skip: play.skip,
  })
  const entrance = door(
    answered(() => {
      screen.prepare()
      play.enter(sound.enter(() => voiceFor(language)))
    }),
    answered(play.skip),
  )
  // The dishes may arrive while the door is still shut.
  const unlisten = shelf.listen(screen.warm)
  const away = () => {
    if (document.hidden) play.hold('away')
  }
  const hidden = () => play.hold('away')

  function show(step: Step, before: Step) {
    if (step.kind === 'leaving') return leave(step.why)
    if (step.kind === 'gone') return close()
    if (before.kind === 'door') raise()
    screen.draw(step, before)
    sound.show(step, before)
  }
  /** The film comes up over the door, as the lights go down. */
  function raise() {
    root.append(screen.root)
    // The door is still seen through the film for a moment. It can no longer be used.
    entrance.root.inert = true
    document.querySelector('meta[name=theme-color]')?.setAttribute('content', NIGHT)
    void fade(screen.root, 0, 1, 700).then(() => entrance.root.remove())
    // The button that was pressed is about to go, and focus must not go with it.
    screen.hold.focus({ preventScroll: true })
  }
  /** The app shows through as the welcome fades. A skip is answered sooner than an ending. */
  function leave(why: Why) {
    applyTheme()
    const ms = why === 'skipped' ? 320 : 900
    sound.fade(ms)
    void fade(root, 1, 0, ms).then(play.left)
  }
  function close() {
    document.removeEventListener('visibilitychange', away)
    window.removeEventListener('pagehide', hidden)
    unlisten()
    sound.close()
    if (root.open) root.close()
    root.remove()
    showing = false
  }
  // Escape, and the back button where the browser passes it on, mean skip.
  root.addEventListener('cancel', (event) => {
    event.preventDefault()
    remember()
    play.skip()
  })
  // A browser may close a dialog over our objection. The voice must not outlive it.
  root.addEventListener('close', () => {
    play.skip()
    play.left()
  })
  document.addEventListener('visibilitychange', away)
  window.addEventListener('pagehide', hidden)
  root.append(entrance.root)
  document.body.append(root)
  root.showModal()
  // Focus starts on the welcome as a whole, not on a button: a screen reader then reads its
  // name and what it is, and a phone does not show a keyboard's glow on a button never tabbed to.
  root.tabIndex = -1
  root.focus({ preventScroll: true })
  // Asked for again, the door fades in over the app. On a first visit it is there at once,
  // whole, and only what is written on it fades in: the app's first page is drawn behind it
  // at that moment (shell/morph.ts), and a door still half clear would let that page show.
  if (again) void fade(entrance.root, 0, 1, 260)
  else for (const part of entrance.parts) void fade(part, 0, 1, 320)
  screen.warm()
  // Browsers load their list of voices only once asked. Nothing is said by asking.
  window.speechSynthesis?.getVoices()
}
/**
 * The app matters more than its welcome. If the welcome cannot be shown, for instance in a
 * browser too old for a modal surface, it is taken away and the app starts as it always did.
 */
function attempt(shelf: Shelf, again: boolean) {
  try {
    open(shelf, again)
  } catch {
    document.querySelector('dialog.intro-screen')?.remove()
    showing = false
  }
}
/** Shows the welcome on a first visit. A run that measures the viewer is never covered. */
export function welcome(shelf: Shelf) {
  if (unseen() && !diagnostic(location.search)) attempt(shelf, false)
}
/** The row in the options that shows the welcome again. `shut` closes the options first. */
export function welcomeRow(shelf: Shelf, shut: (then: () => void) => void) {
  return button(
    'choice intro-again',
    null,
    () => shut(() => attempt(shelf, true)),
    t('Watch the intro', 'Panoorin ang pambungad', 'Guarda l’introduzione'),
    icon(ChevronRight, 18),
  )
}
