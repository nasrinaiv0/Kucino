/**
 * Dishes this person planned, loved or cooked that how they eat now keeps from them. They are
 * still stored, so "Me" never says "nothing": it says how many are hidden, and why.
 */
import { eats } from '../diet/choice.ts'
import { Warning } from '../icons.ts'
import { el, fill, icon, t, writing } from '../ui.ts'

/** Why a dish is not shown. Only asked where one is hidden, so never for "Anything". */
export const notFits = () =>
  eats() === 'halal'
    ? t('Not halal', 'Hindi halal', 'Non halal')
    : t('Not vegetarian', 'Hindi vegetarian', 'Non vegetariano')
/** "Hidden: 2. Not vegetarian." */
export const hiddenWords = (count: number) =>
  fill(t('Hidden: {n}. {why}.', 'Nakatago: {n}. {why}.', 'Nascosti: {n}. {why}.'), {
    n: new Intl.NumberFormat(writing).format(count),
    why: notFits(),
  })
/** The quiet line under a list that does not show everything that is stored. */
export const hiddenLine = (count: number) => count > 0 && el('p', 'quiet me-hidden', hiddenWords(count))
/** The sign on a dish that was cooked and is shown as history, though it is no longer offered. */
export const unfit = () => el('span', 'caution', icon(Warning, 16), el('span', '', notFits()))
