"""Snakes, and people whose lower half is one."""

import math
import random

from lib import kit, surface
from lib.kit import add, ball, limb, mul, tube
from lib.mats import paint


def spiral(R0, R1, turns, y0, y1, start=0.0, n=60, centre=(0, 0)):
    """Points of a coil winding inwards and up."""
    out = []
    for i in range(n):
        t = i / (n - 1)
        a = start + t * turns * 2 * math.pi
        R = R0 + (R1 - R0) * t
        out.append((centre[0] + math.sin(a) * R, y0 + (y1 - y0) * t, centre[1] + math.cos(a) * R))
    return out


def snake_head(fig, at, r, mat, belly, eye, fang=True, bone='head', jaw_bone='jaw', open_=0.35, brow=1.0, flat=0.72, inside='#8c3b42'):
    """A viper's wedge of a head facing +z; `at` is the back of the skull."""
    P = lambda x, y, z: add(at, (x * r, y * r, z * r))
    h = fig.skin('head', mat, voxel=max(0.0026, r * 0.05), relax=2, detail=2.2, weight_passes=0)
    h.add(ball(P(0, 0.1, 0.55), r, sq=(1.05, flat, 1.05)), bone)
    h.add(ball(P(0, 0.05, 1.55), r * 0.68, sq=(1.02, flat * 0.9, 1.25)), bone)
    for k in (-1, 1):
        h.add(ball(P(k * 0.62, 0.0, 0.45), r * 0.6, sq=(1, 0.75, 1.15)), bone)
        h.add(tube([P(k * 0.62, 0.42, 0.75), P(k * 0.56, 0.62 * brow, 1.2), P(k * 0.36, 0.42, 1.75)], [r * 0.14, r * 0.19, r * 0.1], seg=8), bone)

    def carve(o):
        for k in (-1, 1):
            kit.inflate(o, P(k * 0.68, 0.24, 1.28), r * 0.26, -r * 0.1)
            kit.inflate(o, P(k * 0.2, 0.16, 2.32), r * 0.12, -r * 0.09)
            kit.crease(o, P(k * 0.75, -0.2, 0.7), P(k * 0.35, -0.24, 2.3), r * 0.1, r * 0.05)
    h.then(carve)
    for k in (-1, 1):
        fig.add(ball(P(k * 0.56, 0.27, 1.28), r * 0.19, sq=(0.8, 1, 1.15), sub=2), paint(eye, 'glow', emit=2.6), bone, detail=1.2)
        fig.add(ball(P(k * 0.695, 0.27, 1.31), r * 0.1, sq=(0.42, 1.35, 0.34), rot=(0, k * 0.35, 0), sub=2), paint('#080605', 'paint', edge=0), bone, detail=0.9)
    jaw = kit.fuse([limb(P(0, -0.32, 0.55), P(0, -0.35 - open_, 2.05), r * 0.56, r * 0.4, sq=0.42, hint=(0, 1, 0)), ball(P(0, -0.33 - open_, 1.95), r * 0.44, sq=(1, 0.42, 1))], voxel=r * 0.05, relax=2)
    fig.add(jaw, belly, jaw_bone, detail=1.3)
    mouth = paint(inside, 'skin', rough=0.35)
    fig.add(ball(P(0, -0.2, 1.05), r * 0.5, sq=(1.0, 0.5, 1.5)), mouth, bone, detail=0.6)
    fig.add(limb(P(0, -0.24, 0.9), P(0, -0.23 - open_, 1.9), r * 0.4, r * 0.28, sq=0.3, hint=(0, 1, 0)), mouth, jaw_bone, detail=0.5)
    if fang:
        for k in (-1, 1):
            fig.add(tube([P(k * 0.27, -0.12, 2.02), P(k * 0.28, -0.42, 2.12), P(k * 0.27, -0.72, 1.98)], [r * 0.09, r * 0.065, r * 0.008], seg=7), paint('#efe6cc', 'bone'), bone, detail=0.9)
    ty = -0.18 - open_ * 0.55
    for k in (-1, 1):
        fig.add(tube([P(0, ty, 1.7), P(0, ty + 0.05, 2.6), P(k * 0.14, ty + 0.12, 2.95), P(k * 0.3, ty + 0.02, 3.3)], [r * 0.07, r * 0.055, r * 0.045, r * 0.01], seg=6, samples=3), paint('#a02038', 'skin'), jaw_bone, detail=0.6)
    return P


def scale_texture(o, path, radius, spacing, size, mat_groups, seed=1, lift=0.1, span=2.1, pattern=None):
    """Overlapping scales over the back of a tube body (baked): [(object, paint), ...]. pattern(row, a) -> which paint,
    a being the angle from the spine; by default a dark zigzag with pale edging."""
    rnd = random.Random(seed)
    tree = surface.bvh(o)
    groups = [[] for _ in mat_groups]
    dist, row = 0.0, 0
    for i in range(1, len(path) - 1):
        dist += kit.dist(path[i], path[i - 1])
        if dist < spacing:
            continue
        dist, row = 0.0, row + 1
        d = kit.norm(kit.sub(path[i - 1], path[i + 1]))
        up = (0, 1, 0) if abs(d[1]) < 0.75 else (0, 0, -1)
        up = kit.norm(kit.sub(up, mul(d, sum(up[j] * d[j] for j in range(3)))))
        side = kit.norm(kit.F(kit.V(d).cross(kit.V(up))))
        r = radius(i)
        n = max(3, int(2 * span * r / (size * 0.82)))
        for j in range(n):
            a = ((j + 0.5 * (row % 2)) / n - 0.5) * 2 * span
            n_ = add(mul(up, math.cos(a)), mul(side, math.sin(a)))
            p, nn = surface.nearest(tree, add(path[i], mul(n_, r)))
            groups[pattern(row, a) if pattern else mat_groups_pick(rnd, row, a, len(mat_groups))].append(surface.scale_plate(p, nn, d, size, size * 1.35, lift))
    return [(kit.join(g, 'scales'), m) for g, m in zip(groups, mat_groups) if g]


def mat_groups_pick(rnd, row, a, n):
    """0: ground colour; 1: the dark zigzag along the back; 2: pale edging."""
    if n == 1:
        return 0
    z = (row % 12) / 12 * 2 * math.pi
    mid = 0.62 * math.sin(z)
    off = abs(a - mid)
    if off < 0.36:
        return 1
    return 2 if n > 2 and off < 0.62 else 0


def smooth_path(points, samples):
    return [kit.F(p) for p in kit._spline([kit.V(p) for p in points], samples)]


def body_tube(points, radii, samples=4, seg=20, name='body', sq=1.0):
    """A tube plus its finer centre line and radius function."""
    o = tube(points, radii, seg=seg, samples=samples, name=name, sq=sq)
    path = smooth_path(points, samples)
    n = len(path)

    def radius(i):
        x = i / (n - 1) * (len(radii) - 1)
        k = min(int(x), len(radii) - 2)
        return radii[k] + (radii[k + 1] - radii[k]) * (x - k)
    return o, path, radius


def along(path, stops):
    """Weights by the nearest point of a path: stops = [(t, bone), ...] in rising t, blended between them."""
    import numpy as np

    P = np.array(path)

    def fn(p):
        i = int(np.argmin(((P - np.array(p)) ** 2).sum(axis=1)))
        t = i / (len(P) - 1)
        for (t0, b0), (t1, b1) in zip(stops, stops[1:]):
            if t <= t1:
                a = kit.smoothstep(t0, t1, t)
                return {b0: 1 - a, b1: a} if b0 != b1 else {b0: 1}
        return {stops[-1][1]: 1}
    return fn
