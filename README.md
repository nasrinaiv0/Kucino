# Kucino

A food recipe app for people who are not technical and do not like to read: pictures, short steps, a planner and dishes in 3D. It runs in a browser, with iPhone and Android shells around the same pages. A web copy is at [kucino.nasrinai.com](https://kucino.nasrinai.com). It is an evaluation, not a released product.

## Start it

Node 24.22 or later within major 24, and a browser with WebGL 2 (without it the recipes still work, without 3D).

```sh
npm ci --ignore-scripts
npm run dev
```

Open <http://127.0.0.1:4173> on the same machine. The first build takes longer because it checks and packs the 3D models. Keep it on loopback and use made-up data only.

`npm run console` opens a local page to add or change single photos. `npm run host` lays the build out for Vercel, which runs it on every push; a merge to `main` publishes it.

## Test it

```sh
npm run check                                        # types, lint, unit and server tests
npm run test:e2e -- --project=chromium --trace off   # browser tests, needs Chromium
python3 -B tests/asset-raw/test_raw.py               # 3D source files
python3 -B tests/asset-cooked/test_cooked.py
python3 -B tests/native/check.py                     # phone shells, without a phone
```

`npm run review` runs these together where the tools are there, and says which are missing. It approves nothing.

## Where things live

| Folder | What |
| --- | --- |
| `apps/mobile`, `apps/api`, `apps/native`, `apps/console` | The pages, the server, the phone shells, the photo console |
| `packages` | Shared types, amounts and rules |
| `content` | Recipes, the [owner's menus and pictures](content/menu/README.md), chefs, 3D models |
| `tools` | Build and authoring: [3D from a photo](tools/plated/README.md), [cooked](tools/cooked/README.md), [raw](tools/raw/README.md), [finishing](tools/forge/README.md), [sound](tools/voice/README.md) |
| `db`, `tests`, `docs` | Database scripts, tests, [documents](docs/README.md) |

## Who owns what

[AGENTS.md](AGENTS.md) is binding for every coding agent: Codex owns the server, security, calculations, data, native builds and compliance; Claude owns what people see and use. Claude also reads [CLAUDE.md](CLAUDE.md). To pick up the work, start at [CONTINUE.md](docs/engineering/CONTINUE.md).

## What is not done

- No accounts, payments, live prices, maps, offers, rewards, merchant or chef tools. Those are [proposals](docs/product-requirements.md).
- The phone apps have not been run on a real phone, and nothing is signed or in a store. Store builds open the live site; debug builds open the local server ([builds](docs/engineering/native-recipes.md#build-workflow)).
- No food expert, lawyer or native speaker has approved anything, and nobody has cooked the menu recipes. See [compliance.md](docs/engineering/compliance.md).
- No independent review of the current work.
