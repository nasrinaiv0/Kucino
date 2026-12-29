"""Cold noodles on a bamboo mat in a lacquered frame (zaru soba), one layer on the other.

The frame has two long rails with tapered ears and stands on two bars. The mat is made of real
slats with dark gaps. The noodles are one closed solid with the holes of their loops, and every
strip of seaweed that can be seen is a strip of its own that lies over the ones below it.
"""
import bpy
import cv2
import numpy as np

import laid
import skin
import solid
from model import Material

SIZE = solid.SIZE
soft = laid.soft
# Black lacquer: what the red of the picture is multiplied with on every side it does not show.
BLACK = np.array((38., 100., 118.))


def drawn(shapes):
    """The area within outlines given in pixels of the crop. A second outline inside one is a hole."""
    area = np.zeros((SIZE, SIZE), np.uint8)
    cv2.fillPoly(area, [np.array(one, np.int32) for one in shapes], 1)
    return area > 0


def bar(x0, x1, y0, y1):
    return [[x0, y0], [x1, y0], [x1, y1], [x0, y1]]


def frame(plan, frame, add):
    """Four rails of lacquer, red above and black on their sides, on two bars. All in one piece."""
    parts, high, mat = plan["frame"], plan["high"], plan["mat"]
    left, right, top, foot = parts["ears"]
    x, y = np.mgrid[:SIZE, :SIZE][::-1]
    x = (x - SIZE / 2) * frame.cm
    area = drawn([parts["outline"]]) & ~drawn([bar(*parts["hole"])])
    # The ears of the long rails get thinner toward their ends, on the underside.
    past = np.clip((np.abs(x) - parts["taper"][0]) / parts["taper"][1], 0, 1)
    under = plan["stand"] + parts["taper"][2] * past
    points, faces, spots = laid.shell(laid.outlines(area, frame, .5, 1.1), np.full((SIZE, SIZE), high), under, frame,
                                      .9, .09, rows=2, rim=.12)
    # Red on top, worn to black where the edge turns over.
    share = np.clip((high - .04 - points[:, 2]) / .1, 0, 1)[:, None]
    add("vessel", "Glazed red lacquer", solid.surface(points, faces, spots, 255 * (1 - share) + BLACK * share))
    black = Material(.24, None, 1., 1., .8)

    def block(outline, top, under, fillet=.08):
        ring = laid.outlines(drawn([outline]), frame, .5, 1.)
        flat = np.full((SIZE, SIZE), top)
        points, faces, spots = laid.shell(ring, flat, 0 * flat + under, frame, .9, fillet, rows=1)
        add("vessel", "Glazed black lacquer", solid.surface(points, faces, spots * 0, np.full((len(points), 3), (17., 13., 13.))), black)

    for x0, x1 in parts["bars"]:
        block(bar(x0, x1, top, foot), plan["stand"] + .35, 0)
    a, b, c, d = parts["hole"]
    # What the mat lies on, and what shows between its slats.
    block(bar(a - 8, b + 8, c - 8, d + 8), mat - .24, plan["stand"] + .1, .02)
    k = parts["block"]
    for i, j, u, v in ((a, c, 1, 1), (b, c, -1, 1), (b, d, -1, -1), (a, d, 1, -1)):
        block([[i - 4 * u, j - 4 * v], [i + k * u, j - 4 * v], [i - 4 * u, j + k * v]], mat + .3, mat - .3, .05)
    return np.where(drawn([bar(a, b, c, d)]), mat, np.where(area, high, 0))


def slats(light):
    """Where each slat of the mat begins and ends, from how light every row of the picture is."""
    open_ = light > .5 * np.percentile(light, 70)
    edges = np.flatnonzero(np.diff(np.concatenate(([0], open_.astype(int), [0]))))
    return [(a, b) for a, b in edges.reshape(-1, 2) if b - a > 6]


