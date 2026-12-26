"""Irregular cuts, natural fat and connective tissue, seafood and fine noodles."""

import numpy as np
from carve import carve
from layout import apart
from physics import lay
from sculpts import BEEF, BELLY, CHUNKS, POACHED
from studio import (
    TAU,
    grid,
    lathe,
    mix,
    oval,
    rings,
    shade,
    sweep,
    tube,
    vec,
)
from texture import Field, fibre, maps, rind


def block(radii, color, phase, power=8, warp=0.028, sides=24):
    """Soft, hand-cut edges on a solid cut of food. V runs from base to top."""
    profile = [
        (0, -1),
        (0.76, -1),
        (0.934, -0.993),
        (0.98, -0.979),
        (1, -0.94),
        (1, -0.83),
        (1, -0.62),
        (1, -0.37),
        (1, -0.1),
        (1, 0.19),
        (1, 0.39),
        (1, 0.63),
        (1, 0.824),
        (1, 0.953),
        (0.98, 0.983),
        (0.928, 0.997),
        (0.71, 1),
        (0, 1),
    ]

    def shape(p, u, v):
        scale = (np.abs(np.cos(u)) ** power + np.abs(np.sin(u)) ** power) ** (-1 / power)
        x = p[..., 0] * scale
        y = p[..., 1]
        z = p[..., 2] * scale
        x += warp * (np.cos(y * 3 + phase) + 0.41 * np.sin(z * 5 + y * 2))
        z += warp * (np.sin(y * 4 - 2 * phase) + 0.7 * np.cos(x * 6 + phase))
        y += warp * (0.57 * np.cos(x * 4 + z * 2) + 0.68 * np.sin(z * 3 + x * 2 + phase))
        return vec(x, y, z) * radii

    return lathe(profile, color, sides, shape)


def pork(model):
    f = Field(512, 256, seed=84)
    cloud = f.fbm(5)
    grit = f.grit()
    t = f.y + 0.021 * cloud + 0.027 * np.sin(TAU * f.x * 3 + 0.23)
    fibre_ = f.noise(23, 154, y=t)
    fat = np.clip(
        np.maximum.reduce(
            [
                (t - 0.622) * 32,
                (0.037 - np.abs(t - 0.451)) * 67,
                (0.019 - np.abs(t - 0.256)) * 72,
                0.52 * (f.noise(34, 15) - 1.31),
            ]
        ),
        0,
        1,
    )
    marbling = np.clip(0.18 * f.noise(13, 36, y=t) + 0.11 * fibre_ + 0.08 * cloud, 0, 1)
    meat = mix("ac4743", "e7887f", 0.57 + 0.21 * cloud + 0.044 * fibre_ + 0.042 * grit)
    meat = mix(meat, "fcd4c9", marbling)
    ivory = mix("f2c5ad", "ffecda", 0.48 + 0.23 * cloud)
    skin = np.clip((f.y - 0.705) * 48, 0, 1)
    tint = mix(mix(meat, ivory, fat), "de9a76", skin * 0.86)
    pits = f.pores(72, 32, 0.134)
    cap = np.clip(np.minimum(1 - f.y, f.y) * 5.65, 0, 1)
    tint = shade(tint, 1 + (0.028 * grit + 0.023 * cloud - 0.077 * skin * pits) * cap)
    tint = mix(mix("b5564f", "e9a782", skin), tint, cap)
    height = (
        0.31 * cloud + 0.34 * fat + 0.06 * grit + 0.109 * fibre_ * (1 - fat) - 0.482 * skin * pits
    ) * cap
    belly = maps("belly", tint, height, 0.357 + 0.053 * cloud * cap - 0.073 * fat)
    bodies = []
    for i, (x, z, yaw, roll, h) in enumerate(
        [
            (-0.562, 0.152, 0.421, 0.055, 0),
            (0.038, 0.266, -0.072, -0.016, 0),
            (0.616, 0.054, -0.366, 0.077, 0),
            (-0.276, -0.41, -0.138, 0.021, 0),
            (0.322, -0.41, 0.426, 0.088, 0),
            (0.017, -0.087, 0.76, -0.189, 0.397),
        ]
    ):
        dims = model.random.uniform([0.224, 0.181, 0.192], [0.302, 0.246, 0.278])
        part = block(dims, shade("fff5ee", 0.93 + 0.072 * np.cos(i)), i * 1.984, warp=0.053)
        part.uv[:, 0] += 0.17 * i
        # A few cuts rest rind-down or on their sides.
        angles = (yaw, (0, 0.145, -1.52, 0.18, 1.579, 0.09)[i], roll)
        bodies.append([part.transform((x, 0, z), angles).ground(h)])
    lay(bodies)
    model.add(*carve(belly, [part for (part,) in bodies], BELLY))
    return 113


