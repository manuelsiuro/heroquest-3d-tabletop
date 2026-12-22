"""json/items_05.json: the crypt and the tomb. Bones, rot, spirits, vampires, mummies."""

import math
import random

from families import hafted, heads, humanoid as hu, magic, weapons, wings
from families.arachnid import hanging
from families.folk import Folk
from families.shapes import crystal, cut_gem, hull, spike
from families.tomb import collar, glyphs, nemes, wrap
from families.wings import feather
from lib import kit, surface
from lib.anatomy import plinth
from lib.figure import Figure
from lib.kit import add, ball, lathe, lerp, limb, mul, ring, sheet, tube
from lib.mats import paint
from recipes import recipe
from recipes.coiled_04 import neck_up, pole
from recipes.elves_04 import collar as high_collar
from recipes.folk_04 import furry, grin, tail

HALF = math.pi / 2


def bones(f, mat, legs=True, arms=True, ribs=True, hands='LR', thick=1.0):
    """What stands when the flesh is gone."""
    J, k, sw, fig = f.J, f.k, f.sw, f.fig
    n, c, w, h = J['neck'], J['chest'], J['waist'], J['hip']
    sp = [add(h, (0, 0.0, -0.022 * k)), add(w, (0, 0, -0.02 * k)), add(c, (0, 0, -0.04 * k)), add(n, (0, 0, -0.012 * k)), add(J['head'], (0, -0.015 * k, -0.012 * k))]
    line = [kit.F(p) for p in kit._spline([kit.V(p) for p in sp], 4)]
    fig.add(kit.join([kit.join([ball(p, 0.0155 * k, sq=(1.15, 0.72, 1), sub=2), spike(add(p, (0, 0, -0.008 * k)), (0, -0.25, -1), 0.021 * k, 0.0065 * k, 5)], 'v') for p in line[4:]], 'spine'), mat, 'torso', detail=0.9)
    fig.add(kit.join([ball(p, 0.0165 * k, sq=(1.15, 0.72, 1), sub=2) for p in line[:4]], 'lumbar'), mat, 'hips', detail=0.3)
    if ribs:
        out = []
        for i in range(8):
            y = c[1] + (0.072 - 0.0235 * i) * k
            wd = sw * (0.52, 0.7, 0.79, 0.82, 0.81, 0.76, 0.68, 0.55)[i]
            z = c[2]
            for q in (-1, 1):
                end = (q * sw * (0.1 if i < 6 else 0.34 + 0.1 * (i - 6)), y - (0.036 + 0.006 * i) * k, z + sw * (0.62 if i < 6 else 0.5))
                out.append(tube([(q * sw * 0.08, y + 0.004, z - sw * 0.42), (q * wd * 0.8, y + 0.002, z - sw * 0.42), (q * wd, y - 0.013 * k, z), (q * wd * 0.72, y - (0.027 + 0.004 * i) * k, z + sw * 0.5), end], [0.007 * k, 0.0072 * k, 0.0078 * k, 0.0072 * k, 0.0062 * k], seg=7, sq=1.4))
        fig.add(kit.join(out, 'ribs'), mat, 'torso', detail=2.0)
        fig.add(kit.join([limb((0, c[1] + 0.045 * k, c[2] + sw * 0.6), (0, c[1] - 0.115 * k, c[2] + sw * 0.66), 0.0125 * k, 0.0085 * k)] + [tube([(q * sw * 0.08, c[1] + 0.05 * k, c[2] + sw * 0.6), (q * sw * 0.5, c[1] + 0.082 * k, c[2] + sw * 0.42), add(J['shoulder' + s], (0, 0.018 * k, 0.004))], 0.0082 * k, seg=7) for s, q in (('L', 1), ('R', -1))] + [kit.sheet(lambda u, v, q=q: (q * sw * (0.32 + 0.5 * u * (1 - 0.6 * v)), c[1] + (0.055 - 0.11 * v) * k, c[2] - sw * (0.52 - 0.06 * u)), 5, 6, 0.0065 * k) for q in (-1, 1)], 'girdle'), mat, 'torso', detail=0.9)
    pel = kit.fuse([tube([(q * 0.012 * k, h[1] + 0.012 * k, h[2] - 0.035 * k), (q * sw * 0.52, h[1] + 0.036 * k, h[2] - 0.012 * k), (q * sw * 0.6, h[1] + 0.008 * k, h[2] + 0.026 * k), (q * sw * 0.3, h[1] - 0.03 * k, h[2] + 0.022 * k), (0, h[1] - 0.04 * k, h[2] + 0.03 * k)], [0.015 * k, 0.019 * k, 0.014 * k, 0.012 * k, 0.012 * k], seg=9) for q in (-1, 1)] + [ball((0, h[1], h[2] - 0.035 * k), 0.022 * k)], 0.0045, 1)
    fig.add(pel, mat, 'hips', detail=0.9)

    def long_bone(a, b, bone, r, pair=False):
        r *= k * thick
        ends = [ball(a, r * 1.5, sub=2), ball(add(b, (0.4 * r, 0, 0.3 * r)), r * 1.25, sub=2), ball(add(b, (-0.4 * r, 0, -0.3 * r)), r * 1.25, sub=2)]
        rods = [tube([add(a, (x, 0, 0)), add(lerp(a, b, 0.5), (x * 1.9, 0, 0)), add(b, (x * 0.8, 0, 0))], [r * w2, r * w2 * 0.74, r * w2], seg=8) for x, w2 in (((r * 0.75, 0.7), (-r * 0.75, 0.62)) if pair else ((0, 1.0),))]
        fig.add(kit.join(rods + ends, 'bone'), mat, bone, detail=0.7)
    for s, q in (('L', 1), ('R', -1)):
        if arms:
            long_bone(J['shoulder' + s], J['elbow' + s], 'arm' + s, 0.0115)
            long_bone(J['elbow' + s], J['hand' + s], 'fore' + s, 0.0105, True)
        if s in hands:
            hu.bone_hand(fig, J, s, mat, 0.024 * k)
        if legs:
            long_bone(J['hip' + s], J['knee' + s], 'leg' + s, 0.0145)
            long_bone(J['knee' + s], J['ankle' + s], 'shin' + s, 0.0125, True)
            fig.add(ball(add(J['knee' + s], (0, 0, 0.015 * k)), 0.014 * k, sq=(1, 1.1, 0.7), sub=2), mat, 'shin' + s, detail=0.2)
            a = J['ankle' + s]
            foot = [limb((a[0], 0.024 * k, a[2] - 0.022 * k), (a[0], 0.028 * k, a[2] + 0.018 * k), 0.017 * k, 0.0155 * k)]
            for i in range(4):
                x = (i - 1.5) * 0.0125 * k
                foot.append(tube([(a[0] + x * 0.5, 0.027 * k, a[2] + 0.018 * k), (a[0] + x, 0.02 * k, a[2] + 0.055 * k), (a[0] + x * 1.2, 0.008 * k, a[2] + (0.088 - 0.004 * abs(i - 1)) * k)], [0.0072 * k, 0.0062 * k, 0.0045 * k], seg=6))
            fig.add(kit.join(foot, 'foot'), mat, 'shin' + s, detail=0.6)


def skull_face(f, mat, glow=None, r=0.064, jaw=0.14):
    f.r, f.hb = r * f.k ** 0.75, 'head'
    f.P = hu.skull_head(f.fig, f.J, f.r, mat, socket_glow=glow, jaw_open=jaw)


def drift(f, low=0.24):
    """Bones and weights for a robe that ends in air (lower='none')."""
    J = f.J
    waist, hip = J['waist'][1], J['hip'][1]
    f.fig.bone('tail1', 'hips', (0, hip - 0.01, 0), (0, low, 0))
    f.fig.bone('tail2', 'tail1', (0, low, 0), (0, 0.1, 0))

    def w(p):
        if p[1] >= waist:
            return {'torso': 1}
        if p[1] >= hip:
            a = kit.smoothstep(hip, waist, p[1])
            return {'torso': a, 'hips': 1 - a}
        a, b = kit.smoothstep(hip, low, p[1]), kit.smoothstep(low + 0.02, 0.1, p[1])
        return {'hips': 1 - a, 'tail1': a * (1 - b), 'tail2': a * b}
    return w


def see_through(fig, n, color, top, alpha=0.5, glow=0.1):
    """Turns the last n parts into ghosts."""
    for p in fig.parts[-n:]:
        fig.ghosts.append(dict(obj=p['obj'], bone=p['bone'], weights=p['weights'], color=color, top=top, alpha=alpha, glow=glow, rough=0.2, detail=p['detail'], flat=False))
    del fig.parts[-n:]


def wisps(f, n, R, y0, y1, color, top, bone='tail2', seed=3, alpha=0.4, glow=0.15, r=0.02):
    rnd = random.Random(seed)
    for i in range(n):
        a = i / n * 6.283 + rnd.uniform(-0.2, 0.2)
        p = lambda t, R2, y: (math.sin(a + t) * R2, y, math.cos(a + t) * R2)
        q = rnd.uniform(0.85, 1.15)
        f.fig.ghost(tube([p(0, R * 0.6, y0), p(0.4, R * q, lerp((0, y0, 0), (0, y1, 0), 0.45)[1]), p(0.9, R * 1.25 * q, y1), p(1.4, R * 1.2 * q, y1 + 0.05)], [r * 0.5, r * 1.2, r * 0.8, 0.001], seg=8, samples=4), color, bone, top=top, alpha=alpha, glow=glow)


# ---------------------------------------------------------------- liches


@recipe('tarnished_monarch')
def tarnished_monarch():
    f = Folk('tarnished_monarch', 1.0, 0.36, '#b8a888', 'bone', pose='staff', broad=1.12, tall=1.2, tris=8300, flare='#c06aff', cape=(0.92, -0.11), motion=dict(cadence=1.2, heavy=0.4), **neck_up(1.0))
    bone = paint('#a8977a', 'bone', wash=1.0, edge=0.7)
    gold = paint('#9a7a3a', 'metal', rough=0.46, vary=0.16, wash=0.95)
    f.robe('#4a0f1a', trim=gold, under='#1c1216', open_front=0.6, cuff=0.08, hang=0.13, folds=10, flare=1.08, tabard='#2a1218', tab_trim='bronze', belt='#2a1218')
    f.cape('#2a0d14', long=1.0, trim=gold, w=1.08)
    f.mantle(gold, r=0.15, drop=0.07, points=9, jag=0.03, gap=0.4)
    f.mantle('#4a0f1a', r=0.115, drop=0.035, points=9, jag=0.02, gap=0.4, y=0.012, trim=gold)
    for s in 'LR':
        hu.bone_hand(f.fig, f.J, s, bone, 0.03)
    f.fig.add(limb(add(f.J['neck'], (0, -0.05, 0)), add(f.J['head'], (0, -0.02, -0.005)), 0.021, 0.018), bone, 'torso', detail=0.4)
    skull_face(f, bone, '#b84aff', 0.068)
    P, r = f.P, f.r
    f.fig.add(hu.circlet(P, r * 1.04, points=9, rise=0.55, y=0.46), gold, 'head', detail=1.2)
    for q in (-1, 1):  # great horns rise out of the crown
        f.fig.add(tube([P(q * 0.75, 0.5, 0.1), P(q * 1.45, 0.85, 0.05), P(q * 1.75, 1.7, 0.1), P(q * 1.35, 2.6, 0.25)], [r * 0.24, r * 0.24, r * 0.17, r * 0.01], seg=11), gold, 'head', detail=1.2)
        f.fig.add(kit.join([kit.aim(ring((0, 0, 0), r * (0.26 - 0.02 * i), r * 0.045, seg=14), kit.norm((q * (1 - 0.25 * i), 0.6 + 0.35 * i, 0)), P(q * (1.15 + 0.2 * i), 0.68 + 0.3 * i, 0.06)) for i in range(4)], 'rings'), paint('bronze', 'metal'), 'head', detail=0.4)
    f.fig.add(cut_gem(P(0, 0.72, 1.06), r * 0.24, rot=(HALF, 0, 0)), paint('#b84aff', 'glow', emit=1.6), 'head', detail=0.4)
    L = 1.02
    parts, top, at = magic.shaft(L, 0.0135, '#2c1c1e', 0.0, 4, f.grip_at(L))
    glow = paint('#b84aff', 'glow', emit=2.4)
    parts.append((tube([add(at(0.5 + 0.045 * i), (0.0135 * math.cos(i * 1.5), 0, 0.0135 * math.sin(i * 1.5))) for i in range(10)], 0.0032, seg=5), glow, 0.4))
    c = add(top, (0, 0.085, 0))
    parts += [(ring(c, 0.07, 0.0105, rot=(HALF, 0, 0), seg=34), gold, 1.0), (cut_gem(c, 0.034, depth=1.2), glow, 0.7), (kit.join([spike(add(c, (math.cos(a) * 0.07, math.sin(a) * 0.07, 0)), (math.cos(a), math.sin(a), 0), 0.055 if i % 2 == 0 else 0.032, 0.0105, 6) for i, a in enumerate([j / 8 * 6.283 for j in range(8)])], 'rays'), gold, 0.8), (limb(add(top, (0, -0.03, 0)), add(top, (0, 0.02, 0)), 0.019, 0.013), gold, 0.4)]
    f.staff(parts)
    f.done()


