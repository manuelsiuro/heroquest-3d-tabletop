"""Heads that are not a person's: muzzles of dogs, rats, lizards and cattle, beaks, horns, manes. For any body."""

import math
import random

from lib import kit, surface
from lib.kit import add, ball, limb, mul, tube
from lib.mats import paint


def place(at, r, pitch=0.0, yaw=0.0):
    """Head coordinates: x sideways, y up, z forward from the skull's centre, in skull radii; pitch > 0 noses down."""
    c, s, cy, sy = math.cos(pitch), math.sin(pitch), math.cos(yaw), math.sin(yaw)

    def P(x, y, z):
        y, z = y * c - z * s, z * c + y * s
        x, z = x * cy + z * sy, z * cy - x * sy
        return (at[0] + x * r, at[1] + y * r, at[2] + z * r)
    return P


def beast_head(fig, at, r, mat, bone='head', jaw='jaw', pitch=0.0, yaw=0.0, **o):
    """A skull with a muzzle and a jaw that hangs open. Lengths in skull radii.

    long, wide, tip, deep   the muzzle: length, half-widths at root and tip, height against width
    drop                    how far its tip hangs below its root       skull   its proportions
    ear                     point round bat flop None; ear_size, ear_at, inner (colour)
    eye, glow, eye_at, eye_r, slit
    nose                    colour of the nose pad, or None            nostrils  True cuts two holes
    gape, teeth, fang       jaw opening, teeth a side, length of the long ones (0 = none); under: teeth in the jaw
    jawmat                  the jaw's paint if not the head's          tongue    colour, None or 'forked'
    whiskers                colour                                     soft      0..1 fur struck into the surface
    """
    o = {**dict(long=1.5, wide=0.6, tip=0.42, deep=0.85, drop=0.12, skull=(1.0, 0.92, 1.05), brow=1.0, cheek=1.0, ear='point', ear_size=1.0, ear_at=(0.55, 0.62, -0.25), inner='#5a3a34', eye='#ffb020', glow=2.4, eye_at=(0.6, 0.28, 0.72), eye_r=0.17, slit=False, nose='#0e0a08', nostrils=True, gape=0.35, teeth=5, fang=0.5, under=True, jawmat=None, tongue='#8a2f34', tooth='#d9c68c', whiskers=None, mouth='#2a0d0e', soft=0.0, detail=1.0, bridge=0.0, seed=1), **o}
    rnd = random.Random(o['seed'])
    P = place(at, r, pitch, yaw)
    R = (pitch, yaw, 0)
    L, W, T, dp = o['long'], o['wide'], o['tip'], o['deep']
    end = 0.45 + L
    h = fig.skin('head' if bone == 'head' else bone, mat, voxel=max(0.0024, r * 0.05), relax=2, detail=2.1 * o['detail'], weight_passes=0)
    h.add(ball(P(0, 0.1, 0), r, sq=o['skull'], rot=R), bone)
    h.add(tube([P(0, 0.0, 0.35), P(0, -o['drop'] * 0.4 + o['bridge'], 0.45 + L * 0.5), P(0, -o['drop'], end - T * 0.6)], [r * W * 1.15, r * (W * 0.55 + T * 0.5), r * T], sq=dp, seg=16, hint=(0, math.cos(pitch), math.sin(pitch))), bone)
    h.add(ball(P(0, -o['drop'], end - T * 0.6), r * T, sq=(1.05, dp, 1.0), rot=R), bone)
    ex, ey, ez = o['eye_at']
    for k in (-1, 1):
        h.add(tube([P(k * ex * 0.35, ey + 0.2, ez + 0.32), P(k * ex * 0.8, ey + 0.28 * o['brow'], ez + 0.12), P(k * (ex + 0.12), ey + 0.12, ez - 0.3)], [r * 0.13 * o['brow'], r * 0.2 * o['brow'], r * 0.14], seg=8), bone)
        h.add(ball(P(k * 0.62, -0.18, 0.2), r * 0.45 * o['cheek'], sq=(0.85, 1, 1.15), rot=R), bone)
        if o['ear'] in ('point', 'bat', 'flop', 'round'):
            ear(fig, h, P, r, k, o, bone, rnd)
    iris = paint(o['eye'], 'glow' if o['glow'] else 'gem', emit=o['glow'], edge=0, wash=0)
    tooth = paint(o['tooth'], 'bone')

    def face(b):
        for k in (-1, 1):
            c = P(k * ex, ey, ez)
            kit.inflate(b, c, r * 0.3, -r * 0.09)
        tree = surface.bvh(b)
        if o['soft']:
            short_coat(fig, b, mat, rnd, r * 0.2, lambda p, n: (0, -0.3, -1), o['soft'], gap=r * 0.13)
        for k in (-1, 1):
            p, n = surface.nearest(tree, P(k * ex, ey, ez))
            fig.add(ball(add(p, mul(n, -r * o['eye_r'] * 0.35)), r * o['eye_r'], sub=2), iris, bone, detail=1.2)
            if o['slit']:
                fig.add(ball(add(p, mul(n, r * o['eye_r'] * 0.56)), r * o['eye_r'] * 0.5, sq=(0.4, 1.4, 0.4), sub=2), paint('#080605', 'paint', edge=0), bone, detail=0.5)
            if o['nostrils']:
                kit.inflate(b, P(k * T * 0.45, -o['drop'] + T * 0.35 * dp, end + T * 0.3), r * T * 0.42, -r * T * 0.28)
        if not o['teeth']:
            return
        out = []
        for k in (-1, 1):
            for i in range(o['teeth']):
                t = i / max(1, o['teeth'] - 1)
                z = end + T * 0.05 - t * L * 0.72
                x = T * 0.62 + (W - T) * 0.8 * t
                hit = surface.cast(tree, P(k * x, -3, z), kit.sub(P(0, 1, 0), P(0, 0, 0)))
                b0 = hit[0] if hit else P(k * x, -o['drop'] - T * dp * 0.8, z)
                big = o['fang'] and i == (1 if o['teeth'] > 3 else 0)
                n_ = o['fang'] if big else 0.17 + 0.06 * (i % 2)
                up = kit.sub(P(0, 1, 0), P(0, 0, 0))
                out.append(tube([add(b0, mul(up, 0.1)), add(b0, mul(up, -n_ * 0.55)), add(b0, add(mul(up, -n_), mul(kit.sub(P(0, 0, 1), P(0, 0, 0)), -0.06)))], [r * (0.1 if big else 0.07), r * (0.07 if big else 0.05), r * 0.008], seg=6, samples=2))
        fig.add(kit.join(out, 'teeth'), tooth, bone, detail=1.2)
    h.then(face)
    if o['nose']:
        fig.add(ball(P(0, -o['drop'] + T * 0.25 * dp, end + T * 0.25), r * T * 0.62, sq=(1.15, 0.78, 0.72), rot=R), paint(o['nose'], 'paint', edge=0.5), bone, detail=0.8)
    # the jaw
    if jaw:
        g = o['gape']
        jz = end - T * 0.75
        jy = -o['drop'] - dp * T * 0.72 - g
        root = -0.42 * max(0.8, dp)
        j = kit.fuse([tube([P(0, root, 0.2), P(0, (root + jy) / 2 - 0.05, 0.4 + L * 0.42), P(0, jy, jz)], [r * W * 0.95, r * (W * 0.45 + T * 0.42), r * T * 0.8], sq=0.55, seg=14, hint=(0, math.cos(pitch), math.sin(pitch))), ball(P(0, jy, jz), r * T * 0.85, sq=(1.05, 0.55, 1), rot=R), ball(P(W * 0.75, root + 0.1, 0.12), r * 0.24), ball(P(-W * 0.75, root + 0.1, 0.12), r * 0.24)], voxel=max(0.0024, r * 0.05), relax=2)
        tj = surface.bvh(j)
        fig.add(j, o['jawmat'] or mat, jaw, detail=1.3 * o['detail'])
        up = kit.sub(P(0, 1, 0), P(0, 0, 0))
        if o['teeth'] and o['under']:
            low = []
            for k in (-1, 1):
                for i in range(o['teeth']):
                    t = i / max(1, o['teeth'] - 1)
                    z, x = jz + T * 0.45 - t * L * 0.68, T * 0.42 + (W - T) * 0.7 * t
                    hit = surface.cast(tj, P(k * x, 3, z), mul(up, -1))
                    if hit:
                        n_ = o['fang'] * 0.75 if (o['fang'] and i == 0) else 0.16
                        low.append(tube([add(hit[0], mul(up, -0.08)), add(hit[0], mul(up, n_))], [r * (0.085 if i == 0 else 0.06), r * 0.008], seg=6, samples=2))
            if low:
                fig.add(kit.join(low, 'lowteeth'), tooth, jaw, detail=1.0)
        fig.add(ball(P(0, -0.32 * dp, 0.5), r * W * 0.75, sq=(1, 0.75, 1.4), rot=R), paint(o['mouth'], 'skin', rough=0.35), bone, detail=0.4)
        if o['tongue'] == 'forked':
            y = jy + 0.18
            for k in (-1, 1):
                fig.add(tube([P(0, root * 0.8, 0.5), P(0, y, end * 0.8), P(0, y - 0.05, end + 0.45), P(k * 0.16, y - 0.12, end + 0.85)], [r * 0.1, r * 0.08, r * 0.055, r * 0.01], seg=6), paint('#a02038', 'skin'), jaw, detail=0.5)
        elif o['tongue']:
            fig.add(limb(P(0, (root + jy) / 2 + 0.16, 0.5), P(0, jy + 0.16 * T + 0.1, jz + T * 0.1), r * W * 0.5, r * T * 0.5, sq=0.35, hint=(0, 1, 0)), paint(o['tongue'], 'skin', rough=0.35), jaw, detail=0.6)
    if o['whiskers']:
        w = [tube([P(k * T * 0.8, -o['drop'] - 0.02 * i, end - 0.25), P(k * (T + 0.5), -o['drop'] + 0.18 - 0.16 * i, end - 0.35), P(k * (T + 1.15), -o['drop'] + 0.15 - 0.3 * i, end - 0.75)], [r * 0.026, r * 0.02, r * 0.006], seg=4, samples=3) for k in (-1, 1) for i in range(3)]
        fig.add(kit.join(w, 'whiskers'), paint(o['whiskers'], 'fur', grain=0.2), bone, detail=0.9)
    return P


