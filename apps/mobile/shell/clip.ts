import { el } from '../ui.ts'

/**
 * Puts a text on the clipboard and says whether it got there. Where the browser does not let a
 * page write to it, the older way is tried from a field that is on the page for a moment. `host`
 * is where that field goes: inside an open sheet nothing outside it can be selected.
 */
export async function clip(text: string, host: HTMLElement = document.body) {
  try {
    await navigator.clipboard.writeText(text)
    return true
  } catch {
    const field = el('textarea', 'sr')
    field.value = text
    field.readOnly = true
    field.setAttribute('aria-hidden', 'true')
    host.append(field)
    field.select()
    try {
      return document.execCommand('copy')
    } catch {
      return false
    } finally {
      field.remove()
    }
  }
}
