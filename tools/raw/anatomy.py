"""Cut faces drawn from what is inside the fruit: walls, chambers, gel, seeds.

A face is a thin closed lid over the fruit. Its picture is laid flat across it, so
detail stays sharp from the middle to the rim, and one function describes both the
picture and the relief.
"""

import numpy as np
from studio import TAU, Finish, grid, mix, oval, shade, vec
from texture import Field, maps


def smooth(value, start, end):
    t = np.clip((value - start) / (end - start), 0, 1)
    return t * t * (3 - 2 * t)


def join(*fields, soft=0.05):
    """The largest of several fields, with rounded corners where they meet."""
    return soft * np.log(sum(np.exp(np.clip(f / soft, -40, 40)) for f in fields))


def canvas(size=512, seed=0):
    """Pixels of a flat picture, with x to the right and z towards the viewer."""
    field = Field(size, seed=seed)
    return field, field.x * 2 - 1, field.y * 2 - 1


def flat(name, albedo, height, rough):
    # The picture's second axis runs away from the viewer, opposite to z.
    return maps(name, albedo[::-1], height[::-1], rough[::-1] if np.ndim(rough) else rough)


def lid(outline, relief, rows=26, sides=64, under=0.03, tone="ffffff"):
    """A closed lid. The outline maps (angle, share) to x and z, relief gives its height."""
    turn, _ = np.meshgrid(np.linspace(0, TAU, sides + 1), np.arange(rows + 2))
    # Rings crowd towards the rim, where the edge rounds over.
    share = np.concatenate([[0, 0.985], np.sin(np.linspace(1, 0, rows) * np.pi / 2) ** 0.9])
    share = np.broadcast_to(share[:, None], turn.shape)
    x, z = outline(turn, share)
    top = relief(x, z) - 0.02 * smooth(share, 0.955, 1.0) ** 2
    # The underside follows the top, so a thin lid never pokes through the skin.
    low = relief(x, z) - under
    y = np.where(np.arange(rows + 2)[:, None] < 2, low, top)
    points = vec(x, y, z)
    return grid(points, tone, (0.5 + 0.5 * x, 0.5 - 0.5 * z))


# Tomato: a wall, a pale core and walls between chambers that are filled with gel.
WALLS = np.array([0.42, 2.38, 4.71])


def tomato_flesh(x, z):
    """Positive in flesh, negative in gel, close to zero at the edge between them."""
    a = np.arctan2(z, x)
    r = np.hypot(x, z)
    wander = 0.018 * np.sin(5 * a + 1.3) + 0.013 * np.sin(9 * a - 0.7) + 0.008 * np.sin(17 * a)
    wall = r - 0.79 - wander
    core = 0.215 + 0.03 * np.cos(3 * a + 0.8) + wander - r
    parts = [wall, core]
    for i, at in enumerate(WALLS):
        along = r * np.cos(a - at)
        bend = 0.05 * np.sin(along * 5 + i * 2.1)
        thick = 0.034 + 0.008 * i + 0.05 * smooth(r, 0.55, 0.8)
        parts.append(np.where(along > 0, thick - np.abs(r * np.sin(a - at) + bend), -0.3))
        # Seeds hang from a soft swelling on the core, in the middle of each chamber.
        mid = at + (WALLS[(i + 1) % 3] - at) % TAU / 2
        away = np.hypot((x - 0.3 * np.cos(mid)) / 1.15, (z - 0.3 * np.sin(mid)) / 1.15)
        parts.append(0.135 + wander - away)
    return join(*parts, soft=0.022)


def tomato_height(x, z):
    flesh = tomato_flesh(x, z)
    # Gel sits a little below the knife's cut and swells in the middle.
    return -0.05 * smooth(-flesh, -0.012, 0.05) + 0.035 * smooth(-flesh, 0.03, 0.2)