def ear(fig, skin, P, r, k, o, bone, rnd):
    x, y, z = o['ear_at']
    s = o['ear_size']
    if o['ear'] == 'point':
        skin.add(tube([P(k * x, y - 0.12, z), P(k * (x + 0.18 * s), y + 0.5 * s, z - 0.12), P(k * (x + 0.26 * s), y + 1.0 * s, z - 0.3)], [r * 0.36 * s, r * 0.28 * s, r * 0.03], sq=0.42, seg=12), bone)
        fig.add(tube([P(k * (x + 0.02), y + 0.05, z + 0.13), P(k * (x + 0.17 * s), y + 0.48 * s, z + 0.0), P(k * (x + 0.23 * s), y + 0.8 * s, z - 0.17)], [r * 0.19 * s, r * 0.17 * s, r * 0.02], sq=0.35, seg=10), paint(o['inner'], 'skin'), bone, detail=0.5)
    elif o['ear'] == 'round':
        skin.add(ball(P(k * (x + 0.12), y + 0.22 * s, z), r * 0.42 * s, sq=(1, 1.05, 0.35), rot=(0, k * 0.45, 0)), bone)
        fig.add(ball(P(k * (x + 0.16), y + 0.22 * s, z + 0.12 * s), r * 0.29 * s, sq=(1, 1.05, 0.25), rot=(0, k * 0.45, 0)), paint(o['inner'], 'skin'), bone, detail=0.5)
    elif o['ear'] == 'flop':
        skin.add(tube([P(k * (x + 0.05), y - 0.1, z), P(k * (x + 0.55 * s), y - 0.05, z - 0.08), P(k * (x + 1.0 * s), y - 0.45 * s, z - 0.05)], [r * 0.17 * s, r * 0.27 * s, r * 0.05], sq=0.4, seg=10), bone)
    else:  # bat: a tall ribbed funnel
        def shell(u, v):
            a = (u - 0.5) * 2.5
            w = 0.62 * s * math.sin(min(1, v * 1.15 + 0.12) * math.pi * 0.86) ** 0.8
            return P(k * (x + 0.35 * v * s) + math.sin(a) * w * 0.62, y - 0.15 + 1.75 * s * v * (1 - 0.12 * abs(a)), z + 0.16 - (1 - math.cos(a)) * -0.35 * w - 0.25 * v)
        fig.add(kit.sheet(shell, 10, 12, r * 0.07), paint(o['inner'], 'skin'), bone, detail=1.0)


