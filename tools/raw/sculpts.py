"""What each food's surface is made of, for carve.py. Lengths are sculpture units,
about half the width of the finished model. Colours here are linear light."""

import math

from carve import Plan


def _along(s, across, along):
    """A seamless place on a long piece, for fibres that run from end to end."""
    turn = s.round * math.tau
    return s.join((turn + 1.5708).sin() * across, turn.sin() * across, s.along * along).shift(s.lot)


def churned(s):
    """Cream dragged by a cold scoop: long folds round the dome, torn open in places."""
    p = s.at
    height = p.split()[2]
    fold = 1 - (p.scale(0.9, 0.9, 4.6).noise(2.1, 2, 0.5, seed=1.0) * 2).abs() * 2
    tear = p.noise(6.5, 3, 0.6, seed=4.0).step(0.05, 0.2)
    foot = height.step(0.24, 0.06)
    frill = p.noise(7.5, 4, 0.62, seed=7.0) * 0.17 + p.noise(17, 2, seed=11.0) * 0.05
    s.raise_by(0.05 * p.noise(3.1, 2, seed=8.0) + 0.026 * fold.step(0.2, 1) - 0.024 * tear + frill * foot)


def frozen(s):
    """Air bubbles, ice and the ragged lip of every tear."""
    p = s.at
    rough = p.noise(13, 5, 0.66, seed=2.0)
    ice = p.noise(52, 4, 0.7, seed=3.0)
    pit = p.cells(27, 1, seed=5.0).step(0.4, 0.16) * p.noise(9, 1, seed=6.0).step(0.03, 0.14)
    s.raise_by(0.036 * rough + 0.008 * ice - 0.012 * pit)
    cream = (rough * 1.4 + ice * 0.5 - pit * 0.12 + 0.56 + p.noise(2.4, 2, seed=9.0) * 0.6).step(0, 1)
    s.store("paint", cream.mix((0.2, 0.084, 0.37, 1), (0.61, 0.4, 0.76, 1)))


def muscle(s):
    p = s.place
    s.raise_by(0.05 * p.noise(2.4, 2, seed=1.0) + 0.018 * p.noise(6, 3, seed=2.0))


def poultry(s):
    """Raised pores in loose rows, creases near the joints and a wet, uneven surface."""
    p = s.place.shift(s.place.noise(4, 2, seed=3.0) * 0.05)
    cover = p.noise(2.6, 2, seed=4.0).step(-0.16, 0.05)
    pore = p.cells(24, 0.62, seed=1.0).step(0.36, 0.02) * cover
    crease = (1 - (p.scale(3.4, 1, 1).noise(3.4, 3, 0.55, seed=5.0) * 2).abs()) ** 9
    ripple = p.noise(17, 4, 0.6, seed=6.0)
    s.raise_by(0.007 * pore + 0.012 * ripple - 0.011 * crease)
    pale = (pore * 0.5 + ripple * 0.9 - crease * 0.4 + 0.5).step(0, 1)
    s.store("paint", s.color.times(1).tint(pale.mix((0.93, 0.79, 0.76, 1), (1.06, 1.02, 0.95, 1))))


def _grain(s, share):
    """Wet muscle: fine fibres one way across the cut, softly swollen, never cracked."""
    p = s.place
    q = p.shift(p.noise(2.6, 2, seed=2.0) * 0.16)
    fibre = q.scale(1, 5, 7).noise(3.4, 5, 0.6, seed=5.0) * share
    wet = p.noise(7, 3, 0.55, seed=4.0)
    s.raise_by(0.013 * fibre + 0.02 * wet + 0.003 * p.noise(38, 3, seed=6.0))
    tone = (fibre * 1.5 + wet * 0.7 + 0.55).step(0, 1)
    s.store("paint", s.color.tint(tone.mix((0.68, 0.56, 0.54, 1), (1.12, 1.08, 1.05, 1))))


