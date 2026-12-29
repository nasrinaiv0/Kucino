# Default UI kit

Owner direction: use [`@moerat/liquid-glass`](https://www.npmjs.com/package/@moerat/liquid-glass) as the default UI kit for the web and Android app.

**Turned off since 28 December 2026.** The owner reported twice that Kucino lags, and asked for it to be as fast as possible on iPhone and Android. The kit copies the page and its pictures and draws them again in every frame that moves. Measured on Home, Explore and the European book with a finger scrolling (440 × 956 at 3×, software drawing): 1.3 to 1.9 s of page work against 0.4 to 0.7 s, 2.6 to 5.8 s of drawing against 0.3 to 1.1 s, and 300 to 500 MB more memory. Everybody now has the page's own frosted glass (`apps/mobile/styles/material.css`), which the graphics chip draws by itself. The iPhone app has Apple's own glass, as before. To see the kit again: `localStorage.setItem('kucino-ui-glass', 'kit')`. What follows describes the kit when it is on.

## The glass that bends (since 29 December 2026)

The owner chose the look of React Bits' [GlassSurface](https://reactbits.dev/components/glass-surface) (MIT with Commons Clause) and how iOS 27 behaves. Kucino follows its look, sizes and springs with code of its own, none is copied: that component draws the page again in script, which held the page up for 0.6 to 1.2 s at every stop of a scroll, against 0.01 to 0.05 s here.

- **Glass** (`shell/bend.ts`, `curve.ts`): the browser's own frosted glass is given a map of the shape of the piece, and the graphics chip bends what lies behind while it draws the page anyway. The edge is a quarter circle, a quarter as deep as the piece is thin, at most 20 px. The map has one dot for each px: scrolling Explore then costs the same as plain frosted glass (0.41 against 0.39 s of page work, 1.37 against 1.41 s of drawing in 4 s). With three dots it cost more than twice as much.
- **The drop over the tabs** (`shell/drop.ts`, `spring.ts`), after a picture the owner sent on 29 December: 40 px longer than a tab and a third higher than the bar, so the page shows in it above and below. It follows the finger with a spring of 0.2 s and settles in 0.4 s. It carries marks of its own, 1.16 times as large and in the accent. The bar's marks are cut away under it, and its glass lies over its own, so they bend and part in colours where its rim crosses them.
- **A switch** has the wide knob of iOS, clear while it is pressed.
- **Where:** in this way Chromium only, so Android and Chrome or Edge on a computer. Safari can draw it in another way, which is off by default, see "Glass in Safari". Safari and Firefox keep frosted glass and get the drop and its larger marks without the bend. The iPhone app has Apple's own glass.
- **Never** with reduced transparency, more contrast, forced colours, saved data, or on a phone that fell behind. With less motion the pill moves as before and nothing is lifted.
- **Contrast** of the marks over 20 places each on Explore, the vegetarian menu and Home: at least 5.2 to 1 on the bar, 3.3 to 1 for the open tab in the accent, 3.2 to 1 on the round buttons.

## Glass in Safari

Safari, and every browser on an iPhone, cannot bend a page while it draws it. There the app draws what lies behind the glass a second time, small and beforehand, and the graphics chip looks at that through the same shape. **It is off by default.** It costs more than was agreed (see the table), and it has never run in a real Safari, so the owner tries it on an iPhone first.

- **To try it:** open the site with `?glass=try`, before any `#`: `/?glass=try#/explore`. It lasts as long as the word is in the address: the app moves by what follows the `#`, so it stays while you look around and through a reload. Without it the glass is off. Nothing is kept on the device. The app on the home screen starts without the word, so there it stays off.
- **Everybody else** in Safari has the frosted glass of before. Nothing of the new code is fetched (one file of 28 KB), only the lines that ask for the switch and a few rules of style. Chromium does not look at the switch.
- **If nothing changes after `?glass=try`:** the phone may ask for more contrast or less transparency, or it was found slow in the last 14 days (`kucino-ui-pace`).

How it works:

- **Reading** (`shell/sketch.ts`, `brush.ts`): a strip of the page, 256 px high, is read once from its elements: colours, pictures, letters, marks, gradients and what fades. It is read again only when it changes. Rows that scroll sideways are read by themselves.
- **Drawing** (`tiles.ts`, `squares.ts`, `easel.ts`, `shrink.ts`): the strips near a piece of glass are drawn one at a time, at one dot for each px, and softened once. Pictures are made small in a worker.
- **Each frame** (`pane.ts`, `view.ts`, `chip.ts`, `optics.ts`, `shaders.ts`): it reads how far the page has scrolled, lays the strips side by side and bends them. Shape, depth and blur come from `bend.ts`, colour, veil and light from the style sheet, so there is one place to change them.
- **The drop** (`rim.ts`): only its rim is drawn, with the page above and below the bar, the bar and the marks, parted in colours. Further in it is clear, and what shows is the page itself.
- **Frosted glass stays** where the app cannot know what is behind: a dish in 3D, a film, a page that has just come, a picture that has not, a row of cards while it turns. It goes over in a short fade.
- **Never** with reduced transparency, more contrast, saved data, on a phone that fell behind, in the iPhone app, or after any error. It gives itself up for the visit when a frame takes over 5 ms on average, or the frames come unevenly.
- **Kept out of the opening:** all of it is fetched behind the first page. At rest nothing runs.

What it costs on Explore, against frosted glass in the same build. Chromium with the name of an iPhone, 440 x 956 at three dots for each px, with the graphics chip done in software, on a machine that was busy with other work. The two took turns, three times or more.

| | Frosted | Drawn | Agreed | |
| --- | --- | --- | --- | --- |
| Six swipes, work of the page | 0.51 to 0.56 s | 1.16 to 1.19 s | 25 % more | **missed, 120 % more** |
| Six swipes, drawing in software | 5.7 to 6.5 s | 8.1 to 9.1 s | | about 45 % more |
| Middle frame of the swipes | 17 ms | 17 to 33 ms | | |
| A stop of a scroll, main thread | 6 to 15 ms | 19 to 60 ms | 60 ms | met, at the limit |
| The same, processor four times slower | 26 to 104 ms | 79 to 243 ms | | |
| Longest task then | under 50 ms | 51 to 66 ms | 50 ms | **missed** |
| At rest | nothing | nothing | nothing | met |
| A frame while the drop is dragged | 3.3 ms | 4.2 ms | | |
| Memory of the browser | 960 MB | 1050 MB | | 90 MB more |

More trimming will not bring the swipes to 25 %: that leaves 23 ms for a swipe, and reading and drawing the new strips alone takes about 40.

What differs from Chromium's glass: on Explore the round "Me" button can lie over the filter button. Chromium shows that button bent in it, this shows only the page.

What only a real iPhone can tell:

- Safari scrolls apart from the page's script, so the glass may trail the page by a frame or two, most of all in the bounce at an end, or at 120 Hz while script runs at 60 (30 in low power mode).
- How long the shaders take to make the first time, how many frames it keeps, warmth and battery.
- Whether Safari takes the chip's memory away in the background. The glass is then made again, or stays frosted.
- Colours: the drawn copy is sRGB, the screen is wider. A strong red could differ slightly from the page beside it.
- Letters are placed line by line. Safari may set them a fraction of a px apart from its own.
- Safari may ignore the size asked for when it makes a picture small. It is then fitted while drawing, which costs more.

## Install

```sh
npm install --save-exact @moerat/liquid-glass@0.1.0
```

Kucino uses the kit's plain entry, `@moerat/liquid-glass`, through one shared scene (`apps/mobile/shell/engine.ts`). Its ready-made components come from `@moerat/liquid-glass/react` and need React 19, which Kucino does not have.

## Limits

- **Web and Android web views only.** It draws with WebGL2 and the DOM, so React Native cannot use it. A native React Native Android app would conflict with this decision; settle that in the platform ADR.
- **Early release.** Version 0.1.0, first published December 2026, one maintainer. Keep the version exact and review the diff before upgrading. Wrap components in `components/ui/` so the kit can be replaced.
- **Fallback.** Without WebGL2 in workers, surfaces fall back to a translucent CSS background. Test that state.
- **Lost graphics.** A phone may take WebGL2 away while the app is open, and the kit does not say so. The page's own colour therefore stays under the kit's glass (`apps/mobile/styles/material.css`), and the page's own blur stays until the kit's picture has reached the screen (`apps/mobile/shell/liquid.ts`).
- **Not verified on a real Android device**, for performance or for contrast.

## How the glass behaves

The aim is the Liquid Glass of current iOS. The iPhone app uses Apple's own material and none of this.

- **A tab bar and a row of choices have a lens.** Press the open one and a clear drop lifts off it, magnifies what is under it, follows the finger, and settles on the one it is let go over (`shell/lens.ts`, `segments.ts`, `finger.ts`). A tap, the keyboard and a screen reader work as on any link or button.
- **A glass button** grows a little under a finger, gathers light and leans after it (`shell/press.ts`).
- **Small glass turns light or dark** with what is behind it, and its marks turn with it. A sheet never turns.
- **`tinted`** is the look, the stronger of the two that iOS offers people. With the clear one, the open tab fell to 1.9:1 over orange food. Now words keep 4.5:1 and marks 3:1 over red, orange, green and both greys, in every theme and accent.
- **The fine line of light at the edge** is part of the material and is drawn by the kit. It is not a border. It was taken out once because the owner wants no rings, and came back with the wish to match iOS.
- With reduced transparency, more contrast or forced colours, or without the graphics, the page draws its own frosted glass.

## Themes

Colours come from tokens in `apps/mobile/style.css`. A theme (`data-palette`: `cozy`, `mono`, `olive`) sets paper, ink and the tones between, for light and for dark. An accent (`data-accent`) sets only the accent colours, and `own` is the theme's. Use the tokens, never a colour of your own, or a theme will miss it. `--night` and `--haze` are for the dark behind photos, `--mist` for quiet words on glass.

## Usage rules

- Glass is for navigation, floating controls and command surfaces, not whole pages.
- Keep the forest/gold/cream/sage tokens. Set the label colour explicitly on tinted buttons; in a sample screen the default was unreadable on forest green.
- A new row of choices gets its lens with `segmented(row)`, a new surface its glass with `glass(surface)`.
- Accessibility, state and contrast requirements in [`frontend-quality.md`](frontend-quality.md) still apply.

## Questions, tiles and signs

- **A question fills the screen** (`apps/mobile/diet`): one short line, answers to tap, at most one main button and one quiet way on. `photoTile` is a photograph melting into its own colour with a name in it. A chosen one gets a tick and keeps its light while the others step back.
- **A warning on a dish** is `warning()` in `diet/sign.ts`: a yellow sign and its reason, such as "Has milk". It takes the place of the line under the name and never stands without words.

## Settings rows

For Settings and any list of the same kind (`apps/mobile/settings/row.ts`, `styles/settings.css`). The rows on "Me" are the older, taller kind (`shell/entry.ts`) and stay as they are.

- **A row** is at least 48 px tall: a small bare mark (22 px, the quiet colour, nothing behind it), its name, what it is set to on the far side in the language's own words, and one chevron (`rowTo`, `rowFor`) or one switch (`rowSwitch`), never both. A row that does its one thing at once, as "Version" does, has neither.
- **What a row does** is one hidden line. The search reads it and a screen reader says it after the name. Give every row its own line: two rows with the same line cannot be told apart.
- **A group** is a quiet heading over one soft surface (`group`). No lines between rows and none around the group. Groups are told apart by space and by the tone of the surface.
- **A long value gives way before the name does**, down to its longest word and two lines. With very large text it goes under the name.
- **A switch** is the whole row. The small track only shows which way it stands. Use a switch only for something that is on or off at once. Something to be explained, as the voice is, is a row that opens a sheet.
- **Short picks open a sheet, heavy ones a page.** Language and meat are sheets. The look and the data are pages under Settings (`#/settings/look`, `#/settings/data`).
- **Columns:** one on a phone, two from 834 px, three from 1200 px. A group is never split over two.
- **Red is for erasing only** (`--danger`, `.danger`): red words on the soft surface, never a red slab. The safe choice is the main button of its sheet and has the focus.

## No fill behind small marks

Owner preference, 26 December 2026, for everything from here on.

- **An icon, a number, or both together stand alone.** No pill, circle or tint behind them, in any state. The heart with its number is the model: `styles/hearts.css`.
- **Marks on a dish's card** stand side by side in the lower corner, white on its fill: a chef's hat for a dish a famous chef cooks too, and the halal words. Add one only through `marksOf` (`apps/mobile/shell/marks.ts`). On a plain page the hat takes the colour of the text, with its meaning in words beside it.
- **What is chosen or on shows in the icon itself:** its colour, or outline turning solid.
- **The touch area stays 44 points** (48 on Android), unseen.
- **A fill is for** the one main button of a screen, fields, rows of choices, boxes to tick, cards, and the glass bars and buttons that float over food.