def mended(picture, known, x0, x1):
    """The mat without what lies on it. A slat runs straight across, so each row goes on as it was."""
    done = picture.astype(float).copy()
    for row in np.flatnonzero(known[:, x0:x1].any(1)):
        at = x0 + np.flatnonzero(known[row, x0:x1])
        lost = x0 + np.flatnonzero(~known[row, x0:x1])
        if not len(lost):
            continue
        near = at[np.clip(np.searchsorted(at, lost), 0, len(at) - 1)]
        back = at[np.clip(np.searchsorted(at, lost) - 1, 0, len(at) - 1)]
        close = np.where(np.abs(near - lost) < np.abs(lost - back), near, back)
        # Folded back at the nearest edge. Where the fold meets food again, it goes on along what is known.
        fold = np.clip(2 * close - lost, x0, x1 - 1)
        far = ~known[row, fold]
        fold[far] = at[(lost[far] * 7919) % len(at)] if len(at) < 40 else at[np.abs(lost[far] - x0) % len(at)]
        tone = np.median(picture[row, at], axis=0)
        reach = np.clip(np.abs(lost - close) / 60, 0, 1)[:, None]
        done[row, lost] = picture[row, fold] * (1 - reach) + (tone * .7 + picture[row, fold] * .3) * reach
    return done


def seaweed(table, whole=False):
    """The area of the strips in the picture. The thick middle, where no gap shows food, only counts as `whole`."""
    one = next(one for one in table.plan["pieces"] if one.get("kind") == "strips")
    area = np.zeros((SIZE, SIZE), np.uint8)
    for a, b, c, d in one["lines"]:
        cv2.line(area, (a, b), (c, d), 1, round(one["wide"] / table.frame.cm) + 3)
    middle = drawn([one["middle"]])
    return (area > 0) | middle if whole else (area > 0) & ~middle


def heaped(mask):
    """The whole ground a heap covers, its loops and gaps included."""
    whole = cv2.morphologyEx(mask.astype(np.uint8), cv2.MORPH_CLOSE, np.ones((61, 61)))
    lines, _ = cv2.findContours(whole, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_NONE)
    return cv2.fillPoly(whole, lines, 1)


def mat(table, one, mask):
    """Slats of split bamboo, each a little rounded, with the cords that tie them."""
    at, high = table.frame, table.plan["mat"]
    x0, x1, y0, y1 = one["area"]
    loops = [loop for piece in table.plan["pieces"] for loop in piece.get("loops", [])]
    food = (heaped(np.any(table.masks, axis=0)) > 0) & ~drawn(loops)
    known = ~cv2.dilate(food.astype(np.uint8), np.ones((11, 11))).astype(bool)
    picture = mended(table.photo, known, x0, x1)
    rows = np.median(skin.level(picture)[:, x0 + 4:x1 - 4], axis=1)
    wood = cv2.GaussianBlur(picture, (0, 0), .6)
    bumps = skin.grain(np.zeros((SIZE, SIZE)), picture, 0, .7)
    look = Material(.62, (skin.crisp(wood)[..., ::-1], bumps, None), .8, 1., .8)
    across = np.unique(np.concatenate([np.linspace(x0, x1, 30)] + [np.array((-8, -4, 0, 4, 8)) + c for c in one["cords"]]))
    share = np.array((0, 0, .12, .32, .68, .88, 1, 1))
    lift = np.array((-.16, -.05, -.012, 0, 0, -.012, -.05, -.16))
    for n, (a, b) in enumerate(slats(rows[y0:y1])):
        a, b = a + y0 - .6, b + y0 - .4
        cut = one["cut"] * (n in (0, len(slats(rows[y0:y1])) - 1))
        lines = a + (b - a) * share
        # The first and last slat have their corners cut off to make room for the blocks.
        deep = np.clip(cut - (lines - y0 if n == 0 else y1 - lines), 0, None) if cut else 0 * lines
        grid = np.stack([np.stack((np.clip(across, x0 + d, x1 - d), np.full(len(across), y)), -1) for y, d in zip(lines, deep)])
        cord = sum(np.clip(1 - ((across - c) / 7) ** 2, 0, 1) ** .5 for c in one["cords"])
        tilt = table.rng.normal(0, .012)
        z = high + lift[:, None] + tilt + .07 * cord[None] * (lift > -.02)[:, None]
        points = np.dstack((at.place(grid), z)).reshape(-1, 3)
        inner = np.clip(grid[..., 1], a + 2.2, b - 2.2)
        spots = np.dstack((np.clip(grid[..., 0], x0 + 3, x1 - 3), inner)).reshape(-1, 2)
        index = np.arange(len(points)).reshape(grid.shape[:2])
        p, q, r, s = index[:-1, :-1], index[1:, :-1], index[1:, 1:], index[:-1, 1:]
        faces = np.concatenate((np.stack((p, q, r), -1).reshape(-1, 3), np.stack((p, r, s), -1).reshape(-1, 3)))
        # Between two slats the picture is black. On the wood itself it is not.
        table.add("vessel", "Bare bamboo", solid.surface(points, faces, spots), look)