@recipe('ironhalo_lich')
def ironhalo_lich():
    f = Folk('ironhalo_lich', 0.98, 0.37, '#d8d4c4', 'bone', pose='claws', lower='none', broad=1.18, lift=0.09, tall=1.2, tris=8300, flare='#7affb0', cape=(0.96, -0.11), motion=dict(hover=0.04, attack='claw', cadence=1.1, heavy=0.2), armR=(-0.4, 0.75), foreR=(-1.05, 0.35), armL=(-0.4, 0.75), foreL=(-1.05, 0.35), hunch=0.02, **{n: v for n, v in neck_up(0.98).items()})
    w = drift(f, 0.28)
    black, iron = paint('#17161f', 'cloth', wash=0.9, edge=0.6), paint('#2c2b33', 'metal', rough=0.32, edge=0.95)
    bone = paint('#d8d4c4', 'bone', wash=1.0)
    f.robe(black, under='#0c0b12', open_front=0.4, tatter=1.0, hem=0.1, flare=0.85, folds=9, weights=w, sleeves=True, cuff=0.07, hang=0.15)
    hu.plate_torso(f.fig, f.J, paint('#1c1a26', 'gem', rough=0.12, edge=0.8), iron, w=1.06)
    for s, q in (('L', 1), ('R', -1)):
        f.pauldron(s, paint('#1c1a26', 'gem', rough=0.12, edge=0.8), iron, r=0.09, lames=2, spikes=3)
        hu.bone_hand(f.fig, f.J, s, bone, 0.03)
    f.fig.add(limb(add(f.J['neck'], (0, -0.05, 0)), add(f.J['head'], (0, -0.02, -0.005)), 0.02, 0.018), bone, 'torso', detail=0.4)
    skull_face(f, bone, '#5affa0', 0.07, 0.2)
    P, r = f.P, f.r
    f.fig.add(kit.join([tube([P(x0, y0, z0), P(x0 * 0.7 + 0.1, y0 - 0.25, z0 + 0.08), P(x0 * 0.9, y0 - 0.5, z0 + 0.1)], [0.001, r * 0.035, 0.001], seg=5) for x0, y0, z0 in ((0.35, 0.95, 0.5), (-0.5, 0.85, 0.45), (-0.1, 0.9, 0.62))], 'cracks'), paint('#0c0a0c', 'paint'), 'head', detail=0)
    halo = P(0, 0.35, -0.75)  # a black sun behind the skull
    f.fig.add(ring(halo, r * 1.75, r * 0.11, rot=(HALF, 0, 0), seg=48), iron, 'head', detail=1.0)
    f.fig.add(kit.join([spike(add(halo, (math.sin(a) * r * 1.7, math.cos(a) * r * 1.7, 0)), (math.sin(a), math.cos(a), 0), r * (1.35 if i % 2 == 0 else 0.7), r * 0.17, 6) for i, a in enumerate([j / 14 * 6.283 for j in range(14)]) if math.cos(a) > -0.75], 'spikes'), iron, 'head', detail=1.4)
    f.fig.add(kit.join([limb(add(halo, (math.sin(a) * r * 1.7, math.cos(a) * r * 1.7, 0)), P(math.sin(a) * 0.8, 0.2 + math.cos(a) * 0.7, -0.5), r * 0.07, r * 0.06, seg=6) for a in (0, 1.8, -1.8)], 'struts'), iron, 'head', detail=0.3)
    f.cape('#14131c', long=0.86, tatter=1.0, w=1.15, clasp=None)
    wisps(f, 8, 0.17, 0.27, 0.05, '#1c3a30', '#6affb0', alpha=0.35)
    f.done()


# ---------------------------------------------------------------- spirits and fiends in fine clothes


@recipe('tigerface_deceiver')
def tigerface_deceiver():
    f = Folk('tigerface_deceiver', 0.92, 0.34, '#d87a28', 'fur', pose='guard', broad=1.1, tall=1.05, flare='#ffb03a', armL=(-0.4, 0.55), foreL=(-1.35, 0.2), motion=dict(cadence=1.7), skin_kw=dict(grain=0.5, edge=0.4), **neck_up(0.92))
    f.claw = '#efe4c4'
    dark = paint('#1c1210', 'fur')
    f.hands('fist', 'claw', r=1.15, arm=0.95)
    f.robe('#a01c22', trim='gold', under='#d88a1a', open_front=0.75, cuff=0.08, hang=0.12, folds=9, belt='#d88a1a', sash='#ffd24a', tabard=None)
    gold = paint('gold', 'metal', rough=0.26)
    for s, q in (('L', 1), ('R', -1)):  # upswept golden shoulders
        sh = f.J['shoulder' + s]
        for i in range(3):
            L = 0.15 - 0.022 * i
            f.fig.add(sheet(lambda u, v: add(sh, (q * (-0.02 + v * L), 0.028 - 0.022 * i + 0.09 * v * v + 0.018 * (1 - (2 * u - 1) ** 2), (u - 0.5) * 0.125 * (1 - 0.75 * v * v))), 10, 10, 0.008), gold, 'arm' + s, detail=0.8)
    f.mantle('#d88a1a', r=0.105, drop=0.035, points=9, jag=0.014, trim='gold')
    f.muzzle(r=0.07, pitch=0.05, long=0.62, wide=0.66, tip=0.52, deep=0.9, ear='round', ear_size=0.8, brow=1.2, cheek=1.35, eye='#e8f03a', glow=1.8, slit=True, fang=0.42, teeth=3, nose='#5a2420', whiskers='#f4ecd8', gape=0.2, soft=0.6)
    P, r = f.P, f.r
    white = paint('#f4e8d0', 'fur', grain=0.6, edge=0.3)
    f.fig.add(kit.join([tube([P(q * (0.72 + 0.05 * i), -0.05 - 0.22 * i, 0.15), P(q * (1.12 + 0.03 * i), -0.25 - 0.3 * i, 0.0), P(q * (1.15 - 0.1 * i), -0.75 - 0.32 * i, 0.05)], [r * 0.17, r * 0.18, r * 0.01], seg=6) for q in (-1, 1) for i in range(4)] + [ball(P(q * 0.27, -0.18, 1.02), r * 0.27, sq=(1, 0.8, 0.7), sub=3) for q in (-1, 1)], 'cheeks'), white, 'head', detail=1.0)
    stripes = []
    for q in (-1, 1):
        for i in range(4):
            stripes.append(tube([P(q * (0.1 + 0.04 * i), 0.98 - 0.02 * i, 0.42 - 0.3 * i), P(q * 0.5, 0.88, 0.32 - 0.3 * i), P(q * 0.82, 0.58, 0.22 - 0.28 * i)], [0.001, r * 0.075, 0.001], seg=6))
        for i in range(3):
            stripes.append(tube([P(q * 0.93, 0.12 - 0.2 * i, 0.42), P(q * 0.95, 0.05 - 0.2 * i, 0.2), P(q * 0.98, 0.05 - 0.2 * i, 0.0)], [0.001, r * 0.07, 0.001], seg=6))
    f.fig.add(kit.join(stripes, 'stripes'), dark, 'head', detail=0.4)
    band = paint('#a01c22', 'cloth', edge=0.5)
    f.fig.add(kit.join([ring(P(0, 0.72 + 0.17 * i, -0.12), r * (0.98 - 0.13 * i), r * 0.2, rot=(0.12 - 0.05 * i, 0, 0.1 * (-1) ** i), sq=1.05, seg=34) for i in range(4)] + [ball(P(0, 1.25, -0.12), r * 0.55, sq=(1, 0.6, 1))], 'turban'), band, 'head', detail=1.2)
    f.fig.add(ring(P(0, 0.72, -0.1), r * 1.1, r * 0.075, rot=(0.12, 0, 0), sq=1.05, seg=36), gold, 'head', detail=0.6)
    f.fig.add(cut_gem(P(0, 0.95, 1.08), r * 0.24, rot=(HALF, 0, 0)), paint('#2ae08a', 'glow', emit=1.0), 'head', detail=0.4)
    f.fig.add(feather(P(0, 1.0, 1.0), (0, 1, -0.15), r * 1.5, r * 0.27, (0, 0, 1)), paint('#ffd24a', 'cloth', edge=0.6), 'head', detail=0.5)
    t = tail(f, [(0, 0.0, -0.07), (0.02, -0.12, -0.16), (0.07, -0.22, -0.22), (0.13, -0.18, -0.26), (0.14, -0.06, -0.27)], [0.02, 0.019, 0.017, 0.015, 0.008])
    f.fig.add(kit.join([ring(lerp(a, b, 0.5), 0.0205, 0.005, rot=(0.9, 0, 0), seg=12) for a, b in zip(t[1:], t[2:])], 'tailbands'), dark, 'tail2', detail=0.2)
    f.hold('R', weapons.sword(0.48, 0.06, curve=0.12, guard='disc', guard_w=0.075, pommel='ball', metal=paint('#e0b04a', 'metal', rough=0.2), fit=gold, wrap='#5a1218'), (0.45, 0, 0))
    f.done()


@recipe('hopping_scholar')
def hopping_scholar():
    f = Folk('hopping_scholar', 0.88, 0.31, '#9aa88a', pose='reach', broad=0.98, tall=0.98, flare='#ffe04a', armR=(-1.5, 0.12), foreR=(-1.52, 0.0), armL=(-1.5, 0.12), foreL=(-1.52, 0.0), motion=dict(cadence=1.5, stride=0.12, attack='claw', armSwing=0.0, lean=0.0))
    f.claw = '#0e0c10'
    f.hands('claw', 'claw', r=1.1)
    f.robe('#232a5e', trim='gold', under='#8a1a1a', cuff=0.075, hang=0.09, folds=6, flare=0.72, belt=None, collar=True, to=0.86)
    J, k, sw = f.J, f.k, f.sw
    gold, dark = paint('gold', 'metal', rough=0.32), paint('#14182e', 'cloth', edge=0.5)
    c = add(J['chest'], (0, -0.012, sw * 0.86))  # the badge of rank
    f.fig.add(sheet(lambda u, v: add(c, ((u - 0.5) * 0.12, (0.5 - v) * 0.12, -0.35 * ((u - 0.5) * 0.36) ** 2 + 0.006)), 8, 8, 0.008), dark, 'torso', detail=0.6)
    f.fig.add(kit.join([tube([add(c, (x * 0.055, y * 0.055, 0.013)) for x, y in ((-1, -1), (1, -1), (1, 1), (-1, 1), (-1, -1))], 0.0042, seg=6, samples=1), tube([add(c, (0.034 * math.sin(t * 1.9) * (1 - t * 0.09), -0.042 + 0.0125 * t, 0.014)) for t in range(8)], 0.0045, seg=6), ring(add(c, (0.026, 0.03, 0.013)), 0.011, 0.0028, rot=(HALF, 0, 0), seg=14)], 'badge'), gold, 'torso', detail=0.7)
    f.fig.add(kit.join([ball((math.sin(a) * sw * 0.72, J['neck'][1] - 0.03 - 0.05 * max(0, math.cos(a)), J['neck'][2] + 0.008 + math.cos(a) * sw * 0.68), 0.0105, sub=2) for a in [i / 22 * 6.283 for i in range(22)]], 'beads'), paint('#a83a1a', 'gem', rough=0.15), 'torso', detail=0.6)
    f.head(age=1.1, jaw=0.88, chin=0.95, nose=0.8, brow=1.1, cheek=1.6, ears='round', mouth=0.4, eyes='#f4ffd0', eye_glow=1.2, eye_r=0.85)
    P, r = f.P, f.r
    f.hair('#121014', 'tied', 1.7, cap=True)
    hat = lathe([(0, 1.65), (0.3, 1.5), (0.62, 1.05), (0.85, 0.72), (1.02, 0.62), (1.72, 0.42), (1.76, 0.36), (1.02, 0.5), (0.7, 0.55)], seg=40)
    kit.transform(hat, scale=r, at=P(0, 0.02, -0.08))
    f.fig.add(hat, dark, 'head', detail=1.2)
    f.fig.add(kit.join([ball(P(0, 1.75, -0.08), r * 0.2, sub=2), ring(P(0, 0.66, -0.08), r * 1.02, r * 0.07, seg=34)], 'knob'), gold, 'head', detail=0.5)
    paper = lambda u, v: P((u - 0.5) * 0.62, 0.62 - 1.75 * v, 1.42 + 0.14 * math.sin(v * 3.0) - 0.05 * v)
    f.fig.add(sheet(paper, 6, 16, r * 0.05), paint('#f0c83a', 'cloth', edge=0.3, wash=0.4), 'head', detail=0.7)
    red = paint('#b01818', 'paint')
    ink = lambda u, v: add(paper(u, v), (0, 0, r * 0.05))
    f.fig.add(kit.join([tube([ink(a, b), ink(c2, d)], r * 0.032, seg=5, samples=2) for a, b, c2, d in ((0.5, 0.1, 0.5, 0.9), (0.2, 0.2, 0.8, 0.2), (0.25, 0.38, 0.75, 0.34), (0.2, 0.5, 0.8, 0.56), (0.2, 0.5, 0.25, 0.72), (0.8, 0.56, 0.74, 0.78), (0.3, 0.88, 0.7, 0.84))], 'signs'), red, 'head', detail=0.3)
    f.done()


