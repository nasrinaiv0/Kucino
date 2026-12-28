import { AxeBuilder } from '@axe-core/playwright'
import { expect, type Page, test } from '@playwright/test'
import { leaveSettings, openSettings } from './ways.ts'

// Every other test starts as a device that has seen the welcome (playwright.config.ts).
// These start as one that has not.
// The first questions lie under the welcome on a new device. They have tests of their own.
test.use({
  storageState: async ({ baseURL }, use) =>
    use({
      cookies: [],
      origins: [
        {
          origin: baseURL ?? '',
          localStorage: [{ name: 'kucino-diet', value: '{"eat":"any","countries":[]}' }],
        },
      ],
    }),
})

const SEEN = 'kucino-intro-seen'
const LINES = [
  'Come in. The kitchen is warm.',
  'Every dish begins as simple things: rice, garlic, a little patience.',
  'Here I will show you each one. Open a dish, and see what goes in it.',
  'Tell me who is eating and what you can spend, and we will plan it together.',
  'Now wash your hands. Let us cook.',
]
const welcome = (page: Page) => page.getByRole('dialog', { name: 'Welcome to Kucino' })
/** The film's own Skip. For a moment the door, and its Skip, can still be seen through the film. */
const skipFilm = (page: Page) => page.locator('.intro-film').getByRole('button', { name: 'Skip' })
/** The words of the line on screen that have been said so far. */
const said = (page: Page) =>
  page
    .locator('.intro-line:not(.gone) .intro-word:not(.later)')
    .allTextContents()
    .then((words) => words.join(' '))
/** Every wording the film shows, in order, however briefly and however busy the machine is. */
const watchWords = (page: Page) =>
  page.addInitScript(() => {
    const shown: { words: string; at: number }[] = []
    const look = () => {
      const words = [...document.querySelectorAll('.intro-line:not(.gone) .intro-word:not(.later)')]
        .map((word) => word.textContent)
        .join(' ')
      if (words && shown.at(-1)?.words !== words) shown.push({ words, at: Math.round(performance.now()) })
    }
    new MutationObserver(look).observe(document, { subtree: true, childList: true, attributes: true })
    Object.defineProperty(window, 'shownWords', { value: shown })
  })
const shownWords = (page: Page) =>
  page.evaluate((): { words: string; at: number }[] => Reflect.get(window, 'shownWords'))
/** The device forgets the welcome, as a new one would never have seen it. */
async function fresh(page: Page) {
  await page.evaluate((key) => localStorage.removeItem(key), SEEN)
  await page.reload()
}
/** Animations of the welcome that move something, and those of them still running. */
const travelling = (page: Page) =>
  page.evaluate(() => {
    const all = document.querySelector('.intro-screen')?.getAnimations({ subtree: true }) ?? []
    const moves = (run: Animation) =>
      run.effect instanceof KeyframeEffect &&
      run.effect.getKeyframes().some((frame) => 'transform' in frame || 'clipPath' in frame)
    return {
      moving: all.filter(moves).length,
      running: all.filter((run) => run.playState === 'running').length,
    }
  })
const sight = (page: Page, hidden: boolean) =>
  page.evaluate((value) => {
    Object.defineProperty(document, 'hidden', { value, configurable: true })
    document.dispatchEvent(new Event('visibilitychange'))
  }, hidden)

/** The recorded voice and the kitchen cannot be had, as on a poor connection. */
const noSound = (page: Page) => page.route('**/sound-*.mp3', (route) => route.abort())

type Order = { do: string; text?: string; language?: string; rate?: number }
/** Stands in for the phone app, which speaks where this browser has no voice. */
async function phone(page: Page) {
  // The phone's own voice is asked only when the recorded one cannot be had.
  await noSound(page)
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
  const spoken = () => orders.filter((order) => order.do === 'speak').map((order) => order.text)
  return { orders, says, spoken }
}

