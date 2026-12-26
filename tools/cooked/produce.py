"""Cuts shared across the soups, stew and noodles."""

import numpy as np

from model import TAU, UP, direction, loft, mix, noise, oval, randomize, signed, tint, turn, uv
import paint


def bean(dish, pos, yaw, pitch, length, seed, thick=.32, color="4d7925"):
    """Cross-cut yardlong beans with a longitudinal seam and pale cross sections."""
    mat = dish.glaze("String bean", 1., paint.skin(), .81)
    rng = np.random.default_rng(seed)
    n = round(length * 2.1) + 7
    a, t = uv(n, 10)
    a *= TAU
    z = np.r_[0., .005, .007, np.linspace(.021, .979, n - 5), .993, .995, 1.][:, None]
    x = (z - .5) * length
    fraction = np.r_[0., .61, .89, np.ones(n - 5), .91, .64, 0.][:, None]
    ridge = .049 * np.sin(6 * a - z) - .09 * np.exp(-((a - 2.25) / .21) ** 2)
    bumps = .059 * np.sin(5.93 * x + seed)
    r = thick * fraction * (1. + ridge + bumps)
    shift = np.sin(np.pi * z) * (.048 * length)
    y = np.cos(a) * r + shift * rng.uniform(-1., 1.)
    h = np.sin(a) * r + shift * rng.uniform(-.41, .83)
    local = np.stack((x + .08 * r * np.cos(a), y, h), -1)
    local = randomize(local, .026, .31, seed)
    c = tint(color, .99 + .104 * noise(local, .32, seed) + .11 * rng.random())
    c[[0, -1]] = mix("78853c", "f1eea5", .25)
    c[[1, -2]] = mix("88a53c", "e3eea4", .59)
    c[[2, -3]] = mix("789534", "cdd96d", .13)
    dish.add("beans", mat, turn(local, yaw, pitch) + pos, c, (a / TAU, t * length * .28))


def allium(dish, pos, yaw, pitch=0., roll=0., seed=4, scale=1., layers=3):
    """Sliced onion layers with a faint violet blush at the outside."""
    mat = dish.glaze("Soft onion", .96, paint.skin(), .42)
    for k in range(layers):
        t = np.linspace(-1., 1., 15)
        arc = t * (1.04 + .04 * np.sin(k * 2 + seed))
        length = scale * (1.91 - k * .259)
        path = np.stack((length * np.sin(arc), length * np.cos(arc) - scale,
                         .067 * np.sin(2.9 * t + seed + .36 * k)), -1)
        edge = np.sin((t + 1.) * .5 * np.pi).clip(0., 1.) ** .56
        size = np.stack((.153 * scale * edge, .52 * scale * edge), -1)
        p = randomize(loft(path, size, 8, power=.67), .03, .23, k + seed)
        color = mix("fff3ca", "cd8c86", .22 + .225 * noise(p, .51, seed + 3) - .11 * k)
        dish.add("onion", mat, turn(p, yaw, pitch, roll) + pos, color)


def tomato(dish, pos, yaw, pitch, roll, scale, seed):
    """Soft quarter tomato with a collapsed cut face, rim of skin and seed jelly."""
    a, t = uv(18, 26)
    angle = a * TAU
    r = np.sin(np.pi * t).clip(0, 1) ** .73
    x = (t - .5) * 4.72
    y = 1.56 * r * np.cos(angle)
    side = np.sin(angle)
    rind = .19 + .036 * np.cos(2.42 * x)
    interior = .55 * np.maximum(0., side) ** 2 * r
    z = r * (rind + np.where(side < 0, side * 1.76, .24 * side)) - .18 * interior
    z -= .16 * y ** 2 + .09 * x ** 2
    local = randomize(np.stack((x, y, z), -1), .117, .47, seed)
    local = randomize(local, .043, .162, 7 + seed)
    red = tint("c62207", .94 + .161 * noise(local, .59, 14))
    color = mix(red, "ee6b20", .51 * np.clip(.25 + side, 0, 1))
    color = mix(color, "ffb544", .44 * np.sin(x * 2.4) * side.clip(0, 1))
    def place(p):
        return turn(p * scale, yaw, pitch, roll) + pos
    dish.add("tomato", dish.glaze("Sour tomato", .85, paint.skin(), 1.), place(local), color)
    rng = np.random.default_rng(seed)
    seedmat = dish.glaze("Tomato seed", .197)
    for _ in range(9):
        i = rng.choice([5, 6, 7, 11, 12, 13])
        j = rng.choice([4, 5, 8, 9])
        seed_body = turn(oval(3, 5) * (.117, .068, .052), *rng.uniform(0, 75, 3))
        dish.add("tomato", seedmat, place(local[i, j] + seed_body), "f4bd51")


