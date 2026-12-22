"""json/items_05.json: dragons, the dragonfolk, the acid bird, the four orbs and three oddities."""

import math
import random

from families import dragon as dr, hafted, humanoid as hu, magic, serpent, weapons, wings
from families.arachnid import hanging
from families.beast import Beast
from families.folk import Folk
from families.heads import HORNS
from families.shapes import crystal, cut_gem, hull, rivets, spike
from families.wings import feather
from lib import kit, surface
from lib.anatomy import plinth
from lib.figure import Figure
from lib.kit import add, ball, lathe, lerp, limb, mul, ring, sheet, tube
from lib.mats import paint
from recipes import recipe
from recipes.coiled_04 import neck_up
from recipes.elves_04 import collar as high_collar
from recipes.folk_04 import tail
from recipes.vaults_05 import bolt, tower

HALF = math.pi / 2

# ---------------------------------------------------------------- dragons


@recipe('gloamwing_dragon')
def gloamwing_dragon():
    hide, violet = paint('#1c1822', 'scale', rough=0.6, edge=0.55), paint('#3a2a52', 'scale', rough=0.55, edge=0.6)
    b = Beast('gloamwing_dragon', hide, k=1.35, height=1.08, base=0.45, tris=12000, boss=True, claw='#0c0a10', hip=(0.34, -0.17), withers=(0.36, 0.08), chest=0.092, loin=0.066, rump=0.078, sag=-0.02, leg=0.043, shin=0.031, ankle=0.022, feet='claw', foot=0.028, toe=1.1, flare='#c8a8ff', motion=dict(cadence=1.7))
    bone = paint('#4a3f5a', 'bone', wash=0.95, edge=0.8)
    b.body(neck=((0.41, 0.17, 0.062), (0.5, 0.22, 0.046), (0.57, 0.225, 0.04)), tail=((0.33, -0.25, 0.046), (0.23, -0.35, 0.034), (0.11, -0.38, 0.026), (0.06, -0.3, 0.018), (0.05, -0.16, 0.012), (0.07, -0.05, 0.003)), tail_x=(0, 0.03, 0.12, 0.22, 0.29, 0.31), dress=[b.scales([hide, violet], 0.019, pattern=lambda p, n: int(math.sin(p[2] * 24 + p[1] * 11) > 0.35), lift=0.3), b.crest(bone, 0.2, -0.24, 13, long=0.075, r=0.011, back=1.1)])
    b.head(0.05, 0.2, skull=(0.78, 0.7, 1.2), long=1.8, wide=0.52, tip=0.3, deep=0.66, drop=0.14, ear=None, eye='#d8b8ff', glow=1.8, eye_r=0.14, nose=None, teeth=8, fang=0.42, gape=0.38, brow=1.7, horn=[(0.45, 0.6, -0.1), (0.6, 0.95, -0.9), (0.75, 0.9, -1.8), (0.7, 1.35, -2.6)], horn_mat=bone, thick=0.22, ridges=7)
    P, r = b.P, b.r
    b.fig.add(kit.join([tube([P(q * 0.62, -0.25 - 0.18 * i, 0.0), P(q * 0.95, -0.3 - 0.25 * i, -0.5), P(q * 1.0, -0.25 - 0.3 * i, -1.0)], [r * 0.11, r * 0.09, 0.0008], seg=6) for q in (-1, 1) for i in range(3)], 'barbs'), bone, 'head', detail=0.6)
    b.wings(paint('#2a2038', 'leather', wash=0.9, edge=0.6, vary=0.15), bone, 'raised', 0.95, tatter=0.3, scallop=0.4, arm=0.018)
    rnd = random.Random(4)
    for i in range(9):  # shadow smokes off its back and feet
        x, z = rnd.uniform(-0.12, 0.12), rnd.uniform(-0.28, 0.12)
        p = b.S(x, 0.36 if i % 3 else 0.05, z)
        b.fig.ghost(tube([p, add(p, (x * 0.3, 0.06, -0.05)), add(p, (-x * 0.2, 0.12, -0.12)), add(p, (x * 0.4, 0.2, -0.17))], [0.01, 0.03, 0.02, 0.001], seg=8, samples=4), '#2a1a3e', 'torso' if i % 3 else 'hips', top='#7a5aa8', alpha=0.35, glow=0.08)
    b.done()


@recipe('fortress_dragon')
def fortress_dragon():
    iron, dark = paint('#565b62', 'metal', rough=0.42, edge=0.9, vary=0.1), paint('#34363c', 'metal', rough=0.48, edge=0.85)
    b = Beast('fortress_dragon', dark, k=1.45, height=1.08, base=0.45, tris=12000, boss=True, claw='#1a1a1e', hip=(0.31, -0.16), withers=(0.33, 0.08), chest=0.14, loin=0.122, rump=0.12, x=0.09, sprawl=0.035, leg=0.07, shin=0.058, ankle=0.047, feet='claw', foot=0.038, toe=0.75, flare='#ffb04a', motion=dict(cadence=1.0, stride=0.26, heavy=0.7))
    k, fig = b.k, b.fig
    bright = paint('#aab0b8', 'metal', rough=0.28)
    def armour(o, tree):
        plates, studs = [], []
        for row in range(8):  # great bolted plates lap over the back
            z = 0.15 - 0.057 * row
            for j in (-2, -1, 0, 1, 2):
                a = j * 0.55
                hit = surface.cast(tree, b.S(math.sin(a) * 0.5, 0.34 + math.cos(a) * 0.5, z), kit.norm((-math.sin(a), -math.cos(a), 0)))
                if not hit:
                    continue
                p, n = hit
                d = kit.norm(add((0, 0, -1), mul(n, n[2])))
                s = kit.F(kit.V(d).cross(kit.V(n)))
                w, L = 0.043 * k, 0.085 * k
                fn = lambda u, v, p=p, n=n, d=d, s=s: add(p, add(add(mul(s, (u - 0.5) * 2 * w * (1 - 0.25 * v ** 3)), mul(d, (v - 0.35) * L)), mul(n, 0.008 + 0.022 * v - 0.02 * (2 * u - 1) ** 2)))
                plates.append(sheet(fn, 6, 6, 0.012))
                studs += [fn(u, 0.75) for u in (0.18, 0.82)]
        fig.add(kit.join(plates, 'plates'), iron, weights=b.near, detail=2.4)
        fig.add(rivets(studs, 0.0075), bright, weights=b.near, detail=0.3)

    b.body(neck=((0.38, 0.15, 0.1), (0.45, 0.2, 0.08), (0.5, 0.21, 0.068)), tail=((0.29, -0.23, 0.085), (0.17, -0.29, 0.07), (0.09, -0.26, 0.055), (0.06, -0.14, 0.042), (0.05, -0.01, 0.03)), tail_x=(0, 0.04, 0.14, 0.23, 0.27), dress=[b.scales([dark], 0.034, lift=0.08, long=1.1), armour])
    fig.add(b.tail_run(lambda p, d, r, t: kit.aim(lathe([(r * 1.02, -r * 0.8), (r * 1.25, r * 0.3), (r * 0.95, r * 0.5)], seg=14), mul(d, -1), p), 8, 0.05, 0.95), iron, weights=b.near, detail=1.0)
    e = b.tail_pts[-1]
    fig.add(kit.join([ball(e, 0.05 * k, sub=3)] + [spike(e, v, 0.095 * k, 0.017 * k, 6) for v in ((1, 0, 0), (-1, 0, 0), (0, 1, 0), (0, 0, 1), (0.7, 0.7, 0.3), (-0.7, 0.7, 0.3))], 'mace'), iron, 'tail3', detail=0.7)
    b.head(0.066, 0.12, skull=(0.84, 0.7, 1.15), cheek=0.7, long=1.9, wide=0.72, tip=0.5, deep=0.72, drop=0.1, ear=None, mat=iron, eye='#ffb03a', glow=2.8, eye_r=0.13, nose=None, teeth=6, fang=0.36, gape=0.26, brow=2.0, horn=[(0.5, 0.5, -0.3), (0.8, 0.8, -1.0), (0.95, 0.75, -1.8), (1.0, 0.95, -2.3)], horn_mat=dark, thick=0.34, ridges=5)
    P, r = b.P, b.r
    fig.add(kit.join([spike(P(0, 0.3 - 0.13 * i, 1.1 + 0.5 * i), (0, 1, 0.25), r * (0.6 + 0.25 * i), r * 0.24, 6) for i in range(3)], 'snout'), dark, 'head', detail=0.8)
    fig.add(rivets([P(q * x, y, z) for q in (-1, 1) for x, y, z in ((0.55, 0.62, 0.5), (0.78, 0.35, 0.25), (0.7, -0.05, 0.9), (0.62, -0.1, 1.2))], r * 0.1), bright, 'head', detail=0.3)
    b.wings(paint('#4a4d54', 'metal', rough=0.5, edge=0.8, vary=0.14), paint('#8a9098', 'metal', rough=0.34, edge=0.8), 'raised', 0.76, tatter=0.0, scallop=0.12, arm=0.027)
    b.done()


@recipe('mercury_dragon')
def mercury_dragon():
    chrome, pale = paint('#eef3f8', 'metal', rough=0.24, edge=0.5, wash=0.45), paint('#d4e0ec', 'gem', rough=0.08, edge=0.6, wash=0.5)
    b = Beast('mercury_dragon', chrome, k=1.32, height=1.08, base=0.45, tris=12000, boss=True, claw='#eef4fa', hip=(0.33, -0.17), withers=(0.35, 0.08), chest=0.09, loin=0.07, rump=0.078, sag=0.01, leg=0.041, shin=0.03, ankle=0.021, feet='claw', foot=0.026, toe=1.0, flare='#eaf6ff', motion=dict(cadence=1.8, stride=0.4))
    k, fig = b.k, b.fig
    b.body(neck=((0.41, 0.17, 0.064), (0.5, 0.235, 0.05), (0.6, 0.225, 0.042), (0.665, 0.215, 0.038)), tail=((0.33, -0.25, 0.05), (0.22, -0.34, 0.04), (0.09, -0.34, 0.031), (0.05, -0.2, 0.023), (0.045, -0.03, 0.016), (0.06, 0.12, 0.004)), tail_x=(0, 0.05, 0.17, 0.29, 0.31, 0.24), dress=[b.scales([chrome, pale], 0.021, pattern=lambda p, n: int(n[1] < -0.2 or math.sin(p[2] * 34 + p[1] * 20) > 0.75), lift=0.14, long=1.6)])
    fin = lambda u, v: (lambda t: b.S(0, 0.445 + 0.02 * math.cos(t * 5) + 0.062 * v * math.sin(u * math.pi) ** 0.6, 0.12 - 0.34 * t - 0.05 * v))(u)
    fig.add(sheet(fin, 24, 5, 0.007), pale, weights=b.near, detail=0.9)  # one long rippling fin
    b.head(0.05, 0.16, skull=(0.76, 0.68, 1.2), long=1.75, wide=0.5, tip=0.3, deep=0.62, drop=0.08, ear=None, eye='#fff6e8', glow=2.0, eye_r=0.17, nose=None, teeth=5, fang=0.24, gape=0.2, brow=1.1, horn=[(0.4, 0.65, -0.1), (0.5, 0.95, -0.9), (0.55, 0.85, -1.8), (0.7, 1.1, -2.7)], horn_mat=pale, thick=0.17, ridges=0)
    P, r = b.P, b.r
    for q in (-1, 1):  # quicksilver whiskers and cheek fins
        fig.add(tube([P(q * 0.3, -0.12, 1.75), P(q * 0.9, -0.05, 1.5), P(q * 1.35, -0.35, 0.8), P(q * 1.5, -0.2, 0.1)], [r * 0.075, r * 0.065, r * 0.05, 0.0008], seg=6), pale, 'head', detail=0.6)
        fig.add(sheet(lambda u, v: P(q * (0.75 + 0.75 * v), 0.35 - 0.7 * u + 0.25 * v, 0.05 - 1.15 * v * math.sin(u * math.pi) ** 0.5), 8, 6, r * 0.08), chrome, 'head', detail=0.7)
    b.wings(paint('#c4d2e0', 'gem', rough=0.12, edge=0.6, wash=0.6), pale, 'raised', 0.93, tatter=0.0, scallop=0.36, arm=0.016)
    drops = [ball(b.S(x, 0.014, z), s, sq=(1.2, 0.45, 1.2), sub=3) for x, z, s in ((0.2, 0.17, 0.022), (-0.22, 0.05, 0.03), (0.05, 0.27, 0.017), (-0.13, -0.27, 0.024), (0.25, -0.13, 0.015))]
    fig.add(kit.join(drops, 'beads'), pale, 'base', detail=0.5)
    b.done()