def tomato_face():
    f, x, z = canvas(seed=11)
    a, r = np.arctan2(z, x), np.hypot(x, z)
    cloud, fine, grit = f.fbm(5, 5), f.fbm(38, 3), f.grit()
    flesh = tomato_flesh(x, z) + 0.004 * cloud
    solid = smooth(flesh, -0.014, 0.014)
    # Pale strands run through the wall from core to skin.
    streak = np.sin(a * 46 + 2.4 * cloud) * 0.5 + np.sin(a * 83 - 1.7 * cloud) * 0.3
    strands = smooth(streak, 0.35, 0.8) * smooth(r, 0.76, 0.84) * (1 - smooth(r, 0.93, 0.97))
    meat = mix("e2553a", "ef7d5c", 0.45 + 0.12 * cloud + 0.1 * fine)
    meat = mix(meat, "f2a582", 0.5 * strands)
    meat = mix(meat, "f3b596", (1 - smooth(r, 0.06, 0.33)) * (0.75 + 0.16 * fine))
    meat = mix(meat, "f8dcc0", (1 - smooth(r, 0.0, 0.11)) * 0.7)
    meat = mix(meat, "c02a17", smooth(r, 0.925, 0.985))
    # Gel is deep red against the wall and turns amber round the seeds.
    deep = smooth(-flesh, 0.0, 0.16)
    gel = mix("a51f10", "c9501f", deep * 0.8 + 0.1 * cloud)
    gel = mix(gel, "d98a3a", smooth(deep, 0.5, 1) * smooth(fine, -0.3, 1.2) * 0.55)
    edge = np.exp(-((flesh / 0.012) ** 2))
    albedo = shade(mix(gel, meat, solid), 1 - 0.13 * edge + 0.012 * grit)
    height = 0.5 * cloud + (0.55 * fine + 0.12 * grit) * solid + 0.35 * strands
    return flat("tomato_flesh", albedo, height, 0.13 + 0.2 * solid + 0.03 * fine)


def scatter(rng, inside, count, gap, box=1.0):
    """Places inside a region that keep their distance, tried until enough fit."""
    found = []
    for _ in range(20000):
        x, z = rng.uniform(-box, box, 2)
        if inside(x, z) and all((x - p) ** 2 + (z - q) ** 2 > gap**2 for p, q in found):
            found.append((x, z))
            if len(found) == count:
                break
    return np.array(found)


def seed_shape(p, u, v):
    """Flat, blunt at one end and drawn to a point at the other."""
    t = p[..., 0]
    return vec(p[..., 0], p[..., 1] * (1 - 0.35 * t), p[..., 2] * (0.86 - 0.4 * t - 0.14 * t * t))


def tomato_seeds(rng):
    places = scatter(rng, lambda x, z: -0.2 < tomato_flesh(x, z) < -0.022 and np.hypot(x, z) < 0.74, 34, 0.088)
    seeds = []
    for x, z in places:
        y = tomato_height(x, z)
        # Points face the core they grew from.
        turn = np.arctan2(z, -x) + rng.normal(0, 0.45)
        size = rng.uniform(0.86, 1.12)
        tone = mix("e3b877", "f4dfae", rng.uniform(0, 1))
        seeds.append(
            oval(
                (x, y + 0.003, z),
                (0.048 * size, 0.013, 0.031 * size),
                tone,
                10,
                6,
                (turn, rng.normal(0, 0.12), rng.normal(0, 0.12)),
                deform=seed_shape,
            )
        )
    return seeds


# Green papaya: pale firm flesh round a hollow lined with rows of soft white seeds.
def papaya_hollow(x, z):
    """Share of the way across the hollow: 0 in its middle, 1 at its lip."""
    a = np.arctan2(z / 0.5, x)
    lip = 0.6 + 0.03 * np.cos(5 * a + 0.6) + 0.018 * np.sin(3 * a)
    return np.hypot(x + 0.01, z / (0.485 + 0.07 * x)) / lip


def papaya_height(x, z):
    h = papaya_hollow(x, z)
    bowl = -0.2 * (1 - np.clip(h, 0, 1.0) ** 2.6)
    return bowl - 0.012 * np.exp(-(((h - 1) / 0.05) ** 2))


def papaya_face():
    f, x, z = canvas(seed=23)
    cloud, fine, grit = f.fbm(5, 5), f.fbm(42, 3), f.grit()
    h = papaya_hollow(x, z) + 0.008 * cloud
    rim = np.hypot(x, z / (0.485 + 0.07 * x))
    flesh = mix("e0e8b8", "eef1d0", 0.5 + 0.1 * cloud + 0.08 * fine)
    # Greener under the skin, with a ring of fine vessels just inside it.
    flesh = mix(flesh, "a9c878", smooth(rim, 0.84, 0.99) * 0.85)
    a = np.arctan2(z / 0.5, x)
    vessels = smooth(np.sin(a * 58 + 3 * cloud), 0.72, 0.98) * np.exp(-(((rim - 0.86) / 0.025) ** 2))
    flesh = mix(flesh, "c3d693", 0.6 * vessels)
    lining = mix("e9e6bd", "f7f4dc", 0.5 + 0.2 * cloud + 0.22 * f.noise(16, 120))
    albedo = mix(lining, flesh, smooth(h, 0.97, 1.05))
    wet = 0.2 + 0.07 * fine + 0.05 * cloud
    return flat("papaya_flesh", shade(albedo, 1 + 0.01 * grit), 0.6 * cloud + 0.4 * fine + 0.1 * grit, wet)


