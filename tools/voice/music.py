"""Composes and plays the music of the introduction. Nothing in it was recorded or borrowed.

A slow waltz in G, in the manner of a lullaby: a nylon guitar alone, then strings, bass and a
soft piano. Each instrument is worked out from how it sounds in the world. The guitar is a
plucked string that loses its brightness as it rings, inside a wooden body. The piano has felt
over its hammers. The sixteen bars end where they begin, so the music can go round.
README.md says how to run it.
"""
import argparse
import json
from pathlib import Path

import numpy as np
import pyloudnorm
from scipy.signal import butter, fftconvolve, lfilter, sosfilt

from room import PEAK, ffmpeg

RATE = 48000
BEAT = 60 / 84
BAR = 3 * BEAT
GAP = .25
LOUDNESS = -18
rng = np.random.default_rng(12)

# Bass, then the four strings the fingers go over.
CHORDS = {
    "G": (43, 55, 59, 62, 67), "D/F#": (42, 57, 62, 66, 69), "Em7": (40, 55, 59, 62, 67),
    "Bm7": (47, 57, 62, 66, 69), "Cmaj7": (48, 55, 59, 64, 67), "G/B": (47, 55, 62, 67, 71),
    "Am7": (45, 55, 60, 64, 67), "D7sus": (50, 57, 60, 67, 69), "D": (50, 57, 62, 66, 69),
    "Em": (40, 55, 59, 64, 67), "D7": (50, 57, 60, 66, 69), "G/D": (50, 55, 59, 62, 67),
}
BARS = ("G", "D/F#", "Em7", "Bm7", "Cmaj7", "G/B", "Am7", "D7sus",
        "Cmaj7", "D", "Bm7", "Em", "Am7", "D7", "G", "G/D")
# Bar, beat, length in beats, note.
MELODY = ((4, 0, 2, 76), (4, 2, 1, 74), (5, 0, 3, 71), (6, 0, 2, 72), (6, 2, 1, 71), (7, 0, 3, 69),
          (8, 0, 1, 67), (8, 1, 1, 71), (8, 2, 1, 76), (9, 0, 2, 78), (9, 2, 1, 76), (10, 0, 3, 74),
          (11, 0, 1, 71), (11, 1, 1, 76), (11, 2, 1, 79), (12, 0, 2, 76), (12, 2, 1, 72),
          (13, 0, 1, 74), (13, 1, 1, 72), (13, 2, 1, 69), (14, 0, 3, 71))


def pitch(note):
    return 440 * 2 ** ((note - 69) / 12)


def clock(length):
    return np.arange(int(length * RATE)) / RATE


def low(sound, edge, order=1):
    return sosfilt(butter(order, edge, "lowpass", fs=RATE, output="sos"), sound)


def guitar(note, length, touch):
    """A pluck runs round the string. Each time round it is a little darker and a little quieter."""
    f = pitch(note)
    ring = np.interp(note, (40, 72), (5.5, 2.4))
    dark = np.interp(note, (40, 72), (.18, .055))
    trip = RATE / f - 1
    whole, part = int(trip), trip - int(trip)
    keep = 10 ** (-3 / (f * ring))
    loop = np.convolve((dark / 2, 1 - dark, dark / 2), (1 - part, part)) * keep
    pluck = rng.normal(size=whole + 1)
    pluck = low(pluck, 900 + 2600 * touch, 2)
    pluck -= pluck.mean()
    start = np.zeros(int(length * RATE))
    start[: len(pluck)] = pluck / np.sqrt((pluck**2).mean())
    # A finger near the sound hole leaves out the tones that would have to be still there.
    near = max(1, int(.21 * RATE / f))
    start[near:] -= .8 * start[:-near]
    back = np.concatenate([(1,), np.zeros(whole - 1), -loop])
    string = lfilter((1,), back, start)
    fade = np.minimum(1, (length - clock(length)) / .12)
    return string * fade * touch


def body(sound):
    """What the wood and the air in the box add. It is broad, so no single note stands out."""
    out = low(sound, 5200) * .8
    for f, rings, much in ((104, .02, .7), (208, .012, .5), (420, .006, .3), (640, .004, .2)):
        t = clock(rings * 6)
        box = np.sin(2 * np.pi * f * t) * np.exp(-t / rings) * 2 / (rings * RATE)
        out += fftconvolve(sound, box)[: len(sound)] * much
    return out


def piano(note, length, touch):
    t = clock(length + 1.6)
    out = np.zeros(len(t))
    f = pitch(note)
    for k in range(1, 9):
        tone = k * f * np.sqrt(1 + .0004 * k * k)
        much = np.exp(-.78 * (k - 1)) * (1 if k % 7 else .3)
        for off in (-.35, .3):
            out += much * np.sin(2 * np.pi * (tone + off * k * .3) * t + rng.uniform(0, .6)) * np.exp(-t * (.75 + .5 * k))
    felt = low(rng.normal(size=len(t)), 420, 2) * np.exp(-t / .018) * .9
    damp = np.where(t < length, 1, np.exp(-(t - length) / .28))
    return (out + felt) * np.minimum(1, t / .006) * damp * touch


