"""What is thin and lets light through: a lacy crust of batter, and a film of juice that ends in nothing.

Both carry their colour in their corners, and beside it how much they hide of what lies under them. A
crust is worked out from the body it sits on, so it follows every bump of it; what the photograph cannot
tell is how far its lace stands off, so the plan says that. Lengths are in centimetres.
"""
from itertools import permutations

import cv2
import numpy as np
from scipy.ndimage import zoom
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import connected_components
from scipy.stats import norm

import bodies
import paper
import solid
from bodies import SIZE, Body

LACE = dict(lift=.05, reach=.4, open=.3, hole=.5, thin=.034, sheets=3, over=.06, clear=.45, most=26000, fine=.036, tone=[252, 234, 196])
WHISK = dict(many=90, long=.42, high=.2, thick=.026, arch=.62, skin=.55, pane=.34, clear=.22, lean=.45, tone=[250, 232, 184], brown=[238, 196, 120])
CRUST = dict(many=40, long=.8, high=.26, thin=.018, bead=.034, holes=3, points=3, lean=.35, across=.8, clear=.5, step=.026, each=760, tone=[255, 231, 168], brown=[246, 200, 120])
BATTER = dict(shell=1, cover=.8, long=.9, thin=.02, blobs=.36, swell=1., relief=.05, spots=[], many=14, reach=.24, bead=.06, holes=.24, rim=0, rim_high=.6, flat=1.35, melt=.05, light=1., step=.045, clear=.5, frill_clear=.42,
              photo=.85, photo_hides=.6, most=40000, tone=[250, 226, 164], brown=[234, 192, 112])
FILM = dict(high=.04, soft=.5, clear=.55, step=.11, rough=.08)


def ease(x):
    x = np.clip(x, 0, 1)
    return x * x * (3 - 2 * x)


def skinned(value, start, step):
    """The surface where `value` is nothing, cut through tetrahedra.

    `bodies.net` gives both faces of a sheet thinner than its cells the same corners, and nothing can make such a
    net lighter. This one keeps them apart however thin the sheet is."""
    shape = np.array(value.shape)
    cells = shape - 1
    inside = value < 0
    count = sum(inside[a:a + cells[0], b:b + cells[1], c:c + cells[2]].astype(np.int8) for a in (0, 1) for b in (0, 1) for c in (0, 1))
    where = np.argwhere((count > 0) & (count < 8))
    pace = np.array((shape[1] * shape[2], shape[2], 1))
    flat = value.ravel()
    corners = []
    for order in permutations(range(3)):
        # From one corner of a cell to the one across it, one axis after another.
        walk = np.cumsum(np.vstack((np.zeros(3, int), np.eye(3, dtype=int)[list(order)])), axis=0)
        four = np.sort((where @ pace)[:, None] + walk @ pace, 1)
        within = flat[four] < 0
        for k in range(1, 15):
            mine = four[(within == [(k >> i) & 1 for i in range(4)]).all(1)]
            own, other = [i for i in range(4) if (k >> i) & 1], [i for i in range(4) if not (k >> i) & 1]
            if len(own) == 2:
                (a, b), (c, d) = own, other
                loops = [((a, c), (a, d), (b, d)), ((a, c), (b, d), (b, c))]
            else:
                lone, rest = (own[0], other) if len(own) == 1 else (other[0], own)
                loops = [tuple((lone, r) for r in rest)]
            corners += [np.stack([np.stack((mine[:, a], mine[:, b]), 1) for a, b in loop], 1) for loop in loops]
    ends = np.sort(np.concatenate(corners).reshape(-1, 2), 1)
    keys, faces = np.unique(ends[:, 0] * len(flat) + ends[:, 1], return_inverse=True)
    faces = faces.reshape(-1, 3)
    p, q = keys // len(flat), keys % len(flat)
    spot = lambda i: np.stack(np.unravel_index(i, value.shape), -1).astype(float)
    share = (flat[p] / (flat[p] - flat[q]))[:, None].clip(.02, .98)
    grid = spot(p) * (1 - share) + spot(q) * share
    # Out is the way in which the value grows.
    a, b, c = (grid[faces[:, i]] for i in range(3))
    middle, facing = (a + b + c) / 3, np.cross(b - a, c - a)
    facing /= np.maximum(np.linalg.norm(facing, axis=1, keepdims=True), 1e-9)
    ahead, behind = (bodies.map_coordinates(value, (middle + way * .3 * facing).T, order=1, mode="nearest") for way in (1, -1))
    faces = np.where((ahead < behind)[:, None], faces[:, ::-1], faces)
    return np.array(start) + grid * np.array(step), faces


