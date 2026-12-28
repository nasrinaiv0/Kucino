/**
 * Three questions before any dish is shown: how someone eats, what they are allergic to and
 * which food they love. They lie over the app like the welcome does, and under it on a first
 * visit. Nothing is kept until the last one, so leaving half-way changes nothing.
 */
import { animate } from 'motion/mini'
import type { Kitchen } from '../data.ts'
import { ChevronLeft } from '../icons.ts'
import { fade } from '../intro/reel.ts'
import { diagnostic } from '../intro/seen.ts'
import { everyDish } from '../menu/load.ts'
import { keepWish, readWish } from '../plan/wish.ts'
import { button, el, fill, icon, motion, t } from '../ui.ts'
import { answers, keepAnswers } from './choice.ts'
import { landsFor } from './countries.ts'
import { anything } from './kept.ts'
import { countries } from './loved.ts'
import { isPaper, papersLine } from './papers.ts'
import { allergies, type Draft, eating, type Question } from './steps.ts'

const ORDER = ['eat', 'allergies', 'countries'] as const
export type Asked = (typeof ORDER)[number]
const STEPS = ORDER.length
/** Long enough to see the tick arrive before the next question does. */
const SEEN = 220
/** The travel of a new question, in pixels, towards where it was asked from. */
const TRAVEL = 22
export type Ask = {
  kitchen: Kitchen
  origin: (country: string) => string
  /** What happens once every question is answered and kept. */
  done: () => void
  /** What happens after that on a first visit, once. */
  first?: () => void
}

/** Asks on a first visit. Where nothing can be kept it would ask at every start, so it does not. */
export function askFirst(ask: Ask) {
  if (answers() || diagnostic(location.search) || !keeps()) return
  open(ask, true)
}
function keeps() {
  try {
    const probe = 'kucino-probe'
    localStorage.setItem(probe, '1')
    localStorage.removeItem(probe)
    return true
  } catch {
    return false
  }
}
/** One of them by itself, with the answer given before, from "Me" or from the settings. */
export const askOne = (ask: Ask, what: Asked) => open(ask, false, ORDER.indexOf(what))

function open(ask: Ask, first: boolean, only?: number) {
  const { kitchen, origin, done } = ask
  const start = only ?? 0
  const end = only ?? STEPS - 1
  let step = start
  let gone = false
  let answered = answers() !== null
  let draft: Draft = { ...(answers() ?? anything()), allergies: readWish().allergies }
  const set = (change: Partial<Draft>) => {
    draft = { ...draft, ...change }
  }
  const root = el('dialog', 'ask-screen')
  const back = button(
    'circle ask-back',
    t('Back', 'Bumalik', 'Indietro'),
    () => earlier(),
    icon(ChevronLeft, 24),
  )
  const dashes = el('div', 'ask-steps', ...Array.from({ length: STEPS }, () => el('i', '')))
  dashes.setAttribute('role', 'img')
  dashes.hidden = start === end
  const page = el('div', 'ask-page')
  const go = button('primary', null, () => later())
  const pass = button('plain ask-pass', null, () => {
    question?.pass?.does()
    later()
  })
  let question: Question | null = null
  root.append(el('header', 'ask-top', back, dashes), page, el('footer', 'ask-foot', go, pass))

  async function make(at: number): Promise<Question> {
    const soon = await everyDish()
    const next = () => {
      answered = true
      setTimeout(later, motion() ? SEEN : 0)
    }
    if (at === 0) return eating(draft, soon, set, next, answered, first && papersLine(read), first)
    const last = first ? t('Start', 'Simulan', 'Inizia') : t('Done', 'Tapos', 'Fatto')
    if (at === 1) return allergies(draft, set, at === end ? last : t('Next', 'Susunod', 'Avanti'))
    return countries(draft, landsFor(draft.eat, kitchen.every, soon), origin, set, last)
  }
  async function show(at: number, side: number) {
    step = at
    const next = await make(at)
    // Someone quick may have gone on, or left, while the dishes were still on their way.
    if (step !== at || gone) return
    question = next
    const title = el('h1', '', next.title)
    title.tabIndex = -1
    page.replaceChildren(title, next.body)
    page.scrollTop = 0
    back.hidden = first && at === start
    go.hidden = next.go === null
    go.textContent = next.go
    pass.hidden = next.pass === null
    pass.textContent = next.pass?.label ?? ''
    const status = fill(t('Step {n} of {total}', 'Hakbang {n} sa {total}', 'Passaggio {n} di {total}'), {
      n: at + 1,
      total: STEPS,
    })
    dashes.setAttribute('aria-label', status)
    for (const [index, dash] of [...dashes.children].entries()) dash.classList.toggle('on', index <= at)
    root.setAttribute('aria-label', next.title)
    if (side) title.focus({ preventScroll: true })
    enter(page, side)
  }
  function later() {
    if (gone) return
    if (step < end) void show(step + 1, 1)
    else finish()
  }
  function earlier() {
    if (step > start) void show(step - 1, -1)
    else if (!first) leave()
  }
  function finish() {
    const { allergies: chosen, eat, countries: loved } = draft
    keepAnswers({ eat, countries: loved })
    keepWish({ ...readWish(), allergies: chosen })
    // The app is drawn again with the answers before it is shown.
    done()
    leave()
    if (first) ask.first?.()
  }
  /** Someone goes to read the terms or the policy first. The questions come back when they do. */
  function read(href: string) {
    leave()
    location.hash = href
    const back = () => {
      if (isPaper(location.hash)) return
      window.removeEventListener('hashchange', back)
      open(ask, first, only)
    }
    window.addEventListener('hashchange', back)
  }
  function leave() {
    if (gone) return
    gone = true
    root.inert = true
    void fade(root, 1, 0, 260).then(() => {
      root.close()
      root.remove()
    })
  }
  // Escape, and the back gesture where the browser passes it on, go one question back.
  root.addEventListener('cancel', (event) => {
    event.preventDefault()
    earlier()
  })
  // A browser may close a dialog over our objection. A first visit then sees everything.
  root.addEventListener('close', () => {
    gone = true
    root.remove()
  })
  document.body.append(root)
  root.showModal()
  root.tabIndex = -1
  root.focus({ preventScroll: true })
  if (!first) void fade(root, 0, 1, 220)
  void show(start, 0)
}
/** The new question comes in from the side it lies on, its answers one after another. */
function enter(page: HTMLElement, side: number) {
  if (!motion()) return
  const way = document.documentElement.dir === 'rtl' ? -side : side
  const parts = [...page.querySelectorAll<HTMLElement>('h1, .ask-photo:not([hidden]), .tile, .quiet')]
  for (const [index, part] of parts.slice(0, 13).entries())
    animate(
      part,
      {
        opacity: [0, 1],
        transform: [`translate(${way * TRAVEL}px, ${way ? 0 : 12}px)`, 'translate(0px, 0px)'],
      },
      { duration: 0.46, delay: index * 0.03, ease: [0.16, 1, 0.3, 1] },
    )
}
