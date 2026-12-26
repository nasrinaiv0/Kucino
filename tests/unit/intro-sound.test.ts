import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test, { type TestContext } from 'node:test'
import { cues, type Sound } from '../../apps/mobile/intro/cues.ts'
import { director } from '../../apps/mobile/intro/director.ts'
import { SCRIPT } from '../../apps/mobile/intro/script.ts'
import { DOOR, type Saying, type Step } from '../../apps/mobile/intro/steps.ts'
import type { Voice, VoiceEvent } from '../../apps/mobile/voice/driver.ts'
import { type Recording, recorded, type Take } from '../../apps/mobile/voice/recorded.ts'
import { soundLibrary } from '../../tools/voice.ts'

const TAKES: Readonly<Record<string, Take>> = { 'Come in.': [0, 1.7], 'It is warm.': [1.7, 1.4] }

/** A loudspeaker the test runs by hand. */
function speaker() {
  const heard: string[] = []
  let end: (() => void) | null = null
  let taken = () => {}
  const recording: Recording = {
    takes: TAKES,
    player: {
      play([from], done) {
        heard.push(`play ${from}`)
        end = done
        return () => {
          if (end !== done) return
          end = null
          heard.push('cut')
        }
      },
      hold: () => void heard.push('hold'),
      go: () => void heard.push('go'),
      watch(lost) {
        taken = lost
      },
    },
  }
  return {
    recording,
    heard,
    finish() {
      const done = end
      end = null
      done?.()
    },
    lose: () => taken(),
  }
}
function device(holds = false) {
  const orders: string[] = []
  const watchers = new Set<(event: VoiceEvent) => void>()
  const voice: Voice = {
    hears: true,
    holds,
    speak: (text) => orders.push(`speak ${text}`),
    pause: () => orders.push('pause'),
    resume: () => orders.push('resume'),
    stop: () => orders.push('stop'),
    listen: () => orders.push('listen'),
    deafen: () => orders.push('deafen'),
    watch(next) {
      watchers.add(next)
      return () => watchers.delete(next)
    },
  }
  return {
    voice,
    orders,
    watchers,
    says: (event: VoiceEvent) => {
      for (const watcher of [...watchers]) watcher(event)
    },
  }
}
/** Lets promises that are already kept be read. */
const settled = () => new Promise<void>((done) => setImmediate(done))
function listen(voice: Voice) {
  const events: VoiceEvent[] = []
  return { events, leave: voice.watch((event) => events.push(event)) }
}

test('a recording is played phrase by phrase, and tells when each has been said', async () => {
  const { recording, heard, finish } = speaker()
  const voice = recorded(Promise.resolve(recording), () => assert.fail('the device was asked'))
  const { events } = listen(voice)
  voice.speak('Come in.', 1)
  await settled()
  assert.deepEqual(heard, ['play 0'])
  finish()
  assert.deepEqual(events, [{ event: 'spoken' }])
  voice.speak('It is warm.', 1)
  assert.deepEqual(heard, ['play 0', 'play 1.7'])
  voice.stop()
  assert.equal(heard.at(-1), 'cut')
  finish()
  assert.equal(events.length, 1)
  // It never listens: the kitchen's questions belong to the cooking page.
  assert.equal(voice.hears, false)
})
test('a pause holds the place, and going on neither starts again nor skips', async () => {
  const { recording, heard, finish } = speaker()
  const voice = recorded(Promise.resolve(recording), () => null)
  const { events } = listen(voice)
  voice.speak('Come in.', 1)
  await settled()
  voice.pause()
  assert.equal(voice.holds, true)
  voice.resume()
  assert.deepEqual(heard, ['play 0', 'hold', 'go'])
  finish()
  assert.deepEqual(events, [{ event: 'spoken' }])
})
test('paused before it has loaded, a recording waits to be asked on', async () => {
  const { recording, heard } = speaker()
  const voice = recorded(Promise.resolve(recording), () => null)
  voice.speak('Come in.', 1)
  voice.pause()
  await settled()
  assert.deepEqual(heard.includes('play 0'), false)
  voice.resume()
  assert.equal(heard.at(-1), 'play 0')
})
test('stopped before it has loaded, nothing is said', async () => {
  const { recording, heard } = speaker()
  const voice = recorded(Promise.resolve(recording), () => null)
  voice.speak('Come in.', 1)
  voice.stop()
  await settled()
  assert.deepEqual(heard, [])
})
test('a phone call that takes the sound is told as an interruption', async () => {
  const { recording, lose } = speaker()
  const voice = recorded(Promise.resolve(recording), () => null)
  const { events } = listen(voice)
  voice.speak('Come in.', 1)
  await settled()
  lose()
  assert.deepEqual(events, [{ event: 'interrupted' }])
})
test('when a recording cannot be loaded the device reads, with its own way of pausing', async () => {
  const { voice: own, orders, watchers, says } = device()
  const voice = recorded(Promise.resolve(null), () => own)
  const { events, leave } = listen(voice)
  voice.speak('Come in.', 1)
  await settled()
  assert.deepEqual(orders, ['speak Come in.'])
  assert.equal(voice.holds, false)
  says({ event: 'spoken' })
  assert.deepEqual(events, [{ event: 'spoken' }])
  voice.speak('It is warm.', 1)
  voice.pause()
  assert.deepEqual(orders.slice(1), ['speak It is warm.', 'pause'])
  voice.stop()
  leave()
  assert.equal(watchers.size, 0)
})
test('words that were never recorded are read by the device, and so is all that follows', async () => {
  const { recording, heard } = speaker()
  const { voice: own, orders } = device()
  const voice = recorded(Promise.resolve(recording), () => own)
  voice.speak('Something new.', 1)
  await settled()
  voice.speak('Come in.', 1)
  assert.deepEqual(orders, ['speak Something new.', 'speak Come in.'])
  assert.deepEqual(heard, [])
})
test('when the film is over before anything has loaded, the device is left alone', async () => {
  let asked = 0
  const voice = recorded(Promise.resolve(null), () => {
    asked += 1
    return null
  })
  const { leave } = listen(voice)
  voice.speak('Come in.', 1)
  voice.stop()
  leave()
  await settled()
  assert.equal(asked, 0)
})
test('a slow connection is not waited for, and a late recording does not talk over the device', async (t: TestContext) => {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  const { recording, heard } = speaker()
  const { voice: own, orders } = device()
  let arrive: (recording: Recording) => void = () => {}
  const voice = recorded(new Promise((resolve) => (arrive = resolve)), () => own, 1500)
  voice.speak('Come in.', 1)
  t.mock.timers.tick(1499)
  assert.deepEqual(orders, [])
  t.mock.timers.tick(1)
  assert.deepEqual(orders, ['speak Come in.'])
  arrive(recording)
  await settled()
  assert.deepEqual(heard, [])
})
test('with no recording and no voice in the device, the film goes on in captions', async () => {
  const seen: Step[] = []
  const play = director([['Come in.', 'It is warm.']], {
    now: () => 0,
    after: () => () => {},
    show: (step) => seen.push(step),
  })
  play.enter(recorded(Promise.resolve(null), () => null))
  await settled()
  assert.deepEqual(seen.at(-1), { kind: 'saying', line: 0, phrase: 0, voice: 'silent' })
})