def belly(s):
    """Lean and fat in layers. Only the lean has a grain; the fat is smooth and waxy."""
    band = lambda at, wide: (s.along - at).abs().step(wide, wide * 0.5)  # noqa: E731
    fat = band(0.451, 0.06).most(band(0.256, 0.04)).most(s.along.step(0.6, 0.65))
    _grain(s, 1 - fat * 0.85)


def lean(s):
    _grain(s, 1.0)


def plump_clove(s):
    p = s.place
    facet = _along(s, 0.62, 0.5).noise(1.6, 1, 0.4, seed=2.0)
    s.raise_by(0.05 * facet + 0.022 * p.noise(3, 1, seed=1.0))


def clove(s):
    """Waxy ivory, drawn into faint lines from a dry root to a pale green tip."""
    p = s.place
    line = _along(s, 5.5, 1.4).noise(2.4, 4, 0.55, seed=3.0)
    nick = (p.noise(5, 2, seed=6.0).step(0.14, 0.2)) * (p.noise(21, 2, seed=7.0) + 0.5)
    s.raise_by(0.006 * line + 0.0035 * p.noise(30, 3, seed=4.0) - 0.007 * nick)
    tone = (line * 1.3 + p.noise(4, 3, seed=8.0) * 0.9 + 0.55).step(0, 1)
    flesh = tone.mix((0.8, 0.58, 0.27, 1), (0.98, 0.88, 0.62, 1))
    root = (s.along + p.noise(9, 3, seed=9.0) * 0.12).step(0.17, 0.03)
    tip = (s.along + line * 0.1).step(0.82, 1.0) * 0.5
    s.store("paint", root.mix(tip.mix(flesh, (0.66, 0.68, 0.3, 1)), (0.36, 0.2, 0.085, 1)))


def _middle(s):
    """1 in the middle of a bowl and 0 where the food meets the wall."""
    x, y, z = s.at.split()
    return (x * x + y * y).step(0.72, 0.52) * z.step(0.4, 0.46)


def krill(s):
    p = s.at
    lump = p.noise(6, 4, 0.62, warp=0.6, seed=1.0)
    husk = 1 - p.scale(1, 1.6, 1).cells(13, 1, seed=2.0)
    s.raise_by((0.16 * lump + 0.05 * husk) * _middle(s))


def bagoong(s):
    """Tiny ground shrimp: soft bodies, torn shells and thick brine between them."""
    p = s.at.shift(s.at.noise(9, 2, seed=5.0) * 0.06)
    body = p.scale(1, 1.8, 1).cells(24, 1, seed=3.0).step(0.5, 0.05)
    grit = p.noise(26, 3, 0.55, seed=4.0)
    s.raise_by((0.024 * body + 0.008 * grit) * s.at.split()[2].step(0.36, 0.42))
    share = (body * 0.5 + grit * 0.9 + p.noise(4, 2, seed=6.0) * 0.8 + 0.2).step(0, 1)
    meat = share.mix((0.085, 0.009, 0.016, 1), (0.42, 0.1, 0.085, 1))
    fleck = p.noise(19, 2, seed=8.0).step(0.17, 0.25)
    s.store("paint", fleck.mix(meat, (0.62, 0.27, 0.18, 1)))


def spooned(s):
    """Thick jam turned over by a spoon, so it stands in soft, overlapping folds."""
    x, y, z = s.at.split()
    swirl = s.at.shift(s.at.noise(1.7, 1, seed=3.0) * 0.55)
    fold = (1 - (swirl.scale(0.8, 1.9, 1).noise(1.7, 1, 0.4, seed=1.0) * 2).abs()) ** 2.4
    s.raise_by((0.15 * fold + 0.09 * s.at.noise(2.7, 2, seed=2.0)) * _middle(s))