def papaya_seeds(rng):
    seeds = []
    # The lowest layer covers the floor, then more crowd the walls they grow from.
    for low, high, count, gap, lift in [(0, 0.94, 104, 0.06, 0.016), (0.42, 0.92, 58, 0.066, 0.05)]:
        inside = lambda x, z: abs(z) < 0.4 and low < papaya_hollow(x, z) < high  # noqa: B023, E731
        for x, z in scatter(rng, inside, count, gap, box=0.7):
            size = rng.uniform(0.6, 1.08)
            y = papaya_height(x, z) + lift + rng.uniform(-0.008, 0.008)
            out = np.arctan2(-z, x)
            tone = shade(mix("e8e8c4", "fdfbee", rng.uniform(0, 1)), np.array(rng.uniform(0.94, 1.0)))
            seeds.append(
                oval(
                    (x, y, z),
                    np.array([0.043, 0.034, 0.035]) * size,
                    tone,
                    8,
                    5,
                    (out + rng.normal(0, 0.5), rng.normal(0, 0.3), rng.uniform(-0.2, 0.7)),
                    deform=plump,
                )
            )
    return seeds


def peel(name, rough, colors, streaks=0.3, dots=0.4, bumps=0.1, seed=3):
    """Fruit skin: colour that drifts in bands from stem to tip, with fine pale pores."""
    f = Field(384, 384, seed=seed)
    cloud, fine = f.fbm(4, 5), f.fbm(44, 2)
    band = f.noise(26, 2, x=f.x + 0.01 * cloud) + 0.6 * f.noise(61, 3, x=f.x + 0.006 * cloud)
    pores = f.pores(96, 70, 0.07) * np.clip(f.noise(48, 35) + 0.4, 0, 1)
    pigment = mix(colors[0], colors[1], 0.5 + 0.2 * cloud + streaks * 0.3 * band)
    pigment = mix(pigment, colors[2], dots * pores)
    height = bumps * (1.4 * cloud + 0.35 * band - 0.8 * pores)
    return maps(name, pigment, height, rough + 0.03 * fine)


def sepals(model, place, reach, count=5, color="4d7a26"):
    """A tomato's star of narrow leaves, each thin, folded along its middle and curling."""
    leaf = Finish("calyx", 0.5)
    rng = model.random
    parts = []
    for i in range(count):
        length = rng.uniform(0.86, 1.12)
        side = rng.normal(0, 0.16)
        lift = rng.uniform(0.02, 0.2)
        rows, across = 15, 12
        u, v = np.meshgrid(np.linspace(0, TAU, across + 1), np.linspace(0, 1, rows))
        wide = 0.115 * np.sin(np.pi * np.clip(v * 0.93 + 0.07, 0, 1)) ** 0.75 * (1.12 - 0.72 * v)
        x = length * v
        y = 0.03 + 0.17 * np.sin(np.pi * v * 0.8) - 0.12 * v + lift * v**4
        fold = 0.3 * np.abs(np.cos(u)) * wide
        points = vec(x, y + fold - 0.011 * np.sin(u), side * v**2 + wide * np.cos(u))
        tone = mix(color, "88ab48", 0.2 + 0.35 * np.exp(-((np.cos(u) / 0.2) ** 2)) + 0.3 * v**3)
        piece = grid(points, tone, (u / TAU, v))
        parts.append(piece.transform(place, (TAU * i / count + rng.normal(0, 0.12), 0, 0), reach))
    model.add(leaf, *parts)


def plump(p, u, v):
    """A soft young seed: round, only a little narrower where it was attached."""
    t = p[..., 0]
    return vec(p[..., 0], p[..., 1] * (1 - 0.12 * t), p[..., 2] * (1 - 0.16 * t))
