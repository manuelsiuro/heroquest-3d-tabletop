"""Spiders, and insects that hang in the air."""

import math
import random

from lib import kit, surface
from lib.anatomy import plinth
from lib.figure import Figure
from lib.kit import add, ball, lerp, limb, mul, sheet, tube
from lib.mats import paint

from .creepers import scuttler, scuttler_leg
from .shapes import spike

SIDES = (('L', 1), ('R', -1))
LEGS = {1: (0.08, 0.16, 0.26, 0.26, 0.07, 0.27), 2: (0.045, 0.06, 0.1, 0.36, 0.085, 0.3), 3: (0.005, -0.05, -0.09, 0.36, 0.085, 0.3), 4: (-0.035, -0.17, -0.27, 0.28, 0.07, 0.29)}


def spider(name, body, leg, k=1.0, y=0.16, height=0.44, base=0.44, thorax=0.085, ab=(0.13, (1, 0.95, 1.15)), ab_at=(0.05, -0.19), ab_mat=None, legs=None, leg_r=0.017, tip=None, spur=0, hair=None, hair_long=0.03, hair_gap=0.026,
           eyes='#1a0f0c', eye_glow=0.0, eye_r=0.012, big_eyes=0.0, fang='#1a1010', fang_long=0.06, bands=None, dress=None, tris=8000, flare='#8ae0ff', motion=None, face=1.0, thick=None):
    """ab: the abdomen's radius and proportions, ab_at: its height above the thorax and its z. big_eyes: radius of a
    front pair. bands: a paint ringing the legs. hair: paint of the bristles. dress(fig, abdomen, S): the pattern."""
    fig, S, J = scuttler(name, k, height=height, base=base, legs=legs or LEGS, flare=flare, tris=tris, body_y=y, motion={**dict(plan='spider', cadence=2.4), **(motion or {})})
    rnd = random.Random(sum(map(ord, name)))
    ac = S(0, y + ab_at[0], ab_at[1])
    fig.bone('abdomen', 'hips', S(0, y, -0.06), ac)
    th = kit.fuse([ball(S(0, y, 0.035), thorax * k, sq=(1.0, 0.7, 1.2)), ball(S(0, y + 0.01, 0.12), thorax * 0.72 * k, sq=(1.05, 0.85, 0.9)), limb(S(0, y, -0.02), S(0, y + ab_at[0] * 0.5, -0.085), 0.035 * k, 0.03 * k)], 0.0045 * k, 2)
    if hair is None:
        for i in range(4):  # furrows from the middle of the carapace
            for q in (-1, 1):
                tree = surface.bvh(th)
                a = 0.5 + i * 0.6
                surface.groove(th, [surface.nearest(tree, S(q * math.sin(a) * t * 0.1, y + 0.09, 0.03 + math.cos(a) * t * 0.1))[0] for t in (0.15, 0.45, 0.75, 1.0)], 0.007 * k, 0.004 * k)
    fig.add(th, body, 'torso', detail=1.6)
    o = ball(ac, ab[0] * k, sq=ab[1], sub=5)
    kit.deform(o, lambda p: (p[0], p[1], p[2] - max(0, ac[2] - p[2]) * 0.18))
    if dress:
        dress(fig, o, S)
    fig.add(o, ab_mat or body, 'abdomen', detail=2.4)
    back = (0, ac[1] - ab[0] * ab[1][1] * 0.25 * k, ac[2] - ab[0] * ab[1][2] * 1.12 * k)
    fig.add(kit.join([kit.aim(kit.lathe([(0, 0.03), (0.007, 0.024), (0.012, 0), (0, -0.01)], seg=8), (q * 0.4, -0.4, -1), add(back, (q * 0.012 * k, 0, 0.012))) for q in (-1, 0, 1)], 'spinnerets'), leg, 'abdomen', detail=0.5)
    H = lambda x, yy, z: S(x * face, y + yy, 0.12 + z)
    for s, q in SIDES:
        fig.add(kit.fuse([ball(H(q * 0.025, -0.008, 0.055), 0.029 * k, sq=(0.9, 1.2, 1)), limb(H(q * 0.026, -0.01, 0.06), H(q * 0.028, -0.045, 0.075), 0.026 * k, 0.018 * k)], 0.0035, 1), body, 'head', detail=0.8)
        fig.add(tube([H(q * 0.028, -0.045, 0.078), H(q * 0.03, -0.045 - fang_long * 0.5, 0.088), H(q * 0.016, -0.045 - fang_long, 0.066)], [0.013 * k, 0.0095 * k, 0.0008], seg=8), paint(fang, 'gem', rough=0.1), 'head', detail=0.8)
        fig.add(tube([H(q * 0.05, -0.01, 0.045), H(q * 0.078, 0.025, 0.085), H(q * 0.07, -0.03, 0.12), H(q * 0.055, -0.07, 0.125)], [0.012 * k, 0.0105 * k, 0.0095 * k, 0.004], seg=7), leg, 'head', detail=0.6)
    em = paint(eyes, 'glow' if eye_glow else 'gem', rough=0.03, emit=eye_glow)
    spots = [(0.018, 0.045, 0.052, 1.0), (0.04, 0.05, 0.034, 0.8), (0.022, 0.066, 0.03, 0.75), (0.05, 0.034, 0.028, 0.6)] if not big_eyes else [(0.029, 0.035, 0.055, big_eyes / eye_r), (0.06, 0.044, 0.03, big_eyes * 0.55 / eye_r), (0.048, 0.07, -0.005, 0.7), (0.062, 0.062, -0.03, 0.8)]
    fig.add(kit.join([ball(H(q * a, b, c), eye_r * r * k, sub=3 if r > 1.5 else 2) for q in (-1, 1) for a, b, c, r in spots], 'eyes'), em, 'head', detail=1.0)
    if big_eyes:
        fig.add(kit.join([ball(H(q * 0.021, 0.047, 0.055 + big_eyes * 0.88), big_eyes * 0.2 * k, sub=2) for q in (-1, 1)], 'glints'), paint('#eaf6ff', 'glow', emit=0.9), 'head', detail=0)
    for i in range(1, 5):
        for s, q in SIDES:
            r = leg_r * (thick or {}).get(i, 1.0) * k
            scuttler_leg(fig, J, i, s, leg, r=r, tip=tip, spur=spur)
            a, b, c = J[i, s]
            if bands:
                out = [kit.aim(kit.ring((0, 0, 0), r * w, r * 0.2, seg=12, flat=2.6), kit.norm(kit.sub(e, d)), lerp(d, e, t)) for d, e, t, w in ((a, b, 0.55, 1.12), (a, b, 0.92, 0.95), (b, c, 0.3, 0.72), (b, c, 0.5, 0.62))]
                fig.add(kit.join(out[:2], 'bands'), bands, 'leg%d%s' % (i, s), detail=0)
                fig.add(kit.join(out[2:], 'bands'), bands, 'shin%d%s' % (i, s), detail=0)
            if hair:
                for bone, d, e, t0, t1, w in (('leg', a, b, 0.15, 0.98, 1.0), ('shin', b, c, 0.02, 0.6, 0.75)):
                    x = kit.norm(kit.sub(e, d))
                    u = kit.norm(kit.F(kit.V(x).cross(kit.V((0.2, 0.3, 0.93)))))
                    v = kit.F(kit.V(x).cross(kit.V(u)))
                    n = 15
                    bl = []
                    for j in range(n):
                        A = j * 2.4 + i
                        n_ = add(mul(u, math.cos(A)), mul(v, math.sin(A)))
                        p = add(lerp(d, e, t0 + (t1 - t0) * j / n), mul(n_, r * w * 0.75))
                        bl.append(spike(p, add(n_, mul(x, 0.9)), hair_long * k * rnd.uniform(0.8, 1.2), r * 0.24, 4))
                    fig.add(kit.join(bl, 'bristles'), hair, '%s%d%s' % (bone, i, s), detail=0.5)
    if hair:
        for obj, bone in ((o, 'abdomen'), (th, 'torso')):
            tufts = [spike(add(p, mul(n, -0.003)), add(n, (0, -0.25, -1.1)), hair_long * k * rnd.uniform(0.9, 1.5), 0.0058 * k, 4) for p, n in surface.spread(obj, hair_gap * k, rnd, lambda p, n: n[1] > -0.5)]
            fig.add(kit.join(tufts[::3], 'fur'), hair, bone, detail=0.9)
            fig.add(kit.join(tufts[1::3] + tufts[2::3], 'fur'), hair, bone, detail=0)
    return fig, S, J


