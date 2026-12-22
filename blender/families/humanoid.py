"""Two-armed bodies: armoured fighters, robed casters, bare torsos on something other than legs."""

import math
import random

from lib import kit
from lib.anatomy import biped, mannequin, robe_weights
from lib.kit import add, ball, box, lathe, lerp, limb, mul, plate, ring, sheet, tube
from lib.mats import paint

from .shapes import band, rivets, spike

# joint heights of a grown human, 0.8 tall; stand() scales and widens them
HUMAN = dict(hipY=0.4, hipW=0.055, kneeY=0.22, ankleY=0.04, waistY=0.47, shoulderY=0.645, shoulderW=0.115, neckY=0.68, headY=0.745, upper=0.14, fore=0.13)


def stand(height=0.8, broad=1.0, legs=1.0, **over):
    """Joint heights for biped(): `height` total, `broad` widens, `legs` lengthens the legs against the trunk."""
    k = height / 0.8
    s = {n: v * k for n, v in HUMAN.items()}
    lift = (legs - 1) * s['hipY']
    s['kneeY'] *= legs
    for n in ('hipY', 'waistY', 'shoulderY', 'neckY', 'headY'):
        s[n] += lift
    s['hipW'] *= broad
    s['shoulderW'] *= broad
    s.update(over)
    return s


def on_head(J, r):
    c = J['head']
    return lambda x, y, z: (c[0] + x * r, c[1] + y * r, c[2] + z * r)


# ---------------------------------------------------------------- plate armour


def plate_torso(fig, J, metal, trim, w=1.0, depth=0.8):
    """Breastplate with a keel, a fauld of lames, a gorget."""
    sw = J['shoulderL'][0] * w
    y0, y1 = J['waist'][1], J['shoulderL'][1]
    h = y1 - y0
    z = J['chest'][2]
    prof = [(sw * 0.72, y0 - h * 0.12), (sw * 0.75, y0 + h * 0.1), (sw * 1.0, y0 + h * 0.4), (sw * 1.07, y0 + h * 0.66), (sw * 0.98, y0 + h * 0.92), (sw * 0.62, y1 + h * 0.16), (sw * 0.42, y1 + h * 0.2)]
    o = lathe(prof, c=(0, 0, z), seg=48, sq=depth)
    kit.solidify(o, 0.01)
    kit.subdiv(o, 1)

    def keel(p):
        d = p[2] - z
        return (p[0], p[1], z + d * (1 + 0.1 * math.exp(-(p[0] / (sw * 0.28)) ** 2))) if d > 0 else p

    kit.deform(o, keel)
    fig.add(o, metal, 'torso', detail=1.8)
    fig.add(ring((0, y1 + h * 0.2, J['neck'][2]), sw * 0.44, 0.014, sq=0.95, seg=32, flat=1.6), metal, 'torso', detail=0.8)
    fig.add(ring((0, y0 - h * 0.08, z * 0.5), sw * 0.78, 0.016, sq=depth, seg=36, flat=1.5), trim, 'torso', detail=0.8)
    for i in range(3):
        y = y0 - h * 0.16 - i * h * 0.17
        r = sw * (0.79 + 0.075 * i)
        l = lathe([(r * 0.97, y + h * 0.13), (r, y), (r * 0.99, y - h * 0.07)], seg=44, sq=depth, c=(0, 0, 0))
        kit.solidify(l, 0.008)
        fig.add(l, metal, 'hips', detail=1.0)
        pts = [(math.sin(a) * r * 1.02, y - h * 0.01, math.cos(a) * r * depth * 1.02) for a in [j / 12 * 2 * math.pi for j in range(12)]]
        fig.add(rivets(pts, 0.006), trim, 'hips', detail=0)