# ---------------------------------------------------------------- the walking dead


@recipe('rattling_bones')
def rattling_bones():
    f = Folk('rattling_bones', 0.82, 0.29, '#d8caa0', 'bone', pose='guard', broad=0.98, flare='#d8d0b0', motion=dict(cadence=1.9, twitch=0.6))
    bone = paint('#d8c898', 'bone', wash=1.0, edge=0.5)
    bones(f, bone)
    skull_face(f, bone, None)
    rust = paint('#7a6a5c', 'metal', rough=0.55, vary=0.2, wash=1.0)
    parts = weapons.sword(0.42, 0.044, guard='bar', guard_w=0.12, pommel='ball', metal=rust, fit=paint('#4a3a30', 'metal', rough=0.6), wrap='#3a2a1c')
    f.hold('R', parts, (0.45, 0, 0))
    f.done()


@recipe('shambling_serf')
def shambling_serf():
    f = Folk('shambling_serf', 0.82, 0.31, '#8a9272', pose='reach', broad=1.02, hunch=0.075, crouch=0.02, headY=0.7, neckY=0.65, flare='#b8d07a', skin_kw=dict(wash=1.0, edge=0.4, vary=0.2, rough=0.45), motion=dict(cadence=1.0, attack='claw', lean=0.12), armR=(-0.6, 0.4), foreR=(-1.1, 0.0), armL=(-1.05, 0.35), foreL=(-1.3, 0.1))
    f.claw = '#4a4030'

    def dress(o, tree):
        sores = [kit.aim(ball((0, 0, 0), f.rnd.uniform(0.01, 0.022), sq=(1, 0.2, 1.3), sub=2), n, p) for p, n in surface.spread(o, 0.075, f.rnd)]
        f.fig.add(kit.join(sores, 'rot'), paint('#5a3a34', 'skin', rough=0.3), 'root', detail=0)
        for i in range(5):
            for q in (-1, 1):
                pts = [h[0] for h in (surface.cast(tree, (q * f.sw * x, f.J['chest'][1] + 0.03 - 0.025 * i - 0.02 * x, 0.6), (0, 0, -1)) for x in (0.15, 0.4, 0.7)) if h]
                if len(pts) == 3:
                    f.fig.add(tube(pts, [0.004, 0.009, 0.004], seg=6), f.skin, 'torso', detail=0)
    f.body(arm=0.78, leg=0.8, belly=0.7, muscle=0.5, neck=0.85, hands=('claw', 'claw'), feet='bare', dress=dress)
    f.trousers('#4a3c2c')
    f.vest('#7a6a4a', 'cloth', long=0.3, w=1.03, collar=False, tatter=0.09)
    f.loincloth('#5a4a34', 'cloth', long=0.2, tatter=1.0, belt='#3a2c1c', w=1.06)
    bone = paint('#d8cda4', 'bone')
    n = f.J['neck']
    f.fig.add(kit.join([tube([(q * 0.012, n[1] - 0.028, n[2] + 0.05), (q * f.sw * 0.45, n[1] - 0.008, n[2] + 0.055), (q * f.sw * 0.86, n[1] - 0.004, n[2] + 0.012)], [0.0095, 0.008, 0.0095], seg=8) for q in (-1, 1)], 'collarbone'), bone, 'torso', detail=0.6)
    f.head(age=1.4, jaw=0.95, chin=0.9, nose=0.55, nose_w=1.1, brow=1.2, cheek=1.6, ears='round', mouth=1.2, eyes='#d8d8c0', eye_r=0.9)
    P, r = f.P, f.r
    f.fig.add(ball(P(0.02, -0.62, 0.8), r * 0.3, sq=(1.1, 0.75, 0.5)), paint('#2a1010', 'skin', rough=0.25), 'head', detail=0.4)
    f.hair('#3c3426', 'locks', 0.55, n=8, cap=False)
    f.done()


@recipe('barrowguard_wight')
def barrowguard_wight():
    f = Folk('barrowguard_wight', 0.9, 0.34, '#6a6058', 'leather', pose='guard', broad=1.12, hunch=0.025, tall=1.03, tris=8200, flare='#8ad0ff', cape=(0.82, -0.11), skin_kw=dict(wash=1.0, edge=0.6, vary=0.14), motion=dict(cadence=1.4, attack='overhead'))
    f.claw = '#2a2420'
    f.body(arm=0.66, leg=0.75, belly=0.6, chest=0.95, muscle=0.6, neck=0.8, hands=('fist', 'claw'), feet='none')
    f.trousers('#2e2c2c', 'mail')
    f.boots('#2c2420', high=0.7)
    rust = paint('#5a4a40', 'metal', rough=0.55, vary=0.2, edge=0.8)
    f.vest(paint('#3a3a3c', 'mail', edge=0.8, vary=0.2), long=0.5, w=1.08, tatter=0.08, collar=True)
    f.belt('#2a1e16', 'bronze', h=1.3)
    f.pauldron('R', rust, 'bronze', r=0.072, lames=2)
    f.cape('#2c3440', long=0.92, tatter=1.0, clasp='bronze')
    f.head(age=1.5, jaw=0.9, chin=1.0, nose=0.5, nose_w=0.9, brow=1.5, cheek=1.9, ears=None, mouth=1.0, eyes='#9ae0ff', eye_glow=3.2, eye_r=0.85, skull=(0.88, 1.0, 1.0))
    hu.visor_helm(f.fig, f.J, f.r, rust, paint('#7a5a34', 'metal', rough=0.5, vary=0.16), open_face=True, horns='#8a7a5a')
    f.hair('#8a8a80', 'locks', 1.1, n=9, cap=False)
    notch = weapons.sword(0.56, 0.062, guard='bar', guard_w=0.16, pommel='wheel', metal=paint('#8a8c8e', 'metal', rough=0.5, vary=0.18, wash=1.0), fit=rust)
    for y, z in ((0.24, 0.03), (0.35, -0.032), (0.46, 0.028)):  # bites out of the edge
        kit.cut(notch[0][0], kit.box((z, y, 0), (0.02, 0.022, 0.08), rot=(0, 0, 0.7)))
    f.hold('R', notch, (0.5, 0, 0))
    f.done()


@recipe('mistcloak_reaper')
def mistcloak_reaper():
    f = Folk('mistcloak_reaper', 0.96, 0.33, '#8a98a4', 'skin', pose='claws', lower='none', broad=1.0, lift=0.09, hunch=0.05, tall=1.12, flare='#7ad8ff', motion=dict(hover=0.05, attack='claw', cadence=1.2, heavy=0.0), armR=(-0.75, 0.55), foreR=(-1.4, 0.2), armL=(-0.45, 0.7), foreL=(-1.0, 0.3))
    f.claw = '#c8d8e4'
    w = drift(f, 0.3)
    f.hands('claw', 'claw', r=1.25, arm=0.6)
    core = paint('#1a1d24', 'cloth', wash=0.9, edge=0.5)
    f.robe(core, tatter=1.0, hem=0.16, flare=0.55, width=0.94, folds=8, weights=w, sleeves=False, detail=1.4)
    n = len(f.fig.parts)
    f.robe(core, tatter=1.0, hem=0.07, flare=0.95, width=1.06, folds=11, weights=w, cuff=0.075, hang=0.17, seed=8, detail=2.0)
    see_through(f.fig, len(f.fig.parts) - n, '#2a313c', '#5a6876', alpha=(0.15, 0.72), glow=0.06)
    f.r, f.hb = 0.07, 'head'
    f.P = hu.on_head(f.J, f.r)
    P, r = f.P, f.r
    f.fig.add(ball(P(0, 0, 0.05), r * 0.92), paint('#07080c', 'paint'), 'head', detail=0.5)
    f.hood(core, peak=0.75, open_=0.8, tatter=0.6, size=1.18, shoulders=0.75)
    ice = paint('#9ae8ff', 'glow', emit=4.0)
    f.fig.add(kit.join([ball(P(q * 0.34, 0.08, 0.92), r * 0.15, sq=(1.5, 0.7, 0.6), rot=(0, 0, q * 0.35), sub=2) for q in (-1, 1)], 'eyes'), ice, 'head', detail=0.6)
    f.mantle(core, r=0.12, drop=0.09, points=13, jag=0.05, gap=0.2)
    wisps(f, 9, 0.18, 0.28, 0.05, '#3a4450', '#8a9cac', alpha=0.3, glow=0.05, r=0.024)
    f.done()


@recipe('tealfume_horror')
def tealfume_horror():
    fig = Figure('tealfume_horror', height=0.84, base_r=0.36, tris=8000, motion=dict(plan='legless', hover=0.05, attack='claw', cadence=1.1, flare='#5affe0'))
    plinth(fig, 'monster')
    s = hu.stand(0.8, broad=1.35, hunch=0.13, headY=0.62, neckY=0.6, armR=(-0.75, 0.6), foreR=(-0.9, 0.2), armL=(-0.45, 0.75), foreL=(-0.7, 0.35), upper=0.2, fore=0.21)
    s['headZ'] = s.get('headZ', 0)
    J = hu.upper(fig, s)
    pts = [(0, 0.36, -0.02), (0.02, 0.24, -0.09), (-0.03, 0.14, -0.15), (0.05, 0.08, -0.24)]
    for i in range(3):
        fig.bone('tail%d' % (i + 1), 'tail%d' % i if i else 'hips', pts[i], pts[i + 1])
    fig.socket('itemL', J['handL'])
    low, top = '#0f8a80', '#a8fff0'
    g = fig.ghost_skin('ectoplasm', low, voxel=0.007, relax=4, top=top, alpha=(0.35, 0.75), glow=0.45, rough=0.25, weight_passes=10)
    sw, ch = J['shoulderL'][0], J['chest']
    g.add(ball(add(ch, (0, 0.02, 0)), sw * 1.02, sq=(1.1, 0.85, 0.95)), 'torso')
    g.add(ball(add(ch, (0, 0.09, -0.04)), sw * 0.72, sq=(1.1, 0.8, 0.9)), 'torso')
    g.add(limb(J['waist'], ch, sw * 0.62, sw * 0.85), 'torso')
    g.add(limb(J['hip'], J['waist'], sw * 0.5, sw * 0.62), 'hips')
    for i, (r0, r1) in enumerate(((0.075, 0.062), (0.062, 0.04), (0.04, 0.004))):
        g.add(limb(pts[i], pts[i + 1], r0, r1), 'tail%d' % (i + 1))
    at = add(J['head'], (0, 0.0, 0.05))
    r = 0.075
    P = heads.place(at, r, 0.15)
    fig.bone('jaw', 'head', P(0, -0.3, 0.2), P(0, -0.7, 1.4))
    g.add(ball(at, r, sq=(1, 0.95, 1.1)), 'head')
    g.add(limb(add(J['neck'], (0, -0.03, 0)), at, 0.06, 0.055), 'torso')
    g.add(tube([P(0, 0, 0.5), P(0, -0.1, 1.2), P(0, -0.2, 1.75)], [r * 0.68, r * 0.5, r * 0.28], seg=12), 'head')
    g.add(tube([P(0, -0.55, 0.3), P(0, -0.95, 0.9), P(0, -1.05, 1.45)], [r * 0.4, r * 0.32, r * 0.14], seg=10), 'jaw')
    for q, s2 in ((1, 'L'), (-1, 'R')):
        g.add(tube([P(q * 0.5, 0.7, 0), P(q * 0.95, 1.5, -0.5), P(q * 0.9, 2.1, -1.3)], [r * 0.3, r * 0.2, r * 0.02], seg=8), 'head')
        sh, el, ha = J['shoulder' + s2], J['elbow' + s2], J['hand' + s2]
        g.add(limb(sh, el, 0.055, 0.036), 'arm' + s2)
        g.add(limb(el, ha, 0.038, 0.03), 'fore' + s2)
        g.add(ball(ha, 0.036), 'item' + s2)
        d = kit.norm(kit.sub(ha, el))
        for t in (-0.7, 0, 0.7):
            g.add(tube([ha, add(ha, add(mul(d, 0.06), (t * 0.04, 0, 0.02))), add(ha, add(mul(d, 0.11), (t * 0.055, -0.03, 0.045)))], [0.018, 0.013, 0.002], seg=7), 'item' + s2)
        g.add(tube([el, add(el, (q * 0.05, 0.02, -0.05)), add(el, (q * 0.07, 0.09, -0.11))], [0.024, 0.014, 0.001], seg=7), 'fore' + s2)
    for i in range(5):  # its back smokes away
        a = add(ch, (0.04 * math.sin(i * 2.2), 0.1 - 0.055 * i, -0.09))
        g.add(tube([a, add(a, (0.03 * math.cos(i * 3), 0.06, -0.06)), add(a, (-0.02 * math.cos(i * 2), 0.09, -0.13)), add(a, (0.02, 0.15, -0.17))], [0.045, 0.028, 0.016, 0.001], seg=8), 'torso')
    core = ball(add(ch, (0, -0.02, -0.02)), 0.045, sub=4)
    kit.noise_displace(core, 0.018, 0.05, seed=4)
    glow = paint('#d8fff8', 'glow', emit=2.6)
    fig.add(core, paint('#3af0d8', 'glow', emit=1.6), 'torso', detail=0.8)
    fig.add(kit.join([ball(P(q * 0.5, 0.25, 0.85), r * 0.24, sq=(1.2, 0.7, 0.6), rot=(0, 0, q * 0.4), sub=2) for q in (-1, 1)], 'eyes'), glow, 'head', detail=0.7)
    fig.add(kit.join([spike(P(x, -0.3, z), (0, -1, 0.1), r * 0.3, r * 0.07, 5) for x, z in ((-0.38, 1.35), (0.38, 1.35), (-0.2, 1.68), (0.2, 1.68), (-0.45, 1.0), (0.45, 1.0))], 'fangs'), glow, 'head', detail=0.6)

    class F:
        pass
    f = F()
    f.fig = fig
    wisps(f, 8, 0.2, 0.2, 0.05, low, top, bone='tail2', alpha=0.4, glow=0.45, r=0.022)
    fig.finish()


