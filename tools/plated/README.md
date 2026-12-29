# Dishes in 3D from one photograph

These scripts raise a dish of the menu from the owner's own picture of it, taken from straight above. The app shows the result on the page of a dish that is coming soon. They run on a developer's computer; the app and the build only use what is in `content/plated`.

## The layers

1. **Look** (`see.py`). A small depth model says how high each part of the picture stands. A second model finds the outline of a large piece that is pointed at. Nothing is drawn or invented: both only measure the photograph.
2. **Throw the vessel** (`vessel.py`). Bowl, plate, stone pot, iron pan or steamer, turned from a profile that starts at the rim seen in the photograph. Inside it wears the photograph, so the pattern of a bowl is its own. Outside it wears a glaze in the colour of its rim.
3. **Raise the food** (`solid.py`, `skin.py`). The food becomes a surface with the measured heights. Lamp spots and broad shade are taken out of its colour, because the app brings its own light. Broth stays level and wet around what lies in it.
4. **Set the pieces** (`make.py`). A large piece, such as a slice of pork, can be a solid of its own.
5. **Finish in C++** (`../forge`). Rounds edges, adds fine relief, and works out where light is shut out and where it passes through.
6. **Slim** (`../slim.ts`). Takes out triangles that move a surface by less than a tenth of a millimetre, and makes the pictures as large as a phone can show. `../mend.ts` turns corners that would then light a large triangle from the wrong side.
7. **Pack and picture** (`../plated.ts`). A full and a lighter model, and a still for phones without 3D.

Three.js then lights the dish, with steam or cold mist over those marked in `dishes.json`.

## What cannot be known

One picture from above does not show the outside of a bowl, the far side of a piece, or what lies under it. Those are filled in from the kind of vessel and the nearest colour. A steep side stretches the picture, so `rise` is kept low enough that no streaks show.

## What to install

Python 3.13 with `bpy` 5.3.1, `numpy`, `scipy`, `opencv-python-headless` and `onnxruntime`. Then, outside the repository, in one folder:

| File | From | Licence |
| --- | --- | --- |
| `depth.onnx`, Depth Anything V2 Small (SHA-256 `eca72971aea64216d767c70c534160de53b5435b588d362bac6dbd5a73f9bf1e`) | npm `img-auto-parallax` 0.3.3 | Apache 2.0 |
| `mobile_sam.encoder.onnx` (SHA-256 `37326714456ecfae9dada1c9ca4aaf314e7190da7b2e0f18763666c3b8db6ed8`) | npm `@geti-ui/smart-tools` 1.7.1 | Apache 2.0 |
| `sam_vit_h_4b8939.decoder.onnx` (SHA-256 `4f76a687fe128badbce801c68f0f1775da829f46f80b5357cbf134dae8ae1b68`) | the same | Apache 2.0 |

## How to run them

`<library>` is the owner's picture library, unpacked. Its overhead pictures must be the ones named in `content/menu/pictures.json`; a unit test compares them.

```sh
python -B tools/plated/see.py --photos <library> --models <models> --out <seen> [dish ...]
python -B tools/plated/make.py --seen <seen> --out <made> [dish ...]
node tools/plated.ts <made> [dish ...]
```

Then look at every picture beside its photograph.

Eight dishes were made by a newer builder and a newer forge, which are not in this branch: galbi, tteokbokki, masala_dosa, dongpo_pork, pav_bhaji, karimeen_pollichathu, three_cup_chicken and peking_duck. Their models say so (`forge` in the extras) and `plated.ts` then only slims, packs and pictures them. **Do not make them again with the scripts here:** they would lose their look.

A material may carry these words from that forge, and `apps/mobile/viewer` follows them:

| Word | Meaning |
| --- | --- |
| `moist` | The shine picture says for each spot how wet it is: a film in red, roughness in green, liquid in blue |
| `clear` | The eye passes through: glassy noodles, a film of juice. The corners say how much |
| `poured` | The bumps on its liquid are the liquid's own |
| `metal` | How much of a mirror, how worn, how clear the scratches, and which way they run in degrees (-1: round the middle) |

## `dishes.json`

| Key | Meaning |
| --- | --- |
| `photo` | The number of the dish in the library |
| `circle` | The rim of the vessel in the photograph: x, y and radius, for a picture 1600 wide |
| `radius` | The rim in centimetres |
| `vessel` | A kind from `vessel.py` |
| `food` | Where the food ends, as a share of the rim |
| `lip` | Where the inside wall meets the rim, for thick pots |
| `rise` | How high the food stands, in centimetres |
| `soup` | The food lies in something wet |
| `air` | `hot` for steam, `cold` for mist. It is there for the eye and says nothing about food safety |
| `yaw` | The side shown first, in degrees |
| `pieces` | Large pieces to make as solids |

If a picture of the menu changes, its dish goes back to photographs until it is raised again.