test('a first visit meets a still door with Come in and Skip, and nothing plays before a press', async ({
  page,
}) => {
  await page.goto('/')
  const door = welcome(page)
  await expect(door).toBeVisible()
  await expect(door).toHaveAccessibleDescription(/It may speak aloud/)
  for (const name of ['Come in', 'Skip']) {
    const box = await door.getByRole('button', { name }).boundingBox()
    expect(box?.height).toBeGreaterThanOrEqual(44)
    expect(box?.width).toBeGreaterThanOrEqual(44)
  }
  // The app loads behind the door. The door neither waits for it nor holds it up.
  await expect(page.locator('#app .home')).toBeAttached()
  // It stays a door: no film starts by itself, its picture is still and no sound is asked for.
  await page.waitForTimeout(2500)
  await expect(door.locator('.intro-photo img')).toHaveCount(1)
  expect(await travelling(page)).toEqual({ moving: 0, running: 0 })
  await expect(page.locator('.intro-film')).toHaveCount(0)
  expect(await page.evaluate(() => speechSynthesis.speaking || speechSynthesis.pending)).toBe(false)
  expect(await page.evaluate((key) => localStorage.getItem(key), SEEN)).toBeNull()
  const { violations } = await new AxeBuilder({ page }).include('dialog').analyze()
  expect(violations).toEqual([])
})

test('Come in plays five captioned lines in about half a minute, then the app, and is remembered', async ({
  page,
}) => {
  await noSound(page)
  await page.goto('/')
  const film = welcome(page)
  const began = Date.now()
  await film.getByRole('button', { name: 'Come in' }).click()
  // There is no recording here and this browser has no voice. The captions keep their own time, and a screen reader is
  // given each line whole.
  const heard = film.locator('.intro-words .sr')
  await expect(heard).toHaveAttribute('aria-live', 'polite')
  for (const [at, line] of LINES.entries()) {
    await expect(heard).toHaveText(line, { timeout: 15000 })
    await expect.poll(() => said(page), { timeout: 10000 }).toBe(line)
    // Each line has its own pictures, all from the owner's library.
    await expect(film.locator('.intro-shots img').first()).toBeAttached()
    await expect(film.locator('.intro-credit')).toHaveText('Voice and pictures made with AI')
    // A dish and what is inside it, and then a wall of dishes.
    if (at === 2) await expect(film.locator('.intro-shot').last().locator('.intro-layer')).toHaveCount(2)
    if (at === 3) await expect(film.locator('.intro-tile')).toHaveCount(12)
    // What has been covered is taken away again.
    expect(await film.locator('.intro-shots > *').count()).toBeLessThanOrEqual(3)
  }
  await expect(film).toBeHidden({ timeout: 15000 })
  const took = Date.now() - began
  expect(took).toBeGreaterThan(20000)
  expect(took).toBeLessThan(45000)
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Halo-Halo')
  // Once is enough.
  await page.reload()
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Halo-Halo')
  await expect(page.locator('dialog')).toHaveCount(0)
})

test('Skip leaves at once from the door and from the film, and so does Escape', async ({ page }) => {
  await page.goto('/')
  await welcome(page).getByRole('button', { name: 'Skip' }).click()
  await expect(page.locator('dialog')).toHaveCount(0, { timeout: 2000 })
  // The app is there and can be used.
  await page.getByRole('link', { name: 'Explore' }).click()
  await expect(page.locator('.catalog-item').first()).toBeVisible()
  await page.reload()
  await expect(page.locator('.catalog-item').first()).toBeVisible()
  await expect(page.locator('dialog')).toHaveCount(0)

  await fresh(page)
  await welcome(page).getByRole('button', { name: 'Come in' }).click()
  await expect.poll(() => said(page)).toBe('Come in.')
  // A page that changes behind the welcome must not take the press.
  await page.evaluate(() => void document.startViewTransition?.(() => {}))
  // The door under the film can no longer be pressed or tabbed to.
  expect(await page.evaluate(() => document.querySelector<HTMLElement>('.intro-door')?.inert ?? true)).toBe(
    true,
  )
  await skipFilm(page).click()
  await expect(page.locator('dialog')).toHaveCount(0, { timeout: 2000 })
  expect(await page.evaluate((key) => localStorage.getItem(key), SEEN)).toBe('1')

  await fresh(page)
  await expect(welcome(page)).toBeVisible()
  // A page that is slow to be made ready holds all drawing back. Leaving does not wait for it.
  await page.evaluate(
    () => void document.startViewTransition?.(() => new Promise((ready) => setTimeout(ready, 3000))),
  )
  await page.keyboard.press('Escape')
  await expect(page.locator('dialog')).toHaveCount(0, { timeout: 2000 })
  expect(await page.evaluate((key) => localStorage.getItem(key), SEEN)).toBe('1')
})

