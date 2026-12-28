"""What hangs on the walls, and the doors (docs/scenery.md, parts P and R)."""

import math
import random

from families import furnish as f
from families import trinkets
from families.furnish import BLACKWOOD, BONE, DARK, OAK, OLD, PALE, STONE, boulder, stone
from families.shapes import blade, chain, crystal, rivets, slab, spike
from lib import kit
from lib.kit import add, ball, box, lathe, lerp, limb, plate, ring, sheet, tube
from lib.mats import paint
from lib.piece import Piece
from recipes import recipe

TAU = 2 * math.pi
FACING = (math.pi / 2, 0, 0)  # turns a lathe or a ring to face the room
GILT = '#a8792c'


def iron(**kw):
    return paint('blackiron', 'metal', rough=0.5, **kw)


def rust(**kw):
    return paint('#5f4334', 'metal', rough=0.65, metal=0.6, wash=1.0, **kw)


def dark():
    return paint('#0d0b0a', 'cloth', wash=0, edge=0)


def hung(id, tris=1700, turn=0.4, **kw):
    """A piece on the wall."""
    it = Piece(id, tris=tris, turn=(0, 0, turn), **kw)
    it.VIEW = (0.0, -1.0, 0.2)
    return it


def flush(o):
    """Nothing behind the wall's face."""
    return kit.deform(o, lambda p: (p[0], p[1], max(0.0, p[2])))


def inlay(it, objs, mat, z=0.0, k=0.3, zf=None, detail=0.0, move=None):
    """Shapes pressed nearly flat onto a surface at z (or zf(x, y)): woven, painted or shallowly carved figures."""
    o = kit.join(objs, 'inlay')
    kit.deform(o, lambda p: (p[0], p[1], z + (zf(p[0], p[1]) if zf else 0) + p[2] * k))
    it.add(o, mat, detail, move=move)
    return o


def zoned(o, fn):
    """Picks each face's paint, by its middle: for add(o, [paint, paint…])."""
    for p in o.data.polygons:
        p.material_index = fn(*kit.F(p.center))
    return o


def lines(paths, r, seg=5, samples=1):
    return kit.join([tube(p, r, seg=seg, samples=samples) for p in paths], 'lines')


def nails(it, spots, r=0.014, mat=None):
    it.add(rivets(spots, r, 2), mat or iron(), 0.4)


def edge_frame(w, h, wide, deep, c=(0, 0, 0), bevel=0.012):
    """Four mitred-looking strips round an opening w by h."""
    x, y, z = c
    out = [box((x, y + s * (h + wide) / 2, z), (w + 2 * wide, wide, deep), bevel=bevel) for s in (-1, 1)]
    out += [box((x + s * (w + wide) / 2, y, z), (wide, h + 0.004, deep), bevel=bevel) for s in (-1, 1)]
    return kit.join(out, 'frame')


# ---------------------------------------------------------------- cloth and pictures


def rod(it, x, y, z=0.035, r=0.014, mat=None, knob=0.026):
    """A curtain rod on two hooks."""
    m = mat or iron()
    it.add(kit.join([limb((-x, y, z), (x, y, z), r, r, seg=8, rings=2)] + [ball((s * x, y, z), knob, sub=2) for s in (-1, 1)] + [tube([(s * x * 0.86, y - 0.05, 0.004), (s * x * 0.86, y - 0.045, z), (s * x * 0.86, y, z + 0.016)], 0.009, seg=6) for s in (-1, 1)], 'rod'), m, 0.8)


@recipe('tapestry_hunt')
def tapestry_hunt():
    it = hung('tapestry_hunt', 1700)
    rnd = random.Random(3)
    zf = lambda x, y: 0.034 + 0.013 * math.sin(x * 21 + 1) * (0.5 + (1.0 - y) * 0.9)
    jag = [rnd.uniform(0, 0.028) for _ in range(41)]
    low = lambda x: 0.31 + jag[int((x + 0.44) / 0.88 * 40) % 41] + (0.07 * kit.smoothstep(0.2, 0.44, x))
    o = sheet(lambda u, v: ((u - 0.5) * 0.88, 1.03 - v * (1.03 - low((u - 0.5) * 0.879)), zf((u - 0.5) * 0.88, 1.03 - v * 0.7)), 60, 48, 0.012)
    # where the stag's side was: a rip, its threads still hanging
    hole = plate([(0.02, 0.72), (0.09, 0.75), (0.16, 0.73), (0.25, 0.745), (0.22, 0.66), (0.24, 0.6), (0.17, 0.55), (0.14, 0.45), (0.1, 0.55), (0.04, 0.58), (0.06, 0.64)], 0.3)
    kit.cut(o, hole)
    edge = lambda x, y, z: 1 if abs(x) > 0.385 or y > 0.97 or y < 0.385 else (2 if abs(x) > 0.365 or y > 0.95 or y < 0.405 else 0)
    it.add(zoned(o, edge), [paint('#25463c', 'cloth', wash=0.9, vary=0.12), paint('#7a2f22', 'cloth', wash=0.9), paint('#b88b3e', 'cloth')], 1.6)
    cream, tan = paint('#d8c79a', 'cloth', wash=0.5), paint('#8a5a30', 'cloth', wash=0.6)
    stag = [ball((0.12, 0.65, 0), 0.095, sq=(1.55, 0.85, 0.4)), limb((0.0, 0.68, 0), (-0.07, 0.79, 0), 0.055, 0.032), limb((-0.07, 0.8, 0), (-0.14, 0.765, 0), 0.033, 0.016), limb((-0.05, 0.82, 0), (-0.015, 0.835, 0), 0.012, 0.005), limb((0.26, 0.69, 0), (0.29, 0.72, 0), 0.016, 0.006)]
    for x, y, q in ((0.01, 0.42, -0.1), (0.05, 0.42, -0.01), (0.2, 0.42, 0.02), (0.25, 0.43, 0.07)):
        stag += [limb((x, 0.62, 0), (x + q * 0.4, 0.52, 0), 0.03, 0.014), limb((x + q * 0.4, 0.52, 0), (x + q, y, 0), 0.014, 0.011)]
    for a, b, c in (((-0.06, 0.82), (-0.02, 0.9), (-0.06, 0.95)), ((-0.075, 0.82), (-0.1, 0.89), (-0.15, 0.93)), ((-0.03, 0.88), (0.02, 0.91), (0.03, 0.94)), ((-0.1, 0.89), (-0.1, 0.93), (-0.09, 0.95))):
        stag.append(tube([(*a, 0), (*b, 0), (*c, 0)], [0.01, 0.009, 0.004], seg=6))
    inlay(it, stag, cream, 0.008, 0.18, zf)
    dogs = []
    for x, y in ((-0.27, 0.46), (0.33, 0.48)):
        k = 1 if x < 0 else -1
        dogs += [ball((x, y + 0.03, 0), 0.03, sq=(1.8, 0.7, 0.4)), limb((x + k * 0.05, y + 0.045, 0), (x + k * 0.09, y + 0.075, 0), 0.018, 0.011), tube([(x - k * 0.05, y + 0.04, 0), (x - k * 0.09, y + 0.08, 0)], 0.006, seg=5)] + [limb((x + d, y + 0.02, 0), (x + d * 1.7, y - 0.035, 0), 0.009, 0.007) for d in (-0.045, -0.03, 0.03, 0.045)]
    inlay(it, dogs, paint('#c9b48a', 'cloth', wash=0.5), 0.008, 0.18, zf)
    trees = []
    for x, h in ((-0.33, 0.3), (-0.22, 0.22), (0.31, 0.26)):
        trees += [limb((x, 0.6, 0), (x, 0.62 + h * 0.4, 0), 0.012, 0.009)] + [ball((x + dx, 0.62 + h * k, 0), 0.05, sq=(1, 0.8, 0.4)) for dx, k in ((-0.02, 0.5), (0.025, 0.65), (0, 0.85))]
    inlay(it, trees, tan, 0.007, 0.16, zf)
    threads = [tube([(x, y, zf(x, y)), (x + 0.008, y - 0.03, zf(x, y) + 0.012), (x - 0.004, y - h, zf(x, y) + 0.006)], 0.004, seg=4, samples=2) for x, y, h in ((0.07, 0.735, 0.08), (0.105, 0.74, 0.12), (0.14, 0.73, 0.07), (0.19, 0.735, 0.1), (0.22, 0.735, 0.05))]
    it.add(kit.join(threads, 'threads'), cream, 0.8)
    rod(it, 0.45, 1.05)
    it.add(kit.join([ring((x, 1.05, 0.035), 0.021, 0.006, rot=(0, 0, math.pi / 2), seg=12, rseg=5) for x in [-0.4 + i * 0.1 for i in range(9)]], 'rings'), paint('bronze', 'metal'), 0.4)
    it.finish()


@recipe('tapestry_burnt')
def tapestry_burnt():
    it = hung('tapestry_burnt', 1500)
    rnd = random.Random(8)
    zf = lambda x, y: 0.034 + 0.02 * math.sin(x * 17) * (0.4 + (1.03 - y) * 1.6)
    bumps = [(rnd.uniform(-0.4, 0.4), rnd.uniform(0.02, 0.07), rnd.uniform(0.03, 0.13)) for _ in range(12)]
    # flames climbed highest right of the middle
    low = lambda x: 0.5 + 0.22 * math.exp(-((x - 0.13) / 0.12) ** 2) + sum(h * math.exp(-((x - c) / w) ** 2) for c, w, h in bumps) * 0.6 + 0.018 * math.sin(x * 90) - 0.12 * kit.smoothstep(-0.2, -0.4, x)
    drop = lambda x: 0.13 * kit.smoothstep(0.24, 0.43, x)  # a corner off its hook
    top = lambda x: 1.03 - drop(x)
    o = sheet(lambda u, v: (lambda x: (x, top(x) - v * (top(x) - low(x) + drop(x) * 0.4), zf(x, 1.03 - 0.5 * v) + 0.1 * drop(x)))((u - 0.5) * 0.86), 90, 40, 0.012)
    holes = [((-0.27, 0.66), 0.035), ((-0.05, 0.77), 0.028), ((0.33, 0.73), 0.03)]
    for (x, y), r in holes:
        kit.cut(o, plate([(x + math.cos(a) * r * k, y + math.sin(a) * r * k * 1.3) for a, k in [(i / 9 * TAU, rnd.uniform(0.7, 1.2)) for i in range(9)]], 0.3))
    burn = lambda x, y: min([y - low(x) + (drop(x) * 0.6)] + [math.hypot(x - c[0], y - c[1]) - r for c, r in holes])

    def zone(x, y, z):
        b = burn(x, y) + 0.012 * math.sin(x * 60 + y * 47)
        return 3 if b < 0.035 else 2 if b < 0.075 else 1 if abs(x) > 0.375 or y > top(x) - 0.05 else 0
    it.add(zoned(o, zone), [paint('#7a2a22', 'cloth', wash=0.9, vary=0.12), paint('#b5852f', 'cloth'), paint('#3a1c14', 'cloth', vary=0.12), paint('#0e0b0a', 'cloth', wash=0.4, edge=0.3)], 1.8)
    # what is left of a crowned tower
    tower = [box((-0.1, 0.8, 0), (0.17, 0.16, 0.04))] + [box((-0.1 + dx, 0.9, 0), (0.04, 0.05, 0.04)) for dx in (-0.065, 0, 0.065)]
    inlay(it, tower, paint('#c9a24e', 'cloth', wash=0.5), 0.008, 0.3, zf)
    inlay(it, [box((-0.1, 0.8, 0), (0.03, 0.07, 0.05))], dark(), 0.01, 0.3, zf)
    rays = [limb((0.12 + math.cos(a) * 0.05, 0.93 + math.sin(a) * 0.05, 0), (0.12 + math.cos(a) * 0.09, 0.93 + math.sin(a) * 0.09, 0), 0.008, 0.003, seg=5) for a in [i / 9 * TAU for i in range(9)]] + [ball((0.12, 0.93, 0), 0.035, sq=(1, 1, 0.4))]
    inlay(it, rays, paint('#d9b45a', 'cloth', wash=0.4), 0.008, 0.25, zf)
    rod(it, 0.45, 1.05)
    it.add(kit.join([ring((x, 1.05, 0.035), 0.021, 0.006, rot=(0, 0, math.pi / 2), seg=12, rseg=5) for x in (-0.39, -0.28, -0.17, -0.06, 0.05, 0.16, 0.25, 0.3)], 'rings'), paint('bronze', 'metal'), 0.4)
    it.finish()


@recipe('banner_black')
def banner_black():
    it = hung('banner_black', 1500)
    zf = lambda x, y: 0.045 + 0.016 * math.sin(x * 26 + 0.6 + y * 1.5) * (1.1 - y)
    rnd = random.Random(2)
    fray = [rnd.uniform(-0.012, 0.012) for _ in range(31)]

    def at(u, v):
        x = (u - 0.5) * (0.46 - 0.06 * v)
        end = 0.3 - 0.17 * abs(u - 0.5) * 2 + fray[int(u * 30)] + (0.07 if u > 0.8 else 0)  # a swallow tail, one point torn off
        y = 1.0 - v * (1.0 - end)
        return (x, y, zf(x, y))
    o = sheet(at, 40, 60, 0.012)
    side = lambda x, y, z: 1 if abs(x) > 0.215 - 0.06 * (1.0 - y) * 0.7 - 0.012 and y < 0.985 else 0
    it.add(zoned(o, side), [paint('#1b1a1f', 'cloth', wash=0.7, edge=0.7), paint('#6d6f74', 'cloth')], 1.8)
    # a broken crown, one half slipped, and three flakes of ash falling from it
    grey, y = paint('#5f6064', 'cloth', wash=0.4, edge=0.2, vary=0.1), 0.7
    left = plate([(-0.135, y), (-0.015, y - 0.012), (-0.03, y + 0.035), (-0.008, y + 0.06), (-0.026, y + 0.1), (-0.05, y + 0.075), (-0.078, y + 0.165), (-0.1, y + 0.08), (-0.155, y + 0.135)], 0.012)
    right = plate([(0.012, y - 0.012), (0.135, y), (0.15, y + 0.12), (0.122, y + 0.115), (0.1, y + 0.078), (0.076, y + 0.15), (0.046, y + 0.072), (0.02, y + 0.13), (0.032, y + 0.062), (0.004, y + 0.036)], 0.012)
    kit.transform(right, at=(-0.006, -0.024, 0), rot=(0, 0, -0.14), pivot=(0.07, y, 0))
    for o in (left, right):
        kit.transform(o, scale=(0.86, 0.95, 1), pivot=(0, y, 0))
    inlay(it, [left, right], grey, 0.009, 0.6, zf)
    flakes = [plate([(x + math.cos(a + t) * r * k, h + math.sin(a + t) * r * k * 0.62) for t, k in ((0.0, 1.0), (0.7, 0.72), (1.5, 1.05), (2.3, 0.7), (3.0, 1.1), (3.9, 0.66), (4.7, 0.95), (5.5, 0.75))], 0.01) for x, h, r, a in ((-0.05, 0.585, 0.042, 0.5), (0.05, 0.505, 0.036, -0.7), (-0.025, 0.42, 0.029, 0.2))]
    inlay(it, flakes, grey, 0.009, 0.6, zf)
    it.add(kit.join([limb((-0.27, 1.02, 0.045), (0.27, 1.02, 0.045), 0.014, 0.014, seg=8, rings=2)] + [spike((k * 0.265, 1.02, 0.045), (k, 0.0, 0), 0.075, 0.024, 6) for k in (-1, 1)] + [tube([(k * 0.13, 1.06, 0.004), (k * 0.13, 1.06, 0.05), (k * 0.13, 1.03, 0.055)], 0.009, seg=6) for k in (-1, 1)], 'bar'), iron(), 0.9)
    it.finish()


@recipe('pelt_wall')
def pelt_wall():
    it = hung('pelt_wall', 1800, tex=384)
    wood = paint(OLD, 'wood', edge=0.7)
    poles = [((-0.42, 0.27, 0.03), (-0.38, 1.1, 0.03)), ((0.4, 0.24, 0.03), (0.41, 1.09, 0.035)), ((-0.46, 1.0, 0.055), (0.46, 1.04, 0.055)), ((-0.46, 0.35, 0.055), (0.46, 0.32, 0.055))]
    it.add(kit.join([f.log(a, b, 0.021, i) for i, (a, b) in enumerate(poles)], 'poles'), wood, 1.0)
    # a hide pegged out by its four legs, its neck and its tail
    def edge(a):
        r = 0.24
        for at, w, h in ((0.72, 0.16, 0.2), (2.42, 0.16, 0.21), (3.9, 0.15, 0.2), (5.5, 0.15, 0.19), (math.pi / 2, 0.16, 0.08), (-math.pi / 2 + TAU, 0.07, 0.08)):
            d = min(abs(a - at), TAU - abs(a - at))
            r += h * math.exp(-(d / w) ** 2)
        return r + 0.007 * math.sin(a * 13) + 0.005 * math.sin(a * 29)
    c = (0.0, 0.67)
    bow = lambda x, y: 0.05 + 0.02 * math.cos(min(1.5, math.hypot(x - c[0], y - c[1]) * 4)) + 0.006 * math.sin(x * 30 + y * 12)
    N = 96
    o = plate([(c[0] + math.cos(i / N * TAU) * edge(i / N * TAU), c[1] + math.sin(i / N * TAU) * edge(i / N * TAU)) for i in range(N)], 0.018)
    kit.cut(o, plate([(0.1 + math.cos(a) * 0.028, 0.57 + math.sin(a) * 0.045) for a in [i / 10 * TAU for i in range(10)]], 0.1))
    kit.remesh(o, 0.008, 1)
    kit.deform(o, lambda p: (p[0], p[1], bow(p[0], p[1]) + p[2]))

    def zone(x, y, z):
        d = math.hypot((x - c[0]) * 1.0, y - c[1]) / edge(math.atan2(y - c[1], x - c[0]) % TAU)
        n = 0.05 * math.sin(x * 40) * math.sin(y * 33 + 1)
        spine = abs(x + 0.012 * math.sin(y * 20)) < 0.035
        return 2 if spine else 0 if d + n < 0.72 else 1
    it.add(zoned(o, zone), [paint('#8a6238', 'fur', wash=0.9, vary=0.14), paint('#c2a074', 'leather', wash=0.8), paint('#4a3020', 'fur', wash=0.9)], 2.0)
    # laced to the poles
    laces = []
    for i in range(18):
        a = (i + 0.5) / 18 * TAU
        d = edge(a) - 0.012
        p = (c[0] + math.cos(a) * d, c[1] + math.sin(a) * d)
        k = min(0.4 / max(0.01, abs(math.cos(a))), 0.35 / max(0.01, abs(math.sin(a))))
        q = (c[0] + math.cos(a) * k, c[1] + math.sin(a) * k)
        if i != 15:
            laces.append(tube([(p[0], p[1], bow(*p) + 0.012), ((p[0] + q[0]) / 2, (p[1] + q[1]) / 2, 0.066), (q[0], q[1], 0.076)], 0.0055, seg=5, samples=2))
    laces.append(tube([(0.0, 0.36, 0.076), (0.01, 0.28, 0.08), (0.0, 0.2, 0.078)], 0.0055, seg=5))
    for x, y in ((-0.38, 1.0), (0.41, 1.035), (-0.42, 0.35), (0.4, 0.32)):
        laces += [tube([(x - 0.035, y - 0.035 * k, 0.05), (x, y, 0.082), (x + 0.035, y + 0.035 * k, 0.05)], 0.008, seg=5) for k in (-1, 1)]
    it.add(kit.join(laces, 'laces'), paint('#b59a6a', 'cloth'), 1.0)
    it.finish()


def gilt_frame(it, w, h, c, rot=0.0, wide=0.075, color=GILT, corners=True):
    """A heavy moulded picture frame, its gold worn; returns how to turn a thing with it."""
    turned = lambda o: kit.transform(o, rot=(0, 0, rot), pivot=c)
    gold = paint(color, 'metal', rough=0.42, wash=1.0, metal=0.85)
    it.add(turned(edge_frame(w, h, wide, 0.045, (c[0], c[1], 0.03), 0.016)), gold, 1.0)
    it.add(turned(edge_frame(w - 0.004, h - 0.004, 0.02, 0.05, (c[0], c[1], 0.045), 0.008)), gold, 0.5)
    if corners:
        W, H = w / 2 + wide * 0.55, h / 2 + wide * 0.55
        bits = []
        for sx in (-1, 1):
            for sy in (-1, 1):
                x, y = c[0] + sx * W, c[1] + sy * H
                bits += [ball((x, y, 0.055), 0.036, sq=(1, 1, 0.6), sub=2)] + [ball((x + math.cos(a) * 0.042, y + math.sin(a) * 0.042, 0.05), 0.021, sq=(1, 1, 0.6), sub=2) for a in [i / 5 * TAU for i in range(5)]]
        bits += [ball((c[0] + dx, c[1] + s * H, 0.052), r, sq=(1.3, 1, 0.6), sub=2) for s in (-1, 1) for dx, r in ((0, 0.03), (-0.05, 0.018), (0.05, 0.018))]
        it.add(turned(kit.join(bits, 'scrolls')), gold, 0.7)
    return turned


@recipe('portrait_noble')
def portrait_noble():
    it = hung('portrait_noble', 1800)
    c = (0.0, 0.68)
    w, h = 0.42, 0.56
    turned = gilt_frame(it, w, h, (*c, 0), 0.035)
    canvas = box((c[0], c[1], 0.028), (w, h, 0.016))
    # one cut, from the eye to the chin
    slash = [(0.08, 0.845), (0.045, 0.755), (0.005, 0.65), (-0.075, 0.5), (0.03, 0.635), (0.072, 0.735)]
    kit.cut(canvas, plate(slash, 0.2))
    it.add(turned(canvas), paint('#3a3024', 'cloth', wash=0.6, vary=0.18), 0.9)
    it.add(turned(box((c[0], c[1], 0.008), (w, h, 0.01))), dark(), 0.3)

    def P(objs, mat, z=0.036, k=0.09):
        o = kit.join(objs, 'paint')
        kit.deform(o, lambda p: (p[0] * 1.3, 0.4 + (p[1] - 0.4) * 1.12, z + max(-0.02, p[2]) * k))
        it.add(turned(o), mat, 0.0)
    P([ball((0, 0.36, 0), 0.2, sq=(0.78, 0.85, 0.5)), limb((-0.09, 0.47, 0), (0.09, 0.47, 0), 0.05, 0.05)], paint('#6a221d', 'cloth', wash=0.6))
    P([ball((x, 0.5 - 0.03 * math.cos(x * 12), 0.02), 0.032, sub=2) for x in (-0.11, -0.075, -0.04, 0, 0.04, 0.075, 0.11)], paint('#d8d0bc', 'cloth', wash=0.5), 0.038)
    P([ball((0, 0.69, 0), 0.09, sq=(0.84, 1.3, 0.8))], paint('#cfa27a', 'skin', wash=0.5, edge=0.2), 0.038, 0.12)
    grey = paint('#a9a297', 'fur', wash=0.6)
    P([limb((0, 0.605, 0), (0, 0.53, 0), 0.06, 0.012), limb((-0.05, 0.64, 0), (0, 0.655, 0), 0.01, 0.014), limb((0.05, 0.64, 0), (0, 0.655, 0), 0.01, 0.014)] + [limb((k * 0.08, 0.76, 0), (k * 0.075, 0.62, 0), 0.02, 0.022) for k in (-1, 1)], grey, 0.048, 0.06)
    P([limb((k * 0.058, 0.742, 0), (k * 0.016, 0.728, 0), 0.007, 0.01) for k in (-1, 1)] + [ball((k * 0.036, 0.71, 0), 0.011, sq=(1.3, 0.8, 1), sub=2) for k in (-1, 1)] + [limb((-0.022, 0.634, 0), (0.022, 0.634, 0), 0.005, 0.005)], paint('#1f1510', 'cloth', wash=0), 0.052, 0.1)
    P([limb((0, 0.72, 0), (0.002, 0.672, 0), 0.007, 0.013)], paint('#e6bf98', 'skin', wash=0.2), 0.051, 0.1)
    P([ball((0, 0.8, 0), 0.1, sq=(1.05, 0.45, 0.5)), ball((0.045, 0.828, 0), 0.06, sq=(1.2, 0.6, 0.5))], paint('#22384a', 'cloth', wash=0.6), 0.05, 0.06)
    P([ring((0, 0.455, 0), 0.085, 0.008, rot=(math.pi / 2, 0, 0), sq=0.5, seg=24), ball((0, 0.41, 0), 0.02, sub=2)], paint('gold', 'metal'), 0.05, 0.2)
    # its lips, curling forward
    lips = [tube([(0.074, 0.835, 0.042), (0.04, 0.755, 0.06), (-0.004, 0.65, 0.05), (-0.078, 0.505, 0.042)], [0.002, 0.005, 0.006, 0.002], seg=6, sq=0.5), tube([(0.083, 0.83, 0.042), (0.077, 0.735, 0.058), (0.034, 0.632, 0.05), (-0.068, 0.5, 0.042)], [0.002, 0.005, 0.005, 0.002], seg=6, sq=0.5)]
    it.add(turned(kit.join(lips, 'lips')), paint('#c2ab84', 'cloth', wash=0.7), 0.8)
    it.add(turned(kit.join([box((0, 0.345, 0.075), (0.16, 0.034, 0.01), bevel=0.003)], 'plate')), paint('bronze', 'metal'), 0.3)
    it.finish()


@recipe('portrait_empty')
def portrait_empty():
    it = hung('portrait_empty', 1500)
    c = (0.02, 0.66)
    w, h = 0.5, 0.52
    # the patch of clean wall hangs straight, the frame does not
    patch = stone((0, 0.68, 0.004), (0.6, 0.6, 0.012), seed=4, rough=0.003, bevel=0.004)
    it.add(patch, paint('#b7ab95', 'stone', wash=0.5, edge=0.3), 0.7)
    turned = gilt_frame(it, w, h, (*c, 0), -0.13, wide=0.085, color='#8a6a34')
    # rags of the canvas left in the corners, and the one nail
    linen = paint('#6b5a42', 'cloth', wash=0.9)
    x0, x1, y0, y1 = c[0] - w / 2, c[0] + w / 2, c[1] - h / 2, c[1] + h / 2
    rags = [plate([(x0, y1), (x0 + 0.17, y1), (x0 + 0.13, y1 - 0.02), (x0 + 0.09, y1 - 0.03), (x0 + 0.06, y1 - 0.08), (x0 + 0.035, y1 - 0.09), (x0, y1 - 0.16)], 0.012, at=(0, 0, 0.03)), plate([(x1, y0), (x1 - 0.1, y0), (x1 - 0.06, y0 + 0.02), (x1 - 0.04, y0 + 0.07), (x1, y0 + 0.11)], 0.012, at=(0, 0, 0.03)), plate([(x0 + 0.24, y1), (x0 + 0.34, y1), (x0 + 0.31, y1 - 0.05), (x0 + 0.29, y1 - 0.13), (x0 + 0.27, y1 - 0.04)], 0.012, at=(0, 0, 0.032))]
    it.add(turned(kit.join(rags, 'rags')), linen, 0.8)
    it.add(kit.join([tube([(-0.12, 0.97, 0.03), (0.0, 1.075, 0.03), (0.16, 0.95, 0.03)], 0.004, seg=5, samples=2)], 'wire'), iron(), 0.6)
    nails(it, [(0.0, 1.075, 0.03)], 0.018)
    it.finish()


@recipe('icon_painted')
def icon_painted():
    it = hung('icon_painted', 1900)
    gold = paint('#c89a3c', 'metal', rough=0.4, wash=1.0, metal=0.8)
    red = paint('#5a1d18', 'wood', edge=0.8)
    arch = lambda w, y0, y1, n=14: [(-w, y0), (w, y0)] + [(math.cos(i / n * math.pi) * w, y1 + math.sin(i / n * math.pi) * w) for i in range(n + 1)]
    it.add(plate(arch(0.215, 0.36, 0.84), 0.04, at=(0, 0, 0.022), bevel=0.01), red, 0.8)
    it.add(plate(arch(0.17, 0.41, 0.83), 0.03, at=(0, 0, 0.036), bevel=0.004), gold, 0.6)
    # shutters either side, one hanging low by its hinge
    for k, lean, y in ((-1, 0.0, 0.0), (1, -0.16, -0.03)):
        pts = [(0, 0.38), (0.19, 0.38)] + [(0.19 * math.cos(t), 0.86 + 0.19 * math.sin(t)) for t in [i / 8 * math.pi / 2 for i in range(9)]]
        o = plate([(k * x, yy) for x, yy in pts], 0.024, bevel=0.006)
        it.add(kit.transform(o, rot=(0, -k * 0.35, k * 0 + lean), pivot=(0, 0.86, 0), at=(k * 0.235, y, 0.03)), red, 0.8)
        d = kit.transform(kit.join([ball((k * 0.095, 0.62, 0.012), 0.05, sq=(0.8, 2.2, 0.2)), ball((k * 0.095, 0.79, 0.012), 0.04, sq=(1, 1, 0.3))], 'saint'), rot=(0, -k * 0.35, lean), pivot=(0, 0.86, 0), at=(k * 0.235, y, 0.03))
        it.add(d, gold, 0.0)
    z = 0.053
    halo = [ring((0, 0.8, 0), 0.115, 0.007, rot=FACING, seg=40)] + [limb((math.cos(a) * 0.09, 0.8 + math.sin(a) * 0.09, 0), (math.cos(a) * 0.108, 0.8 + math.sin(a) * 0.108, 0), 0.004, 0.004, seg=5) for a in [i / 24 * TAU for i in range(24)]]
    inlay(it, halo, paint('#7a5218', 'metal', wash=0.6), z, 0.5)
    inlay(it, [limb((0, 0.66, 0), (0, 0.42, 0), 0.1, 0.15), ball((0, 0.8, 0), 0.085, sq=(0.95, 1.1, 0.7))], paint('#1f3a5c', 'cloth', wash=0.7), z, 0.07)
    inlay(it, [ball((0, 0.785, 0), 0.06, sq=(0.85, 1.25, 0.8)), limb((-0.07, 0.56, 0.02), (-0.02, 0.63, 0.04), 0.02, 0.016), limb((0.07, 0.56, 0.02), (0.02, 0.63, 0.04), 0.02, 0.016)], paint('#a8794f', 'skin', wash=0.7), z + 0.004, 0.14)
    inlay(it, lines([[(-0.02, 0.742, 0), (0.02, 0.742, 0)], [(0, 0.8, 0), (0.004, 0.765, 0)]], 0.004) and [lines([[(-0.02, 0.742, 0), (0.02, 0.742, 0)], [(0, 0.8, 0), (0.004, 0.765, 0)]], 0.004)], dark(), z + 0.016, 0.5)
    rnd = random.Random(5)
    cuts = []
    for k in (-1, 1):  # both eyes scraped to the bare wood
        for i in range(8):
            a = rnd.uniform(-0.9, 0.9) + 0.5
            x, y, r = k * 0.026 + rnd.uniform(-0.008, 0.008), 0.803 + rnd.uniform(-0.01, 0.01), rnd.uniform(0.025, 0.045)
            cuts.append([(x - math.cos(a) * r, y - math.sin(a) * r, 0), (x + math.cos(a) * r, y + math.sin(a) * r, 0)])
    inlay(it, [lines(cuts, 0.0055)], paint('#e8d8b4', 'wood', wash=0.2), z + 0.018, 0.4)
    it.add(kit.join([box((0, 0.335, 0.07), (0.4, 0.03, 0.14), bevel=0.008)] + [tube([(k * 0.13, 0.25, 0.006), (k * 0.13, 0.27, 0.05), (k * 0.13, 0.32, 0.1)], 0.014, seg=6) for k in (-1, 1)], 'ledge'), red, 0.7)
    f.candle(it, (0.13, 0.35, 0.095), 0.05)
    f.candle(it, (-0.14, 0.35, 0.09), 0.025, 0.02)
    it.finish()