def softened(points, faces, times=4):
    """Batter has no sharp edge: every corner moves toward its neighbours, and then a little back so nothing shrinks."""
    edges = np.concatenate((faces[:, :2], faces[:, 1:], faces[:, ::2]))
    edges = np.concatenate((edges, edges[:, ::-1]))
    near = coo_matrix((np.ones(len(edges)), edges.T), (len(points),) * 2).tocsr()
    count = np.maximum(np.asarray(near.sum(1)), 1)
    for _ in range(times):
        for way in (.55, -.5):
            points = points + way * (near @ points / count - points)
    return points


def rounder(a, b, r):
    """Where both hold, with a round edge between them."""
    return np.maximum(a, b) + np.maximum(r - np.abs(a - b), 0) ** 2 / (4 * r)


def whole_ones(points, faces, least):
    """Leaves out the specks that hang in the air."""
    count, names = connected_components(coo_matrix((np.ones(len(faces) * 2), (faces[:, [0, 1]].ravel(), faces[:, [1, 2]].ravel())), (len(points),) * 2), directed=False)
    size = np.bincount(names[faces[:, 0]], minlength=count)
    faces = faces[size[names[faces[:, 0]]] > least]
    used, faces = np.unique(faces, return_inverse=True)
    return points[used], faces.reshape(-1, 3)


def lace(body, photo, frame, seed):
    """A crust of batter: a net of holes a little off the body, and ragged thin sheets that stand out from its sides."""
    one = LACE | (body.one["lace"] if isinstance(body.one["lace"], dict) else {})
    value, start, steps = body.more.pop("field")
    fine = one["fine"]
    value = zoom(value, np.array(steps) / fine, order=1)
    spans = [(value.shape[k], start[k]) for k in range(3)]
    # Zooming keeps the first and the last place where they were.
    old = body.more.pop("spans")
    axes = [np.linspace(a, a + long, n) for (n, a), long in zip(spans, old)]
    cell = np.array([axis[1] - axis[0] for axis in axes])
    near = (value > -.06) & (value < one["reach"] * 1.5)
    index = np.argwhere(near)
    places = np.stack([axes[k][index[:, k]] for k in range(3)], -1)
    v, hole = value[near], one["hole"]
    broad, blots, small = bodies.rough_at(places, hole * 3.4, seed), bodies.rough_at(places, hole * 1.9, seed + 1), bodies.rough_at(places, hole * .9, seed + 2)
    thick = one["thin"] * np.clip(1 + .35 * broad, .6, 1.7)
    holes = lambda share: (blots * .85 + small * .2 - norm.ppf(1 - np.clip(share, .01, .97)) * .85) * hole * .3
    spots = frame.spot(places[:, :2])
    low, tall = solid.read(np.where(body.whole, body.base, 0), spots), body.more["thick"][body.whole].max()
    low = np.where(low > 0, low, np.median(body.base[body.whole]))
    flat = places * (1, 1, 0)
    # How far a place lies outside the outline, seen from above.
    out_ = solid.read(cv2.distanceTransform((~body.whole).astype(np.uint8), cv2.DIST_L2, 5) * frame.cm, spots)
    # A drop runs round every hole, so its edge is thicker than the skin beside it.
    bead = lambda gap: .5 * one["thin"] * np.exp(-((gap / (one["thin"] * 1.6)) ** 2))
    # The photograph shows the batter on the top already, so the net leaves that bare and hangs on the sides.
    shown = ease((places[:, 2] - low - tall * .45) / (tall * .3)) * ease((.12 - out_) / .12)
    gap = holes(one["open"] + (1 - one["over"] - one["open"]) * shown)
    crust = rounder(np.abs(v - one["lift"] * np.clip(.75 + .5 * broad, .1, 2)) - thick - bead(gap), gap, .03)
    # How far a sheet reaches changes along the side: here a long tongue, there hardly anything.
    far = one["reach"] * np.clip(.5 + .5 * bodies.rough_at(flat, 1.5, seed + 3) + .22 * bodies.rough_at(flat, .5, seed + 4), .05, 1.4)
    for k in range(one["sheets"]):
        level = low + tall * (.1 + .24 * k) + .16 * bodies.rough_at(flat, 1.8, seed + 10 + k) + v * .35 * bodies.rough_at(flat, 1.1, seed + 20 + k)
        sheet = np.maximum(np.abs(places[:, 2] - level) * .85 - thick * .9, v - far * (1 - .35 * k))
        gap = holes(one["open"] * (.5 + 1.1 * np.clip(v / one["reach"], 0, 1)))
        sheet = rounder(sheet - bead(gap), gap, .03)
        crust = np.minimum(crust, np.maximum(sheet, -v - .02))
    field = np.full(value.shape, .2, np.float32)
    field[near] = crust
    points, faces = skinned(field, [axis[0] for axis in axes], cell)
    points, faces = whole_ones(points, faces, 90)
    if len(faces) > one["most"]:
        points, faces = whole_ones(*solid.lighter(softened(points, faces, 8), faces, one["most"]), 12)
    spots = frame.spot(points[:, :2])
    out = np.clip(bodies.map_coordinates(value, ((points - [a[0] for a in axes]) / cell).T, order=1, mode="nearest") / one["reach"], 0, 1)
    soft = cv2.GaussianBlur(photo.astype(np.float32), (0, 0), 1.2)
    # Past its outline the photograph shows what lies beside the piece, so the batter takes its own colour there.
    seen = (1 - ease(out / .3)) * solid.read(cv2.erode(body.seen.astype(np.uint8), np.ones((5, 5))).astype(float), spots) * one.get("photo", .6)
    tone = np.array(one["tone"][::-1], float)
    batter = tone * (1 + .05 * bodies.rough_at(points, .5, seed + 5)[:, None]) * (1 - np.array((.34, .18, .06)) * (ease((out - .45) / .5) * .7)[:, None])
    own = np.stack([solid.read(soft[..., i], spots) for i in range(3)], -1)
    result = Body(body.name + "_crust", body.one | dict(own=0, kind="lace", clear=one["clear"], rough=one.get("rough", .3)), np.zeros_like(body.seen), body.whole)
    result.points, result.faces = points, faces
    result.base = result.top = np.full((SIZE, SIZE), -9.)
    hidden = 1 - one["clear"] * np.clip(.75 + .5 * out + .18 * bodies.rough_at(points, .45, seed + 6), .3, 1.5)
    result.more.update(ready=1, tone=(batter * (1 - seen[:, None]) + own * seen[:, None]).clip(0, 255), alpha=hidden.clip(.12, 1))
    return result


