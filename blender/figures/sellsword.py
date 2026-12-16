"""Kaela, the Sellsword: scale-mail vest, one pauldron, a red half-cape, a braid, a buckler on her back, a longsword."""

import math

from lib import kit
from lib.anatomy import biped, boot, cape_weights, fist, head, mannequin, open_hand, plinth, skirt_weights
from lib.figure import Figure
from lib.kit import add, ball, blade, box, lathe, limb, mul, ring, sheet, smoothstep, tube
from lib.mats import paint


def build():
    fig = Figure('sellsword', height=0.8, base_r=0.36, tris=10000, motion=dict(attack='slash', cadence=1.7, stride=0.6, heavy=0.1, armSwing=0.3, lean=0.1, flare='#ffb347'))
    J = biped(fig, dict(hipY=0.4, hipW=0.052, kneeY=0.215, ankleY=0.045, waistY=0.47, shoulderY=0.625, shoulderW=0.112, neckY=0.655, headY=0.72, upper=0.14, fore=0.13, armR=(-0.35, 0.2), foreR=(-1.25, 0.05), armL=(0.05, 0.24), foreL=(-0.45, 0.12), stance=0.012, cape=(0.63, -0.07)))
    fig.socket('itemR', add(J['handR'], (0, 0.2, 0.08)))
    flesh = paint('#e2ad8a', 'skin', wash=0.42, edge=0.25)
    tunic = paint('#3b3036', 'cloth', edge=0.5)
    trouser = paint('#3a3431', 'cloth')
    leather = paint('#3d2a1c', 'leather')
    dark_leather = paint('#2a1b12', 'leather')
    red = paint('#c0392b', 'cloth', wash=0.85, edge=0.5)
    steel = paint('steel', 'metal')
    brass = paint('gold', 'metal')
    hair = paint('#6b2a18', 'fur', grain=0.8)
    plinth(fig, 'hero', '#c0392b')

    # ---- body under the clothes
    body = fig.skin('body', tunic)
    mannequin(body, J, dict(arm=0.03, muscle=0.5, chest=0.92, belly=0.9, hips=1.0, parts=('torso', 'arms')))
    legs = fig.skin('legs', trouser)
    mannequin(legs, J, dict(leg=0.043, muscle=0.5, parts=('legs',)))
    hands = fig.skin('hands', flesh, voxel=0.003, detail=1.6)
    fist(hands, J, 'R', 0.025)
    open_hand(hands, J, 'L', 0.023)
    hands.add(limb(add(J['neck'], (0, -0.012, 0)), add(J['neck'], (0, 0.04, 0.004)), 0.031, 0.029, name='throat'), 'head')

    # ---- boots, knee guards, bracers
    for side in ('L', 'R'):
        fig.add(boot(J, side, length=0.062, w=0.035, h=0.032, cuff=0.1), dark_leather, 'shin' + side)
        kn = J['knee' + side]
        fig.add(ring(add(kn, (0, -0.045, 0)), 0.036, 0.007, flat=1.4, seg=16), leather, 'shin' + side)
        fig.add(ball(add(kn, (0, -0.005, 0.03)), 0.03, sq=(1, 1.25, 0.55)), leather, 'shin' + side)
        el, ha = J['elbow' + side], J['hand' + side]
        fig.add(limb(kit.lerp(el, ha, 0.25), kit.lerp(el, ha, 0.86), 0.033, 0.028, seg=14), leather, 'fore' + side)
        for t in (0.3, 0.8):
            p = kit.lerp(el, ha, t)
            fig.add(limb(add(p, mul(kit.norm(kit.sub(ha, el)), -0.006)), add(p, mul(kit.norm(kit.sub(ha, el)), 0.006)), 0.0355 - t * 0.006, 0.0355 - t * 0.006, seg=14), dark_leather, 'fore' + side)

    # ---- tunic skirt with a wavy hem, belt and buckle
    skirt = lathe([(0.078, 0.478), (0.088, 0.43), (0.102, 0.37), (0.114, 0.31)], seg=32, sq=0.82)
    kit.subdiv(skirt, 1)

    def hem(p):
        t = smoothstep(0.38, 0.31, p[1])
        phi = math.atan2(p[0], p[2])
        k = 1 + math.sin(phi * 7) * 0.06 * t
        return (p[0] * k, p[1] + math.sin(phi * 4) * 0.014 * t, p[2] * k)

    kit.deform(skirt, hem)
    kit.solidify(skirt, 0.008)
    fig.add(skirt, tunic, weights=skirt_weights(J, 0.6))
    fig.add(ring((0, 0.455, 0), 0.086, 0.011, sq=0.82, flat=1.5), dark_leather, 'hips')
    fig.add(box((0, 0.455, 0.073), (0.032, 0.028, 0.012), bevel=0.004), brass, 'hips')

    # ---- scale-mail vest: rows of scales, laid like roof tiles
    vest = lathe([(0.083, 0.445), (0.082, 0.49), (0.096, 0.555), (0.099, 0.6), (0.083, 0.63), (0.05, 0.648)], seg=44, sq=0.8)
    kit.subdiv(vest, 2)

    def scales(p):
        row = (p[1] - 0.445) / 0.0155
        fr = row - math.floor(row)
        phi = math.atan2(p[0], p[2] / 0.8)
        k = 1 + 0.075 * (1 - fr) * (0.55 + 0.45 * math.cos(phi * 20 + math.floor(row) * math.pi))
        return (p[0] * k, p[1], p[2] * k)

    kit.deform(vest, scales)
    kit.solidify(vest, 0.006)
    fig.add(vest, paint('#8c9097', 'metal', rough=0.42, grain=0.4), 'torso', detail=1.6)
    fig.add(ring((0, 0.446, 0), 0.087, 0.006, sq=0.8), leather, 'torso')
    # baldric across the chest
    fig.add(tube([(0.088, 0.625, 0.03), (0.03, 0.575, 0.09), (-0.05, 0.505, 0.085), (-0.092, 0.462, 0.02), (-0.07, 0.52, -0.085), (0.05, 0.6, -0.09), (0.088, 0.625, 0.03)], 0.0075, seg=8, sq=0.6), paint('#4a3020', 'leather'), 'torso')

    # ---- pauldron on the sword arm
    sh = J['shoulderR']
    for i, (r, dy) in enumerate(((0.052, 0.008), (0.047, -0.018))):
        p = ball(add(sh, (-0.01 - i * 0.012, dy, 0)), r, sq=(1.0, 0.8, 1.02), rot=(0, 0, 0.35), name='pauldron')
        kit.cut(p, box(add(sh, (0.04 - i * 0.012, dy - 0.05, 0)), (0.2, 0.09, 0.2), rot=(0, 0, 0.35)))
        kit.solidify(p, 0.005)
        fig.add(p, steel, 'armR', detail=1.3)
    fig.add(ball(add(sh, (-0.03, 0.036, 0)), 0.008), brass, 'armR')

    # ---- half-cape: over the left shoulder, down the back
    top = 0.648

    def cape(u, v):
        phi = math.pi * (0.26 + 1.24 * u)
        bottom = 0.3 + 0.17 * smoothstep(math.pi * 0.85, math.pi * 0.3, phi) + 0.06 * smoothstep(math.pi * 1.3, math.pi * 1.5, phi)
        y = top - v * (top - bottom)
        drop = top - y
        r = 0.058 + 0.062 * smoothstep(0, 0.045, drop) + 0.045 * smoothstep(0.03, 0.34, drop)
        r += 0.05 * math.exp(-(((phi - math.pi * 0.5) / 0.55) ** 2)) * smoothstep(0.0, 0.07, drop)  # over the shoulder
        k = 1 + math.sin(phi * 8) * 0.07 * v
        return (math.sin(phi) * r * k, y, math.cos(phi) * r * k * 0.86 - 0.014 * v)

    cw = cape_weights(J)
    fig.add(sheet(cape, nu=44, nv=22, thick=0.008), red, weights=lambda p: {'torso': 1} if p[2] > 0.02 or p[1] > 0.6 else cw(p), detail=1.2)
    fig.add(ring((0.008, 0.645, 0.0), 0.07, 0.015, sq=0.85, flat=0.9), paint('#9e2b20', 'cloth'), 'torso')
    fig.add(ball((0.07, 0.622, 0.062), 0.015, sq=(1, 1, 0.5), rot=(0.2, 0.6, 0)), brass, 'torso')

    # ---- head, hair and braid
    hs, c, r = head(fig, J, flesh, dict(r=0.07, age=0.12, jaw=0.9, chin=0.85, nose=0.8, nose_w=0.85, brow=0.55, cheek=1.0, mouth=0.45, brows='#4d1e12', eyes='#2a1a10', eye_r=0.8))
    # hair swept back from the forehead: a thin cap with the face and the neck cut away
    cap = ball((c[0], c[1] + 0.01, c[2] - 0.016), r * 1.06, sq=(1.0, 1.0, 1.08), name='hair')
    kit.cut(cap, ball((c[0], c[1] - 0.05, c[2] + 0.085), r * 1.02, sq=(0.84, 1.12, 1.0)))
    kit.cut(cap, box((0, c[1] - 0.1, c[2] + 0.03), (0.3, 0.1, 0.3), rot=(-0.35, 0, 0)))
    kit.solidify(cap, 0.007, 1)
    kit.subdiv(cap, 2)

    def strands(p):
        phi = math.atan2(p[0], p[2] - c[2])
        k = 1 + math.sin(phi * 22 + p[1] * 60) * 0.022
        return (c[0] + (p[0] - c[0]) * k, p[1], c[2] + (p[2] - c[2]) * k)

    kit.deform(cap, strands)
    fig.add(cap, hair, 'head', detail=1.3)
    # a fringe swept to one side, and the braid
    fig.add(tube([(c[0] - 0.045, c[1] + 0.05, c[2] + 0.045), (c[0], c[1] + 0.066, c[2] + 0.06), (c[0] + 0.05, c[1] + 0.035, c[2] + 0.05)], [0.012, 0.018, 0.01], sq=0.6, seg=8), hair, 'head')
    braid = [(c[0], c[1] - 0.005, c[2] - 0.072), (c[0] + 0.004, c[1] - 0.075, c[2] - 0.098), (c[0] + 0.012, c[1] - 0.16, c[2] - 0.1), (c[0] + 0.02, c[1] - 0.235, c[2] - 0.092)]
    bt = tube(braid, [0.02, 0.019, 0.016, 0.009], seg=12, samples=8)

    def plait(p):
        s = math.sin((c[1] - p[1]) * 150)
        return (p[0] + s * 0.004, p[1], p[2] + abs(s) * 0.004)

    kit.deform(bt, plait)
    fig.add(bt, hair, weights=lambda p: {'head': 1} if p[1] > 0.66 else {'torso': 1})
    fig.add(ring(braid[3], 0.009, 0.004, seg=10), red, 'torso')

    # ---- buckler slung on the back
    bk = lathe([(0, 0.024), (0.022, 0.02), (0.034, 0.009), (0.04, 0.006), (0.082, 0.004), (0.09, 0.008), (0.094, 0.0), (0.088, -0.006), (0, -0.006)], c=(-0.02, 0.545, -0.118), seg=28, rot=(-math.pi / 2 - 0.12, 0, 0.2))
    kit.subdiv(bk, 1)
    fig.add(bk, paint('#5a3d28', 'wood'), 'torso', detail=1.2)
    fig.add(ring((-0.02, 0.545, -0.121), 0.091, 0.006, rot=(-math.pi / 2 - 0.12, 0, 0.2), seg=28), steel, 'torso')
    fig.add(ball((-0.02, 0.548, -0.136), 0.026, sq=(1, 1, 0.6)), steel, 'torso')

    # ---- scabbard at the left hip
    fig.add(tube([(0.098, 0.445, 0.015), (0.112, 0.33, -0.05), (0.126, 0.205, -0.13)], [0.016, 0.015, 0.011], seg=10, sq=0.6), dark_leather, 'hips')
    fig.add(ring((0.1, 0.43, 0.006), 0.017, 0.004, seg=10), brass, 'hips')
    fig.add(limb((0.125, 0.215, -0.123), (0.129, 0.19, -0.14), 0.013, 0.006, seg=8), brass, 'hips')

    # ---- longsword
    H = J['handR']
    D = kit.norm((0.0, 0.93, 0.36))
    fig.add(limb(add(H, mul(D, -0.045)), add(H, mul(D, 0.045)), 0.0095, 0.0095, seg=10), dark_leather, 'itemR')
    fig.add(ball(add(H, mul(D, -0.056)), 0.016, sq=(1, 0.8, 1)), brass, 'itemR')
    g = add(H, mul(D, 0.05))
    fig.add(limb(add(g, (-0.058, -0.004, 0)), add(g, (0.058, -0.004, 0)), 0.009, 0.009, bulge=0.004, at=0.5, seg=10), brass, 'itemR', detail=1.2)
    fig.add(blade(add(H, mul(D, 0.056)), add(H, mul(D, 0.46)), 0.04, 0.009, taper=0.72, point=0.14), paint('steel', 'metal', rough=0.28, grain=0.3), 'itemR', detail=1.4)
    fig.finish()
