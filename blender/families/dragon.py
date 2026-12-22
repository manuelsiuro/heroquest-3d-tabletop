"""Winged dragons on four legs."""

import math
import random

from lib import kit, surface
from lib.kit import add, ball, lerp, limb, mul, tube
from lib.mats import paint


def dragon(fig, k=1.0, hide=None, plates=None, belly=None, wing=None, horn=None, claw=None, glow='#58c8ff', cracks=True, seed=5, horns='forked', wing_ribs=4):
    """Bones: hips torso neck1 head jaw, legF/B, shinF/B, tail1..4, wingL/R, tipL/R. About 1.05 tall at k = 1."""
    S = lambda *p: tuple(x * k for x in p)
    rnd = random.Random(seed)
    NECK = [S(0, 0.44, 0.1), S(0, 0.53, 0.19), S(0, 0.645, 0.215), S(0, 0.745, 0.205), S(0, 0.8, 0.24)]
    TAIL = [S(0, 0.37, -0.22), S(0.02, 0.3, -0.31), S(0.09, 0.17, -0.35), S(0.2, 0.085, -0.32), S(0.31, 0.055, -0.2), S(0.355, 0.075, -0.06)]
    fig.bone('hips', None, S(0, 0.38, -0.16), S(0, 0.4, 0.0))
    fig.bone('torso', 'hips', S(0, 0.4, 0.0), S(0, 0.46, 0.12))
    fig.bone('neck1', 'torso', NECK[1], NECK[3])
    fig.bone('head', 'neck1', NECK[4], add(NECK[4], S(0, 0.0, 0.14)))
    fig.bone('jaw', 'head', add(NECK[4], S(0, -0.02, 0.04)), add(NECK[4], S(0, -0.05, 0.16)))
    for i in range(4):
        fig.bone('tail%d' % (i + 1), 'tail%d' % i if i else 'hips', TAIL[i], TAIL[i + 1])
    body = fig.skin('body', hide, voxel=0.0068 * k, relax=3, detail=1.9)
    B = lambda p, r, bone, **o: body.add(ball(S(*p), r * k, **o), bone)
    B((0, 0.405, 0.05), 0.125, 'torso', sq=(0.92, 1.12, 1.15), rot=(-0.2, 0, 0))
    B((0, 0.375, -0.07), 0.108, 'torso', sq=(0.9, 0.95, 1.25))
    B((0, 0.375, -0.17), 0.112, 'hips', sq=(0.95, 0.95, 1.05))
    body.add(limb(S(0, 0.42, 0.08), NECK[1], 0.1 * k, 0.074 * k), 'torso')
    for a, b, r0, r1, bone in ((1, 2, 0.074, 0.06, 'neck1'), (2, 3, 0.06, 0.05, 'neck1'), (3, 4, 0.05, 0.046, 'head')):
        body.add(limb(NECK[a], NECK[b], r0 * k, r1 * k), bone)
    tr = (0.078, 0.062, 0.046, 0.032, 0.021, 0.008)
    for i in range(5):
        body.add(limb(TAIL[i], TAIL[i + 1], tr[i] * k, tr[i + 1] * k), 'tail%d' % min(4, i + 1))
    for s, q in (('L', 1), ('R', -1)):
        f = [S(q * 0.1, 0.38, 0.09), S(q * 0.145, 0.215, 0.05), S(q * 0.15, 0.04, 0.11)]
        h = [S(q * 0.1, 0.36, -0.18), S(q * 0.155, 0.23, -0.12), S(q * 0.155, 0.12, -0.215), S(q * 0.16, 0.03, -0.17)]
        fig.bone('legF' + s, 'torso', f[0], f[1])
        fig.bone('shinF' + s, 'legF' + s, f[1], f[2])
        fig.bone('legB' + s, 'hips', h[0], h[1])
        fig.bone('shinB' + s, 'legB' + s, h[1], h[2])
        body.add(ball(f[0], 0.07 * k, sq=(0.75, 1.15, 1)), 'legF' + s)
        body.add(limb(f[0], f[1], 0.056 * k, 0.042 * k, bulge=0.01 * k), 'legF' + s)
        body.add(limb(f[1], f[2], 0.041 * k, 0.031 * k, bulge=0.007 * k, at=0.25), 'shinF' + s)
        body.add(ball(h[0], 0.095 * k, sq=(0.7, 1.12, 1.05)), 'legB' + s)
        body.add(limb(h[0], h[1], 0.074 * k, 0.05 * k, bulge=0.01 * k), 'legB' + s)
        body.add(limb(h[1], h[2], 0.046 * k, 0.032 * k), 'shinB' + s)
        body.add(limb(h[2], h[3], 0.032 * k, 0.031 * k), 'shinB' + s)
        for bone, a in (('shinF' + s, f[2]), ('shinB' + s, h[3])):
            nails = []
            for t in (-0.55, 0.0, 0.55):
                e = add(a, S(math.sin(t + q * 0.12) * 0.066, -0.016 - (a[1] / k - 0.03), math.cos(t) * 0.066))
                e = (e[0], 0.017 * k, e[2])
                body.add(limb(a, e, 0.025 * k, 0.0165 * k), bone)
                d = kit.norm((e[0] - a[0], 0, e[2] - a[2]))
                nails.append(tube([add(e, mul(d, 0.004 * k)), add(e, add(mul(d, 0.027 * k), S(0, 0.006, 0))), add(e, add(mul(d, 0.05 * k), S(0, -0.014, 0)))], [0.0135 * k, 0.01 * k, 0.0008], seg=7))
            fig.add(kit.join(nails, 'claws'), claw, bone, detail=0.9)
        wings(fig, S, s, q, wing, hide, claw, k, wing_ribs, rnd)

    centre = [TAIL[4], TAIL[3], TAIL[2], TAIL[1], S(0, 0.385, -0.2), S(0, 0.395, -0.06), S(0, 0.44, 0.07)] + NECK[1:]
    path = [kit.F(p) for p in kit._spline([kit.V(p) for p in centre], 26)]

    def bone_at(p):
        x, y, z = (c / k for c in p)
        if y > 0.77:
            return 'head'
        if z > 0.08 and y > 0.55:
            return 'neck1'
        if z > -0.06:
            return 'torso'
        if x < 0.012 and y > 0.33:
            return 'hips'
        return 'tail1' if y > 0.24 else 'tail2' if y > 0.12 else 'tail3' if z < -0.24 else 'tail4'

    def dress(o):
        if cracks:  # lightning in the hide: jagged forked lines
            tree = surface.bvh(o)
            lines = []
            for q in (-1, 1):
                for start, d in (((q * 0.13, 0.46, 0.08), (0, -0.5, -0.8)), ((q * 0.13, 0.4, 0.02), (0, 0.3, -1)), ((q * 0.12, 0.42, -0.12), (0, -0.4, -0.7)), ((q * 0.09, 0.56, 0.2), (0, 1, 0.05)), ((q * 0.08, 0.66, 0.2), (0, 0.8, -0.4)), ((q * 0.15, 0.36, -0.16), (0, -1, 0.25)), ((q * 0.15, 0.33, 0.08), (0, -1, -0.25)), ((q * 0.1, 0.5, 0.12), (0, 0.4, -0.7))):
                    p, line = S(*start), [S(*start)]
                    for j in range(6):
                        d_ = kit.norm(add(d, (0, rnd.uniform(-0.9, 0.9), rnd.uniform(-0.9, 0.9))))
                        p = surface.nearest(tree, add(p, mul(d_, 0.03 * k)))[0]
                        line.append(p)
                        if j == 2:
                            e = surface.nearest(tree, add(p, S(0, rnd.uniform(-0.035, 0.035), -0.025)))[0]
                            lines.append([p, e])
                    lines.append(line)
            for j in range(3):
                a, b = TAIL[1 + j], TAIL[2 + j]
                lines.append([add(lerp(a, b, t), S(0, 0.05, 0.02 * (-1) ** i)) for i, t in enumerate((0.0, 0.3, 0.6, 0.9))])
            v = surface.veins(o, lines, r=0.0042 * k, depth=0.004 * k)
            fig.add(v, paint(glow, 'glow', emit=3.4), weights=lambda p: {bone_at(p): 1}, detail=0)
        tree = surface.bvh(o)
        # field scales over the back and flanks, baked
        field, acc, row = [], 0.0, 0
        for i in range(1, len(path) - 1):
            acc += kit.dist(path[i], path[i - 1])
            if acc < 0.021 * k:
                continue
            acc, row = 0.0, row + 1
            fwd = kit.norm(kit.sub(path[i + 1], path[i - 1]))
            up = (0, 1, 0) if abs(fwd[1]) < 0.7 else (0, 0, -1)
            up = kit.norm(kit.sub(up, mul(fwd, sum(up[j] * fwd[j] for j in range(3)))))
            side = kit.F(kit.V(fwd).cross(kit.V(up)))
            for j in range(-6, 7):
                a = (j + 0.5 * (row % 2)) * 0.27
                n = add(mul(up, math.cos(a)), mul(side, math.sin(a)))
                hit = surface.cast(tree, add(path[i], mul(n, 0.3 * k)), mul(n, -1))
                if hit:
                    field.append(surface.scale_plate(hit[0], hit[1], mul(fwd, -1), 0.0235 * k, 0.034 * k, 0.12))
        fig.add(kit.join(field, 'field'), plates, weights=lambda p: {bone_at(p): 1}, detail=0)
        # belly plates up the throat
        bars = []
        for i in range(15):
            t = i / 14
            p = path[int(len(path) * (0.5 + 0.44 * t))]
            f = int(len(path) * (0.5 + 0.44 * t))
            fwd = kit.norm(kit.sub(path[f + 1], path[f - 1]))
            down = (0, -1, 0) if abs(fwd[1]) < 0.7 else (0, 0, 1)
            down = kit.norm(kit.sub(down, mul(fwd, sum(down[j] * fwd[j] for j in range(3)))))
            hit = surface.cast(tree, add(p, mul(down, 0.4 * k)), mul(down, -1))
            if hit:
                w = (0.06 - 0.028 * t) * k
                pts = []
                for x in (-1, -0.5, 0, 0.5, 1):
                    at, nn = surface.nearest(tree, add(hit[0], (x * w, 0, 0)))
                    pts.append(add(at, mul(nn, -0.002 * k)))
                bars.append(tube(pts, [0.006 * k, 0.0115 * k, 0.0125 * k, 0.0115 * k, 0.006 * k], seg=8, sq=1.0, samples=2))
        fig.add(kit.join(bars, 'bars'), belly, weights=lambda p: {bone_at(p): 1}, detail=1.0)
        # a crest of blades from the skull to the tail
        blades, acc = {}, 0.0
        for i in range(1, len(path) - 1):
            acc += kit.dist(path[i], path[i - 1])
            if acc < 0.047 * k:
                continue
            acc = 0.0
            fwd = kit.norm(kit.sub(path[i + 1], path[i - 1]))
            up = (0, 1, 0) if abs(fwd[1]) < 0.85 else (0, 0, -1)
            up = kit.norm(kit.sub(up, mul(fwd, sum(up[j] * fwd[j] for j in range(3)))))
            hit = surface.cast(tree, add(path[i], mul(up, 0.3 * k)), mul(up, -1))
            if hit:
                t = i / len(path)
                L = (0.03 + 0.045 * math.sin(min(1, t * 1.15) * math.pi)) * k
                r0 = add(hit[0], mul(up, -0.012 * k))
                blades.setdefault(bone_at(path[i]), []).append(tube([r0, add(r0, add(mul(up, L * 0.6), mul(fwd, -L * 0.15))), add(r0, add(mul(up, L), mul(fwd, -L * 0.75)))], [0.0165 * k, 0.012 * k, 0.0008], seg=6, sq=0.5, hint=(1, 0, 0), samples=2))
        for bone, bl in blades.items():
            fig.add(kit.join(bl, 'crest'), horn, bone, detail=1.0)

    body.then(dress)
    dragon_head(fig, NECK[4], k, hide, plates, horn, claw, glow, horns)
    tip = TAIL[5]
    fig.add(kit.join([kit.tube([add(tip, S(0, 0, -0.02)), add(tip, S(x, 0.02, 0.045)), add(tip, S(x * 1.7, 0.035, 0.1))], [0.013 * k, 0.012 * k, 0.0008], seg=6, sq=0.5) for x in (-0.025, 0.0, 0.025)], 'tailtip'), horn, 'tail4', detail=0.8)
    fig.socket('jaw', add(NECK[4], S(0, -0.03, 0.2)))


