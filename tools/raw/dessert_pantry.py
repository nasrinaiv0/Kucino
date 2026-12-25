"""Whole citrus and pears, fine crystals and milled sugar for two source desserts."""

import numpy as np
from kitchen import vessel
from layout import apart
from seasonings import mound
from studio import TAU, Finish, lathe, mix, oval, shade, spline, tube, vec
from texture import Field, fibre, maps


def lemon(model):
    # Citrus oil glands appear as small depressions, each with a raised lip.
    f = Field(576, 448, seed=42)
    cloud = f.fbm(5, 5, 0.691)
    surface = f.fbm(33, 3, 0.71)
    pits = f.pores(76, 52, 0.136, 0.298)
    halos = np.sqrt(pits) - pits
    grain = f.grit()
    poles = np.maximum(0, np.sin(np.pi * f.y)) ** 0.417
    color = mix("da8e0e", "ffe037", 0.717 + 0.088 * cloud + 0.063 * surface - 0.272 * pits)
    color = mix(color, "b9be29", np.clip((f.y - 0.747) * 2.95 + 0.049 * cloud, 0, 1))
    color = shade(color, 1 + poles * (0.028 * grain + 0.134 * halos))
    height = (0.48 * surface + 0.271 * cloud + 0.081 * grain - 0.826 * pits + 0.931 * halos) * poles
    skin = maps("lemon_zest", color, height, 0.369 + 0.024 * surface + 0.068 * pits)
    # Distinct blossom point and indented stem socket. The cheeks are uneven.
    sections = [
        (0, -0.799),
        (0.058, -0.789),
        (0.083, -0.747),
        (0.108, -0.693),
        (0.159, -0.642),
        (0.282, -0.581),
        (0.411, -0.456),
        (0.486, -0.284),
        (0.517, -0.093),
        (0.513, 0.128),
        (0.47, 0.327),
        (0.397, 0.486),
        (0.269, 0.603),
        (0.157, 0.651),
        (0.103, 0.654),
        (0.059, 0.632),
        (0, 0.61),
    ]

    def peel(p, u, v):
        swell = (
            1
            + 0.018 * np.sin(5 * u + 3 * v)
            + 0.011 * np.cos(9 * u + 9 * v)
            + 0.033 * np.sin(3 * u + v)
        )
        return vec(
            p[..., 0] * swell + 0.047 * np.sin(3 * v),
            p[..., 1] + 0.006 * np.sin(5 * u) * np.sin(np.pi * v),
            p[..., 2] * swell,
        )

    orientation = (-0.383, 0.089, 1.466)
    body = lathe(spline(sections, 51), "fffadd", 46, peel)
    model.add(skin, body.transform(angles=orientation))
    calyx = fibre("stem_button", 0.519, 1.68)
    for i in range(6):
        sepal = tube(
            [
                [0, 0.621, 0, 0],
                [0.044, 0.65, 0, 0.018],
                [0.088, 0.665, 0.002, 0.013],
                [0.142, 0.658, 0.013, 0],
            ],
            shade("799528", 0.889 + 0.094 * np.cos(i)),
            7,
            8,
            aspect=2.06,
        )
        model.add(calyx, sepal.transform(angles=(TAU * i / 6, 0, 0)).transform(angles=orientation))
    stalk = tube(
        [
            [0, 0.619, 0, 0],
            [0, 0.64, 0, 0.04],
            [0.005, 0.688, 0.008, 0.031],
            [0.014, 0.717, 0.016, 0.022],
            [0.013, 0.722, 0.014, 0],
        ],
        "8b7532",
        10,
        11,
        up=(1, 0, 0),
    )
    model.add(calyx, stalk.transform(angles=orientation))
    scar = oval((0.003, -0.792, 0), (0.028, 0.011, 0.03), "b18a2a", 10, 5)
    model.add(calyx, scar.transform(angles=orientation))
    return 91


