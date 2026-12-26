# Brief for Codex: five pictures for every recipe

**Codex only.** The owner gave this job to Codex on 23 December 2026. Claude and other agents do not generate, edit or replace these pictures. Read [AGENTS.md](../../AGENTS.md) first.

> **26 December:** the owner is supplying the pictures instead ([how they come in](../../content/menu/README.md)). Ask the owner before you make any.

**The result:** 60 pictures, five for each of the twelve recipes, that look like photos from one real shoot. Kucino should look like it cooked and photographed its own food.

The app is ready for them. It already accepts AI images, puts them ahead of a dish's other photos and credits them as "AI image made for Kucino".

## Before you start

1. Branch from the current head of [pull request #3](https://github.com/nasrinaiv0/Kucino/pull/3), as `codex/recipe-pictures`. Open a draft pull request back into that branch.
2. Use an image model whose terms let the owner use the results commercially. Write down its name.
3. If making the pictures costs money, tell the owner the price first and wait for a yes.
4. Change only `content/photos/`. The 3D models, the drawn previews and the app code are not part of this job.

## The five shots

Every recipe gets the same five, so the set feels planned.

| Shot | What it is | Camera |
| --- | --- | --- |
| 1 | **The dish.** Finished and ready to eat. This becomes the big picture on the home screen. | Three-quarter view, about 35° above the table, 70 mm |
| 2 | **The table.** The same meal from above, with what is served beside it. | Straight down, 50 mm |
| 3 | **Close up.** Texture you can almost taste. | Low angle, 100 mm macro, dish fills the picture |
| 4 | **The ingredients.** Everything the recipe needs, raw and prepared. | Straight down, 50 mm |
| 5 | **Cooking.** One real moment from the steps. | Three-quarter view into the pan, 50 mm |

## The look

- One window on the left, soft daylight, gentle shadow to the right. No flash.
- A plain warm cream table (#FBF7F2 to #EFE6DA). Off-white, dark green or clear glass dishes. A little caramel, pastry gold or cinnamon is welcome.
- True food colour. Do not oversaturate.
- Real cooking is uneven: a drip on the rim, one broken noodle, leaves of different sizes, browning that varies. Perfect symmetry looks fake.
- Hot food may have a thin, natural wisp of steam. Cold food has none.
- Keep the dish inside the middle 70% of the picture. The app crops the edges on some screens.
- Same bowl, plate and table in shots 1, 2 and 3 of a recipe.

**Never show:** people, hands or faces, text, labels, logos or brands, borders or frames, coloured glows, studio gradients, floating food, or a style copied from a named photographer, chef or website. Do not feed photos from the web to the model as source images.

**Avoid the look of a 3D model.** The owner rejected our own tomato and papaya for this. Watch for:

- smooth plastic or clay skin, with the same shine everywhere
- fruit shaped like a rounded pentagon
- seeds like identical beads
- a flat cut face with no wet, clear parts
- food hovering above a grey oval shadow

## Start every prompt with this

> Photorealistic food photograph for a cookbook, landscape 4:3. Home-cooked food on a plain warm cream table, soft daylight from a window on the left, natural shadow to the right. Real camera, natural depth of field, true colours, uneven home-cooked detail, visible moisture and texture. No people, no hands, no text, no logos, no border.

Then add the shot's camera from the table above and the line from the recipe below. Shoot shot 1 first. Use it as the reference for shots 2 and 3 so the dish matches.

## The recipes

"Leave out" lists things that image models like to add and our recipe does not use. A picture that shows one is wrong, however good it looks.

### adobo: Chicken Adobo

Leave out: potatoes, eggs, spring onion, sesame, chilli, parsley.

1. Six pieces of browned chicken, drumsticks and thighs, in a glossy dark brown soy and vinegar sauce that clings and pools. Two bay leaves, cracked black pepper, soft garlic cloves. A mound of white rice on the same off-white plate.
2. The plate of adobo and rice, a small bowl of extra sauce and a spoon and fork.
3. A browned drumstick: crackled skin, sauce running off it, pepper and a piece of garlic stuck to it.
4. Raw chicken pieces alone on their own board. Apart from them: a small bowl of coconut vinegar, a small bowl of soy sauce, four garlic cloves, two dried bay leaves, black peppercorns, cooking oil, a bowl of cooked rice.
5. Browned chicken simmering in a dark pan while the sauce bubbles and thickens around bay leaves.

### aglio: Spaghetti aglio, olio e peperoncino

Leave out: cheese, parsley, breadcrumbs, prawns, cream, tomato, lemon.

1. A loose nest of spaghetti shining with olive oil, with thin pale gold garlic rounds, on a warm off-white plate. The recipe takes the chilli out, so show none on the pasta.
2. Two plates of the spaghetti, a small glass jug of olive oil, two forks.
3. Strands of spaghetti coated in oil, one garlic slice with a golden edge.
4. Dry spaghetti, one garlic clove, one fresh red chilli, coarse salt in a small bowl, olive oil in a glass, a jug of water.
5. Garlic rounds turning pale gold in olive oil in a pan. Not brown.

### gelato: Lemon Gelato

Our recipe has no milk. It is a lemon water ice: white to very pale yellow, icy and slightly clear, not creamy.

Leave out: milk, cream, mint, wafers, berries, bright yellow colouring.

1. Three soft scoops of pale lemon ice in a clear glass cup, starting to melt at the edges.
2. Two glass cups of lemon ice, a halved lemon and two small spoons.
3. The scooped surface: fine ice crystals, a ragged edge, one melting drop.
4. Three whole lemons, a bowl of fine white sugar, a jug of water.
5. Strips of lemon peel in clear syrup boiling in a small saucepan.

### halo: Halo-Halo

Leave out: corn, sago, jackfruit, banana, cherries, coloured jelly, cornflakes, a paper umbrella.

1. A tall clear glass. From the bottom: shaved ice, chickpeas, red mung beans, cubes of white nata de coco, clear oval kaong and a spoon of deep purple ube jam. On top: two scoops of ube ice cream, two cubes of leche flan with caramel tops and toasted pinipig. Evaporated milk runs down between the layers. The glass is cold and beaded with water.
2. Two glasses from above, long spoons, a small jug of evaporated milk.
3. The top of the glass: ube ice cream starting to melt against a trembling cube of flan, with flakes of pinipig.
4. Each part in its own small glass bowl: shaved ice, chickpeas, red mung beans, nata de coco, kaong, ube jam, ube ice cream, two cubes of flan, evaporated milk, pinipig.
5. Evaporated milk being poured from a small jug over the finished layers. Only the jug's lip is in the picture.

### kare: Kare-Kare

Leave out: pak choi, whole peanuts on top, tripe, chilli, coriander.

1. Tender oxtail with the round bone showing, in a thick orange-brown peanut sauce, with slices of eggplant, short lengths of string bean and slices of banana blossom, in an off-white bowl.
2. The bowl of kare-kare, a bowl of white rice and a small dish of pink-brown shrimp paste.
3. Sauce coating a piece of oxtail: slightly grainy from the peanuts and toasted rice, meat pulling away from the bone.
4. Raw oxtail alone on its own board. Apart from it: eggplants, string beans, a banana blossom, a head of garlic, an onion, peanuts, ground toasted rice, annatto seeds, cooking oil, fish sauce, shrimp paste, rice, a jug of water.
5. Thick peanut sauce bubbling in a pot as the cooked oxtail and vegetables go back in.

### pancit: Pancit Bihon

Leave out: egg noodles, lemon wedges, sausage, egg, spring onion, peas, peppers.

1. A generous tangle of very thin rice noodles, light brown from soy sauce, with cooked pink prawns, shredded chicken, carrot strips, cabbage and green beans, on a wide off-white plate. Two halved calamansi at the side.
2. A platter of pancit, a small dish of fish sauce, a bowl of halved calamansi, serving spoons.
3. Fine noodles catching the light, one prawn and a piece of carrot among them.
4. Raw prawns alone on their own board. Apart from them: dry rice noodles, cooked chicken, a carrot, cabbage, green beans, garlic, an onion, soy sauce, pepper, chicken stock, cooking oil, fish sauce, calamansi, a jug of water.
5. Noodles soaking up the last stock in a wok, with vegetables and pink, fully cooked prawns.

Calamansi are small, round, green limes about 3 cm wide with orange flesh. Models often draw a lime or an orange instead.

### pears: Pear Compote

Leave out: cinnamon sticks, star anise, wine, red colouring, cream, mint, nuts.

1. Peeled pear halves, soft and slightly see-through, in their own pale gold syrup with thin strips of lemon peel, in a shallow off-white dish. Served cold.
2. The dish of pears, two small bowls each with a pear half, two spoons.
3. A pear half: the hollow where the core was, fine grain in the flesh, syrup gathering at the edge.
4. Six ripe pears, one lemon, a bowl of powdered sugar, a small jug of water.
5. Pear halves in one layer in a wide pan over very low heat, juice just beginning to gather.

### sinigang: Sinigang

Leave out: eggplant, okra, pak choi, prawns, whole tamarind pods, noodles.

1. A deep dark green bowl of cloudy, light tan sour soup. Chunks of pork belly with soft fat, pieces of taro breaking at the edges, softened tomato, white slices of horseradish, short lengths of string bean, onion quarters, wilted water spinach leaves and two long green chillies. Most of the food sits partly under the broth.
2. The bowl of sinigang, a small saucer of fish sauce and a ladle.
3. Pork belly half under the broth: soft layers of meat and fat, small drops of fat on the surface, a tomato skin curling.
4. Raw pork belly alone on its own board. Apart from it: tomatoes, onions, taro, horseradish roots, string beans, water spinach, green chillies, tamarind paste, fish sauce, salt, pepper, MSG in a small bowl, a jug of water.
5. The soup simmering in a large pot just after the water spinach goes in.

### sinigang_beef, sinigang_chicken and sinigang_lamb: the same soup without pork

These are for people who do not eat pork, so **no pork may appear in any of these fifteen pictures.** Use the five sinigang shots above, with the same bowl and vegetables, and change only the meat.

| Recipe | Cooked, in shots 1, 2, 3 and 5 | Raw, in shot 4 |
| --- | --- | --- |
| sinigang_beef | Fork-tender chunks of beef, brown-grey, with visible long fibres and soft connective tissue | Cubes of red beef with a little white fat |
| sinigang_chicken | Chicken pieces on the bone, pale and opaque, skin soft and not browned | Chicken pieces, skin on |
| sinigang_lamb | Smaller tender chunks of lamb, grey-brown, with a thin edge of fat | Cubes of dark pink lamb with a little white fat |

Do not add halal or kosher marks, or any words about religion.

### tinola: Chicken Tinola

Leave out: carrots, potatoes, chayote, moringa leaves, spring onion, coriander.

1. A dark green bowl of clear, pale gold broth with cooked chicken pieces, half-clear wedges of green papaya, fine strips of ginger and just-wilted chilli leaves. Small drops of fat on the surface.
2. The bowl of tinola, a saucer of fish sauce and a spoon.
3. A wedge of papaya and a chilli leaf in the broth, with ginger strips and the chicken's soft surface.
4. Raw chicken alone on its own board. Apart from it: one green papaya cut open to show pale flesh and small white seeds, ginger, garlic, an onion, chilli leaves, fish sauce, cooking oil, a bowl of cloudy rice rinse water.
5. Chilli leaves just stirred into a pot of simmering tinola.

## Keep the food safe

- Finished chicken and pork look fully cooked. No pink meat, no pink juice.
- Prawns are pink and opaque in every shot except shot 4.
- Raw meat and seafood never touch other food. In shot 4 they have their own board.

## Add the pictures

1. Save each one as PNG, JPEG or WebP in `build/pictures/`, at least 1600 × 1200 and 4:3. Git ignores that folder.
2. Write `build/pictures/list.json`:

```json
[
  {
    "recipe": "adobo",
    "shot": 1,
    "file": "adobo-1.png",
    "title": "Chicken adobo with rice in a glossy soy and vinegar sauce",
    "prompt": "The full prompt you used",
    "tool": "The image model and version"
  }
]
```

3. Run `node tools/pictures.ts build/pictures`.

The command checks every picture before it adds any. It shrinks them, removes hidden camera data and puts shots 1 to 5 at the front. It also saves each prompt and tool in `content/photos/made.json`. To replace one picture, list only that recipe and shot and run it again.

Leave the present photos in place. The owner decides whether to remove them, in the photo console (`npm run console`).

## Check your work

Look at every picture at full size, and reject it if any answer is no.

- [ ] Would a cook believe this is a photo of real food?
- [ ] Is every ingredient in the recipe, and nothing from "Leave out"?
- [ ] Do forks, bowls, bones, leaves and noodles make physical sense?
- [ ] Does it match the recipe's other four pictures?
- [ ] Is it free of text, logos, hands and frames?
- [ ] Is it clearly different from any photo you know?

Then run:

```sh
npm run build
npm run check
npm run test:e2e -- --project=chromium --trace off
```

## Hand over

In the pull request, show a sheet of all 60 pictures and app screenshots at 390 and 834 pixels wide. State the image model, its terms on commercial use, the cost, how many tries you rejected and anything still wrong. Ask someone other than Codex to compare the pictures with the recipes. Do not merge or deploy.
