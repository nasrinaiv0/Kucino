"""More of a surface than a photograph shows, sewn from patches of what it does show.

Each new patch is cut from the photograph where it fits best to what already lies beside it, and is
sewn along the line where the two differ least. Nothing is painted: every spot was photographed.
"""
import cv2
import numpy as np


def seam(gap):
    """The cheapest way down through a strip of differences: False left of it, True from it on."""
    cost = gap.astype(np.float64)
    for row in range(1, len(cost)):
        cost[row] += cv2.erode(cost[row - 1][None], np.ones((1, 3))).ravel()
    keep = np.zeros(gap.shape, bool)
    at = int(cost[-1].argmin())
    for row in range(len(cost) - 1, -1, -1):
        low = max(0, at - 1) if row < len(cost) - 1 else 0
        high = at + 2 if row < len(cost) - 1 else gap.shape[1]
        at = low + int(cost[row, low:high].argmin())
        keep[row, at:] = True
    return keep


def sew(sources, height, width, patch=36, lap=12, seed=1, tries=700):
    """A sheet of `height` by `width`. `sources` are (picture, mask of what may be cut from) pairs."""
    pick = np.random.default_rng(seed)
    cuts, home = [], []
    for one, (picture, mask) in enumerate(sources):
        whole = cv2.erode(mask.astype(np.uint8), np.ones((patch, patch)), anchor=(0, 0), borderValue=0)
        rows, columns = np.nonzero(whole[:max(0, picture.shape[0] - patch), :max(0, picture.shape[1] - patch)])
        some = pick.permutation(len(rows))[:tries]
        cuts += [picture[y:y + patch, x:x + patch] for y, x in zip(rows[some], columns[some])]
        home += [(one * 1e4, y, x) for y, x in zip(rows[some], columns[some])]
    if not cuts:
        raise ValueError("No patch fits inside the masks")
    cuts = np.stack(cuts).astype(np.float32)
    home, used = np.array(home), np.zeros(len(cuts))
    step = patch - lap
    sheet = np.zeros((height + patch, width + patch, 3), np.float32)
    for top in range(0, height, step):
        for left in range(0, width, step):
            here = sheet[top:top + patch, left:left + patch]
            cost = np.zeros(len(cuts))
            if left:
                cost += ((cuts[:, :, :lap] - here[:, :lap]) ** 2).mean((1, 2, 3))
            if top:
                cost += ((cuts[:, :lap] - here[:lap]) ** 2).mean((1, 2, 3))
            # What was cut from the same place before is less welcome, or one patch would fill the sheet.
            best = pick.choice(np.argsort(cost + used * 900)[:4])
            used += np.exp(-((home - home[best]) ** 2).sum(1) / (patch / 2) ** 2)
            best = cuts[best]
            keep = np.ones((patch, patch), bool)
            if left:
                keep[:, :lap] &= seam(((best[:, :lap] - here[:, :lap]) ** 2).sum(2))
            if top:
                keep[:lap] &= seam(((best[:lap] - here[:lap]) ** 2).sum(2).T).T
            soft = cv2.GaussianBlur(keep.astype(np.float32), (0, 0), 1)[..., None] if left or top else 1.
            sheet[top:top + patch, left:left + patch] = here + (best - here) * soft
    return sheet[:height, :width].astype(float)


def matched(picture, mask, like, share=1.):
    """The picture in the light of another: its mean and its spread of colour, in Lab, brought to `like`."""
    lab = cv2.cvtColor(picture.astype(np.float32) / 255, cv2.COLOR_BGR2LAB)
    goal = cv2.cvtColor(like.reshape(-1, 1, 3).astype(np.float32) / 255, cv2.COLOR_BGR2LAB).reshape(-1, 3)
    own = lab[mask]
    moved = (lab - own.mean(0)) * (goal.std(0) / np.maximum(own.std(0), 1e-3)) ** .8 + goal.mean(0)
    done = cv2.cvtColor((lab + (moved - lab) * share).astype(np.float32), cv2.COLOR_LAB2BGR)
    return (done * 255).clip(0, 255)
