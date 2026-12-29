"""Food made of very many small or thin things: noodles, rice, grated cheese, chopped herbs, crumbs.

Each is a solid of its own that stands where the photograph shows one and has the colour seen there.
"""
import cv2
import numpy as np

import bodies
import cloth
import skin
import solid
from bodies import SIZE, Body

# Length, width and height of a piece for a size of 1, and how rough its form is.
SHAPES = {
    "grain": ((1, .3, .27), .03), "ball": ((1, 1, 1), .02), "plump": ((1, .47, .42), .05), "flake": ((1, .72, .1), .22), "herb": ((1, .55, .05), .4),
    "sesame": ((1, .6, .3), .02), "bubble": ((1, 1, .8), 0), "shred": ((1, .17, .08), .06), "crumb": ((1, .85, .7), .3), "cube": ((1, 1, .9), 0), "needle": ((1, .05, .05), .1),
}
PICKS = {
    "light": lambda lab: lab[..., 0], "dark": lambda lab: -lab[..., 0], "green": lambda lab: -lab[..., 1] * 1.5 - lab[..., 0] * .3,
    "red": lambda lab: lab[..., 1], "yellow": lambda lab: lab[..., 2],
}


def read(field, spots):
    if field.ndim == 2:
        return solid.read(field, spots)
    return np.stack([solid.read(field[..., k], spots) for k in range(field.shape[2])], -1)


def flow(photo, reach=5):
    """The direction in which threads run at every place, read from the photograph's stripes."""
    light = skin.smooth(skin.level(photo.astype(float)), 1.2)
    x, y = cv2.Sobel(light, cv2.CV_64F, 1, 0, ksize=3), cv2.Sobel(light, cv2.CV_64F, 0, 1, ksize=3)
    xx, yy, xy = skin.smooth(x * x, reach), skin.smooth(y * y, reach), skin.smooth(x * y, reach)
    turn = .5 * np.arctan2(2 * xy, xx - yy) + np.pi / 2
    return np.cos(turn), np.sin(turn)


def traced(field, region, gap, seed, longest):
    """Lines that follow the field and keep `gap` pixels apart."""
    across, down = field
    taken = np.zeros((SIZE, SIZE), np.uint8)
    pick = np.random.default_rng(seed)
    rows, columns = np.nonzero(region)
    lines, step = [], 2.
    disc = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (max(3, int(gap * 1.5) | 1),) * 2)
    half = disc.shape[0] // 2
    for i in pick.permutation(len(rows))[:60000]:
        if taken[rows[i], columns[i]]:
            continue
        ends = []
        for way in (1, -1):
            x, y, line, last = float(columns[i]), float(rows[i]), [], None
            for _ in range(int(longest / step / 2)):
                r, c = int(round(y)), int(round(x))
                if not (0 <= r < SIZE and 0 <= c < SIZE) or not region[r, c] or taken[r, c]:
                    break
                line.append((x, y))
                dx, dy = across[r, c] * way, down[r, c] * way
                if last and dx * last[0] + dy * last[1] < 0:
                    dx, dy = -dx, -dy
                if last:
                    dx, dy = .35 * dx + .65 * last[0], .35 * dy + .65 * last[1]
                long = max(np.hypot(dx, dy), 1e-6)
                last = dx / long, dy / long
                x, y = x + last[0] * step, y + last[1] * step
            ends.append(line)
        line = ends[1][::-1] + ends[0][1:]
        if len(line) * step < gap * 4:
            continue
        lines.append(np.array(line))
        for x, y in lines[-1]:
            r, c = int(y), int(x)
            a, b = max(r - half, 0), max(c - half, 0)
            piece = disc[a - r + half:a - r + half + SIZE - a, b - c + half:b - c + half + SIZE - b][:SIZE - a, :SIZE - b]
            spot = taken[a:a + piece.shape[0], b:b + piece.shape[1]]
            spot |= piece[:spot.shape[0], :spot.shape[1]]
    return lines


