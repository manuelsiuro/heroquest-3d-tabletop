"""json/items_04.json: wings, long necks and dragons."""

import math

from families import humanoid as hu, wings
from families.beast import Beast
from families.creepers import snake
from families.folk import Folk
from families.heads import beast_head, horns, HORNS
from families.shapes import crystal, spike
from lib import kit, surface
from lib.anatomy import plinth
from lib.figure import Figure
from lib.kit import add, ball, limb, lerp, mul, sheet, tube
from lib.mats import paint
from recipes import recipe

HALF = math.pi / 2


@recipe('soot_bat')
def soot_bat():
    fig = Figure('soot_bat', height=0.72, base_r=0.27, tris=8000, motion=dict(plan='flyer', flutter=True, drop=0.38, attack='bite', flare='#ffb060', twitch=0.5))
    plinth(fig, 'monster')
    y = 0.5
    fig.bone('hips', None, (0, y - 0.05, 0), (0, y, 0))
    fig.bone('torso', 'hips', (0, y, 0), (0, y + 0.06, 0.01))
    fig.bone('head', 'torso', (0, y + 0.07, 0.02), (0, y + 0.13, 0.04))
    fig.bone('jaw', 'head', (0, y + 0.07, 0.05), (0, y + 0.06, 0.1))
    fig.socket('jaw', (0, y + 0.08, 0.1))
    soot, brown = paint('#2a2422', 'fur', edge=0.6), paint('#4a3428', 'leather', wash=0.85, edge=0.5, vary=0.12)
    body = fig.skin('body', soot, voxel=0.005, detail=1.5)
    body.add(ball((0, y, 0), 0.075, sq=(1, 1.25, 0.95)), 'torso')
    body.add(ball((0, y - 0.07, -0.005), 0.052, sq=(1, 1.1, 1)), 'hips')

    def coat(o):
        from families.heads import short_coat
        import random
        short_coat(fig, o, soot, random.Random(4), 0.03, lambda p, n: (0, -1, 0.1), gap=0.016)
        ruff = []
        for i in range(22):
            a = i / 22 * 6.283
            ruff.append(tube([(math.sin(a) * 0.045, y + 0.065, math.cos(a) * 0.04 + 0.012), (math.sin(a) * 0.075, y + 0.05, math.cos(a) * 0.068 + 0.012), (math.sin(a) * 0.088, y + 0.012, math.cos(a) * 0.08 + 0.014)], [0.012, 0.013, 0.001], seg=6))
        fig.add(kit.join(ruff, 'ruff'), paint('#3a3230', 'fur', edge=0.7), 'torso', detail=1.3)
    body.then(coat)
    for s, q in (('L', 1), ('R', -1)):
        wings.membrane(fig, s, (q * 0.045, y + 0.035, -0.02), 0.86, brown, paint('#2a1f1a', 'skin'), 'spread', scallop=0.26, arm=0.015)
        fig.bone('leg' + s, 'hips', (q * 0.025, y - 0.11, 0), (q * 0.035, y - 0.17, 0.015))
        fig.add(tube([(q * 0.025, y - 0.1, 0), (q * 0.035, y - 0.15, 0.0), (q * 0.033, y - 0.185, 0.018)], [0.014, 0.01, 0.007], seg=7), soot, 'leg' + s, detail=0.6)
        fig.add(kit.join([tube([(q * 0.033, y - 0.18, 0.016), (q * 0.033 + x, y - 0.195, 0.034), (q * 0.033 + x, y - 0.22, 0.034)], [0.006, 0.005, 0.0006], seg=5) for x in (-0.012, 0, 0.012)], 'toes'), paint('#120e0c', 'bone'), 'leg' + s, detail=0.5)
    beast_head(fig, (0, y + 0.115, 0.03), 0.054, soot, long=0.62, wide=0.6, tip=0.45, deep=0.85, drop=0.08, ear='bat', ear_size=1.25, inner='#7a4a40', eye='#ff9a3a', glow=1.6, eye_r=0.14, nose='#3a2420', teeth=4, fang=0.42, gape=0.42, soft=0.4)
    fig.finish()


