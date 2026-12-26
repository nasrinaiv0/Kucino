// Capture the real application with a disposable, loopback-only API. No credentials,
// external services, source edits, uploads or production profile are involved.
import { strict as assert } from 'node:assert'
import { execFileSync } from 'node:child_process'
import { once } from 'node:events'
import { existsSync } from 'node:fs'
import { mkdir, writeFile } from 'node:fs/promises'
import { cpus, release } from 'node:os'
import { chromium, expect, type Page } from '@playwright/test'
import { app } from '../apps/api/server.ts'
import type { Scaled } from '../packages/contracts/cooking.ts'
import type { RecipeCard } from '../packages/contracts/scene.ts'
import { type Frame, frame, settled } from '../tests/e2e/projection.ts'

const git = (...args: string[]) => execFileSync('git', args, { encoding: 'utf8' }).trim()
const revision = git('rev-parse', 'HEAD')
const dirty = git('status', '--porcelain').length > 0
if (dirty && process.env.KUCINO_DRAFT !== '1')
  throw Error('Commit or use KUCINO_DRAFT=1 for exploratory output')
const dest = `artifacts/evidence/${dirty ? 'draft' : revision.slice(0, 8)}`
await mkdir(dest, { recursive: true })
const viewport = { width: 390, height: 844 }
const server = app({ db: ':memory:' })
server.listen(0, '127.0.0.1')
await once(server, 'listening')
const address = server.address()
assert(address && typeof address === 'object')
const site = `http://127.0.0.1:${address.port}`
const browser = await chromium
  .launch({
    executablePath:
      process.env.CHROMIUM ?? (existsSync('/usr/bin/chromium') ? '/usr/bin/chromium' : undefined),
    args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
  })
  .catch((e) => {
    server.close()
    throw e
  })

const options = { viewport, hasTouch: true, deviceScaleFactor: 1, colorScheme: 'light' as const }
const write = async (name: string, details: object) => {
  const document = {
    revision,
    dirty,
    generated: new Date().toISOString(),
    platform: process.platform,
    arch: process.arch,
    release: release(),
    cpu: cpus()[0]?.model,
    engine: browser.version(),
    renderer: 'ANGLE SwiftShader requested',
    options,
    ...details,
  }
  await writeFile(`${dest}/${name}.json`, `${JSON.stringify(document, null, 2)}\n`)
}
async function open(page: Page, id = 'adobo', quality = 'lite') {
  await page.goto(`${site}/?probe=1&quality=${quality}#/recipe/${id}`)
  const viewer = page.locator('.viewer')
  await expect(viewer).toHaveAttribute('data-state', 'ASSEMBLED', { timeout: 30000 })
  await expect(viewer).toHaveAttribute('data-probe', /"frames":/)
  await page.evaluate(() => document.fonts.ready)
  return viewer
}
async function capture(page: Page, name: string, viewerOnly = false) {
  const options = { path: `${dest}/${name}.jpg`, type: 'jpeg' as const, quality: 96 }
  if (viewerOnly) await page.locator('.viewer').screenshot(options)
  else await page.screenshot(options)
}
async function catalog() {
  const context = await browser.newContext({ ...options, reducedMotion: 'reduce' })
  const cards: RecipeCard[] = await (await context.request.get(`${site}/v1/recipes`)).json()
  const dishes = []
  let ingredients = 0
  for (const card of cards) {
    const page = await context.newPage()
    const expected: Scaled = await (
      await context.request.get(`${site}/v1/recipes/${card.id}/versions/${card.version}?locale=en`)
    ).json()
    const root = await open(page, card.id)
    await expect(page.locator('[data-line]')).toHaveCount(expected.lines.length)
    await capture(page, card.id)
    const assembled = await frame(page)
    await root.locator('.explode').click()
    const groups = []
    let count = 1
    const covered = new Set<number>()
    for (let i = 0; i < count; i++) {
      if (i) await root.locator('.next').click()
      const group = await settled(page, i)
      count = group.f.pages
      assert.equal(group.f.moveText, false)
      for (const label of group.labels) {
        const line = expected.lines[label.index]
        assert(line)
        assert(!covered.has(label.index))
        assert.equal(label.title, `${line.label} ${line.measurement}`)
        covered.add(label.index)
      }
      await capture(page, `${card.id}-group-${i + 1}`, true)
      groups.push(group)
    }
    assert.equal(covered.size, expected.lines.length)
    ingredients += covered.size
    await root.locator('.explode').click()
    await expect(root).toHaveAttribute('data-state', 'ASSEMBLED')
    const closed = await frame(page)
    assert.deepEqual(closed.projected, assembled.projected)
    assert.equal(closed.visible.length, 0)
    dishes.push({ id: card.id, version: card.version, assembled, groups, closed })
    console.log(card.id, covered.size, 'lines', groups.length, 'groups')
    await page.close()
    await write('catalog', {
      quality: 'lite',
      reducedMotion: true,
      ingredients,
      dishes,
      complete: dishes.length === cards.length,
    })
  }
  await context.close()
}