def jam(s):
    p = s.at
    grain = p.noise(38, 3, 0.6, seed=4.0)
    drag = p.shift(p.noise(1.7, 1, seed=3.0) * 0.55).scale(0.7, 6, 2).noise(6, 3, seed=5.0)
    s.raise_by(0.009 * grain + 0.018 * drag + 0.012 * p.noise(11, 3, seed=6.0))
    share = (drag * 0.8 + grain * 0.5 + p.noise(3, 2, seed=7.0) * 0.8 + 0.45).step(0, 1)
    s.store("paint", share.mix((0.075, 0.012, 0.15, 1), (0.3, 0.075, 0.42, 1)))


def pulp(s):
    """Sticky fruit pulled into ropes, with a few threads of pod left in."""
    p = s.at.shift(s.at.noise(3, 2, seed=4.0) * 0.25)
    rope = (1 - (p.scale(1, 2.6, 1.4).noise(3.6, 2, seed=5.0) * 2).abs()) ** 4
    grain = p.noise(26, 4, 0.62, seed=6.0)
    s.raise_by(0.04 * rope + 0.014 * grain)
    share = (rope * 0.6 + grain * 0.7 + p.noise(3, 2, seed=7.0) * 0.6 + 0.2).step(0, 1)
    s.store("paint", share.mix((0.03, 0.007, 0.004, 1), (0.27, 0.07, 0.022, 1)))


def _side(s):
    """The cut sides of a custard, below its caramel."""
    return s.along.step(0.72, 0.64)


def slumped(s):
    p = s.place
    s.raise_by(0.026 * p.noise(2.2, 1, seed=1.0) + 0.01 * p.noise(7, 2, seed=2.0))


def custard(s):
    """Steam leaves fine holes in the sides. The caramel on top runs and stays smooth."""
    p = s.place
    hole = p.cells(23, 1, seed=3.0).step(0.3, 0.12) * p.noise(8, 1, seed=4.0).step(0.0, 0.1)
    small = p.cells(58, 1, seed=5.0).step(0.32, 0.16) * p.noise(13, 1, seed=6.0).step(-0.06, 0.08)
    side = _side(s)
    silk = p.noise(16, 3, seed=7.0)
    s.raise_by(0.005 * silk - (0.016 * hole + 0.006 * small) * side)
    share = 1 - (hole * 0.5 + small * 0.3) * side + silk * 0.2
    s.store("paint", s.color.tint(share.mix((0.62, 0.45, 0.26, 1), (1.04, 1.03, 1.0, 1))))


def knobbly(s):
    p = s.place
    s.raise_by(0.045 * p.noise(3.4, 2, seed=1.0) + 0.02 * p.noise(8, 2, seed=2.0))


def rhizome(s):
    """Thin ginger skin: ring scars, papery flakes and dry specks."""
    p = s.place
    ring = (((s.along + p.noise(3.5, 2, seed=3.0) * 0.06) * 60).sin() * 0.5 + 0.5) ** 14
    line = _along(s, 7, 2.2).noise(2.4, 4, 0.6, seed=4.0)
    flake = p.noise(7, 4, 0.62, seed=5.0).step(0.05, 0.09)
    speck = p.noise(26, 2, seed=6.0).step(0.2, 0.28)
    s.raise_by(0.007 * line - 0.01 * ring + 0.006 * flake + 0.006 * p.noise(24, 3, seed=8.0))
    share = (line * 1.2 + flake * 0.24 - ring * 0.62 - speck * 0.3 + p.noise(2.6, 2, seed=7.0) + 0.55).step(0, 1)
    s.store("paint", share.mix((0.27, 0.125, 0.045, 1), (0.77, 0.52, 0.25, 1)))


def corm(s):
    """Taro bark: dark rings, shaggy fibre that lifts in strips, and pale soil dust."""
    p = s.place
    ring = (((s.along + p.noise(3, 3, seed=2.0) * 0.05) * 74).sin() * 0.5 + 0.5) ** 7
    hair = _along(s, 15, 2.4).noise(2.6, 4, 0.62, seed=3.0)
    strip = p.noise(6, 4, 0.66, seed=4.0).step(0.02, 0.1)
    dust = p.noise(4, 5, 0.7, seed=6.0).step(0.0, 0.26)
    s.raise_by(0.03 * hair - 0.02 * ring + 0.018 * strip + 0.012 * p.noise(19, 3, seed=5.0))
    share = (hair * 1.5 - ring * 0.5 + strip * 0.3 + 0.42).step(0, 1)
    bark = share.mix((0.045, 0.02, 0.009, 1), (0.36, 0.2, 0.1, 1))
    s.store("paint", (dust * 0.45).mix(bark, (0.55, 0.42, 0.28, 1)))


