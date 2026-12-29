"""Flat breads cut open and filled, on their plate: a lid that gapes, meat, and the half under it.

The lid and the meat wear the picture from above. What stands upright, the torn edge of the lid and
the side of the lower half, wears the close picture. Centimetres, with the table at 0.
"""
import cv2
import numpy as np
from scipy.spatial import cKDTree

from eye import Eye, View, circled
from model import Material
import oval
import setting
import side
import skin
import solid
import upright

SIZE = solid.SIZE
CAMERA = 95
LOWER, GAP, SHUT, LID = 1.45, 1.3, .04, 1.2   # the lower half, how far it gapes, and does not, and the lid
SHOULDER, DROP, DOME = .95, .6, .3
STEP, HIDDEN = .13, 2.4      # the grain of the surfaces, and how far under a lid nobody can look
SHARP = .21                  # how sharply a crumb on the plate ends; a glint stays below it
FOOT, FRONT = .16, .62       # how far in the filling rises, and how deep its upright front goes


def meat_of(colour, base, lid):
    """The filling: what is not pale, between the lid and the edge of the lower half."""
    lab = cv2.cvtColor(colour.clip(0, 255).astype(np.uint8), cv2.COLOR_BGR2LAB).astype(float)
    dark = skin.smooth((lab[..., 0] < 150).astype(float), 2.5) > .5
    found = dark & base & ~lid
    found = cv2.morphologyEx(found.astype(np.uint8), cv2.MORPH_OPEN, np.ones((5, 5)))
    found = cv2.morphologyEx(found, cv2.MORPH_CLOSE, cv2.getStructuringElement(2, (15, 15)))
    return found > 0


def tilted(made, middle, stand, reach, one):
    """Sets a bun down. One that leans on the next stands on its near edge and lies over it."""
    made.pos[:, :2] += middle
    if "leans" in one:
        way = np.array(one["leans"][:2], float) * (1, -1)
        way /= np.linalg.norm(way)
        side_ = np.array((-way[1], way[0]))
        turn = np.deg2rad(one["leans"][2])
        flat = made.pos[:, :2] - middle
        along, high = flat @ way + reach, made.pos[:, 2] - stand
        # Leaning moves the top back a little. Half of that is taken from the foot.
        moved = along * np.cos(turn) - high * np.sin(turn) - reach + LOWER * np.sin(turn)
        made.pos[:, :2] = middle + moved[:, None] * way + (flat @ side_)[:, None] * side_
        made.pos[:, 2] = stand + along * np.sin(turn) + high * np.cos(turn)
        up, out = made.norm[:, 2].copy(), made.norm[:, :2] @ way
        made.norm[:, :2] += ((out * np.cos(turn) - up * np.sin(turn)) - out)[:, None] * way
        made.norm[:, 2] = out * np.sin(turn) + up * np.cos(turn)
    return made


def ring(edge, reach, seed, size):
    """Small unevenness that runs round a closed line without a seam."""
    noise = np.random.default_rng(seed).normal(size=len(edge))
    noise = upright.around(noise, reach=reach)
    return noise / np.abs(noise).max() * size


def crumbs(photo, taken, rim):
    """The crumbs of crust that lie on the plate, each as a mask of its own.

    A crumb ends sharply. A glint on the glaze is as pale, and fades out."""
    seen = photo.clip(0, 255).astype(np.uint8)
    lab = cv2.cvtColor(seen, cv2.COLOR_BGR2LAB).astype(float)
    glaze = cv2.cvtColor(cv2.medianBlur(seen, 81), cv2.COLOR_BGR2LAB).astype(float)
    pale = ((lab - glaze) * (1, .6, 1.2)).clip(0).sum(-1) > 26
    pale &= (rim.away < rim.half * .84) & ~taken
    pale = cv2.morphologyEx(pale.astype(np.uint8), cv2.MORPH_CLOSE, np.ones((5, 5)))
    light = skin.smooth(skin.level(photo), 1)
    steep = np.hypot(cv2.Sobel(light, cv2.CV_64F, 1, 0), cv2.Sobel(light, cv2.CV_64F, 0, 1))
    count, marks, sizes, _ = cv2.connectedComponentsWithStats(pale)
    found = []
    for one in range(1, count):
        mask = marks == one
        border = mask & (cv2.erode(mask.astype(np.uint8), np.ones((3, 3))) == 0)
        if 170 < sizes[one, 4] < 5000 and steep[border].mean() > SHARP:
            found.append(mask)
    return found


def flakes(found, colour, ground, frame, look, parts):
    """Crumbs of crust, lifted off the plate."""
    light = skin.smooth(skin.level(colour), 2)
    for mask in found:
        top = ground + .1 + .12 * (light - light[mask].mean()).clip(-.4, .4)
        points, faces, spots = solid.piece(mask, top, ground, frame, .1, gap=.13, round_=.035, belly=0., rim_in=.05, side_in=.4)
        parts.append(("food_flakes", "Pictured crust flakes", solid.surface(points, faces, spots), look))