test('Pause holds the words and the pictures, and Continue goes on from there', async ({ page }) => {
  await page.goto('/')
  const film = welcome(page)
  await film.getByRole('button', { name: 'Come in' }).click()
  await expect.poll(() => said(page)).toBe('Come in.')
  expect((await travelling(page)).moving).toBeGreaterThan(0)
  const pause = film.getByRole('button', { name: 'Pause' })
  expect((await pause.boundingBox())?.width).toBeGreaterThanOrEqual(44)
  await pause.click()
  const go = film.getByRole('button', { name: 'Continue' })
  await expect(go).toBeVisible()
  // Left alone, the next words would have come within two seconds.
  await page.waitForTimeout(3500)
  expect(await said(page)).toBe('Come in.')
  // Words already on their way in finish. A busy machine draws few frames, so they get time to.
  await expect.poll(async () => (await travelling(page)).running).toBe(0)
  await expect(film).toBeVisible()
  await go.click()
  await expect.poll(() => said(page), { timeout: 5000 }).toBe(LINES[0])
  await expect(film.getByRole('button', { name: 'Pause' })).toBeVisible()
  // Out of sight, it waits, and it does not start again by itself.
  await sight(page, true)
  await expect(go).toBeVisible()
  await sight(page, false)
  await page.waitForTimeout(3500)
  await expect(go).toBeVisible()
  expect(await said(page)).toBe(LINES[0])
})

test('the phone reads each line after the press, and the captions follow the voice', async ({ page }) => {
  const { orders, says, spoken } = await phone(page)
  await page.goto('/')
  const film = welcome(page)
  await expect(film.getByRole('button', { name: 'Come in' })).toBeVisible()
  await page.waitForTimeout(1000)
  // Not a sound before the press.
  expect(orders).toEqual([])
  await film.getByRole('button', { name: 'Come in' }).click()
  await expect.poll(spoken).toEqual(['Come in.'])
  expect(orders.at(-1)).toMatchObject({ do: 'speak', language: 'en-US', rate: 1 })
  // The voice is heard, so a screen reader does not say the line as well.
  await expect(film.locator('.intro-words .sr')).toHaveAttribute('aria-live', 'off')
  // The captions wait for the voice, not for a clock.
  await page.waitForTimeout(3000)
  expect(await said(page)).toBe('Come in.')
  await says({ event: 'spoken' })
  await expect.poll(spoken).toEqual(['Come in.', 'The kitchen is warm.'])
  await expect.poll(() => said(page)).toBe(LINES[0])

  // Another app comes to the front: the voice is paused, and waits to be asked on.
  await sight(page, true)
  await expect.poll(() => orders.at(-1)?.do).toBe('pause')
  await sight(page, false)
  const go = film.getByRole('button', { name: 'Continue' })
  await expect(go).toBeVisible()
  await go.click()
  await expect.poll(() => orders.at(-1)?.do).toBe('resume')
  await says({ event: 'spoken' })
  await expect.poll(spoken, { timeout: 5000 }).toHaveLength(3)
  expect(spoken().at(-1)).toBe('Every dish begins as simple things:')

  // The voice fails part-way. The captions carry on by themselves.
  await says({ event: 'unavailable', why: 'device' })
  await expect.poll(() => orders.at(-1)?.do).toBe('stop')
  await expect(film.locator('.intro-words .sr')).toHaveAttribute('aria-live', 'polite')
  await expect.poll(() => said(page), { timeout: 8000 }).toBe(LINES[1])
  expect(spoken()).toHaveLength(3)
})

