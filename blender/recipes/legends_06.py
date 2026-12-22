"""json/items_06.json, last part: the legends."""

import math
import random

from families import hafted, humanoid as hu, magic, quadruped, ranged, weapons, wings as wg
from families.arachnid import pane
from families.beast import Beast
from families.folk import Folk
from families.gear import cap, cheeks, halo
from families.heads import HORNS, beast_head, horns
from families.shapes import chain, coil, crystal, cut_gem, hull, rivets, spike
from families.tomb import collar as tomb_collar, wrap
from families.wings import feather
from lib import kit, surface
from lib.anatomy import plinth
from lib.figure import Figure
from lib.kit import add, ball, lathe, lerp, limb, mul, ring, sheet, tube
from lib.mats import paint
from recipes import recipe
from recipes.abyss_06 import floating
from recipes.coiled_04 import SCIM, coiled, frill, lizard_face, neck_up, pole, sash, scl
from recipes.crypt_05 import god_mask, mummy, skull_face, wisps
from recipes.elves_04 import collar as high_collar
from recipes.folk_04 import fleece, grin, tail, wings as bat
from recipes.rogues_06 import moustache, person, scar, wand
from recipes.scaled_05 import drac, tail_spikes
from recipes.vaults_05 import Taur, bird_legs, bolt, ruff

HALF = math.pi / 2


@recipe('hoodcrest_stalker')
def hoodcrest_stalker():
    f = coiled('hoodcrest_stalker', 0.96, '#2f9a6a', pose='bow', broad=1.0, tall=1.12, tris=8300, flare='#a8ff5a', motion=dict(cadence=1.5), skin_kw=dict(rough=0.25))
    f.body(arm=0.95, muscle=0.95, belly=0.72, hands=('fist', 'fist'), dress=f.snake_scales('#1f7a58'))
    f.coils('#1f8a5a', '#0c2a22', '#a8d0a0', thick=0.98, stripes=lambda row, a: 1 if row % 9 < 4 else 0)
    silver = paint('silver', 'metal', rough=0.28)
    f.vest('#15402e', long=0.3, scales=('#1c5a3c', '#a8b4b8'), trim='silver', w=1.02)
    for s in 'LR':
        f.pauldron(s, paint('#1c5a3c', 'metal', rough=0.35, edge=0.8), 'silver', r=0.066, lames=3)
    f.bracers('silver')
    sash(f, '#0f2a20', 'silver', '#15402e', 0.2)
    lizard_face(f, '#d8ff3a')
    f.fins('#1f7a58', 0.6, crest=False)
    P, r = f.P, f.r
    f.fig.add(kit.join([sheet(lambda u, v, x=x: P(x * (0.35 + 0.3 * v) + (u - 0.5) * 0.5 * (1 - v ** 2), 0.75 + 0.1 * (1 - abs(x)) + (1.55 - 0.55 * abs(x)) * v, 0.45 - 0.35 * abs(x) - 1.35 * v ** 1.3), 5, 9, r * 0.09) for x in (-1, -0.5, 0, 0.5, 1)], 'crest'), silver, 'head', detail=1.0)
    venom = paint('#a8ff3a', 'glow', emit=1.6)
    f.quiver('#0f2a20', n=6, shafts='#2a2a24', fletch='#2f9a6a', heads='steel', trim='silver')
    f.hold('L', list(weapons.crossbow(0.46, 0.46, wood='#1c1a18', metal=paint('#3a4048', 'metal', rough=0.35), fit=silver, brass=silver)) + [(kit.join([ball((0, 0.27, 0.026), 0.014, sub=2), tube([(0, 0.27, 0.02), (0.004, 0.265, -0.015), (0.002, 0.26, -0.045)], [0.007, 0.004, 0.007], seg=6)], 'venom'), venom, 0.4)], (HALF - 0.1, 0, 0), at=(0, 0.02, 0.05))
    f.done()


@recipe('laurelveil_sorceress')
def laurelveil_sorceress():
    f = person('laurelveil_sorceress', 0.9, '#d8a888', pose='guard', broad=0.88, legs=1.05, tall=1.12, base=0.32, tris=8300, flare='#6affa0', armL=(-0.55, 0.75), foreL=(-1.2, 0.35), skin_kw=dict(wash=0.6), motion=dict(attack='slash', cast='hands', cadence=1.4), **neck_up(0.9))
    violet, gold = paint('#7a3ab0', 'cloth', edge=0.5), paint('gold', 'metal', rough=0.25)
    f.hands('fist', 'open', arm=0.7, neck=0.85)
    f.sleeves(f.skin, to=0.5, r=0.72)
    f.robe(violet, trim='gold', open_front=0.0, sleeves=False, folds=22, flare=0.92, width=0.92, belt=None)
    J, sw = f.J, f.sw
    over = sheet(lambda u, v: (math.sin(u * 6.283) * sw * (0.92 + 0.16 * v + 0.025 * math.cos(u * 6.283 * 20) * v), J['waist'][1] + 0.05 - 0.13 * v - 0.012 * math.cos(u * 6.283 * 5) * v, J['waist'][2] + math.cos(u * 6.283) * sw * (0.82 + 0.15 * v + 0.025 * math.cos(u * 6.283 * 20) * v)), 90, 6, 0.007)
    f.fig.add(over, violet, 'torso', detail=1.2)  # the fold over the girdle
    f.fig.add(ring((0, J['waist'][1] + 0.05, J['waist'][2]), sw * 0.93, 0.011, sq=0.89, seg=40, flat=2.0), gold, 'torso', detail=0.6)
    f.fig.add(kit.join([tube([(q * sw * 0.9, J['shoulderL'][1] + 0.03, 0.0), (q * sw * 0.55, J['chest'][1] + 0.03, J['chest'][2] + sw * 0.86), (0, J['waist'][1] + 0.05, J['waist'][2] + sw * 0.86)], 0.0075, seg=7) for q in (-1, 1)], 'bands'), gold, 'torso', detail=0.6)
    f.fig.add(kit.join([ball((q * sw * 0.85, J['shoulderL'][1] + 0.034, 0.012), 0.017, sq=(1, 0.6, 1), sub=3) for q in (-1, 1)], 'brooches'), gold, 'torso', detail=0.4)
    f.fig.add(sheet(lambda u, v: (-sw * 1.02 + 0.03 * v + (u - 0.5) * 0.09, J['shoulderR'][1] + 0.03 - 0.52 * v, -0.05 - 0.05 * v + 0.012 * math.sin(u * 14)), 14, 16, 0.007), paint('#b06ad8', 'cloth', edge=0.5), 'torso', detail=0.9)
    f.bracers('gold', upper=True)
    f.head(age=0.0, jaw=0.86, chin=0.88, nose=0.85, nose_w=0.72, brow=0.6, cheek=1.15, ears='round', mouth=0.75, eyes='#2a7a4a', eye_r=1.1)
    f.hair('#1c1214', 'long', 1.7, wind=0.25)
    P, r = f.P, f.r
    leaves = []
    for q in (-1, 1):
        for i in range(8):
            a = q * (0.12 + 0.3 * i)
            p = P(math.sin(a) * 1.08, 0.5 + 0.03 * i, math.cos(a) * 1.08 - 0.04)
            leaves += [feather(p, kit.norm((q * math.cos(a) * 0.9, 0.55 * s, -q * math.sin(a) * 0.9 * q)), r * 0.62, r * 0.14, (math.sin(a), 0.2, math.cos(a))) for s in (1, -0.35)]
    f.fig.add(kit.join(leaves + [ring(P(0, 0.52, -0.04), r * 1.08, r * 0.05, seg=34)], 'laurel'), gold, 'head', detail=1.4)
    f.fig.add(cut_gem(P(0, 0.62, 1.1), r * 0.18, rot=(HALF, 0, 0)), paint('#b06aff', 'glow', emit=1.0), 'head', detail=0.3)
    f.hold('R', wand(0.36, '#e8dcc0', '#3aff8a', 0.0075, 2.4), (0.3, 0, -0.15))
    f.done()


@recipe('notchbarding_centaur')
def notchbarding_centaur():
    k = 1.08
    bay, black = paint('#4a2416', 'fur', grain=0.5, edge=0.4, rough=0.4), paint('#140e0c', 'fur', grain=0.7)
    f = Taur('notchbarding_centaur', k, '#a87050', bay, black, paint('#1c1612', 'bone'), size=0.88, broad=1.38, tall=1.18, flare='#a8ff5a', motion=dict(cadence=1.6))
    f.body(arm=1.3, chest=1.05, belly=0.85, muscle=1.35, neck=1.5, hands=('fist', 'fist'), legs=False)
    iron = paint('#4a4c52', 'metal', rough=0.42, edge=0.95, vary=0.2)
    for s in 'LR':
        f.pauldron(s, iron, 'iron', r=0.085, lames=3, spikes=2)
    f.straps('#3a2418', studs='iron')
    f.bracers('#3a2418', 'leather', trim='iron')
    f.belt('#3a2418', 'iron', h=1.6)
    S = lambda *p: tuple(x * k for x in p)
    hide, rows = f.leather('#5a3220'), []
    for row in range(5):  # notched leather plates over the flanks
        z = 0.08 - 0.075 * row
        rows.append(sheet(lambda u, v, z=z, row=row: (lambda a: S(math.sin(a) * (0.13 + 0.008 * v), 0.375 + math.cos(a) * 0.148 - 0.012 * v, z - 0.085 * v - 0.012 * (int(u * 22) % 2) * v))((u - 0.5) * 3.7), 44, 5, 0.011))
    f.fig.add(kit.join(rows, 'barding'), hide, 'hips', detail=1.7)
    f.fig.add(rivets([S(math.sin(a) * 0.143, 0.375 + math.cos(a) * 0.158, 0.065 - 0.075 * row) for row in range(5) for a in [(i / 8 - 0.5) * 3.3 for i in range(9)]], 0.0075), iron, 'hips', detail=0.4)
    f.head(age=0.9, jaw=1.3, chin=1.1, nose=1.1, nose_w=1.2, brow=1.9, cheek=1.2, ears='point', ear=0.7, eyes='#ffb02a', eye_glow=1.4)
    f.hair('#140e0c', 'wild', 1.1)
    f.beard('#140e0c', 1.0)
    f.horns('goat', '#3a2c22', 0.3, ridges=7)
    scar(f, [(0.65, 0.5, 0.75), (0.5, 0.0, 0.98), (0.45, -0.35, 0.98)], 0.06)
    J, sw = f.J, f.sw
    f.fig.add(kit.join([tube([(x, J['chest'][1] + y, J['chest'][2] + sw * 0.94 - 2 * x * x), (x + 0.03, J['chest'][1] + y - 0.05, J['chest'][2] + sw * 0.94 - 2 * (x + 0.03) ** 2)], [0.002, 0.005], seg=6) for x, y in ((-0.06, 0.05), (0.02, 0.0), (-0.03, -0.03))], 'scars'), paint('#d8a890', 'skin'), 'torso', detail=0)
    f.quiver('#3a2418', n=7, fletch='#5a8a2a', heads='steel')
    venom = paint('#9aff3a', 'glow', emit=1.6)
    f.hold('L', list(ranged.bow(0.62, 0.12, recurve=0.08, wood='#2a1c18', r=0.0135)[0]) + [(limb((-0.16, 0, 0), (0.17, 0, 0), 0.0045, 0.0045, seg=7), paint('#5a4a34', 'wood'), 0.5), (kit.join([spike((0.165, 0, 0), (1, 0, 0), 0.045, 0.011, 6), ball((0.18, -0.013, 0), 0.007, sub=2)], 'point'), venom, 0.4)], (0, -HALF, 0))
    f.done()


