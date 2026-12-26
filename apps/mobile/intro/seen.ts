/** Whether this device has already been welcomed. One flag, kept on the device. */
export const SEEN = 'kucino-intro-seen'
type Keep = Pick<Storage, 'getItem' | 'setItem'>
const device = (): Keep => localStorage

/**
 * True only on a device that can remember and has nothing remembered. Where storage is
 * closed, as in some private windows, the welcome would come back at every start, so there
 * it is left for the person to ask for in the options.
 */
export function unseen(keep: () => Keep = device) {
  try {
    return keep().getItem(SEEN) === null
  } catch {
    return false
  }
}
export function remember(keep: () => Keep = device) {
  try {
    keep().setItem(SEEN, '1')
  } catch {
    /* Nothing can be kept here, and `unseen` already answers no. */
  }
}
/** A run that measures the 3D viewer (`?probe`) is not a visit, and must not be covered. */
export const diagnostic = (search: string) => new URLSearchParams(search).has('probe')