def pear(model):
    f = Field(512, 512, seed=14)
    patch = f.fbm(5, 5)
    grain = f.grit()
    russet = np.clip(f.noise(31, 24) + 0.412 * patch - 1.33, 0, 1)
    flecks = f.pores(81, 67, 0.101, 0.36) * np.clip(1.24 + f.noise(53, 36) * 0.876, 0, 1.6)
    blush = np.exp(-((np.sin(np.pi * (f.x - 0.067)) / 0.53) ** 2 + ((f.y - 0.417) / 0.314) ** 2))
    golden = mix("8aa53a", "eac94a", 0.586 + 0.166 * patch + 0.023 * grain)
    color = mix(golden, "c95d23", blush * (0.764 + 0.083 * patch))
    color = mix(color, "694116", 0.591 * flecks + 0.327 * russet + 0.643 * f.y**11)
    peel = maps(
        "pear_skin",
        color,
        0.221 * patch + 0.083 * grain - 0.243 * flecks + 0.182 * russet,
        0.479 - 0.052 * patch + 0.041 * russet,
    )
    stalk = fibre("pear_stem", 0.647, 2.1)
    sections = [
        (0, -0.508),
        (0.095, -0.561),
        (0.196, -0.554),
        (0.303, -0.501),
        (0.401, -0.396),
        (0.436, -0.264),
        (0.423, -0.117),
        (0.373, 0.038),
        (0.292, 0.185),
        (0.229, 0.327),
        (0.202, 0.463),
        (0.162, 0.561),
        (0.096, 0.614),
        (0.036, 0.612),
        (0, 0.586),
    ]
    for i, (center, angles, size) in enumerate(
        [
            ((-0.336, 0, -0.119), (0.357, 0.14, 0.156), 1.022),
            ((0.342, 0, 0.179), (-0.509, 0.061, -1.196), 0.869),
        ]
    ):

        def deform(p, u, v):
            radius = 1 + 0.03 * np.cos(5 * u + 0.761 * i) + 0.011 * np.sin(9 * u + 4 * v)
            return vec(
                p[..., 0] * radius + 0.047 * np.sin(v * 6 + 0.456 * i),
                p[..., 1] + 0.016 * np.cos(5 * u) * np.sin(v * np.pi),
                p[..., 2] * radius + 0.017 * np.cos(v * 4),
            )

        fruit = lathe(spline(sections, 37), "fff6d3" if i else "fffaf1", 38, deform)
        fruit.uv[:, 0] += 0.281 * i
        fruit.transform(center, angles, size)
        ground = -fruit.points[:, 1].min()
        offset = np.asarray(center) + [0, ground, 0]
        model.add(peel, fruit.transform((0, ground, 0)))
        branch = tube(
            [
                [-0.011, 0.562, -0.013, 0],
                [-0.014, 0.608, -0.01, 0.035],
                [-0.034, 0.696, -0.018, 0.022],
                [-0.077, 0.811, -0.024, 0.017],
                [-0.105, 0.849, -0.031, 0.023],
                [-0.11, 0.856, -0.031, 0],
            ],
            "704523",
            11,
            15,
            up=(1, 0, 0),
        )
        model.add(stalk, branch.transform(offset, angles, size))
        for j in range(5):
            blossom = tube(
                [
                    [0, -0.492, 0, 0],
                    [0.017, -0.533, 0.012, 0.015],
                    [0.041, -0.551, 0, 0.014],
                    [0.069, -0.57, 0.007, 0],
                ],
                "65421f",
                6,
                6,
            )
            blossom.transform((0.034, -0.003, 0.012), (j * TAU / 5, 0, 0))
            model.add(stalk, blossom.transform(offset, angles, size))
        model.mark()
    apart(model.pieces)
    return 202


def sugar(model):
    # A low cone of sparkling sucrose. The facets are smaller than coarse salt.
    vessel(model, "718e8a")
    rng = model.random
    f = Field(512, 320, seed=64)
    grit = f.grit()
    flecks = f.noise(229, 151)
    frost = mix("afa999", "fffdfa", 0.873 + 0.175 * grit + 0.214 * flecks)
    crust = maps("fine_sugar", frost, 0.429 * grit + 0.726 * flecks, 0.311 + 0.093 * flecks)
    surface = mound(model, crust, 0.809, "fffdf7", 0.013, 51)
    crystal = Finish("sugar_crystals", 0.166)
    for i in range(371):
        a = i * 2.39996323 + rng.uniform(-0.036, 0.036)
        radius = np.sqrt((i + 0.5) / 371) * 0.877
        x, z = radius * np.cos(a), radius * np.sin(a)
        width = rng.uniform(0.0077, 0.0184)
        tone = mix("dad5c8", "fffefc", rng.uniform(0.29, 1))
        piece = lathe([(0, -0.89), (1, -0.678), (0.915, 0.697), (0, 0.86)], tone, 4)
        piece.transform((x, surface(x, z) + 0.168 * width, z), (a, rng.uniform(0, TAU), 0.278), width)
        model.add(crystal, piece)
    return 135


def powdered_sugar(model):
    vessel(model, "b7815f")
    f = Field(384, 256, seed=55)
    dust = f.grit()
    soft = f.fbm(9, 5)
    color = mix("d1c9bd", "fffdf8", 0.937 + 0.071 * soft + 0.043 * dust)
    finish = maps("sifted_sugar", color, 0.216 * soft + 0.073 * dust, 0.88)
    # A sifted heap holds a spoon impression and loose, rounded clumps.
    profile = [(0, 0.135), (0.554, 0.178), (0.814, 0.346), (0.892, 0.417)]
    for r in np.linspace(0.912, 0, 33):
        profile.append((r, 0.953 - 0.498 * (r / 0.912) ** 1.247))

    def sift(p, u, v):
        x, y, z = np.moveaxis(p, -1, 0)
        track = ((x - 0.073) / 0.473) ** 2 + ((z - 0.246) / 0.252) ** 2
        lip = np.exp(-(((track - 1.122) / 0.302) ** 2))
        soft = 0.079 * np.cos(3 * u + v * 4) + 0.018 * np.sin(7 * u + v * 3)
        amp = np.clip(4 * (v - 0.139), 0, 1) * np.sin(np.pi * v)
        y = y + soft * amp - 0.167 * np.exp(-track) + 0.051 * lip
        y += amp * model.random.uniform(-0.018, 0.017, u.shape)
        return vec(x, y, z)

    pile = lathe(profile, "fffefa", 58, sift)
    model.add(finish, pile)
    clump = Finish("sugar_clumps", 0.839)
    candidates = pile.points[(pile.uv[:, 1] > 0.193) & (pile.uv[:, 1] < 0.967)]
    for idx in model.random.choice(len(candidates), 74, replace=False):
        width = model.random.uniform(0.008, 0.033)
        part = oval(
            candidates[idx],
            np.array([1.21, 0.554, 0.867]) * width,
            "fffcf4",
            7,
            4,
            deform=lambda p, u, v: p * (1 + 0.19 * np.cos(3 * u + 5 * v))[..., None],
        )
        model.add(clump, part)
    return 112


DESSERT_PANTRY = dict(lemon=lemon, pear=pear, sugar=sugar, powdered_sugar=powdered_sugar)
