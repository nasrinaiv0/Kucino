"""Puts the bodies of a dish together: finds them on the photograph, stands them on each other from the
bottom up, thins them, takes away what no one can see and dresses them (bodies.py, coat.py)."""
import bpy
import cv2
import numpy as np
from mathutils.bvhtree import BVHTree
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import connected_components

import bodies
import coat
import paper
import parts
import skin
import solid
import strewn
import wares
import wisps
from bodies import KINDS, SIZE, Body
from model import Material, Surface

MOST, SHEET = 230000, 2048
SMALL = ("strew", "threads", "film", "strands")          # What lies on top of all else and covers nothing.
ZOOM = 1.6          # Places in a plan are read from parts.jpg, which is this much larger than the crop.


def drawn(line):
    return solid.drawn(np.array(line, float) / ZOOM)


def disc(x, y, r):
    return cv2.circle(np.zeros((SIZE, SIZE), np.uint8), (round(x / ZOOM), round(y / ZOOM)), round(r / ZOOM), 1, -1) > 0


def strung(one, what):
    """Where drawn threads lie. Their thickness is not known in pixels yet, so it is told by `line`, in places of parts.jpg."""
    mask = np.zeros((SIZE, SIZE), np.uint8)
    for path in what.get("paths", []) + [[tie["from"], tie["to"]] for tie in what.get("ties", [])]:
        cv2.polylines(mask, [np.int32(np.array([q[:2] for q in path]) / ZOOM)], False, 1, max(1, round(one.get("line", 14) / ZOOM)))
    return mask > 0


def outline(one, what, masks):
    if one["kind"] == "prism":
        return drawn(one["corners"])
    if isinstance(what, int):
        return masks[what]
    if isinstance(what, dict) and ("paths" in what or "ties" in what):
        return strung(one, what)
    if isinstance(what, dict):
        mask = disc(*what["circle"]) if "circle" in what else drawn(what["line"]) if "line" in what else np.any([masks[i] for i in what["parts"]], 0)
        for i in what.get("less", []):
            mask = mask & ~masks[i]
        return mask
    return np.any([masks[i] for i in what], 0)


def wanted(plan, seen):
    """Every body as its name, its settings and its outline on the photograph."""
    masks = parts.load(seen)
    found = []
    for entry in plan["bodies"]:
        one = KINDS.get(entry["kind"], {}) | bodies.FINISH.get(entry.get("finish"), {}) | entry
        found += [(one | what if one["kind"] == "strands" else one, outline(one, what, masks)) for what in entry.get("where", [0])]
    taken = np.zeros((SIZE, SIZE), np.int32)
    # A smaller outline inside a larger one is a piece that lies on it. What is strewn on top covers nothing.
    for i in sorted((i for i in range(len(found)) if found[i][0]["kind"] not in SMALL), key=lambda i: -found[i][1].sum()):
        taken[found[i][1]] = i + 1
    # `blind` are places where the photograph shows a deep shadow or a stranger inside the piece. It wears its flesh there.
    blind = lambda one: ~np.any([drawn(line) for line in one["blind"]], 0) if one.get("blind") else True
    return [(one, mask, mask & (taken == i + 1) & blind(one)) for i, (one, mask) in enumerate(found)]


def ball_of(fine):
    bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=fine, radius=1)
    thing = bpy.context.active_object
    points = np.array([v.co[:] for v in thing.data.vertices])
    faces = np.array([p.vertices[:] for p in thing.data.polygons])
    bpy.data.objects.remove(thing)
    return points, faces


