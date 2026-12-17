"""Sylwen, the Ranger: hooded, a leaf-hemmed cowl and long cloak, leaf-scale leather, a quiver on the back,
a recurve longbow in the left hand and an arrow in the right."""

import math

from mathutils import Matrix, Vector

from lib import kit
from lib.anatomy import biped, boot, cape_weights, fist, head, mannequin, plinth, skirt_weights
from lib.figure import Figure
from lib.kit import add, ball, box, lathe, limb, mul, ring, sheet, smoothstep, tube
from lib.mats import paint


def interp(pts, y):
    """Piecewise-linear value for a height, pts = [(value, height), ...] from the top down."""
    if y >= pts[0][1]:
        return pts[0][0]
    for (r0, y0), (r1, y1) in zip(pts, pts[1:]):
        if y >= y1:
            return r0 + (r1 - r0) * (y0 - y) / (y0 - y1)
    return pts[-1][0]


def cross(a, b):
    return (a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0])


# ---------------------------------------------------------------- pose maths for the draw
# Poses are figure-space Euler angles (x, y, z), composed as Rx · Ry · Rz, each relative to the parent.


def rot(e):
    return Matrix.Rotation(e[0], 3, 'X') @ Matrix.Rotation(e[1], 3, 'Y') @ Matrix.Rotation(e[2], 3, 'Z')


def euler(M, prev=(0, 0, 0)):
    """The Euler angles of a rotation matrix, in the form nearest to `prev` so keys blend without a spin."""
    b = math.asin(max(-1.0, min(1.0, M[0][2])))
    a = math.atan2(-M[1][2], M[2][2])
    c = math.atan2(-M[0][1], M[0][0])
    best = None
    for cand in ((a, b, c), (a + math.pi, math.pi - b, c + math.pi)):
        cand = tuple(v - 2 * math.pi * round((v - p) / (2 * math.pi)) for v, p in zip(cand, prev))
        d = sum((v - p) ** 2 for v, p in zip(cand, prev))
        if best is None or d < best[0]:
            best = (d, cand)
    return best[1]


def turn(a, b):
    """The shortest rotation taking direction a to direction b."""
    return Vector(a).rotation_difference(Vector(b)).to_matrix()


def reach(S, T, l1, l2, hint):
    """Two-bone reach from S to T: returns the elbow and the hand (the hand stops short if T is too far)."""
    d = T - S
    L = min(d.length, (l1 + l2) * 0.995)
    ax = d.normalized()
    x = (l1 * l1 - l2 * l2 + L * L) / (2 * L)
    h = math.sqrt(max(0.0, l1 * l1 - x * x))
    perp = hint - ax * hint.dot(ax)
    perp.normalize()
    return S + ax * x + perp * h, S + ax * L


