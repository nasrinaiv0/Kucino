/** One dish's photos: reorder by dragging or with the arrows, replace, remove. */
import { ChevronLeft, ChevronRight, createElement, ImagePlus, RefreshCw, Trash2 } from 'lucide'
import type { Dish, Photo } from './api.ts'

export type Actions = {
  arrange: (files: string[]) => void
  remove: (file: string) => void
  replace: (file: string) => void
  pick: () => void
  drop: (files: File[]) => void
}

const icon = (node: Parameters<typeof createElement>[0]) => {
  const made = createElement(node)
  made.setAttribute('aria-hidden', 'true')
  return made
}
function tool(label: string, node: Parameters<typeof createElement>[0], run: () => void) {
  const made = document.createElement('button')
  made.type = 'button'
  made.title = label
  made.setAttribute('aria-label', label)
  made.append(icon(node))
  made.addEventListener('click', run)
  return made
}
export function moved(files: string[], file: string, to: number) {
  const next = files.filter((each) => each !== file)
  next.splice(Math.max(0, Math.min(to, next.length)), 0, file)
  return next
}

function tile(photo: Photo, index: number, files: string[], dish: Dish, actions: Actions) {
  const item = document.createElement('li')
  item.className = 'tile'
  item.dataset.file = photo.file
  item.draggable = true
  const figure = document.createElement('figure')
  const image = document.createElement('img')
  image.src = `/photos/${photo.thumb}`
  image.alt = `${dish.name}, photo ${index + 1}`
  image.draggable = false
  const caption = document.createElement('figcaption')
  caption.textContent = `${index + 1}. ${photo.author} (${photo.license})`
  figure.append(image, caption)
  const tools = document.createElement('div')
  tools.className = 'tools'
  const earlier = tool('Move earlier', ChevronLeft, () =>
    actions.arrange(moved(files, photo.file, index - 1)),
  )
  const later = tool('Move later', ChevronRight, () => actions.arrange(moved(files, photo.file, index + 1)))
  earlier.disabled = index === 0
  later.disabled = index === files.length - 1
  tools.append(
    earlier,
    later,
    tool('Replace', RefreshCw, () => actions.replace(photo.file)),
    tool('Remove', Trash2, () => actions.remove(photo.file)),
  )
  item.append(figure, tools)
  return item
}

function addTile(actions: Actions) {
  const item = document.createElement('li')
  item.className = 'add'
  const button = document.createElement('button')
  button.type = 'button'
  button.append(icon(ImagePlus), 'Add photos')
  button.addEventListener('click', actions.pick)
  item.append(button)
  return item
}

/** Redraws the grid and lets each photo glide from where it was. */
export function drawGrid(grid: HTMLElement, dish: Dish, actions: Actions) {
  const before = new Map<string, DOMRect>()
  for (const item of grid.querySelectorAll<HTMLElement>('.tile'))
    before.set(item.dataset.file ?? '', item.getBoundingClientRect())
  const files = dish.photos.map((photo) => photo.file)
  grid.replaceChildren(...dish.photos.map((p, i) => tile(p, i, files, dish, actions)), addTile(actions))
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return
  for (const item of grid.querySelectorAll<HTMLElement>('.tile')) {
    const from = before.get(item.dataset.file ?? '')
    if (!from) continue
    const to = item.getBoundingClientRect()
    if (from.x === to.x && from.y === to.y) continue
    item.animate(
      [{ transform: `translate(${from.x - to.x}px, ${from.y - to.y}px)` }, { transform: 'none' }],
      { duration: 340, easing: 'cubic-bezier(0.16, 1, 0.3, 1)' },
    )
  }
}

/** Dragging a tile reorders; dragging files from the computer adds them. */
export function enableDrop(grid: HTMLElement, files: () => string[], actions: () => Actions) {
  let dragged: string | null = null
  const tileAt = (event: DragEvent) =>
    event.target instanceof Element ? event.target.closest<HTMLElement>('.tile') : null
  grid.addEventListener('dragstart', (event) => {
    const item = tileAt(event)
    dragged = item?.dataset.file ?? null
    item?.classList.add('dragged')
  })
  grid.addEventListener('dragend', () => {
    dragged = null
    for (const item of grid.querySelectorAll('.dragged')) item.classList.remove('dragged')
  })
  grid.addEventListener('dragover', (event) => {
    event.preventDefault()
    grid.classList.toggle('over', !dragged)
  })
  grid.addEventListener('dragleave', () => grid.classList.remove('over'))
  grid.addEventListener('drop', (event) => {
    event.preventDefault()
    grid.classList.remove('over')
    const dropped = [...(event.dataTransfer?.files ?? [])]
    if (!dragged) {
      if (dropped.length) actions().drop(dropped)
      return
    }
    const target = tileAt(event)?.dataset.file
    if (target && target !== dragged) actions().arrange(moved(files(), dragged, files().indexOf(target)))
  })
}
