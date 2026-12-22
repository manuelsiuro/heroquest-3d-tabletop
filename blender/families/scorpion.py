"""Scorpions: a plated body on eight legs, two claws, a tail arched over the back."""

import math

from lib import kit
from lib.kit import add, ball, lathe, lerp, limb, mul, tube
from lib.mats import paint

LEGS = {1: (0.075, 0.09, 0.19), 2: (0.025, 0.02, 0.07), 3: (-0.025, -0.04, -0.07), 4: (-0.075, -0.1, -0.2)}


def scorpion(fig, k=1.0, shell=None, edge=None, sting='#ff4a1e', claw=1.0, eye='#ff7a2a'):
    S = lambda *p: tuple(x * k for x in p)
    fig.bone('hips', None, S(0, 0.15, -0.04), S(0, 0.15, 0.03))
    fig.bone('torso', 'hips', S(0, 0.15, 0.03), S(0, 0.16, 0.12))
    fig.bone('head', 'torso', S(0, 0.16, 0.12), S(0, 0.16, 0.18))
    TAIL = [S(0, 0.17, -0.2), S(0, 0.225, -0.285), S(0, 0.335, -0.32), S(0, 0.445, -0.28), S(0, 0.51, -0.18), S(0, 0.515, -0.085), S(0, 0.45, 0.0)]
    for i in range(1, 6):
        fig.bone('tail%d' % i, 'tail%d' % (i - 1) if i > 1 else 'hips', TAIL[i - 1], TAIL[i])
    for i, (z0, zk, zf) in LEGS.items():
        for s, q in (('L', 1), ('R', -1)):
            hip, knee, foot = S(q * 0.075, 0.13, z0), S(q * 0.2, 0.215, z0 + zk * 0.7), S(q * 0.31, 0.008, z0 + zf)
            fig.bone('leg%d%s' % (i, s), 'torso', hip, knee)
            fig.bone('shin%d%s' % (i, s), 'leg%d%s' % (i, s), knee, foot)
            mid = lerp(knee, foot, 0.5)
            leg = kit.fuse([ball(hip, 0.027 * k), limb(hip, knee, 0.021 * k, 0.018 * k, bulge=0.006 * k, at=0.5), ball(knee, 0.021 * k)], voxel=0.004 * k, relax=1)
            fig.add(leg, shell, 'leg%d%s' % (i, s), detail=0.8)
            fig.add(kit.join([limb(add(knee, S(0, 0.002, 0)), mid, 0.0185 * k, 0.0125 * k), limb(mid, lerp(mid, foot, 0.62), 0.0115 * k, 0.0085 * k), tube([lerp(mid, foot, 0.6), foot], [0.0085 * k, 0.001], seg=8)], 'shin'), shell, 'shin%d%s' % (i, s), detail=0.8)
            fig.add(tube([add(knee, S(0, 0.012, 0)), add(knee, S(q * 0.012, 0.043, 0))], [0.008 * k, 0.0007], seg=6), edge, 'leg%d%s' % (i, s), detail=0.4)
            for t in (0.0, 0.62):
                p = lerp(mid, foot, t)
                fig.add(ball(p, 0.0135 * k * (1 - t * 0.3), sub=2), edge, 'shin%d%s' % (i, s), detail=0.4)
    fig.socket('head', S(0, 0.17, 0.22))
    # belly under the plates
    fig.add(ball(S(0, 0.125, -0.02), 0.095 * k, sq=(1.0, 0.55, 1.75), sub=4), paint('#1a1413', 'leather'), 'hips', detail=0.7)
    # seven overlapping plates down the back, the largest amidships
    for i in range(7):
        t = i / 6
        z = 0.035 - 0.205 * t
        w = 0.118 * math.sin((0.42 + 0.5 * t) * math.pi) ** 0.6 + 0.012
        o = lathe([(0, 0.052), (w * 0.4, 0.049), (w * 0.8, 0.032), (w, 0.004), (w * 0.97, -0.014)], seg=36, sq=0.42)
        kit.solidify(o, 0.009)
        kit.transform(o, scale=k, rot=(-0.3, 0, 0), at=S(0, 0.142 + 0.012 * math.sin(t * math.pi), z))
        fig.add(o, shell, 'hips' if i > 0 else 'torso', detail=1.1)
        fig.add(tube([S(-w * 0.72, 0.172 + 0.012 * math.sin(t * math.pi), z - 0.03), S(0, 0.193 + 0.012 * math.sin(t * math.pi), z - 0.042), S(w * 0.72, 0.172 + 0.012 * math.sin(t * math.pi), z - 0.03)], [0.002 * k, 0.005 * k, 0.002 * k], seg=6), edge, 'hips' if i > 0 else 'torso', detail=0.5)
    # the head shield, with a groove and eyes
    hs = kit.fuse([ball(S(0, 0.155, 0.095), 0.1 * k, sq=(1.02, 0.5, 0.85)), ball(S(0.045, 0.15, 0.15), 0.045 * k, sq=(1, 0.6, 1)), ball(S(-0.045, 0.15, 0.15), 0.045 * k, sq=(1, 0.6, 1))], voxel=0.0045 * k, relax=3)
    kit.crease(hs, S(0, 0.22, 0.02), S(0, 0.19, 0.19), 0.012 * k, 0.009 * k)
    for q in (-1, 1):
        kit.crease(hs, S(q * 0.02, 0.21, 0.06), S(q * 0.09, 0.17, 0.12), 0.01 * k, 0.005 * k)
    fig.add(hs, shell, 'head', detail=1.6)
    eyes = [S(q * 0.014, 0.206, 0.105) for q in (-1, 1)] + [S(q * (0.052 + i * 0.013), 0.182 - i * 0.008, 0.165 - i * 0.012) for q in (-1, 1) for i in range(3)]
    fig.add(kit.join([ball(p, (0.0105 if i < 2 else 0.007) * k, sub=2) for i, p in enumerate(eyes)], 'eyes'), paint(eye, 'glow', emit=3.0), 'head', detail=0.9)
    for q in (-1, 1):  # chelicerae
        fig.add(kit.fuse([limb(S(q * 0.022, 0.135, 0.165), S(q * 0.024, 0.13, 0.205), 0.02 * k, 0.016 * k), tube([S(q * 0.03, 0.128, 0.205), S(q * 0.026, 0.115, 0.24), S(q * 0.012, 0.105, 0.245)], [0.01 * k, 0.007 * k, 0.001], seg=7)], voxel=0.003 * k), edge, 'head', detail=0.7)
    # the claws: shoulder, forearm, a swollen hand, a fixed and a moving finger
    c = claw
    for s, q in (('L', 1), ('R', -1)):
        a, b_, w = S(q * 0.075, 0.14, 0.13), S(q * 0.19, 0.165, 0.17), S(q * 0.225, 0.17, 0.275)
        fig.bone('claw' + s, 'torso', a, w)
        fig.add(kit.fuse([ball(a, 0.03 * k), limb(a, b_, 0.026 * k, 0.03 * k), ball(b_, 0.034 * k), limb(b_, w, 0.03 * k, 0.028 * k)], voxel=0.004 * k, relax=1), shell, 'claw' + s, detail=0.9)
        H = lambda x, y, z: add(w, S(q * x * c, y * c, z * c))
        hand = kit.fuse([ball(H(0.0, 0.004, 0.06), 0.062 * k * c, sq=(0.98, 0.72, 1.12)), ball(H(0.022, 0.0, 0.03), 0.045 * k * c, sq=(1, 0.8, 1)), tube([H(0.03, 0.0, 0.09), H(0.045, 0.0, 0.145), H(0.026, 0.0, 0.2), H(-0.004, 0.0, 0.222)], [0.036 * k * c, 0.03 * k * c, 0.019 * k * c, 0.002], seg=12, sq=0.85)], voxel=0.0042 * k, relax=2)
        kit.crease(hand, H(-0.02, 0.06, 0.03), H(0.03, 0.05, 0.11), 0.01 * k, 0.006 * k)
        fig.add(hand, shell, 'claw' + s, detail=1.6)
        p0 = H(-0.03, 0.0, 0.1)
        fig.bone('pinch' + s, 'claw' + s, p0, H(-0.035, 0, 0.2))
        fig.add(tube([H(-0.022, 0.0, 0.085), H(-0.053, 0.0, 0.135), H(-0.045, 0.0, 0.185), H(-0.018, 0.0, 0.212)], [0.028 * k * c, 0.0235 * k * c, 0.0155 * k * c, 0.002], seg=12, sq=0.85), shell, 'pinch' + s, detail=1.0)
        fig.add(kit.join([ball(H(0.018 - i * 0.003, 0.006, 0.125 + i * 0.024), 0.0085 * k * c, sub=2) for i in range(4)], 'teeth'), edge, 'claw' + s, detail=0.5)
        fig.add(kit.join([kit.tube([H(x, 0.04, z), H(x * 1.25, 0.066, z - 0.004)], [0.009 * k, 0.0008], seg=6) for x, z in ((0.0, 0.035), (0.028, 0.05), (0.004, 0.075))], 'knobs'), edge, 'claw' + s, detail=0.5)
    # the tail: swollen segments with ridges, then the bulb and the sting
    for i in range(1, 6):
        a, b = TAIL[i - 1], TAIL[i]
        r = (0.052, 0.049, 0.046, 0.043, 0.04)[i - 1] * k
        seg = limb(lerp(a, b, 0.08), lerp(a, b, 0.9), r * 0.8, r * 0.92, bulge=r * 0.16, at=0.6, seg=20)
        fig.add(seg, shell, 'tail%d' % i, detail=1.0)
        d = kit.norm(kit.sub(b, a))
        out = kit.norm((0, d[2], -d[1]))
        out = mul(out, -1) if kit.sub(lerp(a, b, 0.5), S(0, 0.3, -0.1))[2] * out[2] + (lerp(a, b, 0.5)[1] - 0.33 * k) * out[1] < 0 else out
        for q in (-1, 1):
            e = lerp(a, b, 0.86)
            root = add(e, add(mul(out, r * 0.7), (q * r * 0.45, 0, 0)))
            fig.add(tube([root, add(root, add(mul(out, r * 0.55), mul(d, r * 0.4)))], [r * 0.24, 0.0008], seg=6), edge, 'tail%d' % i, detail=0.4)
        fig.add(kit.ring(lerp(a, b, 0.93), r * 0.74, r * 0.16, rot=(math.atan2(d[2], d[1]), 0, 0), seg=22, rseg=6), edge, 'tail%d' % i, detail=0.5)
    e, d = TAIL[5], kit.norm(kit.sub(TAIL[6], TAIL[5]))
    bulb = add(e, mul(d, 0.038 * k))
    fig.add(ball(bulb, 0.047 * k, sq=(0.95, 0.95, 1.15), rot=(0.6, 0, 0), sub=4), shell, 'tail5', detail=0.9)
    t0 = add(bulb, mul(d, 0.03 * k))
    fig.add(tube([t0, add(t0, S(0, -0.028, 0.05)), add(t0, S(0, -0.085, 0.072)), add(t0, S(0, -0.13, 0.05))], [0.03 * k, 0.022 * k, 0.012 * k, 0.0008], seg=14, samples=5), paint(sting, 'glow', emit=1.0, vary=0.2), 'tail5', detail=1.2)
