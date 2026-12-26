# The owner's picture library

`dishes.json` lists every dish the library names. `pictures.json` lists the pictures held here, with the digest of each. The build checks both.

A dish with a recipe shows these pictures ahead of its other photos. A dish without one is listed in Explore as coming soon.

## When more pictures arrive

1. Unpack the library into a new, empty folder outside this repository.
2. Run `node tools/library.ts <that folder>`. New and changed pictures are resized to WebP and added. Nothing here is removed. It ends with a list of what is still missing.
3. For a dish the list does not know, add it to `dishes.json` with its number, name, country (ISO 3166 code), kind and main ingredient, and run the command again.
4. If the dish has a recipe, look at each picture first. It must not show anything the recipe does not have, above all pork on a dish that carries the halal mark. Name the pictures that may be used in `shots`, and say why in `why`.

## When a recipe arrives

Add it to `content/recipes` under the same name as here. The dish then leaves "Coming soon" by itself.

Pictures are numbered 1 ingredients, 2 from above, 3 close, 4 cooking, 5 on the table. How they were made and who holds the rights is for the owner to confirm.