@recipe('runestone_geomancer')
def runestone_geomancer():
    f = Folk('runestone_geomancer', 0.68, 0.36, '#b08a78', pose='staff', broad=1.7, legs=0.78, tall=0.88, headY=0.6, neckY=0.545, tris=8300, flare='#ffb84a', motion=dict(attack='slam', cast='staff', heavy=0.5, cadence=1.1))
    f.hands('fist', 'open', r=1.3)
    f.robe('#5a3f28', trim='bronze', under='#3a2a1c', open_front=0.4, cuff=0.07, hang=0.06, folds=9, belt='#3a2416', tabard='#3f4a52', tab_trim='bronze')
    slate = paint('#5a636c', 'stone', rough=0.4, edge=0.85, vary=0.15)
    glow, gold = paint('#ffb03a', 'glow', emit=2.0), paint('gold', 'metal', rough=0.28)
    J, k = f.J, f.k
    for s, q in (('L', 1), ('R', -1)):  # slabs of living rock
        sh = J['shoulder' + s]
        rnd = random.Random(4 + q)
        for i, (x, y, w) in enumerate(((0.0, 0.05, 0.085), (0.045, 0.005, 0.07))):
            c = add(sh, (q * x, y, 0))
            pts = [add(c, (sx * w * rnd.uniform(0.8, 1.1), sy * w * 0.45 * rnd.uniform(0.8, 1.2), sz * w * rnd.uniform(0.95, 1.2))) for sx in (-1, 1) for sy in (-1, 1) for sz in (-1, 1)] + [add(c, (q * w * 1.2, 0.01, 0)), add(c, (0, w * 0.62, 0))]
            o = hull(pts)
            kit.bevel(o, 0.008, 2, 0.4)
            f.fig.add(o, slate, 'arm' + s, detail=1.0)
        p = add(sh, (q * 0.012, 0.045, 0.094))
        f.fig.add(kit.join([tube([add(p, (x * 0.02, y * 0.02, 0.002)) for x, y in pts], 0.0045, seg=6, samples=1) for pts in ([(-1, -1.2), (-1, 1.2), (0.6, 0.3), (-1, -0.2)], [(1.4, -1.2), (1.4, 1.2)], [(0.8, 0.5), (2.0, -0.3)])], 'runes'), glow, 'arm' + s, detail=0.7)
    f.head(r=0.086, age=1.2, jaw=1.2, chin=1.0, nose=1.7, nose_w=1.5, brow=1.9, cheek=1.3, ears='round', ear=1.1, eyes='#ffc05a', eye_glow=1.6)
    f.hair('#8a8d90', 'long', 0.6)
    f.beard('#9a9da0', 2.1, braids=3, width=1.25)
    moustache(f, '#9a9da0', 1.0, -0.6, 1.6)
    P, r = f.P, f.r
    f.fig.add(kit.join([ring(P(x * 0.42, -1.25 - 0.55 * j - 0.15 * (1 - abs(x)), 0.98), r * 0.2, r * 0.07, seg=18, flat=2.2) for x in (-1, 0, 1) for j in range(2)], 'beardrings'), gold, 'head', detail=0.9)
    f.circlet(slate, points=0, gem='#ffb03a')
    L = 0.84
    y = L * (1 - f.grip_at(L))
    bronze = paint('bronze', 'metal', rough=0.32)
    head = kit.join([kit.aim(lathe([(0, 0.09), (0.036, 0.088), (0.044, 0.07), (0.032, 0.04), (0.032, -0.04), (0.044, -0.07), (0.036, -0.088), (0, -0.09)], seg=8), (1, 0, 0), (0, y + 0.01, 0)), lathe([(0, y + 0.07), (0.016, y + 0.05), (0.022, y - 0.035), (0, y - 0.035)], seg=10)], 'hammer')
    f.staff(hafted.polearm(lambda y, fit: [], L, 0.0155, '#5a3f28', collars=(0.3, 0.6), fit=bronze, grip_at=f.grip_at(L)) + [(head, bronze, 1.4), (kit.join([ring((q * 0.091, y + 0.01, 0), 0.017, 0.004, rot=(0, 0, HALF), seg=14) for q in (-1, 1)], 'runes'), glow, 0.4)])
    f.done()


@recipe('emberskirt_warlock')
def emberskirt_warlock():
    f = floating('emberskirt_warlock', 1.04, '#b8401c', pose='guard', broad=1.3, tall=1.3, base=0.38, tris=8400, flare='#ffb02a', skin_kw=dict(rough=0.35), motion=dict(attack='slash', cadence=1.4, hover=0.05), armL=(-0.5, 0.6), foreL=(-1.3, 0.3))
    f.claw = '#1c1210'
    gold, jet = paint('gold', 'metal', rough=0.28), paint('#1f1b22', 'gem', rough=0.12, edge=0.8)
    f.body(arm=1.15, chest=1.0, belly=0.8, muscle=1.3, neck=1.4, hands=('fist', 'claw'), legs=False)
    hu.plate_torso(f.fig, f.J, jet, gold, w=1.04)
    for s in 'LR':
        f.pauldron(s, jet, gold, r=0.085, lames=3, spikes=1)
    f.bracers(jet, trim='gold', upper=False)
    J, sw = f.J, f.sw
    f.belt('#1f1b22', 'gold', h=1.6, gem='#ff7a1e')
    f.loincloth('#2a1a20', 'cloth', long=0.17, tatter=0.8, belt=None)
    # from the hips down he is smoke and coals
    h = J['hip']
    g = f.fig.ghost_skin('smoke', '#6a1a08', voxel=0.0075, relax=4, top='#ffa03a', alpha=(0.7, 0.5), glow=0.55, rough=0.8)
    prev = None
    for i in range(13):
        t = i / 12
        c = (0.07 * math.sin(t * 6.5) * t, h[1] - 0.0 - (h[1] - 0.06) * t, 0.06 * math.cos(t * 6.5) * t)
        R = sw * (0.8 + 0.25 * math.sin(t * 2.6)) * (1 - t) ** 0.55 + 0.012
        if prev:
            g.add(limb(prev[0], c, prev[1], R), 'hips' if t < 0.35 else 'tail1' if t < 0.7 else 'tail2')
        prev = (c, R)
    fire = paint('#ff7a14', 'glow', emit=1.3)
    swirl = [tube([(math.sin(a0 + t * 7) * (sw * 1.12 * (1 - t) ** 0.5 + 0.025), h[1] - 0.01 - (h[1] - 0.05) * t, math.cos(a0 + t * 7) * (sw * 1.12 * (1 - t) ** 0.5 + 0.025)) for t in [i / 12 for i in range(13)]], [0.003] + [0.013 * (1 - i / 15) for i in range(12)], seg=7, samples=2) for a0 in (0, 2.1, 4.2)]
    f.fig.add(kit.join(swirl, 'embers'), fire, weights=f.w, detail=1.0)
    f.head(age=0.7, jaw=1.15, chin=1.25, nose=1.0, nose_w=1.0, brow=1.8, cheek=1.3, ears='point', ear=0.9, eyes='#ffe05a', eye_glow=3.0)
    f.beard('#1c1210', 0.9, width=0.55)
    f.horns([(0.6, 0.65, 0.1), (1.15, 1.0, -0.1), (1.45, 1.7, -0.3), (1.2, 2.4, -0.1)], paint('#b87a34', 'metal', rough=0.32), 0.34, ridges=6)
    P, r = f.P, f.r
    f.fig.add(kit.join([tube([P(x * 0.4, 0.85, -0.1), P(x * 0.55, 1.4, -0.35), P(x * 0.2, 1.9 - 0.3 * abs(x), -0.3), P(x * 0.6, 2.5 - 0.5 * abs(x), -0.55)], [r * 0.2, r * 0.24, r * 0.15, 0.001], seg=8) for x in (-1, 0, 1)], 'topfire'), fire, 'head', detail=0.7)
    s = weapons.sword(0.56, 0.062, curve=0.13, profile=SCIM, guard='disc', guard_w=0.1, pommel='ball', grip=0.11, metal=paint('#e0a03a', 'metal', rough=0.24), fit=gold, wrap='#5a1a12')
    edge = lambda t: -0.13 * 0.56 * math.sin(min(1, t) * HALF) ** 2  # where the curved blade is at this height
    lick = [tube([(edge(t) + q * 0.026, 0.13 + 0.5 * t, 0), (edge(t) + q * 0.052, 0.18 + 0.5 * t, 0), (edge(t + 0.1) + q * 0.046, 0.25 + 0.5 * t, 0)], [0.006, 0.013, 0.0006], seg=7) for t in (0.0, 0.2, 0.4, 0.6, 0.8) for q in (-1, 1)]
    f.hold('R', list(s) + [(kit.join(lick, 'blaze'), fire, 0.9)], (0.4, 0, 0), scale=1.05)
    f.done()


@recipe('tigerlord_illusionist')
def tigerlord_illusionist():
    f = Folk('tigerlord_illusionist', 1.06, 0.4, '#e8842a', 'fur', pose='guard', broad=1.2, tall=1.34, tris=8400, flare='#ff6ad8', cape=(0.98, -0.12), armL=(-0.5, 0.6), foreL=(-1.4, 0.25), skin_kw=dict(grain=0.5, edge=0.4), motion=dict(attack='slash', cast='hands', cadence=1.3), **neck_up(1.06))
    f.claw = '#efe4c4'
    dark, gold = paint('#1c1210', 'fur'), paint('gold', 'metal', rough=0.25)
    f.hands('fist', 'claw', r=1.2)
    f.robe('#7a0f1c', trim='gold', under='#17131a', open_front=0.65, cuff=0.11, hang=0.2, folds=10, belt=None, tabard='#17131a', tab_trim='gold', flare=1.05)
    f.cape('#17131a', long=0.98, trim='gold', w=1.1, clasp='gold')
    f.mantle('#17131a', r=0.15, drop=0.075, points=8, jag=0.012, trim='gold')
    f.mantle('#a01826', r=0.12, drop=0.045, points=8, jag=0.012, trim='gold', y=0.01)
    J, sw = f.J, f.sw
    f.fig.add(lathe([(sw * 0.86, 0.05), (sw * 0.96, 0.045), (sw * 0.97, -0.045), (sw * 0.87, -0.05)], c=add(J['waist'], (0, -0.005, 0)), seg=40, sq=0.9), paint('#c8902a', 'cloth', edge=0.6), 'torso', detail=0.8)
    emb = []
    for i in range(16):  # embroidered clouds round the skirts
        p, a, b = f.robe_fn(0.08 + 0.84 * i / 15, 0.82 - 0.06 * (i % 2)), f.robe_fn(0.1 + 0.84 * i / 15, 0.82 - 0.06 * (i % 2)), f.robe_fn(0.08 + 0.84 * i / 15, 0.88 - 0.06 * (i % 2))
        x, y = kit.norm(kit.sub(a, p)), kit.norm(kit.sub(b, p))
        n = kit.norm((p[0], 0, p[2]))
        emb.append(tube([add(add(p, mul(n, 0.006)), add(mul(x, math.cos(t) * 0.02 * (1 - t / 9)), mul(y, math.sin(t) * 0.02 * (1 - t / 9)))) for t in [j * 0.8 for j in range(9)]], 0.0036, seg=5, samples=2))
    f.fig.add(kit.join(emb, 'embroidery'), gold, 'hips', detail=0.9)
    f.muzzle(r=0.1, pitch=0.05, long=0.62, wide=0.68, tip=0.54, deep=0.92, ear='round', ear_size=0.85, brow=1.5, cheek=1.35, eye='#c8ff5a', glow=2.6, slit=True, eye_r=0.18, fang=0.55, teeth=4, nose='#5a2420', whiskers='#f4ecd8', gape=0.26, soft=0.6)
    P, r = f.P, f.r
    cheeks(f, '#f4e8d0', 5)
    f.fig.add(kit.join([ball(P(q * 0.27, -0.18, 1.02), r * 0.27, sq=(1, 0.8, 0.7), sub=3) for q in (-1, 1)], 'muzzlepads'), paint('#f4e8d0', 'fur', grain=0.6), 'head', detail=0.5)
    st = [tube([P(q * (0.1 + 0.04 * i), 1.0 - 0.02 * i, 0.42 - 0.3 * i), P(q * 0.5, 0.9, 0.32 - 0.3 * i), P(q * 0.84, 0.58, 0.22 - 0.28 * i)], [0.001, r * 0.08, 0.001], seg=6) for q in (-1, 1) for i in range(5)] + [tube([P(q * 0.94, 0.12 - 0.2 * i, 0.42), P(q * 0.97, 0.05 - 0.2 * i, 0.2), P(q * 1.0, 0.05 - 0.2 * i, 0.0)], [0.001, r * 0.07, 0.001], seg=6) for q in (-1, 1) for i in range(3)]
    f.fig.add(kit.join(st, 'stripes'), dark, 'head', detail=0.6)
    f.fig.add(tube([P(math.sin(a) * 1.03, 0.62 + 0.12 * math.cos(a), math.cos(a) * 1.05 - 0.02) for a in [i / 24 * 6.283 for i in range(25)]], r * 0.085, seg=8, samples=1), gold, 'head', detail=0.7)
    for x, col, s in ((0, '#ff3a8a', 0.24), (-0.42, '#3ad8ff', 0.15), (0.42, '#3ad8ff', 0.15)):
        f.fig.add(cut_gem(P(math.sin(x) * 1.08, 0.74 - 0.05 * abs(x), math.cos(x) * 1.12), r * s, rot=(HALF, 0, 0)), paint(col, 'glow', emit=1.4), 'head', detail=0.3)
    high_collar(f, '#a01826', high=0.11, wide=0.07, span=3.8, trim='gold', points=0)
    s = weapons.sword(0.6, 0.056, curve=0.17, profile=SCIM, guard='disc', guard_w=0.09, pommel='ball', grip=0.11, metal=paint('#5a5a72', 'metal', rough=0.18), fit=gold, wrap='#7a0f1c')
    f.hold('R', s, (0.4, 0, 0), scale=1.05)
    for i in range(2):  # the same blade, not quite there
        fn = lambda u, v, i=i: (-0.17 * 0.6 * math.sin(v * HALF) ** 2 + (u - 0.5) * 0.05 * SCIM(v), 0.07 + 0.6 * v, 0)
        o = kit.transform(sheet(fn, 5, 22, 0.006), rot=(0.4, 0, 0.32 * (i + 1)))
        kit.transform(o, at=J['handR'])
        f.fig.ghost(o, '#7a3ab0', 'itemR', top='#ff9ae8', alpha=0.42 - 0.12 * i, glow=0.45)
    tail(f, [(0, 0.0, -0.08), (0.03, -0.14, -0.2), (0.12, -0.26, -0.26), (0.22, -0.2, -0.28), (0.24, -0.06, -0.27)], [0.024, 0.021, 0.018, 0.016, 0.009])
    f.done()


