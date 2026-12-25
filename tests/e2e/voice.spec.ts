import { expect, type Page, test } from '@playwright/test'

type Order = { do: string; text?: string; language?: string; rate?: number }
/** Stands in for the phone app, which speaks and listens where this browser cannot. */
async function phone(page: Page) {
  const orders: Order[] = []
  await page.exposeFunction('noteVoice', (order: Order) => void orders.push(order))
  await page.addInitScript(() => {
    const postMessage = (order: unknown) => void Reflect.get(window, 'noteVoice')(order)
    Object.defineProperty(window, 'webkit', { value: { messageHandlers: { voice: { postMessage } } } })
  })
  const says = (detail: object) =>
    page.evaluate(
      (sent) => void window.dispatchEvent(new CustomEvent('kucino-voice', { detail: sent })),
      detail,
    )
  return { orders, says }
}
async function cooking(page: Page) {
  await page.goto('/#/recipe/adobo')
  await page.getByRole('button', { name: 'Start cooking' }).click()
  const dialog = page.getByRole('dialog')
  await dialog.getByRole('button', { name: 'Begin step 1' }).click()
  await expect(dialog.getByText('Step 1 of 6')).toBeVisible()
  return dialog
}
const spoken = (orders: Order[]) => orders.filter((order) => order.do === 'speak').map((order) => order.text)

