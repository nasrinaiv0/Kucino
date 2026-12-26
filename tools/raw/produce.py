"""Fresh fruit, alliums and cut vegetables. Cross sections use continuous UVs."""

import numpy as np
from anatomy import lid, peel, sepals, smooth, tomato_face, tomato_height, tomato_seeds
from layout import apart
from studio import (
    TAU,
    Finish,
    lathe,
    mix,
    oval,
    rings,
    shade,
    tube,
    vec,
)
from texture import Field, fibre, maps, rind


def cut_finish(kind):
    """Flatten the radial coordinates above the equator into a polar cut face."""
    f = Field(512, 256, seed=57)
    a, r = f.x * TAU, (1 - f.y) * 2
    cloud = f.fbm(9, 4, 0.5)
    grit = f.grit()
    radial = r + 0.01 * cloud
    x, z = r * np.cos(a), r * np.sin(a)
    bump = 0.15 * cloud + 0.023 * grit
    if kind == "onion":
        # Two eccentric hearts surrounded by a fine violet membrane.
        gap = np.maximum(0, 0.22 - r * 0.39)
        layer = np.hypot(np.abs(x) - gap, z) + 0.007 * cloud + 0.025 * np.cos(a * 3)
        skin = np.exp(-((np.sin((layer + 0.007) * 8 * np.pi) / 0.33) ** 2))
        albedo = mix(
            "fff9ea", "853260", 0.19 * r + 0.6 * skin + 0.2 * np.maximum(0, np.sin(layer * 47))
        )
        bump -= 0.63 * skin
    elif kind == "calamansi":
        wedge = np.exp(-((np.sin(a * 4.5 + 0.06 * cloud) / 0.128) ** 2))
        pith = np.clip((radial - 0.837) * 27, 0, 1)
        inner = np.clip((0.12 - radial) * 18, 0, 1)
        flecks = f.noise(109, 24)
        albedo = mix("ec740e", "ffe587", 0.34 + 0.14 * cloud + 0.11 * flecks)
        albedo = mix(albedo, "fffad4", np.maximum(np.maximum(pith, inner), wedge * 0.85))
        albedo = mix(albedo, "74a128", (radial - 0.93) * 26)
        bump += 0.34 * pith + 0.75 * wedge + 0.22 * flecks
    elif kind == "taro":
        fleck = np.clip(f.noise(95, 36) - 1.71, 0, 1)
        albedo = mix("fff5e5", "873b62", 0.06 * cloud + 0.78 * fleck)
        bump += 0.08 * fleck
    elif kind == "carrot":
        albedo = mix("e75a0b", "ffb934", 0.6 * (r < 0.58) + 0.18 * cloud + 0.12 * f.noise(144, 9))
        albedo = mix(albedo, "ffdc63", 0.5 * np.exp(-(((radial - 0.58) / 0.032) ** 2)))
    elif kind == "eggplant":
        kernels = np.clip(f.noise(87, 44) - 1.21, 0, 1)
        kernels *= np.exp(-(((r - 0.43 - 0.17 * np.cos(3 * a)) / 0.234) ** 2))
        albedo = mix("fffbcc", "9a6024", 0.65 * kernels + 0.058 * cloud)
        albedo = mix(albedo, "cdda7f", (radial - 0.87) * 6)
    elif kind == "ginger":
        albedo = mix("e3b330", "ffffbf", 0.5 + 0.08 * cloud + 0.09 * grit)
    else:
        albedo = mix("efddb6", "fffbe4", 0.62 + 0.16 * cloud + 0.08 * grit)
    skin = mix("d6c8ab", "ffffff", 0.68 + 0.12 * cloud + 0.08 * grit)
    albedo = mix(skin, albedo, (f.y - 0.47) * 30)
    return maps(kind + "_cut", shade(albedo, 1 + 0.023 * grit), bump, 0.364)