@recipe('crowned_golddrake')
def crowned_golddrake():
    fig = Figure('crowned_golddrake', height=1.12, base_r=0.45, tris=12000, boss=True, motion=dict(plan='dragon', cadence=1.1, stride=0.34, heavy=0.65, flare='#ffcf5a'))
    plinth(fig, 'monster')
    gold, bright = paint('#a87a2a', 'metal', rough=0.36, edge=0.85, vary=0.1), paint('#e0b04a', 'metal', rough=0.24, edge=0.7)
    dr.dragon(fig, k=1.03, hide=gold, plates=bright, belly=paint('#ecd48a', 'metal', rough=0.34, edge=0.5), wing=paint('#8a4a1c', 'leather', wash=0.85, edge=0.55, vary=0.12), horn=bright, claw=paint('#3a2410', 'bone', edge=0.8), glow='#ffa81e', cracks=False, seed=9, horns='swept', wing_ribs=4)
    at = mul((0, 0.8, 0.24), 1.03)
    P = lambda x, y, z: add(at, mul((x, y, z), 1.03))
    crown = []
    for i in range(9):  # a crown that grew there
        a = (i - 4) * 0.36
        x, z = math.sin(a) * 0.052, -0.012 - (1 - math.cos(a)) * 0.05
        crown.append(tube([P(x, 0.045 - 0.012 * abs(i - 4) * 0.4, z + 0.01), P(x * 1.5, 0.1 + 0.006 * (4 - abs(i - 4)), z - 0.03), P(x * 1.7, 0.16 + 0.016 * (4 - abs(i - 4)), z - 0.02)], [0.013, 0.0095, 0.0008], seg=7))
    fig.add(kit.join(crown, 'crown'), bright, 'head', detail=1.6)
    for q in (-1, 1):
        fig.add(tube([P(q * 0.05, 0.03, -0.03), P(q * 0.105, 0.05, -0.1), P(q * 0.145, 0.02, -0.14), P(q * 0.17, 0.075, -0.13)], [0.019, 0.015, 0.0105, 0.0008], seg=9), bright, 'head', detail=0.8)
    fig.add(cut_gem(P(0, 0.062, 0.07), 0.013, rot=(0.5, 0, 0)), paint('#ff5a1e', 'glow', emit=1.8), 'head', detail=0.4)
    fig.finish()


# ---------------------------------------------------------------- dragonfolk