def patch(o, c, r, sq=(1, 0.14, 1)):
    """A painted spot lying on a surface near c."""
    p, n = surface.nearest(surface.bvh(o), c)
    return kit.aim(ball((0, 0, 0), r, sq=sq, sub=3), n, p)


def line_on(o, pts, r):
    """A painted line over a surface."""
    t = surface.bvh(o)
    return tube([surface.nearest(t, p)[0] for p in pts], r, seg=6)


def hanging(name, y=0.5, k=1.0, height=0.8, base=0.3, tris=8000, flare='#ffd86a', drop=0.36, motion=None):
    """The bones of a thing on wings: hips torso head jaw, legL/R, tail1..3. Wings are the caller's."""
    fig = Figure(name, height=height, base_r=base, tris=tris, motion={**dict(plan='flyer', flutter=True, drop=drop, attack='bite', flare=flare), **(motion or {})})
    plinth(fig, 'monster')
    S = lambda x, yy, z: (x * k, y + yy * k, z * k)
    fig.bone('hips', None, S(0, -0.02, -0.03), S(0, 0, 0.02))
    fig.bone('torso', 'hips', S(0, 0, 0.02), S(0, 0.01, 0.08))
    fig.bone('head', 'torso', S(0, 0.01, 0.1), S(0, 0.02, 0.18))
    fig.bone('jaw', 'head', S(0, 0, 0.13), S(0, -0.01, 0.2))
    fig.socket('jaw', S(0, 0, 0.2))
    return fig, S


