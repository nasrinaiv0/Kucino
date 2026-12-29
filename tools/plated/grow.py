"""Continues the skin of a piece past its edge in the photograph, for the sides nobody photographed.

Nothing new is drawn. The new skin is quilted from small squares of the piece's own picture, each
chosen because it agrees with what already lies beside it (after Efros and Freeman, 2001).
"""
import cv2
import numpy as np
from scipy.ndimage import distance_transform_edt

SEAM = 5        # how softly one square runs into the next, in pixels
TRIED = 420     # squares looked at for each place


def ahead(picture, known, reach):
    """The broad colours of the picture, carried on into what is not known."""
    share = cv2.GaussianBlur(known.astype(np.float32), (0, 0), reach)[..., None]
    wide = cv2.GaussianBlur((picture * known[..., None]).astype(np.float32), (0, 0), reach) / np.maximum(share, 1e-6)
    row, column = distance_transform_edt(share[..., 0] < .03, return_indices=True)[1]
    return cv2.GaussianBlur(wide[row, column], (0, 0), reach / 2).astype(float)


def lit(picture, known, least=.55):
    """The part of a picture that is not in the dark: shade belongs to the light, not to the skin."""
    light = cv2.GaussianBlur((picture @ np.array((.114, .587, .299))).astype(np.float32), (0, 0), 3)
    return known & (light > least * np.median(light[known])) if known.any() else known


def grow(picture, known, wanted, seed=0, block=26, good=None, level=0.):
    """`picture` where `known`, and its own texture, taken from where it is `good`, in the rest of `wanted`.

    With `level`, a picture made of layers keeps them: a square costs more the further up or down it came from."""
    rng = np.random.default_rng(seed)
    margin = block
    room = np.pad(known if good is None else known & good, margin)
    rows, columns = room.shape
    done = np.pad(picture.astype(float), ((margin, margin), (margin, margin), (0, 0)), mode="edge")
    have = np.pad(known, margin)
    need = np.pad(wanted, margin) & ~have
    while block > 8:
        whole = cv2.erode(room.astype(np.uint8), np.ones((block, block)), anchor=(0, 0), borderValue=0) > 0
        source = np.argwhere(whole[:rows - block, :columns - block])
        if len(source) > 60:
            break
        block -= 4
    if not len(source) or not need.any():
        return picture.astype(float)
    broad = ahead(done, room, 9)
    fine = np.dstack([cv2.GaussianBlur(done[..., i], (0, 0), 5) for i in range(3)])
    step, half = int(block * .56), block // 2
    away = distance_transform_edt(~have)
    used = np.zeros(room.shape, np.float32)
    places = [(r, c) for r in range(0, rows - block, step) for c in range(0, columns - block, step)
              if need[r:r + block, c:c + block].any()]
    thin = np.arange(0, block, 2)    # every other spot is enough to compare by
    # From the edge outward, so every square has something to agree with.
    for r, c in sorted(places, key=lambda at: away[at[0] + half, at[1] + half]):
        # A little off the grid, or the squares would show as a weave.
        r, c = (int(n.clip(0, most - block)) for n, most in zip((r, c) + rng.integers(-3, 4, 2), (rows, columns)))
        spot = np.s_[r:r + block, c:c + block]
        there = have[spot]
        if not (need[spot] & ~there).any():
            continue
        tried = source[rng.choice(len(source), min(TRIED, len(source)), replace=False)]
        index = tried[:, 0, None, None] + thin[:, None], tried[:, 1, None, None] + thin
        few = there[::2, ::2]
        beside = ((done[index][:, few] - done[spot][::2, ::2][few]) ** 2).sum(-1).mean(1) if few.any() else 0
        tone = ((fine[index] - broad[spot][::2, ::2]) ** 2).sum(-1).mean((1, 2))
        # A square that was just used costs more, so nothing repeats.
        cost = (beside + 1.4 * tone + level * (tried[:, 0] - r) ** 2) * (1 + used[tuple(tried.T)])
        pick = np.argmin(cost)
        best = done[tried[pick][0]:, tried[pick][1]:][:block, :block]
        near = tuple(slice(max(n - half, 0), n + half) for n in tried[pick])
        used[near] += .7
        inside = distance_transform_edt(np.pad(there, 1, mode="edge"))[1:-1, 1:-1]
        share = np.clip(1 - inside / SEAM, 0, 1)[..., None]
        done[spot] = done[spot] * (1 - share) + best * share
        have[spot] = True
    return done[margin:-margin, margin:-margin].clip(0, 255)
