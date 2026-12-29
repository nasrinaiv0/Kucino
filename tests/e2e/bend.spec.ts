import { type Browser, expect, type Page, test } from '@playwright/test'

test.use({ serviceWorkers: 'block' })
const tab = async (page: Page, index: number) => {
  const link = page.locator('.tab-link').nth(index)
  // The first screen lies over the tabs for a moment.
  await expect
    .poll(() =>
      link.evaluate((node) => {
        const { x, y, width, height } = node.getBoundingClientRect()
        return !!document.elementFromPoint(x + width / 2, y + height / 2)?.closest('.tabs')
      }),
    )
    .toBe(true)
  const box = await link.boundingBox()
  if (!box) throw new Error('not on the page')
  return [box.x + box.width / 2, box.y + box.height / 2] as const
}
const frost = (page: Page, name: string) =>
  page
    .locator(name)
    .first()
    .evaluate((node) => getComputedStyle(node).backdropFilter)

test('the bar and the buttons bend what is behind them; the head of Explore, which flows, and a sheet do not', async ({
  page,
}) => {
  const wrong: string[] = []
  page.on('console', (told) => told.type() === 'error' && wrong.push(told.text()))
  await page.goto('/#/explore')
  await expect(page.locator('.tabs')).toHaveClass(/bent/)
  expect(await frost(page, '.tabs')).toContain('url(')
  expect(await frost(page, '.search label')).not.toContain('url(')
  expect(await frost(page, '.search label')).toContain('blur')
  await page.locator('.filter-button').click()
  await expect(page.locator('.sheet-panel')).toBeVisible()
  expect(await frost(page, '.sheet-panel')).not.toContain('url(')
  expect(await frost(page, '.sheet-panel')).toContain('blur')
  await page.keyboard.press('Escape')
  await expect(page.locator('.sheet-panel')).toBeHidden()
  await page.goto('/#/')
  await expect(page.locator('.top > .material').first()).toHaveClass(/bent/)
  await expect(page.locator('svg.bends')).toHaveCount(1)
  expect(wrong).toEqual([])
})
test('a finger lifts a drop off the open tab, and the tab it is let go over opens', async ({ page }) => {
  await page.goto('/')
  const bar = page.locator('.tabs')
  await expect(bar).toHaveClass(/bent/)
  await page.mouse.move(...(await tab(page, 0)))
  await page.mouse.down()
  await expect(bar).toHaveClass(/held/)
  await page.mouse.move(...(await tab(page, 3)), { steps: 8 })
  // The mark under it is larger and has the accent, and the bar's own is cut away there.
  const drop = page.locator('.tab-drop')
  await expect(drop).toBeVisible()
  await expect(drop.locator('.tab-row > i')).toHaveCount(5)
  await expect(page.locator('.tab-link').nth(3).locator('svg')).toHaveAttribute('style', /clip-path/)
  await expect
    .poll(async () => ((await drop.boundingBox())?.height ?? 0) - ((await bar.boundingBox())?.height ?? 0))
    .toBeGreaterThan(4)
  await expect(page).toHaveURL(/\/(#\/)?$/)
  await page.mouse.up()
  await expect(page).toHaveURL(/#\/planner$/)
  await expect(bar).not.toHaveClass(/held/)
  await expect(page.locator('.tab-link[aria-current]')).toHaveAttribute('href', '#/planner')
  await expect(drop).toBeHidden()
  await expect(page.locator('.tab-link svg[style*="clip-path"]')).toHaveCount(0)
})
test('a tap and the keyboard open a tab as before', async ({ page }) => {
  await page.goto('/')
  await page.touchscreen.tap(...(await tab(page, 1)))
  await expect(page).toHaveURL(/#\/explore$/)
  await page.locator('.tab-link').nth(4).focus()
  await page.keyboard.press('Enter')
  await expect(page).toHaveURL(/#\/chefs$/)
})
test('with less motion nothing is lifted, and with more contrast nothing is bent', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce', contrast: 'more' })
  await page.goto('/')
  await page.mouse.move(...(await tab(page, 1)))
  await page.mouse.down()
  await expect(page.locator('.tabs')).not.toHaveClass(/held|bent/)
  await page.mouse.up()
  await expect(page).toHaveURL(/#\/explore$/)
})
/** What turns the drawn glass on in Safari. */
const ON = '/?glass=on'
/** Safari on an iPhone, as far as the app can tell. */
const safari = (browser: Browser, baseURL = '', keys: Record<string, string> = {}) =>
  browser.newPage({
    baseURL,
    storageState: {
      cookies: [],
      origins: [
        {
          origin: baseURL,
          localStorage: Object.entries({
            'kucino-intro-seen': '1',
            'kucino-diet': '{"eat":"any","countries":[]}',
            ...keys,
          }).map(([name, value]) => ({ name, value })),
        },
      ],
    },
    serviceWorkers: 'block',
    viewport: { width: 440, height: 956 },
    hasTouch: true,
    isMobile: true,
    userAgent:
      'Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/27.0 Mobile/15E148 Safari/604.1',
  })
/** How often a page has asked for the part that draws the glass by itself. */
const parts = (page: Page) => {
  const asked: string[] = []
  page.on('request', (one) => {
    if (/\/part-\w+\.js$/.test(one.url())) asked.push(one.url())
  })
  // Parts have no names, so each is known by a word that only this one has. They are looked into
  // here, and not as they come: what a page fetched is gone once it moves on.
  return async () => {
    const own = await Promise.all(
      asked.map(async (url) => (await (await page.request.get(url)).text()).includes('tab-rim')),
    )
    expect(own.length).toBeGreaterThan(0)
    return own.filter(Boolean).length
  }
}
test('Safari keeps its frosted glass and fetches nothing more, until the address asks for it', async ({
  browser,
  baseURL,
}) => {
  const page = await safari(browser, baseURL)
  const fetched = parts(page)
  const bar = page.locator('.tabs')
  for (const start of ['/', '/?glass=off']) {
    await page.goto(`${start}#/explore`)
    await expect(bar).toBeVisible()
    await page.waitForTimeout(2000)
    expect(await frost(page, '.tabs')).toContain('blur')
    await expect(page.locator('.sight, .tab-rim, .bent, .clear')).toHaveCount(0)
  }
  expect(await fetched()).toBe(0)
  await page.goto(`${ON}#/explore`)
  await expect(bar).toHaveClass(/clear/, { timeout: 20_000 })
  expect(await fetched()).toBeGreaterThan(0)
  // Nothing of it stays on the device.
  expect(await page.evaluate(() => JSON.stringify([localStorage, sessionStorage]))).not.toContain('glass')
  await page.close()
})
test('the word stays in the address while somebody looks around', async ({ browser, baseURL }) => {
  const page = await safari(browser, baseURL)
  const kept = async (hash: RegExp) => {
    await expect.poll(() => page.evaluate(() => location.hash)).toMatch(hash)
    expect(await page.evaluate(() => location.pathname + location.search)).toBe(ON)
  }
  await page.goto(ON)
  await page.locator('.tab-link').nth(1).click()
  await kept(/^#\/explore$/)
  // Choices are written into the address, a dish gets its own, and Back leaves it.
  await page.goto(`${ON}#/explore?country=IT`)
  await page.locator('.page-scroll a[href^="#/dish/"], .page-scroll a[href^="#/recipe/"]').first().click()
  await kept(/^#\/(dish|recipe)\//)
  await page.goBack()
  await kept(/^#\/explore/)
  // A recipe's short address is made whole, and another region replaces the one before.
  await page.goto(`${ON}#/recipe/adobo`)
  await kept(/^#\/recipe\/adobo\/./)
  await page.goto(`${ON}#/menu/vegetarian`)
  await page.locator('.regions a, .regions button, [role="tab"]').nth(1).click()
  await kept(/^#\/menu\/vegetarian\/./)
  // Another language, and a sheet that has an entry of its own in the history.
  await page.goto(`${ON}#/settings`)
  await page.getByRole('button', { name: /^Language/ }).click()
  await page.getByRole('button', { name: /Italiano/ }).click()
  await expect(page.locator('html')).toHaveAttribute('lang', 'it')
  await kept(/^#\/settings$/)
  await page.reload()
  await kept(/^#\/settings$/)
  await page.locator('.back').first().click()
  await kept(/^#\//)
  await page.goto(`${ON}#/explore`)
  await expect(page.locator('.tabs')).toHaveClass(/clear/, { timeout: 20_000 })
  await page.close()
})
test('the word is still there after everything was erased', async ({ browser, baseURL }) => {
  const page = await safari(browser, baseURL)
  await page.goto(`${ON}#/settings/data`)
  await page.getByRole('button', { name: 'Erase my data' }).click()
  await page.getByRole('button', { name: 'Erase it' }).click()
  const again = page.waitForEvent('load')
  await page.getByRole('button', { name: 'Start again' }).click()
  await again
  expect(await page.evaluate(() => location.pathname + location.search)).toBe(ON)
  await page.close()
})
test('Chromium bends as before, whatever the address asks for', async ({ page }) => {
  await page.goto(`${ON}#/explore`)
  await expect(page.locator('.tabs')).toHaveClass(/bent/)
  await expect(page.locator('.sight, .tab-rim')).toHaveCount(0)
})
test('Safari draws the bend, keeps it while the page scrolls, and rests with the page', async ({
  browser,
  baseURL,
}) => {
  const page = await safari(browser, baseURL)
  const wrong: string[] = []
  page.on('console', (told) => told.type() === 'error' && wrong.push(told.text()))
  await page.addInitScript(() => {
    const plain = window.requestAnimationFrame
    let frames = 0
    window.requestAnimationFrame = (work) => {
      document.documentElement.dataset.frames = `${++frames}`
      return plain(work)
    }
  })
  await page.goto(`${ON}#/explore`)
  const bar = page.locator('.tabs')
  await expect(bar).toHaveClass(/clear/, { timeout: 20_000 })
  await expect(bar.locator('.sight.seen > canvas')).toBeVisible()
  expect(await frost(page, '.tabs')).toBe('none')
  await expect(page.locator('.bent')).toHaveCount(0)
  // The bar folds to its round button, which has glass of its own.
  for (const top of [300, 700]) {
    await page.locator('.page-scroll').evaluate((node, top) => {
      node.scrollTo({ top, behavior: 'instant' })
    }, top)
    await page.waitForTimeout(200)
  }
  await expect(page.locator('.fold')).toHaveClass(/clear/)
  // At the head there is paper behind the glass, so there the browser's own does.
  await expect(page.locator('.top .clear, .search .clear')).toHaveCount(0)
  const frames = () => page.evaluate(() => Number(document.documentElement.dataset.frames))
  await expect
    .poll(
      async () => {
        const before = await frames()
        await page.waitForTimeout(600)
        return (await frames()) - before
      },
      { timeout: 20_000 },
    )
    .toBe(0)
  expect(wrong).toEqual([])
  await page.close()
})
test('Safari draws the rim of the drop while a finger holds it', async ({ browser, baseURL }) => {
  const page = await safari(browser, baseURL)
  await page.goto(ON)
  await expect(page.locator('.tabs')).toHaveClass(/clear/, { timeout: 20_000 })
  await expect(page.locator('.tab-rim')).toHaveCount(1, { timeout: 20_000 })
  await page.mouse.move(...(await tab(page, 0)))
  await page.mouse.down()
  await expect(page.locator('.tab-rim')).toHaveClass(/seen/)
  await expect(page.locator('.tab-rim')).toBeVisible()
  await page.mouse.up()
  await expect(page.locator('.tab-rim')).not.toHaveClass(/seen/)
  await page.close()
})
test('where Safari cannot know what is behind the glass, it stays frosted', async ({ browser, baseURL }) => {
  const page = await safari(browser, baseURL)
  await page.goto(`${ON}#/explore`)
  await expect(page.locator('.tabs')).toHaveClass(/clear/, { timeout: 20_000 })
  // A dish in 3D.
  await page.goto(`${ON}#/recipe/adobo`)
  await expect(page.locator('.recipe .shelf')).toBeVisible()
  await page.waitForTimeout(800)
  expect(await frost(page, '.recipe .shelf')).toContain('blur')
  await expect(page.locator('.sight.seen')).toHaveCount(0)
  await page.close()
})
/** Frames come as late as `window.late` says, in ms. */
const SLOW = () => {
  const plain = window.requestAnimationFrame
  let last = 0
  const later = (work: FrameRequestCallback): number =>
    plain((now) => {
      const late = Number(Reflect.get(window, 'late') ?? 0)
      if (now !== last && now - last < late) return later(work)
      last = now
      work(now)
    })
  window.requestAnimationFrame = later
}
test('a phone that cannot keep up gives the drawn glass back, once, and keeps that in mind', async ({
  browser,
  baseURL,
}) => {
  const page = await safari(browser, baseURL)
  await page.addInitScript(SLOW)
  await page.goto(`${ON}#/explore`)
  const bar = page.locator('.tabs')
  await expect(bar).toHaveClass(/clear/, { timeout: 20_000 })
  await page.evaluate(() => {
    Reflect.set(window, 'late', 45)
    // Every change between the two kinds of glass is counted.
    new MutationObserver((seen) => {
      const turned = seen.filter(({ oldValue, target }) =>
        target instanceof Element ? target.matches('.clear') !== / clear\b/.test(` ${oldValue}`) : false,
      )
      const root = document.documentElement
      root.dataset.turned = `${Number(root.dataset.turned ?? 0) + turned.length}`
    }).observe(document.querySelector('.tabs') ?? document.body, {
      attributeFilter: ['class'],
      attributeOldValue: true,
    })
    // Slowly to and fro near the top, so that the bar does not fold.
    let at = 0
    const swipe = window.setInterval(() => {
      const far = at % 40
      document.querySelector('.page-scroll')?.scrollTo({ top: far < 20 ? far : 40 - far })
      if (++at > 600) window.clearInterval(swipe)
    }, 16)
  })
  await expect(bar).not.toHaveClass(/clear/, { timeout: 15_000 })
  await page.waitForTimeout(1000)
  await expect(page.locator('.sight.seen, .clear')).toHaveCount(0)
  expect(await page.evaluate(() => document.documentElement.dataset.turned)).toBe('1')
  expect(await page.evaluate(() => Number(localStorage.getItem('kucino-ui-pace')))).toBeGreaterThan(0)
  await page.close()
})
test('a phone that fell behind, or a person who wants more contrast, gets no drawn glass', async ({
  browser,
  baseURL,
}) => {
  const slow = await safari(browser, baseURL, { 'kucino-ui-pace': `${Date.now() - 1000}` })
  const plain = await safari(browser, baseURL)
  await plain.emulateMedia({ contrast: 'more' })
  // A phone that saves power gives a page 30 frames in a second.
  const saving = await safari(browser, baseURL)
  await saving.addInitScript(SLOW)
  await saving.addInitScript(() => Reflect.set(window, 'late', 34))
  for (const page of [slow, plain, saving]) {
    await page.goto(ON)
    await expect(page.locator('.tabs')).toBeVisible()
    await page.waitForTimeout(1500)
    await expect(page.locator('.clear, .seen, .tab-rim, .bent')).toHaveCount(0)
  }
  for (const page of [slow, saving]) expect(await frost(page, '.tabs')).toContain('blur')
  await saving.close()
  await slow.close()
  await plain.close()
})
