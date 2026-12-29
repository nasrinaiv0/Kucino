"""A dish raised as one bed in its vessel, with its large pieces lying in it as solids of their own."""
import cv2
import numpy as np

import edge
import extras
import heap
import layers
import oval
import pieces as solids
import setting
import skin
import solid
import tied
import vessel
import wares
from model import Material

SIZE = skin.SIZE
BED, HIDDEN, TURNS = 46000, 46000, 112
LOW = -.15
PIECE = {"thick": .85, "gap": .13, "rough": .34, "round": .16, "belly": .12, "rim_in": .07, "side_in": .8, "side_most": .5}


def base(high, use, low, bowl):
    """The even level under the food: a slightly tilted, slightly hollow sheet that `low` of it lies under."""
    y, x = np.mgrid[:SIZE, :SIZE] / SIZE - .5
    terms = [np.ones_like(x), x, y] + ([x * x + y * y] if bowl else [])
    spots = use & (np.indices((SIZE, SIZE)).sum(0) % 5 == 0)
    a, b = np.stack([term[spots] for term in terms], -1), high[spots]
    weight = np.ones(len(b))
    for _ in range(40):
        fit = np.linalg.lstsq(a * weight[:, None] ** .5, b * weight ** .5, rcond=None)[0]
        weight = np.where(b > a @ fit, low, 1 - low)
    return sum(term * k for term, k in zip(terms, fit))


def heights(plan, high, away, shore):
    """How far each spot rises over the edge of the food, in centimetres."""
    within = away < shore - 3
    if plan.get("soup"):
        tall = high - base(high, within, .06, True)
    else:
        tall = high - base(high, within & (away > shore * .86), .3, False)
    tall *= plan["rise"] / max(np.percentile(tall[within], 99), 1e-6)
    return np.where(within, np.maximum(tall, LOW * 2), 0) * np.clip((shore - 2 - away) / 16, 0, 1), within


class Round:
    """The rim of a round vessel, asked for the same things as an oval.Rim."""

    def __init__(self, frame, radius):
        y, x = np.mgrid[:SIZE, :SIZE]
        self.away, self.half, self.radius = np.hypot(x - SIZE / 2, y - SIZE / 2), SIZE / 2 / solid.SPARE, radius
        self.turn, self.wound = solid.lathe, solid.wrapped

    def straightened(self, photo):
        return photo

    def edge(self, reach):
        return None


def small_bowl(one, bed, photo, frame, level, parts):
    """A little bowl that stands on the plate. What it holds is a layer, which rests on the floor given back."""
    x, y, reach = one["at"]
    radius, tall = reach * frame.cm, one.get("tall", 3.)
    place = frame.place(np.array([[x, y]], float))[0]
    inside, outside, floor = vessel.section(one.get("vessel", "cup"), radius, one.get("food", .86))
    squeeze = np.array((1, tall / outside[0][1]))
    inside, outside = inside * squeeze, outside * squeeze
    spots = lambda at: frame.spot(at[..., :2] + place)
    turned = solid.lathe(solid.rounded(np.vstack((outside[:1], inside[::-1]))), 72, spots)
    rough = vessel.KINDS["cup"].rough
    looks = (skin.crisp(photo)[..., ::-1], None, None)
    around = lambda at: frame.spot(at[..., :2] / np.maximum(np.hypot(at[..., 0], at[..., 1]), 1e-6)[..., None] * radius * .955 + place)
    for part in (turned, solid.lathe(solid.rounded(outside[::-1]), 72, around)):
        part.pos[:] += (*place, level)
        parts.append(("vessel_bowl", "Glazed bowl", part, Material(rough, looks, 1., 1., .7)))
    up, across = np.indices((SIZE, SIZE))
    return np.where(np.hypot(across - x, up - y) < reach * .98, level + floor * squeeze[1] * .8, bed)


def gilded(photo, rim, frame, band):
    """A painted or gilded line all round the edge, which is too thin to come through from a photograph whole."""
    far = (rim.half - rim.away) * frame.cm - band.get("in", .02)
    share = np.clip(np.minimum(far, band.get("wide", .16) - far) / frame.cm + .5, 0, 1)[..., None]
    own = photo.astype(float).mean(2, keepdims=True) / max(float(photo[share[..., 0] > .5].mean()), 1)
    line = np.array(band["colour"][::-1], float) * np.clip(own, .75, 1.3)
    return (photo * (1 - share) + line * share).clip(0, 255).astype(np.uint8)


