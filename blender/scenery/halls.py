"""Halls and quarters, libraries and laboratories, throne halls: parts B, C and H of docs/scenery.md."""

import math
import random

from families import furnish as f
from families import trinkets
from families.furnish import BLACKWOOD, BONE, DARK, OAK, OLD, PALE, STONE, stone
from families.shapes import blade, chain, crystal, cut_gem, rivets, slab, spike
from families.signs import SIGNS
from lib import kit
from lib.kit import add, ball, box, lathe, lerp, limb, plate, ring, sheet, tube
from lib.mats import glow, paint
from lib.piece import Piece
from recipes import recipe

TAU = 2 * math.pi
COVERS = ('#6a2b26', '#2f4a3a', '#2c3a5c', '#5c4524', '#4a2c4a')


def iron(**kw):
    return paint('blackiron', 'metal', rough=0.5, **kw)


def brass(**kw):
    return paint('#b98a3e', 'metal', rough=0.36, **kw)


def gilt(**kw):
    return paint('#b8924a', 'metal', rough=0.4, wash=1.0, vary=0.12, **kw)


def paper(**kw):
    return paint('#cbb88e', 'cloth', wash=0.9, vary=0.1, **kw)


class Lot:
    """Many small things in a few paints: each paint becomes one part."""

    def __init__(self):
        self.of = {}

    def put(self, mat, *objs):
        self.of.setdefault(mat.name, (mat, []))[1].extend(objs)
        return objs[0]

    def all(self):
        return [o for _, objs in self.of.values() for o in objs]

    def pour(self, it, detail=1.0, move=None):
        for name, (mat, objs) in self.of.items():
            if objs:
                it.add(kit.join(objs, name), mat, detail, move=move)


def keep(o, shape):
    """What of `o` lies inside `shape`."""
    m = o.modifiers.new('keep', 'BOOLEAN')
    m.operation, m.object, m.solver = 'INTERSECT', shape, 'EXACT'
    kit.apply_mod(o, m)
    kit.delete(shape)
    return o


def shelved(lot, flat, x0, x1, y, z, d, tall, rnd, fill=1.0, covers=COVERS, pages=None):
    """Books standing on a shelf from x0 to x1, spines at z + d / 2; `flat` takes what is only painted on them."""
    pages = pages or paper()
    x, end = x0, x0 + (x1 - x0) * fill
    while x < end - 0.03:
        t = min(rnd.uniform(0.032, 0.062), end - x)
        h = tall * rnd.uniform(0.72, 0.97)
        lean = rnd.uniform(0.12, 0.24) if rnd.random() < 0.14 else 0.0
        dz = rnd.uniform(-0.02, 0.012)
        o = box((0, h / 2, 0), (t, h, d), bevel=0.007, bseg=1)
        p = box((0, h / 2 + 0.003, -0.008), (t * 0.7, h, d * 0.95))
        bands = [box((0, h * q, d / 2 + 0.001), (t * 0.96, 0.009, 0.005)) for q in (0.2, 0.8)]
        if t > 0.05:
            bands.append(box((0, h * 0.62, d / 2 + 0.001), (t * 0.6, h * 0.14, 0.005)))
        for q in (o, p, *bands):
            kit.transform(q, rot=(0, 0, lean), at=(x + t / 2 + lean * h * 0.5, y, z + dz))
        lot.put(paint(rnd.choice(covers), 'leather', wash=0.85, edge=0.7), o)
        flat.put(pages, p)
        flat.put(gilt(), *bands)
        x += t + 0.003 + lean * h * 0.95


def heaped(lot, at, size, turn=0.0, tip=(0, 0), color=COVERS[0]):
    """A book lying down: size (across, thickness, tall)."""
    w, t, h = size
    o = box((0, 0, 0), size, bevel=min(0.008, t * 0.2), bseg=1)
    p = box((0.007, 0, 0), (w, t * 0.68, h * 0.95))
    for q in (o, p):
        kit.transform(q, rot=(0, turn, 0))
        kit.transform(q, rot=(tip[0], 0, tip[1]), at=at)
    lot.put(paint(color, 'leather', wash=0.85, edge=0.7), o)
    lot.put(paper(), p)


def spread(lot, at, w=0.3, h=0.2, turn=0.0, tip=0.0, cover=COVERS[0], thick=0.03):
    """An open book: two bowed page blocks on their cover, lines of writing on them."""
    objs = []
    for k in (-1, 1):
        page = lambda u, v: (k * w / 2 * u, 0.012 + thick * math.sin(min(1, u * 1.15 + 0.1) * 2.5) ** 0.7, (v - 0.5) * h)
        objs.append((paper(), sheet(page, 10, 2, 0.014)))
        for i in range(6):
            q = (i + 1) / 7.5
            x = lambda u: k * w / 2 * u
            line = tube([(x(u), 0.021 + thick * math.sin(min(1, u * 1.15 + 0.1) * 2.5) ** 0.7, (q - 0.47) * h) for u in (0.2, 0.4, 0.6, 0.85)], 0.0028, seg=4, samples=1)
            objs.append((paint('#3a2a20', 'cloth', wash=0, edge=0), line))
    objs.append((paint(cover, 'leather'), box((0, 0.008, 0), (w * 1.04, 0.014, h * 1.06), bevel=0.004)))
    for m, o in objs:
        kit.transform(o, rot=(tip, 0, 0))
        lot.put(m, kit.transform(o, rot=(0, turn, 0), at=at))


def cloth(a, b, drop, folds=4, amp=0.02, rag=0.12, seed=1, thick=0.008, nu=36, nv=12, gather=0.0):
    """Cloth hanging from the line a-b, its hem torn; `gather` draws it in half-way down, as a tied curtain."""
    rnd = random.Random(seed)
    ph = [rnd.uniform(0, TAU) for _ in range(4)]
    d = kit.norm(kit.sub(b, a))
    n = kit.norm((-d[2], 0, d[0]))

    def at(u, v):
        torn = rag * (0.5 * math.sin(u * 9 + ph[0]) + 0.3 * math.sin(u * 23 + ph[1]) + 0.35 * math.sin(u * 47 + ph[2]))
        w = 1 - gather * math.sin(min(1, v * 1.5) * math.pi / 2)
        p = lerp(a, b, 0.5 + (u - 0.5) * w)
        z = amp * math.sin(u * folds * TAU + ph[3] + 0.5 * math.sin(v * 3)) * (0.35 + 0.65 * v)
        return (p[0] + n[0] * z, p[1] - drop * v * (1 + torn), p[2] + n[2] * z)
    return sheet(at, nu, nv, thick)


def arrow(tip, tail, feather='#7a2f28', r=0.0075):
    """An arrow stuck in something: [(paint, object)], its head not shown."""
    d = kit.sub(tail, tip)
    L = kit.dist(tail, tip)
    shaft = tube([tip, tail], r, seg=6, samples=1)
    vanes = []
    for a in (0.3, 0.3 + TAU / 3, 0.3 + 2 * TAU / 3):
        v = plate([(0.002, 0), (0.026, 0.012), (0.026, 0.07), (0.002, 0.085)], 0.005, at=(0, L - 0.09, 0))
        vanes.append(kit.transform(v, rot=(0, a, 0)))
    fl = kit.aim(kit.join(vanes, 'vanes'), d, at=tip)
    return [(paint('#8a6a42', 'wood'), shaft), (paint(feather, 'cloth'), fl)]


def goblet(mat, at, fallen=None, s=1.0):
    g = lathe([(0, 0), (0.034, 0), (0.03, 0.008), (0.009, 0.016), (0.008, 0.05), (0.028, 0.062), (0.036, 0.09), (0.034, 0.118), (0.029, 0.116), (0.028, 0.085), (0, 0.07)], seg=14)
    if fallen is not None:
        kit.transform(g, rot=(1.45, 0, 0), at=(0, 0.034, 0))
        kit.transform(g, rot=(0, fallen, 0))
    return mat, kit.transform(g, scale=s, at=at)


def mug(at, turn=0.0, s=1.0, fallen=False):
    """A wooden tankard with a hoop and an ear: (staves, hoops)."""
    body = lathe([(0, 0), (0.042, 0), (0.036, 0.09), (0.03, 0.09), (0.032, 0.02), (0, 0.018)], seg=12)
    ear = tube([(0.036, 0.075, 0), (0.07, 0.072, 0), (0.068, 0.03, 0), (0.038, 0.022, 0)], 0.007, seg=6, samples=3)
    hoops = kit.join([ring((0, y, 0), 0.0415 - 0.0005 * i, 0.004, seg=14, rseg=5, flat=1.8) for i, y in enumerate((0.016, 0.074))], 'hoops')
    out = kit.join([body, ear], 'mug'), hoops
    for o in out:
        if fallen:
            kit.transform(o, rot=(math.pi / 2, 0, 0), at=(0, 0.04, 0))
        kit.transform(o, rot=(0, turn, 0), scale=s, at=at)
    return out


def bottle(r=0.036, h=0.2):
    """A wine bottle standing at the origin."""
    return lathe([(0, 0), (r, 0.002), (r, h * 0.55), (r * 0.8, h * 0.66), (r * 0.36, h * 0.76), (r * 0.34, h * 0.93), (r * 0.44, h * 0.94), (r * 0.42, h), (0, h)], seg=12)


def jar(r=0.05, h=0.12):
    """A lidded crock at the origin: (belly, lid)."""
    return lathe([(0, 0), (r * 0.75, 0), (r, h * 0.35), (r * 0.95, h * 0.7), (r * 0.72, h * 0.88), (0, h * 0.88)], seg=16), lathe([(0, h * 0.86), (r * 0.86, h * 0.86), (r * 0.84, h * 0.97), (r * 0.6, h * 1.02), (0, h * 1.05)], seg=14)


def straws(n, spot, seed=1, L=0.09, r=0.0045):
    """Loose straw: spot(rnd) gives a stalk's middle and its direction."""
    rnd = random.Random(seed)
    out = []
    for _ in range(n):
        c, d = spot(rnd)
        d = kit.norm(d)
        k = L * rnd.uniform(0.6, 1.2) / 2
        out.append(tube([add(c, kit.mul(d, -k)), add(c, (0, rnd.uniform(-0.004, 0.01), 0)), add(c, kit.mul(d, k))], r, seg=4, samples=1))
    return kit.join(out, 'straw')


def fit(it, k, dx=0.0, dz=0.0):
    """Shrinks a finished still piece about the origin and shifts it, so that it keeps to its tiles."""
    for p in it.parts:
        kit.transform(p[0], scale=k)
        kit.transform(p[0], at=(dx, 0, dz))


def splat(c, r, seed=1, sq=1.0, h=0.05):
    """A puddle or stain lying at c, its edge running out in tongues."""
    o = ball((0, 0, 0), r, sq=(1, h, 1), sub=4)

    def run(p):
        a = math.atan2(p[2], p[0])
        k = 0.85 + 0.17 * math.sin(a * 3 + seed) + 0.1 * math.sin(a * 5 + seed * 2.3) + 0.07 * math.sin(a * 9 + seed * 4.1)
        return (p[0] * k, p[1], p[2] * k * sq)
    return kit.transform(kit.deform(o, run), at=c)


def coins(at, n=10, r=0.02, spread_=0.05, seed=1, high=0.02):
    rnd = random.Random(seed)
    out = []
    for i in range(n):
        a, d = rnd.uniform(0, TAU), spread_ * rnd.random() ** 0.5
        y = high * (1 - d / max(1e-6, spread_)) * rnd.random()
        out.append(lathe([(0, -0.003), (r, -0.003), (r, 0.003), (0, 0.003)], seg=10, c=add(at, (math.cos(a) * d, y + 0.004, math.sin(a) * d)), rot=(rnd.uniform(-0.4, 0.4), 0, rnd.uniform(-0.4, 0.4))))
    return kit.join(out, 'coins')


def on_top(sign, at, size, r, y=0.0):
    """A sign drawn flat on a horizontal surface."""
    return kit.join([tube([(at[0] + x * size, at[1] + y, at[2] - q * size) for x, q in s], r, seg=5, samples=1) for s in SIGNS[sign]], 'drawn')


def on_front(sign, at, size, r):
    """A sign drawn on a surface that faces the room."""
    return kit.join([tube([(at[0] + x * size, at[1] + q * size, at[2]) for x, q in s], r, seg=5, samples=1) for s in SIGNS[sign]], 'drawn')


# ---------------------------------------------------------------- B. halls and quarters


@recipe('round_table')
def round_table():
    it = Piece('round_table', tris=4600, turn=(0, 0, 0.35))
    oak = paint(OAK, 'wood', dirt=0.3)
    top = f.boards((0, 0.445, 0), (1.16, 0.055, 1.16), 7, seed=3)
    it.add(keep(top, lathe([(0, 0.3), (0.56, 0.3), (0.56, 0.6), (0, 0.6)], seg=56)), oak, 1.4)
    it.add(ring((0, 0.443, 0), 0.562, 0.012, seg=48, flat=2.0), iron(), 0.8)
    it.add(lathe([(0, 0.05), (0.13, 0.05), (0.12, 0.1), (0.075, 0.16), (0.1, 0.26), (0.085, 0.33), (0.16, 0.42), (0, 0.42)], seg=20), oak, 0.9)
    it.add(kit.join([box((math.cos(a) * 0.17, 0.05, math.sin(a) * 0.17), (0.36, 0.08, 0.09), rot=(0, -a, 0), bevel=0.02) for a in (0.5, 0.5 + TAU / 4, 0.5 + TAU / 2, 0.5 + 3 * TAU / 4)], 'feet'), oak, 0.7)
    # six stools: one pushed back in a hurry
    seats, legs = [], []
    for i in range(6):
        a = i / 6 * TAU + 0.3
        x, z = math.cos(a) * 0.76, math.sin(a) * 0.76
        seat = lathe([(0, 0.232), (0.135, 0.232), (0.14, 0.25), (0.13, 0.268), (0, 0.262)], seg=22)
        leg = kit.join([limb((math.cos(b) * 0.07, 0.24, math.sin(b) * 0.07), (math.cos(b) * 0.11, 0.0, math.sin(b) * 0.11), 0.017, 0.014, seg=7, rings=2) for b in (0.4, 0.4 + TAU / 3, 0.4 + 2 * TAU / 3)], 'leg')
        for o in (seat, leg):
            if i == 1:
                kit.transform(o, rot=(1.75, 0, 0), at=(0, 0.125, -0.14))
                kit.transform(o, rot=(0, 0.5, 0), at=(x * 0.98, 0, z * 1.0))
            else:
                kit.transform(o, rot=(0, a * 1.7, 0), at=(x, 0, z))
        seats.append(seat)
        legs.append(leg)
    it.add(kit.join(seats, 'seats'), paint('#7a5636', 'wood', wash=0.9), 1.5)
    it.add(kit.join(legs, 'legs'), oak, 1.2)
    y, lot, pips = 0.476, Lot(), Lot()
    face, back = paint('#d8ccac', 'cloth', wash=0.5, edge=0.2), paint('#8a2a26', 'cloth', wash=0.6)
    rnd = random.Random(5)

    def card(x, z, turn, up, h=0.0):
        lot.put(face if up else back, box((x, y + 0.004 + h, z), (0.062, 0.006, 0.092), rot=(0, turn, 0)))
        if up:
            pips.put(paint('#8a1f1c' if rnd.random() < 0.5 else '#1c1815', 'cloth', wash=0, edge=0), box((x, y + 0.007 + h, z), (0.024, 0.006, 0.024), rot=(0, turn + 0.78, 0)))
    for i in range(6):  # a hand of cards before each seat
        a = i / 6 * TAU + 0.3
        up = i in (1, 4)
        for j in range(4):
            t = (j - 1.5) * 0.2
            r = 0.4 + 0.012 * abs(j - 1.5)
            card(math.cos(a + t * 0.62) * r, math.sin(a + t * 0.62) * r, -a - math.pi / 2 - t, up, j * 0.003)
    for i in range(5):
        card(rnd.uniform(-0.12, 0.14), rnd.uniform(-0.17, -0.07), rnd.uniform(0, 6), i % 2 == 0, i * 0.004)
    lot.pour(it, 0.8)
    pips.pour(it, 0.0)
    it.add(coins((0.02, y, 0.08), 22, 0.021, 0.1, 3, 0.05), paint('gold', 'metal', rough=0.34), 1.0)
    it.add(kit.join([lathe([(0, 0), (0.02, 0), (0.02, h), (0, h)], c=(x, y, z), seg=12) for x, z, h in ((0.3, 0.16, 0.045), (0.27, 0.2, 0.03), (-0.26, 0.25, 0.05), (-0.31, -0.13, 0.035))], 'stacks'), paint('copper', 'metal', rough=0.4), 0.7)
    for x, z, t, fallen in ((0.42, -0.06, 0.4, False), (-0.14, 0.44, 2.0, False), (-0.3, -0.34, 4.0, True)):
        a, b = mug((x, y - 0.002, z), t, 1.05, fallen)
        it.add(a, oak, 0.5)
        it.add(b, iron(), 0.0)
    it.add(splat((-0.29, y, -0.25), 0.08, 3), paint('#3f2413', 'gem', rough=0.2), 0.3)
    it.finish()


@recipe('war_table')
def war_table():
    it = Piece('war_table', tris=4400, turn=(0, 0, 0.35))
    oak, pale = paint(BLACKWOOD, 'wood', edge=0.7, dirt=0.3), paint('#a5834f', 'wood', wash=1.0, edge=0.8)
    it.add(box((0, 0.42, 0), (1.74, 0.06, 0.8), bevel=0.012), oak, 0.9)
    it.add(kit.join([box((0, 0.462, s * 0.38), (1.78, 0.045, 0.055), bevel=0.012) for s in (-1, 1)] + [box((s * 0.865, 0.462, 0), (0.055, 0.045, 0.8), bevel=0.012) for s in (-1, 1)], 'rim'), oak, 0.9)
    for s in (-1, 1):
        for k in (-1, 1):
            it.add(lathe([(0, 0), (0.05, 0), (0.055, 0.04), (0.03, 0.07), (0.055, 0.16), (0.06, 0.24), (0.032, 0.3), (0.055, 0.34), (0.055, 0.4), (0, 0.4)], c=(s * 0.74, 0, k * 0.29), seg=14), oak, 0.5)
    y = 0.45
    # the vaults in relief: rooms, passages, the great stair
    ground = kit.subdiv(box((0, y + 0.004, 0), (1.68, 0.012, 0.7)), 5)
    it.add(kit.noise_displace(ground, 0.008, 0.07, 2), paint('#8a6a3c', 'wood', wash=1.0), 0.5)
    walls = []
    h = 0.05

    def wall(x0, z0, x1, z1):
        walls.append(box(((x0 + x1) / 2, y + h / 2, (z0 + z1) / 2), (abs(x1 - x0) + 0.02, h, abs(z1 - z0) + 0.02), bevel=0.004, bseg=1))

    def room(x0, z0, x1, z1, gap):
        for i, (a, b) in enumerate((((x0, z0), (x1, z0)), ((x1, z0), (x1, z1)), ((x1, z1), (x0, z1)), ((x0, z1), (x0, z0)))):
            if i in gap:
                m, n = kit.lerp((*a, 0), (*b, 0), 0.34), kit.lerp((*a, 0), (*b, 0), 0.66)
                wall(*a, m[0], m[1])
                wall(n[0], n[1], *b)
            else:
                wall(*a, *b)
    room(-0.78, -0.3, -0.42, -0.02, (1, 2))
    room(-0.78, 0.1, -0.5, 0.3, (0,))
    room(-0.3, -0.3, 0.08, 0.06, (1, 2, 3))
    room(-0.34, 0.16, -0.02, 0.3, (0,))
    room(0.2, -0.3, 0.44, -0.08, (2,))
    room(0.16, 0.06, 0.52, 0.3, (0, 1))
    it.add(kit.join(walls, 'walls'), pale, 1.5)
    it.add(kit.join([lathe([(0, 0), (0.052, 0), (0.045, 0.1), (0.056, 0.11), (0.056, 0.135), (0.04, 0.135), (0.04, 0.118), (0, 0.118)], c=(-0.11, y, -0.13), seg=12)] + [box((0.62 + i * 0.03, y + 0.012 + i * 0.007, -0.2), (0.03, 0.02 + i * 0.014, 0.14)) for i in range(6)], 'keep'), pale, 0.9)
    # wooden soldiers, two sides of them, one down
    red, blue = paint('#8a2a22', 'wood', wash=0.8), paint('#2f4a70', 'wood', wash=0.8)

    def man(x, z, fallen=False):
        o = kit.join([lathe([(0, 0), (0.024, 0), (0.024, 0.01), (0.012, 0.018), (0.02, 0.05), (0.01, 0.062), (0.017, 0.076), (0.012, 0.092), (0, 0.096)], seg=10), tube([(0.024, 0.0, 0), (0.024, 0.13, 0)], 0.004, seg=5, samples=1)], 'man')
        if fallen:
            kit.transform(o, rot=(1.5, 0, 0), at=(0, 0.02, -0.04))
        return kit.transform(o, rot=(0, x * 9, 0), scale=1.25, at=(x, y + 0.01, z))
    it.add(kit.join([man(*p) for p in ((-0.66, -0.2), (-0.56, -0.14), (-0.66, -0.09), (-0.66, 0.2), (-0.38, 0.02), (-0.36, 0.1), (-0.2, 0.23))], 'reds'), red, 1.3)
    it.add(kit.join([man(*p) for p in ((0.28, 0.13), (0.38, 0.13), (0.28, 0.22), (0.4, 0.22), (0.1, 0.14), (0.32, -0.2))] + [man(0.09, 0.27, True)], 'blues'), blue, 1.3)
    it.add(kit.join([tube([(0.02, y, -0.02), (0.02, y + 0.26, -0.02)], 0.005, seg=6, samples=1)], 'pole'), oak, 0.3)
    it.add(plate([(0, 0), (0.13, -0.035), (0, -0.08)], 0.008, at=(0.022, y + 0.255, -0.02)), paint('#8a2a22', 'cloth'), 0.4)
    # the dagger that ended the talk
    a, b = (0.66, 0.5, 0.2), (0.74, 0.72, 0.26)
    it.add(blade(lerp(a, b, 0.62), lerp(a, b, -0.3), 0.045, 0.014), paint('steel', 'metal', rough=0.4), 0.6)
    g = lerp(a, b, 0.62)
    it.add(kit.join([limb(add(g, (-0.06, 0.02, 0)), add(g, (0.06, -0.02, 0)), 0.011, 0.011, seg=8), ball(lerp(a, b, 1.1), 0.02)], 'guard'), gilt(), 0.5)
    it.add(limb(g, lerp(a, b, 1.08), 0.013, 0.014, seg=8), paint('#3a2018', 'leather'), 0.4)
    it.add(box((0.67, y + 0.02, 0.19), (0.2, 0.006, 0.15), rot=(0, 0.3, 0)), paper(), 0.4)
    it.finish()


@recipe('broken_table')
def broken_table():
    it = Piece('broken_table', tris=4000, turn=(0, 0, 0.42))
    oak, raw = paint(OAK, 'wood', dirt=0.4), paint('#b08a58', 'wood', wash=0.9)
    rnd = random.Random(7)
    red = paint('#7a2228', 'cloth', wash=0.9, vary=0.12)
    for s in (-1, 1):
        # each half as if it lay at x 0.. L, the table's top to the room, its legs behind
        # one thick top: its boards tore at different lengths, the grain standing out in splinters
        planks, ends = [], []
        for i, L in enumerate((0.86, 0.71, 0.9, 0.78) if s < 0 else (0.88, 0.95, 0.7, 0.76)):
            y0 = 0.02 + i * 0.165
            n = 7
            jag = [(L + rnd.choice((-0.06, -0.02, 0.0, 0.035)) + (k - 3) * rnd.uniform(-0.004, 0.01), y0 + 0.163 * k / (n - 1)) for k in range(n)]
            planks.append(plate([(s * x, y) for x, y in [(0.0, y0), *jag, (0.0, y0 + 0.163)]][::s], 0.06, bevel=0.004, bseg=1))
            ends.append(plate([(s * x, y) for x, y in [(L - 0.1, y0 + 0.01), *[(x + 0.002, y) for x, y in jag], (L - 0.09, y0 + 0.15)]][::s], 0.064))
        top, raw_ = kit.join(planks, 'top'), kit.join(ends, 'ends')
        trestle = [box((s * 0.03, 0.35, 0.0), (0.07, 0.7, 0.075), bevel=0.012)]  # the board across the table's end
        for y in (0.13, 0.6):
            trestle.append(box((s * 0.22, y, -0.23), (0.12, 0.1, 0.46), rot=(0.13 if y > 0.3 else -0.13, 0, 0), bevel=0.014))
        trestle += [box((s * 0.22, 0.34, -0.05), (0.1, 0.62, 0.06), bevel=0.012), box((s * 0.22, 0.34, -0.43), (0.1, 0.68, 0.06), bevel=0.014), box((s * 0.5, 0.34, -0.24), (0.6, 0.07, 0.045), bevel=0.01)]
        back = kit.join(trestle, 'trestle')
        # the red cloth is still pinned across it
        run = sheet(lambda u, v: (s * (0.42 + 0.27 * u + 0.012 * math.sin(v * 9)), 0.705 - 0.62 * v * (1 - 0.25 * u * (0.5 + 0.5 * math.sin(u * 21))) if v > 0.06 else 0.66 + 0.7 * v, (0.04 + 0.012 * math.sin(u * 14 + v * 3)) if v > 0.06 else -0.05), 20, 18, 0.01) if s > 0 else None
        for o in (top, raw_, back, run):
            if o is None:
                continue
            # leaning back on their legs, sunk towards the break
            kit.transform(o, rot=(-0.16, s * 0.2, s * (0.07 if s > 0 else 0.1)), at=(-s * 0.86, 0.0 if s < 0 else 0.012, 0.1 if s > 0 else 0.05))
        it.add(top, oak, 1.4)
        it.add(raw_, raw, 0.0)
        it.add(back, oak, 1.2)
        if run is not None:
            it.add(run, red, 0.8)
    lot = Lot()
    for tip, d, c in (((-0.62, 0.48, 0.1), (-0.1, 0.1, 0.27), 0), ((-0.45, 0.27, 0.17), (0.05, 0.16, 0.24), 1), ((-0.27, 0.52, 0.12), (0.08, 0.06, 0.27), 0), ((0.24, 0.42, 0.13), (0.12, 0.18, 0.24), 1), ((0.68, 0.24, 0.15), (-0.03, 0.08, 0.25), 0), ((0.72, 0.58, 0.04), (0.04, 0.2, 0.26), 1)):
        for m, o in arrow(add(tip, kit.mul(d, -0.2)), add(tip, d), ('#8a2f28', '#c9bda0')[c], 0.009):
            lot.put(m, o)
    lot.pour(it, 1.2)
    # what stood on it
    it.add(kit.join([lathe([(0, 0), (0.06, 0.002), (0.085, 0.014), (0.08, 0.017), (0.053, 0.008), (0, 0.007)], c=(0.3, 0.0, 0.36), seg=20), goblet(raw, (-0.12, 0, 0.34), 1.0, 1.1)[1]], 'pewter'), paint('#8d8a86', 'metal', rough=0.42), 0.7)
    it.add(kit.join([box((x, 0.012, z), (L, 0.018, 0.022), rot=(0, a, 0.05)) for x, z, L, a in ((0.08, 0.3, 0.17, 0.4), (-0.36, 0.38, 0.13, -0.8), (0.05, 0.42, 0.11, 1.2))], 'splinters'), raw, 0.4)
    fit(it, 0.95, 0, 0.03)
    it.finish()


@recipe('bench_long')
def bench_long():
    it = Piece('bench_long', tris=2300, turn=(0, 0, 0.35))
    oak = paint(OAK, 'wood', dirt=0.35, wash=0.95)
    seat = f.boards((0, 0.262, 0), (1.74, 0.055, 0.36), 2, seed=4, gap=0.01)
    kit.subdiv(seat, 1)
    kit.deform(seat, lambda p: (p[0], p[1] - 0.018 * (1 - (p[0] / 0.87) ** 2) * (1 if p[1] > 0.26 else 0.4), p[2] * (1 + 0.03 * math.sin(p[0] * 7))))
    it.add(seat, oak, 1.6)
    legs = [limb((-0.68, 0.25, k * 0.1), (-0.76, 0, k * 0.16), 0.036, 0.028, seg=9) for k in (-1, 1)] + [limb((0.66, 0.25, -0.1), (0.74, 0, -0.16), 0.036, 0.028, seg=9)]
    it.add(kit.join(legs + [box((0, 0.13, -0.02), (1.36, 0.05, 0.035), rot=(0, 0.02, 0.01), bevel=0.01), box((-0.71, 0.13, 0), (0.05, 0.05, 0.26), bevel=0.01)], 'legs'), oak, 1.0)
    # bricks where the fourth leg was
    a, b = [], []
    for i in range(4):
        o = stone((0.68 + (0.012, -0.018, 0.02, -0.004)[i], 0.03 + i * 0.058, 0.1 + (0, 0.012, -0.014, 0.004)[i]), (0.21, 0.055, 0.12), rot=(0, (0.12, -0.2, 0.28, 0.02)[i], 0), seed=i + 3, rough=0.007)
        (a if i % 2 else b).append(o)
    a.append(stone((0.46, 0.028, 0.3), (0.2, 0.055, 0.11), rot=(0, 0.7, 0), seed=12, rough=0.007))
    it.add(kit.join(a, 'bricks'), paint('#8c4a34', 'stone', wash=0.9), 1.0)
    it.add(kit.join(b, 'bricks2'), paint('#a0583c', 'stone', wash=0.9), 0.9)
    # someone carved a tally while waiting
    it.add(kit.join([box((-0.3 + i * 0.03, 0.278, 0.08), (0.007, 0.012, 0.075), rot=(0, 0.1 * (i % 3 - 1), 0)) for i in range(5)] + [box((-0.24, 0.278, 0.08), (0.16, 0.012, 0.007), rot=(0, 0.35, 0))], 'tally'), paint('#241710', 'wood', wash=0, edge=0), 0.0)
    m, h = mug((0.2, 0.272, 0.02), 2.4, 1.15)
    it.add(m, paint('#7a5636', 'wood'), 0.7)
    it.add(h, iron(), 0.0)
    it.finish()


@recipe('armchair')
def armchair():
    it = Piece('armchair', tris=3000, turn=(0, 0, 0.45))
    hide = paint('#4f2a1c', 'leather', wash=1.0, edge=0.55, vary=0.12, rough=0.7)
    wood = paint(BLACKWOOD, 'wood')

    def back(u, v):
        x = (u - 0.5) * 2
        y = 0.3 + 0.76 * v
        w = 0.32 - 0.02 * v
        crown = 0.07 * (1 - x * x) * v ** 3
        return (x * w, y + crown, -0.27 - 0.06 * v + 0.13 * abs(x) ** 5)
    shell = kit.fuse([sheet(back, 24, 20, 0.09), box((0, 0.2, 0.0), (0.66, 0.16, 0.6), bevel=0.03)] + [limb((s * 0.33, 0.45, -0.24), (s * 0.35, 0.44, 0.25), 0.065, 0.075) for s in (-1, 1)] + [box((s * 0.335, 0.31, 0.0), (0.09, 0.26, 0.52), bevel=0.02) for s in (-1, 1)] + [limb((s * 0.33, 0.55, -0.24), (s * 0.31, 0.98, -0.29), 0.05, 0.045) for s in (-1, 1)] + [limb((s * 0.335, 0.62, -0.16), (s * 0.32, 0.92, -0.2), 0.055, 0.045, sq=1.5) for s in (-1, 1)], 0.012, 2)
    kit.noise_displace(shell, 0.014, 0.09, 3)
    for x, y in ((-0.13, 0.62), (0.13, 0.62), (0, 0.75), (-0.13, 0.88), (0.13, 0.88), (0, 1.0)):  # buttoned back
        kit.inflate(shell, (x, y, -0.25), 0.075, -0.03)
    it.add(shell, hide, 1.7)
    cushion = kit.subdiv(box((0, 0.325, 0.03), (0.54, 0.12, 0.5), bevel=0.04), 1)
    kit.noise_displace(cushion, 0.02, 0.1, 6)
    kit.inflate(cushion, (0.0, 0.4, 0.05), 0.24, -0.035)
    kit.crease(cushion, (-0.18, 0.39, 0.2), (0.1, 0.38, 0.09), 0.045, 0.035)
    kit.crease(cushion, (0.04, 0.34, 0.29), (0.2, 0.33, 0.29), 0.04, 0.03)
    it.add(cushion, paint('#5f3524', 'leather', wash=1.0, edge=0.6, vary=0.14, rough=0.7), 1.1)
    # the stuffing comes out at every split
    gap = paint('#1d120d', 'cloth', wash=0, edge=0)
    it.add(kit.join([limb((-0.17, 0.383, 0.2), (0.09, 0.373, 0.1), 0.022, 0.012, sq=0.5), limb((0.05, 0.335, 0.282), (0.19, 0.325, 0.282), 0.016, 0.01), limb((-0.09, 0.8, -0.232), (0.02, 0.68, -0.222), 0.02, 0.012, sq=0.5), limb((-0.35, 0.51, 0.1), (-0.36, 0.5, 0.24), 0.015, 0.01)], 'splits'), gap, 0.0)
    spots = [((-0.17, 0.385, 0.2), (0.09, 0.375, 0.1), (0, 1, 0.3)), ((0.05, 0.335, 0.285), (0.19, 0.325, 0.285), (0, 0, 1)), ((-0.09, 0.8, -0.23), (0.02, 0.68, -0.22), (0, -0.3, 1)), ((-0.35, 0.51, 0.1), (-0.36, 0.5, 0.24), (-0.4, 1, 0))]

    def spot(rnd):
        a, b, n = spots[rnd.choice((0, 0, 0, 1, 2, 2, 3))]
        return lerp(a, b, rnd.random()), add(n, (rnd.uniform(-1.6, 1.6), rnd.uniform(-0.8, 0.4), rnd.uniform(-0.9, 0.9)))
    it.add(straws(38, spot, 4, 0.08, 0.005), paint('#c0a052', 'cloth', wash=0.8), 1.3)
    it.add(kit.join([lathe([(0, 0), (0.02, 0), (0.034, 0.03), (0.026, 0.06), (0.04, 0.12), (0, 0.13)], c=(s * 0.28, 0, k * 0.24), seg=12) for s in (-1, 1) for k in (-1, 1) if (s, k) != (1, 1)] + [box((0.28, 0.06, 0.24), (0.1, 0.12, 0.09), rot=(0, 0.3, 0), bevel=0.012)], 'feet'), wood, 0.7)
    it.add(rivets([(s * (0.3 + 0.04 * math.cos(a)), 0.445 + 0.055 * math.sin(a), 0.325) for s in (-1, 1) for a in [i / 6 * math.pi for i in range(7)]] + [(-0.3 + i * 0.05, 0.14, 0.302) for i in range(13)], 0.011, 1), brass(), 0.0)
    f.tilt([p[0] for p in it.parts], rot=(0, 0, -0.03), at=(0, 0.0, 0))
    it.finish()


@recipe('hearth_cold')
def hearth_cold():
    it = Piece('hearth_cold', tris=4000, turn=(0, 0, 0.35))
    rock, pale = paint('#746e64', 'stone', dirt=0.35), paint('#958e80', 'stone', wash=1.0)
    soot = paint('#171412', 'stone', wash=0.6, edge=0.25)
    it.add(stone((0, 0.03, 0.06), (1.86, 0.06, 0.8), seed=1), rock, 0.6)
    y, course = 0.06, [0.17, 0.15, 0.18, 0.15]
    for i, h in enumerate(course):
        for s in (-1, 1):
            if s > 0 and i == 3:
                continue  # this one lies on the hearth: the mantel has sunk where it was
            w = 0.34 if i % 2 else 0.29
            it.add(stone((s * (0.9 - w / 2), y + h / 2, -0.14), (w, h - 0.008, 0.6 if i % 2 else 0.56), rot=(0, 0.05 * s * (i == 2), 0), seed=i * 2 + s + 9), rock, 0.6)
        y += h
    it.add(box((0, 0.4, -0.4), (1.3, 0.72, 0.1)), soot, 0.4)
    # the mantel, cracked through
    left = stone((0, 0, 0), (1.12, 0.12, 0.76), seed=20)
    kit.cut(left, box((0.62, 0, 0), (0.3, 0.4, 1.2), rot=(0, 0.25, 0.35)))
    it.add(kit.transform(left, at=(-0.37, 0.775, -0.08), rot=(0, 0, -0.03)), pale, 0.9)
    right = stone((0, 0, 0), (0.78, 0.12, 0.76), seed=21)
    kit.cut(right, box((-0.46, 0, 0), (0.24, 0.4, 1.2), rot=(0, 0.25, 0.35)))
    it.add(kit.transform(right, at=(0.56, 0.685, -0.08), rot=(0.02, 0, -0.15)), pale, 0.8)
    hood = stone((0, 0.985, -0.16), (1.6, 0.33, 0.6), seed=6, rough=0.012)
    kit.deform(hood, lambda p: (p[0] * (1 - 0.95 * (p[1] - 0.82)), p[1], -0.46 + (p[2] + 0.46) * (1 - 1.5 * (p[1] - 0.82))))
    kit.cut(hood, f.boulder((0.72, 1.06, 0.0), 0.36, sq=(1.1, 0.9, 1.4), seed=5, n=22))
    it.add(hood, rock, 1.1)
    # its rubble, the fallen soot fanned out of the mouth
    it.add(kit.join([stone((0.5, 0.13, 0.2), (0.27, 0.14, 0.2), rot=(0.2, 0.5, 0.25), seed=33), stone((0.72, 0.1, 0.37), (0.16, 0.09, 0.13), rot=(0.1, 1.0, 0), seed=34)] + [f.boulder((x, 0.06 + r * 0.5, z), r, seed=i + 3, n=10) for i, (x, z, r) in enumerate(((0.28, 0.34, 0.045), (0.8, 0.24, 0.05), (0.36, 0.1, 0.04), (-0.66, 0.36, 0.035)))], 'rubble'), rock, 1.0)

    def heap(u, v):
        a = (u - 0.5) * math.pi * 1.04
        r = v * (0.56 + 0.09 * math.sin(u * 17) + 0.05 * math.sin(u * 41))
        return (math.sin(a) * r * 0.95 - 0.06, 0.056 + 0.17 * (1 - v) ** 1.5 + 0.004 * math.sin(u * 30 + v * 20), -0.2 + math.cos(a) * r * 1.02)
    it.add(kit.noise_displace(sheet(heap, 48, 18, 0.012), 0.014, 0.05, 4), paint('#221e1c', 'stone', wash=0.8, edge=0.5), 1.1)
    it.add(kit.join([f.log((-0.4, 0.13, -0.12), (0.12, 0.2, -0.2), 0.045, 1), f.log((-0.24, 0.12, 0.1), (0.2, 0.12, -0.08), 0.038, 2)], 'logs'), paint('#3a302b', 'wood', wash=1.0, edge=0.9), 0.7)
    it.add(kit.join([tube([(s * 0.36, 0.06, 0.2), (s * 0.36, 0.12, 0.17), (s * 0.36, 0.33, 0.18)], 0.017, seg=8) for s in (-1,)] + [ball((-0.36, 0.36, 0.18), 0.033), tube([(-0.36, 0.13, 0.17), (-0.36, 0.13, -0.28)], 0.014, seg=6)], 'dog'), paint('#5a4236', 'metal', rough=0.6, metal=0.7, wash=1.0), 0.6)
    nest(it, (-0.5, 0.83, 0.12), 0.15)
    it.finish()


def nest(it, c, r):
    """A bird's nest of twigs with three eggs in it."""
    rnd = random.Random(11)
    twigs = []
    for i in range(30):
        a = rnd.uniform(0, TAU)
        k = r * rnd.uniform(0.72, 1.02)
        y = c[1] + rnd.uniform(0.012, 0.42 * r)
        s = rnd.uniform(0.5, 1.0)
        twigs.append(tube([(c[0] + math.cos(a + d) * k * (1 + 0.1 * abs(d)), y + rnd.uniform(-0.012, 0.014), c[2] + math.sin(a + d) * k * (1 + 0.1 * abs(d))) for d in (-s, 0, s)], 0.0055, seg=4, samples=2))
    straw = paint('#8a6f42', 'wood', wash=1.0)
    it.add(kit.join([ring(add(c, (0, r * 0.2, 0)), r * 0.83, r * 0.2, seg=22, rseg=7), lathe([(0, 0.004), (r * 0.8, 0.004), (r * 0.7, 0.02), (0, 0.016)], c=c, seg=16)] + twigs, 'nest'), straw, 1.2)
    it.add(kit.join([ball(add(c, p), r * 0.24, sq=(0.85, 0.85, 1.15), rot=(0, i, 0)) for i, p in enumerate(((0.03, r * 0.28, 0.03), (-0.045, r * 0.26, 0.01), (0.005, r * 0.27, -0.045)))], 'eggs'), paint('#a9c4bd', 'bone', wash=0.3), 0.5)


@recipe('cauldron_tripod')
def cauldron_tripod():
    it = Piece('cauldron_tripod', tris=3400)
    dark = iron(wash=1.0)
    legs = [tube([(math.cos(a) * 0.4, 0.0, math.sin(a) * 0.4), (math.cos(a) * 0.2, 0.5, math.sin(a) * 0.2), (math.cos(a) * 0.012, 0.98, math.sin(a) * 0.012), (-math.cos(a) * 0.035, 1.08, -math.sin(a) * 0.035)], [0.02, 0.018, 0.016, 0.012], seg=8, samples=3) for a in (0.55, 0.55 + TAU / 3, 0.55 + 2 * TAU / 3)]
    it.add(kit.join(legs + [ring((0, 0.97, 0), 0.034, 0.012, seg=14, flat=1.6)], 'legs'), dark, 1.2)
    it.add(chain([(0, 0.95, 0), (0, 0.72, 0)], 0.07, 0.046, 0.0085), dark, 0.9)
    y = 0.2
    pot = lathe([(0, 0), (0.1, 0.004), (0.2, 0.05), (0.248, 0.13), (0.245, 0.2), (0.205, 0.265), (0.2, 0.285), (0.235, 0.305), (0.225, 0.318), (0.185, 0.292), (0.19, 0.262), (0, 0.255)], c=(0, y, 0), seg=40)
    it.add(kit.noise_displace(kit.subdiv(pot, 1), 0.006, 0.05, 2), dark, 1.6)
    it.add(kit.join([tube([(s * 0.225, y + 0.27, 0), (s * 0.2, y + 0.4, 0), (s * 0.09, y + 0.51, 0), (0, y + 0.53, 0)], 0.01, seg=7) for s in (-1, 1)] + [ball((s * 0.235, y + 0.27, 0), 0.024) for s in (-1, 1)], 'bail'), dark, 0.8)
    # the stew: thick, bubbling, something with an eye in it
    stew = lathe([(0, 0.0), (0.1, 0.004), (0.196, 0.0), (0.196, -0.02), (0, -0.02)], c=(0, y + 0.288, 0), seg=30)
    bubbles = [ball((x, y + 0.288, z), r, sq=(1, 0.7, 1)) for x, z, r in ((0.07, 0.06, 0.028), (-0.04, 0.1, 0.02), (-0.09, -0.04, 0.032), (0.02, -0.1, 0.022), (0.12, -0.05, 0.016), (-0.12, 0.06, 0.014))]
    it.add(kit.join([kit.noise_displace(kit.subdiv(stew, 2), 0.02, 0.05, 5), *bubbles], 'stew'), paint('#7a5a26', 'skin', rough=0.45, wash=0.9, vary=0.2), 0.9)
    it.add(kit.join([f.boulder((0.02, y + 0.295, 0.03), 0.032, seed=2, n=9), f.boulder((-0.03, y + 0.293, -0.05), 0.03, seed=4, n=9), limb((0.06, y + 0.29, 0.13), (0.13, y + 0.31, 0.1), 0.014, 0.012, seg=7)], 'bits'), paint('#b0602c', 'bone'), 0.5)
    f_ = (-0.07, y + 0.29, 0.03)
    it.add(kit.join([limb(f_, (-0.24, y + 0.52, 0.11), 0.011, 0.012, seg=8), tube([(-0.24, y + 0.52, 0.11), (-0.26, y + 0.56, 0.12), (-0.285, y + 0.55, 0.13)], [0.012, 0.01, 0.006], seg=7)], 'ladle'), paint(OAK, 'wood'), 0.7)
    # embers under it
    rnd = random.Random(3)
    it.add(kit.noise_displace(ball((0, 0.0, 0), 0.31, sq=(1, 0.13, 1), sub=4), 0.03, 0.06, 2), paint('#2c2826', 'stone', wash=1.0), 0.6)
    it.add(kit.join([f.log((math.cos(a) * 0.3, 0.05, math.sin(a) * 0.3), (math.cos(a) * 0.05, 0.085, math.sin(a) * 0.05), 0.034, i) for i, a in enumerate((0.0, 1.4, 2.6, 3.9, 5.1))], 'logs'), paint('#2e211b', 'wood', wash=1.0, edge=0.7), 0.9)
    it.add(kit.join([f.boulder((math.cos(a) * d, 0.05 + 0.03 * (1 - d / 0.24), math.sin(a) * d), rnd.uniform(0.016, 0.032), seed=i, n=8) for i, (a, d) in enumerate((rnd.uniform(0, TAU), rnd.uniform(0.02, 0.24)) for _ in range(22))], 'coals'), paint('#ff5a14', 'glow', emit=1.3), 0.9)
    it.finish()


@recipe('kitchen_block')
def kitchen_block():
    it = Piece('kitchen_block', tris=3200)
    wood, legm = paint('#8a6440', 'wood', wash=0.95, edge=0.6), paint(OLD, 'wood', dirt=0.4)
    block = kit.subdiv(f.boards((0, 0.35, 0), (0.66, 0.24, 0.54), 4, seed=6, gap=0.004, bevel=0.012), 2)
    kit.inflate(block, (0.05, 0.48, 0.02), 0.26, -0.035)  # worn hollow by years of blows
    for i, (a, b) in enumerate((((-0.2, 0.47, 0.1), (0.02, 0.45, 0.16)), ((-0.1, 0.46, -0.05), (0.16, 0.45, 0.06)), ((0.0, 0.46, -0.16), (0.24, 0.47, -0.12)), ((-0.24, 0.47, -0.1), (-0.12, 0.46, -0.2)))):
        kit.crease(block, a, b, 0.014, 0.014)
    it.add(block, wood, 1.4)
    it.add(kit.join([box((s * 0.25, 0.12, k * 0.19), (0.1, 0.25, 0.1), rot=(k * -0.05, 0, s * 0.05), bevel=0.016) for s in (-1, 1) for k in (-1, 1)], 'legs'), legm, 0.8)
    it.add(ring((0, 0.27, 0), 0.3, 0.007, seg=8), iron(), 0.0)
    # blood, old and dark, down the front
    stain = [splat((0.06, 0.447, 0.05), 0.15, 2, 0.9, 0.12), splat((-0.15, 0.465, -0.13), 0.06, 5, 1, 0.14)] + [limb((x, 0.455, 0.272), (x + 0.005, y, 0.274), 0.014, 0.008, sq=0.5, seg=7) for x, y in ((0.02, 0.33), (0.07, 0.26), (0.13, 0.36))]
    it.add(kit.join(stain, 'stain'), paint('#3c100d', 'gem', rough=0.35, wash=0.4, edge=0), 0.4)
    # the cleaver, bitten into it
    steel = paint('steel', 'metal', rough=0.42, wash=1.0)
    chop = kit.join([plate([(-0.13, -0.02), (0.12, -0.02), (0.13, 0.115), (-0.12, 0.125), (-0.13, 0.1)], 0.012, bevel=0.003, bseg=1)], 'chop')
    grip = limb((0.12, 0.08, 0), (0.3, 0.115, 0), 0.017, 0.021, seg=8)
    for o in (chop, grip):
        kit.transform(o, rot=(0.12, 0.45, 0.1), at=(-0.02, 0.455, 0.04))
    it.add(chop, steel, 0.8)
    it.add(grip, paint('#3a2018', 'wood'), 0.5)
    # a joint half cut, its bone showing
    ham = kit.fuse([ball((-0.19, 0.52, -0.1), 0.085, sq=(1.15, 0.8, 0.95)), limb((-0.16, 0.52, -0.11), (-0.06, 0.505, -0.16), 0.05, 0.028)], 0.009, 1)
    it.add(ham, paint('#8c3f36', 'skin', wash=1.0, vary=0.2), 0.8)
    it.add(f.bone((-0.09, 0.51, -0.145), (0.05, 0.495, -0.21), 0.019), paint(BONE, 'bone'), 0.5)
    # onions on a string down the side
    rope = [(-0.27, 0.485, 0.2), (-0.35, 0.45, 0.22), (-0.355, 0.3, 0.22), (-0.35, 0.16, 0.22)]
    it.add(tube(rope, 0.009, seg=6), paint('#a8946a', 'cloth'), 0.5)
    onions, tails = [], []
    for i in range(8):
        y = 0.43 - i * 0.041
        s = (-1, 1)[i % 2]
        c = (-0.372, y, 0.22 + s * 0.036)
        onions.append(kit.transform(lathe([(0, -0.036), (0.02, -0.032), (0.039, -0.006), (0.03, 0.022), (0.009, 0.036), (0.004, 0.06), (0, 0.06)], seg=12), rot=(-s * 0.5, 0, 0.35), at=c))
    it.add(kit.join(onions[::2], 'onions'), paint('#c08a3c', 'bone', rough=0.4, wash=0.7), 1.0)
    it.add(kit.join(onions[1::2], 'onions2'), paint('#a86a34', 'bone', rough=0.4, wash=0.7), 1.0)
    it.finish()


def shelves(it, W, H, D, ys, wood, z=0.0, side=0.05, crown=0.06, back=True, detail=1.2):
    """An open case: sides, shelves, a cornice and a boarded back."""
    parts = [box((s * (W / 2 - side / 2), H / 2, z), (side, H, D), bevel=0.01) for s in (-1, 1)]
    parts += [box((0, y - 0.018, z), (W - side, 0.036, D - 0.02), bevel=0.007) for y in ys]
    if crown:
        parts.append(box((0, H + crown / 2 - 0.01, z), (W + 0.08, crown, D + 0.05), bevel=0.016))
    it.add(kit.join(parts, 'case'), wood, detail)
    if back:
        it.add(f.boards((0, H / 2, z - D / 2 + 0.012), (W - side, H - 0.03, 0.02), max(3, round(W / 0.14)), along='y', across='x', seed=2), wood, 0.7)


@recipe('larder_shelf')
def larder_shelf():
    it = Piece('larder_shelf', tris=4200, turn=(0, 0, 0.3))
    wood = paint(OLD, 'wood', dirt=0.3)
    z = -0.22
    shelves(it, 1.8, 1.12, 0.4, (0.1, 0.42, 0.74), wood, z, back=True)
    lot, flat = Lot(), Lot()
    clay, glaze, lid, cord = paint('#9a6444', 'stone', wash=0.9), paint('#5f6b58', 'gem', rough=0.35, wash=0.8), paint('#c9b78e', 'cloth'), paint('#6b5638', 'cloth')
    rnd = random.Random(4)

    def crock(x, y, r, h, m, dz=0.0):
        a, b = jar(r, h)
        for o in (a, b):
            kit.transform(o, at=(x, y, z + dz))
        lot.put(m, a)
        lot.put(lid, b)
        flat.put(cord, ring((x, y + h * 0.88, z + dz), r * 0.85, 0.005, seg=14, rseg=5))
    for x, y, r, h, m in ((-0.74, 0.1, 0.095, 0.24, clay), (-0.53, 0.1, 0.075, 0.2, glaze), (-0.73, 0.42, 0.06, 0.15, glaze), (-0.58, 0.42, 0.055, 0.14, clay), (-0.44, 0.42, 0.06, 0.17, glaze), (0.42, 0.74, 0.058, 0.14, clay), (0.56, 0.74, 0.05, 0.16, glaze), (0.7, 0.74, 0.062, 0.13, clay), (0.74, 0.1, 0.09, 0.22, glaze)):
        crock(x, y, r, h, m, rnd.uniform(0.02, 0.07))
    lot.pour(it, 0.9)
    flat.pour(it, 0.0)
    # cheeses: a cut wheel and two on top of each other, gone blue
    rind, mould = paint('#c9a24e', 'bone', wash=0.9, vary=0.12), paint('#5f8290', 'fur', wash=0.6, vary=0.15)

    def wheel(x, y, r, h, cut=None):
        o = lathe([(0, 0), (r * 0.95, 0), (r, h * 0.2), (r, h * 0.8), (r * 0.95, h), (0, h)], c=(x, y, z + 0.05), seg=28)
        if cut:
            kit.cut(o, plate([(0, 0), (0.4 * math.cos(cut - 0.45), 0.4 * math.sin(cut - 0.45)), (0.4 * math.cos(cut + 0.45), 0.4 * math.sin(cut + 0.45))], 0.4, at=(x, y + 0.05, z + 0.05), rot=(math.pi / 2, 0, 0)))
        return o
    it.add(kit.join([wheel(0.06, 0.42, 0.14, 0.1, 1.4), wheel(-0.2, 0.42, 0.1, 0.09), wheel(-0.19, 0.51, 0.085, 0.07)], 'cheese'), rind, 1.0)
    it.add(kit.join([splat((x, y, z + dz), r, i, 1, 0.3) for i, (x, y, dz, r) in enumerate(((0.0, 0.52, 0.02, 0.06), (0.13, 0.52, 0.06, 0.035), (-0.2, 0.58, 0.07, 0.05)))] + [ball((x, y, z + dz), r, sq=(1, 1, 0.25)) for x, y, dz, r in ((-0.05, 0.47, 0.14, 0.03), (-0.21, 0.46, 0.147, 0.028), (-0.17, 0.545, 0.13, 0.022))], 'mould'), mould, 0.4)
    # hams from the top rail
    for i, (x, L, s) in enumerate(((-0.66, 0.0, 1.0), (-0.38, 0.03, 0.85), (-0.12, -0.01, 1.05), (0.14, 0.02, 0.75))):
        y = 0.92 - L
        ham = kit.fuse([ball((0, -0.05, 0), 0.075, sq=(1, 1.15, 0.8)), limb((0, 0.0, 0), (0.01, 0.1, 0), 0.052, 0.02)], 0.01, 1)
        it.add(kit.transform(ham, rot=(0, i * 1.1, 0.08 * (i % 3 - 1)), scale=s, at=(x, y, z + 0.09)), paint(('#7a3226', '#8c4a30')[i % 2], 'skin', wash=1.0, vary=0.16, rough=0.4), 0.7)
        it.add(tube([(x, y + 0.08 * s, z + 0.09), (x, 1.08, z + 0.09)], 0.007, seg=5), cord, 0.3)
    # the loaf, hollowed by the mouse sitting next to it
    loaf = kit.fuse([limb((0.36, 0.475, z + 0.06), (0.6, 0.475, z + 0.09), 0.062, 0.066, sq=1.1)], 0.01, 1)
    kit.cut(loaf, ball((0.63, 0.49, z + 0.13), 0.058))
    for t in (0.15, 0.4, 0.65):
        p = lerp((0.36, 0.535, z + 0.06), (0.6, 0.54, z + 0.09), t)
        kit.crease(loaf, add(p, (-0.02, 0, -0.05)), add(p, (0.02, 0, 0.05)), 0.016, 0.014)
    it.add(loaf, paint('#a8703a', 'bone', wash=1.0, vary=0.15), 0.8)
    mouse = kit.fuse([ball((0.74, 0.445, z + 0.12), 0.034, sq=(1.3, 0.9, 0.9)), ball((0.7, 0.455, z + 0.13), 0.02), ball((0.708, 0.476, z + 0.12), 0.011), ball((0.708, 0.476, z + 0.142), 0.011)], 0.005, 1)
    it.add(kit.join([mouse, tube([(0.78, 0.43, z + 0.12), (0.83, 0.43, z + 0.15), (0.81, 0.425, z + 0.19)], [0.007, 0.005, 0.002], seg=5)], 'mouse'), paint('#6b625c', 'fur'), 0.7)
    # a sack slumped on the lowest shelf
    sack = kit.noise_displace(kit.fuse([ball((-0.24, 0.17, z + 0.03), 0.11, sq=(1.1, 0.85, 1)), limb((-0.24, 0.25, z + 0.03), (-0.25, 0.32, z + 0.04), 0.035, 0.05)], 0.012, 1), 0.02, 0.06, 2)
    it.add(sack, paint('#8a7550', 'cloth', wash=1.0), 0.6)
    for i, (x, dz, r) in enumerate(((0.12, 0.05, 0.055), (0.24, 0.1, 0.05), (0.2, -0.02, 0.055), (0.38, 0.06, 0.052), (0.18, 0.05, 0.05))):
        it.add(ball((x, 0.1 + r * 0.8 + (0.075 if i == 4 else 0), z + dz), r, sq=(1.05, 0.85, 1)), paint(('#a05a2a', '#7d7a35')[i % 2], 'bone', wash=0.8), 0.35)
    it.finish()


def lattice(W, H, step, y0, th=0.022, d=0.3, z=0.0):
    """Crossed boards filling a frame W wide from y0 to y0 + H: the bars, and the middles of their diamonds."""
    bars = []
    n = int((W + H) / step) + 1
    for s in (-1, 1):
        for i in range(1, n):
            c = i * step
            # the line x + y = c, or its mirror, cut to the frame
            a = (min(c, W), max(0, c - W))
            b = (max(0, c - H), min(c, H))
            L = math.hypot(a[0] - b[0], a[1] - b[1])
            if L < 0.05:
                continue
            m = ((a[0] + b[0]) / 2 - W / 2, (a[1] + b[1]) / 2)
            bars.append(box((m[0] * s, y0 + m[1], z), (L, th, d * (1 if s > 0 else 0.985)), rot=(0, 0, -s * math.pi / 4), bevel=0.004, bseg=1))
    return bars


@recipe('wine_rack')
def wine_rack():
    it = Piece('wine_rack', tris=4600, turn=(0, 0, 0.3))
    wood = paint(OLD, 'wood', wash=0.95, dirt=0.4)
    z, W, H, y0, st = -0.22, 1.68, 0.84, 0.12, 0.28
    it.add(kit.join([box((s * 0.87, 0.53, z), (0.07, 1.06, 0.36), bevel=0.012) for s in (-1, 1)] + [box((0, y0 - 0.025, z), (1.7, 0.05, 0.34), bevel=0.01), box((0, y0 + H + 0.03, z), (1.86, 0.06, 0.4), bevel=0.014)], 'frame'), wood, 1.0)
    it.add(kit.join(lattice(W, H, st, y0, d=0.28, z=z), 'bars'), wood, 1.7)
    it.add(box((0, y0 + H / 2, z - 0.15), (1.7, H, 0.02)), paint('#2a211b', 'wood'), 0.3)
    greens = [paint(c, 'gem', rough=0.4, wash=0.8, vary=0.15) for c in ('#3a4a30', '#4a3424', '#5a2430')]
    first = bottle(0.05, 0.3)
    lots, corks = Lot(), []
    rnd = random.Random(12)
    k = 0
    for j in range(6):  # diamond middles: every other point of a half-step grid
        for i in range(12):
            if (i + j) % 2 == 0:
                continue
            x, y = i * st / 2, (j + 0) * st / 2
            if not (0.05 < x < W - 0.05 and 0.06 < y < H - 0.05) or rnd.random() < 0.2:
                continue
            at = (x - W / 2, y0 + y - 0.02, z - 0.1)
            lots.put(greens[k % 3], kit.transform(kit.copy(first), rot=(math.pi / 2, 0, 0), at=at))
            corks.append(lathe([(0, 0), (0.018, 0), (0.018, 0.014), (0, 0.014)], rot=(math.pi / 2, 0, 0), c=add(at, (0, 0, 0.3)), seg=8))
            k += 1
    # broken ones below, and one rolled away
    lots.put(greens[0], kit.transform(kit.copy(first), rot=(math.pi / 2, 0.0, 0), at=(-0.62, 0.052, 0.12)))
    stump = kit.transform(kit.copy(first), rot=(0, 0, math.pi / 2 - 0.1), at=(0.36, 0.055, 0.28))
    kit.cut(stump, f.boulder((0.32, 0.06, 0.28), 0.1, seed=4))
    lots.put(greens[1], stump)
    kit.delete(first)
    for i in range(9):
        x, zz, a = 0.3 + rnd.uniform(-0.26, 0.24), 0.26 + rnd.uniform(-0.12, 0.15), rnd.uniform(0, 6)
        lots.put(greens[i % 2], plate([(-0.03, 0), (0.035, 0.008), (0.005, 0.045)], 0.007, at=(x, 0.022, zz), rot=(1.2 + rnd.uniform(-0.3, 0.3), a, 0)))
    lots.pour(it, 1.1)
    it.add(kit.join(corks, 'corks'), paint('#b0905c', 'wood'), 0.0)
    it.add(kit.join([splat((0.28, 0.0, 0.24), 0.3, 3, 0.68, 0.035), splat((0.62, 0.0, 0.34), 0.09, 6, 1, 0.07)], 'wine'), paint('#4a1230', 'gem', rough=0.16, wash=0.2), 0.7)
    it.add(kit.join([limb((0.3 + 0.015 * i, y0 + 0.02, z + 0.172), (0.3 + 0.015 * i, y, z + 0.174), 0.012, 0.007, sq=0.4, seg=6) for i, y in enumerate((0.03, 0.01, 0.05))], 'drips'), paint('#4a1230', 'gem', rough=0.2), 0.0)
    # dust and cobweb in the corner
    web = [tube([(-0.83 + 0.24 * math.sin(t) * r, 0.95 - 0.24 * math.cos(t) * r, z + 0.185) for t in (0.05, 0.4, 0.8, 1.2, 1.52)], 0.003, seg=4, samples=1) for r in (0.35, 0.65, 0.95)] + [tube([(-0.83, 0.95, z + 0.185), (-0.83 + 0.27 * math.sin(t), 0.95 - 0.27 * math.cos(t), z + 0.185)], 0.003, seg=4, samples=1) for t in (0.3, 0.8, 1.25)]
    it.add(kit.join(web, 'web'), paint('#cfcabd', 'cloth', wash=0), 0.6)
    it.finish()


@recipe('ale_cask')
def ale_cask():
    it = Piece('ale_cask', tris=3800, turn=(0, 0, 0.4))
    oak, dark = paint('#7a5230', 'wood', wash=0.95), paint(OLD, 'wood', dirt=0.4)
    c, R, x0 = 0.6, 0.5, -0.28
    # staves: a barrel whose skin steps in and out a little
    N = 22

    def skin(u, v):
        a = u * TAU
        bulge = 1 - 0.13 * (2 * v - 1) ** 2
        step = 0.012 * abs(math.sin(a * N / 2)) ** 0.35
        r = R * bulge - 0.012 + step
        return (x0 + math.cos(a) * r, c + math.sin(a) * r, -0.4 + 0.76 * v)
    it.add(sheet(skin, N * 6, 12, 0.03), oak, 2.0)
    head = f.boards((x0, c, 0.31), (0.92, 0.92, 0.03), 7, along='y', across='x', seed=8)
    it.add(keep(head, lathe([(0, 0.2), (0.428, 0.2), (0.428, 0.5), (0, 0.5)], c=(x0, c, 0), rot=(math.pi / 2, 0, 0), seg=48)), oak, 1.0)
    it.add(box((x0, 0.58, 0.335), (0.76, 0.09, 0.03), bevel=0.008), dark, 0.4)
    hoops = [ring((x0, c, zz), R * (1 - 0.13 * ((zz + 0.4) / 0.38 - 1) ** 2) + 0.006, 0.011, rot=(math.pi / 2, 0, 0), seg=48, flat=2.6) for zz in (-0.36, -0.2, 0.14, 0.31)]
    it.add(kit.join(hoops, 'hoops'), iron(), 1.4)
    # the brewer's mark, burnt in
    it.add(on_front('anvil', (x0, 0.83, 0.327), 0.1, 0.008), paint('#1f130c', 'wood', wash=0, edge=0), 0.0)
    cradle = [box((x0, 0.06, zz), (0.98, 0.12, 0.1), bevel=0.016) for zz in (-0.24, 0.2)] + [plate([(0, 0), (0.24, 0), (0.22, 0.24), (0.14, 0.12)][::1], 0.1, at=(x0 + 0.26, 0.1, zz), bevel=0.01) for zz in (-0.24, 0.2)] + [plate([(0, 0), (-0.24, 0), (-0.22, 0.24), (-0.14, 0.12)], 0.1, at=(x0 - 0.26, 0.1, zz), bevel=0.01) for zz in (-0.24, 0.2)]
    it.add(kit.join(cradle, 'cradle'), dark, 1.0)
    # the tap
    tap = [limb((x0, 0.34, 0.31), (x0, 0.34, 0.44), 0.027, 0.022, seg=10), limb((x0, 0.345, 0.42), (x0, 0.27, 0.445), 0.022, 0.018, seg=10), lathe([(0, 0.355), (0.024, 0.355), (0.018, 0.4), (0.01, 0.42), (0, 0.42)], c=(x0, 0, 0.4), seg=12), limb((x0 - 0.05, 0.43, 0.4), (x0 + 0.05, 0.43, 0.4), 0.012, 0.012, seg=8), ring((x0, 0.34, 0.335), 0.034, 0.01, rot=(math.pi / 2, 0, 0), seg=16)]
    it.add(kit.join(tap, 'tap'), brass(), 1.0)
    it.add(limb((x0, 0.262, 0.447), (x0, 0.215, 0.447), 0.006, 0.01, seg=6), paint('#c08a2a', 'gem', rough=0.1), 0.3)
    it.add(kit.join([lathe([(0, 0), (0.12, 0), (0.135, 0.05), (0.122, 0.05), (0.112, 0.014), (0, 0.014)], c=(x0, 0.125, 0.38), sq=0.62, seg=22), box((x0, 0.0625, 0.37), (0.24, 0.12, 0.17), bevel=0.012)], 'tray'), dark, 0.7)
    it.add(lathe([(0, 0.0), (0.113, 0.0), (0, 0.004)], c=(x0, 0.15, 0.38), sq=0.62, seg=20), paint('#a06a20', 'gem', rough=0.12), 0.3)
    # a keg for a table, three mugs on it
    kx = 0.6
    it.add(lathe([(0, 0), (0.17, 0), (0.205, 0.18), (0.17, 0.36), (0.155, 0.36), (0.155, 0.345), (0, 0.345)], c=(kx, 0, 0.12), seg=26), oak, 0.9)
    it.add(kit.join([ring((kx, y, 0.12), r, 0.009, seg=28, flat=2.2) for y, r in ((0.05, 0.186), (0.13, 0.203), (0.24, 0.203), (0.32, 0.186))], 'keg'), iron(), 0.8)
    bodies, bands = zip(*[mug((kx + dx, 0.345, 0.12 + dz), t, 1.35, fl) for dx, dz, t, fl in ((-0.07, 0.05, 2.6, False), (0.07, 0.04, 0.4, False), (0.02, -0.09, 1.9, False))])
    it.add(kit.join(list(bodies), 'mugs'), paint('#8a6440', 'wood'), 1.1)
    it.add(kit.join(list(bands), 'bands'), iron(), 0.0)
    it.add(kit.join([ball((kx - 0.07 + dx, 0.345 + 0.122, 0.17 + dz), 0.022, sub=2) for dx, dz in ((0, 0), (0.022, 0.012), (-0.02, 0.012), (0.0, -0.022))], 'foam'), paint('#ddd2b4', 'cloth', wash=0.4), 0.3)
    it.finish()


def mattress(c, size, seed=1, sag=0.03):
    """A lumpy straw sack, sunk in the middle."""
    o = kit.subdiv(box(c, size, bevel=min(size) * 0.32), 3)
    kit.noise_displace(o, 0.02, 0.14, seed)
    top = c[1]
    return kit.deform(o, lambda p: (p[0], p[1] - (sag * math.exp(-((p[0] - c[0]) / (size[0] * 0.3)) ** 2 - ((p[2] - c[2]) / (size[2] * 0.33)) ** 2) if p[1] > top else 0), p[2]))


@recipe('bunk_bed')
def bunk_bed():
    it = Piece('bunk_bed', tris=4000, turn=(0, 0, 0.4))
    wood, tick = paint(OLD, 'wood', dirt=0.35), paint('#a89468', 'cloth', wash=0.95, vary=0.1)
    L, D = 1.78, 0.74
    it.add(kit.join([box((sx * L / 2, 0.58, sz * D / 2), (0.075, 1.16 + 0.04 * (sx > 0), 0.075), bevel=0.012) for sx in (-1, 1) for sz in (-1, 1)], 'posts'), wood, 1.0)
    rails = []
    for y in (0.2, 0.72):
        rails += [box((0, y, sz * D / 2), (L, 0.09, 0.04), bevel=0.01) for sz in (-1, 1)] + [box((sx * L / 2, y, 0), (0.04, 0.09, D), bevel=0.01) for sx in (-1, 1)] + [box((sx * L / 2, y + 0.24, 0), (0.035, 0.09, D), bevel=0.01) for sx in (-1, 1)] + [box((0, y + 0.02, 0), (L, 0.02, D - 0.05))]
    it.add(kit.join(rails, 'rails'), wood, 1.3)
    # the ladder at the foot of the front
    it.add(kit.join([limb((0.42 + k * 0.1, 0, D / 2 + 0.1), (0.42 + k * 0.1, 0.94, D / 2 + 0.035), 0.018, 0.016, seg=7) for k in (-1, 1)] + [limb((0.31, y, D / 2 + 0.1 - 0.065 * y / 0.94), (0.53, y, D / 2 + 0.1 - 0.065 * y / 0.94), 0.014, 0.014, seg=7) for y in (0.17, 0.37, 0.57, 0.77)], 'ladder'), wood, 0.9)
    for i, y in enumerate((0.285, 0.805)):
        it.add(mattress((0, y, 0), (L - 0.1, 0.12, D - 0.07), i + 2), tick, 0.9)
        it.add(kit.noise_displace(kit.subdiv(box((-0.68, y + 0.075, 0), (0.24, 0.075, 0.44), rot=(0, 0.1 * i, 0.1), bevel=0.025), 2), 0.02, 0.09, i), paint('#b8a988', 'cloth', wash=0.9), 0.6)
    it.add(kit.join([box((x, 0.873 - 0.016 * math.exp(-(x / 0.5) ** 2), 0), (0.02, 0.006, D - 0.1)) for x in (-0.45, -0.25, -0.05, 0.15, 0.35, 0.55, 0.75)], 'stripes'), paint('#6b5a48', 'cloth'), 0.0)

    # the upper man's blanket slides down over the rail
    def rug(u, v):
        x = -0.32 + 0.62 * u + 0.05 * math.sin(v * 5)
        s = v * 0.98
        z = -0.3 + min(s, 0.67)
        y = 0.89 - max(0, s - 0.67) * (1 + 0.12 * math.sin(u * 8)) + 0.012 * math.sin(u * 21 + v * 4) - 0.018 * math.exp(-((z) / 0.2) ** 2)
        return (x, y + (0.02 if s < 0.6 else 0), z + (0.035 + 0.02 * math.sin(u * 16) if s > 0.67 else 0.06 * v))
    it.add(sheet(rug, 40, 36, 0.018), paint('#4a5a3c', 'cloth', wash=1.0, vary=0.1), 1.3)

    def rug2(u, v):  # the lower one's, thrown back in a heap
        return (0.2 + 0.62 * u + 0.03 * math.sin(v * 9), 0.36 + 0.05 * math.exp(-((u - 0.12) / 0.12) ** 2) + 0.012 * math.sin(v * 13 + u * 6), -0.32 + 0.62 * v + 0.03 * math.sin(u * 9))
    it.add(kit.noise_displace(sheet(rug2, 30, 26, 0.02), 0.02, 0.07, 4), paint('#6a3a2c', 'cloth', wash=1.0, vary=0.1), 0.9)

    def tuft(rnd):
        return (rnd.uniform(-0.8, 0.8), rnd.choice((0.29, 0.81)) + rnd.uniform(-0.03, 0.02), D / 2 - 0.02), (rnd.uniform(-1, 1), rnd.uniform(-0.9, 0.3), 0.9)
    it.add(straws(22, tuft, 3, 0.09), paint('#c0a052', 'cloth'), 0.9)
    for x, a in ((-0.52, 0.1), (-0.38, -0.25)):
        it.add(boot((x, 0, 0.3), a), paint('#4a2f20', 'leather', wash=1.0), 0.8)
    it.finish()


def boot(at, turn=0.0, lie=False, s=1.0):
    """An empty boot, its toe to the front."""
    b = kit.fuse([limb((0, 0.035, 0.0), (0, 0.032, 0.09), 0.036, 0.034, sq=0.95), limb((0, 0.05, -0.01), (0, 0.16, -0.02), 0.036, 0.043)], 0.007, 1)
    kit.cut(b, limb((0, 0.13, -0.02), (0, 0.24, -0.025), 0.031, 0.036))
    if lie:
        kit.transform(b, rot=(0, 0, math.pi / 2 - 0.1), at=(0.06, 0.04, 0))
    return kit.transform(b, rot=(0, turn, 0), scale=s, at=at)


@recipe('canopy_bed')
def canopy_bed():
    it = Piece('canopy_bed', tris=5000, turn=(0, 0, 0.45))
    wood, velvet = paint(BLACKWOOD, 'wood', edge=0.8), paint('#6a1c2c', 'cloth', wash=1.0, vary=0.14)
    W, D, z0 = 1.6, 1.66, -0.06
    X, Z = W / 2, D / 2
    H = 1.4
    posts = []
    for sx in (-1, 1):
        for sz in (-1, 1):
            posts.append(lathe([(0, 0), (0.06, 0), (0.06, 0.34), (0.035, 0.37), (0.05, 0.45), (0.03, 0.55), (0.034, 0.8), (0.026, 1.15), (0.042, 1.22), (0.03, 1.28), (0.04, H), (0, H)], c=(sx * X, 0, z0 + sz * Z), seg=12))
    it.add(kit.join(posts, 'posts'), wood, 1.2)
    it.add(kit.join([box((0, 0.24, z0 + sz * Z), (W, 0.16, 0.06), bevel=0.014) for sz in (-1, 1)] + [box((sx * X, 0.24, z0), (0.06, 0.16, D), bevel=0.014) for sx in (-1, 1)] + [box((0, 0.24, z0), (W, 0.03, D))], 'rails'), wood, 0.9)
    head = plate([(-X, 0.3), (X, 0.3), (X, 0.72), (0.5, 0.78), (0.3, 0.95), (0, 1.02), (-0.3, 0.95), (-0.5, 0.78), (-X, 0.72)], 0.05, at=(0, 0, z0 - Z), bevel=0.012)
    it.add(head, wood, 0.8)
    it.add(on_front('sun', (0, 0.78, z0 - Z + 0.03), 0.15, 0.011), gilt(), 0.0)
    # the canopy frame: one rail has come down at a corner
    it.add(kit.join([box((0, H - 0.02, z0 - Z), (W + 0.08, 0.06, 0.06), bevel=0.012), box((-X, H - 0.02, z0), (0.06, 0.06, D), bevel=0.012), box((X, H - 0.02, z0), (0.06, 0.06, D), bevel=0.012)], 'tester'), wood, 0.8)
    it.add(limb((-X, H - 0.02, z0 + Z), (X - 0.02, 0.9, z0 + Z - 0.01), 0.03, 0.03, seg=8), wood, 0.5)
    it.add(mattress((0, 0.4, z0), (W - 0.1, 0.2, D - 0.1), 5, 0.11), paint('#a39472', 'cloth', wash=1.0, vary=0.12), 1.1)

    def quilt(u, v):
        x, zz = (u - 0.5) * (W - 0.02), z0 - 0.28 + (Z + 0.24) * v
        sink = 0.11 * math.exp(-(x / 0.46) ** 2 - ((zz - z0) / 0.5) ** 2)
        hang = max(0, abs(x) - (X - 0.07))
        return (x + 0.02 * math.sin(v * 9), 0.52 - sink - hang * 2.2 - 0.5 * max(0, v - 0.9) + 0.012 * math.sin(u * 24 + v * 9) + 0.03 * math.exp(-(v / 0.06) ** 2), zz + 0.05 * math.sin(u * 7) * (1 - v))
    it.add(sheet(quilt, 44, 36, 0.02), paint('#4b2f4a', 'cloth', wash=1.0, vary=0.12), 1.2)
    for x, a in ((-0.36, 0.08), (0.36, -0.2)):
        it.add(kit.noise_displace(kit.subdiv(box((x, 0.545, z0 - 0.57), (0.52, 0.12, 0.3), rot=(-0.25, a, 0), bevel=0.04), 2), 0.03, 0.12, int(x * 9) + 5), paint('#c2b595', 'cloth', wash=0.95), 0.6)
    # curtains bunched at the posts, in tatters; what is left of the roof sags between the rails
    hang = [cloth((-X, H - 0.03, z0 + Z - 0.02), (-X + 0.5, H - 0.13, z0 + Z - 0.02), 1.1, 5, 0.035, 0.14, 2, gather=0.62), cloth((-X, H - 0.03, z0 - Z + 0.05), (-X, H - 0.03, z0 - Z + 0.62), 1.05, 5, 0.035, 0.2, 5, gather=0.5), cloth((X, H - 0.03, z0 - Z + 0.05), (X, H - 0.03, z0 - Z + 0.8), 0.95, 6, 0.035, 0.24, 9, gather=0.45), cloth((X, H - 0.03, z0 + 0.25), (X, H - 0.03, z0 + Z - 0.1), 0.42, 4, 0.03, 0.4, 12)]

    def roof(u, v):
        return ((u - 0.5) * W, H - 0.0 - 0.2 * math.sin(u * math.pi) * math.sin(min(1, v * 0.8 + 0.1) * math.pi) ** 0.8, z0 - Z + (0.95 + 0.14 * math.sin(u * 13) + 0.08 * math.sin(u * 31)) * v)
    hang.append(sheet(roof, 40, 16, 0.01))
    it.add(kit.join(hang[:4], 'curtains'), velvet, 2.2)
    it.add(hang[4], velvet, 0.8)
    it.finish()


@recipe('bedroll_camp')
def bedroll_camp():
    it = Piece('bedroll_camp', tris=4600, turn=(0, 0, 0.35))
    rock = paint(STONE, 'stone', wash=0.95)
    it.add(kit.join([f.boulder((math.cos(a) * 0.23, 0.035, math.sin(a) * 0.23), 0.062 + 0.012 * math.sin(i * 5), seed=i + 2, n=12) for i, a in enumerate([j / 10 * TAU for j in range(10)])], 'ring'), rock, 1.3)
    it.add(kit.noise_displace(ball((0, 0, 0), 0.21, sq=(1, 0.14, 1), sub=4), 0.02, 0.05, 3), paint('#4a4543', 'stone', wash=1.0), 0.6)
    it.add(kit.join([f.log((math.cos(a) * 0.17, 0.04, math.sin(a) * 0.17), (-math.cos(a + 0.3) * 0.05, 0.085 + 0.02 * i, -math.sin(a + 0.3) * 0.05), 0.028, i) for i, a in enumerate((0.3, 2.2, 4.0))], 'logs'), paint('#241d1a', 'wood', wash=1.0, edge=0.9), 0.8)
    colors = ('#5a4a34', '#4a5a3c', '#6a3a2c')
    for i, (a, half) in enumerate(((2.45, False), (0.55, False), (4.75, True))):
        x, z = math.cos(a), math.sin(a)
        L = 0.4 if half else 0.68
        out = []

        def pad(u, v):
            return ((u - 0.5) * 0.36 + 0.012 * math.sin(v * 11), 0.028 + 0.012 * math.sin(u * 5 + v * 9), v * L)
        out.append((paint('#a89468', 'cloth', wash=1.0, vary=0.12), sheet(pad, 14, 20, 0.036), 0.8))
        if half:  # packed up: the rest is rolled
            roll = kit.join([limb((-0.17, 0.075, L + 0.04), (0.17, 0.075, L + 0.04), 0.075, 0.072, seg=16)] + [ring((k * 0.17, 0.075, L + 0.04), r, 0.007, rot=(0, 0, math.pi / 2), seg=18, rseg=5) for k in (-1, 1) for r in (0.02, 0.045)], 'roll')
            out.append((paint(colors[i], 'cloth', wash=1.0), roll, 0.8))
            out.append((paint('#3a2418', 'leather'), kit.join([ring((k * 0.1, 0.075, L + 0.04), 0.077, 0.008, rot=(0, 0, math.pi / 2), seg=20, flat=1.6) for k in (-1, 1)], 'straps'), 0.4))
        else:
            fold = 0.24 if i == 0 else 0.02

            def rug(u, v):
                q = v * (L - 0.16)
                zz = 0.17 + q
                lift = 0.05 + 0.03 * math.sin(u * math.pi) + 0.012 * math.sin(u * 13 + v * 8)
                tx = (u - 0.5) * 0.42
                if i == 0 and u > 0.45:  # thrown back by a man who got up
                    t = (u - 0.45) / 0.55
                    tx = -0.021 + 0.12 * math.sin(t * math.pi) - 0.1 * t
                    lift += 0.075 * math.sin(t * math.pi * 0.55)
                return (tx + 0.02 * math.sin(v * 7), lift, zz + 0.02 * math.sin(u * 9))
            out.append((paint(colors[i], 'cloth', wash=1.0, vary=0.12), kit.noise_displace(sheet(rug, 28, 22, 0.018), 0.014, 0.07, i), 1.2))
            out.append((paint('#b8a988', 'cloth', wash=0.9), kit.noise_displace(kit.subdiv(box((0, 0.075, 0.075), (0.27, 0.07, 0.14), bevel=0.025), 2), 0.016, 0.07, i), 0.6))
        for m, o, d in out:
            # the pillow end lies away from the fire
            kit.transform(o, rot=(0, math.atan2(-x, -z), 0), at=(x * (0.9 if not half else 0.86), 0, z * (0.92 if not half else 0.86)))
            it.add(o, m, d)
    # the kettle, on its side by the fire
    k_ = [lathe([(0, 0), (0.07, 0), (0.095, 0.04), (0.085, 0.09), (0.045, 0.12), (0.045, 0.13), (0, 0.145)], seg=20), limb((0.08, 0.06, 0), (0.15, 0.12, 0), 0.018, 0.012, seg=8), tube([(0, 0.11, -0.05), (0, 0.2, -0.045), (0, 0.22, 0), (0, 0.2, 0.045), (0, 0.11, 0.05)], 0.007, seg=6)]
    it.add(kit.transform(kit.transform(kit.join(k_, 'kettle'), rot=(0, 0.6, 0)), rot=(0.0, 0, -0.32), at=(0.27, 0.075, -0.2)), paint('copper', 'metal', rough=0.45, wash=1.0), 1.0)
    # a pack left open, what was in it pulled out
    canvas, hide = paint('#6d5a3a', 'cloth', wash=1.0), paint('#4a2f20', 'leather', wash=1.0)
    pack = kit.fuse([box((0, 0.13, 0), (0.27, 0.25, 0.17), bevel=0.05), box((0, 0.08, 0.1), (0.17, 0.12, 0.05), bevel=0.02)], 0.012, 2)
    kit.cut(pack, ball((0, 0.27, 0), 0.105, sq=(1.05, 0.8, 0.62)))
    flap = sheet(lambda u, v: ((u - 0.5) * 0.25, 0.25 + 0.05 * math.sin(v * 3) - 0.13 * v * v, -0.08 - 0.13 * v), 10, 10, 0.014)
    strap = kit.join([tube([(s * 0.08, 0.24, -0.09), (s * 0.1, 0.16, -0.16), (s * 0.1, 0.04, -0.1)], 0.01, sq=0.5, seg=6) for s in (-1, 1)] + [ball((0.0, 0.06, 0.13), 0.014)], 'straps')
    for o, m, d in ((kit.noise_displace(pack, 0.01, 0.08, 2), canvas, 1.0), (flap, canvas, 0.5), (strap, hide, 0.5)):
        it.add(kit.transform(o, rot=(0, -0.5, 0), at=(0.66, 0, 0.3)), m, d)
    it.add(limb((0.6, 0.24, 0.3), (0.7, 0.33, 0.28), 0.02, 0.018, seg=8), paint('#c9b78e', 'cloth'), 0.4)
    it.add(kit.noise_displace(sheet(lambda u, v: (0.36 + 0.24 * u, 0.02 + 0.03 * math.sin(u * 6 + v * 4) ** 2, 0.4 + 0.2 * v + 0.04 * math.sin(u * 6)), 14, 10, 0.012), 0.01, 0.05, 6), paint('#8c7f68', 'cloth', wash=1.0), 0.6)
    it.add(boot((-0.16, 0, 0.42), 0.4), hide, 0.6)
    it.add(boot((-0.02, 0, 0.46), 1.2, True), hide, 0.6)
    it.finish()


@recipe('wardrobe')
def wardrobe():
    it = Piece('wardrobe', tris=3800, turn=(0, 0, 0.42))
    wood = paint('#5a3a24', 'wood', wash=0.95, edge=0.75)
    dark = paint('#1c1410', 'wood', wash=0.5, edge=0.2)
    W, H, D, z = 0.84, 1.2, 0.42, -0.18
    zf = z + D / 2
    it.add(kit.join([box((s * W / 2, H / 2 + 0.03, z), (0.05, H - 0.1, D), bevel=0.01) for s in (-1, 1)] + [box((0, 0.1, z), (W, 0.09, D), bevel=0.012), box((0, H - 0.02, z), (W + 0.06, 0.06, D + 0.04), bevel=0.014)], 'case'), wood, 1.0)
    it.add(plate([(-0.46, 0), (0.46, 0), (0.44, 0.05), (0.26, 0.07), (0.14, 0.14), (0, 0.17), (-0.14, 0.14), (-0.26, 0.07), (-0.44, 0.05)], 0.05, at=(0, H + 0.01, zf), bevel=0.01), wood, 0.7)
    it.add(on_front('sun', (0, H + 0.085, zf + 0.027), 0.055, 0.007), gilt(), 0.0)
    it.add(box((0, H / 2 + 0.03, z - D / 2 + 0.015), (W, H - 0.1, 0.025)), dark, 0.5)
    it.add(kit.join([ball((s * 0.37, 0.03, z + k * 0.16), 0.052, sq=(1, 0.8, 1), sub=2) for s in (-1, 1) for k in (-1, 1)], 'feet'), wood, 0.5)

    def door(sign):
        """A leaf hinged at x = 0, reaching to +x: a carved vine climbs its panel."""
        w, h = W / 2 - 0.01, H - 0.24
        out = [(box((w / 2, h / 2, 0), (w, h, 0.035), bevel=0.006), wood, 0.7)]
        out.append((kit.join([box((w / 2, y, 0.02), (w * 0.86, 0.045, 0.022), bevel=0.007) for y in (0.05, h * 0.42, h - 0.05)] + [box((x, h / 2, 0.02), (0.045, h * 0.94, 0.022), bevel=0.007) for x in (0.045, w - 0.045)], 'frame'), wood, 0.9))
        vine = [tube([(w / 2 + 0.05 * math.sin(t * 7), h * (0.5 + 0.42 * t), 0.022) for t in [i / 10 for i in range(11)]], 0.008, seg=6, samples=2)]
        vine += [kit.transform(ball((0, 0, 0), 0.034, sq=(1.3, 0.55, 0.3), sub=2), rot=(0, 0, s * 0.6), at=(w / 2 + 0.05 * math.sin(t * 7) + s * 0.045, h * (0.5 + 0.42 * t), 0.022)) for t, s in ((0.12, 1), (0.3, -1), (0.48, 1), (0.66, -1), (0.84, 1))]
        vine.append(kit.transform(ball((0, 0, 0), 0.07, sq=(0.75, 1.3, 0.22)), at=(w / 2, h * 0.225, 0.02)))
        out.append((kit.join(vine, 'vine'), paint('#7a5434', 'wood', wash=1.0, edge=0.9), 0.7))
        out.append((kit.join([ball((w - 0.035, h * 0.45, 0.045), 0.02, sub=2)], 'knob'), brass(), 0.4))
        return out
    for o, m, d in door(1):
        it.add(kit.transform(o, at=(-W / 2 + 0.01, 0.15, zf)), m, d)
    for o, m, d in door(-1):  # the right one hangs open and a little low
        kit.deform(o, lambda p: (-p[0], p[1], p[2]))
        bm_flip(o)
        it.add(kit.transform(o, rot=(0, 1.75, -0.02), at=(W / 2 - 0.0, 0.145, zf + 0.01)), m, d)
    it.add(limb((-0.39, 1.06, z), (0.39, 1.06, z), 0.013, 0.013, seg=8), iron(), 0.4)
    # cloaks inside, one with a fur collar, one slipping off its peg
    for i, (x, c, L, tw) in enumerate(((0.05, '#6a1c2c', 0.72, 0.2), (0.17, '#3a5046', 0.8, -0.3), (0.29, '#7a6238', 0.66, 0.1))):
        def cloak(u, v):
            a = u * TAU
            r = kit.curve([(0, 0.018), (0.1, 0.05), (0.2, 0.062), (1, 0.085)], v) * (1 + 0.22 * v * math.sin(a * 5 + i + v * 2))
            return (x + math.cos(a) * r * 0.75, 1.03 - L * v * (1 + 0.04 * math.sin(a * 3)), z + 0.03 + math.sin(a) * r * 1.9)
        it.add(sheet(cloak, 36, 14, 0.008), paint(c, 'cloth', wash=1.0, vary=0.1), 1.0)
        it.add(tube([(x, 1.02, z + 0.03), (x, 1.06, z + 0.03)], 0.007, seg=5), iron(), 0.2)
    it.add(ring((0.05, 0.97, z + 0.03), 0.045, 0.03, sq=1.9, seg=18), paint('#b8a78a', 'fur', wash=1.0), 0.6)
    it.add(boot((0.18, 0.145, z + 0.1), 0.3, s=0.9), paint('#4a2f20', 'leather'), 0.5)
    it.add(kit.join([box((-0.05, H + 0.05, z - 0.02), (0.3, 0.09, 0.2), rot=(0, 0.2, 0), bevel=0.02)], 'hatbox'), paint('#5c5348', 'leather', wash=1.0), 0.4)
    fit(it, 0.94, -0.042, -0.02)
    it.finish()


def bm_flip(o):
    """Turns the faces of a mirrored shape right side out."""
    o.data.flip_normals()
    return o


@recipe('linen_chest')
def linen_chest():
    it = Piece('linen_chest', tris=2600)
    wood, light = paint('#6a5038', 'wood', dirt=0.4, wash=0.95), paint('#86694a', 'wood', wash=0.95)
    W, D = 0.86, 0.46
    it.add(box((0, 0.19, 0), (W, 0.28, D), bevel=0.012), light, 0.7)
    it.add(kit.join([box((sx * W / 2, 0.17, sz * D / 2), (0.075, 0.34, 0.075), bevel=0.012) for sx in (-1, 1) for sz in (-1, 1)] + [box((0, y, sz * D / 2), (W, 0.055, 0.045), bevel=0.01) for y in (0.075, 0.305) for sz in (-1, 1)] + [box((x, 0.19, D / 2), (0.05, 0.2, 0.04), bevel=0.01) for x in (-0.14, 0.14)] + [box((sx * W / 2, y, 0), (0.045, 0.055, D), bevel=0.01) for y in (0.075, 0.305) for sx in (-1, 1)], 'frame'), wood, 1.2)
    # a plain flower on each panel, worn by heels
    it.add(kit.join([kit.transform(ball((0, 0.042, 0), 0.032, sq=(0.5, 1, 0.3), sub=2), rot=(0, 0, a), at=(x, 0.19, D / 2 + 0.002)) for x in (-0.28, 0, 0.28) for a in [i / 6 * TAU for i in range(6)]] + [ball((x, 0.19, D / 2 + 0.004), 0.014, sub=2) for x in (-0.28, 0, 0.28)], 'flowers'), wood, 0.0)
    lid = kit.subdiv(f.boards((0, 0.365, 0), (W + 0.09, 0.045, D + 0.08), 3, seed=3, gap=0.004), 1)
    kit.deform(lid, lambda p: (p[0], p[1] - 0.012 * math.exp(-(p[0] / 0.25) ** 2) * (p[1] > 0.365), p[2]))
    it.add(lid, wood, 1.0)
    # a sheet's corner caught under the lid
    it.add(sheet(lambda u, v: (0.2 + 0.2 * u * (1 - 0.4 * v), 0.35 - 0.13 * v * (1 - abs(u - 0.4)), D / 2 + 0.035 + 0.012 * math.sin(u * 9)), 14, 8, 0.01), paint('#c9bfa6', 'cloth', wash=0.9), 0.5)
    # folded blankets: each a stack of rounded folds
    y = 0.39

    def folded(c, w, d, n, t, turn, seed):
        out = []
        for i in range(n):
            o = kit.subdiv(box((0.006 * math.sin(i * 3 + seed), t * (i + 0.5), 0.004 * i), (w, t * 0.96, d), bevel=t * 0.4), 1)
            out.append(kit.noise_displace(o, 0.008, 0.09, seed + i))
        return kit.transform(kit.join(out, 'folded'), rot=(0, turn, 0), at=c)
    it.add(folded((-0.14, y - 0.004, -0.02), 0.44, 0.34, 3, 0.038, 0.1, 1), paint('#7a3a30', 'cloth', wash=1.0, vary=0.1), 1.2)
    it.add(kit.join([box((-0.14 + dx, y + 0.06, 0.153 - dx * 0.1), (0.03, 0.12, 0.012), rot=(0, 0.1, 0)) for dx in (-0.12, 0.12)], 'stripe'), paint('#c9a45a', 'cloth'), 0.0)
    it.add(folded((-0.12, y + 0.108, -0.01), 0.36, 0.28, 2, 0.03, -0.12, 6), paint('#b9ad92', 'cloth', wash=1.0), 0.9)
    # mending left on the seat: a ball of wool, needles
    it.add(kit.join([ball((0.28, y + 0.055, 0.06), 0.058, sub=3)] + [ring((0.28, y + 0.055, 0.06), 0.056, 0.006, rot=(a, b, 0), seg=20, rseg=5) for a, b in ((0.4, 0), (1.2, 0.5), (0.9, 2.0), (2.0, 1.0), (1.5, 2.6))], 'wool'), paint('#4a6a72', 'cloth', wash=1.0), 0.8)
    it.add(kit.join([limb((0.22, y + 0.07, 0.12), (0.36, y + 0.11, 0.0), 0.005, 0.004, seg=5, rings=2), limb((0.34, y + 0.06, 0.14), (0.22, y + 0.12, -0.0), 0.005, 0.004, seg=5, rings=2)], 'needles'), paint(BONE, 'bone'), 0.4)
    it.add(tube([(0.3, y + 0.01, 0.1), (0.36, y + 0.005, 0.2), (0.42, y + 0.004, 0.24), (0.45, y - 0.06, 0.262), (0.43, 0.2, 0.28), (0.4, 0.1, 0.285), (0.36, 0.01, 0.33), (0.25, 0.008, 0.38)], 0.006, seg=5), paint('#4a6a72', 'cloth'), 0.6)
    it.finish()


@recipe('mirror_stand')
def mirror_stand():
    it = Piece('mirror_stand', tris=3400, turn=(0, 0, 0.35))
    gold_, wood = gilt(), paint(BLACKWOOD, 'wood', edge=0.8)
    c = 0.72
    A, B = 0.27, 0.47
    for s in (-1, 1):  # the posts it hangs between
        it.add(kit.join([lathe([(0, 0.05), (0.035, 0.05), (0.022, 0.12), (0.032, 0.22), (0.02, 0.32), (0.026, 0.6), (0.036, 0.72), (0.02, 0.78), (0.016, 0.9), (0.032, 0.94), (0.022, 0.98), (0, 1.02)], c=(s * 0.38, 0, 0), seg=12), tube([(s * 0.38, 0.09, 0), (s * 0.4, 0.07, 0.16), (s * 0.41, 0.02, 0.27), (s * 0.41, 0.03, 0.31)], [0.03, 0.026, 0.02, 0.024], seg=8), tube([(s * 0.38, 0.09, 0), (s * 0.4, 0.07, -0.16), (s * 0.41, 0.02, -0.27), (s * 0.41, 0.03, -0.31)], [0.03, 0.026, 0.02, 0.024], seg=8)], 'post'), wood, 1.0)
    it.add(kit.join([limb((-0.38, 0.13, 0), (0.38, 0.13, 0), 0.02, 0.02, seg=8), ball((0, 0.13, 0), 0.036)], 'stretcher'), wood, 0.5)
    m = 'glass'
    it.pivot(m, (0, c, 0))
    before = len(it.parts)
    glass = lathe([(0, 0.01), (0.9, 0.008), (0.98, -0.004), (0.98, -0.02), (0, -0.02)], rot=(math.pi / 2, 0, 0), seg=56)
    kit.transform(glass, scale=(A, B, 1), at=(0, c, 0.0))
    it.add(glass, paint('#8ea3a6', 'metal', rough=0.2, metal=0.85, wash=0.5, vary=0.2, grain=0.3), 0.8, move=m)
    # tarnish creeping in from the rim, and one crack
    rnd = random.Random(4)
    spots = []
    for i in range(17):
        a = i / 17 * TAU + rnd.uniform(-0.1, 0.1)
        k = rnd.uniform(0.74, 0.96)
        spots.append(splat((0, 0, 0), rnd.uniform(0.025, 0.06), i, rnd.uniform(0.5, 1.6), 0.05))
        kit.transform(spots[-1], rot=(math.pi / 2, 0, 0), at=(math.cos(a) * A * k, c + math.sin(a) * B * k, 0.01))
    it.add(kit.join(spots, 'tarnish'), paint('#5d6a66', 'metal', rough=0.6, metal=0.5, wash=0, edge=0, vary=0.2), 0.0, move=m)
    it.add(kit.join([tube([(0.2, c - 0.28, 0.012), (0.1, c - 0.13, 0.012), (0.03, c - 0.1, 0.012), (-0.06, c + 0.05, 0.012)], 0.0035, seg=4, samples=1), tube([(0.1, c - 0.13, 0.012), (0.12, c + 0.02, 0.012)], 0.003, seg=4, samples=1)], 'crack'), paint('#1a1c1c', 'cloth', wash=0, edge=0), 0.0, move=m)
    n = 48
    oval = lambda k, z=0.0: [(math.cos(i / n * TAU) * A * k, c + math.sin(i / n * TAU) * B * (1 + (k - 1) * A / B), z) for i in range(n + 1)]
    it.add(kit.join([tube(oval(1.06), 0.03, seg=9, samples=1), tube(oval(1.0, 0.02), 0.01, seg=6, samples=1), tube(oval(1.17, 0.0), 0.012, seg=6, samples=1)], 'frame'), gold_, 1.9, move=m)
    leaves = []
    for i in range(22):  # leaves lie round the frame; three are gone
        if i in (4, 5, 13):
            continue
        a = i / 22 * TAU
        o = ball((0, 0, 0), 0.036, sq=(0.55, 1.15, 0.4), sub=2)
        kit.transform(o, rot=(0, 0, a - math.pi / 2 + 0.6), at=(math.cos(a) * A * 1.08, c + math.sin(a) * B * 1.045, 0.024))
        leaves.append(o)
    leaves += [kit.transform(ball((0, 0, 0), 0.06, sq=(0.45, 1.2, 0.35), sub=2), rot=(0, 0, a), at=(-math.sin(a) * 0.075, c + B * 1.06 + 0.02 + 0.055 * math.cos(a), 0.015)) for a in (-1.15, -0.6, 0, 0.6, 1.15)]
    it.add(kit.join(leaves, 'leaves'), gold_, 1.5, move=m)
    it.add(plate([(math.cos(a) * A * 1.02, math.sin(a) * B * 1.02) for a in [i / 36 * TAU for i in range(36)]], 0.02, at=(0, c, -0.022)), wood, 0.6, move=m)
    it.add(kit.join([ball((s * 0.345, c, 0), 0.03) for s in (-1, 1)], 'pins'), brass(), 0.5)
    for p in it.parts[before:-1]:  # it hangs tipped back a little
        kit.transform(p[0], rot=(-0.12, 0, 0.0), pivot=(0, c, 0))
    # a veil that slid off it
    it.add(kit.noise_displace(sheet(lambda u, v: (0.36 - 0.2 * v + 0.12 * u * v, max(0.012, 0.94 - 1.0 * v + 0.05 * math.sin(u * 7)), 0.03 + 0.07 * math.sin(u * 9 + v * 2) * (0.3 + v) + 0.3 * max(0, v - 0.6) * (u + 0.4)), 20, 28, 0.009), 0.01, 0.06, 3), paint('#4f4a58', 'cloth', wash=1.0, vary=0.1), 1.0)
    it.finish()


@recipe('loom')
def loom():
    it = Piece('loom', tris=3800, turn=(0, 0, 0.35))
    wood = paint('#6f5136', 'wood', wash=0.95, dirt=0.3)
    it.add(kit.join([box((s * 0.4, 0.58, -0.05), (0.065, 1.16, 0.075), rot=(0, 0, 0), bevel=0.012) for s in (-1, 1)] + [box((s * 0.4, 0.035, 0.02), (0.085, 0.07, 0.62), bevel=0.016) for s in (-1, 1)] + [limb((s * 0.4, 0.07, 0.24), (s * 0.4, 0.42, -0.02), 0.02, 0.02, seg=7) for s in (-1, 1)] + [box((0, 0.1, -0.05), (0.8, 0.05, 0.05), bevel=0.01)], 'frame'), wood, 1.0)
    it.add(kit.join([limb((-0.45, 1.08, 0.0), (0.45, 1.08, 0.0), 0.035, 0.035, seg=12), limb((-0.45, 0.28, 0.0), (0.45, 0.28, 0.0), 0.04, 0.04, seg=12)] + [limb((0.46, y - math.sin(a) * 0.08, math.cos(a) * -0.08), (0.46, y + math.sin(a) * 0.08, math.cos(a) * 0.08), 0.01, 0.01, seg=6) for y in (1.08, 0.28) for a in (0.4, 0.4 + math.pi / 2)] + [limb((-0.43, 0.78, 0.075), (0.43, 0.775, 0.075), 0.013, 0.013, seg=7)], 'rollers'), wood, 1.1)
    # the warp: some threads have parted
    warp = []
    rnd = random.Random(6)
    for i in range(27):
        x = -0.325 + i * 0.025
        if i in (17, 18, 22):
            warp.append(tube([(x, 1.06, 0.036), (x + 0.01, 0.98 - rnd.uniform(0, 0.1), 0.05), (x + 0.03, 0.9 - rnd.uniform(0, 0.12), 0.055)], 0.0036, seg=4, samples=2))
            continue
        warp.append(tube([(x, 1.07, 0.036), (x, 0.66, 0.042 + 0.03 * (i % 2))], 0.0036, seg=4, samples=1))
    it.add(kit.join(warp, 'warp'), paint('#c9b88f', 'cloth', wash=0.6), 1.2)
    # the cloth so far: a red field, a sun half risen
    W, y0 = 0.68, 0.28

    def web(u, v):
        top = 0.42 + 0.018 * math.sin(u * 19) + (0.05 if u > 0.75 else 0)
        return ((u - 0.5) * W * (1 - 0.03 * math.sin(v * 3)), y0 + top * v, 0.046 + 0.006 * math.sin(u * 8 + v * 3))
    field = sheet(web, 60, 36, 0.012)
    for i, (x, y, r) in enumerate(((0.2, 0.52, 0.055), (0.27, 0.42, 0.028), (-0.24, 0.62, 0.035), (-0.29, 0.4, 0.024), (0.08, 0.62, 0.02))):
        kit.cut(field, kit.transform(f.boulder((0, 0, 0), r, seed=i + 2, n=14), at=(x, y, 0.046)))
    it.add(field, paint('#7a2430', 'cloth', wash=0.8, vary=0.1), 1.6)
    z = 0.054
    gold_, blue = paint('#c99a3e', 'cloth', wash=0.6), paint('#2f4a6a', 'cloth', wash=0.6)
    it.add(kit.join([box((0, 0.355, z), (W * 0.97, 0.022, 0.006)), lathe([(0, 0), (0.09, 0), (0.09, 0.006), (0, 0.006)], rot=(math.pi / 2, 0, 0), c=(-0.03, 0.56, z - 0.002), seg=24)] + [box((-0.03 + math.cos(a) * 0.15, 0.56 + math.sin(a) * 0.15, z), (0.07, 0.016, 0.006), rot=(0, 0, a)) for a in [i / 12 * TAU for i in range(12)] if math.sin(a) < 0.75], 'sun'), gold_, 0.0)
    it.add(kit.join([box((-0.3 + i * 0.1, 0.39, z), (0.05, 0.05, 0.006), rot=(0, 0, 0.785)) for i in range(7)] + [box((s * 0.315, 0.52, z), (0.02, 0.3, 0.006)) for s in (-1, 1)], 'border'), blue, 0.0)
    # wool in a basket, the shuttle left in the shed
    it.add(kit.transform(ball((0, 0, 0), 0.09, sq=(1, 0.22, 0.24)), rot=(0, 0, 0.1), at=(0.13, 0.73, 0.075)), paint(OAK, 'wood'), 0.5)
    it.add(lathe([(0, 0), (0.09, 0), (0.12, 0.09), (0.125, 0.1), (0.11, 0.1), (0.08, 0.02), (0, 0.02)], c=(-0.16, 0, 0.26), seg=20), paint('#8a6f42', 'wood', wash=1.0), 0.8)
    for x, zz, r, c in ((-0.2, 0.25, 0.05, '#7a2430'), (-0.12, 0.23, 0.045, '#2f4a6a'), (-0.15, 0.31, 0.046, '#c99a3e'), (0.18, 0.3, 0.045, '#7a2430')):
        it.add(ball((x, 0.1 if x < 0 else 0.045, zz), r, sub=3), paint(c, 'cloth', wash=1.0), 0.5)
    it.add(tube([(0.18, 0.01, 0.33), (0.1, 0.006, 0.4), (0.0, 0.006, 0.36), (0.02, 0.006, 0.42)], 0.005, seg=5), paint('#7a2430', 'cloth'), 0.3)
    it.finish()


@recipe('harpsichord')
def harpsichord():
    it = Piece('harpsichord', tris=5000, turn=(0, 0, 0.38))
    case, inner = paint('#3f2a22', 'wood', edge=0.8), paint('#a8803f', 'wood', wash=1.0, vary=0.14)
    gold_ = gilt()
    # the plan: keys at the left end, the tail to the right, the bent side to the room
    plan = [(-0.62, -0.43), (0.86, -0.43), (0.9, -0.38), (0.89, -0.25), (0.8, -0.2), (0.58, -0.12), (0.34, 0.02), (0.14, 0.18), (-0.06, 0.3), (-0.3, 0.36), (-0.62, 0.38)]
    flat = (math.pi / 2, 0, 0)
    y0, h = 0.4, 0.2
    body = plate(plan, h, at=(0, y0 + h / 2, 0), rot=flat)
    c = (0.0, -0.08)
    inset = [(c[0] + (x - c[0]) * 0.94, c[1] + (z - c[1]) * 0.9) for x, z in plan]
    kit.cut(body, plate(inset, h, at=(0, y0 + h * 0.5 + 0.075, 0), rot=flat))
    kit.bevel(body, 0.006, 1)
    it.add(body, case, 1.4)
    it.add(plate([(x * 0.99, z * 0.99) for x, z in inset], 0.01, at=(0, y0 + 0.095, 0), rot=flat), inner, 0.6)
    it.add(tube([(x * 1.005, y0 + 0.03, z * 1.01) for x, z in plan[3:]], 0.008, seg=6, samples=3), gold_, 0.6)
    # the rose, the bridge, the wrest plank with its pins
    it.add(kit.join([ring((0.12, y0 + 0.104, -0.12), 0.055, 0.007, seg=22), ring((0.12, y0 + 0.104, -0.12), 0.028, 0.005, seg=16)], 'rose'), gold_, 0.0)
    it.add(tube([(-0.1, y0 + 0.11, 0.27), (0.16, y0 + 0.11, 0.08), (0.46, y0 + 0.11, -0.14), (0.7, y0 + 0.11, -0.32)], 0.012, seg=6), case, 0.4)
    it.add(box((-0.5, y0 + 0.13, -0.02), (0.13, 0.05, 0.7), bevel=0.006), case, 0.5)
    it.add(rivets([(-0.5 + 0.03 * (i % 2), y0 + 0.16, -0.32 + i * 0.03) for i in range(21)], 0.007, 1), brass(), 0.0)
    strings = []
    end = lambda zz: kit.curve([(-0.42, 0.8), (-0.24, 0.72), (-0.12, 0.5), (0.02, 0.28), (0.18, 0.1), (0.3, -0.1)], zz)
    wild = {4: 0.34, 7: 0.42, 8: 0.26, 12: 0.38, 15: 0.3}
    for i in range(19):
        zz = -0.36 + i * 0.035
        x1 = end(zz)
        if i in wild:  # sprung: it curls up and out
            L = wild[i]
            x = x1 - 0.12
            pts = [(x1, y0 + 0.125, zz), (x, y0 + 0.16, zz + 0.01)]
            for j in range(12):
                t = j / 11
                r = 0.06 * (1 - 0.55 * t)
                pts.append((x - 0.06 - 0.1 * t + math.sin(t * 9) * r, y0 + 0.19 + L * t + math.cos(t * 9) * r * 0.5, zz + 0.05 * t + 0.02 * math.sin(t * 7)))
            strings.append(tube(pts, 0.0048, seg=5, samples=2))
        elif i % 5 != 3:
            strings.append(tube([(-0.46, y0 + 0.155, zz), (x1, y0 + 0.125, zz)], 0.0035, seg=4, samples=1))
    it.add(kit.join(strings, 'strings'), paint('#c9a860', 'metal', rough=0.35), 1.7)
    # keys at the end: many are gone, some stick up
    it.add(kit.join([box((-0.745, y0 + 0.03, -0.02), (0.26, 0.05, 0.76), bevel=0.01), box((-0.75, y0 + 0.085, -0.41), (0.26, 0.09, 0.035), bevel=0.01), box((-0.75, y0 + 0.085, 0.365), (0.26, 0.09, 0.035), bevel=0.01), box((-0.62, y0 + 0.14, -0.02), (0.03, 0.12, 0.78), bevel=0.006)], 'keybed'), case, 0.8)
    rnd = random.Random(8)
    white, black = [], []
    for i in range(20):
        zz = -0.365 + i * 0.036
        if i in (3, 4, 7, 11, 12, 13, 16, 18):
            continue
        r = rnd.choice((0, 0, 0, 0.0, -0.22))
        white.append(box((-0.755, y0 + 0.071 + abs(r) * 0.07, zz), (0.22, 0.022, 0.032), rot=(0, 0, r), bevel=0.003, bseg=1))
        if i % 7 not in (2, 6):
            black.append(box((-0.71, y0 + 0.092 + abs(r) * 0.07, zz + 0.018), (0.12, 0.022, 0.016), rot=(0, 0, r), bevel=0.003, bseg=1))
    it.add(kit.join(white, 'white'), paint('#d8ccac', 'bone', wash=0.7), 1.1)
    it.add(kit.join(black, 'black'), paint('#1c1512', 'wood', wash=0.5), 0.9)
    it.add(kit.join([box((-0.36, 0.012, 0.4), (0.18, 0.02, 0.03), rot=(0, 0.5, 0)), box((-0.1, 0.012, 0.33), (0.18, 0.02, 0.03), rot=(0, -0.9, 0)), box((-0.84, 0.012, 0.2), (0.18, 0.02, 0.03), rot=(0, 1.3, 0))], 'fallen'), paint('#d8ccac', 'bone', wash=0.7), 0.3)
    # the lid, hinged at the back, propped; its painted inside flakes
    lid = plate(plan, 0.022, rot=flat, at=(0, 0, 0))
    art = []
    for i, (x, zz, a, b) in enumerate(((0.02, -0.16, 0.34, 0.17), (-0.42, 0.0, 0.13, 0.22))):  # two flaking landscapes
        art.append(plate([(x + math.cos(t) * a * (1 + 0.12 * math.sin(t * 7 + i)), zz + math.sin(t) * b * (1 + 0.1 * math.sin(t * 5))) for t in [j / 40 * TAU for j in range(40)]], 0.012, rot=flat))
    trim = tube([(c[0] + (x - c[0]) * 0.9, -0.013, c[1] + (z - c[1]) * 0.86) for x, z in plan + plan[:1]], 0.006, seg=5, samples=2)
    for o, m, d in ((lid, case, 1.0), (kit.transform(art[0], at=(0, -0.012, 0)), paint('#3f6470', 'cloth', wash=0.5, vary=0.2), 0.0), (kit.transform(art[1], at=(0, -0.012, 0)), paint('#7d7040', 'cloth', wash=0.5, vary=0.2), 0.0), (trim, gold_, 0.0)):
        kit.transform(o, at=(0, 0, 0.43))
        it.add(kit.transform(o, rot=(-1.2, 0, 0), at=(0, y0 + h + 0.012, -0.43)), m, d)
    it.add(limb((0.3, y0 + 0.12, -0.0), (0.24, y0 + 0.55, -0.3), 0.009, 0.009, seg=6), gold_, 0.4)
    for x, z in ((-0.6, -0.34), (-0.6, 0.29), (0.74, -0.32)):
        it.add(lathe([(0, 0), (0.026, 0), (0.034, 0.03), (0.018, 0.06), (0.03, 0.22), (0.045, 0.34), (0.05, 0.4), (0, 0.4)], c=(x, 0, z), seg=12), gold_, 0.6)
    it.finish()


@recipe('grandfather_clock')
def grandfather_clock():
    it = Piece('grandfather_clock', tris=3200, turn=(0, 0, 0.4))
    wood, dark = paint('#5a3522', 'wood', wash=0.95, edge=0.8), paint('#17100c', 'wood', wash=0.4, edge=0.1)
    z = -0.24
    it.add(kit.join([box((0, 0.13, z), (0.46, 0.26, 0.32), bevel=0.014), box((0, 0.27, z), (0.42, 0.04, 0.3), bevel=0.012), box((0, 0.03, z), (0.5, 0.06, 0.36), bevel=0.014)], 'foot'), wood, 0.9)
    # the trunk: open in front, its glass long gone
    it.add(kit.join([box((s * 0.155, 0.56, z), (0.05, 0.56, 0.25), bevel=0.008) for s in (-1, 1)] + [box((0, 0.31, z + 0.1), (0.3, 0.05, 0.05), bevel=0.008), box((0, 0.82, z + 0.1), (0.3, 0.06, 0.05), bevel=0.008)], 'trunk'), wood, 1.0)
    it.add(box((0, 0.56, z - 0.1), (0.3, 0.56, 0.03)), dark, 0.4)
    it.add(kit.join([box((0, 0.86, z), (0.46, 0.05, 0.33), bevel=0.012), box((0, 1.03, z), (0.4, 0.32, 0.27), bevel=0.01), box((0, 1.2, z), (0.48, 0.04, 0.34), bevel=0.012)], 'hood'), wood, 1.0)
    for s in (-1, 1):  # a broken swan-neck pediment: one side of it
        if s < 0:
            it.add(tube([(s * 0.22, 1.21, z + 0.13), (s * 0.15, 1.24, z + 0.13), (s * 0.08, 1.33, z + 0.13), (s * 0.03, 1.33, z + 0.13), (s * 0.045, 1.295, z + 0.13)], [0.022, 0.024, 0.022, 0.018, 0.014], seg=8), wood, 0.6)
        else:
            it.add(tube([(s * 0.22, 1.21, z + 0.13), (s * 0.17, 1.235, z + 0.13), (s * 0.135, 1.27, z + 0.13)], [0.022, 0.024, 0.02], seg=8), wood, 0.4)
        it.add(lathe([(0, 0.88), (0.022, 0.88), (0.014, 0.91), (0.016, 1.13), (0.024, 1.18), (0, 1.18)], c=(s * 0.19, 0, z + 0.145), seg=10), brass(), 0.6)
    it.add(lathe([(0, 1.22), (0.02, 1.22), (0.012, 1.25), (0.026, 1.28), (0.012, 1.31), (0.004, 1.35), (0, 1.35)], c=(0, 0, z + 0.13), seg=12), brass(), 0.4)
    # the dial
    c = (0, 1.03, z + 0.142)
    it.add(lathe([(0, 0.008), (0.125, 0.008), (0.13, 0), (0, 0)], c=c, rot=(math.pi / 2, 0, 0), seg=36), paint('#cfc3a0', 'bone', wash=0.7, vary=0.12), 0.7)
    it.add(ring(add(c, (0, 0, 0.006)), 0.132, 0.011, rot=(math.pi / 2, 0, 0), seg=36), brass(), 0.8)
    ink = paint('#1c1512', 'metal', rough=0.5, metal=0.4)
    it.add(kit.join([box(add(c, (math.sin(a) * 0.1, math.cos(a) * 0.1, 0.009)), (0.011, 0.03, 0.005), rot=(0, 0, -a)) for a in [i / 12 * TAU for i in range(12)]], 'hours'), ink, 0.0)
    it.add(kit.join([plate([(-0.009, -0.02), (0.009, -0.02), (0.012, L * 0.6), (0, L), (-0.012, L * 0.6)], 0.006, at=add(c, (0, 0, 0.02 + 0.004 * i)), rot=(0, 0, -a)) for i, (a, L) in enumerate(((0.18, 0.09), (TAU * 0.92, 0.068)))] + [ball(add(c, (0, 0, 0.022)), 0.012, sub=2)], 'hands'), ink, 0.6)
    # the pendulum, the one thing in it still alive
    m = 'pendulum'
    zz = z + 0.03
    it.pivot(m, (0, 0.86, zz))
    it.add(kit.join([limb((0, 0.86, zz), (0, 0.46, zz), 0.0075, 0.0075, seg=7, rings=2), lathe([(0, 0.016), (0.05, 0.012), (0.066, 0), (0.05, -0.012), (0, -0.016)], c=(0, 0.45, zz), rot=(math.pi / 2, 0, 0), seg=26), ball((0, 0.365, zz), 0.012, sub=2), limb((0, 0.4, zz), (0, 0.37, zz), 0.006, 0.006, seg=6, rings=2)], 'pendulum'), paint('#d0a044', 'metal', rough=0.3), 1.0, move=m)
    it.add(kit.join([limb((s * 0.085, y, z - 0.03), (s * 0.085, y + 0.13, z - 0.03), 0.022, 0.022, seg=10) for s, y in ((-1, 0.42), (1, 0.6))] + [tube([(s * 0.085, y, z - 0.03), (s * 0.085, 0.84, z - 0.03)], 0.004, seg=5, samples=1) for s, y in ((-1, 0.55), (1, 0.7))], 'weights'), brass(), 0.6)
    it.add(on_front('swirl', (0, 0.145, z + 0.162), 0.07, 0.007), brass(), 0.0)
    f.tilt([p[0] for p in it.parts], rot=(0, 0, 0.015))
    it.finish()


def halberd(foot, head, s=1.0):
    """(shaft, steel) from foot to tip."""
    L = kit.dist(foot, head)
    d = kit.sub(head, foot)
    shaft = limb((0, 0, 0), (0, L - 0.2 * s, 0), 0.013, 0.012, seg=8, rings=2)
    y = L - 0.3 * s
    axe = plate([(0.01, 0.02), (0.06, 0.03), (0.12, -0.02), (0.145, 0.06), (0.13, 0.14), (0.075, 0.115), (0.01, 0.125)], 0.014, at=(0, y, 0), bevel=0.004, bseg=1)
    beak = plate([(-0.01, 0.05), (-0.1, 0.03), (-0.115, 0.045), (-0.06, 0.095), (-0.01, 0.1)], 0.014, at=(0, y, 0))
    tip = blade((0, L - 0.2 * s, 0), (0, L, 0), 0.032, 0.014)
    sock = limb((0, y - 0.04, 0), (0, L - 0.17 * s, 0), 0.018, 0.016, seg=8, rings=2)
    steel = kit.join([axe, beak, tip, sock], 'halberd')
    return [kit.aim_flat(o, d, foot, (1, 0, 0.35)) for o in (shaft, steel)]


@recipe('armor_stand')
def armor_stand():
    it = Piece('armor_stand', tris=4400, turn=(0, 0, 0.35))
    wood = paint(OLD, 'wood', dirt=0.3)
    steel = paint('#8f939b', 'metal', rough=0.42, wash=1.0, vary=0.08)
    dark = paint('#14110f', 'cloth', wash=0, edge=0)
    it.add(kit.join([box((0, 0.04, 0), (0.66, 0.07, 0.1), rot=(0, 0.6, 0), bevel=0.016), box((0, 0.04, 0), (0.66, 0.068, 0.1), rot=(0, -0.6, 0), bevel=0.016), limb((0, 0.05, -0.02), (0, 0.98, -0.02), 0.03, 0.026, seg=10)], 'stand'), wood, 0.9)
    # cuirass and faulds
    chest = kit.fuse([limb((0, 0.6, 0), (0, 0.82, 0), 0.105, 0.145, sq=0.72, bulge=0.012, at=0.7), ball((0, 0.76, 0.055), 0.095, sq=(1.15, 1.1, 0.75)), limb((0, 0.66, 0.05), (0, 0.84, 0.085), 0.02, 0.018)], 0.009, 2)
    kit.crease(chest, (-0.12, 0.615, 0.07), (0.12, 0.615, 0.07), 0.014, 0.01)
    it.add(chest, steel, 1.4)
    it.add(kit.join([lathe([(0.105 + 0.017 * i, 0.61 - 0.036 * i), (0.128 + 0.018 * i, 0.565 - 0.036 * i), (0.122 + 0.018 * i, 0.565 - 0.036 * i), (0.1 + 0.017 * i, 0.61 - 0.036 * i)], sq=0.78, seg=28) for i in range(3)], 'faulds'), steel, 1.1)
    it.add(kit.join([ring((0, 0.612, 0), 0.114, 0.012, sq=0.76, seg=26, flat=1.6), box((0.0, 0.612, 0.09), (0.045, 0.036, 0.02), bevel=0.006)], 'belt'), paint('#4a2c1c', 'leather'), 0.6)
    # legs: thigh plates hang, greaves stand on the foot
    legs = []
    for s in (-1, 1):
        x = s * 0.085
        legs += [limb((x, 0.5, 0.01), (x * 1.1, 0.36, 0.02), 0.058, 0.047, seg=12), ball((x * 1.12, 0.33, 0.035), 0.046, sq=(1, 0.95, 1)), limb((x * 1.13, 0.29, 0.015), (x * 1.18, 0.12, 0.0), 0.044, 0.032, bulge=0.008, seg=12), limb((x * 1.2, 0.09, 0.0), (x * 1.35, 0.085, 0.11), 0.036, 0.024, sq=0.8, seg=10)]
    it.add(kit.join(legs, 'legs'), steel, 1.3)
    # arms: one holds the halberd, one hangs
    hand = (0.28, 0.6, 0.14)
    arms = []
    for s in (-1, 1):
        sh = (s * 0.175, 0.83, 0.0)
        for i in range(3):
            arms.append(ball(add(sh, (s * 0.012 * i, -0.036 * i, 0)), 0.078 - 0.008 * i, sq=(0.95, 0.75, 0.95)))
        el = (0.265, 0.66, -0.005) if s > 0 else (-0.225, 0.64, 0.02)
        h = hand if s > 0 else (-0.225, 0.47, 0.07)
        arms += [limb(sh, el, 0.046, 0.038, seg=10), ball(el, 0.044), limb(el, h, 0.036, 0.042, seg=10), ball(h, 0.04, sq=(0.9, 1.1, 0.9))]
        arms += [tube([add(h, (s * -0.02, -0.02 + 0.02 * j, 0.02)), add(h, (0, -0.02 + 0.02 * j, 0.045)), add(h, (s * 0.028, -0.02 + 0.02 * j, 0.03))], 0.011, seg=6, samples=2) for j in range(3)] if s > 0 else [limb(h, add(h, (0, -0.07, 0.015)), 0.03, 0.02, sq=0.7, seg=8)]
    it.add(kit.join(arms, 'arms'), steel, 1.8)
    # the helm, tilted as if it were listening
    helm = kit.fuse([ball((0, 1.0, 0.0), 0.088, sq=(0.92, 1.08, 1.02)), limb((0, 0.955, 0.03), (0, 0.945, 0.095), 0.062, 0.028), limb((0, 0.93, 0), (0, 0.885, 0), 0.066, 0.075)], 0.007, 2)
    comb = plate([(-0.1, 0.0), (-0.085, 0.05), (-0.03, 0.1), (0.04, 0.105), (0.085, 0.055)], 0.013, at=(0, 0.995, 0.0), rot=(0, -math.pi / 2, 0), bevel=0.003, bseg=1)
    slit = kit.join([limb((-0.066, 0.985, 0.066), (0.066, 0.985, 0.066), 0.0085, 0.0085, seg=6)] + [ball((s * 0.02, 0.945 - 0.02 * j, 0.112 - 0.012 * j), 0.006, sub=1) for s in (-1, 1) for j in range(2)], 'slit')
    kit.transform(slit, at=(0, 0, 0.014))
    plume = tube([(0, 1.09, -0.02), (0, 1.17, -0.05), (0, 1.17, -0.13), (0, 1.07, -0.19)], [0.014, 0.032, 0.034, 0.01], seg=8, samples=5)
    for o, m, d in ((helm, steel, 1.2), (comb, brass(), 0.4), (slit, dark, 0.4), (kit.noise_displace(plume, 0.015, 0.03, 2), paint('#7a2226', 'fur', wash=1.0), 0.6)):
        it.add(kit.transform(o, rot=(0.12, -0.18, 0.1), pivot=(0, 0.93, 0)), m, d)
    a, b = halberd((0.33, 0.0, 0.19), (0.27, 1.32, 0.12))
    it.add(a, wood, 0.8)
    it.add(b, paint('steel', 'metal', rough=0.38), 0.9)
    it.finish()


def round_shield(r, device, field, mark, boss='iron'):
    """A round shield facing +z about the origin: [(object, paint, detail)]."""
    disc = lathe([(0, 0.05), (r * 0.5, 0.04), (r * 0.94, 0.005), (r * 0.94, -0.012), (r * 0.5, 0.02), (0, 0.03)], rot=(math.pi / 2, 0, 0), seg=40)
    rim = ring((0, 0, 0), r * 0.955, 0.013, rot=(math.pi / 2, 0, 0), seg=40, rseg=7)
    b = ball((0, 0, 0.04), r * 0.2, sq=(1, 1, 0.75))
    z = lambda x, y: 0.045 - 0.04 * (math.hypot(x, y) / (r * 0.94)) ** 2 + 0.003
    s = r * 0.72
    d = kit.join([tube([(x * s, y * s, z(x * s, y * s)) for x, y in st], r * 0.038, seg=5, samples=2) for st in SIGNS[device]], 'device')
    return [(disc, paint(field, 'wood', wash=1.0, vary=0.14), 1.0), (rim, iron(), 0.8), (b, iron() if boss == 'iron' else brass(), 0.5), (d, paint(mark, 'cloth', wash=0.7), 0.0)]


def kite_shield(w, h, device, field, mark):
    """A kite shield facing +z about the origin, bowed across: [(object, paint, detail)]."""
    half = lambda v: w * kit.curve([(0, 0.02), (0.12, 0.3), (0.35, 0.68), (0.6, 0.92), (0.78, 1.0), (0.9, 0.86), (0.97, 0.55), (1, 0.3)], v)
    bow = lambda x: -0.05 * (x / w) ** 2
    body = slab(lambda u, v: ((2 * u - 1) * half(v), (v - 0.5) * h, bow((2 * u - 1) * half(v))), lambda u, v: 0.02, 16, 28)
    edge = [(-half(i / 14), (i / 14 - 0.5) * h) for i in range(15)] + [(half(i / 14), (i / 14 - 0.5) * h) for i in range(14, -1, -1)]
    rim = tube([(x, y, bow(x)) for x, y in edge + edge[:1]], 0.013, seg=6, samples=2)
    s = w * 0.62
    lines = [[(x * s, y * s + h * 0.12) for x, y in st] for st in SIGNS[device]]
    marks = kit.join([tube([(x, y, bow(x) + 0.012) for x, y in st], w * 0.05, seg=5, samples=3) for st in lines], 'device')
    return [(body, paint(field, 'wood', wash=1.0, vary=0.14), 1.0), (rim, iron(), 0.9), (marks, paint(mark, 'cloth', wash=0.7), 0.0)]


@recipe('shield_rack')
def shield_rack():
    it = Piece('shield_rack', tris=4000, turn=(0, 0, 0.3))
    wood = paint(OLD, 'wood', dirt=0.35, wash=0.95)
    it.add(kit.join([box((s * 0.84, 0.36, -0.28), (0.08, 0.72, 0.08), bevel=0.014) for s in (-1, 1)] + [box((s * 0.84, 0.05, -0.05), (0.09, 0.09, 0.62), bevel=0.016) for s in (-1, 1)] + [limb((s * 0.84, 0.09, 0.18), (s * 0.84, 0.46, -0.25), 0.024, 0.024, seg=7) for s in (-1, 1)] + [box((0, 0.6, -0.27), (1.76, 0.08, 0.05), bevel=0.012), box((0, 0.1, 0.1), (1.7, 0.05, 0.05), bevel=0.012), box((0, 0.1, -0.12), (1.7, 0.05, 0.05), bevel=0.012)] + [limb((x, 0.6, -0.26), (x + 0.004, 0.66, -0.12), 0.013, 0.011, seg=7) for x in (-0.46, -0.02, 0.42)], 'rack'), wood, 1.2)
    row = ((round_shield(0.31, 'sun', '#7a2a24', '#c9a050'), (-0.6, 0.42, 0.0), -0.38, 0.35), (kite_shield(0.21, 0.72, 'swords', '#2f4a62', '#c9bda0'), (-0.13, 0.47, 0.02), -0.33, 0.06), (round_shield(0.27, 'swirl', '#39462f', '#c9bda0', 'brass'), (0.27, 0.38, 0.05), -0.42, -0.5), (kite_shield(0.2, 0.66, 'flame', '#6b5a3c', '#7a201c'), (0.62, 0.44, 0.0), -0.36, -0.1))
    for parts, at, lean, roll in row:
        for o, m, d in parts:
            kit.transform(o, rot=(0, 0, roll))
            it.add(kit.transform(o, rot=(lean, 0, 0), at=at), m, d)
    # one that came back badly
    for o, m, d in round_shield(0.22, 'chevrons', '#8a6a3c', '#3a2418'):
        if d == 1.0:
            kit.cut(o, plate([(0.02, 0.05), (0.3, 0.02), (0.3, 0.22)], 0.3))
        elif d == 0.8:
            kit.cut(o, plate([(0.1, 0.045), (0.3, 0.02), (0.3, 0.22)], 0.3))
        kit.transform(o, rot=(-1.33, 0, 0))
        it.add(kit.transform(o, rot=(0, 0.5, 0), at=(0.16, 0.055, 0.3)), m, d)
    fit(it, 1.0, 0.015, -0.05)
    it.finish()


@recipe('bow_rack')
def bow_rack():
    it = Piece('bow_rack', tris=4400, turn=(0, 0, 0.3))
    wood = paint(OLD, 'wood', dirt=0.35, wash=0.95)
    z = -0.32
    it.add(kit.join([box((x, 0.58, z), (0.075, 1.16, 0.07), bevel=0.014) for x in (-0.88, 0.36)] + [box((x, 0.045, z + 0.13), (0.09, 0.08, 0.42), bevel=0.016) for x in (-0.88, 0.36)] + [box((-0.26, y, z + 0.01), (1.3, 0.085, 0.05), bevel=0.012) for y in (0.42, 0.88)], 'rack'), wood, 1.0)
    it.add(kit.join([limb((x, y, z + 0.02), (x, y + 0.03, z + 0.13), 0.012, 0.011, seg=7) for x in (-0.72, -0.5, -0.28, -0.06, 0.16) for y in (0.42, 0.88)], 'pegs'), wood, 0.8)
    bows, grips = [], []
    # unstrung: long bows almost straight, horn bows bent back on themselves
    for x, L, kind in ((-0.7, 1.08, 'long'), (-0.47, 0.98, 'horn'), (-0.26, 1.12, 'long'), (0.18, 0.9, 'horn')):
        cy = 0.62
        if kind == 'long':
            pts = [(x + 0.045 * (1 - (t / 0.5) ** 2) + 0.012 * math.sin(t * 9), cy + t * L, z + 0.095) for t in [i / 10 - 0.5 for i in range(11)]]
            rad = [0.006 + 0.012 * (1 - abs(i / 5 - 1)) ** 0.6 for i in range(11)]
        else:
            pts = [(x + px, cy + py * L, z + 0.095) for px, py in ((-0.13, -0.4), (-0.09, -0.46), (-0.02, -0.42), (0.075, -0.26), (0.05, -0.1), (0.01, 0), (0.05, 0.1), (0.075, 0.26), (-0.02, 0.42), (-0.09, 0.46), (-0.13, 0.4))]
            rad = [0.006, 0.009, 0.013, 0.017, 0.016, 0.014, 0.016, 0.017, 0.013, 0.009, 0.006]
        bows.append((kind, tube(pts, rad, seg=8, samples=3)))
        mid = pts[5]
        grips.append(limb(add(mid, (0, -0.055, 0)), add(mid, (0, 0.055, 0)), 0.019, 0.019, seg=9, rings=2))
    it.add(kit.join([o for k, o in bows if k == 'long'], 'long'), paint('#9a6a38', 'wood', wash=0.9), 1.3)
    it.add(kit.join([o for k, o in bows if k == 'horn'], 'horn'), paint('#4a3428', 'bone', wash=0.8, rough=0.4), 1.4)
    it.add(kit.join(grips, 'grips'), paint('#7a2a24', 'leather'), 0.8)
    # one peg holds only a coil of strings
    it.add(kit.join([ring((-0.05 + 0.012 * i, 0.79, z + 0.1 + 0.008 * i), 0.085, 0.0055, rot=(math.pi / 2, 0.15 * i, 0), sq=1.2, seg=22, rseg=5) for i in range(3)], 'strings'), paint('#cbb88e', 'cloth', wash=0.8), 0.7)
    # the arrow barrel
    c = (0.68, 0, 0.0)
    staves = lathe([(0, 0), (0.185, 0), (0.225, 0.17), (0.215, 0.36), (0.195, 0.38), (0.2, 0.17), (0.17, 0.03), (0, 0.03)], c=c, seg=44)
    kit.deform(staves, lambda p: ((p[0] - c[0]) * (1 + 0.012 * math.sin(math.atan2(p[2], p[0] - c[0]) * 15)) + c[0], p[1], p[2] * (1 + 0.012 * math.sin(math.atan2(p[2], p[0] - c[0]) * 15))))
    it.add(staves, paint('#7a5230', 'wood', wash=0.95, dirt=0.3), 1.1)
    it.add(kit.join([ring(add(c, (0, y, 0)), r, 0.01, seg=32, flat=2.2) for y, r in ((0.06, 0.206), (0.32, 0.225))], 'hoops'), iron(), 0.8)
    rnd = random.Random(9)
    shafts, vanes = [], {}
    for i in range(27):
        a = i / 27 * TAU
        r = 0.04 + 0.13 * ((i * 7) % 5) / 4
        color = ('#8a2a24', '#d0c4a4', '#3f5a34')[int(a / (TAU / 3))]
        tail = add(c, (math.cos(a) * r * 1.35, 0.6 + rnd.uniform(-0.04, 0.05), math.sin(a) * r * 1.35))
        foot = add(c, (math.cos(a) * r * 0.9, 0.2, math.sin(a) * r * 0.9))
        shafts.append(tube([foot, tail], 0.007, seg=5, samples=1))
        d = kit.norm(kit.sub(tail, foot))
        for q in (0.0, math.pi / 2):
            v = plate([(-0.024, 0), (-0.02, 0.09), (0.02, 0.09), (0.024, 0)], 0.006, at=(0, 0, 0))
            kit.transform(v, rot=(0, q + a, 0))
            vanes.setdefault(color, []).append(kit.aim(v, d, at=add(tail, kit.mul(d, -0.095))))
    it.add(kit.join(shafts, 'shafts'), paint('#a07c4c', 'wood'), 1.0)
    for color, objs in vanes.items():
        it.add(kit.join(objs, 'vanes'), paint(color, 'cloth', wash=0.7), 1.1)
    it.finish()


@recipe('training_dummy')
def training_dummy():
    it = Piece('training_dummy', tris=3800)
    wood, straw = paint(OLD, 'wood', dirt=0.4), paint('#b0903f', 'fur', wash=1.0, vary=0.14, scale=0.6)
    sack = paint('#8f7a52', 'cloth', wash=1.0, vary=0.1)
    it.add(kit.join([box((0, 0.045, 0), (0.8, 0.08, 0.11), rot=(0, 0.785, 0), bevel=0.016), box((0, 0.045, 0), (0.8, 0.078, 0.11), rot=(0, -0.785, 0), bevel=0.016), limb((0, 0.05, 0), (0, 0.95, 0), 0.036, 0.03, seg=10)] + [limb((math.cos(a) * 0.24, 0.08, math.sin(a) * 0.24), (math.cos(a) * 0.03, 0.32, math.sin(a) * 0.03), 0.018, 0.018, seg=7) for a in [0.785 + i * TAU / 4 for i in range(4)]], 'post'), wood, 0.9)
    it.add(lathe([(0, 0.32), (0.06, 0.32), (0.065, 0.35), (0.06, 0.38), (0, 0.38)], seg=16), iron(), 0.4)
    # the body, cut almost through from the shoulder; it leans away from the wound
    low = kit.noise_displace(kit.fuse([limb((0, 0.44, 0), (0, 0.66, 0), 0.115, 0.13, sq=0.85)], 0.012, 1), 0.02, 0.07, 2)
    up = kit.noise_displace(kit.fuse([limb((0, 0.7, 0), (0, 0.84, 0), 0.135, 0.12, sq=0.85), limb((0, 0.9, 0), (0, 0.98, 0), 0.055, 0.075)], 0.012, 1), 0.02, 0.07, 5)
    wedge = plate([(-0.075, 0.625), (0.3, 0.72), (0.3, 0.86)], 0.5)
    for o in (low, up):
        kit.cut(o, wedge, keep_cutter=True)
    kit.delete(wedge)
    it.add(low, sack, 1.0)
    lean = lambda o: kit.transform(o, rot=(0.04, 0, 0.14), pivot=(-0.09, 0.66, 0))
    it.add(lean(up), sack, 1.1)
    arm = kit.join([limb((-0.4, 0.8, 0), (0.42, 0.8, 0), 0.024, 0.024, seg=8)], 'arm')
    it.add(lean(arm), wood, 0.6)
    sleeves = kit.noise_displace(kit.fuse([limb((-0.13, 0.8, 0), (-0.35, 0.8, 0), 0.062, 0.052), limb((0.13, 0.8, 0), (0.22, 0.8, 0), 0.06, 0.05)], 0.011, 1), 0.014, 0.06, 7)
    it.add(lean(sleeves), sack, 0.8)
    # inside it is all straw
    core = kit.noise_displace(kit.fuse([limb((0, 0.5, 0), (0, 0.8, 0), 0.095, 0.1, sq=0.85)], 0.012, 1), 0.02, 0.03, 9)
    it.add(core, straw, 0.6)

    def burst(rnd):
        k = rnd.random()
        if k < 0.55:  # out of the wound
            a = rnd.uniform(-1.5, 1.5)
            return (0.03 + math.cos(a) * 0.12, 0.7 + rnd.uniform(-0.04, 0.05), math.sin(a) * 0.11), (math.cos(a) + 0.2, rnd.uniform(-0.8, 0.5), math.sin(a))
        if k < 0.75:  # the cuffs
            s = rnd.choice((-1, 1))
            return ((-0.42 if s < 0 else 0.28), (0.74 if s < 0 else 0.86) + rnd.uniform(-0.03, 0.03), rnd.uniform(-0.03, 0.03)), (s, rnd.uniform(-0.5, 0.5), rnd.uniform(-0.6, 0.6))
        if k < 0.87:
            a = rnd.uniform(0, TAU)
            return (math.cos(a) * 0.1, 0.4, math.sin(a) * 0.09), (math.cos(a) * 0.5, -1, math.sin(a) * 0.5)
        return (rnd.uniform(0, 0.35), 0.012, rnd.uniform(-0.1, 0.35)), (rnd.uniform(-1, 1), 0, rnd.uniform(-1, 1))
    it.add(straws(80, burst, 5, 0.13, 0.0055), paint('#c4a24c', 'cloth', wash=0.8), 1.7)
    it.add(kit.join([ring((0, 0.47, 0), 0.122, 0.012, sq=0.86, seg=24), lean(ring((0, 0.86, 0), 0.08, 0.012, seg=20))], 'ropes'), paint('#6b5638', 'cloth'), 0.6)
    # a cook-pot for a helmet, dented; a face chalked on the sack
    pot = [lathe([(0, 0.17), (0.07, 0.165), (0.112, 0.12), (0.12, 0.05), (0.115, 0.0), (0.132, -0.01), (0.13, -0.022), (0.105, -0.012), (0.108, 0.05), (0, 0.14)], seg=30), tube([(0.12, 0.05, 0.02), (0.19, 0.06, 0.04), (0.19, 0.0, 0.04), (0.125, 0.0, 0.02)], 0.009, seg=6)]
    pot = kit.subdiv(kit.join(pot, 'pot'), 1)
    kit.inflate(pot, (-0.06, 0.12, 0.09), 0.06, -0.03)
    it.add(lean(kit.transform(pot, rot=(0.12, 0.4, -0.12), at=(0, 0.975, 0))), iron(), 1.0)
    chalk = kit.join([ball((s * 0.03, 0.945, 0.07), 0.011, sq=(1, 1, 0.5), sub=2) for s in (-1, 1)] + [tube([(-0.035, 0.905, 0.06), (0, 0.897, 0.068), (0.035, 0.91, 0.06)], 0.006, seg=5)], 'face')
    it.add(lean(chalk), paint('#241710', 'cloth', wash=0, edge=0), 0.0)
    it.add(on_front('rings', (-0.01, 0.55, 0.104), 0.055, 0.0055), paint('#8a2a24', 'cloth', wash=0.4), 0.0)
    # a practice sword left in it
    it.add(blade((-0.02, 0.665, 0.05), (0.36, 0.86, 0.2), 0.045, 0.016), paint('#9a7a50', 'wood', wash=0.9), 0.5)
    it.finish()


@recipe('archery_butt')
def archery_butt():
    it = Piece('archery_butt', tris=3600, turn=(0, 0, 0.45))
    wood = paint(OLD, 'wood', dirt=0.3)
    c, R, lean = (0, 0.66, 0.06), 0.41, -0.2
    it.add(kit.join([limb((s * 0.36, 0.0, 0.22), (s * 0.1, 1.16, -0.1), 0.026, 0.022, seg=8) for s in (-1, 1)] + [limb((0, 0, -0.42), (0, 1.08, -0.08), 0.024, 0.022, seg=8), limb((-0.38, 0.3, 0.14), (0.38, 0.3, 0.14), 0.022, 0.022, seg=8)], 'easel'), wood, 1.0)
    put = lambda o: kit.transform(o, rot=(lean, 0, 0), at=c)
    # coils of straw rope, sewn in a disc
    coils = [tube([(math.cos(a) * r, math.sin(a) * r, 0) for a in [i / 28 * TAU for i in range(29)]], 0.034, seg=8, sq=1.0, samples=1) for r in (0.03, 0.09, 0.15, 0.21, 0.27, 0.33, 0.385)]
    disc = kit.join(coils + [lathe([(0, 0.012), (0.38, 0.012), (0.38, -0.04), (0, -0.04)], rot=(math.pi / 2, 0, 0), seg=32)], 'disc')
    it.add(put(kit.noise_displace(disc, 0.01, 0.04, 2)), paint('#b0903f', 'fur', wash=1.0, vary=0.14, scale=0.6), 1.7)
    # the painted cloth over it: rings, the middle untouched
    for r0, r1, col in ((0.0, 0.065, '#c9a030'), (0.075, 0.145, '#8a2a24'), (0.155, 0.225, '#c9bda0'), (0.235, 0.305, '#2f4a62')):
        z = 0.0335
        band = lathe([(max(r0, 0.001), z + 0.006), (r1, z + 0.006), (r1, z - 0.02), (max(r0, 0.001), z - 0.02), (max(r0, 0.001), z + 0.006)], rot=(math.pi / 2, 0, 0), seg=40)
        it.add(put(kit.noise_displace(band, 0.004, 0.04, 3)), paint(col, 'cloth', wash=0.9, vary=0.14), 0.7)
    lot = Lot()
    rnd = random.Random(2)
    for i, (a, r) in enumerate(((0.4, 0.11), (2.6, 0.12), (1.4, 0.19), (3.9, 0.185), (5.5, 0.2), (0.9, 0.27), (2.1, 0.28), (4.6, 0.265), (3.2, 0.35), (5.9, 0.36), (0.1, 0.35))):
        tip = (math.cos(a) * r, math.sin(a) * r, 0.02)
        d = kit.norm((rnd.uniform(-0.25, 0.25), rnd.uniform(0.0, 0.35), 1))
        for m, o in arrow(tip, add(tip, kit.mul(d, 0.25)), ('#8a2f28', '#d0c4a4', '#3f5a34')[i % 3], 0.0085):
            lot.put(m, put(o))
    for tip, tail in (((0.38, 0.012, 0.36), (0.16, 0.02, 0.42)),):  # and one short of it all
        for m, o in arrow(tip, tail, '#8a2f28', 0.0085):
            lot.put(m, o)
    lot.pour(it, 1.2)

    def tuft(rnd):
        a = rnd.uniform(0, TAU)
        p = (math.cos(a) * R, math.sin(a) * R * 0.98, 0)
        q = (p[0], p[1] * math.cos(lean), p[1] * math.sin(lean))
        return add(c, q), (math.cos(a) + rnd.uniform(-0.8, 0.8), math.sin(a) + rnd.uniform(-0.8, 0.8), rnd.uniform(-0.5, 0.6))
    it.add(straws(26, tuft, 4, 0.08, 0.005), paint('#c4a24c', 'cloth', wash=0.8), 0.9)
    it.finish()


@recipe('trophy_table')
def trophy_table():
    it = Piece('trophy_table', tris=5000, turn=(0, 0, 0.42))
    wood = paint(OLD, 'wood', dirt=0.35)
    it.add(f.boards((0, 0.44, 0), (0.92, 0.045, 0.62), 4, seed=9), wood, 0.9)
    it.add(kit.join([limb((sx * 0.36, 0.43, sz * 0.22), (sx * 0.4, 0, sz * 0.26), 0.034, 0.028, seg=8) for sx in (-1, 1) for sz in (-1, 1)] + [box((0, 0.37, sz * 0.23), (0.74, 0.07, 0.03), bevel=0.008) for sz in (-1, 1)], 'legs'), wood, 0.8)
    y = 0.462
    # the boar, on its board, leaning at the back until somebody finds a nail
    hide, before = paint('#4a382b', 'fur', wash=1.0, vary=0.12), len(it.parts)
    it.add(plate([(-0.17, 0.2), (0, 0.25), (0.17, 0.2), (0.2, 0.0), (0.13, -0.18), (0, -0.24), (-0.13, -0.18), (-0.2, 0.0)], 0.035, bevel=0.01), paint('#6b4424', 'wood', edge=0.8), 0.7)
    head = kit.fuse([limb((0, 0.02, 0.01), (0, 0.02, 0.12), 0.15, 0.115), limb((0, 0.0, 0.13), (0, -0.055, 0.29), 0.092, 0.05), ball((0, -0.062, 0.3), 0.048, sq=(1.1, 0.95, 0.6)), limb((0, -0.07, 0.14), (0, -0.115, 0.25), 0.055, 0.03)] + [limb((k * 0.075, 0.12, 0.09), (k * 0.14, 0.2, 0.08), 0.04, 0.012, sq=0.5) for k in (-1, 1)], 0.009, 2)
    kit.crease(head, (-0.06, -0.09, 0.28), (-0.06, -0.075, 0.18), 0.014, 0.014)
    kit.crease(head, (0.06, -0.09, 0.28), (0.06, -0.075, 0.18), 0.014, 0.014)
    it.add(kit.noise_displace(head, 0.008, 0.03, 2), hide, 1.7)
    it.add(kit.join([tube([(0, 0.13, 0.03 + i * 0.022), (0.006 * (i % 2), 0.2 - i * 0.012, 0.01 + i * 0.022)], [0.014, 0.003], seg=5, samples=1) for i in range(7)], 'bristles'), paint('#2a1e17', 'fur'), 0.6)
    it.add(kit.join([tube([(k * 0.04, -0.1, 0.25), (k * 0.085, -0.09, 0.275), (k * 0.1, -0.03, 0.285), (k * 0.085, 0.02, 0.275)], [0.016, 0.015, 0.011, 0.002], seg=8, samples=4) for k in (-1, 1)], 'tusks'), paint('#e2d6b4', 'bone'), 0.6)
    it.add(kit.join([ball((k * 0.02, -0.06, 0.328), 0.011, sq=(0.8, 1.1, 0.5), sub=2) for k in (-1, 1)] + [ball((k * 0.066, 0.035, 0.185), 0.013, sub=2) for k in (-1, 1)], 'eyes'), paint('#120d0a', 'gem'), 0.3)
    for p in it.parts[before:]:
        kit.transform(p[0], rot=(-0.3, 0, 0.1), scale=1.12)
        kit.transform(p[0], rot=(0, 0.18, 0), at=(-0.2, y + 0.29, -0.16))
    # the bear's skull
    bone = paint(BONE, 'bone', wash=1.0)
    s = kit.fuse([ball((0, 0.1, -0.06), 0.095, sq=(0.95, 0.85, 1.15)), limb((0, 0.095, 0.03), (0, 0.07, 0.16), 0.07, 0.042, sq=0.95), limb((0, 0.165, -0.1), (0, 0.15, 0.0), 0.022, 0.02)] + [tube([(k * 0.05, 0.06, 0.07), (k * 0.125, 0.07, 0.0), (k * 0.115, 0.075, -0.08), (k * 0.06, 0.08, -0.12)], 0.018, seg=7) for k in (-1, 1)], 0.007, 1)
    for k in (-1, 1):
        kit.inflate(s, (k * 0.07, 0.115, 0.035), 0.036, -0.034)
    kit.inflate(s, (0, 0.085, 0.205), 0.034, -0.036)
    sockets = kit.join([ball((k * 0.056, 0.108, 0.03), 0.016, sub=2) for k in (-1, 1)] + [ball((0, 0.082, 0.186), 0.013, sub=2)], 'sockets')
    teeth = [tube([(k * 0.028, 0.05, 0.178), (k * 0.032, 0.0, 0.188)], [0.013, 0.002], seg=6, samples=2) for k in (-1, 1)] + [limb((k * 0.042, 0.045, 0.15 - 0.028 * i), (k * 0.045, 0.022, 0.15 - 0.028 * i), 0.01, 0.007, seg=6, rings=2) for k in (-1, 1) for i in range(4)]
    for o, m, d in ((s, bone, 1.5), (sockets, paint('#120d0a', 'cloth', wash=0, edge=0), 0.3), (kit.join(teeth, 'teeth'), paint('#e2d6b4', 'bone'), 0.8)):
        it.add(kit.transform(o, rot=(0, 0.35, 0), scale=1.15, at=(0.22, y, 0.1)), m, d)
    # the jar of claws: a clear jar, tipped out in front
    claws = []
    rnd = random.Random(3)
    for i in range(15):
        a = rnd.uniform(0, TAU)
        inside = i < 10
        o = tube([(0, 0, 0), (0.012, 0.028, 0), (0.032, 0.045, 0)], [0.011, 0.009, 0.001], seg=6, samples=2)
        kit.transform(o, rot=(rnd.uniform(-1, 1), a, rnd.uniform(-1, 1)), at=(0.34 + math.cos(a) * 0.022, y + 0.02 + 0.01 * i, -0.17 + math.sin(a) * 0.022) if inside else (0.0 + rnd.uniform(-0.13, 0.05), y + 0.012, 0.2 + rnd.uniform(-0.04, 0.05)))
        claws.append(o)
    it.add(kit.join(claws, 'claws'), paint('#2b241f', 'bone', wash=0.6, rough=0.3, edge=0.9), 0.9)
    it.ghost(lathe([(0, 0), (0.06, 0), (0.066, 0.02), (0.066, 0.14), (0.05, 0.165), (0.052, 0.18)], c=(0.34, y, -0.17), seg=20), '#9fc0b0', top='#e4f4ec', alpha=(0.35, 0.3), rough=0.08)
    it.add(lathe([(0, 0.175), (0.05, 0.175), (0.05, 0.2), (0, 0.205)], c=(0.34, y, -0.17), seg=14), paint('#a87a48', 'wood'), 0.3)
    it.ghost_share = 0.06
    it.finish()


# ---------------------------------------------------------------- C. libraries, studies and laboratories


@recipe('bookcase_burnt')
def bookcase_burnt():
    it = Piece('bookcase_burnt', tris=3800, turn=(0, 0, 0.3))
    char = paint('#2e2725', 'wood', wash=1.0, edge=1.0, vary=0.16)
    ash = paint('#55504b', 'stone', wash=0.8, vary=0.2)
    z, D = -0.25, 0.32
    rnd = random.Random(4)

    def stump(x, h, w=0.06):
        """An upright, eaten to a point by the fire."""
        o = kit.subdiv(box((x, h / 2, z), (w, h, D), bevel=0.01), 4)
        kit.deform(o, lambda p: (x + (p[0] - x) * (1 - 0.5 * (p[1] / h) ** 5) + 0.015 * math.sin(p[1] * 9 + x * 5), p[1] - max(0, p[1] - h * 0.62) * (0.55 + 0.42 * math.sin(p[2] * 24 + x * 3)), p[2]))
        return kit.noise_displace(o, 0.016, 0.035, int(x * 10) + 20)
    it.add(kit.join([stump(-0.87, 1.12), stump(-0.27, 0.86), stump(0.33, 1.24), stump(0.87, 0.62)], 'uprights'), char, 1.7)

    def plank(a, b, d=D - 0.02, t=0.036, seed=1):
        L = kit.dist(a, b)
        o = kit.subdiv(box((0, 0, 0), (L, t, d), bevel=0.006), 4)
        kit.deform(o, lambda p: (p[0], p[1], p[2] - (0.05 + 0.05 * math.sin(p[0] * 17 + seed)) * max(0, p[2] / d * 2) ** 2))
        kit.noise_displace(o, 0.014, 0.04, seed)
        return kit.transform(o, rot=(0, 0, math.atan2(b[1] - a[1], b[0] - a[0])), at=lerp(a, b, 0.5))
    planks = [plank((-0.87, 0.06, z), (0.87, 0.06, z), seed=1), plank((-0.86, 0.36, z), (-0.28, 0.36, z), seed=2), plank((-0.27, 0.36, z), (0.33, 0.36, z), seed=3), plank((0.34, 0.36, z), (0.8, 0.12, z + 0.04), seed=4), plank((-0.86, 0.66, z), (-0.3, 0.63, z), seed=5), plank((-0.26, 0.66, z), (0.12, 0.42, z + 0.03), seed=6), plank((-0.86, 0.94, z), (-0.52, 0.93, z), seed=7), plank((0.33, 0.68, z), (0.6, 0.67, z), seed=8)]
    it.add(kit.join(planks, 'shelves'), char, 1.6)
    back = [plate([(x - 0.085, 0.05), (x + 0.085, 0.05), (x + 0.085, h - rnd.uniform(0, 0.12)), (x + 0.02, h - rnd.uniform(0, 0.1)), (x - 0.03, h), (x - 0.085, h - rnd.uniform(0.02, 0.15))], 0.02, at=(0, 0, z - D / 2 + 0.01)) for x, h in ((-0.77, 1.0), (-0.59, 0.92), (-0.41, 0.72), (-0.17, 0.78), (0.01, 0.5), (0.21, 0.62), (0.43, 1.05), (0.61, 0.8), (0.77, 0.45))]
    it.add(kit.noise_displace(kit.join(back, 'back'), 0.008, 0.05, 3), char, 0.8)
    # books burnt down to black blocks, their page edges still brown
    black, brown = paint('#1d1918', 'leather', wash=0.9, edge=1.0), paint('#6b4c30', 'cloth', wash=1.0, vary=0.2)
    a, b = [], []

    def block(x, y, t, h, lean=0.0, zz=0.0):
        o = kit.subdiv(box((0, h / 2, 0), (t, h, 0.2), bevel=0.012), 1)
        kit.noise_displace(o, 0.018, 0.03, int(x * 99) + 50)
        p = box((0, h / 2 + 0.002, -0.006), (t * 0.62, h, 0.2))
        for q in (o, p):
            kit.transform(q, rot=(0, 0, lean), at=(x, y, z + 0.03 + zz))
        a.append(o)
        b.append(p)
    for x0, x1, y in ((-0.82, -0.4, 0.38), (-0.8, -0.5, 0.68), (-0.22, 0.12, 0.08), (-0.8, -0.34, 0.08), (0.4, 0.5, 0.7), (-0.2, 0.02, 0.38)):
        x = x0
        while x < x1:
            t = rnd.uniform(0.04, 0.07)
            block(x + t / 2, y, t, rnd.uniform(0.11, 0.24), rnd.choice((0, 0, -0.2)), rnd.uniform(-0.02, 0.02))
            x += t + 0.012
    for x, zz, r in ((0.45, 0.4, 0.4), (0.12, 0.52, 1.3), (-0.42, 0.55, 2.2), (0.68, 0.5, 0.9)):
        o = kit.noise_displace(kit.subdiv(box((0, 0.035, 0), (0.16, 0.055, 0.2), bevel=0.012), 1), 0.018, 0.04, int(x * 30) + 40)
        p = box((0, 0.035, 0), (0.163, 0.034, 0.19))
        for q in (o, p):
            kit.transform(q, rot=(0, r, 0), at=(x, 0.0, z + zz))
        a.append(o)
        b.append(p)
    it.add(kit.join(a, 'blocks'), black, 1.7)
    it.add(kit.join(b, 'edges'), brown, 0.0)

    def fan(u, v):
        s = (u - 0.5) * 2
        r = v * (0.62 - 0.2 * s * s + 0.05 * math.sin(u * 17) + 0.02 * math.sin(u * 41))
        return (s * (0.72 + 0.14 * v), 0.004 + 0.075 * (1 - v) ** 1.4 * (1 + 0.4 * math.sin(u * 15)) + 0.006 * math.sin(u * 40 + v * 22), z + 0.06 + r)
    it.add(kit.noise_displace(sheet(fan, 70, 18, 0.024), 0.005, 0.05, 2), ash, 1.4)
    it.add(kit.join([f.boulder((rnd.uniform(-0.75, 0.75), 0.025, z + rnd.uniform(0.2, 0.55)), rnd.uniform(0.018, 0.035), seed=i, n=8) for i in range(12)], 'cinders'), char, 0.7)
    it.finish()


@recipe('bookcase_chained')
def bookcase_chained():
    it = Piece('bookcase_chained', tris=4100, turn=(0, 0, 0.3))
    wood = paint(BLACKWOOD, 'wood', edge=0.7)
    z, D, ys = -0.28, 0.3, (0.12, 0.45, 0.78)
    shelves(it, 1.8, 1.1, D, ys, wood, z)
    zf = z + D / 2
    rnd = random.Random(21)
    lot, flat = Lot(), Lot()
    dark = iron(edge=1.0)
    rods = []
    for y in ys:
        rods.append(limb((-0.87, y - 0.018, zf + 0.055), (0.87, y - 0.018, zf + 0.055), 0.0095, 0.0095, seg=8, rings=2))
        rods += [box((x, y - 0.018, zf + 0.025), (0.026, 0.03, 0.07), bevel=0.005, bseg=1) for x in (-0.86, 0.0, 0.86)]
    it.add(kit.join(rods, 'rods'), dark, 1.0)
    gap = (0.22, 0.31)  # the place the loose one left
    for i, y in enumerate(ys):
        if i == 1:
            shelved(lot, flat, -0.82, gap[0], y, z + 0.02, 0.2, 0.25, rnd)
            shelved(lot, flat, gap[1], 0.82, y, z + 0.02, 0.2, 0.25, rnd)
        else:
            shelved(lot, flat, -0.82, 0.82, y, z + 0.02, 0.2, 0.26, rnd, fill=(0.93, 1, 0.97)[i])
    lot.pour(it, 1.0)
    flat.pour(it, 0.0)
    # a chain from the head of each second spine down to its rod
    links = []
    one = chain([(0, 0, 0), (0.0, -0.06, 0.035), (0, -0.13, 0.04)], 0.044, 0.03, 0.0058)
    for y in ys:
        x = -0.78 + rnd.uniform(0, 0.05)
        while x < 0.8:
            if not (y == ys[1] and 0.12 < x < 0.4):
                links.append(kit.transform(kit.copy(one), scale=(1, rnd.uniform(0.95, 1.12), 1), at=(x, y + 0.125, zf + 0.004)))
            x += rnd.uniform(0.13, 0.19)
    kit.delete(one)
    it.add(kit.join(links, 'chains'), dark, 1.9)
    # the one that wants out: open like a jaw, its chain drawn tight
    c = (0.27, 0.66, 0.24)
    before = len(it.parts)
    red = paint('#7a1f1c', 'leather', wash=0.9, edge=0.8)
    for k in (-1, 1):
        cover = box((0.1, 0, 0), (0.2, 0.016, 0.26), bevel=0.005)
        it.add(kit.transform(cover, rot=(0, 0, k * 0.42)), red, 0.7)
        pages = sheet(lambda u, v: (0.005 + 0.18 * u, k * (0.012 + 0.02 * math.sin(u * 3)), (v - 0.5) * 0.24), 8, 2, 0.03)
        it.add(kit.transform(pages, rot=(0, 0, k * 0.34)), paper(), 0.7)
    it.add(limb((0, 0, -0.13), (0, 0, 0.13), 0.022, 0.022, seg=10), red, 0.5)
    it.add(kit.join([kit.transform(box((0.11, 0.014, s * 0.09), (0.18, 0.012, 0.025)), rot=(0, 0, 0.42)) for s in (-1, 1)] + [kit.transform(cut_gem((0.1, 0.022, 0), 0.032), rot=(0, 0, 0.42))], 'clasps'), gilt(), 0.5)
    leaf = [kit.transform(sheet(lambda u, v: (0.02 + 0.17 * u, 0.02 * math.sin(u * 5 + i), (v - 0.5) * 0.22), 8, 2, 0.006), rot=(0, 0, a)) for i, a in enumerate((-0.16, 0.02, 0.2))]
    it.add(kit.join(leaf, 'leaves'), paper(), 0.6)
    for p in it.parts[before:]:
        # its spine to the shelf, its mouth to the room
        kit.transform(p[0], rot=(0, -math.pi / 2 + 0.25, 0))
        kit.transform(p[0], rot=(-0.25, 0, 0.12), at=c)
    it.add(chain([(0.27, 0.43, zf + 0.055), lerp((0.27, 0.43, zf + 0.055), (0.27, 0.645, 0.22), 0.5), (0.27, 0.645, 0.22)], 0.05, 0.034, 0.0068), dark, 1.2)
    it.finish()


@recipe('scroll_rack')
def scroll_rack():
    it = Piece('scroll_rack', tris=4400)
    wood = paint('#5f452e', 'wood', wash=0.95, edge=0.7)
    W, H, y0, z, st = 0.8, 0.84, 0.16, -0.2, 0.28
    it.add(kit.join([box((s * 0.425, 0.56, z), (0.05, 1.12, 0.36), bevel=0.01) for s in (-1, 1)] + [box((0, y0 - 0.02, z), (0.82, 0.045, 0.35), bevel=0.01), box((0, y0 + H + 0.02, z), (0.95, 0.05, 0.4), bevel=0.014), box((0, 0.06, z + 0.14), (0.82, 0.07, 0.03), bevel=0.008)], 'frame'), wood, 1.0)
    it.add(plate([(-0.44, 0), (0.44, 0), (0.4, 0.05), (0.12, 0.08), (0, 0.13), (-0.12, 0.08), (-0.4, 0.05)], 0.035, at=(0, y0 + H + 0.04, z + 0.16), bevel=0.008), wood, 0.5)
    it.add(kit.join(lattice(W, H, st, y0, th=0.02, d=0.3, z=z), 'bars'), wood, 1.7)
    it.add(box((0, y0 + H / 2, z - 0.16), (0.82, H, 0.02)), paint('#231a14', 'wood'), 0.3)
    skins = [paint(c, 'cloth', wash=0.95, vary=0.12) for c in ('#d2c096', '#b89c6a', '#c6b48c')]
    rnd = random.Random(7)
    lot, ends, reds = Lot(), [], []

    def scroll(c, r, L, d, m):
        o = limb((0, -L / 2, 0), (0, L / 2, 0), r, r, seg=12, rings=2)
        kit.deform(o, lambda p: (p[0], max(-L / 2, min(L / 2, p[1])), p[2]))
        end = tube([(math.cos(q * 0.9) * r * (0.12 + 0.075 * q), L / 2, math.sin(q * 0.9) * r * (0.12 + 0.075 * q)) for q in range(12)], r * 0.07, seg=5, samples=2)
        tie = ring((0, 0.0, 0), r * 1.03, 0.0065, seg=14, rseg=5, flat=1.5)
        for q in (o, end, tie):
            kit.aim(q, d, at=c)
        lot.put(m, o)
        ends.append(end)
        reds.append(tie)
    k = 0
    for j in range(1, 6):
        for i in range(6):
            if (i + j) % 2 == 0:
                continue
            x, y = i * st / 2, j * st / 2
            if not (0.03 < x < W - 0.03 and 0.05 < y < H - 0.05):
                continue
            for q in range(rnd.choice((1, 2, 3, 3))):  # up to three to a hole
                dx, dy = ((0, -0.035), (-0.036, 0.026), (0.036, 0.026))[q]
                r = rnd.uniform(0.028, 0.035)
                scroll((x - W / 2 + dx, y0 + y + dy, z + 0.02 + rnd.uniform(-0.02, 0.07)), r, 0.3, (rnd.uniform(-0.05, 0.05), rnd.uniform(-0.03, 0.05), 1), skins[k % 3])
                k += 1
    # tags hang from some, and seals
    tags = [box((x, y, z + 0.215), (0.035, 0.055, 0.006), rot=(0.1, 0, a)) for x, y, a in ((-0.26, 0.36, 0.1), (0.14, 0.5, -0.15), (-0.12, 0.78, 0.05), (0.27, 0.35, 0.2), (0.27, 0.8, -0.05), (0.0, 0.33, -0.1))]
    it.add(kit.join(tags, 'tags'), paint('#e0d4b4', 'cloth', wash=0.5), 0.8)
    it.add(kit.join([tube([(x, y + 0.025, z + 0.215), (x, y + 0.06, z + 0.19)], 0.003, seg=4, samples=1) for x, y in ((-0.26, 0.36), (0.14, 0.5), (-0.12, 0.78), (0.27, 0.35), (0.27, 0.8), (0.0, 0.33))], 'strings'), paint('#3a2418', 'cloth'), 0.4)
    # a few on the floor, one of them unrolled
    scroll((-0.24, 0.035, 0.24), 0.034, 0.34, (1, 0, 0.35), skins[0])
    scroll((-0.17, 0.034, 0.36), 0.033, 0.3, (1, 0, -0.12), skins[1])
    lot.pour(it, 1.3)
    it.add(kit.join(ends, 'swirls'), paint('#5a452a', 'cloth', wash=0.6), 0.0)
    it.add(kit.join(reds, 'ties'), paint('#8a2420', 'cloth', wash=0.7), 0.0)
    page = sheet(lambda u, v: (0.1 + 0.26 * u + 0.012 * math.sin(v * 5), 0.012 + (0.045 * max(0, v - 0.8) / 0.2) + 0.03 * max(0, 0.12 - v) / 0.12, 0.13 + 0.31 * v), 6, 20, 0.009)
    it.add(page, skins[2], 0.7)
    it.add(kit.join([box((0.23, 0.019, 0.2 + i * 0.028), (0.18 - 0.05 * (i % 3 == 2), 0.005, 0.007)) for i in range(6)], 'lines'), paint('#33241a', 'cloth', wash=0, edge=0), 0.0)
    it.add(lathe([(0, 0), (0.032, 0), (0.027, 0.012), (0, 0.014)], c=(0.31, 0.016, 0.395), seg=14), paint('#9a1f1c', 'gem', rough=0.4), 0.3)
    it.finish()


def lantern(c, s=1.0):
    """A small storm lantern hanging from the point c: (iron, light)."""
    y = -0.23
    dark = [ring((0, -0.02, 0), 0.022, 0.0055, rot=(math.pi / 2, 0, 0), seg=12, rseg=5), lathe([(0, y + 0.2), (0.016, y + 0.19), (0.03, y + 0.165), (0.062, y + 0.14), (0.06, y + 0.13), (0, y + 0.135)], seg=6), lathe([(0, y - 0.01), (0.056, y - 0.01), (0.056, y + 0.012), (0, y + 0.016)], seg=6)]
    dark += [limb((math.cos(a) * 0.05, y, math.sin(a) * 0.05), (math.cos(a) * 0.052, y + 0.14, math.sin(a) * 0.052), 0.0055, 0.0055, seg=5, rings=2) for a in [i / 6 * TAU for i in range(6)]]
    fire = lathe([(0, 0.0), (0.03, 0.005), (0.036, 0.05), (0.024, 0.1), (0, 0.12)], c=(0, y + 0.012, 0), seg=10)
    return [kit.transform(o, scale=s, at=c) for o in (kit.join(dark, 'lantern'), fire)]


@recipe('bookcase_ladder')
def bookcase_ladder():
    it = Piece('bookcase_ladder', tris=4800, turn=(0, 0, 0.32))
    wood = paint('#5a3d26', 'wood', edge=0.7, wash=0.9)
    z, D, ys = -0.29, 0.29, (0.1, 0.39, 0.68, 0.97)
    H = 1.28
    shelves(it, 1.76, H, D, ys, wood, z, crown=0.07)
    zf = z + D / 2
    it.add(kit.join([box((0, H / 2, z), (0.04, H, D - 0.01), bevel=0.008), box((0, 0.04, zf), (1.76, 0.08, 0.03), bevel=0.008)], 'middle'), wood, 0.7)
    it.add(kit.join([limb((-0.88, 1.15, zf + 0.05), (0.88, 1.15, zf + 0.05), 0.012, 0.012, seg=8, rings=2)] + [box((x, 1.15, zf + 0.025), (0.03, 0.03, 0.06), bevel=0.005, bseg=1) for x in (-0.86, 0, 0.86)], 'rail'), brass(), 0.8)
    rnd = random.Random(33)
    lot, flat = Lot(), Lot()
    for i, y in enumerate(ys):
        shelved(lot, flat, -0.82, -0.03, y, z + 0.02, 0.19, 0.225, rnd, fill=(1, 0.95, 0.7, 0.96)[i])
        shelved(lot, flat, 0.03, 0.82, y, z + 0.02, 0.19, 0.225, rnd, fill=(0.75, 1, 0.98, 0.6)[i])
    heaped(lot, (0.72, 0.125, z + 0.04), (0.15, 0.045, 0.2), 1.5, color=COVERS[2])
    heaped(lot, (0.72, 0.17, z + 0.04), (0.14, 0.04, 0.18), 1.3, color=COVERS[0])
    heaped(lot, (0.66, 0.995, z + 0.04), (0.15, 0.045, 0.2), 1.7, color=COVERS[1])
    lot.pour(it, 1.0)
    flat.pour(it, 0.0)
    # the ladder rolls on the rail; its foot stands in the room
    a, b = 0.36, 0.58
    zz = lambda y: 0.2 + (zf + 0.07 - 0.2) * y / 1.17
    it.add(kit.join([limb((x, 0.02, zz(0.02)), (x, 1.21, zz(1.21)), 0.02, 0.018, seg=8, rings=3) for x in (a, b)] + [limb((a, y, zz(y)), (b, y, zz(y)), 0.014, 0.014, seg=7, rings=2) for y in (0.17, 0.34, 0.51, 0.68, 0.85, 1.02)], 'ladder'), paint('#94703f', 'wood', wash=0.9), 1.6)
    it.add(kit.join([ring((x, 1.17, zf + 0.06), 0.024, 0.008, rot=(0, 0, math.pi / 2), seg=12, rseg=5) for x in (a, b)] + [ring((x, 0.022, zz(0) + 0.0), 0.02, 0.01, rot=(0, 0, math.pi / 2), seg=12, rseg=5) for x in (a, b)], 'wheels'), brass(), 0.6)
    dark, fire = lantern((0.44, 0.5, zz(0.51) + 0.035), 1.05)
    it.add(dark, iron(), 1.0)
    it.add(fire, paint('#ffb850', 'glow', emit=1.4), 0.5)
    it.finish()


@recipe('lectern')
def lectern():
    it = Piece('lectern', tris=3800, turn=(0, 0, 0.35))
    gold_ = paint('#a87f3e', 'metal', rough=0.42, wash=1.0, vary=0.1)
    rock = paint(DARK, 'stone', wash=0.9)
    it.add(kit.join([stone((0, 0.04, 0), (0.56, 0.08, 0.56), seed=2)], 'step'), rock, 0.6)
    it.add(kit.shade_flat(lathe([(0, 0.08), (0.2, 0.08), (0.2, 0.12), (0.13, 0.15), (0.1, 0.17), (0, 0.17)], seg=8)), gold_, 0.6)
    it.add(lathe([(0, 0.16), (0.09, 0.16), (0.055, 0.21), (0.05, 0.27), (0.09, 0.31), (0.05, 0.35), (0.042, 0.44), (0.08, 0.475), (0.1, 0.5), (0, 0.51)], seg=20), gold_, 0.8)
    it.add(kit.noise_displace(ball((0, 0.55, 0), 0.075), 0.006, 0.05, 2), gold_, 0.5)  # the globe it perches on
    # the eagle stands behind the book: its head over the top edge, its wings spread to either side of it
    ez = -0.1
    body = kit.fuse([limb((0, 0.64, ez + 0.04), (0, 0.92, ez - 0.02), 0.07, 0.085, sq=0.9), limb((0, 0.94, ez - 0.02), (0, 1.1, ez + 0.01), 0.066, 0.05), ball((0, 1.13, ez + 0.03), 0.062, sq=(0.95, 0.9, 1.1)), limb((0, 1.135, ez + 0.07), (0, 1.1, ez + 0.15), 0.031, 0.012), limb((0, 1.1, ez + 0.145), (0, 1.075, ez + 0.145), 0.013, 0.006), limb((0, 0.64, ez), (0, 0.5, ez - 0.09), 0.05, 0.035, sq=0.6)] + [limb((s * 0.045, 1.165, ez + 0.06), (s * 0.02, 1.15, ez + 0.1), 0.014, 0.01) for s in (-1, 1)], 0.0085, 1)
    it.add(body, gold_, 1.5)
    ruff = [limb((math.sin(a) * 0.06, 1.05 - 0.05 * j, ez + 0.0 + math.cos(a) * 0.06), (math.sin(a) * 0.085, 0.99 - 0.05 * j, ez - 0.0 + math.cos(a) * 0.088), 0.02, 0.008, sq=0.6, seg=6, rings=2) for j in range(2) for a in [i / 9 * TAU + j * 0.35 for i in range(9)]]
    it.add(kit.join(ruff, 'ruff'), gold_, 1.0)
    it.add(kit.join([ball((s * 0.043, 1.14, ez + 0.073), 0.0125, sub=2) for s in (-1, 1)], 'eyes'), paint('#1a120c', 'gem'), 0.3)
    it.add(kit.join([tube([(s * 0.04, 0.66, ez + 0.06), (s * 0.04, 0.62, ez + 0.12), (s * 0.04 + d * 0.025, 0.585, 0.06 - 0.01 * abs(d)), (s * 0.04 + d * 0.035, 0.54, 0.07)], [0.02, 0.016, 0.012, 0.003], seg=6, samples=3) for s in (-1, 1) for d in (-1, 0, 1)], 'claws'), gold_, 0.7)
    wings = []
    for s in (-1, 1):
        sh, wr = (s * 0.07, 0.93, ez - 0.02), (s * 0.27, 1.13, ez - 0.01)
        wings.append(tube([sh, (s * 0.15, 1.05, ez), wr, (s * 0.33, 1.12, ez)], [0.04, 0.038, 0.034, 0.016], seg=9, samples=4))
        # long feathers from the wrist, shorter ones along the arm; each overlaps the next
        for i in range(11):
            t = i / 10
            b = lerp((s * 0.31, 1.13, ez), (s * 0.1, 0.96, ez), t)
            a = 1.28 - 1.12 * t
            l = 0.17 + 0.2 * math.sin(0.5 + t * 2.0)
            if abs(b[0] + s * math.sin(a) * l) > 0.455:
                l = (0.455 - abs(b[0])) / math.sin(a)
            wings.append(limb(b, add(b, (s * math.sin(a) * l, -math.cos(a) * l, 0.012 * (i % 2))), 0.034, 0.018, sq=0.32, seg=7, rings=4))
        for i in range(7):
            t = i / 6
            b = lerp((s * 0.29, 1.125, ez + 0.022), (s * 0.1, 0.97, ez + 0.022), t)
            a = 1.1 - 1.0 * t
            wings.append(limb(b, add(b, (s * math.sin(a) * 0.12, -math.cos(a) * 0.12, 0.004)), 0.03, 0.017, sq=0.32, seg=7, rings=3))
    it.add(kit.join(wings, 'wings'), gold_, 2.6)
    # the book rests against its breast, sloping to the room
    tip, at = 0.72, (0, 0.84, 0.12)
    lot = Lot()
    spread(lot, at, 0.5, 0.33, 0, tip, '#4a1f22', 0.032)
    lot.pour(it, 1.0)
    face = lambda x, y, zz: kit.F(kit.rot_f((tip, 0, 0)) @ kit.V((x, y, zz)))
    cap = [box((-0.19, 0.056, -0.105), (0.05, 0.006, 0.05), rot=(0, 0, 0.1))]
    it.add(kit.transform(kit.join(cap, 'capital'), rot=(tip, 0, 0), at=at), paint('#8a2420', 'cloth', wash=0.3), 0.0)
    p = [add(at, face(0.03, 0.045, 0.05)), add(at, face(0.035, 0.05, 0.16)), add(at, face(0.04, 0.01, 0.21))]
    ribbon = tube([*p, add(p[2], (0.004, -0.09, 0.012)), add(p[2], (-0.012, -0.2, 0.0)), add(p[2], (0.006, -0.27, 0.01))], 0.017, sq=0.2, seg=6, samples=4)
    it.add(ribbon, paint('#a02a26', 'cloth', wash=0.6), 0.8)
    it.finish()


def quill(at, d, L=0.22, color='#d8ccb0'):
    """A feather pen standing with its nib at `at`."""
    stem = tube([(0, 0, 0), (0.0, L * 0.5, 0), (0.02, L, 0)], [0.0035, 0.004, 0.0015], seg=5, samples=2)
    vane = slab(lambda u, v: ((u - 0.5) * 0.045 * math.sin(math.pi * min(1, 0.12 + v)) ** 0.7 + 0.02 * (0.3 + 0.7 * v) ** 2, L * (0.32 + 0.7 * v) - 0.03 * abs(u - 0.5)), lambda u, v: 0.013, 4, 8)
    return [(paint('#8a7a5a', 'bone'), kit.aim(stem, d, at=at)), (paint(color, 'fur', wash=0.6), kit.aim(vane, d, at=at))]


@recipe('writing_desk')
def writing_desk():
    it = Piece('writing_desk', tris=4400, turn=(0, 0, 0.4))
    wood, dark = paint('#6d4a2c', 'wood', wash=0.9, dirt=0.25), paint(BLACKWOOD, 'wood', edge=0.7)
    z = -0.16
    it.add(kit.join([box((s * 0.37, 0.24, z + k * 0.19), (0.055, 0.48, 0.055), bevel=0.01) for s in (-1, 1) for k in (-1, 1)] + [box((0, 0.09, z - 0.19), (0.72, 0.045, 0.035), bevel=0.008)] + [box((s * 0.37, 0.09, z), (0.035, 0.045, 0.36), bevel=0.008) for s in (-1, 1)], 'legs'), wood, 0.9)
    # a slope over a chest of paper
    side = [(-0.24, 0.0), (0.24, 0.0), (0.24, 0.06), (-0.14, 0.24), (-0.24, 0.24)]
    it.add(plate([(-x, y) for x, y in side][::-1], 0.8, at=(0, 0.45, z), rot=(0, math.pi / 2, 0), bevel=0.008), wood, 0.9)
    tip = math.atan2(0.18, 0.38)
    on = lambda x, q, h=0.0: (x, 0.695 - 0.18 * q + h * math.cos(tip), z - 0.14 + 0.38 * q + h * math.sin(tip))
    top = box((0, 0, 0), (0.86, 0.022, 0.46), rot=(tip, 0, 0), bevel=0.006)
    it.add(kit.transform(top, at=on(0, 0.52, 0.006)), dark, 0.7)
    it.add(box(on(0, 1.04, 0.022), (0.86, 0.04, 0.02), rot=(tip, 0, 0), bevel=0.005), dark, 0.4)
    it.add(box((0, 0.7, z - 0.195), (0.86, 0.022, 0.12), bevel=0.006), dark, 0.5)
    # the page: copied to the middle, the rest bare; the book it is copied from
    lay = lambda o, x, q, h, turn=0.0: kit.transform(kit.transform(kit.transform(o, rot=(0, turn, 0)), rot=(tip, 0, 0)), at=on(x, q, h))
    it.add(lay(sheet(lambda u, v: ((u - 0.5) * 0.27, 0.004 + 0.02 * max(0, v - 0.86) / 0.14, (v - 0.5) * 0.36), 6, 14, 0.007), 0.16, 0.5, 0.018, -0.06), paint('#ddd0ac', 'cloth', wash=0.7), 0.8)
    ink = paint('#2a1c14', 'cloth', wash=0, edge=0)
    rnd = random.Random(3)
    it.add(kit.join([lay(box((-0.012 - w / 2 + 0.1, 0.006, -0.14 + i * 0.022), (w, 0.005, 0.0085)), 0.16, 0.5, 0.018, -0.06) for i, w in enumerate((0.13, 0.2, 0.2, 0.19, 0.2, 0.2, 0.12))], 'writing'), ink, 0.0)
    it.add(lay(box((-0.085, 0.006, -0.128), (0.045, 0.006, 0.05)), 0.16, 0.5, 0.018, -0.06), paint('#9a2a22', 'cloth', wash=0.2), 0.0)
    lot = Lot()
    spread(lot, (0, 0, 0), 0.32, 0.23, 0, 0, COVERS[1], 0.026)
    for o in lot.all():
        lay(o, -0.2, 0.42, 0.016, 0.1)
    lot.pour(it, 0.8)
    # inkwells, quills
    glass = paint('#23262c', 'gem', rough=0.2)
    it.add(kit.join([lathe([(0, 0), (0.034, 0), (0.036, 0.03), (0.02, 0.042), (0.024, 0.052), (0.015, 0.052), (0, 0.04)], c=(x, 0.71, z - 0.2), seg=14) for x in (0.12, 0.22)] + [lathe([(0, 0), (0.034, 0), (0.036, 0.03), (0.02, 0.042), (0.024, 0.052), (0, 0.045)], c=(0.32, 0.71, z - 0.19), seg=14)], 'wells'), glass, 0.9)
    pens = Lot()
    for p, d, L, c in (((0.12, 0.735, z - 0.2), (-0.35, 1, 0.15), 0.27, '#e2dac4'), ((0.22, 0.735, z - 0.2), (0.4, 1, 0.1), 0.25, '#6a625a'), (on(0.24, 0.74, 0.03), (0.5, 0.1, 0.45), 0.2, '#e2dac4')):
        for m, o in quill(p, d, L, c):
            pens.put(m, o)
    pens.pour(it, 0.9)
    it.add(kit.join([splat(on(0.27, 0.8, 0.022), 0.035, 3, 1, 0.1), splat(on(0.32, 0.9, 0.022), 0.015, 4, 1, 0.1)], 'blots'), ink, 0.0)
    f.candle(it, (-0.34, 0.71, z - 0.19), 0.085, 0.02)
    it.add(splat((-0.34, 0.712, z - 0.19), 0.045, 2, 1, 0.12), paint('#e2d6b8', 'skin', rough=0.45), 0.3)
    # the stool, and what he threw away
    it.add(lathe([(0, 0.232), (0.13, 0.232), (0.135, 0.25), (0.125, 0.268), (0, 0.262)], c=(-0.08, 0, 0.29), seg=22), wood, 0.6)
    it.add(kit.join([limb((-0.08 + math.cos(b) * 0.07, 0.24, 0.29 + math.sin(b) * 0.07), (-0.08 + math.cos(b) * 0.12, 0.0, 0.29 + math.sin(b) * 0.12), 0.017, 0.014, seg=7, rings=2) for b in (0.4, 0.4 + TAU / 3, 0.4 + 2 * TAU / 3)], 'stool'), wood, 0.6)
    it.add(kit.join([kit.shade_flat(kit.noise_displace(ball((x, 0.035, zz), 0.042, sub=2), 0.03, 0.03, i)) for i, (x, zz) in enumerate(((0.3, 0.33), (0.22, 0.24), (-0.36, 0.36)))], 'crumpled'), paint('#ddd0ac', 'cloth', wash=0.9), 0.7)
    it.finish()


@recipe('map_table')
def map_table():
    it = Piece('map_table', tris=4600, turn=(0, 0, 0.35))
    wood = paint(OAK, 'wood', dirt=0.3)
    it.add(f.boards((0, 0.44, 0), (1.76, 0.045, 0.82), 5, seed=12), wood, 1.0)
    for s in (-1, 1):
        it.add(kit.join([box((s * 0.68, 0.22, 0), (0.09, 0.53, 0.09), rot=(k * 0.66, 0, 0), bevel=0.012) for k in (-1, 1)] + [box((s * 0.68, 0.4, 0), (0.1, 0.05, 0.7), bevel=0.012)], 'cross'), wood, 0.7)
    it.add(box((0, 0.22, 0), (1.36, 0.06, 0.05), bevel=0.012), wood, 0.4)
    y = 0.465

    def chart(w, d, at, turn, curl, color, seed):
        """A map that will not lie flat: `curl` = which ends roll up (left, right)."""
        def fn(u, v):
            x = (u - 0.5) * w
            up = 0.0
            for s, k in ((-1, curl[0]), (1, curl[1])):
                e = max(0, s * x - (w / 2 - 0.085))
                if k and e > 0:
                    a = e / 0.03
                    x = s * (w / 2 - 0.085 + 0.03 * math.sin(a))
                    up = 0.03 * (1 - math.cos(a))
            return (x, 0.005 + up + 0.004 * math.sin(u * 9 + v * 7 + seed), (v - 0.5) * d)
        o = sheet(fn, 44, 8, 0.007)
        it.add(kit.transform(o, rot=(0, turn, 0), at=at), paint(color, 'cloth', wash=0.85, vary=0.14), 1.2)
        return lambda x, z, h=0.0: add(at, (math.cos(turn) * x + math.sin(turn) * z, 0.009 + h, -math.sin(turn) * x + math.cos(turn) * z))
    p = chart(0.92, 0.6, (-0.12, y, 0.04), 0.07, (True, True), '#d0b987', 1)
    q = chart(0.5, 0.4, (0.58, y + 0.004, -0.12), -0.3, (False, True), '#b9a06c', 2)
    ink, sea = paint('#4a3020', 'cloth', wash=0, edge=0), paint('#5f8084', 'cloth', wash=0.4, vary=0.16)
    # a coast, a river, mountains, a dotted road to a red cross
    it.add(kit.join([tube([p(x, z) for x, z in ((-0.35, -0.24), (-0.26, -0.12), (-0.3, 0.0), (-0.18, 0.08), (-0.2, 0.2), (-0.1, 0.28))], 0.006, seg=5, samples=4), tube([p(x, z) for x, z in ((0.3, -0.26), (0.18, -0.14), (0.2, -0.02), (0.05, 0.03), (-0.17, 0.08))], 0.005, seg=5, samples=4)] + [tube([p(x - 0.028, z + 0.018), p(x, z - 0.03), p(x + 0.028, z + 0.018)], 0.005, seg=5, samples=1) for x, z in ((0.02, -0.17), (0.08, -0.13), (-0.05, -0.13), (0.03, -0.09), (0.27, 0.05), (0.33, 0.09))] + [ball(p(-0.08 + 0.05 * i, 0.17 - 0.02 * math.sin(i)), 0.007, sub=1) for i in range(8)], 'drawing'), ink, 0.0)
    blot = kit.noise_displace(ball((0, 0, 0), 0.13, sq=(0.62, 0.05, 1.7), sub=4), 0.04, 0.1, 3)
    it.add(kit.transform(blot, rot=(0, 0.35, 0), at=p(-0.3, 0.08, -0.003)), sea, 0.0)
    it.add(kit.join([box(p(0.33, 0.17), (0.075, 0.008, 0.016), rot=(0, a, 0)) for a in (0.85, -0.72)], 'cross_'), paint('#a02a22', 'cloth', wash=0, edge=0), 0.0)
    it.add(kit.transform(on_top('compass', (0, 0, 0), 0.085, 0.005), rot=(0, 0.1, 0), at=q(-0.08, 0.05)), ink, 0.0)
    it.add(kit.join([tube([q(-0.18, z), q(0.12, z)], 0.003, seg=4, samples=1) for z in (-0.12, -0.06, 0.12)] + [tube([q(x, -0.15), q(x, 0.15)], 0.003, seg=4, samples=1) for x in (-0.16, 0.04)], 'grid'), ink, 0.0)
    # stones hold the corners
    it.add(kit.join([f.boulder(add(c, (0, 0.022, 0)), r, seed=i + 3, n=13) for i, (c, r) in enumerate(((p(-0.3, -0.24), 0.05), (p(-0.32, 0.25), 0.042), (p(0.32, -0.24), 0.045), (p(0.31, 0.26), 0.05), (q(-0.19, -0.14), 0.04)))], 'stones'), paint('#6f6a64', 'stone', wash=0.95), 1.0)
    # the dividers, walking along the road
    a, b, t = p(0.03, 0.13), p(0.17, 0.15), p(0.1, 0.12, 0.24)
    it.add(kit.join([tube([t, lerp(t, k, 0.55), k], [0.013, 0.01, 0.002], seg=7, samples=2) for k in (a, b)] + [ball(t, 0.021), limb(t, add(t, (0, 0.045, 0)), 0.008, 0.007, seg=7, rings=2)], 'dividers'), brass(), 1.0)
    # rolled ones in the corner, a skull for a candlestick
    it.add(kit.join([limb((0.36, y + 0.03 + 0.0 * i, 0.22 + 0.066 * i), (0.82, y + 0.03, 0.2 + 0.066 * i), 0.031, 0.031, seg=11, rings=2) for i in range(3)] + [limb((0.42, y + 0.086, 0.25), (0.84, y + 0.086, 0.27), 0.03, 0.03, seg=11, rings=2)], 'rolls'), paint('#c2ab78', 'cloth', wash=1.0, vary=0.12), 1.0)
    it.add(kit.join([ring((x, yy, zz), 0.0325, 0.0055, rot=(0, 0, math.pi / 2), seg=14, rseg=5) for x, yy, zz in ((0.55, y + 0.03, 0.214), (0.62, y + 0.03, 0.276), (0.58, y + 0.03, 0.342), (0.6, y + 0.086, 0.26))], 'ties'), paint('#8a2420', 'cloth'), 0.0)
    f.skull(it, (-0.74, y + 0.088, -0.2), 0.085, rot=(0, 0.45, 0), jaw=False, detail=0.9)
    f.candle(it, (-0.745, y + 0.165, -0.21), 0.1, 0.021)
    it.add(kit.join([tube([(-0.74 + math.cos(a) * 0.02, y + 0.175, -0.21 + math.sin(a) * 0.02), (-0.74 + math.cos(a) * 0.062, y + 0.155, -0.205 + math.sin(a) * 0.062), (-0.74 + math.cos(a) * 0.086, y + 0.1 - 0.03 * (i % 2), -0.2 + math.sin(a) * 0.088)], [0.011, 0.008, 0.004], seg=6, samples=3) for i, a in enumerate((0.3, 2.6, 4.4))], 'wax'), paint('#e2d6b8', 'skin', rough=0.45, wash=0.5), 0.5)
    it.finish()


@recipe('globe_stand')
def globe_stand():
    it = Piece('globe_stand', tris=4200, turn=(0, 0, 0.35))
    wood, gold_ = paint('#4a2f1f', 'wood', edge=0.8), brass(wash=1.0)
    c, R = (0, 0.74, 0), 0.31
    for i in range(3):
        a = i / 3 * TAU + 0.35
        k, s = math.cos(a), math.sin(a)
        it.add(tube([(k * 0.4, 0.74, s * 0.4), (k * 0.41, 0.62, s * 0.41), (k * 0.33, 0.42, s * 0.33), (k * 0.14, 0.3, s * 0.14), (k * 0.12, 0.2, s * 0.12), (k * 0.27, 0.07, s * 0.27), (k * 0.36, 0.03, s * 0.36)], [0.02, 0.024, 0.026, 0.028, 0.026, 0.024, 0.032], seg=9, samples=4), wood, 0.9)
    it.add(lathe([(0, 0.17), (0.05, 0.18), (0.11, 0.24), (0.1, 0.31), (0.04, 0.35), (0.03, 0.4), (0, 0.41)], seg=20), wood, 0.7)
    # the horizon ring, marked, and the meridian
    it.add(lathe([(R + 0.035, 0.012), (R + 0.115, 0.012), (R + 0.115, -0.014), (R + 0.035, -0.014), (R + 0.035, 0.012)], c=c, seg=48), wood, 1.0)
    it.add(kit.join([box((math.cos(a) * (R + 0.075), c[1] + 0.013, math.sin(a) * (R + 0.075)), (0.05 if i % 3 else 0.075, 0.004, 0.008), rot=(0, -a, 0)) for i, a in enumerate([j / 36 * TAU for j in range(36)])], 'degrees'), gold_, 0.0)
    tilt = 0.41
    it.add(kit.transform(ring((0, 0, 0), R + 0.02, 0.0105, rot=(math.pi / 2, 0, 0), seg=52, rseg=7, flat=1.4), rot=(0, 0, -tilt), at=c), gold_, 1.0)
    # the sky, turning
    m = 'globe'
    it.pivot(m, c)
    ax = lambda o: kit.transform(o, rot=(0, 0, 0), at=c)
    it.add(ax(ball((0, 0, 0), R, sub=5)), paint('#20344f', 'metal', rough=0.42, metal=0.35, wash=0.7, vary=0.2), 1.6, move=m)
    it.add(ax(kit.join([ring((0, y, 0), math.sqrt(R * R - y * y) + 0.0015, 0.0052 if y else 0.008, seg=48, rseg=5) for y in (-0.2, 0, 0.2)] + [kit.transform(ring((0, 0, 0), R + 0.0015, 0.004, rot=(math.pi / 2, 0, 0), seg=48, rseg=5), rot=(0, a, 0)) for a in (0, TAU / 6, TAU / 3)], 'lines')), gold_, 0.0, move=m)
    rnd = random.Random(17)
    stars, signs = [], []
    at = lambda lon, lat, r=R: (math.cos(lon) * math.cos(lat) * r, math.sin(lat) * r, math.sin(lon) * math.cos(lat) * r)
    for lon0, lat0, shape in ((1.2, 0.35, ((-0.3, 0.2), (-0.12, 0.3), (0.08, 0.2), (0.25, 0.28), (0.2, 0.0), (0.02, -0.1), (0.08, 0.2))), (2.4, -0.3, ((-0.25, 0.25), (0, 0), (0.25, 0.25), (0, 0), (0.05, -0.3))), (3.6, 0.3, ((-0.3, 0), (-0.1, 0.2), (0.12, 0.05), (0.3, 0.25), (0.35, 0.0))), (4.7, -0.25, ((-0.2, -0.2), (0.2, -0.2), (0.0, 0.25), (-0.2, -0.2))), (5.7, 0.35, ((-0.3, 0.2), (0.3, -0.2), (0.1, 0.0), (-0.15, -0.25), (0.25, 0.25))), (0.2, -0.3, ((-0.3, 0.1), (-0.1, -0.12), (0.12, 0.1), (0.3, -0.1)))):
        pts = [at(lon0 + x / math.cos(lat0), lat0 + y, R + 0.001) for x, y in shape]
        signs.append(tube(pts, 0.0042, seg=5, samples=1))
        stars += [kit.shade_flat(ball(p, rnd.uniform(0.012, 0.018), sub=1)) for p in set(pts)]
    stars += [ball(at(rnd.uniform(0, TAU), rnd.uniform(-1.2, 1.2)), rnd.uniform(0.005, 0.009), sub=1) for _ in range(60)]
    it.add(ax(kit.join(stars, 'stars')), paint('#f0d58c', 'metal', rough=0.3), 0.0, move=m)
    it.add(ax(kit.join(signs, 'signs')), gold_, 0.0, move=m)
    it.add(kit.join([lathe([(0, 0), (0.026, 0), (0.02, 0.03), (0.008, 0.05), (0, 0.055)], c=(0, c[1] + R, 0), seg=12), lathe([(0, 0), (0.022, 0), (0.022, -0.03), (0, -0.04)], c=(0, c[1] - R, 0), seg=12)], 'poles'), gold_, 0.5)
    it.finish()


@recipe('telescope')
def telescope():
    it = Piece('telescope', tris=3400, turn=(0, 0, 0.45))
    gold_, wood, hide = brass(wash=1.0), paint('#5a3a24', 'wood', edge=0.8), paint('#4a2a1e', 'leather', wash=1.0)
    legs = [limb((math.cos(a) * 0.05, 0.6, math.sin(a) * 0.05), (math.cos(a) * 0.38, 0.0, math.sin(a) * 0.38), 0.022, 0.017, seg=8) for a in (1.1, 1.1 + TAU / 3, 1.1 + 2 * TAU / 3)]
    it.add(kit.join(legs, 'legs'), wood, 1.0)
    it.add(kit.join([limb((math.cos(a) * 0.36, 0.05, math.sin(a) * 0.36), (math.cos(a) * 0.38, 0.0, math.sin(a) * 0.38), 0.023, 0.014, seg=8, rings=2) for a in (1.1, 1.1 + TAU / 3, 1.1 + 2 * TAU / 3)] + [lathe([(0, 0.55), (0.06, 0.56), (0.075, 0.6), (0.05, 0.64), (0.025, 0.66), (0.025, 0.72), (0, 0.72)], seg=18)] + [box((s * 0.075, 0.76, 0), (0.016, 0.13, 0.05), bevel=0.005) for s in (-1, 1)] + [box((0, 0.7, 0), (0.17, 0.02, 0.05), bevel=0.005)], 'mount'), gold_, 0.9)
    # the tube, up at the ceiling
    d = kit.norm((0.72, 0.78, -0.12))
    o = (0, 0.79, 0)
    P = lambda t: add(o, kit.mul(d, t))
    it.add(kit.join([kit.aim(lathe(pr, seg=24), d, at=o) for pr in ([(0, 0.52), (0.062, 0.52), (0.07, 0.545), (0.085, 0.55), (0.085, 0.46), (0.07, 0.44), (0.066, 0.12), (0.072, 0.1), (0.072, 0.07), (0, 0.07)], [(0, -0.12), (0.064, -0.12), (0.069, -0.1), (0.064, -0.07), (0, -0.07)], [(0, -0.4), (0.028, -0.4), (0.036, -0.395), (0.036, -0.37), (0.022, -0.36), (0.022, -0.3), (0.042, -0.29), (0.044, -0.27), (0.04, -0.12), (0, -0.12)])], 'tube'), gold_, 1.4)
    it.add(kit.aim(lathe([(0, -0.08), (0.066, -0.08), (0.068, 0.08), (0, 0.08)], seg=24), d, at=o), hide, 0.6)
    it.add(kit.aim(lathe([(0, 0.555), (0.05, 0.55), (0.07, 0.535), (0, 0.53)], seg=20), d, at=o), paint('#7fa8b8', 'gem', rough=0.08), 0.3)
    it.add(kit.join([kit.aim(limb((0.085, -0.02, 0.02), (0.085, 0.2, 0.02), 0.014, 0.012, seg=8, rings=2), d, at=o), ball((0.1, 0.78, 0.0), 0.024), ball((-0.1, 0.78, 0.0), 0.024)], 'finder'), gold_, 0.6)
    it.add(kit.aim(on_front('sun', (0, 0.3, 0.069), 0.035, 0.0035), d, at=o), hide, 0.0)
    # his notes on the floor: he had been drawing the damp up there
    page = kit.transform(sheet(lambda u, v: ((u - 0.5) * 0.24, 0.006 + 0.02 * (2 * u - 1) ** 4, (v - 0.5) * 0.3), 10, 6, 0.007), rot=(0, 0.5, 0), at=(-0.13, 0.0, 0.2))
    it.add(page, paper(), 0.6)
    it.add(kit.transform(on_top('compass', (0, 0.012, 0), 0.08, 0.004), rot=(0, 0.5, 0), at=(-0.13, 0, 0.2)), paint('#33241a', 'cloth', wash=0, edge=0), 0.0)
    it.add(chain([P(-0.2), add(P(-0.25), (0.02, -0.12, 0.05)), add(P(-0.3), (0.02, -0.2, 0.02))], 0.036, 0.024, 0.0045), gold_, 0.5)
    it.add(lathe([(0, 0), (0.04, 0.0), (0.04, 0.02), (0, 0.024)], c=add(P(-0.3), (0.02, -0.21, 0.02)), rot=(1.4, 0, 0.3), seg=14), gold_, 0.3)
    it.finish()


@recipe('book_stack')
def book_stack():
    it = Piece('book_stack', tris=4600)
    lot = Lot()
    rnd = random.Random(19)
    tops = []
    for x, z, n, lean, big in ((-0.2, -0.14, 17, (0.1, 0.05), 1.0), (0.2, -0.17, 13, (-0.07, 0.03), 1.05), (0.03, 0.2, 9, (0.03, -0.1), 0.95)):
        y = 0.0
        dx = dz = 0.0
        for i in range(n):
            t = rnd.uniform(0.038, 0.07)
            k = big * (1 - 0.018 * i)
            q = y / 0.9
            # the pile bends: it leans more the higher it gets
            px = x + lean[0] * q * q * 1.6 + 0.022 * math.sin(i * 2.4 + x * 9)
            pz = z + lean[1] * q * q * 1.6 + 0.018 * math.cos(i * 1.9 + z * 9)
            heaped(lot, (px, y + t / 2, pz), (rnd.uniform(0.21, 0.27) * k, t, rnd.uniform(0.27, 0.33) * k), rnd.uniform(-0.35, 0.35) + (math.pi if rnd.random() < 0.5 else 0) + (1.2 if i % 5 == 2 else 0), (lean[1] * q * 0.35, -lean[0] * q * 0.35), COVERS[(i * 2 + n) % 5])
            y += t
        tops.append((px, y, pz))
    lot.pour(it, 1.5)
    # tea, still there
    c = add(tops[1], (0.0, 0.0, 0.03))
    ware = paint('#d8d2c2', 'bone', rough=0.3, wash=0.5)
    it.add(kit.join([lathe([(0, 0), (0.05, 0.002), (0.078, 0.014), (0.075, 0.018), (0.045, 0.008), (0, 0.007)], c=c, seg=22), lathe([(0, 0.008), (0.026, 0.008), (0.045, 0.035), (0.05, 0.07), (0.045, 0.07), (0.04, 0.04), (0, 0.045)], c=c, seg=20), tube([add(c, (0.047, 0.06, 0)), add(c, (0.08, 0.055, 0)), add(c, (0.072, 0.025, 0)), add(c, (0.038, 0.025, 0))], 0.006, seg=6, samples=3)], 'cup'), ware, 1.0)
    it.add(lathe([(0, 0.058), (0.043, 0.058), (0, 0.056)], c=c, seg=18), paint('#6a3a16', 'gem', rough=0.12), 0.2)
    it.add(kit.join([ring(add(c, (0, 0.052, 0)), 0.0475, 0.004, seg=20, rseg=5, flat=1.6)], 'band'), paint('#3a5a7a', 'gem', rough=0.3), 0.0)
    # one lies open on the lowest pile, spectacles on it
    more = Lot()
    spread(more, add(tops[2], (0, 0.002, 0.0)), 0.36, 0.25, 0.25, -0.06, COVERS[0])
    heaped(more, (-0.36, 0.028, 0.27), (0.17, 0.05, 0.22), 0.6, color=COVERS[3])
    heaped(more, (0.36, 0.08, 0.2), (0.19, 0.045, 0.25), 0.3, (0, 1.05), COVERS[1])
    more.pour(it, 0.8)
    g = add(tops[2], (0.09, 0.052, 0.04))
    it.add(kit.join([ring(add(g, (dx, 0.0, 0)), 0.027, 0.004, seg=16, rseg=5) for dx in (-0.032, 0.032)] + [tube([add(g, (-0.008, 0, 0)), add(g, (0.0, 0.01, 0)), add(g, (0.008, 0, 0))], 0.0035, seg=4)], 'glasses'), brass(), 0.5)
    it.add(kit.join([box(add(t, (0.02, -0.1 - 0.13 * i, 0.155)), (0.018, 0.11, 0.005), rot=(0.1, 0, 0.08)) for i, t in enumerate(tops[:2])], 'marks'), paint('#a02a26', 'cloth'), 0.5)
    it.finish()


def preserved(kind, c, r, h):
    """What floats in a jar at c: its shape, in a space r wide and h high."""
    P = lambda x, y, z: (c[0] + x * r, c[1] + y * h, c[2] + z * r)
    if kind == 'eye':
        o = [ball(P(0, 0.5, 0), r * 0.62), tube([P(0, 0.42, -0.5), P(0.3, 0.2, -0.4), P(-0.1, 0.05, 0.1)], [r * 0.16, r * 0.1, r * 0.03], seg=6)]
    elif kind == 'hand':
        o = [limb(P(0, 0.05, 0), P(0, 0.3, 0), r * 0.26, r * 0.3, seg=8), ball(P(0, 0.42, 0), r * 0.42, sq=(1, 1.1, 0.5))]
        o += [tube([P(x * 0.8, 0.52, 0), P(x * 1.15, 0.72, 0.12), P(x * 1.1, 0.9 - abs(x) * 0.25, 0.25)], [r * 0.12, r * 0.1, r * 0.07], seg=6) for x in (-0.38, -0.13, 0.13, 0.38)] + [tube([P(0.35, 0.35, 0), P(0.65, 0.5, 0.2)], [r * 0.13, r * 0.08], seg=6)]
    elif kind == 'squid':
        o = [ball(P(0, 0.66, 0), r * 0.5, sq=(0.85, 1.4, 0.85))] + [tube([P(math.cos(a) * 0.25, 0.45, math.sin(a) * 0.25), P(math.cos(a) * 0.55, 0.28, math.sin(a) * 0.55), P(math.cos(a + 0.6) * 0.45, 0.1, math.sin(a + 0.6) * 0.45)], [r * 0.13, r * 0.09, r * 0.03], seg=6) for a in [i / 7 * TAU for i in range(7)]]
    elif kind == 'brain':
        o = [kit.noise_displace(ball(P(0, 0.5, 0), r * 0.68, sq=(0.95, 0.85, 1.05), sub=4), r * 0.4, r * 0.35, 3), limb(P(0, 0.3, -0.2), P(0, 0.08, -0.2), r * 0.16, r * 0.08, seg=6)]
    elif kind == 'worm':
        o = [tube([P(math.cos(t * 1.25) * 0.55, 0.08 + 0.075 * t, math.sin(t * 1.25) * 0.55) for t in range(11)], [r * 0.06] + [r * 0.17] * 8 + [r * 0.22, r * 0.1], seg=8, samples=3)]
    else:  # something curled up, asleep
        o = [ball(P(0.12, 0.62, 0.1), r * 0.42), tube([P(-0.05, 0.6, -0.2), P(-0.42, 0.42, -0.1), P(-0.2, 0.18, 0), P(0.2, 0.2, 0.15)], [r * 0.2, r * 0.3, r * 0.25, r * 0.08], seg=8), tube([P(-0.2, 0.42, 0.2), P(0.15, 0.36, 0.42), P(0.25, 0.46, 0.35)], [r * 0.1, r * 0.08, r * 0.06], seg=6)]
    return kit.join(o, kind)


@recipe('specimen_jars')
def specimen_jars():
    it = Piece('specimen_jars', tris=5600, turn=(0, 0, 0.3), ghost_share=0.2)
    wood = paint('#4a382b', 'wood', edge=0.7, wash=0.9)
    z, D, ys = -0.24, 0.36, (0.1, 0.44, 0.78)
    shelves(it, 1.8, 1.12, D, ys, wood, z)
    flesh, lids = paint('#d2bfa4', 'skin', wash=0.9, vary=0.16, emit=0.06), []
    lit = {'g': paint('#9fe07a', 'glow', emit=0.55), 'b': paint('#7ad0e0', 'glow', emit=0.55), 'v': paint('#c08ae8', 'glow', emit=0.55)}
    lot, tags = Lot(), []
    row = [((-0.7, 0), 0.1, 0.26, 'sleeper', 'g'), ((-0.43, 0), 0.085, 0.2, 'eye', ''), ((-0.2, 0), 0.085, 0.23, 'worm', ''), ((0.14, 0), 0.115, 0.27, 'brain', ''), ((0.45, 0), 0.08, 0.2, 'hand', 'b'), ((0.7, 0), 0.095, 0.24, 'squid', ''),
           ((-0.68, 1), 0.085, 0.24, 'hand', ''), ((-0.42, 1), 0.1, 0.25, 'squid', 'v'), ((-0.12, 1), 0.075, 0.18, 'eye', ''), ((0.08, 1), 0.075, 0.18, 'eye', ''), ((0.36, 1), 0.1, 0.27, 'sleeper', ''), ((0.66, 1), 0.09, 0.22, 'worm', 'g'),
           ((-0.66, 2), 0.09, 0.2, 'brain', 'b'), ((-0.36, 2), 0.08, 0.24, 'worm', ''), ((-0.08, 2), 0.095, 0.24, 'sleeper', ''), ((0.62, 2), 0.1, 0.25, 'squid', '')]
    colors = {'': ('#8a9a70', '#c8d0a8'), 'g': ('#6fc04a', '#c8f0a0'), 'b': ('#4aa8c0', '#a8e8f0'), 'v': ('#9a5ac8', '#e0b8f8')}
    for i, ((x, s), r, h, kind, glow_) in enumerate(row):
        c = (x, ys[s], z + 0.05 + 0.015 * math.sin(i * 3))
        o = preserved(kind, add(c, (0, 0.012, 0)), r * 0.88, h * 0.86)
        lot.put(lit[glow_] if glow_ else flesh, o)
        if kind == 'eye':
            lot.put(paint('#2a2018', 'gem'), ball(add(c, (r * 0.12, h * 0.44, r * 0.48)), r * 0.24, sub=2))
        it.ghost(lathe([(0, 0.003), (r * 0.94, 0.003), (r, 0.02), (r, h * 0.84), (r * 0.8, h * 0.93)], c=c, seg=16), colors[glow_][0], top=colors[glow_][1], alpha=(0.5, 0.34), glow=0.0, rough=0.08)
        lids += [lathe([(0, h * 0.9), (r * 0.84, h * 0.9), (r * 0.86, h * 0.99), (r * 0.7, h * 1.02), (0, h * 1.03)], c=c, seg=14)]
        if i % 2 == 0:
            tags.append(box(add(c, (0.012, h * 0.2, r + 0.002)), (r * 0.8, h * 0.17, 0.004), rot=(0, 0, 0.06 * math.sin(i))))
    lot.pour(it, 1.1)
    it.add(kit.join(lids, 'lids'), paint('#8a6a42', 'wood', wash=0.9), 1.0)
    it.add(kit.join(tags, 'tags'), paint('#d8ccac', 'cloth', wash=0.6), 0.6)
    # an empty place: one jar has burst, and what was in it went over the edge
    it.add(splat((0.3, ys[2] + 0.003, z + 0.08), 0.12, 4, 0.8, 0.06), paint('#7a8a52', 'gem', rough=0.12, wash=0.3), 0.4)
    it.add(kit.join([limb((0.26 + 0.05 * i, ys[2], z + D / 2 + 0.004), (0.26 + 0.05 * i, ys[2] - L, z + D / 2 + 0.006), 0.014, 0.008, seg=6, rings=2) for i, L in enumerate((0.09, 0.2, 0.06))], 'slime'), paint('#7a8a52', 'gem', rough=0.12, wash=0.3), 0.5)
    it.add(kit.join([plate([(-0.03, 0), (0.035, 0.0), (0.012, 0.07), (-0.02, 0.05)], 0.006, at=(0.3 + dx, ys[2] + 0.005, z + dz), rot=(0.1, a, 0)) for dx, dz, a in ((-0.07, 0.03, 0.8), (0.06, 0.0, -0.7), (0.0, -0.05, 0.1))], 'shards'), paint('#b8c8b8', 'gem', rough=0.08), 0.5)
    it.finish()


def skeleton(c, s=1.0, arms=None):
    """A whole skeleton standing at c, 0.98 tall: [(object, detail)], its skull left to the caller. Neck at y 0.8."""
    out = []
    P = lambda x, y, z: (x, y, z)
    out.append((kit.transform(f.ribcage((0, 0.52, 0.045), 0.105, 0.24, n=7), rot=(0, 0, 0)), 1.6))
    spine = [ball((0, 0.46 + i * 0.028, -0.035 - 0.004 * i), 0.018, sq=(1.25, 0.72, 1), sub=2) for i in range(12)]
    hips = kit.fuse([ball((k * 0.058, 0.445, -0.01), 0.052, sq=(1, 0.95, 0.5)) for k in (-1, 1)] + [limb((-0.06, 0.41, 0.0), (0.06, 0.41, 0.0), 0.02, 0.02), ball((0, 0.44, -0.035), 0.035)], 0.007, 1)
    collar = [tube([(0, 0.765, 0.03), (k * 0.07, 0.785, 0.02), (k * 0.135, 0.765, -0.02)], 0.0095, seg=6) for k in (-1, 1)]
    out.append((kit.join(spine + collar + [hips], 'spine'), 1.0))
    arms = arms or {-1: ((-0.17, 0.58, -0.02), (-0.18, 0.4, 0.05)), 1: ((0.17, 0.58, -0.02), (0.18, 0.4, 0.05))}
    bones = []
    for k in (-1, 1):
        sh, (el, wr) = (k * 0.14, 0.755, -0.02), arms[k]
        bones += [f.bone(sh, el, 0.016), f.bone(el, wr, 0.0135), f.bone((k * 0.066, 0.42, 0), (k * 0.074, 0.24, 0.018), 0.019), f.bone((k * 0.074, 0.23, 0.018), (k * 0.074, 0.055, -0.01), 0.016), limb((k * 0.074, 0.035, -0.025), (k * 0.09, 0.022, 0.085), 0.017, 0.015, sq=0.7, seg=7)]
        d = kit.norm(kit.sub(wr, el))
        side = kit.norm(kit.cross(d, (0, 0, 1)))
        for j in range(4):
            q = add(wr, kit.mul(side, (j - 1.5) * 0.012))
            bones.append(tube([q, add(q, kit.mul(d, 0.045)), add(add(q, kit.mul(d, 0.08)), (0, 0, 0.012))], [0.007, 0.006, 0.004], seg=5, samples=2))
    out.append((kit.join(bones, 'bones'), 2.0))
    return [(kit.transform(o, scale=s, at=c), d) for o, d in out]


@recipe('skeleton_stand')
def skeleton_stand():
    it = Piece('skeleton_stand', tris=4000, turn=(0, 0, 0.4))
    bone, wood = paint(BONE, 'bone', wash=1.0), paint(BLACKWOOD, 'wood', edge=0.8)
    it.add(kit.join([lathe([(0, 0), (0.27, 0), (0.27, 0.03), (0.22, 0.05), (0, 0.055)], c=(0, 0, 0.02), seg=36), lathe([(0, 0.05), (0.05, 0.05), (0.035, 0.09), (0, 0.09)], c=(0, 0, -0.13), seg=16)], 'base'), wood, 0.9)
    it.add(kit.join([limb((0, 0.05, -0.13), (0, 1.16, -0.13), 0.013, 0.012, seg=8), tube([(0, 1.16, -0.13), (0, 1.21, -0.1), (0, 1.2, -0.03), (0, 1.15, -0.02)], 0.01, seg=7), limb((0, 0.54, -0.13), (0, 0.54, -0.05), 0.008, 0.008, seg=6)], 'rod'), iron(), 0.9)
    c = (0, 0.085, 0.0)
    pose = {-1: ((-0.19, 0.6, 0.0), (-0.21, 0.42, 0.07)), 1: ((0.23, 0.66, 0.03), (0.32, 0.8, 0.12))}  # one arm wired up, as if greeting
    for o, d in skeleton(c, 1.06, pose):
        it.add(o, bone, d)
    f.skull(it, (0, 1.045, 0.0), 0.082, rot=(0.08, 0.22, 0.12), detail=1.0)
    # wires at the joints, labels on strings
    it.add(kit.join([ring(p, 0.021, 0.0035, rot=(0.4, 0, 0.5), seg=12, rseg=4) for p in ((0.148, 0.885, -0.02), (0.244, 0.785, 0.03), (-0.2, 0.72, 0.0), (0.08, 0.335, 0.02), (-0.08, 0.335, 0.02))], 'wires'), paint('copper', 'metal'), 0.4)
    tags, strings, lines = [], [], []
    for p, drop, turn in (((0.24, 0.79, 0.04), 0.09, 0.2), ((-0.205, 0.6, 0.03), 0.07, -0.3), ((0.09, 0.53, 0.05), 0.08, 0.3), ((-0.085, 0.36, 0.04), 0.07, -0.1), ((-0.1, 0.78, 0.1), 0.08, -0.25)):
        q = add(p, (0.012, -drop, 0.035))
        strings.append(tube([p, q], 0.003, seg=4, samples=1))
        tags.append(plate([(-0.03, -0.045), (0.03, -0.045), (0.03, 0.012), (0.014, 0.028), (-0.014, 0.028), (-0.03, 0.012)], 0.006, at=add(q, (0, -0.018, 0)), rot=(0, turn, 0.12)))
        lines += [kit.transform(box((0, -0.004 - 0.015 * i, 0.004), (0.036, 0.004, 0.004)), rot=(0, turn, 0.12), at=add(q, (0, -0.018, 0))) for i in range(3)]
    it.add(kit.join(tags, 'tags'), paint('#c08a2c', 'cloth', wash=0.7), 0.9)
    it.add(kit.join(strings, 'strings'), paint('#8a2420', 'cloth'), 0.4)
    it.add(kit.join(lines, 'lines'), paint('#2a1c14', 'cloth', wash=0, edge=0), 0.0)
    it.finish()


@recipe('alembic_tower')
def alembic_tower():
    it = Piece('alembic_tower', tris=4800, turn=(0, 0, 0.4), ghost_share=0.16)
    cu, dark, wood = paint('#b0683f', 'metal', rough=0.36, wash=1.0, vary=0.14), iron(), paint(OLD, 'wood', dirt=0.35)
    # a low stand: the still on its iron ring over the burner
    it.add(f.boards((0, 0.17, 0), (0.92, 0.04, 0.6), 4, seed=5), wood, 0.7)
    it.add(kit.join([box((sx * 0.4, 0.08, sz * 0.25), (0.055, 0.16, 0.055), bevel=0.01) for sx in (-1, 1) for sz in (-1, 1)], 'legs'), wood, 0.5)
    x, y = -0.19, 0.19
    it.add(kit.join([limb((x + math.cos(a) * 0.17, y, math.sin(a) * 0.17), (x + math.cos(a) * 0.14, y + 0.2, math.sin(a) * 0.14), 0.011, 0.011, seg=7) for a in (0.9, 0.9 + TAU / 3, 0.9 + 2 * TAU / 3)] + [ring((x, y + 0.2, 0), 0.142, 0.012, seg=28, flat=1.5)], 'trivet'), dark, 0.9)
    it.add(kit.join([lathe([(0, 0), (0.06, 0), (0.065, 0.035), (0.03, 0.06), (0.018, 0.065), (0.018, 0.08), (0, 0.08)], c=(x, y, 0), seg=16)], 'burner'), brass(), 0.5)
    pot = lathe([(0, 0.0), (0.09, 0.01), (0.165, 0.07), (0.185, 0.15), (0.16, 0.23), (0.085, 0.29), (0.06, 0.31), (0.075, 0.33), (0.06, 0.345), (0.045, 0.39), (0.085, 0.45), (0.115, 0.52), (0.09, 0.59), (0.035, 0.63), (0, 0.635)], c=(x, y + 0.16, 0), seg=32)
    kit.subdiv(pot, 1)
    kit.inflate(pot, (x + 0.05, y + 0.29, 0.19), 0.08, -0.018)
    it.add(pot, cu, 1.5)
    it.add(rivets([(x + math.cos(a) * 0.183, y + 0.31, math.sin(a) * 0.183) for a in [i / 18 * TAU for i in range(18)]], 0.009, 1), cu, 0.0)
    # the neck bows over to the coil, wound down round its post into the flask
    cx, top = 0.25, 0.86
    neck = [(x, y + 0.78, 0), (x + 0.03, y + 0.9, 0), (x + 0.14, y + 0.95, 0), (x + 0.3, y + 0.86, 0), (cx + 0.09, top, 0)]
    it.add(tube(neck, [0.036, 0.034, 0.028, 0.02, 0.014], seg=10, samples=5), cu, 0.9)
    coil_ = [(cx + 0.09 * math.cos(t * TAU), top - 0.075 * t, 0.09 * math.sin(t * TAU)) for t in [i / 16 for i in range(int(16 * 5) + 1)]]
    it.add(tube(coil_, 0.0125, seg=7, samples=1), paint('#9fc8bc', 'gem', rough=0.08, wash=0.4, emit=0.05), 2.2)
    end = coil_[-1]
    it.add(tube([end, add(end, (0.0, -0.03, 0.01)), (cx + 0.01, end[1] - 0.05, 0.02), (cx, end[1] - 0.08, 0.02)], [0.0125, 0.012, 0.011, 0.008], seg=7), paint('#9fc8bc', 'gem', rough=0.08, wash=0.4, emit=0.05), 0.5)
    it.add(kit.join([limb((cx + 0.0, 0.19, -0.15), (cx, 0.95, -0.15), 0.011, 0.011, seg=7), limb((cx, 0.82, -0.15), (cx, 0.82, -0.08), 0.008, 0.008, seg=6), limb((cx, 0.56, -0.15), (cx, 0.56, -0.08), 0.008, 0.008, seg=6), lathe([(0, 0), (0.08, 0), (0.07, 0.015), (0, 0.02)], c=(cx, 0.19, -0.15), seg=16)], 'post'), dark, 0.7)
    # the flask, a third full, one drop on its way
    fl = [(0, 0.004), (0.08, 0.004), (0.105, 0.04), (0.09, 0.095), (0.034, 0.135), (0.03, 0.19), (0.04, 0.2)]
    it.ghost(lathe(fl, c=(cx, 0.19, 0.02), seg=22), '#9fd0c0', top='#e8fff8', alpha=(0.38, 0.4), rough=0.06)
    it.add(lathe([(0, 0.008), (0.076, 0.008), (0.098, 0.04), (0.094, 0.068), (0, 0.068)], c=(cx, 0.19, 0.02), seg=20), paint('#5fd08a', 'glow', emit=0.5), 0.6)
    it.add(ball((cx, 0.325, 0.02), 0.009, sq=(0.8, 1.4, 0.8), sub=2), paint('#5fd08a', 'glow', emit=0.8), 0.2)
    # small stuff at its foot
    it.add(kit.join([kit.transform(bottle(0.032, 0.13), at=(x + 0.02 + dx, 0.19, zz)) for dx, zz in ((0.2, 0.22), (0.27, 0.17))], 'phials'), paint('#5a2f58', 'gem', rough=0.2), 0.6)
    a, b = jar(0.045, 0.1)
    it.add(kit.transform(a, at=(-0.4, 0.19, 0.2)), paint('#9a6444', 'stone'), 0.4)
    it.add(kit.transform(b, at=(-0.4, 0.19, 0.2)), paint('#c9b78e', 'cloth'), 0.3)
    it.finish()


@recipe('reagent_cabinet')
def reagent_cabinet():
    it = Piece('reagent_cabinet', tris=4000, turn=(0, 0, 0.38))
    wood, front = paint('#4f3624', 'wood', edge=0.7), paint('#7a5636', 'wood', wash=0.95, edge=0.7, vary=0.1)
    W, z, D, y0, H = 0.86, -0.2, 0.42, 0.14, 0.88
    zf = z + D / 2
    it.add(kit.join([box((0, y0 + H / 2, z - 0.01), (W - 0.02, H, D - 0.03), bevel=0.006)] + [box((s * W / 2, y0 + H / 2, z), (0.035, H, D), bevel=0.006) for s in (-1, 1)] + [box((0, y0 + H + 0.02, z), (W + 0.08, 0.05, D + 0.05), bevel=0.014), box((0, y0 - 0.03, z), (W + 0.05, 0.07, D + 0.03), bevel=0.014)] + [box((s * 0.37, 0.05, z + k * 0.15), (0.07, 0.12, 0.07), bevel=0.012) for s in (-1, 1) for k in (-1, 1)], 'case'), wood, 0.9)
    cw, ch = (W - 0.035) / 5, H / 8
    opened = {(1, 2): 0.13, (3, 4): 0.16, (0, 5): 0.1, (4, 1): 0.07, (2, 6): 0.12}
    shut, out, labels, pulls, hollow = [], [], [], [], []
    for i in range(5):
        for j in range(8):
            x, y = -W / 2 + 0.0175 + cw * (i + 0.5), y0 + ch * (j + 0.5)
            e = opened.get((i, j), 0.0)
            if e:
                hollow.append(box((x, y, zf - 0.012), (cw - 0.012, ch - 0.012, 0.012)))
                zz = zf + e
                out += [box((x, y, zz), (cw - 0.014, ch - 0.014, 0.018), bevel=0.004, bseg=1), box((x, y - ch * 0.36, zz - e / 2), (cw - 0.03, 0.01, e + 0.02))] + [box((x + s * (cw / 2 - 0.016), y - 0.006, zz - e / 2), (0.01, ch - 0.03, e + 0.02)) for s in (-1, 1)]
            else:
                zz = zf - 0.002
                shut.append(box((x, y, zz), (cw - 0.014, ch - 0.014, 0.018), bevel=0.004, bseg=1))
            pulls.append(ball((x, y - 0.014, zz + 0.016), 0.0125, sq=(1, 0.9, 1), sub=2))
            labels.append(box((x, y + 0.025, zz + 0.01), (0.06, 0.022, 0.003), rot=(0, 0, 0.05 * math.sin(i * 7 + j * 3))))
    it.add(kit.join(shut, 'shut'), front, 1.3)
    it.add(kit.join(out, 'open'), front, 0.9)
    it.add(kit.join(hollow, 'hollow'), paint('#120d0a', 'cloth', wash=0, edge=0), 0.0)
    it.add(kit.join(pulls, 'pulls'), brass(), 1.3)
    it.add(kit.join(labels, 'labels'), paint('#d8ccac', 'cloth', wash=0.6), 0.0)

    def at(i, j, dy=0.0):
        e = opened[(i, j)]
        return (-W / 2 + 0.0175 + cw * (i + 0.5), y0 + ch * (j + 0.5) + dy, zf + e * 0.5)
    for (i, j), c in (((1, 2), '#b84a22'), ((2, 6), '#4a7ab0'), ((4, 1), '#c9b03a')):  # heaped powders
        it.add(kit.noise_displace(ball(at(i, j, 0.004), 0.05, sq=(1.15, 0.85, 1.0 * opened[(i, j)] / 0.13)), 0.01, 0.03, i), paint(c, 'stone', wash=0.7), 0.4)
    p = at(3, 4, 0.02)
    it.add(kit.join([tube([add(p, (dx, 0, dz)), add(p, (dx * 1.5 + 0.01, 0.045, dz + 0.02)), add(p, (dx * 2.4, 0.06 + 0.03 * s, dz + 0.06)), add(p, (dx * 2.8, 0.02 + 0.05 * s, dz + 0.1))], [0.014, 0.012, 0.008, 0.002], seg=6, samples=3) for dx, dz, s in ((-0.03, -0.04, 1), (0.0, -0.01, 2), (0.03, -0.03, 0.4), (0.015, 0.02, -0.4))], 'roots'), paint('#a08458', 'wood', wash=1.0), 0.9)
    p = at(0, 5, 0.02)
    it.add(kit.join([limb(add(p, (dx, -0.01, dz)), add(p, (dx * 1.3, 0.04 + 0.01 * i, dz)), 0.009, 0.007, seg=6, rings=2) for i, (dx, dz) in enumerate(((-0.03, 0), (0.0, 0.02), (0.032, -0.01)))], 'stalks'), paint('#c9bda0', 'bone'), 0.3)
    it.add(kit.join([ball(add(p, (dx * 1.3, 0.05 + 0.01 * i, dz)), 0.022, sq=(1.2, 0.7, 1.2), sub=2) for i, (dx, dz) in enumerate(((-0.03, 0), (0.0, 0.02), (0.032, -0.01)))], 'caps'), paint('#8a2f28', 'gem', rough=0.4), 0.5)
    # the scales on top, down on one side; a jar beside them
    y = y0 + H + 0.045
    it.add(kit.join([lathe([(0, 0), (0.06, 0), (0.05, 0.014), (0.012, 0.03), (0.01, 0.2), (0.018, 0.21), (0, 0.23)], c=(-0.12, y, z), seg=14), limb((-0.28, y + 0.225, z), (0.04, y + 0.165, z), 0.0075, 0.0075, seg=6)] + [lathe([(0, -0.012), (0.045, -0.004), (0.062, 0.012), (0.056, 0.012), (0, -0.006)], c=(px, py, z), seg=16) for px, py in ((-0.28, y + 0.1), (0.04, y + 0.04))] + [tube([(bx, by, z), (bx + math.cos(a) * 0.055, py + 0.01, z + math.sin(a) * 0.055)], 0.003, seg=4, samples=1) for bx, by, py in ((-0.28, y + 0.222, y + 0.1), (0.04, y + 0.168, y + 0.04)) for a in (0.5, 2.6, 4.7)], 'scales'), brass(), 1.1)
    it.add(f.boulder((0.04, y + 0.052, z), 0.026, seed=3), paint('#4a2350', 'gem', rough=0.2), 0.3)
    a, b = jar(0.055, 0.14)
    it.add(kit.transform(a, at=(0.28, y - 0.002, z + 0.02)), paint('#5f6b58', 'gem', rough=0.35, wash=0.8), 0.4)
    it.add(kit.transform(b, at=(0.28, y - 0.002, z + 0.02)), paint('#c9b78e', 'cloth'), 0.3)
    it.finish()


@recipe('summoning_desk')
def summoning_desk():
    it = Piece('summoning_desk', tris=4400, turn=(0, 0, 0.4))
    wood = paint('#33251e', 'wood', edge=0.9, wash=0.9)
    it.add(f.boards((0, 0.44, 0), (0.92, 0.05, 0.72), 4, seed=14), wood, 0.9)
    legs = [tube([(sx * 0.36, 0.42, sz * 0.27), (sx * 0.42, 0.28, sz * 0.32), (sx * 0.34, 0.12, sz * 0.25), (sx * 0.4, 0.02, sz * 0.31)], [0.034, 0.03, 0.022, 0.032], seg=8, samples=3) for sx in (-1, 1) for sz in (-1, 1)]
    it.add(kit.join(legs + [box((0, 0.385, sz * 0.29), (0.76, 0.07, 0.03), bevel=0.008) for sz in (-1, 1)], 'legs'), wood, 0.9)
    y = 0.466
    # the board, chalked: a circle, a star, and small marks round it
    it.add(stone((0.03, y + 0.014, 0.06), (0.52, 0.028, 0.5), rot=(0, 0.12, 0), seed=5, rough=0.004), paint('#24282a', 'stone', wash=0.7, edge=0.7), 0.7)
    chalk = paint('#e6e0d2', 'cloth', wash=0, edge=0, vary=0.12)
    c = (0.03, y + 0.03, 0.06)
    it.add(on_top('pentagram', c, 0.21, 0.0058), chalk, 0.0)
    it.add(kit.join([on_top(s, (c[0] + math.cos(a) * 0.238, c[1], c[2] + math.sin(a) * 0.228), 0.02, 0.004) for s, a in zip(('marsh', 'coil', 'tide', 'chaos', 'ankh', 'brand', 'hammer', 'ooze'), [i / 8 * TAU + 0.39 for i in range(8)])], 'marks'), chalk, 0.0)
    it.add(splat((0.03, y + 0.029, 0.06), 0.05, 3, 0.8, 0.06), paint('#5a0f10', 'gem', rough=0.25, wash=0.3), 0.0)
    # black candles, burnt to different lengths
    for x, z, h in CANDLES:
        f.candle(it, (x, y, z), h, 0.024, '#2c2529')
    it.add(kit.join([splat((x, y + 0.002, z), 0.046, i, 1, 0.12) for i, (x, z, _) in enumerate(CANDLES)], 'pools'), paint('#2c2529', 'skin', rough=0.4, wash=0.4, edge=0.8), 0.6)
    # a bowl of teeth
    b = (-0.32, y, 0.2)
    it.add(lathe([(0, 0), (0.045, 0), (0.05, 0.01), (0.1, 0.05), (0.106, 0.066), (0.096, 0.066), (0.05, 0.026), (0, 0.022)], c=b, seg=24), paint('#7a5a3a', 'metal', rough=0.5, wash=1.0), 0.8)
    rnd = random.Random(8)
    teeth = []
    for i in range(24):
        a, d = rnd.uniform(0, TAU), 0.075 * rnd.random() ** 0.5
        o = kit.join([ball((0, 0.008, 0), 0.0135, sq=(1, 0.85, 0.85), sub=1)] + [spike((s * 0.007, 0, 0), (s * 0.3, -1, 0), 0.026, 0.0065, 5) for s in (-1, 1)], 'tooth')
        p = add(b, (math.cos(a) * d, 0.055 + 0.02 * (1 - d / 0.08) + rnd.uniform(0, 0.012), math.sin(a) * d)) if i < 20 else (-0.2 + rnd.uniform(-0.03, 0.03), y + 0.012, 0.3 + rnd.uniform(-0.03, 0.03))
        teeth.append(kit.transform(o, rot=(rnd.uniform(0, 6), rnd.uniform(0, 6), rnd.uniform(0, 6)), scale=1.25, at=p))
    it.add(kit.join(teeth, 'teeth'), paint('#e0d2ae', 'bone', rough=0.4), 1.6)
    # the hand mirror nobody will turn over
    m = [lathe([(0, 0.0), (0.075, 0.0), (0.082, 0.01), (0.07, 0.02), (0.03, 0.026), (0, 0.027)], sq=1.2, seg=26), limb((0, 0.01, 0.09), (0, 0.01, 0.2), 0.014, 0.018, seg=8), ball((0, 0.01, 0.215), 0.021, sub=2), ring((0, 0.018, 0), 0.055, 0.005, sq=1.2, seg=22, rseg=5)]
    m.append(kit.transform(ball((0, 0, 0), 0.02, sq=(0.7, 0.6, 1.4), sub=2), at=(0, 0.027, 0)))
    it.add(kit.transform(kit.transform(kit.join(m, 'mirror'), rot=(0, -0.75, 0)), at=(0.36, y, 0.18)), paint('silver', 'metal', rough=0.42, wash=1.0), 1.0)
    lot = Lot()
    heaped(lot, (0.31, y + 0.03, -0.2), (0.2, 0.055, 0.26), 1.35, color='#3a1a1e')
    lot.pour(it, 0.7)
    it.add(on_top('eye', (0.31, y + 0.06, -0.2), 0.06, 0.005), gilt(), 0.0)
    it.finish()


CANDLES = ((-0.38, -0.27, 0.14), (-0.27, -0.29, 0.07), (0.05, -0.28, 0.17), (-0.13, -0.27, 0.045))


@recipe('crystal_ball')
def crystal_ball():
    it = Piece('crystal_ball', tris=4000, ghost_share=0.12)
    y = 0.47
    velvet = paint('#3a2350', 'cloth', wash=1.0, vary=0.14)

    def drape(u, v):
        a = u * TAU
        if v < 0.45:
            r = 0.36 * v / 0.45
            return (math.cos(a) * r, y, math.sin(a) * r)
        t = (v - 0.45) / 0.55
        fold = math.sin(a * 8 + 0.8 * math.sin(a * 3))
        r = 0.36 + 0.02 * math.sin(min(1, t * 5) * math.pi / 2) + (0.045 * fold + 0.04) * t ** 0.8
        drop = 0.4 + 0.05 * math.cos(a * 4 + 0.6)
        return (math.cos(a) * r, y - 0.012 * min(1, t * 6) - drop * t, math.sin(a) * r)
    it.add(sheet(drape, 112, 26, 0.012), velvet, 2.0)
    it.add(kit.join([limb((math.cos(a) * 0.2, 0.3, math.sin(a) * 0.2), (math.cos(a) * 0.3, 0, math.sin(a) * 0.3), 0.022, 0.018, seg=8, rings=2) for a in (0.6, 0.6 + TAU / 3, 0.6 + 2 * TAU / 3)], 'legs'), paint(BLACKWOOD, 'wood'), 0.5)
    hem = [drape(i / 112, 0.965) for i in range(113)]
    it.add(tube([(p[0] * 1.012, p[1], p[2] * 1.012) for p in hem], 0.009, seg=5, samples=1), gilt(), 1.0)
    stars = []
    for i in range(18):
        a = i / 18 * TAU + 0.1
        p, q = drape(a / TAU, 0.66 + 0.16 * (i % 2)), drape(a / TAU + 0.01, 0.66 + 0.16 * (i % 2))
        o = on_front('snow', (0, 0, 0), 0.022, 0.0045)
        stars.append(kit.transform(o, rot=(0, math.pi / 2 - a, 0), at=(p[0] * 1.02, p[1], p[2] * 1.02)))
    it.add(kit.join(stars, 'stars'), gilt(), 0.0)
    it.add(tube([(math.cos(a) * 0.3, y + 0.005, math.sin(a) * 0.3) for a in [i / 40 * TAU for i in range(41)]], 0.005, seg=5, samples=1), gilt(), 0.0)
    # the ball in its claws
    c, R = (0, y + 0.235, -0.02), 0.155
    gold_ = gilt()
    claws = [tube([(c[0] + math.cos(a) * 0.05, y + 0.03, c[2] + math.sin(a) * 0.05), (c[0] + math.cos(a) * 0.14, y + 0.055, c[2] + math.sin(a) * 0.14), (c[0] + math.cos(a) * 0.168, y + 0.15, c[2] + math.sin(a) * 0.168), (c[0] + math.cos(a) * 0.162, y + 0.24, c[2] + math.sin(a) * 0.162), (c[0] + math.cos(a) * 0.135, y + 0.3, c[2] + math.sin(a) * 0.135)], [0.022, 0.02, 0.016, 0.012, 0.002], seg=8, samples=4) for a in (0.5, 0.5 + TAU / 4, 0.5 + TAU / 2, 0.5 + 3 * TAU / 4)]
    it.add(kit.join(claws + [lathe([(0, 0), (0.13, 0), (0.12, 0.02), (0.06, 0.045), (0.05, 0.075), (0, 0.075)], c=(c[0], y, c[2]), seg=22)], 'claws'), gold_, 1.2)
    # violet smoke turning inside
    it.add(ball(c, R * 0.86, sub=4), paint('#5a2a9a', 'glow', emit=0.45), 0.8)
    swirls = [tube([add(c, kit.mul(kit.norm((math.cos(t * 2.2 + k), 0.75 * math.sin(t * 1.3 + k * 2), math.sin(t * 2.2 + k))), R * 0.865)) for t in [i / 14 * 2.6 for i in range(15)]], [0.004 + 0.016 * math.sin(i / 14 * math.pi) for i in range(15)], sq=0.5, seg=6, samples=2) for k in (0.2, 1.5, 2.7, 3.9, 5.2)]
    it.add(kit.join(swirls, 'smoke'), paint('#c79aff', 'glow', emit=0.8), 0.0)
    it.ghost(ball(c, R, sub=4), '#a88ae0', top='#f0e4ff', alpha=(0.25, 0.34), rough=0.03)
    # three cards turned up, one of them not
    face, back = paint('#d8ccac', 'cloth', wash=0.5), paint('#7a2430', 'cloth', wash=0.6)
    for i, (x, z, a, m, s) in enumerate(((-0.14, 0.22, 0.35, face, 'skull'), (-0.03, 0.25, 0.05, back, 'compass'), (0.08, 0.24, -0.2, face, 'flame'))):
        it.add(box((x, y + 0.012, z), (0.085, 0.006, 0.13), rot=(0, a, 0)), m, 0.3)
        it.add(kit.transform(on_top(s, (0, 0, 0), 0.032, 0.0035), rot=(0, a, 0), at=(x, y + 0.015, z)), paint('#3a1a1e', 'cloth', wash=0, edge=0) if m is face else gold_, 0.0)
    it.add(coins((0.24, y + 0.006, 0.14), 5, 0.018, 0.035, 2, 0.01), paint('silver', 'metal'), 0.4)
    it.finish()


@recipe('rune_tablet')
def rune_tablet():
    it = Piece('rune_tablet', tris=3000, turn=(0, 0, 0.4))
    rock = paint('#6b665e', 'stone', wash=1.0, dirt=0.35)
    it.add(stone((0, 0.05, -0.02), (0.86, 0.1, 0.5), seed=3), rock, 0.6)
    W, T, z = 0.68, 0.16, -0.06
    body = stone((0, 0.62, z), (W, 1.08, T), seed=6, rough=0.012, bevel=0.03)
    # the top corner is off, and a bite from the side
    kit.cut(body, kit.transform(box((0, 0, 0), (0.7, 0.4, 0.5)), rot=(0.1, 0.12, -0.62), at=(0.34, 1.16, z)))
    kit.cut(body, f.boulder((-0.4, 0.5, z + 0.03), 0.13, sq=(0.8, 1.1, 1.3), seed=7))
    kit.noise_displace(body, 0.006, 0.04, 9)
    lean = lambda o: kit.transform(o, rot=(-0.05, 0, 0.035), pivot=(0, 0.1, z))
    it.add(lean(body), rock, 1.5)
    zf = z + T / 2
    names = [n for n in ('marsh', 'coil', 'tide', 'web', 'ooze', 'vault', 'ankh', 'chaos', 'hammer', 'brand')]
    lit, dead = [], []
    top = lambda x: 1.1 if x < -0.02 else 1.1 - (x + 0.02) * 0.95
    k = 0
    for j in range(6):
        y = 0.98 - j * 0.135
        for i in range(5):
            x = -0.24 + i * 0.12
            if y > top(x) - 0.03 or (x < -0.2 and 0.36 < y < 0.66):
                k += 1
                continue
            o = on_front(names[(k * 7) % 10], (x, y, zf + 0.004), 0.042, 0.0072)
            (dead if (j == 3 and i > 1) or (j == 5) or (j == 4 and i == 0) else lit).append(o)
            k += 1
    it.add(lean(kit.join(lit, 'lit')), paint('#ffd98a', 'glow', emit=1.0), 0.0)
    it.add(lean(kit.join(dead, 'dead')), paint('#26221f', 'stone', wash=0, edge=0), 0.0)
    # the crack that will take it next
    it.add(lean(tube([(0.33, 0.62, zf + 0.003), (0.2, 0.585, zf + 0.003), (0.1, 0.6, zf + 0.003), (-0.02, 0.56, zf + 0.003), (-0.12, 0.575, zf + 0.003)], [0.011, 0.008, 0.008, 0.006, 0.002], seg=5)), paint('#1c1917', 'stone', wash=0, edge=0), 0.0)
    piece = stone((0, 0, 0), (0.32, 0.26, T), seed=16, rough=0.012, bevel=0.03)
    kit.cut(piece, kit.transform(box((0, 0, 0), (0.6, 0.3, 0.5)), rot=(0.1, 0.12, -0.62), at=(-0.13, -0.2, 0)))
    mark = on_front('eye', (0.03, 0.02, T / 2 + 0.003), 0.055, 0.0072)
    for o, m, d in ((piece, rock, 0.8), (mark, paint('#ffd98a', 'glow', emit=1.0), 0.0)):
        kit.transform(o, rot=(0, 0, 0.35))
        it.add(kit.transform(o, rot=(-0.75, 0.25, 0), at=(0.26, 0.16, 0.3)), m, d)
    it.add(kit.join([f.boulder((x, 0.025, zz), r, seed=i + 5, n=10) for i, (x, zz, r) in enumerate(((0.02, 0.36, 0.045), (-0.18, 0.33, 0.032), (-0.4, 0.3, 0.05), (0.42, 0.14 + 0.2, 0.035)))], 'rubble'), rock, 0.6)
    f.moss(it, [((-0.3, 0.1, 0.12), 0.07), ((-0.24, 0.13, 0.05), 0.05), ((0.36, 0.1, -0.12), 0.06)])
    it.finish()


@recipe('paper_press')
def paper_press():
    it = Piece('paper_press', tris=4400, turn=(0, 0, 0.35))
    wood, light = paint(OAK, 'wood', dirt=0.3, wash=0.95), paint('#94703f', 'wood', wash=0.9)
    x0, z = -0.14, -0.08
    it.add(kit.join([box((x0 + s * 0.25, 0.58, z), (0.085, 1.16, 0.12), bevel=0.014) for s in (-1, 1)] + [box((x0 + s * 0.25, 0.04, z), (0.11, 0.08, 0.6), bevel=0.016) for s in (-1, 1)] + [box((x0, 1.07, z), (0.68, 0.14, 0.16), bevel=0.016), box((x0, 0.8, z), (0.42, 0.07, 0.1), bevel=0.01), box((x0, 0.33, z), (0.42, 0.08, 0.12), bevel=0.012)], 'frame'), wood, 1.1)
    # the screw and its bar
    N = 9
    screw = tube([(x0, 1.0 - 0.32 * i / 60, z) for i in range(61)], [0.033 + 0.007 * math.sin(i / 60 * N * TAU) for i in range(61)], seg=14, samples=1)
    it.add(screw, light, 1.1)
    it.add(kit.join([lathe([(0, 0.66), (0.055, 0.66), (0.06, 0.7), (0.05, 0.74), (0, 0.74)], c=(x0, 0, z), seg=16), limb((x0 - 0.02, 0.705, z), (x0 + 0.13, 0.715, z + 0.36), 0.015, 0.018, seg=9)], 'bar'), iron(), 0.8)
    it.add(kit.join([box((x0, 0.625, z), (0.3, 0.05, 0.28), bevel=0.01), box((x0, 0.587, z), (0.32, 0.026, 0.3), bevel=0.005)], 'platen'), wood, 0.8)
    # the bed slides out to the front, the type in it black with ink
    zb = z + 0.12
    it.add(kit.join([box((x0 + s * 0.13, 0.385, z + 0.12), (0.03, 0.03, 0.72), bevel=0.006) for s in (-1, 1)] + [box((x0, 0.42, zb + 0.07), (0.37, 0.045, 0.44), bevel=0.008), box((x0, 0.375, 0.37), (0.34, 0.045, 0.04), bevel=0.008), limb((x0, 0.38, 0.37), (x0, 0.0, 0.37), 0.02, 0.022, seg=8)], 'bed'), light, 0.9)
    it.add(box((x0, 0.447, zb + 0.09), (0.28, 0.014, 0.32), bevel=0.003), paint('#33333a', 'metal', rough=0.35), 0.4)
    rnd = random.Random(5)
    lines = []
    for r in range(11):
        x = x0 - 0.12
        while x < x0 + 0.1:
            w = rnd.uniform(0.012, 0.045)
            if not (r < 4 and x < x0 - 0.04):
                lines.append(box((min(x + w / 2, x0 + 0.12), 0.456, zb - 0.045 + r * 0.027), (w, 0.012, 0.016)))
            x += w + 0.01
    lines.append(box((x0 - 0.085, 0.456, zb - 0.003), (0.075, 0.012, 0.085)))
    it.add(kit.join(lines, 'type'), paint('#8a8c94', 'metal', rough=0.3, edge=1.0), 0.0)
    # an ink ball waiting on the frame
    it.add(kit.join([ball((x0 + 0.125, 0.49, z + 0.33), 0.052, sq=(1, 0.7, 1))], 'ink'), paint('#16151a', 'leather', rough=0.3), 0.5)
    it.add(limb((x0 + 0.125, 0.52, z + 0.33), (x0 + 0.14, 0.61, z + 0.33), 0.013, 0.019, seg=8), light, 0.4)
    # washed sheets drying on a string to a pole
    a, b = (x0 + 0.29, 1.06, z + 0.09), (0.43, 1.0, 0.3)
    it.add(kit.join([limb((0.43, 0, 0.3), (0.43, 1.05, 0.3), 0.015, 0.013, seg=7), box((0.4, 0.02, 0.3), (0.12, 0.035, 0.05), bevel=0.008), box((0.42, 0.02, 0.3), (0.05, 0.035, 0.3), bevel=0.008)], 'pole'), wood, 0.7)
    cc, dd = (x0 - 0.3, 1.02, z + 0.1), (x0 + 0.3, 1.02, z + 0.1)
    it.add(kit.join([tube([a, add(lerp(a, b, 0.5), (0, -0.03, 0)), b], 0.0045, seg=5), tube([cc, add(lerp(cc, dd, 0.5), (0, -0.025, 0)), dd], 0.0045, seg=5)], 'string'), paint('#a8946a', 'cloth'), 0.4)
    sheets, text = [], []
    for i, (p, q, t0, w, h) in enumerate(((a, b, 0.24, 0.13, 0.26), (a, b, 0.74, 0.13, 0.27))):
        d = kit.norm(kit.sub(q, p))
        n = kit.norm((-d[2], 0, d[0]))
        o = add(lerp(p, q, t0), (0, -0.022, 0))

        def at(u, v, off=0.0):
            bow = 0.02 * math.sin(v * 4 + i * 2) * v
            return add(add(o, kit.mul(d, (u - 0.5) * w)), (n[0] * (bow + off), -h * v, n[2] * (bow + off)))
        sheets.append(sheet(at, 6, 12, 0.006))
        for off in (0.0045, -0.0045):
            text += [tube([at(0.14, v, off), at(0.86 - 0.3 * (j % 4 == 3), v, off)], 0.0034, seg=4, samples=1) for j, v in enumerate([0.2 + 0.07 * k for k in range(10)])]
    it.add(kit.join(sheets, 'sheets'), paint('#e0d6ba', 'cloth', wash=0.6), 1.2)
    it.add(kit.join(text, 'text'), paint('#2a1c14', 'cloth', wash=0, edge=0), 0.0)
    it.add(kit.join([box((0.24, 0.02 + 0.014 * i, 0.12), (0.2, 0.011, 0.27), rot=(0, 0.08 * math.sin(i * 5), 0)) for i in range(8)], 'ream'), paper(), 0.9)
    it.finish()


@recipe('herb_dryer')
def herb_dryer():
    it = Piece('herb_dryer', tris=3100, turn=(0, 0, 0.38))
    wood = paint(OLD, 'wood', dirt=0.35)
    it.add(kit.join([limb((s * 0.42, 0, k * 0.3), (s * 0.38, 1.12, k * 0.03), 0.024, 0.02, seg=8) for s in (-1, 1) for k in (-1, 1)] + [limb((-0.46, 1.08, 0), (0.46, 1.08, 0), 0.024, 0.024, seg=9)] + [limb((-0.43, 0.72, k * 0.13), (0.43, 0.72, k * 0.13), 0.016, 0.016, seg=7) for k in (-1, 1)] + [limb((s * 0.41, 0.72, -0.14), (s * 0.41, 0.72, 0.14), 0.015, 0.015, seg=7) for s in (-1, 1)], 'frame'), wood, 1.2)
    greens = {'sage': '#6d7a52', 'moss': '#4f6330', 'lav': '#6a5a86', 'hay': '#a08a4a', 'red': '#8a3a2a'}
    heads = Lot()
    rnd = random.Random(12)
    ties = []

    def bundle(x, y, z, kind, L, seed):
        """Stalks tied at the top, their leaves and flowers hanging down."""
        rnd = random.Random(seed)
        for i in range(8):
            a = i / 8 * TAU
            r = 0.026 + 0.04 * (i % 2)
            tip = (x + math.cos(a) * r * 1.35, y - L * rnd.uniform(0.82, 1.05), z + math.sin(a) * r * 1.35)
            mid = (x + math.cos(a) * r * 0.75, y - L * 0.42, z + math.sin(a) * r * 0.75)
            heads.put(paint('#6f7a44', 'cloth', wash=0.9), tube([(x, y + 0.02, z), mid, tip], [0.005, 0.005, 0.004], seg=4, samples=1))
            m = paint(greens[kind], 'fur', wash=1.0, vary=0.16, scale=0.6)
            if kind in ('lav', 'red'):
                heads.put(m, limb(lerp(mid, tip, 0.2), tip, 0.024, 0.013, seg=5, rings=3))
            else:
                for t in (0.1, 0.7):
                    p = lerp(mid, tip, t)
                    q = add(p, (math.cos(a + t * 5) * 0.055, -0.065, math.sin(a + t * 5) * 0.055))
                    heads.put(m, limb(p, q, 0.032, 0.01, sq=0.4, seg=5, rings=2))
        ties.append(ring((x, y - 0.03, z), 0.016, 0.008, seg=10, rseg=5, flat=1.5))
        ties.append(tube([(x, y - 0.02, z), (x, y + 0.04, z)], 0.004, seg=4, samples=1))
    for i, (x, kind, L) in enumerate(((-0.31, 'sage', 0.27), (-0.15, 'lav', 0.24), (0.0, 'hay', 0.29), (0.16, 'moss', 0.25), (0.31, 'red', 0.26))):
        bundle(x, 1.04, 0.0, kind, L, i)
    for i, (x, z, kind, L) in enumerate(((-0.26, 0.13, 'moss', 0.26), (-0.02, 0.13, 'red', 0.22), (0.24, 0.13, 'sage', 0.27), (-0.14, -0.13, 'hay', 0.25), (0.12, -0.13, 'lav', 0.22))):
        bundle(x, 0.68, z, kind, L, i + 20)
    heads.pour(it, 1.5)
    it.add(kit.join(ties, 'ties'), paint('#c9b78e', 'cloth'), 0.6)
    # garlic on a string at one end
    it.add(kit.join([kit.transform(lathe([(0, -0.03), (0.02, -0.03), (0.035, -0.008), (0.026, 0.016), (0.007, 0.034), (0, 0.036)], seg=9), rot=(0, 0, 0.4 * s), at=(0.44 + 0.012 * s, 0.98 - 0.042 * i, 0.05 + 0.024 * s)) for i in range(6) for s in (-1, 1)], 'garlic'), paint('#d8cfba', 'bone', wash=0.8), 0.9)
    # mortar and pestle on a block below
    it.add(stone((0.03, 0.055, 0.05), (0.42, 0.11, 0.3), rot=(0, 0.1, 0), seed=4), paint(STONE, 'stone', dirt=0.3), 0.6)
    c = (0.03, 0.11, 0.05)
    it.add(lathe([(0, 0), (0.07, 0), (0.06, 0.02), (0.085, 0.06), (0.11, 0.13), (0.118, 0.145), (0.095, 0.145), (0.07, 0.07), (0, 0.06)], c=c, seg=26), paint('#a39c8c', 'stone', wash=1.0), 1.0)
    it.add(limb(add(c, (0.02, 0.08, 0)), add(c, (0.12, 0.25, 0.04)), 0.028, 0.017, seg=10), paint('#8d8676', 'stone', wash=1.0), 0.7)
    it.add(kit.noise_displace(ball(add(c, (0, 0.095, 0)), 0.078, sq=(1, 0.3, 1)), 0.012, 0.03, 2), paint('#6d8a3a', 'fur', wash=0.9), 0.4)
    it.add(kit.join([limb((-0.3 + rnd.uniform(-0.08, 0.6), 0.008, 0.25 + rnd.uniform(-0.05, 0.13)), (-0.3 + rnd.uniform(-0.08, 0.6), 0.008, 0.27 + rnd.uniform(-0.05, 0.13)), 0.008, 0.004, sq=0.5, seg=5, rings=2) for _ in range(5)], 'fallen'), paint('#6d7a52', 'fur'), 0.4)
    it.finish()


@recipe('caged_raven')
def caged_raven():
    it = Piece('caged_raven', tris=4800, turn=(0, 0, 0.4))
    dark = paint('#6a5a4a', 'metal', rough=0.5, wash=1.0, vary=0.1)
    # the stand: a post on three feet
    it.add(kit.join([lathe([(0, 0.08), (0.045, 0.08), (0.026, 0.14), (0.02, 0.3), (0.04, 0.34), (0.02, 0.38), (0.03, 0.44), (0.09, 0.48), (0, 0.48)], seg=16)] + [tube([(0, 0.12, 0), (math.cos(a) * 0.14, 0.13, math.sin(a) * 0.14), (math.cos(a) * 0.26, 0.04, math.sin(a) * 0.26), (math.cos(a) * 0.32, 0.03, math.sin(a) * 0.32)], [0.024, 0.02, 0.017, 0.022], seg=8, samples=4) for a in (0.5, 0.5 + TAU / 3, 0.5 + 2 * TAU / 3)], 'stand'), dark, 1.0)
    y, R = 0.48, 0.27
    it.add(lathe([(0, 0), (R + 0.02, 0), (R + 0.025, 0.035), (R + 0.005, 0.045), (0, 0.03)], c=(0, y, 0), seg=36), paint('#4a4038', 'metal', rough=0.7, metal=0.6, wash=1.0), 0.7)
    bars = []
    for i in range(14):
        a = (i + 0.5) / 14 * TAU
        c, s = math.cos(a), math.sin(a)
        bars.append(tube([(c * R, y + 0.03, s * R), (c * R, y + 0.42, s * R), (c * R * 0.8, y + 0.56, s * R * 0.8), (c * 0.03, y + 0.68, s * 0.03)], 0.0068, seg=5, samples=3))
    it.add(kit.join(bars + [ring((0, y + h, 0), R, 0.009, seg=36, rseg=5, flat=1.4) for h in (0.2, 0.42)] + [ring((0, y + 0.72, 0), 0.032, 0.009, rot=(math.pi / 2, 0, 0), seg=16, rseg=6), ball((0, y + 0.68, 0), 0.026, sub=2)], 'bars'), dark, 2.6)
    py = y + 0.17
    it.add(limb((-0.26, py, 0), (0.26, py, 0), 0.012, 0.012, seg=8), paint(OAK, 'wood'), 0.5)
    black, sheen = paint('#2c2c38', 'fur', wash=0.6, edge=1.0, vary=0.12), paint('#3a4258', 'fur', wash=0.8, edge=1.0)
    # legs stay on the perch; the bird above them shifts its weight
    it.add(kit.join([limb((s * 0.028, py + 0.012, 0), (s * 0.03, py + 0.07, -0.01), 0.007, 0.011, seg=6, rings=2) for s in (-1, 1)] + [tube([(s * 0.028 + d * 0.012, py + 0.012, -0.012), (s * 0.028 + d * 0.012, py + 0.018, 0.012), (s * 0.028 + d * 0.014, py - 0.006, 0.02)], [0.006, 0.006, 0.002], seg=5, samples=2) for s in (-1, 1) for d in (-1, 0, 1)], 'feet'), paint('#3a3630', 'bone'), 0.6)
    b, h = 'body', 'head'
    before = len(it.parts)
    it.pivot(b, (0, py, 0))
    body = kit.fuse([limb((0, py + 0.09, -0.03), (0, py + 0.17, 0.035), 0.068, 0.058), limb((0, py + 0.16, 0.03), (0, py + 0.225, 0.045), 0.05, 0.036), limb((0, py + 0.08, -0.05), (0, py + 0.0, -0.17), 0.042, 0.03, sq=0.5, hint=(0, 1, 0))], 0.0075, 1)
    it.add(body, black, 1.2, move=b)
    wings = [limb((s * (0.055 + 0.004 * j), py + 0.165 - 0.018 * j, 0.03 - 0.012 * j), (s * (0.04 - 0.004 * j), py + 0.03 - 0.012 * j, -0.13 - 0.014 * j), 0.028 - 0.003 * j, 0.01, sq=0.45, hint=(1, 0, 0), seg=7, rings=3) for s in (-1, 1) for j in range(4)]
    tail = [limb((0.014 * (j - 1), py + 0.03, -0.12), (0.024 * (j - 1), py - 0.05, -0.2), 0.02, 0.013, sq=0.4, hint=(0, 1, 0), seg=6, rings=2) for j in range(3)]
    it.add(kit.join(wings + tail, 'wings'), sheen, 1.2, move=b)
    n = (0, py + 0.235, 0.045)
    k = 1.28
    it.pivot(h, (0, py + 0.235 * k, 0.045 * k))
    head = kit.fuse([ball(add(n, (0, 0.028, 0.012)), 0.047, sq=(0.92, 0.95, 1.1)), limb(add(n, (0, -0.02, 0)), add(n, (0, 0.02, 0.005)), 0.04, 0.042)], 0.006, 1)
    it.add(head, black, 0.8, move=h)
    it.add(kit.join([limb(add(n, (0, 0.03, 0.05)), add(n, (0, 0.012, 0.128)), 0.02, 0.004, sq=0.85, seg=8, rings=4), limb(add(n, (0, 0.014, 0.05)), add(n, (0, 0.002, 0.105)), 0.013, 0.004, seg=7, rings=3)], 'beak'), paint('#3f3b38', 'bone', rough=0.35), 0.6, move=h)
    it.add(kit.join([ball(add(n, (s * 0.039, 0.036, 0.034)), 0.0095, sub=2) for s in (-1, 1)], 'eyes'), paint('#e0a83a', 'gem', emit=0.35), 0.4, move=h)
    for p in it.parts[before - 1:]:  # (a big bird for its cage)
        kit.transform(p[0], scale=k, pivot=(0, py, 0))
    # a cup of seed, feathers on the tray, a tag with a name scratched out
    it.add(lathe([(0, 0), (0.03, 0), (0.036, 0.035), (0.03, 0.035), (0, 0.025)], c=(0.17, py + 0.01, 0.09), seg=14), brass(), 0.5)
    it.add(kit.join([limb((x, y + 0.04, z), (x + math.cos(a) * 0.09, y + 0.042, z + math.sin(a) * 0.09), 0.012, 0.004, sq=0.3, hint=(0, 1, 0), seg=6, rings=3) for x, z, a in ((0.08, 0.14, 0.4), (-0.14, 0.1, 2.0), (-0.02, 0.19, 5.6))], 'moulted'), black, 0.4)
    it.add(limb((0.3, 0.008, 0.22), (0.38, 0.008, 0.31), 0.014, 0.004, sq=0.3, hint=(0, 1, 0), seg=6, rings=3), black, 0.3)
    it.add(plate([(-0.045, -0.035), (0.045, -0.035), (0.045, 0.025), (0, 0.045), (-0.045, 0.025)], 0.008, at=(0.0, y - 0.035, R + 0.0), bevel=0.002, bseg=1), brass(), 0.4)
    it.finish()


# ---------------------------------------------------------------- H. throne halls and rich rooms


@recipe('throne_iron')
def throne_iron():
    it = Piece('throne_iron', tris=3900, turn=(0, 0, 0.4))
    black, nail = paint('#3a3a42', 'metal', rough=0.5, wash=1.0, edge=0.9), paint('#6a625e', 'metal', rough=0.42, wash=1.0, edge=0.9)
    hot = paint('#ff4a14', 'glow', emit=0.9)
    it.add(kit.join([box((0, 0.045, 0), (0.9, 0.09, 0.86), bevel=0.012), box((0, 0.115, -0.03), (0.76, 0.05, 0.72), bevel=0.01)], 'step'), black, 0.8)
    # the fire behind the plates shows wherever two of them meet
    it.add(kit.join([box((0, 0.27, -0.06), (0.54, 0.28, 0.5)), box((0, 0.72, -0.31), (0.44, 0.7, 0.07))], 'core'), hot, 0.5)
    rnd = random.Random(6)
    P = []

    def sheet_(c, size, rot=(0, 0, 0)):
        P.append(box(c, size, rot=tuple(r + rnd.uniform(-0.025, 0.025) for r in rot), bevel=0.007, bseg=1))
    for j, (y, h) in enumerate(((0.2, 0.1), (0.315, 0.1))):  # the seat's front and sides
        for x, w in (((-0.16, 0.24), (0.13, 0.28)) if j else ((-0.09, 0.36), (0.19, 0.17))):
            sheet_((x, y, 0.2), (w, h, 0.03))
        for s in (-1, 1):
            for z, d in (((-0.18, 0.22), (0.08, 0.24)) if (j + (s > 0)) % 2 else ((-0.09, 0.4), (0.16, 0.08))):
                sheet_((s * 0.285, y, z), (0.03, h, d))
    for x, z, w, d in ((-0.14, 0.05, 0.27, 0.3), (0.145, 0.05, 0.27, 0.3), (0.0, -0.2, 0.56, 0.17)):
        sheet_((x, 0.405, z), (w, 0.032, d))
    y = 0.44
    for j, h in enumerate((0.2, 0.17, 0.21)):  # the back, course over course
        for x, w in (((-0.13, 0.22), (0.12, 0.25)) if j % 2 else ((-0.17, 0.12), (0.055, 0.31))):
            sheet_((x, y + h / 2, -0.265), (w, h - 0.014, 0.03))
        y += h
    for s in (-1, 1):
        sheet_((s * 0.235, 0.74, -0.31), (0.04, 0.66, 0.12))
        sheet_((s * 0.325, 0.6, -0.03), (0.11, 0.045, 0.52))
        sheet_((s * 0.325, 0.5, 0.18), (0.075, 0.18, 0.05))
    P.append(plate([(-0.27, 0), (0.27, 0), (0.2, 0.09), (0.1, 0.11), (0, 0.2), (-0.1, 0.11), (-0.2, 0.09)], 0.05, at=(0, 1.02, -0.29), bevel=0.008))
    it.add(kit.join(P, 'plates'), black, 2.2)
    it.add(rivets([(x, y, 0.218) for x in (-0.25, -0.04, 0.03, 0.24) for y in (0.17, 0.35)] + [(s * 0.2, y, -0.247) for s in (-1, 1) for y in (0.47, 0.62, 0.79, 0.98)], 0.011, 1), nail, 0.0)

    def spike_(a, d, L, r):
        """A great square nail: a flat head at a, its point along d."""
        shaft = kit.shade_flat(limb((0, 0, 0), (0, L, 0), r, r * 0.08, seg=4, rings=2))
        head = kit.shade_flat(lathe([(0, -0.028), (r * 1.3, -0.02), (r * 2.1, 0.0), (r * 1.6, 0.014), (0, 0.016)], seg=6))
        return [kit.aim(o, d, at=a) for o in (shaft, head)]
    N = []
    for i in range(9):  # a crown of them, driven up through the back
        t = (i - 4) / 4
        N += spike_((t * 0.2, 0.92 - 0.1 * abs(t), -0.35), (t * 0.75, 1, -0.05), 0.46 - 0.18 * abs(t) - 0.05 * (i % 2), 0.023)
    for s in (-1, 1):
        N += spike_((s * 0.29, 0.62, 0.17), (s * 0.1, 0.12, 1), 0.2, 0.02)
        N += spike_((s * 0.36, 0.62, 0.15), (s * 0.4, 0.15, 1), 0.16, 0.018)
        for z in (-0.2, -0.02):
            N += spike_((s * 0.34, 0.58, z), (s, 0.55, 0), 0.14, 0.017)
    N += spike_((0.24, 0.1, 0.36), (1, 0.03, 0.12), 0.18, 0.016)
    it.add(kit.join(N, 'nails'), nail, 2.0)
    it.finish()


def fallen_cloth(c, w, d, color, seed, turn=0.0, mark=None):
    """A banner lying crumpled on the floor: [(object, paint, detail)]."""
    def fn(u, v):
        x, z = (u - 0.5) * w, (v - 0.5) * d
        fold = 0.03 * abs(math.sin(u * 8 + v * 3 + seed)) + 0.022 * abs(math.sin(v * 9 - u * 4 + seed * 2))
        edge = min(u, 1 - u, v, 1 - v)
        return (x + 0.03 * math.sin(v * 8 + seed), 0.012 + fold * min(1, edge * 6), z * (1 + 0.12 * math.sin(u * 15 + seed) * max(0, v)))
    o = sheet(fn, 36, 26, 0.011)
    out = [(o, paint(color, 'cloth', wash=1.0, vary=0.12), 1.0)]
    if mark:
        s = 0.3 * min(w, d)
        lines = [[(x * s / w + 0.5, 0.5 - y * s / d) for x, y in st] for st in SIGNS[mark]]
        out.append((kit.join([tube([add(fn(u, v), (0, 0.007, 0)) for u, v in st], 0.011, seg=5, samples=2) for st in lines], 'mark'), paint('#c9a050', 'cloth', wash=0.7), 0.0))
    for q, _, _ in out:
        kit.transform(q, rot=(0, turn, 0), at=c)
    return out


@recipe('throne_broken')
def throne_broken():
    it = Piece('throne_broken', tris=3600, turn=(0, 0, 0.35))
    rock, gold_ = paint('#7d766a', 'stone', wash=0.95, edge=0.75), gilt()
    raw = paint('#b3aa98', 'stone', wash=0.7)
    parts = []
    # upright first: seat, arms and a back whose crest is gone
    parts.append((stone((0, 0.05, 0), (0.6, 0.1, 0.56), seed=2), rock, 0.6))
    parts.append((stone((0, 0.23, 0.0), (0.5, 0.27, 0.48), seed=3), rock, 0.7))
    back = stone((0, 0.56, -0.2), (0.52, 0.78, 0.11), seed=4)
    for i, (x, y, r) in enumerate(((-0.2, 0.98, 0.13), (0.02, 1.0, 0.11), (0.22, 0.92, 0.13), (0.1, 0.93, 0.07))):
        kit.cut(back, f.boulder((x, y, -0.2), r, sq=(1, 0.9, 1.6), seed=i + 4, n=16))
    parts.append((back, rock, 1.3))
    parts.append((kit.join([stone((s * 0.255, 0.43, 0.0), (0.09, 0.09, 0.44), seed=6 + s) for s in (-1, 1)] + [stone((s * 0.255, 0.3, 0.19), (0.08, 0.2, 0.08), seed=8 + s) for s in (-1, 1)], 'arms'), rock, 1.0))
    for s in (-1, 1):
        parts.append((lathe([(0, 0), (0.05, 0.0), (0.05, 0.03), (0.02, 0.045), (0, 0.045)], c=(s * 0.255, 0.43, 0.215), rot=(math.pi / 2, 0, 0), seg=16), gold_, 0.4))
    parts.append((kit.join([tube([(s * 0.21, 0.42, -0.142), (s * 0.21, 0.78, -0.142)], 0.013, seg=6, samples=2) for s in (-1, 1)] + [on_front('sun', (0, 0.62, -0.143), 0.13, 0.013)], 'inlay'), gold_, 0.0))
    parts.append((kit.subdiv(box((0, 0.385, 0.03), (0.4, 0.05, 0.38), bevel=0.02), 1), paint('#6a1c2c', 'cloth', wash=1.0, vary=0.14), 0.6))
    for o, m, d in parts:
        # thrown over on its side, propped a little by its own arm
        kit.transform(o, rot=(0, 0, 1.5), at=(0.44, 0.285, 0))
        it.add(kit.transform(o, rot=(0, -0.42, 0), at=(0.03, 0, -0.08)), m, d)
    for o, m, d in fallen_cloth((-0.02, 0, 0.17), 0.8, 0.52, '#6f1f28', 3, 0.35, None):
        it.add(o, m, d)
    # the crest, hacked off: half a sun, lying where it fell; and the axe's chips
    crest = stone((0, 0, 0), (0.28, 0.17, 0.1), seed=12)
    kit.cut(crest, f.boulder((-0.15, 0.09, 0), 0.09, seed=3))
    kit.transform(crest, rot=(-1.2, 0.5, 0), at=(0.26, 0.075, 0.33))
    it.add(crest, rock, 0.7)
    it.add(kit.transform(kit.transform(on_front('sun', (0, 0.0, 0.056), 0.07, 0.011), rot=(-1.2, 0.5, 0)), at=(0.26, 0.075, 0.33)), gold_, 0.0)
    it.add(kit.join([f.boulder((x, r * 0.5, z), r, seed=i, n=10) for i, (x, z, r) in enumerate(((-0.42, 0.3, 0.035), (-0.38, 0.16, 0.05), (0.42, 0.16, 0.035), (0.05, 0.42, 0.03), (0.42, 0.42, 0.028), (-0.43, -0.28, 0.045)))], 'chips'), raw, 0.8)
    fit(it, 0.88, -0.026, -0.022)
    it.finish()


@recipe('side_seat')
def side_seat():
    it = Piece('side_seat', tris=3600, turn=(0, 0, 0.42))
    gold_ = gilt()
    blue, rot_ = paint('#34486a', 'cloth', wash=1.0, vary=0.18), paint('#15151a', 'cloth', wash=0.3, edge=0)
    legs = []
    for sx in (-1, 1):
        for sz in (-1, 1):
            k = 0.86 if sz < 0 else 1.0
            legs.append(tube([(sx * 0.22 * k, 0.27, sz * 0.19), (sx * 0.26 * k, 0.2, sz * 0.225), (sx * 0.23 * k, 0.08, sz * 0.2), (sx * 0.25 * k, 0.015, sz * 0.23)], [0.032, 0.03, 0.017, 0.024], seg=8, samples=4))
    it.add(kit.join(legs, 'legs'), gold_, 1.1)
    it.add(kit.join([box((0, 0.265, sz * 0.2), (0.46 if sz > 0 else 0.4, 0.055, 0.035), bevel=0.012) for sz in (-1, 1)] + [box((sx * 0.215, 0.265, 0), (0.035, 0.055, 0.4), bevel=0.012) for sx in (-1, 1)] + [kit.transform(ball((0, 0, 0), 0.05, sq=(1.4, 0.7, 0.4), sub=2), at=(0, 0.262, 0.222))], 'rail'), gold_, 0.9)
    pad = kit.subdiv(box((0, 0.315, 0.0), (0.42, 0.085, 0.38), bevel=0.03), 2)
    kit.inflate(pad, (0.02, 0.36, 0.03), 0.17, -0.035)
    it.add(kit.noise_displace(pad, 0.016, 0.08, 2), blue, 0.9)
    # the back: an oval in a gilt frame between two curling posts
    c, A, B = (0, 0.68, -0.235), 0.17, 0.21
    oval = lambda k, z=0.0: [(math.cos(i / 40 * TAU) * A * k, c[1] + math.sin(i / 40 * TAU) * B * k, c[2] + z) for i in range(41)]
    back = [tube(oval(1.06), 0.022, seg=8, samples=1)]
    back += [tube([(s * 0.18, 0.27, -0.2), (s * 0.2, 0.42, -0.215), (s * 0.15, 0.52, -0.23)], [0.026, 0.022, 0.018], seg=8) for s in (-1, 1)]
    back += [tube([(s * 0.03, c[1] + B * 1.05, c[2]), (s * 0.09, c[1] + B * 1.28, c[2]), (s * 0.14, c[1] + B * 1.1, c[2] + 0.01), (s * 0.11, c[1] + B * 1.0, c[2] + 0.02)], [0.02, 0.017, 0.013, 0.008], seg=7, samples=4) for s in (-1, 1)]
    back += [kit.transform(ball((0, 0.042, 0), 0.034, sq=(0.5, 1.2, 0.45), sub=2), rot=(0, 0, a), at=(0, c[1] + B * 1.12, c[2])) for a in (-0.7, 0, 0.7)]
    back += [tube([(s * 0.205, 0.47, -0.22), (s * 0.25, 0.5, -0.1), (s * 0.255, 0.475, 0.06), (s * 0.25, 0.49, 0.13), (s * 0.25, 0.46, 0.155), (s * 0.245, 0.435, 0.13)], [0.019, 0.02, 0.02, 0.02, 0.016, 0.01], seg=8, samples=4) for s in (-1, 1)]
    back += [tube([(s * 0.25, 0.475, 0.09), (s * 0.255, 0.38, 0.13), (s * 0.23, 0.28, 0.12)], [0.017, 0.02, 0.022], seg=8) for s in (-1, 1)]
    it.add(kit.join(back, 'back'), gold_, 2.0)
    it.add(kit.noise_displace(ball((c[0], c[1], c[2]), 1.0, sq=(A * 1.02, B * 1.02, 0.045), sub=4), 0.012, 0.07, 4), blue, 0.8)
    # rotten through: holes, horsehair, mould
    it.add(kit.join([kit.transform(splat((0, 0, 0), r, i, 0.7, 0.05), rot=rot, at=p) for i, (p, r, rot) in enumerate((((-0.05, c[1] + 0.05, c[2] + 0.041), 0.045, (math.pi / 2, 0, 0)), ((0.07, c[1] - 0.09, c[2] + 0.038), 0.03, (math.pi / 2, 0, 0.6)), ((0.1, 0.345, 0.1), 0.05, (0, 0, 0)), ((-0.12, 0.35, -0.02), 0.035, (0, 1, 0))))], 'holes'), rot_, 0.0)

    def tuft(rnd):
        p = rnd.choice(((-0.05, c[1] + 0.04, c[2] + 0.045), (0.1, 0.35, 0.1), (0.1, 0.35, 0.1), (0.2, 0.31, 0.16)))
        return add(p, (rnd.uniform(-0.03, 0.03), 0, rnd.uniform(-0.01, 0.03))), (rnd.uniform(-1, 1), rnd.uniform(-0.6, 0.8), rnd.uniform(0, 1))
    it.add(straws(18, tuft, 2, 0.07, 0.004), paint('#a8946a', 'cloth'), 0.8)
    it.add(sheet(lambda u, v: (0.05 + 0.14 * u, 0.29 - (0.13 + 0.06 * math.sin(u * 9)) * v, 0.2 + 0.03 * math.sin(v * 2.5) + 0.01 * math.sin(u * 12)), 12, 8, 0.008), blue, 0.5)
    it.finish()


@recipe('war_banner_stand')
def war_banner_stand():
    it = Piece('war_banner_stand', tris=2800, turn=(0, 0, 0.4))
    wood, gold_ = paint('#4a3424', 'wood', edge=0.8), gilt()
    it.add(kit.join([box((0, 0.04, 0), (0.78, 0.07, 0.085), rot=(0, 0.6, 0), bevel=0.018), box((0, 0.04, 0), (0.78, 0.068, 0.085), rot=(0, -0.95, 0), bevel=0.018)] + [tube([(math.cos(a) * 0.24, 0.07, math.sin(a) * 0.24), (math.cos(a) * 0.1, 0.12, math.sin(a) * 0.1), (0, 0.26, 0)], 0.017, seg=7) for a in (-0.6, math.pi - 0.6, 0.95, math.pi + 0.95)] + [limb((0, 0.05, 0), (0, 1.32, 0), 0.02, 0.016, seg=10)], 'stand'), wood, 1.0)
    it.add(kit.join([kit.blade((0, 1.33, 0), (0, 1.5, 0), 0.07, 0.022, taper=0.5, point=0.6), ball((0, 1.32, 0), 0.03), ring((0, 0.27, 0), 0.026, 0.01, seg=14, flat=1.6), limb((-0.35, 1.2, 0.035), (0.35, 1.2, 0.035), 0.013, 0.013, seg=8, rings=2), ball((-0.365, 1.2, 0.035), 0.025), ball((0.365, 1.2, 0.035), 0.025)], 'gilt'), gold_, 1.1)
    m = 'cloth'
    it.pivot(m, (0, 1.2, 0.035))

    def flag(u, v, off=0.0):
        x = (u - 0.5) * 0.6 * (1 - 0.05 * v)
        cut = 0.17 * (1 - abs(u - 0.5) * 2) ** 0.8  # two tails
        rag = 0.02 * math.sin(u * 31) + 0.014 * math.sin(u * 67)
        y = 1.19 - v * (0.9 - cut + rag + (0.08 if u > 0.82 else 0))
        z = 0.045 + 0.028 * math.sin(u * 9 + v * 3.4) * (0.25 + v) + 0.05 * v * v
        return (x, y, z + off)
    red = paint('#7a1f26', 'cloth', wash=0.95, vary=0.12)
    field = sheet(flag, 60, 40, 0.01)
    for i, (u, v, r) in enumerate(((0.8, 0.62, 0.045), (0.2, 0.8, 0.03), (0.62, 0.86, 0.022))):  # arrows went through it
        kit.cut(field, f.boulder(flag(u, v), r, seed=i + 3, n=14))
    it.add(field, red, 1.7, move=m)
    pale = paint('#d0a850', 'cloth', wash=0.7)
    s = 0.3
    lines = [[(0.5 + x * s, 0.4 - y * s * 0.68) for x, y in st] for st in SIGNS['swords']] + [[(0.5 + x * 0.17, 0.15 - y * 0.1) for x, y in st] for st in ([(-0.9, -0.6), (-0.9, 0.6), (-0.4, 0.0), (0, 0.9), (0.4, 0.0), (0.9, 0.6), (0.9, -0.6), (-0.9, -0.6)],)]
    it.add(kit.join([tube([flag(u, v, 0.006) for u, v in [kit.lerp((*a, 0), (*b, 0), t)[:2] for a, b in zip(st, st[1:]) for t in (0, 0.33, 0.66)] + [st[-1]]], 0.013, seg=5, samples=1) for st in lines], 'device'), pale, 0.0, move=m)
    it.add(kit.join([tube([flag(u, 0.02 + 0.9 * j / 14, 0.004) for j in range(15)], 0.011, seg=5, samples=1) for u in (0.04, 0.96)], 'border'), pale, 0.0, move=m)
    it.add(kit.join([ring((x, 1.2, 0.035), 0.02, 0.007, rot=(0, 0, math.pi / 2), seg=12, rseg=5) for x in (-0.27, -0.14, 0.14, 0.27)], 'loops'), gold_, 0.6, move=m)
    it.add(kit.join([tube([(s_ * 0.33, 1.2, 0.05), (s_ * 0.345, 1.05, 0.06), (s_ * 0.335, 0.93, 0.06)], 0.007, seg=5) for s_ in (-1, 1)] + [limb((s_ * 0.335, 0.94, 0.06), (s_ * 0.335, 0.85, 0.06), 0.012, 0.02, seg=8, rings=2) for s_ in (-1, 1)], 'tassels'), pale, 0.7)
    it.finish()


def frame_(w, h, t=0.045, mat=None):
    """An empty picture frame about the origin, facing +z."""
    return kit.join([box((0, s * h / 2, 0), (w + t, t, 0.03), bevel=0.009, bseg=1) for s in (-1, 1)] + [box((s * w / 2, 0, 0), (t, h - t, 0.026), bevel=0.009, bseg=1) for s in (-1, 1)], 'frame')


@recipe('treasure_heap')
def treasure_heap():
    it = Piece('treasure_heap', tris=3000)
    copper, dull = paint('#bd7646', 'metal', rough=0.42, wash=0.8, vary=0.16), paint('#8a7a4a', 'metal', rough=0.5, wash=1.0, vary=0.14)
    H, R = 0.27, 0.42
    edge = lambda a: R * (1 + 0.09 * math.sin(a * 3 + 1) + 0.05 * math.sin(a * 7))
    top = lambda d, a=None: H * max(0.0, 1 - (d / (R if a is None else edge(a))) ** 1.5)

    def mound(u, v):
        a = u * TAU
        r = v * edge(a)
        return (math.cos(a) * r, 0.004 + H * (1 - v ** 1.5), math.sin(a) * r)
    it.add(kit.noise_displace(sheet(mound, 90, 34, 0.03), 0.004, 0.05, 4), paint('#472719', 'metal', rough=0.6, wash=0.8), 0.8)
    rnd = random.Random(15)
    flat, real, few = [], [], []
    first = lathe([(0.037, -0.007), (0.037, 0.005), (0, 0.005)], seg=8)
    n = 300
    for i in range(n):  # coins: most are only painted on the heap, the rest lie loose on it
        a = i * 2.39996
        q = ((i + 0.5) / n) ** 0.5
        loose = i % 4 == 0
        slope, j = 1.5 * H / R * q ** 0.5, 0.3 if loose else 0.07
        d = (math.cos(a) * slope + rnd.uniform(-j, j), 1, math.sin(a) * slope + rnd.uniform(-j, j))
        k = kit.aim(kit.copy(first), d, at=(math.cos(a) * edge(a) * q, 0.004 + H * (1 - q ** 1.5) + (0.017 if loose else 0.009), math.sin(a) * edge(a) * q))
        (few if i % 20 == 0 else real if loose else flat).append(k)
    kit.delete(first)
    it.add(kit.join(flat, 'flat'), copper, 0.0)
    it.add(kit.join(real, 'coins'), copper, 3.4)
    it.add(kit.join(few, 'dull'), dull, 3.4)
    # frames without their pictures, one snapped
    a = kit.transform(kit.transform(frame_(0.36, 0.46), rot=(-0.55, 0.0, 0.35)), at=(-0.13, 0.36, -0.12))
    it.add(a, gilt(), 0.9)
    it.add(kit.join([plate([(-0.17, -0.22), (-0.02, -0.22), (-0.06, -0.08), (-0.17, 0.02)], 0.006), plate([(0.17, 0.22), (0.17, 0.08), (0.05, 0.14), (-0.02, 0.22)], 0.006)], 'canvas'), paint('#4a4436', 'cloth', wash=0.9), 0.4)
    kit.transform(kit.transform(it.parts[-1][0], rot=(-0.55, 0.0, 0.35)), at=(-0.13, 0.36, -0.12))
    b = kit.join([box((0, -0.13, 0), (0.3, 0.045, 0.03), bevel=0.009, bseg=1), box((-0.13, 0.02, 0), (0.045, 0.27, 0.026), bevel=0.009, bseg=1), box((0.16, -0.06, 0), (0.045, 0.13, 0.026), rot=(0, 0, -0.5), bevel=0.009, bseg=1)], 'snapped')
    it.add(kit.transform(kit.transform(b, rot=(-1.1, 0.0, 0.2)), at=(0.24, 0.12, 0.24)), paint('#7a5a30', 'wood', wash=0.9, edge=0.9), 0.7)
    # glass: bright, worthless, chipped
    for i, (c, x, z, r, h) in enumerate((('#2f9a5a', 0.06, 0.17, 0.05, 0.025), ('#b8283a', -0.2, 0.2, 0.045, 0.02), ('#3a6ac0', 0.24, 0.0, 0.05, 0.025), ('#c9a030', -0.02, 0.32, 0.038, 0.02), ('#8a3ab0', 0.1, -0.03, 0.045, 0.03), ('#2f9a5a', -0.34, 0.08, 0.035, 0.015), ('#b8283a', 0.33, 0.36, 0.036, 0.024))):
        d = math.hypot(x, z)
        it.add(cut_gem((x, top(d, math.atan2(z, x)) + h + 0.012, z), r, 0.7, 7, rot=(0.6 * math.sin(i * 2), i, 0.6 * math.cos(i * 3))), paint(c, 'gem', rough=0.08, emit=0.12), 0.4)
    # a trampled goblet, a crown with every setting empty
    g = goblet(None, (0, 0, 0), 0.4, 1.5)[1]
    kit.inflate(g, (0.03, 0.05, 0.1), 0.05, -0.02)
    it.add(kit.transform(g, rot=(0.35, 0, 0), at=(-0.25, 0.1, 0.24)), paint('#8d8a86', 'metal', rough=0.45, wash=1.0), 0.6)
    crown = [ring((0, 0, 0), 0.085, 0.009, seg=26, flat=2.4)] + [plate([(-0.026, 0), (0.026, 0), (0.0, 0.085 if i != 2 else 0.035)], 0.009, at=(math.sin(a) * 0.085, 0.012, math.cos(a) * 0.085), rot=(0, a, 0)) for i, a in enumerate([j / 6 * TAU for j in range(6)])]
    crown = kit.join(crown, 'crown')
    pits = kit.join([ball((math.sin(a) * 0.094, 0.002, math.cos(a) * 0.094), 0.011, sub=1) for a in [j / 6 * TAU for j in range(6)]], 'pits')
    for o, m, d in ((crown, dull, 1.0), (pits, paint('#17120e', 'cloth', wash=0, edge=0), 0.0)):
        kit.transform(o, scale=(1.1, 1, 0.85))
        it.add(kit.transform(o, rot=(0.45, 0.3, -0.2), at=(0.1, 0.31, 0.06)), m, d)
    it.finish()


@recipe('display_plinth')
def display_plinth():
    it = Piece('display_plinth', tris=3200, turn=(0, 0, 0.4))
    marble = paint('#a9a294', 'stone', wash=0.9, edge=0.7, vary=0.12)
    it.add(stone((0, 0.045, 0), (0.66, 0.09, 0.66), seed=1, rough=0.005), marble, 0.6)
    it.add(stone((0, 0.12, 0), (0.54, 0.07, 0.54), seed=2, rough=0.005), marble, 0.6)
    it.add(stone((0, 0.33, 0), (0.44, 0.37, 0.44), seed=3, rough=0.005), marble, 0.7)
    it.add(stone((0, 0.55, 0), (0.56, 0.08, 0.56), seed=4, rough=0.005), marble, 0.7)
    veins = paint('#6a645c', 'stone', wash=0, edge=0)
    it.add(kit.join([tube([(x, y, 0.223), (x + 0.06, y - 0.07, 0.223), (x + 0.04, y - 0.13, 0.223), (x + 0.13, y - 0.2, 0.223)], [0.004, 0.006, 0.004, 0.002], seg=4, samples=3) for x, y in ((-0.2, 0.5), (0.02, 0.48))] + [tube([(-0.223, 0.48, 0.1), (-0.223, 0.36, 0.02), (-0.223, 0.25, -0.05)], 0.004, seg=4)], 'veins'), veins, 0.0)
    it.add(box((0.0, 0.33, 0.226), (0.24, 0.12, 0.014), bevel=0.004), brass(), 0.4)
    it.add(kit.join([box((0, 0.365 - 0.024 * i, 0.235), (0.17 - 0.05 * (i == 3), 0.007, 0.004)) for i in range(4)], 'words'), paint('#2a1f14', 'cloth', wash=0, edge=0), 0.0)
    cushion = kit.subdiv(box((0, 0.62, 0), (0.42, 0.075, 0.42), bevel=0.03), 2)
    kit.inflate(cushion, (0, 0.67, 0), 0.2, -0.02)
    it.add(cushion, paint('#5a1a28', 'cloth', wash=1.0, vary=0.12), 0.7)
    it.add(kit.join([ball((sx * 0.21, 0.615, sz * 0.21), 0.022, sub=2) for sx in (-1, 1) for sz in (-1, 1)], 'tassels'), gilt(), 0.4)
    # the helm: a hollow bucket with a comb, its two halves fallen a finger apart
    steel, inside = paint('#8f939b', 'metal', rough=0.38, wash=1.0), paint('#15120f', 'cloth', wash=0, edge=0)
    y = 0.655
    for s in (-1, 1):
        shell = lathe([(0, 0.4), (0.06, 0.392), (0.13, 0.345), (0.162, 0.26), (0.168, 0.12), (0.18, 0.0), (0.168, 0.0), (0.155, 0.12), (0.148, 0.255), (0.115, 0.335), (0.05, 0.375), (0, 0.38)], sq=1.12, seg=48)
        kit.subdiv(shell, 1)
        # the blow came down from the front: a ragged line through crown and brow
        edge = [(0.012, 0.5), (0.028, 0.36), (0.0, 0.3), (0.03, 0.22), (0.006, 0.13), (0.03, 0.06), (0.012, -0.1)]
        out = [(x * 1.0 - 0.005 * s, yy) for x, yy in edge]
        kit.cut(shell, plate((out + [(-0.6 * s, -0.1), (-0.6 * s, 0.5)]), 1.2))
        parts = [(shell, steel, 1.2)]
        parts.append((kit.join([limb((s * 0.035, 0.215, 0.186), (s * 0.12, 0.215, 0.142), 0.011, 0.01, seg=6)] + [ball((s * (0.05 + 0.03 * (i % 3)), 0.12 - 0.035 * (i // 3), 0.194 - 0.014 * (i % 3)), 0.0085, sub=1) for i in range(6)], 'slits'), inside, 0.0))
        parts.append((kit.join([tube([(s * 0.172, 0.215, -0.02), (s * 0.128, 0.24, 0.145), (s * 0.04, 0.245, 0.189)], 0.013, seg=6), tube([(s * 0.183, 0.012, -0.0), (s * 0.13, 0.012, 0.142), (s * 0.03, 0.012, 0.199)], 0.012, seg=6)], 'trim'), brass(), 0.8))
        for o, m, d in parts:
            kit.transform(o, rot=(0, 0.1, -s * 0.2), at=(s * 0.035, y - 0.01 + (0.006 if s > 0 else 0), 0), pivot=(s * 0.12, 0, 0))
            it.add(o, m, d)
    it.finish()


def capital(y, r, w, seed=1):
    """The square head of a column, its top at y."""
    return kit.join([stone((0, y - 0.04, 0), (w, 0.08, w), seed=seed), lathe([(0, y - 0.18), (r, y - 0.18), (r * 1.08, y - 0.16), (r * 1.02, y - 0.145), (r * 1.2, y - 0.1), (w * 0.46, y - 0.075), (0, y - 0.075)], seg=36)], 'capital')


@recipe('gilded_pillar')
def gilded_pillar():
    it = Piece('gilded_pillar', tris=3500)
    rock, gold_ = paint('#8a8478', 'stone', wash=0.95), paint('#c08e34', 'metal', rough=0.36, wash=1.0, vary=0.1)
    r = 0.185
    it.add(stone((0, 0.05, 0), (0.62, 0.1, 0.62), seed=2), rock, 0.7)
    it.add(lathe([(0, 0.1), (0.26, 0.1), (0.27, 0.135), (0.23, 0.165), (0.24, 0.185), (r + 0.01, 0.21), (0, 0.21)], seg=40), rock, 0.7)
    it.add(capital(1.15, r, 0.56, 3), rock, 1.0)
    shaft = lathe([(0, 0.2), (r, 0.2), (r * 0.99, 0.5), (r * 0.96, 1.0), (0, 1.0)], seg=60)
    kit.subdiv(shaft, 1)
    it.add(kit.noise_displace(shaft, 0.006, 0.08, 4), rock, 0.9)
    y0, y1, bare = 0.21, 0.98, 0.47  # bare: how far up the thieves got
    scars, holes, vines, leaves, berries = [], [], [], [], []
    for way in (1, -1):
        ang = lambda t: way * t * 1.45 * TAU + 0.9
        on = lambda t, k=1.0, dy=0.0: (math.cos(ang(t)) * r * k, y0 + (y1 - y0) * t + dy, math.sin(ang(t)) * r * k)
        # below, only the vine's pale bed and the prised nail holes are left
        scars.append(tube([on(i / 80 * bare) for i in range(81)], 0.019, seg=6, samples=1))
        holes += [ball(on(i / 9 * bare), 0.013, sub=1) for i in range(1, 9)]
        # above, the gold still climbs, its torn end bent out
        start = bare + (0.0 if way > 0 else 0.13)
        vine = [on(start + (1 - start) * i / 50, 1.07) for i in range(51)]
        n = kit.norm((vine[0][0], 0, vine[0][2]))
        loose = [add(vine[0], (n[0] * 0.12, -0.12, n[2] * 0.12)), add(vine[0], (n[0] * 0.085, -0.045, n[2] * 0.085))]
        vines.append(tube(loose + vine, [0.008, 0.018] + [0.024] * 51, seg=8, samples=1))
        for i in range(11):
            t = start + (1 - start) * (i + 0.6) / 11.5
            s = 1 if i % 2 else -1
            p, a = on(t, 1.13), ang(t)
            o = slab(lambda u, v: ((2 * u - 1) * 0.062 * math.sin(math.pi * min(1, v * 0.92 + 0.06)) ** 0.8 * (1 + 0.25 * math.cos(v * 19)), 0.135 * v - 0.02 * abs(2 * u - 1), 0.022 * math.sin(v * 3) - 0.02 * (2 * u - 1) ** 2), lambda u, v: 0.012, 6, 9)
            kit.transform(o, rot=(0, 0, 0.5 if s > 0 else math.pi - 0.5))
            leaves.append(kit.transform(o, rot=(0, math.pi / 2 - a, 0), at=(p[0], p[1] + s * 0.008, p[2])))
            if i % 3 == 1:
                berries += [ball(add(on(t + 0.03, 1.16), (0, dy, 0)), 0.018, sub=1) for dy in (0.0, -0.028, -0.054)]
    it.add(kit.join(scars, 'scars'), paint('#c9c1ae', 'stone', wash=0.4), 0.0)
    it.add(kit.join(holes, 'holes'), paint('#2a2622', 'stone', wash=0, edge=0), 0.0)
    it.add(kit.join(vines, 'vines'), gold_, 1.7)
    it.add(kit.join(leaves, 'leaves'), gold_, 2.4)
    it.add(kit.join(berries, 'berries'), gold_, 0.8)
    it.add(kit.join([ring((0, 0.975, 0), r * 1.03, 0.012, seg=36)], 'collar'), gold_, 0.6)
    # one leaf they dropped, and the crowbar
    lf = kit.transform(plate([(0, 0), (0.05, 0.03), (0, 0.1), (-0.05, 0.03)], 0.01), rot=(-1.5, 0.6, 0), at=(0.26, 0.112, 0.27))
    it.add(lf, gold_, 0.4)
    it.add(kit.join([limb((-0.42, 0.014, 0.18), (-0.38, 0.014, 0.43), 0.012, 0.012, seg=7, rings=2), limb((-0.38, 0.014, 0.43), (-0.33, 0.026, 0.45), 0.013, 0.006, seg=7, rings=2)], 'crowbar'), iron(), 0.5)
    it.finish()


def fluted(y0, y1, r, n=16, deep=0.02, seg=96, nv=20, top=None):
    """A fluted drum; `top(angle)` gives a broken upper edge."""
    def skin(u, v):
        a = u * TAU
        q = r - deep * abs(math.sin(a * n / 2)) ** 1.6
        h = top(a) if top else y1
        return (math.cos(a) * q, y0 + (h - y0) * v, math.sin(a) * q)
    return sheet(skin, seg, nv, 0.03)


@recipe('broken_pillar')
def broken_pillar():
    it = Piece('broken_pillar', tris=3400)
    rock, raw = paint('#8a8478', 'stone', wash=0.95, dirt=0.3), paint('#b0a794', 'stone', wash=0.9, edge=0.9)
    at, r = (-0.16, 0, -0.17), 0.2
    put = lambda o: kit.transform(o, at=at)
    it.add(put(stone((0, 0.05, 0), (0.58, 0.1, 0.58), seed=2)), rock, 0.7)
    it.add(put(lathe([(0, 0.1), (0.25, 0.1), (0.26, 0.135), (0.22, 0.165), (0.23, 0.185), (0.2, 0.205), (0, 0.205)], seg=40)), rock, 0.7)
    # broken off on a slant, its edge splintered
    edge = lambda a: 0.76 + 0.13 * math.cos(a - 2.4) + 0.03 * math.sin(a * 5) + 0.022 * math.sin(a * 11 + 1)
    it.add(put(fluted(0.2, 0.8, r, top=edge)), rock, 1.5)

    def crown(u, v):
        a = u * TAU
        k = 1 - v
        q = (r - 0.008) * k
        rough_ = 0.05 * math.sin(a * 3 + v * 7) * v * k * 3
        return (math.cos(a) * q, edge(a) * k + (0.74 + 0.0) * v + rough_ + 0.03 * v * k, math.sin(a) * q)
    it.add(put(kit.noise_displace(sheet(crown, 60, 14, 0.012), 0.03, 0.05, 6)), raw, 0.8)
    # the drum it lost, on its side
    drum = [(fluted(-0.17, 0.17, r * 0.97), rock, 1.3)]
    for s in (-1, 1):
        cap = kit.subdiv(lathe([(0, s * 0.165), (r * 0.95, s * 0.165), (r * 0.95, s * 0.14), (0, s * 0.14)], seg=30), 2)
        drum.append((kit.noise_displace(cap, 0.03 if s > 0 else 0.008, 0.06, 3), raw if s > 0 else rock, 0.5))
    drum.append((lathe([(0, -0.175), (0.035, -0.175), (0.035, -0.16), (0, -0.16)], seg=12), paint('#2a2622', 'stone', wash=0, edge=0), 0.0))  # its dowel hole
    for o, m, d in drum:
        kit.transform(o, rot=(0, 0, math.pi / 2))
        it.add(kit.transform(o, rot=(0, -0.5, 0.0), at=(0.21, r * 0.95, 0.24)), m, d)
    it.add(kit.join([f.boulder((x, rr * 0.45, z), rr, seed=i + 5, n=12) for i, (x, z, rr) in enumerate(((-0.3, 0.3, 0.075), (-0.18, 0.4, 0.045), (0.36, -0.2, 0.08), (0.27, -0.34, 0.05), (-0.42, 0.2, 0.04), (0.42, -0.05, 0.035)))], 'rubble'), raw, 0.9)
    f.moss(it, [((-0.3, 0.105, 0.05), 0.07), ((0.22, 0.385, 0.22), 0.06), ((-0.24, 0.79, -0.1), 0.05)])
    fit(it, 0.98, 0, -0.02)
    it.finish()


@recipe('twisted_pillar')
def twisted_pillar():
    it = Piece('twisted_pillar', tris=4000)
    rock, pale = paint('#57525a', 'stone', wash=1.0, edge=0.8), paint('#77707a', 'stone', wash=1.0, edge=0.9)
    it.add(stone((0, 0.05, 0), (0.62, 0.1, 0.62), seed=2), rock, 0.7)
    it.add(capital(1.15, 0.2, 0.58, 5), rock, 0.9)
    y0, y1, turns = 0.09, 1.0, 0.85

    def skin(u, v):
        a = u * TAU
        w = a - v * turns * TAU
        lobe = 0.5 + 0.5 * math.cos(w * 3)  # three strands wound together
        r = 0.135 + 0.085 * lobe ** 0.7 + 0.03 * (1 - math.sin(v * math.pi)) ** 2
        return (math.cos(a) * r, y0 + (y1 - y0) * v, math.sin(a) * r)
    body = sheet(skin, 90, 60, 0.02)
    it.add(kit.noise_displace(body, 0.008, 0.06, 3), rock, 1.7)
    # a face on each strand's swelling, mouths open, all looking up its climb
    first = kit.fuse([ball((0, 0, 0), 0.085, sq=(0.86, 1.2, 0.7)), limb((0, 0.025, 0.055), (0, -0.018, 0.072), 0.012, 0.018), ball((0, -0.075, 0.03), 0.034, sq=(1, 0.8, 0.9))] + [limb((k * 0.056, 0.036, 0.045), (k * 0.014, 0.03, 0.062), 0.013, 0.012) for k in (-1, 1)] + [ball((k * 0.045, -0.02, 0.043), 0.022) for k in (-1, 1)], 0.0045, 1)
    for k in (-1, 1):
        kit.inflate(first, (k * 0.03, 0.012, 0.06), 0.021, -0.022)
    kit.inflate(first, (0, -0.052, 0.062), 0.026, -0.036)
    faces, holes = [], []
    rnd = random.Random(8)
    for s in range(3):
        for j in range(3):
            v = 0.17 + 0.3 * j + 0.09 * s
            if v > 0.92:
                continue
            a = v * turns * TAU + s * TAU / 3
            r = 0.2
            at = (math.cos(a) * r, y0 + (y1 - y0) * v, math.sin(a) * r)
            rot = (-0.12, math.pi / 2 - a, 0)
            roll = -0.45 + rnd.uniform(-0.15, 0.15)
            k = rnd.uniform(0.92, 1.12)
            o = kit.transform(kit.copy(first), rot=(0, 0, roll), scale=k)
            faces.append(kit.transform(o, rot=rot, at=at))
            h = kit.join([ball((q * 0.03, 0.012, 0.047), 0.011, sub=2) for q in (-1, 1)] + [ball((0, -0.053, 0.043), 0.014, sq=(0.8, 1.3, 1), sub=2)], 'holes')
            kit.transform(h, rot=(0, 0, roll), scale=k)
            holes.append(kit.transform(h, rot=rot, at=at))
    kit.delete(first)
    it.add(kit.join(faces, 'faces'), pale, 2.4)
    it.add(kit.join(holes, 'holes'), paint('#0f0d10', 'cloth', wash=0, edge=0), 0.0)
    it.finish()


def coals(c, r, n, seed, color, emit, dark='#2c2826', h=0.05):
    """A bed of coals in a bowl: [(object, paint, detail)]."""
    rnd = random.Random(seed)
    bed = kit.noise_displace(ball(c, r, sq=(1, 0.16, 1), sub=4), 0.02, 0.04, seed)
    lit, dead = [], []
    for i in range(n):
        a, d = i * 2.4, r * 0.86 * ((i + 0.5) / n) ** 0.5
        o = f.boulder(add(c, (math.cos(a) * d, h * (1 - (d / r) ** 2) + r * 0.08, math.sin(a) * d)), rnd.uniform(0.022, 0.038), seed=i, n=8)
        (dead if i % 3 == 0 else lit).append(o)
    out = [(bed, paint(dark, 'stone', wash=1.0), 0.5), (kit.join(lit, 'lit'), paint(color, 'glow', emit=emit), 0.9)]
    out.append((kit.join(dead, 'dead'), paint(dark, 'stone', wash=1.0), 0.6))
    return out


@recipe('brazier_dragon')
def brazier_dragon():
    it = Piece('brazier_dragon', tris=3850)
    bronze = paint('#8f6236', 'metal', rough=0.42, wash=1.0, vary=0.12, edge=0.85)
    it.add(kit.join([lathe([(0, 0), (0.4, 0), (0.4, 0.035), (0.35, 0.05), (0.34, 0.075), (0, 0.08)], seg=40)], 'base'), paint(DARK, 'stone'), 0.7)
    # one dragon, sitting up, its wings raised; the other two are its copies
    body = kit.fuse([limb((0, 0.13, 0.17), (0, 0.27, 0.185), 0.06, 0.052), tube([(0, 0.26, 0.185), (0, 0.33, 0.2), (0, 0.37, 0.25), (0, 0.355, 0.3)], [0.05, 0.036, 0.03, 0.028], seg=10), ball((0, 0.36, 0.315), 0.036, sq=(0.95, 0.85, 1.1)), limb((0, 0.352, 0.33), (0, 0.33, 0.392), 0.026, 0.015), limb((0, 0.33, 0.325), (0, 0.302, 0.375), 0.017, 0.01)] + [ball((s * 0.055, 0.12, 0.2), 0.042, sq=(0.8, 1.1, 1.1)) for s in (-1, 1)] + [limb((s * 0.06, 0.1, 0.22), (s * 0.065, 0.088, 0.27), 0.022, 0.018) for s in (-1, 1)] + [limb((s * 0.04, 0.25, 0.215), (s * 0.045, 0.16, 0.27), 0.017, 0.013) for s in (-1, 1)], 0.0075, 1)
    bits = [tube([(s * 0.018, 0.385, 0.3), (s * 0.034, 0.42, 0.27), (s * 0.038, 0.435, 0.23)], [0.011, 0.008, 0.001], seg=6, samples=3) for s in (-1, 1)]
    bits += [spike((0, y, z), (0, 0.5, -1), 0.03, 0.009, 5) for y, z in ((0.17, 0.125), (0.21, 0.128), (0.25, 0.135), (0.3, 0.155), (0.345, 0.185), (0.385, 0.22))]
    bits.append(tube([(0, 0.11, 0.13), (0.09, 0.1, 0.12), (0.2, 0.095, 0.17), (0.255, 0.095, 0.24), (0.245, 0.11, 0.29)], [0.03, 0.026, 0.018, 0.011, 0.002], seg=8, samples=4))
    wings = []
    for s in (-1, 1):
        sh, wrist = (s * 0.045, 0.27, 0.15), (s * 0.15, 0.4, 0.14)
        tips = ((s * 0.05, 0.595, 0.2), (s * 0.16, 0.6, 0.165), (s * 0.235, 0.545, 0.1), (s * 0.23, 0.42, 0.05))
        wings.append(tube([sh, lerp(sh, wrist, 0.5), wrist], [0.018, 0.015, 0.015], seg=7, samples=3))
        wings += [tube([wrist, add(lerp(wrist, t, 0.55), (0, 0, 0.018)), t], [0.013, 0.009, 0.005], seg=6, samples=3) for t in tips]
        pts = [tips[0], tips[1], tips[2], tips[3], add(sh, (s * 0.015, -0.02, 0))]
        web = lambda u, v: add(lerp(wrist, lerp(pts[min(3, int(u * 4))], pts[min(3, int(u * 4)) + 1], u * 4 - min(3, int(u * 4))), v * (1 - 0.16 * math.sin((u * 4 % 1) * math.pi) * v)), (0, 0, 0.012 * math.sin(v * 3)))
        wings.append(sheet(web, 24, 6, 0.007))
    one = [body, kit.join(bits, 'bits'), kit.join(wings, 'wings')]
    eyes = kit.join([ball((s * 0.027, 0.372, 0.335), 0.0075, sub=2) for s in (-1, 1)], 'eyes')
    sets = [[] for _ in range(4)]
    for i in range(3):
        for k, o in enumerate((*one, eyes)):
            sets[k].append(kit.transform(kit.copy(o), rot=(0, i * TAU / 3 + 0.35, 0)))
    for o in (*one, eyes):
        kit.delete(o)
    for objs, d in zip(sets[:3], (1.9, 1.3, 2.1)):
        it.add(kit.join(objs, 'dragons'), bronze, d)
    it.add(kit.join(sets[3], 'eyes'), paint('#ff7a22', 'glow', emit=1.2), 0.3)
    bowl = lathe([(0, 0.5), (0.08, 0.505), (0.2, 0.555), (0.285, 0.635), (0.3, 0.67), (0.315, 0.68), (0.31, 0.7), (0.285, 0.695), (0.26, 0.64), (0, 0.6)], seg=44)
    it.add(bowl, bronze, 1.2)
    it.add(rivets([(math.cos(a) * 0.307, 0.672, math.sin(a) * 0.307) for a in [i / 24 * TAU for i in range(24)]], 0.012, 1), bronze, 0.0)
    for o, m, d in coals((0, 0.645, 0), 0.265, 22, 4, '#ff5a14', 1.1):
        it.add(o, m, d)
    it.finish()


@recipe('brazier_blue')
def brazier_blue():
    it = Piece('brazier_blue', tris=3700)
    dark = paint('#45464e', 'metal', rough=0.5, wash=1.0, edge=0.9)
    it.add(stone((0, 0.035, 0), (0.6, 0.07, 0.6), rot=(0, 0.3, 0), seed=4), paint(DARK, 'stone'), 0.6)
    # a stem of twisted iron on three clawed feet
    it.add(kit.join([tube([(math.cos(a + t * 3) * 0.045, 0.12 + 0.4 * t, math.sin(a + t * 3) * 0.045) for t in [i / 8 for i in range(9)]], 0.026, seg=8, samples=2) for a in (0, TAU / 3, 2 * TAU / 3)] + [tube([(math.cos(a) * 0.05, 0.17, math.sin(a) * 0.05), (math.cos(a) * 0.16, 0.18, math.sin(a) * 0.16), (math.cos(a) * 0.24, 0.1, math.sin(a) * 0.24), (math.cos(a) * 0.29, 0.075, math.sin(a) * 0.29)], [0.03, 0.026, 0.02, 0.026], seg=8, samples=4) for a in (0.5, 0.5 + TAU / 3, 0.5 + 2 * TAU / 3)], 'stem'), dark, 1.2)
    it.add(lathe([(0, 0.49), (0.07, 0.5), (0.2, 0.54), (0.275, 0.61), (0.29, 0.655), (0.27, 0.655), (0.24, 0.61), (0, 0.585)], seg=40), dark, 1.0)
    # nine skulls sit round the rim, looking out
    first = trinkets.skull((0, 0, 0), 0.068, jaw=False)
    n = 9
    tints = [paint(c, 'bone', wash=1.0) for c in (BONE, '#b8ab8a')]
    for (o, m, d), kind in zip(first, ('bone', 'eyes', 'teeth')):
        copies = []
        for i in range(n):
            a = i / n * TAU + 0.12
            q = kit.transform(kit.copy(o), rot=(-0.42 + 0.1 * math.sin(i * 3), 0, 0.14 * math.sin(i * 5)))  # chins out, eyes up
            copies.append(kit.transform(q, rot=(0, math.pi / 2 - a, 0), at=(math.cos(a) * 0.298, 0.7, math.sin(a) * 0.298)))
        kit.delete(o)
        if kind == 'eyes':
            it.add(kit.join(copies, 'eyes'), paint('#4a9aff', 'glow', emit=0.9), 0.4)
        elif kind == 'bone':
            it.add(kit.join(copies[::2], 'skulls'), tints[0], d)
            it.add(kit.join(copies[1::2], 'skulls2'), tints[1], d)
        else:
            it.add(kit.join(copies, 'teeth'), tints[0], 0.0)
    for o, m, d in coals((0, 0.625, 0), 0.225, 16, 7, '#3f8aff', 0.8, '#24282e'):
        it.add(o, m, d)
    # frost has crept down the bowl
    it.add(kit.join([limb((math.cos(a) * 0.27, 0.585, math.sin(a) * 0.27), (math.cos(a) * 0.268, 0.585 - L, math.sin(a) * 0.268), 0.013, 0.002, seg=6, rings=3) for a, L in ((0.4, 0.12), (0.7, 0.07), (1.5, 0.14), (1.8, 0.09), (2.6, 0.11), (3.4, 0.08), (4.3, 0.12), (5.2, 0.1), (5.9, 0.07))], 'ice'), paint('#a8c8dc', 'gem', rough=0.12), 0.9)
    it.finish()


@recipe('brazier_out')
def brazier_out():
    it = Piece('brazier_out', tris=3400)
    rust = paint('#5e4a3e', 'metal', rough=0.6, metal=0.75, wash=1.0, vary=0.14)
    parts = []
    # upright: a basket bowl on three legs
    parts.append((lathe([(0, 0.5), (0.1, 0.505), (0.22, 0.56), (0.27, 0.65), (0.285, 0.66), (0.28, 0.675), (0.255, 0.67), (0.205, 0.575), (0, 0.52)], seg=40), 1.3))
    legs = [tube([(math.cos(a) * 0.25, 0.62, math.sin(a) * 0.25), (math.cos(a) * 0.17, 0.4, math.sin(a) * 0.17), (math.cos(a) * 0.2, 0.15, math.sin(a) * 0.2), (math.cos(a) * 0.3, 0.0, math.sin(a) * 0.3)], 0.018, seg=8, samples=4) for a in (0.3, 0.3 + TAU / 3, 0.3 + 2 * TAU / 3)]
    parts.append((kit.join(legs + [ring((0, 0.2, 0), 0.185, 0.011, seg=26, flat=1.6)] + [spike((math.cos(a) * 0.275, 0.665, math.sin(a) * 0.275), (math.cos(a) * 0.4, 1, math.sin(a) * 0.4), 0.07, 0.014, 6) for a in [i / 9 * TAU for i in range(9)] if abs(a - 1.4) > 0.2], 'legs'), 1.3))
    for o, d in parts:
        # over on its side, its mouth to the room
        kit.transform(o, rot=(1.72, 0, 0), at=(0, 0.3, -0.42))
        it.add(kit.transform(o, rot=(0, -0.42, 0), at=(-0.06, 0, -0.02)), rust, d)
    ash = paint('#8d877e', 'stone', wash=0.7, vary=0.14)

    def fan(u, v):
        a = (u - 0.5) * 1.9 - 0.42
        r = 0.02 + v * (0.52 + 0.06 * math.sin(u * 19) + 0.04 * math.sin(u * 43))
        return (-0.1 + math.sin(a) * r * 0.98, 0.004 + 0.1 * (1 - v) ** 1.3 * (1 - (2 * u - 1) ** 2 * 0.6) + 0.004 * math.sin(u * 40 + v * 16), -0.08 + math.cos(a) * r)
    it.add(kit.noise_displace(sheet(fan, 60, 18, 0.024), 0.005, 0.05, 2), ash, 1.6)
    rnd = random.Random(4)
    black, grey = [], []
    for i in range(20):
        a, r = rnd.uniform(-1.2, 0.45), rnd.uniform(0.05, 0.5)
        (black if i % 3 else grey).append(f.boulder((-0.1 + math.sin(a) * r, 0.02 + 0.09 * (1 - r / 0.55), -0.08 + math.cos(a) * r), rnd.uniform(0.018, 0.04), seed=i, n=9))
    it.add(kit.join(black, 'coals'), paint('#1f1b1a', 'stone', wash=1.0, edge=0.9), 1.0)
    it.add(kit.join(grey, 'burnt'), paint('#5a544e', 'stone', wash=1.0), 0.6)
    # someone walked through it since
    it.add(kit.join([ball((0.08 + 0.1 * i, 0.012, 0.2 + 0.11 * i), 0.05, sq=(0.55, 0.12, 1.1), rot=(0, 0.6, 0), sub=2) for i in range(1)] + [splat((0.05, 0.022, 0.24), 0.045, 3, 1.4, 0.1)], 'print'), paint('#4a4540', 'stone', wash=0.4), 0.0)
    fit(it, 0.88, 0.127, -0.009)
    it.finish()


SKULLS = ((0.0, 1.04, 0.0), (0.27, 0.86, 0.06), (-0.28, 0.9, 0.04), (0.13, 0.76, 0.24), (-0.17, 0.72, 0.22), (0.18, 0.95, -0.2), (-0.13, 0.93, -0.22))


@recipe('candelabrum_skull')
def candelabrum_skull():
    it = Piece('candelabrum_skull', tris=3800)
    dark = paint('#47454a', 'metal', rough=0.52, wash=1.0, edge=0.9)
    # an iron tree: roots, a trunk that twists, a bough for each skull
    parts = [tube([(math.cos(a) * 0.03, 0.24, math.sin(a) * 0.03), (math.cos(a) * 0.09, 0.09, math.sin(a) * 0.09), (math.cos(a) * 0.2, 0.03, math.sin(a) * 0.2), (math.cos(a + 0.25) * (0.3 + 0.05 * (i % 2)), 0.014, math.sin(a + 0.25) * (0.3 + 0.05 * (i % 2)))], [0.036, 0.034, 0.022, 0.006], seg=8, samples=4) for i, a in enumerate([j / 6 * TAU + 0.2 for j in range(6)])]
    parts += [tube([(math.cos(a + t * 2.4) * 0.022, 0.18 + 0.42 * t, math.sin(a + t * 2.4) * 0.022) for t in [i / 6 for i in range(7)]], [0.028] * 4 + [0.024, 0.022, 0.02], seg=8, samples=2) for a in (0, TAU / 3, 2 * TAU / 3)]
    for i, (x, y, z) in enumerate(SKULLS):
        b = (x * 0.1, 0.44 + 0.03 * i, z * 0.1) if i else (0, 0.58, 0)
        q = (x * 0.75 + 0.02 * math.sin(i * 3), y - 0.24, z * 0.75) if i else (0.03, 0.8, 0.01)
        parts.append(tube([b, q, (x, y - 0.12, z), (x, y - 0.07, z)], [0.022, 0.017, 0.014, 0.014], seg=8, samples=4))
        parts.append(lathe([(0, 0), (0.05, 0.004), (0.062, 0.016), (0.05, 0.02), (0, 0.016)], c=(x, y - 0.076, z), seg=14))
        if i in (1, 2, 4, 5):  # dead twigs
            parts.append(tube([q, add(q, (x * 0.22, 0.07, z * 0.3 + 0.03)), add(q, (x * 0.3, 0.14, z * 0.45))], [0.012, 0.008, 0.001], seg=6, samples=3))
    it.add(kit.join(parts, 'tree'), dark, 3.0)
    first = trinkets.skull((0, 0, 0), 0.066, jaw=False)
    bone, wax = paint(BONE, 'bone', wash=1.0), paint('#d9ccac', 'skin', wash=0.5, rough=0.45)
    for k, (o, m, d) in enumerate(first):
        copies = []
        for i, (x, y, z) in enumerate(SKULLS):
            a = math.atan2(x, z) if i else 0.2
            q = kit.transform(kit.copy(o), rot=(-0.2, 0, 0.12 * math.sin(i * 4)))
            copies.append(kit.transform(q, rot=(0, a * 0.8, 0), at=(x, y, z)))
        kit.delete(o)
        it.add(kit.join(copies, 'skulls'), m if k == 1 else bone, 2.2 if k == 0 else 0.0)
    runs, wicks = [], []
    rnd = random.Random(3)
    for i, (x, y, z) in enumerate(SKULLS):  # each candle, and the wax it let down the brow
        h = SKULL_CANDLES[i]
        runs.append(lathe([(0, 0), (0.03, 0), (0.022, 0.012), (0.0175, 0.02), (0.017, h * 0.95), (0.013, h), (0, h * 0.96)], c=(x, y + 0.05, z), seg=10))
        for j in range(4):
            a = j / 4 * TAU + rnd.uniform(-0.4, 0.4)
            runs.append(tube([(x + math.cos(a) * 0.016, y + 0.066, z + math.sin(a) * 0.016), (x + math.cos(a) * 0.045, y + 0.052, z + math.sin(a) * 0.045), (x + math.cos(a) * 0.066, y + rnd.uniform(-0.02, 0.03), z + math.sin(a) * 0.066)], [0.011, 0.009, 0.006], seg=5, samples=2))
        wicks.append(tube([(x, y + 0.05 + h * 0.95, z), (x, y + 0.062 + h, z)], 0.0025, seg=4, samples=1))
    it.add(kit.join(runs, 'wax'), wax, 1.7)
    it.add(kit.join(wicks, 'wicks'), paint('#1a1410'), 0.3)
    it.finish()


SKULL_CANDLES = (0.08, 0.05, 0.065, 0.045, 0.06, 0.07, 0.04)


@recipe('candelabrum_fallen')
def candelabrum_fallen():
    it = Piece('candelabrum_fallen', tris=3600)
    gold_, wax = paint('#8a6a3a', 'metal', rough=0.45, wash=1.0, vary=0.12), paint('#ddd2b6', 'skin', wash=0.5, rough=0.4)
    top = 0.72
    stem = [lathe([(0, 0), (0.17, 0), (0.175, 0.02), (0.12, 0.045), (0.05, 0.06), (0.024, 0.1), (0.022, 0.24), (0.042, 0.27), (0.022, 0.3), (0.018, 0.46), (0.036, 0.49), (0.018, 0.52), (0.016, top), (0, top)], seg=22)]
    ends = [((math.cos(a) * 0.25, top - 0.01, math.sin(a) * 0.25), a) for a in [i / 4 * TAU + 0.5 for i in range(4)]] + [((0, top + 0.05, 0), 0)]
    for (x, y, z), a in ends[:4]:
        stem.append(tube([(0, 0.5, 0), (x * 0.55, 0.47, z * 0.55), (x * 1.0, 0.56, z * 1.0), (x, y - 0.03, z)], [0.018, 0.015, 0.014, 0.013], seg=8, samples=5))
    stem += [lathe([(0, 0), (0.03, 0.002), (0.05, 0.016), (0.046, 0.02), (0.022, 0.012), (0.022, 0.034), (0, 0.034)], c=(x, y - 0.03, z), seg=14) for (x, y, z), _ in ends]
    o = kit.join(stem, 'stem')
    sticks = kit.join([lathe([(0, 0), (0.0185, 0), (0.018, L), (0.012, L + 0.004), (0, L)], c=(x, y, z), seg=10) for ((x, y, z), _), L in zip(ends, (0.06, 0.09, 0.035, 0.0, 0.07)) if L], 'sticks')
    # down it went: the foot in the air at one end, three arms on the floor
    for q, m, d in ((o, gold_, 2.2), (sticks, wax, 0.9)):
        kit.transform(q, rot=(0, 0.28, 0))
        kit.transform(q, rot=(0, 0, 1.4))
        it.add(kit.transform(q, rot=(0, -0.42, 0), at=(0.38, 0.175, -0.13)), m, d)
    # the pool it left, several times set and run again
    pools = [splat((-0.18, 0.004, 0.05), 0.27, 3, 0.85, 0.05), splat((-0.2, 0.012, 0.0), 0.17, 5, 1.0, 0.09), splat((0.05, 0.004, 0.2), 0.12, 7, 0.8, 0.07), splat((-0.33, 0.003, 0.3), 0.055, 9, 1, 0.09), splat((-0.05, 0.003, 0.34), 0.04, 4, 1, 0.09)]
    it.add(kit.join(pools, 'pool'), paint('#cfc4a8', 'skin', wash=0.6, rough=0.4, edge=0.7), 1.2)
    # candles that rolled away, one snapped
    it.add(kit.join([limb((0.12, 0.019, 0.38), (0.24, 0.019, 0.33), 0.018, 0.017, seg=9, rings=2), limb((0.27, 0.019, 0.38), (0.32, 0.019, 0.42), 0.018, 0.016, seg=9, rings=2), limb((-0.4, 0.019, -0.25), (-0.31, 0.02, -0.36), 0.018, 0.017, seg=9, rings=2), limb((-0.22, 0.03, 0.12), (-0.1, 0.034, 0.17), 0.018, 0.017, seg=9, rings=2)], 'rolled'), wax, 0.9)
    it.add(kit.join([limb((0.24, 0.02, 0.33), (0.262, 0.02, 0.321), 0.0035, 0.002, seg=5, rings=2), limb((-0.1, 0.034, 0.17), (-0.078, 0.036, 0.178), 0.0035, 0.002, seg=5, rings=2)], 'wicks'), paint('#1a1410'), 0.2)
    it.add(kit.join([splat((0.3, 0.003, -0.02), 0.09, 6, 0.7, 0.06)], 'soot'), paint('#2a2522', 'stone', wash=0.4), 0.4)
    fit(it, 0.86, 0, 0.099)
    it.finish()


def carved_face(c, s=1.0, beard=True):
    """A stern stone face as shapes to fuse: brow, nose, cheeks, a beard."""
    P = lambda x, y, z: (c[0] + x * s, c[1] + y * s, c[2] + z * s)
    out = [ball(P(0, 0, 0), 0.075 * s, sq=(0.9, 1.15, 0.95)), limb(P(0, 0.025, 0.066), P(0, -0.014, 0.082), 0.01 * s, 0.015 * s)]
    out += [limb(P(k * 0.05, 0.034, 0.05), P(k * 0.012, 0.026, 0.066), 0.013 * s, 0.012 * s) for k in (-1, 1)]
    out += [ball(P(k * 0.036, -0.016, 0.048), 0.019 * s) for k in (-1, 1)]
    if beard:
        out += [tube([P(x, -0.045, 0.05), P(x * 1.25, -0.095, 0.062), P(x * 0.8, -0.15 + abs(x) * 0.6, 0.06)], [0.02 * s, 0.022 * s, 0.006 * s], seg=7, samples=3) for x in (-0.045, -0.022, 0.0, 0.022, 0.045)]
    return out


@recipe('royal_statue')
def royal_statue():
    it = Piece('royal_statue', tris=4000, turn=(0, 0, 0.4))
    rock = paint('#8d877a', 'stone', wash=1.0, edge=0.8, dirt=0.35)
    it.add(stone((0, 0.07, 0), (0.62, 0.14, 0.56), seed=1), rock, 0.6)
    it.add(stone((0, 0.17, 0), (0.5, 0.08, 0.44), seed=2), rock, 0.6)
    y0 = 0.21

    def robe(u, v):
        a = u * TAU
        w = kit.curve([(0, 0.175), (0.3, 0.15), (0.65, 0.125), (1, 0.115)], v)
        fold = 1 + (0.11 * (1 - v) ** 0.7 + 0.015) * math.sin(a * 8 + math.sin(a * 2))
        return (math.cos(a) * w * fold * 1.05, y0 + 0.42 * v, math.sin(a) * w * fold * 0.8)

    def cloak(u, v):
        a = 1.5 * math.pi + (u - 0.5) * 3.5
        w = 0.17 + 0.09 * (1 - v)
        fold = 1 + 0.07 * math.sin(u * 26) * (1.1 - v)
        return (math.cos(a) * w * fold * 1.05, y0 + 0.01 + 0.62 * v, math.sin(a) * w * fold * 0.85 - 0.02)
    it.add(kit.join([sheet(robe, 84, 18, 0.02), limb((0, y0 + 0.04, 0), (0, y0 + 0.4, 0), 0.1, 0.09)], 'robe'), rock, 1.4)
    it.add(sheet(cloak, 60, 18, 0.024), rock, 1.2)
    fy = y0 + 0.76
    torso = [limb((0, y0 + 0.38, 0), (0, y0 + 0.58, 0.0), 0.11, 0.13, sq=0.72), limb((0, y0 + 0.62, 0.0), (0, y0 + 0.7, 0.01), 0.05, 0.045)]
    for k in (-1, 1):  # both hands on the pommel
        torso += [ball((k * 0.135, y0 + 0.6, -0.005), 0.062), limb((k * 0.15, y0 + 0.59, 0), (k * 0.165, y0 + 0.45, 0.06), 0.05, 0.042), limb((k * 0.165, y0 + 0.45, 0.06), (k * 0.035, y0 + 0.425, 0.185), 0.04, 0.026), ball((k * 0.018, y0 + 0.428, 0.198), 0.032, sq=(1.1, 0.8, 0.9))]
    torso += carved_face((0, fy, 0.02), 1.05)
    torso += [tube([(k * 0.05, fy + 0.03, -0.01), (k * 0.08, fy - 0.05, 0.0), (k * 0.085, fy - 0.12, 0.01)], [0.03, 0.03, 0.012], seg=8) for k in (-1, 1)]
    figure = kit.fuse(torso, 0.0075, 2)
    for k in (-1, 1):
        kit.inflate(figure, (k * 0.028, fy + 0.012, 0.09), 0.019, -0.015)
    it.add(kit.noise_displace(figure, 0.005, 0.03, 4), rock, 1.9)
    it.add(kit.join([tube([(x * 0.12, y0 + 0.62 - abs(x) * 0.02, -0.06 + 0.15 * (1 - x * x)) for x in [i / 6 - 1 for i in range(13)]], 0.026, seg=8, samples=2)], 'collar'), rock, 0.7)
    # the crown: thrown stones took two of its points
    cy = fy + 0.055
    pts = [plate([(-0.02, 0), (0.02, 0), (0.024, 0.035), (0, 0.08 * k), (-0.024, 0.035)], 0.014, at=(math.sin(a) * 0.076, cy + 0.02, 0.012 + math.cos(a) * 0.08), rot=(0, a, 0), bevel=0.003, bseg=1) for a, k in ((0, 1.1), (TAU / 7, 1), (2 * TAU / 7, 0.45), (3 * TAU / 7, 1), (4 * TAU / 7, 1), (6 * TAU / 7, 1))]
    band = lathe([(0.07, 0), (0.079, 0), (0.082, 0.04), (0.071, 0.04), (0.07, 0)], c=(0, cy - 0.012, 0.012), sq=1.05, seg=30)
    kit.cut(band, f.boulder((-0.075, cy + 0.035, 0.05), 0.036, seed=4))
    it.add(kit.join(pts + [band], 'crown'), rock, 1.4)
    it.add(kit.join([kit.blade((0, y0 + 0.36, 0.2), (0, y0 - 0.0, 0.2), 0.055, 0.026, taper=0.8, point=0.14), box((0, y0 + 0.365, 0.2), (0.17, 0.026, 0.03), bevel=0.007), limb((0, y0 + 0.36, 0.2), (0, y0 + 0.45, 0.2), 0.014, 0.014, seg=8), ball((0, y0 + 0.465, 0.2), 0.022)], 'sword'), rock, 1.1)
    # the stones, still where they landed, and a chip of crown
    it.add(kit.join([f.boulder((x, y + r * 0.6, z), r, seed=i + 2, n=12) for i, (x, y, z, r) in enumerate(((0.27, 0.0, 0.36, 0.05), (-0.22, 0.14, 0.23, 0.032), (-0.36, 0.0, 0.32, 0.038), (0.38, 0.0, 0.2, 0.03)))], 'stones'), paint('#5f5850', 'stone', wash=1.0), 0.7)
    it.add(kit.transform(plate([(-0.02, 0), (0.02, 0), (0.024, 0.035), (0, 0.08), (-0.024, 0.035)], 0.014, bevel=0.003, bseg=1), rot=(-1.45, 0.6, 0), at=(0.1, 0.152, 0.25)), rock, 0.3)
    f.moss(it, [((0.2, 0.215, 0.12), 0.045), ((-0.22, 0.145, -0.05), 0.06), ((0.13, y0 + 0.66, -0.02), 0.035)])
    it.finish()


@recipe('chained_statue')
def chained_statue():
    it = Piece('chained_statue', tris=4000, turn=(0, 0, 0.4))
    rock = paint('#837c70', 'stone', wash=1.0, edge=0.75, dirt=0.35)
    iron_ = paint('#5e4d44', 'metal', rough=0.55, metal=0.85, wash=1.0, edge=0.9)
    it.add(stone((0, 0.05, -0.05), (1.5, 0.1, 1.4), seed=2, rough=0.012), rock, 0.7)
    y = 0.1
    # on one knee, the head bowed, both arms up under a weight that is no longer there
    parts = [limb((0, y + 0.42, -0.14), (0, y + 0.78, -0.02), 0.2, 0.27, sq=0.75), ball((0, y + 0.4, -0.16), 0.22, sq=(1.05, 0.8, 0.9)), limb((0, y + 0.86, 0.02), (0, y + 0.93, 0.1), 0.095, 0.085)]
    parts += [ball((s * 0.12, y + 0.77, 0.12), 0.13, sq=(1, 0.8, 0.6)) for s in (-1, 1)]
    # legs: his right knee is down, the left foot planted
    parts += [limb((-0.14, y + 0.36, -0.08), (-0.27, y + 0.14, 0.27), 0.15, 0.12), limb((-0.27, y + 0.11, 0.27), (-0.26, y + 0.09, -0.3), 0.115, 0.075), limb((-0.26, y + 0.09, -0.3), (-0.26, y + 0.03, -0.42), 0.07, 0.05)]
    parts += [limb((0.14, y + 0.38, -0.08), (0.28, y + 0.46, 0.33), 0.155, 0.125), limb((0.28, y + 0.45, 0.33), (0.29, y + 0.1, 0.32), 0.115, 0.08), limb((0.29, y + 0.06, 0.28), (0.3, y + 0.05, 0.52), 0.08, 0.065, sq=0.8)]
    hands = ((-0.42, y + 1.27, 0.02), (0.42, y + 1.27, 0.02))
    for s, h in zip((-1, 1), hands):
        el = (s * 0.52, y + 0.96, 0.08)
        parts += [ball((s * 0.27, y + 0.86, -0.02), 0.135), limb((s * 0.28, y + 0.86, -0.02), el, 0.11, 0.09, bulge=0.02), limb(el, add(h, (0, -0.06, 0)), 0.092, 0.062, bulge=0.018, at=0.3), ball(add(h, (0, 0.01, 0.0)), 0.075, sq=(1.15, 0.6, 1.1))]
        # palms flat to the ceiling, fingers spread
        parts += [limb(add(h, (s * 0.02 + math.sin(a) * 0.05, 0.02, math.cos(a) * 0.05)), add(h, (s * 0.02 + math.sin(a) * 0.125, 0.035, math.cos(a) * 0.125)), 0.034, 0.026, seg=8) for a in [s * q for q in (-0.75, -0.25, 0.25, 0.75, 1.75)]]
    head = (0, y + 0.98, 0.17)
    face = [kit.transform(o, rot=(0.42, 0, 0), pivot=head) for o in carved_face(head, 1.75)]
    parts += face
    body = kit.fuse(parts, 0.0155, 2)
    kit.crease(body, (0, y + 0.86, 0.2), (0, y + 0.5, 0.06), 0.05, 0.03)
    for j in range(2):
        kit.crease(body, (-0.12, y + 0.6 - j * 0.09, 0.1), (0.12, y + 0.6 - j * 0.09, 0.1), 0.03, 0.018)
    kit.noise_displace(body, 0.014, 0.16, 3)
    kit.noise_displace(body, 0.006, 0.04, 8)
    it.add(body, rock, 2.0)
    it.add(kit.join([sheet(lambda u, v: ((u - 0.5) * (0.34 + 0.1 * v), y + 0.44 - 0.3 * v * (1 - 0.2 * math.sin(u * 13)), 0.05 + 0.13 * v + 0.02 * math.sin(u * 20)), 24, 8, 0.03)], 'cloth'), rock, 0.7)
    # the irons are real: cuffs, a collar, and chains down to rings in the floor
    cuffs, links = [], []
    for s, h in zip((-1, 1), hands):
        w = add(h, (s * 0.015, -0.13, 0.012))
        cuffs.append(ring(w, 0.082, 0.02, seg=24, flat=2.2))
        g = (s * 0.8, 0.02, 0.18 if s > 0 else 0.26)
        a = add(w, (s * 0.1, -0.01, 0.0))
        mid = add(lerp(a, g, 0.55), (s * 0.05, -0.08, 0.03))
        links.append(chain([a, mid, (g[0], 0.06, g[2])], 0.1, 0.066, 0.0125))
        cuffs += [kit.shade_flat(lathe([(0, 0), (0.09, 0), (0.08, 0.03), (0, 0.035)], c=g, seg=8)), ring(add(g, (0, 0.06, 0)), 0.045, 0.014, rot=(math.pi / 2, 0.4, 0), seg=18)]
    neck = (0, y + 0.9, 0.06)
    cuffs.append(ring(neck, 0.135, 0.024, rot=(0.5, 0, 0), seg=30, flat=1.8))
    links.append(chain([(0.02, y + 0.83, 0.2), (0.02, y + 0.55, 0.3), (-0.02, 0.36, 0.42), (-0.05, 0.13, 0.62)], 0.1, 0.066, 0.0125))
    cuffs += [kit.shade_flat(lathe([(0, 0), (0.09, 0), (0.08, 0.03), (0, 0.035)], c=(-0.05, 0.095, 0.66), seg=8))]
    it.add(kit.join(cuffs, 'cuffs'), iron_, 1.2)
    it.add(kit.join(links, 'chains'), iron_, 2.8)
    it.add(kit.join([f.boulder((x, 0.1 + r * 0.4 if abs(x) < 0.7 else r * 0.5, z), r, seed=i + 7, n=12) for i, (x, z, r) in enumerate(((-0.55, 0.42, 0.07), (-0.5, -0.5, 0.09), (0.55, -0.45, 0.07), (-0.6, 0.54, 0.04), (0.6, 0.5, 0.05), (0.84, -0.3, 0.06)))], 'rubble'), rock, 0.8)
    f.moss(it, [((-0.45, 0.105, 0.1), 0.1), ((0.5, 0.105, 0.05), 0.08), ((0.1, y + 0.93, -0.12), 0.07), ((-0.24, y + 0.97, -0.06), 0.06)])
    it.finish()


@recipe('petition_desk')
def petition_desk():
    it = Piece('petition_desk', tris=3900, turn=(0, 0, 0.35))
    wood, gold_ = paint('#5a2f24', 'wood', edge=0.8, wash=0.9), gilt()
    z = -0.08
    it.add(kit.join([box((0, 0.455, z), (0.94, 0.045, 0.52), bevel=0.01), box((0, 0.36, z), (0.86, 0.15, 0.44), bevel=0.008)] + [box((s * 0.31, 0.19, z), (0.24, 0.3, 0.42), bevel=0.01) for s in (-1, 1)] + [box((0, 0.24, z - 0.0), (0.4, 0.26, 0.03))], 'desk'), wood, 1.1)
    # gilding: edges, a mask on the middle, scrolled feet
    fz = z + 0.222
    trim = [box((0, 0.455, z + s * 0.262), (0.95, 0.018, 0.012)) for s in (-1, 1)] + [box((s * 0.473, 0.455, z), (0.012, 0.018, 0.52)) for s in (-1, 1)]
    for s in (-1, 1):
        x0, y0, w, h = s * 0.31, 0.19, 0.17, 0.2
        trim += [box((x0, y0 + k * h / 2, fz - 0.008), (w, 0.012, 0.012)) for k in (-1, 1)] + [box((x0 + k * w / 2, y0, fz - 0.008), (0.012, h, 0.012)) for k in (-1, 1)]
        trim.append(on_front('sun', (x0, y0, fz - 0.008), 0.062, 0.0065))
    it.add(kit.join(trim, 'trim'), gold_, 0.0)
    it.add(kit.join([tube([(0, 0.355, fz + 0.004), (s * 0.08, 0.385, fz + 0.004), (s * 0.18, 0.345, fz + 0.004), (s * 0.27, 0.375, fz + 0.004), (s * 0.35, 0.35, fz + 0.004)], [0.016, 0.013, 0.012, 0.01, 0.005], seg=7, samples=4) for s in (-1, 1)] + [ball((0, 0.36, fz + 0.004), 0.042, sq=(1, 1.1, 0.5))] + [ball((sx * k, 0.025, z + sz * 0.17), 0.04, sq=(1, 0.75, 1), sub=2) for sx in (-1, 1) for k in (0.22, 0.4) for sz in (-1, 1)], 'gilt'), gold_, 1.2)
    # petitions: folded letters in leaning piles, rolled ones between, every seal whole
    y = 0.48
    rnd = random.Random(10)
    pale, tan = paint('#ddd0ae', 'cloth', wash=0.85, vary=0.08), paint('#b8a27a', 'cloth', wash=0.9, vary=0.1)
    seal, cord = paint('#a01f1e', 'gem', rough=0.35), paint('#3a2a5a', 'cloth')
    lot, seals = Lot(), []

    def letter(p, w, d, t, turn, m, up=False):
        o = kit.transform(box((0, t / 2, 0), (w, t, d), rot=(rnd.uniform(-0.02, 0.02), 0, rnd.uniform(-0.03, 0.03)), bevel=0.003, bseg=1), rot=(0, turn, 0), at=p)
        lot.put(m, o)
        if up:
            seals.append(kit.noise_displace(lathe([(0, 0.008), (0.018, 0.009), (0.026, 0.004), (0.026, 0), (0, 0)], c=add(p, (0, t, 0)), seg=12), 0.004, 0.015, len(seals)))
    for x, zz, n in ((-0.34, z - 0.06, 15), (-0.13, z - 0.12, 9), (0.09, z - 0.08, 19), (0.3, z - 0.1, 12)):
        h = 0.0
        ox, oz = 0.0, 0.0
        for i in range(n):
            t = rnd.uniform(0.009, 0.017)
            ox += rnd.uniform(-0.007, 0.008)
            oz += rnd.uniform(-0.005, 0.008)
            letter((x + ox, y + h, zz + oz), rnd.uniform(0.15, 0.18), rnd.uniform(0.11, 0.13), t, rnd.uniform(-0.35, 0.35), pale if (i * 7 + n) % 3 else tan, i == n - 1)
            h += t
    for x, zz, a in ((-0.3, z + 0.17, 0.3), (-0.05, z + 0.15, -0.5), (0.14, z + 0.19, 0.2), (0.36, z + 0.13, 1.2)):
        letter((x, y, zz), 0.16, 0.115, 0.012, a, pale, True)
    ties = []
    for a, b in (((-0.22, y + 0.024, z + 0.21), (0.02, y + 0.024, z + 0.235)), ((0.2, y + 0.024, z + 0.02), (0.42, y + 0.024, z + 0.06)), ((0.24, y + 0.024, z + 0.075), (0.45, y + 0.024, z + 0.01)), ((0.27, y + 0.063, z + 0.04), (0.45, y + 0.063, z + 0.04))):
        lot.put(tan, limb(a, b, 0.022, 0.022, seg=9, rings=2))
        m = lerp(a, b, 0.5)
        ties.append(kit.aim(ring((0, 0, 0), 0.0235, 0.006, seg=12, rseg=5, flat=1.5), kit.sub(b, a), at=m))
        seals.append(ball(add(m, (0, 0.012, 0.018)), 0.013, sq=(1, 1, 0.6), sub=2))
    # they have begun to slide off the front
    for x, zz, a, tip in ((-0.36, 0.31, 0.5, 0), (-0.2, 0.36, -0.3, 0), (0.02, 0.3, 0.9, 0), (0.3, 0.36, 0.1, 0), (0.12, 0.4, -0.7, 0)):
        letter((x, 0.0, zz), 0.16, 0.115, 0.013, a, pale if x < 0.2 else tan, True)
    it.add(kit.transform(box((0, 0, 0), (0.15, 0.011, 0.11), rot=(0.75, 0.2, 0), bevel=0.003, bseg=1), at=(0.05, y - 0.02, z + 0.285)), pale, 0.4)
    lot.pour(it, 1.7)
    it.add(kit.join(seals, 'seals'), seal, 1.0)
    it.add(kit.join(ties, 'ties'), cord, 0.0)
    # his bell, his dry ink
    it.add(kit.join([lathe([(0, 0.0), (0.042, 0), (0.034, 0.02), (0.024, 0.045), (0.01, 0.055), (0.008, 0.08), (0.013, 0.09), (0, 0.1)], c=(-0.42, y, z + 0.13), seg=16)], 'bell'), brass(), 0.5)
    it.finish()