# ---------------------------------------------------------------- drakes and dragons


def crystals(b, mat, long=0.07, n=9, z0=0.15, z1=-0.22, x=0.03):
    out = []
    for i in range(n):
        z = z0 + (z1 - z0) * i / (n - 1)
        for q in (-1, 0, 1):
            hit = surface.cast(b.tree, b.S(q * x, 1, z + 0.012 * q), (0, -1, 0))
            if hit:
                out.append(crystal(add(hit[0], (0, -0.01, 0)), kit.norm((q * 0.35, 1, -0.75)), long * b.k * (1.0 if q == 0 else 0.6) * (0.75 + 0.5 * math.sin(i / (n - 1) * math.pi)), 0.012 * b.k, 5))
    b.fig.add(kit.join(out, 'crystals'), mat, weights=b.near, detail=1.4)


@recipe('hoarfrost_drake')
def hoarfrost_drake():
    ice = paint('#b8def0', 'scale', rough=0.12, edge=0.8, wash=0.7)
    b = Beast('hoarfrost_drake', ice, k=1.18, height=0.92, base=0.43, claw='#e8f4fa', hip=(0.33, -0.17), withers=(0.35, 0.08), chest=0.092, loin=0.075, rump=0.08, leg=0.042, shin=0.031, ankle=0.023, feet='claw', foot=0.027, flare='#b8f4ff', motion=dict(cadence=2.1))
    white, frost = paint('#eef6fa', 'scale', rough=0.15, edge=0.6), paint('#d8f2ff', 'gem', rough=0.06, emit=0.2)
    b.body(neck=((0.38, 0.17, 0.065), (0.45, 0.225, 0.048), (0.52, 0.24, 0.042)), tail=((0.33, -0.25, 0.05), (0.24, -0.35, 0.036), (0.13, -0.38, 0.026), (0.07, -0.32, 0.016), (0.05, -0.2, 0.003)), tail_x=(0, 0.02, 0.1, 0.2, 0.28), dress=[b.scales([ice, white], 0.019, pattern=lambda p, n: 1 if n[1] < -0.1 or math.sin(p[2] * 40) > 0.6 else 0, lift=0.22), lambda o, t: crystals(b, frost, 0.1)])
    b.head(0.052, 0.12, long=1.5, wide=0.62, tip=0.4, deep=0.72, drop=0.1, ear=None, eye='#7af4ff', glow=2.6, slit=True, eye_r=0.16, nose=None, teeth=6, fang=0.32, gape=0.3, tongue='#5a8ac0', mouth='#1a3a5a', brow=1.3, horn='swept', horn_mat=frost, thick=0.24)
    P, r = b.P, b.r
    b.fig.add(kit.join([crystal(P(q * 0.7, -0.05 - 0.25 * i, -0.1), (q * 1.0, 0.1 - 0.3 * i, -1.0), r * (0.9 - 0.2 * i), r * 0.13, 5) for q in (-1, 1) for i in range(3)], 'cheeks'), frost, 'head', detail=0.9)
    b.wings(paint('#a8d8f0', 'gem', rough=0.2, wash=0.6, edge=0.6, emit=0.08), ice, 'raised', 0.84, tatter=0.35, scallop=0.32, claw='#e8f4fa')
    b.done()


