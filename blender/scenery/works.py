"""Scenery of the forges, flooded rooms, mines, drowned quarter, ruins and gatehouses (docs/scenery.md, D E I L M N)."""

import math
import random

import bmesh
import bpy
from mathutils import Matrix, Vector, noise

from families import furnish as f
from families.furnish import BLACKWOOD, BONE, DARK, OAK, OLD, PALE, STONE, boulder, stone
from families.shapes import band, blade, chain, coil, crystal, rivets, spike
from lib import kit
from lib.kit import add, ball, box, lathe, lerp, limb, mul, plate, ring, sheet, sub, tube
from lib.mats import paint, principled
from lib.piece import Piece
from recipes import recipe

TAU = 2 * math.pi
SAND = '#a08c62'


def iron(**kw):
    return paint('blackiron', 'metal', rough=0.5, **kw)


def rust(color='#6a4636', **kw):
    return paint(color, 'metal', rough=0.62, metal=0.7, wash=1.0, vary=0.14, **kw)


def lit(mat, k):
    """A faint light of its own: the bake knows only full glow or none, so its colour is dimmed instead."""
    e = principled(mat)
    e.inputs['Emission Color'].default_value = tuple(c * k for c in e.inputs['Emission Color'].default_value[:3]) + (1,)
    return mat


class Flow(Piece):
    """A piece whose see-through layer (steam, falling water) is a moving part of its own."""

    def __init__(self, name, flow, at, **kw):
        super().__init__(name, **kw)
        self.flow = flow
        self.pivot(flow, at)

    def _place(self, meshes):
        out = super()._place(meshes)
        at = self.pivots[self.flow]
        e = bpy.data.objects.new('move_' + self.flow, None)
        bpy.context.scene.collection.objects.link(e)
        e.location = kit.V(at)
        for o in out:
            if o.name.endswith('_ghost'):
                o.data.transform(Matrix.Translation(-kit.V(at)))
                o.parent = e
        return out + [e]


def J(*objs, name='parts'):
    flat = []
    for o in objs:
        flat += o if isinstance(o, list) else [o]
    return kit.join(flat, name)


def rod(a, b, r, r1=None, seg=16):
    """A flat-ended bar."""
    return band(a, b, 0, 1, r, r if r1 is None else r1, seg=seg)


def beam(a, b, w, d=None, hint=(0, 0, 1), bevel=0.01):
    """A squared timber from a to b, `w` wide and `d` deep along `hint`."""
    o = box((0, 0, 0), (w, kit.dist(a, b), d or w), bevel=bevel)
    x = kit.cross(kit.norm(sub(b, a)), hint)
    if kit.dist(x, (0, 0, 0)) < 1e-3:
        x = (1, 0, 0)
    return kit.aim_flat(o, sub(b, a), lerp(a, b, 0.5), x)


def lump(p, scale, seed=0):
    return noise.noise(Vector(p) / scale + Vector((seed * 13.1, seed * 7.7, seed * 3.3)))


