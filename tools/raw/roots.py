"""Carrot, ginger, gabi and horseradish. Scars, bark and growth rings."""

import numpy as np
from carve import carve
from layout import apart
from produce import cut_finish, section
from sculpts import CORM, RHIZOME
from studio import TAU, Finish, mix, oval, rings, shade, tube
from texture import Field, fibre, maps


def root_skin(root):
    f = Field(384, 384, seed=2)
    cloud, grit = f.fbm(5), f.grit()
    flow = f.y + (0.019 if root == "taro" else 0.007) * cloud
    rings_ = np.exp(-((np.sin(flow * 13 * np.pi) / 0.271) ** 2)) * np.clip(0.58 + 0.35 * f.fbm(7), 0, 1)
    cracks = np.clip(f.noise(9, 115, y=flow) - 1.16, 0, 1)
    fine = f.noise(93, 12)
    bark = root == "taro"
    if bark:
        strips = np.clip(f.noise(32, 11) + 0.2, 0, 1)
        pigment = mix(
            "83502b",
            "f9d898",
            0.46 + 0.176 * cloud + 0.157 * strips - 0.22 * rings_ - 0.31 * cracks + 0.107 * fine,
        )
        height = 0.6 * cloud + 0.14 * grit + 0.82 * strips + 0.36 * fine - 0.82 * rings_ - 0.8 * cracks
    else:
        raw = root == "horseradish"
        dark = "b79771" if raw else "9c6639" if root == "ginger" else "c34d18"
        light = "ffffed" if raw else "f8cd80" if root == "ginger" else "ff9a39"
        pigment = mix(
            dark,
            light,
            0.64 + 0.104 * cloud + 0.046 * fine - 0.13 * rings_ - 0.61 * cracks + 0.07 * grit,
        )
        height = 0.26 * cloud + 0.04 * grit + 0.06 * fine - 0.32 * rings_ - 0.86 * cracks
    return maps(root + "_skin", pigment, height, 0.62 if bark else 0.455)


def rounds(model, color, pieces, size, depth=0.42, ovality=1):
    """Slices beside the root they were cut from, each lying flat with room around it."""
    model.mark()
    cut = cut_finish(model.name)
    for x, z, tilt in pieces:
        scale = size * model.random.uniform(0.919, 1.027)
        piece = section(color, depth, 26, 0.33, 0.03)
        piece.transform((x, 0, z), (0.128, 0.196, 0.2 * tilt), (scale, scale, scale * ovality)).ground()
        model.add(cut, piece)
        model.mark()
    apart(model.pieces)


def carrot(model):
    root = root_skin("carrot")
    leaves = fibre("carrot_top", 0.55)
    path = [
        [-0.967, 0.186, -0.1, 0],
        [-0.946, 0.207, -0.09, 0.116],
        [-0.893, 0.219, -0.094, 0.184],
        [-0.792, 0.223, -0.112, 0.221],
        [-0.571, 0.213, -0.146, 0.205],
        [-0.24, 0.196, -0.156, 0.187],
        [0.014, 0.166, -0.168, 0.161],
        [0.246, 0.143, -0.176, 0.138],
        [0.517, 0.117, -0.199, 0.109],
        [0.759, 0.084, -0.218, 0.072],
        [0.916, 0.066, -0.261, 0.032],
        [0.982, 0.054, -0.292, 0],
    ]
    u, v = rings(42, 31)
    tone = mix("b68739", "ffab52", np.clip(v * 7, 0, 1))
    tone = shade(tone, 0.97 + 0.029 * np.sin(8 * u + 3 * v) + 0.032 * np.cos(13 * u))
    model.add(
        root,
        tube(
            path,
            tone,
            31,
            41,
            deform=lambda p, u, v: (
                p * (1 + 0.037 * np.sin(6 * u + v) + 0.018 * np.cos(u * 9 + v * 25))[..., None]
            ),
        ).ground(),
    )
    for i in range(5):
        angle = i * TAU / 5
        model.add(
            leaves,
            tube(
                [
                    [-0.927, 0, 0, 0],
                    [-0.956, 0.017, 0, 0.033],
                    [-1.028, 0.044, 0.009, 0.022],
                    [-1.078, 0.066, 0.017, 0],
                ],
                "6c802c",
                7,
                8,
            ).transform((0, 0.223, -0.1), (0, angle, 0)),
        )
    rounds(
        model,
        "fd7823",
        [(-0.28, 0.287, -0.01), (0.011, 0.328, 0.27), (0.242, 0.352, 0.42), (0.515, 0.293, 0.31)],
        0.19,
    )
    return 219


