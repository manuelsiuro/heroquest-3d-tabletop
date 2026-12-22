"""Four-legged bodies: wolves and other hunting beasts; the horse half of a centaur."""

import math
import random

from lib import kit, surface
from lib.kit import add, ball, lerp, limb, mul, tube
from lib.mats import paint


def beast_bones(fig, k, tail):
    """The hound's joints, scaled by k (shoulder height 0.4 at k = 1)."""
    S = lambda *p: tuple(x * k for x in p)
    fig.bone('hips', None, S(0, 0.3, -0.17), S(0, 0.31, -0.05))
    fig.bone('torso', 'hips', S(0, 0.32, 0.08), S(0, 0.36, 0.2))
    fig.bone('head', 'torso', S(0, 0.38, 0.22), S(0, 0.41, 0.36))
    fig.bone('jaw', 'head', S(0, 0.392, 0.3), S(0, 0.365, 0.42))
    T = [S(*p) for p in tail]
    for i in range(3):
        fig.bone('tail%d' % (i + 1), 'tail%d' % i if i else 'hips', T[i], T[i + 1])
    for s, q in (('L', 1), ('R', -1)):
        fig.bone('legF' + s, 'torso', S(q * 0.066, 0.29, 0.14), S(q * 0.07, 0.16, 0.15))
        fig.bone('shinF' + s, 'legF' + s, S(q * 0.07, 0.16, 0.15), S(q * 0.07, 0.02, 0.15))
        fig.bone('legB' + s, 'hips', S(q * 0.068, 0.29, -0.2), S(q * 0.074, 0.18, -0.14))
        fig.bone('shinB' + s, 'legB' + s, S(q * 0.074, 0.18, -0.14), S(q * 0.074, 0.09, -0.23))
    fig.socket('jaw', S(0, 0.385, 0.41))
    return S, T


def tufts(rnd, spots, r=0.013):
    """Locks of fur: spots = [(root, tip), ...]."""
    out = []
    for a, b in spots:
        m = add(lerp(a, b, 0.5), (rnd.uniform(-0.004, 0.004), 0.007, 0))
        out.append(tube([a, m, b], [r, r * 0.85, r * 0.06], seg=6, sq=0.7, samples=3))
    return kit.join(out, 'tufts')


