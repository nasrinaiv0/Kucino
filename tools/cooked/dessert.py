"""One glass of a two-serving halo-halo batch. All layers are solid volumes."""

import numpy as np

from model import TAU, UP, direction, loft, mix, noise, oval, randomize, signed, tint, turn, uv
from kitchen import scatter
import paint


def bowl(dish):
    """Fluted sundae goblet with a low stem, rolled lip and weighted foot."""
    profile = [
        (0,.206), (2.56,.192), (3.97,.085), (4.18,.021), (4.351,.0), (4.484,.056),
        (4.535,.164), (4.482,.283), (4.348,.351), (3.127,.489), (1.96,.727),
        (1.344,.954), (1.187,1.131), (1.085,1.467), (1.078,1.77), (1.13,1.96),
        (1.363,2.163), (1.602,2.463), (1.995,2.755), (2.675,3.086), (3.33,3.489),
        (3.993,3.998), (4.489,4.501), (5.057,5.291), (5.523,6.355), (5.941,7.52),
        (6.232,8.78), (6.427,10.0), (6.523,11.063), (6.556,11.194), (6.521,11.264),
        (6.44,11.295), (6.365,11.251), (6.313,11.168), (6.231,10.078), (6.032,8.833),
        (5.747,7.61), (5.329,6.45), (4.86,5.425), (4.287,4.688), (3.522,4.024),
        (2.785,3.623), (2.18,3.48), (1.397,3.441), (0.,3.423)]
    a = TAU * uv(len(profile)-1, 96)[0]
    r, h = np.array(profile).T[:, :, None]
    flutes = .051 * np.sin(a * 24) * np.clip(1. - ((h - 5.25) / 4.17) ** 2, 0., 1.)
    flutes[32:] = 0.
    rad = r + flutes
    p = np.stack((rad * np.cos(a), rad * np.sin(a), h + 0. * a), -1)
    colors = tint("e8f8ff", .96 + .064 * np.sin(a * 24))
    colors[:21] *= (.74, .87, .92)
    colors[29:34] *= (.62, .847, .92)
    dish.add("vessel", dish.glaze("Sundae glass", .079, alpha=.129), p, colors)
    dish.cup_profile = np.array(profile[:31:-1])[:, ::-1]
    # Greater optical path length through the lip and the edge of the foot.
    for radius, z, width in ((6.441, 11.213, .114), (4.392, .151, .142), (1.208, 1.27, .129)):
        a = np.linspace(0., TAU, 86)
        path = np.stack((radius * np.cos(a), radius * np.sin(a), z + a * 0.), -1)
        size = np.full((len(a), 2), width)
        size[[0, -1]] = 0.
        rim = loft(path, size, 7)
        dish.add("vessel", dish.glaze("Thick glass", .105, alpha=.29), rim, "b2d4d9")


def shaved_ice(dish):
    section = [(0., 3.455), (1.573, 3.494), (2.187, 3.539), (2.639, 3.629),
               (3.01, 3.876), (3.448, 4.198), (3.94, 4.637), (4.302, 5.091),
               (4.673, 5.575), (4.91, 6.09), (5.097, 6.69), (5.161, 7.096),
               (4.95, 7.395), (4.29, 7.654), (3.21, 7.96), (2.569, 8.26),
               (1.4, 8.756), (0., 8.95)]
    a = uv(len(section)-1, 48)[0] * TAU
    r, h = np.array(section).T[:, :, None]
    p = np.stack((r * np.cos(a), r * np.sin(a), h + 0. * a), -1)
    p = randomize(p, .112, .38, 33)
    pigment = mix("fff8e8", "bbb3d7", .25 + .27 * noise(p, .48, 45))
    mat = dish.glaze("Shaved ice", .863, paint.ice(), 1.08)
    dish.add("ice", mat, p, pigment, (a * 1.17, h * .21))
    rng = dish.rng
    for i in range(240):
        h = rng.uniform(4., 7.24)
        r = np.interp(h, (4., 4.6, 5.3, 6.35, 7.24), (3.089, 3.876, 4.445, 5.029, 5.24))
        center = direction(i * 137.508) * r + h * UP
        q = oval(3, 5, .56) * rng.uniform(.123, .359, 3)
        q = randomize(q, .069, .18, i + 6)
        c = mix("e8f5ff", "ffecdd", rng.uniform(0, 1))
        dish.add("ice", mat, turn(q, *rng.uniform(0, 360, 3)) + center, c)


