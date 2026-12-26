"""Cuts the kitchen of the introduction from free recordings.

Every sound starts as a recording of the real thing, but for two. No recording of rice was
found: it is poured from single grains recorded falling out of a salt cellar, into the ring of
a real porcelain bowl. The breath of air is worked out here. Every sound is kept at a full
level; how loud it plays is decided in apps/mobile/intro/cues.ts. README.md names the recordings.
"""
import argparse
import json
from pathlib import Path

import numpy as np
import pyloudnorm
from scipy.signal import fftconvolve

from room import filtered, load, room, save

RATE = 32000
GAP = 0.1
rng = np.random.default_rng(26)


def seconds(length):
    return int(length * RATE)


def shaped(sound, *points):
    """Follows a level drawn as (second, level) points."""
    at, level = zip(*points)
    return sound * np.interp(np.arange(len(sound)) / RATE, at, level)


def placed(length, *sounds):
    out = np.zeros(seconds(length))
    for at, level, sound in sounds:
        start = seconds(at)
        part = sound[: len(out) - start]
        out[start : start + len(part)] += level * part
    return out


def faster(sound, by):
    """Played a little faster or slower, so that no two knocks are the same knock."""
    return np.interp(np.arange(0, len(sound) - 1, by), np.arange(len(sound)), sound)


def level(sound):
    return sound / np.sqrt((sound**2).mean())


def looped(sound, over=1.0):
    """Ends where it began: its last second is blended into its first."""
    n = seconds(over)
    turn = np.sqrt(np.linspace(0, 1, n))
    return np.concatenate([sound[:n] * turn + sound[-n:] * turn[::-1], sound[n:-n]])


def simmer(of):
    """The bed: a pot on a low fire, and something frying gently behind it."""
    pot = filtered(of("opengameart/cooking-2")[: seconds(9)], RATE, "highpass=f=90,lowpass=f=2600")
    pan = filtered(of("freesound/frying_sizzle-1")[seconds(1) : seconds(10)], RATE, "highpass=f=300,lowpass=f=6500")
    return looped(level(pot) + 0.4 * level(pan))


def door(of):
    return filtered(of("rpg-audio/doorOpen_2"), RATE, "highpass=f=70,lowpass=f=10000")


def shut(of):
    return filtered(of("rpg-audio/doorClose_4"), RATE, "highpass=f=60,lowpass=f=6000")


def grains_of(shaken, most=120):
    """Single grains, picked out of a recording of many: the loudest ticks that stand alone."""
    found, grains = [], []
    for at in np.argsort(-np.abs(shaken))[::40]:
        if at < 40 or at > len(shaken) - 300 or any(abs(at - other) < 300 for other in found):
            continue
        found.append(at)
        tick = shaken[at - 20 : at + 180] * np.interp(np.arange(200), [0, 20, 200], [0, 1, 0])
        grains.append(tick / np.abs(tick).max())
        if len(grains) == most:
            break
    return grains


def rice(of):
    long, count = 2.0, 6000
    grains = grains_of(filtered(of("opengameart/sprinkle-1"), RATE, "highpass=f=1200"))
    bowl = of("freesound/porcelain-1")
    bowl = shaped(bowl / np.abs(bowl).max(), (0, 1), (0.1, 0))[: seconds(0.1)]
    # A hand tips, pours and shakes out the last grains.
    when = np.concatenate([rng.beta(1.7, 2.2, count) * 1.5, 1.35 + rng.exponential(0.12, 60)])
    falling = np.zeros(seconds(long))
    for at in when[when < long - 0.2]:
        tick = faster(grains[rng.integers(len(grains))], rng.uniform(0.8, 1.6))
        start = seconds(at)
        falling[start : start + len(tick)] += tick * rng.lognormal(0, 0.35)
    knots = np.arange(0, long, 0.06)
    falling *= np.interp(np.arange(len(falling)) / RATE, knots, 1 + 0.2 * rng.normal(size=len(knots)))
    falling = filtered(falling, RATE, "highpass=f=1200,lowpass=f=13000")
    ring = fftconvolve(falling, bowl)[: len(falling)]
    # The bowl rings while it is empty and goes dull as it fills.
    full = np.clip(np.arange(len(falling)) / seconds(0.8), 0, 1)
    return falling / falling.std() + 0.35 * ring / ring.std() * (1 - 0.8 * full)


