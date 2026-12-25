# Credits for things Kucino did not make

This page lists outside work that ships inside the app, with its licence. Photos and videos have their own records in `content/photos` and `content/videos.json`.

## Icons

The icons are from [Phosphor Icons](https://phosphoricons.com), MIT licence, copyright 2023 Phosphor Icons. `tools/icons.ts` copies the shapes Kucino uses into `apps/mobile/icons.ts`; the package itself is needed only to run that tool. The licence text is in `node_modules/@phosphor-icons/core/LICENSE` and must go into the app's licence screen before release.

Kucino uses the two-tone weight for things, the bold weight for small marks such as arrows and ticks, and the solid weight for the tab that is open. No star or sparkle shape is used anywhere, by owner direction (25 December 2026).

## Glass

In browsers and the Android app, the glass under sheets, fields and floating buttons is drawn by [`@moerat/liquid-glass`](https://www.npmjs.com/package/@moerat/liquid-glass) 0.1.0, MIT licence, the kit the owner chose in [ui-kit.md](../design/ui-kit.md). It ships inside the app. The licence text is in `node_modules/@moerat/liquid-glass/LICENSE`. The iPhone app uses Apple's own glass instead and does not load the kit's drawing.

## Fonts

Fraunces and Nunito, both under the SIL Open Font Licence 1.1, from the `@fontsource-variable` packages.