@recipe('mire_drake')
def mire_drake():
    b = Beast('mire_drake', '#565a30', k=1.12, height=0.72, base=0.43, kind='scale', hide_kw=dict(rough=0.28), claw='#2a2418', hip=(0.24, -0.16), withers=(0.24, 0.09), chest=0.1, loin=0.092, rump=0.088, wide=1.1, sprawl=0.05, x=0.07, fore='lizard', hind='lizard', leg=0.047, shin=0.036, ankle=0.028, feet='web', foot=0.024, toe=0.8, flare='#a8e070', motion=dict(cadence=2.0))
    moss, dark = paint('#7a6a38', 'scale', rough=0.3), paint('#2f3a22', 'scale', rough=0.25)
    b.body(neck=((0.28, 0.17, 0.076), (0.32, 0.235, 0.06), (0.37, 0.27, 0.05)), tail=((0.22, -0.25, 0.06), (0.14, -0.35, 0.046), (0.07, -0.37, 0.034), (0.045, -0.27, 0.022), (0.035, -0.14, 0.004)), tail_x=(0, 0.03, 0.12, 0.24, 0.3), dress=[b.scales([b.hide, moss, dark], 0.019, pattern=lambda p, n: 2 if math.sin(p[2] * 30 + 3 * math.sin(p[0] * 20)) * math.sin(p[1] * 30) > 0.3 else 1 if math.sin(p[0] * 40 + p[2] * 50) > 0.5 else 0), b.crest(dark, 0.16, -0.22, 10, long=0.04, r=0.013, back=0.8)])
    b.head(0.056, 0.2, long=1.45, wide=0.7, tip=0.46, deep=0.75, drop=0.2, ear=None, eye='#c8f04a', glow=2.0, slit=True, nose=None, teeth=5, fang=0.4, gape=0.42, horn='nub', horn_mat='#5a4e30', thick=0.22, tongue='#6a8a3a')
    P, r = b.P, b.r
    b.fig.add(tube([P(0, 0.12, 1.55), P(0, 0.16, 1.98), P(0, -0.25, 2.2), P(0, -0.62, 2.1)], [r * 0.36, r * 0.32, r * 0.17, r * 0.02], seg=10), paint('#5a4e30', 'bone'), 'head', detail=0.9)
    for x, z, L in ((0.18, 1.8, 0.9), (-0.22, 1.5, 0.65), (0.05, 2.0, 0.5)):
        b.fig.ghost(tube([P(x, -0.75, z), P(x, -0.8 - L * 0.5, z + 0.05), P(x, -0.85 - L, z + 0.05)], [r * 0.07, r * 0.05, r * 0.11], seg=7), '#8ac850', 'jaw', top='#c8f08a', alpha=0.75, glow=0.4)
    b.wings(paint('#6a6a3c', 'leather', rough=0.35, wash=0.9), paint('#3a3a22', 'skin'), 'raised', 0.78, tatter=0.4, scallop=0.3)
    b.done()