def dragon_head(fig, at, k, hide, plates, horn, claw, glow, horns):
    P = lambda x, y, z: add(at, (x * k, y * k, z * k))
    h = fig.skin('head', hide, voxel=0.0036 * k, relax=2, detail=2.4, weight_passes=0)
    h.add(ball(P(0, 0.008, 0.02), 0.06 * k, sq=(1, 0.88, 1.15)), 'head')
    h.add(limb(P(0, 0.008, 0.055), P(0, -0.012, 0.168), 0.045 * k, 0.03 * k, sq=0.72, hint=(0, 1, 0)), 'head')
    h.add(ball(P(0, -0.004, 0.172), 0.031 * k, sq=(1.1, 0.72, 0.85)), 'head')
    for q in (-1, 1):
        h.add(tube([P(q * 0.02, 0.022, 0.14), P(q * 0.04, 0.046, 0.075), P(q * 0.054, 0.05, 0.02), P(q * 0.05, 0.035, -0.03)], [0.009 * k, 0.016 * k, 0.016 * k, 0.012 * k], seg=8), 'head')
        h.add(ball(P(q * 0.043, -0.012, 0.02), 0.032 * k, sq=(0.8, 1, 1.15)), 'head')
        h.add(ball(P(q * 0.017, 0.014, 0.18), 0.012 * k), 'head')
    hot = paint(glow, 'glow', emit=4.0)
    tooth = paint('#ece3c8', 'bone')

    def face(o):
        tree = surface.bvh(o)
        teeth = []
        for q in (-1, 1):
            kit.inflate(o, P(q * 0.018, 0.02, 0.196), 0.01 * k, -0.009 * k)
            hit = surface.cast(tree, P(q * 0.2, 0.024, 0.066), (-q, 0, 0))
            p = hit[0] if hit else P(q * 0.04, 0.024, 0.066)
            kit.inflate(o, p, 0.016 * k, -0.007 * k)
            fig.add(ball(add(p, (-q * 0.003 * k, 0, 0)), 0.0105 * k, sq=(0.7, 0.75, 1.4), rot=(-0.25, q * -0.2, 0), sub=2), hot, 'head', detail=1.2)
            for i in range(7):
                z = 0.17 - i * 0.017
                x = 0.024 + i * 0.0024
                hit = surface.cast(tree, P(q * x, -0.2, z), (0, 1, 0))
                if hit:
                    L = (0.026 if i in (0, 3) else 0.014) * k
                    b0 = add(hit[0], (0, 0.004 * k, 0))
                    teeth.append(tube([b0, add(b0, (0, -L, -0.002 * k))], [0.0052 * k, 0.0006], seg=6, samples=2))
        fig.add(kit.join(teeth, 'teeth'), tooth, 'head', detail=1.2)

    h.then(face)
    for q in (-1, 1):
        if horns == 'forked':
            main = [P(q * 0.036, 0.045, -0.02), P(q * 0.066, 0.088, -0.085), P(q * 0.085, 0.108, -0.165), P(q * 0.078, 0.16, -0.24)]
            fig.add(tube(main, [0.02 * k, 0.016 * k, 0.011 * k, 0.0008], seg=10, samples=5), horn, 'head', detail=1.2)
            fig.add(tube([main[1], P(q * 0.12, 0.145, -0.115), P(q * 0.128, 0.205, -0.14)], [0.012 * k, 0.009 * k, 0.0008], seg=8, samples=4), horn, 'head', detail=0.8)
        else:
            fig.add(tube([P(q * 0.036, 0.045, -0.02), P(q * 0.06, 0.09, -0.09), P(q * 0.07, 0.09, -0.18)], [0.02 * k, 0.014 * k, 0.0008], seg=10, samples=5), horn, 'head', detail=1.2)
        for i in range(3):
            fig.add(tube([P(q * 0.048, 0.02 - i * 0.02, -0.02), P(q * (0.085 - i * 0.01), 0.022 - i * 0.026, -0.07)], [0.009 * k, 0.0008], seg=6), horn, 'head', detail=0.4)
    fig.add(tube([P(0, 0.018, 0.17), P(0, 0.044, 0.175)], [0.008 * k, 0.0008], seg=6), horn, 'head', detail=0.4)
    jaw = kit.fuse([limb(P(0, -0.034, 0.025), P(0, -0.072, 0.152), 0.035 * k, 0.02 * k, sq=0.55, hint=(0, 1, 0)), ball(P(0, -0.072, 0.152), 0.021 * k, sq=(1.1, 0.65, 1))], voxel=0.0036 * k, relax=2)
    fig.add(jaw, hide, 'jaw', detail=1.3)
    tj = surface.bvh(jaw)
    low = []
    for q in (-1, 1):
        for i in range(5):
            hit = surface.cast(tj, P(q * (0.014 + i * 0.0028), 0.2, 0.158 - i * 0.02), (0, -1, 0))
            if hit:
                b0 = add(hit[0], (0, -0.003 * k, 0))
                low.append(tube([b0, add(b0, (0, (0.022 if i == 0 else 0.012) * k, 0))], [0.0045 * k, 0.0005], seg=6, samples=2))
    fig.add(kit.join(low, 'lowteeth'), tooth, 'jaw', detail=0.9)
    fig.add(ball(P(0, -0.022, 0.05), 0.026 * k, sq=(1, 0.6, 1.5)), hot, 'head', detail=0.4)
    fig.add(tube([P(-0.0, -0.09, 0.14), P(0, -0.11, 0.125)], [0.008 * k, 0.0008], seg=6), horn, 'jaw', detail=0.3)


