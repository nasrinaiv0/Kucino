import type { Kitchen } from '../data.ts'
import { applyTheme, forget, modalOpen, offered, preference, speak, stored, tongue } from '../ui.ts'
import { ACCENTS, applyAccent, chosenAccent } from './accent.ts'
import {
  type Choice,
  joinSaves,
  noSaves,
  readChoice,
  readSaves,
  type Saves,
  writeChoice,
  writeSaves,
} from './copy.ts'
import { applyPalette, chosenPalette, PALETTES } from './palette.ts'
import { bridge as find, type Handler } from './phone.ts'

/**
 * A second copy of a few small choices in the person's own iCloud, through the iPhone app
 * (apps/native/ios/Cloud.swift). It adds to the encrypted offline store and never replaces it.
 * The server still decides what is saved: the copy only asks it again. Without the app, or
 * without iCloud, nothing in this file runs.
 *
 * Apple keeps this store unencrypted on the device and forbids health data in it. So nothing
 * of the planner enters it (budget, household, foods to avoid), nor the meat a person chose,
 * prices, the pantry, cooking or anything about a session.
 */
type Setting = {
  /** What this device has now. Nothing when it was never chosen, null when it must not be copied. */
  now(): string | null | undefined
  /** Takes a choice from another device, or says that it cannot. */
  take(value: string, starting: boolean): boolean
}
type Name = 'language' | 'theme' | 'palette' | 'accent'
type Kept = Choice & { seen: string | null }
/** What this device last knew. Changes no later than `fence` belong to another Apple account. */
type Journal = { fence: number; saves: Saves; choices: Partial<Record<Name, Kept>> }

const JOURNAL = 'kucino-cloud'
const QUIET = 1000
/**
 * When the person erased their data, kept until iCloud has been emptied. Should the app close
 * before that, the next start empties the copy before it reads it.
 */
const EMPTY = 'kucino-cloud-empty'
/** Set by an erasing. Nothing is read from the copy or written to it afterwards. */
let stopped = false
const chosen = (key: string, now: () => string) => (stored(key) === null ? undefined : now())
const THEMES = ['system', 'light', 'dark'] as const
let render = () => {}

const SETTINGS: Record<Name, Setting> = {
  language: {
    now: () => chosen('kucino-ui-lang', () => tongue),
    take(value, starting) {
      // A language this build has no words for is left alone, and so is the one in use.
      const other = offered.find(({ tag }) => tag === value)
      if (!other || other.tag === tongue) return true
      if (!starting || modalOpen()) {
        // The words on screen stay in one language until the app is opened again.
        preference('kucino-ui-lang', other.tag)
        return true
      }
      void speak(other.tag).then(render)
      return true
    },
  },
  theme: {
    now: () => chosen('kucino-ui-theme', () => document.documentElement.dataset.theme ?? 'system'),
    take(value) {
      const theme = THEMES.find((one) => one === value)
      if (theme) applyTheme(theme)
      return true
    },
  },
  palette: {
    now: () => chosen('kucino-ui-palette', chosenPalette),
    take(value) {
      const palette = PALETTES.find((one) => one === value)
      if (palette) applyPalette(palette)
      return true
    },
  },
  accent: {
    now: () => chosen('kucino-ui-accent', chosenAccent),
    take(value) {
      const accent = ACCENTS.find((one) => one === value)
      if (accent) applyAccent(accent)
      return true
    },
  },
}
const NAMES: readonly Name[] = ['language', 'theme', 'palette', 'accent']

function readJournal(): Journal {
  const journal: Journal = { fence: 0, saves: noSaves(), choices: {} }
  try {
    const kept: unknown = JSON.parse(stored(JOURNAL) ?? 'null')
    if (typeof kept !== 'object' || kept === null) return journal
    const now = Date.now()
    const part = (name: string): unknown => Reflect.get(kept, name)
    const fence = part('fence')
    if (typeof fence === 'number') journal.fence = fence
    journal.saves = readSaves(part('saves'), now)
    for (const name of NAMES) {
      const choice = readChoice(part(name), now)
      const seen = part(`${name}-seen`)
      if (choice) journal.choices[name] = { ...choice, seen: typeof seen === 'string' ? seen : null }
    }
  } catch {
    /* What cannot be read starts again. */
  }
  return journal
}
function writeJournal({ fence, saves, choices }: Journal) {
  const text: Record<string, unknown> = { fence, saves: writeSaves(saves) }
  for (const name of NAMES) {
    const choice = choices[name]
    if (!choice) continue
    text[name] = writeChoice(choice)
    text[`${name}-seen`] = choice.seen
  }
  preference(JOURNAL, JSON.stringify(text))
}

async function read(bridge: Handler): Promise<Record<string, unknown> | null> {
  const kept = await bridge.postMessage({ do: 'read' })
  return typeof kept === 'object' && kept !== null ? Object.fromEntries(Object.entries(kept)) : null
}
const write = (bridge: Handler, key: Name | 'saved', value: string) =>
  bridge.postMessage({ do: 'write', key, value })

