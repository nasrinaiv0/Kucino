# The sound of the introduction

These scripts make what is in `content/voice`: one voice file for each of the three recipe languages, one file of kitchen sounds, one of music, and where each phrase and sound begins. The app only plays the results. The scripts are needed again when a line of `apps/mobile/intro/script.ts` changes; a unit test (`tests/unit/intro-sound.test.ts`) fails until the new line has been recorded.

## What to install

Python 3.12 or later with `numpy`, `scipy`, `onnxruntime` and `pyloudnorm`, and `ffmpeg` with MP3. Then, outside the repository:

| What | From | Licence |
| --- | --- | --- |
| The speaking model, `model_quantized.onnx` of Kokoro-82M v1.0 (SHA-256 `fbae9257e1e05ffc727e951ef9b9c98418e6d79f1c9b6b13bd59f5c9028a1478`) | npm `kokoro-q8-shards` 1.0.0, its six parts joined in order | Apache 2.0 |
| The voices, `af_heart`, `bf_emma`, `ef_dora` and `if_sara` | npm `kokoro-js` 1.2.1, folder `voices` | Apache 2.0 |
| The model's list of letters, `config.json` | PyPI `kokoro-onnx` 0.7.0 | MIT |
| The kitchen recordings | npm `game-sound-effects` 0.2.6, folder `public/sounds` | CC0 1.0 |

## How to run them

```sh
python tools/voice/say.py --model kokoro.onnx --voices voices --letters config.json      # all languages
python tools/voice/say.py --model kokoro.onnx --voices voices --letters config.json fil  # one
python tools/voice/kitchen.py --from game-sound-effects/public/sounds
python tools/voice/music.py
```

A new line is written twice in `lines.json`: as it is read (`text`) and as it sounds (`say`), in the phonetic letters of `config.json`. The Filipino lines were written by hand, with the stress marked on each word, because the model was never taught Filipino.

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