def short_coat(fig, o, mat, rnd, long, flow, dense=1.0, gap=None, spots=None, keep=None, lift=0.12):
    """Short locks struck over a hide and baked: flow(p, n) = the way they lie. spots: a second paint and a test."""
    out, dark = [], []
    for p, n in surface.spread(o, gap or long * 0.55, rnd, keep):
        d = add(surface.along(flow(p, n), n), tuple(rnd.uniform(-0.3, 0.3) for _ in range(3)))
        d = surface.along(d, n)
        L = long * rnd.uniform(0.75, 1.2) * dense
        lock = tube([add(p, mul(n, -0.0015)), add(p, add(mul(d, L * 0.5), mul(n, L * lift))), add(p, add(mul(d, L), mul(n, L * lift * 0.4)))], [L * 0.19, L * 0.16, L * 0.02], seg=5, sq=0.6, samples=2)
        (dark if spots and spots[1](p) else out).append(lock)
    if out:
        fig.add(kit.join(out, 'coat'), mat, 'root', detail=0)
    if dark:
        fig.add(kit.join(dark, 'coat2'), spots[0], 'root', detail=0)


def horns(fig, P, r, pts, thick, mat, bone='head', ridges=6, tip=0.04, detail=1.0, sides=(-1, 1)):
    """A pair of horns through pts (for the left one, x > 0), with growth rings."""
    for k in sides:
        path = [P(k * x, y, z) for x, y, z in pts]
        n = len(pts)
        rad = [r * thick * (1 - (i / (n - 1)) ** 1.3 * (1 - tip)) for i in range(n)]
        fig.add(tube(path, rad, seg=10, samples=5), mat, bone, detail=detail)
        fine = [kit.F(p) for p in kit._spline([kit.V(p) for p in path], 8)]
        rings = []
        for i in range(ridges):
            t = (i + 0.6) / ridges * 0.62
            j = int(t * (len(fine) - 2))
            q = fine[j]
            d = kit.norm(kit.sub(fine[j + 1], fine[j]))
            w = r * thick * (1 - t ** 1.3 * (1 - tip))
            rings.append(kit.aim(kit.ring((0, 0, 0), w * 0.98, w * 0.13, seg=14, rseg=5), d, q))
        if rings:
            fig.add(kit.join(rings, 'ridges'), mat, bone, detail=0)