test('the recorded voice reads after the press, a pause holds it, and it stops with the film', async ({
  page,
}) => {
  const fetched: string[] = []
  page.on('requestfinished', (request) => {
    const name = /\/sound-([a-z]+)-/.exec(request.url())?.[1]
    if (name) fetched.push(name)
  })
  await page.addInitScript(() => {
    const made: AudioContext[] = []
    const Real = window.AudioContext
    window.AudioContext = class extends Real {
      constructor(options?: AudioContextOptions) {
        super(options)
        made.push(this)
      }
    }
    Object.defineProperty(window, 'soundOf', { value: () => made.map((context) => context.state) })
  })
  const sound = () => page.evaluate((): string[] => Reflect.get(window, 'soundOf')())
  await watchWords(page)
  await page.goto('/')
  const film = welcome(page)
  // Its own language, the kitchen and the music, and nothing that could be heard before the press.
  await expect.poll(() => [...fetched].sort()).toEqual(['en', 'kitchen', 'music'])
  expect(await sound()).toEqual([])
  await film.getByRole('button', { name: 'Come in' }).click()
  await expect.poll(sound).toEqual(['running'])
  await expect(film.locator('.intro-words .sr')).toHaveAttribute('aria-live', 'off')
  await expect.poll(() => said(page), { timeout: 5000 }).toBe(LINES[0])
  await film.getByRole('button', { name: 'Pause' }).click()
  await expect.poll(sound).toEqual(['suspended'])
  await film.getByRole('button', { name: 'Continue' }).click()
  await expect.poll(sound).toEqual(['running'])
  // The next words come after these, and not so late that the voice was given up on.
  const next = async () => (await shownWords(page))[2]
  await expect
    .poll(async () => (await next())?.words, { timeout: 8000 })
    .toBe('Every dish begins as simple things:')
  await skipFilm(page).click()
  await expect(page.locator('dialog')).toHaveCount(0, { timeout: 2000 })
  await expect.poll(sound).toEqual(['closed'])
})

test('a pause pressed as a phrase ends does not hold up the film afterwards', async ({ page }) => {
  await page.addInitScript(() => {
    const start = AudioBufferSourceNode.prototype.start
    const ends: number[] = []
    // The pause is pressed on the page itself, in the last moment of a phrase.
    AudioBufferSourceNode.prototype.start = function (when = 0, from = 0, length = 0) {
      start.call(this, when, from, length)
      if (this.loop || when > this.context.currentTime || ends.push(length) !== 2) return
      const press = () => {
        if (this.context.currentTime < when + length - 0.04) return setTimeout(press, 4)
        document.querySelector<HTMLButtonElement>('.intro-hold')?.click()
      }
      press()
    }
  })
  await watchWords(page)
  await page.goto('/')
  const film = welcome(page)
  await film.getByRole('button', { name: 'Come in' }).click()
  const go = film.getByRole('button', { name: 'Continue' })
  await expect(go).toBeVisible({ timeout: 12000 })
  await page.waitForTimeout(400)
  await go.click()
  // Were the end of the phrase lost, the film would wait for it for more than eight seconds.
  await expect
    .poll(async () => (await shownWords(page)).map(({ words }) => words), { timeout: 6500 })
    .toContain('Every dish begins as simple things:')
})

test('skipping while the phone is speaking stops the voice', async ({ page }) => {
  const { orders, spoken } = await phone(page)
  await page.goto('/')
  await welcome(page).getByRole('button', { name: 'Come in' }).click()
  await expect.poll(spoken).toEqual(['Come in.'])
  await skipFilm(page).click()
  await expect.poll(() => orders.at(-1)?.do).toBe('stop')
  await expect(page.locator('dialog')).toHaveCount(0, { timeout: 2000 })
  expect(spoken()).toEqual(['Come in.'])
})

