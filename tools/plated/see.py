"""Looks at one overhead photograph: how high each part stands, and where one piece ends.

Both answers come from small open models that run on a processor (see README.md). They only
measure the photograph. Nothing here draws or invents a picture.
"""
import argparse
import hashlib
import json
from pathlib import Path

import cv2
import numpy as np
import onnxruntime

SIZE = 1024
MEAN, SPREAD = np.array((0.485, 0.456, 0.406)), np.array((0.229, 0.224, 0.225))


def session(path):
    options = onnxruntime.SessionOptions()
    options.intra_op_num_threads = 3
    return onnxruntime.InferenceSession(str(path), options, providers=["CPUExecutionProvider"])


def crop(photo, circle, size=SIZE, spare=1.04):
    """The square around the vessel, turned to `size`. `circle` is its rim: x, y, radius."""
    x, y, r = circle
    half = r * spare
    k = size / (2 * half)
    move = np.array(((k, 0, size / 2 - x * k), (0, k, size / 2 - y * k)))
    return cv2.warpAffine(photo, move, (size, size), flags=cv2.INTER_AREA if k < 1 else cv2.INTER_CUBIC,
                          borderMode=cv2.BORDER_REFLECT)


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
            near = cv2.resize(looked(net, picture[spot], size), (part, part), interpolation=cv2.INTER_CUBIC)
            # Each look has its own scale, so it is fitted to the whole before it is used.
            slope, base = np.polyfit(near.ravel()[::7], full[spot].ravel()[::7], 1)
            total[spot] += window * (near * max(slope, 0) + base)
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

    def piece(self, points):
        """All that belongs to the pieces under these points."""
        whole = np.zeros((SIZE, SIZE), bool)
        for spot in points:
            masks, trust = self.ask([spot], [1])
            whole |= masks[1 + int(np.argmax(trust[1:]))] > 0
        return whole


def look(name, plan, photos, models, out):
    folder = out / name
    folder.mkdir(parents=True, exist_ok=True)
    photo, = photos.glob(f"{plan['photo']}_*/02_*.jpg")
    (folder / "photo.txt").write_text(hashlib.sha256(photo.read_bytes()).hexdigest())
    picture = crop(cv2.imread(str(photo)), plan["circle"])
    cv2.imwrite(str(folder / "crop.png"), picture)
    high = height(session(models / "depth.onnx"), picture)
    cv2.imwrite(str(folder / "height.png"), (high * 65535).astype(np.uint16))
    if "pieces" in plan:
        eyes = Pieces(models, picture)
        np.savez_compressed(folder / "pieces.npz", *(eyes.piece(one["at"]) for one in plan["pieces"]))


if __name__ == "__main__":
    words = argparse.ArgumentParser(description=__doc__)
    words.add_argument("names", nargs="*", help="dishes in dishes.json, or all")
    words.add_argument("--photos", type=Path, required=True, help="the photograph library, one folder a dish")
    words.add_argument("--models", type=Path, required=True)
    words.add_argument("--out", type=Path, required=True)
    given = words.parse_args()
    dishes = json.loads((Path(__file__).parent / "dishes.json").read_text())
    for name in given.names or dishes:
        look(name, dishes[name], given.photos, given.models, given.out)
        print(name, flush=True)
