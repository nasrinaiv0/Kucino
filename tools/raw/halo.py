"""Syrup, sweet beans and the two toppings in the halo-halo source."""

import numpy as np
from kitchen import liquid, vessel
from proteins import block
from studio import TAU, Finish, grid, mix, oval, rings, vec
from texture import Field, maps, rind


def sweet_beans(model):
    red = model.name == "mung"
    vessel(model, "eee1c6" if red else "819e93")
    liquid(model, "78272a" if red else "c5853f", "bb5a39" if red else "ebc683", level=0.407)
    rng = model.random
    skin = rind("bean", 0.214, 0.907)
    hilum = Finish("seed_scar", 0.312)
    count = 101 if red else 53
    for i in range(count):
        a = i * 2.399963 + rng.uniform(-0.034, 0.034)
        radius = np.sqrt((i + 0.5) / count) * 0.783
        h = 0.556 - 0.181 * radius**2 + rng.uniform(-0.042, 0.037)
        pos = (radius * np.cos(a), h, radius * np.sin(a))
        angles = (rng.uniform(0, TAU), rng.uniform(-2.76, 2.76), rng.uniform(-0.697, 0.697))
        scale = rng.uniform(0.855, 1.103)
        if red:
            pigment = mix("672226", "af4233", rng.random())
            bean = oval(
                (0, 0, 0),
                (0.129, 0.075, 0.081),
                pigment,
                9,
                5,
                deform=lambda p, u, v: vec(p[..., 0], p[..., 1] + 0.28 * p[..., 0] ** 2, p[..., 2]),
            )
            model.add(skin, bean.transform(pos, angles, scale))
            spot = oval((0, 0.071, 0), (0.052, 0.006, 0.012), "e3ba93", 6, 3)
            model.add(hilum, spot.transform(pos, angles, scale))
        else:

            def beak(p, u, v):
                crease = np.exp(-((p[..., 2] / 0.16) ** 2))
                bulge = np.exp(-((p[..., 0] - 0.754) ** 2 + (p[..., 1] - 0.583) ** 2) / 0.115)
                q = p * (1 + 0.092 * np.sin(u * 3 + v * 4) - 0.087 * crease)[..., None]
                return vec(q[..., 0] + 0.267 * bulge, q[..., 1] + 0.269 * bulge, q[..., 2])

            pigment = mix("c97c2c", "fed57a", rng.uniform(0.168, 0.98))
            model.add(
                skin,
                oval(pos, np.array([0.146, 0.121, 0.109]) * scale, pigment, 11, 7, angles, deform=beak),
            )
    return 103


def syrup_fruit(model):
    palm = model.name == "kaong"
    vessel(model, "548179" if palm else "7d9895")
    liquid(model, "c6a355" if palm else "cfbd93", "fee1a3", level=0.399, rough=0.086)
    rng = model.random
    glazed = rind("palm_fruit" if palm else "coconut_gel", 0.144, 0.38)
    if palm:
        for i in range(29):
            a = i * 2.39996323
            r = np.sqrt((i + 0.5) / 29) * 0.721
            scale = rng.uniform(0.899, 1.115)
            pos = (r * np.cos(a), 0.527 - 0.184 * r * r + rng.uniform(-0.054, 0.024), r * np.sin(a))
            u, v = rings(8, 14)
            tone = mix(
                "dab37b", "f7e7b9", 0.31 + 0.46 * v + 0.122 * np.cos(3 * u) + 0.21 * rng.random()
            )
            angles = (a + 0.67, rng.uniform(-0.6, 0.6), rng.uniform(-0.348, 0.235))
            piece = oval(
                pos,
                np.array([0.238, 0.119, 0.114]) * scale,
                tone,
                14,
                7,
                angles,
                deform=lambda p, u, v: vec(
                    p[..., 0], p[..., 1] + 0.27 * p[..., 0] ** 2, p[..., 2] * (1 + 0.26 * p[..., 0])
                ),
            )
            model.add(glazed, piece)
    else:
        for i, (x, z, y) in enumerate(
            [
                (-0.55, -0.346, 0.403),
                (-0.202, -0.587, 0.407),
                (0.169, -0.584, 0.428),
                (0.54, -0.348, 0.401),
                (-0.652, 0.003, 0.417),
                (-0.258, -0.088, 0.455),
                (0.192, -0.084, 0.409),
                (0.597, 0.016, 0.408),
                (-0.502, 0.351, 0.414),
                (-0.104, 0.415, 0.429),
                (0.371, 0.432, 0.42),
                (-0.219, 0.056, 0.616),
                (0.141, -0.11, 0.647),
                (0.189, 0.224, 0.61),
            ]
        ):
            u, v = rings(18, 16)
            pigment = mix("dcd6b9", "fffcf0", 0.221 + 0.563 * v + 0.207 * np.cos(4 * u))
            part = block(rng.uniform(0.13, 0.182, 3), pigment, i, power=6, warp=0.062, sides=16)
            part.transform(
                (0.962 * x, y, 0.963 * z),
                (rng.uniform(-0.64, 0.64), rng.uniform(-0.381, 0.514), rng.uniform(-0.345, 0.375)),
            )
            model.add(glazed, part)
    return 93


