import { AxeBuilder } from '@axe-core/playwright'
import { expect, type Page, test } from '@playwright/test'

test.use({ locale: 'en-PH', timezoneId: 'Asia/Manila' })
const pesos = (text: string | null) => Math.round(Number((text ?? '').replace(/[^\d.]/g, '')) * 100)
async function say(page: Page, text: string) {
  await page.getByRole('textbox', { name: 'Tell Kucino what you need' }).fill(text)
  await page.keyboard.press('Enter')
  await expect(page.locator('.plan')).not.toHaveAttribute('data-stage', 'loading')
}
/** What the list on screen adds up to, and the total printed under it. */
async function sums(page: Page) {
  const costs = await page.locator('.shop .shop-cost[data-kind=known]').allTextContents()
  return {
    lines: costs.reduce((sum, cost) => sum + pesos(cost), 0),
    till: pesos(await page.locator('.sums dd.total').textContent()),
    rows: await page.locator('.shop li').count(),
  }
}
/** Turns to the next dish and waits for the counter to rest: on the way round it passes the others. */
async function nextDish(page: Page) {
  await page.getByRole('button', { name: 'Next dish' }).click()
  let last = ''
  await expect
    .poll(
      async () => {
        const now = (await page.locator('.plan-count').textContent()) ?? ''
        const rested = now === last
        last = now
        return rested
      },
      { intervals: [500] },
    )
    .toBe(true)
}
/** Lets a reply finish arriving: a colour measured halfway through a fade is not its colour. */
const settled = (page: Page) =>
  page.evaluate(async () => {
    const talk = document.querySelector('.plan-talk')
    await Promise.all((talk?.getAnimations({ subtree: true }) ?? []).map((one) => one.finished))
  })
const fitsScreen = (page: Page) =>
  page.evaluate(() => {
    const inside = [...document.querySelectorAll('.page-scroll *')].filter((node) => !node.closest('.deck'))
    return (
      document.documentElement.scrollWidth <= innerWidth &&
      inside.every((node) => node.getBoundingClientRect().right <= innerWidth + 1)
    )
  })

