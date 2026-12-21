"""Artusi's strained lemon ice and Soyer's compote of pears."""

import numpy as np
from scipy.interpolate import PchipInterpolator

from model import TAU, UP, direction, loft, mix, noise, oval, randomize, rgb, tint, turn, uv
import paint


def porcelain(dish, section, cols, rim, foot, tones, ridges, scallop):
    """Turned profiles with shallow moulded ribs and narrow painted bands."""
    u, t = uv(len(section) - 1, cols)
    a = TAU * u
    r, h = np.array(section).T[:, :, None]
    relief = np.sin(np.linspace(0, np.pi, rim - foot + 1))[:, None]
    flutes = np.zeros_like(a)
    flutes[foot:rim+1] = relief * (np.cos(ridges * a[foot:rim+1]) * .064)
    r = r + flutes
    lip = (r / np.max(r)) ** 14
    h = h + scallop * lip * np.cos(ridges * a)
    p = np.stack((r * np.cos(a), r * np.sin(a), h), -1)
    colors = np.broadcast_to(rgb("faf6ec"), p.shape).copy()
    for start, end, hue in tones:
        colors[start:end] = rgb(hue)
    colors = tint(colors, .986 + .014 * noise(p, .72, 6) + .43 * flutes)
    material = dish.glaze("Glazed porcelain", .83, paint.stoneware(), .32, ao=.58)
    dish.add("vessel", material, p, colors, (u * 5., t * 1.45))


def lemon_ice(dish, center, size, angles, seed):
    """Softly compressed oblong scoops retain spoon ridges and rough lower edges."""
    mat = dish.glaze("Churned lemon ice", 1., paint.gelato(), .69)
    u, t = uv(39, 54)
    q = oval(39, 54, .93)
    p = q * size
    a = TAU * u
    track = t + .097 * np.cos(1. * a + seed) + .024 * np.sin(5. * a) + .014 * noise(p, .381, seed)
    d = .128 * noise(p, .619, seed) + .089 * noise(p, .242, seed + 4)
    d += .093 * np.sin(7 * a + seed) * np.exp(-((t - .27) / .117) ** 2)
    for offset, depth in ((.367, .121), (.43, .091), (.486, .048), (.661, .072)):
        d -= depth * np.exp(-((track - offset) / .018) ** 2)
    p += q * d[..., None]
    p[..., 2] += .086 * p[..., 0] - .057 * p[..., 1] ** 2
    p = randomize(p, .063, .131, seed)
    p[0], p[-1] = p[0,0], p[-1,0]
    c = mix("fffbe3", "f4d967", .12 + .139 * noise(p, .791, seed) + .22 * (1. - t))
    place = lambda xyz: turn(xyz, *angles) + center
    dish.add("lemon", mat, place(p), c, (u * 2, t))
    rng = dish.rng
    for i in range(37):
        angle = 360. * i / 37 + rng.uniform(-4., 4.)
        towards = direction(angle)
        outer = towards * np.array(size) * rng.uniform(.78, .968)
        outer -= UP * size[2] * rng.uniform(.37, .64)
        lump = oval(7, 9, .77) * rng.uniform(.229, .435, 3)
        lump = randomize(lump, .09, .163, seed + i)
        shade = tint("fffae4", rng.uniform(.925, .99) + .042 * noise(lump, .17, seed + i))
        dish.add("lemon", mat, place(lump + outer), shade)