def pauldron(fig, J, side, metal, trim, r, lames=3, spikes=0):
    k = 1 if side == 'L' else -1
    sh = J['shoulder' + side]
    for i in range(lames):
        rr = r * (1.0 - 0.07 * i)
        c = add(sh, (k * r * (0.08 + 0.16 * i), r * (0.12 - 0.4 * i), 0))
        o = lathe([(0, rr * 0.82), (rr * 0.45, rr * 0.74), (rr * 0.82, rr * 0.48), (rr * 1.03, rr * 0.04), (rr * 1.03, -rr * 0.1)], c=c, rot=(0, 0, -k * 0.5), seg=28, sq=1.05)
        kit.solidify(o, 0.008)
        fig.add(o, metal, 'arm' + side, detail=1.2 if i == 0 else 0.8)
        fig.add(ring(add(c, kit.F(kit.rot_f((0, 0, -k * 0.5)) @ kit.V((0, -rr * 0.07, 0)))), rr * 1.045, 0.0055, rot=(0, 0, -k * 0.5), seg=28, rseg=6, sq=1.05), trim, 'arm' + side, detail=0.5)
    for i in range(spikes):
        f = (i - (spikes - 1) / 2) * 0.5
        d = kit.norm((k * 0.6, 1, f * 1.2))
        fig.add(spike(add(sh, mul(d, r * 0.75)), d, r * 0.8, r * 0.17), trim, 'arm' + side, detail=0.6)


def plate_limbs(fig, J, metal, trim, arm=0.04, leg=0.05):
    for side in ('L', 'R'):
        sh, el, ha = J['shoulder' + side], J['elbow' + side], J['hand' + side]
        fig.add(band(sh, el, 0.35, 0.86, arm * 1.18, arm * 1.08), metal, 'arm' + side, detail=0.8)
        fig.add(ball(el, arm * 1.2, sq=(1, 0.9, 1.05)), metal, 'fore' + side, detail=0.8)
        fig.add(spike(add(el, (0, 0, -arm)), (0, 0.1, -1), arm * 0.8, arm * 0.35), trim, 'fore' + side, detail=0.4)
        fig.add(band(el, ha, 0.2, 0.88, arm * 1.12, arm * 0.98), metal, 'fore' + side, detail=1.0)
        fig.add(band(el, ha, 0.78, 0.95, arm * 1.06, arm * 1.24), metal, 'fore' + side, detail=0.6)
        fig.add(band(el, ha, 0.2, 0.27, arm * 1.2, arm * 1.18), trim, 'fore' + side, detail=0.4)
        hp, kn, an = J['hip' + side], J['knee' + side], J['ankle' + side]
        fig.add(band(hp, kn, 0.22, 0.88, leg * 1.24, leg * 1.04), metal, 'leg' + side, detail=0.9)
        fig.add(ball(add(kn, (0, 0, 0.006)), leg * 1.06, sq=(1, 1, 1.12)), metal, 'shin' + side, detail=0.9)
        fig.add(spike(add(kn, (0, 0, leg)), (0, 0.15, 1), leg * 0.55, leg * 0.3), trim, 'shin' + side, detail=0.4)
        fig.add(band(kn, an, 0.18, 0.98, leg * 1.06, leg * 0.84), metal, 'shin' + side, detail=1.0)
        fig.add(tube([add(lerp(kn, an, 0.2), (0, 0, leg * 1.04)), add(lerp(kn, an, 0.95), (0, 0, leg * 0.86))], 0.0055, seg=6, samples=3), trim, 'shin' + side, detail=0)


