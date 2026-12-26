/** Asks who took the chosen photos and whether they may be used, then uploads them one at a time. */
import { api, type Photo } from './api.ts'

const find = <T extends Element>(selector: string, type: { new (): T }) => {
  const node = document.querySelector(selector)
  if (!(node instanceof type)) throw new Error(`Missing ${selector}`)
  return node
}
const dialog = find('#details', HTMLDialogElement)
const form = find('#form', HTMLFormElement)
const licence = find('#licence', HTMLFieldSetElement)
const chosen = find('#chosen', HTMLUListElement)
const heading = find('#details-title', HTMLHeadingElement)
const problem = find('#problem', HTMLParagraphElement)
const save = find('#save', HTMLButtonElement)
const author = find('input[name=author]', HTMLInputElement)

type Job = { dish: string; name: string; files: File[]; replace?: string; done: (photos: Photo[]) => void }
let job: Job | null = null
let previews: string[] = []

const other = () => new FormData(form).get('whose') === 'other'
form.addEventListener('change', () => {
  licence.hidden = licence.disabled = !other()
})
find('#cancel', HTMLButtonElement).addEventListener('click', () => dialog.close())
dialog.addEventListener('close', () => {
  for (const url of previews) URL.revokeObjectURL(url)
  previews = []
})

export function askDetails(next: Job) {
  job = next
  form.reset()
  licence.hidden = licence.disabled = true
  problem.textContent = ''
  author.value = localStorage.getItem('console-author') ?? ''
  const count = next.files.length
  heading.textContent = next.replace ? `Replace a photo of ${next.name}` : `Add to ${next.name}`
  save.textContent = next.replace ? 'Replace photo' : count === 1 ? 'Add photo' : `Add ${count} photos`
  previews = next.files.map((file) => URL.createObjectURL(file))
  chosen.replaceChildren(
    ...previews.map((url, i) => {
      const image = document.createElement('img')
      image.src = url
      image.alt = next.files[i]?.name ?? ''
      const item = document.createElement('li')
      item.append(image)
      return item
    }),
  )
  dialog.showModal()
}

form.addEventListener('submit', async (event) => {
  event.preventDefault()
  const current = job
  if (!current || save.disabled) return
  const data = new FormData(form)
  const text = (name: string) => String(data.get(name) ?? '').trim()
  const credit: Record<string, string> = {
    author: text('author'),
    title: current.name,
    rights: 'yes',
    license: 'Own photo',
  }
  if (other()) Object.assign(credit, { license: text('license'), source: text('source') })
  if (current.replace) credit.replace = current.replace
  localStorage.setItem('console-author', text('author'))
  save.disabled = true
  problem.textContent = ''
  try {
    while (current.files[0]) {
      save.textContent = `Saving ${current.files.length} left`
      current.done(await api.add(current.dish, current.files[0], credit))
      // A finished file leaves the queue, so trying again only sends the rest.
      current.files.shift()
      chosen.firstElementChild?.remove()
    }
    dialog.close()
  } catch (error) {
    problem.textContent = error instanceof Error ? error.message : 'Something went wrong.'
    save.textContent = 'Try again'
  } finally {
    save.disabled = false
  }
})
