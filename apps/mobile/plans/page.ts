/** What Kucino asks for after the first days: one picture, three reasons, a plan and one button. */

import { APPLE_TERMS } from '../../../packages/domain/legal.ts'
import { signInName } from '../account/names.ts'
import { framed } from '../gallery/framed.ts'
import type { Photo } from '../gallery/photos.ts'
import { CalendarHeart, Heart, Refresh } from '../icons.ts'
import { readingName } from '../legal/page.ts'
import { head } from '../shell/chrome.ts'
import { settingsName } from '../shell/me.ts'
import type { Page } from '../shell/page.ts'
import { button, el, fill, icon, link, t } from '../ui.ts'
import { choiceOf } from './choice.ts'
import { daysSaid } from './now.ts'
import type { Offer, Plans, View } from './view.ts'
import { dayOf, perTime, planName, troubleSaid } from './words.ts'

export type PlanPage = {
  plans: Plans
  /** Nothing where the picture has not reached this device yet. */
  photo: Pick<Photo, 'src' | 'width' | 'height' | 'focus'> | null
  /** The free days are over: the app goes no further from here. */
  over: boolean
  /** Free days left, today included. Nothing where no days are counted. */
  daysLeft: number | null
  signedIn: boolean
  /** In the iPhone app Apple's own agreement applies as well, and is one press away. */
  apple: boolean
  /** Only while days are left, or for somebody who has a plan. */
  back: HTMLElement | null
  home: () => void
}
const name = () => t('Kucino Premium', 'Kucino Premium', 'Kucino Premium')
const reason = (glyph: Parameters<typeof icon>[0], words: string) =>
  el('li', '', icon(glyph, 24), el('span', '', words))
const page = (address: string, words: string) => {
  const link = el('a', '', words)
  link.href = address
  return link
}
const said = (words: string, role: 'status' | 'alert' = 'status') => {
  const line = el('p', 'plan-said', words)
  line.setAttribute('role', role)
  return line
}

