import { type Plan, PROVIDERS, type Provider } from '../../../packages/contracts/plan.ts'
import { button, el, fill, preference, sheet, stored, t } from '../ui.ts'
import { isRecord } from './checks.ts'
import { READER_KEY } from './wish.ts'

/** Who runs each model, by the names people know. Names of companies and products stay as they are. */
export const NAMES: Record<Provider, { company: string; model: string }> = {
  anthropic: { company: 'Anthropic', model: 'Claude' },
}
const isProvider = (value: unknown): value is Provider => PROVIDERS.some((one) => one === value)

/** The model this server offers to read typed messages with, if it is one this app can name. */
export function offerOf(plan: Plan | null): { provider: Provider; failed: boolean } | null {
  const raw: unknown = plan?.model
  if (!isRecord(raw) || !isProvider(raw.provider)) return null
  return { provider: raw.provider, failed: raw.failed === true }
}
/** The company this person said yes to, `no` after "Not now", and nothing while they were never asked. */
export function choice(): Provider | 'no' | null {
  const kept = stored(READER_KEY)
  return isProvider(kept) ? kept : kept === 'no' ? 'no' : null
}
export function allowed(): Provider | undefined {
  const kept = choice()
  return kept && kept !== 'no' ? kept : undefined
}
export const decide = (answer: Provider | 'no') => preference(READER_KEY, answer)
/** The words that open the question, wherever they are shown. */
export const letRead = (provider: Provider) =>
  fill(
    t(
      'Let {model} read what I type',
      'Hayaang basahin ni {model} ang tina-type ko',
      'Fai leggere a {model} ciò che scrivo',
    ),
    NAMES[provider],
  )

/**
 * Says who would get what, and asks. Nothing is sent to anyone until "Allow". Closing the
 * sheet any other way answers nothing, so the question can be asked again.
 */
export function askConsent(provider: Provider, done: (yes: boolean) => void) {
  const names = NAMES[provider]
  let answer: boolean | null = null
  const panel = sheet(
    fill(
      t(
        'Let {model} read what you type?',
        'Hayaang basahin ni {model} ang tina-type mo?',
        'Vuoi che {model} legga ciò che scrivi?',
      ),
      names,
    ),
    'plan-sheet',
    () => {
      if (answer !== null) done(answer)
    },
  )
  const close = (yes: boolean) => () => {
    answer = yes
    panel.close()
  }
  // Both answers sit side by side and look alike: neither is made to look like the right one.
  panel.body.append(
    el(
      'p',
      '',
      fill(
        t(
          'Your messages here would go to {company}, the maker of {model}, with Kucino’s list of foods. Nothing else is sent.',
          'Ipapadala ang mga mensahe mo rito sa {company}, ang gumawa ng {model}, kasama ang listahan ng pagkain ng Kucino. Wala nang iba pa.',
          'I tuoi messaggi qui andrebbero a {company}, che produce {model}, con l’elenco degli alimenti di Kucino. Nient’altro.',
        ),
        names,
      ),
    ),
    el(
      'p',
      'quiet',
      fill(
        t(
          '{company} may keep them for a time. You can stop this whenever you like.',
          'Maaaring itago ito ng {company} nang ilang panahon. Maaari mo itong ihinto kahit kailan.',
          '{company} può conservarli per un periodo. Puoi interrompere quando vuoi.',
        ),
        names,
      ),
    ),
    el(
      'div',
      'consent-choice',
      button('secondary', null, close(false), t('Not now', 'Hindi muna', 'Non ora')),
      button('secondary', null, close(true), t('Allow', 'Payagan', 'Consenti')),
    ),
  )
}
