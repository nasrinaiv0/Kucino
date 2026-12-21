"""Irregular cuts, natural fat and connective tissue, seafood and fine noodles."""

import numpy as np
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
from texture import Field, maps, rind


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
        model.add(belly, part.transform((x, 0, z), angles).ground(h))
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


def oxtail(model):
    flesh = beef()
    bone = rind("vertebra", 0.501, 1.68)
    marrow = rind("marrow", 0.432, 1.375)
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
        model.add(flesh, section.transform((0, y, 0)))
        model.add(bone, vertebra.transform((x, y, z), angles, size))
        model.add(marrow, core.transform((x, y, z), angles, size))
    return 174


def shrimp(model):
    f = Field(320, 384, seed=55)
    cloud = f.fbm(7)
    u, v = TAU * f.x, f.y
    segment = 6.31 * v**1.07 + 0.117 * np.cos(u) + 0.027 * cloud
    bands = np.exp(-((np.sin(np.pi * segment) / 0.364) ** 2))
    vein = np.exp(-(((np.cos(u) - 1) / 0.057) ** 2)) * np.exp(-(((v - 0.51) / 0.362) ** 4))
    pigment = mix("817f7a", "f9e8d5", 0.539 + 0.178 * cloud + 0.09 * np.sin(3 * u + v))
    pigment = mix(pigment, "b47b60", 0.589 * bands + 0.213 * v**3)
    pigment = mix(pigment, "5c534f", 0.74 * vein)
    fine = f.noise(119, 17, x=f.x + 0.006 * cloud)
    pigment = shade(pigment, 1 + 0.035 * fine)
    flesh = maps(
        "peeled_prawn",
        pigment,
        0.26 * cloud + 0.078 * fine + 0.05 * f.grit() - 0.92 * bands,
        0.251 + 0.061 * cloud,
    )
    for i, (x, z, r, yaw, roll) in enumerate(
        [
            (-0.53, 0.145, 0.31, -1.616, 0.23),
            (0.273, 0.308, 0.326, 0.578, -0.123),
            (-0.058, -0.435, 0.33, 1.81, 0.19),
            (0.661, -0.287, 0.258, -0.729, 0.12),
        ]
    ):
        u, v = rings(42, 22)
        angle = (v - 0.5) * (4.676 + 0.257 * i)
        ring = r * (1 + 0.094 * np.sin(v * 7 + 1.1 * i) - 0.188 * v**4)
        section = (0.164 - 0.093 * v - 0.021 * v * v) * np.maximum(0, np.sin(np.pi * v)) ** 0.18
        segment = 6.31 * v**1.07 + 0.117 * np.cos(u)
        crease = np.exp(-((np.sin(np.pi * segment) / 0.438) ** 2))
        section *= 1 - 0.176 * crease + 0.056 * np.cos(u * 3)
        radius = ring + section * np.cos(u)
        p = vec(
            radius * np.cos(angle),
            section * np.sin(u) + 0.038 * np.cos(angle * 2) + 0.013 * np.sin(v * 21),
            radius * np.sin(angle),
        )
        tone = mix("fff7f2", "e6cfb6", 0.22 + 0.14 * np.sin(u * 5 + v * 3))
        piece = grid(p, tone, (u / TAU, v))
        model.add(flesh, piece.transform((x, 0, z), (yaw, 0.111 * i, roll)).ground(0.037 * (i % 2)))
    return 114


def poached_chicken(model):
    rng = model.random
    f = Field(192, 256, seed=83)
    cloud = f.fbm(5, 4, 0.54)
    fiber = f.noise(64, 6, x=f.x + 0.009 * cloud)
    fray = np.abs(f.noise(39, 4, x=f.x + 0.016 * cloud))
    pigment = mix("b78458", "fff9ed", 0.867 + 0.149 * fiber - 0.046 * cloud - 0.084 * fray)
    finish = maps("poached_fibre", pigment, 0.172 * cloud + 0.218 * fiber + 0.131 * fray, 0.481)
    # Fibres separate along the grain. Attach narrow ribbons to alternating
    # sides of each larger strip and curl their ends away from the torn face.
    for i in range(43):
        a = i * 2.3999632
        r = 0.664 * np.sqrt((i + 0.5) / 43)
        x, z = r * np.cos(a), r * np.sin(a) * 0.781
        height = 0.045 + 0.32 * (1 - r / 0.664) ** 0.67
        length = rng.uniform(0.121, 0.385)
        width = rng.uniform(0.025, 0.059)
        amount = rng.uniform(-0.114, 0.123)
        hue = mix("d6a784", "fff3d4", rng.uniform(0.583, 0.966))
        path = [
            [-length, 0, 0, 0],
            [-length * 0.897, 0.021, amount * 0.24, width * 0.75],
            [-length * 0.247, 0.035, amount * 0.46, width * 0.86],
            [0.252 * length, 0.029, amount * 0.271, width],
            [0.849 * length, 0.009, -amount * 0.21, width * 0.72],
            [length, 0.014, -amount * 0.51, 0],
        ]
        yaw = rng.uniform(-1.116, 1.136)
        angle = (yaw, rng.uniform(-0.673, 0.672), rng.uniform(-0.197, 0.197))
        piece = tube(
            path,
            hue,
            10,
            10,
            aspect=rng.uniform(1.22, 1.819),
            deform=lambda p, u, v: (
                p * (1 + 0.273 * np.cos(u * 4 + v) + 0.162 * np.sin(u * 7 + v * 3))[..., None]
            ),
        )
        model.add(finish, piece.transform((x, height, z), angle))
        for j in range(2):
            start = rng.uniform(0.98, 1.215)
            offset = (0.91 - 1.8 * j) * width
            shreds = [
                [-length * start, 0.044, offset * 1.48, 0],
                [-length * 0.78, width * 0.79, offset + 0.24 * amount, 0.012],
                [0, width * 0.84 + 0.017, offset + 0.355 * amount, 0.015],
                [length * 0.776, 0.023, offset - 0.18 * amount, 0.009],
                [length * 1.075, 0.014, offset * 0.385 - amount * 0.56, 0],
            ]
            thread = tube(shreds, "f7e2c7", 5, 6, aspect=1.21)
            model.add(finish, thread.transform((x, height, z), angle))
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


PROTEINS = dict(pork=pork, oxtail=oxtail, shrimp=shrimp, poached_chicken=poached_chicken, bihon=bihon)