def fewer(points, faces, spots, most):
    """Keeps the corners that carry the shape, like solid.lighter, and the place each has on the picture."""
    mesh = bpy.data.meshes.new("tangle")
    mesh.from_pydata(points.tolist(), [], faces.tolist())
    mesh.uv_layers.new(name="spots").data.foreach_set("uv", (spots[faces.ravel()] / SIZE).ravel())
    thing = bpy.data.objects.new("tangle", mesh)
    bpy.context.collection.objects.link(thing)
    step = thing.modifiers.new("fewer", "DECIMATE")
    step.ratio = min(1., most / len(faces))
    step.use_collapse_triangulate = True
    done = thing.evaluated_get(bpy.context.evaluated_depsgraph_get()).to_mesh()
    at = np.empty(len(done.vertices) * 3)
    done.vertices.foreach_get("co", at)
    corner = np.empty(len(done.loops), int)
    done.loops.foreach_get("vertex_index", corner)
    worn = np.empty(len(done.loops) * 2)
    done.uv_layers[0].data.foreach_get("uv", worn)
    done.calc_loop_triangles()
    tris = np.empty(len(done.loop_triangles) * 3, int)
    done.loop_triangles.foreach_get("vertices", tris)
    total = np.zeros((len(done.vertices), 2))
    np.add.at(total, corner, worn.reshape(-1, 2))
    result = at.reshape(-1, 3).copy(), tris.reshape(-1, 3), total / np.bincount(corner, minlength=len(total))[:, None] * SIZE
    bpy.data.objects.remove(thing)
    bpy.data.meshes.remove(mesh)
    return result


def tangle(table, one, mask):
    """Noodles in a loose heap: broad and low, each strand round, with the mat seen through the loops."""
    at, floor = table.frame, table.plan["mat"]
    green = seaweed(table, True)
    mask = (mask | green) & ~drawn(one["loops"])
    whole = heaped(mask)
    away = soft(cv2.distanceTransform(whole, cv2.DIST_L2, 5) * at.cm, 14)
    t = 1 - np.clip(away / one["reach"], 0, 1)
    mound = one["rise"] * (1 - t ** one.get("shape", 1.8)) + one["tuft"] * soft((green & ~seaweed(table)).astype(float), 22)
    light = skin.level(table.photo.astype(float))
    clear = mask & ~green
    shade = laid.masked(light, clear, 1.4) - laid.masked(light, clear, 13)
    seen = np.clip(shade / np.percentile(np.abs(shade[clear]), 92), -1.3, 1.1)
    fine = table.detail(clear, 15, 1.2)
    strand = np.where(clear, .55 * seen + .45 * fine, .3)
    edge = cv2.distanceTransform(mask.astype(np.uint8), cv2.DIST_L2, 5) * at.cm
    near = 1 - np.clip(edge / .22, 0, 1)
    top = floor + mound + one["thick"] * (1 - .5 * (1 - (1 - near ** 2) ** .5))
    top += one["detail"] * strand * np.clip(edge / .2, .15, 1)
    top = np.maximum(soft(np.where(mask, top, solid.spread(top, mask)), .9), floor + .16)
    top = solid.spread(top, mask, 10)
    rings = laid.outlines(mask, at, .1, 1.1)
    points, faces, spots = laid.shell(rings, top, 0 * top + floor + .01, at, one.get("gap", .075), .09, .05, rows=1, rim=.07,
                                      sheet=False)
    points, faces, spots = fewer(points, faces, spots, one.get("triangles", 70000))
    # Under a loose strip of seaweed the noodles go on. The strip itself comes later.
    colour, bumps, shine = table.maps["above"]
    hidden = seaweed(table)
    under = skin.fill(colour, cv2.dilate(hidden.astype(np.uint8), np.ones((3, 3))) > 0, mask & ~(green & ~hidden), 5)
    table.maps["noodles"] = (under, skin.grain(0 * light, under[..., ::-1].astype(float), 0, .7), shine)
    table.add(f"food_{one['name']}", f"Pictured {one['name']}", (points, faces, spots), Material(1., table.maps["noodles"], 1., 1., .8))
    table.rest(mask, top)