def piled(one, mask, masks, ground, photo, frame):
    """A heap of round things, and what lies between them."""
    balls, top = bodies.heap(one, mask, ground, photo, frame, [m for m in masks if (m & mask).sum() > .7 * m.sum()])
    fine, plain = ball_of(3), ball_of(2)
    low = Body(one["name"] + " bed", KINDS["mound"] | one | dict(kind="mound", crag=.0, high=max(.2, one["high"] - one["size"] * .2), full=.9, own=1, photo=0, shade=.62, rough=.14, fine=.2), mask, mask)
    result = [low]
    for i, (place, r) in enumerate(balls):
        x, y = frame.spot(np.array(place[:2]))
        spot = cv2.circle(np.zeros((SIZE, SIZE), np.uint8), (int(x), int(y)), int(r / frame.cm * .9), 1, -1) > 0
        high = place[2] + r * .4 > top[int(min(y, SIZE - 1)), int(min(x, SIZE - 1))]
        points, faces = fine if high else plain
        squash = 1 + bodies.rough_at(points * .8, 2., 40 + i)[:, None] * one.get("dent", .11)
        ball = Body(one["name"], one | dict(kind="ball", photo=.0, own=1), spot & mask if high else np.zeros_like(mask), spot)
        ball.points, ball.faces = points * r * squash * (1, 1, .95) + place, faces
        ball.base, ball.top = np.where(spot, place[2] - r, 0), np.where(spot, place[2] + r * .8, -9)
        result.append(ball)
    return result, np.where(mask, np.maximum(ground, top), ground)


def within(other, places):
    """Which places lie inside a body, told from the side its nearest face shows them."""
    if "tree" not in other.more:
        other.more["tree"] = BVHTree.FromPolygons(other.points.tolist(), other.faces.tolist())
    tree, told = other.more["tree"], np.zeros(len(places), bool)
    for i, place in enumerate(places.tolist()):
        near, facing, _, far = tree.find_nearest(place)
        told[i] = near is not None and far > .03 and sum((a - b) * n for a, b, n in zip(place, near, facing)) < 0
    return told


def unseen(points, faces, found, me, bed, frame):
    """The faces that lie inside another body, or under the food's floor."""
    if me.one.get("cup") or me.one.get("paper"):           # A bowl beside the food is whole. Its neighbours give way to it.
        return np.zeros(len(faces), bool)
    middle = points[faces].mean(1)
    spots = frame.spot(middle[:, :2])
    rows, columns = spots[:, 1].astype(int).clip(0, SIZE - 1), spots[:, 0].astype(int).clip(0, SIZE - 1)
    gone = middle[:, 2] < bed[rows, columns] - .06
    for other in found:
        if other is not me and other.one.get("cup") and (me.whole & other.whole).sum() < .6 * me.whole.sum():
            # What stands beside a bowl does not come through its wall.
            gone |= other.whole[rows, columns] & (middle[:, 2] < other.base[other.whole].mean() + other.one["high"] + .05)
        if other is me or other.one.get("cup") or other.one.get("paper") or other.more.get("ready") or other.one.get("high", 1) < .12:
            continue
        inside = other.whole[rows, columns]
        if inside.any():
            low = -9 if other.one.get("mound") else other.base[rows, columns] + (other.top - other.base)[rows, columns] * .25
            maybe = np.flatnonzero(~gone & inside & (middle[:, 2] < other.top[rows, columns] - .12) & (middle[:, 2] > low + .05))
            gone[maybe] = within(other, middle[maybe])
    return gone


def crumbless(points, faces):
    """Leaves out the specks that remain where most of a piece was taken away."""
    count, names = connected_components(coo_matrix((np.ones(len(faces) * 2), (np.concatenate((faces[:, 0], faces[:, 1])), np.concatenate((faces[:, 1], faces[:, 2])))), (len(points),) * 2), directed=False)
    if count < 2:
        return faces
    size = np.bincount(names[faces[:, 0]], minlength=count)
    return faces[size[names[faces[:, 0]]] > max(12, .06 * size.max())]


def printed(plan):
    """The sides of cut pieces that the photograph shows beside their tops. The plate goes on under them."""
    faces = [face["corners"] for entry in plan["bodies"] for face in entry.get("faces", [])]
    return [drawn(line) for line in faces] + [drawn(line) for line in plan.get("wipe", [])]