@recipe('fenlord_dragon')
def fenlord_dragon():
    b = Beast('fenlord_dragon', '#4a5028', k=1.45, height=1.05, base=0.45, tris=12000, boss=True, kind='scale', claw='#1c1a10', hip=(0.31, -0.16), withers=(0.33, 0.08), chest=0.13, loin=0.115, rump=0.112, wide=1.02, deep=1.05, x=0.085, sprawl=0.03, leg=0.064, shin=0.05, ankle=0.04, feet='claw', foot=0.034, toe=0.8, flare='#b8e060', motion=dict(cadence=1.1, stride=0.28, heavy=0.7))
    k = b.k
    brown, moss, hornm = paint('#5a4a2a', 'scale', edge=0.6), paint('#6f8a34', 'fur', edge=0.6), paint('#7a7048', 'bone', wash=0.95, edge=0.6)
    b.body(neck=((0.37, 0.14, 0.094), (0.43, 0.2, 0.072), (0.5, 0.215, 0.06)), tail=((0.29, -0.23, 0.078), (0.17, -0.28, 0.064), (0.08, -0.26, 0.05), (0.05, -0.15, 0.036), (0.035, -0.02, 0.022), (0.03, 0.09, 0.005)), tail_x=(0, 0.04, 0.13, 0.22, 0.265, 0.27), dress=[b.scales([b.hide, brown], 0.02, pattern=lambda p, n: int(math.sin(p[2] * 22 + p[0] * 9) * math.sin(p[1] * 25) > 0.2)), b.crest(hornm, 0.2, -0.24, 11, long=0.06, r=0.019, back=0.7, rows=(-0.026, 0.026)), b.warts(moss, 0.015, 0.028, lambda p, n: n[1] > 0.45 and math.sin(p[0] * 17 + 1) * math.sin(p[2] * 15) > 0.0, sq=0.55, detail=0.9)])
    b.fig.add(b.tail_run(lambda p, d, r, t: spike(add(p, (0, r * 0.75, 0)), add((0, 1, 0), mul(d, 0.8)), 0.05 * k * (1.1 - 0.6 * t), 0.016 * k * (1.1 - 0.5 * t), 5), 10, 0.05, 0.92), hornm, weights=b.near, detail=0.9)
    b.head(0.06, 0.18, long=1.55, wide=0.76, tip=0.55, deep=0.75, drop=0.12, ear=None, eye='#d8f05a', glow=2.6, slit=True, eye_r=0.15, brow=1.6, nose=None, teeth=7, fang=0.42, gape=0.36, horn=[(0.55, 0.55, -0.1), (1.1, 0.95, -0.5), (1.45, 0.85, -0.05), (1.4, 0.75, 0.55)], horn_mat=hornm, thick=0.34, ridges=7)
    P, r = b.P, b.r
    drape = [tube([P(q * x, y, z), P(q * (x + 0.05), y - 0.45, z + 0.02), P(q * x, y - L, z)], [r * 0.1, r * 0.09, r * 0.01], seg=6) for q in (-1, 1) for x, y, z, L in ((1.0, 0.85, -0.45, 1.0), (1.25, 0.88, -0.3, 0.75), (1.4, 0.8, 0.05, 0.6), (0.4, -0.75, 1.1, 0.7), (0.45, -0.7, 0.6, 0.9))]
    b.fig.add(kit.join(drape, 'moss'), moss, 'head', detail=0.9)
    b.wings(paint('#5a5230', 'leather', wash=0.95, edge=0.5, vary=0.15), paint('#3a3820', 'skin'), 'raised', 0.74, tatter=0.4, scallop=0.32, arm=0.022)
    b.done()


