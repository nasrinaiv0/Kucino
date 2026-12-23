"""Sinigang, tinola and kare-kare plating."""

import numpy as np

from chicken import drum, wing
from kitchen import blade, rice, scatter, serveware, soup
from model import TAU, UP, direction, loft, mix, noise, oval, randomize, signed, tint, turn, uv
from produce import allium, bean, disc, green_chili, tomato
import paint
from resculpt import SIMMERED, resculpt


def broth(dish, group, hue):
    """An opaque stock beneath a thin, glossy, translucent top layer."""
    soup(dish, group, hue, level=5.28, radius=9.55, depth=4.55, droplets=False)
    u, t = uv(12, 80)
    radii = np.array([0., 6., 9., 9.48, 9.61, 9.69, 9.66, 9.48, 9., 7., 5., 3., 0.])[:, None]
    levels = np.array([5.22, 5.25, 5.25, 5.25, 5.49, 5.87, 5.91, 5.849, 5.838, 5.84,
                       5.84, 5.84, 5.84])[:, None]
    x, y = np.cos(TAU * u) * radii, np.sin(TAU * u) * radii
    p = np.stack((x, y, levels + 0 * x), -1)
    p[7:-1, :, 2] += .012 * noise(p[7:-1], .7, 4)
    mat = dish.glaze("Consomme", .712, paint.liquid(), .43, alpha=.151)
    dish.add(group, mat, p, mix(hue, "ffe78f", .66), (.085 * x, -.085 * y))
    oil = dish.glaze("Floating oil", .105)
    rng = dish.rng
    for _ in range(82):
        center = direction(rng.uniform(0, 360)) * rng.uniform(5.76, 9.44)
        size = rng.uniform(.033, .161)
        center[2] = 5.842 + rng.uniform(-.006, .016)
        dish.add(group, oil, center + oval(3, 6) * (size, size, .032),
                 mix(hue, "ffd765", rng.uniform(.06, .52)))


def steep(dish, group, hue):
    """Fade submerged cuts into the stock over half a centimetre of depth."""
    for (node, material), parts in dish.parts.items():
        if node.startswith("vessel") or node == f"food_{group}":
            continue
        for part in parts:
            amount = np.clip((5.98 - part.pos[:, 2]) / .78, 0, 1)
            part.color = mix(part.color, hue, .69 * amount)


def pork(dish, pos, angles, scale, seed):
    """Rind, fat and muscle interleave across an irregular pork-belly cube."""
    u, _ = uv(21, 22)
    a = TAU * u
    h = np.array([-1., -.998, -.93, -.855, -.69, -.51, -.47, -.4, -.37, -.22, -.01,
                  .08, .17, .314, .433, .48, .641, .796, .863, .953, .986, 1.])[:, None]
    r = np.maximum(0., 1. - np.abs(h) ** 4) ** .232
    x = r * signed(np.cos(a), .48)
    y = r * signed(np.sin(a), .53)
    z = h + .058 * np.sin(x * 3 + seed) + .123 * np.sin(2.41 * y + seed * .62)
    local = np.stack((x, y, z), -1) * scale
    local = randomize(local, .108, .643, seed + 4)
    local = randomize(local, .061, .21, seed + 7)
    mat = dish.glaze("Pork belly", .94)
    dish.add("pork", mat, turn(local, *angles) + pos, rest=local)


GLAZES = {"pork": "Pork belly", "chicken": "Poached skin", "beef": "Simmered beef", "lamb": "Simmered lamb"}


