"""The exposed skin, torn edges and grains of Filipino chicken adobo."""

import numpy as np
from carve import carve
from kitchen import vessel
from leaf import blade, leaf_material
from layout import apart
from physics import lay
from sculpts import CLOVE, POULTRY
from studio import (
    TAU,
    Finish,
    lathe,
    mix,
    oval,
    rings,
    shade,
    spline,
    sweep,
    tube,
    vec,
)
from texture import Field, maps, rind


def poultry_skin():
    f = Field(640, 768, seed=83)
    x, y = f.x, f.y
    tissue = f.fbm(5)
    grain = f.grit()
    distortion = f.fbm(3)
    muscle = f.noise(137, 13, x=x + 0.018 * distortion)
    sinew = np.maximum(0, f.noise(33, 5, x=x + 0.024 * distortion) - 1.3)
    folds = np.maximum(0, f.noise(13, 77, y=y + 0.017 * tissue) - 1.25)
    # Skin pulled back near the breast-side cut and over the narrow joint.
    coverage = (
        np.minimum(y - 0.216, 0.803 - y)
        + 0.158 * np.cos(TAU * (x - 0.043))
        + 0.068 * distortion
        + 0.032 * tissue
        + 0.014 * f.noise(29, 33)
    )
    layer = np.clip(0.5 + 14 * coverage, 0, 1)
    edge = np.exp(-((coverage / 0.034) ** 2))
    pore = f.pores(47, 62, 0.122, jitter=0.227)
    halo = np.sqrt(pore) * np.clip(0.83 + 0.247 * f.noise(23, 29), 0.19, 1.2)
    wrinkles = np.maximum(0, f.noise(39, 17, x=x + 0.023 * tissue) - 1.17)
    wrinkle_mask = np.clip((y - 0.496) * 4, 0, 1)
    wrinkles *= wrinkle_mask
    fat = np.clip(0.19 * tissue + 0.22 * distortion + 0.33 * y, 0, 1)
    skin = mix("d98a82", "f7d7af", 0.417 + fat * 0.37 + 0.21 * distortion)
    skin = shade(skin, 0.99 + 0.049 * tissue + 0.095 * halo - 0.069 * folds - 0.087 * wrinkles)
    meat = mix("973a41", "eb9b95", 0.57 + 0.21 * tissue + 0.14 * distortion - 0.04 * muscle)
    meat = mix(meat, "ffe7d3", 0.44 * sinew + 0.23 * edge)
    cord = np.exp(-(((x - 0.131 - 0.018 * np.cos(8 * y) - 0.002 * tissue) / 0.013) ** 2)) * np.exp(
        -(((y - 0.76) / 0.132) ** 4)
    )
    albedo = mix(mix(meat, skin, layer), "f5c6b9", 0.56 * cord)
    albedo = shade(albedo, 1 + 0.018 * grain)
    bump = (
        1.11 * tissue
        + 0.73 * distortion
        + 0.087 * grain
        + 1.36 * edge
        - 0.67 * folds
        - 0.87 * wrinkles
        + layer * (1.92 * halo - 1.04 * pore)
        + (1 - layer) * (0.074 * muscle + 0.29 * sinew)
    )
    rough = 0.244 + 0.057 * layer + 0.039 * tissue + 0.038 * grain + 0.088 * halo
    return maps("chicken_skin", albedo, bump, rough)