def tube(path, wide, tall, sides, square=0, cut=False, slender=0, girth=None):
    along = np.gradient(path, axis=0)
    along /= np.maximum(np.linalg.norm(along, axis=1), 1e-9)[:, None]
    over = np.cross(along, (0, 0, 1.))
    over /= np.maximum(np.linalg.norm(over, axis=1), 1e-9)[:, None]
    up = np.cross(over, along)
    a = np.linspace(0, 2 * np.pi, sides, endpoint=False)
    slim = np.ones(len(path))
    slim[[0, -1]] = .97 if cut else .55
    if girth is not None:   # As thick at each place as it is told.
        slim = np.asarray(girth, float)
    if slender:             # It grows from a point among its neighbours.
        slim = slim * np.interp(np.linspace(0, 1, len(path)), (0, slender), (.35, 1))
    across, high = np.cos(a), np.sin(a)
    if square:
        across, high = (np.sign(k) * np.abs(k) ** (1 - .62 * square) for k in (across, high))
    ring = path[:, None] + (over[:, None] * (across * wide)[None, :, None] + up[:, None] * (high * tall)[None, :, None]) * slim[:, None, None]
    points = np.vstack((ring.reshape(-1, 3), path[:1], path[-1:]))
    n, count = np.arange(sides), len(path)
    m = (n + 1) % sides
    base = np.arange(count - 1)[:, None] * sides
    quads = np.stack((base + n, base + m, base + sides + m, base + sides + n), -1).reshape(-1, 4)
    faces = np.vstack((quads[:, [0, 2, 1]], quads[:, [0, 3, 2]], np.column_stack((np.full(sides, count * sides), n, m)),
                       np.column_stack((np.full(sides, count * sides + 1), (count - 1) * sides + m, (count - 1) * sides + n))))
    return points, faces


def gathered(one, parts, tones, mask):
    offset = np.cumsum([0] + [len(p) for p, _ in parts[:-1]])
    body = Body(one["name"], one | dict(own=0), np.zeros_like(mask), mask)
    body.points = np.concatenate([p for p, _ in parts])
    body.faces = np.concatenate([f + n for n, (_, f) in zip(offset, parts)])
    body.more.update(ready=1, tone=np.concatenate(tones))
    return body


def threads(one, mask, ground, photo, frame, seed=5):
    """Noodles or shreds over a mound. The lower ones run where the photograph shows it, the upper ones cross them."""
    wide, tall = one["size"] / 2, one.get("flat", 1) * one["size"] / 2
    gap = one["size"] / frame.cm
    along, down = flow(photo, max(4, gap * 1.6))
    # What lies on the threads, such as cheese or herbs, is strewn on them and is not a colour of theirs.
    sums = photo[mask].sum(1)
    kin = np.median(photo[mask][sums > np.quantile(sums, .45)], 0) if "tone" not in one else np.array(one["tone"][::-1], float)
    soft = cv2.GaussianBlur(photo.astype(np.float32), (0, 0), max(1., gap * .22))
    pick, parts, tones, laid = np.random.default_rng(seed), [], [], []
    count, long = one.get("layers", 4), one.get("long", 26) / frame.cm
    for layer in range(count):
        # Each layer runs a little across the one below it, and the upper ones lie further apart.
        turn = np.radians(one.get("cross", 17)) * (0, 1, -1, .55, -.6)[layer % 5]
        field = along * np.cos(turn) - down * np.sin(turn), along * np.sin(turn) + down * np.cos(turn)
        near = mask if layer == 0 else cv2.erode(mask.astype(np.uint8), np.ones((3, 3)), iterations=2 + 2 * layer) > 0
        laid += [(layer, line) for line in traced(field, near, gap * (.95, 1.5, 2.1, 2.8, 3.4)[min(layer, 4)], seed + layer, long)]
    laid = [(layer, line) for layer, line in laid if len(line) * 2 > gap * (5 if layer == 0 else 16)]
    # As many corners as the dish can carry, and no more.
    length = sum(len(line) for _, line in laid) * 2 * frame.cm
    step = max(.1, length * 14 / one.get("most", 130000))
    lift = skin.smooth(ground, max(2, gap * .5)).astype(np.float32)
    for layer, line in laid:
        keep = line[::max(1, round(step / frame.cm / 2))].copy()
        if len(keep) < 5:
            continue
        for _ in range(8):
            keep[1:-1] = .5 * keep[1:-1] + .25 * (keep[:-2] + keep[2:])
        at = np.arange(len(keep)) * step
        wave = np.sin(at * pick.uniform(.5, 1.1) + pick.uniform(0, 6))
        # An end dives under its neighbours, so no cut end is seen.
        dive = np.clip(1 - np.minimum(at, at[-1] - at) / (one["size"] * 3.2), 0, 1) ** 2
        z = read(lift, keep) + tall * (.2 + 1.15 * layer + .5 * wave + pick.uniform(-.2, .3)) - dive * one["size"] * (1.1 + .75 * layer)
        path = np.column_stack((frame.place(keep), z))
        p, f = tube(path, wide * pick.uniform(.94, 1.05), tall, 7)
        tone = (kin + (read(soft, keep) - kin) * one.get("mixed", .22)) * pick.uniform(.94, 1.05) * (.8 + .2 * min(layer, 1) if count > 1 else 1)
        parts.append((p, f))
        tones.append(np.vstack((np.repeat(tone, 7, 0), tone[:1], tone[-1:])))
    return gathered(one, parts, tones, mask)


