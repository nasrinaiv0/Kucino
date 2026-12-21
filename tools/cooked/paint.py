"""Original periodic height fields and pigment for the cooked food materials."""

from functools import lru_cache

import numpy as np
from scipy.ndimage import map_coordinates

from model import TAU, mix, rgb, tint, unit


class Field:
    """Warpable seamless lattice noise, with independent repeat counts per axis."""

    def __init__(self, size, seed):
        self.rng = np.random.default_rng(seed)
        self.y, self.x = np.indices((size, size), dtype=np.float32) / size

    def cloud(self, nx, ny=None, dx=0., dy=0.):
        ny = ny or nx
        field = self.rng.standard_normal((ny, nx), dtype=np.float32)
        return map_coordinates(field, ((self.y + dy) * ny, (self.x + dx) * nx),
                               order=3, mode="grid-wrap")

    def cells(self, n, jitter=.45, dx=0., dy=0.):
        """Distance to the nearest follicle or bead in a jittered grid."""
        x, y = (self.x + dx) * n, (self.y + dy) * n
        j, i = np.floor(y).astype(int), np.floor(x).astype(int)
        centers = self.rng.uniform(-jitter, jitter, (n, n, 2)).astype(np.float32) + .5
        dist2 = np.full(x.shape, 100., dtype=np.float32)
        for a in (-1, 0, 1):
            for b in (-1, 0, 1):
                p = centers[(j + a) % n, (i + b) % n]
                d = (i + b + p[..., 0] - x) ** 2 + (j + a + p[..., 1] - y) ** 2
                dist2 = np.minimum(dist2, d.astype(np.float32))
        return np.sqrt(dist2)

    def grain(self):
        return self.rng.standard_normal(self.x.shape, dtype=np.float32)


def palette(t, colors):
    keys, values = zip(*colors)
    samples = np.array([rgb(c) for c in values])
    return np.stack([np.interp(t, keys, channel) for channel in samples.T], -1)


def maps(pigment, height, roughness):
    """OpenGL tangent normals from a height field. Image rows run downward."""
    if height is None:
        normal = None
    else:
        dx = (np.roll(height, -1, 1) - np.roll(height, 1, 1)) * .5
        dy = (np.roll(height, -1, 0) - np.roll(height, 1, 0)) * .5
        normal = unit(np.stack((-dx, dy, np.ones_like(dx)), -1)) * 127.5 + 127.5
    rough = None if roughness is None else np.clip(roughness * 255., 0, 255)
    return pigment, normal, rough


@lru_cache(maxsize=2)
def poultry(roasted=True):
    f = Field(1024 if roasted else 512, 5901)
    broad = f.cloud(6, 4)
    grain = f.grain()
    dx = .029 * f.cloud(6) + .0045 * f.cloud(26)
    dy = .015 * f.cloud(9, 6) + .003 * f.cloud(25)
    islands = f.cloud(15, 10, dx, dy)
    crackle = f.cloud(39, 29, dx, dy)
    fine = f.cloud(106, 87, dx, dy)
    fiber = f.cloud(93, 14, .24 * dx, .35 * dy)
    # Shallow folds where the skin gathered after searing.
    twist = (f.x + 1.5 * dx + .56 * dy) * 12 * TAU
    wrinkle = (.5 + .5 * np.cos(twist)) ** 4 * np.clip(.3 - .35 * islands, 0, 1)
    pores = f.cells(59, jitter=.32, dx=.37 * dx, dy=.22 * dy)
    dots = np.exp(-(pores / .12) ** 2)
    bumps = np.exp(-((pores - .145) / .13) ** 2) * np.clip(.65 + fine * .32, .05, 1.)
    blister = np.clip(f.cloud(65, 53, .3 * dx, dy) + .6 * fine - 1.32, 0, 1) ** 2
    caramel = (.64 * broad + .67 * islands + .42 * crackle + .24 * fine +
               .14 * fiber + .10 * grain - .66 * wrinkle - .36 * dots + .32 * bumps)
    if roasted:
        color = palette(caramel, [
            (-2.4, "230904"), (-1.68, "471306"), (-.8, "692005"), (-.05, "8c2c04"),
            (.66, "b74c09"), (1.5, "d67b23"), (2.25, "e79a3e"), (3., "ffca78"),
        ])
        color = mix(color, "3b0c02", blister * .81)
    else:
        color = palette(caramel, [(-2.4, "976034"), (-1., "be8d52"), (0, "e6bc79"),
                                  (1., "f5d699"), (2.5, "ffebb8")])
    height = (1.73 * islands + 1.45 * crackle + .63 * fine + .54 * fiber -
              2.45 * wrinkle + .95 * bumps - .74 * dots + .81 * blister + .11 * grain)
    rough = (.225 if roasted else .31) + .038 * islands + .024 * fine + .027 * crackle
    rough += .056 * blister + .02 * grain
    return maps(color, height, np.clip(rough, .13, .45))


