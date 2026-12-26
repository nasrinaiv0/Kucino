"""Thrown and trimmed stoneware and its contents."""

import numpy as np
from studio import TAU, Finish, lathe, mix, oval, rgb, vec
from texture import Field, ceramic, maps

LIP = 0.53
FILL = 0.451
INSIDE = 0.918


def vessel(model, glaze="f1ebdc", spout=0, foot="a3754d"):
    # A low foot, gently faceted wall, rolled edge and fine slip lines.
    rows = np.array(
        [
            [0, 0.033],
            [0.35, 0.033],
            [0.39, 0.026],
            [0.395, 0.009],
            [0.408, 0],
            [0.443, 0],
            [0.451, 0.008],
            [0.454, 0.047],
            [0.485, 0.059],
            [0.541, 0.074],
            [0.645, 0.115],
            [0.756, 0.177],
            [0.85, 0.245],
            [0.928, 0.343],
            [0.975, 0.425],
            [0.986, 0.46],
            [0.992, 0.48],
            [0.999, 0.507],
            [1.0, 0.518],
            [0.996, 0.526],
            [0.986, LIP],
            [0.971, LIP],
            [0.964, 0.526],
            [0.956, 0.517],
            [0.952, 0.49],
            [0.941, 0.452],
            [0.91, 0.39],
            [0.865, 0.323],
            [0.781, 0.243],
            [0.65, 0.166],
            [0.467, 0.116],
            [0.29, 0.104],
            [0, 0.102],
        ]
    )
    colors = np.broadcast_to(rgb(glaze), (len(rows), 1, 3)).copy()
    colors[3:7] = rgb(foot)
    colors[7:9] *= 0.89
    colors[17:21] = mix(foot, glaze, 0.16)
    colors[21] = mix(foot, glaze, 0.54)
    colors[22:] = mix(glaze, "fffdf6", 0.79)
    colors[26:] *= 0.88

    def profile(p, u, v):
        flutes = 0.0038 * np.cos(u * 32) * np.sin(np.clip((v - 0.25) * 4, 0, 1) * np.pi)
        neck = (
            spout
            * np.exp(-(((np.cos(u) + 1) * 34) ** 1.08))
            * np.clip((p[..., 1] - 0.3) / 0.24, 0, 1) ** 2
        )
        scale = 1 + flutes + 0.0017 * np.sin(u * 7 + 1) * v + 0.0025 * np.sin(3 * u)
        return vec(p[..., 0] * scale - 0.2 * neck, p[..., 1] + 0.056 * neck, p[..., 2] * scale)

    model.add(ceramic(), lathe(rows, colors, 52, profile))