@recipe('marsh_hydra')
def marsh_hydra():
    b = Beast('marsh_hydra', '#5e7034', k=1.25, height=0.98, base=0.45, tris=8300, kind='scale', claw='#2a2418', hip=(0.26, -0.17), withers=(0.28, 0.06), chest=0.125, loin=0.112, rump=0.108, wide=1.12, x=0.09, sprawl=0.04, fore='lizard', hind='lizard', leg=0.058, shin=0.046, ankle=0.037, feet='claw', foot=0.032, flare='#c8f070', motion=dict(cadence=1.4, stride=0.35, heavy=0.4))
    k, fig = b.k, b.fig
    dark, pale = paint('#36441f', 'scale', edge=0.5), paint('#b0a868', 'scale', wash=0.7)
    necks = {}
    for n, q, w, y, z in (('B', 1, 0.17, 0.56, 0.23), ('C', -1, 0.17, 0.56, 0.23), ('D', 1, 0.3, 0.43, 0.2), ('E', -1, 0.3, 0.43, 0.2)):
        necks[n] = [b.S(q * 0.045, 0.33, 0.1), b.S(q * w * 0.62, 0.36 + (y - 0.4) * 0.4, 0.14), b.S(q * w * 1.05, y - 0.06, z - 0.08), b.S(q * w, y + 0.01, z)]

    def more(t):
        for n, p in necks.items():
            b.bone('neck' + n, 'torso', p[0], p[2])
            b.bone('head' + n, 'neck' + n, p[3], add(p[3], b.S(0, 0, 0.1)))
            b.bone('jaw' + n, 'head' + n, add(p[3], b.S(0, -0.015, 0.03)), add(p[3], b.S(0, -0.03, 0.12)))
            fine = [kit.F(x) for x in kit._spline([kit.V(x) for x in p], 5)]
            m = len(fine) - 1
            for i in range(m):
                r = lambda j: (0.056 - 0.022 * j / m) * k
                t.add(limb(fine[i], fine[i + 1], r(i), r(i + 1), rings=4), 'neck' + n)
    b.body(extra=more, neck=((0.36, 0.13, 0.07), (0.47, 0.17, 0.05), (0.58, 0.15, 0.042), (0.68, 0.19, 0.038)), tail=((0.24, -0.25, 0.07), (0.14, -0.34, 0.054), (0.06, -0.33, 0.04), (0.045, -0.22, 0.026), (0.035, -0.08, 0.004)), tail_x=(0, 0.03, 0.13, 0.25, 0.32), dress=[b.scales([b.hide, dark, pale], 0.02, pattern=lambda p, n: 2 if n[1] < -0.35 or (p[1] > 0.38 * k and n[2] > 0.72) else 1 if math.sin(p[2] * 26 + p[1] * 14) > 0.55 else 0), b.crest(dark, 0.08, -0.22, 8, long=0.045, r=0.015, back=0.7)])
    fig.add(b.tail_run(lambda p, d, r, t: spike(add(p, (0, r * 0.75, 0)), add((0, 1, 0), mul(d, 0.8)), 0.042 * k * (1.1 - 0.6 * t), 0.014 * k, 5), 9, 0.05, 0.92), dark, weights=b.near, detail=0.7)
    look = dict(long=1.45, wide=0.66, tip=0.42, deep=0.7, drop=0.1, ear=None, eye='#ffc83a', glow=2.0, slit=False, nose=None, nostrils=False, teeth=4, fang=0.42, tongue='#a02838', brow=1.3, detail=0.62)
    b.head(0.04, 0.12, gape=0.35, horn='nub', horn_mat='#8a8050', thick=0.24, **look)
    for i, (n, p) in enumerate(necks.items()):
        q = 1 if p[3][0] > 0 else -1
        P = beast_head(fig, add(p[3], b.S(0, 0.008, 0.022)), 0.037 * k, b.hide, 'head' + n, 'jaw' + n, pitch=0.1, yaw=q * (0.2 + 0.14 * (i > 1)), gape=(0.55, 0.3, 0.4, 0.6)[i], seed=i + 2, **look)
        horns(fig, P, 0.037 * k, HORNS['nub'], 0.24, paint('#8a8050', 'bone'), bone='head' + n, detail=0.5)
    b.done()


