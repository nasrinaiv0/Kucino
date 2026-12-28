/**
 * Makes the copy that "Download a copy" hands over. It is not part of what the app needs to
 * open: it is fetched behind it and kept (tools/build.ts), so it works without a connection too.
 */
import type { Kitchen } from '../data.ts'
import { announce, t } from '../ui.ts'
import { copyName } from './copy.ts'
import { copyPage, copyPlain } from './readable.ts'
import { handOver } from './save.ts'
import { releaseText } from './version.ts'

/** Everything this browser keeps under Kucino's name, as it is kept. */
function keptHere() {
  const kept: Record<string, string> = {}
  try {
    for (let at = 0; at < localStorage.length; at++) {
      const key = localStorage.key(at)
      if (key?.startsWith('kucino-')) kept[key] = localStorage.getItem(key) ?? ''
    }
  } catch {
    /* Storage is closed to the page, so nothing is kept in it. */
  }
  return kept
}
export async function copy(kitchen: Kitchen) {
  const made = new Date()
  // Said at once: the server is given a few seconds, and nothing else on the page would move.
  announce(t('Making your copy…', 'Ginagawa ang kopya mo…', 'Preparo la tua copia…'))
  const [server, offline] = await Promise.all([kitchen.held(), kitchen.keptOffline()])
  const parts = { kept: keptHere(), offline, server, made, release: releaseText() }
  // Dishes by the name they have in English, like the rest of the file.
  const named = (id: string) => kitchen.every.find((card) => card.id === id)?.title.en ?? id
  const how = await handOver(copyName(made), copyPage(parts, named), copyPlain(parts, named))
  if (how === 'left') return
  if (!server)
    announce(
      t(
        'Kucino’s server could not be reached. The copy holds what is on this device.',
        'Hindi naabot ang server ng Kucino. Ang nasa device lang ang laman ng kopya.',
        'Il server di Kucino non era raggiungibile. La copia contiene ciò che è su questo dispositivo.',
      ),
    )
  // Where a browser puts the file is its own business, so only what is known is said.
  else if (how === 'saved') announce(t('Download started', 'Nagsimula ang download', 'Download avviato'))
}
