import assert from 'node:assert/strict'
import { test } from 'node:test'
import { readFileSync } from 'node:fs'
import type {Recipe} from '../../packages/contracts/recipe.ts'
import {parseRecipe} from '../../packages/domain/catalog.ts'
function fixture():Recipe{return JSON.parse(readFileSync('content/recipes/adobo.json','utf8'))}
test('only source-bound, unique, complete recipes can enter the demo catalog',()=>{
 const original=fixture()
 const good=parseRecipe(original)
 assert.equal(good.version,'wikibooks.4630209.1')
 assert(Object.isFrozen(good.ingredients[0]))
 original.title.en='not the published copy'
 assert.equal(good.title.en,'Chicken Adobo')
})
test('publication rejects mismatched attribution, hidden omissions, units or unsafe links',()=>{
 for(const mutate of [
  (r:Recipe)=>{r.source.url='https://en.wikibooks.org.invalid/?oldid=4630209'},
  (r:Recipe)=>{r.version='wikibooks.9999.1'},
  (r:Recipe)=>{r.safetyURL='http://www.foodsafety.gov/'},
  (r:Recipe)=>{r.ingredients[0]!.amount!.max='3'},
  (r:Recipe)=>{r.ingredients[0]!.amount!.min='1/0'},
  (r:Recipe)=>{r.ingredients.push(r.ingredients[1]!)},
  (r:Recipe)=>{r.steps[0]!.lines.push('unlisted')},
  (r:Recipe)=>{r.ingredients[0]!.ingredientId='../escape'},
  (r:Recipe)=>{Object.assign(r.ingredients[0]!,{unit:'forged'})},
  (r:Recipe)=>{r.equipment[0]!.fil=''},
  (r:Recipe)=>{r.servings=0},
  (r:Recipe)=>{r.ingredients[0]!.name.en='\u202espice'}
 ]){const recipe=fixture();mutate(recipe);assert.throws(()=>parseRecipe(recipe),mutate.toString())}
})