@recipe('jade_lindworm')
def jade_lindworm():
    jade, em = paint('#2f9a62', 'scale', rough=0.22, wash=0.7, edge=0.6), paint('#0f6a48', 'scale', rough=0.22, wash=0.7, edge=0.6)
    f = snake('jade_lindworm', [jade, em], lambda row, a: 1 if row % 10 < 4 or abs(a) < 0.3 else 0, belly='#c8d0a0', eye='#ffb02a', thick=1.95, rise=0.6, head=0.062, height=0.86, base=0.45, turns=1.75, R0=0.3, scale=0.019, open_=0.6, brow=1.7, flat=0.85, tris=8300, flare='#7af0a8')
    P, r = f.P, f.r
    bone = paint('#e0d4a8', 'bone', wash=0.9, edge=0.6)
    horns(f, P, r, [(0.5, 0.55, 0.15), (0.75, 1.0, -0.4), (0.85, 1.05, -1.2), (0.75, 1.5, -1.9)], 0.24, bone, ridges=6)
    n = len(f.path)
    spine = []
    for i in range(int(n * f.m) + 2, n - 3, 2):  # the neck's crest
        p, d = f.path[i], kit.norm(kit.sub(f.path[i + 1], f.path[i - 1]))
        back = kit.norm(kit.sub((0, 0.3, -1), mul(d, d[1] * 0.3 - d[2])))
        for q in (-1, 0, 1):
            e = kit.norm(add(back, (q * 0.55, 0, 0)))
            spine.append(spike(add(p, mul(e, f.radius(i) * 0.9)), add(e, mul(d, -0.5)), 0.075 if q == 0 else 0.045, 0.012, 5))
    f.add(kit.join(spine, 'crest'), bone, weights=f.w, detail=1.4)
    c = min(f.path[int(n * f.m):], key=lambda p: abs(p[1] - 0.3))
    legs = f.skin('forelegs', jade, voxel=0.0055, detail=1.2)
    for s, q in (('L', 1), ('R', -1)):  # two stout arms ending in claws
        a, m, e = add(c, (q * 0.055, 0.02, 0.0)), add(c, (q * 0.17, -0.02, 0.03)), add(c, (q * 0.16, -0.055, 0.17))
        f.bone('arm' + s, 'torso', a, m)
        f.bone('fore' + s, 'arm' + s, m, e)
        legs.add(ball(a, 0.06), 'arm' + s)
        legs.add(limb(a, m, 0.052, 0.038, bulge=0.008), 'arm' + s)
        legs.add(limb(m, e, 0.038, 0.027), 'fore' + s)
        nails = []
        for t in (-0.7, 0, 0.7):
            d = kit.norm((math.sin(t), -0.35, math.cos(t)))
            tip = add(e, mul(d, 0.055))
            legs.add(limb(e, tip, 0.02, 0.014), 'fore' + s)
            nails.append(tube([tip, add(tip, mul(d, 0.024)), add(tip, add(mul(d, 0.04), (0, -0.024, 0)))], [0.012, 0.009, 0.0008], seg=6))
        f.add(kit.join(nails, 'claws'), paint('#1a1a14', 'bone', edge=0.7), 'fore' + s, detail=0.8)
    f.finish()


# ---------------------------------------------------------------- faces on wings


