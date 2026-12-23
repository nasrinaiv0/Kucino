# Building a cooked dish

Use a separate output directory for experiments. The authoring scripts use NumPy, SciPy and Pillow with Blender's mathutils BVH. In this workspace the system Blender 4.3.2 Python installation provides them. From the repository root run

```sh
mkdir -p .cache/check-dish
OPENBLAS_NUM_THREADS=1 blender -b --factory-startup -t 2 --python-exit-code 1 -P tools/cooked/make.py -- --output .cache/check-dish --samples 64 adobo
blender -b --factory-startup -t 2 --python-exit-code 1 -P tools/cooked/preview.py -- --output .cache/check-dish --angle 39 --yaw 0 .cache/check-dish/adobo.glb
python3 -B tests/asset-cooked/test_cooked.py
```

Omitting dish names builds all twelve. The four sinigangs share one recipe in `stews.py` and differ only in the meat, which `resculpt.py` shapes with the [raw studio's](../raw/README.md) carving and cloth tools. Building one needs up to 10 GB of memory, so build them one at a time. To check for drift without writing to the reference directory, use `OPENBLAS_NUM_THREADS=1 blender -b --factory-startup -t 2 --python-exit-code 1 -P tools/cooked/make.py -- --verify`. Compare binary results on the same toolchain. Different floating-point libraries and codecs can affect bytes. The registry order supplies stable random seeds. Append new IDs without rearranging existing ones. `--samples 0` skips the ambient visibility bake for a quick draft. The preview script imports the generated GLB in a new Blender scene. Use the app for final material, shader and gesture checks.

- `model.py` implements indexed solids, UV seams, material groups, a cosine-weighted occlusion bake and glTF output. Authors work in centimetres with Z up. The exporter converts to metres with Y up. Each mesh shares the plate origin for stable transforms.
- `paint.py` generates surface variation, normal and roughness maps. `kitchen.py` and `produce.py` share serving vessels, garnishes and prepared forms. `chicken.py`, `stews.py`, `pancit.py`, `dessert.py`, `aglio.py` and `historical.py` define the plated presentations. Preserve vessel names and independent `food_` components.
- Verify ingredients and form against the exact edition. Inspect the top, grazing and rear angles for disconnected meshes, hard seams, specular clipping, floating food, incorrect thickness and implausible scale. Check motion, reduced motion, both tiers and the static preview. Illustrative geometry carries no quantitative meaning.
- The shipped dishes have also been through the [food forge](../forge/README.md), so `--verify` here reports drift against them. Compare with the commit named in `tools/forge.ts` instead.
- Copy an accepted candidate into `content/cooked` only with its rights and provenance record. Rebuild with `node tools/assets.ts`, refresh the relevant preview using `node tools/previews.ts cooked/adobo` and compare the proposal from `node tools/bindings.ts` to the approved version. A change to recipe content requires a new edition. Never update the pins blindly. See the [pipeline and measurement report](../../docs/engineering/recipe-scenes.md) and [raw assets](../raw/README.md).