@recipe('chainrobe_anguish')
def chainrobe_anguish():
    f = floating('chainrobe_anguish', 0.98, '#8a1a1e', pose='claws', broad=1.1, tall=1.26, base=0.37, tris=8400, flare='#c88aff', armR=(-0.55, 0.85), foreR=(-1.35, 0.4), armL=(-0.55, 0.85), foreL=(-1.35, 0.4), motion=dict(attack='claw', cast='hands', cadence=1.5, hover=0.05, twitch=0.3), hunch=0.03)
    f.claw = '#100c0e'
    f.hands('claw', 'claw', r=1.35, arm=0.75, neck=0.9)
    f.robe('#1c1519', under='#5a1218', open_front=0.6, cuff=0.08, hang=0.16, folds=10, tatter=1.0, hem=0.17, weights=f.w, belt=None)
    f.mantle('#5a1218', r=0.135, drop=0.09, points=9, jag=0.07)
    J, sw = f.J, f.sw
    iron = paint('#5a5458', 'metal', rough=0.5, edge=0.9, vary=0.2)
    loop = lambda y, R, sag, z: [(math.sin(a) * R, y - sag * (0.5 + 0.5 * math.cos(a)), z + math.cos(a) * R * 0.88) for a in [i / 24 * 6.283 for i in range(25)]]
    f.fig.add(kit.join([chain(loop(J['chest'][1] + 0.03, sw * 1.1, 0.1, J['chest'][2]), 0.038, 0.026, 0.0055), chain(loop(J['waist'][1] + 0.01, sw * 0.98, 0.03, J['waist'][2]), 0.038, 0.026, 0.0055)], 'chains'), iron, 'torso', detail=1.6)
    f.fig.add(kit.join([chain([(math.sin(a) * sw * (1.05 + 0.04 * j), J['hip'][1] + 0.02 - 0.032 * j, math.cos(a) * sw * (1.0 + 0.04 * j)) for j in range(9)], 0.036, 0.025, 0.0052) for a in (-0.7, 0.75, 2.6)], 'hanging'), iron, weights=f.w, detail=1.1)
    bone = paint('#8a1f22', 'bone', wash=1.0, edge=0.8)
    skull_face(f, bone, '#b060ff', 0.08, 0.32)
    P, r = f.P, f.r
    black = '#141014'
    f.horns([(0.55, 0.7, 0.2), (1.1, 1.1, 0.1), (1.5, 1.8, -0.2), (1.3, 2.7, -0.3)], black, 0.32, ridges=9)
    f.fig.add(kit.join([spike(P(x * 0.75, 0.75 + 0.15 * (1 - abs(x)), 0.75 - 0.35 * abs(x)), kit.norm((x * 0.5, 1, 0.25)), r * (1.15 - 0.4 * abs(x)), r * 0.17, 6) for x in (-0.75, -0.38, 0, 0.38, 0.75)], 'browhorns'), paint(black, 'bone', edge=0.8), 'head', detail=0.8)
    f.fig.add(kit.join([spike(P(q * x, -0.5, 1.0), (0, -1, 0.1), r * 0.42, r * 0.08, 6) for q in (-1, 1) for x in (0.12, 0.34)], 'fangs'), paint('#e8dcc0', 'bone'), 'head', detail=0.4)
    violet = paint('#c88aff', 'glow', emit=2.2)
    for s, q in (('L', 1), ('R', -1)):
        h = J['hand' + s]
        f.fig.add(kit.join([bolt(add(h, (0.03 * math.sin(i * 2.1), 0.02, 0.03 * math.cos(i * 2.1))), add(h, (0.085 * math.sin(i * 2.1 + 0.5), 0.075 + 0.025 * (i % 2), 0.085 * math.cos(i * 2.1 + 0.5))), f.rnd, 0.0042, 4, 0.012) for i in range(5)], 'sparks'), violet, 'item' + s, detail=0.6)
    wisps(f, 7, 0.15, 0.24, 0.05, '#2a1030', '#b87aff', alpha=0.35)
    f.done()


@recipe('gildedbolt_queen')
def gildedbolt_queen():
    f = coiled('gildedbolt_queen', 1.06, '#3a7a80', pose='bow', broad=1.05, base=0.44, tall=1.28, tris=12000, boss=True, flare='#5affe8', motion=dict(cadence=1.3))
    f.body(arm=0.95, muscle=0.8, belly=0.7, neck=0.95, hands=('fist', 'fist'), dress=f.snake_scales('#2a5a62'))
    steel, teal, gold = paint('#6a7580', 'metal', rough=0.32, edge=0.8), paint('#1f8a88', 'metal', rough=0.3, edge=0.7), paint('gold', 'metal', rough=0.25)
    f.coils('#3f8a90', '#17323a', '#b8c8c0', thick=1.2, turns=1.62, stripes=lambda row, a: 1 if row % 8 < 3 else 0)
    hu.plate_torso(f.fig, f.J, steel, teal, w=1.02)
    J, sw = f.J, f.sw
    f.fig.add(kit.join([tube([(q * 0.006, J['chest'][1] - 0.03, J['chest'][2] + sw * 1.1), (q * 0.04, J['chest'][1] + 0.0, J['chest'][2] + sw * 1.06), (q * 0.055, J['chest'][1] + 0.045, J['chest'][2] + sw * 0.98), (q * 0.03, J['chest'][1] + 0.05, J['chest'][2] + sw * 1.0)], [0.006, 0.0055, 0.0045, 0.001], seg=6) for q in (-1, 1)], 'filigree'), gold, 'torso', detail=0.6)
    f.fig.add(cut_gem((0, J['chest'][1] - 0.035, J['chest'][2] + sw * 1.1), 0.02, rot=(HALF, 0, 0)), paint('#3affe0', 'glow', emit=1.4), 'torso', detail=0.3)
    for s in 'LR':
        f.pauldron(s, steel, teal, r=0.075, lames=4)
    f.bracers(teal, trim='gold')
    f.fig.add(sheet(lambda u, v: (math.sin((u - 0.5) * 5.6) * (sw * 0.88 + 0.04 * v), J['hip'][1] + 0.02 - (0.12 + 0.025 * math.cos(u * 44)) * v, math.cos((u - 0.5) * 5.6) * (sw * 0.84 + 0.04 * v)), 60, 7, 0.009), steel, 'hips', detail=1.2)
    sash(f, teal, 'gold', '#17323a', 0.24)
    lizard_face(f, '#ffd84a', r=0.078, jaw=0.9, brow=1.0, snout=0.55)
    frill(f, scl('#17323a'), scl('#3f8a90'), 1.6, marks=gold)
    P, r = f.P, f.r
    for x, y, col, s in ((0.0, 1.25, '#ff4a8a', 0.2), (-0.62, 1.1, '#3affe0', 0.15), (0.62, 1.1, '#3affe0', 0.15), (-1.15, 0.6, '#ff4a8a', 0.13), (1.15, 0.6, '#ff4a8a', 0.13)):
        f.fig.add(cut_gem(P(x, y, -0.4), r * s, rot=(HALF, 0, 0)), paint(col, 'glow', emit=1.2), 'head', detail=0.25)
    f.circlet('gold', points=7, rise=0.7, gem='#ff4a8a')
    f.quiver('#17323a', n=7, fletch='#3affe0', heads='gold', trim='gold')
    f.hold('L', [(o, gold if i % 3 == 0 else m, d) for i, (o, m, d) in enumerate(ranged.triple_crossbow())], (HALF - 0.1, 0, 0), at=(0, 0.02, 0.05), scale=0.95)
    f.done()


