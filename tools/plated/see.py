"""Looks at one overhead photograph: how high each part stands, and where one piece ends.

Both answers come from small open models that run on a processor (see README.md). They only
measure the photograph. Nothing here draws or invents a picture.
"""
import argparse
import json
import os
from pathlib import Path

import cv2
import numpy as np
import onnxruntime

import edge
import marks
import mend
import menu
import near
import parts
import rect

HERE = Path(__file__).parent
SIZE = 1024
MEAN, SPREAD = np.array((0.485, 0.456, 0.406)), np.array((0.229, 0.224, 0.225))


def session(path):
    options = onnxruntime.SessionOptions()
    options.intra_op_num_threads = int(os.environ.get("SEEING", 3))
    return onnxruntime.InferenceSession(str(path), options, providers=["CPUExecutionProvider"])


def crop(photo, circle, size=SIZE, spare=1.04, edge=None):
    """The square around the vessel, turned to `size`. `circle` is its rim: x, y, radius.

    Past the edge of the photograph it is turned over, or has the one colour `edge`."""
    x, y, r = circle
    half = r * spare
    k = size / (2 * half)
    move = np.array(((k, 0, size / 2 - x * k), (0, k, size / 2 - y * k)))
    return cv2.warpAffine(photo, move, (size, size), flags=cv2.INTER_AREA if k < 1 else cv2.INTER_CUBIC,
                          borderMode=cv2.BORDER_REFLECT if edge is None else cv2.BORDER_CONSTANT, borderValue=edge or 0)


def looked(net, picture, size):
    entry = net.get_inputs()[0]
    small = cv2.resize(picture, (size, size), interpolation=cv2.INTER_AREA)[..., ::-1] / 255.
    ready = ((small - MEAN) / SPREAD).transpose(2, 0, 1)[None].astype(np.float32)
    return net.run(None, {entry.name: ready})[0].squeeze().astype(np.float64)


def smooth(field, reach):
    return cv2.GaussianBlur(field, (0, 0), reach)


