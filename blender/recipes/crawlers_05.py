"""json/items_05.json: spiders, moth, wasps, slimes and eyes."""

import math
import random

from families import hafted, ooze, weapons
from families.arachnid import hanging, line_on, pane, patch, spider
from families.creepers import scuttler, scuttler_leg
from families.folk import Folk
from families.shapes import crystal, hull, place, spike
from families.trinkets import skull
from lib import kit, surface
from lib.anatomy import plinth
from lib.figure import Figure
from lib.kit import add, ball, lathe, lerp, limb, mul, ring, sheet, tube
from lib.mats import paint
from recipes import recipe

HALF = math.pi / 2

# ---------------------------------------------------------------- spiders


@recipe('widow_redstripe')
def widow_redstripe():
    jet, red = paint('#121114', 'gem', rough=0.08, edge=0.5), paint('#d8141c', 'gem', rough=0.12, edge=0.2)

    def stripe(fig, o, S):
        fig.add(kit.join([patch(o, S(0, 0.235 + 0.3 * math.cos(a), -0.21 - 0.3 * math.sin(a)), 0.034 * w, (0.85, 0.12, 1.35)) for a, w in ((-0.75, 0.6), (-0.4, 0.85), (0.0, 1.1), (0.4, 1.25), (0.8, 1.1), (1.2, 0.85), (1.55, 0.55))] + [patch(o, S(q * 0.16, 0.235 + 0.25 * math.cos(a), -0.21 - 0.25 * math.sin(a)), 0.02, (1.7, 0.12, 0.6)) for q in (-1, 1) for a in (0.1, 0.8)], 'stripe'), red, 'abdomen', detail=0)
    fig, S, J = spider('widow_redstripe', jet, jet, k=1.05, height=0.46, thorax=0.07, ab=(0.155, (1, 1.05, 1.08)), ab_at=(0.075, -0.21), leg_r=0.0145, eyes='#c81a1a', eye_glow=1.2, fang='#3a1010', fang_long=0.07, dress=stripe, flare='#ff4a3a')
    fig.finish()


@recipe('ochre_tarantella')
def ochre_tarantella():
    brown, ochre = paint('#6a4a2e', 'fur', edge=0.6), paint('#b8863e', 'fur', edge=0.6)

    def bars(fig, o, S):
        fig.add(kit.join([line_on(o, [S(math.sin(a) * 0.2, 0.2 + math.cos(a) * 0.2, z) for a in [i / 8 * 2.6 - 1.3 for i in range(9)]], 0.0125) for z in (-0.12, -0.18, -0.24, -0.3)], 'bars'), paint('#d89a3a', 'fur'), 'abdomen', detail=0)
    fig, S, J = spider('ochre_tarantella', brown, brown, k=1.1, height=0.42, y=0.15, thorax=0.098, ab=(0.115, (0.95, 0.9, 1.45)), ab_at=(0.03, -0.21), leg_r=0.024, hair=ochre, hair_long=0.036, hair_gap=0.019, eyes='#0c0808', eye_r=0.0135, bands=ochre, dress=bars, thick={1: 1.1}, motion=dict(cadence=1.9), flare='#e8b060')
    fig.finish()


@recipe('teal_pouncer')
def teal_pouncer():
    teal, black = paint('#0f8a8a', 'fur', edge=0.7, rough=0.3), paint('#15181c', 'fur', edge=0.6)

    def marks(fig, o, S):
        fig.add(kit.join([patch(o, S(q * 0.04, 0.35, z), 0.022, (1.3, 0.12, 0.8)) for q in (-1, 1) for z in (-0.12, -0.17, -0.22)], 'marks'), paint('#4af0e0', 'gem', rough=0.1, emit=0.3), 'abdomen', detail=0)
    legs = {1: (0.09, 0.17, 0.25, 0.22, 0.08, 0.23), 2: (0.05, 0.08, 0.11, 0.29, 0.09, 0.23), 3: (0.005, -0.04, -0.07, 0.29, 0.09, 0.22), 4: (-0.03, -0.12, -0.2, 0.24, 0.075, 0.24)}
    fig, S, J = spider('teal_pouncer', teal, black, k=1.18, height=0.42, base=0.37, y=0.145, thorax=0.108, ab=(0.1, (1, 0.9, 1.15)), ab_at=(0.02, -0.15), ab_mat=black, legs=legs, leg_r=0.019, thick={1: 1.75, 4: 1.2}, hair=teal, hair_long=0.022, hair_gap=0.022, eyes='#0a0c10', big_eyes=0.032, bands=teal, dress=marks, fang='#2ad0c0', fang_long=0.04, face=1.0, motion=dict(cadence=3.0, twitch=0.7), flare='#4af0e0')
    fig.finish()


@recipe('coarsehair_hunter')
def coarsehair_hunter():
    char, brown = paint('#2e2723', 'fur', edge=0.7), paint('#6a4a30', 'fur', edge=0.6)

    def chevrons(fig, o, S):
        fig.add(kit.join([line_on(o, [S(-0.07, 0.3, z - 0.035), S(0, 0.4, z), S(0.07, 0.3, z - 0.035)], 0.011) for z in (-0.13, -0.18, -0.23, -0.28)], 'chevrons'), brown, 'abdomen', detail=0)
    legs = {1: (0.09, 0.2, 0.32, 0.27, 0.08, 0.31), 2: (0.05, 0.08, 0.13, 0.4, 0.1, 0.33), 3: (0.0, -0.06, -0.11, 0.4, 0.1, 0.33), 4: (-0.04, -0.2, -0.31, 0.29, 0.08, 0.32)}
    fig, S, J = spider('coarsehair_hunter', char, char, k=1.08, height=0.5, base=0.45, y=0.2, thorax=0.115, ab=(0.108, (0.95, 0.9, 1.3)), ab_at=(0.02, -0.21), legs=legs, leg_r=0.0225, hair=brown, hair_long=0.042, hair_gap=0.03, eyes='#d89a2a', eye_glow=1.6, eye_r=0.0145, fang_long=0.085, spur=1.6, dress=chevrons, flare='#e8b04a')
    fig.finish()


@recipe('silkglobe_spinner')
def silkglobe_spinner():
    slate, white = paint('#4a5566', 'gem', rough=0.25, edge=0.6), paint('#e4e8ec', 'bone', edge=0.4)

    def web(fig, o, S):
        fig.add(kit.join([line_on(o, [S(math.sin(a) * 0.15, 0.2 + math.cos(a) * 0.15, z) for a in [i / 8 * 3.4 - 1.7 for i in range(9)]], 0.0075) for z in (-0.1, -0.135, -0.24, -0.27)] + [patch(o, S(q * 0.08, 0.25, -0.18), 0.02) for q in (-1, 1)], 'pattern'), white, 'abdomen', detail=0)
    legs = {1: (0.08, 0.17, 0.27, 0.24, 0.06, 0.37), 2: (0.045, 0.07, 0.1, 0.36, 0.07, 0.4), 3: (0.005, -0.05, -0.09, 0.36, 0.07, 0.4), 4: (-0.035, -0.18, -0.28, 0.26, 0.06, 0.38)}
    fig, S, J = spider('silkglobe_spinner', slate, slate, k=1.05, height=0.62, y=0.25, thorax=0.06, ab=(0.09, (1.05, 0.85, 1.2)), ab_at=(0.02, -0.17), legs=legs, leg_r=0.0105, bands=white, tip=white, eyes='#6ad8ff', eye_glow=1.8, eye_r=0.01, fang_long=0.045, dress=web, flare='#4a9aff')
    c, R = S(0, 0.39, -0.18), 0.118
    fig.ghost(kit.shade_flat(ball(c, R, sub=2)), '#1f5ae0', 'abdomen', top='#9adcff', alpha=0.5, glow=0.4, flat=True)
    fig.add(kit.shade_flat(ball(c, R * 0.5, sub=2)), paint('#4aa8ff', 'glow', emit=1.8), 'abdomen', detail=0.9)
    silk = paint('#cfe8ff', 'glow', emit=0.6)
    for t in ((0, 0, 0), (HALF, 0, 0), (0, 0, HALF), (0.8, 0, 0.8), (-0.8, 0, 0.8)):
        fig.add(ring(c, R * 1.01, 0.0032, rot=t, seg=30), silk, 'abdomen', detail=0.4)
    for a in range(5):
        x, z = math.sin(a * 1.257) * 0.06, math.cos(a * 1.257) * 0.07
        fig.add(tube([add(c, (x * 1.4, -R * 0.75, z * 1.2)), S(x, 0.32, -0.18 + z * 0.9), S(x * 1.1, 0.27, -0.18 + z)], [0.006, 0.005, 0.009], seg=6), silk, 'abdomen', detail=0.4)
    fig.finish()