def trimmed(photo, away, half):
    """Where the table shows past an uneven rim, the vessel's own rim goes on."""
    lab = cv2.cvtColor(photo.clip(0, 255).astype(np.uint8), cv2.COLOR_BGR2LAB).astype(np.float32)
    band = (away > half * .94) & (away < half * 1.06)
    ring = (away / half * 200).astype(int)
    result = photo.astype(np.float32).copy()
    inner = (away > half * .93) & (away < half * .985)
    middle = np.median(lab[inner], 0)
    usual = np.median(np.abs(lab[inner] - middle), 0) * 1.48 + (14, 5, 6)
    odd = (np.abs(lab - middle) / usual).max(2) > 2.6
    for r in np.unique(ring[band]):
        spots = band & (ring == r)
        good = spots & ~odd
        # A painted or gilded edge is odd all the way round, but it lies inside the rim. The table lies outside.
        painted = r < 199 and good.sum() < .4 * spots.sum()
        if painted:
            tone = np.median(photo[spots], 0)
            result[spots & (np.abs(lab - np.median(lab[spots], 0)).sum(1 + 1) > 45)] = tone
            continue
        tone = np.median(photo[good], 0) if good.sum() > .2 * spots.sum() else np.median(photo[inner & ~odd], 0)
        result[spots & odd] = tone
    share = cv2.GaussianBlur((band & odd).astype(np.float32), (0, 0), 1.5)[..., None]
    return cv2.GaussianBlur(result, (0, 0), 1.2) * share + result * (1 - share)


def banded(clean, photo, away, half, turns=180):
    """A gilded or painted edge as one even band. In the photograph it is a few pixels wide and breaks up."""
    lab = cv2.cvtColor(cv2.GaussianBlur(photo.astype(np.float32), (0, 0), .7).clip(0, 255).astype(np.uint8), cv2.COLOR_BGR2LAB).astype(np.float32)
    middle = np.median(lab[(away > half * .86) & (away < half * .93)], 0)
    strong = np.linalg.norm((lab - middle)[..., 1:], axis=2)
    y, x = np.mgrid[:SIZE, :SIZE] - SIZE / 2
    turn = ((np.arctan2(y, x) / np.pi + 1) * turns / 2).astype(int) % turns
    near = (away > half * .95) & (away < half * 1.004)
    peaks = []
    for t in range(turns):
        spots = np.flatnonzero((near & (turn == t)).ravel())
        if len(spots):
            peaks.append(spots[strong.ravel()[spots].argmax()])
    peaks = np.array(peaks)
    hue = lab.reshape(-1, 3)[peaks]
    kin = np.linalg.norm((hue - np.median(hue, 0))[:, 1:], axis=1) < 16
    # The table past the rim is strong too, but it does not stop again further in and out like a band does.
    if np.median(strong.ravel()[peaks]) < 13 or kin.mean() < .6 or np.std(away.ravel()[peaks][kin]) > half * .012:
        return clean
    at, tone = np.median(away.ravel()[peaks][kin]), np.median(photo.reshape(-1, 3)[peaks][kin], 0)
    wide = max(2.2, half * .008)
    share = np.clip((wide - np.abs(away - min(at, half * .985))) / 1.5 + .5, 0, 1)[..., None]
    print("band", tone[::-1].round(), round(at / half, 3))
    glaze = cv2.GaussianBlur(clean.astype(np.float32), (0, 0), 1)
    return glaze * (1 - share) + tone * share