@recipe('timberclub_cyclops')
def timberclub_cyclops():
    f = Folk('timberclub_cyclops', 1.2, 0.45, '#a07a5c', pose='hang', broad=1.65, legs=0.9, hunch=0.09, stance=0.055, headY=1.05, neckY=0.985, tall=1.34, tris=12000, boss=True, upper=0.225, fore=0.215, flare='#ffb02a', armR=(0.05, 0.4), foreR=(-0.4, 0.15), armL=(-0.2, 0.5), foreL=(-0.85, 0.2), motion=dict(attack='overhead', heavy=0.8, cadence=0.9))
    f.body(arm=1.75, leg=1.5, belly=1.1, gut=0.35, muscle=1.2, neck=1.9, hands=('fist', 'open'))
    f.head(r=0.112, ears='round', nose=0.9, nose_w=1.9, brow=0.4, jaw=1.4, chin=1.2, mouth=1.0, cheek=1.2, eyes='#a07a5c', eye_r=0.3, age=1.2, skull=(0.96, 0.92, 0.95))
    P, r = f.P, f.r
    f.fig.add(kit.fuse([tube([P(-0.62, 0.35, 0.66), P(-0.3, 0.6, 0.85), P(0, 0.66, 0.92), P(0.3, 0.6, 0.85), P(0.62, 0.35, 0.66)], [r * 0.12, r * 0.18, r * 0.2, r * 0.18, r * 0.12], seg=9), tube([P(-0.45, 0.12, 0.74), P(-0.2, -0.1, 0.88), P(0.2, -0.1, 0.88), P(0.45, 0.12, 0.74)], [r * 0.07, r * 0.11, r * 0.11, r * 0.07], seg=8)], r * 0.05, 2), f.skin, 'head', detail=1.0)
    f.fig.add(ball(P(0, 0.24, 0.72), r * 0.37, sub=4), paint('#efe2bd', 'skin', rough=0.1, wash=0.3, edge=0), 'head', detail=1.0)
    f.fig.add(ball(P(0, 0.24, 0.98), r * 0.215, sq=(1, 1, 0.55), sub=3), paint('#f08a14', 'glow', emit=1.0), 'head', detail=0.9)
    f.fig.add(ball(P(0, 0.24, 1.08), r * 0.095, sq=(1, 1, 0.4), sub=2), paint('#080504', 'paint', edge=0), 'head', detail=0.6)
    grey, rnd = paint('#6a5a4a', 'fur', grain=0.9, edge=0.5), f.rnd
    f.fig.add(kit.join([tube([P(x, 0.62 + 0.1 * (1 - abs(x) * 1.4), 0.88 - 0.3 * abs(x)), P(x * 1.15 + rnd.uniform(-0.06, 0.06), 0.82, 1.08 - 0.3 * abs(x)), P(x * 1.45 + rnd.uniform(-0.1, 0.1), 0.72 + rnd.uniform(-0.12, 0.2), 1.25 - 0.4 * abs(x))], [r * 0.1, r * 0.085, r * 0.006], seg=6) for x in [(i / 12 - 0.5) * 1.35 for i in range(13)]], 'brow'), grey, 'head', detail=1.0)
    f.hair('#6a5a4a', 'wild', 0.9)
    f.beard('#6a5a4a', 1.5, width=1.1)
    grin(f, '#d8c89a', 0.4, 7)
    fleece(f, '#cfc0a0')
    wool = paint('#cfc0a0', 'fur', grain=0.9, wash=1.0, edge=0.5)
    J, sw = f.J, f.sw
    curls = []  # the cloak goes on down his back
    for i in range(120):
        a, v = rnd.uniform(1.75, 4.53), rnd.random()
        R = sw * (1.05 + 0.18 * v)
        curls.append(ball((math.sin(a) * R, J['chest'][1] + 0.06 - 0.44 * v, J['chest'][2] + math.cos(a) * R * 0.82 - 0.05 * v), rnd.uniform(0.025, 0.04), sub=2))
    o = kit.fuse(curls, 0.0085, 1)
    kit.noise_displace(o, 0.005, 0.016, seed=6)
    f.fig.add(o, wool, 'torso', detail=1.8)
    f.straps('#4e321d', cross=False)
    f.loincloth('#7a5a3c', long=0.25, tatter=0.6, belt='#3a2416')
    f.bracers('#4e321d', 'leather', upper=False)
    bark, wood = paint('#4e3a28', 'wood', wash=1.0, edge=0.7, grain=0.9), paint('#b08a5a', 'wood')
    log = tube([(0, -0.16, 0), (0.004, 0.0, 0), (-0.008, 0.2, 0.006), (0.01, 0.42, 0), (0.0, 0.56, 0)], [0.03, 0.034, 0.056, 0.08, 0.076], seg=18, samples=6)
    kit.noise_displace(log, 0.009, 0.05, seed=3)
    jag = [spike((math.sin(a) * 0.055, 0.53, math.cos(a) * 0.055), (math.sin(a) * 0.3, 1, math.cos(a) * 0.3), 0.06 + 0.035 * math.sin(a * 3) ** 2, 0.024, 5) for a in [i / 9 * 6.283 for i in range(9)]]
    stubs = [limb((math.sin(a) * 0.05, y, math.cos(a) * 0.05), (math.sin(a) * 0.125, y + 0.045, math.cos(a) * 0.125), 0.021, 0.014, seg=8) for a, y in ((0.7, 0.27), (2.9, 0.36), (4.9, 0.3), (1.8, 0.46), (5.9, 0.44))]
    f.hold('R', [(kit.join([log] + stubs, 'log'), bark, 1.8), (kit.join(jag, 'splinters'), wood, 1.0)], (HALF + 0.7, 0, -0.2), scale=1.1)
    f.done()


@recipe('greatcoat_battlemage')
def greatcoat_battlemage():
    f = person('greatcoat_battlemage', 0.92, '#c8a088', pose='staff', broad=1.2, legs=1.02, tall=1.26, base=0.35, tris=8400, flare='#6ab0ff', motion=dict(attack='thrust', cast='staff', cadence=1.2), **neck_up(0.92))
    silver, blue = paint('silver', 'metal', rough=0.26), paint('#3f6288', 'cloth', edge=0.5)
    f.hands('fist', 'open')
    f.trousers('#2c3038', 'mail', w=1.0)
    f.boots('#1c1e26', high=0.85, fold='#3a4458')
    f.vest(paint('#4a4e56', 'mail', edge=0.8), long=0.4, w=1.0)
    f.robe(blue, trim='silver', under=None, open_front=1.0, cuff=0.055, hang=0.03, folds=6, flare=0.85, hem=0.0, belt=None)
    J, sw = f.J, f.sw
    f.fig.add(kit.join([sheet(lambda u, v, q=q, i=i: (q * (0.018 + (0.035 + 0.05 * u) + 0.012 * v), J['chest'][1] + 0.055 - 0.05 * i - 0.045 * v, J['chest'][2] + sw * (1.16 - 0.5 * u * u) + 0.004 * i), 6, 4, 0.01) for q in (-1, 1) for i in range(3)], 'breastplates'), paint('#8a98a8', 'metal', rough=0.32, edge=0.8), 'torso', detail=1.0)
    f.fig.add(kit.join([ball((q * 0.05, J['chest'][1] + 0.045 - 0.05 * i, J['chest'][2] + sw * 1.2), 0.008, sub=2) for q in (-1, 1) for i in range(4)], 'buttons'), silver, 'torso', detail=0.4)
    high_collar(f, blue, high=0.055, wide=0.03, span=4.6, trim='silver')
    iron = paint('#6a7480', 'metal', rough=0.36, edge=0.9)
    for s, q in (('L', 1), ('R', -1)):
        f.pauldron(s, iron, silver, r=0.08, lames=3, spikes=0)
        f.fig.add(spike(add(J['shoulder' + s], (q * 0.06, 0.055, 0)), (q, 0.75, 0), 0.085, 0.02, 4), silver, 'arm' + s, detail=0.4)
    f.belt('#1c1e26', 'silver', h=1.6, gem='#3a8aff')
    f.head(age=1.1, jaw=1.1, chin=1.2, nose=1.2, nose_w=0.95, brow=1.6, cheek=1.2, ears='round', eyes='#5a8ac8', eye_glow=0.5)
    P, r = f.P, f.r
    hair = paint('#a8a8a8', 'fur', grain=0.8, edge=0.5)
    f.fig.add(kit.join([tube([P(q * 0.95, 0.35 - 0.16 * i, 0.15 - 0.2 * i), P(q * 1.08, 0.15 - 0.16 * i, -0.2 - 0.2 * i), P(q * (0.95 - 0.13 * i), -0.2 - 0.12 * i, -0.55 - 0.15 * i)], [r * 0.12, r * 0.16, r * 0.02], seg=7) for q in (-1, 1) for i in range(5)] + [ball(P(0, -0.1, -0.75), r * 0.55, sq=(1.3, 0.8, 0.6), sub=3)], 'fringe'), hair, 'head', detail=1.0)
    moustache(f, '#a8a8a8', 0.85, -0.2, 1.2)
    f.beard('#a8a8a8', 0.4, width=0.55)
    L = 1.08
    y = L * (1 - f.grip_at(L))
    parts = hafted.polearm(lambda y, fit: [], L, 0.0135, '#2a3040', kind='metal', fit=silver, collars=(0.15, 0.4, 0.65, 0.9), grip_at=f.grip_at(L))
    parts += [(kit.join([tube([(0, y - 0.02, 0), (math.sin(a) * 0.05, y + 0.025, math.cos(a) * 0.05), (math.sin(a) * 0.055, y + 0.085, math.cos(a) * 0.055), (math.sin(a) * 0.03, y + 0.15, math.cos(a) * 0.03)], [0.011, 0.0105, 0.009, 0.001], seg=7) for a in [i / 4 * 6.283 for i in range(4)]] + [tube([(q * 0.012, y - 0.035, 0), (q * 0.07, y - 0.02, 0), (q * 0.1, y + 0.03, 0)], [0.011, 0.0095, 0.001], seg=7) for q in (-1, 1)], 'claw'), silver, 1.1), (cut_gem((0, y + 0.07, 0), 0.045), paint('#2a7aff', 'glow', emit=1.7), 0.7)]
    f.staff(parts)
    f.done()


@recipe('flamescale_paragon')
def flamescale_paragon():
    f = person('flamescale_paragon', 0.9, '#d8a488', pose='guard', broad=1.12, legs=1.04, tall=1.18, base=0.35, tris=8400, flare='#ffb04a', cape=(0.83, -0.11), motion=dict(attack='slash', cadence=1.4), **neck_up(0.9))
    red, gold = paint('#c02a1c', 'metal', rough=0.28, edge=0.8), paint('gold', 'metal', rough=0.27)
    f.hands('fist', 'fist')
    f.trousers('#5a1a14', 'mail', w=1.0)
    f.plate(red, gold, w=1.0, shoulders=0.082, lames=4)
    J, sw = f.J, f.sw
    rows = [[], []]
    for row in range(8):  # dragon scales over breast and skirts
        t = row / 7
        y = lerp(J['chest'], J['hip'], 0)[1] + 0.06 - 0.33 * t
        R = sw * (1.09 - 0.12 * math.sin(min(1, t * 1.5) * math.pi) + 0.22 * max(0, t - 0.55))
        for i in range(17):
            a = (i + 0.5 * (row % 2)) / 17 * 6.283
            p = (math.sin(a) * R, y, J['chest'][2] * (1 - t) + math.cos(a) * R * 0.9)
            rows[(row + i) % 2].append(((row > 4), feather(p, kit.norm((math.sin(a) * 0.22, -1, math.cos(a) * 0.22)), 0.066, 0.024, (math.sin(a), 0.1, math.cos(a)))))
    for m, o in ((red, rows[0]), (paint('#e8541c', 'metal', rough=0.28, edge=0.8), rows[1])):
        for low, bone in ((False, 'torso'), (True, 'hips')):
            f.fig.add(kit.join([x for l, x in o if l == low], 'scales'), m, bone, detail=1.3)
    f.belt('#5a1a14', 'gold', h=1.4, gem='#ffb03a')
    f.cape('#c8862a', long=0.85, trim='gold', w=1.1, half='L', clasp='gold')
    f.head(age=0.05, jaw=0.95, chin=1.0, nose=0.85, nose_w=0.8, brow=1.2, cheek=1.15, ears='round', mouth=0.7, eyes='#8a5a2a', eye_r=1.1)
    f.hair('#5a2c18', 'long', 0.8)
    cap(f, red, rim=gold, y=0.18, h=1.3, w=1.12, nasal=False, ridge=True)
    P, r = f.P, f.r
    f.fig.add(kit.join([sheet(lambda u, v, q=q, i=i: P(q * (1.05 + 0.4 * v), 0.45 + 0.28 * i + (u - 0.5) * 0.36 * (1 - v) + 0.75 * v, -0.1 - 0.25 * i - (1.5 - 0.2 * i) * v), 5, 9, r * 0.08) for q in (-1, 1) for i in range(3)], 'wingcrest'), gold, 'head', detail=0.9)
    f.fig.add(sheet(lambda u, v: P(0, 1.25 + 0.75 * v * math.sin(0.3 + u * 2.4) - 0.9 * u * u, 0.55 - 1.9 * u - 0.5 * v), 16, 5, r * 0.14), red, 'head', detail=0.8)
    f.hold('R', weapons.sword(0.54, 0.05, guard='flared', guard_w=0.16, pommel='ball', grip=0.11, fit=gold, wrap='#5a1a14'), (0.4, 0, 0), scale=1.05)
    R = 0.165
    disc = lathe([(0, 0.045), (0.05, 0.041), (0.11, 0.024), (R, 0.0), (R, -0.012), (0.1, 0.01), (0, 0.028)], seg=44)
    boss = [lathe([(0, 0.075), (0.02, 0.068), (0.036, 0.045), (0.036, 0.03), (0, 0.03)], seg=20), kit.transform(ring((0, 0, 0), R, 0.0095, seg=44), at=(0, -0.004, 0)), kit.transform(ring((0, 0, 0), 0.1, 0.005, seg=36), at=(0, 0.03, 0))]
    flames = [kit.transform(tube([(0.045, 0.043, 0), (0.07, 0.04, 0.012), (0.085, 0.036, -0.006), (0.098, 0.031, 0.008)], [0.008, 0.009, 0.006, 0.001], seg=6), rot=(0, a, 0)) for a in [i / 10 * 6.283 for i in range(10)]]
    turn = lambda o: kit.transform(o, rot=(HALF, 0, 0))
    f.hold('L', [(turn(disc), red, 1.0), (turn(kit.join(boss, 'boss')), gold, 0.9), (turn(kit.join(flames, 'device')), paint('#ffb03a', 'metal', rough=0.25), 0.7)], (0, 0.3, 0), at=(0.04, 0.02, 0.05))
    f.done()