def gelato(dish):
    profile = [
        (0.,.163), (1.91,.151), (2.89,.061), (3.15,.0), (3.425,.016), (3.51,.089),
        (3.517,.174), (3.443,.231), (3.347,.273), (2.941,.317), (1.916,.539), (1.45,.738),
        (1.095,1.057), (.953,1.345), (.946,1.77), (1.013,1.912), (1.189,2.042),
        (1.31,2.19), (1.269,2.369), (1.179,2.482), (1.248,2.651), (1.523,2.921),
        (2.308,3.197), (3.011,3.534), (3.72,4.024), (4.203,4.501), (4.654,5.13),
        (5.029,5.863), (5.24,6.48), (5.381,6.814), (5.384,6.923), (5.297,6.985),
        (5.18,6.959), (5.084,6.861), (4.981,6.567), (4.758,5.973), (4.364,5.199),
        (3.805,4.517), (3.051,3.979), (2.154,3.611), (1.245,3.414), (0.,3.395)]
    bands = [(0,6,"245757"), (6,8,"c99e52"), (8,17,"255c60"), (17,18,"cca65e"),
             (18,29,"215960"), (29,30,"2b7376"), (30,32,"c39344"), (32,33,"f2cd77")]
    porcelain(dish, profile, 120, 30, 21, bands, 20, .068)
    dish.cup_profile = np.array(profile[:31:-1])[:, ::-1]
    # A dense base fills the cup beneath the three small scoops.
    p = oval(14, 32, .833) * (4.24, 4.25, 1.413) + (0., 0., 5.473)
    p = randomize(p, .138, .35, 43)
    p[..., :2] *= np.clip((p[..., 2:] - 3.) * .156 + .58, .72, 1.)
    mat = dish.glaze("Churned lemon ice", 1., paint.gelato(), .69)
    dish.add("lemon", mat, p, "f7e7ae")
    lemon_ice(dish, (-1.959, -1.221, 7.312), (2.405, 2.14, 2.144), (31, -8, 19), 4)
    lemon_ice(dish, (2.014, -.858, 7.182), (2.297, 2.251, 2.113), (81, 3, -25), 11)
    lemon_ice(dish, (-.439, 1.518, 8.272), (2.573, 2.283, 2.201), (-23, 13, -11), 41)


def pear_half(dish, center, yaw, pitch, roll, scale, seed):
    """Peeled half from blossom end to the stem. The scooped centre remains open."""
    u, t = uv(49, 42)
    a = u * TAU
    profile = [(0.,0.), (.03,.986), (.084,1.676), (.167,2.29), (.246,2.537), (.314,2.566),
               (.391,2.475), (.481,2.252), (.58,1.94), (.68,1.507), (.773,1.17),
               (.843,1.024), (.926,.896), (.983,.61), (1.,0.)]
    r = PchipInterpolator(*np.array(profile).T)(t)
    r[[0,-1]] = 0.
    r *= 1. + .023 * np.cos(6 * a + seed + 1.629 * t) + .014 * np.sin(11 * a - 4.911 * t)
    x = (t - .48) * 8.619
    y = r * np.cos(a)
    lower = np.minimum(0., np.sin(a))
    upper = np.maximum(0., np.sin(a))
    core = ((x + 1.374) / 1.13) ** 2 + (y / .996) ** 2
    channel = np.exp(-((y + .081 * np.sin(1.89 * x + seed)) / .161) ** 2)
    chamber = .922 * np.maximum(0., 1. - core) ** .648
    stalk = .161 * channel * np.clip(x + 1.23, 0., 1.)
    z = r * lower * .939 + .062 * upper - (chamber + stalk) * np.clip(upper * 3, 0., 1.)
    p = np.stack((x, y + .174 * np.sin(x * .64 + seed), z + .061 * y + .026 * x), -1)
    p[0], p[-1] = p[0,0], p[-1,0]
    p = randomize(p, .041, .815, seed)
    p = randomize(p, .023, .29, seed + 41)
    face = np.clip(upper * 3., 0., 1.)
    c = mix("e2a848", "ffe49d", .211 + .69 * face + .164 * noise(p, .572, seed))
    c = mix(c, "a55d22", .29 * chamber + .33 * stalk + .182 * np.exp(-(x + 3.92) ** 2))
    mat = dish.glaze("Poached pear", .84, paint.stewed(), .626)
    dish.add("pear", mat, turn(p * scale, yaw, pitch, roll) + center, c, (u * 1.8, t * 1.4))


def syrup(dish):
    profile = [(0., .701), (3.76, .766), (6.1,.968), (7.257,1.242), (8.671,1.862),
               (9.132,2.225), (9.204,2.363), (9.134,2.383), (8.97,2.32), (8.4,2.314),
               (7.85,2.323), (6.61,2.323), (4.14,2.312), (2.1,2.317), (0.,2.321)]
    a = TAU * uv(len(profile)-1, 76)[0]
    r, h = np.array(profile).T[:, :, None]
    p = np.stack((r * np.cos(a), r * np.sin(a), h + a * 0.), -1)
    p[8:-1,:,2] += .023 * noise(p[8:-1], .629, 33)
    mat = dish.glaze("Lemon syrup", .698, paint.liquid(True), .36, alpha=.36)
    dish.add("powdered_sugar", mat, p, "e3a937", (.153 * p[..., 0], -.153 * p[..., 1]))
    for i in range(41):
        theta = 137.5 * i
        pos = direction(theta) * dish.rng.uniform(7.96, 9.01) + 2.324 * UP
        size = dish.rng.uniform(.032, .139)
        dish.add("powdered_sugar", mat, oval(4, 6) * (size, size, size * .5) + pos, "e7b44b")