def horseradish(model):
    root = root_skin("horseradish")
    petiole = fibre("woody_fibre", 0.63)
    controls = [
        [-0.944, 0.225, -0.198, 0],
        [-0.935, 0.216, -0.204, 0.118],
        [-0.864, 0.212, -0.19, 0.182],
        [-0.684, 0.19, -0.142, 0.172],
        [-0.47, 0.199, -0.111, 0.151],
        [-0.28, 0.185, -0.143, 0.155],
        [-0.071, 0.173, -0.203, 0.137],
        [0.127, 0.146, -0.251, 0.128],
        [0.247, 0.098, -0.266, 0.102],
        [0.51, 0.077, -0.25, 0.07],
        [0.713, 0.048, -0.153, 0.044],
        [0.873, 0.044, -0.131, 0.024],
        [1.004, 0.03, -0.146, 0],
    ]
    model.add(
        root,
        tube(
            controls,
            "fbefd8",
            27,
            43,
            deform=lambda p, u, v: (
                p * (1 + 0.06 * np.cos(3 * u + 2 * v) + 0.047 * np.sin(37 * v + u * 3))[..., None]
            ),
        ).ground(),
    )
    for path in (
        [
            [-0.32, 0.136, -0.105, 0],
            [-0.118, 0.144, -0.067, 0.054],
            [0.145, 0.072, 0.001, 0.033],
            [0.273, 0.021, 0.033, 0.016],
            [0.393, 0.022, 0.116, 0],
        ],
        [
            [-0.67, 0.153, -0.036, 0],
            [-0.531, 0.188, 0.036, 0.041],
            [-0.392, 0.14, 0.094, 0.034],
            [-0.239, 0.099, 0.091, 0.022],
            [-0.083, 0.023, 0.126, 0],
        ],
    ):
        model.add(root, tube(path, "c9ad83", 9, 14))
    for i in range(5):
        model.add(
            petiole,
            tube(
                [
                    [-0.901, 0, 0.012, 0],
                    [-0.945, 0.028, 0.012, 0.034],
                    [-1.01, 0.097, 0.026, 0.031],
                    [-1.033, 0.115, 0.031, 0],
                ],
                "98a153",
                8,
                6,
            ).transform((0, 0.211, -0.194), (0, 1.265 * i, 0)),
        )
    rounds(
        model,
        "caa77e",
        [(0.127, 0.31, 0.04), (0.35, 0.336, 0.154), (0.562, 0.295, 0.34), (0.748, 0.256, 0.43)],
        0.172,
    )
    return 229


def taro(model):
    bark, pieces = Finish("taro_skin", 0.8), []
    hair = fibre("taro_fibre", 0.73)
    for x, z, scale, yaw in [(-0.337, -0.016, 1, 0.187), (0.313, -0.386, 0.728, -0.084)]:
        u, v = rings(33, 31)
        tone = shade(
            "b48761",
            0.87 + 0.114 * np.sin(v * 42 + 0.791 * np.cos(4 * u)) + 0.082 * np.cos(u * 12 + v * 11),
        )
        corm = oval(
            (0, 0, 0),
            (0.411, 0.615, 0.388),
            tone,
            31,
            32,
            deform=lambda p, u, v: (
                p
                * (
                    1
                    + 0.055 * np.cos(u * 7 + v * 8)
                    + 0.018 * np.sin(v * 64 + u * 3)
                    + 0.135 * (0.37 - v)
                )[..., None]
            ),
        )
        corm.transform((x, 0, z), (yaw, 0.03, -1.448), scale).ground()
        pieces.append([corm])
        for _ in range(23):
            idx = model.random.integers(len(corm.points))
            origin = corm.points[idx]
            if origin[1] < 0.23:
                continue
            strand = tube(
                [
                    [-0.016, -0.022, 0.005, 0],
                    [0, 0, 0, 0.004],
                    [0.044, 0.028, -0.035, 0.003],
                    [0.104, 0.023, -0.059, 0],
                ],
                "8f6745",
                4,
                5,
            ).transform(origin, (model.random.uniform(0, TAU), 0, 0))
            pieces[-1].append(strand)
    for i, (x, z) in enumerate([(0.265, 0.293), (0.543, 0.19)]):
        chunk = section("d9be98", 0.76, 31, 0.53, 0.067)
        chunk.transform((x, 0, z), (0.061, 0.45 - 0.17 * i, 0.05 * i), (0.313, 0.328, 0.309))
        pieces.append([chunk.ground()])
    apart(pieces)
    model.add(*carve(bark, [corm for corm, *_ in pieces[:2]], CORM))
    model.add(hair, *(strand for _, *strands in pieces[:2] for strand in strands))
    model.add(cut_finish("taro"), *(chunk for (chunk,) in pieces[2:]))
    return 205