@recipe('palebelly_matriarch')
def palebelly_matriarch():
    chitin, ivory = paint('#2a2524', 'gem', rough=0.25, edge=0.75), paint('#d6cdb8', 'skin', rough=0.15, wash=0.8, edge=0.3, vary=0.14)

    def eggs(fig, o, S):
        kit.noise_displace(o, 0.012, 0.09, seed=3)
        rnd = random.Random(5)
        bumps, slate = [], []
        for p, n in surface.spread(o, 0.036, rnd, lambda p, n: math.sin(p[0] * 17 + 1) * math.sin(p[2] * 15) > -0.25 and n[2] < 0.75):
            bumps.append(ball(add(p, mul(n, -0.004)), rnd.uniform(0.012, 0.024), sub=2))
        fig.add(kit.join(bumps, 'eggs'), paint('#f4ecd8', 'gem', rough=0.08, emit=0.3), 'abdomen', detail=1.2)
        for i in range(9):
            a = i / 9 * 6.283
            slate.append(line_on(o, [S(math.sin(a) * r, 0.33 + math.cos(a) * r, z) for r, z in ((0.05, -0.42), (0.16, -0.34), (0.2, -0.22), (0.14, -0.08))], 0.0065))
        fig.add(kit.join(slate, 'veins'), paint('#6a7280', 'skin', rough=0.2), 'abdomen', detail=0)
    legs = {1: (0.1, 0.22, 0.33, 0.25, 0.09, 0.32), 2: (0.06, 0.1, 0.15, 0.37, 0.1, 0.35), 3: (0.02, -0.04, -0.08, 0.41, 0.1, 0.36), 4: (-0.02, -0.18, -0.28, 0.34, 0.09, 0.36)}
    fig, S, J = spider('palebelly_matriarch', chitin, chitin, k=1.05, height=0.66, base=0.45, y=0.21, tris=8300, thorax=0.1, ab=(0.195, (1.02, 0.95, 1.05)), ab_at=(0.09, -0.225), ab_mat=ivory, legs=legs, leg_r=0.026, spur=1.8, eyes='#ff9a4a', eye_glow=1.6, eye_r=0.0125, fang='#0f0c0c', fang_long=0.11, dress=eggs, motion=dict(cadence=1.3, heavy=0.6), flare='#ffd8a0')
    for q in (-1, 1):
        fig.add(tube([S(q * 0.045, 0.2, 0.17), S(q * 0.1, 0.19, 0.24), S(q * 0.075, 0.175, 0.31), S(q * 0.02, 0.17, 0.32)], [0.021, 0.02, 0.014, 0.001], seg=9), chitin, 'head', detail=1.0)
    fig.finish()


@recipe('rusthour_weaver')
def rusthour_weaver():
    violet, obs = paint('#4a2a6e', 'gem', rough=0.2, edge=0.7), paint('#17131c', 'gem', rough=0.15, edge=0.6)
    legs = {1: (0.08, 0.18, 0.29, 0.25, 0.06, 0.38), 2: (0.045, 0.07, 0.13, 0.37, 0.07, 0.33), 3: (0.005, -0.06, -0.12, 0.33, 0.07, 0.43), 4: (-0.035, -0.17, -0.27, 0.3, 0.06, 0.35)}
    fig, S, J = scuttler('rusthour_weaver', 1.06, height=0.6, legs=legs, body_y=0.24, flare='#8aff4a', motion=dict(plan='spider', cadence=2.2, twitch=0.8))
    rust = paint('#8a3f5a', 'glow', emit=0.7, vary=0.3)
    fig.bone('abdomen', 'hips', S(0, 0.24, -0.04), S(0, 0.29, -0.2))
    fig.add(kit.fuse([ball(S(0, 0.24, 0.02), 0.055, sq=(1, 0.75, 1.5)), ball(S(0, 0.25, 0.12), 0.046, sq=(1.1, 0.85, 1.1)), limb(S(0, 0.24, 0), S(0, 0.26, -0.09), 0.026, 0.02)], 0.004, 1), violet, 'torso', detail=1.3)
    hour = lathe([(0, 0.15), (0.05, 0.14), (0.088, 0.1), (0.075, 0.05), (0.028, 0.008), (0.026, -0.008), (0.07, -0.05), (0.082, -0.1), (0.045, -0.14), (0, -0.155)], seg=26)
    kit.noise_displace(hour, 0.008, 0.035, seed=3)
    c, d = S(0, 0.32, -0.2), kit.norm((0, 0.62, -0.78))
    kit.aim(hour, d, c)
    fig.add(hour, rust, 'abdomen', detail=1.8)
    fig.add(kit.join([kit.aim(ring((0, 0, 0), r, 0.008, seg=22), d, add(c, mul(d, t))) for r, t in ((0.09, 0.1), (0.032, 0.0), (0.084, -0.1))] + [tube([add(c, add(mul(d, t), mul(kit.norm(add((math.sin(a), 0, 0), mul((0, 0.78, 0.62), math.cos(a)))), r))) for t, r in ((0.13, 0.06), (0.09, 0.095), (0, 0.045), (-0.09, 0.09), (-0.13, 0.055))], 0.0062, seg=6) for a in [i / 5 * 6.283 for i in range(5)]], 'cage'), obs, 'abdomen', detail=1.0)
    acid = paint('#8aff3a', 'glow', emit=2.2)
    for i, (x, L) in enumerate(((0.05, 0.2), (-0.04, 0.26), (0.0, 0.17), (-0.07, 0.13), (0.075, 0.12))):
        a = add(c, (x, -0.06, -0.02 * i + 0.03))
        fig.add(tube([a, add(a, (x * 0.3, -L * 0.5, 0.01)), add(a, (x * 0.2, -L, 0))], [0.0055, 0.0032, 0.0075], seg=6), acid, 'abdomen', detail=0.5)
    rnd = random.Random(8)
    for i in range(1, 5):
        for s, q in (('L', 1), ('R', -1)):
            scuttler_leg(fig, J, i, s, violet if (i + (q > 0)) % 3 else obs, r=0.0125 if (i + (q > 0)) % 2 else 0.0165, tip=obs, spur=2.6 if i % 2 else 1.6)
            a, b, _ = J[i, s]
            fig.add(kit.join([spike(lerp(a, b, t), (0, 1, rnd.uniform(-0.5, 0.5)), rnd.uniform(0.02, 0.055), 0.005, 5) for t in (0.3, 0.5, 0.7, 0.9)], 'spines'), obs, 'leg%d%s' % (i, s), detail=0.6)
    fig.add(kit.join([ball(S(*p), r, sub=2) for p, r in (((0.02, 0.275, 0.16), 0.014), ((-0.024, 0.27, 0.16), 0.011), ((0.045, 0.262, 0.143), 0.008), ((-0.012, 0.29, 0.148), 0.008), ((-0.045, 0.285, 0.135), 0.0095))], 'eyes'), acid, 'head', detail=0.7)
    for q in (-1, 1):
        fig.add(tube([S(q * 0.022, 0.235, 0.16), S(q * 0.04, 0.19, 0.185), S(q * 0.012, 0.145, 0.17)], [0.014, 0.011, 0.001], seg=8), obs, 'head', detail=0.8)
    fig.finish()


