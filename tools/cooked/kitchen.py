"""Shared serving ware, grains and leaves. Dimensions in centimetres."""

import numpy as np

from model import TAU, UP, direction, loft, mix, noise, oval, randomize, rgb, tint, turn, unit, uv
import paint


def serveware(dish, depth=0, glaze="315448", radius=14.):
    """Throw the foot, belly, rounded lip and shallow well from one continuous profile."""
    if depth:
        section = [(0,.28), (3,.28), (4.42,.29), (4.54,.21), (4.62,.04), (4.7,0),
                   (4.95,0), (5.06,.07), (5.18,.32), (5.5,.44), (6.36,.78),
                   (7.24,1.31), (8.1,2.05), (8.83,2.98), (9.47,4.18), (9.86,5.39),
                   (10.1,6.42), (10.15,6.58), (10.13,6.67), (10.045,6.73),
                   (9.95,6.73), (9.87,6.68), (9.82,6.58), (9.74,6.24), (9.63,5.74),
                   (9.35,4.63), (9.,3.71), (8.41,2.71), (7.5,1.81), (6.18,1.05),
                   (4.89,.78), (3.,.69), (0,.67)]
        scale = np.array((radius / 10.15, radius / 10.15, depth / 6.73))
        outer, lip = 17, 19
    else:
        section = [(0,.21), (4.8,.21), (7.93,.22), (8.14,.15), (8.2,.035), (8.31,0),
                   (8.57,0), (8.69,.04), (8.79,.17), (9.,.25), (10.,.34),
                   (11.4,.6), (12.54,1.04), (13.55,1.56), (13.92,1.85), (14.,1.99),
                   (13.986,2.07), (13.925,2.13), (13.83,2.155), (13.73,2.14),
                   (13.61,2.08), (13.41,1.964), (12.8,1.62), (11.75,1.16),
                   (10.7,.84), (10.,.68), (9.36,.62), (8.6,.602), (7.,.585),
                   (5.,.57), (3.,.56), (0,.55)]
        scale = np.array((radius / 14., radius / 14., 1.))
        outer, lip = 16, 18
    u, v = uv(len(section) - 1, 112)
    a = TAU * u
    r, h = np.array(section).T[:, :, None]
    ring = r * (1. + .0012 * np.sin(a * 3) + .00075 * np.cos(a * 7 + .4))
    p = np.stack((np.cos(a) * ring, np.sin(a) * ring,
                  h + np.maximum(0., h - .4) * (.004 * np.sin(3 * a + .22) + .003 * np.cos(6 * a))), -1)
    p[-1] = (0., 0., h[-1, 0])
    colors = np.broadcast_to(rgb("f6efdf"), p.shape).copy()
    colors[:outer] = rgb(glaze)
    colors[:4] = rgb("d3bc9b")
    colors[4:8] = rgb("b79670")
    # The lip is the same cream glaze as the well. No painted rim line.
    colors[outer] = rgb("eee4cf")
    colors[lip - 1:lip + 2] = rgb("f6efdf")
    colors *= (1. + .017 * noise(p, 1.47, 15)[..., None])
    material = dish.glaze("Speckled stoneware", .93, paint.stoneware(), .73, ao=.58)
    dish.add("vessel", material, p * scale, colors, (u * 5, v))
    if not depth:
        # Interpolate the actual interior contour, from centre to lip.
        dish.plate_profile = np.array(section[:lip:-1]) * scale[[0, 2]]



def soup(dish, group, hue, level=5.68, radius=9.68, thickness=1., depth=5., droplets=True):
    """Convex meniscus, irregular rim and secondary oil beads on a solid liquid volume."""
    profile = [(0, level-depth), (.49, level-depth), (.635, level-depth * .94),
               (.775, level-depth * .8), (.854, level-depth * .659), (.92, level-depth * .483),
               (.972, level-depth * .244), (1., level), (.995, level+.043),
               (.98, level+.007), (.919, level), (.785, level), (.63, level),
               (.494, level), (.335, level), (.21, level), (0, level)]
    u, v = uv(len(profile) - 1, 80)
    r, z = np.array(profile).T[:, :, None]
    x, y = np.cos(TAU * u) * r * radius, np.sin(TAU * u) * r * radius
    p = np.stack((x, y, z + 0 * u), -1)
    p[9:-1, :, 2] += .017 * noise(p[9:-1], 1.)
    base = tint(hue, 1 + .059 * noise(p, 1.45, 19) + .136 * (r > .92))
    mat = dish.glaze("Broth", min(1., .82 + thickness * .15), paint.liquid(thickness > 1.), .52, ao=.73)
    dish.add(group, mat, p, base, (.085 * x, -.085 * y))
    if droplets:
        rng = dish.rng
        oil = dish.glaze("Oil droplets", .13)
        for _ in range(72):
            center = direction(rng.uniform(0, 360)) * radius * rng.uniform(.6, .96)
            s = rng.uniform(.036, .16)
            center[2] = level + rng.uniform(-.006, .014)
            shade = mix(hue, "ffae38", rng.uniform(.13, .59))
            dish.add(group, oil, center + oval(3, 6) * (s, s, .032), shade)