def bun(one, number, view, colour, ground, looks, parts):
    eye = view.eye
    x, y, r = one["base"]
    stand = solid.read(ground, view.crop(np.array(((x, y),), float)))[0]
    low = stand + LOWER
    around = circled((x, y, r))
    middle = eye.place(np.array((x, y), float), low)
    frame = solid.Frame(r * eye.cm * 1.12)
    base = oval.closed(eye.place(around, low - .3) - middle, 230)
    base += upright.out(base) * ring(base, 5, number, .07)[:, None]
    lid = oval.closed(eye.place(np.array(one["top"], float), low + 1.5) - middle, 220, 10)
    lid += upright.out(lid) * ring(lid, 2.2, number + 9, .05)[:, None]
    open_ = -lid.mean(0) / np.linalg.norm(lid.mean(0))
    span = lid @ open_

    def under(flat):
        """How high the lid's lower side is: it lies on the bread at the back and gapes in front."""
        share = ((flat @ open_ - span.min()) / np.ptp(span)).clip(-.1, 1.1)
        return low + SHUT + (GAP - SHUT) * share.clip(0) ** 1.7

    # The lower half and the filling are one raised surface. The filling climbs to the lid.
    base_mask, lid_mask = view.drawn(around), view.drawn(one["top"])
    # It shows on the side where the lid gapes. What is dark at the back is shadow.
    front = np.array((x, y), float) - np.mean(one["top"], axis=0)
    column, row = np.meshgrid(np.arange(SIZE), np.arange(SIZE))
    away = np.stack((column, row), -1) - view.crop(np.array((x, y), float))
    facing = away @ (front / np.linalg.norm(front)) > -.35 * np.linalg.norm(away, axis=-1)
    beside = facing & base_mask & ~view.drawn(circled(one["under"], 6)) if "under" in one else facing & base_mask
    meat = meat_of(colour, beside, lid_mask)
    cm = eye.cm * 2 * view.circle[2] * solid.SPARE / SIZE
    whole = cv2.morphologyEx((meat | lid_mask).astype(np.uint8), cv2.MORPH_OPEN, np.ones((9, 9))) > 0
    # It rises a little inside its own outline, so that its foot wears filling and not the pale bread beside it.
    deep = (cv2.distanceTransform(whole.astype(np.uint8), cv2.DIST_L2, 5) * cm - FOOT).clip(0)
    light = skin.level(colour)
    lumps = ((skin.smooth(light, 3) - skin.smooth(light, 14)) / .1).clip(-1.2, 1.2)
    fibre = ((skin.smooth(light, 1.2) - skin.smooth(light, 4)) / .06).clip(-1, 1)
    chunks = np.zeros((SIZE, SIZE))
    for piece in one["meat"]:
        inside = cv2.distanceTransform(view.drawn(piece).astype(np.uint8), cv2.DIST_L2, 5) * cm
        chunks = np.maximum(chunks, (1 - (1 - (inside / .32).clip(0, 1)) ** 2) ** .5)
    chunks = skin.smooth(chunks, 1.5)
    climb = (deep / 1.05).clip(0, 1)
    fill = .12 + 1.05 * np.sin(climb * np.pi / 2) + (.17 * chunks + .08 * np.tanh(lumps) + .03 * fibre) * (deep / .25).clip(0, 1)
    fill = skin.smooth(fill, 1.6)
    crumb = .05 * lumps - .12
    base_away = upright.reaching(base, frame)
    lid_away = upright.reaching(lid, frame)

    over = one.get("under")

    def spot(flat, z):
        marks = eye.mark(np.column_stack((flat + middle, np.broadcast_to(z, len(flat)))))
        if over:        # What the next bun hides wears the bread beside it, folded in.
            away = marks - over[:2]
            far = np.maximum(np.linalg.norm(away, axis=1), 1)
            marks += away * (2 * np.maximum(over[2] + 7 - far, 0) / far)[:, None]
        return view.crop(marks)

    def tall(flat):
        at = spot(flat, low + .5)
        filled = (solid.read(deep, at) / .1).clip(0, 1)
        near = solid.read(base_away, frame.spot(flat))
        top = low + solid.read(crumb, at) * (near / .2).clip(0, 1) - .1 * (near / .5).clip(0, 1)
        meat_ = low + solid.read(fill, at)
        covered = solid.read(lid_away, frame.spot(flat)) > .05
        meat_ = np.where(covered, np.minimum(meat_, under(flat) + .12), np.minimum(meat_, under(flat) + .3))
        return top * (1 - filled) + np.maximum(meat_, top) * filled

    flat, faces, _ = solid.filled(base, frame, STEP * 1.12)
    z = tall(flat)
    n = len(base)
    z[:n] = low + ring(base, 3, number + 20, .05)
    points = np.column_stack((flat, z))
    worn = folded(spot(flat, z), lid_mask, whole & ~lid_mask) / SIZE
    is_meat = solid.read(whole.astype(float), spot(flat, low + .5)) > .5
    faces = faces[solid.read(lid_away, frame.spot(flat))[faces].min(1) < HIDDEN]
    of_meat = is_meat[faces].sum(1) >= 2
    # From above the front of the filling is hardly seen. It wears the close picture, which shows it upright.
    inside = solid.read(deep, spot(flat, low + .5))
    front_, round_ = fronted(flat, inside, open_, number)
    is_front = of_meat & (inside[faces].max(1) < FRONT) & (np.abs(round_[faces]).max(1) < 2)
    relief = upright.strip_at(looks["swell"][2], front_[None])[0] * np.sin(np.pi * (inside / FRONT).clip(0, 1))
    points[:, 2] += .07 * relief * (np.abs(round_) < 2)
    rows, spots = sides(base, stand + .02, points[:n, 2], looks["swell"][0], number * .31, (0, 1), .1, .32)
    pieces = [part(points, faces[~of_meat], worn), part(points, faces[of_meat & ~is_front], worn),
              part(points, faces[is_front], front_), upright.wall(rows, spots)]
    for (name, look), made in zip((looks["bread"], looks["pork"], looks["front"], looks["side"]), upright.joined(*pieces)):
        tilted(made, middle, stand, r * eye.cm, one)
        parts.append((f"food_{look_node(name)}", name, made, look))

    # The lid: flat in the middle, where the pan toasted it, and round towards its edge.
    flat, faces, _ = solid.filled(lid, frame, STEP)
    n = len(lid)
    swirl = ((skin.smooth(light, 3) - skin.smooth(light, 12)) / .1).clip(-1, 1)

    def upper(flat):
        near = solid.read(lid_away, frame.spot(flat))
        near[:n] = 0
        u = (near / SHOULDER).clip(0, 1)
        curve = DROP * (1 - np.sqrt(1 - (1 - u) ** 2))
        dome = DOME * (1 - (1 - (near / lid_away.max()).clip(0, 1)) ** 2)
        z = under(flat) + LID + dome - curve
        return z + solid.read(swirl, spot(flat, low + LID + 1)) * .045 * (near / .3).clip(0, 1)

    points = np.column_stack((flat, upper(flat)))
    worn = spot(points[:, :2], points[:, 2]) / SIZE
    # Where no filling shows, the torn edge hangs down on the bread below it.
    held = solid.read(cv2.distanceTransform(1 - (whole & ~lid_mask).astype(np.uint8), cv2.DIST_L2, 5) * cm, spot(lid, low + 1))
    held = upright.around((1 - (held - .15) / .3).clip(0, 1), reach=5)
    foot = held * under(lid) + (1 - held) * np.minimum(under(lid), low - .08) + ring(lid, 1.6, number + 30, .11)
    rows, spots = sides(lid, foot, points[:n, 2], looks["swell"][1], number * .23, (.3, 1), .09, .16)
    pieces = [(points, faces, worn), upright.wall(rows, spots)]
    for (name, look), made in zip((looks["bread"], looks["crust"]), upright.joined(*pieces)):
        tilted(made, middle, stand, r * eye.cm, one)
        parts.append((f"food_{look_node(name)}", name, made, look))
    return whole


