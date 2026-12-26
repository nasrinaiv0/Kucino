import assert from 'node:assert/strict'
import test from 'node:test'
import type { Photo } from '../../apps/mobile/gallery/photos.ts'
import { cast } from '../../apps/mobile/intro/cast.ts'
import { director } from '../../apps/mobile/intro/director.ts'
import { BREATH, LAST_BREATH, patience, readingTime, SCRIPT } from '../../apps/mobile/intro/script.ts'
import { diagnostic, remember, SEEN, unseen } from '../../apps/mobile/intro/seen.ts'
import { advance, DOOR, type Step } from '../../apps/mobile/intro/steps.ts'
import type { Voice, VoiceEvent } from '../../apps/mobile/voice/driver.ts'
import type { RecipeCard } from '../../packages/contracts/scene.ts'

const SHAPE = [2, 1, 2]
const saying = (line: number, phrase: number, voice: 'spoken' | 'silent' = 'spoken'): Step => ({
  kind: 'saying',
  line,
  phrase,
  voice,
})

test('the welcome goes phrase by phrase, breathes between lines, and ends by itself', () => {
  let step = advance(DOOR, { kind: 'enter', voice: 'spoken' }, SHAPE)
  assert.deepEqual(step, saying(0, 0))
  step = advance(step, { kind: 'done', line: 0, phrase: 0 }, SHAPE)
  assert.deepEqual(step, saying(0, 1))
  step = advance(step, { kind: 'done', line: 0, phrase: 1 }, SHAPE)
  assert.deepEqual(step, { kind: 'breath', line: 0, voice: 'spoken' })
  step = advance(step, { kind: 'rested', line: 0 }, SHAPE)
  assert.deepEqual(step, saying(1, 0))
  step = advance(step, { kind: 'done', line: 1, phrase: 0 }, SHAPE)
  step = advance(step, { kind: 'rested', line: 1 }, SHAPE)
  step = advance(step, { kind: 'done', line: 2, phrase: 0 }, SHAPE)
  step = advance(step, { kind: 'done', line: 2, phrase: 1 }, SHAPE)
  assert.deepEqual(step, { kind: 'breath', line: 2, voice: 'spoken' })
  step = advance(step, { kind: 'rested', line: 2 }, SHAPE)
  assert.deepEqual(step, { kind: 'leaving', why: 'finished' })
  assert.deepEqual(advance(step, { kind: 'left' }, SHAPE), { kind: 'gone', why: 'finished' })
})
test('a signal that belongs to another moment changes nothing', () => {
  const now = saying(1, 0)
  for (const late of [
    { kind: 'done', line: 0, phrase: 1 },
    { kind: 'rested', line: 1 },
    { kind: 'enter', voice: 'silent' },
    { kind: 'resume' },
    { kind: 'left' },
  ] as const)
    assert.equal(advance(now, late, SHAPE), now)
  // Nothing is playing at the door, so there is nothing to hold or to lose.
  assert.equal(advance(DOOR, { kind: 'hold', by: 'away' }, SHAPE), DOOR)
  assert.equal(advance(DOOR, { kind: 'lost' }, SHAPE), DOOR)
  const gone: Step = { kind: 'gone', why: 'skipped' }
  assert.equal(advance(gone, { kind: 'skip' }, SHAPE), gone)
  assert.equal(advance(gone, { kind: 'enter', voice: 'spoken' }, SHAPE), gone)
})
test('a pause keeps the place, a lost voice goes on in captions, and skip leaves from anywhere', () => {
  const held = advance(saying(2, 1), { kind: 'hold', by: 'person' }, SHAPE)
  assert.deepEqual(held, { kind: 'held', from: saying(2, 1), by: 'person' })
  assert.equal(advance(held, { kind: 'hold', by: 'away' }, SHAPE), held)
  assert.deepEqual(advance(held, { kind: 'resume' }, SHAPE), saying(2, 1))
  // The voice may fail while paused. The place is still kept.
  const quiet = advance(held, { kind: 'lost' }, SHAPE)
  assert.deepEqual(advance(quiet, { kind: 'resume' }, SHAPE), saying(2, 1, 'silent'))
  assert.deepEqual(advance(saying(0, 0), { kind: 'lost' }, SHAPE), saying(0, 0, 'silent'))
  assert.deepEqual(advance({ kind: 'breath', line: 0, voice: 'spoken' }, { kind: 'lost' }, SHAPE), {
    kind: 'breath',
    line: 0,
    voice: 'silent',
  })
  for (const from of [DOOR, saying(0, 1), held, { kind: 'breath', line: 1, voice: 'silent' }] as const)
    assert.deepEqual(advance(from, { kind: 'skip' }, SHAPE), { kind: 'leaving', why: 'skipped' })
  // With nothing to say there is nothing to show.
  assert.deepEqual(advance(DOOR, { kind: 'enter', voice: 'silent' }, []), {
    kind: 'leaving',
    why: 'finished',
  })
  assert.deepEqual(advance(DOOR, { kind: 'enter', voice: 'silent' }, [0, 1]), saying(1, 0, 'silent'))
})