@lru_cache(maxsize=1)
def stoneware():
    f = Field(512, 1420)
    glaze = f.cloud(19) + .6 * f.cloud(53)
    grit = f.grain()
    dots = np.clip(f.cloud(210) + .48 * grit - 2.32, 0, 1)
    tiny = np.clip(grit - 2.17, 0, 1)
    base = mix("fffcf6", "79421e", .65 * dots + .23 * tiny)
    return maps(tint(base, .99 + .016 * glaze + .009 * grit),
                .12 * glaze + .018 * grit, .25 + .034 * glaze + .017 * grit)


@lru_cache(maxsize=4)
def liquid(thick=False):
    f = Field(256, 1000)
    swirl = .08 * f.cloud(3)
    clouds = f.cloud(8, 6, swirl, swirl) + .35 * f.cloud(35, 20, .4 * swirl, swirl)
    oil = np.clip(f.cloud(39, 33, swirl * .25, swirl * .1) - 1., 0, 1)
    dust = np.clip(f.cloud(122) + .36 * f.grain() - 1.5, 0, 1)
    color = mix("fffef9", "a36c45", .5 * dust * (1. if thick else .6))
    if not thick:
        bead = f.cells(25, dx=.28 * swirl)
        speckle = np.clip(f.grain() - 1.4, 0., 1.)
        ring = np.exp(-((bead - .22) / .07) ** 2)
        oil += .31 * ring
        color = mix(color, "ffc33e", .42 * oil)
        color = mix(color, "7a5022", .31 * speckle)
    return maps(tint(color, .92 + .095 * clouds + .06 * oil),
                .29 * clouds + .24 * oil + (.065 if thick else .012) * f.grain(),
                .185 + .028 * clouds - .034 * oil)


@lru_cache(maxsize=3)
def skin(course="fruit"):
    f = Field(256, 198)
    scatter = f.cloud(28) + .47 * f.cloud(80)
    grain = f.grain()
    if course == "meat":
        strand = f.cloud(94, 11, .027 * f.cloud(7))
        char = np.abs(f.cloud(31, 9))
        return maps(tint("fff1d9", .91 + .105 * scatter + .13 * strand - .1 * char),
                    .45 * scatter + .68 * strand + .13 * grain, .29 + .04 * scatter)
    if course == "root":
        flecks = np.clip(scatter - 1.31, 0, 1)
        return maps(mix("fffef7", "b07a5f", .63 * flecks), .29 * scatter + .09 * grain,
                    .33 - .032 * scatter)
    return maps(tint("fffffa", .96 + .036 * scatter + .019 * grain),
                .17 * scatter + .04 * grain, .23 + .03 * scatter)


