"""Records the mother of the introduction: ten phrases in each language.

A line is spoken in one breath, so its melody runs through both phrases, and is then cut in
the pause between them. lines.json has what each phrase says, word for word as in
apps/mobile/intro/script.ts, and how it sounds. README.md says what to install and where from.
"""
import argparse
import json
from pathlib import Path

import numpy as np
import onnxruntime
import pyloudnorm

from room import filtered, room, save

RATE = 24000
LOUDNESS = -18.0
# Quiet before each line. The first waits for the door to open.
LEAD, FIRST = 0.05, 0.75
TAIL = 0.25
# Warmth, a softened "s", and a hand on the loudest syllables. Nothing that can be heard as an effect.
POLISH = (
    "highpass=f=70,deesser=i=0.2:m=0.4:f=0.5,lowshelf=f=220:g=1.5,highshelf=f=7500:g=-1.5,"
    "acompressor=threshold=-22dB:ratio=1.8:attack=12:release=180:knee=6"
)


def quiet_places(sound, step=240):
    """Every pause inside a line, as (start, end) in samples."""
    loud = np.sqrt(np.convolve(sound**2, np.ones(step) / step, "same"))[::step]
    still = np.flatnonzero(loud < loud.max() * 0.02)
    runs = np.split(still, np.flatnonzero(np.diff(still) > 1) + 1)
    return [(run[0] * step, (run[-1] + 1) * step) for run in runs if len(run) >= 4]


def trimmed(sound):
    loud = np.flatnonzero(np.abs(sound) > 0.004)
    return sound[max(0, loud[0] - 480) : loud[-1] + 1920]


class Mother:
    def __init__(self, args, mix):
        self.model = args.session
        self.letters = args.letters
        read = lambda name: np.fromfile(args.voices / f"{name}.bin", np.float32).reshape(-1, 1, 256)
        self.style = sum(share * read(name) for name, share in mix.items())

    def line(self, phrases, speed, rest):
        """One line in one breath, and where its second phrase begins."""
        sounds = " ".join(phrases)
        ids = [self.letters[letter] for letter in sounds]
        feed = {
            "input_ids": np.array([[0, *ids, 0]], np.int64),
            "style": self.style[len(ids)].astype(np.float32),
            "speed": np.array([speed], np.float32),
        }
        sound = trimmed(self.model.run(None, feed)[0].reshape(-1))
        # The pause nearest to where the first phrase should end, by its share of the letters.
        guess = len(sound) * len(phrases[0]) / len(sounds)
        start, end = min(quiet_places(sound), key=lambda at: abs((at[0] + at[1]) / 2 - guess))
        middle = (start + end) // 2
        sound = np.concatenate([sound[:middle], np.zeros(int(rest * RATE)), sound[middle:]])
        return sound, end + int(rest * RATE) - int(0.06 * RATE)


def record(args, language, script):
    mother = Mother(args, script["voice"])
    parts, cuts, at = [], {}, 0.0
    for number, line in enumerate(script["lines"]):
        sound, second = mother.line(line["say"], line["speed"], line["rest"])
        lead = FIRST if number == 0 else LEAD
        parts += [np.zeros(int(lead * RATE)), sound, np.zeros(int(TAIL * RATE))]
        whole = lead + len(sound) / RATE
        middle = lead + second / RATE
        first, then = line["text"]
        cuts[first] = [round(at, 3), round(middle, 3)]
        # The last phrase keeps the quiet after it, so the voice is never cut at its edge.
        cuts[then] = [round(at + middle, 3), round(whole - middle + TAIL / 2, 3)]
        at += whole + TAIL
    sound = room(filtered(np.concatenate(parts), RATE, POLISH), RATE, 0.075)
    sound = sound * 10 ** ((LOUDNESS - pyloudnorm.Meter(RATE).integrated_loudness(sound)) / 20)
    save(sound, RATE, args.out / f"{language}.mp3", "56k")
    return cuts


def main():
    ask = argparse.ArgumentParser(description=__doc__)
    for name in ("model", "voices", "letters"):
        ask.add_argument(f"--{name}", type=Path, required=True)
    ask.add_argument("--out", type=Path, default=Path("content/voice"))
    ask.add_argument("languages", nargs="*")
    args = ask.parse_args()
    args.session = onnxruntime.InferenceSession(str(args.model), providers=["CPUExecutionProvider"])
    args.letters = json.loads(args.letters.read_text())["vocab"]
    script = json.loads(Path(__file__).with_name("lines.json").read_text())
    listed = args.out / "voice.json"
    cuts = json.loads(listed.read_text()) if listed.exists() else {}
    for language in args.languages or script:
        cuts[language] = record(args, language, script[language])
    listed.write_text(json.dumps(cuts, indent=2, ensure_ascii=False) + "\n")


if __name__ == "__main__":
    main()
