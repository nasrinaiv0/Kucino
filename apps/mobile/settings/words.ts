/**
 * The words of "Your data", of erasing and of the copy, as the settings show them. The pages
 * that tell how to erase name the same ones (legal/names.ts), so the two cannot differ.
 */
import { t } from '../ui.ts'

export const dataName = () => t('Your data', 'Ang datos mo', 'I tuoi dati')
export const copyName = () => t('Download a copy', 'I-download ang kopya', 'Scarica una copia')
export const eraseName = () => t('Erase my data', 'Burahin ang datos ko', 'Cancella i miei dati')
export const eraseYes = () => t('Erase it', 'Burahin', 'Cancella')
export const eraseNo = () => t('Keep it', 'Panatilihin', 'Tienili')
export const againName = () => t('Start again', 'Magsimula muli', 'Ricomincia')

/** Without a connection the app has nothing to show. Said in the sheet, and again where it would open. */
export const opensOnline = () =>
  t(
    'Kucino opens again once there is a connection.',
    'Magbubukas muli ang Kucino kapag may koneksyon.',
    'Kucino si riapre appena c’è una connessione.',
  )
/** The page "Your data". */
export const DATA = '#/settings/data'