const said = (line: number, phrase: number, voice: 'spoken' | 'silent' = 'spoken'): Saying => ({
  kind: 'saying',
  line,
  phrase,
  voice,
})
/** Every moment of the film in order, as a listener who never pauses meets them. */
function* film(): Generator<Step> {
  for (const [line, phrases] of SCRIPT.entries()) {
    for (const phrase of phrases.keys()) yield said(line, phrase)
    yield { kind: 'breath', line, voice: 'spoken' }
  }
}
test('the kitchen follows the film: each sound comes with its picture, in the order of the story', () => {
  const order: Sound[] = []
  let before: Step = DOOR
  for (const step of film()) {
    for (const cue of cues(step, before)) {
      order.push(cue.sound)
      assert.ok(cue.after >= 0 && cue.after <= 1500, cue.sound)
      assert.ok(cue.level > 0 && cue.level <= 1, cue.sound)
    }
    before = step
  }
  assert.deepEqual(order, [
    'door',
    'air',
    'shut',
    'rice',
    'garlic',
    'lid',
    'air',
    'plates',
    'water',
    'sizzle',
  ])
})
test('a pause, or a voice that is lost, does not play a sound twice', () => {
  const at = said(4, 0)
  assert.equal(cues(at, said(3, 1)).length, 1)
  assert.deepEqual(cues(at, { kind: 'held', from: at, by: 'person' }), [])
  assert.deepEqual(cues({ kind: 'held', from: at, by: 'person' }, at), [])
  assert.deepEqual(cues(said(4, 0, 'silent'), at), [])
  assert.deepEqual(cues({ kind: 'leaving', why: 'skipped' }, at), [])
})

test('every phrase of the script has been recorded, and every sound of the kitchen is there', async () => {
  const kept: Record<string, number> = {}
  const library = await soundLibrary('content/voice', async (file, data) => {
    kept[`/${file}`] = data.length
    return `/${file}`
  })
  for (const language of ['en', 'fil', 'it'] as const) {
    const voice = library.voices[language]
    assert.ok(voice)
    let end = 0
    for (const phrase of SCRIPT.flat()) {
      const take = voice.takes[phrase[language] ?? phrase.en]
      assert.ok(take, `${language}: ${phrase[language]}`)
      const [from, length] = take
      // In the order they are said, none reaching into the one after it.
      assert.ok(from >= end - 0.002, `${language}: ${phrase[language]}`)
      assert.ok(length > 0.6 && length < 6, `${language}: ${phrase[language]} ${length}`)
      end = from + length
    }
    // What one person downloads: their own voice, the kitchen and the music.
    const parts = [voice, library.kitchen, library.music].map(({ src }) => kept[src] ?? Number.NaN)
    const bytes = parts.reduce((sum, part) => sum + part, 0)
    assert.ok(bytes < 800_000, `${language}: ${bytes}`)
  }
  assert.ok(library.kitchen.takes.simmer)
  assert.deepEqual(Object.keys(library.music.takes), ['waltz', 'close'])
  for (const step of film())
    for (const cue of cues(step, DOOR)) assert.ok(library.kitchen.takes[cue.sound], cue.sound)
  const page = JSON.parse(await readFile('tools/voice/lines.json', 'utf8'))
  assert.deepEqual(Object.keys(page), ['en', 'fil', 'it'])
})