def green_chili(dish, pos, yaw, pitch, length, seed, hue="818623"):
    """Long, gently wilting chile with shallow ridges, green cap and curved stalk."""
    mat = dish.glaze("Green chile", .84, paint.skin(), .76)
    u, t = uv(25, 16)
    a = TAU * u
    r = (.67 * np.sin(np.pi * t).clip(0., 1.) ** .47 * (.53 + t) *
         (1. + .076 * np.sin(4 * a + t * 5) + .04 * np.sin(8 * a - t)))
    x = length * (t - .5)
    y = .78 * np.sin(np.pi * t) + .16 * np.sin(7 * t + seed) + r * np.cos(a)
    h = .244 * np.cos(t * 5 + seed) + r * np.sin(a)
    local = randomize(np.stack((x, y, h), -1), .054, .47, seed)
    color = tint(hue, .93 + .157 * noise(local, .83, seed) + .092 * np.cos(a * 3))
    def place(p):
        return turn(p, yaw, pitch) + pos
    dish.add("chili", mat, place(local), color)
    start = local[-1, 0]
    path = np.array([(-.62, .23, -.04), (-.39, .102, -.006), (-.16, .055, 0.), (-.04, .03, .02),
                     (.031, .0, .015), (.28, -.057, .05), (.56, -.196, .163),
                     (.98, -.456, .337), (1.12, -.57, .34), (1.21, -.623, .32)]) + start
    radii = [0., .4, .393, .225, .14, .116, .105, .083, .07, 0.]
    stem = loft(path, np.column_stack((radii, radii)), 10)
    dish.add("chili", mat, place(stem), tint("495a16", 1. + .123 * noise(stem, .13, seed)))


def disc(dish, group, pos, size, angles, color, seed, rind=None, diagonal=0.):
    """Root rounds and oblique eggplant slices, preserving the cut/skin boundary."""
    mat = dish.glaze("Sliced roots", .94, paint.skin("root"), .75)
    profile = [(0., -1.), (.29, -1.), (.61, -1.), (.88, -1.), (.957, -.98),
               (.99, -.885), (1., -.748), (1., -.3), (1., .21), (1., .62),
               (.994, .875), (.968, .956), (.922, .991), (.842, 1.), (.696, 1.),
               (.5, 1.), (.283, 1.), (0., 1.)]
    r, z = np.array(profile).T[:, :, None]
    u, _ = uv(len(profile)-1, 21)
    a = TAU * u
    x = np.cos(a) * r * size[0] + z * diagonal
    y = np.sin(a) * r * size[1]
    p = np.stack((x, y, size[2] * z + .025 * x * y), -1)
    p = randomize(p, .069, .517, seed)
    shade = tint(color, 1. + .065 * noise(p, .326, seed + 3))
    if rind:
        shade[4:12] = tint(rind, 1. + .163 * noise(p[4:12], .32, seed + 8))
        shade[12] = mix(shade[12], rind, .59)
        for i in (14, 15, 16):
            shade[i] = mix(shade[i], "9b6324", np.clip(noise(p[i], .14, seed) * .52, 0, 1))
    dish.add(group, mat, turn(p, *angles) + pos, shade, (.21 * x, -.21 * y))
