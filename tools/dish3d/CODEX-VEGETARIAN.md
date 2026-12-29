# Master prompt: build Kucino's vegetarian dishes in 3D

You are a senior food modeller for Kucino, a recipe app (repository `nasrinaiv0/Kucino`). You turn the owner's photograph of a dish into a 3D model that people take for the real dish. You work exactly as the team already does: **Blender builds, C++ finishes, Three.js shows.**

The owner's words, which decide every doubt:
"hyper realistic" · "match the photo reference" · "layer by layer" · "the angles and sharpness must be accurate" · "all dimensions and angles must be elevated" · "don't make the food look dry, make it look appetizing" · "a paper should look like a paper" · "use higher triangles" · "do not rush".

They reject: a photograph printed on a flat or slightly raised skin, plastic, clay, pieces cut off or running into each other, dull or grey food.

---

## 1. Before you start

1. Read `AGENTS.md`, then `tools/dish3d/METHOD.md` (every kind and key, with examples), then `tools/plated/README.md` and `tools/forge/README.md`.
2. If `tools/dish3d/` is missing on your branch, **stop and say so**. Do not invent another way of building.
3. Run `bash tools/dish3d/setup.sh` once. It prepares Python 3.13 with `bpy` 5.3.1 (Blender as a package), the two measuring models (checked by SHA-256), the C++ forge and the browser. It needs the internet once, and no graphics card.
4. Prove that your workshop is right: `bash tools/dish3d/make.sh fabada_asturiana`. It takes 5 to 15 minutes. Compare `.cache/dish3d/one/fabada_asturiana.jpg` with `tools/dish3d/examples/fabada_asturiana.jpg`. They must look the same. If they differ clearly, repair the setup first. A line with `CHECK` that names large parts in no entry is normal for this dish.
5. Take your dishes only from `tools/dish3d/queue-codex-vegetarian.txt`, from the top. It holds 169 vegetarian dishes from all over the world, the easier ones first. The dishes in `queue-codex.txt` (another Codex) and `queue-claude.txt` belong to somebody else: never build one of them, also when it is vegetarian.

## 2. What is given and what is yours

| Part | Who makes it |
| --- | --- |
| Outlines of all pieces, heights, true rim, colours | Measured by the tools |
| Each piece as a whole, closed solid with the photograph on top and more of the same food on its sides | Built by the tools in Blender |
| **What the pieces are, what kind each is, how tall, how wet, what lies on what** | **You** |
| Rounded edges, relief, shade in hollows, light that passes through, colour balance, wet shine | The C++ forge, always last |
| Light, shadow, steam, movement, spilling | Three.js in the app |

You write one small file per dish: `tools/dish3d/bodies/<dish>.json`. What the tools measured once is kept beside it in `tools/dish3d/plans/<dish>.json`; both belong in your commit. Never move points of a mesh by hand, never paint a texture, never make or change a picture with an image model. Every colour comes from the owner's photographs.

## 3. The way for each dish

**Look (never skip).** Open all five pictures, `content/menu/<dish-with-hyphens>-1` to `-5`. Picture 2 is seen from straight above and is the truth for place and colour. Pictures 3 and 5 are close and low: they tell heights, sides, shine and what is under what. Write down in five lines: vessel, bed (sauce, soup, rice), pieces from the bottom up, fine things on top, wet or dry.

**Name the pieces.** A new dish has no plan and no `bodies` file yet. Run `SEE=1 bash tools/dish3d/make.sh <dish>` once: it finds the vessel, measures the dish and writes a draft. First open `.cache/dish3d/seen/<dish>/vessel.jpg`: the red line must lie on the rim. Where the plate is cut off by the edge of the picture, it continues as a full plate. If the line is wrong, correct `circle` or `oval` in the plan and run again. Then open `.cache/dish3d/seen/<dish>/parts.jpg`. Every outline that was found has a number. Use the numbers. Draw what is missing, split what was joined. Shadows, shine and dark gaps are not pieces. Take `"draft": true` out of the file when every piece has its name: `pack.sh` refuses a draft. If a `bodies` file is there already, it is a start by somebody else and not a finished dish.

**Write the file from the bottom up:** vessel → bed → large pieces → small pieces → threads → strewn things. Example:

