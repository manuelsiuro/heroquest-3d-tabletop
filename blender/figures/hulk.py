"""Stonehide Hulk: a hulking, stooped thing of the deep galleries. A grey hide crusted with stone on the
shoulders, back and knuckles, a small blind head sunk low between the shoulders, arms long enough
to drag on the ground, a broken shackle on one wrist, and amber lichen glowing in the cracks."""

import math
import random

from mathutils.bvhtree import BVHTree

from lib import kit
from lib.anatomy import biped, fist, mannequin, plinth, skirt_weights
from lib.figure import Figure
from lib.kit import add, ball, limb, lerp, mul, ring, sheet, tube
from lib.mats import paint


def bvh(o):
    me = o.data
    return BVHTree.FromPolygons([v.co.copy() for v in me.vertices], [tuple(p.vertices) for p in me.polygons])


def on_surface(tree, origin, target):
    """Where the ray from `origin` towards `target` meets the surface: (point, normal), or None."""
    d = kit.norm(kit.sub(target, origin))
    hit = tree.ray_cast(kit.V(origin), kit.V(d))
    return (kit.F(hit[0]), kit.F(hit[1])) if hit[0] is not None else None


def build():
    fig = Figure('hulk', height=0.98, base_r=0.46, tris=11000, motion=dict(attack='slam', cast='hands', shoot='throw', cadence=1.1, stride=0.45, heavy=0.9, twitch=0.05, armSwing=0.35, lean=0.1, flare='#ffb347'))
    J = biped(
        fig,
        dict(hipY=0.42, hipW=0.1, kneeY=0.235, ankleY=0.05, waistY=0.53, shoulderY=0.8, shoulderW=0.22, neckY=0.8, headY=0.82, upper=0.24, fore=0.25, armR=(-0.2, 0.32), foreR=(-0.45, 0.08), armL=(-0.1, 0.36), foreL=(-0.35, 0.12), hunch=0.2, stance=0.04, crouch=0.03),
    )
    fig.socket('itemL', J['handL'])
    hide = paint('#6b6a66', 'skin', wash=0.9, edge=0.45, vary=0.08)
    stone = paint('#5a5650', 'stone', wash=0.95, edge=0.6)
    lichen = paint('#ffb347', 'glow')
    leather = paint('#3a2c22', 'leather', dirt=0.4)
    iron = paint('#4e4a4c', 'metal', rough=0.62, metal=0.8, grain=1.0, vary=0.12, wash_color='#5a3016', wash=0.85)
    nail = paint('#2a2622', 'bone', edge=0.6)
    plinth(fig, 'monster')
    rnd = random.Random(7)

    # ---- the body: a barrel chest, a hump of muscle over the shoulders, short heavy legs
    body = fig.skin('body', hide, voxel=0.0062, detail=1.3)
    mannequin(body, J, dict(arm=0.07, leg=0.085, muscle=1.0, chest=0.8, belly=0.95, hips=1.0, neck=0.085, depth=0.95))
    cz = J['chest'][2]
    body.add(ball((0, 0.8, cz - 0.11), 0.13, sq=(1.45, 0.8, 0.95), name='hump'), 'torso')
    for k in (-1, 1):
        s = 'L' if k > 0 else 'R'
        body.add(ball((k * 0.1, 0.7, cz + 0.11), 0.09, sq=(1.15, 0.8, 0.6), rot=(0.15, 0, 0), name='pec'), 'torso')
        body.add(ball(add(J['shoulder' + s], (k * 0.01, 0.03, -0.01)), 0.1, sq=(1, 0.9, 1.05), name='deltoid'), 'arm' + s)
        # forearms swollen like clubs, and the knuckles it walks on
        body.add(limb(J['elbow' + s], J['hand' + s], 0.075, 0.07, bulge=0.025, at=0.55, name='club'), 'fore' + s)
    fist(body, J, 'R', 0.062)
    fist(body, J, 'L', 0.062)
    for side in ('L', 'R'):
        an = J['ankle' + side]
        # broad, flat, three-toed feet
        body.add(limb((an[0], 0.03, an[2] - 0.03), (an[0], 0.025, an[2] + 0.075), 0.05, 0.048, sq=0.6, hint=(0, 1, 0), name='foot'), 'shin' + side)
        for i in range(3):
            body.add(ball((an[0] + (i - 1) * 0.03, 0.022, an[2] + 0.1 - abs(i - 1) * 0.012), 0.022, name='toe'), 'shin' + side)

    def carve(o):
        tree = bvh(o)
        # stone plates crusting the hump, the shoulders and the forearms, amber lichen in the cracks
        plates, glow = [], []

        def scatter(core, centre, spread, n, r, bone, glows):
            # rays from outside the body towards its core: the first surface they meet is the hide
            for _ in range(n):
                aim = add(centre, (rnd.uniform(-spread[0], spread[0]), rnd.uniform(-spread[1], spread[1]), rnd.uniform(-spread[2], spread[2])))
                hit = on_surface(tree, add(core, kit.mul(kit.norm(kit.sub(aim, core)), 0.6)), core)
                if not hit:
                    continue
                p, nrm = hit
                rr = r * rnd.uniform(0.7, 1.25)
                plates.append((bone, ball(add(p, kit.mul(nrm, rr * 0.15)), rr, sq=(1, 0.45, 1), rot=(rnd.uniform(-0.3, 0.3), rnd.uniform(0, 3), 0), sub=2, name='crust'), nrm))
                for _ in range(glows):
                    q = add(p, (rnd.uniform(-rr, rr) * 1.1, rnd.uniform(-rr, rr) * 1.1, rnd.uniform(-rr, rr) * 1.1))
                    h2 = on_surface(tree, add(q, kit.mul(nrm, 0.3)), q)
                    if h2:
                        glow.append((bone, ball(h2[0], rnd.uniform(0.006, 0.011), sq=(1, 0.6, 1), sub=1, name='lichen')))

        core = (0, 0.7, cz - 0.05)
        top = (0, 0.86, cz - 0.11)
        for k in range(12):
            a = (k / 12) * math.pi * 2
            scatter(core, add(top, (math.cos(a) * 0.14, 0.04, math.sin(a) * 0.1 - 0.06)), (0.03, 0.03, 0.03), 1, 0.04, 'torso', 2)
        scatter(core, (0, 0.7, cz - 0.3), (0.12, 0.08, 0.02), 6, 0.032, 'torso', 2)
        for side, k in (('L', 1), ('R', -1)):
            sh = J['shoulder' + side]
            scatter(sh, add(sh, (k * 0.1, 0.12, -0.04)), (0.05, 0.03, 0.06), 4, 0.034, 'arm' + side, 1)
            mid = lerp(J['elbow' + side], J['hand' + side], 0.5)
            scatter(mid, add(mid, (k * 0.1, 0.0, -0.05)), (0.03, 0.08, 0.05), 4, 0.026, 'fore' + side, 2)
            kn = J['knee' + side]
            scatter(kn, add(kn, (0, 0.02, 0.15)), (0.04, 0.03, 0.01), 2, 0.024, 'shin' + side, 0)
        by_bone = {}
        for bone, o2, _ in plates:
            by_bone.setdefault((bone, 'stone'), []).append(o2)
        for bone, o2 in glow:
            by_bone.setdefault((bone, 'glow'), []).append(o2)
        for (bone, kind), objs in by_bone.items():
            fig.add(kit.join(objs, kind), stone if kind == 'stone' else lichen, bone, detail=1.0 if kind == 'stone' else 1.2)
        kit.crease(o, (0, 0.56, cz - 0.15), (0, 0.74, cz - 0.14), 0.03, 0.012)  # the furrow of the spine
        kit.crease(o, (0, 0.52, 0.17), (0, 0.64, 0.2), 0.02, 0.007)  # down the belly
        for k in (-1, 1):
            kit.crease(o, (k * 0.06, 0.57, 0.18), (k * 0.17, 0.6, 0.08), 0.012, 0.006)  # folds of hide
            kit.crease(o, (k * 0.05, 0.62, 0.19), (k * 0.17, 0.66, 0.1), 0.012, 0.006)

    body.then(carve)

    # ---- the head: small, blind, a heavy jaw, sunk forward under the hump
    hc = add(J['head'], (0, 0.005, 0.03))
    head = fig.skin('head', hide, voxel=0.0035, relax=2, detail=2.0, weight_passes=0)
    head.add(ball(hc, 0.07, sq=(1.0, 0.85, 1.0), name='skull'), 'head')
    head.add(ball(add(hc, (0, -0.045, 0.04)), 0.06, sq=(1.25, 0.65, 0.9), name='jaw'), 'head')
    head.add(tube([add(hc, (-0.06, 0.02, 0.05)), add(hc, (0, 0.035, 0.07)), add(hc, (0.06, 0.02, 0.05))], 0.02, seg=8, name='brow'), 'head')
    for k in (-1, 1):
        head.add(ball(add(hc, (k * 0.05, -0.04, 0.06)), 0.028, name='jowl'), 'head')

    def face(o):
        for k in (-1, 1):
            kit.inflate(o, add(hc, (k * 0.028, 0.0, 0.07)), 0.016, -0.008)  # pits where eyes would be
            kit.crease(o, add(hc, (k * 0.008, -0.02, 0.09)), add(hc, (k * 0.03, -0.05, 0.08)), 0.006, 0.004)
        kit.crease(o, add(hc, (-0.05, -0.058, 0.08)), add(hc, (0.05, -0.058, 0.08)), 0.008, 0.008)  # the mouth

    head.then(face)
    # a glow deep in the blind pits, and tusks of the lower jaw
    for k in (-1, 1):
        fig.add(ball(add(hc, (k * 0.028, 0.0, 0.062)), 0.009, sub=2, name='pit'), lichen, 'head', detail=1.4)
        fig.add(tube([add(hc, (k * 0.035, -0.06, 0.085)), add(hc, (k * 0.04, -0.025, 0.1))], [0.009, 0.001], seg=6, samples=2, name='tusk'), paint('#d8ccaa', 'bone'), 'head', detail=1.3)

    # ---- a hide loincloth on a rope belt
    sk = skirt_weights(J, 0.5)

    def flap(front):
        def fn(u, v):
            phi = (u - 0.5) * 1.2 + (0 if front else math.pi)
            tat = (math.sin(u * 19) * 0.5 + math.sin(u * 37 + 2) * 0.3) * 0.03 * v
            y = 0.47 - v * (0.18 + tat)
            r = 0.2 + 0.025 * v
            return (math.sin(phi) * r, y, math.cos(phi) * r * 0.86 + 0.015)

        return sheet(fn, nu=16, nv=8, thick=0.01)

    fig.add(flap(True), leather, weights=sk, name='flapF')
    fig.add(flap(False), leather, weights=sk, name='flapB')
    fig.add(ring((0, 0.47, 0.012), 0.2, 0.016, sq=0.86, flat=1.2, seg=30), paint('#5a4a34', 'cloth'), 'hips', name='rope')

    # ---- a broken shackle on the right wrist, three links of chain hanging from it
    el, ha = J['elbowR'], J['handR']
    cuff = lerp(el, ha, 0.82)
    d = kit.norm(kit.sub(ha, el))
    fig.add(tube([add(cuff, mul(d, -0.025)), add(cuff, mul(d, 0.025))], [0.08, 0.08], seg=16, samples=2, name='cuff'), iron, 'foreR', detail=1.2)
    links = []
    p = add(cuff, (0.0, -0.06, -0.04))
    for i in range(3):
        links.append(ring(add(p, (0, -i * 0.045, -i * 0.01)), 0.022, 0.0075, rot=(0, i * math.pi / 2, math.pi / 2), seg=12, rseg=6, name='link'))
    fig.add(kit.join(links, 'chain'), iron, 'foreR', detail=1.1)

    # thick dark nails on the knuckles
    for s in ('L', 'R'):
        h = J['hand' + s]
        k = 1 if s == 'L' else -1
        nails = [tube([add(h, (k * 0.035, 0.035 - i * 0.022, 0.035)), add(h, (k * 0.048, 0.03 - i * 0.022, 0.05))], [0.008, 0.002], seg=6, samples=2, name='nail') for i in range(4)]
        fig.add(kit.join(nails, 'nails'), nail, 'item' + s)
    fig.finish()
