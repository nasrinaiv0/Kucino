"""Pancit bihon, soy-dressed strands and vegetables, with peeled shrimp and calamansi."""

import numpy as np

from kitchen import scatter, serveware
from model import TAU, UP, X, Y, direction, loft, mix, noise, oval, randomize, signed, tint, turn, unit, uv
from produce import allium, bean
import paint


def surface(x, y):
    x, y = np.broadcast_arrays(x, y)
    pos = np.stack((x, y, x * 0.), -1)
    r2 = (x / 10.44) ** 2 + (y / 9.55) ** 2
    profile = .71 + 4.348 * np.maximum(1 - r2, 0.) ** .747
    lumps = .264 * noise(pos, 1.72, 91) + .117 * noise(pos, .549, 60)
    return profile + np.clip((1. - r2) * 3.1, 0., 1.) * lumps


def nest(dish):
    rng = dish.rng
    u, t = uv(22, 64)
    a = TAU * u
    r = np.sin((1 - t) * np.pi * .5)
    r[0] = 0.
    radial = r * (.942 + .021 * np.sin(6. * a) + .019 * np.cos(9. * a) + .014 * np.sin(17. * a))
    x, y = radial * 10.43 * np.cos(a), radial * 9.53 * np.sin(a)
    z = surface(x, y) - .144 - np.clip((r - .861) / .135, 0., 1.) * .66
    z[0] = .604
    p = np.stack((x, y, z), -1)
    color = tint("f9f3e8", .958 + .108 * noise(p, 1.614, 8))
    mat = dish.glaze("Vermicelli", 1., paint.noodles(), .924)
    dish.add("bihon", mat, p, color, (.104 * x, -.104 * y))
    mat = dish.glaze("Rice noodles", .289)
    for i in range(56):
        # Irregular bundles sweep around the mound, crossing and re-emerging
        # through the layers. Separate channels carry stretch and curl.
        ang = i * 2.39996
        center = np.sqrt((i + .5) / 56) * 8.72
        n = 38 if i < 23 else 31
        t = np.linspace(0., 1., n)
        a = ang + rng.normal(0., .76) + rng.uniform(3.31, 6.67) * t
        ax, ay = rng.uniform(2.67, 5.47), rng.uniform(1.48, 4.46)
        ripple = .7 * np.cos(t * 11. + i) + .32 * np.sin(t * 24 + .2 * i)
        for j in range(3):
            offset = .146 * (j - 1) + rng.uniform(-.18, .18) * np.sin(t * 16.3 + i)
            x = center * np.cos(ang) + (ax + ripple + offset) * np.cos(a)
            y = center * np.sin(ang) + (ay + ripple + offset) * np.sin(a)
            # Keep the ends and the loops within the shallow well.
            d = np.hypot(x, y)
            correction = np.maximum(0., d - 8.37)
            taper = 1. - (correction - 1.9 * np.tanh(correction / 1.91)) / np.maximum(.01, d)
            x *= taper
            y *= .915 * taper
            z = surface(x, y) + rng.uniform(-.031, .118) + .134 * np.cos(t * 11.9 + i + j * .27)
            z += .054 * np.sin(t * 19. + i + j)
            z[[0, -1]] -= .132
            path = np.stack((x, y, z), -1)
            radius = rng.uniform(.072, .098) * np.ones(n)
            radius[[0, -1]] = 0.
            thread = loft(path, np.column_stack((radius, radius)), 4)
            hue = mix("ad5e1f", "f0ca8a", rng.uniform(.24, .93))
            dish.add("bihon", mat, thread, tint(hue, .982 + .079 * noise(thread, .95, i)))


def fringe(dish):
    """Folds and loose loops break the outline of the central pile."""
    rng = np.random.default_rng(719)
    for i in range(34):
        a = TAU * i / 34. + rng.normal(0, .04)
        t = np.linspace(-1., 1., 27)
        span = rng.uniform(.21, .46)
        bend = rng.uniform(-.5, .5)
        flare = rng.uniform(.98, 2.41)
        for j in range(2):
            u = a + span * t + .044 * np.sin(5. * t + i)
            r = (8.46 + flare * np.cos(t * 2.61 + bend) + .47 * np.sin(6.4 * t + i) +
                 .182 * (j - .5))
            x, y = r * np.cos(u), r * .917 * np.sin(u)
            z = surface(x, y) + .183 * np.sin(3.72 * t + i) - .172 + .09 * j
            z = np.maximum(z, .682 + .072 * np.maximum(0., r - 9.) ** 2)
            path = np.stack((x, y, z), -1)
            radius = np.full(27, rng.uniform(.082, .114))
            radius[[0,-1]] = 0.
            p = loft(path, np.column_stack((radius, radius)), 4)
            color = mix("b87839", "ecc574", rng.uniform(.06, .89))
            dish.add("bihon", "Rice noodles", p, tint(color, .94 + .118 * noise(p, .86, i)))