def section(color, depth=1, sides=36, lobes=0, slant=0):
    """A half fruit or thick slice, with a rounded rind and flat cut face."""
    if depth > 0.82:
        profile = [
            [0, -1],
            [0.32, -0.95],
            [0.53, -0.865],
            [0.726, -0.73],
            [0.87, -0.534],
            [0.952, -0.355],
            [0.985, -0.207],
            [0.999, -0.062],
            [1, -0.017],
        ]
    else:
        profile = [
            [0, -1],
            [0.51, -1],
            [0.88, -1],
            [0.958, -0.988],
            [0.987, -0.94],
            [0.997, -0.88],
            [1, -0.705],
            [1, -0.26],
            [1, -0.055],
        ]
    profile = profile + [
        [0.982, -0.001],
        [0.914, 0],
        [0.826, 0],
        [0.725, 0],
        [0.52, 0],
        [0.33, 0],
        [0.17, 0],
        [0, 0],
    ]
    u, v = rings(len(profile), sides)
    tone = mix(color, "ffffff", np.clip(16 * v - 7.4, 0, 1))

    def shape(p, u, v):
        r = 1 + lobes * (0.045 * np.cos(5 * u + 0.28) + 0.024 * np.sin(3 * u - 0.85))
        return vec(p[..., 0] * r, p[..., 1] * depth + slant * p[..., 0], p[..., 2] * r)

    part = lathe(profile, tone, sides, shape)
    t = part.uv[:, 1]
    r = np.interp(t, np.linspace(0, 1, len(profile)), np.array(profile)[:, 0])
    part.uv[:, 1] = np.where(t > 0.5, 0.5 + 0.5 * (1 - r), t)
    return part


def crown(model, pos, radius, color="55701e", count=6):
    leaves = fibre("calyx", 0.49)
    for i in range(count):
        angle = TAU * i / count + 0.057 * i
        length = model.random.uniform(0.34, 0.63)
        model.add(
            leaves,
            tube(
                [
                    [0, 0.012, 0, 0],
                    [0.11, 0.074, 0, 0.032],
                    [0.23, 0.084, 0.023, 0.023],
                    [length * 0.8, 0.055, 0.029, 0.018],
                    [length, 0.026 + 0.028 * np.cos(i), 0.042, 0],
                ],
                color,
                7,
                9,
                aspect=3.8,
            ).transform(pos, (angle, 0, 0), radius),
        )
    model.add(
        leaves,
        tube(
            [
                [0, -0.03, 0, 0],
                [0.008, 0.018, 0, 0.069],
                [0.025, 0.13, 0.042, 0.045],
                [0.091, 0.25, 0.017, 0.039],
                [0.106, 0.27, 0.013, 0],
            ],
            "7a8d32",
            9,
            10,
            up=(1, 0, 0),
        ).transform(pos, scale=radius),
    )


def tomato(model):
    skin = peel("tomato_peel", 0.15, ("c3200f", "dc3a1c", "f0a04a"), streaks=0.35, dots=0.35, bumps=0.07)
    centre, radii = np.array((-0.365, 0.488, -0.095)), (0.574, 0.462, 0.56)

    def whole(p, u, v):
        # Round, a touch uneven, with soft shoulders that sink to the stem.
        near = np.exp(-(((v - 0.9) / 0.1) ** 2))
        r = 1 + 0.012 * np.sin(2 * u + 0.4) + 0.009 * np.cos(3 * u) + 0.028 * near * np.cos(5 * u + 0.8)
        dip = 0.2 * np.exp(-(((v - 1) / 0.105) ** 2)) + 0.05 * np.exp(-((v / 0.08) ** 2)) * -1
        flat = np.sign(p[..., 1]) * np.abs(p[..., 1]) ** 0.93
        return vec(p[..., 0] * r, flat - dip, p[..., 2] * r)

    u, v = rings(37, 52)
    # Ripening is slowest round the stem.
    tone = mix("ffffff", "ffd9a0", 0.55 * smooth(v, 0.86, 1.0))
    model.add(skin, oval(centre, radii, tone, 52, 36, deform=whole))
    stem = centre + [0, radii[1] * 0.8, 0]
    sepals(model, stem, 0.36)
    model.add(
        Finish("tomato_stem", 0.55),
        tube(
            [
                [0, -0.05, 0, 0],
                [0, 0.03, 0, 0.062],
                [0.02, 0.17, 0.01, 0.043],
                [0.075, 0.29, 0, 0.05],
                [0.09, 0.32, 0, 0],
            ],
            "6c8b3a",
            10,
            10,
            up=(1, 0, 0),
        ).transform(stem, scale=0.42),
    )
    model.mark()
    place, angles, size = np.array([0.43, 0.0, 0.24]), (0.17, 0.66, -0.16), np.array([0.47, 0.47, 0.452])

    def rim(u):
        return 1 + 0.014 * np.sin(2 * u) + 0.012 * np.cos(3 * u + 1) + 0.008 * np.cos(5 * u)

    def half(p, u, v):
        return vec(p[..., 0] * rim(u), p[..., 1], p[..., 2] * rim(u))

    rows = [(0, -0.9), (0.3, -0.875), (0.55, -0.775), (0.76, -0.605), (0.9, -0.41), (0.975, -0.22), (1, -0.07)]
    rows += [(0.998, -0.03), (0.985, -0.012), (0.95, -0.03), (0.7, -0.12), (0, -0.14)]
    body = lathe(rows, "ffffff", 52, half)

    def outline(turn, share):
        r = share * 0.985 * rim(turn)
        return r * np.cos(turn), -r * np.sin(turn)

    face = lid(outline, tomato_height, sides=72)
    seeds = tomato_seeds(model.random)
    drop = -body.transform((0, 0, 0), angles, size).points[:, 1].min()
    for part in (face, *seeds):
        part.transform((0, 0, 0), angles, size)
    for part in (body, face, *seeds):
        part.points += place + [0, drop, 0]
    model.add(skin, body)
    model.add(tomato_face(), face)
    model.add(Finish("tomato_seed", 0.2), *seeds)
    model.mark()
    apart(model.pieces)
    return 117