@recipe('emberbarb_crawler')
def emberbarb_crawler():
    legs = {1: (0.12, 0.2, 0.3, 0.26, 0.07, 0.23), 2: (0.0, 0.0, 0.0, 0.36, 0.08, 0.25), 3: (-0.12, -0.2, -0.3, 0.27, 0.07, 0.23)}
    fig, S, J = scuttler('emberbarb_crawler', 1.06, height=0.52, legs=legs, body_y=0.17, flare='#ff7a2a', motion=dict(plan='spider', cadence=2.3))
    red, black = paint('#5e1414', 'gem', rough=0.28, edge=0.8, vary=0.12), paint('#1c1212', 'gem', rough=0.25, edge=0.7)
    ember, bone = paint('#ff7a1e', 'glow', emit=2.4), paint('#c8b48c', 'bone', wash=0.95)
    fig.bone('abdomen', 'hips', S(0, 0.17, -0.12), S(0, 0.22, -0.32))
    path = [(0.18, 0.13, 0.075), (0.19, 0.055, 0.088), (0.185, -0.025, 0.092), (0.18, -0.105, 0.086), (0.19, -0.18, 0.074), (0.215, -0.25, 0.058), (0.26, -0.31, 0.042), (0.315, -0.345, 0.027)]
    under = tube([S(0, y - 0.02, z) for y, z, _ in path], [r * 0.7 for _, _, r in path], seg=12)
    fig.add(under, black, 'torso', detail=0.7)
    for i, (y, z, r) in enumerate(path):  # overlapping plates, each with its barbs
        bone_ = 'torso' if i < 4 else 'abdomen'
        fn = lambda u, v, y=y, z=z, r=r: S(math.sin((u - 0.5) * 3.3) * r * (1.05 + 0.16 * v), y - 0.012 + math.cos((u - 0.5) * 3.3) * r * (0.75 + 0.2 * v) - 0.02 * abs(u - 0.5) * 2 * v, z + 0.05 - 0.105 * v - 0.03 * (0.5 - abs(u - 0.5)) * v)
        fig.add(sheet(fn, 16, 5, 0.011), red, bone_, detail=1.1)
        L = 0.075 - 0.005 * i
        for x, a in ((0, 0.0), (r * 0.62, 0.5), (-r * 0.62, -0.5)):
            p = S(x, y + r * (0.8 if x == 0 else 0.55), z - 0.01)
            d = kit.norm((a, 1, -0.55))
            fig.add(tube([p, add(p, mul(d, L * 0.6)), add(p, mul(d, L))], [0.015, 0.0105, 0.007], seg=6), black, bone_, detail=0.5)
            fig.add(spike(add(p, mul(d, L * 0.85)), d, 0.036, 0.0092, 6), ember, bone_, detail=0.5)
    for i in (1, 2, 3):
        for s in 'LR':
            scuttler_leg(fig, J, i, s, red, r=0.023, tip=black, spur=2.0)
    fig.bone('jaw', 'head', S(0, 0.17, 0.2), S(0, 0.14, 0.28))
    c = S(0, 0.2, 0.215)
    for p in skull(c, 0.066, bone='#c8b48c', eyes='#ff7a1e'):
        fig.add(p[0], p[1], 'head', detail=1.1)
    fig.add(kit.join([spike(add(c, (x, -0.03, 0.055 - abs(x) * 0.35)), (x * 2, -1, 0.15), 0.05 if abs(x) > 0.02 else 0.034, 0.0075, 6) for x in (-0.036, -0.022, -0.008, 0.008, 0.022, 0.036)], 'fangs'), bone, 'jaw', detail=0.8)
    for q in (-1, 1):
        fig.add(tube([add(c, (q * 0.04, 0.035, -0.01)), add(c, (q * 0.095, 0.07, -0.02)), add(c, (q * 0.115, 0.13, 0.03)), add(c, (q * 0.09, 0.17, 0.075))], [0.02, 0.018, 0.012, 0.001], seg=8), black, 'head', detail=0.9)
        fig.add(tube([S(q * 0.05, 0.155, 0.2), S(q * 0.1, 0.14, 0.27), S(q * 0.06, 0.13, 0.335)], [0.018, 0.0155, 0.001], seg=8), black, 'jaw', detail=0.7)
    fig.finish()


# ---------------------------------------------------------------- on wings


@recipe('mourning_moth')
def mourning_moth():
    fig, S = hanging('mourning_moth', y=0.48, height=0.82, base=0.28, flare='#d8c8ff', motion=dict(flutter=False, cadence=1.6))
    white, lav = paint('#e8e4ee', 'fur', edge=0.5), paint('#b8aed0', 'cloth', edge=0.5)
    fig.add(kit.fuse([ball(S(0, 0.02, 0.05), 0.058, sq=(1, 1, 1.15)), tube([S(0, 0.0, 0.0), S(0, -0.04, -0.07), S(0, -0.11, -0.12), S(0, -0.18, -0.13)], [0.048, 0.05, 0.036, 0.006], seg=14)], 0.0045, 2), white, 'torso', detail=1.4)
    rnd = random.Random(5)
    ruff = []
    for r in range(3):
        for i in range(15):
            a = i / 15 * 6.283 + r * 0.2
            d = (math.sin(a), math.cos(a), 0.6 - 0.75 * r)
            p = add(S(0, 0.025, 0.06 - 0.03 * r), mul(kit.norm(d), 0.045))
            ruff.append(tube([p, add(p, mul(kit.norm(d), 0.025)), add(p, add(mul(kit.norm(d), 0.042), (0, -0.015, -0.01)))], [0.011, 0.0115, 0.001], seg=5))
    fig.add(kit.join(ruff, 'ruff'), white, 'torso', detail=1.4)
    fig.add(kit.join([kit.aim(ring((0, 0, 0), 0.05 - 0.008 * i, 0.006, seg=16), (0, 0.8, 0.5), S(0, -0.05 - 0.035 * i, -0.075 - 0.02 * i)) for i in range(4)], 'rings'), lav, 'hips', detail=0)
    fig.add(ball(S(0, 0.045, 0.125), 0.037), white, 'head', detail=0.8)
    for q in (-1, 1):
        fig.add(ball(S(q * 0.028, 0.05, 0.142), 0.0185, sub=3), paint('#2a1038', 'gem', rough=0.04, emit=0.25), 'head', detail=0.7)
        path = [S(q * 0.012, 0.075, 0.135), S(q * 0.05, 0.135, 0.17), S(q * 0.1, 0.17, 0.19), S(q * 0.15, 0.175, 0.185)]
        fine = [kit.F(p) for p in kit._spline([kit.V(p) for p in path], 6)]
        comb = [tube(path, [0.0055, 0.0045, 0.0035, 0.001], seg=5)]
        for i in range(2, len(fine) - 1):
            L = 0.034 * math.sin(i / len(fine) * math.pi) + 0.006
            for up in (-1, 1):
                comb.append(tube([fine[i], add(fine[i], (q * 0.012, up * L, 0.006))], [0.0028, 0.0008], seg=4, samples=1))
        fig.add(kit.join(comb, 'antennae'), white, 'head', detail=1.2)
        for i in range(2):
            fig.add(tube([S(q * 0.025, -0.01, 0.07 - 0.04 * i), S(q * 0.055, -0.06, 0.08 - 0.05 * i), S(q * 0.04, -0.12, 0.07 - 0.05 * i)], [0.007, 0.0055, 0.002], seg=5), lav, 'torso', detail=0.3)
    dark = paint('#3a1f58', 'cloth', edge=0.2)
    for s, q in (('L', 1), ('R', -1)):
        root = S(q * 0.035, 0.035, 0.03)
        f1 = pane(fig, s, root, [(0.12, 0.14, 0), (0.28, 0.27, -0.03), (0.42, 0.3, -0.05), (0.4, 0.2, -0.05), (0.43, 0.12, -0.05), (0.34, 0.04, -0.03), (0.35, -0.02, -0.03), (0.2, -0.02, -0.01)], '#a89cc8', '#efeaf8', lav, alpha=0.72, glow=0.12, veins=6)
        low = S(q * 0.03, 0.0, 0.0)
        fig.bone('tip' + s, 'wing' + s, low, add(low, (q * 0.2, -0.15, 0)))
        pane(fig, s, low, [(0.16, 0.02, -0.02), (0.3, -0.05, -0.04), (0.31, -0.16, -0.05), (0.22, -0.18, -0.05), (0.22, -0.28, -0.06), (0.12, -0.2, -0.04)], '#9a8cc0', '#e8e0f6', lav, bone='tip', alpha=0.72, glow=0.12, veins=5, first=False)
        for bone, c, r in (('wing', add(root, (q * 0.27, 0.14, -0.022)), 0.058), ('tip', add(low, (q * 0.2, -0.1, -0.034)), 0.042)):
            for z in (1, -1):  # the staring spots, on both faces
                at = lambda d: add(c, (0, 0, z * d))
                fig.add(ball(at(0.004), r, sq=(1, 0.8, 0.07), sub=3), dark, bone + s, detail=0.6)
                fig.add(ball(at(0.007), r * 0.62, sq=(1, 0.85, 0.08), sub=3), paint('#b89ae0', 'glow', emit=0.8), bone + s, detail=0.3)
                fig.add(ball(at(0.01), r * 0.36, sq=(0.8, 1, 0.1), sub=3), paint('#0f0618', 'gem', rough=0.05), bone + s, detail=0.3)
    fig.finish()


