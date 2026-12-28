/**
 * What the Android app says in its own words before the phone asks for the microphone, and the
 * one note that it was said. Android's own question gives no reason, so Kucino gives it first.
 */
import { t } from '../ui.ts'

export const TOLD = 'kucino-voice-told'
export const talkName = () => t('Talk', 'Kausapin', 'Parla')
export const listeningTold = () =>
  t(
    'Kucino listens only while “Talk” is on. No sound leaves your phone.',
    'Nakikinig lang ang Kucino habang naka-on ang “Kausapin”. Walang tunog na lumalabas sa phone mo.',
    'Kucino ascolta solo mentre “Parla” è attivo. Nessun suono lascia il telefono.',
  )
/** Only the Android app is asked, and only until it has been said once on this device. */
export function mustTell() {
  if (!window.KucinoVoice) return false
  try {
    return localStorage.getItem(TOLD) === null
  } catch {
    return true
  }
}
export function told() {
  try {
    localStorage.setItem(TOLD, '1')
  } catch {
    /* Nothing can be kept here, so it is said again at the next visit. */
  }
}
