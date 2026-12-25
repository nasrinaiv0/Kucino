import assert from 'node:assert/strict'
import test from 'node:test'
import { answer, example, further, type Scene, spokenTime } from '../../apps/mobile/voice/answer.ts'
import { lengthIn, named, questionIn } from '../../apps/mobile/voice/ask.ts'
import type { Voice, VoiceEvent } from '../../apps/mobile/voice/driver.ts'
import type { Tongue } from '../../apps/mobile/voice/heard.ts'
import { narrator } from '../../apps/mobile/voice/narrator.ts'

const scene: Scene = {
  step: 2,
  steps: 6,
  title: 'Braise gently',
  next: 'Save the sauce',
  here: [
    { name: 'Soy sauce', amount: '½ cup' },
    { name: 'Garlic', amount: '6 cloves' },
  ],
  all: [
    { name: 'Chicken', amount: '6–8 pieces' },
    { name: 'Soy sauce', amount: '½ cup' },
    { name: 'Fish sauce', amount: '1 tbsp' },
    { name: 'Garlic', amount: '6 cloves' },
    { name: 'Bay leaves', amount: '3 leaves' },
    { name: 'Oil for frying', amount: '2 tbsp' },
    { name: 'Chickpeas', amount: '1 cup' },
  ],
  seconds: 1800,
  clocks: [],
  unsure: false,
  check: 'Chicken must reach at least 74°C (165°F).',
  allergens: ['Soy', 'Check soy sauce for wheat'],
  tools: ['Cooking pot', 'Food thermometer'],
}
const ask = (text: string, tongue: Tongue = 'en', at: Scene = scene) => {
  const question = questionIn(text, tongue)
  return question && answer(question, tongue, at)
}

