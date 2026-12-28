/** The page of the account: signing in one step at a time, or the account itself. Fetched when opened. */
import { animate } from 'motion/mini'
import type { Kitchen } from '../data.ts'
import { head } from '../shell/chrome.ts'
import type { Page } from '../shell/page.ts'
import { el, motion, t } from '../ui.ts'
import { theDoor } from './door.ts'
import { mine } from './mine.ts'
import { accountName, signInName } from './names.ts'
import { type Step, shown } from './steps.ts'

const TRAVEL = 22
/** The step reached, so that a look into the mailbox or the privacy policy does not lose it. */
let reached: Step = { at: 'email', email: '' }

export function accountPage(kitchen: Kitchen, back: HTMLElement, later: () => void): Page {
  const { person } = theDoor()
  const title = el('h1', '', person ? accountName() : signInName())
  title.tabIndex = -1
  const hold = el('div', 'account-body')
  let dispose = () => {}

  function go(step: Step, side: number) {
    dispose()
    reached = step
    const next = shown(step, {
      kitchen,
      go,
      later() {
        reached = { at: 'email', email: '' }
        later()
      },
    })
    dispose = next.dispose
    title.textContent = next.title
    hold.replaceChildren(next.body)
    if (!side) return
    // A step taken on the phone goes on with the keyboard open. The new title is said with the field.
    next.field.focus({ preventScroll: true })
    if (!motion()) return
    const way = document.documentElement.dir === 'rtl' ? -side : side
    for (const part of [title, hold])
      animate(
        part,
        { opacity: [0, 1], transform: [`translateX(${way * TRAVEL}px)`, 'translateX(0px)'] },
        { type: 'spring', stiffness: 300, damping: 28 },
      )
  }
  if (person) hold.append(mine(kitchen, person))
  else go(reached, 0)

  const policy = el('a', 'more', t('Privacy policy', 'Patakaran sa privacy', 'Informativa sulla privacy'))
  policy.href = '#/legal/privacy'
  const cooking =
    !person &&
    kitchen.active.length > 0 &&
    el(
      'p',
      'quiet',
      t(
        'You are cooking. Finish first: a dish on the stove does not move to your account.',
        'Nagluluto ka. Tapusin muna: hindi lumilipat sa account mo ang niluluto.',
        'Stai cucinando. Finisci prima: un piatto sul fuoco non passa al tuo account.',
      ),
    )
  const root = el(
    'main',
    'page settings account-page',
    el(
      'div',
      'page-scroll',
      el('header', 'page-head', title),
      cooking,
      hold,
      el('div', 'data-links', policy),
    ),
    head(person ? accountName() : signInName()),
    back,
  )
  return { root, title: `${person ? accountName() : signInName()} · Kucino`, dispose: () => dispose() }
}
