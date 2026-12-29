"""A dish built up in layers: the vessel, what lies on its floor, then every piece as a solid of its own.

`layers` in a dish's plan lists them from the bottom up. Each names pieces that parts.py found and
numbered, or outlines drawn by hand, and says how high they stand on whatever lies below them.
"""
import cv2
import numpy as np

import parts
import quilt
import skin
import solid
from model import Surface, unit

SIZE = skin.SIZE
LAYER = {"stand": 1., "crown": .3, "gain": 1., "gap": .075, "rough": .34, "belly": .08, "rim_in": .12, "crag": .5}
# How far a piece goes on under one that lies over it, in pixels.
TUCK = 30
# A sewn skin is this many pixels wide and high. A lower piece keeps the skin of its own top.
SEWN, THICK = 448, .4
# A piece with one of these wears photographed cuts on its sides.
CUT = {"face", "sides"}
# So many pixels of its sheet are for each of up to three sides.
STRIP = SIZE // 3
# All pieces together get about this many triangles, however many there are.
MOST = 190000


# How far over the edge the photograph is worn, and how far under a round piece closes, from straight up.
TURN, BELOW = np.radians(60), np.radians(158)


def outlines(plan, folder):
    """Every piece in the order it is laid down: what its layer says of it, and its outline."""
    known = parts.load(folder) if (folder / "parts.npz").exists() else []
    found = []
    for layer in plan["layers"]:
        one = LAYER | layer
        own = [known[i].copy() for i in one.get("parts", [])] + [solid.drawn(line) for line in one.get("lines", [])]
        if one.get("join") and own:
            own = [cv2.morphologyEx(np.any(own, 0).astype(np.uint8), cv2.MORPH_CLOSE, np.ones((9, 9))) > 0]
        for less in one.get("less", []):
            own = [mask & ~known[less] for mask in own]
        found += [(one, trimmed(mask)) for mask in own]
    return [(one, mask) for one, mask in found if mask.sum() > 60]


def hidden(plan, folder):
    """What the photograph shows of the sides of pieces that stand elsewhere. The floor is filled in under it."""
    known = parts.load(folder) if (folder / "parts.npz").exists() else []
    return [known[i] for layer in plan["layers"] for i in layer.get("hide", [])]


def trimmed(mask):
    """Without spikes and specks, which would stand up as thin walls."""
    calm = cv2.GaussianBlur(mask.astype(np.float32), (0, 0), 2.5) > .5
    count, names, stats, _ = cv2.connectedComponentsWithStats(calm.astype(np.uint8))
    return names == 1 + int(np.argmax(stats[1:, 4])) if count > 2 else calm