def visor_helm(fig, J, r, metal, trim, dark='#0a0808', slit=0.16, plume=None, horns=None, open_face=True):
    """A helm over a head of radius r. open_face leaves eyes, nose and tusks showing between cheek plates."""
    P = on_head(J, r)
    o = lathe([(0, 1.24 * r), (0.45 * r, 1.17 * r), (0.85 * r, 0.86 * r), (1.08 * r, 0.42 * r), (1.13 * r, 0.0), (1.12 * r, -0.62 * r), (1.2 * r, -0.86 * r)], c=P(0, 0.06, -0.06), seg=48, sq=1.08)
    kit.solidify(o, r * 0.1)
    if open_face:
        kit.cut(o, box(P(0, -0.42, 1.0), (r * 1.18, r * 1.06, r * 1.4), bevel=r * 0.12))
    else:
        for k in (-1, 1):
            kit.cut(o, box(P(k * 0.42, 0.1, 1.1), (r * 0.6, r * slit, r * 0.9), rot=(0, 0, k * 0.16)))
        fig.add(ball(P(0, 0.05, 0.02), r * 1.0), paint(dark, 'cloth', wash=0, edge=0), 'head', detail=0.6)
    fig.add(o, metal, 'head', detail=1.6)
    fig.add(tube([P(0, 0.12, 1.24), P(0, 0.75, 1.1), P(0, 1.28, 0.3), P(0, 1.3, -0.5), P(0, 0.7, -1.15), P(0, -0.3, -1.3)], r * 0.09, seg=8, sq=0.8), trim, 'head', detail=0.7)
    fig.add(ring(P(0, 0.16, -0.06), r * 1.16, r * 0.07, sq=1.08, seg=40, flat=1.5), trim, 'head', detail=0.8)
    if open_face:
        fig.add(plate([(-0.1 * r, 0.12 * r), (0.1 * r, 0.12 * r), (0.13 * r, -0.4 * r), (0, -0.52 * r), (-0.13 * r, -0.4 * r)], r * 0.1, at=P(0, 0.06, 1.23), bevel=r * 0.03), trim, 'head', detail=0.6)
    if plume:
        fig.add(crest_plume(P, r), paint(plume, 'fur', grain=0.8, edge=0.6, vary=0.12), 'head', detail=1.5)
        fig.add(lathe([(0, 0.2 * r), (0.12 * r, 0.16 * r), (0.17 * r, -0.05 * r), (0, -0.05 * r)], c=P(0, 1.32, -0.12), seg=14), trim, 'head', detail=0.5)
    if horns:
        for k in (-1, 1):
            fig.add(tube([P(k * 1.0, 0.5, 0), P(k * 1.6, 0.75, 0.1), P(k * 1.85, 1.4, 0.25)], [r * 0.26, r * 0.19, r * 0.01], seg=10), paint(horns, 'bone'), 'head', detail=0.8)


def crest_plume(P, r):
    rnd = random.Random(7)
    locks = []
    for i in range(26):
        a = (i % 13) / 12 - 0.5
        L = rnd.uniform(0.85, 1.15)
        x = a * 0.55
        locks.append(tube([P(x * 0.3, 1.4, -0.12), P(x * 0.9, 1.4 + 0.75 * L * (1 - abs(a)), -0.35), P(x * 1.3, 1.5 + 0.3 * L, -1.15 * L), P(x * 1.5, 0.6 - 0.3 * L, -1.75 * L), P(x * 1.6, -0.5 * L, -1.7 * L)], [r * 0.09, r * 0.17, r * 0.16, r * 0.11, r * 0.01], seg=6, samples=4))
    return kit.join(locks, 'plume')


# ---------------------------------------------------------------- robes


def robe(fig, J, cloth, hem=0.012, flare=1.0, width=1.0, folds=11, tatter=0.0, seed=3, fold_depth=0.09, open_front=0.0, weights=None, top=None, detail=2.2, thick=0.009):
    """A long robe from the shoulders to the hem. tatter 0..1 tears the hem; open_front parts it below the belt."""
    rnd = random.Random(seed)
    sw = J['shoulderL'][0]
    ys = top or J['shoulderL'][1] + 0.03
    yw = J['waist'][1]
    ph = [rnd.uniform(0, 6.28) for _ in range(4)]
    tears = [rnd.random() for _ in range(64)]

    def fn(u, v):
        # u runs round from the back; an open robe's runs round from the front, where its edges are
        a = (u - 0.5) * 2 * (math.pi - open_front * kit.smoothstep(0.45, 1.0, v)) + (math.pi if open_front else 0)
        ragged = tatter * (0.55 * tears[int(u * 47)] + 0.45 * abs(math.sin(u * 60 + ph[0])))
        y = ys + (hem + ragged * 0.2 * (ys - hem) - ys) * v
        if y > yw:
            t = (ys - y) / (ys - yw)
            r = sw * (0.55 + 0.52 * math.sin(min(1, t * 1.6) * math.pi / 2)) * (1 - 0.2 * kit.smoothstep(0.45, 1.0, t))
        else:
            t = (yw - y) / (yw - hem)
            r = sw * (0.86 + 0.72 * flare * t ** 0.8)
        f = kit.smoothstep(yw + 0.02, hem, y)
        r *= width * (1 + fold_depth * f * (math.sin(a * folds + ph[1]) + 0.45 * math.sin(a * (folds * 2 + 1) + ph[2])))
        zc = J['chest'][2] * kit.smoothstep(yw, ys, y)
        return (math.sin(a) * r, y, math.cos(a) * r * 0.86 + zc)

    o = sheet(fn, 120, 44, thick, 'robe')
    fig.add(o, cloth, weights=weights or robe_weights(J), detail=detail)
    return fn


