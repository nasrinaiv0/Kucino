/**
 * "Your data": in a few short lines what Kucino keeps on this device and what its server keeps
 * under a random number, true to apps/api/store.ts, data.ts and kept.ts. Then a copy of all of
 * it to take away, and the way to erase it.
 */
import type { Kitchen } from '../data.ts'
import { Download, Trash } from '../icons.ts'
import { head } from '../shell/chrome.ts'
import type { Page } from '../shell/page.ts'
import { action, announce, el, t } from '../ui.ts'
import { copyName, copyText } from './copy.ts'
import { eraseName, eraseSheet } from './erase.ts'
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
  const text = copyText({ kept: keptHere(), offline, server, made, release: releaseText() })
  const how = await handOver(copyName(made), text)
  if (how === 'left') return
  if (!server)
    announce(
      t(
        'Kucino’s server could not be reached. The copy holds what is on this device.',
        'Hindi naabot ang server ng Kucino. Ang nasa device lang ang laman ng kopya.',
        'Il server di Kucino non era raggiungibile. La copia contiene ciò che è su questo dispositivo.',
      ),
    )
  else if (how === 'saved') announce(t('Download started', 'Nagsimula ang download', 'Download avviato'))
}
const lines = (name: string, ...texts: string[]) =>
  el('section', 'data-part', el('h2', '', name), ...texts.map((text) => el('p', '', text)))

export function dataPage(kitchen: Kitchen, back: HTMLElement): Page {
  const name = dataName()
  const offline = kitchen.recovery?.persistent
    ? t(
        'A copy for use without a connection, which opens for up to 24 hours.',
        'Isang kopya para magamit nang walang koneksyon, na bumubukas hanggang 24 na oras.',
        'Una copia per l’uso senza connessione, che si apre per 24 ore al massimo.',
      )
    : t(
        'This device cannot keep things for offline use.',
        'Hindi makapag-imbak ang device para sa offline.',
        'Questo dispositivo non conserva nulla per l’uso offline.',
      )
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
          offline,
        ),
        lines(
          t('On Kucino’s server', 'Sa server ng Kucino', 'Sul server di Kucino'),
          t(
            'Hearts, cooked dishes and cooking in progress, under a random number. No name, no account.',
            'Mga puso, nalutong putahe at kasalukuyang niluluto, sa ilalim ng random na numero. Walang pangalan, walang account.',
            'Cuori, piatti cucinati e ricette in corso, sotto un numero casuale. Nessun nome, nessun account.',
          ),
          // What a plan takes along (plan/wish.ts, asRequest): the country is the one of three
          // time zones the app knows, and otherwise the country of the browser's language.
          t(
            'Each plan sends what you asked for, your answers and allergies, the hour and a country taken from your time zone or language. None of it is kept.',
            'Dala ng bawat plano ang hiniling mo, mga sagot at allergy mo, ang oras at isang bansang kinuha sa time zone o wika mo. Walang iniimbak dito.',
            'Ogni piano invia ciò che hai chiesto, le tue risposte e le allergie, l’ora e un paese ricavato dal fuso orario o dalla lingua. Niente di questo viene conservato.',
          ),
          t(
            'Kucino never asks where you are.',
            'Hindi tinatanong ng Kucino kung nasaan ka.',
            'Kucino non chiede mai dove sei.',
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
