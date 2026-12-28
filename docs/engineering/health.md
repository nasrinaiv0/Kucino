# How healthy a dish is

The owner asked for a percentage on every dish, in a red, yellow or green ring. This page says how the number is worked out. Nobody qualified in nutrition has checked it yet: [the review request](review-request.md), section 56, lists what they must look at. It is an estimate from a recipe on paper and not advice for a person.

## The rule

The UK nutrient profiling model of 2004/2005, for 100 g of the dish as it is eaten (`packages/calculation/health.ts`).

- **Bad points, 0 to 10 each**, one for every bound the dish is over: energy in kJ 335, 670, 1005, 1340, 1675, 2010, 2345, 2680, 3015, 3350; saturated fat in g 1 to 10; sugar in g 4.5, 9, 13.5, 18, 22.5, 27, 31, 36, 40, 45; sodium in mg 90, 180 and so on to 900.
- **Good points, 0 to 5 each**: fruit, vegetables and nuts over 40 % of the weight 1, over 60 % 2, over 80 % 5; fibre in g over 0.9, 1.9, 2.8, 3.7, 4.7; protein in g over 1.6, 3.2, 4.8, 6.4, 8.0. With 11 or more bad points protein counts only when fruit, vegetables and nuts have their 5.
- **Points** are bad less good. **The percentage** is 70 less 2 for every point, kept between 1 and 100. 64 and more is green, 50 to 63 yellow, less is red (`packages/contracts/health.ts`).

