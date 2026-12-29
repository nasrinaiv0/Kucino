# Dishes in 3D from one photograph

**To build a dish, go to [`tools/dish3d`](../dish3d/METHOD.md).** It holds the way that is used now, in whole pieces, with everything needed to run it. This page tells how the scripts behind it work, and the older ways.

These scripts raise a dish of the menu from the owner's own picture of it, taken from straight above. The app shows the result on the page of a dish that is coming soon. They run on a developer's computer; the app and the build only use what is in `content/plated`.

## The layers

1. **Look** (`see.py`). A small depth model says how high each part of the picture stands. A second model finds the outline of a large piece that is pointed at. Nothing is drawn or invented: both only measure the photograph.
2. **Throw the vessel** (`vessel.py`). Bowl, plate, stone pot, iron pan or steamer, turned from a profile that starts at the rim seen in the photograph. Inside it wears the photograph, so the pattern of a bowl is its own. Outside it wears a glaze in the colour of its rim.
3. **Raise the food** (`raised.py`, `solid.py`, `skin.py`). The food becomes a surface with the measured heights. Lamp spots and broad shade are taken out of its colour, because the app brings its own light. Broth stays level and wet around what lies in it.
4. **Set the pieces** (`raised.py`). A large piece, such as a slice of pork, can be a solid of its own.
   - In a heap (`heap.py`) every piece is a closed solid. It is let down until it rests on the pieces below it, and loose nuts and seeds (`crumbs.py`) stand on it one by one.
   - Tied blocks (`tied.py`) show their layers. The sides come from the close picture of the same dish, and the cord is laid on as strands.
   - What the camera did not see of such a piece wears its own skin, continued by `grow.py`: small squares of the photograph that agree with their neighbours. No picture is made up.
   Some dishes are nothing but pieces. Their lines are read off the photograph once, by eye and by outline, into `marks.json`; `setting.py` then sets each piece on its plate. `slices.py` makes slices that lean on each other, `balls.py` balls with their sauce, mayonnaise, laver and bonito, and `quilt.py` sews more of a skin from what the photographs show of it.
   `steamers.py` sets dumplings in bamboo steamers, each a vessel of its own, and `buns.py` fills flat breads. Both use `eye.py`, which knows where the camera hung, `side.py`, which unrolls an upright side from the close picture, and `upright.py`, which joins that side to the top seen from above.
   A vessel need not be round: `oval.py` draws the same profiles inwards along any smooth closed rim, and `boat.py` folds a boat of thin wood.
   Food that reaches past the rim, a hollow roll, small bowls on a tray and walls between wells are set from their own parts (`marks.py`, `over.py`, `spreads.py`), see [below](#past-the-rim).
   A dish on a board, in a box or on a tray: `rect.py` turns the picture straight, `tray.py` builds the vessel, and `served.py` lays each piece on it as a solid of its own, shaped by `laid.py`. Cold noodles in a frame have a file of their own, `zaru.py`, and `beside.py` stands small bowls next to a dish.
5. **Stand the extras beside it** (`extras.py`, `mend.py`). Loop handles, a tray under the bowl, slivers laid over the food. Their outlines are traced on the photograph, and they wear it.
6. **Finish in C++** (`../forge`). Rounds edges, adds fine relief, and works out where light is shut out and where it passes through. It also paints where the food is wet and where it stays dry, and picks the colours that may spill.
7. **Slim, pack and picture** (`../plated.ts`). `../slim.ts` takes out triangles that move a surface by less than a tenth of a millimetre, and makes the pictures as large as a phone can show. `../mend.ts` turns corners that would then light a large triangle from the wrong side. A full and a lighter model, and a still for phones without 3D.

`make.py` picks the way a dish is built from the words in its `dishes.json` entry, and writes the model.

Three.js then lights the dish, with steam or cold mist over those marked in `dishes.json`. Sauce leans and ripples when the dish is turned fast, and drops go over the rim if it is moved too much. Dishes without sauce lose a few crumbs instead. The dish is full again a moment later.

## In whole pieces

`bodies` in a plan names whole, solid pieces (`bodies.py`, `coat.py`, `strewn.py`, `wisps.py`, `paper.py`). This is the way for every new dish. Its kinds and keys are told in [`METHOD.md`](../dish3d/METHOD.md).

## Built in layers

The way before that one (`layers.py`). The dish is built from the bottom up: the vessel, the bed (sauce, rice, soup), then each piece of food as a closed solid of its own, then what lies on top.

1. `edge.py` traces the true rim on the photograph, so a hand-measured circle only has to be near.
2. `parts.py` finds and numbers every piece (`parts.jpg`). A plan names these numbers, or draws an outline where none was found.
3. `layers.py` raises each piece on whatever lies below it, and lets thin things such as a leaf bend over it. The top wears the photograph. The sides wear a skin sewn by `quilt.py` from many cuts of the same food, because no camera saw them.
4. Where the photograph shows a cut side, as on a slice of lasagne, that picture is worn on all four sides, and `setting.py` cleans the plate under it.

All layers share about 190,000 triangles before the finish. A finished dish may have 320,000; phones that cannot keep up get a copy with 70,000 at most.

| Key in `layers` | Meaning |
| --- | --- |
| `name` | One word for the food. Pieces with the same name share a skin |
| `parts`, `lines`, `less` | Numbers on `parts.jpg`; outlines drawn on the crop; numbers cut out again |
| `join` | The parts are one body, such as a sliced breast |
| `stand` | Height over what lies below, in centimetres |
| `crown`, `round`, `belly` | How domed the top is, how soft its edge, how far the sides bulge |
| `gain`, `crag`, `rough` | Strength of the measured grain, roughness of the shape, how matt it is |
| `steep` | How much of the dark photographed edge is replaced by a built side; 0 keeps all |
| `lean`, `thick` | How far the piece follows the measured tilt; its thickness if it lies hollow |
| `face`, `hide`, `move` | Corners of a photographed cut side; the parts that show such sides; where the piece is set down, in centimetres |

### Metal, clear food, lace and folds

All of these are optional, and a plan without them gives the same model as before. `wares.py` holds what a vessel is made of, `folds.py` what bends, `wisps.py` what is thin.

| Key | Meaning |
| --- | --- |
| `metal` (whole dish) | `sort` spun, brushed or iron, and its bare `tone`. The viewer draws the sweep of light, so it moves as the dish turns |
| `walls` (whole dish) | The inside wall wears a picture laid out along it, not the stretched photograph |
| `tray` (whole dish) | A straight tray with a raised frame: `size` or its corners as `line`, `high`, `wall` |
| `clear` | Share of the light that passes through a piece. It is drawn last, in a material of its own |
| `lace` | A thin crust of batter with holes that stands out from the sides |
| `flap`, `curl`, `frill` | A sheet turned over that stays open; an edge that lifts; a wavy edge |
| `smooth`, `wrap`, `cut` | Round without ridges; sides that wear the top folded over the edge; paper with straight edges |
| `film`, `sesame`, `bubble` | A kind for thin juice that ends in nothing; two shapes for `strew` |

How far a fold stands open, how far lace reaches, how high a tray is and what a stretched wall looks like cannot be seen from above. The plan says it, after the owner's other pictures.

`wide` says how many pixels across the picture was when the plan was measured (1600 if left out).

A material may carry these words from the forge, and `apps/mobile/viewer` follows them:

| Word | Meaning |
| --- | --- |
| `moist` | The shine picture says for each spot how wet it is: a film in red, roughness in green, liquid in blue |
| `clear` | The eye passes through: glassy noodles, a film of juice. The corners say how much |
| `poured` | The bumps on its liquid are the liquid's own |
| `metal` | How much of a mirror, how worn, how clear the scratches, and which way they run in degrees (-1: round the middle) |

Models whose extras say `forge` have been through it already, and `plated.ts` only slims, packs and pictures them.

What is inferred: the sides and undersides of all pieces, whatever lies under them, and the back of a slice. Heights follow the owner's other pictures of the dish by eye.

## What cannot be known

One picture from above does not show the outside of a bowl, the far side of a piece, or what lies under it. Those are filled in from the kind of vessel and the nearest colour. A steep side stretches the picture, so `rise` is kept low enough that no streaks show, and the viewer breaks up what is left of them.

How wet a dish is, and what it spills, is judged from the picture: smooth level sauce, small lamp spots and strong colour count as wet, pale grainy food as dry. Nobody measured it. The outline of the food in the picture decides where drops may fall over; how thick a sauce really is cannot be seen.

In a heap, the hidden part of an outline is traced by hand where the visible part points to. How thick a piece is follows from how wide it is. For tied blocks the overhead picture shows no sides, so all four sides are the one side in the close picture, turned over at each corner. Their height is a third of their width, and the knot is a plain overhand knot. The skin under the cord takes the colours beside it.

The plate under a heap is given the sauce that can be seen all round it. The glaze of chicken and pork is made about a tenth deeper than in the photograph, because its lamps, which are taken out, had lightened it. The clay pot's depth is that of a common casserole, and its two handles were traced but how high they reach is a guess.

- **Char siu:** how steeply each slice leans is worked out from what it touches. A face that lies under the next slice, and a crust turned away from the camera, wear a mirrored part of the same meat. How the plate is made underneath is a guess.
- **Takoyaki:** a ball shows its top only. Its lower half wears skin cut from the close picture of the same dish, in the light of the overhead one, and the sauce is let run a little further. The boat's height, its outside and how the bonito stands follow the picture of the dish on a table; about a third of the flakes are second copies set on edge, as that picture shows more than can be seen from above.
- **Dim sum:** the wrapper of a siu mai is the front of the one in the close picture, wound three times round each. The far side of a dumpling folds its own top down. How high the dumplings and the steamers stand follows the picture of the table. The sauces, tea and pickles beside them are left out.
- **Roujiamo:** the torn edge of the lid and the side of the lower half come from the close picture, without the juice that ran down there. So does the upright front of the filling, which cannot be seen from above: every bread wears the filling of that one bread, begun at another place. Two breads lie on the edge of the next one, as in the photograph; how far they lean is a guess. Bread and meat that lie under something are a mirrored part of what shows beside them. The noodles, garlic and tea are left out.

Under a slice of sushi lies pressed rice that a picture from above hardly shows. Its size, and how far the slice hangs over it, follow the owner's close picture. The same goes for the height of a box or tray. Under the noodles the bamboo mat goes on along its slats, and under a leaf or a strip of seaweed the food goes on as it was beside it. How the strips of seaweed bend from one another down to the noodles is inferred, and so are the black sides of the frame and the feet of the box, which follow the owner's scene pictures.

What was filled in beyond that, dish by dish:

- `peking_duck`: how steeply the slices lean (1.5 cm over their width) is read from the close picture of another plate. Their backs wear the skin at their edge.
- `okonomiyaki`: a turner lies over the rim, and steam over the far side. Both spots show the same pan a little further round. The side of the pancake wears the edge of its top.
- `patbingsu`: the height of the bowl and the tray, the outside of the bowl, and the floor of the tray under it.
- `tonkatsu`: the dab of mustard on the rim is left out, as it lies across the edge of the plate. The plate beside it covers the spot.
- `palak_paneer`: its outside is beaten copper, as in the close picture. The scene shows a brass one. How high the handles reach is a guess.
- `three_cup_chicken`: the depth of the pot and the thickness of its handles. The woven mat under it is left out. Steam over the far wall is covered with the same wall a little further round.

For dishes that reach past the rim, this is filled in as well: the underside of a leaf, a fish or a roll wears the photograph folded back under its edge; the vessel goes on under its food in the colour and speckle it has further round the ring; the height of a leaf over the plate, of a roll and of the small bowls is read off the side views of the same dish, not measured. Nobody photographed the inside of a roll beyond its open ends, so it carries on in their colour.

Two dishes show more of their sides than a photograph from above can tell:

- **Pav bhaji.** The buns stand on a steel tray of their own that runs out of the photograph. What is missing of the tray is its other half, turned half round. The steel under the buns, the outside of both trays, the depth of the wells and the height of the buns are inferred. The upper sides of the buns are real; lower down they go on in crumb and crust from the same buns.
- **Xinjiang lamb skewers.** The tops of the chunks are real. Their sides, and the parts another skewer covers, are laid from small patches of the same meat and fat. Chunks that cannot be seen at all are taken to be like the ones that lie on them. The bread under the meat, the pattern of the tray behind the handles, the twist of the irons on their far side and all heights are inferred.

## Past the rim

A dish with `over` in `dishes.json` is not one skin in a vessel but several closed parts, laid from the table up.

- `marks.py` finds the outline of each part, under the points given or along a drawn edge.
- `over.py` holds the parts: `slab`, a closed piece with a round edge and a true underside, and `ringed`, a plate that goes on under what lies on it.
- `spreads.py` lays them. `kind` picks the way: `parcel` (a fish on a leaf over a plate), `rolled` (a pancake rolled to an open tube, on a tray with small bowls), `wells` (a pressed tray with walls between its wells) or `skewers` (skewers over a flat bread on a round tray).
- `near.py` looks at a small part of the photograph more closely, for pieces too small to measure on the whole picture. `near` in `over` names each part with its `circle` and `marks`.
- `skewers.py` threads chunks on flat irons, and has `chunk`, a lump with upright sides. `rolls.py` sets rolls on a tray of their own.
- `wrap.py` makes a skin for the sides of a chunk from patches of the photograph around its top, so that no side shows a stretched picture.

Places in `over` are given on the photograph 1600 wide, like `circle`, and heights in centimetres. `spare` says how much wider than the rim the crop is. A third number after a point picks one of the four answers of the outline model.

## What to install

`bash tools/dish3d/setup.sh` does all of this: Python 3.13 with the packages of `tools/dish3d/requirements.txt`, and in `.cache/dish3d/eyes`:

| File | From | Licence |
| --- | --- | --- |
| `depth.onnx`, Depth Anything V2 Small (SHA-256 `eca72971aea64216d767c70c534160de53b5435b588d362bac6dbd5a73f9bf1e`) | npm `img-auto-parallax` 0.3.3 | Apache 2.0 |
| `mobile_sam.encoder.onnx` (SHA-256 `37326714456ecfae9dada1c9ca4aaf314e7190da7b2e0f18763666c3b8db6ed8`) | npm `@geti-ui/smart-tools` 1.7.1 | Apache 2.0 |
| `sam_vit_h_4b8939.decoder.onnx` (SHA-256 `4f76a687fe128badbce801c68f0f1775da829f46f80b5357cbf134dae8ae1b68`) | the same | Apache 2.0 |

## How to run them

The photographs are those of `content/menu`: picture 2 of a dish is from above, 3 is close. A dish carries the digest that `pictures.json` gives for picture 2 (`from`); a unit test compares them. `PLANS=<folder>` adds the plans of dishes built in whole pieces, which `tools/dish3d` writes.

```sh
python -B tools/plated/see.py --models <models> --out <seen> [dish ...]
python -B tools/plated/make.py --seen <seen> --out <made> [dish ...]
node tools/plated.ts <made> [dish ...]
```

Then look at every picture beside its photograph.

## `dishes.json`

| Key | Meaning |
| --- | --- |
| `photo` | The number of the dish in the owner's library. It only sets where the dice of a straight-sided dish begin |
| `circle` | The rim of the vessel in the photograph: x, y and radius, for a picture 1600 wide |
| `radius` | The rim in centimetres |
| `vessel` | A kind from `vessel.py` |
| `food` | Where the food ends, as a share of the rim |
| `lip` | Where the inside wall meets the rim, for thick pots |
| `rise` | How high the food stands, in centimetres |
| `soup` | The food lies in something wet |
| `air` | `hot` for steam, `cold` for mist. It is there for the eye and says nothing about food safety |
| `wet` | How moist the food looks, from 0 for a dry crust to 1 for food in sauce. Left out: 0.9 with `soup`, 0.6 without |
| `fold` | `false` for smooth food such as an egg or a dumpling. The viewer folds the photograph down over steep sides, which hides streaks on rough food and looks like torn paint on smooth food |
| `spills` | `sauce`, `crumbs` or `nothing`. Left out: `sauce` with `soup`, `crumbs` without |
| `drops` | Colours of what spills, as `#rrggbb`. Left out, they are read from the photograph, which is nearly always right |
| `yaw` | The side shown first, in degrees |
| `set` | The dish is built from its pieces in `marks.json`: `slices`, `boat`, `steamers` or `buns` |
| `outside`, `flat`, `heights` | For `slices`: the colour of the plate's outside, the most the first slice of a column may lean, in degrees, and how high the slices stand from the first on, in centimetres |
| `pieces` | Large pieces to make as solids. `at` points at one, `ends` names the two ends of a sliver with its height there, `lean` says how far a slice rises towards the next one, against the clock, `crest` starts the side that many pixels further in where the measured height slides down before the edge, `side_most` is the most of its top, in centimetres, that its side may wear |
| `nearby` | How far round a piece the measured height is not trusted, in pixels, and the most the food may stand there, in centimetres |
| `rough`, `gain`, `fine` | How matt the food is, how much more so where it is light, and how strong its finest grain |
| `even` | How far broad light and shade are taken out of the photograph, 0 to 1 |
| `outside`, `hammered` | The colour of a side nobody photographed, and whether it is beaten metal |
| `beyond` | 1 where the photograph cuts the vessel off. Its rim goes on as a whole one, and wears the same vessel a little further round |
| `mend` | Outlines covered with the same vessel a little further round, `turn` degrees |
| `extras` | Loop `handles` between their `outer` and `inner` edge: `tall` is their thickness, `drop` how far under the rim they start, `lift` how far they climb. A `tray` between its two edges: `tall` is its height, `floor` that of its floor. `grain` is a stretch of plain wood in the picture, x, y, width and height, that fills the floor under the bowl |
| `over` | The dish reaches past its rim, see [above](#past-the-rim) |
| `heap` | The pieces of a heap, lowest first: their whole outlines, traced on the crop (`crop.png`) |
| `heap_name` | What the heap is made of |
| `blocks` | Tied blocks, on the crop: four corners, the `knot`, where the `cord` meets the edges, and its loose `tails` |
| `tall` | How high the blocks stand out of their sauce |
| `side` | On the close picture: the line under the skin (`top`), the lowest layer (`low`), and the `cord` that hides some of it |
| `straw` | A straight stretch of the cord, on the crop |

Outlines, ends and widths of `mend`, `extras` and `ends` are in the pixels of a photograph 1600 wide.
A dish whose `marks.json` entry has a `rim` gets a vessel along that line instead of a circle.

A straight-sided vessel has these in place of `circle`, `radius` and `food`:

| Key | Meaning |
| --- | --- |
| `rect` | The four corners of the rim in the photograph, from the far left one round the way a clock turns. Round corners are drawn on to a point |
| `size` | Its width and depth in centimetres |
| `room` | How far the picture reaches past the longer side, as a share of it, for paper that hangs over |
| `corner`, `high`, `wall` | How round its corners are, how high it stands and how thick its wall is, in centimetres |
| `vessel` | A kind from `tray.py` |
| `bed` | What fills it, such as rice: how high it stands (`rise`) and how many grains lie loose on it |

Each of its pieces names a `kind`. All lengths are in centimetres.

| Kind | What it is |
| --- | --- |
| `heap` | A piece that stands `thick` high, rounded from its edge inward over `round`. `curl` lifts the edge of something thin |
| `nigiri` | A slice `thick`, draped over pressed rice `high`. `rice` says from where to where along the slice the rice lies |
| `roll` | Seaweed stood round a filling. `wrap` and `seaweed` are the numbers of the pieces that show its outline and its skin |
| `band` | A strip tied over a piece |
| `mat` | Bamboo slats with dark gaps, over the `area` in the picture, tied by `cords` |
| `tangle` | Noodles in a loose heap, `rise` high. The mat shows through its `loops` |
| `strips` | Seaweed cut in strips `wide`. `lines` lists each one that can be seen, the lowest first. `middle` is where no gap shows food |
| `paper` | A thin sheet with the corners `sheet`, which lies over the walls. Its `tips` lift |

`loose` marks something that lies loosely on top, such as a leaf: the piece below goes on under it, over the area `also`, with the pattern found `borrow` pixels further along it. A `bed` with a `picture` wears its photograph only within that outline. Elsewhere it wears more of the `clean` part, a rectangle of the picture given as left, right, top and bottom.

`beside` lists small round vessels that belong to the dish, such as a dip. Each has the keys of a round dish and a `name`. `middle` is the middle of them all, in centimetres from the middle of the main vessel.

An outline can be sharpened by colour: `hue` keeps one colour, `fringe` lets batter reach out so many pixels, `holes` cuts out ovals (x, y and half their width and height), and `within` draws a limit.

If a picture of the menu changes, its dish goes back to photographs until it is raised again.