@recipe('coilshoulder_inventor')
def coilshoulder_inventor():
    f = person('coilshoulder_inventor', 0.9, '#d0ac94', pose='guard', broad=0.94, legs=1.1, tall=1.16, base=0.33, tris=8400, flare='#8af4ff', armL=(-0.4, 0.5), foreL=(-1.4, 0.15), motion=dict(attack='slash', cast='hands', cadence=1.9, twitch=0.5), **neck_up(0.9))
    slate, brass, copper = f.leather('#4a5460'), paint('#c8963a', 'metal', rough=0.3), paint('#c86a3a', 'metal', rough=0.28, edge=0.6)
    f.hands('fist', 'open')
    f.trousers('#2a2a30')
    f.boots('#1c1a1c', high=0.7)
    f.robe(slate, under='#8a7a5a', open_front=0.7, cuff=0.056, hang=0.03, folds=6, flare=0.82, hem=0.0, belt=None, kind='leather')
    J, sw, k = f.J, f.sw, f.k
    y = [J['chest'][1] + 0.05 - 0.052 * i for i in range(5)]
    w = lambda yy: 1.1 if yy > J['waist'][1] + 0.05 else 0.98
    f.fig.add(kit.join([tube([(x, yy, J['chest'][2] + sw * w(yy) * 0.98 - 2.5 * x * x) for x in (-0.05, 0, 0.05)], 0.0075, seg=7, sq=0.6) for yy in y], 'straps'), f.leather('#2a2420'), 'torso', detail=0.6)
    f.fig.add(kit.join([kit.transform(ring((0, 0, 0), 0.0125, 0.0036, seg=12), rot=(HALF, 0, 0), at=(0.018, yy, J['chest'][2] + sw * w(yy) * 0.98 + 0.008)) for yy in y], 'buckles'), brass, 'torso', detail=0.6)
    high_collar(f, '#4a5460', high=0.06, wide=0.02, span=5.0, kind='leather')
    volt = paint('#7af0ff', 'glow', emit=2.8)
    for s, q in (('L', 1), ('R', -1)):  # his coils
        a = add(J['shoulder' + s], (q * 0.01, 0.055, -0.01))
        b = add(a, (q * 0.045, 0.14, -0.03))
        f.fig.add(kit.join([coil(a, b, 0.036, 6, 0.0085), limb(a, b, 0.02, 0.02, seg=10)], 'coil'), copper, 'arm' + s, detail=1.4)
        f.fig.add(kit.join([kit.aim(lathe([(0, 0.012), (0.045, 0.01), (0.05, 0.0), (0.045, -0.01), (0, -0.012)], seg=20), kit.norm(kit.sub(b, a)), p) for p in (a, b)] + [ball(add(b, (q * 0.01, 0.032, -0.007)), 0.026, sub=3)], 'caps'), brass, 'arm' + s, detail=0.7)
        t = add(b, (q * 0.012, 0.055, -0.008))
        f.fig.add(kit.join([bolt(t, add(t, d), f.rnd, 0.0042, 5, 0.014) for d in ((q * 0.075, 0.06, 0.02), (-q * 0.05, 0.075, 0.03), (q * 0.03, 0.02, 0.09))], 'arcs'), volt, 'arm' + s, detail=0.7)
    f.belt('#2a2420', 'gold', h=1.5)
    f.head(age=0.9, jaw=0.82, chin=1.2, nose=1.4, nose_w=0.8, brow=1.3, cheek=1.6, ears='round', eyes='#7ac8d8', eye_r=1.15, eye_glow=0.4, skull=(0.92, 1.05, 1.0))
    f.hair('#d8d8dc', 'wild', 1.1)
    moustache(f, '#d8d8dc', 0.8, 0.2, 0.8)
    P, r = f.P, f.r
    f.fig.add(ring(P(0, 0.62, -0.02), r * 1.06, r * 0.1, rot=(-0.1, 0, 0), seg=34, flat=1.8), f.leather('#2a2420'), 'head', detail=0.5)
    for q in (-1, 1):
        c, d = P(q * 0.4, 0.74, 0.95), kit.norm((q * 0.18, 0.42, 1))
        f.fig.add(kit.aim(lathe([(r * 0.3, r * 0.16), (r * 0.38, r * 0.14), (r * 0.36, -r * 0.18), (r * 0.26, -r * 0.18)], seg=22), d, c), brass, 'head', detail=0.7)
        f.fig.add(kit.aim(ball((0, 0, 0), r * 0.3, sq=(1, 0.4, 1), sub=3), d, add(c, mul(d, r * 0.07))), paint('#4af0ff', 'glow', emit=1.8), 'head', detail=0.4)
    s = weapons.sword(0.52, 0.03, thick=0.011, section='ridge', guard='disc', guard_w=0.09, pommel='ball', grip=0.12, metal=paint('#3ab0e8', 'glow', emit=0.5), fit=copper, wrap='#2a2420')
    arcs = [bolt((0.012 * (-1) ** i, 0.12 + 0.13 * i, 0.008), (0.018 * (-1) ** (i + 1), 0.27 + 0.13 * i, -0.008), f.rnd, 0.0045, 6, 0.028) for i in range(4)] + [bolt((0, 0.6, 0), (0.05 * q, 0.72, 0.02), f.rnd, 0.004, 4, 0.014) for q in (-1, 1)]
    f.hold('R', list(s) + [(kit.join(arcs, 'lightning'), volt, 1.0), (coil((0, 0.075, 0), (0, 0.115, 0), 0.02, 3, 0.005), copper, 0.5)], (0.4, 0, 0), scale=1.05)
    f.done()


@recipe('goldlinen_colossus')
def goldlinen_colossus():
    f = mummy('goldlinen_colossus', 1.16, '#e8d8a8', 'staff', arm=1.2, leg=1.2, loose=3, tight=1.3, hands=('fist', 'open'), broad=1.45, base=0.44, tall=1.5, dark='#b8a070', flare='#ffe06a', boss=True, tris=12000, motion=dict(attack='slam', cast='staff', heavy=0.7, cadence=0.85), **neck_up(1.16))
    f.r, f.hb = 0.07 * f.k ** 0.75, 'head'
    f.P = hu.on_head(f.J, f.r)
    wrap(f, f.linen, head=False, torso=False, **f.wrap_kw)
    gold = god_mask(f, cloth='#1f3fb0', stripe='gold', eyes='#8ae0ff', glow=2.6, beard=True)
    P, r, J, sw = f.P, f.r, f.J, f.sw
    lapis = paint('#1f3fb0', 'gem', rough=0.12)
    red, white = paint('#b8281c', 'metal', rough=0.35), paint('#f0e8d4', 'cloth', wash=0.5, edge=0.4)
    f.fig.add(lathe([(0, 3.1 * r), (0.2 * r, 3.02 * r), (0.32 * r, 2.8 * r), (0.26 * r, 2.55 * r), (0.55 * r, 1.9 * r), (0.82 * r, 1.2 * r), (0.9 * r, 0.75 * r), (0, 0.75 * r)], c=P(0, 0.1, -0.2), seg=30), white, 'head', detail=1.1)
    red_wall = lambda u, v: P(math.sin(u * 6.283) * (1.12 + 0.12 * v), 0.75 + v * (0.95 + 1.25 * max(0, -math.cos(u * 6.283)) ** 3), math.cos(u * 6.283) * (1.12 + 0.08 * v) - 0.12 - 0.2 * v * max(0, -math.cos(u * 6.283)))
    f.fig.add(sheet(red_wall, 48, 9, r * 0.1), red, 'head', detail=1.3)
    f.fig.add(tube([red_wall(i / 36, 1.0) for i in range(37)], r * 0.055, seg=7, samples=1), gold, 'head', detail=0.5)
    f.fig.add(tube([P(0, 1.35, 1.12), P(0, 1.9, 1.35), P(0, 2.5, 1.55), P(0, 2.85, 1.35), P(0, 2.7, 1.1), P(0, 2.5, 1.2)], [r * 0.07, r * 0.065, r * 0.06, r * 0.055, r * 0.045, r * 0.02], seg=8), gold, 'head', detail=0.5)
    tomb_collar(f, [('gold', 'metal'), ('#1f3fb0', 'gem'), ('gold', 'metal'), ('#1f9a90', 'gem'), ('gold', 'metal'), ('#1f3fb0', 'gem'), ('gold', 'metal')], r=0.135, drop=0.12)
    bands = [ring(lerp(J['hip'], J['chest'], t), sw * (0.86 + 0.1 * t), 0.012, sq=0.88, seg=40, flat=2.4) for t in (0.1, 0.3, 0.5, 0.7)]
    f.fig.add(kit.join(bands, 'bands'), gold, 'torso', detail=1.0)
    f.fig.add(kit.join([tube([(q * sw * 0.7, J['chest'][1] - 0.02, J['chest'][2] + sw * 0.72), (0, J['waist'][1] + 0.02, J['waist'][2] + sw * 0.86), (-q * sw * 0.7, J['hip'][1] + 0.02, sw * 0.6)], 0.011, seg=8, sq=0.6) for q in (-1, 1)], 'cross'), gold, 'torso', detail=0.7)
    f.bracers('gold', upper=True)
    for s in 'LR':
        for t in (0.3, 0.75):
            f.fig.add(kit.aim(ring((0, 0, 0), f.leg_r * (1.35 - 0.3 * t), 0.0115, seg=22, flat=2.2), kit.norm(kit.sub(J['ankle' + s], J['knee' + s])), lerp(J['knee' + s], J['ankle' + s], t)), gold, 'shin' + s, detail=0.5)
    f.belt('#1f3fb0', 'gold', h=1.6)
    f.loincloth('#f0e4c0', 'cloth', long=0.2, tatter=0.0, belt=None, w=1.08)
    fn = lambda u, v: ((u - 0.5) * (0.075 + 0.06 * v), J['hip'][1] + 0.03 - 0.33 * v, sw * 0.95 + 0.045 * v)
    f.fig.add(sheet(fn, 6, 14, 0.011), lapis, 'hips', detail=0.8)
    f.fig.add(kit.join([tube([add(fn(x, v), (0, 0, 0.008)) for x in (0, 0.5, 1)], 0.0058, seg=6) for v in (0.08, 0.25, 0.42, 0.59, 0.76, 0.93)], 'bars'), gold, 'hips', detail=0.6)
    L = 1.3
    y = L * (1 - f.grip_at(L))
    light = paint('#ffc02a', 'glow', emit=0.9)
    shaft_ = hafted.polearm(lambda y, fit: [], L, 0.0165, 'gold', kind='metal', fit=lapis, collars=(0.12, 0.28, 0.44, 0.6, 0.76, 0.92), grip_at=f.grip_at(L))
    crook = [(0, y - 0.02, 0), (0, y + 0.08, 0), (0.015, y + 0.17, 0), (0.08, y + 0.22, 0), (0.145, y + 0.17, 0), (0.14, y + 0.1, 0), (0.1, y + 0.075, 0)]
    f.staff(shaft_ + [(tube(crook, [0.0165, 0.018, 0.019, 0.019, 0.017, 0.014, 0.009], seg=12, samples=6), gold, 1.3), (kit.join([kit.aim(ring((0, 0, 0), 0.0205, 0.0055, seg=16, flat=1.6), d, p) for p, d in (((0, y + 0.06, 0), (0, 1, 0)), ((0.04, y + 0.205, 0), (0.9, 0.5, 0)), ((0.12, y + 0.205, 0), (0.8, -0.6, 0)), ((0.147, y + 0.14, 0), (0, 1, 0)))], 'bands'), light, 0.6), (ball((0.072, y + 0.13, 0), 0.027, sub=3), light, 0.5)])
    f.done()


