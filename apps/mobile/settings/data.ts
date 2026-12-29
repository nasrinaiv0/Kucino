/**
 * "Your data": in two short lines what Kucino keeps on this device and what its server keeps,
 * true to apps/api/store.ts, data.ts and kept.ts. The privacy policy says the rest. Then a
 * copy of all of it to take away, and the way to erase it.
 */
import { theDoor } from '../account/door.ts'
import type { Kitchen } from '../data.ts'
import { Download, Trash } from '../icons.ts'
import { readingName } from '../legal/page.ts'
import { head } from '../shell/chrome.ts'
import type { Page } from '../shell/page.ts'
import { action, announce, el, t } from '../ui.ts'
import { eraseSheet } from './erase.ts'
import { copyName as copyWords, dataName, eraseName } from './words.ts'

const lines = (name: string, ...texts: string[]) =>
  el('section', 'data-part', el('h2', '', name), ...texts.map((text) => el('p', '', text)))

export function dataPage(kitchen: Kitchen, back: HTMLElement): Page {
  const name = dataName()
  const policy = el('a', 'more', readingName('privacy'))
  policy.href = '#/legal/privacy'
  // How erasing works, step by step: the page the stores ask for.
  const erasing = el('a', 'more', readingName('delete'))
  erasing.href = '#/legal/delete'
  const save = action(copyWords(), Download, () => {
    save.disabled = true
    // The making of the copy is fetched when it is first asked for, and kept from then on.
    void import('./hand.ts')
      .then(({ copy }) => copy(kitchen))
      .catch(() =>
        announce(
          t(
            'No connection. Try again later.',
            'Walang koneksyon. Subukan muli mamaya.',
            'Nessuna connessione. Riprova più tardi.',
          ),
        ),
      )
      .finally(() => {
        save.disabled = false
      })
  })
  const root = el(
    'main',
    'page settings data-page',
    el(
      'div',
      'page-scroll',
      el('header', 'page-head', el('h1', '', name)),
      el(
        'div',
        'data-body',
        lines(
          t('On this device', 'Sa device na ito', 'Su questo dispositivo'),
          t(
            'Your answers, allergies, planner, hearts and cooked dishes.',
            'Ang mga sagot mo, allergy, planner, puso at nalutong putahe.',
            'Le tue risposte, le allergie, la settimana, i cuori e i piatti cucinati.',
          ),
        ),
        // The rest is in the privacy policy, one tap below: here it is two lines.
        lines(
          t('On Kucino’s server', 'Sa server ng Kucino', 'Sul server di Kucino'),
          theDoor().person
            ? t(
                'Your email, hearts, week, cooked dishes and what you are cooking. Your answers are sent to make a plan and not kept.',
                'Ang email mo, mga puso, linggo, nalutong putahe at ang niluluto mo. Ipinapadala ang mga sagot mo para gumawa ng plano at hindi iniimbak.',
                'La tua email, i cuori, la settimana, i piatti cucinati e ciò che stai cucinando. Le tue risposte vengono inviate per fare un piano e non conservate.',
              )
            : t(
                'Hearts, cooked dishes and what you are cooking, without your name. Your answers are sent to make a plan and not kept.',
                'Mga puso, nalutong putahe at ang niluluto mo, nang wala ang pangalan mo. Ipinapadala ang mga sagot mo para gumawa ng plano at hindi iniimbak.',
                'Cuori, piatti cucinati e ciò che stai cucinando, senza il tuo nome. Le tue risposte vengono inviate per fare un piano e non conservate.',
              ),
        ),
        el('div', 'data-links', policy, erasing),
        el(
          'div',
          'data-acts',
          save,
          action(eraseName(), Trash, () => eraseSheet(kitchen), 'danger'),
        ),
      ),
    ),
    head(name),
    back,
  )
  return { root, title: `${name} · Kucino` }
}