def beef():
    f = Field(512, 320, seed=3)
    a, r = TAU * f.x, np.clip((1 - f.y) * 2, 0, 1)
    cloud = f.fbm(7)
    fine = f.noise(64, 17)
    grain = f.grit()
    sinew = np.clip((np.abs(f.noise(13, 21)) - 1.36) * 0.63, 0, 1)
    cut = np.clip((f.y - 0.451) * 18, 0, 1)
    septa = np.exp(-((np.sin(2 * a + 0.182 * cloud + 0.32 * r) / 0.128) ** 2))
    muscle = mix("7c2726", "cf5446", 0.43 + 0.143 * cloud + 0.071 * fine + 0.083 * grain)
    tallow = mix("f2b49e", "f8dec2", 0.57 + 0.168 * cloud)
    rind_ = np.clip((r - 0.81 + 0.041 * cloud) * 17, 0, 1)
    fat = np.maximum(sinew * 0.72, cut * (0.91 * septa + 0.91 * rind_))
    fat = np.maximum(fat, np.clip(0.45 * f.noise(8, 11) + 0.031 * grain - 0.126, 0, 1) * (1 - cut))
    color = mix(muscle, tallow, fat)
    return maps(
        "beef",
        color,
        0.64 * cloud + 0.062 * grain + 0.14 * fine + 0.376 * fat - 0.48 * septa * cut,
        0.383 + 0.041 * cloud,
    )


def stew_cut(kind):
    """Lean and fat as they run through a shoulder: seams between muscles, and a cap."""
    lamb = kind == "lamb"
    f = Field(512, 256, seed=61 if lamb else 47)
    cloud, fine, grit = f.fbm(5), f.noise(70, 22), f.grit()
    seam = np.exp(-(((f.noise(5, 4) + 0.35 * cloud) / 0.13) ** 2)) * np.clip(0.5 + 0.8 * f.noise(6, 5), 0, 1)
    vein = np.clip((np.abs(f.noise(15, 13, y=f.y + 0.02 * cloud)) - 1.45) * 1.5, 0, 1)
    cap = np.clip((f.y - (0.72 if lamb else 0.86) + 0.035 * cloud) * 26, 0, 1)
    fat = np.maximum.reduce([0.9 * seam, 0.55 * vein, cap])
    lean = mix(*(("8f2f33", "d3696a") if lamb else ("6d1a1d", "b93b37")), 0.5 + 0.17 * cloud + 0.07 * fine)
    tallow = mix("ecd2c0", "fff4e8", 0.55 + 0.2 * cloud) if lamb else mix("e6c3a0", "fbe8cc", 0.5 + 0.2 * cloud)
    ease = np.clip(np.minimum(1 - f.y, f.y) * 6, 0, 1)
    color = mix(mix("a8474a" if lamb else "8a2726", mix(lean, tallow, fat), ease), "ffffff", 0.02)
    height = (0.4 * cloud + 0.35 * fat + 0.12 * fine * (1 - fat) + 0.05 * grit) * ease
    return maps(f"{kind}_cut", color, height, 0.33 + 0.04 * cloud * ease)


def chunks(model):
    """Boneless shoulder, cut by hand into large uneven cubes for a long simmer."""
    finish, rng, bodies = stew_cut(model.name), model.random, []
    for i in range(7):
        a, r = i * 2.399963, 0.5 * np.sqrt((i + 0.3) / 7)
        dims = rng.uniform([0.2, 0.16, 0.18], [0.3, 0.235, 0.27])
        part = block(dims, shade("ffffff", rng.uniform(0.9, 1.0)), i * 1.31 + 0.4, power=5.5, warp=0.075)
        part.uv[:, 0] += 0.23 * i
        turn = (rng.uniform(0, TAU), rng.uniform(-0.35, 0.35), rng.choice([0, 0, 1.45, -1.5]))
        bodies.append([part.transform((r * np.cos(a), 0, r * np.sin(a)), turn).ground()])
    lay(bodies)
    model.add(*carve(finish, [part for (part,) in bodies], CHUNKS))
    return 118


