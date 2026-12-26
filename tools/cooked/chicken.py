"""Saber-shaped drumsticks, paired wing bones, soy glaze and the adobo plate."""

import numpy as np
from scipy.interpolate import PchipInterpolator

from model import (TAU, UP, X, direction, interpolate, loft, mix, noise, oval,
                   randomize, rgb, signed, speckle, tint, turn, uv)
from kitchen import blade, rice, scatter, serveware
import paint


def gauss(x, peak, width):
    return np.exp(-((x - peak) / width) ** 2)


def drum(dish, position, yaw, pitch, seed, scale=1., roasted=True, roll=0.):
    """A broad muscle tapers past a folded skin cuff to two lobes at the joint."""
    profile = np.array([
        (-2.80, 0, 0), (-2.67, .82, .77), (-2.39, 1.51, 1.42), (-1.82, 2.09, 1.84),
        (-.88, 2.48, 2.22), (.21, 2.57, 2.26), (1.19, 2.44, 2.14), (2.04, 2.19, 1.93),
        (2.91, 1.82, 1.63), (3.56, 1.51, 1.29), (4.15, 1.21, 1.09),
        (4.61, 1.12, 1.00), (4.85, 1.14, .96), (5.12, .85, .75), (5.8, .68, .58),
        (6.57, .51, .49), (7.26, .53, .46), (7.66, .72, .57), (8.06, .81, .63),
        (8.36, .65, .48), (8.57, 0, 0)])
    rows, cols = 54, 40
    u, t = uv(rows, cols)
    a = u * TAU
    x = PchipInterpolator(np.linspace(0, 1, len(profile)), profile[:, 0])(t)
    ry, rz = PchipInterpolator(profile[:, 0], profile[:, 1:], axis=0)(x).transpose(2, 0, 1)
    phase = seed * .641
    weight = np.clip(rz * 1.2, 0., 1.)
    # A tuck of skin laps the shaft. Separate muscle bundles swell either
    # side of an irregular depression at the meaty end.
    angle = a + .146 * np.sin(.94 * x + phase) + .21 * np.cos(.44 * x - phase)
    cuff = x + np.sin(a * 2 + phase) * .21 + np.cos(a * 3 - phase) * .097
    ribs = np.cos(3. * angle + .8) * .057 + .027 * np.sin(7 * angle + phase)
    gap = gauss(np.cos(angle - .4) + .13, -.03, .125) * gauss(x, -1.61, 1.56)
    tendon = gauss(x, 5.6, 1.5) * (.08 * np.cos(5 * angle + phase) + .08 * np.sin(3 * angle))
    seam = -.072 * gauss(cuff, 4.42, .105) + .097 * gauss(cuff, 4.8, .24)
    seam -= .084 * gauss(cuff, 3.83, .146)
    r = 1 + ribs + tendon + seam - gap * .107
    y = ry * r * signed(np.cos(a), .91) + .14 * np.sin(.75 * x + phase)
    z = rz * r * signed(np.sin(a), .94) + .16 * np.sin(.74 * x - phase) - .082 * x
    z += .069 * y * np.cos(x * .73)
    x += weight * (.11 * np.cos(3 * a + phase) + .15 * np.sin(a + phase))
    p = np.stack((x, y, z), -1)
    p = randomize(p, .125, .805, seed)
    p = randomize(p, .062, .29, seed + 10)
    p = randomize(p, .027, .132, seed + 20)
    # Colour modulates the shared seamless skin texture at anatomical landmarks.
    caramel = noise(p, 1.19, seed)
    tinting = 1.01 + .134 * caramel + .061 * noise(p, .27, seed + 55) - .17 * gap
    tinting += (.06 * np.sin(a) - .1) + .073 * np.sin(phase)
    sweet = np.clip((cuff - 4.74) * .67, 0., 1.)
    c = tint(mix("fffaf3", "ffeece", .51 * sweet), tinting)
    glaze = dish.glaze("Reduced soy" if roasted else "Poached skin", 1.,
                       paint.poultry(roasted), .68 if roasted else .55)

    def place(points):
        return turn(points * scale, yaw, pitch, roll) + position

    # Put the seam on the underside. Along the shaft the texture follows
    # the grain of the flesh rather than stretching over the bone.
    dish.add("chicken", glaze, place(p), c, (u + .103 * seed, .09 * x + seed * .15))
    detail = dish.glaze("Amber tendons" if roasted else "Stock tendons", .95, paint.skin("meat"), .61)
    for i in range(4):
        turn_angle = 1.18 * i + phase * .6
        qs = np.linspace(3.65 + i * .18, 7.91 - (i % 2) * .36, 12)
        thickness = (1.15 - .36 * (qs - 4.)) * .89
        thickness = np.clip(thickness, .47, 1.47)
        tendon_y = thickness * np.cos(turn_angle) + .14 * np.sin(.75 * qs + phase)
        tendon_z = thickness * np.sin(turn_angle) + .16 * np.sin(.74 * qs - phase) - .082 * qs
        path = np.column_stack((qs, tendon_y, tendon_z))
        widths = np.sin(np.linspace(0., np.pi, len(qs))) ** .66
        flesh = loft(path, np.stack((widths * (.179 + i * .016), widths * .22), -1), 8)
        flesh = randomize(flesh, .035, .16, seed + i)
        tone = mix("8b421a" if roasted else "d0a365", "ffd08a" if roasted else "ffdfaa",
                   .42 + .24 * noise(flesh, .54, seed + i))
        dish.add("chicken", detail, place(flesh), tone)
    # Asymmetric knuckles emerge through the lacquered skin at one end.
    for i in (-1, 1):
        p = oval(8, 12, .77) * (.52, .427, .548) + (8.06 + i * .062, i * .36, -.585)
        p = randomize(p, .071, .24, seed + i * 10)
        amber = "a0521b" if roasted else "ca9b6b"
        c = mix(amber, "ffe1ac", .52 + .26 * noise(p, .32, seed) + .24 * (p[..., 0] - 8.09))
        dish.add("chicken", detail, place(p), c)
    # Ragged skin folds by the proximal joint.
    for i in range(3):
        a = phase + i * 1.93
        p = oval(7, 11, .83) * (.652, .62, .46)
        p = turn(p, roll=np.rad2deg(a)) + (-2.34, .934 * np.cos(a), .75 * np.sin(a))
        p = randomize(p, .115, .34, seed + i)
        dish.add("chicken", glaze, place(p), tint("fff1df", .85 + .11 * noise(p, .22, i)))


