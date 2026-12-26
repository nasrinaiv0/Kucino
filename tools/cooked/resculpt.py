"""Gives the meat of a dish real flesh, with the Blender sculpting of the raw studio.

The studio lays the pieces out. This takes all pieces of one glaze where they lie, raises
their fibres, pores and folds, and puts back a light copy that wears the baked result.
"""

import sys
from pathlib import Path

import numpy as np

from model import Material, Surface, axis

sys.path.append(str(Path(__file__).resolve().parents[1] / "raw"))
import studio  # noqa: E402
from carve import Plan, carve  # noqa: E402

# Dish units in one sculpture unit, so pieces are as large as the raw ones.
SCALE = 6.0


def resculpt(dish, glaze, plan, rough=0.4, ao=0.8):
    (key,) = [key for key in dish.parts if key[1] == glaze]
    albedo = dish.materials[glaze].texture[0] if dish.materials[glaze].texture else None
    parts = [
        studio.Surface(axis(p.pos) / SCALE, p.uv, p.color, p.indices,
                       rest=None if p.rest is None else axis(p.rest) / SCALE)
        for p in dish.parts[key]
    ]
    finish, made = carve(studio.Finish(glaze, rough, albedo), parts, plan)
    back = lambda a: a[:, (0, 2, 1)] * np.array((1., -1., 1.))  # noqa: E731
    normal = back(made.normal)
    normal /= np.linalg.norm(normal, axis=1, keepdims=True)
    dish.parts[key] = [Surface(back(made.points) * SCALE, normal, made.color, made.uv, made.faces)]
    dish.materials[glaze] = Material(rough, (finish.albedo, finish.normal, None), 1., 1., ao)


def swollen(s):
    p = s.place
    s.raise_by(0.04 * p.noise(2.4, 2, seed=1.0) + 0.016 * p.noise(6, 3, seed=2.0))


def boiled_belly(s):
    """Rind, fat and lean in layers. Boiling draws the lean back from the soft fat."""
    p = s.place
    level = s.along + p.noise(3.4, 3, seed=2.0) * 0.06
    band = lambda a, b: level.step(a - 0.012, a + 0.012) * level.step(b + 0.012, b - 0.012)  # noqa: E731
    fat = band(0.25, 0.34).most(band(0.545, 0.6)).most(level.step(0.67, 0.7))
    rind = level.step(0.845, 0.875)
    q = p.shift(p.noise(2.6, 2, seed=3.0) * 0.14)
    fibre = q.scale(1, 5, 6).noise(3.2, 5, 0.62, seed=5.0)
    split = (1 - (q.scale(0.7, 3, 3.4).noise(2.4, 2, seed=6.0) * 2).abs()) ** 9
    silk = p.noise(9, 4, 0.55, seed=4.0)
    lean = 1 - fat
    s.raise_by(0.028 * fat + lean * (0.02 * fibre - 0.022 * split) + 0.01 * silk)
    tone = (fibre * 1.5 + silk * 0.5 - split * 0.3 + 0.56).step(0, 1)
    meat = tone.mix((0.27, 0.125, 0.075, 1), (0.66, 0.42, 0.29, 1))
    cream = (silk * 1.3 + 0.55).step(0, 1).mix((0.74, 0.53, 0.33, 1), (0.95, 0.83, 0.63, 1))
    crust = (silk * 1.5 + fibre * 0.4 + 0.5).step(0, 1).mix((0.42, 0.19, 0.07, 1), (0.72, 0.43, 0.2, 1))
    s.store("paint", rind.mix(fat.mix(meat, cream), crust))


def _stewed(dark, light, sinew, cap):
    def skin(s):
        """Bundles of fibre that long cooking has begun to pull apart."""
        p = s.place
        q = p.shift(p.noise(2.2, 2, seed=2.0) * 0.18)
        bundle = q.scale(0.55, 2.6, 2.6).noise(2.3, 2, 0.5, seed=3.0)
        split = (1 - (bundle * 2).abs()) ** 7
        fibre = q.scale(0.8, 6, 6).noise(3, 5, 0.62, seed=5.0)
        wet = p.noise(12, 4, 0.55, seed=4.0)
        s.raise_by(0.03 * bundle - 0.034 * split + 0.017 * fibre + 0.005 * wet)
        tone = (fibre * 1.3 + bundle * 0.8 + wet * 0.4 - split * 0.35 + 0.55).step(0, 1)
        meat = tone.mix(dark, light)
        seam = (p.noise(1.9, 2, seed=8.0).abs() + wet * 0.02).step(0.03, 0.008) * 0.75
        fat = (s.along + p.noise(4, 3, seed=9.0) * 0.1).step(cap, cap + 0.03)
        pale = (wet * 1.2 + 0.6).step(0, 1).mix((0.7, 0.5, 0.31, 1), (0.93, 0.8, 0.6, 1))
        s.store("paint", fat.mix(seam.mix(meat, sinew), pale))

    return skin


def poached_skin(s):
    """Loose wet skin over cooked chicken: soft folds, raised pores, golden where it is fat."""
    p = s.place.shift(s.place.noise(4, 2, seed=3.0) * 0.05)
    cover = p.noise(2.6, 2, seed=4.0).step(-0.12, 0.08)
    pore = p.cells(22, 0.62, seed=1.0).step(0.36, 0.04) * cover
    fold = (1 - (p.scale(2.6, 1, 1).noise(2.6, 3, 0.55, seed=5.0) * 2).abs()) ** 6
    ripple = p.noise(14, 4, 0.6, seed=6.0)
    s.raise_by(0.008 * pore + 0.014 * ripple + 0.022 * fold)
    gold = (p.noise(3.2, 3, seed=7.0) * 1.6 + fold * 0.3 + 0.35).step(0, 1)
    flesh = (ripple * 1.1 + pore * 0.3 + 0.5).step(0, 1).mix((0.68, 0.47, 0.29, 1), (0.93, 0.8, 0.6, 1))
    s.store("paint", (gold * 0.45).mix(flesh, (0.82, 0.55, 0.23, 1)))


BEEF = _stewed((0.1, 0.036, 0.014, 1), (0.47, 0.215, 0.095, 1), (0.62, 0.36, 0.15, 1), 2.0)
LAMB = _stewed((0.15, 0.055, 0.025, 1), (0.58, 0.3, 0.155, 1), (0.7, 0.45, 0.23, 1), 0.83)
SIMMERED = {
    "pork": Plan(swollen, boiled_belly, keep=12000, grid=0.04, finer=2, shade=0.35),
    "beef": Plan(swollen, BEEF, keep=12000, grid=0.04, finer=2, shade=0.4),
    "lamb": Plan(swollen, LAMB, keep=12000, grid=0.04, finer=2, shade=0.4),
    "chicken": Plan(swollen, poached_skin, keep=14000, grid=0.035, finer=2, shade=0.3),
}
