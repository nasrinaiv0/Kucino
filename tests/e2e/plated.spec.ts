import { expect, type Page, test } from '@playwright/test'

const DISH = 'Tonkotsu Ramen'
const plate = (page: Page) => page.locator('.plate')
const yaw = async (page: Page) => Number(await plate(page).getAttribute('data-yaw'))
const open = async (page: Page) => {
  await page.goto('/?quality=lite#/dish/tonkotsu_ramen')
  await expect(page.getByRole('heading', { level: 1, name: DISH })).toBeVisible()
}
const assembled = (page: Page) =>
  expect(plate(page)).toHaveAttribute('data-state', 'ASSEMBLED', { timeout: 30_000 })

test('a dish to come stands on its page in 3D, and a drag or a key turns it', async ({ page }) => {
  await open(page)
  await assembled(page)
  const dish = page.getByRole('img', { name: `${DISH}. Drag to turn, pinch to zoom.` })
  await expect(dish).toBeVisible()
  const box = await dish.boundingBox()
  if (!box) throw new Error('The dish has no place on the page')
  await expect(plate(page)).toHaveAttribute('data-still', 'true', { timeout: 20_000 })
  const before = await yaw(page)
  const [x, y] = [box.x + box.width * 0.3, box.y + box.height / 2]
  await page.mouse.move(x, y)
  await page.mouse.down()
  await page.mouse.move(x + 60, y, { steps: 4 })
  await page.mouse.move(x + 120, y, { steps: 4 })
  await page.mouse.up()
  await expect.poll(async () => Math.abs((await yaw(page)) - before)).toBeGreaterThan(20)
  // It turned in place: no other dish, no other page.
  await expect(page).toHaveURL(/#\/dish\/tonkotsu_ramen$/)
  await dish.focus()
  await page.keyboard.press('Home')
  await expect(plate(page)).toHaveAttribute('data-still', 'true', { timeout: 20_000 })
  const home = await yaw(page)
  await page.keyboard.press('ArrowRight')
  await expect.poll(() => yaw(page)).toBeGreaterThan(home + 10)
})
test('the page still scrolls under a finger and a wheel over the dish', async ({ page }) => {
  await open(page)
  await assembled(page)
  await expect(plate(page).locator('.turntable')).toHaveCSS('touch-action', 'pan-y')
  await page.mouse.move(195, 300)
  await page.mouse.wheel(0, 260)
  const scroll = page.locator('.page-scroll')
  await expect.poll(() => scroll.evaluate((node) => node.scrollTop)).toBeGreaterThan(100)
})
test('its photos are all still there, and a model that does not come leaves the picture', async ({
  page,
}) => {
  await page.route('**/*-3d-*.glb', (route) => route.abort())
  await open(page)
  await expect(plate(page)).toHaveAttribute('data-state', 'UNAVAILABLE', { timeout: 20_000 })
  const still = plate(page).locator('.preview img').first()
  await expect(still).toBeVisible()
  expect(await still.evaluate((image: HTMLImageElement) => image.naturalWidth)).toBeGreaterThan(0)
  await expect(page.getByRole('button', { name: /^Enlarge photo \d \/ 5, Tonkotsu Ramen$/ })).toHaveCount(6)
  await page.getByRole('link', { name: 'Explore', exact: true }).first().click()
  await expect(plate(page)).toHaveCount(0)
})
for (const [id, name, tier] of [
  ['galbi', 'Galbi', 'full'],
  ['masala_dosa', 'Masala Dosa', 'lite'],
] as const)
  test(`${name}, rebuilt with wet, clear and metal parts, stands on its page and turns`, async ({ page }) => {
    const faults: string[] = []
    page.on('console', (line) => line.type() === 'error' && faults.push(line.text()))
    await page.goto(`/?quality=${tier}#/dish/${id}`)
    await expect(page.getByRole('heading', { level: 1, name })).toBeVisible()
    await assembled(page)
    const before = await yaw(page)
    await page.getByRole('img', { name: `${name}. Drag to turn, pinch to zoom.` }).focus()
    await page.keyboard.press('ArrowRight')
    await expect.poll(() => yaw(page)).toBeGreaterThan(before + 10)
    expect(faults).toEqual([])
  })