test('with reduced motion nothing travels: words and pictures only fade', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto('/')
  const film = welcome(page)
  await film.getByRole('button', { name: 'Come in' }).click()
  await expect.poll(() => said(page), { timeout: 8000 }).toBe(LINES[0])
  await expect(film.locator('.intro-photo img').first()).toBeVisible()
  expect((await travelling(page)).moving).toBe(0)
  // The dish that opens is the scene with the most to move.
  await expect.poll(() => said(page), { timeout: 25000 }).toBe(LINES[2])
  await expect(film.locator('.intro-shot .intro-layer').last()).toHaveCSS('opacity', '1')
  expect((await travelling(page)).moving).toBe(0)
})

test('the keyboard reaches everything, and the film passes an accessibility scan', async ({ page }) => {
  await page.goto('/')
  const film = welcome(page)
  await expect(film).toBeFocused()
  await page.keyboard.press('Tab')
  await expect(film.getByRole('button', { name: 'Come in' })).toBeFocused()
  await page.keyboard.press('Enter')
  // The button pressed is gone, and focus did not go with it.
  await expect(film.getByRole('button', { name: 'Pause' })).toBeFocused()
  await expect.poll(() => said(page), { timeout: 8000 }).toBe(LINES[0])
  await page.keyboard.press('Space')
  await expect(film.getByRole('button', { name: 'Continue' })).toBeFocused()
  // Words on their way in when the film was paused still arrive whole, so they can be read.
  await expect.poll(async () => (await travelling(page)).running).toBe(0)
  const { violations } = await new AxeBuilder({ page }).include('dialog').analyze()
  expect(violations).toEqual([])
  await page.keyboard.press('Tab')
  await expect(film.getByRole('button', { name: 'Skip' })).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(page.locator('dialog')).toHaveCount(0, { timeout: 2000 })
})

test('the settings show the welcome again, from its door', async ({ page }) => {
  await page.goto('/?quality=lite#/recipe/adobo')
  await welcome(page).getByRole('button', { name: 'Skip' }).click()
  await expect(page.locator('dialog')).toHaveCount(0)
  await openSettings(page)
  const again = page.getByRole('button', { name: 'Watch the intro' })
  await again.click()
  // It lies over the settings, and starts from its still door.
  await expect(welcome(page).getByRole('button', { name: 'Come in' })).toBeVisible()
  await expect(page.locator('dialog')).toHaveCount(1)
  await expect(page.locator('.intro-film')).toHaveCount(0)
  await page.keyboard.press('Escape')
  await expect(page.locator('dialog')).toHaveCount(0)
  await expect(again).toBeFocused()
  // The page is where it was, and so is the way back to the recipe.
  await expect(page).toHaveURL(/#\/settings$/)
  await leaveSettings(page)
  expect(page.url()).toContain('#/recipe/adobo')
  await expect(page.locator('.viewer')).toBeVisible()
})

for (const { width, height } of [
  { width: 320, height: 568 },
  { width: 568, height: 320 },
  { width: 834, height: 1112 },
]) {
  test(`the door and the film fit a ${width} by ${height} screen`, async ({ page }) => {
    await page.setViewportSize({ width, height })
    await page.goto('/')
    const film = welcome(page)
    const inside = async (name: string) => {
      const box = await film.getByRole('button', { name }).boundingBox()
      expect(box?.x).toBeGreaterThanOrEqual(0)
      expect(box?.y).toBeGreaterThanOrEqual(0)
      expect((box?.x ?? 0) + (box?.width ?? width)).toBeLessThanOrEqual(width)
      expect((box?.y ?? 0) + (box?.height ?? height)).toBeLessThanOrEqual(height)
    }
    await inside('Come in')
    await inside('Skip')
    const door = page.locator('.intro-door')
    expect(await door.evaluate((node) => node.scrollHeight - node.clientHeight)).toBeLessThanOrEqual(0)
    await film.getByRole('button', { name: 'Come in' }).click()
    await expect.poll(() => said(page), { timeout: 8000 }).toBe(LINES[0])
    // The door is switched off at once, and leaves when the film has covered it.
    await expect(page.locator('.intro-door')).toHaveCount(0)
    await inside('Pause')
    await inside('Skip')
    // The words stand clear of the controls and do not need scrolling.
    const words = page.locator('.intro-words')
    // Measured at rest: a word on its way up counts as lower than it will stand.
    await expect
      .poll(() => words.evaluate((node) => node.scrollHeight - node.clientHeight))
      .toBeLessThanOrEqual(0)
    const line = await page.locator('.intro-line:not(.gone)').boundingBox()
    const foot = await page.locator('.intro-foot').boundingBox()
    expect(line?.y).toBeGreaterThanOrEqual(0)
    expect((line?.y ?? 0) + (line?.height ?? height)).toBeLessThanOrEqual(foot?.y ?? 0)
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(
      0,
    )
  })
}

test('the longest line in Filipino fits the smallest phone', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 })
  await page.addInitScript(() => localStorage.setItem('kucino-ui-lang', 'fil'))
  await page.goto('/')
  const film = page.getByRole('dialog', { name: 'Maligayang pagdating sa Kucino' })
  await film.getByRole('button', { name: 'Tuloy' }).click()
  await expect(page.locator('.intro-words')).toHaveAttribute('lang', 'fil')
  await expect.poll(() => said(page), { timeout: 25000 }).toContain('ang kaya mong gastusin,')
  const words = page.locator('.intro-words')
  expect(await words.evaluate((node) => node.scrollHeight - node.clientHeight)).toBeLessThanOrEqual(0)
  const line = await page.locator('.intro-line:not(.gone)').boundingBox()
  const foot = await page.locator('.intro-foot').boundingBox()
  expect(line?.y).toBeGreaterThanOrEqual(0)
  expect((line?.y ?? 0) + (line?.height ?? 568)).toBeLessThanOrEqual(foot?.y ?? 0)
  await expect(film.getByRole('button', { name: 'Laktawan' })).toBeVisible()
})