def sleeve(fig, J, side, cloth, r0=0.036, r1=0.062, hang=0.05, to=0.92, tatter=0.0, seed=1):
    """A sleeve that widens to a hanging cuff."""
    sh, el, ha = J['shoulder' + side], J['elbow' + side], J['hand' + side]
    rnd = random.Random(seed)
    tears = [rnd.random() for _ in range(40)]
    fig.add(limb(add(sh, (0, 0.008, 0)), el, r0 * 1.12, r0, bulge=r0 * 0.12), cloth, 'arm' + side, detail=0.9)
    d = kit.norm(kit.sub(ha, el))
    down = kit.norm(kit.sub((0, -1, 0), mul(d, -d[1])))
    side_v = kit.F(kit.V(d).cross(kit.V(down)))

    def fn(u, v):
        a = u * 2 * math.pi
        r = r0 + (r1 - r0) * v ** 1.5
        c = lerp(el, ha, v * to - 0.05)
        ca, sa = math.cos(a), math.sin(a)
        drop = hang * v ** 2 * max(0, ca) ** 1.4 * (1 + tatter * (tears[int(u * 38)] - 0.5) * 2)
        return add(c, add(mul(down, ca * r + drop), mul(side_v, sa * r * 0.85)))

    fig.add(sheet(fn, 30, 12, 0.006, 'sleeve'), cloth, 'fore' + side, detail=1.1)
    return fn


def tabard(fig, J, cloth, z=0.1, w=0.05, top=None, bottom=0.05, trim=None, weights=None, sw=1.0, base_fn=None):
    """A strip of cloth hanging down the front of a robe, following its surface."""
    fn = lambda u, v: add(base_fn(0.5 + (u - 0.5) * w * (1 + 0.4 * v), 0.1 + 0.86 * v), (0, 0, 0.01))
    fig.add(sheet(fn, 8, 24, 0.005, 'tabard'), cloth, weights=weights or robe_weights(J), detail=1.0)
    if trim:
        for s in (0, 1):
            fig.add(tube([add(fn(s, v / 14), (0, 0, 0.003)) for v in range(15)], 0.0042, seg=6, samples=2), trim, weights=weights or robe_weights(J), detail=0.6)
    return fn


def hem_flames(robe_fn, n=22, v0=0.985, h=0.1, r=0.004):
    """Tongue shapes embroidered round a hem."""
    out = []
    for i in range(n):
        u = (i + 0.5) / n
        k = h * (0.6 + 0.4 * (i % 2))
        pts = []
        for s, dv in ((-0.35, 0), (-0.2, 0.45), (0.12, 1.0), (0.1, 0.5), (0.35, 0)):
            p = robe_fn(u + s / n, v0 - k * dv)
            pts.append((p[0] * 1.035, p[1], p[2] * 1.035))
        out.append(tube(pts, r, seg=5, samples=4))
    return kit.join(out, 'flames')


