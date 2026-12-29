"""A skin for chunks of food that a photograph shows only from above.

Each chunk gets a sheet of its own: its photographed top in the middle, and round it, for the sides and
for what a neighbour covers, more of the same food. That is laid from small patches of the same photograph,
each chosen because it fits what already lies beside it. Nothing is drawn, and no picture is stretched.
"""
import cv2
import numpy as np

import skin

SIZE = skin.SIZE
FINE = 34       # dots a centimetre, as many as the photograph has
PATCH, STEP, TRIES = 22, 13, 220


def spread(sheet, known, wanted, source, starts, rng):
    """Lays patches of `source` outward from what is known until all that is wanted is covered."""
    high, wide = known.shape
    spots = [(y, x) for y in range(0, high - PATCH + 1, STEP) for x in range(0, wide - PATCH + 1, STEP)]
    spots += [(high - PATCH, x) for x in range(0, wide - PATCH + 1, STEP)] + [(y, wide - PATCH) for y in range(0, high - PATCH + 1, STEP)]
    away = cv2.distanceTransform((~known).astype(np.uint8), cv2.DIST_L2, 5) if known.any() else np.zeros(known.shape)
    for y, x in sorted(spots, key=lambda s: away[s[0] + PATCH // 2, s[1] + PATCH // 2]):
        here = np.s_[y:y + PATCH, x:x + PATCH]
        have = known[here]
        if not (wanted[here] & ~have).any():
            continue
        some = starts[rng.integers(0, len(starts), TRIES)]
        rows, columns = np.mgrid[:PATCH, :PATCH]
        patches = source[some[:, 0, None, None] + rows, some[:, 1, None, None] + columns]
        if have.any():
            gap = (patches - sheet[here])[:, have][..., :3]
            shift = gap.mean(1)
            cost = ((gap - .5 * shift[:, None]) ** 2).mean((1, 2))
            best = int(np.argmin(cost))
            patch = patches[best].copy()
            patch[..., :3] -= .6 * shift[best]
            # New over old, softly, along a narrow band where they meet.
            inner = cv2.distanceTransform(np.pad(have, 1, mode="edge").astype(np.uint8), cv2.DIST_L2, 5)[1:-1, 1:-1]
            share = np.clip(1 - inner / 5, 0, 1)[..., None]
        else:
            patch, share = patches[0], np.ones((PATCH, PATCH, 1))
        sheet[here] = sheet[here] * (1 - share) + patch * share
        known[here] = True
    return sheet


def packed(sizes):
    """A place for every sheet, in rows, on as few pictures as they need."""
    places, page, x, y, tall = [None] * len(sizes), 0, 0, 0, 0
    for i in sorted(range(len(sizes)), key=lambda i: -sizes[i][0]):
        high, wide = sizes[i]
        if x + wide > SIZE:
            x, y, tall = 0, y + tall, 0
        if y + high > SIZE:
            page, x, y, tall = page + 1, 0, 0, 0
        places[i] = page, x, y
        x, tall = x + wide, max(tall, high)
    return places, page + 1


def sheets(picture, relief, chunks, cm, around, avoid=None):
    """One picture and one relief for all `chunks`, and where a place of the crop lies on them.

    A chunk is the outline it has, the part of it that shows, and its kind of food. Its sheet goes on for
    `around` centimetres past the top. No patch is taken from what `avoid` covers, such as herbs."""
    fine = FINE
    while True:
        k, margin = fine * cm, int(around * fine) + 2
        sizes = [[int(np.ptp(i) * k) + 2 * margin + 4 for i in np.nonzero(outline)] for outline, *_ in chunks]
        if packed(sizes)[1] == 1:
            break
        fine -= 1
    small = [cv2.resize(field.astype(np.float32), None, fx=k, fy=k, interpolation=cv2.INTER_AREA) for field in (picture, relief)]
    source = np.dstack((small[0], small[1] * 40))
    rng, starts, fitted = np.random.default_rng(30), {}, []
    for outline, shown, kind in chunks:
        fitted.append([cv2.resize(m.astype(np.float32), None, fx=k, fy=k, interpolation=cv2.INTER_AREA) > .5 for m in (outline, shown)])
    if avoid is not None:
        avoid = cv2.resize(avoid.astype(np.float32), None, fx=k, fy=k, interpolation=cv2.INTER_AREA) > .1
    for kind in {kind for *_, kind in chunks}:
        whole = np.zeros(source.shape[:2], bool)
        for (_, shown), (*_, its) in zip(fitted, chunks):
            if its == kind:
                shown = shown if avoid is None else shown & ~avoid
                whole |= cv2.erode(np.pad(shown, 1).astype(np.uint8), np.ones((PATCH + 3,) * 2), anchor=(1, 1))[1:-1, 1:-1] > 0
        starts[kind] = np.argwhere(whole)
    done, sizes, corners = [], [], []
    for (outline, shown), (*_, kind) in zip(fitted, chunks):
        spots = np.argwhere(outline)
        low, high = spots.min(0) - margin, spots.max(0) + margin + 1
        place = np.pad(np.dstack((outline, shown)), ((margin,) * 2, (margin,) * 2, (0, 0)))
        cut = tuple(slice(a + margin, b + margin) for a, b in zip(low, high))
        outline, shown = place[cut].transpose(2, 0, 1)
        sheet = np.pad(source, ((margin,) * 2, (margin,) * 2, (0, 0)), mode="edge")[cut].astype(float)
        known = cv2.erode(shown.astype(np.uint8), np.ones((5, 5))) > 0
        wanted = cv2.dilate(outline.astype(np.uint8), cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (2 * margin - 1,) * 2)) > 0
        sheet = spread(np.where(known[..., None], sheet, 0), known.copy(), wanted, source, starts[kind], rng)
        done.append(sheet)
        sizes.append(sheet.shape[:2])
        corners.append(low[::-1])
    colour, tall, ways = np.zeros((SIZE, SIZE, 3)), np.zeros((SIZE, SIZE)), []
    for sheet, (_, x, y), corner in zip(done, packed(sizes)[0], corners):
        here = np.s_[y:y + sheet.shape[0], x:x + sheet.shape[1]]
        colour[here], tall[here] = sheet[..., :3], sheet[..., 3] / 40
        ways.append(lambda spots, corner=corner, x=x, y=y: (spots + .5) * k - .5 - corner + (x, y))
    return colour.clip(0, 255), tall, ways
