"""places.py <dish>: keeps the numbers on parts.jpg the same on every computer.

The outline model can answer a little differently on another processor, and then a number in a bodies file
would mean another piece. plans/<dish>.json therefore keeps where each numbered part lies. After measuring,
every part gets its own number back. What cannot be found again is named in a line that begins with CHECK.
"""
import sys

import cv2
import numpy as np

from here import HOME, WORK, numbers, outlines, read, write

import parts  # noqa: E402  (of tools/plated)


def place(mask):
    """Left, top, right and low edge, and the area, in pixels of the crop."""
    if not mask.any():
        return [0, 0, 0, 0, 0]
    rows, columns = np.flatnonzero(mask.any(1)), np.flatnonzero(mask.any(0))
    return [int(v) for v in (columns[0], rows[0], columns[-1], rows[-1], mask.sum())]


def far(a, b):
    """How unlike two parts lie, as a share of their size. Under .1 they are the same piece."""
    size = max(np.sqrt(a[4]), np.sqrt(b[4]), 8)
    return max(np.abs(np.subtract(a[:4], b[:4])).max() / size, abs(a[4] - b[4]) / max(a[4], b[4], 1) / 2)


def main(dish):
    file, folder = HOME / f"plans/{dish}.json", WORK / "seen" / dish
    plan, masks = read(file), outlines(dish)
    now = [place(mask) for mask in masks]
    used = {n for one in read(HOME / f"bodies/{dish}.json", {}).get("bodies", []) for n in numbers(one.get("where", []))}
    kept, way = plan.get("parts"), read(WORK / f"keys/{dish}.next")[:12]
    if kept is None or plan.get("measured") != way:
        # A new dish, a new photograph, or a rim that was put right: the numbers begin anew.
        write(file, {k: v for k, v in plan.items() if k not in ("parts", "measured")} | {"measured": way, "parts": now})
        if kept is not None and used:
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
    order = [masks[given[i]] if i in given else np.zeros_like(masks[0]) for i in range(len(kept))]
    order += [mask for j, mask in enumerate(masks) if j not in taken]
    np.savez_compressed(folder / "parts.npz", parts=np.packbits(np.array(order, bool).reshape(len(order), -1), 1))
    cv2.imwrite(str(folder / "parts.jpg"), parts.numbered(cv2.imread(str(folder / "crop.png")), order), [1, 88])
    lost = [i for i, a in enumerate(kept) if a[4] and i not in given]
    print(f"places: {len(given)} of {sum(a[4] > 0 for a in kept)} numbered parts found again, {len(now) - len(taken)} new")
    if used & set(lost):
        print(f"CHECK {dish}: these parts are in the bodies file and were not found again; draw them: {sorted(used & set(lost))}")


main(sys.argv[1])