def through(places, apart):
    """A smooth line through drawn places, with corners `apart` from each other. A third number of a place is kept."""
    p = np.array([list(q) + [0.] * (3 - len(q)) for q in places], float)
    if len(p) < 3:
        p = np.vstack((p[0], (p[0] + p[-1]) / 2, p[-1]))
    t = np.r_[0, np.cumsum(np.maximum(np.hypot(*np.diff(p[:, :2], axis=0).T), 1e-3) ** .6)]
    u = np.linspace(0, t[-1], 60 * len(p))
    i = np.clip(np.searchsorted(t, u, "right") - 1, 0, len(t) - 2)
    h = (t[i + 1] - t[i])[:, None]
    x, m = (u - t[i])[:, None] / h, np.gradient(p, t, axis=0)
    line = (2 * x ** 3 - 3 * x ** 2 + 1) * p[i] + (x ** 3 - 2 * x ** 2 + x) * h * m[i] + (3 * x ** 2 - 2 * x ** 3) * p[i + 1] + (x ** 3 - x ** 2) * h * m[i + 1]
    far = np.r_[0, np.cumsum(np.hypot(*np.diff(line[:, :2], axis=0).T))]
    at = np.linspace(0, far[-1], max(int(far[-1] / apart), 5))
    return np.stack([np.interp(at, far, line[:, k]) for k in range(3)], 1)


def settled(line, high, wide, tall, stiff, step, frame, most=None):
    """The height of a thread that is laid down on what is there already, its own earlier loops too. `high` learns of it."""
    r = max(1, round(wide / frame.cm))
    disc = np.hypot(*np.mgrid[-r:r + 1, -r:r + 1]) <= r + .3
    lag, need = max(2, int(3.2 * wide / step)), np.zeros(len(line))
    old = []
    def press(i):
        x, y = np.clip(np.round(line[i, :2]).astype(int), r, SIZE - 1 - r)
        spot = high[y - r:y + r + 1, x - r:x + r + 1]
        spot[disc] = np.maximum(spot[disc], old[i] + tall * .8)
    for i, (x, y, _) in enumerate(line):
        a, b = int(np.clip(round(x), 1, SIZE - 2)), int(np.clip(round(y), 1, SIZE - 2))
        need[i] = high[b - 1:b + 2, a - 1:a + 2].max() + tall
        old.append(need[i])
        if i >= lag:
            press(i - lag)
    for i in range(max(0, len(line) - lag), len(line)):
        press(i)
    if most is not None:        # A heap is no higher than this. What would lie on top of it slips in between.
        need = np.minimum(need, most)
    if stiff >= 9:              # A straw does not bend at all.
        far = np.arange(len(need))
        return np.polyval(np.polyfit(far, need, 1), far) + line[:, 2]
    reach = max(1, int(1.6 * wide / step))
    z = np.array([need[max(0, i - reach):i + reach + 1].max() for i in range(len(need))])
    z = cv2.GaussianBlur(z[None].astype(np.float32), (0, 0), max(.8, stiff * 2 * wide / step), borderType=cv2.BORDER_REPLICATE)[0]
    return np.maximum(z, need - .5 * tall) + line[:, 2]