@recipe('wall_map')
def wall_map():
    it = hung('wall_map', 1500)
    it.add(f.boards((0, 0.68, 0.014), (0.86, 0.66, 0.026), 4, along='x', across='y', seed=3), paint(BLACKWOOD, 'wood', edge=0.7), 0.7)
    paper = paint('#c9ae78', 'cloth', wash=0.8, grain=0.5, vary=0.14)
    rnd = random.Random(6)
    W, H = 0.76, 0.56
    curl = lambda x, y: 0.034 + 0.14 * kit.smoothstep(0.4, 0.62, x + (0.68 - y) * 0.9 - 0.02) + 0.03 * kit.smoothstep(0.42, 0.62, -x + (y - 0.68))
    ragged = [rnd.uniform(-0.007, 0.007) for _ in range(60)]
    o = sheet(lambda u, v: (lambda x, y: (x, y, curl(x, y)))((u - 0.5) * W + ragged[int(v * 40)] * (abs(u - 0.5) > 0.49), 0.68 + (0.5 - v) * H + ragged[int(u * 50)] * (abs(v - 0.5) > 0.49)), 60, 44, 0.008)
    it.add(o, paper, 1.5)
    ink = []
    rooms = [(-0.27, 0.83, 0.12, 0.1), (-0.09, 0.84, 0.13, 0.13), (0.12, 0.82, 0.15, 0.11), (0.29, 0.86, 0.09, 0.08), (-0.28, 0.63, 0.1, 0.15), (-0.08, 0.63, 0.16, 0.1), (0.16, 0.62, 0.11, 0.14), (-0.2, 0.47, 0.15, 0.07), (0.05, 0.47, 0.14, 0.09)]
    for x, y, a, b in rooms:
        q = [(x - a / 2, y - b / 2, 0), (x + a / 2, y - b / 2, 0), (x + a / 2, y + b / 2, 0), (x - a / 2, y + b / 2, 0)]
        ink += [[p, n] for p, n in zip(q, q[1:] + q[:1])]
    ways = [[(-0.21, 0.83), (-0.155, 0.83)], [(-0.025, 0.83), (0.045, 0.83)], [(0.195, 0.84), (0.245, 0.85)], [(-0.28, 0.78), (-0.28, 0.705)], [(-0.23, 0.63), (-0.16, 0.63)], [(0.0, 0.63), (0.105, 0.63)], [(-0.25, 0.555), (-0.23, 0.505)], [(-0.125, 0.47), (-0.02, 0.47)], [(0.14, 0.765), (0.15, 0.69)]]
    ink += [[(a[0] + ox, a[1] + oy, 0), (b[0] + ox, b[1] + oy, 0)] for a, b in ways for ox, oy in ((-0.01 * (abs(a[1] - b[1]) > 0.03), -0.01 * (abs(a[1] - b[1]) <= 0.03)), (0.01 * (abs(a[1] - b[1]) > 0.03), 0.01 * (abs(a[1] - b[1]) <= 0.03)))]
    inlay(it, [lines(ink, 0.0042)], paint('#3a2415', 'cloth', wash=0), 0.005, 0.5, curl)
    # a way in red thread, and the cross it leads to
    red = [[(-0.27, 0.86, 0), (-0.09, 0.83, 0), (0.12, 0.83, 0), (0.15, 0.62, 0), (-0.08, 0.62, 0), (0.05, 0.47, 0)], [(0.02, 0.44, 0), (0.08, 0.5, 0)], [(0.02, 0.5, 0), (0.08, 0.44, 0)]]
    inlay(it, [lines(red, 0.006)], paint('#a02a1c', 'cloth', wash=0), 0.008, 0.5, curl)
    pin = [(-0.31, 0.79), (-0.2, 0.9), (-0.1, 0.56), (0.02, 0.76), (0.09, 0.9), (0.2, 0.75), (0.23, 0.56), (0.31, 0.79), (-0.31, 0.5), (-0.02, 0.52), (-0.16, 0.69)]
    inlay(it, [ball((x, y, 0), 0.0085, sub=2) for x, y in pin], dark(), 0.005, 0.5, curl)
    inlay(it, [ball((0.24, 0.47, 0), 0.05, sq=(1, 0.9, 0.2)), ball((-0.33, 0.7, 0), 0.03, sq=(0.7, 1.2, 0.2))], paint('#7a5a30', 'cloth', wash=0.3), 0.001, 0.4, curl)  # stains
    # the pins left: three corners, and one in the wood
    it.add(kit.join([ball((x, y, z), 0.016, sub=2) for x, y, z in ((-0.355, 0.94, 0.062), (0.355, 0.94, 0.046), (-0.355, 0.42, 0.046), (0.37, 0.385, 0.035))], 'pins'), paint('bronze', 'metal'), 0.6)
    # a dagger where somebody lost patience
    it.add(blade((0.158, 0.655, 0.034), (0.156, 0.63, 0.0), 0.03, 0.008), paint('steel', 'metal'), 0.4)
    it.add(blade((0.17, 0.7, 0.12), (0.158, 0.64, 0.02), 0.034, 0.01, profile=lambda t: 1), paint('steel', 'metal'), 0.6)
    it.add(kit.join([limb((0.171, 0.703, 0.123), (0.183, 0.76, 0.19), 0.012, 0.013, seg=8), ball((0.185, 0.768, 0.2), 0.018, sub=2), limb((0.125, 0.71, 0.118), (0.215, 0.697, 0.126), 0.009, 0.009, seg=6)], 'hilt'), iron(), 0.8)
    it.finish()


@recipe('star_chart')
def star_chart():
    it = hung('star_chart', 1900)
    c = (0, 0.66, 0)
    R = 0.36
    it.add(lathe([(0, 0.004), (R + 0.03, 0.004), (R + 0.045, 0.02), (R + 0.035, 0.044), (R, 0.04), (R - 0.01, 0.028), (0, 0.028)], c=c, seg=48, rot=FACING), [paint(BLACKWOOD, 'wood', edge=0.8)], 0.9)
    it.add(lathe([(0, 0.02), (R - 0.004, 0.02), (R - 0.004, 0.034), (0, 0.034)], c=c, seg=48, rot=FACING), paint('#1c2c56', 'cloth', wash=0.5, vary=0.2, grain=0.3), 0.8)
    rnd = random.Random(11)
    P = lambda a, r: (c[0] + math.cos(a) * r, c[1] + math.sin(a) * r, 0)
    star = paint('#ecd48a', 'glow', emit=0.35)
    figures = [[(0.4, 0.22), (0.75, 0.28), (1.15, 0.24), (1.0, 0.16), (0.4, 0.22)], [(1.9, 0.12), (2.1, 0.2), (2.5, 0.24), (2.75, 0.3), (3.0, 0.22)], [(3.6, 0.13), (3.9, 0.22), (4.3, 0.27), (4.5, 0.18), (3.9, 0.22)], [(5.0, 0.28), (5.3, 0.19), (5.7, 0.26), (5.9, 0.16)]]
    inlay(it, [lines([[P(*q) for q in g] for g in figures], 0.0032)], paint('#8f8a6a', 'cloth', wash=0), 0.036, 0.5)
    dots = [ball(P(*q), rnd.uniform(0.009, 0.015), sub=2) for g in figures for q in g] + [ball(P(rnd.uniform(0, TAU), 0.32 * math.sqrt(rnd.random())), rnd.uniform(0.003, 0.007), sub=1) for _ in range(60)]
    inlay(it, dots, star, 0.036, 0.4)
    inlay(it, [ring(c, r, 0.0028, rot=FACING, seg=48, rseg=5) for r in (0.1, 0.2, 0.31)], paint('#8f8a6a', 'cloth', wash=0), 0.036, 0.4)
    brass = paint('#8a7a44', 'metal', rough=0.5, wash=1.0, vary=0.15)
    # the ring that turns, with a sun and a moon riding on it
    it.pivot('ring', (*c[:2], 0.06))
    r0 = 0.262
    rg = [ring((c[0], c[1], 0.068), r0, 0.011, rot=FACING, seg=48, rseg=6)]
    rg += [limb((c[0] + math.cos(a) * (r0 - 0.02), c[1] + math.sin(a) * (r0 - 0.02), 0.068), (c[0] + math.cos(a) * (r0 + 0.02), c[1] + math.sin(a) * (r0 + 0.02), 0.068), 0.005, 0.005, seg=5, rings=2) for a in [i / 12 * TAU for i in range(12)]]
    rg += [limb((c[0] + math.cos(a) * 0.02, c[1] + math.sin(a) * 0.02, 0.068), (c[0] + math.cos(a) * r0, c[1] + math.sin(a) * r0, 0.068), 0.008, 0.006, seg=6, rings=2) for a in (0.9, 0.9 + math.pi)]
    it.add(kit.join(rg, 'ring'), brass, 1.4, move='ring')
    sun = P(0.9, r0)
    it.add(kit.join([ball((sun[0], sun[1], 0.075), 0.036, sq=(1, 1, 0.5))] + [spike((sun[0] + math.cos(a) * 0.03, sun[1] + math.sin(a) * 0.03, 0.072), (math.cos(a), math.sin(a), 0), 0.034, 0.011, 5) for a in [i / 8 * TAU for i in range(8)]], 'sun'), paint('gold', 'metal', rough=0.35), 0.8, move='ring')
    mo = P(0.9 + math.pi, r0)
    crescent = plate([(mo[0] + math.cos(a) * 0.04, mo[1] + math.sin(a) * 0.04) for a in [0.7 + i / 14 * (TAU - 1.4) for i in range(15)]] + [(mo[0] + 0.02 + math.cos(a) * 0.029, mo[1] + math.sin(a) * 0.029) for a in [TAU - 1.05 - i / 10 * (TAU - 2.1) for i in range(11)]], 0.018, at=(0, 0, 0.076))
    it.add(crescent, paint('silver', 'metal', wash=1.0), 0.8, move='ring')
    it.add(ball((c[0], c[1], 0.075), 0.03, sq=(1, 1, 0.6)), brass, 0.5)
    nails(it, [(math.cos(a) * (R + 0.03), 0.66 + math.sin(a) * (R + 0.03), 0.04) for a in [i / 8 * TAU + 0.2 for i in range(8)]], 0.012, brass)
    it.finish()


@recipe('wall_clock')
def wall_clock():
    it = hung('wall_clock', 1700)
    wood = paint(OAK, 'wood', edge=0.6)
    c = (0, 0.74, 0)
    it.add(kit.join([box((0, 0.7, 0.045), (0.56, 0.62, 0.085), bevel=0.014), box((0, 1.015, 0.055), (0.64, 0.045, 0.12), bevel=0.012), box((0, 0.385, 0.055), (0.62, 0.04, 0.115), bevel=0.012)], 'case'), wood, 0.8)
    gable = plate([(-0.25, 1.035), (0.25, 1.035), (0.12, 1.07), (0, 1.115), (-0.12, 1.07)], 0.05, at=(0, 0, 0.045), bevel=0.01)
    it.add(gable, wood, 0.6)
    face = paint('#d9cba4', 'paint', wash=0.4, vary=0.14, rough=0.6)
    it.add(lathe([(0, 0.08), (0.235, 0.08), (0.235, 0.102), (0, 0.102)], c=c, seg=40, rot=FACING), face, 0.7)
    it.add(ring((0, 0.74, 0.1), 0.242, 0.018, rot=FACING, seg=40, rseg=8), paint('#8a7a44', 'metal', wash=1.0), 0.8)
    ink = paint('#241a16', 'cloth', wash=0)
    marks, runs = [], []
    rnd = random.Random(3)
    for i in range(12):
        a = math.pi / 2 - i / 12 * TAU
        p = (math.cos(a) * 0.185, 0.74 + math.sin(a) * 0.185)
        for s in ((0,) if i % 3 else (-0.014, 0.014)):
            q = (p[0] - math.sin(a) * s, p[1] + math.cos(a) * s)
            marks.append(limb((q[0] - math.cos(a) * 0.025, q[1] - math.sin(a) * 0.025, 0), (q[0] + math.cos(a) * 0.025, q[1] + math.sin(a) * 0.025, 0), 0.008, 0.008, seg=6, rings=2))
            h = rnd.uniform(0.06, 0.17)
            runs.append(tube([(q[0], q[1], 0), (q[0] + 0.004, q[1] - h * 0.5, 0), (q[0], q[1] - h, 0)], [0.007, 0.004, 0.0055], seg=5, samples=2))
    inlay(it, marks, ink, 0.104, 0.4)
    inlay(it, runs, paint('#5a4636', 'cloth', wash=0), 0.103, 0.3)
    over = [tube([(x, y, 0.118), (x + 0.004, y - 0.05, 0.1), (x, 0.4 + d, 0.092)], [0.006, 0.0045, 0.007], seg=5, samples=2) for x, y, d in ((-0.1, 0.53, 0.0), (-0.02, 0.505, 0.03), (0.05, 0.51, -0.01), (0.13, 0.545, 0.05))]
    it.add(kit.join(over, 'over'), ink, 0.0)
    hands = [blade((0, 0.73, 0.118), (0.09, 0.85, 0.118), 0.026, 0.007), blade((0.01, 0.76, 0.124), (-0.05, 0.575, 0.124), 0.02, 0.007), ball((0, 0.74, 0.122), 0.017, sub=2)]
    it.add(kit.join(hands, 'hands'), iron(), 0.8)
    # a tide line of damp on the case
    damp = plate([(-0.275, 0.4), (0.275, 0.4), (0.275, 0.52), (0.2, 0.5), (0.1, 0.46), (0.0, 0.47), (-0.1, 0.45), (-0.18, 0.5), (-0.275, 0.56)], 0.012, at=(0, 0, 0.085))
    it.add(damp, paint('#57452f', 'wood', wash=1.0), 0.0)
    nails(it, [(0.2, 0.45, 0.09)], 0.016, paint('bronze', 'metal'))
    it.finish()


# ---------------------------------------------------------------- trophies and things put up


@recipe('mounted_beast')
def mounted_beast():
    it = hung('mounted_beast', 2200, 0.5, tex=384)
    board = plate([(-0.2, 0.2), (-0.1, 0.25), (0, 0.22), (0.1, 0.25), (0.2, 0.2), (0.22, 0.0), (0.12, -0.2), (0, -0.27), (-0.12, -0.2), (-0.22, 0.0)], 0.035, at=(0, 0.62, 0.018), bevel=0.01)
    it.add(board, paint(BLACKWOOD, 'wood', edge=0.8), 0.6)
    hide, horn = paint('#5b6250', 'scale', wash=1.0, vary=0.14, scale=1.4), paint('#8f7c5c', 'bone', wash=1.0)
    lump = [limb((0, 0.5, 0.02), (0, 0.66, 0.08), 0.13, 0.12), ball((0, 0.735, 0.12), 0.115, sq=(1.15, 0.85, 0.9)), limb((0, 0.71, 0.16), (0, 0.6, 0.3), 0.08, 0.055, sq=0.85), limb((0, 0.56, 0.1), (0, 0.475, 0.235), 0.07, 0.045, sq=0.6), ball((0, 0.595, 0.31), 0.045, sq=(1.35, 0.8, 0.8))]
    lump += [limb((k * 0.02, 0.785, 0.215), (k * 0.13, 0.81, 0.13), 0.026, 0.032) for k in (-1, 1)] + [limb((k * 0.05, 0.6, 0.15), (k * 0.045, 0.52, 0.17), 0.035, 0.03) for k in (-1, 1)]
    head = kit.fuse(lump, 0.008, 1)
    for k in (-1, 1):
        kit.inflate(head, (k * 0.072, 0.75, 0.2), 0.036, -0.022)
        kit.inflate(head, (k * 0.088, 0.685, 0.19), 0.026, -0.016)
        kit.inflate(head, (k * 0.028, 0.605, 0.345), 0.016, -0.014)
        for i in range(3):
            kit.crease(head, (k * 0.02, 0.655 + i * 0.022, 0.262 - i * 0.018), (k * 0.055, 0.665 + i * 0.022, 0.235 - i * 0.018), 0.009, 0.007)
    it.add(flush(kit.noise_displace(head, 0.004, 0.03, 4)), hide, 1.9)
    it.add(tube([(0, 0.535, 0.13), (0, 0.515, 0.22), (0.012, 0.51, 0.27), (0.03, 0.46, 0.29)], [0.03, 0.026, 0.02, 0.006], seg=8, sq=0.5), paint('#8a3a3a', 'skin', rough=0.3), 0.8)
    # four eyes, one of them only a stitched lid
    glass = paint('#d9a21c', 'gem', emit=0.25)
    it.add(kit.join([ball((k * 0.074, 0.75, 0.2), 0.022, sub=2) for k in (-1, 1)] + [ball((-0.088, 0.685, 0.188), 0.015, sub=2)], 'eyes'), glass, 0.4)
    it.add(kit.join([ball((k * 0.077, 0.75, 0.2205), 0.007, sq=(0.5, 1.6, 0.6), sub=2) for k in (-1, 1)], 'slits'), dark(), 0.0)
    it.add(lines([[(0.075 + i * 0.012, 0.7, 0.2 - i * 0.008), (0.071 + i * 0.012, 0.67, 0.2 - i * 0.008)] for i in range(4)], 0.003), paint('#c9b48a', 'cloth'), 0.0)
    horns = []
    for k in (-1, 1):  # great horns sweeping down and round, two short ones between
        horns.append(tube([(k * 0.08, 0.79, 0.11), (k * 0.22, 0.91, 0.08), (k * 0.37, 0.86, 0.09), (k * 0.42, 0.7, 0.14), (k * 0.34, 0.58, 0.2), (k * 0.25, 0.6, 0.235)], [0.056, 0.052, 0.044, 0.034, 0.02, 0.004], seg=10, samples=6))
        horns.append(tube([(k * 0.035, 0.81, 0.13), (k * 0.06, 0.93, 0.13), (k * 0.04, 1.03, 0.18)], [0.028, 0.02, 0.003], seg=8, samples=5))
    h = kit.join(horns, 'horns')
    kit.deform(h, lambda p: (lambda w: (p[0] * (1 + w), p[1], p[2] + w * 0.2))(0.012 * math.sin((abs(p[0]) * 1.3 + p[1]) * 130)))
    it.add(h, horn, 1.7)
    it.add(kit.join([tube([(k * 0.05, 0.5, 0.235), (k * 0.082, 0.56, 0.285), (k * 0.076, 0.64, 0.3)], [0.017, 0.014, 0.002], seg=7) for k in (-1, 1)] + [spike((x, 0.565, 0.325 - abs(x) * 0.8), (0, -1, 0.05), 0.04, 0.009, 6) for x in (-0.05, -0.028, 0.03, 0.05)] + [spike((x, 0.505, 0.265 - abs(x) * 0.7), (0, 1, 0.1), 0.026, 0.008, 6) for x in (-0.02, 0.022)], 'teeth'), paint('#d8caa2', 'bone', wash=1.0), 0.9)
    mane = [spike((math.cos(a) * 0.15, 0.6 + math.sin(a) * 0.15, 0.045), (math.cos(a), math.sin(a) * 0.8, 0.5), 0.1, 0.022, 5) for a in [TAU * i / 15 + 0.1 for i in range(15)] if not 0.9 < a < 2.2]
    it.add(kit.join(mane, 'mane'), paint('#2a241f', 'fur', wash=0.8, edge=0.8), 0.9)
    it.add(box((0, 0.392, 0.04), (0.12, 0.034, 0.012), bevel=0.003), paint('bronze', 'metal'), 0.0)
    for p in it.parts:  # drawn in, so that the muzzle stays near the wall
        kit.transform(p[0], scale=(1, 1, 0.8), pivot=(0, 0.6, 0))
    it.finish()


def axe(it, foot, top, bit, broken=0.0):
    """A broad axe lying against the wall from foot to top, its blade on side `bit`."""
    d = kit.norm(kit.sub(top, foot))
    n = (d[1] * bit, -d[0] * bit, 0)
    haft = kit.noise_displace(limb(foot, top, 0.019, 0.017, seg=10, rings=12), 0.004, 0.05, 3)
    it.add(haft, paint(OAK, 'wood', edge=0.7), 0.9)
    c = lerp(foot, top, 0.86)
    P = lambda s, t, z=0.0: add(c, add(kit.mul(n, s), add(kit.mul(d, t), (0, 0, z))))

    def head(u, v):
        s = 0.012 + 0.185 * u
        half = 0.045 + 0.1 * u ** 1.8
        bow = 0.035 * (1 - (2 * v - 1) ** 2) * u
        q = P(s + bow, (v - 0.5) * 2 * half - 0.02 * u)
        return (q[0], q[1], q[2])
    edge = slab(head, lambda u, v: 0.034 * (1 - u) ** 0.7 + 0.002, 16, 16)
    steel = paint('#9a9da4', 'metal', wash=1.0, vary=0.12)
    for t in (0.05, -0.07) if broken else (0.03,):  # nicks in the edge
        q = P(0.24, t)
        kit.cut(edge, ball(q, 0.024, sub=2))
    it.add(edge, steel, 1.3)
    it.add(kit.join([limb(P(0, -0.055), P(0, 0.055), 0.03, 0.03, sq=0.9, seg=10, rings=2), spike(P(-0.02, 0), kit.mul(n, -1), 0.075, 0.022, 4)], 'socket'), iron(), 0.8)
    wrap = [ring(lerp(foot, top, t), 0.0215, 0.006, rot=(0, 0, math.atan2(-d[0], d[1])), seg=10, rseg=5) for t in (0.08, 0.11, 0.14, 0.17, 0.2, 0.23)]
    it.add(kit.join(wrap, 'wrap'), paint('#5a2f20', 'leather'), 0.6)


@recipe('crossed_axes')
def crossed_axes():
    it = hung('crossed_axes', 2300)
    axe(it, (0.3, 0.22, 0.03), (-0.3, 1.06, 0.03), -1)
    axe(it, (-0.3, 0.22, 0.065), (0.3, 1.06, 0.065), 1, broken=1)
    c = (0, 0.6, 0.075)
    it.add(lathe([(0, 0.0), (0.205, 0.0), (0.2, 0.012), (0.15, 0.036), (0, 0.048)], c=c, seg=32, rot=FACING), [paint('#7a2a20', 'wood', wash=0.9, vary=0.12)], 0.9)
    half = plate([(0, 0)] + [(math.cos(a) * 0.197, math.sin(a) * 0.197) for a in [math.pi / 2 + i / 14 * math.pi for i in range(15)]], 0.06, at=(0, 0.6, 0.091))
    kit.remesh(half, 0.012, 0)
    kit.deform(half, lambda p: (p[0], p[1], p[2] + 0.034 - 0.034 * min(1, (math.hypot(p[0], p[1] - 0.6) / 0.2) ** 2.4) - 0.027))
    it.add(half, paint('#b7a47a', 'wood', wash=0.9), 0.0)
    it.add(ring(add(c, (0, 0, 0.008)), 0.203, 0.017, rot=FACING, seg=32, rseg=7), iron(), 0.8)
    it.add(lathe([(0, 0.0), (0.068, 0.0), (0.064, 0.014), (0.05, 0.034), (0.022, 0.05), (0, 0.052)], c=add(c, (0, 0, 0.035)), seg=20, rot=FACING), iron(), 0.8)
    nails(it, [(math.cos(a) * 0.203, 0.6 + math.sin(a) * 0.203, 0.1) for a in [i / 8 * TAU + 0.2 for i in range(8)]], 0.012, paint('iron', 'metal'))
    # a blow it once took
    it.add(lines([[(0.05, 0.75, 0.108), (0.12, 0.66, 0.112), (0.17, 0.55, 0.1)]], 0.006), dark(), 0.0)
    it.finish()


@recipe('wall_shelf')
def wall_shelf():
    it = hung('wall_shelf', 2200, tex=384)
    wood = paint(OAK, 'wood', edge=0.7)
    it.add(kit.join([box((0, 0.52, 0.115), (0.92, 0.035, 0.22), rot=(0, 0, 0.012), bevel=0.008)] + [box((s * 0.34, 0.505, 0.1), (0.045, 0.03, 0.2), bevel=0.006) for s in (-1, 1)] + [tube([(s * 0.34, 0.32, 0.02), (s * 0.34, 0.36, 0.09), (s * 0.34, 0.49, 0.17)], 0.02, seg=6) for s in (-1, 1)] + [box((s * 0.34, 0.42, 0.012), (0.05, 0.24, 0.022), bevel=0.006) for s in (-1, 1)], 'shelf'), wood, 0.9)
    y = 0.538
    # bottles
    for x, z, r, h, color, lie in ((-0.39, 0.1, 0.042, 0.2, '#2f5a3a', 0), (-0.295, 0.13, 0.034, 0.26, '#6a3a1c', 0), (-0.335, 0.05, 0.03, 0.17, '#33506e', 0)):
        b = lathe([(0, 0), (r * 0.9, 0.0), (r, 0.012), (r, h * 0.5), (r * 0.8, h * 0.62), (r * 0.32, h * 0.72), (r * 0.3, h * 0.92), (r * 0.42, h * 0.93), (r * 0.42, h), (0, h)], c=(x, y, z), seg=14)
        it.add(b, paint(color, 'gem', rough=0.15, vary=0.14), 0.7)
        it.add(limb((x, y + h * 0.95, z), (x, y + h * 1.07, z), r * 0.28, r * 0.3, seg=7, rings=2), paint('#a98a5a', 'wood'), 0.4)
    f.skull(it, (-0.165, y + 0.072, 0.12), 0.07, rot=(0, 0.35, 0), detail=0.8)
    # three books, the last leaning
    for x, t, h, lean, col in ((-0.055, 0.05, 0.21, 0, '#7a2f28'), (0.0, 0.055, 0.25, 0, '#2f5a42'), (0.082, 0.048, 0.205, 0.3, '#8a6430')):
        up = lambda o: kit.transform(o, rot=(0, 0, lean), pivot=(x, y, 0.1))
        it.add(up(box((x, y + h / 2, 0.11), (t, h, 0.15), bevel=0.007)), paint(col, 'leather', wash=0.8, edge=0.9), 0.5)
        it.add(up(box((x, y + h / 2 + 0.002, 0.105), (t - 0.016, h, 0.142))), paint('#cbb88e', 'cloth'), 0.0)
        it.add(up(kit.join([box((x, y + h * k, 0.185), (t, 0.012, 0.01)) for k in (0.2, 0.7, 0.8)], 'bands')), paint('gold', 'metal'), 0.0)
    # the cat of stone: curled up, one ear chipped, its tail round its nose and over the edge
    cx, cz = 0.29, 0.125
    cat = [ball((cx, y + 0.055, cz), 0.1, sq=(1.15, 0.62, 0.78)), ball((cx + 0.06, y + 0.07, cz - 0.01), 0.07, sq=(1, 0.75, 0.9)), ball((cx - 0.085, y + 0.062, cz + 0.035), 0.05, sq=(1.05, 0.85, 0.95)), ball((cx - 0.12, y + 0.048, cz + 0.06), 0.022, sub=2)]
    cat += [limb((cx - 0.085 + d, y + 0.095, cz + 0.03 + e), (cx - 0.09 + d * 1.25, y + 0.095 + h, cz + 0.028 + e * 1.2), 0.018, 0.004, seg=6) for d, e, h in ((-0.024, 0.02, 0.045), (0.024, -0.016, 0.028))]
    cat += [tube([(cx + 0.11, y + 0.03, cz + 0.02), (cx + 0.07, y + 0.022, cz + 0.085), (cx - 0.03, y + 0.02, cz + 0.1), (cx - 0.045, y - 0.045, cz + 0.11), (cx - 0.02, y - 0.11, cz + 0.11), (cx + 0.01, y - 0.13, cz + 0.11)], [0.022, 0.022, 0.019, 0.017, 0.014, 0.009], seg=8)]
    o = kit.fuse(cat, 0.006, 1)
    for k in (-1, 1):
        kit.crease(o, (cx - 0.105 + k * 0.018, y + 0.074, cz + 0.076), (cx - 0.09 + k * 0.034, y + 0.072, cz + 0.076), 0.007, 0.007)
    it.add(o, paint('#8c8a86', 'stone', wash=1.0, edge=0.9), 1.6)
    it.finish()


