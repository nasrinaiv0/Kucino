# Scene contract and food asset pipeline

## Assets, provenance and variants

Twelve editions cover Filipino braised chicken, two soups, a peanut stew, rice noodles and layered halo-halo, three sinigangs without pork, Italian aglio e olio, Artusi’s lemon ice and Soyer’s pears. [Sources and licenses](../../content/recipes/README.md) refer to the text. The original procedural GLBs, stoneware and studio scenes have no third-party food mesh, photograph, generated image or chef likeness. Model use is limited to this evaluation pending owner rights review. ShareAlike text obligations continue independently. The models illustrate ingredients and preparation. They are neither measured portions nor the physical reversal of cooking.

The [raw library](../../tools/raw/README.md) indexes inputs by stable canonical IDs under content/raw. It includes 58 distinct assets across 129 ingredient lines. Repeated onion lines can share a mesh and still retain different cuts, names and quantities. Chicken for the pancit recipe is already poached. Preserve this distinction. Whole, prepared, liquid, crushed and granular ingredients each require an approved representation. Ingredient identity and preparation are explicit catalog inputs. Extend the library by adding a reviewed variant model and version binding. Missing variants do not silently become substitutes. The catalog does not yet cover all cuisines, categories, variants or recipes.

## Authoring and verification

1. Confirm rights, attribution, cultural context, translation, yield, method and safety. Start a new version on any change to published content. Check the saved source against ingredient lines, including unmeasured oil, spices, liquids and garnishes. New versions with ambiguous measurements are blocked from automatic substitution.
2. Use [cooked authoring](../../tools/cooked/README.md) and raw build scripts, then finish the models with the [food forge](../../tools/forge/README.md). Keep geometry Y-up and name independent components `food_<id>`, `vessel` or `vessel_*`. Model liquids and powders in a vessel. Merged cooked components (for example dissolved seasonings) may share the sauce mesh. Use original art only. The model library uses actual geometry, authored materials, normal and color variation, ambient visibility and roughness effects. The HDR window environment and soft key and contact shadows are runtime features. Transparent broth and glass retain their material opacity.
3. `node tools/assets.ts` validates uploads offline. No HTTP import endpoint. One binary glTF 2.0 scene, single embedded buffer, independent uniquely named indexed triangle meshes, embedded JPEG or PNG under the per-image pixel cap. No external URIs, scripts, extension input, nested nodes, sparse attributes, animation tracks or skeletons. Reject corrupt lengths, offsets, mismatched image signatures, dimensions, over-budget complexity and glTF errors. Sharp validates images. gltfpack applies meshopt, keeps named nodes and materials, and generates a decimated tier. Revalidate generated bindings. Keep compressed output and file cache under ignored build/library.
4. Shipped stills come from `node tools/previews.ts`, which uses the live materials, light and camera, so a still matches the 3D view that replaces it. Name targets such as `raw/garlic` or `cooked` to make some of them. Copy them from build/previews to content/previews, and copy shapes.json to content/stills.json when you render every dish. `tools/studio/portraits.py` can still path trace a model in Blender for comparison. Verify food, vessel, roughness, highlights and shadows at multiple views in both tiers. `node tools/bindings.ts` emits a proposed digest file. Compare it against the checked-in publication before accepting changes. Preserve attribution for each source. Force a new version for a recipe change. Keep the original version available until its sessions and rights policy are resolved. The demo loads one current version per dish and stores immutable snapshots of active sessions. A production historical publication registry remains open.
5. Validate with `npm run review`. A successful local import is not visual approval. Confirm labels and supported media at each dimension, on real handheld devices and with assistive technology.

## Scene schema 1

GET `/v1/recipes/{id}/versions/{version}/scene?tier=lite` or `full` returns [the typed manifest](../../packages/contracts/scene.ts). Retrieve authoritative scaled labels separately at the matching recipe URL with a locale and valid portions. Substituting caller-supplied URLs, quantities or shader programs is unsupported.

| Fields | Binding |
| --- | --- |
| schema, id, recipeId, recipeVersion, assetVersion | Schema 1. Stable dish slug, immutable edition and content revision. The latter is a SHA-256 over the edition and derivative model and preview inventory. |
| finished, preview, vessel | Model and optional image URLs scoped to that recipe, edition and revision. SHA-256, byte length, model nodes, materials, texels, primitive calls and triangle counts. Plate, glass or bowl has its own named nodes. |
| ingredients | One binding per recipe **line**, preserving canonical ingredientId and distinct lineId. Ordered slot, cooked node names and optional raw model and still. Names, measurements, preparation and optional status live only on the source lines. |
| assembled, deconstructed, camera | The authored version bakes identity local transforms into meshes. Each endpoint provides rotation and scale defaults, assembled translation and a deterministic screen slot for deconstruction. The current layout resolves the slot into an orthographic position at runtime. Arbitrary artist transforms are not implemented. Elevation, yaw and zoom limits apply to the inspection camera. |
| quality, available, description, rights | Current and supported tiers, localized alternative description, credit, evaluation rights, public or restricted scope and optional expiry. Privacy of a demo profile does not make a public recipe restricted. |

