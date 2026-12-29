import { expect, type Locator, type Page, test } from '@playwright/test'

/** Windows a phone, a fold, a tablet and a desk may give the app, each while it is running. */
const SHAPES = {
  cover: [280, 653],
  small: [320, 568],
  phone: [390, 844],
  half: [390, 420],
  duo: [540, 720],
  open: [673, 841],
  low: [667, 375],
  side: [844, 390],
  tablet: [834, 1194],
  wide: [1194, 834],
  desk: [1440, 900],
} as const
type Shape = keyof typeof SHAPES

async function turn(page: Page, shape: Shape) {
  const [width, height] = SHAPES[shape]
  await page.setViewportSize({ width, height })
}
/** What a person would trip over: a page wider than its window, or a target too small for a thumb. */
const faults = (page: Page) =>
  page.evaluate(() => {
    const seen = (e: Element) => {
      const box = e.getBoundingClientRect()
      return (
        box.width > 1 &&
        box.height > 1 &&
        e.checkVisibility({ opacityProperty: true, visibilityProperty: true })
      )
    }
    const small = [...document.querySelectorAll('button, a[href], input, summary')]
      .filter((e) => seen(e) && !e.closest('p, small, .credits') && e.getBoundingClientRect().height < 43.5)
      .map((e) => e.className || e.tagName)
    const scroll = document.querySelector('.page-scroll, .recipe .scroll')
    const inner = scroll ? scroll.scrollWidth - scroll.clientWidth : 0
    return { small, over: Math.max(inner, document.documentElement.scrollWidth - innerWidth) }
  })
/** Whether a finger in the middle of a control reaches the control and not something over it. */
const reached = (control: Locator) =>
  control.evaluate((e) => {
    const box = e.getBoundingClientRect()
    const top = document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2)
    return !!top && e.contains(top)
  })
const middle = async (at: Locator) => {
  const box = await at.boundingBox()
  if (!box) throw new Error('not on the page')
  return box.y + box.height / 2
}

test('every page fits every shape while it is open', async ({ page }) => {
  test.slow()
  for (const [path, ready] of [
    ['/', 'See recipe'],
    ['/#/explore', 'Filters'],
    ['/#/plan', 'Show dishes'],
    ['/#/recipe/halo', 'Start cooking'],
  ] as const) {
    await page.goto(path)
    const button = page.getByRole('button', { name: ready })
    for (const shape of Object.keys(SHAPES) as Shape[]) {
      await turn(page, shape)
      await expect(button).toBeVisible()
      await expect.poll(() => faults(page), { message: `${path} ${shape}` }).toEqual({ small: [], over: 0 })
      // The one thing to do is never under a bar. The planner's own button may be further down.
      if (path !== '/#/plan')
        await expect.poll(() => reached(button), { message: `${path} ${shape}` }).toBe(true)
    }
  }
})

test('on its side a phone shows the tabs at the edge and the dish beside its recipe', async ({ page }) => {
  await page.goto('/#/explore')
  await turn(page, 'side')
  const tabs = page.getByRole('navigation')
  await expect
    .poll(async () => {
      const box = await tabs.boundingBox()
      return !!box && box.height > box.width && box.x < 20
    })
    .toBe(true)
  // Reading on does not fold them away: they are in nobody's way.
  await page.locator('.page-scroll').evaluate((e) => e.scrollTo(0, 400))
  await tabs.getByRole('link', { name: 'Chefs' }).click()
  await expect(page.getByRole('heading', { level: 1, name: 'Chefs' })).toBeVisible()
  await page.goto('/#/recipe/halo')
  const dish = page.locator('.viewer')
  const words = page.getByRole('heading', { level: 1 })
  await expect(words).toBeVisible()
  await expect
    .poll(async () => {
      const [left, right] = [await dish.boundingBox(), await words.boundingBox()]
      return !!left && !!right && left.height === 390 && left.x + left.width <= right.x + 1
    })
    .toBe(true)
  // Upright again the dish is over the words.
  await turn(page, 'phone')
  await expect
    .poll(async () => {
      const [over, under] = [await dish.boundingBox(), await words.boundingBox()]
      return !!over && !!under && over.width === 390 && over.y + over.height <= under.y + 40
    })
    .toBe(true)
})