def drac(name, size, scales, belly, second=None, pose='claws', broad=1.1, horn='swept', horn_c='#1c1612', thick=0.26, eyes='#ffc21a', claw='#1a1512', tail_r=1.0, tail_pts=None, long=1.1, wide=0.68, cover=False, scale_size=1.0, kind='scale', skin_kw=None, body=None, head=None, **kw):
    """A dragon that walks upright: muzzle, tail, talons, scales from crown to heel."""
    kw = {**neck_up(size), **kw}
    f = Folk(name, size, kw.pop('base', 0.36), scales, kind, pose=pose, broad=broad, skin_kw={**dict(wash=0.75, edge=0.5, rough=0.35), **(skin_kw or {})}, **kw)
    f.claw = claw
    deep, plate = paint(second or scales, kind, wash=0.6, edge=0.6, rough=0.32), paint(belly, 'scale', wash=0.75, rough=0.35)
    f.deep, f.plates = deep, plate
    J, k = f.J, f.k

    def dress(o, tree):
        lay, bars = [[], []], []
        s = 0.021 * k * scale_size
        front = lambda p, n: n[2] > 0.35 and abs(p[0]) < f.sw * 0.62 and J['hip'][1] - 0.02 < p[1] < J['neck'][1]
        for i, (p, n) in enumerate(surface.spread(o, s * 0.8, f.rnd, lambda p, n: not front(p, n) and p[1] > 0.05 * k and min(kit.dist(p, J['handL']), kit.dist(p, J['handR'])) > 0.045 * k)):
            lay[int(math.sin(p[1] * 60) * math.sin(p[0] * 50 + p[2] * 40) > 0.25)].append(surface.scale_plate(p, n, surface.along((0, -1, -0.12), n), s, s * 1.4, 0.13))
        for g, m in zip(lay, (f.skin, deep)):
            if g:
                f.fig.add(kit.join(g, 'scales'), m, 'root', detail=0)
        for i in range(16):
            y = J['hip'][1] + i * (J['neck'][1] - J['hip'][1] - 0.02) / 16
            pts = [h[0] for h in (surface.cast(tree, (x * f.sw * 0.56, y, J['chest'][2] + f.sw * 1.3), (0, 0, -1)) for x in (-1, -0.5, 0, 0.5, 1)) if h]
            if len(pts) == 5:
                bars.append(tube([add(p, (0, 0, -0.002)) for p in pts], [0.006 * k, 0.0125 * k, 0.0135 * k, 0.0125 * k, 0.006 * k], seg=8, samples=2))
        f.fig.add(kit.join(bars, 'belly'), plate, 'torso', detail=0)
    b = {**dict(arm=1.0, leg=1.05, belly=0.82, muscle=0.95, neck=1.35, hands=('claw', 'claw'), feet='claw'), **(body or {})}
    if cover:
        f.hands(b['hands'][0], b['hands'][1], r=1.1, neck=1.3, arm=0.95)
    else:
        f.body(dress=dress, **b)
    t = tail_pts or [(0, 0.0, -0.05), (0.01, -0.09, -0.14), (0.05, -0.23, -0.21), (0.13, -0.32, -0.2), (0.21, -0.345, -0.1), (0.235, -0.335, 0.0)]
    n = len(t)
    rad = [0.062 * tail_r * (1 - i / (n - 0.6)) ** 0.8 + 0.004 for i in range(n)]
    f.tail, f.tail_rad = tail(f, t, rad, f.skin, 1.2), 0.062 * tail_r
    f.tail_bone = lambda p: 'tail%d' % (1 + min(2, min(range(n), key=lambda i: kit.dist(f.tail[i], p)) * 3 // n))
    f.muzzle(r=0.063 * k ** 0.75, pitch=0.12, at=(0, 0.006 * k, 0.012 * k), **{**dict(skull=(0.82, 0.74, 1.15), cheek=0.8, long=long * 1.42, wide=wide * 0.86, tip=0.34, deep=0.7, drop=0.1, ear=None, eye=eyes, glow=2.2, slit=True, eye_r=0.15, eye_at=(0.56, 0.3, 0.66), nose=None, teeth=5, fang=0.24, gape=0.2, brow=1.5), **(head or {})})
    if horn:
        f.horns(horn, horn_c, thick, ridges=6)
    crest = []
    for i in range(4):  # scutes down the nape
        crest.append(spike(f.P(0, 0.9 - 0.42 * i, -0.45 - 0.22 * i), (0, 0.55, -1), f.r * 0.42, f.r * 0.13, 5))
    for q in (-1, 1):  # swept spines at the hinge of the jaw
        crest += [spike(f.P(q * 0.62, 0.05 - 0.3 * i, -0.05), (q * 0.55, -0.1 - 0.2 * i, -1), f.r * (0.85 - 0.15 * i), f.r * 0.15, 6) for i in range(3)]
    f.fig.add(kit.join(crest, 'nape'), deep, 'head', detail=0.7)
    return f


def tail_spikes(f, mat, n=8, long=0.05, r=0.012, up=(0, 1, -0.2)):
    line = serpent.smooth_path(f.tail, 6)
    out = {}
    for i in range(n):
        j = int((0.12 + 0.8 * i / n) * (len(line) - 1))
        s = 1 - 0.55 * i / n
        out.setdefault(f.tail_bone(line[j]), []).append(spike(add(line[j], (0, f.tail_rad * 0.75 * (1 - i / n) ** 0.8, 0)), up, long * f.k * s, r * f.k * s, 6))
    for bone, o in out.items():
        f.fig.add(kit.join(o, 'spikes'), mat, bone, detail=0.4)


def throat(f, color, emit=1.8, slits=3):
    """Light between the plates of the neck."""
    n = f.J['neck']
    f.fig.add(kit.join([tube([add(n, (q * 0.012, -0.004 + 0.018 * i, 0.044 * f.k)), add(n, (q * 0.03 * f.k, 0.002 + 0.018 * i, 0.034 * f.k)), add(n, (q * 0.042 * f.k, 0.008 + 0.018 * i, 0.014 * f.k))], [0.001, 0.0062, 0.001], seg=6) for q in (-1, 1) for i in range(slits)], 'vents'), paint(color, 'glow', emit=emit), 'torso', detail=0.5)


@recipe('jetscale_draconian')
def jetscale_draconian():
    f = drac('jetscale_draconian', 0.9, '#1b1c22', '#3a4450', '#0e0f13', broad=1.08, horn='swept', horn_c='#0f0d10', thick=0.28, eyes='#4ae8ff', flare='#4ae8ff', skin_kw=dict(rough=0.14), motion=dict(cadence=1.9, attack='claw'))
    throat(f, '#4ae8ff', 2.6, 4)
    f.belt('#2a1c14', 'iron', h=1.4)
    f.loincloth('#2a1c14', 'leather', long=0.17, tatter=0.0, belt=None)
    e = f.tail[-1]
    f.fig.add(kit.join([tube([e, add(e, add(mul(d, 0.035), (0, 0.012, 0))), add(e, add(mul(d, 0.075), (0, -0.01, 0)))], [0.013, 0.01, 0.0008], seg=7) for d in ((0.2, 0.3, 1), (-0.7, 0.2, 0.8), (0.9, 0.2, 0.6))], 'tailclaw'), paint('#c8d0d8', 'bone', edge=0.6), 'tail3', detail=0.6)
    f.done()


@recipe('rimescale_draconian')
def rimescale_draconian():
    f = drac('rimescale_draconian', 0.9, '#dfe8f0', '#a8d0ea', '#b4d8f0', pose='hang', broad=1.32, horn=None, eyes='#5ad0ff', tail_r=1.35, wide=0.76, claw='#a8c8dc', flare='#b8f0ff', skin_kw=dict(rough=0.2), base=0.37, armR=(-0.2, 0.5), foreR=(-0.7, 0.2), armL=(-0.2, 0.5), foreL=(-0.7, 0.2), motion=dict(attack='slam', cadence=1.5), body=dict(arm=1.15, leg=1.15))
    ice = paint('#c8f0ff', 'gem', rough=0.06, emit=0.25)
    P, r = f.P, f.r
    f.fig.add(kit.join([crystal(P(x * 0.55, 0.62 - 0.12 * abs(x), -0.15 - 0.3 * abs(x)), (x * 0.75, 1, -0.75), r * (1.7 - 0.45 * abs(x)), r * 0.2, 5) for x in (-1.6, -0.8, 0, 0.8, 1.6)] + [crystal(P(q * 0.75, -0.15 - 0.3 * i, -0.1), (q, 0.1 - 0.25 * i, -0.7), r * (0.85 - 0.2 * i), r * 0.14, 5) for q in (-1, 1) for i in range(2)], 'crest'), ice, 'head', detail=1.2)
    for s, q in (('L', 1), ('R', -1)):
        f.fig.add(kit.join([crystal(add(f.J['shoulder' + s], (q * 0.02 * i, 0.03, 0.01 - 0.03 * i)), (q * (0.3 + 0.4 * i), 1, -0.3), 0.075, 0.013, 5) for i in range(3)], 'spurs'), ice, 'arm' + s, detail=0.5)
    tail_spikes(f, ice, 7, 0.06, 0.013)
    dark = paint('#23262e', 'cloth', edge=0.5)
    f.loincloth(dark, 'cloth', long=0.26, tatter=0.4, belt=None)
    f.fig.add(ring(add(f.J['hip'], (0, 0.03, 0)), f.sw * 0.86, 0.02, sq=0.86, seg=32, flat=1.8), dark, 'hips', detail=0.6)
    f.done()


@recipe('cinderscale_draconian')
def cinderscale_draconian():
    f = drac('cinderscale_draconian', 0.95, '#a81c18', '#e8842a', '#7a1210', broad=1.32, horn='up', horn_c='#15100e', thick=0.34, eyes='#ffb01e', tail_r=1.2, wide=0.78, flare='#ff7a2a', base=0.38, scale_size=1.2, motion=dict(attack='claw', heavy=0.3), body=dict(arm=1.2, leg=1.15, muscle=1.3, chest=1.08))
    black = paint('#15100e', 'bone', edge=0.6)
    tail_spikes(f, black, 10, 0.095, 0.017)
    for s, q in (('L', 1), ('R', -1)):
        f.fig.add(kit.join([spike(add(lerp(f.J['elbow' + s], f.J['hand' + s], t), (q * f.arm_r * 0.5, 0.01, -f.arm_r * 0.6)), (q * 0.6, 0.5, -1), 0.05, 0.012, 6) for t in (0.15, 0.4, 0.65)], 'spurs'), black, 'fore' + s, detail=0.4)
    f.loincloth('#2a1512', 'leather', long=0.18, tatter=0.7, belt='#1a0f0c')
    f.done()


@recipe('mossfang_draconian')
def mossfang_draconian():
    f = drac('mossfang_draconian', 0.88, '#1f7a42', '#a8b85a', '#5a6a2a', pose='claws', broad=0.92, horn=[(0.4, 0.7, 0.1), (0.55, 1.15, -0.5), (0.7, 1.2, -1.4), (0.95, 1.6, -2.1)], horn_c=paint('#a8702e', 'metal', rough=0.36, edge=0.8), thick=0.2, eyes='#d8ff3a', tail_r=0.8, long=1.35, wide=0.58, flare='#a8ff3a', hunch=0.045, crouch=0.035, stance=0.045, skin_kw=dict(rough=0.16), motion=dict(cadence=2.3, attack='claw'), body=dict(arm=0.78, leg=0.85, belly=0.64), tail_pts=[(0, 0.0, -0.05), (0.0, -0.04, -0.17), (-0.03, -0.12, -0.27), (-0.13, -0.17, -0.3), (-0.22, -0.13, -0.24), (-0.25, -0.03, -0.18), (-0.21, 0.03, -0.16)])
    throat(f, '#c8ff2a', 2.4, 4)
    f.fig.add(sheet(lambda u, v: f.P(0, 0.95 * math.cos(0.1 + u * 1.7) + 0.5 * v * math.sin(u * math.pi) * (1 - 0.25 * abs(math.sin(u * 14))), -0.15 - 0.95 * math.sin(0.1 + u * 1.7) - 0.45 * v), 18, 5, f.r * 0.08), f.deep, 'head', detail=0.7)
    e = f.tail[-1]
    f.fig.add(tube([e, add(e, (0.02, 0.05, 0.0)), add(e, (0.06, 0.07, 0.015))], [0.012, 0.0095, 0.0008], seg=8), paint('#a8702e', 'metal', rough=0.36), 'tail3', detail=0.4)
    f.straps('#3a2c1c', cross=False)
    f.loincloth('#3a2c1c', 'leather', long=0.17, tatter=0.8, belt='#2a1e14')
    f.done()


@recipe('violetcrown_draconian')
def violetcrown_draconian():
    f = drac('violetcrown_draconian', 0.96, '#5a2a9a', '#b09ad0', '#38154a', pose='pray', broad=1.02, horn=None, eyes='#d88aff', claw='#e8dcc0', tail_r=0.9, wide=0.6, scale_size=0.8, flare='#d88aff', skin_kw=dict(rough=0.18), motion=dict(cadence=1.6, attack='claw', cast='hands'), body=dict(arm=0.95, leg=1.0, belly=0.75))
    ivory = paint('#e8dcc0', 'bone', wash=0.8, edge=0.5)
    P, r = f.P, f.r
    out = []
    for i in range(7):  # ivory ridges that curl up into a crown
        x = (i - 3) / 3
        out.append(tube([P(x * 0.72, 0.62 - 0.25 * abs(x), 0.4 - 0.55 * abs(x)), P(x * 0.95, 1.05 - 0.15 * abs(x), 0.1 - 0.6 * abs(x)), P(x * 1.05, 1.75 - 0.35 * abs(x), -0.1 - 0.55 * abs(x)), P(x * 0.85, 2.25 - 0.5 * abs(x), 0.15 - 0.5 * abs(x))], [r * 0.17, r * 0.17, r * 0.11, 0.0008], seg=8))
    f.fig.add(kit.join(out, 'crown'), ivory, 'head', detail=1.5)
    f.fig.add(cut_gem(P(0, 0.72, 0.72), r * 0.2, rot=(0.9, 0, 0)), paint('#d88aff', 'glow', emit=1.8), 'head', detail=0.3)
    gold = paint('gold', 'metal', rough=0.28)
    f.bracers('gold', t=(0.65, 0.88))
    f.fig.add(ring(add(f.J['neck'], (0, -0.018, 0.004)), 0.062 * f.k, 0.0085, rot=(0.25, 0, 0), sq=0.95, seg=32, flat=1.8), gold, 'torso', detail=0.6)
    f.loincloth('#2a1540', 'cloth', long=0.3, tatter=0.0, belt=None)
    f.belt('#2a1540', 'gold', gem='#d88aff')
    line = serpent.smooth_path(f.tail, 6)
    f.fig.add(kit.join([kit.aim(ring((0, 0, 0), 0.03 * (1 - 0.18 * i), 0.0065, seg=16, flat=1.7), kit.norm(kit.sub(line[j + 1], line[j - 1])), line[j]) for i, j in enumerate((int(len(line) * 0.66), int(len(line) * 0.75), int(len(line) * 0.84)))], 'rings'), gold, 'tail3', detail=0.4)
    f.done()


@recipe('slatehide_draconian')
def slatehide_draconian():
    f = drac('slatehide_draconian', 0.96, '#6e7276', '#8a8a86', '#4e5256', pose='claws', broad=1.65, horn='nub', horn_c='#4a4a4c', thick=0.42, eyes='#ffd08a', tail_r=1.55, wide=0.9, long=0.85, kind='stone', scale_size=1.6, flare='#d8d0c0', base=0.41, legs=0.86, hunch=0.045, stance=0.045, upper=0.185, fore=0.18, skin_kw=dict(rough=0.6, edge=0.7), motion=dict(attack='slam', heavy=0.65, cadence=1.2), body=dict(arm=1.6, leg=1.5, muscle=1.2, neck=1.9, belly=1.05), head=dict(tip=0.66, brow=2.0, deep=0.9))
    rock = paint('#5a5e62', 'stone', wash=0.95, edge=0.9)
    rnd, J = f.rnd, f.J
    boulder = lambda c, r: hull([add(c, mul(kit.norm((rnd.gauss(0, 1), rnd.gauss(0, 1), rnd.gauss(0, 1))), r * rnd.uniform(0.85, 1.1))) for _ in range(14)])
    for s, q in (('L', 1), ('R', -1)):
        f.fig.add(kit.join([boulder(add(J['shoulder' + s], (q * x, y, z)), r) for x, y, z, r in ((0.01, 0.045, 0.0, 0.05), (0.045, 0.02, 0.025, 0.036), (0.035, 0.025, -0.035, 0.036))], 'rocks'), rock, 'arm' + s, detail=0.7)
        f.fig.add(kit.join([boulder(lerp(J['elbow' + s], J['hand' + s], t), f.arm_r * 1.15) for t in (0.3, 0.62)], 'rocks'), rock, 'fore' + s, detail=0.6)
    f.fig.add(kit.join([boulder(add(lerp(J['hip'], J['neck'], 0.25 + 0.2 * i), (0.02 * (-1) ** i, 0, -f.sw * 0.78)), 0.045) for i in range(4)], 'ridge'), rock, 'torso', detail=0.6)
    e = f.tail[-2]
    f.fig.add(kit.join([boulder(e, 0.055), boulder(add(e, (0.03, 0.0, 0.05)), 0.042)], 'club'), rock, 'tail3', detail=0.5)
    f.loincloth('#4a3a2c', 'leather', long=0.17, tatter=0.6, belt='#2c2018', w=1.05)
    f.done()


@recipe('acidgland_draconian')
def acidgland_draconian():
    f = drac('acidgland_draconian', 0.86, '#e0a81e', '#f0dc8a', '#8a5a1a', pose='guard', broad=0.96, horn=[(0.5, 0.65, 0.05), (0.95, 0.95, -0.3), (1.15, 0.75, -1.0), (0.95, 0.95, -1.65)], horn_c='#3a2214', thick=0.24, eyes='#c8ff2a', tail_r=0.85, wide=0.66, flare='#d8ff3a', stance=0.055, crouch=0.045, hunch=0.03, armR=(-0.75, 0.55), foreR=(-1.6, 0.2), armL=(-0.1, 0.75), foreL=(-0.75, 0.4), skin_kw=dict(rough=0.18), motion=dict(cadence=2.4, attack='claw'), body=dict(arm=0.82, leg=0.92, belly=0.68))
    lime, n, k = paint('#c8f02a', 'glow', emit=1.2), f.J['neck'], f.k
    f.fig.add(kit.join([ball(add(n, (q * x, y, z)), r, sub=3) for q in (-1, 1) for x, y, z, r in ((0.05, 0.004, 0.022, 0.024), (0.057, -0.022, 0.008, 0.018), (0.046, 0.03, 0.012, 0.016), (0.036, -0.022, 0.034, 0.013))], 'glands'), lime, 'torso', detail=0.9)
    spots = paint('#6a3a14', 'scale', rough=0.25)
    J = f.J
    for bone, a, b, r in [(x + s, J[p + s], J[q + s], w) for s in 'LR' for x, p, q, w in (('arm', 'shoulder', 'elbow', f.arm_r), ('fore', 'elbow', 'hand', f.arm_r * 0.85), ('leg', 'hip', 'knee', f.leg_r), ('shin', 'knee', 'ankle', f.leg_r * 0.78))]:
        d = kit.norm(kit.sub(b, a))
        u = kit.norm(kit.F(kit.V(d).cross(kit.V((0.2, 0.3, 0.93)))))
        v = kit.F(kit.V(d).cross(kit.V(u)))
        f.fig.add(kit.join([(lambda m, c: kit.aim(ball((0, 0, 0), f.rnd.uniform(0.008, 0.014), sq=(1, 0.3, 1.2), sub=2), m, c))(add(mul(u, math.cos(t * 2.4)), mul(v, math.sin(t * 2.4))), add(lerp(a, b, 0.1 + 0.085 * t), mul(add(mul(u, math.cos(t * 2.4)), mul(v, math.sin(t * 2.4))), r * 0.96))) for t in range(10)], 'spots'), spots, bone, detail=0)
    f.loincloth('#4a3018', 'leather', long=0.18, tatter=0.5, belt='#2a1c10')
    f.belt('#2a1c10', 'bronze')
    f.done()


@recipe('plumed_drakeguard')
def plumed_drakeguard():
    f = drac('plumed_drakeguard', 0.98, '#6a4a3a', '#a8886a', pose='guard', broad=1.3, horn=None, eyes='#ffc21a', cover=True, tall=1.18, tris=8400, base=0.39, flare='#ffd86a', motion=dict(attack='great', heavy=0.45), body=dict(hands=('fist', 'fist')))
    f.trousers('#2a2c34', 'mail', w=1.1)
    m, gold = f.plate('#66758c', 'gold', w=1.08, shoulders=0.095, spikes=1)
    f.loincloth('#5a1a20', 'cloth', long=0.28, tatter=0.0, belt='#1c1a1e')
    line = serpent.smooth_path(f.tail, 6)
    for i in range(5):  # the tail wears plate as well
        j = int((0.1 + 0.17 * i) * (len(line) - 1))
        d = kit.norm(kit.sub(line[j + 1], line[j - 1]))
        r = 0.066 * (1 - 0.14 * i)
        f.fig.add(kit.aim(lathe([(r * 0.95, 0.03), (r * 1.18, 0.0), (r * 1.22, -0.028)], seg=18), mul(d, -1), line[j]), m if i % 2 == 0 else gold, f.tail_bone(line[j]), detail=0.4)
    P, r = f.P, f.r
    cap = lathe([(0, 1.24), (0.55, 1.12), (0.98, 0.68), (1.12, 0.1), (1.04, 0.1), (0.9, 0.6), (0, 1.12)], seg=32)
    kit.transform(cap, scale=r, at=P(0, 0.08, -0.1))
    f.fig.add(cap, m, 'head', detail=1.1)
    f.fig.add(kit.join([ring(P(0, 0.2, -0.1), r * 1.12, r * 0.08, seg=34, flat=1.6), tube([P(0, 0.25, 0.98), P(0, 0.1, 1.35), P(0, 0.02, 1.7)], [r * 0.13, r * 0.12, r * 0.03], seg=7)], 'rim'), gold, 'head', detail=0.7)
    f.horns('swept', '#1c1612', 0.27)
    f.fig.add(hu.crest_plume(P, r), paint('#b0242c', 'fur', grain=0.8, edge=0.6, vary=0.12), 'head', detail=1.4)
    f.hold('R', weapons.sword(0.68, 0.082, thick=0.018, guard='flared', guard_w=0.19, pommel='wheel', grip=0.15, fit=paint('gold', 'metal', rough=0.3)), (0.45, 0, 0))
    f.hold('L', tower('#66758c', 'gold', 'gold', 0.3, 0.5, 'bands'), (0, 0.45, 0), at=(0.03, -0.02, 0.06))
    f.done()


def flame_orb(parts, top, col, gem_r=0.036, metal='bronze'):
    m = paint(metal, 'metal', rough=0.32)
    c = add(top, (0, 0.05, 0))
    parts += [(cut_gem(c, gem_r, depth=1.1), paint(col, 'glow', emit=2.4), 0.8), (kit.join([tube([add(top, (0, -0.02, 0)), add(c, (math.cos(a) * 0.055, -0.01, math.sin(a) * 0.055)), add(c, (math.cos(a + 0.5) * 0.04, 0.05, math.sin(a + 0.5) * 0.04)), add(c, (math.cos(a + 0.8) * 0.05, 0.095, math.sin(a + 0.8) * 0.05))], [0.011, 0.012, 0.009, 0.0008], seg=8) for a in (0, 1.57, 3.14, 4.71)], 'flames'), m, 1.0)]


@recipe('embercirclet_scorcher')
def embercirclet_scorcher():
    f = drac('embercirclet_scorcher', 0.93, '#8a2a1a', '#e0a04a', pose='staff', cover=True, horn='up', horn_c='#1c1412', thick=0.24, eyes='#ffa01e', tall=1.12, flare='#ff8a2a', body=dict(hands=('fist', 'claw')))
    f.robe('#7a1614', trim='bronze', under='#1c1416', open_front=0.6, cuff=0.07, hang=0.09, folds=9, belt='#1c1416', flames=True, tabard='#1c1416')
    black, bronze = paint('#2a2226', 'metal', rough=0.45, edge=0.85), paint('bronze', 'metal', rough=0.34)
    for i in range(3):  # charred lames over the shoulders
        for s, q in (('L', 1), ('R', -1)):
            sh = f.J['shoulder' + s]
            f.fig.add(sheet(lambda u, v: add(sh, (q * (0.0 + 0.045 * i + 0.055 * v), 0.045 - 0.022 * i - 0.035 * v * v + 0.012 * math.sin(u * math.pi) + 0.012 * abs(math.sin(u * math.pi * 3)) * v, (u - 0.5) * (0.15 - 0.015 * i))), 14, 5, 0.008), black if i % 2 == 0 else bronze, 'arm' + s, detail=0.6)
    f.mantle('#2a1c1c', r=0.1, drop=0.045, points=9, jag=0.03, trim='bronze')
    f.circlet('bronze', points=9, rise=0.4)
    hot = paint('#ff7a1e', 'glow', emit=2.6)
    f.fig.add(kit.join([ball(f.P(math.sin(a) * 1.08, 0.5, math.cos(a) * 1.08 - 0.06), f.r * 0.1, sub=2) for a in (-1.0, -0.5, 0, 0.5, 1.0)], 'embers'), hot, 'head', detail=0.4)
    f.fig.add(kit.join([kit.aim(ring((0, 0, 0), f.r * (0.24 - 0.04 * i), f.r * 0.045, seg=12), (q * 0.2, 1, 0), f.P(*(lambda p: (q * p[0], p[1], p[2]))(lerp(HORNS['up'][1], HORNS['up'][2], 0.1 + 0.45 * i)))) for q in (-1, 1) for i in range(2)], 'hornbands'), hot, 'head', detail=0.4)
    L = 0.9
    parts, top, at = magic.shaft(L, 0.0135, '#3a2a20', 0.006, 5, f.grip_at(L))
    parts[0] = (parts[0][0], paint('#5a3a22', 'metal', rough=0.55, vary=0.3, edge=0.8), 1.0)
    flame_orb(parts, top, '#ff8a1e', 0.038)
    f.staff(parts)
    f.done()


@recipe('stormscript_draconian')
def stormscript_draconian():
    f = drac('stormscript_draconian', 0.94, '#4a5a8a', '#a8b8d0', pose='staff', cover=True, horn=[(0.45, 0.65, 0.0), (0.75, 1.1, -0.5), (0.6, 1.55, -1.0), (0.95, 2.05, -1.3)], horn_c='#c8d4e0', thick=0.22, eyes='#9af0ff', tall=1.14, flare='#8ae8ff', cape=(0.86, -0.1), body=dict(hands=('fist', 'open')))
    f.robe('#262a66', trim='silver', under='#8a98b8', open_front=0.55, cuff=0.085, hang=0.13, folds=8, flare=1.1, belt='#8a98b8', sash='#8ae8ff')
    fn, w, rnd = f.robe_fn, f.robe_w, f.rnd
    glow, silver = paint('#9af0ff', 'glow', emit=1.8), paint('silver', 'metal', rough=0.22)
    bolts = []
    for i in range(9):  # lightning stitched into the skirts
        u = (0.12 + 0.76 * i / 8)
        pts = [fn(u + 0.022 * (-1) ** j, 0.55 + 0.4 * j / 6) for j in range(7)]
        bolts.append(tube([mul3(p, 1.02) for p in pts], [0.001] + [0.0048] * 5 + [0.001], seg=5, samples=1))
    f.fig.add(kit.join(bolts, 'bolts'), glow, weights=w, detail=0.6)
    f.mantle('#8a98b8', r=0.125, drop=0.06, points=7, jag=0.045, trim='silver')
    J, sw = f.J, f.sw
    for i, a0 in enumerate((2.6, 3.0, 3.5)):  # streamers in a wind of its own
        L = 0.36 - 0.05 * i
        f.fig.add(sheet(lambda u, v: (math.sin(a0) * (0.07 + L * v), J['chest'][1] + 0.02 - 0.05 * i + 0.04 * math.sin(v * 6 + i) + (u - 0.5) * 0.05 * (1 - 0.6 * v), math.cos(a0) * (0.08 + L * v)), 4, 18, 0.006), paint('#262a66', 'cloth', edge=0.6), 'torso', detail=0.7)
    f.circlet('silver', gem='#9af0ff')
    f.fig.add(kit.join([spike(f.P(q * 0.5, 0.45, 0.88), (q * 0.35, 1, 0.1), f.r * 0.75, f.r * 0.11, 6) for q in (-1, 1)], 'points'), glow, 'head', detail=0.4)
    L = 0.86
    parts = hafted.polearm(lambda y, fit: [], L, 0.011, '#b8c0cc', kind='bone', fit=silver, collars=(0.3, 0.7, 0.95), grip_at=f.grip_at(L))
    y = L * (1 - f.grip_at(L))
    parts += [(kit.join([tube([(0, y, 0), (0, y + 0.1, 0), (0, y + 0.23, 0)], [0.013, 0.0135, 0.0006], seg=8)] + [tube([(0, y + 0.015, 0), (q * 0.05, y + 0.045, 0), (q * 0.062, y + 0.11, 0), (q * 0.05, y + 0.175, 0)], [0.011, 0.0115, 0.0095, 0.0006], seg=8) for q in (-1, 1)], 'trident'), silver, 1.3), (ball((0, y + 0.03, 0), 0.0235, sub=3), glow, 0.5), (kit.join([bolt((q * 0.055, y + 0.15, 0), (0, y + 0.2, 0), rnd, 0.0045, 4, 0.012) for q in (-1, 1)], 'arcs'), glow, 0.4)]
    f.staff(parts)
    f.done()


def mul3(p, k):
    return (p[0] * k, p[1], p[2] * k)


@recipe('ringrune_shifter')
def ringrune_shifter():
    f = drac('ringrune_shifter', 0.9, '#2a8a8a', '#b8e0d0', pose='staff', cover=True, broad=0.9, horn=None, eyes='#ffe07a', tail_r=0.8, tall=1.12, flare='#ffd86a', body=dict(hands=('fist', 'open')), armL=(-0.55, 0.75), foreL=(-1.2, 0.5), head=dict(long=1.0, wide=0.6), motion=dict(cadence=1.9))
    f.robe('#1f7a7e', trim='gold', under='#5a2a8a', open_front=0.8, cuff=0.075, hang=0.1, folds=8, belt='#5a2a8a', width=0.96)
    violet, gold = paint('#5a2a8a', 'cloth', edge=0.55), paint('gold', 'metal', rough=0.28)
    J, sw = f.J, f.sw
    # one side longer than the other: a violet drape from the left shoulder to the right knee
    y0, y1 = J['shoulderL'][1] + 0.015, 0.16

    def drape(u, v):
        a = -0.35 + 2.3 * u - 1.0 * v
        R = sw * (0.98 + 0.55 * v * v)
        return (math.sin(a) * R * (1.0 if v > 0.1 else 0.96), y0 - (y0 - y1) * v * (0.62 + 0.38 * u) - 0.03 * (1 - u) * (1 - v), J['chest'][2] * (1 - v) + math.cos(a) * R * 0.92)
    f.fig.add(sheet(drape, 26, 22, 0.007), violet, weights=lambda p: {'torso': 1} if p[1] > J['waist'][1] else {'hips': 1}, detail=1.2)
    f.fig.add(tube([drape(i / 26, 1.0) for i in range(27)], 0.005, seg=6, samples=1), gold, 'hips', detail=0.5)
    f.hood(violet, peak=0.45, open_=1.0, trim='gold', size=1.12)
    rune = paint('#ffd24a', 'glow', emit=1.8)

    def runering(c, axis, R, bone):
        """A ring of light with runes standing on it."""
        out = [kit.aim(ring((0, 0, 0), R, 0.0042, seg=34, rseg=6), axis, c)]
        for i in range(8):
            a = i / 8 * 6.283
            s = kit.join([tube([(0, -0.013, 0), (0, 0.013, 0)], 0.0028, seg=4, samples=1), tube([(0, 0.012, 0), (0.009, 0.004, 0), (0, -0.004, 0)] if i % 2 else [(-0.008, 0.0, 0), (0.008, 0.008, 0)], 0.0026, seg=4, samples=1)])
            kit.transform(s, rot=(0, a, 0), at=(math.sin(a) * R, 0, math.cos(a) * R))
            out.append(kit.aim(s, axis, c))
        f.fig.add(kit.join(out, 'runes'), rune, bone, detail=0.9)
    for s in 'LR':
        a, b = J['elbow' + s], J['hand' + s]
        d = kit.norm(kit.sub(b, a))
        for t, R in ((0.35, 0.07), (0.8, 0.058)) if s == 'L' else ((0.5, 0.066),):
            runering(lerp(a, b, t), d, R, 'fore' + s)
    L = 0.86
    parts, top, at = magic.shaft(L, 0.0115, '#8a6a9a', 0.014, 7, f.grip_at(L))
    wood = parts[0][1]
    parts.append((tube([top, add(top, (0.02, 0.06, 0)), add(top, (0.0, 0.125, 0.01)), add(top, (-0.055, 0.135, 0.015)), add(top, (-0.07, 0.085, 0.015)), add(top, (-0.04, 0.06, 0.01))], [0.0115, 0.0115, 0.0105, 0.009, 0.007, 0.001], seg=9, samples=5), wood, 1.0))
    parts.append((ball(add(top, (-0.025, 0.09, 0.01)), 0.0165, sub=3), rune, 0.5))
    parts += [(kit.transform(ring((0, 0, 0), R, 0.0036, seg=30, rseg=6), at=add(top, (0, y, 0)), rot=(0.25, 0, 0.2)), rune, 0.6) for y, R in ((-0.03, 0.045), (-0.09, 0.036))]
    f.staff(parts)
    f.done()


@recipe('blindlight_annihilator')
def blindlight_annihilator():
    f = drac('blindlight_annihilator', 1.04, '#38405e', '#8a90b0', pose='hurl', cover=True, broad=1.22, horn=[(0.55, 0.6, 0.0), (0.95, 1.05, -0.35), (1.15, 1.8, -0.35), (0.85, 2.5, 0.0)], horn_c='#d8a83a', thick=0.25, eyes='#ffffff', tall=1.3, tris=8400, base=0.39, flare='#b85aff', cape=(0.95, -0.12), body=dict(hands=('fist', 'claw')), motion=dict(attack='overhead', cast='staff', heavy=0.4), head=dict(glow=5.0, slit=False))
    f.robe('#151c42', trim='gold', under='#0c0f24', open_front=0.55, cuff=0.08, hang=0.1, folds=9, belt='#0c0f24', tabard='#1f2a5e', tab_trim='gold')
    navy, gold = paint('#1f2a5e', 'metal', rough=0.32, edge=0.8), paint('gold', 'metal', rough=0.26)
    hu.plate_torso(f.fig, f.J, navy, gold, w=1.08)
    for s in 'LR':
        f.pauldron(s, navy, gold, r=0.088, lames=3, spikes=1)
    high_collar(f, '#151c42', high=0.13, wide=0.1, span=4.2, trim='gold', points=3)
    f.cape('#151c42', long=1.0, trim='gold')
    f.fig.add(ball(add(f.J['chest'], (0, 0.03, f.sw * 0.98)), 0.021, sub=3), paint('#ffffff', 'glow', emit=2.5), 'torso', detail=0.4)
    rod = [(limb((0, -0.17, 0), (0, 0.17, 0), 0.0165, 0.0155, seg=14), paint('#2a2440', 'metal', rough=0.3), 0.6), (kit.join([kit.aim(ring((0, 0, 0), 0.0195, 0.0065, seg=16), (0, 1, 0), (0, y, 0)) for y in (-0.16, -0.06, 0.06, 0.16)], 'rings'), gold, 0.6), (kit.join([crystal((x * 0.012, 0.16, z * 0.012), kit.norm((x * 0.3, 1, z * 0.3)), L, r, 6) for x, z, L, r in ((0, 0, 0.23, 0.036), (1, 0.3, 0.15, 0.022), (-1, 0.4, 0.16, 0.022), (0.1, -1, 0.14, 0.022), (0.3, 1, 0.12, 0.019))], 'crystal'), paint('#a84aff', 'glow', emit=2.0), 1.4), (crystal((0, -0.165, 0), (0, -1, 0), 0.075, 0.017, 6), paint('#a84aff', 'glow', emit=1.6), 0.4)]
    f.hold('R', rod, (0.15, 0, 0))
    f.done()


@recipe('saffron_drakemonk')
def saffron_drakemonk():
    f = drac('saffron_drakemonk', 0.91, '#8a6a3a', '#dcc48a', '#6a4a24', pose='guard', broad=1.14, horn='nub', horn_c='#3a2818', thick=0.22, eyes='#ffd86a', wide=0.68, flare='#ffc83a', stance=0.06, crouch=0.04, armR=(-0.35, 0.5), foreR=(-1.75, -0.1), armL=(-1.05, 0.3), foreL=(-1.75, -0.15), motion=dict(cadence=2.1, attack='claw', lean=0.03), body=dict(arm=1.05, leg=1.05, muscle=1.25, belly=0.75, hands=('fist', 'open')))
    saffron, crimson, cord = paint('#e09a1e', 'cloth', edge=0.55), paint('#8a1a1e', 'cloth', edge=0.55), paint('#e8dcc0', 'cloth', edge=0.5, wash=0.9)
    J, sw = f.J, f.sw
    ch, h = J['chest'], J['hip']
    # the wrapped gi: left lapel over right, no sleeves
    on = f.vest(saffron, 'cloth', long=0.2, w=1.03)
    y0, y1 = J['waist'][1], J['shoulderL'][1]
    f.fig.add(kit.join([tube([on(q * (0.62 - 1.0 * t), y1 + 0.012 - (y1 - y0 - 0.005) * t, 1.03) for t in (0, 0.2, 0.4, 0.6, 0.8, 1.0)], 0.0125, seg=8, sq=0.7) for q in (1, -1)], 'lapels'), crimson, 'torso', detail=0.9)
    for s in 'LR':
        hp, kn, an = J['hip' + s], J['knee' + s], J['ankle' + s]
        f.fig.add(limb(add(hp, (0, 0.02, 0)), add(kn, (0, -0.02, 0)), f.leg_r * 1.42, f.leg_r * 1.4), saffron, 'leg' + s, detail=0.8)
        f.fig.add(limb(kn, lerp(kn, an, 0.45), f.leg_r * 1.36, f.leg_r * 0.92), saffron, 'shin' + s, detail=0.6)
        d = kit.norm(kit.sub(an, kn))
        f.fig.add(kit.join([kit.aim(ring((0, 0, 0), f.leg_r * (0.92 - 0.06 * i), 0.0068, seg=18, flat=1.7), add(d, (0.12 * (-1) ** i, 0, 0.1)), lerp(kn, an, 0.42 + 0.1 * i)) for i in range(5)], 'wraps'), crimson, 'shin' + s, detail=0.5)
        a, b = J['elbow' + s], J['hand' + s]
        d = kit.norm(kit.sub(b, a))
        f.fig.add(kit.join([kit.aim(ring((0, 0, 0), f.arm_r * (1.02 - 0.05 * i), 0.0072, seg=18, flat=1.6), add(d, (0.2 * (-1) ** i, 0.1, 0.1)), lerp(a, b, 0.4 + 0.11 * i)) for i in range(6)], 'handwraps'), cord, 'fore' + s, detail=0.7)
        f.fig.add(kit.join([kit.aim(ring((0, 0, 0), f.arm_r * 0.95, 0.0068, seg=16, flat=1.8), add(d, (0.3 * q, 0, 0.2)), add(b, mul(d, 0.008))) for q in (-1, 1)], 'palmwraps'), cord, 'item' + s, detail=0.3)
    w = J['waist']
    f.fig.add(ring(add(w, (0, -0.014, 0)), sw * 0.93, 0.019, sq=0.86, seg=32, flat=1.8), crimson, 'torso', detail=0.7)
    for x, L in ((0.035, 0.22), (0.062, 0.17)):
        f.fig.add(sheet(lambda u, v: (x + (u - 0.5) * 0.03 + 0.02 * v, w[1] - 0.02 - L * v, sw * 0.88 + 0.014 * math.sin(v * 5)), 4, 12, 0.006), crimson, 'hips', detail=0.4)
    f.beads('#5a2a14', n=17, r=0.013, drop=0.1, kind='wood')
    f.done()


# ---------------------------------------------------------------- the acid bird


@recipe('vitriol_shrike')
def vitriol_shrike():
    fig, S = hanging('vitriol_shrike', y=0.47, k=1.4, height=0.95, base=0.31, tris=8300, flare='#c8ff3a', motion=dict(flutter=False, cadence=2.0, attack='bite'))
    black, lime, grey = paint('#1a1c1a', 'cloth', edge=0.7), paint('#a8e01e', 'cloth', edge=0.6, emit=0.1), paint('#4a5248', 'cloth', edge=0.7)
    fig.add(kit.fuse([ball(S(0, 0.0, 0.03), 0.085, sq=(0.95, 0.95, 1.4)), ball(S(0, 0.0, -0.07), 0.06, sq=(0.95, 0.8, 1.4)), limb(S(0, 0.02, 0.06), S(0, 0.05, 0.13), 0.075, 0.062)], 0.006, 2), grey, 'torso', detail=1.0)
    pl = []
    for row in range(7):
        z = 0.1 - 0.035 * row
        for i in range(11):
            a = (i + 0.5 * (row % 2)) / 11 * 6.283
            n = (math.sin(a), math.cos(a), 0.15)
            pl.append((row, feather(S(math.sin(a) * 0.055, 0.005 + math.cos(a) * 0.055, z), kit.norm((math.sin(a) * 0.3, math.cos(a) * 0.25 - 0.2, -1)), 0.095, 0.024, n)))
    fig.add(kit.join([o for r, o in pl if r % 3], 'plumage'), black, 'torso', detail=1.3)
    fig.add(kit.join([o for r, o in pl if r % 3 == 0], 'bands'), lime, 'torso', detail=0.8)
    c, r = S(0, 0.055, 0.145), 0.066
    P = lambda x, y, z: add(c, (x * r, y * r, z * r))
    fig.add(ball(c, r, sq=(0.95, 0.92, 1.1)), grey, 'head', detail=0.9)
    fig.add(kit.join([feather(P(x * 0.45, 0.75 - 0.1 * abs(x), 0.4 - 0.45 * i), kit.norm((x * 0.3, 0.5 - 0.2 * i, -1)), r * 1.15, r * 0.27, (x * 0.3, 1, 0.3)) for i in range(3) for x in (-1, 0, 1)], 'cap'), black, 'head', detail=0.8)
    fig.add(kit.join([tube([P(q * 0.35, 0.18, 0.98), P(q * 0.8, 0.2, 0.55), P(q * 0.95, 0.05, -0.2)], [r * 0.08, r * 0.24, r * 0.05], seg=8) for q in (-1, 1)], 'mask'), black, 'head', detail=0.6)
    beak = paint('#101014', 'gem', rough=0.08, edge=0.6)
    fig.add(tube([P(0, 0.1, 0.75), P(0, 0.15, 1.4), P(0, -0.1, 2.0), P(0, -0.65, 2.1)], [r * 0.46, r * 0.36, r * 0.2, r * 0.01], seg=14, samples=5), beak, 'head', detail=1.0)
    fig.add(tube([P(0, -0.25, 0.7), P(0, -0.45, 1.25), P(0, -0.55, 1.65)], [r * 0.34, r * 0.22, r * 0.02], seg=10), beak, 'jaw', detail=0.7)
    acid = paint('#c8ff2a', 'glow', emit=2.2)
    fig.add(ball(P(0, -0.12, 1.1), r * 0.25, sq=(0.9, 0.5, 1.6), sub=3), acid, 'jaw', detail=0.3)
    fig.add(kit.join([tube([P(x, y, z), P(x, y - L * 0.6, z + 0.03), P(x, y - L, z)], [r * 0.07, r * 0.045, r * 0.12], seg=7) for x, y, z, L in ((0.0, -0.6, 2.08, 0.9), (0.12, -0.5, 1.5, 0.7), (-0.15, -0.45, 1.2, 1.1))], 'acid'), acid, 'head', detail=0.6)
    fig.add(kit.join([ball(P(q * 0.68, 0.26, 0.68), r * 0.17, sub=2) for q in (-1, 1)], 'eyes'), paint('#e8ff4a', 'glow', emit=2.6), 'head', detail=0.4)
    fig.add(kit.join([lathe([(0, 0.006), (s, 0.005), (s * 1.25, 0.0)], c=(x, 0, z), seg=16) for x, z, s in ((0.02, 0.23, 0.035), (-0.12, 0.17, 0.02), (0.13, 0.12, 0.024))], 'puddles'), acid, 'base', detail=0.3)
    for s, q in (('L', 1), ('R', -1)):
        root = S(q * 0.05, 0.035, 0.05)
        shape = ((0.19, 0.12, -0.03), (0.37, 0.24, -0.02), [(0.62, 0.33, -0.1), (0.62, 0.1, -0.14), (0.47, -0.06, -0.14), (0.3, -0.13, -0.1)], (0.03, -0.13, -0.02))
        wings.feathered(fig, s, root, 0.95, (black, lime, black), shape, arm=0.022, n=(9, 9), long=0.34)
        bars = []
        for i in range(7):  # lime bars across the quills
            t = lerp(shape[2][0], shape[2][2], i / 6)
            e = add(root, mul((q * t[0], t[1], t[2]), 0.62))
            bars.append(feather(add(e, (0, 0, 0.018)), kit.norm((q * (0.9 - 0.1 * i), 0.35 - 0.2 * i, -0.15)), 0.075, 0.021, (0, 0, 1)))
        fig.add(kit.join(bars, 'bars'), lime, 'wing' + s, detail=0.7)
        a, b = S(q * 0.03, -0.045, -0.02), S(q * 0.035, -0.105, 0.0)
        e = S(q * 0.037, -0.15, 0.03)
        fig.bone('leg' + s, 'hips', a, b)
        fig.bone('shin' + s, 'leg' + s, b, e)
        fig.add(limb(a, b, 0.036, 0.018), black, 'leg' + s, detail=0.4)
        fig.add(limb(b, e, 0.0125, 0.0105), beak, 'shin' + s, detail=0.3)
        fig.add(kit.join([tube([e, add(e, (math.sin(t) * 0.04, -0.012, math.cos(t) * 0.045)), add(e, (math.sin(t) * 0.055, -0.045, math.cos(t) * 0.06)), add(e, (math.sin(t) * 0.045, -0.075, math.cos(t) * 0.045))], [0.0125, 0.0115, 0.0085, 0.0006], seg=7) for t in (-0.6, 0, 0.6, 3.14)], 'talons'), beak, 'shin' + s, detail=0.9)
    fig.bone('tail1', 'hips', S(0, 0.0, -0.12), S(0, -0.03, -0.25))
    fig.add(kit.join([feather(S(x * 0.012, 0, -0.12), kit.norm((x * 0.15, -0.2, -1)), 0.25 - 0.015 * abs(x), 0.027, (0, 1, -0.2)) for x in (-2, -1, 0, 1, 2)], 'tail'), black, 'tail1', detail=0.8)
    fig.add(kit.join([feather(S(x * 0.022, 0.007, -0.21), kit.norm((x * 0.15, -0.2, -1)), 0.05, 0.024, (0, 1, -0.2)) for x in (-2, -1, 0, 1, 2)], 'tailband'), lime, 'tail1', detail=0.4)
    fig.finish()


# ---------------------------------------------------------------- orbs


def orb(name, y=0.52, height=0.92, base=0.34, tris=8200, flare='#ffb04a', n=0, r=0.2, **motion):
    fig = Figure(name, height=height, base_r=base, tris=tris, motion={**dict(plan='floater', flare=flare, cadence=1.2, drop=0.24), **motion})
    plinth(fig, 'monster')
    fig.bone('hips', None, (0, y - r * 0.5, 0), (0, y, 0))
    fig.bone('head', 'hips', (0, y, 0), (0, y + r * 0.6, 0))
    fig.bone('torso', 'hips', (0, y - r * 0.5, 0), (0, y - r * 0.2, 0))
    fig.socket('head', (0, y, r * 1.3))
    return fig, (0, y, 0)


def ringbone(fig, i, c, R):
    """Rings hang on their own tail bones, so they lag and sway."""
    n = 'tail%d' % i
    fig.bone(n, 'hips', c, add(c, (0, R * 0.6, 0)))
    return n


@recipe('dread_sunheart')
def dread_sunheart():
    fig, c = orb('dread_sunheart', flare='#ffb03a')
    rnd = random.Random(6)
    core = ball(c, 0.165, sub=6)
    kit.noise_displace(core, 0.02, 0.07, seed=3)
    fig.add(core, paint('#ff8a1a', 'glow', emit=1.5, vary=0.35), 'head', detail=1.6)
    streams = {('#fff0a0', 2.4): [], ('#c81e08', 0.9): []}
    for i in range(44):  # currents that wind round the core
        a, b0, w = rnd.uniform(0, 6.283), rnd.uniform(-1.2, 1.2), rnd.uniform(0.35, 0.9)
        pts = [add(c, mul((math.cos(b) * math.sin(a + w * t), math.sin(b), math.cos(b) * math.cos(a + w * t)), 0.168)) for t in (0, 0.33, 0.66, 1) for b in (b0 + 0.22 * math.sin(t * 5 + i),)]
        q = rnd.uniform(0.009, 0.017)
        streams[('#fff0a0', 2.4) if i % 2 else ('#c81e08', 0.9)].append(tube(pts, [0.001, q, q * 0.8, 0.001], seg=7, samples=4))
    for (col, e), o in streams.items():
        fig.add(kit.join(o, 'streams'), paint(col, 'glow', emit=e), 'head', detail=0.8)
    for i, (tilt, R, col, n) in enumerate((((0.35, 0, 0.25), 0.26, '#ff6a14', 11), ((-0.6, 0.0, -0.5), 0.31, '#ffb02a', 9), ((1.25, 0, 0.5), 0.285, '#c81e0a', 10))):
        bone, m, out = ringbone(fig, i + 1, c, R), paint(col, 'glow', emit=1.4), []
        for j in range(n):  # tongues that lick round one after another
            a = j / n * 6.283
            pt = lambda t, rr, y: (math.sin(a + t) * rr, y, math.cos(a + t) * rr)
            out.append(tube([pt(0, R * 0.96, 0), pt(0.32, R * 1.02, 0.006), pt(0.62, R * 1.1, 0.02), pt(0.85, R * 1.25, 0.05), pt(0.88, R * 1.36, 0.095)], [0.006, 0.021, 0.02, 0.013, 0.0008], seg=9, samples=4, sq=0.7))
        fig.add(kit.transform(kit.join(out, 'flames'), rot=tilt, at=c), m, bone, detail=1.3)
    fig.ghost(ball(c, 0.205, sub=4), '#ff5a0a', 'head', top='#ffd86a', alpha=0.25, glow=0.8)
    fig.finish()


@recipe('dread_winterheart')
def dread_winterheart():
    fig, c = orb('dread_winterheart', flare='#c8f8ff')
    rnd = random.Random(5)
    star = []
    for i in range(26):  # a frozen star
        y = 1 - 2 * (i + 0.5) / 26
        rr, a = math.sqrt(1 - y * y), i * 2.39996
        d = (math.cos(a) * rr, y, math.sin(a) * rr)
        star.append(crystal(add(c, mul(d, 0.03)), d, rnd.uniform(0.11, 0.18), 0.026, 5))
    fig.add(kit.join(star, 'star'), paint('#9ae4fa', 'glow', emit=0.95), 'head', detail=1.8)
    fig.ghost(kit.shade_flat(ball(c, 0.19, sub=2)), '#5ab8e8', 'head', top='#e8fcff', alpha=0.35, glow=0.4, flat=True)
    ice = paint('#a8e0f8', 'gem', rough=0.05, edge=0.7, emit=0.22)
    for i, (tilt, R, n, L) in enumerate((((0.25, 0, 0.15), 0.25, 18, 0.18), ((-0.75, 0, 0.55), 0.285, 15, 0.15), ((1.2, 0, -0.35), 0.27, 16, 0.14))):
        bone, out = ringbone(fig, i + 1, c, R), []
        for j in range(n):
            a = j / n * 6.283
            d = (math.sin(a), 0, math.cos(a))
            t = (math.cos(a), 0, -math.sin(a))
            s = L * (1.0 if j % 3 == 0 else 0.62) * rnd.uniform(0.9, 1.1)
            out.append(crystal(mul(d, R - 0.012), kit.norm(add(d, mul(t, 0.75))), s, 0.021, 5))
        out.append(ring((0, 0, 0), R, 0.0085, seg=36, rseg=5))
        fig.add(kit.transform(kit.join(out, 'icicles'), rot=tilt, at=c), ice, bone, detail=1.2)
    for i in range(7):
        a = i / 7 * 6.283
        p = add(c, (math.sin(a) * 0.17, -0.14, math.cos(a) * 0.17))
        fig.ghost(tube([p, add(p, (0.03 * math.cos(a), -0.07, 0.02)), add(p, (-0.02, -0.14, -0.02 * math.sin(a))), add(p, (0.02, -0.22, 0))], [0.02, 0.034, 0.024, 0.001], seg=8, samples=4), '#a8d8f0', 'torso', top='#f4feff', alpha=0.22, glow=0.25)
    fig.finish()


@recipe('dread_rotheart')
def dread_rotheart():
    fig, c = orb('dread_rotheart', flare='#8aff2a', r=0.21)
    R, rnd = 0.215, random.Random(9)
    o = ball(c, R, sub=6)
    kit.noise_displace(o, 0.016, 0.08, seed=8)
    shell = paint('#1c1428', 'gem', rough=0.18, edge=0.8, vary=0.15)
    acid = paint('#8aff1e', 'glow', emit=2.4)
    tree = surface.bvh(o)
    lines = []
    for i in range(11):  # it is splitting: fissures run from a few wounds
        d = kit.norm((rnd.gauss(0, 1), rnd.gauss(0, 1), rnd.gauss(0.25, 1)))
        for j in range(3):
            q, line = d, []
            t = kit.norm((rnd.gauss(0, 1), rnd.gauss(0, 1), rnd.gauss(0, 1)))
            for _ in range(6):
                line.append(surface.nearest(tree, add(c, mul(q, R)))[0])
                t = kit.norm(add(t, (rnd.uniform(-0.7, 0.7), rnd.uniform(-0.7, 0.7), rnd.uniform(-0.7, 0.7))))
                q = kit.norm(add(q, mul(t, 0.17)))
            lines.append(line)
    fig.add(surface.veins(o, lines, 0.011, 0.007), acid, 'head', detail=0.9)
    fig.add(o, shell, 'head', detail=2.0)
    chunks = []
    for i in range(12):  # shards that have come away
        d = kit.norm((rnd.gauss(0, 1), rnd.gauss(0, 1), rnd.gauss(0, 1)))
        p = add(c, mul(d, R * rnd.uniform(1.2, 1.45)))
        s = rnd.uniform(0.016, 0.036)
        chunks.append(hull([add(p, mul(kit.norm((rnd.gauss(0, 1), rnd.gauss(0, 1), rnd.gauss(0, 1))), s * rnd.uniform(0.7, 1.1))) for _ in range(9)]))
    b = ringbone(fig, 1, c, R)
    fig.add(kit.join(chunks, 'shards'), shell, b, detail=0.9)
    fig.add(kit.join([crystal(add(c, mul(d, R * 0.92)), d, L, 0.024, 5) for d, L in (((0.55, 0.8, 0.1), 0.13), ((-0.7, 0.6, 0.2), 0.11), ((0.1, 0.95, -0.4), 0.14), ((-0.85, -0.2, -0.3), 0.1), ((0.9, -0.15, -0.2), 0.11))], 'spurs'), shell, 'head', detail=0.7)
    for i in range(8):  # dark fire trails under it
        a = i / 8 * 6.283
        p = add(c, (math.sin(a) * 0.14, -0.13, math.cos(a) * 0.14))
        bone = 'tail%d' % (2 + i % 4)
        if i < 4:
            fig.bone(bone, 'head', p, add(p, (0, -0.2, 0)))
        fig.ghost(tube([p, add(p, (0.035 * math.sin(a), -0.08, 0.035 * math.cos(a))), add(p, (-0.02 * math.cos(a), -0.17, 0.02 * math.sin(a))), add(p, (0.02 * math.sin(a), -0.28, 0))], [0.035, 0.036, 0.02, 0.001], seg=8, samples=4), '#160a26', bone, top='#5aa81e', alpha=0.6, glow=0.15)
    fig.add(kit.join([tube([add(c, (x, -R * 0.93, z)), add(c, (x, -R * 0.93 - L * 0.6, z)), add(c, (x, -R * 0.93 - L, z))], [0.009, 0.005, 0.0125], seg=7) for x, z, L in ((0.03, 0.05, 0.1), (-0.05, 0.03, 0.14), (0.0, -0.04, 0.08))], 'drips'), acid, 'head', detail=0.4)
    fig.finish()


@recipe('hollow_tesseract')
def hollow_tesseract():
    fig, c = orb('hollow_tesseract', y=0.52, r=0.22, flare='#b88aff', cadence=0.9)
    gold = paint('#c8963a', 'metal', rough=0.28, edge=0.85, vary=0.1)

    def corners(h, rot):
        a, b = rot
        out = []
        for x in (-1, 1):
            for y in (-1, 1):
                for z in (-1, 1):
                    p = (x * h, y * h, z * h)
                    p = (p[0] * math.cos(a) + p[2] * math.sin(a), p[1], -p[0] * math.sin(a) + p[2] * math.cos(a))
                    p = (p[0], p[1] * math.cos(b) - p[2] * math.sin(b), p[1] * math.sin(b) + p[2] * math.cos(b))
                    out.append(add(c, p))
        return out

    def frame(P, r, joint):
        E = [(i, i ^ b) for i in range(8) for b in (1, 2, 4) if i < i ^ b]
        return [limb(P[i], P[j], r, r, seg=6) for i, j in E] + [ball(p, joint, sub=2) for p in P]
    outer, mid, inner = corners(0.165, (0.6, 0.35)), corners(0.105, (0.6, 0.35)), corners(0.055, (1.1, 0.9))
    b1, b2 = ringbone(fig, 1, c, 0.2), ringbone(fig, 2, c, 0.12)
    fig.add(kit.join(frame(outer, 0.0095, 0.017), 'lattice'), gold, b1, detail=1.6)
    fig.add(kit.join(frame(mid, 0.0065, 0.0115), 'lattice'), gold, 'head', detail=1.1)
    fig.add(kit.join([limb(p, q, 0.0048, 0.0048, seg=6) for p, q in zip(outer, mid)], 'diagonals'), gold, 'head', detail=0.8)
    violet, cyan = paint('#a84aff', 'glow', emit=1.8), paint('#4af0ff', 'glow', emit=2.0)
    fig.add(hull(inner), cyan, b2, detail=0.6)
    fig.add(kit.join([limb(p, q, 0.0032, 0.0032, seg=5) for p, q in zip(mid, inner)], 'threads'), violet, 'head', detail=0.5)
    fig.ghost(hull(outer), '#6a2ad8', b1, top='#c89aff', alpha=0.26, glow=0.35, rough=0.04, flat=True)
    fig.ghost(hull(mid), '#1fa8d8', 'head', top='#a8f8ff', alpha=0.38, glow=0.45, flat=True)
    for i, (tilt, R) in enumerate((((0.3, 0, 0.4), 0.3), ((-0.9, 0, 0.3), 0.325))):  # the frames that turn about it
        bone = ringbone(fig, 3 + i, c, R)
        sq = [(math.sin(k * HALF + 0.785) * R, 0, math.cos(k * HALF + 0.785) * R) for k in range(4)]
        o = [limb(sq[k], sq[(k + 1) % 4], 0.0088, 0.0088, seg=6) for k in range(4)] + [kit.shade_flat(ball(p, 0.021, sub=1)) for p in sq]
        fig.add(kit.transform(kit.join(o, 'gimbal'), rot=tilt, at=c), gold, bone, detail=0.8)
        fig.add(kit.transform(kit.join([ball(lerp(sq[k], sq[(k + 1) % 4], 0.5), 0.0145, sub=2) for k in range(4)], 'lamps'), rot=tilt, at=c), (violet, cyan)[i], bone, detail=0.4)
    fig.finish()


# ---------------------------------------------------------------- three oddities


@recipe('hexnail_toe')
def hexnail_toe():
    fig, c = orb('hexnail_toe', y=0.5, r=0.2, height=0.88, base=0.31, flare='#c85aff', attack='slam')
    flesh = paint('#7a6a7e', 'skin', wash=1.0, edge=0.4, rough=0.35, vary=0.22)
    t = fig.skin('toe', flesh, voxel=0.0065, relax=4, detail=2.0)
    P = lambda x, y, z: add(c, (x, y, z))
    t.add(ball(P(0, 0.1, 0.03), 0.165, sq=(1.02, 0.95, 0.9)), 'head')
    t.add(limb(P(0, 0.05, 0.0), P(0, -0.1, -0.03), 0.152, 0.136), 'head')
    t.add(ball(P(0, -0.13, -0.03), 0.142, sq=(1, 0.75, 0.95)), 'head')
    t.add(ball(P(0, 0.05, -0.1), 0.12, sq=(1, 1.1, 0.7)), 'head')  # the fat pad behind

    def dress(o):
        tree = surface.bvh(o)
        for y in (-0.055, -0.075, -0.1):  # creases at the knuckle
            surface.groove(o, [surface.nearest(tree, P(math.sin(a) * 0.3, y + 0.01 * math.sin(a * 3), math.cos(a) * 0.3))[0] for a in [i / 12 * 3.0 - 1.5 for i in range(13)]], 0.009, 0.007)
        rnd = random.Random(4)
        rot = [kit.aim(ball((0, 0, 0), rnd.uniform(0.012, 0.034), sq=(1, 0.14, 1.2), sub=2), n, p) for p, n in surface.spread(o, 0.06, rnd, lambda p, n: not (n[2] > 0.4 and p[1] > c[1] + 0.02))]
        fig.add(kit.join(rot[::2], 'rot'), paint('#4a5a34', 'skin', rough=0.3), 'root', detail=0)
        fig.add(kit.join(rot[1::2], 'bruise'), paint('#4a2a54', 'skin', rough=0.35), 'root', detail=0)
        fig.add(kit.join([tube([surface.nearest(tree, add(P(math.sin(a) * 0.12, -0.02, math.cos(a) * 0.12), (0, 0.05 * j, 0.012 * math.sin(j * 2 + a))))[0] for j in range(4)], [0.001, 0.006, 0.005, 0.001], seg=6) for a in (1.4, 2.0, 2.6, 3.4, 4.1, 4.8)], 'veins'), paint('#5a3a6a', 'skin'), 'root', detail=0)
    t.then(dress)
    nail = lambda u, v, lift=0.0: P(math.sin((u - 0.5) * 2.1) * (0.128 - 0.014 * (1 - v) - 0.03 * v ** 6), 0.02 + 0.165 * v + 0.05 * math.sin(u * math.pi) * v ** 2 + (0.008 * math.sin(u * 23) * (v > 0.93)), 0.058 + math.cos((u - 0.5) * 2.1) * (0.138 + lift) - 0.052 * v ** 2.2 + 0.03 * v)
    horn = paint('#b09a4a', 'bone', wash=1.0, edge=0.7, rough=0.35, vary=0.2)
    fig.add(sheet(nail, 26, 22, 0.017), horn, 'head', detail=1.5)
    fig.add(tube([nail(0, 1 - i / 8) for i in range(9)] + [nail(i / 14, 0) for i in range(1, 14)] + [nail(1, i / 8) for i in range(9)], 0.0145, seg=8, samples=1), flesh, 'head', detail=0.9)
    N = lambda u, v: nail(u, v, 0.012)
    fig.add(kit.join([tube([N(*p) for p in pts], [0.001] + [0.0048] * (len(pts) - 2) + [0.001], seg=5) for pts in (((0.3, 1.0), (0.34, 0.75), (0.28, 0.6), (0.33, 0.42)), ((0.72, 1.0), (0.7, 0.8), (0.76, 0.66)), ((0.34, 0.75), (0.42, 0.68)))], 'cracks'), paint('#1c140c', 'paint'), 'head', detail=0)
    hot = paint('#c84aff', 'glow', emit=2.4)
    ang = [(0.5 + 0.2 * math.sin(a), 0.5 + 0.27 * math.cos(a)) for a in [i / 5 * 6.283 for i in range(5)]]
    circle = [N(0.5 + 0.24 * math.sin(a), 0.5 + 0.33 * math.cos(a)) for a in [i / 28 * 6.283 for i in range(29)]]
    fig.add(kit.join([tube(circle, 0.005, seg=6, samples=1)] + [tube([N(*ang[i]), N(*ang[(i + 2) % 5])], 0.0042, seg=6, samples=2) for i in range(5)] + [tube([N(u, 0.08), N(u + 0.05, 0.14)], 0.004, seg=5) for u in (0.25, 0.4, 0.55, 0.7)] + [tube([N(u, 0.92), N(u - 0.04, 0.87)], 0.004, seg=5) for u in (0.3, 0.45, 0.6, 0.75)], 'curse'), hot, 'head', detail=1.0)
    # where it came off: bone, meat, and what drips
    fig.add(kit.aim(lathe([(0, 0.02), (0.075, 0.016), (0.112, -0.012), (0.104, -0.022), (0, -0.01)], seg=30), (0, -1, 0), P(0, -0.215, -0.03)), paint('#6a1420', 'skin', rough=0.2, wash=1.0), 'head', detail=0.6)
    fig.add(kit.fuse([limb(P(0, -0.2, -0.03), P(0, -0.262, -0.035), 0.036, 0.03), ball(P(0.014, -0.265, -0.03), 0.024), ball(P(-0.016, -0.265, -0.04), 0.024)], 0.004, 1), paint('#d8caa0', 'bone', wash=0.95), 'head', detail=0.5)
    for i in range(5):
        a = i / 5 * 6.283
        p = P(math.sin(a) * 0.085, -0.21, -0.03 + math.cos(a) * 0.08)
        bone = 'tail%d' % (i + 1)
        fig.bone(bone, 'head', p, add(p, (0, -0.12, 0)))
        fig.add(tube([p, add(p, (0.012, -0.05, 0.005)), add(p, (-0.008, -0.09 - 0.012 * i, 0))], [0.013, 0.009, 0.003], seg=7), paint('#6a1420', 'skin', rough=0.2), bone, detail=0.4)
    fig.finish()


@recipe('blightcob_revenant')
def blightcob_revenant():
    fig, c = orb('blightcob_revenant', y=0.53, r=0.2, height=1.0, base=0.3, flare='#d8ff4a', attack='slam')
    P = lambda x, y, z: add(c, (x, y, z))
    prof = lambda t: 0.118 * math.sin(min(1.0, 0.36 + 0.95 * (1 - t)) * HALF) * (1 - max(0, t - 0.72) / 0.28 * 0.72) if t < 1 else 0.02
    H0, H1 = -0.2, 0.31
    fig.add(lathe([(0, H1 - 0.005)] + [(prof(t) * 0.88, H0 + (H1 - H0) * t) for t in [1 - i / 12 for i in range(13)]] + [(0, H0)], c=c, seg=24), paint('#4a3f20', 'wood'), 'head', detail=0.5)
    ivory, sick, dead = [], [], []
    rnd = random.Random(7)
    rows, cols = 17, 15
    face = lambda a, y: abs(a) < 0.62 and 0.075 < y < 0.145 or abs(a) < 0.5 and -0.04 < y < 0.02
    for i in range(rows):
        t = (i + 0.5) / rows
        y, R = H0 + (H1 - H0) * t, prof(t)
        n = cols if t < 0.86 else 9
        for j in range(n):
            a = j / n * 6.283
            aa = (a + math.pi) % 6.283 - math.pi
            if face(aa, y) or rnd.random() < 0.035:
                continue
            d = (math.sin(a), 0, math.cos(a))
            o = ball(P(d[0] * R * 0.94, y, d[2] * R * 0.94), 0.0185 * (0.55 + 0.45 * R / 0.118), sq=(1.18, 0.82, 1.15), rot=(0, a, 0), sub=2)
            (sick if rnd.random() < 0.17 else dead if rnd.random() < 0.12 else ivory).append(o)
    fig.add(kit.join(ivory, 'kernels'), paint('#d8ceae', 'bone', wash=0.95, edge=0.4, rough=0.3), 'head', detail=1.6)
    fig.add(kit.join(sick, 'kernels'), paint('#a8c82a', 'glow', emit=0.55), 'head', detail=1.0)
    if dead:
        fig.add(kit.join(dead, 'kernels'), paint('#3a2c1c', 'bone', wash=1.0), 'head', detail=0.5)
    # a face where the kernels fell out
    fig.add(kit.join([ball(P(q * 0.048, 0.112, 0.098), 0.021, sq=(1.2, 0.85, 0.6), rot=(0, 0, q * 0.35), sub=2) for q in (-1, 1)], 'eyes'), paint('#d8ff3a', 'glow', emit=3.0), 'head', detail=0.6)
    fig.add(kit.join([spike(P(x, -0.008 + (0.022 if i % 2 else -0.022), 0.112 - 0.9 * x * x * 4), (0, -1 if i % 2 else 1, 0), 0.034, 0.0085, 5) for i, x in enumerate((-0.05, -0.034, -0.017, 0, 0.017, 0.034, 0.05))], 'teeth'), paint('#e8dcb8', 'bone'), 'head', detail=0.5)
    husk, husk2 = paint('#4a4620', 'leather', wash=1.0, edge=0.7, vary=0.2), paint('#2a2414', 'leather', wash=1.0, edge=0.6, vary=0.2)
    for i in range(9):  # husks peel back; some still cling
        a = i / 9 * 6.283 + 0.35
        L, out = rnd.uniform(0.3, 0.42), (0.17 if i % 2 else 0.24)
        d, s = (math.sin(a), 0, math.cos(a)), (math.cos(a), 0, -math.sin(a))
        bone = 'tail%d' % (i % 6 + 1)
        base = P(d[0] * 0.07, H0 - 0.01, d[2] * 0.07)
        if i < 6:
            fig.bone(bone, 'head', base, add(base, mul(d, 0.12)))

        def fn(u, v, d=d, s=s, L=L, out=out, i=i):
            w = 0.052 * math.sin(min(1, 0.3 + v) * math.pi * 0.86) + 0.004
            x = (u - 0.5) * 2
            R = 0.085 + out * math.sin(v * 1.9) * (0.35 + 0.65 * v)
            y = H0 - 0.02 + L * math.sin(v * 2.1) * (0.8 if i % 2 else 0.62) - 0.12 * v * v * (0 if i % 2 else 1.6)
            return add(P(d[0] * R, y, d[2] * R), add(mul(s, x * w), mul(d, -0.022 * x * x + 0.007 * math.sin(x * 9))))
        fig.add(sheet(fn, 9, 16, 0.006), husk if i % 3 else husk2, bone, detail=1.0)
    fig.add(tube([P(0, H0 + 0.02, 0), P(0.005, H0 - 0.05, 0.005), P(-0.015, H0 - 0.13, -0.01)], [0.045, 0.026, 0.021], seg=10), husk2, 'head', detail=0.5)
    fig.add(kit.join([tube([P(x * 0.02, H1 - 0.03, z * 0.02), P(x * 0.05, H1 + 0.05, z * 0.05), P(x * 0.11, H1 + 0.06, z * 0.11), P(x * 0.14, H1 - 0.01, z * 0.14)], [0.0062, 0.0055, 0.0045, 0.0008], seg=5) for x, z in [(math.sin(a), math.cos(a)) for a in [i / 11 * 6.283 for i in range(11)]]], 'silk'), paint('#6a4a24', 'fur', grain=0.7), 'head', detail=0.9)
    fig.finish()


@recipe('manymaw_abomination')
def manymaw_abomination():
    fig = Figure('manymaw_abomination', height=1.12, base_r=0.45, tris=8400, motion=dict(plan='kraken', cadence=0.9, heavy=0.7, flare='#ff5a8a'))
    plinth(fig, 'monster')
    rnd = random.Random(11)
    flesh, violet = paint('#8a1f2c', 'skin', rough=0.2, wash=0.95, edge=0.5, vary=0.2), paint('#5a2a6a', 'skin', rough=0.22, wash=0.9, edge=0.5)
    fig.bone('hips', None, (0, 0.06, 0), (0, 0.2, 0))
    fig.bone('torso', 'hips', (0, 0.2, 0), (0, 0.26, 0), deform=False)
    fig.bone('head', 'torso', (0, 0.26, 0), (0, 0.62, 0))
    fig.socket('head', (0, 0.4, 0.28))
    b = fig.skin('mass', flesh, voxel=0.0078, relax=3, detail=2.2)
    for p, r, bone in (((0, 0.16, 0), 0.225, 'hips'), ((0.13, 0.12, 0.1), 0.13, 'hips'), ((-0.15, 0.11, 0.05), 0.135, 'hips'), ((0.02, 0.1, -0.15), 0.14, 'hips'), ((0.03, 0.36, 0.0), 0.185, 'head'), ((-0.1, 0.42, 0.03), 0.12, 'head'), ((0.12, 0.45, -0.02), 0.11, 'head'), ((0, 0.54, 0), 0.135, 'head')):
        b.add(ball(p, r, sq=(1, 0.88, 1)), bone)
    maws = [((0.0, 0.33, 0.17), (0.05, 0.1, 1), 0.1, 'head'), ((-0.16, 0.16, 0.15), (-0.75, 0.05, 0.8), 0.07, 'hips'), ((0.19, 0.17, 0.12), (0.9, 0.15, 0.55), 0.075, 'hips'), ((-0.17, 0.44, -0.02), (-1, 0.3, 0.1), 0.055, 'head'), ((0.05, 0.2, -0.22), (0.1, 0.1, -1), 0.08, 'hips')]

    def dress(o):
        kit.deform(o, lambda p: (p[0], max(0.005, p[1]), p[2]))
        kit.noise_displace(o, 0.016, 0.07, seed=6)
        tree = surface.bvh(o)
        blot = [kit.aim(ball((0, 0, 0), rnd.uniform(0.014, 0.045), sq=(1, 0.14, 1.3), sub=2), n, p) for p, n in surface.spread(o, 0.07, rnd)]
        fig.add(kit.join(blot, 'mottle'), violet, 'root', detail=0)
        throat_m, gum, tooth = paint('#1c0408', 'skin', rough=0.15), paint('#c8485a', 'skin', rough=0.15), paint('#e8dcb4', 'bone')
        for at, d, R, bone in maws:  # open mouths, ringed with teeth
            d = kit.norm(d)
            hit = surface.cast(tree, add(at, mul(d, 0.4)), mul(d, -1))
            p, n = hit if hit else (at, d)
            u = kit.norm(kit.F(kit.V(d).cross(kit.V((0, 1, 0.01)))))
            v = kit.F(kit.V(u).cross(kit.V(d)))
            rim = lambda a, s, h: add(p, add(add(mul(u, math.cos(a) * R * s), mul(v, math.sin(a) * R * s * 0.68)), mul(d, h)))
            fig.add(tube([rim(i / 20 * 6.283, 1.0, 0.006) for i in range(21)], R * 0.2, seg=8, samples=1), gum, bone, detail=0.6)
            fig.add(kit.aim(ball((0, 0, 0), R * 0.95, sq=(1, 0.22, 0.75), sub=3), d, add(p, mul(d, 0.002))), throat_m, bone, detail=0.3)
            fig.add(kit.join([spike(rim(a, 0.98, 0.012), kit.norm(add(mul(kit.sub(p, rim(a, 1, 0)), 1 / R * 0.8), mul(d, 0.75))), R * (0.62 if j % 2 else 0.42), R * 0.105, 5) for j, a in enumerate([i / 13 * 6.283 for i in range(13)])], 'fangs'), tooth, bone, detail=0.8)
        eyes = [(p, n) for p, n in surface.spread(o, 0.13, rnd, lambda p, n: n[2] > -0.2 and all(kit.dist(p, m[0]) > m[2] * 1.7 for m in maws))]
        fig.add(kit.join([ball(add(p, mul(n, 0.002)), 0.018, sub=2) for p, n in eyes], 'eyes'), paint('#ffd84a', 'glow', emit=1.6), weights=lambda p: {'head': 1} if p[1] > 0.27 else {'hips': 1}, detail=0.6)
        fig.add(kit.join([ball(add(p, mul(n, 0.015)), 0.008, sub=2) for p, n in eyes], 'pupils'), paint('#0a0406', 'paint'), weights=lambda p: {'head': 1} if p[1] > 0.27 else {'hips': 1}, detail=0.2)
    b.then(dress)
    pale = paint('#d88a9a', 'skin', rough=0.25)
    for i in range(8):  # the crown of arms
        a = (i + 0.5) / 8 * 6.283
        d, s = (math.sin(a), 0, math.cos(a)), (math.cos(a), 0, -math.sin(a))
        c, tall = 1 if i % 2 else -1, 0.38 if i % 2 else 0.27
        pts = [add(mul(d, 0.05), (0, 0.55, 0)), add(mul(d, 0.12), (0, 0.65, 0)), add(mul(d, 0.21), (0, 0.63 + tall * 0.45, 0)), add(mul(d, 0.3), add((0, 0.6 + tall * 0.75, 0), mul(s, c * 0.04))), add(mul(d, 0.33), add((0, 0.62 + tall * 1.1, 0), mul(s, c * 0.11))), add(mul(d, 0.26), add((0, 0.65 + tall * 1.2, 0), mul(s, c * 0.16))), add(mul(d, 0.21), add((0, 0.62 + tall * 1.05, 0), mul(s, c * 0.12)))]
        rad = [0.056, 0.047, 0.038, 0.029, 0.021, 0.013, 0.003]
        A, B = 'tent%d' % (i + 1), 'curl%d' % (i + 1)
        fig.bone(A, 'head', pts[0], pts[2])
        fig.bone(B, A, pts[3], pts[5])
        fine = serpent.smooth_path(pts, 9)
        w = serpent.along(fine, [(0, 'head'), (0.06, 'head'), (0.2, A), (0.45, A), (0.62, B), (1.0, B)])
        o = tube(pts, rad, seg=12, samples=7)
        fig.add(o, flesh if i % 2 else violet, weights=w, detail=1.1)
        t2, cups = surface.bvh(o), []
        for j in range(4, len(fine) - 3, 2):
            x = j / (len(fine) - 1) * 6
            r = rad[int(x)] + (rad[min(6, int(x) + 1)] - rad[int(x)]) * (x - int(x))
            p, n = surface.nearest(t2, add(fine[j], mul(d, -r)))
            cups.append(kit.aim(ring((0, 0, 0), r * 0.36, r * 0.13, seg=10, rseg=5), n, p))
        fig.add(kit.join(cups, 'cups'), pale, weights=w, detail=0)
    for i in range(6):  # stubby feelers it drags itself by
        a = i / 6 * 6.283 + 0.4
        d, s = (math.sin(a), 0, math.cos(a)), (math.cos(a), 0, -math.sin(a))
        fig.add(tube([add(mul(d, 0.15), (0, 0.09, 0)), add(mul(d, 0.28), (0, 0.05, 0)), add(mul(d, 0.37), add((0, 0.03, 0), mul(s, 0.05))), add(mul(d, 0.39), add((0, 0.04, 0), mul(s, 0.11)))], [0.065, 0.045, 0.027, 0.003], seg=10, samples=5), violet if i % 2 else flesh, 'hips', detail=0.7)
    fig.finish()