@recipe('mask_wall')
def mask_wall():
    it = hung('mask_wall', 2200, tex=384)
    woods = ['#6b4a2e', '#8a5a2e', '#4a3526', '#7a3a22', '#94805a']
    white, black = paint('#d6ccb4', 'paint', wash=0.8), dark()

    def mask(c, s, color, mouth, long=1.3, wide=1.0, lean=0.0, horns=False, tint=None):
        """The mask is carved at size 1 (half its width) and put up at c."""
        turned = lambda o: kit.transform(o, rot=(0, 0, lean), scale=s, at=c)
        o = kit.fuse([ball((0, 0, 0), 1.0, sq=(wide, long, 0.55)), limb((0, 0.35 * long, 0.5), (0, -0.12 * long, 0.66), 0.12, 0.2)] + [limb((k * 0.14, 0.42 * long, 0.5), (k * 0.68 * wide, 0.36 * long, 0.36), 0.13, 0.12) for k in (-1, 1)] + ([ball((0, -0.5 * long, 0.36), 0.4, sq=(1.3, 1, 0.9))] if mouth == 'pout' else []), 0.075, 1)
        holes = [ball((k * 0.38 * wide, 0.16 * long, 0.55), 0.2, sq=(1.15, 0.62, 1.4)) for k in (-1, 1)]
        gap = {'grin': lambda: [tube([(-0.62 * wide, -0.25 * long, 0.5), (-0.3, -0.52 * long, 0.56), (0.3, -0.52 * long, 0.56), (0.62 * wide, -0.25 * long, 0.5)], [0.1, 0.2, 0.2, 0.1], seg=8)], 'howl': lambda: [ball((0, -0.52 * long, 0.4), 0.33, sq=(0.8, 1.25, 1.4))], 'slot': lambda: [box((0, -0.5 * long, 0.5), (1.05, 0.3, 0.8), bevel=0.05)], 'pout': lambda: [ball((0, -0.5 * long, 0.66), 0.19, sq=(1, 1, 2))], 'sad': lambda: [tube([(-0.55 * wide, -0.68 * long, 0.46), (-0.25, -0.42 * long, 0.58), (0.25, -0.42 * long, 0.58), (0.55 * wide, -0.68 * long, 0.46)], [0.1, 0.16, 0.16, 0.1], seg=8)]}[mouth]()
        for h in holes + gap:
            kit.cut(o, h)
        kit.deform(o, lambda p: (p[0], p[1], max(p[2], 0.0)))
        it.add(turned(o), paint(color, 'wood', wash=1.0, edge=0.7), 1.2)
        it.add(turned(ball((0, -0.05, 0.02), 0.85, sq=(wide, long, 0.2))), black, 0.2)
        if tint == 'stripes':
            it.add(turned(kit.join([limb((k * 0.62 * wide, y, 0.36), (k * 0.25, y - 0.1, 0.55), 0.06, 0.06, seg=5) for k in (-1, 1) for y in (-0.12 * long, -0.3 * long)] + [limb((0, 0.9 * long, 0.2), (0, 0.45 * long, 0.55), 0.09, 0.07, seg=5)], 'paint')), white, 0.0)
        if tint == 'dots':
            it.add(turned(kit.join([ball((math.cos(a) * 0.72 * wide, math.sin(a) * 0.72 * long, 0.36), 0.085, sub=2) for a in [i / 11 * TAU for i in range(11)]], 'dots')), white, 0.0)
        if mouth in ('grin', 'slot'):
            n = 7
            it.add(turned(kit.join([box(((i - 3) * (0.16 if mouth == 'grin' else 0.125), -(0.5 - (0.028 * (i - 3) ** 2 if mouth == 'grin' else 0)) * long, 0.42 - 0.02 * abs(i - 3)), (0.1, 0.26, 0.12), rot=(0, 0, (i - 3) * 0.08), bevel=0.02) for i in range(n) if i != 4], 'teeth')), white, 0.5)
        if horns:
            it.add(turned(kit.join([tube([(k * 0.5, 0.95 * long, 0.1), (k * 0.95, 1.2 * long, 0.14), (k * 0.85, 1.65 * long, 0.25)], [0.2, 0.15, 0.02], seg=7) for k in (-1, 1)], 'horns')), paint(BONE, 'bone', wash=1.0), 0.7)
    mask((0.0, 0.68, 0.008), 0.15, woods[3], 'howl', 1.4, horns=True, tint='stripes')
    mask((-0.31, 0.87, 0.006), 0.125, woods[1], 'grin', 1.05, 1.15, lean=0.12)
    mask((0.31, 0.86, 0.006), 0.12, woods[4], 'sad', 1.5, 0.95, lean=-0.05)
    mask((-0.28, 0.45, 0.006), 0.12, woods[2], 'pout', 1.35, 0.95, lean=-0.06, tint='dots')
    mask((0.29, 0.44, 0.006), 0.128, woods[0], 'slot', 1.15, 1.1, lean=0.3)
    it.finish()


@recipe('prayer_ribbons')
def prayer_ribbons():
    it = hung('prayer_ribbons', 2300, tex=256)
    rnd = random.Random(7)
    wood = paint(OLD, 'wood', edge=0.7)
    it.add(kit.join([box((0, 1.0, 0.02), (0.92, 0.06, 0.035), rot=(0, 0, 0.012), bevel=0.008), box((0, 0.8, 0.02), (0.86, 0.05, 0.035), rot=(0, 0, -0.015), bevel=0.008)], 'rails'), wood, 0.7)
    colors = ['#7d3a32', '#b3a382', '#56696f', '#8f7238', '#5f6846', '#c0b496']
    spots = []
    for row, y, n in ((0, 1.0, 13), (1, 0.8, 12)):
        for i in range(n):
            spots.append((-0.42 + 0.84 * (i + 0.5) / n + rnd.uniform(-0.015, 0.015), y + rnd.uniform(-0.012, 0.012), row))
    nails(it, [(x, y, 0.045) for x, y, _ in spots], 0.009)
    groups = {('a', 0): [], ('b', 0): [], ('c', 0): []}
    names = ['a', 'b', 'c']
    for m, px in zip(names, (-0.28, 0.0, 0.28)):
        it.pivot(m, (px, 0.95, 0.05))
    cloths = {}
    for i, (x, y, row) in enumerate(spots):
        m = names[min(2, int((x + 0.42) / 0.28))]
        for j in range(4):
            L, w = rnd.uniform(0.2, 0.52), rnd.uniform(0.007, 0.012)
            ph, sway, z = rnd.uniform(0, 6), rnd.uniform(-0.045, 0.045), 0.05 + 0.011 * j + 0.012 * (row == 0) + rnd.uniform(0, 0.006)
            o = sheet(lambda u, v: (x + (u - 0.5) * w * 2 * (0.7 + 0.3 * min(1, v * 5)) + sway * v + 0.01 * math.sin(v * 7 + ph), y - v * L + (0.02 * abs(u - 0.5) if v > 0.98 else 0), z + 0.016 * math.sin(v * 9 + ph) * v), 1, 5, 0.003)
            cloths.setdefault((m, (i * 3 + j * 5 + rnd.randrange(2)) % len(colors)), []).append(o)
    for (m, k), os_ in cloths.items():
        it.add(kit.join(os_, 'ribbons'), paint(colors[k], 'cloth', wash=0.9, vary=0.14), 1.0, move=m)
    it.finish()


@recipe('stained_window')
def stained_window():
    it = hung('stained_window', 1600, tex=384)
    rock = paint(PALE, 'stone', wash=0.95)
    W, S = 0.25, 0.68  # half the opening, where its arch springs

    def arc(w, y0, n=10):
        """A pointed arch: two arcs, each round a point beyond the middle."""
        r = w * 1.7
        cx = r - w
        a1 = math.acos(cx / r)
        right = [(-cx + r * math.cos(a1 * i / n), S + r * math.sin(a1 * i / n)) for i in range(n + 1)]
        return [(-w, y0), (w, y0)] + right + [(-x, y) for x, y in reversed(right[:-1])]
    body = plate(arc(W + 0.09, 0.26), 0.11, at=(0, 0, 0.055), bevel=0.012)
    kit.cut(body, plate(arc(W, 0.35), 0.4))
    kit.remesh(body, 0.012, 1)
    it.add(kit.noise_displace(body, 0.007, 0.06, 4), rock, 1.2)
    it.add(stone((0, 0.275, 0.075), (0.76, 0.06, 0.15), seed=3), rock, 0.6)
    glasspane = plate(arc(W + 0.005, 0.34), 0.012, at=(0, 0, 0.03))
    kit.remesh(glasspane, 0.0055, 0)
    # the picture: a white hand holding a flame, over hills
    def pane(x, y, z):
        d = math.hypot(x, y - 0.79)
        if (abs(x) * 1.5 + (y - 0.79) * 0.7 < 0.075) and y > 0.755 - 0.02 and y < 0.9:
            return 0
        if d < 0.125:
            return 1
        if y < 0.72 and abs(x) < 0.05 + 0.03 * (y > 0.62) and y > 0.42:
            return 2
        if y < 0.47 + 0.05 * math.sin(x * 9 + 1):
            return 3
        a = math.atan2(y - 0.79, x)
        return 4 if int((a + math.pi) / TAU * 14) % 2 else 5
    # one pane is out
    kit.cut(glasspane, plate([(0.14, 0.52), (0.245, 0.5), (0.245, 0.62), (0.15, 0.6)], 0.2))
    glass = [paint(c, 'glow', emit=e) for c, e in (('#ffd27a', 0.9), ('#c2502a', 0.55), ('#cfc6ac', 0.5), ('#41704e', 0.4), ('#35589a', 0.5), ('#5f3f80', 0.42))]
    it.add(zoned(glasspane, pane), glass, 0.9)
    it.add(plate(arc(W, 0.35), 0.006, at=(0, 0, 0.006)), dark(), 0.3)
    c = (0, 0.79)
    lead = [[(math.cos(a) * 0.125, c[1] + math.sin(a) * 0.125, 0.038) for a in [i / 24 * TAU for i in range(25)]]]
    for i in range(14):
        a = i / 14 * TAU - math.pi
        far = 0.125
        while far < 0.6 and abs(math.cos(a) * far) < W and c[1] + math.sin(a) * far > 0.47 and (c[1] + math.sin(a) * far < S or math.hypot(abs(math.cos(a) * far) + W * 0.7, c[1] + math.sin(a) * far - S) < W * 1.7):
            far += 0.01
        lead.append([(math.cos(a) * 0.125, c[1] + math.sin(a) * 0.125, 0.038), (math.cos(a) * far, c[1] + math.sin(a) * far, 0.038)])
    lead.append([(x, 0.47 + 0.05 * math.sin(x * 9 + 1), 0.038) for x in [-W + i / 12 * 2 * W for i in range(13)]])
    lead += [[(k * 0.05, 0.42, 0.038), (k * 0.05, 0.62, 0.038), (k * 0.08, 0.64, 0.038), (k * 0.08, 0.71, 0.038)] for k in (-1, 1)] + [[(x, 0.345, 0.038), (x, 0.47 + 0.05 * math.sin(x * 9 + 1), 0.038)] for x in (-0.13, 0.0, 0.13)] + [[(x, 0.73, 0.038), (x, 0.65, 0.038)] for x in (-0.03, 0.0, 0.03)]
    it.add(lines(lead, 0.0055), paint('#1a1a1e', 'metal', rough=0.6), 0.9)
    for p in it.parts:  # brought under the wall's top
        kit.transform(p[0], scale=(1, 0.91, 1), pivot=(0, 0.24, 0))
    it.finish()


@recipe('gargoyle_wall')
def gargoyle_wall():
    it = hung('gargoyle_wall', 1900, 0.5, tex=384)
    rock = paint('#7a7468', 'stone', wash=1.0, vary=0.1)
    it.add(stone((0, 0.7, 0.025), (0.6, 0.56, 0.05), seed=6, rough=0.012), paint(DARK, 'stone'), 0.7)
    parts = [ball((0, 0.72, 0.07), 0.2, sq=(1.0, 1.05, 0.62)), limb((0, 0.77, 0.17), (0, 0.67, 0.225), 0.035, 0.055), ball((0, 0.52, 0.09), 0.1, sq=(1.25, 0.6, 0.9))]
    for k in (-1, 1):
        parts += [limb((k * 0.03, 0.8, 0.185), (k * 0.17, 0.86, 0.1), 0.036, 0.034), ball((k * 0.13, 0.66, 0.12), 0.065), ball((k * 0.035, 0.655, 0.23), 0.026, sub=2)]
        parts += [limb((k * 0.17, 0.74, 0.07), (k * 0.33, 0.83, 0.06), 0.06, 0.012, sq=0.45)]  # ears
        parts += [tube([(k * 0.1, 0.89, 0.09), (k * 0.14, 1.0, 0.09), (k * 0.09, 1.08, 0.13)], [0.045, 0.033, 0.006], seg=8)]
        parts += [limb((k * 0.13, 0.62, 0.13), (k * 0.1, 0.5, 0.14), 0.034, 0.03)]
    head = kit.fuse(parts, 0.009, 1)
    kit.cut(head, ball((0, 0.578, 0.22), 0.09, sq=(1.05, 0.66, 1.6)))
    for k in (-1, 1):
        kit.inflate(head, (k * 0.075, 0.755, 0.18), 0.042, -0.035)
    # one horn broken short
    kit.cut(head, box((0.12, 1.08, 0.1), (0.2, 0.12, 0.2), rot=(0, 0, 0.4)))
    it.add(flush(kit.noise_displace(head, 0.008, 0.035, 2)), rock, 1.9)
    it.add(kit.join([ball((k * 0.075, 0.755, 0.158), 0.025, sub=2) for k in (-1, 1)], 'eyes'), paint('#9a9484', 'stone'), 0.4)
    it.add(ball((0, 0.578, 0.1), 0.08, sq=(1, 0.65, 0.6)), dark(), 0.3)
    it.add(kit.join([spike((x, 0.625 - abs(x) * 0.25, 0.195 - abs(x) * 0.3), (0, -1, 0), 0.045, 0.012, 5) for x in (-0.055, 0.055)] + [spike((x, 0.53, 0.18), (0, 1, 0), 0.03, 0.01, 5) for x in (-0.035, 0.03)], 'teeth'), rock, 0.7)
    # what the water left: a green beard down the wall
    stain = [tube([(x, 0.525, 0.17), (x * 1.05, 0.48, 0.13 - abs(x)), (x * 1.2, 0.44, 0.055)], [0.018, 0.016, 0.02], seg=6, sq=0.5) for x in (-0.05, -0.015, 0.02, 0.055)]
    drips = [limb((x, 0.5, 0), (x * 1.12, 0.5 - L, 0), w, w * 0.35, bulge=0.004, seg=10) for x, L, w in ((-0.1, 0.14, 0.03), (-0.055, 0.27, 0.032), (-0.01, 0.37, 0.033), (0.035, 0.24, 0.03), (0.075, 0.32, 0.03), (0.11, 0.12, 0.024))]
    stain.append(kit.deform(kit.join(drips, 'drips'), lambda p: (p[0], p[1], 0.012 + p[2] * 0.4)))
    it.add(kit.join(stain, 'stain'), paint('#3d4a2c', 'stone', wash=0.8, vary=0.16, rough=0.4), 0.7)
    f.moss(it, [((-0.24, 0.985, 0.03), 0.05), ((0.2, 0.44, 0.045), 0.05), ((-0.26, 0.46, 0.04), 0.035)])
    it.finish()


@recipe('relief_battle')
def relief_battle():
    it = hung('relief_battle', 2000, tex=384)
    rock, pale = paint('#8c8371', 'stone', wash=1.0), paint('#c2b8a2', 'stone', wash=0.4)
    slab_ = stone((0, 0.66, 0.025), (0.92, 0.52, 0.05), seed=5)
    # a corner has fallen
    kit.cut(slab_, plate([(0.34, 1.0), (0.5, 1.0), (0.5, 0.78), (0.42, 0.8), (0.4, 0.88), (0.35, 0.89)], 0.4))
    it.add(slab_, rock, 0.9)
    it.add(kit.join([box((-0.05, 0.925, 0.05), (0.8, 0.03, 0.05), bevel=0.008), box((0, 0.42, 0.055), (0.92, 0.045, 0.07), bevel=0.01)], 'rims'), rock, 0.6)
    men, shields, gouges = [], [], []
    rnd = random.Random(4)
    for i, x in enumerate((-0.38, -0.25, -0.12, 0.05, 0.18, 0.31)):
        k = 1 if x < 0 else -1  # two files meeting in the middle
        lean = k * 0.05
        hip, neck = (x, 0.58, 0.05), (x + lean, 0.72, 0.065)
        if i == 3:  # the one who falls
            hip, neck = (0.06, 0.52, 0.05), (0.0, 0.6, 0.075)
        head = add(neck, (lean * 0.4, 0.052, 0.012))
        men += [limb(hip, neck, 0.04, 0.05, sq=0.8), ball(head, 0.034), limb(add(head, (0, 0.012, 0)), add(head, (0, 0.034, 0)), 0.037, 0.02), limb(hip, (hip[0] + k * 0.05, 0.5, 0.055), 0.028, 0.022), limb((hip[0] + k * 0.05, 0.5, 0.055), (hip[0] + k * 0.035, 0.445, 0.05), 0.02, 0.018), limb(hip, (hip[0] - k * 0.05, 0.445, 0.05), 0.028, 0.016)]
        men += [limb(add(neck, (0, -0.02, 0.02)), add(neck, (-k * 0.01, 0.06, 0.03)) if i % 2 else add(neck, (k * 0.05, 0.02, 0.035)), 0.019, 0.014)]
        gouges.append((head[0], head[1] - 0.004, head[2] + 0.03))
        if i != 3:
            shields.append(ball((x + k * 0.055, 0.61, 0.085), 0.052, sq=(0.85, 1.15, 0.35)))
        if i == 1:
            men.append(tube([(x - 0.13, 0.7, 0.085), (x + 0.24, 0.84, 0.085)], 0.008, seg=5))
        if i in (0, 2):
            men.append(tube([(x + k * 0.02, 0.66, 0.09), (x + k * 0.03 + 0.05, 0.9, 0.075)], 0.008, seg=5))
        if i == 4:
            men.append(tube([(x + 0.12, 0.88, 0.085), (x - 0.2, 0.76, 0.085)], 0.008, seg=5))
        if i == 5:
            men.append(blade(add(neck, (0, 0.05, 0.02)), add(neck, (-0.03, 0.16, 0.02)), 0.026, 0.012))
    o = kit.fuse(men, 0.007, 1)
    for g in gouges:  # every face struck off flat
        kit.cut(o, box(add(g, (0, 0, 0.012)), (0.08, 0.052, 0.045), rot=(rnd.uniform(-0.3, 0.1), rnd.uniform(-0.4, 0.4), rnd.uniform(-0.4, 0.4))))
    it.add(o, rock, 2.0)
    it.add(kit.join(shields, 'shields'), rock, 1.1)
    it.add(kit.join([limb(add(g, (rnd.uniform(-0.02, 0.02) - 0.014, d, -0.015)), add(g, (rnd.uniform(-0.02, 0.02) + 0.014, d + 0.012, -0.015)), 0.011, 0.009, seg=5) for g in gouges for d in (-0.016, 0.0, 0.014)], 'scars'), pale, 0.0)
    it.finish()


@recipe('memorial_plaque')
def memorial_plaque():
    it = hung('memorial_plaque', 1500)
    rock = paint('#6d6a66', 'stone', wash=0.95)
    pts = [(-0.31, 0.3), (0.31, 0.3), (0.31, 0.9), (0.22, 0.93)] + [(0.2 * math.cos(a), 0.93 + 0.13 * math.sin(a)) for a in [i / 12 * math.pi for i in range(13)]] + [(-0.22, 0.93), (-0.31, 0.9)]
    o = plate(pts, 0.05, at=(0, 0, 0.025), bevel=0.012)
    kit.remesh(o, 0.012, 1)
    it.add(kit.noise_displace(o, 0.006, 0.07, 3), rock, 1.0)
    it.add(kit.join([box((0, 0.3, 0.05), (0.7, 0.05, 0.1), bevel=0.012), box((0, 0.895, 0.045), (0.6, 0.02, 0.03), bevel=0.006)] + [box((s * 0.29, 0.6, 0.045), (0.03, 0.56, 0.03), bevel=0.006) for s in (-1, 1)], 'rim'), rock, 0.7)
    # an hourglass lying on its side under the arch
    glass = [lathe([(0.05, -0.06), (0.05, -0.05), (0.012, 0.0), (0.05, 0.05), (0.05, 0.06)], c=(0, 0.965, 0.055), seg=14, sq=0.5, rot=(0, 0, math.pi / 2))] + [box((k * 0.065, 0.965, 0.055), (0.012, 0.115, 0.03), bevel=0.003) for k in (-1, 1)]
    it.add(kit.join(glass, 'hourglass'), rock, 0.7)
    rnd = random.Random(9)
    names, fresh = [], []
    row = 0
    for col, x0 in ((0, -0.245), (1, 0.03)):
        for r in range(11):
            y = 0.845 - r * 0.045
            if col == 1 and r > 6:
                continue
            x, end = x0, x0 + rnd.uniform(0.15, 0.215)
            to = fresh if (col, r) == (1, 6) else names
            while x < end:
                h = rnd.uniform(0.012, 0.019)
                kind = rnd.randrange(3)
                to.append([(x, y - h / 2, 0), (x + 0.001, y + h / 2, 0)])
                if kind:
                    to.append([(x, y + (h / 2 if kind == 1 else 0), 0), (x + 0.012, y - (0 if kind == 1 else h / 2), 0)])
                x += 0.019 if rnd.random() > 0.16 else 0.032
    inlay(it, [lines(names, 0.0032)], paint('#262422', 'stone', wash=0.2), 0.052, 0.6)
    inlay(it, [box((0.13, 0.575, 0), (0.24, 0.042, 0.02), bevel=0.008)], paint('#97928a', 'stone', wash=0.2), 0.05, 0.3)
    inlay(it, [lines(fresh, 0.0045)], paint('#efe8d8', 'stone', wash=0.0), 0.056, 0.6)
    # the mason's chisel and the dust, still on the ledge
    it.add(kit.join([limb((0.08, 0.337, 0.075), (0.19, 0.337, 0.088), 0.01, 0.008, seg=7), limb((0.19, 0.337, 0.088), (0.225, 0.335, 0.092), 0.008, 0.012, sq=0.4, seg=7)], 'chisel'), iron(), 0.7)
    it.add(kit.noise_displace(ball((0.13, 0.325, 0.072), 0.06, sq=(1.5, 0.18, 0.4)), 0.01, 0.02, 2), paint('#d5cfc2', 'stone', wash=0.3), 0.5)
    it.add(kit.join([limb((-0.2, 0.33, 0.07), (-0.13, 0.336, 0.08), 0.006, 0.003, seg=5)] + [ball((-0.115 + dx, 0.34 + dy, 0.082), 0.018, sq=(1, 0.7, 1), sub=2) for dx, dy in ((0, 0), (0.018, 0.004), (0.008, 0.012))], 'flower'), paint('#7a4a4a', 'cloth'), 0.6)
    it.finish()


@recipe('burial_niche')
def burial_niche():
    it = hung('burial_niche', 1900, 0.35, tex=384)
    rock = paint('#6e675c', 'stone', wash=1.0)
    y0, y1 = 0.44, 0.84
    course = [((0, y0 - 0.045, 0.12), (0.94, 0.09, 0.24)), ((-0.24, y1 + 0.05, 0.1), (0.46, 0.1, 0.2)), ((0.235, y1 + 0.045, 0.095), (0.46, 0.09, 0.19))]
    course += [((s * 0.425, y, 0.095), (0.09, h, 0.19)) for s in (-1, 1) for y, h in ((y0 + 0.1, 0.19), (y0 + 0.295, 0.19))]
    it.add(kit.join([stone(c, s, seed=i + 2, rough=0.01) for i, (c, s) in enumerate(course)], 'stones'), rock, 1.2)
    it.add(box((0, 0.64, 0.01), (0.84, 0.42, 0.014)), paint('#1b1816', 'stone', wash=0.5, edge=0.1), 0.3)
    # the dead one: linen drawn tight, bound at ankles, knees, breast and neck
    y, z = y0 + 0.075, 0.125
    lie = [ball((-0.31, y + 0.012, z), 0.062, sq=(1.15, 1, 0.95)), limb((-0.25, y - 0.01, z), (-0.2, y, z), 0.045, 0.07), limb((-0.2, y, z), (0.0, y - 0.006, z), 0.082, 0.07), limb((0.0, y - 0.006, z), (0.2, y - 0.012, z), 0.072, 0.052), limb((0.2, y - 0.012, z), (0.315, y - 0.012, z), 0.05, 0.036), limb((0.32, y - 0.02, z), (0.335, y + 0.045, z), 0.036, 0.024), limb((-0.17, y + 0.06, z + 0.03), (-0.05, y + 0.062, z + 0.01), 0.026, 0.022)]
    body = kit.fuse(lie, 0.008, 2)
    kit.deform(body, lambda p: (p[0], p[1] + 0.0016 * math.sin(p[0] * 110 + p[2] * 60), p[2] + 0.0016 * math.sin(p[0] * 90 + p[1] * 70)))
    linen = paint('#b3a688', 'cloth', wash=1.0, vary=0.1)
    it.add(body, linen, 1.8)
    it.add(kit.join([ring((x, y + dy, z), r, 0.009, rot=(0, 0, math.pi / 2 + 0.12), seg=18, rseg=5) for x, r, dy in ((-0.245, 0.052, -0.004), (-0.1, 0.083, 0), (0.07, 0.069, -0.008), (0.235, 0.05, -0.012))], 'cords'), paint('#5a4630', 'cloth'), 0.8)
    # the end of the shroud and one hand have slipped over the edge
    it.add(sheet(lambda u, v: (-0.02 + (u - 0.5) * (0.19 - 0.05 * v), y0 + 0.012 - (0.0 if v < 0.35 else (v - 0.35) * 0.26 + 0.02 * math.sin(u * 9)), 0.16 + min(v, 0.35) * 0.24 + 0.006 * math.sin(u * 14)), 12, 12, 0.008), linen, 0.8)
    bones = [f.bone((-0.1, y0 + 0.05, 0.19), (-0.17, y0 + 0.02, 0.245), 0.009)] + [tube([(-0.17 - i * 0.012, y0 + 0.015, 0.247), (-0.18 - i * 0.017, y0 - 0.02, 0.252), (-0.18 - i * 0.017, y0 - 0.05 - 0.01 * (i == 1), 0.248)], [0.0065, 0.006, 0.004], seg=5) for i in range(-1, 3)]
    it.add(kit.join(bones, 'hand'), paint(BONE, 'bone', wash=1.0), 0.9)
    web = [tube([(0.38, 0.84 - i * 0.05, 0.17), (0.3 + i * 0.012, 0.8 - i * 0.02, 0.165), (0.25 - i * 0.02 + 0.06 * (i == 2), 0.84, 0.17)], 0.0025, seg=4, samples=2) for i in (0.6, 1.4, 2.2)]
    it.add(kit.join(web, 'web'), paint('#cfcabd', 'cloth', wash=0), 0.6)
    it.finish()


# ---------------------------------------------------------------- lamps


@recipe('skull_lantern')
def skull_lantern():
    it = hung('skull_lantern', 1500, 0.5, tex=384)
    m = iron()
    it.add(kit.join([box((0, 0.85, 0.012), (0.08, 0.26, 0.022), bevel=0.008), tube([(0, 0.93, 0.02), (0, 1.0, 0.08), (0, 1.0, 0.17), (0, 0.95, 0.195), (0, 0.925, 0.18)], [0.016, 0.015, 0.013, 0.011, 0.006], seg=7), tube([(0, 0.78, 0.02), (0, 0.84, 0.06), (0, 0.97, 0.1)], 0.011, seg=6)], 'bracket'), m, 1.0)
    nails(it, [(0, 0.76, 0.024), (0, 0.95, 0.024)], 0.013, paint('iron', 'metal'))
    it.add(chain([(0, 0.955, 0.19), (0, 0.8, 0.19)], 0.045, 0.028, 0.005), m, 0.9)
    c, r = (0, 0.62, 0.175), 0.115
    for i, (o, mat, d) in enumerate(trinkets.skull((0, 0, 0), r, bone='#cbbd98', jaw=True)):
        if i == 0:  # the crown is sawn off to let the smoke out
            kit.cut(o, box((0, r * 1.35, 0), (r * 3, r * 0.9, r * 3)))
        it.add(kit.transform(o, rot=(0.08, 0, 0.04), at=c), paint('#ffb04a', 'glow', emit=1.6) if i == 1 else mat, d)
    it.add(lathe([(0, 0), (r * 0.6, 0), (r * 0.66, 0.02), (0, 0.02)], c=add(c, (0, r * 0.62, -r * 0.12)), seg=16), paint('#ffa03a', 'glow', emit=0.9), 0.4)
    it.add(kit.join([ball(add(c, (0, -r * 0.18, r * 0.86)), r * 0.09, sq=(1, 1.4, 1), sub=2)] , 'nose'), paint('#ff9a34', 'glow', emit=1.2), 0.0)
    f.candle(it, add(c, (0.0, r * 0.6, -r * 0.1)), 0.075, 0.024)
    # held by three hooks round the brow
    hoop = ring(add(c, (0, r * 0.62, -r * 0.1)), r * 0.93, 0.008, sq=1.1, seg=24, rseg=6)
    legs = [tube([add(c, (math.sin(a) * r * 0.93, r * 0.62, -r * 0.1 + math.cos(a) * r * 1.02)), add(c, (math.sin(a) * r * 0.5, r * 1.3, -r * 0.05 + math.cos(a) * r * 0.5)), (0, 0.8, 0.19)], 0.0055, seg=5) for a in (0.9, TAU - 0.9, math.pi)]
    it.add(kit.join([hoop, ring((0, 0.8, 0.19), 0.018, 0.005, rot=FACING, seg=12, rseg=5)] + legs, 'cradle'), m, 0.9)
    it.finish()


@recipe('sconce_dead')
def sconce_dead():
    it = hung('sconce_dead', 2300, 0.6, ghost_share=0.36)
    m = rust()
    rnd = random.Random(4)
    # smoke-black: thin veils one on the other, each narrower, all fading as they climb
    for i, (w, top, x0) in enumerate(((0.105, 0.98, 0), (0.084, 0.93, 0.008), (0.064, 0.87, -0.006), (0.044, 0.79, 0.004), (0.05, 1.05, 0.03), (0.04, 0.9, -0.04))):
        p, q = rnd.uniform(0, 6), rnd.uniform(0, 6)

        def veil(u, v, w=w, top=top, x0=x0, i=i, p=p, q=q):
            k = 2 * u - 1
            wide = w * (0.45 + 1.1 * v) * (1 - v) ** 0.7 * (1 + 0.22 * math.sin(v * 17 + p + k) + 0.12 * math.sin(v * 31 + q * k))
            return (x0 * v * 2 + 0.022 * math.sin(v * 7 + 0.4 * i) * v + k * max(0.002, wide), 0.5 + (top - 0.5) * v, 0.003 + 0.0025 * i)
        it.ghost(sheet(veil, 2, 11, 0.0016), '#2b2725', top='#4a4541', alpha=(0.36, 0.02), rough=0.95)
    it.add(plate([(-0.045, 0.3), (0, 0.25), (0.045, 0.3), (0.055, 0.48), (0.03, 0.55), (-0.03, 0.55), (-0.055, 0.48)], 0.022, at=(0, 0, 0.012), bevel=0.006), m, 0.8)
    arm = tube([(0, 0.34, 0.02), (0, 0.33, 0.09), (0, 0.4, 0.15), (0, 0.47, 0.155)], [0.016, 0.015, 0.014, 0.014], seg=8)
    curl = tube([(0, 0.36, 0.06), (0, 0.43, 0.075), (0, 0.44, 0.045), (0, 0.415, 0.04)], [0.011, 0.01, 0.008, 0.004], seg=6)
    it.add(kit.join([arm, curl], 'arm'), m, 1.0)
    # the basket: three of its four staves, one bent out; nothing in it but ash and a stub
    y, c = 0.48, (0, 0, 0.155)
    basket = [lathe([(0, y), (0.05, y), (0.062, y + 0.012), (0.056, y + 0.02), (0, y + 0.012)], c=c, seg=12)]
    for i, a in enumerate((0.5, 1.9, 3.5, 5.0)):
        bend = 1.5 if i == 0 else 1.0
        d = (math.sin(a), 0, math.cos(a) * (1 if math.cos(a) > 0 else 0.85))
        basket.append(tube([add(c, (d[0] * 0.052, y, d[2] * 0.052)), add(c, (d[0] * 0.08 * (bend * 0.6 + 0.4), y + 0.07, d[2] * 0.08 * (bend * 0.6 + 0.4))), add(c, (d[0] * 0.075 * bend, y + 0.15 - (0.06 if i == 0 else 0), d[2] * 0.075 * bend))], [0.01, 0.009, 0.007], seg=6))
    pts = [add(c, (math.sin(a) * 0.08, y + 0.1 + 0.012 * math.sin(a * 2), math.cos(a) * 0.075)) for a in [1.4 + i / 14 * 4.4 for i in range(15)]]
    basket.append(tube(pts, 0.008, seg=6, samples=1))
    it.add(kit.transform(kit.join(basket, 'basket'), scale=1.25, pivot=(0, y, 0.155)), m, 1.5)
    it.add(kit.join([limb((0.0, y + 0.015, 0.155), (0.025, y + 0.075, 0.16), 0.024, 0.02, seg=8), ball((-0.015, y + 0.018, 0.165), 0.032, sq=(1, 0.5, 1), sub=2)], 'stub'), paint('#2a211c', 'wood', wash=1.0, edge=0.9), 0.6)
    web = [tube([(-0.05, 0.54, 0.02), (-0.045, 0.52 - i * 0.03, 0.06 + i * 0.01), (-0.045, 0.56 - i * 0.05, 0.125)], 0.0022, seg=4, samples=2) for i in range(3)]
    it.add(kit.join(web, 'web'), paint('#cfcabd', 'cloth', wash=0), 0.6)
    it.finish()