def white_wings(f, k, mats, shape, dz=0.0, dy=0.0, **kw):
    for s, q in (('L', 1), ('R', -1)):
        wg.feathered(f.fig, s, (q * f.sw * 0.42, f.J['shoulderL'][1] - 0.03 + dy, f.J['chest'][2] - f.sw * 0.75 + dz), k, mats, shape, **kw)


@recipe('blindfold_paladin')
def blindfold_paladin():
    f = person('blindfold_paladin', 1.06, '#f0dcc8', pose='guard', broad=1.25, legs=1.05, tall=1.4, base=0.42, tris=12000, boss=True, flare='#ffe89a', motion=dict(attack='slash', heavy=0.3, cadence=1.1), **neck_up(1.06))
    pearl, gold = paint('#e8e4d8', 'metal', rough=0.3, edge=0.4, wash=0.6), paint('gold', 'metal', rough=0.25)
    f.hands('fist', 'fist')
    f.trousers('#c8c0b0', 'mail', w=1.0)
    f.plate(pearl, gold, w=1.02, shoulders=0.095, lames=4)
    J, sw = f.J, f.sw
    f.loincloth('#f4f0e8', 'cloth', long=0.32, tatter=0.0, belt='#c8a04a')
    f.belt('#c8a04a', 'gold', h=1.3, gem='#ffe89a')
    f.fig.add(kit.join([spike((math.sin(a) * 0.024, J['chest'][1] + 0.01 + math.cos(a) * 0.024, J['chest'][2] + sw * 1.1), (math.sin(a), math.cos(a), 0), 0.034, 0.006, 4) for a in [i / 8 * 6.283 for i in range(8)]] + [ball((0, J['chest'][1] + 0.01, J['chest'][2] + sw * 1.1), 0.02, sq=(1, 1, 0.4), sub=3)], 'sun'), gold, 'torso', detail=0.7)
    f.r, f.hb = 0.076, 'head'
    P, r = hu.on_head(J, f.r), f.r
    f.P = P
    helm = lathe([(0, 1.35), (0.5, 1.22), (0.9, 0.75), (1.04, 0.2), (1.0, -0.5), (0.78, -1.05), (0, -1.1)], seg=38, sq=1.08)
    kit.transform(helm, scale=r, at=P(0, 0, -0.02))
    f.fig.add(helm, pearl, 'head', detail=1.4)
    f.fig.add(tube([P(math.sin(a) * 1.06, 0.2 + 0.05 * math.cos(a), math.cos(a) * 1.13 - 0.02) for a in [i / 30 * 6.283 for i in range(31)]], r * 0.19, seg=9, samples=1, sq=1.0), paint('#ffd85a', 'glow', emit=1.8), 'head', detail=0.8)
    f.fig.add(kit.join([tube([P(0, 0.42, 1.12), P(0, 1.1, 0.85), P(0, 1.42, 0.0), P(0, 1.0, -0.95)], [r * 0.07, r * 0.13, r * 0.13, r * 0.05], seg=8), tube([P(0, 0.0, 1.14), P(0, -0.5, 1.12), P(0, -1.0, 0.85)], [r * 0.05, r * 0.09, r * 0.05], seg=7)] + [sheet(lambda u, v, q=q, i=i: P(q * (1.02 + 0.32 * v), 0.4 + 0.3 * i + (u - 0.5) * 0.36 * (1 - v) + 1.0 * v, -0.15 - 0.2 * i - 1.1 * v), 5, 9, r * 0.07) for q in (-1, 1) for i in range(3)], 'crest'), gold, 'head', detail=1.3)
    white = [paint(c, 'cloth', wash=0.35, edge=0.3) for c in ('#f8f6f2', '#fdfcfa', '#f0ece4')]
    white_wings(f, 1.12, white, 'raised', n=(10, 9), long=0.36)
    f.hold('R', weapons.sword(0.68, 0.055, guard='flared', guard_w=0.18, pommel='ball', grip=0.13, metal=paint('#fff4d0', 'metal', rough=0.2), fit=gold, wrap='#f0e4c8') + [(kit.join([tube([(0, 0.13 + 0.45 * t, z) for t in (0, 0.5, 1)], [0.001, 0.0065, 0.001], seg=6) for z in (-0.008, 0.008)], 'light'), paint('#ffe89a', 'glow', emit=2.4), 0.5)], (0.35, 0, 0))
    f.hold('L', weapons.kite(0.6, 0.36, face='#f0ece0', charge='#e0b03a', device='chevron', rim=gold, boss=gold), (0, 0.3, 0), at=(0.04, 0, 0.055))
    f.done()


@recipe('snowbeard_tengu')
def snowbeard_tengu():
    f = Folk('snowbeard_tengu', 1.02, 0.4, '#b81f1c', pose='guard', broad=1.2, legs=1.02, tall=1.34, tris=8400, flare='#ffe0a0', skin_kw=dict(rough=0.35, wash=0.8), motion=dict(attack='great', cadence=1.3), **neck_up(1.02))
    f.claw = '#d8a83a'
    f.mats = [paint(c, 'cloth', edge=0.6, rough=0.35) for c in ('#17161c', '#f0ece4', '#2a2830')]
    gold = paint('gold', 'metal', rough=0.27)
    f.hands('fist', 'open', r=1.1)
    f.robe('#c8301c', trim='gold', under='#f0ece4', open_front=0.65, cuff=0.105, hang=0.18, folds=10, belt=None, tabard=None)
    J, sw = f.J, f.sw
    f.fig.add(lathe([(sw * 0.86, 0.035), (sw * 0.95, 0.03), (sw * 0.95, -0.03), (sw * 0.86, -0.035)], c=J['waist'], seg=40, sq=0.9), paint('#17161c', 'cloth', edge=0.6), 'torso', detail=0.7)
    for q in (-1, 1):  # the stole with its woollen balls
        path = [(q * sw * 0.55, J['shoulderL'][1] + 0.045, -0.02), (q * sw * 0.52, J['chest'][1] + 0.03, J['chest'][2] + sw * 1.02), (q * sw * 0.42, J['waist'][1] + 0.02, J['waist'][2] + sw * 0.98), (q * sw * 0.48, J['hip'][1] - 0.1, sw * 1.08)]
        f.fig.add(tube(path, 0.02, seg=8, sq=0.4), paint('#f0ece4', 'cloth', edge=0.4), 'torso', detail=0.8)
        f.fig.add(kit.join([ball(add(kit.F(p), (0, 0, 0.018)), 0.026, sub=3) for p in kit._spline([kit.V(p) for p in path[1:3]], 2)[:3]], 'pompons'), paint('#e8a82a', 'fur', grain=0.8), 'torso', detail=0.7)
    bird_legs(f)
    ruff(f, rows=3, long=0.1)
    f.head(r=0.084, age=1.1, jaw=1.15, chin=1.1, nose=0.3, nose_w=0.9, brow=2.0, cheek=1.35, ears='point', ear=0.7, eyes='#ffe06a', eye_glow=2.4, eye_r=1.2)
    P, r = f.P, f.r
    f.fig.add(tube([P(0, 0.02, 0.9), P(0, 0.0, 1.35), P(0, 0.04, 1.85), P(0, 0.12, 2.25)], [r * 0.2, r * 0.17, r * 0.15, r * 0.1], seg=11), f.skin, 'head', detail=0.8)
    white = paint('#f4f0e8', 'fur', grain=0.8, edge=0.3)
    f.fig.add(kit.join([tube([P(q * (0.12 + 0.13 * i), 0.4 + 0.04 * i, 1.0 - 0.07 * i), P(q * (0.25 + 0.17 * i), 0.62 + 0.09 * i, 1.12 - 0.1 * i), P(q * (0.5 + 0.22 * i), 0.7 + 0.13 * i, 0.98 - 0.13 * i)], [r * 0.1, r * 0.11, r * 0.01], seg=7) for q in (-1, 1) for i in range(5)], 'brows'), white, 'head', detail=0.8)
    f.beard('#f4f0e8', 2.8, width=1.0)
    moustache(f, '#f4f0e8', 1.2, -0.8, 1.4)
    f.hair('#f4f0e8', 'long', 1.1)
    box_ = lathe([(0, 0.42), (0.34, 0.4), (0.42, 0.0), (0.36, -0.04), (0, -0.04)], seg=6)  # the little black cap
    kit.transform(box_, scale=r, at=P(0, 1.02, 0.35), rot=(0.25, 0, 0))
    f.fig.add(box_, paint('#17161c', 'cloth', edge=0.7), 'head', detail=0.5)
    f.fig.add(kit.join([tube([P(q * 0.35, 1.02, 0.4), P(q * 0.95, 0.35, 0.4), P(q * 0.75, -0.6, 0.6)], r * 0.035, seg=5) for q in (-1, 1)], 'cords'), gold, 'head', detail=0.3)
    white_wings(f, 1.02, f.mats, 'raised', n=(9, 8), long=0.36)
    s = weapons.sword(0.72, 0.056, curve=0.075, section='ridge', guard='disc', guard_w=0.085, pommel='ball', grip=0.17, metal=paint('#d8dce0', 'metal', rough=0.18), fit=gold, wrap='#17161c', profile=lambda t: 1.0 if t < 0.88 else max(0.0, 1 - ((t - 0.88) / 0.12) ** 1.6))
    f.hold('R', s, (0.35, 0, 0))
    f.done()


@recipe('prismscale_empress')
def prismscale_empress():
    gold = paint('gold', 'metal', rough=0.24)
    f = drac('prismscale_empress', 1.12, '#b81f3a', '#e8c86a', '#2a4ac8', pose='staff', broad=1.15, horn=[(0.5, 0.65, -0.1), (0.85, 1.25, -0.5), (0.9, 1.7, -1.3), (1.05, 2.4, -1.7)], horn_c='#d8a83a', thick=0.3, eyes='#ffe06a', claw='#d8a83a', tail_r=1.3, base=0.45, tall=1.5, tris=12000, boss=True, flare='#ffd0ff', skin_kw=dict(rough=0.16), motion=dict(attack='sweep', cast='staff', heavy=0.5, cadence=1.0))
    J, sw, k = f.J, f.sw, f.k
    # the colours shift from scale to scale
    for s, q in (('L', 1), ('R', -1)):
        f.pauldron(s, gold, gold, r=0.08, lames=4, spikes=2)
    f.bracers(gold, trim='gold')
    rows = {}
    cols = ('#d8243a', '#e8a02a', '#1fa85a', '#1f8ad8', '#5a3ad8')
    for row in range(9):
        t = row / 8
        y = J['chest'][1] + 0.055 - 0.36 * t
        R = sw * (1.02 - 0.12 * math.sin(min(1, t * 1.6) * math.pi) + 0.25 * max(0, t - 0.5))
        for i in range(17):
            a = (i + 0.5 * (row % 2)) / 17 * 6.283
            if t > 0.55 and abs(math.sin(a)) < 0.42 and math.cos(a) < 0:
                continue  # room for the tail
            p = (math.sin(a) * R, y, J['chest'][2] * (1 - t) + math.cos(a) * R * 0.88)
            rows.setdefault((cols[(row + int(2.5 + 2.4 * math.sin(a * 2 + row * 0.5))) % 5], 'torso' if t < 0.45 else 'hips'), []).append(feather(p, kit.norm((math.sin(a) * 0.2, -1, math.cos(a) * 0.2)), 0.068 * k / 1.2, 0.024, (math.sin(a), 0.1, math.cos(a))))
    for (c, bone), o in rows.items():
        f.fig.add(kit.join(o, 'prism'), paint(c, 'gem', rough=0.1, edge=0.8), bone, detail=0.6)
    f.belt('#d8a83a', 'gold', h=1.4, gem='#ff5ae0')
    f.loincloth('#2a1a5a', 'cloth', long=0.3, tatter=0.0, belt=None)
    P, r = f.P, f.r
    f.circlet('gold', points=9, rise=0.9, gem='#ff5ae0')
    for x, c in ((-0.7, '#1fd87a'), (0.7, '#1fd87a'), (-1.2, '#3a9aff'), (1.2, '#3a9aff')):
        f.fig.add(cut_gem(P(math.sin(x) * 1.0, 0.68, math.cos(x) * 1.0 - 0.05), r * 0.14, rot=(HALF, 0, 0)), paint(c, 'glow', emit=1.2), 'head', detail=0.2)
    bat(f, paint('#2a7ad0', 'leather', rough=0.18, edge=0.6, vary=0.3), paint('#8a1f5a', 'scale', rough=0.2), 1.18, 'raised', scallop=0.26, thick=0.025, veins=paint('#ffb0f0', 'glow', emit=0.7))
    tail_spikes(f, gold, 10, 0.07, 0.014)
    pole(f, hafted.halberd_head, 1.18, 0.015, '#2a1a5a', kind='metal', collars=(0.15, 0.35, 0.55, 0.75, 0.88), fit=gold)
    f.done()