def wing(dish, position, yaw, pitch, seed, scale=1., roasted=True, roll=0.):
    """A folded wing flat with a shallow trough between the paired bones."""
    rows, cols = 36, 32
    u, t = uv(rows, cols)
    a = TAU * u
    angle = seed * 1.4
    width = np.sin(np.pi * t).clip(0, 1) ** .36
    width[[0, -1]] = 0.
    x = (t - .5) * 7.66
    y = 2.04 * width * (.97 + .149 * np.sin(x + angle)) * signed(np.cos(a), .89)
    y += .28 * np.cos(.84 * x + angle)
    grooves = .287 * np.exp(-((y - .31 * np.sin(.81 * x + angle)) / .39) ** 2)
    z = width * (1.41 + .21 * np.cos(x * 1.38 + angle) - grooves) * np.sin(a)
    z += .34 * np.sin(.65 * x + angle) + y * .18
    x += .26 * y + width * .17 * np.sin(a * 4 + 3 * x)
    p = np.stack((x, y, z), -1)
    p = randomize(p, .15, .62, seed)
    p = randomize(p, .074, .233, seed + 15)
    p = randomize(p, .029, .107, seed - 27)
    glaze = dish.glaze("Reduced soy" if roasted else "Poached skin", 1.,
                       paint.poultry(roasted), .68 if roasted else .55)
    color = tint("fff2db", .97 + .142 * noise(p, .8, seed + 10) - grooves * .53)
    dish.add("chicken", glaze, turn(p * scale, yaw, pitch, roll) + position, color,
             (u + .24 * seed, t * .814 + .32 * seed))
    for i in (-1, 1):
        for j in (-1, 1):
            p = oval(7, 10, .835) * (.74, .66, .56)
            p += (3.29 * i + .16 * j, .62 * j + .28 * np.cos(2.77 * i + angle),
                  .34 * np.sin(2.14 * i + angle) + .17 * j)
            p = randomize(p, .116, .346, i + j * 5 + seed)
            c = tint("ffefdb", .968 + .206 * noise(p, .54, seed + 100))
            dish.add("chicken", glaze, turn(p * scale, yaw, pitch, roll) + position, c)