test('a typed budget brings dishes, a shopping list and a total that is the sum of its lines', async ({
  page,
}) => {
  await page.goto('/#/plan')
  await expect(page.locator('.tabs a[aria-current=page]')).toHaveText('AI Plan')
  // The page opens on the things to tap, with an amount already in each.
  await expect(page.locator('.plan-start').getByRole('button', { name: 'Show dishes' })).toBeVisible()
  await expect(page.locator('.brief')).toBeHidden()
  // What happens to it is said before anything is asked, and again under the answer.
  const note = page.locator('.plan-privacy', { hasText: 'Only this device remembers your plan' })
  await expect(note).toHaveCount(2)
  await expect(note.first()).toBeVisible()
  await expect(note.last()).toBeHidden()
  await say(page, '500 for 2 adults and 1 child, dinner')
  await expect(page.locator('.brief')).toContainText('₱500 for 2 adults and 1 child. Dinner, Philippines.')
  await expect(page.locator('.you-said')).toHaveText('500 for 2 adults and 1 child, dinner')
  await expect(page.locator('.plan-count')).toHaveText('1 / 5')
  await expect(page.locator('.plan-fit')).toContainText('Fits.')
  await expect(note.first()).toBeHidden()
  await expect(note.last()).toBeVisible()
  // The rest of the facts wait one tap away.
  await note.last().getByRole('button').click()
  const facts = page.getByRole('dialog', { name: 'How this works' })
  await expect(facts.locator('li')).toHaveCount(6)
  await expect(facts).toContainText('never your location')
  await expect(facts).toContainText('Only this device remembers your allergies and favourites')
  // What "balanced" means is a published range, with its source.
  await expect(facts).toContainText(/Balanced: 10% ?– ?35% of the energy from protein/)
  await expect(facts.getByRole('link', { name: 'US National Academies' })).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(facts).toBeHidden()
  // This server reads with fixed rules, so no language model is named or offered anywhere.
  await expect(page.locator('.plan')).not.toContainText('Claude')
  const first = await sums(page)
  expect(first.rows).toBeGreaterThan(4)
  expect(first.lines).toBe(first.till)
  expect(first.till).toBeLessThanOrEqual(50_000)
  // Every ingredient shows its own still.
  expect(await page.locator('.shop-photo img').count()).toBe(first.rows)
  await page.getByRole('button', { name: 'Next dish' }).click()
  await expect(page.locator('.plan-count')).toHaveText('2 / 5')
  await expect.poll(async () => (await sums(page)).till).not.toBe(first.till)
  const second = await sums(page)
  expect(second.lines).toBe(second.till)
  expect(await fitsScreen(page)).toBe(true)
  // The plan is still there after leaving and coming back, and nothing was typed again.
  await page.goto('/#/explore')
  await page.goto('/#/plan')
  await expect(page.locator('.brief')).toContainText('₱500')
  await expect(page.locator('.plan-count')).toHaveText('1 / 5')
})
test('the field for talking to Kucino is on the planner page and on no other', async ({ page }) => {
  const field = page.getByRole('textbox', { name: 'Tell Kucino what you need' })
  for (const [path, name] of [
    ['/#/', 'Home'],
    ['/#/explore', 'Explore'],
    ['/#/chefs', 'Chefs'],
  ] as const) {
    await page.goto(path)
    // Icons only, so each tab says its name to a screen reader.
    const tabs = page.getByRole('navigation', { name: 'Main' }).getByRole('link')
    await expect(tabs).toHaveText(['Home', 'Explore', 'AI Plan', 'Planner', 'Chefs'])
    await expect(tabs.and(page.locator('[aria-current]'))).toHaveText(name)
    await expect(field).toHaveCount(0)
    await expect(page.getByRole('button', { name: 'Set budget, people and meal' })).toHaveCount(0)
  }
  await page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'AI Plan' }).click()
  await expect(page).toHaveURL(/#\/plan$/)
  // The arrow is there only while there is something to send.
  const send = page.getByRole('button', { name: 'Send' })
  await expect(send).toBeDisabled()
  await field.fill('450 for 2, lunch')
  await expect(send).toBeEnabled()
  await send.click()
  await expect(page.locator('.you-said')).toHaveText('450 for 2, lunch')
  await expect(page.locator('.brief')).toContainText('₱450 for 2 adults. Lunch')
  await page.getByRole('button', { name: 'Start over' }).click()
  // Looking at the form and leaving commits to nothing.
  await page.getByRole('button', { name: 'Set budget, people and meal' }).click()
  const form = page.getByRole('dialog', { name: 'Your plan' })
  await form.getByRole('button', { name: 'More: Adults' }).click()
  await page.keyboard.press('Escape')
  expect(await page.evaluate(() => localStorage.getItem('kucino-plan'))).toContain('"budget":null')
  await page.getByRole('button', { name: 'Set budget, people and meal' }).click()
  await form.getByRole('button', { name: 'More: Adults' }).click()
  await form.getByRole('button', { name: 'Dinner' }).click()
  await form.getByRole('button', { name: 'Show dishes' }).click()
  await expect(page.locator('.brief')).toContainText('₱500 for 3 adults. Dinner')
  await expect(page.locator('.plan-count')).toBeVisible()
})
test('the sentence opens one short form, which asks once when it closes', async ({ page }) => {
  await page.goto('/#/plan')
  await say(page, '500 for 2, dinner')
  let asked = 0
  page.on('request', (request) => {
    if (request.url().endsWith('/v1/plans/generate')) asked += 1
  })
  await page.locator('.say').first().click()
  const form = page.getByRole('dialog', { name: 'Your plan' })
  await form.getByRole('button', { name: 'More: Adults' }).click()
  await form.getByRole('button', { name: 'More: Children' }).click()
  // One person at least: with a child at the table the last adult may leave, but not the child too.
  for (let times = 0; times < 3; times++) await form.getByRole('button', { name: 'Less: Adults' }).click()
  await expect(form.getByRole('button', { name: 'Less: Adults' })).toBeDisabled()
  await expect(form.getByRole('button', { name: 'Less: Children' })).toBeDisabled()
  await form.getByRole('button', { name: 'More: Adults' }).click()
  await form.getByRole('textbox', { name: 'Budget in pesos' }).fill('750')
  await form.getByRole('button', { name: 'Lunch' }).click()
  expect(asked).toBe(0)
  await form.getByRole('button', { name: 'Show dishes' }).click()
  await expect(page.locator('.brief')).toContainText('₱750 for 1 adult and 1 child. Lunch')
  expect(asked).toBe(1)
  // Opening and closing without a change asks nothing.
  await page.locator('.say').first().click()
  await page.keyboard.press('Escape')
  await expect(page.locator('dialog')).toHaveCount(0)
  expect(asked).toBe(1)
})
test('what is already at home costs nothing, and a typed price replaces a missing one', async ({ page }) => {
  await page.goto('/#/plan')
  await say(page, '500 for 2 adults and 1 child, dinner')
  const before = await sums(page)
  const chicken = page.locator('.shop-row', { hasText: 'Chicken' }).first()
  const worth = pesos(await chicken.locator('.shop-cost').textContent())
  await chicken.click()
  const item = page.getByRole('dialog')
  await expect(item.locator('a.source')).toHaveAttribute('href', /^https:\/\//)
  await item.locator('.checkbox').click()
  await expect(item.getByRole('checkbox', { name: 'I already have this' })).toBeChecked()
  await item.getByRole('button', { name: 'Done' }).click()
  await expect(chicken.locator('.shop-cost')).toHaveText('at home')
  await expect.poll(async () => (await sums(page)).till).toBe(before.till - worth)
  // Adobo needs bay leaves, which no price list covers.
  const bay = page.locator('.shop-row', { hasText: 'Bay leaves' })
  await expect(page.locator('.plan-count')).toBeVisible()
  // The dish in front stays in front when the list changes, wherever the new prices rank it.
  await expect(page.locator('.plan-facing h2')).toHaveText('Chicken Tinola')
  for (let turn = 0; turn < 5 && !(await bay.isVisible()); turn++) await nextDish(page)
  await expect(bay.locator('.shop-cost')).toHaveText('no price yet')
  await expect(page.locator('.plan-fit')).toContainText('price missing')
  await bay.click()
  await item.getByRole('textbox').fill('15')
  await item.getByRole('button', { name: 'Done' }).click()
  await expect(bay.locator('.shop-cost')).toHaveText('₱15.00')
  const after = await sums(page)
  expect(after.lines).toBe(after.till)
})
test('a whole plan is made by tapping, and what was typed so far is already in the form', async ({
  page,
}) => {
  await page.goto('/#/plan')
  const form = page.locator('.plan-start')
  await form.getByRole('button', { name: 'More: Budget in pesos' }).click()
  await form.getByRole('button', { name: 'More: Children' }).click()
  await form.getByRole('button', { name: 'Dinner' }).click()
  await form.getByRole('button', { name: 'Anywhere' }).click()
  // Nothing is asked of the kitchen until the one button is pressed.
  await expect(page.locator('.brief')).toBeHidden()
  await form.getByRole('button', { name: 'Show dishes' }).click()
  await expect(page.locator('.brief')).toContainText('₱550 for 2 adults and 1 child. Dinner, anywhere.')
  await expect(form).toBeHidden()
  // A message without a budget is not lost: its people and its meal are in the form.
  await page.getByRole('button', { name: 'Start over' }).click()
  await say(page, 'lunch for 5')
  await expect(page.locator('.kucino-says')).toContainText('What is your budget?')
  await expect(form.locator('output[aria-label=Adults]')).toHaveText('5')
  await expect(form.getByRole('button', { name: 'Lunch' })).toHaveAttribute('aria-pressed', 'true')
  await form.getByRole('button', { name: 'Show dishes' }).click()
  await expect(page.locator('.brief')).toContainText('₱500 for 5 adults. Lunch')
})
test('a whole day is one menu with one shopping list, and a meal can be taken off it', async ({ page }) => {
  // Six in the evening in Manila, so the meal at hand is dinner whatever the hour the test runs
  // at, and breakfast and lunch are the two that can be taken off.
  await page.clock.setFixedTime(new Date('2026-12-25T10:00:00Z'))
  await page.goto('/#/plan')
  const answer = page.waitForResponse('**/v1/plans/generate')
  await say(page, '1500 for a family of 5, whole day')
  await expect(page.locator('.kucino-says').nth(1)).toContainText('in all.')
  await expect(page.getByRole('heading', { name: 'Shopping for the day' })).toBeVisible()
  await expect(page.locator('.plan-meal', { hasText: 'on the menu' })).toHaveCount(2)
  await expect(page.locator('.plan-fit')).toContainText('For the day:')
  const day = await sums(page)
  expect(day.lines).toBe(day.till)
  // What one shop saves is the server's figure: what the same meals cost apart, less this till.
  const saving = page.locator('.kucino-says', { hasText: 'One shop saves' })
  const [saved = ''] = ((await saving.textContent()) ?? '').match(/₱[\d,.]+\d/) ?? []
  const { menu } = await (await answer).json()
  expect(pesos(saved)).toBeGreaterThan(0)
  expect(menu.apart_minor - pesos(saved)).toBe(day.till)
  await expect(saving).toContainText(/the dishes share .+\./)
  await page.getByRole('button', { name: 'Take breakfast off the menu' }).click()
  await expect(page.locator('.plan-meal', { hasText: 'on the menu' })).toHaveCount(1)
  await expect.poll(async () => (await sums(page)).till).toBeLessThan(day.till)
  await page.getByRole('button', { name: 'Take lunch off the menu' }).click()
  await expect(page.getByRole('heading', { name: 'Shopping list', exact: true })).toBeVisible()
  await expect(page.getByRole('button', { name: /^Add .* for breakfast$/ })).toBeVisible()
})
test('a choice under the reply asks for it, and nothing typed is sent with it', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-12-25T10:00:00Z'))
  await page.goto('/#/plan')
  await say(page, '900 for 2 adults, dinner')
  const sent: Record<string, unknown>[] = []
  page.on('request', (request) => {
    if (request.url().endsWith('/v1/plans/generate')) sent.push(request.postDataJSON())
  })
  const talk = page.locator('.plan-talk')
  const steps = page.locator('.plan-steps').getByRole('button')
  const take = async (name: string | RegExp) => {
    await steps.filter({ hasText: name }).click()
    await expect(page.locator('.plan')).not.toHaveAttribute('data-stage', 'loading')
  }
  await expect(steps).toHaveText(['Whole day', 'Without chicken', 'One more person', 'Whole week'])
  await take('Whole day')
  await expect(page.locator('.you-said')).toHaveText('Whole day')
  await expect(page.getByRole('heading', { name: 'Shopping for the day' })).toBeVisible()
  await expect(talk).toContainText('in all.')
  // A step that would change nothing any more is not offered again.
  await expect(steps).toHaveText(['Without chicken', 'One more person', 'Whole week'])
  const day = await sums(page)
  expect(day.lines).toBe(day.till)
  // One more at the table and the same day no longer fits. That is said, with the one way out.
  await take('One more person')
  await expect(page.locator('.brief')).toContainText('₱900 for 3 adults. Dinner')
  await expect(page.locator('.plan-fit')).toHaveAttribute('data-fits', 'over')
  await expect(talk).toContainText(/₱[\d,.]+ over your ₱900\. Take one meal off\./)
  await expect(steps).toHaveText([/^Raise to ₱[\d,]+$/, 'Whole week'])
  await take(/^Raise to/)
  await expect(page.locator('.plan-fit')).not.toHaveAttribute('data-fits', 'over')
  await expect(talk).toContainText('One shop saves')
  // Leaving a food out takes its dishes off the menu too, and Kucino says so.
  await take('Without chicken')
  await expect(talk).toContainText('Left out: chicken.')
  await expect(talk).toContainText('Your menu is empty now.')
  await expect(page.locator('.plan-facing h2')).not.toContainText('Chicken')
  await expect(page.getByRole('heading', { name: 'Shopping list', exact: true })).toBeVisible()
  expect(sent).toHaveLength(4)
  for (const body of sent) expect('text' in body || 'allow' in body).toBe(false)
  expect(await fitsScreen(page)).toBe(true)
})
test('saying what is at home starts from the dish that uses most of it', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-12-25T10:00:00Z'))
  await page.goto('/#/plan')
  await say(page, '600 for 3, dinner, I have chicken, rice and garlic')
  const talk = page.locator('.plan-talk')
  await expect(talk).toContainText('5 dishes from what you have.')
  await expect(page.locator('.brief')).toContainText('₱600 for 3 adults. Dinner')
  await expect(talk).toContainText(/At home: chicken, rice,? and garlic\./)
  const most = page.locator('.kucino-says', { hasText: 'things.' })
  const [, dish = '', have = '', of = ''] =
    ((await most.textContent()) ?? '').match(/^(.+): you have (\d+) of (\d+) things/) ?? []
  await expect(page.locator('.plan-facing h2')).toHaveText(dish)
  // The sentence and the list are the same answer: what is at home is on the list and costs nothing.
  await expect(page.locator('.shop li')).toHaveCount(Number(of))
  await expect(page.locator('.shop .shop-cost', { hasText: 'at home' })).toHaveCount(Number(have))
  await expect(talk).toContainText(/To buy: .+\.|things? to buy\./)
  const list = await sums(page)
  expect(list.lines).toBe(list.till)
  // Nobody is offered to leave out what they have just said is in their kitchen.
  await expect(page.locator('.plan-steps').getByRole('button', { name: /^Without/ })).toHaveCount(0)
  // Asking to use what is at home before saying what that is changes nothing and says why.
  await page.getByRole('button', { name: 'Start over' }).click()
  await say(page, 'use what I have, 500 for 2')
  await expect(talk).toContainText('What do you have?')
  await expect(talk).toContainText('best first')
})
test('a language model reads nothing until the person allows it, and the page says when one did', async ({
  page,
}) => {
  // This server runs no model, and none is called. The stand-in below answers as a server with
  // one switched on would: every plan carries the offer, and a message counts as read by the
  // model only when the request brought both a typed line and the person's yes.
  const sent: Record<string, unknown>[] = []
  await page.route('**/v1/plans/generate', async (route) => {
    const asked: Record<string, unknown> = route.request().postDataJSON()
    sent.push(asked)
    const response = await route.fetch()
    const read = Boolean(asked.text) && asked.allow === 'anthropic'
    const model = { provider: 'anthropic', failed: asked.text === '650' && read }
    const reader = read && !model.failed ? 'model' : 'rules'
    await route.fulfill({ response, json: { ...(await response.json()), reader, model } })
  })
  const last = () => sent.at(-1) ?? {}
  const kept = () => page.evaluate(() => localStorage.getItem('kucino-plan-reader'))
  await page.goto('/#/plan')
  // Before the first answer nothing is known about a model, so none is named or offered.
  await expect(page.locator('.plan')).not.toContainText('Claude')
  await say(page, '500 for 2, dinner')
  expect('allow' in last()).toBe(false)
  const foot = page.locator('.plan-foot')
  const ask = 'Let Claude read what I type'
  const offer = page.locator('.plan-steps').getByRole('button', { name: ask })
  await offer.click()
  const sheet = page.getByRole('dialog', { name: 'Let Claude read what you type?' })
  await expect(sheet).toContainText('Your messages here would go to Anthropic, the maker of Claude')
  await expect(sheet).toContainText('Anthropic may keep them for a time')
  expect((await new AxeBuilder({ page }).include('dialog').analyze()).violations).toEqual([])
  // Closing the sheet is not an answer.
  await page.keyboard.press('Escape')
  await expect(sheet).toHaveCount(0)
  expect(await kept()).toBeNull()
  await offer.click()
  await sheet.getByRole('button', { name: 'Not now' }).click()
  expect(await kept()).toBe('no')
  await expect(offer).toHaveCount(0)
  await say(page, '600')
  expect('allow' in last()).toBe(false)
  await expect(offer).toHaveCount(0)
  // The way to say yes later stays at the foot. A yes sends nothing by itself.
  const asked = sent.length
  await foot.getByRole('button', { name: ask }).click()
  await sheet.getByRole('button', { name: 'Allow' }).click()
  expect(await kept()).toBe('anthropic')
  await expect(foot).toContainText('What you type here goes to Claude by Anthropic')
  expect(sent).toHaveLength(asked)
  await say(page, '700 for 3')
  expect(last()).toMatchObject({ text: '700 for 3', allow: 'anthropic' })
  await expect(foot).toContainText('Claude by Anthropic read your last message.')
  // A choice that is tapped is not a typed line, so it goes to no model.
  await page.locator('.plan-steps').getByRole('button', { name: 'One more person' }).click()
  await expect(page.locator('.brief')).toContainText('₱700 for 4 adults')
  expect('text' in last() || 'allow' in last()).toBe(false)
  await expect(foot).not.toContainText('read your last message')
  // A model that gives nothing usable is said, and the fixed rules' answer stands.
  await say(page, '650')
  await expect(page.locator('.kucino-says').first()).toContainText(
    'Claude did not answer, so I read it myself.',
  )
  await expect(page.locator('.brief')).toContainText('₱650 for 4 adults')
  await expect(foot).not.toContainText('read your last message')
  expect(await fitsScreen(page)).toBe(true)
  await foot.getByRole('button', { name: 'Stop sending to Anthropic' }).click()
  expect(await kept()).toBe('no')
  await say(page, '800')
  expect('allow' in last()).toBe(false)
  await expect(foot).not.toContainText('What you type here goes to')
  // Starting over keeps the answer, and the note under the form offers the same way back.
  await page.getByRole('button', { name: 'Start over' }).click()
  expect(await kept()).toBe('no')
})
test('what the answer offers is checked by hand, and an answer from an older version still shows', async ({
  page,
}) => {
  await page.clock.setFixedTime(new Date('2026-12-25T10:00:00Z'))
  // The page does not trust the shape of an answer. The stand-in below spoils the new parts
  // of a real one: first with steps and a model nobody can vouch for, then by leaving the
  // new parts out, as an answer kept on the device by an older version would.
  let spoil: (plan: Record<string, unknown>) => Record<string, unknown> = (plan) => plan
  await page.route('**/v1/plans/generate', async (route) => {
    const response = await route.fetch()
    await route.fulfill({ response, json: spoil(await response.json()) })
  })
  spoil = (plan) => ({
    ...plan,
    suggestions: [
      { kind: 'budget', change: { budget: { amount_minor: -5, currency: 'PHP' } } },
      { kind: 'budget', change: { budget: { amount_minor: 99_999_999_999, currency: 'PHP' } } },
      { kind: 'without', food: 'unicorn', change: { avoid: ['chicken'] } },
      { kind: 'without', food: 'chicken', change: { avoid: 'chicken' } },
      { kind: 'without', food: 'toString', change: { avoid: ['chicken'] } },
      { kind: 'cheaper', change: { sort: 'home' } },
      { kind: 'more', change: { adults: 99 } },
      { kind: 'day', change: { menu: { dinner: 'adobo', lunch: '<b>' } } },
      { kind: 'sell', change: {} },
      'Cheaper',
      null,
      { kind: 'more', change: { adults: 3 } },
    ],
    model: { provider: 'someone-else', failed: true },
  })
  await page.goto('/#/plan')
  await say(page, '900 for 2 adults, dinner')
  const steps = page.locator('.plan-steps').getByRole('button')
  await expect(steps).toHaveText(['One more person', 'Whole week'])
  // A company this app cannot name is neither offered nor blamed.
  await expect(page.locator('.plan')).not.toContainText('read what I type')
  await expect(page.locator('.plan-talk')).not.toContainText('did not answer')
  const isRecord = (value: unknown): value is Record<string, unknown> =>
    typeof value === 'object' && value !== null && !Array.isArray(value)
  const drop = (from: Record<string, unknown>, ...keys: string[]) =>
    Object.fromEntries(Object.entries(from).filter(([key]) => !keys.includes(key)))
  spoil = (plan) => ({
    ...drop(plan, 'suggestions', 'reader', 'model'),
    dishes: Array.isArray(plan.dishes)
      ? plan.dishes.filter(isRecord).map((dish) => drop(dish, 'stocked'))
      : plan.dishes,
    menu: isRecord(plan.menu) ? drop(plan.menu, 'apart_minor', 'saved_minor', 'shared') : plan.menu,
  })
  await say(page, '1500 for a family of 5, whole day, I have chicken and garlic')
  await expect(page.locator('.plan-talk')).toContainText('in all.')
  await expect(page.locator('.plan-talk')).toContainText('At home:')
  // What an older answer does not say is not made up: no saving, no count, no steps
  // but the week, which the app can always plan.
  await expect(page.locator('.plan-talk')).not.toContainText('saves')
  await expect(page.locator('.plan-talk')).not.toContainText(': you have')
  await expect(steps).toHaveText(['Whole week'])
  const day = await sums(page)
  expect(day.lines).toBe(day.till)
})
test('too small a budget is said plainly, and an allergy nobody can place stops every suggestion', async ({
  page,
}) => {
  await page.goto('/#/plan')
  await say(page, '200 for 4 adults, dinner')
  await expect(page.locator('.kucino-says').first()).toContainText('Nothing fits ₱200')
  await expect(page.locator('.plan-fit')).toHaveAttribute('data-fits', 'over')
  await expect(page.locator('.sums')).toContainText('Over budget')
  // The smallest budget that reaches a dish is one tap away, and it is the server's figure.
  const raise = page.locator('.plan-steps').getByRole('button', { name: /^Raise to ₱/ })
  await raise.click()
  await expect(page.locator('.plan')).not.toHaveAttribute('data-stage', 'loading')
  await expect(page.locator('.you-said')).toHaveText(/^Raise to ₱\d+$/)
  await expect(page.locator('.plan-fit')).not.toHaveAttribute('data-fits', 'over')
  await expect(raise).toHaveCount(0)
  await say(page, '200')
  // While nothing fits, a larger budget is the only thing offered.
  await expect(page.locator('.plan-steps').getByRole('button')).toHaveText([/^Raise to ₱/, 'Whole week'])
  await say(page, 'my son has an allergy')
  await expect(page.locator('.kucino-says')).toContainText('Allergic to which food?')
  await expect(page.locator('.plan-dishes')).toBeHidden()
  await expect(page.locator('.plan-shop')).toBeHidden()
  await say(page, 'allergic to peanuts, halal, 900')
  await expect(page.locator('.plan-talk')).toContainText('Kucino cannot check halal or kosher')
  await expect(page.locator('.face', { hasText: 'Kare' })).toHaveCount(0)
  await expect(page.locator('.face', { hasText: 'Pork' })).toHaveCount(0)
  await page.getByRole('button', { name: 'Start over' }).click()
  await expect(page.locator('.plan-start')).toBeVisible()
  await expect(page.locator('.brief')).toBeHidden()
  expect(await page.evaluate(() => localStorage.getItem('kucino-plan'))).toContain('"budget":null')
})
test('with the connection gone the last plan stays, marked as old, and comes back by itself', async ({
  page,
  context,
}) => {
  await page.goto('/#/plan')
  await say(page, '600 for 2, dinner')
  const till = (await sums(page)).till
  await context.setOffline(true)
  await say(page, '700')
  await expect(page.locator('.plan-note:not(:empty)')).toContainText(/Offline\. Plan from|No connection\./)
  expect((await sums(page)).till).toBe(till)
  await context.setOffline(false)
})
for (const [width, height] of [
  [320, 640],
  [390, 844],
  [834, 1112],
] as const)
  test(`the planner is accessible and stays inside a ${width}px screen, light and dark`, async ({ page }) => {
    await page.setViewportSize({ width, height })
    await page.goto('/#/plan')
    await say(page, '1500 for a family of 5, whole day')
    await expect(page.locator('.plan-steps').getByRole('button')).not.toHaveCount(0)
    await settled(page)
    for (const colorScheme of ['light', 'dark'] as const) {
      await page.emulateMedia({ colorScheme })
      expect(await fitsScreen(page)).toBe(true)
      expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([])
    }
    await page.locator('.say').first().click()
    await expect(page.getByRole('dialog')).toBeVisible()
    expect((await new AxeBuilder({ page }).include('dialog').analyze()).violations).toEqual([])
    await page.keyboard.press('Escape')
    await page.locator('.shop-row').first().click()
    expect((await new AxeBuilder({ page }).include('dialog').analyze()).violations).toEqual([])
    // Every control is big enough for a thumb.
    const small = await page
      .locator('.plan button:visible:enabled, .plan a:visible, dialog button:visible')
      .evaluateAll(
        (all) =>
          all
            .map((node) => node.getBoundingClientRect())
            .filter((box) => box.width < 43.5 || box.height < 43.5).length,
      )
    expect(small).toBe(0)
  })
