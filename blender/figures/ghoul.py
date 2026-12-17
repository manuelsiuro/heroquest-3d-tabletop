"""Vault Ghoul: a gaunt corpse-eater bent double, all ribs and spine, with arms too long for it,
hooked claws, a wide maw of needle teeth, pale burning eyes and a few strings of hair."""

import math

from lib import kit
from lib.anatomy import biped, head, mannequin, plinth, skirt_weights
from lib.figure import Figure
from lib.kit import add, ball, lathe, lerp, limb, mul, norm, ring, sub, tube
from lib.mats import paint


def cross(a, b):
    return (a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0])


def dot(a, b):
    return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]


def build():
    fig = Figure('ghoul', height=0.64, base_r=0.36, tris=9500, motion=dict(attack='claw', cast='hands', shoot='throw', cadence=2.2, stride=0.6, heavy=0, twitch=0.65, armSwing=0.5, lean=0.18, flare='#c8ff9a'))
    S = dict(hipY=0.33, hipW=0.05, kneeY=0.2, ankleY=0.035, waistY=0.39, shoulderY=0.52, shoulderW=0.1, neckY=0.53, headY=0.56, upper=0.17, fore=0.17, armR=(-0.55, 0.35), foreR=(-0.55, 0.1), armL=(-0.4, 0.38), foreL=(-0.7, 0.15), hunch=0.13, crouch=0.07, stance=0.045)
    J = biped(fig, S)
    fig.socket('itemR', J['handR'])
    skin = paint('#6e7a66', 'skin', wash=0.95, edge=0.5, vary=0.08)
    claw = paint('#bfae86', 'bone')
    tooth = paint('#e0d6b8', 'bone')
    rag = paint('#3a3430', 'cloth', dirt=0.5)
    wrap = paint('#6a6052', 'cloth', dirt=0.3)
    iron = paint('#4a3a30', 'metal', rough=0.7, metal=0.5, grain=1.0)
    plinth(fig, 'monster')

    # ---- the body: starved, the chest a cage over a hollow belly
    O = dict(arm=0.021, leg=0.029, muscle=0.75, chest=0.86, belly=0.62, hips=0.62, neck=0.02, depth=0.75)
    body = fig.skin('body', skin, voxel=0.0034, relax=2, detail=1.6)
    mannequin(body, J, O)
    sw = S['shoulderW']
    ch = S['shoulderY'] - S['waistY']
    cx, cy, cz = add(J['chest'], (0, ch * 0.12, 0.004))
    rx = sw * 0.98 * O['chest']
    ry = rx * ch / (sw * 1.25)
    rz = rx * O['depth'] * 0.92

    def on_chest(k, phi, y, out=0.985):
        f = math.sqrt(max(0.05, 1 - ((y - cy) / ry) ** 2))
        return (k * math.sin(phi) * rx * f * out, y, cz + math.cos(phi) * rz * f * out)

    for k in (-1, 1):
        for i in range(5):
            y0 = cy + ry * (0.5 - i * 0.27)
            end = 0.3 if i < 3 else 0.85 if i == 3 else 1.25  # the lowest ribs float
            pts = []
            for j in range(6):
                phi = 2.8 + (end - 2.8) * j / 5
                pts.append(on_chest(k, phi, y0 - 0.02 * j / 5))
            body.add(tube(pts, [0.0036, 0.0044, 0.0048, 0.0048, 0.0042, 0.003], seg=8, samples=4, hint=(0, 1, 0), name='rib'), 'torso')
        # collarbone, shoulder blade, the point of the hip
        sh = J['shoulder' + ('L' if k > 0 else 'R')]
        body.add(tube([on_chest(k, 0.12, cy + ry * 0.72), on_chest(k, 0.6, cy + ry * 0.8, 1.04), add(sh, (-k * 0.008, 0.012, 0.004))], [0.0065, 0.006, 0.008], seg=8, name='collarbone'), 'torso')
        body.add(ball(on_chest(k, 2.45, cy + ry * 0.3, 0.95), 0.032, sq=(0.85, 1.05, 0.34), rot=(0.25, k * 0.5, k * 0.2), name='shoulderblade'), 'torso')
        body.add(ball((k * 0.047, 0.356, 0.03), 0.02, sq=(0.8, 1.1, 1.0), name='hipbone'), 'hips')
        side = 'L' if k > 0 else 'R'
        body.add(ball(add(J['elbow' + side], (0, 0, -0.004)), 0.0165, name='elbow'), 'arm' + side)
        body.add(ball(add(J['knee' + side], (0, 0, 0.008)), 0.0215, sq=(0.95, 1.1, 1.0), name='knee'), 'leg' + side)
    body.add(limb(on_chest(0, 0, cy + ry * 0.62, 1.0), on_chest(0, 0, cy - ry * 0.3, 1.0), 0.011, 0.008, sq=0.5, name='breastbone'), 'torso')

    # the spine stands out all the way up the bent back
    back = [(0, 0.345, -0.036), (0, 0.385, 0.0), on_chest(0, math.pi, cy - ry * 0.55, 0.98), on_chest(0, math.pi, cy, 0.98), on_chest(0, math.pi, cy + ry * 0.6, 0.98), (0, 0.535, J['neck'][2] - 0.02), (0, 0.565, J['head'][2] - 0.045)]
    body.add(tube(back, 0.008, seg=8, samples=5, name='spine'), 'torso')
    for i in range(len(back) - 1):
        for t in (0.0, 0.5):
            p = lerp(back[i], back[i + 1], t)
            body.add(ball(add(p, (0, 0, -0.004)), 0.0085, sq=(0.9, 0.8, 1.1), name='vertebra'), 'hips' if p[1] < 0.37 else 'torso')

    # ---- long hands with hooked claws
    def hand(side, r=0.021):
        k = 1 if side == 'L' else -1
        h = J['hand' + side]
        d = norm(sub(h, J['elbow' + side]))
        B = norm(cross((1, 0, 0), d))  # across the knuckles, towards the back
        inw = (-k, 0, 0)
        inw = norm(sub(inw, mul(d, dot(inw, d))))  # the palm side
        bone = 'item' + side
        body.add(ball(add(h, mul(d, r * 0.3)), r, sq=(0.55, 1.1, 1.0), name='palm'), bone)
        fingers = [((i - 1.5) * 0.5, (i - 1.5) * 0.2, 1.7 - abs(i - 1.4) * 0.2) for i in range(4)]
        fingers.append((-1.25, -0.9, 1.15))  # thumb, to the front
        for off, splay, length in fingers:
            a = add(h, add(mul(d, r * (0.75 if abs(off) < 1 else 0.1)), mul(B, off * r)))
            f = norm(add(d, add(mul(B, splay), mul(inw, 0.12))))
            mid = add(a, mul(f, r * length * 0.55))
            tip = add(mid, mul(norm(add(f, mul(inw, 0.5))), r * length * 0.5))
            body.add(tube([a, mid, tip], [r * 0.26, r * 0.23, r * 0.18], seg=8, samples=3, name='finger'), bone)
            g = norm(add(f, mul(inw, 0.9)))
            fig.add(tube([tip, add(tip, mul(g, 0.02)), add(tip, add(mul(g, 0.034), mul(inw, 0.014)))], [r * 0.2, r * 0.15, r * 0.01], seg=6, samples=3, name='claw'), claw, bone, detail=1.2)

    hand('R')
    hand('L')

    # ---- bare feet: long toes, each with a claw
    for side in ('L', 'R'):
        an = J['ankle' + side]
        x, z = an[0], an[2]
        body.add(limb(an, (x, 0.015, z), 0.017, 0.019, name='heel'), 'shin' + side)
        body.add(limb((x, 0.016, z - 0.016), (x, 0.012, z + 0.052), 0.019, 0.021, sq=0.62, hint=(0, 1, 0), name='foot'), 'shin' + side)
        for i in range(3):
            tx = x + (i - 1) * 0.014
            tz = z + 0.07 - abs(i - 1) * 0.006
            body.add(limb((x + (i - 1) * 0.008, 0.012, z + 0.04), (tx, 0.009, tz), 0.008, 0.0065, name='toe'), 'shin' + side)
            fig.add(tube([(tx, 0.01, tz), (tx, 0.011, tz + 0.016), (tx, 0.002, tz + 0.03)], [0.005, 0.004, 0.0004], seg=6, samples=3, name='toeclaw'), claw, 'shin' + side)

    # ---- what is left of its clothes: a rope, a rag, a wrapped forearm, a broken shackle
    loin = lathe([(0.069, 0.352), (0.074, 0.305), (0.08, 0.265), (0.085, 0.225)], c=(0, 0, 0.006), seg=30, sq=0.86)
    kit.subdiv(loin, 1)

    def tatter(p):
        t = kit.smoothstep(0.31, 0.225, p[1])
        phi = math.atan2(p[0], p[2])
        return (p[0], p[1] + (math.sin(phi * 5) * 0.5 + math.sin(phi * 11 + 1) * 0.35 + math.sin(phi * 23) * 0.15) * 0.045 * t, p[2])

    kit.deform(loin, tatter)
    kit.noise_displace(loin, 0.004, 0.03, seed=4)
    kit.solidify(loin, 0.005)
    fig.add(loin, rag, weights=skirt_weights(J, 0.5, 0.33), name='rag')
    fig.add(ring((0, 0.35, 0.006), 0.07, 0.006, sq=0.86, flat=1.2, seg=28), paint('#5a4a34', 'cloth', grain=1.0), 'hips', name='rope')
    el, ha = J['elbowL'], J['handL']
    for i in range(4):
        t = 0.36 + i * 0.14
        r0 = 0.0195 - i * 0.0012
        b = tube([lerp(el, ha, t - 0.07), lerp(el, ha, t + 0.07)], [r0, r0 - 0.0012], seg=12, samples=2, name='wrap')
        kit.transform(b, rot=(0.0, 0.0, (i % 2 - 0.5) * 0.25), pivot=lerp(el, ha, t))
        fig.add(b, wrap, 'foreL')
    an = J['ankleR']
    fig.add(ring(add(an, (0, 0.03, 0)), 0.023, 0.0065, flat=1.9, seg=16), iron, 'shinR', name='shackle')
    fig.add(ring(add(an, (-0.028, 0.026, 0.0)), 0.009, 0.003, rot=(0, 0, math.pi / 2), seg=10, rseg=6), iron, 'shinR', name='link')

    # ---- head: a long skull, sunken eyes that burn pale, the mouth torn wide
    hs, c, r = head(fig, J, skin, dict(r=0.058, age=1.0, jaw=1.0, chin=0.7, nose=0.25, nose_w=0.85, brow=1.6, cheek=0.85, ears='point', ear=0.6, mouth=1.0, snout=0.22, eyes='#c8ff9a', eye_glow=3.2, eye_r=1.15, skull=(0.86, 0.96, 1.16)))

    def P(x, y, z):
        return (c[0] + x * r, c[1] + y * r, c[2] + z * r)

    mz = 0.86 + 0.22 * 0.9

    def maw(o):
        for x in (-0.24, 0, 0.24):
            kit.inflate(o, P(x, -0.53, mz - 0.02 - abs(x) * 0.35), r * 0.2, -r * 0.17)
        for k in (-1, 1):
            kit.inflate(o, P(k * 0.6, 0.35, 0.45), r * 0.3, -r * 0.05)  # sunken temples

    hs.then(maw)
    fig.add(ball(P(0, -0.53, mz - 0.24), r * 0.24, sq=(1.5, 0.5, 0.75), name='gullet'), paint('#200c0c', 'paint', edge=0.0, wash=0.0, vary=0.0), 'head')
    for i in range(7):
        x = (i - 3) * 0.09
        z = mz + 0.0 - abs(x) * 0.5
        fig.add(tube([P(x, -0.44, z - 0.03), P(x, -0.56 - (0.05 if i % 2 else 0.0), z + 0.01)], [r * 0.05, r * 0.005], seg=5, samples=2, name='fang'), tooth, 'head')
    for i in range(6):
        x = (i - 2.5) * 0.09
        z = mz - 0.03 - abs(x) * 0.5
        fig.add(tube([P(x, -0.65, z - 0.03), P(x, -0.53, z)], [r * 0.045, r * 0.005], seg=5, samples=2, name='fang'), tooth, 'head')

    # a few strings of hair down the back of the skull
    strands = []
    for i, a in enumerate((-1.55, -1.1, -0.62, -0.2, 0.3, 0.7, 1.2, 1.6)):
        def skull(e, out=1.04):
            return P(math.sin(a) * math.cos(e) * 0.86 * out, 0.08 + math.sin(e) * 0.96 * out, -0.05 - math.cos(a) * math.cos(e) * 1.16 * out)

        p0 = skull(0.0)
        drop = 0.75 + ((i * 37) % 10) * 0.07
        pts = [skull(1.2), skull(0.6), p0, add(p0, (math.sin(a) * 0.004, -r * drop * 0.5, -0.004)), add(p0, (math.sin(a) * 0.01, -r * drop, 0.002))]
        strands.append(tube(pts, [r * 0.075, r * 0.09, r * 0.08, r * 0.06, r * 0.012], seg=6, sq=0.55, samples=4, hint=(0, 1, 0), name='strand'))
    fig.add(kit.join(strands, 'hair'), paint('#2a2a26', 'fur', grain=0.9, edge=0.5), 'head')
    fig.finish()
