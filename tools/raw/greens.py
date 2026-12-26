"""Bundles of leaves, sliced beans, green papaya, cabbage and banana flower."""

import numpy as np
from anatomy import peel, plump
from carve import carve
from leaf import blade, leaf_material
from layout import apart
from physics import lay, settle
from sculpts import PAPAYA
from studio import (
    TAU,
    Finish,
    grid,
    lathe,
    mix,
    oval,
    rgb,
    rings,
    shade,
    sweep,
    tube,
    unit,
    vec,
)
from texture import fibre, rind


def leafy(model):
    spinach = model.name == "kangkong"
    leaf = leaf_material(model.name)
    stem = fibre("stalk", 0.405)
    palette = ["6bae3d", "427733", "649d31", "4f8c42", "8abe4a", "669633"]
    for i in range(6):
        a = (-0.847, -0.439, -0.096, 0.227, 0.553, 0.872)[i]
        if not spinach:
            a += model.random.uniform(-0.161, 0.118)
        length = model.random.uniform(0.91, 1.18)
        phase = 0.74 * i
        b, p = blade(
            length,
            0.228 if spinach else 0.259,
            palette[i],
            phase,
            kind=model.name,
            shape=0.9 if spinach else 0.79,
            count=24,
            sides=18,
        )
        origin = np.array([-0.831 + 0.044 * np.sin(2 * i), 0.038 + 0.021 * i, 0.101 * np.sin(2.1 * i)])
        pos = origin + np.array([np.cos(a), 0.111 + 0.027 * i, -np.sin(a)]) * (0.917 * length)
        orientation = (a, model.random.uniform(-0.318, 0.218), 0.043 + 0.057 * np.sin(i))
        b.transform(pos, orientation)
        p.transform(pos, orientation)
        start = p.points[p.uv[:, 1] == 0][0]
        thickness = 0.027 if spinach else 0.015
        axis = start - origin
        path = [
            [*origin, 0],
            [*(origin + 0.03 * axis), thickness],
            [*(origin + 0.33 * axis + [0.015, -0.027, 0.019]), thickness * 0.935],
            [*(origin + 0.72 * axis + [0.013, -0.018, 0.021]), thickness * 0.814],
            [*start, thickness * 0.667],
            [*(start + axis * 0.116), 0],
        ]
        model.add(stem, tube(path, "89b948", 9, 8), p)
        model.add(leaf, b)
    return 158 if spinach else 118


def beans(model):
    skin = fibre("snap_bean", 0.416, 1.15)
    # Cut edges reveal a paler interior and small central cavity.
    pieces = [
        (-0.395, 0.041, -0.33, 0.91, 0.22),
        (0.229, 0.043, -0.427, 0.877, 0.138),
        (-0.6, 0.046, -0.084, 0.519, 0.412),
        (-0.12, 0.049, -0.123, 0.53, 0.078),
        (0.519, 0.048, -0.205, 0.563, -0.324),
        (-0.524, 0.049, 0.162, 0.487, -0.63),
        (0.056, 0.049, 0.198, 0.617, 0.142),
        (0.568, 0.046, 0.212, 0.488, 0.788),
        (-0.105, 0.162, 0.037, 0.771, 0.211),
        (0.31, 0.165, -0.021, 0.598, -0.56),
        (-0.566, 0.046, 0.412, 0.41, 0.04),
        (0.262, 0.051, 0.439, 0.542, 0.162),
    ]
    bodies = []
    for i, (x, y, z, length, yaw) in enumerate(pieces):
        u, v = rings(21, 12)
        n = np.array(
            [
                0,
                0.47,
                0.87,
                1,
                0.94,
                0.97,
                1.03,
                0.99,
                1,
                0.95,
                0.97,
                1.03,
                0.94,
                0.97,
                0.96,
                1,
                0.97,
                1,
                0.85,
                0.45,
                0,
            ]
        )
        d = np.array(
            [
                0.019,
                0,
                0,
                0.014,
                0.06,
                0.125,
                0.195,
                0.24,
                0.29,
                0.37,
                0.42,
                0.54,
                0.641,
                0.709,
                0.79,
                0.87,
                0.949,
                0.989,
                1,
                1,
                0.978,
            ]
        )
        w = 0.047 + 0.004 * np.cos(7.58 * i)
        phase = 1.146 * i
        path = vec(
            length * (d - 0.5), 0.014 * np.sin(TAU * d + phase), 0.041 * np.sin(np.pi * d + phase)
        )
        tone = mix(
            "39771c",
            "8fbf2a",
            0.39 + 0.22 * np.cos(2 * u + phase) + 0.17 * np.cos(21 * v) + 0.14 * np.sin(i),
        )
        tone = mix(tone, "d2e37f", np.clip((np.abs(v - 0.5) - 0.345) * 28, 0, 1))
        tone[[0, -1]] = rgb("799542")
        part = sweep(
            path,
            n * w,
            tone,
            12,
            aspect=0.951,
            deform=lambda p, u, v: (
                p * (1 + 0.061 * np.cos(4 * u + phase) + 0.045 * np.sin(v * 29 + phase))[..., None]
            ),
        )
        part.transform((x, 0, z), (yaw, 0.075 * i, 0.12 * np.cos(i))).ground(max(0, y - 0.071))
        model.add(skin, part)
        bodies.append([part])
    lay(bodies)
    return 83