def oxtail(model):
    flesh = beef()
    bone = rind("vertebra", 0.501, 1.68)
    marrow = rind("marrow", 0.432, 1.375)
    pieces = []
    for i, (x, z, size, yaw, pitch) in enumerate(
        [
            (-0.408, 0.119, 0.457, 0.28, 0.276),
            (0.442, 0.197, 0.412, -0.296, 0.343),
            (0.062, -0.426, 0.349, 1.33, 0.023),
        ]
    ):
        u, v = rings(23, 40)
        rows = [
            (0, -0.7),
            (0.56, -0.7),
            (0.763, -0.673),
            (0.808, -0.624),
            (0.841, -0.589),
            (0.893, -0.428),
            (0.92, -0.245),
            (0.933, 0.008),
            (0.962, 0.226),
            (0.982, 0.489),
            (0.973, 0.591),
            (0.949, 0.638),
            (0.908, 0.656),
            (0.84, 0.651),
            (0.716, 0.645),
            (0.65, 0.661),
            (0.56, 0.667),
            (0.488, 0.664),
            (0.393, 0.647),
            (0.307, 0.65),
            (0.209, 0.647),
            (0.09, 0.63),
            (0, 0.619),
        ]

        def shape(p, u, v):
            phase = 0.438 * i
            lobe = (
                1
                + 0.097 * np.cos(4 * u + phase)
                + 0.059 * np.cos(3 * u + 0.7 + i)
                + 0.035 * np.sin(u * 13 + 9 * v + i)
            )
            return vec(p[..., 0] * lobe, p[..., 1] + 0.023 * np.sin(7 * u + 6 * v), p[..., 2] * lobe)

        section = lathe(rows, "fffaf5", 40, shape)
        section.uv[:, 0] += 0.003 * i

        def joint(p, u, v):
            radius = (
                1
                + 0.178 * np.cos(4 * u + 0.53 * i)
                + 0.151 * np.cos(3 * u + 1.43 + i)
                + 0.058 * np.sin(u * 12 + 0.7 * i)
            )
            return vec(p[..., 0] * radius, p[..., 1], p[..., 2] * radius)

        vertebra = lathe(
            [
                (0, -0.71),
                (0.234, -0.715),
                (0.323, -0.682),
                (0.325, 0.633),
                (0.331, 0.669),
                (0.309, 0.689),
                (0.218, 0.692),
                (0.198, 0.669),
                (0, 0.665),
            ],
            "f6dfbf",
            36,
            joint,
        )
        core = oval((0, 0.668, 0), (0.192, 0.031, 0.205), "b9826c", 20, 7, deform=joint)
        angles = (yaw, pitch, 0.107 * i)
        section.transform((x, 0, z), angles, size)
        y = -section.points[:, 1].min()
        vertebra.transform((x, y, z), angles, size)
        pieces.append([section.transform((0, y, 0)), vertebra, core.transform((x, y, z), angles, size)])
    apart(pieces)
    model.add(*carve(flesh, [cut for cut, _, _ in pieces], BEEF))
    model.add(bone, *(vertebra for _, vertebra, _ in pieces))
    model.add(marrow, *(core for _, _, core in pieces))
    return 174