@recipe('sconce_crystal')
def sconce_crystal():
    it = hung('sconce_crystal', 1700, 0.5, tex=384, ghost_share=0.12)
    m = iron()
    it.add(plate([(0, 0.24), (0.05, 0.33), (0.045, 0.5), (0.07, 0.58), (0, 0.66), (-0.07, 0.58), (-0.045, 0.5), (-0.05, 0.33)], 0.022, at=(0, 0, 0.012), bevel=0.006), m, 0.8)
    c = (0, 0.6, 0.15)
    # a claw on a bent wrist
    claw = [tube([(0, 0.36, 0.02), (0, 0.35, 0.1), (0, 0.43, 0.155), (0, 0.5, 0.15)], [0.022, 0.02, 0.022, 0.034], seg=8), ball((0, 0.505, 0.15), 0.042, sq=(1, 0.7, 1))]
    for i in range(4):
        a = i / 4 * TAU + 0.6
        s, k = math.sin(a), math.cos(a)
        claw.append(tube([add(c, (s * 0.03, -0.09, k * 0.03)), add(c, (s * 0.085, -0.05, k * 0.085)), add(c, (s * 0.09, 0.035, k * 0.085)), add(c, (s * 0.052, 0.1, k * 0.05))], [0.016, 0.017, 0.013, 0.002], seg=7))
        claw.append(ball(add(c, (s * 0.09, -0.035, k * 0.088)), 0.019, sub=2))
    it.add(kit.join(claw, 'claw'), m, 1.6)
    shard = crystal((0.0, 0.53, 0.15), (0.12, 1, 0.05), 0.36, 0.05, sides=6, tip=0.42, twist=0.3)
    it.add(shard, paint('#3f9ce0', 'gem', emit=0.45, rough=0.12, edge=1.0, vary=0.16), 0.8)
    it.add(kit.join([crystal((-0.02, 0.53, 0.17), (-0.5, 1, 0.35), 0.19, 0.03, sides=5), crystal((0.03, 0.53, 0.13), (0.75, 1, 0.1), 0.15, 0.026, sides=5)], 'small'), paint('#2f8ad0', 'gem', emit=0.45, rough=0.12), 0.7)
    it.ghost(crystal((-0.001, 0.52, 0.15), (0.12, 1, 0.05), 0.43, 0.076, sides=6, tip=0.38, twist=0.3), '#2b7fd0', top='#c4f0ff', alpha=(0.35, 0.25), glow=0.2, flat=True)
    nails(it, [(0, 0.29, 0.026), (0, 0.61, 0.026)], 0.012, paint('iron', 'metal'))
    it.finish()


# ---------------------------------------------------------------- cells, gates, workshops