def pane(fig, side, root, spans, color, top, vein, bone='wing', parent='torso', alpha=0.45, glow=0.2, veins=5, first=True, r=0.0042):
    """A clear insect wing: spans = outline points relative to the root, from the leading edge round to the trailing
    edge (for the left side). Veins are solid."""
    q = 1 if side == 'L' else -1
    pts = [add(root, (q * x, y, z)) for x, y, z in spans]
    name = bone + side
    if first:
        fig.bone(name, parent, root, pts[len(pts) // 3])
    edge = [kit.F(p) for p in kit._spline([kit.V(p) for p in [root] + pts + [root]], 6)]
    m = len(edge) - 1

    def fn(u, v):
        x = u * m
        i = min(int(x), m - 1)
        e = lerp(edge[i], edge[i + 1], x - i)
        c = lerp(root, e, v)
        return add(c, (0, 0.006 * math.sin(v * 9 + u * 17) * v, 0))
    fig.ghost(sheet(fn, 40, 5, 0.003), color, name, top=top, alpha=alpha, glow=glow)
    lines = [tube(edge[: m // 2 + 2], [r * 1.5] * (m // 2 + 1) + [r * 0.5], seg=6, samples=1)]
    for i in range(veins):
        u = 0.12 + 0.7 * (i + 0.5) / veins
        lines.append(tube([fn(u + 0.05 * (1 - v) * math.sin(i), v) for v in (0.03, 0.35, 0.7, 1.0)], [r, r * 0.8, r * 0.6, r * 0.3], seg=5))
    for v in (0.45, 0.75):
        lines.append(tube([fn(0.14 + 0.65 * i / 10, v + 0.05 * (i % 2)) for i in range(11)], r * 0.5, seg=4, samples=1))
    fig.add(kit.join(lines, 'veins'), vein, name, detail=1.0)
    return fn