test('a step is read line by line, and "pause" and "continue" keep the place while a timer runs on', async ({
  page,
}) => {
  const { orders, says } = await phone(page)
  const dialog = await cooking(page)
  const lines = await dialog.locator('.step-lines p').allTextContents()
  expect(lines.length).toBeGreaterThan(1)
  await dialog.getByRole('spinbutton', { name: 'Seconds' }).fill('300')
  await dialog.getByRole('button', { name: 'Add timer' }).click()
  const time = dialog.locator('.timer-row .time')
  await expect(time).toContainText(':')

  // Nothing is said and nothing listens until it is asked for.
  expect(orders).toEqual([])
  await dialog.getByRole('button', { name: 'Read aloud' }).click()
  await expect.poll(() => spoken(orders)).toEqual([lines[0]])
  expect(orders.at(-1)).toMatchObject({ do: 'speak', language: 'en-US', rate: 1 })
  await expect(dialog.locator('.step-lines p').first()).toHaveClass(/saying/)
  await says({ event: 'spoken' })
  await expect.poll(() => spoken(orders)).toEqual([lines[0], lines[1]])
  await expect(dialog.locator('.step-lines p').nth(1)).toHaveClass(/saying/)

  const ears = dialog.getByRole('button', { name: 'Talk to Kucino' })
  await expect(ears).toHaveAttribute('aria-pressed', 'false')
  await ears.click()
  await expect.poll(() => orders.at(-1)).toMatchObject({ do: 'listen', language: 'en-US' })
  await says({ event: 'listening', on: true })
  await expect(ears).toHaveAttribute('aria-pressed', 'true')
  await expect(dialog.locator('.voice-note')).toContainText('Listening')

  const before = await time.textContent()
  await says({ event: 'heard', text: 'pause' })
  await expect.poll(() => orders.at(-1)?.do).toBe('pause')
  await expect(dialog.getByRole('button', { name: 'Continue reading' })).toBeVisible()
  // The reading is paused. The cooking timer is not.
  await expect.poll(() => time.textContent(), { timeout: 8000 }).not.toBe(before)
  await expect(dialog.locator('.timer-row').getByRole('button', { name: /Pause/ })).toBeVisible()
  // The same word, grown into a sentence, is one command.
  await says({ event: 'heard', text: 'pause please' })
  await says({ event: 'heard', text: 'continue' })
  await expect.poll(() => orders.at(-1)?.do).toBe('resume')
  expect(spoken(orders)).toEqual([lines[0], lines[1]])
  await expect(dialog.getByRole('button', { name: 'Pause reading' })).toBeVisible()

  // While the app reads, its own words coming back are not commands.
  await says({ event: 'heard', text: 'next' })
  await expect(dialog.getByText('Step 1 of 6')).toBeVisible()
  await says({ event: 'heard', text: 'wait' })
  await expect(dialog.getByRole('button', { name: 'Continue reading' })).toBeVisible()
  await page.waitForTimeout(2100)
  await says({ event: 'heard', text: 'next step' })
  await expect(dialog.getByText('Step 2 of 6')).toBeVisible()
  // A pause stays a pause on the new step, and "continue" starts that step from its first line.
  await expect(dialog.getByRole('button', { name: 'Continue reading' })).toBeVisible()
  const second = await dialog.locator('.step-lines p').allTextContents()
  await page.waitForTimeout(2100)
  await says({ event: 'heard', text: 'continue' })
  await expect.poll(() => spoken(orders).at(-1)).toBe(second[0])

  await dialog.getByRole('button', { name: 'Close' }).click()
  await expect.poll(() => orders.slice(-2).map((order) => order.do)).toEqual(['deafen', 'stop'])
})
test('a cook can go on talking: questions are answered from the recipe, aloud and on the screen', async ({
  page,
}) => {
  const { orders, says } = await phone(page)
  const dialog = await cooking(page)
  await dialog.getByRole('button', { name: 'Talk to Kucino' }).click()
  await says({ event: 'listening', on: true })
  const note = dialog.locator('.voice-note')
  await expect(note).toContainText('Ask “how much chicken?”')

  // Speech comes in pieces. The answer waits for the whole question, and is given once.
  for (const text of ['how', 'how much', 'how much soy', 'how much soy sauce'])
    await says({ event: 'heard', text })
  await expect(note.locator('.voice-said')).toHaveText('Soy sauce: 60 ml, for the whole recipe.')
  await expect(note.locator('.voice-heard')).toHaveText('“how much soy sauce”')
  expect(spoken(orders)).toEqual(['Soy sauce: 60 ml, for the whole recipe.'])
  await says({ event: 'spoken' })
  // Another ingredient needs only its name.
  await says({ event: 'heard', text: 'and the vinegar' })
  await expect(note.locator('.voice-said')).toContainText(/^[^:]*vinegar: /i)
  await says({ event: 'spoken' })

  // A question cuts into the reading, which then goes on from the line it stopped in.
  const lines = await dialog.locator('.step-lines p').allTextContents()
  await dialog.getByRole('button', { name: 'Read aloud' }).click()
  await expect.poll(() => spoken(orders).at(-1)).toBe(lines[0])
  await says({ event: 'heard', text: 'is it cooked' })
  await expect.poll(() => orders.at(-1)?.do).toBe('pause')
  await expect(note.locator('.voice-said')).toContainText('I cannot see your food.')
  await expect(note.locator('.voice-said')).toContainText('74°C')
  await expect(dialog.locator('.step-lines .saying')).toHaveCount(0)
  await says({ event: 'spoken' })
  await expect.poll(() => spoken(orders).at(-1)).toBe(lines[0])
  await expect(dialog.locator('.step-lines p').first()).toHaveClass(/saying/)
  await says({ event: 'heard', text: 'pause' })

  // Asking what is next does not go there. A timer is on the screen before it is spoken of.
  await says({ event: 'heard', text: "what's next" })
  await expect(note.locator('.voice-said')).toContainText('Next: ')
  await expect(dialog.getByText('Step 1 of 6')).toBeVisible()
  await says({ event: 'spoken' })
  await says({ event: 'heard', text: 'set a timer for 10 minutes' })
  await expect(note.locator('.voice-said')).toHaveText('Timer started for 10 minutes.')
  await expect(dialog.locator('.timer-row .time')).toHaveText(/^(10:00|9:5\d)$/)
  await says({ event: 'spoken' })
  await says({ event: 'heard', text: 'how much time is left' })
  await expect(note.locator('.voice-said')).toContainText('10 minutes left.')
  await says({ event: 'spoken' })

  // The talk goes on in the next step, without pressing anything again.
  await page.waitForTimeout(2100)
  await says({ event: 'heard', text: 'next step' })
  await expect(dialog.getByText('Step 2 of 6')).toBeVisible()
  await expect(dialog.getByRole('button', { name: 'Talk to Kucino' })).toHaveAttribute('aria-pressed', 'true')
  await expect(note).toContainText('Listening. Ask')
  expect(orders.filter((order) => order.do === 'listen')).toHaveLength(1)
})
test('a refusal is said plainly and the buttons go on working', async ({ page }) => {
  const { orders, says } = await phone(page)
  const dialog = await cooking(page)
  await dialog.getByRole('button', { name: 'Talk to Kucino' }).click()
  await says({ event: 'refused', what: 'microphone' })
  await expect(dialog.locator('.voice-note')).toContainText('not allowed to listen')
  await expect(dialog.locator('.voice-note')).toHaveAttribute('role', 'status')
  await expect(dialog.getByRole('button', { name: 'Talk to Kucino' })).toHaveAttribute(
    'aria-pressed',
    'false',
  )
  await dialog.getByRole('button', { name: 'Read aloud' }).click()
  await expect.poll(() => spoken(orders).length).toBe(1)
  await dialog.getByRole('button', { name: 'Pause reading' }).click()
  await dialog.getByRole('button', { name: 'Reading speed 1×' }).click()
  await expect(dialog.getByRole('button', { name: 'Reading speed 1.2×' })).toBeVisible()
  // A report that is not one of the app's is ignored.
  await says({ event: 'heard', text: 42 })
  await says({ nonsense: true })
  await expect(dialog.getByRole('button', { name: 'Continue reading' })).toBeVisible()
})
test('a browser never offers the microphone', async ({ page }) => {
  const dialog = await cooking(page)
  await expect(dialog.getByRole('button', { name: 'Talk to Kucino' })).toHaveCount(0)
  const policy = (await page.request.get('/')).headers()['permissions-policy'] ?? ''
  expect(policy).toContain('microphone=()')
})