def bare(photo, gone, away, half, china=None, shade=None):
    """The vessel as it looks without its food: its glaze at each distance from the rim, and its own print.

    The shadows of the food are left behind too, for the pieces throw their own in the app."""
    seen = photo.astype(np.float32)
    free = ~gone & (away < half * .985)
    ring = (away / half * 60).astype(int).clip(0, 60)
    tone = np.full((61, 3), np.nan)
    for r in range(61):
        spots = seen[free & (ring == r)]
        if len(spots) > 60:
            tone[r] = np.median(spots[spots.sum(1) >= np.quantile(spots.sum(1), .45)], 0)
    known = np.flatnonzero(~np.isnan(tone[:, 0]))
    tone = np.stack([np.interp(np.arange(61), known, tone[known, k]) for k in range(3)], 1).astype(np.float32)
    tone = cv2.GaussianBlur(tone, (1, 0), 0, sigmaY=3, borderType=cv2.BORDER_REPLICATE)
    glaze = cv2.GaussianBlur(tone[ring], (0, 0), 6)
    # What is printed on the vessel is much darker or more coloured than the glaze close around it.
    wide = cv2.GaussianBlur(seen * free[..., None], (0, 0), 16) / np.maximum(cv2.GaussianBlur(free.astype(np.float32), (0, 0), 16), .02)[..., None]
    own = glaze * np.clip(seen / np.maximum(wide, 8), .15, 1.12)
    share = cv2.GaussianBlur(cv2.erode(free.astype(np.uint8), np.ones((9, 9))).astype(np.float32), (0, 0), 3)[..., None]
    clean = glaze * (1 - share) + own * share
    if china:
        # Plain white china: neutral, a little darker where it turns away, and no line of the table along its edge.
        pale = skin.level(glaze) / max(float(np.median(skin.level(glaze)[away < half * .9])), .05)
        pale = np.clip(pale, .93, 1.02)
        if shade:
            # Where the flat floor turns up into the rim it is a little darker, and so is the turn of the lip.
            at = away / half
            pale = pale * (1 - shade["deep"] * np.exp(-((at - shade.get("at", .86)) / shade.get("wide", .035)) ** 2) - shade["deep"] * .7 * np.clip((at - .972) / .02, 0, 1))
        return np.array(china[::-1], np.float32) * pale[..., None]
    rim = np.clip((away / half - .95) / .03, 0, 1)[..., None]
    # Past its edge the table shows.
    dark = cv2.GaussianBlur((skin.level(seen) < .72 * skin.level(glaze)).astype(np.float32), (0, 0), 1.5)[..., None]
    return clean * (1 - rim) + (seen * (1 - dark) + glaze * dark) * rim


