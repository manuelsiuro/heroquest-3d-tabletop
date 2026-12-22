"""What goes on its belly, hops or scuttles: frogs, coiled snakes, shells, crabs and beetles, krakens."""

import math
import random

from lib import kit, surface
from lib.anatomy import plinth
from lib.figure import Figure
from lib.kit import add, ball, lathe, lerp, limb, mul, sheet, tube
from lib.mats import paint

from . import serpent
from .beast import Beast
from .heads import place
from .shapes import spike

SIDES = (('L', 1), ('R', -1))


# ---------------------------------------------------------------- frogs and toads


def frog(name, hide, k=1.3, belly='#c9bd86', eye='#ffb52a', pupil='flat', r=0.1, fat=1.0, sac=0.0, dress=(), glow=1.6, eye_r=0.3, lips=None, web=1.0, kind='skin', rough=0.28, rear=0.09, slim=1.0, **kw):
    """A squat body leaning up on short forelegs, folded thighs, a mouth as wide as the head."""
    b = Beast(name, hide, k=k, kind=kind, claw='#1a1512', hide_kw=dict(rough=rough, wash=0.85, edge=0.5, vary=0.12), hip=(0.115, -0.13), withers=(0.115 + rear, 0.05), chest=0.1 * fat, loin=0.108 * fat, rump=0.09 * fat, wide=1.12 * fat ** 0.3, deep=0.92, x=0.09 * fat ** 0.5, sprawl=0.075, fore='hop', hind='hop', leg=0.046 * slim, shin=0.031 * slim, ankle=0.022 * slim, feet='web', foot=0.026, toe=web, seed=5,
              **{**dict(height=0.36 * k, base=0.4), **kw, 'motion': {**dict(cadence=2.0, stride=0.55), **kw.get('motion', {})}})
    b.body(neck=((0.13 + rear, 0.09, 0.085 * fat), (0.145 + rear, 0.12, 0.08 * fat)), tail=(), dress=list(dress(b)) if callable(dress) else list(dress), relax=4)
    fig = b.fig
    R = r * k
    P = place(add(b.at, b.S(0, 0.022, 0.035)), R, -0.08)
    b.P, b.r = P, R
    h = fig.skin('head', b.hide, voxel=0.0042, relax=3, detail=2.1, weight_passes=0)
    h.add(ball(P(0, 0.08, 0.05), R, sq=(1.15, 0.62, 1.05)), 'head')
    h.add(ball(P(0, 0.0, 0.42), R * 0.8, sq=(1.12, 0.5, 0.85)), 'head')
    for q in (-1, 1):
        h.add(ball(P(q * 0.66, 0.52, 0.18), R * eye_r * 1.32), 'head')

    def carve(o):
        for q in (-1, 1):
            kit.inflate(o, P(q * 0.17, 0.32, 1.08), R * 0.11, -R * 0.08)
        b.head_o, b.head_tree = o, surface.bvh(o)
    h.then(carve)
    iris = paint(eye, 'glow', emit=glow) if glow else paint(eye, 'gem', rough=0.08)
    black = paint('#070505', 'gem', rough=0.05)
    for q in (-1, 1):
        c = P(q * 0.8, 0.6, 0.3)
        fig.add(ball(c, R * eye_r, sub=3), iris, 'head', detail=1.3)
        d = kit.norm(kit.sub(P(q * 0.62, 0.12, 0.72), P(0, 0, 0)))
        sq = {'flat': (1.25, 0.42, 0.5), 'tall': (0.4, 1.25, 0.5), 'round': (0.8, 0.8, 0.5)}[pupil]
        fig.add(ball(add(c, mul(d, R * eye_r * 0.8)), R * eye_r * 0.52, sq=sq, rot=(0, q * 0.7, 0), sub=2), black, 'head', detail=0.6)
        fig.add(tube([P(q * 0.42, 0.72, 0.52), P(q * 0.74, 0.96, 0.34), P(q * 1.08, 0.72, 0.16)], [R * 0.05, R * 0.1, R * 0.05], seg=8), b.hide, 'head', detail=0.6)
    jaw = kit.fuse([ball(P(0, -0.32, 0.05), R * 0.98, sq=(1.12, 0.36, 1.05)), ball(P(0, -0.34, 0.42), R * 0.78, sq=(1.12, 0.32, 0.86))] + ([ball(P(0, -0.62 - sac * 0.12, 0.42), R * (0.62 + 0.3 * sac), sq=(1.2, 0.8, 0.95))] if sac else []), voxel=0.0045, relax=3)
    pale = paint(belly, 'skin', rough=rough, wash=0.7)
    fig.add(jaw, pale, 'jaw', detail=1.5)
    rim = [(math.sin(a) * 1.12, -0.13 - 0.05 * math.cos(a), 0.12 + math.cos(a) * 1.1) for a in [(i / 16 - 0.5) * 3.6 for i in range(17)]]
    fig.add(tube([P(*p) for p in rim], R * 0.055, seg=7, samples=2), paint(lips, 'skin', rough=0.3) if lips else pale, 'jaw', detail=0.8)
    fig.add(ball(P(0, -0.15, 0.3), R * 0.9, sq=(1.1, 0.2, 0.95)), paint('#4a1a1c', 'skin'), 'head', detail=0.4)
    fig.add(ball(b.S(0, 0.095, -0.02), 0.095 * k * fat, sq=(1.0, 0.72, 1.35)), pale, 'torso', detail=0.5)
    return b