/** Follows the iCloud copy for as long as the app is open. */
export function followCloud(kitchen: Kitchen, rerender: () => void) {
  const bridge = find('cloud')
  if (!bridge) return
  render = rerender
  const journal = readJournal()
  /** What was saved when this last looked, by recipe. Nothing before the first look. */
  let seen: Map<string, string> | null = null
  let ready = false
  let starting = true
  let timer = 0
  let queue: Promise<void> = Promise.resolve()

  const saved = () => new Map(kitchen.saved.map(({ recipeId, version }) => [recipeId, version]))
  /** A list that arrives late can bring back an old state, so a change is asked for once more. */
  async function certain() {
    const now = saved()
    if (seen && (now.size !== seen.size || [...now].some(([id, version]) => seen?.get(id) !== version)))
      await kitchen.refresh()
    return !kitchen.denied && !kitchen.disconnected
  }
  /** Writes down what the person changed here since the last look. */
  function noteSaves() {
    const now = saved()
    const { items } = journal.saves
    for (const [id, version] of now) {
      if (!seen) items[id] ??= { version, at: 1, on: true }
      else if (seen.get(id) !== version) items[id] = { version, at: Date.now(), on: true }
    }
    for (const [id, version] of seen ?? []) {
      // A recipe that was withdrawn is gone, which is not the same as no longer wanted.
      if (!now.has(id) && kitchen.every.some((card) => card.id === id))
        items[id] = { version, at: Date.now(), on: false }
    }
    seen = now
  }
  async function matchSaves() {
    for (const [id, { version, on }] of Object.entries(journal.saves.items)) {
      if (kitchen.disconnected || kitchen.denied || stopped) return
      const has = saved().get(id)
      if (on === (has !== undefined)) continue
      const card = kitchen.every.find((one) => one.id === id && one.version === (has ?? version))
      if (!card) continue
      await kitchen.save(card)
      if (on) seen?.set(id, version)
      else seen?.delete(id)
    }
  }
  async function syncSaves(bridge: Handler, raw: unknown) {
    if (!ready || !(await certain()) || stopped) return
    noteSaves()
    const theirs = readSaves(raw, Date.now())
    const after = (all: Saves): Saves => ({
      since: all.since,
      items: Object.fromEntries(Object.entries(all.items).filter(([, { at }]) => at > journal.fence)),
    })
    const both = joinSaves(after(journal.saves), theirs)
    journal.saves = after(both)
    const text = writeSaves(both)
    if (text !== raw && (raw !== undefined || Object.keys(both.items).length))
      await write(bridge, 'saved', text)
    // A failed request is tried again after the next change or the next start.
    await matchSaves().catch(() => {})
  }
  async function syncChoice(bridge: Handler, name: Name, raw: unknown) {
    const setting = SETTINGS[name]
    const here = setting.now()
    let ours = journal.choices[name]
    if (here !== undefined && (!ours || ours.seen !== here)) {
      ours = { at: ours ? Date.now() : 1, value: here, seen: here }
      journal.choices[name] = ours
    }
    const theirs = readChoice(raw, Date.now())
    if (theirs && theirs.at > journal.fence && theirs.at > (ours?.at ?? 0)) {
      if (theirs.value !== null && !setting.take(theirs.value, starting)) return
      journal.choices[name] = { ...theirs, seen: setting.now() ?? null }
    } else if (ours && ours.at > journal.fence && ours.at > (theirs?.at ?? 0)) {
      await write(bridge, name, writeChoice(ours))
    }
  }
  async function sync(bridge: Handler) {
    if (stopped) return
    // An erasing that iCloud has not had yet comes before anything is read from it.
    const erased = Number(stored(EMPTY))
    if (erased) {
      journal.saves = noSaves(erased)
      writeJournal(journal)
      await empty(bridge, erased)
    }
    const kept = await read(bridge)
    if (!kept || stopped) return
    for (const name of NAMES) await syncChoice(bridge, name, kept[name])
    starting = false
    await syncSaves(bridge, kept.saved)
    if (!stopped) writeJournal(journal)
  }
  const next = () => {
    queue = queue.then(() => sync(bridge)).catch(() => {})
  }
  const soon = () => {
    clearTimeout(timer)
    timer = window.setTimeout(next, QUIET)
  }
  kitchen.listen(soon)
  // Every setting is changed by a tap, and this looks only after the last one.
  document.addEventListener('click', soon)
  document.addEventListener('cloud-changed', soon)
  document.addEventListener('visibilitychange', () => document.visibilityState === 'hidden' && next())
  // No room is left in this person's iCloud, so the copy stays as it is until the next start.
  document.addEventListener('cloud-full', () => {
    stopped = true
  })
  // Another person's iCloud must get nothing of this one's, and give nothing older either.
  document.addEventListener('cloud-account', () => {
    journal.fence = Date.now()
    journal.saves = noSaves()
    journal.choices = {}
    seen = ready ? saved() : null
    writeJournal(journal)
  })
  next()
  // The list of saved recipes is known for certain only after this.
  void kitchen.refresh().then(() => {
    ready = true
    next()
  })
}
/** Empties the saved dishes in iCloud, and drops the note that this is still to do. */
async function empty(bridge: Handler, at: number) {
  await write(bridge, 'saved', writeSaves(noSaves(at)))
  if (Number(stored(EMPTY)) === at) forget(EMPTY)
}
/**
 * Empties the copy when the person erases their data, or it would bring everything back. It
 * waits for nothing: not for the server and not for a look at the copy that is under way. The
 * note is written first, so an app that is closed before iCloud answers finishes at its next start.
 */
export function forgetCloud() {
  const bridge = find('cloud')
  if (!bridge) return Promise.resolve()
  stopped = true
  const at = Date.now()
  preference(EMPTY, String(at))
  const journal = readJournal()
  journal.saves = noSaves(at)
  writeJournal(journal)
  return empty(bridge, at).catch(() => {})
}