def custard(model):
    f = Field(384, 288, seed=12)
    cloud = f.fbm(6)
    pores = f.pores(52, 37, 0.125, 0.267) * np.clip(f.noise(42, 36) + 0.16, 0, 1)
    drip = np.clip(f.noise(27, 2) - 0.725, 0, 1) ** 1.83
    boundary = f.y + 0.004 * cloud + 0.091 * drip
    custard = mix("e7a748", "ffe2a4", 0.696 + 0.106 * cloud - 0.255 * pores)
    # Pool caramel across the flat top. Ease out angular variation at the pole.
    cap = np.clip((1 - f.y) * 5.5, 0, 1)
    amber = mix("7f2907", "bd530a", 0.56 + 0.158 * cloud * cap + 0.16 * (1 - cap))
    top = np.clip((boundary - 0.755) * 36, 0, 1)
    tint = mix(custard, amber, top)
    height = 0.114 * cloud * cap - (1 - top) * (0.834 * pores + 0.061 * f.grit())
    finish = maps("leche_flan", tint, height, 0.331 - 0.181 * top)
    for i, (x, z, yaw) in enumerate([(-0.443, -0.079, 0.23), (0.431, 0.057, -0.14)]):
        dims = (0.369, 0.314, 0.377)
        piece = block(dims, "fffbf6", 0.967 * i, power=9, warp=0.018, sides=38)
        piece.transform((x, 0, z), (yaw, 0, 0)).ground(0.006)
        model.add(finish, piece)

    return 117


def scoop(model):
    f = Field(512, 384, seed=19)
    cloud = f.fbm(7)
    t = f.y + 0.009 * cloud + 0.025 * np.sin(f.x * TAU * 4)
    ridges = f.noise(11, 137, y=t)
    cracks = np.maximum(0, f.noise(29, 56, y=t) + 0.56 * cloud - 0.89)
    grit = f.grit()
    color = mix(
        "662a88", "c68cdb", 0.534 + 0.106 * cloud + 0.048 * ridges - 0.106 * cracks + 0.032 * grit
    )
    normal = 0.79 * cloud + 0.135 * grit + 0.31 * ridges - 0.69 * cracks
    finish = maps("purple_yam_ice_cream", color, normal, 0.465 + 0.05 * cloud - 0.021 * grit)
    shavings = rind("frozen_curls", 0.45, 2.49)
    rng = model.random
    for i, (x, z, scale) in enumerate([(-0.44, -0.088, 1.021), (0.439, 0.072, 0.955)]):
        u, v = rings(29, 46)
        a = np.pi * v
        y = -np.cos(a)
        rough = rng.uniform(-1, 1, u.shape)
        foot = np.exp(-(((v - 0.324) / 0.093) ** 2))
        lip = np.sin(13 * u + 0.32 * i) + 0.44 * np.sin(19 * u)
        radius = np.sin(a) * (
            1
            + 0.021 * np.sin(7 * u + v * 29)
            + 0.023 * rough
            + 0.018 * np.cos(3 * u + v * 5)
            + foot * (0.114 + 0.049 * lip + 0.037 * rough)
        )
        y = np.where(y < -0.569, -0.562 + 0.101 * (y + 0.562), y)
        y += np.sin(a) * (0.024 * rough + 0.024 * np.sin(3 * u + v * 8))
        p = vec(np.cos(u) * radius, y, -np.sin(u) * radius)
        part = (
            grid(p, "fffafe", (u / TAU, v))
            .transform((x, 0, z), (0.49 * i, 0.04, 0.012), 0.491 * scale)
            .ground()
        )
        model.add(finish, part)
        for j in range(32):
            theta = TAU * j / 32 + rng.uniform(-0.091, 0.091)
            r = rng.uniform(0.411, 0.458) * scale
            pos = (x + r * np.cos(theta), rng.uniform(0.045, 0.128), z - r * np.sin(theta))
            dims = rng.uniform([0.03, 0.034, 0.056], [0.074, 0.089, 0.121])
            tone = mix("8c4ca5", "c58cd4", rng.random())
            part = oval(
                pos,
                dims,
                tone,
                8,
                5,
                (theta, rng.uniform(-0.76, 0.76), 0.429),
                deform=lambda p, u, v: p * (1 + 0.221 * np.cos(3 * u + v * 5))[..., None],
            )
            model.add(shavings, part)
    return 116


HALO = dict(
    chickpeas=sweet_beans,
    mung=sweet_beans,
    nata=syrup_fruit,
    kaong=syrup_fruit,
    ube_ice=scoop,
    flan=custard,
)