def lay(plan, seen, tall, high, bed, colour, frame, level, rim, lip, wall):
    masks = parts.load(seen)
    light = skin.level(colour)
    detail = np.clip((light - skin.smooth(light, 9)) * .16, -.05, .05) + np.clip(tall - skin.smooth(tall, 8), -.06, .06) * .5
    ground, plain, heaps, small = bed.copy(), [], [], []
    every = wanted(plan, seen)
    spun = np.any([m for one, m, _ in every if one["kind"] == "threads"] or [np.zeros((SIZE, SIZE), bool)], 0)
    for i, (one, mask, own) in enumerate(every):
        if one.get("mound") and spun.any() and (mask & spun).sum() > .8 * mask.sum():
            # What only fills a nest from within stays inside it.
            inner = mask & (bodies.deep(spun) * frame.cm > .75)
            every[i] = one, inner, own & inner
    for one, mask, own in every:
        if one["kind"] in SMALL:
            small.append((one, mask))
            continue
        if one["kind"] == "heap":
            heaps.append((one, cv2.morphologyEx(mask.astype(np.uint8), cv2.MORPH_CLOSE, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (45, 45))) > 0))
            continue
        if one.get("lug"):
            # A handle grows out of the wall, level with the rim. It shines more than the bare clay beside it, so it starts darker.
            ring = colour[(rim.away > rim.half * .93) & (rim.away < rim.half * .98)].astype(float)
            clay = np.median(ring[ring.sum(1) >= np.quantile(ring.sum(1), .5)], 0)
            one = one | dict(at=lip - level - one["high"] - one.get("drop", 0), clay=clay * .8)
            mask = own = mask & (rim.away > rim.half * .93)
            plain.append(Body(one["name"], one, own, mask))
            continue
        over = np.any([m for _, m, o in every if o is not own] or [np.zeros_like(mask)], 0)
        if one.get("paper"):
            whole = mask
        elif one.get("first"):
            whole = bodies.flooded(mask, [(other["kind"], m) for other, m, _ in every if not other.get("first")])
        else:
            whole = bodies.completed(one, mask, over) if "whole" not in one else mask
            if "beyond" in one:
                # Its low side goes on under the neighbour that leans on it.
                (x, y), far = one["beyond"]["way"], one["beyond"].get("far", .7) / frame.cm
                if "within" in one["beyond"]:
                    # Not nearer than this to the neighbour's own edge, where it would look out from below.
                    over = bodies.deep(over) * frame.cm > one["beyond"]["within"]
                for step in np.arange(2., far, 2.):
                    whole = whole | (cv2.warpAffine(mask.astype(np.uint8), np.float32([[1, 0, x * step], [0, 1, y * step]]), (SIZE, SIZE)) > 0) & over
                whole = bodies.even(whole, 2.)
        plain.append(Body(one["name"], one, own, whole))
        if "hollow" in one:
            holes = [masks[i] for i in one["hollow"].get("parts", [])] + [drawn(line) & whole for line in one["hollow"].get("lines", [])]
            plain[-1].more["hollow"] = np.any(holes, 0) & (whole if "lines" in one["hollow"] else True), one["hollow"].get("deep", 1.)
    found = []
    for i, body in enumerate(b for b in plain if b.one.get("paper")):
        # What lies on it presses it onto the plate.
        pressed = np.any([b.whole for b in plain if not b.one.get("paper")] or [np.zeros((SIZE, SIZE), bool)], 0)
        paper.made(body, np.maximum(ground, wall), pressed & body.whole, colour, frame, 5 + i)
        ground = np.where(body.whole, np.maximum(ground, body.top), ground)
    for body in [b for b in plain if b.one.get("first") and not b.one.get("paper")]:
        bodies.stood(body, ground, tall, frame, level)
        ground = np.where(body.whole, np.maximum(ground, body.top), ground)
    for one, mask in heaps:
        some, ground = piled(one, mask, masks, ground, colour, frame)
        bodies.stood(some[0], bed, tall, frame, level)
        bodies.made(some[0], frame, detail * 0, 1)
        found += some
    before = {}             # How high all lay before the first piece of each name came.
    for i, body in enumerate(bodies.order(plain, high)):
        before.setdefault(body.name, ground)
        if body.one.get("paper"):
            found.append(body)
            continue
        if not body.one.get("first"):
            bodies.stood(body, ground, tall, frame, level)
        bodies.made(body, frame, detail, 11 * i + 3)
        ground = np.where(body.whole, np.maximum(ground, body.top), ground)
        found.append(body)
        if body.one.get("lace"):
            found.append(wisps.lace(body, colour, frame, 17 * i + 3))
        if body.one.get("whisk"):
            found.append(wisps.whisked(body, frame, 19 * i + 5))
        if body.one.get("batter"):
            found.append(wisps.battered(body, colour, frame, 29 * i + 11))
        if body.one.get("crust"):
            found.append(wisps.crusted(body, frame, 23 * i + 7))
    laid = None             # How high the threads lie at every place, for what is told to lie `on` them.
    for i, (one, mask) in enumerate(small):
        make = {"threads": strewn.threads, "strands": strewn.strands, "film": wisps.film}.get(one["kind"], strewn.strew)
        if one.get("beneath") in before:    # It lies under a piece that was laid down earlier, and looks out from it.
            under = before[one["beneath"]]
        else:
            under = np.maximum(ground, laid) if one.get("on") and laid is not None else ground
        body = make(one, mask, bed if one["kind"] == "film" else np.where(mask, under, under), colour, frame, 31 * i + 5)
        if body is None:
            continue
        body.base = body.top = np.full((SIZE, SIZE), -9.)
        if one["kind"] == "strands":
            laid = body.more["laid"] if laid is None else np.maximum(laid, body.more["laid"])
            ground = np.where(mask, ground + one["size"] * .8, ground)
        if one["kind"] == "threads":
            ground = np.where(mask, ground + one["size"] * (.35 + .5 * one.get("layers", 4) * .8), ground)
        found.append(body)
    area = lambda b: np.linalg.norm(np.cross(b.points[b.faces[:, 1]] - b.points[b.faces[:, 0]], b.points[b.faces[:, 2]] - b.points[b.faces[:, 0]]), axis=1).sum() / 2
    sculpted = [b for b in found if len(b.faces) > 1300 and not b.more.get("ready") and not b.one.get("paper")]
    budget = plan.get("most", MOST) - sum(len(b.faces) for b in found if len(b.faces) <= 1300 or b.more.get("ready") or b.one.get("paper"))
    budget = max(budget, 60000)
    # Small pieces need more corners for their size than large ones.
    weight = np.array([area(b) ** .8 * (.5 if b.one.get("photo", 1) == 0 else 1) for b in sculpted])
    points, facing, faces, owner, tones, total = [], [], [], [], [], 0
    hidden, clear, lies = [], [bool(b.one.get("clear")) for b in found], []
    kept = {id(b): share for b, share in zip(sculpted, weight / max(weight.sum(), 1e-9) * budget)}
    for i, body in enumerate(found):
        p, f = body.points, body.faces
        if id(body) in kept and kept[id(body)] < len(f):
            p, f = solid.lighter(p, f, int(kept[id(body)]))
        flat = np.linalg.norm(np.cross(p[f[:, 1]] - p[f[:, 0]], p[f[:, 2]] - p[f[:, 0]]), axis=1) < 1e-10
        f = f[~flat]
        n = solid.normals(p, f)
        n[np.linalg.norm(n, axis=1) < .5] = (0, 0, 1)
        f = f[~unseen(p, f, found, body, bed, frame)]
        if len(f) and "ready" not in body.more:
            f = crumbless(p, f)
        if not len(f):
            continue
        used, f = np.unique(f, return_inverse=True)
        points.append(p[used])
        facing.append(n[used])
        faces.append(f.reshape(-1, 3) + total)
        tones.append(body.more["tone"][used] if "tone" in body.more else np.zeros((len(used), 3)))
        lies.append(body.more["cloth"][used] if "cloth" in body.more else np.zeros((len(used), 2)))
        hidden.append(255 * (body.more["alpha"][used] if "alpha" in body.more else np.full(len(used), 1. - body.one.get("clear", 0))))
        owner.append(np.full(len(faces[-1]), i))
        total += len(used)
    points, facing, faces, owner = (np.concatenate(k) for k in (points, facing, faces, owner))
    tones = np.concatenate(tones)
    size = plan.get("sheet", SHEET)
    surface, sheet, whose, pores = coat.dressed(points, facing, faces, owner, found, colour, frame, size, tones, plan.get("tones", {}),
                                               np.concatenate(hidden) if any(clear) else None, seen,
                                               np.concatenate(lies) if any("cloth" in b.more for b in found) else None)
    base = np.array([b.one.get("rough", .42) for b in found])[whose].reshape(size, size)
    fine = np.array([b.one.get("fine", .9) for b in found])[whose].reshape(size, size) * 1.4
    grey = skin.level(sheet.astype(float))
    rough = base - (grey - skin.smooth(grey, 6)) * .8
    bumps = skin.grain(pores.astype(float) * 1.1, sheet.astype(float) * fine[..., None], fine=1.)
    look = Material(1., (skin.crisp(sheet)[..., ::-1], bumps, skin.shine(cv2.resize(rough, None, fx=.5, fy=.5, interpolation=cv2.INTER_AREA))), 1., 1., .8)
    names = [b.name.replace(" bed", "") for b in found]
    result = []
    for name, thin in dict.fromkeys(zip(names, clear)):
        mine = np.isin(owner, [i for i, n in enumerate(names) if n == name and clear[i] == thin])
        if mine.any():
            used, f = np.unique(surface.indices[mine], return_inverse=True)
            # What lets the eye through is drawn last and by a shader of its own.
            kind = next((b.one.get("metal") for b, n in zip(found, names) if n == name), None)
            result.append((f"food_{name}", f"Worked metal {name} {wares.marks(kind)}" if kind else "Pictured pieces clear" if thin else "Pictured pieces",
                           Surface(surface.pos[used], surface.norm[used], surface.color[used, :4 if thin else 3], surface.uv[used], f.reshape(-1, 3)), look))
    return result