@lru_cache(maxsize=1)
def leaf():
    """Pigment, side branching veins and the raised central rib of the blade."""
    f = Field(512, 582)
    # Horizontal texture position runs from one edge across the midrib.
    across, t = (f.x - .5) * 2, f.y
    side = np.abs(across)
    waviness = f.cloud(13) * .007
    branch = (t - .11 * side - .068 * side ** 2 + .026 * np.sign(across) + waviness) * 8.
    distance = np.abs(np.mod(branch + .5, 1.) - .5)
    large = np.exp(-(distance / .034) ** 2) * (1 - .7 * side)
    secondary = (.5 + .5 * np.cos((branch * 1.86 + side * 4. + waviness * 9) * TAU)) ** 9
    secondary *= .28 * np.clip(1 - distance * 1.7, 0, 1)
    midrib = np.exp(-(across / .022) ** 2)
    network = f.cloud(65, 93) + .37 * f.cloud(168, 192)
    pigment = f.cloud(11, 19) + .44 * network
    veins = .54 * large + secondary + .92 * midrib
    edge = np.clip((side - .965) * 21., 0, 1)
    color = tint(mix("c8d09a", "fff7cb", veins), .98 + .084 * pigment - .29 * edge)
    return maps(color, 1.72 * veins + .34 * pigment + .16 * network, .31 + .044 * pigment)


@lru_cache(maxsize=1)
def starch():
    """Small relief grains between the fully modelled ones on the rice mound."""
    size = 512
    tile = np.zeros((size, size))
    rng = np.random.default_rng(3083)
    iy, ix = np.mgrid[-27:28, -27:28]
    for x, y in rng.integers(0, size, (825, 2)):
        angle = rng.uniform(0, TAU)
        long = (ix * np.cos(angle) + iy * np.sin(angle)) / rng.uniform(18., 23.)
        short = (iy * np.cos(angle) - ix * np.sin(angle)) / rng.uniform(5., 8.3)
        relief = np.maximum(0., 1. - long ** 2 - short ** 2) ** .67
        coord = ((y + iy) % size, (x + ix) % size)
        tile[coord] = np.maximum(tile[coord], relief)
    return maps(mix("c2b499", "fffef8", .28 + tile), 5.1 * tile,
                np.clip(.43 - tile * .14, 0, 1))


@lru_cache(maxsize=1)
def noodles():
    """A repeating bed of fine strands glimpsed through the swept foreground noodles."""
    size = 512
    rng = np.random.default_rng(2712)
    height = np.zeros((size, size))
    stain = np.zeros_like(height)
    dy, dx = np.mgrid[-6:7, -6:7].reshape(2, -1)
    for i in range(178):
        phase = rng.uniform(-3.14, 3.14)
        t = np.linspace(0., 1., 247)
        a = phase + t * rng.uniform(2.2, 5.5)
        x = rng.uniform(0., size) + rng.uniform(17., 92.) * np.cos(a) + 7.3 * np.sin(3.7 * a)
        y = rng.uniform(0., size) + rng.uniform(12., 84.) * np.sin(a) + 6.8 * np.cos(3.1 * a)
        j, k = np.rint(y).astype(int)[:, None] + dy, np.rint(x).astype(int)[:, None] + dx
        dist = np.square(j - y[:, None]) + np.square(k - x[:, None])
        radius = rng.uniform(3.8, 5.63)
        thread = np.maximum(radius ** 2 - dist, 0.) ** .5
        use = thread > 0
        key = (j[use] % size, k[use] % size)
        height[key] = 0
        np.maximum.at(height, key, thread[use])
        stain[key] = rng.uniform(.84, 1.17)
    pigment = mix("8a4717", "e8bd76", .18 + height / 5.49)
    return maps(tint(pigment, .6 + .42 * stain), height * .91, .321 - .014 * height)


@lru_cache(maxsize=1)
def prawn():
    """Fine coral stripes and wet, pearly muscle."""
    f = Field(256, 917)
    fibers = f.cloud(57, 12, .048 * f.cloud(6))
    rosy = f.cloud(17, 8) + .61 * f.cloud(28, 39)
    mottled = np.clip(.28 + .25 * rosy + .16 * fibers, 0, 1)
    color = mix("fffdf2", "ff8241", mottled)
    return maps(color, .216 * fibers + .294 * rosy + .063 * f.grain(), .25 + .031 * rosy)


