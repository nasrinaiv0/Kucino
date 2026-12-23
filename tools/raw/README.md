# Kucino ingredient models

This directory builds the 56 ingredient models in [content/raw](../../content/raw). Each filename and its single top-level node use the ingredient ID. The same asset can appear in several recipes. **The models illustrate ingredients.** The [recipe data](../../content/recipes) supplies quantities, preparation, serving sizes, substitutions and safety instructions. Visible counts are illustrative. For example, the same lemon represents a recipe line for one lemon or three, and the pear study shows two specimens.

Codex (GPT-6) authored the geometry, textures and exporter for this isolated demo. The generator uses mathematical surfaces, hand-shaped profiles and seeded material patterns. All art is generated locally. It uses no external models, photographs, scanned food, copied textures or purchased assets. See [the recipe sources](../../content/recipes/README.md) for recipe attribution. Public-domain status of a source text does not determine the rights to these models. Human culinary, visual and rights review remain open.

## Rebuild and check

These scripts sculpt the shapes and textures. The shipped files in `content/raw` then pass through the [food forge](../forge/README.md), which refines them and traces their light, so use this to rebuild what the app ships:

```sh
node tools/forge.ts raw
python3 -B tests/asset-raw/test_raw.py
```

Run from the repository root. The tested Linux authoring environment used Python 3.12.14, NumPy 2.3.5 and Pillow 13.0.0. The app reads the exported assets directly. The source checks use only the Python standard library.

To look at the sculptures alone, build them in a separate directory with an output path and optional ingredient IDs. Without `--out`, the script overwrites the shipped files with unfinished ones.

```sh
python3 -B tools/raw/build.py --out /tmp/kucino-fruit lemon pear sugar powdered_sugar
python3 -B tools/raw/build.py --out /tmp/kucino-ingredients
```

The default seed is 27. Each ingredient gets its own random sequence derived from its ID, so selecting a subset does not change its output. Use `--seed` with a nonnegative integer to explore variants in a separate directory. Review and retest any variant. The verified files use the default seed. Floating-point implementations and JPEG encoders can vary across environments.

To inspect the processed models with the repository's installed Node dependencies and Chromium, run the shared packer first. The previews use the same Three.js loader, lights and camera code as the viewer. These commands write generated files under `build/library` and preview images under `/tmp`.

```sh
node tools/assets.ts
RAW_SIZE=360 OUTPUT=/tmp/kucino-full node tools/previews.ts raw
LITE=1 YAW=135 ANGLE=28 RAW_SIZE=240 OUTPUT=/tmp/kucino-lite node tools/previews.ts raw
```

## How the models are built

- [build.py](build.py) registers each ingredient. [studio.py](studio.py) sweeps elliptical sections along curved spines, revolves profiles, closes seams and end caps, computes normals and tangent frames, and exports indexed glTF 2.0 binaries. It centres the bounds and converts the longest dimension from millimetres to metres. Positive Y is up. The primary view looks in from positive Z.
- [texture.py](texture.py) builds tileable pigment, tangent-space normal and roughness maps. Surface colour also carries a local visibility estimate sampled from the mesh in 48 directions. Lighting and shadows on the surrounding scene come from the viewer. Each GLB embeds its images and geometry in one buffer.
- [kitchen.py](kitchen.py) supplies the curved ceramic walls, foot rings, pouring lips, menisci and bubbles. Water, vinegar and selected oils or sauces use alpha blending to show the glaze below. This approximates translucency. It does not simulate refraction or moving liquid.
- [adobo.py](adobo.py) models a drumstick, folded wing, garlic with crushed edges, veined bay leaves, cracked peppercorns and individual steamed rice grains. [leaf.py](leaf.py) also supplies curved leaf blades for fresh greens.
- [anatomy.py](anatomy.py) shapes cut fruit from its real parts: seed chambers, gel, core and a domed cut face for the tomato, and a seed-lined hollow for the papaya.
- [produce.py](produce.py), [roots.py](roots.py) and [greens.py](greens.py) cover vegetables and fruit, including cut interiors, seeds, growth rings, branching roots, overlapping cabbage leaves and banana bracts.
- [proteins.py](proteins.py) covers layered pork belly, oxtail cross sections, segmented peeled shrimp, torn poached chicken and soaked bihon strands. [aglio.py](aglio.py) adds straight durum spaghetti and fresh red peperoncino. Olive oil has its own colour and pourer in [kitchen.py](kitchen.py).
- [seasonings.py](seasonings.py) scatters irregular grains over measured mound heights. It covers salt, MSG, annatto, peanuts, toasted rice, pinipig, shaved ice and three pastes. [halo.py](halo.py) adds sweet beans, fruit and gel in syrup, caramel custard and two textured ube ice cream scoops.
- [dessert_pantry.py](dessert_pantry.py) adds a lemon with a dimpled rind and calyx, ripe pears with russet spots, faceted fine white sugar and a matte, sifted mound of powdered sugar with a spoon impression.

## Verification and limits

All 56 ingredient IDs across the nine source recipes have matching files. The median source model uses 11,064 triangles. The largest, `rice`, has 19,236. Materials sharing a finish are batched into one primitive. Each file requires one to five primitives. The exporter caps an ingredient at 25,000 triangles, eight primitives, 3,000,000 bytes and 1,024 pixels per image axis.

The local validation and packing run produced the following totals. Each recipe loads a subset.

| Variant | Files | Total bytes | Total triangles | Largest file in bytes |
| --- | ---: | ---: | ---: | ---: |
| Source | 56 | 33,473,160 | 621,356 | 1,339,504 |
| Packed full | 56 | 14,751,068 | 621,356 | 856,732 |
| Packed lite | 56 | 10,281,264 | 267,566 | 446,084 |

[The five source checks](../../tests/asset-raw/test_raw.py) cover the ingredient registry, the adobo assets, the remaining recipes, bowl clearance and distinct sugar finishes. They check the GLB structure, bounds, normals, tangent frames, indexed geometry, positive volume per material, opposite edges across seams and embedded textures. The bowl test compares the vertices of the contents with the exterior profile. It caught and helped fix pieces piercing the ceramic. It cannot detect every possible overlap between individual pieces of food.

The shared [validator](../validate.ts) enforces the app's source limits and runs Khronos glTF validation. The [packer](../pack.ts) builds full and simplified variants. See the project [engineering record](../../docs/engineering/immersive-recipes.md) for integration evidence. Asset previews demonstrate rendered shapes and materials. They do not establish device performance, cooking safety, production readiness or independent approval.