def sweets(dish):
    """Syrup-coated chickpeas, mung beans, cubes and palm fruits."""
    rng = dish.rng
    peas = dish.glaze("Chickpeas", .218)
    red = dish.glaze("Red mung beans", .203)
    for i in range(70):
        h = rng.uniform(7.04, 8.64)
        center = direction(137.51 * i) * (4.716 + .28 * (h - 7.) + rng.normal(0., .062)) + UP * h
        q = oval(6, 8, .832) * (.486, .492, .478)
        q[..., 0] += .198 * np.exp(-((q[..., 2] - .26) / .16) ** 2 - (q[..., 1] / .23) ** 2)
        q = randomize(q, .076, .225, i)
        hue = mix("a35816", "ffc054", .51 + .29 * noise(q, .28, i))
        dish.add("chickpeas", peas, turn(q, *rng.uniform(0., 360., 3)) + center, hue)
    for i in range(143):
        a = 137.51 * i + 2.
        h = rng.uniform(8.236, 9.787) + .175 * np.sin(np.deg2rad(a) * 3)
        center = direction(a) * (5.274 + .145 * (h - 8.)) + UP * h
        q = oval(4, 6) * (.447, .298, .284)
        q[..., 1] -= .76 * q[..., 0] ** 2
        q = randomize(q, .024, .164, i)
        hue = mix("690e0a", "b53525", rng.uniform(.03, .83) + .14 * noise(q, .148, i))
        dish.add("mung", red, turn(q, a + 90., rng.uniform(-51., 51.), 14.) + center, hue)
    jelly = dish.glaze("Nata de coco", .165)
    for i in range(32):
        a = i * 137.51
        z = 10.271 + .413 * np.sin(np.deg2rad(a * 3.)) + rng.normal(0., .227)
        center = direction(a) * (5.338 + rng.normal(0., .105)) + z * UP
        q = oval(8, 12, .315) * rng.uniform(.46, .671, 3)
        q = randomize(q, .045, .285, i + 6)
        c = mix("fffcf3", "ffe8c4", .65 + .437 * noise(q, .462, 17))
        dish.add("nata", jelly, turn(q, *rng.uniform(0., 40., 3)) + center, c)
    fruit = dish.glaze("Kaong", .133)
    for i in range(33):
        a = i * 137.51
        h = 11.074 + .384 * np.cos(np.deg2rad(a * 2)) + rng.uniform(-.29, .485)
        center = direction(a) * (5.24 + rng.uniform(-.74, .61)) + h * UP
        p = oval(6, 9, .773) * (.803, .532, .486)
        p[..., 2] += .33 * p[..., 0] ** 2
        p = randomize(p, .081, .32, i)
        hue = "bd140f" if np.sin(np.deg2rad(a * 2 + 9)) > -.1 else "18803f"
        c = tint(hue, .91 + .179 * noise(p, .32, i))
        dish.add("kaong", fruit, turn(p, a + 77., rng.normal(0, 19.), 66.) + center, c)
    for i in range(9):
        a = i * 137.51
        offset = direction(a) * rng.uniform(.13, 1.32)
        center = np.array((.61, -3.85, 11.517) if i < 5 else (1.81, 3.47, 11.526)) + offset
        p = oval(10, 15, .84) * (1.24, 1.31, 1.123)
        p = randomize(p, .177, .352, i)
        c = mix("401035", "934187", .46 + .32 * noise(p, .24, i))
        dish.add("ube_jam", dish.glaze("Purple yam jam", .819, paint.skin("root"), 1.18), p + center, c)