test('on slow data neither the door nor the words wait for the dishes or the pictures', async ({ page }) => {
  let release = () => {}
  const held = new Promise<void>((resolve) => {
    release = resolve
  })
  for (const slow of ['**/v1/**', '**/*.webp', '**/*.avif'])
    await page.route(slow, async (route) => {
      await held
      await route.continue()
    })
  // The browser calls a page loaded once its pictures are here, and these are held back.
  await page.goto('/', { waitUntil: 'domcontentloaded' })
  const film = welcome(page)
  await expect(film.getByRole('button', { name: 'Come in' })).toBeVisible()
  await expect(page.locator('#app .home')).toHaveCount(0)
  await film.getByRole('button', { name: 'Come in' }).click()
  await expect.poll(() => said(page), { timeout: 8000 }).toBe(LINES[0])
  const seen = () =>
    film
      .locator('.intro-layer')
      .evaluateAll((all) => all.filter((one) => Number(getComputedStyle(one).opacity) > 0.9).length)
  expect(await seen()).toBe(0)
  // They arrive part-way. The app loads behind, and the film has its pictures from there on.
  release()
  await expect(page.locator('#app .home')).toBeAttached()
  await expect.poll(seen, { timeout: 12000 }).toBeGreaterThan(0)
})

test('a device that has seen it, and a measuring run, are not shown the welcome', async ({ page }) => {
  await page.goto('/?probe=1')
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Halo-Halo')
  await expect(page.locator('dialog')).toHaveCount(0)
  expect(await page.evaluate((key) => localStorage.getItem(key), SEEN)).toBeNull()
  await page.evaluate((key) => localStorage.setItem(key, '1'), SEEN)
  await page.goto('/')
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Halo-Halo')
  await expect(page.locator('dialog')).toHaveCount(0)
})

test('the glass is not started behind the film, and is there after it', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('kucino-ui-glass', 'kit'))
  await page.goto('/')
  const film = welcome(page)
  await film.getByRole('button', { name: 'Come in' }).click()
  await expect.poll(() => said(page)).toBe(LINES[0])
  await expect(page.locator('[data-lg-canvas]')).toHaveCount(0)
  await film.getByRole('button', { name: 'Skip' }).click()
  await expect(film).toHaveCount(0)
  await expect(page.locator('[data-lg-canvas]').first()).toBeAttached({ timeout: 20_000 })
})