# A half papaya from the middle of its back, over the rim and across the cut to the
# floor of its hollow: share of the half width, height, and colour.
HALF = [(np.sin(t), -0.4 * np.cos(t), "4f8a35") for t in np.linspace(0, 1.5, 15)]
HALF += [(1.0, -0.014, "5b963c"), (0.993, -0.003, "8bb75c"), (0.978, 0.0, "b9d38a"), (0.94, 0.0, "dbe6b4")]
HALF += [(0.88, 0.0, "e8eecb"), (0.8, 0.0, "eff2d8"), (0.73, 0.0, "f1f2da"), (0.695, -0.004, "eeeccb")]
HALF += [(0.675, -0.02, "e6dfb4"), (0.655, -0.06, "ddd3a2"), (0.62, -0.12, "d8cc9a"), (0.54, -0.18, "d6ca99")]
HALF += [(0.42, -0.215, "dbd0a3"), (0.22, -0.235, "e0d6ac"), (0, -0.24, "e2d9b0")]


def papaya(model):
    skin = peel("green_papaya", 0.34, ("356f29", "6d9f3f", "c3d48a"), streaks=0.3, dots=0.4, bumps=0.1)

    def shape(p, u, v):
        # Five shallow ribs run from stem to tip, and the neck is narrower than the belly.
        ribs = 1 + 0.018 * np.cos(5 * u + 0.4) * np.sin(np.pi * v) ** 0.6
        belly = 0.93 - 0.17 * np.cos(np.pi * (1 - v)) * -1 * 0.55
        return vec(p[..., 0] * ribs * belly, p[..., 1], p[..., 2] * ribs * belly)

    whole = oval((0, 0, 0), (0.41, 0.82, 0.4), "ffffff", 50, 36, deform=shape)
    whole.transform((-0.16, 0, -0.43), (0.24, 0.025, 1.53)).ground()
    tip = whole.points[whole.uv[:, 1] == 1][0]
    stem = tube(
        [[-0.07, 0.01, 0.012, 0], [-0.062, 0.008, 0.012, 0.045], [0, 0, 0, 0.056], [0.03, 0.002, 0, 0]],
        "8a9a55",
        12,
        7,
    ).transform(tip)

    share = np.array([row[0] for row in HALF])
    lip = len(HALF) - 9

    def boat(p, u, v):
        # The hollow follows the five parts of the flower, so its lip is never a plain oval.
        inner = np.clip(np.rint(v * (len(HALF) - 1)) - lip + 2, 0, 1)
        lobes = 1 + inner * (0.05 * np.cos(5 * u + 0.6) + 0.03 * np.sin(3 * u)) + 0.014 * np.cos(5 * u + 0.4)
        x = p[..., 0] * lobes
        return vec(x * 0.79, p[..., 1], p[..., 2] * lobes * (0.39 + 0.05 * x))

    tones = np.array([rgb(row[2]) for row in HALF])[:, None]
    half = lathe([row[:2] for row in HALF], tones, 72, boat)
    rng, seeds = model.random, []
    walls, depth = share[lip:][::-1], np.array([row[1] for row in HALF])[lip:][::-1]
    while len(seeds) < 150:
        # Seeds hang from the walls in crowded rows and leave the middle nearly bare.
        a, r = rng.uniform(0, TAU), 0.655 * rng.uniform(0, 1) ** 0.42
        size = rng.uniform(0.024, 0.035)
        lobes = 1 + 0.05 * np.cos(5 * a + 0.6) + 0.03 * np.sin(3 * a)
        x = r * lobes * np.cos(a)
        at = np.array([x * 0.79, np.interp(r, walls, depth), -r * lobes * np.sin(a) * (0.39 + 0.05 * x)])
        slope = np.interp(r + 0.02, walls, depth) - np.interp(r - 0.02, walls, depth)
        out = unit(np.array([-np.cos(a) * slope * 10, 0.4, np.sin(a) * slope * 10]))
        at += out * size * 0.55
        if any(np.linalg.norm(at - other) < 1.45 * (size + s) for other, s, _ in seeds):
            size *= 0.8
            if any(np.linalg.norm(at - other) < 1.1 * (size + s) for other, s, _ in seeds):
                continue
        tone = mix("ece6c6", "fffdf2", rng.uniform(0, 1))
        turn = (rng.uniform(0, TAU), rng.normal(0, 0.4), rng.normal(0, 0.4))
        dims = np.array([1.16, 0.95, 0.95]) * size
        seeds.append((at, size, oval(at, dims, tone, 8, 6, turn, deform=plump)))
    cut = [half, *(seed for _, _, seed in seeds)]
    for part in cut:
        part.transform((0.12, 0.42, 0.42), (-0.2, 0.0, 0.0))
    settle([[whole, stem], cut])
    apart([[whole, stem], cut])
    model.add(skin, whole)
    model.add(Finish("papaya_stem", 0.6), stem)
    model.add(*carve(Finish("papaya_half", 0.3), [half], PAPAYA))
    model.add(Finish("unripe_seeds", 0.2), *cut[1:])
    return 248


