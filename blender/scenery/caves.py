"""Caves, things on the floor and things hanging overhead (docs/scenery.md, parts J, O and Q)."""

import math
import random

import bmesh

from families import furnish as f
from families import trinkets
from families.furnish import BLACKWOOD, BONE, DARK, OAK, OLD, PALE, STONE, stone
from families.shapes import blade, chain, crystal, hull, rivets, spike
from lib import kit
from lib.kit import add, ball, box, lathe, lerp, limb, plate, ring, sheet, tube
from lib.mats import paint
from lib.piece import Piece
from recipes import recipe

TAU = 2 * math.pi


def iron(**kw):
    return paint('blackiron', 'metal', rough=0.5, **kw)


def rust(**kw):
    return paint('#6b4630', 'metal', rough=0.65, metal=0.6, wash=1.0, vary=0.14, **kw)


def silk(**kw):
    return paint('#cfcabb', 'cloth', wash=0.7, **kw)


def on_floor(name, tris, turn=0.3, tex=256, **kw):
    """A piece that lies on the floor, its picture taken from higher up."""
    it = Piece(name, tris=tris, tex=tex, turn=(0, 0, turn), **kw)
    it.VIEW = (0.0, -1.0, 1.1)
    return it


def overhead(name, tris, turn=0.3, **kw):
    it = Piece(name, tris=tris, turn=(0, 0, turn), **kw)
    it.VIEW = (0.0, -1.0, 0.2)
    return it


def pick(o, fn):
    """Chooses each face's paint by where it is: fn(x, y, z) -> its place in the list of paints."""
    for p in o.data.polygons:
        p.material_index = int(fn(*kit.F(p.center)))
    return o


def wobble(seed, wob, lobes=(2, 3, 5, 9)):
    """An uneven outline: a factor by angle."""
    rnd = random.Random(seed)
    ph = [(l, rnd.uniform(0, TAU), rnd.uniform(0.5, 1) / (1 + 0.25 * i)) for i, l in enumerate(lobes)]
    n = sum(p[2] for p in ph)
    return lambda a: 1 + wob * sum(k * math.sin(l * a + q) for l, q, k in ph) / n * 1.6


def pool(r, h=0.012, seed=1, wob=0.18, sq=(1, 1), c=(0, 0, 0), n=48, rows=8, edge=4, lobes=(2, 3, 5, 9), hole=0.0):
    """A flat heap or puddle with an uneven outline, open below. `edge`: how late it falls to the floor.
    `hole` leaves the middle out."""
    k = wobble(seed, wob, lobes)
    bm = bmesh.new()
    loops = []
    for j in range(rows + 1):
        t = hole + (1 - hole) * (j / rows if hole or edge < 4 else 1 - (1 - j / rows) ** 1.8)  # (rows close up at a steep rim)
        s = abs(2 * (t - hole) / (1 - hole) - 1) if hole else t
        y = c[1] + 0.001 + h * (1 - s ** edge)
        if t == 0:
            loops.append([bm.verts.new(kit.V((c[0], y, c[2])))])
            continue
        loops.append([bm.verts.new(kit.V((c[0] + math.cos(a) * r * t * k(a) * sq[0], y, c[2] + math.sin(a) * r * t * k(a) * sq[1]))) for a in [i / n * TAU for i in range(n)]])
    for a, b in zip(loops, loops[1:]):
        for i in range(n):
            j = (i + 1) % n
            bm.faces.new((a[0], b[j], b[i]) if len(a) == 1 else (a[i], a[j], b[j], b[i]))
    return face_up(kit.obj_from_bm(bm, 'pool'))


def face_up(o):
    if sum(p.normal.z * p.area for p in o.data.polygons) < 0:
        o.data.flip_normals()
    return o


def skin(fn, nu, nv):
    """An open surface that is only seen from above."""
    return face_up(sheet(fn, nu, nv, 0))


def pebbles(spots, seed=1, n=9, sq=(1, 0.7, 1)):
    """Loose stones: [(x, z, radius), ...]."""
    return kit.join([f.boulder((x, r * 0.35, z), r, sq=sq, seed=seed + i, n=n) for i, (x, z, r) in enumerate(spots)], 'pebbles')


def strew(o, spots):
    """Copies of one thing: [(at, rot, scale), ...]."""
    out = [kit.transform(kit.copy(o), rot=rot, scale=s, at=at) for at, rot, s in spots]
    kit.delete(o)
    return kit.join(out, 'strewn')


def spire(c, h, r, seed=1, lean=(0, 0), down=False, seg=26, rough=0.02):
    """A stalagmite with its foot at c; `down`, a stalactite with its root there."""
    n = 22
    pts = [(0, 0)]
    for i in range(n):
        t = i / n
        pts.append((r * (0.72 * (1 - t) ** 0.95 + 0.28 * (1 - t) ** 7) * (1 + 0.07 * math.sin(t * 19 + seed * 2.1)) + 0.012, t * h))
    pts.append((0, h))
    o = lathe(pts, seg=seg)
    kit.deform(o, lambda p: (p[0] + lean[0] * (p[1] / h) ** 1.4, p[1], p[2] + lean[1] * (p[1] / h) ** 1.4))
    kit.noise_displace(o, rough, 0.09, seed)
    if down:
        kit.transform(o, rot=(math.pi, 0, 0))
    return kit.transform(o, at=c)


def boot(rot=(0, 0, 0), at=(0, 0, 0), k=1.0):
    """A worn boot standing on its sole, toe towards z."""
    o = kit.fuse([limb((0, 0.045, 0), (0, 0.04, 0.1), 0.045, 0.038), limb((0, 0.05, 0), (0, 0.17, -0.012), 0.044, 0.05), ball((0, 0.17, -0.012), 0.052, sq=(1, 0.4, 1)), box((0, 0.008, 0.035), (0.075, 0.018, 0.17), bevel=0.006)], 0.008, 1)
    return kit.transform(o, rot=rot, scale=k, at=at)


# ---------------------------------------------------------------- caves


@recipe('stalagmite_group')
def stalagmite_group():
    it = Piece('stalagmite_group', tris=2300, tex=512, turn=(0, 0, 0.4))
    wet = paint('#a89c84', 'stone', wash=1.0, rough=0.45, vary=0.1, edge=0.8)
    it.add(kit.noise_displace(pool(0.42, 0.07, seed=3, wob=0.12, edge=2.2, n=56, rows=12), 0.03, 0.09, 4), paint('#6e6656', 'stone', wash=1.0), 0.8)
    for c, h, r, s, lean in (((-0.08, 0.02, -0.12), 0.82, 0.2, 1, (0.03, 0)), ((0.2, 0.02, 0.06), 0.54, 0.155, 5, (0.03, 0.02)), ((-0.17, 0.02, 0.22), 0.3, 0.12, 8, (-0.02, 0.01))):
        it.add(spire(c, h, r, s, lean), wet, 1.2)
        # runs of old drips down the flanks
        for i in range(4):
            a = s + i * 1.6
            ca, sa = math.cos(a), math.sin(a)
            it.add(tube([add(c, (lean[0] * 0.5 + ca * r * 0.36, h * 0.6, lean[1] * 0.5 + sa * r * 0.36)), add(c, (ca * r * 0.62, h * 0.3, sa * r * 0.62)), add(c, (ca * r * 1.02, 0.02, sa * r * 1.02))], [0.008, 0.02, 0.034], seg=7), wet, 0.0)
    it.add(pool(0.1, 0.012, 6, 0.2, c=(0.12, 0.055, 0.29), n=24, rows=4), paint('#4a5a5c', 'gem', rough=0.08), 0.4)
    it.add(pebbles([(0.35, 0.27, 0.035), (0.38, -0.2, 0.045), (-0.38, 0.05, 0.04), (0.02, 0.4, 0.028)]), paint(STONE, 'stone'), 0.4)
    it.finish()


@recipe('stone_column')
def stone_column():
    it = Piece('stone_column', tris=2400, turn=(0, 0, 0.4))
    wet = paint('#a08f78', 'stone', wash=1.0, rough=0.5, vary=0.12, edge=0.8)
    prof = [(0, 0), (0.36, 0), (0.31, 0.06), (0.235, 0.15), (0.17, 0.3), (0.115, 0.46), (0.075, 0.6), (0.07, 0.66), (0.1, 0.76), (0.165, 0.9), (0.24, 1.02), (0.31, 1.09), (0.3, 1.14), (0.2, 1.17), (0, 1.17)]
    fine = []
    for (r0, y0), (r1, y1) in zip(prof, prof[1:]):
        fine += [(r0 + (r1 - r0) * i / 4, y0 + (y1 - y0) * i / 4) for i in range(4)]
    o = lathe(fine + [prof[-1]], seg=72)

    def flute(p):
        a, r = math.atan2(p[2], p[0]), math.hypot(p[0], p[2])
        k = 1 + 0.1 * math.sin(a * 11 + p[1] * 2.5) * min(1, r * 6) * kit.smoothstep(1.12, 0.9, p[1]) + 0.05 * math.sin(a * 5 + 1 - p[1] * 3)
        return (p[0] * k + 0.05 * math.sin(p[1] * 2.7), p[1], p[2] * k + 0.02 * math.sin(p[1] * 4))
    kit.noise_displace(kit.deform(o, flute), 0.024, 0.07, 3)
    it.add(o, wet, 1.6)
    it.add(kit.noise_displace(kit.fuse([f.boulder((x, 1.12, z), r, sq=(1, 0.5, 1), seed=i, n=18) for i, (x, z, r) in enumerate(((0.05, 0.02, 0.27), (-0.17, 0.1, 0.17), (0.2, -0.16, 0.16)))], 0.016, 1), 0.03, 0.07, 5), wet, 0.7)
    more = [spire((math.cos(a) * d + 0.02, 1.07, math.sin(a) * d), h, 0.05, i, down=True, seg=10, rough=0.006) for i, (a, d, h) in enumerate(((0.3, 0.24, 0.3), (1.3, 0.26, 0.42), (2.2, 0.25, 0.24), (3.5, 0.24, 0.36), (4.4, 0.27, 0.2), (5.4, 0.25, 0.33)))]
    more += [spire((math.cos(a) * d, 0.0, math.sin(a) * d), h, 0.075, i + 9, seg=10, rough=0.008) for i, (a, d, h) in enumerate(((1.0, 0.36, 0.26), (1.7, 0.37, 0.15), (3.0, 0.36, 0.2), (5.2, 0.35, 0.17)))]
    it.add(kit.join(more, 'small'), wet, 1.7)
    it.finish()


@recipe('mushroom_tall')
def mushroom_tall():
    it = Piece('mushroom_tall', tris=2700, turn=(0, 0, 0.4), tex=384)
    stem, cap = paint('#b3a68e', 'skin', wash=1.0, vary=0.1), paint('#5a3a5e', 'skin', wash=0.95, vary=0.16, rough=0.4)
    lit = paint('#58e0c0', 'glow', emit=0.75)
    lean = lambda y: (0.1 * math.sin(y * 2.2), 0.03 * y)
    s = tube([(lean(y)[0], y, lean(y)[1]) for y in (0, 0.12, 0.35, 0.6, 0.85, 1.02)], [0.16, 0.115, 0.085, 0.078, 0.085, 0.1], seg=20, samples=6)
    it.add(kit.noise_displace(s, 0.012, 0.06, 2), stem, 1.1)
    # (the ragged skirt under the cap)
    top = (lean(1.0)[0], 1.0, lean(1.0)[1])
    it.add(sheet(lambda u, v: add((top[0], 0.83, top[2]), (math.cos(u * TAU) * (0.08 + 0.09 * v), -0.11 * v ** 1.5 - 0.02 * math.sin(u * TAU * 7) * v, math.sin(u * TAU) * (0.08 + 0.09 * v))), 48, 6, 0.008), stem, 0.8)
    dome = lathe([(0, 0.27), (0.1, 0.262), (0.22, 0.215), (0.33, 0.13), (0.4, 0.03), (0.42, -0.03), (0.4, -0.045), (0.36, -0.01), (0.1, 0.02), (0, 0.02)], seg=48)
    kit.deform(dome, lambda p: (p[0], p[1] + 0.02 * math.sin(math.atan2(p[2], p[0]) * 5) * (math.hypot(p[0], p[2]) / 0.42) ** 3, p[2]))
    before = len(it.parts)
    it.add(kit.noise_displace(dome, 0.015, 0.1, 5), cap, 1.4)
    fins = [plate([(0.09, -0.01), (0.37, -0.035), (0.385, -0.06), (0.25, -0.075), (0.1, -0.05)], 0.007, rot=(0, i / 34 * TAU, 0)) for i in range(34)]
    it.add(sheet(lambda u, v: (lambda a, w: (math.cos(a) * w, -0.035 - 0.075 * v - 0.016 * math.sin(a * 11) * v, math.sin(a) * w))(u * TAU, 0.385 + 0.062 * v + 0.018 * math.sin(u * TAU * 11) * v), 132, 4, 0.006), paint('#3fb89c', 'glow', emit=0.5), 2.0)
    it.add(kit.join(fins, 'gills'), lit, 1.2)
    it.add(lathe([(0.09, -0.02), (0.38, -0.042), (0.38, -0.03), (0.09, -0.005)], seg=40), lit, 0.6)
    rnd = random.Random(3)
    spots = []
    for i in range(15):
        a, d = i * 2.4, 0.06 + 0.32 * (i / 15) ** 0.6
        y = kit.curve([(0, 0.27), (0.1, 0.262), (0.22, 0.215), (0.33, 0.13), (0.4, 0.03)], d)
        spots.append(ball((math.cos(a) * d, y, math.sin(a) * d), rnd.uniform(0.018, 0.034), sq=(1, 0.45, 1), sub=2))
    it.add(kit.join(spots, 'warts'), paint('#d5c3ac', 'skin'), 0.5)
    f.tilt([p[0] for p in it.parts[before:]], rot=(-0.3, 0, -0.12), at=top)
    # its young round the foot
    for x, z, h, r in ((0.26, 0.2, 0.26, 0.1), (-0.24, 0.24, 0.17, 0.075), (0.3, -0.12, 0.14, 0.06), (-0.29, -0.1, 0.3, 0.09)):
        it.add(tube([(x * 0.8, 0, z * 0.8), (x, h * 0.5, z), (x, h, z)], [0.026, 0.017, 0.016], seg=8), stem, 0.4)
        it.add(lathe([(0, r * 0.75), (r * 0.6, r * 0.55), (r, 0), (r * 0.9, -r * 0.12), (0, r * 0.1)], c=(x, h, z), seg=18, rot=(z * 0.6, 0, -x * 0.6)), cap, 0.5)
        it.add(lathe([(r * 0.85, -r * 0.12), (r * 0.3, -r * 0.16), (r * 0.2, 0.0)], c=(x, h, z), seg=14, rot=(z * 0.6, 0, -x * 0.6)), lit, 0.3)
    it.add(kit.noise_displace(pool(0.36, 0.05, 5, 0.15, edge=2.2), 0.02, 0.06, 2), paint('#3f3a2e', 'stone', wash=1.0), 0.7)
    it.finish()


@recipe('mushroom_shelf')
def mushroom_shelf():
    it = Piece('mushroom_shelf', tris=3300, turn=(0, 0, 0.4))
    bark, raw = paint('#4a3f33', 'wood', wash=1.0, vary=0.1), paint('#8a6f4c', 'wood', wash=0.9)
    trunk = lathe([(0.0, 0.0), (0.33, 0.0), (0.25, 0.1), (0.21, 0.3), (0.2, 0.6), (0.195, 0.9), (0.2, 1.0), (0.13, 1.0), (0.12, 0.8), (0, 0.78)], seg=48)
    kit.subdiv(trunk, 1)

    def shape(p):
        a, r = math.atan2(p[2], p[0]), math.hypot(p[0], p[2])
        k = 1 + 0.07 * math.sin(a * 9 + p[1] * 1.5) + 0.05 * math.sin(a * 4 + 2)
        up = p[1] + max(0, p[1] - 0.72) * (0.55 * math.sin(a + 0.6) + 0.35 * math.sin(a * 5) + 0.18 * math.sin(a * 11))
        return (p[0] * k + 0.06 * p[1], up, p[2] * k)
    kit.noise_displace(kit.deform(trunk, shape), 0.02, 0.05, 3)
    pick(trunk, lambda x, y, z: y > 0.76 and math.hypot(x - 0.06 * y, z) < 0.18)
    it.add(trunk, [bark, raw], 1.5)
    it.add(kit.noise_displace(kit.join([tube([(math.cos(a) * 0.2, 0.16, math.sin(a) * 0.2), (math.cos(a) * 0.32, 0.06, math.sin(a) * 0.32), (math.cos(a + 0.2) * 0.44, 0.0, math.sin(a + 0.2) * 0.44)], [0.07, 0.05, 0.012], seg=8) for a in (0.4, 1.7, 2.9, 4.1, 5.3)], 'roots'), 0.012, 0.05, 6), bark, 0.7)
    tops = [paint('#c8641e', 'skin', wash=1.0, vary=0.1), paint('#8e3a14', 'skin', wash=1.0), paint('#ecc98a', 'skin', wash=0.6)]
    for i, (a, y, r) in enumerate(((1.35, 0.16, 0.21), (2.15, 0.3, 0.17), (1.0, 0.42, 0.2), (1.85, 0.55, 0.19), (0.75, 0.7, 0.16), (1.6, 0.83, 0.145), (4.4, 0.35, 0.17), (4.9, 0.62, 0.15), (3.2, 0.7, 0.13))):
        k = wobble(i + 2, 0.09, (3, 5, 8))

        def plank(u, v, r=r, k=k):
            b = (u - 0.5) * 3.3
            q = r * v * k(b)
            return (math.sin(b) * q * 1.12, 0.045 * (1 - v ** 2) + 0.012 * math.sin(b * 6) * v ** 3, math.cos(b) * q)
        o = sheet(plank, 36, 14, 0.026)
        pick(o, lambda x, yy, z, r=r: (2 if math.hypot(x / 1.12, z) > r * 0.86 else 1 if 0.42 < math.hypot(x / 1.12, z) / r < 0.6 else 0))
        c = (math.cos(a) * 0.165 + 0.06 * y, y, math.sin(a) * 0.165)
        it.add(kit.transform(o, rot=(-0.08, math.pi / 2 - a, 0), at=c), tops, 1.1)
    f.moss(it, [((0.24, 0.07, -0.12), 0.09), ((-0.2, 0.1, 0.2), 0.08), ((0.12, 0.98, -0.1), 0.06)])
    it.finish()


@recipe('puffball')
def puffball():
    it = Piece('puffball', tris=2500, turn=(0, 0, 0.4))
    white = paint('#d9d0bc', 'skin', wash=0.9, vary=0.1, rough=0.8)
    dark = paint('#4b3a26', 'skin', wash=0.6)
    it.add(kit.noise_displace(pool(0.42, 0.045, 7, 0.14, edge=2.2), 0.02, 0.07, 2), paint('#443c2c', 'stone', wash=1.0), 0.6)
    tan = paint('#a3875c', 'skin', wash=0.8)
    for c, r, s in (((-0.09, 0.27, -0.1), 0.275, 1), ((0.24, 0.16, 0.16), 0.165, 2), ((-0.17, 0.115, 0.28), 0.12, 3)):
        b = ball(c, r, sq=(1.06, 0.94, 1.0), sub=5)
        kit.deform(b, lambda p: (p[0], p[1] + (0.035 * r / 0.27) * math.exp(-((p[0] - c[0]) ** 2 + (p[2] - c[2]) ** 2) / (r * 0.3) ** 2) * (1 if p[1] > c[1] else 0), p[2]))
        for i in range(8):  # gathered folds at the foot
            a = i / 8 * TAU + s
            kit.crease(b, add(c, (math.cos(a) * r * 0.4, -r * 0.95, math.sin(a) * r * 0.4)), add(c, (math.cos(a) * r * 0.98, -r * 0.35, math.sin(a) * r * 0.98)), r * 0.16, r * 0.09)
        it.add(kit.noise_displace(b, 0.014, 0.1, s), white, 1.5)
        rnd = random.Random(s)
        warts = []
        for i in range(26):
            a, e = rnd.uniform(0, TAU), rnd.uniform(0.35, 1.2)
            d = (math.cos(a) * math.cos(e), math.sin(e), math.sin(a) * math.cos(e))
            warts.append(ball((c[0] + d[0] * r * 1.06, c[1] + d[1] * r * 0.95, c[2] + d[2] * r), r * rnd.uniform(0.03, 0.065), sub=2))
        it.add(kit.join(warts, 'warts'), tan, 0.0)
        t = (c[0], c[1] + r * 0.94 + 0.03 * r / 0.27, c[2])
        if s == 1:  # the open mouth, torn
            it.add(kit.join([plate([(-0.022, 0), (0.022, 0), (0.0, 0.05)], 0.008, at=add(t, (math.cos(a) * 0.04, -0.008, math.sin(a) * 0.04)), rot=(0.5, math.pi / 2 - a, 0)) for a in [i / 7 * TAU for i in range(7)]], 'lips'), tan, 0.7)
            it.add(ball(t, 0.036, sq=(1, 0.3, 1)), dark, 0.4)
            it.pivot('spores', t)
            puff = [ball(add(t, (rnd.gauss(0, 0.028) * (1 + k * 0.3), -0.01 + k * 0.022, rnd.gauss(0, 0.028) * (1 + k * 0.3))), rnd.uniform(0.007, 0.013), sub=1) for k in range(8) for _ in range(2)]
            it.add(kit.join(puff, 'puff'), paint('#c9a84e', 'skin', wash=0.3), 1.0, move='spores')
        else:
            it.add(ball(t, r * 0.13, sq=(1, 0.4, 1)), tan, 0.4)
    it.finish()


def strand(a, b, r=0.004, sag=0.0, seg=5):
    m = add(lerp(a, b, 0.5), (0, -sag, 0))
    return tube([a, m, b], r, seg=seg, samples=3)


def spider(k=1.0):
    """A small spider, its belly at y = 0, facing z."""
    parts = [ball((0, 0.018, -0.022), 0.02, sub=2), ball((0, 0.014, 0.006), 0.012, sub=2)]
    for s in (-1, 1):
        for j in range(4):
            z = 0.012 - j * 0.008
            out = 0.02 - j * 0.014
            parts.append(tube([(s * 0.008, 0.014, z), (s * 0.028, 0.034, z + out * 0.6), (s * 0.048, 0.0, z + out * 1.6)], [0.0035, 0.003, 0.002], seg=4, samples=1))
    return kit.transform(kit.join(parts, 'spider'), scale=k)


def cocoon(c, r, h, seed=1, wraps=9, rot=(0, 0, 0)):
    """A bundle wound in silk, standing at c: the body and its windings."""
    rnd = random.Random(seed)
    prof = lambda t: r * math.sin(math.pi * (0.06 + 0.88 * t)) ** 0.62 * (1.06 - 0.24 * t)
    body = lathe([(0, 0)] + [(prof(i / 20), i / 20 * h) for i in range(21)] + [(0, h)], seg=28)
    kit.noise_displace(body, r * 0.12, r * 0.55, seed)
    wind = []
    for i in range(wraps):
        t0, tilt, ph = 0.08 + 0.84 * i / wraps, rnd.uniform(-0.16, 0.16), rnd.uniform(0, TAU)
        pts = []
        for j in range(17):
            a = j / 16 * TAU
            t = min(0.98, max(0.02, t0 + tilt * math.sin(a + ph)))
            q = prof(t) * 1.03
            pts.append((math.cos(a) * q, t * h, math.sin(a) * q))
        wind.append(tube(pts, r * 0.045, seg=5, samples=1))
    out = [body, kit.join(wind, 'windings')]
    for o in out:
        kit.transform(o, rot=rot, at=c)
    return out


@recipe('spider_nest')
def spider_nest():
    it = Piece('spider_nest', tris=3000, turn=(0, 0, 0.35), tex=384)
    rock, web = paint(DARK, 'stone', wash=1.0), silk()
    sac = paint('#ddd3bd', 'skin', wash=1.0, vary=0.12)
    it.add(kit.join([f.boulder((-0.3, 0.2, -0.1), 0.25, sq=(0.7, 1.7, 0.9), seed=4, n=22), f.boulder((0.31, 0.15, -0.14), 0.22, sq=(0.75, 1.4, 1.0), seed=9, n=22), f.boulder((0.02, 0.06, -0.27), 0.2, sq=(1.5, 0.7, 0.7), seed=2), f.boulder((0.36, 0.03, 0.26), 0.08, seed=5), f.boulder((-0.34, 0.04, 0.27), 0.1, seed=6)], 'rocks'), rock, 0.9)
    eggs = (((0.0, 0.3, -0.03), 0.145, 1), ((-0.13, 0.13, 0.17), 0.1, 2), ((0.15, 0.12, 0.15), 0.115, 3), ((0.02, 0.09, 0.32), 0.075, 4))
    it.pivot('pulse', (0.15, 0.12, 0.15))
    for c, r, s in eggs:
        m = 'pulse' if s == 3 else None
        o = ball(c, r, sq=(0.92, 1.14, 0.92), sub=4, rot=(0.1 * s, 0, 0.12 * (s - 2)))
        it.add(kit.noise_displace(o, 0.012, 0.05, s), sac, 1.2, move=m)
        rnd = random.Random(s)
        wind = []
        for i in range(7):
            w = ring((0, 0, 0), r * 1.045, 0.0055, seg=20, rseg=5)
            kit.transform(w, rot=(rnd.uniform(0, 3), rnd.uniform(0, 3), 0), scale=(0.93, 1.13, 0.93), at=c)
            wind.append(w)
        it.add(kit.join(wind, 'wind'), web, 0.5, move=m)
    # one has hatched
    it.add(ball((0.04, 0.12, 0.385), 0.036, sq=(1.1, 0.9, 0.5), sub=3), paint('#171210', 'cloth', wash=0), 0.3)
    # a torn orb web between the rocks, and the threads that hold the sacs
    lines = []
    hub, rnd = (-0.02, 0.37, -0.02), random.Random(12)
    ends = [(math.cos(a) * (0.36 + 0.06 * math.sin(a * 3)), 0.37 + math.sin(a) * (0.36 if a < math.pi else 0.35), -0.06 + (0.2 if a > math.pi else 0.0) * -math.sin(a)) for a in [0.12 + i / 13 * TAU + rnd.uniform(-0.12, 0.12) for i in range(13)]]
    for e in ends:
        lines.append(strand(hub, e, 0.0045, 0.008))
    for q in range(1, 7):
        t = q / 6.6
        for k in range(13):
            if (q, k) in ((5, 2), (6, 2), (6, 3), (4, 8), (5, 8), (6, 8), (6, 9)):
                continue
            a, b = lerp(hub, ends[k], t), lerp(hub, ends[(k + 1) % 13], t + 0.02)
            m = lerp(lerp(a, b, 0.5), hub, 0.07)
            lines.append(tube([a, m, b], 0.0034, seg=4, samples=2))
    for a, b in (((-0.06, 0.42, 0.06), (-0.3, 0.62, -0.05)), ((0.07, 0.41, 0.04), (0.29, 0.47, -0.08)), ((-0.17, 0.2, 0.19), (-0.33, 0.32, 0.06)), ((0.2, 0.2, 0.17), (0.33, 0.27, 0.02)), ((-0.2, 0.08, 0.22), (-0.4, 0.0, 0.33)), ((0.23, 0.07, 0.2), (0.4, 0.0, 0.36)), ((0.03, 0.13, 0.36), (0.12, 0.0, 0.45)), ((-0.02, 0.1, 0.36), (-0.17, 0.0, 0.44))):
        for d in (-0.018, 0.018):
            lines.append(tube([add(a, (d * 0.4, 0, 0)), add(lerp(a, b, 0.5), (0, -0.02, 0)), add(b, (d, 0, d))], [0.009, 0.005, 0.006], seg=5, samples=2))
    it.add(kit.join(lines, 'web'), web, 1.3)
    it.add(strew(spider(), [((0.06, 0.0, 0.42), (0, 0.4, 0), 1.0), ((-0.1, 0.0, 0.41), (0, -1.0, 0), 0.8), ((0.29, 0.335, 0.0), (0.7, 2, 0), 1.1)]), paint('#1d1613', 'skin', rough=0.35), 1.0)
    it.finish()


@recipe('cocooned_victim')
def cocooned_victim():
    it = Piece('cocooned_victim', tris=2700, turn=(0, 0, 0.35), tex=384)
    web = silk(vary=0.1)
    it.add(kit.join([f.boulder((-0.04, 0.32, -0.29), 0.34, sq=(1.25, 1.65, 0.5), seed=11, n=26), f.boulder((0.32, 0.08, -0.12), 0.15, seed=5), f.boulder((-0.34, 0.06, 0.0), 0.12, seed=7)], 'rock'), paint(DARK, 'stone', wash=1.0), 0.7)
    before = len(it.parts)
    # a body wrapped where it stood: shoulders, a bowed head, arms crossed
    body = kit.fuse([limb((0, 0.16, 0), (0, 0.42, 0), 0.115, 0.15), limb((-0.12, 0.68, 0), (0.12, 0.68, 0), 0.115, 0.115), limb((0, 0.42, 0), (0, 0.66, 0.0), 0.15, 0.17), ball((0.02, 0.87, 0.045), 0.098, sq=(0.9, 1.1, 1)), limb((-0.18, 0.55, 0.06), (0.05, 0.5, 0.15), 0.05, 0.045), limb((0.0, 0.78, 0.0), (0.02, 0.9, 0.03), 0.09, 0.08)], 0.012, 2)
    # the face shows through
    for x, y, r, d in ((-0.015, 0.885, 0.026, -0.022), (0.052, 0.885, 0.026, -0.022), (0.02, 0.825, 0.03, -0.026), (0.02, 0.86, 0.02, 0.016)):
        kit.inflate(body, (x, y, 0.135), r, d)
    it.add(kit.noise_displace(body, 0.012, 0.04, 3), web, 1.7)
    rnd = random.Random(5)
    wind = []
    rad = [(0.112, 0.1), (0.13, 0.25), (0.165, 0.42), (0.21, 0.55), (0.24, 0.67), (0.2, 0.78), (0.11, 0.86)]
    for i in range(17):
        y0, tl, ph = 0.08 + 0.72 * i / 16, rnd.uniform(-0.09, 0.09), rnd.uniform(0, TAU)
        pts = []
        for j in range(17):
            a = j / 16 * TAU
            y = max(0.06, y0 + tl * math.sin(a + ph))
            r = kit.curve([(y_, r_) for r_, y_ in rad], y) + 0.004
            pts.append((math.cos(a) * r, y, math.sin(a) * r * (0.8 if y > 0.4 else 0.98)))
        wind.append(tube(pts, 0.0085, seg=5, samples=1))
    it.add(kit.join(wind, 'wind'), paint('#e2ddcf', 'cloth', wash=0.6), 1.1)
    it.add(boot((0.25, 0.25, 0), (0.05, -0.05, 0.045), 1.4), paint('#5e3a20', 'leather', wash=1.0), 0.8)
    f.tilt([p[0] for p in it.parts[before:]], rot=(-0.17, 0.1, 0.07), at=(0.0, 0.05, 0.1))
    ties = []
    for a, b in (((-0.19, 0.74, -0.02), (-0.44, 0.03, 0.12)), ((-0.15, 0.45, 0.07), (-0.38, 0.0, 0.36)), ((0.21, 0.74, -0.02), (0.44, 0.06, 0.02)), ((0.15, 0.45, 0.08), (0.42, 0.0, 0.32))):
        m = add(lerp(a, b, 0.62), (0, -0.05, 0))
        ties.append(tube([a, lerp(a, m, 0.5), m], [0.012, 0.0075, 0.0065], seg=5, samples=3))
        for q in (-0.07, -0.02, 0.05):  # each rope of silk frays into its footings
            ties.append(tube([m, lerp(m, add(b, (q * 0.5, 0, -q)), 0.5), add(b, (q, 0, -q * 1.2))], [0.005, 0.004, 0.007], seg=5, samples=2))
    it.add(kit.join(ties, 'ties'), web, 1.2)
    # his sword never left the belt far
    it.add(blade((0.36, 0.012, 0.02), (0.05, 0.012, 0.42), 0.045, 0.014), paint('#7b6a5c', 'metal', rough=0.5, wash=1.0), 0.4)
    it.finish()