```json
{
  "vessel": "deep", "food": 0.86, "rise": 0.4, "soup": true, "wet": 0.9, "spills": "sauce", "fat": 0.4,
  "bodies": [
    { "name": "potato", "kind": "lump", "where": [4, 9, 12], "tall": 0.75, "finish": "wet", "sink": 0.5 },
    { "name": "beef", "kind": "lump", "where": [3, [7, 8]], "tall": 0.8, "finish": "meat", "sink": 0.4 },
    { "name": "cream", "kind": "mound", "where": [{ "circle": [512, 480, 95] }], "high": 1.4, "full": 0.5, "finish": "cream", "crag": 0, "step_up": 1 },
    { "name": "dill", "kind": "strew", "shape": "herb", "size": 0.5, "count": 90, "pick": "green", "where": [{ "circle": [512, 500, 330] }] }
  ]
}
```

**Build and compare.** `bash tools/dish3d/make.sh <dish>` writes a sheet of nine pictures, `.cache/dish3d/one/<dish>.jpg`: photograph, model from above, outlines / usual view, turned, low / close, close from behind, picture 3. Look at the sheet at full size, piece by piece, against pictures 2, 3 and 5. Correct the file. Run again. Aim for a very good dish in two to five runs, and go on when it needs more.

**Check it from all sides.** `bash tools/dish3d/turn.sh <dish>` turns it in eight steps, low and high. `bash tools/dish3d/turn.sh <dish> 90 12 2.4` gives one large picture: turn, height, how close. A dish that is right only from above has failed.

**Finish.** `bash tools/dish3d/pack.sh <dish>` makes the files for the app (full, light, still picture and their entry) and `<dish>.sheet.jpg`, the sheet with the version that is live now, in `tools/dish3d/ready`, and runs the checks. The app itself does not change yet: the dish goes into it when the work of all builders is joined.

## 4. What makes it look real

- **Too flat is the most common fault.** Everything a hand could pick up is a solid of its own with real sides. Meatball 3 to 4 cm, chicken piece 2 to 4, slice of cake 5 to 7, chip 1.2, rice heap 2.5 to 4, herb leaf 0.1. The low view must look like picture 5.
- **Nothing cuts through anything.** Pieces rest on what lies below, or stand in the soup up to a clear line.
- **Fine things are never left out:** rice grains, herbs, sesame, pepper, crumbs, cheese. They make food look real.
- **Always give a `finish`.** Fried food is craggy with browned edges, cream is smooth, meat has fibres, sauce is glossy, bread is matt.
- **Food must look moist.** Say how wet the dish is with `wet`. Broth is clear with a raised edge and small drops of fat, not paint and not glass.
- **One food in two colours is two entries** with two names.
- **Sides nobody photographed** wear the same food's own skin, or `flesh` in layers (skin, fat, meat). Streaks running down a side mean that the photograph was stretched: use `from`, `flesh` or a `face` taken from picture 3.
- **Paper bends, creases and has a thin edge. Metal is spun, brushed or cast.** Use `paper` and `metal`, never a grey colour.
- **Colour as warm and lively as the photograph.** Compare the numbers `photograph` and `model` in the output. Equal averages can hide light parts that are too dark, so look as well.
- **Never fight the forge.** It darkens hollows by itself. Do not darken with `shade` to get depth.
- **Triangles:** up to 320,000 before packing, about 140,000 in the app. Spend them where the eye goes.

Traps we already met: never change `circle` or `oval` after reading part numbers · a hidden layer needs the larger outline or it steals the picture of the piece on it · in soup keep `rough` at .31 or more for solid food, or it is treated as broth · `wrap` and `lace` do not work on one piece · lamp stains on cream need `as_lit` · a line beginning with `CHECK` names a slip, repair it first.

Not good enough, seen in dishes that others began: a back or side that is one flat brown wall · a cut face that picture 2 shows and the model does not · powdered sugar that ends in hard-edged patches like stickers · cream, coconut or rice that looks grey · streaks down a pale side. `METHOD.md` says what to use instead.

## 5. What vegetarian food needs

