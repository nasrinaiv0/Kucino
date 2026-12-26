import { say } from './phone.ts'

/** What moves by one step: another tab, a switch, a choice in a row, a number up or down. */
const STEPS =
  '.tab-link:not([aria-current]), [aria-pressed], [role=switch], input[type=checkbox], input[type=radio], .stepper button'
/** What sends something off. */
const SENDS = '.send'

/**
 * A small knock in the hand where a native control would give one. It listens in one place, so
 * no screen has to know about it, and in a browser nobody answers.
 */
export function feel() {
  // Capture, because some controls are taken off the page by their own click.
  document.addEventListener(
    'click',
    ({ target }) => {
      if (!(target instanceof Element)) return
      if (target.closest(SENDS)) say('touch:tap')
      else if (target.closest(STEPS)) say('touch:tick')
    },
    true,
  )
}
