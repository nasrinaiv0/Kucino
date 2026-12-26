"""Spaghetti aglio, olio e peperoncino. The chile perfumes the oil and is removed."""

import numpy as np

from kitchen import serveware
from model import TAU, UP, direction, loft, mix, noise, oval, randomize, tint, turn, uv
import paint


def olive_oil(dish):
    """A shallow sheen in the well and small beads near the fallen strands."""
    mat = dish.glaze("Extra virgin olive oil", .139)
    u, t = uv(8, 72)
    a = u * TAU
    r = np.array([0., 4.74, 6.64, 7.23, 7.192, 6.96, 6.22, 4.315, 0.])[:, None]
    h = np.array([.555, .568, .584, .607, .664, .697, .715, .716, .715])[:, None]
    radial = r + r ** 2 * (.008 * np.cos(a * 5) + .007 * np.sin(a * 9) + .003 * np.cos(a * 17))
    p = np.stack((radial * np.cos(a), radial * np.sin(a), h + a * 0.), -1)
    c = mix("cf8f18", "eec94d", .45 + .25 * noise(p, .82, 42))
    dish.add("olive_oil", mat, p, c)
    rng = dish.rng
    for i in range(27):
        angle = rng.uniform(0., 360.)
        distance = rng.uniform(7.22, 8.66)
        size = rng.uniform(.056, .223)
        pos = direction(angle) * distance + UP * .599
        p = oval(4, 7) * (size * rng.uniform(.8, 1.82), size, .055) + pos
        dish.add("olive_oil", mat, p, "ebbe47")


def spaghetti(dish):
    """Bunched, fork-turned strands with loose turns near the bottom."""
    rng = dish.rng
    # The innermost folded strands support the surface of the nest.
    u, t = uv(22, 58)
    a = u * TAU
    r = 6.62 * np.cos(t * np.pi * .5)
    r[0] = 0.
    x, y = r * np.cos(a), r * np.sin(a)
    h = .647 + 4.63 * np.sin(t * np.pi * .5)
    p = np.stack((x, y * .928, h), -1)
    c = tint("ffe3a0", .974 + .053 * noise(p, .66, 78))
    dish.add("spaghetti", dish.glaze("Turned pasta", .86, paint.noodles(), .63),
             p, c, (u * 3., t * .741))
    mat = dish.glaze("Durum wheat", .196)
    for i in range(57):
        # The elevation follows the outer contour of the pasta. Varying the
        # heading and pitch gives a layered surface without a lathed pattern.
        band = (i + .4) / 57
        theta = .013 + .998 * np.arcsin(band)
        phase = i * 2.39996 + rng.uniform(-.18, .18)
        turns = rng.uniform(22.6, 25.6) / max(3.061, 7.3 * np.cos(theta))
        t = np.linspace(-.5, .5, 41)
        gentle = rng.uniform(.25, .75) * np.sin(t * 9.3 - phase)
        swell = rng.uniform(-.3, .29) + .21 * np.sin(t * 6.7 + i)
        drift = (1.06 * t + .3 * np.sin(t * 9.6 + phase)) * rng.choice((-1, 1))
        center = direction(phase * 57.296) * (.28 + band * .37)
        for j in range(2):
            turn = phase + turns * t + j * .031
            delta = (.041 * j + .033 * np.cos(t * 7.6 - phase)) + .255 * drift
            alpha = np.clip(theta + delta + .169 * gentle, .003, 1.568)
            radius = (7.33 + swell + gentle * .468) * np.cos(alpha)
            radius += np.sin(3.6 * turn + phase) * .226
            radius *= 1. - .069 * np.abs(t * 2.) ** 9
            x = radius * np.cos(turn) + center[0] + .211 * np.sin(2.24 * turn - phase)
            y = radius * np.sin(turn) * .931 + center[1] + .19 * np.cos(2.97 * turn)
            z = .79 + 5.11 * np.sin(alpha) + .157 * np.sin(2.19 * turn + phase)
            z += .098 * np.cos(t * 25.127 + i) + .091 * j + .21 * band * gentle
            z -= .451 * (2. * t) ** 8
            path = np.stack((x, y, z), -1)
            width = rng.uniform(.132, .155) * np.ones_like(t)
            width[[0, -1]] = 0.
            p = loft(path, np.stack((width, width * .99), -1), 6)
            c = mix("db9629", "ffdb73", rng.uniform(.29, .937))
            dish.add("spaghetti", mat, p, tint(c, 1. + .059 * noise(p, 1.12, i)))
    # Shorter turns on the crown tuck under the preceding coils at both ends.
    for i in range(12):
        t = np.linspace(-1., 1., 34)
        phase = i * 2.39996
        angle = phase + t * rng.uniform(2.3, 3.02)
        radius = rng.uniform(1.83, 2.67)
        x = np.cos(angle) * (radius + .25 * np.sin(5.37 * t + i)) + 1.59 * np.cos(phase)
        y = np.sin(angle) * (radius * .816 + .25 * np.cos(9. * t)) + 1.67 * np.sin(phase)
        z = .793 + 5.24 * np.sqrt(1. - (x / 7.33) ** 2 - (y / 6.825) ** 2)
        z += .234 * np.sin(5.78 * t + i) + .107 * np.cos(11.36 * t + phase) - .62 * t ** 6
        path = np.stack((x, y, z), -1)
        size = np.full((len(t), 2), .142)
        size[[0, -1]] = 0.
        p = loft(path, size, 6)
        tinting = mix("e5962a", "ffda77", rng.uniform(.39, .94))
        dish.add("spaghetti", mat, p, tint(tinting, .965 + .066 * noise(p, .914, 21)))
    # An occasional loose loop on the plate, some curling back under the nest.
    for i in range(13):
        t = np.linspace(-1., 1., 31)
        angle = i * 2.39996 + .899 * t
        r = 6.683 + rng.uniform(1.08, 2.48) * np.cos(2.46 * t) + .53 * np.sin(5.24 * t + i)
        x, y = np.cos(angle) * r, np.sin(angle) * r * .936
        h = .837 + .118 * np.sin(t * 10.8 + i) + (1.22 * t ** 2)
        path = np.stack((x, y, h), -1)
        size = np.full((len(t), 2), .141)
        size[[0, -1]] = 0.
        dish.add("spaghetti", mat, loft(path, size, 6), mix("e3a238", "f9d866", rng.random()))