@recipe('manacles_bones')
def manacles_bones():
    it = hung('manacles_bones', 1500, 0.35, tex=256)
    m = rust()
    for s in (-1, 1):
        x = s * 0.24
        it.add(plate([(x + math.cos(a) * 0.055, 0.98 + math.sin(a) * 0.055) for a in [i / 6 * TAU for i in range(6)]], 0.02, at=(0, 0, 0.012), bevel=0.005), m, 0.5)
        it.add(ring((x, 0.965, 0.045), 0.03, 0.008, rot=FACING, seg=16, rseg=6), m, 0.6)
    nails(it, [(-0.24, 0.995, 0.026), (0.24, 0.995, 0.026)], 0.013, paint('iron', 'metal'))
    ends = [(-0.26, 0.66, 0.06), (0.22, 0.52, 0.055)]
    it.add(chain([(-0.24, 0.94, 0.045), (-0.255, 0.8, 0.055), (-0.26, 0.715, 0.06)], 0.052, 0.034, 0.0065), m, 1.1)
    it.add(chain([(0.24, 0.94, 0.045), (0.235, 0.75, 0.05), (0.22, 0.575, 0.055)], 0.052, 0.034, 0.0065), m, 1.2)

    def cuff(c, open_):
        """A broad band with its hinge and hasp; the empty one hangs open."""
        front, back = [tube([add(c, (math.cos(a) * 0.05, 0, s * math.sin(a) * 0.05)) for a in [math.pi * i / 12 for i in range(13)]], 0.013, seg=8, samples=1) for s in (1, -1)]
        if open_:
            kit.transform(back, rot=(0, 1.0, 0), pivot=add(c, (0.05, 0, 0)), at=(0, 0, 0.03))
        o = kit.join([front, back], 'cuff')
        kit.deform(o, lambda p: (p[0], c[1] + (p[1] - c[1]) * 2.1, p[2]))
        return kit.join([o, limb(add(c, (0.055, -0.035, 0)), add(c, (0.055, 0.035, 0)), 0.012, 0.012, seg=7), box(add(c, (-0.06, 0, 0)), (0.026, 0.04, 0.03), bevel=0.005)], 'cuff')
    it.add(cuff(ends[0], False), m, 1.1)
    it.add(kit.transform(cuff((0, 0, 0), True), rot=(0.3, 0.3, 1.15), at=add(ends[1], (0.018, 0.005, 0.035))), m, 1.1)
    # the hand that stayed: two arm bones through the iron, wrist, five fingers hanging
    x, y, z = ends[0]
    bones = [f.bone((x + 0.012, y + 0.055, z), (x + 0.012, y - 0.05, z + 0.004), 0.013), f.bone((x - 0.018, y + 0.045, z + 0.004), (x - 0.016, y - 0.05, z + 0.004), 0.011)]
    bones += [ball((x - 0.02 + 0.014 * (i % 4), y - 0.072 - 0.014 * (i // 4), z + 0.004), 0.0125, sub=2) for i in range(8)]
    for dx, L in ((-0.036, 0.1), (-0.014, 0.125), (0.008, 0.13), (0.03, 0.115)):
        p = (x + dx * 0.7, y - 0.092, z + 0.004)
        q = (x + dx * 1.35, y - 0.092 - L * 0.42, z + 0.012)
        r = (x + dx * 1.6, y - 0.1 - L * 0.78, z + 0.03)
        t = (x + dx * 1.5, y - 0.1 - L * 1.05, z + 0.018)
        bones += [f.bone(p, q, 0.0085), f.bone(q, r, 0.0075), f.bone(r, t, 0.006)]
    bones += [f.bone((x + 0.03, y - 0.075, z + 0.01), (x + 0.066, y - 0.125, z + 0.03), 0.0085), f.bone((x + 0.066, y - 0.125, z + 0.03), (x + 0.066, y - 0.168, z + 0.04), 0.007)]
    it.add(kit.join(bones, 'hand'), paint(BONE, 'bone', wash=1.0), 2.0)
    it.finish()


@recipe('hook_rail')
def hook_rail():
    it = hung('hook_rail', 1900, 0.4)
    m, wood = iron(), paint(BLACKWOOD, 'wood', edge=0.7)
    it.add(box((0, 0.96, 0.02), (0.9, 0.1, 0.035), rot=(0, 0, -0.01), bevel=0.008), wood, 0.6)
    it.add(kit.join([limb((-0.44, 0.93, 0.13), (0.44, 0.93, 0.13), 0.016, 0.016, seg=8, rings=2)] + [tube([(s * 0.4, 0.99, 0.036), (s * 0.4, 0.99, 0.11), (s * 0.4, 0.93, 0.13)], 0.013, seg=6) for s in (-1, 1)], 'rail'), m, 0.8)
    nails(it, [(s * x, 0.97, 0.04) for s in (-1, 1) for x in (0.4, 0.15)], 0.015, paint('iron', 'metal'))

    def hook(x, L, r=0.055, face=0.4):
        o = tube([(0, 0.02, -0.016), (0, 0.022, 0.012), (0, 0, 0.018), (0, -L * 0.55, 0.004), (0, -L, 0.0), (0, -L - r * 0.9, r * 0.55), (0, -L - r * 0.75, r * 1.45), (0, -L - r * 0.05, r * 1.7)], [0.008, 0.01, 0.01, 0.01, 0.011, 0.012, 0.009, 0.001], seg=7, samples=4)
        return kit.transform(o, rot=(0, face, 0), at=(x, 0.93, 0.13))
    it.add(kit.join([hook(-0.32, 0.17, face=0.9), hook(-0.16, 0.24, 0.07, 0.6), hook(0.14, 0.15, face=1.1), hook(0.3, 0.2, 0.06, 0.7)], 'hooks'), paint('#6a5a52', 'metal', wash=1.0, rough=0.5), 1.6)
    it.pivot('hook', (0.0, 0.93, 0.13))
    it.add(hook(0.0, 0.32, 0.085, 0.75), paint('#8a7a70', 'metal', wash=1.0, rough=0.42), 1.5, move='hook')
    # a gnawed ham and a cloth on two of the others
    it.add(f.bone((-0.11, 0.72, 0.19), (-0.09, 0.44, 0.17), 0.024), paint(BONE, 'bone', wash=1.0), 0.8)
    meat = kit.noise_displace(limb((-0.108, 0.65, 0.188), (-0.096, 0.53, 0.176), 0.034, 0.064, seg=12), 0.016, 0.04, 2)
    it.add(meat, paint('#7a3128', 'skin', wash=1.0, vary=0.2), 0.9)
    it.add(sheet(lambda u, v: (0.355 + (u - 0.5) * (0.05 + 0.1 * v), 0.7 - v * 0.27 + 0.03 * math.sin(u * 5), 0.17 + 0.016 * math.sin(u * 13 + v * 3)), 14, 10, 0.007), paint('#9a8a6c', 'cloth', wash=1.0, vary=0.16), 0.9)
    it.finish()


@recipe('tally_scratches')
def tally_scratches():
    it = hung('tally_scratches', 1100, 0.3)
    n, blocks = 2, []
    for y, row in ((0.88, [(-0.24, 0.36), (0.17, 0.46)]), (0.69, [(-0.05, 0.62), (0.355, 0.19)]), (0.5, [(-0.28, 0.3), (0.1, 0.46)])):
        for x, w in row:
            n += 1
            blocks.append(stone((x, y, 0.02), (w - 0.008, 0.182, 0.035), seed=n, rough=0.006, bevel=0.012))
    it.add(kit.join(blocks, 'blocks'), paint('#6f685d', 'stone', wash=0.8), 1.0)
    rnd = random.Random(12)
    cuts = []
    for row in range(7):
        y = 0.925 - row * 0.068
        x = (-0.4 if 0.785 < y or y < 0.6 else -0.34) + rnd.uniform(0, 0.012)
        stop = -0.04 if row == 6 else 0.31 if y < 0.6 else 0.38  # the last row breaks off
        while x < stop:
            left = 5 if row < 6 or x < -0.12 else 2
            for i in range(min(left, 4)):
                xx = x + i * 0.0155
                cuts.append([(xx + rnd.uniform(-0.003, 0.003), y + 0.025 + rnd.uniform(-0.004, 0.004), 0), (xx + rnd.uniform(-0.003, 0.003), y - 0.025 + rnd.uniform(-0.004, 0.004), 0)])
            if left < 5:
                break
            cuts.append([(x - 0.012, y - 0.018, 0), (x + 0.058, y + 0.018, 0)])
            x += 0.083
    inlay(it, [lines(cuts, 0.0045)], paint('#e6dcc6', 'stone', wash=0.0, edge=0), 0.04, 0.8)
    # the nail that wrote them, stuck in the joint, a thread on it
    it.add(kit.join([limb((0.05, 0.595, 0.03), (0.075, 0.56, 0.13), 0.007, 0.009, seg=6), ball((0.076, 0.559, 0.133), 0.014, sq=(1, 1, 0.5), sub=2)], 'nail'), rust(), 0.8)
    it.add(tube([(0.068, 0.57, 0.1), (0.07, 0.5, 0.1), (0.062, 0.42, 0.075)], 0.004, seg=5), paint('#8a3a2a', 'cloth'), 0.5)
    it.finish()


@recipe('barred_window')
def barred_window():
    it = hung('barred_window', 1800, 0.45)
    c, w, h = (0, 0.76), 0.34, 0.34
    stones = [((0, c[1] + 0.235, 0.075), (0.66, 0.13, 0.15)), ((0, c[1] - 0.22, 0.09), (0.62, 0.1, 0.18))] + [((s * 0.24, c[1] + dy, 0.07), (0.14 + 0.03 * ((dy > 0) == (s > 0)), 0.165, 0.14)) for s in (-1, 1) for dy in (0.085, -0.085)]
    it.add(kit.join([stone(p, s, seed=i + 3, rough=0.009) for i, (p, s) in enumerate(stones)], 'frame'), paint('#746d62', 'stone', wash=1.0), 1.2)
    it.add(box((c[0], c[1], 0.014), (w, h + 0.02, 0.016)), paint('#8fb4d8', 'glow', emit=0.75), 0.4)
    # night cloud before the light
    it.add(kit.join([ball((dx, c[1] + dy, 0.022), r, sq=(1.8, 0.5, 0.1), sub=2) for dx, dy, r in ((-0.09, 0.05, 0.06), (0.1, -0.03, 0.07), (0.02, 0.12, 0.05), (-0.05, -0.12, 0.06))], 'cloud'), paint('#6a92bc', 'glow', emit=0.45), 0.0)
    bars = []
    for i in range(4):
        x = -0.114 + i * 0.076
        if i == 2:  # filed through and bent aside
            bars += [tube([(x, c[1] + 0.18, 0.085), (x, c[1] + 0.09, 0.085), (x + 0.02, c[1] + 0.03, 0.105)], 0.013, seg=7), tube([(x, c[1] - 0.18, 0.085), (x, c[1] - 0.1, 0.085), (x + 0.035, c[1] - 0.05, 0.12)], 0.013, seg=7)]
        else:
            bars.append(limb((x, c[1] - 0.19, 0.085), (x, c[1] + 0.19, 0.085), 0.013, 0.013, seg=7, rings=2))
    bars.append(limb((-0.18, c[1] + 0.075, 0.085), (0.18, c[1] + 0.075, 0.085), 0.011, 0.011, seg=7, rings=2))
    it.add(kit.join(bars, 'bars'), rust(), 1.4)
    # a strip of cloth tied to one bar
    it.add(kit.join([ring((-0.114, c[1] - 0.08, 0.085), 0.017, 0.007, seg=10, rseg=5), sheet(lambda u, v: (-0.114 + (u - 0.5) * 0.04 + 0.01 * math.sin(v * 5), c[1] - 0.08 - v * 0.2, 0.105 + 0.085 * min(1, v * 1.6) + 0.008 * math.sin(v * 8)), 2, 8, 0.005)], 'rag'), paint('#a08c68', 'cloth', wash=0.9), 0.8)
    it.finish()


@recipe('arrow_slit')
def arrow_slit():
    it = hung('arrow_slit', 1500, 0.45, tex=384)
    out, n, y = [], 10, 0.27
    for i, h in enumerate((0.2, 0.17, 0.2, 0.18)):
        for s in (-1, 1):
            n += 1
            w = 0.2 if (i + (s > 0)) % 2 else 0.155
            o = stone((s * (0.06 + w / 2), y + h / 2, 0.07), (w, h - 0.008, 0.14), seed=n, rough=0.008)
            # splayed: the slot widens into the room
            kit.deform(o, lambda p, s=s: (p[0] - s * 0.028 * kit.smoothstep(0.12, 0.05, abs(p[0])) * (1 - p[2] / 0.14), p[1], p[2]))
            out.append(o)
        y += h
    out += [stone((0, 1.055, 0.08), (0.46, 0.09, 0.16), seed=31), stone((0, 0.23, 0.095), (0.5, 0.08, 0.19), seed=32)]
    for o in out[:-2]:  # the crossed slot for a crossbow's aim
        kit.cut(o, box((0, 0.655, 0.07), (0.27, 0.062, 0.4), bevel=0.012))
    it.add(kit.join(out, 'stones'), paint(STONE, 'stone', wash=1.0), 1.2)
    it.add(box((0, 0.64, 0.012), (0.3, 0.76, 0.014)), paint('#cfe0ea', 'glow', emit=1.0), 0.5)
    # one arrow came in
    it.add(limb((0.05, 0.86, 0.13), (0.17, 0.95, 0.245), 0.006, 0.006, seg=6), paint(OAK, 'wood'), 0.6)
    it.add(kit.join([sheet(lambda u, v, a=a: (0.145 + u * 0.03 + math.cos(a) * v * 0.022, 0.931 + u * 0.0225 + math.sin(a) * v * 0.022, 0.221 + u * 0.028), 2, 1, 0.003) for a in (0.6, 2.7, 4.8)], 'fletch'), paint('#a03a28', 'cloth'), 0.6)
    it.finish()


def hammer_at(x, y, L, r, rot=0.0, z=0.05, peen=False):
    """[haft, head] of a hammer hanging by its head, its middle at x, y."""
    turned = lambda o: kit.transform(o, rot=(0, 0, rot), at=(x, y, z))
    haft = turned(limb((0, -L / 2, 0), (0, L / 2, 0), 0.013, 0.011, seg=7))
    if peen:
        return haft, turned(kit.join([limb((-0.05, L / 2, 0), (0.02, L / 2, 0), r, r, seg=8, rings=2), spike((0.02, L / 2, 0), (1, -0.15, 0), 0.06, r * 0.9, 6)], 'head'))
    return haft, turned(box((0, L / 2, 0), (r * 4.4, r * 2, r * 2), bevel=r * 0.35))


@recipe('tool_wall')
def tool_wall():
    it = hung('tool_wall', 2300, 0.35)
    it.add(f.boards((0, 0.68, 0.014), (0.92, 0.72, 0.026), 5, along='x', across='y', seed=4), paint('#4a3728', 'wood', edge=0.7), 0.8)
    hafts, heads, pegs = [], [], []
    for x, y, L, r, rot, peen in ((-0.36, 0.8, 0.28, 0.03, 0.0, False), (-0.2, 0.78, 0.24, 0.024, 0.06, True)):
        a, b = hammer_at(x, y, L, r, rot, 0.055, peen)
        hafts.append(a)
        heads.append(b)
        pegs += [(x - 0.03, y + L / 2 - r * 1.4), (x + 0.03, y + L / 2 - r * 1.4)]
    # tongs: two reins crossing at the rivet
    for k in (-1, 1):
        heads.append(tube([(0.33 + k * 0.035, 0.46, 0.05), (0.33 + k * 0.026, 0.68, 0.05), (0.33 - k * 0.004, 0.83, 0.05), (0.33 - k * 0.045, 0.9, 0.05), (0.33 - k * 0.008, 0.975, 0.05)], [0.009, 0.0095, 0.013, 0.012, 0.009], seg=6))
    heads.append(ball((0.33, 0.832, 0.06), 0.02, sq=(1, 1, 0.8), sub=2))
    pegs.append((0.33, 0.865))
    # a pair of pincers on one peg, crooked
    for k in (-1, 1):
        heads.append(kit.transform(tube([(k * 0.03, -0.14, 0), (k * 0.02, -0.03, 0), (-k * 0.004, 0.03, 0), (-k * 0.035, 0.07, 0), (-k * 0.005, 0.105, 0)], [0.008, 0.009, 0.012, 0.011, 0.007], seg=6), rot=(0, 0, 0.35), at=(-0.07, 0.45, 0.05)))
    pegs.append((-0.085, 0.5))
    it.add(kit.join(hafts, 'hafts'), paint(OAK, 'wood', edge=0.7), 0.9)
    it.add(kit.join(heads, 'heads'), paint('#7d7f86', 'metal', wash=1.0), 1.4)
    it.add(kit.join([limb((x, y, 0.02), (x, y + 0.006, 0.1), 0.009, 0.009, seg=6, rings=2) for x, y in pegs + [(-0.02, 0.9), (0.14, 0.9), (0.1, 0.9), (-0.32, 0.5), (0.13, 0.53)]], 'pegs'), iron(), 0.6)
    # chalk: round what hangs there, and round what is gone
    P = []

    def loop(pts):
        P.append([(x, y, 0) for x, y in pts + pts[:1]])

    def hammer_line(x, y, L, r, g=0.017):
        t, s = y + L / 2, r * 2.2 + g
        loop([(x - 0.013 - g, y - L / 2 - g), (x + 0.013 + g, y - L / 2 - g), (x + 0.013 + g, t - r - g), (x + s, t - r - g), (x + s, t + r + g), (x - s, t + r + g), (x - s, t - r - g), (x - 0.013 - g, t - r - g)])
    hammer_line(-0.36, 0.8, 0.28, 0.03)
    hammer_line(-0.2, 0.78, 0.24, 0.026)
    hammer_line(-0.01, 0.79, 0.26, 0.038)
    # missing: a cleaver, a horseshoe, a file
    loop([(0.09, 0.94), (0.2, 0.94), (0.215, 0.6), (0.18, 0.57), (0.11, 0.58), (0.085, 0.62)])
    loop([(0.11, 0.9), (0.18, 0.9), (0.18, 0.86), (0.11, 0.86)])
    bend = [-1.0 + i / 12 * (math.pi + 2.0) for i in range(13)]
    loop([(-0.32 + math.cos(a) * 0.075, 0.45 + math.sin(a) * 0.08) for a in bend] + [(-0.32 + math.cos(a) * 0.045, 0.45 + math.sin(a) * 0.05) for a in reversed(bend)])
    loop([(0.05, 0.49), (0.05, 0.42), (0.24, 0.4), (0.24, 0.45)])
    loop([(0.33 + x, y) for x, y in ((-0.085, 0.45), (-0.045, 0.78), (-0.09, 0.9), (-0.02, 1.0), (0.02, 1.0), (0.085, 0.9), (0.045, 0.78), (0.085, 0.45))])
    inlay(it, [lines(P, 0.0055)], paint('#e4dfd0', 'cloth', wash=0, edge=0), 0.03, 0.6)
    nails(it, [(s * 0.42, y, 0.03) for s in (-1, 1) for y in (0.4, 0.54, 0.68, 0.82, 0.97)], 0.01)
    it.finish()


def flange(c, r, along, thick=0.022):
    rot = {'x': (0, 0, math.pi / 2), 'y': (0, 0, 0), 'z': FACING}[along]
    return lathe([(0, -thick), (r, -thick), (r * 1.04, 0), (r, thick), (0, thick)], c=c, seg=14, rot=rot)


@recipe('pipe_wall')
def pipe_wall():
    it = hung('pipe_wall', 2100, 0.4, tex=384)
    copper, m = paint('#9a5c3c', 'metal', rough=0.45, wash=1.0, vary=0.16), iron()
    # one runs straight up, the other comes along, bends and leaves by the floor
    it.add(kit.join([limb((-0.27, 0.06, 0.09), (-0.27, 1.05, 0.09), 0.058, 0.058, seg=14, rings=2)] + [flange((-0.27, y, 0.09), 0.08, 'y') for y in (0.22, 0.93)], 'main'), copper, 1.0)
    it.add(kit.join([tube([(-0.27, 0.62, 0.1), (-0.05, 0.62, 0.1), (0.16, 0.62, 0.1), (0.3, 0.6, 0.1), (0.34, 0.48, 0.1), (0.34, 0.25, 0.1), (0.34, 0.01, 0.1)], 0.042, seg=12, samples=5), flange((-0.17, 0.62, 0.1), 0.066, 'x'), flange((0.34, 0.36, 0.1), 0.063, 'y'), flange((0.18, 0.62, 0.1), 0.063, 'x')], 'branch'), paint('#6f6a60', 'metal', rough=0.55, wash=1.0), 1.1)
    # the valve
    it.add(kit.join([ball((0.0, 0.62, 0.1), 0.066, sq=(1.1, 1, 1)), limb((0.0, 0.62, 0.12), (0.0, 0.62, 0.215), 0.018, 0.015, seg=8)], 'valve'), m, 0.9)
    it.pivot('wheel', (0.0, 0.62, 0.225))
    wheel = [ring((0, 0.62, 0.225), 0.095, 0.013, rot=FACING, seg=28, rseg=7), ball((0, 0.62, 0.228), 0.024, sub=2)] + [limb((0, 0.62, 0.225), (math.cos(a) * 0.092, 0.62 + math.sin(a) * 0.092, 0.225), 0.01, 0.009, seg=6, rings=2) for a in [0.35 + i / 4 * TAU for i in range(4)]]
    it.add(kit.join(wheel, 'wheel'), paint('#8f2f22', 'metal', rough=0.5, metal=0.4, wash=1.0), 1.3, move='wheel')
    it.add(kit.join([box((x, y, 0.045), sz, bevel=0.006) for x, y, sz in ((-0.27, 0.8, (0.18, 0.045, 0.09)), (-0.27, 0.36, (0.18, 0.045, 0.09)), (0.34, 0.17, (0.15, 0.04, 0.1)))] + [ring((-0.27, y, 0.09), 0.063, 0.01, seg=16, rseg=5, flat=2.0) for y in (0.8, 0.36)], 'straps'), m, 0.6)
    nails(it, [(x + math.cos(a) * r, y + 0.022, 0.1 + math.sin(a) * r) for x, y, r in ((-0.27, 0.93, 0.066), (-0.27, 0.22, 0.066), (0.34, 0.36, 0.052)) for a in [i / 6 * TAU for i in range(6)]], 0.0095, m)
    # a joint eaten by rust, and the steam it breathes
    it.add(kit.noise_displace(ball((0.18, 0.6, 0.12), 0.05, sq=(0.7, 0.8, 0.9), sub=3), 0.01, 0.02, 3), paint('#8a4a22', 'stone', wash=1.0, vary=0.2), 0.0)
    it.pivot('steam', (0.17, 0.72, 0.13))
    puff = [ball((0.18 + dx, y, 0.14 + dz), r, sub=2) for dx, y, dz, r in ((0, 0.69, 0, 0.028), (0.025, 0.735, 0.01, 0.04), (-0.015, 0.785, 0.015, 0.048), (0.04, 0.825, 0.0, 0.05), (0.0, 0.88, 0.01, 0.042), (0.045, 0.925, 0.005, 0.03))]
    it.add(kit.fuse(puff, 0.01, 2), paint('#8f9594', 'paint', wash=0.5, edge=0.2, rough=0.95), 0.7, move='steam')
    it.finish()


@recipe('gear_wall')
def gear_wall():
    from .samples import gear

    it = hung('gear_wall', 3200, 0.35, tex=384)
    brass, m = paint('bronze', 'metal', rough=0.42, wash=1.0), iron()
    it.add(box((0, 0.68, 0.01), (0.84, 0.72, 0.016)), paint('#191513', 'metal', rough=0.7, wash=0.6), 0.4)
    # the cover: an iron plate torn open from its lower corner
    cover = box((0, 0.68, 0.15), (0.92, 0.8, 0.02), bevel=0.006)
    kit.cut(cover, plate([(-0.36, 0.9), (-0.2, 0.96), (-0.06, 0.92), (0.05, 0.97), (0.2, 0.9), (0.33, 0.86), (0.29, 0.72), (0.37, 0.6), (0.33, 0.45), (0.2, 0.46), (0.12, 0.38), (0.0, 0.43), (-0.14, 0.37), (-0.25, 0.45), (-0.36, 0.47), (-0.31, 0.6), (-0.38, 0.72)], 0.4))
    it.add(cover, rust(), 1.2)
    it.add(kit.join([box((s * 0.44, 0.68, 0.075), (0.035, 0.78, 0.14), bevel=0.005) for s in (-1, 1)] + [box((0, y, 0.075), (0.9, 0.035, 0.14), bevel=0.005) for y in (0.3, 1.06)], 'box'), m, 0.7)
    flap = plate([(0.05, 0.97), (0.2, 0.9), (0.23, 1.02), (0.12, 1.07)], 0.014)
    it.add(kit.transform(flap, rot=(-0.7, 0, 0), pivot=(0.12, 0.94, 0), at=(0, 0, 0.17)), rust(), 0.5)
    nails(it, [(s * 0.42, y, 0.162) for s in (-1, 1) for y in (0.33, 0.56, 0.8, 1.03)] + [(-0.2, 0.32, 0.162), (0.0, 0.32, 0.162), (0.2, 0.32, 0.162), (-0.2, 1.045, 0.162), (0.0, 1.045, 0.162)], 0.017, m)
    spots = [((-0.16, 0.66), 0.2, 16, brass, 5, 0.075), ((0.142, 0.77), 0.1213, 10, paint('copper', 'metal', rough=0.45, wash=1.0), 4, 0.075), ((0.16, 0.527), 0.1213, 10, brass, 4, 0.075)]
    turn = [0.0]
    for (c1, R1, n1, *_), (c2, R2, n2, *_) in zip(spots, spots[1:]):
        al = math.atan2(c2[1] - c1[1], c2[0] - c1[0])
        f1 = (al - turn[-1]) * n1 / TAU % 1
        turn.append(al + math.pi - (0.5 - f1) * TAU / n2)
    for i, ((c, R, n, mat, spokes, z), t) in enumerate(zip(spots, turn)):
        g = gear(R, n, 0.04, hole=0.02 + R * 0.08, spokes=spokes)
        it.pivot(f'gear{i + 1}', (*c, z))
        it.add(kit.transform(g, rot=(0, 0, t), at=(*c, z)), mat, 1.0, move=f'gear{i + 1}')
        it.add(limb((*c, 0.01), (*c, z + 0.055), 0.013, 0.013, seg=8, rings=2), m, 0.3)
    it.finish()


@recipe('drain_spout')
def drain_spout():
    it = hung('drain_spout', 1800, 0.45, tex=384)
    rock, wet = paint(PALE, 'stone', wash=1.0), paint('#46503a', 'stone', wash=0.9, rough=0.35, vary=0.16)
    it.add(kit.noise_displace(lathe([(0, 0.0), (0.27, 0.0), (0.27, 0.03), (0.24, 0.045), (0.22, 0.035), (0, 0.035)], c=(0, 0.74, 0), seg=32, rot=FACING), 0.008, 0.06, 2), paint(STONE, 'stone'), 0.8)
    head = [ball((0, 0.755, 0.09), 0.125, sq=(1, 1.02, 0.85)), limb((0, 0.79, 0.17), (0, 0.71, 0.22), 0.034, 0.05), ball((0, 0.63, 0.12), 0.07, sq=(1.1, 0.6, 1))] + [ball((k * 0.045, 0.69, 0.205), 0.045, sub=2) for k in (-1, 1)] + [limb((k * 0.02, 0.81, 0.18), (k * 0.09, 0.825, 0.14), 0.024, 0.022) for k in (-1, 1)] + [ball((k * 0.105, 0.865, 0.075), 0.036, sq=(1, 1, 0.6), sub=2) for k in (-1, 1)]
    o = kit.fuse(head, 0.007, 1)
    kit.cut(o, ball((0, 0.648, 0.19), 0.055, sq=(1.05, 0.62, 1.5)))
    for k in (-1, 1):
        kit.inflate(o, (k * 0.055, 0.785, 0.175), 0.028, -0.022)
    it.add(flush(o), rock, 1.7)
    mane = []
    for R, n, L, z in ((0.125, 15, 0.1, 0.075), (0.1, 13, 0.09, 0.115)):
        for i in range(n):
            a = i / n * TAU + (0.2 if z > 0.1 else 0)
            if z > 0.1 and -2.2 < (a - TAU if a > math.pi else a) < -0.95:
                continue  # its chin
            p = (math.cos(a) * R, 0.745 + math.sin(a) * R * 1.05, z)
            d = (math.cos(a + 0.35), math.sin(a + 0.35), -0.3)
            mane.append(tube([p, add(p, kit.mul(d, L * 0.5)), add(add(p, kit.mul(d, L)), (math.cos(a + 1.6) * 0.02, math.sin(a + 1.6) * 0.02, 0))], [0.027, 0.024, 0.004], seg=6, samples=3))
    it.add(kit.join(mane, 'mane'), rock, 1.3)
    # green slime where it has always run
    it.add(plate([(-0.1, 0.62), (0.1, 0.62), (0.13, 0.3), (0.17, 0.03), (0.08, 0.02), (-0.03, 0.025), (-0.15, 0.03), (-0.12, 0.35)], 0.014, at=(0, 0, 0.009)), wet, 0.6)
    water = paint('#4a7076', 'gem', rough=0.08, wash=0.5, vary=0.16)
    it.pivot('water', (0, 0.4, 0.05))

    def fall(u, v):
        z = 0.2 * (1 - kit.smoothstep(0, 0.32, v)) + 0.035
        w = 0.032 + 0.035 * v + 0.012 * math.sin(v * 17)
        return ((u - 0.5) * 2 * w + 0.01 * math.sin(v * 9), 0.625 - 0.6 * v ** 1.15, z + 0.012 * math.sin(u * 14 + v * 5))
    it.add(sheet(fall, 12, 26, 0.013), water, 1.2, move='water')
    it.add(kit.join([ball((dx, y, z), 0.011, sq=(0.8, 1.5, 0.8), sub=2) for dx, y, z in ((0.09, 0.3, 0.05), (-0.085, 0.42, 0.05), (0.1, 0.16, 0.05), (-0.1, 0.2, 0.05))], 'drops'), water, 0.3, move='water')
    it.add(kit.noise_displace(ball((0.0, 0.012, 0.13), 0.17, sq=(1.3, 0.09, 0.75)), 0.01, 0.05, 2), water, 0.5)
    f.moss(it, [((-0.2, 0.62, 0.04), 0.045), ((0.2, 0.87, 0.04), 0.04), ((0.13, 0.05, 0.03), 0.045)])
    it.finish()


# ---------------------------------------------------------------- what the water, the rock and the green put there


@recipe('waterline_weed')
def waterline_weed():
    it = hung('waterline_weed', 1900, 0.35)
    # the old waterline: a crust of salt and shells along the wall
    crust = plate([(-0.46, 0.93), (-0.3, 0.955), (-0.1, 0.94), (0.1, 0.965), (0.3, 0.945), (0.46, 0.96), (0.46, 0.895), (0.33, 0.885), (0.2, 0.9), (0.05, 0.875), (-0.12, 0.895), (-0.3, 0.87), (-0.46, 0.89)], 0.03, at=(0, 0, 0.015))
    kit.remesh(crust, 0.009, 1)
    it.add(kit.noise_displace(crust, 0.01, 0.03, 2), paint('#c9c6b6', 'stone', wash=0.8), 0.9)
    it.add(kit.join([lathe([(0, 0), (0.026, 0), (0.017, 0.022), (0.009, 0.022), (0.007, 0.01), (0, 0.008)], c=(x, y, 0.024), seg=8, rot=(math.pi / 2 + 0.2, 0, x)) for x, y in ((-0.38, 0.915), (-0.34, 0.94), (-0.05, 0.92), (0.0, 0.9), (0.03, 0.935), (0.27, 0.92), (0.4, 0.93), (-0.2, 0.9))], 'barnacles'), paint('#b5ac98', 'bone', wash=1.0), 0.6)
    rnd = random.Random(9)
    fronds = [[], [], []]
    for i in range(24):
        x = -0.43 + 0.86 * i / 23 + rnd.uniform(-0.02, 0.02)
        L = (0.3 + 0.32 * abs(math.sin(i * 1.3)) + rnd.uniform(-0.05, 0.05)) * (1.15 if i % 3 == 0 else 0.85)
        w, ph = rnd.uniform(0.016, 0.03), rnd.uniform(0, 6)
        z = 0.035 + 0.02 * (i % 3)
        fronds[i % 3].append(sheet(lambda u, v: (x + (u - 0.5) * 2 * w * math.sin(math.pi * min(1, 0.18 + v * 0.8)) ** 0.7 * (1 + 0.22 * math.sin(v * 26 + ph)) + 0.022 * math.sin(v * 5 + ph), 0.93 - L * v, z + 0.03 * math.sin(v * 3.1) + 0.014 * math.sin(v * 11 + ph) + 0.006 * abs(u - 0.5)), 2, 15, 0.0045))
    for o, c in zip(fronds, ('#3f5a2a', '#5a6a2c', '#2f4a35')):
        it.add(kit.join(o, 'weed'), paint(c, 'skin', rough=0.3, wash=0.8, vary=0.15), 1.2)
    pods = [ball((-0.43 + 0.86 * rnd.random(), rnd.uniform(0.45, 0.85), 0.075), rnd.uniform(0.012, 0.02), sq=(1, 1.4, 1), sub=2) for _ in range(14)]
    it.add(kit.join(pods, 'pods'), paint('#7a7a34', 'skin', rough=0.25), 0.7)
    it.finish()


@recipe('net_wall')
def net_wall():
    it = hung('net_wall', 2200, 0.35, tex=256)
    hooks = [(-0.43, 1.02), (-0.16, 0.97), (0.14, 1.04), (0.43, 0.93)]

    def at(u, v):
        """The net, sagging between its nails and bellying out below."""
        x = -0.43 + 0.86 * u
        i = min(2, max(0, sum(x > h[0] for h in hooks) - 1))
        (x0, y0), (x1, y1) = hooks[i], hooks[i + 1]
        t = (x - x0) / (x1 - x0)
        top = y0 + (y1 - y0) * t - 0.09 * math.sin(math.pi * t)
        L = 0.5 + 0.2 * math.sin(math.pi * u) - 0.2 * kit.smoothstep(0.65, 1, u)
        return (x - 0.06 * v * math.sin(math.pi * u * 2), top - L * v ** 1.05, 0.03 + 0.1 * math.sin(math.pi * min(1, v * 1.1)) * (0.6 + 0.4 * math.sin(u * 9)))
    cords = []
    n, m = 11, 9
    for s in (1, -1):
        for k in range(-m, n + 1):
            pts = []
            for j in range(m + 1):
                u = (k + j if s > 0 else k + m - j) / n
                if 0 <= u <= 1:
                    pts.append(at(u, j / m))
            if len(pts) > 1:
                cords.append(tube(pts, 0.0048, seg=4, samples=1))
    it.add(kit.join(cords, 'net'), paint('#9a8866', 'cloth', wash=0.6), 2.0)
    rope = [tube([at(i / 24, 0) for i in range(25)], 0.012, seg=6, samples=1), tube([at(i / 24, 1) for i in range(25)], 0.009, seg=6, samples=1)]
    cord = paint('#7a6444', 'cloth')
    it.add(kit.join(rope, 'rope'), cord, 1.0)
    # floats of green, blue and amber glass, each in its own cord
    for (u, v), r, col in (((0.2, 0.62), 0.062, '#3f8a6a'), ((0.52, 0.8), 0.072, '#3a7a94'), ((0.78, 0.45), 0.05, '#b0762a')):
        p = add(at(u, v), (0, 0, r * 0.55))
        it.add(ball(p, r), paint(col, 'gem', rough=0.08, vary=0.12), 0.7)
        it.add(kit.join([ring(p, r + 0.002, 0.005, rot=rot, seg=20, rseg=5) for rot in (FACING, (0, 0, 0.3), (0, 0, math.pi / 2 + 0.3))], 'cords'), cord, 0.5)
    nails(it, [(x, y, 0.035) for x, y in hooks], 0.02)
    # a dry starfish
    c = add(at(0.38, 0.4), (0, 0, 0.02))
    it.add(kit.fuse([limb(c, add(c, (math.cos(a) * 0.075, math.sin(a) * 0.075, 0)), 0.024, 0.008) for a in [0.3 + i / 5 * TAU for i in range(5)]], 0.006, 1), paint('#b5623a', 'scale', wash=0.9), 0.8)
    it.finish()


@recipe('life_ring')
def life_ring():
    it = hung('life_ring', 2300, 0.4)
    c = (0, 0.66, 0.065)
    wood, brass = paint('#6a4526', 'wood', edge=0.8), paint('#a5803c', 'metal', wash=1.0)
    turned = lambda o: kit.transform(o, rot=(0, 0, 0.12), pivot=c)
    it.add(turned(ring(c, 0.27, 0.031, rot=FACING, seg=40, rseg=10, flat=0.9)), wood, 1.3)
    it.add(turned(kit.join([ring(add(c, (0, 0, 0.026)), r, 0.0065, rot=FACING, seg=40, rseg=5) for r in (0.249, 0.291)], 'inlay')), brass, 0.5)
    spokes = []
    for i in range(8):
        a = i / 8 * TAU + TAU / 16
        out = (math.cos(a), math.sin(a), 0)
        if i in (0, 5):  # two gone: a stump on the hub, a splinter under the rim
            spokes.append(spike(add(c, kit.mul(out, 0.06)), out, 0.055, 0.017, 6))
            if i:
                spokes.append(spike(add(c, kit.mul(out, 0.25)), kit.mul(out, -1), 0.045, 0.014, 6))
            continue
        turnery = [(0.0, 0.05), (0.014, 0.05), (0.018, 0.1), (0.011, 0.13), (0.019, 0.17), (0.013, 0.22), (0.016, 0.3), (0.012, 0.315), (0.021, 0.35), (0.018, 0.385), (0.008, 0.4), (0, 0.4)]
        spokes.append(kit.aim(lathe(turnery, seg=9), out, c))
    it.add(turned(kit.join(spokes, 'spokes')), paint('#7d5630', 'wood', edge=0.8), 1.8)
    it.add(turned(lathe([(0, -0.035), (0.068, -0.035), (0.075, 0.0), (0.066, 0.025), (0.035, 0.035), (0.028, 0.05), (0, 0.055)], c=c, seg=20, rot=FACING)), brass, 0.8)
    # the peg, the rope it was tied with, weed that dried on it
    it.add(limb((0, 0.955, 0.004), (0, 0.965, 0.13), 0.017, 0.017, seg=8, rings=2), iron(), 0.5)
    rope = [tube([(0.02, 0.985, 0.1), (0.05, 0.93, 0.115), (0.03, 0.88, 0.1), (-0.03, 0.9, 0.1), (-0.02, 0.985, 0.1)], 0.01, seg=6, samples=4), tube([(0.02, 0.97, 0.115), (0.09, 0.8, 0.13), (0.07, 0.6, 0.125), (0.11, 0.42, 0.11), (0.095, 0.3, 0.08)], 0.01, seg=6, samples=5)]
    it.add(kit.join(rope, 'rope'), paint('#a08a5c', 'cloth', wash=0.9), 0.9)
    weed = [sheet(lambda u, v, x=x, L=L: (x + (u - 0.5) * 0.045 * (1 - v * 0.6) + 0.02 * math.sin(v * 6 + x * 40), 0.44 - L * v + 0.6 * x * x, 0.1 + 0.012 * math.sin(v * 9)), 2, 9, 0.005) for x, L in ((-0.16, 0.22), (-0.11, 0.3), (-0.06, 0.18))]
    it.add(kit.join(weed, 'weed'), paint('#4a5a2c', 'cloth', wash=0.9), 0.8)
    it.finish()


@recipe('ivy_wall')
def ivy_wall():
    it = hung('ivy_wall', 2400, 0.35, tex=256)
    rnd = random.Random(21)
    stems = [[(-0.12, 0.0, 0.03), (-0.1, 0.25, 0.03), (-0.2, 0.5, 0.025), (-0.13, 0.75, 0.03), (-0.26, 0.98, 0.025), (-0.24, 1.08, 0.03)], [(-0.1, 0.22, 0.03), (0.05, 0.42, 0.03), (0.04, 0.64, 0.025), (0.2, 0.85, 0.03), (0.17, 1.05, 0.03)], [(0.05, 0.42, 0.03), (0.25, 0.5, 0.025), (0.4, 0.7, 0.03)], [(-0.2, 0.5, 0.025), (-0.36, 0.62, 0.03), (-0.42, 0.8, 0.03)], [(-0.02, 0.0, 0.03), (0.14, 0.14, 0.03), (0.32, 0.22, 0.03), (0.38, 0.36, 0.03)]]
    it.add(kit.join([tube(p, [0.02 - 0.014 * i / (len(p) - 1) for i in range(len(p))], seg=6, samples=4) for p in stems], 'stems'), paint('#4a3828', 'wood', wash=1.0), 1.0)
    # five lobes, folded a little along the middle
    size = 0.09
    lobes = [(0, -0.12), (0.28, -0.3), (0.62, -0.12), (0.46, 0.12), (0.58, 0.5), (0.24, 0.44), (0, 1.0), (-0.24, 0.44), (-0.58, 0.5), (-0.46, 0.12), (-0.62, -0.12), (-0.28, -0.3)]
    leaf = plate([(x * size, y * size) for x, y in lobes], size * 0.08)
    kit.deform(leaf, lambda p: (p[0], p[1], p[2] - abs(p[0]) * 0.45 + size * 0.1))
    leaves = [[], [], []]
    for s in stems:
        n = int(sum(kit.dist(a, b) for a, b in zip(s, s[1:])) / 0.026)
        for i in range(n):
            t = (i + rnd.random()) / n
            p = kit.on_path(s, t)
            if p[1] < 0.06:
                continue
            spread = 0.075 * (0.6 + 0.4 * math.sin(t * 9))
            q = (max(-0.42, min(0.42, p[0] + rnd.uniform(-spread, spread))), min(1.06, p[1] + rnd.uniform(-spread, spread)), 0.045 + rnd.uniform(0, 0.045))
            leaves[rnd.randrange(3) if t < 0.85 else 2].append(kit.transform(kit.copy(leaf), rot=(rnd.uniform(-0.5, 0.15), rnd.uniform(-0.5, 0.5), math.pi + rnd.uniform(-0.9, 0.9)), scale=rnd.uniform(0.65, 1.15), at=q))
    kit.delete(leaf)
    for o, c in zip(leaves, ('#2c4a26', '#3a5a2c', '#5a7034')):
        it.add(kit.join(o, 'leaves'), paint(c, 'skin', wash=0.7, rough=0.5, vary=0.14), 1.6)
    # joints it has burst: stones pushed out of the wall
    it.add(kit.join([stone((0.27, 0.99, 0.03), (0.22, 0.12, 0.06), rot=(0.12, 0.2, 0.1), seed=3), stone((-0.36, 0.36, 0.03), (0.2, 0.13, 0.06), rot=(-0.05, -0.2, -0.12), seed=4)], 'stones'), paint(STONE, 'stone'), 0.7)
    it.finish()


@recipe('bracket_fungus')
def bracket_fungus():
    it = hung('bracket_fungus', 1700, 0.4, tex=256)
    rim = paint('#9fe8d0', 'glow', emit=0.8)
    shelves = [(-0.12, 0.98, 0.15, 0.13), (0.1, 0.84, 0.2, 0.19), (-0.17, 0.72, 0.17, 0.16), (0.03, 0.56, 0.24, 0.22), (0.27, 0.62, 0.1, 0.1), (-0.24, 0.45, 0.12, 0.12), (0.13, 0.36, 0.15, 0.14), (-0.06, 0.27, 0.09, 0.09)]
    tops, rims, gills = [], [], []
    for i, (x, y, w, d) in enumerate(shelves):
        def cap(u, v):
            a = math.pi * u
            r = v * (1 + 0.06 * math.sin(a * 5 + i * 2))
            return (x + math.cos(a) * w * r, y - 0.045 * v * v + 0.008 * math.cos(v * 19) + 0.03 * (1 - v), 0.004 + math.sin(a) * d * r)
        tops.append(sheet(cap, 20, 10, 0.022))
        rims.append(tube([add(cap(j / 22, 1.0), (0, -0.006, 0.002)) for j in range(23)], 0.0125, seg=6, samples=1))
        gills.append(ball((x, y - 0.03, 0.0), 1.0, sq=(w * 0.8, 0.045, d * 0.8)))
    under = kit.join(gills, 'gills')
    kit.deform(under, lambda p: (p[0], p[1], max(0.002, p[2])))
    it.add(kit.join(tops, 'caps'), paint('#8a7358', 'skin', wash=1.0, vary=0.18, rough=0.7), 1.7)
    it.add(kit.join(rims, 'rims'), rim, 1.2)
    it.add(under, paint('#cbbfa4', 'skin', wash=0.8), 0.8)
    rnd = random.Random(3)
    it.add(kit.join([ball((rnd.uniform(-0.34, 0.34), rnd.uniform(0.2, 1.0), 0.012), rnd.uniform(0.01, 0.02), sub=2) for _ in range(12)], 'buds'), rim, 0.5)
    # rot spread on the wall round it
    patch = plate([(math.cos(a) * (0.36 + 0.05 * math.sin(a * 5)), 0.62 + math.sin(a) * (0.44 + 0.04 * math.sin(a * 7))) for a in [i / 40 * TAU for i in range(40)]], 0.012, at=(0, 0, 0.007))
    it.add(patch, paint('#3c4034', 'fur', wash=0.8, vary=0.18), 0.5)
    it.finish()


@recipe('web_great')
def web_great():
    it = hung('web_great', 2200, 0.35, tex=256)
    rnd = random.Random(5)
    c, n = (0.03, 0.62), 15
    spoke = []
    for i in range(n):
        a = i / n * TAU + rnd.uniform(-0.08, 0.08)
        spoke.append((a, min(0.45 / max(0.01, abs(math.cos(a))), 0.46 / max(0.01, abs(math.sin(a)))) * 0.97))
    P = lambda a, r: (max(-0.46, min(0.46, c[0] + math.cos(a) * r)), c[1] + math.sin(a) * r, 0.085 - 0.075 * min(1, r / 0.45) ** 1.5)
    silk = paint('#d9d6cc', 'cloth', wash=0, edge=0)
    it.add(kit.join([tube([P(a, 0.0), P(a, far * 0.5), P(a, far)], [0.0035, 0.0035, 0.005], seg=4, samples=2) for a, far in spoke], 'spokes'), silk, 1.6)
    turns = []
    for j in range(12):
        r = 0.045 + j * 0.0325
        for i, (a, far) in enumerate(spoke):
            b, far2 = spoke[(i + 1) % n]
            b += TAU if i == n - 1 else 0
            if r > min(far, far2) * 0.97 or (j in (6, 7, 8) and i in (2, 3)):  # a rent
                continue
            turns.append(tube([P(a, r), P((a + b) / 2, r * 0.93), P(b, r + 0.0015)], 0.0028, seg=3, samples=1))
    it.add(kit.join(turns, 'turns'), silk, 1.6)
    # something bound tight and hung head down
    x, y = -0.09, 0.56
    lump = [ball((x, y - 0.23, 0.12), 0.05, sq=(0.95, 1.15, 1)), limb((x, y - 0.16, 0.115), (x, y + 0.02, 0.125), 0.075, 0.07), limb((x, y + 0.02, 0.125), (x + 0.015, y + 0.27, 0.1), 0.066, 0.026), limb((x + 0.05, y - 0.1, 0.15), (x - 0.03, y - 0.02, 0.17), 0.022, 0.02)]
    it.add(kit.fuse(lump, 0.008, 2), paint('#bdb8a8', 'cloth', wash=1.0), 1.6)
    wraps = []
    for i in range(11):
        t = i / 10
        r = kit.curve([(0, 0.052), (0.18, 0.074), (0.5, 0.073), (0.75, 0.05), (1, 0.03)], t)
        wraps.append(ring((x + 0.012 * t, y - 0.25 + 0.5 * t, 0.12 - 0.012 * t), r, 0.005, rot=(rnd.uniform(-0.25, 0.25), 0, rnd.uniform(-0.5, 0.5)), seg=16, rseg=4))
    it.add(kit.join(wraps, 'wraps'), silk, 0.7)
    it.add(kit.join([tube([(x + 0.03, y - 0.2, 0.14), (x + 0.07, y - 0.24, 0.16), (x + 0.075, y - 0.3, 0.16)], [0.011, 0.01, 0.008], seg=6)] + [tube([(x + 0.075, y - 0.3, 0.16), (x + 0.068 + k * 0.009, y - 0.335, 0.165 - 0.005 * k)], 0.004, seg=4) for k in range(4)], 'hand'), paint(BONE, 'bone', wash=1.0), 0.8)
    # its maker, up in a corner
    s = (0.27, 0.87, 0.06)
    spider = [ball(s, 0.036, sq=(1, 1.15, 0.8)), ball(add(s, (-0.028, -0.038, 0.004)), 0.021, sub=2)]
    for k in (-1, 1):
        for i in range(4):
            q, e = add(s, (-0.02, -0.025, 0.005)), (0.9 + i * 0.55) * k - 2.2
            d = (math.cos(e), math.sin(e))
            spider.append(tube([q, add(q, (d[0] * 0.045, d[1] * 0.045, 0.035)), add(q, (d[0] * 0.095, d[1] * 0.095, -0.03))], [0.006, 0.005, 0.002], seg=5, samples=2))
    it.add(kit.join(spider, 'spider'), paint('#241c1a', 'fur', wash=0.6, edge=0.9), 1.4)
    it.finish()


@recipe('vein_wall')
def vein_wall():
    it = hung('vein_wall', 1700, 0.4, tex=256)
    rnd = random.Random(14)
    main = [(-0.4, 0.2, 0), (-0.27, 0.36, 0), (-0.3, 0.52, 0), (-0.1, 0.6, 0), (-0.04, 0.76, 0), (0.14, 0.8, 0), (0.2, 0.96, 0), (0.4, 1.04, 0)]
    side = [[(-0.1, 0.6, 0), (0.06, 0.52, 0), (0.12, 0.38, 0), (0.27, 0.3, 0)], [(0.14, 0.8, 0), (0.3, 0.72, 0), (0.37, 0.76, 0)]]
    long = lambda p: sum(kit.dist(a, b) for a, b in zip(p, p[1:]))
    # split rock on both lips of the crack
    rocks, bits = [], []
    for p, step, r0 in ((main, 0.046, 0.105), (side[0], 0.06, 0.08), (side[1], 0.07, 0.065)):
        n = max(3, int(long(p) / step))
        for i in range(n + 1):
            q = kit.on_path(p, i / n)
            d = kit.norm(kit.sub(kit.on_path(p, min(1, i / n + 0.03)), kit.on_path(p, max(0, i / n - 0.03))))
            s = 1 if i % 2 else -1
            r = r0 * rnd.uniform(0.75, 1.15)
            x, y = q[0] - d[1] * s * (r + 0.004), q[1] + d[0] * s * (r + 0.004)
            rocks.append(boulder((max(-0.46 + r, min(0.46 - r, x)), min(1.12 - r, y), 0.012), r, sq=(1, 1, 0.7), seed=i + int(r0 * 1000), n=13))
    rocks += [tube([add(q, (0, 0, 0.004)) for q in p], w, seg=10, sq=0.35) for p, w in ((main, 0.1), (side[0], 0.075), (side[1], 0.06))]
    o = kit.join(rocks, 'rocks')
    kit.deform(o, lambda p: (max(-0.468, min(0.468, p[0])), min(1.115, p[1]), max(0.0, p[2])))
    it.add(o, paint('#514b46', 'stone', wash=1.0), 1.4)
    # the metal, in crooked bright lumps
    for p, step, r0 in ((main, 0.055, 0.04), (side[0], 0.055, 0.029), (side[1], 0.055, 0.024)):
        n = int(long(p) / step)
        for i in range(n + 1):
            q = kit.on_path(p, i / n)
            bits.append(boulder((q[0] + rnd.uniform(-0.01, 0.01), q[1], 0.03), r0 * rnd.uniform(0.7, 1.2), sq=(1.1, 1.1, 1.2), seed=i * 3 + 1, n=9))
    bits += [tube([add(q, (0, 0, 0.03)) for q in p], w, seg=6, samples=3) for p, w in ((main, 0.028), (side[0], 0.019), (side[1], 0.016))]
    it.add(kit.join(bits, 'ore'), paint('#ffc95a', 'glow', emit=0.55, vary=0.18), 1.5)
    # a pick left hanging in it
    it.add(tube([(0.06, 0.93, 0.13), (0.06, 0.83, 0.17), (0.055, 0.74, 0.12), (0.05, 0.7, 0.05)], [0.006, 0.017, 0.015, 0.006], seg=6, samples=4), iron(), 0.8)
    it.add(limb((0.06, 0.85, 0.165), (0.2, 0.55, 0.21), 0.013, 0.015, seg=8), paint(OAK, 'wood', edge=0.7), 0.8)
    it.finish()


@recipe('crack_glow')
def crack_glow():
    it = hung('crack_glow', 1700, 0.35)
    mid = [(0.1, 1.1), (0.02, 0.98), (0.11, 0.86), (-0.03, 0.74), (0.0, 0.62), (-0.13, 0.5), (-0.05, 0.38), (-0.14, 0.26), (-0.1, 0.14)]
    wide = [0.012, 0.03, 0.036, 0.05, 0.062, 0.058, 0.044, 0.028, 0.008]
    both = list(enumerate(zip(mid, wide)))
    gap = [(x - w, y) for _, ((x, y), w) in both] + [(x + w * 0.9 + (0.012 if i % 2 else -0.004), y - 0.012) for i, ((x, y), w) in reversed(both)]
    forks = [[(0.0, 0.66), (0.13, 0.6), (0.2, 0.5), (0.33, 0.44), (0.22, 0.46), (0.14, 0.52), (0.02, 0.58)], [(-0.09, 0.55), (-0.2, 0.62), (-0.24, 0.74), (-0.34, 0.8), (-0.25, 0.7), (-0.21, 0.58), (-0.1, 0.48)]]
    # blocks of the wall itself, split across
    blocks, n = [], 5
    for y, row in ((0.985, [(-0.235, 0.42), (0.205, 0.45)]), (0.755, [(-0.1, 0.62), (0.325, 0.22)]), (0.525, [(-0.26, 0.38), (0.185, 0.5)]), (0.295, [(-0.12, 0.6), (0.305, 0.24)])):
        for x, w in row:
            n += 1
            blocks.append(stone((x, y, 0.045), (w - 0.006, 0.224, 0.09), seed=n, rough=0.008, bevel=0.012))
    cutters = [plate(g, 0.5) for g in (gap, *forks)]
    for b in blocks:
        for g in cutters:
            kit.cut(b, g, keep_cutter=True)
    for g in cutters:
        kit.delete(g)
    it.add(kit.join(blocks, 'blocks'), paint('#3f3936', 'stone', wash=1.0), 1.4)
    # light at the bottom of it
    it.add(plate([(-0.4, 0.22), (0.38, 0.22), (0.38, 1.06), (-0.4, 1.06)], 0.01, at=(0, 0, 0.016)), paint('#ff4a12', 'glow', emit=0.75, vary=0.2), 0.4)
    rnd = random.Random(6)
    lumps = [boulder((mid[i][0] + rnd.uniform(-0.6, 0.6) * wide[i], mid[i][1] + rnd.uniform(-0.03, 0.03), 0.035), wide[i] * 0.5, seed=i, n=9) for i in range(1, 8) for _ in (0, 1)]
    it.add(kit.join(lumps, 'crust'), paint('#5a1c10', 'glow', emit=0.4), 0.7)
    it.add(tube([(x, y, 0.024) for x, y in mid[1:-1]], [w * 0.5 for w in wide[1:-1]], seg=6, samples=2), paint('#ffa030', 'glow', emit=1.0), 0.6)
    it.finish()


@recipe('timber_brace')
def timber_brace():
    it = hung('timber_brace', 2100, 0.4)
    earth = paint('#5c5046', 'stone', wash=1.0)
    # the wall swells and spills between the planks
    bulge = kit.noise_displace(ball((0.02, 0.6, -0.03), 0.4, sq=(1.0, 1.05, 0.36), sub=4), 0.05, 0.12, 3)
    kit.deform(bulge, lambda p: (p[0], p[1], max(0.0, p[2])))
    it.add(bulge, earth, 1.0)
    it.add(kit.join([boulder((x, y, 0.09), r, seed=i + 2, n=12) for i, (x, y, r) in enumerate(((0.1, 0.72, 0.075), (-0.12, 0.55, 0.08), (0.17, 0.48, 0.06), (-0.05, 0.8, 0.055), (0.03, 0.34, 0.06)))], 'stones'), paint(STONE, 'stone', wash=1.0), 1.0)
    wood, fresh = paint(OLD, 'wood', edge=0.8), paint('#8a6a44', 'wood', edge=0.6)
    it.add(kit.join([box((-0.31, 0.56, 0.12), (0.11, 1.1, 0.05), rot=(0, 0, 0.03), bevel=0.008), box((0.3, 0.55, 0.125), (0.12, 1.08, 0.05), rot=(0, 0, -0.04), bevel=0.008)], 'posts'), wood, 1.0)
    it.add(kit.join([box((0.0, 0.88, 0.17), (0.92, 0.11, 0.04), rot=(0, 0.02, -0.06), bevel=0.007), box((-0.01, 0.25, 0.165), (0.9, 0.1, 0.04), rot=(0, 0, 0.05), bevel=0.007)], 'planks'), fresh, 0.9)
    # the middle plank has cracked outward
    it.add(kit.join([box((-0.2, 0.6, 0.185), (0.46, 0.1, 0.036), rot=(0, -0.13, 0.13), bevel=0.006), box((0.23, 0.6, 0.18), (0.42, 0.1, 0.036), rot=(0, 0.16, -0.1), bevel=0.006)] + [spike((s * 0.01, 0.6 + dy, 0.205), (-s, dy * 6, 0.35), 0.09, 0.012, 4) for s, dy in ((1, 0.03), (-1, 0.01), (1, -0.02), (-1, -0.035))], 'cracked'), wood, 1.1)
    # wedges hammered in behind
    wedge = lambda x, y, rot: kit.transform(plate([(-0.04, -0.06), (0.04, -0.06), (0.018, 0.08), (-0.018, 0.08)], 0.05, bevel=0.005), rot=(0, 0, rot), at=(x, y, 0.15))
    it.add(kit.join([wedge(-0.215, 0.965, 0.5), wedge(0.2, 0.33, 3.4), wedge(0.2, 0.93, -0.3), wedge(-0.22, 0.18, 0.1)], 'wedges'), fresh, 0.7)
    nails(it, [(s * 0.3 + dx, y, 0.194) for s in (-1, 1) for dx in (-0.025, 0.025) for y in (0.88 - s * 0.018, 0.25 + s * 0.015)], 0.013)
    it.add(kit.noise_displace(ball((0.02, 0.0, 0.13), 0.2, sq=(1.5, 0.14, 0.55)), 0.02, 0.05, 2), earth, 0.6)
    it.finish()


# ---------------------------------------------------------------- doors
#
# The opening is 0.9 wide and arched to 0.92; `leaf` hinges at x = -0.45, `leaf2` at +0.45.

DEEP = 0.24


def doorway(id, tris=3800, **kw):
    it = Piece(id, tris=tris, turn=(0, 0, 0.35), **kw)
    it.VIEW = (0.0, -1.0, 0.2)
    return it


def mirrored(o):
    """Its likeness on the door's other face."""
    c = kit.copy(o)
    kit.deform(c, lambda p: (p[0], p[1], -p[2]))
    c.data.flip_normals()
    return c


def faces(it, objs, mat, detail=1.0, move=None):
    """Adds shapes made for the front to both faces."""
    o = kit.join(objs if isinstance(objs, list) else [objs], 'face')
    it.add(kit.join([o, mirrored(o)], 'faces'), mat, detail, move=move)


def arch_y(x, grow=0.0):
    """The height of the opening's arch above x."""
    r = 0.55 + grow
    return 0.355 + math.sqrt(max(0.0, r * r - x * x))


def arched(x0, x1, y0, sink=0.012, n=16):
    """The outline of a leaf between x0 and x1, its head following the arch."""
    top = [(x1 + (x0 - x1) * i / n, arch_y(x1 + (x0 - x1) * i / n) - sink) for i in range(n + 1)]
    return [(x0, y0), (x1, y0)] + top


def keep(o, outline):
    """Trims a leaf to an outline."""
    tool = plate(outline, 1.0)
    m = o.modifiers.new('keep', 'BOOLEAN')
    m.operation, m.object, m.solver = 'INTERSECT', tool, 'EXACT'
    kit.apply_mod(o, m)
    kit.delete(tool)
    return o


def planks(x0, x1, thick, n, seed=1, y0=0.02, gap=0.007, uneven=0.006):
    """Upright planks under the arch, each trimmed by itself: they may touch."""
    rnd = random.Random(seed)
    w, out = (x1 - x0) / n, []
    for i in range(n):
        x = x0 + w * (i + 0.5)
        o = box((x, 0.47, 0), (w - gap - rnd.uniform(0, uneven * 0.5), 0.98, thick + rnd.uniform(-uneven, uneven)), rot=(0, rnd.uniform(-uneven, uneven) * 1.5, rnd.uniform(-uneven, uneven) * 0.4), bevel=0.006)
        out.append(keep(o, arched(x0, x1, y0 + rnd.uniform(0, uneven))))
    return kit.join(out, 'planks')


def stone_frame(it, mat, seed=5, sill=True, key=None, rough=0.008):
    """Stacked jambs and an arched head."""
    out = []
    for s in (-1, 1):
        y = 0.0
        for i, h in enumerate((0.23, 0.21, 0.22)):
            w = 0.165 if (i + (s > 0)) % 2 else 0.135
            out.append(stone((s * (0.45 + w / 2), y + h / 2, 0), (w, h - 0.008, DEEP), seed=seed + i + s * 3, rough=rough))
            y += h
    it.add(kit.join(out, 'jambs'), mat, 0.9)
    head = stone((0, 0.9, 0), (1.24, 0.48, DEEP), seed=seed + 9, rough=rough)
    kit.cut(head, plate([(math.cos(a) * 0.55, 0.355 + math.sin(a) * 0.55) for a in [i / 60 * TAU for i in range(60)]], 0.6))
    it.add(head, mat, 1.0)
    # the joints of the arch stones
    joints = []
    for i in (-3, -2, -1, 1, 2, 3):
        a = math.pi / 2 + i * 0.24
        joints.append([(math.cos(a) * 0.555, 0.355 + math.sin(a) * 0.555, DEEP / 2), (math.cos(a) * 0.72, 0.355 + math.sin(a) * 0.72, DEEP / 2)])
    faces(it, lines(joints, 0.006), paint('#1c1917', 'stone', wash=0), 0.0)
    if key:
        it.add(stone((0, 1.01, 0), (0.15, 0.22, DEEP + 0.05), seed=seed + 20), key, 0.6)
    if sill:
        it.add(stone((0, 0.01, 0), (0.98, 0.022, DEEP), seed=seed + 12, rough=0.004), mat, 0.4)


def strap(y, x0, x1, z, w=0.055, tip=True):
    """A hinge strap along a leaf, spread at its end."""
    k = 1 if x1 > x0 else -1
    pts = [(x0, y - w / 2), (x1 - k * 0.09, y - w * 0.36), (x1 - k * 0.07, y - w * 0.75), (x1, y), (x1 - k * 0.07, y + w * 0.75), (x1 - k * 0.09, y + w * 0.36), (x0, y + w / 2)] if tip else [(x0, y - w / 2), (x1, y - w / 2), (x1, y + w / 2), (x0, y + w / 2)]
    return plate(pts, 0.014, at=(0, 0, z), bevel=0.003)


def pull(x, y, z, r=0.045):
    return kit.join([ball((x, y + r, z), 0.02, sq=(1, 1, 0.7), sub=2), ring((x, y, z + 0.014), r, 0.0085, rot=FACING, seg=18, rseg=6)], 'pull')


def hinged(it, two=False):
    it.pivot('leaf', (-0.45, 0, 0))
    if two:
        it.pivot('leaf2', (0.45, 0, 0))


@recipe('door_bone')
def door_bone():
    it = doorway('door_bone', 3700)
    stone_frame(it, paint('#6a6256', 'stone', wash=1.0), 21)
    pale, m = paint(BONE, 'bone', wash=1.0), iron()
    for z in (-1, 1):
        f.skull(it, (0, 1.0, z * 0.13), 0.075, rot=(0, 0 if z > 0 else math.pi, 0), jaw=False, detail=0.55)
    hinged(it)
    it.add(keep(box((0, 0.47, 0), (0.88, 0.96, 0.02)), arched(-0.44, 0.44, 0.03)), paint('#5a4a36', 'wood', wash=0.7), 0.4, move='leaf')
    rnd = random.Random(4)
    shafts = [[], []]

    def long_bone(a, b, r):  # stouter than f.bone, to fill the leaf
        return kit.join([limb(a, b, r, r * 0.92, bulge=-r * 0.14, at=0.5, seg=9, rings=4)] + [ball(add(p, (k * r * 0.6, 0, 0)), r * 0.88, sub=2) for p in (a, b) for k in (-1, 1)], 'bone')
    for i in range(12):
        x = -0.397 + i * 0.0722
        top = arch_y(x) - 0.055
        a, b = (x + rnd.uniform(-0.008, 0.008), 0.055, 0), (x + rnd.uniform(-0.008, 0.008), top - rnd.uniform(0, 0.03), 0)
        if i in (3, 8):  # some are two short ones, end to end
            y = rnd.uniform(0.36, 0.52)
            shafts[i % 2] += [long_bone(a, (x, y - 0.033, 0), 0.035), long_bone((x, y + 0.033, 0), b, 0.034)]
        else:
            shafts[i % 2].append(long_bone(a, b, rnd.uniform(0.033, 0.037)))
    it.add(kit.join(shafts[0], 'bones'), pale, 1.3, move='leaf')
    it.add(kit.join(shafts[1], 'bones'), paint('#b7a67e', 'bone', wash=1.0), 1.3, move='leaf')
    faces(it, [box((0, y, 0.046), (0.86, 0.04, 0.02), bevel=0.004) for y in (0.21, 0.61)], m, 0.7, 'leaf')
    faces(it, rivets([(x, y, 0.057) for y in (0.21, 0.61) for x in (-0.36, -0.22, -0.07, 0.07, 0.22, 0.36)], 0.012), paint('iron', 'metal'), 0.0, 'leaf')
    # the handle: a lower jaw hung on its two ends
    jaw = [tube([(0.215, 0.44, 0.06), (0.22, 0.37, 0.085), (0.25, 0.32, 0.115), (0.29, 0.305, 0.125), (0.33, 0.32, 0.115), (0.36, 0.37, 0.085), (0.365, 0.44, 0.06)], [0.02, 0.017, 0.017, 0.021, 0.017, 0.017, 0.02], seg=8)]
    jaw += [limb((0.29 + dx, 0.32 + abs(dx) * 0.3, 0.123 - abs(dx) * 0.25), (0.29 + dx, 0.352 + abs(dx) * 0.3, 0.121 - abs(dx) * 0.25), 0.0085, 0.0065, seg=5, rings=2) for dx in (-0.045, -0.027, -0.009, 0.009, 0.027, 0.045)]
    faces(it, jaw, paint('#e2d7b6', 'bone', wash=1.0), 0.9, 'leaf')
    it.finish()


@recipe('door_iron')
def door_iron():
    it = doorway('door_iron')
    m, plate_ = iron(), paint('#5b5d63', 'metal', rough=0.5, wash=1.0, vary=0.14)
    stone_frame(it, paint('#5c5751', 'stone', wash=1.0), 33)
    hinged(it)
    it.add(plate(arched(-0.44, 0.44, 0.025), 0.06, bevel=0.006), m, 0.8, move='leaf')
    # plates that overlap, no two alike
    seams = [[(-0.43, 0.035), (0.05, 0.035), (0.05, 0.33), (-0.43, 0.33)], [(0.03, 0.035), (0.43, 0.035), (0.43, 0.42), (0.03, 0.42)], [(-0.43, 0.32), (0.06, 0.32), (0.06, 0.64), (-0.43, 0.64)], [(0.02, 0.41), (0.43, 0.41), (0.43, 0.65), (0.02, 0.65)]]
    out = [plate(q, 0.012, at=(0, 0, 0.034 + 0.004 * (i % 2)), rot=(0, 0, (0.0, 0.006, -0.006, 0.004)[i]), bevel=0.003) for i, q in enumerate(seams)]
    out.append(plate([(-0.42, 0.63), (0.42, 0.63), (0.42, 0.66)] + [(x, arch_y(x) - 0.03) for x in [0.4 - i * 0.05 for i in range(17)]] + [(-0.42, 0.66)], 0.012, at=(0, 0, 0.036), bevel=0.003))
    faces(it, out, plate_, 1.0, 'leaf')
    spots = []
    for (x0, y0), _, (x1, y1), _ in seams:
        for i in range(6):
            spots += [(x0 + 0.025 + (x1 - x0 - 0.05) * i / 5, y, 0.044) for y in (y0 + 0.025, y1 - 0.022)]
    spots += [(x, arch_y(x) - 0.055, 0.044) for x in (-0.36, -0.27, -0.18, -0.09, 0, 0.09, 0.18, 0.27, 0.36)]
    faces(it, rivets(spots, 0.0125), m, 0.0, 'leaf')
    # the eye-slot, its shutter half drawn
    faces(it, [box((0, 0.745, 0.046), (0.3, 0.1, 0.02), bevel=0.004)], m, 0.5, 'leaf')
    faces(it, [box((-0.03, 0.745, 0.058), (0.2, 0.045, 0.006))], dark(), 0.0, 'leaf')
    faces(it, [box((0.07, 0.745, 0.064), (0.13, 0.066, 0.014), bevel=0.003), limb((0.04, 0.745, 0.07), (0.04, 0.745, 0.098), 0.009, 0.012, seg=7, rings=2)] + [box((0, 0.745 + s * 0.04, 0.064), (0.3, 0.014, 0.024), bevel=0.003) for s in (-1, 1)], plate_, 0.6, 'leaf')
    # bar handle, hinges
    faces(it, [tube([(0.34, 0.6, 0.045), (0.34, 0.6, 0.095), (0.34, 0.5, 0.1), (0.34, 0.4, 0.095), (0.34, 0.4, 0.045)], 0.014, seg=7)], m, 0.7, 'leaf')
    it.add(kit.join([limb((-0.445, y - 0.05, 0), (-0.445, y + 0.05, 0), 0.036, 0.036, seg=10, rings=2) for y in (0.17, 0.52)], 'knuckles'), m, 0.5, move='leaf')
    it.finish()


@recipe('door_furnace')
def door_furnace():
    it = doorway('door_furnace')
    m = paint('#3a3838', 'metal', rough=0.6, wash=1.0, vary=0.14)
    stone_frame(it, paint('#6e4a3a', 'stone', wash=1.0, vary=0.12), 45, key=paint('#3f3836', 'stone'))
    hot, ember = paint('#ff5a1a', 'glow', emit=0.9, vary=0.2), paint('#ffa23c', 'glow', emit=1.0)
    hinged(it)
    leaf = plate(arched(-0.44, 0.44, 0.025), 0.08, bevel=0.01)
    grille = [(-0.25, 0.42), (0.25, 0.42), (0.25, 0.6)] + [(math.cos(a) * 0.25, 0.6 + math.sin(a) * 0.17) for a in [i / 12 * math.pi for i in range(1, 12)]] + [(-0.25, 0.6)]
    kit.cut(leaf, plate(grille, 0.5))
    vents = [box((x, 0.2, 0), (0.045, 0.16, 0.5), bevel=0.012) for x in (-0.2, -0.1, 0.0, 0.1, 0.2)]
    for v in vents:
        kit.cut(leaf, v)
    it.add(leaf, m, 1.3, move='leaf')
    it.add(box((0, 0.6, 0), (0.52, 0.38, 0.02)), hot, 0.5, move='leaf')
    it.add(box((0, 0.2, 0), (0.48, 0.17, 0.02)), hot, 0.4, move='leaf')
    rnd = random.Random(3)
    faces(it, [boulder((rnd.uniform(-0.2, 0.2), 0.44 + rnd.uniform(0, 0.05), 0.014), rnd.uniform(0.02, 0.035), seed=i, n=8) for i in range(10)], ember, 0.0, 'leaf')
    # its rim, bars and bolts
    rim_ = tube([(x, y, 0.046) for x, y in grille + grille[:1]], 0.019, seg=7, samples=1)
    bars = [limb((x, 0.42, 0.036), (x, 0.6 + 0.17 * math.sqrt(1 - (x / 0.25) ** 2), 0.036), 0.0125, 0.0125, seg=6, rings=2) for x in (-0.17, -0.085, 0.0, 0.085, 0.17)] + [limb((-0.25, 0.56, 0.036), (0.25, 0.56, 0.036), 0.011, 0.011, seg=6, rings=2)]
    faces(it, [rim_] + bars, m, 1.2, 'leaf')
    faces(it, rivets([(x, y, 0.042) for x, y in [(s * 0.4, y) for s in (-1, 1) for y in (0.08, 0.22, 0.36, 0.5, 0.64)] + [(x, 0.06) for x in (-0.26, -0.13, 0, 0.13, 0.26)] + [(x, 0.34) for x in (-0.26, -0.13, 0, 0.13, 0.26)]], 0.014), m, 0.0, 'leaf')
    # a lever latch with a wooden grip
    faces(it, [limb((0.36, 0.5, 0.04), (0.36, 0.5, 0.075), 0.026, 0.022, seg=9, rings=2), limb((0.36, 0.5, 0.072), (0.31, 0.38, 0.085), 0.012, 0.011, seg=7)], iron(), 0.6, 'leaf')
    faces(it, [limb((0.313, 0.385, 0.085), (0.28, 0.305, 0.09), 0.018, 0.02, seg=8)], paint(OAK, 'wood'), 0.4, 'leaf')
    it.finish()


@recipe('door_cell')
def door_cell():
    it = doorway('door_cell')
    stone_frame(it, paint('#625d57', 'stone', wash=1.0), 57)
    wood, m = paint('#54402c', 'wood', wash=1.0, edge=0.7), rust()
    hinged(it)
    leaf = planks(-0.44, 0.44, 0.08, 5, 3)
    kit.cut(leaf, box((0, 0.68, 0), (0.24, 0.16, 0.5)))
    it.add(leaf, wood, 1.1, move='leaf')
    faces(it, [edge_frame(0.23, 0.15, 0.035, 0.022, (0, 0.68, 0.045), 0.005)], m, 0.6, 'leaf')
    it.add(kit.join([limb((x, 0.6, 0), (x, 0.76, 0), 0.0125, 0.0125, seg=7, rings=2) for x in (-0.072, -0.024, 0.024, 0.072)], 'bars'), m, 0.8, move='leaf')
    # the food hatch: a flap on two hinges, a ledge worn by bowls
    faces(it, [box((0, 0.33, 0.044), (0.3, 0.15, 0.02), bevel=0.005)], paint('#6e5638', 'wood', edge=0.8), 0.6, 'leaf')
    faces(it, [box((0, 0.238, 0.066), (0.34, 0.022, 0.055), bevel=0.005)] + [box((s * 0.1, 0.4, 0.052), (0.045, 0.06, 0.014), bevel=0.003) for s in (-1, 1)] + [ball((0, 0.33, 0.06), 0.016, sub=2)], m, 0.6, 'leaf')
    faces(it, [strap(y, -0.45, 0.41, 0.046, 0.05) for y in (0.13, 0.52)], m, 0.8, 'leaf')
    faces(it, rivets([(x, y, 0.054) for x in (-0.36, -0.22, -0.06, 0.1, 0.24) for y in (0.13, 0.52)], 0.011), iron(), 0.0, 'leaf')
    # the bolt it is held by
    faces(it, [limb((0.2, 0.455, 0.07), (0.46, 0.455, 0.07), 0.016, 0.016, seg=8, rings=2), tube([(0.27, 0.455, 0.075), (0.27, 0.43, 0.105), (0.27, 0.4, 0.105)], 0.01, seg=6)] + [box((x, 0.455, 0.06), (0.03, 0.07, 0.04), bevel=0.004) for x in (0.22, 0.38)], iron(), 0.8, 'leaf')
    # a tally somebody kept, and nail scratches
    it.add(lines([[(0.2 + i * 0.022, 0.62, -0.041), (0.198 + i * 0.022, 0.56, -0.041)] for i in range(6)], 0.004), paint('#b59a70', 'wood', wash=0), 0.0, move='leaf')
    it.finish()


def wooden_frame(it, mat, cornice=True):
    """A panelled surround with the same arched opening, for the rooms of the rich."""
    body = box((0, 0.545, 0), (1.18, 1.09, 0.19), bevel=0.01)
    kit.cut(body, plate([(-0.45, -0.1), (0.45, -0.1)] + [(x, arch_y(x)) for x in [0.45 - i * 0.03 for i in range(31)]], 0.6))
    it.add(body, mat, 0.9)
    faces(it, [box((s * 0.522, 0.4, 0.1), (0.085, 0.66, 0.03), bevel=0.008) for s in (-1, 1)] + [box((s * 0.522, y, 0.1), (0.13, h, 0.045), bevel=0.01) for s in (-1, 1) for y, h in ((0.05, 0.1), (0.76, 0.06))], mat, 0.7)
    if cornice:
        it.add(kit.join([box((0, 1.095, 0), (1.24, 0.04, 0.26), bevel=0.012), box((0, 1.055, 0), (1.2, 0.03, 0.225), bevel=0.008)], 'cornice'), mat, 0.7)


@recipe('door_library')
def door_library():
    it = doorway('door_library')
    dark_, warm = paint('#3d271c', 'wood', edge=0.9), paint('#66402a', 'wood', edge=0.9)
    wooden_frame(it, dark_)
    # a carved swag over the arch
    faces(it, [ball((x, 0.985 - 0.02 * math.cos(x * 9), 0.1), 0.024, sq=(1.3, 0.8, 0.7), sub=2) for x in [-0.27 + i * 0.045 for i in range(13)]] + [ball((0, 0.99, 0.105), 0.042, sq=(1, 1, 0.6), sub=2)], warm, 0.5)
    hinged(it)
    it.add(plate(arched(-0.44, 0.44, 0.02), 0.05, bevel=0.005), warm, 0.7, move='leaf')
    panels = []
    for s in (-1, 1):
        for y0, y1 in ((0.07, 0.27), (0.33, 0.56)):
            panels.append(plate([(s * 0.05, y0), (s * 0.375, y0), (s * 0.375, y1), (s * 0.05, y1)], 0.022, at=(0, 0, 0.03), bevel=0.012, bseg=1))
        panels.append(plate([(s * 0.05, 0.62), (s * 0.375, 0.62)] + [(s * x, arch_y(x) - 0.065) for x in (0.375, 0.32, 0.26, 0.2, 0.13, 0.05)], 0.022, at=(0, 0, 0.03), bevel=0.012, bseg=1))
    faces(it, panels, dark_, 1.2, 'leaf')
    # in the lower panels, books carved in the wood
    faces(it, [box((s * 0.21 + dx, 0.17 + (h - 0.12) / 2, 0.044), (0.03, h, 0.018), rot=(0, 0, lean), bevel=0.004) for s in (-1, 1) for dx, h, lean in ((-0.1, 0.13, 0), (-0.063, 0.11, 0), (-0.026, 0.14, 0), (0.012, 0.12, 0), (0.06, 0.125, -0.25))], warm, 0.5, 'leaf')
    # the owl, its ring in its beak
    y = 0.66
    owl = [ball((0, y, 0.05), 0.07, sq=(0.95, 1.2, 0.6)), ball((0, y + 0.085, 0.06), 0.056, sq=(1.15, 0.9, 0.7))] + [limb((k * 0.035, y + 0.11, 0.06), (k * 0.062, y + 0.16, 0.055), 0.022, 0.004, seg=6) for k in (-1, 1)] + [limb((k * 0.07, y + 0.03, 0.045), (k * 0.045, y - 0.1, 0.045), 0.03, 0.01, sq=0.6) for k in (-1, 1)]
    body = kit.fuse(owl, 0.006, 1)
    brass = paint('#b98c3a', 'metal', wash=1.0, rough=0.36)
    faces(it, body, brass, 1.0, 'leaf')
    faces(it, [ring((k * 0.026, y + 0.092, 0.097), 0.02, 0.006, rot=FACING, seg=14, rseg=5) for k in (-1, 1)] + [spike((0, y + 0.08, 0.098), (0, -1, 0.35), 0.035, 0.011, 5), ring((0, y - 0.005, 0.108), 0.052, 0.0095, rot=FACING, seg=20, rseg=6)], brass, 0.7, 'leaf')
    faces(it, [ball((k * 0.026, y + 0.092, 0.097), 0.0125, sub=2) for k in (-1, 1)], paint('#1a120a', 'gem'), 0.0, 'leaf')
    faces(it, [ball((0.4, 0.42, 0.045), 0.024, sub=2), box((0.4, 0.42, 0.028), (0.035, 0.12, 0.012), bevel=0.003)], brass, 0.5, 'leaf')
    it.finish()


def pointed(w, y0, spring, apex, n=12):
    h = apex - spring
    r = (h * h + w * w) / (2 * w)
    a1 = math.asin(h / r)
    right = [(w - r + r * math.cos(a1 * i / n), spring + r * math.sin(a1 * i / n)) for i in range(n + 1)]
    return [(-w, y0), (w, y0)] + right + [(-x, y) for x, y in reversed(right[:-1])]


@recipe('door_chapel')
def door_chapel():
    it = doorway('door_chapel', 3600)
    pale = paint('#a59c88', 'stone', wash=1.0)
    body = stone((0, 0.565, 0), (1.22, 1.13, 0.2), seed=5, rough=0.007)
    kit.cut(body, plate(pointed(0.45, -0.1, 0.36, 0.925), 0.7))
    it.add(body, pale, 1.0)
    # a moulding round the point, resting on small heads
    edge = [(x, y, 0.105) for x, y in pointed(0.485, 0.36, 0.36, 0.975)[1:]]
    faces(it, [tube(edge + [(-0.485, 0.36, 0.105)], 0.026, seg=7, samples=1)] + [ball((s * 0.485, 0.335, 0.11), 0.046, sq=(0.9, 1.1, 0.8), sub=2) for s in (-1, 1)], pale, 1.0)
    faces(it, [ring((s * 0.44, 0.95, 0.1), 0.065, 0.014, rot=FACING, seg=20, rseg=6) for s in (-1, 1)] + [ball((s * 0.44 + math.cos(a) * 0.026, 0.95 + math.sin(a) * 0.026, 0.1), 0.021, sq=(1, 1, 0.6), sub=2) for s in (-1, 1) for a in [i / 4 * TAU for i in range(4)]], pale, 0.6)
    joints = [[(s * 0.46, y, 0.1), (s * 0.61, y, 0.1)] for s in (-1, 1) for y in (0.2, 0.42, 0.63, 0.83)]
    faces(it, lines(joints, 0.005), paint('#3a352e', 'stone', wash=0), 0.0)
    it.add(stone((0, 0.01, 0), (0.98, 0.022, 0.22), seed=8, rough=0.004), pale, 0.3)
    hinged(it)
    leaf = kit.join([keep(box((-0.377 + i * 0.1257, 0.47, 0), (0.119, 0.98, 0.055 + 0.004 * (i % 2)), bevel=0.006), pointed(0.44, 0.02, 0.36, 0.905)) for i in range(7)], 'leaf')
    # paint gone where hands and feet have been
    def worn(x, y, z):
        k = math.sin(x * 37 + 2) * math.sin(y * 23) * 0.5 + math.sin(x * 90) * 0.25
        return 1 if k + 1.1 * kit.smoothstep(0.24, 0.02, y) + 1.2 * kit.smoothstep(0.16, 0.05, math.hypot(x - 0.3, y - 0.42)) > 0.72 else 0
    leaf = kit.remesh(leaf, 0.011, 0)
    it.add(zoned(leaf, worn), [paint('#4a6f8c', 'wood', wash=1.0, vary=0.12), paint('#7a6650', 'wood', wash=1.0)], 1.1, move='leaf')
    vines = []
    for y in (0.2, 0.55):
        vines.append(tube([(-0.44, y, 0.036), (-0.25, y + 0.012, 0.04), (-0.05, y - 0.012, 0.04), (0.14, y + 0.01, 0.04), (0.27, y, 0.036)], [0.021, 0.018, 0.015, 0.012, 0.007], seg=7, samples=5))
        for i, x in enumerate((-0.32, -0.18, -0.03, 0.11)):
            s = 1 if i % 2 else -1
            r = 0.085 - i * 0.008
            vines.append(tube([(x, y, 0.039), (x + 0.06, y + s * r * 0.75, 0.039), (x + 0.115, y + s * r * 1.1, 0.039), (x + 0.15, y + s * r * 0.75, 0.039), (x + 0.12, y + s * r * 0.5, 0.039)], [0.012, 0.0105, 0.009, 0.008, 0.011], seg=6, samples=4))
            vines.append(trinkets.leaf((x + 0.05, y + s * r * 0.72, 0.034), (-0.6, s, 0), 0.055, 0.017))
        vines.append(trinkets.leaf((0.26, y, 0.034), (1, 0, 0), 0.075, 0.022))
    faces(it, vines, iron(), 1.6, 'leaf')
    faces(it, pull(0.33, 0.38, 0.034), iron(), 0.6, 'leaf')
    it.finish()


@recipe('door_royal')
def door_royal():
    it = doorway('door_royal', 3700)
    marble, gold = paint('#b3aa9c', 'stone', wash=0.7, vary=0.12), paint('#c79a3e', 'metal', rough=0.36, wash=1.0)
    body = stone((0, 0.56, 0), (1.2, 1.12, 0.17), seed=4, rough=0.003, bevel=0.01)
    kit.cut(body, plate([(-0.45, -0.1), (0.45, -0.1)] + [(x, arch_y(x)) for x in [0.45 - i * 0.03 for i in range(31)]], 0.6))
    it.add(body, marble, 0.8)
    # fluted columns with gold heads, a gold crown over the arch
    cols, caps = [], []
    for s in (-1, 1):
        cols.append(lathe([(0, 0), (0.07, 0), (0.07, 0.05), (0.052, 0.07), (0.048, 0.4), (0.044, 0.76), (0, 0.76)], c=(s * 0.533, 0, 0.09), seg=14))
        caps.append(lathe([(0, 0.75), (0.047, 0.75), (0.052, 0.78), (0.046, 0.8), (0.075, 0.86), (0.078, 0.885), (0, 0.885)], c=(s * 0.533, 0, 0.09), seg=14))
    faces(it, cols, marble, 0.9)
    arc = [(x, arch_y(x, 0.02), 0.088) for x in [0.44 - i * 0.055 for i in range(17)]]
    crown = [tube([(-0.11, 0.985, 0.1), (0, 0.97, 0.115), (0.11, 0.985, 0.1)], 0.018, seg=7)] + [spike((x, 0.985, 0.105), (x * 2.2, 1, 0.1), 0.085 - abs(x) * 0.2, 0.019, 5) for x in (-0.1, -0.05, 0, 0.05, 0.1)]
    faces(it, caps + [tube(arc, 0.014, seg=6, samples=1)] + crown, gold, 1.0)
    it.add(stone((0, 0.01, 0), (0.98, 0.022, 0.2), seed=8, rough=0.003), marble, 0.3)
    hinged(it, two=True)
    red, thin = paint('#5a1d1a', 'wood', edge=0.8, vary=0.12), paint('#a57a34', 'metal', rough=0.5, wash=1.0, metal=0.8, vary=0.2)
    c = (0, 0.56)
    for m, s in (('leaf', -1), ('leaf2', 1)):
        a, b = sorted((s * 0.44, s * 0.005))
        it.add(plate(arched(a, b, 0.02), 0.055, bevel=0.004), red, 0.7, move=m)
        # half a sun: its face, its rays long and short in turn; two rays of the right leaf are gone
        half = [(0, -0.13), *[(math.cos(t) * 0.13 * s, math.sin(t) * 0.13) for t in [-math.pi / 2 + i / 12 * math.pi for i in range(1, 12)]], (0, 0.13)]
        sun = [plate([(c[0] + s * 0.006 + x, c[1] + y) for x, y in half], 0.026, at=(0, 0, 0.036), bevel=0.006)]
        for i in range(8):
            t = -math.pi / 2 + (i + 0.5) / 8 * math.pi
            if s > 0 and i in (1, 2):
                continue
            L = 0.24 if i % 2 else 0.3
            d, n = (math.cos(t) * s, math.sin(t)), (-math.sin(t), math.cos(t) * s)
            L = min(L, (0.415 / max(0.05, abs(d[0]))) if d[0] else L)
            sun.append(plate([(c[0] + s * 0.006 + d[0] * r + n[0] * w, c[1] + d[1] * r + n[1] * w) for r, w in ((0.145, -0.026), (L, 0.0), (0.145, 0.026))], 0.018, at=(0, 0, 0.032), bevel=0.003))
        faces(it, sun, gold, 1.0, m)
        # the calm half face
        faces(it, [tube([(s * 0.025, 0.592, 0.05), (s * 0.055, 0.602, 0.052), (s * 0.088, 0.59, 0.048)], 0.006, seg=5), tube([(s * 0.008, 0.515, 0.05), (s * 0.04, 0.518, 0.052), (s * 0.062, 0.53, 0.05)], 0.006, seg=5), limb((s * 0.008, 0.59, 0.05), (s * 0.014, 0.548, 0.054), 0.007, 0.011, seg=6)], thin, 0.0, m)
        border = arched(*sorted((s * 0.415, s * 0.03)), 0.05, 0.05, 10)
        faces(it, [tube([(x, y, 0.03) for x, y in border + border[:1]], 0.0095, seg=5, samples=1), box((s * 0.22, 0.155, 0.031), (0.29, 0.13, 0.012), bevel=0.004)], thin, 0.8, m)
        faces(it, [ball((s * 0.22 + dx, 0.155, 0.04), 0.022, sq=(1, 1.7, 0.5), sub=2) for dx in (-0.09, -0.03, 0.03, 0.09)], gold, 0.0, m)
        faces(it, pull(s * 0.055, 0.31, 0.032, 0.034), gold, 0.6, m)
    it.finish()


@recipe('door_mine')
def door_mine():
    it = doorway('door_mine', 3400)
    wood, raw = paint(OLD, 'wood', edge=0.8, dirt=0.4), paint('#7a5f40', 'wood', wash=1.0, edge=0.7)
    posts = [kit.noise_displace(limb((s * 0.535, 0.07, 0), (s * 0.525, 0.92, 0), 0.085, 0.078, seg=12, rings=10), 0.012, 0.1, 3 + s) for s in (-1, 1)]
    beam = f.log((-0.53, 0.995, 0), (0.54, 1.01, 0), 0.088, 4)
    it.add(kit.join(posts + [beam], 'timbers'), wood, 1.2)
    # rock packed round them
    rnd = random.Random(6)
    rocks = [boulder((x, y, z), r, seed=i, n=11) for i, (x, y, z, r) in enumerate([(-0.57, 0.86, 0.05, 0.05), (0.57, 0.84, -0.05, 0.055), (-0.3, 1.1, 0.0, 0.045), (0.35, 1.105, 0.0, 0.045), (0.05, 1.105, 0.02, 0.04)])]
    it.add(kit.join(rocks, 'rocks'), paint(DARK, 'stone'), 0.5)
    it.add(kit.join([box((s * 0.41, 0.885, 0), (0.09, 0.03, 0.12), rot=(0, 0, s * 0.9), bevel=0.006) for s in (-1, 1)], 'wedges'), raw, 0.4)
    hinged(it)
    out = []
    for i in range(6):
        x = -0.365 + i * 0.146
        y0, y1 = 0.02 + rnd.uniform(0, 0.03), 0.875 + rnd.uniform(-0.05, 0.02) - 0.03 * (i in (0, 5))
        if i == 4:  # a board broken off short
            y0 = 0.17
        o = box((x, (y0 + y1) / 2, rnd.uniform(-0.005, 0.005)), (0.138 - rnd.uniform(0, 0.014), y1 - y0, 0.034), rot=(0, 0, rnd.uniform(-0.012, 0.012)), bevel=0.006)
        out.append(o)
    it.add(kit.join(out, 'boards'), raw, 1.0, move='leaf')
    brace = [box((0, y, 0.03), (0.84, 0.08, 0.026), rot=(0, 0, r), bevel=0.005) for y, r in ((0.2, 0.015), (0.72, -0.02))]
    a = math.atan2(0.44, 0.72)
    brace.append(box((0, 0.46, 0.03), (0.78, 0.075, 0.024), rot=(0, 0, a), bevel=0.005))
    it.add(kit.join([mirrored(kit.join(brace, 'brace'))], 'brace'), wood, 0.9, move='leaf')
    # rope for hinges
    rope = [ring((-0.455, y + dy, 0), 0.093, 0.0115, sq=1.0, rot=(0, 0, 0.12 * k), seg=16, rseg=5) for y in (0.24, 0.7) for dy, k in ((0, 1), (0.024, -0.5), (-0.024, 0.4))]
    for o in rope:
        kit.transform(o, at=(-0.045, 0, 0))
    it.add(kit.join(rope, 'rope'), paint('#a08a5c', 'cloth', wash=1.0), 0.9)
    it.add(kit.join([tube([(-0.44, y, 0.02), (-0.36, y + 0.01, 0.034), (-0.3, y, 0.02)], 0.012, seg=6) for y in (0.24, 0.7)], 'ties'), paint('#a08a5c', 'cloth', wash=1.0), 0.5, move='leaf')
    # the warning: a skull over a falling stone's stroke, in haste, with runs of paint
    y = 0.55
    skull_ = [[(math.cos(t) * 0.125, y + math.sin(t) * 0.115, 0) for t in [-0.75 + i / 14 * (math.pi + 1.5) for i in range(15)]], [(-0.09, y - 0.075, 0), (-0.075, y - 0.165, 0), (0.07, y - 0.17, 0), (0.092, y - 0.078, 0)], [(-0.025, y - 0.12, 0), (-0.025, y - 0.165, 0)], [(0.025, y - 0.12, 0), (0.025, y - 0.165, 0)]]
    cross = [[(-0.24, 0.32, 0), (0.24, 0.17, 0)], [(-0.23, 0.15, 0), (0.25, 0.33, 0)]]
    runs = [[(x, y0, 0), (x + 0.003, y0 - L, 0)] for x, y0, L in ((-0.11, y - 0.03, 0.12), (0.06, y - 0.16, 0.07), (-0.2, 0.31, 0.1), (0.2, 0.3, 0.13), (0.0, 0.25, 0.09))]
    white = [lines(skull_ + cross, 0.013, 6), lines(runs, 0.005)] + [ball((k * 0.048, y + 0.005, 0), 0.031, sq=(1, 1.1, 0.3), sub=2) for k in (-1, 1)]
    inlay(it, white, paint('#ded9c8', 'paint', wash=0.4, vary=0.14), 0.022, 0.5, move='leaf')
    faces(it, rivets([(-0.365 + i * 0.146 + d, yy, -0.045) for i in range(6) for yy, d in ((0.2, 0.02), (0.72, -0.02))], 0.008), iron(), 0.0, 'leaf')
    it.add(tube([(0.36, 0.5, 0.018), (0.33, 0.46, 0.05), (0.36, 0.41, 0.05), (0.385, 0.46, 0.04), (0.37, 0.5, 0.018)], 0.011, seg=6), paint('#a08a5c', 'cloth', wash=1.0), 0.5, move='leaf')
    it.finish()


def rock_frame(it, mat, seed=1):
    """The mouth of a cave: rough rock with an arched hole."""
    body = box((0, 0.56, 0), (1.22, 1.12, 0.22), bevel=0.03)
    kit.cut(body, plate([(-0.46, -0.1), (0.46, -0.1), (0.47, 0.3), (0.455, 0.6), (0.4, 0.78), (0.27, 0.88), (0.05, 0.925), (-0.2, 0.9), (-0.38, 0.8), (-0.46, 0.62), (-0.45, 0.3)], 0.7))
    kit.remesh(body, 0.02, 1)
    kit.noise_displace(body, 0.03, 0.16, seed)
    kit.noise_displace(body, 0.014, 0.05, seed + 3)
    kit.deform(body, lambda p: (p[0], max(0.0, min(1.145, p[1])), p[2]))
    it.add(body, mat, 1.5)


@recipe('door_curtain')
def door_curtain():
    it = doorway('door_curtain', 4000)
    rock_frame(it, paint('#5f574d', 'stone', wash=1.0), 7)
    wood, bone_, thong = paint(OLD, 'wood', edge=0.8), paint(BONE, 'bone', wash=1.0), paint('#c9b283', 'cloth', wash=0.4)
    it.add(f.log((-0.52, 0.89, 0.135), (0.52, 0.9, 0.135), 0.022, 3), wood, 0.7)
    it.add(f.log((-0.52, 0.89, -0.135), (0.52, 0.9, -0.135), 0.022, 5), wood, 0.7)
    hinged(it, two=True)
    tints = [paint(c, 'leather', wash=1.0, vary=0.16) for c in ('#80603e', '#5e4330', '#a08258', '#6e3f2a')]
    for m, s in (('leaf', -1), ('leaf2', 1)):
        rnd = random.Random(5 + s)
        jag = [rnd.uniform(0, 0.07) for _ in range(30)]
        wave = lambda x, y: 0.03 * math.sin(x * 24 + s) * (0.45 + (0.9 - y) * 0.7) + 0.012 * s

        def at(u, v):
            x = s * (0.445 - u * 0.475)
            top = min(0.885, arch_y(min(abs(x), 0.44)) - 0.02)
            y = top - v * (top - 0.03 - jag[int(u * 28)])
            return (x, y, wave(x, y))
        o = sheet(at, 34, 40, 0.016)

        def patch(x, y, z):
            k = 0.03 * math.sin(x * 31) + 0.02 * math.sin(y * 27)
            q = abs(x)
            if y + k > 0.62 - 0.35 * (q - 0.2) * s:
                return 0 if s < 0 else 1
            if q + k > 0.24:
                return 2 if y > 0.3 else 3
            return 1 if s < 0 else (2 if y > 0.33 else 0)
        it.add(zoned(o, patch), tints, 1.6, move=m)
        # big stitches where the hides meet
        st = []
        for i in range(8):
            x = s * (0.04 + i * 0.054)
            y = 0.62 - 0.35 * (abs(x) - 0.2) * s
            st.append([(x - 0.012, y - 0.03, wave(x, y)), (x + 0.01, y + 0.03, wave(x, y))])
        for i in range(7):
            y = 0.1 + i * 0.075
            st.append([(s * 0.21, y - 0.008, wave(s * 0.24, y)), (s * 0.27, y + 0.008, wave(s * 0.24, y))])
        front = [tube([add(a, (0, 0, 0.012)), add(lerp(a, b, 0.5), (0, 0, 0.019)), add(b, (0, 0, 0.012))], 0.006, seg=5, samples=1) for a, b in st]
        back = [tube([add(a, (0, 0, -0.012)), add(lerp(a, b, 0.5), (0, 0, -0.019)), add(b, (0, 0, -0.012))], 0.006, seg=5, samples=1) for a, b in st]
        it.add(kit.join(front + back, 'stitches'), thong, 0.8, move=m)
        # weights of bone along the free edge
        it.add(kit.join([f.bone((s * 0.015, y, wave(0, y) + 0.02), (s * 0.02, y - 0.12, wave(0, y) + 0.02), 0.013) for y in (0.45, 0.22)], 'weights'), bone_, 0.6, move=m)
        it.add(kit.join([ring((s * x, arch_y(x) - 0.03 if x > 0.3 else 0.885, 0.0), 0.05, 0.0075, sq=2.9, rot=(0, 0, math.pi / 2), seg=14, rseg=4) for x in (0.08, 0.2, 0.32)], 'loops'), thong, 0.6, move=m)
    it.finish()


@recipe('door_root')
def door_root():
    it = doorway('door_root', 4300)
    bark, young = paint('#4a3827', 'wood', wash=1.0, scale=0.8), paint('#6b5638', 'wood', wash=1.0)
    rnd = random.Random(8)
    # the frame: old trunks up both sides, knotted over the arch
    big = []
    for s in (-1, 1):
        for j, (x, z, r) in enumerate(((0.55, 0.05, 0.068), (0.53, -0.06, 0.066), (0.5, 0.0, 0.055))):
            big.append(tube([(s * (x + 0.02), 0.0, z * 1.4), (s * x, 0.3, z), (s * (x - 0.01), 0.62, -z * 0.8), (s * (x - 0.1), 0.88, z * 0.6), (s * 0.24, 1.02 - j * 0.02, z), (-s * 0.12, 1.05 - j * 0.03, -z), (-s * 0.4, 0.96, z * 0.5)], [r * 1.25, r, r, r * 0.95, r * 0.85, r * 0.65, r * 0.25], seg=9, samples=5))
    big += [limb((-0.58, 1.02, 0), (0.58, 1.02, 0), 0.075, 0.075, sq=1.1), limb((-0.42, 0.96, 0), (-0.52, 0.8, 0), 0.07, 0.07), limb((0.42, 0.96, 0), (0.52, 0.8, 0), 0.07, 0.07)]
    o = kit.noise_displace(kit.join(big, 'trunks'), 0.014, 0.05, 2)
    kit.deform(o, lambda p: (max(-0.62, min(0.62, p[0])), max(0.0, min(1.145, p[1])), max(-0.14, min(0.14, p[2]))))
    it.add(o, bark, 1.5)
    hinged(it, two=True)
    for m, s in (('leaf', -1), ('leaf2', 1)):
        rise, across = [], []
        for i in range(6):
            x = 0.03 + i * 0.077
            top = arch_y(min(0.43, x)) - 0.03
            ph = i * 1.4 + s
            pts = [(s * max(0.012, min(0.44, x + 0.022 * math.sin(ph + k * 1.3))), 0.02 + (top - 0.02) * k / 6, 0.026 * (1 if (k + i) % 2 else -1)) for k in range(7)]
            r = rnd.uniform(0.023, 0.034)
            rise.append(tube(pts, [r * 1.15, r, r, r * 0.95, r * 0.9, r * 0.8, r * 0.5], seg=7, samples=4))
        for j in range(8):
            y = 0.09 + j * 0.098
            far = min(0.44, math.sqrt(max(0.0, 0.53 ** 2 - max(0.0, y - 0.355) ** 2)))
            pts = [(s * (0.012 + (far - 0.012) * k / 6), y + 0.035 * math.sin(k * 1.1 + j * 2.1), 0.03 * (1 if (k + j) % 2 else -1)) for k in range(7)]
            r = rnd.uniform(0.016, 0.025)
            across.append(tube(pts, [r * 0.35, r * 0.8, r, r, r, r, r * 1.1], seg=6, samples=4))
        it.add(kit.join(rise, 'roots'), bark, 1.5, move=m)
        it.add(kit.join(across, 'roots'), young, 1.3, move=m)
        leaves = [trinkets.leaf((s * x, y, 0.045 * k), (s * dx, dy, 0.4 * k), 0.07, 0.02) for x, y, dx, dy, k in ((0.1, 0.5, -0.6, 0.8, 1), (0.3, 0.32, 0.8, 0.5, 1), (0.2, 0.72, 0.5, 0.8, 1), (0.12, 0.25, 0.6, 0.8, -1), (0.32, 0.55, -0.5, 0.8, -1), (0.36, 0.14, -0.7, 0.6, 1))]
        it.add(kit.join(leaves, 'leaves'), paint('#5f7a36', 'skin', wash=0.7), 0.7, move=m)
    it.finish()


@recipe('door_wet')
def door_wet():
    it = doorway('door_wet', 4000)
    stone_frame(it, paint('#59635a', 'stone', wash=1.0, vary=0.14), 71)
    wood, m = paint('#46563c', 'wood', wash=1.0, vary=0.18), rust()
    hinged(it)
    leaf = planks(-0.44, 0.44, 0.06, 6, 9, uneven=0.012)
    kit.remesh(leaf, 0.0125, 0)
    # swollen: it bellies on both faces
    swell = lambda x, y: 0.034 * math.cos(min(1.57, abs(x) * 3.2)) * math.sin(min(math.pi, max(0, y) * 3.4))
    kit.deform(leaf, lambda p: (p[0], p[1], p[2] + (1 if p[2] > 0 else -1) * swell(p[0], p[1])))
    it.add(leaf, wood, 1.2, move='leaf')
    for y in (0.2, 0.62):
        o = strap(y, -0.45, 0.3, 0.036, 0.05)
        kit.remesh(o, 0.007, 0)
        kit.deform(o, lambda p: (p[0], p[1], p[2] + swell(p[0], p[1])))
        faces(it, o, m, 0.8, 'leaf')
    rnd = random.Random(3)
    shells = []
    for cx, cy, n in ((-0.3, 0.1, 9), (0.28, 0.33, 8), (0.05, 0.74, 5), (0.34, 0.08, 6)):
        for _ in range(n):
            x, y, r = cx + rnd.gauss(0, 0.05), max(0.04, cy + rnd.gauss(0, 0.05)), rnd.uniform(0.016, 0.03)
            if abs(x) < 0.42:
                shells.append(lathe([(0, 0), (r, 0), (r * 0.62, r * 0.95), (r * 0.4, r * 0.95), (r * 0.3, r * 0.5), (0, r * 0.4)], c=(x, y, 0.026 + swell(x, y)), seg=7, rot=(math.pi / 2 + rnd.uniform(-0.3, 0.3), 0, rnd.uniform(-0.3, 0.3))))
    faces(it, shells, paint('#b9b3a0', 'bone', wash=1.0), 1.0, 'leaf')
    faces(it, pull(0.33, 0.47, 0.045), m, 0.6, 'leaf')
    weed = [sheet(lambda u, v, x=x, y=y, L=L: (x + (u - 0.5) * 0.034 + 0.016 * math.sin(v * 6 + x * 30), y - L * v, 0.046 + swell(x, y - L * v) + 0.008 * math.sin(v * 8)), 2, 7, 0.005) for x, y, L in ((-0.2, 0.62, 0.22), (-0.14, 0.62, 0.32), (-0.08, 0.61, 0.17), (0.12, 0.2, 0.15), (0.17, 0.62, 0.2))]
    faces(it, weed, paint('#5d7a2e', 'skin', rough=0.3, wash=0.8), 0.7, 'leaf')
    # the sill drips into a pool
    water = paint('#3f6a66', 'gem', rough=0.07, wash=0.3)
    it.add(kit.noise_displace(ball((0.03, 0.022, 0), 0.4, sq=(1.05, 0.03, 0.4)), 0.006, 0.08, 3), water, 0.6)
    faces(it, [limb((x, 0.99, 0.12), (x, 0.9 - L, 0.125), 0.02, 0.004, seg=6) for x, L in ((-0.3, 0.02), (0.1, -0.02), (0.36, 0.06))], paint('#5d7a2e', 'skin', rough=0.3), 0.5)
    f.moss(it, [((-0.53, 0.66, 0.11), 0.05), ((0.54, 0.45, 0.11), 0.045), ((0.52, 0.22, -0.11), 0.05), ((-0.2, 1.13, 0.05), 0.06)])
    it.finish()


@recipe('door_bulkhead')
def door_bulkhead():
    it = doorway('door_bulkhead')
    hull_, m = paint('#5c6a6c', 'metal', rough=0.65, metal=0.25, wash=1.0, vary=0.18), rust(vary=0.2)

    def rounded(w, y0, y1, r, n=6):
        pts = []
        for cx, cy, a0 in ((w - r, y0 + r, -math.pi / 2), (w - r, y1 - r, 0), (-w + r, y1 - r, math.pi / 2), (-w + r, y0 + r, math.pi)):
            pts += [(cx + math.cos(a0 + i / n * math.pi / 2) * r, cy + math.sin(a0 + i / n * math.pi / 2) * r) for i in range(n + 1)]
        return pts
    wall_ = box((0, 0.565, 0), (1.24, 1.13, 0.14), bevel=0.012)
    kit.cut(wall_, plate(rounded(0.45, 0.02, 0.92, 0.15), 0.6))
    it.add(wall_, hull_, 0.9)
    coam = rounded(0.462, 0.012, 0.932, 0.16)
    faces(it, [tube([(x, max(0.016, y), 0.08) for x, y in coam + coam[:1]], 0.026, seg=6, samples=1)], m, 1.0)
    faces(it, rivets([(x * 1.0, y, 0.072) for x, y in [(s * 0.575, y) for s in (-1, 1) for y in (0.08, 0.24, 0.4, 0.56, 0.72, 0.88, 1.04)] + [(x, 1.06) for x in (-0.4, -0.24, -0.08, 0.08, 0.24, 0.4)]], 0.016), hull_, 0.0)
    hinged(it)
    it.add(plate(rounded(0.435, 0.035, 0.905, 0.14), 0.05, bevel=0.008), hull_, 0.8, move='leaf')
    inner = rounded(0.36, 0.11, 0.83, 0.1)
    faces(it, [tube([(x, y, 0.027) for x, y in inner + inner[:1]], 0.014, seg=5, samples=1)] + [box((0, y, 0.03), (0.7, 0.035, 0.02), bevel=0.004) for y in (0.27, 0.67)], m, 0.9, 'leaf')
    # the wheel, and four dogs it throws
    c = (0, 0.47)
    wheel = [ring((*c, 0.105), 0.135, 0.0155, rot=FACING, seg=28, rseg=7), limb((*c, 0.02), (*c, 0.115), 0.03, 0.024, seg=10, rings=2)] + [limb((*c, 0.105), (math.cos(a) * 0.13, c[1] + math.sin(a) * 0.13, 0.105), 0.012, 0.011, seg=6, rings=2) for a in [0.3 + i / 5 * TAU for i in range(5)]]
    faces(it, wheel, paint('#a5652f', 'metal', rough=0.45, wash=1.0), 1.4, 'leaf')
    rods = [limb((math.cos(a) * 0.05, c[1] + math.sin(a) * 0.05, 0.045), (x, y, 0.045), 0.012, 0.012, seg=6, rings=2) for x, y in ((0.41, 0.72), (0.41, 0.2), (-0.02, 0.89), (0.02, 0.06)) for a in [math.atan2(y - c[1], x)]]
    dogs = [box((x, y, 0.05), (0.07, 0.05, 0.04), bevel=0.006) for x, y in ((0.4, 0.71), (0.4, 0.21))] + [box((x, y, 0.05), (0.05, 0.06, 0.04), bevel=0.006) for x, y in ((-0.018, 0.86), (0.018, 0.08))]
    faces(it, rods + dogs, iron(), 0.9, 'leaf')
    it.add(kit.join([limb((-0.45, y - 0.06, 0), (-0.45, y + 0.06, 0), 0.034, 0.034, seg=9, rings=2) for y in (0.24, 0.7)], 'knuckles'), iron(), 0.4, move='leaf')
    # rust runs under every bolt; weed on the coaming
    faces(it, [limb((x, y, 0.024), (x + 0.004, y - L, 0.022), 0.014, 0.005, sq=0.4, seg=6) for x, y, L in ((-0.3, 0.655, 0.2), (0.24, 0.255, 0.1), (0.12, 0.655, 0.13), (-0.2, 0.255, 0.12))], paint('#8a4a24', 'stone', wash=0.5, vary=0.2), 0.0, 'leaf')
    faces(it, [sheet(lambda u, v, x=x, L=L: (x + (u - 0.5) * 0.03 + 0.014 * math.sin(v * 6 + x * 20), 0.95 - L * v, 0.108 + 0.006 * math.sin(v * 9)), 2, 6, 0.005) for x, L in ((-0.33, 0.24), (-0.28, 0.16), (0.3, 0.3))], paint('#4f6a30', 'skin', rough=0.3, wash=0.8), 0.6)
    it.finish()


@recipe('door_grave')
def door_grave():
    it = doorway('door_grave', 4500)
    rock, m = paint('#77736a', 'stone', wash=1.0), iron()
    posts = []
    for s in (-1, 1):
        x = s * 0.535
        posts += [stone((x, 0.045, 0), (0.165, 0.09, 0.24), seed=4 + s), stone((x, 0.45, 0), (0.13, 0.74, 0.19), seed=6 + s), stone((x, 0.85, 0), (0.165, 0.06, 0.24), seed=8 + s)]
    it.add(kit.join(posts, 'posts'), rock, 1.0)
    # one urn stands, the other has fallen to a stump
    it.add(lathe([(0, 0.875), (0.045, 0.88), (0.025, 0.91), (0.062, 0.97), (0.058, 1.02), (0.03, 1.035), (0.04, 1.05), (0.012, 1.075), (0, 1.09)], c=(-0.535, 0, 0), seg=14), rock, 0.7)
    it.add(boulder((0.535, 0.89, 0), 0.05, seed=3), rock, 0.4)
    f.moss(it, [((0.52, 0.885, 0.08), 0.045), ((-0.54, 0.09, 0.12), 0.05)])
    # the iron arch over them
    over = [[(x, y0 + 0.17 * (1 - (x / 0.47) ** 2), 0) for x in [-0.47 + i * 0.0588 for i in range(17)]] for y0 in (0.86, 0.94)]
    scroll = [tube([(x, 0.865 + 0.17 * (1 - (x / 0.47) ** 2), 0), (x + 0.03, 0.905 + 0.17 * (1 - (x / 0.47) ** 2), 0), (x, 0.94 + 0.17 * (1 - (x / 0.47) ** 2), 0)], 0.007, seg=5, samples=2) for x in [-0.4 + i * 0.1 for i in range(9)]]
    it.add(kit.join([tube(p, 0.0125, seg=6, samples=1) for p in over] + scroll, 'arch'), m, 1.1)
    hinged(it, two=True)
    top = lambda x: 0.66 + 0.17 * (1 - (x / 0.45) ** 2)
    for name, s in (('leaf', -1), ('leaf2', 1)):
        bars = [limb((s * 0.435, 0.03, 0), (s * 0.435, top(0.435) + 0.05, 0), 0.017, 0.017, seg=7, rings=2), limb((s * 0.014, 0.03, 0), (s * 0.014, top(0) + 0.0, 0), 0.0135, 0.0135, seg=7, rings=2)]
        for x in (0.085, 0.155, 0.225, 0.295, 0.365):
            y1 = top(x)
            bent = 0.05 if (s > 0 and x == 0.225) else 0
            bars.append(tube([(s * x, 0.03, 0), (s * x, 0.3, bent), (s * x, y1, 0)], 0.0095, seg=6, samples=3))
            bars.append(spike((s * x, y1 - 0.01, 0), (0, 1, 0), 0.075, 0.018, 4))
        bars += [tube([(s * 0.015, y, 0), (s * 0.435, y, 0)], 0.0115, seg=6) for y in (0.07, 0.24)]
        bars.append(tube([(s * x, top(x) - 0.04, 0) for x in (0.015, 0.12, 0.225, 0.33, 0.435)], 0.0115, seg=6, samples=2))
        # scrolls along the foot
        for x in (0.12, 0.19, 0.26, 0.33):
            bars.append(tube([(s * (x - 0.03), 0.08, 0), (s * (x + 0.02), 0.115, 0), (s * (x + 0.005), 0.165, 0), (s * (x - 0.022), 0.14, 0)], 0.007, seg=5, samples=3))
        it.add(kit.join(bars, 'bars'), m, 1.6, move=name)
        # half of the winged hourglass on each leaf
        red = paint('#8a4a2a', 'metal', rough=0.65, metal=0.5, wash=1.0, vary=0.2)
        c = 0.46
        feathers = [tube([(s * 0.05, c + 0.02 - j * 0.016, 0), (s * (0.2 - j * 0.02), c + 0.09 - j * 0.045, 0.004), (s * (0.36 - j * 0.062), c + 0.1 - j * 0.066, 0)], [0.018, 0.022, 0.005], seg=6, sq=0.6, samples=3) for j in range(4)]
        it.add(kit.join(feathers, 'wing'), red, 1.2, move=name)
        if s < 0:
            glass = lathe([(0, -0.105), (0.07, -0.105), (0.07, -0.085), (0.05, -0.08), (0.054, -0.05), (0.013, 0.0), (0.054, 0.05), (0.05, 0.08), (0.07, 0.085), (0.07, 0.105), (0, 0.105)], c=(0, c, 0), seg=12, sq=0.7)
            it.add(glass, red, 0.9, move=name)
    it.finish()


@recipe('door_ruin')
def door_ruin():
    it = doorway('door_ruin', 3800)
    rock = paint('#7b7264', 'stone', wash=1.0)
    out = []
    for s in (-1, 1):
        y = 0.0
        for i, h in enumerate((0.23, 0.21, 0.22)):
            w = 0.165 if (i + (s > 0)) % 2 else 0.135
            out.append(stone((s * (0.45 + w / 2) + (0.012 if i == 1 else 0), y + h / 2, 0), (w, h - 0.008, DEEP - 0.03 * (i == 2)), rot=(0, 0.06 * (i == 1), 0.02 * s * i), seed=80 + i + s * 3, rough=0.012))
            y += h
    it.add(kit.join(out, 'jambs'), rock, 0.9)
    head = stone((0, 0.9, 0), (1.24, 0.48, DEEP), seed=89, rough=0.014)
    kit.cut(head, plate([(math.cos(a) * 0.55, 0.355 + math.sin(a) * 0.55) for a in [i / 60 * TAU for i in range(60)]], 0.6))
    kit.cut(head, plate([(0.12, 1.3), (0.7, 1.3), (0.7, 0.9), (0.52, 0.86), (0.44, 0.97), (0.33, 0.95), (0.26, 1.06), (0.16, 1.05)], 0.7))
    it.add(head, rock, 1.1)
    it.add(kit.join([boulder((x, y, z), r, seed=i, n=12) for i, (x, y, z, r) in enumerate(((0.4, 0.04, 0.06, 0.06), (0.32, 0.03, -0.07, 0.045), (0.5, 0.05, 0.13, 0.05), (0.24, 0.02, 0.1, 0.03), (0.43, 0.03, -0.12, 0.04)))], 'fallen'), rock, 0.7)
    wood, m = paint('#5a4a3a', 'wood', wash=1.0, edge=0.8, dirt=0.4), rust()
    # the leaf that is gone left its hinges and a splinter
    it.add(kit.join([limb((0.45, y - 0.04, 0), (0.45, y + 0.04, 0), 0.024, 0.024, seg=8, rings=2) for y in (0.2, 0.62)] + [box((0.41, 0.62, 0.0), (0.08, 0.045, 0.012), rot=(0, 0.5, -0.5), bevel=0.003)], 'hinges'), m, 0.6)
    it.add(blade((0.435, 0.56, 0), (0.33, 0.6, 0.02), 0.08, 0.03, profile=lambda t: 1 - 0.8 * t), wood, 0.4)
    hinged(it)
    # the other hangs from its top hinge, its corner on the floor
    boards_ = []
    for i, (x, y0, y1) in enumerate(((-0.385, 0.05, 0.69), (-0.27, 0.1, 0.79), (-0.155, 0.03, 0.84), (-0.045, 0.2, 0.87))):
        boards_.append(plate([(x - 0.054, y0 + 0.03 * (i % 2)), (x - 0.02, y0 - 0.02), (x + 0.01, y0 + 0.04), (x + 0.054, y0), (x + 0.054, y1 + 0.02), (x - 0.054, y1 - 0.02)], 0.05, bevel=0.005))
    hang = lambda o: kit.transform(o, rot=(0.0, 0, 0.12), pivot=(-0.44, 0.62, 0), at=(0.012, 0.0, 0.0))
    it.add(hang(kit.join(boards_, 'boards')), wood, 1.2, move='leaf')
    straps = kit.join([strap(0.62, -0.445, -0.02, 0.031, 0.055), strap(0.2, -0.36, -0.06, 0.031, 0.05)], 'straps')
    it.add(hang(kit.join([straps, mirrored(straps), limb((-0.45, 0.57, 0), (-0.45, 0.67, 0), 0.026, 0.026, seg=8, rings=2)], 'straps')), m, 1.0, move='leaf')
    ivy = [ball((x, y, z), 0.03, sq=(1.1, 1, 0.5), sub=2) for x, y, z in ((-0.5, 0.95, 0.125), (-0.47, 0.9, 0.13), (-0.43, 0.94, 0.12), (-0.5, 0.84, 0.125), (-0.36, 1.0, 0.122), (-0.52, 0.76, 0.12), (-0.4, 0.88, 0.13))]
    it.add(kit.noise_displace(kit.join(ivy, 'ivy'), 0.02, 0.02, 2), paint('#46602c', 'skin', wash=0.9, vary=0.16), 0.9)
    it.finish()


@recipe('door_double')
def door_double():
    it = doorway('door_double', 4200)
    stone_frame(it, paint('#847560', 'stone', wash=1.0), 93, key=paint(PALE, 'stone'))
    wood, m = paint('#6a4528', 'wood', wash=1.0, edge=0.7), iron()
    hinged(it, two=True)
    for name, s in (('leaf', -1), ('leaf2', 1)):
        a, b = sorted((s * 0.44, s * 0.005))
        it.add(planks(a, b, 0.065, 3, 12 + s), wood, 1.0, move=name)
        faces(it, [strap(y, s * 0.45, s * 0.04, 0.038, 0.095) for y in (0.17, 0.62)] + [box((s * 0.03, 0.44, 0.036), (0.045, 0.8, 0.012), bevel=0.003)], m, 1.0, name)
        faces(it, rivets([(s * x, y + dy, 0.046) for x in (0.38, 0.29, 0.2) for y in (0.17, 0.62) for dy in (-0.022, 0.022)], 0.012), paint('iron', 'metal'), 0.0, name)
        faces(it, [lathe([(0, 0), (0.05, 0), (0.044, 0.014), (0.02, 0.022), (0, 0.022)], c=(s * 0.12, 0.43, 0.034), seg=12, rot=FACING), ring((s * 0.12, 0.375, 0.062), 0.062, 0.012, rot=(math.pi / 2 - 0.12, 0, 0), seg=20, rseg=6)], paint('#8d8a86', 'metal', wash=1.0), 1.0, name)
        it.add(kit.join([limb((s * 0.45, y - 0.05, 0), (s * 0.45, y + 0.05, 0), 0.028, 0.028, seg=8, rings=2) for y in (0.17, 0.62)], 'knuckles'), m, 0.4, move=name)
    it.finish()


KEY_METAL = '#d2d2d2'  # pale: the game tints it with the key's colour


@recipe('door_locked_vault')
def door_locked_vault():
    it = doorway('door_locked_vault', 4100)
    steel, m = paint('#73777d', 'metal', rough=0.42, wash=1.0), iron()
    stone_frame(it, paint('#54524f', 'stone', wash=1.0), 105)
    hinged(it)
    it.add(plate(arched(-0.44, 0.44, 0.025), 0.07, bevel=0.008), steel, 0.8, move='leaf')
    c = (-0.02, 0.46)
    # rings sunk in the steel, spokes between them
    faces(it, [ring((*c, 0.038), r, w, rot=FACING, seg=36, rseg=6) for r, w in ((0.35, 0.018), (0.205, 0.016))] + [limb((c[0] + math.cos(a) * 0.21, c[1] + math.sin(a) * 0.21, 0.036), (c[0] + math.cos(a) * 0.345, c[1] + math.sin(a) * 0.345, 0.036), 0.02, 0.016, sq=0.6, seg=6, rings=2) for a in [math.pi / 8 + i / 8 * TAU for i in range(8)]], m, 1.1, 'leaf')
    faces(it, rivets([(c[0] + math.cos(a) * 0.278, c[1] + math.sin(a) * 0.278, 0.036) for a in [i / 8 * TAU for i in range(8)]] + [(s * 0.39, y, 0.036) for s in (-1, 1) for y in (0.08, 0.2, 0.66)], 0.016), m, 0.0, 'leaf')
    # the key plate
    it.pivot('key', (0, 0, 0))
    octo = lambda r: [(c[0] + math.cos(a) * r, c[1] + math.sin(a) * r) for a in [math.pi / 8 + i / 8 * TAU for i in range(8)]]
    bright = paint(KEY_METAL, 'metal', rough=0.38, wash=0.45, metal=0.55)
    faces(it, [plate(octo(0.16), 0.03, at=(0, 0, 0.052), bevel=0.008), plate(octo(0.115), 0.02, at=(0, 0, 0.072), bevel=0.006)], bright, 1.0, 'key')
    faces(it, [ball((c[0], c[1] + 0.022, 0.08), 0.03, sq=(1, 1, 0.3)), plate([(c[0] - 0.012, c[1] + 0.01), (c[0] + 0.012, c[1] + 0.01), (c[0] + 0.024, c[1] - 0.065), (c[0] - 0.024, c[1] - 0.065)], 0.014, at=(0, 0, 0.08))], dark(), 0.0, 'key')
    # three bolts thrown into the jamb
    it.pivot('lock', (0, 0, 0))
    faces(it, [limb((0.2, y, 0.075), (0.55, y, 0.075), 0.03, 0.03, seg=10, rings=2) for y in (0.2, 0.46, 0.7)] + [ball((0.2, y, 0.075), 0.036, sub=2) for y in (0.2, 0.46, 0.7)], paint('#a7abb0', 'metal', rough=0.3, wash=1.0), 0.9, 'lock')
    faces(it, [box((x, y, 0.066), (0.045, 0.095, 0.075), bevel=0.008) for x in (0.32, 0.42) for y in (0.2, 0.46, 0.7)], m, 0.7, 'leaf')
    faces(it, [box((0.53, y, 0.125), (0.09, 0.11, 0.02), bevel=0.006) for y in (0.2, 0.46, 0.7)], m, 0.5)
    it.finish()


@recipe('door_locked_chain')
def door_locked_chain():
    it = doorway('door_locked_chain', 3700, tex=384)
    stone_frame(it, paint('#6d665b', 'stone', wash=1.0), 117)
    wood, m = paint('#5c4029', 'wood', wash=1.0, edge=0.7), iron()
    hinged(it)
    it.add(planks(-0.44, 0.44, 0.06, 6, 17), wood, 0.9, move='leaf')
    faces(it, [strap(y, -0.45, 0.4, 0.035, 0.05, tip=False) for y in (0.13, 0.74 - 0.05)], m, 0.5, 'leaf')
    # staples in the frame for the chains' ends
    ends = [(-0.5, 0.75), (0.5, 0.75), (-0.5, 0.14), (0.5, 0.14)]
    faces(it, [ring((x, y, 0.135), 0.036, 0.011, rot=(0, 0.4, 0), seg=14, rseg=6) for x, y in ends] + [box((x, y, 0.122), (0.07, 0.07, 0.014), bevel=0.004) for x, y in ends], m, 0.7)
    it.pivot('lock', (0, 0, 0))
    c = (0.0, 0.46, 0.085)
    cross = []
    for x, y in ends:
        cross.append(chain([(x, y, 0.135), (x * 0.55, c[1] + (y - c[1]) * 0.5 - 0.02, 0.095), (c[0] + x * 0.06, c[1] + (y - c[1]) * 0.12, c[2])], 0.086, 0.054, 0.0105))
    faces(it, cross, paint('#8b8682', 'metal', rough=0.45, wash=1.0), 2.2, 'lock')
    # the padlock
    it.pivot('key', (0, 0, 0))
    y = 0.36
    body = [plate([(-0.09, y + 0.055), (0.09, y + 0.055), (0.1, y - 0.03), (0.06, y - 0.095), (0, y - 0.115), (-0.06, y - 0.095), (-0.1, y - 0.03)], 0.06, at=(0, 0, 0.115), bevel=0.012)]
    faces(it, body + [tube([(-0.058, y + 0.04, 0.115), (-0.06, y + 0.1, 0.115), (-0.035, y + 0.148, 0.115), (0.035, y + 0.148, 0.115), (0.06, y + 0.1, 0.115), (0.058, y + 0.04, 0.115)], 0.0165, seg=8, samples=4)], paint(KEY_METAL, 'metal', rough=0.38, wash=0.45, metal=0.55), 1.2, 'key')
    faces(it, [ball((0, y - 0.005, 0.146), 0.021, sq=(1, 1, 0.3), sub=2), box((0, y - 0.04, 0.146), (0.015, 0.055, 0.008))], dark(), 0.0, 'key')
    it.finish()


@recipe('door_stuck_boards')
def door_stuck_boards():
    it = doorway('door_stuck_boards', 4000)
    stone_frame(it, paint('#756b5c', 'stone', wash=1.0), 129)
    wood, m = paint('#4c382a', 'wood', wash=1.0, edge=0.7), rust()
    hinged(it)
    it.add(planks(-0.44, 0.44, 0.06, 5, 23, uneven=0.012), wood, 0.9, move='leaf')
    faces(it, [strap(y, -0.45, 0.3, 0.035, 0.05) for y in (0.14, 0.66)] + [pull(0.33, 0.5, 0.034)], m, 0.8, 'leaf')
    # somebody wanted it shut
    it.pivot('extra', (0, 0, 0))
    new, old = paint('#a07c50', 'wood', wash=1.0, edge=0.6), paint('#7d674c', 'wood', wash=1.0, edge=0.8)
    front = [((0.0, 0.78, 0.142), 1.14, 0.1, 0.05), ((0.01, 0.55, 0.14), 1.16, 0.115, -0.11), ((-0.01, 0.2, 0.142), 1.13, 0.095, 0.07)]
    back = [((0.0, 0.7, -0.142), 1.15, 0.11, -0.07), ((0.0, 0.42, -0.14), 1.14, 0.1, 0.13), ((0.0, 0.17, -0.142), 1.12, 0.1, -0.03)]
    slats = [box(c, (L, w, 0.032), rot=(0, 0, a), bevel=0.006) for c, L, w, a in front + back]
    for o, x in ((slats[1], 0.16), (slats[4], -0.1)):  # cracked by blows
        kit.cut(o, plate([(x - 0.02, 0.2), (x + 0.012, 0.2), (x - 0.008, 0.36), (x + 0.02, 0.46), (x - 0.004, 0.56), (x + 0.014, 0.68), (x + 0.004, 0.68), (x - 0.018, 0.56), (x + 0.006, 0.46), (x - 0.024, 0.36)], 0.8))
    it.add(kit.join(slats[::2], 'planks'), new, 1.0, move='extra')
    it.add(kit.join(slats[1::2], 'planks'), old, 1.0, move='extra')
    it.add(box((0.02, 0.44, 0.176), (1.08, 0.085, 0.028), rot=(0, 0, 0.62), bevel=0.006), new, 0.7, move='extra')
    heads = [(c[0] + s * (L / 2 - 0.05) * math.cos(a), c[1] + s * (L / 2 - 0.05) * math.sin(a) + dy, c[2] + (0.018 if c[2] > 0 else -0.018)) for c, L, w, a in front + back for s in (-1, 1) for dy in (-0.022, 0.022)]
    it.add(rivets(heads, 0.0135), m, 0.5, move='extra')
    it.finish()


@recipe('door_stuck_rubble')
def door_stuck_rubble():
    it = doorway('door_stuck_rubble', 4400)
    rock = paint('#6b6154', 'stone', wash=1.0)
    stone_frame(it, rock, 141, rough=0.012)
    wood, m = paint('#553d2a', 'wood', wash=1.0, edge=0.7), rust()
    hinged(it)
    leaf = planks(-0.44, 0.44, 0.06, 5, 31, uneven=0.014)
    it.add(leaf, wood, 0.9, move='leaf')
    faces(it, [strap(y, -0.45, 0.32, 0.035, 0.055) for y in (0.14, 0.64)] + [pull(0.33, 0.56, 0.034)], m, 0.8, 'leaf')
    # a slide of stones against both faces, highest at one side
    it.pivot('extra', (0, 0, 0))
    rnd = random.Random(9)
    spots = []
    for z in (1, -1):
        for x, y, r in ((-0.4, 0.14, 0.17), (-0.14, 0.12, 0.155), (0.1, 0.1, 0.14), (0.32, 0.08, 0.125), (-0.36, 0.36, 0.15), (-0.12, 0.31, 0.13), (0.08, 0.26, 0.1), (-0.3, 0.55, 0.115), (-0.12, 0.47, 0.09), (0.46, 0.06, 0.08), (0.24, 0.21, 0.085)):
            spots.append((x * z + rnd.uniform(-0.02, 0.02), y, z * (0.035 + r * 0.9), r))
        spots += [(rnd.uniform(-0.45, 0.45), 0.035, z * rnd.uniform(0.24, 0.31), rnd.uniform(0.03, 0.05)) for _ in range(5)]
    tints = [[], []]
    for i, (x, y, z, r) in enumerate(spots):
        o = boulder((x, y, z), r, sq=(1.05, 0.88, 0.95), seed=i + 2, n=14)
        tints[i % 3 == 0].append(o)
    for o, c in zip(tints, ('#6b6154', '#8b8070')):
        g = kit.join(o, 'stones')
        kit.deform(g, lambda p: (p[0], max(0.0, p[1]), p[2]))
        it.add(g, paint(c, 'stone', wash=1.0), 1.3, move='extra')
    it.add(kit.join([box((0.16, 0.36, 0.17), (0.07, 0.62, 0.05), rot=(-0.3, 0, -0.75), bevel=0.008)], 'beam'), paint(OLD, 'wood', edge=0.8), 0.6, move='extra')
    it.finish()


@recipe('door_rune_eye')
def door_rune_eye():
    it = doorway('door_rune_eye', 4200)
    rock, pale = paint('#57585c', 'stone', wash=1.0), paint('#7d7e80', 'stone', wash=1.0, edge=0.8)
    stone_frame(it, rock, 153, key=pale)
    # the whole slab is an eye; the seam between its lids dips in the middle
    seam = lambda x: 0.47 - 0.1 * (1 - min(1, abs(x) / 0.4) ** 2)
    slab_ = plate(arched(-0.44, 0.44, 0.02), 0.09, bevel=0.0)
    bulge = ball((0, 0.47, 0), 0.4, sq=(1.0, 0.78, 0.3), sub=4)
    eye = kit.join([slab_, bulge], 'eye')
    kit.remesh(eye, 0.012, 1)
    kit.noise_displace(eye, 0.006, 0.07, 3)
    folds = []
    for z in (1, -1):
        for r in (0.09, 0.165):  # creases of the upper lid
            for i in range(10):
                x0, x1 = -0.34 + i * 0.068, -0.34 + (i + 1) * 0.068
                up = lambda x, r=r: seam(x) + r * 1.9 * (1 - (x / 0.42) ** 2) + 0.02
                zz = lambda x, y: 0.4 * 0.3 * math.sqrt(max(0.05, 1 - (x / 0.4) ** 2 - ((y - 0.47) / 0.312) ** 2))
                kit.crease(eye, (x0, up(x0), z * zz(x0, up(x0))), (x1, up(x1), z * zz(x1, up(x1))), 0.014, 0.013)
    lower = kit.copy(eye, 'lower')
    line = [(x, seam(x)) for x in [-0.46 + i * 0.046 for i in range(21)]]
    keep(eye, [(x, y + 0.009) for x, y in line] + [(0.46, 1.1), (-0.46, 1.1)])
    keep(lower, [(-0.46, -0.1), (0.46, -0.1)] + [(x, y - 0.009) for x, y in reversed(line)])
    it.pivot('leaf', (0, 0, 0))
    it.pivot('leaf2', (0, 0, 0))
    it.pivot('rune', (0, 0, 0))
    it.add(eye, rock, 1.3, move='leaf')
    it.add(lower, rock, 1.2, move='leaf2')
    depth = lambda x: 0.4 * 0.3 * math.sqrt(max(0.0, 1 - (x / 0.4) ** 2))
    rim = lambda d: [tube([(x, seam(x) + d, max(0.05, depth(x)) + 0.004) for x in [-0.4 + i * 0.05 for i in range(17)]], 0.017, seg=6, samples=1)]
    faces(it, rim(0.027), pale, 0.9, 'leaf')
    faces(it, rim(-0.027) + [tube([(x * 1.0, seam(x) - 0.04, max(0.05, depth(x)) + 0.004), (x * 1.16, seam(x) - 0.1, max(0.05, depth(x) * 0.95)), (x * 1.3, seam(x) - 0.15 - 0.02 * (i % 2), max(0.045, depth(x) * 0.6))], [0.012, 0.011, 0.002], seg=5, samples=3) for i, x in enumerate((-0.27, -0.16, -0.05, 0.05, 0.16, 0.27))], pale, 0.9, 'leaf2')
    # a heavy brow
    faces(it, [tube([(x, 0.7 + 0.1 * (1 - (x / 0.36) ** 2), 0.055 + 0.02 * (1 - (x / 0.36) ** 2)) for x in [-0.36 + i * 0.09 for i in range(9)]], [0.012, 0.022, 0.028, 0.032, 0.034, 0.032, 0.028, 0.022, 0.012], seg=7, samples=2)], pale, 0.8, 'leaf')
    # what glows: the light in the seam, three marks on the brow, and behind the lids the iris
    bright = paint('#d4d6d8', 'glow', emit=0.25)
    slit = [tube([(x, seam(x), max(0.035, depth(x) - 0.004)) for x in [-0.38 + i * 0.0475 for i in range(17)]], 0.0135, seg=5, samples=1)]
    marks = [limb((x, 0.6, 0.115 - 0.9 * x * x), (x * 1.15, 0.655 - 0.12 * abs(x), 0.104 - 0.9 * x * x), 0.011, 0.009, seg=6, rings=2) for x in (-0.15, 0.0, 0.15)]
    iris = [ring((0, 0.44, 0.045), r, w, rot=FACING, seg=24, rseg=5) for r, w in ((0.15, 0.014), (0.07, 0.016))] + [limb((math.cos(a) * 0.08, 0.44 + math.sin(a) * 0.08, 0.045), (math.cos(a) * 0.14, 0.44 + math.sin(a) * 0.14, 0.045), 0.007, 0.007, seg=5, rings=2) for a in [i / 10 * TAU for i in range(10)]]
    faces(it, slit + marks, bright, 1.2, 'rune')
    faces(it, iris, bright, 0.8, 'rune')
    it.finish()


@recipe('secret_bookcase')
def secret_bookcase():
    it = doorway('secret_bookcase', 4500)
    wood, inner = paint('#4a3022', 'wood', edge=0.8), paint('#2b1c15', 'wood', edge=0.6)
    wooden_frame(it, wood)
    hinged(it)
    # the case: as deep as the frame lets it turn
    z0, z1 = -0.05, 0.1
    zc, D = (z0 + z1) / 2, z1 - z0
    it.add(keep(box((0, 0.47, z0 + 0.012), (0.88, 0.98, 0.024)), arched(-0.44, 0.44, 0.02)), inner, 0.5, move='leaf')
    sides = [keep(box((s * 0.42, 0.4, zc), (0.036, 0.9, D)), arched(-0.44, 0.44, 0.02)) for s in (-1, 1)]
    rim_ = plate([(x, arch_y(x) - 0.012) for x in [0.436 - i * 0.0545 for i in range(17)]] + [(x, arch_y(x) - 0.052) for x in [-0.42 + i * 0.0525 for i in range(17)]], D, at=(0, 0, zc))
    shelves = (0.035, 0.265, 0.48, 0.685)
    it.add(kit.join(sides + [rim_] + [box((0, y, zc), (0.82, 0.026, D), bevel=0.004) for y in shelves], 'case'), wood, 1.0, move='leaf')
    rnd = random.Random(16)
    colors = ['#6a2b26', '#2f4a3a', '#2c3a5c', '#7a5a34', '#4a2c4a']
    rows = {c: [] for c in colors}
    leaves_, bands_ = [], []
    for k, y in enumerate(shelves):
        x = -0.395
        while x < 0.36:
            t = rnd.uniform(0.028, 0.055)
            room = min(shelves[k + 1] - 0.02 if k < 3 else 9, arch_y(max(abs(x), abs(x + t))) - 0.06) - y - 0.018
            h, d = min(room, rnd.uniform(0.135, 0.19)), rnd.uniform(0.095, 0.115)
            if (k, int((x + 0.4) / 0.1)) in ((1, 5), (2, 2), (3, 6)) or h < 0.07:
                x += 0.05  # a gap
                continue
            lean = 0.16 if rnd.random() < 0.12 else 0
            c = (x + t / 2 + lean * h * 0.4, y + 0.014 + h / 2, z0 + 0.03 + d / 2)
            rows[rnd.choice(colors)].append(box(c, (t - 0.004, h, d), rot=(0, 0, -lean), bevel=0.004, bseg=1))
            if not lean:
                leaves_.append(box((c[0], c[1] + 0.002, c[2] - 0.004), (t - 0.013, h + 0.001, d - 0.008)))
                bands_ += [box((c[0], c[1] + dy * h, c[2] + d / 2), (t - 0.002, 0.009, 0.006)) for dy in (-0.32, 0.3)]
            x += t + lean * h * 0.9
    for col, o in rows.items():
        it.add(kit.join(o, 'books'), paint(col, 'leather', wash=0.8, edge=0.8), 1.2, move='leaf')
    it.add(kit.join(leaves_, 'leaves'), paint('#cbb88e', 'cloth'), 0.0, move='leaf')
    it.add(kit.join(bands_, 'bands'), paint('gold', 'metal'), 0.0, move='leaf')
    # what stands in the gaps; one book is pulled half out: the latch
    f.skull(it, (0.145, 0.265 + 0.07, 0.05), 0.055, rot=(0, -0.3, 0), detail=0.6, move='leaf')
    it.add(box((-0.17, 0.585, 0.105), (0.044, 0.16, 0.12), rot=(0.22, 0, 0), bevel=0.005), paint('#a8782c', 'leather', wash=0.8, edge=0.9), 0.5, move='leaf')
    # the back: battens and a pull
    it.add(kit.join([box((0, y, z0 - 0.012), (0.78, 0.07, 0.022), bevel=0.005) for y in (0.18, 0.62)] + [box((0, 0.4, z0 - 0.01), (0.07, 0.4, 0.02), bevel=0.005)], 'battens'), wood, 0.6, move='leaf')
    it.add(mirrored(pull(0.34, 0.4, -z0 + 0.002)), iron(), 0.5, move='leaf')
    it.finish()


@recipe('secret_hearth')
def secret_hearth():
    it = doorway('secret_hearth', 4400)
    rock, pale = paint(STONE, 'stone', wash=1.0), paint(PALE, 'stone', wash=1.0)
    stone_frame(it, rock, 165)
    # the chimney-piece stands before the frame, on the room's side
    it.add(kit.join([stone((s * 0.52, 0.36, 0.14), (0.14, 0.72, 0.1), seed=3 + s) for s in (-1, 1)], 'piers'), pale, 0.7)
    it.add(kit.join([kit.fuse([ball((s * 0.52, 0.74, 0.17), 0.06, sq=(1, 0.8, 0.8)), limb((s * 0.52, 0.77, 0.15), (s * 0.52, 0.8, 0.21), 0.05, 0.05)], 0.01, 1) for s in (-1, 1)], 'corbels'), pale, 0.6)
    it.add(stone((0, 0.965, 0.155), (1.24, 0.065, 0.19), seed=8), pale, 0.7)
    f.candle(it, (0.42, 0.997, 0.17), 0.07)
    f.candle(it, (0.5, 0.997, 0.14), 0.04)
    it.add(kit.join([lathe([(0, 0), (0.03, 0), (0.05, 0.04), (0.045, 0.075), (0.02, 0.095), (0.026, 0.115), (0, 0.115)], c=(-0.42, 0.997, 0.155), seg=12)], 'jar'), paint('#4a6470', 'gem', rough=0.3), 0.4)
    hinged(it)
    soot = paint('#2b2624', 'stone', wash=1.0, edge=0.5)
    back_ = stone((0, 0.47, 0), (0.88, 0.94, 0.07), seed=12, rough=0.005)
    for y in (0.17, 0.33, 0.49, 0.65, 0.81):  # brick courses
        for z in (0.035, -0.035):
            kit.crease(back_, (-0.46, y, z), (0.46, y, z), 0.011, 0.012)
            for x in [-0.44 + 0.22 * i + (0.11 if round(y * 100) % 32 == 1 else 0) for i in range(5)]:
                kit.crease(back_, (x, y - 0.15, z), (x, y, z), 0.01, 0.011)
    it.add(keep(back_, arched(-0.44, 0.44, 0.025)), soot, 1.0, move='leaf')
    # an iron fireback with a salamander, logs and ash on a ledge that turns with it
    it.add(plate([(-0.2, 0.2), (0.2, 0.2), (0.2, 0.52), (0.12, 0.57), (0, 0.61), (-0.12, 0.57), (-0.2, 0.52)], 0.022, at=(0, 0, 0.044), bevel=0.006), iron(), 0.6, move='leaf')
    it.add(kit.join([tube([(0.12, 0.33, 0.06), (0.03, 0.36, 0.062), (-0.04, 0.42, 0.062), (0.03, 0.48, 0.062), (0.1, 0.46, 0.06), (0.1, 0.41, 0.06)], [0.005, 0.014, 0.019, 0.017, 0.012, 0.004], seg=6), ball((0.125, 0.32, 0.062), 0.02, sq=(1.3, 0.8, 0.7), sub=2)] + [limb((x, y, 0.06), (x + dx, y + dy, 0.06), 0.007, 0.004, seg=5) for x, y, dx, dy in ((0.0, 0.38, -0.03, -0.035), (0.05, 0.36, 0.0, -0.045), (0.0, 0.46, -0.04, 0.035), (0.05, 0.48, 0.01, 0.045))], 'beast'), paint('#77706c', 'metal', wash=1.0), 0.7, move='leaf')
    it.add(kit.join([f.log((-0.25, 0.09, 0.09), (0.24, 0.085, 0.1), 0.034, 1), f.log((-0.2, 0.14, 0.075), (0.27, 0.15, 0.085), 0.03, 2), f.log((-0.28, 0.05, 0.12), (0.1, 0.045, 0.125), 0.024, 4)], 'logs'), paint('#3a2a20', 'wood', wash=1.0, edge=0.8), 0.8, move='leaf')
    it.add(kit.noise_displace(ball((0, 0.03, 0.08), 0.3, sq=(1.1, 0.09, 0.22)), 0.012, 0.03, 3), paint('#8c8780', 'stone', wash=0.9), 0.5, move='leaf')
    # worn arc on the sill where it has turned
    it.add(tube([(0.42, 0.022, 0.03), (0.4, 0.022, 0.07), (0.36, 0.022, 0.115)], 0.006, seg=5), paint('#cfc6b4', 'stone', wash=0), 0.0)
    it.finish()


@recipe('secret_tomb')
def secret_tomb():
    it = doorway('secret_tomb', 4600)
    rock, pale = paint('#6a665e', 'stone', wash=1.0), paint('#958e80', 'stone', wash=1.0, edge=0.8)
    body = stone((0, 0.5, 0), (1.2, 1.0, 0.19), seed=4, rough=0.005)
    kit.cut(body, plate([(-0.45, -0.1), (0.45, -0.1)] + [(x, arch_y(x)) for x in [0.45 - i * 0.03 for i in range(31)]], 0.6))
    it.add(body, rock, 0.9)
    # half-columns and a gable with a wreath; one corner knocked off
    faces(it, [lathe([(0, 0), (0.068, 0), (0.066, 0.06), (0.047, 0.08), (0.045, 0.74), (0.066, 0.79), (0.068, 0.83), (0, 0.83)], c=(s * 0.53, 0, 0.085), seg=12) for s in (-1, 1)], pale, 0.9)
    gable = plate([(-0.62, 0.965), (0.62, 0.965), (0.62, 0.995), (0.44, 1.03), (0, 1.145), (-0.4, 1.045), (-0.43, 1.0), (-0.52, 1.015), (-0.62, 0.99)], 0.24, bevel=0.01)
    it.add(gable, pale, 0.8)
    faces(it, [ring((0, 1.045, 0.122), 0.042, 0.013, rot=FACING, seg=16, rseg=6)], rock, 0.5)
    it.pivot('leaf', (0, 0, 0))
    slab_ = keep(stone((0, 0.47, 0), (0.88, 0.94, 0.07), seed=14, rough=0.004), arched(-0.44, 0.44, 0.02))
    it.add(slab_, rock, 0.9, move='leaf')
    # a knight cut in the slab, leaning on his sword, his shield at his knee
    z = 0.045
    man = [ball((0, 0.735, z), 0.06, sq=(0.9, 1.15, 0.7)), limb((0, 0.68, z), (0, 0.64, z), 0.04, 0.05), limb((0, 0.61, z), (0, 0.42, z), 0.11, 0.075, sq=0.42), limb((0, 0.42, z), (0, 0.24, z), 0.095, 0.13, sq=0.32)]
    for k in (-1, 1):
        man += [limb((k * 0.115, 0.615, z), (k * 0.145, 0.5, z + 0.01), 0.043, 0.034), limb((k * 0.145, 0.5, z + 0.01), (k * 0.02, 0.455, z + 0.035), 0.032, 0.025), limb((k * 0.05, 0.26, z), (k * 0.06, 0.11, z), 0.04, 0.034), limb((k * 0.06, 0.1, z), (k * 0.085, 0.085, z + 0.03), 0.036, 0.03)]
    o = kit.fuse(man, 0.008, 1)
    kit.crease(o, (-0.045, 0.742, z + 0.045), (0.045, 0.742, z + 0.045), 0.009, 0.013)
    kit.crease(o, (0, 0.742, z + 0.045), (0, 0.68, z + 0.045), 0.006, 0.01)
    faces(it, o, pale, 1.5, 'leaf')
    faces(it, [blade((0, 0.44, 0.088), (0, 0.07, 0.07), 0.05, 0.016), limb((-0.085, 0.445, 0.088), (0.085, 0.445, 0.088), 0.012, 0.012, seg=6), limb((0, 0.44, 0.088), (0, 0.505, 0.088), 0.012, 0.012, seg=6), ball((0, 0.515, 0.088), 0.02, sub=2)] + [plate([(0.17, 0.4), (0.33, 0.4), (0.33, 0.28), (0.3, 0.19), (0.25, 0.13), (0.2, 0.19), (0.17, 0.28)], 0.03, at=(0, 0, 0.045), bevel=0.008)], pale, 1.0, 'leaf')
    # a line of letters round him, rubbed out in places
    marks = []
    rnd = random.Random(8)
    for i in range(26):
        t = math.pi * (0.04 + 0.92 * i / 25)
        x, y = math.cos(t) * 0.4, 0.4 + math.sin(t) * 0.42
        if 0 < rnd.random() < 0.85:
            d = (math.cos(t), math.sin(t))
            marks.append([(x, y, 0.036), (x + d[0] * 0.028, y + d[1] * 0.028, 0.036)])
            if i % 3:
                marks.append([(x + d[0] * 0.028, y + d[1] * 0.028, 0.036), (x - d[1] * 0.012, y + d[0] * 0.012, 0.036)])
    faces(it, lines(marks, 0.0042), paint('#1f1c1a', 'stone', wash=0), 0.0, 'leaf')
    # grooves it slides in, bright with wear
    faces(it, [box((s * 0.452, 0.36, 0.05), (0.016, 0.68, 0.03), bevel=0.004) for s in (-1, 1)], paint('#bdb5a4', 'stone', wash=0.5), 0.4)
    it.finish()
