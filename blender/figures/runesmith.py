"""Brannoc, the Runesmith: stocky, mail hauberk under a forge apron, a forked copper beard, a rune hammer."""

import math

from lib import kit
from lib.anatomy import biped, boot, fist, head, mannequin, plinth, skirt_weights
from lib.figure import Figure
from lib.kit import add, ball, box, lathe, limb, mul, ring, sheet, smoothstep, tube
from lib.mats import paint


def interp(pts, y):
    """Piecewise-linear radius for a height, pts = [(radius, height), ...] from the top down."""
    if y >= pts[0][1]:
        return pts[0][0]
    for (r0, y0), (r1, y1) in zip(pts, pts[1:]):
        if y >= y1:
            t = (y0 - y) / (y0 - y1)
            return r0 + (r1 - r0) * t
    return pts[-1][0]


def strokes(lines, r):
    """A rune: thin rods joined into one part."""
    return kit.join([limb(a, b, r, r, seg=6, rings=2) for a, b in lines], 'rune')


def build():
    fig = Figure('runesmith', height=0.72, base_r=0.36, tris=8200, motion=dict(attack='hammer', cast='hands', shoot='throw', cadence=2.0, stride=0.5, heavy=0.45, armSwing=0.25, lean=0.06, flare='#ffb347'))
    J = biped(fig, dict(hipY=0.29, hipW=0.062, kneeY=0.155, ankleY=0.04, waistY=0.36, shoulderY=0.53, shoulderW=0.148, neckY=0.555, headY=0.618, upper=0.13, fore=0.12, armR=(-0.5, 0.32), foreR=(-1.15, 0.0), armL=(0.0, 0.34), foreL=(-0.55, 0.12), stance=0.018, hunch=0.012))
    flesh = paint('#d5976f', 'skin', wash=0.42, edge=0.25)
    mail = paint('#80848b', 'mail', scale=0.8)
    trouser = paint('#4a3b2c', 'cloth')
    apron_m = paint('#6a4026', 'leather', edge=0.55)
    leather = paint('#3a2416', 'leather')
    dark_leather = paint('#261a12', 'leather')
    pad = paint('#5a3a24', 'leather')
    brass = paint('#b07a3a', 'metal')
    gold = paint('#c9963a', 'metal')
    iron = paint('#5a5860', 'metal', rough=0.5)
    hair = paint('#a8482a', 'fur', grain=0.8)
    glow = paint('#ffb347', 'glow', emit=2.6)
    plinth(fig, 'hero', '#d4a017')

    # ---- body: mail over the trunk and the upper arms, cloth legs
    body = fig.skin('body', mail)
    mannequin(body, J, dict(arm=0.044, muscle=0.8, chest=1.0, belly=1.08, hips=1.0, depth=0.86, neck=0.04, parts=('torso', 'arms')))
    legs = fig.skin('legs', trouser)
    mannequin(legs, J, dict(leg=0.058, muscle=0.5, parts=('legs',)))
    hands = fig.skin('hands', flesh, voxel=0.0035, detail=1.5)
    fist(hands, J, 'R', 0.034)
    fist(hands, J, 'L', 0.034)
    hands.add(limb(add(J['neck'], (0, -0.012, 0)), add(J['neck'], (0, 0.035, 0.004)), 0.042, 0.04, name='throat'), 'head')

    # ---- boots with iron toe caps, knee straps
    for side in ('L', 'R'):
        an, kn = J['ankle' + side], J['knee' + side]
        fig.add(boot(J, side, length=0.072, w=0.046, h=0.04, cuff=0.065), dark_leather, 'shin' + side)
        fig.add(ball((an[0], 0.021, an[2] + 0.06), 0.034, sq=(1.12, 0.74, 0.92)), iron, 'shin' + side)
        fig.add(ring(add(kn, (0, -0.012, 0.002)), 0.05, 0.007, flat=1.8, seg=16), leather, 'shin' + side)

    # ---- hauberk skirt
    skirt = lathe([(0.121, 0.372), (0.128, 0.3), (0.138, 0.225), (0.14, 0.205)], seg=36, sq=0.86)
    kit.subdiv(skirt, 1)

    def dags(p):
        t = smoothstep(0.26, 0.205, p[1])
        phi = math.atan2(p[0], p[2])
        return (p[0], p[1] + abs(math.sin(phi * 7)) * 0.016 * t, p[2])

    kit.deform(skirt, dags)
    kit.solidify(skirt, 0.008)
    fig.add(skirt, mail, weights=skirt_weights(J, 0.55, 0.33))

    # ---- forge apron: a bib on the chest, wider below the belt, down to the shins
    prof = [(0.141, 0.508), (0.143, 0.44), (0.136, 0.375), (0.131, 0.343), (0.139, 0.3), (0.148, 0.165)]
    top, bottom = 0.508, 0.165

    def apron(u, v):
        y = top - v * (top - bottom)
        half = 0.4 + 0.36 * smoothstep(0.42, 0.345, y) - 0.05 * smoothstep(0.49, 0.508, y)
        phi = (u - 0.5) * 2 * half
        t = smoothstep(0.33, 0.2, y)
        k = 1 + math.sin(phi * 8.5 + 0.6) * 0.04 * t
        r = interp(prof, y)
        return (math.sin(phi) * r * k, y + math.cos(phi * 5) * 0.009 * t, math.cos(phi) * r * 0.86 * k + 0.006)

    def apron_w(p):
        if p[1] > 0.37:
            return {'torso': 1}
        if p[1] > 0.3:
            a = smoothstep(0.3, 0.37, p[1])
            return {'torso': a, 'hips': 1 - a}
        return skirt_weights(J, 0.5, 0.3)(p)

    fig.add(sheet(apron, nu=30, nv=30, thick=0.008), apron_m, weights=apron_w, detail=1.3)
    # a rune burnt into the apron
    z = 0.134
    fig.add(strokes([((0, 0.3, z), (0, 0.225, z + 0.003)), ((0, 0.288, z), (0.026, 0.264, z)), ((0, 0.256, z + 0.001), (-0.026, 0.232, z + 0.001))], 0.0045), glow, 'hips', detail=1.5)

    # ---- belt, buckle, pouch, tongs
    fig.add(ring((0, 0.343, 0.003), 0.132, 0.011, sq=0.9, flat=1.7, seg=36), dark_leather, 'hips')
    fig.add(box((0, 0.343, 0.127), (0.05, 0.042, 0.012), bevel=0.005), brass, 'hips')
    fig.add(box((0, 0.343, 0.132), (0.026, 0.02, 0.008), bevel=0.003), dark_leather, 'hips')
    pouch = kit.fuse([box((-0.128, 0.298, 0.04), (0.04, 0.056, 0.05), rot=(0, -0.45, 0), bevel=0.012), ball((-0.134, 0.318, 0.042), 0.03, sq=(0.7, 0.6, 0.95), rot=(0, -0.45, 0))], voxel=0.004, name='pouch')
    fig.add(pouch, pad, 'hips')
    fig.add(ball((-0.152, 0.312, 0.049), 0.006), brass, 'hips')

    # the apron's ties knotted behind, and a pair of tongs hung on the belt
    fig.add(ball((0, 0.345, -0.124), 0.016, sq=(1.3, 1, 0.8)), apron_m, 'hips')
    for k in (-1, 1):
        fig.add(tube([(k * 0.006, 0.343, -0.126), (k * 0.03, 0.3, -0.136), (k * 0.036, 0.25, -0.134)], [0.007, 0.0065, 0.005], seg=6, sq=0.5), apron_m, 'hips')
        fig.add(tube([(0.118 + k * 0.012, 0.36, -0.07), (0.122 + k * 0.004, 0.3, -0.078), (0.126 - k * 0.006, 0.24, -0.086), (0.128 + k * 0.004, 0.2, -0.09)], 0.0048, seg=6), iron, 'hips')
    fig.add(ball((0.123, 0.286, -0.08), 0.0075), brass, 'hips')

    # ---- shoulder pads with brass studs
    for side, k in (('L', 1), ('R', -1)):
        sh = J['shoulder' + side]
        p = ball(add(sh, (k * 0.012, 0.012, 0)), 0.07, sq=(1.0, 0.8, 1.0), rot=(0, 0, -k * 0.35), name='pad')
        kit.cut(p, box(add(sh, (-k * 0.02, -0.052, 0)), (0.26, 0.09, 0.26), rot=(0, 0, -k * 0.35)))
        kit.solidify(p, 0.007)
        fig.add(p, pad, 'arm' + side, detail=1.2)
        rim = ball(add(sh, (k * 0.012, 0.012, 0)), 0.074, sq=(1.0, 0.8, 1.0), rot=(0, 0, -k * 0.35), name='padrim')
        kit.cut(rim, box(add(sh, (-k * 0.02, -0.049, 0)), (0.26, 0.09, 0.26), rot=(0, 0, -k * 0.35)))
        kit.cut(rim, box(add(sh, (k * 0.016, 0.062, 0)), (0.26, 0.09, 0.26), rot=(0, 0, -k * 0.35)))
        kit.solidify(rim, 0.005)
        fig.add(rim, dark_leather, 'arm' + side)
        for i in range(3):
            fig.add(ball(add(sh, (k * (0.02 + i * 0.019), 0.058 - i * 0.014, 0.036 + i * 0.004)), 0.0075, sub=1), brass, 'arm' + side)

    # ---- bracers: leather bands over a glowing core, so thin rune-light shows in the gaps
    for side in ('L', 'R'):
        el, ha = J['elbow' + side], J['hand' + side]

        def fr(t, el=el, ha=ha):
            return kit.lerp(el, ha, t)

        fig.add(tube([fr(0.2), fr(0.84)], [0.0425, 0.0365], seg=14), glow, 'fore' + side)
        cuts = (0.16, 0.36, 0.52, 0.68, 0.88)
        for i, (t0, t1) in enumerate(zip(cuts, cuts[1:])):
            t0, t1 = t0 + 0.022, t1 - 0.022
            thick = 0.004 if i in (0, 3) else 0.0
            fig.add(tube([fr(t0), fr(t1)], [0.0465 - t0 * 0.008 + thick, 0.0465 - t1 * 0.008 + thick], seg=14), dark_leather if i in (0, 3) else leather, 'fore' + side)

    # ---- head: a bald crown, copper hair round the back, heavy brows
    hs, c, r = head(fig, J, flesh, dict(r=0.078, age=0.2, jaw=1.15, chin=0.9, nose=1.3, nose_w=1.25, brow=0.95, cheek=1.15, mouth=0.35, brows=None, eyes='#2a1a10', eye_r=0.95))
    cap = ball((c[0], c[1] + 0.004, c[2] - 0.012), r * 1.07, sq=(1.0, 1.0, 1.06), name='hair')
    kit.cut(cap, ball((c[0], c[1] - 0.03, c[2] + 0.095), r * 1.1, sq=(0.9, 1.25, 1.0)))  # the face
    kit.cut(cap, ball((c[0], c[1] + 0.105, c[2] + 0.005), r * 1.1, sq=(0.95, 1.0, 1.25)))  # the bald crown
    kit.cut(cap, box((0, c[1] - 0.115, c[2]), (0.3, 0.1, 0.3), rot=(-0.3, 0, 0)))
    kit.solidify(cap, 0.008, 1)
    kit.subdiv(cap, 2)

    def strands(p):
        phi = math.atan2(p[0], p[2] - c[2])
        k = 1 + (math.sin(phi * 17 + p[1] * 70) * 0.6 + math.sin(phi * 31 + p[1] * 25) * 0.4) * 0.028
        return (c[0] + (p[0] - c[0]) * k, p[1], c[2] + (p[2] - c[2]) * k)

    kit.deform(cap, strands)
    kit.noise_displace(cap, 0.003, 0.02, seed=4)
    fig.add(cap, hair, 'head', detail=1.2)

    # ---- beard: from the cheeks to the belly, forked into two ringed braids
    def B(x, y, z):
        return (c[0] + x, c[1] + y, c[2] + z)

    lump = [
        ball(B(0, -0.068, 0.058), 0.05, sq=(1.25, 0.9, 0.72), name='chin'),
        limb(B(0, -0.07, 0.06), B(0, -0.165, 0.128), 0.058, 0.036, sq=0.6, name='wedge'),
    ]
    for k in (-1, 1):
        lump.append(tube([B(k * 0.071, 0.012, 0.012), B(k * 0.068, -0.03, 0.03), B(k * 0.05, -0.07, 0.052)], [0.014, 0.024, 0.03], seg=10, name='sideburn'))
        lump.append(limb(B(k * 0.03, -0.085, 0.07), B(k * 0.024, -0.17, 0.132), 0.034, 0.024, name='fork'))
    beard = kit.fuse(lump, voxel=0.0035, relax=2, name='beard')

    def combed(p):
        s = math.sin(p[0] * 300 + math.sin(p[1] * 55) * 1.6) * 0.6 + math.sin(p[0] * 520 + p[1] * 40) * 0.4
        return (p[0], p[1], p[2] + s * 0.003)

    kit.deform(beard, combed)
    kit.noise_displace(beard, 0.003, 0.025, seed=2)
    fig.add(beard, hair, 'head', detail=1.5)
    for k in (-1, 1):
        # bushy brows
        fig.add(tube([B(k * 0.01, 0.02, 0.074), B(k * 0.03, 0.027, 0.07), B(k * 0.052, 0.018, 0.054)], [0.007, 0.0085, 0.004], seg=8), hair, 'head')
        # moustache
        fig.add(tube([B(k * 0.004, -0.028, 0.079), B(k * 0.03, -0.036, 0.074), B(k * 0.056, -0.066, 0.058)], [0.011, 0.013, 0.005], seg=8), hair, 'head')
        # braid
        a, e = B(k * 0.025, -0.16, 0.128), B(k * 0.034, -0.262, 0.146)
        bt = tube([a, kit.lerp(a, e, 0.5), e], [0.019, 0.017, 0.008], seg=12, samples=10)

        def plait(p, a=a, k=k):
            s = math.sin((a[1] - p[1]) * 190)
            return (p[0] + s * 0.004 * k, p[1], p[2] + abs(s) * 0.004)

        kit.deform(bt, plait)
        fig.add(bt, hair, 'head')
        m = kit.lerp(a, e, 0.72)
        dd = kit.norm(kit.sub(e, a))
        fig.add(limb(add(m, mul(dd, -0.008)), add(m, mul(dd, 0.008)), 0.0155, 0.0145, seg=12, rings=2), gold, 'head')

    # ---- rune hammer
    H = J['handR']
    D = kit.norm((0.0, 1, 0.22))

    def at(k):
        return add(H, mul(D, k))

    fig.add(limb(at(-0.1), at(0.27), 0.012, 0.013, seg=10), paint('#4f321e', 'wood'), 'itemR')
    fig.add(limb(at(-0.04), at(0.045), 0.0155, 0.0155, seg=10), paint('#23150c', 'leather'), 'itemR')
    fig.add(ball(at(-0.112), 0.019, sq=(1, 0.85, 1)), brass, 'itemR')
    hc = at(0.3)
    rx = math.atan2(D[2], D[1])

    def off(x, y, z):  # a point in the hammer head's own frame
        return add(hc, (x, y * math.cos(rx) - z * math.sin(rx), y * math.sin(rx) + z * math.cos(rx)))

    fig.add(box(hc, (0.078, 0.082, 0.156), rot=(rx, 0, 0), bevel=0.01), paint('#46444b', 'metal', rough=0.5, grain=0.45), 'itemR', detail=1.4)
    for zz in (-0.07, 0.07):
        fig.add(box(off(0, 0, zz), (0.087, 0.091, 0.016), rot=(rx, 0, 0), bevel=0.004), brass, 'itemR')
    fig.add(limb(off(0, 0.036, 0), off(0, 0.056, 0), 0.016, 0.011, seg=10, rings=2), brass, 'itemR')
    for sx in (-1, 1):
        x = sx * 0.0405
        fig.add(strokes([(off(x, -0.024, -0.036), off(x, 0.024, -0.036)), (off(x, 0.024, -0.036), off(x, 0.0, -0.008)), (off(x, -0.024, 0.012), off(x, 0.024, 0.036)), (off(x, 0.0, 0.014), off(x, 0.0, 0.042))], 0.0042), glow, 'itemR', detail=1.5)
    fig.socket('itemR', hc)

    # ---- his own cast and cheer: the kit's clips turn the arm only, which leaves a held hammer hanging
    # head-down behind the raised hand; here the wrist keeps the head up
    k = fig.height / 0.8
    up = {'armR': (-2.6, 0, -0.25), 'foreR': (0.5, 0, 0), 'itemR': (2.1, 0, 0), 'armL': (-0.4, 0, 0.5), 'head': (-0.25, 0, 0), 'torso': (-0.1, 0, 0)}
    fig.motion['clips'] = {
        'cast': [
            (0, {}),
            (0.4, {'armR': (-1.9, 0, -0.25), 'foreR': (-0.4, 0, 0), 'itemR': (2.0, 0, 0), 'armL': (-1.9, 0, 0.35), 'foreL': (-0.5, 0, 0), 'torso': (-0.15, 0, 0), 'head': (-0.2, 0, 0), '$pos': (0, 0.02 * k, 0)}, 'out'),
            (0.65, {'armR': (-1.5, 0, 0.1), 'foreR': (-0.1, 0, 0), 'itemR': (2.1, 0, 0), 'armL': (-1.4, 0, -0.15), 'foreL': (-0.1, 0, 0), 'torso': (0.12, 0, 0), '$rot': (0.08, 0, 0), '$pos': (0, 0, 0.04 * k)}, 'in'),
            (1, {}),
        ],
        'cheer': [(0, {}), (0.22, {**up, '$pos': (0, 0.07 * k, 0)}, 'out'), (0.42, dict(up), 'in'), (0.6, {**up, '$pos': (0, 0.05 * k, 0)}, 'out'), (0.78, dict(up), 'in'), (1, {})],
    }
    fig.finish()
