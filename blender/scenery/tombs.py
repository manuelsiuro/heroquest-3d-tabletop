"""Scenery of the dead and the damned: crypts, shrines, cells and churchyards (docs/scenery.md, A, F, G and K)."""

import math
import random

from families import furnish as f
from families import trinkets
from families.furnish import BLACKWOOD, BONE, DARK, OAK, OLD, PALE, STONE, stone
from families.shapes import blade, chain, coil, rivets, spike
from lib import kit
from lib.kit import add, ball, box, lathe, limb, mul, plate, ring, sheet, tube
from lib.mats import glow, paint
from lib.piece import Piece
from recipes import recipe

PI, TAU = math.pi, 2 * math.pi


def iron(**kw):
    return paint('blackiron', 'metal', rough=0.5, **kw)


def rusty(color='#5a4236'):
    return paint(color, 'metal', rough=0.62, metal=0.7, wash=1.0, vary=0.14)


def black():
    return paint('#0e0b0a', 'cloth', wash=0, edge=0)


def rope(points, r=0.011, samples=5):
    return kit.noise_displace(tube(points, r, seg=7, samples=samples), r * 0.5, r * 1.6, 3)


def loop(c, w, h, r=0.011, d=None):
    """A rope lashed round a box-like section w wide (x) and h high at `c`, or (with d) h high and d deep."""
    pts = []
    for i in range(17):
        a = i / 16 * TAU
        k = 1 / max(abs(math.cos(a)), abs(math.sin(a))) ** 0.75
        p, q = math.cos(a) * k, math.sin(a) * k
        pts.append(add(c, (0, q * h / 2, p * d / 2) if d else (p * w / 2, q * h / 2, 0)))
    return kit.noise_displace(tube(pts, r, seg=7, samples=2), r * 0.4, r * 1.6, 3)


def flat(o, at=(0, 0, 0), turn=0.0):
    """Lays a shape cut in the x-y plane on its back: its y becomes z."""
    kit.transform(o, rot=(PI / 2, 0, 0))
    return kit.transform(o, rot=(0, turn, 0), at=at)


def clip(poly, k, lo, hi):
    """The part of a convex outline with lo <= p[k] <= hi."""
    for sign, lim in ((1, lo), (-1, -hi)):
        out = []
        for a, b in zip(poly, poly[1:] + poly[:1]):
            da, db = sign * a[k] - lim, sign * b[k] - lim
            if da >= 0:
                out.append(a)
            if da * db < 0:
                t = da / (da - db)
                out.append((a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t))
        poly = out
    return poly


def planked(outline, thick, n, across=1, gap=0.008, seed=1, bevel=0.006, uneven=0.008, skip=()):
    """Planks sawn to a convex outline in the x-y plane, counted along `across` (0 is x, 1 is y)."""
    rnd = random.Random(seed)
    lo, hi = min(p[across] for p in outline), max(p[across] for p in outline)
    out = []
    for i in range(n):
        a, b = lo + (hi - lo) * i / n, lo + (hi - lo) * (i + 1) / n
        z = rnd.uniform(-uneven, uneven)
        if i not in skip:
            out.append(plate(clip(outline, across, a + gap / 2, b - gap / 2), thick, at=(0, 0, z), bevel=bevel))
    return kit.join(out, 'planks')


def coffin_shape(L, W, k=1.0):
    """The six-cornered outline, its head at -x."""
    a, b, c = L / 2, W / 2, -L / 2 + L * 0.28
    return [(-a * k, -b * 0.7 * k), (c, -b * k), (a * k, -b * 0.58 * k), (a * k, b * 0.58 * k), (c, b * k), (-a * k, b * 0.7 * k)]


def skulls(it, spots, r, colors=(BONE, '#c2b48f', '#d9ceb2'), detail=1.6, jaw=False):
    """Many skulls, one sculpted and the rest its copies: [(at, rot, scale)]."""
    first = trinkets.skull((0, 0, 0), r, jaw=jaw)
    for j, (o, m, d) in enumerate(first):
        copies = [kit.transform(kit.copy(o), at=at, rot=rot, scale=s) for at, rot, s in spots]
        if j == 1:
            it.add(kit.join(copies, 'eyes'), m, 0.25 * detail)
        else:
            for k, c in enumerate(colors):
                if copies[k::len(colors)]:
                    it.add(kit.join(copies[k::len(colors)], 'skulls'), paint(c, 'bone', wash=1.0), detail if j == 0 else 0.0)
        kit.delete(o)


def hand_bones(at, rot=(0, 0, 0), s=1.0, curl=0.25, spread=0.16):
    """A skeleton's hand, its wrist at `at`, its fingers up and its palm forward before `rot`. Gives (bones, fingertips)."""
    out = [ball((x, 0.012, 0), 0.015, sub=2) for x in (-0.016, 0.004, 0.02)]
    tips = []
    for i in range(5):
        a = (i - 2) * spread + (0.55 if i == 4 else 0)
        L = (0.052, 0.058, 0.06, 0.054, 0.03)[i]
        p, e = (0.011 * (i - 2), 0.02, 0), 0.0
        for j in range(4):
            q = add(p, (math.sin(a) * L * math.cos(e), math.cos(a) * L * math.cos(e), math.sin(e) * L))
            out += [limb(p, q, 0.0075 - j * 0.0007, 0.0058 - j * 0.0007, seg=7, rings=3), ball(q, 0.0085 - j * 0.0009, sub=2)]
            p, e, L = q, e + curl, L * 0.74
        tips.append(p)
    o = kit.join(out, 'hand')
    kit.transform(o, rot=rot, scale=s, at=at)
    m = kit.rot_f(rot)
    return o, [add(at, mul(kit.F(m @ kit.V(p)), s)) for p in tips]


def straw(spots, L=0.06, r=0.004, seed=3):
    """Loose stalks: [(x, y, z)], each lying its own way."""
    rnd = random.Random(seed)
    out = []
    for x, y, z in spots:
        t, k = rnd.uniform(0, TAU), L * rnd.uniform(0.7, 1.3)
        dx, dz = math.cos(t) * k, math.sin(t) * k
        out.append(tube([(x - dx, y, z - dz), (x, y + rnd.uniform(0.004, 0.02), z), (x + dx, y + rnd.uniform(-0.004, 0.012), z + dz)], r, seg=4, samples=1))
    return kit.join(out, 'straw')


def gown(y0, h, foot=0.19, waist=0.1, folds=9, deep=0.13, sq=0.88, lean=0.0):
    """A robe's skirt in heavy folds, from the feet at y0 to the waist."""
    def fn(u, v):
        a = u * TAU
        w = kit.curve([(0, foot), (0.25, foot * 0.8), (0.6, waist * 1.1), (0.8, waist), (1, waist * 1.06)], v)
        k = 1 + (deep * (1 - v) ** 0.8 + 0.02) * math.sin(a * folds + v * 2.2 + math.sin(a * 2))
        return (math.cos(a) * w * k * 1.05, y0 + h * v, math.sin(a) * w * k * sq + 0.02 * (1 - v) + lean * v)
    return [sheet(fn, 90, 20, 0.02), limb((0, y0 + h * 0.08, 0), (0, y0 + h * 0.9, lean * 0.9), waist, waist * 0.75)]


def face(c, r):
    """A calm carved face looking along z: parts to fuse."""
    P = lambda x, y, z: (c[0] + x * r, c[1] + y * r, c[2] + z * r)
    out = [ball(c, r, sq=(0.86, 1.1, 0.95)), limb(P(0, 0.25, 0.86), P(0, -0.2, 1.05), r * 0.1, r * 0.17), ball(P(0, -0.78, 0.55), r * 0.3), limb(P(-0.2, -0.5, 0.86), P(0.2, -0.5, 0.86), r * 0.1, r * 0.1)]
    return out + [limb(P(k * 0.18, 0.32, 0.88), P(k * 0.6, 0.28, 0.66), r * 0.12, r * 0.1) for k in (-1, 1)]


def sockets(o, c, r, deep=0.2):
    for k in (-1, 1):
        kit.inflate(o, add(c, (k * 0.36 * r, 0.08 * r, 0.84 * r)), r * 0.32, -r * deep)
    return o


def arm(k, shoulder, elbow, hand, r=0.042):
    return [ball(shoulder, r * 1.2), limb(shoulder, elbow, r * 1.1, r * 0.95), limb(elbow, hand, r * 0.95, r * 0.6), ball(hand, r * 0.62, sq=(0.8, 1.2, 0.8))]


def wound(o, pitch=0.036, depth=0.006, slant=0.3, seed=1):
    """Turns a body's skin into wound strips of linen."""
    a, n = kit.coords(o), kit.normals(o)
    for i in range(len(a)):
        x, y, z = a[i][0], a[i][2], -a[i][1]
        way = 1 if math.sin(y * 21 + seed) > -0.2 else -1
        t = ((y + way * slant * x + 0.1 * z + 0.004 * math.sin(x * 40 + y * 9)) / pitch) % 1
        a[i] += n[i] * depth * (min(1, t * 5) * (1 - 0.6 * t))
    kit.set_coords(o, a)
    return o


def pall(c, L, W, drop, dropx=0.0, bump=None, nu=56, nv=34, thick=0.01, wave=0.02, seed=0.0):
    """A cloth over a board of L by W whose top is at `c`, hanging `drop` in front and behind and `dropx` at the ends.
    bump(x, z) is the height of what lies under it."""
    def fn(u, v):
        sx, sz = (u - 0.5) * 2 * (L / 2 + dropx), (v - 0.5) * 2 * (W / 2 + drop)
        ox, oz = max(0, abs(sx) - L / 2), max(0, abs(sz) - W / 2)
        x, z = math.copysign(min(abs(sx), L / 2), sx), math.copysign(min(abs(sz), W / 2), sz)
        o = max(ox, oz)
        k = min(1, o / 0.06)
        w = wave * k * (1.2 + math.sin(sx * 26 + seed + math.sin(sx * 9)) if oz >= ox else 1.2 + math.sin(sz * 26 + seed))
        x += math.copysign(w + 0.012 * k, sx) * (1 if ox > oz else 0.3 * (ox > 0))
        z += math.copysign(w + 0.012 * k, sz) * (1 if oz >= ox else 0.3 * (oz > 0))
        y = c[1] - o * (1 + 0.06 * math.sin(sx * 5 + seed)) + (bump(x, z) * (1 - k) if bump else 0)
        return (c[0] + x, y, c[2] + z)
    return sheet(fn, nu, nv, thick)


# ---------------------------------------------------------------- crypts


@recipe('plague_coffin')
def plague_coffin():
    it = Piece('plague_coffin', tris=2900, turn=(0, 0, 0.35))
    tar, raw = paint('#2f2822', 'wood', wash=0.9, edge=0.8, rough=0.45), paint(OLD, 'wood', dirt=0.3)
    it.add(kit.join([box((x, 0.04, 0), (0.1, 0.08, 0.74), rot=(0, r, 0), bevel=0.012) for x, r in ((-0.5, 0.05), (0.48, -0.08))], 'bearers'), raw, 0.6)
    shape = coffin_shape(1.66, 0.7)
    body = flat(plate(shape, 0.27, bevel=0.008), (0, 0.215, 0))
    kit.deform(body, lambda p: (p[0] * (0.95 + (p[1] - 0.08) * 0.18), p[1], p[2] * (0.9 + (p[1] - 0.08) * 0.37)))
    corner = f.boulder((0.83, 0.2, 0.2), 0.17, sq=(1, 1.1, 0.9), seed=4)
    kit.cut(body, corner)
    it.add(body, tar, 1.1)
    seams = [tube([(p[0] * k, y, p[1] * k) for p in shape[3:]] + [], 0.005, seg=4, samples=1) for y, k in ((0.17, 0.955), (0.26, 0.985))]
    it.add(kit.join(seams, 'seams'), black(), 0.0)
    it.add(flat(planked(coffin_shape(1.74, 0.77), 0.035, 4, seed=5, uneven=0.004), (0, 0.37, 0)), tar, 1.2)
    # shut for good: boards across, and far more nails than it needs
    it.add(kit.join([box((x, 0.4, 0), (0.11, 0.028, w), rot=(0, r, 0), bevel=0.006) for x, w, r in ((-0.66, 0.6, 0.06), (0.56, 0.6, -0.1))], 'battens'), raw, 0.7)
    nails = [(x + dx, 0.418, z) for x, w in ((-0.66, 0.25), (0.56, 0.25)) for dx in (-0.028, 0.028) for z in (-w, -w * 0.4, w * 0.35, w)]
    rim = coffin_shape(1.68, 0.7)
    for a, b in zip(rim, rim[1:] + rim[:1]):
        nails += [(a[0] + (b[0] - a[0]) * t, 0.391, a[1] + (b[1] - a[1]) * t) for t in (0.1, 0.35, 0.6, 0.85)]
    it.add(rivets(nails, 0.013), paint('#8a8078', 'metal', rough=0.5), 0.0)
    daub = [limb((-0.42, 0.389, 0.01), (0.36, 0.389, -0.02), 0.052, 0.04, sq=0.12, hint=(0, 1, 0), seg=16, rings=20), limb((-0.12, 0.389, -0.24), (-0.1, 0.389, 0.27), 0.045, 0.05, sq=0.12, hint=(0, 1, 0), seg=16, rings=16)]
    daub += [limb((x, 0.388, 0.2), (x + 0.004, 0.388, z), 0.012, 0.007, sq=0.3, hint=(0, 1, 0)) for x, z in ((-0.13, 0.35), (-0.09, 0.32), (0.05, 0.1))]
    it.add(kit.noise_displace(kit.fuse(daub, 0.008, 1), 0.008, 0.03, 2), paint('#a8241c', 'paint', wash=0.4, vary=0.16), 0.5)
    # lime from the split corner
    lime = paint('#dcd8ca', 'stone', wash=0.6, edge=0.4)
    heap = kit.fuse([ball((0.8, 0.17, 0.17), 0.1, sq=(0.8, 1.0, 0.8)), lathe([(0, 0.15), (0.06, 0.12), (0.15, 0.03), (0.2, 0), (0, 0)], c=(0.78, 0, 0.26), sq=0.95), ball((0.66, 0.0, 0.37), 0.15, sq=(1.4, 0.16, 0.6))], 0.012, 3)
    kit.deform(kit.noise_displace(heap, 0.012, 0.05, 6), lambda p: (min(p[0], 0.945), max(0, p[1]), min(p[2], 0.465)))
    it.add(heap, lime, 0.8)
    it.add(kit.join([f.boulder((x, 0.015, z), r, seed=i, n=9) for i, (x, z, r) in enumerate(((0.5, 0.43, 0.026), (0.42, 0.38, 0.016), (0.9, 0.05, 0.022)))], 'lumps'), lime, 0.3)
    it.finish()


def body_dent(x, z):
    """How deep a man lying along x has pressed his bed: 0 to 1."""
    bones = (((-0.55, 0), (-0.55, 0), 0.085), ((-0.36, 0), (0.0, 0), 0.115), ((-0.36, -0.15), (0.0, -0.18), 0.05), ((-0.36, 0.15), (0.0, 0.18), 0.05), ((0, -0.05), (0.58, -0.09), 0.06), ((0, 0.05), (0.58, 0.09), 0.06))
    best = 0
    for a, b, r in bones:
        ab = (b[0] - a[0], b[1] - a[1])
        t = max(0, min(1, ((x - a[0]) * ab[0] + (z - a[1]) * ab[1]) / max(1e-9, ab[0] ** 2 + ab[1] ** 2)))
        d = math.hypot(x - a[0] - ab[0] * t, z - a[1] - ab[1] * t)
        best = max(best, kit.smoothstep(r * 1.25, r * 0.7, d))
    return best


@recipe('open_sarcophagus')
def open_sarcophagus():
    it = Piece('open_sarcophagus', tris=3100, turn=(0, 0, 0.3))
    rock, pale = paint(STONE, 'stone', dirt=0.4), paint(PALE, 'stone', wash=0.95, edge=0.8)
    z0 = -0.15
    it.add(stone((0, 0.04, z0), (1.8, 0.08, 0.62), seed=2), rock, 0.6)
    chest = stone((0, 0.24, z0), (1.64, 0.36, 0.55), seed=3)
    kit.cut(chest, box((0, 0.35, z0), (1.46, 0.3, 0.41), bevel=0.02))
    for x in (-0.54, 0, 0.54):
        kit.cut(chest, box((x, 0.24, z0 + 0.29), (0.42, 0.22, 0.06), bevel=0.008))
    it.add(chest, rock, 1.7)
    # a bird with spread wings in every panel
    birds = []
    for x in (-0.54, 0, 0.54):
        birds += [ball((x, 0.24, z0 + 0.262), 0.035, sq=(0.8, 1.6, 0.5)), ball((x, 0.31, z0 + 0.265), 0.02)]
        birds += [limb((x, 0.27 - j * 0.02, z0 + 0.262), (x + k * (0.17 - j * 0.035), 0.32 - j * 0.045, z0 + 0.262), 0.014, 0.007, seg=7, rings=3) for k in (-1, 1) for j in range(4)]
    it.add(kit.join(birds, 'birds'), pale, 0.9)
    # the bed keeps the shape of who lay there
    linen = paint('#b5a582', 'cloth', wash=1.0, vary=0.12)
    bed = sheet(lambda u, v: (-0.74 + 1.48 * u, 0.375 - 0.13 * body_dent(-0.74 + 1.48 * u, -0.21 + 0.42 * v) + 0.01 * math.sin(u * 31 + 5 * math.sin(v * 7)), z0 - 0.21 + 0.42 * v), 110, 40, 0.012)
    for p in bed.data.polygons:
        q = kit.F(p.center)
        d = body_dent(q[0], q[2] - z0)
        p.material_index = 2 if d > 0.75 else 1 if d > 0.12 else 0
    it.add(bed, [linen, paint('#6b5a40', 'cloth', wash=1.0), paint('#33291f', 'cloth', wash=0.6, edge=0.2)], 2.0)
    rags = [sheet(lambda u, v: (x + 0.09 * (u - 0.5) + 0.02 * math.sin(v * 5), 0.435 + 0.012 * math.sin(u * 9) - 0.24 * max(0, v - 0.35) ** 1.0, z0 + 0.2 + 0.1 * min(1, v / 0.4) + 0.008 * math.sin(u * 14 + v * 8)), 10, 12, 0.007) for x in (0.12, 0.3)]
    it.add(kit.join(rags, 'rags'), linen, 0.8)
    # the lid: one half still across the foot, the other thrown down in front

    def lid(seed, cutters):
        o = kit.fuse([box((0, 0, 0), (1.7, 0.085, 0.6), bevel=0.02), box((0, 0.05, 0), (1.5, 0.07, 0.34), bevel=0.028)], 0.02, 1)
        kit.noise_displace(o, 0.008, 0.09, seed)
        for c in cutters:
            kit.cut(o, c)
        return o
    jag = lambda s: plate([(-s * 1.2, -0.5), (-s * 0.02, -0.5), (0.05, -0.2), (-0.03, -0.05), (0.06, 0.12), (0, 0.5), (-s * 1.2, 0.5)], 0.5, rot=(PI / 2, 0, 0))
    a = kit.transform(lid(5, [kit.transform(jag(1), at=(0.2, 0, 0))]), at=(-0.52, 0, 0))
    it.add(kit.transform(a, rot=(0.0, 0.28, 0), at=(0.5, 0.465, z0 - 0.015)), pale, 1.0)
    b = kit.transform(lid(6, [kit.transform(jag(-1), at=(0.2, 0, 0))]), at=(0.32, 0, 0))
    it.add(kit.transform(b, rot=(0.87, 0.1, 0.0), at=(-0.36, 0.215, 0.265)), pale, 1.2)
    it.add(kit.join([f.boulder((x, r * 0.5, z), r, seed=i + 5, n=11) for i, (x, z, r) in enumerate(((0.32, 0.26, 0.06), (0.45, 0.34, 0.04), (0.25, 0.4, 0.034), (0.62, 0.27, 0.03)))], 'chips'), pale, 0.6)
    it.finish()


@recipe('twin_tomb')
def twin_tomb():
    it = Piece('twin_tomb', tris=3700, turn=(0, 0, 0.35))
    rock, pale = paint(STONE, 'stone', dirt=0.4), paint(PALE, 'stone', wash=0.95, edge=0.8)
    it.add(stone((0, 0.05, 0), (1.84, 0.1, 1.84), seed=2), rock, 0.6)
    it.add(stone((0, 0.23, 0), (1.42, 0.28, 1.56), seed=3), rock, 0.7)
    it.add(stone((0, 0.4, 0), (1.56, 0.08, 1.7), seed=4), rock, 0.8)
    posts = []
    for i in range(7):  # a blind arcade round the chest
        for s in (-1, 1):
            posts += [limb((-0.63 + i * 0.21, 0.12, s * 0.785), (-0.63 + i * 0.21, 0.34, s * 0.785), 0.022, 0.018, seg=8, rings=3), limb((s * 0.715, 0.12, -0.69 + i * 0.23), (s * 0.715, 0.34, -0.69 + i * 0.23), 0.022, 0.018, seg=8, rings=3)]
    it.add(kit.join(posts, 'arcade'), rock, 0.7)
    for s in (-1, 1):
        it.add(kit.subdiv(box((s * 0.3, 0.475, -0.6), (0.46, 0.09, 0.3), bevel=0.03), 1), pale, 0.6)

    def lay(o, x):  # from standing to lying, the head at the back
        kit.transform(o, scale=1.5)
        kit.transform(o, rot=(-PI / 2, 0, 0))
        return kit.transform(o, at=(x, 0.51, 0.62))
    for s in (-1, 1):
        he = s < 0
        skirt = gown(0.03, 0.47, foot=0.12 if he else 0.15, waist=0.1 if he else 0.085, folds=6 if he else 9, sq=0.62)
        kit.delete(skirt.pop())
        foot = 0.1 if he else 0.125
        skirt += [limb((0, 0.2, 0), (0, 0.45, 0), foot * 0.75, 0.08, sq=0.62), limb((0, 0.045, 0), (0, 0.2, 0), 0.03, 0.05)] + [limb((k * 0.045, 0.05, 0.0), (k * 0.06, 0.015, 0.085), 0.038, 0.026) for k in (-1, 1)]
        it.add(lay(kit.join(skirt, 'skirt'), s * 0.26), pale, 1.3)
        c = (0, 0.775, 0.05)
        body = [limb((0, 0.45, 0), (0, 0.62, 0.01), 0.1, 0.12 if he else 0.095, sq=0.72), limb((0, 0.63, 0.01), (0, 0.72, 0.03), 0.045, 0.04), *face(c, 0.07)]
        inner = -s
        body += arm(inner, (inner * 0.11, 0.64, 0.0), (inner * 0.145, 0.48, 0.03), (inner * 0.168, 0.35, 0.07), 0.04)
        body += arm(s, (s * 0.11, 0.64, 0.0), (s * 0.165, 0.5, 0.01), (s * 0.03, 0.51, 0.11), 0.04)
        if he:  # a beard, and a circlet
            body += [limb((0, 0.72, 0.1), (0, 0.63, 0.1), 0.04, 0.012), ball((0, 0.8, 0.02), 0.075), limb((-0.07, 0.79, 0.0), (-0.085, 0.66, 0.0), 0.028, 0.02), limb((0.07, 0.79, 0.0), (0.085, 0.66, 0.0), 0.028, 0.02)]
        else:
            body += [ball((0, 0.8, 0.02), 0.08)] + [limb((k * 0.07, 0.8, 0.01), (k * 0.115, 0.56, -0.01), 0.034, 0.03, sq=0.6) for k in (-1, 1)]
        o = sockets(kit.fuse(body, 0.007, 2), c, 0.07, 0.16)
        it.add(lay(o, s * 0.26), pale, 1.9)
        crown = [ring((0, 0.835, 0.03), 0.071, 0.009, seg=24, flat=1.6)] + ([spike((math.sin(a) * 0.07, 0.84, 0.03 + math.cos(a) * 0.07), (0, 1, 0), 0.045, 0.012, 6) for a in (-1.4, -0.7, 0, 0.7, 1.4)] if he else [])
        it.add(lay(kit.join(crown, 'crown'), s * 0.26), pale, 0.7)
    # their hands, one in the other
    it.add(kit.fuse([limb((-0.045, 0.62, 0.05), (0.03, 0.63, 0.13), 0.042, 0.032), limb((0.045, 0.635, 0.06), (-0.03, 0.645, 0.12), 0.036, 0.03)] + [limb((-0.035 + 0.02 * j, 0.67, 0.12 - 0.004 * j), (-0.03 + 0.022 * j, 0.64, 0.16 - 0.004 * j), 0.012, 0.01, seg=7) for j in range(4)], 0.007, 1), pale, 0.7)
    # dry flowers between them
    rnd = random.Random(6)
    stems, heads = [], []
    for i in range(10):
        a = rnd.uniform(-1, 1)
        e = (a * 0.075, 0.52 + rnd.uniform(0, 0.07) * (1 - abs(a)), rnd.uniform(0.3, 0.46))
        stems.append(tube([(a * 0.025, 0.46, 0.79), (a * 0.012, 0.48, 0.66), (a * 0.045, 0.5, 0.52), e], 0.008, seg=5))
        heads.append(kit.noise_displace(ball(e, rnd.uniform(0.036, 0.048), sq=(1, 0.75, 1), sub=2), 0.02, 0.02, i))
    it.add(kit.join(stems, 'stems'), paint('#6d6a3c', 'cloth'), 0.5)
    it.add(kit.join(heads, 'flowers'), paint('#9c4a4a', 'cloth', wash=1.0, vary=0.2), 0.7)
    it.finish()


def trestle(x, h, w, r=0.018, spread=0.12):
    """Two crossed pairs of legs under a rail along z."""
    out = [box((x, h - 0.02, 0), (0.05, 0.04, w), bevel=0.008)]
    for z in (-w / 2 + 0.05, w / 2 - 0.05):
        out += [limb((x + k * spread, 0.01, z), (x - k * 0.01, h - 0.03, z), r, r * 0.9, seg=7, rings=2) for k in (-1, 1)]
        out.append(limb((x - spread * 0.62, h * 0.35, z), (x + spread * 0.62, h * 0.35, z), r * 0.65, r * 0.65, seg=6, rings=2))
    return kit.join(out, 'trestle')


@recipe('child_coffin')
def child_coffin():
    it = Piece('child_coffin', tris=2600, turn=(0, 0, 0.4))
    wood, white = paint(OAK, 'wood', dirt=0.4), paint('#cdc6b4', 'wood', wash=0.75, edge=0.3, vary=0.08)
    for x in (-0.24, 0.25):
        it.add(trestle(x, 0.31, 0.42, spread=0.1), wood, 0.9)
    body = flat(plate(coffin_shape(0.82, 0.36), 0.16, bevel=0.006), (0, 0.39, 0))
    kit.deform(body, lambda p: (p[0], p[1], p[2] * (0.9 + (p[1] - 0.31) * 0.6)))
    it.add(body, white, 0.9)
    it.add(flat(planked(coffin_shape(0.88, 0.41), 0.026, 3, seed=2, uneven=0.002, gap=0.006), (0, 0.485, 0)), white, 0.9)
    it.add(rivets([(x, 0.4, s * z) for s in (-1, 1) for x, z in ((-0.3, 0.155), (-0.05, 0.158), (0.25, 0.125))], 0.013), iron(), 0.3)
    # the horse, on its little wheels, one ear gone
    red, cream = paint('#a2452c', 'paint', vary=0.12, wash=0.8, edge=0.8), paint('#d6c08a', 'wood')
    y = 0.5
    horse = kit.fuse([limb((-0.075, y + 0.14, 0), (0.07, y + 0.135, 0), 0.044, 0.046), limb((0.075, y + 0.15, 0), (0.125, y + 0.245, 0), 0.036, 0.026), limb((0.12, y + 0.255, 0), (0.185, y + 0.215, 0), 0.028, 0.019), limb((0.112, y + 0.265, 0.012), (0.11, y + 0.3, 0.014), 0.01, 0.004)] + [limb((sx * 0.075, y + 0.13, sz * 0.026), (sx * 0.095, y + 0.035, sz * 0.03), 0.018, 0.013) for sx in (-1, 1) for sz in (-1, 1)], 0.006, 1)
    parts = [it.add(horse, red, 1.4)]
    parts.append(it.add(kit.join([tube([(0.09, y + 0.27, 0), (0.07, y + 0.24, 0), (0.045, y + 0.17, 0)], [0.012, 0.015, 0.008], seg=6), tube([(-0.115, y + 0.155, 0), (-0.15, y + 0.13, 0), (-0.15, y + 0.07, 0)], [0.012, 0.014, 0.004], seg=6)], 'mane'), paint('#3a2a20', 'fur'), 0.5))
    parts.append(it.add(box((0, y + 0.028, 0), (0.25, 0.014, 0.085), bevel=0.004), cream, 0.5))
    parts.append(it.add(kit.join([lathe([(0, -0.007), (0.024, -0.007), (0.024, 0.007), (0, 0.007)], c=(sx * 0.09, y + 0.022, sz * 0.05), rot=(PI / 2, 0, 0), seg=14) for sx in (-1, 1) for sz in (-1, 1)], 'wheels'), wood, 0.5))
    parts.append(it.add(kit.join([box((0, y + 0.187, 0), (0.06, 0.012, 0.07), bevel=0.004)] + [ball((0.165, y + 0.235, k * 0.021), 0.006, sub=2) for k in (-1, 1)], 'saddle'), paint('#2f4a5c', 'paint'), 0.4))
    f.tilt(parts, rot=(0, 0.35, 0), at=(-0.05, 0, 0.0))
    it.add(rope([(0.12, 0.505, -0.03), (0.2, 0.503, 0.05), (0.23, 0.503, 0.12), (0.245, 0.43, 0.17), (0.25, 0.36, 0.17)], 0.005), paint('#b8a67a', 'cloth'), 0.4)
    it.finish()


@recipe('stacked_coffins')
def stacked_coffins():
    it = Piece('stacked_coffins', tris=3600, turn=(0, 0, 0.35))
    woods = [paint('#6d5236', 'wood', dirt=0.3), paint('#57483a', 'wood', dirt=0.3), paint('#7a6348', 'wood', wash=0.9)]
    it.add(kit.join([box((x, 0.03, 0), (0.09, 0.06, 0.88), bevel=0.01) for x in (-0.5, 0.5)], 'bearers'), woods[1], 0.5)
    H = 0.23
    for i, (x, y, z, turn, m, sag) in enumerate(((0.0, 0.06, 0.215, 0.0, 0, 1.0), (0.03, 0.06, -0.225, PI, 1, 0.2), (-0.03, 0.34, 0.2, PI + 0.04, 2, 0), (0.05, 0.34, -0.21, -0.05, 0, 0))):
        body = flat(plate(coffin_shape(1.62, 0.41), H, bevel=0.006), (0, H / 2, 0))
        kit.remesh(body, 0.02, 0)
        lid = flat(planked(coffin_shape(1.7, 0.45), 0.03, 3, seed=i + 2, uneven=0.004, skip=()), (0, H + 0.015, 0))
        kit.subdiv(lid, 1)
        for o, d in ((body, 0.9), (lid, 1.0)):
            if sag:  # squeezed by the weight: down in the middle, out at the sides
                kit.deform(o, lambda p: (p[0], p[1] * (1 - 0.13 * sag * math.exp(-(p[0] / 0.42) ** 2)), p[2] * (1 + 0.2 * sag * math.exp(-(p[0] / 0.36) ** 2) * math.sin(max(0, min(1, p[1] / H)) * PI))))
            it.add(kit.transform(o, rot=(0, turn, 0), at=(x, y, z)), woods[m], d)
    # the lowest has burst a plank; it is black inside
    it.add(plate([(-0.24, 0.0), (-0.1, -0.03), (0.22, -0.024), (0.27, 0.006), (0.1, 0.03), (-0.12, 0.026)], 0.03, at=(0.02, 0.18, 0.43)), black(), 0.4)
    it.add(kit.join([box((0.06, 0.1, 0.452), (0.56, 0.06, 0.018), rot=(0.4, 0.0, -0.12), bevel=0.004), box((0.3, 0.012, 0.44), (0.2, 0.018, 0.045), rot=(0, 0.3, 0), bevel=0.004)], 'sprung'), woods[2], 0.7)
    ropes = [loop((x, 0.325, 0), 0, 0.6, 0.016, d=0.9) for x in (-0.4, 0.42)]
    ropes += [tube([(-0.4, 0.62, 0.1), (-0.36, 0.67, 0.13), (-0.42, 0.68, 0.17), (-0.4, 0.62, 0.14)], 0.013, seg=6), tube([(-0.4, 0.62, 0.12), (-0.33, 0.62, 0.2), (-0.3, 0.6, 0.31), (-0.29, 0.5, 0.42)], 0.012, seg=6)]
    it.add(kit.join(ropes, 'ropes'), paint('#a8905c', 'cloth', wash=1.0), 1.2)
    it.finish()


@recipe('standing_coffin')
def standing_coffin():
    it = Piece('standing_coffin', tris=2600, turn=(0, 0, 0.4))
    wood, trim = paint('#5a3c28', 'wood', wash=0.9, dirt=0.35), rusty()
    H, W = 1.08, 0.6
    up = lambda k: [(-y, -x) for x, y in coffin_shape(H * k, W * k)]  # its head up
    case = plate(up(1.0), 0.24, bevel=0.008)
    kit.cut(case, plate(up(0.9), 0.24, at=(0, 0, 0.05)))
    parts = [it.add(case, wood, 1.3)]
    parts.append(it.add(plate(up(0.89), 0.01, at=(0, 0, -0.06)), black(), 0.4))
    parts.append(it.add(kit.join([limb((k * 0.2, 0.2, -0.05), (k * 0.17, -0.42, -0.05), 0.03, 0.03) for k in (-1, 1)], 'shade'), black(), 0.0))
    lid = [planked(up(1.0), 0.035, 4, across=0, seed=3, uneven=0.003), planked(up(0.62), 0.03, 1, across=0, seed=4)]
    kit.transform(lid[1], at=(0, 0, 0.026))
    leaf = [it.add(kit.join(lid, 'lid'), wood, 1.3)]
    leaf.append(it.add(kit.join([box((0, 0.1, 0.046), (0.035, 0.34, 0.014), bevel=0.004), box((0, 0.16, 0.046), (0.18, 0.035, 0.014), bevel=0.004)], 'mark'), trim, 0.6))
    leaf.append(it.add(kit.join([ring((-0.2, 0.0, 0.03), 0.034, 0.008, rot=(PI / 2, 0, 0), seg=16), ball((-0.2, 0.034, 0.02), 0.015, sub=2)], 'handle'), trim, 0.5))
    leaf.append(it.add(kit.join([box((0, y, -0.026), (0.46, 0.05, 0.02), bevel=0.004) for y in (0.26, -0.28)], 'ledges'), wood, 0.6))
    # hung on one edge, it has swung half open
    f.tilt(leaf, rot=(0, 0, 0), at=(-0.31, 0, 0.0))
    f.tilt(leaf, rot=(0, 0.95, 0), at=(0.3, 0, 0.145))
    f.tilt(parts + leaf, rot=(-0.13, 0.0, 0.05), at=(-0.02, 0.555, -0.24))
    kit.deform(leaf[0], lambda p: (p[0], max(0.004, p[1]), p[2]))
    earth = kit.noise_displace(kit.fuse([ball((-0.08, 0.0, -0.16), 0.3, sq=(1.1, 0.2, 0.8)), ball((0.2, 0, 0.02), 0.2, sq=(1, 0.22, 0.9))], 0.014, 1), 0.04, 0.07, 2)
    it.add(kit.deform(earth, lambda p: (p[0], max(0, p[1]), p[2])), paint('#4a3b2c', 'stone', wash=1.0), 0.6)
    it.add(kit.join([f.boulder((x, 0.02, z), r, seed=i, n=9) for i, (x, z, r) in enumerate(((0.26, 0.1, 0.04), (0.34, -0.02, 0.028), (0.12, 0.2, 0.026)))], 'clods'), paint('#4a3b2c', 'stone', wash=1.0), 0.3)
    it.finish()