@recipe('ice_effigy')
def ice_effigy():
    f = Folk('ice_effigy', 0.86, 0.34, '#a8dcf0', 'gem', pose='claws', broad=1.3, hunch=0.08, crouch=0.03, headY=0.72, neckY=0.68, tall=0.94, flare='#9af0ff', motion=dict(cadence=1.1, heavy=0.4, attack='slam', twitch=0.3))
    fig, J, k, sw, rnd = f.fig, f.J, f.k, f.sw, f.rnd
    core, frost, snow = paint('#5ac8f0', 'glow', emit=0.9), paint('#bfe8f6', 'gem', rough=0.12, edge=0.8, emit=0.08), paint('#f4faff', 'cloth', edge=0.2, wash=0.3)

    def shard(a, b, r0, r1, n=9):
        """A rough block of ice round a bone."""
        d = kit.norm(kit.sub(b, a))
        u = kit.norm(kit.F(kit.V(d).cross(kit.V((0.3, 0.2, 0.93)))))
        v = kit.F(kit.V(d).cross(kit.V(u)))
        pts = []
        for t, r in ((-0.06, r0 * 0.6), (0.12, r0), (0.6, (r0 + r1) / 2 * 1.08), (0.95, r1), (1.08, r1 * 0.55)):
            for i in range(n):
                q = (i + rnd.uniform(-0.25, 0.25)) / n * 6.283
                s = r * rnd.uniform(0.84, 1.14)
                pts.append(add(lerp(a, b, t), add(mul(u, math.cos(q) * s), mul(v, math.sin(q) * s))))
        return hull(pts, 'ice')
    G = lambda o, bone, d=1.0: fig.ghost(o, '#3a9ac8', bone, top='#e8fbff', alpha=0.62, glow=0.14, rough=0.05, detail=d, flat=True)
    G(shard(J['waist'], add(J['chest'], (0, 0.075, 0)), sw * 0.72, sw * 0.98, 12), 'torso', 1.6)
    G(shard(add(J['hip'], (0, -0.04, 0)), J['waist'], sw * 0.72, sw * 0.66, 10), 'hips')
    fig.add(kit.join([limb(J['hip'], J['chest'], 0.034, 0.05)] + [limb(J['shoulderL'], J['shoulderR'], 0.028, 0.028)], 'core'), core, 'torso', detail=0.6)
    for s, q in (('L', 1), ('R', -1)):
        sh, el, ha, hp, kn, an = (J[n + s] for n in ('shoulder', 'elbow', 'hand', 'hip', 'knee', 'ankle'))
        for a, b, bone, r0, r1 in ((sh, el, 'arm' + s, 0.06, 0.046), (el, ha, 'fore' + s, 0.046, 0.056), (hp, kn, 'leg' + s, 0.072, 0.055), (kn, an, 'shin' + s, 0.056, 0.05)):
            G(shard(a, b, r0 * k, r1 * k), bone, 0.9)
            fig.add(limb(a, b, 0.017, 0.014, seg=8), core, bone, detail=0.3)
        G(hull([(an[0] + x * 0.05 * rnd.uniform(0.85, 1.1), y, an[2] + 0.03 + z * 0.075 * rnd.uniform(0.85, 1.1)) for x in (-1, 0, 1) for z in (-1, 0, 1) for y in (0.004, 0.05 if z < 1 else 0.025)]), 'shin' + s, 0.5)
        d = kit.norm(kit.sub(ha, el))
        G(shard(add(ha, mul(d, -0.02)), add(ha, mul(d, 0.05)), 0.046, 0.04, 7), 'item' + s, 0.6)
        fig.add(kit.join([crystal(add(ha, add(mul(d, 0.03), (0, 0, z * 0.026))), add(d, (-q * 0.25, -0.1, z * 0.35)), 0.115 - 0.015 * abs(z), 0.0135) for z in (-1, 0, 1)], 'claws'), frost, 'item' + s, detail=0.8)
        fig.add(kit.join([crystal(add(sh, (q * 0.02 + q * 0.02 * i, 0.03 - 0.008 * i, -0.03 + 0.03 * i)), (q * (0.35 + 0.35 * i), 1, -0.35 + 0.2 * i), 0.12 - 0.022 * i, 0.021) for i in range(3)], 'spurs'), frost, 'arm' + s, detail=0.9)
        fig.add(kit.join([ball(add(sh, (q * x, 0.05, z)), rr, sq=(1.2, 0.5, 1.15), sub=3) for x, z, rr in ((-0.015, 0.0, 0.042), (0.02, 0.03, 0.03), (0.015, -0.035, 0.032))], 'snow'), snow, 'arm' + s, detail=0.7)
        fig.add(crystal(el, (q * 0.4, 0.1, -1), 0.085, 0.017), frost, 'fore' + s, detail=0.3)
    at, r = add(J['head'], (0, 0.01, 0.03)), 0.076
    P = hu.on_head(dict(head=at), r)
    G(hull([P(*mul(kit.norm((rnd.gauss(0, 1), rnd.gauss(0, 1), rnd.gauss(0, 1))), rnd.uniform(1.0, 1.15))) for _ in range(34)] + [P(x, -0.6, 1.3) for x in (-0.4, 0.4)]), 'head', 1.0)
    fig.add(ball(at, r * 0.5, sub=3), core, 'head', detail=0.4)
    fig.add(kit.join([ball(P(q * 0.4, 0.2, 1.02), r * 0.17, sq=(1.3, 0.65, 0.6), rot=(0, 0, q * 0.3), sub=2) for q in (-1, 1)], 'eyes'), paint('#e8ffff', 'glow', emit=3.0), 'head', detail=0.5)
    fig.add(kit.join([spike(P(x, -0.35 if i % 2 else -0.75, 1.22), (0, -1 if i % 2 else 1, 0), r * 0.28, r * 0.07, 5) for i, x in enumerate((-0.36, -0.24, -0.12, 0, 0.12, 0.24, 0.36))] + [crystal(P(x, 0.8, z), (x * 0.6, 1, z - 0.35), r * L, r * 0.2) for x, z, L in ((0, 0.2, 1.1), (0.4, -0.1, 0.9), (-0.42, -0.05, 0.95), (0.1, -0.5, 0.8))], 'jag'), frost, 'head', detail=0.9)
    fig.add(ball(P(0, 0.98, -0.25), r * 0.55, sq=(1.2, 0.35, 1.1), sub=3), snow, 'head', detail=0.4)
    f.done()


@recipe('graveclaw_ghoul')
def graveclaw_ghoul():
    f = Folk('graveclaw_ghoul', 0.78, 0.34, '#9a96a0', pose='claws', broad=1.02, hunch=0.12, crouch=0.06, stance=0.05, headY=0.6, neckY=0.58, tall=0.8, upper=0.185, fore=0.195, flare='#d8e08a', skin_kw=dict(wash=1.0, edge=0.45, vary=0.2, rough=0.45), motion=dict(cadence=2.2, attack='claw', twitch=0.8))
    f.claw = '#c8b04a'

    def dress(o, tree):
        J, sw = f.J, f.sw
        bruise = [kit.aim(ball((0, 0, 0), f.rnd.uniform(0.012, 0.03), sq=(1, 0.14, 1.2), sub=2), n, p) for p, n in surface.spread(o, 0.07, f.rnd)]
        f.fig.add(kit.join(bruise, 'bruises'), paint('#5a4a64', 'skin', rough=0.4), 'root', detail=0)
        spine = [surface.cast(tree, (0, J['hip'][1] + 0.03 + 0.028 * i, -0.8), (0, 0, 1)) for i in range(9)]
        f.fig.add(kit.join([spike(add(p[0], (0, 0, 0.004)), (0, 0.3, -1), 0.034, 0.012, 6) for p in spine if p], 'spine'), f.skin, 'torso', detail=0.6)
        for i in range(5):
            for q in (-1, 1):
                pts = [h[0] for h in (surface.cast(tree, (q * 0.8, J['chest'][1] + 0.03 - 0.026 * i, J['chest'][2] + z), (-q, 0, 0)) for z in (-0.05, 0.0, 0.045)) if h and abs(h[0][0]) < sw * 0.98]
                if len(pts) == 3:
                    f.fig.add(tube(pts, [0.003, 0.0085, 0.003], seg=6), f.skin, 'torso', detail=0)
    f.body(arm=0.72, leg=0.78, belly=0.5, chest=0.95, muscle=1.1, neck=0.9, hands=('claw', 'claw'), feet='claw', hand=1.7, dress=dress)
    f.loincloth('#5a4a38', 'cloth', long=0.16, tatter=1.0, belt='#3a2c20')
    f.muzzle(r=0.066, pitch=0.12, long=0.72, wide=0.66, tip=0.5, deep=0.85, ear='bat', ear_size=0.8, brow=1.5, cheek=1.1, eye='#e8f06a', glow=2.4, fang=0.42, teeth=6, gape=0.45, nose=None, nostrils=True, tooth='#d8c87a')
    f.done()


@recipe('mossbruise_glutton')
def mossbruise_glutton():
    f = Folk('mossbruise_glutton', 0.96, 0.42, '#a0b07a', pose='claws', broad=1.6, legs=0.82, hunch=0.08, stance=0.05, headY=0.79, neckY=0.78, tall=0.99, tris=8200, upper=0.19, fore=0.195, flare='#c8e06a', skin_kw=dict(wash=0.95, edge=0.35, vary=0.2, rough=0.35), motion=dict(attack='slam', heavy=0.6))
    f.claw = '#5a4a24'

    def dress(o, tree):
        kit.noise_displace(o, 0.008, 0.07, seed=5)
        rnd = f.rnd
        blot = [kit.aim(ball((0, 0, 0), rnd.uniform(0.018, 0.045), sq=(1, 0.12, 1.2), sub=2), n, p) for p, n in surface.spread(o, 0.08, rnd)]
        f.fig.add(kit.join(blot[::2], 'moss'), paint('#4a6030', 'fur', edge=0.4), 'root', detail=0)
        f.fig.add(kit.join(blot[1::2], 'bruise'), paint('#6a5a5e', 'skin', rough=0.35), 'root', detail=0)
        cord, y0 = paint('#2a2018', 'leather'), f.J['waist'][1]
        lines, ties = [], []
        for x0, y, x1, y1 in ((-0.12, 0.08, 0.02, -0.05), (0.13, 0.12, 0.05, 0.0), (-0.02, 0.18, 0.1, 0.2), (0.02, -0.02, 0.12, -0.08)):  # stitched seams
            hits = [surface.cast(tree, (x0 + (x1 - x0) * t / 6, y0 + y + (y1 - y) * t / 6, 0.7), (0, 0, -1)) for t in range(7)]
            hits = [h for h in hits if h]
            lines.append([h[0] for h in hits])
            for h in hits[1:-1]:
                d = kit.norm((-(y1 - y), x1 - x0, 0))
                ties.append(tube([add(h[0], mul(d, -0.014)), add(h[0], mul(h[1], 0.005)), add(h[0], mul(d, 0.014))], 0.0032, seg=5))
        f.fig.add(kit.join([tube(p, 0.0045, seg=5) for p in lines] + ties, 'stitches'), cord, 'torso', detail=0.3)
    f.body(arm=1.35, leg=1.3, belly=1.25, gut=0.9, muscle=0.6, neck=1.7, hands=('claw', 'claw'), feet='claw', hand=1.15, dress=dress)
    f.loincloth('#5a4a34', 'cloth', long=0.18, tatter=1.0, belt='#3a2c1c', w=1.15, y=-0.03)
    f.head(r=0.092, age=1.0, jaw=1.6, chin=0.9, nose=0.5, nose_w=1.6, brow=1.5, cheek=1.3, ears='round', mouth=0.1, eyes='#e8f0a0', eye_glow=1.0, eye_r=0.7)
    grin(f, '#c8a83a', w=0.72, n=13, y=-0.42)
    f.done()


