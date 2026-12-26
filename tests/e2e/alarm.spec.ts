import { expect, type Page, test } from '@playwright/test'
import { setTimer } from './timer.ts'

/** Notes what a cook would hear, and what the page asks of the phone app around it. */
async function kitchen(page: Page) {
  const orders: unknown[] = []
  let notes = 0
  await page.exposeFunction('noteOrder', (order: unknown) => void orders.push(order))
  await page.exposeFunction('noteSound', () => void notes++)
  await page.addInitScript(() => {
    const postMessage = (order: unknown) => void Reflect.get(window, 'noteOrder')(order)
    Object.defineProperty(window, 'webkit', { value: { messageHandlers: { shell: { postMessage } } } })
    const { start } = OscillatorNode.prototype
    OscillatorNode.prototype.start = function (when) {
      void Reflect.get(window, 'noteSound')()
      start.call(this, when)
    }
  })
  await page.goto('/#/recipe/adobo')
  await page.getByRole('button', { name: 'Start cooking' }).click()
  const guide = page.getByRole('dialog')
  await guide.getByRole('button', { name: 'Start', exact: true }).click()
  await expect(guide.getByText('Step 1 of 6')).toBeVisible()
  const asked = (word: string) => orders.filter((order) => order === word).length
  return { guide, asked, heard: () => notes }
}

test('a finished timer rings once, knocks in the hand, and does not ring again on the next step', async ({
  page,
}) => {
  const { guide, asked, heard } = await kitchen(page)
  await setTimer(guide, '0:10')
  await expect(guide.locator('.timer-row .time')).toContainText('0:')
  expect(heard()).toBe(0)
  await expect(guide.locator('.timer-row .time')).toContainText('Time’s up', { timeout: 15_000 })
  await expect.poll(heard).toBeGreaterThan(0)
  await expect.poll(() => asked('touch:done')).toBe(1)
  const before = heard()
  await guide.getByRole('button', { name: 'Next', exact: true }).click()
  await expect(guide.getByText('Step 2 of 6')).toBeVisible()
  await expect(guide.locator('.timer-row .time')).toContainText('Time’s up')
  expect(heard()).toBe(before)
  expect(asked('touch:done')).toBe(1)
})
test('a timer still rings after the cook has left the recipe', async ({ page }) => {
  const { guide, asked, heard } = await kitchen(page)
  await setTimer(guide, '0:10')
  await expect(guide.locator('.timer-row .time')).toContainText('0:')
  await page.keyboard.press('Escape')
  await expect(guide).toHaveCount(0)
  expect(heard()).toBe(0)
  await expect.poll(heard, { timeout: 15_000 }).toBeGreaterThan(0)
  await expect(page.locator('.toast.visible')).toContainText('Time’s up')
  expect(asked('touch:done')).toBe(1)
})
test('the screen stays on for the steps and may sleep again afterwards', async ({ page }) => {
  const { guide, asked } = await kitchen(page)
  await expect.poll(() => asked('awake:on')).toBe(1)
  await page.keyboard.press('Escape')
  await expect(guide).toHaveCount(0)
  await expect.poll(() => asked('awake:off')).toBe(1)
})