def zest(dish):
    """Thin ribbons of the lemon rind cooked in the same syrup."""
    support = dish.tree(["pear", "powdered_sugar"])
    mat = dish.glaze("Lemon zest", .95, paint.skin(), .53)
    rng = dish.rng
    for i, (x, y, angle) in enumerate([
        (-1.21,-4.8, 28), (-2.284,-4.7, -17), (1.228,-5.61, 11), (3.916,-2.517, 22),
        (6.4,-1.732, 43), (6.122,.427, 21), (4.564, 2.448, 6), (-6.29, .881, 173),
        (-5.83, -1.52, 69), (-1.451,.752, 121), (-.872, .038, 96), (.512, -.543, 25),
        (-2.28,4.413, -27), (.781,5.712, 159), (1.012,4.889, 41), (1.146, 1.012, 84),
        (-3.42, -2.446, 11), (-4.715, -4.217, 73), (1.02, -7.356, -14),
    ]):
        t = np.linspace(-.5, .5, 17)
        width = rng.uniform(.056, .124)
        local = np.stack((t * rng.uniform(2.193, 4.156),
                          .291 * np.sin(t * rng.uniform(5.94, 10.) + i), t * 0.), -1)
        path = turn(local, angle) + (x, y, 0.)
        for point in path:
            hit = support.ray_cast((point[0], point[1], 15.), (0., 0., -1.))[0]
            point[2] = hit[2] if hit is not None else 2.31
        for _ in range(4):
            path[1:-1, 2] = .34 * path[:-2, 2] + .32 * path[1:-1, 2] + .34 * path[2:, 2]
        path[:,2] += .043 + .128 * np.sin((t + .5) * np.pi) ** 2
        size = np.full((len(t), 2), (width, .034))
        size[[0, -1]] = 0.
        strip = loft(path, size, 6, power=.625, twist=.847 * np.sin(5.713 * t + i))
        c = mix("ed9505", "ffd320", .61 + .281 * noise(strip, .42, 92 + i))
        dish.add("lemon", mat, strip, c)


def pears(dish):
    profile = [
        (0.,.316), (4.16,.302), (4.651,.26), (4.718,.03), (4.876,0.), (5.162,.04),
        (5.263,.214), (5.521,.411), (6.82,.717), (7.747,1.073), (8.718,1.573),
        (9.571,2.246), (10.24,2.918), (10.719,3.423), (11.194,3.711), (11.467,3.8),
        (11.532,3.935), (11.464,4.021), (11.377,4.05), (11.211,4.014), (10.743,3.838),
        (10.562,3.762), (10.474,3.685), (10.348,3.598), (10.185,3.421), (9.526,2.672),
        (8.648,1.942), (7.633,1.416), (6.462,1.024), (5.036,.827), (3.23,.732), (0.,.701)]
    bands = [(0,7,"e9ddc0"), (8,10,"3e6275"), (14,16,"3c5c74"), (16,18,"b1813e"),
             (20,22,"325573"), (22,23,"e5ba6b")]
    porcelain(dish, profile, 128, 17, 8, bands, 16, .102)
    dish.plate_profile = np.array(profile[:18:-1])
    syrup(dish)
    pear_half(dish, (-.61, -5.128, 3.417), -11, 3, 12, 1., 7)
    pear_half(dish, (5.345, -.58, 3.548), 68, -5, -21, 1., 19)
    pear_half(dish, (-5.869, -.268, 2.074), 113, 8, 171, .951, 23)
    pear_half(dish, (.31, 5.186, 3.364), 151, 12, -21, .999, 1)
    pear_half(dish, (-.453, .192, 4.693), 27, -4, -10, 1.08, 32)
    zest(dish)
