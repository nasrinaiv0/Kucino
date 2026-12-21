"""Closed blades with asymmetric vein patterns and curling edges."""

import numpy as np
from studio import TAU, grid, mix, rings, shade, tube, vec
from texture import Field, maps


def leaf_material(kind="bay"):
    f = Field(384, 512, seed=38)
    x = np.sin(TAU * f.x)
    y = f.y
    cloud = f.fbm(6)
    # Curved secondary veins meet the midrib at alternating nodes.
    reach = y - np.abs(x) * (0.078 + 0.064 * y) - 0.064 * x * x + 0.034 * x + 0.003 * cloud
    side = np.abs(np.sin(reach * 10 * np.pi))
    veins = np.exp(-((side / 0.12) ** 2)) * np.clip(1.04 - x * x, 0, 1)
    fine = np.exp(-((np.sin(reach * 39 * np.pi + 0.23 * cloud) / 0.21) ** 2)) * 0.41
    main = np.exp(-((x / (0.053 - 0.036 * y)) ** 2))
    edge = np.clip(np.abs(x) ** 18 + y**25, 0, 1)
    color = mix("a39347", "ffee99", 0.31 + 0.096 * cloud + 0.21 * edge)
    if kind != "bay":
        color = mix("718b4c", "f1ffc7", 0.61 + 0.12 * cloud)
        if kind == "cabbage":
            main = np.exp(-((x / (0.045 + 0.28 * (1 - y) ** 2)) ** 2))
            veins = np.exp(-((side / 0.191) ** 2)) * np.clip(1.28 - x * x, 0, 1)
            color = mix("69864c", "ffffd7", 0.718 + 0.156 * cloud + 0.154 * veins)
        else:
            color = mix(color, "61813a", 0.218 * np.exp(-np.abs(cloud) * 4))
    color = mix(color, "fff8c2", 0.85 * main + 0.52 * veins + 0.22 * fine)
    grit = f.grit()
    color = shade(color, 1 + 0.04 * grit)
    return maps(
        kind + "_veins",
        color,
        0.39 * cloud + 0.75 * veins + 1.16 * main + 0.22 * fine + 0.06 * grit,
        0.54 if kind == "bay" else 0.37,
    )


def blade(length, width, color, phase, *, kind="bay", shape=1, count=40, sides=28):
    """A continuous, closed lamina with rolling margins and a curved midrib."""
    u, v = rings(count + 1, sides)
    span = np.sin(u)
    edge = np.abs(span) ** 2
    w = np.maximum(0, np.sin(np.pi * v)) ** (0.76 * shape)
    if kind == "kangkong":
        w = np.maximum(0, np.sin(np.pi * v)) ** 0.88 * (0.741 + 0.617 * (1 - v) ** 4)
        w += 0.348 * np.exp(-(((v - 0.174) / 0.138) ** 2)) * np.sin(np.pi * v) ** 0.56
    margin = 1 + edge * (0.048 * np.cos(28 * v + 3 * span + phase) + 0.022 * np.sin(63 * v + 5 * span))
    z = width * w * margin * span
    thickness = (0.005 * w + 0.005) * np.cos(u)
    fold = 0.088 * np.sin(5 * v + phase) * v + 0.03 * np.sin(v * 11 + phase)
    curl = width * w * (0.25 * np.abs(span) + 0.38 * span * np.sin(v * 5 + phase))
    curl += (
        width
        * w**0.5
        * edge
        * (0.089 * np.cos(28 * v + span * 5 + phase) + 0.039 * np.sin(41 * v + phase))
    )
    y = thickness + fold + curl
    z += 0.12 * width * np.sin(v * 6 + phase)
    x = length * (v - 0.5) + 0.07 * width * edge * w * np.sin(v * 8)
    if kind == "kangkong":
        x -= 1.42 * width * w * edge * (1 - v) ** 4
    tint = shade(color, 0.965 + 0.06 * np.cos(11 * v + phase) + 0.06 * np.sin(3 * u + 5 * v + phase))
    body = grid(vec(x, y, z), tint, (u / TAU, v))
    stem = []
    for t in [-0.115, -0.105, -0.044, 0, 0.05, 0.146, 0.216, 0.331, 0.465, 0.58, 0.696, 0.783, 0.837]:
        t0 = max(t, 0)
        y0 = 0.088 * np.sin(5 * t0 + phase) * t0 + 0.03 * np.sin(t0 * 11 + phase)
        z0 = 0.12 * width * np.sin(t0 * 6 + phase)
        stem.append(
            (
                length * (t - 0.5),
                y0 + 0.005 - 0.23 * t if t < 0 else y0 + 0.005,
                z0 + t * 0.13 if t < 0 else z0,
                0.0132 * (1 - t),
            )
        )
    petiole = tube(stem, "e0bc6a" if kind == "bay" else "bed05b", 7, 21)
    return body, petiole