@lru_cache(maxsize=1)
def frozen():
    """Ice cream combines fine air pockets with broader curved scoop marks."""
    f = Field(512, 453)
    grain = f.grain()
    coarse = f.cloud(15, 8)
    pits = np.clip(f.cloud(130, 114) + .36 * grain - 1.3, 0, 1)
    fracture = f.cloud(37, 42) + .46 * f.cloud(83, 109)
    wave = f.y + .039 * f.cloud(4, 2) + .013 * coarse
    drag = f.cloud(13, 96, .0, wave - f.y)
    broken = np.clip(.62 * drag + .78 * fracture + .18 * grain - .72, 0., 1.)
    c = .311 * coarse + .29 * drag + .35 * fracture - pits * .28 + .11 * grain
    color = palette(c, [(-2., "501060"), (-.9, "732693"), (0., "9c51bf"),
                        (1., "ca83d7"), (2.3, "f5c6f1")])
    height = .42 * drag + 1.19 * fracture + .126 * grain - .59 * pits - .8 * broken
    return maps(color, height, .43 + .046 * coarse + .053 * fracture)


@lru_cache(maxsize=1)
def ice():
    f = Field(256, 724)
    cloud = f.cloud(15) + .61 * f.cloud(34)
    tiny = f.grain()
    flakes = f.cells(36, .49)
    return maps(tint("fcffff", .95 + .059 * cloud + .065 * tiny),
                1.84 * flakes + .84 * cloud + .34 * tiny,
                .31 + .128 * cloud + .086 * tiny)


@lru_cache(maxsize=1)
def custard():
    f = Field(256, 269)
    bubbles = np.clip(f.cloud(113) + .26 * f.grain() - 1.62, 0., 1.)
    pores = np.clip(f.cloud(57) - 1.39, 0., 1.)
    pigment = mix("fffcf9", "ba6f28", .6 * bubbles + .44 * pores)
    return maps(tint(pigment, .994 + .021 * f.cloud(9)), -.71 * bubbles - .63 * pores,
                .277 + .06 * bubbles + .081 * pores)


@lru_cache(maxsize=1)
def gelato():
    """Churned water ice with irregular fine crystals and icy scoop lines."""
    f = Field(512, 1865)
    swirls = .027 * f.cloud(5, 3) + .006 * f.cloud(24)
    scraped = f.cloud(12, 127, dy=swirls)
    ice = np.abs(f.cloud(102)) + .32 * f.grain()
    clumps = f.cloud(29, 36, dy=swirls)
    voids = np.clip(.43 * scraped - .51 * clumps + .64 * ice - 1.11, 0., 1.)
    tinting = .179 * scraped + .223 * clumps + .126 * f.cloud(7) - .242 * voids
    pigment = mix("fffcec", "e3ca74", .23 + tinting)
    relief = .74 * scraped + .742 * clumps + .36 * ice - voids * 1.014 + .107 * f.grain()
    return maps(pigment, relief, np.clip(.32 + .065 * clumps - .042 * ice, .18, .52))


@lru_cache(maxsize=1)
def stewed():
    """Fine fruit grain, knife marks and small darker cells in cooked pear flesh."""
    f = Field(512, 1850)
    flesh = .6 * f.cloud(18, 10) + .4 * f.cloud(43, 22)
    cell = f.cloud(136) + .446 * f.grain()
    line = f.cloud(83, 12, dx=.018 * f.cloud(7))
    fleck = np.clip(cell - 1.383, 0., 1.)
    pigment = tint(mix("fffcef", "b27c32", .362 * fleck),
                   .984 + .025 * cell + .024 * line + .047 * flesh)
    return maps(pigment, .169 * flesh + .187 * line + .112 * cell - .244 * fleck,
                .204 + .034 * flesh + .027 * cell)