def simmered(dish, pos, angles, scale, seed, kind):
    """A shoulder cube whose edges have gone soft. Its fibres come from resculpt.py."""
    u, _ = uv(23, 24)
    a = TAU * u
    h = np.sin(np.linspace(-np.pi / 2, np.pi / 2, 24))[:, None]
    r = np.maximum(0., 1. - np.abs(h) ** 3.4) ** .27
    x = r * signed(np.cos(a), .56)
    y = r * signed(np.sin(a), .6)
    z = h + .09 * np.sin(x * 2.6 + seed) + .1 * np.sin(2.2 * y + seed * .7)
    local = np.stack((x, y, z), -1) * scale
    local = randomize(local, .17, .72, seed + 3)
    local = randomize(local, .06, .2, seed + 9)
    mat = dish.glaze(f"Simmered {kind}", .94)
    dish.add(kind, mat, turn(local, *angles) + pos, rest=local)


def poached_pieces(dish):
    """Bone-in chicken in the places the pork takes in the original bowl."""
    # Registered plain first: with its own pictures this bowl would pass the texture limit.
    dish.glaze("Stock tendons", .95)
    drum(dish, (-3.3, -2.5, 6.2), 16, 2., 418, .74, roasted=False, roll=6)
    wing(dish, (3.1, -.7, 6.1), 34, 8., 60, .8, roasted=False, roll=10)
    wing(dish, (.9, 4.1, 5.9), -28, 8., 27, .84, roasted=False, roll=-12)
    for i, (pos, angles) in enumerate([((-5.7, 2.1, 5.62), (22, -11, 13)), ((6.1, .9, 5.5), (-34, -11, 24))]):
        shape = randomize(oval(16, 21, .69) * (1.72, 1.16, 1.42), .169, .52, i + 10)
        shape = randomize(shape, .091, .186, i + 31)
        hues = tint("fff2d4", .961 + .11 * noise(shape, .52, i))
        dish.add("chicken", "Poached skin", turn(shape, *angles) + pos, hues)


def roots(dish, pos, angles, size, seed):
    mat = dish.glaze("Taro", .95, paint.skin("root"), .91)
    p = oval(9, 14, .515) * size
    p[..., 0] += .26 * p[..., 2] + .12 * p[..., 1]
    p = randomize(p, .108, .47, seed)
    hue = mix("fbdeaa", "c4986c", .23 + .19 * noise(p, .51, seed))
    dish.add("taro", mat, turn(p, *angles) + pos, hue)


def greens(dish, group, leaves):
    for i, (x, y, z, angle, length, width, rise, arch) in enumerate(leaves):
        if group == "kangkong":
            hue = ("526911", "69802d", "48551b", "75802c")[i % 4]
        else:
            hue = ("427025", "2b541a", "5f8f2a", "3a7028")[i % 4]
        blade(dish, group, (x, y, z), length, width, angle, hue, arch, rise, .52, i + 15,
              wrinkles=.21, rows=16, cols=14, stem=.17, matte=True)