def chicken(model):
    skin = poultry_skin()
    bone = rind("cartilage", 0.35, 0.64)

    # Each hand-shaped section describes the spine (X, Y, Z), radius and breadth.
    sections = [
        [-0.95, 0.33, 0.225, 0, 0.89],
        [-0.912, 0.337, 0.20, 0.166, 0.95],
        [-0.828, 0.337, 0.20, 0.254, 1.03],
        [-0.695, 0.342, 0.205, 0.326, 1.06],
        [-0.501, 0.352, 0.225, 0.354, 1.07],
        [-0.29, 0.347, 0.237, 0.348, 1],
        [-0.09, 0.316, 0.228, 0.306, 0.967],
        [0.116, 0.271, 0.205, 0.242, 0.99],
        [0.274, 0.23, 0.167, 0.179, 1.06],
        [0.435, 0.199, 0.13, 0.141, 1.1],
        [0.593, 0.169, 0.096, 0.109, 1.11],
        [0.706, 0.164, 0.083, 0.105, 1.08],
        [0.798, 0.167, 0.078, 0.137, 0.97],
        [0.861, 0.155, 0.08, 0.119, 0.97],
        [0.891, 0.153, 0.08, 0.057, 1],
        [0.899, 0.15, 0.085, 0, 1],
    ]
    data = spline(sections, 52)
    u, v = rings(len(data), 38)
    variance = (
        1
        + 0.042 * np.cos(3 * u + 3 * v)
        + 0.028 * np.sin(5 * u + 2.9 * v)
        + 0.014 * np.cos(9 * u + 6 * v)
        + 0.016 * np.sin(22 * v + 4 * u)
    )
    line = 0.064 * np.exp(-(((v - 0.805 - 0.027 * np.cos(3 * u)) / 0.021) ** 2))
    lobes = np.exp(-(((v - 0.88) / 0.093) ** 2)) * 0.125 * np.cos(2 * u + 0.4)
    tone = mix("fffdfa", "cf8d85", 0.23 * (1 - np.cos(u)) + 0.3 * np.exp(-(((v - 0.165) / 0.08) ** 2)))
    groove = np.exp(-(((v - 0.183 - 0.032 * np.cos(5 * u)) / 0.047) ** 2))
    groove *= 0.083 * np.exp(-(((np.sin(u - 0.77)) / 0.67) ** 2))
    leg = sweep(
        data[:, :3],
        data[:, 3],
        tone,
        38,
        aspect=data[:, 4],
        deform=lambda p, a, t: p * (variance - line + lobes - groove)[..., None],
    )
    cuts, knuckles = [leg.ground()], []
    # Bony joint ends overlap the skin. Connective tissue trails into the muscle.
    for dz, y, scale in ((0.047, 0.189, 1), (-0.044, 0.144, 0.9)):
        knuckles.append(oval((0.881, y, 0.08 + dz), (0.065, 0.066 * scale, 0.059), "f3d3b8", 13, 8))
    # The drumette, flat and tip fold around two slightly protruding joints.
    for key, color, ratio, sides, count in (
        (
            [
                [-0.511, 0.194, -0.316, 0],
                [-0.448, 0.203, -0.354, 0.138],
                [-0.314, 0.22, -0.381, 0.183],
                [-0.104, 0.223, -0.453, 0.224],
                [0.133, 0.201, -0.534, 0.174],
                [0.317, 0.166, -0.579, 0.137],
                [0.406, 0.16, -0.609, 0.134],
                [0.501, 0.156, -0.631, 0.149],
                [0.575, 0.152, -0.626, 0],
            ],
            "fff9ef",
            1.14,
            24,
            29,
        ),
        (
            [
                [0.506, 0.156, -0.645, 0],
                [0.512, 0.216, -0.625, 0.151],
                [0.441, 0.267, -0.491, 0.134],
                [0.308, 0.328, -0.353, 0.129],
                [0.173, 0.378, -0.265, 0.114],
                [0.048, 0.418, -0.186, 0.113],
                [-0.059, 0.454, -0.143, 0.126],
                [-0.126, 0.461, -0.111, 0],
            ],
            "ffeee6",
            1.29,
            21,
            25,
        ),
        (
            [
                [-0.127, 0.458, -0.111, 0],
                [-0.066, 0.487, -0.118, 0.097],
                [0.023, 0.532, -0.195, 0.092],
                [0.158, 0.557, -0.298, 0.065],
                [0.286, 0.547, -0.437, 0.049],
                [0.348, 0.503, -0.542, 0.024],
                [0.369, 0.467, -0.597, 0],
            ],
            "fff7e3",
            1.37,
            19,
            21,
        ),
    ):
        part = tube(
            key,
            color,
            sides,
            count,
            aspect=ratio,
            deform=lambda p, a, t: (
                p * (1 + 0.083 * np.sin(3 * a + 2 * t) + 0.044 * np.cos(7 * a + 9 * t))[..., None]
            ),
        )
        cuts.append(part.transform((0.176, 0.007, -0.071), (-0.083, 0, 0.049)))
    apart([[leg, *knuckles], cuts[1:]])
    model.add(*carve(skin, cuts, POULTRY))
    model.add(bone, *knuckles)
    return 183