# ---------------------------------------------------------------- snakes


def snake(name, mats, pattern, belly='#b7a878', eye='#ffae1a', thick=1.0, rise=0.375, head=0.036, height=None, base=0.34, turns=2.35, R0=0.235, neck=1.0, scale=0.0145, flare='#c9e04a', crown=None, hood=None, motion=None, tris=8000, lean=0.0, boss=False, neck_dress=None, **hd):
    """A coil with a raised neck. mats: scale paints, picked by pattern(row, a) -> index. hd: snake_head's options."""
    fig = Figure(name, height=height or rise + 0.09, base_r=base, tris=tris, boss=boss, motion={**dict(plan='serpent', cadence=1.4, heavy=min(0.6, max(0, thick - 1)), flare=flare), **(motion or {})})
    plinth(fig, 'monster')
    t = thick
    coil = serpent.spiral(R0, 0.075 + 0.02 * t, turns, 0.034 * t, 0.1 * t, start=2.5, n=46)
    e = coil[-1]
    y0 = 0.1 * t
    h = rise - y0
    up = [(e[0] * 0.3, y0 + h * 0.14, e[2] * 0.6 - 0.02), (0, y0 + h * 0.36, -0.045), (0, y0 + h * 0.65, -0.05), (0, y0 + h * 0.89, -0.015 + lean * 0.5), (0, rise, 0.045 + lean)]
    n = neck
    rad = [0.004] + [min(0.036 * t, 0.006 + 0.0034 * i * t) for i in range(1, len(coil))] + [0.035 * t, 0.032 * t * (0.5 + n * 0.5), 0.029 * t * n, 0.027 * t * n, 0.028 * t * n]
    o, path, radius = serpent.body_tube(coil + up, rad, samples=5, seg=22)
    m = len(coil) / (len(coil) + len(up))
    fig.bone('hips', None, (0, 0.03, 0), (0, 0.1, 0))
    fig.bone('torso', 'hips', (0, y0 + h * 0.18, -0.03), up[1])
    fig.bone('neck1', 'torso', up[2], up[3])
    fig.bone('head', 'neck1', add(up[4], (0, -0.005, -0.015)), add(up[4], (0, 0.005, 0.055)))
    fig.bone('jaw', 'head', add(up[4], (0, -0.01, 0.005)), add(up[4], (0, -0.035, 0.075)))
    fig.bone('tail1', 'hips', coil[7], coil[0])
    fig.socket('jaw', add(up[4], (0, -0.015, 0.095)))
    w = serpent.along(path, [(0, 'tail1'), (0.09, 'tail1'), (0.15, 'hips'), (m, 'hips'), (m + 0.03, 'torso'), (m + 0.055, 'torso'), (m + 0.075, 'neck1'), (1.0, 'neck1')])
    for s, mat in serpent.scale_texture(o, path, radius, scale * 0.86, scale * 1.07, mats, lift=0.1, pattern=pattern):
        fig.add(s, mat, weights=w, detail=0)
    fig.add(o, paint(belly, 'scale', wash=0.7), weights=w, detail=3.0)
    at = add(up[4], (0, 0.003, -0.005))
    serpent.snake_head(fig, at, head, mats[0], paint(belly, 'scale', wash=0.6), eye, **hd)
    fig.P = lambda x, y, z: add(at, (x * head, y * head, z * head))
    fig.r, fig.path, fig.radius, fig.w, fig.up, fig.m = head, path, radius, w, up, m
    if crown:
        crown(fig)
    if hood:
        spread_hood(fig, up, **hood)
    return fig