def sinigang(dish, meat="pork"):
    serveware(dish, 6.73, "456e65", 10.15)
    hue = "b2782f"
    broth(dish, "tamarind", hue)
    if meat == "chicken":
        poached_pieces(dish)
    for i, (location, rotation, size) in enumerate(() if meat == "chicken" else (
        ((-3.08, -3.12, 6.14), (-23, -11, -12), (1.91, 1.15, 1.41)),
        ((2.17, -1.57, 6.23), (21, 22, -5), (1.65, 1.42, 1.44)),
        ((-4.95, 2.1, 5.64), (121, 24, 31), (1.61, 1.33, 1.23)),
        ((1.01, 3.43, 5.98), (-19, -17, 27), (1.58, 1.25, 1.42)),
        ((6.1, .76, 5.41), (-87, 16, 44), (1.51, 1.16, 1.09)),
        ((-6.8, -.44, 5.13), (25, 33, 12), (1.34, 1.2, 1.12)),
    )):
        if meat == "pork":
            pork(dish, location, rotation, size, 50 + i)
        else:
            simmered(dish, location, rotation, np.array(size) * 1.06, 50 + i, meat)
    for i, (location, rotation, size) in enumerate((
        ((.05, -5.79, 6.55), (12, -8, -8), .977), ((-6.43, -3.66, 5.97), (-53, 4, 53), .81),
        ((4.77, 3.92, 6.14), (57, -6, 44), 1.06), ((-4.01, 5.78, 5.87), (21, 20, -77), .93),
        ((6.42, -3.25, 5.64), (82, 12, -33), .821),
    )):
        tomato(dish, location, *rotation, size, 20+i)
    resculpt(dish, GLAZES[meat], SIMMERED[meat])
    roots(dish, (-.5, -2.72, 5.78), (4, 19, 6), (.92, 1.09, .82), 14)
    roots(dish, (3.3, -5.13, 5.69), (58, -11, -7), (1.18, 1.03, 1.04), 25)
    roots(dish, (1.27, 6.41, 5.72), (87, 16, -11), (.99, 1.13, .96), 16)
    roots(dish, (-5.91, 4.19, 5.39), (55, 35, 41), (1.08, 1., .79), 37)
    disc(dish, "horseradish", (6.07, -.58, 5.86), (1.41, 1.28, .47), (94, -21, 9), "efdcaf", 4)
    disc(dish, "horseradish", (-2.51, 2.99, 6.04), (1.59, 1.5, .51), (12, 15, 11), "f4dfaf", 5)
    disc(dish, "horseradish", (-2.36, -6.47, 5.56), (1.23, 1., .42), (47, -6, 39), "ffe8bc", 6)
    for i, (x, y, angle) in enumerate([(-3.31, -5.17, 11), (-4.07, -5.87, -11),
                                       (1.66, 1.54, 31), (-6.01, 1.05, -30),
                                       (-6.48, 2.09, -52), (4.86, -4.17, 21),
                                       (4.56, -3.68, 46), (4.83, -3.15, 34),
                                       (2.48, 5.76, 99), (3.32, 5.72, 69)]):
        bean(dish, (x,y, 6.04 + .18 * np.sin(i)), angle, 13 * np.cos(i), 2.54, 39+i)
    allium(dish, (3.64, 2.24, 6.12), -63, 7., 23., 41)
    allium(dish, (-1.15, -1.9, 6.4), -125., 14., 26., 27, .86)
    allium(dish, (-6.82, -2.04, 5.96), 146., -12., 7., 21, .65)
    scatter(dish, "onion", (0., 0., 5.81), 4.37, (.37, .27, .16), 30, "e9be8b", 265, radius=8.8)
    greens(dish, "kangkong", [
        (-1.81, 1.13, 7.08, 141, 5.12, 2.07, -.86, .48),
        (-1.81, 1.06, 7.19, 113, 6., 2.45, -1.21, .75),
        (-1.43, 1.31, 7.03, 70, 5.44, 2.18, -.92, .46),
        (-1.34, 1.35, 7.63, 26, 5.3, 1.72, -.68, .31),
        (3.72, -2.44, 6.28, -52, 4.33, 1.81, -.62, .45),
        (3.11, -2.14, 6.16, -18, 5., 1.92, -.43, .58),
        (-6.18, -2.03, 6.02, 98, 4.41, 2.09, .1, .55),
        (-5.32, -1.57, 6.07, 145, 3.11, 1.97, -.36, .36),
        (-3.09, -5.39, 5.78, 201, 3.87, 1.49, .21, .7),
    ])
    green_chili(dish, (-1.15, -1.32, 7.62), 12, 3, 10.09, 4, "878a21")
    green_chili(dish, (2.98, 1.39, 7.09), 59, -9, 8.81, 5, "738419")
    green_chili(dish, (-3.05, .87, 7.22), -39, -4, 8.55, 35, "a6a72d")
    steep(dish, "tamarind", hue)


def sinigang_beef(dish):
    sinigang(dish, "beef")


def sinigang_chicken(dish):
    sinigang(dish, "chicken")


def sinigang_lamb(dish):
    sinigang(dish, "lamb")


