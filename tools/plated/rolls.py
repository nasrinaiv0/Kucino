"""Soft rolls on a tray of their own beside the dish, seen in a closer look at the photograph."""
import cv2
import numpy as np

import skin
import solid
from marks import grown
from over import brushed, far_in, pictures, raised
from skewers import Near, chunk
from wrap import sheets

SIZE = skin.SIZE
AROUND = 4.4    # a roll is tall: its skin goes on this far past its top


def corners(quad, round_, count=14):
    """A four-cornered line with round corners, evenly spaced, in the units of `quad`."""
    line = []
    for i, here in enumerate(quad):
        before, after = (quad[i - 1] - here), (quad[(i + 1) % 4] - here)
        before, after = before / np.linalg.norm(before), after / np.linalg.norm(after)
        half = np.arccos(np.clip(before @ after, -1, 1)) / 2
        way = (before + after) / np.linalg.norm(before + after)
        middle = here + way * round_ / np.sin(half)
        a, b = here + before * round_ / np.tan(half) - middle, here + after * round_ / np.tan(half) - middle
        first, last = np.arctan2(a[1], a[0]), np.arctan2(b[1], b[0])
        turn = (last - first + np.pi) % (2 * np.pi) - np.pi
        angles = first + turn * np.linspace(0, 1, count)
        line.append(middle + round_ * np.column_stack((np.cos(angles), np.sin(angles))))
    return np.vstack(line)


def rings(line, section):
    """Copies of a closed line, moved inward by the first number of each step and raised to the second."""
    way = np.roll(line, -1, 0) - np.roll(line, 1, 0)
    way /= np.linalg.norm(way, axis=1)[:, None]
    into = np.column_stack((-way[:, 1], way[:, 0]))
    if ((line.mean(0) - line) * into).sum() < 0:
        into = -into
    return np.stack([np.column_stack((line + into * d, np.full(len(line), z))) for d, z in section])


def tray(one, picture, near, bread):
    """A pressed steel tray. Where the photograph ends, its other half serves, turned half round."""
    quad = near.place((np.array(one["tray"], float) - one["circle"][:2]) * SIZE / 2 / one["circle"][2] + SIZE / 2)
    tall, wall, bead = one["tall"], one["wall"], .13
    # The steel on a picture of its own, laid straight. What is past the edge of the photograph or under
    # the bread is found on the far side, and what neither side shows goes on from what lies round it.
    y, x = np.mgrid[:SIZE, :SIZE].astype(np.float32)
    at = one["circle"][:2] + (np.stack((x, y), -1) - SIZE / 2) * one["circle"][2] / (SIZE / 2)
    seen = ((at > 3) & (at < one["ends"] - 3)).all(-1) & ~grown(bread, 12)
    spots = near.spot(quad).astype(np.float32)
    high, wide = np.linalg.norm(spots[0] - spots[1]), np.linalg.norm(spots[1] - spots[2])
    k = (SIZE - 24) / max(high, wide)
    high, wide = high * k, wide * k
    flat = cv2.getPerspectiveTransform(spots, np.float32(((0, high), (0, 0), (wide, 0), (wide, high))) + 12)
    size = int(wide + 24), int(high + 24)
    first = cv2.warpPerspective(picture.astype(np.float32), flat, size)
    known = cv2.warpPerspective(seen.astype(np.float32), flat, size)
    second, far = first[::-1, ::-1], known[::-1, ::-1]
    share = skin.smooth(cv2.erode(known, np.ones((13, 13))), 3)
    share = np.where(far > .99, share, known > .99)[..., None]
    laid = np.zeros((SIZE, SIZE, 3), np.float32)
    laid[:size[1], :size[0]] = first * share + second * (1 - share)
    lost = np.zeros((SIZE, SIZE), bool)
    lost[:size[1], :size[0]] = (known < .99) & (far < .99)
    small = cv2.resize(laid, None, fx=.25, fy=.25, interpolation=cv2.INTER_AREA).clip(0, 255).astype(np.uint8)
    gap = cv2.dilate(cv2.resize(lost.astype(np.uint8), None, fx=.25, fy=.25, interpolation=cv2.INTER_NEAREST), np.ones((5, 5)))
    share = skin.smooth(grown(lost, 4).astype(float), 3)[..., None]
    guess = skin.smooth(cv2.inpaint(small, gap, 5, cv2.INPAINT_TELEA).astype(np.float32), 9)
    whole = laid * (1 - share) + cv2.resize(guess, (SIZE, SIZE), interpolation=cv2.INTER_CUBIC) * share

    def on(places):
        return cv2.perspectiveTransform(near.spot(places)[None].astype(np.float64), flat.astype(np.float64))[0]
    line = corners(quad, one["round"])
    section = [(-.02, tall - .1), (.02, tall - .02), (bead * .7, tall + .03), (bead * 1.5, tall - .02), (bead * 1.9, tall - .12),
               *((bead * 2 + (wall - bead * 2) * s, .12 + (tall - .24) * (1 - s ** 1.2)) for s in (.25, .5, .72)),
               (wall + .05, .34), (wall + .22, .19), (wall + .5, .12)]
    shell = rings(line, section)
    points = np.vstack((shell.reshape(-1, 3), (*line.mean(0), .12)))
    spots = on(np.vstack((rings(line, [(max(d, .06), 0) for d, _ in section]).reshape(-1, 3)[:, :2], line.mean(0))))
    count, sides = shell.shape[:2]
    faces = strip(count, sides)
    last = np.arange((count - 1) * sides, count * sides)
    faces = np.vstack((faces, np.stack((last, np.roll(last, -1), np.full(sides, count * sides)), -1)))
    faces = upward(points, faces)
    outer = rings(line, [(-.02, tall - .1), (.05, tall - .3), *((wall * .85 * s, tall * (1 - s)) for s in (.35, .7, .95)),
                         (wall * .9 + .15, 0), (wall + .5, 0)])
    below = np.vstack((outer.reshape(-1, 3), (*line.mean(0), .03)))
    last = np.arange((len(outer) - 1) * sides, len(outer) * sides)
    under = np.vstack((strip(len(outer), sides), np.stack((last, np.roll(last, -1), np.full(sides, len(outer) * sides)), -1)))
    under = upward(below, under)[:, ::-1]
    # Outside it wears the plain steel of its rim.
    plain = SIZE / 2 + np.column_stack((below[:, 0] * 9, below[:, 1] * 9 + below[:, 2] * 40)) * .2
    return whole, solid.surface(points, faces, spots), solid.surface(below, under, plain)