The table of points was confirmed from search extracts of the Department of Health's technical guidance of January 2011 and of [a paper that reprints it](https://pmc.ncbi.nlm.nih.gov/articles/PMC8336824); the guidance's own PDF on [gov.uk](https://www.gov.uk/government/publications/the-nutrient-profiling-model) could not be opened from here. The model has other bounds for drinks. The menu has no plain drink, so they are not built.

In the UK model a food with 4 points or more is "less healthy". 4 points is 62 %, so green starts at 64: green is what the model does not call less healthy.

## What is counted

- **Menu recipes** (`content/menu/recipes`): `content/menu/foods.json` gives every food a recipe names a food of the USDA National Nutrient Database, Release 28, or a mix of them, or nothing (bay, whole spices, bones). The values for 100 g are copied by `node tools/nutrition.ts ABBREV.txt content/menu/foods.json` and never typed. 52 of the 473 foods are a similar food because the table does not list theirs; 34 names are a mix (kecap manis as soy sauce and sugar, desalted cod as fresh cod with a little salt cod).
- **Priced recipes** (`content/recipes`): the foods of `content/nutrition.json`, the ones the serving on the page is counted with, put on the pile by the same adder (`heap` in `packages/calculation/nutrition.ts`). What is decided about their lines stands in `priced` of `content/menu/foods.json`, beside the menu's decisions, and a line whose food `content/nutrition.json` lacks is counted as a food of the menu's list (`as`). The decisions change the percentage only: the serving the page shows is worked out as before.
- **Fruit, vegetables, pulses and nuts** are marked `produce` on the food. Dried ones count double; pulses boiled and drained count at their boiled weight. Potatoes, cassava, yam, plantain, coconut, seeds, tofu, juice and jam are not marked. Olives, mushrooms and tomato puree are.
- **Weight** is the weight of what goes in, with the decisions below. A line that gives its weight a second way (`also`) is counted by that weight.

## What is decided line by line

`lines` in `content/menu/foods.json` says, by recipe and line, what is not simply eaten, and why. The code guesses nothing from words. The decisions were drafted with rules over the recipe's own words and then read; the file is what counts.

| Decision | Meaning | How many |
| --- | --- | --- |
| `keep: 0` | water for soaking, boiling, blanching and steaming; kombu, bonito and anchovies strained out of a stock; a line with no amount | 216 |
| `boiled` | rice, pasta, noodles or pulses boiled in water that is poured away or not listed: the water they take up is added (`swells` on the food) | 59 |
| `keep: "fryingOil"` | deep-frying oil: 5 % of it is eaten | 31 |
| `keep: "panOil"` | oil the food is lifted out of: 30 % | 12 |
| `keep: "boilingSalt"` | salt for cooking water: 10 % stays | 25 |
| `keep: "tasteSalt"` | salt "to taste": 1.5 g a person | 24 |
| `keep: "brine"` | a pickling liquid: 25 % | 4 |
| a share | part of a line, as the steps say: "250 ml of the cooking water is kept" | 12 |
| `shrinks` | weight lost in cooking dry: potatoes fried from raw 0.55, grilled or roasted meat 0.75, a baked dish 0.88 | 81 |
| `grams` | a weight the recipe gives in words, or a stated guess for a piece | 20 |
| `between` | no amount in the recipe: the fewest and the most grams that could be eaten. The dish gets its percentage if no single point moves from one end to the other, the lower end if the two are at most 6 apart, and none beyond that | priced recipes only, 13 |
| `unknown` | nobody can tell how much is eaten: no percentage | 13 |

The shares are rules of thumb, not measurements. 5 % for deep-frying oil is the middle of what the owner's book implies for 18 fried dishes, so those dishes cannot also be used to check it. The cooking losses are typical figures from memory and were not checked against an opened source.

## When there is no percentage

A dish gets none when a food is not in the list, a line has no amount and no decision, the recipe changed since a line was decided, or a decision says `unknown`. 13 of the 483 menu recipes have none: eight fry in oil without an amount (agedashi tofu, akara, alloco, hummus with falafel, luqaimat, peixinhos da horta, smažený sýr, ta'ameya), three sit in a sugar syrup that is partly left (gulab jamun, rasmalai, poached pears), roujiamo leaves a salty braising liquid, and tonkotsu ramen gets its fat from bones the table does not list.


46 other lines without an amount (a pinch of saffron, pepper to taste, sugar for dusting) are left out and the dish keeps its percentage.

## The twelve priced recipes

| Recipe | Percentage | Behind it |
| --- | --- | --- |
| Aglio e olio | 72 | the pasta water is poured away, the spaghetti weighs what it takes up, a tenth of the salt of the water stays |
| Lemon gelato | 54 | sugar, water and lemon, all eaten |
| Pears in syrup | 74 | all of the syrup is served; "a tiny drop" of water is between none and a tablespoon, and the percentage is the same at both ends |
| Tinola | 68 | 4 cups of rice rinse water count as water and stay as broth; chili leaves are counted as 15 g of spinach |
| Adobo | none | the oil for browning has no amount: 64 with none, 48 with 3 tablespoons, too far apart. The rice under it has no amount and is left out |
| Sinigang, pork | 62 | the lower end. "Cover the meat with water" and tamarind paste without an amount: 62 to 64 between 1 and 3 litres. Salt to taste is 1.5 g a person |
| Sinigang, beef | 68 | the same: 68 to 70 |
| Sinigang, chicken | 68 | the same: 68 to 72 |
| Sinigang, lamb | 66 | the same: 66 to 70 |
| Kare-kare | 66 | the lower end. The steps do not say whether the oxtail's broth goes into the sauce, and fish sauce is to taste: 66 to 70. Banana blossom is counted as cabbage; rice and shrimp paste on the side are left out |
| Pancit | 62 | the lower end. Nobody can say how much soaking water the noodles take up: 62 to 64 |
| Halo-halo | none | nata de coco, kaong and ube jam are sweetened and not in the food table |

Where a line has no amount the dish is weighed at the two ends of what is open, and `recipeHealth` keeps both as `span`. If no point moves between them the percentage is simply that. If the ends lie at most 6 percentage points apart (`CLOSE` in `packages/calculation/health.ts`) the lower end is the dish's percentage: it is an estimate anyway, and this way it never flatters. That gives one to the four sinigang, kare-kare and pancit; pork sinigang and pancit are yellow at 62 although their upper end, 64, is green. Further apart there is none: adobo runs from 48 to 64. Halo-halo has none because three of its foods are not in the table. So ten of the twelve have a percentage. The 6 was decided by the session that draws the ring on 29 December 2026 and waits for Codex to confirm. The rule holds for the priced recipes only; the menu has no `between` lines.

## What makes the numbers kinder or harsher than the plate

- **Kinder:** water that boils off a soup, a stew or a syrup is still counted as weight. Cooking loss is taken off only for the 81 lines and dishes decided by hand; every other fried, roasted or baked dish is weighed raw. Fat that renders out of pork belly or duck and is poured off is not known and stays in.
- **Harsher:** all of a dipping sauce, a broth and a marinade counts as eaten. Soy sauce on the table brings most of the sodium of sushi and dumplings.
- **Either way:** a blank in the USDA table counts as nothing. For 17 dishes the blanks (sugar in fresh pasta, wrappers and some pulses) could change the percentage if they hid all they could.

## Against the owner's book

200 recipes carry the book's own numbers for a serving. Ours, from the food tables, against them: energy within 10 % for 149 and within 20 % for 184, the middle one 1 % higher; protein within 20 % for 92 %, fat for 70 %, saturated fat for 72 %, fibre for 76 %. Seven are more than 30 % higher in energy: the lamb stews kjötsúpa, fårikål and Irish stew (shoulder and neck with their fat), zeamă (chicken with skin), confit de canard and stegt flæsk (fat that renders out), pementos de Padrón (frying oil). The page still shows the book's numbers for these 200; the percentage always comes from the food tables.

## Where it travels

`ServedDraft.health` and, for the 283 recipes without the book's numbers, `ServedDraft.nutrition` with sugar, sodium and `source` (`apps/api/drafts.ts`); `DishFacts.health` on the cards of priced recipes (`apps/api/facts.ts`); `Soon.health` in the packed menu (`tools/menu.ts`). Cooking for more people changes nothing. `tools/host.ts` takes `content/menu/foods.json` along.
