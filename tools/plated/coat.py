"""What the bodies wear. From above it is the photograph itself. Where a side turns away from the
camera it goes over into more of the same food, sewn from patches of the photograph (quilt.py)."""
import os

import bpy
import cv2
import numba
import numpy as np

import bodies
import cloth
import quilt
import skin
import solid
from model import Surface

SHEET = 320
SPOT = .012            # How much of the sheet's height holds the white spots.
# The app's light is warm. What it adds is taken off beforehand, until it is measured for the food itself.
USUAL, FACE = (.92, .97, 1.12), (.84, .97, 1.4)


@numba.njit(cache=True)
def painted(uv, faces, size, which, share):
    """Which face lies on each spot of the sheet, and where on it."""
    for f in range(len(faces)):
        a, b, c = uv[faces[f, 0]] * size, uv[faces[f, 1]] * size, uv[faces[f, 2]] * size
        area = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])
        if abs(area) < 1e-12:
            continue
        for y in range(max(0, int(min(a[1], b[1], c[1]) - 1)), min(size, int(max(a[1], b[1], c[1]) + 2))):
            for x in range(max(0, int(min(a[0], b[0], c[0]) - 1)), min(size, int(max(a[0], b[0], c[0]) + 2))):
                px, py = x + .5, y + .5
                v = ((px - a[0]) * (c[1] - a[1]) - (py - a[1]) * (c[0] - a[0])) / area
                w = ((b[0] - a[0]) * (py - a[1]) - (b[1] - a[1]) * (px - a[0])) / area
                if v >= -.001 and w >= -.001 and v + w <= 1.001:
                    which[y, x] = f
                    share[y, x, 0], share[y, x, 1], share[y, x, 2] = 1 - v - w, v, w


def thing_of(points, faces, name="body"):
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata(np.asarray(points).tolist(), [], np.asarray(faces).tolist())
    thing = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(thing)
    return thing


def unfolded(points, faces, margin=.002):
    """Lays every face flat on one sheet, all at the same scale. Blender finds the cuts and packs them."""
    thing = thing_of(points, faces)
    bpy.context.view_layer.objects.active = thing
    bpy.ops.object.select_all(action="DESELECT")
    thing.select_set(True)
    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.mesh.select_all(action="SELECT")
    bpy.ops.uv.smart_project(angle_limit=1.22, island_margin=margin, area_weight=0., correct_aspect=False, scale_to_bounds=False)
    bpy.ops.object.mode_set(mode="OBJECT")
    mesh = thing.data
    uv, corner = np.empty(len(mesh.loops) * 2), np.empty(len(mesh.loops), int)
    mesh.uv_layers.active.data.foreach_get("uv", uv)
    mesh.loops.foreach_get("vertex_index", corner)
    bpy.data.objects.remove(thing)
    bpy.data.meshes.remove(mesh)
    key = np.column_stack((corner, (uv.reshape(-1, 2) * 1e6).round().astype(int)))
    _, first, back = np.unique(key, axis=0, return_index=True, return_inverse=True)
    return corner[first], uv.reshape(-1, 2)[first], back.reshape(-1, 3)


