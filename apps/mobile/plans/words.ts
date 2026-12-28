import { t } from '../ui.ts'
import type { Offer, Trouble } from './view.ts'

export const planName = ({ plan }: Offer) =>
  plan === 'yearly' ? t('Yearly', 'Taunan', 'Annuale') : t('Monthly', 'Buwanan', 'Mensile')
export const perTime = ({ period }: Offer) =>
  period === 'year'
    ? t('every year', 'bawat taon', 'ogni anno')
    : t('every month', 'bawat buwan', 'ogni mese')

export function troubleSaid(why: Trouble) {
  switch (why) {
    case 'nothing':
      return t(
        'No purchase was found for this store account.',
        'Walang nahanap na binili sa store account na ito.',
        'Nessun acquisto trovato per questo account dello store.',
      )
    case 'taken':
      return t(
        'This purchase belongs to another Kucino account.',
        'Sa ibang Kucino account ang pagbiling ito.',
        'Questo acquisto appartiene a un altro account Kucino.',
      )
    case 'refused':
      return t(
        'The store did not take the payment. Nothing was bought.',
        'Hindi tinanggap ng store ang bayad. Walang nabili.',
        'Lo store non ha accettato il pagamento. Non hai comprato nulla.',
      )
    case 'unverified':
      return t(
        'Kucino could not check the purchase yet. It is not lost. Try again.',
        'Hindi pa masuri ng Kucino ang binili. Hindi ito nawala. Subukan muli.',
        'Kucino non ha ancora potuto controllare l’acquisto. Non è perso. Riprova.',
      )
    case 'busy':
    case 'unavailable':
      return t(
        'The store does not answer. Try again later.',
        'Hindi sumasagot ang store. Subukan muli mamaya.',
        'Lo store non risponde. Riprova più tardi.',
      )
  }
}
