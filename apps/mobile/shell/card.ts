import { type Child, el } from '../ui.ts'

type Face = {
  /** Names the picture for the move between screens. */
  subject: string
  image: Child
  /** What stands behind a dish that has no photo of its own (home/face.ts). */
  behind?: HTMLImageElement | null | undefined
  /** What rises or falls in front of it (home/air.ts). */
  air?: Child
  /** The fill, taken from the photo itself. Without one the card is dark roast. */
  tone: string | undefined
  title: string
  note: Child
  /** Something small to see beside the name (marks.ts). */
  marks?: HTMLElement | null
}
/**
 * Where a picture stands before it dissolves into the card. With something behind it, only that
 * dissolves: the dish stands in front, whole and clear.
 */
export const melting = (image: Child, behind?: HTMLImageElement | null, air?: Child) =>
  behind
    ? el('span', 'melt box', behind, el('span', 'fade'), image, air)
    : el('span', 'melt box', image, el('span', 'fade'))
/** A photo that dissolves into its own colour, with the name set in that fill. */
export function photoCard<Card extends HTMLElement>(
  card: Card,
  { subject, image, behind, air, tone, title, note, marks }: Face,
) {
  const frame = melting(image, behind, air)
  frame.dataset.subject = subject
  if (tone) card.style.setProperty('--tone', tone)
  card.classList.add('photo-card')
  card.append(frame, el('strong', '', title), el('small', '', note))
  if (marks) card.append(marks)
  return card
}
