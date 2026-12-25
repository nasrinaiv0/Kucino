# Default UI kit

Owner direction: use [`@moerat/liquid-glass`](https://www.npmjs.com/package/@moerat/liquid-glass) as the default UI kit for the web and Android app.

## Install

```sh
npm install --save-exact @moerat/liquid-glass@0.1.0
```

Components come from `@moerat/liquid-glass/react`, inside one `GlassScene`. The React entry needs React 19 and `react-dom`.

## Limits

- **Web and Android web views only.** It draws with WebGL2 and the DOM, so React Native cannot use it. A native React Native Android app would conflict with this decision; settle that in the platform ADR.
- **Early release.** Version 0.1.0, first published December 2026, one maintainer. Keep the version exact and review the diff before upgrading. Wrap components in `components/ui/` so the kit can be replaced.
- **Fallback.** Without WebGL2 in workers, surfaces fall back to a translucent CSS background. Test that state.
- **Lost graphics.** A phone may take WebGL2 away while the app is open, and the kit does not say so. The page's own colour therefore stays under the kit's glass (`apps/mobile/styles/material.css`), and the page's own blur stays until the kit's picture has reached the screen (`apps/mobile/shell/liquid.ts`).
- **Not verified on a real Android device**, for performance or for contrast.

## Themes

Colours come from tokens in `apps/mobile/style.css`. A theme (`data-palette`: `cozy`, `mono`, `olive`) sets paper, ink and the tones between, for light and for dark. An accent (`data-accent`) sets only the accent colours, and `own` is the theme's. Use the tokens, never a colour of your own, or a theme will miss it. `--night` and `--haze` are for the dark behind photos, `--mist` for quiet words on glass.

## Usage rules

- Glass is for navigation, floating controls and command surfaces, not whole pages.
- Keep the forest/gold/cream/sage tokens. Set the label colour explicitly on tinted buttons; in a sample screen the default was unreadable on forest green.
- `GlassTab` takes its visible name in the `label` prop.
- Accessibility, state and contrast requirements in [`frontend-quality.md`](frontend-quality.md) still apply.