def liquid(model, color, edge, *, bubbles=0, oil=False, level=FILL, rough=0.115, opacity=1):
    """Dark depth falloff to translucent rim, meniscus and a few trapped bubbles."""
    rng = model.random
    radius = INSIDE + 0.55 * (level - FILL) + 0.022
    section = np.array(
        [
            [0, level - 0.055],
            [radius * 0.92, level - 0.055],
            [radius, level - 0.011],
            [radius + 0.003, level + 0.012],
            [radius - 0.011, level + 0.004],
            [radius - 0.035, level + 0.0006],
            [radius - 0.078, level],
            [radius - 0.128, level],
            [radius * 0.752, level],
            [radius * 0.64, level],
            [radius * 0.32, level],
            [0, level],
        ]
    )
    tint = mix(
        color, edge, np.array([0, 0.7, 0.6, 1.0, 0.88, 0.61, 0.35, 0.23, 0.15, 0.09, 0.03, 0])[:, None]
    )
    # A broad, almost still surface catches moving highlights from the environment.
    # The thin rim has a glossier, more pronounced contact angle against china.
    if model.name in LIQUIDS:
        f = Field(256, 128, seed=29)
        r = np.interp(f.y, np.linspace(0, 1, len(section)), section[:, 0])
        m = np.clip((r - 0.25) * 1.5, 0, 1)
        wave = 5.3 * np.sin(r * 38 + 1.18 * np.sin(f.x * TAU * 4))
        wave *= np.exp(-((np.sin(TAU * f.x - 1.1) / 0.47) ** 2)) * m**3
        ripple = 0.22 * f.fbm(4, 4, 0.43) * m + 0.132 * wave
        caustic = np.exp(-((np.sin(r * 28 + np.cos(f.x * TAU * 3) + ripple) / 0.49) ** 2))
        haze = model.name in ("rice_wash", "stock", "vinegar")
        base = 0.946 + (caustic * 0.046 - 0.023) * m + (0.026 if haze else 0.008) * f.fbm(6, 4) * m
        finish = maps("liquid", vec(base, base, base) * 255, ripple, rough)
        finish.opacity = opacity
    else:
        finish = Finish("liquid", rough, opacity=opacity)
    foam = Finish("bubbles", 0.13)

    def surface(p, u, v):
        r = np.hypot(p[..., 0], p[..., 2])
        p[..., 1] += np.maximum(0, r - 0.18) * (
            0.002 * np.sin(3 * u + r * 12) + 0.001 * np.sin(7 * u - r * 16)
        )
        lobes = np.exp(-(((u - 1.2) / 0.58) ** 2)) + 0.72 * np.exp(-(((u - 3.7) / 0.44) ** 2))
        p[..., 1] += 0.014 * lobes * np.sin(31 * r - 2 * u) * np.clip((r - 0.6) * 3.5, 0, 1)
        p[..., 1] += 0.004 * np.sin(7 * u + r * 12) * np.clip((r - 0.67) * 5, 0, 1)
        return p

    model.add(finish, lathe(section, tint, 64, surface))
    centers = []
    for i in range(bubbles):
        a = rng.normal(0.1, 0.12) if i % 3 else rng.normal(3.76, 0.15)
        r = rng.uniform(0.775, 0.87)
        size = min(rng.lognormal(-3.98, 0.48), 0.038)
        x, z = r * np.cos(a), -r * np.sin(a)
        if any((cx - x) ** 2 + (cz - z) ** 2 < (s + size + 0.003) ** 2 for cx, cz, s in centers):
            continue
        centers.append((x, z, size))
        colors = mix(color, edge, np.array([0.22, 0.44, 0.75, 0.25, 0.04])[:, None])
        model.add(foam, oval((x, level + 0.001, z), (size, size * 0.48, size), colors, 8, 4))
    if oil:
        film = Finish("fat", 0.085)
        for _ in range(30):
            x, z = rng.uniform(-0.63, 0.63, 2)
            size = min(0.116, rng.exponential(0.043))
            if size < 0.009 or np.hypot(x, z) > 0.68:
                continue
            model.add(film, oval((x, level, z), (size, 0.003, size), edge, 11, 3))


LIQUIDS = {
    # name, centre, meniscus, glaze, spout depth, bubble count, opacity
    "soy": ("220b08", "c65412", "f8f1df", 0, 28, 1),
    "vinegar": ("d0ac6f", "fff2cd", "6b8b84", 0.95, 11, 0.63),
    "olive_oil": ("a18f0c", "efe263", "657c52", 0.75, 6, 0.907),
    "oil": ("e79f03", "fff170", "f3ebda", 1, 5, 0.84),
    "fish_sauce": ("7a2507", "ffae3c", "edead8", 0.5, 16, 0.912),
    "stock": ("bc7734", "ffdc72", "e7e0ce", 0, 9, 0.821),
    "water": ("98bcc5", "f7fbff", "86a7a5", 0.95, 12, 0.37),
    "rice_wash": ("dedac2", "f9f1dd", "6a9690", 0.9, 16, 0.865),
    "milk": ("fbf3e2", "fffdf6", "93a6a2", 1, 22, 1),
}


def pour(model):
    color, edge, glaze, spout, bubbles, opacity = LIQUIDS[model.name]
    vessel(model, glaze, spout)
    liquid(model, color, edge, bubbles=bubbles, oil=model.name == "stock", opacity=opacity)
    return 92 if model.name in ("soy", "oil", "vinegar", "fish_sauce", "olive_oil") else 126