@recipe('sixwinged_radiance')
def sixwinged_radiance():
    f = floating('sixwinged_radiance', 1.0, '#f4e4cc', pose='pray', broad=0.98, tall=1.5, base=0.42, lift=0.13, tris=12000, boss=True, flare='#fff0a0', armR=(-0.3, 0.95), foreR=(-0.75, 0.7), armL=(-0.3, 0.95), foreL=(-0.75, 0.7), skin_kw=dict(wash=0.4), motion=dict(cast='hands', attack='slam', cadence=0.9, hover=0.06))
    gold, light, ivory = paint('gold', 'metal', rough=0.24), paint('#ffe07a', 'glow', emit=1.8), paint('#f4f0e6', 'cloth', wash=0.4, edge=0.3)
    f.hands('open', 'open')
    f.robe(ivory, trim='gold', under='#e8d4a0', open_front=0.35, cuff=0.08, hang=0.14, folds=12, weights=f.w, tatter=0.15, hem=0.03, belt=None, tabard='#e8d4a0', tab_trim='gold', width=0.95)
    J, sw = f.J, f.sw
    pearl = paint('#f0ece0', 'metal', rough=0.28, edge=0.4, wash=0.5)
    hu.plate_torso(f.fig, J, pearl, gold, w=0.98)
    for s in 'LR':
        f.pauldron(s, pearl, gold, r=0.07, lames=3)
    f.bracers('gold')
    f.belt('#e8d4a0', 'gold', h=1.4, gem='#fff0a0')
    f.r, f.hb = 0.072, 'head'
    P, r = hu.on_head(J, f.r), f.r
    f.P = P
    f.fig.add(ball(P(0, 0.05, -0.03), r, sq=(0.93, 1.1, 1.0), sub=4), ivory, 'head', detail=0.6)
    face = lambda u, v: P(math.sin((u - 0.5) * 2.6) * (1.0 - 0.45 * max(0, v - 0.5) ** 1.1 * 1.7), 0.95 - 2.0 * v, 0.06 + math.cos((u - 0.5) * 2.6) * 1.0 + 0.17 * math.exp(-((u - 0.5) / 0.08) ** 2) * math.sin(v * 3.1) - 0.08 * (2 * v - 1) ** 2)
    f.fig.add(sheet(face, 26, 22, r * 0.09), gold, 'head', detail=1.4)
    f.fig.add(kit.join([tube([P(q * 0.18, 0.1, 1.08), P(q * 0.42, 0.14, 1.0), P(q * 0.68, 0.14, 0.8)], [r * 0.02, r * 0.07, r * 0.02], seg=7) for q in (-1, 1)], 'eyes'), paint('#fff8d8', 'glow', emit=3.2), 'head', detail=0.5)
    halo(f, gold, R=1.75, r=0.1, rays=20, long=0.95, at=(0, 0.25, -0.55), ray_r=0.13)
    f.fig.add(ring(P(0, 0.25, -0.5), r * 1.5, r * 0.06, rot=(HALF, 0, 0), seg=40), light, 'head', detail=0.6)
    white = [paint(c, 'cloth', wash=0.3, edge=0.25) for c in ('#fbf8f0', '#fffdf6', '#f0dca0')]
    # three pairs: raised, spread, folded down
    white_wings(f, 1.0, white, 'raised', dy=0.03, dz=-0.03, n=(8, 6), long=0.36, detail=0.55)
    ch = J['chest']
    for s, q in (('L', 1), ('R', -1)):
        for pair, (base, ang, L, n) in enumerate((((q * sw * 0.45, ch[1] + 0.0, ch[2] - sw * 0.8), 0.12, 0.5, 9), ((q * sw * 0.4, ch[1] - 0.07, ch[2] - sw * 0.75), -0.85, 0.42, 8))):
            bone = '%s%d%s' % ('pinion', pair, s)
            d = (q * math.cos(ang), math.sin(ang), -0.25)
            f.fig.bone(bone, 'torso', base, add(base, mul(d, L * 0.5)))
            arm = [base, add(base, add(mul(d, L * 0.3), (0, 0.05, 0))), add(base, mul(d, L * 0.6))]
            f.fig.add(tube(arm, [0.026, 0.022, 0.01], seg=9), white[1], bone, detail=0.5)
            fine = [kit.F(p) for p in kit._spline([kit.V(p) for p in arm], 8)]
            down = (q * math.sin(ang) * 0.9, -math.cos(ang) * 0.9, -0.1)
            for m, LL, z in ((white[0], 1.0, 0.0), (white[1], 0.55, 0.009), (white[2], 0.3, 0.017)):
                fs = []
                for i in range(n + 3):
                    t = i / (n + 2)
                    p = add(fine[int(t * (len(fine) - 1))], (0, 0, z))
                    e = kit.norm(add(mul(d, 0.25 + 1.1 * t ** 1.5), mul(down, 1.05 - 0.75 * t)))
                    fs.append(feather(p, e, L * LL * (0.42 + 0.3 * t), 0.028, (0, 0, 1), -0.06))
                f.fig.add(kit.join(fs, 'pinions'), m, bone, detail=0.8)
            tip = kit.norm(add(mul(d, 1.35), mul(down, 0.3)))
            f.fig.add(feather(add(fine[-1], (0, 0, 0.012)), tip, L * 0.42, 0.011, (0, 0, 1)), light, bone, detail=0.3)
    wisps(f, 6, 0.13, 0.24, 0.08, '#e8b84a', '#fff8d8', alpha=0.3, glow=0.5)
    f.done()


@recipe('crownneck_hydra')
def crownneck_hydra():
    b = Beast('crownneck_hydra', '#5a7a30', k=1.42, height=1.24, base=0.45, tris=12400, boss=True, kind='scale', claw='#2a2418', hip=(0.24, -0.17), withers=(0.25, 0.05), chest=0.135, loin=0.125, rump=0.118, wide=1.2, x=0.095, sprawl=0.05, fore='lizard', hind='lizard', leg=0.06, shin=0.048, ankle=0.039, feet='claw', foot=0.032, flare='#c8f070', motion=dict(cadence=1.1, stride=0.3, heavy=0.7))
    k, fig = b.k, b.fig
    dark, pale, moss = paint('#33441c', 'scale', edge=0.5), paint('#b0a868', 'scale', wash=0.7), paint('#7a9a34', 'fur', grain=0.8)
    necks = []
    for row, (n, spread, y, z, r) in enumerate(((7, 0.31, 0.44, 0.25, 0.03), (9, 0.33, 0.6, 0.13, 0.028), (10, 0.3, 0.74, 0.0, 0.026))):
        for i in range(n):
            t = i / (n - 1) * 2 - 1
            if row == 0 and i == 3:
                continue
            a = t * (1.15 if row else 1.35)
            wob = 0.03 * math.sin(i * 2.6 + row)
            e = b.S(math.sin(a) * spread, 0.3 + (y - 0.3) * (0.55 + 0.45 * math.cos(a)) + wob, z - 0.02 * abs(t) + 0.03 * math.cos(i * 1.9))
            p0 = b.S(math.sin(a) * 0.075, 0.3 + 0.02 * row, 0.12 - 0.055 * row)
            mid = b.S(math.sin(a) * spread * 0.62, 0.3 + (y - 0.3) * 0.45, z - 0.06 - 0.02 * row)
            up = add(e, b.S(-math.sin(a) * 0.02, -0.055, -0.05))
            necks.append((row, i, t, [p0, mid, up, e], r))

    def more(tk):
        for j, (row, i, t, p, r) in enumerate(necks):
            b.bone('neck%d' % j, 'torso', p[0], p[2])
            fine = [kit.F(x) for x in kit._spline([kit.V(x) for x in p], 4)]
            m = len(fine) - 1
            R = lambda q: (0.042 - (0.042 - r * 0.72) * q / m) * k
            for q in range(m):
                tk.add(limb(fine[q], fine[q + 1], R(q), R(q + 1), rings=3), 'neck%d' % j)
    b.body(extra=more, neck=((0.32, 0.15, 0.065), (0.42, 0.21, 0.045), (0.5, 0.21, 0.038), (0.55, 0.26, 0.036)), tail=((0.22, -0.25, 0.076), (0.13, -0.33, 0.06), (0.06, -0.31, 0.044), (0.045, -0.2, 0.03), (0.035, -0.06, 0.005)), tail_x=(0, 0.03, 0.13, 0.24, 0.31), dress=[b.scales([b.hide, dark, pale], 0.024, pattern=lambda p, n: 2 if n[1] < -0.35 or (p[1] > 0.36 * k and n[2] > 0.72) else 1 if math.sin(p[2] * 24 + p[1] * 14) > 0.55 else 0), b.warts(moss, 0.014, 0.03, lambda p, n: n[1] > 0.55 and p[1] < 0.42 * k and p[2] < 0.02, sq=0.6, detail=0.6)])
    fig.add(b.tail_run(lambda p, d, r, t: spike(add(p, (0, r * 0.75, 0)), add((0, 1, 0), mul(d, 0.8)), 0.045 * k * (1.1 - 0.6 * t), 0.015 * k, 5), 9, 0.05, 0.92), dark, weights=b.near, detail=0.5)
    look = dict(wide=0.68, tip=0.42, deep=0.72, drop=0.1, ear=None, eye='#ffc83a', glow=2.4, slit=False, nose=None, nostrils=False, brow=1.4)
    b.head(0.044, 0.12, long=1.45, gape=0.5, teeth=5, fang=0.5, tongue='#a02838', horn='nub', horn_mat='#8a8050', thick=0.26, **look)
    for j, (row, i, t, p, r) in enumerate(necks):  # simple heads, each turned its own way
        beast_head(fig, add(p[3], b.S(0, 0.006, 0.014)), r * k * 1.05, b.hide, 'neck%d' % j, 'neck%d' % j, pitch=0.15 + 0.2 * math.sin(j * 1.7), yaw=t * 0.75 + 0.2 * math.sin(j * 2.3), gape=0.25 + 0.35 * ((j * 0.618) % 1), long=1.4 + 0.15 * (j % 3), teeth=2, fang=0.55, tongue=None, detail=0.24, seed=j + 2, **look)
    b.done()