test('a question is told from a command and from plain talk', () => {
  const kind = (text: string, tongue: Tongue = 'en') => questionIn(text, tongue)?.kind ?? null
  assert.equal(kind('How much soy sauce do I need?'), 'amount')
  assert.equal(kind('how much time is left'), 'time')
  assert.equal(kind('how many steps are left'), 'where')
  // Asking what comes next is not the order to go there.
  assert.equal(kind("What's next?"), 'next')
  assert.equal(kind('next'), null)
  assert.equal(kind('stop the timer'), 'stop timer')
  assert.equal(kind('is it cooked yet'), 'done')
  assert.equal(kind('gaano karaming toyo', 'fil'), 'amount')
  assert.equal(kind('ilang minuto pa', 'fil'), 'time')
  assert.equal(kind('Quant’è? Quanto tempo manca', 'it'), 'time')
  assert.equal(kind('è cotto?', 'it'), 'done')
  assert.equal(kind('the kids are home and the dog is hungry'), null)
  assert.equal(kind(''), null)
})
test('a question answered once is not answered again as the sentence grows, and the app does not question itself', () => {
  assert.equal(questionIn('how much garlic', 'en', 3), null)
  assert.equal(questionIn('how much garlic please how long', 'en', 3)?.kind, 'time')
  // "stop" was obeyed first; the rest of the sentence makes it a question about the timer.
  assert.equal(questionIn('stop the timer', 'en', 1)?.kind, 'stop timer')
  assert.equal(questionIn('which pan', 'en', 0, 'Choose which pan to heat.'), null)
})
test('amounts are the ones on the screen, and a name that fits two things names both', () => {
  assert.equal(ask('how much garlic')?.say, 'Garlic: 6 cloves, for the whole recipe.')
  assert.equal(ask('how many bay leaf')?.say, 'Bay leaves: 3 leaves, for the whole recipe.')
  assert.equal(ask('how much sauce')?.say, 'Soy sauce: ½ cup. Fish sauce: 1 tbsp, for the whole recipe.')
  // Small words in a name match nothing, and a longer word is another word.
  assert.equal(ask('how much chicken for this')?.say, 'Chicken: 6–8 pieces, for the whole recipe.')
  assert.deepEqual(ask('how much saffron'), { say: 'I cannot find that in this recipe.', more: true })
  assert.deepEqual(ask('how much'), { say: 'Which ingredient?', more: true })
  assert.equal(further(['and', 'the', 'garlic'], 'en', scene)?.say, 'Garlic: 6 cloves, for the whole recipe.')
  assert.equal(further(['thank', 'you'], 'en', scene), null)
  assert.deepEqual(named(['toyong', 'marami'], [{ name: 'Toyo' }, { name: 'Suka' }], 'fil'), [
    { name: 'Toyo' },
  ])
  assert.deepEqual(named(['uovo'], [{ name: 'Uova' }], 'it'), [{ name: 'Uova' }])
})
test('nothing here ever says that food is cooked, safe or free of an allergen', () => {
  for (const text of ['is it done', 'is it safe to eat', 'what temperature']) {
    const said = ask(text)?.say ?? ''
    assert.ok(said.startsWith('I cannot see your food.'))
    assert.ok(said.endsWith(scene.check))
  }
  // A timer that ran out still sends the cook to the food.
  const over = { ...scene, clocks: [{ name: 'Braise', ms: 0, running: true }] }
  assert.equal(ask('how long', 'en', over)?.say, 'Time is up for Braise. Check the food.')
  assert.match(ask('how long', 'en', { ...over, unsure: true })?.say ?? '', /I cannot tell. Check the food/)
  assert.match(
    ask('does it have nuts')?.say ?? '',
    /^The recipe lists: Soy and Check soy sauce for wheat\. Always read/,
  )
  assert.match(ask('any allergies', 'en', { ...scene, allergens: [] })?.say ?? '', /Always read every label/)
})
test('time comes from the timers first, then from the recipe', () => {
  assert.match(ask('how long')?.say ?? '', /The recipe says 30 minutes/)
  const running = { ...scene, clocks: [{ name: 'Braise', ms: 754_000, running: true }] }
  assert.equal(ask('how much time is left', 'en', running)?.say, 'Braise: 13 minutes left.')
  const held = { ...scene, clocks: [{ name: 'Braise', ms: 30_000, running: false }] }
  assert.equal(ask('how long', 'en', held)?.say, 'Braise: paused with 30 seconds left.')
  assert.match(ask('how long', 'en', { ...scene, seconds: null })?.say ?? '', /gives no time/)
  assert.equal(spokenTime(3900, 'en'), '1 hour and 5 minutes')
  assert.equal(spokenTime(600, 'it'), '10 minuti')
})
test('a timer starts for the time that was said, and never for a time that was not clear', () => {
  assert.equal(ask('start the timer')?.start, 1800)
  assert.equal(ask('set a timer for 10 minutes')?.start, 600)
  assert.equal(ask('start a timer for one hour and five minutes')?.start, 3900)
  assert.equal(ask('timer for half an hour')?.start, 1800)
  assert.equal(ask('avvia un timer di dieci minuti', 'it')?.start, 600)
  assert.equal(ask('simulan ang timer ng apat na minuto', 'fil')?.start, 240)
  for (const unclear of [
    'timer for 10',
    'timer for an hour and a half',
    'timer for umpteen minutes',
    'timer for 99 hours',
  ])
    assert.equal(ask(unclear)?.start, undefined, unclear)
  assert.equal(ask('start the timer', 'en', { ...scene, seconds: null })?.start, undefined)
  assert.equal(lengthIn(['start', 'the', 'timer'], 'en'), null)
})
test('the rest is read from the recipe too', () => {
  assert.equal(ask('which step are we on')?.say, 'Step 2 of 6: Braise gently.')
  assert.match(ask("what's next")?.say ?? '', /^Next: Save the sauce\./)
  assert.equal(ask("what's next", 'en', { ...scene, next: null })?.say, 'This is the last step.')
  assert.equal(ask('what do I need')?.say, 'This step uses Soy sauce: ½ cup and Garlic: 6 cloves.')
  assert.equal(ask('which pan')?.say, 'You need: Cooking pot and Food thermometer.')
  assert.match(ask('what can I ask')?.say ?? '', /from this recipe only/)
  assert.equal(example('en', scene), 'how much soy sauce?')
})

test('an answer cuts into the reading and gives it back', () => {
  const orders: string[] = []
  let say: (event: VoiceEvent) => void = () => {}
  const voice: Voice = {
    hears: true,
    holds: true,
    speak: (text) => orders.push(text),
    pause: () => orders.push('pause'),
    resume: () => orders.push('resume'),
    stop: () => orders.push('stop'),
    listen() {},
    deafen() {},
    watch(next) {
      say = next
      return () => {}
    },
  }
  const teller = narrator(voice, () => {})
  teller.read(['One.', 'Two.'])
  say({ event: 'spoken' })
  teller.pause()
  // Reading goes on, from the start of the line it stopped in.
  teller.aside('An answer.', true)
  assert.equal(teller.telling.aside, true)
  say({ event: 'spoken' })
  assert.deepEqual(orders.splice(0), ['One.', 'Two.', 'pause', 'stop', 'An answer.', 'Two.'])
  assert.deepEqual([teller.telling.state, teller.telling.line, teller.telling.aside], ['speaking', 1, false])
  // A paused reading stays paused after an answer, and picks up the same line.
  teller.pause()
  teller.aside('Another.', false)
  say({ event: 'spoken' })
  assert.equal(teller.telling.state, 'paused')
  teller.resume()
  assert.deepEqual(orders.splice(0), ['pause', 'stop', 'Another.', 'Two.'])
  // "Pause" during an answer ends the answer.
  teller.stop()
  orders.length = 0
  teller.aside('A long one.', false)
  teller.pause()
  assert.equal(teller.telling.state, 'idle')
  assert.deepEqual(orders, ['A long one.', 'stop'])
})