def within_mean(field, mask, reach):
    """A field smoothed over `reach` pixels without looking past the outline.

    Only the window round the outline is worked out, and what is very smooth at a smaller size."""
    rows, columns = window(mask, int(reach * 3) + 4)
    held, inside = np.where(mask, field, 0.)[rows, columns], mask[rows, columns].astype(float)
    small = int(np.clip(reach // 4, 1, 8))
    if small > 1:
        size = (max(1, held.shape[1] // small), max(1, held.shape[0] // small))
        held, inside = (cv2.resize(one, size, interpolation=cv2.INTER_AREA) for one in (held, inside))
    share = skin.smooth(inside, reach / small)
    done = skin.smooth(held, reach / small) / np.maximum(share, 1e-4)
    whole = np.zeros_like(field)
    whole[rows, columns] = cv2.resize(done, (columns.stop - columns.start, rows.stop - rows.start), interpolation=cv2.INTER_LINEAR)
    return whole


def window(mask, room):
    """The rows and columns round an outline, with some room."""
    y, x = np.nonzero(mask.any(1))[0], np.nonzero(mask.any(0))[0]
    if not len(y):
        return slice(0, SIZE), slice(0, SIZE)
    return (slice(max(0, y[0] - room), min(SIZE, y[-1] + room + 1)), slice(max(0, x[0] - room), min(SIZE, x[-1] + room + 1)))


def borne(one, mask, over, tall, ground, frame):
    """The whole outline of a piece, also where the ones laid later hide it, and the height of its top."""
    whole = mask | ((cv2.dilate(mask.astype(np.uint8), np.ones((3, 3)), iterations=TUCK) > 0) & over)
    away = cv2.distanceTransform(whole.astype(np.uint8), cv2.DIST_L2, 5)
    deep = max(away.max(), 1)
    # It rests on what is below, bridging the hollows: near the upper end of the ground under it.
    # A thin leaf bends over what it lies on. A thick piece bridges the hollows.
    leaf = one["stand"] < THICK
    calm = within_mean(ground, whole, 7 if leaf else max(deep * .8, 6))
    rest = calm if leaf else np.maximum(calm, np.percentile(ground[whole], 60) - .15)
    if not leaf and not CUT & one.keys() and not one.get("block"):
        # A round piece sinks between its neighbours until it touches what is under most of it.
        rest = np.minimum(rest, np.percentile(ground[mask], 30)) - .04 * one["stand"]
    arch = 1 - (1 - np.clip(away / deep, 0, 1)) ** 2
    if one.get("ball"):     # Round all over: the edge seen from above is its middle, halfway up.
        arch, one = np.sqrt(arch), one | {"crown": .5}
    seen = np.where(mask, tall, 0.)
    fine = np.where(mask, seen - within_mean(tall, mask, max(deep * .55, 8)), 0.)
    # The measured tilt of a piece is kept, but only as far as it could lean on its neighbours.
    lean = within_mean(tall, mask, max(deep * .55, 8))
    lean = np.where(mask, lean - np.median(lean[mask]), 0.)
    if one.get("lean", .6) == 0 or not mask.any():
        lean = np.zeros_like(lean)
    most = one["stand"] * .45
    soft = within_mean(np.clip(fine * one["gain"] + lean * one.get("lean", .6), -most, most), mask, 1.)
    top = rest - one.get("sink", 0) + one["stand"] * (1 - one["crown"] + one["crown"] * arch) + soft
    return whole, top


def cap(one, mask, tall, frame):
    """The part of a piece that faces up. Beyond it the photograph shows only its side, dark and
    squeezed to a sliver, so there the piece is given a side of its own instead."""
    steep = 0 if one.get("ball") else one.get("steep", .8)
    if not steep:
        return mask
    calm = within_mean(tall, mask, 3.)
    y, x = np.gradient(calm / frame.cm)
    deep = cv2.distanceTransform(mask.astype(np.uint8), cv2.DIST_L2, 5)
    # A side starts at the edge: a crease in the middle of a piece stays on top.
    band = deep < max(deep.max() * .75, 3)
    up = mask & ~((np.hypot(x, y) > steep) & band)
    up = cv2.morphologyEx(up.astype(np.uint8), cv2.MORPH_OPEN, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (9, 9)))
    up = trimmed(cv2.GaussianBlur(up.astype(np.float32), (0, 0), 7) > .5)
    return up & mask if up.sum() > .4 * mask.sum() else mask


def flare(edge, out, whole, frame, most):
    """How far the foot of a piece stands out beyond the edge of its top, in centimetres."""
    far, going = np.zeros(len(edge)), np.ones(len(edge), bool)
    for step in np.arange(.03, most, .03):
        going &= solid.read(whole.astype(float), frame.spot(edge + out * step)) > .5
        far[going] = step
    return cv2.GaussianBlur(np.tile(far, 3).reshape(-1, 1), (1, 0), 0, sigmaY=2.5).ravel()[len(far):2 * len(far)]


def owned(spots, mask):
    """Places at or past the edge of what the photograph shows of a piece, led back onto the piece itself.

    The last pixels before an outline already hold some of what lies beside it, which would show as a line."""
    at = np.clip(spots.round().astype(int), 0, SIZE - 1)
    if not mask.any():
        return spots
    rows, columns = window(mask, 60)
    low, high = np.array((columns.start, rows.start)), np.array((columns.stop, rows.stop)) - 1
    near = mask[rows, columns].astype(np.uint8)
    away = cv2.distanceTransform(cv2.copyMakeBorder(near, 1, 1, 1, 1, cv2.BORDER_CONSTANT), cv2.DIST_L2, 5)[1:-1, 1:-1]
    inner = (away > np.clip(away.max() * .16, 1.5, 6)).astype(np.uint8)
    if inner[tuple((np.clip(at, low, high) - low)[:, ::-1].T)].all():
        return spots
    _, names = cv2.distanceTransformWithLabels(1 - inner, cv2.DIST_L2, 5, labelType=cv2.DIST_LABEL_PIXEL)
    y, x = np.nonzero(inner)
    first = np.zeros((names.max() + 1, 2))
    first[names[y, x]] = np.stack((x, y), -1)
    row, column = np.mgrid[:near.shape[0], :near.shape[1]]
    here = np.stack((column, row), -1).astype(float)
    goal = first[names]
    back = 2 * goal - here
    there = np.clip(back.round().astype(int), 0, np.array(near.shape[::-1]) - 1)
    lands = inner[there[..., 1], there[..., 0]] > 0
    lead = np.where(lands[..., None], back, goal) - here
    # Neighbours are led the same way, or the picture would break up into blocks.
    out = (inner == 0).astype(float)
    share = np.maximum(cv2.GaussianBlur(out, (0, 0), 3), 1e-3)
    lead = np.stack([cv2.GaussianBlur(lead[..., i] * out, (0, 0), 3) / share * out for i in (0, 1)], -1)
    local = np.clip(spots, low, high) - low
    moved = np.stack([solid.read(lead[..., i], local) for i in (0, 1)], -1)
    return np.clip(spots, low, high) + moved


def eased(tall, frame, most=1.7):
    """The bed with no slope steeper than `most`, since a print from above would run down it in streaks."""
    high = tall.astype(np.float32).copy()
    for reach in (1, 2, 4, 8, 4, 2, 1, 1):
        for x, y in ((reach, 0), (0, reach), (reach, reach), (reach, -reach)):
            drop = most * frame.cm * float(np.hypot(x, y))
            for a, b in ((x, y), (-x, -y)):
                moved = cv2.warpAffine(high, np.float32([[1, 0, a], [0, 1, b]]), (SIZE, SIZE), borderMode=cv2.BORDER_REPLICATE)
                high = np.maximum(high, moved - drop)
    return high.astype(float)


def lumps(points, size, seed):
    """Even noise from -1 to 1 through space, its bumps about `size` centimetres wide."""
    rng = np.random.default_rng(seed)
    cells = rng.uniform(-1, 1, (32, 32, 32))
    at = points / size + rng.uniform(0, 32, 3)
    low = np.floor(at).astype(int)
    part = at - low
    part = part * part * (3 - 2 * part)
    total = np.zeros(len(points))
    for corner in np.ndindex(2, 2, 2):
        share = np.prod(np.where(corner, part, 1 - part), 1)
        total += share * cells[tuple(((low + corner) % 32).T)]
    return total


def patch(mask):
    """The largest plain stretch of a piece: its middle, its long and short direction, and half its sides."""
    away = cv2.distanceTransform(mask.astype(np.uint8), cv2.DIST_L2, 5)
    y, x = np.unravel_index(away.argmax(), away.shape)
    middle, half = np.array((x, y), float), max(away.max() * .66, 2)
    spots = np.argwhere(mask)[:, ::-1] - middle
    long = np.linalg.eigh(np.cov(spots.T))[1][:, 1] if len(spots) > 2 else np.array((1., 0))
    short = np.array((-long[1], long[0]))
    reach = half
    while reach < SIZE:
        ends = middle + np.outer((-1, -1, 1, 1), long) * (reach + 2) + np.outer((-1, 1, -1, 1), short) * half
        at = ends.round().astype(int)
        if (at < 0).any() or (at >= SIZE).any() or not mask[at[:, 1], at[:, 0]].all():
            break
        reach += 2
    return middle, long, short, reach, half


def plain(picture, top):
    """A top without what is strewn on it: the spots whose colour is far from most of it."""
    lab = cv2.cvtColor((picture / 255).astype(np.float32), cv2.COLOR_BGR2LAB) * (.3, 1.6, .8)
    far = np.linalg.norm(lab - np.median(lab[top], 0), axis=-1)
    odd = top & (far > max(2.4 * np.median(far[top]), 8))
    return top & ~(cv2.dilate(odd.astype(np.uint8), np.ones((5, 5))) > 0)


def sewn(picture, tops):
    """A sheet of one kind of food for its sides, sewn from many small cuts of its photographed tops."""
    if sum(top.sum() for top in tops) < 9000:       # The same few cuts would come back as a pattern.
        return mottled(picture, np.any(tops, 0))
    for size, tops in ((40, [plain(picture, top) for top in tops]), (30, [plain(picture, top) for top in tops]), (30, tops), (22, tops)):
        try:
            sheet = quilt.sew([(picture, top) for top in tops], SEWN, SEWN, patch=size, lap=size // 3, seed=3,
                              tries=max(1000 // len(tops), 40))
        except ValueError:
            continue
        # The sheet has the colour of the food as a whole, whichever cuts it happened to get.
        return np.clip(sheet + picture[np.any(tops, 0)].mean(0) - sheet.mean((0, 1)), 0, 255)
    return mottled(picture, np.any(tops, 0))


def mottled(picture, mask):
    """The colours of food too small to cut from, spread over a sheet as unevenly as they lie on it.

    Tiny cuts sewn side by side would show as a grid. Its darkest and lightest spots are shade and lamps."""
    own = picture[mask]
    light = skin.level(own)
    low, high = np.percentile(light, (15, 92))
    own = own[(light >= low) & (light <= high)] if (light >= low).sum() > 20 else own
    own = own[np.argsort(skin.level(own))]
    own = cv2.GaussianBlur(own.astype(float).reshape(-1, 1, 3), (1, 0), 0, sigmaY=max(len(own) / 40, 1))[:, 0]
    rng = np.random.default_rng(3)
    noise = sum(share * ranked(cv2.GaussianBlur(rng.normal(size=(SEWN, SEWN)), (0, 0), wide, borderType=cv2.BORDER_REFLECT))
                for share, wide in ((.5, 22.), (.3, 8.), (.2, 2.4)))
    # The middle colours are met most, so nothing stands out as a spot.
    return own[((ranked(noise) * .7 + .15) * (len(own) - 1)).astype(int)]


def ranked(field):
    """Every value as its place in the order of all, 0 to 1."""
    order = np.empty(field.size)
    order[np.argsort(field, axis=None)] = np.linspace(0, 1, field.size)
    return order.reshape(field.shape)


def there_and_back(walk, most):
    return most - np.abs((walk % (2 * most)) - most)


def worn(one, own, frame, along, down, deep, seed):
    """Where a side reads its skin: along the edge, and down from it, in centimetres.

    A `face` is a cut side the photograph shows, given by its four corners from the top left one round
    the way a clock turns. It is worn from the top to the bottom once. A thick piece wears a sewn sheet
    of its food (`own` is None) and a thin one the plainest part of its own top, both at their true
    size and there and back, so nothing is stretched."""
    if "sides" in one:
        return walked(one["sides"], frame, along, down, deep)
    if "face" in one:
        tl, tr, br, bl = np.array(one["face"], float)
        wide = max(np.linalg.norm(tr - tl) * frame.cm, .3)
        u = there_and_back(along, wide) / wide
        v = np.clip(down / np.maximum(deep, 1e-3), 0, 1)
        u, v = u[:, None], v[:, None]
        return (tl * (1 - u) + tr * u) * (1 - v) + (bl * (1 - u) + br * u) * v
    # Every piece begins somewhere else, or two that share a skin would look alike.
    if own is None:
        first = np.random.default_rng(seed).uniform(0, SEWN, 2)
        return np.stack([there_and_back(walk / frame.cm + start, SEWN - 2) + 1 for walk, start in zip((along, down), first)], -1)
    middle, long, short, reach, half = own
    wide, high = 2 * reach * frame.cm, 2 * half * frame.cm
    u = there_and_back(turns(along, wide), wide) / frame.cm - reach
    v = there_and_back(down, high) / frame.cm - half
    return middle + u[:, None] * long + v[:, None] * short


def walked(sides, frame, along, down, deep):
    """Where the walk round a piece with `sides` reads its sheet, on which every side has a strip of its own."""
    spots = np.zeros((len(along), 2))
    for i, (_, begin, end) in enumerate(sides_of(sides, along)):
        own = (along >= begin - 1e-6) & (along <= end + 1e-6)
        u = np.clip((along[own] - begin) / max(end - begin, 1e-6), .002, .998) * SIZE
        spots[own] = np.stack((u, (i + .01 + .98 * np.clip(down[own] / np.maximum(deep[own], 1e-3), 0, 1)) * STRIP), -1)
    return spots


def stripped(one, picture, frame):
    """The sheet of a piece whose sides differ, such as a slice of cake: two cuts and a crust.

    Each side begins at its `at` on the edge of the top. A cut names its four corners on the photograph as
    `face`, from the top left one round the way a clock turns; `back` turns it round, for the cut that faces
    the other way. A crust is sewn from the food inside the circles of its `skin`."""
    sheet = np.zeros((SIZE, SIZE, 3))
    for i, side in enumerate(one["sides"]):
        if "face" in side:
            corners = np.float32([(0, 0), (SIZE, 0), (SIZE, STRIP), (0, STRIP)])
            strip = cv2.warpPerspective(picture.astype(np.float32), cv2.getPerspectiveTransform(np.float32(side["face"]), corners),
                                        (SIZE, STRIP), flags=cv2.INTER_CUBIC)
            strip = strip[:, ::-1] if side.get("back") else strip
        else:
            tall = int(one["stand"] / frame.cm)
            places = [round_place(*spot) for spot in side["skin"]]
            strip = quilt.sew([(picture, place) for place in places], tall, int(side.get("long", 9) / frame.cm), patch=38, lap=12, seed=3)
            strip = cv2.resize(np.asarray(strip, np.float32), (SIZE, STRIP), interpolation=cv2.INTER_CUBIC)
        sheet[i * STRIP:(i + 1) * STRIP] = strip
    return sheet.clip(0, 254)


def sides_of(sides, along):
    ends = [side["starts"] for side in sides[1:]] + [along[-1]]
    return [(side, side["starts"], end) for side, end in zip(sides, ends)]


def toned(shown, sheet, drop, reach=.7):
    """What every corner of a side multiplies its skin by. At the top edge it has the colour that is seen
    there, so the side goes on from the top without a step. Further down it nears the colour of the piece."""
    ring = np.stack([cv2.GaussianBlur(np.vstack([shown] * 3)[:, i].reshape(-1, 1), (1, 0), 0, sigmaY=3.)[len(shown):2 * len(shown), 0]
                     for i in range(3)], -1)
    ring = np.vstack((ring, ring[:1]))
    share = np.exp(-(drop / reach) ** 2)[:, None] * .8 + .2
    want = ring * share + np.median(ring, 0) * (1 - share)
    return 255 * np.clip(want / np.maximum(sheet, 1), .3, 1)[:, ::-1]


def turns(along, wide):
    """Stretched by a hair, so that the skin meets itself where the edge closes."""
    return along * (2 * wide * max(1, round(along[-1] / (2 * wide)))) / along[-1]


def rounded(whole, own, skins, top, ground, frame, one, seed, picture, sheet):
    """A piece that is round where it was not cut: its edge is an arc from the top, past the widest line that
    is seen from above, and back in under it. The photograph is worn as far as it could see, down to TURN."""
    away = cv2.distanceTransform(whole.astype(np.uint8), cv2.DIST_L2, 5) * frame.cm
    tall = one["stand"] * (1 - one["crown"])
    r = min(tall / 2, max(away.max(), frame.cm) * .94)
    r = min(r, one["round"]) if "round" in one else r
    inset = r * (1 - np.sin(TURN))
    gap = one["gap"]
    edge = solid.outline(away > inset, frame, gap)
    count = len(edge)
    out = unit(np.column_stack((np.roll(edge, -1, 0) - np.roll(edge, 1, 0), np.zeros(count))))
    out = np.stack((out[:, 1], -out[:, 0]), -1)
    for _ in range(10):
        out = unit(np.roll(out, 1, 0) + 2 * out + np.roll(out, -1, 0))
    flat, faces, _ = solid.filled(edge, frame, gap)
    near = np.minimum(solid.read(away, frame.spot(flat)), r)
    near[:count] = inset
    high = gentle(flat, faces, solid.read(top, frame.spot(flat)) - r + np.sqrt(np.maximum(r * r - (r - near) ** 2, 0)), 3.)
    spots, tris, tones = [owned(frame.spot(flat), own)], [faces], []
    shown = np.stack([solid.read(picture[..., i], spots[0][:count]) for i in range(3)], -1)
    points = [np.column_stack((flat, high))]
    ring = np.append(np.arange(count), 0)
    along = np.append(0, np.cumsum(np.linalg.norm(np.diff(edge[ring], axis=0), axis=1)))
    lower = cv2.GaussianBlur(np.tile(high[:count], 3).reshape(-1, 1), (1, 0), 0, sigmaY=3.)[count:2 * count, 0]
    # The arc over the widest line, a straight stretch if the piece is taller than that, and the arc below it.
    turns_ = np.linspace(TURN, BELOW, int(np.clip(np.ceil(r * (BELOW - TURN) / (gap * 1.2)), 4, 12)) + 1)
    walk = [(a, 0.) for a in turns_ if a <= np.pi / 2] + [(a, max(tall - 2 * r, 0)) for a in turns_ if a > np.pi / 2]
    total, step, down, last_at = len(flat), count + 1, np.zeros(count), None
    for row, (a, straight) in enumerate(walk):
        side = r * (np.sin(a) - np.sin(TURN))
        at = np.column_stack((edge + out * side, (high[:count] if row == 0 else lower) - r * (np.cos(TURN) - np.cos(a)) - straight))
        down = down if last_at is None else down + np.linalg.norm(at - last_at, axis=1)
        last_at = at
        points.append(at[ring])
        spots.append(worn(one, skins, frame, along, down[ring], down[ring], seed))
        tones.append(np.full((step, 3), 255.) if sheet is None else toned(shown, sheet, down[ring]))
        if row:
            now = np.arange(total + row * step, total + row * step + count)
            tris += [np.stack((now - step, now, now + 1), -1), np.stack((now - step, now + 1, now + 1 - step), -1)]
    last = total + (len(walk) - 1) * step
    points.append(np.append(last_at[:, :2].mean(0), last_at[:, 2].mean() - r * .1)[None])
    spots.append(spots[-1][:1])
    tones = np.vstack([np.full((len(flat), 3), 255.), *tones, tones[-1][:1]])
    foot = np.arange(last, last + count)
    tris.append(np.stack((foot + 1, foot, np.full(count, last + step)), -1))
    return dressed(np.vstack(points), np.vstack(spots), np.vstack(tris), tones, len(flat), len(faces), last, one, r * 2, seed, skins is None)


def dressed(points, spots, tris, tones, flat, split, last, one, width, seed, sewn_):
    """The two surfaces of a closed piece, as uneven as its food is: its photographed top, and the rest."""
    if one["crag"]:
        size = np.clip(min(width, one["stand"] * 2) * .22, .14, .7)
        push = .5 * lumps(points, size, seed) + .5 * lumps(points, size * .4, seed + 1)
        push *= one["crag"] * size * .34
        push[last:] = 0
        points = points + smoothed(points, tris) * push[:, None]
    facing = smoothed(points, tris)
    points[:, :2] += one.get("move", (0, 0))
    return [Surface(points[a:b], facing[a:b], tones[a:b], spots[a:b] / size, some - a)
            for a, b, size, some in ((0, flat, SIZE, tris[:split]), (flat, len(points), SEWN if sewn_ else SIZE, tris[split:]))]


def body(mask, whole, own, skins, top, ground, frame, one, round_, seed, picture, sheet):
    """The photographed top of a closed solid, and its sides, that stand as uneven as the food is."""
    gap, width = one["gap"], 2 * np.sqrt(mask.sum() / np.pi) * frame.cm
    edge = solid.outline(mask, frame, gap)
    if "face" in one:       # The walk round the piece starts where its photographed cut does.
        edge = np.roll(edge, -int(np.linalg.norm(frame.spot(edge) - one["face"][0], axis=1).argmin()), 0)
    if "sides" in one:
        edge, one = cornered(edge, one, frame)
    count = len(edge)
    out = unit(np.column_stack((np.roll(edge, -1, 0) - np.roll(edge, 1, 0), np.zeros(count))))
    out = np.stack((out[:, 1], -out[:, 0]), -1)
    for _ in range(10):
        out = unit(np.roll(out, 1, 0) + 2 * out + np.roll(out, -1, 0))
    flat, faces, away = solid.filled(edge, frame, gap)
    high = solid.read(top, frame.spot(flat))
    near = np.minimum(solid.read(away, frame.spot(flat)), round_)
    near[:count] = 0
    # The photograph looks straight down, so the top turns over only half way. The side does the rest.
    high = high - (round_ - near) ** 2 / (2.4 * round_)
    high = gentle(flat, faces, high)
    tuck = np.zeros((len(flat), 2))
    tuck[:count] = -out * one["rim_in"]
    points = [np.column_stack((flat, high))]
    spots, tris, tones = [owned(frame.spot(flat + tuck), own)], [faces], []
    shown = np.stack([solid.read(picture[..., i], spots[0][:count]) for i in range(3)], -1)
    # The side has corners of its own along the edge, and one more where it closes.
    ring = np.append(np.arange(count), 0)
    along = np.append(0, np.cumsum(np.linalg.norm(np.diff(edge[ring], axis=0), axis=1)))
    lower = cv2.GaussianBlur(high[:count].reshape(-1, 1), (1, 0), 0, sigmaY=2., borderType=cv2.BORDER_REPLICATE).ravel()
    wider = np.zeros(count) if one.get("ball") else flare(edge, out, whole, frame, one["stand"] * 1.1)
    deep = np.full(count, one["stand"] / 2) if one.get("ball") else np.clip(lower - solid.read(ground, frame.spot(edge + out * wider[:, None])), .04, one.get("thick", 9. if one["stand"] >= THICK else .09))
    rows = int(np.clip(np.ceil(np.percentile(deep, 80) / (gap * 1.4)), 2, 9))
    total, step = len(flat), count + 1
    for row in range(rows + 2):
        share = min(row / rows, 1)
        bulge = np.sin(np.pi * min(share, .97) ** .7) if row <= rows else -.8
        drop = deep * share * .985 if row <= rows else deep + .12
        tall = high[:count] if row == 0 else lower - drop
        stand = .45 * round_ * (1 - np.exp(-2.2 * drop / round_)) + bulge * one["belly"] * one["stand"] + wider * np.sin(np.pi / 2 * share) ** 1.3
        if one.get("ball"):     # The lower half draws in the way the upper half did.
            stand = -min(width, one["stand"]) / 2 * (1 - np.sqrt(1 - .82 * min(share, 1) ** 2)) * np.ones(count)
        points.append(np.column_stack((edge + out * stand[:, None], tall))[ring])
        spots.append(worn(one, skins, frame, along, np.hypot(drop, wider * share)[ring], np.hypot(deep, wider)[ring], seed))
        tones.append(np.full((step, 3), 255.) if sheet is None else toned(shown, sheet, drop[ring]))
        if row:
            now = np.arange(total + row * step, total + row * step + count)
            tris += [np.stack((now - step, now, now + 1), -1), np.stack((now - step, now + 1, now + 1 - step), -1)]
    last = total + (rows + 1) * step
    points.append(np.append(edge.mean(0), points[-1][:, 2].mean())[None])
    spots.append(frame.spot(edge.mean(0))[None])
    tones = np.vstack([np.full((len(flat), 3), 255.), *tones, tones[-1][:1]])
    foot = np.arange(last, last + count)
    tris.append(np.stack((foot + 1, foot, np.full(count, last + step)), -1))
    points, spots, tris = np.vstack(points), np.vstack(spots), np.vstack(tris)
    return dressed(points, spots, tris, tones, len(flat), len(faces), last, one, width, seed, skins is None)


def cornered(edge, one, frame):
    """The edge begun at the first side, with a corner exactly where each side begins, and how far along that is."""
    places = [frame.place(np.array([side["at"]], float))[0] for side in one["sides"]]
    edge = np.roll(edge, -int(np.linalg.norm(edge - places[0], axis=1).argmin()), 0)
    walk = np.append(0, np.cumsum(np.linalg.norm(np.diff(edge, axis=0), axis=1)))
    sides = [side | {"starts": float(walk[int(np.linalg.norm(edge - place, axis=1).argmin())])} for side, place in zip(one["sides"], places)]
    return edge, one | {"sides": sorted(sides, key=lambda side: side["starts"])}


def gentle(flat, faces, high, most=1.05):
    """Heights that nowhere fall faster than `most`: a print from above would run down any steeper slope."""
    pairs = np.unique(np.sort(np.vstack((faces[:, :2], faces[:, 1:], faces[:, ::2])), 1), axis=0)
    a, b = pairs.T
    far = np.linalg.norm(flat[a] - flat[b], axis=1) * most
    high = high.copy()
    for _ in range(60):
        low = np.full(len(high), -np.inf)
        np.maximum.at(low, a, high[b] - far)
        np.maximum.at(low, b, high[a] - far)
        if (low <= high + 1e-4).all():
            break
        high = np.maximum(high, low)
    return high


def smoothed(points, faces):
    """Which way each corner faces. Corners at one place share the answer, so no seam shows."""
    same = np.unique(points.round(5), axis=0, return_inverse=True)[1].ravel()
    x, y, z = points[faces].transpose(1, 0, 2)
    weight = np.cross(y - x, z - x)
    total = np.zeros((same.max() + 1, 3))
    for column in faces.T:
        np.add.at(total, same[column], weight)
    facing = unit(total[same])
    facing[np.linalg.norm(facing, axis=1) < .999] = (0, 0, 1)
    return facing


def stacked(plan, found, tall, ground, frame, picture):
    """All solids of the dish, each as fine as its layer says unless together they would be too much to draw."""
    coarser, sheets = 1., {}
    while True:
        made = list(laid(plan, found, tall, ground.copy(), frame, picture, coarser, sheets))
        total = sum(len(top.indices) + len(side.indices) for _, top, side, _ in made)
        print("  layers", total, "triangles at", round(coarser, 2), flush=True)
        if total <= MOST * 1.08:
            return made
        coarser *= (total / MOST) ** .56


def rough_size(one, mask, frame):
    """How far apart the corners of a piece are, before the dish as a whole is weighed."""
    thin = cv2.distanceTransform(mask.astype(np.uint8), cv2.DIST_L2, 3).max() * 2
    width = min(2 * np.sqrt(mask.sum() / np.pi), thin * 1.4) * frame.cm
    return min(one["gap"], max(width / 14, .042))


def laid(plan, found, tall, ground, frame, picture, coarser, sheets):
    """The tops and sides of the solids, one after another, each resting on all that was laid before it.
    `picture` is the evened photograph. The sides of a thick piece come with a picture of their own."""
    masks = [mask for _, mask in found]
    # The plan squeezes the measured height, since the layers carry it. For slopes it is stretched back.
    true = 1 + max((one["stand"] for one, _ in found), default=0) / max(plan["rise"], .1)
    tops = []
    if "over" not in sheets:        # What hides each piece: all that is laid after it.
        sheets["over"] = [np.zeros_like(masks[0])] if masks else []
        for mask in masks[:0:-1]:
            sheets["over"].insert(0, sheets["over"][0] | mask)
    for i, (one, mask) in enumerate(found):
        over = sheets["over"][i]
        if ("shown", i) not in sheets:
            open_ = mask & ~over if (mask & ~over).sum() > .25 * mask.sum() else mask
            up = cap(one, mask, tall * true, frame)
            sheets["shown", i] = up & open_ if (up & open_).sum() > 60 else up
        tops.append(sheets["shown", i])
    # A thin strand has few triangles and shows every corner, so it gives up less.
    gaps = [size * (coarser if size > .06 else np.sqrt(coarser)) for size in (rough_size(one, mask, frame) for one, mask in found)]
    skins = [patch(top) for top in tops]
    for name in {one["name"] for one, _ in found if one["stand"] >= THICK and not CUT & one.keys()}:
        if name not in sheets:
            told = next((one["skin"] for one, _ in found if one["name"] == name and "skin" in one), None)
            sheets[name] = sewn(picture, [top for top, (one, _) in zip(tops, found) if one["name"] == name]
                                if told is None else [round_place(*told)])
            # The skin is as light as the lightest edge that wears it. Every other piece tones it down.
            edges = [np.percentile(picture[top & ~(cv2.erode(top.astype(np.uint8), np.ones((13, 13))) > 0)], 80, axis=0)
                     for top, (one, _) in zip(tops, found) if one["name"] == name]
            lift = np.clip((np.max(edges, 0) / np.maximum(sheets[name].mean((0, 1)), 1)).max(), 1, 1.8)
            sheets[name] = (sheets[name] * min(lift, 252 / np.percentile(sheets[name], 97))).clip(0, 254)
    for i, (one, mask) in enumerate(found):
        if ("top", i) not in sheets:
            sheets["top", i] = raised(one, mask, sheets["over"][i], tall, tall * true, ground, frame)
        whole, top, up = sheets["top", i]
        width = 2 * np.sqrt(whole.sum() / np.pi) * frame.cm
        one = one | {"gap": gaps[i], "rim_in": min(one["rim_in"], width * .05)}
        sheet = sheets.get(one["name"]) if one["stand"] >= THICK and not CUT & one.keys() else None
        if not CUT & one.keys() and not one.get("block"):
            made = rounded(whole, tops[i], skins[i] if sheet is None else None, top, ground, frame, one, i * 7, picture,
                           None if sheet is None else sheet.mean((0, 1)))
        else:
            made = body(up, whole, tops[i], skins[i] if sheet is None else None, top, ground, frame, one,
                        one.get("round", min(one["stand"] * .12, width * .08)), i * 7, picture, None if sheet is None else sheet.mean((0, 1)))
        ground = np.where(whole, np.maximum(ground, top), ground)
        if "sides" in one:
            sheet = stripped(one, picture, frame)
        yield one, *made, sheet


def round_place(x, y, reach):
    """The spot on the crop that a layer names as its skin."""
    return cv2.circle(np.zeros((SIZE, SIZE), np.uint8), (int(x), int(y)), int(reach), 1, -1) > 0


def raised(one, mask, over, tall, true, ground, frame):
    """The whole outline of a piece, the height of its top, and the part of it that faces up."""
    whole, top = borne(one, mask, over, tall, ground, frame)
    rows, columns = window(whole, 40)
    near, inside = top[rows, columns], whole[rows, columns]
    top = np.zeros_like(top)
    top[rows, columns] = skin.smooth(np.where(inside, near, solid.spread(near, inside)), 1.)
    up = (cap(one, mask, true, frame) | (whole & ~mask))[rows, columns].astype(np.uint8)
    # No notch is left where a neighbour's shadow fell on it.
    close = cv2.morphologyEx(cv2.copyMakeBorder(up, 24, 24, 24, 24, cv2.BORDER_CONSTANT), cv2.MORPH_CLOSE,
                             cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (41, 41)))[24:-24, 24:-24] > 0
    held = np.zeros_like(whole)
    held[rows, columns] = trimmed(close & inside)
    return whole, top, held if held.any() else whole
