"""Orbs, finger rings, pendants and wands. Each fills a Prop."""

import math
import random

import bmesh

from lib import kit
from lib.kit import add, ball, lathe, mul, norm, ring, tube
from lib.mats import paint

from .hafted import braid
from .shapes import band, chain, cut_gem
from .signs import draw


def gold(rough=0.26):
    return paint('gold', 'metal', rough=rough)


def silver(rough=0.22):
    return paint('silver', 'metal', rough=rough)


# ---------------------------------------------------------------- orbs


def ribbon(R, seed, turns=1.4, n=40, wob=0.5):
    """A curve wandering over a sphere."""
    rnd = random.Random(seed)
    a0, p0, p1, w = rnd.uniform(0, 6.28), rnd.uniform(-1.1, -0.3), rnd.uniform(0.3, 1.1), rnd.uniform(1.5, 3.2)
    out = []
    for i in range(n + 1):
        t = i / n
        a, p = a0 + t * turns * 6.283, p0 + (p1 - p0) * t + wob * math.sin(t * w * 6.283) * 0.35
        out.append((math.cos(a) * math.cos(p) * R, math.sin(p) * R, math.sin(a) * math.cos(p) * R))
    return out


def orb(it, core, glow=0.6, R=0.12, inner=0.86, glass=None, alpha=0.35, ribbons=(), top=None, vary=0.15, kind='glow', facets=0):
    """A sphere: a painted heart under a clear shell. ribbons: [(colour, glow, how many, thickness), ...]"""
    r = R * inner
    o = ball((0, 0, 0), r, sub=4)
    it.add(o, paint(core, kind, emit=glow, vary=vary, wash=0.5, rough=0.2), 1.6)
    for j, (color, emit, n, w) in enumerate(ribbons):
        it.add(kit.join([tube(ribbon(r * 1.0, 31 * j + i + 1), [w * (0.3 + 0.7 * math.sin(k / 40 * math.pi)) for k in range(41)], seg=6, samples=1) for i in range(n)], 'ribbons'), paint(color, 'glow', emit=emit), 0)
    if glass:
        s = ball((0, 0, 0), R, sub=2 if facets else 4)
        it.ghost(kit.shade_flat(s) if facets else s, glass, top=top, alpha=alpha, rough=0.04, flat=bool(facets))


def hoop(it, mat, R, r, tilt=(0, 0, 0), flat=1.8, seg=48, detail=0.9):
    it.add(ring((0, 0, 0), R, r, rot=tilt, seg=seg, flat=flat), mat, detail)


def claws(it, mat, R=0.12, n=4, r=0.012, reach=0.75, base=-1.0, hook=0.0, seed=0):
    """Talons rising round the orb from a foot under it."""
    for i in range(n):
        a = i / n * 6.283 + 0.4
        pts = []
        for j in range(6):
            p = -1.45 + (reach + 1.45) * j / 5
            rr = R * (1.05 + 0.1 * math.sin(j / 5 * math.pi))
            tw = a + hook * j / 5
            pts.append((math.cos(tw) * math.cos(p) * rr, math.sin(p) * rr, math.sin(tw) * math.cos(p) * rr))
        e = pts[-1]
        pts.append(add(e, (-e[0] * 0.05, r * 1.6, -e[2] * 0.05)))
        it.add(tube(pts, [r * 0.8, r, r * 1.05, r * 0.95, r * 0.75, r * 0.45, r * 0.05], seg=8, samples=4), mat, 1.0)
    it.add(lathe([(0, -R * 1.24), (R * 0.26, -R * 1.22), (R * 0.3, -R * 1.12), (R * 0.2, -R * 0.98), (0, -R * 0.96)], seg=20), mat, 0.6)


# ---------------------------------------------------------------- finger rings, standing up, the stone on top


RR = 0.1


def on_ring(a, out=0.0, z=0.0):
    """A point on the band; a = 0 at the top, growing to the wearer's left."""
    return (math.sin(a) * (RR + out), math.cos(a) * (RR + out), z)