test('turning the phone keeps the dish in front', async ({ page }) => {
  await page.goto('/')
  const name = page.getByRole('heading', { level: 1 })
  await expect(name).toHaveText('Halo-Halo')
  await page
    .getByRole('button', {
      name: 'Spaghetti aglio, olio e peperoncino Italy Chef’s specialty Halal-friendly Health score 72%, Healthier',
      exact: true,
    })
    .click({ position: { x: 8, y: 160 } })
  await expect(name).toHaveText('Spaghetti aglio, olio e peperoncino')
  await turn(page, 'side')
  await turn(page, 'open')
  await expect(name).toHaveText('Spaghetti aglio, olio e peperoncino')
})

test('turning the phone keeps the place in a recipe', async ({ page }) => {
  await page.goto('/#/recipe/halo')
  const facts = page.getByRole('region', { name: 'Nutrition facts' })
  await expect(facts).toBeVisible()
  // The dish is still flying in from its card. Nothing can be read before it has landed.
  await page.waitForFunction(() => !document.documentElement.matches(':active-view-transition'))
  await facts.evaluate((e) => e.scrollIntoView({ block: 'center' }))
  // The page notes its place once a scroll has rested for 120 ms. Nobody unfolds a phone sooner.
  await page.evaluate(
    () =>
      new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(done, 250)))),
  )
  for (const shape of ['open', 'side', 'phone'] as const) {
    await turn(page, shape)
    await expect.poll(() => middle(facts), { message: shape }).toBeGreaterThan(-SHAPES[shape][1] * 0.25)
    await expect.poll(() => middle(facts), { message: shape }).toBeLessThan(SHAPES[shape][1] * 1.25)
  }
})

test('turning the phone keeps the open step', async ({ page }) => {
  await page.goto('/#/recipe/adobo')
  await page.getByRole('button', { name: 'Start cooking' }).click()
  const sheet = page.getByRole('dialog')
  await sheet.getByRole('button', { name: 'Start', exact: true }).click()
  await sheet.getByRole('button', { name: 'Next' }).click()
  await expect(sheet.getByText('Step 2 of')).toBeVisible()
  for (const shape of ['side', 'half', 'cover', 'tablet'] as const) {
    await turn(page, shape)
    await expect(sheet.getByText('Step 2 of')).toBeVisible()
    await expect.poll(() => reached(sheet.locator('.step-actions .primary'))).toBe(true)
  }
})

test('on half a screen the planner’s field and the tabs share one row', async ({ page }) => {
  await page.goto('/#/plan')
  const field = page.getByPlaceholder('Ask Kucino')
  const tabs = page.getByRole('navigation')
  await expect(tabs).toBeVisible()
  await turn(page, 'half')
  const fold = page.locator('.fold')
  await expect(fold).toBeVisible()
  await expect.poll(async () => Math.abs((await middle(fold)) - (await middle(field)))).toBeLessThan(8)
  // One tap brings the tabs, one tap elsewhere brings the field back.
  await fold.click()
  await expect(field).toBeHidden()
  await expect.poll(() => reached(tabs.getByRole('link', { name: 'Home' }))).toBe(true)
  await page.getByRole('heading', { level: 1 }).click()
  await expect(field).toBeVisible()
  await turn(page, 'phone')
  await expect(field).toBeVisible()
  await expect.poll(() => reached(tabs.getByRole('link', { name: 'Home' }))).toBe(true)
})

test('a phone on its side reads from the right in Arabic', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('kucino-ui-lang', 'ar'))
  await page.goto('/#/explore')
  await turn(page, 'side')
  await expect
    .poll(async () => (await page.getByRole('navigation').boundingBox())?.x ?? 0)
    .toBeGreaterThan(760)
  await page.goto('/#/recipe/halo')
  await expect.poll(async () => (await page.locator('.viewer').boundingBox())?.x ?? 0).toBeGreaterThan(400)
  expect((await faults(page)).over).toBe(0)
})

test('the budget takes the first amount that is typed', async ({ page }) => {
  await page.goto('/#/plan')
  const budget = page.getByRole('textbox', { name: 'Budget' })
  await budget.fill('₱1,500 for 2 adults and 1 kid')
  await budget.press('Tab')
  await expect(budget).toHaveValue('₱1,500')
})
