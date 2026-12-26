import { type Child, el } from '../ui.ts'

type Face = {
  /** Names the picture for the move between screens. */
  subject: string
  image: Child
  /** The fill, taken from the photo itself. Without one the card is dark roast. */
  tone: string | undefined
  title: string
  note: Child
  /** Something small to see beside the name (marks.ts). */
  marks?: HTMLElement | null
}
/** A photo that dissolves into its own colour, with the name set in that fill. */
export function photoCard<Card extends HTMLElement>(
  card: Card,
  { subject, image, tone, title, note, marks }: Face,
) {
  const frame = el('span', 'melt box', image, el('span', 'fade'))
  frame.dataset.subject = subject
  if (tone) card.style.setProperty('--tone', tone)
  card.classList.add('photo-card')
  card.append(frame, el('strong', '', title), el('small', '', note))
  if (marks) card.append(marks)
  return card
}