def circlet(P, r, points=7, rise=0.3, R=1.02, y=0.38, tilt=0.0, broken=0):
    """A crown: a band with points; `broken` points are snapped short."""
    out = [ring(P(0, y, -0.05), r * R, r * 0.055, sq=1.04, seg=36, flat=1.8, rot=(tilt, 0, 0))]
    for i in range(points):
        a = (i + 0.5) / points * 2 * math.pi if points % 2 == 0 else i / points * 2 * math.pi
        h = rise * (0.35 if i in (2, 5)[:broken] else 1.0) * (1.25 if i == 0 else 1)
        c = P(math.sin(a) * R, y, -0.05 + math.cos(a) * R * 1.04)
        out.append(tube([c, add(c, (math.sin(a) * r * 0.05, r * h * 0.5, 0)), add(c, (math.sin(a) * r * 0.08, r * h, 0))], [r * 0.1, r * 0.075, r * 0.012], seg=6, sq=0.6, samples=3))
    return kit.join(out, 'crown')


def skull_head(fig, J, r, bone, socket_glow=None, jaw_open=0.14, jaw_bone='head'):
    """A bare skull: deep sockets, a nose hole, teeth in both jaws."""
    P = on_head(J, r)
    s = fig.skin('skull', bone, voxel=max(0.0022, r * 0.036), relax=2, detail=2.6, weight_passes=0)
    s.add(ball(P(0, 0.16, -0.12), r, sq=(0.88, 0.94, 1.02)), 'head')
    s.add(ball(P(0, -0.16, 0.42), r * 0.62, sq=(0.92, 0.75, 0.82)), 'head')
    s.add(limb(P(-0.2, -0.46, 0.66), P(0.2, -0.46, 0.66), r * 0.2, r * 0.2, sq=1.1), 'head')
    for k in (-1, 1):
        s.add(tube([P(k * 0.3, -0.12, 0.84), P(k * 0.66, -0.13, 0.55), P(k * 0.84, -0.02, 0.02)], [r * 0.12, r * 0.1, r * 0.07], seg=8), 'head')
        s.add(tube([P(k * 0.08, 0.2, 0.9), P(k * 0.38, 0.32, 0.86), P(k * 0.66, 0.16, 0.62)], [r * 0.1, r * 0.13, r * 0.08], seg=8), 'head')

    def carve(o):
        for k in (-1, 1):
            kit.inflate(o, P(k * 0.35, 0.03, 0.82), r * 0.36, -r * 0.34)
            kit.inflate(o, P(k * 0.72, 0.2, 0.3), r * 0.4, -r * 0.09)
            kit.inflate(o, P(k * 0.07, -0.2, 0.96), r * 0.15, -r * 0.2)
        kit.crease(o, P(0.1, 0.9, 0.5), P(0.32, 0.55, 0.72), r * 0.05, r * 0.05)

    s.then(carve)
    dark = paint('#0c0908', 'cloth', wash=0, edge=0)
    for k in (-1, 1):
        if socket_glow:
            fig.add(ball(P(k * 0.35, 0.03, 0.64), r * 0.17, sub=2), paint(socket_glow, 'glow', emit=4.0), 'head', detail=1.2)
        else:
            fig.add(ball(P(k * 0.35, 0.03, 0.56), r * 0.2, sub=2), dark, 'head', detail=0.8)
    teeth = [limb(P(x * 0.085, -0.56, 0.87 - abs(x) * 0.045), P(x * 0.085, -0.7, 0.86 - abs(x) * 0.045), r * 0.045, r * 0.036, seg=8) for x in range(-3, 4)]
    fig.add(kit.join(teeth, 'teeth'), bone, 'head', detail=1.0)
    y = -0.86 - jaw_open
    jaw = kit.fuse([tube([P(-0.62, -0.3, 0.16), P(-0.55, y + 0.1, 0.36), P(-0.25, y - 0.02, 0.76), P(0, y - 0.03, 0.84), P(0.25, y - 0.02, 0.76), P(0.55, y + 0.1, 0.36), P(0.62, -0.3, 0.16)], [r * 0.09, r * 0.13, r * 0.14, r * 0.17, r * 0.14, r * 0.13, r * 0.09], seg=10)], voxel=r * 0.045, relax=1)
    fig.add(jaw, bone, jaw_bone, detail=1.4)
    low = [limb(P(x * 0.08, y + 0.08, 0.82 - abs(x) * 0.045), P(x * 0.08, y + 0.2, 0.83 - abs(x) * 0.045), r * 0.04, r * 0.036, seg=8) for x in range(-3, 4)]
    fig.add(kit.join(low, 'lowteeth'), bone, jaw_bone, detail=0.8)
    fig.add(ball(P(0, -0.3, 0.05), r * 0.55), dark, 'head', detail=0.4)
    return P


