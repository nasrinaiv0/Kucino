/** The two short sheets of the settings: the meat in pork dishes, and what the voice does. */
import { offersMeat } from '../diet/choice.ts'
import { valueName } from '../explore/labels.ts'
import { chosenMeat, rememberMeat } from '../meats/choice.ts'
import { MEATS } from '../meats/family.ts'
import { meatPicker } from '../meats/swap.ts'
import { el, motion, sheet, t } from '../ui.ts'
import { listens } from '../voice/driver.ts'

export const meatName = () =>
  t('Meat in pork dishes', 'Karne sa putaheng baboy', 'Carne nei piatti di maiale')
/** The meat a pork dish is cooked with now. Without pork it is the first one left, as on every page. */
export function meatNow() {
  const meat = chosenMeat() ?? MEATS.find((one) => offersMeat(one))
  return meat ? valueName(meat) : ''
}
/** As long as a choice is seen pressed before its sheet closes, as after "How you eat". */
const SEEN = 220
/**
 * The picker the settings always had, now behind its row. A choice counts at once, and the
 * sheet closes by itself a moment later: left open, it looked as if something were still to do.
 */
export function meatSheet(changed: () => void) {
  const panel = sheet(meatName(), 'set-sheet')
  panel.body.append(
    meatPicker((meat) => {
      rememberMeat(meat)
      changed()
      setTimeout(() => panel.close(), motion() ? SEEN : 0)
    }),
  )
}
export const voiceName = () => t('Voice while cooking', 'Boses habang nagluluto', 'Voce mentre cucini')
/**
 * What the voice does, as the code has it (voice/driver.ts, voice/controls.ts, apps/native):
 * reading uses a voice of the device and is not offered where there is none. Only the phone
 * apps listen, on the device, after "Talk" and until it is pressed again or the recipe is
 * closed. A browser is never given the microphone, so it is told that and nothing about "Talk".
 */
export function voiceSheet() {
  const { body } = sheet(voiceName(), 'set-sheet')
  const reads = t(
    'While you cook, press Listen and Kucino reads the step aloud. It uses a voice of this device, where there is one for your language.',
    'Habang nagluluto, pindutin ang Pakinggan at babasahin ng Kucino ang hakbang. Boses ng device na ito ang gamit, kung mayroon para sa wika mo.',
    'Mentre cucini, premi Ascolta e Kucino legge il passaggio ad alta voce. Usa una voce di questo dispositivo, se ce n’è una per la tua lingua.',
  )
  const lines = listens()
    ? [
        reads,
        t(
          'In the phone apps you can also press Talk. Only then does Kucino listen, and what it hears stays on your phone.',
          'Sa mga app sa telepono, puwede mo ring pindutin ang Kausapin. Saka lang makikinig ang Kucino, at nananatili sa telepono mo ang naririnig nito.',
          'Nelle app per telefono puoi anche premere Parla. Solo allora Kucino ascolta, e ciò che sente resta sul tuo telefono.',
        ),
        t(
          'To stop it, press Talk again or close the steps. It never starts by itself.',
          'Para ihinto, pindutin muli ang Kausapin o isara ang mga hakbang. Hindi ito kusang nagsisimula.',
          'Per fermarlo, premi di nuovo Parla o chiudi i passaggi. Non parte mai da solo.',
        ),
      ]
    : [
        reads,
        t(
          'In a web browser Kucino cannot listen at all.',
          'Sa web browser, hindi talaga makakapakinig ang Kucino.',
          'In un browser Kucino non può ascoltare affatto.',
        ),
      ]
  body.append(...lines.map((line) => el('p', '', line)))
}