def height(net, picture, size=518):
    """Nearness, 0 to 1. The whole gives the shape. Overlapping quarters add what is fine."""
    full = cv2.resize(looked(net, picture, size), (SIZE, SIZE), interpolation=cv2.INTER_CUBIC)
    total, weight = np.zeros((SIZE, SIZE)), np.zeros((SIZE, SIZE))
    part = SIZE // 2
    ramp = np.minimum(np.arange(part) + 1, part - np.arange(part)) / part * 2
    window = np.minimum.outer(ramp, ramp) ** 1.5 + 1e-4
    for top in range(0, SIZE - part + 1, part // 2):
        for left in range(0, SIZE - part + 1, part // 2):
            spot = np.s_[top:top + part, left:left + part]
            there = cv2.resize(looked(net, picture[spot], size), (part, part), interpolation=cv2.INTER_CUBIC)
            # Each look has its own scale, so it is fitted to the whole before it is used.
            slope, base = np.polyfit(there.ravel()[::7], full[spot].ravel()[::7], 1)
            total[spot] += window * (there * max(slope, 0) + base)
            weight[spot] += window
    fine = total / weight
    result = smooth(full, 14) + fine - smooth(fine, 14)
    return (result - result.min()) / np.ptp(result)


class Pieces:
    """Outlines whatever a point, or a box, is on."""

    def __init__(self, folder, picture):
        self.decoder = session(folder / "sam_vit_h_4b8939.decoder.onnx")
        encoder = session(folder / "mobile_sam.encoder.onnx")
        ready = ((picture[..., ::-1] / 255. - MEAN) / SPREAD).transpose(2, 0, 1)[None].astype(np.float32)
        self.seen = encoder.run(None, {"x": ready})[0]

    def ask(self, points, labels):
        spots = np.array([*points, (0, 0)], np.float32)[None]
        kinds = np.array([*labels, -1], np.float32)[None]
        masks, trust, _ = self.decoder.run(None, {
            "image_embeddings": self.seen, "point_coords": spots, "point_labels": kinds,
            "mask_input": np.zeros((1, 1, 256, 256), np.float32), "has_mask_input": np.zeros(1, np.float32),
            "orig_im_size": np.array((SIZE, SIZE), np.float32)})
        return masks[0], trust[0]

    def piece(self, points, one=False):
        """All that belongs to the pieces under these points, or the `one` piece they all lie on."""
        if one:
            masks, trust = self.ask(points, [1] * len(points))
            few = int(len(points) == 1)  # The first answer is only meant for several points.
            return masks[few + int(np.argmax(trust[few:]))] > 0
        whole = np.zeros((SIZE, SIZE), bool)
        for spot in points:
            masks, trust = self.ask([spot], [1])
            whole |= masks[1 + int(np.argmax(trust[1:]))] > 0
        return whole


def look(name, plan, photos, models, out):
    folder = out / name
    folder.mkdir(parents=True, exist_ok=True)
    photo, close = menu.photo(photos, name, 2), menu.photo(photos, name, 3)
    if photo is None:
        raise SystemExit(f"{name} has no photograph from above in {photos}")
    (folder / "photo.txt").write_text(menu.digest(photos, name, 2))
    whole = cv2.imread(str(photo))
    if "wide" in plan:      # Its places were read from a picture this wide, whatever the file's own size.
        by = plan["wide"] / whole.shape[1]
        if by != 1:
            whole = cv2.resize(whole, None, fx=by, fy=by, interpolation=cv2.INTER_AREA if by < 1 else cv2.INTER_CUBIC)
    if "mend" in plan:
        if "rect" not in plan:      # For the comparing sheet, which shows the photograph as it is.
            cv2.imwrite(str(folder / "untouched.png"), crop(whole, plan["circle"], spare=plan.get("over", {}).get("spare", 1.04)))
        whole = mend.mended(whole, plan["circle"], plan["mend"])
    if "extras" in plan:
        cv2.imwrite(str(folder / "around.png"), crop(mend.floored(whole, plan), plan["circle"], spare=mend.reach(plan)))
    straight = "rect" in plan
    picture = rect.crop(whole, plan) if straight else crop(whole, plan["circle"], spare=plan.get("over", {}).get("spare", 1.04))
    if plan.get("beyond") and not straight:      # The photograph cuts the vessel off, but its rim goes on.
        cv2.imwrite(str(folder / "untouched.png"), crop(whole, plan["circle"], edge=(190, 190, 190)))
        shown = crop(np.full(whole.shape[:2], 255, np.uint8), plan["circle"], edge=0) > 250
        picture = mend.continued(picture, shown, plan)
    cv2.imwrite(str(folder / "crop.png"), picture)
    if close:          # Sides can be sewn from the close picture.
        near = cv2.imread(str(close))
        cv2.imwrite(str(folder / "near.jpg"), cv2.resize(near, (1600, near.shape[0] * 1600 // near.shape[1]), interpolation=cv2.INTER_AREA), [1, 95])
    if "set" in plan:       # Built piece by piece from marks.json, so nothing more is measured.
        cv2.imwrite(str(folder / "close.png"), cv2.imread(str(close)))
        cv2.imwrite(str(folder / "whole.png"), cv2.imread(str(photo)))
        return
    high = height(session(models / "depth.onnx"), picture)
    cv2.imwrite(str(folder / "height.png"), (high * 65535).astype(np.uint16))
    for one in plan.get("beside", []):
        there, small = folder / one["name"], crop(whole, one["circle"])
        there.mkdir(exist_ok=True)
        cv2.imwrite(str(there / "crop.png"), small)
        cv2.imwrite(str(there / "height.png"), (height(session(models / "depth.onnx"), small) * 65535).astype(np.uint16))
    if "pieces" in plan:
        eyes = Pieces(models, picture)
        np.savez_compressed(folder / "pieces.npz", *(
            eyes.piece(one["at"], straight) if "at" in one else mend.stick(one, plan["circle"], picture.shape[:2])
            for one in plan["pieces"] if "at" in one or not straight))
    if straight and "bodies" in plan:       # Its pieces are drawn in the plan by hand, so none is looked for.
        np.savez_compressed(folder / "parts.npz", parts=np.packbits(np.zeros((1, SIZE, SIZE), bool), axis=-1).reshape(1, -1))
    elif "layers" in plan:
        eyes = Pieces(models, picture)
        line = None if straight else edge.traced(eyes, plan)
        (folder / "rim.json").unlink(missing_ok=True)
        if line:
            (folder / "rim.json").write_text(json.dumps(line))
            (x, y), r = cv2.minEnclosingCircle(np.array(line, np.float32))
            print(f"rim on the photograph: middle {x:.0f} {y:.0f}, reach {r:.0f}; the plan's circle is {plan['circle']}")
        parts.look(eyes, picture, edge.food_of(plan), folder)
    if "blocks" in plan:
        # Their sides are read from the close picture of the same dish.
        cv2.imwrite(str(folder / "close.png"), cv2.imread(str(close)))
    if "heap" in plan:
        # Its pieces wear the picture a little larger than the rest of the dish does.
        cv2.imwrite(str(folder / "large.png"), crop(whole, plan["circle"], SIZE * 9 // 8))
    if "over" in plan:
        np.savez_compressed(folder / "marks.npz", **marks.outlined(Pieces(models, picture), plan))
        if "near" in plan["over"]:
            near.look(whole, plan, folder, crop, lambda seen: height(session(models / "depth.onnx"), seen),
                      lambda seen: Pieces(models, seen))


if __name__ == "__main__":
    words = argparse.ArgumentParser(description=__doc__)
    words.add_argument("names", nargs="*", help="dishes in dishes.json, or all")
    words.add_argument("--photos", type=Path, default=HERE.parents[1] / "content/menu", help="the photographs of the menu")
    words.add_argument("--models", type=Path, required=True)
    words.add_argument("--out", type=Path, required=True)
    given = words.parse_args()
    dishes = menu.dishes()
    for name in given.names or dishes:
        look(name, dishes[name], given.photos, given.models, given.out)
        print(name, flush=True)