def wound(tie, step, frame, high, pick):
    """A thread wound round a bundle, turn beside turn."""
    a, b = (np.array(tie[k], float) / 1.6 for k in ("from", "to"))
    way = (b - a) / np.linalg.norm(b - a)
    out, turns = np.array((-way[1], way[0])), tie.get("turns", 6)
    t = np.linspace(0, turns, max(int(turns * 2 * np.pi * tie["half"] / 1.6 * frame.cm / step), 40))
    slack = np.interp(t, np.arange(turns + 2), pick.normal(0, 1, turns + 2))
    c, s = np.cos(2 * np.pi * t), np.sin(2 * np.pi * t)
    c, s = np.sign(c) * np.abs(c) ** .85, np.sign(s) * np.abs(s) ** .85
    half = tie["half"] / 1.6 * (1 + .035 * slack)
    if tie.get("round"):        # Fullest in its middle and round all over, as a soft bundle is.
        c, s, half = np.cos(2 * np.pi * t), np.sin(2 * np.pi * t), half * (1 - tie["round"] * (2 * t / turns - 1) ** 2)
    spot = a + (b - a) * (t / turns)[:, None] + out * (c * half)[:, None] + way * (tie.get("tilt", 0) / 1.6 * c + .8 * slack)[:, None]
    x, y = ((a + b) / 2).astype(int)
    low = np.median(high[y - 4:y + 5, x - 4:x + 5])
    return np.column_stack((spot, low + tie["high"] * (.5 + .5 * s) * (1 + .03 * slack)))


def strands(one, mask, ground, photo, frame, seed=5):
    """Threads that were drawn one by one on the photograph, the lowest first: each lies on the ones below it.

    `size` thick, `square` from 0 (round) to 1 (cut with a knife), `stiff` how little it bends over what it crosses."""
    wide, tall = one["size"] / 2, one.get("flat", 1) * one["size"] / 2
    step, sides = max(one.get("step", .4) * one["size"], .03), one.get("sides", 9)
    high = cv2.GaussianBlur(ground.astype(np.float32), (0, 0), 1.2)
    soft = cv2.GaussianBlur(photo.astype(np.float32), (0, 0), max(.8, wide * .4 / frame.cm))
    base = np.array(one.get("tone", (235, 225, 208))[::-1], float)
    pick, parts, tones, lies_at = np.random.default_rng(seed), [], [], []
    free = np.any([solid.drawn(np.array(line, float) / 1.6) for line in one["blind"]], 0) if one.get("blind") else None
    lines = [(through([[q[0] / 1.6, q[1] / 1.6, *q[2:]] for q in path], step / frame.cm), True) for path in one["paths"]]
    ties = [(wound(tie, step, frame, high, pick), False) for tie in one.get("ties", [])]
    floor = high.copy()
    most = lambda line: read(floor, line[:, :2]) + one["pile"] if "pile" in one else None
    for line, lies in lines + ties:
        z = settled(line, high, wide, tall, one.get("stiff", .8), step, frame, most(line)) if lies else line[:, 2] + tall
        ends = one.get("ends", "dive")          # "root": it starts among the others and ends with a clean cut.
        if lies and ends != "cut":
            far = np.arange(len(line)) * step
            far = far if ends == "root" else np.minimum(far, far[-1] - far)
            z = z - np.clip(1 - far / (one["size"] * 2.5), 0, 1) ** 2 * one["size"] * .9
        p, f = tube(np.column_stack((frame.place(line[:, :2]), z)), wide * pick.uniform(.94, 1.05), tall, sides, one.get("square", 0), ends != "dive", .3 if ends == "root" else 0)
        seen = read(soft, line[:, :2]).astype(float)
        # A wound thread goes down the sides of its bundle, where the photograph shows what lies beside it.
        told = one.get("mixed", .5) if lies else 0
        if free is not None:    # Here the photograph shows what lies on the threads.
            told = told * (1 - read(free.astype(np.float32), line[:, :2]))[:, None]
        tone = (base + (seen - base) * told) * pick.uniform(.96, 1.03)
        parts.append((p, f))
        tones.append(np.vstack((np.repeat(tone, sides, 0), tone[:1], tone[-1:])))
        if one.get("cloth"):
            lies_at.append(cloth.lies(line, sides, step, one["cloth"].get("long", 1.4), pick))
    body = gathered(one, parts, tones, mask)
    body.more["laid"] = high
    if lies_at:
        body.more["cloth"] = np.concatenate(lies_at)
    return body


