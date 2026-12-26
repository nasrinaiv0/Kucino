import assert from 'node:assert/strict'
import { test } from 'node:test'
import type { Shelving } from '../../apps/mobile/explore/facets.ts'
import { peopleFor, ranking } from '../../apps/mobile/hearts/ranking.ts'
import type { Popular } from '../../packages/contracts/cooking.ts'

const shelf: Shelving = { type: 'soup', main: [], served: null, special: false, level: null }
const all = { soup: shelf, soup_beef: { ...shelf, of: 'soup' }, rice: shelf, cake: shelf, stew: shelf }
const cards = ['rice', 'soup_beef', 'cake', 'stew'].map((id) => ({ id }))
const dish = (id: string, loved: number, cooked = 0, both = 0): Popular => ({ dish: id, loved, cooked, both })

test('the three dishes most people love, with the same place for the same number', () => {
  const popular = [dish('cake', 4), dish('rice', 9), dish('soup', 9), dish('stew', 3)]
  const first = ranking(popular, cards, 'loved', all)
  assert.deepEqual(
    first.map(({ card, people, place }) => [card.id, people, place]),
    [
      ['rice', 9, 1],
      ['soup_beef', 9, 1],
      ['cake', 4, 3],
    ],
  )
})

test('nothing is ranked until three dishes have enough people', () => {
  assert.deepEqual(ranking([], cards, 'loved', all), [])
  assert.deepEqual(ranking([dish('cake', 40), dish('rice', 90)], cards, 'loved', all), [])
  // Each measure needs its own three.
  const popular = [dish('cake', 4, 3), dish('rice', 9), dish('soup', 5, 8, 5)]
  assert.equal(ranking(popular, cards, 'loved', all).length, 3)
  assert.deepEqual(ranking(popular, cards, 'cooked', all), [])
  assert.deepEqual(ranking(popular, cards, 'both', all), [])
  // A dish nobody here can open is not counted as one of them.
  assert.deepEqual(ranking([...popular, dish('gone', 99)], cards.slice(0, 2), 'loved', all), [])
})

test('every version of a dish shows the number of the dish', () => {
  const popular = [dish('soup', 7, 4, 3)]
  assert.equal(peopleFor(popular, 'soup', 'loved', all), 7)
  assert.equal(peopleFor(popular, 'soup_beef', 'cooked', all), 4)
  assert.equal(peopleFor(popular, 'rice', 'loved', all), 0)
})