def wings(fig, S, s, q, mem, hide, claw, k, ribs, rnd):
    """A raised, half-folded wing: arm up and out, four fingers fanning back, a ribbed skin with a torn edge."""
    sh, el, wr = S(q * 0.075, 0.5, 0.02), S(q * 0.21, 0.67, -0.07), S(q * 0.25, 0.9, 0.03)
    fig.bone('wing' + s, 'torso', sh, el)
    fig.bone('tip' + s, 'wing' + s, wr, add(wr, S(q * 0.1, 0.05, -0.1)))
    arm = fig.skin('wing' + s, hide, voxel=0.005 * k, relax=1, detail=0.9, weight_passes=1)
    arm.add(limb(sh, el, 0.034 * k, 0.022 * k, bulge=0.006 * k), 'wing' + s)
    arm.add(limb(el, wr, 0.021 * k, 0.016 * k), 'wing' + s)
    arm.add(ball(wr, 0.02 * k), 'wing' + s)
    fig.add(tube([wr, add(wr, S(q * 0.0, 0.045, 0.02)), add(wr, S(-q * 0.012, 0.075, 0.055))], [0.013 * k, 0.009 * k, 0.0008], seg=7), claw, 'wing' + s, detail=0.5)
    tips = [S(q * 0.43, 1.02, -0.13), S(q * 0.46, 0.8, -0.24), S(q * 0.41, 0.58, -0.3), S(q * 0.28, 0.42, -0.29)]
    body = S(q * 0.07, 0.42, -0.17)
    fingers = []
    for i, t in enumerate(tips):
        mid = add(lerp(wr, t, 0.5), S(q * 0.035, 0.03 - i * 0.008, 0.0))
        path = [wr, mid, t]
        fine = [kit.F(p) for p in kit._spline([kit.V(p) for p in path], 8)]
        fingers.append(fine)
        fig.add(tube(path, [0.0125 * k, 0.0085 * k, 0.0008], seg=8, samples=6), hide, 'tip' + s, detail=0.7)
    arm_edge = [lerp(wr, el, i / 8) for i in range(9)] + [lerp(el, sh, (i + 1) / 8) for i in range(8)]
    inner = [lerp(wr, body, i / 16) for i in range(17)]
    fingers.append(inner)
    n = 16

    def at(path, t):
        x = t * (len(path) - 1)
        i = min(int(x), len(path) - 2)
        return lerp(path[i], path[i + 1], x - i)

    for i in range(len(fingers) - 1):
        a, b = fingers[i], fingers[i + 1]

        def web(u, v, a=a, b=b, i=i):
            reach = 1 - 0.2 * math.sin(u * math.pi) - 0.05 * abs(math.sin(u * 11 + i)) * math.sin(u * math.pi)
            p = lerp(at(a, v * reach), at(b, v * reach), u)
            sag = math.sin(u * math.pi) * v * 0.028 * k
            ripple = 0.0055 * k * math.sin(u * math.pi * 6) * v
            return add(p, (-q * (sag + ripple), 0, (sag + ripple) * 0.6))
        fig.add(kit.sheet(web, 14, n, 0.0045 * k, 'web'), mem, 'tip' + s if i < len(fingers) - 2 else 'wing' + s, detail=1.0)

    def inner_web(u, v):
        return lerp(at(arm_edge, u), at(inner, u), v)
    fig.add(kit.sheet(inner_web, 16, 6, 0.0045 * k, 'web'), mem, 'wing' + s, detail=0.8)