def strips(table, one, mask):
    """Seaweed cut in strips. Each lies stiffly over what is below it, so its ends stand free."""
    at, half = table.frame, one["wide"] / 2
    node, material = f"food_{one['name']}", f"Pictured {one['name']}"
    ground = table.ground + .02
    for x0, y0, x1, y1 in one["lines"]:
        a, b = at.place(np.array(((x0, y0), (x1, y1)), float))
        long = np.linalg.norm(b - a)
        way = (b - a) / long
        side = np.array((-way[1], way[0]))
        s = np.linspace(0, long, max(5, int(long / .16)))
        middle = a + s[:, None] * way + side * (table.rng.normal(0, .035) * np.sin(np.pi * s / long))[:, None]
        rows = np.stack([middle + side * half * k for k in (-1, 0, 1)])
        below = solid.read(ground, at.spot(rows)).max(0)
        # A stiff strip rests on the highest places under it: a line drawn over them, a little slack.
        over = np.array([max((below[i] * (k - j) + below[k] * (j - i)) / max(k - i, 1) for i in range(j + 1)
                             for k in range(j, len(s)) if k > i or i == j) for j in range(len(s))])
        lie = over * one["stiff"] + below * (1 - one["stiff"])
        lie = np.maximum(cv2.GaussianBlur(lie.reshape(-1, 1), (1, 0), 0, sigmaY=1.6, borderType=cv2.BORDER_REPLICATE).ravel(), below)
        lean, curl = table.rng.normal(0, .035), table.rng.uniform(0, .05)
        z = lie + .012 + np.outer((-1, 0, 1), np.full(len(s), lean)) + curl * np.array((1, 0, 1))[:, None]
        z = np.maximum(z, below + .01)
        spots = at.spot(np.stack([middle + side * half * .78 * k for k in (-1, 0, 1)]))
        end = way * .05 / at.cm * np.array((1, -1))
        spots[:, 0] += end
        spots[:, -1] -= end
        top = np.dstack((rows, z))
        count = top[..., 0].size
        index = np.arange(count).reshape(3, -1)
        p, q, r, t = index[:-1, :-1], index[:-1, 1:], index[1:, 1:], index[1:, :-1]
        up = np.concatenate((np.stack((p, q, r), -1).reshape(-1, 3), np.stack((p, r, t), -1).reshape(-1, 3)))
        # Both faces of the strip, and a hair of thickness round its edge.
        rim = np.concatenate((index[0], index[1:, -1], index[2, -2::-1], index[1, :1]))
        on = np.roll(rim, -1)
        band = np.concatenate((np.stack((rim, rim + count, on + count), -1), np.stack((rim, on + count, on), -1)))
        points = np.concatenate((top.reshape(-1, 3), top.reshape(-1, 3) - (0, 0, .018)))
        # Each face has its own corners, or the light would run round the edge.
        faces = np.concatenate((up, up[:, ::-1] + count))
        flat = spots.reshape(-1, 2)
        table.add(node, material, (points, faces, np.concatenate((flat, flat))))
        table.add(node, material, (points, band, np.concatenate((flat, flat))))
        area = np.zeros((SIZE, SIZE), np.uint8)
        cv2.fillConvexPoly(area, at.spot(np.concatenate((rows[0], rows[2][::-1]))).round().astype(np.int32), 1)
        y, x = np.nonzero(area)
        along = (at.place(np.column_stack((x, y))) - a) @ way
        ground[y, x] = np.maximum(ground[y, x], np.interp(along, s, lie) + .035)
    table.ground = ground


LAY = {"mat": mat, "tangle": tangle, "strips": strips}
