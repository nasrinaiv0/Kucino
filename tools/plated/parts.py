"""Finds every separate piece in the photograph and numbers it, so a dish can be built in layers.

The outline model is asked at a grid of places. What it sees twice is kept once, and an outline that
only gathers other pieces is dropped. The numbers are drawn on `parts.jpg`; `layers` in a dish's plan
names them from the bottom up.
"""
import cv2
import numpy as np
import onnxruntime

SIZE, SMALL = 1024, 256
STEP = 30           # how far apart the places are, in pixels of the crop
SURE, STEADY = .8, .84
LEAST, MOST = .0006, .4   # of the food's area


def asked(eyes, spots, small):
    """What the model outlines at each place, at a quarter size, with how sure and how steady it is.

    A place inside a small piece that is already known would only give the same piece again."""
    only = onnxruntime.RunOptions()
    only.only_execute_path_to_fetches = True
    known = np.zeros((SMALL, SMALL), bool)
    for x, y in spots:
        if known[y // 4, x // 4]:
            continue
        masks, trust = eyes.decoder.run(["low_res_masks", "iou_predictions"], {
            "image_embeddings": eyes.seen, "point_coords": np.array([[(x, y), (0, 0)]], np.float32),
            "point_labels": np.array([[1, -1]], np.float32), "mask_input": np.zeros((1, 1, 256, 256), np.float32),
            "has_mask_input": np.zeros(1, np.float32), "orig_im_size": np.array((SIZE, SIZE), np.float32)}, only)
        for i in (1, 2, 3):
            seen = masks[0, i]
            area = (seen > 0).sum()
            steady = (seen > 1).sum() / max((seen > -1).sum(), 1)
            if trust[0, i] > SURE and steady > STEADY:
                if area < small:
                    known |= seen > 0
                yield seen > 0, float(trust[0, i]), steady, area, (x, y), i


def alike(one, others):
    both = (others & one).sum((1, 2))
    return both / np.maximum((others | one).sum((1, 2)), 1)


def found(eyes, within):
    """The pieces, largest first: their outlines, and the place and answer that gave each."""
    # A wide grid first, then the places between, where nothing small was found.
    spots = [(a, b) for first in ((0, 0), (1, 1), (0, 1), (1, 0))
             for b in range(STEP // 2 + first[0] * STEP, SIZE, 2 * STEP)
             for a in range(STEP // 2 + first[1] * STEP, SIZE, 2 * STEP) if within[b, a]]
    room = cv2.resize(within.astype(np.uint8), (SMALL, SMALL), interpolation=cv2.INTER_AREA) > 0
    total = room.sum()
    seen = [one for one in asked(eyes, spots, .05 * total) if LEAST * total < one[3] < MOST * total and (one[0] & room).sum() > .9 * one[3]]
    seen.sort(key=lambda one: -one[1] * one[2])
    kept = []
    for one in seen:
        if not kept or alike(one[0], np.stack([k[0] for k in kept])).max() < .6:
            kept.append(one)
    kept.sort(key=lambda one: -one[3])
    # An outline round several pieces is a group, not a piece.
    single = []
    for i, one in enumerate(kept):
        inner = [k[0] for k in kept[i + 1:] if (k[0] & one[0]).sum() > .88 * k[3] and k[3] < .7 * one[3]]
        if len(inner) >= 2 and (np.any(inner, 0) & one[0]).sum() > .8 * one[3]:
            continue
        single.append(one)
    return single


def full(eyes, one):
    """The same outline at full size."""
    masks, _ = eyes.ask([one[4]], [1])
    seen = (masks[one[5]] > 0).astype(np.uint8)
    # Loose specks and pinholes are not part of a piece.
    count, names, stats, _ = cv2.connectedComponentsWithStats(seen)
    if count > 1:
        seen = (names == 1 + int(np.argmax(stats[1:, 4]))).astype(np.uint8)
    line, _ = cv2.findContours(seen, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_NONE)
    return cv2.fillPoly(np.zeros_like(seen), line, 1) > 0


def numbered(picture, masks):
    """The photograph at twice its size with every outline and its number."""
    big = cv2.resize(picture, None, fx=1.6, fy=1.6, interpolation=cv2.INTER_CUBIC)
    colours = cv2.cvtColor(np.uint8([[(i * 47 % 180, 230, 255) for i in range(max(len(masks), 1))]]), cv2.COLOR_HSV2BGR)[0]
    for mask, tone in zip(masks, colours.tolist()):
        line, _ = cv2.findContours(cv2.resize(mask.astype(np.uint8), None, fx=1.6, fy=1.6), cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_NONE)
        cv2.drawContours(big, line, -1, tone, 2, cv2.LINE_AA)
    for i, (mask, tone) in enumerate(zip(masks, colours.tolist())):
        # The number stands where the piece is widest and no smaller piece lies on it.
        own = mask & ~np.any([m for m in masks[i + 1:]] or [np.zeros_like(mask)], 0)
        deep = cv2.distanceTransform((own if own.any() else mask).astype(np.uint8), cv2.DIST_L2, 3)
        y, x = np.unravel_index(deep.argmax(), deep.shape)
        spot = (int(x * 1.6) - 8 * len(str(i)), int(y * 1.6) + 8)
        cv2.putText(big, str(i), spot, cv2.FONT_HERSHEY_SIMPLEX, .72, (0, 0, 0), 5, cv2.LINE_AA)
        cv2.putText(big, str(i), spot, cv2.FONT_HERSHEY_SIMPLEX, .72, tone, 2, cv2.LINE_AA)
    return big


def look(eyes, picture, within, folder):
    masks = [full(eyes, one) for one in found(eyes, within)]
    masks = [mask for mask in masks if mask.any()]
    np.savez_compressed(folder / "parts.npz", parts=np.packbits(np.array(masks, bool).reshape(len(masks), -1), 1))
    cv2.imwrite(str(folder / "parts.jpg"), numbered(picture, masks), [1, 88])
    return masks


def load(folder):
    packed = np.load(folder / "parts.npz")["parts"]
    return np.unpackbits(packed, 1).reshape(-1, SIZE, SIZE) > 0