@recipe('grim_manticore')
def grim_manticore():
    b = Beast('grim_manticore', '#c08a3c', k=1.3, height=0.98, base=0.45, tris=8300, kind='fur', claw='#1c1410', hip=(0.33, -0.16), withers=(0.36, 0.08), chest=0.115, loin=0.092, rump=0.095, leg=0.052, shin=0.039, ankle=0.032, feet='paw', foot=0.038, flare='#ffc060', motion=dict(cadence=1.7, attack='bite'))
    k, fig = b.k, b.fig
    dark, plate, ivory = paint('#5a2f16', 'fur', edge=0.6), paint('#7a3a1c', 'bone', rough=0.3, edge=0.7), paint('#efe4c4', 'bone')
    tail = ((0.35, -0.24, 0.042), (0.4, -0.34, 0.036), (0.52, -0.38, 0.033), (0.64, -0.33, 0.03), (0.69, -0.23, 0.026))
    b.body(neck=((0.42, 0.15, 0.09), (0.47, 0.19, 0.075)), tail=tail, dress=[b.fur(long=0.026)])
    seg = b.tail_run(lambda p, d, r, t: kit.aim(kit.lathe([(r * 0.8, -r * 0.75), (r * 1.18, -r * 0.3), (r * 1.2, r * 0.2), (r * 0.85, r * 0.8)], seg=12), d, p), 9, 0.08, 0.97)
    fig.add(seg, plate, weights=b.near, detail=1.3)
    e, c = b.tail_pts[-1], b.tail_pts[-2]
    d = kit.norm(kit.sub(e, c))
    fig.add(ball(add(e, mul(d, 0.02)), 0.043 * k, sq=(1, 0.95, 1.1)), plate, 'tail3', detail=0.8)
    barbs = []
    for i in range(16):
        y = 1 - 1.5 * (i + 0.5) / 16
        rr = math.sqrt(max(0, 1 - y * y))
        a = i * 2.39996
        v = kit.norm(add(mul(d, y), (math.cos(a) * rr, math.sin(a) * rr * 0.9, 0)))
        barbs.append(spike(add(add(e, mul(d, 0.02)), mul(v, 0.036 * k)), v, 0.085 * k, 0.0095 * k, 6))
    fig.add(kit.join(barbs, 'barbs'), ivory, 'tail3', detail=1.4)
    # a man's grim face in a lion's mane
    at = add(b.at, b.S(0, 0.035, 0.045))
    J = dict(head=at)
    from lib.anatomy import head as human_head
    r = 0.074 * k
    skin = paint('#b0703c', 'skin', wash=0.9, edge=0.4)
    human_head(fig, J, skin, dict(r=r, age=0.9, jaw=1.25, chin=1.1, nose=1.0, nose_w=1.4, brow=1.9, cheek=1.2, mouth=1.1, ears=None, eyes='#ffd03a', eye_glow=1.8, eye_r=0.9), bone='head')
    P = hu.on_head(J, r)
    mane = []
    for ringi, (R, L, n) in enumerate(((0.95, 0.9, 17), (1.0, 1.25, 19), (0.9, 1.5, 17))):
        for i in range(n):
            a = (i + 0.5 * (ringi % 2)) / n * 6.283
            z = 0.12 - 0.42 * ringi
            x, y = math.sin(a), math.cos(a)
            mane.append(tube([P(x * R * 0.85, y * R * 0.9, z), P(x * (R + L * 0.45), y * (R + L * 0.45) - 0.05, z - 0.1), P(x * (R + L * 0.7), y * (R + L * 0.65) - 0.35 * L, z - 0.45 - 0.1 * ringi)], [r * 0.2, r * 0.22, r * 0.015], seg=6))
    fig.add(kit.fuse(mane, voxel=0.0055, relax=1), dark, 'head', detail=1.6)
    beard = [tube([P(x, -0.55, 0.85 - 0.4 * abs(x)), P(x * 1.1, -1.1, 1.0 - 0.4 * abs(x)), P(x * 0.7, -1.75 + 0.5 * abs(x), 0.95 - 0.3 * abs(x))], [r * 0.16, r * 0.2, r * 0.012], seg=6) for x in (-0.75, -0.5, -0.25, 0, 0.25, 0.5, 0.75)]
    fig.add(kit.fuse(beard, voxel=0.005, relax=1), dark, 'head', detail=0.9)
    fig.add(kit.join([spike(P(q * 0.24, -0.42, 1.0), (0, -1, 0.12), r * 0.36, r * 0.075, 6) for q in (-1, 1)] , 'fangs'), ivory, 'head', detail=0.7)
    horns(fig, P, r, HORNS['swept'], 0.24, paint('#2a1d16', 'bone', edge=0.6), ridges=6)
    b.wings(paint('#7a4a26', 'leather', wash=0.9, edge=0.5), paint('#5a3218', 'skin'), 'raised', 0.76, scallop=0.24)
    b.done()