def papaya(dish, position, angles, seed, scale=1.):
    # A section of green papaya curves around the hollow left by the seeds.
    u, t = uv(11, 16)
    edge = np.sin(t * np.pi).clip(0, 1) ** .29
    edge[[0,-1]] = 0.
    a = u * TAU
    x = (t - .5) * 4.445
    y = 1.08 * signed(np.cos(a), .6) * edge * (.83 + .41 * t)
    z = .72 * signed(np.sin(a), .64) * edge + .104 * x ** 2 + .16 * y
    x += .33 * z + .18 * y
    p = randomize(np.stack((x, y, z), -1), .056, .48, seed)
    hue = mix("dded9b", "9ab94d", .41 - .25 * z + .124 * noise(p, .46, seed))
    mat = dish.glaze("Green papaya", .98, paint.skin(), .51)
    dish.add("papaya", mat, turn(p * scale, *angles) + position, hue)


def tinola(dish):
    serveware(dish, 6.73, "274a48", 10.15)
    hue = "cea256"
    broth(dish, "rice_wash", hue)
    drum(dish, (-3.15, -1.25, 6.23), 22, 2., 418, .755, roasted=False, roll=4)
    wing(dish, (2.94, -2.76, 5.89), 54, 8., 60, .74, roasted=False, roll=14)
    wing(dish, (-3.36, 3.19, 5.92), -40, 8., 27, .89, roasted=False, roll=-13)
    for i, (pos, angles) in enumerate([
        ((1.16, 4.51, 5.86), (22, -11, 13)), ((5.94, 2.34, 5.51), (-34, -11, 24)),
        ((-1.19,-4.31, 5.51), (-25, -1, 37)), ((-6.54,.36, 5.61), (130, 19, 75)),
    ]):
        shape = oval(16, 21, .69) * (1.72, 1.06, 1.49)
        shape = randomize(shape, .169, .52, i + 10)
        shape = randomize(shape, .091, .186, i + 31)
        hues = tint("fff2d4", .961 + .11 * noise(shape, .52, i))
        dish.add("chicken", "Poached skin", turn(shape, *angles) + pos, hues)
    for i, (pos, rotation, scale) in enumerate([
        ((-5.54, -3.41, 6.24), (52, -6, 17), 1.), ((-3.0, -5.61, 5.69), (-22, -13, 53), .92),
        ((.08, -5.15, 5.92), (65, 17, -33), .91), ((5.63, -2.16, 6.), (44, -8, 33), 1.02),
        ((6.3, .42, 6.11), (71, -8, -27), .87), ((3.22, 4.55, 6.18), (15, 11, 35), 1.04),
        ((1.03, 5.62, 5.84), (73, 4, -8), .86), ((-4.42, 4.31, 6.23), (-29, 11, 38), .92),
    ]):
        papaya(dish, pos, rotation, 34 + i, scale)
    allium(dish, (-4.14, .69, 6.53), 35, 0., 10., 109, .8, 2)
    allium(dish, (-2.54, -4.99, 6.18), 170, 16., 15., 11, .63, 2)
    allium(dish, (4.38, 1.66, 6.25), 22, 15., 30., 7, .69, 2)
    scatter(dish, "onion", (0., .43, 5.84), 3.88, (.32, .29, .18), 21, "eaaf76", 51, radius=8.8)
    greens(dish, "chili_leaves", [
        (-.38, .65, 7.32, 36, 5.7, 1.88, -.68, .68),
        (-.17, .82, 7.42, 68, 5.36, 2.12, -.44, .46),
        (-.86, .98, 7.42, 107, 5.04, 2.14, -1.11, .64),
        (-1.45, 1.28, 7.31, 147, 4.71, 2.15, -.94, .78),
        (4.27, .4, 6.63, -66, 5.01, 2.04, -.56, .62),
        (3.44, -.57, 6.77, 15, 4.51, 1.86, -.86, .28),
        (-2.08,-4.35, 6.21, 207, 4.39, 1.78, -.53, .66),
        (-2.81, -3.43, 6.14, 260, 3.79, 1.87, -.47, .61),
        (-6.91, -.32, 6.03, 127, 2.74, 1.95, .47, .41),
        (1.34,-2.62, 6.48, -76, 4.45, 1.89, -.68, .47),
    ])
    tree = dish.tree()
    for i, (x, y, angle) in enumerate([(-3.31, -1.14, 17), (-2.89, -1.52, -21), (-2.13, -1.33, 38),
                                        (2.24, -2.39, 71), (2.15, -2.71, 28), (1.04, .56, 22),
                                        (-1.08, 1.22, 9), (-3.31, .31, 62), (-1.05, -2.16, 17),
                                        (2.24, 3.06, 118), (-4.35, -1.29, 58)]):
        t = np.linspace(-.5, .5, 11)
        v = direction(angle)
        path = []
        for off in t:
            base = np.array((x, y, 0)) + v * off * (2.16 + .49 * np.cos(i))
            hit = tree.ray_cast((base[0], base[1], 20.), (0., 0., -1.))[0]
            path.append((base[0], base[1], hit[2] + .049))
        path = np.array(path)
        path[1:-1, 2] = .35 * path[:-2, 2] + .3 * path[1:-1, 2] + .35 * path[2:, 2]
        widths = np.ones((len(t), 2)) * (.124, .071)
        widths[[0,-1]] = 0.
        sliver = loft(path, widths, 6, power=.64)
        dish.add("ginger", dish.glaze("Ginger", .3), sliver, tint("fada7e", .96 + .061 * noise(sliver)))
    scatter(dish, "garlic", (0., 0., 0.), 3.16, (.145, .158, .092), 30, "edba68", 3, tree, radius=8.8)
    steep(dish, "rice_wash", hue)