def milk(dish):
    """Pale evaporated milk inside the nuts and jellies, with a gently pooled top."""
    a, t = uv(16, 64)
    a *= TAU
    profile = [(0., 6.763), (3.41, 6.905), (4.929, 7.237), (5.04, 7.837), (5.171, 8.341),
               (5.277, 8.863), (5.33, 9.531), (5.517, 9.992), (5.65, 10.361), (5.766, 10.646),
               (5.748, 10.754), (5.451, 10.836), (4.815, 10.797), (4.066, 10.784),
               (3.126, 10.875), (1.89, 10.873), (0., 10.911)]
    r, h = np.array(profile).T[:, :, None]
    p = np.stack((r * np.cos(a), r * np.sin(a), h + 0. * a), -1)
    p = randomize(p, .105, .629, 36)
    c = mix("f6edcf", "c68a93", .22 + .173 * noise(p, 1.07, 42))
    dish.add("milk", dish.glaze("Evaporated milk", .186), p, c)


def ube_scoop(dish):
    """Spoon tracks along one flank and a rough skirt of turned-over ice cream."""
    center = np.array((-2.17, .377, 13.143))
    a, t = uv(43, 58)
    a *= TAU
    q = oval(43, 58)
    base = q * (3.145, 3.168, 3.07)
    d = .144 * noise(base, .816, 75) + .1 * noise(base, .34, 83)
    track = t + .037 * np.cos(2. * a) + .018 * np.sin(7.2 * a) + .013 * noise(base, .28, 7)
    d -= .185 * np.exp(-((track - .497) / .016) ** 2) + .112 * np.exp(-((track - .569) / .024) ** 2)
    d += .19 * np.exp(-((t - .334) / .056) ** 2)
    p = base + q * d[..., None]
    p = randomize(p, .066, .172, 74)
    p[0], p[-1] = p[0, 0], p[-1, 0]
    color = tint("fff5ff", 1. + .073 * noise(p, .796, 17))
    mat = dish.glaze("Ube ice cream", .98, paint.frozen(), .781)
    dish.add("ube_ice", mat, p + center, color, (a / TAU * 2., t))
    rng = dish.rng
    for i in range(30):
        a = i * 12. + rng.uniform(-4., 4.)
        offset = direction(a) * rng.uniform(2.5, 2.901) - UP * rng.uniform(1.31, 1.718)
        q = oval(6, 9, .68) * (.57, .582, .39)
        q = randomize(q, .157, .274, i)
        dish.add("ube_ice", mat, q + center + offset, tint("fff3ff", rng.uniform(.89, 1.)))


def leche_flan(dish):
    """One block of soft-set custard with a separate reflective caramel coating."""
    center = (2.86, -.84, 12.447)
    def place(points):
        return turn(points, -19., -4., 7.) + center
    p = oval(20, 28, .263) * (2.196, 2.04, 2.071)
    p[..., :2] *= (1. + .028 * p[..., 2:])
    p = randomize(p, .054, .681, 68)
    hue = mix("fedb84", "e88625", np.clip((p[..., 2]-1.39) * 1.61, 0., 1.))
    mat = dish.glaze("Egg custard", .942, paint.custard(), .62)
    dish.add("flan", mat, place(p), hue, (.244 * p[..., 0] + .15 * p[..., 2], -.23 * p[..., 1]))
    p = oval(14, 40, .281) * (2.28, 2.099, .144)
    p[..., 2] += 2.031
    p = randomize(p, .028, .477, 23)
    a = np.arctan2(p[..., 1], p[..., 0])
    melt = np.exp(-((a + 1.83) / .138) ** 2) + .84 * np.exp(-((a - .69) / .194) ** 2)
    p[..., 2] -= melt * np.clip((2.06 - p[..., 2]) * 6.24, 0, 1) * .58
    p[0], p[-1] = p[0, 0], p[-1, 0]
    hue = mix("813109", "d06a14", .48 + .216 * noise(p, .73, 33))
    dish.add("flan", dish.glaze("Caramel", .144), place(p), hue)


def halo(dish):
    bowl(dish)
    shaved_ice(dish)
    milk(dish)
    sweets(dish)
    ube_scoop(dish)
    leche_flan(dish)
    tree = dish.tree(["ube_ice", "flan", "ube_jam", "kaong"])
    for i, center in enumerate([(-2.51, -.42, 0.), (-2.34, -.89, 0.), (2.21, .37, 0.), (.53, -2., 0.)]):
        scatter(dish, "pinipig", center, .918, (.266, .114, .058), 22, "dcb348", 119 + i, tree, .43)