@recipe('tarnished_swordsman')
def tarnished_swordsman():
    f = Folk('tarnished_swordsman', 0.88, 0.33, '#cfc3a0', 'bone', pose='guard', broad=1.1, tall=0.98, tris=8300, flare='#b8d0e0', motion=dict(cadence=1.7))
    bone = paint('#cfc09a', 'bone', wash=1.0)
    bones(f, bone, ribs=False, thick=1.15)
    m, mail = paint('#7a7a78', 'metal', rough=0.5, vary=0.18, wash=1.0), paint('#5a5a5c', 'mail', edge=0.8, vary=0.15)
    f.vest(mail, long=0.55, w=1.04, tatter=0.08, collar=True)
    f.belt('#3a2818', 'iron', h=1.2)
    for s in 'LR':
        f.pauldron(s, m, 'iron', r=0.072, lames=3)
        f.fig.add(kit.join([limb(lerp(f.J['ankle' + s], f.J['knee' + s], 0.12), lerp(f.J['ankle' + s], f.J['knee' + s], 0.9), 0.027, 0.036)], 'greave'), m, 'shin' + s, detail=0.7)
    skull_face(f, bone, '#9ad0ff', 0.063)
    hu.visor_helm(f.fig, f.J, f.r, m, paint('#4a4a4c', 'metal', rough=0.5), open_face=True)
    f.hold('R', weapons.sword(0.54, 0.052, guard='flared', guard_w=0.16, pommel='wheel', metal=paint('#8a8a86', 'metal', rough=0.5, vary=0.2, wash=1.0), fit=m), (0.5, 0, 0))
    f.hold('L', weapons.kite(0.46, 0.29, face='#4a3a34', charge='#8a8a86', rim=m, boss=m, device='cross'), (0, 0.4, 0), at=(0.03, 0, 0.05))
    f.done()


# ---------------------------------------------------------------- vampires


def vampire(name, size=0.92, pose='staff', **kw):
    kw = {**neck_up(size), 'cape': (size * 0.9, -0.09), **kw}
    return Folk(name, size, kw.pop('base', 0.33), '#e4dcd8', pose=pose, broad=kw.pop('broad', 0.98), legs=1.05, flare='#ff3a4a', skin_kw=dict(wash=0.55, edge=0.2, rough=0.4), motion={**dict(cadence=1.7, stride=0.38), **kw.pop('motion', {})}, **kw)


def vampire_face(f, eyes='#ff2a2a', **o):
    f.head(**{**dict(age=0.5, jaw=0.9, chin=1.1, nose=1.1, nose_w=0.75, brow=1.35, cheek=1.35, ears='point', ear=0.55, mouth=0.4, eyes=eyes, eye_glow=2.4, eye_r=0.8, brows='#17131a', skull=(0.9, 1.02, 0.98)), **o})
    f.fig.add(kit.join([spike(f.P(q * 0.17, -0.5, 0.97), (0, -1, 0.05), f.r * 0.24, f.r * 0.055, 6) for q in (-1, 1)], 'fangs'), paint('#fbf6ea', 'bone', edge=0.1, wash=0.2), 'head', detail=0.5)


def slick(f, color='#141118', long=0.75):
    """Hair combed back from a widow's peak."""
    P, r = f.P, f.r
    out = [ball(P(0, 0.34, -0.2), r * 1.02, sq=(0.98, 0.9, 1.0)), tube([P(0, 0.56, 0.96), P(0, 0.95, 0.6), P(0, 1.05, 0)], [r * 0.05, r * 0.3, r * 0.4], seg=8)]
    for i in range(9):
        x = (i - 4) / 4
        out.append(tube([P(x * 0.55, 0.85 - 0.25 * x * x, 0.55 - 0.35 * abs(x)), P(x * 0.9, 0.85 - 0.45 * abs(x), -0.3), P(x * 0.85, 0.05, -1.05), P(x * 0.55, -0.4 - long, -1.0)], [r * 0.1, r * 0.17, r * 0.2, r * 0.02], seg=7))
    f.fig.add(kit.fuse(out, 0.0032, 1), paint(color, 'fur', grain=0.7, edge=0.6, rough=0.25), 'head', detail=1.4)


@recipe('velvet_bloodcount')
def velvet_bloodcount():
    f = vampire('velvet_bloodcount', pose='guard', armR=(-0.15, 0.45), foreR=(-0.75, -0.25), armL=(-0.45, 0.5), foreL=(-1.45, 0.1), tall=1.02, motion=dict(attack='claw', cast='hands'))
    f.claw = '#e8dcd0'
    f.body(arm=0.85, leg=0.86, belly=0.74, hands=('open', 'claw'), feet='none')
    f.trousers('#1f1c22')
    f.boots('#15121a', high=0.85)
    red, char, silver = paint('#6a0f1c', 'cloth', edge=0.6, wash=0.95), paint('#26232a', 'cloth', edge=0.5), paint('silver', 'metal', rough=0.24)
    f.vest(char, 'cloth', long=0.12, w=0.99, collar=False)
    f.vest(red, 'cloth', long=0.46, w=1.07, collar=True, trim='silver')
    J, sw = f.J, f.sw
    for s in 'LR':
        a, b, c = J['shoulder' + s], J['elbow' + s], J['hand' + s]
        f.fig.add(limb(add(a, (0, 0.006, 0)), b, f.arm_r * 1.72, f.arm_r * 1.12), red, 'arm' + s, detail=0.8)
        f.fig.add(limb(b, lerp(b, c, 0.8), f.arm_r * 1.14, f.arm_r * 1.05), red, 'fore' + s, detail=0.8)
        f.fig.add(kit.aim(lathe([(f.arm_r * 1.05, -0.03), (f.arm_r * 1.5, 0.022), (f.arm_r * 1.4, 0.024), (f.arm_r * 0.9, -0.02)], seg=24), kit.norm(kit.sub(b, c)), lerp(b, c, 0.76)), char, 'fore' + s, detail=0.5)
        f.fig.add(kit.fuse([ball(add(c, (0, 0.012, 0)), 0.024, sq=(1, 0.6, 1))], 0.004, 1), paint('#ece6e0', 'cloth'), 'fore' + s, detail=0.2)
    n = J['neck']  # a white jabot with a ruby
    f.fig.add(sheet(lambda u, v: ((u - 0.5) * (0.035 + 0.05 * v), n[1] - 0.018 - 0.1 * v, J['chest'][2] + sw * (0.86 + 0.2 * v) + 0.009 * math.sin(u * 16) * (0.4 + v)), 20, 8, 0.006), paint('#ece6e0', 'cloth', edge=0.3), 'torso', detail=0.8)
    f.fig.add(ball((0, n[1] - 0.022, J['chest'][2] + sw * 0.94), 0.0125, sub=2), paint('#e01a2a', 'gem', rough=0.05, emit=0.6), 'torso', detail=0.4)
    f.belt('#15121a', 'silver')
    high_collar(f, '#6a0f1c', high=0.125, wide=0.085, span=4.0, points=2)
    f.cape('#17131a', long=1.02, w=1.12, clasp='silver')
    vampire_face(f)
    slick(f)
    f.done()


@recipe('batcrest_knight')
def batcrest_knight():
    f = vampire('batcrest_knight', 0.96, 'guard', broad=1.22, base=0.36, tall=1.12, tris=8300, motion=dict(attack='slash', heavy=0.35))
    f.body(arm=1.0, leg=0.98, hands=('fist', 'fist'), feet='none')
    f.trousers('#17151a', 'mail')
    m, red = paint('#26242a', 'metal', rough=0.28, edge=0.95), paint('#a01420', 'metal', rough=0.3)
    f.plate(m, red, w=1.03, shoulders=0.09)
    J, sw = f.J, f.sw
    c = J['chest']
    f.fig.add(kit.join([tube([(x * sw * 0.18, c[1] + 0.065 - 0.012 * abs(x), c[2] + sw * (0.86 - 0.035 * x * x)), (x * sw * 0.22, c[1] - 0.02, c[2] + sw * (0.93 - 0.05 * x * x)), (x * sw * 0.08, c[1] - 0.1, c[2] + sw * 0.76)], [0.002, 0.0062, 0.002], seg=6) for x in (-3, -2, -1, 1, 2, 3)], 'flutes'), m, 'torso', detail=0.7)

    def batwing(root, q, size, bone, up=0.8):
        """A little wing of iron, its edge cut in scallops."""
        fn = lambda u, v: add(root, (q * size * (0.1 + v * (0.95 - 0.35 * u)), size * (up * v * (1.05 - 0.75 * u) - 0.5 * u * v - 0.1 * v * abs(math.sin(u * math.pi * 3))), -size * 0.3 * v))
        f.fig.add(sheet(fn, 18, 6, 0.007), m, bone, detail=0.7)
        f.fig.add(kit.join([tube([fn(u, 0.02), fn(u, 0.55), fn(u, 1.04)], [0.008, 0.0065, 0.001], seg=6) for u in (0, 0.333, 0.667, 1)], 'ribs'), red, bone, detail=0.6)
    for s, q in (('L', 1), ('R', -1)):
        batwing(add(J['shoulder' + s], (q * 0.01, 0.045, -0.01)), q, 0.17, 'arm' + s, 0.95)
    f.cape('#8a0f1a', long=1.02, w=1.08)
    f.loincloth('#8a0f1a', 'cloth', long=0.27, tatter=0.0, belt='#15121a')
    vampire_face(f)
    hu.visor_helm(f.fig, J, f.r, m, red, open_face=True)
    for q in (-1, 1):
        batwing(f.P(q * 0.85, 0.5, -0.05), q, 0.13, 'head', 1.35)
    f.hold('R', weapons.sword(0.62, 0.06, guard='bar', guard_w=0.17, pommel='ball', metal=paint('#3a3842', 'metal', rough=0.2, edge=0.95), fit=red, wrap='#5a0f16'), (0.5, 0, 0))
    f.done()


@recipe('rubywand_sorcerer')
def rubywand_sorcerer():
    f = vampire('rubywand_sorcerer', 1.0, 'staff', broad=0.92, tall=1.12, armR=(-0.75, 0.5), foreR=(-1.7, 0.1), motion=dict(cadence=1.5, attack='thrust'))
    f.claw = '#2a1218'
    f.hands('fist', 'claw', arm=0.7)
    silver = paint('silver', 'metal', rough=0.24)
    f.robe('#1a1620', trim='silver', under='#5a0f24', open_front=0.65, cuff=0.09, hang=0.16, folds=9, flare=1.0, belt='#5a0f24', sash='#ff2a3a')
    f.mantle('#5a0f24', r=0.13, drop=0.06, points=7, jag=0.03, trim='silver', gap=0.4)
    fn = high_collar(f, '#5a0f24', high=0.16, wide=0.1, span=4.2, trim='silver', points=3)
    f.fig.add(kit.join([tube([fn(u, 0.05), fn(u, 0.95)], [0.0042, 0.0035], seg=5) for u in (0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8)], 'stays'), silver, 'torso', detail=0.3)
    c = (0, f.J['chest'][1] + 0.045, f.J['chest'][2] + f.sw * 0.92)
    f.fig.add(ring(c, 0.023, 0.006, rot=(HALF, 0, 0), seg=24), silver, 'torso', detail=0.5)
    f.fig.add(cut_gem(c, 0.022, rot=(HALF, 0, 0)), paint('#ff1a2a', 'glow', emit=1.2), 'torso', detail=0.5)
    vampire_face(f, age=0.9, cheek=1.6, jaw=0.82)
    slick(f, '#3a3440', 2.2)
    f.fig.add(tube([f.P(0, -0.85, 0.95), f.P(0.02, -1.25, 1.05), f.P(0, -1.65, 0.95)], [f.r * 0.13, f.r * 0.1, f.r * 0.01], seg=7), paint('#3a3440', 'fur', grain=0.7), 'head', detail=0.4)
    path = [(0, -0.05, 0), (0.004, 0.05, 0.004), (-0.007, 0.13, -0.004), (0.006, 0.21, 0.005), (0, 0.27, 0)]
    parts = [(tube(path, [0.0125, 0.0115, 0.0105, 0.009, 0.0085], seg=10, samples=5), silver, 1.2), (cut_gem((0, 0.3, 0), 0.026, depth=1.4), paint('#ff1a2a', 'glow', emit=2.4), 0.8), (kit.join([tube([(0, 0.255, 0), (math.cos(a) * 0.03, 0.285, math.sin(a) * 0.03), (math.cos(a) * 0.02, 0.33, math.sin(a) * 0.02)], [0.007, 0.0055, 0.001], seg=6) for a in (0.2, 1.77, 3.34, 4.9)], 'claws'), silver, 0.7), (ball((0, -0.055, 0), 0.017, sub=2), silver, 0.3)]
    f.hold('R', parts, (0.3, 0, -0.1))
    f.done()


# ---------------------------------------------------------------- the tomb


LINEN = '#c4ae82'


def mummy(name, size=0.84, linen=LINEN, pose='guard', tight=1.0, loose=5, arm=0.9, leg=0.92, hands=('fist', 'open'), dark=None, **kw):
    f = Folk(name, size, kw.pop('base', 0.31), paint(dark or '#a08a62', 'cloth', wash=1.0, edge=0.4, dirt=0.3), pose=pose, flare=kw.pop('flare', '#ffc05a'), motion={**dict(cadence=1.1, lean=0.06), **kw.pop('motion', {})}, **kw)
    f.linen = paint(linen, 'cloth', wash=1.0, edge=0.7, grain=0.5, vary=0.1, dirt=0.2)
    f.body(arm=arm, leg=leg, belly=0.78, muscle=0.3, neck=1.0, hands=hands, feet='bare')
    f.wrap_kw = dict(tight=tight, loose=loose)
    return f