@recipe('bone_shelf')
def bone_shelf():
    it = Piece('bone_shelf', tris=2800, turn=(0, 0, 0.3))
    wood, dusk = paint(BLACKWOOD, 'wood', edge=0.7, dirt=0.3), black()
    W, D, z0 = 1.76, 0.36, -0.2
    ys = (0.06, 0.38, 0.66, 0.9)
    it.add(kit.join([box((x, 0.47, z0 + z), (0.06, 0.94, 0.06), bevel=0.01) for x in (-W / 2, 0, W / 2) for z in (-D / 2, D / 2)] + [box((0, y, z0), (W + 0.1, 0.035, D + 0.04), rot=(0, 0, r), bevel=0.008) for y, r in zip(ys, (0, 0.006, -0.008, 0))], 'rack'), wood, 1.5)
    it.add(box((0, 0.48, z0 - D / 2 + 0.03), (W, 0.86, 0.02)), dusk, 0.3)
    rnd = random.Random(2)
    tints = [[], [], []]
    # sorted by length: the longest below, the smallest above
    for y, L, r, piles, rows in ((0.08, 0.76, 0.05, 2, 3), (0.4, 0.38, 0.04, 4, 3), (0.68, 0.24, 0.033, 6, 3)):
        for p in range(piles):
            cx = -W / 2 + W * (p + 0.5) / piles
            if piles > 2:
                cx += 0.02 * (-1 if p < piles / 2 else 1) * -1
            for j in range(rows - (p == 1)):
                y1 = y + r * 1.15 + j * r * 1.65
                for i in range(1 if j < rows - 1 - (p == 1) else 2):  # (the ones behind are hidden)
                    z = z0 + 0.13 - i * r * 2.4 - (j % 2) * r * 0.5
                    dx = rnd.uniform(-0.02, 0.02)
                    tints[rnd.randrange(3)].append(f.bone((cx - L / 2 + dx, y1 + rnd.uniform(-0.003, 0.003), z), (cx + L / 2 + dx, y1, z + rnd.uniform(-0.012, 0.012)), r))
            it.add(box((cx, y + rows * r * 0.7, z0 - 0.06), (L * 0.84, rows * r * 1.2, 0.2)), dusk, 0.15)
    for bones_, c in zip(tints, (BONE, '#b8a880', '#d8ccae')):
        it.add(kit.join(bones_, 'bones'), paint(c, 'bone', wash=1.0), 2.6)
    skulls(it, [((-0.77 + i * 0.193 + rnd.uniform(-0.01, 0.01), 0.982 if i != 5 else 0.978, z0 + 0.04 + rnd.uniform(-0.02, 0.02)), (rnd.uniform(-0.1, 0.1), rnd.uniform(-0.3, 0.3), 0 if i != 5 else 0.5), 1) for i in range(9) if i != 6], 0.077, detail=1.5)
    # the gap in the row, and the one that filled it
    skulls(it, [((0.42, 0.075, 0.26), (0.2, 0.5, 0.7), 1)], 0.077, detail=1.6)
    it.finish()


@recipe('embalming_table')
def embalming_table():
    it = Piece('embalming_table', tris=3300, turn=(0, 0, 0.35))
    rock, dark = paint('#8b8578', 'stone', wash=1.0, edge=0.7), paint(DARK, 'stone', dirt=0.3)
    for x in (-0.55, 0.5):
        it.add(stone((x, 0.18, 0), (0.24, 0.36, 0.5), seed=int(x * 10) + 8), dark, 0.7)
    top = stone((0, 0.41, 0), (1.78, 0.11, 0.74), seed=3, rough=0.005)
    kit.cut(top, box((0.02, 0.455, 0), (1.56, 0.05, 0.56), bevel=0.012))  # a shallow tray
    kit.cut(top, box((0.05, 0.43, 0), (1.42, 0.04, 0.035)))
    for i in range(5):
        for s in (-1, 1):
            kit.cut(top, box((-0.46 + i * 0.24, 0.43, s * 0.14), (0.028, 0.032, 0.25), rot=(0, s * -0.6, 0)))
    kit.cut(top, lathe([(0, 0.3), (0.045, 0.3), (0.045, 0.5), (0, 0.5)], c=(0.74, 0, 0), seg=16))
    it.add(top, rock, 2.0)

    # what runs off goes into a crock below
    it.add(lathe([(0, 0.0), (0.1, 0.0), (0.13, 0.08), (0.115, 0.17), (0.125, 0.19), (0.11, 0.19), (0.1, 0.15), (0, 0.14)], c=(0.76, 0, 0.0), seg=24), paint('#5a3a2a', 'stone', rough=0.5), 0.8)
    it.add(lathe([(0, 0.141), (0.1, 0.141)], c=(0.76, 0.006, 0.0), seg=20), paint('#1c1512', 'gem'), 0.0)
    # four jars along the back, their stoppers a moon, a bird, a hand and a knot
    clay, lids = paint('#c2ac82', 'stone', wash=0.9), paint('#8f7446', 'stone', wash=1.0, edge=0.9)
    y = 0.462
    jars = [lathe([(0, 0), (0.045, 0), (0.066, 0.05), (0.072, 0.1), (0.055, 0.145), (0.044, 0.155), (0, 0.155)], c=(x, y, -0.275 + dz), seg=20) for x, dz in ((-0.72, 0), (-0.54, 0.01), (-0.36, -0.005), (-0.17, 0.01))]
    it.add(kit.join(jars, 'jars'), clay, 1.5)
    it.add(kit.join([ring((x, y + 0.1, -0.275 + dz), 0.071, 0.005, seg=20, flat=2.6) for x, dz in ((-0.72, 0), (-0.54, 0.01), (-0.36, -0.005), (-0.17, 0.01))], 'bands'), paint('#274a6a', 'paint'), 0.0)
    tops = [ball((-0.72, y + 0.185, -0.275), 0.04, sq=(1, 1, 0.45)), ball((-0.54, y + 0.18, -0.265), 0.034), limb((-0.54, y + 0.185, -0.24), (-0.54, y + 0.17, -0.2), 0.014, 0.004), limb((-0.36, y + 0.155, -0.28), (-0.36, y + 0.215, -0.28), 0.032, 0.02)] + [limb((-0.36 + d, y + 0.2, -0.28), (-0.36 + d * 1.5, y + 0.245, -0.28), 0.009, 0.006, seg=6) for d in (-0.018, 0, 0.018)] + [ring((-0.17, y + 0.185, -0.265), 0.024, 0.013, rot=(PI / 2, 0.4, 0), seg=14)]
    tops += [lathe([(0, 0), (0.05, 0), (0.046, 0.016), (0, 0.02)], c=(x, y + 0.152, -0.275 + dz), seg=16) for x, dz in ((-0.72, 0), (-0.54, 0.01), (-0.36, -0.005), (-0.17, 0.01))]
    it.add(kit.join(tops, 'stoppers'), lids, 1.1)
    # hooked tools on the rim, and a roll of linen
    bronze = paint('#9a7038', 'metal', rough=0.4)
    y = 0.474
    tools = [tube([(0.1, y, 0.325), (0.36, y, 0.32), (0.42, y + 0.005, 0.31), (0.44, y + 0.008, 0.28), (0.41, y + 0.006, 0.262)], [0.01, 0.007, 0.006, 0.005, 0.001], seg=7), tube([(-0.3, y, 0.33), (-0.06, y, 0.32), (0.0, y, 0.29)], [0.011, 0.007, 0.002], seg=7), tube([(-0.62, y, 0.31), (-0.42, y, 0.33)], 0.009, seg=7)]
    tools += [tube([(-0.42, y, 0.33), (-0.37, y, 0.355), (-0.33, y, 0.34)], [0.007, 0.005, 0.001], seg=6), tube([(-0.42, y, 0.33), (-0.37, y, 0.3), (-0.33, y, 0.315)], [0.007, 0.005, 0.001], seg=6)]
    tools = kit.transform(kit.join(tools, 'tools'), scale=(1, 1, 1.7), pivot=(0, y, 0.32))
    it.add(kit.solidify(tools, 0.008, 1.0), bronze, 1.5)
    linen = paint('#cbbd9a', 'cloth', wash=1.0)
    roll = kit.join([lathe([(0, -0.07), (0.05, -0.07), (0.055, 0), (0.05, 0.07), (0, 0.07)], c=(0.18, 0.51, -0.22), rot=(0, 0.3, PI / 2), seg=20), sheet(lambda u, v: (0.13 + 0.12 * u + 0.08 * v, 0.462 - 0.004 * math.sin(v * 9) - 0.2 * max(0, v - 0.0) * 0, -0.2 + 0.42 * v), 6, 18, 0.006)], 'linen')
    it.add(roll, linen, 0.8)
    it.finish()


@recipe('urn_shelf')
def urn_shelf():
    it = Piece('urn_shelf', tris=3700, turn=(0, 0, 0.3))
    rock = paint(STONE, 'stone', dirt=0.3)
    z0, D = -0.24, 0.36
    it.add(kit.join([stone((x, 0.53, z0), (0.13, 1.06, D), seed=i + 1, rough=0.006) for i, x in enumerate((-0.87, 0, 0.87))], 'piers'), rock, 1.1)
    it.add(stone((0, 0.53, z0 - D / 2 + 0.02), (1.72, 1.04, 0.05), seed=7), paint(DARK, 'stone'), 0.4)
    ys = (0.05, 0.4, 0.74)
    it.add(kit.join([stone((0, y, z0 + 0.01), (1.84, 0.055, D + 0.04), seed=9 + i, rough=0.005) for i, y in enumerate(ys)], 'shelves'), rock, 1.0)
    it.add(stone((0, 1.08, z0 - 0.02), (1.9, 0.07, D), seed=14), rock, 0.7)
    forms = [[(0, 0), (0.045, 0), (0.05, 0.012), (0.095, 0.085), (0.098, 0.13), (0.06, 0.18), (0.05, 0.2), (0.064, 0.215), (0.03, 0.232), (0.016, 0.24), (0.018, 0.256), (0, 0.264)],
             [(0, 0), (0.06, 0), (0.078, 0.05), (0.08, 0.15), (0.07, 0.185), (0.082, 0.195), (0.05, 0.222), (0.0, 0.23)],
             [(0, 0), (0.05, 0), (0.036, 0.025), (0.09, 0.07), (0.102, 0.1), (0.075, 0.14), (0.04, 0.16), (0.055, 0.175), (0.02, 0.2), (0, 0.21)]]
    band_at = ((0.0975, 0.11), (0.081, 0.12), (0.101, 0.1))
    clays = ['#b8683f', '#d6bf94', '#6f7480', '#94946a']
    bands = ['#ecdcb0', '#8a2a22', '#d8b04a', '#ecdcb0']
    urns, marks = [[] for _ in clays], [[] for _ in bands]
    rnd = random.Random(5)
    k = 0
    for s, y in enumerate(ys):
        for side in (-1, 1):
            for j in range(3):
                x = side * 0.435 + (j - 1) * 0.24 + rnd.uniform(-0.012, 0.012)
                n, c = (j + s * 2 + (side > 0)) % 3, (k * 3 + s) % 4
                k += 1
                if (s, side, j) in ((1, 1, 1), (0, -1, 2), (2, -1, 0)):
                    continue  # two fell, one was never filled
                at = (x, y + 0.027, z0 + 0.085)
                urns[c].append(lathe(forms[n], c=at, seg=20))
                r, h = band_at[n]
                marks[c].append(ring(add(at, (0, h, 0)), r, 0.003, seg=24, flat=5))
                # the name: a few strokes on the band
                marks[(c + 1) % 4] += [limb(add(at, (math.sin(a) * r * 1.035, h - 0.009, math.cos(a) * r * 1.035)), add(at, (math.sin(a + 0.05) * r * 1.035, h + 0.009, math.cos(a + 0.05) * r * 1.035)), 0.0035, 0.0035, seg=5, rings=2) for a in (-0.45, -0.25, -0.05, 0.15, 0.32)]
    lying = kit.transform(lathe(forms[0], seg=20), rot=(1.62, 0.5, 0), at=(0.4, 0.4 + 0.027 + 0.098, z0 - 0.01))
    urns[0].append(lying)
    broken = lathe(forms[2], seg=28)
    kit.cut(broken, f.boulder((0.06, 0.14, 0.05), 0.1, seed=3))
    urns[2].append(kit.transform(broken, scale=1.1, rot=(1.25, -0.5, 0), at=(-0.32, 0.1, 0.12)))
    urns[2] += [plate([(-0.03, -0.02), (0.04, -0.03), (0.03, 0.03), (-0.01, 0.04)], 0.01, at=p, rot=(PI / 2 - 0.2, t, 0)) for p, t in (((-0.1, 0.012, 0.36), 0.4), ((0.02, 0.012, 0.28), 1.9), ((-0.42, 0.012, 0.36), 2.9))]
    for u, c in zip(urns, clays):
        it.add(kit.join(u, 'urns'), paint(c, 'stone', rough=0.55, edge=0.8), 1.7)
    for m, c in zip(marks, bands):
        it.add(kit.join(m, 'bands'), paint(c, 'paint', wash=0.4), 0.0)
    ash = kit.noise_displace(ball((-0.22, 0.0, 0.29), 0.17, sq=(1.3, 0.22, 0.75)), 0.02, 0.05, 2)
    it.add(kit.deform(ash, lambda p: (p[0], max(0, p[1]), p[2])), paint('#a8a49c', 'stone', wash=0.7), 0.6)
    it.finish()


@recipe('mummy_niche')
def mummy_niche():
    it = Piece('mummy_niche', tris=3000, turn=(0, 0, 0.35))
    rock = paint('#a08c68', 'stone', wash=0.95, dirt=0.3)
    z0 = -0.22
    block = stone((0, 0.56, z0), (0.86, 1.12, 0.46), seed=3)
    # an arched recess
    kit.cut(block, box((0, 0.45, z0 + 0.12), (0.52, 0.76, 0.42)))
    kit.cut(block, kit.transform(lathe([(0, -0.21), (0.26, -0.21), (0.26, 0.21), (0, 0.21)], rot=(PI / 2, 0, 0), seg=40), at=(0, 0.8, z0 + 0.12)))
    it.add(block, rock, 1.5)
    it.add(box((0, 0.5, z0 - 0.075), (0.48, 0.8, 0.012)), paint('#2a2018', 'stone', wash=0.4, edge=0), 0.0)
    it.add(kit.join([tube([(0.3 * math.cos(a), 0.8 + 0.3 * math.sin(a), z0 + 0.235) for a in [i / 12 * PI for i in range(13)]], 0.022, seg=7, samples=1)] + [limb((k * 0.3, 0.1, z0 + 0.235), (k * 0.3, 0.8, z0 + 0.235), 0.022, 0.022, seg=7) for k in (-1, 1)], 'moulding'), rock, 0.7)
    marks = []
    for k in (-1, 1):  # signs cut down both sides
        for i in range(6):
            y, x = 0.2 + i * 0.12, k * 0.37
            marks += [limb((x - 0.022, y, z0 + 0.233), (x + 0.022, y + 0.018 * (i % 3 - 1), z0 + 0.233), 0.007, 0.007, seg=5, rings=2), limb((x + 0.012 * (i % 2 * 2 - 1), y + 0.02, z0 + 0.233), (x, y + 0.05, z0 + 0.233), 0.007, 0.006, seg=5, rings=2)]
    it.add(kit.join(marks, 'signs'), paint('#4a3a28', 'stone', wash=0.3), 0.0)
    # the sleeper, leaning a little to one side
    linen, dark = paint('#c4b28a', 'cloth', wash=1.0, vary=0.12, edge=0.7), paint('#6e5230', 'leather', wash=1.0)
    z = z0 + 0.08
    body = [limb((0, 0.5, z), (0, 0.72, z), 0.12, 0.15, sq=0.62), limb((0, 0.13, z), (0, 0.5, z), 0.085, 0.125, sq=0.75), limb((0, 0.8, z + 0.01), (0, 0.86, z + 0.02), 0.05, 0.05), ball((0, 0.105, z + 0.05), 0.075, sq=(1, 0.75, 1.3))]
    for k in (-1, 1):
        body += [ball((k * 0.155, 0.75, z), 0.055), limb((k * 0.17, 0.74, z + 0.01), (k * 0.185, 0.57, z + 0.055), 0.05, 0.042), limb((k * 0.18, 0.57, z + 0.06), (-k * 0.075, 0.7, z + 0.135 + 0.012 * k), 0.042, 0.03), ball((-k * 0.1, 0.715, z + 0.13 + 0.012 * k), 0.034, sq=(1, 1.1, 0.7))]
    o = wound(kit.fuse(body, 0.0065, 1), 0.036, 0.009)
    group = [it.add(o, linen, 2.0)]
    n = len(it.parts)
    f.skull(it, (0, 0.935, z + 0.045), 0.082, rot=(0.12, 0, 0), color='#8d7248', detail=0.9)
    cap = kit.fuse([ball((0, 0.957, z + 0.03), 0.094, sq=(0.92, 0.9, 1.02)), limb((0, 0.86, z + 0.01), (0, 0.93, z), 0.065, 0.08)], 0.0065, 1)
    kit.cut(cap, box((0.01, 0.9, z + 0.12), (0.2, 0.1, 0.13), rot=(0, 0, 0.3), bevel=0.01))
    group.append(it.add(wound(cap, 0.03, 0.008, 0.5, 2), linen, 1.0))
    ends = [sheet(lambda u, v: (x + 0.024 * (u - 0.5) + dx * v, y - L * v, z + 0.105 + 0.025 * math.sin(v * 6 + x * 30)), 3, 12, 0.005) for x, y, dx, L in ((-0.055, 0.885, -0.035, 0.24), (0.062, 0.87, 0.03, 0.15), (0.03, 0.49, 0.03, 0.33), (-0.16, 0.56, -0.03, 0.27))]
    group.append(it.add(kit.join(ends, 'ends'), linen, 1.0))
    f.tilt(group + [p[0] for p in it.parts[n:n + 3]], rot=(0, 0.12, 0.06), pivot=(0, 0.08, z))
    it.add(kit.noise_displace(kit.join([tube([(0.08, 0.075, 0.03), (0.13, 0.02, 0.1), (0.1, 0.012, 0.2), (0.22, 0.012, 0.25), (0.28, 0.012, 0.18)], 0.02, seg=6, sq=0.35, samples=5)], 'coil'), 0.004, 0.02, 1), linen, 0.5)
    it.finish()


@recipe('bier')
def bier():
    it = Piece('bier', tris=3400, turn=(0, 0, 0.35))
    wood, iron_ = paint(OAK, 'wood', dirt=0.4), iron()
    it.add(kit.join([limb((-0.94, 0.33, s * 0.24), (0.94, 0.33, s * 0.24), 0.026, 0.026, seg=10, rings=6) for s in (-1, 1)] + [box((x, 0.335, 0), (0.07, 0.035, 0.54), bevel=0.008) for x in (-0.62, -0.2, 0.2, 0.62)], 'litter'), wood, 1.0)
    it.add(kit.join([limb((x * 1.05, 0.0, s * 0.27), (x, 0.33, s * 0.22), 0.028, 0.024, seg=8, rings=2) for x in (-0.6, 0.6) for s in (-1, 1)] + [limb((x, 0.12, -0.25), (x, 0.12, 0.25), 0.016, 0.016, seg=7, rings=2) for x in (-0.62, 0.62)], 'legs'), wood, 0.8)

    def under(x, z):  # someone lies there
        y = 0.17 * math.exp(-((x + 0.5) / 0.09) ** 2 - (z / 0.09) ** 2)
        y += 0.15 * kit.smoothstep(-0.46, -0.3, x) * kit.smoothstep(0.62, -0.1, x) * math.exp(-(z / 0.16) ** 2)
        y += 0.07 * kit.smoothstep(-0.1, 0.1, x) * kit.smoothstep(0.62, 0.5, x) * math.exp(-(z / 0.14) ** 2)
        return y + 0.17 * math.exp(-((x - 0.55) / 0.05) ** 2 - (z / 0.1) ** 2)
    cloth, gilt = paint('#3a2338', 'cloth', wash=0.9, vary=0.1, edge=0.7), paint('#b08a3e', 'cloth', wash=0.8, edge=0.8)
    c = (0.0, 0.372, 0)
    it.add(pall(c, 1.36, 0.5, 0.21, 0.13, bump=under, nu=90, nv=44, wave=0.016), cloth, 2.4)
    on = lambda x, z: (x, c[1] + under(x, z) + 0.006, z)
    bars = [tube([on(-0.66 + 1.32 * i / 40, z) for i in range(41)], 0.007, seg=5, samples=1, sq=3) for z in (-0.028, 0.028)]
    bars += [tube([on(x, -0.24 + 0.48 * i / 16) for i in range(17)], 0.007, seg=5, samples=1) for x in (-0.25, -0.19)]
    it.add(kit.join(bars, 'cross'), gilt, 0.0)
    # two torches nobody has lit
    for x, r in ((-0.86, 0.04), (0.86, -0.05)):
        z = -0.32
        parts = [it.add(kit.join([limb((x, 0.05, z), (x, 0.8, z), 0.013, 0.013, seg=8)] + [tube([(x, 0.14, z), (x + math.cos(a) * 0.06, 0.06, z + math.sin(a) * 0.06), (x + math.cos(a) * 0.1, 0.012, z + math.sin(a) * 0.1)], 0.01, seg=6) for a in (0.5, 2.6, 4.7)] + [ring((x, y, z), 0.045, 0.008, seg=14, flat=1.6) for y in (0.79, 0.87)] + [limb((x + math.cos(a) * 0.045, 0.79, z + math.sin(a) * 0.045), (x + math.cos(a) * 0.045, 0.87, z + math.sin(a) * 0.045), 0.006, 0.006, seg=5, rings=2) for a in (0, TAU / 3, 2 * TAU / 3)], 'stand'), iron_, 1.0)]
        parts.append(it.add(limb((x, 0.74, z), (x, 0.93, z), 0.02, 0.026, seg=8), wood, 0.4))
        parts.append(it.add(kit.noise_displace(lathe([(0, 0.9), (0.036, 0.9), (0.05, 0.94), (0.045, 1.03), (0.02, 1.07), (0, 1.07)], c=(x, 0, z), seg=18), 0.014, 0.03, 4), paint('#2a211c', 'cloth', wash=1.0, edge=0.7), 0.5))
        f.tilt(parts, rot=(0.03, 0, r), pivot=(x, 0, z))
    it.finish()


@recipe('grave_goods')
def grave_goods():
    it = Piece('grave_goods', tris=3700, turn=(0, 0, 0.35))
    mat_ = kit.noise_displace(sheet(lambda u, v: (-0.45 + 0.9 * u + 0.015 * math.sin(v * 9), 0.012 + 0.015 * math.sin(u * 8) * math.sin(v * 7) + 0.01, -0.42 + 0.87 * v + 0.012 * math.sin(u * 12)), 24, 24, 0.012), 0.008, 0.06, 1)
    it.add(mat_, paint('#7a3a2a', 'cloth', wash=0.9, vary=0.14), 0.7)
    # a round shield against a chest
    wood = paint(OLD, 'wood', wash=0.9)
    it.add(box((-0.08, 0.14, -0.29), (0.52, 0.25, 0.24), bevel=0.012), wood, 0.6)
    it.add(kit.join([box((-0.08 + x, 0.14, -0.29), (0.045, 0.265, 0.255), bevel=0.006) for x in (-0.19, 0.19)], 'straps'), iron(), 0.6)
    R = 0.3
    sh = lathe([(0, 0.035), (R * 0.5, 0.027), (R, 0.0), (R, -0.02), (R * 0.5, 0.004), (0, 0.012)], rot=(PI / 2, 0, 0), seg=40)
    wedge = lambda a: plate([(0, 0)] + [(math.cos(a + i / 6 * PI / 4) * R * 0.95, math.sin(a + i / 6 * PI / 4) * R * 0.95) for i in range(7)], 0.01)
    red = kit.join([kit.deform(wedge(q * PI / 2 + 0.2), lambda p: (p[0], p[1], p[2] + 0.034 - 0.36 * (p[0] ** 2 + p[1] ** 2))) for q in range(4)], 'quarters')
    rim_ = kit.join([ring((0, 0, -0.008), R, 0.015, rot=(PI / 2, 0, 0), seg=40), lathe([(0.1, 0.02), (0.085, 0.036), (0.065, 0.04), (0.055, 0.07), (0.03, 0.09), (0, 0.095)], rot=(PI / 2, 0, 0), seg=24)], 'rim')
    kit.cut(sh, kit.transform(box((0, 0, 0), (0.07, 0.12, 0.2)), rot=(0, 0, 0.5), at=(0.2, 0.24, 0)))
    parts = [it.add(sh, paint('#c8b48a', 'wood', wash=0.9), 1.0), it.add(red, paint('#7d2a22', 'paint', wash=0.7, vary=0.14), 0.0), it.add(rim_, paint('#8a6a3a', 'metal', rough=0.45), 1.0)]
    f.tilt(parts, rot=(-0.38, 0.12, 0), at=(-0.12, 0.31, -0.08))
    # the bowl, dented, a few coins in it
    bowl = lathe([(0, 0.01), (0.05, 0.0), (0.06, 0.012), (0.12, 0.05), (0.145, 0.1), (0.15, 0.105), (0.136, 0.104), (0.108, 0.058), (0.05, 0.026), (0, 0.024)], seg=36)
    kit.subdiv(bowl, 1)
    kit.deform(bowl, lambda p: (p[0] - 0.07 * math.exp(-((p[0] - 0.14) / 0.06) ** 2 - ((p[2] - 0.05) / 0.06) ** 2 - ((p[1] - 0.09) / 0.06) ** 2), p[1] - 0.02 * math.exp(-((p[0] - 0.14) / 0.06) ** 2 - ((p[2] - 0.05) / 0.07) ** 2), p[2]))
    it.add(kit.transform(bowl, rot=(0.18, 0, -0.16), at=(0.26, 0.03, 0.15)), paint('#a8763a', 'metal', rough=0.38, wash=1.0), 1.1)
    rnd = random.Random(3)
    it.add(kit.join([lathe([(0, -0.004), (0.02, -0.004), (0.02, 0.004), (0, 0.004)], c=(0.26 + rnd.uniform(-0.05, 0.05), 0.072 + i * 0.004, 0.15 + rnd.uniform(-0.05, 0.05)), rot=(rnd.uniform(-0.4, 0.4), 0, rnd.uniform(-0.4, 0.4)), seg=12) for i in range(8)] + [lathe([(0, -0.004), (0.02, -0.004), (0.02, 0.004), (0, 0.004)], c=(x, 0.034, z), seg=12) for x, z in ((0.1, 0.27), (0.38, 0.34), (0.15, 0.36))], 'coins'), paint('gold', 'metal', rough=0.32), 0.7)
    # a boat to cross in
    def hull(u, v):
        t = (u - 0.5) * 2
        w = 0.062 * (1 - abs(t) ** 2.2) ** 0.9 + 0.002
        a = (v - 0.5) * 2.9
        return (t * 0.21, 0.066 - 0.06 * math.cos(a) * (1 - 0.3 * abs(t) ** 3) + 0.085 * abs(t) ** 2.6, math.sin(a) * w)
    boat = [it.add(sheet(hull, 40, 16, 0.01), paint('#8a6238', 'wood', edge=0.9), 1.3)]
    boat.append(it.add(kit.join([limb((-0.01, 0.02, 0), (-0.01, 0.26, 0), 0.006, 0.005, seg=6)] + [box((x, 0.062, 0), (0.02, 0.008, 0.1), bevel=0.002) for x in (-0.09, 0.08)], 'mast'), wood, 0.5))
    boat.append(it.add(sheet(lambda u, v: (-0.005 + 0.035 * math.sin(v * PI) * math.sin(u * PI), 0.11 + 0.13 * v, (u - 0.5) * (0.16 - 0.03 * v)), 10, 10, 0.005), paint('#cbb88e', 'cloth'), 0.7))
    f.tilt(boat, rot=(0.12, 0.5, 0.04), at=(-0.2, 0.03, 0.27))
    # tusks on a cord
    pts = [(0.12 + 0.13 * math.cos(a) * (1 + 0.15 * math.sin(3 * a)), 0.032, 0.02 + 0.0 + 0.1 * math.sin(a)) for a in [i / 14 * TAU for i in range(15)]]
    f.tilt([it.add(tube(pts, 0.005, seg=5, samples=2), paint('#3a2a20', 'leather'), 0.4)], rot=(0, 0, 0), at=(-0.05, 0.004, 0.33))
    tusks = [tube([add(p, (-0.05, 0.004, 0.33)), add(p, (-0.05 + (p[0] - 0.12) * 0.3 + 0.014, 0.012, 0.33 + (p[2] - 0.02) * 0.32)), add(p, (-0.05 + (p[0] - 0.12) * 0.42 + 0.034, 0.006, 0.33 + (p[2] - 0.02) * 0.5))], [0.012, 0.01, 0.001], seg=7) for p in pts[2:12:1]]
    it.add(kit.join(tusks, 'tusks'), paint('#e4d8b6', 'bone', wash=0.9), 1.2)
    it.finish()


@recipe('ossuary_heap')
def ossuary_heap():
    it = Piece('ossuary_heap', tris=2000, turn=(0, 0, 0.3))
    ground = kit.noise_displace(lathe([(0, 0.02), (0.44, 0.02), (0.46, 0.0), (0, 0)], seg=40), 0.008, 0.06, 1)
    it.add(ground, paint('#3f372e', 'stone', wash=0.4, grain=0.1), 0.4)
    rings = [[], []]
    n = 15
    for row, (r0, r1, y, off) in enumerate(((0.2, 0.445, 0.045, 0), (0.14, 0.375, 0.09, 0.5))):
        for i in range(n - 4 * row):
            a = (i + off) / (n - 4 * row) * TAU
            c, s = math.cos(a), math.sin(a)
            rings[(i + row) % 2].append(f.bone((c * r0, y + 0.012, s * r0), (c * r1, y - 0.008 * row, s * r1), 0.03))
    for o, c in zip(rings, (BONE, '#baaa82')):
        it.add(kit.join(o, 'wheel'), paint(c, 'bone', wash=0.7), 2.0)
    it.add(kit.join([lathe([(0, 0.05), (0.19, 0.05), (0.15, 0.2), (0.05, 0.3), (0, 0.3)], seg=20)], 'core'), black(), 0.3)
    spots = []
    for k, y, r, off, t in ((7, 0.165, 0.17, 0.0, 0.0), (5, 0.285, 0.105, 0.3, -0.1), (1, 0.4, 0.0, 0, 0)):
        for i in range(k):
            a = i / k * TAU + off
            spots.append(((math.sin(a) * r, y + 0.01 * math.sin(i * 5), math.cos(a) * r), (t + 0.08 * math.sin(i * 7), a + 0.15 * math.sin(i * 3), 0.1 * math.sin(i * 11)), 1))
    skulls(it, spots, 0.083, detail=1.7)
    f.candle(it, (0.0, 0.485, -0.01), 0.055, 0.02)
    it.finish()


@recipe('stone_mourner')
def stone_mourner():
    it = Piece('stone_mourner', tris=2700, turn=(0, 0, 0.4))
    pale = paint('#8a877d', 'stone', wash=1.0, edge=0.7, dirt=0.35)
    it.add(stone((0, 0.08, 0), (0.76, 0.16, 0.72), seed=1), pale, 0.6)
    it.add(stone((0, 0.2, 0), (0.62, 0.1, 0.6), seed=2), pale, 0.6)

    def cloak(u, v):
        """Kneeling under a heavy cloak that spreads over the plinth."""
        a = u * TAU
        w = kit.curve([(0, 0.31), (0.1, 0.27), (0.35, 0.235), (0.6, 0.2), (0.82, 0.155), (1, 0.06)], v)
        k = 1 + (0.1 * (1 - v) ** 0.7) * math.sin(a * 7 + 1.5 * v + math.sin(a * 3)) + 0.02 * math.sin(a * 13)
        front = max(0, math.sin(a))
        z = math.sin(a) * w * k * (0.86 + 0.18 * (1 - v)) + 0.11 * v ** 1.6 - 0.03
        return (math.cos(a) * w * k, 0.245 + 0.55 * v - 0.02 * front * v, z)
    it.add(kit.join([sheet(cloak, 100, 26, 0.02), limb((0, 0.3, 0), (0, 0.66, 0.04), 0.2, 0.13)], 'cloak'), pale, 1.8)
    # a deep cowl bowed into two hands
    c = (0, 0.8, 0.13)

    def cowl(u, v):
        a = (u - 0.5) * TAU * 0.82
        e = v * PI * 0.94
        r = 0.135 * (1 + 0.1 * math.sin(v * 9) * (1 - v))
        return (c[0] + math.sin(a) * math.sin(e) * r, c[1] + math.cos(e) * r * 1.25 + 0.03 * max(0, math.cos(e)) ** 3, c[2] - math.cos(a) * math.sin(e) * r * 1.12 + 0.02)
    it.add(kit.transform(sheet(cowl, 44, 24, 0.024), rot=(0.5, 0, 0), pivot=c), pale, 1.5)
    it.add(ball(add(c, (0, 0.0, 0.03)), 0.1), black(), 0.4)
    arms = []
    for k in (-1, 1):
        arms += [limb((k * 0.15, 0.68, 0.06), (k * 0.16, 0.52, 0.22), 0.066, 0.06), limb((k * 0.16, 0.52, 0.22), (k * 0.055, 0.69, 0.285), 0.06, 0.044), limb((k * 0.05, 0.69, 0.285), (k * 0.04, 0.775, 0.275), 0.03, 0.036, sq=0.6)]
        arms += [limb((k * (0.012 + 0.0195 * j), 0.785, 0.272 - 0.005 * j), (k * (0.012 + 0.018 * j), 0.885 - 0.008 * abs(j - 1.5), 0.225 - 0.008 * j), 0.0125, 0.0095, seg=7) for j in range(4)]
        # the sleeve hangs
        arms.append(limb((k * 0.15, 0.52, 0.2), (k * 0.16, 0.4, 0.235), 0.055, 0.02, sq=0.6))
    o = kit.fuse(arms, 0.007, 1)
    it.add(kit.noise_displace(o, 0.004, 0.04, 2), pale, 1.6)
    # black tears, down the wrists, the sleeves and the lap
    stain = paint('#15120f', 'stone', wash=0.4, edge=0, rough=0.5)
    streaks = []
    for x, y0, y1, w in ((-0.045, 0.79, 0.62, 0.012), (0.05, 0.8, 0.6, 0.014), (-0.075, 0.66, 0.5, 0.012), (0.08, 0.64, 0.44, 0.014), (0.02, 0.44, 0.27, 0.014), (-0.06, 0.42, 0.25, 0.017), (0.1, 0.4, 0.25, 0.012), (-0.12, 0.38, 0.26, 0.01)):
        streaks.append((x, y0, y1, w))
    paint_on(it, streaks, stain)
    f.moss(it, [((-0.3, 0.165, 0.27), 0.07), ((0.27, 0.255, -0.15), 0.06)])
    it.finish()


