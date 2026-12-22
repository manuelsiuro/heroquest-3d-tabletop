"""Rune tablets and cut gems."""

import math
import random

from lib import kit, surface
from lib.kit import add, ball, mul, tube
from lib.mats import paint

from .shapes import dim, hull, slab
from .signs import draw


# ---------------------------------------------------------------- outlines: angle -> radius


def ngon(n, turn=0.0, soft=0.0):
    def r(a):
        q = (a - turn) % (2 * math.pi / n) - math.pi / n
        return (math.cos(math.pi / n) / math.cos(q)) * (1 - soft) + soft
    return r


def rounded(w=1.0, h=1.0, p=4.0):
    """A rectangle with round corners (a superellipse)."""
    return lambda a: (abs(math.cos(a) / w) ** p + abs(math.sin(a) / h) ** p) ** (-1 / p)


def drop(a):
    s = math.sin(a)
    return 0.8 + 0.55 * max(0, s) ** 5 - 0.06 * max(0, -s)


def lens(a):
    """A leaf: two arcs meeting in points above and below."""
    return 1 / (abs(math.sin(a)) ** 1.35 + (abs(math.cos(a)) / 0.62) ** 1.35) ** (1 / 1.35)


def shard(seed, n=9, rough=0.24, tall=1.2):
    rnd = random.Random(seed)
    R = [1 - rnd.uniform(0, rough) * (1 if i % 2 else 0.3) for i in range(n)]

    def r(a):
        t = (a % 6.28318) / 6.28318 * n
        i = int(t) % n
        return (R[i] + (R[(i + 1) % n] - R[i]) * (t - int(t))) * (1 + (tall - 1) * abs(math.sin(a)))
    return r


def tablet(outline, R=0.085, thick=0.034, dish=0.0, dome=0.35, n=30, name='tablet'):
    """A thick plate of any outline, facing forward. dome: how far the edge thins; dish: a raised rim inside it."""
    def fn(u, v):
        s, t = (u - 0.5) * 2, (v - 0.5) * 2
        m = max(abs(s), abs(t))
        if m < 1e-6:
            return (0, 0)
        a = math.atan2(t, s)
        return (math.cos(a) * m * outline(a) * R, math.sin(a) * m * outline(a) * R)

    def th(u, v):
        m = max(abs(u - 0.5), abs(v - 0.5)) * 2
        return thick * (1 - dome * kit.smoothstep(0.82, 1.0, m)) - dish * kit.smoothstep(0.8, 0.72, m)
    return slab(fn, th, n, n, name)


def glyph(it, sign, color, R=0.05, z=0.017, r=0.0042, emit=2.6, y=0.0, both=True, kind='glow'):
    """The rune, glowing on both faces."""
    m = paint(color, kind, emit=emit)
    for k in (-1, 1) if both else (1,):
        it.add(draw(sign, lambda px, py, k=k: (k * px * R, y + py * R, k * z), r), m, 0)


def along_edge(outline, R, n, z=0.0, out=0.0):
    return [((math.cos(a) * (outline(a) * R + out)), math.sin(a) * (outline(a) * R + out), z) for a in [i / n * 2 * math.pi for i in range(n)]]


def rim(it, outline, R, mat, r=0.006, z=0.0, n=64, detail=0.9, out=0.0):
    pts = along_edge(outline, R, n, z, out)
    it.add(tube(pts + [pts[0]], r, seg=7, samples=1, name='rim'), mat, detail)


# ---------------------------------------------------------------- gems, lying table up


def cut(R, tiers, n=8, outline=lambda a: 1.0, offset=True, turn=0.0):
    """tiers: [(radius factor, height), ...]; every other one is turned half a step, which makes kite facets."""
    pts = []
    for j, (k, y) in enumerate(tiers):
        if k <= 0:
            pts.append((0, y * R, 0))
            continue
        for i in range(n):
            a = (i + (0.5 if offset and j % 2 else 0)) / n * 2 * math.pi + turn
            pts.append((math.cos(a) * k * R * outline(a), y * R, math.sin(a) * k * R * outline(a)))
    return hull(pts)


BRILLIANT = [(0.56, 0.36), (0.86, 0.2), (1.0, 0.03), (1.0, -0.03), (0.62, -0.42), (0, -0.82)]
STEP = [(0.62, 0.36), (0.84, 0.26), (1.0, 0.06), (1.0, -0.04), (0.78, -0.34), (0.44, -0.58), (0.18, -0.7)]
FLATSTONE = [(0.7, 0.28), (0.9, 0.2), (1.0, 0.04), (1.0, -0.08), (0.8, -0.3), (0.5, -0.42)]


FACETS = (0.5, 0.72, 0.95, 1.2)
GLOW = 0.35


def gem(it, make, core, shell, glow=0.3, alpha=0.42, inside=(), inner=0.88, top='#ffffff', rough=0.06, vary=0.16, flat=True, kind='gem'):
    """make(k) -> the stone at scale k. inside: [(object, colour, glow), ...] baked on the heart, seen through the shell."""
    heart = make(inner)
    if flat:
        # neighbouring facets take different tones, as light does inside a cut stone
        rnd = random.Random(core)
        pick = {}
        for p in heart.data.polygons:
            key = tuple(round(c, 1) for c in p.normal)
            if key not in pick:
                pick[key] = rnd.randrange(len(FACETS))
            p.material_index = pick[key]
        mat = [paint(dim(core, k), kind, emit=glow * GLOW * k, rough=rough, vary=vary * 0.5, wash=0.5) for k in FACETS]
    else:
        mat = paint(core, kind, emit=glow * GLOW, rough=rough, vary=vary, wash=0.5)
    it.add(heart, mat, 1.4)
    for o, color, emit in inside:
        it.add(o, paint(color, 'glow', emit=emit), 0)
    it.ghost(make(inner * 1.05), shell, top=top, alpha=alpha, rough=0.03, flat=flat)


def on_stone(o, lines, r=0.002, lift=0.0, wide=None):
    """Lines given as (x, z) pairs, dropped onto the stone from above and joined."""
    tree = surface.bvh(o)
    out = []
    for L in lines:
        pts = []
        for x, z in L:
            h = surface.cast(tree, (x, 1, z), (0, -1, 0))
            if h:
                pts.append(add(h[0], (0, lift, 0)))
        if len(pts) > 1:
            n = len(pts)
            out.append(tube(pts, [(wide or r) * (0.35 + 0.65 * math.sin((i + 0.5) / n * math.pi)) for i in range(n)], seg=5, samples=2))
    return kit.join(out, 'inside')


def specks(o, n, r, seed=1, R=0.1):
    tree, rnd, out = surface.bvh(o), random.Random(seed), []
    for _ in range(n):
        d = kit.norm((rnd.gauss(0, 1), rnd.gauss(0.6, 0.8), rnd.gauss(0, 1)))
        h = surface.cast(tree, mul(d, R * 4), mul(d, -1))
        if h:
            out.append(ball(h[0], r * rnd.uniform(0.6, 1.3), sub=1))
    return kit.join(out, 'specks')