def mound(c, rx, rz, h, seed=1, rough=0.25, n=40, power=1.0, foot=0.0):
    """A heap and the function that gives its height at x, z."""
    bay = lambda a: 1.14 + 0.22 * lump((math.cos(a), math.sin(a), 0), 0.55, seed) + 0.1 * lump((math.cos(a), math.sin(a), 5), 0.2, seed)

    def top(x, z):
        dx, dz = (x - c[0]) / rx, (z - c[2]) / rz
        r = math.hypot(dx, dz) * bay(math.atan2(dz, dx))
        k = max(0.0, 1 - r * r) ** power
        return c[1] + h * k * (1 + rough * lump((x, z, 0), 0.13, seed + 3)) + foot * k

    def at(u, v):
        a = u * TAU
        r = v / bay(math.atan2(math.sin(a), math.cos(a)))
        x, z = c[0] + math.cos(a) * r * rx, c[2] + math.sin(a) * r * rz
        return (x, top(x, z), z)
    return sheet(at, n * 2, n // 2, 0.0), top


def on_top(o, x, z, r=0.03):
    """The highest point of `o` near x, z."""
    a = kit.coords(o)
    near = a[(abs(a[:, 0] - x) < r) & (abs(a[:, 1] + z) < r)]
    return kit.F(near[near[:, 2].argmax()])


def heap(spots, r, seed=1, n=10, sq=(1, 0.8, 1)):
    """Stones lying at the given points, joined."""
    rnd = random.Random(seed)
    lo, hi = r if isinstance(r, tuple) else (r * 0.75, r * 1.2)
    return J([boulder(p, rnd.uniform(lo, hi), sq=sq, seed=seed * 50 + i, n=n) for i, p in enumerate(spots)])


def scatter(n, rx, rz, seed=1, c=(0, 0, 0)):
    rnd = random.Random(seed)
    out = []
    for i in range(n):
        a, d = i * 2.4 + rnd.uniform(-0.2, 0.2), ((i + 0.5) / n) ** 0.5
        out.append((c[0] + math.cos(a) * d * rx, c[1], c[2] + math.sin(a) * d * rz))
    return out


def cask(r, h, open_=0.0, staves=14, belly=1.13, hoops=(0.1, 0.33, 0.67, 0.9)):
    """A barrel at the origin: (staves, hoops). `open_` is how deep one looks into it; 0 has a lid."""
    R = lambda t: r * (1 + (belly - 1) * math.sin(math.pi * t))
    prof = [(0, 0), (r * 0.96, 0)] + [(R(t), t * h) for t in [i / 10 for i in range(11)]]
    inner = 0.88 * r
    if open_:
        prof += [(inner, h), (inner * 1.04, h - open_), (0, h - open_)]
    else:
        prof += [(inner, h), (inner, h - 0.02), (0, h - 0.02)]
    o = lathe(prof, seg=staves * 4)
    kit.deform(o, lambda p: (lambda k: (p[0] * k, p[1], p[2] * k))(1 - 0.035 * max(0, math.cos(math.atan2(p[2], p[0]) * staves)) ** 8))
    irons = J([ring((0, t * h, 0), R(t) * 1.005, r * 0.045, seg=36, flat=2.1, rseg=6) for t in hoops])
    return o, irons


def put(it, objs, mats, details, at=(0, 0, 0), rot=(0, 0, 0), move=None):
    for o, m, d in zip(objs, mats, details):
        it.add(kit.transform(o, rot=rot, at=at), m, d, move=move)


def hand_wheel(R, r, spokes=5, hub=None, rim=1.0):
    """A wheel in the x-y plane."""
    hub = hub or R * 0.2
    return J([ring((0, 0, 0), R, r, rot=(math.pi / 2, 0, 0), seg=36, flat=rim)] + [limb((0, 0, 0), (math.cos(a) * R, math.sin(a) * R, 0), r * 0.9, r * 0.8, seg=8, rings=3) for a in [i / spokes * TAU + 0.3 for i in range(spokes)]] + [rod((0, 0, -r * 1.8), (0, 0, r * 1.8), hub, seg=18)])


def rope_coil(c, R, r, turns, seed=1):
    """A rope lying in a coil: rings heaped on each other, not quite true."""
    rnd = random.Random(seed)
    return J([ring((c[0] + rnd.uniform(-1, 1) * r * 0.6, c[1] + r + i * r * 1.55, c[2] + rnd.uniform(-1, 1) * r * 0.6), R * rnd.uniform(0.93, 1.05), r, rot=(rnd.uniform(-0.04, 0.04), 0, rnd.uniform(-0.04, 0.04)), seg=30, rseg=7) for i in range(turns)])


def puddle(it, c, r, color='#1d2b2a', sq=(1.3, 1), seed=1, detail=0.4):
    o = kit.noise_displace(ball(c, r, sq=(sq[0], 0.05, sq[1]), sub=4), 0.0, 1)
    kit.deform(o, lambda p: (c[0] + (p[0] - c[0]) * (1 + 0.5 * lump((p[0], p[2], 0), r * 0.8, seed)), max(0.002, p[1]), c[2] + (p[2] - c[2]) * (1 + 0.5 * lump((p[2], p[0], 4), r * 0.8, seed))))
    it.add(o, paint(color, 'gem', rough=0.08), detail)


def bricks(it, c, size, mats, courses, across, seed=1, depth=True, detail=0.0, lift=0.005):
    """Baked bricks on the front and the two sides of a block at `c`."""
    rnd = random.Random(seed)
    w, h, d = size
    ch = h / courses
    sets = [[] for _ in mats]
    for i in range(courses):
        y = c[1] - h / 2 + ch * (i + 0.5)
        for side, L in ((0, w), (-1, d), (1, d)) if depth else ((0, w),):
            n = max(2, round(across * L / w))
            bw = L / n
            edges = [-L / 2] + [-L / 2 + bw * (j + (0.5 if i % 2 else 1)) for j in range(n if i % 2 else n - 1)] + [L / 2]
            for a, b in zip(edges, edges[1:]):
                m, l = (a + b) / 2, b - a - 0.012
                if l < 0.02:
                    continue
                k = lift * rnd.uniform(0.3, 1.5)
                o = box((c[0] + m, y, c[2] + d / 2 + k - 0.01), (l, ch - 0.012, 0.03), bevel=0.006) if side == 0 else box((c[0] + side * (w / 2 + k - 0.01), y, c[2] + m), (0.03, ch - 0.012, l), bevel=0.006)
                sets[rnd.randrange(len(mats))].append(o)
    for s, m in zip(sets, mats):
        if s:
            it.add(J(s), m, detail)


def steam(it, c, h, r=0.05, seed=1, wisps=3, color='#d9dde0', alpha=(0.42, 0.04)):
    """A curl of steam: ribbons winding up round one line, so that turning it makes it rise."""
    for i in range(wisps):
        a0 = i / wisps * TAU + seed
        pts = [(c[0] + math.cos(a0 + t * 5.2) * r * (0.35 + 1.4 * t), c[1] + h * t * (1 - 0.12 * i), c[2] + math.sin(a0 + t * 5.2) * r * (0.35 + 1.4 * t)) for t in [j / 9 for j in range(10)]]
        it.ghost(tube(pts, [r * 0.2 + r * 0.75 * math.sin(math.pi * min(1, j / 9 * 0.9 + 0.1)) for j in range(10)], seg=8, samples=3), color, alpha=alpha, rough=0.9, glow=0.05)


def stream(it, top, bottom, r, color='#5a8f80', light='#b8d8c8', twist=5, alpha=(0.72, 0.6)):
    """Falling water: a fluted rope of it, that seems to run when it turns."""
    H = top[1] - bottom

    def at(u, v):
        a = u * TAU
        k = r * (0.8 + 0.35 * v) * (1 + 0.22 * math.cos(a * 3 + v * twist * 2) + 0.08 * math.cos(a * 5 - v * twist * 3))
        return (top[0] + math.cos(a) * k, top[1] - H * v, top[2] + math.sin(a) * k)
    it.ghost(sheet(at, 24, 26, 0.0), color, top=light, alpha=alpha, rough=0.08, glow=0.06)


# ---------------------------------------------------------------- D. forges and workshops


@recipe('forge_hearth')
def forge_hearth():
    it = Piece('forge_hearth', tris=3000, turn=(0, 0, 0.35))
    red = [paint(c, 'stone', wash=1.0) for c in ('#7a4a38', '#6b4334', '#875a45')]
    W, D, H = 1.62, 0.78, 0.44
    it.add(box((0, H / 2, -0.03), (W, H, D), bevel=0.01), paint('#3d332d', 'stone'), 0.9)
    bricks(it, (0, H / 2, -0.03), (W, H, D), red, 5, 7, seed=3)
    arch = [(-0.2, 0.0), (0.2, 0.0), (0.2, 0.16), (0.12, 0.25), (0, 0.28), (-0.12, 0.25), (-0.2, 0.16)]
    it.add(plate(arch, 0.03, at=(0.3, 0.005, 0.362)), paint('#100d0c', 'cloth', wash=0), 0.3)
    it.add(J([stone((0.3 + math.cos(a) * 0.24, 0.1 + math.sin(a) * 0.23, 0.37), (0.055, 0.1, 0.05), rot=(0, 0, a - math.pi / 2), seed=i, voxel=0.012) for i, a in enumerate([math.pi * (j + 0.5) / 7 for j in range(7)])]), red[2], 0.6)
    rim = paint(STONE, 'stone')
    it.add(J([stone((s * (W / 2 - 0.05), H + 0.035, -0.03), (0.17, 0.09, D + 0.05), seed=5 + s) for s in (-1, 1)]), rim, 0.8)
    it.add(J([stone((0, H + 0.035, s * (D / 2 - 0.05) - 0.03), (W - 0.2, 0.09, 0.14), seed=8 + s) for s in (-1, 1)]), rim, 0.8)
    # the fire: black at the edge, white in the middle
    bed, top = mound((0, H - 0.01, -0.03), 0.7, 0.3, 0.11, seed=2, rough=0.5)
    it.add(bed, paint('#241d1a', 'stone'), 0.6)
    pts = [(x, top(x, z) + 0.012, z) for x, _, z in scatter(64, 0.6, 0.23, 4, (0, 0, -0.03))]
    it.add(heap(pts[34:], 0.036, 3, n=8), paint('#e8501a', 'glow', emit=0.9), 0.9)
    it.add(heap(pts[14:34], 0.04, 4, n=8), paint('#ff9a34', 'glow', emit=1.2), 0.8)
    it.add(heap(pts[:14], 0.045, 5, n=8), paint('#ffe2a0', 'glow', emit=1.4), 0.7)
    # the hood
    black = iron(wash=1.0)
    hood = kit.subdiv(box((0, 0, 0), (1, 1, 1)), 2)
    hood = lathe([(1, 0), (1.0, 0.055), (0.93, 0.06), (0.25, 0.3), (0.2, 0.32), (0.2, 0.62), (0.17, 0.62), (0.17, 0.3), (0.9, 0.035), (0.96, 0)], rot=(0, math.pi / 4, 0), seg=4)
    for p in hood.data.polygons:
        p.use_smooth = False
    kit.transform(hood, scale=(1.08, 1, 0.52), at=(0, 0.84, -0.09))
    it.add(kit.bevel(hood, 0.008, 2), black, 1.1)
    it.add(J([beam((s * 0.7, H + 0.05, -0.38), (s * 0.7, 0.9, -0.38), 0.05) for s in (-1, 1)] + [beam((s * 0.7, H + 0.05, 0.22), (s * 0.7, 0.88, 0.22), 0.035) for s in (-1, 1)]), black, 0.7)
    it.add(rivets([(x / 6 * 0.72, 0.868, 0.281) for x in range(-6, 7)], 0.013), black, 0.0)
    # tools along the rim
    tool = paint('#5a5b62', 'metal', rough=0.42)
    tools = []
    for x, L in ((-0.52, 0.3), (-0.34, 0.26), (0.5, 0.3)):
        tools.append(tube([(x, 0.855, 0.3), (x + 0.01, 0.86, 0.325), (x, 0.82, 0.325), (x + 0.012, 0.82 - L, 0.32)], 0.0095, seg=6))
    tools += [ball((-0.508, 0.51, 0.32), 0.04, sq=(1, 0.7, 0.4)), plate([(-0.045, -0.05), (0.045, -0.05), (0.03, 0.04), (-0.03, 0.04)], 0.012, at=(0.512, 0.5, 0.32)), box((-0.328, 0.545, 0.32), (0.1, 0.05, 0.045), bevel=0.01)]
    tools += [tube([(-0.68, H + 0.09, 0.36), (-0.42, H + 0.1, 0.3 + k * 0.02), (-0.2, H + 0.14, 0.12 + k * 0.03)], 0.011, seg=6) for k in (-1, 1)]
    it.add(J(tools), tool, 1.2)
    it.finish()


def pear(t):
    """Half the width of a bellows' board along its length: round at 0, a neck at 1."""
    return kit.curve([(0, 0.0), (0.03, 0.15), (0.1, 0.25), (0.22, 0.32), (0.4, 0.32), (0.6, 0.24), (0.8, 0.14), (1, 0.07)], t)


@recipe('bellows_great')
def bellows_great():
    it = Piece('bellows_great', tris=3000, turn=(0, 0, 0.35))
    oak, hide = paint(OAK, 'wood', dirt=0.2), paint('#6a3b26', 'leather', wash=1.0)
    x0, L, hinge = -0.66, 1.16, (0.5, 0.42, 0)
    outline = [(x0 + L * t, pear(t)) for t in [i / 20 for i in range(21)]] + [(x0 + L * t, -pear(t)) for t in [i / 20 for i in range(20, 0, -1)]]
    lift = lambda x: 0.44 * (hinge[0] - x) / L  # how far the boards gape

    def board(y, tilt):
        o = plate(outline, 0.035, rot=(-math.pi / 2, 0, 0), bevel=0.006)
        return kit.transform(o, rot=(0, 0, tilt), pivot=(hinge[0], 0, 0), at=(0, y, 0))
    a = math.atan(0.44 / L)
    it.add(board(hinge[1] - 0.02, 0), oak, 1.0)

    def pleats(v0, v1, n, k0):
        def at(u, v):
            q = u * 2
            t = q if q < 1 else 2 - q
            s = 1 if q < 1 else -1
            t = 0.012 + 0.97 * t
            w = v0 + (v1 - v0) * v
            fold = k0 + 0.13 * abs(((v * n) % 1) * 2 - 1)
            x = x0 + L * (0.5 + (t - 0.5) * (0.985 if t > 0.5 else 0.92 + fold * 0.09))
            return (x, hinge[1] + lift(x) * w, s * pear(t) * fold)
        return sheet(at, 64, n * 4, 0.01)
    it.add(pleats(0.0, 0.62, 3, 0.8), hide, 1.8)
    it.pivot('lung', hinge)
    it.add(pleats(0.42, 0.98, 2, 0.86), hide, 1.5, move='lung')
    it.add(board(hinge[1], -a), oak, 1.0, move='lung')
    studs = [(x0 + L * t, hinge[1] + lift(x0 + L * t) + 0.02, s * pear(t) * 0.9) for t in (0.08, 0.2, 0.34, 0.48, 0.62, 0.76) for s in (-1, 1)]
    it.add(rivets(studs, 0.014), paint('bronze', 'metal'), 0.0, move='lung')
    it.add(J([beam((x0 + L * 0.85, hinge[1] + 0.085, 0), (x0 - 0.2, hinge[1] + 0.52, 0), 0.05, 0.07, hint=(0, 0, 1)), ring((x0 - 0.17, hinge[1] + 0.47, 0), 0.045, 0.01, rot=(math.pi / 2, 0, 0), seg=16)]), oak, 0.8, move='lung')
    # a stone on the lid to drive the breath out
    it.add(kit.transform(stone((0, 0, 0), (0.2, 0.1, 0.24), seed=4), rot=(0, 0.2, -a), at=(-0.36, hinge[1] + 0.41, 0.02)), paint(STONE, 'stone'), 0.6, move='lung')
    it.add(J([lathe([(0, 0), (0.1, 0), (0.1, 0.1), (0.06, 0.15), (0.045, 0.36), (0.055, 0.37), (0.055, 0.4), (0.03, 0.4), (0.03, 0.3), (0, 0.3)], rot=(0, 0, -math.pi / 2 - 0.08), c=(0.46, hinge[1] - 0.0, 0), seg=20)]), iron(), 0.9)
    wood = paint(OLD, 'wood', dirt=0.4)
    legs = []
    for x in (-0.44, 0.4):
        w = 0.3 if x < 0 else 0.2
        for s in (-1, 1):
            legs.append(beam((x, 0.0, s * (w + 0.05)), (x, 0.4 if x < 0 else 0.62, s * w), 0.07))
        legs += [beam((x, 0.36, -w - 0.02), (x, 0.36, w + 0.02), 0.06), beam((x, 0.08, -w - 0.05), (x, 0.08, w + 0.05), 0.05)]
    legs += [beam((0.4, 0.58, -0.25), (0.4, 0.58, 0.25), 0.06), beam((-0.44, 0.1, 0), (0.4, 0.1, 0), 0.055)]
    it.add(J(legs), wood, 1.1)
    it.finish()


@recipe('quench_trough')
def quench_trough():
    it = Flow('quench_trough', 'steam', (0.36, 0.4, 0.0), tris=2600, turn=(0, 0, 0.35), ghost_share=0.16)
    rock = paint(STONE, 'stone', dirt=0.5)
    o = stone((0, 0.25, 0), (1.62, 0.4, 0.6), seed=3, rough=0.014, bevel=0.03)
    kit.cut(o, box((0, 0.36, 0), (1.4, 0.36, 0.4), bevel=0.02))
    it.add(o, rock, 1.5)
    it.add(J([stone((s * 0.55, 0.03, 0), (0.24, 0.08, 0.66), seed=5 + s) for s in (-1, 1)]), paint(DARK, 'stone'), 0.6)
    it.add(box((0, 0.36, 0), (1.42, 0.02, 0.42)), paint('#16302f', 'gem', rough=0.06), 0.5)
    steel = paint('#5d5e66', 'metal', rough=0.42)
    # the blade that hisses, half under
    it.add(blade((0.26, 0.53, 0.1), (0.4, 0.3, -0.06), 0.06, 0.018), paint('#ff7a2a', 'glow', emit=0.9), 0.5)
    it.add(J([tube([(0.27, 0.51, 0.09), (0.2, 0.56, 0.15 + k * 0.02), (0.06, 0.57, 0.27 + k * 0.04), (-0.1, 0.5, 0.36 + k * 0.045)], 0.012, seg=7) for k in (-1, 1)] + [ball((0.2, 0.56, 0.15), 0.022, sq=(1, 0.8, 1))]), steel, 0.9)
    it.add(J([tube([(-0.62 + k * 0.03, 0.08, 0.42), (-0.58, 0.4, 0.33), (-0.6 - k * 0.02, 0.475, 0.28), (-0.62 - k * 0.012, 0.5, 0.17)], 0.011, seg=7) for k in (-1, 1)]), steel, 0.7)
    # a dipper afloat
    it.pivot('dipper', (-0.3, 0.38, 0))
    o, hoops = cask(0.085, 0.12, 0.08, staves=9, belly=1.02, hoops=(0.25, 0.8))
    put(it, (o, hoops), (paint(OAK, 'wood'), iron()), (0.7, 0.5), at=(-0.3, 0.33, -0.03), rot=(0.12, 0, 0.2), move='dipper')
    it.add(limb((-0.36, 0.43, -0.03), (-0.56, 0.52, 0.02), 0.012, 0.011, seg=7), paint(OAK, 'wood'), 0.4, move='dipper')
    f.moss(it, [((0.72, 0.42, 0.28), 0.06), ((-0.76, 0.1, 0.3), 0.07), ((0.4, 0.07, 0.3), 0.06)])
    puddle(it, (-0.1, 0.004, 0.38), 0.08, sq=(2, 0.7))
    steam(it, (0.36, 0.38, 0), 0.62, 0.07, wisps=3)
    it.finish()


@recipe('grindstone')
def grindstone():
    it = Piece('grindstone', tris=2600, turn=(0, 0, 0.6))
    wood = paint(OAK, 'wood', dirt=0.4)
    y = 0.62
    R = 0.32
    wheel = lathe([(0, -0.06), (R - 0.02, -0.06), (R, -0.045), (R - 0.008, 0), (R, 0.045), (R - 0.02, 0.06), (0, 0.06)], rot=(math.pi / 2, 0, 0), seg=48)
    kit.noise_displace(kit.subdiv(wheel, 1), 0.012, 0.1, 4)
    it.add(kit.transform(wheel, at=(0, y, 0)), paint('#a08e74', 'stone', wash=0.9), 1.3)
    # wet where the water runs
    wet = [tube([(math.cos(a) * R * 0.996, y + math.sin(a) * R * 0.996, z) for a in [2.9 - j * 0.16 for j in range(15)]], 0.016, seg=6, samples=1) for z in (-0.02, 0.005, 0.03)]
    it.add(J(wet), paint('#3d3d39', 'gem', rough=0.15), 0.0)
    it.add(J([rod((0, y, -0.2), (0, y, 0.27), 0.02), rod((0, y, 0.06), (0, y, 0.075), 0.075), beam((0, y, 0.265), (0.1, y - 0.07, 0.265), 0.03, 0.018), rod((0.1, y - 0.07, 0.255), (0.1, y - 0.07, 0.31), 0.013)]), iron(), 0.9)
    frame = []
    for s in (-1, 1):
        z = s * 0.15
        frame += [beam((-0.4, 0, z * 1.35), (-0.06, y, z), 0.06, 0.045), beam((0.4, 0, z * 1.35), (0.06, y, z), 0.06, 0.045), beam((-0.33, 0.13, z * 1.28), (0.33, 0.13, z * 1.28), 0.05, 0.04), box((0, y, z), (0.16, 0.1, 0.055), bevel=0.012)]
    frame += [beam((x, 0.16, -0.2), (x, 0.16, 0.2), 0.05) for x in (-0.31, 0.31)]
    it.add(J(frame), wood, 1.4)
    # its trough, and the pedal with its rod
    o = box((0, 0.32, 0), (0.46, 0.13, 0.2), bevel=0.012)
    kit.cut(o, box((0, 0.36, 0), (0.41, 0.12, 0.155)))
    it.add(o, wood, 0.7)
    it.add(box((0, 0.365, 0), (0.41, 0.006, 0.155)), paint('#1c2a2a', 'gem', rough=0.08), 0.2)
    it.add(J([box((0.02, 0.05, 0.33), (0.5, 0.025, 0.12), rot=(0, 0, 0.12), bevel=0.008), box((-0.24, 0.015, 0.33), (0.05, 0.03, 0.2), bevel=0.006)]), wood, 0.6)
    it.add(limb((0.1, y - 0.07, 0.3), (0.19, 0.08, 0.31), 0.01, 0.01, seg=7), iron(), 0.5)
    # a can that drips on the stone, and the knife that was being ground
    it.add(J([beam((-0.24, 0.33, -0.17), (-0.24, 1.02, -0.17), 0.04), beam((-0.24, 1.0, -0.19), (-0.1, 1.0, 0.0), 0.03)]), wood, 0.6)
    it.add(lathe([(0, 0), (0.05, 0), (0.06, 0.1), (0.052, 0.1), (0.045, 0.03), (0, 0.03)], c=(-0.09, 0.97, 0.01), seg=18), paint('copper', 'metal', rough=0.45), 0.6)
    it.add(blade((0.26, 0.4, -0.02), (0.44, 0.44, -0.08), 0.045, 0.012, section='single'), paint('steel', 'metal'), 0.5)
    it.add(limb((0.26, 0.4, -0.02), (0.16, 0.385, 0.02), 0.016, 0.018, seg=8), paint(BLACKWOOD, 'wood'), 0.4)
    it.finish()


@recipe('crucible_stand')
def crucible_stand():
    it = Piece('crucible_stand', tris=2700, turn=(0, 0, 0.3))
    it.VIEW = (0.0, -1.0, 0.8)
    black = iron(wash=1.0)
    y, tip = 0.66, 0.5
    # the yoke: two forked stands with a ring between them
    for s in (-1, 1):
        it.add(J([tube([(-0.2, 0.0, s * 0.42), (-0.1, 0.3, s * 0.34), (-0.05, y, s * 0.31)], 0.024, seg=8), tube([(0.14, 0.0, s * 0.42), (0.02, 0.3, s * 0.34), (-0.05, y, s * 0.31)], 0.024, seg=8), limb((-0.12, 0.2, s * 0.375), (0.07, 0.2, s * 0.375), 0.016, 0.016, seg=7), rod((-0.05, y, s * 0.25), (-0.05, y, s * 0.36), 0.045)]), black, 1.0)
    it.add(limb((-0.03, 0.2, -0.37), (-0.03, 0.2, 0.37), 0.016, 0.016, seg=7), black, 0.4)
    # the pot, tipped to its spout
    pot = lathe([(0, -0.3), (0.12, -0.29), (0.2, -0.2), (0.235, -0.05), (0.235, 0.12), (0.25, 0.14), (0.245, 0.17), (0.2, 0.17), (0.2, -0.04), (0.16, -0.16), (0, -0.2)], seg=40)
    kit.deform(pot, lambda p: (p[0] + 0.1 * kit.smoothstep(0.12, 0.26, p[0]) * kit.smoothstep(-0.02, 0.15, p[1]) * kit.smoothstep(0.13, 0.0, abs(p[2])), p[1], p[2]))
    move = lambda o: kit.transform(o, rot=(0, 0, -tip), at=(-0.05, y, 0))
    it.add(move(pot), paint('#4a3f3a', 'stone', wash=1.0, edge=0.8), 1.5)
    it.add(move(ring((0, 0.03, 0), 0.24, 0.016, seg=36, flat=2)), black, 0.7)
    it.add(J([tube([(-0.05, y, -0.35), (-0.25, y + 0.1, -0.35), (-0.4, y + 0.16, -0.35)], 0.016, seg=7), limb((-0.4, y + 0.16, -0.43), (-0.4, y + 0.16, -0.27), 0.018, 0.018, seg=8)]), black, 0.5)
    # molten metal: a level pool against the lip and one string of it falling
    hot = paint('#ffc14a', 'glow', emit=1.2)
    lip = add((-0.05, y, 0), (0.33 * math.cos(tip) + 0.15 * math.sin(tip), -0.33 * math.sin(tip) + 0.15 * math.cos(tip), 0))
    it.add(ball((0.045, lip[1] + 0.012, 0), 0.215, sq=(1.05, 0.06, 0.95)), hot, 0.6)
    it.add(tube([(lip[0] - 0.11, lip[1] + 0.012, 0), (lip[0] - 0.01, lip[1] + 0.012, 0), (lip[0] + 0.03, lip[1] - 0.05, 0), (lip[0] + 0.035, 0.32, 0), (lip[0] + 0.035, 0.13, 0)], [0.035, 0.03, 0.02, 0.013, 0.015], seg=9), hot, 0.6)
    # the mould it fills
    m = box((lip[0] + 0.03, 0.08, 0), (0.2, 0.16, 0.44), bevel=0.016)
    kit.cut(m, box((lip[0] + 0.03, 0.15, 0), (0.13, 0.09, 0.36), bevel=0.01))
    it.add(m, paint('#5a5048', 'stone', wash=1.0), 0.8)
    it.add(box((lip[0] + 0.03, 0.128, 0), (0.13, 0.01, 0.36)), paint('#ff8a2a', 'glow', emit=1.1), 0.3)
    it.add(J([ball((x, 0.012, z), r, sq=(1.3, 0.5, 1), sub=2) for x, z, r in ((0.14, 0.2, 0.025), (0.22, 0.3, 0.018), (0.12, -0.12, 0.02), (0.4, 0.33, 0.016))]), paint('#d8581e', 'glow', emit=0.8), 0.5)
    it.add(heap(scatter(9, 0.2, 0.22, 3, (-0.2, 0.02, 0)), 0.035, 2, n=8), paint('#2b2624', 'stone'), 0.6)
    it.finish()


def ingot(L=0.36, w=0.13, h=0.075):
    o = box((0, h / 2, 0), (L, h, w), bevel=0.009)
    return kit.deform(o, lambda p: (p[0] * (1 - 0.11 * p[1] / h), p[1], p[2] * (1 - 0.28 * p[1] / h)))


@recipe('ingot_stack')
def ingot_stack():
    it = Piece('ingot_stack', tris=2600)
    it.add(J([box((0, 0.025, z), (0.78, 0.05, 0.09), bevel=0.01) for z in (-0.25, 0.25)] + [box((x, 0.065, 0), (0.1, 0.03, 0.7), bevel=0.008) for x in (-0.3, -0.1, 0.1, 0.3)]), paint(OLD, 'wood', dirt=0.4), 0.8)
    one = ingot()
    stamp = J([rod((0, 0.074, 0), (0, 0.079, 0), 0.034, seg=20), ring((0, 0.08, 0), 0.034, 0.005, seg=20, rseg=5), box((0, 0.081, 0), (0.042, 0.007, 0.008)), box((0, 0.081, 0), (0.008, 0.007, 0.042))])
    rnd = random.Random(5)
    sets, seals = {'i': [], 'c': []}, {'i': [], 'c': []}
    H = 0.079
    rows = [('iiiiiicc', 0), ('ciiiiiic', 1), ('iicccc', 0), ('ccci', 1), ('ci', 0)]
    y = 0.08
    for row, turn in rows:
        half = len(row) // 2 if len(row) > 2 else 1
        for i, m in enumerate(row):
            a, b = (i % half - (half - 1) / 2) * 0.155, (i // half - 0.5) * 0.37 if len(row) > 2 else 0
            at = (b, y, a) if not turn else (a, y, b)
            if len(row) == 2:
                at = (0.02, y, (i - 0.5) * 0.17)
            r = (0, turn * math.pi / 2 + rnd.uniform(-0.07, 0.07), 0)
            sets[m].append(kit.transform(kit.copy(one), rot=r, at=at))
            seals[m].append(kit.transform(kit.copy(stamp), rot=r, at=at))
        y += H
    # two that slid off
    for m, r, at in (('c', (0, 0.5, 0.95), (0.40, 0.06, 0.26)), ('i', (0, -0.7, 0), (-0.22, 0.0, 0.4))):
        sets[m].append(kit.transform(kit.copy(one), rot=r, at=at))
        seals[m].append(kit.transform(kit.copy(stamp), rot=r, at=at))
    kit.delete(one)
    kit.delete(stamp)
    for m, p in (('i', paint('#6d6f78', 'metal', rough=0.45, wash=1.0)), ('c', paint('#b5603a', 'metal', rough=0.38, wash=1.0, vary=0.12))):
        it.add(J(sets[m]), p, 1.0)
        it.add(J(seals[m]), p, 0.0)
    it.finish()


def bench(it, wood, W=1.76, D=0.76, top=0.46, thick=0.07, seed=1, n=4, shelf=True):
    """A joiner's bench: a thick top on squared legs."""
    it.add(f.boards((0, top - thick / 2, 0), (W, thick, D), n, seed=seed, uneven=0.008), wood, 1.1)
    legs = []
    for s in (-1, 1):
        for k in (-1, 1):
            legs.append(beam((s * (W / 2 - 0.14), 0, k * (D / 2 - 0.1)), (s * (W / 2 - 0.14), top - thick, k * (D / 2 - 0.1)), 0.085))
        legs.append(beam((s * (W / 2 - 0.14), 0.13, -D / 2 + 0.1), (s * (W / 2 - 0.14), 0.13, D / 2 - 0.1), 0.06))
    if shelf:
        legs.append(box((0, 0.15, 0), (W - 0.24, 0.03, D - 0.24), bevel=0.006))
    it.add(J(legs), wood, 0.9)
    return top


@recipe('mould_table')
def mould_table():
    it = Piece('mould_table', tris=3000, turn=(0, 0, 0.3))
    it.VIEW = (0.0, -1.0, 0.85)
    oak = paint(OLD, 'wood', dirt=0.3)
    top = bench(it, oak, seed=4)
    sand, tray, dark = paint(SAND, 'stone', wash=0.8, grain=0.6), paint(OAK, 'wood'), paint('#2a2119', 'stone', wash=0.6, edge=0.1)
    axe = [(-0.03, -0.2), (0.03, -0.2), (0.03, 0.02), (0.1, -0.05), (0.15, 0.08), (0.1, 0.2), (0.03, 0.12), (0.03, 0.17), (-0.03, 0.17), (-0.03, 0.13), (-0.08, 0.12), (-0.08, 0.02), (-0.03, 0.01)]
    key = [(-0.02, -0.17), (0.02, -0.17), (0.02, -0.15), (0.075, -0.15), (0.075, -0.115), (0.02, -0.115), (0.02, -0.095), (0.06, -0.095), (0.06, -0.06), (0.02, -0.06), (0.02, 0.05), (0.07, 0.08), (0.085, 0.13), (0.05, 0.18), (0, 0.195), (-0.05, 0.18), (-0.085, 0.13), (-0.07, 0.08), (-0.02, 0.05)]
    tooth = [(-0.1, 0.21), (-0.125, 0.12), (-0.09, 0.05), (-0.08, -0.05), (-0.03, -0.15), (0.08, -0.22), (0.045, -0.1), (0.06, 0.0), (0.1, 0.06), (0.13, 0.13), (0.09, 0.21), (0.045, 0.16), (0, 0.2), (-0.045, 0.16)]
    for x, w, shape, z, rot in ((-0.56, 0.5, axe, 0.02, 0.05), (0.02, 0.4, key, 0.0, -0.04), (0.53, 0.46, tooth, 0.03, 0.08)):
        y = top + 0.045
        parts = [kit.noise_displace(kit.remesh(box((0, 0, 0), (w - 0.03, 0.06, 0.55)), 0.012, 0), 0.01, 0.05, 3)]
        kit.cut(parts[0], plate([(a * 1.12, b * 1.12) for a, b in shape], 0.06, rot=(-math.pi / 2, 0, 0), at=(0, 0.035, 0)))
        frame = J([box((s * w / 2, 0, 0), (0.035, 0.09, 0.6), bevel=0.006) for s in (-1, 1)] + [box((0, 0, s * 0.285), (w, 0.09, 0.035), bevel=0.006) for s in (-1, 1)])
        floor = plate([(a * 1.1, b * 1.1) for a, b in shape], 0.012, rot=(-math.pi / 2, 0, 0), at=(0, 0.012, 0))
        put(it, (parts[0], frame, floor), (sand, tray, dark), (1.1, 0.7, 0.4), at=(x, y, z), rot=(0, rot, 0))
    # an axe out of its mould, and spilt sand
    it.add(kit.transform(plate([(a * 0.85, b * 0.85) for a, b in axe], 0.03, bevel=0.006), rot=(-math.pi / 2, 0.9, 0), at=(-0.35, 0.19, 0.16)), iron(), 0.5)
    m, _ = mound((0.25, 0.165, 0.05), 0.3, 0.18, 0.12, seed=4)
    it.add(m, sand, 0.6)
    it.add(J([limb((0.24, 0.5, 0.31), (0.33, 0.51, 0.38), 0.011, 0.01, seg=7), box((0.2, 0.49, 0.27), (0.07, 0.01, 0.06), rot=(0, 0.7, 0))]), iron(), 0.4)
    it.finish()


def shovel(it, foot, top, r=0.013, face=(0, 0, 1), wide=0.17, detail=0.8):
    """A shovel stuck in at `foot`, its handle at `top`."""
    d = kit.norm(sub(top, foot))
    L = kit.dist(top, foot)
    grip = J([limb((0, 0.16, 0), (0, L, 0), r, r, seg=8, rings=4), limb((-0.05, L, 0), (0.05, L, 0), r, r, seg=7, rings=3)])
    pan = sheet(lambda u, v: ((u - 0.5) * wide * (1 - 0.5 * max(0, 0.3 - v) / 0.3), -0.02 + 0.24 * v, 0.03 * (2 * u - 1) ** 2), 8, 8, 0.01)
    it.add(kit.aim_flat(grip, d, foot, kit.cross(d, face)), paint(OAK, 'wood'), detail)
    it.add(kit.aim_flat(J([pan, limb((0, 0.18, 0), (0, 0.3, 0), r * 1.6, r * 1.3, seg=8, rings=3)]), d, foot, kit.cross(d, face)), paint('#5d5a58', 'metal', rough=0.5, wash=1.0), detail)


@recipe('coal_bin')
def coal_bin():
    it = Piece('coal_bin', tris=3300)
    wood = paint(OLD, 'wood', dirt=0.4)
    it.add(f.boards((0, 0.33, -0.4), (0.86, 0.66, 0.035), 4, along='x', across='y', seed=1, uneven=0.012), wood, 0.9)
    for s in (-1, 1):
        o = f.boards((s * 0.41, 0.31, -0.02), (0.035, 0.6, 0.76), 4, along='z', across='y', seed=3 + s, uneven=0.012)
        kit.cut(o, kit.transform(box((0, 0, 0), (0.3, 0.5, 1.2)), rot=(0.42, 0, 0), at=(s * 0.41, 0.67, 0.4)))
        it.add(o, wood, 0.8)
    it.add(f.boards((0, 0.11, 0.37), (0.84, 0.21, 0.035), 2, along='x', across='y', seed=8, uneven=0.01), wood, 0.7)
    it.add(J([beam((s * 0.42, 0, z), (s * 0.42 + s * 0.005, h, z), 0.06) for s in (-1, 1) for z, h in ((-0.41, 0.76 - s * 0.03), (0.39, 0.27))]), wood, 0.8)
    m, top = mound((0, 0.1, -0.1), 0.62, 0.6, 0.46, seed=2, rough=0.3, power=0.7)
    kit.deform(m, lambda p: (max(-0.38, min(0.38, p[0])), p[1], max(-0.37, min(0.34, p[2]))))
    coal = paint('#2b2a31', 'gem', rough=0.42, wash=0.9, edge=1.0)
    it.add(kit.transform(m, at=(0, -0.06, 0)), paint('#17161a', 'stone'), 0.5)
    pts = [(x, max(0.2, min(top(x, z), 0.6)) + 0.012, min(z, 0.3)) for x, _, z in scatter(78, 0.4, 0.42, 5, (0, 0, -0.03)) if z > -0.36 and abs(x) < 0.36]
    it.add(heap(pts, (0.055, 0.088), 7, n=8), coal, 2.4)
    it.add(heap([(0.2, 0.025, 0.44), (-0.1, 0.02, 0.445), (0.32, 0.02, 0.44)], 0.03, 9, n=8), coal, 0.4)
    shovel(it, (0.1, 0.36, 0.14), (0.24, 1.08, 0.1), face=(0.1, 0.2, 1), wide=0.2)
    it.finish()


@recipe('chain_hoist')
def chain_hoist():
    it = Piece('chain_hoist', tris=3000, turn=(0, 0, 0.45))
    wood, black = paint(OAK, 'wood', dirt=0.3), iron()
    H = 1.28
    fr = []
    for s in (-1, 1):
        for k in (-1, 1):
            fr.append(beam((s * 0.42, 0, k * 0.36), (s * 0.38, H - 0.02, k * 0.035), 0.065))
        fr.append(beam((s * 0.41, 0.3, -0.29), (s * 0.41, 0.3, 0.29), 0.05))
    fr.append(beam((-0.46, H, 0), (0.46, H, 0), 0.1))
    it.add(J(fr), wood, 1.4)
    it.add(J([box((s * 0.385, H, 0), (0.05, 0.125, 0.12), bevel=0.008) for s in (-1, 1)] + [box((0, H, 0), (0.07, 0.125, 0.12), bevel=0.008)]), black, 0.5)
    # the pulley, its chain, and the block on its hook
    yp = H - 0.2
    disc = lathe([(0, -0.03), (0.1, -0.03), (0.1, -0.015), (0.075, 0), (0.1, 0.015), (0.1, 0.03), (0, 0.03)], rot=(math.pi / 2, 0, 0), seg=28)
    it.add(kit.transform(disc, at=(0, yp, 0)), paint('bronze', 'metal', rough=0.42), 0.7)
    it.add(J([box((0, yp + 0.03, s * 0.042), (0.05, 0.24, 0.012), bevel=0.004) for s in (-1, 1)] + [rod((0, yp, -0.055), (0, yp, 0.055), 0.018)]), black, 0.6)
    it.add(chain([(0.09, yp, 0), (0.09, 0.67, 0)], 0.07, 0.046, 0.0095), black, 1.3)
    it.add(chain([(-0.09, yp, 0), (-0.1, 0.7, 0.02), (-0.13, 0.45, 0.05), (-0.36, 0.42, 0.1)], 0.07, 0.046, 0.0095), black, 1.2)
    it.add(J([rod((-0.41, 0.45, 0.02), (-0.41, 0.45, 0.16), 0.03), tube([(-0.37, 0.45, 0.1), (-0.32, 0.47, 0.1), (-0.33, 0.4, 0.1)], 0.012, seg=6)]), black, 0.4)
    it.add(tube([(0.09, 0.69, 0), (0.09, 0.62, 0), (0.135, 0.56, 0), (0.09, 0.51, 0), (0.045, 0.545, 0)], [0.018, 0.022, 0.024, 0.02, 0.006], seg=9), black, 0.7)
    lump_ = kit.transform(box((0, 0, 0), (0.36, 0.2, 0.28), bevel=0.02), rot=(0.05, 0.35, 0.08), at=(0.09, 0.26, 0))
    kit.noise_displace(kit.subdiv(lump_, 2), 0.008, 0.06, 3)
    it.add(lump_, paint('#5c5f6a', 'metal', rough=0.45, wash=1.0), 0.8)
    it.add(J([tube([(0.09 + dx, 0.17, dz), (0.09 + dx * 0.9, 0.38, dz * 0.9), (0.09, 0.505, 0)], 0.012, seg=6) for dx, dz in ((-0.14, 0.13), (0.17, 0.1), (0.14, -0.15), (-0.17, -0.08))]), black, 0.7)
    # it has been set down hard here before
    it.add(heap([(0.0, 0.01, 0.12), (0.22, 0.01, 0.2), (0.12, 0.01, -0.16), (-0.12, 0.01, -0.1)], 0.035, 4, n=8, sq=(1.2, 0.5, 1)), paint(DARK, 'stone'), 0.6)
    it.finish()


@recipe('boiler')
def boiler():
    it = Piece('boiler', tris=2900, turn=(0, 0, 0.35))
    copper, black = paint('#b0623c', 'metal', rough=0.36, wash=1.0, vary=0.14), iron(wash=1.0)
    R = 0.37
    it.add(J([box((sx * 0.25, 0.05, sz * 0.25), (0.1, 0.1, 0.1), bevel=0.014) for sx in (-1, 1) for sz in (-1, 1)]), black, 0.4)
    it.add(lathe([(0, 0.08), (R - 0.01, 0.08), (R + 0.015, 0.1), (R + 0.015, 0.36), (R - 0.01, 0.38), (0, 0.38)], seg=40), black, 0.8)
    it.add(lathe([(R - 0.03, 0.36), (R - 0.015, 0.4), (R, 0.5), (R, 0.72), (R - 0.03, 0.83), (R - 0.12, 0.92), (0.15, 0.97), (0, 0.98)], seg=40), copper, 1.2)
    it.add(J([ring((0, y, 0), r, 0.014, seg=40, flat=2.2, rseg=6) for y, r in ((0.4, R - 0.005), (0.73, R))]), copper, 0.8)
    dots = [(math.cos(a) * (r + 0.012), y, math.sin(a) * (r + 0.012)) for y, r in ((0.4, R), (0.73, R + 0.002), (0.34, R + 0.01), (0.12, R + 0.01)) for a in [i / 26 * TAU for i in range(26)]]
    it.add(rivets(dots, 0.013), black, 0.0)
    # a steam dome, a bent flue
    it.add(J([lathe([(0.0, 0.93), (0.13, 0.95), (0.13, 1.0), (0.1, 1.02), (0.1, 1.06), (0, 1.07)], seg=24)]), copper, 0.6)
    it.add(J([tube([(0, 1.04, 0), (0, 1.16, -0.02), (-0.06, 1.24, -0.12), (-0.08, 1.26, -0.26), (-0.08, 1.26, -0.45)], 0.062, seg=16, samples=5), ring((-0.08, 1.26, -0.43), 0.07, 0.014, rot=(math.pi / 2, 0, 0), seg=20), ring((0, 1.1, 0), 0.07, 0.013, seg=20)]), black, 0.9)
    # the grate
    z = R + 0.02
    it.add(box((0, 0.23, z - 0.01), (0.3, 0.2, 0.05), bevel=0.012), black, 0.6)
    it.add(box((0, 0.23, z + 0.012), (0.22, 0.125, 0.02)), paint('#ff7a1e', 'glow', emit=1.1), 0.4)
    it.add(J([box((x, 0.23, z + 0.03), (0.016, 0.14, 0.016), bevel=0.003) for x in (-0.08, -0.04, 0, 0.04, 0.08)] + [box((s * 0.155, 0.23, z + 0.02), (0.03, 0.17, 0.02), bevel=0.005) for s in (-1, 1)] + [limb((0.12, 0.23, z + 0.05), (0.19, 0.2, z + 0.06), 0.01, 0.012, seg=7)]), black, 0.8)
    # the dial, past its mark
    a = 0.15
    c = (math.sin(a) * (R + 0.02), 0.62, math.cos(a) * (R + 0.02))
    turn = lambda o: kit.transform(o, rot=(0, a, 0), at=c)
    it.add(turn(J([ring((0, 0, 0.02), 0.075, 0.013, rot=(math.pi / 2, 0, 0), seg=26), rod((0, 0, -0.03), (0, 0, 0.012), 0.075, seg=26)])), paint('bronze', 'metal'), 0.7)
    it.add(turn(rod((0, 0, 0.0), (0, 0, 0.018), 0.068, seg=26)), paint('#d9cfae', 'bone', wash=0.4), 0.4)
    it.add(turn(J([limb((-0.015, 0.012, 0.024), (0.045, -0.032, 0.024), 0.005, 0.003, seg=6)] + [box((math.cos(q) * 0.052, math.sin(q) * 0.052, 0.02), (0.014, 0.005, 0.004), rot=(0, 0, q)) for q in [i * 0.52 - 0.5 for i in range(9)]])), paint('#8c1f18', 'paint'), 0.0)
    # valve and overflow pipe at the side, and the seam that weeps green
    it.add(J([tube([(R - 0.03, 0.6, 0.02), (R + 0.06, 0.6, 0.02), (R + 0.07, 0.52, 0.02), (R + 0.07, 0.03, 0.02)], 0.024, seg=10)]), copper, 0.7)
    it.add(kit.transform(hand_wheel(0.055, 0.009, 4), at=(R + 0.07, 0.45, 0.055)), paint('#8c2a1e', 'metal', rough=0.5), 0.6)
    weep = [tube([(math.sin(q) * (R + 0.004 + (0.012 if j > 4 else 0)), 0.73 - j * L / 6, math.cos(q) * (R + 0.004 + (0.012 if j > 4 else 0))) for j in range(7)], [0.012, 0.013, 0.011, 0.01, 0.009, 0.008, 0.012], seg=6, samples=2, sq=0.8) for q, L in ((-0.55, 0.42), (-0.62, 0.3), (-0.47, 0.24), (-0.7, 0.16))]
    it.add(J(weep), paint('#4fa08a', 'gem', rough=0.3), 0.0)
    puddle(it, (-0.28, 0.004, 0.36), 0.075, '#2f6a5c', sq=(1.3, 0.8))
    it.finish()


@recipe('pipe_manifold')
def pipe_manifold():
    joint = (0.42, 0.79, -0.12)
    it = Flow('pipe_manifold', 'steam', joint, tris=3800, turn=(0, 0, 0.3), ghost_share=0.12)
    it.VIEW = (0.0, -1.0, 0.35)
    copper, black, brass = paint('#a85e3c', 'metal', rough=0.4, wash=1.0, vary=0.14), iron(wash=1.0), paint('bronze', 'metal', rough=0.4)
    z = -0.3
    pipe = lambda pts, r: tube(pts, r, seg=16, samples=5)
    collar = lambda c, r, rot=(0, 0, 0): J([rod((0, -0.022, 0), (0, 0.022, 0), r * 1.4, seg=20)] + [ball((math.cos(a) * r * 1.2, k * 0.022, math.sin(a) * r * 1.2), 0.009, sub=1) for k in (-1, 1) for a in [i / 6 * TAU for i in range(6)]])
    def flange(c, r, rot=(0, 0, 0)):
        return kit.transform(collar(c, r), rot=rot, at=c)
    # one fat main, that everything climbs from
    it.add(J([pipe([(-0.94, 0.2, z), (0, 0.2, z), (0.94, 0.2, z)], 0.115)]), black, 1.2)
    it.add(J([flange((x, 0.2, z), 0.115, (0, 0, math.pi / 2)) for x in (-0.86, -0.1, 0.62)]), black, 0.9)
    it.add(J([pipe([(-0.5, 0.2, z), (-0.5, 0.45, z), (-0.5, 0.6, z), (-0.42, 0.72, z), (-0.28, 0.74, z), (0.12, 0.74, z), (0.22, 0.82, z), (0.24, 0.95, z), (0.24, 1.25, z)], 0.062)]), copper, 1.2)
    it.add(J([flange((-0.5, 0.36, z), 0.062), flange((-0.1, 0.74, z), 0.062, (0, 0, math.pi / 2)), flange((0.24, 1.0, z), 0.062)]), copper, 0.8)
    it.add(J([pipe([(-0.76, 0.2, z + 0.02), (-0.76, 0.6, z + 0.02), (-0.76, 1.25, z + 0.02)], 0.045), pipe([(0.3, 0.2, z + 0.06), (0.32, 0.5, z + 0.09), (0.42, 0.6, z + 0.14), (0.42, 0.98, z + 0.14), (0.5, 1.08, z + 0.1), (0.62, 1.1, z), (0.94, 1.1, z - 0.02)], 0.045)]), brass, 1.2)
    it.add(J([flange((-0.76, 0.86, z + 0.02), 0.045), flange((0.42, 0.79, z + 0.14), 0.05), flange((0.72, 1.105, z), 0.045, (0, 0, math.pi / 2))]), brass, 0.8)
    it.add(J([pipe([(0.74, 0.2, z), (0.74, 0.55, z), (0.74, 0.78, z), (0.66, 0.86, z - 0.04), (0.6, 1.25, z - 0.06)], 0.036), pipe([(-0.3, 0.2, z + 0.02), (-0.28, 0.4, z + 0.02), (-0.16, 0.48, z + 0.02), (0.1, 0.48, z + 0.02), (0.18, 0.4, z + 0.02), (0.18, 0.2, z + 0.02)], 0.03)]), copper, 1.0)
    # wheels
    red = paint('#93301f', 'metal', rough=0.5, wash=1.0)
    for x, y, R, zz in ((-0.5, 0.52, 0.13, z + 0.15), (0.05, 0.2, 0.17, z + 0.2), (-0.76, 0.62, 0.08, z + 0.13), (0.74, 0.5, 0.09, z + 0.12)):
        it.add(kit.transform(hand_wheel(R, R * 0.12, 5), rot=(-0.15, 0, x * 3), at=(x, y, zz)), red, 0.9)
        it.add(rod((x, y, z), (x, y, zz + 0.02), R * 0.17, seg=10), black, 0.4)
    # a gauge
    it.add(J([rod((-0.1, 0.8, z), (-0.1, 0.94, z), 0.014), kit.transform(rod((0, -0.02, 0), (0, 0.02, 0), 0.075, seg=26), rot=(math.pi / 2, 0, 0), at=(-0.1, 0.99, z + 0.01))]), brass, 0.6)
    it.add(J([kit.transform(rod((0, 0, 0), (0, 0.026, 0), 0.06, seg=24), rot=(math.pi / 2, 0, 0), at=(-0.1, 0.99, z + 0.012))]), paint('#d9cfae', 'bone', wash=0.4), 0.3)
    it.add(limb((-0.1, 0.99, z + 0.042), (-0.065, 1.025, z + 0.042), 0.006, 0.003, seg=5), black, 0.2)
    # straps to the wall
    it.add(J([box((x, y, -0.43), (w, 0.05, 0.07), bevel=0.008) for x, y, w in ((-0.63, 1.1, 0.42), (0.42, 1.18, 0.5), (0.0, 0.62, 0.3))]), black, 0.4)
    # the bandaged joint that hisses
    it.add(coil((0.42, 0.7, z + 0.14), (0.42, 0.755, z + 0.14), 0.056, 3, 0.012), paint('#8f8163', 'cloth', wash=1.0), 0.6)
    steam(it, (0.42, 0.8, z + 0.18), 0.5, 0.075, wisps=3)
    it.finish()


@recipe('workbench_vise')
def workbench_vise():
    it = Piece('workbench_vise', tris=3400, turn=(0, 0, 0.35))
    oak = paint(OAK, 'wood', dirt=0.2)
    steel, black = paint('#7b7d85', 'metal', rough=0.4), iron()
    top = bench(it, oak, thick=0.1, seed=6, n=3)
    # the vise bites a half-cut board
    x = -0.58
    it.add(J([box((x, top + 0.02, 0.4), (0.3, 0.21, 0.045), bevel=0.012), box((x, top + 0.02, 0.345), (0.3, 0.21, 0.04), bevel=0.012), rod((x, top - 0.03, 0.3), (x, top - 0.03, 0.46), 0.026), ball((x + 0.12, top + 0.03, 0.455), 0.018), ball((x - 0.11, top - 0.09, 0.455), 0.018)]), black, 0.9)
    it.add(J([limb((x - 0.11, top - 0.09, 0.455), (x + 0.12, top + 0.03, 0.455), 0.012, 0.012, seg=7)]), steel, 0.5)
    it.add(kit.transform(box((0, 0, 0), (0.1, 0.42, 0.022), bevel=0.004), rot=(0, 0, 0.16), at=(x, top + 0.19, 0.372)), paint('#a57e4e', 'wood'), 0.6)
    # a saw stuck in it
    blade_ = plate([(0, 0), (0.42, 0.03), (0.42, 0.06), (0, 0.13)], 0.007)
    grip = J([ring((-0.045, 0.065, 0), 0.05, 0.016, rot=(math.pi / 2, 0, 0), sq=1.1, seg=18), box((0, 0.065, 0), (0.03, 0.12, 0.022), bevel=0.006)])
    put(it, (blade_, grip), (steel, paint(BLACKWOOD, 'wood')), (0.7, 0.6), at=(x + 0.33, top + 0.28, 0.372), rot=(0, math.pi, -0.22))
    # the back rail with its tools
    it.add(J([box((0.1, top + 0.2, -0.36), (1.4, 0.4, 0.025), bevel=0.006), box((0.1, top + 0.41, -0.35), (1.46, 0.035, 0.05), bevel=0.008)]), oak, 0.7)
    hung = []
    for i, (dx, L) in enumerate(((-0.42, 0.2), (-0.34, 0.24), (-0.27, 0.17), (-0.2, 0.22))):
        hung.append(limb((dx, top + 0.33, -0.33), (dx, top + 0.33 - L * 0.4, -0.33), 0.014, 0.012, seg=8, rings=3))
    it.add(J(hung), paint('#8a5a30', 'wood'), 0.6)
    it.add(J([blade((dx, top + 0.33 - L * 0.4, -0.33), (dx, top + 0.33 - L, -0.33), 0.022, 0.01, steps=6) for dx, L in ((-0.42, 0.2), (-0.34, 0.24), (-0.27, 0.17), (-0.2, 0.22))]), steel, 0.4)
    it.add(J([limb((0.1, top + 0.12, -0.325), (0.1, top + 0.32, -0.325), 0.013, 0.013, seg=8)]), oak, 0.4)
    it.add(box((0.1, top + 0.33, -0.32), (0.15, 0.055, 0.05), bevel=0.01), black, 0.4)
    hoop = tube([(0.42 + math.cos(a) * 0.1, top + 0.25 + math.sin(a) * 0.1, -0.33) for a in [i / 12 * 4.4 - 0.6 for i in range(13)]], 0.009, seg=6, samples=2)
    it.add(J([hoop, limb((0.5, top + 0.2, -0.33), (0.6, top + 0.12, -0.33), 0.009, 0.009, seg=6)]), steel, 0.5)
    # a plane, its curl of wood, and the drift below
    p = [box((0, 0.035, 0), (0.28, 0.07, 0.08), bevel=0.01), tube([(-0.08, 0.06, 0), (-0.1, 0.11, 0), (-0.07, 0.13, 0)], [0.02, 0.018, 0.015], seg=8), ball((0.1, 0.085, 0), 0.025)]
    put(it, (J(p), box((0.0, 0.085, 0), (0.012, 0.1, 0.05), rot=(0, 0, 0.6))), (paint('#7a4a28', 'wood', edge=0.8), steel), (0.8, 0.3), at=(0.2, top, 0.12), rot=(0, 0.3, 0))
    rnd = random.Random(4)
    curls = []
    for i in range(18):
        if i < 5:
            c = (0.02 + rnd.uniform(-0.12, 0.1), top + 0.02, 0.2 + rnd.uniform(-0.05, 0.12))
        else:
            c = (0.2 + rnd.gauss(0, 0.24), 0.02 + 0.03 * (i % 3 == 0), 0.36 + rnd.uniform(-0.12, 0.08))
        r, t = rnd.uniform(0.02, 0.036), rnd.uniform(0, 3)
        o = sheet(lambda u, v: (math.cos(u * 8) * r * (0.5 + 0.5 * u), math.sin(u * 8) * r * (0.5 + 0.5 * u) + r * 0.6, (v - 0.5) * 0.045 + u * 0.03), 10, 1, 0.004)
        curls.append(kit.transform(o, rot=(0, t, 0), at=c))
    it.add(J(curls), paint('#c79a5c', 'wood', wash=0.6), 1.4)
    it.add(J([box((0.62, 0.2, 0.02), (0.3, 0.06, 0.3), rot=(0, 0.2, 0), bevel=0.008), box((0.4, 0.19, -0.02), (0.5, 0.045, 0.09), rot=(0, -0.1, 0), bevel=0.006)]), paint('#a57e4e', 'wood'), 0.5)
    # files in a pot
    it.add(lathe([(0, 0), (0.055, 0), (0.06, 0.1), (0.05, 0.1), (0.045, 0.03), (0, 0.03)], c=(0.7, top, -0.12), seg=18), paint('#7a4a34', 'stone'), 0.5)
    it.add(J([limb((0.7 + dx * 0.3, top + 0.04, -0.12), (0.7 + dx, top + h, -0.12 + dz), 0.008, 0.006, seg=6, rings=3) for dx, dz, h in ((-0.05, 0.02, 0.2), (0.03, 0.03, 0.23), (0.06, -0.02, 0.18))]), steel, 0.5)
    it.finish()


def cuirass(c, h=0.42, wx=0.2, wz=0.13, ridge=0.02):
    """A breastplate and its back, one open shell round x-z, its waist below."""
    def at(u, v):
        a = u * TAU
        w = kit.curve([(0, 0.86), (0.12, 0.72), (0.45, 0.95), (0.75, 1.0), (0.92, 0.8), (1, 0.6)], v)
        s, k = math.sin(a), math.cos(a)
        front = max(0, k)
        y = h * v - 0.05 * front ** 3 * kit.smoothstep(0.85, 1, v) - 0.05 * front ** 4 * kit.smoothstep(0.15, 0, v)
        return (c[0] + s * wx * w, c[1] + y, c[2] + k * wz * (w * 0.6 + 0.4 + 0.25 * math.sin(v * 2.6)) + ridge * front ** 6)
    return sheet(at, 56, 24, 0.014)


@recipe('armour_mannequin')
def armour_mannequin():
    it = Piece('armour_mannequin', tris=3000)
    wood = paint(OLD, 'wood', dirt=0.3)
    it.add(J([beam((-0.3, 0.035, 0), (0.3, 0.035, 0), 0.07), beam((0, 0.035, -0.3), (0, 0.035, 0.3), 0.07), rod((0, 0, 0), (0, 0.98, 0), 0.036, 0.03, seg=12), beam((-0.27, 0.86, 0), (0.27, 0.86, 0), 0.06, 0.05), ball((0, 1.02, 0), 0.06, sq=(0.9, 1.15, 0.9))] + [limb((s * 0.22, 0.06, 0), (s * 0.03, 0.24, 0), 0.02, 0.02, seg=8) for s in (-1, 1)]), wood, 1.1)
    steel, raw = paint('#9a9da6', 'metal', rough=0.3), paint('#4d4440', 'metal', rough=0.62, metal=0.75, wash=1.0)
    y = 0.47
    it.add(cuirass((0, y, 0)), steel, 1.8)
    it.add(J([tube([(math.sin(a) * 0.175, y + 0.045, math.cos(a) * 0.135 + 0.012) for a in [i / 20 * TAU for i in range(21)]], 0.012, seg=6, samples=1)]), paint('bronze', 'metal'), 0.6)
    # lames of the skirt, the last one missing its left half
    for i in range(3):
        r = 0.155 + 0.022 * i
        a0, a1 = -1.25, 1.25 if i < 2 else 0.2
        it.add(sheet(lambda u, v: (math.sin(a0 + (a1 - a0) * u) * (r + 0.02 * v) * 1.12, y + 0.035 - 0.055 * i - 0.07 * v, math.cos(a0 + (a1 - a0) * u) * (r + 0.02 * v) * 0.92), 22, 4, 0.01), steel if i < 2 else raw, 0.8)

    def pauldron(s, big):
        out = []
        for i in range(3 if big else 2):
            r = 0.125 - 0.012 * i
            o = sheet(lambda u, v: (math.cos((u - 0.5) * 2.6) * math.sin(0.25 + v * 1.25) * r, math.cos(0.25 + v * 1.25) * r * 0.9, math.sin((u - 0.5) * 2.6) * math.sin(0.25 + v * 1.25) * r * 1.05), 22, 8, 0.012)
            out.append(kit.transform(o, at=(0.02 * i, -0.055 * i, 0)))
        o = J(out)
        return kit.transform(o, rot=(0, 0 if s > 0 else math.pi, 0), at=(s * 0.19, y + 0.35, 0))
    it.add(pauldron(1, True), steel, 1.2)
    it.add(pauldron(-1, False), raw, 1.1)
    # chalk: where to cut, where to beat
    front = lambda x, v: (x, y + v, 0.012 + kit.curve([(0, 0.148), (0.1, 0.157), (0.2, 0.182), (0.3, 0.182), (0.36, 0.155)], v) - 1.6 * x * x)
    lines = [[front(-0.13 + 0.012 * i, 0.12 + 0.02 * i) for i in range(8)], [front(0.045, 0.14), front(0.125, 0.24)], [front(0.125, 0.14), front(0.045, 0.24)], [front(-0.1 + 0.03 * i, 0.075) for i in range(7)]]
    it.add(J([tube(l, 0.0075, seg=5, samples=2) for l in lines]), paint('#f4f0e4', 'cloth', wash=0, edge=0), 0.7)
    # rolled plate and a mallet at its foot
    it.add(J([limb((0.16, 0.09, 0.32), (0.38, 0.09, 0.2), 0.013, 0.013, seg=8)]), wood, 0.4)
    it.add(kit.transform(rod((0, -0.075, 0), (0, 0.075, 0), 0.042), rot=(math.pi / 2, 0.5, 0), at=(0.15, 0.05, 0.33)), paint(BLACKWOOD, 'wood'), 0.6)
    it.add(sheet(lambda u, v: (-0.3 + 0.16 * v, 0.045 + 0.04 * math.sin(u * 4.4), 0.3 + 0.04 * math.cos(u * 4.4) + 0.05 * v), 14, 2, 0.008), raw, 0.5)
    it.finish()


@recipe('golem_shell')
def golem_shell():
    it = Piece('golem_shell', tris=4000, turn=(0, 0, 0.35))
    it.VIEW = (0.0, -1.0, 0.75)
    wood = paint(OLD, 'wood', dirt=0.4)
    plate_, dark, brass = paint('#6b7079', 'metal', rough=0.4, wash=1.0), iron(wash=1.0), paint('bronze', 'metal', rough=0.38)
    T = 0.4
    for x in (-0.45, 0.42):
        it.add(J([beam((x, T - 0.035, -0.4), (x, T - 0.035, 0.4), 0.08, 0.07)] + [beam((x + k * 0.13, 0, s * 0.33), (x + k * 0.02, T - 0.05, s * 0.29), 0.05) for k in (-1, 1) for s in (-1, 1)]), wood, 0.8)
    y = T + 0.16
    # the trunk, lying on its back, neck to the left; its chest cut away
    trunk = kit.fuse([limb((-0.52, y, 0), (-0.18, y, 0), 0.24, 0.2, sq=0.78, hint=(0, 1, 0)), limb((-0.2, y - 0.01, 0), (0.05, y - 0.02, 0), 0.17, 0.2, sq=0.8, hint=(0, 1, 0))], 0.014, 2)
    kit.cut(trunk, box((-0.4, y + 0.17, 0), (0.36, 0.3, 0.27), bevel=0.05))
    it.add(trunk, plate_, 1.6)
    it.add(box((-0.4, y + 0.0, 0), (0.34, 0.05, 0.25), bevel=0.01), paint('#1c1715', 'metal', rough=0.7), 0.4)
    it.add(J([ring((-0.735, y, 0), 0.1, 0.022, rot=(0, 0, math.pi / 2), seg=26, flat=1.6), tube([(-0.17, y + 0.12, -0.17), (-0.17, y + 0.17, 0), (-0.17, y + 0.12, 0.17)], 0.018, seg=7)]), brass, 0.8)
    it.add(rod((-0.76, y, 0), (-0.7, y, 0), 0.085), paint('#120f0e', 'cloth', wash=0), 0.3)
    # the works: a cog, a flywheel, a coil of pipe, and an empty socket for the heart
    cog = J([rod((0, -0.012, 0), (0, 0.012, 0), 0.055, seg=20)] + [box((math.cos(a) * 0.06, 0, math.sin(a) * 0.06), (0.022, 0.022, 0.02), rot=(0, -a, 0)) for a in [i / 10 * TAU for i in range(10)]])
    it.add(J([kit.transform(kit.copy(cog), at=(-0.48, y + 0.055, 0.045)), kit.transform(cog, scale=0.7, rot=(0.3, 0.3, 0), at=(-0.34, y + 0.06, -0.06)), ring((-0.33, y + 0.05, 0.055), 0.045, 0.012, seg=20), ring((-0.33, y + 0.075, 0.055), 0.045, 0.012, seg=20)]), brass, 1.0)
    # its breast, swung open on a hinge
    lid = sheet(lambda u, v: ((u - 0.5) * 0.36, 0.05 * math.sin(v * math.pi), v * 0.28), 10, 10, 0.02)
    it.add(kit.transform(lid, rot=(-1.95, 0, 0), at=(-0.4, y + 0.13, -0.16)), plate_, 0.9)
    it.add(J([rod((x - 0.04, y + 0.13, -0.155), (x + 0.04, y + 0.13, -0.155), 0.018) for x in (-0.5, -0.3)]), brass, 0.4)
    # legs and arms: plates over black joints
    def member(a, b, r0, r1, n=1):
        out = limb(a, b, r0, r1, sq=0.9, hint=(0, 1, 0), seg=10, rings=4)
        return out
    plates, joints = [], []
    for s in (-1, 1):
        hip, knee, foot = (0.12, y - 0.03, s * 0.12), (0.42, y + 0.03 * (s < 0), s * 0.15), (0.74, y - 0.03, s * 0.15)
        plates += [member(lerp(hip, knee, 0.12), lerp(hip, knee, 0.8), 0.1, 0.085), member(lerp(knee, foot, 0.22), lerp(knee, foot, 0.85), 0.08, 0.095), kit.transform(box((0, 0, 0), (0.09, 0.26, 0.15), bevel=0.03), rot=(0, 0, -0.1), at=add(foot, (0.07, 0.05, 0)))]
        joints += [ball(hip, 0.085), ball(knee, 0.075), ball(foot, 0.065)]
        sh = (-0.56, y, s * 0.25)
        # one arm lies along the bench, one hangs
        el, ha = ((-0.27, y - 0.04, 0.34), (0.02, y - 0.05, 0.36)) if s < 0 else ((-0.5, y - 0.2, 0.36), (-0.46, 0.14, 0.38))
        el, ha = ((el[0], el[1], s * el[2]), (ha[0], ha[1], s * ha[2]))
        plates += [ball(add(sh, (0, 0.02, 0)), 0.115, sq=(1, 0.95, 0.85)), member(lerp(sh, el, 0.35), lerp(sh, el, 0.85), 0.07, 0.065), member(lerp(el, ha, 0.2), lerp(el, ha, 0.8), 0.065, 0.082)]
        joints += [ball(el, 0.06), ball(ha, 0.05)]
        d = kit.norm(sub(ha, el))
        joints += [tube([add(ha, mul(d, 0.03)), add(ha, add(mul(d, 0.09), (o * (s > 0), o * (s < 0) * 0.5, 0.01))), add(ha, add(mul(d, 0.14), (o * 1.1 * (s > 0), -0.01, 0.02)))], [0.021, 0.019, 0.014], seg=7) for o in (-0.045, 0, 0.045)]
    it.add(J(plates), plate_, 2.2)
    it.add(J(joints), dark, 1.3)
    it.add(rivets([(-0.62 + 0.09 * i, y + 0.165 - 0.012 * abs(i - 2), s * 0.155) for i in range(6) for s in (-1, 1)], 0.013), brass, 0.0)
    # the smith's hammer below, and a box of rivets
    it.add(J([limb((0.0, 0.02, 0.36), (0.26, 0.02, 0.3), 0.013, 0.013, seg=7)]), wood, 0.4)
    it.add(box((-0.03, 0.045, 0.365), (0.07, 0.08, 0.13), rot=(0, 0.2, 0), bevel=0.012), dark, 0.5)
    it.finish()


@recipe('slag_heap')
def slag_heap():
    it = Piece('slag_heap', tris=2900)
    m, top = mound((0, 0, 0), 0.42, 0.4, 0.46, seed=6, rough=0.75, n=60, power=1.0)
    glass = paint('#2a2933', 'gem', rough=0.2, wash=0.8, edge=1.0, vary=0.18)
    it.add(kit.shade_flat(m), glass, 0.8)
    rnd = random.Random(2)
    pts = []
    for x, _, z in scatter(46, 0.4, 0.38, 7):
        pts.append((x, max(0.03, top(x, z) - 0.01), z))
    keep = lambda p: abs(p[0] * 0.9 - p[2] * 0.15 + 0.05 * math.sin(p[2] * 9)) > 0.065
    pts = [p for p in pts if keep(p)]
    it.add(heap(pts, (0.06, 0.125), 3, n=9, sq=(1, 0.9, 1)), glass, 2.4)
    it.add(J([spike(p, (p[0] * 2 + 0.1, 1, p[2] * 2), rnd.uniform(0.1, 0.17), 0.045, 5) for p in pts[2:12:3]]), glass, 0.6)
    # the crack down its face
    path = [(-0.06, -0.15), (0.02, -0.05), (-0.03, 0.04), (0.05, 0.13), (0.0, 0.21), (0.07, 0.29), (0.05, 0.37)]
    twig = [[path[2], (-0.13, 0.1), (-0.17, 0.18)], [path[3], (0.15, 0.15), (0.2, 0.22)]]
    line = lambda ps, r: tube([(x, top(x, z) + 0.006, z) for x, z in ps], r, seg=6, samples=5)
    it.add(J([line(path, [0.012, 0.03, 0.034, 0.03, 0.036, 0.026, 0.012])] + [line(t, [0.02, 0.014, 0.004]) for t in twig]), paint('#e8391a', 'glow', emit=1.0), 1.0)
    it.add(line(path[1:6], [0.006, 0.016, 0.014, 0.017, 0.006]), paint('#ffa040', 'glow', emit=1.3), 0.5)
    it.add(heap([(0.36, 0.03, 0.3), (-0.38, 0.03, 0.24), (0.2, 0.02, 0.41)], 0.045, 5, n=9), glass, 0.5)
    it.finish()


@recipe('nail_barrels')
def nail_barrels():
    it = Piece('nail_barrels', tris=2500)
    wood, black = paint(OAK, 'wood', dirt=0.3), iron()
    steel = paint('#83858d', 'metal', rough=0.42, wash=1.0)
    put(it, cask(0.2, 0.46, 0.06), (wood, black), (1.0, 0.8), at=(-0.22, 0, -0.1), rot=(0, 0.3, 0.0))
    put(it, cask(0.18, 0.36, 0.05, staves=12), (paint(OLD, 'wood', dirt=0.3), black), (1.0, 0.8), at=(0.21, 0, 0.14), rot=(0, 0.9, 0.0))
    rnd = random.Random(3)
    # one bristles with nails
    it.add(ball((-0.22, 0.4, -0.1), 0.17, sq=(1, 0.35, 1)), paint('#3c3d43', 'metal', rough=0.6), 0.4)
    nails = []
    for i in range(34):
        a, d = i * 2.4, 0.15 * ((i + 0.5) / 34) ** 0.5
        p = (-0.22 + math.cos(a) * d, 0.42 + 0.03 * (1 - d / 0.15), -0.1 + math.sin(a) * d)
        t, q = rnd.uniform(0, TAU), rnd.uniform(0.15, 1.3)
        e = add(p, mul((math.cos(t) * math.cos(q), math.sin(q), math.sin(t) * math.cos(q)), 0.12))
        nails += [limb(p, e, 0.004, 0.008, seg=5, rings=2), kit.aim(lathe([(0, -0.004), (0.017, -0.004), (0.017, 0.004), (0, 0.006)], seg=7), sub(e, p), e)]
    it.add(J(nails), steel, 2.2)
    # the other holds rivets
    it.add(ball((0.21, 0.3, 0.14), 0.155, sq=(1, 0.4, 1)), paint('#5a3a28', 'metal', rough=0.6), 0.4)
    it.add(J([ball((0.21 + p[0], 0.335 + 0.03 * (1 - math.hypot(p[0], p[2]) / 0.14) + rnd.uniform(0, 0.014), 0.14 + p[2]), 0.022, sq=(1, 0.75, 1), sub=1) for p in scatter(44, 0.14, 0.14, 4)]), paint('#b5683f', 'metal', rough=0.42, wash=1.0), 1.5)
    # the scoop on the rim
    sc = [sheet(lambda u, v: (math.sin((u - 0.5) * 3.2) * 0.055, -0.03 - 0.15 * v, -math.cos((u - 0.5) * 3.2) * 0.045), 10, 6, 0.008), tube([(0, -0.03, -0.02), (0, 0.05, 0.0), (0, 0.075, -0.03), (0, 0.04, -0.05)], 0.011, seg=7)]
    it.add(kit.transform(J(sc), rot=(0, 0.5 + math.pi, 0), at=(-0.115, 0.44, 0.115)), black, 0.8)
    # spilt
    it.add(J([limb((x, 0.012, z), add((x, 0.012, z), (math.cos(t) * 0.1, 0.002, math.sin(t) * 0.1)), 0.004, 0.009, seg=5, rings=2) for x, z, t in ((-0.2, 0.3, 0.5), (-0.33, 0.24, 2.2), (-0.1, 0.38, 1.2), (0.3, -0.2, 0.9), (0.02, 0.41, 0.1))]), steel, 0.8)
    it.finish()


# ---------------------------------------------------------------- E. flooded rooms and cisterns


WEED, SLIME = '#4c6a2e', '#3f5a34'


def ribbon(p, h, w, a=0.0, sway=0.04, turn=0.0, n=14, thick=0.006, curl=4.0):
    """A strap of weed from `p`, `h` tall (or hanging, when negative)."""
    c, s = math.cos(turn), math.sin(turn)
    return sheet(lambda u, v: (p[0] + (u - 0.5) * w * c * (1 - 0.8 * v ** 3) + sway * v * math.sin(v * curl + a), p[1] + h * v, p[2] + (u - 0.5) * w * s * (1 - 0.8 * v ** 3) + sway * v * math.cos(v * curl * 0.8 + a * 1.7)), 2, n, thick)


def frond(p, turn, L, w=0.09, rise=0.9, droop=1.6, teeth=9):
    """A fern's leaf arching out of `p`."""
    c, s = math.cos(turn), math.sin(turn)

    def at(u, v):
        a = rise - droop * v
        # (the arc, summed: up first, then over)
        r = L * v * (0.45 + 0.4 * v)
        y = L * (math.sin(rise) * v - 0.62 * droop * v * v * 0.6)
        k = w * math.sin(math.pi * min(1, 0.08 + 0.92 * v)) ** 0.7 * (0.5 + 0.5 * abs(((v * teeth) % 1) * 2 - 1))
        side = (u - 0.5) * k
        return (p[0] + c * r - s * side, p[1] + y - abs(u - 0.5) * k * 0.4, p[2] + s * r + c * side)
    return sheet(at, 2, teeth * 2, 0.004)


def ferns(it, p, n, L, seed=1, color='#5f7a35', detail=1.2):
    rnd = random.Random(seed)
    it.add(J([frond(p, i / n * TAU + rnd.uniform(-0.3, 0.3), L * rnd.uniform(0.7, 1.15), L * 0.28, rise=rnd.uniform(0.8, 1.35), droop=rnd.uniform(1.0, 1.7)) for i in range(n)]), paint(color, 'cloth', wash=0.8, vary=0.14), detail)


@recipe('sluice_wheel')
def sluice_wheel():
    it = Piece('sluice_wheel', tris=3000, turn=(0, 0, 0.35))
    rock, old = paint(STONE, 'stone', dirt=0.5), rust()
    for s in (-1, 1):
        y = 0
        for i, h in enumerate((0.24, 0.22, 0.24, 0.2)):
            it.add(stone((-0.13 + s * 0.28, y + h / 2, -0.29), (0.15 if i % 2 else 0.12, h - 0.008, 0.24), seed=i + 7 * s + 9, rough=0.012), rock, 0.5)
            y += h
    it.add(stone((-0.13, 0.96, -0.29), (0.72, 0.13, 0.28), seed=3, rough=0.014), rock, 0.8)
    it.add(stone((-0.13, 0.02, -0.2), (0.7, 0.06, 0.46), seed=4), rock, 0.5)
    # the gate, stuck a hand above its sill
    it.add(f.boards((-0.13, 0.5, -0.28), (0.44, 0.76, 0.045), 4, along='y', across='x', seed=5, uneven=0.012), paint('#4a5148', 'wood', wash=1.0, dirt=0.6), 0.9)
    it.add(J([box((-0.13, y, -0.25), (0.43, 0.05, 0.02), bevel=0.005) for y in (0.26, 0.7)] + [rod((-0.13, 0.7, -0.24), (-0.13, 1.1, -0.24), 0.02, seg=8), rod((-0.13, 1.02, -0.24), (-0.13, 1.06, -0.24), 0.045, seg=6)]), old, 0.6)
    it.add(box((-0.13, 0.08, -0.33), (0.42, 0.14, 0.03)), paint('#0e1312', 'cloth', wash=0), 0.2)
    # what gets under it
    it.add(J([ribbon((-0.3 + i * 0.055, 0.13 + 0.03 * (i % 3), -0.235), -0.11 - 0.02 * (i % 2), 0.05, i, 0.01, n=5) for i in range(7)]), paint(SLIME, 'gem', rough=0.2), 0.7)
    puddle(it, (-0.08, 0.055, -0.08), 0.17, '#24403a', sq=(1.2, 0.6), seed=3)
    puddle(it, (-0.05, 0.004, 0.16), 0.17, '#24403a', sq=(1.2, 0.9), seed=5)
    # the wheel on its post
    c = (0.26, 0.7, 0.1)
    it.add(J([lathe([(0, 0), (0.12, 0), (0.115, 0.04), (0.06, 0.06), (0.05, 0.1), (0.042, 0.56), (0.055, 0.6), (0.055, 0.76), (0.03, 0.8), (0, 0.8)], c=(c[0], 0, 0.02), seg=16)]), old, 0.9)
    w = J([hand_wheel(0.255, 0.021, 6, hub=0.05)] + [limb((math.cos(a) * 0.25, math.sin(a) * 0.25, 0.01), (math.cos(a) * 0.25, math.sin(a) * 0.25, 0.09), 0.014, 0.017, seg=7, rings=3) for a in (0.9, 0.9 + TAU / 2)])
    it.add(kit.transform(w, rot=(0, 0, 0.2), at=c), paint('#8a4a2c', 'metal', rough=0.7, metal=0.5, wash=1.0, vary=0.18), 1.7)
    it.add(tube([(0.26, 0.6, 0.02), (0.12, 0.64, -0.16), (-0.02, 0.98, -0.2), (-0.12, 1.07, -0.22)], 0.014, seg=6), old, 0.5)
    f.moss(it, [((-0.4, 1.03, -0.24), 0.07), ((0.12, 1.02, -0.3), 0.05), ((0.17, 0.05, 0.02), 0.05), ((-0.44, 0.3, -0.16), 0.05)])
    it.finish()


@recipe('broken_pipe')
def broken_pipe():
    it = Flow('broken_pipe', 'fall', (0.0, 0.3, 0.09), tris=2800, turn=(0, 0, 0.4), ghost_share=0.22)
    rock = paint(STONE, 'stone', dirt=0.5)
    # courses of wall round the mouth
    rows = [(0.0, 0.2, (-0.3, 0.02, 0.32)), (0.2, 0.2, (-0.38, 0.38)), (0.4, 0.2, (-0.4, 0.4)), (0.6, 0.2, (-0.37, 0.39)), (0.8, 0.17, (-0.22, 0.2))]
    out = []
    for y, h, xs in rows:
        for i, x in enumerate(xs):
            w = {3: 0.3, 2: 0.18}[len(xs)] if y < 0.75 else 0.42
            out.append(stone((x, y + h / 2, -0.33), (w, h - 0.01, 0.25), seed=int(y * 10) * 3 + i, rough=0.016, voxel=0.014))
    it.add(J(out), rock, 1.6)
    it.add(box((0, 0.5, -0.4), (0.62, 0.64, 0.1)), paint('#221f1d', 'stone'), 0.4)
    # the pipe, its lip bitten away
    y0, R = 0.55, 0.255
    pipe = lathe([(R - 0.05, -0.12), (R, -0.12), (R, 0.0), (R + 0.03, 0.01), (R + 0.03, 0.06), (R, 0.07), (R, 0.4), (R - 0.045, 0.4), (R - 0.045, 0.0)], rot=(math.pi / 2, 0, 0), seg=44)
    kit.transform(pipe, at=(0, y0, -0.3))
    for a, r in ((1.9, 0.09), (0.5, 0.07), (2.7, 0.05)):
        kit.cut(pipe, boulder((math.cos(a) * R, y0 + math.sin(a) * R, 0.12), r, seed=int(a * 10)))
    it.add(pipe, rust('#7a4c36'), 1.5)
    it.add(kit.transform(rod((0, -0.01, 0), (0, 0.01, 0), R - 0.03, seg=28), rot=(math.pi / 2, 0, 0), at=(0, y0, -0.28)), paint('#0c1110', 'cloth', wash=0), 0.4)
    # the water in it, and where it lands
    it.add(J([ball((0, y0 - R + 0.085, -0.08), 0.15, sq=(1.0, 0.12, 1.4))]), paint('#4f8a76', 'gem', rough=0.08), 0.4)
    stream(it, (0, y0 - R + 0.1, 0.09), 0.03, 0.088, '#3f7d68', '#a8d8c0')
    it.add(heap([(-0.26, 0.05, 0.12), (0.27, 0.05, 0.2), (0.2, 0.04, -0.06), (-0.2, 0.03, 0.34), (-0.36, 0.03, 0.3), (0.36, 0.03, 0.36), (0.08, 0.03, 0.4)], 0.075, 4, n=12), rock, 1.0)
    puddle(it, (0, 0.01, 0.16), 0.29, '#2a5a4c', sq=(1.15, 0.95), seed=2, detail=0.7)
    it.add(J([ring((0, 0.022, 0.09), r, 0.008, seg=26, rseg=5) for r in (0.12, 0.19)]), paint('#a8d0c0', 'gem', rough=0.2), 0.4)
    slime = [ribbon((math.sin(a) * (R - 0.02), y0 - math.cos(a) * (R - 0.02), 0.095), -h, 0.05, a * 5, 0.02, n=6) for a, h in ((-0.75, 0.18), (-0.5, 0.26), (0.55, 0.22), (0.85, 0.13), (-1.05, 0.1))]
    it.add(J(slime), paint(SLIME, 'gem', rough=0.25), 0.8)
    f.moss(it, [((-0.3, 0.97, -0.3), 0.08), ((0.33, 0.8, -0.24), 0.06), ((-0.02, y0 + R + 0.035, -0.22), 0.06), ((0.4, 0.2, -0.2), 0.05)])
    it.finish()


def netting(fn, nu, nv, r, skew=0.35, seg=4):
    """Knotted lines crossing over a surface fn(u, v)."""
    out = []
    for k in (-1, 1):
        for i in range(nu + 1):
            pts = [fn(min(1, max(0, i / nu + k * (j / nv - 0.5) * skew)), j / nv) for j in range(nv + 1)]
            out.append(tube(pts, r, seg=seg, samples=1))
    return J(out)


def boot(L=1.0):
    return kit.fuse([limb((0, 0.05, 0), (0, 0.06, 0.12), 0.05, 0.042), limb((0, 0.06, -0.01), (0.005, 0.2, -0.02), 0.052, 0.062), box((0, 0.012, 0.05), (0.095, 0.024, 0.22), bevel=0.01), ring((0.005, 0.24, -0.02), 0.055, 0.014, seg=18)], 0.008, 2)


@recipe('fishing_nets')
def fishing_nets():
    it = Piece('fishing_nets', tris=3800, turn=(0, 0, 0.3))
    wood = paint('#7a6a55', 'wood', wash=1.0, dirt=0.3)
    posts = []
    for x, lean in ((-0.8, -0.05), (0.8, 0.06)):
        posts += [limb((x, 0, 0.26), (x + lean * 0.2, 1.12, -0.03), 0.03, 0.024, seg=9), limb((x + 0.03, 0, -0.32), (x + lean * 0.2, 1.1, 0.04), 0.028, 0.022, seg=9)]
    posts.append(limb((-0.92, 1.0, 0), (0.92, 1.04, 0.0), 0.025, 0.021, seg=9))
    it.add(J(posts), wood, 1.0)
    it.add(J([coil((x - 0.05, 1.01, 0), (x + 0.05, 1.015, 0), 0.034, 3, 0.009) for x in (-0.8, 0.8)]), paint('#a8946a', 'cloth'), 0.5)
    top = lambda u: 1.03 + 0.02 * u - 0.1 * abs(math.sin(u * math.pi * 3)) * (0.7 + 0.5 * u)

    def fall(u, v):
        hem = 0.12 + 0.2 * math.sin(u * 2.3 + 0.4) ** 2
        return (-0.72 + 1.4 * u + 0.03 * math.sin(v * 5 + u * 8), top(u) + (hem - top(u)) * v, 0.03 + 0.24 * v ** 1.5 + 0.07 * math.sin(u * 17) * v)
    cord = paint('#9a8a64', 'cloth', wash=0.6)
    it.add(netting(fall, 19, 11, 0.0065, 0.42), cord, 1.7)
    it.add(J([tube([fall(i / 40, v) for i in range(41)], 0.011, seg=5, samples=1) for v in (0, 1)]), cord, 0.8)
    it.add(J([ball(fall((i + 0.5) / 11, 0.0), 0.036, sq=(1.1, 0.85, 0.85), sub=2) for i in range(11)]), paint('#b8703c', 'wood', wash=0.8), 0.9)
    it.add(J([ball(add(fall((i + 0.5) / 7, 1.0), (0, -0.01, 0)), 0.02, sub=1) for i in range(7)]), paint('#5a5c62', 'metal'), 0.4)
    # the day's catch
    b = kit.transform(boot(), rot=(0.9, 0.5, 0.5), scale=1.15, at=(0.26, 0.42, 0.2))
    it.add(b, paint('#4e3422', 'leather', wash=1.0), 0.9)
    # a basket, and a heap of net still wet
    m, top2 = mound((-0.42, 0, 0.18), 0.32, 0.22, 0.18, seed=5, rough=0.6)
    it.add(m, paint('#5f5a42', 'cloth', wash=1.0), 0.6)
    it.add(netting(lambda u, v: (lambda x, z: (x, top2(x, z) + 0.008, z))(-0.42 + (u - 0.5) * 0.58, 0.18 + (v - 0.5) * 0.38), 9, 8, 0.006, 0.5), cord, 0.8)
    it.add(J([ball((x, top2(x, z) + 0.02, z), 0.034, sub=2) for x, z in ((-0.5, 0.22), (-0.32, 0.26), (-0.4, 0.1))]), paint('#b8703c', 'wood', wash=0.8), 0.4)
    it.finish()


def barnacle(r=0.04):
    o = lathe([(r, 0), (r * 0.9, r * 0.35), (r * 0.55, r * 0.95), (r * 0.42, r * 0.95), (r * 0.3, r * 0.45), (0, r * 0.4)], seg=9)
    return kit.deform(o, lambda p: (p[0] * (1 + 0.12 * math.cos(math.atan2(p[2], p[0]) * 4.5)), p[1], p[2] * (1 + 0.12 * math.cos(math.atan2(p[2], p[0]) * 4.5))))


def crust(spots, seed=1):
    """Barnacles at [(point, outward, radius)]."""
    rnd = random.Random(seed)
    one = barnacle(1.0)
    out = [kit.aim(kit.transform(kit.copy(one), scale=(r, r * rnd.uniform(0.7, 1.3), r)), d, p) for p, d, r in spots]
    kit.delete(one)
    return J(out)


@recipe('barnacle_pillar')
def barnacle_pillar():
    it = Piece('barnacle_pillar', tris=3600)
    rock = paint('#6a7068', 'stone', wash=1.0)
    it.add(stone((0, 0.06, 0), (0.72, 0.12, 0.72), seed=2, rough=0.015), rock, 0.6)
    shaft = lathe([(0, 0.1), (0.27, 0.1), (0.29, 0.14), (0.27, 0.18), (0.225, 0.21), (0.215, 0.6), (0.205, 1.0), (0.24, 1.04), (0.25, 1.08), (0, 1.08)], seg=48)
    kit.subdiv(shaft, 1)
    kit.deform(shaft, lambda p: (lambda k: (p[0] * k, p[1], p[2] * k))(1 - (0.07 * max(0, math.cos(math.atan2(p[2], p[0]) * 12)) ** 2 if 0.22 < p[1] < 1.0 else 0)))
    it.add(kit.noise_displace(shaft, 0.012, 0.09, 3), rock, 1.2)
    cap = stone((0, 1.13, 0), (0.62, 0.12, 0.62), seed=5, rough=0.015)
    kit.cut(cap, boulder((0.32, 1.16, 0.3), 0.17, seed=3))
    it.add(cap, rock, 0.7)
    # the crust, thickest under the old waterline
    white = paint('#d6d2c2', 'bone', wash=1.0, edge=0.8)
    line = lambda a: 0.6 + 0.045 * math.sin(a * 3 + 1) + 0.03 * math.sin(a * 7)

    def skin(u, v):
        a = u * TAU
        y = 0.12 + (line(a) - 0.12) * v
        r = (0.29 if y < 0.17 else 0.235) + 0.03 * math.sin(math.pi * min(1, v * 1.1)) + 0.035 * lump((a * 2, y * 9, 0), 1, 2)
        r = r if v < 0.98 else 0.2
        return (math.cos(a) * r, y, math.sin(a) * r)
    it.add(sheet(skin, 72, 20, 0.0), paint('#a8a593', 'stone', wash=1.0, edge=0.9, scale=1.6), 1.1)
    rnd = random.Random(8)
    big, small = [], []
    for i in range(120):
        a, v = i * 2.4, rnd.uniform(0.02, 1.0) ** 0.8
        p = skin((a % TAU) / TAU, min(0.95, v))
        d = (math.cos(a), rnd.uniform(-0.1, 0.5), math.sin(a))
        (big if i % 3 == 0 else small).append((sub(p, mul((d[0], 0, d[2]), 0.006)), d, rnd.uniform(0.032, 0.052) if i % 3 == 0 else rnd.uniform(0.014, 0.024)))
    big += [((x, 0.115, z), (0, 1, 0), 0.04) for x, z in ((0.27, 0.25), (-0.28, 0.27), (0.29, -0.1), (-0.2, 0.31))]
    it.add(crust(big, 2), white, 2.0)
    it.add(crust(small, 3), white, 0.0)
    # weed hanging from above it
    weed = [ribbon((math.sin(a) * 0.235, 1.05, math.cos(a) * 0.235), -h, 0.05, a * 3, 0.03, turn=-a, n=8) for a, h in ((-0.9, 0.36), (-0.65, 0.5), (-0.4, 0.3), (0.25, 0.42), (0.5, 0.55), (0.75, 0.34), (1.5, 0.4), (2.4, 0.5), (3.3, 0.4), (4.4, 0.45))]
    it.add(J(weed), paint(WEED, 'cloth', wash=0.9), 1.3)
    it.finish()


def starfish(r=0.07):
    return kit.fuse([limb((0, 0, 0), (math.cos(a) * r, math.sin(a) * r, -0.12 * r), r * 0.27, r * 0.12, sq=0.6, seg=8, rings=4) for a in [i / 5 * TAU + 0.3 for i in range(5)]], r * 0.08, 1)


@recipe('drowned_statue')
def drowned_statue():
    it = Piece('drowned_statue', tris=3300, turn=(0, 0, 0.4))
    worn = paint('#7f8a80', 'stone', wash=0.8, edge=0.7, vary=0.12)
    it.add(stone((0, 0.07, 0), (0.64, 0.15, 0.6), seed=1, rough=0.02, bevel=0.04), paint('#5f665f', 'stone'), 0.6)
    y0 = 0.13

    def robe(u, v):
        a = u * TAU
        w = kit.curve([(0, 0.2), (0.3, 0.165), (0.65, 0.13), (0.85, 0.12), (1, 0.13)], v)
        k = 1 + (0.09 * (1 - v)) * math.sin(a * 6 + v * 3)
        return (math.cos(a) * w * k + 0.03 * math.sin(v * 2.5), y0 + 0.56 * v, math.sin(a) * w * k * 0.85)
    body = [sheet(robe, 60, 18, 0.03), limb((0.01, y0, 0), (0.02, y0 + 0.5, 0), 0.13, 0.1), limb((0.02, y0 + 0.5, 0), (0.0, y0 + 0.68, 0.0), 0.115, 0.13, sq=0.72), limb((0, y0 + 0.72, 0), (-0.01, y0 + 0.84, 0.03), 0.055, 0.05), ball((-0.015, y0 + 0.92, 0.045), 0.088, sq=(0.86, 1.12, 0.95))]
    # one arm lifted to nothing: worn off at the wrist; the other gone at the elbow
    body += [ball((s * 0.135, y0 + 0.69, 0), 0.066) for s in (-1, 1)]
    body += [limb((-0.14, y0 + 0.69, 0), (-0.27, y0 + 0.76, 0.1), 0.055, 0.046), limb((-0.27, y0 + 0.76, 0.1), (-0.3, y0 + 0.93, 0.19), 0.045, 0.026), limb((0.14, y0 + 0.69, 0), (0.19, y0 + 0.55, 0.03), 0.056, 0.04)]
    body += [tube([(0.12, y0 + 0.7, 0.1), (0.03, y0 + 0.55, 0.13), (-0.1, y0 + 0.42, 0.13), (-0.17, y0 + 0.28, 0.08)], [0.03, 0.036, 0.034, 0.02], seg=8)]
    o = kit.fuse(body, 0.013, 5)
    kit.noise_displace(o, 0.022, 0.12, 4)
    kit.noise_displace(o, 0.007, 0.035, 9)
    for k in (-1, 1):
        kit.inflate(o, (-0.015 + k * 0.034, y0 + 0.935, 0.125), 0.03, -0.012)
    f.tilt([o], (0.0, 0.0, -0.07), pivot=(0, 0.13, 0))
    it.add(o, worn, 2.0)
    it.add(kit.transform(starfish(0.085), rot=(-0.75, 0.5, 0.0), at=(0.2, y0 + 0.75, 0.05)), paint('#c4602c', 'leather', wash=0.9), 0.9)
    it.add(kit.transform(starfish(0.05), rot=(-math.pi / 2, 0, 0), at=(-0.22, 0.158, 0.2)), paint('#b08a3c', 'leather', wash=0.9), 0.5)
    white = paint('#d6d2c2', 'bone', wash=1.0, edge=0.8)
    rnd = random.Random(5)
    spots = [((math.cos(a) * 0.31, rnd.uniform(0.02, 0.13), math.sin(a) * 0.29), (math.cos(a), 0.2, math.sin(a)), rnd.uniform(0.018, 0.034)) for a in [i * 0.42 + 0.3 for i in range(15)]]
    spots += [((0.1 + rnd.uniform(-0.05, 0.05), 0.24 + 0.05 * i, 0.165 - 0.012 * i), (0.4, 0.2, 1), rnd.uniform(0.014, 0.026)) for i in range(6)]
    it.add(crust(spots, 4), white, 0.9)
    weed = [ribbon((-0.27 + 0.02 * i, y0 + 0.8, 0.1 + 0.012 * i), -h, 0.035, i * 2, 0.03, n=8) for i, h in enumerate((0.34, 0.46, 0.28))] + [ribbon((x, 0.1, z), h, 0.05, x * 20, 0.06, n=8) for x, z, h in ((-0.3, 0.1, 0.28), (-0.27, -0.2, 0.36), (0.3, -0.12, 0.25))]
    it.add(J(weed), paint(WEED, 'cloth', wash=0.9), 0.9)
    it.finish()


def coral(p, d, L, r, depth, rnd, out):
    """Branching coral: each arm forks and thins."""
    q = add(p, mul(kit.norm(d), L))
    m = add(lerp(p, q, 0.5), (rnd.uniform(-1, 1) * L * 0.12, 0, rnd.uniform(-1, 1) * L * 0.12))
    out.append(tube([p, m, q], [r, r * 0.86, r * 0.78], seg=7, samples=2))
    if depth == 0:
        out.append(ball(q, r * 0.85, sub=1))
        return
    for _ in range(3 if depth > 2 else 2):
        e = (d[0] + rnd.uniform(-0.85, 0.85), d[1] + rnd.uniform(-0.1, 0.5), d[2] + rnd.uniform(-0.7, 0.7))
        coral(q, kit.norm(e), L * rnd.uniform(0.62, 0.85), r * 0.74, depth - 1, rnd, out)


@recipe('coral_growth')
def coral_growth():
    it = Piece('coral_growth', tris=3225, turn=(0, 0, 0.45))
    wood = paint('#4a4438', 'wood', wash=1.0, dirt=0.4)
    chair = [beam((sx * 0.19, 0, 0.17), (sx * 0.19, 0.3, 0.17), 0.045) for sx in (-1, 1)] + [beam((sx * 0.19, 0, -0.17), (sx * 0.19, 0.74, -0.22), 0.045) for sx in (-1, 1)]
    chair += [box((0, 0.3, 0), (0.45, 0.04, 0.42), bevel=0.01), box((0, 0.7, -0.215), (0.42, 0.08, 0.03), bevel=0.01), box((0, 0.55, -0.2), (0.4, 0.05, 0.025), bevel=0.008), box((0, 0.14, 0.17), (0.36, 0.035, 0.025)), box((0.19, 0.14, 0), (0.025, 0.035, 0.34))]
    f.tilt(chair, (0.0, 0.25, -0.09), at=(0.02, 0.012, 0.02))
    it.add(J(chair), wood, 1.0)
    rnd = random.Random(11)
    red = []
    coral((-0.05, 0.3, 0.0), (-0.1, 1, 0.1), 0.2, 0.05, 4, rnd, red)
    coral((0.14, 0.02, 0.24), (0.25, 1, 0.3), 0.13, 0.036, 3, rnd, red)
    coral((0.13, 0.3, 0.06), (0.5, 1, 0.5), 0.14, 0.036, 3, rnd, red)
    red.append(kit.noise_displace(ball((-0.05, 0.32, 0), 0.13, sq=(1.1, 0.35, 1)), 0.03, 0.05, 2))
    it.add(J(red), paint('#b8352a', 'bone', wash=0.9, edge=0.7, vary=0.1), 1.9)
    white = []
    coral((0.15, 0.66, -0.2), (0.5, 1, 0.1), 0.1, 0.032, 3, rnd, white)
    coral((-0.26, 0.02, 0.18), (-0.4, 1, 0.35), 0.11, 0.034, 3, rnd, white)
    it.add(J(white), paint('#dcd2bc', 'bone', wash=0.9, edge=0.7), 1.3)
    # a brain coral and tube sponges at its feet, sand under all
    brain = ball((0.27, 0.05, -0.22), 0.13, sq=(1, 0.8, 1), sub=4)
    kit.noise_displace(brain, 0.035, 0.03, 3)
    it.add(brain, paint('#c98a4a', 'bone', wash=1.0), 0.6)
    it.add(J([lathe([(0, 0), (r * 0.7, 0), (r, h), (r * 0.7, h), (r * 0.5, h * 0.6), (0, h * 0.6)], c=(x, 0.0, z), seg=12) for x, z, r, h in ((-0.33, -0.12, 0.04, 0.24), (-0.38, -0.2, 0.032, 0.16), (-0.27, -0.24, 0.036, 0.19))]), paint('#8a5a94', 'skin', wash=0.9), 0.8)
    m, _ = mound((0, -0.005, 0), 0.42, 0.4, 0.05, seed=3)
    it.add(m, paint(SAND, 'stone', wash=0.6), 0.6)
    it.finish()


@recipe('anchor')
def anchor():
    it = Piece('anchor', tris=3300, turn=(0, 0, 0.35))
    old = rust('#6f4a3a')
    k0 = len(it.parts)
    H = 1.12
    shank = beam((0, 0.1, 0), (0, H - 0.06, 0), 0.085, 0.07, bevel=0.016)
    arms = tube([(math.sin(a) * 0.4, 0.47 - math.cos(a) * 0.4, 0) for a in [i / 14 * 2.3 - 1.15 for i in range(15)]], [0.02 + 0.034 * math.sin(math.pi * i / 14) for i in range(15)], seg=10, samples=1)
    flukes = [kit.transform(plate([(0, 0.16), (0.09, 0.02), (0.05, -0.08), (-0.05, -0.08), (-0.09, 0.02)], 0.026, bevel=0.006), rot=(0, 0, 0), at=(0, 0, 0)) for _ in (0, 1)]
    for s, o in zip((-1, 1), flukes):
        a = 1.02 * s
        # square to the arm, facing the shank
        kit.transform(o, rot=(0, math.pi / 2, 0))
        kit.transform(o, rot=(0, 0, a - s * 0.0 - s * 0.55), at=(math.sin(a) * 0.385, 0.47 - math.cos(a) * 0.385 + 0.03, 0))
    it.add(kit.noise_displace(J([shank, arms, ball((0, 0.09, 0), 0.075, sq=(1, 0.9, 0.8))] + flukes), 0.008, 0.04, 3), old, 2.0)
    it.add(J([beam((-0.36, H - 0.16, 0), (0.36, H - 0.13, 0), 0.075, 0.07)]), paint('#5f584a', 'wood', wash=1.0), 0.8)
    it.add(J([box((x, H - 0.145, 0), (0.03, 0.09, 0.085), bevel=0.006) for x in (-0.24, -0.08, 0.08, 0.24)]), old, 0.4)
    it.add(ring((0, H + 0.03, 0), 0.075, 0.016, rot=(math.pi / 2, 0, 0.0), seg=26), old, 0.6)
    f.tilt([p[0] for p in it.parts[k0:]], (-0.26, 0.1, 0.16), at=(0.06, 0.03, -0.06))
    # its chain, coiled at the foot
    pts = []
    for i in range(34):
        a = i * 0.42
        r = 0.36 - 0.0045 * i
        pts.append((-0.04 + math.cos(a) * r, 0.03 + 0.0032 * i, 0.08 + math.sin(a) * r * 0.86))
    pts = [(-0.42, 0.025, 0.38)] + pts
    it.add(chain(pts, 0.115, 0.075, 0.0155), old, 2.0)
    it.add(crust([((0.05 + 0.02 * i, 0.32 + 0.09 * (i % 3), 0.04), (0.2, 0.1, 1), 0.02) for i in range(4)], 3), paint('#d6d2c2', 'bone', wash=1.0), 0.0)
    it.add(J([ribbon((-0.12 + 0.05 * i, 0.93, -0.18), -0.3 - 0.07 * (i % 2), 0.04, i * 2, 0.03, n=7) for i in range(3)]), paint(WEED, 'cloth', wash=0.9), 0.7)
    it.finish()


@recipe('ship_figurehead')
def ship_figurehead():
    it = Piece('ship_figurehead', tris=4200, turn=(0, 0, 0.55))
    wood = paint('#5f4a36', 'wood', wash=1.0)
    skin, blue, gold = paint('#d2b08e', 'wood', wash=0.8, grain=0.4), paint('#2f6590', 'wood', wash=1.0, vary=0.14), paint('#c0953f', 'wood', wash=1.0, vary=0.12)
    flake = lambda o, w, seed: veined(o, 0.055, 0.3, seed, patches=True)
    # the stem she was carved on, sawn off below and snapped above, stubs of planking at its sides
    stem = tube([(0, 0.0, 0.0), (0, 0.2, -0.12), (0, 0.55, -0.23), (0, 1.0, -0.33)], [0.105, 0.1, 0.09, 0.075], seg=4, samples=6)
    it.add(kit.noise_displace(kit.bevel(kit.shade_flat(stem), 0.015, 2), 0.01, 0.06, 2), wood, 1.0)
    it.add(J(splinters((0, 1.0, -0.33), (0, 1, -0.2), 0.065, 0.14, 9, 4)), paint('#a07c50', 'wood', wash=0.8), 0.6)
    it.add(J([kit.transform(box((0, 0, 0), (0.26 - 0.05 * (i % 2), 0.1, 0.03), bevel=0.006), rot=(0, s * 0.95, s * 0.12), at=(s * 0.14, 0.2 + 0.115 * i, -0.27 - 0.045 * i)) for s in (-1, 1) for i in range(4)]), wood, 1.0)
    k0 = len(it.parts)

    def gown(u, v):
        """From a point on the stem, over the hips, to the waist; its folds sweep back."""
        a = u * TAU
        w = kit.curve([(0, 0.02), (0.15, 0.055), (0.4, 0.1), (0.7, 0.138), (0.85, 0.118), (1, 0.09)], v)
        cy, cz = 0.02 + 0.58 * v, 0.02 + 0.03 * math.sin(v * 3) + 0.07 * v
        k = 1 + 0.13 * (1 - v) ** 0.7 * math.sin(a * 7 + v * 7)
        return (math.cos(a) * w * k, cy - 0.05 * math.sin(a) * (1 - v), cz + math.sin(a) * w * k * 0.85)
    it.add(flake(J([sheet(gown, 96, 30, 0.0), limb((0, 0.2, 0.0), (0, 0.55, 0.08), 0.06, 0.08)]), 0.05, 3), [blue, wood], 1.3)
    bust = [limb((0, 0.58, 0.09), (0, 0.76, 0.12), 0.09, 0.118, sq=0.78)] + [ball((s * 0.055, 0.74, 0.19), 0.058) for s in (-1, 1)]
    it.add(flake(kit.fuse(bust, 0.0085, 2), 0.045, 5), [blue, wood], 0.9)
    it.add(J([ring((0, 0.595, 0.095), 0.1, 0.02, sq=0.86, rot=(0.15, 0, 0), seg=28)] + [tube([(s * 0.03, 0.3, 0.11), (s * 0.15, 0.2, 0.08), (s * 0.23, 0.27, 0.03), (s * 0.2, 0.36, 0.03), (s * 0.14, 0.33, 0.06), (s * 0.165, 0.285, 0.07)], [0.012, 0.034, 0.036, 0.03, 0.022, 0.012], seg=9) for s in (-1, 1)] + [tube([(s * 0.02, 0.2, 0.08), (s * 0.1, 0.1, 0.05), (s * 0.17, 0.12, -0.02), (s * 0.13, 0.19, -0.02)], [0.012, 0.028, 0.026, 0.01], seg=8) for s in (-1, 1)]), gold, 1.1)
    # arms swept back along the hull
    flesh = [limb((-0.12, 0.815, 0.1), (0.12, 0.815, 0.1), 0.048, 0.048), limb((0, 0.82, 0.11), (0, 0.93, 0.145), 0.052, 0.046)]
    for s in (-1, 1):
        flesh += [ball((s * 0.135, 0.81, 0.1), 0.054), limb((s * 0.14, 0.805, 0.09), (s * 0.235, 0.64, -0.02), 0.046, 0.036), limb((s * 0.235, 0.64, -0.02), (s * 0.19, 0.47, -0.16), 0.035, 0.024), ball((s * 0.18, 0.44, -0.18), 0.03, sq=(0.8, 1.4, 1))]
    it.add(flake(kit.fuse(flesh, 0.0085, 2), 0.035, 7), [skin, wood], 1.3)
    c = (0, 1.015, 0.17)
    it.add(kit.transform(visage(closed=False), rot=(-0.12, 0, 0), scale=0.1, at=c), skin, 1.5)
    eye = lambda x, y, z: add(c, kit.F(kit.rot_f((-0.12, 0, 0)) @ (kit.V((x, y, z)) * 0.1)))
    it.add(J([ball(eye(s * 0.3, 0.06, 0.6), 0.0125, sq=(1.05, 0.75, 0.75), sub=2) for s in (-1, 1)]), paint('#2468b8', 'gem', rough=0.2, wash=0, edge=0), 0.6)
    it.add(J([limb(eye(-0.13, -0.5, 0.66), eye(0.13, -0.5, 0.66), 0.0055, 0.0055, seg=6)]), paint('#a83a30', 'paint', wash=0.3), 0.0)
    # hair streaming back from a circlet
    hair = [ball(add(c, (0, 0.035, -0.022)), 0.094, sq=(0.96, 0.92, 0.98))]
    for s in (-1, 1):
        for x, y, r, L in ((0.075, 0.03, 0.032, 1.0), (0.085, -0.02, 0.03, 0.85), (0.05, 0.07, 0.034, 1.1), (0.06, -0.06, 0.028, 0.75)):
            p = add(c, (s * x, y, -0.02))
            hair.append(tube([p, add(p, (s * 0.035, -0.02, -0.1 * L)), add(p, (s * 0.02, -0.08, -0.2 * L)), add(p, (s * 0.06, -0.12, -0.3 * L)), add(p, (s * 0.05, -0.2, -0.36 * L))], [r, r * 1.15, r, r * 0.8, r * 0.1], seg=8))
    cap = kit.fuse(hair[:1], 0.0085, 0)
    kit.cut(cap, kit.transform(ball((0, 0, 0), 1, sq=(0.7, 0.62, 0.8)), scale=0.1, at=add(c, (0, -0.012, 0.045))))
    hair = J([cap] + hair[1:])
    it.add(kit.noise_displace(hair, 0.007, 0.03, 4), gold, 1.5)
    it.add(J([ring(add(c, (0, 0.045, 0.0)), 0.083, 0.011, rot=(-0.3, 0, 0), seg=26, flat=1.6), ball(add(c, (0, 0.072, 0.082)), 0.017, sub=2)]), paint('#e0d6bc', 'bone', wash=0.6), 0.6)
    f.tilt([p[0] for p in it.parts[k0:]], (0, 0, 0), at=(0, 0.0, 0.01))
    f.tilt([p[0] for p in it.parts], (-0.03, 0.0, 0.07), at=(0, 0.06, -0.02))
    it.add(J([beam((-0.34, 0.035, 0.12), (0.36, 0.035, 0.15), 0.1, 0.07), beam((-0.3, 0.035, -0.2), (0.3, 0.035, -0.22), 0.1, 0.07)]), wood, 0.7)
    it.finish()


@recipe('water_clock')
def water_clock():
    it = Piece('water_clock', tris=4200, turn=(0, 0, 0.35))
    bronze, dark = paint('#a8762f', 'metal', rough=0.36, wash=1.0, vary=0.1), paint('#5a4326', 'metal', rough=0.5, wash=1.0)
    water = paint('#3f8a8c', 'gem', rough=0.06)
    it.add(lathe([(0, 0), (0.42, 0), (0.44, 0.03), (0.4, 0.06), (0.38, 0.12), (0.41, 0.16), (0.38, 0.165), (0.35, 0.1), (0, 0.09)], seg=44), paint('#5a6660', 'stone', wash=1.0), 1.0)
    it.add(rod((0, 0.13, 0), (0, 0.137, 0), 0.36, seg=36), water, 0.5)
    # the post winds up the middle; each bowl hangs on an arm of its own
    it.add(J([lathe([(0, 0.1), (0.075, 0.12), (0.05, 0.18), (0.034, 0.3), (0.03, 0.9), (0.055, 0.94), (0.03, 0.98), (0.03, 1.02), (0, 1.03)], c=(0, 0, -0.12), seg=18)]), dark, 0.8)
    bowls = ((-0.17, 0.86, 0.02, 0.13), (0.17, 0.62, 0.05, 0.145), (-0.15, 0.36, 0.08, 0.16))
    prof = lambda r: [(0, -r * 0.62), (r * 0.5, -r * 0.52), (r * 0.88, -r * 0.2), (r, r * 0.1), (r * 1.04, r * 0.12), (r * 0.93, r * 0.12), (r * 0.8, -r * 0.15), (0, -r * 0.4)]
    for i, (x, y, z, r) in enumerate(bowls):
        s = 1 if x > 0 else -1
        m = f'bowl{i + 1}'
        it.pivot(m, (x, y, z))
        o = lathe(prof(r), seg=30)
        kit.deform(o, lambda p: (p[0] - s * 0.045 * kit.smoothstep(0.7 * r, r * 1.05, -s * p[0]) * kit.smoothstep(-r * 0.2, r * 0.12, p[1]) * kit.smoothstep(r * 0.4, 0, abs(p[2])), p[1], p[2]))
        rest = 0.16 * s
        put(it, (o, rod((0, r * 0.0, 0), (0, r * 0.05, 0), r * 0.9, seg=26)), (bronze, water), (1.0, 0.4), at=(x, y, z), rot=(0, 0, rest), move=m)
        it.add(J([rod((x, y, z - r - 0.03), (x, y, z - r + 0.012), 0.014, seg=8), rod((x, y, z + r - 0.012), (x, y, z + r + 0.03), 0.014, seg=8)]), dark, 0.3, move=m)
        it.add(J([ring((x, y, z), r + 0.028, 0.012, seg=30, flat=1.5), tube([(0, y - 0.05, -0.12), (x * 0.3, y - 0.03, z - r * 0.9), (x, y, z - r - 0.028)], 0.014, seg=7)]), dark, 0.9)
    # a spout above, and the threads of water between
    it.add(tube([(0, 0.98, -0.12), (-0.06, 1.06, -0.08), (-0.15, 1.08, 0.0), (-0.18, 1.03, 0.02)], [0.03, 0.028, 0.024, 0.028], seg=10), bronze, 0.7)
    falls = [((-0.18, 1.02, 0.02), 0.88), ((-0.02, 0.86, 0.03), 0.65), ((0.0, 0.62, 0.06), 0.4), ((0.03, 0.36, 0.08), 0.14)]
    for (x, y, z), low in falls:
        d = 0.05 if x > -0.1 else 0
        d = d * (1 if x < 0.0 or x == -0.02 else -1)
        it.ghost(tube([(x - d * 0.6, y, z), (x, y - 0.03, z), (x + d * 0.5, (y + low) / 2, z), (x + d * 0.6, low, z)], [0.012, 0.012, 0.01, 0.013], seg=7), '#6ab0b0', top='#d0ecec', alpha=0.75, rough=0.05)
    # its dial of twelve marks, a drowned hand
    c = (0.02, 0.98, -0.2)
    it.add(kit.transform(J([ring((0, 0, 0), 0.15, 0.014, seg=34, flat=1.4)] + [box((math.cos(a) * 0.125, 0.0, math.sin(a) * 0.125), (0.03, 0.012, 0.01), rot=(0, -a, 0)) for a in [i / 12 * TAU for i in range(12)]]), rot=(math.pi / 2, 0, 0), at=c), bronze, 1.0)
    it.add(limb(add(c, (0, 0, 0.01)), add(c, (0.07, 0.07, 0.01)), 0.012, 0.004, seg=6), dark, 0.3)
    it.finish()


@recipe('moss_fountain')
def moss_fountain():
    it = Piece('moss_fountain', tris=4000, turn=(0, 0, 0.4))
    rock = paint('#8f8a78', 'stone', wash=1.0, dirt=0.3)
    basin = lathe([(0, 0), (0.44, 0), (0.45, 0.04), (0.4, 0.07), (0.41, 0.2), (0.455, 0.23), (0.455, 0.28), (0.39, 0.28), (0.35, 0.14), (0, 0.13)], seg=8)
    kit.remesh(kit.bevel(kit.shade_flat(basin), 0.012, 2), 0.014, 1)
    kit.noise_displace(basin, 0.012, 0.09, 3)
    # a side fallen out
    kit.cut(basin, boulder((0.3, 0.27, 0.3), 0.16, sq=(1.1, 1.1, 1), seed=4, n=18))
    it.add(basin, rock, 1.6)
    it.add(J([tube([(0.13, 0.29, 0.39), (0.1, 0.2, 0.4), (0.15, 0.1, 0.39), (0.11, 0.02, 0.44)], 0.007, seg=5), tube([(-0.42, 0.29, 0.08), (-0.4, 0.18, 0.12), (-0.41, 0.09, 0.06)], 0.007, seg=5)]), paint('#1a1714', 'cloth', wash=0), 0.0)
    m, _ = mound((0, 0.12, 0), 0.36, 0.36, 0.09, seed=2)
    it.add(m, paint('#3f3626', 'stone'), 0.6)
    ped = lathe([(0, 0.1), (0.13, 0.12), (0.09, 0.2), (0.06, 0.3), (0.075, 0.4), (0.05, 0.5), (0.13, 0.54), (0.21, 0.6), (0.215, 0.63), (0.17, 0.63), (0.1, 0.58), (0, 0.57)], seg=28)
    it.add(kit.noise_displace(kit.subdiv(ped, 1), 0.012, 0.06, 5), rock, 1.2)
    # the fish stands on its chin, tail in the air, a dry pipe in its mouth
    spine = [(0, 0.69, 0.13), (0, 0.7, 0.04), (0, 0.76, -0.06), (0, 0.88, -0.09), (0, 0.99, -0.03), (0, 1.07, 0.04)]
    body = [tube(spine, [0.085, 0.112, 0.115, 0.085, 0.052, 0.034], seg=18, samples=6, sq=1.15)]
    body += [ring((0, 0.68, 0.195), 0.05, 0.024, rot=(math.pi / 2 - 0.15, 0, 0), seg=22), ball((0, 0.7, 0.13), 0.095)]
    for s in (-1, 1):
        body += [sheet(lambda u, v: (s * (0.02 + 0.2 * v * (0.75 + 0.25 * math.cos(u * 4 - 2))), 1.05 + 0.17 * v + 0.07 * u - 0.05 * v * v, 0.03 + 0.12 * (u - 0.3) * v), 8, 8, 0.024)]  # the tail's two lobes
        body += [sheet(lambda u, v: (s * (0.09 + 0.15 * v), 0.74 - 0.07 * v + 0.07 * (u - 0.5) * (1 + v), 0.03 - 0.1 * v + 0.04 * (u - 0.5)), 6, 6, 0.02), ball((s * 0.075, 0.755, 0.15), 0.03)]
    body += [sheet(lambda u, v: (lambda p: (0, p[1] + (0.02 + 0.07 * v * math.sin(0.4 + u * 2.4)) * (0.3 + 0.9 * u), p[2] - 0.1 - 0.06 * v * (1 - u)))(kit.on_path(spine[1:5], u)), 12, 5, 0.018)]
    fish = kit.fuse(body, 0.0085, 1)
    kit.inflate(fish, (0, 0.68, 0.215), 0.045, -0.05)
    for s in (-1, 1):
        kit.crease(fish, (s * 0.05, 0.8, 0.08), (s * 0.115, 0.7, 0.06), 0.016, 0.014)
        for t in (0.35, 0.47, 0.59, 0.7):
            p = kit.on_path(spine, t)
            kit.crease(fish, add(p, (s * 0.115, -0.03, 0.05)), add(p, (s * 0.09, 0.06, -0.03)), 0.013, 0.01)
    it.add(fish, paint(PALE, 'stone', wash=1.0), 1.6)
    ferns(it, (-0.2, 0.17, 0.17), 9, 0.34, 2)
    ferns(it, (0.23, 0.17, 0.16), 8, 0.36, 5, '#71863c')
    ferns(it, (0.12, 0.17, -0.24), 7, 0.36, 8)
    ferns(it, (-0.06, 0.6, 0.1), 5, 0.16, 9, '#71863c', 0.6)
    f.moss(it, [((-0.4, 0.28, -0.12), 0.07), ((-0.1, 0.28, 0.41), 0.06), ((0.42, 0.05, -0.05), 0.06), ((0.1, 0.64, -0.12), 0.05)])
    it.add(heap([(0.38, 0.04, 0.34), (0.28, 0.03, 0.42), (0.43, 0.03, 0.22)], 0.05, 6, n=11), rock, 0.7)
    it.finish()


@recipe('gargoyle_fountain')
def gargoyle_fountain():
    it = Flow('gargoyle_fountain', 'fall', (0, 0.4, 0.17), tris=3900, turn=(0, 0, 0.4), ghost_share=0.12)
    rock, grim = paint(STONE, 'stone', wash=0.95, dirt=0.4), paint('#5f635f', 'stone', wash=1.0, edge=0.8)
    it.add(stone((0, 0.52, -0.39), (0.72, 1.02, 0.14), seed=2, rough=0.014), rock, 0.9)
    it.add(stone((0, 1.06, -0.37), (0.84, 0.1, 0.2), seed=3), rock, 0.6)
    it.add(J([stone((s * 0.36, 0.5, -0.33), (0.1, 1.0, 0.1), seed=5 + s) for s in (-1, 1)]), rock, 0.7)
    it.add(J([stone((0, 0.54, -0.2), (0.34, 0.1, 0.28), seed=8), stone((0, 0.44, -0.24), (0.22, 0.12, 0.2), seed=9)]), rock, 0.7)
    # the half-round basin
    b = lathe([(0, 0), (0.4, 0), (0.42, 0.05), (0.38, 0.08), (0.4, 0.2), (0.44, 0.23), (0.44, 0.28), (0.37, 0.28), (0.34, 0.12), (0, 0.1)], seg=52)
    kit.transform(b, scale=(1, 1, 1.12), at=(0, 0, -0.05))
    kit.cut(b, box((0, 0.2, -0.65), (1.2, 0.8, 0.6)))
    it.add(kit.noise_displace(kit.subdiv(b, 1), 0.008, 0.08, 4), rock, 1.1)
    w = lathe([(0, 0.0), (0.37, 0.0), (0.37, 0.01), (0, 0.01)], seg=40)
    kit.transform(w, scale=(1, 1, 1.12), at=(0, 0.2, -0.05))
    kit.cut(w, box((0, 0.2, -0.65), (1.2, 0.8, 0.6)))
    it.add(w, paint('#2a5a54', 'gem', rough=0.06), 0.5)
    it.add(J([ring((0, 0.212, 0.17), r, 0.006, seg=22, rseg=5) for r in (0.06, 0.11)]), paint('#a8d0c8', 'gem', rough=0.2), 0.3)
    # the gargoyle
    y = 0.59
    g = [ball((0, y + 0.13, -0.24), 0.11, sq=(1, 1.1, 1)), limb((0, y + 0.15, -0.22), (0, y + 0.27, -0.08), 0.105, 0.085), limb((0, y + 0.27, -0.08), (0, y + 0.3, 0.02), 0.06, 0.055), ball((0, y + 0.31, 0.05), 0.072, sq=(1, 0.88, 1))]
    g += [limb((0, y + 0.31, 0.08), (0, y + 0.285, 0.165), 0.045, 0.036), limb((0, y + 0.255, 0.07), (0, y + 0.215, 0.14), 0.032, 0.024)]
    for s in (-1, 1):
        g += [limb((s * 0.09, y + 0.13, -0.24), (s * 0.15, y + 0.17, -0.1), 0.065, 0.05), limb((s * 0.15, y + 0.17, -0.1), (s * 0.12, y + 0.03, -0.13), 0.042, 0.032), limb((s * 0.12, y + 0.025, -0.14), (s * 0.13, y + 0.02, -0.04), 0.03, 0.026)]
        g += [limb((s * 0.09, y + 0.25, -0.1), (s * 0.085, y + 0.12, -0.03), 0.042, 0.032), limb((s * 0.085, y + 0.12, -0.03), (s * 0.06, y + 0.015, 0.0), 0.03, 0.03)]
        g += [limb((s * 0.055, y + 0.34, 0.04), (s * 0.15, y + 0.4, -0.01), 0.026, 0.006, sq=0.5), limb((s * 0.035, y + 0.345, 0.1), (s * 0.06, y + 0.35, 0.1), 0.017, 0.012)]
        g += [tube([(s * 0.03, y + 0.36, 0.03), (s * 0.05, y + 0.44, 0.0), (s * 0.045, y + 0.5, -0.06)], [0.022, 0.017, 0.004], seg=8)]
        g += [tube([(s * (0.045 + 0.022 * i), y + 0.02, 0.02 - 0.012 * i), (s * (0.045 + 0.022 * i), y + 0.0, 0.055 - 0.012 * i)], [0.013, 0.006], seg=6) for i in range(3)]
    g = kit.fuse(g, 0.007, 1)
    for s in (-1, 1):
        kit.inflate(g, (s * 0.032, y + 0.325, 0.118), 0.018, -0.012)
    it.add(g, grim, 2.0)
    wings = []
    for s in (-1, 1):
        top = (s * 0.17, y + 0.44, -0.24)
        ribs = [(s * 0.33, y + 0.34, -0.25), (s * 0.31, y + 0.16, -0.23), (s * 0.2, y + 0.06, -0.24)]
        root = (s * 0.07, y + 0.2, -0.25)
        wings += [tube([root, add(lerp(root, top, 0.6), (0, 0.02, 0)), top], [0.022, 0.019, 0.015], seg=7)] + [tube([top, add(lerp(top, r, 0.5), (s * 0.02, 0.0, 0.01)), r], [0.013, 0.01, 0.003], seg=6) for r in ribs]
        fan = [ribs[0], ribs[1], ribs[2], root]
        wings.append(sheet(lambda u, v: (lambda e: add(lerp(top, e, v), (0, 0.04 * v * math.sin(math.pi * ((u * 3) % 1)), -0.004)))(kit.on_path(fan, u)), 18, 6, 0.01))
    it.add(J(wings), grim, 1.5)
    stream(it, (0, y + 0.245, 0.17), 0.2, 0.022, '#5a9a90', '#d0ece4', twist=9, alpha=(0.8, 0.75))
    it.add(J([ribbon((x, 0.27, z), -h, 0.05, x * 30, 0.012, n=5) for x, z, h in ((0.2, 0.36, 0.14), (0.15, 0.385, 0.2), (-0.28, 0.305, 0.16))]), paint(SLIME, 'gem', rough=0.25), 0.5)
    f.moss(it, [((-0.3, 1.11, -0.32), 0.06), ((-0.3, 0.29, 0.22), 0.05), ((0.36, 0.05, 0.15), 0.06), ((0.14, 0.59, -0.1), 0.03)])
    it.finish()


@recipe('bathing_pool')
def bathing_pool():
    it = Piece('bathing_pool', tris=3400, turn=(0, 0, 0.4), ghost_share=0.06)
    it.VIEW = (0.0, -1.0, 0.85)
    rock, tile, sea = paint(PALE, 'stone', wash=0.9), paint('#c9c2ac', 'stone', wash=0.8, edge=0.6), paint('#2f6f7c', 'gem', rough=0.3, wash=0.9)
    H, W = 0.27, 1.72
    # the kerb, one stone cracked out of line
    kerb = []
    for s in (-1, 1):
        kerb += [stone((x, H - 0.035, s * (W / 2 - 0.06)), (0.55, 0.07, 0.2), seed=int(x * 9) + s * 3 + 20) for x in (-0.575, 0, 0.575)]
        kerb += [stone((s * (W / 2 - 0.06), H - 0.035, z), (0.2, 0.07, 0.47), seed=int(z * 9) + s * 5 + 40) for z in (-0.49, 0.0, 0.49)]
    kit.transform(kerb[1], rot=(0.05, 0.05, 0.04), pivot=(0, H, -0.8), at=(0.02, -0.01, -0.02))
    it.add(J(kerb), rock, 1.6)
    walls = [box((0, 0.1, s * (W / 2 - 0.07)), (W - 0.02, 0.2, 0.12)) for s in (-1, 1)] + [box((s * (W / 2 - 0.07), 0.1, 0), (0.12, 0.2, W - 0.02)) for s in (-1, 1)]
    it.add(J(walls), tile, 0.7)
    # a band of blue tiles outside
    tiles = [[], []]
    for i in range(22):
        t = -0.8 + i * 1.6 / 21
        for s in (-1, 1):
            tiles[i % 2].append(box((t, 0.14, s * (W / 2 - 0.008)), (0.062, 0.062, 0.02), bevel=0.004))
            tiles[i % 2].append(box((s * (W / 2 - 0.008), 0.14, t), (0.02, 0.062, 0.062), bevel=0.004))
    it.add(J(tiles[0]), sea, 0.0)
    it.add(J(tiles[1]), paint('#b06a3a', 'stone', wash=0.9), 0.0)
    # its bottom: a ring of blue round an eight-pointed star, and the steps down in one corner
    it.add(box((0, 0.02, 0), (1.5, 0.03, 1.5)), tile, 0.6)
    star = plate([(math.cos(i / 16 * TAU) * (0.44 if i % 2 == 0 else 0.26), math.sin(i / 16 * TAU) * (0.44 if i % 2 == 0 else 0.26)) for i in range(16)], 0.012, rot=(-math.pi / 2, 0, 0), at=(0, 0.036, 0))
    it.add(star, sea, 0.0)
    it.add(J([ring((0, 0.036, 0), 0.56, 0.022, seg=48, flat=0.3), box((0, 0.036, 0), (0.12, 0.016, 0.12), rot=(0, 0.78, 0))]), paint('#b06a3a', 'stone', wash=0.9), 0.0)
    it.add(J([stone((-0.42, 0.08 + 0.06 * i, 0.44 + 0.12 * i), (0.52, 0.06, 0.4 - 0.2 * i), seed=60 + i) for i in range(2)] + [stone((-0.42, 0.06, 0.88), (0.6, 0.12, 0.13), seed=66)]), rock, 0.9)
    it.ghost(sheet(lambda u, v: ((u - 0.5) * 1.5, 0.2 + 0.003 * math.sin(u * 19 + v * 7), (v - 0.5) * 1.5), 14, 14, 0.0), '#2f7f86', alpha=0.5, rough=0.03)
    # the brush adrift, a towel and a flask on the kerb
    brush = [kit.transform(o, rot=(0, 0.7, 0), at=(0.25, 0.215, 0.2)) for o in (J([ball((0, 0, 0), 0.07, sq=(1.5, 0.3, 0.7)), limb((0.08, 0.004, 0), (0.27, 0.01, 0), 0.016, 0.02, seg=8)]), J([rod((x, 0.0, z), (x, 0.045, z), 0.012, seg=6) for x in (-0.06, -0.03, 0, 0.03, 0.06) for z in (-0.02, 0.02)]))]
    it.add(brush[0], paint(OAK, 'wood'), 0.6)
    it.add(brush[1], paint('#d8c79a', 'cloth'), 0.5)
    it.add(sheet(lambda u, v: (0.42 + 0.24 * u + 0.01 * math.sin(v * 9), (H + 0.012 if v < 0.62 else H + 0.012 - 0.55 * (v - 0.62)) + 0.006 * math.sin(u * 14 + v * 5), 0.7 + 0.29 * min(v, 0.62) + 0.02 * (v > 0.62)), 14, 14, 0.012), paint('#8a3a34', 'cloth', wash=1.0), 0.8)
    it.add(lathe([(0, 0), (0.04, 0), (0.05, 0.04), (0.035, 0.08), (0.014, 0.1), (0.014, 0.13), (0.022, 0.135), (0, 0.135)], c=(0.77, H, -0.3), seg=16), paint('#3f7a5c', 'gem', rough=0.15), 0.4)
    f.moss(it, [((-0.8, H, -0.75), 0.07), ((0.55, H, -0.82), 0.06), ((-0.84, 0.06, 0.4), 0.05)])
    it.finish()


@recipe('reed_bed')
def reed_bed():
    it = Piece('reed_bed', tris=3600)
    it.add(J([stone((math.cos(a) * d, 0.02, math.sin(a) * d), (0.26, 0.06, 0.2), rot=(math.sin(a) * -0.3, -a + 1.57, 0), seed=i, rough=0.014, voxel=0.013) for i, (a, d) in enumerate(((0.3, 0.32), (1.4, 0.34), (2.5, 0.32), (3.5, 0.33), (4.5, 0.32), (5.5, 0.33)))]), paint(STONE, 'stone', dirt=0.6), 1.1)
    m, _ = mound((0, 0, 0), 0.32, 0.3, 0.07, seed=3, rough=0.5)
    it.add(m, paint('#2f2b20', 'gem', rough=0.3), 0.6)
    puddle(it, (0.05, 0.05, 0.16), 0.12, '#24403a')
    rnd = random.Random(9)
    pale, green, head = paint('#b0a868', 'cloth', wash=0.7, vary=0.14), paint('#75853f', 'cloth', wash=0.8, vary=0.14), paint('#5c3a22', 'fur', wash=0.9)
    for g in range(3):
        m = f'reeds{g + 1}'
        it.pivot(m, (0, 0.03, 0))
        stems, leaves, heads = [], [], []
        for i in range(7):
            a, d = (i * 3 + g) * 2.4, 0.25 * (((i * 3 + g) + 0.5) / 21) ** 0.5
            x, z = math.cos(a) * d, math.sin(a) * d
            h, lx, lz = rnd.uniform(0.72, 1.18), x * 0.5 + rnd.uniform(-0.05, 0.05), z * 0.4 + rnd.uniform(-0.05, 0.05)
            tip = (x + lx, 0.03 + h, z + lz)
            if i < 4:
                mid = (x + lx * 0.3, h * 0.55, z + lz * 0.3)
                stems.append(tube([(x, 0.03, z), mid, tip], [0.011, 0.009, 0.006], seg=5, samples=3))
                u = kit.norm(sub(tip, mid))
                heads.append(limb(add(tip, mul(u, -0.13)), add(tip, mul(u, 0.0)), 0.024, 0.021, seg=8, rings=3))
                stems.append(tube([tip, add(tip, mul(u, 0.07))], [0.005, 0.002], seg=4, samples=1))
            for j in range(2):
                t, L = rnd.uniform(0, TAU), rnd.uniform(0.5, 0.95)
                dx, dz = math.cos(t) * L * 0.3, math.sin(t) * L * 0.3
                c, s = -math.sin(t), math.cos(t)
                leaves.append(sheet(lambda u, v: (x + dx * v ** 2.2 + c * (u - 0.5) * 0.034 * (1 - v ** 2), 0.03 + L * (v - 0.16 * v ** 4), z + dz * v ** 2.2 + s * (u - 0.5) * 0.034 * (1 - v ** 2)), 1, 8, 0.004))
        it.add(J(stems), pale, 1.0, move=m)
        it.add(J(leaves), pale if g == 1 else green, 1.3, move=m)
        it.add(J(heads), head, 0.8, move=m)
    it.finish()


@recipe('eel_barrel')
def eel_barrel():
    it = Piece('eel_barrel', tris=3300, turn=(0, 0, 0.35))
    wet, black = paint('#4d4a3a', 'wood', wash=1.0, dirt=0.5), rust('#5a463c')
    c = (-0.2, 0, 0.06)
    put(it, cask(0.225, 0.6, 0.06), (wet, black), (1.1, 0.8), at=c)
    put(it, cask(0.2, 0.5), (paint('#5c5240', 'wood', wash=1.0, dirt=0.5), black), (1.0, 0.8), at=(0.245, 0, -0.18), rot=(0, 0.5, 0))
    water = paint('#1f4a44', 'gem', rough=0.05)
    it.add(rod((c[0], 0.545, c[2]), (c[0], 0.57, c[2]), 0.2, seg=30), water, 0.5)
    it.add(J([ring((c[0] + 0.02, 0.572, c[2] + 0.02), r, 0.006, seg=24, rseg=5) for r in (0.1, 0.15)]), paint('#7ab0a0', 'gem', rough=0.2), 0.3)
    # its tenant
    eel = paint('#3a4a34', 'skin', rough=0.2, wash=0.7, vary=0.16)
    it.pivot('eel', (c[0], 0.57, c[2]))
    q = lambda x, y, z: (c[0] + x, 0.57 + y, c[2] + z)
    path = [q(-0.17, -0.08, 0.02), q(-0.155, 0.06, 0.04), q(-0.1, 0.13, 0.06), q(-0.04, 0.06, 0.08), q(-0.01, -0.06, 0.07), q(0.03, -0.06, 0.03), q(0.045, 0.06, -0.01), q(0.08, 0.155, -0.03), q(0.14, 0.2, -0.03), q(0.2, 0.18, 0.0), q(0.235, 0.115, 0.03)]
    it.add(tube(path, [0.026, 0.028, 0.029, 0.029, 0.028, 0.027, 0.026, 0.023, 0.018, 0.011, 0.003], seg=10, samples=6), eel, 1.6, move='eel')
    fin = path[6:]
    it.add(sheet(lambda u, v: add(kit.on_path(fin, u), (-0.01 * v, (0.022 + 0.03 * math.sin(0.5 + u * 2.4)) * v + 0.008, 0)), 14, 2, 0.006), paint('#7a8a52', 'skin', rough=0.3), 0.6, move='eel')
    # the lid that did not hold, a stone that was on it, a dip net against the other
    lid = rod((0, -0.013, 0), (0, 0.013, 0), 0.205, seg=30)
    bar = box((0, 0.024, 0), (0.33, 0.022, 0.06), bevel=0.006)
    it.add(kit.transform(J([lid, bar]), rot=(1.22, 0, 0), pivot=(0, 0, 0), at=(0.22, 0.2, 0.17)), wet, 0.7)
    it.add(boulder((0.2, 0.55, -0.2), 0.085, seed=6, n=20), paint(STONE, 'stone'), 0.6)
    it.add(J([ribbon((c[0] + 0.215 * math.sin(a), 0.6, c[2] + 0.215 * math.cos(a)), -h, 0.045, a * 4, 0.012, turn=-a, n=6) for a, h in ((0.2, 0.22), (0.45, 0.15), (-0.7, 0.3))]), paint(WEED, 'cloth', wash=0.9), 0.6)
    puddle(it, (-0.12, 0.004, 0.3), 0.14, '#24403a', sq=(1.4, 0.8), seed=4)
    puddle(it, (0.1, 0.004, 0.36), 0.08, '#24403a', seed=8)
    it.finish()


# ---------------------------------------------------------------- I. mines


def veined(o, scale, width, seed=1, lift=0.0, patches=False):
    """Marks the faces of `o` along the bands of a noise (or in its `patches`): they take the second paint of [rock, vein]."""
    a = kit.coords(o)
    n = kit.normals(o)
    at = lambda p: noise.noise(Vector(p) / scale + Vector((seed * 5.3, seed * 2.9, seed * 7.1)))
    val = (lambda p: width - at(p)) if patches else (lambda p: abs(at(p)) - width)
    if lift:
        for i in range(len(a)):
            d = val(a[i])
            if d < 0:
                a[i] += n[i] * lift * min(1.0, -d / width)
        kit.set_coords(o, a)
    for p in o.data.polygons:
        p.material_index = 1 if val(p.center) < 0 else 0
    return o


def crag(blobs, voxel=0.016, seed=1, rough=0.03, cuts=()):
    """Boulders grown together into one rock standing on the floor: blobs = [(centre, radius, squash)]."""
    o = kit.fuse([boulder(c, r, sq=sq, seed=seed + i, n=16) for i, (c, r, sq) in enumerate(blobs)], voxel, 1)
    kit.noise_displace(o, rough, 0.12, seed)
    kit.noise_displace(o, rough * 0.35, 0.035, seed + 4)
    for c in cuts:
        kit.cut(o, c)
    return kit.deform(o, lambda p: (p[0], max(0.0, p[1]), p[2]))


def rail_wheel(r=0.1, w=0.045):
    """A flanged wheel lying flat, its flange up."""
    return lathe([(0, -w / 2), (r * 0.3, -w / 2), (r * 0.3, -w * 0.25), (r * 0.65, -w * 0.25), (r * 0.7, -w / 2), (r * 0.88, -w / 2), (r * 0.9, w * 0.2), (r * 1.08, w * 0.3), (r * 1.08, w / 2), (r * 0.7, w / 2), (r * 0.64, w * 0.1), (r * 0.32, w * 0.1), (r * 0.3, w / 2), (0, w / 2)], seg=26)


@recipe('ore_cart_tipped')
def ore_cart_tipped():
    it = Piece('ore_cart_tipped', tris=4000, turn=(0, 0, 0.35))
    wood, irn = paint(OLD, 'wood', dirt=0.2), rust('#5c4a40')
    W, D, H = 0.66, 0.5, 0.36
    k0 = len(it.parts)
    out = lambda o: kit.deform(o, lambda q: (q[0] * (1 + 0.45 * (q[1] - 0.18)), q[1], q[2] * (1 + 0.45 * (q[1] - 0.18))))
    sides = [f.boards((0, 0.18 + H / 2, s * D / 2), (W + 0.02, H, 0.03), 4, along='x', across='y', seed=3 + s) for s in (-1, 1)] + [f.boards((s * W / 2, 0.18 + H / 2, 0), (0.03, H, D), 4, along='z', across='y', seed=7 + s) for s in (-1, 1)] + [box((0, 0.2, 0), (W, 0.035, D), bevel=0.006)]
    it.add(out(J(sides)), wood, 1.7)
    y1 = 0.18 + H
    straps = [box((sx * W / 2, 0.18 + H / 2, sz * D / 2), (0.075, H + 0.03, 0.055), bevel=0.008) for sx in (-1, 1) for sz in (-1, 1)] + [box((sx * W / 2, 0.18 + H / 2, sz * (D / 2 - 0.014)), (0.055, H + 0.03, 0.075), bevel=0.008) for sx in (-1, 1) for sz in (-1, 1)]
    straps += [box((0, y1, s * D / 2), (W + 0.06, 0.035, 0.055), bevel=0.007) for s in (-1, 1)] + [box((s * W / 2, y1, 0), (0.055, 0.035, D), bevel=0.007) for s in (-1, 1)] + [box((0, 0.18 + H / 2, s * D / 2), (0.05, H, 0.048), bevel=0.006) for s in (-1, 1)]
    it.add(out(J(straps)), irn, 1.4)
    it.add(J([box((0, 0.145, s * 0.16), (0.66, 0.05, 0.05), bevel=0.01) for s in (-1, 1)] + [rod((x, 0.09, -0.28), (x, 0.09, 0.28), 0.018, seg=8) for x in (-0.2, 0.2)]), irn, 0.7)
    wheels = [kit.transform(rail_wheel(0.105), rot=(-s * math.pi / 2, 0, 0), at=(x, 0.1, s * 0.22)) for x, s in ((-0.2, -1), (-0.2, 1), (0.2, -1))]
    it.add(J(wheels), irn, 1.0)
    # over on its side, mouth to the right
    f.tilt([p[0] for p in it.parts[k0:]], (0, 0, -1.72), at=(-0.56, 0.37, -0.02))
    f.tilt([p[0] for p in it.parts[k0:]], (0, 0.18, 0), pivot=(-0.5, 0, 0))
    it.add(kit.transform(rail_wheel(0.105), rot=(0.12, 0, 0.1), at=(-0.62, 0.035, 0.38)), irn, 0.5)
    # the fan of its load
    rnd = random.Random(6)
    ore, rich, gold = [], [], []
    for i in range(64):
        t = (i + 0.5) / 64
        a = rnd.uniform(-0.75, 0.75) * (0.45 + 0.6 * t)
        d = 0.05 + 0.98 * t ** 0.8
        x, z = -0.2 + d * math.cos(a), d * math.sin(a) * 0.72
        r = rnd.uniform(0.045, 0.082) * (1.1 - 0.35 * t)
        y = 0.2 * max(0, 1 - t * 1.7) * rnd.uniform(0.5, 1.1) + r * 0.45
        x, z = min(0.88, x), max(-0.42, min(0.42, z))
        (rich if i % 4 == 0 else gold if i % 9 == 1 else ore).append(boulder((x, y, z), r, seed=i, n=10))
    m, _ = mound((-0.02, 0, 0), 0.4, 0.26, 0.17, seed=3)
    it.add(m, paint('#3b3632', 'stone'), 0.4)
    it.add(J(ore), paint('#57504a', 'stone', wash=0.95, edge=0.9), 1.9)
    it.add(J(rich), paint('copper', 'metal', rough=0.4, vary=0.16), 1.1)
    it.add(J(gold), paint('gold', 'metal', rough=0.34), 0.7)
    it.finish()


def splinters(c, d, r, L, n=9, seed=1):
    rnd = random.Random(seed)
    u = kit.norm(kit.cross(d, (0.3, 0.2, 1)))
    w = kit.cross(kit.norm(d), u)
    out = []
    for i in range(n):
        a, k = i * 2.4, r * 0.8 * ((i + 0.5) / n) ** 0.5
        b = add(c, add(mul(u, math.cos(a) * k), mul(w, math.sin(a) * k)))
        out.append(spike(b, add(kit.norm(d), mul(add(mul(u, math.cos(a)), mul(w, math.sin(a))), 0.35 * rnd.random())), L * rnd.uniform(0.5, 1.2), r * 0.36, 5))
    return out


@recipe('pit_prop')
def pit_prop():
    it = Piece('pit_prop', tris=3300, turn=(0, 0, 0.35))
    raw, pale = paint('#6f5236', 'wood', wash=1.0, dirt=0.3), paint('#b58a58', 'wood', wash=0.7)
    it.add(f.log((-0.34, 0.0, 0.02), (-0.33, 0.98, 0.0), 0.075, 2), raw, 1.0)
    # the right one gives: broken in the middle, its halves pushed aside
    lo, hi = (0.32, 0.46, 0.05), (0.38, 0.55, 0.07)
    it.add(J([f.log((0.33, 0.0, -0.01), lo, 0.075, 4), f.log(hi, (0.32, 0.98, 0.0), 0.07, 5)]), raw, 1.0)
    it.add(J(splinters(lo, (0.1, 1, 0.05), 0.075, 0.13, 10, 3) + splinters(hi, (-0.15, -1, 0.0), 0.07, 0.12, 9, 5)), pale, 1.0)
    it.add(f.log((-0.47, 1.05, 0.0), (0.47, 1.0, 0.0), 0.08, 7), raw, 1.0)
    it.add(J([rod((s * 0.47, 1.05 if s < 0 else 1.0, 0), (s * 0.474, 1.05 if s < 0 else 1.0, 0), 0.068, seg=14) for s in (-1, 1)]), pale, 0.4)
    it.add(J([beam((-0.33, 0.72, 0.02), (-0.12, 0.99, 0.0), 0.045), box((-0.34, 0.015, 0.02), (0.26, 0.035, 0.22), rot=(0, 0.2, 0), bevel=0.008), box((0.33, 0.015, 0), (0.24, 0.035, 0.22), rot=(0, -0.3, 0), bevel=0.008)]), raw, 0.7)
    # wedges hammered in too late
    it.add(J([kit.transform(plate([(0, 0), (0.17, 0.025), (0.17, -0.02)], 0.06, bevel=0.004), at=(x, y, 0.02), rot=(0, r, 0)) for x, y, r in ((-0.44, 0.97, 0), (0.45, 0.945, math.pi))]), pale, 0.4)
    # the roof, coming down
    roof = crag([((-0.2, 1.24, 0.0), 0.26, (1.15, 0.5, 1.4)), ((0.16, 1.2, 0.02), 0.28, (1.1, 0.55, 1.35)), ((0.02, 1.28, -0.14), 0.26, (1.3, 0.4, 1.1)), ((0.02, 1.15, 0.2), 0.17, (1, 0.7, 1))], 0.018, 5, 0.035)
    it.add(roof, paint('#625a50', 'stone', wash=1.0), 1.5)
    it.add(heap([(0.16, 0.05, 0.28), (0.02, 0.03, 0.33), (0.24, 0.03, 0.4), (-0.1, 0.03, 0.2), (0.1, 0.03, -0.25), (0.4, 0.04, 0.24), (0.11, 0.12, 0.26)], 0.065, 4, n=12), paint('#625a50', 'stone', wash=1.0), 0.9)
    it.finish()


@recipe('ore_vein')
def ore_vein():
    it = Piece('ore_vein', tris=2800, turn=(0, 0, 0.4))
    o = crag([((0.0, 0.2, -0.06), 0.46, (0.98, 0.95, 0.92)), ((0.08, 0.5, -0.16), 0.38, (0.98, 1.1, 0.8)), ((-0.12, 0.42, -0.12), 0.34, (1, 1.1, 0.95)), ((0.14, 0.82, -0.22), 0.22, (1, 1.05, 0.9)), ((0.2, 0.12, 0.12), 0.27, (0.95, 0.9, 1)), ((-0.18, 0.1, 0.14), 0.28, (0.95, 0.9, 1))], 0.0125, 8, 0.045)
    veined(o, 0.42, 0.095, seed=7, lift=0.02)
    rock, ore = paint('#544d47', 'stone', wash=1.0, edge=0.7), lit(paint('#3a9c78', 'metal', rough=0.32, metal=0.7, wash=0.9, edge=1.0, vary=0.25, emit=1), 0.18)
    it.add(o, [rock, ore], 2.2)
    # nuggets standing out of it, and what has been knocked off
    it.add(heap([on_top(o, x, z) for x, z in ((0.1, 0.02), (0.16, 0.05), (-0.14, 0.12), (-0.1, 0.17), (0.26, 0.2))], 0.045, 4, n=8), ore, 0.9)
    it.add(heap([(-0.02, 0.035, 0.36), (0.14, 0.03, 0.32), (-0.34, 0.03, 0.36), (0.38, 0.03, 0.3)], 0.055, 7, n=11), rock, 0.7)
    it.add(heap([(0.06, 0.03, 0.42), (0.24, 0.03, 0.4), (-0.16, 0.025, 0.41)], 0.036, 9, n=9), ore, 0.5)
    it.finish()


def pick(it, foot, top, face=(1, 0, 0), size=1.0, wood=None, steel=None, detail=0.9):
    """A pickaxe whose handle runs from `foot` to its head at `top`, the head along `face`."""
    d = kit.norm(sub(top, foot))
    L = kit.dist(top, foot)
    head = J([tube([(-0.23 * size, L - 0.075 * size, 0), (-0.11 * size, L - 0.012, 0), (0, L, 0), (0.11 * size, L - 0.012, 0), (0.22 * size, L - 0.075 * size, 0)], [0.004, 0.02 * size, 0.028 * size, 0.022 * size, 0.008], seg=8, samples=4), box((0, L, 0), (0.07 * size, 0.055 * size, 0.055 * size), bevel=0.008)])
    haft = limb((0, 0, 0), (0, L + 0.03, 0), 0.014, 0.018, seg=8, rings=4)
    it.add(kit.aim_flat(haft, d, foot, face), wood or paint(OAK, 'wood'), detail * 0.8)
    it.add(kit.aim_flat(head, d, foot, face), steel or paint('#6d6e75', 'metal', rough=0.45, wash=1.0), detail)


@recipe('gem_cluster')
def gem_cluster():
    it = Piece('gem_cluster', tris=3300, turn=(0, 0, 0.35))
    gap = kit.transform(plate([(-0.09, 0.0), (0.05, 0.0), (0.26, 0.9), (-0.2, 0.9)], 1.4), rot=(0, 0.12, 0), at=(0.02, 0.17, 0))
    o = crag([((-0.2, 0.24, -0.06), 0.3, (0.9, 1.15, 1.1)), ((0.21, 0.22, -0.08), 0.29, (0.9, 1.05, 1.1)), ((0.0, 0.1, 0.05), 0.27, (1.3, 0.7, 1.1)), ((-0.18, 0.44, -0.14), 0.18, (0.9, 1, 1.0))], 0.014, 14, 0.03, [gap])
    it.add(o, paint('#5b524c', 'stone', wash=1.0, edge=0.7), 1.7)
    red = lit(paint('#a80f22', 'gem', rough=0.1, edge=1.0, wash=0.8, vary=0.22, emit=1), 0.22)
    rnd = random.Random(4)
    gems = []
    for i in range(12):
        z = 0.27 - 0.48 * (i / 11)
        s = -1 if i % 2 else 1
        y = rnd.uniform(0.15, 0.32)
        x = 0.03 + s * (0.06 + 0.14 * (y - 0.15))
        gems.append(crystal((x, y, z), (-s * rnd.uniform(0.0, 0.6), 1, rnd.uniform(0.0, 0.7)), rnd.uniform(0.17, 0.36) * (0.7 if z > 0.2 else 1), rnd.uniform(0.026, 0.045), sides=5, tip=0.25, twist=i))
    gems += [crystal((0.02, 0.18, z), (0.22 * k, 1, 0.25), h, r, sides=6, tip=0.22, twist=k) for z, h, r, k in ((-0.04, 0.56, 0.062, 1), (0.13, 0.33, 0.05, -2), (-0.18, 0.46, 0.055, -1.5))]
    it.add(J(gems), red, 1.9)
    # half of it is chipped away: sockets, a chisel still in, chips on the floor
    it.add(J([crystal((0.02 + 0.06 * math.cos(i), 0.17, 0.3 + 0.03 * math.sin(i * 2)), (math.cos(i * 1.4) * 0.5, 1, 0.5), 0.06, 0.035, sides=5, tip=0.1, twist=i) for i in range(4)] + [crystal((x, 0.025, z), (math.cos(x * 40), 0.15, math.sin(x * 40)), 0.08, 0.024, sides=5, tip=0.4) for x, z in ((-0.1, 0.36), (0.12, 0.4), (0.26, 0.34), (0.02, 0.43), (-0.26, 0.4))]), red, 0.9)
    steel = paint('#85878f', 'metal', rough=0.4)
    it.add(J([limb((0.13, 0.3, 0.25), (0.25, 0.42, 0.36), 0.013, 0.016, seg=8), ball((0.255, 0.425, 0.365), 0.024, sq=(1, 0.7, 1))]), steel, 0.6)
    it.add(limb((-0.36, 0.022, 0.34), (-0.12, 0.022, 0.42), 0.013, 0.015, seg=8), paint(OAK, 'wood'), 0.5)
    it.add(box((-0.37, 0.035, 0.335), (0.055, 0.065, 0.13), rot=(0, -0.3, 0), bevel=0.012), steel, 0.5)
    it.add(heap([(0.38, 0.03, 0.22), (-0.4, 0.03, 0.2), (0.33, 0.03, 0.1)], 0.05, 5, n=10), paint('#5b524c', 'stone', wash=1.0), 0.5)
    it.finish()


@recipe('tool_barrel')
def tool_barrel():
    it = Piece('tool_barrel', tris=3700, turn=(0, 0, 0.35))
    put(it, cask(0.24, 0.52, 0.09), (paint(OLD, 'wood', dirt=0.4), rust('#5a463c')), (1.0, 0.8))
    it.add(rod((0, 0.4, 0), (0, 0.435, 0), 0.21, seg=20), paint('#14100d', 'cloth', wash=0), 0.3)
    wood = paint(OAK, 'wood')
    pick(it, (0.06, 0.3, 0.0), (-0.2, 1.06, -0.02), face=(0.9, 0.3, 0.3), size=1.15, wood=wood)
    pick(it, (-0.06, 0.3, -0.06), (0.1, 1.2, -0.2), face=(0.8, 0, -0.5), size=1.0, wood=wood)
    # a shovel blade up, and one with its grip up
    d0, d1 = (0.0, 0.3, 0.08), (0.27, 0.96, 0.12)
    it.add(limb(d0, d1, 0.013, 0.015, seg=8, rings=3), wood, 0.6)
    pan = J([sheet(lambda u, v: ((u - 0.5) * 0.19 * (1 - 0.55 * max(0, v - 0.6) / 0.4), 0.26 * v, 0.035 * (2 * u - 1) ** 2), 10, 8, 0.011), limb((0, -0.09, 0.012), (0, 0.06, 0.012), 0.021, 0.017, seg=8, rings=3)])
    it.add(kit.aim_flat(pan, sub(d1, d0), d1, (0.8, 0, -0.7)), paint('#6a625c', 'metal', rough=0.5, wash=1.0), 1.0)
    # the sledge
    e0, e1 = (0.02, 0.3, -0.02), (-0.12, 0.86, 0.22)
    it.add(limb(e0, e1, 0.015, 0.017, seg=8, rings=3), wood, 0.6)
    it.add(kit.aim_flat(box((0, 0, 0), (0.21, 0.095, 0.095), bevel=0.016), sub(e1, e0), e1, (1, 0, 0.35)), paint('#4d4e55', 'metal', rough=0.48, wash=1.0), 0.8)
    # someone's helmet on a handle, its candle stub burnt out
    h0, h1 = (-0.02, 0.3, 0.02), (0.05, 0.8, 0.17)
    it.add(limb(h0, h1, 0.014, 0.014, seg=8, rings=3), wood, 0.5)
    helm = [lathe([(0.105, 0.0), (0.155, -0.006), (0.16, 0.004), (0.108, 0.018), (0.1, 0.07), (0.065, 0.11), (0, 0.122), (0, 0.1), (0.055, 0.09), (0.088, 0.05), (0.096, 0.0)], seg=28, sq=1.15), ring((0, 0.016, 0), 0.108, 0.008, sq=1.15, seg=26), tube([(0, 0.02, 0.125), (0, 0.08, 0.1), (0, 0.127, 0), (0, 0.08, -0.1), (0, 0.02, -0.125)], 0.011, seg=6)]
    it.add(kit.transform(J(helm), rot=(0.35, 0.3, 0.12), at=add(h1, (0, -0.07, 0))), paint('#a87f34', 'metal', rough=0.45, wash=1.0), 1.0)
    # and one pick that would not fit
    pick(it, (0.34, 0.02, 0.34), (0.26, 0.6, 0.06), face=(0.8, 0.1, 0.5), size=0.85, wood=wood)
    it.finish()


def bucket(it, at, r=0.09, h=0.15, rot=(0, 0, 0), wood=None, move=None):
    o = lathe([(0, 0), (r * 0.8, 0), (r, h), (r * 0.9, h), (r * 0.74, 0.02), (0, 0.02)], seg=24)
    hoops = J([ring((0, h * t, 0), r * (0.81 + 0.2 * t), r * 0.07, seg=22, flat=1.8, rseg=5) for t in (0.2, 0.8)] + [tube([(math.cos(a) * r, h + math.sin(a) * r * 1.15, 0) for a in [i / 10 * math.pi for i in range(11)]], r * 0.055, seg=5, samples=1)])
    put(it, (o, hoops), (wood or paint(OAK, 'wood', dirt=0.2), iron()), (0.7, 0.7), at=at, rot=rot, move=move)


@recipe('windlass')
def windlass():
    it = Piece('windlass', tris=3600, turn=(0, 0, 0.4))
    wood, old = paint(OAK, 'wood', dirt=0.4), paint(OLD, 'wood', dirt=0.3)
    # the shaft's square curb of notched beams, two high
    curb = []
    for i in range(2):
        for s in (-1, 1):
            curb.append(beam((-0.46, 0.07 + 0.11 * i, s * 0.33), (0.46, 0.07 + 0.11 * i, s * 0.33), 0.1, 0.1) if i == 0 else beam((s * 0.35, 0.18, -0.43), (s * 0.35, 0.18, 0.43), 0.1, 0.1))
            curb.append(beam((s * 0.35, 0.07, -0.43), (s * 0.35, 0.07, 0.43), 0.09, 0.09) if i == 0 else beam((-0.45, 0.18, s * 0.33), (0.45, 0.18, s * 0.33), 0.09, 0.09))
    it.add(J(curb), old, 1.2)
    it.add(box((0, 0.1, 0), (0.62, 0.18, 0.6)), paint('#0d0b0a', 'cloth', wash=0), 0.3)
    # planks across it, one pushed aside so that one can look down
    rnd = random.Random(4)
    boards_ = [box((x, 0.247 + 0.012 * (i % 2), 0.0), (0.12, 0.028, 0.74), rot=(0, r, 0), bevel=0.006) for i, (x, r) in enumerate(((-0.31, 0.03), (-0.18, -0.04), (0.15, 0.24), (0.3, -0.02)))]
    it.add(J(boards_), wood, 0.9)
    # uprights and drum
    posts = [beam((s * 0.4, 0.0, k * 0.2), (s * 0.4, 0.86, k * 0.015), 0.055) for s in (-1, 1) for k in (-1, 1)] + [box((s * 0.4, 0.86, 0), (0.07, 0.1, 0.12), bevel=0.012) for s in (-1, 1)]
    it.add(J(posts), old, 1.2)
    y = 0.86
    it.add(J([rod((-0.35, y, 0), (0.35, y, 0), 0.065, seg=18), rod((-0.34, y, 0), (-0.3, y, 0), 0.11, seg=22), rod((0.3, y, 0), (0.34, y, 0), 0.11, seg=22)]), wood, 0.8)
    rope = paint('#a8946a', 'cloth', wash=0.9)
    it.add(coil((-0.2, y, 0), (0.12, y, 0), 0.078, 11, 0.0165, per=12), rope, 1.5)
    it.add(tube([(-0.02, y - 0.02, 0.082), (-0.02, 0.6, 0.085), (-0.02, 0.45, 0.085)], 0.0135, seg=7), rope, 0.5)
    bucket(it, (-0.02, 0.26, 0.085), 0.1, 0.15, rot=(0.0, 0.5, 0.06))
    # cranks at both ends
    it.add(J([tube([(0.36, y, 0), (0.44, y, 0), (0.445, y + 0.02, 0.02), (0.445, y + 0.16, 0.1)], 0.015, seg=8), rod((0.40, y + 0.165, 0.1), (0.47, y + 0.165, 0.1), 0.022, seg=10), tube([(-0.36, y, 0), (-0.44, y, 0), (-0.445, y - 0.02, -0.02), (-0.445, y - 0.16, -0.1)], 0.015, seg=8), rod((-0.4, y - 0.165, -0.1), (-0.47, y - 0.165, -0.1), 0.022, seg=10)]), iron(), 0.9)
    it.add(rope_coil((0.24, 0.27, 0.22), 0.085, 0.013, 3, 2), rope, 0.7)
    it.finish()


@recipe('sorting_table')
def sorting_table():
    it = Piece('sorting_table', tris=4300, turn=(0, 0, 0.3))
    it.VIEW = (0.0, -1.0, 0.75)
    wood, oak = paint(OLD, 'wood', dirt=0.3), paint(OAK, 'wood')
    y = 0.44
    # slats with gaps, a rim, dividers
    it.add(J([box((-0.86 + i * 0.09, y, 0), (0.062, 0.03, 0.7), rot=(0, 0, 0), bevel=0.006) for i in range(20)]), wood, 1.3)
    it.add(J([box((0, y + 0.02, s * 0.36), (1.84, 0.1, 0.035), bevel=0.008) for s in (-1, 1)] + [box((x, y + 0.02, 0), (0.035, 0.1, 0.72), bevel=0.008) for x in (-0.91, -0.45, -0.02, 0.36, 0.91)] + [beam((sx * 0.78, 0, sz * 0.27), (sx * 0.78, y, sz * 0.27), 0.07) for sx in (-1, 1) for sz in (-1, 1)] + [beam((-0.78, 0.12, 0), (0.78, 0.12, 0), 0.05)] + [beam((sx * 0.78, 0.12, -0.27), (sx * 0.78, 0.12, 0.27), 0.05) for sx in (-1, 1)]), oak, 1.3)
    # stones by size and worth
    rnd = random.Random(2)
    def bay(x0, x1, n, r, color, kind='stone', **kw):
        pts = []
        for i in range(n):
            px, pz = rnd.uniform(x0 + r, x1 - r), rnd.uniform(-0.31, 0.31)
            pts.append((px, y + 0.02 + r * 0.6 + rnd.uniform(0, r * 0.9) * (i % 2), pz))
        it.add(heap(pts, (r * 0.75, r * 1.15), n, n=9), paint(color, kind, **kw), 1.0)
    bay(-0.9, -0.46, 17, 0.085, '#5c544d', wash=1.0)
    bay(-0.44, -0.03, 24, 0.056, '#b0683f', 'metal', rough=0.45, wash=1.0)
    bay(0.0, 0.35, 28, 0.036, '#3fa07c', 'gem', rough=0.25)
    # the grader's end: scale, ledger, and the few that mattered
    brass = paint('#b98a3e', 'metal', rough=0.36)
    s = (0.6, y + 0.02, -0.16)
    it.add(box((0.635, y + 0.018, 0), (0.52, 0.016, 0.68)), oak, 0.5)
    pans = []
    for k in (-1, 1):
        px, py = s[0] + k * 0.17, s[1] + 0.33 + k * 0.045
        pans += [lathe([(0, 0), (0.05, 0.006), (0.075, 0.025), (0.07, 0.027), (0, 0.01)], c=(px, py - 0.22, s[2]), seg=20)] + [limb((px, py, s[2]), (px + math.cos(a) * 0.07, py - 0.195, s[2] + math.sin(a) * 0.07), 0.003, 0.003, seg=4, rings=2) for a in (0.5, 2.6, 4.7)]
    it.add(J([lathe([(0, 0), (0.08, 0), (0.07, 0.018), (0.016, 0.03), (0.012, 0.32), (0.022, 0.34), (0, 0.38)], c=s, seg=18), limb((s[0] - 0.18, s[1] + 0.285, s[2]), (s[0] + 0.18, s[1] + 0.375, s[2]), 0.009, 0.009, seg=7)] + pans), brass, 1.6)
    it.add(heap([(s[0] - 0.17, s[1] + 0.09, s[2]), (s[0] - 0.14, s[1] + 0.088, s[2] + 0.02)], 0.026, 3, n=8), paint('gold', 'metal', rough=0.3), 0.5)
    for k in (-1, 1):
        it.add(kit.transform(sheet(lambda u, v: (k * 0.13 * u, 0.012 + 0.022 * math.sin(u * 2.7), (v - 0.5) * 0.2), 8, 3, 0.014), rot=(0, -0.25, 0), at=(0.58, y + 0.025, 0.17)), paint('#d3c39c', 'cloth', wash=0.8), 0.6)
    it.add(kit.transform(J([box((k * 0.065, 0.044, -0.07 + j * 0.025), (0.085, 0.003, 0.006)) for k in (-1, 1) for j in range(6)]), rot=(0, -0.25, 0), at=(0.58, y + 0.02, 0.17)), paint('#3a2a20', 'cloth', wash=0), 0.0)
    it.add(heap([(0.82, y + 0.05, 0.22), (0.8, y + 0.05, 0.1)], 0.036, 6, n=8), paint('#c23a3a', 'gem', rough=0.15), 0.4)
    # the reject bucket
    bucket(it, (0.42, 0.0, 0.3), 0.12, 0.19, rot=(0, 0.4, 0))
    it.add(heap([(0.42, 0.17, 0.3), (0.38, 0.16, 0.34), (0.46, 0.17, 0.33), (0.41, 0.16, 0.24), (0.6, 0.03, 0.4)], 0.045, 8, n=9), paint('#5c544d', 'stone'), 0.5)
    it.finish()


FLAME = [(0, -0.09), (0.055, -0.07), (0.08, -0.015), (0.06, 0.045), (0.035, 0.02), (0.02, 0.075), (-0.01, 0.12), (-0.015, 0.06), (-0.05, 0.055), (-0.078, 0.0), (-0.06, -0.065)]


@recipe('powder_kegs')
def powder_kegs():
    it = Piece('powder_kegs', tris=3500, turn=(0, 0, 0.3))
    wood, dark, brass, red = paint('#7a5232', 'wood', dirt=0.3), paint(OLD, 'wood', dirt=0.2), paint('#a8803a', 'metal', rough=0.42, wash=1.0), paint('#c0321c', 'paint', edge=0.3)
    r, L = 0.165, 0.42
    marks = []

    def keg(at, rot, w):
        o, hoops = cask(r, L, 0, staves=12, belly=1.15)
        mark = J([plate(FLAME, 0.012, rot=(-math.pi / 2, 0, 0), at=(0, L - 0.016, 0))] + [ring((0, L - 0.018, 0), r * 0.75, 0.007, seg=26, rseg=5)])
        bung = rod((0, L * 0.5, r * 1.1), (0, L * 0.5, r * 1.2), 0.022, seg=10)
        put(it, (o, J([hoops, bung])), (w, brass), (0.9, 0.7), at=at, rot=rot)
        marks.append(kit.transform(mark, rot=rot, at=at))
    lie = lambda roll, yaw=0.0: (math.pi / 2, yaw, 0)
    keg((-0.21, r * 1.12 + 0.045, -0.24), (math.pi / 2, 0, 0.0), wood)
    keg((0.19, r * 1.12 + 0.045, -0.22), (math.pi / 2, 0, 0), dark)
    keg((-0.01, r * 1.12 * 2.75 + 0.03, -0.24), (math.pi / 2, 0, 0), wood)
    it.add(J(marks), red, 0.0)
    it.add(J([beam((-0.44, 0.025, z), (0.42, 0.025, z), 0.05, 0.06) for z in (-0.16, 0.12)] + [kit.transform(plate([(0, 0), (0.09, 0), (0, 0.09)], 0.06), at=(x, 0.045, 0.12), rot=(0, a, 0)) for x, a in ((0.4, math.pi), (-0.42, 0))]), dark, 0.6)
    # the fuse in a coil on top, its end trailing down to the floor
    cord = paint('#c9b58a', 'cloth', wash=0.9)
    top = 0.69
    it.add(rope_coil((-0.01, top - 0.012, -0.04), 0.1, 0.0125, 5, 6), cord, 1.3)
    it.add(tube([(0.09, top + 0.03, -0.04), (0.19, top - 0.02, 0.05), (0.21, 0.5, 0.14), (0.22, 0.32, 0.225), (0.24, 0.12, 0.27), (0.2, 0.015, 0.32), (0.05, 0.012, 0.36), (-0.08, 0.012, 0.31), (-0.2, 0.012, 0.4)], 0.0115, seg=6), cord, 1.0)
    # one stands open, half empty, a scoop in its powder
    it.add(kit.transform(ball((0.36, 0.0, 0.36), 0.075, sq=(1, 0.22, 0.9)), at=(0, 0.004, 0)), paint('#201d1c', 'stone', wash=0.6), 0.4)
    it.finish()


@recipe('canary_cage')
def canary_cage():
    it = Piece('canary_cage', tris=3000, turn=(0, 0, 0.35))
    wood, brass = paint(OAK, 'wood', dirt=0.3), paint('#c09040', 'metal', rough=0.35, wash=0.9)
    it.add(J([beam((-0.28, 0.03, 0.0), (0.28, 0.03, 0.0), 0.07, 0.06), beam((0, 0.03, -0.28), (0, 0.03, 0.28), 0.07, 0.06), limb((-0.12, 0.05, 0), (-0.11, 1.18, 0), 0.034, 0.024, seg=10), limb((-0.14, 1.12, 0), (0.2, 1.16, 0), 0.02, 0.016, seg=9), beam((-0.11, 0.92, 0), (0.05, 1.12, 0), 0.026)] + [beam((-0.12 + dx, 0.05, dz), (-0.12 + dx * 0.15, 0.28, dz * 0.15), 0.035) for dx, dz in ((-0.14, 0), (0.17, 0), (0, 0.2), (0, -0.2))]), wood, 1.0)
    c, y, R, H = (0.13, 0, 0.02), 0.62, 0.19, 0.24
    P = lambda a, h, k=1.0: (c[0] + math.cos(a) * R * k, y + h, c[2] + math.sin(a) * R * k)
    it.add(J([rod((c[0], y - 0.02, c[2]), (c[0], y + 0.02, c[2]), R + 0.014, seg=30), ring((c[0], y + H, c[2]), R, 0.009, seg=30, flat=1.5), ring((c[0], y + H * 0.5, c[2]), R, 0.006, seg=30, rseg=5)] + [ball((c[0], y + H + R * 0.82, c[2]), 0.022), ring((c[0], y + H + R * 0.82 + 0.045, c[2]), 0.028, 0.007, rot=(math.pi / 2, 0, 0), seg=14)]), brass, 0.9)
    door = 1.15  # the middle of the doorway
    wires = []
    for i in range(18):
        a = i / 18 * TAU
        gap = abs((a - door + math.pi) % TAU - math.pi) < 0.4
        pts = [P(a, H), P(a, H + R * 0.42, 0.88), P(a, H + R * 0.72, 0.52), P(a, H + R * 0.82, 0.06)]
        wires.append(tube(([] if gap else [P(a, 0.0), P(a, H * 0.6)]) + pts, 0.0062, seg=5, samples=2))
        if gap:
            wires.append(tube([P(a, H * 0.78), P(a, H)], 0.0062, seg=5, samples=1))
    it.add(J(wires), brass, 2.0)
    # the little door hangs open
    h0 = P(door - 0.42, 0)
    leaf = [tube([(0, 0.015, 0), (0, H * 0.76, 0), (0.14, H * 0.76, 0), (0.14, 0.015, 0), (0, 0.015, 0)], 0.007, seg=5, samples=1)] + [tube([(x, 0.015, 0), (x, H * 0.76, 0)], 0.0055, seg=5, samples=1) for x in (0.035, 0.07, 0.105)]
    it.add(kit.transform(J(leaf), rot=(0, -0.75, 0), at=h0), brass, 0.9)
    it.add(J([rod(P(0.2, 0.09, 0.95), P(0.2 + math.pi, 0.09, 0.95), 0.008, seg=7), tube([(0.13, 1.05, 0.02), (0.13, 1.1, 0.02), (0.13, 1.16, 0.01)], 0.007, seg=6)]), wood, 0.4)
    # it left in a hurry: a yellow feather on the sill, one below, seed
    yel = paint('#f0c419', 'cloth', wash=0.4, edge=0.5)
    fe = lambda: plate([(0, -0.055), (0.018, -0.02), (0.02, 0.02), (0, 0.06), (-0.018, 0.02), (-0.016, -0.02)], 0.005)
    it.add(J([kit.transform(fe(), rot=(-1.4, 0.5, 0), at=(0.2, y + 0.03, 0.12)), kit.transform(fe(), rot=(-1.5, 1.9, 0.0), scale=1.3, at=(0.22, 0.012, 0.3)), kit.transform(fe(), rot=(-1.5, 0.4, 0.0), at=(0.36, 0.012, 0.18))]), yel, 0.7)
    it.finish()


@recipe('miner_shrine')
def miner_shrine():
    it = Piece('miner_shrine', tris=3500, turn=(0, 0, 0.35))
    rock = paint(STONE, 'stone', wash=0.95, dirt=0.3)
    rnd = random.Random(7)
    st = []
    y = 0.0
    for row, h in enumerate((0.15, 0.14, 0.15, 0.13, 0.13)):  # dry-stone, leaning in as it rises
        for s in (-1, 1):
            w = rnd.uniform(0.19, 0.25)
            st.append(stone((s * (0.31 - 0.012 * row) + rnd.uniform(-0.012, 0.012), y + h / 2, -0.16), (w, h - 0.004, 0.36 + rnd.uniform(-0.05, 0.05)), rot=(0, rnd.uniform(-0.12, 0.12), rnd.uniform(-0.04, 0.04)), seed=row * 2 + s + 9, rough=0.024, bevel=0.03, voxel=0.013))
        y += h
    st.append(stone((0, 0.37, -0.31), (0.5, 0.74, 0.12), seed=33, rough=0.03, voxel=0.016))
    it.add(J(st), rock, 1.9)
    it.add(stone((0.01, y + 0.045, -0.13), (0.86, 0.12, 0.5), rot=(0, 0.04, 0.035), seed=3, rough=0.028, bevel=0.04), rock, 0.9)
    it.add(J([boulder((-0.1, y + 0.16, -0.14), 0.1, sq=(1.2, 0.7, 1), seed=3), boulder((-0.09, y + 0.26, -0.14), 0.07, sq=(1.2, 0.7, 1), seed=5), boulder((-0.1, y + 0.335, -0.14), 0.045, seed=8)]), rock, 0.7)
    it.add(stone((0, 0.18, 0.02), (0.56, 0.36, 0.3), seed=12, rough=0.02, bevel=0.03), rock, 0.9)
    top = 0.365
    # the lamp, the lucky boot
    lx, lz = -0.12, 0.0
    irn, brass = iron(), paint('#b98a3e', 'metal', rough=0.38, wash=0.9)
    it.add(J([lathe([(0, 0), (0.06, 0), (0.06, 0.04), (0.048, 0.05), (0, 0.05)], c=(lx, top, lz), seg=18), lathe([(0.05, 0.15), (0.055, 0.155), (0.03, 0.19), (0.018, 0.21), (0, 0.21)], c=(lx, top, lz), seg=18), tube([(lx - 0.05, top + 0.16, lz), (lx - 0.04, top + 0.25, lz), (lx + 0.04, top + 0.25, lz), (lx + 0.05, top + 0.16, lz)], 0.006, seg=6)] + [rod((lx + math.cos(a) * 0.046, top + 0.045, lz + math.sin(a) * 0.046), (lx + math.cos(a) * 0.046, top + 0.16, lz + math.sin(a) * 0.046), 0.0055, seg=6) for a in (0.3, 1.87, 3.44, 5.0)]), brass, 1.0)
    it.add(lathe([(0, 0), (0.026, 0.02), (0.022, 0.05), (0, 0.095)], c=(lx, top + 0.05, lz), seg=12), paint('#ffb84a', 'glow', emit=1.6), 0.5)
    it.add(kit.transform(boot(), rot=(0, 0.55, 0), scale=0.92, at=(0.12, top - 0.005, -0.02)), paint('#5a3a22', 'leather', wash=1.0), 1.0)
    it.add(J([tube([(0.1 + 0.012 * i, top + 0.09 + 0.028 * i, 0.055 - 0.02 * i), (0.13 + 0.012 * i, top + 0.095 + 0.028 * i, 0.065 - 0.02 * i)], 0.005, seg=5) for i in range(3)]), brass, 0.0)
    # coins
    gold = paint('gold', 'metal', rough=0.3, wash=0.8)
    coins = [rod((x, yy, z), (x + rnd.uniform(-0.004, 0.004), yy + 0.008, z), 0.021, seg=11) for x, yy, z in ((0.0, top, 0.11), (0.03, top, 0.13), (0.015, top + 0.009, 0.12), (-0.05, top, 0.13), (0.2, top, 0.12), (0.14, top, 0.14), (-0.2, top, 0.1), (0.05, 0.0, 0.25), (-0.12, 0.0, 0.24), (0.2, 0.0, 0.3))]
    it.add(J(coins), gold, 1.1)
    f.candle(it, (0.26, 0.0, 0.26), 0.06)
    f.candle(it, (-0.27, 0.0, 0.24), 0.045)
    it.finish()


@recipe('drill_rig')
def drill_rig():
    it = Piece('drill_rig', tris=4300, turn=(0, 0, 0.35))
    wood, irn, steel, brass = paint(OAK, 'wood', dirt=0.4), rust('#5a4a42'), paint('#80828a', 'metal', rough=0.4, wash=1.0), paint('bronze', 'metal', rough=0.4)
    # the frame on its four wheels
    it.add(J([beam((-0.86, 0.2, s * 0.2), (0.24, 0.2, s * 0.2), 0.08, 0.08, hint=(0, 1, 0)) for s in (-1, 1)] + [beam((x, 0.2, -0.24), (x, 0.2, 0.24), 0.07) for x in (-0.8, -0.3, 0.18)] + [beam((x, 0.2, s * 0.19), (x + 0.03, 0.62, s * 0.1), 0.06) for x in (-0.6, 0.12) for s in (-1, 1)] + [box((x, 0.55, 0), (0.09, 0.12, 0.28), bevel=0.014) for x in (-0.58, 0.14)] + [beam((-0.58, 0.24, s * 0.17), (0.1, 0.5, s * 0.13), 0.04) for s in (-1, 1)]), wood, 1.5)
    ws = []
    for x in (-0.68, 0.08):
        for s in (-1, 1):
            ws.append(kit.transform(hand_wheel(0.13, 0.021, 6, hub=0.035, rim=1.4), at=(x, 0.15, s * 0.29)))
        ws.append(rod((x, 0.15, -0.31), (x, 0.15, 0.31), 0.02, seg=8))
    it.add(J(ws), irn, 1.6)
    # the auger: a shaft with one long thread, tilted down into the rock
    y = 0.6
    a0, a1 = (-0.84, y + 0.02, 0), (0.78, y - 0.12, 0)
    L = kit.dist(a0, a1)
    d = kit.norm(sub(a1, a0))
    shaft = rod((0, 0, 0), (0, L * 0.97, 0), 0.034, seg=14)
    turns, s0 = 5.5, 0.62
    def thread(u, v):
        t = u
        r = 0.03 + (0.125 * (1 - max(0, t - 0.86) / 0.14 * 0.8)) * v
        q = t * turns * TAU
        return (math.cos(q) * r, L * (s0 + (0.99 - s0) * t), math.sin(q) * r)
    it.add(kit.aim_flat(shaft, d, a0, (0, 0, 1)), steel, 0.7)
    it.add(kit.aim_flat(J([sheet(thread, 110, 3, 0.016), spike((0, L * 0.95, 0), (0, 1, 0), 0.12, 0.035, 8)]), d, a0, (0, 0, 1)), steel, 2.0)
    # gears: a big wheel on the shaft and a pinion with the crank
    on = lambda t: lerp(a0, a1, t)
    big = lathe([(0, -0.02), (0.16, -0.02), (0.16, 0.02), (0, 0.02)], seg=30)
    teeth = [box((math.cos(q) * 0.168, 0, math.sin(q) * 0.168), (0.03, 0.04, 0.02), rot=(0, -q, 0)) for q in [i / 18 * TAU for i in range(18)]]
    it.add(kit.aim_flat(J([big] + teeth), d, on(0.3), (0, 0, 1)), brass, 1.1)
    c = add(on(0.3), (0, 0.235, 0))
    pin = J([rod((0, -0.025, 0), (0, 0.025, 0), 0.055, seg=16)] + [box((math.cos(q) * 0.062, 0, math.sin(q) * 0.062), (0.026, 0.045, 0.018), rot=(0, -q, 0)) for q in [i / 8 * TAU + 0.3 for i in range(8)]])
    it.add(kit.aim_flat(pin, d, c, (0, 0, 1)), brass, 0.6)
    e = add(c, mul(d, -0.42))
    it.add(J([rod(add(c, mul(d, 0.05)), e, 0.017, seg=8), limb(e, add(e, (0, 0.1, 0.13)), 0.017, 0.015, seg=8), rod(add(e, (0.0, 0.1, 0.13)), add(e, (-0.13, 0.11, 0.13)), 0.021, seg=9), beam(add(c, mul(d, -0.3)), (-0.6, 0.55, 0), 0.035)]), irn, 0.9)
    # the rock it broke itself on
    rock = crag([((0.72, 0.24, 0.02), 0.27, (0.75, 1.25, 1.25)), ((0.66, 0.1, 0.22), 0.18, (1, 0.8, 1)), ((0.74, 0.55, -0.06), 0.17, (0.8, 0.9, 1.1)), ((0.7, 0.1, -0.24), 0.17, (1, 0.8, 1))], 0.016, 3, 0.03)
    it.add(rock, paint('#5b544d', 'stone', wash=1.0), 1.2)
    it.add(J([tube([(0.5, 0.5, 0.0), (0.56, 0.62, 0.05), (0.6, 0.72, 0.03)], 0.007, seg=5), tube([(0.5, 0.44, 0.08), (0.53, 0.36, 0.2), (0.6, 0.27, 0.3)], 0.007, seg=5)]), paint('#120f0d', 'cloth', wash=0), 0.0)
    it.add(heap([(0.36, 0.03, 0.24), (0.42, 0.03, 0.05), (0.32, 0.03, -0.2), (0.3, 0.02, 0.38), (0.45, 0.04, 0.34)], 0.05, 4, n=10), paint('#5b544d', 'stone', wash=1.0), 0.7)
    it.finish()


@recipe('rail_buffer')
def rail_buffer():
    it = Piece('rail_buffer', tris=3000, turn=(0, 0, 0.45))
    wood, old, steel = paint(OLD, 'wood', dirt=0.5), paint(OAK, 'wood', dirt=0.4), rust('#6e5648')
    it.add(J([box((dx, 0.03, z), (0.86, 0.06, 0.11), rot=(0, r, 0), bevel=0.012) for z, dx, r in ((0.38, 0.0, 0.03), (0.16, 0.02, -0.05), (-0.06, -0.01, 0.02), (-0.3, 0, 0))]), wood, 1.0)
    it.add(heap([(x, 0.012, z) for x, _, z in scatter(26, 0.42, 0.42, 5)], 0.035, 4, n=8, sq=(1.1, 0.6, 1)), paint(DARK, 'stone'), 1.0)

    def rail(pts):
        """A rail's head and foot along a path."""
        return [tube([add(p, (0, 0.055, 0)) for p in pts], 0.021, seg=8, samples=5), tube(pts, 0.03, seg=6, samples=5, sq=0.45, hint=(0, 1, 0)), tube([add(p, (0, 0.028, 0)) for p in pts], 0.012, seg=6, samples=5)]
    it.add(J(rail([(-0.24, 0.07, 0.47), (-0.24, 0.07, 0.2), (-0.24, 0.07, 0.0), (-0.23, 0.12, -0.13), (-0.21, 0.3, -0.16), (-0.24, 0.46, -0.08)]) + rail([(0.24, 0.07, 0.47), (0.24, 0.07, 0.24), (0.25, 0.07, 0.04), (0.31, 0.1, -0.08), (0.4, 0.17, -0.12)])), steel, 1.8)
    it.add(J([box((x + k * 0.04, 0.072, z), (0.025, 0.03, 0.035), bevel=0.004) for x in (-0.24, 0.24) for k in (-1, 1) for z in (0.38, 0.16)]), steel, 0.5)
    # the stop: two posts, a great beam knocked askew, struts behind
    it.add(J([beam((s * 0.3, 0.0, -0.3), (s * 0.3 + 0.02 * s, 0.66 - 0.05 * s, -0.31), 0.11) for s in (-1, 1)] + [beam((s * 0.3, 0.42, -0.35), (s * 0.31, 0.02, -0.46), 0.07) for s in (-1, 1)]), wood, 1.0)
    bm = kit.transform(J([box((0, 0, 0), (0.92, 0.2, 0.13), bevel=0.018)]), rot=(0, 0.04, 0.1), at=(0, 0.5, -0.215))
    kit.cut(bm, kit.transform(plate([(-0.03, 0.14), (0.05, 0.14), (0.0, -0.03)], 0.3), at=(0.09, 0.55, -0.2)))
    it.add(bm, old, 0.9)
    it.add(J([kit.transform(box((0, 0, 0), (0.05, 0.215, 0.14), bevel=0.006), rot=(0, 0.04, 0.1), at=(x, 0.5 + x * 0.1, -0.215)) for x in (-0.4, 0.4)] + [kit.transform(rod((0, 0, 0), (0, 0.07, 0), 0.07, seg=20), rot=(math.pi / 2, 0, 0), at=(x, 0.5 + 0.1 * x, -0.16)) for x in (-0.2, 0.24)]), steel, 0.8)
    # a rag of red cloth nailed to it as a warning
    it.add(sheet(lambda u, v: (-0.08 + 0.13 * u + 0.02 * v, 0.56 - 0.2 * v * (0.7 + 0.3 * math.sin(u * 6)), -0.135 + 0.02 * math.sin(u * 9 + v * 3)), 10, 8, 0.006), paint('#a8281e', 'cloth', wash=1.0), 0.7)
    it.finish()


@recipe('cable_drum')
def cable_drum():
    it = Piece('cable_drum', tris=2900, turn=(0, 0, 0.75))
    wood, irn = paint(OLD, 'wood', dirt=0.3), rust('#5a463c')
    R, H = 0.45, 0.27
    k0 = len(it.parts)
    for s in (-1, 1):
        cheek = f.boards((0, 0, 0), (2 * R, 2 * R, 0.05), 6, along='y', across='x', seed=5 + s, uneven=0.004)
        keep = kit.transform(rod((0, -0.2, 0), (0, 0.2, 0), R, seg=44), rot=(math.pi / 2, 0, 0))
        im = cheek.modifiers.new('keep', 'BOOLEAN')
        im.operation, im.object, im.solver = 'INTERSECT', keep, 'EXACT'
        kit.apply_mod(cheek, im)
        kit.delete(keep)
        if s > 0:  # a bite out of the near cheek
            kit.cut(cheek, boulder((0.32, 0.36, 0), 0.12, seed=3))
        it.add(kit.transform(cheek, at=(0, 0, s * H)), wood, 1.0)
        it.add(kit.transform(J([box((0, k * 0.2, 0), (0.7, 0.075, 0.03), bevel=0.006) for k in (-1, 1)]), at=(0, 0, s * (H + 0.035))), wood, 0.5)
        it.add(kit.transform(J([ring((0, 0, 0), 0.085, 0.022, rot=(math.pi / 2, 0, 0), seg=22)] + [ball((math.cos(a) * 0.36, math.sin(a) * 0.36, -0.01), 0.02, sub=2) for a in [i / 8 * TAU + 0.2 for i in range(8)]]), at=(0, 0, s * (H + 0.032))), irn, 0.6)
    rope = paint('#b09a68', 'cloth', wash=1.0, vary=0.1)
    # turns of rope, the last lap only half laid
    laps = [ring((0, 0, -H + 0.055 + i * 0.049), (0.355 if i < 7 else 0.31) + 0.006 * math.sin(i * 5), 0.028, rot=(math.pi / 2, 0.012 * math.sin(i * 3), 0), seg=34, rseg=7) for i in range(10)]
    it.add(J(laps), rope, 2.2)
    it.add(rod((0, 0, -H), (0, 0, H), 0.32, seg=30), rope, 0.4)
    f.tilt([p[0] for p in it.parts[k0:]], (0, 0, 0.3), at=(-0.02, R + 0.0, -0.06))
    # the loose end, and the chocks
    it.add(tube([(0.33, 0.52, 0.09), (0.365, 0.32, 0.1), (0.38, 0.14, 0.12), (0.4, 0.035, 0.2), (0.33, 0.028, 0.34), (0.18, 0.028, 0.42), (0.05, 0.028, 0.37)], 0.027, seg=8), rope, 0.8)
    it.add(J([kit.transform(plate([(0, 0), (0.16, 0), (0.14, 0.1)], 0.12, bevel=0.006), rot=(0, 0 if s > 0 else math.pi, 0), at=(-0.02 + s * 0.17, 0.0, z)) for s in (-1, 1) for z in (-0.3, 0.2)]), wood, 0.6)
    it.finish()


# ---------------------------------------------------------------- L. the drowned quarter


def crab(s=1.0):
    """A crab at the origin, facing z."""
    out = [ball((0, 0.035, 0), 0.05, sq=(1.25, 0.62, 0.9), sub=2)]
    for k in (-1, 1):
        for j in (-1, 0, 1):
            out.append(tube([(k * 0.05, 0.035, j * 0.022), (k * 0.085, 0.055, j * 0.036), (k * 0.112, 0.0, j * 0.052)], [0.009, 0.008, 0.003], seg=5, samples=2))
        out += [tube([(k * 0.045, 0.035, 0.03), (k * 0.09, 0.05, 0.06), (k * 0.07, 0.05, 0.095)], [0.011, 0.012, 0.014], seg=6, samples=3), ball((k * 0.062, 0.052, 0.112), 0.025, sq=(0.8, 0.7, 1.15), sub=2), limb((k * 0.018, 0.055, 0.035), (k * 0.022, 0.08, 0.045), 0.005, 0.008, seg=6, rings=2)]
    return kit.transform(J(out), scale=s)


@recipe('market_stall_sunk')
def market_stall_sunk():
    it = Piece('market_stall_sunk', tris=4000, turn=(0, 0, 0.3))
    wet, dark = paint('#5a5644', 'wood', wash=1.0, dirt=0.4), paint('#454238', 'wood', wash=1.0, dirt=0.4)
    top = 0.44
    it.add(f.boards((0, top, 0.12), (1.72, 0.045, 0.5), 4, seed=2, uneven=0.012), wet, 1.1)
    it.add(f.boards((0, 0.22, 0.34), (1.6, 0.38, 0.03), 9, along='y', across='x', seed=5, uneven=0.014), dark, 1.0)
    it.add(J([f.boards((s * 0.8, 0.22, 0.12), (0.03, 0.38, 0.44), 3, along='y', across='z', seed=9 + s) for s in (-1, 1)]), dark, 0.6)
    # posts: the right front one has snapped, so the roof hangs down there
    posts = [beam((-0.84, 0, 0.38), (-0.86, 1.08, 0.38), 0.05), beam((-0.84, 0, -0.38), (-0.85, 1.3, -0.4), 0.05), beam((0.84, 0, -0.38), (0.86, 1.24, -0.39), 0.05), beam((0.84, 0, 0.38), (0.85, 0.62, 0.4), 0.05), beam((-0.88, 1.27, -0.39), (0.89, 1.21, -0.39), 0.045), beam((-0.89, 1.06, 0.38), (0.84, 0.76, 0.4), 0.045)]
    posts += splinters((0.85, 0.62, 0.4), (0, 1, 0), 0.03, 0.09, 5, 2)
    it.add(J(posts), wet, 1.2)
    # the awning: strips, each torn at its own length
    rnd = random.Random(3)
    sets = [[], []]
    n = 13
    ends = [1.0, 1.12, 0.72, 1.05, 0.94, 0.45, 1.1, 0.86, 1.1, 0.3, 0.62, 1.0, 1.08]
    for i in range(n):
        x0, w = -0.88 + i * 1.76 / n, 1.76 / n

        def cloth(u, v):
            t = v * ends[i]
            k = (x0 + w * u + 0.88) / 1.76
            yb, yf = 1.3 - 0.06 * k, 1.09 - 0.3 * k
            z = -0.4 + 0.79 * min(1, t) + 0.03 * max(0, t - 1)
            y = yb + (yf - yb) * min(1, t) - 0.05 * math.sin(math.pi * min(1, t)) * (1 + 0.5 * math.sin(i * 2.1)) - 1.1 * max(0, t - 1)
            tear = 0.05 * v ** 4 * math.sin(u * 9 + i * 3)
            return (x0 + w * (0.5 + (u - 0.5) * (1.04 - 0.5 * v ** 8 * (ends[i] < 1))), y + 0.006 * math.sin(u * 6 + v * 7) - tear * (ends[i] < 1), z)
        sets[i % 2].append(sheet(cloth, 4, 12, 0.008))
    it.add(J(sets[0]), paint('#8f3b34', 'cloth', wash=1.0, vary=0.14), 1.5)
    it.add(J(sets[1]), paint('#a59c80', 'cloth', wash=1.0, vary=0.14), 1.5)
    # silt drifted over one end
    m, topf = mound((0.5, 0, 0.14), 0.44, 0.33, 0.4, seed=4, rough=0.3, power=0.8)
    silt = paint('#77694e', 'stone', wash=0.7, scale=0.8)
    it.add(m, silt, 0.9)
    m2, _ = mound((-0.25, 0, 0.36), 0.62, 0.11, 0.12, seed=8)
    it.add(m2, silt, 0.6)
    m3, _ = mound((0.52, top + 0.01, 0.1), 0.3, 0.2, 0.1, seed=6)
    it.add(m3, silt, 0.5)
    # the new traders
    red = paint('#d2542a', 'leather', wash=0.8, rough=0.4)
    it.add(J([kit.transform(crab(1.35), rot=(0, 0.3, 0), at=(-0.42, top + 0.02, 0.2)), kit.transform(crab(1.0), rot=(0, -0.8, 0), at=(-0.08, top + 0.02, 0.12)), kit.transform(crab(0.95), rot=(0, 1.2, 0), at=(0.36, 0.13, 0.4))]), red, 1.6)
    it.add(J([lathe([(0, 0), (0.05, 0), (0.08, 0.05), (0.07, 0.12), (0.035, 0.15), (0.045, 0.17), (0.03, 0.17), (0, 0.13)], c=(x, top + 0.02, z), seg=16) for x, z in ((-0.68, 0.06), (0.2, 0.0))]), paint('#7a4a34', 'stone'), 0.6)
    it.add(J([ribbon((x, y, z), -h, 0.045, x * 9, 0.03, n=8) for x, y, z, h in ((-0.87, 1.0, 0.42, 0.35), (0.87, 1.15, -0.36, 0.4), (-0.3, 0.42, 0.385, 0.2), (0.0, 0.42, 0.385, 0.27), (-0.62, 0.42, 0.385, 0.16))]), paint(WEED, 'cloth', wash=0.9), 0.8)
    it.finish()


@recipe('street_lamp_dead')
def street_lamp_dead():
    it = Piece('street_lamp_dead', tris=2700, turn=(0, 0, 0.35), ghost_share=0.08)
    irn = rust('#4c5250')
    it.add(J([stone((-0.1 + dx, 0.03, dz), (0.3, 0.08, 0.3), rot=(rx, 0.2, rz), seed=i, rough=0.014) for i, (dx, dz, rx, rz) in enumerate(((-0.17, 0.17, 0.05, 0.12), (0.17, 0.15, -0.1, -0.05), (-0.16, -0.16, 0, 0.16), (0.17, -0.17, 0.04, 0.02)))]), paint(STONE, 'stone', dirt=0.6), 0.8)
    k0 = len(it.parts)
    it.add(lathe([(0, 0.02), (0.13, 0.02), (0.13, 0.08), (0.09, 0.1), (0.075, 0.2), (0.05, 0.23), (0.042, 0.28), (0.034, 0.34), (0.028, 0.86), (0.045, 0.88), (0.045, 0.91), (0.02, 0.93), (0, 0.93)], seg=16), irn, 1.0)
    it.add(J([limb((-0.13, 0.82, 0), (0.13, 0.82, 0), 0.013, 0.013, seg=8)] + [ball((s * 0.14, 0.82, 0), 0.022, sub=2) for s in (-1, 1)] + [tube([(s * 0.03, 0.7, 0), (s * 0.1, 0.72, 0), (s * 0.1, 0.8, 0)], 0.009, seg=6) for s in (-1, 1)]), irn, 0.6)
    # the lantern: four tapering panes
    y0, y1, r0, r1 = 0.95, 1.2, 0.075, 0.13
    corner = lambda i, y, r: (math.cos(i * math.pi / 2 + math.pi / 4) * r * 1.414, y, math.sin(i * math.pi / 2 + math.pi / 4) * r * 1.414)
    it.add(J([rod(corner(i, y0, r0), corner(i, y1, r1), 0.012, seg=6) for i in range(4)] + [beam(corner(i, y, r), corner(i + 1, y, r), 0.022) for i in range(4) for y, r in ((y0, r0), (y1, r1))]), irn, 1.0)
    roof = lathe([(0.21, 0), (0.215, 0.015), (0.09, 0.1), (0.06, 0.13), (0.03, 0.14), (0.02, 0.17), (0.026, 0.19), (0, 0.22)], c=(0, y1 + 0.01, 0), rot=(0, math.pi / 4, 0), seg=4)
    it.add(kit.shade_flat(roof), irn, 0.8)
    it.add(box((0, y0 - 0.005, 0), (0.15, 0.02, 0.15), bevel=0.004), irn, 0.4)
    water = lambda k, lo, hi: kit.shade_flat(lathe([(0, lo), ((r0 + (r1 - r0) * (lo - y0) / (y1 - y0)) * 1.414 * k, lo), ((r0 + (r1 - r0) * (hi - y0) / (y1 - y0)) * 1.414 * k, hi), (0, hi)], rot=(0, math.pi / 4, 0), seg=4))
    pane = water(0.95, y0 + 0.01, y1 - 0.045)
    it.ghost(pane, '#2f8f8c', top='#7fd0c4', alpha=0.36, rough=0.04, flat=True, glow=0.05)
    # and a fish that lives there now
    fish = [ball((0.015, 1.07, 0.0), 0.05, sq=(1.35, 0.85, 0.5), sub=2), plate([(0, 0), (-0.055, 0.045), (-0.045, -0.045)], 0.012, at=(-0.04, 1.07, 0))]
    it.add(kit.transform(J(fish), rot=(0, 0.4, 0.0)), lit(paint('#f08030', 'skin', rough=0.3, wash=0, edge=0, emit=1), 0.6), 0.6)
    f.tilt([p[0] for p in it.parts[k0:]] + [pane], (0.06, 0.2, -0.3), at=(-0.12, 0.0, 0.0))
    it.add(J([ribbon((x, y, z), -h, 0.04, x * 20 + y, 0.03, n=8) for x, y, z, h in ((0.1, 0.8, 0.06, 0.37), (0.24, 0.79, 0.07, 0.43), (0.0, 0.79, 0.08, 0.33))] + [ribbon((x, 0.02, z), h, 0.05, x * 20, 0.07, n=9) for x, z, h in ((-0.32, 0.2, 0.34), (-0.26, 0.28, 0.24), (0.12, -0.2, 0.3))]), paint(WEED, 'cloth', wash=0.9), 1.0)
    m, _ = mound((-0.06, 0, -0.02), 0.4, 0.38, 0.07, seed=6)
    it.add(m, paint('#77694e', 'stone', wash=0.7), 0.5)
    it.finish()


@recipe('house_door_prop')
def house_door_prop():
    it = Piece('house_door_prop', tris=3000, turn=(0, 0, 0.4))
    rock, worn = paint(STONE, 'stone', dirt=0.4), paint(PALE, 'stone', wash=0.95, dirt=0.3)
    low = stone((0, 0.055, 0.12), (0.9, 0.11, 0.58), seed=3, rough=0.014, bevel=0.025)
    up = stone((0.0, 0.16, -0.05), (0.76, 0.11, 0.42), seed=6, rough=0.012, bevel=0.025)
    for o, y in ((low, 0.13), (up, 0.23)):  # trodden hollow
        kit.deform(o, lambda p: (p[0], p[1] - 0.022 * math.exp(-(p[0] / 0.2) ** 2) * kit.smoothstep(y - 0.06, y - 0.02, p[1]), p[2]))
    it.add(low, worn, 0.9)
    it.add(up, worn, 0.9)
    # what stands of the doorway: one jamb, a hinge still on it, a little plaster and brick
    red = paint('#7a4a38', 'stone', wash=1.0)
    br = []
    for i in range(6):
        for j in range(2 if i < 4 else 1):
            x = -0.42 + (j - 0.5) * 0.0 - (0 if i % 2 else 0.0)
            br.append(box((-0.38 + (0.05 if i % 2 else 0), 0.045 + i * 0.09, -0.36 + j * 0.12 * 0), (0.2 if i % 2 else 0.24 - 0.02 * i, 0.08, 0.15), rot=(0, 0.04 * math.sin(i * 7), 0), bevel=0.01))
    it.add(J(br), red, 1.2)
    it.add(J([beam((-0.24, 0.2, -0.32), (-0.245, 0.78, -0.33), 0.07, 0.11), beam((0.3, 0.2, -0.32), (0.31, 0.31, -0.32), 0.07, 0.11)] + splinters((-0.245, 0.77, -0.33), (0, 1, 0), 0.04, 0.09, 7, 3) + splinters((0.31, 0.3, -0.32), (0, 1, 0), 0.04, 0.07, 6, 5)), paint('#3f6a5a', 'wood', wash=1.0, vary=0.16), 1.0)
    irn = iron(wash=1.0)
    it.add(J([box((-0.17, 0.58, -0.265), (0.13, 0.04, 0.012), rot=(0, 0, -0.3), bevel=0.004), rod((-0.21, 0.55, -0.265), (-0.21, 0.64, -0.265), 0.014, seg=8)]), irn, 0.4)
    # the scraper
    it.add(J([tube([(x, 0.1, 0.3), (x, 0.25, 0.3), (x + s * 0.03, 0.29, 0.3), (x + s * 0.045, 0.26, 0.3), (x + s * 0.025, 0.25, 0.3)], 0.012, seg=7) for x, s in ((0.18, -1), (0.38, 1))] + [box((0.28, 0.19, 0.3), (0.2, 0.05, 0.012), bevel=0.003)]), irn, 1.0)
    # the milk jug, still waiting, a pebble on its lid
    jug = [lathe([(0, 0), (0.075, 0), (0.092, 0.03), (0.09, 0.12), (0.055, 0.18), (0.05, 0.215), (0.066, 0.24), (0.055, 0.24), (0.042, 0.2), (0, 0.19)], seg=28), tube([(-0.05, 0.21, 0), (-0.12, 0.2, 0), (-0.125, 0.13, 0), (-0.085, 0.09, 0)], 0.012, seg=8)]
    kit.deform(jug[0], lambda p: (p[0] + 0.03 * kit.smoothstep(0.03, 0.07, p[0]) * kit.smoothstep(0.2, 0.24, p[1]) * kit.smoothstep(0.03, 0, abs(p[2])), p[1], p[2]))
    put(it, jug, (paint('#d8d2be', 'bone', wash=0.8, rough=0.3),) * 2, (1.0, 0.5), at=(-0.17, 0.205, 0.05), rot=(0, 0.4, 0))
    it.add(ring((-0.17, 0.3, 0.05), 0.0915, 0.007, seg=28, flat=2), paint('#2f5f92', 'paint'), 0.0)
    # a mat gone to weed, a starfish on the step
    it.add(sheet(lambda u, v: (0.17 + 0.3 * (u - 0.5), 0.222 + 0.005 * math.sin(u * 17 + v * 6) , -0.06 + 0.2 * (v - 0.5) + 0.01 * math.sin(u * 14)), 12, 8, 0.012), paint('#6a6a3a', 'fur', wash=1.0), 0.5)
    it.add(kit.transform(starfish(0.06), rot=(-math.pi / 2, 0, 0), at=(-0.3, 0.125, 0.32)), paint('#c4602c', 'leather', wash=0.9), 0.6)
    it.add(J([ribbon((x, 0.03, z), h, 0.05, x * 20, 0.05, n=8) for x, z, h in ((0.42, -0.25, 0.32), (0.4, -0.33, 0.22), (-0.45, 0.2, 0.2))]), paint(WEED, 'cloth', wash=0.9), 0.7)
    m, _ = mound((0.05, 0, -0.2), 0.4, 0.24, 0.17, seed=5)
    it.add(m, paint('#77694e', 'stone', wash=0.7), 0.5)
    it.finish()


@recipe('wreck_ribs')
def wreck_ribs():
    it = Piece('wreck_ribs', tris=4000, turn=(0, 0, 0.45))
    wood, dark = paint('#5e574a', 'wood', wash=1.0, dirt=0.4), paint('#4a4338', 'wood', wash=1.0, dirt=0.4)
    m, _ = mound((0, -0.01, 0), 0.92, 0.84, 0.13, seed=4, rough=0.35, n=44)
    it.add(m, paint(SAND, 'stone', wash=0.6, scale=0.8), 0.9)
    # the keel, rising to the stem
    it.add(tube([(-0.92, 0.1, 0.02), (-0.4, 0.1, 0.0), (0.3, 0.1, 0.0), (0.62, 0.16, 0.0), (0.82, 0.42, 0.0), (0.9, 0.86, 0.0)], [0.05, 0.06, 0.06, 0.06, 0.055, 0.04], seg=8, samples=5), dark, 1.0)
    # its ribs: some whole, some snapped
    keep = {(0, -1): 0.8, (0, 1): 0.45, (1, 1): 1.0, (1, -1): 0.95, (2, 1): 0.62, (2, -1): 1.0, (3, 1): 1.0, (3, -1): 0.9, (4, 1): 0.95, (4, -1): 0.55, (5, 1): 0.7, (5, -1): 1.0}
    ribs, stubs = [], []
    for (i, s), k in keep.items():
        x = -0.72 + i * 0.26
        w = 0.72 - 0.085 * abs(i - 1.6) ** 1.5
        h = 0.95 + 0.05 * i
        full = [(x, 0.1, 0), (x, 0.13, s * w * 0.5), (x + 0.01, 0.3, s * w * 0.93), (x + 0.02, 0.6, s * w * 1.05), (x + 0.03, h, s * w * 0.9)]
        N = 12
        fine = [kit.F(p) for p in kit._spline([kit.V(p) for p in full], 5)]
        cut_ = fine[:max(5, int(len(fine) * k))]
        ribs.append(tube(cut_, [0.045 - 0.018 * j / len(fine) for j in range(len(cut_))], seg=7, samples=1, sq=0.85))
        if k < 0.99:
            stubs += splinters(cut_[-1], sub(cut_[-1], cut_[-2]), 0.03, 0.1, 5, i + 3)
    it.add(kit.noise_displace(J(ribs), 0.01, 0.06, 3), wood, 2.4)
    it.add(J(stubs), wood, 0.7)
    # a few strakes that still hold
    strake = lambda x0, x1, s, y, z, dz: beam((x0, y, s * z), (x1, y + 0.02, s * (z + dz)), 0.11, 0.022, hint=(0, 0.25, 1))
    it.add(J([strake(-0.8, 0.12, -1, 0.42, 0.74, 0.0), strake(-0.5, 0.42, -1, 0.56, 0.765, -0.02), strake(-0.52, 0.38, 1, 0.3, 0.68, 0.01)]), dark, 1.0)
    # the mast, broken, across the ribs
    a, b = (-0.5, 0.17, 0.3), (0.34, 1.02, -0.42)
    it.add(J([f.log(a, b, 0.062, 4)] + splinters(b, sub(b, a), 0.05, 0.16, 8, 6)), paint('#7a684c', 'wood', wash=1.0), 1.0)
    it.add(J([ring(lerp(a, b, t), 0.068, 0.012, rot=(0.0, 0, 0), seg=18, flat=1.6) for t in ()] + [f.log((-0.22, 0.13, 0.55), (0.52, 0.14, 0.3), 0.034, 8)]), paint('#7a684c', 'wood', wash=1.0), 0.6)
    # a rag of sail and its rope
    it.add(sheet(lambda u, v: (lambda p: (p[0] + 0.05 * v + 0.02 * math.sin(v * 7), max(0.12, p[1] - 0.05 - 0.42 * v * (0.75 + 0.35 * math.sin(u * 8))), p[2] + 0.08 * v + 0.03 * math.sin(u * 9 + v * 3)))(lerp(a, b, 0.5 + 0.4 * u)), 16, 12, 0.008), paint('#a59c80', 'cloth', wash=1.0, vary=0.12), 1.0)
    it.add(tube([lerp(a, b, 0.93), (0.32, 0.6, -0.2), (0.42, 0.2, 0.05), (0.6, 0.12, 0.3), (0.45, 0.11, 0.55), (0.15, 0.12, 0.62)], 0.012, seg=5, samples=5), paint('#8a7a58', 'cloth'), 0.6)
    it.add(J([ribbon((x, y, z), -h, 0.05, x * 9, 0.03, n=7) for x, y, z, h in ((-0.44, 0.75, 0.73, 0.36), (0.08, 0.85, 0.72, 0.4), (-0.7, 0.7, -0.68, 0.3), (0.88, 0.7, 0.04, 0.3))]), paint(WEED, 'cloth', wash=0.9), 0.7)
    it.add(crust([((0.86 - 0.02 * i, 0.4 + 0.06 * i, 0.045), (0.2, 0.1, 1), 0.024) for i in range(4)], 3), paint('#d6d2c2', 'bone', wash=1.0), 0.0)
    it.finish()


def crate(size, seed=1, lid=True, gone=(), floor=True):
    """A slatted crate standing at the origin; `gone` lists missing slats as (side, index)."""
    w, h, d = size
    out = []
    rnd = random.Random(seed)
    n = 4
    for side, L in (('f', w), ('b', w), ('l', d), ('r', d)):
        for i in range(n):
            if (side, i) in gone:
                continue
            y, sh = h * (i + 0.5) / n, h / n - 0.012
            r = rnd.uniform(-0.02, 0.02)
            if side in 'fb':
                z = (d / 2) * (1 if side == 'f' else -1)
                out.append(box((0, y, z), (w, sh, 0.02), rot=(0, 0, r), bevel=0.005))
            else:
                x = (w / 2) * (1 if side == 'r' else -1)
                out.append(box((x, y, 0), (0.02, sh, d), rot=(r, 0, 0), bevel=0.005))
    for sx in (-1, 1):
        for sz in (-1, 1):
            out.append(box((sx * (w / 2 + 0.004), h / 2, sz * (d / 2 + 0.004)), (0.05, h + 0.01, 0.05), bevel=0.008))
    if floor:
        out.append(box((0, 0.012, 0), (w, 0.02, d)))
    if lid:
        out.append(f.boards((0, h + 0.01, 0), (w + 0.05, 0.022, d + 0.05), 4, seed=seed))
        out += [box((s * w * 0.32, h + 0.03, 0), (0.05, 0.02, d + 0.03), bevel=0.005) for s in (-1, 1)]
    return J(out)


@recipe('cargo_crates_wet')
def cargo_crates_wet():
    it = Piece('cargo_crates_wet', tris=4600, turn=(0, 0, 0.3))
    wet, dark = paint('#66583f', 'wood', wash=1.0, dirt=0.4), paint('#544a3a', 'wood', wash=1.0, dirt=0.4)
    swell = lambda o, w, h: kit.deform(o, lambda p: (p[0] * (1 + 0.09 * math.sin(math.pi * min(1, max(0, p[1] / h)))), p[1], p[2] * (1 + 0.09 * math.sin(math.pi * min(1, max(0, p[1] / h))))))
    # one whole but bloated, and a small one on it, askew
    a = swell(crate((0.5, 0.42, 0.48), 3), 0.5, 0.42)
    it.add(kit.transform(a, rot=(0, 0.12, 0), at=(-0.62, 0, -0.14)), wet, 1.2)
    it.add(kit.transform(crate((0.34, 0.26, 0.32), 5), rot=(0.0, -0.4, 0.05), at=(-0.65, 0.46, -0.13)), dark, 0.9)
    # the porcelain crate, its front burst
    b = crate((0.56, 0.44, 0.5), 8, lid=False, gone=(('f', 1), ('f', 2), ('f', 3), ('r', 3)))
    it.add(kit.transform(b, rot=(0, -0.1, 0), at=(0.07, 0, -0.16)), wet, 1.2)
    straw_c = paint('#a58f52', 'cloth', wash=0.9)
    m, top = mound((0.07, 0.03, 0.0), 0.36, 0.4, 0.27, seed=4, rough=0.4, power=0.6)
    it.add(m, paint('#7a683a', 'fur', wash=1.0), 0.7)
    rnd = random.Random(3)
    straws = []
    for _ in range(46):
        x, z, t = 0.07 + rnd.uniform(-0.28, 0.28), rnd.uniform(-0.2, 0.36), rnd.uniform(0, TAU)
        y = max(0.02, top(x, z)) + 0.015
        straws.append(tube([(x - math.cos(t) * 0.07, y, z - math.sin(t) * 0.07), (x, y + 0.02, z), (x + math.cos(t) * 0.07, y - 0.01, z + math.sin(t) * 0.07)], 0.0045, seg=4, samples=1))
    it.add(J(straws), straw_c, 1.0)
    white, blue = paint('#e2e4e0', 'gem', rough=0.15, wash=0.7), paint('#2a55a8', 'gem', rough=0.18)
    vase = lambda s: lathe([(0, 0), (0.045 * s, 0), (0.05 * s, 0.012 * s), (0.085 * s, 0.08 * s), (0.08 * s, 0.13 * s), (0.035 * s, 0.18 * s), (0.032 * s, 0.2 * s), (0.045 * s, 0.22 * s), (0.034 * s, 0.22 * s), (0.02 * s, 0.17 * s), (0, 0.16 * s)], seg=22)
    bowl = lambda s: lathe([(0, 0), (0.035 * s, 0), (0.038 * s, 0.012 * s), (0.08 * s, 0.05 * s), (0.092 * s, 0.075 * s), (0.084 * s, 0.075 * s), (0.03 * s, 0.022 * s), (0, 0.02 * s)], seg=22)
    band_ = lambda s: J([ring((0, y * s, 0), r * s, 0.006, seg=24, rseg=5, flat=1.6) for y, r in ((0.045, 0.068), (0.12, 0.082), (0.21, 0.04))] + [ball((math.cos(q) * 0.083 * s, 0.085 * s, math.sin(q) * 0.083 * s), 0.013 * s, sq=(1, 1.5, 1), sub=1) for q in [i / 8 * TAU for i in range(8)]])
    band_b = lambda s: J([ring((0, y * s, 0), r * s, 0.006, seg=24, rseg=5, flat=1.4) for y, r in ((0.03, 0.06), (0.068, 0.091))])
    ware, lines = [], []
    for kind, s, rot, at in (('v', 1.25, (0.35, 0, 0.2), (-0.05, 0.27, 0.02)), ('v', 1.0, (1.3, 0.6, 0), (0.2, 0.26, 0.12)), ('b', 1.0, (0.5, 0, -0.3), (0.1, 0.27, 0.17)), ('b', 1.05, (-0.2, 0, 0.35), (-0.14, 0.19, 0.24)), ('v', 1.1, (1.45, -0.7, 0), (0.3, 0.075, 0.36)), ('b', 1.0, (math.pi + 0.15, 0, 0), (0.0, 0.085, 0.4))):
        ware.append(kit.transform((vase if kind == 'v' else bowl)(s), rot=rot, at=at))
        lines.append(kit.transform((band_ if kind == 'v' else band_b)(s), rot=rot, at=at))
    shards = [kit.transform(plate([(0, 0), (0.06, 0.01), (0.03, 0.05)], 0.008), rot=(-1.5, i * 1.3, 0), at=(x, 0.015, z)) for i, (x, z) in enumerate(((0.16, 0.43), (-0.14, 0.4), (0.42, 0.4), (0.24, 0.44)))]
    it.add(J(ware + shards), white, 1.7)
    it.add(J(lines), blue, 0.0)
    # the tea crate, on its side, a black slide out of it
    c = crate((0.42, 0.44, 0.44), 12, lid=False, gone=(('f', 2),))
    it.add(kit.transform(c, rot=(1.35, 0.35, 0), at=(0.7, 0.24, -0.33)), dark, 1.1)
    t, ttop = mound((0.66, 0, 0.08), 0.24, 0.34, 0.27, seed=9, rough=0.5)
    tea = paint('#3a2c1a', 'fur', wash=1.0, vary=0.18, scale=0.7)
    it.add(kit.noise_displace(t, 0.02, 0.025, 4), tea, 1.0)
    it.add(J([ball((x, ttop(x, z) + 0.004, z), 0.016, sq=(1.6, 0.4, 0.8), rot=(0, i, 0), sub=1) for i, (x, _, z) in enumerate(scatter(26, 0.22, 0.3, 5, (0.66, 0, 0.1)))]), paint('#5f5a2a', 'cloth'), 0.8)
    it.add(J([box((0.36, 0.02, 0.24), (0.3, 0.02, 0.07), rot=(0, 0.6, 0.05), bevel=0.004), box((-0.4, 0.02, 0.32), (0.34, 0.02, 0.08), rot=(0, -0.3, 0), bevel=0.004)]), wet, 0.5)
    it.add(J([ribbon((x, 0.74 if x < -0.5 else 0.43, z), -h, 0.05, x * 9, 0.02, n=7) for x, z, h in ((-0.6, 0.04, 0.2), (-0.42, 0.13, 0.3), (-0.7, 0.13, 0.25))]), paint(WEED, 'cloth', wash=0.9), 0.5)
    it.finish()


@recipe('kelp_forest')
def kelp_forest():
    it = Piece('kelp_forest', tris=3000)
    it.add(heap([(0.0, 0.04, 0.02), (-0.24, 0.03, 0.14), (0.24, 0.04, -0.1), (0.14, 0.03, 0.26), (-0.18, 0.03, -0.22), (0.34, 0.03, 0.16), (-0.36, 0.02, -0.06)], 0.13, 3, n=14, sq=(1, 0.6, 1)), paint('#4f544c', 'stone', wash=1.0), 0.9)
    m, _ = mound((0, 0, 0), 0.4, 0.38, 0.05, seed=3)
    it.add(m, paint(SAND, 'stone', wash=0.6), 0.5)
    rnd = random.Random(12)
    greens = [paint('#7c9434', 'skin', rough=0.35, wash=0.7, vary=0.16), paint('#9a9a34', 'skin', rough=0.35, wash=0.7, vary=0.16), paint('#5f8238', 'skin', rough=0.35, wash=0.7, vary=0.16)]
    roots = [(-0.02, 0.0), (0.22, -0.12), (-0.22, 0.12)]
    for g, (bx, bz) in enumerate(roots):
        mv = f'kelp{g + 1}'
        it.pivot(mv, (bx, 0.05, bz))
        parts, bulbs = [], []
        for i in range(3):
            a0 = i * 2.1 + g
            x, z = bx + math.cos(a0) * 0.085, bz + math.sin(a0) * 0.085
            H = (1.32, 1.05, 0.85)[i] - 0.08 * g
            at = lambda t, x=x, z=z, a0=a0, H=H: (x + 0.07 * math.sin(t * 5 + a0) * (0.3 + t) + 0.05 * math.cos(a0) * t, 0.04 + H * t, z + 0.07 * math.cos(t * 4.4 + a0 * 1.3) * (0.3 + t) + 0.04 * math.sin(a0) * t)
            parts.append(tube([at(j / 10) for j in range(11)], [0.013 - 0.008 * j / 10 for j in range(11)], seg=5, samples=2))
            q, w = a0 + 0.6, 0.15 - 0.02 * i  # one broad strap, ruffled along both edges
            def strap(u, v, at=at, q=q, w=w):
                p, e = at(0.03 + 0.97 * v), (u - 0.5) * 2
                t = q + v * 1.5
                k = w * 0.5 * math.sin(math.pi * min(1, 0.1 + 0.9 * v)) ** 0.6
                ruff = 0.022 * abs(e) ** 2 * math.sin(v * 34 + (e > 0) * 2)
                return (p[0] + math.cos(t) * k * e - math.sin(t) * ruff, p[1], p[2] + math.sin(t) * k * e + math.cos(t) * ruff)
            parts.append(sheet(strap, 6, 34, 0.005))
            for j in range(4):  # side blades, each with a float at its foot
                t = 0.22 + 0.2 * j
                p, b = at(t), a0 + j * 2.6
                L, bw = 0.36 * (1.1 - 0.45 * t), 0.085
                dx, dz = math.cos(b), math.sin(b)
                bulbs.append(ball(add(p, (dx * 0.03, 0.008, dz * 0.03)), 0.022, sq=(1, 1.3, 1), sub=1))
                parts.append(sheet(lambda u, v: (p[0] + dx * (0.03 + L * 0.6 * v) - dz * (u - 0.5) * bw * math.sin(math.pi * min(1, 0.12 + 0.88 * v)) ** 0.7, p[1] + L * (1.0 * v - 0.45 * v * v) + 0.014 * math.sin(v * 11 + u * 3), p[2] + dz * (0.03 + L * 0.6 * v) + dx * (u - 0.5) * bw * math.sin(math.pi * min(1, 0.12 + 0.88 * v)) ** 0.7), 2, 9, 0.004))
        it.add(J(parts), greens[g], 2.0, move=mv)
        it.add(J(bulbs), paint('#a89a3a', 'skin', rough=0.3), 0.6, move=mv)
    it.add(kit.transform(starfish(0.06), rot=(-1.3, 0, 0), at=(0.17, 0.12, 0.3)), paint('#c4602c', 'leather', wash=0.9), 0.5)
    it.finish()


@recipe('diving_bell')
def diving_bell():
    it = Piece('diving_bell', tris=3300, turn=(0, 0, 0.35))
    bronze, dark = paint('#8f7436', 'metal', rough=0.42, wash=1.0, vary=0.18), rust('#5a463c')
    green = paint('#4f8a72', 'metal', rough=0.6, metal=0.4, wash=1.0)
    k0 = len(it.parts)
    prof = [(0.4, 0.0), (0.425, 0.0), (0.43, 0.05), (0.4, 0.07), (0.385, 0.3), (0.36, 0.55), (0.31, 0.72), (0.2, 0.84), (0.08, 0.88), (0, 0.885)]
    body = lathe(prof + [], seg=44)
    it.add(body, bronze, 1.4)
    R = lambda y: kit.curve([(p[1], p[0]) for p in prof[2:]], y)
    it.add(J([ring((0, y, 0), R(y) + 0.004, 0.016, seg=44, flat=2.0, rseg=6) for y in (0.09, 0.42, 0.68)] + [tube([(math.cos(a) * (R(y) + 0.008), y, math.sin(a) * (R(y) + 0.008)) for y in (0.08, 0.3, 0.55, 0.7, 0.8, 0.87)], 0.014, seg=6, samples=3) for a in (0.35, 0.35 + math.pi / 2, 0.35 + math.pi, 0.35 - math.pi / 2)]), dark, 1.6)
    dots = [(math.cos(a) * (R(y) + 0.018), y, math.sin(a) * (R(y) + 0.018)) for y in (0.09, 0.42, 0.68) for a in [i / 22 * TAU for i in range(22)]]
    it.add(rivets(dots, 0.013), bronze, 0.0)
    # the window
    a, y = 0.0, 0.54
    c = (0, y, R(y) + 0.012)
    tilt_ = lambda o: kit.transform(o, rot=(-0.16, 0, 0), at=c)
    it.add(tilt_(J([ring((0, 0, 0), 0.095, 0.022, rot=(math.pi / 2, 0, 0), seg=30)] + [ball((math.cos(q) * 0.095, math.sin(q) * 0.095, 0.02), 0.012, sub=2) for q in [i / 8 * TAU for i in range(8)]])), bronze, 1.0)
    it.add(tilt_(ball((0, 0, -0.01), 0.088, sq=(1, 1, 0.3))), paint('#1f4f58', 'gem', rough=0.05, vary=0.15), 0.6)
    it.add(tilt_(J([rod((-0.085, 0, 0.025), (0.085, 0, 0.025), 0.007, seg=6), rod((0, -0.085, 0.025), (0, 0.085, 0.025), 0.007, seg=6)])), dark, 0.4)
    it.add(J([tube([(s * 0.28, 0.24, 0.27), (s * 0.31, 0.28, 0.33), (s * 0.2, 0.28, 0.4), (s * 0.17, 0.24, 0.36)], 0.014, seg=7) for s in (-1, 1)]), dark, 0.5)
    # verdigris run down from the rivets
    it.add(J([tube([(math.sin(q) * (R(y0 - j * 0.03) + 0.003), y0 - j * 0.03, math.cos(q) * (R(y0 - j * 0.03) + 0.003)) for j in range(6)], [0.016, 0.014, 0.011, 0.009, 0.006, 0.003], seg=5, samples=1) for q, y0 in ((0.5, 0.66), (0.9, 0.4), (-0.6, 0.4), (-0.35, 0.66), (-1.1, 0.66), (1.3, 0.66), (-0.9, 0.39))]), green, 0.0)
    # its shackle and chain, falling slack over the back shoulder
    it.add(ring((0, 0.94, 0), 0.06, 0.018, rot=(math.pi / 2, 0, 0), seg=22), dark, 0.6)
    f.tilt([p[0] for p in it.parts[k0:]], (0.0, 0, 0.1), at=(0.0, 0.05, -0.02))
    it.add(chain([(-0.09, 1.02, -0.02), (-0.02, 1.08, 0.0), (0.12, 0.96, 0.02), (0.3, 0.75, 0.06), (0.38, 0.5, 0.1), (0.42, 0.2, 0.15), (0.41, 0.035, 0.22), (0.3, 0.03, 0.4), (0.06, 0.03, 0.43), (-0.12, 0.03, 0.42)], 0.095, 0.062, 0.0135), dark, 1.7)
    it.add(J([stone((-0.3, 0.02, 0.1), (0.16, 0.05, 0.5), seed=4)]), paint(DARK, 'stone'), 0.4)
    it.add(crust([((math.sin(q) * 0.43, 0.09 + 0.05 * (i % 3), math.cos(q) * 0.42), (math.sin(q), 0.1, math.cos(q)), 0.02 + 0.006 * (i % 4)) for i, q in enumerate([-0.2 - 0.13 * j for j in range(9)])], 4), paint('#d6d2c2', 'bone', wash=1.0), 0.8)
    it.finish()


@recipe('octopus_jar')
def octopus_jar():
    it = Piece('octopus_jar', tris=3600, turn=(0, 0, 0.35))
    clay, line = paint('#a8623c', 'stone', wash=0.9, vary=0.12), paint('#3a2620', 'stone', wash=0.6)
    k0 = len(it.parts)
    jar = lathe([(0, 0.0), (0.1, 0.0), (0.15, 0.05), (0.27, 0.22), (0.335, 0.42), (0.325, 0.58), (0.23, 0.72), (0.15, 0.79), (0.14, 0.86), (0.175, 0.92), (0.2, 0.93), (0.195, 0.96), (0.155, 0.96), (0.12, 0.88), (0.11, 0.8), (0, 0.79)], seg=44)
    kit.noise_displace(kit.subdiv(jar, 1), 0.007, 0.12, 3)
    it.add(jar, clay, 1.5)
    it.add(rod((0, 0.85, 0), (0, 0.88, 0), 0.115, seg=22), paint('#0e1212', 'cloth', wash=0), 0.3)
    it.add(J([tube([(s * 0.14, 0.86, 0), (s * 0.27, 0.87, 0), (s * 0.31, 0.77, 0), (s * 0.27, 0.65, 0)], [0.028, 0.026, 0.026, 0.032], seg=10) for s in (-1,)] + [tube([(0.14, 0.86, 0), (0.2, 0.87, 0)], [0.028, 0.022], seg=8), tube([(0.27, 0.65, 0), (0.29, 0.7, 0)], [0.032, 0.022], seg=8)]), clay, 0.8)
    # painted waves and a band of keys
    waves = [tube([(math.cos(a) * 0.338, 0.45 + 0.028 * math.sin(a * 12), math.sin(a) * 0.338) for a in [i / 72 * TAU for i in range(73)]], 0.008, seg=5, samples=1)] + [ring((0, y, 0), r, 0.007, seg=44, rseg=5) for y, r in ((0.52, 0.337), (0.38, 0.327), (0.68, 0.262))]
    it.add(J(waves), line, 0.0)
    it.add(tube([(0.2, 0.62, 0.23), (0.17, 0.5, 0.295), (0.21, 0.4, 0.26), (0.17, 0.28, 0.24)], 0.006, seg=5), line, 0.0)
    f.tilt([p[0] for p in it.parts[k0:]], (0.05, 0.3, -0.09), at=(-0.03, 0.04, -0.03))
    # sand banked round its foot, a broken neighbour
    m, _ = mound((0, 0, 0), 0.43, 0.41, 0.15, seed=5)
    it.add(m, paint(SAND, 'stone', wash=0.6), 0.7)
    it.add(J([sheet(lambda u, v: (-0.33 + 0.2 * (u - 0.5), 0.05 + 0.07 * math.sin(u * 3.1), 0.32 + 0.16 * (v - 0.5) + 0.03 * math.sin(u * 5)), 8, 4, 0.018)]), clay, 0.4)
    it.add(J([ball((x, 0.05, z), 0.03, sq=(1.2, 0.7, 1), sub=2) for x, z in ((0.3, 0.32), (0.36, 0.24))]), paint('#d8cfc0', 'bone', rough=0.35), 0.4)
    # the arm: out of the mouth, over the lip, its tip curled
    skin = paint('#b0483a', 'skin', rough=0.28, wash=0.9, vary=0.16)
    lip = (0.12, 0.96, 0.06)
    it.pivot('arm', lip)
    path = [(0.05, 0.86, 0.02), (0.08, 0.97, 0.05), (0.15, 1.03, 0.1), (0.22, 0.97, 0.16), (0.25, 0.84, 0.2), (0.265, 0.72, 0.235), (0.3, 0.64, 0.25), (0.35, 0.65, 0.25), (0.355, 0.7, 0.245), (0.325, 0.71, 0.245)]
    rad = [0.045, 0.043, 0.04, 0.037, 0.033, 0.028, 0.022, 0.017, 0.012, 0.005]
    it.add(tube(path, rad, seg=12, samples=5), skin, 1.3, move='arm')
    suck = []
    for i in range(3, 27):
        t = i / 30
        p = kit.on_path(path, t)
        j = min(len(path) - 2, int(t * (len(path) - 1)))
        d = kit.norm(sub(path[j + 1], path[j]))
        side = kit.norm(kit.cross(d, kit.norm(kit.cross(d, (0.8, 0.2, 0.55) if i < 16 else (0, 0, 1)))))
        r = kit.curve([(k / 9, v) for k, v in enumerate(rad)], t)
        for q in (-1, 1):
            across = kit.norm(kit.cross(d, side))
            suck.append(ball(add(p, add(mul(side, r * 0.8), mul(across, q * r * 0.45))), r * 0.3, sub=1))
    it.add(J(suck), paint('#e0b8a0', 'skin', rough=0.3), 0.0, move='arm')
    # a second tip only just shows, and an eye in the dark
    it.add(tube([(-0.05, 0.86, 0.02), (-0.09, 0.98, 0.03), (-0.13, 1.03, 0.05), (-0.17, 1.0, 0.07)], [0.03, 0.026, 0.019, 0.007], seg=9), skin, 0.6)
    it.finish()


# ---------------------------------------------------------------- M. ruined halls


def weld(o, d=1e-4):
    """Closes the seam of a sheet that goes all the way round."""
    bm = bmesh.new()
    bm.from_mesh(o.data)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=d)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(o.data)
    bm.free()
    return o


def visage(smile=0.0, closed=True, nu=150, nv=140):
    """A carved head looking along z, its half height about 1, without hair or ears."""
    W = [(-1, 0.03), (-0.97, 0.2), (-0.86, 0.36), (-0.62, 0.52), (-0.3, 0.65), (0, 0.72), (0.4, 0.76), (0.7, 0.68), (0.95, 0.4), (1.06, 0.03)]
    D = [(-1, 0.03), (-0.97, 0.3), (-0.86, 0.5), (-0.62, 0.58), (-0.3, 0.63), (0, 0.67), (0.4, 0.76), (0.7, 0.68), (0.95, 0.42), (1.06, 0.03)]

    def at(u, v):
        a, y = u * TAU + math.pi, -1 + 2.06 * (0.5 - 0.5 * math.cos(v * math.pi))
        c = math.cos(a)
        z = c * kit.curve(D, y) if c > 0 else c * kit.curve([(-1, 0.03), (-0.7, 0.35), (-0.2, 0.7), (0.4, 0.84), (0.95, 0.42), (1.06, 0.03)], y)
        return (math.sin(a) * kit.curve(W, y), y, z)
    o = kit.smooth(weld(sheet(at, nu, nv, 0.0)), 0.6, 14)
    g = lambda x, y, sx, sy: math.exp(-(x / sx) ** 2 - (y / sy) ** 2)
    S = kit.smoothstep

    def carve(p):
        x, y, z = p
        if z < 0.05:
            return p
        q, k = abs(x), S(0.05, 0.3, z)
        t = S(0.3, -0.16, y)
        d = (0.05 + 0.2 * t) * math.exp(-(x / (0.065 + 0.05 * t)) ** 2) * S(-0.27, -0.17, y) * S(0.46, 0.22, y)
        d += 0.075 * g(q - 0.1, y + 0.165, 0.05, 0.05)
        d += -0.14 * g(q - 0.29, y - 0.1, 0.2, 0.12) + 0.105 * g(q - 0.3, y - 0.065, 0.125, 0.075)
        d += 0.07 * g(q - 0.3, y - 0.27 + 0.25 * (q - 0.3) ** 2, 0.24, 0.05)
        lid = y - 0.02 - 0.5 * (q - 0.3) ** 2
        d -= (0.045 if closed else 0.02) * g(q - 0.3, lid, 0.13, 0.017) + 0.035 * g(q - 0.3, y - 0.15 + 0.6 * (q - 0.3) ** 2, 0.15, 0.016)
        d += 0.045 * g(q - 0.42, y + 0.14, 0.18, 0.15)
        m = y - smile * (x * x - 0.02)
        d += 0.1 * g(x, m + 0.43, 0.19, 0.042) + 0.105 * g(x, m + 0.56, 0.15, 0.05) - 0.1 * g(x, m + 0.492, 0.25, 0.02)
        d += -0.05 * g(q - 0.27, m + 0.48, 0.045, 0.06) - 0.04 * g(x, m + 0.68, 0.16, 0.04) - 0.025 * g(x, y + 0.33, 0.035, 0.05)
        d += 0.05 * g(x, y + 0.84, 0.17, 0.1) + (0.05 * smile * g(q - 0.4, y + 0.3, 0.13, 0.13))
        return (x, y, z + d * k)
    return kit.deform(o, carve)


@recipe('colossus_head')
def colossus_head():
    it = Piece('colossus_head', tris=5200, turn=(0, 0, 0.3))
    rock = paint('#8d8676', 'stone', wash=1.0, dirt=0.2)
    parts = [visage()]
    parts.append(limb((0, -0.6, -0.2), (0, -1.2, -0.22), 0.44, 0.46))
    for s in (-1, 1):  # ears: a rim round a hollow
        parts += [tube([(s * 0.72, 0.26, -0.02), (s * 0.84, 0.3, -0.12), (s * 0.88, 0.12, -0.2), (s * 0.82, -0.08, -0.14), (s * 0.73, -0.2, -0.02)], [0.05, 0.07, 0.07, 0.06, 0.07], seg=8), ball((s * 0.71, 0.05, -0.08), 0.14, sq=(0.6, 1.4, 1))]
    # a fillet round the brow, curls under and over it
    rnd = random.Random(4)
    parts.append(ring((0, 0.5, -0.1), 0.765, 0.055, sq=1.02, rot=(-0.12, 0, 0), seg=40, flat=1.6))
    for i in range(13):
        a = -1.45 + 2.9 * i / 12
        parts.append(ball((math.sin(a) * 0.72, 0.4 + 0.05 * (i % 2), -0.08 + math.cos(a) * 0.74), 0.125, sub=2))
    for row, (y, r, n) in enumerate(((0.68, 0.66, 14), (0.86, 0.47, 10), (0.98, 0.2, 5))):
        for i in range(n):
            a = (i + 0.5 * (row % 2)) / n * TAU
            parts.append(ball((math.sin(a) * r, y + rnd.uniform(-0.02, 0.02), -0.14 + math.cos(a) * r), 0.15, sub=2))
    for i in range(12):
        a = 1.75 + 2.8 * i / 11
        for y, r in ((0.25, 0.74), (0.0, 0.73), (-0.25, 0.64)):
            parts.append(ball((math.sin(a) * r, y + 0.06 * (i % 2), -0.14 + math.cos(a) * r), 0.135, sub=2))
    o = kit.fuse(parts, 0.017, 0)
    for s in (-1, 1):
        kit.inflate(o, (s * 0.8, 0.08, -0.06), 0.12, -0.08)
    kit.noise_displace(o, 0.02, 0.4, 3)
    kit.noise_displace(o, 0.009, 0.06, 8)
    # the break of the neck, and a chip out of the nose
    kit.cut(o, boulder((0.06, -1.32, -0.2), 0.55, sq=(1.2, 0.55, 1.2), seed=5, n=22))
    kit.cut(o, boulder((0.1, -0.2, 0.98), 0.1, seed=9))
    mark = ball((0.82, 0.1, -0.08), 0.02, sub=1)
    for q in (o, mark):  # down on one cheek, the face turned up to whoever comes in
        kit.transform(q, rot=(0, 0, 1.3), scale=0.68)
        kit.transform(q, rot=(-0.62, 0, 0))
        kit.transform(q, rot=(0, 0.14, 0), at=(-0.1, 0.46, -0.05))
        kit.deform(q, lambda p: (p[0], max(0.0, p[1]), p[2]))
    ear = kit.F(kit.coords(mark).mean(axis=0))
    kit.delete(mark)
    top = lambda x, z: on_top(o, x, z)
    spots = [(top(x, z), r) for x, z, r in ((0.3, -0.3, 0.08), (-0.45, -0.1, 0.11), (0.58, -0.05, 0.08), (-0.62, 0.1, 0.07))]
    it.add(o, rock, 2.4)
    # its ear is now the highest place about: a nest in it, three eggs and a bird
    twigs = []
    for i in range(44):
        a, r = i * 2.4, 0.095 + 0.035 * rnd.random()
        h = rnd.uniform(0.0, 0.07)
        p = (ear[0] + math.cos(a) * r, ear[1] + h + 0.0, ear[2] + math.sin(a) * r)
        t = a + 1.57 + rnd.uniform(-0.5, 0.5)
        twigs.append(tube([add(p, (-math.cos(t) * 0.07, -0.01, -math.sin(t) * 0.07)), add(p, (0, 0.012, 0)), add(p, (math.cos(t) * 0.07, rnd.uniform(-0.01, 0.03), math.sin(t) * 0.07))], 0.006, seg=4, samples=1))
    it.add(J(twigs), paint('#7a5c38', 'wood', wash=1.0), 1.0)
    it.add(ball((ear[0], ear[1] + 0.0, ear[2]), 0.1, sq=(1, 0.4, 1)), paint('#4f3c26', 'fur'), 0.4)
    it.add(J([ball((ear[0] + dx, ear[1] + 0.05, ear[2] + dz), 0.024, sq=(1, 1.25, 1), sub=2) for dx, dz in ((0.03, 0.03), (-0.02, 0.035), (0.0, -0.01))]), paint('#a8d0d8', 'bone', wash=0.4), 0.5)
    b = (ear[0] - 0.1, ear[1] + 0.13, ear[2] - 0.04)
    bird = [ball(b, 0.05, sq=(1.45, 0.95, 0.9), rot=(0, 0.3, 0.25)), ball(add(b, (0.06, 0.05, -0.01)), 0.032), limb(add(b, (-0.05, -0.005, 0.0)), add(b, (-0.15, 0.0, 0.02)), 0.022, 0.012, sq=0.5, hint=(0, 1, 0)), spike(add(b, (0.085, 0.05, -0.01)), (1, 0.1, -0.1), 0.03, 0.01, 5)] + [limb(add(b, (0.0, -0.04, z)), add(b, (0.0, -0.09, z)), 0.005, 0.005, seg=5, rings=2) for z in (-0.015, 0.015)]
    it.add(J(bird), paint('#3a4250', 'fur', wash=0.9), 0.9)
    # where it fell
    it.add(heap([(0.78, 0.05, 0.3), (0.86, 0.05, -0.2), (0.7, 0.04, 0.55), (-0.75, 0.05, 0.5), (-0.86, 0.05, 0.1), (0.2, 0.04, 0.8), (-0.35, 0.04, 0.78), (0.5, 0.04, 0.74), (-0.7, 0.05, -0.6)], 0.09, 4, n=12), rock, 1.0)
    f.moss(it, spots)
    it.finish()


NUMERALS = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX']


def numeral(text, h, r):
    """A Roman numeral as strokes in the x-z plane, its foot towards +z."""
    out, x = [], 0.0
    step = {'I': 0.3, 'V': 0.62, 'X': 0.62}
    total = sum(step[c] for c in text) * h
    x = -total / 2
    for c in text:
        w = step[c] * h
        m, d = x + w / 2, w * 0.36
        if c == 'I':
            out.append(tube([(m, 0, -h / 2), (m, 0, h / 2)], r, seg=5, samples=1))
        elif c == 'V':
            out += [tube([(m + s * d, 0, -h / 2), (m, 0, h / 2)], r, seg=5, samples=1) for s in (-1, 1)]
        else:
            out += [tube([(m + s * d, 0, -h / 2), (m - s * d, 0, h / 2)], r, seg=5, samples=1) for s in (-1, 1)]
        x += w
    return J(out)


@recipe('fallen_arch')
def fallen_arch():
    it = Piece('fallen_arch', tris=4200, turn=(0, 0, 0.3))
    it.VIEW = (0.0, -1.0, 0.85)
    rock, pale, ink = paint(STONE, 'stone', wash=0.95), paint(PALE, 'stone', wash=0.95), paint('#1c1714', 'cloth', wash=0)
    rnd = random.Random(8)
    n = 9
    blocks, signs = [], []
    R0, R1 = 0.5, 0.88
    key = None
    for i in range(n):
        a = math.pi * (1 - (i + 0.5) / n)
        half = math.pi / n / 2 * 0.93
        inner, outer = R0 - (0.02 if i == 4 else 0), R1 + (0.05 if i == 4 else 0)
        pts = [(math.sin(t) * r, math.cos(t) * r) for r, ts in ((outer, (-half, -half / 2, 0, half / 2, half)), (inner, (half, 0, -half))) for t in ts]
        o = plate(pts, 0.24, rot=(-math.pi / 2, 0, 0), bevel=0.012)
        kit.remesh(o, 0.016, 1)
        kit.noise_displace(o, 0.016, 0.08, i + 3)
        kit.noise_displace(o, 0.008, 0.03, i + 9)
        sign = kit.transform(numeral(NUMERALS[i], 0.12, 0.009), at=(0, 0.121, -(R0 + R1) / 2))
        # squashed to the depth of its tiles: laid out as a flat ellipse, the crown at the back
        drop = 0.0 if i != 6 else 0.05
        r = (rnd.uniform(-0.05, 0.05) - 0.1 * math.sin(a), 0, rnd.uniform(-0.05, 0.05))
        # the crown rides up on rubble
        y = 0.13 + 0.13 * math.sin(a) ** 2 + (0.1 if i == 6 else 0)
        turn = math.pi / 2 - a
        for q in (o, sign):
            kit.transform(q, rot=(0, 0, 0), at=(0, 0, 0.0))
            kit.transform(q, rot=r, pivot=(0, 0, -(R0 + R1) / 2))
            if i == 6:
                kit.transform(q, rot=(0.0, 0.12, -0.35), pivot=(0, 0, -(R0 + R1) / 2))
            kit.transform(q, rot=(0, -turn, 0), scale=(1, 1, 1))
            kit.deform(q, lambda p: (p[0], p[1], p[2] * 0.93))
            kit.transform(q, at=(0, y, 0.38))
        if i == 4:
            key = o
        else:
            blocks.append(o)
        signs.append(sign)
    it.add(J(blocks), rock, 2.0)
    it.add(key, pale, 0.9)
    it.add(J(signs), ink, 0.0)
    it.add(heap([(0.0, 0.05, -0.25), (0.3, 0.05, -0.2), (-0.32, 0.05, -0.18), (0.1, 0.03, 0.05), (-0.1, 0.03, 0.2), (0.24, 0.04, 0.16), (0.3, 0.03, 0.34), (-0.22, 0.03, 0.02)], 0.065, 5, n=11), rock, 0.9)
    f.moss(it, [((-0.62, 0.3, -0.12), 0.08), ((0.7, 0.27, 0.16), 0.07), ((-0.76, 0.26, 0.33), 0.06), ((0.1, 0.4, -0.38), 0.05)])
    it.add(J([tube([(x, 0, z), (x + dx, h, z + 0.01), (x + dx * 2.4, h * 1.5, z + 0.03)], [0.007, 0.005, 0.001], seg=4, samples=2) for x, z, dx, h in ((0.02, 0.1, 0.02, 0.12), (0.04, 0.12, 0.04, 0.09), (-0.01, 0.12, -0.03, 0.11), (-0.3, 0.2, 0.03, 0.1), (-0.32, 0.22, -0.02, 0.12), (0.38, 0.06, 0.02, 0.1), (0.4, 0.05, -0.03, 0.12))]), paint('#7a8438', 'cloth'), 0.6)
    it.finish()


def leaf5(s):
    """An ivy leaf lying in the x-y plane, its stalk at the origin."""
    return plate([(0, 0), (0.45 * s, -0.12 * s), (0.42 * s, 0.35 * s), (0.18 * s, 0.5 * s), (0, 1.0 * s), (-0.18 * s, 0.5 * s), (-0.42 * s, 0.35 * s), (-0.45 * s, -0.12 * s)], 0.1 * s)


@recipe('ivy_pillar')
def ivy_pillar():
    it = Piece('ivy_pillar', tris=3250)
    rock = paint('#968f80', 'stone', wash=1.0, dirt=0.2)
    it.add(stone((0, 0.06, 0), (0.7, 0.12, 0.7), seed=4, rough=0.014), rock, 0.6)
    # hollow flutes with sharp ridges, over the shaft only
    flute = lambda o: kit.deform(o, lambda p: (lambda k: (p[0] * k, p[1], p[2] * k))(1 - (0.13 * abs(math.sin(math.atan2(p[2], p[0]) * 7)) ** 0.7 if p[1] > 0.23 else 0)))
    rows = lambda r0, y0, r1, y1, n: [(r0 + (r1 - r0) * k / n, y0 + (y1 - y0) * k / n) for k in range(n + 1)]
    low = flute(lathe([(0, 0.1), (0.29, 0.1), (0.305, 0.125), (0.29, 0.155), (0.262, 0.17), (0.262, 0.19), (0.245, 0.215)] + rows(0.238, 0.235, 0.232, 0.645, 14) + [(0.222, 0.657), (0, 0.657)], seg=112))
    up = flute(lathe([(0, 0.662), (0.219, 0.662)] + rows(0.229, 0.674, 0.22, 1.2, 18) + [(0, 1.2)], seg=112))
    kit.noise_displace(low, 0.008, 0.08, 2)
    kit.noise_displace(up, 0.008, 0.08, 5)
    kit.cut(up, kit.transform(box((0, 0.3, 0), (1, 0.6, 1)), rot=(0.25, 0.4, 0.42), at=(0, 1.02, 0)))
    up = kit.noise_displace(kit.remesh(up, 0.009, 0), 0.02, 0.07, 9)
    kit.transform(up, rot=(0.03, 0.2, -0.05), pivot=(0, 0.66, 0), at=(0.035, 0.0, 0.01))
    it.add(low, rock, 1.5)
    it.add(up, rock, 1.5)
    it.add(J([tube([(0.07, 0.64, 0.225), (0.02, 0.52, 0.23), (0.07, 0.42, 0.225), (0.03, 0.3, 0.232)], [0.012, 0.01, 0.007, 0.002], seg=5), tube([(0.05, 0.68, 0.235), (0.1, 0.8, 0.22), (0.07, 0.92, 0.235)], [0.011, 0.008, 0.002], seg=5)]), paint('#17130f', 'cloth', wash=0), 0.0)
    rnd = random.Random(6)
    vines, spots = [], []
    for k, (a0, turns, top, dirn) in enumerate(((0.6, 0.85, 1.08, 1), (2.6, 0.7, 0.9, -1), (4.4, 0.55, 1.0, 1))):
        pts = []
        for j in range(17):
            t = j / 16
            y = 0.1 + (top - 0.1) * t
            a = a0 + dirn * turns * TAU * t + 0.22 * math.sin(t * 9 + k)
            r = 0.25 + 0.06 * max(0, 0.2 - y) / 0.1 + (0.02 if y > 0.66 else 0)
            pts.append((math.cos(a) * r + (0.035 if y > 0.66 else 0), y, math.sin(a) * r))
            for _ in range(3):
                b = a + rnd.uniform(-0.32, 0.32)
                yy = y + rnd.uniform(-0.07, 0.07)
                spots.append((b, max(0.13, yy), r + rnd.uniform(0.0, 0.035)))
        vines.append(tube(pts, [0.022 - 0.014 * j / 16 for j in range(17)], seg=6, samples=2))
    it.add(J(vines), paint('#4d3a29', 'wood', wash=1.0), 1.2)
    sets = [[], []]
    one = leaf5(1.0)
    for i, (a, y, r) in enumerate(spots):
        s = rnd.uniform(0.09, 0.135)
        o = kit.transform(kit.copy(one), scale=s, rot=(0, 0, math.pi + rnd.uniform(-0.8, 0.8)))
        kit.transform(o, rot=(rnd.uniform(-0.75, -0.15), 0, 0))
        sets[i % 3 == 0].append(kit.transform(o, rot=(0, math.pi / 2 - a, 0), at=(math.cos(a) * r + (0.035 if y > 0.66 else 0), y + s * 0.5, math.sin(a) * r)))
    kit.delete(one)
    it.add(J(sets[0]), paint('#3f6a2c', 'cloth', wash=0.8, vary=0.16), 2.2)
    it.add(J(sets[1]), paint('#6a8f3a', 'cloth', wash=0.8, vary=0.16), 2.2)
    fl = []
    for a, y, r in spots[4::7]:
        c = (math.cos(a) * (r + 0.035) + (0.035 if y > 0.66 else 0), y, math.sin(a) * (r + 0.035))
        fl.append(kit.aim(J([ball((math.cos(q) * 0.018, 0.0, math.sin(q) * 0.018), 0.013, sq=(1, 0.5, 1), sub=1) for q in [j / 5 * TAU for j in range(5)]]), (math.cos(a), 0.4, math.sin(a)), c))
    it.add(J(fl), paint('#f2efe0', 'cloth', wash=0.2), 0.9)
    it.add(heap([(0.36, 0.04, 0.2), (0.28, 0.03, 0.36), (-0.36, 0.03, 0.3), (0.4, 0.03, -0.1)], 0.055, 3, n=11), rock, 0.6)
    it.finish()


@recipe('fallen_bell')
def fallen_bell():
    it = Piece('fallen_bell', tris=3200, turn=(0, 0, 0.35))
    rock = paint(STONE, 'stone', dirt=0.3)
    bronze = paint('#80683a', 'metal', rough=0.46, wash=1.0, vary=0.18)
    prof = [(0, 0.84), (0.1, 0.83), (0.18, 0.79), (0.215, 0.7), (0.235, 0.5), (0.27, 0.32), (0.34, 0.16), (0.42, 0.06), (0.425, 0.0), (0.38, 0.0), (0.31, 0.14), (0.235, 0.32), (0.2, 0.5), (0.18, 0.7), (0, 0.76)]
    b = lathe(prof, seg=60)
    kit.subdiv(b, 1)
    # the crack: a wedge of the lip gone, and a line up from it
    kit.cut(b, kit.transform(plate([(-0.12, -0.08), (0.09, -0.08), (0.06, 0.1), (0.1, 0.16), (0.04, 0.27), (0.075, 0.36), (0.015, 0.47), (0.03, 0.6), (-0.005, 0.47), (0.03, 0.35), (-0.015, 0.26), (0.02, 0.15), (-0.06, 0.09)], 0.6), at=(-0.02, 0.06, 0.32)))
    extra = J([ring((0, y, 0), r, 0.011, seg=48, flat=1.3, rseg=6) for y, r in ((0.6, 0.229), (0.69, 0.222))])
    crown = J([tube([(s * 0.1 * c, 0.81, s * 0.1 * d), (s * 0.1 * c, 0.93, s * 0.1 * d), (s * 0.02 * c, 0.96, s * 0.02 * d)], 0.026, seg=8) for s in (-1, 1) for c, d in ((1, 0), (0, 1))] + [ring((0, 0.985, 0), 0.05, 0.022, rot=(math.pi / 2, 0, 0), seg=18)])
    letters = J([box((math.sin(a) * 0.222, 0.645, math.cos(a) * 0.222), (0.012, 0.045 if i % 3 else 0.03, 0.012), rot=(0, a, 0.4 * (i % 4 == 1))) for i, a in enumerate([j / 26 * TAU for j in range(26)])])
    clap = J([limb((0.0, 0.55, 0), (0.12, 0.02, 0.2), 0.018, 0.02, seg=8), ball((0.13, -0.02, 0.22), 0.06)])
    parts = [(b, 1.7), (extra, 0.0), (crown, 0.7), (letters, 0.0)]
    f.tilt([p[0] for p in parts] + [clap], (0.13, 0.25, -0.3), at=(0.03, -0.03, -0.02))
    for o, d in parts:
        kit.deform(o, lambda p: (p[0], max(-0.01, p[1]), p[2]))
        it.add(o, bronze, d)
    kit.delete(clap)
    it.add(kit.transform(lathe([(0, 0.0), (0.24, 0.0), (0.17, 0.4), (0.12, 0.62), (0, 0.62)], seg=16), rot=(0.13, 0.25, -0.3), at=(0.03, 0.02, -0.02)), paint('#0f0c08', 'cloth', wash=0, edge=0), 0.3)
    green = [tube([(math.sin(a) * 0.23, 0.55, math.cos(a) * 0.23), (math.sin(a) * 0.265, 0.34, math.cos(a) * 0.265), (math.sin(a) * 0.33, 0.18, math.cos(a) * 0.33)], [0.02, 0.013, 0.004], seg=5, samples=3) for a in (0.7, 1.0, -0.5, -0.9, 1.6, -1.4)]
    f.tilt(green, (0.13, 0.25, -0.3), at=(0.03, -0.03, -0.02))
    it.add(J(green), paint('#5a9078', 'metal', rough=0.65, metal=0.3, wash=1.0), 0.0)
    # flagstones it drove up round itself
    st = []
    for i in range(9):
        a = i / 9 * TAU + 0.2
        up = 0.32 + 0.16 * math.sin(i * 2.3)
        o = stone((0, 0, 0), (0.27, 0.055, 0.17), seed=i + 3, rough=0.012, voxel=0.013)
        kit.transform(o, rot=(-up, 0, 0.06 * math.sin(i * 5)))
        st.append(kit.transform(o, rot=(0, math.pi / 2 - a, 0), at=(math.cos(a) * 0.385, 0.06, math.sin(a) * 0.385)))
    it.add(J(st), rock, 1.5)
    it.add(heap([(0.3, 0.05, 0.28), (-0.24, 0.05, 0.36), (0.1, 0.04, 0.42), (-0.4, 0.05, -0.02), (0.02, 0.1, 0.36), (0.42, 0.05, -0.06)], 0.05, 4, n=10), rock, 0.7)
    it.finish()


@recipe('fallen_chandelier')
def fallen_chandelier():
    it = Piece('fallen_chandelier', tris=2900, turn=(0, 0, 0.3))
    irn = paint('#7a7470', 'metal', rough=0.5, wash=1.0)
    wax = paint('#e2d6b8', 'skin', wash=0.5, rough=0.45)
    R = 0.58
    k0 = len(it.parts)
    # the great ring, one side buckled in the fall
    bend = lambda a: R * (1 - 0.13 * max(0, math.cos(a - 0.6)) ** 6)
    hoop = [tube([(math.cos(a) * bend(a), y + 0.03 * max(0, math.cos(a - 0.6)) ** 4, math.sin(a) * bend(a)) for a in [i / 48 * TAU for i in range(49)]], 0.026, seg=7, samples=1, sq=1.0) for y in (0.0, 0.11)]
    hoop += [rod((math.cos(a) * bend(a), 0, math.sin(a) * bend(a)), (math.cos(a) * bend(a), 0.11, math.sin(a) * bend(a)), 0.013, seg=5) for a in [i / 24 * TAU for i in range(24)]]
    hoop += [tube([(math.cos(a) * bend(a), 0.055 + 0.035 * math.sin(a * 12), math.sin(a) * bend(a)) for a in [i / 96 * TAU for i in range(97)]], 0.011, seg=5, samples=1)]
    it.add(J(hoop), irn, 2.0)
    it.add(J([tube([(math.cos(a) * bend(a), 0.03, math.sin(a) * bend(a)), (math.cos(a) * 0.3, 0.01, math.sin(a) * 0.3), (0, 0.04, 0)], 0.016, seg=6) for a in (0.2, 0.2 + TAU / 3, 0.2 + 2 * TAU / 3)] + [lathe([(0, -0.05), (0.03, -0.03), (0.06, 0.03), (0.03, 0.09), (0.03, 0.14), (0, 0.15)], seg=14)]), irn, 0.9)
    cups, stubs = [], []
    for i in range(8):
        a = i / 8 * TAU + 0.15
        r = bend(a) + 0.055
        c = (math.cos(a) * r, 0.05, math.sin(a) * r)
        cups += [lathe([(0, 0.02), (0.04, 0.025), (0.075, 0.065), (0.068, 0.068), (0.03, 0.04), (0, 0.04)], c=c, seg=14), tube([(math.cos(a) * bend(a), 0.02, math.sin(a) * bend(a)), add(c, (math.cos(a) * 0.02, -0.02, math.sin(a) * 0.02)), add(c, (0, 0.03, 0))], 0.01, seg=5), spike(add(c, (0, 0.04, 0)), (0, 1, 0), 0.045, 0.006, 5)]
        if i != 2:
            stubs.append(limb(add(c, (0, 0.04, 0)), add(c, (0.012 * i - 0.05, 0.12 + 0.025 * (i * 3 % 5), 0.01)), 0.028, 0.025, seg=9, rings=3))
    it.add(J(cups), irn, 1.4)
    it.add(J(stubs), wax, 0.7)
    # tilted against its own broken arm
    for p in it.parts[k0:]:
        kit.transform(p[0], scale=(1.12, 1, 0.8))
    f.tilt([p[0] for p in it.parts[k0:]], (0.5, 0.0, 0.07), at=(0.02, 0.29, -0.04))
    kit.transform(it.parts[k0][0], at=(0, 0, 0))
    # chain piled on it, its last links over the rim to the floor
    rnd = random.Random(5)
    pile = [(-0.0, 0.56, -0.12), (0.03, 0.46, -0.08), (0.1, 0.4, 0.04), (-0.06, 0.37, 0.1), (-0.14, 0.4, 0.0), (0.0, 0.4, -0.02), (0.13, 0.32, 0.14), (0.05, 0.2, 0.26), (-0.12, 0.1, 0.36), (-0.3, 0.03, 0.4), (-0.46, 0.028, 0.34), (-0.36, 0.03, 0.22), (-0.18, 0.028, 0.24), (-0.06, 0.03, 0.12), (-0.28, 0.028, 0.06), (-0.5, 0.028, 0.14), (-0.66, 0.028, 0.3)]
    it.add(chain(pile, 0.085, 0.056, 0.0125), irn, 2.2)
    it.add(J([rod((-0.7, 0.02, 0.36), (-0.7, 0.05, 0.36), 0.07, seg=16), ring((-0.7, 0.08, 0.36), 0.035, 0.01, rot=(math.pi / 2, 0, 0), seg=14)]), irn, 0.4)
    # candles crushed under it
    it.add(J([limb((x, 0.02, z), (x + math.cos(t) * L, 0.02, z + math.sin(t) * L), 0.028, 0.025, seg=9, rings=3) for x, z, t, L in ((0.4, 0.4, 0.3, 0.1), (0.62, 0.3, 1.8, 0.08), (0.2, 0.42, 2.8, 0.12), (0.74, 0.12, 0.8, 0.07), (-0.76, -0.02, 1.2, 0.11), (0.5, 0.12, 2.2, 0.06))] + [kit.noise_displace(ball((x, 0.004, z), r, sq=(1.4, 0.14, 1)), 0.01, 0.04, 3) for x, z, r in ((0.45, 0.34, 0.09), (0.68, 0.22, 0.06), (0.22, 0.4, 0.05))]), wax, 1.0)
    it.add(heap([(0.82, 0.02, 0.36), (-0.82, 0.02, 0.18), (0.32, 0.02, 0.28), (-0.62, 0.02, -0.3), (0.72, 0.02, -0.2)], 0.035, 5, n=8), paint(STONE, 'stone'), 0.5)
    it.finish()


@recipe('scaffold')
def scaffold():
    it = Piece('scaffold', tris=4000, turn=(0, 0, 0.35))
    pole, plank = paint('#7a5f3f', 'wood', wash=0.9, dirt=0.3), paint('#8f7650', 'wood', wash=0.95)
    H = 1.5
    P = []
    ends = {(-1, 1): 1.42, (0, 1): 1.55, (1, 1): 1.2, (-1, -1): 1.56, (0, -1): 1.5, (1, -1): 1.46}
    for (i, s), h in ends.items():
        P.append(f.log((i * 0.8, 0, s * 0.36), (i * 0.8 + 0.02 * s, h, s * 0.35), 0.028, i + s * 3 + 5))
    for y in (0.56, 1.08):
        P += [f.log((-0.9, y, s * 0.33), (0.9, y + 0.01 * s, s * 0.33), 0.022, 9) for s in (-1, 1)]
        P += [f.log((x, y + 0.035, -0.42), (x, y + 0.035, 0.42), 0.02, 4) for x in (-0.76, 0.04, 0.76)]
    P += [f.log((-0.8, 0.06, 0.39), (0.0, 1.06, 0.385), 0.02, 3), f.log((0.8, 0.06, -0.38), (0.0, 1.06, -0.38), 0.02, 6)]
    it.add(J(P), pole, 2.2)
    # lashings
    it.add(J([ring((i * 0.8 + 0.01, y, s * 0.345), 0.042, 0.011, rot=(0.6 * s, 0, 0.7), seg=12, rseg=5) for i in (-1, 0, 1) for s in (-1, 1) for y in (0.56, 1.08)]), paint('#b09a68', 'cloth'), 1.0)
    # planks: one has slipped off its end, one gone
    pl = [box((x, 0.625, z), (w, 0.028, 0.15), rot=(0, r, 0), bevel=0.005) for x, z, w, r in ((-0.02, -0.24, 1.76, 0.01), (0.03, -0.07, 1.7, -0.02), (-0.4, 0.1, 0.96, 0.02), (-0.4, 0.26, 0.98, -0.01))]
    pl += [box((x, 1.148, z), (w, 0.028, 0.15), rot=(0, r, 0), bevel=0.005) for x, z, w, r in ((-0.38, -0.24, 0.98, 0.0), (-0.4, -0.07, 1.0, 0.03), (-0.42, 0.1, 0.9, -0.02))]
    pl.append(kit.transform(box((0, 0, 0), (0.95, 0.028, 0.15), bevel=0.005), rot=(0, 0.05, -0.62), at=(0.46, 0.88, 0.03)))
    it.add(J(pl), plank, 1.7)
    # a ladder up the front
    a, b = (0.62, 0.0, 0.45), (0.3, 1.2, 0.36)
    it.add(J([limb(add(a, (s * 0.09, 0, 0)), add(b, (s * 0.08, 0, 0)), 0.016, 0.015, seg=7, rings=3) for s in (-1, 1)] + [limb(add(lerp(a, b, t), (-0.1, 0, 0)), add(lerp(a, b, t), (0.1, 0, 0)), 0.012, 0.012, seg=6, rings=2) for t in (0.12, 0.27, 0.42, 0.72, 0.87)]), pole, 1.0)
    # the bucket on its rope, over an arm with a small wheel
    it.add(J([f.log((-0.8, 1.38, 0.34), (-0.8, 1.44, 0.44), 0.02, 2)]), pole, 0.3)
    it.add(f.log((-0.95, 1.36, 0.36), (-0.32, 1.42, 0.36), 0.022, 7), pole, 0.5)
    it.add(kit.transform(ring((0, 0, 0), 0.04, 0.014, rot=(0, 0, math.pi / 2), seg=16), at=(-0.4, 1.36, 0.36)), iron(), 0.4)
    it.add(J([tube([(-0.4, 1.33, 0.4), (-0.4, 0.9, 0.4), (-0.4, 0.45, 0.4)], 0.009, seg=5), tube([(-0.4, 1.33, 0.32), (-0.44, 1.2, 0.3), (-0.5, 1.17, 0.24)], 0.009, seg=5)]), paint('#b09a68', 'cloth'), 0.7)
    bucket(it, (-0.4, 0.24, 0.4), 0.07, 0.13, rot=(0.0, 0.4, 0.08))
    # what the masons left: mortar, a trowel, dressed stones
    it.add(J([stone((0.2, 0.06, -0.12), (0.22, 0.12, 0.16), seed=3), stone((0.24, 0.17, -0.1), (0.2, 0.1, 0.15), rot=(0, 0.3, 0), seed=5), stone((-0.62, 1.2, -0.16), (0.18, 0.09, 0.13), rot=(0, 0.2, 0), seed=7)]), paint(PALE, 'stone'), 0.9)
    m, _ = mound((-0.3, 0, -0.1), 0.22, 0.17, 0.1, seed=4)
    it.add(m, paint('#a39a86', 'stone', wash=0.6), 0.5)
    it.finish()


@recipe('masonry_blocks')
def masonry_blocks():
    it = Piece('masonry_blocks', tris=3400, turn=(0, 0, 0.25))
    pale, cut_ = paint('#a69d8a', 'stone', wash=0.9), paint('#c2b9a4', 'stone', wash=0.9, edge=0.7)
    it.add(J([f.log((-0.44, 0.045, z), (0.44, 0.045, z + dz), 0.045, i + 2) for i, (z, dz) in enumerate(((-0.3, 0.02), (-0.06, -0.03), (0.2, 0.03)))]), paint(OAK, 'wood', dirt=0.3), 0.9)
    big = stone((0.0, 0.265, -0.09), (0.82, 0.34, 0.5), rot=(0, 0.03, 0), seed=4, rough=0.008, bevel=0.012)
    it.add(big, pale, 1.0)
    # a lewis hole and the mason's lines on the lower block; above, a face half out of the stone
    y = 0.44
    k, c = 0.225, (-0.05, y + 0.225, -0.06)
    head = [visage(), tube([(math.sin(a) * 0.76, 0.52 + 0.12 * math.cos(a), 0.05 + 0.72 * math.cos(a)) for a in [i / 10 * 3.0 - 1.5 for i in range(11)]], 0.13, seg=8, samples=2)] + [ball((math.sin(a) * 0.72, 0.68, 0.02 + math.cos(a) * 0.66), 0.15, sub=2) for a in [-1.4 + 0.4 * i for i in range(8)]]
    head = [kit.transform(o, scale=k, rot=(0, 0.0, 0), at=c) for o in head]
    blk = box((-0.09, y + 0.22, -0.18), (0.5, 0.44, 0.24), bevel=0.008)
    foot = box((-0.09, y + 0.025, -0.06), (0.5, 0.05, 0.42), bevel=0.008)
    it.add(kit.fuse(head + [blk, foot], 0.0075, 0), cut_, 2.4)
    # its right cheek is still only the block, scored by the point chisel
    raw = kit.remesh(box((-0.265, y + 0.22, -0.02), (0.17, 0.44, 0.36), bevel=0.008), 0.012, 0)
    it.add(kit.noise_displace(raw, 0.014, 0.03, 4), cut_, 0.8)
    it.add(J([tube([(-0.33, y + 0.38 - 0.05 * i, 0.164), (-0.2, y + 0.41 - 0.05 * i, 0.164)], 0.005, seg=4, samples=1) for i in range(7)]), paint('#8f8672', 'stone'), 0.0)
    it.add(stone((0.27, y + 0.1, -0.12), (0.25, 0.2, 0.36), rot=(0, -0.12, 0), seed=9, bevel=0.012), pale, 0.7)
    # mallet and chisel, chips below
    it.add(limb((0.2, y + 0.225, 0.0), (0.38, y + 0.225, -0.14), 0.012, 0.012, seg=7), paint(OAK, 'wood'), 0.4)
    it.add(kit.transform(rod((0, -0.055, 0), (0, 0.055, 0), 0.04, 0.046, seg=14), rot=(math.pi / 2, 0.9, 0), at=(0.21, y + 0.245, -0.01)), paint(BLACKWOOD, 'wood'), 0.5)
    it.add(limb((0.12, y + 0.012, 0.12), (0.26, y + 0.012, 0.1), 0.009, 0.013, seg=7), paint('steel', 'metal'), 0.4)
    it.add(heap([(x, 0.012, z) for x, _, z in scatter(14, 0.3, 0.09, 4, (-0.1, 0, 0.34))] + [(-0.1, y + 0.01, 0.13), (0.02, y + 0.01, 0.14), (-0.22, y + 0.01, 0.12)], 0.022, 6, n=8), cut_, 0.8)
    it.finish()


@recipe('rubble_beam')
def rubble_beam():
    tip = (0.3, 0.88, 0.1)
    it = Flow('rubble_beam', 'smoke', (tip[0], 0.9, tip[2]), tris=3300, turn=(0, 0, 0.4), ghost_share=0.12)
    rock = paint(STONE, 'stone', dirt=0.3)
    rnd = random.Random(6)
    big = [((-0.2, 0.12, -0.15), 0.2), ((0.18, 0.13, -0.12), 0.21), ((0.0, 0.1, 0.12), 0.18), ((-0.3, 0.08, 0.14), 0.13), ((0.3, 0.08, 0.18), 0.13), ((0.0, 0.28, -0.1), 0.16), ((-0.12, 0.05, 0.34), 0.09), ((0.14, 0.05, 0.36), 0.08), ((-0.36, 0.06, -0.3), 0.1), ((0.36, 0.07, -0.28), 0.1)]
    it.add(J([boulder(c, r, sq=(1.05, 0.8, 1), seed=i + 3, n=15) for i, (c, r) in enumerate(big)]), rock, 2.0)
    it.add(J([stone((-0.12, 0.33, 0.1), (0.24, 0.12, 0.17), rot=(0.3, 0.4, 0.25), seed=3), stone((0.32, 0.23, -0.02), (0.2, 0.11, 0.16), rot=(-0.2, 0.9, -0.3), seed=5)]), paint(PALE, 'stone'), 0.9)
    wood, char = paint(OLD, 'wood', wash=1.0, dirt=0.2), paint('#1f1916', 'wood', wash=1.0, edge=0.8)
    a, b = (-0.42, 0.06, 0.28), (0.4, 0.82, -0.3)
    c, d = (-0.36, 0.1, -0.34), tip
    e, g = (0.42, 0.04, 0.34), (-0.34, 0.6, -0.12)
    sway = lambda o, s: kit.noise_displace(kit.subdiv(o, 3), 0.014, 0.07, s)
    it.add(J([sway(beam(a, b, 0.12, 0.11, bevel=0.012), 3), sway(beam(e, g, 0.095, 0.1, bevel=0.012), 6), sway(beam(c, lerp(c, d, 0.66), 0.115, 0.11, bevel=0.012), 9)]), wood, 1.7)
    it.add(J(splinters(b, sub(b, a), 0.06, 0.11, 7, 3) + splinters(g, sub(g, e), 0.05, 0.1, 6, 4)), paint('#9a7850', 'wood', wash=0.8), 0.6)
    # the charred end, embers in its cracks
    it.add(kit.noise_displace(sway(beam(lerp(c, d, 0.63), d, 0.118, 0.112, bevel=0.02), 8), 0.02, 0.03, 2), char, 0.8)
    v = kit.norm(sub(d, c))
    em = [ball(add(d, mul(v, 0.0)), 0.048, sq=(1, 0.9, 1), sub=2)] + [tube([add(lerp(c, d, t), (0.02 * q, 0.045, 0.056)), add(lerp(c, d, t + 0.09), (0.01, 0.03, 0.062)), add(lerp(c, d, t + 0.16), (-0.02 * q, 0.045, 0.055))], 0.011, seg=5) for t, q in ((0.74, 1), (0.82, -1), (0.7, -1))]
    it.add(J(em), paint('#ff5a1a', 'glow', emit=1.1), 0.7)
    it.add(J([box((dx, 0.0, 0), (0.05, 0.13, 0.125), bevel=0.006) for dx in ()] + [kit.aim_flat(box((0, 0, 0), (0.135, 0.05, 0.125), bevel=0.006), sub(b, a), lerp(a, b, t), kit.cross(kit.norm(sub(b, a)), (0, 0, 1))) for t in (0.3, 0.84)]), iron(), 0.5)
    steam(it, (tip[0], tip[1] + 0.02, tip[2]), 0.55, 0.055, wisps=2, color='#8f8a86', alpha=(0.55, 0.04))
    it.finish()


@recipe('rubble_statue')
def rubble_statue():
    it = Piece('rubble_statue', tris=3900, turn=(0, 0, 0.35))
    pale, rock = paint('#c4bdac', 'stone', wash=0.95, edge=0.8), paint(STONE, 'stone', dirt=0.3)
    it.add(J([boulder(c, r, sq=(1.05, 0.7, 1), seed=i + 11, n=14) for i, (c, r) in enumerate((((-0.14, 0.09, -0.2), 0.2), ((0.18, 0.08, -0.16), 0.19), ((0.02, 0.07, 0.1), 0.18), ((-0.34, 0.05, 0.05), 0.1), ((0.35, 0.05, 0.12), 0.1), ((0.02, 0.22, -0.2), 0.17), ((0.24, 0.19, -0.24), 0.13)))]), rock, 1.3)
    # half a smiling face, big, leaning back on the heap: gone from the eyes up
    face = visage(smile=1.1)
    kit.cut(face, kit.transform(box((0, 1, 0), (3, 2, 3)), rot=(0, 0, 0.3), at=(0, 0.02, 0)))
    kit.cut(face, box((0, 0, -1.02), (3, 3, 2)))
    kit.noise_displace(face, 0.012, 0.12, 4)
    kit.transform(face, rot=(-0.5, 0.1, -0.1), scale=0.36, at=(-0.17, 0.4, 0.0))
    it.add(face, pale, 1.8)
    # a sandalled foot, broken at the ankle
    ft = [limb((0, 0.06, -0.08), (0, 0.05, 0.14), 0.07, 0.062, sq=0.9), ball((0, 0.065, -0.09), 0.075), limb((0, 0.08, -0.07), (0, 0.24, -0.085), 0.068, 0.062)] + [ball((-0.052 + 0.027 * i, 0.03, 0.2 - 0.011 * i ** 1.4), 0.026 - 0.0022 * i, sq=(0.85, 0.8, 1.35), sub=2) for i in range(5)]
    ft = kit.fuse(ft, 0.0085, 1)
    kit.cut(ft, kit.transform(box((0, 0.2, 0), (0.6, 0.4, 0.6)), rot=(0.3, 0, 0.35), at=(0, 0.2, -0.08)))
    straps = J([box((0, 0.004, 0.04), (0.16, 0.022, 0.38), bevel=0.01), tube([(-0.075, 0.03, 0.08), (0, 0.118, 0.07), (0.075, 0.03, 0.08)], 0.011, seg=6, sq=1.8), tube([(-0.075, 0.03, -0.02), (0, 0.135, -0.01), (0.075, 0.03, -0.02)], 0.011, seg=6, sq=1.8), tube([(0, 0.02, 0.185), (0, 0.085, 0.14), (0, 0.13, -0.01)], 0.01, seg=6)])
    for o, d in ((ft, 1.0), (straps, 0.7)):
        it.add(kit.transform(o, rot=(0.02, 0.35, 0), scale=1.25, at=(0.22, 0.02, 0.2)), pale, d)
    # a wing standing in the heap, its feathers fanned from a curved arm
    out = [tube([(0, 0, 0), (0.1, 0.13, -0.02), (0.2, 0.14, -0.03), (0.27, 0.04, -0.03)], [0.035, 0.042, 0.036, 0.016], seg=9, samples=4)]
    for row, (n, L, off, z) in enumerate(((10, 0.56, 0.0, -0.04), (9, 0.37, 0.02, -0.012), (8, 0.2, 0.03, 0.012))):
        for i in range(n):
            t = i / (n - 1)
            b = (0.02 + 0.24 * t, 0.06 + 0.08 * math.sin(t * 2.6) - off * 0.4, z)
            a = 0.05 + 0.36 * t
            l = L * (0.72 + 0.36 * t)
            out.append(limb(b, (b[0] + math.sin(a) * l, b[1] - math.cos(a) * l, z - 0.01 * t), 0.034, 0.02, sq=0.34, seg=8, rings=4))
    it.add(kit.transform(J(out), rot=(-0.12, 0.1, 0.12), scale=1.1, at=(0.02, 0.6, -0.17)), pale, 2.0)
    # and a hand's worth of fingers
    it.add(J([limb((-0.36 + 0.035 * i, 0.03, 0.34), (-0.34 + 0.04 * i, 0.035, 0.42 + 0.01 * (i % 2)), 0.018, 0.013, seg=8, rings=3) for i in range(3)] + [ball((-0.33, 0.035, 0.31), 0.045, sq=(1.2, 0.6, 0.9))]), pale, 0.5)
    it.add(heap([(0.02, 0.02, 0.4), (-0.18, 0.02, 0.36), (0.38, 0.02, 0.36), (0.42, 0.02, -0.06)], 0.035, 4, n=9), pale, 0.4)
    it.finish()


@recipe('wild_bramble')
def wild_bramble():
    it = Piece('wild_bramble', tris=3100)
    rnd = random.Random(15)
    canes, thorns, leaves = [], [], []
    for i in range(14):
        a = i * 2.4
        r0 = 0.05 + 0.2 * rnd.random()
        p = (math.cos(a) * r0, 0.0, math.sin(a) * r0)
        top = rnd.uniform(0.55, 0.98)
        b = a + rnd.uniform(1.2, 2.6) * (1 if i % 2 else -1)
        R = rnd.uniform(0.24, 0.38)
        pts = [p, (math.cos(a) * (r0 + 0.12), top * 0.45, math.sin(a) * (r0 + 0.12)), (math.cos((a + b) / 2) * R * 0.75, top, math.sin((a + b) / 2) * R * 0.75), (math.cos(b) * R, top * 0.75, math.sin(b) * R), (math.cos(b + 0.7) * (R + 0.05), max(0.05, top * 0.3), math.sin(b + 0.7) * (R + 0.05))]
        r = rnd.uniform(0.013, 0.022)
        canes.append(tube(pts, [r * 1.3, r, r * 0.9, r * 0.7, r * 0.25], seg=6, samples=5))
        fine = [kit.F(q) for q in kit._spline([kit.V(q) for q in pts], 5)]
        for j in range(2, len(fine) - 1, 2):
            d = kit.norm(sub(fine[j + 1], fine[j]))
            u = kit.norm(kit.cross(d, (rnd.gauss(0, 1), rnd.gauss(0, 1), rnd.gauss(0, 1))))
            thorns.append(kit.tube([fine[j], add(fine[j], add(mul(u, 0.05), mul(d, -0.018)))], [0.011, 0.001], seg=4, samples=1))
            if rnd.random() < 0.8:
                o = kit.transform(leaf5(rnd.uniform(0.08, 0.12)), rot=(rnd.uniform(-1.2, 1.2), rnd.uniform(0, 6), rnd.uniform(0, 6)))
                leaves.append(kit.transform(o, at=add(fine[j], mul(u, -0.015))))
    it.add(J(canes), paint('#4a3026', 'wood', wash=1.0, scale=0.8), 2.4)
    it.add(J(thorns), paint('#8a5a3c', 'bone', wash=0.6), 2.0)
    it.add(J(leaves), paint('#5a6a2c', 'cloth', wash=0.9, vary=0.18), 1.9)
    m, _ = mound((0, 0, 0), 0.4, 0.38, 0.06, seed=7)
    it.add(m, paint('#3f3626', 'stone', wash=1.0), 0.5)
    # what is left of somebody's cloak
    strips = []
    for i, L in enumerate((0.2, 0.36, 0.27, 0.42, 0.24, 0.33)):
        strips.append(sheet(lambda u, v: (-0.02 + 0.045 * (i + u) + (0.012 * i - 0.02) * v + 0.02 * math.sin(v * 5 + i), 0.8 - 0.02 * i + 0.03 * math.sin((i + u) * 0.9) - L * v, 0.3 + 0.025 * math.sin((i + u) * 1.9 + v * 2) + 0.05 * v + 0.012 * math.sin(v * 9 + i)) if v < 0.98 or u > 0.5 else (0.0 + 0.045 * (i + 0.5) + (0.012 * i - 0.02) * v + 0.02 * math.sin(v * 5 + i), 0.8 - 0.02 * i - L, 0.35), 4, 10, 0.005))
    it.add(J(strips), paint('#9c1f1c', 'cloth', wash=1.0, vary=0.12), 1.1)
    it.finish()


# ---------------------------------------------------------------- N. gatehouse and guard rooms


@recipe('portcullis_winch')
def portcullis_winch():
    it = Piece('portcullis_winch', tris=3650, turn=(0, 0, 0.45))
    wood, irn = paint(OAK, 'wood', dirt=0.4), rust('#55483f')
    y = 0.52
    fr = [beam((s * 0.42, 0.045, -0.44), (s * 0.42, 0.045, 0.44), 0.08, 0.09, hint=(0, 1, 0)) for s in (-1, 1)] + [beam((-0.42, 0.045, z), (0.42, 0.045, z), 0.08) for z in (-0.36, 0.36)]
    for s in (-1, 1):
        fr += [beam((s * 0.42, 0.05, k * 0.34), (s * 0.42, y + 0.04, k * 0.03), 0.075) for k in (-1, 1)] + [box((s * 0.42, y + 0.02, 0), (0.09, 0.15, 0.17), bevel=0.014)]
    it.add(J(fr), wood, 1.4)
    # the drum, with bars to heave on
    it.add(rod((-0.38, y, 0), (0.38, y, 0), 0.125, seg=20), wood, 0.7)
    it.add(J([rod((x - 0.022, y, 0), (x + 0.022, y, 0), 0.14, seg=22) for x in (-0.36, -0.16, 0.24, 0.36)] + [rod((-0.47, y, 0), (0.47, y, 0), 0.028, seg=10)]), irn, 0.8)
    x = -0.26
    spokes = [limb((x, y, 0), (x, y + math.sin(a) * 0.43, math.cos(a) * 0.43), 0.024, 0.018, seg=8, rings=3) for a in [i / 8 * TAU + 0.2 for i in range(8)]]
    it.add(J(spokes), wood, 1.1)
    it.add(kit.transform(ring((0, 0, 0), 0.33, 0.02, seg=40, flat=1.5), rot=(0, 0, math.pi / 2), at=(x, y, 0)), irn, 0.9)
    it.add(J([kit.transform(rod((0, -0.02, 0), (0, 0.02, 0), 0.028, seg=8), rot=(math.pi / 2 - a + math.pi / 2 - math.pi / 2, 0, 0), at=(x, y + math.sin(a) * 0.42, math.cos(a) * 0.42)) for a in [i / 8 * TAU + 0.2 for i in range(8)]]), irn, 0.4)
    # chain wound on it, and up into the dark
    laps = [chain([(0.0 + 0.052 * i + 0.052 * j / 12, y + math.sin(j / 12 * TAU) * 0.147, math.cos(j / 12 * TAU) * 0.147) for j in range(13)], 0.092, 0.05, 0.0115) for i in range(4)]
    it.add(J(laps), irn, 1.8)
    it.add(chain([(0.03, y, -0.15), (0.04, 0.95, -0.17), (0.05, 1.3, -0.18)], 0.092, 0.058, 0.0125), irn, 2.0)
    # the pawl that holds it
    ratchet = plate([(math.cos(a) * r, math.sin(a) * r) for i in range(12) for a, r in ((i / 12 * TAU, 0.13), ((i + 0.85) / 12 * TAU, 0.175))], 0.03, rot=(0, math.pi / 2, 0), at=(0.31, y, 0))
    it.add(J([ratchet, tube([(0.31, 0.16, 0.36), (0.31, 0.34, 0.28), (0.31, y - 0.06, 0.165)], [0.02, 0.022, 0.012], seg=7), limb((0.31, 0.1, 0.36), (0.31, 0.2, 0.36), 0.024, 0.024, seg=8)]), irn, 0.9)
    it.finish()


@recipe('barricade')
def barricade():
    it = Piece('barricade', tris=4400, turn=(0, 0, 0.3))
    wood, dark, raw = paint(OLD, 'wood', dirt=0.4), paint(BLACKWOOD, 'wood', dirt=0.3, edge=0.7), paint('#8f6a42', 'wood', wash=0.9, dirt=0.2)
    irn = rust('#5a4a42')
    # a door on its side, leaning
    k0 = len(it.parts)
    it.add(f.boards((0, 0.31, 0), (0.98, 0.6, 0.045), 4, along='x', across='y', seed=3, uneven=0.01), paint('#5f3a2c', 'wood', wash=1.0, dirt=0.3), 1.2)
    it.add(J([box((x, 0.31, 0.03), (0.07, 0.6, 0.02), bevel=0.005) for x in (-0.36, 0.34)] + [kit.transform(ring((0, 0, 0), 0.05, 0.011, seg=16), rot=(math.pi / 2, 0, 0), at=(0.0, 0.44, 0.045))]), irn, 0.8)
    f.tilt([p[0] for p in it.parts[k0:]], (-0.3, 0.06, 0.1), at=(-0.34, 0.06, 0.06))
    # a cart wheel
    R = 0.36
    w = [ring((0, 0, 0), R, 0.032, rot=(math.pi / 2, 0, 0), seg=40, flat=1.0), rod((0, 0, -0.07), (0, 0, 0.07), 0.06, seg=14)] + [limb((math.cos(a) * 0.04, math.sin(a) * 0.04, 0), (math.cos(a) * R, math.sin(a) * R, 0), 0.022, 0.018, seg=7, rings=2) for i, a in enumerate([i / 9 * TAU for i in range(9)]) if i != 2]
    it.add(kit.transform(J(w), rot=(-0.24, -0.12, 0), at=(0.5, 0.39, 0.12)), raw, 1.5)
    it.add(kit.transform(ring((0, 0, 0), R + 0.028, 0.012, rot=(math.pi / 2, 0, 0), seg=40, flat=2.4), rot=(-0.24, -0.12, 0), at=(0.5, 0.39, 0.12)), irn, 0.8)
    # stakes, sharpened, thrust out between
    rnd = random.Random(7)
    st, tips = [], []
    for i, (xa, ya, xb, yb, zb) in enumerate(((-0.8, 0.08, -0.72, 0.82, 0.42), (-0.52, 0.05, -0.34, 0.96, 0.36), (-0.1, 0.05, -0.12, 0.88, 0.44), (0.14, 0.05, 0.22, 1.0, 0.36), (0.62, 0.05, 0.56, 1.02, 0.34), (0.86, 0.06, 0.82, 0.8, 0.42))):
        a, b = (xa, ya + 0.08, -0.45), (xb, yb + 0.13, zb)
        r = rnd.uniform(0.034, 0.044)
        st.append(f.log(a, lerp(a, b, 0.84), r, i + 2))
        tips.append(spike(lerp(a, b, 0.83), sub(b, a), kit.dist(a, b) * 0.17, r * 0.95, 7))
    it.add(J(st), wood, 1.7)
    it.add(J(tips), paint('#c09a62', 'wood', wash=0.6), 1.0)
    # beams behind to hold it all
    it.add(J([f.log((-0.92, 0.36, -0.12), (0.92, 0.42, -0.1), 0.042, 9), f.log((-0.9, 0.05, -0.34), (0.9, 0.05, -0.32), 0.05, 5)] + [beam((x, 0.0, -0.44), (x + 0.05, 0.52, -0.1), 0.06) for x in (-0.3, 0.42)]), dark, 1.3)
    # half a table top, a chair thrown on
    top_ = f.boards((0, 0, 0), (0.42, 0.5, 0.035), 3, along='y', across='x', seed=9)
    it.add(kit.transform(top_, rot=(-0.42, -0.2, -0.35), at=(0.06, 0.32, 0.12)), raw, 0.7)
    ch = J([box((0, 0, 0), (0.3, 0.03, 0.28), bevel=0.006)] + [beam((sx * 0.13, 0, sz * 0.12), (sx * 0.14, -0.26, sz * 0.13), 0.028) for sx in (-1, 1) for sz in (-1, 1)] + [beam((sx * 0.13, 0, -0.13), (sx * 0.13, 0.32, -0.16), 0.028) for sx in (-1, 1)] + [box((0, 0.27, -0.155), (0.28, 0.07, 0.02), bevel=0.004), box((0, 0.15, -0.145), (0.27, 0.04, 0.02), bevel=0.004)])
    it.add(kit.transform(ch, rot=(2.6, 0.5, 0.25), at=(-0.34, 0.72, -0.12)), dark, 1.2)
    # rope round the joints
    rope = paint('#b09a68', 'cloth', wash=1.0)
    it.add(J([coil(add(p, (-0.03, 0, 0)), add(p, (0.05, 0.01, 0)), 0.066, 3, 0.012, per=10) for p in ((-0.55, 0.38, -0.1), (-0.11, 0.39, -0.1), (0.2, 0.4, -0.1), (0.6, 0.41, -0.1))] + [tube([(0.3, 0.42, -0.04), (0.38, 0.46, 0.08), (0.46, 0.5, 0.2), (0.42, 0.4, 0.23), (0.34, 0.36, 0.1), (0.28, 0.4, -0.04)], 0.012, seg=5)]), rope, 1.4)
    it.finish()


@recipe('notice_board')
def notice_board():
    it = Piece('notice_board', tris=3000, turn=(0, 0, 0.35))
    wood, dark = paint(OAK, 'wood', dirt=0.3), paint(BLACKWOOD, 'wood', edge=0.7, dirt=0.2)
    it.add(J([beam((s * 0.39, 0, 0), (s * 0.39, 1.0, 0), 0.07) for s in (-1, 1)] + [beam((s * 0.39, 0.03, -0.2), (s * 0.39, 0.03, 0.2), 0.06) for s in (-1, 1)] + [beam((s * 0.39, 0.05, k * 0.18), (s * 0.39, 0.24, 0), 0.035) for s in (-1, 1) for k in (-1, 1)]), dark, 1.1)
    it.add(f.boards((0, 0.65, 0), (0.74, 0.58, 0.03), 5, along='x', across='y', seed=4, uneven=0.006), wood, 0.9)
    it.add(J([box((0, y, 0.005), (0.78, 0.04, 0.05), bevel=0.006) for y in (0.36, 0.95)]), dark, 0.6)
    # a little roof with a slipped shingle
    sh = []
    rnd = random.Random(3)
    for s in (-1, 1):
        for i in range(8):
            if (s, i) == (1, 5):
                continue
            o = box((0, 0, 0), (0.115, 0.018, 0.21), rot=(0, rnd.uniform(-0.05, 0.05), 0), bevel=0.004)
            sh.append(kit.transform(o, rot=(s * 0.62, 0, 0), at=(-0.405 + i * 0.1155, 1.055 + rnd.uniform(-0.004, 0.004), s * 0.085)))
    sh.append(rod((-0.46, 1.12, 0), (0.46, 1.115, 0), 0.02, seg=8))
    it.add(J(sh), paint('#6a4a38', 'wood', wash=1.0), 1.4)
    paper, old = paint('#d9caa0', 'cloth', wash=0.7, vary=0.08), paint('#bfa872', 'cloth', wash=0.8, vary=0.1)
    ink, red = paint('#241a14', 'cloth', wash=0, edge=0), paint('#a8241c', 'cloth', wash=0, edge=0)
    Z = 0.024

    def sheet_(c, w, h, rot, curl, color, marks):
        """A paper nailed at its top, its foot (or a corner) curling off the board."""
        bend = lambda x, y: 0.004 + curl * max(0, (0.25 - (y / h + 0.5)) / 0.25) ** 2 * (0.4 + 0.6 * abs(x / w + 0.5))
        o = sheet(lambda u, v: ((u - 0.5) * w, (v - 0.5) * h, bend((u - 0.5) * w, (v - 0.5) * h)), 8, 12, 0.005)
        put(it, (o,), (color,), (0.9,), at=(c[0], c[1], Z), rot=(0, 0, rot))
        lines = {}
        for m, pts, r in marks:
            lines.setdefault(m, []).append(tube([(x * w, y * h, bend(x * w, y * h) + 0.004) for x, y in pts], r, seg=4, samples=1))
        for m, ls in lines.items():
            it.add(kit.transform(J(ls), rot=(0, 0, rot), at=(c[0], c[1], Z)), {'k': ink, 'r': red}[m], 0.0)
        nails.append(add(kit.F(kit.rot_f((0, 0, rot)) @ kit.V((0, h * 0.45, 0))), (c[0], c[1], Z + 0.008)))
    nails = []
    # the patrol's list: every name struck out in red
    names = []
    for i in range(8):
        y = 0.27 - i * 0.092
        names.append(('k', [(-0.36 + 0.09 * j, y + 0.013 * (j % 2)) for j in range(int(5 + (i * 3) % 4))], 0.0036))
        names.append(('r', [(-0.42, y - 0.012), (0.36, y + 0.022 * (1 if i % 2 else -1))], 0.0042))
    names.append(('k', [(-0.3, 0.4), (0.3, 0.4)], 0.006))
    sheet_((-0.19, 0.655), 0.27, 0.46, 0.03, 0.05, paper, names)
    # bounties: a horned face, a sum under it
    ell = lambda cx, cy, a, b, n=12: [(cx + math.cos(i / n * TAU) * a, cy + math.sin(i / n * TAU) * b) for i in range(n + 1)]
    beast = [('k', ell(0, 0.1, 0.22, 0.17), 0.0045), ('k', [(-0.17, 0.2), (-0.3, 0.36), (-0.12, 0.26)], 0.0045), ('k', [(0.17, 0.2), (0.3, 0.36), (0.12, 0.26)], 0.0045), ('r', [(-0.1, 0.13), (-0.06, 0.12)], 0.007), ('r', [(0.06, 0.12), (0.1, 0.13)], 0.007), ('k', [(-0.1, 0.02), (-0.03, 0.05), (0.03, 0.02), (0.1, 0.05)], 0.004), ('k', [(-0.32, -0.2), (0.32, -0.2)], 0.0065), ('k', [(-0.2, -0.32), (0.2, -0.32)], 0.0045)]
    sheet_((0.13, 0.74), 0.24, 0.3, -0.06, 0.06, old, beast)
    hood = [('k', [(-0.2, -0.04), (-0.18, 0.2), (0, 0.36), (0.18, 0.2), (0.2, -0.04)], 0.0045), ('k', ell(0, 0.1, 0.1, 0.12, 8), 0.004), ('k', [(-0.32, -0.2), (0.32, -0.2)], 0.006)]
    sheet_((0.26, 0.5), 0.19, 0.23, 0.1, 0.05, paper, hood)
    sheet_((0.06, 0.47), 0.15, 0.17, -0.16, 0.06, old, [('k', [(-0.3, 0.2 - 0.17 * i), (0.3, 0.2 - 0.17 * i)], 0.004) for i in range(4)])
    it.add(rivets(nails, 0.011), iron(), 0.0)
    # one stuck by a knife, one on the floor
    it.add(blade((0.31, 0.83, 0.09), (0.31, 0.8, 0.0), 0.028, 0.008), paint('steel', 'metal'), 0.3)
    it.add(J([limb((0.31, 0.832, 0.095), (0.31, 0.855, 0.165), 0.012, 0.014, seg=8), box((0.31, 0.832, 0.092), (0.055, 0.012, 0.012), bevel=0.003)]), dark, 0.4)
    it.add(kit.transform(sheet(lambda u, v: ((u - 0.5) * 0.19, 0.012 + 0.05 * (2 * u - 1) ** 4, (v - 0.5) * 0.24), 10, 4, 0.005), rot=(0, 0.6, 0), at=(0.12, 0, 0.26)), old, 0.6)
    it.finish()


@recipe('toll_booth')
def toll_booth():
    it = Piece('toll_booth', tris=3700, turn=(0, 0, 0.35))
    wood, dark, irn = paint(OAK, 'wood', dirt=0.4), paint(BLACKWOOD, 'wood', edge=0.7, dirt=0.3), iron()
    # the counter, panelled, with its coffer below the slot
    it.add(f.boards((0, 0.24, 0.02), (0.82, 0.46, 0.4), 6, along='y', across='x', seed=4, uneven=0.004), wood, 1.0)
    it.add(J([box((0, 0.5, 0.05), (0.93, 0.05, 0.6), bevel=0.012), box((0, 0.03, 0.02), (0.88, 0.06, 0.46), bevel=0.01)]), dark, 0.9)
    it.add(J([beam((s * 0.42, 0.0, -0.12), (s * 0.42, 1.1, -0.12), 0.065) for s in (-1, 1)] + [box((0, 1.09, -0.12), (0.94, 0.07, 0.1), bevel=0.012), box((0, 0.545, -0.12), (0.84, 0.04, 0.05), bevel=0.006)]), dark, 1.0)
    # bars: one bent aside by an impatient hand
    bars = []
    for i in range(9):
        x = -0.34 + i * 0.085
        bend = {5: -0.045, 6: 0.05}.get(i, 0)
        bars.append(tube([(x, 0.55, -0.12), (x + bend, 0.8, -0.12 + abs(bend) * 0.4), (x, 1.07, -0.12)], 0.0115, seg=7, samples=4))
    bars += [box((0, y, -0.12), (0.8, 0.03, 0.02), bevel=0.004) for y in (0.68, 0.98)]
    it.add(J(bars), irn, 1.6)
    # the slot, in a worn brass plate, and the coins that missed it
    brass = paint('#b98a3e', 'metal', rough=0.36, wash=0.9)
    it.add(J([box((-0.12, 0.527, 0.19), (0.24, 0.012, 0.13), bevel=0.005)] + [ball((-0.12 + sx * 0.1, 0.534, 0.19 + sz * 0.048), 0.008, sub=1) for sx in (-1, 1) for sz in (-1, 1)]), brass, 0.6)
    it.add(box((-0.12, 0.535, 0.19), (0.13, 0.006, 0.022)), paint('#0c0a08', 'cloth', wash=0, edge=0), 0.0)
    it.add(J([box((0, 0.3, 0.232), (0.3, 0.2, 0.03), bevel=0.008), ]), irn, 0.5)
    it.add(J([rod((0.0, 0.31, 0.24), (0.0, 0.31, 0.256), 0.035, seg=14)] + [box((s * 0.135, 0.3, 0.24), (0.03, 0.22, 0.025), bevel=0.004) for s in (-1, 1)]), brass, 0.5)
    it.add(J([rod((0, 0.31, 0.25), (0, 0.31, 0.259), 0.01, seg=8), box((0, 0.294, 0.254), (0.009, 0.026, 0.01))]), paint('#0c0a08', 'cloth', wash=0, edge=0), 0.0)
    rnd = random.Random(4)
    coins = [rod((x, y, z), (x, y + 0.008, z), 0.02, seg=10) for x, y, z in ((-0.02, 0.526, 0.27), (-0.22, 0.526, 0.29), (-0.27, 0.526, 0.24), (0.02, 0.526, 0.22), (0.022, 0.535, 0.218), (0.024, 0.544, 0.222), (0.2, 0.0, 0.36), (-0.12, 0.0, 0.4))] + [kit.transform(rod((0, -0.004, 0), (0, 0.004, 0), 0.021, seg=12), rot=(0, 0, math.pi / 2 - 0.2), at=(-0.1, 0.547, 0.19))]
    it.add(J(coins), paint('gold', 'metal', rough=0.32), 0.9)
    # the scale, one arm snapped, its pan on the counter
    c = (0.28, 0.525, 0.12)
    sc = [lathe([(0, 0), (0.07, 0), (0.06, 0.016), (0.014, 0.026), (0.011, 0.24), (0.02, 0.255), (0, 0.28)], c=c, seg=16), tube([add(c, (0, 0.245, 0)), add(c, (-0.09, 0.225, 0.02)), add(c, (-0.16, 0.19, 0.035))], 0.008, seg=6), tube([add(c, (0, 0.245, 0)), add(c, (0.045, 0.262, -0.01))], [0.008, 0.006], seg=6)]
    pan = lambda at, rot: kit.transform(lathe([(0, 0), (0.045, 0.005), (0.065, 0.022), (0.06, 0.024), (0, 0.009)], seg=18), rot=rot, at=at)
    e = add(c, (-0.16, 0.19, 0.035))
    sc += [pan(add(e, (0, -0.155, 0)), (0.1, 0, 0.12))] + [limb(e, add(e, (math.cos(a) * 0.06, -0.132, math.sin(a) * 0.06)), 0.003, 0.003, seg=4, rings=2) for a in (0.5, 2.6, 4.7)]
    sc += [pan((0.37, 0.545, 0.27), (0.9, 0.3, 0)), tube([(0.32, 0.53, 0.25), (0.25, 0.53, 0.3), (0.18, 0.53, 0.28)], 0.007, seg=5)]
    it.add(J(sc), brass, 1.6)
    # a board of tariffs hung from the bars
    it.add(kit.transform(box((0, 0, 0), (0.24, 0.17, 0.018), bevel=0.005), rot=(0, 0, 0.12), at=(-0.2, 0.83, -0.085)), wood, 0.5)
    it.add(J([kit.transform(box((dx, dy, 0.01), (w, 0.012, 0.004)), rot=(0, 0, 0.12), at=(-0.2, 0.83, -0.085)) for dx, dy, w in ((-0.03, 0.045, 0.12), (-0.04, 0.01, 0.1), (-0.02, -0.025, 0.14), (-0.05, -0.058, 0.08))]), paint('#e0d8c0', 'cloth', wash=0), 0.0)
    it.finish()


@recipe('sandbags')
def sandbags():
    it = Piece('sandbags', tris=3900, turn=(0, 0, 0.3))
    rnd = random.Random(9)
    tones = [paint(c, 'cloth', wash=1.0, vary=0.1, dirt=0.2) for c in ('#a8946a', '#978460', '#b5a378')]
    sets = [[], [], []]

    def bag(seed, L=0.36):
        """A plump sack: rounded, its two corners tied into ears, sagging in the middle."""
        o = kit.subdiv(box((0, 0, 0), (L, 0.15, 0.23), bevel=0.055), 2)
        kit.deform(o, lambda p: (p[0], p[1] * (1 - 0.35 * abs(p[0] / (L / 2)) ** 3) - 0.012 * math.cos(p[0] / L * math.pi), p[2] * (1 - 0.22 * abs(p[0] / (L / 2)) ** 4)))
        ears = [limb((s * L * 0.47, 0.0, z), (s * L * 0.58, 0.012, z * 1.25), 0.024, 0.014, seg=6, rings=2) for s in (-1, 1) for z in (-0.065, 0.065)]
        return kit.noise_displace(J([o] + ears), 0.016, 0.09, seed)
    rows = [(5, -0.72, 0.0), (4, -0.55, 0.0), (5, -0.72, 0.02), (4, -0.52, 0.0), (3, -0.5, 0.0)]
    k = 0
    for r, (n, x0, dz) in enumerate(rows):
        for i in range(n):
            if r == 4 and i == 2:
                continue
            step = 0.36
            for z in ((-0.13, 0.11) if r < 2 else (-0.02,)):
                o = bag(k)
                y = 0.072 + r * 0.128
                kit.transform(o, rot=(rnd.uniform(-0.08, 0.08), rnd.uniform(-0.14, 0.14), rnd.uniform(-0.05, 0.05)), at=(x0 + i * step + rnd.uniform(-0.02, 0.02), y, z + dz + rnd.uniform(-0.015, 0.015)))
                sets[k % 3].append(o)
                k += 1
    # one crosswise on the end, one fallen
    for rot, at in (((0, 1.45, 0.03), (0.78, 0.2, 0.0)), ((0.05, 0.5, 0.0), (-0.62, 0.075, 0.33))):
        sets[k % 3].append(kit.transform(bag(k, 0.34), rot=rot, at=at))
        k += 1
    for s, m in zip(sets, tones):
        it.add(J(s), m, 1.6)
    # the leak: a slit, a thread of sand, a cone below
    sand = paint('#d8bc7c', 'stone', wash=0.4, grain=0.5)
    x = 0.2
    it.add(J([tube([(x, 0.44, 0.1), (x + 0.005, 0.42, 0.155), (x + 0.008, 0.34, 0.2), (x + 0.01, 0.2, 0.235), (x + 0.01, 0.08, 0.25)], [0.014, 0.016, 0.012, 0.01, 0.014], seg=7)]), sand, 0.6)
    m, _ = mound((x + 0.01, 0, 0.29), 0.2, 0.16, 0.13, seed=3, rough=0.3, power=1.3)
    it.add(m, sand, 1.1)
    it.add(J([tube([(x - 0.04, 0.455, 0.1), (x + 0.0, 0.435, 0.108), (x + 0.045, 0.45, 0.1)], 0.006, seg=4)]), paint('#3a2f20', 'cloth', wash=0), 0.0)
    # a spear left standing behind
    it.finish()


@recipe('drum')
def drum():
    it = Piece('drum', tris=3000, turn=(0, 0, 0.35))
    red, wood = paint('#6f2a22', 'wood', wash=1.0, edge=0.7), paint(BLACKWOOD, 'wood', edge=0.7, dirt=0.3)
    hide, bone = paint('#cdb488', 'leather', wash=0.7, vary=0.14, rough=0.5), paint(BONE, 'bone', wash=1.0)
    k0 = len(it.parts)
    R, H = 0.37, 0.4
    shell = lathe([(0, -H / 2), (R, -H / 2), (R * 1.09, -H * 0.2), (R * 1.09, H * 0.2), (R, H / 2), (0, H / 2)], seg=44)
    it.add(shell, red, 1.1)
    it.add(lathe([(0, H / 2 + 0.008), (R * 0.93, H / 2 + 0.012), (R + 0.012, H / 2), (R + 0.03, H / 2 - 0.07), (R + 0.016, H / 2 - 0.075)], seg=44), hide, 1.0)
    # worn dark where it is struck, a painted eye worn with it
    it.add(kit.transform(J([rod((0.02, 0, 0.03), (0.02, 0.003, 0.03), 0.13, seg=28)]), at=(0, H / 2 + 0.012, 0)), paint('#8f7048', 'leather', wash=0.6), 0.0)
    it.add(kit.transform(J([ring((0, 0, 0), 0.25, 0.011, seg=40, rseg=5, flat=0.5), ] + [plate([(-0.02, 0), (0.02, 0), (0, 0.05)], 0.006, rot=(-math.pi / 2, 0, 0), at=(0, 0, 0)) for _ in ()] + [box((math.cos(a) * 0.285, 0, math.sin(a) * 0.285), (0.05, 0.006, 0.014), rot=(0, -a, 0)) for a in [i / 12 * TAU for i in range(12)]]), at=(0, H / 2 + 0.013, 0)), paint('#7a1f1a', 'paint', wash=0.4), 0.0)
    # lacing in a zigzag, bone pegs at its top
    n = 12
    lace = []
    for i in range(n):
        a, b, c = (i / n * TAU, (i + 0.5) / n * TAU, (i + 1) / n * TAU)
        P = lambda q, r, y: (math.cos(q) * r, y, math.sin(q) * r)
        lace += [tube([P(a, R + 0.03, H / 2 - 0.05), P((a + b) / 2, R * 1.115, 0.0), P(b, R + 0.02, -H / 2 + 0.04)], 0.0095, seg=5, samples=3), tube([P(b, R + 0.02, -H / 2 + 0.04), P((b + c) / 2, R * 1.115, 0.0), P(c, R + 0.03, H / 2 - 0.05)], 0.0095, seg=5, samples=3)]
    it.add(J(lace), paint('#b59a68', 'leather'), 1.0)
    it.add(ring((0, -H / 2 + 0.03, 0), R + 0.015, 0.018, seg=40), wood, 0.6)
    it.add(J([limb((math.cos(a) * (R + 0.01), H / 2 - 0.065, math.sin(a) * (R + 0.01)), (math.cos(a) * (R + 0.075), H / 2 - 0.04, math.sin(a) * (R + 0.075)), 0.012, 0.007, seg=6, rings=2) for a in [i / n * TAU for i in range(n)]]), bone, 0.9)
    # two long bones across the skin
    it.add(J([f.bone((-0.3, H / 2 + 0.05, 0.13), (0.26, H / 2 + 0.05, -0.08), 0.025), f.bone((-0.2, H / 2 + 0.085, -0.17), (0.2, H / 2 + 0.085, 0.24), 0.025)]), bone, 1.0)
    f.tilt([p[0] for p in it.parts[k0:]], (0.34, 0.2, 0.0), at=(0, 0.56, 0.0))
    # its stand: crossed legs, feet shod in iron
    legs = [beam((sx * 0.4, 0.0, sz * 0.36), (-sx * 0.12, 0.46, sz * 0.24), 0.06) for sx in (-1, 1) for sz in (-1, 1)] + [beam((-0.27, 0.13, sz * 0.32), (0.27, 0.13, sz * 0.32), 0.045) for sz in (-1, 1)] + [beam((sx * 0.27, 0.13, -0.33), (sx * 0.27, 0.13, 0.33), 0.045) for sx in (-1, 1)]
    it.add(J(legs), wood, 1.1)
    # trophies on a thong at its side
    it.add(J([tube([(0.36, 0.56, 0.2), (0.38, 0.44, 0.27), (0.36, 0.34, 0.29)], 0.006, seg=5), tube([(0.36, 0.56, 0.2), (0.33, 0.44, 0.31), (0.29, 0.38, 0.33)], 0.006, seg=5)]), paint('#5e4028', 'leather'), 0.3)
    f.skull(it, (0.35, 0.29, 0.3), 0.05, rot=(0.1, 0.4, 0.1), detail=0.7)
    it.finish()
