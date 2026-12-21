"""Pourable grains, crushed nuts and pastes in individual stoneware dishes."""

import numpy as np
from kitchen import vessel
from studio import TAU, Finish, lathe, mix, oval, rings, shade, vec
from texture import Field, maps, rind

# Glaze, light and dark colours, particle half-length / radius, count,
# centre height above rim, display diameter in millimetres.
GRAINS = {
    "salt": ("728f8b", "fffefa", "e0dedc", 0.027, 0.021, 269, 0.277, 62),
    "msg": ("92a19a", "fffcf4", "d6d3cd", 0.062, 0.011, 361, 0.224, 51),
    "annatto": ("f2e2bb", "bf3e11", "681708", 0.067, 0.046, 328, 0.179, 79),
    "peanuts": ("e9ddbc", "efbe71", "ad5d2d", 0.039, 0.024, 274, 0.313, 98),
    "ground_rice": ("7d9b93", "f6e0ad", "c99960", 0.031, 0.022, 219, 0.344, 92),
    "pinipig": ("dae6d3", "ebe0ae", "a58e45", 0.069, 0.034, 318, 0.221, 72),
    "ice": ("81a4a3", "ffffff", "d8e5e9", 0.053, 0.026, 394, 0.498, 114),
}


def grain_finish(kind):
    f = Field(512, 256, seed=18)
    fine = kind in ("ground_rice", "salt", "msg")
    grit = f.grit()
    cloud = f.fbm(10)
    grain = f.noise(145, 87) if fine else f.noise(77, 51)
    fleck = np.abs(f.noise(144, 45)) if kind == "msg" else f.noise(203, 93)
    rough = 0.218 if kind == "ice" else 0.569
    contrast = 0.076 if kind in ("ground_rice", "salt", "ice", "msg") else 0.193
    dark = "93afc0" if kind == "ice" else "797062"
    pigment = mix(dark, "fffefa", 0.817 + contrast * (grain + fleck + 0.3 * cloud) + 0.047 * grit)
    bump = 0.424 * cloud + 0.763 * grain + 0.39 * fleck + 0.32 * grit
    return maps(kind + "_grains", pigment, bump, rough)


def mound(model, material, peak, color, roughness, side_count=43):
    """Loose fill with a slight offset and a rough, continuously closed base."""
    layers = 31 if model.name in PASTES else 16
    profile = [(0, 0.12), (0.57, 0.155), (0.812, 0.327), (0.887, 0.402)]
    for r in np.linspace(0.914, 0, layers):
        profile.append((r, peak - 0.018 - (peak - 0.467) * (r / 0.92) ** 1.777))
    u, v = rings(len(profile), side_count)
    amp = roughness * np.sin(np.pi * v) ** 0.33 * np.clip((v - v[4, 0]) * 9, 0, 1)
    relief = model.random.uniform(-0.82, 0.82, u.shape) + 0.62 * np.sin(u * 5 + v * 13)
    if model.name in ("ube_jam", "tamarind"):
        # The stroke of a spoon leaves a scoop-shaped depression with raised
        # edges. Its position and arc are independent of the vessel wall.
        radius = np.array(profile)[:, 0, None]
        x, z = radius * np.cos(u), radius * np.sin(u)
        track = z - 0.278 * np.sin((x + 0.229) * 3.37)
        scoop = np.exp(-(((track - 0.115) / 0.189) ** 2))
        lip = np.exp(-(((track + 0.163) / 0.09) ** 2))
        relief += (1.938 * lip - 2.377 * scoop) * np.exp(-(((x + 0.073) / 0.652) ** 4))
        relief += 0.148 * np.sin(107 * track) * scoop
    y = np.array(profile)[:, 1, None] + amp * relief
    y[:, -1] = y[:, 0]
    y[-1] = y[-1, 0]
    model.add(material, lathe(profile, color, side_count, lambda p, u, v: vec(p[..., 0], y, p[..., 2])))

    def surface(x, z):
        """Interpolate the two ring heights so loose flakes touch the mound."""
        r = np.hypot(x, z)
        polar = np.arctan2(-z, x) * side_count / TAU % side_count
        radial = (1 - r / 0.914) * (layers - 1)
        i, j = min(int(radial), layers - 2), int(polar) % side_count
        a, b = polar - int(polar), radial - i
        left, right = y[4 + i : 6 + i, j], y[4 + i : 6 + i, j + 1]
        low, high = left * (1 - a) + right * a
        return low * (1 - b) + high * b

    return surface


