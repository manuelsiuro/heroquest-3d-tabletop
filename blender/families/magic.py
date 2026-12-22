"""Staves, orbs, rings, flasks, scrolls and talismans. Each fills a Prop (or returns parts, when creatures carry it too)."""

import math
import random

from lib import kit
from lib.kit import add, ball, lathe, lerp, mul, ring, tube
from lib.mats import paint

from .shapes import coil, dim
from .signs import draw


def shaft(length=0.62, r=0.0125, wood='#cbbd9c', crook=0.012, seed=1, grip_at=0.42, wrap=None):
    """A wandering wooden staff with knots; returns (parts, top point, path function)."""
    rnd = random.Random(seed)
    y0, y1 = -length * grip_at, length * (1 - grip_at)
    n = 8
    pts = [(rnd.uniform(-crook, crook) * (0 < i < n), y0 + (y1 - y0) * i / n, rnd.uniform(-crook, crook) * 0.7 * (0 < i < n)) for i in range(n + 1)]
    rad = [r * (0.85 + 0.3 * i / n + rnd.uniform(-0.07, 0.1)) for i in range(n + 1)]
    o = tube(pts, rad, seg=14, samples=8, name='shaft')
    for i in range(5):
        p = lerp(pts[i + 1], pts[i + 2], rnd.random())
        kit.inflate(o, add(p, (rnd.choice((-1, 1)) * r, 0, rnd.uniform(-r, r))), r * 1.5, r * 0.4)
    parts = [(o, paint(wood, 'wood', edge=0.5), 1.4)]
    if wrap:
        parts.append((coil((pts[3][0], -0.05, pts[3][2]), (pts[4][0], 0.05, pts[4][2]), r * 1.12, 8, 0.003), paint(wrap, 'leather'), 0.8))

    def at(t):
        x = max(0, min(n - 1e-6, t * n))
        return lerp(pts[int(x)], pts[int(x) + 1], x - int(x))

    return parts, pts[-1], at


def ring_band(it, metal, R=0.1, strands=2, wire=0.012, twist=5):
    """A ring made of strands wound round each other; the stone sits on top (y = R)."""
    for s in range(strands):
        pts = []
        for i in range(97):
            a = i / 96 * 2 * math.pi
            q = a * twist + s * 2 * math.pi / strands
            rr = R + math.cos(q) * wire * 0.75
            pts.append((math.sin(a) * rr, math.cos(a) * rr, math.sin(q) * wire * 0.85))
        it.add(tube(pts, wire, seg=10, samples=1, name='strand'), metal, 1.5)


def flask(it, body, liquid, glow=1.2, level=0.72, neck_r=0.026, cork='#5a3d26', collar=None, label=None, wide=1.0, deep=1.0, bubbles=9, seed=2, sides=0, glass='#e6fff8', alpha=0.24, warp=None, spark='#eafff6', smooth=True, vary=0.2):
    """A stoppered bottle. body: the glass profile [(radius, y), ...] from foot to lip. sides: a faceted one's;
    cork=None leaves the neck open; warp(p) bends the whole bottle. Returns the height of the lip."""
    if smooth:
        body = [(max(0, p[0]), p[1]) for p in (kit.F(q) for q in kit._spline([kit.V((r, y, 0)) for r, y in body], 3))]
    else:  # finer steps, so that the liquid can stop anywhere
        body = [body[0]] + [(a[0] + (b[0] - a[0]) * i / 5, a[1] + (b[1] - a[1]) * i / 5) for a, b in zip(body, body[1:]) for i in range(1, 6)]
    body[0] = (0, body[0][1])
    top = body[-1][1]
    outer = lathe(body, seg=sides or 48)
    inner_p = [(max(0, r - 0.008), y * 0.985 + 0.004) for r, y in body if y < top * level]
    y_l = inner_p[-1][1]
    inner = lathe(inner_p + [(inner_p[-1][0] * 0.99, y_l), (0, y_l)], seg=sides or 40)
    for o in (outer, inner):
        kit.transform(o, scale=(wide, 1, deep))
        if sides:
            kit.transform(kit.shade_flat(o), rot=(0, math.pi / sides, 0))
        if warp:
            kit.deform(o, warp)
    it.add(inner, paint(liquid, 'glow', emit=glow, vary=vary, wash=0.6), 1.2)
    rnd = random.Random(seed)
    bub = []
    for _ in range(bubbles):
        a, y = rnd.uniform(-1.3, 1.3), rnd.uniform(0.15, 0.85) * y_l
        r = max(x for x, yy in inner_p if abs(yy - y) < top * 0.12) * 0.97
        bub.append(ball((math.sin(a) * r * wide, y, math.cos(a) * r * deep), rnd.uniform(0.003, 0.0065), sub=2))
    if bub:
        b = kit.join(bub, 'bubbles')
        it.add(kit.deform(b, warp) or b if warp else b, paint(spark, 'glow', emit=glow * 1.6), 0.6)
    it.ghost(outer, glass, alpha=alpha, rough=0.05, flat=bool(sides))
    if cork:
        it.add(lathe([(0, top - 0.03), (neck_r * 0.86, top - 0.03), (neck_r * 0.98, top + 0.022), (neck_r * 0.85, top + 0.03), (0, top + 0.03)], seg=20), paint(cork, 'wood', grain=0.7), 0.7)
    if collar:
        y = top - 0.045
        it.add(ring((0, y, 0), neck_r * 1.12, 0.008, seg=32, flat=1.5), collar, 0.9)
        it.add(ring((0, top - 0.004, 0), neck_r * 1.1, 0.005, seg=32), collar, 0.6)
    return top