def fronted(flat, inside, open_, number):
    """Where the upright front of the filling lies on its strip, and how far round from the open side it is."""
    round_ = np.arctan2(open_[0] * flat[:, 1] - open_[1] * flat[:, 0], flat @ open_)
    along = .5 + (number - 2) * .22 + round_ / (2 * np.pi) * 4
    return np.column_stack((along, 1 - (inside / FRONT).clip(0, 1))), round_


def look_node(name):
    return "pork" if "pork" in name else "bread"


def part(points, faces, spots):
    """Only the corners that these faces use."""
    used, corners = np.unique(faces, return_inverse=True)
    return points[used], corners.reshape(-1, 3), spots[used]


def folded(spots, lid, meat):
    """What lies under the lid was not seen. It wears the filling in front of the lid, folded back."""
    own = cv2.erode(meat.astype(np.uint8), np.ones((5, 5))) > 0
    known = cKDTree(np.argwhere(own)[:, ::-1])
    hidden = solid.read(cv2.dilate(lid.astype(np.uint8), np.ones((5, 5))).astype(float), spots) > .3
    far, which = known.query(spots[hidden])
    near = known.data[which]
    # Mirrored at the nearest filling that shows, and again if that leads out of it.
    there = near + (near - spots[hidden]) * np.minimum(1, 26 / np.maximum(far, 1))[:, None]
    lost = solid.read(own.astype(float), there) < .5
    there[lost] = known.data[known.query(there[lost])[1]]
    done = spots.copy()
    done[hidden] = there
    return done


