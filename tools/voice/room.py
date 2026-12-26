"""What the voice and the kitchen share: reading and saving sound, and the room both stand in."""
import subprocess

import numpy as np
from scipy.signal import butter, fftconvolve, sosfilt

PEAK = 10 ** (-2 / 20)
# Up to this share of the peak nothing is touched. Above it the loudest moments are rounded.
KNEE = 0.7


def ffmpeg(*args, sound=None):
    data = None if sound is None else sound.astype("<f4").tobytes()
    run = ["ffmpeg", "-v", "error", *args]
    return subprocess.run(run, input=data, stdout=subprocess.PIPE, check=True).stdout


def raw(rate):
    return ["-f", "f32le", "-ar", str(rate), "-ac", "1"]


def load(path, rate):
    return np.frombuffer(ffmpeg("-i", str(path), *raw(rate), "-"), "<f4").astype(float)


def filtered(sound, rate, chain):
    out = ffmpeg(*raw(rate), "-i", "-", "-af", chain, *raw(rate), "-", sound=sound)
    return np.frombuffer(out, "<f4").astype(float)


def save(sound, rate, path, bits):
    size = np.abs(sound) / PEAK
    round_off = np.sign(sound) * PEAK * (KNEE + (1 - KNEE) * np.tanh((size - KNEE) / (1 - KNEE)))
    sound = np.where(size > KNEE, round_off, sound)
    how = ["-c:a", "libmp3lame", "-b:a", bits, "-map_metadata", "-1", "-y", str(path)]
    ffmpeg(*raw(rate), "-i", "-", *how, sound=sound)


def room(sound, rate, amount):
    """A small kitchen: a few soft early echoes, far under the sound itself."""
    length = int(0.28 * rate)
    echo = np.random.default_rng(7).normal(size=length) * np.exp(-np.arange(length) / (0.055 * rate))
    echo[: int(0.009 * rate)] = 0
    echo = sosfilt(butter(2, [250, 3800], "bandpass", fs=rate, output="sos"), echo)
    return sound + fftconvolve(sound, echo / np.sqrt((echo**2).sum()) * amount)[: len(sound)]