def scroll(it, paper='#d9c49a', length=0.34, r=0.042, burnt=False, cord='#8a1f1a', seal='#a3221c', seal_glow=0.0, emblem=None, seed=3, caps=None, seal_kind='paint', mark=None, band_w=None, flap=0.0):
    """A rolled scroll lying along x, its free edge towards the front. caps: (style, material) of the rod's ends;
    emblem: 'flame' or a sign pressed in the wax; band_w: a flat ribbon this wide instead of cords; flap: how far the
    free end hangs down. Returns the roll's surface P(u, v)."""
    rnd = random.Random(seed)
    turns = 3.2
    wob = [rnd.uniform(-1, 1) for _ in range(60)]

    def P(u, v, end=1.0, fray=0.0):
        q = v * turns * 2 * math.pi
        rr = r * (0.36 + 0.64 * v) + 0.0016 * math.sin(u * 9 + v * 5)
        x = (u - 0.5) * length * end * (1 + 0.012 * math.sin(v * 41))
        k = (abs(u - 0.5) * 2) ** 14
        x += math.copysign(fray * k * (0.006 * wob[int(v * 58)] + 0.004 * math.sin(v * 90)), u - 0.5)
        flare = 1 + 0.07 * (abs(u - 0.5) * 2) ** 6
        lift = 0.012 * kit.smoothstep(0.95, 1.0, v)
        rr = rr * flare + lift
        return (x, math.cos(q - 0.5) * rr, math.sin(q - 0.5) * rr)

    if burnt:
        it.add(kit.sheet(lambda u, v: P(0.1 + 0.8 * u, v, fray=0), 24, 110, 0.003, 'paper'), paint(paper, 'cloth', grain=0.4, wash=0.6, vary=0.12), 2.0)
        char = paint('#1b1310', 'stone', edge=0.25)
        ember = paint('#ff7a1c', 'glow', emit=2.2)
        for a, b in ((0.0, 0.115), (0.885, 1.0)):
            it.add(kit.sheet(lambda u, v, a=a, b=b: P(a + (b - a) * u, v, fray=1), 6, 110, 0.0034, 'char'), char, 1.3)
        for u in (0.115, 0.885):  # the edge still smoulders
            pts = [add(P(u + 0.006 * math.sin(i * 1.7), 0.7 + 0.3 * i / 40), mul(kit.norm((0, P(u, 0.7 + 0.3 * i / 40)[1], P(u, 0.7 + 0.3 * i / 40)[2])), 0.0022)) for i in range(41)]
            it.add(tube(pts, 0.0021, seg=6, samples=1), ember, 0.7)
        lines = []
        for i in range(7):
            u0, v0 = rnd.uniform(0.16, 0.84), rnd.uniform(0.72, 0.95)
            line = []
            for j in range(5):
                line.append(add(P(min(0.88, max(0.12, u0 + j * 0.028 * (1 if i % 2 else -1))), v0 + 0.012 * math.sin(j * 2 + i)), (0, 0, 0)))
            lines.append(tube(line, [0.001, 0.0032, 0.0026, 0.0032, 0.001], seg=5, samples=2))
        it.add(kit.join(lines, 'creases'), ember, 0)
    else:
        it.add(kit.sheet(lambda u, v: P(u, v), 28, 110, 0.003, 'paper'), paint(paper, 'cloth', grain=0.4, wash=0.6, vary=0.1), 2.2)
    if caps:
        style, cap_m = caps
        for k in (-1, 1):
            for prof, sides in CAPS[style]:
                o = lathe([(a * r, b * r) for a, b in prof], seg=sides)
                it.add(kit.aim(kit.shade_flat(o) if sides < 9 else o, (k, 0, 0), (k * length * 0.49, 0, 0)), cap_m, 0.8)
    c = paint(cord, 'cloth')
    if band_w:
        it.add(ring((0, 0, 0), r * 1.09, 0.0036, rot=(0, 0, math.pi / 2), seg=36, rseg=8, flat=band_w / 0.0072), c, 1.2)
    for x in () if band_w else (-0.012, 0.0, 0.012):
        it.add(ring((x, 0, 0), r * 1.09, 0.0042, rot=(0, 0, math.pi / 2), seg=36, rseg=6), c, 0.8)
    for k in (-1, 1):
        it.add(tube([(0, -r * 0.62, r * 0.95), (k * 0.03, -r * 1.1, r * 1.15), (k * 0.042, -r * 1.9, r * 0.95)], [0.004, 0.004, 0.0025], seg=6), c, 0.6)
    z = r * 1.08
    s = lathe([(0, 0.009), (0.026, 0.009), (0.031, 0.012), (0.036, 0.007), (0.036, 0), (0, 0)], c=(0, 0, z), rot=(math.pi / 2, 0, 0), seg=30)
    kit.noise_displace(s, 0.004, 0.022, seed=8)
    wax = paint(seal, 'glow', emit=seal_glow) if seal_glow else paint(seal, seal_kind, edge=0.6, rough=0.3)
    it.add(s, wax, 1.2)
    if emblem == 'flame':
        hot = paint('#ffd36a', 'glow', emit=4.0)
        for x, h, w in ((0, 0.036, 0.0075), (-0.012, 0.022, 0.0052), (0.012, 0.024, 0.0052)):
            it.add(tube([(x, -0.016, z + 0.011), (x * 1.5 + 0.003, -0.016 + h * 0.45, z + 0.013), (x * 0.9, -0.016 + h, z + 0.011)], [w * 0.7, w, 0.0005], seg=8, sq=0.6), hot, 0.7)
    elif emblem:
        it.add(draw(emblem, lambda x, y: (x * 0.0235, y * 0.0235, z + 0.0105), 0.0024), paint(mark or dim(seal, 1.6), 'glow' if seal_glow else seal_kind, emit=seal_glow * 2.5), 0)
    return P