def torn(s):
    s.raise_by(0.012 * s.place.noise(9, 2, seed=1.0))


def poached(s):
    """Cooked breast pulls apart into bundles, and each bundle into threads."""
    bundle = _along(s, 1.5, 0.3).noise(1.6, 2, seed=2.0)
    thread = _along(s, 3.6, 0.5).noise(2.2, 3, 0.55, seed=3.0)
    s.raise_by(0.026 * bundle + 0.012 * thread)
    share = (bundle * 1.0 + thread * 0.7 + s.place.noise(3, 2, seed=4.0) * 0.5 + 0.66).step(0, 1)
    s.store("paint", share.mix((0.74, 0.55, 0.36, 1), (1.0, 0.94, 0.84, 1)))


def firm(s):
    s.raise_by(0.012 * s.place.noise(3, 2, seed=1.0))


def papaya(s):
    """Crisp wet flesh, and a hollow lined with a soft, stringy skin."""
    p = s.place
    inside = s.along.step(0.665, 0.72)
    skin = s.along.step(0.44, 0.42)
    cut = 1 - inside.most(skin)
    string = p.scale(1.2, 6, 6).noise(3, 4, 0.6, warp=0.4, seed=2.0)
    wet = p.noise(24, 4, 0.6, seed=3.0)
    s.raise_by(inside * string * 0.022 + cut * wet * 0.004 + skin * p.noise(5, 3, seed=4.0) * 0.006)
    drift = p.noise(5, 4, 0.6, seed=5.0)
    dots = p.cells(60, 1, seed=6.0).step(0.24, 0.12) * skin
    tone = (drift * 1.2 + wet * 0.35 * cut + string * 0.9 * inside + 0.55).step(0, 1)
    paint = s.color.tint(tone.mix((0.8, 0.83, 0.68, 1), (1.08, 1.05, 1.02, 1)))
    s.store("paint", (dots * 0.4).mix(paint, (0.42, 0.52, 0.2, 1)))


SCOOP = Plan(churned, frozen, keep=15000, fuse=0.012, finer=1)
POULTRY = Plan(muscle, poultry, keep=11000, grid=0.03, finer=2, size=960)
BELLY = Plan(muscle, belly, keep=12000, grid=0.04, finer=2, shade=0.35)
CHUNKS = Plan(muscle, lean, keep=12000, grid=0.04, finer=2, shade=0.35)
BEEF = Plan(muscle, lean, keep=11000, grid=0.035, finer=2, size=896)
CLOVE = Plan(plump_clove, clove, keep=6000, grid=0.03, finer=2, size=960)
BAGOONG = Plan(krill, bagoong, keep=13000, grid=0.03, finer=1, size=896, shade=0.35)
JAM = Plan(spooned, jam, keep=11000, grid=0.03, finer=2, size=896, shade=0.3)
PULP = Plan(spooned, pulp, keep=12000, grid=0.03, finer=1, size=896, shade=0.35)
CUSTARD = Plan(slumped, custard, keep=8000, grid=0.03, finer=3)
RHIZOME = Plan(knobbly, rhizome, keep=11000, grid=0.03, finer=2, size=896)
CORM = Plan(knobbly, corm, keep=10000, grid=0.03, finer=2, size=832)
POACHED = Plan(torn, poached, keep=16000, grid=0.03, finer=2, shade=0.22)
PAPAYA = Plan(firm, papaya, keep=8600, grid=0.03, finer=2, size=896, shade=0.4)
