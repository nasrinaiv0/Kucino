import assert from 'node:assert/strict'
import test, { type TestContext } from 'node:test'
import { openRoom } from '../../apps/mobile/intro/room.ts'

/** What a browser does with sound, as far as holding it goes: it answers late, one event at a time. */
class Context extends EventTarget {
  static made: Context | null = null
  state = 'suspended'
  currentTime = 0
  destination = {}
  /** Events that have not reached the page yet. */
  late: (() => void)[] = []
  constructor() {
    super()
    Context.made = this
  }
  /** What was started and stopped, in order. */
  heard: string[] = []
  createGain() {
    return { gain: { setTargetAtTime() {} }, connect: (next: unknown) => next }
  }
  createBufferSource() {
    const name = `sound ${this.heard.filter((one) => one.endsWith('starts')).length + 1}`
    return {
      connect: (next: unknown) => next,
      start: () => void this.heard.push(`${name} starts`),
      stop: () => void this.heard.push(`${name} stops`),
    }
  }
  to(state: string) {
    this.state = state
    this.late.push(() => this.dispatchEvent(new Event('statechange')))
  }
  arrive() {
    for (const event of this.late.splice(0)) event()
  }
  async resume() {
    this.to('running')
  }
  async suspend() {
    this.to('suspended')
  }
}
function room(t: TestContext) {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  const before = Object.getOwnPropertyDescriptor(globalThis, 'AudioContext')
  const page = Object.getOwnPropertyDescriptor(globalThis, 'window')
  Object.defineProperty(globalThis, 'AudioContext', { value: Context, configurable: true })
  Object.defineProperty(globalThis, 'window', { value: globalThis, configurable: true })
  t.after(() => {
    for (const [name, was] of [['AudioContext', before] as const, ['window', page] as const])
      if (was) Object.defineProperty(globalThis, name, was)
      else Reflect.deleteProperty(globalThis, name)
  })
  const opened = openRoom()
  const context = Context.made
  assert.ok(context)
  let lost = 0
  // The words themselves are not needed: only the holding is looked at.
  opened.player(Object.create(null)).watch(() => {
    lost += 1
  })
  context.arrive()
  return { ...opened, context, lost: () => lost }
}

test('going on before the browser has told of the pause is not taken for a phone call', (t) => {
  const { hold, go, context, lost } = room(t)
  hold()
  t.mock.timers.tick(200)
  assert.equal(context.state, 'suspended')
  // The person has already gone on, and the sound has not come back yet.
  context.resume = async () => {}
  go()
  context.arrive()
  assert.equal(lost(), 0)
})
test('a phone call that takes the sound is still noticed, also after a pause', async (t) => {
  const { hold, go, context, lost } = room(t)
  hold()
  t.mock.timers.tick(200)
  context.arrive()
  go()
  context.arrive()
  await Promise.resolve()
  assert.equal(lost(), 0)
  context.to('suspended')
  context.arrive()
  assert.equal(lost(), 1)
})
test('the last chord takes over from the tune once, and is not heard where there was no tune', (t) => {
  const { tune, finish, context } = room(t)
  const music: AudioBuffer = Object.create(null)
  finish(music, [35, 6], 0.5)
  assert.deepEqual(context.heard, [])
  tune(music, [0.25, 34], 0.5)
  finish(music, [35, 6], 0.5)
  finish(music, [35, 6], 0.5)
  assert.deepEqual(context.heard, ['sound 1 starts', 'sound 1 stops', 'sound 2 starts'])
})