def spread_hood(fig, up, color, inner, marks=None, wide=0.13, k=1.0, lining='#d8c48a'):
    """A cobra's hood on the raised neck, facing forward, with bars across its lining."""
    top, bot = up[4], up[1]

    def fn(u, v, lift=0.0):
        s = (u - 0.5) * 2
        w = wide * k * math.sin(min(1, 0.12 + v * 0.95) * math.pi) ** 0.75
        c = lerp(top, bot, v * 0.95)
        c = (0, c[1], c[2] + 0.02 * math.sin(v * 3))
        return add(c, (s * w, 0.0, 0.03 * abs(s) ** 2 * (1 if w > 0.02 else 0) + lift))
    fig.add(sheet(fn, 20, 18, 0.009), color, 'neck1', detail=1.4)
    fig.add(sheet(lambda u, v: fn(0.08 + 0.84 * u, 0.06 + 0.86 * v, 0.0065), 16, 16, 0.003), inner, 'neck1', detail=0)
    if marks:
        bars = [tube([fn(0.5 + s * 0.4 * f, 0.2 + i * 0.085, 0.009) for s in (-1, -0.5, 0, 0.5, 1)], [0.002, 0.0045, 0.0055, 0.0045, 0.002], seg=6, samples=3) for i, f in enumerate((0.7, 0.95, 1.0, 1.0, 0.9, 0.75, 0.5))]
        fig.add(kit.join(bars, 'bars'), marks, 'neck1', detail=0)
    fig.hood_fn = fn


# ---------------------------------------------------------------- shells


