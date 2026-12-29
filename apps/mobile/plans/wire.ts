import {
  type Accepted,
  type Bought,
  type Order,
  readAccepted,
} from '../../../packages/contracts/shop-plain.ts'
import { request } from '../data.ts'
import { handler } from '../shell/native.ts'
import { say } from '../shell/phone.ts'
import { type Needs, Shop, type Wire } from './shop.ts'

/** The name of the channel, and of the event the apps answer with. */
const CHANNEL = 'shop'
const SIGNAL = 'kucino-shop'
/** How long the store may take to say what it offers. Its own sheets take as long as the person does. */
const PATIENCE = 12_000

/**
 * The way to the phone app's shop, or nothing in a browser. iOS gives the shop a handler of its
 * own; Android takes the order as text on the one private channel it opened for the page. Both
 * answer with an event on the window, which no frame inside the page can send.
 */
export function phoneWire(): Wire | null {
  const apple = handler(CHANNEL)
  const android = document.documentElement.dataset.phone === 'android'
  if (!apple && !android) return null
  return {
    send: (order: Order) => (apple ? apple(order) : say(JSON.stringify(order))),
    listen(hear) {
      const heard = (event: Event) => {
        if (event instanceof CustomEvent) hear(event.detail)
      }
      window.addEventListener(SIGNAL, heard)
      return () => window.removeEventListener(SIGNAL, heard)
    },
  }
}

/** The server looks at the proof for the person who is signed in. The page names nobody. */
async function accept(proof: Bought): Promise<Accepted> {
  const answer = readAccepted(await request<unknown>('shop/accept', 'POST', proof))
  if (!answer) throw new Error('The answer to a purchase was not as agreed')
  return answer
}

/** The shop of this device. The plan page calls this when it opens, and `close` when it goes. */
export function openShop(needs: Partial<Needs> = {}): Shop {
  return new Shop({
    wire: phoneWire(),
    accept,
    patience(giveUp) {
      const timer = window.setTimeout(giveUp, PATIENCE)
      return () => clearTimeout(timer)
    },
    ...needs,
  })
}