def peanut_stew(dish):
    """The annatto-tinted emulsion thickens and holds ridges around the meat."""
    u, t = uv(25, 82)
    a = TAU * u
    r = np.r_[0., .55, .87, .96, .992, 1., .997, .985, .964, .93,
              np.linspace(.90, 0., 16)][:, None]
    h = np.r_[.592, .59, .63, .7, .753, .831, .93, 1.118, 1.206, 1.279,
              np.linspace(1.31, 1.52, 16)][:, None]
    radius = r * (1. + .019 * np.sin(a * 5) + .022 * np.sin(a * 8) + .011 * np.cos(17 * a))
    x = np.cos(a) * radius * 8.50 - 2.24
    y = np.sin(a) * radius * 9.13 - .17
    p = np.stack((x, y, h + 0. * u), -1)
    p[7:, :, 2] += .126 * noise(p[7:], 1.21, 4) + .048 * noise(p[7:], .37, 3)
    p[-1] = p[-1, 0]
    color = mix("ae5208", "dc8615", np.clip((r - .87) * 7., 0., 1.))
    shade = tint(color, 1. + .098 * noise(p, .63, 8))
    mat = dish.glaze("Annatto peanut sauce", 1., paint.liquid(True), 1.92)
    dish.add("peanuts", mat, p, shade, (.116 * x, -.116 * y))
    tree = dish.tree(["peanuts"])
    scatter(dish, "peanuts", (-1., -.57, .9), 6.33, (.099, .062, .048), 192, "c07127", 178, tree)
    scatter(dish, "garlic", (-2.6, -.7, .91), 4.72, (.25, .13, .127), 27, "e79832", 8, tree)