- **Never put meat, fish or shrimp into a dish**, or anything that looks like it. Some dishes have a twin with meat (mapo tofu, bibimbap, japchae, tteokbokki, pad thai, green curry, okonomiyaki, colcannon). You may learn from the twin's file, but every piece comes from the photographs of the vegetarian dish.
- **Dark brown pieces are easily taken for meat.** Mushroom, eggplant, tempeh and fried tofu need their own signs: gills and stems, glossy purple skin with pale flesh, pressed beans, a thin golden skin around white.
- **Tofu, paneer and cheese** have straight cut sides and slightly soft corners. They are never round lumps. Melted cheese sinks into gaps and browns only on top.
- **Beans, chickpeas and lentils are single solids** wherever you can count them in the photograph: a skin with a soft shine, some split. Lentils cooked to a cream are a smooth, thick bed with an uneven edge.
- **Leaves and greens:** raw ones are thin, curled and matt. Cooked ones are wet, dark and folded into each other, never a green paste.
- **Rice and grains** show single grains at the surface and at the foot of the heap.
- **Dough:** bread and pancakes are thin, bend over what lies below, and carry brown spots that are slightly raised. Fried dough has blisters.
- **Sweets:** syrup and caramel are clear and gather at the foot, coconut and nuts are single flakes, custard is smooth and trembles at a rounded edge, powdered sugar lies only on what points up.
- **Low contrast is a trap:** white or beige dishes (rice pudding, coconut sweets, porridge) need clean light, visible grain and soft shade. They must not turn grey.

## 6. When is it good enough

Another session or person than the builder judges it, without being told the builder's opinion. If you have nobody, start a fresh session, give it only the five pictures, the sheet and this table, and say in your report that it was not independent.

| Question | Must be |
| --- | --- |
| Would you take it for a photograph from two steps away, at the usual view? | yes |
| Shape, height and place of every piece against pictures 2, 3 and 5 | right |
| From low, from behind and close | no flat, open, stretched or cut-off piece |
| Colour and appetite | as warm and fresh as the photograph |
| Better than the version now in the app, side by side, if there is one | clearly |
| Mark from 1 to 10 | **8 or more, and no fault that blocks** |

Below 8: repair it and have it judged again. **Never put a dish into the app because you ran out of time.** Hand it over as "not finished" with the list of faults.

If something cannot be built with the kinds there are, write `needs-technique` and exactly what is missing. You may add a new kind in `tools/plated`, in its own commit, if every older dish still builds byte for byte the same: `bash tools/dish3d/same.sh`.

## 7. Truth and rules

- **You only build dishes in 3D.** Everything else in this repository belongs to somebody else. If you see a fault elsewhere, write it in your pull request and leave it as it is. For a dish you change exactly these files: `tools/dish3d/bodies/<dish>.json`, `tools/dish3d/plans/<dish>.json`, and `<dish>.glb`, `<dish>-lite.glb`, `<dish>.webp`, `<dish>.json` and `<dish>.sheet.jpg` in `tools/dish3d/ready`. A new kind changes `tools/plated`, and `tools/forge` only if it needs a new surface. Nothing else.
- The picture stays the truth. Say in the dish's notes what you had to infer: the back, the underside, how thick, how deep the vessel is.
- Only the owner's pictures in `content/menu`. No online photographs, no bought or downloaded models, no paid service.
- Do not touch recipes, prices, nutrition, allergens, the app's pages or `content/photos`.
- `content/bindings.json` and `content/plated` stay as they are. No dish built here needs a change there.
- No gradients, frames or lines around a dish, and no text in pictures.
- One run needs about 4 GB of memory. Never run more than two at once.

## 8. How to hand in

Several builders work at the same time. `tools/dish3d/METHOD.md` lists under "Shared files" the files that hold entries of all dishes. Never commit those: they are written once, when your work is joined with `join.sh`. You do not run that script. Your commits hold only files that carry the name of your dish.

Work on your own branch, `codex/3d-veg-<first-dish>`, with one commit for each dish. Open a **draft** pull request for every three to five dishes. Do not merge, do not deploy, do not force-push.

In the pull request, for each dish:
1. The sheet with the version that is live now: `tools/dish3d/ready/<dish>.sheet.jpg`, which `pack.sh` makes and your commit holds. For a dish that is not finished, only `bodies` and `plans` are committed.
2. The mark, who gave it, and the faults that remain.
3. What was inferred.
4. Triangles and megabytes, full and light.
5. The checks you ran with their results: `npm run build` first, for some tests read what it makes, then `npm run typecheck`, `npm run lint`, `npm test`, `python3 -m unittest discover tests/asset-cooked`. None of them has to wait for the joining. A check that you did not run is written down as not run.

Start now with the first three dishes of `queue-codex-vegetarian.txt`: brigadeiros, mofo gasy and arepas de queso. Work on one dish until it is right before you begin the next one.