def paint_on(it, streaks, mat, front=0.6):
    """Runs of paint down the front of what the piece holds so far: [(x, top, bottom, width)], baked in."""
    from mathutils import Vector
    from mathutils.bvhtree import BVHTree
    vs, fs = [], []
    for o, *_ in it.parts:
        n = len(vs)
        vs += [Vector(v) for v in kit.coords(o)]
        fs += [[i + n for i in p.vertices] for p in o.data.polygons]
    tree = BVHTree.FromPolygons(vs, fs)
    out = []
    for j, (x, y0, y1, w) in enumerate(streaks):
        pts = []
        for i in range(13):
            y = y0 + (y1 - y0) * i / 12
            hit = tree.ray_cast(kit.V((x + 0.004 * math.sin(i * 1.3 + j), y, front)), kit.V((0, 0, -1)))
            if hit[0] is not None and hit[0].y < 0.35:
                p = kit.F(hit[0])
                if not pts or abs(p[2] - pts[-1][2]) < 0.05:
                    pts.append(add(p, (0, 0, 0.0015)))
        if len(pts) > 2:
            out.append(tube(pts, [w * 0.7, w, w * 0.8, w * 0.35], seg=7, samples=2, sq=0.35))
    if out:
        it.add(kit.join(out, 'streaks'), mat, 0.0)


@recipe('soul_lamp')
def soul_lamp():
    it = Piece('soul_lamp', tris=3600)
    rock, dark = paint('#6b6963', 'stone', dirt=0.3), iron()
    it.add(stone((0, 0.05, 0), (0.5, 0.1, 0.5), seed=2), rock, 0.7)
    foot = lathe([(0, 0.1), (0.17, 0.1), (0.18, 0.13), (0.1, 0.19), (0.085, 0.26), (0.11, 0.33), (0.19, 0.39), (0.2, 0.44), (0, 0.44)], seg=8)
    it.add(kit.noise_displace(kit.subdiv(kit.bevel(foot, 0.01, 1), 2), 0.01, 0.05, 3), rock, 1.0)
    # an onion of iron, pierced with leaf-shaped holes
    y = 0.46
    prof = [(0.1, 0.0), (0.16, 0.05), (0.195, 0.14), (0.185, 0.24), (0.13, 0.33), (0.07, 0.39), (0.045, 0.45)]
    shell = kit.solidify(lathe([(r, y + h) for r, h in prof], seg=56), 0.014)
    leaf = [(0, -0.075), (0.026, -0.035), (0.034, 0.005), (0.022, 0.045), (0, 0.085), (-0.022, 0.045), (-0.034, 0.005), (-0.026, -0.035)]
    for i in range(8):
        a = i / 8 * TAU + 0.2
        kit.cut(shell, kit.transform(plate(leaf, 0.2, at=(0, y + 0.17, 0.2)), rot=(0, a, 0)))
        kit.cut(shell, kit.transform(plate([(0, -0.03), (0.013, 0), (0, 0.04), (-0.013, 0)], 0.16, at=(0, y + 0.31, 0.14)), rot=(0, a + TAU / 16, 0)))
        kit.cut(shell, kit.transform(plate([(0, -0.02), (0.012, 0), (0, 0.022), (-0.012, 0)], 0.12, at=(0, y + 0.055, 0.17)), rot=(0, a + TAU / 16, 0)))
    it.add(shell, dark, 2.6)
    it.add(kit.join([ring((0, y, 0), 0.12, 0.016, seg=28), ring((0, y + 0.45, 0), 0.05, 0.013, seg=18), lathe([(0, y + 0.45), (0.075, y + 0.455), (0.03, y + 0.51), (0.014, y + 0.55), (0.02, y + 0.565), (0, y + 0.59)], seg=16), ring((0, y + 0.62, 0), 0.032, 0.008, rot=(PI / 2, 0, 0), seg=16)] + [tube([(math.cos(a) * 0.12, y - 0.0, math.sin(a) * 0.12), (math.cos(a) * 0.17, y - 0.05, math.sin(a) * 0.17), (math.cos(a) * 0.2, y - 0.01, math.sin(a) * 0.2), (math.cos(a) * 0.23, y - 0.035, math.sin(a) * 0.23)], [0.014, 0.012, 0.01, 0.004], seg=6) for a in [i / 4 * TAU + 0.6 for i in range(4)]], 'fittings'), dark, 1.0)
    # what burns has neither wick nor oil
    it.add(lathe([(0, y + 0.01)] + [(r * 0.87, y + h) for r, h in prof[:-1]] + [(0, y + 0.4)], seg=20), paint('#6fb0ff', 'glow', emit=0.9, vary=0.18), 0.6)
    it.finish()


@recipe('lich_reliquary')
def lich_reliquary():
    it = Piece('lich_reliquary', tris=2250, ghost_share=0.05)
    rock, gilt = paint(DARK, 'stone', dirt=0.3), paint('#8f7038', 'metal', rough=0.42, wash=1.0)
    it.add(stone((0, 0.07, 0), (0.72, 0.14, 0.6), seed=2), rock, 0.7)
    it.add(stone((0, 0.2, 0), (0.56, 0.16, 0.46), seed=3), rock, 0.7)
    w, d, y0, y1 = 0.25, 0.19, 0.33, 0.8
    frame = [box((0, 0.305, 0), (w * 2 + 0.08, 0.05, d * 2 + 0.08), bevel=0.012), box((0, y1 + 0.01, 0), (w * 2 + 0.05, 0.035, d * 2 + 0.05), bevel=0.01)]
    frame += [box((sx * w, (y0 + y1) / 2, sz * d), (0.026, y1 - y0, 0.026), bevel=0.005) for sx in (-1, 1) for sz in (-1, 1)]
    frame += [ball((sx * w, 0.265, sz * d), 0.03, sub=2) for sx in (-1, 1) for sz in (-1, 1)]
    it.add(kit.join(frame, 'frame'), gilt, 1.3)
    roof = plate([(-w - 0.03, 0), (w + 0.03, 0), (w * 0.72, 0.085), (-w * 0.72, 0.085)], d * 2 + 0.03, at=(0, y1 + 0.028, 0), bevel=0.012)
    it.add(roof, gilt, 0.7)

    it.ghost(box((0, (y0 + y1) / 2, 0), (w * 2 - 0.012, y1 - y0, d * 2 - 0.012)), '#8fb89c', top='#cfe8c8', alpha=0.13, rough=0.05, flat=True)
    # the hand, on a cushion, not quite at rest
    it.add(kit.subdiv(box((0, 0.355, 0), (0.3, 0.05, 0.24), bevel=0.02), 1), paint('#4a1a26', 'cloth', wash=1.0), 0.5)
    bones_, tips = hand_bones((0, 0.45, 0.0), rot=(0.05, 0.15, 0.08), s=1.75, curl=0.3, spread=0.2)
    kit.solidify(bones_, 0.006, 1.0)
    it.add(kit.join([bones_] + [f.bone((x, 0.365, -0.01), (x * 0.8, 0.46, 0), 0.023) for x in (-0.028, 0.03)], 'arm'), paint('#ddd2b4', 'bone', wash=0.8), 3.0)
    it.add(kit.join([ball(p, 0.021, sub=2) for p in tips], 'tips'), paint('#5cff6a', 'glow', emit=1.7), 0.9)
    # two chains crossed over the front and the lid, one lock
    links = []
    for k in (-1, 1):
        links.append(chain([(-k * (w + 0.03), 0.33, d + 0.03), (0, 0.41, d + 0.028), (k * (w + 0.03), y1 + 0.03, d + 0.03)], 0.1, 0.064, 0.0125))
        links.append(chain([(k * (w + 0.03), y1 + 0.03, d + 0.03), (0, y1 + 0.128, 0.0), (-k * (w + 0.03), y1 + 0.03, -d - 0.03)], 0.1, 0.064, 0.0125))
    it.add(kit.join(links, 'chains'), paint('#5c5d64', 'metal', rough=0.45, wash=0.6, grain=0.1), 3.0)
    it.add(kit.join([box((0, 0.36, d + 0.05), (0.09, 0.09, 0.04), bevel=0.012), tube([(-0.026, 0.395, d + 0.05), (-0.026, 0.44, d + 0.05), (0.026, 0.44, d + 0.05), (0.026, 0.395, d + 0.05)], 0.009, seg=7), ball((0, 0.36, d + 0.07), 0.014, sq=(0.7, 1.2, 0.5), sub=2)], 'lock'), gilt, 0.8)
    it.finish()


# ---------------------------------------------------------------- shrines


def beast_skull(it, at, r, rot=(0, 0, 0), color=BONE, detail=1.5):
    """A horned beast's long skull, its muzzle along z before `rot`."""
    P = lambda x, y, z: (x * r, y * r, z * r)
    o = kit.fuse([ball(P(0, 0.1, 0), r, sq=(0.8, 0.72, 0.95)), limb(P(0, -0.02, 0.5), P(0, -0.5, 1.9), r * 0.52, r * 0.28), ball(P(0, -0.5, 1.95), r * 0.3, sq=(1.1, 0.7, 0.9))] + [limb(P(k * 0.35, 0.35, 0.5), P(k * 0.72, 0.2, 0.35), r * 0.2, r * 0.16) for k in (-1, 1)] + [limb(P(k * 0.62, -0.1, 0.5), P(k * 0.3, -0.45, 1.3), r * 0.14, r * 0.14) for k in (-1, 1)], r * 0.05, 1)
    for k in (-1, 1):
        kit.inflate(o, P(k * 0.62, 0.02, 0.68), r * 0.36, -r * 0.34)
        kit.inflate(o, P(k * 0.14, -0.35, 2.15), r * 0.17, -r * 0.2)
    holes = kit.join([ball(P(k * 0.5, 0.02, 0.6), r * 0.2, sub=2) for k in (-1, 1)], 'holes')
    horns = kit.join([tube([P(k * 0.45, 0.6, 0.05), P(k * 1.1, 1.15, -0.1), P(k * 1.9, 1.05, -0.05), P(k * 2.3, 0.4, 0.25), P(k * 2.15, -0.1, 0.65)], [r * 0.32, r * 0.3, r * 0.24, r * 0.15, r * 0.02], seg=10, samples=5) for k in (-1, 1)], 'horns')
    a = kit.coords(horns)
    for i in range(len(a)):  # ringed like a ram's
        a[i] *= 1 + 0.025 * math.sin(math.hypot(a[i][0], a[i][2] - r) / r * 14)
    kit.set_coords(horns, a)
    for p, m, d in ((o, paint(color, 'bone', wash=1.0), detail), (holes, black(), 0.3), (horns, paint('#4a3c2e', 'bone', wash=1.0, edge=0.8), detail * 0.9)):
        it.add(kit.transform(p, rot=rot, at=at), m, d)


def antler(base, k, s=1.0, rot=(0, 0, 0)):
    """One branching antler, sweeping to the side `k`."""
    main = [(0, 0, 0), (k * 0.07, 0.11, -0.05), (k * 0.2, 0.2, -0.06), (k * 0.29, 0.33, -0.02), (k * 0.29, 0.48, 0.05)]
    out = [tube(main, [0.026, 0.023, 0.02, 0.015, 0.003], seg=8, samples=5)]
    for p, q, r in (((k * 0.03, 0.05, -0.02), (k * 0.05, 0.14, 0.12), 0.015), ((k * 0.13, 0.15, -0.06), (k * 0.09, 0.32, 0.03), 0.015), ((k * 0.24, 0.25, -0.05), (k * 0.19, 0.42, 0.02), 0.013), ((k * 0.29, 0.34, -0.02), (k * 0.39, 0.43, 0.03), 0.011)):
        out.append(tube([p, add(kit.lerp(p, q, 0.5), (0, -0.02, 0.02)), q], [r * 1.1, r * 0.85, r * 0.12], seg=7, samples=4))
    return kit.transform(kit.join(out, 'antler'), rot=rot, scale=s, at=base)


@recipe('blood_altar')
def blood_altar():
    it = Piece('blood_altar', tris=2900, turn=(0, 0, 0.4))
    rock, red = paint('#2e2a30', 'stone', wash=0.8, edge=0.9, rough=0.5), paint('#6e1412', 'gem', wash=0.6, rough=0.3, vary=0.12)
    z0 = -0.12
    it.add(stone((0, 0.05, z0), (0.8, 0.1, 0.6), seed=2), rock, 0.6)
    trunk = stone((0, 0.24, z0), (0.62, 0.32, 0.44), seed=3)
    kit.deform(trunk, lambda p: (p[0] * (1 - 0.7 * (0.4 - p[1]) * (0.4 - p[1] < 0.2) + 0.0), p[1], p[2]))
    it.add(trunk, rock, 0.8)
    top = stone((0, 0.445, z0), (0.9, 0.11, 0.62), seed=4, rough=0.004)
    y = 0.5
    # channels run to one lip in front
    cuts = [box((0, y, z0 + 0.13), (0.045, 0.06, 0.42))]
    cuts += [box((s * 0.17, y, z0 - 0.09 + 0.12 * j), (0.36, 0.05, 0.034), rot=(0, s * 0.45, 0)) for s in (-1, 1) for j in range(2)]
    circle = kit.join([ring((0, y, z0 - 0.09), 0.17, 0.022, seg=40)], 'circle')
    for c in cuts + [circle]:
        kit.cut(top, c)
    it.add(top, rock, 2.0)
    it.add(box((0, 0.474, z0 - 0.02), (0.8, 0.012, 0.5)), red, 0.0)
    it.add(kit.noise_displace(limb((0, 0.475, z0 + 0.3), (0, 0.36, z0 + 0.32), 0.02, 0.013, sq=0.6), 0.004, 0.02, 1), red, 0.4)
    # two horns of the same stone
    for k in (-1, 1):
        it.add(kit.shade_flat(tube([(k * 0.38, 0.47, z0 - 0.2), (k * 0.45, 0.62, z0 - 0.24), (k * 0.42, 0.8, z0 - 0.2), (k * 0.32, 0.93, z0 - 0.1)], [0.075, 0.062, 0.04, 0.004], seg=6, samples=4)), rock, 0.9)
    bronze = paint('#86602f', 'metal', rough=0.42, wash=1.0)
    c = (0, 0, 0.33)
    it.add(lathe([(0, 0.0), (0.06, 0), (0.05, 0.02), (0.105, 0.06), (0.135, 0.115), (0.14, 0.12), (0.127, 0.12), (0.095, 0.07), (0, 0.055)], c=c, seg=28), bronze, 0.9)
    it.add(lathe([(0, 0.088), (0.108, 0.088)], c=c, seg=24), red, 0.3)
    # the knife
    parts = [it.add(blade((0.0, 0, 0), (0.24, 0, 0), 0.05, 0.014, section='single', curve=0.32), paint('#a9acb4', 'metal', rough=0.3), 0.9), it.add(kit.join([limb((-0.01, 0, 0), (-0.13, 0, 0.012), 0.014, 0.017), ball((-0.145, 0, 0.012), 0.022), box((0, 0, 0), (0.018, 0.02, 0.075), bevel=0.005)], 'hilt'), bronze, 0.7)]
    f.tilt(parts, rot=(-PI / 2 + 0.0, 0, 0))
    f.tilt(parts, rot=(0, -0.5, 0), at=(0.2, 0.515, z0 + 0.19))
    it.finish()


@recipe('sun_altar')
def sun_altar():
    it = Piece('sun_altar', tris=3000, turn=(0, 0, 0.35))
    white, gilt = paint('#c9c3b2', 'stone', wash=0.8, edge=0.6, dirt=0.3), paint('#c9973a', 'metal', rough=0.34, wash=0.9)
    z0 = -0.02
    it.add(stone((0, 0.05, z0), (0.88, 0.1, 0.62), seed=2), white, 0.6)
    it.add(stone((0, 0.26, z0), (0.66, 0.33, 0.42), seed=3), white, 0.7)
    it.add(kit.join([limb((k * 0.32, 0.12, z0 + 0.2), (k * 0.32, 0.4, z0 + 0.2), 0.045, 0.04, seg=12) for k in (-1, 1)], 'columns'), white, 0.7)
    it.add(stone((0, 0.45, z0), (0.86, 0.075, 0.6), seed=4), white, 0.9)
    it.add(kit.join([ring((0, 0.27, z0 + 0.212), 0.085, 0.013, rot=(PI / 2, 0, 0), seg=28)] + [limb((math.cos(a) * 0.1, 0.27 + math.sin(a) * 0.1, z0 + 0.212), (math.cos(a) * 0.14, 0.27 + math.sin(a) * 0.14, z0 + 0.212), 0.012, 0.005, seg=6) for a in [i / 12 * TAU for i in range(12)]] + [ball((0, 0.27, z0 + 0.208), 0.05, sq=(1, 1, 0.4))], 'little sun'), gilt, 0.4)
    # the great sun behind it, on its stem
    c, z = (0, 0.86), -0.36
    it.add(box((0, 0.35, z - 0.01), (0.09, 0.7, 0.05), bevel=0.012), gilt, 0.4)
    disc = lathe([(0, 0.05), (0.08, 0.045), (0.13, 0.025), (0.165, 0.03), (0.185, 0.015), (0.185, -0.015), (0, -0.015)], rot=(PI / 2, 0, 0), seg=40)
    it.add(kit.transform(disc, at=(c[0], c[1], z)), gilt, 1.1)
    head = kit.fuse(face((0, 0, 0), 0.1), 0.006, 1)
    sockets(head, (0, 0, 0), 0.1, 0.14)
    kit.transform(head, scale=(1, 0.95, 0.4))
    it.add(kit.transform(head, at=(c[0], c[1], z + 0.035)), gilt, 1.0)
    rays = []
    for i in range(16):
        a = PI / 2 + i / 16 * TAU
        L = 0.24 if i % 2 == 0 else 0.17
        broken = i in (9, 10, 11, 12, 13, 15)
        n = 9
        k = {9: 0.35, 10: 0.5, 11: 0.2, 12: 0.42, 13: 0.18, 15: 0.6}.get(i, 1)
        edge = []
        for s in (1, -1):
            side = []
            for j in range(n + 1):
                t = j / n * k
                w = 0.03 * (1 - t) ** 0.7
                m = 0.014 * math.sin(t * TAU) * (i % 2)
                side.append((0.175 + t * L, m + s * w + (0.012 * (j == n) * s if broken else 0)))
            edge += side if s > 0 else side[::-1]
        if not broken:
            edge.pop(n)
        o = plate([(math.cos(a) * x - math.sin(a) * y, math.sin(a) * x + math.cos(a) * y) for x, y in edge], 0.02, at=(c[0], c[1], z), bevel=0.003)
        rays.append(o)
    it.add(kit.join(rays, 'rays'), gilt, 2.0)
    fallen = [plate([(0, -0.02), (0.05, -0.026), (0.17, 0), (0.05, 0.02), (0, 0.026)], 0.016, at=p, rot=(PI / 2, 0, t)) for p, t in (((0.2, 0.012, 0.38), 0.4), ((-0.12, 0.012, 0.42), 2.2), ((0.3, 0.115, 0.22), 1.2), ((0.28, 0.5, 0.16), -0.7))]
    it.add(kit.join(fallen, 'fallen'), gilt, 0.9)
    it.finish()


@recipe('bone_altar')
def bone_altar():
    it = Piece('bone_altar', tris=3800, turn=(0, 0, 0.35))
    bone, old, sinew = paint(BONE, 'bone', wash=1.0), paint('#a8976e', 'bone', wash=1.0), paint('#6e3f2e', 'leather', wash=0.9)
    z0 = -0.05
    # crossed legs, and a top of long bones side by side
    legs = [f.bone((sx * 0.38, 0.03, z0 + sz * 0.22), (-sx * 0.02 + sx * 0.12, 0.44, z0 + sz * 0.14), 0.042) for sx in (-1, 1) for sz in (-1, 1)]
    legs += [f.bone((sx * 0.1, 0.03, z0 + sz * 0.22), (sx * 0.36, 0.44, z0 + sz * 0.16), 0.04) for sx in (-1, 1) for sz in (-1, 1)]
    it.add(kit.join(legs, 'legs'), old, 1.7)
    rnd = random.Random(4)
    it.add(kit.join([f.bone((-0.43 + rnd.uniform(-0.02, 0.02), 0.47, z0 - 0.23 + i * 0.092), (0.43 + rnd.uniform(-0.02, 0.02), 0.475, z0 - 0.23 + i * 0.092), 0.045) for i in range(6)], 'top'), bone, 1.8)
    # ribs clasp it from in front
    ribs = []
    for i in range(7):
        x = -0.33 + i * 0.11
        ribs.append(tube([(x * 0.9, 0.03, z0 + 0.36), (x, 0.17, z0 + 0.44), (x, 0.36, z0 + 0.4), (x * 0.95, 0.51, z0 + 0.27), (x * 0.9, 0.55, z0 + 0.12)], [0.012, 0.022, 0.024, 0.02, 0.008], seg=8, samples=4, sq=0.7))
    it.add(kit.join(ribs, 'ribs'), bone, 1.6)
    it.add(kit.join([rope([(-0.4, 0.3, z0 + 0.4), (-0.2, 0.305, z0 + 0.432), (0, 0.3, z0 + 0.435), (0.2, 0.31, z0 + 0.432), (0.4, 0.3, z0 + 0.4)], 0.013)] + [loop((x, 0.47, z0), 0, 0.12, 0.012, d=0.6) for x in (-0.3, 0.3)] + [ball((x, 0.305, z0 + 0.436), 0.024, sub=2) for x in (-0.33, -0.11, 0.11, 0.33)], 'sinew'), sinew, 1.0)
    for k in (-1, 1):
        it.add(antler((k * 0.2, 0.48, z0 - 0.22), k, 1.15), old, 1.2)
    beast_skull(it, (0, 0.63, z0 - 0.08), 0.115, rot=(0.12, 0, 0.05), detail=1.5)
    it.add(kit.join([tube([(x, 0.3, z0 + 0.44), (x + 0.01, 0.23, z0 + 0.46), (x, 0.17, z0 + 0.462)], 0.004, seg=5) for x in (-0.22, 0.02, 0.24)] + [plate([(0, 0), (0.016, -0.03), (0, -0.09), (-0.016, -0.03)], 0.006, at=(x, 0.17, z0 + 0.464)) for x in (-0.22, 0.02, 0.24)], 'charms'), sinew, 0.4)
    it.finish()