def sides(edge, foot, start, swell, turn, down, relief, tuck):
    """The rows of an upright side, and where they lie on its strip."""
    n = len(edge)
    share = np.linspace(0, 1, 13)
    spots = np.stack([upright.wound(n, [down[0] + (down[1] - down[0]) * at], 3, -turn)[0] for at in share])
    out = upright.out(edge)
    folds = upright.strip_at(swell, spots)[:, :n]
    foot = np.broadcast_to(foot, n)
    rows = []
    for at, fold in zip(share, folds):
        grip = min(1, at / .1)
        bulge = .1 * np.sin(np.pi * min(1, at * 1.15)) - tuck * at ** 5
        rows.append(np.column_stack((edge + out * ((bulge + relief * fold) * grip)[:, None], start + (foot - start) * at)))
    rows.append(rows[-1] - np.column_stack((out * .3, np.zeros(n))))
    return rows, np.concatenate((spots, spots[-1:]))


def strip(close, lines, high, turned, covers=()):
    """An upright side from the close picture. `covers` hides what ran down it: columns, and where to copy from."""
    laid = side.even(side.unrolled(close, lines, high, turned), by=.8)
    wide = laid.shape[1]
    for left, right, source in covers:
        fade = np.clip(np.minimum(np.arange(wide) - left, right - np.arange(wide)) / 24, 0, 1)[None, :, None]
        laid = laid * (1 - fade) + np.roll(laid, left - source, 1) * fade
    return side.endless(laid)


def lay(plan, marks, parts):
    close = plan["close"]
    frame = solid.Frame(plan["radius"])
    eye = Eye(plan["circle"], plan["radius"], CAMERA, 2.2)
    view = View(eye, plan["circle"])
    photo = view.cut(cv2.imread(str(plan["seen"] / "whole.png")))
    rim = oval.Rim(marks["rim"], plan["circle"], frame, 136)
    taken = np.zeros((SIZE, SIZE), bool)
    for one in marks["breads"]:
        taken |= view.drawn(circled(one["base"])) | view.drawn(one["top"])
    colour = skin.unlit(photo, taken, .3, .4)
    hole = cv2.dilate(taken.astype(np.uint8), np.ones((31, 31))) > 0
    found = crumbs(photo, hole, rim)
    # Crumbs that are lifted off leave clean glaze, and are not mirrored to where the breads lie.
    hole |= cv2.dilate(np.any(found, axis=0).astype(np.uint8), np.ones((11, 11))) > 0
    bare = skin.fill(photo, hole, rim.away < rim.half - 4, 9).astype(float)
    ground = setting.thrown(photo, bare, rim, plan, parts)
    lower = strip(close, marks["lower"], 256, 110, marks.get("lower_covers", ()))
    upper = strip(close, marks["upper"], 256, 0)
    edge = colour[cv2.dilate(taken.astype(np.uint8), np.ones((3, 3))) > 0]
    pale = edge[skin.level(edge) > .6].mean(0)
    for one in (lower, upper):      # In the light of the picture from above.
        one *= (pale / one[skin.level(one) > .55].mean(0)) ** .8
    lower, upper = lower.clip(0, 255), upper.clip(0, 255)
    front = side.endless(side.even(side.unrolled(close, marks["filling"], 256, 0), by=.6))

    def sheet(one, rough):
        return Material(1., (skin.crisp(one)[..., ::-1], skin.grain(np.zeros(one.shape[:2]), one, fine=.7),
                             skin.shine(np.full((256, 256), rough))), 1., 1., .85)

    rough = np.full((SIZE, SIZE), .62)
    looks = {"swell": (side.swell(lower, 4, 24), side.swell(upper, 4, 24), side.swell(front, 5, 30)),
             "side": ("Pictured bun side", sheet(lower, .7)), "crust": ("Pictured bun crust", sheet(upper, .66))}
    above = (skin.crisp(colour)[..., ::-1], skin.grain(np.zeros((SIZE, SIZE)), colour, fine=.8))
    dark = skin.smooth((skin.level(colour) < .5).astype(float), 2)
    gleam = setting.gleam(rough - .3 * dark)
    looks["bread"] = ("Pictured bread", Material(1., (*above, gleam), 1., 1., .85))
    looks["pork"] = ("Pictured pork", Material(1., (*above, gleam), 1., 1., .85))
    looks["front"] = ("Pictured pork front", sheet(front, .42))
    for number, one in enumerate(marks["breads"], 1):
        bun(one, number, view, colour, ground, looks, parts)
    flakes(found, colour, ground, frame, looks["bread"][1], parts)