def finger(it, metal, thick=0.0085, wide=1.8, swell=0.5, detail=1.6, facets=0):
    """The band: `wide` times deeper than thick, swelling by `swell` towards the top."""
    n = 64
    pts = [on_ring(i / n * 6.283) for i in range(n + 1)]
    rad = [thick * (1 + swell * max(0, math.cos(i / n * 6.283)) ** 2) for i in range(n + 1)]
    o = tube(pts, rad, seg=facets or 14, sq=wide, samples=1, name='band')
    it.add(kit.shade_flat(o) if facets else o, metal, detail)


def stone(it, cut, color, r=0.034, emit=0.35, h=0.0, sq=(1, 1), sides=8, clear=0.3, depth=0.75, turn=0.0):
    """The stone on top of the ring. cut: round, brilliant, oval, drop, square or star."""
    c = (0, RR + 0.022 + h, 0)
    m = paint(color, 'gem', emit=emit, rough=0.08, vary=0.12)
    if cut == 'round':
        mk = lambda k: ball(c, r * k, sq=(sq[0], 0.72, sq[1]), sub=3)
    elif cut == 'drop':
        mk = lambda k: kit.transform(lathe([(0, 1.7 * r * k), (0.28 * r * k, 1.05 * r * k), (0.82 * r * k, 0.2 * r * k), (0.92 * r * k, -0.25 * r * k), (0.6 * r * k, -0.8 * r * k), (0, -r * k)], c=c, seg=sides), pivot=c)
    else:
        mk = lambda k: kit.transform(cut_gem(c, r * k, depth, sides, rot=(0, turn, 0)), scale=(sq[0], 1, sq[1]), pivot=c)
    o = mk(0.94 if clear else 1)
    it.add(o if o is not None else mk(0.94), m, 1.2)
    if clear:
        it.ghost(mk(1.02), color, top='#ffffff', alpha=clear, rough=0.03, flat=cut not in ('round',))
    return c


def bezel(it, metal, r=0.036, h=0.0, sq=(1, 1), sides=28, height=0.018, wall=0.005):
    y = RR + 0.004 + h
    o = lathe([(r * 0.55, y - 0.004), (r * 0.98, y + height * 0.55), (r * 1.04, y + height), (r * 1.04 + wall, y + height), (r * 1.08 + wall, y + height * 0.4), (r * 0.6, y - 0.012)], seg=sides)
    kit.transform(o, scale=(sq[0], 1, sq[1]))
    it.add(kit.shade_flat(o) if sides < 12 else o, metal, 1.0)


def prongs(it, metal, r=0.034, n=6, h=0.0, wire=0.0042, tall=0.036):
    y = RR + h
    for i in range(n):
        a = (i + 0.5) / n * 6.283
        c, s = math.cos(a), math.sin(a)
        it.add(tube([(c * 0.01, y + 0.0, s * 0.008), (c * r * 0.95, y + tall * 0.5, s * r * 0.95), (c * r * 1.03, y + tall * 0.9, s * r * 1.03), (c * r * 0.86, y + tall, s * r * 0.86)], [wire * 1.2, wire, wire, wire * 0.8], seg=7, samples=3), metal, 0.5)


def engrave(it, mat, sign, a, size=0.02, out=0.0, r=0.0016, detail=0):
    """A small sign on the band's front face near angle a."""
    c = on_ring(a, 0.0, 0.0)
    u, v = (math.cos(a), -math.sin(a), 0), (math.sin(a), math.cos(a), 0)
    it.add(draw(sign, lambda x, y: add(add(c, add(mul(u, x * size), mul(v, y * size * 0.5))), (0, 0, 0.0165 + out)), r), mat, detail)


# ---------------------------------------------------------------- pendants: the medallion round the origin, its chain above


def necklace(it, metal, y=0.085, drop=0.2, wide=0.085, style='links', r=0.0036, detail=1.0):
    """style: links, beads, cord or braid."""
    n = 28
    pts = []
    for i in range(n + 1):
        t = i / n * 2 * math.pi
        pts.append((math.sin(t) * wide * (1 - 0.35 * math.cos(t / 2 + math.pi / 2) ** 2) * (1 - math.exp(-6 * min(t, 6.283 - t))), y + 0.012 + drop * (1 - math.cos(t)) / 2, -0.01 * math.sin(t / 2)))
    if style == 'links':
        it.add(chain(pts, r * 6.2, r * 4.2, r), metal, 1.5 * detail)
    elif style == 'beads':
        dense = [kit.F(p) for p in kit._spline([kit.V(p) for p in pts], 2)]
        it.add(kit.join([ball(p, r * (1.9 if i % 4 else 2.6), sub=1) for i, p in enumerate(dense)], 'beads'), metal, 1.4 * detail)
    else:
        it.add(tube(pts, r * 1.5, seg=7, samples=2), metal, 1.0 * detail)
        if style == 'braid':
            for o, m, _ in braid(pts, r * 1.4, r * 1.4, metal)[1:]:
                it.add(o, m, 0)
    it.add(ring((0, y, 0), r * 3.2, r * 1.1, rot=(math.pi / 2, 0, 0), seg=16), metal, 0.4)


