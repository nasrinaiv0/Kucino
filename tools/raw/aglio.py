"""Durum-wheat spaghetti and a fresh red Italian hot pepper."""

import numpy as np
from studio import TAU, lathe, mix, rings, shade, tube
from texture import Field, fibre, maps


def spaghetti(model):
    rng = model.random
    f = Field(64, 512, seed=154)
    flour, fiber = f.grit(), f.noise(28, 11)
    tint = mix("dbb27a", "fffbdf", 0.819 + 0.134 * flour + 0.086 * fiber)
    semolina = maps("durum_wheat", tint, 0.037 * flour + 0.031 * fiber, 0.492)
    # The lower layers spread slightly wider than the top of the bundle.
    # Every strand ends in two flat saw cuts with a tiny rolled edge.
    profile = [(0, -1), (0.91, -1), (1, -0.998), (1, 0.998), (0.96, 1), (0, 1)]
    for row, count in enumerate((25, 22, 20, 17, 15, 11, 5)):
        for j in range(count):
            r = rng.uniform(0.0081, 0.0096)
            x = rng.uniform(-0.129, 0.115)
            y = r + row * 0.0153 + rng.uniform(-0.001, 0.001)
            z = (j - (count - 1) / 2) * 0.0181
            a = 0.512 + 0.091 * z + rng.uniform(-0.002, 0.002)
            if row == 0 and j < 3:
                z -= 0.18 - 0.054 * j
                a -= 0.089 - 0.023 * j
            if row == 0 and j >= count - 3:
                z += 0.018 * (j - count + 4)
                a += 0.016 * (j - count + 4)
            pigment = mix("c79239", "ffdf85", rng.uniform(0.32, 0.93))
            part = lathe(profile, pigment, 7).transform((0, y, z), (a, 0, -np.pi / 2), (r, 1, r))
            part.transform((x * np.cos(a), 0, -x * np.sin(a)))
            model.add(semolina, part)
    return 275


def peperoncino(model):
    f = Field(320, 448, seed=118)
    cloud = f.fbm(7, 4)
    folds = f.noise(22, 4)
    pits = np.clip(f.noise(144, 196) - 2, 0, 1)
    tint = mix("a20e09", "ff4915", 0.526 + 0.116 * cloud + 0.061 * folds - 0.167 * pits)
    red = maps(
        "chile_skin",
        tint,
        0.271 * cloud + 0.139 * folds - 0.231 * pits + 0.034 * f.grit(),
        0.298 + 0.041 * cloud,
    )
    green = fibre("calyx", 0.421, 1.34)
    controls = [
        [-0.637, 0.176, -0.091, 0],
        [-0.582, 0.196, -0.065, 0.119],
        [-0.498, 0.205, -0.044, 0.182],
        [-0.361, 0.198, -0.038, 0.197],
        [-0.194, 0.176, 0.013, 0.172],
        [-0.036, 0.149, 0.061, 0.154],
        [0.137, 0.129, 0.112, 0.121],
        [0.316, 0.093, 0.155, 0.093],
        [0.501, 0.078, 0.153, 0.075],
        [0.658, 0.077, 0.094, 0.051],
        [0.776, 0.089, -0.009, 0.034],
        [0.819, 0.107, -0.107, 0.018],
        [0.842, 0.139, -0.159, 0],
    ]
    u, v = rings(51, 32)
    tone = shade("fff6eb", 0.957 + 0.058 * np.cos(4 * u + 3 * v) + 0.052 * np.cos(11 * v))

    def shape(p, u, v):
        ridge = 0.085 * np.cos(4 * u + 3 * v) + 0.034 * np.sin(9 * u + v * 2)
        return p * (1 + ridge * (1 - v) + 0.018 * np.sin(34 * v + 2 * u))[..., None]

    pod = tube(controls, tone, 32, 50, aspect=1.083, deform=shape)
    green_stem = tube(
        [
            [-1.02, 0.139, -0.195, 0],
            [-1.016, 0.139, -0.19, 0.026],
            [-0.927, 0.183, -0.163, 0.033],
            [-0.842, 0.245, -0.163, 0.036],
            [-0.774, 0.248, -0.14, 0.038],
            [-0.697, 0.211, -0.105, 0.052],
            [-0.643, 0.193, -0.093, 0.089],
            [-0.589, 0.196, -0.071, 0.136],
            [-0.563, 0.195, -0.056, 0.161],
            [-0.517, 0.203, -0.051, 0.129],
            [-0.486, 0.213, -0.04, 0],
        ],
        "4f731a",
        19,
        26,
        deform=lambda p, u, v: p * (1 + 0.091 * np.sin(6 * u + v))[..., None],
    )
    model.add(green, green_stem)
    for i in range(6):
        leaf = tube(
            [
                [-0.67, 0.064, 0, 0],
                [-0.606, 0.128, 0.016, 0.021],
                [-0.539, 0.168, 0.031, 0.016],
                [-0.453, 0.202, 0.049, 0],
            ],
            "56771d",
            8,
            11,
            aspect=2.84,
        )
        model.add(green, leaf.transform((0, 0.201, -0.067), (0, TAU * i / 6, 0)))
    model.add(red, pod)
    return 76
