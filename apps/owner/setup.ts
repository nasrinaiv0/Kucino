/**
 * The set-up code: twelve letters and digits that the database gives once
 * (`select private.owner_new(…)`), asked only when the owner sits down for the first time or with
 * a new phone. It is kept in this page's memory until the set-up is over, and nowhere else: a
 * page that is loaded again begins at the sign-in.
 */
let held = ''

/** As it is written while typing: capitals, in fours. What is no letter or digit is left out. */
export function shaped(typed: string): string {
  const plain = typed
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .slice(0, 12)
  return (plain.match(/.{1,4}/g) ?? []).join('-')
}
/** Whether it can be a set-up code at all. Whether it is the right one, only the database says. */
export const whole = (typed: string) => shaped(typed).length === 14

export function keep(code: string) {
  held = code
}
/** What goes with a call of the set-up: the code, or nothing once the owner has sat down. */
export const carried = (): { setup?: string } => (held ? { setup: held } : {})
