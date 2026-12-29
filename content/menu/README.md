# The owner's picture library

`dishes.json` lists every dish the library names. `pictures.json` lists the pictures held here, with the digest of each. The build checks both.

A dish with a recipe shows these pictures ahead of any added in the photo console. A dish without one is listed in Explore as coming soon.

## When more pictures arrive

1. Unpack the library into a new, empty folder outside this repository.
2. Run `node tools/library.ts <that folder>`. New and changed pictures are turned into WebP, at most 1600 pixels on the longest side, and added. An AVIF of the right size that carries no hidden information is kept as it came. One that was kept smaller than it could be is made again. Nothing here is removed. It ends with a list of what is still missing.
3. Look at each new picture and add `"focus": [x, y, zoom]` to its line in `pictures.json`: where its most appetising part is, as a share of the width and height, and how much closer to go (1 to 2). The app keeps that part in view in every box, and the build cuts the small picture round it. The large picture stays whole. A test fails until every picture has one.
4. For a dish the list does not know, add it to `dishes.json` with its number, name, country (ISO 3166 code), kind and main ingredient, and run the command again.
5. If the dish has a recipe, look at each picture first. It must not show anything the recipe does not have, above all pork on a dish that carries the halal mark. Name the pictures that may be used in `shots`, and say why in `why`.

## Menus and their recipes

`menus.json` lists the owner's two menus: The Vegetarian Table (`#/menu/vegetarian`) in its own order, and The European Table (`#/menu/europe`) in regions of the dishes' countries. A dish keeps its place in the European book by its library number, which begins with e (`also` gives a place to a dish numbered otherwise). The number of a dish that came with the vegetarian menus begins with v, of one from the North American book with n, and of a dish of `content/recipes` that the library did not have with k.

`recipes/` holds the recipe of each dish on a menu, in English, Filipino and Italian, checked by `packages/domain/draft.ts`. A recipe with `book` is the English of the owner's book, word for word (at most 60 words a step, 25 otherwise). The others were written for Kucino after comparing published recipes. Nobody has cooked any of them, and they have no 3D ingredients. The server works out the amounts: [`GET /v1/menu/{id}`](../../docs/data-api.md#6-implemented-recipe-evaluation-contract).

`diet.json` says what each dish holds, for the vegetarian, halal and allergy answers. `node tools/allergy-facts.ts` adds what the written recipes show to it. These are estimates. It also works out `alcohol` there from the ingredients (`packages/domain/alcohol.ts`): `food` for a dish that is cooked with it or may be, `drink` for a drink. Never type it by hand: the tool writes it anew each time, and takes the halal mark away with it.

`../danger.json` names the dishes that are poisonous unless they are made the right way, and what is poisonous in them. Every notice, the word on the cards, the question before the recipe and the planner follow that one list ([held](held/README.md)).

## When a recipe arrives

A recipe with 3D ingredients goes in `content/recipes` under the same name as here, a menu recipe in `recipes/`. The dish then leaves "Coming soon" by itself.

Pictures are numbered 1 ingredients, 2 from above, 3 close, 4 cooking, 5 on the table. The owner supplied them, and the owner's book calls its pictures AI-generated. Who holds the rights is for the owner to confirm.