def drop(long, wide, tall, rings=8, sides=8):
    """A sesame seed: a flat drop, round at one end and drawn to a point at the other."""
    u = (1 - np.cos(np.linspace(0, np.pi, rings + 2)[1:-1])) / 2
    girth = u ** .5 * (1 - u) ** .8
    girth /= girth.max()
    a = np.linspace(0, 2 * np.pi, sides, endpoint=False)
    # Fuller below its shoulder than along its rim, which is what makes it flat and not a grain of rice.
    ring = np.stack((np.sign(np.cos(a)) * np.abs(np.cos(a)) ** .9 * wide / 2, np.sin(a) * tall / 2), -1)
    points = np.vstack([np.column_stack((np.full(sides, (x - .5) * long), ring * (g, g ** .8))) for x, g in zip(u, girth)] + [((-long / 2, 0, 0), (long / 2, 0, 0))])
    n = np.arange(sides)
    m = (n + 1) % sides
    base = np.arange(rings - 1)[:, None] * sides
    quads = np.stack((base + n, base + sides + n, base + sides + m, base + m), -1).reshape(-1, 4)
    first, last = rings * sides, rings * sides + 1
    faces = np.vstack((quads[:, [0, 2, 1]], quads[:, [0, 3, 2]], np.column_stack((np.full(sides, first), m, n)),
                       np.column_stack((np.full(sides, last), (rings - 1) * sides + n, (rings - 1) * sides + m))))
    middle = points[faces].mean(1)
    a, b, c = points[faces].transpose(1, 0, 2)
    if (np.cross(b - a, c - a) * middle).sum() < 0:
        faces = faces[:, ::-1]
    return points, faces


def kernel(long, wide, tall, sides=8):
    """A cooked grain of short rice: as thick near its blunt ends as in its middle, and a little bent."""
    rings = 5
    points, faces = drop(1., 1., 1., rings, sides)
    level = np.linspace(-.9, .9, rings)[np.repeat(np.arange(rings), sides)]
    x = np.concatenate((level, (-1., 1.)))
    ring = points[:rings * sides, 1:].reshape(rings, sides, 2)
    ring = ring / np.maximum(np.linalg.norm(ring, axis=2, keepdims=True), 1e-9)
    girth = (1 - np.abs(np.linspace(-.9, .9, rings)) ** 2.8) ** .5 * (1, 1.04, 1, .97, .9)
    flat = np.vstack(((ring * girth[:, None, None]).reshape(-1, 2), np.zeros((2, 2))))
    return np.column_stack((x * long / 2, flat[:, 0] * wide / 2 + .07 * long * (x ** 2 - .4), flat[:, 1] * tall / 2)), faces


def pebble(shape, fine):
    import pieces
    (long, wide, tall), rough = SHAPES[shape]
    if shape == "sesame":
        return *drop(long, wide, tall), rough
    if shape == "plump":
        return *kernel(long, wide, tall), rough
    points, faces = pieces.ball_of(fine)
    if shape == "cube":
        points = np.sign(points) * np.abs(points) ** .35
        points /= np.abs(points).max()
    return points * (long / 2, wide / 2, tall / 2), faces, rough


