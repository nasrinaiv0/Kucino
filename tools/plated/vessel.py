"""Vessels by kind, from what a photograph from above can tell: its rim, and where the food begins.

Lengths are in centimetres. A profile runs from the middle outward as (radius, height).
"""
from typing import NamedTuple

import numpy as np


class Kind(NamedTuple):
    slope: float    # how steeply the bare wall climbs from the food to the lip
    depth: float    # how far the vessel reaches down under the food, as a share of the food's radius
    curve: float    # 2 is round like a bowl, 10 has a flat floor and a straight wall
    foot: float     # what it stands on, as a share of the food's radius
    lift: float     # how high it stands on that
    wall: float     # its thickness
    rough: float
    base: float = 0  # how wide it still is at the table, as a share of its rim. 0 follows the inside


KINDS = {
    "deep": Kind(1.7, .5, 2.4, .5, .5, .5, .26),
    "bowl": Kind(1.1, .38, 2.4, .52, .4, .4, .24),
    "rim": Kind(.16, .34, 3.2, .6, .35, .4, .3),
    "plate": Kind(.3, .05, 6., .62, .3, .45, .24),
    "pot": Kind(2.4, .36, 7., .86, .12, .7, .42, .8),
    "clay": Kind(1.75, .2, 7., .86, .12, .7, .42, .8),
    "pan": Kind(1.9, .16, 9., .9, .1, .45, .4, .86),
    "kadhai": Kind(1.8, .4, 3., .9, .08, .3, .36, .5),
    "round": Kind(1.4, .5, 2.6, .9, .1, .35, .3, .5),
    "cup": Kind(3., .4, 9., .8, .15, .35, .22, .76),
    "steamer": Kind(3.2, .2, 16., 1., .05, .7, .62, .995),
}


def section(kind, radius, food, lip=None, bank=None, plain=False):
    """The inside and the outside of a vessel, and the height of the food's edge in it.

    `bank` is how many centimetres of bare wall stand above the food, where a photograph from the side shows it.
    """
    k = KINDS[kind]
    shore = radius * food
    lip = radius * lip if lip else radius - k.wall
    lip = max(lip, shore + .08)
    down = shore * k.depth
    level = down + k.wall + k.lift
    high = level + (bank or max(.12, (lip - shore) * k.slope))
    share = np.array((0, .3, .55, .74, .87, .95, 1.))
    inside = np.column_stack((share * shore, level - down * (1 - share ** k.curve)))
    wall = np.array(((.5, .42), (1., 1.)))
    inside = np.vstack((inside, np.column_stack((shore + (lip - shore) * wall[:, 0], level + (high - level) * wall[:, 1]))))
    # A round lip, then down the outside a wall's thickness away from the inside.
    half = (radius - lip) / 2
    turn = np.linspace(0, np.pi, 8)[1:-1]
    crown = np.column_stack((lip + half - half * np.cos(turn), high + np.sin(turn) * min(half, .3)))
    if plain:
        # The edge goes on as the wall comes, without a crease that would draw a dark line round the plate.
        share = np.linspace(0, 1, 8)[1:-1]
        slope = (high - level) / (lip - shore)
        crown = np.column_stack((lip + 2 * half * share, high + 2 * half * slope * (share - share ** 4)))
    if k.base:
        # A straight or gently rounded wall down to the table.
        share = np.linspace(.04, 1, 9)
        outside = np.column_stack((radius * (1 - (1 - k.base) * share ** 2.2), (high - .02) * (1 - share) + k.lift * share))
        stand = radius * k.base - .1
    else:
        thick = np.interp(np.linspace(0, 1, 7), (0, .25, 1), (radius - lip, k.wall, k.wall))
        path = inside[::-1][1:8]
        outside = np.column_stack((path[:, 0] + thick, path[:, 1] - np.linspace(.12, k.wall, 7)))
        outside[:, 0] = np.minimum(outside[:, 0], radius - np.linspace(.01, .2, 7))
        stand = shore * k.foot
        outside = outside[outside[:, 0] > stand + .12]
        outside[:, 1] = np.maximum(outside[:, 1], k.lift)
    ring = np.array(((stand, k.lift * .6), (stand - .04, .05), (stand - .16, 0), (stand - .5, 0), (stand - .62, .12), (0, .14)))
    return np.vstack((inside, crown)), np.vstack(((radius, high - .02), outside, ring)), level