@recipe('northgale_centaur')
def northgale_centaur():
    k = 1.12
    pearl, frost = paint('#e4ecf4', 'fur', grain=0.4, edge=0.4, wash=0.7), paint('#a8d0ec', 'fur', grain=0.7, edge=0.4)
    f = Taur('northgale_centaur', k, '#a8b8d0', pearl, frost, paint('#7ab8dc', 'gem', rough=0.12), size=0.92, pose='staff', broad=1.4, tall=1.3, flare='#c8f4ff', motion=dict(attack='thrust', cadence=1.3))
    f.fig.tris, f.fig.boss = 12000, True
    f.body(arm=1.3, chest=1.05, belly=0.85, muscle=1.4, neck=1.4, hands=('fist', 'open'), legs=False)
    ice, silver = paint('#b8ecff', 'gem', rough=0.05, emit=0.25), paint('#b8c8d8', 'metal', rough=0.25)
    f.pauldron('R', silver, ice, r=0.085, lames=4, spikes=1)
    f.pauldron('L', silver, ice, r=0.085, lames=4, spikes=1)
    f.bracers(silver)
    f.mantle(paint('#eef6fc', 'fur', grain=0.8, edge=0.4), r=0.15, drop=0.07, points=13, jag=0.03, fur='#cfe4f4')
    f.straps('#4a78a8', studs='silver')
    f.belt('#4a78a8', 'silver', h=1.6, gem='#5ad8ff')
    S = lambda *p: tuple(x * k for x in p)
    out = []
    for i in range(15):  # the tail is driven ice
        a = (i % 5 - 2) * 0.3
        L = 0.26 + 0.05 * ((i * 0.618) % 1)
        p = S(0.0, 0.42 - 0.02 * (i // 5), -0.27)
        d = kit.norm((math.sin(a) * 0.55 + 0.25, 0.2 - 0.38 * (i // 5), -0.75))
        out.append(crystal(p, d, L * k * 0.8, 0.018 * k, 5))
    f.fig.add(kit.join(out, 'icetail'), ice, 'hips', detail=1.5)
    f.head(age=0.7, jaw=1.2, chin=1.15, nose=1.2, nose_w=1.0, brow=1.6, cheek=1.2, ears='point', ear=0.8, eyes='#5ae0ff', eye_glow=2.4)
    f.hair('#eef4fa', 'long', 1.3, wind=0.8)
    f.beard('#eef4fa', 1.3)
    f.circlet('silver', points=5, rise=0.6, gem='#5ad8ff')
    mats = [paint('#9ad4f4', 'gem', rough=0.12, edge=0.7), paint('#e0f4ff', 'cloth', wash=0.4, edge=0.5), paint('#f4faff', 'cloth', wash=0.3)]
    white_wings(f, 0.78, mats, 'raised', n=(8, 7), long=0.34)
    L = 1.15
    pole(f, lambda y, fit: [(kit.join([crystal((0, y - 0.03, 0), (0, 1, 0), 0.26, 0.032, 6, tip=0.7)] + [crystal((0, y - 0.01, 0), kit.norm((math.sin(a), 0.9, math.cos(a))), 0.1, 0.0145, 5) for a in (0.6, 2.2, 3.8, 5.3)], 'icehead'), ice, 1.5)], L, 0.0145, '#8ab8d8', kind='gem', collars=(0.35, 0.65, 0.92), fit=silver)
    f.done()


@recipe('mothback_lancer')
def mothback_lancer():
    km = 1.22
    fig = Figure('mothback_lancer', height=1.02, base_r=0.36, tris=8400, motion=dict(plan='flyer', flutter=False, rider=True, drop=0.3, cadence=1.6, flare='#d8c8ff'))
    plinth(fig, 'monster')
    S = lambda x, y, z: (x * km, 0.4 + y * km, z * km)
    fig.bone('hips', None, S(0, -0.02, -0.03), S(0, 0, 0.02))
    fig.bone('mhead', 'hips', S(0, 0.01, 0.11), S(0, 0.02, 0.19))
    fig.socket('mhead', S(0, 0.03, 0.24))
    white, lav = paint('#e4dcf0', 'fur', edge=0.5), paint('#a898cc', 'cloth', edge=0.5)
    fig.add(kit.fuse([ball(S(0, 0.0, 0.06), 0.062, sq=(1, 0.95, 1.2)), tube([S(0, 0.0, 0.02), S(0, -0.012, -0.07), S(0, -0.03, -0.16), S(0, -0.045, -0.25)], [0.05, 0.056, 0.044, 0.008], seg=14)], 0.005, 2), white, 'hips', detail=1.3)
    rnd = random.Random(5)
    fluff = []
    for r in range(3):
        for i in range(15):
            a = i / 15 * 6.283 + r * 0.2
            d = kit.norm((math.sin(a), math.cos(a), 0.6 - 0.6 * r))
            p = add(S(0, 0.0, 0.085 - 0.03 * r), mul(d, 0.05 * km))
            fluff.append(tube([p, add(p, mul(d, 0.028)), add(p, add(mul(d, 0.048), (0, -0.012, -0.012)))], [0.0125, 0.013, 0.001], seg=5))
    fig.add(kit.join(fluff, 'ruff'), white, 'hips', detail=1.3)
    fig.add(kit.join([kit.aim(ring((0, 0, 0), (0.057 - 0.009 * i) * km, 0.0065, seg=18), (0, 0.15, 1), S(0, -0.014 - 0.009 * i, -0.075 - 0.045 * i)) for i in range(4)], 'rings'), lav, 'hips', detail=0.5)
    fig.add(ball(S(0, 0.015, 0.15), 0.043 * km), white, 'mhead', detail=0.8)
    for q in (-1, 1):
        fig.add(ball(S(q * 0.031, 0.022, 0.168), 0.021 * km, sub=3), paint('#2a1038', 'gem', rough=0.04, emit=0.25), 'mhead', detail=0.7)
        path = [S(q * 0.014, 0.05, 0.165), S(q * 0.05, 0.1, 0.21), S(q * 0.1, 0.12, 0.245), S(q * 0.15, 0.11, 0.25)]
        fine = [kit.F(p) for p in kit._spline([kit.V(p) for p in path], 6)]
        comb = [tube(path, [0.006, 0.005, 0.0035, 0.001], seg=5)]
        for i in range(2, len(fine) - 1):
            L = 0.036 * math.sin(i / len(fine) * math.pi) + 0.006
            comb += [tube([fine[i], add(fine[i], (q * 0.012, up * L, 0.006))], [0.0028, 0.0008], seg=4, samples=1) for up in (-1, 1)]
        fig.add(kit.join(comb, 'antennae'), white, 'mhead', detail=1.0)
        fig.add(kit.join([tube([S(q * 0.03, -0.035, 0.09 - 0.05 * i), S(q * 0.075, -0.08, 0.1 - 0.06 * i), S(q * 0.05, -0.15, 0.09 - 0.06 * i)], [0.0085, 0.0065, 0.002], seg=5) for i in range(3)], 'legs'), lav, 'hips', detail=0.4)
    dark = paint('#3a1f58', 'cloth', edge=0.2)
    for s, q in (('L', 1), ('R', -1)):
        root = S(q * 0.04, 0.01, 0.06)
        pane(fig, s, root, [(0.14, 0.1, 0.1), (0.3, 0.17, 0.12), (0.41, 0.17, 0.08), (0.39, 0.12, 0.0), (0.41, 0.09, -0.07), (0.3, 0.05, -0.1), (0.2, 0.02, -0.09), (0.1, 0.0, -0.05)], '#a89cc8', '#efeaf8', lav, parent='hips', alpha=0.72, glow=0.12, veins=6)
        low = S(q * 0.035, -0.005, -0.02)
        fig.bone('tip' + s, 'wing' + s, low, add(low, (q * 0.2, 0, -0.1)))
        pane(fig, s, low, [(0.16, 0.03, -0.03), (0.29, 0.03, -0.08), (0.3, 0.01, -0.18), (0.21, 0.0, -0.2), (0.2, -0.02, -0.28), (0.1, -0.02, -0.2)], '#9a8cc0', '#e8e0f6', lav, bone='tip', alpha=0.72, glow=0.12, veins=5, first=False)
        for bone, c, r in (('wing', add(root, (q * 0.27, 0.105, 0.01)), 0.056), ('tip', add(low, (q * 0.2, 0.01, -0.11)), 0.042)):
            n = kit.norm((-q * 0.33, 1, 0.05))
            for z in (1, -1):
                at = lambda d: add(c, mul(n, z * d))
                for d, k2, m in ((0.005, 1.0, dark), (0.009, 0.62, paint('#b89ae0', 'glow', emit=0.8)), (0.013, 0.34, paint('#0f0618', 'gem', rough=0.05))):
                    fig.add(kit.aim(ball((0, 0, 0), r * k2, sq=(1, 0.08, 0.85), sub=3), n, at(d)), m, bone + s, detail=0.4)
    # the rider (torso, head and arms are his; hips are the moth)
    f = _rider(fig, S(0, 0.05, 0.0)[1], S(0, 0, 0.0)[2])
    f.body(arm=0.9, chest=0.95, belly=0.9, muscle=0.7, neck=1.1, hands=('fist', 'fist'), legs=False)
    f.vest('#6a4a2a', long=0.25, studs='iron', tatter=0.03, w=1.05)
    iron = paint('#8a8e94', 'metal', rough=0.4, edge=0.9, vary=0.2)
    for s in 'LR':
        f.pauldron(s, iron, 'iron', r=0.075, lames=2)
    J, k = f.J, f.k
    for s, q in (('L', 1), ('R', -1)):  # knees gripping the moth
        h = add(J['hip'], (q * 0.035, -0.005, 0.0))
        kn = add(h, (q * 0.055, -0.015, 0.085))
        an = add(kn, (q * 0.0, -0.1, -0.03))
        fig.add(kit.fuse([limb(h, kn, 0.03, 0.025), limb(kn, an, 0.024, 0.017), ball(kn, 0.026)], 0.004, 1), f.leather('#5a4026'), 'hips', detail=0.7)
        fig.add(kit.fuse([ball(an, 0.021), limb(an, add(an, (q * 0.004, -0.014, 0.05)), 0.021, 0.016)], 0.004, 1), f.leather('#3a2616'), 'hips', detail=0.5)
        fig.add(tube([S(q * 0.02, 0.05, 0.1), add(S(q * 0.03, 0.05, 0.1), (0, 0.02, -0.03)), J['handL']], 0.004, seg=5), f.leather('#3a2616'), 'hips', detail=0.3)
    fig.add(kit.transform(ball((0, 0, 0), 0.062, sq=(1.05, 0.4, 1.25), sub=4), at=add(J['hip'], (0, -0.025, 0))), f.leather('#8a3a24'), 'hips', detail=0.6)
    f.head(r=0.078, age=0.5, jaw=1.1, chin=1.1, nose=1.6, nose_w=1.2, brow=1.1, cheek=1.2, ears='bat', ear=1.05, eyes='#ffd03a', eye_glow=1.8, eye_r=1.3)
    grin(f, '#efe4c0', 0.5, 9)
    cap(f, f.leather('#6a4426'), rim=iron, y=0.32, h=1.2, w=1.08)
    P, r = f.P, f.r
    fig.add(kit.join([tube([P(0, 1.2, -0.1 - 0.1 * i), P(0.05 * i, 2.0 - 0.1 * i, -0.35 - 0.3 * i), P(0.1 * i, 2.1 - 0.35 * i, -1.0 - 0.35 * i)], [r * 0.12, r * 0.17, r * 0.01], seg=7) for i in range(4)], 'plume'), paint('#d8302a', 'fur', grain=0.7), 'head', detail=0.8)
    f.hold('R', hafted.polearm(hafted.spearhead(0.045, 0.14), 0.78, 0.0105, '#8a6238', collars=(0.88,), grip_at=0.42), (0.95, 0, 0.12), scale=1.0)
    f.done()


def _rider(fig, top, z, size=0.5):
    f = Folk.__new__(Folk)
    s = hu.stand(size, broad=1.05, armR=(-0.75, 0.35), foreR=(-0.75, 0.0), armL=(-0.45, 0.25), foreL=(-1.1, -0.2))
    for n in ('hipY', 'waistY', 'shoulderY', 'neckY', 'headY'):
        s[n] += top - 0.44 * size / 0.8
    f.fig, f.k, f.st, f.lower = fig, size / 0.8, s, 'none'
    f.J = hu.upper(fig, s, z=z, keep_hips=False)
    for side, q in (('L', 1), ('R', -1)):  # cloth weights ask for them
        f.J['knee' + side], f.J['ankle' + side] = (q * 0.05, 0.2, 0), (q * 0.05, 0.03, 0)
    f.skin, f.rnd = paint('#76883a', 'skin', wash=0.8, edge=0.4), random.Random(11)
    f.sw, f.arm_r, f.leg_r = f.J['shoulderL'][0], 0.034 * f.k, 0.046 * f.k
    return f