def shrimp(dish, position, angles, scale, seed):
    """Peeling exposes the joint creases, curled tail and lightly striped muscle."""
    u, t = uv(35, 13)
    a = TAU * u
    arc = -.58 + t * 4.84
    joint = t * 6.28
    fold = np.cos(joint * TAU + .53 * np.sin(a))
    edge = np.sin(t * np.pi).clip(0, 1) ** .34
    edge[[0, -1]] = 0.
    r = edge * (.947 - .662 * t ** 1.53) * (1. - .182 * np.maximum(0., fold) ** 2)
    # Local first axis points inward along the arc, second axis is up.
    radial = 1.24 + .188 * np.sin(arc * .79) - r * np.cos(a)
    x = radial * np.cos(arc)
    y = radial * np.sin(arc)
    z = .91 * r * np.sin(a) - .24 * t + .17 * np.sin(2.21 * arc)
    p = randomize(np.stack((x, y, z), -1), .055, .32, seed)
    p = randomize(p, .028, .11, 13 + seed)
    blush = np.clip(.28 - .33 * np.cos(a) + .41 * fold + .231 * noise(p, .135, seed), 0, 1)
    hue = mix("ffdfaf", "d9400c", blush)
    mat = dish.glaze("Peeled shrimp", .95, paint.prawn(), .734)
    def place(points):
        return turn(points * scale, *angles) + position
    dish.add("shrimp", mat, place(p), hue, (u, t))
    # Fine coral fringes along the outer curve of the shrimp.
    for i in range(1, 5):
        th = -.58 + i / 6.28 * 4.84
        band = oval(4, 7, .84) * (.16, .246, .34)
        radius = 1.95 - .085 * i + .23 * np.sin(th * .79)
        q = turn(band, np.rad2deg(th)) + (radius * np.cos(th), radius * np.sin(th), -.12)
        dish.add("shrimp", mat, place(q), "eb6526")


def calamansi(dish, pos, angles, seed):
    """Halved calamansi with pith, green rind, and distinct radial juice sacs."""
    profile = [(0., -1.3), (.335, -1.278), (.646, -1.162), (1.01, -.92), (1.21, -.702),
               (1.31, -.38), (1.34, -.141), (1.33, -.023), (1.28, .012), (1.184, .024),
               (1.132, .024), (.837, .008), (.36, .006), (0., .021)]
    r, z = np.array(profile).T[:, :, None]
    a = uv(len(profile)-1, 25)[0] * TAU
    p = np.stack((r * np.cos(a), r * np.sin(a), z + 0. * a), -1)
    p = randomize(p, .021, .16, seed)
    hue = tint("618418", 1 + .18 * noise(p, .31, seed))
    hue[8] = (.99 * hue[8] + (119., 109., 23.)) * .54
    hue[9:] = (253., 229., 151.)
    def place(points):
        return turn(points, *angles) + pos
    dish.add("calamansi", dish.glaze("Calamansi rind", 1., paint.skin(), 1.63), place(p), hue,
             (.35 * p[..., 0] + .11 * p[..., 2], -.35 * p[..., 1]))
    mat = dish.glaze("Juice sacs", .173)
    rng = np.random.default_rng(seed)
    for i in range(9):
        a, t = uv(8, 9)
        angle = (i + .5) * TAU / 9 + .1 * seed
        radius = .129 + t * 1.016
        section = np.sin(t * np.pi).clip(0., 1.) ** .25
        section[[0, -1]] = 0.
        cross = section * np.cos(TAU * a)
        x = radius * np.cos(angle) - .354 * radius * cross * np.sin(angle)
        y = radius * np.sin(angle) + .354 * radius * cross * np.cos(angle)
        z = .038 + .067 * section * np.sin(a * TAU)
        p = randomize(np.stack((x, y, z), -1), .017, .061, seed + i)
        color = mix("ef8b0c", "ffcf51", rng.uniform(.04, .84) + .19 * noise(p, .11, i))
        dish.add("calamansi", mat, place(p), color)
    for a in (.27, 1.412, 3.718):
        seedp = oval(4, 6) * (.173, .071, .06) + (.542, 0., .119)
        dish.add("calamansi", mat, place(turn(seedp, np.rad2deg(a))), "ffedb1")