def rice(dish, center, size=(4.8, 4.61, 4.35), count=1095, floor=.61):
    """A loose mound of steamed rice with plump grains and a few fallen grains."""
    rng = dish.rng
    center = np.array((*center, floor))
    size = np.array(size)
    # Cooked starch scatters light between adjoining grains. Reduce contact
    # contrast on this material only to retain the milky, moist appearance.
    bulk = dish.glaze("Steamed rice", .352, ao=.39)

    def surface(a, t):
        # An irregular hemispherical surface, displaced in object space.
        r = (1 - t ** 2) ** .43
        p = np.stack((r * np.cos(a), r * np.sin(a), t), -1) * size
        norm = unit(p / size ** 2)
        delta = .17 * noise(p, .71, 123) + .066 * noise(p, .22, 231)
        return center + p + delta[..., None] * norm, norm

    u, v = uv(17, 64)
    p, n = surface(u * TAU, np.clip(v * 1.087 - .087, 0, 1))
    p -= .067 * n
    p[0] = center
    p[1, :, 2] -= .023
    shade = tint("fcf9ed", .978 + .046 * noise(p, .27, 39))
    dish.add("rice", dish.glaze("Milled grains", 1., paint.starch(), .58, ao=.32),
             p, shade, (u * 4., v))
    a = np.arange(count) * 2.39996 + rng.normal(0., .014, count)
    t = np.clip((np.arange(count) + .5) / count + rng.normal(0., .015, count), 0., 1.)
    spots, normals = surface(a, t)
    pattern = oval(4, 6, .839)
    for i in range(count + 46):
        if i < count:
            n = normals[i]
            pos = spots[i] + n * rng.uniform(-.104, .041)
            b = unit(np.cross(n, rng.normal(0, 1, 3)))
            c = np.cross(n, b)
        else:
            rad = rng.uniform(1., 1.33)
            d = direction(rng.uniform(0., 360.))
            pos = center + size * rad * d
            if np.linalg.norm(pos[:2]) > 10.45:
                continue
            pos[2] += .1 + .08 * (np.linalg.norm(pos[:2]) > 9.8)
            n, b = UP, direction(rng.uniform(0., 360.))
            c = np.cross(n, b)
        half = rng.uniform(.297, .421)
        wide = rng.uniform(.133, .166)
        dots = pattern @ np.array((wide * c, wide * .97 * n, half * b))
        dots += (.039 * pattern[..., 2:] ** 2 * rng.uniform(-1., 1.)) * c
        shade = tint("fff9eb", rng.uniform(.915, 1.015) + .032 * pattern[..., 1])
        dish.add("rice", bulk, pos + dots, shade)


def blade(dish, group, position, length, width, angle, hue, arch=.2, rise=0., twist=.25,
          seed=0, wrinkles=.1, rows=20, cols=12, stem=.14, matte=False):
    """Thin curled solid leaf with longitudinal fold, wavy margin and vein mapping."""
    u, t = uv(rows, cols)
    a = TAU * u
    f = np.sin(t * np.pi).clip(0., 1.) ** .78
    edge = .5 * width * f * (1. + .3 * (.5 - t)) * (1. + .045 * np.sin(24 * t + seed))
    side = np.cos(a)
    x = t * length
    y = side * edge + .074 * width * np.sin(5 * t + seed)
    wave = wrinkles * (np.sin(22 * t + 2 * side + seed) + .55 * np.sin(36 * t - side))
    z = arch * np.sin(t * np.pi) + t * rise + edge * (.14 * np.abs(side) ** .67 +
                                                      side * twist * np.cos(t * 3 + seed))
    z += f * (wave * side ** 2 + .042 * np.sin(a))
    p = turn(np.stack((x, y, z), -1), angle) + position
    c = tint(hue, .94 + .132 * noise(p, .84, seed) + .071 * noise(p, .19, seed + 1))
    c = mix(c, "c2a855", .21 * np.abs(side) ** 13)
    mat = dish.glaze("Wilted greens" if matte else "Bay leaf",
                     1. if matte else .8, paint.leaf(), .69)
    dish.add(group, mat, p, c, (.5 + .49 * side, t))
    if stem:
        rib = p[:, cols // 4].copy()
        rib[:, 2] += .007
        thickness = .037 * np.linspace(1., .23, len(rib)) * min(1., width / 1.5)
        thickness[[0, -1]] = 0
        vein = loft(rib, np.stack((thickness, thickness * .74), -1), 5)
        dish.add(group, dish.glaze("Stem", .31), vein, mix(hue, "edda83", .41))
        root = np.array(position) + turn((0, y[0,0], 0), angle)
        path = np.linspace(root - direction(angle) * stem * length, root + direction(angle) * .13, 5)
        radii = np.array([0., .052, .06, .043, 0.])
        dish.add(group, dish.glaze("Stem", .31), loft(path, np.stack((radii, radii), -1), 7),
                 mix(hue, "bf984c", .55))


def scatter(dish, group, center, spread, size, amount, hue, seed=9, ground=None, rough=.3, radius=10.38):
    """Small broken fragments following the actual surface under each one."""
    rng = np.random.default_rng(seed)
    mat = dish.glaze(group + " fragments", rough)
    template = oval(3, 5, .63)
    for i in range(amount):
        x, y = np.array(center[:2]) + rng.normal(0, spread, 2)
        z = center[2]
        normal = UP
        if ground is not None:
            hit, normal, *_ = ground.ray_cast((x, y, 22.), (0., 0., -1.))
            if hit is None or normal[2] < .32:
                continue
            normal = np.array(normal)
            z = hit[2]
        if x * x + y * y > radius ** 2:
            continue
        q = template * size * rng.uniform(.48, 1.24, 3)
        q = randomize(q, min(size) * .18, min(size) * .76, i + seed)
        p = turn(q, *rng.uniform(0, 360, 3)) + (x, y, z) + min(size) * .3 * normal
        c = tint(hue, rng.uniform(.78, 1.12) + .072 * noise(p, .13, i))
        dish.add(group, mat, p, c)