# the ends of a scroll's rod, as profiles in roll radii: [(points, sides), ...]
CAPS = {
    'spindle': [([(0, -0.05), (1.12, -0.05), (1.15, 0.12), (0.5, 0.22), (0.3, 0.42), (0.52, 0.72), (0.4, 0.98), (0, 1.08)], 24)],
    'dowel': [([(0, 0), (0.36, 0), (0.36, 0.5), (0.24, 0.62), (0, 0.62)], 16)],
    'roller': [([(0, -0.35), (1.14, -0.35), (1.18, -0.28), (1.18, 0.18), (1.05, 0.28), (0.4, 0.3), (0.34, 0.52), (0, 0.55)], 24)],
    'spear': [([(0, -0.1), (1.05, -0.1), (1.0, 0.1), (0.42, 0.2), (0.36, 0.45), (0.7, 0.75), (0, 1.75)], 6)],
    'rod': [([(0, 0), (0.42, 0), (0.42, 0.55), (0.62, 0.62), (0.62, 0.8), (0.2, 1.15), (0, 1.15)], 8)],
    'ringed': [([(0, -0.1), (1.12, -0.1), (1.12, 0.05), (0.8, 0.1), (0.86, 0.2), (0.55, 0.26), (0.6, 0.38), (0.3, 0.42), (0.32, 0.6), (0, 0.66)], 22)],
}