def ribbon(dish, group, x, y, yaw, length, width, height, lift, color, seed, flex=.23):
    t = np.linspace(-.5, .5, 11)
    path = np.stack((length * t, flex * np.sin(t * 5.16 + seed), t * 0.), -1)
    path = turn(path, yaw) + (x, y, 0.)
    path[:, 2] = surface(*path[:, :2].T) + lift + .136 * np.sin(9.4 * t + seed)
    sizes = (1. + .169 * np.sin(seed * .76 + t * 8.61))[:, None] * (width, height)
    sizes[[0, -1]] = 0.
    p = loft(path, sizes, 5 if width < .23 else 8, power=.56, twist=.46 * np.sin(t * 5 + seed))
    p = randomize(p, min(.067, height * .41), .126, seed + 64)
    if group == "cabbage":
        p[..., 2] += .147 * np.cos(p[..., 0] * 3.3 + p[..., 1] * 3.1)
        color = mix(color, "fff3b9", .32 + .28 * noise(p, .531, seed))
        mat = dish.glaze("Cabbage ribbons", 1., paint.leaf(), .53)
    elif group == "poached_chicken":
        mat = dish.glaze("Chicken flakes", 1., paint.skin("meat"), .52)
    else:
        mat = dish.glaze("Carrot", .283)
    dish.add(group, mat, p, tint(color, .982 + .08 * noise(p, .318, seed)))


def pancit(dish):
    serveware(dish, glaze="425c4e")
    nest(dish)
    fringe(dish)
    rng = dish.rng
    for i in range(24):
        x, y = direction(137.5 * i)[:2] * np.sqrt((i + .5) / 24.) * 8.62
        ribbon(dish, "cabbage", x, y, rng.uniform(0, 360), rng.uniform(2.27, 4.2),
               rng.uniform(.32, .8), .115, rng.uniform(.16, .39), "a6bf46", 2*i, .429)
    for i in range(22):
        x, y = direction(137.5 * i + 33)[:2] * np.sqrt((i + .5) / 22.) * 8.53
        yaw = rng.uniform(0., 360.)
        for j in range(2):
            ribbon(dish, "carrot", x + .221 * j, y + .212 * j, yaw + 12. * j, rng.uniform(2.2, 4.86),
                   rng.uniform(.104, .168), .089, rng.uniform(.186, .344), "e66707", 5*i+j)
    for i in range(12):
        x, y = direction(i * 137.5 + 66)[:2] * np.sqrt((i + .5) / 12.) * 8.8
        length = rng.uniform(1.29, 2.54)
        yaw = rng.uniform(0, 360)
        dx, dy = direction(yaw)[:2] * length / 2.
        pitch = np.rad2deg(np.arctan((surface(x + dx, y + dy) - surface(x - dx, y - dy)) / length))
        bean(dish, (x, y, surface(x, y) + .368), yaw, pitch, length, 301 + i, .24, "48731c")
    for i, (x, y, yaw) in enumerate([(-1.4, -2.93, 88), (-5.41, .84, -41), (4.7, 4.75, -28)]):
        allium(dish, (x, y, surface(x,y)+.27), yaw, 9, -8, 49 + i, .67, 2)
    for i, (x, y, angle) in enumerate([
        (-6.1, -2.43, 26), (-2.45, -6.34, -22), (2.05, -3.16, 43), (-.76, 3.21, 36),
        (-2.13, .14, 1), (4.51, .72, 29), (6.9, -3.77, 73), (-5.13, 3.08, 90),
        (5.66, 4.14, -73), (.61, -7.36, 24),
    ]):
        for j in range(4):
            ribbon(dish, "poached_chicken", x + rng.normal(0., .32), y + rng.normal(0., .26),
                   angle + rng.normal(0., 21.), rng.uniform(1.66, 3.25), rng.uniform(.116, .273),
                   rng.uniform(.097, .195), rng.uniform(.31, .492), "efc986", 362 + i * 4 + j)
    for i, (x, y, yaw, pitch, roll, scale) in enumerate([
        (-4.53, -3.1, 124, 5., 18., .99), (1.12, .41, 62, 6., 13., 1.03),
        (4.24, -4.41, 19, 1., 25., .917), (-2.98, 4.37, 243, 10., 17., .886),
        (6.21, 1.48, 177, 22., 14., .924),
    ]):
        shrimp(dish, (x, y, surface(x, y) + .93 * scale), (yaw, pitch, roll), scale, 94 + i)
    tree = dish.tree()
    scatter(dish, "garlic", (-.27, 0., 0.), 4.11, (.168, .125, .115), 46, "cf853c", 21, tree)
    scatter(dish, "pepper", (-.5, 0., 0.), 4.2, (.057, .069, .046), 48, "422717", 72, tree)
    calamansi(dish, (-7.19, 4.78, 4.14), (26., -19., 25.), 7)
    calamansi(dish, (-8.21, 2.03, 3.71), (-42., 2., 46.), 8)