def oxtail(dish, pos, angles, scale, seed):
    """A cut through a vertebra and the surrounding rosette of braised muscle."""
    u, t = uv(24, 36)
    a = TAU * u
    depth = np.sin(t * np.pi).clip(0., 1.) ** .50
    r = np.sin(t * np.pi).clip(0., 1.) ** .36
    r[[0, -1]] = 0.
    band = np.cos(5 * a + .51 * np.sin(7. * t) + seed)
    r *= (1 + .132 * np.sin(a * 3 + seed) - .154 * np.clip(band, 0., 1.) ** 4 +
          .037 * np.cos(11 * a - 4 * t))
    x, y = 2.21 * r * np.cos(a), 1.9 * r * np.sin(a)
    z = 1.61 * signed(-np.cos(t * np.pi), .69) + depth * (.21 * np.cos(a * 3) + .26 * np.sin(a))
    p = np.stack((x, y, z), -1)
    p = randomize(p, .21, .71, seed)
    p = randomize(p, .121, .236, seed + 33)
    p = randomize(p, .045, .073, seed + 41)
    muscle = mix("6c270a", "c26621", .49 + .21 * noise(p, .54, seed) - .34 * band)
    color = mix(muscle, "e79626", .37 + .189 * noise(p, .73, seed + 33) - .11 * z)
    mat = dish.glaze("Oxtail", .78, paint.skin("meat"), .97)
    def place(points):
        return turn(points * scale, *angles) + pos
    dish.add("oxtail", mat, place(p), color, (.32 * x + .29 * y, .43 * z + .18 * y))
    # The centre of the cut dips into a dark marrow pocket.
    section = [(0., .8), (.61, .84), (.68, 1.02), (.79, 1.46),
               (.794, 1.57), (.738, 1.681), (.598, 1.72), (.441, 1.694),
               (.36, 1.636), (.247, 1.548), (.136, 1.531), (0., 1.539)]
    rr, hh = np.array(section).T[:, :, None]
    a = uv(len(section)-1, 20)[0] * TAU
    rr = rr * (1. + .112 * np.cos(a * 3 + seed) + .071 * np.sin(5 * a))
    bone = np.stack((rr * np.cos(a), .78 * rr * np.sin(a), hh + rr * .062 * np.cos(a)), -1)
    bone = randomize(bone, .058, .254, seed + 29)
    shade = tint("e5b675", .97 + .15 * noise(bone, .31, seed))
    shade[8:] *= (.64, .46, .32)
    dish.add("oxtail", dish.glaze("Marrow", .254), place(bone), shade)
    for i in range(5):
        a = (i + .49) * TAU / 5 - seed / 5
        fold = oval(8, 13, .77) * (.74, .73, 1.25)
        fold = turn(fold, np.rad2deg(a), 4., 13.) + (1.53 * np.cos(a), 1.42 * np.sin(a), .08)
        fold = randomize(fold, .134, .37, i * 3 + seed)
        shade = mix("963c0b", "df8922", .46 + .271 * noise(fold, .61, i + seed))
        dish.add("oxtail", mat, place(fold), shade)


def blossom(dish, pos, yaw, pitch, seed):
    """Overlapping tapered banana bracts, cut obliquely through the heart."""
    mat = dish.glaze("Banana heart", .26)
    for j in range(9):
        a, t = uv(8, 9)
        theta = TAU * a
        edge = np.sin(t * np.pi).clip(0, 1) ** .44
        edge[[0, -1]] = 0.
        x = (t - .5) * (3.22 + .081 * j)
        y = (.183 * (j - 4) + .181 * edge * np.cos(theta) + (.21 * np.sin(t * 3.2 + seed))) * (1.11 + .39 * t)
        z = .69 * edge * signed(np.sin(theta), .53) + .54 * y ** 2 + .13 * x + .127 * np.sin(seed + j)
        x += .42 * z
        cut = np.stack((x, y, z), -1)
        cut = randomize(cut, .073, .34, seed + j)
        hue = mix("f6c269", "9a4e1b", .24 + .143 * np.sin(theta) + .132 * noise(cut, .42, seed))
        dish.add("blossom", mat, turn(cut, yaw, pitch) + pos, hue)