@recipe('toppled_altar')
def toppled_altar():
    it = Piece('toppled_altar', tris=2800, turn=(0, 0, 0.35))
    pale, inner = paint('#a09a8b', 'stone', wash=0.95, dirt=0.3), paint('#6d675d', 'stone', wash=1.0)
    crack = [(0.02, -0.4), (-0.03, -0.2), (0.05, -0.05), (-0.04, 0.1), (0.03, 0.25), (0.0, 0.6)]

    def half(s):
        o = kit.fuse([box((0, 0.04, 0), (0.92, 0.08, 0.6), bevel=0.012), box((0, 0.24, 0), (0.76, 0.36, 0.46), bevel=0.014), box((0, 0.45, 0), (0.94, 0.1, 0.64), bevel=0.02)], 0.014, 1)
        kit.cut(o, plate([(x, y) for x, y in crack] + [(-s * 0.9, 0.6), (-s * 0.9, -0.4)][:: 1], 1.2))
        # claws have been at it
        for j in range(4):
            x = s * 0.17 + j * 0.045 - 0.07
            kit.crease(o, (x + 0.07, 0.38, 0.23), (x - 0.05, 0.13, 0.23), 0.016, 0.03)
            kit.crease(o, (x + 0.12, 0.51, 0.3 - 0.02 * j), (x + 0.02, 0.51, -0.12 + 0.02 * j), 0.016, 0.026)
        kit.noise_displace(o, 0.012, 0.09, 4 + s)
        return kit.noise_displace(o, 0.006, 0.03, 8 + s)
    marks = lambda s: kit.join([limb((s * 0.17 + j * 0.045, 0.375, 0.223), (s * 0.17 + j * 0.045 - 0.115, 0.135, 0.223), 0.006, 0.004, seg=6) for j in range(4)], 'marks')
    for s, rot, at in ((-1, (0.03, 0.06, -0.3), (-0.05, 0.0, -0.06)), (1, (-0.05, -0.14, 0.36), (0.055, 0.0, -0.04))):
        parts = [it.add(half(s), pale, 1.9), it.add(marks(s), inner, 0.0)]
        f.tilt(parts, rot=rot, pivot=(s * 0.1, 0, 0), at=at)
    lows = [min(p[1] for p in [kit.F(v) for v in kit.coords(q[0])]) for q in it.parts]
    for q, i in zip(it.parts, (0, 0, 2, 2)):
        kit.transform(q[0], at=(0, -lows[i] - 0.03, 0))
        kit.deform(q[0], lambda p: (p[0], max(0.0, p[1]), p[2]))
    # the altar cloth: scorched, holed, black at every edge
    rnd = random.Random(2)
    holes = [(0.3, 0.62, 0.11), (0.72, 0.4, 0.09), (0.55, 0.85, 0.12), (0.12, 0.9, 0.13), (0.9, 0.85, 0.14)]
    burn = lambda u, v: min([math.hypot(u - a, (v - b) * 1.1) - r + 0.025 * math.sin(u * 40 + v * 23) for a, b, r in holes] + [1.0 - v + 0.05 + 0.04 * math.sin(u * 31), 0.2 + u, 1.2 - u])

    def fall(u, v):
        x = -0.4 + 0.46 * u + 0.05 * v
        y = kit.curve([(0, 0.0), (0.3, 0.0), (0.45, -0.06), (1, -0.42)], v)
        z = -0.18 + kit.curve([(0, 0), (0.35, 0.42), (0.5, 0.5), (1, 0.56)], v) + 0.022 * math.sin(u * 15 + v * 3) * v
        return (x, 0.545 + y - 0.31 * (x + 0.05) * 0, z)
    cloth = sheet(fall, 60, 60, 0)
    import bmesh
    bm = bmesh.new()
    bm.from_mesh(cloth.data)
    bm.verts.ensure_lookup_table()
    n = 61
    uv = lambda v: (v.index // n / 60, v.index % n / 60)
    dead = [f_ for f_ in bm.faces if min(burn(*uv(v)) for v in f_.verts) < 0]
    char = [f_.index for f_ in bm.faces if f_ not in set(dead) and min(burn(*uv(v)) for v in f_.verts) < 0.05]
    for f_ in bm.faces:
        f_.material_index = 0
    for f_ in bm.faces:
        if f_.index in set(char):
            f_.material_index = 1
    bmesh.ops.delete(bm, geom=dead, context='FACES')
    bm.to_mesh(cloth.data)
    bm.free()
    kit.solidify(cloth, 0.01)
    kit.transform(cloth, rot=(0, 0.04, -0.3), pivot=(-0.1, 0, 0), at=(-0.03, 0.045, -0.02))
    it.add(cloth, [paint('#7c2a2c', 'cloth', wash=0.9, vary=0.14), paint('#181210', 'cloth', wash=0.6, edge=0.2)], 1.7)
    it.add(kit.join([f.boulder((x, r * 0.6, z), r, seed=i + 5, n=11) for i, (x, z, r) in enumerate(((0.02, 0.32, 0.06), (0.12, 0.38, 0.04), (0.02, -0.36, 0.05), (-0.03, 0.18, 0.05), (0.3, 0.41, 0.03)))], 'rubble'), inner, 0.8)
    it.add(lathe([(0, 0), (0.045, 0), (0.04, 0.01), (0.011, 0.02), (0.01, 0.11), (0.03, 0.12), (0.03, 0.13), (0, 0.13)], c=(0.33, 0.03, 0.36), rot=(0.1, 0.4, 1.35), seg=16), paint('#8a6a3a', 'metal', rough=0.45), 0.5)
    it.finish()


@recipe('prayer_bench')
def prayer_bench():
    it = Piece('prayer_bench', tris=3000, turn=(0, 0, 0.45))
    wood, dark = paint(OAK, 'wood', dirt=0.4, edge=0.6), paint(BLACKWOOD, 'wood', edge=0.7)
    # seen from behind the one who kneels: the rail to the back, the kneeler in front
    side = [(-0.4, 0.0), (0.36, 0.0), (0.4, 0.05), (0.38, 0.13), (0.1, 0.15), (-0.06, 0.24), (-0.13, 0.42), (-0.13, 0.62), (-0.1, 0.7), (-0.3, 0.8), (-0.38, 0.76), (-0.36, 0.6), (-0.32, 0.4), (-0.38, 0.12)]
    for s in (-1, 1):
        o = plate([(p[0], p[1]) for p in side], 0.04, bevel=0.008)
        it.add(kit.transform(o, rot=(0, -PI / 2, 0), at=(s * 0.34, 0, -0.03)), wood, 1.0)
        it.add(kit.transform(ring((-0.24, 0.3, 0), 0.0001 + 0.045, 0.009, rot=(PI / 2, 0, 0), seg=18), rot=(0, -PI / 2, 0), at=(s * 0.364, 0.2, 0.0)), dark, 0.0)
    it.add(kit.join([box((0, 0.11, 0.2), (0.66, 0.035, 0.3), bevel=0.008), box((0, 0.06, 0.33), (0.66, 0.08, 0.025), bevel=0.006)], 'step'), wood, 0.7)
    it.add(f.boards((0, 0.4, -0.27), (0.66, 0.5, 0.03), 4, along='y', across='x', seed=3), wood, 0.7)
    it.add(box((0, 0.785, -0.235), (0.8, 0.035, 0.26), rot=(0.42, 0, 0), bevel=0.01), dark, 0.7)
    leather = paint('#6d2b2a', 'cloth', wash=1.0, edge=0.8, vary=0.14)

    def pad(c, size, rot, seed):  # worn hollow where the knees, the elbows went
        o = kit.subdiv(box((0, 0, 0), size, bevel=min(size) * 0.42), 1)
        kit.remesh(o, 0.012, 1)
        for k in (-1, 1):
            kit.inflate(o, (k * size[0] * 0.21, size[1] / 2, 0.02), 0.12, -0.022)
        kit.noise_displace(o, 0.01, 0.06, seed)
        return kit.transform(o, rot=rot, at=c)
    it.add(pad((0, 0.165, 0.2), (0.6, 0.085, 0.27), (0, 0.02, 0), 1), leather, 1.1)
    it.add(pad((0, 0.83, -0.225), (0.62, 0.055, 0.17), (0.42, 0, 0), 2), leather, 0.9)
    it.add(kit.join([ball((k * 0.255, 0.21, 0.1 + 0.2 * j), 0.011, sub=2) for k in (-1, 1) for j in (0, 1)], 'buttons'), paint('#a8803c', 'metal'), 0.0)
    stuffing = kit.noise_displace(ball((0.16, 0.185, 0.335), 0.04, sq=(1.3, 0.7, 0.5)), 0.02, 0.02, 3)
    it.add(stuffing, paint('#c0a870', 'fur', wash=1.0), 0.4)
    # the rosary, hung over the rail's edge
    hang = [(0.08, 0.862, -0.23), (0.09, 0.82, -0.13), (0.095, 0.74, -0.103), (0.12, 0.6, -0.1), (0.155, 0.53, -0.1), (0.19, 0.6, -0.1), (0.2, 0.74, -0.103), (0.195, 0.82, -0.13), (0.17, 0.862, -0.23)]
    path = [kit.F(p) for p in kit._spline([kit.V(p) for p in hang], 5)]
    it.add(kit.join([ball(p, 0.0125 if i % 6 else 0.017, sub=2) for i, p in enumerate(path)], 'beads'), paint('#20140e', 'gem', rough=0.25, edge=0.8), 1.5)
    it.add(kit.join([tube([(0.155, 0.53, -0.1), (0.155, 0.46, -0.098)], 0.004, seg=5), box((0.155, 0.42, -0.096), (0.016, 0.1, 0.012), bevel=0.003), box((0.155, 0.437, -0.096), (0.06, 0.016, 0.012), bevel=0.003)], 'cross'), paint('silver', 'metal', rough=0.35), 0.6)
    it.finish()


def pew(L=1.5, H=0.66):
    """A chapel pew standing at the origin: (benches, ends)."""
    end = [(-0.2, 0.0), (0.2, 0.0), (0.2, 0.06), (0.17, 0.1), (0.18, 0.3), (0.12, 0.36), (-0.02, 0.4), (-0.07, 0.5), (-0.09, H - 0.03), (-0.13, H + 0.04), (-0.18, H + 0.02), (-0.2, H - 0.06), (-0.17, 0.3)]
    ends = [kit.transform(plate(end, 0.05, bevel=0.01), rot=(0, -PI / 2, 0), at=(s * L / 2, 0, 0)) for s in (-1, 1)]
    ends += [ring((s * (L / 2 + 0.022), H - 0.03, -0.14), 0.035, 0.009, rot=(0, 0, PI / 2), seg=16) for s in (-1, 1)]
    seat = [f.boards((0, 0.27, 0.0), (L, 0.03, 0.32), 2, seed=2), f.boards((0, 0.47, -0.155), (L, 0.3, 0.025), 2, across='y', seed=4), box((0, H - 0.015, -0.155), (L, 0.035, 0.06), bevel=0.01), box((0, 0.13, -0.12), (L, 0.05, 0.03), bevel=0.006)]
    kit.transform(seat[1], rot=(-0.06, 0, 0), pivot=(0, 0.3, -0.155))
    return [kit.join(seat, 'seat'), kit.join(ends, 'ends')]


@recipe('pews')
def pews():
    it = Piece('pews', tris=3000, turn=(0, 0, 0.35))
    wood, dark = paint('#6a4a30', 'wood', dirt=0.4), paint('#54382a', 'wood', dirt=0.3, edge=0.7)
    a = pew(1.62)
    kit.cut(a[0], f.boulder((0.5, 0.62, -0.15), 0.16, sq=(1, 1, 1), seed=3))  # a bite out of the back
    b = pew(1.36)
    for p, q, m in zip(a, b, (wood, dark)):
        it.add(kit.transform(p, at=(0, 0, -0.22)), m, 1.3)
        # thrown over on its back, one end on the other's seat
        kit.transform(q, rot=(-1.75, 0, 0))
        kit.transform(q, rot=(0, 0.3, 0.27), at=(-0.05, 0.36, 0.22))
        it.add(q, m, 1.3)
    lows = min(kit.coords(p[0])[:, 2].min() for p in (it.parts[1], it.parts[3]))
    for p in (it.parts[1], it.parts[3]):
        kit.transform(p[0], at=(0, -lows, 0))
    it.add(kit.join([box((0.62, 0.015, 0.36), (0.3, 0.02, 0.06), rot=(0, 0.5, 0), bevel=0.004), box((0.38, 0.015, 0.4), (0.2, 0.02, 0.04), rot=(0, -0.3, 0), bevel=0.004)], 'splinters'), wood, 0.4)
    f.book(it, (0.35, 0.305, -0.2), (0.12, 0.035, 0.16), rot=(0, 0.4, 0), color='#6a2b26')
    it.finish()


VOTIVE = [(-0.33 + 0.11 * i, 0.33 + 0.17 * j, 0.22 - 0.15 * j) for j in range(4) for i in range(7)]
LIT = (1, 3, 8, 9, 12, 16, 19, 22, 24)


@recipe('votive_rack')
def votive_rack():
    it = Piece('votive_rack', tris=3800, turn=(0, 0, 0.35))
    dark = iron()
    frame = []
    for s in (-1, 1):
        x = s * 0.42
        frame += [tube([(x, 0.0, 0.31), (x, 0.3, 0.3)], 0.014, seg=7), tube([(x, 0.0, -0.33), (x, 0.92, -0.33), (x, 1.0, -0.3), (x, 1.02, -0.25), (x, 0.98, -0.22)], 0.014, seg=7, samples=4), limb((x, 0.3, 0.3), (x, 0.83, -0.33), 0.013, 0.013, seg=7), limb((x, 0.1, 0.31), (x, 0.1, -0.33), 0.011, 0.011, seg=7)]
        for j in range(4):
            frame.append(limb((x, 0.32 + 0.17 * j, 0.29 - 0.15 * j), (x, 0.32 + 0.17 * j, 0.15 - 0.15 * j), 0.011, 0.011, seg=6))
    frame.append(tube([(-0.42, 0.95, -0.33), (-0.2, 0.98, -0.33), (0, 1.08, -0.33), (0.2, 0.98, -0.33), (0.42, 0.95, -0.33)], 0.012, seg=7))
    frame += [limb((0, 0.86, -0.33), (0, 1.2, -0.33), 0.011, 0.011, seg=7), limb((-0.07, 1.13, -0.33), (0.07, 1.13, -0.33), 0.01, 0.01, seg=7)]
    it.add(kit.join(frame, 'frame'), dark, 1.7)
    it.add(kit.join([box((0, 0.32 + 0.17 * j, 0.22 - 0.15 * j), (0.86, 0.016, 0.13), bevel=0.004) for j in range(4)], 'steps'), dark, 1.1)
    cup = lathe([(0, 0), (0.023, 0), (0.034, 0.02), (0.036, 0.05), (0.03, 0.062), (0.026, 0.06), (0.03, 0.045), (0, 0.04)], seg=12)
    lit, cold = [], []
    for i, p in enumerate(VOTIVE):
        if i in (6, 13, 26):  # gone
            continue
        (lit if i in LIT else cold).append(kit.transform(kit.copy(cup), at=p))
    kit.delete(cup)
    it.add(kit.join(lit, 'lit'), paint('#ff3a1c', 'glow', emit=1.1), 1.5)
    it.add(kit.join(cold, 'cold'), paint('#7a1418', 'gem', rough=0.18, edge=0.9), 2.2)
    # wax run down over the steps
    rnd = random.Random(3)
    wax = []
    for _ in range(11):
        j, x = rnd.randrange(4), rnd.uniform(-0.38, 0.38)
        y, z = 0.328 + 0.17 * j, 0.285 - 0.15 * j
        wax += [limb((x, y, z), (x, y - rnd.uniform(0.03, 0.09), z + 0.004), 0.011, 0.007, seg=6, rings=3)]
    it.add(kit.join(wax, 'wax'), paint('#d8ccb0', 'skin', rough=0.45), 0.7)
    it.add(box((0.0, 0.14, -0.1), (0.3, 0.12, 0.18), bevel=0.012), paint(OAK, 'wood', dirt=0.3), 0.5)
    it.add(kit.join([box((0, 0.205, -0.1), (0.09, 0.012, 0.02)), box((0, 0.15, -0.005), (0.06, 0.06, 0.016), bevel=0.004), limb((-0.42, 0.075, -0.18), (0.42, 0.075, -0.18), 0.011, 0.011, seg=6), limb((-0.42, 0.075, -0.03), (0.42, 0.075, -0.03), 0.011, 0.011, seg=6)], 'box'), dark, 0.6)
    it.finish()


@recipe('incense_burner')
def incense_burner():
    it = Piece('incense_burner', tris=3200, turn=(0, 0, 0.4))
    bronze = paint('#96682f', 'metal', rough=0.4, wash=1.0, vary=0.1)
    legs = []
    for i in range(3):
        a = i / 3 * TAU + PI / 2
        c, s = math.cos(a), math.sin(a)
        legs.append(tube([(c * 0.16, 0.5, s * 0.16), (c * 0.27, 0.44, s * 0.27), (c * 0.22, 0.24, s * 0.22), (c * 0.24, 0.1, s * 0.24), (c * 0.33, 0.03, s * 0.33), (c * 0.4, 0.03, s * 0.4)], [0.034, 0.038, 0.024, 0.021, 0.028, 0.02], seg=9, samples=5))
        legs += [ball((c * 0.4, 0.027, s * 0.4), 0.034, sq=(1, 0.8, 1)), limb((c * 0.22, 0.2, s * 0.22), (0, 0.17, 0), 0.012, 0.012, seg=7)]
    legs.append(lathe([(0, 0.13), (0.03, 0.15), (0.035, 0.18), (0.012, 0.21), (0, 0.24)], seg=14))
    it.add(kit.join(legs, 'legs'), bronze, 1.3)
    bowl = kit.solidify(lathe([(0.05, 0.4), (0.15, 0.43), (0.225, 0.51), (0.235, 0.58), (0.215, 0.62), (0.235, 0.64)], seg=48), 0.018)
    it.add(bowl, bronze, 1.2)
    it.add(kit.join([ring((0, 0.54, 0), 0.236, 0.008, seg=40), ring((0, 0.6, 0), 0.228, 0.007, seg=40)] + [ball((math.cos(a) * 0.243, 0.57, math.sin(a) * 0.243), 0.013, sub=2) for a in [i / 20 * TAU for i in range(20)]], 'bands'), bronze, 0.0)
    # a pierced lid like a small dome
    lid = kit.solidify(lathe([(0.225, 0.645), (0.215, 0.7), (0.17, 0.78), (0.1, 0.835), (0.04, 0.85)], seg=48), 0.014)
    for i in range(7):
        a = i / 7 * TAU
        kit.cut(lid, kit.transform(plate([(0, -0.05), (0.036, -0.02), (0.03, 0.03), (0, 0.06), (-0.03, 0.03), (-0.036, -0.02)], 0.2, at=(0, 0.735, 0.2)), rot=(0, a, 0)))
    it.add(lid, bronze, 1.6)
    it.add(lathe([(0, 0.6), (0.2, 0.6), (0.17, 0.66), (0, 0.68)], seg=20), paint('#c8441a', 'glow', emit=0.7), 0.3)
    it.add(kit.join([ring((0, 0.855, 0), 0.036, 0.01, seg=16)], 'top'), bronze, 0.4)
    # the smoke: a ribbon wound about itself, which turning seems to climb
    m = 'smoke'
    it.pivot(m, (0, 0.86, 0))

    def ribbon(u, v):
        a = v * 3.1 * PI
        r = 0.012 + 0.065 * v ** 1.2
        w = (0.016 + 0.05 * math.sin(v * PI) ** 0.8) * (u - 0.5)
        return (math.cos(a) * r + math.cos(a + 1.2) * w, 0.85 + 0.5 * v + 0.35 * w, math.sin(a) * r + math.sin(a + 1.2) * w)
    it.add(sheet(ribbon, 6, 60, 0.004), paint('#8f8d8a', 'skin', wash=0, edge=0, rough=1.0, grain=0, emit=0.06), 1.5, move=m)
    it.finish()


@recipe('offering_bowl')
def offering_bowl():
    it = Piece('offering_bowl', tris=3400)
    rock = paint('#7c766a', 'stone', wash=0.95, dirt=0.3)
    foot = lathe([(0, 0), (0.25, 0), (0.26, 0.04), (0.19, 0.07), (0.15, 0.13), (0.17, 0.18), (0, 0.19)], seg=10)
    it.add(kit.noise_displace(kit.subdiv(kit.bevel(foot, 0.012, 1), 1), 0.012, 0.06, 2), rock, 0.8)
    bowl = lathe([(0, 0.16), (0.15, 0.17), (0.3, 0.24), (0.4, 0.34), (0.44, 0.42), (0.43, 0.445), (0.375, 0.44), (0.345, 0.38), (0.24, 0.3), (0, 0.27)], seg=64)
    kit.remesh(bowl, 0.014, 1)
    kit.noise_displace(bowl, 0.014, 0.1, 5)
    kit.cut(bowl, f.boulder((0.4, 0.47, 0.17), 0.09, seed=6))
    it.add(bowl, rock, 1.6)
    # a hand held out, again and again, round the outside
    hands = []
    for i in range(9):
        a = i / 9 * TAU
        at = lambda x, y, o=0.0: (math.sin(a + x) * (0.31 + (y - 0.24) * 0.95 + o), y, math.cos(a + x) * (0.31 + (y - 0.24) * 0.95 + o))
        hands += [limb(at(0, 0.265), at(0, 0.3), 0.034, 0.036, sq=0.5)] + [limb(at(d, 0.31), at(d * 1.5, 0.365 - abs(d) * 0.12), 0.011, 0.009, seg=6, rings=2) for d in (-0.09, -0.03, 0.03, 0.09)]
    it.add(kit.join(hands, 'hands'), paint('#5a3a28', 'stone', wash=0.5), 0.0)
    mound = kit.noise_displace(ball((0, 0.36, 0), 0.36, sq=(1, 0.26, 1)), 0.02, 0.05, 2)
    top = lambda x, z: 0.36 + 0.36 * 0.26 * math.sqrt(max(0.05, 1 - (x * x + z * z) / 0.36 ** 2))
    it.add(mound, paint('#7a5a2c', 'metal', rough=0.5, wash=1.0), 0.8)
    rnd = random.Random(7)

    def coins(n, d, seed):
        out = []
        for _ in range(n):
            a, q = rnd.uniform(0, TAU), math.sqrt(rnd.uniform(0, 1)) * 0.3
            x, z = math.cos(a) * q, math.sin(a) * q
            out.append(lathe([(0, -0.004), (0.046, -0.005), (0.046, 0.005), (0.036, 0.0035), (0, 0.0035)], c=(x, top(x, z) + d, z), rot=(z * 1.0 + rnd.uniform(-0.35, 0.35), 0, -x * 1.0 + rnd.uniform(-0.3, 0.3)), seg=14))
        return kit.join(out, 'coins')
    gold, silver_ = paint('gold', 'metal', rough=0.32, wash=1.0), paint('#a9aab0', 'metal', rough=0.36, wash=1.0)
    it.add(coins(38, 0.008, 1), gold, 2.2)
    it.add(coins(12, 0.02, 4), silver_, 1.6)
    rings_ = [ring((x, top(x, z) + 0.026, z), 0.027, 0.0065, rot=(PI / 2 - 0.3, t, 0.2), seg=18) for x, z, t in ((0.1, 0.17, 0.4), (-0.18, 0.08, 1.6), (0.02, -0.12, 2.5))]
    it.add(kit.join(rings_, 'rings'), gold, 0.8)
    it.add(kit.join([ball((0.1 + 0.0, top(0.1, 0.17) + 0.058, 0.17), 0.013, sub=2), ball((-0.18, top(-0.18, 0.08) + 0.058, 0.08), 0.013, sub=2)], 'stones'), paint('#8a1f2c', 'gem', emit=0.2), 0.3)
    petals = [sheet(lambda u, v: (x + math.cos(t) * (u - 0.5) * 0.05 * math.sin(max(0.12, v) * 2.9) - math.sin(t) * (v - 0.5) * 0.065, y + 0.018 * (2 * v - 1) ** 2, z + math.sin(t) * (u - 0.5) * 0.05 * math.sin(max(0.12, v) * 2.9) + math.cos(t) * (v - 0.5) * 0.065), 4, 5, 0.003) for x, y, z, t in [(q[0], top(q[0], q[1]) + 0.035, q[1], i * 1.7) for i, q in enumerate(((-0.05, 0.22), (0.22, 0.05), (-0.1, -0.05), (-0.26, 0.1)))] + [(0.3, 0.006, 0.3, 0.4), (-0.27, 0.006, 0.33, 1.9)]]
    it.add(kit.join(petals, 'petals'), paint('#8c3a48', 'cloth', wash=0.8, vary=0.2), 1.0)
    it.finish()


SAINT_CANDLES = ((-0.2, 0.17, 0.3, 0.09), (-0.09, 0.17, 0.33, 0.055), (0.17, 0.17, 0.31, 0.075), (0.27, 0.17, 0.24, 0.045))


@recipe('saint_statue')
def saint_statue():
    it = Piece('saint_statue', tris=3200, turn=(0, 0, 0.3))
    pale = paint('#b3aa96', 'stone', wash=1.0, edge=0.6, dirt=0.3)
    it.add(stone((0, 0.085, 0), (0.8, 0.17, 0.78), seed=1), pale, 0.6)
    it.add(stone((0, 0.21, -0.08), (0.44, 0.09, 0.42), seed=2), pale, 0.5)
    n = len(it.parts)
    y0 = 0.0
    it.add(kit.join(gown(y0, 0.54, foot=0.175, waist=0.105, folds=8), 'robe'), pale, 1.6)
    c = (0, 0.8, 0.045)
    # a mantle over the shoulders, falling at both sides
    man = [sheet(lambda u, v: (k * (0.075 + 0.085 * math.sin(min(1, v * 3) * PI / 2) + 0.03 * u + 0.05 * v), 0.71 - 0.6 * v + 0.0 * u, 0.09 - 0.2 * u + 0.012 * math.sin(u * 14 + v * 4) - 0.02 * v), 14, 24, 0.02) for k in (-1, 1)]
    man.append(sheet(lambda u, v: ((u - 0.5) * (0.22 + 0.2 * min(1, v * 3)), 0.72 - 0.6 * v, -0.1 - 0.02 * v + 0.014 * math.sin(u * 24)), 24, 20, 0.02))
    it.add(kit.join(man, 'mantle'), pale, 1.1)
    body = [limb((0, 0.47, 0), (0, 0.64, 0.005), 0.1, 0.115, sq=0.72), limb((0, 0.65, 0.005), (0, 0.75, 0.025), 0.045, 0.04), *face(c, 0.074)]
    body += [ball((0, 0.825, 0.02), 0.08), limb((0, 0.745, 0.09), (0, 0.66, 0.085), 0.042, 0.014)] + [limb((k * 0.068, 0.81, 0.0), (k * 0.075, 0.69, -0.01), 0.03, 0.024) for k in (-1, 1)]
    # the right hand blesses, the left holds a book
    body += arm(-1, (-0.115, 0.66, 0.0), (-0.2, 0.55, 0.08), (-0.215, 0.76, 0.14), 0.044)
    body += [limb((-0.215, 0.76, 0.14), (-0.21, 0.82, 0.145), 0.026, 0.024, sq=0.6)] + [limb((-0.22 + d, 0.82, 0.146), (-0.222 + d * 1.2, 0.885, 0.15), 0.011, 0.008, seg=7) for d in (0.0, 0.022)] + [limb((-0.19 + 0.0, 0.8, 0.15), (-0.2, 0.83, 0.175), 0.011, 0.009, seg=7), limb((-0.235, 0.8, 0.15), (-0.225, 0.83, 0.172), 0.01, 0.009, seg=7)]
    body += [limb((-0.2, 0.56, 0.09), (-0.2, 0.42, 0.06), 0.05, 0.02, sq=0.7)]
    body += arm(1, (0.115, 0.66, 0.0), (0.18, 0.5, 0.05), (0.07, 0.5, 0.16), 0.044)
    o = sockets(kit.fuse(body, 0.0065, 2), c, 0.074, 0.16)
    it.add(kit.noise_displace(o, 0.004, 0.03, 4), pale, 2.0)
    it.add(box((0.07, 0.555, 0.155), (0.11, 0.15, 0.035), rot=(-0.25, 0.15, 0), bevel=0.006), pale, 0.4)
    halo = [ring((0, 0.83, -0.05), 0.145, 0.011, rot=(PI / 2, 0, 0), seg=36)] + [limb((math.cos(a) * 0.095, 0.83 + math.sin(a) * 0.095, -0.05), (math.cos(a) * 0.14, 0.83 + math.sin(a) * 0.14, -0.05), 0.008, 0.008, seg=6, rings=2) for a in [i / 14 * TAU for i in range(14)]]
    it.add(kit.join(halo, 'halo'), paint('#b58b3c', 'metal', rough=0.4, wash=1.0), 1.0)
    for p in it.parts[n:]:
        kit.transform(p[0], at=(0, 0.25, -0.08))
    for x, y, z, h in SAINT_CANDLES:
        f.candle(it, (x, y, z), h, 0.021)
    it.add(kit.join([ball((x, 0.172, z), 0.045, sq=(1.2, 0.12, 0.9)) for x, y, z, h in SAINT_CANDLES], 'wax'), paint('#e2d6b8', 'skin', wash=0.4, edge=0.6, rough=0.45), 0.5)
    it.finish()


@recipe('faceless_idol')
def faceless_idol():
    it = Piece('faceless_idol', tris=2700, turn=(0, 0, 0.4))
    rock, worn = paint('#5f655c', 'stone', wash=1.0, dirt=0.4, vary=0.1), paint('#8f9284', 'stone', wash=0.3, edge=0.3, rough=0.28, grain=0.25)
    it.add(stone((0, 0.07, 0), (0.86, 0.14, 0.78), seed=1, rough=0.014), rock, 0.7)
    body = [ball((0, 0.36, -0.06), 0.25, sq=(1.05, 1.0, 0.85)), ball((0, 0.56, -0.07), 0.2, sq=(1.2, 0.75, 0.8))]
    for k in (-1, 1):
        body += [limb((k * 0.17, 0.24, 0.0), (k * 0.33, 0.25, 0.2), 0.12, 0.1), limb((k * 0.33, 0.23, 0.2), (k * 0.02, 0.19, 0.29), 0.09, 0.07), ball((-k * 0.1, 0.18, 0.3), 0.07, sq=(1.4, 0.8, 0.8))]
        body += [ball((k * 0.235, 0.6, -0.06), 0.1), limb((k * 0.25, 0.58, -0.05), (k * 0.33, 0.4, 0.06), 0.085, 0.07), limb((k * 0.33, 0.4, 0.06), (k * 0.09, 0.36, 0.22), 0.068, 0.055), ball((k * 0.055, 0.36, 0.23), 0.06, sq=(1.1, 0.8, 0.7))]
    o = kit.fuse(body, 0.014, 3)
    for k in (-1, 1):
        for j in range(3):
            kit.crease(o, (k * (0.03 + 0.028 * j), 0.4, 0.29), (k * (0.03 + 0.028 * j), 0.32, 0.29), 0.012, 0.01)
    kit.noise_displace(o, 0.014, 0.08, 4)
    it.add(o, rock, 1.8)
    collar = [ring((0, 0.665, -0.05), 0.135 + 0.035 * j, 0.018, sq=0.86, rot=(0.18, 0, 0), seg=32) for j in range(2)]
    it.add(kit.join(collar, 'collar'), rock, 0.9)
    # no face: only what a thousand hands have left of it
    head = ball((0, 0.86, -0.02), 0.165, sq=(0.88, 1.2, 0.92), sub=4)
    it.add(head, worn, 1.0)
    it.add(kit.join([lathe([(0.15, 0.93), (0.165, 0.99), (0.13, 1.05), (0.14, 1.07), (0.08, 1.1), (0, 1.11)], c=(0, 0, -0.05), seg=28)] + [limb((k * 0.145, 0.88, -0.05), (k * 0.155, 0.74, -0.045), 0.032, 0.022, sq=0.6) for k in (-1, 1)], 'cap'), rock, 0.9)
    f.moss(it, [((-0.24, 0.69, -0.1), 0.07), ((0.34, 0.145, -0.2), 0.08), ((-0.33, 0.145, 0.32), 0.06), ((0.28, 0.35, 0.17), 0.05)])
    petals = paint('#a8632a', 'cloth', vary=0.2)
    it.add(kit.join([ball((x, 0.155, z), 0.024, sq=(1.2, 0.5, 1), sub=2) for x, z in ((0.24, 0.34), (0.3, 0.32), (0.18, 0.36), (-0.2, 0.36))], 'flowers'), petals, 0.4)
    it.finish()


@recipe('bell_frame')
def bell_frame():
    it = Piece('bell_frame', tris=3200, turn=(0, 0, 0.4))
    wood, bronze = paint(OLD, 'wood', wash=0.95, dirt=0.35), paint('#8a6a38', 'metal', rough=0.42, wash=1.0, vary=0.14)
    frame = []
    for s in (-1, 1):
        frame += [box((s * 0.4, 0.035, 0), (0.1, 0.07, 0.8), bevel=0.014)]
        frame += [limb((s * 0.4, 0.06, k * 0.33), (s * 0.4, 1.0, k * 0.03), 0.038, 0.034, seg=8, rings=3) for k in (-1, 1)]
        frame += [box((s * 0.4, 0.42, 0), (0.05, 0.06, 0.46), bevel=0.01), limb((s * 0.38, 0.76, 0), (s * 0.18, 0.99, 0), 0.026, 0.026, seg=8, rings=2)]
    frame += [box((0, 1.03, 0), (0.94, 0.1, 0.12), rot=(0, 0, 0.015), bevel=0.016), box((0, 0.05, -0.3), (0.8, 0.06, 0.07), bevel=0.012)]
    it.add(kit.join(frame, 'frame'), wood, 1.5)
    it.add(kit.join([box((s * 0.4, 1.03, 0), (0.05, 0.115, 0.135), bevel=0.006) for s in (-1, 1)] + [ring((k * 0.05, 1.03, 0), 0.075, 0.013, rot=(0, 0, PI / 2), seg=20) for k in (-1, 1)], 'straps'), iron(), 0.7)
    prof = [(0, 0.0), (0.06, 0.0), (0.12, -0.03), (0.15, -0.09), (0.165, -0.2), (0.19, -0.3), (0.235, -0.385), (0.25, -0.42), (0.225, -0.425), (0.17, -0.3), (0.14, -0.12), (0, -0.06)]
    bell = kit.subdiv(lathe(prof, seg=48), 1)
    kit.cut(bell, plate([(0, -0.48), (0.03, -0.4), (0.0, -0.33), (0.014, -0.27), (0.004, -0.24), (-0.004, -0.27), (-0.02, -0.33), (0.004, -0.4), (-0.02, -0.48)], 0.3, at=(0.08, 0, 0.25)))  # its crack
    parts = [it.add(bell, bronze, 1.6), it.add(kit.join([ring((0, y, 0), r, 0.009, seg=40) for y, r in ((-0.11, 0.156), (-0.13, 0.158), (-0.32, 0.2), (-0.35, 0.215))], 'bands'), bronze, 0.0)]
    parts.append(it.add(kit.join([limb((math.cos(a) * 0.1, -0.2, 0), (math.cos(a) * 0.1, -0.2, 0.001), 0.0, 0.0) for a in ()] + [limb((0, -0.06, 0), (0.01, -0.4, 0.01), 0.012, 0.014, seg=8), ball((0.011, -0.42, 0.01), 0.04)], 'clapper'), iron(), 0.6))
    parts.append(it.add(kit.join([ring((0, 0.03, 0), 0.04, 0.018, rot=(PI / 2, 0, 0), seg=16)], 'crown'), bronze, 0.4))
    f.tilt(parts, rot=(0.05, 0, 0.0), at=(0, 0.945, 0))
    # the rope: short now, and out of reach
    hemp = paint('#a08a5c', 'cloth', wash=1.0)
    end = (0.032, 0.32, 0.02)
    strands = [rope([(0.011, 0.51, 0.01), (0.02, 0.42, 0.012), end], 0.014)]
    strands += [tube([end, add(end, (math.cos(a) * 0.018, -0.03, math.sin(a) * 0.018)), add(end, (math.cos(a) * 0.045, -0.055 - 0.02 * (i % 3), math.sin(a) * 0.045))], [0.007, 0.006, 0.002], seg=5) for i, a in enumerate([j / 7 * TAU for j in range(7)])]
    it.add(kit.join(strands, 'rope'), hemp, 0.8)
    it.add(kit.join([rope([(0.12, 0.014, 0.12), (0.2, 0.014, 0.02), (0.1, 0.014, -0.08), (-0.06, 0.014, -0.05), (-0.08, 0.014, 0.1), (0.05, 0.03, 0.14), (0.22, 0.03, 0.12), (0.26, 0.014, 0.24)], 0.015)], 'fallen'), hemp, 1.0)
    it.finish()


@recipe('font')
def font():
    it = Piece('font', tris=3400, turn=(0, 0, 0.3))
    rock = paint('#a39b8a', 'stone', wash=0.95, edge=0.7, dirt=0.35)
    turn8 = lambda o: kit.transform(o, rot=(0, PI / 8, 0))
    worn = lambda o, s: kit.noise_displace(kit.remesh(turn8(o), 0.013, 1), 0.008, 0.07, s)
    it.add(worn(lathe([(0, 0), (0.4, 0), (0.4, 0.09), (0.33, 0.1), (0.33, 0.17), (0, 0.17)], seg=8), 1), rock, 0.9)
    it.add(worn(lathe([(0, 0.15), (0.2, 0.15), (0.16, 0.22), (0.16, 0.42), (0.22, 0.5), (0, 0.5)], seg=8), 2), rock, 0.8)
    basin = lathe([(0, 0.46), (0.24, 0.46), (0.38, 0.55), (0.4, 0.58), (0.4, 0.78), (0.42, 0.8), (0.42, 0.84), (0.31, 0.84), (0.29, 0.7), (0, 0.66)], seg=8)
    it.add(worn(basin, 3), rock, 1.5)
    reliefs = []
    for i in range(8):  # a fish or a drop on each side
        a = i / 8 * TAU
        P = lambda x, y: (math.sin(a) * 0.375 + math.cos(a) * x, y, math.cos(a) * 0.375 - math.sin(a) * x)
        if i % 2:
            reliefs += [limb(P(0, 0.72), P(0, 0.655), 0.008, 0.032, sq=0.6)]
        else:
            reliefs += [limb(P(-0.055, 0.685), P(0.04, 0.685), 0.016, 0.03, sq=0.6), limb(P(-0.05, 0.685), P(-0.09, 0.715), 0.008, 0.014, seg=6), limb(P(-0.05, 0.685), P(-0.09, 0.655), 0.008, 0.014, seg=6)]
    it.add(kit.join(reliefs, 'reliefs'), rock, 0.5)
    it.add(turn8(lathe([(0, 0.785), (0.33, 0.785)], seg=8)), paint('#07090a', 'gem', rough=0.04, wash=0, edge=0), 0.4)
    # its lid, pushed half off
    wood, dark = paint(OAK, 'wood', wash=0.9), iron()
    shape = [(math.cos(PI / 8 + i * PI / 4) * 0.4, math.sin(PI / 8 + i * PI / 4) * 0.4) for i in range(8)]
    parts = [it.add(flat(planked(shape, 0.035, 5, seed=2, uneven=0.003), (0, 0, 0)), wood, 1.2)]
    parts.append(it.add(kit.join([box((0, 0.024, z), (0.66, 0.014, 0.045), bevel=0.004) for z in (-0.17, 0.17)] + [box((0.0, 0.018, 0), (0.05, 0.02, 0.0501 + 0.5), bevel=0.004)], 'straps'), dark, 0.6))
    parts.append(it.add(kit.join([ring((0, 0.065, 0), 0.042, 0.01, rot=(PI / 2, 0.4, 0), seg=18), ball((0, 0.03, 0), 0.02, sub=2)], 'ring'), dark, 0.5))
    f.tilt(parts, rot=(0.0, 0.3, -0.1), at=(0.2, 0.845, -0.1))
    drips = [(-0.12, 0.8, 0.52, 0.016), (-0.05, 0.8, 0.6, 0.013), (0.16, 0.8, 0.56, 0.014), (-0.19, 0.8, 0.62, 0.012)]
    paint_on(it, drips, paint('#14161a', 'gem', rough=0.2, edge=0.2))
    it.finish()


@recipe('organ')
def organ():
    it = Piece('organ', tris=4300, turn=(0, 0, 0.3))
    wood, bone, old = paint(BLACKWOOD, 'wood', edge=0.8, dirt=0.3), paint(BONE, 'bone', wash=1.0), paint('#b5a47c', 'bone', wash=1.0)
    z0 = -0.24
    it.add(box((0, 0.26, z0), (1.6, 0.5, 0.36), bevel=0.02), wood, 0.8)
    it.add(kit.join([box((x, 0.27, z0 + 0.182), (0.34, 0.36, 0.02), bevel=0.008) for x in (-0.58, 0.58)] + [box((0, 0.53, z0), (1.72, 0.05, 0.44), bevel=0.012), box((0, 0.04, z0), (1.72, 0.08, 0.44), bevel=0.012)] + [box((k * 0.79, 0.66, z0 + 0.02), (0.07, 0.3, 0.3), bevel=0.014) for k in (-1, 1)] + [box((0, 0.4, z0 + 0.27), (0.76, 0.04, 0.24), bevel=0.008)] + [limb((k * 0.35, 0.02, z0 + 0.36), (k * 0.35, 0.4, z0 + 0.36), 0.025, 0.03, seg=8) for k in (-1, 1)], 'case'), wood, 1.5)
    # pipes: long bones, hollow, the tallest at the sides
    pipes, lips, mouths = [], [], []
    n = 15
    for i in range(n):
        t = abs(i - (n - 1) / 2) / ((n - 1) / 2)
        x = -0.68 + 1.36 * i / (n - 1)
        h = 0.36 + 0.34 * t ** 1.3 + 0.025 * math.sin(i * 5)
        r = 0.03 + 0.012 * t
        y, z = 0.55, z0 + 0.03 + 0.05 * (1 - t)
        shaft = lathe([(0, 0), (r * 0.5, 0), (r * 0.7, 0.04), (r, 0.09), (r * 0.84, 0.16), (r * 0.78, h * 0.6), (r * 0.95, h * 0.88), (r * 1.3, h * 0.97), (r * 1.2, h), (r * 0.8, h + 0.004), (r * 0.62, h - 0.05), (0, h - 0.06)], seg=14)
        kit.deform(shaft, lambda p: (p[0] * (1 + 0.18 * kit.smoothstep(h * 0.8, h, p[1])), p[1], p[2]))
        pipes.append(kit.transform(shaft, rot=(0, 0, 0.012 * math.sin(i * 3)), at=(x, y, z)))
        mouths.append(ball((x, y + 0.115, z + r * 0.8), r * 0.55, sq=(1, 0.8, 0.5), sub=2))
        mouths.append(lathe([(0, 0), (r * 0.85, 0)], c=(x, y + h - 0.02, z), seg=10))
    it.add(kit.join(pipes[::2], 'pipes'), bone, 2.0)
    it.add(kit.join(pipes[1::2], 'pipes'), old, 1.9)
    it.add(kit.join(mouths, 'mouths'), black(), 0.0)
    it.add(kit.join([limb((-0.76, 0.76, z0 + 0.085), (0.76, 0.76, z0 + 0.085), 0.016, 0.016, seg=8), limb((-0.76, 0.78, z0 - 0.02), (0.76, 0.78, z0 - 0.02), 0.016, 0.016, seg=8)], 'rail'), wood, 0.7)
    # two rows of teeth for keys, some gone
    keys = [box((-0.33 + i * 0.044, 0.44, z0 + 0.33), (0.038, 0.03, 0.12), rot=(0.05 * (i in (4, 11)), 0, 0), bevel=0.008) for i in range(16) if i not in (6, 13)]
    keys += [box((-0.33 + i * 0.044, 0.475, z0 + 0.24), (0.038, 0.03, 0.09), bevel=0.008) for i in range(16) if i not in (2,)]
    it.add(kit.join(keys, 'keys'), bone, 1.3)
    it.add(kit.join([box((0, 0.425, z0 + 0.3), (0.72, 0.02, 0.2)), box((0, 0.455, z0 + 0.235), (0.72, 0.03, 0.09))], 'bed'), black(), 0.3)
    skulls(it, [((k * 0.79, 0.87, z0 + 0.04), (0.1, -k * 0.15, 0), 1) for k in (-1, 1)], 0.075, detail=1.3)
    it.add(kit.join([box((x, 0.03, z0 + 0.3), (0.07, 0.02, 0.18), rot=(0.18, 0, 0), bevel=0.005) for x in (-0.16, -0.05, 0.06, 0.17)], 'pedals'), wood, 0.6)
    # the stool
    it.add(kit.join([box((0.02, 0.25, 0.33), (0.4, 0.035, 0.17), rot=(0, 0.12, 0), bevel=0.008)] + [limb((0.02 + sx * 0.17, 0.0, 0.33 + sz * 0.05), (0.02 + sx * 0.14, 0.25, 0.33 + sz * 0.04), 0.017, 0.017, seg=7, rings=2) for sx in (-1, 1) for sz in (-1, 1)], 'stool'), wood, 0.9)
    it.finish()


@recipe('stained_screen')
def stained_screen():
    it = Piece('stained_screen', tris=2600, turn=(0, 0, 0.25))
    it.VIEW = (0.0, -1.0, 0.3)
    wood, lead = paint(BLACKWOOD, 'wood', edge=0.7, dirt=0.3), paint('#191a1d', 'metal', rough=0.6, metal=0.4, wash=0.2, edge=0.3)
    W, y0, y1 = 0.8, 0.14, 0.86
    arch = lambda k=0.0: [(-W + k, y0 + k)] + [(W - k, y0 + k)] + [(math.cos(i / 24 * PI) * (W - k), y1 + math.sin(i / 24 * PI) * (0.36 - k)) for i in range(25)]
    it.add(plate(arch(), 0.03), lead, 1.0, uv=2.6)
    groups = {}
    INK = {'n': '#1f3a78', 'b': '#2f5fa8', 'v': '#4a2f7a', 'g': '#2f7a5c', 'r': '#a8281f', 'd': '#6e1a24', 'y': '#e0a02c', 'w': '#e6d8b0', 'o': '#c8641f'}

    def pane(poly, c, layer=0, gap=0.007):
        cx, cy = sum(p[0] for p in poly) / len(poly), sum(p[1] for p in poly) / len(poly)
        inner = []
        for x, y in poly:
            d = math.hypot(x - cx, y - cy) or 1
            inner.append((x - (x - cx) / d * gap, y - (y - cy) / d * gap))
        groups.setdefault(c, []).append(plate(inner, 0.034 + layer * 0.012))
        if layer:
            out = [(x + (x - cx) / (math.hypot(x - cx, y - cy) or 1) * 0.003, y + (y - cy) / (math.hypot(x - cx, y - cy) or 1) * 0.003) for x, y in poly]
            groups.setdefault('lead', []).append(plate(out, 0.034 + layer * 0.012 - 0.004))
    # the sky: slanting panes, paler towards the middle
    rnd = random.Random(5)
    nx, ny = 12, 9
    grid = {}
    top = y1 + 0.36
    for i in range(nx + 1):
        for j in range(ny + 1):
            x, y = -W + 0.03 + (2 * W - 0.06) * i / nx, y0 + 0.03 + (top - y0 - 0.06) * j / ny
            if 0 < i < nx:
                x += rnd.uniform(-0.035, 0.035)
            if 0 < j < ny:
                y += rnd.uniform(-0.025, 0.025) + 0.035 * (-1) ** i
            grid[i, j] = (x, y)
    inside = lambda p: p[1] <= y1 or (p[0] / (W - 0.025)) ** 2 + ((p[1] - y1) / 0.335) ** 2 <= 1
    for i in range(nx):
        for j in range(ny):
            q = [grid[i, j], grid[i + 1, j], grid[i + 1, j + 1], grid[i, j + 1]]
            for _ in range(12):  # drawn in to fit the arch
                q = [p if inside(p) else (p[0] * 0.965, y1 + (p[1] - y1) * 0.93) for p in q]
            area = abs(sum(a[0] * b[1] - b[0] * a[1] for a, b in zip(q, q[1:] + q[:1]))) / 2
            if area < 0.0012:
                continue
            m = math.hypot((i + 0.5) / nx - 0.5, (j + 0.5) / ny - 0.6)
            if (i, j) in ((10, 1), (11, 1), (1, 6)):
                continue  # panes lost
            pane(q, 'g' if j == 0 else rnd.choice('nnbv' if m > 0.3 else 'bbnv'))
    # the figure: wings, robe, halo; where the face was, a hole
    for s in (-1, 1):
        for k in range(6):
            t = k / 5
            root = (s * 0.1, 0.8 - 0.05 * k)
            a = 1.15 - 1.75 * t
            L = 0.56 - 0.12 * t
            tip = (root[0] + s * math.cos(a) * L, root[1] + math.sin(a) * L * 0.75 + 0.02)
            nrm = (-math.sin(a) * s * 0.055, math.cos(a) * 0.055)
            mid = kit.lerp((*root, 0), (*tip, 0), 0.68)
            pane([root, (mid[0] - nrm[0], mid[1] - nrm[1]), tip, (mid[0] + nrm[0], mid[1] + nrm[1])], 'w' if k % 2 else 'y', 1)
    for k in range(3):
        x0, x1, b0, b1 = [(-0.12, -0.035, -0.23, -0.07), (-0.035, 0.035, -0.07, 0.08), (0.035, 0.12, 0.08, 0.24)][k]
        pane([(b0, 0.19), (b1, 0.19), ((x1 + b1) / 2, 0.45), ((x0 + b0) / 2, 0.45)], 'rdr'[k], 2)
        pane([((x0 + b0) / 2, 0.45), ((x1 + b1) / 2, 0.45), (x1, 0.77), (x0, 0.77)], 'dod'[k], 2)
    c = (0, 0.9)
    for i in range(10):
        a, b = i / 10 * TAU, (i + 1) / 10 * TAU
        pane([(c[0] + math.cos(q) * r, c[1] + math.sin(q) * r) for q, r in ((a, 0.088), (b, 0.088), (b, 0.165), (a, 0.165))], 'y' if i % 2 else 'o', 2, 0.005)
    hole = plate([(math.cos(i / 9 * TAU) * (0.085 + 0.012 * (i % 2)), c[1] + math.sin(i / 9 * TAU) * (0.1 + 0.012 * (i % 3))) for i in range(9)], 0.061)
    it.add(hole, black(), 0.0)
    it.add(kit.join([plate([(0, 0), (0.035, 0.008), (0.012, 0.06)], 0.063, at=(math.cos(a) * 0.085, c[1] + math.sin(a) * 0.1, 0), rot=(0, 0, a + PI / 2 - 0.3)) for a in (0.4, 2.3, 4.4)], 'shards'), paint(INK['w'], 'glow', emit=0.3), 0.0)
    it.add(kit.join(groups.pop('lead'), 'leads'), lead, 0.0)
    for k, o in groups.items():
        it.add(kit.join(o, 'panes'), paint(INK[k], 'glow', emit=0.55, vary=0.16, wash=0.1), 0.0)
    # its frame, on two feet
    rim_ = tube([(p[0], p[1], 0) for p in arch(-0.012)[1:]] + [(-W - 0.012, y0, 0)], 0.036, seg=8, samples=2)
    it.add(kit.join([rim_, box((0, y0 - 0.02, 0), (2 * W + 0.14, 0.09, 0.09), bevel=0.014)] + [box((s * 0.6, 0.05, 0), (0.1, 0.1, 0.6), bevel=0.02) for s in (-1, 1)] + [limb((s * 0.6, 0.08, k * 0.24), (s * 0.6, 0.2, k * 0.04), 0.028, 0.028, seg=8, rings=2) for s in (-1, 1) for k in (-1, 1)] + [ball((0, 1.27, 0), 0.05)], 'frame'), wood, 1.6)
    it.finish()


@recipe('reliquary_stand')
def reliquary_stand():
    it = Piece('reliquary_stand', tris=3000, turn=(0, 0, 0.4), ghost_share=0.06)
    rock, gilt = paint('#8f8a80', 'stone', wash=0.95, dirt=0.3), paint('#a27e3a', 'metal', rough=0.38, wash=1.0)
    it.add(stone((0, 0.05, 0), (0.6, 0.1, 0.6), seed=2), rock, 0.6)
    pillar = lathe([(0, 0.1), (0.21, 0.1), (0.2, 0.15), (0.14, 0.18), (0.125, 0.4), (0.13, 0.5), (0.2, 0.55), (0.22, 0.6), (0, 0.6)], seg=64)
    kit.subdiv(pillar, 1)
    kit.deform(pillar, lambda p: (lambda k: (p[0] * k, p[1], p[2] * k))(1 - 0.07 * (0.19 < p[1] < 0.52) * max(0, math.cos(math.atan2(p[2], p[0]) * 14))))
    it.add(pillar, rock, 1.1)
    w, y0, y1 = 0.24, 0.66, 1.0
    frame = [box((0, 0.63, 0), (w * 2 + 0.07, 0.055, w * 2 + 0.07), bevel=0.012)]
    frame += [limb((sx * w, y0, sz * w), (sx * w, y1, sz * w), 0.013, 0.013, seg=8, rings=2) for sx in (-1, 1) for sz in (-1, 1)]
    frame += [limb((sx * w, y1, -w), (sx * w, y1, w), 0.014, 0.014, seg=8, rings=2) for sx in (-1, 1)] + [limb((-w, y1, sz * w), (w, y1, sz * w), 0.014, 0.014, seg=8, rings=2) for sz in (-1, 1)]
    frame += [tube([(sx * w, y1, sz * w), (sx * w * 0.6, y1 + 0.1, sz * w * 0.6), (0, y1 + 0.13, 0)], 0.011, seg=7) for sx in (-1, 1) for sz in (-1, 1)] + [ball((0, y1 + 0.15, 0), 0.034), spike((0, y1 + 0.17, 0), (0, 1, 0), 0.07, 0.014)]
    it.add(kit.join(frame, 'frame'), gilt, 1.8)
    it.ghost(box((0, (y0 + y1) / 2, 0), (w * 2 - 0.01, y1 - y0, w * 2 - 0.01)), '#9fb4bc', top='#e6f0f0', alpha=0.1, rough=0.05, flat=True)
    # the velvet, and the place where it lay
    velvet = kit.subdiv(box((0, 0.715, 0), (0.43, 0.13, 0.43), bevel=0.05), 1)
    kit.remesh(velvet, 0.011, 1)
    for i in range(20):  # a crown's ring, and the mark of the cloth it was wrapped in
        a = i / 20 * TAU
        kit.inflate(velvet, (math.cos(a) * 0.11, 0.78, math.sin(a) * 0.11), 0.045, -0.02)
    kit.noise_displace(velvet, 0.004, 0.05, 2)
    it.add(velvet, paint('#a3243a', 'cloth', wash=0.7, edge=0.6, grain=0.3), 1.8)
    it.add(ring((0, 0.7645, 0), 0.11, 0.012, seg=32, flat=0.5), paint('#4a0e1a', 'cloth', wash=0.5, edge=0), 0.0)
    it.add(kit.join([ball((sx * 0.2, 0.7, sz * 0.2), 0.022, sub=2) for sx in (-1, 1) for sz in (-1, 1)], 'tassels'), gilt, 0.4)
    it.add(box((0, 0.63, w + 0.036), (0.2, 0.034, 0.008), bevel=0.002), paint('#d8c08a', 'metal'), 0.3)
    it.finish()


@recipe('effigy')
def effigy():
    it = Piece('effigy', tris=2250, turn=(0, 0, 0.35))
    wick_, wood, hay = paint('#a87c44', 'wood', wash=0.8, edge=0.6, grain=0.1), paint(OLD, 'wood', dirt=0.3), paint('#c2a458', 'cloth', wash=1.0, vary=0.14)
    it.add(kit.join([limb((0, 0.0, -0.1), (0.01, 1.26, -0.1), 0.034, 0.026, seg=9), limb((-0.4, 0.9, -0.09), (0.4, 0.92, -0.09), 0.021, 0.018, seg=8)], 'stake'), wood, 0.8)
    rnd = random.Random(8)
    # limbs of woven withies: a full shape, and the weave laid on it
    body = [((0, 0.5, 0), (0, 0.86, 0), 0.1, 0.135, 0.02), ((-0.14, 0.86, 0), (-0.4, 0.94, 0.0), 0.05, 0.036, 0), ((0.14, 0.86, 0), (0.4, 0.96, 0.0), 0.05, 0.036, 0), ((-0.055, 0.5, 0), (-0.11, 0.17, 0.02), 0.068, 0.045, 0), ((0.055, 0.5, 0), (0.12, 0.17, 0.02), 0.068, 0.045, 0)]
    shapes, weave = [], []
    for a, b, r0, r1, bul in body:
        shapes.append(limb(a, b, r0, r1, bulge=bul, at=0.8, seg=14, rings=8))
    shapes.append(ball((0, 1.05, 0.01), 0.1, sq=(0.92, 1.12, 0.95)))
    for a, b, r0, r1, bul in body + [((0, 0.96, 0.01), (0, 1.15, 0.01), 0.07, 0.05, 0.035)]:
        A, B = kit.V(a), kit.V(b)
        u, v = kit._frame(B - A)
        L = (B - A).length
        n = max(5, int(L / 0.042))
        for i in range(n):
            t = (i + 0.5) / n
            r = r0 + (r1 - r0) * t + bul * math.exp(-((t - 0.8) / 0.28) ** 2) + (0.011 if i % 2 else 0.006)
            weave.append(tube([kit.F(A.lerp(B, t) + u * (math.cos(q) * r * (1 + 0.04 * math.sin(q * 5 + i * PI))) + v * (math.sin(q) * r * (1 + 0.04 * math.sin(q * 5 + i * PI)))) for q in [j / 16 * TAU for j in range(17)]], 0.0145, seg=5, samples=1))
    it.add(kit.join(shapes, 'body'), paint('#5a3c20', 'wood', wash=1.0), 0.9)
    it.add(kit.join(weave, 'weave'), wick_, 2.4)
    # straw bursts from every end

    def tuft(c, d, n, L, spread, r=0.0115):
        out = []
        for _ in range(n):
            e = kit.norm(add(d, (rnd.gauss(0, spread), rnd.gauss(0, spread), rnd.gauss(0, spread))))
            l = L * rnd.uniform(0.7, 1.2)
            out.append(tube([c, add(c, mul(e, l * 0.5)), add(add(c, mul(e, l)), (0, -0.012, 0))], [r, r * 0.8, r * 0.3], seg=4, samples=1))
        return out
    hay_ = tuft((-0.41, 0.945, 0), (-1, -0.1, 0.1), 8, 0.09, 0.4) + tuft((0.41, 0.965, 0), (1, -0.1, 0.1), 8, 0.09, 0.4) + tuft((-0.115, 0.15, 0.02), (-0.2, -1, 0.3), 6, 0.09, 0.4) + tuft((0.125, 0.15, 0.02), (0.2, -1, 0.3), 6, 0.09, 0.4) + tuft((0, 0.92, 0.05), (0, -0.4, 0.8), 13, 0.15, 0.7) + tuft((0, 1.14, 0), (0, 1, 0), 12, 0.14, 0.5)
    it.add(kit.join(hay_, 'straw'), hay, 2.0)
    it.add(kit.join([ball((k * 0.036, 1.06, 0.1), 0.02, sq=(1, 1, 0.6), sub=2) for k in (-1, 1)] + [limb((-0.04, 0.995, 0.098), (0.04, 0.99, 0.098), 0.009, 0.009, seg=6)], 'eyes'), black(), 0.4)
    ropes = [loop((0, 0.62, -0.045), 0.27, 0.035, 0.013)] + [ring((0, y, -0.02), r, 0.014, sq=1.05, rot=(0.06, 0, t), seg=22) for y, t, r in ((0.6, 0.1, 0.133), (0.63, -0.05, 0.137), (0.78, 0.12, 0.155))] + [ring((k * 0.3, 0.91, -0.04), 0.064, 0.01, rot=(0, 0, PI / 2), seg=14) for k in (-1, 1)]
    kit.delete(ropes.pop(0))
    it.add(kit.join(ropes, 'ropes'), paint('#c9b684', 'cloth', wash=1.0), 0.9)
    # the faggots, stacked and waiting
    sticks = []
    for i in range(16):
        a = i / 16 * TAU + rnd.uniform(-0.1, 0.1)
        R = rnd.uniform(0.34, 0.43)
        sticks.append(limb((math.cos(a) * R, 0.02, math.sin(a) * R), (math.cos(a + 0.35) * 0.1, rnd.uniform(0.17, 0.3), math.sin(a + 0.35) * 0.1), rnd.uniform(0.02, 0.029), 0.014, seg=6, rings=3))
    it.add(kit.noise_displace(kit.join(sticks, 'sticks'), 0.008, 0.04, 2), paint('#4c3a2a', 'wood', wash=1.0, edge=0.8), 1.7)
    it.finish()


# ---------------------------------------------------------------- cells


def hay():
    return paint('#a08a4e', 'cloth', wash=0.9, vary=0.14)


def scatter(n, sx, sz, y, seed=1):
    rnd = random.Random(seed)
    return [(rnd.uniform(-1, 1) * sx, y + rnd.uniform(0, 0.012), rnd.uniform(-1, 1) * sz) for _ in range(n)]


@recipe('cage_broken')
def cage_broken():
    it = Piece('cage_broken', tris=3500, turn=(0, 0, 0.35))
    rust, bright = rusty(), paint('#8a7a70', 'metal', rough=0.5)
    R = 0.34
    it.add(lathe([(0, 0.02), (R + 0.03, 0.02), (R + 0.035, 0.05), (R + 0.02, 0.075), (0, 0.07)], seg=36), rust, 0.8)
    bars, ends, tips = [], [], []
    n = 14
    for i in range(n):
        a = i / n * TAU + 0.11
        c, s = math.cos(a), math.sin(a)
        d = abs(math.remainder(a - 1.35, TAU)) / 0.95  # how far from the burst
        P = lambda r, y, t=0.0: (math.cos(a + t) * r, y, math.sin(a + t) * r)
        if d > 1.05:
            bars.append(tube([P(R, 0.05), P(R, 0.4), P(R, 0.78), P(R * 0.8, 0.95), P(0.05, 1.05)], 0.0135, seg=7, samples=3))
            continue
        # torn in the middle, each half thrown out
        k = 1 - 0.45 * d
        side = math.copysign(0.22 * d, math.remainder(a - 1.35, TAU))
        low = [P(R, 0.05), P(R + 0.03 * k, 0.2, side * 0.4), P(min(0.47, R + 0.11 * k), 0.36 + 0.03 * (i % 2), side), P(min(0.5, R + 0.17 * k), 0.4 + 0.05 * (i % 3) - 0.12 * k, side * 1.5)]
        high = [P(0.05, 1.05), P(R * 0.8, 0.97), P(R + 0.05 * k, 0.84, side * 0.5), P(min(0.5, R + 0.16 * k), 0.74 - 0.03 * (i % 2), side), P(min(0.52, R + 0.19 * k), 0.75 + 0.12 * k, side * 1.4)]
        for path in (low, high):
            bars.append(tube(path, 0.0135, seg=7, samples=4))
            tips.append(ball(path[-1], 0.0145, sub=2))
            ends.append(path[-1])
    it.add(kit.join(bars, 'bars'), rust, 2.7)
    it.add(kit.join(tips, 'tips'), bright, 0.3)
    arc = lambda y, a0, a1, bend: tube([(math.cos(a) * (R + b), y + b * bend, math.sin(a) * (R + b)) for a, b in [(a0 + (a1 - a0) * i / 24, 0.12 * max(0, 1 - i / 3) + 0.12 * max(0, (i - 21) / 3)) for i in range(25)]], 0.015, seg=7, samples=1)
    it.add(kit.join([arc(0.36, 2.15, TAU + 0.5, -0.5), arc(0.78, 2.05, TAU + 0.62, 0.5), lathe([(0, 1.02), (0.07, 1.03), (0.06, 1.07), (0, 1.08)], seg=16), ring((0, 1.115, 0), 0.036, 0.01, rot=(PI / 2, 0, 0), seg=16)], 'rings'), rust, 1.4)
    # fur, where it squeezed through
    rnd = random.Random(4)
    tufts = []
    for e in ends[::1]:
        if rnd.random() < 0.75:
            for _ in range(7):
                q = add(e, (rnd.uniform(-0.03, 0.03), -rnd.uniform(0.05, 0.11), rnd.uniform(-0.03, 0.03)))
                tufts.append(tube([add(e, (0, 0.008, 0)), add(kit.lerp(e, q, 0.5), (rnd.uniform(-0.012, 0.012), 0.01, rnd.uniform(-0.012, 0.012))), q], [0.009, 0.007, 0.001], seg=5, samples=2))
    it.add(kit.join(tufts, 'fur'), paint('#6a5236', 'fur', wash=0.9), 1.5)
    it.add(straw(scatter(34, 0.22, 0.22, 0.078, 3)), hay(), 0.8)
    # its ring bolt and a chain that ends in nothing
    it.add(kit.join([ring((-0.05, 0.1, -0.05), 0.035, 0.009, rot=(PI / 2, 0.5, 0), seg=14), chain([(-0.04, 0.09, -0.04), (0.06, 0.088, 0.06), (0.1, 0.088, 0.2), (0.02, 0.09, 0.27)], 0.055, 0.038, 0.008)], 'chain'), rust, 1.0)
    it.finish()


@recipe('cage_beast')
def cage_beast():
    it = Piece('cage_beast', tris=4200, turn=(0, 0, 0.35))
    rust, wood = rusty(), paint(OLD, 'wood', wash=1.0, dirt=0.4)
    X, Z, y0, y1 = 0.86, 0.39, 0.1, 0.62
    it.add(f.boards((0, 0.065, 0), (1.8, 0.06, 0.84), 5, along='x', across='z', seed=3), wood, 1.0)
    it.add(kit.join([box((x, 0.02, 0), (0.12, 0.04, 0.84), bevel=0.008) for x in (-0.7, 0, 0.7)], 'skids'), wood, 0.5)
    bars = []
    nx, nz = 13, 6
    for i in range(nx + 1):
        x = -X + 2 * X * i / nx
        for s in (-1, 1):
            if s == 1 and i in (9, 10, 11):
                continue  # the hatch
            b = 0.07 * math.exp(-((i - 4.5) / 1.2) ** 2) * (1 if i < 4.5 else -1) if s == 1 else 0  # two bars forced apart
            bars.append(tube([(x, y0, s * Z), (x - b, (y0 + y1) / 2, s * Z + abs(b) * 0.5), (x, y1, s * Z)], 0.0145, seg=7, samples=4))
        if i % 2 == 0:
            bars.append(tube([(x, y1, -Z), (x, y1 + 0.06, 0), (x, y1, Z)], 0.0145, seg=7, samples=4))
    for j in range(1, nz):
        bars += [limb((s * X, y0, -Z + 2 * Z * j / nz), (s * X, y1, -Z + 2 * Z * j / nz), 0.0145, 0.0145, seg=7, rings=2) for s in (-1, 1)]
    it.add(kit.join(bars, 'bars'), rust, 2.6)
    it.add(kit.join([box((0, y, s * Z), (2 * X + 0.05, 0.035, 0.03), bevel=0.006) for y in (y0 + 0.01, y1) for s in (-1, 1)] + [box((s * X, y, 0), (0.03, 0.035, 2 * Z), bevel=0.006) for y in (y0 + 0.01, y1) for s in (-1, 1)] + [box((sx * X, (y0 + y1) / 2, sz * Z), (0.045, y1 - y0, 0.045), bevel=0.008) for sx in (-1, 1) for sz in (-1, 1)] + [tube([(-X, y1 + 0.0, 0), (-X * 0.95, y1 + 0.055, 0), (X * 0.95, y1 + 0.055, 0), (X, y1, 0)], 0.014, seg=7, samples=4)], 'rails'), rust, 1.6)
    # the hatch, lifted in its slides
    x0, x1 = -X + 2 * X * 8.55 / nx, -X + 2 * X * 11.45 / nx
    hatch = [limb((x0 + (x1 - x0) * i / 4, 0.16, Z + 0.03), (x0 + (x1 - x0) * i / 4, 0.64, Z + 0.03), 0.012, 0.012, seg=7, rings=2) for i in range(5)] + [box(((x0 + x1) / 2, y, Z + 0.03), (x1 - x0 + 0.03, 0.035, 0.03), bevel=0.006) for y in (0.16, 0.4, 0.64)]
    hatch += [box((x, 0.42, Z + 0.02), (0.03, 0.68, 0.05), bevel=0.006) for x in (x0 - 0.03, x1 + 0.03)]
    it.add(kit.join(hatch, 'hatch'), iron(), 1.2)
    it.add(kit.noise_displace(kit.fuse([ball((-0.42, 0.09, -0.1), 0.34, sq=(1.1, 0.2, 0.7)), ball((0.1, 0.09, -0.14), 0.25, sq=(1.2, 0.14, 0.7))], 0.016, 1), 0.03, 0.03, 2), hay(), 0.9)
    it.add(straw(scatter(60, 0.75, 0.33, 0.105, 5) + [(0.62, 0.012, 0.44), (0.7, 0.012, 0.42), (0.5, 0.012, 0.44)], 0.07, 0.005), hay(), 1.1)
    # scratches in the boards and in the straw
    marks = [limb((x + j * 0.035, 0.0975, z), (x + j * 0.035 + 0.07, 0.0975, z + 0.17), 0.006, 0.003, seg=5) for x, z in ((0.25, 0.12), (-0.12, 0.18), (0.55, -0.1)) for j in range(4)]
    it.add(kit.join(marks, 'marks'), paint('#c0a47c', 'wood', wash=0.3), 0.0)
    bone = paint(BONE, 'bone', wash=1.0)
    it.add(kit.join([f.bone((-0.3, 0.17, 0.12), (0.02, 0.125, 0.22), 0.032), f.bone((0.28, 0.12, -0.05), (0.5, 0.125, 0.14), 0.028), f.bone((-0.62, 0.15, 0.16), (-0.45, 0.17, -0.02), 0.026), f.bone((0.35, 0.02, 0.44), (0.12, 0.025, 0.445), 0.022)], 'bones'), bone, 1.3)
    ribs = kit.transform(f.ribcage((0, 0, 0), 0.1, 0.24, n=5), rot=(-1.3, 0.6, 0), at=(-0.45, 0.2, 0.05))
    it.add(ribs, bone, 0.9)
    f.skull(it, (0.12, 0.165, 0.06), 0.068, rot=(-0.2, 0.7, 0.5))
    it.finish()


@recipe('stocks')
def stocks():
    it = Piece('stocks', tris=2800, turn=(0, 0, 0.4))
    wood, smooth = paint(OLD, 'wood', wash=1.0, dirt=0.4), paint('#a07a4c', 'wood', wash=0.5, edge=0.4, rough=0.4)
    it.add(kit.join([box((s * 0.4, 0.42, 0), (0.1, 0.84, 0.12), bevel=0.014) for s in (-1, 1)] + [box((s * 0.4, 0.035, 0), (0.12, 0.07, 0.72), bevel=0.014) for s in (-1, 1)] + [limb((s * 0.4, 0.06, k * 0.28), (s * 0.4, 0.34, k * 0.04), 0.03, 0.028, seg=8, rings=2) for s in (-1, 1) for k in (-1, 1)] + [box((0, 0.045, 0), (0.78, 0.06, 0.09), bevel=0.012)], 'frame'), wood, 1.2)
    holes = ((-0.235, 0.05), (0.0, 0.095), (0.235, 0.05))
    y = 0.68

    def board(up):
        o = box((0, y + (0.088 if up else -0.088), 0.0), (0.7 if not up else 0.72, 0.172, 0.075), bevel=0.01)
        for x, r in holes:
            kit.cut(o, lathe([(0, -0.2), (r, -0.2), (r, 0.2), (0, 0.2)], c=(x, y + 0.0007, 0), rot=(PI / 2, 0, 0), seg=28))
        rims = []
        for x, r in holes:  # rubbed bright round every hole
            a0, a1 = (0.06, PI - 0.06) if up else (PI + 0.06, TAU - 0.06)
            rims += [tube([(x + math.cos(q) * r, y + math.sin(q) * r, z) for q in [a0 + (a1 - a0) * i / 14 for i in range(15)]], 0.015, seg=7, samples=1) for z in (-0.034, 0.034)]
        return [o, kit.join(rims, 'rims')]
    low = board(False)
    top = board(True)
    for o in top:  # the upper half stands open on its hinge
        kit.transform(o, rot=(0, 0, 0.3), pivot=(-0.36, y, 0))
    it.add(kit.join([low[0], top[0]], 'boards'), wood, 1.7)
    it.add(kit.join([low[1], top[1]], 'rims'), smooth, 1.0)
    metal = iron()
    it.add(kit.join([box((-0.33, y - 0.05, 0.043), (0.045, 0.13, 0.014), bevel=0.004), limb((-0.355, y, -0.05), (-0.355, y, 0.055), 0.018, 0.018, seg=10), kit.transform(box((-0.29, y + 0.06, 0.043), (0.15, 0.045, 0.014), bevel=0.004), rot=(0, 0, 0.3), pivot=(-0.36, y, 0)), box((0.335, y - 0.06, 0.045), (0.05, 0.13, 0.016), bevel=0.004), ring((0.335, y + 0.02, 0.05), 0.024, 0.007, rot=(PI / 2, 0, 0), seg=14)], 'hinge'), metal, 0.8)
    it.add(kit.join([chain([(0.36, 0.6, 0.05), (0.385, 0.45, 0.08), (0.37, 0.33, 0.075)], 0.05, 0.034, 0.007), box((0.368, 0.28, 0.08), (0.075, 0.085, 0.035), bevel=0.01), tube([(0.347, 0.315, 0.08), (0.347, 0.35, 0.08), (0.389, 0.35, 0.08), (0.389, 0.315, 0.08)], 0.008, seg=6)], 'lock'), metal, 1.0)
    # what the crowd threw
    it.add(kit.join([kit.noise_displace(ball((x, r * 0.75, z), r, sq=(1.1, 0.8, 1)), r * 0.3, r, i) for i, (x, z, r) in enumerate(((0.15, 0.25, 0.045), (-0.2, 0.33, 0.035), (0.02, 0.38, 0.03)))], 'cabbages'), paint('#6d7a3a', 'cloth', wash=1.0, vary=0.2), 0.7)
    it.finish()


@recipe('rack')
def rack():
    it = Piece('rack', tris=3400, turn=(0, 0, 0.35))
    wood, stained, hemp = paint('#5a4030', 'wood', wash=1.0, dirt=0.3), paint('#3f2620', 'wood', wash=1.0, rough=0.5), paint('#b09a68', 'cloth', wash=1.0)
    y = 0.42
    it.add(kit.join([box((0, y, s * 0.31), (1.84, 0.1, 0.08), bevel=0.012) for s in (-1, 1)] + [box((x, 0.21, s * 0.31), (0.1, 0.42, 0.1), rot=(0, 0, -0.08 * (1 if x > 0 else -1)), bevel=0.014) for x in (-0.68, 0.68) for s in (-1, 1)] + [box((x, 0.12, 0), (0.07, 0.07, 0.6), bevel=0.01) for x in (-0.7, 0.7)] + [box((0, 0.14, 0), (1.36, 0.06, 0.06), bevel=0.01)], 'frame'), wood, 1.4)
    slats = kit.join([box((-0.42 + i * 0.17, y + 0.015, 0), (0.12, 0.03, 0.56), rot=(0.012 * (-1) ** i, 0, 0), bevel=0.006) for i in range(6)], 'slats')
    it.add(slats, stained, 0.9)
    rollers = [limb((x, y + 0.075, -0.4), (x, y + 0.075, 0.4), 0.055, 0.055, seg=14, rings=6) for x in (-0.76, 0.76)]
    it.add(kit.join(rollers + [box((x, y + 0.07, s * 0.31), (0.15, 0.12, 0.06), bevel=0.012) for x in (-0.76, 0.76) for s in (-1, 1)], 'rollers'), wood, 1.1)
    # rope wound on each, running to the cuffs
    ropes = []
    for x, zs in ((-0.76, (-0.12, 0.12)), (0.76, (-0.09, 0.09))):
        s = 1 if x < 0 else -1
        for z in zs:
            ropes.append(coil((x, y + 0.075, z - 0.035), (x, y + 0.075, z + 0.035), 0.062, 4, 0.0105, seg=6))
            ropes.append(rope([(x, y + 0.135, z), (x + s * 0.12, y + 0.075, z), (x + s * 0.25, y + 0.047, z * 1.1)], 0.0105))
            q = (x + s * 0.3, y + 0.05, z * 1.1)
            ropes.append(ring(q, 0.05, 0.012, sq=0.85, seg=18))
    it.add(kit.join(ropes, 'ropes'), hemp, 1.6)
    it.add(kit.join([ring((x + (0.3 if x < 0 else -0.3), y + 0.05, z), 0.05, 0.019, sq=0.85, seg=18, flat=1.2) for x, z in ((-0.76, -0.132), (-0.76, 0.132), (0.76, -0.1), (0.76, 0.1))], 'cuffs'), paint('#4a2c1c', 'leather', wash=1.0), 1.0)
    # the lever's wheel, and the ratchet that never gives back
    c = (0.76, y + 0.075, 0.42)
    spokes = [limb(add(c, (math.cos(a) * -0.24, math.sin(a) * -0.24, 0)), add(c, (math.cos(a) * 0.24, math.sin(a) * 0.24, 0)), 0.017, 0.017, seg=8, rings=2) for a in (0.35, 0.35 + PI / 2)]
    it.add(kit.join(spokes, 'spokes'), stained, 0.9)
    teeth = []
    for i in range(12):
        a = i / 12 * TAU
        teeth += [(math.cos(a) * 0.09, math.sin(a) * 0.09), (math.cos(a + 0.4) * 0.12, math.sin(a + 0.4) * 0.12)]
    it.add(kit.join([plate(teeth, 0.02, at=(0.76, y + 0.075, 0.375)), box((0.63, y + 0.12, 0.375), (0.13, 0.024, 0.022), rot=(0, 0, 0.25), bevel=0.004)] + [ring(add(c, (0, 0, -0.0)), 0.03, 0.014, rot=(PI / 2, 0, 0), seg=14)], 'ratchet'), iron(), 0.9)
    it.finish()


def slice_off(o, at, n):
    """Cuts a hollow shape along a plane and closes the edge; the side `n` points to goes."""
    import bmesh
    b = bmesh.new()
    b.from_mesh(o.data)
    r = bmesh.ops.bisect_plane(b, geom=b.verts[:] + b.edges[:] + b.faces[:], dist=1e-5, plane_co=kit.V(at), plane_no=kit.V(n), clear_outer=True)
    bmesh.ops.holes_fill(b, edges=[e for e in r['geom_cut'] if isinstance(e, bmesh.types.BMEdge) and e.is_boundary], sides=0)
    b.to_mesh(o.data)
    b.free()
    o.data.update()
    return o


def maiden_shell(front):
    """Half of the case: a woman's outline in riveted iron."""
    prof = [(0, 0.03), (0.3, 0.03), (0.305, 0.08), (0.285, 0.3), (0.235, 0.52), (0.2, 0.62), (0.225, 0.72), (0.22, 0.78), (0.15, 0.835), (0.115, 0.86), (0.135, 0.92), (0.14, 0.98), (0.11, 1.05), (0.05, 1.09), (0, 1.1)]
    o = kit.solidify(lathe(prof[1:-1], seg=60, sq=0.72), 0.022, -1)
    lid = lathe([(0.0, 1.092), (0.058, 1.088), (0.05, 1.075), (0, 1.075)], seg=24, sq=0.72)
    floor = lathe([(0, 0.03), (0.29, 0.03), (0.29, 0.055), (0, 0.055)], seg=30, sq=0.72)
    for p in (o, lid, floor):
        slice_off(p, (0, 0, 0), (0, 0, -1 if front else 1))
    return kit.join([o, lid, floor], 'case')


@recipe('iron_maiden')
def iron_maiden():
    it = Piece('iron_maiden', tris=4300, turn=(0, 0, 0.25))
    case, trim, spikes = paint('#6b656d', 'metal', rough=0.5, wash=1.0, vary=0.12), rusty('#7a5846'), paint('#b4b6bc', 'metal', rough=0.36)
    it.add(stone((0, 0.02, -0.1), (0.86, 0.05, 0.7), seed=2), paint(DARK, 'stone'), 0.5)
    zb, neck = -0.2, 0.795
    it.add(kit.transform(maiden_shell(False), at=(0, 0, zb)), case, 1.4)
    lining = lathe([(0.27, 0.07), (0.255, 0.3), (0.205, 0.52), (0.17, 0.62), (0.195, 0.72), (0.18, 0.79)], seg=40, sq=0.66)
    it.add(kit.transform(kit.deform(lining, lambda p: (p[0], p[1], min(p[2], -0.02))), at=(0, 0, zb)), paint('#2c2220', 'metal', rough=0.7, metal=0.3, wash=0.8, edge=0.3), 0.8)
    grid = [(x, y) for y in (0.17, 0.32, 0.47, 0.62, 0.74) for x in ((-0.17, -0.06, 0.06, 0.17) if y < 0.4 else (-0.12, 0, 0.12))]
    it.add(kit.join([spike((x, y, zb - 0.17 + abs(x) * 0.3), (0, 0.04, 1), 0.15, 0.02, 7) for x, y in grid], 'spikes'), spikes, 1.3)
    # the head does not open: a face at peace over all this
    front = maiden_shell(True)
    leaves = {k: kit.copy(front) for k in (-1, 1)}
    slice_off(front, (0, neck, 0), (0, -1, 0))
    c = (0, 0.945, 0.055)
    head = face(c, 0.09) + [tube([(k * 0.02, 1.058, 0.075), (k * 0.088, 1.02, 0.07), (k * 0.112, 0.93, 0.05), (k * 0.12, 0.81, 0.07)], [0.016, 0.024, 0.026, 0.02], seg=8) for k in (-1, 1)]
    o = kit.fuse(head, 0.005, 1)
    for k in (-1, 1):  # eyes shut, and the ghost of a smile
        kit.crease(o, (k * 0.014, 0.948, 0.14), (k * 0.052, 0.95, 0.125), 0.009, 0.01)
    kit.crease(o, (-0.03, 0.9, 0.15), (0.03, 0.9, 0.15), 0.007, 0.007)
    kit.cut(o, box((0, 0.95, -0.44), (0.5, 0.5, 1.0)))
    it.add(kit.transform(front, at=(0, 0, zb + 0.003)), case, 0.9)
    it.add(kit.transform(o, at=(0, 0, zb + 0.003)), paint('#98929a', 'metal', rough=0.42, wash=1.0), 1.5)
    it.add(kit.transform(kit.join([tube([(math.cos(a) * 0.222, neck + 0.012, math.sin(a) * 0.222 * 0.72) for a in [i / 16 * PI for i in range(17)]], 0.013, seg=7, samples=1)], 'collar'), at=(0, 0, zb + 0.003)), trim, 0.6)
    # two leaves below it, one flung wide, one hanging half shut
    arc = lambda r, y, k: tube([(k * math.cos(a) * r, y, math.sin(a) * r * 0.72) for a in [0.06 + (PI / 2 - 0.09) * i / 10 for i in range(11)]], 0.012, seg=6, samples=1, sq=1.6)
    for k, turn in ((-1, -0.75), (1, 1.35)):
        slice_off(leaves[k], (0, neck, 0), (0, 1, 0))
        slice_off(leaves[k], (k * -0.003, 0, 0), (-k, 0, 0))
        door = [it.add(leaves[k], case, 1.4)]
        door.append(it.add(kit.join([arc(r, y, k) for r, y in ((0.306, 0.1), (0.29, 0.28), (0.252, 0.46), (0.226, 0.7))], 'bands'), trim, 0.9))
        door.append(it.add(kit.join([ball((k * math.cos(a) * r, y, math.sin(a) * r * 0.75), 0.0115, sub=2) for r, y in ((0.31, 0.1), (0.294, 0.28), (0.256, 0.46)) for a in (0.3, 0.7, 1.1, 1.45)], 'rivets'), trim, 0.0))
        door.append(it.add(kit.join([spike((x, y, 0.185 - abs(x) * 0.42 - 0.03 * (y > 0.4)), (0, 0.03, -1), 0.14, 0.02, 7) for x, y in grid if x * k > 0.01], 'spikes'), spikes, 1.0))
        door.append(it.add(kit.join([limb((k * 0.3, y - 0.035, 0), (k * 0.3, y + 0.035, 0), 0.02, 0.02, seg=10) for y in (0.14, 0.34)], 'hinges'), trim, 0.4))
        f.tilt(door, rot=(0, turn, 0), pivot=(k * 0.29, 0, 0), at=(0, 0, zb + 0.004))
    it.finish()


@recipe('chair_restraint')
def chair_restraint():
    it = Piece('chair_restraint', tris=3800, turn=(0, 0, 0.4))
    wood, strap, metal = paint('#5b4231', 'wood', wash=1.0, dirt=0.3), paint('#7a4a2a', 'leather', wash=1.0, edge=0.7), iron()
    slab = stone((0, 0.02, 0.02), (0.9, 0.05, 0.86), seed=3, rough=0.004)
    kit.cut(slab, lathe([(0, -0.1), (0.11, -0.1), (0.11, 0.1), (0, 0.1)], c=(0.0, 0.02, 0.3), seg=24))
    it.add(slab, paint(STONE, 'stone', dirt=0.2), 0.8)
    it.add(lathe([(0, 0.008), (0.115, 0.008)], c=(0, 0, 0.3), seg=20), black(), 0.3)
    it.add(kit.join([ring((0, 0.043, 0.3), 0.108, 0.012, seg=24)] + [limb((x, 0.04, 0.3 - w), (x, 0.04, 0.3 + w), 0.0075, 0.0075, seg=6, rings=2) for x, w in ((-0.06, 0.085), (-0.02, 0.105), (0.02, 0.105), (0.06, 0.085))], 'grate'), metal, 0.7)
    paint_on(it, [], black())
    frame = [box((s * 0.27, 0.53, -0.24), (0.075, 0.98, 0.075), rot=(-0.05, 0, 0), bevel=0.01) for s in (-1, 1)] + [box((s * 0.27, 0.3, 0.17), (0.075, 0.52, 0.075), bevel=0.01) for s in (-1, 1)]
    frame += [box((s * 0.28, 0.57, -0.02), (0.1, 0.045, 0.5), bevel=0.01) for s in (-1, 1)] + [box((s * 0.27, 0.16, -0.03), (0.05, 0.05, 0.4), bevel=0.008) for s in (-1, 1)] + [box((0, 0.13, 0.17), (0.5, 0.06, 0.04), bevel=0.008)]
    it.add(kit.join(frame, 'frame'), wood, 1.5)
    it.add(f.boards((0, 0.32, -0.02), (0.56, 0.05, 0.46), 3, seed=2), wood, 0.8)
    it.add(f.boards((0, 0.72, -0.255), (0.5, 0.56, 0.035), 3, along='y', across='x', seed=5), wood, 0.9)
    it.add(box((0, 0.99, -0.262), (0.6, 0.08, 0.07), bevel=0.014), wood, 0.5)

    def band_(c, w, h, turn=0.0, wide=2.6, slack=0.0):
        """A strap round something w wide and h high, its buckle on top."""
        pts = [(math.copysign(abs(math.cos(a)) ** 0.6, math.cos(a)) * w / 2, math.copysign(abs(math.sin(a)) ** 0.6, math.sin(a)) * h / 2 + (slack if math.sin(a) > 0.3 else 0), 0) for a in [i / 20 * TAU for i in range(21)]]
        return kit.transform(tube(pts, 0.009, seg=8, samples=1, sq=wide), rot=(0, turn, 0), at=c)
    straps = [band_((s * 0.28, 0.585, 0.12), 0.13, 0.09, slack=0.045) for s in (-1, 1)] + [band_((s * 0.28, 0.585, -0.1), 0.13, 0.09, slack=0.03) for s in (-1, 1)] + [band_((s * 0.27, 0.14, 0.19), 0.1, 0.05, slack=0.0) for s in ()]
    # the head's band, and the chest's, hanging open
    straps += [tube([(-0.17, 0.92, -0.235), (-0.13, 0.925, -0.14), (0, 0.925, -0.1), (0.13, 0.925, -0.14), (0.17, 0.92, -0.235)], 0.0095, seg=8, samples=4, sq=2.8, hint=(0, 1, 0))]
    straps += [tube([(-0.25, 0.7, -0.2), (-0.17, 0.69, -0.1), (-0.07, 0.6, -0.05), (-0.03, 0.42, 0.02), (0.0, 0.36, 0.1)], 0.0095, seg=8, samples=4, sq=2.8, hint=(0, 1, 0)), tube([(0.25, 0.7, -0.2), (0.27, 0.64, -0.12), (0.2, 0.48, -0.06), (0.21, 0.36, 0.02)], 0.0095, seg=8, samples=4, sq=2.8, hint=(0, 1, 0))]
    straps += [tube([(s * 0.23, 0.2, 0.2), (s * 0.18, 0.2, 0.26), (s * 0.27, 0.2, 0.31), (s * 0.34, 0.2, 0.24), (s * 0.31, 0.2, 0.18)], 0.0095, seg=8, samples=4, sq=2.8, hint=(0, 1, 0)) for s in (-1, 1)]
    it.add(kit.join(straps, 'straps'), strap, 1.9)
    buckle = lambda c, r: ring(c, 0.028, 0.006, rot=r, seg=12)
    it.add(kit.join([buckle((s * 0.28, 0.668, 0.12), (0, 0, 0)) for s in (-1, 1)] + [buckle((s * 0.28, 0.653, -0.1), (0, 0, 0)) for s in (-1, 1)] + [buckle((0, 0.925, -0.088), (PI / 2, 0, 0)), buckle((0.0, 0.356, 0.115), (0.1, 0, 0))] + [buckle((s * 0.275, 0.2, 0.318), (PI / 2, 0, 0)) for s in (-1, 1)], 'buckles'), paint('#a08a5a', 'metal', rough=0.4), 0.7)
    it.add(rivets([(s * 0.27, y, -0.195) for s in (-1, 1) for y in (0.5, 0.8, 0.97)] + [(s * 0.27, 0.33, 0.211) for s in (-1, 1)], 0.014), metal, 0.2)
    it.finish()


@recipe('brand_brazier')
def brand_brazier():
    it = Piece('brand_brazier', tris=2800, turn=(0, 0, 0.35))
    dark = iron()
    legs = []
    for i in range(3):
        a = i / 3 * TAU + 0.3
        c, s = math.cos(a), math.sin(a)
        legs += [tube([(c * 0.25, 0.3, s * 0.25), (c * 0.31, 0.2, s * 0.31), (c * 0.28, 0.08, s * 0.28), (c * 0.35, 0.015, s * 0.35)], [0.026, 0.024, 0.02, 0.026], seg=8, samples=4)]
    legs.append(ring((0, 0.13, 0), 0.285, 0.011, seg=30))
    it.add(kit.join(legs, 'legs'), dark, 1.1)
    bowl = kit.solidify(lathe([(0.02, 0.17), (0.16, 0.185), (0.27, 0.24), (0.33, 0.32), (0.345, 0.38)], seg=48), 0.018)
    it.add(kit.noise_displace(bowl, 0.008, 0.1, 2), dark, 1.2)
    it.add(kit.join([ring((0, 0.385, 0), 0.348, 0.016, seg=40, flat=1.3)] + [ball((math.cos(a) * 0.36, 0.385, math.sin(a) * 0.36), 0.013, sub=2) for a in [i / 14 * TAU for i in range(14)]], 'rim'), dark, 0.8)
    rnd = random.Random(5)
    it.add(kit.noise_displace(ball((0, 0.32, 0), 0.32, sq=(1, 0.22, 1)), 0.02, 0.05, 2), paint('#c8300c', 'glow', emit=0.55), 0.6)
    spots = [(math.cos(a) * d, 0.385 - d * d * 0.35, math.sin(a) * d) for a, d in [(i * 2.4, 0.29 * math.sqrt((i + 0.5) / 34)) for i in range(34)]]
    it.add(kit.join([f.boulder(p, rnd.uniform(0.05, 0.066), seed=i, n=9) for i, p in enumerate(spots) if i % 4], 'coals'), paint('#2c2422', 'stone', wash=1.0, edge=0.5), 1.3)
    it.add(kit.join([f.boulder(p, rnd.uniform(0.04, 0.052), seed=i, n=9) for i, p in enumerate(spots) if i % 4 == 0], 'embers'), paint('#ff7a22', 'glow', emit=1.3), 0.7)
    # three irons, their marks in the coals
    grips, shafts, hot = [], [], []
    for a, tip, up in ((-1.2, 0.12, 0.62), (0.75, 0.1, 0.56), (2.5, 0.14, 0.6)):
        d = (math.sin(a), 0, math.cos(a))
        p0, p1 = (-d[0] * tip, 0.375, -d[2] * tip), (d[0] * 0.455, up, d[2] * 0.455)
        shafts.append(limb(p0, p1, 0.0115, 0.0115, seg=7, rings=2))
        q = kit.lerp(p0, p1, 0.74)
        grips += [limb(q, p1, 0.02, 0.022, seg=9, rings=3), ring(add(p1, mul(kit.norm(kit.sub(p1, p0)), 0.03)), 0.024, 0.006, rot=(PI / 2, a, 0), seg=14)]
        hot.append(limb(p0, kit.lerp(p0, p1, 0.36), 0.0145, 0.0125, seg=7, rings=2))
    it.add(kit.join(shafts, 'shafts'), dark, 0.9)
    it.add(kit.join(grips, 'grips'), paint('#6a4a2e', 'wood'), 0.9)
    it.add(kit.join(hot, 'hot'), paint('#ff8a2a', 'glow', emit=1.5), 0.6)
    # a fourth on the floor, its mark to be seen: a crown
    cold = [limb((-0.4, 0.02, 0.3), (-0.05, 0.02, 0.44), 0.011, 0.011, seg=7, rings=2)]
    it.add(kit.join(cold + [ring((-0.41, 0.022, 0.296), 0.034, 0.01, seg=16)] + [limb((-0.41, 0.02, 0.262), (-0.41, 0.02, 0.33), 0.009, 0.009, seg=6)], 'cold'), dark, 0.6)
    it.finish()


@recipe('tool_rack')
def tool_rack():
    it = Piece('tool_rack', tris=3800, turn=(0, 0, 0.3))
    wood, steel, grip = paint(OLD, 'wood', wash=0.95, dirt=0.3), paint('#77747a', 'metal', rough=0.46, wash=1.0, vary=0.14), paint(BLACKWOOD, 'wood', edge=0.8)
    z = -0.2
    it.add(f.boards((0, 0.66, z), (0.86, 0.66, 0.04), 5, across='y', seed=4), wood, 0.9)
    it.add(kit.join([box((s * 0.4, 0.52, z - 0.03), (0.07, 1.04, 0.06), bevel=0.01) for s in (-1, 1)] + [box((s * 0.4, 0.03, z + 0.03), (0.08, 0.06, 0.5), bevel=0.012) for s in (-1, 1)] + [limb((s * 0.4, 0.05, z + 0.24), (s * 0.4, 0.34, z + 0.0), 0.024, 0.024, seg=8, rings=2) for s in (-1, 1)] + [box((0, 1.015, z), (0.96, 0.05, 0.09), bevel=0.012), box((0, 0.36, z + 0.05), (0.88, 0.035, 0.14), bevel=0.008)], 'frame'), wood, 1.3)
    zt = z + 0.05
    xs = (-0.33, -0.165, 0.0, 0.165, 0.33)
    y = 0.93
    it.add(kit.join([limb((x, y, z), (x, y + 0.012, z + 0.085), 0.0085, 0.0085, seg=7, rings=2) for x in xs], 'pegs'), iron(), 0.6)
    tools, grips = [], []
    # pincers
    x = xs[0]
    tools += [tube([(x + k * 0.05, 0.52, zt), (x + k * 0.042, 0.68, zt), (x - k * 0.008, 0.8, zt), (x - k * 0.042, 0.86, zt), (x - k * 0.032, 0.92, zt), (x - k * 0.004, 0.93, zt)], [0.011, 0.0105, 0.012, 0.013, 0.011, 0.006], seg=8, samples=4) for k in (-1, 1)] + [ball((x, 0.79, zt + 0.008), 0.02, sq=(1, 1, 0.7), sub=2)]
    # a bone saw
    x = xs[1]
    teeth = []
    for i in range(16):
        teeth += [(0.022, 0.62 + i * 0.016), (0.034, 0.628 + i * 0.016)]
    tools.append(plate([(-0.022, 0.62)] + teeth + [(0.022, 0.876), (-0.022, 0.876)], 0.008, at=(x, 0, zt)))
    tools.append(tube([(x + 0.0, 0.62, zt), (x - 0.06, 0.61, zt), (x - 0.068, 0.7, zt), (x - 0.062, 0.86, zt), (x, 0.885, zt)], 0.0085, seg=7, samples=4))
    grips.append(limb((x, 0.6, zt), (x, 0.49, zt), 0.015, 0.019, seg=9))
    # a flesh hook with three claws, turned to the wall: only its age is dreadful
    x = xs[3]
    tools += [limb((x, 0.93, zt), (x, 0.64, zt), 0.0095, 0.0095, seg=7, rings=2), ring((x, 0.94, zt), 0.02, 0.006, rot=(PI / 2, 0, 0), seg=14)] + [tube([(x, 0.65, zt), (x + d, 0.6, zt), (x + d * 1.5, 0.53, zt + 0.01), (x + d * 1.3, 0.49, zt + 0.04), (x + d * 1.2, 0.515, zt + 0.07)], [0.01, 0.009, 0.008, 0.006, 0.001], seg=7, samples=4) for d in (-0.045, 0.0, 0.045)]
    # a mallet
    x = xs[4]
    grips += [limb((x, 0.9, zt), (x, 0.55, zt), 0.0125, 0.016, seg=9), limb((x - 0.06, 0.88, zt + 0.008), (x + 0.06, 0.88, zt + 0.008), 0.042, 0.042, seg=12, rings=4)]
    tools += [ring((x + k * 0.045, 0.88, zt + 0.008), 0.043, 0.007, rot=(0, 0, PI / 2), seg=16) for k in (-1, 1)]
    it.add(kit.join(tools, 'tools'), steel, 2.4)
    it.add(kit.join(grips, 'grips'), grip, 1.1)
    # the empty peg: clean wood where something hung for years, a hatchet by its shape
    x = xs[2]
    ghost_ = [box((x, 0.71, z + 0.021), (0.026, 0.36, 0.006)), plate([(0.01, 0.89), (-0.02, 0.9), (-0.062, 0.93), (-0.072, 0.86), (-0.062, 0.79), (-0.02, 0.825), (0.01, 0.83)], 0.006, at=(x, 0, z + 0.021))]
    it.add(kit.join(ghost_, 'gap'), paint('#a88a62', 'wood', wash=0.2, edge=0.2), 0.0)
    # a coil of cord and a bucket of irons on the ledge
    it.add(kit.join([ring((-0.28, 0.395 + i * 0.018, z + 0.07), 0.05 - 0.003 * i, 0.011, seg=20) for i in range(3)], 'cord'), paint('#a8905c', 'cloth', wash=1.0), 0.7)
    it.add(kit.join([ring((0.22 + i * 0.075, 0.385, z + 0.07), 0.03, 0.009, rot=(0.1, 0, 0), seg=16) for i in range(2)] + [chain([(0.25, 0.388, z + 0.09), (0.275, 0.388, z + 0.1), (0.3, 0.33, z + 0.13), (0.3, 0.22, z + 0.13)], 0.04, 0.028, 0.006)], 'manacles'), iron(), 0.9)
    it.finish()


@recipe('straw_pallet')
def straw_pallet():
    it = Piece('straw_pallet', tris=3000, turn=(0, 0, 0.3))
    rock = paint(STONE, 'stone', dirt=0.4)
    rnd = random.Random(3)
    # a stretch of the cell's wall, and the days scratched on it
    x, blocks = -0.9, []
    for row, (y, h) in enumerate(((0.0, 0.2), (0.2, 0.19), (0.39, 0.2), (0.59, 0.17))):
        x = -0.92
        i = 0
        while x < 0.9:
            w = min(rnd.uniform(0.3, 0.46), 0.92 - x)
            if w > 0.08 and not (row == 3 and (x < -0.35 or x > 0.45)) and not (row == 2 and x > 0.7):
                blocks.append(stone((x + w / 2, y + h / 2, -0.39), (w - 0.01, h - 0.01, 0.13), seed=row * 7 + i, rough=0.006))
            x += w
            i += 1
    it.add(kit.join(blocks, 'wall'), rock, 1.6)
    tally = []
    for row in range(3):
        for g in range(6 - row):
            x0, y0 = -0.62 + g * 0.2 + rnd.uniform(-0.01, 0.01), 0.52 - row * 0.115
            n = 4 if (row, g) != (2, 3) else 2
            tally += [limb((x0 + j * 0.028, y0 + rnd.uniform(-0.006, 0.006), -0.322), (x0 + j * 0.028 + rnd.uniform(-0.006, 0.006), y0 + 0.08, -0.322), 0.0065, 0.005, seg=5, rings=2) for j in range(n)]
            if n == 4:
                tally.append(limb((x0 - 0.02, y0 + 0.02, -0.322), (x0 + 0.105, y0 + 0.064, -0.322), 0.0065, 0.005, seg=5, rings=2))
    it.add(kit.join(tally, 'tally'), paint('#dcd2bc', 'stone', wash=0.1, grain=0), 0.0)
    # the straw, pressed flat where he lay
    heap = kit.fuse([ball((-0.1, 0.02, 0.08), 0.8, sq=(1.0, 0.15, 0.43)), ball((-0.62, 0.06, 0.05), 0.24, sq=(0.9, 0.45, 1.1)), ball((0.5, 0.03, 0.12), 0.25, sq=(1.1, 0.35, 1.0))], 0.022, 1)
    kit.noise_displace(kit.noise_displace(heap, 0.035, 0.05, 2), 0.02, 0.018, 6)
    kit.deform(heap, lambda p: (max(-0.94, min(0.94, p[0])), max(0, p[1]), max(-0.32, min(0.46, p[2]))))
    it.add(heap, paint('#a68c4c', 'fur', wash=1.0, vary=0.16), 1.3)
    st = []
    for i in range(120):
        a, d = rnd.uniform(0, TAU), rnd.uniform(0.55, 1.03)
        st.append((max(-0.88, min(0.88, -0.08 + math.cos(a) * 0.82 * d)), 0.012 + 0.09 * max(0, 1.05 - d) ** 0.5 * 1.2, min(0.42, max(-0.3, 0.07 + math.sin(a) * 0.36 * d))))
    it.add(straw(st, 0.065, 0.0055, 4), paint('#c2a860', 'cloth', wash=0.8, vary=0.14), 2.1)
    # a blanket worn to a net at one end, thrown back

    def blanket(u, v):
        x = -0.3 + 0.95 * u + 0.05 * math.sin(v * 5)
        z = -0.24 + 0.66 * v + 0.03 * math.sin(u * 9)
        lump = 0.045 * math.exp(-((u - 0.12) / 0.09) ** 2) + 0.018 * math.sin(u * 17 + v * 6) + 0.015 * math.sin(v * 15 - u * 7)
        k = max(0, abs(v - 0.45) * 2 - 0.55)
        return (x, max(0.018, 0.205 + lump - 0.24 * k - 0.03 * u), z)
    o = sheet(blanket, 50, 34, 0.012)
    for c, r in (((0.6, 0.1, 0.12), 0.045), ((0.48, 0.12, 0.3), 0.035), ((0.63, 0.1, -0.1), 0.05)):
        kit.cut(o, ball(c, r, sq=(1, 3, 0.8), sub=2))
    it.add(o, paint('#5f5a50', 'cloth', wash=1.0, vary=0.16), 1.5)
    it.finish()


@recipe('latrine_bucket')
def latrine_bucket():
    it = Piece('latrine_bucket', tris=2800, turn=(0, 0, 0.45))
    rock = paint(STONE, 'stone', dirt=0.4)
    rnd = random.Random(6)
    # two walls meet: left and behind
    blocks = []
    for row, y in enumerate((0.0, 0.17, 0.34)):
        x, i = -0.46, 0
        end = (0.46, 0.4, 0.1)[row]
        while x < end - 0.06:
            w = min(rnd.uniform(0.2, 0.32), end - x)
            blocks.append(stone((x + w / 2, y + 0.085, -0.4), (w - 0.008, 0.162, 0.12), seed=row * 5 + i, rough=0.006))
            x += w
            i += 1
        z, end = -0.34, (0.42, 0.2, -0.05)[row]
        while z < end - 0.06:
            w = min(rnd.uniform(0.2, 0.3), end - z)
            blocks.append(stone((-0.4, y + 0.085, z + w / 2), (0.12, 0.162, w - 0.008), seed=row * 5 + i + 20, rough=0.006))
            z += w
            i += 1
    it.add(kit.join(blocks, 'walls'), rock, 1.6)
    it.add(stone((0.03, 0.008, 0.03), (0.86, 0.03, 0.82), seed=40, rough=0.005), paint(DARK, 'stone'), 0.6)
    # the bucket
    wood = paint('#6d5a44', 'wood', wash=1.0, dirt=0.5)
    c = (-0.13, 0.025, -0.1)
    staves = []
    for i in range(12):
        a = i / 12 * TAU
        o = box((0, 0.15, 0.142), (0.071, 0.29 + rnd.uniform(-0.008, 0.008), 0.02), bevel=0.004)
        kit.deform(o, lambda p: (p[0] * (0.82 + p[1] * 0.75), p[1], p[2] * (0.82 + p[1] * 0.75)))
        staves.append(kit.transform(o, rot=(0, a, 0), at=c))
    it.add(kit.join(staves, 'staves'), wood, 1.3)
    it.add(kit.join([ring(add(c, (0, y, 0)), 0.153 * (0.82 + y * 0.75) + 0.004, 0.008, seg=28, flat=2) for y in (0.07, 0.23)] + [tube([add(c, (-0.175, 0.265, 0)), add(c, (-0.16, 0.16, 0.1)), add(c, (0, 0.11, 0.17)), add(c, (0.16, 0.16, 0.1)), add(c, (0.175, 0.265, 0))], 0.008, seg=7, samples=5)], 'hoops'), rusty(), 0.9)
    it.add(lathe([(0, 0.21), (0.145, 0.21)], c=c, seg=20), paint('#2c2a18', 'gem', rough=0.15), 0.3)
    # a tin plate with a crust, and the spoon, whetted on the wall
    tin = paint('#8e8f90', 'metal', rough=0.42, wash=1.0)
    p = (0.2, 0.026, 0.18)
    plate_ = lathe([(0, 0.004), (0.09, 0.004), (0.115, 0.018), (0.15, 0.024), (0.15, 0.03), (0.112, 0.026), (0.085, 0.012), (0, 0.012)], seg=30)
    kit.deform(plate_, lambda q: (q[0], q[1] + 0.012 * math.exp(-((q[0] - 0.13) / 0.05) ** 2 - (q[2] / 0.06) ** 2), q[2]))
    it.add(kit.transform(plate_, at=p), tin, 1.0)
    it.add(kit.noise_displace(ball(add(p, (-0.03, 0.03, -0.02)), 0.045, sq=(1.2, 0.6, 0.9)), 0.012, 0.03, 2), paint('#8a6a42', 'bone', wash=1.0), 0.4)
    s0 = (0.04, 0.032, 0.36)
    spoon = [ball(s0, 0.034, sq=(1.35, 0.35, 0.95)), limb(add(s0, (0.035, 0.004, 0)), add(s0, (0.17, 0.004, -0.012)), 0.0095, 0.0105, seg=8), limb(add(s0, (0.17, 0.004, -0.012)), add(s0, (0.27, 0.004, -0.02)), 0.0105, 0.0012, seg=8)]
    it.add(kit.join(spoon, 'spoon'), paint('#b4b6b8', 'metal', rough=0.34), 0.9)
    marks = [limb((0.12 + i * 0.022, 0.22, -0.336), (0.16 + i * 0.022, 0.3, -0.336), 0.005, 0.003, seg=5, rings=2) for i in range(5)]
    it.add(kit.join(marks, 'marks'), paint('#c9c0ae', 'stone', wash=0.2), 0.0)
    # a ring in the wall, its chain, one open shackle
    it.add(kit.join([ball((-0.33, 0.26, 0.05), 0.022, sub=2), ring((-0.315, 0.225, 0.05), 0.034, 0.008, rot=(PI / 2, PI / 2, 0), seg=16), chain([(-0.315, 0.19, 0.05), (-0.3, 0.06, 0.1), (-0.26, 0.036, 0.22), (-0.16, 0.036, 0.3)], 0.055, 0.036, 0.008), tube([(-0.12 + math.cos(a) * 0.05, 0.036, 0.33 + math.sin(a) * 0.05) for a in [0.5 + i / 12 * (TAU - 1.3) for i in range(13)]], 0.01, seg=7, samples=1)], 'chain'), rusty(), 1.4)
    it.add(straw(scatter(16, 0.3, 0.3, 0.028, 8), 0.05), hay(), 0.5)
    it.finish()


@recipe('key_board')
def key_board():
    it = Piece('key_board', tris=4400, turn=(0, 0, 0.35))
    wood, dark, brass = paint(OAK, 'wood', dirt=0.35), paint(BLACKWOOD, 'wood', edge=0.8), paint('#a08040', 'metal', rough=0.4)
    z0 = -0.12
    it.add(f.boards((0, 0.445, z0), (0.92, 0.04, 0.52), 4, seed=3), wood, 1.0)
    it.add(kit.join([box((sx * 0.4, 0.21, z0 + sz * 0.21), (0.06, 0.42, 0.06), bevel=0.01) for sx in (-1, 1) for sz in (-1, 1)] + [box((0, 0.38, z0 + 0.21), (0.78, 0.09, 0.03), bevel=0.008), box((0.0, 0.12, z0 - 0.21), (0.78, 0.05, 0.04), bevel=0.008)], 'legs'), wood, 1.0)
    it.add(kit.join([box((0.2, 0.38, z0 + 0.228), (0.3, 0.07, 0.014), bevel=0.004)], 'drawer'), dark, 0.4)
    # the board, its hooks and its painted numbers: strokes, one to fifteen
    zb = -0.36
    it.add(kit.join([box((s * 0.36, 0.76, zb - 0.02), (0.05, 0.64, 0.04), bevel=0.008) for s in (-1, 1)] + [box((0, 0.84, zb), (0.86, 0.46, 0.03), bevel=0.008)], 'board'), dark, 0.9)
    it.add(kit.join([box((0, y, zb + 0.018), (0.9, 0.035, 0.03), bevel=0.006) for y in (0.62, 1.07)] + [box((s * 0.435, 0.845, zb + 0.018), (0.035, 0.46, 0.03), bevel=0.006) for s in (-1, 1)], 'edge'), wood, 0.9)
    hooks, marks, shades = [], [], []
    k = 0
    for r in range(3):
        for i in range(5):
            x, y = -0.32 + i * 0.16, 0.985 - r * 0.135
            k += 1
            bent = k in (7, 14)
            tip = (x + 0.02 * bent, y + 0.014 - 0.04 * bent, zb + 0.066)
            hooks += [limb((x, y - 0.006, zb + 0.012), tip, 0.0085, 0.0085, seg=7, rings=2), ball(tip, 0.0135, sub=2), ball((x, y - 0.006, zb + 0.018), 0.017, sq=(1, 1, 0.4), sub=2)]
            marks.append(box((x, y + 0.033, zb + 0.017), (0.07, 0.034, 0.004)))
            n = (i + r) % 4 + 1
            shades += [box((x + (j - (n - 1) / 2) * 0.013, y + 0.033, zb + 0.0195), (0.005, 0.022, 0.003)) for j in range(n)]

    it.add(kit.join(hooks, 'hooks'), brass, 1.4)
    it.add(kit.join(marks, 'marks'), paint('#b89c70', 'paint', wash=0.3), 0.0)
    it.add(kit.join(shades, 'numbers'), black(), 0.0)
    # left on the desk: the ledger, a mug on its side, the big ring with nothing on it
    y = 0.466
    f.book(it, (-0.2, y + 0.022, z0 + 0.02), (0.2, 0.04, 0.27), rot=(0, 0.25, 0), color='#5a3226', detail=0.8)
    mug = kit.join([lathe([(0, 0), (0.04, 0), (0.043, 0.09), (0.036, 0.09), (0.034, 0.012), (0, 0.012)], seg=18), tube([(0.04, 0.02, 0), (0.07, 0.03, 0), (0.07, 0.065, 0), (0.042, 0.075, 0)], 0.007, seg=6, samples=3)], 'mug')
    it.add(kit.transform(mug, rot=(1.5, 0.9, 0), at=(0.27, y + 0.043, z0 - 0.05)), paint('#8d8a86', 'metal', rough=0.45, wash=1.0), 0.8)
    it.add(kit.noise_displace(ball((0.37, y - 0.001, z0 + 0.06), 0.07, sq=(1.1, 0.06, 0.8)), 0.01, 0.03, 1), paint('#2e1c12', 'wood', rough=0.6, wash=0.3, edge=0), 0.0)
    it.add(ring((0.08, y + 0.006, z0 + 0.14), 0.06, 0.0075, seg=28), iron(), 0.8)
    # the stool, kicked over
    st = [lathe([(0, 0.24), (0.13, 0.24), (0.135, 0.255), (0.13, 0.27), (0, 0.27)], seg=20)] + [limb((math.cos(a) * 0.13, 0.0, math.sin(a) * 0.13), (math.cos(a) * 0.08, 0.25, math.sin(a) * 0.08), 0.013, 0.015, seg=7, rings=2) for a in (0.3, 2.4, 4.5)]
    o = kit.transform(kit.join(st, 'stool'), rot=(1.62, 0, 0))
    it.add(kit.transform(o, rot=(0, 0.6, 0), at=(-0.14, 0.13, 0.17)), wood, 1.0)
    it.finish()


@recipe('gibbet')
def gibbet():
    it = Piece('gibbet', tris=4000, turn=(0, 0, 0.35))
    wood, rust = paint('#4f4034', 'wood', wash=1.0, dirt=0.4), rusty()
    x0, H = -0.33, 1.42
    it.add(kit.join([box((x0, H / 2, 0), (0.09, H, 0.09), bevel=0.014), box((x0, 0.04, 0), (0.1, 0.08, 0.76), bevel=0.014), box((-0.02, 0.04, 0), (0.8, 0.08, 0.1), bevel=0.014), box((-0.08, H - 0.05, 0), (0.66, 0.08, 0.08), bevel=0.012), limb((x0 + 0.02, H - 0.38, 0), (-0.02, H - 0.07, 0), 0.03, 0.03, seg=8, rings=3)] + [limb((x0, 0.07, k * 0.3), (x0, 0.36, k * 0.03), 0.028, 0.028, seg=8, rings=2) for k in (-1, 1)], 'post'), wood, 1.4)
    m = 'cage'
    cx, top = 0.12, H - 0.09
    it.pivot(m, (cx, top, 0))
    it.add(kit.join([ring((cx, H - 0.05, 0), 0.056, 0.01, rot=(0, 0, PI / 2), seg=16)], 'eye'), rust, 0.4)
    it.add(chain([(cx, top + 0.01, 0), (cx, top - 0.13, 0)], 0.052, 0.036, 0.0075), rust, 0.7, move=m)
    # a man's outline in hoops: head, shoulders, waist, legs together
    y1 = top - 0.12
    prof = [(0.05, 0.0), (0.078, 0.05), (0.075, 0.12), (0.06, 0.155), (0.165, 0.22), (0.165, 0.36), (0.13, 0.5), (0.14, 0.58), (0.11, 0.78), (0.075, 0.95)]
    hoops = [ring((cx, y1 - h, 0), r, 0.0095, sq=0.78, seg=24, flat=1.8) for r, h in (prof[1], prof[3], prof[4], prof[5], prof[6], prof[8], prof[9])]
    straps = [tube([(cx, y1 + 0.01, 0)] + [(cx + math.cos(a) * r, y1 - h, math.sin(a) * r * 0.78) for r, h in prof] + [(cx, y1 - 0.975, 0)], 0.0095, seg=6, samples=2) for a in [i / 6 * TAU for i in range(6)]]
    it.add(kit.join(hoops, 'hoops'), rust, 1.8, move=m)
    it.add(kit.join(straps, 'straps'), rust, 1.9, move=m)
    # who was in it: a skull, and a few bones slid down to the feet
    f.skull(it, (cx + 0.005, y1 - 0.09, 0.005), 0.054, rot=(0.35, 0.3, 0.2), jaw=False, detail=1.0, move=m)
    it.add(kit.join([f.bone((cx - 0.06, y1 - 0.88, 0.02), (cx + 0.055, y1 - 0.56, -0.02), 0.016), f.bone((cx + 0.045, y1 - 0.9, 0.0), (cx - 0.05, y1 - 0.62, 0.03), 0.0155), f.bone((cx, y1 - 0.93, -0.03), (cx + 0.02, y1 - 0.68, -0.05), 0.0145), kit.transform(f.ribcage((0, 0, 0), 0.075, 0.15, n=5), rot=(0.3, 0.4, 0.1), at=(cx, y1 - 0.52, 0))], 'bones'), paint(BONE, 'bone', wash=1.0), 1.1, move=m)
    it.finish()


@recipe('wheel')
def wheel():
    it = Piece('wheel', tris=2700, turn=(0, 0, 0.35))
    wood, dark = paint('#6b5640', 'wood', wash=1.0, dirt=0.2), paint('#4a3a2e', 'wood', wash=1.0, dirt=0.4)
    it.add(kit.join([limb((0, 0, 0), (0, 0.8, -0.02), 0.05, 0.042, seg=10)] + [limb((math.cos(a) * 0.34, 0.02, math.sin(a) * 0.34), (math.cos(a) * 0.03, 0.4, math.sin(a) * 0.03), 0.03, 0.026, seg=8, rings=3) for a in (0.4, 1.97, 3.54, 5.1)] + [box((0, 0.03, 0), (0.86, 0.06, 0.08), rot=(0, 0.4, 0), bevel=0.012), box((0, 0.03, 0), (0.86, 0.06, 0.08), rot=(0, 0.4 + PI / 2, 0), bevel=0.012)], 'post'), dark, 1.1)
    R = 0.43
    rim_ = lathe([(R - 0.06, -0.03), (R, -0.03), (R, 0.03), (R - 0.06, 0.03), (R - 0.06, -0.03)], seg=56)
    parts = [it.add(rim_, wood, 1.3)]
    n = 10
    parts.append(it.add(kit.join([limb((math.cos(a) * 0.06, 0, math.sin(a) * 0.06), (math.cos(a) * (R - 0.04), 0, math.sin(a) * (R - 0.04)), 0.021, 0.0165, seg=8, rings=3) for a in [i / n * TAU for i in range(n)] if abs(a - 3 * TAU / n) > 0.01] + [limb((math.cos(3 * TAU / n) * 0.06, 0, math.sin(3 * TAU / n) * 0.06), (math.cos(3 * TAU / n) * 0.2, -0.004, math.sin(3 * TAU / n) * 0.2), 0.021, 0.012, seg=8, rings=3), lathe([(0, -0.08), (0.06, -0.08), (0.085, -0.03), (0.085, 0.03), (0.06, 0.085), (0, 0.09)], seg=20)], 'spokes'), wood, 1.6))
    parts.append(it.add(kit.join([ring((0, 0, 0), R + 0.004, 0.008, seg=48, flat=3.6)] + [ring((0, y, 0), 0.074, 0.008, seg=20, flat=1.6) for y in (-0.055, 0.058)], 'tyre'), rusty(), 1.0))
    # cords still tied to it, cut short
    cords = []
    for a, L in ((0.55, 0.16), (1.35, 0.2), (2.5, 0.12), (4.0, 0.17), (5.6, 0.14)):
        c, s = math.cos(a), math.sin(a)
        for j in range(3):
            b = a + (j - 1) * 0.055
            cb, sb = math.cos(b), math.sin(b)
            cords.append(tube([(cb * (R - 0.03 + math.cos(q) * 0.046), math.sin(q) * 0.044, sb * (R - 0.03 + math.cos(q) * 0.046)) for q in [i / 12 * TAU for i in range(13)]], 0.0115, seg=6, samples=1))
        cords += [tube([(c * (R + 0.012), 0.02, s * (R + 0.012)), (c * (R + 0.03), -0.05, s * (R + 0.03)), (c * (R + 0.018) + d, -L, s * (R + 0.018))], [0.011, 0.01, 0.006], seg=6, samples=4) for d in (-0.02, 0.02)]
    parts.append(it.add(kit.join(cords, 'cords'), paint('#b09a68', 'cloth', wash=1.0), 1.7))
    f.tilt(parts, rot=(0.42, 0.2, 0.1), at=(0, 0.86, -0.01))
    it.finish()


@recipe('water_torture')
def water_torture():
    it = Piece('water_torture', tris=3300, turn=(0, 0, 0.35))
    wood, stave, hoop_ = paint(OLD, 'wood', wash=0.95, dirt=0.4), paint('#7a5c3e', 'wood', wash=1.0), rusty()
    top = 0.8
    it.add(kit.join([limb((sx * 0.36, 0.0, sz * 0.36), (sx * 0.24, top, sz * 0.2), 0.034, 0.03, seg=8, rings=3) for sx in (-1, 1) for sz in (-1, 1)] + [box((sx * 0.32, 0.26, 0), (0.035, 0.05, 0.56), bevel=0.008) for sx in (-1, 1)] + [box((0, 0.3, -0.31), (0.6, 0.05, 0.035), bevel=0.008), box((0, top, -0.17), (0.62, 0.05, 0.09), bevel=0.01), box((0, top, 0.17), (0.62, 0.05, 0.09), bevel=0.01)], 'stand'), wood, 1.5)
    # the barrel on its side, its end to the front
    c = (0, top + 0.215, 0)
    prof = lambda t: 0.165 + 0.035 * (1 - (2 * t - 1) ** 2)
    L = 0.56
    staves = []
    n = 14
    for i in range(n):
        def fn(u, v, i=i):
            a = (i + 0.04 + 0.92 * u) / n * TAU
            r = prof(v)
            return (math.cos(a) * r, math.sin(a) * r, (v - 0.5) * L)
        staves.append(sheet(fn, 3, 10, 0.02))
    it.add(kit.transform(kit.join(staves, 'staves'), at=c), stave, 1.6)
    it.add(kit.join([kit.transform(planked([(math.cos(i / 20 * TAU) * 0.16, math.sin(i / 20 * TAU) * 0.16) for i in range(20)], 0.02, 4, across=0, seed=2, uneven=0.002, gap=0.005), at=add(c, (0, 0, s * 0.25))) for s in (-1, 1)], 'heads'), stave, 0.8)
    it.add(kit.join([ring(add(c, (0, 0, (t - 0.5) * L)), prof(t) + 0.013, 0.007, rot=(PI / 2, 0, 0), seg=36, flat=2.4) for t in (0.06, 0.3, 0.7, 0.94)], 'hoops'), hoop_, 1.0)
    it.add(kit.join([box((s * 0.15, top + 0.05, z), (0.09, 0.07, 0.07), rot=(0, 0, s * 0.6), bevel=0.01) for s in (-1, 1) for z in (-0.17, 0.17)], 'chocks'), wood, 0.5)
    # the tap, and the drop that will not hurry
    brass = paint('#a08040', 'metal', rough=0.36, wash=1.0)
    t = add(c, (0, -0.09, 0.26))
    it.add(kit.join([tube([t, add(t, (0, 0, 0.07)), add(t, (0, -0.012, 0.105)), add(t, (0, -0.05, 0.11))], [0.017, 0.016, 0.016, 0.012], seg=10, samples=4), limb(add(t, (0, 0.0, 0.055)), add(t, (0, 0.05, 0.055)), 0.009, 0.009, seg=8), limb(add(t, (-0.035, 0.052, 0.055)), add(t, (0.035, 0.052, 0.055)), 0.0095, 0.0095, seg=8)], 'tap'), brass, 0.9)
    d = add(t, (0, -0.095, 0.11))
    it.pivot('drop', d)
    it.add(lathe([(0, -0.02), (0.012, -0.015), (0.0155, -0.003), (0.009, 0.014), (0, 0.032)], c=d, seg=12), paint('#8fc4dc', 'gem', rough=0.05, emit=0.35), 0.8, move='drop')
    # below: a plank with a strap, and the pan, always full
    it.add(kit.join([box((0, 0.325, 0.02), (0.36, 0.03, 0.74), rot=(0.05, 0, 0), bevel=0.006)], 'plank'), wood, 0.6)
    it.add(kit.join([tube([(-0.19, 0.31, 0.2), (-0.16, 0.36, 0.2), (0, 0.42, 0.2), (0.16, 0.36, 0.2), (0.19, 0.31, 0.2)], 0.009, seg=8, samples=4, sq=2.8)] + [tube([(-0.19, 0.33, -0.12), (-0.1, 0.375, -0.12), (0.04, 0.37, -0.1), (0.1, 0.35, -0.02)], 0.009, seg=8, samples=4, sq=2.8)], 'straps'), paint('#6b4024', 'leather', wash=1.0), 0.9)
    it.add(lathe([(0, 0.0), (0.12, 0.0), (0.155, 0.055), (0.165, 0.06), (0.15, 0.062), (0.112, 0.012), (0, 0.012)], c=(0, 0.0, 0.3), seg=28), paint('#7d7f86', 'metal', rough=0.45, wash=1.0), 0.8)
    it.add(lathe([(0, 0.05), (0.143, 0.05)], c=(0, 0, 0.3), seg=22), paint('#2a4250', 'gem', rough=0.05), 0.3)
    it.finish()


@recipe('cell_bars')
def cell_bars():
    it = Piece('cell_bars', tris=4200, turn=(0, 0, 0.35))
    rust, dark = rusty('#5e4a3e'), iron()
    H = 1.1
    bar = lambda x, y0=0.03, y1=H, z=0.0, r=0.0165: limb((x, y0, z), (x, y1, z), r, r, seg=8, rings=3)
    g0, g1 = 0.12, 0.74  # the gateway
    fixed = [bar(-0.9 + i * 0.125) for i in range(1, 8)] + [bar(0.855)]
    fixed[2] = tube([(-0.525, 0.03, 0), (-0.55, 0.45, 0.05), (-0.555, 0.62, 0.06), (-0.525, H, 0)], 0.0165, seg=8, samples=4)  # one gave a little
    fixed += [box((x, H / 2 + 0.01, 0), (0.055, H + 0.02, 0.055), bevel=0.008) for x in (-0.91, g0 - 0.03, g1 + 0.03, 0.91)]
    fixed += [box((0, H, 0), (1.88, 0.05, 0.06), bevel=0.008), box(((-0.91 + g0) / 2, 0.03, 0), (0.91 + g0, 0.05, 0.06), bevel=0.008), box(((0.91 + g1) / 2, 0.03, 0), (0.91 - g1, 0.05, 0.06), bevel=0.008), box(((-0.91 + g0) / 2, 0.55, 0), (0.88 + g0, 0.035, 0.04), bevel=0.006), box(((0.91 + g1) / 2, 0.55, 0), (0.91 - g1, 0.035, 0.04), bevel=0.006)]
    it.add(kit.join(fixed, 'bars'), rust, 1.8)
    it.add(kit.join([spike((-0.85 + i * 0.17, H + 0.02, 0), (0, 1, 0), 0.085, 0.024, 6) for i in range(11)], 'spikes'), rust, 0.8)
    it.add(kit.join([stone((x, 0.04, 0), (0.17, 0.09, 0.2), seed=i + 3) for i, x in enumerate((-0.85, g0 - 0.03, 0.84))], 'feet'), paint(STONE, 'stone', dirt=0.3), 0.8)
    # the gate, left open
    w = g1 - g0 - 0.03
    gate = [bar(w * (i + 0.5) / 4, 0.07, H - 0.05, r=0.014) for i in range(4)] + [box((x, H / 2 + 0.01, 0), (0.04, H - 0.08, 0.035), bevel=0.006) for x in (0.02, w - 0.02)] + [box((w / 2, y, 0), (w, 0.04, 0.035), bevel=0.006) for y in (0.075, 0.55, H - 0.05)]
    parts = [it.add(kit.join(gate, 'gate'), rust, 1.5)]
    parts.append(it.add(kit.join([box((w - 0.05, 0.55, 0), (0.12, 0.15, 0.055), bevel=0.01), ball((w - 0.05, 0.565, 0.032), 0.013, sub=2), box((w - 0.05, 0.545, 0.03), (0.01, 0.035, 0.012)), box((w + 0.015, 0.55, 0), (0.05, 0.03, 0.02), bevel=0.004)], 'lock'), dark, 0.7))
    f.tilt(parts, rot=(0, -0.62, 0.0), at=(g0 + 0.015, 0, 0.02))
    # the key broke off in it; the bench chain nobody undid
    it.add(kit.join([ring((-0.65, 0.5, 0.03), 0.036, 0.009, rot=(0.3, 0, 0), seg=16), chain([(-0.65, 0.47, 0.04), (-0.62, 0.25, 0.07), (-0.56, 0.02, 0.13), (-0.42, 0.018, 0.17)], 0.055, 0.036, 0.0085), ring((-0.37, 0.018, 0.18), 0.05, 0.012, seg=18)], 'chain'), dark, 1.2)
    it.finish()


@recipe('feeding_trough')
def feeding_trough():
    it = Piece('feeding_trough', tris=2700, turn=(0, 0, 0.35))
    rock = paint('#8a8172', 'stone', wash=1.0, dirt=0.4)
    o = stone((0, 0.23, 0), (1.76, 0.36, 0.6), seed=3, rough=0.012, voxel=0.017)
    kit.deform(o, lambda p: (p[0] * (0.94 + 0.16 * p[1]), p[1], p[2] * (0.86 + 0.34 * p[1])))
    cutter = box((0, 0.36, 0), (1.56, 0.4, 0.42), bevel=0.05)
    kit.deform(cutter, lambda p: (p[0], p[1], p[2] * (0.7 + 0.75 * max(0, p[1] - 0.16))))
    kit.cut(o, cutter)
    kit.remesh(o, 0.014, 1)
    kit.cut(o, f.boulder((0.86, 0.42, 0.27), 0.11, seed=4))  # a corner gone
    claws = []
    for x, z, n, lean in ((-0.52, 0.27, 4, 0.06), (0.22, 0.27, 5, -0.05), (0.52, 0.27, 3, 0.03), (-0.1, -0.27, 4, 0.05)):
        for j in range(n):
            q, s = x + j * 0.042, math.copysign(1, z)
            kit.crease(o, (q, 0.42, z - s * 0.08), (q + lean * 0.3, 0.42, z + s * 0.04), 0.016, 0.026)
            kit.crease(o, (q + lean * 0.3, 0.41, z + s * 0.035), (q + lean, 0.41 - 0.16 - 0.02 * (j % 2), z + s * 0.02), 0.015, 0.024)
            claws.append(limb((q + lean * 0.3, 0.4, z + s * 0.027), (q + lean, 0.27 - 0.02 * (j % 2), z + s * 0.008), 0.0055, 0.003, seg=5, rings=3))
    it.add(o, rock, 1.8)
    it.add(kit.join(claws, 'claws'), paint('#3f372e', 'stone', wash=0.2), 0.0)
    it.add(kit.join([stone((x, 0.04, 0), (0.24, 0.09, 0.56), seed=8 + int(x)) for x in (-0.56, 0.56)], 'feet'), paint(DARK, 'stone'), 0.6)
    # what is left in it, dried and cracked
    crust = sheet(lambda u, v: ((u - 0.5) * 1.55, 0.225 + 0.035 * math.sin(u * 5 + 1) + 0.012 * math.sin(u * 23 + v * 9) + 0.07 * abs(2 * v - 1) ** 4, (v - 0.5) * 0.43), 70, 18, 0.02)
    kit.noise_displace(crust, 0.02, 0.035, 5)
    it.add(crust, paint('#7a6238', 'bone', wash=1.0, vary=0.18), 1.1)
    it.add(kit.join([f.boulder((x, 0.255, z), r, seed=i, n=9) for i, (x, z, r) in enumerate(((-0.4, 0.05, 0.04), (-0.32, -0.07, 0.03), (0.3, 0.04, 0.035), (0.55, -0.06, 0.03)))], 'lumps'), paint('#94784a', 'bone', wash=1.0), 0.5)
    it.add(f.bone((-0.08, 0.27, 0.06), (0.16, 0.3, -0.08), 0.022), paint(BONE, 'bone', wash=1.0), 0.6)
    it.finish()


@recipe('execution_block')
def execution_block():
    it = Piece('execution_block', tris=3300, turn=(0, 0, 0.4))
    wood = paint('#6d5238', 'wood', wash=1.0, scale=0.8, dirt=0.3)
    z0 = -0.12
    o = lathe([(0, 0), (0.27, 0), (0.245, 0.06), (0.235, 0.3), (0.245, 0.42), (0.235, 0.435), (0, 0.435)], seg=48)
    kit.transform(o, scale=(1.25, 1, 0.9))
    kit.remesh(o, 0.012, 1)
    for x, s in ((0, 1), ):  # hollowed for the neck, and for the chin
        kit.cut(o, limb((x, 0.46, -0.4), (x, 0.46, 0.4), 0.115, 0.115, sq=0.85, seg=24))
    for j, (x, z, a) in enumerate(((0.19, 0.04, 0.3), (-0.2, -0.05, -0.2), (0.21, -0.09, 0.1), (-0.18, 0.08, 0.5))):  # old strokes
        kit.crease(o, (x - 0.05, 0.436, z - 0.05 * a), (x + 0.05, 0.436, z + 0.05 * a), 0.02, 0.03)
    kit.noise_displace(o, 0.01, 0.07, 4)
    it.add(kit.transform(o, at=(-0.06, 0, z0)), wood, 1.4)
    it.add(kit.join([kit.transform(ring((0, y, 0), 0.243, 0.0115, seg=40, flat=2.2), scale=(1.25, 1, 0.9), at=(-0.06, 0, z0)) for y in (0.09, 0.3)], 'hoops'), rusty(), 0.8)
    stain = kit.join([limb((-0.06 + dx, 0.352 + dy, z0 - 0.1), (-0.06 + dx * 1.3, 0.35 + dy, z0 + 0.15), 0.02, 0.012, sq=0.3, hint=(0, 1, 0)) for dx, dy in ((0, 0.0), (0.045, 0.006), (-0.04, 0.005))], 'stain')
    it.add(stain, paint('#3a201a', 'wood', wash=0.5, edge=0), 0.0)
    # the axe, its beard sunk in the edge
    steel, haft = paint('#8d9097', 'metal', rough=0.36, wash=1.0), paint('#8a6238', 'wood', edge=0.8)
    head = plate([(-0.03, 0.045), (0.03, 0.045), (0.05, 0.075), (0.115, 0.155), (0.155, 0.16), (0.172, 0.05), (0.165, -0.06), (0.14, -0.13), (0.1, -0.12), (0.06, -0.05), (0.03, -0.035), (-0.03, -0.035)], 0.036, bevel=0.004)
    kit.deform(head, lambda p: (p[0], p[1], p[2] * max(0.06, 1 - max(0, p[0]) / 0.17)))
    axe = [it.add(head, steel, 1.2), it.add(tube([(0, 0.09, 0), (0, -0.2, 0), (-0.025, -0.5, 0), (-0.01, -0.68, 0)], [0.017, 0.016, 0.0165, 0.022], seg=9, sq=1.3, samples=5), haft, 1.0)]
    # (the blade looks down, the haft rises to the back and the side)
    f.tilt(axe, rot=(0, 0, -PI / 2))
    f.tilt(axe, rot=(0, 0.25, -0.0))
    f.tilt(axe, rot=(0.0, 0.0, -0.95), at=(0.185, 0.555, z0 + 0.02))
    # a basket of withies, straw in it, waiting
    c = (0.02, 0, 0.29)
    prof = lambda t: 0.125 + 0.035 * t
    weave = []
    for i in range(9):
        t = i / 8
        r = prof(t)
        weave.append(tube([(c[0] + math.cos(q) * r * (1 + 0.035 * math.sin(q * 9 + i * PI)), 0.015 + 0.17 * t, c[2] + math.sin(q) * r * (1 + 0.035 * math.sin(q * 9 + i * PI))) for q in [j / 36 * TAU for j in range(37)]], 0.0115, seg=5, samples=1))
    wicker = paint('#a07c48', 'wood', wash=1.0, edge=0.8)
    it.add(kit.join([lathe([(0, 0.0), (0.12, 0.0), (0.158, 0.185), (0.142, 0.185), (0.11, 0.02), (0, 0.02)], c=c, seg=28)], 'basket'), paint('#6b4f2c', 'wood', wash=1.0), 0.9)
    it.add(kit.join(weave, 'weave'), wicker, 0.0)
    it.add(kit.join([ring(add(c, (0, 0.187, 0)), 0.155, 0.014, seg=32)] + [tube([add(c, (s * 0.155, 0.185, -0.035)), add(c, (s * 0.175, 0.235, 0)), add(c, (s * 0.155, 0.185, 0.035))], 0.009, seg=6, samples=4) for s in (-1, 1)], 'lip'), wicker, 0.9)
    it.add(kit.noise_displace(ball(add(c, (0, 0.12, 0)), 0.13, sq=(1, 0.32, 1)), 0.03, 0.025, 2), hay(), 0.5)
    it.add(straw([add(c, (math.cos(a) * 0.09, 0.165, math.sin(a) * 0.09)) for a in [i * 0.8 for i in range(12)]], 0.05), hay(), 0.6)
    it.finish()


# ---------------------------------------------------------------- churchyards


EARTH, TURF = '#4a3b2c', '#56602f'


def mound(it, c, sx, sz, h, color=EARTH, seed=1, detail=0.8, rough=0.03):
    """A low heap of earth or turf, flat on the floor."""
    o = kit.remesh(ball(c, 1.0, sq=(sx, h, sz), sub=5), max(0.014, max(sx, sz) / 50), 0)
    kit.noise_displace(kit.noise_displace(o, rough, 0.09, seed), rough * 0.5, 0.03, seed + 3)
    kit.deform(o, lambda p: (p[0], max(0, p[1]), p[2]))
    it.add(o, paint(color, 'fur' if color == TURF else 'stone', wash=1.0, vary=0.14), detail)


def grass(spots, seed=1, h=0.09):
    """Tufts of long grass."""
    rnd = random.Random(seed)
    out = []
    for x, y, z in spots:
        for _ in range(7):
            a, l = rnd.uniform(0, TAU), h * rnd.uniform(0.7, 1.3)
            dx, dz = math.cos(a) * l * 0.45, math.sin(a) * l * 0.45
            out.append(tube([(x + dx * 0.15, y - 0.01, z + dz * 0.15), (x + dx * 0.5, y + l * 0.65, z + dz * 0.5), (x + dx, y + l * 0.95, z + dz)], [0.006, 0.0055, 0.001], seg=4, samples=2))
    return kit.join(out, 'grass')


def green():
    return paint('#6c7236', 'cloth', wash=0.8, vary=0.2)


@recipe('headstone_row')
def headstone_row():
    it = Piece('headstone_row', tris=2700, turn=(0, 0, 0.35))
    rock, slate = paint('#8b877b', 'stone', wash=1.0, dirt=0.35), paint('#5f6468', 'stone', wash=1.0, dirt=0.35)
    mound(it, (-0.45, 0, 0.1), 0.44, 0.34, 0.08, TURF, 2)
    mound(it, (0.47, 0, 0.12), 0.42, 0.33, 0.07, TURF, 3)

    def shaped(outline, thick, seed):
        o = kit.remesh(plate(outline, thick, bevel=0.012), 0.0125, 1)
        return kit.noise_displace(kit.noise_displace(o, 0.01, 0.09, seed), 0.006, 0.03, seed + 1)

    ochre, sage = paint('#a8903c', 'stone', wash=0.8, vary=0.25), paint('#93a489', 'stone', wash=0.8, vary=0.2)

    def lichened(o, seed):
        """Marks rounds of lichen on a stone, each with a ragged edge."""
        rnd = random.Random(seed)
        spots = [(rnd.uniform(-0.2, 0.2), rnd.uniform(0.08, 0.66), rnd.uniform(0.028, 0.075), 1 + j % 2) for j in range(13)]
        a = kit.coords(o)
        for p in o.data.polygons:
            c = a[list(p.vertices)].mean(axis=0)
            for x, y, r, m in spots:
                dx, dy = c[0] - x, c[2] - y
                if math.hypot(dx, dy) < r * (1 + 0.22 * math.sin(5 * math.atan2(dy, dx) + x * 40)):
                    p.material_index = m
        return o
    # one with a round head and a winged hourglass; one pointed, broken at the shoulder
    a = [(-0.25, -0.05), (0.25, -0.05), (0.25, 0.58), (0.21, 0.6)] + [(math.cos(i / 14 * PI) * 0.19, 0.6 + math.sin(i / 14 * PI) * 0.19) for i in range(15)] + [(-0.21, 0.6), (-0.25, 0.58)]
    carve = [limb((k * 0.05, 0.7, 0.06), (0, 0.63, 0.06), 0.03, 0.008, sq=0.5, seg=8) for k in ()]
    carve += [plate([(-0.04, 0.05), (0.04, 0.05), (0.006, 0), (0.04, -0.05), (-0.04, -0.05), (-0.006, 0)], 0.02, at=(0, 0.655, 0.062))]
    carve += [limb((k * 0.045, 0.67 - j * 0.02, 0.06), (k * (0.155 - 0.025 * j), 0.695 - j * 0.035, 0.058), 0.014, 0.006, sq=0.5, seg=7, rings=3) for k in (-1, 1) for j in range(3)]
    first = [it.add(lichened(shaped(a, 0.12, 2), 11), [rock, ochre, sage], 1.3), it.add(kit.join(carve, 'carving'), rock, 0.7)]
    rnd = random.Random(4)
    worn = []
    for r in range(4):  # what is left of a name
        x = -0.17
        while x < 0.16:
            w = rnd.uniform(0.012, 0.05)
            if rnd.random() < 0.62:
                worn.append(limb((x, 0.5 - r * 0.07, 0.061), (x + w, 0.5 - r * 0.07 + rnd.uniform(-0.004, 0.004), 0.061), 0.0065, 0.005, seg=5, rings=2))
            x += w + 0.018
    first.append(it.add(kit.join(worn, 'name'), paint('#4d4a42', 'stone', wash=0.2), 0.0))
    f.tilt(first, rot=(-0.13, 0.12, 0.13), at=(-0.44, 0.02, -0.18))
    b = [(-0.23, -0.05), (0.23, -0.05), (0.24, 0.42), (0.17, 0.5), (0.1, 0.53), (0.075, 0.68), (0.0, 0.8), (-0.14, 0.68), (-0.23, 0.52)]
    o = shaped(b, 0.1, 7)
    second = [it.add(lichened(o, 23), [slate, ochre, sage], 1.2)]
    cross = [limb((0.0, 0.25, 0.05), (0, 0.62, 0.05), 0.02, 0.02, sq=0.7, seg=7), limb((-0.1, 0.5, 0.05), (0.1, 0.5, 0.05), 0.02, 0.02, sq=0.7, seg=7), ring((0, 0.5, 0.052), 0.07, 0.011, rot=(PI / 2, 0, 0), seg=24)]
    second.append(it.add(kit.join(cross, 'cross'), slate, 0.7))
    f.tilt(second, rot=(0.1, -0.18, -0.2), at=(0.44, 0.02, -0.17))
    chip = kit.noise_displace(plate([(-0.09, -0.07), (0.08, -0.06), (0.09, 0.03), (-0.03, 0.1)], 0.09, bevel=0.01), 0.008, 0.05, 2)
    it.add(kit.transform(chip, rot=(-PI / 2 + 0.2, 0, 0.4), at=(0.74, 0.07, 0.06)), slate, 0.6)
    f.moss(it, [((-0.62, 0.05, -0.1), 0.1), ((0.3, 0.05, -0.08), 0.09), ((-0.1, 0.03, 0.1), 0.08)])
    it.add(grass([(-0.7, 0.03, -0.08), (-0.2, 0.03, -0.08), (0.2, 0.03, -0.1), (0.68, 0.03, -0.12), (-0.5, 0.07, 0.25), (0.6, 0.06, 0.28)]), green(), 1.2)
    it.finish()


@recipe('celtic_cross')
def celtic_cross():
    it = Piece('celtic_cross', tris=2700, turn=(0, 0, 0.35))
    rock = paint('#8f8b7e', 'stone', wash=1.0, edge=0.7, dirt=0.35)
    it.add(stone((0, 0.05, 0), (0.86, 0.1, 0.74), seed=1), rock, 0.6)
    it.add(stone((0, 0.145, 0), (0.66, 0.1, 0.56), seed=2), rock, 0.6)
    it.add(stone((0, 0.24, 0), (0.48, 0.1, 0.4), seed=3), rock, 0.6)
    y = 0.96
    shape = [box((0, 0.72, 0), (0.17, 0.98, 0.115), bevel=0.014), box((0, y, 0), (0.6, 0.15, 0.105), bevel=0.014)]
    kit.deform(shape[0], lambda p: (p[0] * (1.22 - 0.3 * p[1]), p[1], p[2] * (1.25 - 0.3 * p[1])))
    rim_ = lathe([(0.17, -0.037), (0.225, -0.037), (0.225, 0.037), (0.17, 0.037), (0.17, -0.037)], rot=(PI / 2, 0, 0), seg=48)
    shape.append(kit.transform(rim_, at=(0, y, 0)))
    shape += [ball((sx * 0.105, y + sy * 0.105, 0), 0.035, sq=(1, 1, 1.2), sub=2) for sx in (-1, 1) for sy in (-1, 1)]
    o = kit.fuse(shape, 0.011, 1)
    kit.noise_displace(o, 0.007, 0.06, 3)
    parts = [it.add(o, rock, 1.6)]
    # knotwork: two cords crossing down the shaft and out along the arms
    knots = []
    for z in (1, -1):
        for ph in (0, PI):
            knots.append(tube([(math.sin(t * 5.0 * PI + ph) * 0.05 * (1.2 - 0.3 * (0.33 + 0.5 * t)), 0.33 + 0.5 * t, z * (0.0625 * (1.25 - 0.3 * (0.33 + 0.5 * t)) - 0.0) + z * 0.004 * math.cos(t * 10 * PI + ph)) for t in [i / 40 for i in range(41)]], 0.0125, seg=6, samples=1))
            for s in (-1, 1):
                knots.append(tube([(s * (0.1 + 0.18 * t), y + math.sin(t * 2.5 * PI + ph) * 0.042, z * 0.054) for t in [i / 16 for i in range(17)]], 0.0115, seg=6, samples=1))
        knots += [ring((0, y, z * 0.054), 0.05, 0.013, rot=(PI / 2, 0, 0), seg=24), ball((0, y, z * 0.054), 0.024, sq=(1, 1, 0.7), sub=2)]
    parts.append(it.add(kit.join(knots, 'knots'), paint('#a39f90', 'stone', wash=0.8), 0.0 + 1.0))
    f.tilt(parts, rot=(0.0, 0.0, 0.045), pivot=(0, 0.25, 0))
    f.moss(it, [((-0.3, 0.1, 0.25), 0.09), ((0.18, 0.2, 0.2), 0.07), ((0.25, y + 0.075, 0.0), 0.05), ((-0.17, 0.29, -0.05), 0.05)])
    # ivy climbing one side
    stem = [(0.36, 0.0, 0.3), (0.26, 0.12, 0.26), (0.15, 0.3, 0.12), (0.03, 0.46, 0.085), (0.1, 0.6, 0.075), (0.02, 0.74, 0.07), (-0.07, 0.84, 0.07), (-0.16, 0.93, 0.065)]
    it.add(tube(stem, [0.011, 0.01, 0.009, 0.008, 0.007, 0.006, 0.005, 0.003], seg=6, samples=4), paint('#4d3a29', 'wood'), 0.5)
    ivy = paint('#3f5a2c', 'cloth', wash=0.8, vary=0.2, edge=0.7)
    path = [kit.F(p) for p in kit._spline([kit.V(p) for p in stem], 4)]
    rnd = random.Random(3)
    leaves = [plate([(0, -0.03), (0.032, -0.008), (0.018, 0.012), (0, 0.04), (-0.018, 0.012), (-0.032, -0.008)], 0.006, at=add(p, (rnd.uniform(-0.04, 0.04), rnd.uniform(-0.01, 0.02), 0.016)), rot=(rnd.uniform(-0.6, 0.1), rnd.uniform(-0.5, 0.5), rnd.uniform(-1.6, 1.6))) for p in path for _ in range(1)]
    it.add(kit.join(leaves, 'ivy'), ivy, 1.3)
    it.finish()


@recipe('open_grave')
def open_grave():
    it = Piece('open_grave', tris=2900, turn=(0, 0, 0.35))
    earth = paint(EARTH, 'stone', wash=1.0, vary=0.12)
    # the lip of turf round the pit; the pit itself is only darkness going down to the floor
    X, Z, zc = 0.66, 0.2, 0.2

    turf = box((0, 0.028, 0.155), (1.84, 0.075, 0.58), bevel=0.02)
    kit.cut(turf, box((0, 0.05, zc), (2 * X, 0.3, 2 * Z)))
    kit.remesh(turf, 0.014, 2)
    kit.noise_displace(kit.noise_displace(turf, 0.022, 0.12, 3), 0.01, 0.04, 4)
    kit.deform(turf, lambda p: (max(-0.94, min(0.94, p[0])), max(0.0, p[1]), min(0.465, p[2])))
    it.add(turf, paint(TURF, 'fur', wash=1.0, vary=0.2), 1.3)
    it.add(box((0, 0.006, zc), (2 * X + 0.12, 0.008, 2 * Z + 0.1)), paint('#0c0907', 'stone', wash=0.2, edge=0), 0.5)
    walls = [box((0, 0.034, zc + s * (Z - 0.0)), (2 * X - 0.1, 0.055, 0.03), bevel=0.008) for s in (-1, 1)] + [box((s * (X - 0.02), 0.034, zc), (0.03, 0.055, 2 * Z - 0.08), bevel=0.008) for s in (-1, 1)]
    it.add(kit.noise_displace(kit.join(walls, 'walls'), 0.008, 0.03, 2), paint('#33271c', 'stone', wash=1.0), 0.4)
    # a corner of a lid shows in the dark
    it.add(kit.transform(flat(planked(coffin_shape(1.0, 0.27), 0.012, 3, seed=2, uneven=0.001), (0.02, 0.017, zc)), rot=(0, 0.0, 0)), paint('#4a3626', 'wood', wash=1.0), 0.5)
    # the heap behind
    heap = kit.fuse([ball((-0.1, 0.0, -0.27), 0.5, sq=(1.35, 0.52, 0.36)), ball((-0.42, 0.05, -0.27), 0.3, sq=(1.2, 0.9, 0.55)), ball((0.4, 0.0, -0.25), 0.32, sq=(1.2, 0.62, 0.5))], 0.016, 1)
    kit.noise_displace(kit.noise_displace(heap, 0.045, 0.09, 5), 0.02, 0.028, 7)
    kit.deform(heap, lambda p: (max(-0.94, min(0.94, p[0])), max(0, p[1]), max(-0.46, p[2])))
    it.add(heap, earth, 1.5)
    rnd = random.Random(8)
    it.add(kit.join([f.boulder((x, r * 0.6 + y, z), r, seed=i, n=9) for i, (x, y, z, r) in enumerate([(rnd.uniform(-0.8, 0.8), 0.0, rnd.uniform(-0.12, -0.04), rnd.uniform(0.02, 0.045)) for _ in range(9)] + [(-0.86, 0, 0.1, 0.04), (0.88, 0, 0.3, 0.035)])], 'clods'), earth, 0.8)
    # the shovel, driven in and left
    wood = paint('#8a6238', 'wood', edge=0.8)
    sh = [it.add(kit.join([limb((0, 0.2, 0), (0, 0.84, 0), 0.0155, 0.0165, seg=9), limb((-0.065, 0.85, 0), (0.065, 0.85, 0), 0.0165, 0.0165, seg=9)], 'haft'), wood, 0.9)]
    sh.append(it.add(kit.join([sheet(lambda u, v: ((u - 0.5) * 0.2 * (1 if v > 0.35 else 0.35 + 1.86 * v), -0.05 + 0.27 * v, 0.022 - 0.09 * (u - 0.5) ** 2), 10, 12, 0.01), limb((0, 0.2, 0.01), (0, 0.32, 0.004), 0.022, 0.019, seg=9)], 'blade'), paint('#77757a', 'metal', rough=0.45, wash=1.0), 0.8))
    f.tilt(sh, rot=(-0.12, 0.35, -0.3), at=(0.24, 0.14, -0.22))
    it.add(grass([(-0.86, 0.02, 0.36), (0.88, 0.02, 0.05), (0.85, 0.02, 0.42), (-0.5, 0.05, 0.45), (0.25, 0.05, 0.455)], 3, 0.08), green(), 0.9)
    it.finish()


@recipe('family_vault')
def family_vault():
    it = Piece('family_vault', tris=4200, turn=(0, 0, 0.4))
    rock, pale = paint('#77736a', 'stone', wash=1.0, dirt=0.4), paint('#98927f', 'stone', wash=1.0, edge=0.7, dirt=0.2)
    it.add(stone((0, 0.05, 0), (1.88, 0.1, 1.86), seed=1), rock, 0.6)
    it.add(stone((0, 0.13, 0.62), (0.8, 0.09, 0.5), seed=2), rock, 0.5)
    H, zf = 0.86, 0.56
    walls = box((0, 0.1 + H / 2, -0.12), (1.5, H, 1.34), bevel=0.01)
    kit.remesh(walls, 0.03, 0)
    kit.noise_displace(walls, 0.01, 0.12, 4)
    kit.cut(walls, box((0, 0.42, zf), (0.52, 0.66, 0.5)))
    kit.cut(walls, kit.transform(lathe([(0, -0.25), (0.26, -0.25), (0.26, 0.25), (0, 0.25)], rot=(PI / 2, 0, 0), seg=36), at=(0, 0.7496, zf)))
    it.add(walls, rock, 1.1)
    it.add(box((0, 0.5, zf - 0.23), (0.51, 0.8, 0.02)), black(), 0.4)
    # courses of stone, scored in
    seams = [box((0, y, zf - 0.008), (1.5, 0.007, 0.01)) for y in (0.32, 0.53, 0.74)] + [box((s * 0.748, y, -0.12), (0.01, 0.007, 1.33)) for s in (-1, 1) for y in (0.32, 0.53, 0.74)]
    seams += [box((s * x, y, zf - 0.008), (0.007, 0.2, 0.01)) for s in (-1, 1) for x, y in ((0.52, 0.22), (0.42, 0.43), (0.56, 0.64), (0.44, 0.85))]
    seams += [box((s * 0.748, y, z), (0.01, 0.2, 0.007)) for s in (-1, 1) for y, zs in ((0.22, (-0.5, -0.1, 0.3)), (0.43, (-0.35, 0.1)), (0.64, (-0.5, -0.1, 0.3)), (0.85, (-0.3, 0.15))) for z in zs]
    it.add(kit.join(seams, 'seams'), paint('#38342e', 'stone', wash=0.2), 0.0)
    for s in (-1, 1):  # two columns, and the porch's roof
        it.add(lathe([(0, 0.17), (0.085, 0.17), (0.085, 0.21), (0.06, 0.24), (0.055, 0.6), (0.05, 0.86), (0.08, 0.9), (0.09, 0.95), (0, 0.95)], c=(s * 0.41, 0, 0.66), seg=18), pale, 0.7)
    it.add(stone((0, 0.99, -0.08), (1.7, 0.09, 1.6), seed=5), pale, 0.8)
    it.add(plate([(-0.74, 0), (0.74, 0), (0.0, 0.27)], 1.44, at=(0, 1.03, -0.1), bevel=0.01), rock, 0.7)
    slope = math.atan2(0.29, 0.8)
    roof = []
    for s in (-1, 1):  # stone slates, one slipped
        for j in range(4):
            for i in range(3):
                t = (i + 0.5) / 3
                o = stone((0, 0, 0), (0.31, 0.045, 0.385), seed=i * 4 + j + (s > 0) * 13, rough=0.007)
                kit.transform(o, rot=(0, 0.13 * (s > 0 and i == 2 and j == 3), -s * (slope - 0.07)))
                roof.append(kit.transform(o, at=(s * (0.05 + 0.8 * t + 0.03 * (s > 0 and i == 2 and j == 3)), 1.045 + 0.3 * (1 - t) + 0.015, -0.08 + (j - 1.5) * 0.39)))
    roof.append(limb((0, 1.345, -0.86), (0, 1.35, 0.7), 0.045, 0.045, seg=8, rings=4))
    it.add(kit.join(roof, 'roof'), paint('#6a675f', 'stone', wash=1.0, edge=0.8), 1.6)
    mark = kit.join([ring((0, 1.13, 0.675), 0.07, 0.013, rot=(PI / 2, 0, 0), seg=26), limb((0, 1.075, 0.675), (0, 1.185, 0.675), 0.012, 0.012, seg=6), limb((-0.055, 1.13, 0.675), (0.055, 1.13, 0.675), 0.012, 0.012, seg=6)] + [tube([(k * 0.1, 1.11, 0.675), (k * 0.25, 1.12, 0.675), (k * 0.42, 1.075, 0.675)], [0.02, 0.016, 0.005], seg=7) for k in (-1, 1)], 'mark')
    it.add(mark, pale, 0.7)
    # urns at the corners: one has lost its lid, one lies on the step
    urn = [(0, 0), (0.06, 0), (0.05, 0.02), (0.03, 0.045), (0.085, 0.11), (0.095, 0.155), (0.06, 0.19), (0.075, 0.205), (0.045, 0.23), (0.015, 0.25), (0.02, 0.27), (0, 0.285)]
    for x, z, lidless in ((-0.72, 0.62, False), (0.72, 0.62, True), (-0.72, -0.76, False), (0.72, -0.76, False)):
        it.add(lathe(urn if not lidless else urn[:8] + [(0.062, 0.2), (0, 0.16)], c=(x, 1.03, z), seg=20), pale, 0.7)
    # the gate: bars, a chain, a lock
    bars = [limb((x, 0.12, zf - 0.09), (x, 0.74 + math.sqrt(max(0, 0.25 ** 2 - x * x)), zf - 0.09), 0.0135, 0.0135, seg=7, rings=2) for x in (-0.21, -0.14, -0.07, 0.0, 0.07, 0.14, 0.21)] + [box((0, y, zf - 0.09), (0.5, 0.032, 0.026), bevel=0.005) for y in (0.17, 0.46, 0.73)]
    it.add(kit.join(bars, 'gate'), rusty(), 1.6)
    it.add(kit.join([chain([(-0.1, 0.53, zf - 0.06), (-0.04, 0.45, zf - 0.045), (0.05, 0.44, zf - 0.045), (0.11, 0.53, zf - 0.06)], 0.05, 0.034, 0.008), box((0.01, 0.37, zf - 0.045), (0.075, 0.085, 0.035), bevel=0.01)], 'chain'), iron(), 0.8)
    # ivy down one corner
    rnd = random.Random(5)
    leaves = []
    for _ in range(46):
        t = rnd.random() ** 1.4
        side = rnd.random() < 0.55
        y = 1.0 - 0.75 * t
        w = 0.42 * (1 - 0.75 * t)
        p = (-0.765 + rnd.random() * w, y, zf + 0.012) if side else (-0.765, y, zf - rnd.random() * w)
        leaves.append(plate([(0, -0.045), (0.045, -0.01), (0.026, 0.018), (0, 0.055), (-0.026, 0.018), (-0.045, -0.01)], 0.008, at=p, rot=(rnd.uniform(-0.5, 0), (0 if side else -PI / 2) + rnd.uniform(-0.4, 0.4), rnd.uniform(-2.4, 2.4))))
    it.add(kit.join(leaves, 'ivy'), paint('#3f5a2c', 'cloth', wash=0.8, vary=0.2, edge=0.7), 1.3)
    f.moss(it, [((0.7, 0.1, 0.8), 0.1), ((-0.8, 0.1, 0.75), 0.1)])
    it.finish()


@recipe('dead_tree_noose')
def dead_tree_noose():
    it = Piece('dead_tree_noose', tris=3400, turn=(0, 0, 0.3))
    bark = paint('#3b332d', 'wood', wash=1.0, edge=0.8, scale=0.8)
    trunk = [(-0.12, -0.02, 0), (-0.14, 0.2, 0.02), (-0.08, 0.45, 0.0), (-0.12, 0.72, -0.03), (-0.05, 0.98, -0.02), (-0.12, 1.22, 0.02), (-0.2, 1.42, 0.0)]
    br = [tube(trunk, [0.12, 0.085, 0.072, 0.066, 0.052, 0.032, 0.004], seg=12, samples=5)]

    def limb_(pts, r):
        n = len(pts)
        br.append(tube(pts, [r * (1 - i / (n - 1)) ** 0.8 + 0.003 for i in range(n)], seg=8, samples=4))
    limb_([(-0.1, 0.68, -0.02), (0.05, 0.86, 0.03), (0.2, 0.96, 0.06), (0.34, 0.99, 0.07), (0.45, 1.08, 0.05)], 0.05)
    limb_([(0.2, 0.96, 0.06), (0.25, 1.1, 0.02), (0.22, 1.24, -0.03), (0.3, 1.36, -0.03)], 0.026)
    limb_([(0.34, 0.99, 0.07), (0.42, 0.95, 0.12), (0.46, 0.86, 0.14)], 0.018)
    limb_([(-0.07, 0.95, -0.02), (0.04, 1.12, -0.12), (0.08, 1.3, -0.16), (0.03, 1.42, -0.2)], 0.034)
    limb_([(-0.1, 0.6, -0.02), (-0.28, 0.76, -0.06), (-0.36, 0.92, -0.02), (-0.46, 1.0, -0.06)], 0.04)
    limb_([(-0.33, 0.86, -0.04), (-0.34, 1.02, -0.12), (-0.42, 1.18, -0.14)], 0.02)
    limb_([(-0.12, 1.2, 0.02), (-0.28, 1.28, 0.1), (-0.34, 1.4, 0.12)], 0.02)
    limb_([(0.08, 1.3, -0.16), (0.18, 1.38, -0.22)], 0.012)
    limb_([(-0.1, 0.4, 0.0), (0.06, 0.48, 0.05), (0.1, 0.56, 0.06)], 0.026)
    rnd = random.Random(2)
    for i in range(7):
        a = i / 7 * TAU + 0.3
        l = rnd.uniform(0.28, 0.37)
        c, s = math.cos(a), math.sin(a)
        br.append(tube([(-0.13 + c * 0.05, 0.14, s * 0.05), (-0.12 + c * 0.15, 0.05, s * 0.15), (-0.12 + c * l * 0.7 + 0.03, 0.025, s * l * 0.75), (max(-0.45, -0.12 + c * l), 0.0, s * l * 1.05)], [0.055, 0.04, 0.026, 0.006], seg=8, samples=4))
    o = kit.join(br, 'tree')
    kit.noise_displace(o, 0.016, 0.05, 3)
    it.add(o, bark, 2.2)
    it.add(kit.join([ball((-0.05, 0.5, 0.062), 0.032, sq=(0.8, 1.4, 0.5), sub=2)], 'hollow'), black(), 0.0)
    hemp = paint('#a8905c', 'cloth', wash=1.0)
    x = 0.31
    top = (x, 0.985, 0.07)
    it.add(kit.join([ring((x + d, 0.985 + d * 0.2, 0.069), 0.041, 0.0105, rot=(0, 0, PI / 2), seg=16) for d in (-0.02, 0.002, 0.024)], 'knot'), hemp, 0.7)
    m = 'rope'
    it.pivot(m, top)
    end = (x + 0.006, 0.55, 0.115)
    it.add(rope([(x, 0.95, 0.11), (x + 0.004, 0.84, 0.114), (x - 0.002, 0.68, 0.112), end], 0.0125), hemp, 0.9, move=m)
    it.add(kit.join([tube([end, add(end, (math.cos(a) * 0.012, -0.03, math.sin(a) * 0.012)), add(end, (math.cos(a) * 0.03, -0.06 - 0.02 * (i % 2), math.sin(a) * 0.03))], [0.006, 0.005, 0.001], seg=5) for i, a in enumerate([j / 6 * TAU for j in range(6)])], 'fray'), hemp, 0.7, move=m)
    # the rest of it lies where it fell
    loop_ = [(0.24 + math.cos(a) * 0.085, 0.014, 0.24 + math.sin(a) * 0.07) for a in [i / 14 * TAU for i in range(15)]]
    it.add(kit.join([rope(loop_, 0.012, 2), limb((0.155, 0.018, 0.235), (0.06, 0.018, 0.225), 0.021, 0.02, seg=9, rings=6), rope([(0.06, 0.016, 0.225), (-0.02, 0.014, 0.26), (-0.05, 0.014, 0.34)], 0.012)], 'noose'), hemp, 1.1)
    it.finish()


@recipe('iron_fence')
def iron_fence():
    it = Piece('iron_fence', tris=3900, turn=(0, 0, 0.35))
    rust, rock = rusty('#5a4638'), paint('#8b877b', 'stone', wash=1.0, dirt=0.3)
    mound(it, (0, 0, 0), 0.86, 0.4, 0.035, TURF, 4, 0.6, 0.02)
    slab = stone((0, 0.075, 0), (1.34, 0.1, 0.5), seed=5, rough=0.01)
    kit.crease(slab, (0.22, 0.125, -0.3), (0.32, 0.125, 0.0), 0.02, 0.03)
    kit.crease(slab, (0.32, 0.125, 0.0), (0.25, 0.125, 0.3), 0.02, 0.03)
    it.add(slab, rock, 0.9)
    it.add(kit.join([limb((-0.5, 0.127, 0), (0.12, 0.127, 0), 0.03, 0.03, sq=0.5, hint=(0, 1, 0)), limb((-0.28, 0.127, -0.15), (-0.28, 0.127, 0.15), 0.03, 0.03, sq=0.5, hint=(0, 1, 0))], 'cross'), rock, 0.5)
    X, Z, H = 0.88, 0.41, 0.5
    posts, rails, tips = [], [], []

    def rail(pts):
        rails.extend([tube([add(p, (0, y, 0)) for p in pts], 0.0115, seg=6, samples=2, sq=1.3) for y in (0.12, 0.38)])

    def pale(x, z, lean=(0, 0), h=H, tip=True):
        top = (x + lean[0], h, z + lean[1])
        posts.append(limb((x, 0.0, z), top, 0.0115, 0.0105, seg=7, rings=2))
        if tip:
            d = kit.norm(kit.sub(top, (x, 0, z)))
            tips.append(tube([add(top, mul(d, -0.012)), add(top, mul(d, 0.02)), add(top, mul(d, 0.1))], [0.009, 0.022, 0.001], seg=6, samples=3, sq=0.6))
    n = 11
    gone = {(1, 6), (1, 7)}
    for s in (-1, 1):
        for i in range(1, n):
            x = -X + 2 * X * i / n
            if (s, i) in gone:
                continue
            out = 0.07 * math.exp(-((i - 6.5) / 1.6) ** 2) if s == 1 else 0
            lean = (0.05 * (i - 6.5) * (out > 0.02), 0) if s == 1 else (0, 0)
            pale(x, s * Z, (lean[0] * 0.6, out * 0.5))
    for s in (-1, 1):
        for j in range(1, 5):
            pale(s * X, -Z + 2 * Z * j / 5)
    rail([(-X, 0, -Z), (X, 0, -Z)])
    for s in (-1, 1):
        rail([(s * X, 0, -Z), (s * X, 0, Z)])
    rail([(-X, 0, Z), (0.03, 0, Z), (0.1, 0, Z + 0.02), (0.13, -0.03, Z + 0.04)])
    rail([(X, 0, Z), (0.44, 0, Z), (0.38, -0.02, Z + 0.03)])
    for sx in (-1, 1):
        for sz in (-1, 1):
            posts.append(limb((sx * X, 0, sz * Z), (sx * X, H + 0.04, sz * Z), 0.022, 0.02, seg=8, rings=2))
            tips += [ball((sx * X, H + 0.085, sz * Z), 0.036, sub=2), spike((sx * X, H + 0.11, sz * Z), (0, 1, 0), 0.05, 0.012, 6)]
    it.add(kit.join(posts, 'pales'), rust, 2.2)
    it.add(kit.join(rails, 'rails'), rust, 1.6)
    it.add(kit.join(tips, 'spears'), rust, 1.5)
    # two pales out of it lie by the gap
    it.add(kit.join([limb((0.1, 0.045, 0.35), (0.44, 0.13, 0.2), 0.0115, 0.0115, seg=7, rings=2), spike((0.44, 0.13, 0.2), (0.34, 0.085, -0.15), 0.1, 0.018, 6)], 'fallen'), rust, 0.6)
    it.add(grass([(-0.8, 0.0, 0.36), (-0.5, 0.0, 0.38), (0.6, 0.0, 0.37), (0.82, 0.0, -0.3), (-0.8, 0, -0.2), (-0.1, 0, -0.36), (0.72, 0.02, 0.1)], 2, 0.11), green(), 1.3)
    f.moss(it, [((0.5, 0.125, -0.12), 0.09), ((-0.55, 0.125, 0.15), 0.08)])
    it.finish()


@recipe('grave_lantern')
def grave_lantern():
    it = Piece('grave_lantern', tris=3400, turn=(0, 0, 0.35), ghost_share=0.08)
    dark, rock = iron(), paint('#837f74', 'stone', wash=1.0, dirt=0.35)
    mound(it, (0, 0, 0), 0.36, 0.34, 0.07, TURF, 5, 0.6)
    it.add(kit.join([f.boulder((-0.12 + dx, 0.05, -0.05 + dz), r, seed=i + 4, n=12) for i, (dx, dz, r) in enumerate(((0.1, 0.05, 0.075), (-0.09, 0.05, 0.07), (0.0, -0.1, 0.08), (0.02, 0.12, 0.05)))], 'stones'), rock, 0.8)
    # a shepherd's crook, a little out of true
    crook = [(-0.12, 0.0, -0.05), (-0.13, 0.5, -0.05), (-0.11, 1.0, -0.05), (-0.09, 1.22, -0.05), (0.0, 1.34, -0.045), (0.12, 1.32, -0.03), (0.17, 1.22, -0.02), (0.13, 1.14, -0.02), (0.08, 1.17, -0.02)]
    it.add(tube(crook, [0.02, 0.018, 0.0165, 0.0155, 0.015, 0.014, 0.0125, 0.01, 0.006], seg=9, samples=5), dark, 1.3)
    it.add(kit.join([tube([(-0.125, 0.72, -0.05), (-0.06, 0.78, -0.04), (-0.03, 0.72, -0.035), (-0.06, 0.69, -0.04)], [0.009, 0.008, 0.007, 0.004], seg=6), ring((-0.122, 0.7, -0.05), 0.022, 0.008, seg=14, flat=2)], 'curl'), dark, 0.4)
    c = (0.13, 0.74, -0.02)
    P = lambda x, y, z: add(c, (x, y, z))
    w = 0.092
    body = [ring(P(0, 0.375, 0), 0.026, 0.0065, rot=(PI / 2, 0, 0), seg=14), lathe([(0, 0.35), (0.02, 0.345), (0.035, 0.315), (0.09, 0.28), (0.145, 0.245), (0.14, 0.232), (0, 0.24)], c=c, seg=4, rot=(0, PI / 4, 0)), box(P(0, 0.012, 0), (0.22, 0.026, 0.22), bevel=0.006), box(P(0, -0.012, 0), (0.15, 0.025, 0.15), bevel=0.006)]
    body += [limb(P(sx * w, 0.02, sz * w), P(sx * w, 0.24, sz * w), 0.0095, 0.0095, seg=6, rings=2) for sx in (-1, 1) for sz in (-1, 1)]
    body += [limb(P(-w, 0.13, sz * w), P(w, 0.13, sz * w), 0.0055, 0.0055, seg=5, rings=2) for sz in (-1, 1)] + [limb(P(sx * w, 0.13, -w), P(sx * w, 0.13, w), 0.0055, 0.0055, seg=5, rings=2) for sx in (-1, 1)]
    o = kit.join(body, 'lantern')
    it.add(kit.shade_flat(o), dark, 1.8)
    it.ghost(box(P(0, 0.13, 0), (w * 2 - 0.006, 0.205, w * 2 - 0.006)), '#c89a4a', top='#ffe2a0', alpha=0.22, glow=0.25, rough=0.1, flat=True)
    f.candle(it, P(0, 0.024, 0), 0.085, 0.022)
    # the moth, on its round
    m = 'moth'
    it.pivot(m, P(0, 0, 0))
    q = P(0.0, 0.2, 0.25)
    wings = [sheet(lambda u, v: add(q, (k * (0.008 + 0.055 * u * (1 - 0.35 * v)), 0.032 * u * (1 - 0.6 * v) + 0.004, 0.0)) if False else add(q, (0.03 - 0.06 * v + 0.012 * u, 0.008 + 0.04 * u, k * (0.004 + 0.04 * u * (1 - 0.6 * v)))), 4, 4, 0.004) for k in (-1, 1)]
    it.add(kit.join(wings + [limb(add(q, (0.024, 0.008, 0)), add(q, (-0.026, 0.002, 0)), 0.0075, 0.0055, seg=7)] + [tube([add(q, (0.028, 0.01, k * 0.003)), add(q, (0.045, 0.024, k * 0.014))], [0.002, 0.0015], seg=4) for k in (-1, 1)], 'moth'), paint('#a89878', 'cloth', wash=0.8, vary=0.2), 0.9, move=m)
    it.add(grass([(0.22, 0.03, 0.15), (-0.28, 0.03, 0.12), (0.05, 0.04, 0.24), (0.2, 0.03, -0.18)], 6, 0.09), green(), 1.0)
    it.finish()


@recipe('corpse_cart')
def corpse_cart():
    it = Piece('corpse_cart', tris=3800, turn=(0, 0, 0.35))
    wood, dark = paint('#5e4c3a', 'wood', wash=1.0, dirt=0.3), paint('#4a3a2e', 'wood', wash=1.0, dirt=0.3)
    # the bed and its shafts lean forward on two props
    y = 0.42
    n0 = len(it.parts)
    it.add(f.boards((0.1, y, 0), (1.2, 0.035, 0.56), 4, seed=3), wood, 0.9)
    it.add(kit.join([limb((0.7, y - 0.03, s * 0.24), (-0.93, y - 0.03, s * 0.2), 0.026, 0.019, seg=9, rings=5) for s in (-1, 1)] + [box((x, y - 0.03, 0), (0.05, 0.05, 0.58), bevel=0.008) for x in (-0.42, 0.62)] + [limb((-0.87, y - 0.03, -0.21), (-0.87, y - 0.03, 0.21), 0.017, 0.017, seg=8, rings=3)], 'shafts'), dark, 1.1)
    rails = []
    for s in (-1, 1):
        rails += [box((0.1, y + 0.17, s * 0.285), (1.2, 0.05, 0.025), rot=(0, 0, 0.0), bevel=0.006)] + [box((-0.45 + i * 0.275, y + 0.09, s * 0.285), (0.04, 0.2, 0.022), bevel=0.005) for i in range(5)]
    rails += [box((0.69, y + 0.1, 0), (0.025, 0.2, 0.54), bevel=0.006)]
    it.add(kit.join(rails, 'rails'), wood, 1.2)
    bumps = (((-0.25, -0.1), (0.5, -0.05), 0.12, 0.17), ((-0.12, 0.13), (0.55, 0.1), 0.11, 0.13), ((0.0, 0.02), (0.4, 0.05), 0.11, 0.24))

    def load(x, z):
        h = 0.03
        for a, b, r, k in bumps:
            ab = (b[0] - a[0], b[1] - a[1])
            t = max(0, min(1, ((x - a[0]) * ab[0] + (z - a[1]) * ab[1]) / (ab[0] ** 2 + ab[1] ** 2)))
            d = math.hypot(x - a[0] - ab[0] * t, z - a[1] - ab[1] * t)
            h = max(h, k * math.exp(-(d / r) ** 2) * (1 - 0.25 * t) + 0.05 * math.exp(-((x - a[0]) ** 2 + (z - a[1]) ** 2) / 0.006))
        return h
    it.add(pall((0.1, y + 0.13, 0), 1.16, 0.6, 0.19, 0.1, bump=load, nu=80, nv=46, wave=0.016, seed=2), paint('#a89c82', 'cloth', wash=1.0, vary=0.14), 2.3)
    ropes = []
    for x in (-0.12, 0.42):
        pts = [(x, y - 0.02, -0.33), (x, y + 0.1, -0.345)] + [(x, y + 0.14 + load(x - 0.1, z) * 0.98 + 0.012, z) for z in [-0.29 + i * 0.058 for i in range(11)]] + [(x, y + 0.1, 0.345), (x, y - 0.02, 0.33)]
        ropes.append(tube(pts, 0.0115, seg=6, samples=2))
    it.add(kit.join(ropes, 'ropes'), paint('#8a7448', 'cloth', wash=1.0), 0.9)
    # one hand showing
    h = (-0.24, y + 0.0, 0.345)
    hand = [limb((-0.24, y + 0.14, 0.3), (-0.245, y + 0.07, 0.36), 0.034, 0.028), limb((-0.245, y + 0.07, 0.36), (-0.24, y - 0.05, 0.372), 0.027, 0.021), ball((-0.24, y - 0.085, 0.375), 0.03, sq=(1.05, 1.25, 0.6))]
    hand += [limb((-0.24 + dx, y - 0.11, 0.376), (-0.24 + dx * 1.35, y - 0.175 - 0.012 * (abs(dx) < 0.012), 0.366), 0.0105, 0.0085, seg=7) for dx in (-0.026, -0.009, 0.009, 0.026)] + [limb((-0.215, y - 0.075, 0.385), (-0.195, y - 0.12, 0.392), 0.011, 0.009, seg=7)]
    it.add(kit.fuse(hand, 0.006, 1), paint('#a8a790', 'skin', wash=1.0, edge=0.6), 1.0)
    f.tilt([p[0] for p in it.parts[n0:]], rot=(0, 0, 0.1), pivot=(0.15, 0.26, 0))
    # wheels
    R = 0.265
    for s in (-1, 1):
        w = [lathe([(R - 0.035, -0.02), (R, -0.02), (R, 0.02), (R - 0.035, 0.02), (R - 0.035, -0.02)], rot=(PI / 2, 0, 0), seg=40), lathe([(0, -0.045), (0.045, -0.045), (0.055, 0), (0.04, 0.05), (0, 0.055)], rot=(s * PI / 2, 0, 0), seg=16)]
        w += [limb((math.cos(a) * 0.03, math.sin(a) * 0.03, 0), (math.cos(a) * (R - 0.02), math.sin(a) * (R - 0.02), 0), 0.0165, 0.0135, seg=7, rings=2) for a in [i / 8 * TAU + 0.2 for i in range(8)]]
        it.add(kit.transform(kit.join(w, 'wheel'), at=(0.18, R, s * 0.4)), dark, 1.3)
        it.add(kit.transform(ring((0, 0, 0), R + 0.002, 0.008, rot=(PI / 2, 0, 0), seg=40, flat=2.6), at=(0.18, R, s * 0.4)), rusty(), 0.8)
    it.add(limb((0.18, R, -0.4), (0.18, R, 0.4), 0.022, 0.022, seg=8, rings=2), dark, 0.4)
    it.finish()


@recipe('yew_hedge')
def yew_hedge():
    it = Piece('yew_hedge', tris=2600, turn=(0, 0, 0.3))
    it.add(kit.noise_displace(kit.join([tube([(0, 0, 0), (0.015, 0.12, 0), (-0.01, 0.3, 0)], [0.07, 0.05, 0.045], seg=10)] + [tube([(math.cos(a) * 0.03, 0.1, math.sin(a) * 0.03), (math.cos(a) * 0.12, 0.02, math.sin(a) * 0.12), (math.cos(a) * 0.19, 0.0, math.sin(a) * 0.19)], [0.03, 0.022, 0.004], seg=7) for a in (0.4, 1.7, 3.0, 4.4, 5.5)], 'trunk'), 0.01, 0.04, 2), paint('#5a3f30', 'wood', wash=1.0), 0.8)
    # an urn once: foot, belly, neck, lid. Now it bulges and sprouts
    prof = [(0, 0.17), (0.2, 0.17), (0.23, 0.22), (0.16, 0.28), (0.09, 0.33), (0.2, 0.41), (0.34, 0.54), (0.36, 0.67), (0.27, 0.78), (0.15, 0.83), (0.13, 0.88), (0.26, 0.93), (0.27, 0.97), (0.14, 1.03), (0.05, 1.07), (0.085, 1.12), (0.05, 1.18), (0, 1.19)]
    o = lathe(prof, seg=48)
    kit.remesh(o, 0.013, 0)
    kit.deform(o, lambda p: (p[0] * 1.02 + 0.07 * (p[1] - 0.2) ** 2, p[1], p[2]))
    kit.noise_displace(o, 0.045, 0.16, 3)
    kit.noise_displace(o, 0.025, 0.05, 5)
    kit.noise_displace(o, 0.028, 0.02, 7)
    kit.deform(o, lambda p: (max(-0.45, min(0.45, p[0])), p[1], max(-0.45, min(0.45, p[2]))))
    it.add(kit.shade_flat(o), paint('#3b4d28', 'fur', wash=1.0, edge=0.9, vary=0.2, scale=0.6), 1.6)
    rnd = random.Random(6)
    sprigs, berries = [], []
    for i in range(64):
        a, h = rnd.uniform(0, TAU), rnd.choice((0.24, 0.5, 0.58, 0.65, 0.72, 0.8, 0.95, 0.98, 1.05, 1.13))
        r = kit.curve([(y, r) for r, y in prof[2:]], h) * 0.95
        c, s = math.cos(a), math.sin(a)
        cx = 0.07 * (h - 0.2) ** 2
        l = rnd.uniform(0.05, 0.1) * (1.35 if i % 9 == 0 else 1)
        b = (cx + c * r, h, s * r)
        e = add(b, (c * l * 0.75, l * rnd.uniform(0.3, 1.0), s * l * 0.75))
        e = (max(-0.465, min(0.465, e[0])), e[1], max(-0.465, min(0.465, e[2])))
        sprigs.append(tube([b, add(kit.lerp(b, e, 0.55), (0, 0.004, 0)), e], [0.018, 0.02, 0.002], seg=4, samples=2, sq=0.5))
        if i % 5 == 0:
            berries.append(ball(add(b, (c * 0.035, -0.012, s * 0.035)), 0.0145, sub=2))
    it.add(kit.join(sprigs, 'sprigs'), paint('#4d6432', 'fur', wash=0.8, edge=0.8, vary=0.2), 1.8)
    it.add(kit.join(berries, 'berries'), paint('#b02a22', 'gem', emit=0.1), 0.6)
    it.finish()


@recipe('wreath_stand')
def wreath_stand():
    it = Piece('wreath_stand', tris=3800, turn=(0, 0, 0.3))
    wood = paint(BLACKWOOD, 'wood', edge=0.8, dirt=0.3)
    # an easel with three pegs
    it.add(kit.join([limb((s * 0.38, 0.0, 0.02), (s * 0.07, 1.12, -0.2), 0.021, 0.018, seg=8) for s in (-1, 1)] + [limb((0.0, 0.0, -0.42), (0, 1.08, -0.22), 0.019, 0.017, seg=8), box((0, 0.33, -0.045), (0.76, 0.045, 0.05), bevel=0.008), box((0, 0.8, -0.14), (0.42, 0.04, 0.03), bevel=0.006), limb((0, 1.0, -0.2), (0, 1.03, -0.06), 0.012, 0.012, seg=7)], 'stand'), wood, 1.3)

    def wreath(c, R, r, rot, leaf, n, base, droop=0.0, seed=1, fill=1.0):
        """Leaves laid round a ring, all the same way."""
        rnd = random.Random(seed)
        core = ring((0, 0, 0), R, r * 0.62, rot=(PI / 2, 0, 0), seg=28)
        out = []
        for i in range(n):
            a = i / n * TAU
            if rnd.random() > fill:
                continue
            q = rnd.uniform(-1.3, 1.3)
            b = (math.cos(a) * (R + math.sin(q) * r * 0.75), math.sin(a) * (R + math.sin(q) * r * 0.75), math.cos(q) * r * 0.75)
            t = (-math.sin(a), math.cos(a) - droop, 0.35)
            d = kit.norm(add(t, (math.cos(a) * math.sin(q) * 0.9, math.sin(a) * math.sin(q) * 0.9, 0.12)))
            l = r * rnd.uniform(1.15, 1.6)
            out.append(tube([b, add(b, mul(d, l * 0.5)), add(b, mul(d, l))], [r * 0.16, r * 0.34, r * 0.03], seg=5, samples=2, sq=0.35))
        core = kit.transform(core, rot=rot, at=c)
        return core, kit.transform(kit.join(out, 'leaves'), rot=rot, at=c)
    twig = paint('#4d3a29', 'wood', wash=1.0)
    # the fresh one hangs on top; a dry one below it; the oldest is only its hoop and a few leaves
    a = ((0, 0.86, -0.035), 0.155, 0.055, (-0.2, 0, 0))
    core, lv = wreath(*a, None, 90, None, seed=2)
    it.add(core, twig, 0.6)
    it.add(lv, paint('#3f6b2e', 'cloth', wash=0.8, edge=0.8, vary=0.2), 2.2)
    m = kit.rot_f(a[3])
    on = lambda q, r, z: add(a[0], kit.F(m @ kit.V((math.cos(q) * r, math.sin(q) * r, z))))
    flowers = [kit.noise_displace(ball(on(q, 0.155, 0.055), 0.032, sub=3), 0.016, 0.016, i) for i, q in enumerate((0.3, 0.75, 2.4, 2.85, 4.0, 5.4))]
    it.add(kit.join(flowers, 'flowers'), paint('#e6dcc8', 'cloth', wash=0.8, vary=0.1), 1.0)
    b = ((-0.19, 0.49, 0.03), 0.13, 0.046, (-0.2, 0.05, 0.4))
    core, lv = wreath(*b, None, 62, None, 0.25, 3, 0.85)
    it.add(core, twig, 0.6)
    it.add(lv, paint('#8a6a34', 'cloth', wash=0.9, edge=0.7, vary=0.2), 1.6)
    c = ((0.2, 0.47, 0.035), 0.125, 0.04, (-0.22, -0.05, 0))
    core, lv = wreath(*c, None, 40, None, 0.6, 5, 0.5)
    it.add(core, twig, 0.9)
    it.add(lv, paint('#4a3626', 'cloth', wash=0.9, edge=0.6), 0.9)
    # a black ribbon, and the leaves that fell
    black_ = paint('#221c26', 'cloth', wash=0.8, edge=0.9)
    bow = [sheet(lambda u, v: on(-PI / 2, 0.155, 0.065 + 0.004 * math.sin(v * 9)) if False else add(on(-PI / 2, 0.16, 0.07), (k * (0.012 + 0.075 * v) + 0.034 * (u - 0.5), -0.27 * v ** 0.9, 0.03 * math.sin(v * 7 + k) * v + 0.02 * v)), 3, 12, 0.005) for k in (-1, 1)]
    bow += [tube([on(-PI / 2, 0.16, 0.07), add(on(-PI / 2, 0.16, 0.08), (k * 0.05, 0.035, 0.01)), add(on(-PI / 2, 0.16, 0.08), (k * 0.085, 0.0, 0.01)), add(on(-PI / 2, 0.16, 0.08), (k * 0.045, -0.02, 0.0)), on(-PI / 2, 0.16, 0.07)], 0.007, seg=6, samples=4, sq=2.6) for k in (-1, 1)] + [ball(on(-PI / 2, 0.16, 0.078), 0.019, sub=2)]
    it.add(kit.join(bow, 'ribbon'), black_, 1.0)
    rnd = random.Random(9)
    it.add(kit.join([tube([(x, 0.006, z), (x + math.cos(t) * 0.03, 0.014, z + math.sin(t) * 0.03), (x + math.cos(t) * 0.06, 0.006, z + math.sin(t) * 0.06)], [0.004, 0.015, 0.002], seg=5, samples=2, sq=0.4, hint=(0, 1, 0)) for x, z, t in [(rnd.uniform(-0.38, 0.38), rnd.uniform(0.02, 0.32), rnd.uniform(0, TAU)) for _ in range(11)]], 'fallen'), paint('#7a5a2c', 'cloth', wash=0.8, vary=0.2), 0.8)
    it.finish()
