/** The owner's photo console: choose a dish, change its photos, update the app. */
import { api, type Dish, type Photo } from './api.ts'
import { askDetails } from './details.ts'
import { type Actions, drawGrid, enableDrop } from './grid.ts'

const find = <T extends Element>(selector: string, type: { new (): T }) => {
  const node = document.querySelector(selector)
  if (!(node instanceof type)) throw new Error(`Missing ${selector}`)
  return node
}
const rail = find('#dishes', HTMLElement)
const heading = find('#dish', HTMLHeadingElement)
const hint = find('#hint', HTMLParagraphElement)
const grid = find('#grid', HTMLOListElement)
const status = find('#status', HTMLParagraphElement)
const publish = find('#publish', HTMLButtonElement)
const picker = find('#picker', HTMLInputElement)
const toast = find('#toast', HTMLDivElement)

let dishes: Dish[] = []
let selected = location.hash.slice(1)
let replacing: string | undefined
let hide = 0
let undo = () => {}

const dish = () => dishes.find((each) => each.id === selected) ?? dishes[0]
const files = () => dish()?.photos.map((photo) => photo.file) ?? []

function say(message: string, problem = false) {
  status.textContent = message
  status.classList.toggle('problem', problem)
}
const fail = (error: unknown) => say(error instanceof Error ? error.message : 'Something went wrong.', true)

function update(id: string, photos: Photo[]) {
  dishes = dishes.map((each) => (each.id === id ? { ...each, photos } : each))
  publish.classList.add('dirty')
  say('Saved. Press Update app to show it.')
  draw()
}

async function arrange(next: string[]) {
  const current = dish()
  if (!current) return
  try {
    update(current.id, await api.arrange(current.id, next))
  } catch (error) {
    fail(error)
  }
}

function choose(list: File[], replace?: string) {
  // Closing the file chooser without picking is not a mistake.
  if (!list.length) return
  const current = dish()
  const images = list.filter((file) => file.type.startsWith('image/'))
  if (!current || !images.length) return say('Choose a JPEG, PNG or WebP photo.', true)
  askDetails({
    dish: current.id,
    name: current.name,
    files: replace ? images.slice(0, 1) : images,
    ...(replace ? { replace } : {}),
    done: (photos) => update(current.id, photos),
  })
}

function open(replace?: string) {
  replacing = replace
  picker.multiple = !replace
  picker.value = ''
  picker.click()
}

const actions: Actions = {
  arrange,
  pick: () => open(),
  replace: (file) => open(file),
  drop: (list) => choose(list),
  remove: async (file) => {
    const current = dish()
    if (!current) return
    const before = files()
    await arrange(before.filter((each) => each !== file))
    undo = async () => {
      toast.hidden = true
      try {
        update(current.id, await api.arrange(current.id, before))
      } catch (error) {
        fail(error)
      }
    }
    toast.firstElementChild?.replaceChildren('Photo removed')
    toast.hidden = false
    clearTimeout(hide)
    hide = window.setTimeout(() => {
      toast.hidden = true
    }, 8000)
  },
}

function draw() {
  const current = dish()
  if (!current) return
  rail.replaceChildren(
    ...dishes.map((each) => {
      const button = document.createElement('button')
      button.type = 'button'
      button.setAttribute('aria-current', String(each.id === current.id))
      const name = document.createElement('span')
      name.textContent = each.name
      const count = document.createElement('span')
      count.textContent = String(each.photos.length)
      button.append(name, count)
      button.addEventListener('click', () => {
        selected = each.id
        history.replaceState(null, '', `#${each.id}`)
        grid.replaceChildren()
        draw()
      })
      return button
    }),
  )
  heading.textContent = current.name
  hint.textContent = current.photos.length
    ? 'Drag to reorder. The first photo is shown first in the app.'
    : 'No photos yet. Add some, or drop them here.'
  drawGrid(grid, current, actions)
  grid.setAttribute('aria-busy', 'false')
}

picker.addEventListener('change', () => choose([...(picker.files ?? [])], replacing))
toast.querySelector('button')?.addEventListener('click', () => undo())
enableDrop(grid, files, () => actions)
publish.addEventListener('click', async () => {
  publish.disabled = true
  say('Updating the app…')
  try {
    await api.publish()
    publish.classList.remove('dirty')
    say('The app is up to date. Reload it to see the change.')
  } catch (error) {
    fail(error)
  } finally {
    publish.disabled = false
  }
})

grid.replaceChildren(
  ...Array.from({ length: 6 }, () => {
    const item = document.createElement('li')
    item.className = 'tile skeleton'
    return item
  }),
)
api.dishes().then((found) => {
  dishes = found
  draw()
}, fail)
