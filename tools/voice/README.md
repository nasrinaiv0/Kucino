# The sound of the introduction

These scripts make what is in `content/voice`: one voice file for each of the three recipe languages, one file of kitchen sounds, one of music, and where each phrase and sound begins. The app only plays the results. The scripts are needed again when a line of `apps/mobile/intro/script.ts` changes; a unit test (`tests/unit/intro-sound.test.ts`) fails until the new line has been recorded.

## The voice

The mother is "Kitchen Storyteller Mom", a voice the owner designed in their own ElevenLabs account. It is made by a computer and copies no person. Each language was read once as a whole script, two takes each, and one take was chosen by measuring it. **Nobody has listened to it yet.** The recordings themselves stay in the owner's account; the repository holds only what `cut.py` makes of them.

To record a line again: change it in `lines.json` and in `script.ts`, read the whole script of that language in ElevenLabs with that voice, one blank line between the lines, and save the recording as `<language>.mp3` with its word times beside it as `<language>.json`, a list of `[word, start, end]`. This spends the owner's credits, so ask first. `cut.py` stops if a word that was heard is not the word in `lines.json`.

## What to install

Python 3.12 or later with `numpy`, `scipy` and `pyloudnorm`, and `ffmpeg` with MP3. The kitchen recordings come from npm `game-sound-effects` 0.2.6, folder `public/sounds` (CC0 1.0), kept outside the repository.

## How to run them

```sh
python tools/voice/cut.py --from recordings
python tools/voice/kitchen.py --from game-sound-effects/public/sounds
python tools/voice/music.py
```

## Which recording is which sound

| Sound | Recording |
| --- | --- |
| The bed, a simmering pot and a pan behind it | `opengameart/cooking-2`, `freesound/frying_sizzle-1` |
| The door opening and closing | `rpg-audio/doorOpen_2`, `rpg-audio/doorClose_4` (Kenney) |
| Rice into a bowl | single grains from `opengameart/sprinkle-1`, in the ring of `freesound/porcelain-1` |
| Garlic on the board | `rpg-audio/chop` (Kenney) |
| A dish opened | `opengameart/dishes-1` |
| Three dishes set down | `freesound/porcelain-5`, `opengameart/dishes-3`, `freesound/porcelain-4` |
| Water for the hands | `opengameart/water_flow-1` |
| The pan at the end | `freesound/frying_sizzle-1` |
| A picture opening | a breath of air, worked out in `kitchen.py` from noise. No recording |

New sounds go at the end of the list in `kitchen.py`. The chance in a sound depends on the ones before it, so a new one in the middle would change every sound after it.

## The music

`music.py` writes and plays the music by itself, from the rules of a plucked string, a felt piano, a bow and a bass. No recording, sample or borrowed tune is in it. It is a slow waltz in G of 16 bars: the guitar is alone for four, then the others come in. The app plays the waltz round and round, and at the last line lets the closing chord take its place. The welcome is never cut to fit the music.
