/**
 * "Your data": in two short lines what Kucino keeps on this device and what its server keeps,
 * true to apps/api/store.ts, data.ts and kept.ts. The privacy policy says the rest. Then a
 * copy of all of it to take away, and the way to erase it.
 */
import type { Kitchen } from '../data.ts'
import { Download, Trash } from '../icons.ts'
import { head } from '../shell/chrome.ts'
import type { Page } from '../shell/page.ts'
import { action, announce, el, t } from '../ui.ts'
import { copyName } from './copy.ts'
import { eraseName, eraseSheet } from './erase.ts'
import { copyPage, copyPlain } from './readable.ts'
import { handOver } from './save.ts'
import { releaseText } from './version.ts'

export const DATA = '#/settings/data'
export const dataName = () => t('Your data', 'Ang datos mo', 'I tuoi dati')

/** Everything this browser keeps under Kucino's name, as it is kept. */
function keptHere() {
  const kept: Record<string, string> = {}
  try {
    for (let at = 0; at < localStorage.length; at++) {
      const key = localStorage.key(at)
      if (key?.startsWith('kucino-')) kept[key] = localStorage.getItem(key) ?? ''
    }
  } catch {
    /* Storage is closed to the page, so nothing is kept in it. */
  }
  return kept
}
async function copy(kitchen: Kitchen) {
  const made = new Date()
  // Said at once: the server is given a few seconds, and nothing else on the page would move.
  announce(t('Making your copy…', 'Ginagawa ang kopya mo…', 'Preparo la tua copia…'))
  const [server, offline] = await Promise.all([kitchen.held(), kitchen.keptOffline()])
  const parts = { kept: keptHere(), offline, server, made, release: releaseText() }
  // Dishes by the name they have in English, like the rest of the file.
  const named = (id: string) => kitchen.every.find((card) => card.id === id)?.title.en ?? id
  const how = await handOver(copyName(made), copyPage(parts, named), copyPlain(parts, named))
  if (how === 'left') return
  if (!server)
    announce(
      t(
        'Kucino’s server could not be reached. The copy holds what is on this device.',
        'Hindi naabot ang server ng Kucino. Ang nasa device lang ang laman ng kopya.',
        'Il server di Kucino non era raggiungibile. La copia contiene ciò che è su questo dispositivo.',
      ),
    )
  // Where a browser puts the file is its own business, so only what is known is said.
  else if (how === 'saved') announce(t('Download started', 'Nagsimula ang download', 'Download avviato'))
}
const lines = (name: string, ...texts: string[]) =>
  el('section', 'data-part', el('h2', '', name), ...texts.map((text) => el('p', '', text)))

export function dataPage(kitchen: Kitchen, back: HTMLElement): Page {
  const name = dataName()
  const policy = el('a', 'more', t('Privacy policy', 'Patakaran sa privacy', 'Informativa sulla privacy'))
  policy.href = '#/legal/privacy'
  const save = action(t('Download a copy', 'I-download ang kopya', 'Scarica una copia'), Download, () => {
    save.disabled = true
    void copy(kitchen).finally(() => {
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
          t(
            'Hearts, cooked dishes and what you are cooking, without your name. Your answers are sent to make a plan and not kept.',
            'Mga puso, nalutong putahe at ang niluluto mo, nang wala ang pangalan mo. Ipinapadala ang mga sagot mo para gumawa ng plano at hindi iniimbak.',
            'Cuori, piatti cucinati e ciò che stai cucinando, senza il tuo nome. Le tue risposte vengono inviate per fare un piano e non conservate.',
          ),
        ),
        policy,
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