def bone_hand(fig, J, side, bone, r=0.017):
    h = J['hand' + side]
    k = 1 if side == 'L' else -1
    out = [ball(h, r * 0.9, sq=(0.7, 1, 1))]
    for i in range(4):
        z = (i - 1.5) * r * 0.62
        a = add(h, (k * r * 0.6, -r * 0.1, z))
        out += [limb(h, a, r * 0.24, r * 0.2, seg=6), limb(a, add(a, (-k * r * 0.3, -r * 0.4, r * 0.75)), r * 0.2, r * 0.15, seg=6), limb(add(a, (-k * r * 0.3, -r * 0.4, r * 0.75)), add(a, (-k * r * 1.15, -r * 0.35, r * 0.7)), r * 0.15, r * 0.1, seg=6)]
    fig.add(kit.join(out, 'hand'), bone, 'item' + side, detail=1.1)
    fig.add(limb(lerp(J['elbow' + side], h, 0.2), h, r * 0.42, r * 0.4, seg=8), bone, 'fore' + side, detail=0.6)


def bare_torso(skin, J, arm=0.034, chest=1.0, belly=0.8, muscle=0.8, neck=0.034, depth=0.8):
    """A muscled bare trunk with arms: pectorals, abdomen, back."""
    mannequin(skin, J, dict(arm=arm, muscle=muscle, chest=chest, belly=belly, hips=0.7, neck=neck, depth=depth, parts=('torso', 'arms')))
    sw, y0, y1, z = J['shoulderL'][0], J['waist'][1], J['shoulderL'][1], J['chest'][2]
    h = y1 - y0
    for k in (-1, 1):
        skin.add(ball((k * sw * 0.42, y0 + h * 0.66, z + sw * 0.5 * depth), sw * 0.4, sq=(1.15, 0.72, 0.42), rot=(0.12, 0, 0)), 'torso')
        skin.add(limb((k * sw * 0.18, y1 + h * 0.14, J['neck'][2] - 0.004), (k * sw * 0.8, y1 + 0.01, z), sw * 0.24, sw * 0.2), 'torso')
        skin.add(ball((k * sw * 0.62, y0 + h * 0.5, z - sw * 0.34), sw * 0.4, sq=(0.9, 1.3, 0.6)), 'torso')
        for i in range(3):
            skin.add(ball((k * sw * 0.18, y0 + h * (0.0 + 0.155 * i), z * 0.8 + sw * (0.62 + 0.045 * i) * depth), sw * 0.17, sq=(1, 0.75, 0.55)), 'torso')

    def carve(o):
        kit.crease(o, (0, y0, z - sw * 0.75), (0, y1, z - sw * 0.7), sw * 0.16, sw * 0.06)
        kit.crease(o, (0, y0 - 0.01, z + sw * 0.8), (0, y1 - h * 0.1, z + sw * 0.95), sw * 0.09, sw * 0.035)
    skin.then(carve)


def upper(fig, s, z=0.0, keep_hips=True):
    """biped() without legs, moved forward by z: for bodies that end in a tail, a horse, a robe or a whirlpool.
    With keep_hips=False the caller has already made 'hips'."""
    before = len(fig.rig.defs)
    J = biped(fig, s)
    out = []
    for d in fig.rig.defs[before:]:
        if d[0].startswith(('leg', 'shin')) or (d[0] == 'hips' and not keep_hips):
            continue
        d[2] = add(d[2], (0, 0, z))
        d[3] = add(d[3], (0, 0, z)) if d[3] else None
        out.append(d)
    fig.rig.defs[before:] = out
    return {n: add(p, (0, 0, z)) for n, p in J.items() if not n.startswith(('knee', 'ankle'))}