GET `/media/{id}/{version}/{assetVersion}/{sha256}` resolves only registered paths. Content integrity is checked on disk and before GLB decoding in the viewer. Client interruption never changes recipe state. A mismatched text digest withholds the edition completely. Missing models preserve approved text and a separately verified fallback still. The demo has public assets, a short revalidation limit and a tested actor-bound HMAC path for restricted access. On every retrieval, re-evaluate eligibility, expiry and revocation. Private responses cannot enter shared caches. Signatures expire in at most 60 seconds. Production requires durable rotating keys, approved storage, controlled origin and edge purge, traceable rights review, quotas and content takedown. There is no external CDN or real entitlement provider in this evaluation.

## Viewer invariants

The fixed stage uses 30% of usable height. Recipe content scrolls independently. Real pointer travel cancels tapping, pinch suppresses decomposition, double tap resets, controls are keyboard operable, and system motion preference can collapse a transition to its endpoint. An interruptible four-state clock drives cooked-node separation and controlled raw-component entry. The vessel moves to its own recess. A bounded page fetches two models at a time, reuses the same lighting rig and releases old resources.

The orthographic frustum uses CSS-pixel world units. A 64-band radial support envelope around each actual mesh avoids size jumps during yaw. The camera changes elevation and zoom inside its assigned rectangle. All ingredients rotate together at their individual anchors to keep text facing the user. The planner measures every label, reserves its own area and control rails, and pages groups when necessary. At extreme text sizes inspection can focus a single row with its complete text in the recipe. Settled rendering checks screen-space containment, projected labels and controls and 3D bounds intersection. No leader lines are necessary. Missing media leaves text and a visual-unavailable state.

## Measured payloads and provisional caps

Byte counts and triangles from the packed library (`node tools/assets.ts`) on 27 December 2026. The lite tier keeps 43% of a model and at most 42,000 triangles. Primitive counts exclude shadow and contact passes. Actual frame counters are separate.

| Dish | Lite bytes | Full bytes | Lite triangles | Full triangles | Full primitives |
| --- | ---: | ---: | ---: | ---: | ---: |
| Chicken Adobo | 1,469,860 | 3,678,200 | 41,954 | 139,425 | 14 |
| Aglio | 939,412 | 1,362,728 | 35,118 | 81,686 | 6 |
| Gelato | 760,860 | 1,092,768 | 23,124 | 53,780 | 3 |
| Halo-Halo | 968,056 | 1,648,392 | 41,979 | 121,367 | 15 |
| Kare-Kare | 1,098,472 | 1,919,616 | 41,932 | 137,088 | 17 |
| Pancit | 1,389,304 | 2,211,976 | 41,758 | 127,510 | 14 |
| Pears | 773,268 | 1,176,540 | 31,822 | 74,018 | 5 |
| Sinigang | 1,127,936 | 2,251,124 | 36,946 | 85,958 | 18 |
| Beef Sinigang | 1,145,976 | 2,299,224 | 36,988 | 86,054 | 18 |
| Chicken Sinigang | 1,204,916 | 2,451,420 | 40,764 | 94,836 | 19 |
| Lamb Sinigang | 1,149,276 | 2,312,096 | 36,872 | 85,782 | 18 |
| Tinola | 1,260,800 | 1,755,956 | 29,712 | 69,134 | 14 |

Offline source limits are 12 MiB, 140,000 triangles, 64 primitives and 10 Mi texels for a dish. Per ingredient they are 3 MiB, 25,000 triangles, 16 primitives and 2 Mi texels. At four bytes per texel and 4/3 mip overhead, the 10 Mi texel bound alone can approach 53.3 MiB. This is an estimate, excluding decode buffers, driver memory and targets. The runtime limits the visible group, uses smaller textures on lite, and targets 16.7 and 33.3 ms frame intervals. These are initial engineering limits. Field budgets require real device profiles for GPU time, thermal load, input latency, battery, memory and visual quality.

## Reproduce runtime evidence

From a clean checkout after `npm run build`, run `npm run evidence` with Chromium and the matching Playwright FFmpeg binary available. Use `npm run evidence -- catalog`, `-- timing` or `-- video` to repeat a subset. The disposable local API listens on an unused loopback port. The script writes the exact source revision, renderer, ordered timing samples, heap and resource counters, gallery images and a direct WebM screen recording in `artifacts/evidence/<short revision>`. For exploration only, `KUCINO_DRAFT=1` permits a dirty tree and separates those results. Run the complete review independently.

At 390 × 844 CSS pixels, the catalog pass compares each visible ingredient’s actual label to its version’s scaled API line and checks all rendered models and DOM bounds. The timing pass requests 60 consecutive 18° yaw steps, discards nine warmup frames and measures the remaining 50 intervals between completed Three.js submissions in each state. It takes JS heap and buffer snapshots after forced collection, five open, page and close cycles and a 1.25 second idle observation. The video pass uses a fresh normal-motion context. Software submission timing cannot establish hardware frame rate, display timing, phone memory or battery use.