def beetle(k=1.0):
    """A beetle on the floor, facing z."""
    parts = [ball((0, 0.02, -0.008), 0.026, sq=(0.85, 0.62, 1.2), sub=2), ball((0, 0.017, 0.03), 0.015, sub=2)]
    for s in (-1, 1):
        for j in (-1, 0, 1):
            parts.append(tube([(s * 0.012, 0.016, j * 0.016), (s * 0.032, 0.022, j * 0.022), (s * 0.044, 0.0, j * 0.03)], 0.003, seg=4, samples=1))
        parts.append(tube([(s * 0.006, 0.018, 0.042), (s * 0.014, 0.022, 0.06), (s * 0.003, 0.018, 0.066)], [0.004, 0.003, 0.001], seg=4, samples=1))
    return kit.transform(kit.join(parts, 'beetle'), scale=k)


@recipe('hive_mound')
def hive_mound():
    it = Piece('hive_mound', tris=2700, turn=(0, 0, 0.35), tex=384)
    earth, black = paint('#7a5638', 'stone', wash=1.0, vary=0.14, edge=0.7), paint('#140d08', 'cloth', wash=0, edge=0)
    lumps = [limb((0, 0.05, 0), (0.03, 0.62, -0.02), 0.27, 0.12), limb((0.03, 0.6, -0.02), (-0.03, 0.98, 0.0), 0.115, 0.05), limb((0.16, 0.05, 0.1), (0.21, 0.48, 0.08), 0.13, 0.05), limb((-0.17, 0.05, -0.05), (-0.23, 0.62, -0.08), 0.13, 0.055), limb((-0.08, 0.02, 0.18), (-0.12, 0.3, 0.21), 0.13, 0.055), limb((0.1, 0.02, -0.2), (0.13, 0.36, -0.23), 0.12, 0.05), ball((0, 0.0, 0), 0.38, sq=(1, 0.3, 1))]
    m = kit.fuse(lumps, 0.014, 1)
    kit.deform(m, lambda p: (p[0], max(0, p[1]), p[2]))
    kit.noise_displace(kit.noise_displace(m, 0.03, 0.07, 3), 0.014, 0.025, 6)
    from lib import surface
    tree = surface.bvh(m)
    holes, rims = [], []
    for a, y in ((1.2, 0.2), (1.75, 0.42), (0.85, 0.5), (1.5, 0.68), (2.4, 0.3), (0.2, 0.3), (2.0, 0.85), (3.0, 0.52), (4.0, 0.25), (4.6, 0.5), (5.4, 0.35), (5.0, 0.72), (1.1, 0.84), (0.5, 0.12)):
        d = (math.cos(a), 0, math.sin(a))
        hit = surface.cast(tree, (d[0], y, d[2]), (-d[0], 0, -d[2]))
        if not hit:
            continue
        p, n = hit
        r = 0.032 + 0.012 * math.sin(y * 40)
        kit.inflate(m, p, r * 2.2, 0.022)
        holes.append((p, n, r))
    mouths = []
    for p, n, r in holes:
        o = ball((0, 0, 0), r, sq=(1, 0.45, 1), sub=2)
        mouths.append(kit.aim(o, n, add(p, kit.mul(n, 0.017))))
    it.add(m, earth, 2.0)
    it.add(kit.join(mouths, 'holes'), black, 0.7)
    it.add(pebbles([(0.36, 0.22, 0.035), (0.4, -0.05, 0.028), (-0.3, 0.32, 0.034), (-0.4, 0.12, 0.026), (0.12, 0.42, 0.024), (-0.36, -0.24, 0.03)]), earth, 0.4)
    shell = paint('#2f7a58', 'gem', rough=0.35, edge=0.2, wash=0.2)
    it.pivot('walk', (0, 0, 0))
    it.add(strew(beetle(1.35), [((math.cos(a) * 0.41, 0.004, math.sin(a) * 0.41), (0, -a + s, 0), k) for a, s, k in ((1.1, 0, 1.0), (1.55, 0.2, 0.85), (2.9, 0, 1.0), (4.2, -0.2, 0.9), (5.6, 0.1, 1.0))]), shell, 1.0, move='walk')
    # and one coming and going at a hole
    p, n, _ = holes[1]
    it.pivot('climb', p)
    c = beetle(1.4)
    kit.aim_flat(c, n, add(p, kit.mul(n, 0.03)), (1, 0, 0))
    kit.transform(c, at=(0.0, -0.07, 0.03))
    it.add(c, shell, 1.0, move='climb')
    it.add(strew(beetle(1.0), [((-0.03, 1.0, 0.0), (0, 2.0, 0), 1.0)]), shell, 0.6)
    it.finish()


@recipe('fossil_wall')
def fossil_wall():
    it = Piece('fossil_wall', tris=2900, turn=(0, 0, 0.3))
    rock = kit.fuse([box((0, 0.42, -0.12), (1.74, 0.9, 0.44), bevel=0.08), f.boulder((-0.62, 0.5, -0.14), 0.4, sq=(0.75, 1.35, 0.6), seed=3, n=24), f.boulder((0.4, 0.55, -0.15), 0.46, sq=(1.1, 1.05, 0.56), seed=6, n=26), f.boulder((0.0, 0.1, 0.05), 0.4, sq=(2.1, 0.5, 0.8), seed=8, n=26)], 0.02, 1)
    kit.noise_displace(kit.noise_displace(rock, 0.05, 0.16, 2), 0.022, 0.05, 7)
    # the face that has been worked clear is lower than the rest, and smooth
    deep = 0.11

    def clear(p):
        k = kit.smoothstep(1.0, 0.86, math.hypot((p[0] - 0.02) / 0.84, (p[1] - 0.5) / 0.47)) if p[2] > 0 else 0
        return (p[0], max(0, p[1]), p[2] + (deep + 0.2 * (p[2] - deep) - p[2]) * k)
    kit.deform(rock, clear)
    it.add(rock, paint('#6b6253', 'stone', wash=1.0, vary=0.1), 1.3)
    bone = paint('#c4a878', 'bone', wash=1.0, edge=0.8)
    # the spine winds in on itself from the neck to the tail
    path = []
    for i in range(61):
        t = i / 60
        a = 2.5 - t * TAU * 1.42
        r = 0.4 * (1 - t) ** 0.8 + 0.05
        path.append((0.12 + math.cos(a) * r * 1.5, 0.5 + math.sin(a) * r * 0.95, t))
    P = [(x, y, deep + 0.03 - 0.012 * t) for x, y, t in path]
    verts, ribs = [], []
    for i in range(0, 60, 1):
        t = i / 60
        s = 0.046 * (1 - t) + 0.016
        d = kit.norm(kit.sub(P[i + 1], P[i]))
        n = (-d[1], d[0], 0)
        if i % 2 == 0 or i > 34:
            verts.append(ball(P[i], s, sub=2))
            verts.append(tube([P[i], add(P[i], (n[0] * s * 1.7, n[1] * s * 1.7, 0.01))], [s * 0.6, s * 0.2], seg=5, samples=1))
        if 3 <= i <= 38 and i % 2 == 0:
            L = 0.27 * math.sin(math.pi * (i - 1) / 41) ** 0.7
            q = [add(P[i], (-n[0] * L * k + d[0] * L * g, -n[1] * L * k + d[1] * L * g, h)) for k, g, h in ((0, 0, 0.01), (0.4, 0.05, 0.05), (0.78, 0.26, 0.045), (1.0, 0.55, 0.0))]
            ribs.append(tube(q, [0.02, 0.019, 0.016, 0.008], seg=6, samples=3))
    it.add(kit.join(verts, 'spine'), bone, 2.0)
    it.add(kit.join(ribs, 'ribs'), bone, 2.0)
    # a long toothed head at the spine's end
    hx, hy, hz = P[0]
    head = kit.fuse([ball((0, 0, 0), 0.115, sq=(1.1, 0.9, 0.75)), limb((-0.05, 0.015, 0), (-0.32, -0.045, 0.0), 0.085, 0.036, sq=0.8), limb((0.02, -0.075, 0), (-0.27, -0.16, 0.0), 0.04, 0.024), ball((-0.31, -0.03, 0), 0.042)], 0.009, 1)
    kit.inflate(head, (-0.045, 0.045, 0.085), 0.05, -0.05)
    kit.inflate(head, (-0.29, -0.01, 0.045), 0.02, -0.02)
    kit.inflate(head, (0.065, 0.02, 0.085), 0.035, -0.03)
    teeth = [spike((-0.08 - i * 0.03, -0.045 - i * 0.004, 0.025), (0, -1, 0.1), 0.045 - 0.012 * (i % 2), 0.0095, 5) for i in range(8)] + [spike((-0.09 - i * 0.032, -0.105 - i * 0.008, 0.015), (0, 1, 0.1), 0.03, 0.0075, 5) for i in range(6)]
    parts = [head, kit.join(teeth, 'teeth')]
    f.tilt(parts, rot=(0, 0, 0.5), at=(hx - 0.0, hy + 0.0, hz + 0.05))
    it.add(parts[0], bone, 1.3)
    it.add(parts[1], paint('#e0cfa4', 'bone'), 1.0)
    # one flipper, and the digger's leavings
    paw = []
    b = (-0.5, 0.42, 0)
    for i in range(5):
        a = -1.75 + i * 0.2
        e = [(b[0] + math.cos(a) * L, max(0.06, b[1] + math.sin(a) * L), deep + 0.05) for L in (0.04, 0.15, 0.23, 0.29)]
        paw += [limb(p, q, 0.018 - 0.003 * j, 0.013 - 0.002 * j, seg=6, rings=3) for j, (p, q) in enumerate(zip(e, e[1:]))]
    it.add(kit.join(paw, 'paw'), bone, 1.0)
    it.add(pebbles([(-0.7, 0.36, 0.05), (-0.5, 0.4, 0.035), (0.2, 0.38, 0.045), (0.62, 0.36, 0.06), (0.8, 0.3, 0.035), (0.4, 0.42, 0.028)], 4), paint('#7b7161', 'stone'), 0.4)
    it.finish()


@recipe('bone_nest')
def bone_nest():
    it = Piece('bone_nest', tris=3500, turn=(0, 0, 0.35))
    rnd = random.Random(6)
    bark, bone = paint('#54402c', 'wood', wash=1.0), paint(BONE, 'bone', wash=1.0)
    it.add(kit.noise_displace(pool(0.82, 0.06, 2, 0.07, edge=3), 0.03, 0.1, 3), paint('#4a3b28', 'fur', wash=1.0, vary=0.12), 0.7)
    sticks, bones = [], []
    for i in range(62):
        a = i / 62 * TAU * 2 + rnd.uniform(-0.1, 0.1)
        lv = i / 62
        R = 0.7 + rnd.uniform(-0.05, 0.05) - 0.04 * lv
        L = rnd.uniform(0.2, 0.32)
        y = 0.06 + 0.24 * lv + rnd.uniform(-0.03, 0.03)
        up = rnd.uniform(-0.07, 0.09)
        d = (-math.sin(a), 0, math.cos(a))
        o = (math.cos(a) * R, y, math.sin(a) * R)
        out = rnd.uniform(-0.08, 0.1)
        p, q = add(o, (d[0] * -L - math.cos(a) * 0.05, -up, d[2] * -L - math.sin(a) * 0.05)), add(o, (d[0] * L + math.cos(a) * out, up, d[2] * L + math.sin(a) * out))
        clampd = lambda c: (max(-0.92, min(0.92, c[0])), max(0.03, c[1]), max(-0.92, min(0.92, c[2])))
        p, q = clampd(p), clampd(q)
        if i % 5 == 2:
            bones.append(f.bone(p, q, 0.028))
        else:
            m = add(lerp(p, q, 0.5), (math.cos(a) * 0.05, 0.02, math.sin(a) * 0.05))
            sticks.append(tube([p, m, q], [0.026, 0.022, 0.009], seg=6, samples=3))
    it.add(kit.join(sticks, 'sticks'), bark, 1.9)
    it.add(kit.join(bones, 'bones'), bone, 1.7)
    # great ribs standing out of the rim
    it.add(kit.join([tube([(math.cos(a) * 0.72, 0.1, math.sin(a) * 0.72), (math.cos(a) * 0.86, 0.34, math.sin(a) * 0.86), (math.cos(a) * 0.72, 0.58, math.sin(a) * 0.72)], [0.032, 0.026, 0.006], seg=8) for a in (3.7, 4.05, 4.4, 4.75, 5.1)], 'ribs'), bone, 1.2)
    # hides thrown over it
    for a0, col, s in ((0.55, '#7a5a3a', 1), (2.5, '#4c3a30', 2), (5.75, '#8a7a5e', 3)):
        k = wobble(s, 0.2, (3, 5, 7))

        def hide(u, v, a0=a0, k=k, s=s):
            b, q = u * TAU, v * 0.27 * k(u * TAU)
            r, a = 0.62 + math.sin(b) * q * 1.15, a0 + math.cos(b) * q * 1.4
            y = kit.curve([(0.3, 0.085), (0.45, 0.13), (0.6, 0.33), (0.7, 0.385), (0.8, 0.3), (0.95, 0.06)], r)
            return (max(-0.94, min(0.94, math.cos(a) * r)), y + 0.02 * math.sin(a * 14 + r * 9), max(-0.94, min(0.94, math.sin(a) * r)))
        it.add(sheet(hide, 34, 9, 0.02), paint(col, 'fur', wash=1.0, vary=0.12), 1.0)
    # two shells, broken from within
    egg = paint('#b7bda0', 'bone', wash=0.7, vary=0.14, rough=0.4)
    inner = paint('#e4dcc2', 'bone', wash=0.6)
    for c, rot, s in (((-0.2, 0.27, 0.0), (0.35, 0.3, -0.3), 1), ((0.26, 0.22, 0.13), (1.25, -0.5, 0.2), 5)):
        def shell(u, v, s=s):
            a = u * TAU
            top = 0.62 + 0.07 * math.sin(a * 7 + s) + 0.05 * math.sin(a * 13) + 0.05 * math.sin(a * 2)
            e = v * top * math.pi * 0.86
            return (math.cos(a) * math.sin(e) * 0.2, -0.26 * math.cos(e), math.sin(a) * math.sin(e) * 0.2)
        o = sheet(shell, 52, 14, 0.012)
        pick(o, lambda x, y, z: 0)
        it.add(kit.transform(o, rot=rot, at=c), egg, 1.4)
        kit_in = sheet(lambda u, v: tuple(q * 0.94 for q in shell(u, v * 0.97)), 40, 10, 0.004)
        it.add(kit.transform(kit_in, rot=rot, at=c), inner, 0.8)
    bits = [kit.transform(sheet(lambda u, v: ((u - 0.5) * 0.1 * (1 - 0.5 * v), 0.012 * math.cos((u - 0.5) * 3), (v - 0.5) * 0.08), 4, 4, 0.01), rot=(0, rnd.uniform(0, 6), 0), at=(x, 0.075, z)) for x, z in ((0.05, 0.3), (-0.3, 0.27), (0.4, -0.05), (0.06, -0.2), (-0.05, 0.42))]
    it.add(kit.join(bits, 'bits'), egg, 0.8)
    f.skull(it, (-0.38, 0.13, 0.3), 0.075, rot=(-0.3, 0.5, 0.35), jaw=False, detail=0.9)
    it.finish()


def seg2(p, a, b):
    """Distance in the plane from p to the line a-b."""
    ax, ay, bx, by = p[0] - a[0], p[1] - a[1], b[0] - a[0], b[1] - a[1]
    t = max(0, min(1, (ax * bx + ay * by) / max(1e-9, bx * bx + by * by)))
    return math.hypot(ax - bx * t, ay - by * t)


def strokes(lines, p):
    """Is p inside a drawing of thick lines: [(a, b, radius at a, at b), ...]?"""
    for a, b, r0, r1 in lines:
        bx, by = b[0] - a[0], b[1] - a[1]
        t = max(0, min(1, ((p[0] - a[0]) * bx + (p[1] - a[1]) * by) / max(1e-9, bx * bx + by * by)))
        if math.hypot(p[0] - a[0] - bx * t, p[1] - a[1] - by * t) < r0 + (r1 - r0) * t:
            return True
    return False


def hand_lines(c, k, turn=0.0, flip=1):
    out = []
    P = lambda x, y: (c[0] + k * (flip * x * math.cos(turn) - y * math.sin(turn)), c[1] + k * (flip * x * math.sin(turn) + y * math.cos(turn)))
    out.append((P(0, -0.12), P(0, 0.12), 0.27 * k, 0.32 * k))
    for a, L in ((-0.32, 0.78), (-0.1, 0.92), (0.12, 0.88), (0.36, 0.7)):
        out.append((P(math.sin(a) * 0.3, 0.2), P(math.sin(a) * L * 1.1, 0.1 + math.cos(a) * L), 0.1 * k, 0.075 * k))
    out.append((P(0.15, -0.1), P(0.62, 0.22), 0.11 * k, 0.08 * k))
    return out


def beast_lines(c, k, horns='deer', flip=1):
    P = lambda x, y: (c[0] + flip * k * x, c[1] + k * y)
    out = [(P(-0.55, 0.05), P(0.0, 0.0), 0.17 * k, 0.16 * k), (P(0.0, 0.0), P(0.4, 0.1), 0.17 * k, 0.24 * k if horns == 'ox' else 0.17 * k)]
    head = P(0.86, 0.2) if horns == 'ox' else P(0.78, 0.5)
    out += [(P(0.42, 0.12), head, 0.17 * k, 0.07 * k), (head, (head[0] + flip * k * 0.14, head[1] - 0.08 * k), 0.075 * k, 0.04 * k)]
    for a, m, b in (((-0.55, 0.0), (-0.82, -0.28), (-1.05, -0.4)), ((-0.48, -0.02), (-0.6, -0.35), (-0.82, -0.56)), ((0.38, 0.0), (0.72, -0.24), (0.98, -0.2)), ((0.3, -0.02), (0.5, -0.36), (0.78, -0.5))):
        out += [(P(*a), P(*m), 0.085 * k, 0.05 * k), (P(*m), P(*b), 0.05 * k, 0.03 * k)]
    out.append((P(-0.68, 0.12), P(-0.88, 0.22), 0.035 * k, 0.025 * k))
    if horns == 'ox':
        out += [(P(0.8, 0.3), P(0.98, 0.44), 0.04 * k, 0.025 * k), (P(0.98, 0.44), P(0.94, 0.58), 0.025 * k, 0.012 * k)]
    else:
        out += [(P(0.74, 0.56), P(0.6, 0.86), 0.03 * k, 0.022 * k), (P(0.6, 0.86), P(0.66, 1.08), 0.022 * k, 0.015 * k), (P(0.65, 0.76), P(0.84, 0.94), 0.022 * k, 0.015 * k), (P(0.62, 0.86), P(0.42, 0.98), 0.022 * k, 0.014 * k)]
    return out


@recipe('cave_paintings')
def cave_paintings():
    it = Piece('cave_paintings', tris=2200, turn=(0, 0, 0.25))
    rock = kit.fuse([f.boulder((0, 0.42, -0.08), 0.5, sq=(0.9, 1.02, 0.36), seed=21, n=40), box((0.0, 0.4, -0.04), (0.8, 0.8, 0.2), bevel=0.05), f.boulder((0.26, 0.05, -0.02), 0.18, sq=(1, 0.7, 1), seed=4), f.boulder((-0.28, 0.05, 0.0), 0.16, sq=(1, 0.7, 1), seed=7)], 0.013, 1)
    kit.deform(rock, lambda p: (max(-0.46, min(0.46, p[0])), max(0, p[1]), min(p[2], 0.075 + max(0, 0.16 - p[1]) * 0.8)))
    kit.noise_displace(rock, 0.018, 0.12, 2)
    red = beast_lines((-0.14, 0.48), 0.18) + beast_lines((0.24, 0.35), 0.12)
    ochre = beast_lines((-0.17, 0.3), 0.17, 'ox')
    print_ = hand_lines((0.27, 0.6), 0.1, -0.2) + hand_lines((-0.29, 0.68), 0.07, 0.25, -1)
    sten = hand_lines((0.03, 0.695), 0.082, 0.05, -1)
    dots = [((-0.32 + i * 0.045, 0.175 + 0.01 * math.sin(i * 2)), (-0.32 + i * 0.045, 0.176 + 0.01 * math.sin(i * 2)), 0.013, 0.013) for i in range(12)]
    halo = wobble(4, 0.2, (3, 5, 11))

    def ink(x, y):
        x += 0.004 * math.sin(y * 90)
        p = (x, y)
        if strokes(print_ + red, p):
            return 1
        if strokes(ochre, p):
            return 2
        if math.hypot(x - 0.035, y - 0.71) < 0.118 * halo(math.atan2(y - 0.71, x - 0.035)) and not strokes(sten, p):
            return 1
        return 3 if strokes(dots, p) else None
    from lib import surface
    tree = surface.bvh(rock)

    def on(u, v):
        x, y = (u - 0.5) * 0.84, 0.1 + v * 0.72
        hit = surface.cast(tree, (x, y, 1.0), (0, 0, -1))
        return (x, y, (hit[0][2] if hit else -0.3) + 0.003)
    bm = bmesh.new()
    grid = [[bm.verts.new(kit.V(on(i / 230, j / 200))) for j in range(201)] for i in range(231)]
    for i in range(230):
        for j in range(200):
            m = ink((i + 0.5) / 230 * 0.84 - 0.42, 0.1 + (j + 0.5) / 200 * 0.72)
            if m is not None and all(grid[a][b].co.y < 0.02 for a in (i, i + 1) for b in (j, j + 1)):
                bm.faces.new((grid[i][j], grid[i + 1][j], grid[i + 1][j + 1], grid[i][j + 1])).material_index = m - 1
    bmesh.ops.delete(bm, geom=[v for v in bm.verts if not v.link_faces], context='VERTS')
    it.add(kit.obj_from_bm(bm, 'ink'), [paint('#8a2f1a', 'stone', wash=0.5, grain=0.5), paint('#c07a22', 'stone', wash=0.5, grain=0.5), paint('#2a211c', 'stone', wash=0.4, grain=0.5)], 0.0)
    it.add(rock, paint('#a3937a', 'stone', wash=0.9), 1.5)
    # the painter's things
    it.add(lathe([(0, 0), (0.05, 0), (0.08, 0.03), (0.07, 0.034), (0.045, 0.014), (0, 0.012)], c=(0.2, 0, 0.32), seg=18), paint('#6e6656', 'stone'), 0.6)
    it.add(ball((0.2, 0.016, 0.32), 0.052, sq=(1, 0.2, 1), sub=2), paint('#8a2f1a', 'skin'), 0.3)
    it.add(f.bone((0.02, 0.018, 0.36), (0.13, 0.018, 0.28), 0.014), paint(BONE, 'bone'), 0.6)
    it.add(pebbles([(-0.3, 0.25, 0.04), (0.38, 0.22, 0.05), (-0.14, 0.33, 0.026)]), paint('#8a3a20', 'stone'), 0.3)
    it.finish()


@recipe('hot_spring')
def hot_spring():
    it = Piece('hot_spring', tris=2600, turn=(0, 0, 0.4), tex=384)
    it.VIEW = (0.0, -1.0, 0.8)
    crust = paint('#957a3a', 'stone', wash=1.0, vary=0.16, edge=0.8)
    rnd = random.Random(8)
    # terraces of crust, one lip inside another
    base = lathe([(0.27, 0.05), (0.29, 0.13), (0.325, 0.135), (0.345, 0.105), (0.375, 0.1), (0.39, 0.065), (0.425, 0.06), (0.445, 0.02), (0.45, 0)], seg=90)
    k = wobble(3, 0.05, (3, 7, 11, 17))
    kit.deform(base, lambda p: (p[0] * k(math.atan2(p[2], p[0])), p[1], p[2] * k(math.atan2(p[2], p[0]))))
    kit.noise_displace(kit.subdiv(base, 1), 0.024, 0.045, 3)
    pick(base, lambda x, y, z: 1 if math.hypot(x, z) < 0.31 else 0)
    it.add(base, [crust, paint('#e6d9a8', 'stone', wash=0.7)], 1.3)
    rocks = []
    for i in range(9):
        a = i / 9 * TAU + 0.2
        if i in (1, 2):
            continue
        r = rnd.uniform(0.07, 0.11)
        rocks.append(f.boulder((math.cos(a) * 0.365, 0.1, math.sin(a) * 0.365), r, sq=(0.95, rnd.uniform(1.0, 1.6), 0.8), seed=i + 3, n=16))
    rk = kit.fuse(rocks, 0.013, 1)
    kit.deform(rk, lambda p: (max(-0.47, min(0.47, p[0])), p[1], max(-0.47, min(0.47, p[2]))))
    kit.noise_displace(rk, 0.012, 0.03, 5)
    pick(rk, lambda x, y, z: 1 if y < 0.13 + 0.035 * math.sin(x * 40 + z * 31) else 0)
    it.add(rk, [paint('#6a6256', 'stone', wash=1.0), crust], 1.6)
    water = pool(0.3, 0.006, 5, 0.03, c=(0, 0.095, 0), n=40, rows=12)
    kit.deform(water, lambda p: (p[0], p[1] + 0.005 * math.sin(math.hypot(p[0], p[2]) * 75), p[2]))
    pick(water, lambda x, y, z: 1 if math.hypot(x, z) < 0.13 else 0)
    it.add(water, [paint('#256a66', 'gem', rough=0.08), paint('#123e4a', 'gem', rough=0.08)], 1.0)
    foam = paint('#7fb0a8', 'gem', rough=0.12, edge=0.4)
    for m, spots in (('bubbles', ((0.05, 0.03, 0.035), (-0.06, 0.07, 0.022), (0.1, -0.05, 0.018), (0.0, -0.02, 0.016))), ('more', ((-0.1, -0.08, 0.03), (-0.03, -0.13, 0.017), (0.12, 0.11, 0.022), (-0.14, 0.02, 0.014)))):
        it.pivot(m, (0, 0.1, 0))
        it.add(kit.join([ball((x, 0.1, z), r, sub=2) for x, z, r in spots], m), foam, 1.0, move=m)
    it.finish()


@recipe('glow_worm_rock')
def glow_worm_rock():
    it = Piece('glow_worm_rock', tris=2500, turn=(0, 0, 0.35), tex=384)
    rock = kit.fuse([f.boulder((0.0, 0.3, -0.25), 0.3, sq=(1.3, 1.2, 0.65), seed=5, n=30), f.boulder((-0.02, 0.8, -0.06), 0.36, sq=(1.18, 0.52, 1.05), seed=12, n=34), f.boulder((0.3, 0.12, -0.1), 0.18, seed=3), f.boulder((-0.3, 0.45, -0.2), 0.22, sq=(0.7, 1.7, 0.8), seed=8, n=20)], 0.016, 1)
    kit.deform(rock, lambda p: (max(-0.46, min(0.46, p[0])), max(0, p[1]), min(0.4, max(-0.46, p[2]))))
    kit.noise_displace(rock, 0.025, 0.08, 3)
    it.add(rock, paint('#3f4648', 'stone', wash=1.0, vary=0.1, rough=0.6), 1.2)
    from lib import surface
    tree = surface.bvh(rock)
    rnd = random.Random(2)
    lines, beads = [], []
    for i in range(24):
        x, z = -0.32 + 0.64 * ((i * 0.618) % 1), rnd.uniform(0.0, 0.28)
        hit = surface.cast(tree, (x, 0.42, z), (0, 1, 0))
        if not hit:
            continue
        y = hit[0][1] + 0.01
        L = rnd.uniform(0.16, 0.4)
        lines.append(limb((x, y, z), (x, y - L, z), 0.0024, 0.0024, seg=4, rings=1))
        for j in range(int(L / 0.055)):
            beads.append(ball((x, y - 0.055 * (j + 1), z), 0.0085 if j < int(L / 0.055) - 1 else 0.0135, sub=1))
    it.add(kit.join(lines, 'threads'), paint('#7fae90', 'glow', emit=0.2), 0.6)
    it.add(kit.join(beads, 'lights'), paint('#8dff9a', 'glow', emit=1.7), 2.2)
    f.moss(it, [((0.12, 0.985, -0.08), 0.13), ((-0.2, 0.94, 0.05), 0.09), ((0.32, 0.25, -0.02), 0.07)], color='#3f5a3a')
    it.add(pool(0.24, 0.012, 4, 0.16, sq=(1.5, 1.0), c=(0, 0, 0.12)), paint('#1b3a34', 'gem', rough=0.06, emit=0.04), 0.5)
    it.finish()


