/** The plan page with its shop behind it. Fetched when the page is asked for, and closed with it. */
import { theDoor } from '../account/door.ts'
import type { Kitchen } from '../data.ts'
import type { Soon } from '../menu/dishes.ts'
import type { Page } from '../shell/page.ts'
import { premiumPage } from './page.ts'
import { seat } from './seat.ts'
import { standingNow } from './state.ts'
import { openShop } from './wire.ts'

type Actions = {
  back: HTMLElement
  /** Goes to a page, also when it is the address already there. */
  go: (address: string) => void
}
/** A dish that everybody may eat: no meat, no fish, no egg, no alcohol. Its third picture is the closest. */
const DISH = 'masala_dosa'
const pictureOf = (dishes: readonly Soon[]) => dishes.find(({ id }) => id === DISH)?.photos[2] ?? null

export function plansAt(kitchen: Kitchen, dishes: readonly Soon[], { back, go }: Actions): Page {
  const shop = openShop()
  const { daysLeft, go: may } = standingNow()
  const plans = seat(
    shop,
    () => theDoor().person?.id ?? null,
    () => go(SIGN_IN),
  )
  const page = premiumPage({
    plans,
    photo: pictureOf(dishes),
    ...{ over: may !== 'on', daysLeft, signedIn: !!theDoor().person },
    // Once the free days are over there is no page to go back to.
    back: may === 'on' ? back : null,
    home: () => go('#/'),
  })
  // Kucino opens as soon as the server knows of the plan, so it is asked at once.
  const stop = shop.watch(({ kind }) => {
    if (kind === 'owned') void kitchen.reconnect().catch(() => {})
  })
  shop.plans()
  return {
    ...page,
    dispose() {
      stop()
      page.dispose?.()
      shop.close()
    },
  }
}
/** Signing in on the way to a plan: it leads back here (account/steps.ts). */
export const SIGN_IN = '#/account/plan'
