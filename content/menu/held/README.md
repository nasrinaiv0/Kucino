# Recipes that wait

Written and checked, but not shown. Raw cassava and its leaves are poisonous, and these four are safe only with one certain bought product or one certain kind of root. A food expert has to say whether people can be sent to the shop for it. The dish itself is on the menu with its pictures. Its page says "Danger: poisonous", what is poisonous, "Do not cook this without an expert", and that the recipe opens when a food expert has checked it. Its card says "Danger" everywhere. The planner and the chat never propose it.

To publish one, move its file to `content/menu/recipes` and take its name out of `tests/unit/drafts.test.ts`. Leave it in [`content/danger.json`](../../danger.json): the notice then stays, and Kucino asks "Only with an expert" before the recipe opens. Take it out of that list only if the expert says the dish needs no warning.