def onion(model):
    root = fibre("papery_rind", 0.376, 1.44)
    rows = [
        [0, 0],
        [0.128, 0.006],
        [0.239, 0.046],
        [0.349, 0.107],
        [0.455, 0.218],
        [0.501, 0.35],
        [0.508, 0.467],
        [0.49, 0.564],
        [0.443, 0.677],
        [0.333, 0.785],
        [0.209, 0.859],
        [0.105, 0.91],
        [0.079, 0.968],
        [0.052, 1.051],
        [0.043, 1.105],
        [0, 1.12],
    ]
    u, v = rings(len(rows), 44)
    color = mix("762145", "b24c65", 0.49 + 0.22 * np.cos(9 * u + 2 * v) + 0.23 * np.sin(17 * u + 2))
    color = mix(color, "c7844d", np.maximum(0, (v - 0.719) * 3.5))
    pos = (-0.38, 0.01, -0.115)
    part = lathe(
        rows,
        color,
        44,
        lambda p, u, v: vec(
            p[..., 0] * (1 + 0.018 * np.cos(u * 11)) - 0.149 * v**7,
            p[..., 1] + 0.008 * np.sin(11 * u) * np.sin(np.pi * v),
            p[..., 2] * (1 + 0.011 * np.cos(u * 7)),
        ),
    )
    model.add(root, part.transform(pos))
    for i in range(8):
        a = i * TAU / 8
        model.add(
            root,
            tube(
                [
                    [0, 0.023, 0, 0],
                    [0.087, 0.022, 0.04, 0.009],
                    [0.128, 0.023, 0.03, 0.007],
                    [0.172, 0.005, 0.017, 0],
                ],
                "a46b35",
                5,
                6,
            ).transform(pos, (a, 0, 0)),
        )
    model.mark()
    cut = (
        section("8c315f", lobes=0.22)
        .transform((0.411, 0, 0.12), (-0.21, 0.65, 0.16), (0.512, 0.464, 0.512))
        .ground()
    )
    model.add(cut_finish("onion"), cut)
    model.mark()
    apart(model.pieces)
    return 127


def calamansi(model):
    f = Field(256, seed=65)
    pits = f.pores(63, 40, 0.151)
    pigment = mix("a5a64e", "f8fc9a", 0.61 + 0.16 * f.fbm(6) - 0.14 * pits)
    skin = maps("citrus_rind", pigment, 0.13 * f.fbm(7) - 0.53 * pits + 0.065 * f.grit(), 0.31)
    for i, (x, z, r) in enumerate([(-0.47, -0.03, 0.465), (0.236, -0.345, 0.359)]):
        model.add(
            skin,
            oval(
                (x, 0.976 * r, z),
                (r, 0.976 * r, r),
                "86af2f" if i else "7ea02b",
                29,
                21,
                deform=lambda p, u, v: (
                    p * (1 + 0.016 * np.sin(7 * u + 2 * v) * np.sin(np.pi * v))[..., None]
                ),
            ),
        )
        crown(model, (x, 1.936 * r, z), 0.135, "51621e", 5)
        model.mark()
    model.add(
        cut_finish("calamansi"),
        section("669117", sides=44)
        .transform((0.411, 0, 0.318), (0.039, 0.502, 0.153), (0.432, 0.409, 0.432))
        .ground(),
    )
    model.mark()
    apart(model.pieces)
    return 74


