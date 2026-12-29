"""Sets a dish on a straight-sided vessel: the vessel, what covers it, and every piece as its own solid.

make.py hands over here when a dish in dishes.json has a `rect` in place of a `circle`. Each piece
names its `kind`, and its outline comes from the points it is `at`. They are laid down in the order
of the list, and each one rests on what already lies there.
"""
from zlib import crc32

import cv2
import numpy as np
from scipy import sparse
from scipy.sparse.linalg import spsolve

import beside
import laid
import pieces
import raised
import rect
import skin
import solid
import tray
import zaru
from model import Material, Surface

SIZE = solid.SIZE
soft = laid.soft


def drawn(corners):
    return cv2.fillPoly(np.zeros((SIZE, SIZE), np.uint8), [np.array(corners, np.int32)], 1) > 0


def carried(picture, mask, trim=0, reach=30):
    """The colours at the edge of an area, `trim` pixels in from it, carried outward."""
    kept = cv2.erode(mask.astype(np.uint8), np.ones((2 * trim + 1,) * 2))
    away, label = cv2.distanceTransformWithLabels(1 - kept, cv2.DIST_L2, 5, labelType=cv2.DIST_LABEL_PIXEL)
    places = np.zeros((label.max() + 1, 2), int)
    y, x = np.nonzero(kept)
    places[label[y, x]] = np.column_stack((y, x))
    near = places[label]
    return np.where((away < reach)[..., None], picture[near[..., 0], near[..., 1]], picture)


