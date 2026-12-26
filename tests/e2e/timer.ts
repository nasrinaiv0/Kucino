import type { Locator } from '@playwright/test'

/** Sets a timer of the cook's own in an open cooking guide, such as "5" minutes or "0:45". */
export async function setTimer(guide: Locator, time: string) {
  await guide.getByRole('button', { name: 'Timer', exact: true }).click()
  await guide.getByRole('textbox', { name: 'Minutes' }).fill(time)
  await guide.getByRole('button', { name: 'Start timer', exact: true }).click()
}
