# Food forge

A C++ program that finishes the food models on the build machine, so phones receive the result and do none of the work. It adds no dependency: `tools/forge.ts` compiles it with the system's C++20 compiler and checks everything that goes in and comes out.

```sh
PYTHON=/path/to/python node tools/forge.ts   # every model
node tools/forge.ts raw/tomato           # one model
node tools/forge.ts cooked --verify      # compare content/ with a fresh build, change nothing
node tools/assets.ts                     # then pack for the app
```

Sculpting ingredients needs a Python with Blender's `bpy` module and SciPy ([setup](../raw/README.md#rebuild-and-check)). Finishing dishes needs neither.

`CXX`, `PYTHON` and `OUTPUT` choose the compiler, the interpreter and another output folder. `DETAIL=1` prints each part's triangle count before and after.

## What it does

| Step | File | Result |
| --- | --- | --- |
| Round and refine | `refine.hpp` | Splits long edges and pulls facets onto a smooth curve, then raises fine relief: flesh, fibre, crystals or crust. |
| Heap grains | `grains.hpp` | Drops real grains of rice on a mound. Each one rests on its neighbours. |
| Lay sauce, crumbs and drops | `layers.hpp` | Lets sauce run down over the food, scatters broken pepper, garlic and peanut, and sets clear drops. `recipes.ts` says which dish gets what (`LAYERS`), and `cover.ts` makes room for new parts. |
| Trace light | `light.hpp` | Follows 128 rays from every point. Records how open it is to the room, the colour its neighbours throw on it, and how much light passes through the food there. |
| Trace the shadow | `light.hpp` | Measures the light each food keeps off the table, in a small grid stored with the model. |

`recipes.ts` says how each material is treated. `model.ts` reads and writes the model files. `engine.ts` runs the program.

## Where the inputs come from

- Ingredients are sculpted fresh by `tools/raw/build.py --bare`, which leaves out the older, rougher shading.
- Dishes come from the commits named at the top of `tools/forge.ts`, which hold them as the [cooked studio](../cooked/README.md) wrote them: `RESCULPTED` for the four sinigangs and `AUTHORED` for the rest. Keep both commits reachable. After changing a dish in the studio, commit it first and name that commit for it.

## Where the light is kept

- Dishes: openness goes in the existing shade map. Ingredients: it is mixed into the vertex colours.
- Light through the food goes in vertex alpha, as the share it blocks. The viewer reads it in `apps/mobile/viewer/food.ts`.
- The table shadow goes in the first node's `extras.shade`: grid size, reach, and one byte per spot in base64. The viewer lays it down in `apps/mobile/viewer/ground.ts`.

## Rules

- The same input gives the same bytes on the same compiler. Another compiler or processor may differ in the last digits, so rebuild and check `content/bindings.json` on one machine.
- Limits for triangles, texture size and file size are enforced by `tools/validate.ts`. A model over them is refused, not trimmed.
- The program reads standard input and writes standard output. It opens no files and no connections, and stops on counts, numbers or corners that are out of range. Tests are in `tests/unit/forge.test.ts`.
