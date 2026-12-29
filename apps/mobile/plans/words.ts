import { t, writing } from '../ui.ts'
import type { Offer, Trouble } from './view.ts'

export const planName = ({ plan }: Pick<Offer, 'plan'>) =>
  plan === 'yearly' ? t('Yearly', 'Taunan', 'Annuale') : t('Monthly', 'Buwanan', 'Mensile')
/** The day a plan renews or ends, as this language writes a day. */
export const dayOf = (at: number) =>
  new Intl.DateTimeFormat(writing, { day: 'numeric', month: 'long', year: 'numeric' }).format(at)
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
    case 'ended':
      return t(
        'That plan has ended. Choose one to go on.',
        'Tapos na ang plan na iyon. Pumili ng isa para magpatuloy.',
        'Quel piano è finito. Scegline uno per continuare.',
      )
    case 'invalid':
      return t(
        'This purchase cannot be used here.',
        'Hindi magagamit dito ang pagbiling ito.',
        'Questo acquisto non si può usare qui.',
      )
    case 'sign_in':
      return t(
        'Sign in to finish. Your purchase is not lost.',
        'Mag-sign in para matapos. Hindi nawala ang binili mo.',
        'Accedi per finire. Il tuo acquisto non è perso.',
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
