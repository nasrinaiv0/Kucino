/**
 * The everyday words a row of the settings is also found by: what a person types when they do
 * not know what the row is called, as "delete" for "Your data". Nobody sees or hears them; the
 * line a screen reader speaks is another one (row.ts). Each list is in the language in use and
 * in English as well, because many people type the English word whatever the app speaks.
 */
import { ALLERGENS } from '../../../packages/contracts/nutrition.ts'
import { allergenWord } from '../facts/allergy.ts'
import { TONGUES } from '../shell/tongues.ts'
import { t } from '../ui.ts'

const both = (english: string, here: string) => (here === english ? english : `${here} ${english}`)

export const WORDS = {
  eat: () =>
    both(
      'diet vegan vegetarian veggie halal plant',
      t(
        'diet vegan vegetarian veggie halal plant',
        'diyeta vegan vegetarian gulay halal halaman',
        'dieta vegano vegetariano verdure halal vegetale',
      ),
    ),
  /** Every allergen by its name, and the words around them. */
  allergies: () =>
    [
      ...ALLERGENS.map(allergenWord),
      both(
        'allergy allergen intolerance dairy lactose gluten nuts peanut seafood',
        t(
          'allergy allergen intolerance dairy lactose gluten nuts peanut seafood',
          'allergy alerdyi bawal gatas lactose gluten mani nuts lamang-dagat',
          'allergia allergene intolleranza latticini lattosio glutine noci arachidi frutti di mare',
        ),
      ),
    ].join(' '),
  countries: () => 'country cuisine nation region world',
  look: () =>
    both(
      'dark mode night light color colour theme reset black white accent',
      t(
        'dark mode night light color colour theme reset black white accent',
        'madilim dark mode gabi maliwanag kulay tema ibalik itim puti',
        'modalità scura notte chiaro colore tema ripristina nero bianco',
      ),
    ),
  /** Every language by its own name and by its English one. */
  language: () => `translate translation ${TONGUES.map(({ own, english }) => `${own} ${english}`).join(' ')}`,
  steam: () => 'animation motion movement smoke vapor effects',
  voice: () =>
    both(
      'sound audio speak speech talk read aloud listen mic',
      t(
        'sound audio speak speech talk read aloud listen mic',
        'tunog audio salita magsalita basahin makinig mikropono',
        'suono audio parlare voce leggere ascoltare microfono',
      ),
    ),
  intro: () => 'video film movie welcome tutorial start',
  data: () =>
    both(
      'erase delete remove clear wipe reset account download backup copy export',
      t(
        'erase delete remove clear wipe reset account download backup copy export',
        'burahin tanggalin alisin linisin i-reset account i-download backup kopya',
        'cancellare eliminare rimuovere svuotare azzerare account scaricare backup copia esportare',
      ),
    ),
  policy: () => 'gdpr legal',
  help: () =>
    both(
      'email mail support problem contact question feedback bug write',
      t(
        'email mail support problem contact question feedback bug write',
        'email sulat suporta problema kontak tanong puna sumulat',
        'email posta supporto assistenza problema contatto domanda scrivere',
      ),
    ),
  terms: () => 'legal rules conditions agreement',
  licences: () => 'license licenses credits open source',
  version: () => 'update build release',
}