test('every line is written in all three languages, phrase for phrase', () => {
  assert.ok(SCRIPT.length >= 4 && SCRIPT.length <= 5)
  for (const line of SCRIPT) {
    assert.ok(line.length > 0)
    for (const phrase of line)
      for (const text of [phrase.en, phrase.fil, phrase.it]) {
        assert.equal(typeof text, 'string')
        assert.ok(text && text.trim() === text && text.length > 3)
      }
  }
})
test('without a voice the captions take about half a minute in each language', () => {
  for (const language of ['en', 'fil', 'it'] as const) {
    let total = LAST_BREATH + BREATH * (SCRIPT.length - 1)
    for (const line of SCRIPT)
      for (const phrase of line) {
        const time = readingTime(phrase[language] ?? phrase.en)
        // Long enough to find and read, never so long that the screen seems stuck.
        assert.ok(time >= 1500 && time <= 8000, `${language}: ${time}`)
        // A voice is given more than twice that before it is taken for stuck.
        assert.ok(patience(phrase[language] ?? phrase.en) > time * 2)
        total += time
      }
    assert.ok(total > 24_000 && total < 40_000, `${language}: ${total}`)
  }
  assert.ok(readingTime('Come in.') < readingTime('Every dish begins as simple things:'))
})

function memory(start: Record<string, string> = {}) {
  const kept = new Map(Object.entries(start))
  return {
    getItem: (key: string) => kept.get(key) ?? null,
    setItem: (key: string, value: string) => void kept.set(key, value),
  }
}
test('the welcome is for a first visit, and a device that cannot remember is not asked twice', () => {
  const keep = memory()
  assert.equal(
    unseen(() => keep),
    true,
  )
  remember(() => keep)
  assert.equal(keep.getItem(SEEN), '1')
  assert.equal(
    unseen(() => keep),
    false,
  )
  const closed = () => {
    throw new Error('Storage is closed')
  }
  assert.equal(unseen(closed), false)
  assert.doesNotThrow(() => remember(closed))
  // A measuring run is not a visit.
  assert.equal(diagnostic('?probe=1&quality=lite'), true)
  assert.equal(diagnostic('?quality=lite'), false)
  assert.equal(diagnostic(''), false)
})

const ref = (name: string) => ({ sha256: name, bytes: 1, url: `/media/${name}` })
function card(id: string, ingredients: string[], still = true): RecipeCard {
  return {
    id,
    version: '1',
    title: { en: id, fil: id },
    preview: still ? ref(id) : null,
    country: 'PH',
    cuisine: 'Filipino',
    author: 'Test',
    servings: 4,
    thumbnails: ingredients.map((name) => (name === 'water' ? null : ref(`raw_${name}`))),
    ingredients: ingredients.map((name) => ({ ingredientId: name, name: { en: name, fil: name } })),
  }
}
const photo = (name: string): Photo => ({
  src: `/${name}.webp`,
  thumb: `/${name}-t.webp`,
  width: 1600,
  height: 1200,
  title: name,
  author: 'A cook',
  license: 'CC BY 2.0',
  licenseURL: 'https://creativecommons.org/licenses/by/2.0',
  source: 'https://example.org/photo',
  tone: '#3b261d',
})
test('pictures are chosen from the dishes on the shelf, and the dish taken apart is one with rice and garlic', () => {
  const cards = [
    card('sinigang', ['tamarind', 'onion', 'tomato', 'pork', 'water', 'onion']),
    card('adobo', ['chicken', 'vinegar', 'soy', 'garlic', 'bay', 'pepper', 'oil', 'rice']),
    card('halo', ['ice', 'milk', 'flan']),
    card('pancit', ['oil', 'garlic', 'onion', 'bihon']),
    card('gelato', ['sugar', 'water', 'lemon']),
  ]
  const photos = (id: string) => (id === 'gelato' ? [] : [photo(`${id}-a`), photo(`${id}-b`)])
  const chosen = cast(cards, photos)
  assert.equal(chosen.whole, '/media/adobo')
  assert.deepEqual(chosen.simple, ['/media/raw_rice', '/media/raw_garlic'])
  assert.equal(chosen.parts.length, 8)
  assert.equal(chosen.parts[0], '/media/raw_chicken')
  assert.deepEqual(chosen.table, ['/media/sinigang', '/media/halo', '/media/pancit'])
  // The first picture is another dish, and the last is the one that was taken apart, cooked.
  assert.equal(chosen.welcome?.src, '/sinigang-a.webp')
  assert.equal(chosen.cooked?.src, '/adobo-a.webp')
})
test('a short shelf still gives a welcome, and an empty one gives words alone', () => {
  const none = cast([], () => [])
  assert.deepEqual(none, { welcome: null, simple: [], whole: null, parts: [], table: [], cooked: null })
  // One dish: it is not shown twice in the same photograph, and a repeated ingredient is one picture.
  const one = cast([card('sinigang', ['onion', 'water', 'onion', 'pork'])], (id) => [
    photo(`${id}-a`),
    photo(`${id}-b`),
  ])
  assert.equal(one.whole, '/media/sinigang')
  assert.deepEqual(one.parts, ['/media/raw_onion', '/media/raw_pork'])
  assert.deepEqual(one.simple, ['/media/raw_onion', '/media/raw_pork'])
  assert.deepEqual(one.table, [])
  assert.equal(one.welcome?.src, '/sinigang-b.webp')
  assert.equal(one.cooked?.src, '/sinigang-a.webp')
  const bare = cast([card('adobo', ['rice', 'garlic'], false)], () => [photo('adobo-a')])
  assert.equal(bare.whole, null)
  assert.equal(bare.welcome?.src, '/adobo-a.webp')
  assert.equal(bare.cooked, null)
})