function series(frames: Pick<Frame, 'time' | 'dpr' | 'calls' | 'triangles'>[]) {
  const intervals = frames
    .slice(1)
    .map(({ time }, i) => Number((time - (frames[i]?.time ?? time)).toFixed(2)))
  const ordered = intervals.slice().sort((a, b) => a - b)
  const percentile = (n: number) => ordered[Math.ceil(ordered.length * n) - 1]
  const mean = intervals.reduce((sum, v) => sum + v, 0) / intervals.length
  const last = frames.at(-1)
  return {
    samples: intervals.length,
    meanMs: Number(mean.toFixed(2)),
    p50Ms: percentile(0.5),
    p95Ms: percentile(0.95),
    p99Ms: percentile(0.99),
    maxMs: ordered.at(-1),
    calls: last?.calls,
    triangles: last?.triangles,
    dpr: last?.dpr,
    intervals,
  }
}
async function orbit(page: Page) {
  const samples = await page.evaluate(async () => {
    const canvas = document.querySelector<HTMLCanvasElement>('canvas.turntable')
    const viewer = document.querySelector<HTMLElement>('.viewer')
    if (!canvas || !viewer) throw Error('No renderer')
    const results: Pick<Frame, 'time' | 'dpr' | 'calls' | 'triangles'>[] = []
    // Request one yaw step after each actual Three.js submission. Use the
    // browser's high-resolution clock. This is not display or GPU timing.
    await new Promise<void>((resolve, reject) => {
      const timeout = setTimeout(() => {
        observer.disconnect()
        reject(Error('Renderer timeout'))
      }, 90000)
      const draw = () => canvas.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight' }))
      const observer = new MutationObserver(() => {
        const { time, dpr, calls, triangles } = JSON.parse(viewer.dataset.probe ?? '{}')
        results.push({ time, dpr, calls, triangles })
        if (results.length < 60) draw()
        else {
          observer.disconnect()
          clearTimeout(timeout)
          resolve()
        }
      })
      observer.observe(viewer, { attributeFilter: ['data-probe'] })
      draw()
    })
    return results.slice(9)
  })
  return series(samples)
}
async function timing(quality: 'full' | 'lite') {
  const context = await browser.newContext({ ...options, reducedMotion: 'reduce' })
  const page = await context.newPage()
  const root = await open(page, 'adobo', quality)
  const backend = await root.locator('canvas.turntable').evaluate((el) => {
    const gl = (el as HTMLCanvasElement).getContext('webgl2')
    const info = gl?.getExtension('WEBGL_debug_renderer_info')
    return gl && info ? gl.getParameter(info.UNMASKED_RENDERER_WEBGL) : 'unreported'
  })
  const cdp = await context.newCDPSession(page)
  const sample = async () => {
    await cdp.send('HeapProfiler.collectGarbage')
    const usage = await cdp.send('Runtime.getHeapUsage')
    return {
      usedJsHeapBytes: usage.usedSize,
      buffersBytes: usage.backingStorageSize,
      renderer: (await frame(page)).memory,
    }
  }
  const before = await sample()
  const assembled = await orbit(page)
  const settledMemory = []
  let expanded: ReturnType<typeof series> | undefined
  for (let i = 0; i < 5; i++) {
    await root.locator('.explode').click()
    await settled(page, 0)
    if (i === 0) expanded = await orbit(page)
    await root.locator('.next').click()
    await settled(page, 1)
    await root.locator('.explode').click()
    await expect(root).toHaveAttribute('data-state', 'ASSEMBLED')
    settledMemory.push(await sample())
  }
  const f = await frame(page)
  await page.waitForTimeout(1250)
  const idleFrames = (await frame(page)).frames - f.frames
  await write(`timing-${quality}`, {
    backend,
    quality,
    recipe: page.url().split('#')[1],
    reducedMotion: true,
    measurement:
      'Intervals between renderer submissions. Forced collection between cycles. No device, GPU, energy or display measurements.',
    assembled,
    expanded,
    before,
    settledMemory,
    idleFrames,
    idleMs: 1250,
  })
  assert.equal(idleFrames, 0)
  console.log(quality, assembled.p50Ms, expanded?.p50Ms, 'ms median', idleFrames, 'idle frames')
  await context.close()
}

async function movie() {
  const context = await browser.newContext({
    ...options,
    reducedMotion: 'no-preference',
    recordVideo: { dir: dest, size: viewport },
  })
  const page = await context.newPage()
  const video = page.video()
  assert(video)
  const root = await open(page)
  const elapsed = () => page.evaluate(() => Math.round(performance.now()))
  const ready = await elapsed()
  await capture(page, 'assembled')
  await page.waitForTimeout(650)
  await page.mouse.move(272, 127)
  await page.mouse.down()
  await page.mouse.move(121, 152, { steps: 20 })
  await page.mouse.up()
  await page.waitForTimeout(1250)
  await root.locator('.reset').click()
  await page.waitForTimeout(750)
  const tap = await elapsed()
  await page.touchscreen.tap(195, 122)
  await settled(page, 0)
  const openAt = await elapsed()
  await page.waitForTimeout(650)
  await capture(page, 'deconstructed')
  await root.locator('button.label').first().click()
  await page.waitForTimeout(850)
  await root.locator('.next').click()
  await settled(page, 1)
  await page.waitForTimeout(1100)
  const close = await elapsed()
  await root.locator('.explode').click()
  await expect(root).toHaveAttribute('data-state', 'ASSEMBLED')
  const end = await elapsed()
  await page.waitForTimeout(900)
  await context.close()
  await video.saveAs(`${dest}/adobo.webm`)
  await video.delete()
  await write('recording', {
    ready,
    tap,
    openAt,
    close,
    end,
    units: 'ms since page navigation',
    quality: 'lite',
    reducedMotion: false,
  })
  console.log('Video', dest, ready, tap, openAt, close, end)
}
try {
  const selected = process.argv[2] ?? 'all'
  assert(['catalog', 'timing', 'video', 'all'].includes(selected))
  if (selected === 'all' || selected === 'catalog') await catalog()
  if (selected === 'all' || selected === 'timing') for (const q of ['lite', 'full'] as const) await timing(q)
  if (selected === 'all' || selected === 'video') await movie()
} finally {
  await browser.close()
  server.closeAllConnections()
  server.close()
}