def garlic(model):
    f = Field(384, 384, seed=21)
    cloud = f.fbm(6, 4, 0.61)
    fibers = f.noise(92, 7, x=f.x + 0.006 * cloud)
    cuts = np.maximum(0, f.noise(41, 6, x=f.x + 0.004 * cloud) - 1.448)
    cuts *= np.maximum(0, np.sin(f.y * np.pi)) ** 2
    pigment = mix("cda359", "fffdf5", 0.956 + 0.053 * cloud + 0.037 * fibers - 0.387 * cuts)
    flesh = maps(
        "crushed_clove", pigment, 0.22 * cloud + 0.067 * fibers - 0.601 * cuts, 0.343 + 0.049 * cloud
    )
    base = rind("root_scar", 0.61, 1.8)
    # Four peeled cloves. The cut end broadens and flattens opposite the point.
    profile = [
        [-0.424, 0.007, 0, 0],
        [-0.42, 0.017, 0, 0.095],
        [-0.391, 0.012, 0, 0.137],
        [-0.317, 0.005, 0, 0.174],
        [-0.187, 0.001, 0.018, 0.196],
        [-0.031, -0.008, 0.018, 0.187],
        [0.137, -0.011, 0.006, 0.151],
        [0.235, 0.004, -0.008, 0.104],
        [0.293, 0.014, -0.024, 0.061],
        [0.331, 0.022, -0.04, 0.027],
        [0.347, 0.026, -0.048, 0],
    ]
    bodies = []
    for i, (x, z, scale, angle, crush) in enumerate(
        [
            (-0.28, -0.141, 1.08, 0.52, 0.19),
            (0.313, -0.12, 0.96, 1.19, 0.24),
            (-0.323, 0.264, 0.97, -2.95, 0.45),
            (0.269, 0.307, 0.97, -0.152, 0.34),
        ]
    ):
        data = spline(profile, 28)
        u, v = rings(len(data), 26)
        scar = np.exp(-(((v - 0.094) / 0.054) ** 2))
        rend = np.abs(np.sin((4 * u + 0.9 * i + 0.41 * np.sin(v * 6)) * 0.5))
        splits = np.clip(1 - rend * 3.5, 0, 1) * np.exp(-(((v - 0.41) / 0.24) ** 4))
        lobes = (
            1
            + 0.075 * np.sin(3 * u + v)
            + 0.031 * np.cos(5 * u - 2 * v)
            + 0.021 * np.cos(8 * u + 3 * v)
            - crush * splits * 1.49
        )
        pigment = mix("f6e2ae", "d49e58", 0.79 * scar + 0.67 * splits + 0.35 * v**5)
        pigment = mix(pigment, "fff7de", 0.23 + 0.19 * np.cos(u * 5 + 0.8))

        def flatten(p, u, v):
            p *= lobes[..., None]
            p[..., 1] *= (1 - crush) * (1 - 0.17 * np.maximum(0, np.cos(u)))
            return p

        bulb = sweep(data[:, :3], data[:, 3], pigment, 26, aspect=1.09, deform=flatten)
        bulb.transform((x, 0, z), (angle, 0.17 * np.cos(i), 0), scale).ground()
        # Derive the centre and plane of each scar from the transformed root.
        root = bulb.points[bulb.uv[:, 1] == 0][0]
        dims = np.array([0.016, 0.075 * (1 - crush), 0.079]) * scale
        scar = oval(root, dims, "c79757", 14, 6, angles=(angle, 0.1, 0))
        model.add(base, scar)
        bodies.append([bulb, scar])
    for i in range(5):
        x, z = model.random.uniform(-0.54, 0.579), model.random.uniform(0.271, 0.552)
        size = model.random.uniform(0.026, 0.072)
        splinter = oval(
            (x, 0.02, z),
            (size * 1.76, size * 0.493, size * 0.719),
            "f7e2b0",
            8,
            5,
            angles=(0.21 * i, 0.15, 0.142),
            deform=lambda p, u, v: p * (1 + 0.23 * np.cos(3 * u + v * 2))[..., None],
        )
        bodies.append([splinter.ground()])
    lay(bodies)
    model.add(*carve(flesh, [body[0] for body in bodies], CLOVE))
    return 70


def pepper_surface():
    f = Field(144, 96, seed=53)
    pits = np.abs(f.fbm(8, 4, 0.63))
    wrinkle = np.clip(0.93 - pits * 1.6, 0, 1)
    cells = f.noise(17, 9)
    color = mix("563e2c", "f8e7c9", 0.67 - 0.69 * wrinkle + 0.28 * cells)
    return maps("pepper_husk", color, 0.73 * cells - 1.76 * wrinkle, 0.57)