def garlic(dish):
    """Fine slices showing the central shoot and a more golden cooked edge."""
    mat = dish.glaze("Golden garlic", .92, paint.skin("root"), .412)
    tree = dish.tree(["spaghetti"])
    profile = [(0., -.074), (.54, -.071), (.88, -.064), (1., -.041), (1., .022),
               (.945, .051), (.83, .064), (.52, .067), (.243, .061), (.143, .048), (0., .032)]
    rr, h = np.array(profile).T[:, :, None]
    a = uv(len(profile) - 1, 19)[0] * TAU
    for i, (x, y, yaw, scale) in enumerate([
        (-.31, .298, 7., .94), (1.29, -1.33, -27., 1.), (-2.2, -2.541, 19., .859),
        (-4.833, -.801, 47., .942), (3.995, -.627, 63., .851), (1.823, 3.884, 94., .84),
        (-.457, -5.5, -35., .968), (5.13, -3.815, 7., .754), (-3.1, 2.914, 86., .759),
    ]):
        pos, normal, *_ = tree.ray_cast((x, y, 12.), (0., 0., -1.))
        if pos is None:
            continue
        r = rr * (.758 + .073 * np.sin(a + i) + .071 * np.cos(3 * a + i * .658))
        sx = r * np.cos(a)
        sy = r * np.sin(a) * .712
        z = h + .21 * sy ** 2 + .087 * sx * sx - .1 * sx * sy
        p = np.stack((sx, sy, z), -1) * scale
        p = randomize(p, .023, .153, 47 + i)
        color = mix("f7be54", "aa3806", np.clip((rr - .54) * 1.91, 0, 1))
        color = mix(color, "d58e28", .462 * (rr < .145))
        color = tint(color, .982 + .108 * noise(p, .138, i + 41))
        # Slope towards the rim, following the support provided by the pasta.
        outward = np.rad2deg(np.arctan2(y, x))
        p = turn(turn(p, yaw), outward, -np.hypot(x, y) * 4.66)
        dish.add("garlic", mat, p + np.array(pos) + .049 * UP, color,
                 (sx * .75, -.75 * sy))


def aglio(dish):
    serveware(dish, glaze="285963", radius=12.93)
    olive_oil(dish)
    spaghetti(dish)
    garlic(dish)