def shrimp(model):
    f = Field(320, 384, seed=55)
    cloud, fine = f.fbm(7), f.noise(119, 17)
    u, v = TAU * f.x, f.y
    # Six segments, each tucked under the one before, so every step has a crisp back edge.
    segment = 6.4 * v**1.04 + 0.1 * np.cos(u)
    step = segment % 1
    band = np.exp(-(((step - 0.9) / 0.12) ** 2)) + 0.5 * np.exp(-((step / 0.1) ** 2))
    outer = 0.5 + 0.5 * np.cos(u)
    vein = np.exp(-(((np.cos(u) - 1) / 0.02) ** 2)) * np.exp(-(((v - 0.42) / 0.36) ** 4))
    pigment = mix("b9b3a8", "efe4d6", 0.55 + 0.17 * cloud + 0.05 * fine)
    pigment = mix(pigment, "c98d74", 0.62 * band * (0.35 + 0.65 * outer))
    pigment = mix(pigment, "f3d9cb", 0.45 * (1 - outer))
    pigment = mix(pigment, "4f463f", 0.55 * vein)
    flesh = maps("peeled_prawn", pigment, 0.3 * cloud + 0.1 * fine + 0.05 * f.grit() - 0.7 * band, 0.2)
    shell = fibre("tail_fan", 0.24, 1.2)
    for i, (x, z, r, yaw, roll) in enumerate(
        [
            (-0.5, 0.1, 0.33, -1.5, 0.1),
            (0.3, 0.33, 0.34, 0.5, -0.08),
            (-0.02, -0.42, 0.33, 1.9, 0.12),
            (0.7, -0.26, 0.3, -0.7, 0.06),
        ]
    ):
        u, v = rings(44, 24)
        angle = (v - 0.5) * (4.1 + 0.2 * i)
        ring = r * (1 + 0.05 * np.sin(v * 5 + i) - 0.1 * v**3)
        ends = np.maximum(0, np.sin(np.pi * np.clip(v * 0.985 + 0.012, 0, 1))) ** 0.24
        thick = (0.192 - 0.04 * v - 0.085 * v**2.2) * ends
        step = (6.4 * v**1.04 + 0.1 * np.cos(u)) % 1
        thick *= 0.955 + 0.07 * step**1.6
        # The belly is flatter than the back.
        side = np.where(np.cos(u) < 0, 0.84, 1.0)
        radius = ring + thick * side * np.cos(u)
        points = vec(
            radius * np.cos(angle),
            thick * 1.04 * np.sin(u) + 0.02 * np.cos(angle * 2),
            radius * np.sin(angle),
        )
        parts = [grid(points, mix("fffaf6", "f3e2d3", 0.3 + 0.2 * np.sin(u * 3 + v * 4)), (u / TAU, v))]
        # Five shell blades fan out from the last segment.
        end = 0.5 * (4.1 + 0.2 * i)
        base = np.array([ring[-1, 0] * np.cos(end), 0.0, ring[-1, 0] * np.sin(end)])
        heading = np.arctan2(-np.cos(end), -np.sin(end))
        fan = []
        for j in range(5):
            spread = (j - 2) * 0.3
            fan.append(
                oval(
                    (0.105, 0.012 * abs(j - 2), 0),
                    (0.135 - 0.012 * abs(j - 2), 0.011, 0.043),
                    mix("d98a63", "8d8f8b", np.linspace(0, 1, 7)[:, None] * 0.8),
                    12,
                    6,
                    deform=lambda p, u, v: vec(
                        p[..., 0], p[..., 1] - 0.9 * p[..., 0] ** 2, p[..., 2] * (1 + 0.3 * p[..., 0])
                    ),
                ).transform((0, 0, 0), (spread, 0, 0))
            )
        for blade_ in fan:
            blade_.transform(base * 0.985, (heading, 0, 0.1))
        turned = [part.transform((x, 0, z), (yaw, 0.0, roll)) for part in (*parts, *fan)]
        low = min(part.points[:, 1].min() for part in turned)
        for part in turned:
            part.points[:, 1] -= low
        model.add(flesh, turned[0])
        model.add(shell, *turned[1:])
        model.mark()
    apart(model.pieces)
    return 114


