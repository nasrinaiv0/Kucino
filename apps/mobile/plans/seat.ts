/**
 * Between the shop (shop.ts) and the page that shows it (page.ts): what each state of buying looks
 * like, and what a press on the page does. No text and no price is made here.
 */
import type { Shop, ShopState, Why } from './shop.ts'
import type { Offer, Plans, Trouble, View } from './view.ts'

type Offers = readonly [Offer, ...Offer[]]
const some = (offers: readonly Offer[]): Offers | null => {
  const [first, ...rest] = offers
  return first ? [first, ...rest] : null
}
export function troubleOf(why: Why): Trouble {
  switch (why) {
    case 'nothing':
    case 'busy':
    case 'refused':
      return why
    case 'shop_taken':
    case 'shop_other_person':
      return 'taken'
    case 'shop_expired':
    case 'shop_revoked':
      return 'ended'
    case 'away':
    case 'unverified':
      return 'unverified'
    case 'sign_in':
      return 'sign_in'
    case 'unavailable':
    case 'shop_unavailable':
      return 'unavailable'
    default:
      // Forged, of another app, or a trial purchase where only real ones count: said as "not accepted".
      return 'invalid'
  }
}
export function viewOf(state: ShopState): View {
  switch (state.kind) {
    case 'absent':
      return { at: 'web' }
    case 'closed':
    case 'asking':
      return { at: 'loading' }
    case 'silent':
      return { at: 'away', why: 'unavailable' }
    case 'waiting':
      return { at: 'waiting' }
    case 'owned':
      return { at: 'owned', plan: state.plan, until: state.until }
    case 'offers': {
      const offers = some(state.offers)
      return offers ? { at: 'ready', offers } : { at: 'away', why: 'unavailable' }
    }
    case 'buying':
    case 'restoring':
    case 'checking': {
      const offers = some(state.offers)
      return offers ? { at: 'buying', offers } : { at: 'loading' }
    }
    case 'refused': {
      const why = troubleOf(state.why)
      const offers = some(state.offers)
      // Paid, and only not looked at yet: it is brought again, never bought a second time.
      if (state.again) return { at: 'unchecked', why }
      return offers ? { at: 'ready', offers, why } : { at: 'away', why }
    }
  }
}
export function seat(shop: Shop, person: () => string | null, signIn: () => void): Plans {
  return {
    view: () => viewOf(shop.state),
    watch: (changed) => shop.watch(changed),
    buy(plan) {
      const who = person()
      if (who) shop.buy(plan, who)
      else signIn()
    },
    // What the store gives back is written down for somebody, so that somebody signs in first.
    restore: () => (person() ? shop.restore() : signIn()),
    again() {
      const { state } = shop
      if (state.kind !== 'refused' || !state.again) return shop.plans()
      if (state.why === 'sign_in' && !person()) return signIn()
      shop.again()
    },
    manage: () => shop.manage(),
  }
}
