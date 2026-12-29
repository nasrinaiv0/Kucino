# Credits for things Kucino did not make

This page lists outside work that ships inside the app, with its licence. It is a record, not a legal check: what is still to be confirmed is listed in [compliance.md](compliance.md#do-these-first). Since 28 December 2026 the app shows the licences of what ships in it at `#/legal/licences` (`tools/licences.ts`, `content/legal/notices.json`). A new package or a new outside work needs its line there.

## Icons

Four marks of the bottom bar (house, tiles, chat bubbles and chef hat) were traced from pictures the owner supplied on 25 December 2026. In the tiles, the first quadrant is a pot, drawn for Kucino at the owner's request. **The owner still has to confirm the right to use the four pictures they came from.**

The planner's calendar, the filter's two spoons, the snack's cookie, the gear of the settings (after a picture the owner sent) and ten of the allergy marks were drawn for Kucino (`tools/icons.ts`).

Every other icon is the solid style of [MingCute Icon](https://github.com/Richard9394/MingCute), Apache Licence 2.0, read from the `@iconify-json/mingcute` 1.2.10 package. `tools/icons.ts` copies the shapes Kucino uses into `apps/mobile/icons.ts` unchanged; the package itself is needed only to run that tool. The licence text is on the app's licences page (`content/legal/apache-2.0.txt`, because the package carries no licence file of its own).

There is one weight, solid, and no star or sparkle shape anywhere, by owner direction (25 December 2026).

## The logo

The chef beside the name was traced from the logo files the owner supplied on 25 December 2026 (`kucino_logo_white_transparent_2048x2048.png`) and is kept as one outline in `apps/mobile/shell/logo.ts`. **The owner has to confirm that it was made for Kucino and is free to use, and have the trademark checked.** The app icons of both phone apps come from the same package, unchanged.

## The halal mark

The halal mark (the word in Arabic letters over "HALAL") was traced from a picture the owner supplied on 25 December 2026 and is kept as one outline in `apps/mobile/halal/mark.ts`. **Its author and licence are not known. The owner has to confirm the right to use it before release.**

## Glass

In browsers and the Android app, the glass under sheets, fields and floating buttons is drawn by [`@moerat/liquid-glass`](https://www.npmjs.com/package/@moerat/liquid-glass) 0.1.0, MIT licence, the kit the owner chose in [ui-kit.md](../design/ui-kit.md). It ships inside the app. The licence text is in `node_modules/@moerat/liquid-glass/LICENSE`. The iPhone app uses Apple's own glass instead and does not load the kit's drawing. The kit is used as it was published.

## Dish pictures and dishes in 3D

The dish pictures in `content/menu` were supplied by the owner. The owner's recipe book calls its pictures AI-generated serving ideas, and the app says AI made them. Who holds the rights is for the owner to confirm ([how they come in](../../content/menu/README.md)).

The 3D dishes in `content/plated` are raised from the overhead pictures among them. Three tools were used while making them, and none of them ships with the app: [Depth Anything V2 Small](https://huggingface.co/depth-anything/Depth-Anything-V2-Small) to measure depth (Apache 2.0, from the `img-auto-parallax` package), [MobileSAM](https://github.com/ChaoningZhang/MobileSAM) to outline pieces (Apache 2.0, from the `@geti-ui/smart-tools` package) and [OpenCV](https://opencv.org) (Apache 2.0). The shapes were built with [Blender](https://www.blender.org)'s Python module.

## Recipes

- **The European Table:** the owner's own recipe book, its text, nutrition figures and pictures. It is in the app and in this public repository. The owner has to confirm that they wrote it or hold the rights.
- **The Vegetarian Table:** the owner's menu and pictures. The amounts and steps were written for Kucino after comparing published recipes.
- **The recipes with 3D ingredients** are adapted from Wikibooks and Wikisource. The Wikibooks texts are share-alike (CC BY-SA 4.0), and so are Kucino's versions of them. Editions, contributors and changes are in [content/recipes/README.md](../../content/recipes/README.md).

## Videos, chef portraits and food values

- Recipe videos (`content/videos.json`) play from YouTube in its own player, after a press. Nothing is copied. YouTube's terms have not been checked.
- Chef portraits come from Wikimedia Commons under free licences. Each is credited in the app (`content/chefs/manifest.json`). The chefs have not agreed to appear.
- Food values per 100 g are from the USDA National Nutrient Database, Release 28, public domain (`content/nutrition.json`). The book's recipes show the book's own figures instead.
- The health percentage follows the UK nutrient profiling model (Department of Health, Nutrient Profiling Technical Guidance, January 2011; its licence was not read, only the method is used). The menu's food values are from the same USDA release (`content/menu/foods.json`).

## Code packages

`three` 0.188.0, `motion` 15.0.3, `zod` 4.6.7 and `meshoptimizer` 1.3.0, all MIT, run in the app or on the server. `@anthropic-ai/sdk` 1.25.0 (Apache 2.0), an AI company's kit, is on the server only and is used only when the AI reader is switched on. Each licence file is in the package under `node_modules`.

## Google Play Billing in the Android app

The Android app holds Google's [Play Billing Library](https://developer.android.com/google/play/billing) 9.2.1 and what it needs, 56 files pinned in `apps/native/android/billing.lock`. The billing library and the five Play services files are **not open source**: they come under the [Android Software Development Kit License](https://developer.android.com/studio/terms), which lets an app carry them and forbids changing them. Google's data transport and Firebase encoders, the AndroidX files, Kotlin's standard library and coroutines are under the Apache License 2.0. `listenablefuture` (Guava, Apache 2.0) and `javax.inject` (Apache 2.0) name no licence in their own files; those two are from memory. The iPhone app uses Apple's StoreKit, which is part of iOS.

## The voice and the sounds of the introduction

The mother's voice is made by a computer and copies no person. It is "Kitchen Storyteller Mom", a voice the owner designed in their own ElevenLabs account, recorded once on 26 December 2026 and shipped as three MP3 files. Selling an app with it needs an ElevenLabs plan that allows commercial use; the owner should confirm theirs does. Nothing is sent to ElevenLabs while the app runs.

The kitchen sounds are cut from recordings in the public domain (CC0 1.0), taken from the `game-sound-effects` 0.2.6 package, which gathered them from [Kenney](https://kenney.nl), [OpenGameArt](https://opengameart.org) and the CC0 part of [FSD50K](https://zenodo.org/records/4060432) (Freesound). They ask for no credit; this is given anyway. That each file is CC0 is the package's own statement and was not checked file by file at its source. [tools/voice/README.md](../../tools/voice/README.md) says which recording became which sound.

The music was written and played for Kucino by a script, `tools/voice/music.py`. It uses no recording, no sample and no existing tune. The pictures are from the menu's picture library (above).

## Fonts

[Google Sans Flex](https://fonts.google.com/specimen/Google+Sans+Flex) 6.0.0, with its roundness axis at 100, sets every word. Nunito 5.3.1, as round, supplies what it has no letters for: Cyrillic, and a few signs such as the peso. Both are under the SIL Open Font Licence 1.1, from the `@fontsource-variable` packages. Other alphabets use the device's own font, its rounded one where there is one.