def poached_chicken(model):
    rng = model.random
    f = Field(384, 256, seed=83)
    cloud = f.fbm(5, 4, 0.54)
    # Muscle comes apart in bundles, and each bundle is made of finer threads.
    bundle = f.noise(22, 2, x=f.x + 0.012 * cloud)
    thread = f.noise(86, 4, x=f.x + 0.008 * cloud)
    gap = np.clip(-bundle - 0.5, 0, 1)
    pigment = mix("efe2d2", "fffdf8", 0.6 + 0.12 * cloud + 0.14 * thread)
    pigment = mix(pigment, "dcc0a6", 0.5 * gap)
    finish = maps("poached_fibre", pigment, 0.3 * cloud + 0.5 * bundle + 0.3 * thread - 0.6 * gap, 0.38)
    count = 25
    torn_parts = []
    for i in range(count):
        # Torn pieces lie flat and droop over the heap, so they follow its slope.
        a, r = i * 2.3999632, 0.6 * np.sqrt((i + 0.4) / count)
        x, z = r * np.cos(a), r * np.sin(a) * 0.82
        length, width = rng.uniform(0.2, 0.42), rng.uniform(0.062, 0.1)
        bend, sag = rng.uniform(-0.16, 0.16), rng.uniform(0.02, 0.09)
        yaw = a + np.pi / 2 + rng.normal(0, 0.75)
        height = 0.07 + 0.3 * (1 - (r / 0.62) ** 2)
        t = np.linspace(-1, 1, 15)
        path = vec(length * t, -sag * t**2 * (0.5 + r), bend * (t**2 - 0.4) + 0.02 * np.sin(t * 4 + i))
        # One end is blunt where it was cut, the other pulls out thin.
        shape = np.clip(1.06 - np.abs(t) ** 5, 0, 1) * (0.86 - 0.14 * t + 0.1 * np.sin(t * 5 + i))
        shape[[0, -1]] = 0
        ridge = rng.uniform(0, TAU)

        def torn(p, u, v, ridge=ridge):
            grain = 1 + 0.16 * np.cos(5 * u + ridge + v) + 0.1 * np.cos(9 * u - v * 2) + 0.05 * np.cos(14 * u)
            return p * grain[..., None]

        tone = mix("f0e4d6", "ffffff", rng.uniform(0.3, 1.0))
        piece = sweep(path, width * shape * 0.62, tone, 20, deform=torn, aspect=1.75)
        angles = (yaw, rng.normal(0, 0.12), rng.normal(0, 0.1))
        parts = [piece]
        for j in range(2):
            # Loose threads stay on the piece and only lift at its thin end.
            side = (2 * j - 1) * width * 0.82
            controls = [
                [-length * 0.5, 0.02, side * 0.9 + bend * -0.2, 0],
                [0.1 * length, 0.02, side - bend * 0.35, 0.017],
                [length * 0.7, -sag * 0.36, side * 1.1 + bend * 0.12, 0.014],
                [length * rng.uniform(0.92, 1.06), -sag * 0.75, side * 1.35 + bend * 0.5, 0],
            ]
            parts.append(tube(controls, "fdf6ec", 5, 7))
        torn_parts += [part.transform((x, height, z), angles) for part in parts]
    model.add(*carve(finish, torn_parts, POACHED))
    return 139


def bihon(model):
    finish = rind("soaked_noodle", 0.336, 0.32)
    rng = model.random
    for i in range(58):
        s = np.linspace(0, 1, 34)
        t = s * TAU + rng.uniform(0, TAU)
        z = rng.uniform(-0.238, 0.238)
        y = 0.255 * np.sqrt(np.clip(1 - (z / 0.244) ** 2, 0, 1))
        radius = rng.uniform(0.62, 0.867)
        bend = rng.uniform(0.016, 0.051)
        phase = rng.uniform(0, TAU)
        p = vec(
            radius * np.cos(t) + bend * np.sin(t * 3 + phase),
            y + 0.071 * np.sin(2 * t + phase) + 0.031 * np.sin(t * 5 + phase) - 0.092 * s,
            z + 0.219 * np.sin(t) + 0.062 * np.cos(t * 2 + phase),
        )
        p[:, 0] += rng.uniform(-0.116, 0.116)
        p[:, 1] += 0.055 * np.cos(phase)
        tone = mix("d1b87f", "fffce3", rng.uniform(0.623, 1.04))
        noodle = sweep(p, rng.uniform(0.0111, 0.0147), tone, 5, up=(0, 1, 0), aspect=0.882)
        model.add(finish, noodle.transform(angles=(0.286, 0.12 * np.sin(i), 0)))
    return 178


PROTEINS = dict(
    pork=pork,
    beef=chunks,
    lamb=chunks,
    oxtail=oxtail,
    shrimp=shrimp,
    poached_chicken=poached_chicken,
    bihon=bihon,
)