def grain_bowl(model):
    kind = model.name
    glaze, light, dark, length, radius, count, rise, width = GRAINS[kind]
    vessel(model, glaze)
    rng = model.random
    bed = grain_finish(kind)
    peak = rise + 0.533
    surface = mound(
        model, bed, peak, mix(dark, light, 0.879), 0.053 if kind == "ice" else min(0.043, radius)
    )
    rough = {"ice": 0.188, "salt": 0.308, "msg": 0.233, "pinipig": 0.52}.get(kind, 0.464)
    grains = Finish(kind + "_pieces", rough)
    for i in range(count):
        a = i * 2.39996323 + rng.uniform(-0.046, 0.046)
        r = np.sqrt((i + 0.5) / count) * 0.861
        x, z = r * np.cos(a), r * np.sin(a)
        size = rng.uniform(0.493, 1.343)
        y = surface(x, z) + rng.uniform(-0.086, 0.517) * radius * size
        tint = mix(dark, light, rng.random() ** 0.694)
        yaw = rng.uniform(0, TAU)
        slope = 0.9 * r * (np.sin(yaw + a) - np.cos(yaw + a)) * 0.4
        angles = (yaw, rng.uniform(-0.32, 0.32), slope - np.pi / 2 + rng.uniform(-0.28, 0.28))
        w = radius * size
        half = length * size
        if kind == "msg":
            # Fine, translucent-looking rectangular crystals.
            part = lathe([(0, -half), (w, -0.93 * half), (w, 0.84 * half), (0, half)], tint, 4)
        elif kind in ("ice", "salt", "peanuts"):
            # Broken facets with uneven corners, independent orientation.
            corners = rng.uniform(0.39, 1.37, (4, 6))
            part = lathe(
                [(0, -half), (w, -0.68 * half), (w, 0.71 * half), (0, half)],
                tint,
                5,
                lambda p, u, v: p * corners[..., None],
            )
        elif kind == "annatto":
            corners = rng.uniform(0.77, 1.26, (5, 6))
            u, v = rings(5, 5)
            tone = shade(tint, 0.95 + 0.144 * np.cos(2 * u + v * 0.87))
            part = oval(
                (0, 0, 0), (w, half, w), tone, 5, 4, deform=lambda p, u, v: p * corners[..., None]
            )
        else:
            part = oval(
                (0, 0, 0),
                (w * 0.59, half, w),
                tint,
                5,
                3,
                deform=lambda p, u, v: vec(p[..., 0] + 0.33 * np.cos(3 * v), p[..., 1], p[..., 2]),
            )
        model.add(grains, part.transform((x, y, z), angles))
    if kind == "peanuts":
        kernel = rind("split_peanut", 0.444, 0.86)
        for i in range(11):
            a, r = i * 2.399963, np.sqrt((i + 0.5) / 11) * 0.767
            y = surface(r * np.cos(a), r * np.sin(a))
            model.add(
                kernel,
                oval(
                    (r * np.cos(a), y, r * np.sin(a)),
                    (0.053, 0.028, 0.041),
                    shade("f4c376", rng.uniform(0.86, 1.045)),
                    10,
                    6,
                    (a, 0.159, 0.21),
                    deform=lambda p, u, v: vec(
                        p[..., 0], p[..., 1] - 0.114 * np.cos(5 * p[..., 0]), p[..., 2]
                    ),
                ),
            )
    return width


PASTES = {
    "tamarind": ("e8dac3", "32100a", "91351a", 0.271, 0.272),
    "bagoong": ("d3d7c1", "641d28", "b85044", 0.263, 0.157),
    "ube_jam": ("eee1c8", "491453", "903b83", 0.316, 0.261),
}


def paste(model):
    kind = model.name
    glaze, dark, light, rough, rise = PASTES[kind]
    vessel(model, glaze)
    f = Field(384, 256, seed=41)
    pulp = f.fbm(17)
    streaks = f.noise(102, 24)
    coarse = kind != "ube_jam"
    pigment = mix(dark, light, 0.397 + 0.158 * pulp + 0.067 * streaks + 0.087 * f.grit())
    finish = maps(
        kind + "_paste",
        pigment,
        (0.873 * pulp + 0.327 * streaks) * (0.81 if coarse else 0.39),
        rough + 0.062 * pulp,
    )
    peak = 0.548 + rise
    surface = mound(model, finish, peak, "fffefe", 0.069 if coarse else 0.037, 55)
    rng = model.random
    if coarse:
        flecks = Finish(kind + "_flecks", rough)
        for i in range(164):
            r = np.sqrt((i + 0.5) / 164) * 0.862
            a = i * 2.39996
            x, z = r * np.cos(a), r * np.sin(a)
            y = surface(x, z) + rng.uniform(-0.014, 0.004)
            radius = rng.uniform(0.016, 0.044)
            tint = mix(dark, light, rng.uniform(0.122, 0.963))
            if kind == "bagoong" and i % 4 == 0:
                tint = mix(tint, "faaf8f", 0.46)
            model.add(
                flecks,
                oval(
                    (x, y, z),
                    (radius * 1.516, radius * 0.612, radius * 0.832),
                    tint,
                    6,
                    3,
                    (a, a, 0.139),
                    deform=lambda p, u, v: vec(p[..., 0], p[..., 1] + 0.54 * np.cos(u * 3), p[..., 2]),
                ),
            )
    return 69


SEASONINGS = {**dict.fromkeys(GRAINS, grain_bowl), **dict.fromkeys(PASTES, paste)}