def wolf(fig, k=1.2, coat=None, ruff=None, belly=None, eye='#ffb020', bulk=1.15, mane=1.0, seed=3, scars=True):
    """A heavy wolf: thick chest and neck, a ruff mane, a broad muzzle with oversized fangs."""
    rnd = random.Random(seed)
    TAIL = [(0, 0.34, -0.26), (0, 0.31, -0.35), (0, 0.24, -0.42), (0, 0.17, -0.46)]
    S, T = beast_bones(fig, k, TAIL)
    b = bulk
    body = fig.skin('body', coat, voxel=0.0055 * k, relax=3, detail=1.5)
    B = lambda p, r, bone, **o: body.add(ball(S(*p), r * k, **o), bone)
    L = lambda p, q, r0, r1, bone, **o: body.add(limb(S(*p), S(*q), r0 * k, r1 * k, **o), bone)
    B((0, 0.32, 0.08), 0.108 * b, 'torso', sq=(0.86, 1.12, 1.25), rot=(0.1, 0, 0))
    B((0, 0.405, 0.1), 0.066 * b, 'torso', sq=(0.85, 0.85, 1.6))
    B((0, 0.27, 0.165), 0.066 * b, 'torso')
    L((0, 0.325, -0.08), (0, 0.33, 0.03), 0.074 * b, 0.088 * b, 'torso')
    L((0, 0.318, -0.19), (0, 0.325, -0.07), 0.072 * b, 0.074 * b, 'hips')
    B((0, 0.315, -0.19), 0.086 * b, 'hips', sq=(0.9, 0.95, 1.15))
    L((0, 0.35, 0.14), (0, 0.38, 0.21), 0.084 * b, 0.074 * b, 'torso')
    L((0, 0.38, 0.2), (0, 0.402, 0.262), 0.074 * b, 0.056, 'head')
    claw = paint('#15110f', 'bone', edge=0.7)
    for s, q in (('L', 1), ('R', -1)):
        x, xb = q * 0.076, q * 0.078
        B((q * 0.086, 0.31, 0.125), 0.062 * b, 'legF' + s, sq=(0.55, 1.25, 0.95), rot=(0.25, 0, 0))
        L((x, 0.3, 0.13), (x, 0.165, 0.142), 0.054, 0.038, 'legF' + s, bulge=0.01, at=0.3)
        L((x, 0.165, 0.14), (x, 0.05, 0.15), 0.037, 0.029, 'shinF' + s, bulge=0.005, at=0.2)
        L((x, 0.024, 0.142), (x, 0.02, 0.19), 0.033, 0.031, 'shinF' + s, sq=0.72, hint=(0, 1, 0))
        B((q * 0.074, 0.27, -0.178), 0.082, 'legB' + s, sq=(0.62, 1.05, 0.98), rot=(0.5, 0, 0))
        L((xb, 0.26, -0.18), (xb, 0.18, -0.138), 0.053, 0.038, 'legB' + s)
        L((xb, 0.182, -0.14), (xb, 0.095, -0.232), 0.036, 0.026, 'shinB' + s, bulge=0.005, at=0.25)
        L((xb, 0.095, -0.232), (xb, 0.035, -0.208), 0.026, 0.025, 'shinB' + s)
        L((xb, 0.024, -0.215), (xb, 0.02, -0.165), 0.032, 0.031, 'shinB' + s, sq=0.72, hint=(0, 1, 0))
        for bone, cx, cz in (('shinF' + s, x, 0.214), ('shinB' + s, xb, -0.143)):
            for i in range(3):
                body.add(ball(S(cx + (i - 1) * 0.02, 0.017, cz - abs(i - 1) * 0.007), 0.0145 * k), bone)
            fig.add(kit.join([tube([S(cx + (i - 1) * 0.02, 0.019, cz + 0.006 - abs(i - 1) * 0.006), S(cx + (i - 1) * 0.022, 0.006, cz + 0.034 - abs(i - 1) * 0.006)], [0.007 * k, 0.0007], seg=6) for i in range(3)], 'claws'), claw, bone, detail=0.7)
    for i, bone in enumerate(('tail1', 'tail2', 'tail3')):
        body.add(limb(T[i], T[i + 1], (0.034, 0.043, 0.036)[i] * k, (0.043, 0.036, 0.008)[i] * k), bone)

    def coat_detail(o):
        tree = surface.bvh(o)
        a = kit.coords(o)
        kit.noise_displace(o, 0.0025 * k, 0.02 * k, seed=seed)
        # a coat of short locks, baked onto the hide: they lie backwards and down
        V, N = kit.coords(o), kit.normals(o)
        short = []
        for i in rnd.sample(range(len(V)), min(2600, len(V))):
            p, nn = kit.F(V[i]), kit.F(N[i])
            if p[1] < 0.05 * k:
                continue
            d = (nn[0] * 0.2 + rnd.uniform(-0.25, 0.25), -0.75 if p[1] < 0.27 * k else -0.35, -0.9 if p[1] > 0.2 * k else -0.25)
            d = kit.norm(kit.sub(d, mul(nn, sum(d[j] * nn[j] for j in range(3)))))
            L = rnd.uniform(0.022, 0.036) * k
            short.append(tube([add(p, mul(nn, -0.002)), add(p, add(mul(d, L * 0.5), mul(nn, 0.0035))), add(p, add(mul(d, L), mul(nn, 0.0015)))], [0.0062 * k, 0.0052 * k, 0.0006], seg=5, sq=0.6, samples=2))
        fig.add(kit.join(short, 'coat'), coat, 'torso', detail=0)
        # mane: rings of long locks from the skull back over the shoulders
        for ringi, (z, y, R, n, long) in enumerate(((0.255, 0.4, 0.2, 13, 0.1), (0.215, 0.385, 0.2, 15, 0.115), (0.17, 0.37, 0.2, 15, 0.12), (0.12, 0.36, 0.2, 13, 0.11), (0.07, 0.35, 0.2, 9, 0.09))):
            spots = []
            n = int(n * 1.45)
            for i in range(n):
                a_ = (i / (n - 1) - 0.5) * (4.9 if ringi < 3 else 3.2)
                d = (math.sin(a_), math.cos(a_), 0)
                hit = surface.cast(tree, S(d[0] * R, y - 0.03 + d[1] * R, z), (-d[0], -d[1], 0))
                if not hit:
                    continue
                p, nn = hit
                long_ = long * rnd.uniform(0.75, 1.2) * mane * k
                tip = add(p, add(mul(nn, long_ * 0.42), (0, -long_ * 0.12, -long_ * 0.95)))
                spots.append((add(p, mul(nn, -0.012)), tip))
            fig.add(tufts(rnd, spots, 0.0155 * k), ruff if ringi % 2 == 0 else coat, 'head' if ringi == 0 else 'torso', detail=1.5)
        spine = []
        for i in range(9):
            z = 0.03 - i * 0.033
            hit = surface.cast(tree, S(0, 0.7, z), (0, -1, 0))
            if hit:
                spine.append((add(hit[0], (0, -0.01, 0)), add(hit[0], (rnd.uniform(-0.01, 0.01), 0.035 * k, -0.06 * k))))
        fig.add(tufts(rnd, spine[:4], 0.015 * k), ruff, 'torso', detail=0.8)
        fig.add(tufts(rnd, spine[4:], 0.014 * k), ruff, 'hips', detail=0.8)
        for s, q in (('L', 1), ('R', -1)):  # feathering behind the legs
            fig.add(tufts(rnd, [(S(q * 0.076, 0.21 - i * 0.03, 0.115), S(q * 0.08, 0.17 - i * 0.03, 0.075)) for i in range(3)], 0.013 * k), ruff, 'legF' + s, detail=0.5)
            fig.add(tufts(rnd, [(S(q * 0.08, 0.27 - i * 0.03, -0.235), S(q * 0.085, 0.215 - i * 0.03, -0.275)) for i in range(3)], 0.015 * k), ruff, 'legB' + s, detail=0.5)
        for i, bone in enumerate(('tail1', 'tail2', 'tail3')):
            sp = []
            for j in range(6):
                a_ = j / 6 * 2 * math.pi
                c = lerp(T[i], T[i + 1], 0.4)
                e = lerp(T[i], T[i + 1], 1.5)
                sp.append((add(c, (math.cos(a_) * 0.02 * k, math.sin(a_) * 0.02 * k, 0)), add(e, (math.cos(a_) * 0.042 * k, math.sin(a_) * 0.042 * k, 0))))
            fig.add(tufts(rnd, sp, 0.017 * k), ruff if i else coat, bone, detail=0.8)

    body.then(coat_detail)

    # ---- head
    h = fig.skin('head', coat, voxel=0.0034 * k, relax=2, detail=2.1, weight_passes=0)
    H = lambda p, r, **o: h.add(ball(S(*p), r * k, **o), 'head')
    H((0, 0.418, 0.29), 0.064, sq=(1.0, 0.86, 1.08))
    h.add(limb(S(0, 0.416, 0.325), S(0, 0.402, 0.432), 0.044 * k, 0.033 * k, sq=0.82, hint=(0, 1, 0)), 'head')
    H((0, 0.41, 0.438), 0.027, sq=(1.15, 0.85, 0.85))
    for q in (-1, 1):
        h.add(tube([S(q * 0.012, 0.452, 0.36), S(q * 0.036, 0.462, 0.335), S(q * 0.056, 0.448, 0.3)], [0.01 * k, 0.0145 * k, 0.01 * k], seg=8), 'head')
        H((q * 0.047, 0.402, 0.3), 0.033, sq=(0.8, 1, 1.1))
        h.add(limb(S(q * 0.028, 0.392, 0.345), S(q * 0.021, 0.386, 0.425), 0.019 * k, 0.014 * k), 'head')
        h.add(tube([S(q * 0.04, 0.455, 0.275), S(q * 0.06, 0.5, 0.25), S(q * 0.068, 0.53, 0.215)], [0.026 * k, 0.021 * k, 0.002 * k], sq=0.45, seg=10), 'head')
    glow = paint(eye, 'glow', emit=3.6)
    tooth = paint('#d9c68c', 'bone')

    def face(o):
        tree = surface.bvh(o)
        for z in (0.36, 0.38, 0.4):
            L_ = surface.lay(tree, [S(-0.032, 0.455, z), S(0, 0.47, z + 0.004), S(0.032, 0.455, z)], 0.006)
            surface.groove(o, [p for p, _ in L_], 0.007 * k, 0.0038 * k)
        if scars:
            for pts in ([(0.05, 0.47, 0.34), (0.03, 0.46, 0.37), (0.012, 0.45, 0.4)], [(-0.02, 0.47, 0.34), (-0.036, 0.44, 0.38), (-0.04, 0.42, 0.4)]):
                surface.groove(o, [p for p, _ in surface.lay(tree, [S(*p) for p in pts], 0.006)], 0.0055 * k, 0.005 * k)
        teeth = []
        for q in (-1, 1):
            hit = surface.cast(tree, S(q * 0.035, 0.436, 0.6), (0, 0, -1))
            p = hit[0] if hit else S(q * 0.035, 0.436, 0.34)
            kit.inflate(o, p, 0.017 * k, -0.006 * k)
            fig.add(ball(add(p, (0, 0, -0.003 * k)), 0.0105 * k, sq=(1.25, 0.62, 0.8), rot=(0, q * 0.5, -q * 0.4), sub=2), glow, 'head', detail=1.2)
            for z, x, long in ((0.425, 0.02, 0.046), (0.405, 0.025, 0.016), (0.388, 0.027, 0.018), (0.37, 0.029, 0.014), (0.352, 0.03, 0.012)):
                hit = surface.cast(tree, S(q * x, 0.3, z), (0, 1, 0))
                b0 = add(hit[0] if hit else S(q * x, 0.384, z), (0, 0.006, 0))
                teeth.append(tube([b0, add(b0, (0, -long * 0.6 * k, 0.003)), add(b0, (0, -long * k, -0.002))], [(0.0085 if long > 0.03 else 0.006) * k, (0.006 if long > 0.03 else 0.004) * k, 0.0006], seg=6, samples=2))
        fig.add(kit.join(teeth, 'teeth'), tooth, 'head', detail=1.4)

    h.then(face)
    fig.add(ball(S(0, 0.416, 0.459), 0.0175 * k, sq=(1.2, 0.82, 0.8)), paint('#0e0a08', 'paint', edge=0.5), 'head')
    cheeks = []
    for q in (-1, 1):
        for i in range(4):
            cheeks.append((S(q * 0.05, 0.43 - i * 0.017, 0.29), S(q * (0.092 - i * 0.006), 0.415 - i * 0.026, 0.235)))
    fig.add(tufts(rnd, cheeks, 0.0155 * k), ruff, 'head', detail=0.9)
    # ---- the iron jaw, hanging open
    jaw = kit.fuse([limb(S(0, 0.38, 0.3), S(0, 0.349, 0.418), 0.031 * k, 0.022 * k, sq=0.7, hint=(0, 1, 0)), ball(S(0, 0.345, 0.418), 0.021 * k, sq=(1.15, 0.8, 1)), ball(S(0.03, 0.385, 0.302), 0.02 * k), ball(S(-0.03, 0.385, 0.302), 0.02 * k)], voxel=0.0034 * k, relax=2)
    tj = surface.bvh(jaw)
    fig.add(jaw, coat, 'jaw', detail=1.4)
    low = []
    for q in (-1, 1):
        for z, x, long in ((0.418, 0.015, 0.036), (0.398, 0.02, 0.014), (0.38, 0.022, 0.013), (0.36, 0.024, 0.011)):
            hit = surface.cast(tj, S(q * x, 0.7, z), (0, -1, 0))
            b0 = add(hit[0] if hit else S(q * x, 0.36, z), (0, -0.005, 0))
            low.append(tube([b0, add(b0, (0, long * k, 0.002))], [(0.0075 if long > 0.03 else 0.0055) * k, 0.0006], seg=6, samples=2))
    fig.add(kit.join(low, 'lowteeth'), tooth, 'jaw', detail=1.2)
    hit = surface.cast(tj, S(0, 0.7, 0.36), (0, -1, 0))
    if hit:
        fig.add(limb(add(hit[0], (0, 0.002, -0.05 * k)), add(hit[0], (0, -0.006 * k, 0.05 * k)), 0.017 * k, 0.012 * k, sq=0.4, hint=(0, 1, 0)), paint('#8a2f34', 'skin', rough=0.35), 'jaw', detail=0.6)
    fig.add(ball(S(0, 0.396, 0.32), 0.03 * k, sq=(1, 0.8, 1.2)), paint('#2a0d0e', 'skin'), 'head', detail=0.4)


