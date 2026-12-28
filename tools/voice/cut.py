"""Prepares the recorded mother of the introduction: cuts each recording into its phrases.

Each language is one recording of the whole script. The words and when each one is said come with
it, in <language>.json: a list of [word, start, end]. The cut between two phrases is made in the
quiet between their words. Then all languages get the same small room and the same loudness.
"""
import argparse
import json
import re
from pathlib import Path

import numpy as np
import pyloudnorm

from room import filtered, load, room, save

RATE = 44100
LOUDNESS = -18.0
# Quiet before the first line, while the door opens, and around every other.
FIRST, LEAD, TAIL = 0.75, 0.05, 0.25
# How much of a pause is kept before a phrase and after it.
BEFORE, AFTER = 0.09, 0.22
FADE = 0.012
# A recording that ends on its last sound is let go softly, and the room carries it out.
LETGO = 0.12
# Rumble and a sharp "s" only. The recording is a finished voice.
POLISH = "highpass=f=70,deesser=i=0.12:m=0.35:f=0.5"
STEP = 0.005


def level(sound):
    step = int(STEP * RATE)
    whole = sound[: len(sound) // step * step].reshape(-1, step)
    return 20 * np.log10(np.sqrt((whole**2).mean(1)) + 1e-9)


def pause(loud, floor, last, following):
    """The longest quiet between the heart of one word and the heart of the next."""
    start = int((last[1] + (last[2] - last[1]) * 0.4) / STEP)
    end = int((following[1] + (following[2] - following[1]) * 0.7) / STEP)
    still = np.flatnonzero(loud[start:end] < floor)
    runs = [run for run in np.split(still, np.flatnonzero(np.diff(still) > 1) + 1) if len(run)]
    if not runs:
        lowest = start + int(np.argmin(loud[start:end]))
        return lowest * STEP, lowest * STEP
    run = max(runs, key=len)
    return (start + run[0]) * STEP, (start + run[-1] + 1) * STEP


def spoken(phrase):
    return [re.sub(r"[^\w’'-]", "", word).lower() for word in phrase.split()]


def record(source, out, language, lines):
    sound = load(source / f"{language}.mp3", RATE)
    words = json.loads((source / f"{language}.json").read_text())
    loud = level(sound)
    floor = np.percentile(loud, 95) - 34
    phrases, at = [], 0
    for phrase in (phrase for line in lines for phrase in line):
        said = spoken(phrase)
        heard = [spoken(word)[0] for word, _, _ in words[at : at + len(said)]]
        if heard != said:
            raise SystemExit(f"{language}: {phrase!r} was heard as {' '.join(heard)!r}")
        phrases.append((phrase, words[at], words[at + len(said) - 1]))
        at += len(said)
    if at != len(words):
        raise SystemExit(f"{language}: words are left over")
    length = len(sound) / RATE
    quiet = [(0.0, 0.0)]
    quiet += [pause(loud, floor, one[2], two[1]) for one, two in zip(phrases, phrases[1:])]
    ends = np.flatnonzero(loud > floor)
    quiet[0] = (0.0, ends[0] * STEP)
    quiet.append(((ends[-1] + 1) * STEP, length))

    parts, cuts, now = [], {}, 0.0
    for number in range(0, len(phrases), 2):
        lead = FIRST if number == 0 else LEAD
        start = max(quiet[number][0], quiet[number][1] - BEFORE)
        stop = min(quiet[number + 2][1], quiet[number + 2][0] + AFTER)
        middle = max(quiet[number + 1][0], quiet[number + 1][1] - BEFORE)
        line = sound[int(start * RATE) : int(stop * RATE)].copy()
        edge = np.linspace(0, 1, int(FADE * RATE))
        line[: len(edge)] *= edge
        off = edge if stop < length else np.sin(np.linspace(0, np.pi / 2, int(LETGO * RATE)))
        line[-len(off) :] *= off[::-1]
        parts += [np.zeros(int(lead * RATE)), line, np.zeros(int(TAIL * RATE))]
        first, whole = lead + middle - start, lead + len(line) / RATE
        cuts[phrases[number][0]] = [round(now, 3), round(first, 3)]
        # The last phrase keeps the quiet after it, so the voice is never cut at its edge.
        cuts[phrases[number + 1][0]] = [round(now + first, 3), round(whole - first + TAIL / 2, 3)]
        now += whole + TAIL
    sound = room(filtered(np.concatenate(parts), RATE, POLISH), RATE, 0.05)
    sound = sound * 10 ** ((LOUDNESS - pyloudnorm.Meter(RATE).integrated_loudness(sound)) / 20)
    save(sound, RATE, out / f"{language}.mp3", "56k")
    return cuts


def main():
    ask = argparse.ArgumentParser(description=__doc__)
    ask.add_argument("--from", dest="source", type=Path, required=True)
    ask.add_argument("--out", type=Path, default=Path("content/voice"))
    args = ask.parse_args()
    script = json.loads(Path(__file__).with_name("lines.json").read_text())
    cuts = {language: record(args.source, args.out, language, script[language]) for language in script}
    (args.out / "voice.json").write_text(json.dumps(cuts, indent=2, ensure_ascii=False) + "\n")


if __name__ == "__main__":
    main()