HORNS = dict(
    nub=[(0.42, 0.75, 0.35), (0.48, 1.05, 0.38), (0.5, 1.25, 0.3)],
    imp=[(0.45, 0.72, 0.4), (0.62, 1.15, 0.35), (0.72, 1.5, -0.05), (0.7, 1.65, -0.5)],
    up=[(0.45, 0.7, 0.2), (0.75, 1.1, 0.15), (0.85, 1.7, 0.2), (0.7, 2.3, 0.3)],
    bull=[(0.7, 0.5, 0.0), (1.3, 0.6, 0.05), (1.75, 1.0, 0.25), (1.75, 1.6, 0.5)],
    yak=[(0.6, 0.6, -0.1), (1.4, 0.55, -0.05), (2.1, 0.95, 0.2), (2.15, 1.7, 0.5), (1.8, 2.2, 0.55)],
    ram=[(0.55, 0.65, 0.0), (0.95, 1.0, -0.4), (1.3, 0.55, -0.85), (1.35, -0.15, -0.5), (1.25, -0.35, 0.15), (1.45, 0.05, 0.5)],
    swept=[(0.45, 0.65, 0.0), (0.65, 1.0, -0.5), (0.8, 1.1, -1.15), (0.8, 1.4, -1.75)],
    goat=[(0.35, 0.8, 0.1), (0.5, 1.4, -0.05), (0.7, 1.75, -0.6), (0.85, 1.6, -1.15)],
)


def beak(fig, P, r, mat, long=0.9, hook=0.45, thick=0.4, open_=0.25, bone='head', jaw=None):
    """A hooked beak: birds, turtles, squids."""
    fig.add(tube([P(0, 0.12, 0.62), P(0, 0.14, 0.75 + long * 0.45), P(0, -0.02, 0.8 + long * 0.9), P(0, -hook, 0.78 + long)], [r * thick * 1.15, r * thick * 0.95, r * thick * 0.55, r * 0.03], seg=14, samples=5), mat, bone, detail=1.2)
    fig.add(tube([P(0, -0.22 - open_ * 0.3, 0.55), P(0, -0.26 - open_ * 0.7, 0.72 + long * 0.4), P(0, -0.2 - open_, 0.72 + long * 0.75)], [r * thick * 0.85, r * thick * 0.6, r * 0.05], seg=12, sq=0.6, samples=4, hint=(0, 1, 0)), mat, jaw or bone, detail=0.8)


def lock_run(rnd, tree, spots, long, lean, r):
    """Standing locks (a mane, a bristling back) at the surface points under `spots` [(origin, direction)]."""
    out = []
    for o, d in spots:
        hit = surface.cast(tree, o, d)
        if hit:
            p, n = hit
            L = long * rnd.uniform(0.75, 1.2)
            tip = add(p, add(mul(n, L * 0.7), mul(lean, L * 0.7)))
            m = add(p, add(mul(n, L * 0.5), mul(lean, L * 0.22)))
            out.append(tube([add(p, mul(n, -r * 0.7)), m, tip], [r, r * 0.85, r * 0.05], seg=6, sq=0.7, samples=3))
    return kit.join(out, 'mane') if out else None