def shell(fig, mat, bone='torso', c=(0, 0.2, 0), size=(0.2, 0.15, 0.24), scutes='low', peaks=None, seam=0.006, detail=2.4, rim=None, weights=None, seed=1, noise=0.004):
    """A turtle's or beetle's dome: size = half-width, height, half-length. scutes: low plates, or 'spiked' pyramids of
    height peaks. Returns S(a, t): the dome's surface by angle round the middle and distance from the top (0..1)."""
    rx, h, rz = size

    def S(a, t, lift=1.0):
        s = math.sin(t * math.pi / 2)
        y = math.cos(t * math.pi / 2) ** 0.8
        return add(c, (math.sin(a) * rx * s * lift, h * y * lift, math.cos(a) * rz * s * lift))
    dome = lathe([(0, 1)] + [(math.sin(t * math.pi / 2), math.cos(t * math.pi / 2) ** 0.8) for t in [i / 14 for i in range(1, 15)]] + [(1.07, -0.05), (0.98, -0.14), (0.6, -0.2), (0, -0.22)], seg=56)
    kit.deform(dome, lambda p: add(c, (p[0] * rx, p[1] * h, p[2] * rz)))
    kit.subdiv(dome, 1)
    kit.noise_displace(dome, noise, 0.03, seed=seed)
    cells = [(0.0, z) for z in (-0.72, -0.36, 0.0, 0.36, 0.72)] + [(q * 0.52, z) for q in (-1, 1) for z in (-0.52, -0.17, 0.18, 0.53)]
    tree = surface.bvh(dome)
    out = []
    for x, z in cells:
        hit = surface.cast(tree, add(c, (x * rx, h * 3, z * rz)), (0, -1, 0))
        if not hit:
            continue
        p, n = hit
        w = 0.2 * rz
        hi = peaks if peaks else 0.012
        o = lathe([(0, hi), (w * 0.12, hi * 0.92), (w * 0.62, hi * 0.42), (w * 0.95, 0.004), (w, -0.008), (0, -0.01)] if peaks else [(0, hi), (w * 0.55, hi * 0.95), (w * 0.85, hi * 0.6), (w, -0.008), (0, -0.01)], seg=6)
        kit.shade_flat(o)
        out.append(kit.aim(o, kit.norm(add(n, (0, 0, -0.35 if peaks else 0))), p))
    m = dict(weights=weights) if weights else dict(bone=bone)
    fig.add(dome, mat, **m, detail=detail)
    fig.add(kit.join(out, 'scutes'), mat, **m, detail=1.6 if peaks else 0.9)
    edge = []
    for i in range(24):
        a = (i + 0.5) / 24 * 6.283
        p = add(c, (math.sin(a) * rx * 1.05, -0.03 * h, math.cos(a) * rz * 1.05))
        d = kit.norm((math.sin(a), -0.12, math.cos(a)))
        edge.append(kit.aim(ball((0, 0, 0), 0.105 * rz, sq=(1.0, 0.75 if not peaks else 1.2, 0.5), sub=2), d, p))
    fig.add(kit.join(edge, 'rim'), rim or mat, **m, detail=1.0)
    return S, tree


# ---------------------------------------------------------------- crabs and beetles (on the spider's plan)


def scuttler(name, k=1.0, height=0.4, base=0.44, legs=None, flare='#8ae0ff', tris=8000, body_y=0.15, motion=None, plan='spider'):
    """The bones of a thing on eight legs: hips torso head, leg1..4 and shin1..4 on both sides. legs: number ->
    (hip z, knee z, foot z, reach). Returns the figure and the joints by leg."""
    fig = Figure(name, height=height, base_r=base, tris=tris, motion={**dict(plan=plan, stride=0.3, cadence=2.0, heavy=0.2, flare=flare), **(motion or {})})
    plinth(fig, 'monster')
    S = lambda *p: tuple(x * k for x in p)
    y = body_y
    fig.bone('hips', None, S(0, y, -0.04), S(0, y, 0.03))
    fig.bone('torso', 'hips', S(0, y, 0.03), S(0, y, 0.1))
    fig.bone('head', 'torso', S(0, y, 0.12), S(0, y, 0.2))
    J = {}
    for i, (hz, kz, fz, reach, hx, ky) in (legs or {1: (0.08, 0.15, 0.24, 0.27, 0.1, 0.23), 2: (0.03, 0.05, 0.08, 0.35, 0.11, 0.25), 3: (-0.03, -0.05, -0.08, 0.35, 0.11, 0.25), 4: (-0.08, -0.15, -0.24, 0.28, 0.1, 0.23)}).items():
        for s, q in SIDES:
            j = [S(q * hx, y, hz), S(q * (hx + (reach - hx) * 0.55), ky, kz), S(q * reach, 0.006, fz)]
            fig.bone('leg%d%s' % (i, s), 'torso', j[0], j[1])
            fig.bone('shin%d%s' % (i, s), 'leg%d%s' % (i, s), j[1], j[2])
            J[i, s] = j
    fig.socket('head', S(0, y + 0.02, 0.24))
    return fig, S, J