def cabbage(model):
    leaves = leaf_material("cabbage")
    body = rind("heart", 0.452, 0.69)
    model.add(body, oval((0, 0.696, 0), (0.643, 0.568, 0.644), "c8d777", 26, 16))
    # Inner leaves enclose the heart. Each outer leaf opens away from it,
    # exposing a rippled margin over the previous layer.
    u, v = rings(22, 24)
    for i in range(9):
        theta = i * 2.399963
        span = np.sin(u)
        edge = span**6
        window = np.maximum(0, np.sin(np.pi * v)) ** 0.472
        waves = 0.058 * np.sin(12 * span + 17 * v + theta) + 0.047 * np.sin(16 * span - 24 * v)
        azimuth = span * window * (1.286 + 0.115 * np.sin(2 * theta))
        azimuth += window * (0.267 * np.sin(theta) * v + waves * edge)
        open_angle = 3.299 - 0.073 * i + 0.12 * np.cos(theta)
        phi = -1.455 + open_angle * v + 0.106 * span * window + 0.113 * edge * waves
        r = 0.643 + i * 0.013 + 0.0092 * np.cos(u)
        r += 0.017 * np.sin(8 * v + 3 * azimuth + theta) + 0.009 * np.sin(14 * span - 16 * v)
        r += window * edge * (0.027 + 0.016 * i * v + 0.213 * waves)
        r += window * edge * i * 0.019 * v**2
        x = r * np.cos(azimuth) * np.cos(phi)
        z = -r * np.sin(azimuth) * np.cos(phi)
        y = 0.917 * r * np.sin(phi)
        tip = np.clip((v - 0.726) * 3.8, 0, 1)
        tone = mix("f5f2ca", "73a53c", 0.169 + 0.397 * abs(span) + 0.048 * i - 0.297 * tip)
        tone = mix(tone, "fffbd6", 0.46 * np.exp(-((span / (0.081 + 0.27 * (1 - v) ** 2)) ** 2)))
        part = grid(vec(x, y, z), shade(tone, 1 + 0.338 * waves), (u / TAU, v))
        model.add(leaves, part.transform((0, 0.697, 0), (theta, 0.085 * np.sin(i), 0.061 * np.cos(i))))
    return 169