def build():
    fig = Figure('ranger', height=0.82, base_r=0.36, tris=10500, motion=dict(attack='thrust', cast='hands', shoot='bow', cadence=1.75, stride=0.62, heavy=0, armSwing=0.3, lean=0.1, flare='#9be08a'))
    S = dict(hipY=0.41, hipW=0.05, kneeY=0.22, ankleY=0.045, waistY=0.48, shoulderY=0.63, shoulderW=0.1, neckY=0.66, headY=0.722, upper=0.14, fore=0.13, armR=(0.05, 0.2), foreR=(-0.5, 0.06), armL=(-0.25, 0.22), foreL=(-0.95, 0.05), stance=0.008, cape=(0.64, -0.07))
    J = biped(fig, S)
    fig.socket('itemR', J['handR'])
    flesh = paint('#d9b394', 'skin', wash=0.42, edge=0.25)
    green = paint('#1f4a32', 'cloth', edge=0.5)
    tunic = paint('#2d4a2f', 'cloth')
    leaf = paint('#5d6c3c', 'leather', edge=0.75, grain=0.5)
    trouser = paint('#3d3a2a', 'leather')
    boots = paint('#4b3826', 'leather')
    dark = paint('#2b2016', 'leather')
    wood = paint('#8a5a32', 'wood')
    shaft = paint('#9a7a50', 'wood')
    pale = paint('#a9a07a', 'metal')
    steel = paint('#c8ccd2', 'metal')
    hair = paint('#d8c48a', 'fur', grain=0.7)
    red = paint('#c94a32', 'paint')
    cream = paint('#e8e0cc', 'paint')
    plinth(fig, 'hero', '#2e8b57')

    # ---- body
    CH = 0.86
    body = fig.skin('body', tunic)
    mannequin(body, J, dict(arm=0.027, muscle=0.35, chest=CH, belly=0.88, hips=0.95, neck=0.026, parts=('torso', 'arms')))
    legs = fig.skin('legs', trouser)
    mannequin(legs, J, dict(leg=0.039, muscle=0.5, parts=('legs',)))
    hands = fig.skin('hands', flesh, voxel=0.003, detail=1.6)
    fist(hands, J, 'R', 0.022)
    fist(hands, J, 'L', 0.022)
    hands.add(limb(add(J['neck'], (0, -0.012, 0)), add(J['neck'], (0, 0.04, 0.004)), 0.026, 0.024, name='throat'), 'head')

    # ---- tall boots with a turned-down cuff, bracers
    for side in ('L', 'R'):
        kn = J['knee' + side]
        fig.add(boot(J, side, length=0.056, w=0.033, h=0.028, cuff=0.105), boots, 'shin' + side)
        fig.add(ring(add(kn, (0, -0.052, 0)), 0.0335, 0.008, flat=2.0, seg=16), paint('#5a4630', 'leather'), 'shin' + side)
        el, ha = J['elbow' + side], J['hand' + side]
        fig.add(limb(kit.lerp(el, ha, 0.25), kit.lerp(el, ha, 0.84), 0.03, 0.0255, seg=14), trouser, 'fore' + side)
        for t in (0.3, 0.78):
            p = kit.lerp(el, ha, t)
            d = kit.norm(kit.sub(ha, el))
            fig.add(tube([add(p, mul(d, -0.005)), add(p, mul(d, 0.005))], 0.0325 - t * 0.005, seg=12), dark, 'fore' + side)

    # ---- tunic skirt with a hem of leaf points
    skirt = lathe([(0.071, 0.485), (0.085, 0.43), (0.098, 0.36), (0.106, 0.325)], seg=36, sq=0.82)
    kit.subdiv(skirt, 1)

    def leaf_hem(p):
        t = smoothstep(0.38, 0.325, p[1])
        phi = math.atan2(p[0], p[2])
        return (p[0], p[1] + (0.012 - 0.04 * (1 - abs(math.sin(phi * 3.5)))) * t, p[2])

    kit.deform(skirt, leaf_hem)
    kit.solidify(skirt, 0.007)
    fig.add(skirt, tunic, weights=skirt_weights(J, 0.6))

    # ---- leaf-scale leather cuirass
    vest = lathe([(0.074, 0.452), (0.073, 0.495), (0.086, 0.56), (0.089, 0.6), (0.075, 0.632), (0.046, 0.652)], seg=40, sq=0.8)
    kit.subdiv(vest, 2)

    def leaves(p):
        row = (p[1] - 0.452) / 0.029
        fr = row - math.floor(row)
        phi = math.atan2(p[0], p[2] / 0.8)
        bump = (1 - fr) ** 0.8 * max(0.0, math.cos(phi * 5 + math.floor(row) * math.pi)) ** 0.6
        k = 1 + 0.13 * bump
        return (p[0] * k, p[1], p[2] * k)

    kit.deform(vest, leaves)
    kit.solidify(vest, 0.006)
    fig.add(vest, leaf, 'torso', detail=1.5)
    fig.add(ring((0, 0.468, 0), 0.08, 0.009, sq=0.8, flat=1.5), dark, 'hips')
    fig.add(ball((0, 0.468, 0.066), 0.014, sq=(1, 1, 0.5)), pale, 'hips')
    # hunting knife at the left hip
    fig.add(tube([(0.078, 0.462, 0.042), (0.086, 0.41, 0.054), (0.094, 0.36, 0.064)], [0.012, 0.011, 0.006], seg=8, sq=0.6), dark, 'hips')
    fig.add(limb((0.077, 0.468, 0.041), (0.071, 0.512, 0.034), 0.008, 0.008, seg=8), paint('#6b4a2e', 'wood'), 'hips')
    fig.add(box((0.0775, 0.467, 0.041), (0.03, 0.006, 0.012), bevel=0.002), steel, 'hips')

    # ---- cowl over the shoulders, hem cut into leaf points
    cx = [(0.04, 0.676), (0.076, 0.671), (0.112, 0.666), (0.14, 0.648), (0.148, 0.615), (0.148, 0.575)]
    cz = [(0.036, 0.676), (0.046, 0.671), (0.056, 0.666), (0.069, 0.648), (0.08, 0.615), (0.087, 0.575)]

    def cowl(u, v):
        phi = u * 2 * math.pi
        bottom = 0.61 - 0.036 * (1 - abs(math.sin(phi * 4))) ** 1.2
        y = 0.676 - (v ** 0.85) * (0.676 - bottom)
        back = 1.0 + 0.16 * smoothstep(0.0, -0.6, math.cos(phi))
        t = smoothstep(0.66, 0.6, y)
        k = 1 + math.sin(phi * 8 + 1.5) * 0.035 * t
        return (math.sin(phi) * interp(cx, y) * k, y, math.cos(phi) * interp(cz, y) * k * back + 0.004)

    def cowl_w(p):
        a = smoothstep(0.07, 0.13, abs(p[0])) * smoothstep(0.675, 0.64, p[1]) * 0.75
        return {'torso': 1 - a, ('armL' if p[0] > 0 else 'armR'): a}

    fig.add(sheet(cowl, nu=64, nv=12, thick=0.009), green, weights=cowl_w, detail=1.3)
    fig.add(ball((0, 0.655, 0.066), 0.013, sq=(0.8, 1.25, 0.5)), pale, 'torso')

    # ---- long cloak down the back
    cr = [(0.06, 0.66), (0.086, 0.625), (0.106, 0.57), (0.126, 0.45), (0.186, 0.13)]

    def cloak(u, v):
        y0 = 0.66 - v * (0.66 - 0.14)
        a = 1.12 + 0.42 * smoothstep(0.54, 0.3, y0)
        phi = math.pi + (u - 0.5) * 2 * a
        t = smoothstep(0.6, 0.15, y0)
        k = 1 + math.sin(phi * 8) * 0.075 * t
        r = interp(cr, y0)
        y = y0 + math.sin(phi * 5 + 1) * 0.018 * v * v
        return (math.sin(phi) * r * k, y, math.cos(phi) * r * k * 0.85 - 0.012)

    fig.add(sheet(cloak, nu=40, nv=22, thick=0.008), green, weights=cape_weights(J), detail=1.2)

    # ---- head inside the hood
    hs, c, r = head(fig, J, flesh, dict(r=0.066, age=0.12, jaw=0.8, chin=0.8, nose=0.8, nose_w=0.8, brow=0.5, cheek=0.82, mouth=0.45, brows='#8a7448', eyes='#1e2a1a', eye_r=0.8))
    hc = (c[0], c[1] + 0.008, c[2] - 0.01)
    hood = ball(hc, 0.082, sq=(0.98, 1.0, 1.06), name='hood')
    kit.cut(hood, ball((c[0], c[1] - 0.006, c[2] + 0.074), 0.07, sq=(0.8, 1.14, 1.0)))
    kit.cut(hood, box((0, c[1] - 0.112, c[2]), (0.3, 0.1, 0.3)))

    def peak(p):
        back = max(0.0, c[2] - p[2]) / 0.08
        up = smoothstep(c[1] - 0.01, c[1] + 0.07, p[1])
        k = min(1.3, back * back * up)
        # the brim stands a little forward over the brow
        brim = smoothstep(c[2] + 0.02, c[2] + 0.07, p[2]) * smoothstep(c[1] + 0.0, c[1] + 0.05, p[1])
        return (p[0] * (1 - 0.42 * k), p[1] + 0.014 * k - 0.042 * k * k, p[2] - 0.068 * k + 0.012 * brim)

    kit.deform(hood, peak)
    kit.solidify(hood, 0.007, 1)
    kit.subdiv(hood, 1)
    kit.noise_displace(hood, 0.002, 0.03, seed=7)
    fig.add(hood, green, 'head', detail=1.3)
    # wheat-blond hair under the brim, and a braid falling out over the chest
    for k in (-1, 1):
        fig.add(tube([(k * 0.002, c[1] + 0.06, c[2] + 0.047), (k * 0.032, c[1] + 0.044, c[2] + 0.05), (k * 0.054, c[1] + 0.0, c[2] + 0.036), (k * 0.052, c[1] - 0.04, c[2] + 0.03)], [0.011, 0.014, 0.012, 0.006], seg=8, sq=0.7), hair, 'head')
    bp0 = [(-0.04, c[1] - 0.05, c[2] + 0.04), (-0.05, 0.652, 0.074), (-0.048, 0.61, 0.092), (-0.042, 0.568, 0.098)]
    braid = tube(bp0, [0.012, 0.0135, 0.0125, 0.007], seg=10, samples=10)

    def plait(p):
        s = math.sin((0.7 - p[1]) * 260)
        return (p[0] + s * 0.0018, p[1], p[2] + abs(s) * 0.003)

    kit.deform(braid, plait)
    fig.add(braid, hair, 'torso')
    fig.add(limb((-0.043, 0.578, 0.097), (-0.042, 0.57, 0.098), 0.008, 0.008, seg=8, rings=2), red, 'torso')

    # ---- quiver on the back (it swings with the cloak it lies on)
    qa, qb = (0.05, 0.4, -0.147), (-0.06, 0.66, -0.146)
    qd = kit.norm(kit.sub(qb, qa))
    qrot = (math.asin(qd[2]), 0, math.atan2(-qd[0], qd[1]))
    fig.add(tube([qa, qb], [0.026, 0.031], seg=12), paint('#4a3020', 'leather'), 'cape1', detail=1.2)
    fig.add(ball(qa, 0.026, sq=(1, 0.7, 1)), dark, 'cape1')
    for t in (0.12, 0.95):
        p = kit.lerp(qa, qb, t)
        fig.add(tube([add(p, mul(qd, -0.006)), add(p, mul(qd, 0.006))], 0.0275 + t * 0.006, seg=12), dark, 'cape1')
    shafts, f_red, f_cream = [], [], []
    for i in range(5):
        off = (((i % 3) - 1) * 0.013, 0, (i // 3 - 0.5) * 0.016)
        a = add(kit.lerp(qa, qb, 0.9), off)
        e = add(kit.lerp(qa, qb, 1.2 + (i % 2) * 0.05), off)
        shafts.append(tube([a, e], 0.0035, seg=5))
        m = kit.lerp(a, e, 0.72)
        (f_red if i % 2 == 0 else f_cream).extend([box(m, (0.0025, 0.05, 0.02), rot=qrot), box(m, (0.02, 0.05, 0.0025), rot=qrot)])
    fig.add(kit.join(shafts, 'shafts'), shaft, 'cape1')
    fig.add(kit.join(f_red, 'fletch'), red, 'cape1')
    fig.add(kit.join(f_cream, 'fletch'), cream, 'cape1')
    # its strap across the chest
    fig.add(tube([(-0.05, 0.6, 0.082), (0.0, 0.552, 0.082), (0.055, 0.5, 0.062), (0.079, 0.47, 0.0), (0.05, 0.47, -0.07)], 0.007, seg=8, sq=0.6), dark, 'torso')

    # ---- recurve longbow in the left hand; its plane is turned outwards so the string clears the arm
    g = J['handL']
    cant = 0.75
    a0 = (-math.sin(cant), 0.0, math.cos(cant))  # the way the arrow leaves the bow; the string lies on the other side
    bend = cross(a0, (0, 1, 0))  # turning about this axis swings the upper limb towards the string

    def bp(s, y):
        return add(g, add(mul(a0, s), (0, y, 0)))

    prof = [(0.0, 0.0), (-0.012, 0.06), (-0.035, 0.14), (-0.075, 0.23), (-0.108, 0.305), (-0.116, 0.34), (-0.098, 0.365)]
    sT, yT = prof[-1]
    pts = [bp(s, -y) for s, y in reversed(prof[1:])] + [bp(s, y) for s, y in prof]
    n = len(pts)
    radii = [0.006 + 0.009 * (1 - abs(i - (n - 1) / 2) / ((n - 1) / 2)) ** 0.7 for i in range(n)]
    bow = tube(pts, radii, seg=8, sq=0.62, samples=5, hint=a0)
    fig.bone('bowU', 'itemL', bp(0, 0.05), bp(-0.035, 0.14))
    fig.bone('bowL', 'itemL', bp(0, -0.05), bp(-0.035, -0.14))
    fig.bone('stringU', 'bowU', bp(sT, yT), bp(sT, yT - 0.15))
    fig.bone('stringL', 'bowL', bp(sT, -yT), bp(sT, -yT + 0.15))

    def bow_w(p):
        dy = p[1] - g[1]
        t = smoothstep(0.035, 0.1, abs(dy))
        return {'itemL': 1 - t, ('bowU' if dy > 0 else 'bowL'): t}

    fig.add(bow, wood, weights=bow_w, detail=1.4)
    fig.add(limb(bp(0, -0.034), bp(0, 0.034), 0.0155, 0.0155, seg=10), dark, 'itemL')
    for k, bname in ((1, 'U'), (-1, 'L')):
        fig.add(ball(bp(sT, k * yT), 0.0085), paint('#e6dcc0', 'bone'), 'bow' + bname)
        fig.add(tube([bp(sT, k * yT), bp(sT, 0)], 0.0022, seg=5), cream, 'string' + bname)

    # ---- an arrow in the right hand
    H = J['handR']
    ad = kit.norm((0.03, -0.9, 0.42))
    arrow_len = 0.33

    def ar(k):
        return add(H, mul(ad, k))

    fig.add(tube([ar(-0.02), ar(arrow_len)], 0.0036, seg=6), shaft, 'itemR')
    fig.add(tube([ar(arrow_len - 0.004), ar(arrow_len + 0.04)], [0.009, 0.0005], seg=6), steel, 'itemR')
    arot = (math.asin(max(-1, min(1, -ad[2]))) + math.pi, 0, math.atan2(ad[0], -ad[1]))
    fig.add(kit.join([box(ar(0.058), (0.0025, 0.05, 0.02), rot=arot), box(ar(0.058), (0.02, 0.05, 0.0025), rot=arot)], 'fletch'), red, 'itemR')

    # ---- the draw: body side-on, bow arm out, string hand back to the cheek
    up, fo = S['upper'], S['fore']
    waist = Vector(J['waist'])
    brace = -sT
    rest = {k: Vector(v) for k, v in J.items()}

    def draw(pull, prev, loosed=False):
        yaw = -0.5 - 0.8 * pull
        Wt = rot((0, yaw, 0))

        def tw(p):
            return waist + Wt @ (rest[p] - waist)

        G = Vector((-0.06, 0.6, 0.26)).lerp(Vector((-0.117, 0.68, 0.31)), pull)
        back = brace + pull * (0.28 - brace)
        A = G + Vector((0.012, 0.02, -back))
        if loosed:
            A = A + Vector((-0.02, 0.0, -0.04))
        pose = {'torso': (0, yaw, 0), 'head': (0.04 * pull, -yaw * 0.92, 0)}
        # bow arm
        SL = tw('shoulderL')
        EL, HL = reach(SL, G, up, fo, Vector((1, -0.6, 0)))
        Wa = turn(Wt @ (rest['elbowL'] - rest['shoulderL']), EL - SL) @ Wt
        Wf = turn(Wa @ (rest['handL'] - rest['elbowL']), HL - EL) @ Wa
        Wi = rot((0, cant, 0.12 * pull))
        pose['armL'] = Wt.transposed() @ Wa
        pose['foreL'] = Wa.transposed() @ Wf
        pose['itemL'] = Wf.transposed() @ Wi
        # string arm
        SR = tw('shoulderR')
        ER, HR = reach(SR, A, up, fo, Vector((-0.5, 0.1, -1)))
        Wa = turn(Wt @ (rest['elbowR'] - rest['shoulderR']), ER - SR) @ Wt
        Wf = turn(Wa @ (rest['handR'] - rest['elbowR']), HR - ER) @ Wa
        Wh = turn(Wf @ Vector(ad), (0, 0, 1)) @ Wf
        pose['armR'] = Wt.transposed() @ Wa
        pose['foreR'] = Wa.transposed() @ Wf
        pose['itemR'] = Wf.transposed() @ Wh
        # the limbs flex and the string follows the hand
        if not loosed and pull > 0:
            th = 0.15 * pull
            cs, sn = math.cos(th), math.sin(th)
            tx, ty = sT, yT - 0.05
            Tu = (tx * cs - ty * sn, 0.05 + tx * sn + ty * cs)
            du = (-back - Tu[0], 0.02 - Tu[1])
            dl = (-back - Tu[0], 0.02 + Tu[1])
            au = math.atan2(du[0], -du[1])
            al = math.atan2(-dl[0], dl[1])
            B = Vector(bend)
            pose['bowU'] = Matrix.Rotation(th, 3, B)
            pose['bowL'] = Matrix.Rotation(-th, 3, B)
            pose['stringU'] = Matrix.Rotation(au - th, 3, B)
            pose['stringL'] = Matrix.Rotation(al + th, 3, B)
        out = {}
        for k, v in pose.items():
            out[k] = v if isinstance(v, tuple) else euler(v, prev.get(k, (0, 0, 0)))
        return out

    k1 = draw(0.0, {})
    k2 = draw(0.55, k1)
    k3 = draw(1.0, k2)
    k4 = draw(1.0, k3, loosed=True)
    fig.motion['clips'] = {'shoot': [(0, {}), (0.24, k1, 'out'), (0.42, k2), (0.6, k3, 'out'), (0.66, k4, 'in'), (1, {})]}
    fig.finish()