def disc(it, mat, r=0.075, thick=0.012, rim=None, sides=48, rim_r=0.006, sq=1.0, dish=0.0, detail=1.4):
    h = thick / 2
    o = lathe([(0, h - dish), (r * 0.7, h - dish * 0.7), (r, h), (r, -h), (0, -h)], rot=(math.pi / 2, 0, 0), seg=sides)
    kit.transform(o, scale=(1, sq, 1))
    it.add(kit.shade_flat(o) if sides < 13 else o, mat, detail)
    if rim:
        o = ring((0, 0, 0), r, rim_r, rot=(math.pi / 2, 0, 0), seg=max(sides, 8))
        kit.transform(o, scale=(1, sq, 1))
        it.add(o, rim, 0.9)


def cabochon(it, color, c=(0, 0, 0.008), r=0.025, sq=(1, 1), emit=0.8, clear=0.0, deep=0.55, kind='gem'):
    it.add(ball(c, r, sq=(sq[0], sq[1], deep), sub=3), paint(color, kind, emit=emit, rough=0.08, vary=0.12), 1.0)
    if clear:
        it.ghost(ball(c, r * 1.1, sq=(sq[0], sq[1], deep * 1.12), sub=3), color, top='#ffffff', alpha=clear, rough=0.03)


def jewel(it, color, c=(0, 0, 0.004), r=0.03, sides=8, emit=0.6, sq=(1, 1), clear=0.3, depth=0.7):
    """A cut stone facing forward."""
    def mk(k):
        o = cut_gem((0, 0, 0), r * k, depth, sides)
        kit.transform(o, scale=(sq[0], 1, sq[1]))
        kit.transform(o, rot=(math.pi / 2, 0, 0), at=c)
        return o
    it.add(mk(1), paint(color, 'gem', emit=emit, rough=0.08, vary=0.12), 1.1)
    if clear:
        it.ghost(mk(1.06), color, top='#ffffff', alpha=clear, rough=0.03, flat=True)


def heart(r, z=0.0, thick=0.5):
    """A heart-cut stone facing forward."""
    out = [(0.92 * math.sin(t) ** 3, 0.78 * math.cos(t) - 0.29 * math.cos(2 * t) - 0.12 * math.cos(3 * t) - 0.05 * math.cos(4 * t)) for t in [i / 20 * 6.283 for i in range(20)]]
    bm = bmesh.new()
    loops = [[bm.verts.new(kit.V((x * r * k, y * r * k, z + dz * r * thick))) for x, y in out] for k, dz in ((0.58, 0.8), (1, 0.12), (1, -0.1), (0.45, -0.8))]
    for a, b in zip(loops, loops[1:]):
        for i in range(20):
            bm.faces.new((a[i], a[(i + 1) % 20], b[(i + 1) % 20], b[i]))
    bm.faces.new(loops[0])
    bm.faces.new(list(reversed(loops[-1])))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    return kit.shade_flat(kit.obj_from_bm(bm, 'heart'))


def leaf(base, d, length, width, mat_z=0.006, curl=0.2):
    """A flat leaf or feather pointing along d in the picture's plane."""
    D = norm(d)
    n = (-D[1], D[0], 0)
    pts = [add(add(base, mul(D, length * t)), add(mul(n, curl * length * t * t), (0, 0, mat_z * math.sin(t * math.pi)))) for t in (0, 0.3, 0.6, 1)]
    return tube(pts, [width * 0.35, width, width * 0.8, width * 0.05], seg=8, sq=0.4, samples=4, name='leaf')


# ---------------------------------------------------------------- wands, upright


