/** The buttons and pages a text names in “ ”, each with the words the app shows for it. */
import type { LegalDocument } from '../../../packages/contracts/legal.ts'
import { containsName, mayContainName } from '../facts/allergy.ts'
import { againName, copyName, dataName, eraseName, eraseNo, eraseYes } from '../settings/words.ts'
import { meName, settingsName } from '../shell/me.ts'
import { planName, plannerName } from '../shell/tabs.ts'
import { talkName } from '../voice/told.ts'
import { readingName } from './page.ts'

const NAMES: Readonly<Record<string, () => string>> = {
  Me: meName,
  Settings: settingsName,
  'Your data': dataName,
  'Download a copy': copyName,
  'Erase my data': eraseName,
  'Erase it': eraseYes,
  'Keep it': eraseNo,
  'Start again': againName,
  'AI Plan': planName,
  Planner: plannerName,
  Talk: talkName,
  Licences: () => readingName('licences'),
  Contains: containsName,
  'May contain': mayContainName,
}
/** In the order the text first names them. A name the app has no button for is left out. */
export function namesIn(doc: LegalDocument) {
  const lines = doc.sections.flatMap((part) => [
    ...part.paragraphs,
    ...(part.list ?? []),
    ...(part.after ?? []),
  ])
  const quoted = lines.flatMap((line) => line.match(/“[^”]*”/g) ?? []).map((name) => name.slice(1, -1))
  return [...new Set(quoted)].flatMap((english) => {
    const shown = NAMES[english]
    return shown ? [{ english, shown: shown() }] : []
  })
}