def shrimp_paste(dish):
    """Side cup for a small scoop of coarse, fermented shrimp paste."""
    pos = np.array((7.73, -4.26, .68))
    section = [(0., .04), (1.22, .04), (1.46, .0), (1.66, .08),
               (1.973, .47), (2.177, 1.33), (2.311, 2.13), (2.284, 2.213),
               (2.176, 2.255), (2.09, 2.19), (2.031, 1.84), (1.887, 1.22),
               (1.66, .585), (1.28, .323), (0., .294)]
    r, z = np.array(section).T[:, :, None]
    a = TAU * uv(len(section)-1, 54)[0]
    cup = np.stack((r * np.cos(a), r * np.sin(a), z + 0. * a), -1)
    color = tint("f9efdb", 1.01 + .018 * noise(cup))
    color[:7] = tint("36554b", 1.02 + .03 * noise(cup[:7], .87))
    color[7] *= (.92, .72, .48)
    dish.add("vessel_side", "Speckled stoneware", cup + pos, color)
    p = oval(14, 28, .692) * (1.97, 1.91, .94) + (0, 0, 1.5)
    p = randomize(p, .124, .287, 33)
    p[..., 2] += .23 * np.exp(-np.linalg.norm(p[..., :2], axis=-1))
    mat = dish.glaze("Bagoong", 1., paint.skin("meat"), 1.8)
    shade = mix("551706", "b34319", .43 + .295 * noise(p, .138, 8))
    dish.add("bagoong", mat, p + pos, shade)
    paste = dish.tree(["bagoong"])
    for i, hue in enumerate(("73341c", "471c0c", "ae5730")):
        scatter(dish, "bagoong", pos, 1.04, (.149, .106, .087), 64, hue, 128 + i, paste, .235)


def kare(dish):
    serveware(dish, glaze="472e21")
    peanut_stew(dish)
    rice(dish, (6.13, 3.83), (3.91, 3.72, 3.87), count=607)
    shrimp_paste(dish)
    oxtail(dish, (-3.87, -2.84, 2.61), (36, -14, 31), 1.12, 42)
    oxtail(dish, (.25, -2.69, 2.34), (-13, 21, -16), .96, 12)
    oxtail(dish, (-2.16, .14, 3.62), (-18, -3, 24), 1.03, 81)
    oxtail(dish, (-1.49, 4.36, 2.31), (-34, 12, 51), .813, 11)
    for i, (x, y, h, yaw, pitch, roll) in enumerate((
        (-6.03, 4.55, 1.65, -26, 12, -18), (-6.91, 1.99, 2.25, -48, 11, 19),
        (-6.82, .55, 2.37, -43, 4, 24), (-7.28, -2.45, 1.79, -64, 21, -13),
    )):
        disc(dish, "eggplant", (x, y, h), (2.34, 1.269, .56), (yaw, pitch, roll),
             "d8b66e", 28 + i, "41202a", .37)
    for i in range(7):
        start = (.63 + .58 * i, 2.21 - .52 * i, 3.56 - .258 * i + .25 * np.sin(i * 3))
        bean(dish, start, -36 + 8.1 * np.sin(i * .85), -13 + 3.4 * np.cos(i),
             7.62, 9+i, .353, "407615" if i % 2 else "628521")
    blossom(dish, (-2.63, -6.11, 1.79), 26, -9, 63)
    blossom(dish, (.92, -5.84, 1.42), -23, 14, 35)
    allium(dish, (-5.24, -4.84, 1.69), 117, 14., -4., 30, .83, 2)
    allium(dish, (-3.15, 4.44, 1.8), -19, 3., 14., 22, .86, 2)
    for (name, _), parts in dish.parts.items():
        if name in {"food_eggplant", "food_blossom", "food_oxtail", "food_beans", "food_onion"}:
            for part in parts:
                amount = .68 * np.clip((2.16 - part.pos[:, 2]) / .97, 0., 1.)
                part.color = mix(part.color, "ce7518", amount)