def ginger(model):
    skin = Finish("ginger_skin", 0.6)
    branches = [
        [
            [-0.852, 0.13, -0.04, 0],
            [-0.78, 0.175, -0.047, 0.126],
            [-0.643, 0.193, -0.087, 0.176],
            [-0.521, 0.171, -0.121, 0.15],
            [-0.34, 0.168, -0.137, 0.171],
            [-0.213, 0.169, -0.16, 0.151],
            [0.028, 0.201, -0.19, 0.195],
            [0.217, 0.188, -0.181, 0.164],
            [0.348, 0.172, -0.156, 0.181],
            [0.551, 0.166, -0.139, 0.142],
            [0.702, 0.179, -0.108, 0.124],
            [0.741, 0.18, -0.111, 0],
        ],
        [
            [-0.553, 0.122, -0.107, 0],
            [-0.51, 0.218, -0.235, 0.128],
            [-0.483, 0.245, -0.321, 0.128],
            [-0.514, 0.262, -0.484, 0.128],
            [-0.594, 0.266, -0.595, 0.106],
            [-0.647, 0.271, -0.663, 0],
        ],
        [
            [0.156, 0.145, -0.172, 0],
            [0.176, 0.222, -0.254, 0.144],
            [0.182, 0.279, -0.398, 0.164],
            [0.22, 0.306, -0.549, 0.135],
            [0.363, 0.317, -0.712, 0.116],
            [0.451, 0.303, -0.732, 0],
        ],
        [
            [0.342, 0.14, -0.132, 0],
            [0.405, 0.156, -0.017, 0.135],
            [0.449, 0.167, 0.123, 0.15],
            [0.528, 0.187, 0.228, 0.121],
            [0.705, 0.189, 0.299, 0.1],
            [0.759, 0.21, 0.338, 0],
        ],
        [
            [-0.174, 0.155, -0.167, 0],
            [-0.161, 0.24, -0.088, 0.117],
            [-0.156, 0.319, 0.057, 0.134],
            [-0.23, 0.415, 0.154, 0.121],
            [-0.252, 0.458, 0.198, 0],
        ],
    ]
    knobs = []
    for branch in branches:
        count = 27 if len(branch) > 7 else 17
        u, v = rings(count + 1, 19)
        tone = shade("e9cb96", 0.947 + 0.059 * np.cos(34 * v + 1.23 * np.sin(3 * u)))
        ribs = (1 + 0.046 * np.sin(4 * u + v * 11) + 0.044 * np.cos(34 * v + np.sin(3 * u)))[..., None]
        knobs.append(tube(branch, tone, 19, count, deform=lambda p, u, v, ribs=ribs: p * ribs))
    for center, scale in [
        ((-0.688, 0.269, -0.58), 0.105),
        ((0.291, 0.386, -0.468), 0.116),
        ((0.593, 0.261, -0.127), 0.069),
        ((-0.353, 0.409, 0.127), 0.079),
    ]:
        knobs.append(oval(center, (scale, scale * 1.17, scale * 0.82), "e6bf83", 12, 7))
    model.add(*carve(skin, knobs, RHIZOME))
    rounds(
        model,
        "b58452",
        [(-0.398, 0.383, -0.051), (-0.172, 0.481, 0.27), (0.08, 0.478, 0.27)],
        0.173,
        0.305,
        0.827,
    )
    return 163


ROOTS = dict(carrot=carrot, horseradish=horseradish, taro=taro, ginger=ginger)
