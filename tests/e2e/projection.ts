import { expect, type Page } from '@playwright/test'
import type { Rect } from '../../apps/mobile/viewer/space.ts'

export type Frame = {
  page: number
  pages: number
  progress: number
  projected: Rect[]
  visible: number[]
  slots: number[]
  labels: Rect[]
  rails: Rect[]
  moveText: boolean
  failed: number[]
  frames: number
  time: number
  triangles: number
  calls: number
  dpr: number
  memory: { geometries: number; textures: number }
}
export async function frame(page: Page): Promise<Frame> {
  return page.locator('.viewer').evaluate((root) => JSON.parse(root.dataset.probe ?? '{}'))
}
export async function settled(page: Page, index?: number) {
  const root = page.locator('.viewer')
  await expect(root).toHaveAttribute('data-state', 'DECONSTRUCTED', { timeout: 25_000 })
  await expect
    .poll(
      async () => {
        const f = await frame(page)
        if (!f.slots || f.progress !== 1 || (index !== undefined && index !== f.page)) return 'loading'
        return {
          missing: f.failed,
          slots: f.slots.filter((i) => !f.visible.includes(i)),
          extra: f.projected.length - 1 - f.slots.length,
        }
      },
      { timeout: 20_000 },
    )
    .toEqual({ missing: [], slots: [], extra: 0 })
  // Use actual DOM bounds and decoded geometry, independently of the layout code.
  const report = await root.evaluate((element) => {
    const f: Frame = JSON.parse(element.dataset.probe ?? '{}')
    const bounds = element.getBoundingClientRect()
    const rect = (node: Element) => {
      const b = node.getBoundingClientRect()
      return { x: b.x - bounds.x, y: b.y - bounds.y, w: b.width, h: b.height }
    }
    const controls = [...element.querySelectorAll<HTMLButtonElement>('button')].filter(
      (button) => button.getClientRects().length,
    )
    const labels = controls.filter((b) => b.matches('.label'))
    const boxes = [...f.projected, ...controls.map(rect)]
    const errors: string[] = []
    for (const [i, a] of boxes.entries()) {
      if (
        ![a.w, a.h, a.x, a.y].every(Number.isFinite) ||
        a.w <= 0 ||
        a.h <= 0 ||
        a.x < -0.6 ||
        a.y < -0.6 ||
        a.x + a.w > bounds.width + 0.6 ||
        a.y + a.h > bounds.height + 0.6
      )
        errors.push(`outside ${i}`)
      for (const [j, b] of boxes.entries()) {
        if (j <= i) continue
        const dx = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x)
        const dy = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y)
        if (dx > 0.3 && dy > 0.3) errors.push(`collision ${i}/${j}`)
      }
    }
    for (const b of controls) {
      if (b.offsetWidth < 44 || b.offsetHeight < 44) errors.push(`target ${b.getAttribute('aria-label')}`)
    }
    for (const b of labels) {
      if (b.scrollWidth > b.clientWidth + 1 || b.scrollHeight > b.clientHeight + 1)
        errors.push(`clipped ${b.textContent}`)
      if (getComputedStyle(b).transform !== 'none') {
        const m = new DOMMatrix(getComputedStyle(b).transform)
        if (m.b || m.c || m.a < 0 || m.d < 0) errors.push(`rotated ${b.textContent}`)
      }
    }
    const text = document.querySelector('article')?.getBoundingClientRect()
    // Under the dish, or beside it on a phone that lies on its side.
    if (
      !text ||
      (text.top < bounds.bottom - 0.5 && text.left < bounds.right - 0.5 && text.right > bounds.left + 0.5)
    )
      errors.push('recipe boundary')
    return {
      f,
      labels: labels.map((b) => ({
        index: Number(b.dataset.index),
        title: [...b.children].map((n) => n.textContent).join(' '),
        bounds: rect(b),
      })),
      controls: controls.filter((b) => !b.matches('.label')).map(rect),
      errors,
    }
  })
  expect(report.errors, JSON.stringify(report)).toEqual([])
  expect(report.labels.map((l) => l.index)).toEqual(report.f.moveText ? [] : report.f.slots)
  return report
}