def reduced_sauce(dish):
    # A thin reduction with an amber, almost translucent feather at the edge.
    radii = [0., .6, .9, .984, .998, 1., .993, .98, .951, .9, .84, .77, .68, .57, .44, .33, .18, 0.]
    heights = [.563, .568, .602, .646, .685, .727, .765, .79, .798, .801, .804, .804, .803,
               .801, .802, .802, .802, .802]
    r = np.array(radii)[:, None]
    a, _ = uv(len(radii)-1, 116)
    a *= TAU
    irreg = np.sin(4 * a) + .47 * np.cos(7 * a) + .22 * np.sin(19 * a) + .1 * np.cos(29 * a)
    radius = r * (1. + .034 * irreg)
    x = 9.7 * np.cos(a) * radius - .56
    y = 8.58 * np.sin(a) * radius - .98
    p = np.stack((x, y, np.broadcast_to(np.array(heights)[:, None], x.shape)), -1)
    p[7:-1, :, 2] += .006 * noise(p[7:-1], .611, 83)
    color = mix("461304", "d57119", np.clip((r - .921) * 14, 0, 1) ** 1.32)
    shade = tint(color, 1 + .214 * noise(p, 1.23, 28))
    mat = dish.glaze("Soy and vinegar", .92, paint.liquid(True), .3)
    dish.add("soy", mat, p, shade, (.056 * x, -.056 * y))
    oil = dish.glaze("Pooled glaze", .151)
    rng = dish.rng
    for i in range(64):
        angle = rng.uniform(-np.pi, .06)
        d = rng.uniform(.84, 1.)
        x, y = d * 9.67 * np.cos(angle) - .56, d * 8.58 * np.sin(angle) - .98
        size = rng.uniform(.034, .138)
        if np.hypot(x, y) < 9.89:
            pos = np.array((x, y, .78 if d < .966 else .73))
            dish.add("soy", oil, pos + oval(3, 6) * (size, size * .87, .047),
                     mix("742500", "e78017", rng.uniform(.03, .94)))


def garlic_and_pepper(dish):
    tree = dish.tree()
    spots = [(-4.38, -4.64), (-2.39, -4.49), (1.04, -1.8), (.62, -1.4), (-1.1, -1.32),
             (-3.36, 1.), (-4.2, 5.6), (5.22, -3.54), (6.84, -2.24), (1.51, -7.58),
             (3.88, -5.99), (-7.18, -3.11), (-4.65,-6.84), (-1.75, -7.42), (-7.6, 2.)]
    for i, (x, y) in enumerate(spots):
        scatter(dish, "garlic", (x, y, 0.), .37, (.285, .175, .14), 4, "ecaa4c", i + 86, tree)
        scatter(dish, "pepper", (x, y, 0.), .61, (.114, .101, .101), 3, "321d0c", i + 210,
                tree, .45)
    # Larger split peppercorns sit a little proud of the glaze.
    mat = dish.glaze("Cracked peppercorn", 1., paint.skin("root"), 1.4)
    for i in range(38):
        x, y = spots[i % len(spots)]
        x, y = (x, y) + dish.rng.normal(0., .69, 2)
        hit, n, *_ = tree.ray_cast((x, y, 20.), (0., 0., -1.))
        if hit is None or n[2] < .41 or hit[2] < .74:
            continue
        p = oval(5, 8) * (.174, .189, .152) * dish.rng.uniform(.72, 1.1)
        p = randomize(p, .022, .079, i + 34)
        c = tint("24180e", 1. + .253 * noise(p, .075, i))
        if i % 3 == 0:
            p[..., 2] = np.minimum(.038, p[..., 2])
            c = mix(c, "9b7651", p[..., 2] > .034)
        p = turn(p, *dish.rng.uniform(-57, 57, 3))
        dish.add("pepper", mat, p + np.array(hit) + np.array(n) * .073, c)


def adobo(dish):
    serveware(dish, glaze="345b50")
    reduced_sauce(dish)
    rice(dish, (5.17, 4.145), (4.85, 4.72, 4.6))
    drum(dish, (-4.47, -4.33, 3.015), -18, -4.9, 2)
    drum(dish, (-3.62, 5.08, 2.89), -137, -5.7, 8, .972, roll=-18)
    wing(dish, (5.71, -3.15, 2.37), 39, 5., 41, 1.05, roll=-18)
    wing(dish, (-.73, .48, 2.24), 88, -8., 36, .951, roll=15)
    wing(dish, (-.43, 3.98, 4.48), 63, -11., 55, .85, roll=17)
    drum(dish, (1.16, -1.89, 5.17), 155, -6., 19, .974, roll=13)
    garlic_and_pepper(dish)
    blade(dish, "bay", (-1.56, 1.48, 6.23), 6.41, 2.23, 46, "acaa4d", arch=.61,
          rise=-1.72, twist=.25, seed=2, rows=26, cols=20)
    blade(dish, "bay", (-1.48, 1.42, 6.18), 5.93, 2.10, 118, "9c993f", arch=.28,
          rise=-1.11, twist=.3, seed=8, rows=26, cols=20)