def mummy_head(f, eyes='#ffb03a', glow=2.4, wrapped=True, r=0.066):
    """A bound head: a slot in the linen where the eyes burn."""
    f.r, f.hb = r * f.k ** 0.75, 'head'
    f.P = hu.on_head(f.J, f.r)
    P, r = f.P, f.r
    f.fig.add(kit.fuse([ball(P(0, 0.06, 0), r, sq=(0.92, 1.08, 1.02)), ball(P(0, -0.55, 0.42), r * 0.55, sq=(0.95, 0.8, 0.9)), ball(P(0, -0.08, 0.95), r * 0.17), limb(add(f.J['neck'], (0, -0.03, 0)), P(0, -0.3, -0.05), 0.034 * f.k, 0.034 * f.k)], 0.0036, 1), f.linen, 'head', detail=1.0)
    f.fig.add(tube([P(-0.72, 0.1, 0.66), P(-0.35, 0.09, 0.95), P(0, 0.08, 1.03), P(0.35, 0.09, 0.95), P(0.72, 0.1, 0.66)], [r * 0.05, r * 0.17, r * 0.14, r * 0.17, r * 0.05], seg=8), paint('#1c120a', 'paint'), 'head', detail=0.4)
    f.fig.add(kit.join([ball(P(q * 0.36, 0.1, 1.06), r * 0.1, sq=(1.3, 0.75, 0.6), sub=2) for q in (-1, 1)], 'eyes'), paint(eyes, 'glow', emit=glow), 'head', detail=0.4)
    wrap(f, f.linen, head=wrapped, **f.wrap_kw)


GOLD = dict(rough=0.26)


@recipe('linen_walker')
def linen_walker():
    f = mummy('linen_walker', pose='reach', hands=('open', 'open'), loose=9, tight=1.1, hunch=0.03, armR=(-0.7, 0.4), foreR=(-1.0, 0.1), motion=dict(attack='slam', cadence=0.95))
    mummy_head(f, '#ff9a2a', 2.0)
    f.done()


@recipe('ankh_embalmer')
def ankh_embalmer():
    f = mummy('ankh_embalmer', 0.88, '#b8a884', 'staff', arm=0.72, leg=0.75, loose=6, tall=1.12, broad=0.92, flare='#5af0d8', motion=dict(attack='thrust'))
    mummy_head(f, '#5af0d8', 2.0)
    bronze = paint('#a8702e', 'metal', rough=0.36, edge=0.8)
    collar(f, [('#2a8a80', 'gem'), ('#c89a4a', 'metal'), ('#4ab0a0', 'gem'), ('#8a4a2a', 'gem')], r=0.12, drop=0.095)
    P, r = f.P, f.r
    f.fig.add(ring(P(0, 0.52, 0), r * 1.08, r * 0.09, sq=1.05, seg=34, flat=1.6), bronze, 'head', detail=0.6)
    d = P(0, 1.95, 0.1)  # the sun between two horns
    f.fig.add(kit.aim(lathe([(0, 0.016), (r * 0.8, 0.013), (r * 0.95, 0.0), (r * 0.8, -0.013), (0, -0.016)], seg=36), (0, 0, 1), d), paint('#e0902a', 'metal', rough=0.24, edge=0.6), 'head', detail=0.9)
    f.fig.add(kit.join([tube([P(q * 0.25, 0.62, 0.1), P(q * 0.95, 1.05, 0.1), P(q * 1.3, 1.85, 0.1), P(q * 1.0, 2.75, 0.1)], [r * 0.14, r * 0.17, r * 0.13, r * 0.02], seg=9) for q in (-1, 1)], 'horns'), bronze, 'head', detail=0.9)
    sash, h, sw = paint('#b8842e', 'cloth', edge=0.6, dirt=0.3), f.J['hip'], f.sw
    f.fig.add(sheet(lambda u, v: (lambda t: (math.cos(t) * sw * 0.92, h[1] + 0.09 + 0.17 * math.cos(t) + (v - 0.5) * 0.045 + (0.02 if math.sin(t) < 0 else 0), f.J['chest'][2] * 0.6 + math.sin(t) * sw * 0.93))(u * 6.283), 44, 4, 0.007), sash, 'torso', detail=0.9)
    f.loincloth(sash, 'cloth', long=0.26, tatter=0.8, belt=None)
    f.belt('#5a3a1c', 'bronze')
    L = 0.9
    parts = hafted.polearm(lambda y, fit: [], L, 0.0115, '#5a3a20', fit=bronze, collars=(0.8, 0.95), grip_at=f.grip_at(L))
    y = L * (1 - f.grip_at(L))
    parts += [(tube([(0, y, 0), (0, y + 0.065, 0)], [0.015, 0.0125], seg=10), bronze, 0.5), (tube([(-0.06, y + 0.055, 0), (0, y + 0.06, 0), (0.06, y + 0.055, 0)], [0.017, 0.011, 0.017], seg=10), bronze, 0.6), (tube([(0, y + 0.065, 0), (0.035, y + 0.11, 0), (0.034, y + 0.155, 0), (0, y + 0.178, 0), (-0.034, y + 0.155, 0), (-0.035, y + 0.11, 0), (0, y + 0.065, 0)], 0.0125, seg=10), bronze, 1.0)]
    f.staff(parts)
    f.done()


@recipe('tombspear_guardian')
def tombspear_guardian():
    f = mummy('tombspear_guardian', 0.9, '#8a7450', 'staff', arm=1.15, leg=1.12, loose=4, tight=1.2, broad=1.35, base=0.35, tall=1.12, dark='#5a4a30', flare='#ffb04a', motion=dict(attack='thrust', heavy=0.4))
    mummy_head(f, '#ffb84a', 2.4)
    bronze = paint('#7a6238', 'metal', rough=0.45, edge=0.9, vary=0.2, wash=1.0)
    hu.plate_torso(f.fig, f.J, bronze, paint('#5a7a62', 'metal', rough=0.5), w=1.08)
    f.bracers(bronze, trim='bronze', w=1.12)
    collar(f, [('#c8963a', 'metal'), ('#8a6428', 'metal'), ('#d8a84a', 'metal')], r=0.125, drop=0.085, y=0.016)
    f.loincloth('#6a5434', 'cloth', long=0.24, tatter=0.4, belt='#3a2818')
    P, r = f.P, f.r
    f.fig.add(sheet(lambda u, v: P(math.sin((u - 0.5) * 4.2 + math.pi) * (1.12 + 0.25 * v * v), 0.95 * math.cos(v * 1.0) + 0.2 - 1.6 * v * v, math.cos((u - 0.5) * 4.2 + math.pi) * (1.12 + 0.12 * v) * (0.6 + 0.4 * min(1, v * 3)) - 0.04), 34, 14, r * 0.09), bronze, 'head', detail=1.0)
    f.fig.add(ring(P(0, 0.55, -0.02), r * 1.12, r * 0.11, sq=1.03, seg=34, flat=1.6), paint('#c8963a', 'metal', rough=0.34), 'head', detail=0.6)
    pole(f, hafted.spearhead(0.055, 0.2, metal=paint('#b8803a', 'metal', rough=0.3, edge=0.8)), 0.95, 0.0125, '#4a3420', collars=(0.88,))
    f.done()


def god_mask(f, stripe='gold', cloth='#1f46b0', eyes='#0c0a10', glow=0.0, beard=True, mat=None):
    """A face of beaten gold with painted eyes."""
    gold = mat or paint('gold', 'metal', rough=0.24, edge=0.5, wash=0.5)
    f.head(mat=gold, age=0.05, jaw=0.95, chin=0.95, nose=0.85, nose_w=0.9, brow=0.8, cheek=1.0, ears='round', mouth=0.4, eyes=eyes, **(dict(eye_glow=glow) if glow else {}))
    P, r = f.P, f.r
    lapis = paint('#1a2f8a', 'gem', rough=0.1)
    f.fig.add(kit.join([tube([P(q * 0.12, 0.1, 1.0), P(q * 0.36, 0.24, 0.96), P(q * 0.62, 0.1, 0.8), P(q * 0.86, 0.02, 0.5)], [r * 0.02, r * 0.055, r * 0.05, r * 0.025], seg=6) for q in (-1, 1)] + [tube([P(q * 0.14, 0.38, 1.0), P(q * 0.4, 0.5, 0.92), P(q * 0.74, 0.38, 0.62)], [r * 0.03, r * 0.06, r * 0.02], seg=6) for q in (-1, 1)], 'kohl'), lapis, 'head', detail=0.4)
    nemes(f.fig, P, r, cloth, stripe)
    if beard:
        f.fig.add(tube([P(0, -0.98, 0.82), P(0, -1.5, 0.95), P(0, -2.05, 0.98), P(0, -2.2, 1.12)], [r * 0.17, r * 0.2, r * 0.23, r * 0.12], seg=10, samples=4), lapis, 'head', detail=0.6)
        f.fig.add(kit.join([ring(P(0, -1.1 - 0.2 * i, 0.86 + 0.03 * i), r * (0.18 + 0.01 * i), r * 0.035, seg=14) for i in range(5)], 'bands'), gold, 'head', detail=0.3)
    return gold


@recipe('sunbound_pharaoh')
def sunbound_pharaoh():
    f = mummy('sunbound_pharaoh', 0.94, '#6a5a42', 'dual', arm=0.85, leg=0.86, loose=4, hands=('fist', 'fist'), broad=1.12, base=0.35, tall=1.06, dark='#3a3022', flare='#ffd24a', armR=(-0.45, 0.35), foreR=(-1.75, -0.35), armL=(-0.45, 0.35), foreL=(-1.75, -0.35), motion=dict(attack='slam', cast='hands'), tris=8300)
    f.r, f.hb = 0.066 * f.k ** 0.75, 'head'
    wrap(f, f.linen, head=False, **f.wrap_kw)
    f.head(mat=paint('#5a4a38', 'leather', wash=1.0, edge=0.5), age=1.5, jaw=0.9, chin=1.0, nose=0.8, nose_w=0.8, brow=1.2, cheek=1.05, ears='round', mouth=0.8, eyes='#ffd04a', eye_glow=3.0, eye_r=1.25)
    nemes(f.fig, f.P, f.r, '#1f46b0', 'gold')
    P, r = f.P, f.r
    gold, lapis = paint('gold', 'metal', **GOLD), paint('#1f46b0', 'gem', rough=0.15)
    f.fig.add(tube([P(0, -0.95, 0.85), P(0, -1.5, 0.98), P(0, -2.0, 1.05)], [r * 0.14, r * 0.17, r * 0.2], seg=9), gold, 'head', detail=0.5)
    collar(f, [('gold', 'metal'), ('#1f46b0', 'gem'), ('gold', 'metal'), ('#b0341a', 'gem'), ('gold', 'metal')], r=0.13, drop=0.11)
    f.bracers('gold', upper=True)
    f.belt('#1f46b0', 'gold', h=1.3)
    h, sw = f.J['hip'], f.sw
    f.loincloth('#e0d4b4', 'cloth', long=0.2, tatter=0.0, belt=None, w=1.05)
    f.fig.add(sheet(lambda u, v: ((u - 0.5) * (0.06 + 0.05 * v), h[1] + 0.03 - 0.26 * v, sw * 0.86 + 0.03 * v), 6, 14, 0.009), lapis, 'hips', detail=0.7)
    f.fig.add(kit.join([tube([((x - 0.5) * (0.06 + 0.05 * v), h[1] + 0.03 - 0.26 * v, sw * 0.86 + 0.03 * v + 0.007) for x in (0, 0.5, 1)], 0.0048, seg=6) for v in (0.1, 0.3, 0.5, 0.7, 0.9, 1.0)], 'bars'), gold, 'hips', detail=0.5)
    bands = [kit.aim(lathe([(0.0125, -0.013), (0.0142, 0), (0.0125, 0.013)], seg=14), (0, 1, 0), (0, -0.09 + 0.06 * i, 0)) for i in range(7)]
    crook = [(tube([(0, -0.12, 0), (0, 0.26, 0), (0, 0.33, 0.025), (0, 0.345, 0.075), (0, 0.3, 0.1), (0, 0.27, 0.085)], [0.0115, 0.0115, 0.0115, 0.011, 0.0105, 0.009], seg=10, samples=5), gold, 1.2), (kit.join(bands, 'bands'), lapis, 0.5)]
    f.hold('R', crook, (0.35, 0, 0.45))
    bands2 = [kit.aim(lathe([(0.0125, -0.013), (0.0142, 0), (0.0125, 0.013)], seg=14), (0, 1, 0), (0, -0.09 + 0.06 * i, 0)) for i in range(6)]
    tails = [tube([(x * 0.3, 0.262, 0.0), (x, 0.24, 0.045), (x * 1.3, 0.13, 0.075), (x * 1.4, 0.05, 0.08)], [0.0055, 0.0065, 0.0075, 0.012], seg=7) for x in (-0.026, 0, 0.026)]
    f.hold('L', [(limb((0, -0.12, 0), (0, 0.265, 0), 0.0115, 0.0115, seg=10), gold, 0.7), (kit.join(bands2, 'bands'), lapis, 0.4), (kit.join(tails, 'lashes'), gold, 0.9)], (0.35, 0, -0.45))
    f.done()


