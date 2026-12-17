"""Maelis, the Arcanist: layered blue robes with silver trim, long silver hair, a tome at the hip,
a bone staff cradling a crystal, an ember hovering over the open left hand."""

import math

from lib import kit
from lib.anatomy import biped, boot, fist, head, mannequin, open_hand, plinth, robe_weights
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


def build():
    fig = Figure('arcanist', height=0.86, base_r=0.36, tris=10500, motion=dict(attack='thrust', cast='staff', shoot='throw', cadence=1.5, stride=0.45, heavy=0.1, armSwing=0.18, lean=0.06, flare='#9cc8ff'))
    S = dict(hipY=0.44, hipW=0.05, kneeY=0.24, ankleY=0.045, waistY=0.52, shoulderY=0.68, shoulderW=0.108, neckY=0.71, headY=0.772, upper=0.15, fore=0.14, armR=(-0.3, 0.25), foreR=(-0.7, 0.12), armL=(-0.3, 0.3), foreL=(-1.25, 0.3), stance=0.008)
    J = biped(fig, S)
    flesh = paint('#e6c2a4', 'skin', wash=0.42, edge=0.25)
    outer = paint('#5d6f8c', 'cloth', edge=0.5)
    inner = paint('#28324c', 'cloth', edge=0.5)
    trim = paint('#a9b8d0', 'metal', rough=0.4)
    silver = paint('#8f99aa', 'metal')
    hair = paint('#d2d6de', 'fur', grain=0.7, wash=0.7)
    bone = paint('#e8dcc2', 'bone')
    blue = paint('#8fc4ff', 'glow', emit=2.6)
    ember = paint('#ffa040', 'glow', emit=3.0)
    plinth(fig, 'hero', '#3b6fd8')

    # ---- the coat's bodice and sleeves are the body itself
    CH, BE, DEPTH = 0.88, 0.85, 0.8
    body = fig.skin('body', outer)
    mannequin(body, J, dict(arm=0.029, muscle=0.3, chest=CH, belly=BE, hips=0.85, depth=DEPTH, neck=0.027, parts=('torso', 'arms')))
    hands = fig.skin('hands', flesh, voxel=0.003, detail=1.6)
    fist(hands, J, 'R', 0.023)
    open_hand(hands, J, 'L', 0.022)
    for side in ('L', 'R'):
        el, ha = J['elbow' + side], J['hand' + side]
        hands.add(limb(kit.lerp(el, ha, 0.45), ha, 0.02, 0.018, name='wrist'), 'fore' + side)
    hands.add(limb(add(J['neck'], (0, -0.012, 0)), add(J['neck'], (0, 0.04, 0.004)), 0.027, 0.025, name='throat'), 'head')
    for side in ('L', 'R'):
        fig.add(boot(J, side, length=0.058, w=0.032, h=0.028, cuff=0.03), paint('#2a2230', 'leather'), 'shin' + side)

    # the front of the trunk as the mannequin builds it, to lay cloth on
    sw = S['shoulderW']
    ch = S['shoulderY'] - S['waistY']
    balls = [
        ((0, (S['waistY'] + S['shoulderY']) / 2 + ch * 0.12, 0.004), (sw * 0.98 * CH, sw * 0.98 * CH * ch / (sw * 1.25), sw * 0.98 * CH * DEPTH * 0.92)),
        ((0, S['hipY'] + (S['waistY'] - S['hipY']) * 0.75, 0), (sw * 0.78 * BE, sw * 0.78 * BE * 0.95, sw * 0.78 * BE * DEPTH * (0.9 + 0.25 * (BE - 1)))),
    ]

    def front_z(x, y):
        z = 0.03
        for cc, rr in balls:
            q = 1 - (x / rr[0]) ** 2 - ((y - cc[1]) / rr[1]) ** 2
            if q > 0:
                z = max(z, cc[2] + rr[2] * math.sqrt(q))
        return z

    # ---- the inner robe showing in the open front of the coat
    def inset(u, v):
        y = 0.712 - v * (0.712 - 0.512)
        w = 0.024 + 0.024 * smoothstep(0.54, 0.7, y)
        x = (u - 0.5) * 2 * w
        return (x, y, front_z(x, y) + 0.004)

    fig.add(sheet(inset, nu=8, nv=18, thick=0.006), inner, 'torso')
    for k in (-1, 1):
        pts = []
        for i in range(8):
            y = 0.712 - i * (0.712 - 0.512) / 7
            x = k * (0.024 + 0.024 * smoothstep(0.54, 0.7, y))
            pts.append((x, y, front_z(x, y) + 0.006))
        fig.add(tube(pts, 0.0055, seg=6), trim, 'torso')

    # ---- inner robe to the floor
    rp = [(0.082, 0.535), (0.09, 0.5), (0.1, 0.44), (0.132, 0.2), (0.158, 0.03)]

    def robe_pt(phi, y, grow=1.0):
        t = smoothstep(0.46, 0.05, y)
        k = (1 + math.sin(phi * 9 + 0.4) * 0.06 * t) * grow
        r = interp(rp, y)
        return (math.sin(phi) * r * k, y, math.cos(phi) * r * 0.86 * k)

    robe = sheet(lambda u, v: robe_pt(u * 2 * math.pi, 0.535 - v * (0.535 - 0.03)), nu=54, nv=22, thick=0.008)
    rw = robe_weights(J, 0.45)
    fig.add(robe, inner, weights=rw)
    hem = [robe_pt(i / 36 * 2 * math.pi, 0.05, 1.035) for i in range(37)]
    fig.add(tube(hem, 0.005, seg=6, samples=2), blue, weights=rw)

    # ---- the coat's skirt, open at the front, with silver edges
    cp = [(0.09, 0.54), (0.098, 0.5), (0.124, 0.42), (0.166, 0.18), (0.188, 0.05)]

    def gap(y):
        return 0.3 + 0.24 * smoothstep(0.5, 0.06, y)

    def coat_pt(u, y, grow=1.0):
        g = gap(y)
        phi = g + u * (2 * math.pi - 2 * g)
        t = smoothstep(0.5, 0.06, y)
        k = (1 + math.sin(phi * 7) * 0.07 * t) * grow
        r = interp(cp, y)
        # the front edges swing out a little towards the hem
        edge = math.exp(-((min(u, 1 - u) / 0.06) ** 2)) * 0.02 * t
        return (math.sin(phi) * (r * k + edge), y + math.sin(phi * 5) * 0.012 * t * t, math.cos(phi) * (r * k + edge) * 0.88)

    cw = robe_weights(J, 0.4)
    fig.add(sheet(lambda u, v: coat_pt(u, 0.54 - v * (0.54 - 0.06)), nu=56, nv=22, thick=0.009), outer, weights=cw, detail=1.2)
    for u in (0.0, 1.0):
        pts = [coat_pt(u, 0.535 - i * (0.535 - 0.06) / 7, 1.02) for i in range(8)]
        fig.add(tube(pts, 0.0065, seg=6), trim, weights=cw)
    fig.add(tube([coat_pt(i / 40, 0.066, 1.02) for i in range(41)], 0.0055, seg=6, samples=2), trim, weights=cw)

    ring_pts = [coat_pt(0.5 + 0.052 * math.cos(i / 18 * 2 * math.pi), 0.335 + 0.042 * math.sin(i / 18 * 2 * math.pi), 1.035) for i in range(19)]
    fig.add(tube(ring_pts, 0.004, seg=6, samples=2), trim, weights=cw)
    star = []
    for i in range(4):
        a = i / 4 * 2 * math.pi + math.pi / 4
        star.append(limb(coat_pt(0.5, 0.335, 1.04), coat_pt(0.5 + 0.03 * math.cos(a), 0.335 + 0.025 * math.sin(a), 1.04), 0.0042, 0.002, seg=6, rings=2))
    fig.add(kit.join(star, 'sigil'), blue, weights=cw)

    # ---- belt of silver links, a gem clasp, the tome on its strap
    fig.add(ring((0, 0.524, 0.0), 0.089, 0.0085, sq=0.84, flat=1.7, seg=32), silver, 'hips')
    fig.add(ball((0, 0.524, 0.078), 0.017, sq=(1, 1, 0.5)), silver, 'hips')
    fig.add(ball((0, 0.524, 0.084), 0.009, sq=(1, 1, 0.6)), blue, 'hips')
    ty = 0.415
    tc = (math.sin(1.15) * 0.143, ty, math.cos(1.15) * 0.143 * 0.88)
    tr = (0.1, 1.15, 0.08)
    fig.add(box(tc, (0.064, 0.084, 0.026), rot=tr, bevel=0.004), paint('#5a2a3a', 'leather'), 'hips', detail=1.2)
    fig.add(box(add(tc, (0.0, -0.002, -0.004)), (0.058, 0.086, 0.017), rot=tr, bevel=0.002), paint('#e9dfc4', 'paint'), 'hips')
    nrm = (math.sin(1.15), 0, math.cos(1.15))
    fig.add(box(add(tc, mul(nrm, 0.0135)), (0.026, 0.026, 0.004), rot=(0.1, 1.15, 0.08 + math.pi / 4), bevel=0.001), blue, 'hips')
    fig.add(tube([(0.083, 0.522, 0.03), (0.106, 0.49, 0.045), add(tc, (-0.004, 0.044, 0.0))], 0.004, seg=6), silver, 'hips')

    # ---- a mantle over the shoulders, open at the front
    mx = [(0.034, 0.727), (0.075, 0.7245), (0.118, 0.72), (0.147, 0.7), (0.157, 0.665), (0.156, 0.615)]
    mz = [(0.032, 0.727), (0.045, 0.7245), (0.054, 0.72), (0.063, 0.7), (0.075, 0.665), (0.082, 0.615)]

    def mantle(u, v):
        y = 0.727 - (v ** 0.8) * (0.727 - 0.615)
        g = 0.12 + 0.2 * v
        phi = g + u * (2 * math.pi - 2 * g)
        t = smoothstep(0.71, 0.62, y)
        k = 1 + math.sin(phi * 9) * 0.03 * t
        return (math.sin(phi) * interp(mx, y) * k, y + math.cos(phi * 4) * 0.004 * t, math.cos(phi) * interp(mz, y) * k + 0.004)

    def mantle_w(p):
        a = smoothstep(0.075, 0.135, abs(p[0])) * smoothstep(0.725, 0.69, p[1]) * 0.75
        return {'torso': 1 - a, ('armL' if p[0] > 0 else 'armR'): a}

    fig.add(sheet(mantle, nu=48, nv=14, thick=0.01), outer, weights=mantle_w, detail=1.2)
    edge = [mantle(i / 40, 1.0) for i in range(41)]
    fig.add(tube([(p[0] * 1.02, p[1] + 0.003, p[2] * 1.02) for p in edge], 0.0055, seg=6, samples=2), trim, weights=mantle_w)
    fig.add(ball((0, 0.688, 0.071), 0.015, sq=(1, 1, 0.5)), trim, 'torso')
    fig.add(ball((0, 0.688, 0.077), 0.008, sq=(1, 1, 0.6)), blue, 'torso')

    # ---- bell sleeves
    for side in ('L', 'R'):
        el, ha = J['elbow' + side], J['hand' + side]
        d = kit.norm(kit.sub(ha, el))
        dn = kit.norm(kit.sub((0, -1, 0), mul(d, -d[1])))
        sd = cross(d, dn)
        L = kit.dist(el, ha)

        def bell(u, v, grow=1.0, el=el, d=d, dn=dn, sd=sd, L=L):
            a = u * 2 * math.pi
            r = (0.031 + 0.024 * v ** 1.5) * grow
            s = L * (-0.04 + 0.86 * v) + 0.022 * v * max(0.0, math.sin(a))
            p = add(el, mul(d, s))
            p = add(p, mul(sd, math.cos(a) * r))
            return add(p, mul(dn, math.sin(a) * r * (1 + 0.2 * v) + 0.008 * v * v))

        fig.add(sheet(bell, nu=20, nv=8, thick=0.007), outer, 'fore' + side)
        fig.add(tube([bell(i / 16, 1.0, 1.04) for i in range(17)], 0.0048, seg=6, samples=2), trim, 'fore' + side)

    # ---- head, a silver circlet, long silver hair
    hs, c, r = head(fig, J, flesh, dict(r=0.066, age=0.14, jaw=0.86, chin=0.8, nose=0.75, nose_w=0.8, brow=0.5, cheek=1.0, mouth=0.45, brows='#aeb3bf', eyes='#1c2238', eye_r=0.8))
    cap = ball((c[0], c[1] + 0.01, c[2] - 0.016), r * 1.03, sq=(1.0, 1.0, 1.08), name='hair')
    kit.cut(cap, ball((c[0], c[1] - 0.035, c[2] + 0.088), r * 1.04, sq=(0.9, 1.18, 1.0)))
    kit.cut(cap, box((0, c[1] - 0.1, c[2] + 0.03), (0.3, 0.1, 0.3), rot=(-0.35, 0, 0)))
    kit.solidify(cap, 0.007, 1)
    kit.subdiv(cap, 2)

    def strands(p):
        phi = math.atan2(p[0], p[2] - c[2])
        k = 1 + math.sin(phi * 22 + p[1] * 40) * 0.02
        return (c[0] + (p[0] - c[0]) * k, p[1], c[2] + (p[2] - c[2]) * k)

    kit.deform(cap, strands)
    kit.crease(cap, (0, c[1] + 0.078, c[2] + 0.045), (0, c[1] + 0.072, c[2] - 0.06), 0.012, 0.004)  # the parting
    fig.add(cap, hair, 'head', detail=1.3)

    # the length of it, down the back over the mantle
    def fall(u, v):
        y = c[1] + 0.012 - v * (c[1] + 0.012 - 0.56)
        a = 1.95 - 1.15 * smoothstep(0.772, 0.712, y)
        phi = math.pi + (u - 0.5) * 2 * a
        rx = 0.0715 + 0.012 * smoothstep(0.74, 0.6, y)
        rz = 0.078 + 0.018 * smoothstep(0.76, 0.7, y)
        k = 1 + math.sin(phi * 16 + y * 30) * 0.03
        tip = math.sin((u - 0.5) * 2 * a * 6) * 0.012 * v
        return (math.sin(phi) * rx * k, y + tip, c[2] - 0.016 + math.cos(phi) * rz * k)

    fig.add(sheet(fall, nu=40, nv=18, thick=0.008), hair, 'head', detail=1.2)
    fig.add(ring((0, c[1] + 0.03, c[2] - 0.016), 0.07, 0.0042, sq=1.085, seg=28, rseg=6), trim, 'head')
    fig.add(ball((0, c[1] + 0.031, c[2] + 0.061), 0.0085, sq=(1, 1.3, 0.6)), blue, 'head')

    # ---- bone staff: knuckled shaft, three prongs cradling a crystal
    H = J['handR']
    base = (H[0], 0.012, H[2] + 0.018)
    top = (H[0] - 0.004, 0.9, H[2] - 0.012)
    ax = kit.norm(kit.sub(top, base))
    shaft = tube([base, kit.lerp(base, top, 0.5), top], [0.0115, 0.012, 0.013], seg=10, samples=30)

    def knuckles(p):
        t = (p[1] - base[1]) / (top[1] - base[1])
        cx = base[0] + (top[0] - base[0]) * t
        cz = base[2] + (top[2] - base[2]) * t
        k = 1 + 0.22 * abs(math.sin(p[1] * 34)) ** 6
        return (cx + (p[0] - cx) * k, p[1], cz + (p[2] - cz) * k)

    kit.deform(shaft, knuckles)
    fig.add(shaft, bone, 'itemR', detail=1.2)
    fig.add(ball(top, 0.023, sq=(1, 0.85, 1)), bone, 'itemR')
    fig.add(ball(base, 0.015, sq=(1, 0.8, 1)), silver, 'itemR')
    for i in range(3):
        a = i / 3 * math.pi * 2 + 0.5
        o = (math.cos(a), 0, math.sin(a))
        fig.add(tube([top, add(top, (o[0] * 0.036, 0.028, o[2] * 0.036)), add(top, (o[0] * 0.034, 0.075, o[2] * 0.034)), add(top, (o[0] * 0.012, 0.112, o[2] * 0.012))], [0.008, 0.0075, 0.006, 0.002], seg=8), bone, 'itemR')
    fig.add(limb(add(H, mul(ax, -0.034)), add(H, mul(ax, 0.036)), 0.0155, 0.0155, seg=10), paint('#3a2a40', 'leather'), 'itemR')
    crystal_at = add(top, (0, 0.066, 0))
    cr = lathe([(0, -0.044), (0.024, -0.004), (0.02, 0.012), (0, 0.05)], c=crystal_at, seg=6, rot=(0, 0.3, 0))
    kit.shade_flat(cr)
    fig.add(cr, blue, 'itemR', detail=1.5)
    fig.socket('itemR', crystal_at)

    # ---- an ember hovering over the open left hand
    fig.add(ball(add(J['handL'], (0.004, 0.066, 0.022)), 0.02), ember, 'itemL')

    # ---- her own cast, strike and cheer: the kit's clips turn the arm only, which would swing an upright
    # staff crystal-backwards; here the wrist keeps the crystal up, then brings it down on the target
    k = fig.height / 0.8
    up = {'armR': (-2.7, 0, -0.25), 'foreR': (0.3, 0, 0), 'itemR': (2.45, 0, 0), 'armL': (-0.4, 0, 0.5), 'head': (-0.25, 0, 0), 'torso': (-0.1, 0, 0)}
    fig.motion['clips'] = {
        'cheer': [(0, {}), (0.22, {**up, '$pos': (0, 0.07 * k, 0)}, 'out'), (0.42, dict(up), 'in'), (0.6, {**up, '$pos': (0, 0.05 * k, 0)}, 'out'), (0.78, dict(up), 'in'), (1, {})],
        'cast': [
            (0, {}),
            (0.35, {'armR': (-1.0, 0, 0.1), 'foreR': (-0.5, 0, 0), 'itemR': (1.3, 0, 0), 'armL': (-1.6, 0, 0.35), 'foreL': (-0.6, 0, 0), 'torso': (-0.12, 0.15, 0), 'head': (-0.15, 0, 0), '$pos': (0, 0.03 * k, 0)}, 'out'),
            (0.62, {'armR': (-1.45, 0, 0.1), 'foreR': (-0.2, 0, 0), 'itemR': (2.2, 0, 0), 'armL': (-1.5, 0, 0.1), 'foreL': (-0.1, 0, 0), 'torso': (0.12, -0.1, 0), 'head': (0.05, 0, 0), '$rot': (0.08, 0, 0), '$pos': (0, 0.015 * k, 0.04 * k)}, 'in'),
            (1, {}),
        ],
        'attack': [
            (0, {}),
            (0.4, {'armR': (0.55, 0, -0.25), 'foreR': (-1.0, 0, 0), 'itemR': (0.1, 0, 0), 'torso': (-0.08, -0.35, 0), '$rot': (-0.05, 0, 0), '$pos': (0, 0, -0.03 * k)}, 'out'),
            (0.6, {'armR': (-1.25, 0, 0.15), 'foreR': (0.1, 0, 0), 'itemR': (2.35, 0, 0), 'torso': (0.15, 0.3, 0), 'armL': (0.4, 0, 0.2), '$rot': (0.14, 0, 0), '$pos': (0, -0.01 * k, 0.08 * k)}, 'in'),
            (0.75, {'armR': (-1.1, 0, 0.1), 'foreR': (0.1, 0, 0), 'itemR': (2.25, 0, 0), 'torso': (0.12, 0.25, 0), '$rot': (0.11, 0, 0), '$pos': (0, 0, 0.06 * k)}),
            (1, {}),
        ],
    }
    fig.finish()