export function premiumPage(shown: PlanPage): Page {
  const { plans, photo, over, daysLeft, signedIn, apple, back, home } = shown
  let chosen: Offer['plan'] | null = null
  const body = el('div', 'plan-body')
  const again = () => button('secondary', null, plans.again, t('Try again', 'Subukan muli', 'Riprova'))
  const restore = () =>
    button('plain', null, plans.restore, t('Restore purchase', 'Ibalik ang binili', 'Ripristina acquisto'))

  /** Under the names Apple uses for them, beside the button to buy. Shown whatever the store answers. */
  const papers = () =>
    el(
      'div',
      'plan-links',
      page('#/legal/terms', t('Terms of Use', 'Mga Tuntunin ng Paggamit', 'Termini di utilizzo')),
      page('#/legal/privacy', t('Privacy Policy', 'Patakaran sa Privacy', 'Informativa sulla privacy')),
      apple &&
        link(
          APPLE_TERMS,
          t(
            'Apple’s Terms of Use (EULA)',
            'Mga Tuntunin ng Paggamit ng Apple (EULA)',
            'Condizioni d’uso di Apple (EULA)',
          ),
        ),
    )

  function sale(offers: readonly [Offer, ...Offer[]], view: Extract<View, { at: 'ready' | 'buying' }>) {
    const busy = view.at === 'buying'
    const now = offers.find(({ plan }) => plan === chosen) ?? offers[0]
    chosen = now.plan
    const terms = el('p', 'plan-terms')
    const tell = (offer: Offer) => {
      const renews = fill(
        t(
          '{price} {period}. Renews by itself until you cancel. Cancel any time in your store account.',
          '{price} {period}. Kusang nare-renew hanggang kanselahin mo. Puwedeng kanselahin anumang oras sa store account mo.',
          '{price} {period}. Si rinnova da solo finché non disdici. Disdici quando vuoi nel tuo account dello store.',
        ),
        { price: offer.price, period: perTime(offer) },
      )
      terms.replaceChildren(el('b', '', `${name()} · ${planName(offer)}`), ' ', renews)
    }
    tell(now)
    const choice = choiceOf(offers, chosen, (plan) => {
      chosen = plan
      const offer = offers.find((one) => one.plan === plan)
      if (offer) tell(offer)
    })
    choice.disabled = busy
    const go = button(
      'primary',
      null,
      () => chosen && plans.buy(chosen),
      busy
        ? t('One moment…', 'Sandali lang…', 'Un attimo…')
        : signedIn
          ? t('Continue', 'Magpatuloy', 'Continua')
          : t('Sign in and continue', 'Mag-sign in at magpatuloy', 'Accedi e continua'),
    )
    go.disabled = busy
    const why = view.at === 'ready' && view.why ? said(troubleSaid(view.why), 'alert') : null
    return [choice, why, go, terms, papers(), restore()]
  }
  function parts(view: View) {
    switch (view.at) {
      case 'loading': {
        const line = () => el('span', 'plan-line waits')
        const wait = el('div', 'plan-choice', line(), line())
        wait.setAttribute('role', 'status')
        wait.setAttribute('aria-label', t('Asking the store…', 'Tinatanong ang store…', 'Chiedo allo store…'))
        return [wait]
      }
      case 'ready':
      case 'buying':
        return sale(view.offers, view)
      case 'waiting':
        return [
          said(
            t(
              'Your purchase is waiting for approval. Kucino opens as soon as the store says yes.',
              'Naghihintay ng pahintulot ang binili mo. Magbubukas ang Kucino kapag pumayag na ang store.',
              'Il tuo acquisto aspetta un’approvazione. Kucino si apre appena lo store dà l’ok.',
            ),
          ),
          again(),
        ]
      case 'away':
        return [said(troubleSaid(view.why), 'alert'), again(), restore()]
      case 'unchecked':
        return [
          said(troubleSaid(view.why), 'alert'),
          button(
            'primary',
            null,
            plans.again,
            view.why === 'sign_in' ? signInName() : t('Try again', 'Subukan muli', 'Riprova'),
          ),
        ]
      case 'owned':
        return [
          said(
            fill(
              t(
                'You have Premium. {plan}, paid until {day}.',
                'May Premium ka na. {plan}, bayad hanggang {day}.',
                'Hai Premium. {plan}, pagato fino al {day}.',
              ),
              { plan: planName(view), day: dayOf(view.until) },
            ),
          ),
          button('primary', null, home, t('Start cooking', 'Simulan ang pagluto', 'Inizia a cucinare')),
          button('plain', null, plans.manage, t('Manage plan', 'Pamahalaan ang plan', 'Gestisci piano')),
        ]
      case 'web':
        return [
          said(
            t(
              'Plans are bought in the Kucino phone app. Then sign in here with the same email.',
              'Sa Kucino phone app binibili ang mga plan. Pagkatapos, mag-sign in dito gamit ang parehong email.',
              'I piani si comprano nell’app Kucino per telefono. Poi accedi qui con la stessa email.',
            ),
          ),
          signedIn
            ? again()
            : button(
                'primary',
                null,
                () => {
                  location.hash = '#/account/plan'
                },
                signInName(),
              ),
        ]
    }
  }
  const draw = () => {
    const view = plans.view()
    const selling = view.at === 'ready' || view.at === 'buying'
    body.replaceChildren(...parts(view).filter((part) => part !== null), ...(selling ? [] : [papers()]))
  }
  draw()
  const title = el(
    'h1',
    '',
    over
      ? t('Keep cooking with Kucino', 'Tuloy ang pagluluto sa Kucino', 'Continua a cucinare con Kucino')
      : name(),
  )
  title.tabIndex = -1
  const root = el(
    'main',
    'page premium',
    el(
      'div',
      'page-scroll',
      photo && el('div', 'plan-photo box', framed(photo)),
      el(
        'div',
        'plan-column',
        el('header', 'page-head', title),
        over
          ? el(
              'p',
              'plan-over',
              t(
                'Your free days are over. Kucino now needs a plan. Nothing is lost.',
                'Tapos na ang mga libreng araw mo. Kailangan na ng plan ang Kucino. Walang nawala.',
                'I tuoi giorni gratis sono finiti. Ora Kucino richiede un piano. Non hai perso nulla.',
              ),
            )
          : daysLeft !== null && el('p', 'plan-over', daysSaid(daysLeft)),
        el(
          'ul',
          'plan-reasons',
          reason(
            Heart,
            t(
              'Save as many dishes as you like',
              'Mag-save ng kahit gaano karaming putahe',
              'Salva tutti i piatti che vuoi',
            ),
          ),
          reason(
            CalendarHeart,
            t('Plan the whole week', 'Planuhin ang buong linggo', 'Pianifica tutta la settimana'),
          ),
          reason(
            Refresh,
            t(
              'Have it on all your devices',
              'Gamitin sa lahat ng device mo',
              'Trovali su tutti i tuoi dispositivi',
            ),
          ),
        ),
        body,
        el('nav', 'plan-links', page('#/settings', settingsName()), page('#/help', readingName('help'))),
      ),
    ),
    head(name()),
    back,
  )
  const stop = plans.watch(draw)
  return { root, title: `${name()} · Kucino`, dispose: stop }
}