def whisked(body, frame, seed):
    """Batter that ran off in the oil: thin arches that stand clear of the food, some with a skin of batter across them,
    and free points with a drop on them. Asked for by `whisk`: how `many`, how `long` and `high` in cm, how `thick`."""
    from scipy.spatial import cKDTree
    import strewn
    one = WHISK | (body.one["whisk"] if isinstance(body.one["whisk"], dict) else {})
    pick, points = np.random.default_rng(seed), body.points
    facing = solid.normals(points, body.faces)
    tree = cKDTree(points)
    low, high = points[:, 2].min(), points[:, 2].max()
    share = (points[:, 2] - low) / max(high - low, .1)
    # They hang in bunches, mostly on the shoulders and the sides, seldom underneath.
    weight = np.clip(bodies.rough_at(points, 1.1, seed) + .35, .04, 1.5) * np.clip(1.15 - np.abs(facing[:, 2] - one["lean"]), .05, 1) * (share > .12) * (facing[:, 2] > -.35)
    if one.get("keep"):         # Not where the food shows bare, as at the tail of a prawn.
        line = frame.place(np.array(one["keep"], float) / 1.6)
        weight = weight * (np.linalg.norm(points[:, None, :2] - line[None], axis=2).min(1) > one.get("free", .5))
    parts, tones, hides = [], [], []
    tone, brown = np.array(one["tone"][::-1], float), np.array(one["brown"][::-1], float)

    def put(p, f, far, hide, own):
        parts.append((p, f))
        tones.append((tone * (1 - far[:, None]) + brown * far[:, None]) * own)
        hides.append(np.full(len(p), hide))

    for i in pick.choice(len(points), int(one["many"]), p=weight / weight.sum()):
        a, up, own = points[i], facing[i], pick.uniform(.95, 1.05)
        side = np.cross(up, pick.normal(size=3))
        side /= max(np.linalg.norm(side), 1e-6)
        thick, long = one["thick"] * pick.uniform(.7, 1.5), one["long"] * pick.uniform(.45, 1.3)
        t = np.linspace(0, 1, 9)
        wild = np.cumsum(pick.normal(0, .11, (9, 3)), 0) * long
        wild -= t[:, None] * wild[-1]
        if pick.random() < one["arch"]:
            j = tree.query(a + side * long)[1]
            b, rise = points[j], up + facing[j] * .8
            rise /= max(np.linalg.norm(rise), 1e-6)
            tall = one["high"] * pick.uniform(.4, 1.3)
            foot = a + (b - a) * t[:, None]
            path = foot + rise * (tall * np.sin(np.pi * t) ** .7 - .035)[:, None] + wild * .6
            girth = thick * (.75 + 1.1 * np.abs(2 * t - 1) ** 2.2) * pick.uniform(.8, 1.25, 9)
            if pick.random() < one["skin"]:
                # A pane of batter between the arch and the food, thinner in its middle. Seen from both sides.
                rows = np.stack([foot + (path - foot) * s for s in (.0, .5, 1.)])
                net = rows.reshape(-1, 3)
                q = np.array([(r * 9 + c, r * 9 + c + 1, r * 9 + c + 10, r * 9 + c + 9) for r in range(2) for c in range(8)])
                f = np.vstack((q[:, :3], q[:, [0, 2, 3]]))
                across = np.cross(b - a, rise)
                across /= max(np.linalg.norm(across), 1e-6)
                net = np.vstack((net + across * .008, net - across * .008))
                put(net, np.vstack((f, f[:, ::-1] + 27)), np.zeros(54), one["pane"], own)
        else:
            curl = side * pick.uniform(.2, .8) + np.array((0, 0, pick.uniform(-.2, .5)))
            path = a - up * .03 + (up * t[:, None] + curl * t[:, None] ** 2) * long * .75 + wild * .8
            girth = thick * (1.5 - 1.25 * t)
            girth[pick.integers(4, 9)] *= 1.9
        p, f = strewn.tube(path, 1., 1., 6, girth=np.maximum(girth, .009))
        far = np.concatenate((np.repeat(np.sin(np.pi * t * .5) ** 2, 6), (0, 1))) * .45
        put(p, f, far, 1 - one["clear"], own)
    offset = np.cumsum([0] + [len(p) for p, _ in parts[:-1]])
    result = Body(body.name + "_wisp", body.one | dict(own=0, kind="lace", clear=one["clear"], rough=one.get("rough", .24)), np.zeros_like(body.seen), body.whole)
    result.points = np.concatenate([p for p, _ in parts])
    result.faces = np.concatenate([f + n for n, (_, f) in zip(offset, parts)])
    keep = result.points[:, 2] > low + .01
    result.points[:, 2] = np.where(keep, result.points[:, 2], low + .01)
    result.base = result.top = np.full((SIZE, SIZE), -9.)
    result.more.update(ready=1, tone=np.concatenate(tones).clip(0, 255), alpha=np.concatenate(hides).clip(.12, 1))
    return result