def chili(model):
    gloss = rind("chili_skin", 0.275, 0.68)
    stem = fibre("chili_stalk", 0.483)
    pieces = [
        (-0.039, -0.321, 0.138, 0.935),
        (0.043, 0.024, 3.295, 0.884),
        (-0.11, 0.309, -0.148, 0.98),
    ]
    for i, (x, z, a, s) in enumerate(pieces):
        rows = [
            [-0.714, 0.131, 0, 0],
            [-0.686, 0.133, 0.014, 0.083],
            [-0.614, 0.128, 0.031, 0.128],
            [-0.425, 0.134, 0.064, 0.132],
            [-0.231, 0.12, 0.074, 0.123],
            [0.028, 0.105, 0.064, 0.106],
            [0.255, 0.098, 0.015, 0.091],
            [0.466, 0.088, -0.061, 0.077],
            [0.643, 0.082, -0.113, 0.045],
            [0.779, 0.094, -0.123, 0.02],
            [0.826, 0.118, -0.108, 0],
        ]
        u, v = rings(35, 22)
        tone = mix("336314", "b1c839", 0.328 + 0.29 * v + 0.11 * np.sin(3 * u + 0.41) + 0.18 * (i - 1))
        skin = tube(
            rows,
            tone,
            22,
            34,
            deform=lambda p, u, v: (
                p * (1 + 0.074 * np.sin(u * 3 + v) + 0.032 * np.cos(u * 6 + v * 7))[..., None]
            ),
        )
        skin.transform((x, 0, z), (a, 0, 0), s).ground()
        model.add(gloss, skin)
        start = skin.points[skin.uv[:, 1] == 0][0]
        model.add(
            stem,
            tube(
                [
                    [-0.256, 0.051, -0.073, 0],
                    [-0.239, 0.063, -0.051, 0.021],
                    [-0.188, 0.073, -0.013, 0.023],
                    [-0.072, 0.038, 0.019, 0.03],
                    [0, 0, 0, 0.079],
                    [0.056, 0, 0.002, 0.115],
                    [0.082, 0, 0.003, 0],
                ],
                "446020",
                12,
                16,
                deform=lambda p, u, v: p * (1 + 0.099 * np.cos(5 * u))[..., None],
            ).transform(start, (a, 0, 0), s),
        )
        model.mark()
    apart(model.pieces)
    return 112


def eggplant(model):
    gloss = fibre("aubergine", 0.225, 0.56)
    leaves = fibre("aubergine_stem", 0.41)
    rows = [
        [-0.781, 0.214, -0.138, 0],
        [-0.738, 0.203, -0.14, 0.103],
        [-0.635, 0.194, -0.158, 0.151],
        [-0.464, 0.18, -0.192, 0.183],
        [-0.284, 0.173, -0.21, 0.184],
        [0.091, 0.185, -0.227, 0.2],
        [0.38, 0.198, -0.225, 0.226],
        [0.621, 0.246, -0.185, 0.259],
        [0.783, 0.259, -0.127, 0.263],
        [0.87, 0.252, -0.084, 0.198],
        [0.934, 0.25, -0.047, 0],
    ]
    u, v = rings(42, 26)
    color = mix(
        "291537", "713863", 0.34 + 0.15 * np.cos(4 * u + v) + 0.18 * np.sin(u * 15) + 0.31 * (1 - v)
    )
    model.add(
        gloss,
        tube(
            rows,
            color,
            26,
            41,
            deform=lambda p, u, v: p * (1 + 0.032 * np.cos(u * 5 + v * 2))[..., None],
        ).ground(),
    )
    model.add(
        leaves,
        tube(
            [
                [-1.021, 0.32, -0.12, 0],
                [-1.014, 0.316, -0.125, 0.031],
                [-0.916, 0.278, -0.111, 0.041],
                [-0.812, 0.24, -0.127, 0.065],
                [-0.738, 0.207, -0.14, 0.129],
                [-0.657, 0.194, -0.159, 0.164],
                [-0.629, 0.19, -0.16, 0],
            ],
            "658033",
            16,
            17,
            deform=lambda p, u, v: p * (1 + 0.065 * np.cos(5 * u))[..., None],
        ),
    )
    for i in range(5):
        model.add(
            leaves,
            tube(
                [
                    [-0.767, 0.093, 0, 0],
                    [-0.69, 0.145, 0, 0.024],
                    [-0.604, 0.163, 0, 0.018],
                    [-0.552, 0.168, 0, 0.014],
                    [-0.464, 0.18, 0.014, 0],
                ],
                "698b39",
                8,
                10,
                aspect=3.4,
            ).transform((0, 0.195, -0.154), (0, i * TAU / 5, 0)),
        )
    model.mark()
    cut = cut_finish("eggplant")
    for i, (x, z) in enumerate([(-0.428, 0.223), (-0.126, 0.302), (0.188, 0.386)]):
        slice_ = section("411d47", 0.5, 30, 0.19, 0.12)
        slice_.transform((x, 0, z), (0.27, 0.143, 0.02 * i), (0.313, 0.241, 0.224)).ground()
        model.add(cut, slice_)
        model.mark()
    apart(model.pieces)
    return 256


VEGETABLES = dict(tomato=tomato, onion=onion, calamansi=calamansi, chili=chili, eggplant=eggplant)