def clean(tone):
    """White china stays white where warm light and yellow food have coloured its rim."""
    pale = np.clip((tone.min() - 120) / 60, 0, 1)
    return tone + (tone.mean() * np.array((1.02, 1., .96)) - tone) * .6 * pale


def laid(plan, tall, wet, covered, level, frame):
    """The height of the bed. It makes way under the pieces."""
    # The measured height climbs a little before it reaches a piece, so it is read from further out.
    # Close pieces stand on food that is measured well, so there the bed only makes way right under them.
    reach, most = plan.get("nearby", (35, .12))
    lying, sink = tall, .2 if "nearby" in plan else .5
    if covered.any():
        near = cv2.dilate(covered.astype(np.uint8), np.ones((reach, reach))) > 0
        lying = np.where(near, np.minimum(skin.mirrored(tall, covered, reach)[0], most), tall)
    deep = cv2.distanceTransform(covered.astype(np.uint8), cv2.DIST_L2, 5) * frame.cm
    bed = lying * (1 - .8 * wet) * np.clip(1 - deep / sink, 0, 1) - .12 * np.clip(deep / .3, 0, 1)
    return level + skin.smooth(np.maximum(bed, LOW), .8)


def shaped(one, mask, groups, tall, level):
    """The whole outline of a piece, also where a neighbour hides it, and the height of its top."""
    whole, top = mask, level + tall
    if "lean" in one:
        top = level + extras.leaning(mask, one["lean"]) + .5 * (tall - skin.smooth(tall, 6))
    if "crest" in one:
        # The measured height slides down before the edge, so the side starts from further in.
        inner = cv2.erode(mask.astype(np.uint8), np.ones((3, 3)), iterations=one["crest"]) > 0
        top = solid.spread(top, inner, one["crest"] + 6)
    if "over" in one:
        # Under its neighbour a piece goes on as it was at the edge, a little lower.
        over = np.any([groups[i] for i in one["over"]], axis=0)
        tucked = (cv2.dilate(mask.astype(np.uint8), np.ones((3, 3)), iterations=26) > 0) & over & ~mask
        whole = mask | tucked
        kept = skin.smooth(solid.spread(top, mask, 34), 5)
        top = np.where(mask, top, np.minimum(kept, top) - .12)
    return whole, skin.smooth(np.where(whole, top, solid.spread(top, whole)), 1.2)


def cleared(colour, tall, free, frame, how):
    """Broth without the foam, sparks and lamps of its photograph: the slow change of its colour stays, bubbles are put in as solids.

    `clean` is how much of that is taken away, `wide` in cm how slow a change has to be to stay."""
    wide = how.get("wide", .9) / frame.cm
    lab = cv2.cvtColor(colour.astype(np.float32).clip(0, 255) / 255, cv2.COLOR_BGR2LAB)
    middle = np.median(lab[free], 0)
    kin = free & (np.abs(lab - middle) < (how.get("light", 16), 14, 18)).all(2)
    soft = lambda f: cv2.GaussianBlur(f.astype(np.float32), (0, 0), wide)
    weight = soft(kin)[..., None] + .02
    slow = (np.stack([soft(lab[..., k] * kin) for k in range(3)], -1) + middle * .02) / weight
    if "deeper" in how:         # Clear broth is dark where it is deep: `deeper` of its lightness is taken away, its colour stays.
        slow[..., 0] *= 1 - how["deeper"]
        slow[..., 1:] *= 1 + how["deeper"] * .3
    slow = cv2.cvtColor(slow.astype(np.float32), cv2.COLOR_LAB2BGR) * 255
    # Not one pixel of it comes into the food beside it.
    share = np.where(free, how.get("clean", .85), 0).astype(np.float32)
    return (colour * (1 - share[..., None]) + slow * share[..., None]).astype(colour.dtype), np.where(free, np.minimum(tall, .02), tall)