def scuttler_leg(fig, J, i, s, mat, r=0.02, tip=None, spur=0, detail=0.9):
    a, b, c = J[i, s]
    fig.add(kit.fuse([ball(a, r * 1.2), limb(a, b, r, r * 0.95, bulge=r * 0.25), ball(b, r)], voxel=max(0.0035, r * 0.2), relax=1), mat, 'leg%d%s' % (i, s), detail=detail)
    m = lerp(b, c, 0.45)
    fig.add(kit.join([limb(b, m, r * 0.88, r * 0.68), ball(m, r * 0.74, sub=2)], 'shin'), mat, 'shin%d%s' % (i, s), detail=detail)
    fig.add(tube([m, lerp(m, c, 0.5), c], [r * 0.64, r * 0.5, 0.001], seg=8), tip or mat, 'shin%d%s' % (i, s), detail=detail * 0.8)
    if spur:
        out = kit.norm((b[0], 0.25, 0))
        fig.add(kit.join([spike(lerp(b, c, t), add(out, (0, -0.4, 0)), r * spur, r * 0.3, 5) for t in (0.0, 0.18, 0.34)], 'spurs'), tip or mat, 'shin%d%s' % (i, s), detail=0.5)


# ---------------------------------------------------------------- squids


def kraken(name, k=1.0, skin='#8a2420', mottle='#1f6a6a', under='#d8a890', eye='#fff08a', height=0.86, base=0.45, tris=8300, boss=False, seed=7, reach=0.4):
    rnd = random.Random(seed)
    fig = Figure(name, height=height, base_r=base, tris=tris, boss=boss, motion=dict(plan='kraken', cadence=1.0, heavy=0.5, flare=eye))
    plinth(fig, 'monster')
    S = lambda *p: tuple(x * k for x in p)
    hide = paint(skin, 'skin', rough=0.3, wash=0.9, edge=0.5, vary=0.14)
    teal, pale = paint(mottle, 'skin', rough=0.3, vary=0.1), paint(under, 'skin', rough=0.35, wash=0.8)
    fig.bone('hips', None, S(0, 0.12, 0), S(0, 0.22, 0))
    fig.bone('torso', 'hips', S(0, 0.22, 0), S(0, 0.24, 0), deform=False)
    fig.bone('head', 'torso', S(0, 0.24, 0), S(0, 0.6, -0.08))
    fig.socket('head', S(0, 0.32, 0.2))
    body = fig.skin('mantle', hide, voxel=0.0065, relax=3, detail=2.1)
    body.add(ball(S(0, 0.17, 0), 0.13 * k, sq=(1.05, 0.75, 1.05)), 'hips')
    body.add(ball(S(0, 0.28, 0.01), 0.128 * k, sq=(1.1, 0.85, 1.0)), 'head')
    body.add(limb(S(0, 0.34, -0.01), S(0, 0.56, -0.07), 0.142 * k, 0.15 * k, bulge=0.012), 'head')
    body.add(limb(S(0, 0.56, -0.07), S(0, 0.76, -0.16), 0.148 * k, 0.045 * k), 'head')
    for q in (-1, 1):
        body.add(tube([S(q * 0.05, 0.4, 0.09), S(q * 0.115, 0.375, 0.085), S(q * 0.15, 0.32, 0.03)], [0.026 * k, 0.034 * k, 0.02 * k], seg=10), 'head')
        fin = lambda u, v, q=q: S(q * (0.09 + 0.17 * math.sin(u * math.pi) * v), 0.56 + 0.2 * u - 0.02 * v, -0.09 - 0.09 * u - 0.05 * v + 0.012 * math.sin(u * 18) * v)
        fig.add(sheet(fin, 14, 7, 0.011), hide, 'head', detail=0.8)

    def dress(o):
        tree = surface.bvh(o)
        blot = [kit.aim(ball((0, 0, 0), k * rnd.uniform(0.008, 0.026), sq=(1, 0.14, rnd.uniform(0.8, 1.5)), sub=2), n, p) for p, n in surface.spread(o, 0.036 * k, rnd, lambda p, n: n[2] < 0.75 or p[1] > 0.4 * k)]
        fig.add(kit.join(blot, 'blots'), teal, 'root', detail=0)
        for q in (-1, 1):
            p, n = surface.nearest(tree, S(q * 0.12, 0.315, 0.1))
            fig.add(ball(add(p, mul(n, -0.012 * k)), 0.036 * k, sub=3), paint(eye, 'glow', emit=2.2), 'head', detail=1.2)
            fig.add(ball(add(p, mul(n, 0.0215 * k)), 0.019 * k, sq=(1.35, 0.42, 0.6), rot=(0, q * 0.85, 0), sub=2), paint('#080506', 'paint', edge=0), 'head', detail=0.6)
    body.then(dress)
    for i in range(8):
        a = (i + 0.5) / 8 * 6.283
        d, side = (math.sin(a), 0, math.cos(a)), (math.cos(a), 0, -math.sin(a))
        curl = 1 if i % 2 else -1
        R = reach * (1.0 if i % 2 else 0.9)
        lift = 0.0 if i in (2, 5, 3, 4) else 0.16
        pts = [add(mul(d, 0.07 * k), (0, 0.15 * k, 0)), add(mul(d, 0.19 * k), (0, 0.13 * k + lift * 0.3, 0)), add(mul(d, 0.29 * k), (0, 0.04 * k + lift * 0.8, 0)), add(mul(d, R), add((0, 0.035 * k + lift * 1.3, 0), mul(side, 0.05 * curl))), add(mul(d, R * 0.98), add((0, 0.06 * k + lift * 1.9, 0), mul(side, 0.13 * curl))), add(mul(d, R * 0.82), add((0, 0.1 * k + lift * 2.1, 0), mul(side, 0.15 * curl))), add(mul(d, R * 0.77), add((0, 0.085 * k + lift * 1.9, 0), mul(side, 0.09 * curl)))]
        rad = [0.062 * k, 0.053 * k, 0.043 * k, 0.032 * k, 0.022 * k, 0.013 * k, 0.003]
        A, B = 'tent%d' % (i + 1), 'curl%d' % (i + 1)
        fig.bone(A, 'hips', pts[0], pts[2])
        fig.bone(B, A, pts[3], pts[5])
        fine = serpent.smooth_path(pts, 9)
        w = serpent.along(fine, [(0, 'hips'), (0.06, 'hips'), (0.2, A), (0.45, A), (0.62, B), (1.0, B)])
        o = tube(pts, rad, seg=14, samples=7)
        fig.add(o, hide, weights=w, detail=1.2)
        t2 = surface.bvh(o)
        cups, barbs, spots = [], [], []
        for j in range(5, len(fine) - 4, 2):
            f = kit.norm(kit.sub(fine[j + 1], fine[j - 1]))
            x = j / (len(fine) - 1) * 6
            r = rad[int(x)] + (rad[int(x) + 1] - rad[int(x)]) * (x - int(x))
            low = kit.norm(kit.sub((0, -1, 0), mul(f, -f[1])))
            s_ = kit.norm(kit.F(kit.V(f).cross(kit.V(low))))
            for e in (-1, 1):
                p, n = surface.nearest(t2, add(fine[j], add(mul(low, r * 0.75), mul(s_, e * r * 0.75))))
                cups.append(kit.aim(kit.ring((0, 0, 0), r * 0.27, r * 0.1, seg=10, rseg=5), n, p))
            if j % 6 == 5:
                p, n = surface.nearest(t2, add(fine[j], mul(low, -r)))
                barbs.append(spike(add(p, mul(n, -0.003)), add(n, mul(f, 0.5)), r * 1.0, r * 0.26, 5))
                spots.append(kit.aim(ball((0, 0, 0), r * 0.5, sq=(1, 0.16, 1.5), sub=2), n, p))
        fig.add(kit.join(cups, 'cups'), pale, weights=w, detail=0)
        fig.add(kit.join(barbs, 'barbs'), paint('#e0cfa0', 'bone'), weights=w, detail=0.7)
        fig.add(kit.join(spots, 'spots'), teal, weights=w, detail=0)
    return fig