@recipe('tree_root_mass')
def tree_root_mass():
    it = Piece('tree_root_mass', tris=4300, turn=(0, 0, 0.3))
    bark = paint('#5a4430', 'wood', wash=1.0, vary=0.1)
    rnd = random.Random(14)
    big, thin = [], []
    for i in range(8):
        x = -0.76 + i * 0.217 + rnd.uniform(-0.03, 0.03)
        r = (0.085, 0.05, 0.1, 0.045, 0.075, 0.11, 0.05, 0.08)[i]
        z = rnd.uniform(-0.1, 0.1)
        w = rnd.uniform(-0.16, 0.16)
        big.append(tube([(x * 0.94, 1.5, z), (x + w * 0.4, 1.2, z + 0.03), (x + w, 0.8, -z * 0.7), (x + w * 0.4, 0.4, z * 0.4), (x + w * 0.2 + 0.03, 0.1, z), (x + w * 0.3, 0.0, z * 1.3)], [r * 1.2, r, r * 0.86, r * 0.8, r * 1.1, r * 1.7], seg=12, samples=6))
        for s in (-1, 1):  # it splits at the floor
            q = (max(-0.92, min(0.92, x + w * 0.3 + s * 0.17)), 0.0, z + rnd.uniform(-0.2, 0.32))
            big.append(tube([(x + w * 0.35, 0.27, z * 0.6), (x + w * 0.3 + s * 0.08, 0.1, (z + q[2]) / 2), q], [r * 0.6, r * 0.5, r * 0.14], seg=8, samples=4))
    for i in range(15):
        x0, x1 = rnd.uniform(-0.8, 0.8), 0
        x1 = max(-0.88, min(0.88, x0 + rnd.uniform(-0.55, 0.55)))
        y0, y1 = rnd.uniform(0.9, 1.45), rnd.uniform(0.0, 0.5)
        r = rnd.uniform(0.013, 0.03)
        z = rnd.choice((-0.1, 0.12, 0.15))
        thin.append(tube([(x0, y0, z * 0.5), (x0 * 0.7 + x1 * 0.3, y0 * 0.72 + y1 * 0.28, z), (x0 * 0.3 + x1 * 0.7, y0 * 0.35 + y1 * 0.65, z * 1.1), (x1, y1, z * 0.6)], [r * 1.2, r, r * 0.9, r * 0.5], seg=7, samples=5))
    for i in range(12):  # hairs that reached nothing
        x, y = rnd.uniform(-0.8, 0.8), rnd.uniform(0.9, 1.35)
        thin.append(tube([(x, y, 0.06), (x + 0.02, y - 0.15, 0.17), (x - 0.02, y - rnd.uniform(0.28, 0.4), 0.15)], [0.012, 0.008, 0.002], seg=5, samples=3))
    it.add(kit.noise_displace(kit.join(big, 'roots'), 0.022, 0.06, 3), bark, 2.0)
    it.add(kit.noise_displace(kit.join(thin, 'thin'), 0.008, 0.03, 4), paint('#77603f', 'wood', wash=1.0), 2.0)
    # the earth they broke through, above and below
    sod = kit.fuse([f.boulder((x, 1.5 + d, 0.0), 0.2, sq=(1.25, 0.5, 1.0), seed=i + 2, n=18) for i, (x, d) in enumerate(((-0.7, 0), (-0.42, 0.03), (-0.14, -0.01), (0.14, 0.03), (0.42, 0.0), (0.7, 0.02)))], 0.022, 1)
    it.add(kit.noise_displace(sod, 0.04, 0.09, 2), paint('#3d3226', 'stone', wash=1.0), 0.9)
    it.add(kit.join([stone((x, 0.03, z), (0.26, 0.05, 0.22), rot=(rx, ry, rz), seed=i) for i, (x, z, rx, ry, rz) in enumerate(((-0.55, 0.3, 0.25, 0.3, 0.2), (0.1, 0.34, 0.2, -0.4, -0.24), (0.68, 0.26, 0.1, 0.6, 0.26), (-0.15, -0.3, -0.3, 0.2, 0.1)))], 'flags'), paint(STONE, 'stone'), 0.6)
    f.moss(it, [((0.3, 0.13, 0.12), 0.08), ((-0.36, 0.1, 0.14), 0.07), ((-0.72, 0.09, 0.14), 0.07)])
    it.finish()


@recipe('hermit_nook')
def hermit_nook():
    it = Piece('hermit_nook', tris=3400, turn=(0, 0, 0.4))
    rock, wood = paint(STONE, 'stone', wash=1.0), paint(OAK, 'wood', dirt=0.3)
    wall = stone((0, 0.5, -0.35), (0.9, 1.0, 0.14), seed=5, rough=0.025, bevel=0.05)
    kit.deform(wall, lambda p: (p[0] * (1 - 0.13 * max(0, p[1] - 0.4)), p[1] - max(0, p[1] - 0.6) * (0.16 + 0.22 * p[0]), p[2]))
    it.add(wall, rock, 0.8)
    marks = []
    rnd = random.Random(1)
    for row in range(4):
        for g in range(4 if row < 3 else 2):
            x, y = -0.33 + g * 0.13, 0.8 - row * 0.095
            if x > 0.05 and row > 1:
                continue
            for i in range(4):
                marks.append(limb((x + i * 0.02, y + rnd.uniform(-0.006, 0.006), -0.276), (x + i * 0.02 + 0.004, y + 0.06, -0.276), 0.0045, 0.0035, seg=5, rings=2))
            marks.append(limb((x - 0.016, y + 0.012, -0.275), (x + 0.078, y + 0.05, -0.275), 0.0045, 0.0035, seg=5, rings=2))
    it.add(kit.join(marks, 'tally'), paint('#ded6c2', 'stone', wash=0.1, grain=0.3), 0.0)
    # a crate on its side for a shelf
    c = (0.23, 0.0, -0.12)
    it.add(kit.join([box(add(c, (s * 0.17, 0.2, 0)), (0.024, 0.4, 0.26), bevel=0.005) for s in (-1, 1)] + [f.boards(add(c, (0, y, 0)), (0.36, 0.022, 0.26), 3, seed=i + 2) for i, y in enumerate((0.02, 0.2, 0.4))] + [f.boards(add(c, (0, 0.2, -0.13)), (0.36, 0.38, 0.016), 3, across='y', seed=6)], 'crate'), wood, 1.4)
    it.add(lathe([(0, 0), (0.045, 0), (0.062, 0.035), (0.05, 0.075), (0.034, 0.085), (0.04, 0.1), (0, 0.095)], c=(0.16, 0.212, -0.1), seg=18), paint('#7a4a34', 'stone'), 0.5)
    f.book(it, (0.3, 0.232, -0.1), (0.11, 0.035, 0.15), rot=(0, 0.3, 0), color='#2f4a3a', detail=0.5)
    it.add(lathe([(0, 0), (0.05, 0.0), (0.075, 0.03), (0.068, 0.032), (0.045, 0.01), (0, 0.01)], c=(0.2, 0.033, -0.06), seg=16), paint('#8d8a86', 'metal', rough=0.45), 0.4)
    # the tin lamp: a can with a cut front and a wire handle
    tin, L = paint('#8b8d8a', 'metal', rough=0.45, wash=1.0), (0.17, 0.412, -0.09)
    it.add(kit.join([lathe([(0, 0), (0.06, 0), (0.06, 0.016), (0.052, 0.02), (0, 0.02)], c=L, seg=20), sheet(lambda u, v: add(L, (math.sin((u - 0.5) * 4.2 + math.pi) * 0.056, 0.01 + 0.14 * v, math.cos((u - 0.5) * 4.2 + math.pi) * 0.056)), 18, 3, 0.006), lathe([(0.062, 0.15), (0.03, 0.18), (0.02, 0.2), (0, 0.2), (0, 0.19), (0.055, 0.146)], c=L, seg=20), tube([add(L, (-0.056, 0.15, 0)), add(L, (-0.05, 0.23, 0)), add(L, (0, 0.265, 0)), add(L, (0.05, 0.23, 0)), add(L, (0.056, 0.15, 0))], 0.0045, seg=5)], 'lamp'), tin, 1.0)
    f.candle(it, add(L, (0, 0.018, 0)), 0.045, 0.02)
    # the stool, three-legged, and a blanket on it
    s = (-0.18, 0.27, 0.14)
    it.add(kit.join([lathe([(0, -0.02), (0.13, -0.02), (0.138, 0.0), (0.13, 0.016), (0, 0.016)], c=s, seg=24)] + [limb(add(s, (math.cos(a) * 0.07, -0.01, math.sin(a) * 0.07)), (s[0] + math.cos(a) * 0.13, 0.0, s[2] + math.sin(a) * 0.13), 0.018, 0.014, seg=8, rings=3) for a in (0.5, 2.6, 4.7)], 'stool'), paint(OLD, 'wood', wash=1.0), 1.0)
    it.add(sheet(lambda u, v: (lambda x, z: (s[0] + x, s[1] + 0.024 - 1.5 * max(0, abs(z) - 0.115) + 0.006 * math.sin(x * 60), s[2] + (0.13 if z > 0 else -0.13) * min(1, abs(z) / 0.115)))((u - 0.5) * 0.17 + 0.02 * math.sin(v * 7), (v - 0.5) * 0.44), 14, 24, 0.012), paint('#5c4a5e', 'cloth', wash=1.0), 0.8)
    it.add(limb((-0.41, 0.0, 0.02), (-0.37, 0.8, -0.24), 0.017, 0.013, seg=7), wood, 0.5)
    it.finish()


# ---------------------------------------------------------------- on the floor


def cloth(fn, pattern, nu, nv, edge=0.012):
    """A flat patterned cloth, seen from above: fn(u, v) -> (x, y, z) lies on it, pattern(u, v) -> its paint, or
    None for a hole. Its rim comes down to the floor."""
    bm = bmesh.new()
    grid = [[bm.verts.new(kit.V(fn(i / nu, j / nv))) for j in range(nv + 1)] for i in range(nu + 1)]
    for i in range(nu):
        for j in range(nv):
            m = pattern((i + 0.5) / nu, (j + 0.5) / nv)
            if m is not None:
                bm.faces.new((grid[i][j], grid[i][j + 1], grid[i + 1][j + 1], grid[i + 1][j])).material_index = m
    lone = [v for v in bm.verts if not v.link_faces]
    bmesh.ops.delete(bm, geom=lone, context='VERTS')
    for v in {v for e in bm.edges if e.is_boundary for v in e.verts}:
        v.co.z = max(0.002, v.co.z - edge)
    return face_up(kit.obj_from_bm(bm, 'cloth'))


def tesserae(cells, y0, y1, slope=0.12):
    """Small tiles standing on a bed: [(four (x, z) corners, paint), ...]."""
    bm = bmesh.new()
    for q, m, lift in cells:
        cx, cz = sum(p[0] for p in q) / 4, sum(p[1] for p in q) / 4
        lo = [bm.verts.new(kit.V((x, y0, z))) for x, z in q]
        hi = [bm.verts.new(kit.V((x + (cx - x) * slope, y1 + lift, z + (cz - z) * slope))) for x, z in q]
        faces = [bm.faces.new(hi)] + [bm.faces.new((lo[i], lo[(i + 1) % 4], hi[(i + 1) % 4], hi[i])) for i in range(4)]
        for fc in faces:
            fc.material_index = m
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    return kit.shade_flat(kit.obj_from_bm(bm, 'tiles'))


def smear(path, y=0.01, seed=1, n=40, rough=0.25):
    """A flat streak along [(x, z, half width), ...]."""
    rnd = random.Random(seed)
    P = kit._spline([kit.V((x, 0, z)) for x, z, _ in path], 8)
    P = [kit.F(p) for p in P]
    W = [q[2] for q in path]
    wl, wr = wobble(seed, rough, (5, 9, 14, 23)), wobble(seed + 9, rough, (5, 9, 14, 23))
    m = len(P) - 1

    def at(u, v):
        t = u * m
        i = min(int(t), m - 1)
        p, d = lerp(P[i], P[i + 1], t - i), kit.norm(kit.sub(P[i + 1], P[i]))
        w = kit.curve([(k / (len(W) - 1), q) for k, q in enumerate(W)], u) * (wl if v < 0.5 else wr)(u * 5)
        s = (v - 0.5) * 2
        e = 1 - max(abs(s), kit.smoothstep(0.97, 1, u), kit.smoothstep(0.03, 0, u)) ** 6
        return (p[0] - d[2] * w * s, 0.002 + y * e, p[2] + d[0] * w * s)
    return skin(at, n, 8)


def shard(prof, a0, a1, y0, y1, thick=0.012, jag=0.12, seed=1, nu=8, nv=5):
    """A broken piece of a turned pot: the part of the profile [(radius, height), ...] between two angles and heights."""
    rnd = random.Random(seed)
    top = [rnd.uniform(-jag, jag) for _ in range(nu + 1)]
    bot = [rnd.uniform(-jag, jag) for _ in range(nu + 1)]
    sl = [rnd.uniform(-jag, jag) for _ in range(nv + 1)]
    sr = [rnd.uniform(-jag, jag) for _ in range(nv + 1)]
    table = sorted((y, r) for r, y in prof)

    def at(u, v):
        i, j = round(u * nu), round(v * nv)
        uu = u + sl[j] * (1 - u) + sr[j] * u
        vv = v + bot[i] * (1 - v) + top[i] * v
        y = y0 + (y1 - y0) * vv
        r = kit.curve(table, y)
        a = a0 + (a1 - a0) * uu
        return (math.cos(a) * r, y, math.sin(a) * r)
    o = sheet(at, nu, nv, thick)
    return o


def lay(o, at=(0, 0), turn=0.0, rot=(0, 0, 0)):
    """Turns a loose thing and sets it down on the floor at (x, z)."""
    c = kit.coords(o).mean(axis=0)
    kit.transform(o, rot=rot, pivot=kit.F(c), at=kit.mul(kit.F(c), -1))
    kit.transform(o, rot=(0, turn, 0))
    low = kit.coords(o)[:, 2].min()
    return kit.transform(o, at=(at[0], -low + 0.001, at[1]))


@recipe('rug_bear')
def rug_bear():
    it = on_floor('rug_bear', 2100, turn=0.35, tex=512)
    fur, pale = paint('#5a3a22', 'fur', wash=1.0, vary=0.14), paint('#8a6440', 'fur', wash=0.9)
    flat = lambda a, b, r0, r1: limb(a, b, r0, r1, sq=0.14, hint=(0, 1, 0), seg=16)
    y = 0.018
    pelt = kit.fuse([flat((0, y, -0.2), (0, y, 0.12), 0.235, 0.2), flat((0, y, 0.1), (0, y, 0.24), 0.15, 0.1)] + [flat((s * 0.12, y, z0), (s * (0.38 + d), y, z1), 0.1, 0.062) for s, z0, z1, d in ((1, 0.12, 0.27, 0.01), (-1, 0.12, 0.2, 0.02), (1, -0.24, -0.38, -0.02), (-1, -0.24, -0.36, 0.0))] + [flat((0, y, -0.4), (0.02, y, -0.44), 0.045, 0.025)], 0.0085, 1)
    kit.deform(pelt, lambda p: (p[0], max(0.0015, p[1] + 0.012 * math.sin(p[0] * 17 + 1) * math.sin(p[2] * 13)), p[2]))
    kit.noise_displace(pelt, 0.005, 0.02, 4)
    pick(pelt, lambda x, yy, z: 1 if abs(x + 0.015 * math.sin(z * 30)) < 0.028 and z < 0.18 else 0)
    it.add(pelt, [fur, paint('#38220f', 'fur', wash=1.0)], 1.0)
    head = kit.fuse([ball((0, 0.075, 0.3), 0.092, sq=(1.08, 0.82, 1)), limb((0, 0.07, 0.35), (0, 0.052, 0.435), 0.052, 0.036), limb((0, 0.03, 0.33), (0, 0.022, 0.415), 0.04, 0.026)] + [ball((s * 0.07, 0.142, 0.262), 0.031, sq=(1, 1, 0.55)) for s in (-1, 1)] + [ball((s * 0.075, 0.05, 0.3), 0.045) for s in (-1, 1)], 0.007, 1)
    for s in (-1, 1):
        kit.inflate(head, (s * 0.042, 0.115, 0.365), 0.024, -0.016)
        kit.inflate(head, (s * 0.07, 0.146, 0.276), 0.02, -0.016)
    kit.noise_displace(head, 0.006, 0.02, 2)
    pick(head, lambda x, yy, z: 1 if z > 0.375 and yy > 0.035 else 0)
    it.add(head, [fur, pale], 1.8)
    it.add(ball((0, 0.075, 0.468), 0.017, sq=(1.3, 0.8, 0.7)), paint('#120d0b', 'gem'), 0.4)
    it.add(ball((0.043, 0.113, 0.362), 0.0135), paint('#e0962a', 'gem', emit=0.25), 0.5)
    it.add(ball((-0.043, 0.112, 0.356), 0.0135), paint('#0c0806', 'cloth', wash=0), 0.4)
    claws = [spike((s * x + d * 0.022, 0.014, z), (s * 0.7 + d * 0.3, 0.1, zz), 0.045, 0.007, 5) for s, x, z, zz in ((1, 0.435, 0.29, 0.5), (-1, 0.44, 0.215, 0.35), (1, 0.4, -0.41, -0.6), (-1, 0.42, -0.385, -0.55)) for d in (-1, 0, 1)]
    claws = [kit.transform(o, scale=(0.95, 1, 1)) for o in claws]
    it.add(kit.join(claws, 'claws'), paint('#d8caa2', 'bone'), 0.8)
    it.add(kit.join([spike((s * 0.02, 0.044, 0.44), (0, -1, 0.1), 0.026, 0.006, 5) for s in (-1, 1)], 'fangs'), paint('#e8dcc0', 'bone'), 0.4)
    for i in (1, 2, 3, 4, 6):
        kit.transform(it.parts[i][0], scale=(1.28, 1.2, 1.0))
    it.finish()


def diamond(u, v, nu, nv):
    return abs((u * nu) % 1 - 0.5) + abs((v * nv) % 1 - 0.5)


@recipe('rug_burnt')
def rug_burnt():
    it = on_floor('rug_burnt', 1500, turn=0.4, tex=512)
    red, gold, blue, char, brown = paint('#6e2026', 'cloth', wash=0.8, vary=0.12), paint('#b08a48', 'cloth', wash=0.8), paint('#26405c', 'cloth', wash=0.8, vary=0.1), paint('#14100e', 'cloth', wash=0.6, edge=0.2), paint('#3a221a', 'cloth', wash=1.0)
    c, k, k2 = (0.12, 0.06), wobble(4, 0.4, (3, 5, 9, 14)), wobble(8, 0.35, (3, 5, 9, 14))

    def at(u, v):
        x, z = (u - 0.5) * 0.92, (v - 0.5) * 0.92
        d = math.hypot(x - c[0], z - c[1]) - 0.185
        return (x, 0.014 + 0.006 * math.sin(x * 19 + z * 5) + 0.022 * math.exp(-(d / 0.03) ** 2) + 0.05 * kit.smoothstep(0.28, 0.46, -x) * kit.smoothstep(0.26, 0.46, z), z)

    def pat(u, v):
        x, z = (u - 0.5) * 0.92, (v - 0.5) * 0.92
        a, d = math.atan2(z - c[1], x - c[0]), math.hypot(x - c[0], z - c[1])
        if d < 0.17 * k(a) or (abs(x) > 0.44 and math.sin(z * 170) * math.sin(z * 37) > 0.35) or math.hypot(x - 0.46, z + 0.3) < 0.08 * k(a * 2):
            return None
        if d < 0.21 * k(a) or math.hypot(x - 0.46, z + 0.3) < 0.105 * k(a * 2):
            return 3
        if d < 0.27 * k2(a):
            return 4
        e = 0.46 - max(abs(x), abs(z))
        if e < 0.022 or 0.115 < e < 0.13:
            return 1
        if e < 0.115:
            w = (z if abs(x) > abs(z) else x)
            return 1 if abs((w * 11) % 1 - 0.5) + abs((e - 0.068) / 0.09) < 0.42 else 2
        q = abs(x) + abs(z)
        if q < 0.3:
            return 1 if 0.255 < q or abs(q - 0.12) < 0.018 else 2
        return 1 if diamond(u, v, 9, 9) < 0.18 else 0
    it.add(cloth(at, pat, 130, 130), [red, gold, blue, char, brown], 1.0)
    rnd = random.Random(3)
    it.add(kit.join([kit.transform(plate([(-0.02, -0.012), (0.015, -0.016), (0.02, 0.01), (-0.01, 0.016)], 0.004, rot=(1.57, 0, 0)), rot=(rnd.uniform(-0.3, 0.3), rnd.uniform(0, 6), 0), at=(c[0] + rnd.uniform(-0.1, 0.1), 0.008, c[1] + rnd.uniform(-0.1, 0.1))) for _ in range(9)], 'flakes'), char, 0.6)
    it.add(pool(0.075, 0.008, 6, 0.3, c=(c[0] - 0.02, 0, c[1] + 0.01), n=26, rows=4), paint('#4a4643', 'skin', wash=1.0, rough=0.95), 0.5)
    it.finish()


@recipe('runner_red')
def runner_red():
    it = on_floor('runner_red', 1500, turn=0.5, tex=512)
    red, gold, warp, dark = paint('#7c1f22', 'cloth', wash=0.8, vary=0.14), paint('#a8843f', 'cloth', wash=0.8), paint('#8d7458', 'cloth', wash=0.9, vary=0.14), paint('#4c1418', 'cloth', wash=0.8)
    from mathutils import noise as mnoise
    wear = lambda x, z: mnoise.noise((x * 7, z * 3.2, 3.0)) + 0.55 * mnoise.noise((x * 24, z * 19, 1.0)) + 0.28 * math.exp(-(x / 0.12) ** 2)

    def at(u, v):
        x, z = (u - 0.5) * 0.6, (v - 0.5) * 1.88
        fold = 0.055 * math.exp(-((z - 0.42 - x * 0.35) / 0.045) ** 2)
        curl = 0.07 * kit.smoothstep(0.8, 0.94, z) * kit.smoothstep(0.05, 0.3, x)
        return (x + 0.02 * math.sin(z * 2.4), 0.014 + 0.005 * math.sin(z * 13 + x * 9) + fold + curl, z)

    def pat(u, v):
        x, z = (u - 0.5) * 0.6, (v - 0.5) * 1.88
        if abs(z) > 0.9 and math.sin(x * 260) > 0.1 + math.sin(x * 31) * 0.4:
            return None
        if abs(z) > 0.9 or (wear(x, z) > 0.5 and abs(x) < 0.25):
            return 2
        if abs(x) > 0.285 and math.sin(z * 90) + math.sin(z * 23) > 1.45:
            return None
        e = 0.3 - abs(x)
        if 0.03 < e < 0.05 or 0.085 < e < 0.095:
            return 1
        if 0.05 <= e <= 0.085:
            return 3
        d = abs(x) / 0.1 + abs((z * 3.3) % 1 - 0.5) * 2.2
        return 1 if 0.86 < d < 1.0 or d < 0.24 else 0
    it.add(cloth(at, pat, 80, 230), [red, gold, warp, dark], 1.0)
    it.finish()


STAR = ('#b8a47c', '#8e3426', '#27506a', '#d8c9a0', '#3a3530')


@recipe('mosaic_star')
def mosaic_star():
    it = on_floor('mosaic_star', 900, tex=512)
    rnd = random.Random(5)
    it.add(kit.noise_displace(kit.subdiv(lathe([(0, 0.014), (0.2, 0.014), (0.33, 0.014), (0.45, 0.014), (0.465, 0.0)], seg=64), 1), 0.006, 0.05, 2), paint('#8a8170', 'stone', wash=1.0), 1.0)
    cells = []
    for ring_ in range(13):
        r0, r1 = 0.02 + ring_ * 0.0335, 0.02 + (ring_ + 1) * 0.0335
        n = max(8, round(TAU * r1 / 0.036 / 8) * 8)
        for i in range(n):
            a0, a1 = i / n * TAU, (i + 1) / n * TAU
            am, rm = (a0 + a1) / 2, (r0 + r1) / 2
            gone = am % TAU < 1.45 + 0.35 * math.sin(rm * 30) and am > 0.12 * math.sin(rm * 21) and rm > 0.075
            if (gone and rnd.random() < 0.94) or rnd.random() < 0.02:
                continue
            w = abs(((am / TAU * 8) % 1) - 0.5) * 2  # 1 on a ray of the star, 0 between two
            big = (int(am / TAU * 8 + 0.5) % 2) == 0
            reach = (0.13 + (0.25 if big else 0.15) * max(0, w - 0.05) ** 1.5)
            if ring_ == 12:
                m = 2
            elif ring_ == 11:
                m = 3 if i % 2 else 4
            elif rm < 0.06:
                m = 3
            elif rm < reach:
                m = 1 if ((am / TAU * 8) % 1) < 0.5 else 3
            else:
                m = 2 if rm < reach + 0.05 else 0
            g = 0.0022
            ga = g / rm
            q = [(math.cos(a) * r, math.sin(a) * r) for a, r in ((a0 + ga, r0 + g), (a1 - ga, r0 + g), (a1 - ga, r1 - g), (a0 + ga, r1 - g))]
            cells.append((q, m, rnd.uniform(-0.002, 0.002)))
    it.add(tesserae(cells, 0.01, 0.024), [paint(c, 'stone', wash=0.5, vary=0.16, rough=0.55) for c in STAR], 0.0)
    loose = [([(x - s, z - s * 0.9), (x + s, z - s), (x + s * 0.9, z + s), (x - s, z + s * 0.8)], m, 0) for x, z, s, m in ((0.27, 0.24, 0.015, 1), (0.16, 0.33, 0.014, 3), (0.33, 0.14, 0.015, 0), (0.2, 0.17, 0.014, 2), (0.09, 0.4, 0.014, 1), (0.4, 0.3, 0.014, 3), (0.36, 0.38, 0.015, 2))]
    it.add(tesserae(loose, 0.0, 0.032, 0.05), [paint(c, 'stone', wash=0.5, vary=0.16, rough=0.55) for c in STAR], 1.0)
    it.finish()