@recipe('voltstripe_wasp')
def voltstripe_wasp():
    fig, S = hanging('voltstripe_wasp', y=0.48, k=1.12, height=0.78, base=0.28, flare='#8af4ff', motion=dict(cadence=2.6))
    jet, volt = paint('#141318', 'gem', rough=0.12, edge=0.6), paint('#ffd21a', 'gem', rough=0.12, edge=0.3, emit=0.35)
    fig.add(kit.fuse([ball(S(0, 0.0, 0.05), 0.058, sq=(1, 1, 1.25)), limb(S(0, -0.01, -0.02), S(0, -0.03, -0.075), 0.018, 0.014)], 0.004, 1), jet, 'torso', detail=1.2)
    fig.add(kit.join([ring(S(0, 0.0, 0.05), 0.056, 0.006, rot=(HALF + a, 0, 0), seg=22) for a in (0.35, -0.35)], 'collar'), volt, 'torso', detail=0.3)
    ab = [S(0, -0.03, -0.075), S(0, -0.055, -0.13), S(0, -0.12, -0.18), S(0, -0.19, -0.175), S(0, -0.24, -0.135)]
    ar = [0.02, 0.062, 0.068, 0.048, 0.016]
    fig.bone('tail1', 'hips', ab[0], ab[2])
    fig.bone('tail2', 'tail1', ab[2], ab[3])
    fig.bone('tail3', 'tail2', ab[3], ab[4])
    fine = [kit.F(p) for p in kit._spline([kit.V(p) for p in ab], 8)]
    n = len(fine)
    rad = lambda i: (lambda x, j: ar[j] + (ar[min(4, j + 1)] - ar[j]) * (x - j))(i / (n - 1) * 4, min(3, int(i / (n - 1) * 4)))
    for i in range(0, n - 3, 3):
        t = i / n
        d = kit.norm(kit.sub(fine[min(n - 1, i + 3)], fine[i]))
        c = lerp(fine[i], fine[min(n - 1, i + 3)], 0.5)
        r = rad(min(n - 1, i + 1))
        seg = kit.aim(lathe([(0, -0.024), (r * 0.86, -0.022), (r * 1.12, -0.002), (r * 1.08, 0.014), (r * 0.8, 0.022), (0, 0.024)], seg=20), d, c)
        fig.add(seg, volt if (i // 3) % 2 else jet, 'tail1' if t < 0.4 else 'tail2' if t < 0.75 else 'tail3', detail=0.8)
    e = ab[-1]
    fig.add(tube([e, add(e, (0, -0.045, 0.045)), add(e, (0, -0.06, 0.11)), add(e, (0, -0.045, 0.165))], [0.0155, 0.011, 0.006, 0.0006], seg=8), paint('#8af4ff', 'glow', emit=1.8), 'tail3', detail=0.9)
    fig.add(ball(S(0, 0.0, 0.142), 0.048, sq=(1.15, 1.05, 0.8)), jet, 'head', detail=0.9)
    for q in (-1, 1):
        fig.add(ball(S(q * 0.037, 0.018, 0.155), 0.026, sq=(0.7, 1.35, 0.9), sub=3), paint('#ffe04a', 'glow', emit=0.8), 'head', detail=0.8)
        fig.add(tube([S(q * 0.018, 0.045, 0.165), S(q * 0.05, 0.1, 0.2), S(q * 0.09, 0.09, 0.255)], [0.006, 0.005, 0.004], seg=6), jet, 'head', detail=0.5)
        fig.add(tube([S(q * 0.02, -0.035, 0.165), S(q * 0.034, -0.055, 0.19), S(q * 0.006, -0.072, 0.195)], [0.0125, 0.0105, 0.001], seg=7), volt, 'jaw', detail=0.7)
        for i in range(3):
            z = 0.09 - 0.045 * i
            fig.add(tube([S(q * 0.035, -0.04, z), S(q * 0.095, -0.03 - 0.015 * i, z + 0.02 - 0.03 * i), S(q * 0.085, -0.12 - 0.03 * i, z + 0.02 - 0.05 * i), S(q * 0.07, -0.17 - 0.035 * i, z + 0.045 - 0.05 * i)], [0.0105, 0.009, 0.007, 0.002], seg=6), jet, 'torso', detail=0.4)
    cy = paint('#9af8ff', 'glow', emit=1.6)
    for s, q in (('L', 1), ('R', -1)):
        root = S(q * 0.03, 0.05, 0.04)
        pane(fig, s, root, [(0.14, 0.13, -0.04), (0.3, 0.22, -0.1), (0.4, 0.22, -0.14), (0.38, 0.14, -0.15), (0.22, 0.05, -0.09)], '#5ad8f0', '#e8ffff', cy, alpha=0.4, glow=0.35, veins=4)
        low = S(q * 0.03, 0.03, 0.0)
        fig.bone('tip' + s, 'wing' + s, low, add(low, (q * 0.2, 0, -0.1)))
        pane(fig, s, low, [(0.13, 0.05, -0.05), (0.27, 0.05, -0.13), (0.28, -0.01, -0.15), (0.14, -0.03, -0.08)], '#5ad8f0', '#e8ffff', cy, bone='tip', alpha=0.4, glow=0.35, veins=3, first=False)
    rnd = random.Random(2)
    for i in range(6):  # sparks
        a = i * 1.05
        p = S(math.sin(a) * 0.15, -0.05 + 0.09 * (i % 3), math.cos(a) * 0.12)
        pts = [p]
        for _ in range(4):
            pts.append(add(pts[-1], (rnd.uniform(-0.03, 0.03), rnd.uniform(-0.035, 0.035), rnd.uniform(-0.03, 0.03))))
        fig.add(tube(pts, [0.0008, 0.004, 0.0035, 0.004, 0.0006], seg=5, samples=1), cy, 'torso', detail=0.3)
    fig.finish()


@recipe('amberwing_nymph')
def amberwing_nymph():
    f = Folk('amberwing_nymph', 0.95, 0.31, '#b87a34', 'gem', pose='guard', broad=0.82, legs=1.14, tall=1.12, flare='#ffd86a', skin_kw=dict(rough=0.22, edge=0.6), motion=dict(attack='thrust', cadence=2.0))
    gold, bronze = paint('#e0a82a', 'gem', rough=0.2, edge=0.5), paint('#4a2e16', 'gem', rough=0.2, edge=0.7)
    f.body(arm=0.62, leg=0.68, chest=0.86, belly=0.52, muscle=0.35, neck=0.75, hands=('fist', 'open'), feet='claw')
    J, k, fig, sw = f.J, f.k, f.fig, f.sw
    f.vest(bronze, long=0.05, w=0.94, depth=0.78, collar=False)
    for i in range(5):  # striped plates from bust to hip
        y = lerp(J['chest'], J['hip'], i / 4.2)[1] + 0.02
        R = sw * (0.97, 0.88, 0.74, 0.72, 0.84)[i]
        fig.add(sheet(lambda u, v, y=y, R=R: (math.sin(u * 6.283) * R * (1 + 0.1 * v), y - 0.034 * k * v - 0.012 * math.cos(u * 6.283), J['chest'][2] * 0.6 + math.cos(u * 6.283) * R * 0.8 * (1 + 0.1 * v)), 30, 3, 0.008), gold if i % 2 == 0 else bronze, 'torso' if i < 3 else 'hips', detail=0.9)
    ab = [add(J['hip'], (0, 0.0, -0.05)), add(J['hip'], (0, -0.06, -0.15)), add(J['hip'], (0, -0.17, -0.19)), add(J['hip'], (0, -0.27, -0.15))]
    for i in range(3):
        fig.bone('tail%d' % (i + 1), 'tail%d' % i if i else 'hips', ab[i], ab[i + 1])
    fine = [kit.F(p) for p in kit._spline([kit.V(p) for p in ab], 4)]
    for i in range(len(fine) - 1):
        t = i / (len(fine) - 1)
        r = (0.03 + 0.045 * math.sin((0.15 + t * 0.85) * math.pi)) * k
        fig.add(kit.aim(lathe([(0, -0.02), (r * 0.9, -0.018), (r * 1.1, 0.002), (r * 0.8, 0.02), (0, 0.022)], seg=16), kit.norm(kit.sub(fine[i + 1], fine[i])), lerp(fine[i], fine[i + 1], 0.5)), gold if i % 2 else bronze, 'tail%d' % min(3, int(t * 3) + 1), detail=0.6)
    fig.add(spike(ab[-1], (0, -0.8, 0.6), 0.09, 0.01, 8), bronze, 'tail3', detail=0.5)
    for s, q in (('L', 1), ('R', -1)):
        f.pauldron(s, bronze, gold, r=0.046, lames=3)
        root = (q * sw * 0.4, J['shoulderL'][1] - 0.02, -sw * 0.7)
        pane(fig, s, root, [(0.12, 0.13, -0.08), (0.22, 0.16, -0.16), (0.27, 0.0, -0.21), (0.24, -0.22, -0.23), (0.15, -0.38, -0.2), (0.07, -0.25, -0.12)], '#d88a1a', '#ffe8a0', bronze, alpha=0.55, glow=0.25, veins=5)
    f.bracers(gold)
    f.head(age=0.2, jaw=0.8, chin=0.85, nose=0.55, nose_w=0.7, brow=0.9, cheek=1.1, ears=None, mouth=0.4, eyes='#1a0f08', skull=(0.9, 1.0, 1.0))
    P, r = f.P, f.r
    for q in (-1, 1):
        fig.add(ball(P(q * 0.55, 0.2, 0.62), r * 0.33, sq=(0.75, 1.25, 0.7), rot=(0, 0, q * -0.35), sub=3), paint('#1c120c', 'gem', rough=0.03, emit=0.1), 'head', detail=0.9)
        fig.add(tube([P(q * 0.25, 0.8, 0.55), P(q * 0.6, 1.7, 0.8), P(q * 1.25, 2.1, 0.7), P(q * 1.6, 1.9, 0.6)], [r * 0.09, r * 0.075, r * 0.07, r * 0.03], seg=7), bronze, 'head', detail=0.7)
    f.circlet('gold', points=7, rise=0.7)
    fig.add(kit.join([kit.sheet(lambda u, v, i=i: P(math.sin((u - 0.5) * 3 + math.pi) * (1.0 + 0.1 * v), 0.75 - 0.35 * i - 0.42 * v, math.cos((u - 0.5) * 3 + math.pi) * (1.05 + 0.12 * v) - 0.08), 14, 3, r * 0.08) for i in range(4)], 'cowl'), gold, 'head', detail=0.9)
    L = 1.02
    f.staff(hafted.polearm(hafted.spearhead(0.042, 0.2, metal=paint('gold', 'metal', rough=0.24)), L - 0.12, 0.0095, wood='#c8962a', kind='bone', fit=gold, grip_at=f.grip_at(L - 0.12), collars=(0.7, 0.9)))
    f.done()


# ---------------------------------------------------------------- slimes


def slime(name, low, high, r=0.3, h=0.36, height=None, tris=8000, boss=False, flare=None, motion=None, base=None, **kw):
    fig = Figure(name, height=height or h * 1.1, base_r=base or min(0.45, r * 1.25), tris=tris, boss=boss, motion={**dict(plan='blob', flare=flare or high), **(motion or {})})
    plinth(fig, 'monster')
    ooze.jelly(fig, r=r, h=h, low=low, high=high, **kw)
    return fig


@recipe('vitriol_blob')
def vitriol_blob():
    fig = slime('vitriol_blob', '#4ab81a', '#d8ff5a', r=0.31, h=0.33, skirt=7, seed=9, core='#e8ff4a', alpha=(0.75, 0.5), bubble='#f8ffc8')
    glow, rnd = paint('#f0ff6a', 'glow', emit=1.8), random.Random(4)
    fig.add(ball((0, 0.15, 0), 0.07, sub=3), glow, 'core', detail=0.6)
    for i in range(9):  # bubbles that burst on the skin
        a, t = rnd.uniform(0, 6.283), rnd.uniform(0.1, 0.9)
        R, y = 0.27 * math.cos(t * HALF) + 0.03, 0.06 + 0.27 * math.sin(t * HALF)
        fig.ghost(ball((math.sin(a) * R, y, math.cos(a) * R), rnd.uniform(0.018, 0.036), sub=3), '#8ae02a', 'torso' if y > 0.15 else 'hips', top='#f0ffa0', alpha=0.55, glow=0.3)
    fig.add(kit.join([kit.lathe([(0, 0.004), (0.02, 0.012), (0.026, 0.0), (0.0, 0.0)], c=(math.sin(a) * 0.37, 0.004, math.cos(a) * 0.37), seg=12) for a in (0.4, 1.9, 3.3, 4.6, 5.7)], 'drops'), paint('#a8f03a', 'glow', emit=0.8), 'base', detail=0.4)
    fig.finish()


@recipe('sapphire_dome')
def sapphire_dome():
    fig = slime('sapphire_dome', '#0f2fa8', '#5ab4ff', r=0.26, h=0.56, height=0.6, base=0.36, skirt=11, seed=3, core='#1a4ae0', alpha=(0.85, 0.6), bubble='#dff6ff', flare='#8ad8ff')
    frost, rnd = paint('#a8f4ff', 'glow', emit=1.3), random.Random(6)
    for i in range(5):  # ribbons of frost turning inside
        a0, y0 = i * 1.257, 0.08 + 0.05 * (i * 2 % 5)
        fn = lambda u, v, a0=a0, y0=y0, i=i: (lambda a, y: (math.sin(a) * (0.2 - 0.18 * (y / 0.56) ** 2), y + (u - 0.5) * 0.034, math.cos(a) * (0.2 - 0.18 * (y / 0.56) ** 2)))(a0 + v * 3.6, y0 + 0.26 * v)
        fig.add(sheet(fn, 3, 26, 0.004), frost, 'torso', detail=1.0)
    fig.add(kit.join([crystal((math.sin(a) * 0.09, 0.2 + 0.05 * i, math.cos(a) * 0.09), (math.sin(a), 0.7, math.cos(a)), 0.08, 0.013) for i, a in enumerate((0.5, 1.8, 3.1, 4.4, 5.6))], 'ice'), frost, 'core', detail=0.6)
    fig.finish()


@recipe('gravelgut_slime')
def gravelgut_slime():
    fig = Figure('gravelgut_slime', height=0.42, base_r=0.4, tris=8000, motion=dict(plan='blob', cadence=1.0, heavy=0.7, flare='#c8c0b0'))
    plinth(fig, 'monster')
    rnd = random.Random(12)
    fig.bone('hips', None, (0, 0.03, 0), (0, 0.13, 0))
    fig.bone('torso', 'hips', (0, 0.13, 0), (0, 0.25, 0))
    fig.bone('head', 'torso', (0, 0.25, 0), (0, 0.38, 0))
    for i, (x, z) in enumerate(((0, 1), (0, -1), (1, 0), (-1, 0))):
        fig.bone('lobe%d' % (i + 1), 'hips', (x * 0.15, 0.03, z * 0.15), (x * 0.3, 0.03, z * 0.3))
    fig.socket('head', (0, 0.28, 0.2))
    mud = paint('#3b3a3c', 'gem', rough=0.12, wash=0.9, edge=0.5, vary=0.15)
    b = fig.skin('mud', mud, voxel=0.006, relax=3, detail=2.0)
    for c, r, bone in (((0, 0.1, 0), 0.24, 'hips'), ((0.04, 0.2, -0.02), 0.19, 'torso'), ((-0.05, 0.28, 0.03), 0.13, 'head'), ((0.12, 0.23, 0.06), 0.11, 'torso')):
        b.add(ball(c, r, sq=(1.05, 0.85, 1.05)), bone)
    for i in range(12):
        a = i / 12 * 6.283
        x, z = math.sin(a), math.cos(a)
        b.add(ball((x * rnd.uniform(0.22, 0.3), 0.04, z * rnd.uniform(0.22, 0.3)), rnd.uniform(0.05, 0.085), sq=(1, 0.6, 1)), 'lobe%d' % (1 if z > 0.7 else 2 if z < -0.7 else 3 if x > 0 else 4))
    granite, slate, quartz = paint('#55565a', 'stone', wash=0.95, edge=0.8), paint('#7d7f84', 'stone', wash=0.95, edge=0.8), paint('#dfe6ec', 'gem', rough=0.1, edge=0.6)

    def gravel(o):
        kit.deform(o, lambda p: (p[0], max(0.005, p[1]), p[2]))
        kit.noise_displace(o, 0.012, 0.06, seed=4)
        w = lambda p: {'head': 1} if p[1] > 0.29 else {'torso': 1} if p[1] > 0.16 else {'hips': 1}
        chunks, q = [[], []], []
        for i, (p, n) in enumerate(surface.spread(o, 0.062, rnd, lambda p, n: p[1] > 0.03)):
            r = rnd.uniform(0.018, 0.042)
            pts = [add(p, tuple(c * r * rnd.uniform(0.85, 1.1) for c in kit.norm((rnd.gauss(0, 1), rnd.gauss(0, 1), rnd.gauss(0, 1))))) for _ in range(12)]
            if i % 6 == 5:
                q.append(crystal(add(p, mul(n, -0.015)), add(n, (rnd.uniform(-0.4, 0.4), 0.3, rnd.uniform(-0.4, 0.4))), rnd.uniform(0.06, 0.11), 0.017, 6))
            else:
                chunks[i % 2].append(hull(pts))
        fig.add(kit.join(chunks[0], 'granite'), granite, weights=w, detail=1.3)
        fig.add(kit.join(chunks[1], 'slate'), slate, weights=w, detail=1.3)
        fig.add(kit.join(q, 'quartz'), quartz, weights=w, detail=1.1)
    b.then(gravel)
    fig.add(lathe([(0, 0.006), (0.34, 0.006), (0.385, 0.001)], seg=50), mud, 'base', detail=0.5)
    fig.finish()


def orb_bones(fig, y, r, n=0):
    fig.bone('hips', None, (0, y - r * 0.4, 0), (0, y, 0))
    fig.bone('head', 'hips', (0, y, 0), (0, y + r * 0.6, 0))
    fig.bone('torso', 'hips', (0, y - r * 0.4, 0), (0, y - r * 0.2, 0))
    fig.socket('head', (0, y, r * 1.25))


@recipe('nightsky_jelly')
def nightsky_jelly():
    y, r = 0.5, 0.215
    fig = Figure('nightsky_jelly', height=0.8, base_r=0.3, tris=8000, motion=dict(plan='floater', flare='#ff8af0', drop=0.26))
    plinth(fig, 'monster')
    orb_bones(fig, y, r)
    rnd = random.Random(3)
    c = (0, y, 0)
    o = ball(c, r, sub=5)
    kit.noise_displace(o, 0.014, 0.12, seed=2)
    fig.ghost(o, '#16144e', 'head', top='#4a3ea8', alpha=0.55, glow=0.12, rough=0.04)
    core = ball(c, r * 0.3, sub=4)
    kit.noise_displace(core, 0.012, 0.05, seed=5)
    fig.add(core, paint('#ff9ae8', 'glow', emit=1.4), 'head', detail=1.0)
    neb = paint('#d83aa8', 'glow', emit=1.0, vary=0.3)
    for i in range(3):  # arms of a galaxy
        pts = []
        for j in range(12):
            a = i * 2.094 + j * 0.42
            R = r * (0.18 + 0.066 * j)
            pts.append(add(c, (math.sin(a) * R, R * 0.35 * math.sin(a + 0.6), math.cos(a) * R)))
        fig.add(tube(pts, [0.004] + [0.013 + 0.009 * math.sin(j / 11 * math.pi) for j in range(10)] + [0.002], seg=7, sq=0.5), neb, 'head', detail=0.8)
    for bright, n, s in ((paint('#fff0c0', 'glow', emit=2.6), 60, 1.0), (paint('#c8d8ff', 'glow', emit=2.2), 40, 0.8)):
        stars = []
        for _ in range(n):
            d = kit.norm((rnd.gauss(0, 1), rnd.gauss(0, 1), rnd.gauss(0, 1)))
            stars.append(ball(add(c, mul(d, r * rnd.uniform(0.66, 0.97))), rnd.choice((0.0035, 0.0045, 0.0075)) * s, sub=1))
        fig.add(kit.join(stars, 'stars'), bright, 'head', detail=0.8)
    for i in range(7):
        a = i / 7 * 6.283
        x, z = math.sin(a) * r * 0.55, math.cos(a) * r * 0.55
        L = rnd.uniform(0.13, 0.25)
        name = 'tail%d' % (i + 1)
        fig.bone(name, 'head', (x, y - r * 0.8, z), (x, y - r * 0.8 - L, z))
        fig.ghost(tube([(x, y - r * 0.78, z), (x * 1.15, y - r * 0.8 - L * 0.4, z * 1.1 + 0.015), (x * 1.0, y - r * 0.8 - L * 0.75, z * 1.1 - 0.015), (x * 1.1, y - r * 0.8 - L, z)], [0.026, 0.018, 0.011, 0.001], seg=8, samples=4), '#2a2478', name, top='#6a5ad0', alpha=0.6, glow=0.15)
    fig.finish()


@recipe('smoking_mire')
def smoking_mire():
    fig = Figure('smoking_mire', height=0.32, base_r=0.45, tris=8000, motion=dict(plan='blob', cadence=1.3, flare='#e0f04a'))
    plinth(fig, 'monster')
    rnd = random.Random(7)
    fig.bone('hips', None, (0, 0.02, 0), (0, 0.08, 0))
    fig.bone('torso', 'hips', (0, 0.08, 0), (0, 0.16, 0))
    fig.bone('head', 'torso', (0, 0.16, 0), (0, 0.27, 0.03))
    for i, (x, z) in enumerate(((0, 1), (0, -1), (1, 0), (-1, 0))):
        fig.bone('lobe%d' % (i + 1), 'hips', (x * 0.18, 0.03, z * 0.18), (x * 0.36, 0.03, z * 0.36))
    fig.socket('head', (0, 0.2, 0.2))
    b = fig.skin('ooze', paint('#4a5a1c', 'gem', rough=0.06, wash=0.95, edge=0.5, vary=0.2), voxel=0.006, relax=3, detail=2.4)
    b.add(ball((0, 0.05, 0), 0.27, sq=(1, 0.45, 1)), 'hips')
    b.add(ball((0.03, 0.12, 0.0), 0.16, sq=(1, 0.75, 1)), 'torso')
    b.add(ball((-0.01, 0.19, 0.05), 0.1, sq=(1, 0.95, 1)), 'head')
    b.add(tube([(0.0, 0.2, 0.05), (0.02, 0.27, 0.08), (0.03, 0.27, 0.15)], [0.075, 0.05, 0.02], seg=12), 'head')
    for i in range(9):  # tongues that creep outwards
        a = i / 9 * 6.283 + rnd.uniform(-0.15, 0.15)
        L = rnd.uniform(0.3, 0.41)
        x, z = math.sin(a), math.cos(a)
        b.add(tube([(x * 0.15, 0.06, z * 0.15), (x * L * 0.75, 0.04, z * L * 0.75), (x * L, 0.02, z * L)], [0.09, 0.055, 0.03], seg=12, sq=0.6), 'lobe%d' % (1 if z > 0.7 else 2 if z < -0.7 else 3 if x > 0 else 4))
    pus, dark = paint('#e4ee5a', 'glow', emit=0.8), paint('#2a3610', 'gem', rough=0.05)

    def folds(o):
        kit.deform(o, lambda p: (p[0], max(0.005, p[1]), p[2]))
        kit.deform(o, lambda p: (p[0], p[1] + 0.009 * math.sin(math.hypot(p[0], p[2]) * 75 + 2 * math.sin(math.atan2(p[0], p[2]) * 3)) * kit.smoothstep(0.02, 0.06, p[1]), p[2]))
        w = lambda p: {'head': 1} if p[1] > 0.18 else {'torso': 1} if p[1] > 0.11 else {'hips': 1}
        bub = [[], []]
        for i, (p, n) in enumerate(surface.spread(o, 0.045, rnd, lambda p, n: n[1] > 0.1 and p[1] > 0.02)):
            bub[i % 2].append(ball(add(p, mul(n, -0.003)), rnd.uniform(0.008, 0.024), sub=2))
        fig.add(kit.join(bub[0], 'bubbles'), pus, weights=w, detail=0.9)
        fig.add(kit.join(bub[1], 'bubbles'), dark, weights=w, detail=0.7)
    b.then(folds)
    for i in range(6):
        a = i / 6 * 6.283 + 0.5
        fig.add(kit.lathe([(0, 0.007), (0.05, 0.006), (0.066, 0.001)], c=(math.sin(a) * 0.36, 0.0, math.cos(a) * 0.36), seg=20), pus, 'base', detail=0.4)
        q = (math.sin(a) * 0.3, 0.05, math.cos(a) * 0.3)
        fig.ghost(tube([q, add(q, (0.02, 0.06, 0.0)), add(q, (-0.015, 0.12, 0.01)), add(q, (0.015, 0.19, 0))], [0.008, 0.019, 0.016, 0.002], seg=8, samples=4), '#c8d88a', 'hips', top='#f4f8d0', alpha=0.28, glow=0.1)
    fig.finish()


def debris(fig, rnd, spots, bone='torso'):
    """Old bones and rusted arms hanging in a slime."""
    b, rust = paint('#d8ccaa', 'bone', wash=0.9), paint('#7a4a2c', 'metal', rough=0.6, vary=0.2)
    for i, (c, a) in enumerate(spots):
        d = kit.norm((math.sin(a), 0.6 * math.cos(a * 1.7), math.cos(a)))
        if i % 3 == 0:
            for p in skull(c, 0.036, bone='#d8ccaa'):
                fig.add(p[0], p[1], bone, detail=0.6)
        elif i % 3 == 1:
            e, g = add(c, mul(d, 0.08)), add(c, mul(d, -0.08))
            fig.add(kit.join([limb(g, e, 0.009, 0.009)] + [ball(add(x, (0.008 * q, 0.004, 0)), 0.0125, sub=2) for x in (e, g) for q in (-1, 1)], 'bone'), b, bone, detail=0.5)
        else:
            for p in place(weapons.sword(0.24, 0.034, metal=rust, fit=rust), at=c, rot=(a, 0.4 * a, 0.7)):
                fig.add(p[0], p[1], bone, detail=0.5)


@recipe('drowned_armory')
def drowned_armory():
    fig = Figure('drowned_armory', height=0.98, base_r=0.45, tris=8300, motion=dict(plan='blob', cadence=0.9, heavy=0.8, flare='#8affd8'))
    plinth(fig, 'monster')
    rnd = random.Random(5)
    H = 0.92
    fig.bone('hips', None, (0, 0.03, 0), (0, H * 0.35, 0))
    fig.bone('torso', 'hips', (0, H * 0.35, 0), (0, H * 0.68, 0))
    fig.bone('head', 'torso', (0, H * 0.68, 0), (0, H, 0))
    for i, (x, z) in enumerate(((0, 1), (0, -1), (1, 0), (-1, 0))):
        fig.bone('lobe%d' % (i + 1), 'hips', (x * 0.2, 0.06, z * 0.2), (x * 0.38, 0.06, z * 0.38))
    fig.socket('head', (0, H * 0.75, 0.2))
    g = fig.ghost_skin('mountain', '#0f6a5a', voxel=0.0095, relax=3, top='#6af0c0', alpha=(0.72, 0.5), glow=0.12, rough=0.04, weight_passes=12)
    for c, r, bone in (((0, 0.16, 0), 0.36, 'hips'), ((0.02, 0.4, 0), 0.28, 'hips'), ((-0.02, 0.6, 0.01), 0.215, 'torso'), ((0.02, 0.77, 0.03), 0.15, 'head')):
        g.add(ball(c, r, sq=(1, 0.85, 1)), bone)
    for ry, R, n, r in ((0.05, 0.31, 11, 0.09), (0.27, 0.27, 8, 0.085), (0.48, 0.2, 6, 0.075), (0.68, 0.13, 5, 0.055)):  # lobes cascading down
        for i in range(n):
            a = (i + 0.5 * (n % 2)) / n * 6.283 + rnd.uniform(-0.15, 0.15)
            x, z = math.sin(a), math.cos(a)
            bone = ('lobe%d' % (1 if z > 0.7 else 2 if z < -0.7 else 3 if x > 0 else 4)) if ry < 0.1 else 'hips' if ry < 0.4 else 'torso' if ry < 0.6 else 'head'
            g.add(tube([(x * R * 0.75, ry + 0.09, z * R * 0.75), (x * R, ry + 0.02, z * R), (x * R * 1.08, max(0.03, ry - 0.06), z * R * 1.08)], [r * 0.7, r, r * 0.75], seg=12), bone)
    debris(fig, rnd, [((0.1, 0.3, 0.2), 0.5), ((-0.15, 0.24, 0.18), 1.2), ((-0.05, 0.42, 0.15), 2.0), ((-0.12, 0.6, 0.1), 0.3), ((0.12, 0.5, 0.12), 2.6), ((0.0, 0.18, 0.27), 0.9), ((0.15, 0.4, -0.12), 1.0), ((-0.1, 0.35, -0.17), 3.0), ((0.04, 0.25, -0.22), 4.1)])
    eye = paint('#e8ffb0', 'glow', emit=2.0)
    fig.add(kit.join([ball((q * 0.055, 0.78, 0.165), 0.0215, sq=(1.2, 0.8, 0.6), sub=2) for q in (-1, 1)], 'eyes'), eye, 'head', detail=0.6)
    glint = paint('#e0fff0', 'glow', emit=0.8)
    fig.add(kit.join([ball((math.sin(a) * R, y, math.cos(a) * R), rnd.choice((0.006, 0.01, 0.015)), sub=2) for a, R, y in [(rnd.uniform(0, 6.283), rnd.uniform(0.05, 0.22), rnd.uniform(0.1, 0.6)) for _ in range(34)]], 'bubbles'), glint, 'hips', detail=1.2)
    fig.add(lathe([(0, 0.006), (0.38, 0.006), (0.43, 0.001)], seg=50), paint('#0f6a5a', 'gem', rough=0.08), 'base', detail=0.5)
    fig.finish()


@recipe('ambercrown_monarch')
def ambercrown_monarch():
    fig = slime('ambercrown_monarch', '#c8781a', '#5af0d8', r=0.36, h=0.6, height=0.95, tris=12000, boss=True, base=0.45, skirt=13, seed=8, core='#ffb83a', alpha=(0.86, 0.62), bubble='#fff4c8', flare='#ffd86a', motion=dict(cadence=1.0, heavy=0.6))
    amber, gold = paint('#ffae2a', 'gem', rough=0.06, edge=0.5, emit=0.45), paint('gold', 'metal', rough=0.26)
    pts = []
    for i in range(13):  # the crown grows out of its top
        a = i / 13 * 6.283
        x, z = math.sin(a), math.cos(a)
        L = 0.24 if i % 2 == 0 else 0.15
        pts.append(crystal((x * 0.155, 0.535, z * 0.155), kit.norm((x * 0.32, 1, z * 0.32)), L, 0.032 if i % 2 == 0 else 0.024, 6))
    fig.add(kit.join(pts, 'crown'), amber, 'head', detail=1.8)
    fig.add(kit.join([crystal((math.sin(a) * 0.06, 0.58, math.cos(a) * 0.06), (math.sin(a) * 0.12, 1, math.cos(a) * 0.12), 0.14, 0.022) for a in (0.4, 2.5, 4.6)], 'heart'), amber, 'head', detail=0.8)
    fig.add(ring((0, 0.54, 0), 0.165, 0.016, seg=44, flat=1.7), gold, 'head', detail=1.0)
    fig.add(kit.join([ball((math.sin(a) * 0.183, 0.54, math.cos(a) * 0.183), 0.016, sub=2) for a in [i / 13 * 6.283 for i in range(13)]], 'beads'), paint('#3af0d8', 'glow', emit=1.4), 'head', detail=0.6)
    eye = paint('#fff4b0', 'glow', emit=2.2)
    fig.add(kit.join([ball((q * 0.095, 0.36, 0.268), 0.036, sq=(1.15, 0.72, 0.5), rot=(0, 0, q * 0.25), sub=3) for q in (-1, 1)], 'eyes'), eye, 'torso', detail=0.7)
    teal = paint('#2ae0c8', 'glow', emit=0.8)
    for i in range(4):
        a0 = i * 1.57
        fig.add(sheet(lambda u, v, a0=a0: (lambda a, y: (math.sin(a) * 0.27 * math.sqrt(max(0.05, 1 - (y / 0.62) ** 2.4)), y + (u - 0.5) * 0.03, math.cos(a) * 0.27 * math.sqrt(max(0.05, 1 - (y / 0.62) ** 2.4))))(a0 + v * 2.6, 0.08 + 0.36 * v), 3, 22, 0.004), teal, 'torso', detail=0.7)
    fig.finish()


# ---------------------------------------------------------------- eyes


def eye(name, height=0.8, base=0.3, tris=8000, flare='#ffd86a', motion=None, **kw):
    fig = Figure(name, height=height, base_r=base, tris=tris, motion={**dict(plan='floater', flare=flare), **(motion or {})})
    plinth(fig, 'monster')
    ooze.eyeball(fig, **kw)
    return fig


def lids(fig, y, r, mat, thick=0.028, spikes=0, spike_mat=None, open_=0.62, long=0.06):
    """Lids that blink (lidT, lidB); spikes: horns along their rims."""
    for name, up in (('lidT', 1), ('lidB', -1)):
        fig.bone(name, 'head', (0, y, 0), (0, y + up * r * 0.5, r * 0.8))

        def fn(u, v, up=up):  # from the back over the top to the rim above the iris
            a = (u - 0.5) * 2.9
            e = HALF * 1.5 - v * (HALF * 1.5 - open_ * (1 - 0.3 * abs(a) ** 2 / 2))
            R = r * 1.045
            return (R * math.sin(a) * abs(math.cos(e)) ** 0.7, y + up * R * math.sin(e), R * math.cos(a * 0.9) * math.cos(e))
        fig.add(sheet(fn, 26, 14, thick * 0.6), mat, name, detail=1.2)
        rim = [fn(i / 26, 1.0) for i in range(27)]
        fig.add(tube(rim, thick * 0.55, seg=8, samples=1), mat, name, detail=1.0)
        if spikes:
            fig.add(kit.join([spike(fn((i + 0.5) / spikes, 0.93), kit.norm(add(kit.sub(fn((i + 0.5) / spikes, 0.93), (0, y, 0)), (0, up * r * 0.5, 0))), long * (1 - 0.5 * abs((i + 0.5) / spikes - 0.5)), 0.0115, 6) for i in range(spikes)], 'spikes'), spike_mat or mat, name, detail=1.0)


@recipe('opaline_watcher')
def opaline_watcher():
    fig = eye('opaline_watcher', height=0.8, y=0.5, r=0.2, sclera='#eedde6', vein='#d8a8c0', iris=('#8a3a7a', '#3a8a9a', '#a87a3a'), pupil='#1c1030', nerve='#d8b8c8', tendrils=5, seed=3, flare='#ffd8f4')
    c, r = (0, 0.5, 0), 0.2
    fig.ghost(ball(c, r * 1.13, sub=5), '#f0c8e0', 'head', top='#d8f4ff', alpha=0.28, glow=0.2, rough=0.02)
    for i, col in enumerate(('#ff9ac8', '#ffd08a', '#c8f0a0', '#8ae8f0', '#b8a8ff')):  # a rainbow round the iris
        R, z = r * (0.56 + 0.055 * i), math.sqrt(max(0, 1 - (0.56 + 0.055 * i) ** 2))
        fig.add(ring((0, 0.5, r * z * 1.02), R, 0.0052, rot=(HALF, 0, 0), seg=44), paint(col, 'gem', rough=0.05, emit=0.35), 'head', detail=0.4)
    fig.add(kit.join([ball((math.sin(a) * 0.3, 0.5 + 0.09 * math.sin(a * 2 + 1), math.cos(a) * 0.3), 0.011, sub=2) for a in [i / 7 * 6.283 for i in range(7)]], 'motes'), paint('#fff0ff', 'glow', emit=2.0), 'head', detail=0.4)
    fig.finish()


@recipe('ruinous_glare')
def ruinous_glare():
    fig = eye('ruinous_glare', height=0.88, base=0.33, tris=8200, y=0.53, r=0.235, sclera='#a83a34', vein='#4a0a10', iris=('#a83a08', '#ff8a1a', '#ffe04a'), pupil='#0a0303', nerve='#4a2048', tendrils=8, seed=9, flare='#ff7a1a', motion=dict(heavy=0.4))
    lids(fig, 0.53, 0.235, paint('#4a2456', 'skin', rough=0.35, edge=0.6), thick=0.045, spikes=9, spike_mat=paint('#2a1230', 'bone', edge=0.7), open_=0.6, long=0.1)
    fig.finish()


@recipe('gilded_gazer')
def gilded_gazer():
    fig = eye('gilded_gazer', height=0.72, base=0.27, y=0.47, r=0.165, sclera='#e8d8b0', vein='#b8862a', iris=('#a85a08', '#ffb81a', '#fff0a0'), nerve='#8a6428', tendrils=4, seed=5, flare='#ffd24a')
    gold, dark = paint('#c8963a', 'metal', rough=0.3, edge=0.8), paint('#8a6020', 'metal', rough=0.42)
    c, r = (0, 0.47, 0), 0.165
    for i, (ratio, w) in enumerate(((0.68, 0.014), (0.84, 0.018), (0.96, 0.021))):  # stepped ridges about the cornea
        z = math.sqrt(max(0, 1 - ratio ** 2))
        o = ring((0, c[1], r * z * 1.02), r * ratio * 1.03, w, rot=(HALF, 0, 0), seg=48, flat=1.3)
        kit.deform(o, lambda p, i=i: (p[0], p[1], p[2] + 0.006 * math.sin(math.atan2(p[0], p[1] - c[1]) * 12 + i)))
        fig.add(o, gold if i % 2 == 0 else dark, 'head', detail=1.2)
    for i in range(12):
        a = i / 12 * 6.283
        d = (math.sin(a), math.cos(a), 0.0)
        p = [add(c, (d[0] * r * 1.02, d[1] * r * 1.02, 0.02)), add(c, (d[0] * r * 1.2, d[1] * r * 1.2, 0.0)), add(c, (d[0] * r * (1.5 if i % 3 == 0 else 1.3), d[1] * r * (1.5 if i % 3 == 0 else 1.3), -0.03))]
        fig.add(tube(p, [0.017, 0.013, 0.001], seg=7, sq=0.6), gold, 'head', detail=0.6)
    fig.add(kit.join([tube([add(c, mul(kit.norm((math.sin(a) * s, math.cos(a) * s, -math.sqrt(max(0, 1 - s * s)))), r * 1.03)) for s in (0.98, 0.75, 0.4, 0.05)], 0.0075, seg=6) for a in [i / 8 * 6.283 for i in range(8)]], 'bands'), gold, 'head', detail=0.8)
    fig.finish()


@recipe('hundredfold_stare')
def hundredfold_stare():
    y, r = 0.55, 0.25
    fig = eye('hundredfold_stare', height=0.95, base=0.36, tris=8300, y=y, r=r, sclera='#a89ab0', vein='#6a4a78', iris=('#0a4a2a', '#1fd06a', '#b8ff8a'), nerve='#7a6a88', tendrils=9, seed=4, flare='#6affa0', motion=dict(heavy=0.5))
    c, rnd = (0, y, 0), random.Random(13)
    flesh = paint('#9a8ca8', 'skin', rough=0.25, wash=0.9, edge=0.3)
    irises = [paint(x, 'gem', rough=0.05, emit=0.5) for x in ('#e0a82a', '#4a8ae0', '#c83a3a', '#5ac85a', '#b05ae0')]
    white, black = paint('#efe6cc', 'gem', rough=0.06, edge=0.1), paint('#080505', 'paint')
    sock, balls, pup, ir = [], [], [], [[] for _ in irises]
    pts = []
    for i in range(400):
        d = kit.norm((rnd.gauss(0, 1), rnd.gauss(0, 1), rnd.gauss(0, 1)))
        s = rnd.choice((0.022, 0.03, 0.03, 0.043))
        if d[2] > 0.72 or any(kit.dist(d, e) * r < (s + t) * 1.02 for e, t in pts):
            continue
        pts.append((d, s))
    for i, (d, s) in enumerate(pts):
        p = add(c, mul(d, r * 0.985))
        balls.append(ball(p, s, sub=2))
        look = kit.norm(add(d, (rnd.uniform(-0.25, 0.25), rnd.uniform(-0.25, 0.25), 0.25)))
        ir[i % 5].append(kit.aim(ball((0, 0, 0), s * 0.62, sq=(1, 0.3, 1), sub=2), look, add(p, mul(look, s * 0.84))))
        pup.append(kit.aim(ball((0, 0, 0), s * 0.32, sq=(1, 0.4, 1), sub=2), look, add(p, mul(look, s * 0.97))))
        sock.append(kit.aim(ring((0, 0, 0), s * 0.98, s * 0.24, seg=14, rseg=6), d, add(p, mul(d, s * 0.12))))
    fig.add(kit.join(balls, 'eyes'), white, 'head', detail=1.5)
    fig.add(kit.join(sock, 'sockets'), flesh, 'head', detail=1.2)
    for m, g in zip(irises, ir):
        if g:
            fig.add(kit.join(g, 'irises'), m, 'head', detail=0)
    fig.add(kit.join(pup, 'pupils'), black, 'head', detail=0)
    fig.add(ring((0, y, r * 0.74), r * 0.68, 0.026, rot=(HALF, 0, 0), seg=40), flesh, 'head', detail=1.0)
    fig.finish()
