import { ask } from '../api.ts'
import { bones, el, empty, heading } from '../dom.ts'
import * as reads from '../reads.ts'
import type { Page } from '../shell.ts'
import { TROUBLE } from '../words.ts'
import { dishesGroup } from './dishes.ts'
import { Keeper, type Keepers } from './keep.ts'
import { limitsGroup } from './limits.ts'
import { lookGroup } from './look.ts'
import { noticeGroup } from './notice.ts'
import { partsGroup } from './parts.ts'
import { plansGroup } from './plans.ts'

/** One group of the page. `close`: what still waits to be saved is sent. */
export type Group = { node: HTMLElement; close?: () => void }

/** Everything that can be set, on one page. */
export function settingsPage(): Page {
  const place = el('div', 'settings', bones('group', 4))
  const node = el('div', '', heading('Settings'), place)
  const leaving = new AbortController()
  const { signal } = leaving
  let groups: Group[] = []
  const flush = () => {
    for (const group of groups) group.close?.()
  }
  async function begin() {
    place.replaceChildren(bones('group', 4))
    const answer = await ask(reads.settings, 'settings', { signal })
    if (signal.aborted) return
    if (answer.kind === 'refused') {
      place.replaceChildren(
        empty('Nothing came', TROUBLE[answer.code], { name: 'Try again', go: () => void begin() }),
      )
      return
    }
    const { sections, fixed } = answer.value
    const keepers: Keepers = {
      parts: new Keeper('parts', sections.parts),
      limits: new Keeper('limits', sections.limits),
      dishes: new Keeper('dishes', sections.dishes),
      notice: new Keeper('notice', sections.notice),
      look: new Keeper('look', sections.look),
      plans: new Keeper('plans', sections.plans),
    }
    const first = [partsGroup(keepers.parts), limitsGroup(keepers.limits), lookGroup(keepers.look)]
    const second = [noticeGroup(keepers.notice), dishesGroup(keepers.dishes), plansGroup(keepers.plans)]
    groups = [...first, ...second]
    place.replaceChildren(
      el('div', 'column', ...first.map((group) => group.node)),
      el('div', 'column', ...second.map((group) => group.node)),
      el('p', 'fixed quiet', `Never set here: ${fixed.map(lowered).join(', ')}.`),
    )
  }
  window.addEventListener('pagehide', flush)
  void begin()
  return {
    node,
    close() {
      flush()
      leaving.abort()
      window.removeEventListener('pagehide', flush)
    },
  }
}
/** "Allergy notices" inside a sentence. A name such as "3D models" stays as it is. */
const lowered = (text: string) =>
  /^[A-Z][a-z]/.test(text) ? text.charAt(0).toLowerCase() + text.slice(1) : text