def pepper(model):
    rng = model.random
    vessel(model, "e9dcc5")
    shell = pepper_surface()
    pulp = rind("pepper_seed", 0.65, 2.5)
    centers = []
    # Split berries interspersed with large fragments and exposed kernels.
    for _ in range(1500):
        x, z = rng.uniform(-0.78, 0.78, 2)
        size = rng.uniform(0.083, 0.124)
        if np.hypot(x, z) + size > 0.897:
            continue
        if any(np.hypot(x - px, z - pz) < 0.85 * (size + pr) for px, pz, pr in centers):
            continue
        centers.append((x, z, size))
        if len(centers) >= 57:
            break
    for i, (x, z, size) in enumerate(centers):
        cracked = i % 5 < 2
        yaw, roll = rng.uniform(-np.pi, np.pi), rng.uniform(-1.66, 1.66)
        color = shade("584f46", rng.uniform(0.64, 1.33))
        u, v = rings(7, 10)
        deformed = rng.uniform(0.898, 1.094, u.shape)

        def split(p, u, v):
            p *= deformed[..., None]
            if cracked:
                p[..., 1] = np.minimum(p[..., 1], 0.18 + 0.11 * np.sin(u * 3) + 0.09 * np.sin(u * 6))
            return p

        husk = oval((0, 0, 0), (1, 1, 1), color, 10, 6, deform=split)
        height = 0.374 + 0.192 * (1 - (x * x + z * z)) + rng.uniform(-0.035, 0.018)
        center = (x, height, z)
        husk.transform(center, (yaw, roll, 0), size)
        model.add(shell, husk)
        if cracked:
            core = oval((0.03, 0.154, 0), (0.65, 0.155, 0.65), "b79b70", 8, 4)
            model.add(pulp, core.transform(center, (yaw, roll, 0), size))
    # The lower layer is made of smaller, broken berries in contact with the bed.
    for i in range(126):
        a, r = i * 2.39996323, np.sqrt((i + 0.5) / 126) * 0.81
        size = rng.uniform(0.055, 0.103)
        color = "816746" if i % 11 == 1 else shade("3c322a", rng.uniform(0.72, 1.15))
        model.add(
            shell,
            oval(
                (r * np.cos(a), 0.548 - 0.196 * r * r, r * np.sin(a)),
                (size * 1.27, size * 0.92, size * 0.95),
                color,
                6,
                3,
                (a, a, 0.1),
            ),
        )
    model.add(
        shell,
        lathe(
            [
                (0, 0.13),
                (0.55, 0.17),
                (0.828, 0.356),
                (0.79, 0.389),
                (0.63, 0.427),
                (0.4, 0.476),
                (0.12, 0.519),
                (0, 0.528),
            ],
            "251b15",
            28,
        ),
    )
    return 46


def bay(model):
    dry = leaf_material()
    stem = Finish("dry_stem", 0.66)
    for x, z, yaw, phase, color, size in [
        (-0.07, -0.205, 0.28, 1.52, "afb367", 0.95),
        (0.136, 0.213, -0.166, 5.203, "a3a95c", 1),
    ]:
        b, p = blade(1.66, 0.318, color, phase)
        b.transform((x, 0, z), (yaw, 0.075, 0), size)
        p.transform((x, 0, z), (yaw, 0.075, 0), size)
        offset = -b.points[:, 1].min()
        model.add(dry, b.transform((0, offset, 0)))
        model.add(stem, p.transform((0, offset, 0)))
        model.mark()
    apart(model.pieces)
    return 86


def rice(model):
    rng = model.random
    vessel(model, "61827a")
    rice_finish = rind("steamed_grain", 0.322, 0.55)

    def height(x, z):
        return 0.893 - 0.49 * (x * x + z * z) + 0.018 * np.sin(7 * x + 2 * z) + 0.015 * np.cos(8 * z)

    bed = [(0, 0.12), (0.52, 0.178), (0.872, 0.372)]
    for radius in np.linspace(0.883, 0, 10):
        bed.append((radius, 0.846 - 0.497 * radius**2))
    f = Field(384, 160)
    cloud = f.fbm(37, 3, 0.5)
    below = maps("rice_bed", mix("d5cbb9", "fffdf3", 0.71 + 0.28 * cloud), 1.4 * cloud, 0.44)
    model.add(
        below,
        lathe(
            bed,
            "f9f0da",
            31,
            lambda p, u, v: p + vec(0, 0.02 * np.sin(u * 13 + v * 17) * np.sin(np.pi * v), 0),
        ),
    )
    # Plump rice grains conform to the dome but turn independently.
    n = 511
    for i in range(n):
        r = np.sqrt((i + 0.5) / n) * 0.876
        a = 2.39996323 * i + rng.uniform(-0.021, 0.021)
        x, z = r * np.cos(a), r * np.sin(a)
        y = height(x, z) + rng.uniform(-0.019, 0.018)
        yaw = rng.uniform(-np.pi, np.pi)
        tilt = np.arctan(z * np.sin(yaw) - x * np.cos(yaw)) + rng.uniform(-0.29, 0.29)
        length = rng.uniform(0.054, 0.092)
        width = rng.uniform(0.023, 0.036)
        tone = mix("dfcca8", "fffdfa", rng.uniform(0.43, 1.07))
        profile = [(0, -1), (0.762, -0.71), (1, -0.03), (0.803, 0.627), (0, 1)]
        grain = lathe(
            profile,
            tone,
            5,
            lambda p, u, v: vec(p[..., 0] + 0.158 * p[..., 1] ** 2, p[..., 1], p[..., 2]),
        )
        grain.transform(
            (x, y, z),
            (yaw, rng.uniform(-0.174, 0.174), tilt - np.pi / 2),
            (width, length, width * 1.14),
        )
        model.add(rice_finish, grain)
    return 113
