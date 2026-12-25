"""Syrup, sweet beans and the two toppings in the halo-halo source."""

import numpy as np
from carve import carve
from kitchen import liquid, vessel
from layout import apart
from physics import settle
from proteins import block
from sculpts import CUSTARD, SCOOP
from studio import TAU, Finish, grid, mix, oval, rings, vec
from texture import Field, maps, rind


def sweet_beans(model):
    red = model.name == "mung"
    vessel(model, "eee1c6" if red else "819e93")
    liquid(model, "78272a" if red else "c5853f", "bb5a39" if red else "ebc683", level=0.407)
    rng = model.random
    skin = rind("bean", 0.214, 0.907)
    hilum = Finish("seed_scar", 0.312)
    count = 84 if red else 50
    bodies = []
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
            bean.transform(pos, angles, scale)
            model.add(skin, bean)
            spot = oval((0, 0.071, 0), (0.052, 0.006, 0.012), "e3ba93", 6, 3)
            spot.transform(pos, angles, scale)
            model.add(hilum, spot)
            bodies.append([bean, spot])
        else:

            def beak(p, u, v):
                crease = np.exp(-((p[..., 2] / 0.16) ** 2))
                bulge = np.exp(-((p[..., 0] - 0.754) ** 2 + (p[..., 1] - 0.583) ** 2) / 0.115)
                q = p * (1 + 0.092 * np.sin(u * 3 + v * 4) - 0.087 * crease)[..., None]
                return vec(q[..., 0] + 0.267 * bulge, q[..., 1] + 0.269 * bulge, q[..., 2])

            pigment = mix("c97c2c", "fed57a", rng.uniform(0.168, 0.98))
            pea = oval(pos, np.array([0.146, 0.121, 0.109]) * scale, pigment, 14, 9, angles, deform=beak)
            model.add(skin, pea)
            bodies.append([pea])
    settle(bodies, bowl=0.29 if red else 0.2)
    return 103


def syrup_fruit(model):
    palm = model.name == "kaong"
    vessel(model, "548179" if palm else "7d9895")
    liquid(model, "d9c48a" if palm else "dcd6bd", "f6ecc8", level=0.41, rough=0.06, opacity=0.6)
    rng = model.random
    glazed = rind("palm_fruit" if palm else "coconut_gel", 0.09, 0.22)
    bodies = []
    if palm:
        # Sugar palm fruit: soft, half clear ovals with a flat side, piled in syrup.
        for i in range(31):
            a = i * 2.39996323
            r = np.sqrt((i + 0.5) / 31) * 0.71
            size = rng.uniform(0.86, 1.1)
            place = (r * np.cos(a), 0.5 - 0.15 * r * r + rng.uniform(-0.05, 0.03), r * np.sin(a))
            u, v = rings(13, 20)
            tone = mix("cfc3a4", "efe9d4", 0.4 + 0.25 * np.cos(2 * u) + 0.25 * rng.random())
            piece = oval(
                place,
                np.array([0.205, 0.104, 0.122]) * size,
                tone,
                20,
                12,
                (a + rng.uniform(0, 3), rng.uniform(-0.45, 0.45), rng.uniform(-0.3, 0.3)),
                deform=lambda p, u, v: vec(
                    p[..., 0], np.where(p[..., 1] < 0, 0.72, 1) * p[..., 1], p[..., 2] * (1 + 0.12 * p[..., 0])
                ),
            )
            model.add(glazed, piece)
            bodies.append([piece])
    else:
        # Coconut gel: wet, half clear cubes. Knife-cut, so the sides are flat and the edges soft.
        for i, (x, z) in enumerate(
            [(0.0, 0.02), (-0.36, -0.12), (0.34, -0.14), (0.02, -0.4), (-0.02, 0.4), (-0.4, 0.27), (0.4, 0.25)]
            + [(-0.66, 0.04), (0.67, 0.03), (-0.36, -0.5), (0.36, -0.52), (-0.3, 0.6), (0.31, 0.6)]
            + [(-0.17, -0.2), (0.2, 0.14), (-0.16, 0.2), (0.19, -0.27)]
        ):
            above = i > 12
            side = rng.uniform(0.128, 0.162, 3)
            tone = mix("d2cec4", "ebe7dd", 0.4 + 0.4 * rng.random())
            part = block(side, tone, i, power=9, warp=0.016, sides=24)
            part.transform(
                (x, (0.63 if above else 0.42) + rng.uniform(-0.02, 0.03), z),
                (rng.uniform(-1.5, 1.5), rng.uniform(-0.3, 0.3), rng.uniform(-0.3, 0.3)),
            )
            model.add(glazed, part)
            bodies.append([part])
    settle(bodies, bowl=0.1)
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
    parts = []
    for i, (x, z, yaw) in enumerate([(-0.443, -0.079, 0.23), (0.431, 0.057, -0.14)]):
        dims = (0.369, 0.314, 0.377)
        piece = block(dims, "fffbf6", 0.967 * i, power=9, warp=0.018, sides=38)
        parts.append(piece.transform((x, 0, z), (yaw, 0, 0)).ground(0.006))
    apart([[part] for part in parts])
    model.add(*carve(finish, parts, CUSTARD))

    return 117


def scoop(model):
    rng = model.random
    parts = []
    for i, (x, z, scale) in enumerate([(-0.44, -0.088, 1.021), (0.439, 0.072, 0.955)]):
        u, v = rings(29, 46)
        a = np.pi * v
        y = -np.cos(a)
        y = np.where(y < -0.569, -0.562 + 0.101 * (y + 0.562), y)
        skirt = 1 + 0.05 * np.exp(-(((v - 0.324) / 0.093) ** 2))
        p = vec(np.cos(u) * np.sin(a) * skirt, y, -np.sin(u) * np.sin(a) * skirt)
        dome = grid(p, "ffffff", (u / TAU, v))
        parts.append(dome.transform((x, 0, z), (0.49 * i, 0.04, 0.012), 0.491 * scale).ground())
        for j in range(22):
            # Cream squeezed out from under the scoop clings round its foot.
            theta = TAU * j / 22 + rng.uniform(-0.14, 0.14)
            r = rng.uniform(0.4, 0.46) * scale
            dims = rng.uniform([0.04, 0.03, 0.08], [0.085, 0.055, 0.15])
            pos = (x + r * np.cos(theta), dims[1] * rng.uniform(0.7, 1.3), z - r * np.sin(theta))
            turn = (theta, rng.uniform(-0.5, 0.5), rng.uniform(-0.4, 0.4))
            parts.append(oval(pos, dims, "ffffff", 10, 6, turn))
    apart([parts[: len(parts) // 2], parts[len(parts) // 2 :]])
    finish = Finish("purple_yam_ice_cream", 0.5)
    model.add(*carve(finish, parts, SCOOP))
    return 116


HALO = dict(
    chickpeas=sweet_beans,
    mung=sweet_beans,
    nata=syrup_fruit,
    kaong=syrup_fruit,
    ube_ice=scoop,
    flan=custard,
)