def strings(notes, length):
    t = clock(length + 1.4)
    swell = np.minimum(1, t / 1.1) ** 1.5 * np.where(t < length, 1, np.exp(-(t - length) / .42))
    ears = np.zeros((2, len(t)))
    for note in notes:
        for voice in range(6):
            f = pitch(note) * 2 ** (rng.normal(0, 5) / 1200)
            shake = 1 + .0022 * np.sin(2 * np.pi * rng.uniform(4.6, 5.6) * t + rng.uniform(0, 6)) * np.minimum(1, t / 1.5)
            turn = 2 * np.pi * np.cumsum(f * shake) / RATE + rng.uniform(0, 6)
            tone = sum(np.sin(k * turn) / k**1.7 for k in range(1, 9))
            side = voice / 5
            ears += np.stack((np.cos(side * np.pi / 2), np.sin(side * np.pi / 2)))[:, None] * tone
    return low(ears, 1900) * swell / len(notes)


def add(score, at, sound, much, side=.5):
    """Lays a sound into the round: what rings past the end is heard again at the beginning."""
    ears = sound if sound.ndim == 2 else np.stack((np.cos(side * np.pi / 2), np.sin(side * np.pi / 2)))[:, None] * sound
    place = (int(at * RATE) + np.arange(ears.shape[1])) % score.shape[1]
    np.add.at(score, (slice(None), place), ears * much)


def hall(score, wrap):
    """A small warm room with a wooden floor."""
    t = clock(1.9)
    out = score.copy()
    for ear in (0, 1):
        echo = rng.normal(size=len(t)) * np.exp(-t / .3)
        echo = .6 * low(echo, 2600) + .4 * low(echo, 900) * np.exp(-t / .6)
        echo[: int(.018 * RATE)] = 0
        echo = sosfilt(butter(2, 180, "highpass", fs=RATE, output="sos"), echo)
        echo /= np.sqrt((echo**2).sum())
        source = .7 * score[ear] + .3 * score[1 - ear]
        wet = fftconvolve(source, echo)
        dry = len(source)
        out[ear] += .3 * wet[:dry]
        if wrap:
            out[ear, : len(wet) - dry] += .3 * wet[dry:]
    return out


def theme():
    length = int(round(len(BARS) * BAR * RATE))
    plucked, rest = np.zeros((2, length)), np.zeros((2, length))
    for bar, name in enumerate(BARS):
        bass, *fingers = CHORDS[name]
        start = bar * BAR
        order = (bass, fingers[0], fingers[1], fingers[3], fingers[2], fingers[1])
        for i, note in enumerate(order):
            touch = (.95, .5, .56, .7, .55, .46)[i] * rng.uniform(.92, 1.06)
            late = rng.uniform(0, .011) + (.004 if i else 0)
            add(plucked, start + i * BEAT / 2 + late, guitar(note, 3.1 if i else 3.6, touch), .5, .4)
        if bar >= 4:
            grow = np.interp(bar, (4, 8, 13, 15), (.5, .85, .9, .45))
            add(rest, start - .12 if bar else start, strings((bass + 12, *fingers[:3]), BAR), .05 * grow)
    for bar, beat, long, note in MELODY:
        touch = .78 if beat else .92
        add(rest, bar * BAR + beat * BEAT + rng.uniform(0, .012), piano(note, long * BEAT * 1.05, touch), .24, .62)
    return hall(np.stack([body(ear) for ear in plucked]) + rest, True)


def close():
    """The last chord, let ring: for the moment the kitchen opens into the app."""
    score = np.zeros((2, int(6.4 * RATE)))
    plucked = np.zeros_like(score)
    for i, note in enumerate((43, 50, 55, 59, 62, 67)):
        add(plucked, i * .07, guitar(note, 5.4, .8 - .05 * i), .5, .4)
    rest = np.zeros_like(score)
    add(rest, .5, piano(79, 3.2, .6), .2, .62)
    add(rest, .46, piano(74, 3.2, .5), .2, .58)
    add(rest, 0, strings((55, 62, 67, 71), 3), .05)
    out = hall(np.stack([body(ear) for ear in plucked]) + rest, False)
    return out * np.minimum(1, (6.4 - clock(6.4)) / 1.5)


def main():
    ask = argparse.ArgumentParser(description=__doc__)
    ask.add_argument("--out", type=Path, default=Path("content/voice"))
    out = ask.parse_args().out
    meter = pyloudnorm.Meter(RATE)
    parts, takes, at = [], {}, 0.
    first = theme()
    gain = 10 ** ((LOUDNESS - meter.integrated_loudness(first.T)) / 20)
    n = int(GAP * RATE)
    still = np.zeros((2, n))
    # Browsers may place an MP3 a few hundredths of a second late. The round goes on past both
    # of its ends, so that it never turns on silence.
    for name, sound, ends in (("waltz", first, (first[:, -n:], first[:, :n])), ("close", close(), (still, still))):
        takes[name] = [round(at + GAP, 3), round(sound.shape[1] / RATE, 3)]
        parts += [ends[0], sound, ends[1]]
        at += sound.shape[1] / RATE + 2 * GAP
    full = np.concatenate(parts, axis=1) * gain
    peak = np.abs(full).max()
    full = np.tanh(full / PEAK * .9) * PEAK / np.tanh(.9) if peak > PEAK else full
    how = ["-c:a", "libmp3lame", "-b:a", "64k", "-map_metadata", "-1", "-y", str(out / "music.mp3")]
    ffmpeg("-f", "f32le", "-ar", str(RATE), "-ac", "2", "-i", "-", *how, sound=full.T.ravel())
    (out / "music.json").write_text(json.dumps(takes, indent=1) + "\n")
    print(takes, "peak", round(float(peak), 2), "loudness", round(meter.integrated_loudness(full.T), 1))


if __name__ == "__main__":
    main()
