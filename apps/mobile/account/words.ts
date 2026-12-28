import { t } from '../ui.ts'
import type { Trouble } from './session.ts'

export const notNow = () => t('Not now', 'Hindi muna', 'Non ora')
export function troubleWords(why: Trouble) {
  switch (why) {
    case 'wrong':
      return t('That code is not right.', 'Hindi tama ang code na iyan.', 'Il codice non è giusto.')
    case 'old':
      return t(
        'That code is too old. Ask for a new one.',
        'Luma na ang code na iyan. Humingi ng bago.',
        'Il codice è scaduto. Chiedine uno nuovo.',
      )
    case 'soon':
      return t(
        'Too many tries. Wait a few minutes.',
        'Masyadong maraming subok. Maghintay ng ilang minuto.',
        'Troppi tentativi. Aspetta qualche minuto.',
      )
    case 'mail':
      return t(
        'The email could not be sent. Try again later.',
        'Hindi naipadala ang email. Subukan muli mamaya.',
        'L’email non è partita. Riprova più tardi.',
      )
    case 'address':
      return t('Check the email address.', 'Suriin ang email address.', 'Controlla l’indirizzo email.')
    case 'ended':
      return t(
        'You are no longer signed in. Sign in again.',
        'Hindi ka na naka-sign in. Mag-sign in muli.',
        'Non hai più l’accesso. Accedi di nuovo.',
      )
    case 'lost':
      return t(
        'No connection. Try again later.',
        'Walang koneksyon. Subukan muli mamaya.',
        'Nessuna connessione. Riprova più tardi.',
      )
    case 'away':
      return t(
        'Signing in does not work right now. You can go on as a guest.',
        'Hindi gumagana ang pag-sign in ngayon. Puwede kang magpatuloy bilang guest.',
        'Ora non è possibile accedere. Puoi continuare come ospite.',
      )
  }
}