@recipe('mosaic_serpent')
def mosaic_serpent():
    it = on_floor('mosaic_serpent', 700, tex=512, turn=0.25)
    from mathutils import noise as mnoise
    rnd = random.Random(7)
    it.add(kit.noise_displace(kit.subdiv(box((0, 0.006, 0), (0.93, 0.014, 0.93), bevel=0.005), 3), 0.004, 0.06, 3), paint('#867c68', 'stone', wash=1.0), 1.0)
    path = []
    for i in range(90):
        t = i / 89
        a = 0.45 + t * TAU * 1.5
        r = 0.335 - 0.235 * t
        path.append((math.cos(a) * r, math.sin(a) * r, 0.02 + 0.017 * kit.smoothstep(0, 0.35, t)))
    # (the head lies in the middle, the tail runs out to the corner)
    path = [(0.4, -0.1, 0.008), (0.375, 0.0, 0.012), (0.35, 0.08, 0.017)] + path
    hx, hz = path[-1][0], path[-1][1]
    dx, _, dz = kit.norm((hx - path[-6][0], 0, hz - path[-6][1]))
    cells = []
    N = 34
    for i in range(N):
        for j in range(N):
            x, z = (i + 0.5) / N * 0.92 - 0.46, (j + 0.5) / N * 0.92 - 0.46
            dust = mnoise.noise((x * 5, z * 5, 2.0)) + 0.4 * mnoise.noise((x * 15, z * 15, 5.0))
            if dust > 0.62 or rnd.random() < 0.015:
                continue
            e = 0.46 - max(abs(x), abs(z))
            p, q = (x - hx) * dx + (z - hz) * dz, (z - hz) * dx - (x - hx) * dz  # along and across the head
            best = min(((math.hypot(x - px, z - pz) / w, k, math.hypot(x - px, z - pz)) for k, (px, pz, w) in enumerate(path)), key=lambda q: q[0])
            if e < 0.027:
                m = 4
            elif e < 0.054:
                m = 3 if (i + j) % 2 else 1
            elif -0.05 < p < 0.075 and abs(q) < 0.078 - 0.55 * max(0, p):
                m = 5 if abs(p - 0.012) < 0.017 and 0.015 < abs(q) < 0.05 else 1
            elif 0.07 < p < 0.16 and abs(abs(q) - max(0, p - 0.11)) < 0.016:
                m = 8
            elif best[0] < 0.45:
                m = 6 if (best[1] // 4) % 3 == 0 else 2
            elif best[0] < 1.0:
                m = 2
            elif best[0] < 1.5 or best[2] < 0.02:
                m = 1
            else:
                m = 0
            if dust > 0.36 and m != 5:
                m = 7
            s = 0.92 / N / 2 - 0.0018
            jt = lambda: rnd.uniform(-0.0015, 0.0015)
            cells.append(([(x - s + jt(), z - s + jt()), (x + s + jt(), z - s + jt()), (x + s + jt(), z + s + jt()), (x - s + jt(), z + s + jt())], m, rnd.uniform(-0.002, 0.002)))
    cols = ('#c2b48e', '#152a4e', '#2f7098', '#d9cba4', '#4a4038', '#e0a030', '#7cc0c4', '#a29574', '#a02c22')
    it.add(tesserae(cells, 0.008, 0.021), [paint(c, 'stone', wash=0.5, vary=0.14, rough=0.5) for c in cols], 0.0)
    it.finish()


@recipe('grate_floor')
def grate_floor():
    it = on_floor('grate_floor', 1500, turn=0.35)
    rim = [stone((x, 0.012, z), (w, 0.034, d), seed=i, rough=0.006) for i, (x, z, w, d) in enumerate(((0, 0.385, 0.92, 0.14), (-0.02, -0.385, 0.88, 0.14), (0.385, 0, 0.14, 0.61), (-0.385, 0.01, 0.14, 0.6)))]
    it.add(kit.join(rim, 'rim'), paint(STONE, 'stone', wash=1.0), 0.9)
    it.add(skin(lambda u, v: ((u - 0.5) * 0.66, 0.004, (v - 0.5) * 0.66), 2, 2), paint('#050607', 'gem', rough=0.3, edge=0), 0.2)
    it.add(kit.join([smear([(-0.15, 0.06, 0.004), (-0.05, 0.085, 0.012), (0.08, 0.06, 0.009), (0.13, 0.075, 0.002)], 0.003, 3, 20), smear([(0.05, -0.1, 0.003), (0.13, -0.11, 0.007), (0.2, -0.1, 0.002)], 0.003, 5, 14)], 'gleam'), paint('#5fa0a8', 'glow', emit=0.5), 0.4)
    old = rust()
    bars = [box((0, 0.027, s * 0.3), (0.66, 0.022, 0.045), bevel=0.005) for s in (-1, 1)] + [box((s * 0.3, 0.027, 0), (0.045, 0.022, 0.6), bevel=0.005) for s in (-1, 1)]
    for i in range(7):
        x = -0.225 + i * 0.075
        if i == 4:  # one bar gave way
            bars.append(box((x + 0.006, 0.028, -0.2), (0.026, 0.02, 0.2), rot=(0, 0.05, 0), bevel=0.004))
            bars.append(tube([(x, 0.026, 0.29), (x + 0.004, 0.03, 0.2), (x + 0.03, 0.055, 0.1)], [0.014, 0.013, 0.01], seg=6))
        else:
            bars.append(box((x, 0.028, 0), (0.026, 0.02, 0.58), bevel=0.004))
    bars.append(box((0, 0.022, 0.0), (0.58, 0.014, 0.03), bevel=0.003))
    it.add(kit.join(bars, 'grate'), old, 1.5)
    it.add(rivets([(sx * 0.3, 0.04, sz * 0.3) for sx in (-1, 1) for sz in (-1, 1)], 0.018, 2), iron(), 0.5)
    f.moss(it, [((-0.33, 0.028, 0.34), 0.05), ((0.36, 0.028, -0.22), 0.045)])
    it.finish()


@recipe('manhole_cover')
def manhole_cover():
    it = on_floor('manhole_cover', 1500, turn=0.35, tex=512)
    it.add(kit.noise_displace(kit.subdiv(lathe([(0.36, 0.02), (0.375, 0.03), (0.45, 0.026), (0.465, 0.0)], seg=60), 1), 0.01, 0.05, 3), paint(STONE, 'stone', wash=1.0), 0.8)
    old = paint('#5d5550', 'metal', rough=0.55, wash=1.0, vary=0.12, metal=0.75)
    disc = lathe([(0, 0.032), (0.2, 0.032), (0.31, 0.032), (0.318, 0.042), (0.352, 0.042), (0.36, 0.034), (0.36, 0.012)], seg=64)
    it.add(disc, old, 1.1)
    bits = []
    for i in range(24):  # treads round the rim
        a = i / 24 * TAU
        bits.append(box((math.cos(a) * 0.268, 0.034, math.sin(a) * 0.268), (0.055, 0.012, 0.02), rot=(0, -a, 0), bevel=0.003))
    # the mark: a hammer under an arch of three waves, in a ring
    bits += [ring((0, 0.033, 0), 0.205, 0.008, seg=48, rseg=6)]
    bits += [box((0, 0.034, 0.045), (0.03, 0.014, 0.17), bevel=0.003), box((0, 0.034, -0.035), (0.13, 0.016, 0.055), bevel=0.004)]
    for j in range(2):
        for s in (-1, 1):
            bits.append(tube([(s * (0.045 + 0.027 * q), 0.034, 0.055 + j * 0.05 + 0.012 * math.sin(q * 2.2)) for q in range(5)], 0.007, seg=5, samples=2))
    bits += [tube([(x, 0.034, -0.105 - 0.02 * math.cos(x * 20)) for x in (-0.09, -0.045, 0, 0.045, 0.09)], 0.008, seg=5, samples=3)]
    it.add(kit.join(bits, 'mark'), old, 0.0)
    it.add(kit.join([lathe([(0, 0.022), (0.013, 0.021), (0.026, 0.014), (0.027, 0.0)], c=(math.cos(a) * 0.335, 0.041, math.sin(a) * 0.335), seg=6) for a in [i / 8 * TAU + 0.2 for i in range(8) if i != 5]], 'bolts'), iron(), 1.0)
    a = 5 / 8 * TAU + 0.2
    it.add(ball((math.cos(a) * 0.335, 0.043, math.sin(a) * 0.335), 0.018, sq=(1, 0.15, 1), sub=2), paint('#0e0b09', 'cloth', wash=0), 0.2)
    it.add(kit.transform(lathe([(0, 0.05), (0.013, 0.05), (0.013, 0.02), (0.026, 0.02), (0.026, 0.0), (0, 0)], seg=6), rot=(1.5, 0.6, 0), at=(-0.4, 0.05, -0.05)), iron(), 0.5)
    it.add(tube([(-0.03, 0.03, 0.235), (-0.035, 0.055, 0.24), (0.035, 0.055, 0.24), (0.03, 0.03, 0.235)], 0.009, seg=6), iron(), 0.6)
    it.finish()


def page(c, turn, size=(0.15, 0.2), seed=1, curl=0.03, kind='text', y=0.004):
    """A loose sheet written upon: (surface, its own list of paints)."""
    rnd = random.Random(seed)
    w, h = size
    tear = wobble(seed, 0.5, (2, 5, 9))
    lines = [rnd.uniform(0.55, 0.9) for _ in range(14)]
    ca, sa = math.cos(turn), math.sin(turn)
    e = rnd.uniform(0.6, 1.4)

    def at(u, v):
        x, z = (u - 0.5) * w, (v - 0.5) * h
        up = curl * (max(0, (u - 0.6) / 0.4) ** 2 * (0.4 + v) + 0.7 * max(0, (0.3 - v) / 0.3) ** 2 * e) + 0.006 * math.sin(u * 5 + seed) + 0.006
        return (c[0] + x * ca + z * sa, y + up, c[1] - x * sa + z * ca)

    def pat(u, v):
        if v > 0.93 + 0.05 * tear(u * 5) - (0.35 if kind == 'torn' else 0) - (0.2 * u if kind == 'torn' else 0):
            return None
        if kind == 'boot':
            x, z = (u - 0.5) * w, (v - 0.5) * h
            sole = strokes([((0.005, -0.06), (0.0, -0.005), 0.032, 0.03), ((0.0, 0.055), (0.0, 0.075), 0.026, 0.025)], (x, z))
            if sole and math.sin(z * 260) > -0.35:
                return 2
        if kind == 'map' and 0.1 < u < 0.9:
            q = abs(v - 0.45 - 0.2 * math.sin(u * 7))
            if q < 0.025 or (abs(u - 0.62) + abs(v - 0.7) < 0.07):
                return 1
            return 0
        row = v * 13
        if 0.12 < u < 0.12 + 0.76 * lines[int(row)] and 0.8 < row < 12 and row % 1 < 0.42 and math.sin(u * 60 + int(row) * 5) > -0.75:
            return 1
        return 0
    return cloth(at, pat, 30, 40, edge=0.0)


@recipe('papers_scattered')
def papers_scattered():
    it = on_floor('papers_scattered', 1500, tex=512, turn=0.2)
    ink, mud = paint('#4a3a2c', 'cloth', wash=0.2, edge=0, grain=0.2), paint('#3a2a1c', 'cloth', wash=0.6)
    tints = [paint(c, 'cloth', wash=0.5, grain=0.4, edge=0.6) for c in ('#d8c8a0', '#cbb78a', '#e2d6b4')]
    # blown from the left: they fan out along a curve
    spots = [(-0.36, 0.3, 0.3, 'text'), (-0.3, 0.1, 1.0, 'torn'), (-0.2, 0.27, 0.6, 'map'), (-0.12, -0.02, 1.4, 'text'), (-0.02, 0.17, -0.3, 'boot'), (0.05, -0.14, 0.9, 'text'), (0.17, 0.04, 0.2, 'torn'), (0.15, -0.31, 0.5, 'map'), (0.33, -0.16, 1.2, 'text'), (0.36, 0.12, 0.8, 'text'), (0.38, -0.36, -0.2, 'torn'), (-0.36, -0.24, 0.1, 'torn'), (0.22, 0.34, 2.0, 'text')]
    for i, (x, z, t, kind) in enumerate(spots):
        o = page((x, z), t, size=(0.15, 0.2) if i % 3 else (0.17, 0.215), seed=i + 2, curl=(0.02, 0.045, 0.07)[i % 3], kind=kind, y=0.003 + 0.0045 * (i % 4))
        it.add(o, [tints[i % 3], ink, mud], 1.0 if kind != 'boot' else 1.3)
    it.add(kit.noise_displace(ball((-0.06, 0.035, -0.32), 0.04, sub=3), 0.03, 0.025, 4), tints[0], 0.6)
    it.finish()


def pane(pts, thick=0.007):
    return plate(pts, thick, rot=(math.pi / 2, 0, 0))


@recipe('broken_glass')
def broken_glass():
    it = on_floor('broken_glass', 1300, turn=0.3)
    rnd = random.Random(12)
    green, clear = paint('#1d5a34', 'gem', rough=0.05, edge=0.6), paint('#6f8a8c', 'gem', rough=0.04, edge=0.6)
    piles = {0: [], 1: []}
    for i in range(40):
        a, d = rnd.uniform(0, TAU), 0.43 * rnd.random() ** 0.8
        s = rnd.uniform(0.02, 0.055) * (1.35 - d)
        n = rnd.choice((3, 3, 4))
        ph = rnd.uniform(0, TAU)
        pts = [(math.cos(ph + q / n * TAU + rnd.uniform(-0.4, 0.4)) * s * rnd.uniform(0.7, 1.7), math.sin(ph + q / n * TAU) * s * rnd.uniform(0.6, 1.1)) for q in range(n)]
        o = pane(pts)
        kit.transform(o, rot=(rnd.uniform(-0.3, 0.3), rnd.uniform(0, 6), rnd.uniform(-0.3, 0.3)))
        low = kit.coords(o)[:, 2].min()
        piles[i % 2].append(kit.transform(o, at=(math.cos(a) * d, 0.002 - low, math.sin(a) * d * 0.9)))
    it.add(kit.join(piles[0], 'green'), green, 1.3)
    it.add(kit.join(piles[1], 'clear'), clear, 1.3)
    # what is left of the bottle: its neck, and its foot with teeth of glass
    prof = [(0.028, 0.19), (0.021, 0.18), (0.021, 0.12), (0.05, 0.08), (0.058, 0.05), (0.058, 0.0)]
    neck = kit.join([shard(prof, 0, TAU, 0.075, 0.19, 0.006, 0.0, 3, 14, 6), ring((0, 0.18, 0), 0.026, 0.007, seg=14, rseg=6)], 'neck')
    kit.deform(neck, lambda p: (p[0], p[1] - (0.03 * math.sin(math.atan2(p[2], p[0]) * 5) if p[1] < 0.09 else 0), p[2]))
    it.add(lay(neck, (0.1, 0.12), 0.8, (1.57, 0, 0)), green, 1.2)
    foot = lathe([(0, 0.012), (0.045, 0.006), (0.058, 0.0), (0.062, 0.02), (0.06, 0.055), (0.054, 0.055), (0.054, 0.02), (0, 0.02)], seg=24)
    kit.deform(foot, lambda p: (p[0], p[1] + (0.045 * abs(math.sin(math.atan2(p[2], p[0]) * 3.5)) if p[1] > 0.05 else 0), p[2]))
    it.add(kit.transform(foot, at=(-0.13, 0, -0.06)), green, 1.2)
    it.finish()


AMPHORA = [(0.05, 0.0), (0.075, 0.05), (0.13, 0.17), (0.155, 0.28), (0.14, 0.38), (0.07, 0.45), (0.055, 0.52), (0.075, 0.56)]


@recipe('broken_pottery')
def broken_pottery():
    it = on_floor('broken_pottery', 1900, tex=512, turn=0.35)
    clay, black, cream = paint('#b0623a', 'stone', wash=0.9, vary=0.1), paint('#2e211c', 'stone', wash=0.7), paint('#d8b98a', 'stone', wash=0.7)
    paints = [clay, black, cream]

    def band(y):
        return 1 if 0.225 < y < 0.245 or 0.31 < y < 0.33 or 0.545 < y else 2 if 0.245 <= y <= 0.31 else 0

    def painted(o):
        return pick(o, lambda x, y, z: band(y))
    # the foot still stands, a jagged bowl
    foot = shard(AMPHORA, 0, TAU, 0.012, 0.14, 0.014, 0.0, 1, 44, 12)
    kit.deform(foot, lambda p: (p[0], p[1] + kit.smoothstep(0.05, 0.14, p[1]) * (0.04 * math.sin(math.atan2(p[2], p[0]) * 3) + 0.02 * math.sin(math.atan2(p[2], p[0]) * 8 + 1)), p[2]))
    it.add(kit.join([foot, lathe([(0, 0), (0.062, 0), (0.064, 0.014), (0.05, 0.022), (0, 0.022)], seg=26)], 'foot'), clay, 1.3)
    kit.transform(it.parts[-1][0], at=(-0.1, 0, -0.12))
    # neck, mouth and one handle, thrown clear
    neck = painted(shard(AMPHORA, 0, TAU, 0.42, 0.56, 0.014, 0.0, 2, 28, 8))
    before = [neck, tube([(0.058, 0.53, 0), (0.12, 0.53, 0), (0.15, 0.48, 0), (0.135, 0.41, 0)], 0.015, seg=8), tube([(-0.058, 0.53, 0), (-0.1, 0.535, 0)], [0.015, 0.012], seg=8)]
    for o in before:
        kit.transform(o, at=(0, -0.48, 0))
        kit.transform(o, rot=(1.45, 0, 0.0))
        kit.transform(o, rot=(0, -0.7, 0), at=(0.23, 0.075, 0.18))
    it.add(before[0], paints, 1.0)
    it.add(kit.join(before[1:], 'handles'), clay, 0.7)
    rnd = random.Random(4)
    for i, (x, z, a, y0, y1) in enumerate(((0.12, -0.12, 1.1, 0.18, 0.37), (-0.31, 0.12, 1.0, 0.2, 0.36), (0.02, 0.14, 0.9, 0.17, 0.34), (0.32, -0.2, 0.7, 0.22, 0.36), (-0.14, 0.33, 0.8, 0.21, 0.35), (-0.35, -0.28, 0.6, 0.2, 0.33), (0.1, -0.36, 0.7, 0.24, 0.38))):
        o = painted(shard(AMPHORA, 0, a, y0, y1, 0.013, 0.09, i + 3, 8, 7))
        it.add(lay(o, (x, z), rnd.uniform(0, 6), (rnd.uniform(-0.15, 0.15), 0, (1 if i % 3 else -1) * 1.5)), paints, 0.8)
    crumbs = [kit.transform(pane([(-0.02, -0.012), (0.018, -0.014), (0.012, 0.016), (-0.012, 0.014)], 0.01), rot=(0, rnd.uniform(0, 6), 0), scale=rnd.uniform(0.6, 1.3), at=(rnd.uniform(-0.4, 0.42), 0.007, rnd.uniform(-0.38, 0.42))) for _ in range(14)]
    it.add(kit.join(crumbs, 'crumbs'), clay, 0.7)
    it.finish()


@recipe('coins_spilled')
def coins_spilled():
    it = on_floor('coins_spilled', 1400, turn=0.3)
    rnd = random.Random(9)
    copper, green = paint('#a8623a', 'metal', rough=0.4, wash=1.0, vary=0.14), paint('#5d7a66', 'metal', rough=0.6, metal=0.4, wash=1.0)
    r = 0.036
    coin = kit.join([lathe([(0, 0.006), (r * 0.76, 0.006), (r * 0.82, 0.01), (r, 0.01), (r, 0.0), (0, 0.0)], seg=18), ball((0, 0.006, 0.004), r * 0.42, sq=(0.75, 0.16, 1), sub=2), box((0, 0.008, -0.016), (r * 0.9, 0.004, 0.006))], 'coin')
    trail = [(-0.2, 0.18), (-0.13, 0.1), (-0.17, 0.02), (-0.04, 0.09), (0.03, 0.0), (0.02, -0.12), (0.14, -0.05), (0.21, -0.17), (0.31, -0.13), (0.37, -0.28), (-0.09, 0.22), (-0.27, 0.05)]
    spots = [((x, 0.001 + 0.0 * i, z), (0, rnd.uniform(0, 6), 0), rnd.uniform(0.85, 1.1)) for i, (x, z) in enumerate(trail)]
    spots += [((-0.155, 0.012, 0.125), (0.18, 1.0, 0.1), 1.0), ((-0.06, 0.011, 0.075), (0.0, 2.0, 0.22), 0.95)]
    o2 = kit.copy(coin)
    it.add(strew(coin, spots[::3] + spots[1::3]), copper, 1.0)
    it.add(strew(o2, spots[2::3]), green, 1.0)
    # the purse that split
    purse = kit.fuse([ball((-0.33, 0.045, 0.3), 0.085, sq=(1.15, 0.52, 0.95)), limb((-0.28, 0.045, 0.24), (-0.235, 0.035, 0.19), 0.045, 0.022), ball((-0.22, 0.03, 0.175), 0.04, sq=(1.1, 0.5, 1))], 0.008, 1)
    kit.deform(purse, lambda p: (p[0], max(0.001, p[1]), p[2]))
    it.add(kit.noise_displace(purse, 0.016, 0.035, 3), paint('#5e4028', 'leather', wash=1.0), 0.8)
    it.add(tube([(-0.27, 0.075, 0.2), (-0.21, 0.05, 0.25), (-0.12, 0.006, 0.31), (-0.06, 0.006, 0.28), (0.0, 0.006, 0.33)], 0.0055, seg=5), paint('#a08a5e', 'cloth'), 0.5)
    it.finish()


def card(c, turn, sign, y=0.004, lift=0.0, back=False):
    """A playing card: `sign` picks its suit and count."""
    W, H = 0.125, 0.185
    ca, sa = math.cos(turn), math.sin(turn)
    suit, count = sign
    pips = {1: [(0, 0)], 2: [(0, -0.05), (0, 0.05)], 3: [(0, -0.055), (0, 0), (0, 0.055)], 4: [(-0.027, -0.045), (0.027, -0.045), (-0.027, 0.045), (0.027, 0.045)]}[count]
    k = 0.036 if count == 1 else 0.019

    def pip(x, z):
        x, z = x / k, z / k
        if suit == 0:  # a cup
            return (z < 0.1 and z > -0.8 and abs(x) < 0.8 * math.sqrt(max(0, 1 - max(0, z + 0.4) ** 2 * 2))) or (abs(x) < 0.14 and -0.1 < z < 0.8) or (abs(z - 0.8) < 0.15 and abs(x) < 0.5)
        if suit == 1:  # a sun
            return math.hypot(x, z) < (0.95 if math.cos(math.atan2(z, x) * 8) > 0 else 0.5)
        if suit == 2:  # a moon
            return math.hypot(x, z) < 0.95 and math.hypot(x - 0.45, z) > 0.75
        return abs(x) + abs(z) * 0.62 < 0.7  # a blade

    def at(u, v):
        x, z = (u - 0.5) * W, (v - 0.5) * H
        return (c[0] + x * ca + z * sa, y + 0.004 + 0.05 * lift * u ** 2 + 0.004 * math.sin(u * 3), c[1] - x * sa + z * ca)

    def pat(u, v):
        x, z = (u - 0.5) * W, (v - 0.5) * H
        ex, ez = W / 2 - abs(x), H / 2 - abs(z)
        if ex + ez < 0.012:
            return None
        e = min(ex, ez)
        if back:
            return 0 if e < 0.01 or abs(abs(x) / 0.045 + abs(z) / 0.07 - 1) < 0.09 or diamond(u, v, 5, 8) < 0.16 else 3
        if 0.007 < e < 0.0105:
            return 3
        for px, pz in pips:
            if pip(x - px, (z - pz) * (-1 if pz > 0.01 else 1)):
                return 1 if suit in (0, 1) else 2
        return 0
    return cloth(at, pat, 36, 52, edge=0.002)


@recipe('playing_cards')
def playing_cards():
    it = on_floor('playing_cards', 900, tex=512, turn=0.12)
    paints = [paint('#dccfae', 'cloth', wash=0.5, grain=0.3), paint('#a02a20', 'cloth', wash=0.2, grain=0.2), paint('#26221f', 'cloth', wash=0.2, grain=0.2), paint('#7a2c30', 'cloth', wash=0.3, grain=0.2)]
    back = [paints[0], paints[1], paints[2], paint('#28456a', 'cloth', wash=0.3, grain=0.2)]
    # the losing hand, thrown down open
    for i, (x, z, t, s, up) in enumerate(((-0.33, 0.2, 0.55, (0, 2), 0), (-0.21, 0.13, 0.25, (2, 3), 0), (-0.08, 0.13, -0.05, (3, 1), 0.3), (0.05, 0.18, -0.4, (1, 4), 0), (0.2, 0.32, -1.1, (2, 2), 0.5))):
        it.add(card((x, z), t, s, y=0.002 + 0.004 * i, lift=up), paints, 1.0)
    # the winner's: a neat fan, its faces to the floor
    for i in range(4):
        t = 0.45 - i * 0.24
        it.add(card((0.09 + i * 0.075, -0.26 - 0.012 * abs(i - 1.5)), t, (0, 1), y=0.002 + 0.004 * i, back=True), back, 1.0)
    it.add(card((-0.31, -0.27), 1.9, (0, 1), lift=0.4, back=True), back, 1.0)
    # his stake: a chipped die
    it.add(kit.join([box((-0.12, 0.022, -0.12), (0.042, 0.042, 0.042), rot=(0, 0.6, 0), bevel=0.007)], 'die'), paint('#d2c39c', 'bone'), 0.8)
    it.add(kit.join([ball((-0.12 + dx * math.cos(0.6) + dz * math.sin(0.6), 0.0425, -0.12 - dx * math.sin(0.6) + dz * math.cos(0.6)), 0.0042, sub=1) for dx in (-0.01, 0.01) for dz in (-0.01, 0.01)], 'spots'), paints[2], 0.0)
    it.finish()


@recipe('blood_trail')
def blood_trail():
    it = on_floor('blood_trail', 1300, turn=0.3)
    old, thick = paint('#33100c', 'stone', wash=0.6, vary=0.16, rough=0.7, edge=0.1), paint('#260806', 'stone', wash=0.5, vary=0.14, rough=0.55, edge=0.1)
    # two heels and what hung between them
    for i, p in enumerate(([(-0.45, 0.34, 0.012), (-0.25, 0.3, 0.022), (-0.05, 0.16, 0.026), (0.12, 0.02, 0.03)], [(-0.44, 0.17, 0.006), (-0.3, 0.18, 0.02), (-0.12, 0.06, 0.024), (0.04, -0.08, 0.03)], [(-0.33, 0.25, 0.004), (-0.2, 0.22, 0.034), (-0.04, 0.09, 0.05), (0.1, -0.05, 0.07)], [(-0.46, 0.255, 0.01), (-0.4, 0.255, 0.014), (-0.36, 0.25, 0.003)])):
        it.add(smear(p, 0.005 + 0.001 * i, i + 2, 44, 0.45), old, 0.9)
    it.add(pool(0.2, 0.011, 5, 0.22, sq=(1.05, 0.9), c=(0.2, 0, -0.13), n=44, rows=8, edge=14), thick, 1.0)
    it.add(pool(0.12, 0.006, 8, 0.3, sq=(1.2, 0.7), c=(0.33, 0, -0.3), n=30, rows=6, edge=12), old, 0.6)
    rnd = random.Random(4)
    drops = [pool(r, 0.006, i, 0.2, c=(x, 0, z), n=12, rows=2, lobes=(2, 3)) for i, (x, z, r) in enumerate(((-0.1, 0.33, 0.018), (0.08, 0.2, 0.024), (0.2, 0.14, 0.013), (-0.25, -0.02, 0.02), (-0.13, -0.14, 0.014), (0.42, -0.02, 0.02), (0.38, 0.08, 0.012), (0.02, -0.3, 0.017), (0.1, -0.38, 0.012), (-0.36, 0.42, 0.013)))]
    it.add(kit.join(drops, 'drops'), old, 0.9)
    # a hand that tried to hold on
    fingers = [smear([(a[0], a[1], r0), (b[0], b[1], r1)], 0.006, i + 11, 10, 0.15) for i, (a, b, r0, r1) in enumerate(hand_lines((0.27, 0.27), 0.12, -2.3))]
    it.add(kit.join(fingers, 'hand'), old, 0.8)
    it.finish()


@recipe('claw_marks')
def claw_marks():
    it = on_floor('claw_marks', 1700, tex=512, turn=0.15)
    flags = [stone((-0.235, 0.016, 0.02), (0.455, 0.042, 0.9), seed=3, rough=0.008, voxel=0.0062), stone((0.235, 0.014, -0.17), (0.45, 0.042, 0.52), seed=6, rough=0.008, voxel=0.0062), stone((0.235, 0.013, 0.28), (0.45, 0.04, 0.35), seed=9, rough=0.008, voxel=0.0062)]
    paths = []
    for i in range(4):
        z = -0.24 + i * 0.125
        paths.append([(0.4 - 0.05 * abs(i - 1.2), z - 0.05), (0.14, z + 0.0), (-0.12, z + 0.07), (-0.38 + 0.06 * abs(i - 1.6), z + 0.19)])
    lines = [[kit.F(p) for p in kit._spline([kit.V((x, 0, z)) for x, z in p], 8)] for p in paths]

    def depth(x, z):
        best = 0
        for L in lines:
            for q, (a, b) in enumerate(zip(L, L[1:])):
                t = (q + 0.5) / (len(L) - 1)
                w = 0.029 * math.sin(math.pi * min(1, t * 0.93 + 0.1)) ** 0.6 + 0.002
                d = seg2((x, z), (a[0], a[2]), (b[0], b[2]))
                if d < w * 1.6:
                    best = max(best, 1 - d / w) if d < w else best if best > 0 else -0.08 * (1.6 - d / w)
        return best
    for i, o in enumerate(flags):
        kit.deform(o, lambda p: (p[0], p[1] - 0.034 * max(-0.3, depth(p[0], p[2])) if p[1] > 0.02 else p[1], p[2]))
        kit.deform(o, lambda p: (p[0], max(0.001, p[1]), p[2]))
        pick(o, lambda x, y, z: 1 if depth(x, z) > 0.4 else 2 if 0.12 < depth(x, z) else 0)
        it.add(o, [paint(('#827a6c', '#786f62', '#8b8375')[i], 'stone', wash=1.0), paint('#1c1815', 'stone', wash=1.0, edge=0.2), paint('#978d7c', 'stone', wash=0.6)], 1.0)
    it.add(pebbles([(-0.38, 0.03, 0.02), (-0.32, 0.4, 0.026), (-0.4, 0.33, 0.016), (-0.2, 0.36, 0.018), (0.1, 0.3, 0.014), (-0.25, -0.12, 0.015), (0.3, 0.2, 0.017)]), paint('#a09683', 'stone'), 0.4)
    for o, *_ in it.parts[-1:]:
        kit.transform(o, at=(0, 0.034, 0))
    it.add(kit.transform(spike((0, 0, 0), (-1, 0.12, 0.25), 0.085, 0.015, 7), at=(-0.17, 0.05, 0.255)), paint('#2a2320', 'gem', rough=0.3), 0.8)
    it.finish()


@recipe('footprints_ash')
def footprints_ash():
    it = on_floor('footprints_ash', 1700, tex=512, turn=0.12)
    ash, pressed = paint('#7b766f', 'skin', wash=0.8, vary=0.1, edge=0.3, rough=0.95), paint('#38332f', 'stone', wash=0.8)
    # left, right, left, right, and then nothing
    steps = [(-0.36, 0.14, -1), (-0.165, 0.0, 1), (0.03, 0.12, -1), (0.225, -0.02, 1)]

    def foot(x, z, side):
        """A bare foot walking towards +x: its lines in the plane."""
        q = lambda a, b: (x + a, z + side * b)
        out = [(q(-0.07, 0.0), q(-0.055, 0.0), 0.029, 0.029), (q(-0.055, 0.008), q(0.03, 0.01), 0.02, 0.03), (q(0.03, 0.0), q(0.035, 0.012), 0.032, 0.03)]
        for i, (a, b, r) in enumerate(((0.099, -0.03, 0.0165), (0.107, -0.001, 0.0115), (0.1, 0.022, 0.0105), (0.087, 0.042, 0.0095), (0.069, 0.058, 0.0085))):
            out.append((q(a, b), q(a, b + 0.0001), r, r))
        return out
    lines = [l for s in steps for l in foot(*s)]
    k = wobble(6, 0.12, (3, 5, 9, 14, 23))
    from mathutils import noise as mnoise

    def at(u, v):
        x, z = (u - 0.5) * 0.93, (v - 0.5) * 0.66 + 0.06
        y = 0.021 + 0.006 * mnoise.noise((x * 11, z * 11, 0)) + 0.003 * mnoise.noise((x * 40, z * 40, 0))
        near = min((seg2((x, z), a, b) - r0 for a, b, r0, r1 in lines))
        return (x, y - 0.015 * kit.smoothstep(0.004, -0.006, near) + 0.003 * math.exp(-((near - 0.006) / 0.005) ** 2) - 0.019 * kit.smoothstep(0.72, 0.97, math.hypot((z - 0.06) / 0.3, x / 0.45) / k(math.atan2((z - 0.06) / 0.3, x / 0.45))), z)

    def pat(u, v):
        x, z = (u - 0.5) * 0.93, (v - 0.5) * 0.66 + 0.06
        a = math.atan2((z - 0.06) / 0.3, x / 0.45)
        if math.hypot((z - 0.06) / 0.3, x / 0.45) > 0.96 * k(a):
            return None
        return 1 if strokes([(p, q, max(0.004, r0 - 0.002), max(0.004, r1 - 0.002)) for p, q, r0, r1 in lines], (x, z)) else 0
    it.add(cloth(at, pat, 190, 135, edge=0.004), [ash, pressed], 1.0)
    it.add(kit.join([pool(r, 0.006, i, 0.25, c=(x, 0, z), n=14, rows=3) for i, (x, z, r) in enumerate(((0.41, -0.33, 0.035), (-0.38, 0.41, 0.04), (0.2, 0.42, 0.028), (-0.12, -0.33, 0.03), (0.33, 0.38, 0.018)))], 'tufts'), ash, 0.6)
    it.add(pebbles([(0.36, 0.2, 0.016), (-0.05, -0.17, 0.018), (-0.25, 0.27, 0.014)]), paint('#231d1a', 'stone'), 0.4)
    it.finish()


@recipe('chalk_marks')
def chalk_marks():
    it = on_floor('chalk_marks', 1700, turn=0.1)
    chalk = paint('#e4dfd0', 'stone', wash=0.25, edge=0.4, grain=0.6)

    def stroke(pts, r=0.0135, seed=1):
        o = tube([(x, 0.005, z) for x, z in pts], [r * 0.7] + [r] * (len(pts) - 2) + [r * 0.6], seg=6, sq=1.0, samples=5)
        kit.noise_displace(o, 0.012, 0.018, seed)
        return kit.deform(o, lambda p: (p[0], 0.0015 + 0.35 * max(0, p[1]), p[2]))
    arrow = [stroke([(-0.42, 0.3), (-0.3, 0.22), (-0.12, 0.17), (0.08, 0.16)], seed=2), stroke([(-0.06, 0.045), (0.03, 0.1), (0.1, 0.155)], seed=3), stroke([(0.1, 0.165), (0.03, 0.225), (-0.03, 0.3)], seed=4)]
    q = [stroke([(-0.4, -0.27), (-0.37, -0.36), (-0.28, -0.4), (-0.2, -0.34), (-0.2, -0.25), (-0.28, -0.19), (-0.29, -0.1)], seed=5), pool(0.021, 0.008, 5, 0.12, c=(-0.29, 0, -0.035), n=16, rows=4)]
    c = (0.25, -0.2)
    o = [stroke([(c[0] + 0.155 * math.cos(a) * (1 + 0.05 * math.sin(a * 2)), c[1] + 0.145 * math.sin(a)) for a in [0.3 + i / 13 * (TAU + 0.2) for i in range(14)]], seed=7), stroke([(c[0] - 0.13, c[1] - 0.13), (c[0], c[1] + 0.01), (c[0] + 0.14, c[1] + 0.13)], seed=8), stroke([(c[0] + 0.13, c[1] - 0.14), (c[0] - 0.01, c[1]), (c[0] - 0.13, c[1] + 0.14)], seed=9)]
    it.add(kit.join(arrow + q + o, 'marks'), chalk, 1.0)
    # the stub, worn to a slant, and its crumbs
    it.add(kit.join([limb((0.3, 0.018, 0.25), (0.37, 0.018, 0.29), 0.018, 0.013, seg=8, rings=3)] + [f.boulder((x, 0.004, z), 0.008, seed=i, n=7) for i, (x, z) in enumerate(((0.27, 0.22), (0.25, 0.27), (0.4, 0.26), (0.18, 0.2), (0.14, 0.12)))], 'stub'), chalk, 1.0)
    it.add(kit.join([pool(0.05, 0.004, 3, 0.3, c=(0.32, 0, 0.25), n=20, rows=3)], 'dust'), paint('#b8b2a4', 'stone', wash=0.4), 0.5)
    it.finish()


def arrow(a, b, head=True, feather=True, r=0.0068, snapped=False):
    """An arrow from its nock a to its point b: [wood, feathers, iron], any of them None."""
    d = kit.norm(kit.sub(b, a))
    L = kit.dist(a, b)
    at = lambda t: add(a, kit.mul(d, t))
    wood = [tube([a, at(L * 0.5), at(L - (0.05 if head else 0))], r, seg=6, samples=2)]
    if snapped:
        q = at(L)
        wood += [spike(add(q, (dx, dy, dz)), add(d, (dx * 20, dy * 20, dz * 20)), 0.03 + 6 * abs(dx), 0.004, 4) for dx, dy, dz in ((0.003, 0.002, 0), (-0.003, 0.0, 0.003), (0, -0.001, -0.003))]
    vanes = None
    if feather:
        u = kit.norm(kit.cross(d, (0, 1, 0)))
        out = []
        for t in (0.4, 2.5, 4.6):
            n = add(kit.mul(u, math.cos(t)), (0, math.sin(t), 0))
            out.append(sheet(lambda p, q: add(at(0.012 + 0.085 * p), kit.mul(n, r * 0.7 + q * 0.021 * math.sin(math.pi * (0.12 + 0.8 * p)) ** 0.5)), 4, 1, 0.0035))
        vanes = kit.join(out, 'vanes')
    tip = None
    if head:
        tip = kit.aim(kit.shade_flat(kit.join([lathe([(0, 0), (0.008, 0), (0.0085, 0.028), (0, 0.03)], seg=6), plate([(-0.02, 0.018), (0, 0.03), (0.02, 0.018), (0, 0.085)], 0.007)], 'tip')), d, at(L - 0.055), roll=0.6)
    return kit.join(wood, 'shaft'), vanes, tip


@recipe('snapped_arrows')
def snapped_arrows():
    it = on_floor('snapped_arrows', 1500, turn=0.25)
    wood, plume, plume2, steel = paint('#8a6a42', 'wood', wash=0.8), paint('#b8ac94', 'cloth', wash=0.9), paint('#8a3226', 'cloth', wash=0.9), paint('#8c8a88', 'metal', rough=0.45, wash=1.0)
    y = 0.02
    sets = [arrow((-0.43, y, 0.2), (-0.03, y, 0.05), head=False, snapped=True), arrow((-0.1, 0.012, -0.05), (0.14, 0.012, -0.12), feather=False), arrow((0.4, y, 0.36), (0.12, y, 0.21), head=False, snapped=True), arrow((-0.36, y, -0.3), (0.1, 0.014, -0.37), head=True), arrow((-0.26, 0.012, 0.4), (-0.12, 0.012, 0.33), head=False, feather=False, snapped=True)]
    bent = arrow((0.2, 0.012, 0.06), (0.4, 0.012, -0.04), feather=False)
    kit.deform(bent[2], lambda p: (p[0] + 0.0, p[1] + max(0, p[0] - 0.345) * 1.1, p[2] + max(0, p[0] - 0.345) * 1.6))
    sets.append(bent)
    it.add(kit.join([s[0] for s in sets], 'shafts'), wood, 1.6)
    it.add(kit.join([sets[0][1], sets[3][1]], 'pale'), plume, 1.1)
    it.add(sets[2][1], plume2, 1.1)
    it.add(kit.join([s[2] for s in sets if s[2]], 'heads'), steel, 1.4)
    chips = [kit.transform(box((0, 0, 0), (0.035, 0.005, 0.008)), rot=(0, a, 0), at=(x, 0.004, z)) for x, z, a in ((0.01, 0.1, 0.4), (0.06, 0.03, 1.6), (0.06, 0.14, 2.4), (-0.05, 0.36, 0.9), (0.02, -0.02, 2.9))]
    it.add(kit.join(chips, 'chips'), wood, 0.8)
    it.finish()


@recipe('dropped_torch')
def dropped_torch():
    it = on_floor('dropped_torch', 1500, turn=0.3)
    a, b = (-0.36, 0.022, 0.26), (0.05, 0.035, -0.04)
    it.add(kit.noise_displace(limb(a, b, 0.019, 0.026, seg=10, rings=8), 0.008, 0.03, 2), paint(OAK, 'wood', wash=1.0), 0.9)
    d = kit.norm(kit.sub(b, a))
    p = add(b, kit.mul(d, -0.03))
    black = paint('#191513', 'cloth', wash=1.0, edge=0.5)
    wrap = [limb(p, add(p, kit.mul(d, 0.14)), 0.038, 0.05, bulge=0.012, seg=14, rings=8)]
    kit.noise_displace(wrap[0], 0.022, 0.03, 4)
    it.add(wrap[0], black, 1.1)
    from families.shapes import coil
    it.add(coil(add(p, kit.mul(d, -0.01)), add(p, kit.mul(d, 0.11)), 0.047, 3.5, 0.0075), paint('#4a3a2c', 'cloth', wash=1.0), 0.9)
    it.add(kit.join([ring(add(a, kit.mul(d, t)), 0.022, 0.006, rot=(math.pi / 2, -math.atan2(d[2], d[0]) + math.pi / 2, 0), seg=12, rseg=5) for t in (0.33, 0.36)], 'bands'), iron(), 0.5)
    # the scorch it threw ahead of it, a fan of tongues
    c = (0.1, -0.07)
    ang = math.atan2(d[2], d[0])
    from mathutils import noise as mnoise

    def fan(u, v, k=1.0, y=0.007):
        t = (u - 0.5) * 2.1
        R = k * (0.34 + 0.035 * math.sin(t * 7 + 1) + 0.02 * math.sin(t * 17)) * (1 - 0.32 * abs(t))
        r = 0.015 + R * v
        return (min(0.465, c[0] + math.cos(ang + t) * r), 0.0015 + y * (1 - v ** 5) * min(1, 8 * (0.5 - abs(u - 0.5))), max(-0.465, c[1] + math.sin(ang + t) * r))
    it.add(skin(lambda u, v: fan(u, v), 60, 8), paint('#2a221d', 'stone', wash=0.8, vary=0.12), 0.8)
    it.add(skin(lambda u, v: fan(u, v, 0.66, 0.0105), 60, 6), paint('#0f0c0a', 'stone', wash=0.8, edge=0.2), 0.7)
    it.add(pebbles([(0.2, -0.02, 0.016), (0.26, -0.19, 0.02), (0.13, -0.22, 0.013), (0.33, -0.1, 0.012), (0.2, -0.13, 0.017)], 2), black, 0.5)
    it.finish()


@recipe('lost_pack')
def lost_pack():
    it = on_floor('lost_pack', 1900, turn=0.35, tex=384)
    it.VIEW = (0.0, -1.0, 0.85)
    canvas, hide = paint('#6e5c3c', 'cloth', wash=1.0, vary=0.1), paint('#4e321e', 'leather', wash=1.0)
    pack = kit.fuse([box((0, 0.075, 0), (0.33, 0.14, 0.38), bevel=0.055), ball((0.02, 0.09, 0.1), 0.13, sq=(1.05, 0.6, 0.8)), ball((-0.05, 0.08, -0.1), 0.14, sq=(1, 0.6, 0.9))], 0.012, 2)
    kit.noise_displace(pack, 0.03, 0.09, 5)
    cut = box((0.12, 0.14, 0.04), (0.05, 0.13, 0.27), rot=(0, 0.16, 0.5), bevel=0.012)
    kit.cut(pack, cut)
    kit.deform(pack, lambda p: (p[0], max(0.001, p[1]), p[2]))
    body = [pack]
    it.add(pack, canvas, 1.4)
    it.add(ball((0.1, 0.075, 0.03), 0.1, sq=(0.5, 0.45, 1.2)), paint('#120d0a', 'cloth', wash=0), 0.3)
    flap = sheet(lambda u, v: (-0.155 + 0.31 * u, 0.162 - 0.105 * v ** 2.2 + 0.012 * math.sin(u * 8), -0.09 - 0.125 * v), 12, 8, 0.014)
    strap = [sheet(lambda u, v, x=x: (x + 0.03 * (u - 0.5), 0.172 - 0.14 * max(0, abs(v - 0.5) * 2 - 0.55) / 0.45, -0.215 + 0.43 * v), 2, 18, 0.01) for x in (-0.09,)]
    strap.append(tube([(-0.16, 0.05, -0.12), (-0.25, 0.03, -0.1), (-0.28, 0.012, 0.03), (-0.24, 0.012, 0.12), (-0.16, 0.04, 0.12)], 0.013, seg=6, sq=0.5, samples=5))
    it.add(flap, hide, 0.8)
    it.add(kit.join(strap, 'straps'), hide, 0.9)
    it.add(box((-0.09, 0.19, 0.03), (0.045, 0.012, 0.035), bevel=0.004), paint('bronze', 'metal', rough=0.45), 0.4)
    f.tilt([p[0] for p in it.parts], rot=(0, 0.35, 0), at=(-0.12, 0, -0.14))
    # rope, a cup, and bread gone green
    coilp = []
    for i in range(64):
        a = i / 14 * TAU
        r = 0.095 + 0.012 * math.sin(i * 0.9) - 0.004 * (i // 14)
        coilp.append((0.24 + math.cos(a) * r, 0.013 + 0.011 * (i // 14), 0.24 + math.sin(a) * r * 0.95))
    coilp += [(0.12, 0.012, 0.35), (0.0, 0.011, 0.4), (-0.12, 0.011, 0.36)]
    it.add(tube(coilp, 0.0125, seg=6, samples=1), paint('#a58c5c', 'cloth', wash=1.0), 1.5)
    loaf = kit.noise_displace(ball((0.22, 0.036, -0.03), 0.07, sq=(1.25, 0.6, 0.85), rot=(0, 0.5, 0), sub=4), 0.012, 0.03, 3)
    from mathutils import noise as mnoise
    pick(loaf, lambda x, y, z: 1 if mnoise.noise((x * 28, y * 28, z * 28)) > 0.08 else 0)
    it.add(loaf, [paint('#9a6a35', 'bone', wash=1.0, vary=0.12), paint('#7f9a78', 'fur', wash=0.7)], 0.9)
    it.add(kit.join([ball((0.31, 0.012, -0.1), 0.016, sub=2), ball((0.34, 0.009, -0.05), 0.012, sub=2), ball((0.15, 0.01, 0.06), 0.013, sub=2)], 'crumbs'), paint('#9a6a35', 'bone'), 0.4)
    it.add(lay(lathe([(0, 0), (0.035, 0), (0.042, 0.075), (0.037, 0.075), (0.031, 0.008), (0, 0.008)], seg=16), (-0.33, 0.3), 0.5, (1.5, 0, 0)), paint('#8d8a86', 'metal', rough=0.45, wash=1.0), 0.7)
    it.finish()


@recipe('rusted_weapons')
def rusted_weapons():
    it = on_floor('rusted_weapons', 1700, turn=0.2)
    old, deep = [paint('#84705f', 'metal', rough=0.6, metal=0.5, wash=1.0, vary=0.14), paint('#8a4a26', 'metal', rough=0.8, metal=0.2, wash=1.0, vary=0.2)], paint('#8f5a30', 'stone', wash=1.0, vary=0.2)
    from mathutils import noise as mnoise
    eaten = lambda x, y, z: 1 if mnoise.noise((x * 22, y * 22, z * 22)) > 0.02 else 0
    sw = [kit.blade((-0.24, 0.035, 0.13), (0.42, 0.018, -0.14), 0.085, 0.024, taper=0.8)]
    d = kit.norm(kit.sub((0.42, 0.018, -0.14), (-0.24, 0.035, 0.13)))
    n = (-d[2], 0, d[0])
    g = (-0.24, 0.035, 0.13)
    sw += [tube([add(g, kit.mul(n, -0.1)), add(g, kit.mul(d, -0.008)), add(g, kit.mul(n, 0.1))], [0.012, 0.014, 0.012], seg=7), limb(g, add(g, kit.mul(d, -0.13)), 0.014, 0.012, seg=8, rings=3), ball(add(g, kit.mul(d, -0.15)), 0.026, sub=2)]
    sword = kit.join(sw, 'sword')
    # the blade is eaten along its edge
    kit.noise_displace(kit.subdiv(sword, 2), 0.009, 0.028, 4)
    it.add(pick(sword, eaten), old, 1.8)
    for a, b, r, y in (((-0.3, 0.02, -0.27), (0.17, 0.045, 0.2), 0.0, 1), ((0.33, 0.02, 0.22), (-0.03, 0.04, -0.2), 0.0, 2)):
        d = kit.norm(kit.sub(b, a))
        m = add(b, kit.mul(d, -0.2))
        o = kit.join([limb(add(m, kit.mul(d, -0.1)), m, 0.02, 0.016, seg=9, rings=3), kit.blade(add(m, kit.mul(d, -0.015)), b, 0.11, 0.024, taper=0.62, point=0.6)], 'spear')
        it.add(pick(kit.noise_displace(kit.subdiv(o, 2), 0.008, 0.028, y), eaten), old, 1.4)
        it.add(kit.noise_displace(limb(add(m, kit.mul(d, -0.09)), a, 0.015, 0.013, seg=8, rings=6), 0.008, 0.03, y), paint('#4e3d2c', 'wood', wash=1.0), 0.7)
    # where they meet the rust has run together, and it has stained the floor
    it.add(kit.join([kit.noise_displace(ball((x, 0.034, z), r, sq=(1.3, 0.55, 1.1), sub=3), 0.024, 0.025, i) for i, (x, z, r) in enumerate(((0.045, 0.02, 0.034), (0.075, -0.02, 0.026), (0.01, 0.045, 0.022)))], 'crust'), deep, 0.8)
    it.add(pool(0.2, 0.004, 6, 0.3, sq=(1.35, 0.8), c=(0.06, 0, 0.0), n=60, rows=5, edge=10), paint('#38241a', 'skin', wash=0.8, vary=0.2, rough=0.95), 0.7)
    it.finish()


@recipe('helmet_lost')
def helmet_lost():
    it = on_floor('helmet_lost', 2100, tex=512, turn=0.35)
    it.VIEW = (0.0, -1.0, 0.85)
    steel, brass = paint('#8d8a86', 'metal', rough=0.42, wash=1.0, vary=0.12), paint('#a07a3a', 'metal', rough=0.42, wash=1.0)
    # upside down: its crown on the floor, its rim up, the face towards z
    helm = lathe([(0, 0.0), (0.06, 0.007), (0.112, 0.035), (0.14, 0.08), (0.148, 0.13), (0.15, 0.19), (0.158, 0.225), (0.15, 0.226), (0.141, 0.19), (0.139, 0.13), (0.13, 0.083), (0.1, 0.045), (0.05, 0.02), (0, 0.014)], seg=64)
    kit.subdiv(helm, 1)
    for x in (-1, 1):  # the eyes, on either side of the nose guard, and the slit down to the chin
        kit.cut(helm, kit.transform(plate([(0.016, 0.0), (0.07, -0.006), (0.108, 0.018), (0.078, 0.046), (0.016, 0.042)] if x > 0 else [(-0.016, 0.042), (-0.078, 0.046), (-0.108, 0.018), (-0.07, -0.006), (-0.016, 0.0)], 0.2), at=(0, 0.108, 0.15)))
        kit.cut(helm, plate([(x * 0.034 - 0.018, 0), (x * 0.034 + 0.018, 0), (x * 0.04 + 0.022, 0.12), (x * 0.036 - 0.02, 0.12)], 0.2, at=(0, 0.147, 0.151)))
    kit.inflate(helm, (0.11, 0.07, 0.06), 0.055, -0.03)
    kit.transform(helm, scale=(0.92, 1, 1.08))
    rim = [(math.sin(a) * 0.158 * 0.92, 0.226, math.cos(a) * 0.158 * 1.08) for a in [0.36 + i / 30 * (TAU - 0.72) for i in range(31)]]
    trim = [tube(rim, 0.0075, seg=6, samples=1), tube([(0, 0.226, -0.17), (0, 0.13, -0.162), (0, 0.05, -0.13), (0, 0.0, -0.05), (0, 0.0, 0.05), (0, 0.045, 0.125), (0, 0.11, 0.158)], 0.011, seg=7, samples=5)]
    trim.append(tube([(x, 0.106 - 0.012 * abs(x) / 0.1, 0.162 * math.sqrt(max(0, 1 - (x / 0.142) ** 2))) for x in [-0.115 + i * 0.023 for i in range(11)]], 0.0085, seg=6, samples=2))
    trim += [ball((math.sin(a) * 0.151 * 0.92, 0.2, math.cos(a) * 0.151 * 1.08), 0.0085, sub=2) for a in [0.6 + i / 11 * (TAU - 1.2) for i in range(12)]]
    trim = kit.join(trim, 'trim')
    for o in (helm, trim):
        kit.transform(o, rot=(-0.62, 0, 0.08), at=(0, 0.05, 0.06), pivot=(0, 0.05, 0))
    for o in (helm, trim):
        kit.transform(o, rot=(0, 0.2, 0), at=(-0.03, -0.032, 0.0))
    it.add(helm, steel, 1.6)
    it.add(trim, brass, 1.0)
    it.add(pool(0.112, 0.002, 2, 0.02, c=(-0.035, 0.085, -0.005), n=36, rows=6), paint('#3f5f66', 'gem', rough=0.04), 0.7)
    # its plume, trodden flat behind it
    plume = []
    rnd = random.Random(3)
    for i in range(13):
        t = i / 12
        a = 2.6 - 1.5 * t
        r0, r1 = 0.13, 0.36 + rnd.uniform(-0.05, 0.04)
        plume.append(ribbon([(math.cos(a) * r0 * 1.0, -math.sin(a) * r0), (math.cos(a + 0.12) * (r0 + r1) / 2, -math.sin(a + 0.12) * (r0 + r1) / 2), (math.cos(a + 0.3) * r1, -math.sin(a + 0.3) * r1)], 0.02, y=0.009 + 0.004 * (i % 3), phase=i, wave=0.012, n=12))
    it.add(kit.join(plume, 'plume'), paint('#7a1e20', 'fur', wash=1.0, vary=0.14), 1.0)
    it.add(pool(0.17, 0.006, 7, 0.24, sq=(1.3, 0.8), c=(0.05, 0, 0.23), n=36, rows=4, edge=10), paint('#26302f', 'gem', rough=0.08), 0.5)
    it.finish()


@recipe('dead_rats')
def dead_rats():
    it = on_floor('dead_rats', 1900, turn=0.3, tex=384)
    it.VIEW = (0.0, -1.0, 0.85)
    tints = [paint(c, 'bone', wash=1.0) for c in ('#d3c6a4', '#bba97f')]
    # a rat's skull: long nose, big eye holes, two orange teeth; facing z, its jaw at y = 0
    head = kit.fuse([ball((0, 0.042, -0.03), 0.04, sq=(0.92, 0.85, 1.15)), limb((0, 0.04, 0.0), (0, 0.026, 0.085), 0.03, 0.014), limb((-0.04, 0.028, 0.0), (-0.012, 0.024, 0.05), 0.0085, 0.0085), limb((0.04, 0.028, 0.0), (0.012, 0.024, 0.05), 0.0085, 0.0085)], 0.0055, 1)
    eyes = kit.join([ball((s * 0.0255, 0.049, 0.018), 0.0135, sq=(0.8, 1, 1.15), sub=2) for s in (-1, 1)], 'eyes')
    teeth = kit.join([tube([(s * 0.006, 0.026, 0.086), (s * 0.006, 0.02, 0.102), (s * 0.006, 0.0, 0.096)], [0.006, 0.0055, 0.002], seg=5, samples=2) for s in (-1, 1)], 'teeth')
    spots = []
    rnd = random.Random(5)
    for n, R, y in ((9, 0.235, 0.0), (5, 0.125, 0.055), (1, 0.0, 0.115)):
        for i in range(n):
            a = i / n * TAU + (0.3 if n == 5 else 0) + rnd.uniform(-0.08, 0.08)
            spots.append(((math.cos(a) * R, y, math.sin(a) * R), (0.18 if y else 0.0, math.pi / 2 - a if R else 0.35, rnd.uniform(-0.1, 0.1)), rnd.uniform(0.95, 1.12)))
    spots.append(((0.36, 0.0, 0.33), (0, 0.9, 0.5), 0.95))
    half = kit.copy(head)
    it.add(strew(head, spots[::2]), tints[0], 1.3)
    it.add(strew(half, spots[1::2]), tints[1], 1.3)
    it.add(strew(eyes, spots), paint('#14100d', 'cloth', wash=0), 0.0)
    it.add(strew(teeth, spots), paint('#b8752e', 'bone'), 0.9)
    it.add(kit.noise_displace(pool(0.24, 0.05, 3, 0.05, edge=2), 0.012, 0.03, 4), paint('#5a4c3a', 'stone', wash=1.0), 0.5)
    # and one tail, set out straight
    it.add(kit.join([ball((-0.36 + 0.021 * i, 0.007, 0.37 + 0.012 * math.sin(i * 0.5)), 0.0095 - 0.00045 * i, sq=(1.35, 0.9, 0.9), sub=1) for i in range(16)], 'tail'), tints[0], 0.6)
    it.finish()


@recipe('fish_bones')
def fish_bones():
    it = on_floor('fish_bones', 1700, turn=0.25)
    bone = paint('#d8ceb2', 'bone', wash=1.0)
    out, dark = [], []
    for (x, z), t, L, s in (((-0.02, -0.17), 0.25, 0.6, 1), ((-0.1, 0.17), -0.35, 0.42, 2), ((0.27, 0.27), 1.1, 0.28, 3)):
        # a head, a curved spine with its ribs, a tail
        y = 0.02
        P = lambda q, w=0.0, h=0.0: (q * L - L / 2, y + h, w + 0.12 * L * math.sin(q * 2.6 + s))
        part = [tube([P(i / 10) for i in range(11)], [0.009, 0.004], seg=6, samples=2)]
        for i in range(12):
            q = 0.24 + i * 0.052
            r = 0.17 * L * math.sin(math.pi * (0.2 + 0.75 * (1 - (q - 0.24) / 0.62)))
            for k in (-1, 1):
                if (i * 7 + k + s) % 11 == 0:
                    continue
                part.append(tube([P(q), P(q + 0.05, k * r * 0.6, 0.014), P(q + 0.11, k * r, -0.012)], [0.0052, 0.0045, 0.0022], seg=4, samples=2))
        c = P(0.1)
        part.append(plate([(-0.115 * L, 0), (-0.05 * L, 0.075 * L), (0.07 * L, 0.115 * L), (0.115 * L, 0.03 * L), (0.115 * L, -0.03 * L), (0.07 * L, -0.105 * L), (-0.05 * L, -0.06 * L), (-0.09 * L, -0.02 * L), (-0.04 * L, 0.0)], 0.02, at=c, rot=(math.pi / 2, 0, 0), bevel=0.005))
        e = P(0.985)
        part += [tube([e, add(e, (0.07 * L, 0, k * 0.05 * L)), add(e, (0.15 * L, 0, k * j * L))], [0.005, 0.005, 0.002], seg=4, samples=2) for k, j in ((1, 0.13), (1, 0.07), (-1, 0.13), (-1, 0.07), (1, 0.01))]
        o = kit.join(part, 'fish')
        eye = ball(add(c, (0.01 * L, 0.0095, -0.03 * L)), 0.021 * L + 0.003, sq=(1, 0.3, 1), sub=2)
        for q, group in ((o, out), (eye, dark)):
            group.append(kit.transform(q, rot=(0, t, 0), at=(x, 0, z)))
    it.add(kit.join(out, 'bones'), bone, 2.0)
    it.add(kit.join(dark, 'eyes'), paint('#1a1512', 'cloth', wash=0), 0.0)
    rnd = random.Random(8)
    scale = lathe([(0, 0.004), (0.011, 0.003), (0.0145, 0.0)], seg=7)
    spots = [((max(-0.45, min(0.45, rnd.gauss(0.02, 0.2))), 0.001, max(-0.45, min(0.45, rnd.gauss(0.02, 0.17)))), (rnd.uniform(-0.2, 0.2), rnd.uniform(0, 6), 0), rnd.uniform(0.8, 1.5)) for _ in range(46)]
    it.add(strew(scale, spots), paint('#a9c2cc', 'metal', rough=0.2, metal=0.6, edge=1.0), 1.0)
    it.finish()


def shell_fan(r):
    """A scallop, hinge at -z: its ribs are the paint's first colour, the grooves its second."""
    def at(u, v):
        a = (u - 0.5) * 2.3
        ridge = math.cos(a * 11)
        q = r * (0.06 + 0.94 * v) * (1 + 0.045 * ridge * v ** 3) * (1 - 0.12 * abs(a) ** 2 * v)
        return (math.sin(a) * q * 1.08, 0.003 + r * 0.34 * math.sin(math.pi * (0.16 + 0.84 * v)) * (1 - 0.35 * abs(a)) * (1 + 0.16 * ridge * min(1, v * 2)), math.cos(a) * q - r * 0.45)
    fan = skin(at, 88, 14)
    ears = [plate([(-0.34 * r, 0), (0.34 * r, 0), (0.2 * r, 0.24 * r), (-0.2 * r, 0.24 * r)], 0.012, rot=(math.pi / 2, 0, 0), at=(0, 0.13 * r, -0.5 * r))]
    o = kit.join([fan] + ears, 'scallop')
    return pick(o, lambda x, y, z: 1 if math.cos(math.atan2(x / 1.08, z + r * 0.45) * 11) < -0.25 else 0)


def whelk(L, turns=3.2):
    """A coiled shell lying along x."""
    parts = []
    n = 30
    for i in range(n):
        t = i / n
        a = t * turns * TAU
        R = L * 0.24 * (1 - t) ** 1.1
        parts.append(ball((-L * 0.4 + L * 0.9 * t ** 0.85, math.cos(a) * R * 0.55, math.sin(a) * R * 0.55), L * 0.19 * (1 - t) ** 0.9 + 0.003, sub=2))
    parts.append(limb((-L * 0.42, 0, L * 0.1), (-L * 0.56, -L * 0.03, L * 0.14), L * 0.13, L * 0.05, seg=8, rings=3))
    return kit.fuse(parts, max(0.0042, L * 0.03), 0)


@recipe('shells')
def shells():
    it = on_floor('shells', 2200, turn=0.3, tex=512)
    sand = pool(0.4, 0.05, 6, 0.2, sq=(1.05, 0.85), n=60, rows=14, edge=1.7)
    kit.deform(sand, lambda p: (p[0], p[1] + 0.006 * math.sin((p[0] * 0.8 + p[2]) * 55 + 2 * math.sin(p[0] * 9)) * min(1, p[1] * 40), p[2]))
    it.add(sand, paint('#a8946a', 'skin', wash=0.8, vary=0.1, rough=0.95), 0.9)
    pink, cream, brown = paint('#d08a76', 'bone', wash=0.7, vary=0.12), paint('#e2d6b8', 'bone', wash=0.7), paint('#8a5a3c', 'bone', wash=0.8, vary=0.16)
    h = lambda x, z: 0.05 * max(0, 1 - (x * x + z * z * 1.5) / 0.16) ** 0.9
    for x, z, r, t, m, tl in ((-0.2, 0.13, 0.14, 0.5, [pink, cream], 0.12), (0.09, 0.22, 0.095, -0.6, [cream, pink], 0.1), (-0.06, -0.21, 0.1, 2.6, [brown, cream], 0.12), (-0.35, -0.08, 0.07, 1.2, [cream, brown], 0.1)):
        o = kit.transform(shell_fan(r), rot=(tl, 0, 0))
        it.add(kit.transform(o, rot=(0, t, 0), at=(x, h(x, z) + 0.004, z)), m, 1.3)
    for x, z, L, t, m in ((0.05, 0.0, 0.17, 0.5, cream), (-0.19, -0.13, 0.09, 2.2, brown), (0.2, 0.28, 0.08, 1.2, brown)):
        o = whelk(L)
        it.add(kit.transform(o, rot=(0.4, t, 0.05), at=(x, h(x, z) + L * 0.17, z)), m, 1.1)
    # the claw, its two fingers open
    claw = kit.fuse([ball((0, 0, 0), 0.052, sq=(1.35, 0.62, 1.0)), tube([(0.04, 0.0, 0.02), (0.1, 0.0, 0.045), (0.155, 0.0, 0.015)], [0.034, 0.024, 0.004], seg=8), tube([(0.045, 0.0, -0.025), (0.095, 0.0, -0.045), (0.14, 0.0, -0.022)], [0.024, 0.018, 0.004], seg=8), limb((-0.06, 0, 0), (-0.13, 0, -0.03), 0.022, 0.016)], 0.0055, 1)
    for i in range(3):
        kit.inflate(claw, (0.07 + i * 0.022, 0.0, 0.012 - 0.002 * i), 0.012, 0.007)
    pick(claw, lambda x, y, z: 1 if x > 0.105 else 0)
    it.add(kit.transform(claw, rot=(0.15, 0.5, 0.1), at=(0.28, 0.045, -0.23)), [paint('#b8492a', 'bone', wash=1.0, vary=0.12), paint('#2e1a14', 'bone', wash=0.8)], 1.3)
    it.add(pebbles([(-0.35, 0.28, 0.018), (0.4, 0.13, 0.022), (-0.02, 0.34, 0.014), (0.13, -0.35, 0.02)]), paint('#6b6a66', 'stone', rough=0.5), 0.4)
    it.finish()


def ribbon(path, w, y=0.012, wave=0.012, freq=16, phase=0.0, n=30):
    """A limp frond lying along (x, z) points."""
    P = [kit.F(p) for p in kit._spline([kit.V((x, 0, z)) for x, z in path], 8)]
    m = len(P) - 1

    def at(u, v):
        i = min(int(u * m), m - 1)
        p, d = lerp(P[i], P[i + 1], u * m - i), kit.norm(kit.sub(P[i + 1], P[i]))
        s = (v - 0.5) * 2
        q = w * math.sin(math.pi * min(1, 0.08 + u * 0.9)) ** 0.6 * (1 + 0.15 * math.sin(u * freq * 2 + phase))
        return (p[0] - d[2] * q * s, max(0.002, y + wave * (0.5 + 0.5 * math.sin(u * freq + phase)) * (0.4 + abs(s)) - 0.006 * (1 - abs(s)) + 0.007 * math.sin(u * freq * 2.7 + 3 * s) * abs(s)), p[2] + d[0] * q * s)
    return skin(at, n, 4)


@recipe('seaweed')
def seaweed():
    it = on_floor('seaweed', 2000, turn=0.2)
    rnd = random.Random(3)
    dark, olive, red = paint('#2c4a24', 'skin', rough=0.42, wash=1.0, vary=0.12), paint('#5f6a26', 'skin', rough=0.45, wash=1.0, vary=0.12), paint('#5c2a2e', 'skin', rough=0.45, wash=1.0, vary=0.1)
    root = (-0.24, 0.14)
    groups = {0: [], 1: [], 2: []}
    for i in range(13):
        a = -1.35 + i * 0.2 + rnd.uniform(-0.1, 0.1)
        L = rnd.uniform(0.42, 0.74) * (1 if 2 < i < 9 else 0.62)
        b = a + rnd.uniform(-0.5, 0.5)
        c = b + rnd.uniform(-0.6, 0.6)
        pts = [root]
        for ang in (a, b, c):
            pts.append((max(-0.44, min(0.44, pts[-1][0] + math.cos(ang) * L / 3)), max(-0.44, min(0.44, pts[-1][1] + math.sin(ang) * L / 3))))
        groups[i % 3 if i % 5 else 0].append(ribbon(pts, rnd.uniform(0.02, 0.036), y=0.008 + 0.0035 * (i % 5), phase=i, wave=0.016))
    for i, m in enumerate((dark, olive, red)):
        it.add(kit.join(groups[i], 'fronds'), m, 1.1)
    # the holdfast, still gripping a stone
    it.add(f.boulder((-0.29, 0.03, 0.17), 0.065, seed=5), paint('#6b6a66', 'stone', rough=0.4), 0.5)
    it.add(kit.join([tube([(-0.24, 0.035, 0.14), (-0.28, 0.085, 0.16), (-0.29 + 0.07 * math.cos(a), 0.05, 0.17 + 0.07 * math.sin(a)), (-0.29 + 0.085 * math.cos(a), 0.008, 0.17 + 0.085 * math.sin(a))], [0.016, 0.012, 0.009, 0.004], seg=6, samples=3) for a in (0.3, 1.4, 2.5, 3.6, 4.9)], 'hold'), olive, 0.8)
    # bladders that pop underfoot
    it.add(kit.join([ball((x, 0.022, z), r, sq=(1.3, 0.9, 1), sub=2) for x, z, r in ((-0.02, 0.1, 0.019), (0.05, 0.03, 0.016), (0.1, 0.15, 0.018), (0.2, 0.02, 0.015), (0.0, -0.1, 0.017), (0.24, 0.16, 0.014), (0.12, -0.13, 0.014), (-0.12, -0.02, 0.016))], 'bladders'), paint('#93902f', 'gem', rough=0.2), 0.8)
    it.add(pool(0.4, 0.004, 8, 0.2, sq=(1.05, 0.8), n=44, rows=4), paint('#2b3634', 'gem', rough=0.1), 0.4)
    it.finish()


def pad(r, seed=1):
    k = wobble(seed, 0.04, (3, 7))

    def at(u, v):
        a = 0.17 + u * (TAU - 0.34)
        q = r * v * k(a)
        return (math.cos(a) * q, 0.006 + 0.012 * kit.smoothstep(0.86, 1, v) + 0.003 * math.cos(a * 13) * v, math.sin(a) * q)
    return skin(at, 40, 7)


@recipe('lily_pads')
def lily_pads():
    it = on_floor('lily_pads', 1800, turn=0.2, tex=512)
    water = pool(0.45, 0.012, 4, 0.1, sq=(1, 0.93), n=54, rows=10, edge=8)
    it.add(water, paint('#17383c', 'gem', rough=0.05, vary=0.16), 0.7)
    leaf, vein, old = paint('#4c7a34', 'skin', wash=0.9, vary=0.14, rough=0.4), paint('#8aa45a', 'skin', wash=0.4), paint('#8a7a34', 'skin', wash=0.9, vary=0.16, rough=0.4)

    def veins(o, r):
        return pick(o, lambda x, y, z: 1 if abs(((math.atan2(z, x) * 11 / TAU) % 1) - 0.5) * math.hypot(x, z) < 0.0035 or math.hypot(x, z) > r * 0.95 else 0)
    it.pivot('one', (0, 0.012, 0))
    it.pivot('two', (0, 0.012, 0))
    for x, z, r, t, m in ((-0.17, 0.1, 0.165, 0.5, 'one'), (0.16, -0.2, 0.135, 2.0, 'one'), (0.18, 0.12, 0.15, 3.6, 'two'), (-0.18, -0.22, 0.105, 5.0, 'two'), (0.02, 0.32, 0.075, 1.0, 'two')):
        o = veins(pad(r, int(r * 1000)), r)
        it.add(kit.transform(o, rot=(0, t, 0), at=(x, 0.013, z)), [old if r == 0.105 else leaf, vein], 1.0, move=m)
    # the flower opens on the largest pad's edge
    c = (0.0, 0.026, -0.02)
    petals = []
    for n, tip, up, L, ph in ((9, 0.02, 0.35, 0.105, 0), (7, 0.02, 0.85, 0.085, 0.3), (5, 0.015, 1.2, 0.062, 0.1)):
        for i in range(n):
            a = i / n * TAU + ph
            pt = sheet(lambda u, v: ((u - 0.5) * 0.05 * math.sin(math.pi * min(1, 0.1 + v * 0.9)) ** 0.7, math.sin(up) * L * v + 0.012 * v * v + 0.3 * (u - 0.5) ** 2 * 0.05, math.cos(up) * L * v), 3, 5, 0.004)
            petals.append(kit.transform(pt, rot=(0, math.pi / 2 - a, 0), at=c))
    it.add(kit.join(petals, 'petals'), paint('#e8d2d6', 'skin', wash=0.7, rough=0.45), 1.7, move='one')
    it.add(ball(add(c, (0, 0.022, 0)), 0.018, sq=(1, 0.8, 1), sub=2), paint('#d8a02a', 'skin'), 0.5, move='one')
    it.finish()


def frond(L, w, n=9, droop=0.5, width=0.033):
    """A fern's leaf rising from the origin towards +z: its stem and its leaflets."""
    P = lambda t: (0, L * (0.85 * t - droop * t * t), L * 0.86 * t)
    out = [tube([P(i / 6) for i in range(7)], [0.006, 0.002], seg=4, samples=1)]
    for i in range(n):
        t = 0.16 + 0.8 * i / n
        q = w * math.sin(math.pi * (0.16 + 0.78 * (1 - (t - 0.16) / 0.84))) ** 0.9
        p = P(t)
        for s in (-1, 1):
            out.append(skin(lambda u, v: (p[0] + s * q * v, p[1] + 0.12 * q * v - 0.35 * q * v * v, p[2] + (u - 0.5) * width * (1 - v) ** 0.6 * (L / 0.3) + 0.3 * q * v), 1, 2))
    return kit.join(out, 'frond')


@recipe('fern_patch')
def fern_patch():
    it = on_floor('fern_patch', 2500, turn=0.3, tex=256)
    it.VIEW = (0.0, -1.0, 0.75)
    pale, green, stem = paint('#a3aa7e', 'skin', wash=0.6, vary=0.15, rough=0.9, edge=0.3), paint('#7f9468', 'skin', wash=0.6, vary=0.12, rough=0.8, edge=0.5), paint('#b09a80', 'skin', wash=0.8)
    rnd = random.Random(6)
    # two leaves are modelled, the others are their copies
    kinds = [frond(0.3, 0.085, 8, 0.52), frond(0.22, 0.066, 7, 0.4)]
    groups = [[], []]
    for (x, z), n, k in (((-0.14, 0.1), 7, 1.0), ((0.2, -0.13), 6, 0.86), ((0.17, 0.25), 4, 0.62), ((-0.2, -0.27), 4, 0.6)):
        for i in range(n):
            a = i / n * TAU + rnd.uniform(-0.25, 0.25)
            groups[i % 2].append(((x, 0.0, z), (rnd.uniform(-0.05, 0.25), a, 0), k * rnd.uniform(0.85, 1.08)))
    cut = lambda o: kit.deform(o, lambda p: (max(-0.47, min(0.47, p[0])), max(0.003, min(0.2, p[1])), max(-0.47, min(0.47, p[2]))))
    it.add(cut(strew(kinds[0], groups[0])), pale, 2.0)
    it.add(cut(strew(kinds[1], groups[1])), green, 2.0)
    # young ones still curled
    curls = []
    for x, z, h, t in ((-0.1, 0.14, 0.13, 0.4), (-0.18, 0.06, 0.1, 2.6), (0.22, -0.08, 0.12, 1.2), (0.03, -0.02, 0.08, 4.0)):
        pts = [(0, 0, 0), (0, h * 0.6, -0.008)] + [(0, h + math.cos(a) * 0.022 * (1 - a / 11), math.sin(a) * 0.022 * (1 - a / 11)) for a in [i * 0.8 for i in range(11)]]
        curls.append(kit.transform(tube(pts, [0.007, 0.006, 0.003], seg=5, samples=2), rot=(0, t, 0), at=(x, 0, z)))
    it.add(kit.join(curls, 'curls'), stem, 1.0)
    it.add(kit.join([kit.noise_displace(pool(r, 0.02, i, 0.25, c=(x, 0, z), n=22, rows=4, edge=2), 0.01, 0.03, i) for i, (x, z, r) in enumerate(((-0.14, 0.1, 0.12), (0.2, -0.13, 0.1), (0.17, 0.25, 0.07), (-0.2, -0.27, 0.07)))], 'soil'), paint('#3f372b', 'stone', wash=1.0), 0.6)
    it.finish()


def tuft(n, h, spread, seed, w=0.021):
    """Blades of grass from one root."""
    rnd = random.Random(seed)
    out = []
    for i in range(n):
        a, L, b = rnd.uniform(0, TAU), h * rnd.uniform(0.6, 1.1), spread * rnd.uniform(0.35, 1.0)
        o = sheet(lambda u, v: ((u - 0.5) * w * (1 - v ** 2) + 0.0, L * (v - 0.22 * v * v * (b / spread)), b * v ** 1.8), 1, 4, 0)
        out.append(kit.transform(o, rot=(0, a, 0), at=(rnd.uniform(-0.012, 0.012), 0, rnd.uniform(-0.012, 0.012))))
    return kit.join(out, 'tuft')


@recipe('grass_tufts')
def grass_tufts():
    it = on_floor('grass_tufts', 2500, turn=0.25)
    it.VIEW = (0.0, -1.0, 0.75)
    rnd = random.Random(2)
    green, straw = paint('#7d9142', 'skin', wash=0.4, vary=0.16, rough=0.8), paint('#b0a65e', 'skin', wash=0.4, vary=0.14, rough=0.8)
    # they grow along the joints of the paving: one long crack and one that branches off
    line = [(-0.42, 0.12), (-0.28, 0.07), (-0.15, 0.09), (-0.03, 0.02), (0.1, 0.04), (0.24, -0.04), (0.4, -0.02), (0.02, -0.1), (0.05, -0.22), (0.02, -0.36), (-0.12, 0.2), (-0.14, 0.33)]
    big, small = tuft(12, 0.16, 0.085, 3), tuft(8, 0.105, 0.065, 5)
    it.add(strew(big, [((x, 0, z), (0, i * 1.3, 0), rnd.uniform(0.8, 1.15)) for i, (x, z) in enumerate(line[::2])]), green, 2.0)
    it.add(strew(small, [((x, 0, z), (0, i * 1.7, 0), rnd.uniform(0.8, 1.2)) for i, (x, z) in enumerate(line[1::2])]), straw, 2.0)
    it.add(smear([(-0.46, 0.13, 0.007), (-0.2, 0.08, 0.02), (0.05, 0.03, 0.026), (0.25, -0.03, 0.018), (0.45, -0.02, 0.006)], 0.007, 3), paint('#3f3a26', 'stone', wash=1.0), 0.5)
    it.add(kit.join([smear([(0.02, 0.02, 0.014), (0.05, -0.18, 0.018), (0.02, -0.42, 0.005)], 0.007, 4, 24), smear([(-0.13, 0.08, 0.012), (-0.12, 0.22, 0.016), (-0.15, 0.4, 0.004)], 0.007, 6, 20)], 'joints'), paint('#3f3a26', 'stone', wash=1.0), 0.5)
    stems, heads, hearts = [], [], []
    for x, z, h in ((-0.2, 0.1, 0.17), (-0.13, 0.27, 0.14), (0.06, 0.05, 0.185), (0.12, 0.0, 0.13), (0.05, -0.27, 0.16), (0.31, -0.03, 0.15)):
        dx, dz = rnd.uniform(-0.03, 0.03), rnd.uniform(0.0, 0.04)
        stems.append(tube([(x, 0, z), (x + dx * 0.3, h * 0.6, z + dz * 0.3), (x + dx, h, z + dz)], 0.0032, seg=4, samples=2))
        for i in range(6):
            a = i / 6 * TAU
            heads.append(ball((x + dx + math.cos(a) * 0.0165, h + 0.003, z + dz + math.sin(a) * 0.0165), 0.0115, sq=(1, 0.4, 1), sub=1))
        hearts.append(ball((x + dx, h + 0.005, z + dz), 0.0095, sub=1))
    it.add(kit.join(stems, 'stems'), green, 0.8)
    it.add(kit.join(heads, 'flowers'), paint('#e8c232', 'skin', wash=0.5), 1.5)
    it.add(kit.join(hearts, 'hearts'), paint('#a8661a', 'skin', wash=0.5), 0.6)
    it.finish()


def leaf(L, w, seed=1, curl=0.25, lobes=0):
    """A fallen leaf along z, its edges risen."""
    rnd = random.Random(seed)
    tw = rnd.uniform(-0.2, 0.2)

    def at(u, v):
        s = (u - 0.5) * 2
        q = w * math.sin(math.pi * min(1, 0.04 + v * 0.95)) ** 0.75 * (1 + (0.28 * math.cos(v * TAU * lobes) if lobes else 0))
        return (s * q, 0.004 + curl * w * s * s + curl * L * 0.35 * (v - 0.4) ** 2 + tw * s * q * v, (v - 0.5) * L)
    return skin(at, 4, 7 if not lobes else 12)


@recipe('dead_leaves')
def dead_leaves():
    it = on_floor('dead_leaves', 2000, turn=0.3)
    rnd = random.Random(11)
    kinds = [leaf(0.1, 0.03, 1, 0.5), leaf(0.115, 0.05, 2, 0.35, 3), leaf(0.075, 0.026, 3, 0.7)]
    spots = [[] for _ in range(6)]
    for i in range(86):
        t = i / 86
        a = 0.35 + 3.1 * ((i * 0.618) % 1)
        w = 1 - abs(((i * 0.618) % 1) - 0.45) * 1.7
        d = rnd.gauss(0, 0.035 + 0.02 * w)
        R = 0.36 + d
        y = max(0, 0.045 * w * (1 - (d / 0.07) ** 2)) * rnd.random() + 0.001
        at = (math.cos(a) * R, y, 0.26 - math.sin(a) * R * 1.2 + 0.0)
        spots[i % 6].append(((max(-0.43, min(0.43, at[0])), at[1], max(-0.42, min(0.42, at[2] + 0.02))), (rnd.uniform(-0.4, 0.4), rnd.uniform(0, 6.28), rnd.uniform(-0.4, 0.4)), rnd.uniform(0.75, 1.15)))
    spots[1] += [((0.1, 0.001, 0.12), (0, 1, 0), 1.0), ((-0.09, 0.001, 0.3), (0, 2, 0), 0.9)]
    for i, c in enumerate(('#7a4a22', '#9a5e24', '#5e3a20', '#a87a34', '#8a3c1c', '#6b5530')):
        o = strew(kit.copy(kinds[i % 3]), spots[i])
        it.add(o, paint(c, 'skin', wash=0.9, vary=0.16, rough=0.75), 1.6)
    twig = [tube([(-0.25, 0.012, -0.14), (-0.08, 0.02, -0.2), (0.1, 0.012, -0.17), (0.2, 0.012, -0.21)], [0.008, 0.007, 0.003], seg=5), tube([(-0.08, 0.02, -0.2), (0.0, 0.03, -0.27), (0.07, 0.012, -0.29)], [0.005, 0.002], seg=5)]
    it.add(kit.join(twig, 'twig'), paint('#4a3826', 'wood', wash=1.0), 0.8)
    it.finish()


@recipe('flowers_grave')
def flowers_grave():
    it = on_floor('flowers_grave', 2100, turn=0.35, tex=384)
    it.VIEW = (0.0, -1.0, 0.9)
    rnd = random.Random(4)
    stalk = paint('#6b6236', 'skin', wash=1.0, vary=0.14, rough=0.8)
    # the bunch lies along x, tied a third of the way up
    tie = (-0.12, 0.045, 0.0)
    stems, heads = [], [[], [], []]
    for i in range(17):
        t = (i - 8) / 8
        z1, y1 = 0.17 * t + rnd.uniform(-0.02, 0.02), 0.045 + 0.06 * (1 - t * t) * rnd.uniform(0.2, 1.0)
        x1 = 0.3 - 0.09 * t * t - 0.1 * (i % 3) + rnd.uniform(-0.035, 0.035)
        stems.append(tube([(-0.38 + rnd.uniform(-0.03, 0.03), 0.02 + rnd.uniform(0, 0.02), -0.07 * t), add(tie, (0, rnd.uniform(-0.015, 0.015), 0.018 * t)), (0.08, 0.05, 0.08 * t), (x1, y1, z1)], [0.0058, 0.005, 0.0038], seg=5, samples=2))
        heads[i % 3].append((x1, y1, z1, t))
    it.add(kit.join(stems, 'stems'), stalk, 1.3)

    def rose(p, r, seed):
        q = random.Random(seed)
        out = []
        for ring_, n, k in ((0, 1, 0.45), (1, 4, 0.75), (2, 6, 1.05)):
            for i in range(n):
                a = i / n * TAU + ring_
                d = (0.0, 0.45, 0.8)[ring_] * r
                out.append(ball((d * 0.15 * -ring_, math.cos(a) * d, math.sin(a) * d), r * 0.52, sq=(0.95, 1.0 if ring_ == 0 else 0.62, 0.8), rot=(a, 0, q.uniform(-0.3, 0.3)), sub=2))
        o = kit.join(out, 'rose')
        return kit.transform(o, rot=(0, -p[3] * 0.5, 0.35), at=p[:3])
    for g, c, r in zip(heads, ('#7a2e2c', '#a8805a', '#6a4a5e'), (0.056, 0.048, 0.046)):
        o = kit.join([rose(p, r * rnd.uniform(0.9, 1.1), i) for i, p in enumerate(g)], 'heads')
        it.add(o, paint(c, 'cloth', wash=1.0, vary=0.16), 1.6)
    leaves = [kit.transform(leaf(0.1, 0.026, i, 0.6), rot=(rnd.uniform(-0.4, 0.2), 1.57 + rnd.uniform(-0.9, 0.9), 0), at=(rnd.uniform(-0.02, 0.14), rnd.uniform(0.05, 0.085), rnd.uniform(-0.1, 0.1))) for i in range(9)]
    it.add(kit.join(leaves, 'leaves'), paint('#7a7142', 'skin', wash=1.0, rough=0.8), 1.0)
    # the ribbon and its card
    rib = paint('#2c2a34', 'cloth', wash=0.8)
    it.add(kit.join([ring(add(tie, (0, -0.004, 0)), 0.046, 0.009, rot=(0, 0, math.pi / 2), seg=18, flat=1.8, sq=0.85)] + [sheet(lambda u, v: (tie[0] + 0.02 * (u - 0.5) + 0.05 * v * s + 0.03 * v, max(0.006, 0.075 - 0.12 * v), 0.03 + 0.18 * v), 1, 8, 0.004) for s in (-0.6, 0.7)], 'ribbon'), rib, 0.9)
    o = page((-0.21, 0.24), 0.45, size=(0.125, 0.09), seed=3, curl=0.02, y=0.005)
    it.add(o, [paint('#d8cba6', 'cloth', wash=0.5, grain=0.3), paint('#3a2f28', 'cloth', wash=0.2, grain=0.2)], 0.9)
    petals = [kit.transform(leaf(0.035, 0.014, i, 0.5), rot=(0, rnd.uniform(0, 6), 0), at=(x, 0.001, z)) for i, (x, z) in enumerate(((0.36, 0.2), (0.4, -0.08), (0.24, 0.29), (0.42, 0.06), (0.3, -0.27), (0.12, 0.25)))]
    it.add(kit.join(petals, 'petals'), paint('#7a2e2c', 'cloth', wash=0.9), 0.7)
    it.finish()


@recipe('glow_moss')
def glow_moss():
    it = on_floor('glow_moss', 1700, turn=0.3, tex=256)
    rnd = random.Random(7)
    dark, teal, lit = paint('#174a40', 'fur', wash=1.0, vary=0.2, emit=0.04), paint('#24786a', 'fur', wash=1.0, vary=0.18, emit=0.16), paint('#7dffe0', 'glow', emit=0.95)
    cushions, tops, tips = [], [], []
    spots = [(-0.13, 0.06, 0.17), (0.1, 0.13, 0.13), (0.13, -0.12, 0.15), (-0.1, -0.2, 0.11), (0.31, 0.02, 0.09), (-0.32, -0.08, 0.09), (-0.3, 0.26, 0.075), (0.28, 0.3, 0.065), (0.33, -0.28, 0.07), (0.0, 0.36, 0.05), (-0.36, -0.33, 0.045)]
    for i, (x, z, r) in enumerate(spots):
        o = ball((x, 0.0, z), r, sq=(1, 0.44, 0.92), sub=5)
        kit.noise_displace(kit.noise_displace(o, r * 0.2, r * 0.55, i), 0.016, 0.016, i + 3)
        cushions.append(o)
        for j in range(int(170 * r) + 3):  # tiny stalks with a lamp at the end
            a, d = rnd.uniform(0, TAU), r * 0.8 * rnd.random() ** 0.6
            px, pz = x + math.cos(a) * d, z + math.sin(a) * d * 0.92
            py = 0.44 * math.sqrt(max(0, r * r - d * d))
            h = rnd.uniform(0.018, 0.04)
            tops.append(limb((px, py * 0.95, pz), (px + rnd.uniform(-0.01, 0.01), py + h, pz), 0.0028, 0.002, seg=4, rings=1))
            tips.append(ball((tops[-1] and px, py + h, pz), rnd.uniform(0.0075, 0.0125), sub=1))
    m = kit.join(cushions, 'cushions')
    kit.deform(m, lambda p: (p[0], max(0.001, p[1]), p[2]))
    from mathutils import noise as mnoise
    pick(m, lambda x, y, z: 1 if mnoise.noise((x * 90, y * 90, z * 90)) * 0.6 + y * 9 > 0.55 else 0)
    it.add(m, [dark, teal], 1.4)
    it.add(kit.join(tops, 'stalks'), teal, 0.7)
    it.add(kit.join(tips, 'tips'), lit, 2.2)
    it.finish()


@recipe('small_crystals')
def small_crystals():
    it = on_floor('small_crystals', 1700, turn=0.3)
    it.VIEW = (0.0, -1.0, 0.75)
    rnd = random.Random(5)
    body, heart = paint('#2f86c8', 'gem', rough=0.12, edge=1.0, vary=0.16, emit=0.3), paint('#7fd4ff', 'gem', rough=0.12, edge=1.0, emit=0.6)
    a_, b_ = [], []
    for (x, z), n, k in (((-0.13, 0.07), 9, 1.15), ((0.19, -0.13), 7, 0.9), ((0.23, 0.24), 4, 0.6), ((-0.27, -0.25), 4, 0.65), ((-0.38, 0.23), 2, 0.45)):
        for i in range(n):
            a = i / n * TAU + rnd.uniform(-0.3, 0.3)
            d = 0.0 if i == 0 else rnd.uniform(0.035, 0.085) * k
            L = (0.18 if i == 0 else rnd.uniform(0.07, 0.14)) * k
            o = crystal((x + math.cos(a) * d, -0.006, z + math.sin(a) * d), (math.cos(a) * d * 9, 1, math.sin(a) * d * 9), L, 0.012 + L * 0.13, sides=6, tip=0.4, twist=a)
            kit.deform(o, lambda p: (p[0], max(0, p[1]), p[2]))
            (b_ if i % 4 == 0 else a_).append(o)
    it.add(kit.join(a_, 'blue'), body, 1.5)
    it.add(kit.join(b_, 'bright'), heart, 1.3)
    # the floor lifted and split round them
    slabs = []
    for (x, z), n, R in (((-0.13, 0.07), 7, 0.15), ((0.19, -0.13), 6, 0.125)):
        for i in range(n):
            a = i / n * TAU + 0.3
            s = rnd.uniform(0.035, 0.055)
            slabs.append(kit.transform(hull([(-s, 0, -s * 0.6), (s, 0, -s * 0.7), (s * 0.7, 0, s * 0.7), (-s * 0.5, 0, s * 0.8), (-s * 0.8, 0.02, -s * 0.4), (s * 0.8, 0.02, -s * 0.5), (s * 0.5, 0.02, s * 0.5), (-s * 0.4, 0.02, s * 0.6)]), rot=(-0.4, math.pi / 2 - a, 0), at=(x + math.cos(a) * R, 0.008, z + math.sin(a) * R)))
    it.add(kit.join(slabs, 'slabs'), paint('#5d5a58', 'stone', wash=1.0), 0.8)
    it.add(pebbles([(0.4, 0.08, 0.018), (-0.05, -0.12, 0.014), (0.03, 0.3, 0.016), (-0.36, 0.0, 0.015), (0.36, -0.33, 0.02)]), paint('#5d5a58', 'stone'), 0.4)
    it.finish()


@recipe('ore_chips')
def ore_chips():
    it = on_floor('ore_chips', 2000, turn=0.3)
    rnd = random.Random(4)
    rock, gold, cop = paint('#4c4844', 'stone', wash=1.0, vary=0.12), paint('#d8a83a', 'metal', rough=0.3, edge=1.0), paint('#c06a3c', 'metal', rough=0.35, edge=1.0)
    stones, shine, shine2 = [], [], []
    for i in range(30):
        a, d = rnd.uniform(0, TAU), 0.4 * rnd.random() ** 0.75
        x, z, r = 0.05 + math.cos(a) * d, 0.02 + math.sin(a) * d * 0.95, rnd.uniform(0.018, 0.058) * (1.25 - d)
        x, z = max(-0.42, min(0.42, x)), max(-0.42, min(0.42, z))
        stones.append(f.boulder((x, r * 0.45, z), r, sq=(1.1, 0.75, 1), seed=i, n=11))
        if i % 2 == 0:  # a face of it glitters
            q = rnd.uniform(0, TAU)
            for j in range(2):
                (shine if i % 3 else shine2).append(f.boulder((x + math.cos(q + j) * r * 0.55, r * 0.92, z + math.sin(q + j) * r * 0.55), r * 0.4, sq=(1, 0.7, 1), seed=i + 40 + j, n=8))
    it.add(kit.join(stones, 'rock'), rock, 1.3)
    it.add(kit.join(shine, 'gold'), gold, 1.1)
    it.add(kit.join(shine2, 'copper'), cop, 1.0)
    # the pick's head, one arm gone, its socket empty
    head = kit.join([tube([(0.02, 0.0, 0), (0.12, 0.012, 0), (0.22, -0.004, 0), (0.29, -0.035, 0)], [0.026, 0.02, 0.014, 0.002], seg=4, samples=5), box((0, 0, 0), (0.07, 0.062, 0.062), bevel=0.01), tube([(-0.02, 0, 0), (-0.1, 0.012, 0), (-0.13, 0.005, 0.01)], [0.026, 0.021, 0.012], seg=4)], 'pick')
    kit.cut(head, limb((0, -0.08, 0), (0, 0.08, 0), 0.021, 0.021, seg=10))
    it.add(kit.transform(head, rot=(1.25, 0.6, 0.0), scale=1.35, at=(-0.24, 0.045, 0.28)), paint('#75665c', 'metal', rough=0.55, metal=0.6, wash=1.0, vary=0.16), 1.3)
    it.add(limb((-0.42, 0.014, -0.1), (-0.27, 0.016, -0.34), 0.016, 0.018, seg=8, rings=3), paint(OAK, 'wood', wash=1.0), 0.6)
    it.add(pool(0.27, 0.006, 6, 0.3, c=(0.06, 0, -0.02), n=44, rows=5, edge=10), paint('#4a443e', 'skin', wash=0.9, rough=0.95), 0.5)
    it.finish()


@recipe('rails_old')
def rails_old():
    it = on_floor('rails_old', 2100, turn=0.45, tex=512)
    old, wood = paint('#6a3f28', 'metal', rough=0.8, metal=0.25, wash=1.0, vary=0.2, edge=0.4), paint('#544636', 'wood', wash=1.0, vary=0.14, dirt=0.3)
    rnd = random.Random(3)
    ties = []
    for i in range(6):
        z = -0.8 + i * 0.32
        W = 0.8 if i != 3 else 0.5
        x0 = -0.03 * (i % 2) - (0.15 if i == 3 else 0)
        o = kit.remesh(box((x0, 0.018, z), (W, 0.036, 0.105), rot=(0, rnd.uniform(-0.09, 0.09), 0), bevel=0.008), 0.011, 0)
        # the ends have rotted away
        kit.deform(o, lambda p: (p[0] * (1 - 0.1 * abs(math.sin(p[2] * 60 + i))), max(0.0, p[1] - 0.02 * kit.smoothstep(0.24, 0.42, abs(p[0] - x0)) * (1 + math.sin(p[2] * 80 + i * 2))), p[2]))
        ties.append(kit.noise_displace(o, 0.014, 0.03, i))
    it.add(kit.join(ties, 'ties'), wood, 1.3)
    prof = [(-0.028, 0), (0.028, 0), (0.028, 0.009), (0.008, 0.013), (0.008, 0.034), (0.017, 0.038), (0.017, 0.053), (-0.017, 0.053), (-0.017, 0.038), (-0.008, 0.034), (-0.008, 0.013), (-0.028, 0.009)]

    def rail(x, z0, z1, rot=0.0, lift=0.0):
        L = z1 - z0
        o = plate([(px, py) for px, py in prof], L)
        kit.transform(o, at=(0, 0, L / 2))
        kit.transform(o, rot=(-lift, rot, 0), at=(x, 0.033, z0))
        return o
    it.add(kit.join([rail(-0.25, -0.93, 0.2), rail(-0.25, 0.215, 0.92, 0.05, 0.02), rail(0.25, -0.93, -0.12), rail(0.255, -0.1, 0.9, -0.07, 0.04)], 'rails'), old, 1.5)
    it.add(kit.join([box((s * 0.25 + k * 0.034, 0.042, -0.8 + i * 0.32), (0.022, 0.02, 0.026), rot=(0, 0.2 * i, 0), bevel=0.004) for i in range(6) for s in (-1, 1) for k in (-1, 1) if not (i == 3 and s == 1)], 'spikes'), iron(), 0.8)
    it.add(pebbles([(0.1, -0.62, 0.024), (-0.08, -0.33, 0.03), (0.06, 0.0, 0.02), (-0.1, 0.33, 0.028), (0.08, 0.64, 0.024), (0.41, 0.18, 0.028), (-0.42, 0.5, 0.024), (0.0, 0.8, 0.018), (0.38, -0.5, 0.02), (-0.4, -0.45, 0.02), (0.32, 0.36, 0.022)]), paint(DARK, 'stone', wash=1.0), 0.7)
    f.moss(it, [((-0.13, 0.03, 0.1), 0.05), ((0.33, 0.03, -0.48), 0.045)])
    it.finish()


@recipe('coal_spill')
def coal_spill():
    it = on_floor('coal_spill', 2100, turn=0.3, tex=512)
    rnd = random.Random(7)
    coal, dust = paint('#201e20', 'gem', rough=0.28, edge=0.9, wash=0.6), paint('#34302f', 'skin', wash=0.9, vary=0.12, rough=0.95)
    lumps = []
    for i in range(46):
        a, d = rnd.uniform(0, TAU), 0.33 * rnd.random() ** 0.85
        x, z = -0.11 + math.cos(a) * d, -0.12 + math.sin(a) * d * 0.85
        r = rnd.uniform(0.03, 0.068) * (1.2 - d * 1.4)
        y = r * 0.5 + max(0, 0.1 - d * 0.45)
        lumps.append(f.boulder((max(-0.42, x), y, max(-0.42, z)), r, sq=(1.1, 0.85, 1), seed=i + 3, n=10))
    lumps += [f.boulder((x, r * 0.45, z), r, seed=i + 60, n=9) for i, (x, z, r) in enumerate(((0.33, -0.05, 0.026), (0.4, 0.09, 0.018), (0.26, 0.05, 0.02), (-0.36, 0.3, 0.02), (0.4, -0.27, 0.024)))]
    it.add(kit.join(lumps, 'coal'), coal, 1.5)
    it.add(pool(0.34, 0.008, 4, 0.2, sq=(1.05, 0.9), c=(-0.1, 0, -0.1), n=50, rows=6, edge=10), dust, 0.7)
    # someone leaned here: a hand in the dust
    from mathutils import noise as mnoise
    k = wobble(9, 0.16, (3, 5, 9, 14))
    lines = hand_lines((0.23, 0.27), 0.115, -0.5)

    def pat(u, v):
        x, z = 0.23 + (u - 0.5) * 0.44, 0.26 + (v - 0.5) * 0.4
        if math.hypot(x - 0.23, (z - 0.26) * 1.1) > 0.2 * k(math.atan2(z - 0.26, x - 0.23)):
            return None
        return 1 if strokes(lines, (x, 0.54 - z)) else 0
    it.add(cloth(lambda u, v: (0.23 + (u - 0.5) * 0.44, 0.008, 0.26 + (v - 0.5) * 0.4), pat, 90, 84, edge=0.006), [dust, paint('#8a8074', 'stone', wash=0.4, grain=0.6)], 0.9)
    it.finish()


@recipe('metal_shavings')
def metal_shavings():
    it = on_floor('metal_shavings', 2300, turn=0.3)
    bright, blue, dull = paint('#cfd2d6', 'metal', rough=0.42, metal=0.6, edge=1.0, wash=0.5), paint('#8fa2c0', 'metal', rough=0.42, metal=0.6, edge=1.0, wash=0.5), paint('#4a4644', 'metal', rough=0.8, metal=0.3, wash=1.0)
    rnd = random.Random(3)

    def curl(turns, r, w, pull):
        """A ribbon of metal wound into a spring lying along x."""
        n = int(turns * 9)
        return sheet(lambda u, v: (u * pull + w * (v - 0.5), r * (1 - 0.35 * u) * (1 + math.sin(u * turns * TAU)), r * (1 - 0.35 * u) * math.cos(u * turns * TAU)), n, 1, 0.003)
    kinds = [curl(2.6, 0.031, 0.021, 0.12), curl(1.7, 0.043, 0.026, 0.09), curl(3.0, 0.024, 0.018, 0.15)]
    spots = [[], [], []]
    for i in range(30):
        a, d = rnd.uniform(0, TAU), 0.24 * rnd.random() ** 0.7
        y = max(0.0, 0.06 - d * 0.28)
        spots[i % 3].append(((-0.05 + math.cos(a) * d, y, 0.03 + math.sin(a) * d * 0.8), (rnd.uniform(-0.3, 0.3), rnd.uniform(0, 6.28), rnd.uniform(-0.3, 0.5)), rnd.uniform(0.85, 1.2)))
    spots[0] += [((0.34, 0, -0.2), (0, 0.6, 0), 1.0), ((-0.4, 0, 0.3), (0, 2.6, 0), 0.8)]
    spots[1] += [((0.33, 0, 0.27), (0, 1.9, 0), 0.9), ((0.12, 0, -0.33), (0, 0.2, 0), 0.8)]
    for k, s, m in zip(kinds, spots, (bright, blue, bright)):
        it.add(strew(k, s), m, 1.6)
    heap = pool(0.27, 0.06, 5, 0.16, sq=(1.05, 0.85), c=(-0.05, 0, 0.03), n=48, rows=12, edge=1.4)
    it.add(kit.noise_displace(kit.noise_displace(heap, 0.02, 0.03, 2), 0.012, 0.012, 3), dull, 0.9)
    # the hand brush that swept it together
    wood = paint(OAK, 'wood', wash=1.0)
    brush = [kit.join([box((0, 0.045, 0), (0.17, 0.028, 0.05), bevel=0.01), limb((0.08, 0.047, 0), (0.24, 0.052, 0), 0.013, 0.017, seg=8, rings=3)], 'brush')]
    brush.append(kit.join([limb((-0.075 + 0.0165 * q, 0.036, z), (-0.082 + 0.018 * q + rnd.uniform(-0.006, 0.006), 0.002, z * 1.5), 0.0075, 0.006, seg=5, rings=1) for q in range(10) for z in (-0.014, 0.014)], 'bristles'))
    for o, m, d in zip(brush, (wood, paint('#a08a5e', 'cloth', wash=1.0)), (0.9, 1.1)):
        it.add(kit.transform(o, rot=(0, 0.45, 0), at=(0.17, 0, -0.31)), m, d)
    it.finish()


@recipe('oil_stain')
def oil_stain():
    it = on_floor('oil_stain', 800, turn=0.25, tex=512)
    o = pool(0.4, 0.008, 3, 0.2, sq=(1.05, 0.88), n=180, rows=80, edge=9)
    from mathutils import noise as mnoise
    rim = wobble(3, 0.2)
    cols = [paint(c, 'gem', rough=0.07, wash=0.2, edge=0.1) for c in ('#0b090a', '#24122e', '#122638', '#173a30', '#43391a', '#3c1c16')]

    def film(x, y, z):
        a = math.atan2(z / 0.88, x / 1.05)
        t = math.hypot(x / 1.05, z / 0.88) / (0.4 * rim(a)) + 0.055 * mnoise.noise((x * 9, z * 9, 0))
        if t > 0.97:
            return 0
        wide = 0.032 * (0.65 + 0.6 * math.sin(a * 2 + 0.7))
        if t > 0.97 - 5 * wide and wide > 0.008:
            return 1 + min(4, int((t - 0.97 + 5 * wide) / wide))
        # a swirl drifting on it
        s = math.hypot(x + 0.08, z - 0.03) + 0.05 * mnoise.noise((x * 12, z * 12, 4))
        q = (s - 0.135) / 0.013
        return 2 + int(q * 0.75) if 0 <= q < 4 and math.sin(math.atan2(z - 0.03, x + 0.08) + 1) > -0.25 else 0
    pick(o, film)
    it.add(o, cols, 1.0)
    it.add(kit.join([pool(r, 0.007, i, 0.12, c=(x, 0, z), n=18, rows=3) for i, (x, z, r) in enumerate(((0.38, 0.33, 0.045), (0.27, 0.4, 0.024), (-0.41, 0.3, 0.03), (0.43, -0.3, 0.02), (-0.36, -0.38, 0.026)))], 'drops'), cols[0], 0.7)
    # the rag that did not help
    rag = sheet(lambda u, v: (-0.22 + 0.22 * (u - 0.5) + 0.02 * math.sin(v * 7), 0.014 + 0.022 * (0.5 + 0.5 * math.sin(u * 13 + v * 5)) * (0.5 + 0.5 * math.sin(v * 11 - u * 4)), -0.24 + 0.17 * (v - 0.5) + 0.02 * math.sin(u * 8)), 22, 18, 0.007)
    pick(rag, lambda x, y, z: 1 if x > -0.21 + 0.04 * math.sin(z * 50) else 0)
    it.add(rag, [paint('#7a6a54', 'cloth', wash=1.0), paint('#241d1a', 'cloth', wash=0.8)], 0.9)
    it.finish()


@recipe('slime_trail')
def slime_trail():
    it = on_floor('slime_trail', 1300, turn=0.3, tex=512)
    # it comes in from the front and leaves under the wall at -z
    path = [(0.22, 0.45, 0.02), (0.27, 0.33, 0.075), (0.12, 0.18, 0.09), (-0.12, 0.1, 0.08), (-0.2, -0.05, 0.095), (-0.05, -0.2, 0.085), (0.12, -0.3, 0.1), (0.14, -0.47, 0.105)]
    slime = paint('#42591c', 'gem', rough=0.06, vary=0.2, edge=0.5, wash=0.7)
    o = smear(path, 0.018, 4, 100, 0.16)
    kit.noise_displace(o, 0.007, 0.05, 2)
    kit.deform(o, lambda p: (p[0], max(0.0015, p[1]), max(-0.47, p[2])))
    it.add(o, slime, 1.2)
    it.add(smear([(x + 0.0, z, w * 0.42) for x, z, w in path], 0.0245, 7, 80, 0.4), paint('#6d8a2c', 'gem', rough=0.05, edge=0.6, vary=0.14), 0.9)
    rnd = random.Random(5)
    bub = [ball((x + rnd.uniform(-0.05, 0.05), 0.017, z + rnd.uniform(-0.03, 0.03)), rnd.uniform(0.009, 0.02), sq=(1, 0.8, 1), sub=2) for x, z, _ in path[1:-1] for _ in range(3)]
    it.add(kit.join(bub, 'bubbles'), paint('#93b04a', 'gem', rough=0.05, edge=0.8), 0.9)
    it.add(kit.join([pool(r, 0.01, i, 0.15, c=(x, 0, z), n=16, rows=3) for i, (x, z, r) in enumerate(((0.38, 0.2, 0.03), (-0.31, 0.2, 0.035), (0.03, 0.02, 0.022), (-0.34, -0.12, 0.022), (0.32, -0.2, 0.03), (0.02, 0.36, 0.026)))], 'drops'), slime, 0.8)
    # what it did not digest
    it.add(kit.join([f.bone((-0.17, 0.028, 0.02), (-0.09, 0.03, 0.1), 0.012)], 'bone'), paint(BONE, 'bone', wash=1.0), 0.5)
    it.finish()


@recipe('wax_pool')
def wax_pool():
    it = on_floor('wax_pool', 1700, turn=0.3, tex=384)
    it.VIEW = (0.0, -1.0, 0.9)
    wax, red, old = paint('#dccfa8', 'skin', wash=0.8, rough=0.4, vary=0.08), paint('#8a2c26', 'skin', wash=0.8, rough=0.4, vary=0.1), paint('#b5a585', 'skin', wash=0.9, rough=0.45, vary=0.1)
    it.add(kit.noise_displace(pool(0.41, 0.016, 3, 0.16, n=80, rows=12, edge=5, lobes=(3, 7, 11, 17)), 0.006, 0.04, 2), old, 0.9)
    it.add(pool(0.27, 0.031, 6, 0.24, c=(-0.05, 0, -0.03), n=70, rows=10, edge=5, lobes=(4, 7, 12, 17)), wax, 0.9)
    it.add(pool(0.12, 0.026, 8, 0.28, c=(0.23, 0, 0.13), n=44, rows=6, edge=5, lobes=(3, 5, 9)), red, 0.7)
    rnd = random.Random(4)
    # stubs sunk in it, each with its own skirt of runs
    for x, z, r, h, m in ((-0.12, -0.08, 0.05, 0.11, wax), (0.0, 0.05, 0.036, 0.06, wax), (-0.18, 0.1, 0.033, 0.04, old), (0.23, 0.13, 0.036, 0.075, red), (0.07, -0.16, 0.04, 0.08, wax), (-0.27, -0.12, 0.028, 0.03, old), (0.13, -0.02, 0.026, 0.022, old)):
        y = 0.02
        parts = [lathe([(0, 0), (r * 1.9, 0.0), (r * 1.25, 0.014), (r * 1.02, 0.035 if h > 0.04 else h * 0.6), (r * 0.96, h), (r * 0.78, h + 0.004), (r * 0.6, h - 0.004), (0, h - 0.006)], c=(x, y, z), seg=22)]
        for i in range(6):
            a = i / 6 * TAU + rnd.uniform(-0.3, 0.3)
            c, s = math.cos(a), math.sin(a)
            parts.append(tube([(x + c * r * 0.92, y + h * rnd.uniform(0.7, 1.0), z + s * r * 0.92), (x + c * r * 1.08, y + h * 0.4, z + s * r * 1.08), (x + c * r * 1.9, y + 0.006, z + s * r * 1.9)], [r * 0.12, r * 0.2, r * 0.26], seg=6, samples=3))
        it.add(kit.noise_displace(kit.join(parts, 'stub'), 0.005, 0.03, int(x * 90)), m, 1.0)
        it.add(tube([(x, y + h - 0.016, z), (x + 0.004, y + h + 0.012, z)], 0.0032, seg=5, samples=2), paint('#1a1410'), 0.3)
    # one that fell over, long ago, and froze there
    it.add(kit.join([limb((-0.05, 0.035, 0.22), (0.11, 0.03, 0.3), 0.021, 0.023, seg=10, rings=4)], 'fallen'), wax, 0.5)
    it.finish()


@recipe('rose_petals')
def rose_petals():
    it = on_floor('rose_petals', 1900, turn=0.25)
    rnd = random.Random(6)

    def petal(seed):
        q = random.Random(seed).uniform(0.8, 1.2)
        return skin(lambda u, v: ((u - 0.5) * 0.05 * math.sin(math.pi * min(1, 0.12 + 0.78 * v)) ** 0.7 * q * 1.25, 0.004 + 0.045 * (u - 0.5) ** 2 + 0.028 * (v - 0.35) ** 2, (v - 0.5) * 0.05 - 0.007 * (1 - abs(u - 0.5) * 2) * (v > 0.9)), 4, 5)
    spots = [[], [], []]
    gap = 0.95  # the empty place, towards the front
    for i in range(96):
        a = rnd.uniform(0, TAU)
        da = abs((a - gap + math.pi) % TAU - math.pi)
        if da < 0.36:
            continue
        R = 0.35 + rnd.gauss(0, 0.028)
        spots[i % 3].append(((math.cos(a) * R, 0.001 + 0.011 * rnd.random() * (i % 3), math.sin(a) * R), (rnd.uniform(-0.35, 0.35), rnd.uniform(0, 6.28), rnd.uniform(-0.35, 0.35)), rnd.uniform(0.8, 1.2)))
    spots[0] += [((0.1, 0.001, -0.06), (0, 1, 0), 1.0), ((-0.05, 0.001, 0.12), (0, 2.3, 0), 0.9)]
    for i, c in enumerate(('#6e1420', '#8c1f2a', '#4a0f1c')):
        it.add(strew(petal(i), spots[i]), paint(c, 'skin', wash=0.8, vary=0.14, rough=0.6), 1.5)
    # the rose they came from, bare, laid in the middle
    it.add(tube([(-0.13, 0.008, 0.07), (-0.02, 0.012, 0.015), (0.1, 0.02, -0.07)], 0.005, seg=5), paint('#4a5a2c', 'skin', wash=0.9), 0.7)
    it.add(kit.join([ball((0.108, 0.022, -0.076), 0.014, sub=2)] + [spike((-0.13 + 0.05 * i, 0.012, 0.07 - 0.028 * i), (0.4, 0.3, 1 if i % 2 else -1), 0.014, 0.0035, 4) for i in range(1, 4)], 'hip'), paint('#4a5a2c', 'skin', wash=0.9), 0.5)
    it.add(kit.join([kit.transform(leaf(0.06, 0.018, 2, 0.4), rot=(0, 2.2, 0), at=(-0.02, 0.006, 0.05))], 'leaf'), paint('#4a5a2c', 'skin', wash=0.9), 0.5)
    it.finish()


@recipe('salt_circle')
def salt_circle():
    it = on_floor('salt_circle', 1900, turn=0.2, tex=512)
    salt = paint('#e6e2d8', 'stone', wash=0.45, edge=0.5, vary=0.05, grain=0.8)

    def line(pts, r, seed):
        o = tube([(x, 0.0, z) for x, z in pts], r, seg=8, samples=3)
        kit.noise_displace(o, 0.016, 0.03, seed)
        return kit.deform(o, lambda p: (p[0], 0.0015 + 0.62 * max(0, p[1]), p[2]))
    R, a0, a1 = 0.4, 1.25, 1.25 + TAU - 0.95
    ringp = [(math.cos(a) * R, math.sin(a) * R) for a in [a0 + (a1 - a0) * i / 40 for i in range(41)]]
    marks = [line(ringp, [0.009] + [0.0215] * 39 + [0.01], 2)]
    # inside it a triangle that touches the ring, and small signs between
    tri = [(math.cos(a) * R * 0.95, math.sin(a) * R * 0.95) for a in (-1.57, 0.52 + 1.57 * 0 + 2.1, 0.52)]
    for i, (p, q) in enumerate(((tri[0], tri[1]), (tri[0], tri[2]))):
        marks.append(line([p, ((p[0] + q[0]) / 2, (p[1] + q[1]) / 2), q], 0.0135, i + 4))
    marks.append(line([tri[1], (-0.1, 0.2), (0.0, 0.2)], [0.0135, 0.0135, 0.006], 6))
    marks.append(line([(math.cos(a) * 0.075, -0.02 + math.sin(a) * 0.075) for a in [i / 10 * TAU for i in range(11)]], 0.0105, 7))
    it.add(kit.join(marks, 'salt'), salt, 1.5)
    # the scuff: something dragged its foot out through the line
    fan = [smear([(0.05 + i * 0.03, 0.27 - 0.012 * i, 0.003), (0.12 + i * 0.045, 0.36 - 0.018 * i, 0.011), (0.19 + i * 0.058, 0.455 - 0.05 * i, 0.002)], 0.006, i + 3, 16, 0.5) for i in range(5)]
    it.add(kit.join(fan, 'scuff'), salt, 0.9)
    rnd = random.Random(3)
    grains = [pool(rnd.uniform(0.006, 0.013), 0.007, i, 0.2, c=(x, 0, z), n=7, rows=1) for i, (x, z) in enumerate([(max(-0.45, min(0.45, rnd.gauss(0.24, 0.1))), max(-0.45, min(0.45, rnd.gauss(0.34, 0.07)))) for _ in range(20)])]
    it.add(kit.join(grains, 'grains'), salt, 0.9)
    # candles set on three of its points went out
    for x, z, h in ((tri[0][0], tri[0][1] + 0.0, 0.07), (tri[1][0] + 0.0, tri[1][1], 0.035)):
        it.add(pool(0.045, 0.012, 4, 0.2, c=(x, 0.008, z), n=20, rows=3), paint('#2a2426', 'skin', rough=0.4), 0.5)
        f.candle(it, (x, 0.012, z), h, 0.02, color='#2f282a')
    it.finish()


URN = [(0.075, 0.0), (0.09, 0.02), (0.14, 0.1), (0.155, 0.18), (0.135, 0.25), (0.085, 0.29), (0.08, 0.31), (0.1, 0.325)]


@recipe('burst_urn')
def burst_urn():
    it = on_floor('burst_urn', 2100, turn=0.3, tex=512)
    it.VIEW = (0.0, -1.0, 0.9)
    clay, inside = paint('#4e5a5c', 'stone', wash=1.0, vary=0.1, rough=0.6), paint('#8a7f70', 'stone', wash=0.9)
    # it fell on its side and its belly gave way
    body = shard(URN, 0.5, TAU - 0.6, 0.02, 0.325, 0.016, 0.0, 2, 44, 14)
    kit.deform(body, lambda p: (p[0] * (1 + 0.0 * p[1]), p[1], p[2]))
    teeth = kit.join([kit.transform(hull([(0, 0, 0), (0.03 * s, 0.05, 0), (0, 0.09, 0), (0, 0.045, 0.016)]), at=(math.cos(a) * 0.145, 0.08 + 0.05 * i, math.sin(a) * 0.145)) for i in range(3) for s, a in ((1, 0.5), (-1, -0.6))], 'teeth')
    foot = lathe([(0, 0.0), (0.08, 0.0), (0.085, 0.02), (0, 0.025)], seg=30)
    band = shard([(r + 0.007, y) for r, y in URN], 0.5, TAU - 0.6, 0.225, 0.245, 0.01, 0.0, 3, 36, 2)
    kit.delete(teeth)
    parts = [body, foot, band]
    for o in parts:
        kit.transform(o, rot=(0, 0.75, 0))
        kit.transform(o, rot=(1.38, 0, 0))
        kit.transform(o, rot=(0, -1.0, 0))
    low = min(kit.coords(o)[:, 2].min() for o in parts)
    for o in parts:
        kit.transform(o, at=(0.1, -low + 0.002, -0.2), rot=(0, 0, 0))
    it.add(kit.join([body, foot], 'urn'), clay, 1.5)
    it.add(band, paint('#a88a4a', 'metal', rough=0.45, wash=1.0), 0.6)
    ash = pool(0.27, 0.05, 5, 0.22, sq=(1.1, 0.85), c=(-0.06, 0, 0.08), n=54, rows=12, edge=1.7)
    it.add(kit.noise_displace(kit.noise_displace(ash, 0.02, 0.06, 2), 0.008, 0.015, 3), paint('#918d87', 'skin', wash=0.8, vary=0.08, rough=0.95), 0.9)
    rnd = random.Random(8)
    for i, (x, z, a, y0, y1) in enumerate(((-0.3, -0.16, 1.0, 0.08, 0.24), (0.33, 0.1, 0.8, 0.1, 0.22), (-0.36, 0.22, 0.6, 0.12, 0.23), (0.2, 0.33, 0.7, 0.05, 0.18), (-0.1, 0.38, 0.5, 0.1, 0.2), (-0.12, -0.36, 0.6, 0.1, 0.2))):
        it.add(lay(shard(URN, 0, a, y0, y1, 0.014, 0.09, i + 2, 7, 6), (x, z), rnd.uniform(0, 6), (rnd.uniform(-0.2, 0.2), 0, (1 if i % 2 else -1) * 1.5)), clay if i % 2 else inside, 0.7)
    gold = paint('gold', 'metal', rough=0.22)
    r = (-0.1, 0.062, 0.14)
    it.add(ring(r, 0.034, 0.0068, rot=(0.5, 0.3, 0.25), seg=26, rseg=7), gold, 1.1)
    it.add(kit.transform(crystal((0, 0, 0), (0, 1, 0), 0.018, 0.0125, sides=6, tip=0.6), rot=(-1.05, 0.3, 0), at=(-0.1, 0.075, 0.105)), paint('#b0202c', 'gem', emit=0.3), 0.5)
    it.add(kit.join([f.boulder((x, 0.045, z), 0.013, seed=i, n=7) for i, (x, z) in enumerate(((0.05, 0.05), (-0.19, 0.03), (0.0, 0.2), (-0.23, 0.14), (0.09, 0.14)))], 'bits'), paint(BONE, 'bone', wash=0.8), 0.5)
    it.finish()


@recipe('sand_drift')
def sand_drift():
    it = on_floor('sand_drift', 1500, turn=0.35, tex=512)
    it.VIEW = (0.0, -1.0, 0.8)
    from mathutils import noise as mnoise
    k = wobble(4, 0.14, (3, 5, 8))

    def at(u, v):  # banked in the corner at -x, -z, thinning out in tongues
        a = u * math.pi / 2
        r = v * (0.84 * k(a * 2) + 0.03 * math.sin(a * 11))
        x, z = -0.46 + math.cos(a) * r, -0.46 + math.sin(a) * r
        t = v
        h = 0.185 * (1 - t) ** 1.6 * (0.55 + 0.45 * abs(math.cos(a * 2))) + 0.03 * (1 - t ** 5)
        h += 0.0055 * math.sin((r * 58) + 2.2 * math.sin(a * 5)) * kit.smoothstep(0.1, 0.35, t) * (1 - t ** 4)
        h *= kit.smoothstep(-0.46, -0.36, x) * kit.smoothstep(-0.46, -0.36, z)  # (it may lie away from walls)
        return (min(0.46, x), 0.0015 + max(0, h + 0.012 * mnoise.noise((x * 7, z * 7, 0)) * (1 - t)), min(0.46, z))
    it.add(skin(at, 80, 64), paint('#a08c62', 'skin', wash=0.8, vary=0.09, rough=0.95), 1.0)
    # it is covering a skull and a shield's edge
    f.skull(it, (-0.17, 0.062, -0.08), 0.062, rot=(-0.25, 0.7, 0.3), color='#dccfa8', jaw=False, detail=1.3)
    it.add(kit.transform(kit.join([lathe([(0, 0.03), (0.05, 0.026), (0.058, 0.01), (0.13, 0.004), (0.14, 0.008), (0.14, -0.004), (0, -0.004)], seg=36)], 'shield'), rot=(0.55, 0.2, -0.4), at=(0.12, 0.035, -0.3)), rust(), 0.8)
    it.add(pebbles([(0.28, 0.12, 0.022), (0.05, 0.3, 0.02), (0.37, -0.12, 0.016), (-0.3, 0.38, 0.018)]), paint('#a08a62', 'stone'), 0.4)
    it.finish()


@recipe('loose_flagstone')
def loose_flagstone():
    it = on_floor('loose_flagstone', 1700, turn=0.35, tex=512)
    it.VIEW = (0.0, -1.0, 0.75)
    rock = paint(STONE, 'stone', wash=1.0)
    it.add(skin(lambda u, v: ((u - 0.5) * 0.74, 0.004, (v - 0.5) * 0.66), 2, 2), paint('#060505', 'cloth', wash=0, edge=0), 0.3)
    slab_ = stone((0, 0, 0), (0.68, 0.055, 0.6), seed=5, rough=0.011, bevel=0.012)
    # one corner is chipped, a crack runs in from it
    kit.cut(slab_, box((0.34, 0.0, 0.3), (0.16, 0.2, 0.07), rot=(0, 0.75, 0)))
    crack = [(0.3, 0.24), (0.19, 0.16), (0.13, 0.04), (0.02, -0.03), (-0.03, -0.12)]
    from lib import surface
    surface.groove(slab_, [(x, 0.027, z) for x, z in crack], 0.011, 0.02)
    it.add(kit.transform(slab_, rot=(0.19, 0.03, -0.05), at=(0.0, 0.092, 0.0), pivot=(0, 0, 0)), rock, 1.2)
    # the setts round it, shoved aside
    rnd = random.Random(2)
    rim = [stone((x, 0.012, z), (w, 0.034, d), rot=(0, rnd.uniform(-0.06, 0.06), rnd.uniform(-0.05, 0.05)), seed=i + 3, rough=0.007) for i, (x, z, w, d) in enumerate(((-0.415, -0.2, 0.09, 0.36), (-0.415, 0.2, 0.09, 0.36), (0.415, -0.24, 0.09, 0.3), (0.42, 0.13, 0.085, 0.36), (-0.18, -0.4, 0.34, 0.1), (0.2, -0.4, 0.34, 0.1), (-0.2, 0.41, 0.36, 0.09), (0.18, 0.415, 0.3, 0.085)))]
    it.add(kit.join(rim, 'rim'), paint('#746c60', 'stone', wash=1.0), 1.0)
    # finger bones over the edge
    fing = []
    for i, x in enumerate((-0.13, -0.085, -0.045, -0.005)):
        L = (0.9, 1.0, 1.05, 0.85)[i]
        p = [(x, 0.03, -0.2), (x, 0.03, -0.2)]
        a, b, c, d = (x * 0.9, 0.012, 0.335), (x, 0.052, 0.362), (x, 0.088, 0.33), (x * 1.02, 0.092, 0.33 - 0.055 * L)
        fing += [f.bone(q, w, 0.0105) for q, w in ((a, b), (b, c), (c, d))]
    it.add(kit.join(fing, 'fingers'), paint(BONE, 'bone', wash=1.0), 1.1)
    it.add(pebbles([(0.33, 0.34, 0.028), (0.25, 0.37, 0.016), (-0.33, 0.35, 0.018)]), rock, 0.4)
    it.finish()


# ---------------------------------------------------------------- hanging overhead


TOP = 2.35


@recipe('hanging_cage')
def hanging_cage():
    it = overhead('hanging_cage', 2500, tex=384)
    old, m = rust(), 'cage'
    it.pivot(m, (0, TOP, 0))
    # a gibbet: bands of iron in the shape of a man
    rows = [(1.37, 0.085), (1.47, 0.095), (1.62, 0.115), (1.76, 0.15), (1.87, 0.17), (1.94, 0.115), (1.97, 0.085), (2.05, 0.095), (2.12, 0.06)]
    prof = [(r, y) for y, r in rows]
    R = lambda y: kit.curve(rows, y)
    bars = []
    for i in range(8):
        a = i / 8 * TAU + 0.2
        bars.append(tube([(math.cos(a) * r, y, math.sin(a) * r * 0.86) for y, r in rows] + [(0, 2.15, 0)], 0.0085, seg=5, samples=2, sq=0.6))
    it.add(kit.join(bars, 'bars'), old, 2.2, move=m)
    it.add(kit.join([ring((0, y, 0), R(y), 0.0085, sq=0.86, seg=28, rseg=6, flat=2.0) for y in (1.38, 1.54, 1.7, 1.86, 1.965, 2.07)] + [lathe([(0, 1.355), (0.085, 1.36), (0.09, 1.38), (0, 1.38)], seg=18, sq=0.86), ring((0, 2.17, 0), 0.026, 0.009, rot=(math.pi / 2, 0, 0), seg=14)], 'bands'), old, 1.7, move=m)
    it.add(chain([(0, 2.185, 0), (0, TOP, 0)], 0.06, 0.038, 0.0075), iron(), 1.0, move=m)
    # nobody has taken down what is left
    bone = paint(BONE, 'bone', wash=1.0)
    f.skull(it, (0.01, 2.02, 0.01), 0.052, rot=(0.35, 0.3, 0.25), detail=0.9, move=m)
    it.add(f.ribcage((0.0, 1.71, 0.0), 0.075, 0.17, n=5, lean=(0.05, 0.2, 0.1)), bone, 1.2, move=m)
    it.add(kit.join([f.bone(p, q, 0.0125) for p, q in (((-0.09, 1.86, 0.0), (-0.1, 1.7, 0.07)), ((-0.1, 1.7, 0.07), (-0.13, 1.57, 0.15)), ((0.04, 1.68, 0.0), (0.05, 1.5, 0.04)), ((0.05, 1.5, 0.04), (0.035, 1.39, -0.02)), ((-0.04, 1.42, 0.02), (0.06, 1.4, -0.03)))], 'limbs'), bone, 1.2, move=m)
    it.add(sheet(lambda u, v: (-0.09 + 0.17 * u, 1.74 - 0.17 * v - 0.03 * math.sin(u * 15) * v, 0.055 + 0.02 * math.sin(u * 9)), 12, 6, 0.006), paint('#5a4a38', 'cloth', wash=1.0), 0.7, move=m)
    it.finish()


@recipe('hanging_banners')
def hanging_banners():
    it = overhead('hanging_banners', 2100, turn=0.2)
    y = lambda x: 2.2 - 0.17 * (1 - (x / 0.93) ** 2) + 0.02 * x
    rope = paint('#8a7550', 'cloth', wash=1.0)
    it.add(tube([(x, y(x), 0) for x in [-0.93 + i * 1.86 / 14 for i in range(15)]], 0.0105, seg=6, samples=2), rope, 0.9)
    it.add(kit.join([tube([(s * 0.93, y(s * 0.93), 0), (s * 0.94, 2.28, 0), (s * 0.94, TOP, 0)], 0.0105, seg=6) for s in (-1, 1)], 'ties'), rope, 0.5)
    it.add(kit.join([ring((s * 0.935, 2.215, 0), 0.02, 0.007, rot=(0, 0.3, math.pi / 2), seg=12, rseg=5) for s in (-1, 1)] + [lathe([(0, 0), (0.03, 0), (0.026, -0.02), (0, -0.026)], c=(s * 0.94, TOP, 0), seg=10) for s in (-1, 1)], 'hooks'), iron(), 0.6)
    cols = [paint(c, 'cloth', wash=0.9, vary=0.12) for c in ('#7a2024', '#b08838', '#27466a', '#4a5a34')]
    gold = paint('#d0b060', 'cloth', wash=0.7)
    for m in ('a', 'b', 'c'):
        it.pivot(m, (0, 2.05, 0))
    n = 9
    for i in range(n):
        if i == 6:  # one is missing, its loops left on the line
            x = -0.8 + i * 0.2
            it.add(kit.join([ring((x + d, y(x + d) - 0.004, 0), 0.014, 0.004, rot=(0, 0, math.pi / 2), seg=10, rseg=4) for d in (-0.06, 0.055)], 'loops'), rope, 0.3)
            continue
        x, L = -0.8 + i * 0.2, (0.34, 0.27, 0.36, 0.3, 0.38, 0.29, 0, 0.37, 0.28)[i]
        torn = i in (3, 7)

        def flag(u, v, x=x, L=L, i=i, torn=torn):
            w = 0.082 * (1 - v ** 1.25 * (0.95 if i % 2 == 0 else 0.0))
            q = x + (u - 0.5) * 2 * w
            tail = 1 if i % 2 == 0 else 1 - 0.3 * (1 - abs(u - 0.5) * 2)
            if torn:
                tail *= 0.72 + 0.16 * math.sin(u * 17 + i)
            return (q, y(x + (u - 0.5) * 0.164) + 0.004 - L * v * tail, 0.022 * math.sin(v * 6 + i) * v + 0.014 * math.sin(u * 7 + i * 2) * v)
        o = sheet(flag, 14, 18, 0.008)
        k = i % 4
        pick(o, lambda px, py, pz, x=x, i=i, L=L: 1 if y(px) - py < 0.028 or 0.045 < y(px) - py < 0.056 or (abs(abs(px - x) + abs(y(px) - py - 0.115) * 0.8 - 0.026) < 0.0075) else 0)
        it.add(o, [cols[k], gold], 1.1, move='abc'[i % 3])
    it.finish()


@recipe('hanging_roots')
def hanging_roots():
    it = overhead('hanging_roots', 2200, tex=384)
    rnd = random.Random(9)
    bark, hair = paint('#5a4430', 'wood', wash=1.0, vary=0.12), paint('#8a7050', 'wood', wash=0.9, vary=0.1)
    sod = kit.fuse([f.boulder((x, 2.32, z), r, sq=(1.1, 0.5, 1), seed=i + 2, n=16) for i, (x, z, r) in enumerate(((0, 0, 0.24), (-0.24, 0.08, 0.17), (0.25, -0.05, 0.18), (0.08, 0.23, 0.15), (-0.08, -0.24, 0.16)))], 0.016, 1)
    kit.deform(sod, lambda p: (p[0], min(TOP, p[1]), p[2]))
    it.add(kit.noise_displace(sod, 0.035, 0.06, 2), paint('#3d3226', 'stone', wash=1.0), 0.9)
    big, fine, drops = [], [], []
    for i in range(12):
        a, d = i * 2.4, 0.3 * ((i + 0.5) / 12) ** 0.5
        x, z = math.cos(a) * d, math.sin(a) * d
        L = rnd.uniform(0.4, 0.86) * (1.1 - d)
        L = min(L, 0.88)
        r = rnd.uniform(0.013, 0.03)
        pts = [(x, 2.3, z)]
        for j in range(1, 6):
            t = j / 5
            pts.append((x * (1 + 0.25 * t) + rnd.uniform(-0.05, 0.05), 2.3 - L * t, z * (1 + 0.25 * t) + rnd.uniform(-0.05, 0.05)))
        big.append(tube(pts, [r * 1.5, r, r * 0.75, r * 0.45, r * 0.12], seg=7, samples=4))
        for j in range(1, 5):  # side hairs
            for _ in range(3):
                p = kit.on_path(pts, rnd.uniform(j / 6, (j + 1) / 6))
                b = rnd.uniform(0, TAU)
                q = rnd.uniform(0.04, 0.09)
                fine.append(tube([p, add(p, (math.cos(b) * q * 0.7, -q * 0.3, math.sin(b) * q * 0.7)), add(p, (math.cos(b) * q, -q * 1.2, math.sin(b) * q))], [0.0045, 0.0035, 0.0015], seg=4, samples=2))
        if i % 2 == 0:
            e = pts[-1]
            drops.append(lathe([(0, 0), (0.011, -0.02), (0.0135, -0.03), (0.009, -0.041), (0, -0.044)], c=add(e, (0, 0.006, 0)), seg=9))
    it.add(kit.noise_displace(kit.join(big, 'roots'), 0.008, 0.03, 3), bark, 1.9)
    fine = [kit.deform(o, lambda p: (p[0], max(1.37, p[1]), p[2])) for o in fine[:90]]
    it.add(kit.join(fine, 'hairs'), hair, 2.2)
    it.add(kit.join(drops, 'drops'), paint('#a8d4e0', 'gem', rough=0.04, emit=0.15), 1.2)
    it.finish()


@recipe('stalactites')
def stalactites():
    it = overhead('stalactites', 1900, tex=384)
    wet = paint('#a08f78', 'stone', wash=1.0, rough=0.45, vary=0.12, edge=0.8)
    root = kit.fuse([f.boulder((x, 2.33, z), r, sq=(1, 0.42, 1), seed=i + 5, n=18) for i, (x, z, r) in enumerate(((0, 0, 0.3), (-0.25, 0.1, 0.17), (0.25, -0.12, 0.18), (0.16, 0.22, 0.16)))], 0.016, 2)
    kit.deform(root, lambda p: (p[0], min(TOP, p[1]), p[2]))
    it.add(kit.noise_displace(root, 0.025, 0.07, 2), wet, 0.9)
    teeth = [((-0.03, -0.02), 0.86, 0.13, (0.02, 0.0)), ((0.2, -0.12), 0.58, 0.095, (0.01, -0.01)), ((-0.23, 0.08), 0.48, 0.09, (-0.02, 0.01)), ((0.13, 0.18), 0.66, 0.085, (0.0, 0.02)), ((-0.12, -0.22), 0.36, 0.075, (0, 0)), ((0.31, 0.08), 0.27, 0.06, (0, 0)), ((-0.1, 0.22), 0.3, 0.06, (0, 0)), ((0.06, -0.3), 0.24, 0.055, (0, 0)), ((-0.35, -0.06), 0.2, 0.05, (0, 0))]
    for i, ((x, z), h, r, lean) in enumerate(teeth):
        it.add(spire((x, 2.31, z), h, r, i + 2, lean, down=True, seg=20, rough=0.014), wet, 1.0)
    drop = lambda c, k=1.0: lathe([(0, 0.0), (0.01 * k, -0.022 * k), (0.014 * k, -0.034 * k), (0.01 * k, -0.046 * k), (0, -0.05 * k)], c=c, seg=9)
    water = paint('#a8dcec', 'gem', rough=0.04, emit=0.2)
    it.pivot('drip', (0, 1.5, 0))
    it.pivot('drop', (0, 1.7, 0))
    it.add(drop((-0.012, 1.472, -0.018), 1.1), water, 1.0, move='drip')
    it.add(kit.join([drop((0.13, 1.66, 0.198)), drop((-0.252, 1.845, 0.09))], 'two'), water, 1.0, move='drop')
    it.finish()


@recipe('hanging_bones')
def hanging_bones():
    it = overhead('hanging_bones', 2300, tex=384)
    bone, old, cord = paint(BONE, 'bone', wash=1.0), paint('#a8976e', 'bone', wash=1.0), paint('#4a3a2a', 'cloth', wash=1.0)
    m, n = 'outer', 'inner'
    it.pivot(m, (0, TOP, 0))
    it.pivot(n, (0, TOP, 0))
    # a hoop of willow under three cords
    y = 2.12
    it.add(kit.noise_displace(ring((0, y, 0), 0.23, 0.0125, seg=40, rseg=7), 0.006, 0.03, 2), paint('#5c4630', 'wood', wash=1.0), 1.1, move=m)
    lines = [tube([(math.cos(a) * 0.23, y, math.sin(a) * 0.23), (0, TOP - 0.03, 0)], 0.0048, seg=4) for a in (0.3, 2.4, 4.5)]
    parts, parts2 = [], []
    for i in range(9):
        a = i / 9 * TAU + 0.15
        x, z = math.cos(a) * 0.23, math.sin(a) * 0.23
        L = (0.3, 0.2, 0.26, 0.17, 0.32, 0.22, 0.28, 0.18, 0.25)[i]
        h = y - (0.1, 0.16, 0.08, 0.19, 0.11, 0.15, 0.07, 0.17, 0.12)[i]
        lines.append(tube([(x, y + 0.014, z), (x, h - 0.03, z)], 0.0042, seg=4))
        t = 0.1 * math.sin(i * 2.1)
        (parts if i % 2 else parts2).append(f.bone((x + t * 0.3, h, z), (x - t * 0.3, h - L, z + t * 0.2), 0.0175))
        lines.append(ring((x + t * 0.28, h - 0.02, z), 0.016, 0.005, seg=9, rseg=4))
    it.add(kit.join(lines, 'cords'), cord, 1.3, move=m)
    it.add(kit.join(parts, 'bones'), bone, 1.5, move=m)
    it.add(kit.join(parts2, 'older'), old, 1.5, move=m)
    # in the middle a small horned skull, turning the other way
    it.add(tube([(0, TOP, 0), (0, 1.86, 0)], 0.0055, seg=5), cord, 0.6, move=n)
    f.skull(it, (0, 1.79, 0), 0.062, rot=(0.1, 0.4, 0.08), move=n)
    it.add(kit.join([tube([(s * 0.045, 1.83, 0.0), (s * 0.12, 1.86, -0.02), (s * 0.145, 1.94, 0.01)], [0.016, 0.012, 0.002], seg=7) for s in (-1, 1)], 'horns'), old, 0.8, move=n)
    fe = [tube([(0.0, 1.735, 0.0), (0, 1.62, 0)], 0.004, seg=4), ball((0, 1.68, 0), 0.0145, sub=2), ball((0, 1.65, 0), 0.0115, sub=2)]
    it.add(kit.join(fe, 'beads'), paint('#8a2c26', 'gem', rough=0.4), 0.7, move=n)
    it.add(kit.join([kit.transform(sheet(lambda u, v: ((u - 0.5) * 0.045 * math.sin(math.pi * min(1, 0.1 + v * 0.88)) ** 0.6, -0.17 * v, 0.015 * math.sin(v * 3)), 2, 7, 0.004), rot=(0, t, r), at=(0, 1.63, 0)) for t, r in ((0.2, 0.25), (1.6, -0.2), (0.3, -0.12))], 'feathers'), paint('#2b2a30', 'cloth', wash=0.9), 0.9, move=n)
    it.finish()


@recipe('hanging_herbs')
def hanging_herbs():
    it = overhead('hanging_herbs', 2500, turn=0.3, tex=384)
    wood, cord = paint(OLD, 'wood', wash=1.0), paint('#a08a5e', 'cloth', wash=0.9)
    pole = tube([(-0.46, 2.1, 0), (-0.1, 2.085, 0.01), (0.46, 2.11, 0)], [0.024, 0.027, 0.02], seg=10, samples=6)
    it.add(kit.noise_displace(pole, 0.008, 0.04, 2), wood, 0.9)
    it.add(kit.join([tube([(x, TOP, 0), (x, 2.12, 0)], 0.008, seg=5) for x in (-0.36, 0.36)] + [ring((x + d, 2.098, 0.003), 0.03, 0.007, rot=(0, 0, math.pi / 2), seg=12, rseg=5) for x in (-0.36, 0.36) for d in (-0.008, 0.008)], 'ropes'), cord, 0.9)
    rnd = random.Random(5)
    stem, sage, black = paint('#7a7648', 'skin', wash=1.0, rough=0.8), paint('#7f8f5e', 'skin', wash=1.0, vary=0.14, rough=0.8), paint('#29222a', 'skin', wash=0.9, vary=0.12, rough=0.6)
    lav, red = paint('#7a5a9a', 'skin', wash=0.8, vary=0.16, rough=0.8), paint('#a8321f', 'skin', wash=0.8, rough=0.35)
    stalks, ties, groups = [], [], {'lav': [], 'sage': [], 'black': [], 'red': []}
    for x, kind, L in ((-0.27, 'lav', 0.5), (-0.11, 'sage', 0.42), (0.035, 'black', 0.58), (0.17, 'red', 0.36), (0.29, 'lav', 0.44)):
        y0 = 2.07
        ties.append(ring((x, y0 - 0.065, 0), 0.019, 0.008, seg=12, rseg=5, flat=1.5))
        ties.append(tube([(x, y0 - 0.06, 0.012), (x, y0 + 0.04, 0.03), (x, y0 + 0.045, -0.02), (x, y0 - 0.06, -0.012)], 0.0045, seg=4, samples=2))
        n = {'lav': 15, 'sage': 11, 'black': 11, 'red': 4}[kind]
        for i in range(n):
            a, q = i * 2.4, (0.02 + 0.075 * ((i + 0.5) / n) ** 0.5)
            ex, ez, ey = x + math.cos(a) * q, math.sin(a) * q, y0 - L * rnd.uniform(0.82, 1.0)
            mid = (x + math.cos(a) * q * 0.35, y0 - L * 0.42, math.sin(a) * q * 0.35)
            stalks.append(tube([(x + math.cos(a) * 0.018, y0 - 0.005, math.sin(a) * 0.018), (x + math.cos(a) * 0.012, y0 - 0.07, math.sin(a) * 0.012), mid, (ex, ey + 0.05, ez)], 0.0036, seg=4, samples=2))
            if kind == 'lav':
                groups['lav'].append(tube([(lerp(mid, (ex, ey, ez), 0.35)), lerp(mid, (ex, ey, ez), 0.7), (ex, ey, ez)], [0.009, 0.0155, 0.004], seg=6, samples=3))
            elif kind == 'red':
                for j in range(3):  # peppers
                    p = lerp(mid, (ex, ey, ez), j * 0.45)
                    b = a + j * 2.1
                    groups['red'].append(tube([p, add(p, (math.cos(b) * 0.02, -0.03, math.sin(b) * 0.02)), add(p, (math.cos(b) * 0.026, -0.09, math.sin(b) * 0.026))], [0.012, 0.015, 0.002], seg=7, samples=3))
            else:
                for j in range(5):
                    p = lerp(mid, (ex, ey, ez), j / 4)
                    o = leaf(0.085 if kind == 'sage' else 0.1, 0.02 if kind == 'sage' else 0.0125, i + j, 0.3)
                    kit.transform(o, at=(0, 0, 0.035))
                    groups[kind].append(kit.transform(o, rot=(1.0 + rnd.uniform(-0.3, 0.3), a + j * 2.2, 0), at=p))
    it.add(kit.join(stalks, 'stalks'), stem, 1.2)
    it.add(kit.join(ties, 'ties'), cord, 0.7)
    for k, m, d in (('lav', lav, 1.6), ('sage', sage, 1.7), ('black', black, 1.6), ('red', red, 1.1)):
        it.add(kit.join(groups[k], k), m, d)
    it.finish()


@recipe('hanging_chains')
def hanging_chains():
    it = overhead('hanging_chains', 2700, tex=384)
    dark, old = iron(), rust()
    # a pulley block on the ceiling
    it.add(kit.join([box((0, 2.32, 0), (0.62, 0.06, 0.12), bevel=0.01)], 'beam'), paint(BLACKWOOD, 'wood', edge=0.8), 0.6)
    it.add(kit.join([box((-0.02, 2.235, s * 0.035), (0.09, 0.15, 0.01), bevel=0.003) for s in (-1, 1)] + [lathe([(0, -0.028), (0.062, -0.028), (0.064, -0.02), (0.045, -0.01), (0.045, 0.01), (0.064, 0.02), (0.062, 0.028), (0, 0.028)], c=(-0.02, 2.215, 0), rot=(math.pi / 2, 0, 0), seg=24)], 'pulley'), dark, 1.1)
    for m, x in (('hook', 0.03), ('long', -0.07), ('short', 0.24)):
        it.pivot(m, (x, 2.24, 0))
    it.add(chain([(0.03, 1.74, 0), (0.03, 2.2, 0)], 0.062, 0.04, 0.0082), dark, 1.6, move='hook')
    it.add(chain([(-0.07, 1.44, 0), (-0.07, 2.2, 0)], 0.062, 0.04, 0.0082), old, 1.9, move='long')
    it.add(chain([(0.24, 1.78, 0), (0.24, 2.3, 0)], 0.062, 0.04, 0.0082), old, 1.6, move='short')
    # the hook, big enough for an ore tub
    c = (0.03, 1.5, 0)
    pts = [(0.03, 1.7, 0), (0.03, 1.62, 0)] + [(c[0] + 0.082 * math.sin(a), c[1] + 0.082 * math.cos(a), 0) for a in [0.0 + i * 0.52 for i in range(9)]]
    it.add(kit.join([tube(pts, [0.017, 0.018, 0.022, 0.026, 0.025, 0.02, 0.004], seg=10, samples=3), ball((0.03, 1.7, 0), 0.034, sq=(1, 0.8, 0.8)), ring((0.03, 1.745, 0), 0.026, 0.0095, rot=(math.pi / 2, 0, 0), seg=16)], 'hook'), paint('#6a6664', 'metal', rough=0.42, wash=1.0), 1.4, move='hook')
    # a broken shackle ends the short one
    it.add(kit.join([tube([(0.24 + 0.055 * math.sin(a), 1.7 + 0.055 * math.cos(a), 0) for a in [0.2 + i * 0.5 for i in range(10)]], 0.0125, seg=7, samples=2, sq=1.6)], 'shackle'), old, 0.8, move='short')
    it.finish()


@recipe('hanging_cocoons')
def hanging_cocoons():
    it = overhead('hanging_cocoons', 2000, tex=384)
    web, wrap = silk(vary=0.1), paint('#e2ddcf', 'cloth', wash=0.6)
    big = ((-0.17, -0.06, 0.15, 0.6, 1.38, 3, 'slow'), (0.2, 0.06, 0.115, 0.42, 1.62, 5, 'slow'), (0.0, 0.24, 0.07, 0.22, 1.6, 8, 'twitch'))
    it.pivot('slow', (0, TOP, 0))
    it.pivot('twitch', (0.0, 2.3, 0.24))
    for x, z, r, h, y, s, m in big:
        body, wind = cocoon((0, 0, 0), r, h, seed=s, wraps=8)
        for o in (body, wind):  # (the head hangs down: narrow above)
            kit.transform(o, at=(x, y, z))
        it.add(body, web, 1.4, move=m)
        it.add(wind, wrap, 1.0, move=m)
        lines = [tube([(x, y + h * 0.95, z), (x, y + h + 0.03, z), (x + d * 0.3, 2.28, z), (x + d, TOP, z + e)], [r * 0.35, 0.012, 0.006, 0.008], seg=6, samples=3) for d, e in ((-0.06, 0.02), (0.05, 0.04), (0.0, -0.06))]
        it.add(kit.join(lines, 'lines'), web, 0.9, move=m)
    # a hand presses out of the largest
    it.add(kit.join([limb((-0.19 + dx, 1.7, 0.055), (-0.19 + dx * 1.7, 1.76 + 0.012 * math.cos(dx * 30), 0.085), 0.0145, 0.0095, seg=7, rings=2) for dx in (-0.032, -0.011, 0.011, 0.032)] + [ball((-0.19, 1.68, 0.06), 0.04, sq=(1, 1, 0.5), sub=2), limb((-0.15, 1.675, 0.06), (-0.115, 1.705, 0.075), 0.013, 0.009, seg=7, rings=2)], 'hand'), web, 1.0, move='slow')
    # the web they are slung from
    rnd = random.Random(4)
    net = [strand((math.cos(a) * 0.44, TOP, math.sin(a) * 0.44), (math.cos(b) * 0.44, TOP - 0.02, math.sin(b) * 0.44), 0.0048, 0.05) for a, b in ((0, 3.3), (0.8, 3.9), (1.6, 4.8), (2.4, 5.6), (0.4, 2.0), (4.2, 5.9), (3.0, 4.4))]
    it.add(kit.join(net, 'net'), web, 1.0)
    it.add(kit.join([pool(0.05, 0.02, 3, 0.3, c=(x, 0, z), n=12, rows=3) and kit.noise_displace(ball((x, TOP, z), 0.06, sq=(1, 0.35, 1), sub=2), 0.02, 0.04, i) for i, (x, z) in enumerate(((-0.17, -0.06), (0.2, 0.06), (0.0, 0.24)))], 'anchors'), web, 0.6)
    it.finish()


@recipe('broken_beam')
def broken_beam():
    it = overhead('broken_beam', 1700, turn=0.3, tex=384)
    wood, raw = paint('#5a4632', 'wood', wash=1.0, vary=0.12), paint('#a8814e', 'wood', wash=0.9)
    rnd = random.Random(6)

    def half(s):
        """From the wall at s towards the break, sagging."""
        o = kit.remesh(box((0, 0, 0), (0.92, 0.15, 0.15), bevel=0.014), 0.0125, 0)
        # the broken end is a brush of splinters
        def jag(p):
            t = kit.smoothstep(0.2, 0.46, p[0])
            n = 0.5 + 0.5 * math.sin(p[1] * 95 + s) * math.sin(p[2] * 80 + 1 + s)
            return (p[0] - t * 0.24 * n, p[1], p[2])
        kit.noise_displace(kit.deform(o, jag), 0.012, 0.05, 3 + s)
        pick(o, lambda x, y, z: 1 if x > 0.24 + 0.05 * math.sin(y * 70) else 0)
        splints = [spike((0.3, y, z), (1, rnd.uniform(-0.15, 0.15), rnd.uniform(-0.12, 0.12)), rnd.uniform(0.12, 0.24), rnd.uniform(0.012, 0.02), 4) for y in (-0.05, -0.01, 0.045) for z in (-0.045, 0.0, 0.045)]
        both = [o, kit.join(splints, 'splints')]
        for q in both:
            kit.transform(q, rot=(0, 0, -0.27), pivot=(-0.46, 0, 0), at=(-0.48, 2.2, 0))
            if s > 0:
                kit.transform(q, rot=(0, math.pi, 0))
                kit.transform(q, rot=(0.0, 0.03, -0.05), pivot=(0.94, 2.2, 0))
        it.add(both[0], [wood, raw], 1.2)
        it.add(both[1], raw, 1.1)
    half(-1)
    half(1)
    # iron straps where it met the walls, one brace pulled loose, a rope somebody hoped would hold
    it.add(kit.join([box((s * 0.8, 2.225 - 0.045, 0), (0.05, 0.19, 0.175), rot=(0, 0, s * 0.27), bevel=0.004) for s in (-1, 1)], 'straps'), rust(), 0.8)
    it.add(kit.join([limb((-0.6, 2.33, -0.05), (-0.27, 2.0, -0.05), 0.028, 0.026, seg=6, rings=2)], 'brace'), wood, 0.5)
    ropes = [ring((x, 1.985 + d, 0), 0.105, 0.013, rot=(0, 0, math.pi / 2 + t), seg=22, rseg=6, sq=1.0) for x, d, t in ((-0.12, 0.05, 0.2), (-0.09, 0.043, 0.3), (-0.06, 0.035, 0.15), (0.17, 0.05, -0.2), (0.2, 0.058, -0.1))]
    ropes += [tube([(-0.09, 2.13, 0.05), (0.05, 2.09, 0.03), (0.18, 2.14, 0.05)], 0.0125, seg=6), tube([(-0.09, 1.92, 0.08), (-0.1, 1.75, 0.09), (-0.08, 1.6, 0.09)], [0.0125, 0.011], seg=6), ball((-0.08, 1.59, 0.09), 0.022, sub=2)]
    it.add(kit.join(ropes, 'rope'), paint('#a58c5c', 'cloth', wash=1.0), 1.2)
    it.add(kit.join([strand((0.42, 2.02, 0.05), (0.62, 2.0, 0.06), 0.003, 0.05), strand((0.38, 2.0, 0.06), (0.75, 2.05, 0.07), 0.003, 0.11)], 'web'), silk(), 0.5)
    it.finish()


@recipe('hanging_censer')
def hanging_censer():
    it = overhead('hanging_censer', 2400, ghost_share=0.14, tex=384)
    silver, dark, m = paint('silver', 'metal', rough=0.28, wash=1.0), paint('#5f6066', 'metal', rough=0.45), 'swing'
    it.pivot(m, (0, TOP, 0))
    y = 1.5
    # bowl and pierced lid, a little tower on top
    it.add(lathe([(0, -0.12), (0.018, -0.115), (0.026, -0.1), (0.015, -0.088), (0.05, -0.075), (0.075, -0.07), (0.05, -0.058), (0.1, -0.03), (0.122, 0.005), (0.13, 0.02), (0.118, 0.03), (0, 0.03)], c=(0, y, 0), seg=36), silver, 1.2, move=m)
    lid = lathe([(0.118, 0.035), (0.126, 0.045), (0.116, 0.07), (0.09, 0.115), (0.058, 0.14), (0.05, 0.155), (0.055, 0.165), (0.044, 0.2), (0.018, 0.235), (0.012, 0.25), (0.018, 0.262), (0, 0.275)], c=(0, y, 0), seg=36)
    it.add(lid, silver, 1.2, move=m)
    holes = []
    for i in range(8):
        a = i / 8 * TAU
        r, h = 0.107, 0.09
        d = (math.cos(a), 0.62, math.sin(a))
        o = ball((0, 0, 0), 0.02, sq=(0.7, 0.35, 1.25), sub=2)
        holes.append(kit.aim_flat(o, d, (math.cos(a) * r, y + h, math.sin(a) * r), (-math.sin(a), 0, math.cos(a))))
    for i in range(4):
        a = i / 4 * TAU + 0.3
        holes.append(ball((math.cos(a) * 0.051, y + 0.182, math.sin(a) * 0.051), 0.0115, sq=(1, 1.3, 1), sub=2))
    it.add(kit.join(holes, 'holes'), paint('#ff7a24', 'glow', emit=1.4), 0.9, move=m)
    it.add(kit.join([ring((0, y + 0.02, 0), 0.129, 0.0075, seg=40, rseg=6)] + [ball((math.cos(a) * 0.137, y + 0.022, math.sin(a) * 0.137), 0.0145, sub=2) for a in (0.5, 2.6, 4.7)], 'rim'), dark, 0.9, move=m)
    ch = [chain([(math.cos(a) * 0.14, y + 0.035, math.sin(a) * 0.14), (math.cos(a) * 0.03, 2.03, math.sin(a) * 0.03)], 0.04, 0.024, 0.0048) for a in (0.5, 2.6, 4.7)]
    it.add(kit.join(ch, 'chains'), dark, 2.4, move=m)
    it.add(lathe([(0, 0), (0.042, 0.0), (0.045, 0.012), (0.015, 0.03), (0, 0.032)], c=(0, 2.025, 0), seg=18), silver, 0.5, move=m)
    it.add(chain([(0, 2.05, 0), (0, TOP, 0)], 0.052, 0.032, 0.0065), dark, 1.2, move=m)
    # the smoke hangs in the air and does not swing with it
    path = [(0.05, y + 0.12, 0.09), (0.1, y + 0.26, 0.13), (0.05, y + 0.4, 0.16), (0.12, y + 0.55, 0.12), (0.08, y + 0.7, 0.16), (0.13, y + 0.83, 0.13)]
    it.ghost(tube(path, [0.006, 0.012, 0.016, 0.022, 0.026, 0.012], seg=8, samples=6), '#b8b4b0', top='#d8d6d2', alpha=(0.42, 0.12))
    it.finish()


@recipe('hanging_crystal')
def hanging_crystal():
    it = overhead('hanging_crystal', 2600, ghost_share=0.35)
    rock = kit.fuse([f.boulder((x, 2.32, z), r, sq=(1, 0.5, 1), seed=i + 3, n=18) for i, (x, z, r) in enumerate(((0, 0, 0.27), (-0.23, 0.07, 0.16), (0.23, -0.09, 0.17), (0.05, 0.22, 0.15)))], 0.018, 0)
    kit.deform(rock, lambda p: (p[0], min(TOP, p[1]), p[2]))
    it.add(kit.noise_displace(rock, 0.02, 0.06, 2), paint('#4a4654', 'stone', wash=1.0), 0.9)
    core, body = paint('#c890ff', 'glow', emit=0.9), paint('#7a48c0', 'gem', rough=0.14, edge=1.0, vary=0.16, emit=0.25)
    big = (((0.0, 2.3, 0.0), (0.04, -1, 0.02), 0.84, 0.095), ((-0.15, 2.3, 0.04), (-0.22, -1, 0.1), 0.55, 0.068), ((0.16, 2.3, -0.05), (0.26, -1, -0.08), 0.62, 0.07), ((0.04, 2.3, 0.16), (0.06, -1, 0.28), 0.44, 0.058), ((-0.05, 2.3, -0.17), (-0.08, -1, -0.24), 0.48, 0.058))
    for i, (b, d, L, r) in enumerate(big):
        it.add(crystal(b, d, L * 0.82, r * 0.52, sides=6, tip=0.45, twist=0.3 * i), core if i in (0, 2) else body, 0.6)
        it.ghost(crystal(b, d, L, r, sides=6, tip=0.34, twist=0.3 * i), '#6a34b8', top='#e4c8ff', alpha=(0.5, 0.72), glow=0.18, flat=True)
    small = [crystal((math.cos(a) * d, 2.29, math.sin(a) * d), (math.cos(a) * 0.5, -1, math.sin(a) * 0.5), h, 0.02 + h * 0.07, sides=6, twist=a) for a, d, h in ((0.4, 0.24, 0.2), (1.2, 0.27, 0.14), (2.2, 0.24, 0.24), (3.3, 0.3, 0.18), (4.1, 0.22, 0.16), (5.3, 0.27, 0.26), (5.9, 0.33, 0.13))]
    it.add(kit.join(small, 'small'), body, 1.0)
    it.finish()