def horse(fig, k=1.0, coat=None, dark=None, hoof=None, seed=2):
    """The horse half of a centaur: hips to withers, four legs with hooves, a flowing tail. Bones: hips (the barrel),
    legF/B, shinF/B, tail1..3. Returns the point where the human waist rises."""
    S = lambda *p: tuple(x * k for x in p)
    rnd = random.Random(seed)
    fig.bone('hips', None, S(0, 0.36, -0.12), S(0, 0.38, 0.1))
    T = [S(0, 0.42, -0.27), S(0, 0.38, -0.35), S(0, 0.25, -0.385), S(0, 0.11, -0.385)]
    for i in range(3):
        fig.bone('tail%d' % (i + 1), 'tail%d' % i if i else 'hips', T[i], T[i + 1])
    J = {}
    for s, q in (('L', 1), ('R', -1)):
        J['F' + s] = [S(q * 0.075, 0.33, 0.13), S(q * 0.078, 0.18, 0.145), S(q * 0.078, 0.055, 0.14)]
        J['B' + s] = [S(q * 0.08, 0.34, -0.2), S(q * 0.084, 0.2, -0.235), S(q * 0.084, 0.055, -0.225)]
        fig.bone('legF' + s, 'hips', J['F' + s][0], J['F' + s][1])
        fig.bone('shinF' + s, 'legF' + s, J['F' + s][1], J['F' + s][2])
        fig.bone('legB' + s, 'hips', J['B' + s][0], J['B' + s][1])
        fig.bone('shinB' + s, 'legB' + s, J['B' + s][1], J['B' + s][2])
    b = fig.skin('horse', coat, voxel=0.006 * k, relax=3, detail=1.7)
    b.add(ball(S(0, 0.375, -0.03), 0.118 * k, sq=(0.86, 0.92, 1.55)), 'hips')
    b.add(ball(S(0, 0.395, -0.19), 0.115 * k, sq=(0.92, 0.95, 0.95)), 'hips')
    b.add(ball(S(0, 0.385, 0.12), 0.11 * k, sq=(0.9, 1.02, 0.85)), 'hips')
    b.add(limb(S(0, 0.42, 0.13), S(0, 0.5, 0.15), 0.092 * k, 0.074 * k, sq=0.85), 'hips')
    for s, q in (('L', 1), ('R', -1)):
        (h, kn, an), (hb, kb, ab) = J['F' + s], J['B' + s]
        b.add(ball(add(h, S(0, 0.03, 0)), 0.066 * k, sq=(0.7, 1.25, 1)), 'legF' + s)
        b.add(limb(h, kn, 0.05 * k, 0.03 * k, bulge=0.006 * k, at=0.3), 'legF' + s)
        b.add(ball(kn, 0.031 * k), 'shinF' + s)
        b.add(limb(kn, an, 0.027 * k, 0.021 * k), 'shinF' + s)
        b.add(ball(add(hb, S(0, 0.02, 0.01)), 0.084 * k, sq=(0.68, 1.2, 1.05)), 'legB' + s)
        m = lerp(hb, kb, 0.55)
        b.add(limb(hb, add(m, S(0, 0, 0.03)), 0.06 * k, 0.042 * k), 'legB' + s)
        b.add(limb(add(m, S(0, 0, 0.03)), kb, 0.042 * k, 0.029 * k), 'legB' + s)
        b.add(ball(kb, 0.029 * k), 'shinB' + s)
        b.add(limb(kb, ab, 0.027 * k, 0.021 * k), 'shinB' + s)
        for bone, a in (('shinF' + s, an), ('shinB' + s, ab)):
            b.add(ball(a, 0.026 * k), bone)
            fig.add(kit.lathe([(0, 0.052 * k), (0.026 * k, 0.05 * k), (0.032 * k, 0.03 * k), (0.041 * k, 0.0), (0, 0)], c=(a[0], 0, a[2] + 0.01 * k), seg=20, sq=1.12), hoof, bone, detail=0.9)
            sp = [((a[0] + math.cos(t) * 0.02 * k, 0.066 * k, a[2] + math.sin(t) * 0.02 * k), (a[0] + math.cos(t) * 0.036 * k, 0.03 * k, a[2] + math.sin(t) * 0.036 * k - 0.006)) for t in [i / 8 * 2 * math.pi for i in range(8)]]
            fig.add(tufts(rnd, sp, 0.011 * k), dark, bone, detail=0.6)
    for i, bone in enumerate(('tail1', 'tail2', 'tail3')):
        locks = []
        for j in range(9):
            a = j / 9 * 2 * math.pi
            w0, w1 = (0.014, 0.034, 0.036)[i] * k, (0.034, 0.036, 0.014)[i] * k
            locks.append((add(lerp(T[i], T[i + 1], -0.15), (math.cos(a) * w0, 0, math.sin(a) * w0)), add(lerp(T[i], T[i + 1], 1.12), (math.cos(a) * w1, 0, math.sin(a) * w1))))
        fig.add(tufts(rnd, locks, 0.019 * k), dark, bone, detail=1.1)
    return S(0, 0.5, 0.15), J


def fall_clip(k):
    """A big beast's death: it rolls onto its side and stays on its base (motion=dict(clips=dict(death=...)))."""
    side = {'legFL': (-0.5, 0, 0.25), 'legFR': (-0.7, 0, -0.1), 'legBL': (0.5, 0, 0.25), 'legBR': (0.6, 0, -0.1), 'shinFL': (0.8, 0, 0), 'shinBL': (-0.6, 0, 0), 'head': (0.25, 0.1, -0.2), 'jaw': (0.3, 0, 0), 'tail1': (0.3, 0.2, 0), '$pos': (0.3 * k, -0.015 * k, 0), '$rot': (0, 0, 1.25)}
    return [(0, {}), (0.2, {'head': (-0.6, 0, 0), 'jaw': (0.5, 0, 0), 'torso': (-0.15, 0, 0), '$rot': (-0.1, 0, 0)}, 'out'), (1, side, 'io')]