def strew(one, mask, ground, photo, frame, seed=9):
    """Many small things, each where the photograph shows its colour, lying as the food under them slopes."""
    shape, size = one.get("shape", "crumb"), one["size"]
    reach = size / frame.cm
    lab = cv2.cvtColor(photo.clip(0, 255).astype(np.uint8), cv2.COLOR_BGR2LAB).astype(np.float32)
    pick = np.random.default_rng(seed)
    rows, columns = np.nonzero(mask)
    if one.get("pick"):
        score = cv2.GaussianBlur(PICKS[one["pick"]](lab), (0, 0), max(.8, reach * .15))
        score -= cv2.GaussianBlur(score, (0, 0), max(6, reach * 3)) * one.get("local", .6)
        order = np.argsort(-(score[rows, columns] + pick.normal(0, 1.5, len(rows))))[:max(1, int(len(rows) * one.get("cover", .2)))]
    else:
        order = pick.permutation(len(rows))[:int(len(rows) * one.get("cover", 1))]
    (long, wide, _), _ = SHAPES[shape]
    apart = reach * np.sqrt(long * wide) * one.get("apart", .8)
    grid, spots, cell = {}, [], max(apart, 1)
    for i in order:
        x, y = columns[i] + pick.uniform(-.5, .5), rows[i] + pick.uniform(-.5, .5)
        key = int(x / cell), int(y / cell)
        if all((x - a) ** 2 + (y - b) ** 2 > apart ** 2 for u in (-1, 0, 1) for v in (-1, 0, 1) for a, b in grid.get((key[0] + u, key[1] + v), ())):
            grid.setdefault(key, []).append((x, y))
            spots.append((x, y))
        if len(spots) >= one.get("count", 4000):
            break
    spots = np.array(spots)
    fine = 1 if len(spots) > 130 else 2
    form, faces, rough = pebble(shape, fine)
    even = skin.smooth(ground, max(1.5, reach * .3)).astype(np.float32)
    slope = np.stack((-cv2.Sobel(even, cv2.CV_32F, 1, 0, ksize=3) / 8, cv2.Sobel(even, cv2.CV_32F, 0, 1, ksize=3) / 8), -1) / frame.cm
    lean, z = read(slope, spots), read(even, spots)
    # Nothing keeps lying on a wall.
    keep = np.hypot(*lean.T) < one.get("steep", 2.2)
    spots, lean, z = spots[keep], lean[keep], z[keep]
    soft = cv2.GaussianBlur(photo.astype(np.float32), (0, 0), max(.8, reach * .1))
    tone, place = read(soft, spots), frame.place(spots)
    if "tone" in one:
        # Blurred together with what they lie on, very fine things have lost their colour. It is told in the plan.
        tone = tone * .25 + np.array(one["tone"][::-1], float) * .75
    field = np.stack(flow(photo, max(2, reach * .3)), -1)
    turn = field[spots[:, 1].astype(int), spots[:, 0].astype(int)]
    parts, tones = [], []
    for i in range(len(spots)):
        up = np.array((*np.clip(lean[i], -1.5, 1.5), 1.)) + pick.normal(0, one.get("tilt", {"sesame": .1, "bubble": 0}.get(shape, .22)), 3) * (1, 1, 0)
        up /= np.linalg.norm(up)
        a = np.arctan2(-turn[i, 1], turn[i, 0]) + pick.normal(0, .5)
        ahead = np.array((np.cos(a), np.sin(a), 0.))
        ahead -= up * (ahead @ up)
        ahead /= np.linalg.norm(ahead)
        own = form * size * pick.uniform(.78, 1.15) * ((pick.uniform(.5, 1.25), 1, 1) if shape == "shred" else (1, 1, 1))
        if rough:
            own = own * (1 + rough * bodies.rough_at(form * 1.6, 1., seed + i % 40)[:, None])
        if shape in ("shred", "needle", "herb", "flake"):
            curl = 1.3 if shape == "shred" else .5
            own[:, 2] += (own[:, 0] ** 2) / size * pick.uniform(-.3, 1) * curl
            own[:, 1] += (own[:, 0] ** 2) / size * pick.uniform(-1, 1) * curl * (shape == "shred")
        turned = own @ np.stack((ahead, np.cross(up, ahead), up))
        parts.append((turned + (*place[i], z[i] + np.ptp(own[:, 2]) * one.get("lift", {"sesame": .4, "bubble": 0}.get(shape, .3))), faces))
        tones.append(np.tile(tone[i] * pick.uniform(.93, 1.05), (len(form), 1)))
        if shape == "sesame":
            # Its point and its rim are roasted darker than its flat side, and no two seeds are alike.
            along, out = form[:, 0] + .5, np.abs(form[:, 1]) / .3
            tones[-1] = tones[-1] * (1.05 - pick.uniform(.12, .3) * along ** 3 - .1 * out ** 2)[:, None] * (1, 1 - .05 * pick.random(), 1)
    if not parts:           # Nothing fits in so small a place.
        return None
    return gathered(one, parts, tones, mask)
