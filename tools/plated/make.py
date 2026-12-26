"""Builds dishes in 3D from the photographs of the menu, one layer on the other.

    python -B tools/plated/make.py --seen <folder from see.py> --out <folder> [tonkotsu_ramen ...]

1. The vessel is turned from its profile. Inside it wears its photograph, outside its own glaze.
2. The bed (soup, rice, sauce, small things) is raised from the measured height of the photograph.
3. Each large piece becomes a solid of its own that lies in the bed.
Light, shadow and carry-through are added afterwards by the C++ forge (tools/forge.ts plated).
"""
import argparse
import json
import sys
from pathlib import Path

import cv2
import numpy as np

HERE = Path(__file__).parent
sys.path[:0] = [str(HERE), str(HERE.parent / "cooked")]
from model import Glb, Material, join  # noqa: E402
import skin  # noqa: E402
import solid  # noqa: E402
import vessel  # noqa: E402

SIZE = skin.SIZE
BED, TURNS = 46000, 112
QUALITY = 86
LOW = -.15
PIECE = {"thick": .85, "rough": .34, "round": .16, "belly": .12, "rim_in": .07, "side_in": .8}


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


def build(name, plan, seen, out, maps=False):
    photo = cv2.imread(str(seen / "crop.png"))
    high = cv2.imread(str(seen / "height.png"), cv2.IMREAD_UNCHANGED) / 65535.
    frame = solid.Frame(plan["radius"])
    y, x = np.mgrid[:SIZE, :SIZE]
    away = np.hypot(x - SIZE / 2, y - SIZE / 2)
    inside, outside, level = vessel.section(plan["vessel"], plan["radius"], plan["food"], plan.get("lip"))
    rim = SIZE / 2 / solid.SPARE
    shore = rim * plan["food"]
    tall, within = heights(plan, high, away, shore)
    pieces = [PIECE | one for one in plan.get("pieces", [])]
    groups = [mask & within for mask in np.load(seen / "pieces.npz").values()] if pieces else []
    covered = np.any(groups, axis=0) if groups else np.zeros_like(within)
    colour = skin.unlit(photo, within)

    # What is flat, low and part of a soup is liquid: it lies level and shines.
    wet = np.zeros((SIZE, SIZE))
    if plan.get("soup"):
        wet = skin.smooth(np.where(within & ~covered, np.clip((.1 - tall) / .06, 0, 1), 0), 1.6)
    # The measured height climbs a little before it reaches a piece, so it is read from further out.
    lying = tall
    if groups:
        beside = cv2.dilate(covered.astype(np.uint8), np.ones((35, 35))) > 0
        lying = np.where(beside, np.minimum(skin.mirrored(tall, covered, 35)[0], .12), tall)
    deep = cv2.distanceTransform(covered.astype(np.uint8), cv2.DIST_L2, 5) * frame.cm
    bed = lying * (1 - .8 * wet) * np.clip(1 - deep / .5, 0, 1) - .12 * np.clip(deep / .3, 0, 1)
    bed = level + skin.smooth(np.maximum(bed, LOW), .8)

    glaze_rough = vessel.KINDS[plan["vessel"]].rough
    rough = plan.get("rough", .32) + .12 * (skin.level(photo.astype(float)) - .5)
    rough = rough * (1 - wet) + .2 * wet
    for one, mask in zip(pieces, groups):
        rough[cv2.dilate(mask.astype(np.uint8), np.ones((5, 5))) > 0] = one["rough"]
    rough = np.where(within, rough, glaze_rough)
    # One map of grain and one of shine serve every layer, since all share the photograph's places.
    bumps = skin.grain(tall / frame.cm, colour, relief=.7, fine=.8 * (1 - .8 * wet))
    gleam = cv2.resize(skin.shine(rough), (SIZE // 2, SIZE // 2), interpolation=cv2.INTER_AREA)
    # One picture for the vessel and all that lies on top: the food evened out, the vessel as it was.
    food = skin.smooth(within.astype(float), 2)[..., None]
    above = skin.crisp(colour * food + photo * (1 - food))[..., ::-1]
    under = skin.crisp(skin.fill(colour, covered, within, 13).astype(float))[..., ::-1] if groups else above
    if maps:
        for title, field in (("under", under[..., ::-1]), ("bed", (bed - level) * 80 + 60), ("wet", wet * 255),
                             ("bumps", bumps[..., ::-1])):
            cv2.imwrite(str(seen / f"map-{title}.jpg"), field.clip(0, 255).astype(np.uint8))
    parts, looks = {}, {}

    def add(node, material, surface, look):
        parts.setdefault((node, material), []).append(surface)
        looks[material] = look

    turned = solid.lathe(solid.rounded(np.vstack((outside[:1], inside[::-1]))), TURNS,
                         lambda at: frame.spot(at[..., :2]))
    add("vessel", "Glazed inside", turned, Material(1., (above, bumps, gleam), .5, 1., .7))
    tone = plan.get("outside")
    glaze = skin.tile(photo, rim * plan.get("glaze", .955), tone and tone[::-1])[..., ::-1]
    turned = solid.lathe(solid.rounded(outside[::-1]), TURNS, solid.wrapped)
    add("vessel", "Glazed outside", turned, Material(glaze_rough, (glaze, None, None), 1., 1., .7))

    points, faces = solid.bed(bed, frame, plan["radius"] * plan["food"] + .12, plan.get("triangles", BED))
    add("food_bed", "Pictured soup" if plan.get("soup") else "Pictured bed", solid.surface(points, faces, frame.spot(points[:, :2])),
        Material(1., (under, bumps, gleam), 1., 1., .8))

    ground = bed.copy()
    for one, mask in zip(pieces, groups):
        whole, top = mask, level + tall
        if "over" in one:
            # Under its neighbour a piece goes on as it was at the edge, a little lower.
            over = np.any([groups[i] for i in one["over"]], axis=0)
            tucked = (cv2.dilate(mask.astype(np.uint8), np.ones((3, 3)), iterations=26) > 0) & over & ~mask
            whole = mask | tucked
            kept = skin.smooth(solid.spread(top, mask, 34), 5)
            top = np.where(mask, top, np.minimum(kept, top) - .12)
        top = skin.smooth(np.where(whole, top, solid.spread(top, whole)), 1.2)
        points, faces, spots = solid.piece(whole, top, ground, frame, one["thick"], round_=one["round"],
                                           belly=one["belly"], rim_in=one["rim_in"], side_in=one["side_in"])
        ground = np.where(whole, np.maximum(ground, top), ground)
        add(f"food_{one['name']}", f"Pictured {one['name']}", solid.surface(points, faces, spots),
            Material(1., (above, bumps, gleam), 1., 1., .8))

    model = Glb(name, QUALITY)
    count = 0
    for (node, material), found in parts.items():
        one = join(found) if len(found) > 1 else found[0]
        count += len(one.indices)
        model.emit(node, material, looks[material], one, np.ones(len(one.pos)))
    # Kept with the model, for the camera and for whoever asks which photograph this is.
    model.doc["asset"]["extras"] = dict(photo=(seen / "photo.txt").read_text(), yaw=plan.get("yaw", 0),
                                        air=plan.get("air"))
    out.mkdir(parents=True, exist_ok=True)
    model.write(out / f"{name}.glb")
    print(name, count, "triangles", flush=True)


if __name__ == "__main__":
    words = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    words.add_argument("names", nargs="*")
    words.add_argument("--seen", type=Path, required=True)
    words.add_argument("--out", type=Path, required=True)
    words.add_argument("--maps", action="store_true", help="also write the maps beside the photograph")
    given = words.parse_args()
    dishes = json.loads((HERE / "dishes.json").read_text())
    for name in given.names or dishes:
        build(name, dishes[name], given.seen / name, given.out, given.maps)
