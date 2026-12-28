/**
 * Hands a person the copy of their data: a page that opens by a tap. A browser saves it as a
 * file. The phone apps show the site in a web view that cannot save files, so there it is
 * shared, and where that cannot be done either it is shown as text, with a button that copies it.
 */
import { Copy } from '../icons.ts'
import { clip } from '../shell/clip.ts'
import { bridge } from '../shell/phone.ts'
import { action, announce, el, sheet, t } from '../ui.ts'

/** Inside the iPhone or the Android app. */
const inApp = () => bridge('shell') !== null || document.documentElement.dataset.phone === 'android'

function download(file: File) {
  const link = el('a')
  link.href = URL.createObjectURL(file)
  link.download = file.name
  link.hidden = true
  document.body.append(link)
  link.click()
  link.remove()
  // The browser has taken the file by the time the page is next idle.
  setTimeout(() => URL.revokeObjectURL(link.href), 60_000)
}
function show(name: string, text: string) {
  const panel = sheet(t('Your copy', 'Ang kopya mo', 'La tua copia'), 'set-sheet copy-sheet')
  const shown = el('pre', 'copy-text', text)
  shown.tabIndex = 0
  shown.setAttribute('aria-label', name)
  const copied = () => announce(t('Copied', 'Nakopya', 'Copiato'))
  const failed = () => announce(t('Could not copy', 'Hindi nakopya', 'Copia non riuscita'))
  panel.body.append(
    el(
      'p',
      'quiet',
      t(
        'This device cannot save a file from here. Copy the text and keep it where you like.',
        'Hindi makapag-save ng file ang device mula rito. Kopyahin ang teksto at itago kung saan mo gusto.',
        'Questo dispositivo non può salvare un file da qui. Copia il testo e conservalo dove vuoi.',
      ),
    ),
    action(
      t('Copy', 'Kopyahin', 'Copia'),
      Copy,
      () => void clip(text, panel.body).then((done) => (done ? copied() : failed())),
    ),
    shown,
  )
}
/** Says how the copy was handed over, so the page can tell the person. */
export async function handOver(
  name: string,
  page: string,
  plain: string,
): Promise<'saved' | 'shared' | 'shown' | 'left'> {
  const file = new File([page], name, { type: 'text/html' })
  if (!inApp()) {
    download(file)
    return 'saved'
  }
  try {
    if (navigator.canShare?.({ files: [file] })) {
      await navigator.share({ files: [file], title: name })
      return 'shared'
    }
  } catch (error) {
    // The person closed the share sheet: nothing more is wanted.
    if (error instanceof DOMException && error.name === 'AbortError') return 'left'
  }
  show(name, plain)
  return 'shown'
}
