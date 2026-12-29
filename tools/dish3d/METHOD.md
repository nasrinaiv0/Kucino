# One dish in 3D from its photograph, piece by piece

How every dish in whole pieces is built here. Blender builds, the C++ forge finishes, Three.js shows. The owner asks for it to be hyper realistic, to match the photograph, layer by layer, with accurate angles, never dry, and without haste. Flat prints, plastic, clay, and cut-off or overlapping pieces are rejected.

A builder does the hard work: every piece you name becomes a whole, closed solid that wears the photograph on top and more of the same food on its sides. **You decide what the pieces are, what kind of thing each is and how tall.** You write one small file, `bodies/<dish>.json`.

Contents: [the folder](#the-folder) · [the way](#the-way) · [a new dish](#a-new-dish-from-nothing) · [the file](#the-file) · [when it is good enough](#when-it-is-good-enough) · [into the app](#into-the-app) · [shared files](#shared-files) · [the builder itself](#changing-the-builder)

## The folder

| Here | What it is |
| --- | --- |
| `setup.sh` | Prepares everything once, in `.cache/dish3d`. With `--system` it first installs what Blender needs from Debian or Ubuntu |
| `make.sh <dish>` | Photograph, outlines, Blender, forge, sheet. Measures a new dish from nothing |
| `turn.sh <dish>` | The dish turned in eight steps, from low and from high. With a turn, a height and a zoom: one large picture, `turn.sh <dish> 90 12 2.4` |
| `pack.sh <dish>` | The app's files in `ready/`, a picture beside the version that is live, and the checks |
| `join.sh <dish...>` | Puts packed dishes into the app. Only for the person who joins the work of all builders |
| `same.sh` | Whether older dishes still build byte for byte the same after a change of the builder |
| `bodies/<dish>.json` | **What you write.** One that is there already is a start, not a finished dish |
| `plans/<dish>.json` | What was measured or said once: the rim (`circle`, `oval`), its size (`radius`, cm), and where each numbered part lies. Commit it together with the bodies |
| `ready/` | Packed dishes that wait to be joined, five files each, all with the name of the dish |
| `queue-codex.txt`, `queue-codex-vegetarian.txt`, `queue-claude.txt` | Who builds which dish, in this order. No dish is in two of them |
| `examples/` | Sheets of three dishes, made with this folder, to compare yours with |

Everything else that is made lies in `.cache/dish3d`, which Git ignores: `seen/<dish>/parts.jpg` (the numbered outlines), `seen/<dish>/near.jpg` (the close picture, 1600 wide), `one/<dish>.jpg` (the sheet).

The photographs are `content/menu/<dish-with-hyphens>-<1 to 5>`, some `.webp` and some `.avif`. The tools read both. 1 the ingredients, 2 from straight above, 3 close, 4 the cook, 5 on the table. Only 2 and 3 are read by the tools. A few dishes lack one.

## The way

1. Look at pictures 2, 3 and 5. They tell heights, sides and shine.
2. Run `bash tools/dish3d/make.sh <dish>` and look at `parts.jpg`. A run takes two to five minutes on a processor alone, the first one of a dish longer, and it waits while two others are going on. `SEE=1 bash tools/dish3d/make.sh <dish>` stops after the outlines.
3. Look at a finished example that is most like your dish (`bodies/<dish>.json`, and make its sheet if `examples/` lacks it): `borshch_z_pampushkamy` soup, `fabada_asturiana` stew in a pot with handles, `svenska_kottbullar` plate with balls, mash, sauce, berries and slices, `sachertorte` cut cake with its visible side and cream, `fish_and_chips` fried food and a small bowl, `spaghetti_al_limone` pasta nest with cheese, `kimchi_jjigae` a full pot with everything single.
4. Write the file from the bottom up. Run. Compare with pictures 2 and 3 piece by piece. Correct. Run again.
5. Turn it (`turn.sh`). A dish that is right only from above has failed.

Every pull request that changes a `bodies` file also builds up to four of its dishes on a clean computer (`.github/workflows/dish3d.yml`) and keeps their sheets for seven days.

The sheet is 3 by 3: photograph, model from above, outlines / usual view, turned, low / close, close from behind, picture 3. It shows the dish as the app draws it: forged, slimmed and packed, in the soft light people see when it stands still.

## A new dish from nothing

Without `plans/<dish>.json` the first run looks for the vessel, an oval or a rectangle with round corners, and writes the plan. Without `bodies/<dish>.json` it writes a draft with `"draft": true`, so that there is a first sheet. Then, in this order:

1. **Check the rim** on `.cache/dish3d/seen/<dish>/vessel.jpg`: the red line must lie on the outer edge of the plate or bowl that everything stands in. If it does not, correct `circle` [x, y, radius] or `oval` [x, y, half length, half width, turn in degrees, 2] in the plan, in pixels of a picture `wide` pixels across, and run again. Do this before anything else: the part numbers depend on it.
2. **A vessel that the photograph cuts off** gets `"beyond": 1`. Its rim goes on as a whole plate outside the picture, and wears the same plate a little further round. In the sheet the missing part of the photograph is grey. Food that the edge cuts off is not completed: draw its whole outline (`line`) and say in `notes` that the rest is inferred.
3. **Say what cannot be measured**, in the bodies file, where it wins over the plan: `vessel`, `radius` in centimetres (a dinner plate 13, a bowl 8 to 10), `rise`, `food`, `soup`, `wet`, `spills`, and `air`: `"hot"` for steam, `"cold"` for mist, `null` for neither. The first guess is a plate of 13 cm.
4. **Name the pieces**, take `draft` away, and go on as with any dish. `pack.sh` refuses a draft.

If no vessel is found, a line with `CHECK` says so. A board, a tray or a leaf without a rim needs `rect`, `tray` or a drawn `rim`: see `../plated/README.md`.

**Numbers stay the same everywhere.** The outline model can answer a little differently on another processor. The plan therefore keeps where each numbered part lies, and every run gives each part its own number back. A part that your `bodies` file uses is kept with its whole outline and drawn from it where it is not found again, so hand in the `plans` file with it. A line with `CHECK` names what is still missing: draw it.

## The file

`{"vessel":"plate","food":.86,"rise":.3,"layers":[],"bodies":[...]}`. Keys you leave out stay as in `plans/<dish>.json`. Never change `circle` or `oval` after you have read part numbers, or they change too.
- `notes`: what you had to infer, and what is still wrong. Nothing reads it but people.
- `vessel`: `plate`, `rim` (soup plate), `deep`, `bowl`, `round`, `cup`, `clay`/`pot` (thick casserole), `pan`. `food`: where the flat floor ends, share of the radius. `rise`: height of the bed, cm: soup .3 to .5; plates .3.
- `soup`: true for anything lying in liquid: the liquid is then the photograph itself, with your pieces swimming in it. For a plate leave it out: the plate is cleaned of all food and shadow, so **every bit of food must be in `bodies`**.
- `bank`: how many cm of bare wall stand above the food (pots and bowls: read it from 3 or 5, most often 1 to 2). `band`: {"colour":[196,150,66],"wide":.17,"in":.03} a gilded or painted line at the very edge, cm.
- `wipe`: `[[[x,y],...]]` outlines of printed leftovers to clean away. `outside`: [r,g,b] of the vessel's outside, if it differs from its rim.

Each entry of `bodies`: `name` (one word; same food, same name), `kind`, `where`, and what you want different from the kind.
`where` is a list, one item per piece: a part number `7`; several numbers that are one piece `[7,12]`; `{"circle":[x,y,r]}`; `{"line":[[x,y],...]}` an outline you draw, 8 to 30 places; `{"parts":[..],"less":[..]}`. Places are pixels of parts.jpg. Draw what parts.jpg missed, and split what it joined. Do not name dark gaps, shadows or shine as pieces.

| kind | for | say |
| --- | --- | --- |
| `ball` | meatball, dumpling, potato, tomato, egg yolk, scoop | `tall` .92 (height as share of width) |
| `lump` | braised meat, chicken, crouton, falafel, nugget | `tall` .7 |
| `log` | bean, sausage, roll, prawn, croquette, batter-fried fish, gnocchi | `tall` .85, or `high` in cm |
| `fish` | whole fish, fillet that thins out | `high` |
| `stick` | chips, batons with straight edges | `tall` |
| `slab` | cut cube, steak, slice of meat or sausage, tofu, toast, cutlet | `high` in cm, `edge` .05 sharp to .4 soft, `round` .1 to .5 |
| `slice` | cucumber, tomato, lemon, onion ring, radish, boiled egg half | `high` .3 (its rim colour goes round the side) |
| `leaf` | leaves, herbs that show singly, ham, cabbage | `high` .07; bends over what is below |
| `mound` | mash, rice as one heap, cream, yogurt, puree, salad base | `high`, `full` .3 domed to .9 flat-topped, `slope` 1 soft to .4 steep |
| `pool` | sauce on a plate; first in the list | `high` .22 |
| `heap` | berries, peas, chickpeas, small balls in a pile | `size` of one, `high` of the pile |
| `threads` | noodles, spaghetti, sauerkraut, glass noodles; put a `mound` with `"shade":.55` under it, same `where` | `size` thickness: spaghetti .24, udon .45; `layers` 4; `long` 26 |
| `strew` | rice grains, grated cheese, chopped herbs, sesame, pepper, crumbs, nuts; last in the list | `shape` grain ball flake herb shred crumb cube needle; `size`; `count`; `cover` share of the area; `pick` light dark green red yellow (lies where the photograph has that colour); `tone` [r,g,b] for very fine things; `apart` |
| `prism` | a cut piece of cake, pie, lasagne, strudel, terrine whose cut side is seen: `corners` = its TOP outline on parts.jpg, `high`, and `faces`: `{"corners":[top left, top right, bottom right, bottom left],"edges":[which sides of the top wear this picture, 0 is from corner 0 to 1],"mirror":[..]}` | no `where` |
| `boat` | lemon wedge, fruit wedge cut face up | `tall` .5 |
| `paper` | baking paper, parchment, foil, a napkin or a banana leaf under the food; first in the list | `sort` paper, foil, cloth or leaf; it bends over the rim, creases and lies flat under the food by itself |
| `cup` | small round bowl standing on the plate; what is in it are normal bodies after it | `high`, `full` how full |
| `lug` | handle of a pot or pan, outline drawn from inside the wall outwards | `high` |

More keys for any: `finish`: `fried`, `crumb` (breadcrumbs), `chip` (chips, roast potato), `baked`, `meat`, `wet`, `glaze`, `cream`, `matt`, `raw` (sets shine, grain, roughness and browned edges in one go; **always set one**). Single values win over it: `rough` .2 mirror to .7 chalk, `crag` 0 smooth to .1 craggy with `grain` its size in cm, `brown` 0 to 1 browned edges. `sink` share of its height under the soup (.45). `step_up` 1, 2: lies on top of the others whatever the outlines say; -1 below. `own` 1: one even colour per piece. `side_tone` [r,g,b]: colour of its sides, when they differ from the top (the white of a sausage cut, a crust). `mixed` 1: the piece itself has two colours, keep both. `hollow` {"parts":[..],"deep":.6}: a bite or opening. `calm` 0 to 1: takes photographed shadow out of folds of pale food. `gain` 0 to 2.5: how strongly the measured folds show. `shade` .5 darker. `whole` 1: the outline is complete, add nothing under neighbours. `lean` 0 level, 1 follows what it lies on. `at`: height of its foot in cm above the floor, for something that must float over others.

### More keys: metal, clear food, lace, open folds, clean walls
All are optional. A file without them gives the same model as before.

**For the whole dish** (beside `vessel`):
| key | for | example |
| --- | --- | --- |
| `metal` | A plate or pan of metal. `sort`: `spun` (turned on a wheel, scratches run round the middle), `brushed` (scratches run one way, `turn` in degrees), `iron` (black cast iron, only its outside changes). The sweep of light is made by the app's light and moves when the dish turns, so give the BARE colour in `tone`, not the bright streak. `strong` .72 mirror, `worn` .5 stains, `lines` .5 scratches, `rough` .34; for iron `grain` 1 | `"metal":{"sort":"spun","tone":[176,150,112]}` |
| `walls` | The inside wall of a bowl or pan without vertical streaks. `1` takes its colours from the photograph; `tone` gives one colour; `round` 24 (less = softer round the wall), `grain` .03, `steep` .5 (where the floor begins) | `"walls":1` or `"walls":{"tone":[34,30,28]}` |
| `tray` | A straight tray with a raised frame and wood grain instead of a round vessel. `line`: its four outer corners on parts.jpg, or `size` [wide, deep] in cm with `at` [x,y]. `high` 1.8, `floor` .5, `wall` .7 (width of the frame), `edge` .07, `tone` [30,27,26], `grain` 1 | `"tray":{"size":[27,18.2],"high":2,"wall":0.75}` |
| `join` in each entry of `extras.handles` | The handle grows out of the wall and wears the pan's own skin: no gap, no black spikes | `"extras":{"handles":[{"outer":[..],"inner":[..],"tall":0.95,"drop":0.5,"join":1}]}` |

**For a piece in `bodies`**:
| key | for | example |
| --- | --- | --- |
| `clear` | Light passes through: glass noodles, shirataki, jelly, bubbles, rice cake. Share that the eye sees through: .1 milky rice cake, .4 to .6 glass noodle, .8 bubble. Works on every kind, `threads` and `strew` too | `"clear":0.55` |
| `lace` | A thin, uneven crust of batter that stands out from the sides, with holes. `1`, or say `reach` .4 (how far it stands out, cm), `open` .3 (share of holes), `over` .06 (how much of the TOP it covers; the photograph shows the crust there already), `sheets` 3, `hole` .5, `clear` .45, `tone` [252,234,196], `most` 26000 triangles | `"lace":1` or `"lace":{"reach":0.55,"open":0.45}` |
| `flap` | A sheet folded over, open at its sides: meat, fish cake, leaf, omelette. `edge`: the line on parts.jpg along which it turns over. `gap` .45 cm open at the turn, `mouth` at the far end, `under` 1 (how far the lower leaf reaches, share of the upper; past it the upper one comes down to the plate, over `fall` .22). `high` is both leaves and the gap together | `"high":1.3,"flap":{"edge":[[300,790],[420,850]],"gap":0.45}` |
| `curl` | An edge that lifts. One or a list. `edge` line, `high` .5 cm, `wide` 1.2 cm from the line, `bend` 1.7 | `"curl":{"edge":[[520,1380],[620,1500]],"high":0.6,"wide":1.5}` |
| `frill` | The wavy edge of a very thin slice. `high` .3, `long` 1.4 (length of a wave), `wide` 1.1 | `"frill":{"high":0.3,"long":1.3}` |
| `smooth` | 0 to 1: round all over, without the ridges along the middle of a `log` or `ball`: rice cake, gnocchi, sausage | `"smooth":1` |
| `wrap` | The sides wear the top's own picture folded down over the edge: no streaks and no repeating bark. A number under 1 folds it slower. Not for a piece whose sides have another colour (`side_tone`) | `"wrap":1` |
| `cut` | `paper` only: straight edges, whatever lies on it. How loosely they follow the outline, cm | `"kind":"paper","cut":0.4` |

New kind `film`: juice, oil or syrup on a plate that ends in nothing, without a hard outline: `{"name":"juice","kind":"film","where":[7],"high":0.04,"soft":0.5,"clear":0.55,"tone":[150,84,30]}`.
New `strew` shapes: `sesame` (a flat drop with a point; `size` .3) and `bubble` (half a ball on the soup; with `clear` .8): `{"name":"sesame","kind":"strew","shape":"sesame","where":[..],"count":25,"size":0.3,"pick":"light"}`.

Limits: `texture budget` in the output: put `"sheet":1840` in the file. One food name may have 140,000 triangles; if `Too big` comes, use two names or `"most":165000`. `lace` costs about 35,000 triangles a piece: use it on the two or three pieces that show it best.
What these keys add is a guess wherever the photograph from above does not show it: how far a fold stands open, how far lace stands out, the height of a tray, the inside of a wall. Take it from 03 and 05, and say so.

### What makes it right
- Lines that begin with CHECK name slips: a part in two entries, a large part in none. Correct them first (a `hollow` and its filling may share parts).
- What is inside or under another food must not lie on top of it: jam or sauce under berries (`pool` first), filling below the edge of its crust (`hollow` with the filling at a larger `sink`), a halved ball as `boat` with the whole cut face up.
- One food in two colours is two entries with two names (potato that turned red in borscht, a browned and a pale dumpling), each with its own `side_tone`. Smooth food (mash, cream, dough, egg) has no grain: finish `cream`, `crag` 0.
- Heights from 03 and 05: a slice of cake 5 to 7 cm, meatball 3 to 4, chicken piece 2 to 4, chip 1.2, rice heap 2.5 to 4, a leaf .1. Too flat is the most common fault; the low view must look like 05.
- Everything a hand could pick up is its own piece. Fine things are `strew`, never left out: herbs, cheese, pepper, sesame are what makes food look real.
- Up to about 60 pieces in entries plus strewn things. In a soup raise everything that is clearly seen, not only the large chunks.
- A whole pie, tart, pizza, bread or cake: one `slab` with `round` .1 to .3, or `mound` with `full` .85, and its toppings on it.
- A bed of rice under a curry: `mound` finish matt with `strew` grain on its visible part; the curry: `pool` or `mound` finish wet with `step_up` over it, its chunks as pieces.
- Numbers after `photograph` and `model` in the output are each food's colour: they should be close. If one is far off, the outline holds something else, or `side_tone` or `tone` is wrong.
- What was not seen in any photograph (the back, the underside) you may leave to the builder.
- If the dish cannot be built with these kinds, say `needs-technique` and exactly what is missing. Do not hand in a dish you would not take for a photograph from two steps away.
- After the model is made, a C++ step retouches it: it darkens the hollows, brings out texture, sets the dark, middle and light places to the photograph's colours, and gives broth its raised edge and shine. It measures how much by itself; do not work against it with `shade` or darker `side_tone`. In the output, `texture`, `folds`, `darkest`, `contrast` and `strength` should be near the photograph's.
- Say in the file how wet the dish is: `wet` .9 for soup and sauce, .5 for moist, .2 for dry; from .75 on what lies between the pieces is treated as poured. `spills`: `sauce`, `crumbs` or `nothing`. `fat` 0 to 1: droplets of fat on a soup (.5; 0 for cream soups and cold ones).
- The sheet uses the soft light people see when the dish stands still.

### More keys, second set. All are optional; a file without them builds exactly as before
Places are those of parts.jpg, unless it says `03`: then they are places on the close photograph made 1600 wide (`.cache/dish3d/seen/<dish>/near.jpg`).

**Sides the camera did not see**
| Key | What it does | Example |
|---|---|---|
| `flesh` | What a piece is made of under its skin, one layer or several, the later over the earlier. `line`: a clean patch to take it from (`"from":"03","cm":.0052` for the close picture: `cm` is one of its places in centimetres). `tone` its colour, `strong` how much grain. `upto`/`above` (share of the height) or `below` (cm above the foot) say where it lies; `near` a line of places and `wide` cm: only along that edge. `soft`, `ragged`, `wave`: how its border runs. `fibre` 3 and `turn`: long fibres. `over` .6: also steep places that the photograph reached. Over 1 it paints the top as well | `"flesh":[{"line":[..],"tone":[190,130,114]},{"tone":[36,31,30],"below":0.17}]` |
| `from` | How steep a place may be and still wear the photograph (.3; .4 to .6 for a side that would show streaks) | `"from":0.45` |
| `blind` | Outlines inside a piece where the photograph shows a neighbour, a lamp or a shadow. There it wears its flesh. On `strands`: there they wear `tone` | `"blind":[[[..],[..]]]` |
| `prism`, `corners`, `faces` on a `slab` | The real cut end. `corners`: the piece's corners in order. Each face: `"from":"03"`, its four `corners` on the close picture (top left, top right, bottom right, bottom left) and the `edges` (0 is from corner 0 to 1) that wear it; `mirror` for one that would run the wrong way. With `"face_tint":[1,1,1]` it keeps the photograph's own colour | fish, cake, terrine, layered pastry |
| `unshine`, `even_skin` | 0 to 1. Takes white lamps out of a glaze; brings roast skin that lies in shade up to the usual brown | `"unshine":0.6` |
| `as_lit` | 1: the piece keeps the photograph as it is. Use it when cream, rice or china gets tan or pink blotches | `"as_lit":1` |
| `hold`, `only_light` | `hold` 1: its colour is told in the file, the measuring leaves it alone. `only_light` 1: for a piece of two materials; only its lightness is matched | |
| `hollow.lines` | Valleys drawn as outlines instead of parts | `"hollow":{"lines":[[..]],"deep":0.2}` |
| `beneath` | On `strew`: the name of a piece it lies under. Rice under a fish: draw its place a little way under the fish | `"beneath":"eel"` |

**Noodles, shreds, strings**: kind `strands`, `where: [{"paths":[[[x,y],[x,y],..],..]}]`, the lowest thread first; each lies on those before it.
`size` cm thick, `flat`, `square` 0 to 1 (cut with a knife), `sides`, `stiff` (.8 soft, 2.5 a dry shred, 9 a straw), `pile` cm: no thread lies higher than this over the bed, `ends`: `dive` (tucked in), `cut` or `root`, `mixed` how much of the photograph's colour along the line, `clear` for glass noodles (.35 to .5), `on` 1: on top of all earlier threads.
`cloth`: the skin of the thread from the close photograph: `{"corners":[4 places on 03, along the thread first],"long":1.35,"even":0.35,"strong":0.8,"grey":1}`. It shows bran, pores and fibres that no colour alone can. `grey` 1 for a food of one colour.
`ties` winds a thread round a bundle: `{"from":[..],"to":[..],"half":57,"turns":11,"high":1.0,"tilt":-16,"round":0.16}`.
Draw the threads you can follow, then add inferred loops below them. Twenty drawn ones with a dark `mound` inside are better than a hundred random ones. `strew` has the shape `plump` for cooked short rice.

**Thin batter**: `batter` on the fried piece. The piece itself is the bare food, drawn about .25 cm slimmer than the photograph's outline; the coat grows out of it in glassy blisters, leaves it bare in places, and has round frills with holes.
`cover` .93, `clear` .5, `frill_clear` .45, `photo` 1 and `photo_hides` .88 (from above it is the photograph), `spots` `[[x,y,r],..]` the frills that can be seen, `many` 18 and `reach` .36 the inferred ones round the sides, `bead` .054, `melt` .03, `flat` 1.6, `holes` .36, `keep`: a line where the food stays bare (the tail), `light` `[1,1,.92]` corrects its colour, `most` triangles.
A film along the edge of a vegetable: `"batter":{"shell":0,"many":0,"rim":0.2,"rim_high":[0.88,0.3],"bead":0.042,"flat":1.8}`. (`whisk` and `crust` are older tries; they look like threads and grated cheese.)

**Vessels**
| Key | What it does |
|---|---|
| `"china":[238,236,232]` and `china_shade` `{"deep":.05}` | Plain white china in one neutral white, without a dark line; a little shade where it turns up |
| `"metal":{..,"photo":0.8}` | An engraved, hammered or stained vessel: the sheen of metal with the photograph's own colour and relief |
| `metal` on a body: `"metal":{"sort":"brushed"}` | A handle, rivet or skewer of metal. It keeps its own colour from the photograph or `side_tone` |
| `"own_rim":1` | The rim told in the file is used, not the traced one (it bulges where a handle or skewer crosses the edge) |
| `broth` `{"clean":.7,"wide":.7,"deeper":.25}` | Takes lamps and prints of food off a broth; `deeper` darkens it as clear broth is |
| `bodies` together with `rect` | Works for boxes and trays too; `fill` cm is the floor, `"bed":false` leaves the old bed out |

### Learnt
- Thin meat: `high` .1, `edge` .05, `frill` high .1, and a low marbled bed under it. A thick slab with a soft edge looks piped. Its edge is paler than its middle.
- Even skin (duck, roast): `even_skin` before anything else, then `unshine`; the side wears skin only down to where the fat begins, told with `below`.
- A smaller outline inside a larger one always takes the photograph. A layer that shall stay hidden must be the larger one, or it steals the picture of the piece on it.
- Do not save on texture. The packer of the app brings a 15 MB file to about 1.5 MB. Save only what nobody can see.
- The picture stays the truth: whatever it shows keeps its own pixels and warmth. Told colours are for what it does not show.

## When it is good enough

Somebody who did not build the dish judges it: another session or another person, without hearing the builder's opinion. Give them pictures 1 to 5, the sheet and the turned views. They answer:

| Question | Must be |
| --- | --- |
| Would you take it for a photograph from two steps away, at the usual view? | yes |
| Shape, height and place of every piece against pictures 2, 3 and 5 | right |
| From low, from behind and close | no flat, open, stretched or cut-off piece |
| Colour and appetite | as warm and fresh as the photograph |
| Better than the version now in the app, side by side, if there is one | clearly |
| Mark from 1 to 10 | **8 or more, and no fault that blocks** |

**The mark.** 10: taken for a photograph from every side. 8: real food at a glance and also close, small faults only. 6: the right pieces, but one thing plainly looks computer made. 4: wrong shapes, wrong colours or missing food.

**What the checker goes through,** each time in this order:
1. Is food missing, in the wrong place, the wrong colour, too flat or too tall?
2. Is the vessel whole, with its rim and handles, free of table and of printed food? Does the sauce stand as high as in picture 5?
3. Do the sides look like the same food? Streaks, one flat colour, stripes that stop at the edge and bark-like wrinkles are faults.
4. Does it shine as it should: broth clear, glaze smooth, bread matt?
5. Does anything float, sink or cut into another piece? Look at the foot of each piece from low.
6. The same again close, from the front and from behind.

**Not good enough, seen in dishes that are begun here.** Each of these keeps a dish below 8:
- *The back and the sides are one flat brown wall* (strudel). A cut or baked side shows layers, crust or crumb all round: `flesh` in layers, or a `face` from picture 3 on every side.
- *The cut face is missing from above* (strudel). Where picture 2 shows the filling, the model shows it too: a `prism` whose `faces` cover that side.
- *Powdered sugar ends in hard-edged patches, like stickers* (æbleskiver). Sugar, cocoa and flour thin out towards their edge and lie only on what points up: two or three fine `strew` entries, dense in the middle and sparse further out, not a `pool` or a printed part.
- *White food is grey* (whipped cream, coconut cubes). Cream, rice, coconut and china stay as light and warm as in the photograph, also in shade: `as_lit`, a light `flesh` for the sides, no dark `side_tone`.
- *The main food lies flat on the plate like a print* (the draft of rosti). A food that fills the plate often gets no part number, so the draft leaves it as ground. Draw its outline with `line` and give it its height.
- *Streaks run down a pale side* (coconut cubes). The photograph was stretched there: use `from`, `flesh` or a `face`.

Each fault is written down with its place, the `name` of its entry, whether it blocks, and the key that would repair it. A black frame round the view from above and a plain table are not faults. A dish below 8 is repaired and judged again. If it does not get there, it is handed over as not finished, with its faults. It is never packed to be done with it.

## Into the app

`bash tools/dish3d/pack.sh <dish>` writes five files into `tools/dish3d/ready`: `<dish>.glb`, `<dish>-lite.glb`, `<dish>.webp`, `<dish>.json`, its entry, and `<dish>.sheet.jpg`, the sheet with the version that is live now, for whoever looks at the pull request. `join.sh` takes the sheet away again. The entry holds the digest of picture 2. If that picture changes, the app goes back to photographs until the dish is built again. The app itself does not change yet, so all checks of the repository pass before and after.

**All that one dish writes in the repository,** and all that its commit holds:
- `make.sh`: `tools/dish3d/plans/<dish>.json`, and for a new dish the draft `tools/dish3d/bodies/<dish>.json`.
- `pack.sh`: the five files in `tools/dish3d/ready`.

Everything else lies in `.cache`, `build` and `node_modules`, which Git ignores. If `git status` shows anything more, take it back.

## Shared files

Several builders work at the same time. These files hold entries of many dishes, or belong to everybody. **A builder never commits a change to them:**

| File | Who writes it |
| --- | --- |
| `content/plated/plates.json`, and the models and pictures in `content/plated` | `join.sh`, from `ready/` |
| `tools/dish3d/queue-*.txt` | `join.sh` takes a joined dish out. Otherwise only the owner's coordinator |
| `docs/engineering/change-log.md` | Whoever joins. Builders write what is worth telling in the pull request |
| `content/bindings.json` | Nobody, for a dish made here. See below |
| `tools/plated/dishes.json`, `tools/plated/marks.json` | Nobody. They hold the older dishes. A dish made here lives in `bodies/` and `plans/` |
| `content/menu`, `METHOD.md`, `examples/`, the scripts of this folder | The owner's coordinator |

**Joining.** One person, on the branch where the work of all builders comes together, never two at the same time: `bash tools/dish3d/join.sh <dish...>`, or without names for all that are ready. It compares every file with its entry and every entry with its photograph before it moves the first one. Then it moves the models into `content/plated`, writes `plates.json`, takes the dishes out of their queue and runs the checks. After that come the entry in the change log and `npm run build && npm run check`. Some tests read what the build makes.

**Bindings.** `content/bindings.json` pins only the recipes with step-by-step cooking and their ingredients (`content/cooked`, `content/raw`). Dishes made here are not in it. So a dish in 3D never changes it, and `tools/bindings.ts` is not run. If a check about bindings fails after your work, something outside this folder was touched: take that back.

`spills` and `fat` are kept with the plan. The forge uses `soup`, `wet` and `fat`. The app does not show loose crumbs yet.

## Changing the builder

If a dish cannot be built with these kinds, write `needs-technique` and exactly what is missing. A new kind or key goes into `tools/plated`, in a commit of its own, and must leave older dishes as they are. `bash tools/dish3d/same.sh` builds every dish that was measured on this computer with the last commit and with your change, and compares them byte for byte, before and after the forge. Measure at least the three of `examples/` first. After committing, compare with the commit before: `same.sh --against HEAD~1`.
