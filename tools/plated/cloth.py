"""The skin of threads, noodles and shreds, taken from the close photograph.

A thread is too thin for its place on the photograph from above to show what it is made of. One straight stretch of it on
the close photograph is laid flat and evened, and every thread wears it, lengthwise to and fro, so that no seam shows."""
import cv2
import numpy as np

BAND = .1                   # The share of the sheet's height that holds the skins.
MARGIN = 5


def of(body):
    """Which skin a body wears, or nothing."""
    return repr(body.one["cloth"]) if body.one.get("cloth") and "cloth" in body.more else None


def swatch(one, seen, wide, high):
    """`corners` on the close photograph (1600 wide): along the thread first, then across it. Its own light is evened."""
    near = cv2.imread(str(seen / "near.jpg")).astype(np.float32)
    near = cv2.resize(near, (1600, round(near.shape[0] * 1600 / near.shape[1])), interpolation=cv2.INTER_AREA)
    to = np.array(((0, 0), (wide, 0), (wide, high), (0, high)), np.float32)
    flat = cv2.warpPerspective(near, cv2.getPerspectiveTransform(np.array(one["corners"], np.float32), to), (wide, high), flags=cv2.INTER_CUBIC, borderMode=cv2.BORDER_REPLICATE)
    calm = cv2.GaussianBlur(flat, (0, 0), high * one.get("even", .12))
    flat = 1 + (flat / np.maximum(calm, 12) - 1) * one.get("strong", 1.)
    if one.get("grey"):         # Only light and dark, for a food of one colour.
        flat = np.repeat(flat.mean(2, keepdims=True), 3, 2)
    return (flat * 215).clip(0, 255)


def lies(line, sides, step, long, pick):
    """The place on the skin of every corner of a tube: `long` centimetres along it, then back again."""
    turn = max(2, round(long / step))
    i = np.arange(len(line)) + pick.integers(0, 2 * turn)
    a = np.abs(i % (2 * turn) - turn) / turn
    v = 1 - np.abs(2 * np.arange(sides) / sides - 1)
    ring = np.stack(np.broadcast_arrays(a[:, None], v[None]), -1).reshape(-1, 2)
    return np.vstack((ring, (a[0], .5), (a[-1], .5)))


def placed(every, size, seen):
    """Lays the skins side by side: the picture of the band, and for each skin where it lies, in pixels of the band."""
    kinds = {of(b): b.one["cloth"] for b in every if of(b)}
    if not kinds:
        return None, {}
    high, wide = int(size * BAND), size // len(kinds)
    band, where = np.full((high, size, 3), 215., np.float32), {}
    for k, (name, one) in enumerate(kinds.items()):
        band[:, k * wide:(k + 1) * wide] = swatch(one, seen, wide, high)
        where[name] = k * wide + MARGIN, wide - 2 * MARGIN, high - 2 * MARGIN
    return band, where