def blossom(model):
    skin = fibre("banana_bract", 0.322, 1.76)
    flowers = fibre("banana_floret", 0.471, 0.842)
    core = [
        [-0.78, 0.391, 0, 0],
        [-0.702, 0.404, 0, 0.24],
        [-0.573, 0.398, 0, 0.328],
        [-0.393, 0.387, 0, 0.376],
        [-0.14, 0.365, 0, 0.361],
        [0.138, 0.332, 0, 0.309],
        [0.42, 0.303, 0, 0.211],
        [0.696, 0.26, 0, 0.107],
        [0.837, 0.238, 0, 0.044],
        [0.917, 0.211, 0, 0],
    ]
    model.add(skin, tube(core, "711d34", 28, 26))
    for i in range(8):
        u, v = rings(17, 20)
        angle = np.pi * 2 * i / 8
        radius = 0.434 * np.sin(np.pi * v) ** 0.509 * (1.23 - 0.672 * v)
        span = 0.791 * np.sin(u)
        tip = 0.137 * np.sin(i * 1.73)
        x = -0.807 + v * (1.719 + tip) + 0.119 * np.sin(u) ** 2 * np.sin(np.pi * v)
        r = radius * (1.028 + 0.123 * np.sin(u)) + 0.009 * np.cos(u)
        y = r * np.cos(span) + 0.39 - 0.17 * v**2
        z = r * np.sin(span)
        # Roll each waxy bract around the common axis of the flower.
        axis = 0.39 - 0.17 * v**2
        p = vec(
            x,
            axis + (y - axis) * np.cos(angle) - z * np.sin(angle),
            z * np.cos(angle) + (y - axis) * np.sin(angle),
        )
        pigment = mix("651534", "c03d54", 0.41 + 0.23 * np.sin(u) + 0.17 * np.cos(i) - 0.16 * v)
        pigment = mix(pigment, "e4838c", 0.57 * np.sin(u) ** 12)
        model.add(skin, grid(p, pigment, (u / TAU, v)))
    stump = tube(
        [
            [-0.97, 0.41, 0, 0],
            [-0.959, 0.41, 0, 0.105],
            [-0.932, 0.404, 0, 0.149],
            [-0.795, 0.396, 0, 0.165],
            [-0.693, 0.393, 0, 0.224],
            [-0.611, 0.39, 0, 0],
        ],
        "b9a366",
        19,
        13,
    )
    model.add(flowers, stump)
    # Small pale florets emerging under the lower bract.
    for i in range(11):
        a = 0.868 + 0.091 * i
        offset = model.random.uniform(-0.075, 0.046)
        floret = tube(
            [
                [-0.81, 0.186, 0, 0],
                [-0.777, 0.224, 0, 0.026],
                [-0.673, 0.318, 0, 0.024],
                [-0.599 + offset, 0.356, 0.02, 0.014],
                [-0.512 + offset, 0.394, 0.024, 0],
            ],
            shade("e7c178", model.random.uniform(0.812, 1.07)),
            6,
            8,
        )
        model.add(flowers, floret.transform((0, 0.394, 0), (0, a, 0)))
    return 215


GREENS = dict(
    kangkong=leafy, chili_leaves=leafy, beans=beans, papaya=papaya, cabbage=cabbage, blossom=blossom
)