def refilled(picture, lost, ground):
    """A bare surface without what lay on it: its broad tone from around, its grain from a clean part of it."""
    known = cv2.erode(ground.astype(np.uint8), np.ones((9, 9))).astype(bool) & ~lost
    base = np.zeros_like(picture)
    share = np.zeros((SIZE, SIZE))
    for wide in (12, 24, 48, 96, 200):
        here = soft(known.astype(float), wide)
        add = np.clip(here * 6, 0, 1) * (1 - share)
        base += np.dstack([soft(np.where(known, picture[..., i], 0.), wide) for i in range(3)]) / np.maximum(here, 1e-6)[..., None] * add[..., None]
        share += add
    base /= np.maximum(share, 1e-6)[..., None]
    for size in (130, 100, 76, 58, 44, 32):
        free = cv2.boxFilter(known.astype(np.float32), -1, (size, size), borderType=cv2.BORDER_CONSTANT) > .999
        if free.any():
            break
    spread = soft(np.abs(skin.level(picture) - soft(skin.level(picture), 10)), size / 3)
    y, x = np.unravel_index(np.where(free, spread, 9).argmin(), free.shape)
    y, x = max(y, size // 2), max(x, size // 2)         # Where nothing of the floor shows, any patch will do: it stays hidden.
    part = picture[y - size // 2:y - size // 2 + size, x - size // 2:x - size // 2 + size]
    part = part - np.dstack([soft(part[..., i], 9) for i in range(3)])
    most = 3 * part.std() + 1
    part = np.hstack((part, part[:, ::-1])).clip(-most, most)
    part = np.vstack((part, part[::-1]))
    many = SIZE // len(part) + 1
    fresh = base + np.tile(part, (many, many, 1))[:SIZE, :SIZE]
    mix = soft(cv2.dilate(lost.astype(np.uint8), np.ones((7, 7))).astype(float), 4)[..., None]
    mix = np.where(ground[..., None], mix, 0)
    return picture * (1 - mix) + fresh * mix


def swatch(picture, mask, size=256):
    """A square of a piece's own skin that repeats without a seam, from the calmest part of it."""
    away = cv2.distanceTransform(mask.astype(np.uint8), cv2.DIST_L2, 5)
    half = int(away.max() * .66)
    y, x = np.unravel_index(away.argmax(), away.shape)
    part = picture[y - half:y + half, x - half:x + half].astype(float)
    part = part - np.stack([soft(part[..., i], half / 2) for i in range(3)], -1) + part.mean((0, 1))
    part = cv2.resize(part, (size // 2, size // 2), interpolation=cv2.INTER_CUBIC)
    part = np.vstack((part, part[::-1]))
    return np.hstack((part, part[:, ::-1])).clip(0, 255), 2 * half


class Table:
    """What is on the table so far, and the maps that everything on it shares."""

    def __init__(self, name, plan, seen):
        self.plan = plan
        self.photo = cv2.imread(str(seen / "crop.png"))
        self.high = cv2.imread(str(seen / "height.png"), cv2.IMREAD_UNCHANGED) / 65535.
        self.frame = solid.Frame(rect.reach(plan))
        found = iter(np.load(seen / "pieces.npz").values())
        nothing = np.zeros((SIZE, SIZE), bool)
        masks = [next(found) if "at" in one else drawn(one["line"]) if "line" in one else nothing for one in plan["pieces"]]
        self.masks = trimmed(self.photo, masks, plan)
        self.sheets = np.any([drawn(one["sheet"]) for one in plan["pieces"] if "sheet" in one] or [nothing], axis=0)
        self.light = skin.level(self.photo.astype(float))
        number = str(plan.get("photo", ""))      # Only so that the same dish comes out the same each time.
        self.rng = np.random.default_rng(int(number) if number.isdigit() else crc32(number.encode()))
        self.parts, self.maps = [], {}

    def add(self, node, material, shape, look=None):
        node = node.replace(" ", "_")
        surface = shape if isinstance(shape, Surface) else solid.surface(*shape)
        self.parts.append((node, material, surface, look or self.wear(material)))

    def wear(self, material, loose=False):
        """The photograph as a skin: with the food on it for food, without it for the vessel."""
        if loose:
            return Material(1., self.maps["loose"], 1., 1., .8)
        if material == "Bare paper":
            return Material(.86, (self.maps["paper"][0], None, None), 1., 1., .8)
        if material.startswith("Glazed"):
            return Material(.28, (self.maps["under"][0], None, None), 1., 1., .8)
        which = "under" if material.startswith(("Bare", "Pictured bed")) else "above"
        return Material(1., self.maps[which], .8 if which == "under" else 1., 1., .8)

    def paint(self, covered, vessel):
        """The two skins. The light of the photograph goes out of both as far as it can."""
        plan, photo = self.plan, self.photo
        above = photo.astype(float)
        rough, measured = np.full((SIZE, SIZE), .4), np.zeros((SIZE, SIZE))
        if covered.any():
            above = skin.unlit(photo, covered, plan.get("even", .35), plan.get("dull", .6))
            # The colour of each piece goes on past its edge, so none of the table shows along it.
            above = carried(above, covered, 2)
        for one, mask in zip(plan["pieces"], self.masks):
            rough[cv2.dilate(mask.astype(np.uint8), np.ones((7, 7))) > 0] = one.get("rough", .32)
            if mask.any():
                inner = np.clip(cv2.distanceTransform(mask.astype(np.uint8), cv2.DIST_L2, 5) / 8, 0, 1)
                measured += self.detail(mask, 12) * inner * one.get("bumps", 1.6)
        rough += .14 * (skin.level(above) - .5)
        half = (SIZE // 2, SIZE // 2)
        loose = np.any([mask & bool(one.get("loose")) for one, mask in zip(plan["pieces"], self.masks)], axis=0)
        shine = lambda field: cv2.resize(skin.shine(field), half, interpolation=cv2.INTER_AREA)
        self.maps["above"] = (skin.crisp(above)[..., ::-1], skin.grain(measured, above, .7, plan.get("fine", .8)), shine(rough))
        if loose.any():
            # What lies loosely on top keeps its picture. Below it the food goes on, or it would be seen twice.
            self.maps["loose"] = self.maps["above"]
            hidden = cv2.dilate(loose.astype(np.uint8), np.ones((9, 9)))
            below = above.copy()
            for one, mask in zip(plan["pieces"], self.masks):
                if "borrow" in one:
                    # Its pattern runs along the piece, so what is hidden is taken from further along it.
                    share = soft((hidden & mask).astype(float), 2)[..., None]
                    below = below * (1 - share) + np.roll(above, -one["borrow"], 1) * share
            self.maps["above"] = (skin.crisp(below)[..., ::-1], skin.grain(measured * ~loose, below, .7, plan.get("fine", .8)), shine(rough))
        lost = cv2.dilate((covered | self.sheets).astype(np.uint8), cv2.getStructuringElement(
            cv2.MORPH_ELLIPSE, (plan.get("margin", 45),) * 2)) > 0
        bare = refilled(photo.astype(float), lost & vessel, vessel) if (lost & vessel).any() else photo.astype(float)
        if self.sheets.any():
            self.maps["paper"] = (blank(photo, self.sheets, covered, self.rng)[..., ::-1],)
        light = skin.level(bare)
        worn = plan.get("bare_rough", .7) + .5 * (light - soft(light, 12))
        self.maps["under"] = (skin.crisp(bare)[..., ::-1], skin.grain(0 * measured, bare, 0, plan.get("bare_fine", .9)), shine(worn))

    def detail(self, mask, wide=20, calm=1.):
        """The unevenness of a piece as the photograph measures it, about -1 to 1."""
        kept = np.where(mask, self.high, 0)
        fine = laid.masked(kept, mask, calm) - laid.masked(kept, mask, wide)
        size = np.percentile(np.abs(fine[mask]), 96)
        return np.where(mask, np.clip(fine / max(size, 1e-6), -1.4, 1.4), 0)

    def rest(self, mask, top):
        self.ground = np.where(mask, np.maximum(self.ground, top), self.ground)


def trimmed(photo, masks, plan):
    """Sharpens the outlines the eye model found, by colour, where a dish asks for it."""
    lab = cv2.cvtColor(photo, cv2.COLOR_BGR2LAB).astype(float)
    hue, strong, _ = cv2.split(cv2.cvtColor(photo, cv2.COLOR_BGR2HSV))
    done = [mask.copy() for mask in masks]
    for i, one in enumerate(plan["pieces"]):
        if "also" in one:
            # A piece goes on where something loose lies over it.
            done[i] |= drawn(one["also"])
        if "within" in one:
            done[i] &= drawn(one["within"])
        if "hue" in one:
            done[i] &= (hue > one["hue"][0]) & (hue < one["hue"][1]) & (strong > 80)
    fringed = [i for i, one in enumerate(plan["pieces"]) if one.get("fringe")]
    if fringed:
        # Batter reaches past the piece it covers. What is yellow and nearest to a piece belongs to it.
        far = np.stack([cv2.distanceTransform((~done[i]).astype(np.uint8), cv2.DIST_L2, 5) for i in fringed])
        nearest = far.argmin(0)
        for n, i in enumerate(fringed):
            grown = done[i] | ((nearest == n) & (far[n] < plan["pieces"][i]["fringe"]) & (lab[..., 2] > plan["pieces"][i].get("yellow", 147)))
            parts = cv2.connectedComponentsWithStats(cv2.morphologyEx(grown.astype(np.uint8), cv2.MORPH_OPEN, np.ones((3, 3))))
            grown = parts[1] == 1 + parts[2][1:, 4].argmax()
            done[i] = grown & ~np.any([done[k] for k in range(len(done)) if k != i], axis=0)
    for mask, one in zip(done, plan["pieces"]):
        for x, y, wide, tall in one.get("holes", []):
            down, right = np.mgrid[:SIZE, :SIZE]
            mask &= np.hypot((right - x) / wide, (down - y) / tall) > 1
    return done


def dome(away, reach, power=.5):
    """0 at the edge of a piece, 1 from `reach` inward, and upright at the edge like a drop."""
    t = 1 - np.clip(away / reach, 0, 1)
    return (1 - t * t) ** power


def swelled(mask, frame, reach):
    """0 at the edge of a piece and 1 where it is `reach` from it, like dome(), but as a skin blown up
    from its outline: a ragged edge gives a soft body without creases."""
    small = cv2.resize(mask.astype(np.float32), (SIZE // 2, SIZE // 2), interpolation=cv2.INTER_AREA) > .5
    y, x = np.nonzero(small)
    index = np.full((small.shape[0] + 2, small.shape[1] + 2), -1)
    index[y + 1, x + 1] = np.arange(len(x))
    rows, columns = [], []
    for down, right in ((0, 1), (1, 0), (0, -1), (-1, 0)):
        beside = index[y + 1 + down, x + 1 + right]
        rows.append(np.nonzero(beside >= 0)[0])
        columns.append(beside[beside >= 0])
    rows, columns = np.concatenate(rows), np.concatenate(columns)
    around = sparse.coo_matrix((-np.ones(len(rows)), (rows, columns)), (len(x), len(x))) + 4 * sparse.eye(len(x))
    blown = np.zeros(small.shape)
    blown[y, x] = spsolve(around.tocsc(), np.full(len(x), 2 * (2 * frame.cm) ** 2))
    blown = cv2.resize(blown, (SIZE, SIZE), interpolation=cv2.INTER_LINEAR) / reach ** 2
    return np.where(mask, np.sqrt(1 - np.exp(-1.8 * np.maximum(blown, 0))), 0)


def spreadout(field, mask):
    return solid.spread(field, mask, 10)


def rice(table, node, middle, way, half, high, roof, away, count):
    """A pressed block of rice: whole grains outside, a plain core within."""
    frame, side = table.frame, np.array((way[1], -way[0]))
    spots, facing = laid.pillow(half, high, count, table.rng)
    turn = lambda flat: flat[:, :1] * side + flat[:, 1:2] * way
    places = np.column_stack((turn(spots) + middle, spots[:, 2] + table.floor))
    facing = np.column_stack((turn(facing), facing[:, 2]))
    lid = solid.read(roof, frame.spot(places[:, :2])) - .1
    places[:, 2] = np.minimum(places[:, 2], lid).clip(table.floor + .1)
    # What the topping hides is left out.
    shown = solid.read(away, frame.spot(places[:, :2])) < .75
    tone = table.plan.get("rice", (240, 231, 214))
    look = Material(.36, None, 1., 1., .85)
    table.add(node, "Pictured rice", laid.grains(places[shown], facing[shown], table.rng, tone=tone), look)
    a = np.linspace(0, solid.TAU, 40, endpoint=False)
    line = np.column_stack((np.cos(a), np.sin(a)))
    line *= (np.abs(line) ** 3.2).sum(1)[:, None] ** (-1 / 3.2) * (np.array(half) - .1)
    ring = laid.evened(turn(line) + middle, .3)
    top = np.minimum(table.floor + high * .9, roof - .12)
    points, faces, places = laid.shell([ring], top, 0 * top + table.floor + .02, frame, .3, .25, rows=3, sheet=False)
    table.add(node, "Pictured rice", solid.surface(points, faces, places * 0, np.full((len(points), 3), np.array(tone) * .72)), look)


def nigiri(table, one, mask):
    """A topping draped over pressed rice. Its ends hang down, its underside follows its top."""
    frame = table.frame
    middle, way, long, wide = laid.axes(mask, frame)
    u, v = laid.along(frame, middle, way)
    start, end = one.get("rice", (-.86, .86))
    centre, half = (start + end) / 2 * long, (end - start) / 2 * long
    away = cv2.distanceTransform(mask.astype(np.uint8), cv2.DIST_L2, 5) * frame.cm
    high, thick = one.get("high", 1.9), one.get("thick", .55)
    s = np.abs(u - centre)
    tip = np.where(u > centre, long - centre, long + centre)
    hang = np.clip((s - half * .5) / (tip - half * .5), 0, 1)
    ends = one.get("ends", .3)
    under = high * (1 - .05 * np.clip(s / half, 0, 1) ** 2)
    under = ends + (under - ends) * (1 - hang ** one.get("bend", 2.2))
    under -= one.get("droop", .4) * (1 - np.clip(away / .8, 0, 1)) ** 2 * (1 - hang)
    under = table.floor + soft(np.maximum(under, .04), 3)
    top = under + thick * (1 - one.get("thin", .3) * hang ** 2) * (.45 + .55 * dome(away, one.get("round", .4)))
    top += one.get("detail", .04) * table.detail(mask, one.get("wide", 14)) * np.clip(away / .2, 0, 1)
    top = spreadout(soft(np.where(mask, top, solid.spread(top, mask)), .8), mask)
    node = f"food_{one['name']}"
    rice(table, node, middle + way * centre, way, (wide * one.get("snug", .95), half), high, under, away, one.get("grains", 420))
    shape = laid.shell(laid.outlines(mask, frame, .14), top, spreadout(under, mask), frame, .17, one.get("fillet", .06), rows=2)
    table.add(node, f"Pictured {one['name']}", shape)
    table.rest(mask, top)


def heap(table, one, mask):
    """A piece that rises from its edge and falls again: a mound, a fillet, a slice or a stick."""
    frame = table.frame
    away = cv2.distanceTransform(mask.astype(np.uint8), cv2.DIST_L2, 5) * frame.cm
    under = spreadout(table.ground + one.get("lift", 0), mask)
    if one.get("stiff"):
        under = np.full_like(under, np.percentile(under[mask], one["stiff"]))
    thick, reach = one["thick"], min(one.get("round", 1.), away.max())
    if "curl" in one:
        # Something thin does not lie flat: its edge stands off a little, more on one side.
        sway = .7 + .3 * np.sin(np.add(*np.indices((SIZE, SIZE))) / 37.)
        under = under + one["curl"] * (1 - np.clip(away / away.max(), 0, 1)) ** 2 * sway
    for x, y, wide, share in one.get("slim", []):
        # Where a piece is thin although it is wide, such as the tail of a prawn.
        down, right = np.mgrid[:SIZE, :SIZE]
        thick = thick * (1 - (1 - share) * np.clip(1.6 - np.hypot(right - x, down - y) / wide, 0, 1))
    waist, full = one.get("waist", 0) * thick, swelled(mask, frame, reach) ** (2 * one.get("power", .5))
    top = under + waist + (thick - waist) * (one.get("edge", .3) + (1 - one.get("edge", .3)) * full)
    # A round piece touches the table along its middle only, and curves up from there to its waist.
    under = under + waist * (1 - full)
    top += one.get("detail", .1) * table.detail(mask, one.get("wide", 20)) * np.clip(away / one.get("ease", .25), 0, 1)
    if "lace" in one:
        # Batter is all small crests and pits, too fine for the measured height. The light on it shows them.
        crests = laid.masked(table.light, mask, 1.5) - laid.masked(table.light, mask, 7)
        top += one["lace"] * np.clip(crests / .08, -1, 1.3) * np.clip(away / .15, 0, 1)
    top = spreadout(soft(np.where(mask, top, solid.spread(top, mask)), .8), mask)
    rings = laid.outlines(mask, frame, one.get("gap", .11), one.get("calm", 1.6))
    shape = laid.shell(rings, top, under - one.get("sink", .03), frame, one.get("gap", .12), one.get("fillet", .05),
                       one.get("belly", 0), rows=one.get("rows", 2), most=one.get("wrap", .5), rim=one.get("rim", .06), sheet="curl" in one or "waist" in one)
    material = f"Pictured {one['name']}"
    table.add(f"food_{one['name']}", material, shape, table.wear(material, one.get("loose")))
    table.rest(mask, top)


def roll(table, one, mask):
    """Seaweed stood on edge round something soft that rises above it."""
    frame, whole = table.frame, table.masks[one["wrap"]] | mask
    whole = cv2.morphologyEx(whole.astype(np.uint8), cv2.MORPH_CLOSE, np.ones((31, 31))) > 0
    ring = laid.outlines(whole, frame, .12, 6)[0]
    high = one.get("high", 2.7)
    inner = ring - laid.outward(ring) * .09
    walk = np.arange(len(ring)) * .12
    top = np.full((SIZE, SIZE), table.floor + high)
    top += .07 * np.sin(np.indices((SIZE, SIZE))[0] / 31.) * np.cos(np.indices((SIZE, SIZE))[1] / 23.)
    points, faces, _ = laid.shell([ring, inner[::-1]], top, 0 * top + table.floor, frame, 0, .02, rows=5, sheet=False)
    tile, across = swatch(table.photo, table.masks[one["seaweed"]])
    middle = ring.mean(0)
    size = across * frame.cm * 3.4
    # Wound round the roll. The step where the turn begins again is cut, so nothing is squeezed there.
    turn = np.arctan2(*(points[:, :2] - middle).T[::-1])
    laps = max(1, round(walk[-1] / size))
    corners = turn[faces]
    late = (np.ptp(corners, axis=1) > np.pi)[:, None] & (corners < 0)
    faces2 = np.arange(len(faces) * 3).reshape(-1, 3)
    turn = (corners + late * solid.TAU).ravel()
    points = points[faces.ravel()]
    places = np.column_stack((turn / solid.TAU * laps, points[:, 2] / size)) * SIZE
    facing = solid.normals(points, faces2)
    keys, back = np.unique(points.round(5), axis=0, return_inverse=True)
    smooth = np.zeros_like(keys)
    np.add.at(smooth, back.ravel(), facing)
    lean = laid.unit(smooth[back.ravel()])
    surface = Surface(points, lean, np.full(points.shape, 255.), places / SIZE, faces2)
    node = f"food_{one['name']}"
    table.add(node, "Pictured seaweed", surface, Material(.42, ((tile * .45 + tile.mean((0, 1)) * .5)[..., ::-1], None, None), 1., 1., .85))
    within = cv2.distanceTransform(laid.filled([inner], frame), cv2.DIST_L2, 5) * frame.cm
    fill = within > .02
    # Beyond what the photograph shows of the filling, it is folded back into itself.
    away = np.minimum(within, .9)
    rise = table.floor + high - .35 + one["thick"] * dome(away, .9) + one.get("detail", .15) * table.detail(mask | fill, 18)
    rise = spreadout(soft(np.where(fill, rise, solid.spread(rise, fill)), .8), fill)
    shape = laid.shell(laid.outlines(fill, frame, .12), rise, 0 * rise + table.floor + 1.2, frame, .12, .05, rows=1, sheet=False)
    spots = shape[2]
    lost = solid.read(mask.astype(float), spots) < .5
    if lost.any():
        y, x = np.nonzero(cv2.erode(mask.astype(np.uint8), np.ones((15, 15))))
        known = np.column_stack((x, y))[::7]
        near = known[np.argmin(((spots[lost][:, None] - known[None]) ** 2).sum(-1), axis=1)]
        spots[lost] = 2 * near - spots[lost]
    table.add(node, f"Pictured {one['name']}", shape)
    table.rest(whole, rise)


def band(table, one, mask):
    """A strip of seaweed tied over a piece, down to the board on both sides."""
    frame = table.frame
    top = spreadout(solid.spread(np.where(mask, table.ground + .05, 0), mask), mask)
    rings = laid.outlines(mask, frame, .11, 1.2)
    shape = laid.shell(rings, soft(top, 1), 0 * top + table.floor, frame, .16, .05, rows=10, sheet=False, rim=.12, again=True)
    table.add(f"food_{one['name']}", f"Pictured {one['name']}", shape)


def settled(ground, pins, frame, corner):
    """How a stiff sheet lies: over every edge it meets, pressed down where food lies on it."""
    small = SIZE // 4
    shrink = lambda field: cv2.resize(field.astype(np.float32), (small, small), interpolation=cv2.INTER_AREA)
    block, held = cv2.dilate(shrink(ground), np.ones((7, 7))).astype(float), shrink(pins) > .5
    z = np.where(held, block, block.max())
    for step in range(700):
        z = soft(z, 2.4 if step < 500 else 1.2)
        z = np.where(held, np.maximum(block, z - .25), np.maximum(z, block))
    return cv2.resize(z, (SIZE, SIZE), interpolation=cv2.INTER_CUBIC) + corner


def paper(table, one, mask):
    """Thin white paper: it runs from under the food up over the walls, and its corners lift."""
    frame = table.frame
    food = np.any([m for m, p in zip(table.masks, table.plan["pieces"]) if p.get("kind") not in (None, "paper")], axis=0)
    y, x = np.mgrid[:SIZE, :SIZE]
    tips = sum(np.exp(-((x - a) ** 2 + (y - b) ** 2) * frame.cm ** 2 / 3.2) for a, b in one.get("tips", []))
    lie = settled(table.ground, cv2.dilate(food.astype(np.uint8), np.ones((29, 29))), frame, one.get("curl", .2) * tips)
    lie += .012 * soft(table.rng.normal(size=(SIZE, SIZE)), 26) * 40 * np.clip(1 - soft(food.astype(float), 20) * 2, 0, 1)
    under = np.maximum(lie, table.ground) + .02
    ring = laid.evened(frame.place(np.array(one["sheet"], float)), .22)
    corners = frame.place(np.array(one["sheet"], float))
    ring[[np.argmin(np.hypot(*(ring - c).T)) for c in corners]] = corners
    ring = ring if laid.turns_left(ring) else ring[::-1]
    shape = laid.shell([ring], under + .03, under, frame, one.get("gap", .24), 0, rows=0, rim=.05)
    table.add(f"food_{one['name']}", "Bare paper", shape)
    table.rest(drawn(one["sheet"]), under + .03)


def blank(picture, sheet, food, rng):
    """The paper as it is without what lies on it: its own white and fine fibres, without the shadows."""
    known = sheet & ~(cv2.dilate(food.astype(np.uint8), np.ones((61, 61))) > 0)
    light = np.percentile(picture[known], 70, axis=0)
    grain = sum(size * soft(rng.normal(size=(SIZE, SIZE)), wide) * wide for wide, size in ((.8, 1.2), (2.5, 2.2), (9, 2.)))
    return picture * 0. + light + grain[..., None]


def filling(table, one, where):
    """The skin of what fills the vessel: its picture where it is seen, and more of a clean part of it elsewhere."""
    seen = table.photo.astype(float)
    x0, x1, y0, y1 = one["clean"]
    part = seen[y0:y1, x0:x1]
    part = part + np.median(part, axis=(0, 1)) - np.dstack([soft(part[..., i], 20) for i in range(3)])
    part = np.hstack((part, part[:, ::-1]))
    part = np.vstack((part, part[::-1]))
    more = np.tile(part, (SIZE // len(part) + 1, SIZE // part.shape[1] + 1, 1))[:SIZE, :SIZE]
    known = drawn(one["picture"]).astype(np.uint8)
    known[cv2.dilate(np.any(table.masks, axis=0).astype(np.uint8), np.ones((13, 13))) > 0] = 0
    share = soft(known.astype(float), 3)[..., None]
    seen = skin.unlit(seen * share + more * (1 - share), where, .85, .2).clip(0, 255) * one.get("lift", 1)
    # Grains let light through, so the dips between them are not as dark as a lamp from one side makes them.
    seen = 255 * (seen / 255) ** one.get("clear", .75)
    # Next to what lies on it, it is in the shade and has drunk some of the sauce.
    beside = cv2.distanceTransform((~np.any(table.masks, axis=0)).astype(np.uint8), cv2.DIST_L2, 5)
    drunk = np.clip(1 - (beside - 4) / one.get("drunk", 24), 0, 1)[..., None] ** 1.5
    seen *= 1 - drunk * (1 - np.array(one.get("sauce", (.3, .46, .6))))
    rough = np.full((SIZE // 2, SIZE // 2), one.get("rough", .4))
    return Material(1., (seen.clip(0, 255)[..., ::-1], skin.grain(np.zeros((SIZE, SIZE)), seen, 0, .9), skin.shine(rough)), .8, 1., .8)


def bed(table, plan):
    """What fills the vessel, raised from its photograph, with grains that stand clear of it."""
    frame, one = table.frame, plan["bed"]
    food = np.any(table.masks, axis=0)
    where = tray.inside(plan, frame, plan["wall"] + .02)
    seen = where & ~cv2.dilate(food.astype(np.uint8), np.ones((13, 13))).astype(bool)
    light = skin.level(table.photo.astype(float))
    fine = laid.masked(light, seen, 2.) - laid.masked(light, seen, 14)
    lumps = np.clip(fine / .09, -1.2, 1.2) * .5 + table.detail(seen, 24, 1.5) * .5
    top = table.floor + one["rise"] * np.where(seen, lumps, 0) * soft(seen.astype(float), 3)
    top = soft(top, 1.1)
    corner = max(plan["corner"], .05)
    ring = tray.pulled(plan, laid.box(*plan["size"], corner, .13), corner, plan["wall"] + .02)
    away = laid.away_from([ring], frame)
    flat, faces, _ = laid.web([ring], one.get("gap", .13), away, frame)
    points = np.column_stack((flat, solid.read(top, frame.spot(flat))))
    points, faces = solid.lighter(points, faces, one.get("triangles", 30000))
    if solid.normals(points, faces)[:, 2].mean() < 0:
        faces = faces[:, ::-1]
    material, look = f"Pictured {one.get('name', 'bed')}", filling(table, one, where) if "picture" in one else None
    table.add("food_bed", material, (points, faces, frame.spot(points[:, :2])), look)
    if one.get("grains"):
        inner = cv2.erode(seen.astype(np.uint8), np.ones((9, 9))) > 0
        y, x = np.nonzero(inner & ((fine > .02) | ("picture" in one)))
        pick = table.rng.permutation(len(x))
        kept = []
        for i in pick:
            if all((x[i] - a) ** 2 + (y[i] - b) ** 2 > one["apart"] ** 2 for a, b in kept[-900:]):
                kept.append((x[i], y[i]))
            if len(kept) >= one["grains"]:
                break
        spots = frame.place(np.array(kept, float))
        spots = np.column_stack((spots, solid.read(top, np.array(kept, float)) + .02))
        facing = np.tile((0., 0., 1.), (len(spots), 1))
        places = lambda p: frame.spot(p[:, :2])
        if look:
            # A grain is of one colour, that of the place it lies on.
            places = lambda p: np.repeat(np.array(kept, float), len(p) // len(kept), 0)
        found = laid.grains(spots, facing, table.rng, one.get("long", .6), .26, places, (255, 255, 255), .22)
        table.add("food_bed", material, found, look)
    table.ground = np.where(where, top, table.ground)


class Box:
    """The rim of a straight vessel, asked for the same things as raised.Round."""

    def __init__(self, vessel, frame):
        deep = cv2.distanceTransform(vessel.astype(np.uint8), cv2.DIST_L2, 5)
        self.half = deep.max()
        self.away, self.radius = self.half - deep + (deep == 0) * 9, self.half * frame.cm


def filled(table, plan, seen, vessel):
    """The food of `bodies` in a box or on a frame: the same solids, by the same builder, as in a round vessel."""
    rim = Box(vessel, table.frame)
    tall, _ = raised.heights({"rise": 1.} | plan, table.high, rim.away, rim.half)
    colour = skin.tinted(skin.unlit(table.photo, vessel, plan.get("even", .45)), plan.get("tint"))
    ground = np.where(vessel, table.ground, table.floor).astype(float)
    for node, material, surface, look in pieces.lay(plan, seen, tall, table.high, ground, colour, table.frame, table.floor, rim,
                                                    plan["high"], ground):
        table.parts.append((node, material, surface, look))


LAY = {"paper": paper, "nigiri": nigiri, "heap": heap, "roll": roll, "band": band} | zaru.LAY


def lay(name, plan, seen, maps=False):
    """All parts of the dish, as (node, material's name, surface, material)."""
    table = Table(name, plan, seen)
    covered = np.any(table.masks, axis=0) if table.masks else np.zeros((SIZE, SIZE), bool)
    if plan.get("bodies"):
        covered = covered | np.any([mask for _, mask, _ in pieces.wanted(plan, seen)], axis=0)
    vessel = tray.inside(plan, table.frame)
    table.paint(covered, tray.bare(plan, table.frame))
    if maps:
        for which, found in table.maps.items():
            for kind, field in zip(("", "-bumps", "-shine"), found):
                cv2.imwrite(str(seen / f"map-{which}{kind}.jpg"), field[..., ::-1].clip(0, 255).astype(np.uint8))
    table.ground = tray.KINDS[plan["vessel"]](plan, table.frame, table.add)
    table.floor = np.median(table.ground[vessel & ~covered])
    if plan.get("bed"):
        bed(table, plan)
    for one, mask in zip(plan["pieces"], table.masks):
        if one.get("kind"):
            LAY[one["kind"]](table, one, mask)
    if plan.get("bodies"):
        filled(table, plan, seen, vessel)
    # Everything was built lying straight. Now it is turned as it lay on the table.
    a = rect.lean(plan)
    turn = np.array(((np.cos(a), np.sin(a), 0), (-np.sin(a), np.cos(a), 0), (0, 0, 1)))
    for _, _, one, _ in table.parts:
        one.pos, one.norm = one.pos @ turn, one.norm @ turn
    beside.stand(plan, seen, maps, table.parts)
    return table.parts
