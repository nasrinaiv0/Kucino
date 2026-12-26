import { fill, t } from '../ui.ts'

/** The credit of a picture made by an image model. */
export const madeByAI = () =>
  t('AI image made for Kucino', 'Larawang gawa ng AI para sa Kucino', 'Immagine creata con l’IA per Kucino')
/** Names one picture among the others of its dish, for someone who cannot see it. */
export const enlargeName = (n: number, total: number, dish: string) =>
  fill(
    t(
      'Enlarge photo {n} / {total}, {dish}',
      'Palakihin ang larawan {n} / {total}, {dish}',
      'Ingrandisci foto {n} / {total}, {dish}',
    ),
    { n, total, dish },
  )
