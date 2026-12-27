# Credits for things Kucino did not make

This page lists outside work that ships inside the app, with its licence. Photos and videos have their own records in `content/photos` and `content/videos.json`.

## Icons

The four marks of the bottom bar (house, tiles, chat bubbles and chef hat) were traced from pictures the owner supplied on 25 December 2026. In the tiles, the first quadrant is a pot, drawn for Kucino at the owner's request. **The owner still has to confirm the right to use the four pictures they came from.**

The filter icon, two spoons lying opposite ways, was also drawn for Kucino, and so were ten of the allergy icons: shrimp, peanut, nut, soy, wheat, coconut, sesame, celery, mustard and lupin.

Every other icon is the solid style of [MingCute Icon](https://github.com/Richard9394/MingCute), Apache Licence 2.0, read from the `@iconify-json/mingcute` 1.2.10 package. `tools/icons.ts` copies the shapes Kucino uses into `apps/mobile/icons.ts` unchanged; the package itself is needed only to run that tool. The licence text must go into the app's licence screen before release.

There is one weight, solid, and no star or sparkle shape anywhere, by owner direction (25 December 2026).

## The logo

The chef beside the name was traced from the logo files the owner supplied on 25 December 2026 (`kucino_logo_white_transparent_2048x2048.png`) and is kept as one outline in `apps/mobile/shell/logo.ts`. **The owner has to confirm that it was made for Kucino and is free to use, and have the trademark checked.** The app icons of both phone apps come from the same package, unchanged.

## The halal mark

The halal mark (the word in Arabic letters over "HALAL") was traced from a picture the owner supplied on 25 December 2026 and is kept as one outline in `apps/mobile/halal/mark.ts`. **Its author and licence are not known. The owner has to confirm the right to use it before release.**

## Glass

In browsers and the Android app, the glass under sheets, fields and floating buttons is drawn by [`@moerat/liquid-glass`](https://www.npmjs.com/package/@moerat/liquid-glass) 0.1.0, MIT licence, the kit the owner chose in [ui-kit.md](../design/ui-kit.md). It ships inside the app. The licence text is in `node_modules/@moerat/liquid-glass/LICENSE`. The iPhone app uses Apple's own glass instead and does not load the kit's drawing. `tools/build.ts` changes one thing in the kit as it is bundled: the strength of the dark and bright lines it draws around a surface is set to zero.

## Dishes in 3D from the owner's photos

The 3D dishes in `content/plated` are raised from the owner's own overhead photographs. Three tools were used while making them, and none of them ships with the app: [Depth Anything V2 Small](https://huggingface.co/depth-anything/Depth-Anything-V2-Small) to measure depth (Apache 2.0, from the `img-auto-parallax` package), [MobileSAM](https://github.com/ChaoningZhang/MobileSAM) to outline pieces (Apache 2.0, from the `@geti-ui/smart-tools` package) and [OpenCV](https://opencv.org) (Apache 2.0). The shapes were built with [Blender](https://www.blender.org)'s Python module.

## The voice and the sounds of the introduction

The mother's voice is made by a computer and copies no person. It is "Kitchen Storyteller Mom", a voice the owner designed in their own ElevenLabs account, recorded once on 26 December 2026 and shipped as three MP3 files. Selling an app with it needs an ElevenLabs plan that allows commercial use; the owner should confirm theirs does. Nothing is sent to ElevenLabs while the app runs.

The kitchen sounds are cut from recordings in the public domain (CC0 1.0), taken from the `game-sound-effects` 0.2.6 package, which gathered them from [Kenney](https://kenney.nl), [OpenGameArt](https://opengameart.org) and the CC0 part of [FSD50K](https://zenodo.org/records/4060432) (Freesound). They ask for no credit; this is given anyway. That each file is CC0 is the package's own statement and was not checked file by file at its source. [tools/voice/README.md](../../tools/voice/README.md) says which recording became which sound.

The music was written and played for Kucino by a script, `tools/voice/music.py`. It uses no recording, no sample and no existing tune. The pictures are the owner's own, from the menu's picture library.

## Fonts

[Google Sans Flex](https://fonts.google.com/specimen/Google+Sans+Flex) 6.0.0, with its roundness axis at 100, sets every word. Nunito 5.3.1, as round, supplies what it has no letters for: Cyrillic, and a few signs such as the peso. Both are under the SIL Open Font Licence 1.1, from the `@fontsource-variable` packages. Other alphabets use the device's own font, its rounded one where there is one.