def wand(it, mat, length=0.3, r=0.0095, taper=0.75, path=None, detail=1.5, butt=None, seg=12, facets=False):
    """The stick, its foot at y = 0; returns the tip."""
    pts = path or [(0, 0, 0), (0, length / 2, 0), (0, length, 0)]
    n = len(pts)
    o = tube(pts, [r * (1.25 - (1.25 - taper) * i / (n - 1)) for i in range(n)], seg=seg, samples=5, name='wand')
    it.add(kit.shade_flat(o) if facets else o, mat, detail)
    if butt:
        it.add(lathe([(0, -0.014), (r * 1.1, -0.012), (r * 1.7, 0), (r * 1.4, 0.012), (0, 0.012)], c=pts[0], seg=16), butt, 0.6)
    return pts[-1]


def bands(it, mat, ys, r=0.0125, h=0.005, seg=18, detail=0.4):
    for y in ys:
        it.add(band((0, y - h, 0), (0, y + h, 0), 0, 1, r, r, seg=seg), mat, detail)


def helix(y0, y1, r, turns, wire, r1=None, phase=0.0, seg=6):
    n = int(turns * 14)
    return tube([(math.cos(phase + i / n * turns * 6.283) * (r + ((r1 or r) - r) * i / n), y0 + (y1 - y0) * i / n, math.sin(phase + i / n * turns * 6.283) * (r + ((r1 or r) - r) * i / n)) for i in range(n + 1)], wire, seg=seg, samples=1, name='helix')


# ---------------------------------------------------------------- charms


def skull(c, r, horns=False, bone='#d8cdb0', eyes=None, jaw=True):
    """A small skull facing forward, as parts (staffs, talismans)."""
    P = lambda x, y, z: (c[0] + x * r, c[1] + y * r, c[2] + z * r)
    m, dark = paint(bone, 'bone', wash=1.0), paint('#0c0908', 'cloth', wash=0, edge=0)
    parts = [ball(P(0, 0.16, -0.12), r, sq=(0.88, 0.94, 1.02)), ball(P(0, -0.2, 0.42), r * 0.62, sq=(0.92, 0.8, 0.8))]
    for k in (-1, 1):
        parts.append(tube([P(k * 0.3, -0.12, 0.84), P(k * 0.66, -0.13, 0.55), P(k * 0.84, -0.02, 0.02)], [r * 0.13, r * 0.11, r * 0.08], seg=8))
        parts.append(tube([P(k * 0.08, 0.2, 0.9), P(k * 0.38, 0.32, 0.86), P(k * 0.66, 0.16, 0.62)], [r * 0.1, r * 0.14, r * 0.08], seg=8))
    if jaw:
        parts.append(tube([P(-0.6, -0.4, 0.2), P(-0.4, -0.98, 0.6), P(0, -1.04, 0.78), P(0.4, -0.98, 0.6), P(0.6, -0.4, 0.2)], [r * 0.1, r * 0.14, r * 0.17, r * 0.14, r * 0.1], seg=8))
    o = kit.fuse(parts, r * 0.045, 1)
    for k in (-1, 1):
        kit.inflate(o, P(k * 0.35, 0.03, 0.82), r * 0.38, -r * 0.36)
    kit.inflate(o, P(0, -0.2, 0.98), r * 0.18, -r * 0.24)
    out = [(o, m, 1.6)]
    out.append((kit.join([ball(P(k * 0.35, 0.03, 0.6), r * 0.21, sub=2) for k in (-1, 1)], 'eyes'), paint(eyes, 'glow', emit=2.2) if eyes else dark, 0.4))
    teeth = [band(P(x * 0.1, -0.56, 0.88 - abs(x) * 0.05), P(x * 0.1, -0.76 if not jaw else -0.86, 0.86 - abs(x) * 0.05), 0, 1, r * 0.052, r * 0.042, seg=6) for x in range(-3, 4)]
    out.append((kit.join(teeth, 'teeth'), m, 0.5))
    if horns:
        for k in (-1, 1):
            out.append((tube([P(k * 0.55, 0.62, 0.1), P(k * 1.15, 0.95, 0.05), P(k * 1.3, 1.6, 0.15), P(k * 0.95, 2.05, 0.3)], [r * 0.24, r * 0.2, r * 0.13, r * 0.02], seg=8, samples=5), paint(bone, 'bone', wash=1.0, vary=0.12), 0.8))
    return out