@recipe('slatefeather_harpy')
def slatefeather_harpy():
    f = Folk('slatefeather_harpy', 0.78, 0.3, '#b09a88', pose='claws', broad=0.88, legs=1.0, lift=0.15, kneeY=0.365, ankleY=0.2, tall=1.08, flare='#ffd86a', armR=(-0.2, 0.35), foreR=(-0.9, 0.1), armL=(-0.2, 0.35), foreL=(-0.9, 0.1), motion=dict(plan='flyer', drop=0.14, attack='claw', cadence=2.0))
    f.claw = '#d8a83a'
    slate, dark, down = paint('#4a4642', 'cloth', edge=0.7), paint('#2c2a2c', 'cloth', edge=0.7), paint('#6a625a', 'cloth', edge=0.6)
    f.body(arm=0.66, leg=0.72, belly=0.62, muscle=0.8, hands=('claw', 'claw'), feet='none')
    gold = paint('#d8a83a', 'scale', wash=0.9)
    J, k = f.J, f.k
    from families.wings import feather
    plume = []
    for row in range(5):  # a feathered bodice, hips and thighs
        for i in range(15):
            a = (i + 0.5 * (row % 2)) / 15 * 6.283
            y = lerp(J['chest'], J['hip'], row / 3.2)[1] + 0.045 * k
            R = f.sw * (0.98 - 0.08 * row if row < 2 else 0.84)
            plume.append(feather((math.sin(a) * R, y, J['chest'][2] * 0.6 + math.cos(a) * R * 0.8), kit.norm((math.sin(a) * 0.25, -1, math.cos(a) * 0.2)), 0.1 * k, 0.024 * k, (math.sin(a), 0, math.cos(a))))
    f.fig.add(kit.join(plume, 'bodice'), down, 'torso', detail=1.4)
    for s, q in (('L', 1), ('R', -1)):
        hp, kn, an = J['hip' + s], J['knee' + s], J['ankle' + s]
        th = []
        for row in range(4):
            c = lerp(hp, kn, row / 3.4)
            for i in range(9):
                a = (i + 0.5 * (row % 2)) / 9 * 6.283
                R = f.leg_r * (1.2 - 0.12 * row)
                th.append(feather(add(c, (math.sin(a) * R, 0, math.cos(a) * R)), kit.norm((math.sin(a) * 0.3, -1, math.cos(a) * 0.3)), 0.085 * k, 0.022 * k, (math.sin(a), 0, math.cos(a))))
        f.fig.add(kit.join(th, 'thigh'), slate, 'leg' + s, detail=1.0)
        f.fig.add(kit.join([kit.aim(kit.ring((0, 0, 0), f.leg_r * (0.62 - 0.03 * i), 0.006, seg=12, flat=1.6), kit.norm(kit.sub(an, kn)), lerp(kn, an, 0.3 + 0.1 * i)) for i in range(7)], 'scutes'), gold, 'shin' + s, detail=0.5)
        toes, nails = [ball(an, 0.026 * k)], []
        for t, L in ((-0.6, 0.075), (0.0, 0.085), (0.6, 0.075), (math.pi, 0.055)):
            d = (math.sin(t), -0.45, math.cos(t))
            e = add(an, mul(d, L * k))
            toes.append(limb(an, e, 0.018 * k, 0.012 * k))
            nails.append(tube([e, add(e, add(mul(d, 0.025 * k), (0, 0.004, 0))), add(e, add(mul(d, 0.03 * k), (0, -0.035 * k, 0)))], [0.012 * k, 0.009 * k, 0.0008], seg=6))
        f.fig.add(kit.fuse(toes, 0.004, 1), gold, 'shin' + s, detail=1.0)
        f.fig.add(kit.join(nails, 'talons'), paint('#e8c04a', 'bone', edge=0.8, rough=0.3), 'shin' + s, detail=0.9)
        wings.feathered(f.fig, s, (q * f.sw * 0.5, J['shoulderL'][1] - 0.01, -f.sw * 0.55), 0.86, (dark, slate, down), 'raised', n=(8, 8), long=0.33)
    tail = [feather((x * 0.02, J['hip'][1] - 0.01, -0.06), kit.norm((x * 0.18, -0.75, -0.8)), 0.22 * k, 0.034 * k, (0, 0.7, -0.7)) for x in (-2, -1, 0, 1, 2)]
    f.fig.add(kit.join(tail, 'tail'), dark, 'hips', detail=1.0)
    f.head(age=0.6, jaw=0.85, chin=1.1, nose=1.7, nose_w=0.75, brow=1.4, cheek=1.4, ears='point', ear=0.6, eyes='#ffc83a', eye_glow=2.0)
    f.hair('#35302e', 'wild', 1.15, wind=0.5)
    f.done()
