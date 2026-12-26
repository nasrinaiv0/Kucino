import assert from 'node:assert/strict'
import test from 'node:test'
import { report, type Voice, type VoiceEvent } from '../../apps/mobile/voice/driver.ts'
import { commandIn, grown } from '../../apps/mobile/voice/heard.ts'
import { narrator, type Telling } from '../../apps/mobile/voice/narrator.ts'

test('a command is found in each language, and plain talk is not one', () => {
  assert.equal(commandIn('pause', 'en')?.command, 'pause')
  assert.equal(commandIn('Okay, hold on!', 'en')?.command, 'pause')
  assert.equal(commandIn('please continue', 'en')?.command, 'continue')
  assert.equal(commandIn('next step', 'en')?.command, 'next')
  assert.equal(commandIn('go back', 'en')?.command, 'back')
  assert.equal(commandIn('say that again', 'en')?.command, 'repeat')
  assert.equal(commandIn('teka', 'fil')?.command, 'pause')
  assert.equal(commandIn('ituloy', 'fil')?.command, 'continue')
  assert.equal(commandIn('Pausa!', 'it')?.command, 'pause')
  assert.equal(commandIn('continua', 'it')?.command, 'continue')
  assert.equal(commandIn('più avanti', 'it')?.command, 'next')
  assert.equal(commandIn('where is the salt', 'en'), null)
  // Part of a longer word is not the word.
  assert.equal(commandIn('unstoppable backup', 'en'), null)
  assert.equal(commandIn('', 'en'), null)
})
test('the newest command wins, and one already acted on is not found twice', () => {
  assert.equal(commandIn('pause no continue', 'en')?.command, 'continue')
  const first = commandIn('next', 'en')
  assert.deepEqual(first, { command: 'next', end: 1 })
  assert.ok(grown('next', 'next step please'))
  // "next step" only finishes the "next" that was acted on, so it must not count again.
  assert.equal(commandIn('next step', 'en', 1), null)
  assert.equal(commandIn('next step please', 'en', 1), null)
  assert.equal(commandIn('next step please go back', 'en', 1)?.command, 'back')
  assert.equal(grown('next', 'go back'), false)
  assert.equal(grown('', 'next'), false)
})
test('words the app is reading aloud are not taken for a command', () => {
  const line = 'Continue stirring, then wait five minutes.'
  assert.equal(commandIn('continue stirring then wait', 'en', 0, line), null)
  assert.equal(commandIn('pause', 'en', 0, line)?.command, 'pause')
})
test('only a well-formed report from the app is read', () => {
  assert.deepEqual(report({ event: 'spoken' }), { event: 'spoken' })
  assert.deepEqual(report({ event: 'listening', on: true }), { event: 'listening', on: true })
  assert.deepEqual(report({ event: 'refused', what: 'microphone' }), { event: 'refused', what: 'microphone' })
  assert.deepEqual(report({ event: 'unavailable', why: 'device' }), { event: 'unavailable', why: 'device' })
  assert.equal(report({ event: 'heard', text: 'x'.repeat(100) })?.event, 'heard')
  for (const bad of [
    null,
    'spoken',
    [],
    {},
    { event: 'listening', on: 'yes' },
    { event: 'heard' },
    { event: 'refused', what: 'camera' },
    { event: 'heard', text: 'x'.repeat(400) },
    { event: 'done' },
  ])
    assert.equal(report(bad), null)
})

function standIn(holds: boolean) {
  const orders: string[] = []
  let watcher: (event: VoiceEvent) => void = () => {}
  const voice: Voice = {
    hears: true,
    holds,
    speak: (text, rate) => orders.push(`speak ${text} @${rate}`),
    pause: () => orders.push('pause'),
    resume: () => orders.push('resume'),
    stop: () => orders.push('stop'),
    listen: () => orders.push('listen'),
    deafen: () => orders.push('deafen'),
    watch(next) {
      watcher = next
      return () => {
        watcher = () => {}
      }
    },
  }
  return { voice, orders, say: (event: VoiceEvent) => watcher(event) }
}
test('lines are read one after another, and a pause resumes where it stopped', () => {
  const { voice, orders, say } = standIn(true)
  const seen: Telling[] = []
  const teller = narrator(voice, (telling) => seen.push(telling))
  teller.read(['One.', 'Two.', 'Three.'])
  say({ event: 'spoken' })
  assert.deepEqual(orders, ['speak One. @1', 'speak Two. @1'])
  teller.pause()
  assert.deepEqual(teller.telling, { state: 'paused', line: 1, rate: 1, aside: false })
  teller.resume()
  assert.deepEqual(orders.slice(2), ['pause', 'resume'])
  say({ event: 'spoken' })
  say({ event: 'spoken' })
  assert.deepEqual(teller.telling, { state: 'idle', line: 0, rate: 1, aside: false })
  assert.equal(seen.at(-1)?.state, 'idle')
})
test('a line that ends just as the pause is pressed is over, and going on reads the next', () => {
  // An iPhone pauses only at the end of a word, and that word may be the last of its line.
  const { voice, orders, say } = standIn(true)
  const teller = narrator(voice, () => {})
  teller.read(['One.', 'Two.'])
  teller.pause()
  say({ event: 'spoken' })
  // Nothing moves during the pause itself.
  assert.deepEqual(teller.telling, { state: 'paused', line: 0, rate: 1, aside: false })
  teller.resume()
  assert.deepEqual(orders, ['speak One. @1', 'pause', 'speak Two. @1'])
  teller.pause()
  say({ event: 'spoken' })
  teller.resume()
  assert.deepEqual(teller.telling, { state: 'idle', line: 0, rate: 1, aside: false })
  // New lines have nothing to do with how the old ones ended.
  teller.read(['One.', 'Two.'])
  teller.pause()
  say({ event: 'spoken' })
  teller.hold(['Next step.', 'Its end.'])
  teller.resume()
  assert.equal(orders.at(-1), 'speak Next step. @1')
})
test('where a pause cannot be held, the same sentence is read again', () => {
  const { voice, orders, say } = standIn(false)
  const teller = narrator(voice, () => {})
  teller.read(['One.', 'Two.'])
  say({ event: 'spoken' })
  teller.pause()
  teller.resume()
  assert.deepEqual(orders.slice(-2), ['pause', 'speak Two. @1'])
})
test('an interruption keeps the place, a held step starts from its first line, and speed changes the next line', () => {
  const { voice, orders, say } = standIn(true)
  const teller = narrator(voice, () => {})
  teller.read(['One.', 'Two.'])
  say({ event: 'interrupted' })
  assert.deepEqual(teller.telling, { state: 'paused', line: 0, rate: 1, aside: false })
  teller.hold(['Next step.', 'Its end.'])
  teller.faster()
  teller.resume()
  // Nothing of the new step was started, so there is nothing to resume: it is spoken.
  assert.equal(orders.at(-1), 'speak Next step. @1.2')
  teller.dispose()
  say({ event: 'spoken' })
  assert.equal(orders.at(-1), 'stop')
  // A voice that was never started is never told to stop.
  const idle = standIn(true)
  const never = narrator(idle.voice, () => {})
  never.stop()
  never.dispose()
  assert.deepEqual(idle.orders, [])
})