/** A clock the test turns by hand. */
function hands() {
  let now = 0
  let pending: { at: number; run: () => void } | null = null
  return {
    now: () => now,
    after(ms: number, run: () => void) {
      const mine = { at: now + ms, run }
      pending = mine
      return () => {
        if (pending === mine) pending = null
      }
    },
    /** Lets time pass, running whatever falls due on the way. */
    pass(ms: number) {
      const end = now + ms
      while (pending && pending.at <= end) {
        const due = pending
        pending = null
        now = due.at
        due.run()
      }
      now = end
    },
    get waiting() {
      return pending !== null
    },
  }
}
function standIn(holds = false) {
  const orders: string[] = []
  const watchers = new Set<(event: VoiceEvent) => void>()
  const voice: Voice = {
    hears: false,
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
    says(event: VoiceEvent) {
      for (const watcher of [...watchers]) watcher(event)
    },
    get watched() {
      return watchers.size
    },
  }
}
const LINES = [['Come in.', 'It is warm.'], ['Now we cook.']]
function film() {
  const clock = hands()
  const seen: Step[] = []
  const play = director(LINES, { ...clock, show: (step) => seen.push(step) })
  return { clock, seen, play, kinds: () => seen.map((step) => step.kind) }
}

test('with no voice the captions keep their own time to the end', () => {
  const { clock, seen, play } = film()
  play.enter(null)
  assert.deepEqual(seen.at(-1), saying(0, 0, 'silent'))
  clock.pass(readingTime('Come in.') - 1)
  assert.deepEqual(play.step, saying(0, 0, 'silent'))
  clock.pass(1)
  assert.deepEqual(play.step, saying(0, 1, 'silent'))
  clock.pass(readingTime('It is warm.'))
  assert.deepEqual(play.step, { kind: 'breath', line: 0, voice: 'silent' })
  clock.pass(BREATH)
  assert.deepEqual(play.step, saying(1, 0, 'silent'))
  clock.pass(readingTime('Now we cook.') + LAST_BREATH)
  assert.deepEqual(play.step, { kind: 'leaving', why: 'finished' })
  assert.equal(clock.waiting, false)
  play.left()
  assert.deepEqual(play.step, { kind: 'gone', why: 'finished' })
})
test('a voice reads each line and the captions follow it, not the clock', () => {
  const { clock, play } = film()
  const { voice, orders, says } = standIn()
  play.enter(voice)
  assert.deepEqual(orders, ['speak Come in.'])
  // However slowly the voice reads, within reason, the caption waits for it.
  clock.pass(readingTime('Come in.') * 2)
  assert.deepEqual(play.step, saying(0, 0))
  says({ event: 'spoken' })
  assert.deepEqual(play.step, saying(0, 1))
  assert.deepEqual(orders, ['speak Come in.', 'speak It is warm.'])
  says({ event: 'spoken' })
  assert.deepEqual(play.step, { kind: 'breath', line: 0, voice: 'spoken' })
  // The next line waits for the breath, so the picture can change.
  assert.equal(orders.length, 2)
  clock.pass(BREATH)
  assert.deepEqual(orders.at(-1), 'speak Now we cook.')
  says({ event: 'spoken' })
  clock.pass(LAST_BREATH)
  assert.deepEqual(play.step, { kind: 'leaving', why: 'finished' })
})
test('a pause stops the voice and the clock, and going on says the phrase again where it must', () => {
  const { clock, play } = film()
  const { voice, orders, says } = standIn(false)
  play.enter(voice)
  says({ event: 'spoken' })
  play.hold('person')
  assert.deepEqual(play.step, { kind: 'held', from: saying(0, 1), by: 'person' })
  assert.equal(orders.at(-1), 'pause')
  assert.equal(clock.waiting, false)
  clock.pass(60_000)
  assert.equal(play.step.kind, 'held')
  play.resume()
  assert.equal(orders.at(-1), 'speak It is warm.')
  assert.deepEqual(play.step, saying(0, 1))
  // A pause in the breath between lines holds the next line back.
  says({ event: 'spoken' })
  play.hold('away')
  clock.pass(60_000)
  assert.equal(orders.at(-1), 'speak It is warm.')
  play.resume()
  clock.pass(BREATH)
  assert.equal(orders.at(-1), 'speak Now we cook.')
  // A device that holds a pause mid-sentence goes on from there.
  const other = film()
  const held = standIn(true)
  other.play.enter(held.voice)
  other.play.hold('person')
  other.play.resume()
  assert.deepEqual(held.orders, ['speak Come in.', 'pause', 'resume'])
})
test('a phrase that ends during a pause is over, and going on waits for nothing', () => {
  for (const [ended, next] of [
    [0, saying(0, 1)],
    [1, saying(1, 0)],
  ] as const) {
    const { clock, play } = film()
    const { voice, says } = standIn(true)
    play.enter(voice)
    if (ended) says({ event: 'spoken' })
    play.hold('person')
    says({ event: 'spoken' })
    clock.pass(60_000)
    assert.equal(play.step.kind, 'held')
    play.resume()
    // After a whole line the usual breath follows, and no more than that.
    clock.pass(ended ? BREATH : 0)
    assert.deepEqual(play.step, next)
  }
})
test('a voice that fails gives way to captions, which then keep their own time', () => {
  // It says it cannot speak this language.
  const first = film()
  const mute = standIn()
  first.play.enter(mute.voice)
  mute.says({ event: 'unavailable', why: 'language' })
  assert.deepEqual(first.play.step, saying(0, 0, 'silent'))
  assert.equal(mute.orders.at(-1), 'stop')
  assert.equal(mute.watched, 0)
  first.clock.pass(readingTime('Come in.'))
  assert.deepEqual(first.play.step, saying(0, 1, 'silent'))
  assert.equal(mute.orders.filter((order) => order.startsWith('speak')).length, 1)

  // It stops before it could have said anything.
  const second = film()
  const broken = standIn()
  second.play.enter(broken.voice)
  second.clock.pass(100)
  broken.says({ event: 'interrupted' })
  assert.deepEqual(second.play.step, saying(0, 0, 'silent'))

  // It is cut off part-way: a call, perhaps. That is a pause. Cut off again, it has failed.
  const third = film()
  const called = standIn()
  third.play.enter(called.voice)
  called.says({ event: 'spoken' })
  third.clock.pass(1200)
  called.says({ event: 'interrupted' })
  assert.deepEqual(third.play.step, { kind: 'held', from: saying(0, 1), by: 'away' })
  third.play.resume()
  third.clock.pass(1200)
  called.says({ event: 'interrupted' })
  assert.deepEqual(third.play.step, saying(0, 1, 'silent'))
  third.clock.pass(readingTime('It is warm.'))
  assert.deepEqual(third.play.step, { kind: 'breath', line: 0, voice: 'silent' })

  // It never says that it finished.
  const fourth = film()
  const stuck = standIn()
  fourth.play.enter(stuck.voice)
  fourth.clock.pass(patience('Come in.'))
  assert.deepEqual(fourth.play.step, saying(0, 1, 'silent'))
  assert.equal(stuck.orders.at(-1), 'stop')
})
test('skipping stops the voice at once, from the door or from any line', () => {
  const { clock, play, kinds } = film()
  const { voice, orders, says, watched } = standIn()
  play.skip()
  assert.deepEqual(kinds(), ['leaving'])
  assert.deepEqual(orders, [])
  play.enter(voice)
  assert.equal(play.step.kind, 'leaving')
  assert.equal(watched, 0)

  const second = film()
  const talking = standIn()
  second.play.enter(talking.voice)
  second.play.skip()
  assert.equal(talking.orders.at(-1), 'stop')
  assert.equal(talking.watched, 0)
  assert.equal(second.clock.waiting, false)
  talking.says({ event: 'spoken' })
  second.clock.pass(60_000)
  assert.deepEqual(second.play.step, { kind: 'leaving', why: 'skipped' })
  second.play.left()
  assert.deepEqual(second.play.step, { kind: 'gone', why: 'skipped' })
  void says
  void clock
})