def garlic(of):
    knife = of("rpg-audio/chop")
    cuts = ((0, 0.7, 1), (0.17, 1, 1.06), (0.33, 0.8, 0.95), (0.52, 0.95, 1.02), (0.67, 0.7, 1.08))
    return placed(0.95, *((at, loud, faster(knife, by)) for at, loud, by in cuts))


def lid(of):
    return of("opengameart/dishes-1")[seconds(0.45) :]


def plates(of):
    """Three dishes put down, at the moments they land in the picture (shots.ts)."""

    def put(name, start, length):
        part = shaped(of(name)[seconds(start) :][: seconds(length)], (0, 1), (length * 0.6, 0.8), (length, 0))
        return part / np.abs(part).max()

    return placed(
        0.8,
        (0, 0.7, put("freesound/porcelain-5", 0.17, 0.18)),
        (0.24, 0.8, put("opengameart/dishes-3", 0, 0.28)),
        (0.48, 0.7, put("freesound/porcelain-4", 0.48, 0.2)),
    )


def water(of):
    tap = filtered(of("opengameart/water_flow-1"), RATE, "highpass=f=120,lowpass=f=8000")
    return shaped(tap[: seconds(3)], (0, 0), (0.18, 1), (1.7, 0.9), (3, 0))


def sizzle(of):
    """Food meets the hot pan: a burst, then it settles."""
    pan = of("freesound/frying_sizzle-1")
    # The place where the pan is loudest.
    n = seconds(4)
    power = np.convolve(pan**2, np.ones(n), "valid")
    start = int(power[:: seconds(0.05)].argmax()) * seconds(0.05)
    burst = filtered(pan[start : start + n], RATE, "highpass=f=180,lowpass=f=9500")
    return shaped(burst, (0, 0), (0.05, 1), (0.35, 0.95), (1.4, 0.5), (3, 0.36), (4, 0))


def air(_):
    """A breath of warm air as the picture moves. It is the only sound here with no recording in it."""
    long = 1.5
    noise = rng.normal(size=seconds(long))
    at = np.arange(len(noise)) / RATE
    swell = np.exp(-(((at - 0.55) / np.where(at < 0.55, 0.24, 0.36)) ** 2))
    low = filtered(noise, RATE, "highpass=f=120,lowpass=f=700,lowpass=f=700")
    high = filtered(noise, RATE, "highpass=f=700,lowpass=f=2200,lowpass=f=2200")
    return (level(low) + 0.4 * level(high) * swell) * swell


SOUNDS = (simmer, door, shut, rice, garlic, lid, plates, water, sizzle, air)
# A knife on a board turns into a drum with any echo at all, and the bed has a room of its own.
DRY = (simmer, garlic)


def main():
    ask = argparse.ArgumentParser(description=__doc__)
    ask.add_argument("--from", dest="source", type=Path, required=True, help="the package's public/sounds")
    ask.add_argument("--out", type=Path, default=Path("content/voice"))
    args = ask.parse_args()
    meter = pyloudnorm.Meter(RATE, block_size=0.1)
    parts, cuts, at = [], {}, 0.0
    for make in SOUNDS:
        sound = make(lambda name: load(args.source / f"{name}.mp3", RATE))
        still = np.zeros(seconds(GAP))
        before, after = still, still
        if make not in DRY:
            sound = room(np.concatenate([sound, np.zeros(seconds(0.25))]), RATE, 0.06)
        sound *= 10 ** ((-20 - meter.integrated_loudness(sound)) / 20)
        if make is simmer:
            # Browsers may place an MP3 a few hundredths of a second late. The bed goes on past
            # both of its ends, so that its loop never turns on silence.
            before, after = sound[-seconds(GAP) :], sound[: seconds(GAP)]
        cuts[make.__name__] = [round(at + GAP, 3), round(len(sound) / RATE, 3)]
        parts += [before, sound, after]
        at += len(sound) / RATE + 2 * GAP
    save(np.concatenate(parts), RATE, args.out / "kitchen.mp3", "64k")
    (args.out / "kitchen.json").write_text(json.dumps(cuts, indent=2) + "\n")


if __name__ == "__main__":
    main()