def flap(one, pick, long, high):
    """One frill of batter, lying flat: ragged above, with points and holes, and a drop along every edge."""
    cell = one["step"]
    pad = 4
    n, m = int(long / cell) + 2 * pad, int(high * 1.7 / cell) + 2 * pad
    u, v = np.meshgrid((np.arange(n) - pad) * cell, (np.arange(m) - pad) * cell, indexing="ij")
    noise = lambda r: (lambda f: f / max(f.std(), 1e-6))(cv2.GaussianBlur(pick.normal(size=(n + 40, m + 40)).astype(np.float32), (0, 0), r / cell)[20:-20, 20:-20])
    t = np.clip(u / long, 0, 1)
    edge = high * (.78 + .24 * noise(.09)[:, m // 2, None]) * np.clip(np.sin(np.pi * t), 0, 1) ** .4
    for _ in range(pick.poisson(one["points"])):
        at, wide = pick.uniform(.1, .9) * long, pick.uniform(.05, .1)
        edge = edge + high * pick.uniform(.3, .8) * np.exp(-np.abs((u - at - (v / high) * pick.uniform(-.06, .06)) / wide) ** 1.5) * np.sin(np.pi * at / long) ** .5
    # Positive within the batter. It goes on a little below the food's own surface.
    room = np.minimum(np.minimum(edge - v + .012 * noise(.04), v + .06), np.minimum(u, long - u))
    for _ in range(pick.poisson(one["holes"])):
        r = pick.uniform(.025, .07)
        c, d, wide = pick.uniform(.12, .88) * long, pick.uniform(.3, .75) * high, pick.uniform(1., 1.9)
        room = np.minimum(room, (np.hypot((u - c) / wide, v - d) - r) + .01 * noise(.05))
    room = np.minimum(room, .2)
    half = one["thin"] * (.8 + .3 * np.clip(noise(.05), -1, 2)) + one["bead"] * np.exp(-((room - one["bead"] * .9) / (one["bead"] * .95)) ** 2)
    for _ in range(int(long * high * 55)):          # small bubbles in the crust
        r, c, d = pick.uniform(.025, .055), pick.uniform(0, long), pick.uniform(0, high * .8)
        half = np.maximum(half, np.sqrt(np.maximum(r * r - (u - c) ** 2 - (v - d) ** 2, 0)) * .9)
    half = half * np.sqrt(np.clip(room / (one["bead"] * .8), 0, 1))
    deep = np.arange(-.09, .0901, .018)
    value = np.abs(deep) - half[..., None]
    value[..., 0] = value[..., -1] = .05
    value = np.where(room[..., None] > 0, value, np.maximum(value, .004 - room[..., None]))
    points, faces = skinned(value, (-pad * cell, -pad * cell, deep[0]), (cell, cell, .018))
    points, faces = whole_ones(points, faces, 400)
    points = softened(points, faces, 3)
    if len(faces) > one["each"]:
        points, faces = solid.lighter(points, faces, one["each"])
    return points, faces, lambda p: bodies.map_coordinates(room, (p[:, :2] / cell + pad).T, order=1, mode="nearest")


def crusted(body, frame, seed):
    """The crust of a thin batter, as `crust` asks for it: half-clear sheets that stand up from the food in bunches,
    with holes, points and a drop along their edges. Between them the food itself stays in sight."""
    from scipy.spatial import cKDTree
    one = CRUST | (body.one["crust"] if isinstance(body.one["crust"], dict) else {})
    pick, points = np.random.default_rng(seed), body.points
    facing = solid.normals(points, body.faces)
    tree = cKDTree(points)
    low, high = points[:, 2].min(), points[:, 2].max()
    share = (points[:, 2] - low) / max(high - low, .1)
    weight = np.clip(bodies.rough_at(points, .8, seed) + .3, .03, 1.5) * np.clip(1.15 - np.abs(facing[:, 2] - one["lean"]), .05, 1) * (share > .1) * (facing[:, 2] > -.3)
    if one.get("keep"):
        line = frame.place(np.array(one["keep"], float) / 1.6)
        weight = weight * (np.linalg.norm(points[:, None, :2] - line[None], axis=2).min(1) > one.get("free", .5))
    # The food's own long way: batter gathers across it, in the folds.
    flat = points[:, :2] - points[:, :2].mean(0)
    way = np.append(np.linalg.svd(flat[::max(1, len(flat) // 4000)], full_matrices=False)[2][0], 0.)
    parts, tones, hides, taken = [], [], [], []
    tone, brown = np.array(one["tone"][::-1], float), np.array(one["brown"][::-1], float)
    for i in pick.choice(len(points), int(one["many"]) * 3, p=weight / weight.sum()):
        a, up = points[i], facing[i]
        if len(parts) >= one["many"]:
            break
        if taken and np.linalg.norm(np.array(taken) - a, axis=1).min() < one["long"] * .2:
            continue
        taken.append(a)
        side = np.cross(up, way) * one["across"] + pick.normal(0, .45, 3)
        side -= up * (side @ up)
        side /= max(np.linalg.norm(side), 1e-6)
        long, tall = one["long"] * pick.uniform(.55, 1.35), one["high"] * pick.uniform(.55, 1.35)
        p, f, room = flap(one, pick, long, tall)
        if len(f) < 20:
            continue
        # Its foot follows the food, a little to and fro.
        t = np.linspace(-.5, .5, 13)
        turn = np.cross(up, side)
        foot = a + side * (t * long)[:, None] + turn * (.09 * np.sin(t * pick.uniform(5, 9) + pick.uniform(0, 6)) * long)[:, None]
        near = tree.query(foot, 6)[1]
        foot, rise = points[near].mean(1), facing[near].mean(1)
        for _ in range(3):
            foot[1:-1], rise[1:-1] = (foot[:-2] + 2 * foot[1:-1] + foot[2:]) / 4, (rise[:-2] + 2 * rise[1:-1] + rise[2:]) / 4
        over = turn * pick.normal(0, one.get("lie", .55)) + np.array((0, 0, pick.uniform(-.1, .3)))
        rise = rise + over
        rise /= np.maximum(np.linalg.norm(rise, axis=1, keepdims=True), 1e-6)
        s = np.clip(p[:, 0] / long, 0, 1) * 12
        at = lambda rows: np.stack([np.interp(s, np.arange(13), rows[:, k]) for k in range(3)], -1)
        out = at(rise)
        thick = np.cross(side, out)
        thick /= np.maximum(np.linalg.norm(thick, axis=1, keepdims=True), 1e-6)
        curl = pick.normal(0, 1.1) * p[:, 1] ** 2 + .05 * np.sin(p[:, 0] * pick.uniform(7, 13) + p[:, 1] * 6) * np.clip(p[:, 1] / tall, 0, 1)
        beads = np.exp(-(np.maximum(room(p) - .03, 0) / .03) ** 2) * (p[:, 1] > .02)
        world = at(foot) + out * (p[:, 1] + .01)[:, None] + thick * (p[:, 2] + curl)[:, None]
        far = np.clip(p[:, 1] / (tall * 1.3), 0, 1) ** 1.5 * .5 * pick.uniform(.3, 1.2)
        parts.append((world, f))
        tones.append((tone * (1 - far[:, None]) + brown * far[:, None]) * pick.uniform(.95, 1.04) * (1 + .05 * beads[:, None]))
        hides.append(1 - one["clear"] * (1 - .55 * beads) * (1 - .6 * np.exp(-np.maximum(p[:, 1], 0) / .04)))
    offset = np.cumsum([0] + [len(p) for p, _ in parts[:-1]])
    result = Body(body.name + "_crust", body.one | dict(own=0, kind="lace", clear=one["clear"], rough=one.get("rough", .2)), np.zeros_like(body.seen), body.whole)
    result.points = np.concatenate([p for p, _ in parts])
    result.faces = np.concatenate([f + n for n, (_, f) in zip(offset, parts)])
    result.points[:, 2] = np.maximum(result.points[:, 2], low + .012)
    result.base = result.top = np.full((SIZE, SIZE), -9.)
    result.more.update(ready=1, tone=np.concatenate(tones).clip(0, 255), alpha=np.concatenate(hides).clip(.12, 1))
    return result


def ruffle(at, out, aside, up, half, far, one, pick, wave):
    """A ragged little sheet of batter that hangs out of the coat, told as beads: thick at its rim, with holes behind it."""
    gap = one["bead"] * 1.35
    s, h = np.meshgrid(np.arange(-half, half + gap, gap), np.arange(-gap, far + gap, gap), indexing="ij")
    s, h = (k.ravel() + pick.normal(0, gap * .2, k.size) for k in (s, h))
    turn, way = pick.uniform(0, 6.3, 3), pick.uniform(5, 9, 3)
    edge = far * np.sqrt(np.clip(1 - (s / half) ** 2, 0, 1)) * (.78 + .16 * np.sin(s * way[0] + turn[0]) + .14 * np.sin(s * way[1] * 2.2 + turn[1]))
    keep = h < edge
    s, h, edge = s[keep], h[keep], edge[keep]
    rim = np.clip(1 - (edge - h) / (gap * 1.2), 0, 1)
    middle = np.sin(s * way[2] * 1.6 + turn[2]) * np.sin(h * way[0] * 2.4 + turn[1])
    keep = (middle < 1 - 2 * one["holes"]) | (rim > .25) | (h < gap)
    s, h, rim = s[keep], h[keep], rim[keep]
    lift = wave * (np.sin(s * way[1] * 1.3 + turn[2]) * .5 + pick.normal(0, .6) * h / far) * np.clip(h / far, 0, 1)
    places = at + np.outer(s, aside) + np.outer(h, out) + np.outer(lift, up)
    return np.column_stack((places, one["bead"] * (.62 + .5 * rim) * np.exp(pick.normal(0, .16, len(s)))))


def battered(body, photo, frame, seed):
    """A thin frying batter, as `batter` asks for it: a glassy skin that swells into soft blisters and leaves the food bare
    in places, and round frills that hang out of it. `spots` ([x, y, r] in the plan's places) are the frills that the
    photograph shows; `many` more stand round the sides, and with `rim` one runs along the whole outline."""
    from scipy.spatial import cKDTree
    one = BATTER | (body.one["batter"] if isinstance(body.one["batter"], dict) else {})
    pick, step = np.random.default_rng(seed), one["step"]
    points, tree = body.points, cKDTree(body.points)
    facing = solid.normals(points, body.faces)
    facing = facing[tree.query(points, 9)[1]].mean(1)
    facing /= np.maximum(np.linalg.norm(facing, axis=1, keepdims=True), 1e-9)
    low, tall = points[:, 2].min(), np.ptp(points[:, 2])
    outline = solid.outline(body.whole, frame, .08)
    inward = np.array([outline[np.linalg.norm(outline - p, axis=1) < max(.9, tall)].mean(0) - p for p in outline])
    ahead = np.roll(outline, -1, 0) - np.roll(outline, 1, 0)
    outward = np.column_stack((ahead[:, 1], -ahead[:, 0]))
    outward *= -np.sign((outward * inward).sum(1).sum())
    outward /= np.maximum(np.linalg.norm(outward, axis=1, keepdims=True), 1e-9)
    kept = np.ones(len(outline), bool)
    line = frame.place(np.array(one["keep"], float) / 1.6) if one.get("keep") else None
    bare_near = lambda p: np.linalg.norm(p[:, None, :2] - line[None], axis=2).min(1) if line is not None else np.full(len(p), 9.)
    kept = bare_near(outline) > one.get("free", .3) + .15
    beads = []
    def hang(k, share, half, far, rise, wave):
        out = np.append(outward[k] * np.cos(rise), np.sin(rise))
        aside = np.append(np.array((-outward[k][1], outward[k][0])), 0.)
        high = low + tall * share
        # Its foot stands on the side of the food at that height.
        row = points[np.abs(points[:, 2] - high) < max(.12, tall * .12)]
        foot = row[((row[:, :2] - outline[k] - outward[k] * .1) ** 2).sum(1).argmin()] if len(row) else np.append(outline[k], high)
        beads.append(ruffle(foot - out * one["bead"], out, aside, np.cross(aside, out), half, far + one["bead"], one, pick, wave))
    for x, y, r, *more in one["spots"]:
        c, r = frame.place(np.array((x, y), float) / 1.6), r / 1.6 * frame.cm
        k = np.linalg.norm(outline - c, axis=1).argmin()
        hang(k, more[0] if more else pick.uniform(.35, .65), r, max((c - outline[k]) @ outward[k] + r * .9, .12), pick.normal(0, .18), .1)
    ok = np.flatnonzero(kept)
    for _ in range(int(one["many"]) if len(ok) else 0):
        hang(pick.choice(ok), pick.uniform(.12, .85), pick.uniform(.18, .42), one["reach"] * pick.uniform(.5, 1.1), pick.normal(.1, .4), .09)
    if one["rim"]:
        # One film along the edge, now wide and now narrow, with a thicker lip and small holes behind it.
        heights = one["rim_high"] if isinstance(one["rim_high"], list) else [one["rim_high"]]
        gap = one["bead"] * .95
        walk = np.append(0, np.linalg.norm(np.diff(np.vstack((outline, outline[:1])), axis=0), axis=1).cumsum())
        far = np.arange(0, walk[-1], gap)
        fine = np.stack([np.interp(far, walk, np.append(outline[:, i], outline[0, i])) for i in (0, 1)], 1)
        aim = outward[cKDTree(outline).query(fine)[1]]
        aim = np.stack([np.convolve(np.pad(aim[:, i], 4, "wrap"), np.ones(9) / 9, "valid") for i in (0, 1)], 1)
        ok = bare_near(fine) > one.get("free", .3) + .15
        for number, share in enumerate(heights):
            a, b, c = pick.uniform(0, 6.3, 3)
            wide = one["rim"] * (.62 + .4 * np.sin(far * 2.3 + a) * np.sin(far * 4.9 + b) + .28 * np.sin(far * 8.7 + c) + .16 * np.sin(far * 17 + a)).clip(.1, 1.5)
            high = low + tall * share
            row = points[np.abs(points[:, 2] - high) < max(.08, tall * .16)]
            foot = row[cKDTree(row[:, :2]).query(fine)[1]]
            foot = np.column_stack([np.convolve(np.pad(foot[:, i], 3, "wrap"), np.ones(7) / 7, "valid") for i in range(3)])
            for k in range(-1, int(1.5 * one["rim"] / gap) + 2):
                there = ok & (k * gap <= wide)
                lip = np.clip(1 - (wide - k * gap) / (gap * 1.3), 0, 1)
                hole = np.sin(far * 7.1 + c) * np.sin(far * 3.3 + k * .7 + a) > 1 - 2 * one["holes"]
                there &= ~(hole & (lip < .3) & (k > 0))
                at = foot + np.column_stack((aim * k * gap, (.05 * np.sin(far * 5 + b) + .03 * np.sin(far * 11 + c)) * k * gap / one["rim"] - .12 * (k * gap)))
                beads.append(np.column_stack((at, one["bead"] * (.68 + .4 * lip)))[there])
    beads = np.concatenate(beads) if beads else np.zeros((0, 4))
    start = np.minimum(points.min(0), beads[:, :3].min(0) if len(beads) else 9.) - .16
    stop = np.maximum(points.max(0), beads[:, :3].max(0) if len(beads) else -9.) + .22
    shape = np.ceil((stop - start) / step).astype(int) + 1
    cells = start + np.stack(np.meshgrid(*[np.arange(n) for n in shape], indexing="ij"), -1) * step
    # How far every place is outside of the food, told by its nearest corner.
    away, which = tree.query(cells.reshape(-1, 3), distance_upper_bound=.42)
    near = np.isfinite(away)
    which = np.where(near, which, 0)
    outside = np.where(near, ((cells.reshape(-1, 3) - points[which]) * facing[which]).sum(1), .5)
    spots = frame.spot(points[:, :2])
    lab = cv2.cvtColor(photo.clip(0, 255).astype(np.uint8), cv2.COLOR_BGR2LAB).astype(np.float32)
    top = ease((facing[:, 2] - .1) / .4)
    if one["shell"]:
        light = cv2.GaussianBlur(lab[..., 0], (0, 0), 1.2)
        light = solid.read(np.clip((light - cv2.GaussianBlur(light, (0, 0), 7)) / 16, -1.3, 1.3), spots) * top
        red = solid.read(cv2.GaussianBlur(lab[..., 1] - lab[..., 2] * .5, (0, 0), 1.5), spots)
        red = (red - np.median(red)) / max(red.std(), 1e-3)
        wish = bodies.rough_at(points, one["long"], seed + 1) * (1 - .6 * top) + .4 * bodies.rough_at(points, one["long"] * .4, seed + 2) - red * top * .8
        wish = np.minimum(wish - np.quantile(wish, 1 - one["cover"]), (bare_near(points) - one.get("free", .3)) * 3)
        middle = pick.choice(len(points), min(len(points), int(1.5 * len(points) * .003 / max(one["blobs"], .1) ** 2) + 8), replace=False)
        round_ = one["blobs"] * np.exp(pick.normal(0, .3, len(middle)))
        gap, k = cKDTree(points[middle]).query(points, min(8, len(middle)))
        blister = (np.sqrt(np.maximum(round_[k] ** 2 - gap ** 2, 0)) - .74 * round_[k]).max(1).clip(0, None) * one["swell"]
        thick = (one["thin"] + blister + one["relief"] * light) * ease(wish / .5 + .1) - .035 * (1 - ease(wish / .35 + .4))
        value = outside - thick[which]
    else:
        thick, value = np.zeros(len(points)), outside * 0 + .5
    value = value.reshape(shape)
    for x, y, z, r in beads:
        a = np.maximum(((np.array((x, y, z)) - r - .06 - start) / step).astype(int), 0)
        b = np.minimum(((np.array((x, y, z)) + r + .06 - start) / step).astype(int) + 2, shape)
        block = np.s_[a[0]:b[0], a[1]:b[1], a[2]:b[2]]
        ball = np.linalg.norm((cells[block] - (x, y, z)) * (1, 1, one["flat"]), axis=-1) - r
        value[block] = np.minimum(value[block], ball) - np.maximum(one["melt"] - np.abs(value[block] - ball), 0) ** 2 / (4 * one["melt"])
    p, f = bodies.net(value, start, step)
    p = softened(p, f, 2)
    where = tree.query(p)[1]
    out = ((p - points[where]) * facing[where]).sum(1)
    f = f[~(out[f] < -.004).all(1)]          # What lies in the food itself is never seen.
    used, f = np.unique(f, return_inverse=True)
    p, f = whole_ones(p[used], f.reshape(-1, 3), 60)
    if len(f) > one["most"]:
        p, f = solid.lighter(p, f, one["most"])
    where = tree.query(p)[1]
    out = ((p - points[where]) * facing[where]).sum(1)
    far = np.maximum(out - np.maximum(thick[where], 0) - .015, 0)
    frill = ease(far / .1)
    n = solid.normals(p, f)
    at = frame.spot(p[:, :2])
    soft = cv2.GaussianBlur(photo.astype(np.float32), (0, 0), .7)
    own = np.stack([solid.read(soft[..., i], at) for i in range(3)], -1)
    # Past the outline the photograph shows batter only where it is golden, and else the plate.
    inner = solid.read(cv2.GaussianBlur(cv2.erode(body.whole.astype(np.uint8), np.ones((5, 5))).astype(np.float32), (0, 0), 1.5), at)
    gold = np.clip((solid.read(lab[..., 2], at) - 138) / 10, 0, 1)
    own = own * np.array(one["light"] if isinstance(one["light"], list) else [one["light"]] * 3, float)[::-1]
    share = np.maximum(inner * (1 - frill), gold * .8) * ease((n[:, 2] - .1) / .45) * one["photo"]
    tone, brown = np.array(one["tone"][::-1], float), np.array(one["brown"][::-1], float)
    deep = (frill * np.clip(.35 + .5 * bodies.rough_at(p, .5, seed + 5), 0, .9))[:, None]
    batter = (tone * (1 - deep) + brown * deep) * (1 + .035 * bodies.rough_at(p, .3, seed + 14))[:, None]
    hidden = (1 - one["clear"] * np.clip(1.35 - out / .09, .3, 1.3)) * (1 - frill) + (1 - one["frill_clear"]) * frill
    hidden = np.maximum(hidden, share * one["photo_hides"])
    result = Body(body.name + "_crust", body.one | dict(own=0, kind="lace", clear=one["clear"], rough=one.get("rough", .14)), np.zeros_like(body.seen), body.whole)
    result.points, result.faces = np.column_stack((p[:, :2], np.maximum(p[:, 2], low + .012))), f
    result.base = result.top = np.full((SIZE, SIZE), -9.)
    result.more.update(ready=1, tone=(batter * (1 - share[:, None]) + own * share[:, None]).clip(0, 255), alpha=hidden.clip(.15, 1))
    return result


def film(one, mask, ground, photo, frame, seed=0):
    """Juice, oil or syrup on a plate: thickest in its middle, and at its edge thinner and clearer until it is gone."""
    one = FILM | one
    whole = bodies.even(mask, 2.)
    away = bodies.deep(whole) * frame.cm
    wave = cv2.GaussianBlur(np.random.default_rng(seed).normal(size=(SIZE, SIZE)).astype(np.float32), (0, 0), .35 / frame.cm)
    full = ease(away / one["soft"] * (1 + .3 * wave / wave.std()))
    even = cv2.GaussianBlur(ground.astype(np.float32), (0, 0), 1.5)
    top = even + .006 + one["high"] * np.sin(full * np.pi / 2)
    points, faces = paper.grid(whole, top, frame, one["step"])
    spots = frame.spot(points[:, :2])
    soft = cv2.GaussianBlur(photo.astype(np.float32), (0, 0), 3)
    tone = np.stack([solid.read(soft[..., i], spots) for i in range(3)], -1)
    if "tone" in one:
        tone = tone * .3 + np.array(one["tone"][::-1], float) * .7
    body = Body(one["name"], one | dict(own=0), np.zeros_like(mask), whole)
    body.points, body.faces = points, faces
    body.more.update(ready=1, tone=tone, alpha=(1 - one["clear"]) * solid.read(full, spots))
    return body