@recipe('cobracollar_magus')
def cobracollar_magus():
    f = mummy('cobracollar_magus', 0.98, '#dcc88e', 'claws', arm=0.85, leg=0.85, loose=6, tight=1.2, hands=('open', 'open'), broad=1.08, base=0.35, tall=1.2, dark='#a8925a', flare='#6affb0', armR=(-0.5, 0.7), foreR=(-1.5, 0.45), armL=(-0.5, 0.7), foreL=(-1.5, 0.45), motion=dict(cast='hands', attack='slam'), tris=8300)
    f.r, f.hb = 0.066 * f.k ** 0.75, 'head'
    wrap(f, f.linen, head=False, **f.wrap_kw)
    gold = god_mask(f, eyes='#8affc0', glow=2.8, beard=False)
    P, r, J, sw = f.P, f.r, f.J, f.sw
    lapis = paint('#1f46b0', 'gem', rough=0.15)
    for i in range(9):  # a fan of plumes makes the crown
        a = (i - 4) * 0.27
        f.fig.add(feather(P(math.sin(a) * 0.85, 0.75 + 0.25 * math.cos(a), -0.05), (math.sin(a), math.cos(a) + 0.15, -0.1), r * (2.0 - 0.12 * abs(i - 4)), r * 0.31, (0, 0, 1)), gold if i % 2 == 0 else lapis, 'head', detail=0.6)
    collar(f, [('gold', 'metal'), ('#1f46b0', 'gem'), ('gold', 'metal')], r=0.13, drop=0.1)
    for q in (-1, 1):  # two cobras rear off the collar
        c = add(J['shoulder' + ('L' if q > 0 else 'R')], (-q * 0.02, 0.03, 0.02))
        pts = [add(c, p) for p in ((-q * 0.05, -0.02, 0.05), (0, 0.01, 0.045), (q * 0.035, 0.05, 0.02), (q * 0.03, 0.12, 0.015), (q * 0.02, 0.17, 0.035), (q * 0.018, 0.175, 0.085))]
        f.fig.add(tube(pts, [0.017, 0.018, 0.018, 0.017, 0.018, 0.007], seg=10, samples=5), gold, 'torso', detail=1.0)
        f.fig.add(ball(add(c, (q * 0.026, 0.125, 0.012)), 0.038, sq=(1.05, 1.25, 0.35), sub=3), gold, 'torso', detail=0.6)
        f.fig.add(kit.join([ball(add(c, (q * 0.018 + x, 0.183, 0.062)), 0.0045, sub=1) for x in (-0.01, 0.01)], 'eyes'), paint('#5affa0', 'glow', emit=2.6), 'torso', detail=0.2)
    rnd = f.rnd
    at = lambda i: (lambda a, y: ((math.sin(a) * sw * 0.86, y, J['chest'][2] * 0.6 + math.cos(a) * sw * 0.74), (math.cos(a), 0, -math.sin(a)), (0, 1, 0)))((i % 7 - 3) * 0.36, J['waist'][1] + 0.05 - 0.038 * (i // 7))
    glyphs(f.fig, at, paint('#5a3a10', 'paint'), 28, rnd, 'torso', 0.013, 0.0024)
    f.bracers('gold')
    f.loincloth(f.linen, 'cloth', long=0.3, tatter=0.5, belt=None)
    f.belt('#1f46b0', 'gold', gem='#5affa0')
    f.done()


@recipe('lapis_godking')
def lapis_godking():
    f = mummy('lapis_godking', 1.1, '#efe2c0', 'staff', arm=1.2, leg=1.15, loose=3, tight=1.3, hands=('fist', 'open'), broad=1.5, base=0.45, tall=1.27, dark='#c8a85a', flare='#ffe06a', armL=(-0.45, 0.6), foreL=(-1.4, 0.3), headY=1.0, neckY=0.93, upper=0.19, fore=0.185, motion=dict(cadence=1.0, attack='thrust', heavy=0.6), tris=12000, boss=True)
    f.r, f.hb = 0.082, 'head'
    wrap(f, f.linen, head=False, torso=False, **f.wrap_kw)
    gold = god_mask(f, eyes='#8af0ff', glow=1.6)
    P, r, J, sw, k = f.P, f.r, f.J, f.sw, f.k
    lapis, red = paint('#1f46b0', 'gem', rough=0.12), paint('#b0341a', 'gem', rough=0.15)
    f.fig.add(lathe([(0, 2.15 * r), (0.22 * r, 2.1 * r), (0.32 * r, 1.85 * r), (0.62 * r, 1.25 * r), (0.8 * r, 0.7 * r), (0.98 * r, 0.62 * r)], c=P(0, 0.05, -0.05), seg=34), gold, 'head', detail=1.0)
    for q in (-1, 1):  # wings sweep up from the crown
        for i in range(7):
            a = 0.25 + i * 0.19
            f.fig.add(feather(P(q * (0.95 - 0.05 * i), 0.7 + 0.12 * i, -0.05), (q * math.cos(a), math.sin(a), -0.12), r * (1.35 + 0.13 * i), r * 0.24, (0, 0, 1)), (gold, lapis)[i % 2], 'head', detail=0.6)
    f.fig.add(ball(P(0, 1.3, 0.66), r * 0.3, sq=(1, 1, 0.5), sub=3), red, 'head', detail=0.4)
    collar(f, [('gold', 'metal'), ('#1f46b0', 'gem'), ('gold', 'metal'), ('#b0341a', 'gem'), ('gold', 'metal'), ('#2aa090', 'gem')], r=0.14, drop=0.115)
    c = J['chest']  # a winged scarab on the breast
    f.fig.add(ball(add(c, (0, -0.075, sw * 0.86)), 0.03, sq=(0.85, 1.1, 0.5), sub=3), lapis, 'torso', detail=0.7)
    f.fig.add(kit.join([feather(add(c, (q * 0.02, -0.075, sw * 0.85)), (q, 0.42 - 0.2 * i, -0.22), 0.13 - 0.013 * i, 0.017, (0, 0, 1)) for q in (-1, 1) for i in range(4)], 'scarabwings'), gold, 'torso', detail=1.1)
    f.bracers('gold', upper=True, trim='gold')
    for s in 'LR':
        a, b = J['ankle' + s], J['knee' + s]
        f.fig.add(limb(lerp(a, b, 0.05), lerp(a, b, 0.4), f.leg_r * 0.8, f.leg_r * 0.92), gold, 'shin' + s, detail=0.5)
    y, h = J['hip'][1] + 0.03, J['hip']
    f.loincloth(f.linen, 'cloth', long=0.26, tatter=0.0, belt=None, w=1.05)
    f.belt('#1f46b0', 'gold', h=1.5, gem='#ff5a2a')
    f.fig.add(sheet(lambda u, v: ((u - 0.5) * (0.075 + 0.06 * v), y - 0.3 * v, sw * 0.86 + 0.04 * v), 6, 14, 0.01), gold, 'hips', detail=0.7)
    f.fig.add(kit.join([sheet(lambda u, v, j=j: ((u - 0.5) * (0.06 + 0.045 * j / 5), y - 0.045 - 0.05 * j - 0.024 * v, sw * 0.86 + 0.0055 * j + 0.012), 3, 2, 0.006) for j in range(5)], 'inlay'), lapis, 'hips', detail=0.5)
    L = 1.02
    parts = hafted.polearm(lambda y, fit: [], L, 0.0135, '#c8963a', kind='bone', fit=gold, collars=(0.2, 0.75, 0.95), grip_at=f.grip_at(L))
    y = L * (1 - f.grip_at(L))
    parts += [(tube([(0, y - 0.01, 0), (0, y + 0.05, -0.012), (0, y + 0.09, 0.03), (0, y + 0.105, 0.09), (0, y + 0.075, 0.13)], [0.017, 0.019, 0.026, 0.017, 0.006], seg=10, samples=4), gold, 1.0), (kit.join([spike((x, y + 0.095, 0.012), (x * 8, 1, -0.4), 0.065, 0.011, 6) for x in (-0.012, 0.012)], 'ears'), gold, 0.4), (kit.join([ball((x, y + 0.108, 0.05), 0.006, sub=2) for x in (-0.018, 0.018)], 'eyes'), paint('#8af0ff', 'glow', emit=2.4), 0.2), (ball((0, y - 0.02, 0), 0.025, sub=3), lapis, 0.4)]
    f.staff(parts)
    f.done()


@recipe('faience_servant')
def faience_servant():
    faience = paint('#1f9aa0', 'gem', rough=0.12, wash=0.9, edge=0.7, vary=0.12)
    f = Folk('faience_servant', 0.72, 0.33, faience, pose='pray', broad=1.35, legs=0.8, tall=0.78, headY=0.6, neckY=0.555, flare='#5af0e8', armR=(-0.55, 0.28), foreR=(-1.75, -0.95), armL=(-0.55, 0.28), foreL=(-1.75, -0.95), motion=dict(cadence=1.2, heavy=0.6, attack='slam', lean=0.0, stride=0.25))
    J, k, sw, fig = f.J, f.k, f.sw, f.fig
    gold = paint('#e0b04a', 'metal', rough=0.3)
    f.body(arm=1.35, leg=1.35, belly=1.1, muscle=0.1, neck=1.5, hands=('fist', 'fist'), feet='none')
    trunk = kit.fuse([kit.box(add(J['chest'], (0, 0.0, 0.0)), (sw * 1.85, 0.2 * k, sw * 1.35), bevel=0.035), kit.box(lerp(J['hip'], J['waist'], 0.4), (sw * 1.6, 0.16 * k, sw * 1.3), bevel=0.035)], 0.007, 2)
    fig.add(trunk, faience, 'torso', detail=1.3)
    for s, q in (('L', 1), ('R', -1)):  # square legs and block feet
        hp, kn, an = J['hip' + s], J['knee' + s], J['ankle' + s]
        fig.add(kit.box(lerp(hp, kn, 0.5), (sw * 0.86, kit.dist(hp, kn) * 1.2, sw * 1.05), bevel=0.024), faience, 'leg' + s, detail=0.7)
        fig.add(kit.fuse([kit.box((kn[0], kn[1] * 0.5 + 0.01, an[2]), (sw * 0.86, kn[1] * 0.98, sw * 0.98), bevel=0.02), kit.box((an[0], 0.032, an[2] + 0.045), (sw * 0.84, 0.06, 0.15), bevel=0.018)], 0.006, 1), faience, 'shin' + s, detail=0.9)
        glyphs(fig, lambda i, kn=kn, an=an: ((kn[0], kn[1] - 0.012 - 0.026 * i, an[2] + sw * 0.5 + 0.004), (1, 0, 0), (0, 1, 0)), gold, 4, f.rnd, 'shin' + s, 0.011, 0.0026)
        # the hoe each hand holds against the breast
        f.hold('L' if q > 0 else 'R', [(limb((0, -0.05, 0), (0, 0.1, 0), 0.0095, 0.0085, seg=8), gold, 0.5), (sheet(lambda u, v: ((u - 0.5) * 0.042, 0.095 + 0.006 * v, 0.055 * v), 4, 4, 0.008), gold, 0.4)], (0.1, 0, q * 0.35))
    y = J['waist'][1]
    fig.add(kit.join([tube([(-sw * 0.78, yy, sw * 0.71), (sw * 0.78, yy, sw * 0.71)], 0.0034, seg=5, samples=1) for yy in (y + 0.028, y - 0.008, y - 0.044, y - 0.08)], 'rules'), gold, 'torso', detail=0.3)
    glyphs(fig, lambda i: (((i % 7 - 3) * sw * 0.23, y + 0.01 - 0.036 * (i // 7), sw * 0.715), (1, 0, 0), (0, 1, 0)), gold, 21, f.rnd, 'torso', 0.0125, 0.0028)
    f.head(r=0.074, age=0.0, jaw=1.05, chin=0.9, nose=0.8, nose_w=1.1, brow=0.7, cheek=1.0, ears='round', mouth=0.4, eyes='#ffd86a', eye_glow=1.6)
    nemes(fig, f.P, f.r, '#147a86', '#e0b04a', kind='gem', chest=0.7, snake=None)
    fig.add(tube([f.P(0, -0.95, 0.85), f.P(0, -1.5, 0.98)], [f.r * 0.17, f.r * 0.2], seg=9), faience, 'head', detail=0.4)
    f.done()


@recipe('dawnfire_heron')
def dawnfire_heron():
    fig, S = hanging('dawnfire_heron', y=0.5, k=1.15, height=1.05, base=0.31, tris=8300, flare='#ffb84a', motion=dict(flutter=False, cadence=1.5, attack='bite'))
    gold, white, blue, ember = paint('#f0c04a', 'cloth', edge=0.6, emit=0.12), paint('#fff4d8', 'cloth', edge=0.4, emit=0.15), paint('#1f46c0', 'cloth', edge=0.7), paint('#ff7a1e', 'glow', emit=1.1)
    fig.rig.defs[:] = [d for d in fig.rig.defs if d[0] not in ('head', 'jaw', 'focus')]
    fig.bone('neck1', 'torso', S(0, 0.03, 0.09), S(0, 0.12, 0.14))
    fig.bone('neck2', 'neck1', S(0, 0.12, 0.14), S(0, 0.22, 0.12))
    fig.bone('head', 'neck2', S(0, 0.22, 0.12), S(0, 0.27, 0.18))
    fig.bone('jaw', 'head', S(0, 0.255, 0.18), S(0, 0.24, 0.27))
    fig.socket('jaw', S(0, 0.25, 0.32))
    fig.add(kit.fuse([ball(S(0, 0.0, 0.03), 0.072, sq=(0.9, 0.95, 1.45)), ball(S(0, -0.01, -0.06), 0.05, sq=(0.9, 0.8, 1.4)), ball(S(0, 0.03, 0.09), 0.05)], 0.005, 2), white, 'torso', detail=1.0)
    path = [S(0, 0.02, 0.09), S(0, 0.085, 0.155), S(0, 0.15, 0.15), S(0, 0.205, 0.11), S(0, 0.25, 0.13)]
    ww = lambda p: {'neck1': 1} if p[1] < S(0, 0.1, 0)[1] else {'neck2': 1} if p[1] < S(0, 0.215, 0)[1] else {'head': 1}
    fig.add(tube(path, [0.05, 0.036, 0.029, 0.026, 0.026], seg=14, samples=6), blue, weights=ww, detail=1.0)
    rnd = random.Random(3)
    line = [kit.F(p) for p in kit._spline([kit.V(p) for p in path], 6)]
    pl = []
    for i, p in enumerate(line[1:-2]):
        d = kit.norm(kit.sub(line[i + 2], line[i]))
        for j in range(8):
            a = j / 8 * 6.283 + i * 0.4
            n = kit.norm(add(mul((1, 0, 0), math.sin(a)), mul(kit.F(kit.V(d).cross(kit.V((1, 0, 0)))), math.cos(a))))
            pl.append(feather(add(p, mul(n, 0.036 - 0.0007 * i)), kit.norm(add(mul(d, -1), mul(n, 0.3))), 0.052, 0.013, n))
    fig.add(kit.join(pl, 'plumes'), blue, weights=ww, detail=1.6)
    skirt = [feather(S(math.sin(a) * 0.035, 0.05 - 0.02 * r, 0.1 + math.cos(a) * 0.03 - 0.02 * r), kit.norm((math.sin(a) * 0.5, -0.8, 0.25 - 0.5 * r)), 0.085, 0.017, (math.sin(a), 0.2, 1)) for r in range(3) for a in [(i - 4) * 0.36 for i in range(9)]]
    fig.add(kit.join(skirt, 'breast'), gold, 'torso', detail=1.0)
    c = S(0, 0.262, 0.145)
    fig.add(ball(c, 0.037, sq=(0.85, 0.9, 1.25)), white, 'head', detail=0.7)
    fig.add(tube([add(c, (0, 0.002, 0.03)), add(c, (0, -0.004, 0.09)), add(c, (0, -0.022, 0.175))], [0.0165, 0.011, 0.0008], seg=10), paint('#e89a2a', 'bone', rough=0.25), 'head', detail=0.7)
    fig.add(tube([add(c, (0, -0.013, 0.03)), add(c, (0, -0.018, 0.09)), add(c, (0, -0.032, 0.16))], [0.0125, 0.0085, 0.0008], seg=9), paint('#c87a1e', 'bone', rough=0.25), 'jaw', detail=0.5)
    for q in (-1, 1):
        fig.add(ball(add(c, (q * 0.026, 0.009, 0.018)), 0.0085, sub=2), paint('#ffb02a', 'glow', emit=2.4), 'head', detail=0.4)
        fig.add(tube([add(c, (q * 0.026, 0.012, 0.03)), add(c, (q * 0.031, 0.012, 0.0)), add(c, (q * 0.026, 0.015, -0.035))], [0.002, 0.007, 0.002], seg=6), blue, 'head', detail=0.3)
        fig.add(tube([add(c, (q * 0.008, 0.024, -0.02)), add(c, (q * 0.018, 0.05, -0.09)), add(c, (q * 0.03, 0.035, -0.17)), add(c, (q * 0.036, -0.01, -0.235))], [0.0062, 0.0055, 0.0062, 0.0008], seg=7, samples=4), gold, 'head', detail=0.7)
        s = 'L' if q > 0 else 'R'
        root = S(q * 0.035, 0.03, 0.03)
        shape = ((0.2, 0.14, -0.03), (0.36, 0.3, -0.02), [(0.55, 0.52, -0.1), (0.6, 0.26, -0.14), (0.46, 0.04, -0.14), (0.29, -0.08, -0.1)], (0.03, -0.12, -0.02))
        wings.feathered(fig, s, root, 0.7, (gold, white, white), shape, arm=0.018, n=(10, 9), long=0.36)
        tips = []
        for i in range(6):
            t = lerp(shape[2][0], shape[2][1], i / 5)
            e = add(root, (q * t[0] * 0.67, t[1] * 0.67, t[2] * 0.67 + 0.012))
            tips.append(feather(e, kit.norm((q * (0.75 + 0.06 * i), 0.75 - 0.26 * i, -0.12)), 0.085, 0.017, (0, 0, 1)))
        fig.add(kit.join(tips, 'embers'), ember, 'tip' + s, detail=0.8)
        a, b, e = S(q * 0.022, -0.05, -0.04), S(q * 0.026, -0.14, -0.1), S(q * 0.026, -0.2, -0.25)
        fig.bone('leg' + s, 'hips', a, b)
        fig.bone('shin' + s, 'leg' + s, b, e)
        leg = paint('#c87a1e', 'scale', wash=0.9)
        fig.add(limb(a, b, 0.025, 0.012), white, 'leg' + s, detail=0.4)
        fig.add(kit.join([limb(b, e, 0.0085, 0.007, seg=8)] + [tube([e, add(e, (x * 0.35, -0.012, -0.035)), add(e, (x * 0.6, -0.016, -0.07))], [0.007, 0.0055, 0.001], seg=6) for x in (-0.05, 0, 0.05)], 'shank'), leg, 'shin' + s, detail=0.6)
    fig.bone('tail1', 'hips', S(0, -0.01, -0.1), S(0, -0.05, -0.2))
    fig.bone('tail2', 'tail1', S(0, -0.05, -0.2), S(0, -0.12, -0.3))
    fig.add(kit.join([feather(S(x * 0.01, -0.01, -0.1), kit.norm((x * 0.16, -0.3, -1)), 0.2 + 0.03 * (3 - abs(x)), 0.022, (0, 1, -0.3)) for x in range(-3, 4)], 'tail'), gold, 'tail1', detail=0.9)
    fig.add(kit.join([tube([S(x, -0.02, -0.13), S(x * 1.8, -0.08, -0.26), S(x * 2.6, -0.2, -0.34), S(x * 2.8, -0.3, -0.33)], [0.007, 0.0065, 0.006, 0.0008], seg=6) for x in (-0.018, 0.018)] + [ball(S(x * 2.8, -0.29, -0.33), 0.016, sq=(0.8, 1.5, 0.6), sub=2) for x in (-0.018, 0.018)], 'streamers'), ember, 'tail2', detail=0.6)
    fig.finish()


@recipe('runebrow_skull')
def runebrow_skull():
    y, r = 0.5, 0.2
    fig = Figure('runebrow_skull', height=0.82, base_r=0.31, tris=8000, motion=dict(plan='floater', flare='#ff4ad8', drop=0.2, attack='bite'))
    plinth(fig, 'monster')
    fig.bone('hips', None, (0, y - 0.1, 0), (0, y, 0))
    fig.bone('head', 'hips', (0, y, 0), (0, y + 0.12, 0))
    fig.bone('torso', 'hips', (0, y - 0.1, 0), (0, y - 0.05, 0))
    fig.bone('lidB', 'head', (0, y - 0.06, 0.03), (0, y - 0.18, 0.16))
    fig.socket('head', (0, y - 0.08, 0.26))
    bone = paint('#c8ac6a', 'bone', wash=1.0, edge=0.6, vary=0.12)
    P = hu.skull_head(fig, dict(head=(0, y, 0)), r, bone, socket_glow='#ff2ac0', jaw_open=0.16, jaw_bone='lidB')
    hot = paint('#ff3ab0', 'glow', emit=2.4)
    brow = lambda x, yy, lift=0.01: P(x, yy, -0.12 + 1.02 * math.sqrt(max(0.02, 1 - (x / 0.88) ** 2 - ((yy - 0.16) / 0.94) ** 2)) + lift)
    signs = [((-0.08, 0.5), (0, 0.85), (0.08, 0.5), (0, 0.42), (-0.08, 0.5)), ((-0.36, 0.42), (-0.3, 0.72)), ((-0.42, 0.62), (-0.24, 0.56)), ((-0.2, 0.75), (-0.24, 0.45), (-0.14, 0.5)), ((0.36, 0.42), (0.3, 0.72)), ((0.24, 0.66), (0.42, 0.52)), ((0.2, 0.75), (0.17, 0.45)), ((-0.6, 0.35), (-0.54, 0.6), (-0.48, 0.38)), ((0.6, 0.35), (0.54, 0.6), (0.48, 0.38)), ((-0.1, 0.94), (0.1, 0.94))]
    fig.add(kit.join([tube([brow(*p) for p in pts], r * 0.026, seg=6) for pts in signs], 'runes'), hot, 'head', detail=0.9)
    crack = paint('#2a1c0e', 'paint')
    fig.add(kit.join([tube([brow(*p, 0.0) for p in pts], [0.001] + [r * 0.028] * (len(pts) - 2) + [0.001], seg=5, samples=2) for pts in (((0.5, 0.75), (0.56, 0.6), (0.66, 0.5), (0.62, 0.32), (0.72, 0.2)), ((0.56, 0.6), (0.46, 0.52), (0.44, 0.4)), ((-0.3, 0.98), (-0.42, 0.85), (-0.4, 0.74), (-0.56, 0.68)))], 'cracks'), crack, 'head', detail=0)
    hole = P(0.5, 0.86, -0.25)  # a piece of the crown is gone
    fig.add(kit.shade_flat(kit.aim(lathe([(0, 0.012), (r * 0.24, 0.01), (r * 0.27, -0.01), (0, -0.01)], seg=7), kit.norm((0.55, 0.8, -0.15)), hole)), paint('#1c0a16', 'paint'), 'head', detail=0.4)
    for i in range(7):  # it burns from the open neck
        a = i / 7 * 6.283
        n = 'tail%d' % (i % 4 + 1)
        q = P(math.sin(a) * 0.35, -0.5, math.cos(a) * 0.3 - 0.2)
        if i < 4:
            fig.bone(n, 'head', q, add(q, (0, -0.15, -0.03)))
        fig.ghost(tube([q, add(q, (0.02 * math.sin(a), -0.09, -0.01)), add(q, (-0.02 * math.cos(a), -0.16, -0.03)), add(q, (0.02 * math.sin(a), -0.24, -0.03))], [0.03, 0.026, 0.016, 0.001], seg=8, samples=4), '#7a0f8a', n, top='#ff6ae0', alpha=0.55, glow=0.7)
    fig.finish()


@recipe('rustblade_champion')
def rustblade_champion():
    f = Folk('rustblade_champion', 1.06, 0.42, '#c0b088', 'bone', pose='guard', broad=1.4, legs=1.0, stance=0.035, tall=1.22, tris=8400, flare='#ff8a3a', cape=(0.97, -0.13), motion=dict(attack='great', heavy=0.6, cadence=1.2), **neck_up(1.06))
    bone = paint('#c0b088', 'bone', wash=1.0)
    bones(f, bone, ribs=False, thick=1.2)
    gilt, iron = paint('#8a6a34', 'metal', rough=0.45, vary=0.2, wash=1.0, edge=0.9), paint('#38343a', 'metal', rough=0.5, vary=0.12, edge=0.85)
    f.arm_r, f.leg_r = 0.034 * f.k, 0.046 * f.k
    f.plate(iron, gilt, w=1.08, shoulders=0.11, spikes=2)
    J, sw = f.J, f.sw
    c = J['chest']
    f.fig.add(kit.join([sheet(lambda u, v, q=q: add(c, (q * sw * (0.12 + 0.6 * u), 0.065 - 0.1 * v - 0.03 * u, sw * (1.0 - 0.36 * u * u) + 0.004)), 6, 8, 0.011) for q in (-1, 1)], 'breast'), gilt, 'torso', detail=0.8)
    f.cape('#7a1418', long=1.0, tatter=1.0, w=1.05, clasp='bronze')
    f.loincloth('#7a1418', 'cloth', long=0.3, tatter=1.0, belt='#2a1c14')
    f.belt('#2a1c14', 'bronze', h=1.5, skull=True)
    skull_face(f, bone, '#ff7a2a', 0.066)
    hu.visor_helm(f.fig, J, f.r, gilt, iron, open_face=True, plume='#8a1a1e')
    hot, rust = paint('#ff7a1e', 'glow', emit=1.8), paint('#6a4632', 'metal', rough=0.55, vary=0.25, wash=1.0, edge=0.9)
    parts = weapons.sword(0.76, 0.095, thick=0.02, section='ridge', guard='bar', guard_w=0.22, pommel='ball', grip=0.17, metal=rust, fit=gilt)
    parts += [(tube([(0.014 * (-1) ** i * (1 + 0.4 * (i % 3)), 0.12 + 0.062 * i, z * 0.0125) for i in range(10)], [0.002] + [0.006] * 8 + [0.001], seg=5, samples=2), hot, 0.5) for z in (-1, 1)]
    f.hold('R', parts, (0.45, 0, 0))
    f.done()
