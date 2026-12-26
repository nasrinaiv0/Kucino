/** One full screen. Its root is replaced as a whole when the address changes. */
export type Page = {
  root: HTMLElement
  title: string
  /** Runs once the page is on screen and has a size. */
  attached?: () => void
  /** Re-reads saved recipes, sessions and connectivity after they change. */
  refresh?: () => void
  dispose?: () => void
}