def strip(count, sides):
    index = np.arange(count * sides).reshape(count, sides)
    a, b, p, q = index[:-1], np.roll(index[:-1], -1, 1), np.roll(index[1:], -1, 1), index[1:]
    return np.vstack((np.stack((a, b, p), -1).reshape(-1, 3), np.stack((a, p, q), -1).reshape(-1, 3)))


def upward(points, faces):
    return faces if solid.normals(points, faces)[-1, 2] > 0 else faces[:, ::-1]


def crumb(loaf):
    """White crumb that lay in shade in the photograph is as light as the rest. The studio brings the shade."""
    light = skin.level(loaf)
    wide = skin.smooth(light, 12)
    pale = np.clip((.42 - np.ptp(loaf, axis=2) / np.maximum(loaf.max(2), 1)) / .2, 0, 1)
    lift = 1 + (np.clip(.74 / (wide + .04), 1, 1.7) - 1) * skin.smooth(pale, 4)
    return (loaf * lift[..., None]).clip(0, 255)


def buns(dish, plan, closer):
    """The tray, then each roll: a tall soft block with round shoulders that keeps its measured dents."""
    one = plan["over"]["near"]["buns"]
    picture, high, marks = closer["buns"]
    near = Near(plan, one["circle"])
    bread = np.any(list(marks.values()), axis=0)
    whole, inside, outside = tray(one, picture, near, bread)
    loaf = crumb(skin.unlit(picture, bread, .35, .3))
    fine = raised(high, bread, .5, near) * skin.smooth(grown(bread, -3).astype(float), 3)
    steel = raised(skin.level(whole.astype(float)), bread | ~bread, .2, near) * .3
    dish.add("vessel_tray", "Glazed tray", inside, pictures(whole, steel, np.full((SIZE, SIZE), .27), .9), .6, .7)
    dish.add("vessel_tray", "Glazed tray outside", outside, (brushed(one["steel"])[..., ::-1], None, None), ao=.7, rough=.3)
    # The sides of the rolls go on as crust or crumb, without herbs and without what the pan browned.
    red, green, blue = np.moveaxis(loaf, 2, 0)
    toasted = grown((green > red * .98) & (blue < green * .8), 5) | (skin.smooth(skin.level(loaf), 3) < .55)
    # Crumb at the edge that lay in deep shade is left to the new skin as well.
    light = skin.level(loaf)
    pale = np.ptp(loaf, axis=2) < .5 * loaf.max(2)
    shaded = grown((skin.smooth(light, 3) < .6) & pale & (far_in(bread, near) < 1.), 4)
    colour, relief, ways = sheets(loaf, fine, [(mask, mask & ~shaded, "bun") for mask in marks.values()], near.cm, AROUND, toasted)
    maps = pictures(colour, relief * 1.8, .5 - .1 * skin.level(colour), .9)
    for mask, sheet in zip(marks.values(), ways):
        dents = raised(high, mask, 2.6, near) * one["dents"] + skin.smooth(fine, 1.5) * .05
        dish.add("food_buns", "Pictured buns",
                 chunk(mask, .12 + one["half"], one["half"], near, gap=.25, edge=one["shoulder"], power=2.1, crown=.16,
                       bumps=dents * mask, seat=.5, sheet=sheet, around=AROUND), maps)
