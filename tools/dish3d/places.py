"""places.py <dish> [keep]: keeps the numbers on parts.jpg the same on every computer.

The outline model can answer a little differently on another processor, and then a number in a bodies file
would mean another piece. plans/<dish>.json therefore keeps where each numbered part lies. After measuring,
every part gets its own number back. A part that a bodies file uses is kept with its whole outline (`keep`), and is
drawn from it where it was not found again.
"""
import sys

import cv2
import numpy as np

from here import HOME, WORK, outlines, read, used, write

import parts  # noqa: E402  (of tools/plated)


def place(mask):
    """Left, top, right and low edge, and the area, in pixels of the crop."""
    if not mask.any():
        return [0, 0, 0, 0, 0]
    rows, columns = np.flatnonzero(mask.any(1)), np.flatnonzero(mask.any(0))
    return [int(v) for v in (columns[0], rows[0], columns[-1], rows[-1], mask.sum())]


def lines(mask):
    """The outline of a part and of its holes, each as x, y, x, y and so on, to a pixel."""
    found, _ = cv2.findContours(mask.astype(np.uint8), cv2.RETR_CCOMP, cv2.CHAIN_APPROX_NONE)
    return [cv2.approxPolyDP(one, .9, True).ravel().tolist() for one in found if len(one) > 5]


def filled(lines, shape):
    return cv2.fillPoly(np.zeros(shape, np.uint8), [np.array(one, np.int32).reshape(-1, 2) for one in lines], 1) > 0


def far(a, b):
    """How unlike two parts lie, as a share of their size. Under .1 they are the same piece."""
    size = max(np.sqrt(a[4]), np.sqrt(b[4]), 8)
    return max(np.abs(np.subtract(a[:4], b[:4])).max() / size, abs(a[4] - b[4]) / max(a[4], b[4], 1) / 2)


def main(dish):
    file, folder = HOME / f"plans/{dish}.json", WORK / "seen" / dish
    plan, masks = read(file), outlines(dish)
    now = [place(mask) for mask in masks]
    kept, way = plan.get("parts"), read(WORK / f"keys/{dish}.next")[:12]
    if kept is None or plan.get("measured") != way:
        # A new dish, a new photograph, or a rim that was put right: the numbers begin anew.
        write(file, {k: v for k, v in plan.items() if k not in ("parts", "measured", "outlines")} | {"measured": way, "parts": now})
        if kept is not None and used(dish):
            print(f"CHECK {dish}: the rim or the photograph is another one now, so every part has a new number")
        return
    pairs = sorted((far(a, b), i, j) for i, a in enumerate(kept) for j, b in enumerate(now) if a[4])
    given, taken = {}, set()
    for away, i, j in pairs:
        if away < .18 and i not in given and j not in taken:
            given[i] = j
            taken.add(j)
    if all(given.get(i) == i for i in range(len(kept)) if kept[i][4]) and len(now) == len(kept):
        return
    drawn = {int(n): filled(lines, masks[0].shape) for n, lines in plan.get("outlines", {}).items()}
    nothing = np.zeros_like(masks[0])
    order = [masks[given[i]] if i in given else drawn.get(i, nothing) for i in range(len(kept))]
    order += [mask for j, mask in enumerate(masks) if j not in taken]
    np.savez_compressed(folder / "parts.npz", parts=np.packbits(np.array(order, bool).reshape(len(order), -1), 1))
    cv2.imwrite(str(folder / "parts.jpg"), parts.numbered(cv2.imread(str(folder / "crop.png")), order), [1, 88])
    lost = [i for i, a in enumerate(kept) if a[4] and i not in given]
    print(f"places: {len(given)} of {sum(a[4] > 0 for a in kept)} numbered parts found again, {len(now) - len(taken)} new")
    if again := [n for n in used(dish) if n in lost and n in drawn]:
        print(f"places: drawn from the outline that was kept: {again}")
    if gone := [n for n in used(dish) if n in lost and n not in drawn]:
        print(f"CHECK {dish}: these parts are in the bodies file and were not found again; draw them: {gone}")


def keep(dish):
    """Writes the outline of each part that the bodies file uses into the plan, and forgets the others."""
    file, masks = HOME / f"plans/{dish}.json", outlines(dish)
    plan = read(file)
    had = plan.get("outlines", {})
    new = {str(n): had.get(str(n)) or lines(masks[n]) for n in used(dish) if n < len(masks) and masks[n].any()}
    if new != had:
        write(file, {k: v for k, v in plan.items() if k != "outlines"} | {"outlines": new})


if __name__ == "__main__":
    (keep if "keep" in sys.argv else main)(sys.argv[1])