def dish(name, plan, seen, maps=False):
    """All parts of the dish, as (node, material's name, surface, material)."""
    photo = cv2.imread(str(seen / "crop.png"))
    high = cv2.imread(str(seen / "height.png"), cv2.IMREAD_UNCHANGED) / 65535.
    frame = solid.Frame(plan["radius"])
    marks = setting.MARKS.get(name, {})
    line = edge.rim_of(plan, marks, seen)
    if line is not None and any(one["kind"] == "lug" for one in plan.get("bodies", [])):
        line = edge.without_handles(line)
    rim = Round(frame, plan["radius"]) if line is None else oval.Rim(line, plan["circle"], frame)
    inside, outside, level = vessel.section(plan["vessel"], rim.radius, plan["food"], plan.get("lip"), plan.get("bank"), bool(plan.get("china")))
    shore, reach = rim.half * plan["food"], rim.radius * plan["food"] + .12
    tall, within = heights(plan, high, rim.away, shore)
    pieces = [PIECE | one for one in plan.get("pieces", [])]
    groups = [mask & within for mask in np.load(seen / "pieces.npz").values()] if pieces else []
    # A heap may reach over the rim of the food, onto the bare wall of its plate.
    heaped = [solid.drawn(one["line"]) for one in plan.get("heap", [])]
    blocks = [solid.drawn(one["corners"]) for one in plan.get("blocks", [])]
    stacked = layers.outlines(plan, seen) if "layers" in plan else []
    if "bodies" in plan:
        groups += [mask & within for one, mask, _ in solids.wanted(plan, seen) if one["kind"] != "strew" or not plan.get("soup")] + solids.printed(plan)
        if plan.get("trim", True):
            photo = solids.banded(solids.trimmed(photo, rim.away, rim.half), photo, rim.away, rim.half).clip(0, 255).astype(np.uint8)
    if "band" in plan:
        photo = gilded(photo, rim, frame, plan["band"])
    groups += heaped + blocks + [mask & within for _, mask in stacked]
    groups += [cv2.dilate(mask.astype(np.uint8), np.ones((9, 9))) > 0 for mask in layers.hidden(plan, seen)] if stacked else []
    covered = np.any(groups, axis=0) if groups else np.zeros_like(within)
    colour = skin.tinted(skin.unlit(photo, within, plan.get("even", .45)), plan.get("tint"))
    if plan.get("broth"):
        colour, tall = cleared(colour, tall, within & ~covered, frame, plan["broth"])

    # What is flat, low and part of a soup is liquid: it lies level and shines.
    wet = np.zeros((SIZE, SIZE))
    if plan.get("soup"):
        wet = skin.smooth(np.where(within & ~covered, np.clip((.1 - tall) / .06, 0, 1), 0), 1.6)
    bed = laid(plan, tall, wet, covered, level, frame)
    if stacked:
        bed = layers.eased(bed, frame)

    glaze_rough = vessel.KINDS[plan["vessel"]].rough
    rough = plan.get("rough", .32) + plan.get("gain", .12) * (skin.level(photo.astype(float)) - .5)
    rough = rough * (1 - wet) + .2 * wet
    for one, mask in zip(pieces, groups):
        rough[cv2.dilate(mask.astype(np.uint8), np.ones((5, 5))) > 0] = one["rough"]
    for one, mask in stacked:
        rough[mask] = one["rough"] + .1 * (skin.level(photo.astype(float))[mask] - .5)
    rough = np.where(within, rough, glaze_rough)
    # One map of grain and one of shine serve every layer, since all share the photograph's places.
    fine = plan.get("fine", .8)
    bumps = skin.grain(tall / frame.cm, colour, relief=min(.7, fine), fine=fine * (1 - .8 * wet))
    gleam = setting.gleam(rough)
    # One picture for the vessel and all that lies on top: the food evened out, the vessel as it was.
    food = skin.smooth(within.astype(float), 2)[..., None]
    above = skin.crisp(colour * food + photo * (1 - food))[..., ::-1]
    margin = plan.get("nearby", (13,))[0]
    under = skin.crisp(skin.fill(colour, covered, within, margin).astype(float))[..., ::-1] if groups else above
    if heaped:
        # The plate goes on under a heap that hides its wall, so no print of the food lies there.
        # What shows through a gap between pieces is pale crumbs and crust, so gaps count as hidden too.
        hidden = cv2.morphologyEx(covered.astype(np.uint8), cv2.MORPH_CLOSE, np.ones((61, 61))) > 0
        bare = skin.fill(colour * food + photo * (1 - food), hidden, rim.away < rim.half, 13)
        bare, pool = heap.pooled(bare.astype(float), colour, hidden, within)
        above = under = skin.crisp(bare)[..., ::-1]
        gleam = setting.gleam(rough + (.2 - rough) * pool)
    plate, worn = above, bumps
    if any("hide" in one or "move" in one for one, _ in stacked):
        # The piece stands elsewhere than its photograph, so nothing of it may be printed on the plate.
        gone = np.any([mask for _, mask in stacked] + layers.hidden(plan, seen), axis=0).astype(np.uint8)
        gone = cv2.dilate(cv2.morphologyEx(gone, cv2.MORPH_CLOSE, np.ones((31, 31))), np.ones((25, 25))) > 0
        plate = under = skin.crisp(setting.wiped(photo, gone, rim.away, rim.half))[..., ::-1]
        worn = skin.grain(np.zeros_like(tall), plate[..., ::-1], fine=.35)
        bed = np.full_like(bed, level)
        gleam = setting.gleam(np.where(gone & ~np.any([mask for _, mask in stacked], axis=0), glaze_rough, rough))
    if "bodies" in plan and plan.get("clean", not plan.get("soup")):
        gone = cv2.dilate(covered.astype(np.uint8), cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (41, 41))) > 0
        plate = skin.crisp(solids.bare(photo, gone, rim.away, rim.half, plan.get("china"), plan.get("china_shade")))[..., ::-1]
        above = under = plate
        worn, bed = skin.grain(np.zeros_like(tall), plate[..., ::-1], fine=.2), np.full_like(bed, level)
        gleam = setting.gleam(np.full_like(rough, glaze_rough))
    if maps:
        for title, field in (("under", under[..., ::-1]), ("bed", (bed - level) * 80 + 60), ("wet", wet * 255),
                             ("bumps", bumps[..., ::-1])):
            cv2.imwrite(str(seen / f"map-{title}.jpg"), field.clip(0, 255).astype(np.uint8))

    turns = plan.get("turns", TURNS)
    turned = rim.turn(solid.rounded(np.vstack((outside[:1], inside[::-1]))), turns, lambda at: frame.spot(at[..., :2]))
    metal = plan.get("metal")
    if metal and wares.shines(metal):
        plate, worn, gleam = wares.metal(metal, photo, covered, rim.away, rim.half)
        if metal.get("photo"):      # Engraved, hammered or stained: its own colour and relief stay to be seen.
            free = cv2.dilate(covered.astype(np.uint8), np.ones((15, 15))) == 0
            share = cv2.GaussianBlur(free.astype(np.float32), (0, 0), 6)[..., None]
            plate = plate * (1 - share * metal["photo"]) + skin.crisp(photo.astype(float))[..., ::-1] * share * metal["photo"]
            worn = worn * (1 - share) + bumps * share
        above = under = plate
    parts = [("vessel", "Glazed inside", turned, Material(1., (plate, worn, gleam), .5, 1., .7))]
    if plan.get("walls"):
        parts = wares.walled(plan["walls"], rim, solid.rounded(np.vstack((outside[:1], inside[::-1]))), turns, frame, photo, covered,
                             Material(1., (plate, worn, gleam), .5, 1., .7), glaze_rough)
    tone = plan.get("outside")
    if "bodies" in plan and not tone:
        # The outside is the colour of the bare rim. No food, print or table can come into it.
        ring = photo[(rim.away > rim.half * .93) & (rim.away < rim.half * .98)].astype(float)
        light = ring.sum(1)
        tone = clean(np.median(ring[light >= np.quantile(light, .5)], 0)[::-1]).tolist()
    glaze = skin.tile(rim.straightened(photo), SIZE / 2 / solid.SPARE * plan.get("glaze", .955), tone and tone[::-1])[..., ::-1]
    wall = extras.hammered(glaze) if plan.get("hammered") else (glaze, None, None)
    if metal:
        wall = wares.outside(metal, glaze)
        glaze_rough = metal.get("rough", glaze_rough if wares.shines(metal) else .66)
    turned = rim.turn(solid.rounded(outside[::-1]), turns, rim.wound)
    parts.append(("vessel", "Glazed outside", turned, Material(glaze_rough, wall, 1., 1., .7)))

    points, faces = solid.bed(bed, frame, reach, plan.get("triangles", HIDDEN if stacked or "bodies" in plan else BED), edge=rim.edge(reach))
    if metal and wares.shines(metal) and not plan.get("soup"):
        # The floor that shows between the food is the same metal as the wall round it.
        parts.append(("vessel", "Glazed inside", solid.surface(points, faces, frame.spot(points[:, :2])), Material(1., (plate, worn, gleam), .5, 1., .7)))
    else:
        parts.append(("food_bed", "Pictured soup" if plan.get("soup") else "Pictured bed",
                      solid.surface(points, faces, frame.spot(points[:, :2])), Material(1., (under, worn, gleam), 1., 1., .8)))

    walled = np.interp(rim.away * frame.cm, *inside.T)
    if plan.get("tray"):
        # A straight tray instead of what is turned on a wheel.
        parts, bed, walled, level = wares.tray(plan["tray"], frame, reach)
    for one in plan.get("bowls", []):
        bed = small_bowl(one, bed, photo, frame, level, parts)
    if "bodies" in plan:
        parts += solids.lay(plan, seen, tall, high, bed, colour, frame, level, rim, outside[0][1], walled)
    dressed = {}
    for one, top, side, sheet in layers.stacked(plan, stacked, tall, bed, frame, colour):
        kind = one["name"]
        own = Material(1., (above, bumps, gleam), 1., 1., .8)
        parts.append((f"food_{kind}", f"Pictured {kind}", top, own))
        if sheet is None:
            parts.append((f"food_{kind}", f"Pictured {kind}", side, own))
            continue
        if kind not in dressed:
            raw = skin.grain(np.zeros(sheet.shape[:2]), sheet, fine=fine)
            dressed[kind] = Material(one["rough"], (skin.crisp(sheet)[..., ::-1], raw, None), 1., 1., .8)
        parts.append((f"food_{kind}", f"Pictured {kind} side", side, dressed[kind]))
    for i, one in enumerate(plan.get("wires", [])):
        # A stem or a bone that stands up. Its heights are over the floor of the vessel.
        line = np.array(one["line"], float)
        at = np.linspace(0, len(line) - 1, 24)
        spots = np.stack([np.interp(at, np.arange(len(line)), line[:, k]) for k in range(3)], -1)
        flat, move = frame.place(spots[:, :2]), np.array(one.get("move", (0, 0)))
        side = np.gradient(flat, axis=0)[:, ::-1] * (-1, 1)
        side /= np.maximum(np.linalg.norm(side, axis=1), 1e-6)[:, None]
        thick = np.interp(at, np.arange(len(line)), one["wide"]) if isinstance(one["wide"], list) else np.full(24, one["wide"])
        thick[[0, -1]] *= .05
        points, faces, places = extras.tube(flat, side * thick[:, None] / 2, level + spots[:, 2], thick / 2, .5, .7)
        points[:, :2] += move
        parts.append(("food_stem", "Pictured stem", solid.surface(points, faces, frame.spot(places)), Material(1., (above, bumps, gleam), 1., 1., .8)))
    ground = bed.copy()
    for one, mask in zip(pieces, groups):
        whole, top = shaped(one, mask, groups, tall, level)
        if "ends" in one:
            points, faces, spots = extras.stick(one, plan["circle"], frame, level)
        else:
            points, faces, spots = solid.piece(whole, top, ground, frame, one["thick"], one["gap"], round_=one["round"],
                                               belly=one["belly"], rim_in=one["rim_in"], side_in=one["side_in"],
                                               side_most=one["side_most"])
        ground = np.where(whole, np.maximum(ground, top), ground)
        parts.append((f"food_{one['name']}", f"Pictured {one['name']}", solid.surface(points, faces, spots),
                      Material(1., (above, bumps, gleam), 1., 1., .8)))
    if heaped:
        # Its pieces rest on the bed, or on the wall of the plate beyond it.
        floor = np.where(rim.away < shore, bed, np.interp(rim.away * frame.cm, *inside.T))
        parts += heap.heap(plan["heap"], heaped, cv2.imread(str(seen / "large.png")), high, frame, floor,
                           plan.get("heap_triangles", 78000), plan["heap_name"])
    if blocks:
        parts += tied.tied(plan, photo, colour, cv2.imread(str(seen / "close.png")), frame, level)
    if "extras" in plan:
        extras.add(plan, seen, outside[0][1], parts)
    return parts