def sheet_of(photo, masks, seed):
    """A square of one food that repeats, sewn from where the photograph shows it most evenly."""
    mask = np.any(masks, 0)
    lab = cv2.cvtColor(photo.clip(0, 255).astype(np.uint8), cv2.COLOR_BGR2LAB).astype(float)
    middle = np.median(lab[mask], 0)
    odd = np.linalg.norm((lab - middle) / np.maximum(np.median(np.abs(lab[mask] - middle), 0) * 1.48, (9, 5, 6)), axis=2)
    hue = np.linalg.norm((lab - middle)[..., 1:] / np.maximum(np.median(np.abs(lab[mask] - middle), 0)[1:] * 1.48, (4, 5)), axis=1 + 1)
    calm = cv2.morphologyEx((mask & (odd < 2.7) & (hue < 1.9)).astype(np.uint8), cv2.MORPH_CLOSE, np.ones((3, 3))) > 0
    for patch in (40, 30, 22, 16, 11, 7):
        inner = cv2.erode(calm.astype(np.uint8), np.ones((3, 3)), iterations=max(1, patch // 8))
        if cv2.erode(inner, np.ones((patch, patch)), borderValue=0).sum() > 12:
            break
    else:
        return np.tile(photo[mask].mean(0), (SHEET, SHEET, 1))
    even = photo * (np.median(skin.level(photo)[calm]) / np.maximum(skin.smooth(skin.level(photo) * calm, 14) / np.maximum(skin.smooth(calm.astype(float), 14), 1e-3), .04))[..., None] ** .5
    sheet = quilt.sew([(even.clip(0, 255), inner > 0)], SHEET + 24, SHEET + 24, patch, max(3, patch // 3), seed)
    # The far edges run over into the near ones.
    ramp = np.linspace(0, 1, 24)
    sheet[:24] = sheet[:24] * ramp[:, None, None] + sheet[SHEET:] * (1 - ramp)[:, None, None]
    sheet[:, :24] = sheet[:, :24] * ramp[None, :, None] + sheet[:, SHEET:] * (1 - ramp)[None, :, None]
    return sheet[:SHEET, :SHEET]


def fleshed(one, photo, frame, seen, seed):
    """What a piece is made of under its skin: each layer of `flesh` with a sheet of its own.

    The sheet is sewn from one clean patch, on the photograph from above (`line` in places of parts.jpg) or on
    the close one (`"from": "03"`, places on that picture made 1600 wide, `cm` the size of one of them)."""
    made = []
    for k, layer in enumerate(one.get("flesh", [])):
        sheet = None
        if "line" in layer:
            if layer.get("from") == "03":
                near = cv2.imread(str(seen / "near.jpg")).astype(np.float32)
                near = cv2.resize(near, (1600, round(near.shape[0] * 1600 / near.shape[1])), interpolation=cv2.INTER_AREA)
                line = np.array(layer["line"], float)
                low, high = np.maximum(line.min(0).astype(int) - 4, 0), line.max(0).astype(int) + 5
                near, line = near[low[1]:high[1], low[0]:high[0]], line - low
                by = layer.get("cm", frame.cm) / frame.cm
                picture = cv2.resize(near, None, fx=by, fy=by, interpolation=cv2.INTER_AREA if by < 1 else cv2.INTER_CUBIC)
            else:
                picture, line, by = photo, np.array(layer["line"], float), 1 / 1.6
            mask = cv2.fillPoly(np.zeros(picture.shape[:2], np.uint8), [(line * by).round().astype(np.int32)], 1) > 0
            sheet = sheet_of(unlamped(picture.astype(np.float32), mask), [mask], seed + k)
            if "tone" in layer:
                sheet = np.array(layer["tone"][::-1], float) + (sheet - sheet.mean((0, 1))) * layer.get("strong", 1.)
        made.append((layer, sheet))
    return made


def in_flesh(made, sheet, places, facing, body, frame, shift, seed):
    """The colour of each place under the skin, and how much of it is bare flesh, whatever the photograph shows there."""
    color, bare = np.zeros((len(places), 3)), np.zeros(len(places))
    filled = np.zeros(len(places))
    spots = frame.spot(places[:, :2])
    low, top = (look(np.where(body.whole, f, 0).astype(np.float32), spots) for f in (body.base, np.where(body.whole, body.top, body.base)))
    share = np.clip((places[:, 2] - low) / np.maximum(top - low, .05), 0, 1.2)
    for layer, own in made:
        own = sheet if own is None else own
        # Muscle runs one way: `fibre` draws the sheet out along `turn`, in degrees on the table.
        q, n = places, facing
        if layer.get("fibre"):
            a = np.radians(layer.get("turn", 0))
            turn = np.array(((np.cos(a), np.sin(a), 0), (-np.sin(a), np.cos(a), 0), (0, 0, 1)))
            q, n = places @ turn.T / (layer["fibre"], 1, 1), facing @ turn.T
        paint = from_sheet(own, q, n, frame.cm * layer.get("size", 1.), shift)
        if own is sheet and "tone" in layer:
            paint = np.array(layer["tone"][::-1], float) + (paint - own.mean((0, 1))) * layer.get("strong", 1.)
        there = np.ones(len(places))
        wave = bodies.rough_at(places, layer.get("wave", 1.6), seed) * .12 + bodies.rough_at(places, .5, seed + 1) * .05
        for key, sign in (("upto", 1), ("above", -1)):
            if key in layer:
                there *= np.clip((layer[key] - share + wave * layer.get("ragged", 1.)) * sign / layer.get("soft", .12) + .5, 0, 1)
        if "below" in layer:        # In centimetres above the place where the piece stands.
            there *= np.clip((layer["below"] - (places[:, 2] - np.median(body.base[body.whole])) + wave * layer.get("ragged", 1.)) / max(layer.get("soft", .12), .02) + .5, 0, 1)
        if "near" in layer:
            line = frame.place(np.array(layer["near"], float) / 1.6)
            a, b = line[:-1], line[1:]
            along = np.clip(((places[:, None, :2] - a) * (b - a)).sum(2) / np.maximum(((b - a) ** 2).sum(1), 1e-9), 0, 1)
            gap = np.linalg.norm(places[:, None, :2] - (a + along[..., None] * (b - a)), axis=2).min(1)
            there *= np.clip((layer.get("wide", .4) - gap + wave * .5) / .12 + .5, 0, 1)
        color = color * (1 - there[:, None]) + paint * there[:, None]
        filled = filled + (1 - filled) * there
        # A side that is steep enough to show the flesh does so even where the photograph reaches it.
        steep = np.clip((layer.get("over", 0) - facing[:, 2]) / .2 + .5, 0, 1) if layer.get("over") else 0
        bare = np.maximum(bare * (1 - there), there * steep)
    return color, filled[:, None], bare


def alike(photo, found):
    """Pieces of one name by their colour: a yellow and a red cube do not share a skin."""
    lab = cv2.cvtColor(photo.clip(0, 255).astype(np.uint8), cv2.COLOR_BGR2LAB).astype(float)
    groups = []
    for body in sorted(found, key=lambda b: -b.seen.sum()):
        tone = np.median(lab[body.seen], 0) if body.seen.sum() > 30 else None
        near = [g for g in groups if tone is None or np.linalg.norm((tone - g[0]) * (.5, 1, 1)) < 17]
        if near:
            min(near, key=lambda g: 0 if tone is None else np.linalg.norm((tone - g[0]) * (.5, 1, 1)))[1].append(body)
        else:
            groups.append((tone if tone is not None else np.zeros(3), [body]))
    return [some for _, some in groups]


def from_sheet(sheet, places, facing, cm, shift):
    """The sheet laid on from three sides, each where it lies flattest."""
    weight = np.abs(facing) ** 5 + 1e-6
    weight /= weight.sum(1, keepdims=True)
    total = np.zeros((len(places), 3))
    for axis, (one, two) in enumerate(((1, 2), (0, 2), (0, 1))):
        spot = (places[:, [one, two]] / cm + shift[axis]) % SHEET
        seen = cv2.remap(np.pad(sheet, ((0, 1), (0, 1), (0, 0)), "wrap").astype(np.float32), spot[None, :, 0].astype(np.float32), spot[None, :, 1].astype(np.float32), cv2.INTER_LINEAR) \
            if len(spot) < 32000 else np.concatenate([cv2.remap(np.pad(sheet, ((0, 1), (0, 1), (0, 0)), "wrap").astype(np.float32), s[None, :, 0].astype(np.float32), s[None, :, 1].astype(np.float32), cv2.INTER_LINEAR) for s in np.array_split(spot, len(spot) // 32000 + 1)], 1)
        total += seen[0] * weight[:, axis:axis + 1]
    return total


def calmed(photo, mask, by, liquid=False):
    """Takes the shade out of the folds of a pale food. What has another colour, such as herbs, is left as it is."""
    lab = cv2.cvtColor(photo.clip(0, 255).astype(np.uint8), cv2.COLOR_BGR2LAB).astype(np.float32)
    middle = np.median(lab[mask], 0)
    same = np.exp(-(np.linalg.norm((lab - middle)[..., 1:], axis=2) / (32 if liquid else 22)) ** 4) * (lab[..., 0] > middle[0] * (.2 if liquid else .55))
    same = cv2.GaussianBlur(same.astype(np.float32), (0, 0), 1.2)[..., None] * by
    calm = lab + (np.array((np.quantile(lab[mask][:, 0], .92), *middle[1:])) - lab) * same
    return cv2.cvtColor(calm.clip(0, 255).astype(np.uint8), cv2.COLOR_LAB2BGR).astype(np.float32)


def unlamped(photo, mask):
    """The brightest spots are lamps mirrored in the food. The app has its own lamps."""
    lab = cv2.cvtColor(photo.clip(0, 255).astype(np.uint8), cv2.COLOR_BGR2LAB).astype(np.float32)
    most = np.quantile(lab[mask][:, 0], .96)
    near = cv2.GaussianBlur(lab * mask[..., None], (0, 0), 14) / np.maximum(cv2.GaussianBlur(mask.astype(np.float32), (0, 0), 14), .02)[..., None]
    over = np.clip((lab[..., 0] - most) / 25, 0, 1)
    lab[..., 0] = np.where(lab[..., 0] > most, most + (lab[..., 0] - most) * .3, lab[..., 0])
    lab[..., 1:] += (near[..., 1:] - lab[..., 1:]) * (over * .7)[..., None]
    return cv2.cvtColor(lab.clip(0, 255).astype(np.uint8), cv2.COLOR_LAB2BGR).astype(np.float32)


def unshone(photo, mask, by):
    """Takes out the pale, greyish sheen that lies on dark glazed food in a photograph. The colour between the lamps goes on under it.

    A lamp mirrored in a glaze has the lamp's colour and not the food's, so what is lighter and greyer than the
    glaze around it is sheen. The app puts its own on, where its own lamp stands."""
    lab = cv2.cvtColor(photo.clip(0, 255).astype(np.uint8), cv2.COLOR_BGR2LAB).astype(np.float32)
    strong = np.hypot(lab[..., 1] - 128, lab[..., 2] - 128)
    usual = np.median(strong[mask])
    # How little of the food's colour a place has for how light it is.
    pale = np.clip((usual * .9 - strong) / (usual * .45), 0, 1) * np.clip((lab[..., 0] - np.quantile(lab[mask][:, 0], .3)) / 20, 0, 1)
    # A window mirrored in a dark glaze turns it violet: less yellow in its colour than in the food's own.
    yellow = (lab[..., 2] - 128) / (np.abs(lab[..., 1] - 128) + np.abs(lab[..., 2] - 128) + 8)
    pale = np.maximum(pale, np.clip((np.median(yellow[mask]) - yellow - .12) / .14, 0, 1))
    pale = np.maximum(pale, np.clip((lab[..., 0] - np.quantile(lab[mask][:, 0], .9)) / 25, 0, 1)) * mask
    clear = mask * (1 - pale) ** 2 * (strong > usual * .6) + 1e-4
    near, wide = ((cv2.GaussianBlur(lab * clear[..., None].astype(np.float32), (0, 0), s) / cv2.GaussianBlur(clear.astype(np.float32), (0, 0), s)[..., None]) for s in (5, 16))
    trust = np.clip(cv2.GaussianBlur(clear.astype(np.float32), (0, 0), 5) * 6, 0, 1)[..., None]
    under = near * trust + wide * (1 - trust)
    # Dark places stay dark, and its fine relief stays, but as shade and not as a white line.
    under[..., 0] = np.minimum(under[..., 0], lab[..., 0] + 4) + (lab[..., 0] - cv2.GaussianBlur(lab[..., 0], (0, 0), 3)) * .3
    share = cv2.GaussianBlur(cv2.dilate(pale.astype(np.float32), np.ones((3, 3))), (0, 0), .9)[..., None] * by
    return cv2.cvtColor((lab + (under - lab) * share).clip(0, 255).astype(np.uint8), cv2.COLOR_LAB2BGR).astype(np.float32)


def evened(photo, mask, by):
    """Roasted skin without the shadows its neighbours throw on it: brown that is darker than the usual brown comes up to it."""
    lab = cv2.cvtColor(photo.clip(0, 255).astype(np.uint8), cv2.COLOR_BGR2LAB).astype(np.float32)
    strong = np.hypot(lab[..., 1] - 128, lab[..., 2] - 128)
    brown = mask & (strong > 30) & (lab[..., 1] > 134)
    if brown.sum() < 60:
        return photo
    usual = np.median(lab[brown], 0)
    # A deep shadow has lost its colour, so it counts as skin when skin is close by.
    deep_ = mask & (cv2.dilate(brown.astype(np.uint8), np.ones((9, 9))) > 0) & (lab[..., 0] < usual[0] - 14)
    share = cv2.GaussianBlur((brown | deep_).astype(np.float32), (0, 0), 1.2) * by
    lack = np.maximum(usual[0] - 5 - lab[..., 0], 0)
    out = lab.copy()
    out[..., 0] += lack * share
    turn = np.clip(lack / 30, 0, 1) * share
    for k in (1, 2):
        out[..., k] += (usual[k] - lab[..., k]) * turn
    # Its fine relief stays.
    out[..., 0] += (lab[..., 0] - cv2.GaussianBlur(lab[..., 0], (0, 0), 2)) * share * .35 * (lack > 0)
    return cv2.cvtColor(out.clip(0, 255).astype(np.uint8), cv2.COLOR_LAB2BGR).astype(np.float32)


def strange(photo, mask, seen, by=1.):
    """What lies in a piece's outline but is of another colour and reaches in from its edge: its neighbour, or the plate."""
    lab = cv2.cvtColor(photo.clip(0, 255).astype(np.uint8), cv2.COLOR_BGR2LAB).astype(np.float32)
    inner = cv2.erode(mask.astype(np.uint8), np.ones((9, 9))) > 0
    own = lab[inner if inner.sum() > 60 else mask]
    middle = np.median(own, 0)
    usual = np.maximum(np.median(np.abs(own - middle), 0) * 1.48, (12, 5, 6)) * by
    soft = cv2.GaussianBlur(lab, (0, 0), 1.5)
    off = np.abs(soft - middle) / usual
    odd = (seen & ((off[..., 0] > 3.4) | (np.linalg.norm(off[..., 1:], axis=2) > 3.4))).astype(np.uint8)
    count, names, stats, _ = cv2.connectedComponentsWithStats(odd)
    edge = seen & ~(cv2.erode(seen.astype(np.uint8), np.ones((7, 7))) > 0)
    touching = np.bincount(names[edge], minlength=count)
    bad = [i for i in range(1, count) if touching[i] > 6 and stats[i, 4] < .45 * seen.sum()]
    far = odd > 0
    return cv2.dilate(np.isin(names, bad).astype(np.uint8), np.ones((5, 5))) > 0 if bad else np.zeros_like(seen), far


def shaded(right):
    """The correction for a side. It was measured in the warm light on the tops; what lies in shade keeps its own hue."""
    right = np.asarray(right, float)
    half = right ** .12
    light = np.array((.3, .6, .1))
    return (half * (right @ light) / (half @ light)).tolist()


def cut_face(picture, corners, high=256):
    """A cut face laid straight. What stood before it in the photograph gives way to more of the same layer."""
    a, b, c, d = np.array(corners, np.float32) / 1.6
    wide = int(np.clip(high * np.linalg.norm(b - a) / max(np.linalg.norm(d - a), 1), 64, 1400))
    to = np.array(((0, 0), (wide, 0), (wide, high), (0, high)), np.float32)
    flat = cv2.warpPerspective(picture, cv2.getPerspectiveTransform(np.array((a, b, c, d)), to), (wide, high), flags=cv2.INTER_CUBIC, borderMode=cv2.BORDER_REPLICATE).clip(0, 255)
    lab = cv2.GaussianBlur(cv2.cvtColor(flat.astype(np.uint8), cv2.COLOR_BGR2LAB).astype(np.float32), (0, 0), 2)
    middle = cv2.GaussianBlur(np.median(lab, 1)[:, None], (1, 0), 0, sigmaY=3)
    usual = np.maximum(np.median(np.abs(lab - middle), 1)[:, None] * 1.48, (14, 6, 7))
    odd = (np.abs(lab - middle) / usual).max(2) > 3.2
    odd = cv2.dilate(cv2.morphologyEx(odd.astype(np.uint8), cv2.MORPH_OPEN, np.ones((5, 5))), np.ones((13, 13))) > 0
    if odd.any() and odd.mean() < .6:
        # Each run of strange places in a row is folded in from the good side next to it.
        shift = np.argmin([odd.sum() if s == 0 else (np.roll(odd, s, 1) & odd).sum() + abs(s) * .02 for s in range(0, wide, 8)][1:]) * 8 + 8
        other = np.roll(flat, shift, 1)
        share = cv2.GaussianBlur(odd.astype(np.float32), (0, 0), 3)[..., None]
        flat = flat * (1 - share) + other * share
    return flat.astype(np.float32)


def look(picture, spots):
    parts = np.array_split(spots.astype(np.float32), len(spots) // 32000 + 1)
    return np.concatenate([cv2.remap(picture, p[None, :, 0], p[None, :, 1], cv2.INTER_LINEAR, borderMode=cv2.BORDER_REPLICATE)[0] for p in parts])


def sides_of(one, more, places, facing, body, picture, frame, seen=None):
    """The cut faces of a slice wear the one cut face that the photograph shows, laid straight."""
    corners = frame.place(np.array(one["corners"], float) / 1.6)
    ends = np.roll(corners, -1, 0)
    long = np.maximum(((ends - corners) ** 2).sum(1), 1e-9)
    along = np.clip(((places[:, None, :2] - corners) * (ends - corners)).sum(2) / long, 0, 1)
    gap = np.linalg.norm(places[:, None, :2] - (corners + along[..., None] * (ends - corners)), axis=2)
    edge = gap.argmin(1)
    s = along[np.arange(len(places)), edge]
    low = body.base[body.whole].mean()
    t = np.clip(1 - (places[:, 2] - low) / one["high"], 0, 1)
    side = np.clip((.55 - np.abs(facing[:, 2])) / .25, 0, 1)
    cut = np.zeros(len(places))
    for face in one.get("faces", []):
        if face.get("from") == "03":            # A cut end as the close photograph shows it, from its top to what lies under it.
            near = cv2.imread(str(seen / "near.jpg"))
            near = cv2.resize(near, (1600, round(near.shape[0] * 1600 / near.shape[1])), interpolation=cv2.INTER_AREA)
            (a, b, _, d), high = np.array(face["corners"], np.float32), 256
            wide = int(np.clip(high * np.linalg.norm(b - a) / max(np.linalg.norm(d - a), 1), 64, 1400))
            to = np.array(((0, 0), (wide, 0), (wide, high), (0, high)), np.float32)
            flat = cv2.warpPerspective(near, cv2.getPerspectiveTransform(np.array(face["corners"], np.float32), to), (wide, high), flags=cv2.INTER_CUBIC, borderMode=cv2.BORDER_REPLICATE).clip(0, 255).astype(np.float32)
            flat = (flat * np.array(face.get("tint", (1, 1, 1))[::-1])).clip(0, 255).astype(np.float32)
        else:
            flat = cut_face(picture, face["corners"])
        for k in face["edges"]:
            back = k in face.get("mirror", [])
            spot = np.column_stack(((1 - s if back else s) * (flat.shape[1] - 1), (t * .96 + .02) * (flat.shape[0] - 1)))
            mine = edge == k
            if mine.any():
                more[mine] = more[mine] * (1 - side[mine, None]) + look(flat, spot[mine]) * side[mine, None]
                cut[mine] = side[mine]
    return more, cut[:, None]


def folded(body, frame):
    """How a side is read from the photograph without streaks: its own top, folded down over the edge."""
    away = cv2.GaussianBlur(bodies.deep(body.whole).astype(np.float32), (0, 0), max(2., body.more["half"] * .12))
    way = np.dstack((cv2.Sobel(away, cv2.CV_32F, 1, 0, ksize=5), cv2.Sobel(away, cv2.CV_32F, 0, 1, ksize=5)))
    way /= np.maximum(np.linalg.norm(way, axis=2, keepdims=True), 1e-6)
    top = cv2.dilate(np.where(body.whole, body.top, -9).astype(np.float32), np.ones((9, 9)))
    most = float(bodies.deep(body.whole).max()) * .85

    def spot(places, spots, by, seed):
        down = np.maximum(look(top, spots) - places[:, 2], 0) / frame.cm * by
        down = down * (1 + .25 * bodies.rough_at(places, 1.3, seed))
        # Past the middle it turns back, so it never leaves the piece at its other side.
        down = most - np.abs(down % (2 * most) - most)
        stray = np.column_stack([bodies.rough_at(places, 1.1, seed + k) for k in (1, 2)]) * np.minimum(down, .12 / frame.cm)[:, None] * .5
        return spots + look(way, spots) * down[:, None] + stray
    return spot


def dressed(points, facing, faces, owner, every, photo, frame, size, tones, measured, hidden=None, seen_at=None, lies=None):
    """One sheet for all bodies: its colours, and the surface that wears it.

    `hidden` says for every corner how much it hides of what is behind it. Without it all food is solid."""
    # What is strewn or spun has its colour in its corners, so it needs only one white spot of the sheet each.
    owns = np.zeros(len(points), int)           # `owner` is told for every face, this for every corner.
    owns[faces] = owner[:, None]
    plain = np.array([bool(b.more.get("ready")) for b in every])[owns]
    solid_ = ~plain[faces[:, 0]]
    used, small = np.unique(faces[solid_], return_inverse=True)
    corner, uv, faces_ = unfolded(points[used], small.reshape(-1, 3))
    band, where = cloth.placed(every, size, seen_at) if lies is not None else (None, {})
    room = 0 if band is None else len(band) / size + .003
    corner, uv = used[corner], uv * (1 - SPOT - room)
    spun = np.flatnonzero(plain)
    if len(spun):
        place = np.zeros(len(points), int)
        place[spun] = np.arange(len(spun)) + len(corner)
        at = (owns[spun] % 16 + .5) / 16
        corner = np.concatenate((corner, spun))
        uv = np.vstack((uv, np.column_stack((at, np.full(len(spun), 1 - SPOT / 2)))))
        every_face = np.empty_like(faces)
        every_face[solid_], every_face[~solid_] = faces_, place[faces[~solid_]]
        faces_ = every_face
    which, share = np.full((size, size), -1, np.int32), np.zeros((size, size, 3), np.float32)
    painted(np.column_stack((uv[:, 0], 1 - uv[:, 1])), faces_.astype(np.int64), size, which, share)
    if band is not None:
        # Threads wear a skin of their own, which lies in a band under the white spots.
        first = int(size * SPOT) + 2
        for i, body in enumerate(every):
            mine = np.flatnonzero(owns[corner] == i)
            if cloth.of(body) and len(mine):
                left, wide, high = where[cloth.of(body)]
                at = lies[corner[mine]]
                uv[mine] = np.column_stack(((left + at[:, 0] * wide) / size, 1 - (first + cloth.MARGIN + at[:, 1] * high) / size))
    on = which >= 0
    ring = corner[faces_[which[on]]]
    places = np.einsum("nk,nkd->nd", share[on], points[ring])
    turned = np.einsum("nk,nkd->nd", share[on], facing[ring])
    turned /= np.maximum(np.linalg.norm(turned, axis=1), 1e-6)[:, None]
    whose = owner[which[on]]
    names = {}
    for body in every:
        names.setdefault(body.name, []).append(body)
    for found in names.values():
        mask = np.any([b.seen for b in found], 0)
        if not mask.any():
            continue
        if found[0].one["kind"] not in ("boat", "slice", "leaf", "cup", "paper") and not found[0].one.get("as_lit"):
            photo = np.where(mask[..., None], unlamped(photo, mask), photo)
        if found[0].one.get("unshine"):
            photo = np.where(mask[..., None], unshone(photo, mask, found[0].one["unshine"]), photo)
        if found[0].one.get("even_skin"):
            photo = np.where(mask[..., None], evened(photo, mask, found[0].one["even_skin"]), photo)
        if found[0].one.get("calm"):
            photo = np.where(mask[..., None], calmed(photo, mask, found[0].one["calm"], "first" in found[0].one and "paper" not in found[0].one), photo)
    names = {name: found for name, found in names.items() if not found[0].more.get("ready")}
    sheets, family = {}, {}
    for name, found in names.items():
        for some in alike(photo, found):
            made = sheet_of(photo, [b.seen for b in some if b.seen.any()] or [some[0].whole], 7 + len(sheets))
            seen = np.any([b.seen for b in some], 0)
            for body in some:
                sheets[id(body)], family[id(body)] = made, seen
    picture = photo.astype(np.float32)
    worn, spots = np.zeros((on.sum(), 3)), frame.spot(places[:, :2])
    straight = {id(b): folded(b, frame) for b in every if b.one.get("wrap")}
    flesh = {}
    pick = np.random.default_rng(2)
    for i, body in enumerate(every):
        mine = np.flatnonzero(whose == i)
        if not len(mine):
            continue
        one, sheet, p, n, s = body.one, sheets[id(body)], places[mine], turned[mine], spots[mine]
        more = from_sheet(sheet, p, n, frame.cm, pick.uniform(0, SHEET, (3, 2)))
        own, bad, far = None, np.zeros_like(body.seen), np.zeros_like(body.seen)
        if body.seen.any() and one["kind"] in ("ball", "lump", "log", "fish", "stick", "slab") and not one.get("mixed"):
            bad, far = strange(photo, family[id(body)], body.seen)
        if one.get("plain"):
            # A glazed bowl has one colour. Its rim is the only part the photograph shows without its food.
            line = solid.outline(cv2.erode(body.whole.astype(np.uint8), np.ones((3, 3)), iterations=max(1, int(.13 / frame.cm / 2))) > 0, frame, .1)
            rim = look(picture, frame.spot(line))
            more = np.broadcast_to(one.get("clay", np.median(rim[rim.sum(1) >= np.quantile(rim.sum(1), .5)], 0)), more.shape).copy()
        elif "side_tone" in one:
            more = np.broadcast_to(np.array(one["side_tone"][::-1], float), more.shape) + (more - sheet.mean((0, 1))) * .5
        elif body.seen.any():
            inner = (cv2.erode(body.seen.astype(np.uint8), np.ones((5, 5))) > 0) & ~far
            if "hollow" in body.more:
                inner &= ~body.more["hollow"][0]
            own = photo[inner if inner.sum() > 20 else body.seen]
            # The colour of a food is what its lit part shows. The app's own light makes the shade.
            sums = own.sum(1)
            lit = own[(sums >= np.quantile(sums, .35)) & (sums <= np.quantile(sums, .92))]
            own = np.vstack((lit.mean(0), own.mean(0))) if len(lit) > 12 and one["kind"] != "slice" and not one.get("own") else own
            # A small round piece takes one colour of its own: the lamps mirrored in it stay behind.
            own = np.median(own[own.sum(1) <= np.quantile(own.sum(1), .75)], 0) if one.get("own") else own.mean(0)
            if one.get("own") and one["kind"] == "ball":
                kin = np.median(np.array([np.median(photo[b.seen], 0) for b in names[body.name] if b.seen.any()]), 0)
                own = own * .4 + kin * .6
            mean = sheet.mean((0, 1))
            # Added, not multiplied: a multiplied colour drifts to another hue.
            more = mean + (own - mean) * (1 if one.get("own") else .85) + (more - mean) * np.clip((own.sum() + 40) / (mean.sum() + 40), .4, 1.2)
            if one.get("side") == "rim":
                # A thin slice shows the colour of its rim all the way down.
                line = solid.outline(body.whole, frame, .1)
                mid = frame.place(np.argwhere(body.whole).mean(0)[::-1])
                tone = look(picture, frame.spot(line + (mid - line) * min(.5, .07 / max(np.linalg.norm(line - mid, axis=1).mean(), .1))))
                tone = cv2.GaussianBlur(np.vstack((tone, tone, tone)).astype(np.float32), (1, 0), 0, sigmaY=2)[len(tone):2 * len(tone)]
                near = np.concatenate([((q[:, None] - line[None]) ** 2).sum(2).argmin(1) for q in np.array_split(p[:, :2], len(p) // 4000 + 1)])
                flat = np.clip(1 - np.abs(n[:, 2]), 0, 1)[:, None] ** .5
                more = more * (1 - flat) + tone[near] * flat
        bare = 0
        if one.get("flesh"):
            key = repr(one["flesh"])
            if key not in flesh:
                flesh[key] = fleshed(one, photo, frame, seen_at, 300 + 10 * len(flesh))
            under, filled, bare = in_flesh(flesh[key], sheet, p, n, body, frame, pick.uniform(0, SHEET, (3, 2)), 500 + i)
            more = more * (1 - filled) + under * filled
        if "shade" in one:
            more = more * one["shade"]
        if one.get("prism"):
            more, cut = sides_of(one, more, p, n, body, picture, frame, seen_at)
        if one.get("brown"):
            # The edges of fried and baked food are the first to brown.
            edge = np.clip(1 - np.abs(n).max(1), 0, .3) / .3
            blotch = np.clip(bodies.rough_at(p, 1.1, 90 + i) * .5 + .6, 0, 1.3)
            share = (edge ** 1.5 * blotch * one["brown"])[:, None]
            more = more * (1 - share * np.array((.75, .5, .28)))
        if body.seen.any() and not one.get("plain"):
            thin = one.get("side") == "rim"
            shown = cv2.erode(body.seen.astype(np.uint8), np.ones((3, 3)), iterations=1 if thin else 7 if one.get("paper") else 2).astype(np.float32)
            shown = np.clip(cv2.GaussianBlur(shown, (0, 0), 1. if thin else 3.) * 1.3 - .15, 0, 1)
            if bad.any():
                shown = shown * (1 - cv2.GaussianBlur(bad.astype(np.float32), (0, 0), 2.))
            up = np.clip((n[:, 2] - one.get("from", .3) + .16 * bodies.rough_at(p, .9, 60 + i)) / .5, 0, 1)
            up = up * up * (3 - 2 * up)
            above = p[:, 2] > look(np.where(body.whole, body.base, 0).astype(np.float32), s) + .02
            at = s
            if one.get("wrap"):
                # A side wears what lies as far in from its edge as the side goes down, so nothing is drawn out long.
                at = straight[id(body)](p, s, one["wrap"], 70 + i)
                up = np.clip((n[:, 2] + .55 + .2 * bodies.rough_at(p, .9, 60 + i)) / .5, 0, 1)
                more = more * (1 - up[:, None] * .2)
            if "flap" in one:
                # The leaf under the fold was never seen from above.
                up = up * np.clip((p[:, 2] - look((body.base + body.more["thick"] * .5).astype(np.float32), s)) / .06 + .5, 0, 1)
            weight = (look(shown, at) * up * above * one.get("photo", 1.) * (1 - bare))[:, None]
            more = more * (1 - weight) + look(picture, at) * weight
        if os.environ.get("TELL"):
            low = n[:, 2] < .2
            print("worn", body.name, i, "own", own[::-1].round() if own is not None else None, "sheet", sheet.mean((0, 1))[::-1].round(), "sides", more[low].mean(0)[::-1].round(), "up", more[~low].mean(0)[::-1].round())
        # What the app's light was measured to change of this food's colour is taken back.
        told_ = measured.get(body.name, USUAL)
        up = np.clip((n[:, 2] + .1) / .7, 0, 1)[:, None]
        right = skin.tinted(more, told_) * up + skin.tinted(more, shaded(told_)) * (1 - up)
        if "clay" in one:
            right = more
        worn[mine] = skin.tinted(more, one.get("face_tint", FACE)) * cut + right * (1 - cut) if one.get("prism") else right
    sheet = np.zeros((size, size, 3), np.float32)
    sheet[on] = worn
    # Every gap between the pieces of the sheet takes the colour of the nearest one.
    _, near = cv2.distanceTransformWithLabels((~on).astype(np.uint8), cv2.DIST_L2, 5, labelType=cv2.DIST_LABEL_PIXEL)
    home = np.zeros(near.max() + 1, np.int64)
    home[near[on]] = np.flatnonzero(on)
    pores = np.zeros(on.sum(), np.float32)
    for i, body in enumerate(every):
        if body.one.get("micro") and not body.more.get("ready"):
            mine = whose == i
            size_, strong = body.one["micro"]
            grain = bodies.rough_at(places[mine], size_ * 1.7, 7 + i % 9) * .55 + bodies.rough_at(places[mine], size_ * .95, 17 + i % 9) * .5
            pores[mine] = np.clip(grain, -2.2, 2.2) * strong
    sheet[on] = (sheet[on] / 255).clip(0, 1) ** (1 - .1 * pores[:, None]) * 255
    fields = np.zeros((size, size), np.float32)
    fields[on] = pores
    sheet = sheet.reshape(-1, 3)[home[near]]
    body_at = np.full((size, size), 0, np.int32)
    body_at[on] = whose
    body_at = body_at.ravel()[home[near]]
    told = np.full((len(points), 3), 255.)
    for i, body in enumerate(every):
        if body.more.get("ready"):
            here = owns == i
            told[here] = skin.tinted(tones[here], measured.get(body.name, USUAL))[:, ::-1]
            here = np.s_[:int(size * SPOT * .9), int((i % 16) / 16 * size):int((i % 16 + 1) / 16 * size)]
            sheet[here], body_at[here] = 255, i
    if band is not None:
        sheet[first:first + len(band)] = band
        for i, body in enumerate(every):
            if cloth.of(body):
                left, wide, _ = where[cloth.of(body)]
                body_at[first:first + len(band), left - cloth.MARGIN:left + wide + cloth.MARGIN] = i
                lit = told[owns == i] * 255 / 215
                told[owns == i] = lit / np.maximum(lit.max(1, keepdims=True) / 255, 1)       # Too light a colour keeps its hue.
    if hidden is not None:
        told = np.column_stack((told, hidden))
    return Surface(points[corner], facing[corner], told[corner], np.column_stack((uv[:, 0], 1 - uv[:, 1])), faces_), sheet, body_at, fields.ravel()[home[near]].reshape(size, size)
