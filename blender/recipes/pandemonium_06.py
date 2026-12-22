"""json/items_06.json, third part: the demons of the riot, their four lords, and seven outcasts of the scrapyard."""

import math
import random

from families import hafted, humanoid as hu, weapons
from families.beast import Beast
from families.creepers import shell
from families.folk import Folk
from families.heads import place
from families.shapes import chain, crystal, hull, rivets, spike
from lib import kit, surface
from lib.kit import add, ball, box, lathe, lerp, limb, mul, ring, sheet, tube
from lib.mats import paint
from recipes import recipe
from recipes.abyss_06 import floating
from recipes.coiled_04 import neck_up
from recipes.crypt_05 import skull_face, wisps
from recipes.folk_04 import grin, spade_tail, tail, wings
from recipes.hells_06 import cracked
from recipes.scaled_05 import orb
from recipes.vaults_05 import bolt

HALF = math.pi / 2


def back_ray(f, tree, y, x=0.0):
    return surface.cast(tree, (x, y, -1), (0, 0, 1))


def ridge(f, mat, n=7, long=0.08, r=0.014, y0=0.05, up=0.6, xs=(0.0,), seg=5, detail=0.8):
    """Spines down the back, for body(dress=...)."""
    def dress(o, tree):
        J, out = f.J, []
        for x in xs:
            for i in range(n):
                t = i / max(1, n - 1)
                h = back_ray(f, tree, lerp(J['hip'], J['neck'], y0 + (0.98 - y0) * t)[1], x * f.k)
                if h:
                    out.append(spike(add(h[0], (0, 0, 0.008)), kit.norm((x * 5, up, -1)), long * f.k * (0.6 + 0.5 * math.sin(t * math.pi)), r * f.k, seg))
        f.fig.add(kit.join(out, 'ridge'), mat, 'torso', detail=detail)
    return dress


def both(*fs):
    def dress(o, tree):
        for g in fs:
            g(o, tree)
    return dress


@recipe('burrback_demon')
def burrback_demon():
    f = Folk('burrback_demon', 0.7, 0.34, '#c8581c', pose='claws', broad=1.45, legs=0.82, hunch=0.11, crouch=0.04, stance=0.04, headY=0.575, neckY=0.565, tall=0.78, flare='#ffb02a', skin_kw=dict(rough=0.35), motion=dict(cadence=2.1, attack='claw'))
    f.claw = '#15100c'
    black, plate = paint('#1a120e', 'bone', edge=0.7), paint('#8a3812', 'bone', wash=0.95, edge=0.7)

    def back(o, tree):
        J, k = f.J, f.k
        pl, sp = [], []
        for i in range(5):
            for x in (-0.09, 0, 0.09):
                h = back_ray(f, tree, lerp(J['hip'], J['neck'], 0.12 + 0.2 * i)[1], x * k)
                if h:
                    pl.append(kit.aim(ball((0, 0, 0), 0.05 * k, sq=(1.1, 0.5, 1.0), sub=3), h[1], h[0]))
                    sp.append(spike(add(h[0], mul(h[1], 0.018 * k)), kit.norm(add(h[1], (0, 0.35, 0))), (0.105 if x == 0 else 0.08) * k, 0.015 * k, 6))
        f.fig.add(kit.join(pl, 'plates'), plate, 'torso', detail=1.3)
        f.fig.add(kit.join(sp, 'spines'), black, 'torso', detail=1.1)
    f.body(arm=1.25, leg=1.15, muscle=1.0, belly=1.05, gut=0.3, neck=1.6, hands=('claw', 'claw'), feet='claw', hand=1.15, dress=back)
    f.head(r=0.088, age=0.8, jaw=1.6, chin=0.7, nose=0.25, nose_w=1.6, brow=1.7, cheek=1.2, ears='point', ear=0.7, eyes='#ffc82a', eye_glow=2.8, eye_r=1.2)
    grin(f, '#efe0b0', 0.66, 11, -0.42)
    f.horns([(0.5, 0.65, 0.2), (0.85, 1.0, 0.25), (0.95, 1.4, 0.55)], '#1a120e', 0.38, ridges=4)
    for s, q in (('L', 1), ('R', -1)):
        f.fig.add(kit.join([spike(add(f.J['shoulder' + s], (q * 0.03 * i, 0.04, -0.02 * i)), (q * (0.5 + 0.4 * i), 1, -0.4), 0.06, 0.012, 6) for i in range(2)] + [spike(lerp(f.J['elbow' + s], f.J['hand' + s], t), (q * 0.7, 0.3, -1), 0.055, 0.012, 6) for t in (0.0, 0.3)], 'burrs'), black, 'arm' + s, detail=0.4)
    f.done()


@recipe('verdigris_clawling')
def verdigris_clawling():
    f = Folk('verdigris_clawling', 0.84, 0.32, '#5ab83a', pose='claws', broad=0.85, legs=1.08, hunch=0.09, crouch=0.06, stance=0.03, headY=0.74, neckY=0.715, tall=0.96, flare='#c8ff4a', upper=0.2, fore=0.22, skin_kw=dict(rough=0.12, edge=0.5), armR=(-0.55, 0.45), foreR=(-1.4, 0.1), armL=(-0.15, 0.65), foreL=(-0.85, 0.35), motion=dict(cadence=2.6, attack='claw', twitch=0.4))
    f.claw = '#1c2410'
    moss, pale = paint('#2f6a24', 'scale', rough=0.15, edge=0.6), paint('#b8d870', 'skin', rough=0.2)
    J, k = f.J, f.k

    def hide(o, tree):
        sp = [kit.aim(ball((0, 0, 0), f.rnd.uniform(0.008, 0.02) * k, sq=(1, 0.16, 1.5), sub=2), n, p) for p, n in surface.spread(o, 0.032, f.rnd, lambda p, n: n[2] < 0.5)]
        f.fig.add(kit.join(sp, 'mottle'), moss, 'root', detail=0)
        rows = [[h[0] for h in (surface.cast(tree, (x * f.sw * (0.2 + 0.3 * t), lerp(J['hip'], J['chest'], t)[1], 1), (0, 0, -1)) for x in (-1, 0, 1)) if h] for t in (0.1, 0.3, 0.5, 0.7, 0.9)]
        f.fig.add(kit.join([tube(row, 0.008, seg=7, samples=3) for row in rows if len(row) > 1], 'belly'), pale, 'torso', detail=0)
    f.body(arm=0.66, leg=0.72, belly=0.5, muscle=1.0, neck=0.9, hands=('claw', 'claw'), feet='claw', hand=1.9, dress=both(hide, ridge(f, moss, 9, 0.12, 0.013, up=0.9)))
    f.head(age=1.1, jaw=0.85, chin=1.1, nose=0.5, brow=1.5, cheek=1.3, ears=None, snout=0.4, eyes='#e8ff4a', eye_glow=2.8, eye_r=1.15, skull=(0.86, 0.95, 1.15))
    grin(f, '#e8f0c0', 0.36, 7)
    P, r = f.P, f.r
    for q in (-1, 1):  # ears like hooks
        f.fig.add(kit.fuse([tube([P(q * 0.75, 0.0, 0.0), P(q * 1.35, 0.25, -0.2), P(q * 1.95, 0.75, -0.5), P(q * 2.0, 1.25, -0.4), P(q * 1.75, 1.45, -0.25)], [r * 0.32, r * 0.36, r * 0.25, r * 0.12, r * 0.01], seg=10, sq=0.35, hint=(0, 1, 0))], 0.003, 1), f.skin, 'head', detail=0.8)
    f.fig.add(kit.join([spike(P(0, 0.95 - 0.1 * i, 0.3 - 0.4 * i), (0, 1, -0.8), r * (1.0 - 0.1 * i), r * 0.14, 5) for i in range(4)], 'crest'), moss, 'head', detail=0.5)
    t = tail(f, [(0, 0.0, -0.05), (-0.02, -0.12, -0.16), (-0.1, -0.24, -0.2), (-0.2, -0.27, -0.14), (-0.24, -0.2, -0.08)], [0.03, 0.02, 0.014, 0.009, 0.002])
    f.done()


@recipe('slitgaze_shade')
def slitgaze_shade():
    f = Folk('slitgaze_shade', 0.96, 0.33, '#121016', 'cloth', pose='claws', broad=0.98, legs=1.12, hunch=0.06, crouch=0.055, stance=0.04, tall=1.12, flare='#b87aff', upper=0.205, fore=0.21, skin_kw=dict(wash=0.6, edge=0.75, rough=0.9), armR=(-0.8, 0.5), foreR=(-1.5, 0.2), armL=(0.25, 0.55), foreL=(-0.35, 0.35), motion=dict(cadence=2.0, attack='claw', lean=0.12), **neck_up(0.96))
    f.body(arm=0.72, leg=0.78, belly=0.52, muscle=1.0, neck=0.95, hands=(None, None), feet='claw')
    J, k = f.J, f.k
    jet = paint('#2a2438', 'gem', rough=0.16, edge=0.9)
    for s, q in (('L', 1), ('R', -1)):  # fingers like razors
        h = J['hand' + s]
        d = kit.norm(kit.sub(h, J['elbow' + s]))
        f.fig.add(ball(h, 0.022 * k), f.skin, 'item' + s, detail=0.4)
        f.fig.add(kit.join([sheet(lambda u, v, t=t: add(h, add(mul(d, 0.03 + 0.2 * v), (t * (0.012 + 0.05 * v) + 0.0035 * (u - 0.5) * (1 - v), -0.06 * v * v, 0.05 * v + (u - 0.5) * 0.019 * (1 - v ** 2)))), 3, 14, 0.0035) for t in (-1.2, -0.4, 0.4, 1.2)], 'razors'), jet, 'item' + s, detail=1.2)
        f.fig.add(spike(J['elbow' + s], (q * 0.4, 0.2, -1), 0.09, 0.014, 6), jet, 'fore' + s, detail=0.3)
    f.head(age=0.0, jaw=0.8, chin=1.2, nose=0.0, nose_w=0.1, brow=0.1, cheek=0.6, ears=None, mouth=0.0, eyes='#121016', eye_r=0.05, skull=(0.84, 1.05, 0.98))
    P, r = f.P, f.r
    f.fig.add(ball(P(0, -0.1, 0.12), r * 0.93, sq=(0.86, 1.15, 0.98), sub=4), f.skin, 'head', detail=0.9)
    f.fig.add(kit.join([tube([P(q * 0.14, 0.08, 1.06), P(q * 0.38, 0.17, 1.0), P(q * 0.66, 0.32, 0.78)], [r * 0.02, r * 0.07, r * 0.015], seg=7) for q in (-1, 1)], 'slits'), paint('#c08aff', 'glow', emit=3.4), 'head', detail=0.7)
    f.horns([(0.45, 0.7, 0.1), (0.85, 1.1, -0.35), (1.0, 1.15, -1.2), (0.85, 1.5, -2.0), (0.6, 2.1, -2.3)], '#1c1826', 0.24, ridges=0)
    smoke = lambda p, d, L: tube([p, add(p, add(mul(d, L * 0.4), (0.02, 0.02, 0))), add(p, add(mul(d, L * 0.75), (-0.025, 0.05, 0))), add(p, add(mul(d, L), (0.02, 0.1, 0)))], [0.014, 0.027, 0.02, 0.001], seg=8, samples=4)
    for p, d, L, bone in ((add(J['chest'], (0.05, 0.05, -0.08)), (0.3, 0.2, -1), 0.2, 'torso'), (add(J['chest'], (-0.06, 0.0, -0.08)), (-0.4, 0.1, -1), 0.17, 'torso'), (add(J['waist'], (0, 0, -0.07)), (0.1, 0, -1), 0.17, 'torso'), (J['shoulderL'], (0.5, 0.4, -0.7), 0.15, 'armL'), (J['shoulderR'], (-0.5, 0.4, -0.7), 0.15, 'armR'), (J['kneeL'], (0.3, 0, -1), 0.13, 'legL'), (J['kneeR'], (-0.3, 0, -1), 0.13, 'legR')):
        f.fig.ghost(smoke(p, kit.norm(d), L), '#0c0a12', bone, top='#5a4a78', alpha=0.45, glow=0.04)
    t = tail(f, [(0, 0.0, -0.05), (0.02, -0.12, -0.18), (0.1, -0.24, -0.26), (0.22, -0.22, -0.28), (0.3, -0.1, -0.24)], [0.028, 0.019, 0.014, 0.009, 0.001])
    f.done()


@recipe('bronzehide_fiend')
def bronzehide_fiend():
    f = Folk('bronzehide_fiend', 0.8, 0.39, '#8a5e30', pose='claws', broad=1.6, legs=0.8, stance=0.045, hunch=0.03, tall=0.96, flare='#fff0c0', skin_kw=dict(rough=0.3, edge=0.6), motion=dict(heavy=0.45, cadence=1.7, attack='slam'))
    dark = paint('#4a2f18', 'skin', rough=0.35)
    f.body(arm=1.5, leg=1.35, muscle=1.35, belly=1.05, gut=0.25, neck=1.8, hands=('claw', 'claw'), feet='claw', hand=1.0, dress=lambda o, tree: f.fig.add(kit.join([kit.aim(ball((0, 0, 0), f.rnd.uniform(0.014, 0.034), sq=(1, 0.13, 1.3), sub=2), n, p) for p, n in surface.spread(o, 0.05, f.rnd, lambda p, n: math.sin(p[0] * 30) * math.sin(p[1] * 26 + p[2] * 20) > -0.1)], 'mottle'), dark, 'root', detail=0))
    f.head(age=0.9, jaw=1.45, chin=1.2, nose=0.4, nose_w=2.0, brow=1.8, cheek=1.2, ears='point', ear=0.9, eyes='#fff4d0', eye_glow=2.6)
    f.tusks(1.5, '#efe4c4', 1.25)
    f.horns('bull', '#2a1c12', 0.4, ridges=4)
    iron = paint('#4a484a', 'metal', rough=0.6, edge=0.9, vary=0.2)
    J = f.J
    for s, q in (('L', 1), ('R', -1)):
        a, b = J['elbow' + s], J['hand' + s]
        d, c = kit.norm(kit.sub(b, a)), lerp(a, b, 0.72)
        f.fig.add(kit.aim(lathe([(f.arm_r * 0.95, 0.03), (f.arm_r * 1.12, 0.028), (f.arm_r * 1.14, -0.028), (f.arm_r * 0.95, -0.03)], seg=22), d, c), iron, 'fore' + s, detail=0.8)
        f.fig.add(kit.aim(rivets([(math.sin(t) * f.arm_r * 1.13, 0.0, math.cos(t) * f.arm_r * 1.13) for t in [i / 8 * 6.283 for i in range(8)]], 0.0075), d, c), iron, 'fore' + s, detail=0.3)
        f.fig.add(chain([add(c, (q * 0.015, -0.045 - 0.03 * i, 0)) for i in range(4)], 0.032, 0.022, 0.005), iron, 'fore' + s, detail=0.5)
    f.loincloth('#3a2618', 'leather', long=0.15, tatter=0.9, belt='#241610')
    wings(f, '#5a3a20', '#6a4524', 0.82, 'raised', tatter=0.4, scallop=0.36, thick=0.018)
    spade_tail(f, '#2a1c12', thick=1.3)
    f.done()


@recipe('scythearm_headsman')
def scythearm_headsman():
    f = Folk('scythearm_headsman', 1.04, 0.38, '#a8201e', pose='dual', broad=1.12, legs=1.12, tall=1.28, tris=8400, flare='#ffd05a', upper=0.195, fore=0.15, stance=0.045, skin_kw=dict(rough=0.25), armR=(-0.55, 0.8), foreR=(-1.6, 0.65), armL=(-0.55, 0.8), foreL=(-1.6, 0.65), motion=dict(cadence=2.0, attack='sweep'), **neck_up(1.04))
    black = paint('#141116', 'skin', rough=0.3)
    f.body(arm=0.88, leg=0.92, belly=0.62, muscle=1.4, neck=1.1, hands=(None, None), feet='claw', dress=both(ridge(f, paint('#141116', 'bone', edge=0.7), 8, 0.07, 0.012), lambda o, tree: f.fig.add(kit.join([tube([surface.nearest(tree, add(p, (0, 0.05 * j, 0.01 * math.sin(j))))[0] for j in (-1, 0, 1)], [0.001, 0.014, 0.001], seg=7) for p, n in surface.spread(o, 0.06, f.rnd, lambda p, n: abs(n[0]) > 0.35 or n[2] < -0.2)], 'stripes'), black, 'root', detail=0)))
    J, k = f.J, f.k
    bone = paint('#d8cba8', 'bone', edge=0.7)
    steel = paint('#c0b8a8', 'bone', rough=0.18, edge=0.8, wash=0.8)
    for s, q in (('L', 1), ('R', -1)):
        el, ha = J['elbow' + s], J['hand' + s]
        d = kit.norm(kit.sub(ha, el))
        out = kit.norm(add((q * 0.35, 1.0, 0.25), mul(d, 0.4)))
        fw = kit.norm((q * -0.25, 0.1, 1))
        # one long crescent from the elbow, saw-toothed along its belly
        def edge(u, v, q=q, ha=ha):
            t = v
            c = add(ha, add(mul(out, 0.34 * math.sin(t * 2.0)), mul(fw, 0.04 + 0.27 * (1 - math.cos(t * 2.0)))))
            w = 0.062 * (1 - t) ** 0.55 * (1 + 0.16 * (int(t * 13) % 2) * (u < 0.3))
            n = kit.norm(add(mul(fw, -math.cos(t * 2.0)), mul(out, math.sin(t * 2.0))))
            return add(c, mul(n, (0.5 - u) * w))
        f.fig.add(kit.fuse([limb(lerp(el, ha, 0.5), ha, 0.03 * k, 0.034 * k), ball(ha, 0.036 * k)], 0.004, 1), black, 'fore' + s, detail=0.5)
        f.fig.add(sheet(edge, 9, 34, 0.012), steel, 'fore' + s, detail=1.6)
        f.fig.add(tube([edge(0.55, i / 12) for i in range(12)], [0.017 * (1 - i / 12.5) for i in range(12)], seg=8, samples=2), bone, 'fore' + s, detail=0.7)
        f.fig.add(spike(el, (q * 0.3, -0.1, -1), 0.1, 0.018, 6), bone, 'fore' + s, detail=0.3)
    f.head(age=1.2, jaw=0.9, chin=1.5, nose=0.6, brow=1.8, cheek=1.6, ears='point', ear=0.8, eyes='#ffd84a', eye_glow=3.0)
    grin(f, '#e8dcb8', 0.4, 9)
    f.horns([(0.45, 0.72, 0.1), (0.9, 1.25, -0.2), (1.1, 1.75, -0.9), (0.8, 2.3, -1.4), (0.4, 2.4, -1.5)], '#d8cba8', 0.24, ridges=9)
    f.straps('#1c1416', studs='iron')
    f.belt('#1c1416', 'iron', h=1.5, skull=True)
    f.loincloth('#1c1416', 'leather', long=0.27, tatter=1.0, belt=None)
    f.done()


@recipe('fissurehide_brute')
def fissurehide_brute():
    f = Folk('fissurehide_brute', 1.04, 0.45, '#2a1614', 'stone', pose='claws', broad=1.75, legs=0.86, hunch=0.09, stance=0.055, headY=0.87, neckY=0.82, tall=1.16, tris=8400, flare='#ff7a1e', upper=0.21, fore=0.21, skin_kw=dict(rough=0.6, edge=0.75), motion=dict(heavy=0.7, cadence=1.1, attack='slam'))
    f.claw = '#0e0b0a'
    f.body(arm=1.85, leg=1.4, muscle=1.4, chest=1.1, neck=2.1, hands=('claw', 'claw'), feet='claw', hand=1.15, dress=cracked(f, '#ff5a14', paint('#1c1514', 'stone', rough=0.65, edge=0.85), gap=0.09, emit=2.0))
    f.head(r=0.092, age=0.9, jaw=1.6, chin=1.1, nose=0.2, nose_w=2.0, brow=2.0, cheek=1.2, ears=None, eyes='#ff9a1e', eye_glow=3.4, eye_r=1.0)
    grin(f, '#d8b890', 0.52, 9)
    f.horns([(0.6, 0.6, 0.05), (1.4, 0.8, 0.0), (1.95, 0.6, 0.35), (1.9, 0.75, 0.95), (1.45, 1.1, 1.2)], '#15100e', 0.44, ridges=8)
    f.fig.add(kit.join([ball(f.P(q * 0.2, -0.6, 1.0), f.r * 0.1, sub=2) for q in (-1, 1)], 'throatglow'), paint('#ff7a1e', 'glow', emit=2.4), 'head', detail=0.2)
    f.loincloth('#2c1814', 'leather', long=0.16, tatter=1.0, belt='#15100e')
    wings(f, '#4a1c16', '#1c1412', 0.95, 'folded', tatter=0.4, scallop=0.32, thick=0.025)
    f.done()


@recipe('icicleshoulder_fiend')
def icicleshoulder_fiend():
    f = Folk('icicleshoulder_fiend', 0.92, 0.34, '#a8dcf0', 'gem', pose='claws', broad=1.0, legs=1.1, hunch=0.05, tall=1.14, tris=8300, flare='#d8f8ff', skin_kw=dict(rough=0.08, edge=0.8, wash=0.85, emit=0.06), armR=(-0.7, 0.55), foreR=(-1.6, 0.2), armL=(-0.2, 0.7), foreL=(-0.8, 0.4), motion=dict(cadence=1.8, attack='claw'), **neck_up(0.92))
    f.claw = '#f4fcff'
    ice, snow = paint('#d0f4ff', 'gem', rough=0.05, emit=0.2), paint('#f4faff', 'cloth', wash=0.3, edge=0.2)
    f.body(arm=0.78, leg=0.82, belly=0.54, muscle=1.2, neck=0.95, hands=('claw', 'claw'), feet='claw', hand=1.4, dress=ridge(f, ice, 7, 0.09, 0.014))
    J, k = f.J, f.k
    for s, q in (('L', 1), ('R', -1)):
        f.fig.add(kit.join([crystal(add(J['shoulder' + s], (q * (-0.02 + 0.024 * i), 0.03, 0.035 - 0.02 * i)), kit.norm((q * (0.1 + 0.3 * i), 1, 0.2 - 0.22 * i)), (0.21 - 0.035 * abs(i - 1)) * k, 0.019, 6) for i in range(5)], 'icicles'), ice, 'arm' + s, detail=1.3)
        d = kit.norm(kit.sub(J['hand' + s], J['elbow' + s]))
        rnd = f.rnd
        f.fig.add(kit.join([ball(add(lerp(J['elbow' + s], J['hand' + s], rnd.uniform(0.62, 1.05)), (rnd.uniform(-0.022, 0.022), rnd.uniform(-0.01, 0.024), rnd.uniform(-0.022, 0.022))), rnd.uniform(0.009, 0.019), sub=2) for _ in range(20)], 'frost'), snow, 'fore' + s, detail=0.9)
        f.fig.add(crystal(J['knee' + s], (0, 0.6, 1), 0.07, 0.014, 5), ice, 'shin' + s, detail=0.3)
        root = (q * f.sw * 0.5, J['shoulderL'][1] - 0.03, J['chest'][2] - f.sw * 0.7)  # panes for wings
        for i, (a, L) in enumerate(((1.15, 0.44), (0.72, 0.42), (0.28, 0.34), (-0.15, 0.25))):
            d2 = (q * math.cos(a), math.sin(a), -0.25)
            up = (-q * math.sin(a), math.cos(a), 0)
            pane = [root, add(root, add(mul(d2, L * 0.45), mul(up, 0.045))), add(root, mul(d2, L)), add(root, add(mul(d2, L * 0.5), mul(up, -0.05)))]
            o = hull([add(p, (0, 0, z)) for p in pane for z in (-0.0035, 0.0035)])
            kit.shade_flat(o)
            f.fig.ghost(o, '#5ab0dc', 'torso', top='#f0fcff', alpha=0.5, glow=0.2, rough=0.04, flat=True)
        f.fig.add(kit.join([limb(root, add(root, mul((q * math.cos(a), math.sin(a), -0.25), L)), 0.0085, 0.0015, seg=6) for a, L in ((1.15, 0.44), (0.72, 0.42), (0.28, 0.34), (-0.15, 0.25))], 'veins'), ice, 'torso', detail=0.8)
    f.head(age=1.0, jaw=0.85, chin=1.4, nose=0.7, brow=1.5, cheek=1.5, ears='point', ear=1.0, eyes='#4ae8ff', eye_glow=3.2)
    P, r = f.P, f.r
    f.fig.add(kit.join([crystal(P(x * 0.6, 0.72, 0.3 - 0.45 * abs(x)), kit.norm((x * 0.7, 1, -0.7)), r * (1.7 - 0.45 * abs(x)), r * 0.19, 5) for x in (-1.1, -0.5, 0.5, 1.1)], 'horns'), ice, 'head', detail=0.9)
    f.loincloth('#5a88a8', 'cloth', long=0.2, tatter=1.0, belt='#3a5870')
    f.done()


@recipe('grinning_burreye')
def grinning_burreye():
    fig, c = orb('grinning_burreye', y=0.5, r=0.24, height=0.94, base=0.36, flare='#d8ff4a', attack='bite')
    R = 0.225
    red, violet, bone = paint('#a81c2c', 'skin', rough=0.28, edge=0.5, vary=0.16), paint('#5a1f6a', 'skin', rough=0.3), paint('#e0d0a8', 'bone', edge=0.7)
    rnd = random.Random(6)
    fig.bone('lidB', 'head', add(c, (0, -0.02, -0.05)), add(c, (0, -0.1, 0.2)))
    P = lambda x, y, z: add(c, (x * R, y * R, z * R))
    b = fig.skin('orb', red, voxel=0.0066, relax=3, detail=2.4)
    b.add(ball(c, R, sub=5), 'head')
    b.add(tube([P(-0.62, 0.42, 0.78), P(-0.3, 0.66, 0.86), P(0, 0.62, 0.95), P(0.3, 0.66, 0.86), P(0.62, 0.42, 0.78)], [R * 0.1, R * 0.17, R * 0.12, R * 0.17, R * 0.1], seg=9), 'head')
    arc = lambda n, dy=0.0, dz=0.0: [P(math.sin(a) * 0.86, -0.36 + 0.3 * math.sin(a) ** 2 + dy, math.cos(a) * 0.86 + dz) for a in [(i / (n - 1) - 0.5) * 2.3 for i in range(n)]]

    def dress(o):
        kit.inflate(o, P(0, 0.22, 1.0), R * 0.36, -R * 0.14)
        tree = surface.bvh(o)
        surface.groove(o, [surface.nearest(tree, p)[0] for p in arc(13)], R * 0.17, R * 0.14)
        sp = [kit.aim(ball((0, 0, 0), rnd.uniform(0.016, 0.04), sq=(1, 0.12, 1.3), sub=2), n, p) for p, n in surface.spread(o, 0.06, rnd, lambda p, n: n[2] < 0.55)]
        fig.add(kit.join(sp, 'mottle'), violet, 'root', detail=0)
        thorns = [(p, n) for p, n in surface.spread(o, 0.088, rnd, lambda p, n: n[2] < 0.45)]
        fig.add(kit.join([tube([add(p, mul(n, -0.01)), add(p, mul(n, 0.05)), add(p, add(mul(n, 0.095), (0, 0.03, -0.012)))], [0.0165, 0.012, 0.0008], seg=6) for p, n in thorns], 'thorns'), bone, 'head', detail=2.0)
    b.then(dress)
    fig.add(tube(arc(17), [R * 0.02] + [R * 0.115] * 15 + [R * 0.02], seg=8, samples=2), paint('#1c0408', 'skin'), 'head', detail=0.8)
    up, low = [], []
    for i, p in enumerate(arc(17, 0.07, 0.02)[1:-1]):
        up.append(spike(p, (0, -1, 0.12), R * (0.27 if i % 2 else 0.18), R * 0.05, 5))
    for i, p in enumerate(arc(16, -0.1, 0.03)[1:-1]):
        low.append(spike(p, (0, 1, 0.1), R * (0.25 if i % 2 else 0.17), R * 0.05, 5))
    fig.add(kit.join(up, 'teeth'), bone, 'head', detail=1.1)
    fig.add(kit.join(low, 'teeth'), bone, 'lidB', detail=1.0)
    e = P(0, 0.22, 0.78)
    fig.add(ball(e, R * 0.36, sub=4), paint('#f0ecc0', 'skin', rough=0.1, wash=0.3), 'head', detail=0.9)
    fig.add(ball(add(e, (0, 0, R * 0.17)), R * 0.235, sq=(1, 1, 0.9), sub=3), paint('#c8ff2a', 'glow', emit=2.4), 'head', detail=0.8)
    fig.add(ball(add(e, (0, 0, R * 0.33)), R * 0.1, sq=(0.5, 1.5, 0.8), sub=2), paint('#060804', 'paint'), 'head', detail=0.4)
    for q in (-1, 1):
        fig.add(tube([P(q * 0.5, 0.75, 0.15), P(q * 0.95, 1.15, 0.2), P(q * 1.0, 1.65, 0.4), P(q * 0.7, 1.95, 0.6)], [R * 0.19, R * 0.15, R * 0.09, 0.001], seg=12, samples=5), bone, 'head', detail=0.8)
    fig.finish()


@recipe('bladelimb_wretch')
def bladelimb_wretch():
    f = Folk('bladelimb_wretch', 1.0, 0.42, '#a898c0', pose='claws', broad=0.95, legs=1.12, hunch=0.16, crouch=0.06, stance=0.05, headY=0.8, neckY=0.79, tall=1.16, tris=8400, flare='#e8c8ff', upper=0.23, fore=0.2, armR=(-0.6, 0.85), foreR=(-1.0, 0.2), armL=(-0.35, 0.95), foreL=(-0.7, 0.3), skin_kw=dict(rough=0.25, wash=0.95), motion=dict(cadence=2.4, attack='claw', twitch=0.6))
    J, k = f.J, f.k
    chit, bone = paint('#2c2438', 'bone', rough=0.25, edge=0.85), paint('#e0d8dc', 'bone', rough=0.18, edge=0.7, wash=0.8)

    def plates(o, tree):
        out = []
        for i in range(8):
            h = back_ray(f, tree, lerp(J['hip'], J['neck'], 0.05 + 0.13 * i)[1])
            if h:
                w = (0.055 + 0.03 * math.sin(i / 7 * math.pi)) * k
                out.append(sheet(lambda u, v, h=h, w=w: add(h[0], ((u - 0.5) * 2 * w * (1 - 0.5 * v), 0.03 - 0.075 * v - 0.02 * abs(math.sin(u * 9)) * v, 0.02 * (2 * u - 1) ** 2 - 0.016 - 0.03 * v)), 9, 6, 0.008))
        f.fig.add(kit.join(out, 'chitin'), chit, 'torso', detail=1.1)
    f.body(arm=0.58, leg=0.66, belly=0.44, muscle=1.3, neck=1.1, hands=(None, None), feet='claw', dress=plates)

    def blade_hand(h, d, bone_, L=0.24, side=1):
        up = kit.norm(kit.F(kit.V(d).cross(kit.V((side, 0, 0.1)))))
        fn = lambda u, v: add(h, add(mul(d, -0.03 + L * v), add(mul(up, (u - 0.5) * 0.05 * math.sin(min(1, 0.35 + v) * math.pi * 0.92) + 0.05 * v * v), (0, 0, 0))))
        f.fig.add(sheet(fn, 5, 16, 0.0095), bone, bone_, detail=0.9)
    for s, q in (('L', 1), ('R', -1)):
        blade_hand(J['hand' + s], kit.norm(add(kit.sub(J['hand' + s], J['elbow' + s]), (0, -0.03, 0.03))), 'item' + s, 0.27, q)
        f.fig.add(spike(J['elbow' + s], (q * 0.3, 0.5, -0.8), 0.07, 0.012, 5), chit, 'fore' + s, detail=0.3)
    ex = f.fig.skin('extra', f.skin, voxel=0.0048, detail=1.3)  # two more pairs
    for q in (-1, 1):
        for a, b, c in (((0.06, 0.02, -0.03), (0.25, 0.2, -0.03), (0.3, 0.17, 0.16)), ((0.055, -0.06, 0.0), (0.21, -0.04, 0.08), (0.17, -0.12, 0.22))):
            a, b, c = (add(J['chest'], (q * p[0], p[1], p[2])) for p in (a, b, c))
            ex.add(limb(a, b, 0.023, 0.014, bulge=0.005), 'torso')
            ex.add(limb(b, c, 0.015, 0.011), 'torso')
            blade_hand(c, kit.norm(add(kit.sub(c, b), (0, -0.05, 0.03))), 'torso', 0.19, q)
    c, r = add(J['head'], (0, 0.0, 0.045)), 0.076
    P = place(c, r, 0.25)
    h = f.fig.skin('head', f.skin, voxel=0.0038, relax=3, detail=1.7)
    h.add(ball(P(0, 0.25, -0.15), r, sq=(0.86, 0.95, 1.45)), 'head')
    h.add(ball(P(0, -0.35, 0.65), r * 0.62, sq=(0.85, 0.7, 1.0)), 'head')
    h.add(limb(add(J['neck'], (0, -0.03, 0)), P(0, -0.1, -0.2), 0.034, 0.032), 'torso')
    f.fig.add(kit.join([tube([P(x * 0.5, 0.55 + 0.45 * (1 - abs(x)), 1.0 - 0.3 * abs(x)), P(x * 0.8, 1.2 - 0.3 * abs(x), 0.0), P(x * 0.6, 0.85 - 0.2 * abs(x), -1.3)], [r * 0.05, r * 0.11, r * 0.04], seg=7) for x in (-0.8, -0.4, 0, 0.4, 0.8)], 'ridges'), chit, 'head', detail=1.0)
    f.fig.add(ball(P(0, -0.5, 1.08), r * 0.34, sq=(1.2, 0.6, 0.6)), paint('#1c0a18', 'skin'), 'head', detail=0.4)
    f.fig.add(kit.join([spike(P(x, -0.5 + s * 0.2, 1.24 - abs(x) * 0.4), (0, -s, 0.1), r * 0.34, r * 0.05, 5) for x in (-0.33, -0.2, -0.07, 0.07, 0.2, 0.33) for s in (-1, 1)], 'needles'), bone, 'head', detail=0.8)
    f.done()


@recipe('brainhump_muddler')
def brainhump_muddler():
    f = Folk('brainhump_muddler', 0.72, 0.37, '#c878a8', pose='claws', broad=1.35, legs=0.62, hunch=0.13, stance=0.06, headY=0.45, neckY=0.46, tall=0.86, tris=8300, flare='#ffa8e8', upper=0.15, fore=0.14, skin_kw=dict(rough=0.18, wash=0.95), motion=dict(cadence=2.0, attack='slam', twitch=0.6))
    J, k = f.J, f.k
    c = add(J['chest'], (0, 0.13 * k, -0.06 * k))
    R = 0.21 * k
    f.body(arm=0.95, leg=1.15, belly=1.1, gut=0.5, muscle=0.4, neck=2.0, hands=('open', 'open'), feet='web')
    b = f.fig.skin('brain', f.skin, voxel=0.0062, relax=2, detail=2.4)
    for q in (-1, 1):
        b.add(ball(add(c, (q * R * 0.42, 0, 0)), R * 0.86, sq=(0.86, 0.95, 1.15)), 'torso')
    b.add(ball(add(c, (0, -R * 0.45, R * 0.1)), R * 0.8), 'torso')

    def folds(o):
        tree, rnd = surface.bvh(o), f.rnd
        surface.groove(o, [surface.nearest(tree, add(c, (0, math.sin(a) * R * 1.3, math.cos(a) * R * 1.4)))[0] for a in [i / 14 * 3.4 - 0.15 for i in range(15)]], 0.02, 0.024)
        for p, n in surface.spread(o, 0.04, rnd, lambda p, n: p[1] > c[1] - R * 0.6 and abs(p[0]) > 0.014):  # wandering furrows
            line, d = [p], surface.along((rnd.uniform(-1, 1), rnd.uniform(-1, 1), rnd.uniform(-1, 1)), n)
            for i in range(6):
                d = kit.norm(add(d, kit.F(kit.V(d).cross(kit.V(n)) * 0.7 * math.sin(i * 1.9 + p[0] * 50))))
                line.append(surface.nearest(tree, add(line[-1], mul(d, 0.0125)))[0])
            surface.groove(o, line, 0.0085, 0.008)
    b.then(folds)
    white, irises, lids = paint('#f4ecd8', 'skin', rough=0.08, wash=0.25), {}, paint('#8a4a78', 'skin', rough=0.25)
    for x, y, z, r, col in ((0.55, 0.62, 0.62, 0.052, '#ffd23a'), (-0.62, 0.7, 0.35, 0.038, '#5af07a'), (0.1, 1.02, 0.25, 0.034, '#ff6a4a'), (-0.35, 0.95, -0.35, 0.046, '#ffd23a'), (0.75, 0.55, -0.35, 0.03, '#5ac8ff'), (-0.95, 0.15, -0.1, 0.032, '#ff6a4a'), (0.3, 0.75, -0.85, 0.036, '#5af07a'), (-0.25, 0.4, 0.98, 0.028, '#5ac8ff')):
        d = kit.norm((x, y, z))
        p = add(c, (d[0] * R * 1.22, d[1] * R * 0.92, d[2] * R * 1.08))
        g = kit.norm(add(d, (0.2 * math.sin(x * 9), 0.0, 0.45)))
        f.fig.add(ball(p, r * k, sub=3), white, 'torso', detail=0.6)
        f.fig.add(kit.aim(ring((0, 0, 0), r * 0.92 * k, r * 0.24 * k, seg=18, rseg=6), d, add(p, mul(d, -r * 0.18))), lids, 'torso', detail=0.5)
        irises.setdefault(col, []).append(ball(add(p, mul(g, r * k * 0.68)), r * k * 0.5, sub=2))
        irises.setdefault('p', []).append(ball(add(p, mul(g, r * k * 1.08)), r * k * 0.22, sub=2))
    for col, o in irises.items():
        f.fig.add(kit.join(o, 'iris'), paint('#0a0608', 'paint') if col == 'p' else paint(col, 'glow', emit=1.6), 'torso', detail=0.5)
    f.head(r=0.07, age=0.7, jaw=1.35, chin=0.5, nose=0.2, nose_w=1.8, brow=0.8, cheek=1.2, ears=None, snout=0.85, eyes='#ffd23a', eye_glow=1.8, eye_r=1.3)
    grin(f, '#f0e4c0', 0.46, 8)
    P, r = f.P, f.r
    for q, L in ((1, 1.0), (-1, 1.35)):
        f.fig.add(tube([P(q * 0.35, 0.7, 0.55), P(q * 0.7, 1.4 * L, 1.0), P(q * 1.3, 1.7 * L, 1.15), P(q * 1.55, 1.3 * L, 1.3), P(q * 1.3, 1.05 * L, 1.35), P(q * 1.15, 1.25 * L, 1.35)], [r * 0.19, r * 0.15, r * 0.13, r * 0.12, r * 0.13, r * 0.1], seg=8, samples=5), lids, 'head', detail=1.0)
    f.done()


@recipe('barbtail_ravager')
def barbtail_ravager():
    b = Beast('barbtail_ravager', '#8a1a1c', k=1.35, height=0.82, base=0.45, tris=8300, kind='scale', claw='#120e10', hip=(0.3, -0.17), withers=(0.345, 0.09), chest=0.12, loin=0.082, rump=0.095, hump=0.04, deep=1.1, wide=0.98, x=0.084, leg=0.06, shin=0.042, ankle=0.033, feet='paw', foot=0.04, toe=1.1, flare='#ff6a2a', hide_kw=dict(rough=0.28), motion=dict(cadence=1.9, heavy=0.4))
    dark, plate = paint('#3a0f14', 'scale', rough=0.25, edge=0.6), paint('#241418', 'bone', rough=0.3, edge=0.85)
    k = b.k

    def shield(o, tree):  # broad plates over the hump
        out = []
        for i in range(8):
            z = 0.17 - 0.052 * i
            for x in (-0.06, 0, 0.06):
                h = surface.cast(tree, b.S(x, 1, z + 0.02 * (x == 0)), (0, -1, 0))
                if h:
                    n = h[1]
                    w = (0.046 if x == 0 else 0.038) * k
                    s = kit.norm(kit.F(kit.V(n).cross(kit.V((0, 0, 1)))))
                    d = kit.norm(kit.F(kit.V(s).cross(kit.V(n))))
                    d = d if d[2] < 0 else mul(d, -1)
                    out.append(sheet(lambda u, v, h=h, n=n, s=s, d=d, w=w: add(h[0], add(add(mul(s, (u - 0.5) * 2 * w * (1 - 0.55 * v ** 2)), mul(d, (v - 0.3) * 0.085 * k)), mul(n, 0.007 + 0.032 * v - 0.014 * (2 * u - 1) ** 2))), 6, 6, 0.011))
        b.fig.add(kit.join(out, 'plates'), plate, weights=b.near, detail=1.7)
    b.body(neck=((0.41, 0.19, 0.09), (0.445, 0.25, 0.074)), tail=((0.31, -0.24, 0.036), (0.3, -0.34, 0.028), (0.36, -0.42, 0.022), (0.47, -0.43, 0.018), (0.55, -0.36, 0.013)), tail_x=(0, 0.03, 0.1, 0.18, 0.22), dress=[b.scales([b.hide, dark], 0.019, pattern=lambda p, n: int(math.sin(p[2] * 34 + 2 * math.sin(p[1] * 20)) > 0.5), lift=0.16), shield, b.crest(plate, 0.15, -0.2, 9, long=0.075, r=0.015, back=0.7)])
    e = b.tail_pts[-1]
    d = kit.norm(kit.sub(e, b.tail_pts[-2]))
    b.fig.add(kit.join([spike(e, d, 0.13 * k, 0.017 * k, 6)] + [tube([add(e, mul(d, 0.02 * i)), add(e, add(mul(d, 0.02 * i + 0.012), mul(v, 0.045 * k))), add(e, add(mul(d, 0.02 * i - 0.03), mul(v, 0.075 * k)))], [0.012 * k, 0.009 * k, 0.0008], seg=6) for i in range(3) for v in ((1, 0, 0), (-1, 0, 0), (0, 0.8, 0.6))], 'barb'), plate, 'tail3', detail=1.0)
    b.head(0.068, 0.08, long=1.2, wide=0.74, tip=0.56, deep=0.9, drop=0.1, ear='round', ear_size=0.7, eye='#ffb82a', glow=3.0, eye_r=0.17, slit=True, gape=0.55, fang=0.85, teeth=6, brow=1.8, cheek=1.35, nose='#140a0c', horn='ram', horn_mat='#2a1c18', thick=0.42, ridges=10)
    b.done()


# ---------------------------------------------------------------- the four lords


@recipe('thousandeyed_harlequin')
def thousandeyed_harlequin():
    f = Folk('thousandeyed_harlequin', 1.06, 0.45, '#6a8a2a', pose='staff', broad=1.5, legs=0.86, hunch=0.12, stance=0.05, headY=0.86, neckY=0.85, tall=1.3, tris=12000, boss=True, flare='#ff5ad8', skin_kw=dict(rough=0.2, wash=0.95), motion=dict(heavy=0.5, cadence=1.4, twitch=0.7))
    J, k, rnd = f.J, f.k, f.rnd
    gold, mag = paint('#c8a02a', 'skin', rough=0.2, edge=0.6), paint('#b82a88', 'skin', rough=0.2, edge=0.5)
    white, lid = paint('#f4ecd0', 'skin', rough=0.06, wash=0.25), paint('#4a5a1a', 'skin', rough=0.25)

    def eyes(o, tree):
        blot = [[], []]
        for p, n in surface.spread(o, 0.06, rnd):
            blot[int(math.sin(p[0] * 14 + p[1] * 9) > 0)].append(kit.aim(ball((0, 0, 0), rnd.uniform(0.025, 0.05), sq=(1, 0.12, 1.3), sub=2), n, p))
        for o2, m in zip(blot, (gold, mag)):
            f.fig.add(kit.join(o2, 'blots'), m, 'root', detail=0)
        near = lambda p: min((('torso', kit.dist(p, J['chest'])), ('hips', kit.dist(p, J['hip'])), ('armL', kit.dist(p, lerp(J['shoulderL'], J['elbowL'], 0.6)) * 1.15), ('armR', kit.dist(p, lerp(J['shoulderR'], J['elbowR'], 0.6)) * 1.15), ('legL', kit.dist(p, lerp(J['hipL'], J['kneeL'], 0.6)) * 1.1), ('legR', kit.dist(p, lerp(J['hipR'], J['kneeR'], 0.6)) * 1.1)), key=lambda x: x[1])[0]
        W = lambda p: {near(p): 1}
        balls, rims, iris = [], [], {'#ffd83a': [], '#ff5a3a': [], '#5affc8': [], 'p': []}
        cols = list(iris)[:3]
        for i, (p, n) in enumerate(surface.spread(o, 0.075, rnd, lambda p, n: p[1] > 0.24 * k and abs(p[0]) < 0.27 * k and min(kit.dist(p, J['handL']), kit.dist(p, J['handR']), kit.dist(p, J['elbowL']), kit.dist(p, J['elbowR'])) > 0.06)):
            r = rnd.choice((0.016, 0.021, 0.028, 0.036)) * k
            g = kit.norm(add(n, (0, 0.05, 0.35)))
            balls.append(ball(p, r, sub=2))
            rims.append(kit.aim(ring((0, 0, 0), r * 0.94, r * 0.25, seg=12, rseg=5), n, p))
            iris[cols[i % 3]].append(ball(add(p, mul(g, r * 0.66)), r * 0.5, sub=1))
            iris['p'].append(ball(add(p, mul(g, r * 1.04)), r * 0.23, sub=1))
        f.fig.add(kit.join(balls, 'eyes'), white, weights=W, detail=1.8)
        f.fig.add(kit.join(rims, 'lids'), lid, weights=W, detail=0)
        for c, o2 in iris.items():
            f.fig.add(kit.join(o2, 'iris'), paint('#0a060a', 'paint') if c == 'p' else paint(c, 'glow', emit=1.6), weights=W, detail=0 if c == 'p' else 0.6)
    f.body(arm=1.3, leg=1.25, belly=1.15, gut=0.5, muscle=0.6, neck=1.9, hands=('fist', 'claw'), feet='web', dress=eyes)
    f.head(r=0.096, age=0.9, jaw=1.5, chin=0.8, nose=1.5, nose_w=1.2, brow=1.3, cheek=1.5, ears='bat', ear=0.8, eyes='#ff5ad8', eye_glow=2.4, eye_r=1.6)
    grin(f, '#f0e4b0', 0.62, 11)
    P, r = f.P, f.r
    f.fig.add(ball(P(0.12, 0.78, 0.78), r * 0.27, sub=3), white, 'head', detail=0.6)
    f.fig.add(ball(P(0.14, 0.8, 0.98), r * 0.14, sub=2), paint('#5affc8', 'glow', emit=1.8), 'head', detail=0.4)
    crown = paint('#8a6a1a', 'bone', edge=0.8)
    f.fig.add(kit.join([tube([P(math.sin(a) * 0.85, 0.6, math.cos(a) * 0.8 - 0.15), P(math.sin(a + 0.4 * t) * 1.3, 1.1, math.cos(a + 0.4 * t) * 1.15 - 0.2), P(math.sin(a + 0.9 * t) * 1.15, 1.6 * L, math.cos(a + 0.9 * t) * 1.0 - 0.2), P(math.sin(a + 1.6 * t) * 1.45, 2.1 * L, math.cos(a + 1.6 * t) * 1.2 - 0.2)], [r * 0.2, r * 0.17, r * 0.12, r * 0.01], seg=8) for a, t, L in ((-2.4, 1, 0.9), (-1.5, -1, 1.15), (-0.6, 1, 1.0), (0.35, -1, 1.3), (1.3, 1, 0.85), (2.3, -1, 1.1))], 'crown'), crown, 'head', detail=1.7)
    for i, (q, y, L) in enumerate(((1, 0.09, 0.42), (-1, 0.05, 0.36), (1, -0.04, 0.33), (-1, 0.13, 0.4), (0, 0.12, 0.38))):  # tentacles from the back
        a = add(J['chest'], (q * 0.09, y, -0.1))
        x = q or 0.3
        pts = [a, add(a, (x * L * 0.35, L * 0.12, -0.1)), add(a, (x * L * 0.75, L * 0.5, -0.12)), add(a, (x * L * 0.7, L * 0.95, -0.02)), add(a, (x * L * 0.95, L * 1.05, 0.08))]
        f.fig.add(tube(pts, [0.046, 0.038, 0.028, 0.017, 0.002], seg=11, samples=6), (mag, f.skin)[i % 2], 'torso', detail=1.2)
    f.loincloth('#5a1f6a', 'cloth', long=0.2, tatter=1.0, belt='#c8a02a')
    L = 1.02
    g = f.grip_at(L)
    pts = [(0.0, -L * g, 0), (0.025, -L * g * 0.5, 0.01), (0, 0, 0), (-0.03, L * (1 - g) * 0.4, 0.01), (0.03, L * (1 - g) * 0.72, 0), (-0.005, L * (1 - g), 0)]
    au = paint('gold', 'metal', rough=0.28)
    top = pts[-1]
    f.staff([(tube(pts, [0.011, 0.014, 0.014, 0.015, 0.016, 0.015], seg=10, samples=6), au, 1.4), (tube([top, add(top, (0.075, 0.04, 0)), add(top, (0.08, 0.13, 0.01)), add(top, (-0.02, 0.16, 0.02)), add(top, (-0.055, 0.09, 0.02)), add(top, (-0.01, 0.06, 0.02))], [0.015, 0.016, 0.014, 0.012, 0.009, 0.001], seg=9, samples=5), au, 1.0), (ball(add(top, (0.018, 0.1, 0.012)), 0.032, sub=3), white, 0.6), (ball(add(top, (0.02, 0.102, 0.036)), 0.0165, sub=2), paint('#ff5ad8', 'glow', emit=2.4), 0.4)])
    f.done()


@recipe('stormveil_magister')
def stormveil_magister():
    f = floating('stormveil_magister', 1.06, '#a8d0ec', pose='pray', broad=1.02, tall=1.44, base=0.38, tris=12000, boss=True, flare='#8af0ff', cape=(1.02, -0.11), armR=(-0.55, 0.6), foreR=(-1.6, 0.1), armL=(-0.55, 0.6), foreL=(-1.6, 0.1), skin_kw=dict(rough=0.15), motion=dict(cadence=1.0, cast='hands', attack='claw', hover=0.05))
    f.claw = '#f0fbff'
    ice, silver = paint('#c8f0ff', 'gem', rough=0.05, emit=0.22), paint('silver', 'metal', rough=0.2)
    f.hands('claw', 'claw', r=1.15, neck=0.95)
    f.robe('#7ab4e0', trim='silver', under='#eaf4fc', open_front=0.6, cuff=0.09, hang=0.22, folds=11, tatter=0.5, hem=0.05, weights=f.w, width=0.95, belt='#eaf4fc', tabard='#eaf4fc', tab_trim='silver')
    f.cape('#4a78b0', long=0.95, tatter=0.5, trim='silver', w=1.2, clasp='silver')
    for i, (R, D, c) in enumerate(((0.17, 0.11, '#4a78b0'), (0.14, 0.075, '#7ab4e0'), (0.11, 0.045, '#eaf4fc'))):
        f.mantle(c, r=R, drop=D, points=9 + 2 * i, jag=0.03, trim='silver', y=0.006 * i)
    J = f.J
    c, r = add(J['head'], (0, 0.02, 0.005)), 0.074
    f.r, f.hb = r, 'head'
    P = f.P = lambda x, y, z: add(c, (x * r, y * r, z * r))
    h = f.fig.skin('head', paint('#b8e0f4', 'gem', rough=0.1, edge=0.7, emit=0.06), voxel=0.0036, relax=2, detail=1.6)
    h.add(ball(P(0, 0.0, 0.1), r, sq=(0.8, 1.05, 0.9)), 'head')
    h.add(tube([P(0, 0.3, 0.0), P(0, 1.0, -0.5), P(0, 1.55, -1.25)], [r * 0.85, r * 0.68, r * 0.25], seg=14), 'head')
    h.add(tube([P(0, -0.5, 0.4), P(0, -1.0, 0.65), P(0, -1.35, 0.72)], [r * 0.5, r * 0.3, r * 0.06], seg=10), 'head')
    for q in (-1, 1):
        h.add(tube([P(q * 0.15, 0.22, 0.98), P(q * 0.5, 0.32, 0.78), P(q * 0.78, 0.48, 0.3)], [r * 0.07, r * 0.1, r * 0.05], seg=8), 'head')
    f.fig.add(kit.join([tube([P(q * 0.16, 0.02, 1.0), P(q * 0.4, 0.09, 0.88), P(q * 0.62, 0.2, 0.62)], [r * 0.03, r * 0.1, r * 0.02], seg=7) for q in (-1, 1)], 'eyes'), paint('#5af4ff', 'glow', emit=3.2), 'head', detail=0.6)
    f.fig.add(ring(P(0, 0.5, -0.1), r * 0.95, r * 0.08, rot=(-0.5, 0, 0), sq=1.15, seg=34, flat=1.8), silver, 'head', detail=0.7)
    f.fig.add(kit.join([crystal(P(math.sin(a) * 0.8, 0.62 + 0.25 * (1 - math.cos(a)), math.cos(a) * 0.85 - 0.25), kit.norm((math.sin(a) * 0.5, 1, -0.55)), r * (2.3 - 0.45 * abs(a)), r * 0.19, 6) for a in (-2.1, -1.4, -0.7, 0, 0.7, 1.4, 2.1)], 'crown'), ice, 'head', detail=1.4)
    o = add(lerp(J['handL'], J['handR'], 0.5), (0, 0.075, 0.09))
    f.fig.add(ball(o, 0.05, sub=4), paint('#4af0ff', 'glow', emit=2.4), 'torso', detail=1.0)
    f.fig.ghost(ball(o, 0.072, sub=4), '#4ac8f0', 'torso', top='#e8ffff', alpha=0.3, glow=0.6)
    f.fig.add(kit.join([kit.transform(ring((0, 0, 0), 0.088, 0.0045, seg=34, rseg=6), rot=t, at=o) for t in ((0.5, 0, 0.3), (-0.8, 0, 0.5))] + [crystal(add(o, (math.sin(a) * 0.1, 0.02 * math.sin(a * 3), math.cos(a) * 0.1)), (math.sin(a), 0.2, math.cos(a)), 0.035, 0.008, 5) for a in [i / 7 * 6.283 for i in range(7)]], 'arcs'), ice, 'torso', detail=0.9)
    wisps(f, 9, 0.17, 0.3, 0.05, '#6ab0dc', '#f4feff', alpha=0.32, glow=0.25, r=0.024)
    f.done()


@recipe('blazecrown_warlord')
def blazecrown_warlord():
    f = Folk('blazecrown_warlord', 1.14, 0.45, '#5a1a10', pose='guard', broad=1.6, stance=0.05, tall=1.44, tris=12000, boss=True, flare='#ff7a14', skin_kw=dict(rough=0.4), armR=(-0.35, 0.6), foreR=(-1.0, 0.35), motion=dict(heavy=0.7, cadence=1.0, attack='great'), **neck_up(1.14))
    f.hands('fist', 'fist', r=1.3, neck=1.5)
    f.trousers('#1c1612', 'mail', w=1.15)
    m, trim, fire = paint('#5a431e', 'metal', rough=0.42, edge=0.95, vary=0.2, wash=1.0), paint('#c8943a', 'metal', rough=0.3, edge=0.8), paint('#ff6a14', 'glow', emit=2.4)
    f.plate(m, trim, w=1.1, shoulders=0.12, spikes=4, lames=4)
    J, sw = f.J, f.sw
    ch = J['chest']
    cr = []
    for q in (-1, 1):
        for pts in (((0.0, 0.06), (0.035, 0.025), (0.03, -0.03), (0.055, -0.07)), ((0.035, 0.025), (0.08, 0.035), (0.11, 0.01)), ((0.0, -0.02), (0.02, -0.06), (0.0, -0.1))):
            cr.append(tube([(q * x, ch[1] + y, ch[2] + sw * 1.045 - 1.7 * x * x + min(0, y) * 0.12) for x, y in pts], [0.001] + [0.0085] * (len(pts) - 2) + [0.001], seg=7))
    f.fig.add(kit.join(cr, 'seams'), fire, 'torso', detail=0.9)
    f.loincloth('#5a120c', 'cloth', long=0.27, tatter=0.8, belt='#1c1410')
    f.belt('#1c1410', 'gold', h=1.6, skull=True)
    f.head(r=0.09, age=1.0, jaw=1.4, chin=1.3, nose=0.4, nose_w=1.6, brow=2.0, cheek=1.3, ears='point', ear=0.7, eyes='#ffd83a', eye_glow=3.6, eye_r=1.15)
    grin(f, '#f0d8a0', 0.48, 9)
    P, r = f.P, f.r
    jet = paint('#17131a', 'gem', rough=0.08, edge=0.85)
    f.fig.add(ring(P(0, 0.5, -0.06), r * 1.07, r * 0.15, sq=1.04, seg=36, flat=1.7), trim, 'head', detail=0.7)
    f.fig.add(kit.join([tube([P(q * x, y, z), P(q * (x + 0.4 * s), y + 0.55 * s, z - 0.1), P(q * (x + 0.55 * s), y + 1.2 * s, z - 0.35 * s), P(q * (x + 0.25 * s), y + 1.9 * s, z - 0.3 * s)], [r * 0.25 * s ** 0.5, r * 0.22 * s ** 0.5, r * 0.13, 0.001], seg=9, samples=5) for q in (-1, 1) for x, y, z, s in ((0.7, 0.55, 0.25, 1.25), (0.95, 0.35, -0.25, 1.0), (0.3, 0.7, 0.55, 0.7))], 'horncrown'), jet, 'head', detail=1.6)
    lick = lambda a, L, w, x: tube([P(*a), P(a[0] + x * 0.4, a[1] + L * 0.35, a[2] - 0.1), P(a[0] - x * 0.3, a[1] + L * 0.7, a[2] - 0.25), P(a[0] + x * 0.4, a[1] + L, a[2] - 0.3)], [r * w * 0.7, r * w, r * w * 0.6, 0.001], seg=8, samples=4)
    f.fig.add(kit.join([lick((x, 0.75, -0.15 - 0.2 * abs(x)), 1.9 - 0.55 * abs(x), 0.27, 0.5 * (-1) ** i) for i, x in enumerate((-0.6, -0.2, 0.2, 0.6))], 'fire'), fire, 'head', detail=1.0)
    f.fig.add(kit.join([lick((x, 0.75, 0.0 - 0.2 * abs(x)), 1.15, 0.2, 0.4 * (-1) ** i) for i, x in enumerate((-0.35, 0.05, 0.4))], 'fire'), paint('#ffd84a', 'glow', emit=2.6), 'head', detail=0.6)
    # wings whose skin is flame
    ember = paint('#e8481a', 'glow', emit=1.0, vary=0.3)
    wings(f, ember, '#2a1a14', 1.05, 'raised', tatter=0.42, scallop=0.36, thick=0.024, veins=paint('#ffd84a', 'glow', emit=2.0))
    edge = [tube([(q * 0.03, 0.13 + 0.1 * i, 0), (q * 0.075, 0.17 + 0.1 * i, 0.004), (q * 0.055, 0.22 + 0.1 * i, 0), (q * 0.085, 0.275 + 0.1 * i, 0)], [0.006, 0.0165, 0.011, 0.0008], seg=8) for q in (-1, 1) for i in range(6)]
    s = weapons.sword(0.9, 0.1, thick=0.022, guard='flared', guard_w=0.25, pommel='wheel', grip=0.18, metal=paint('#ff6a14', 'glow', emit=0.8, vary=0.3), fit=trim)
    f.hold('R', list(s) + [(kit.join(edge, 'blaze'), fire, 1.3)], (0.35, 0, -0.1))
    f.done()


@recipe('pallsmoke_plaguelord')
def pallsmoke_plaguelord():
    f = floating('pallsmoke_plaguelord', 1.12, '#0e0d12', pose='staff', broad=1.3, tall=1.46, base=0.42, tris=12000, boss=True, flare='#a8ff8a', cape=(1.06, -0.12), hunch=0.06, motion=dict(cadence=0.95, attack='great', heavy=0.4, hover=0.05), headZ=0.03)
    black, bone = paint('#121118', 'cloth', wash=0.9, edge=0.55), paint('#b8b494', 'bone', wash=1.0, edge=0.6)
    f.robe(black, under='#08080c', open_front=0.35, tatter=1.0, hem=0.17, flare=1.05, folds=12, weights=f.w, cuff=0.1, hang=0.27, width=1.05)
    f.cape('#0e0d12', long=0.95, tatter=1.0, w=1.35, clasp=None)
    f.mantle('#17161e', r=0.17, drop=0.12, points=13, jag=0.08)
    f.mantle('#0e0d12', r=0.13, drop=0.07, points=11, jag=0.05, y=0.012)
    for s in 'LR':
        hu.bone_hand(f.fig, f.J, s, bone, 0.036)
        f.fig.add(limb(lerp(f.J['elbow' + s], f.J['hand' + s], 0.5), f.J['hand' + s], 0.015, 0.013), bone, 'fore' + s, detail=0.3)
    f.fig.add(limb(add(f.J['neck'], (0, -0.05, 0)), add(f.J['head'], (0, -0.02, -0.005)), 0.022, 0.02), bone, 'torso', detail=0.3)
    skull_face(f, bone, '#8aff6a', 0.082, 0.34)
    f.horns([(0.6, 0.65, 0.0), (1.2, 0.95, -0.1), (1.75, 0.75, 0.1), (2.1, 1.15, 0.45), (2.0, 1.75, 0.6)], '#1c1a18', 0.32, ridges=9)
    f.hood(black, peak=0.5, open_=1.15, tatter=0.8, size=1.18)
    P, r = f.P, f.r
    for i in range(9):  # the sickness that wreathes the face
        a = i / 9 * 6.283
        p = P(math.sin(a) * 1.3, 0.1 + 1.0 * math.cos(a), 0.55)
        f.fig.ghost(tube([p, add(p, (math.sin(a) * 0.05, 0.04, 0.03)), add(p, (math.sin(a) * 0.07 + 0.02, 0.1, 0.0)), add(p, (math.sin(a) * 0.05, 0.16, -0.03))], [0.008, 0.021, 0.014, 0.001], seg=8, samples=4), '#1f4a1a', 'head', top='#b8ffa0', alpha=0.32, glow=0.35)
    wisps(f, 11, 0.2, 0.32, 0.05, '#16301a', '#a8ff8a', alpha=0.35, glow=0.25, r=0.028)
    wisps(f, 6, 0.24, 0.66, 0.42, '#16301a', '#a8ff8a', bone='hips', alpha=0.24, glow=0.25, r=0.02, seed=8)
    L = 1.2
    y = L * (1 - f.grip_at(L))
    rust = paint('#7a4a2c', 'metal', rough=0.6, edge=0.85, vary=0.28)
    fn = lambda u, v: (-0.02 - 0.46 * math.sin(v * 1.75) + 0.0, y - 0.01 + 0.09 * math.sin(v * 2.4) - 0.22 * v * v + (0.5 - u) * 0.1 * (1 - v) ** 0.6 * (1 + 0.22 * (int(v * 12) % 2) * (u > 0.7)), 0.0)
    parts = hafted.polearm(lambda y, fit: [], L, 0.0145, '#1c1a1e', kind='wood', fit=rust, collars=(0.3, 0.92), grip_at=f.grip_at(L), wrap='#2c3a24')
    parts += [(sheet(fn, 7, 34, 0.012), rust, 1.7), (tube([fn(0.1, i / 14) for i in range(14)], [0.0125 * (1 - i / 15) for i in range(14)], seg=7, samples=2), paint('#3a2a24', 'metal', rough=0.5), 0.6), (kit.join([spike(fn(0.0, t), (-0.3 * t, 1, 0), 0.055, 0.011, 5) for t in (0.12, 0.3, 0.48, 0.66)] + [spike((0.0, y + 0.02, 0), (0.3, 1, 0), 0.11, 0.017, 6), spike((0.01, y - 0.02, 0), (1, 0.15, 0), 0.09, 0.015, 6)], 'barbs'), rust, 0.7), (tube([fn(0.95, i / 12 * 0.95) for i in range(13)], 0.0035, seg=5, samples=1), paint('#a8ff8a', 'glow', emit=1.2), 0.5)]
    f.staff(parts)
    f.done()


# ---------------------------------------------------------------- outcasts of the scrapyard


@recipe('sporeback_shambler')
def sporeback_shambler():
    f = Folk('sporeback_shambler', 0.86, 0.38, '#d8cba8', pose='hang', broad=1.4, legs=0.85, hunch=0.13, stance=0.04, headY=0.69, neckY=0.68, tall=1.0, tris=8300, flare='#e8a0ff', skin_kw=dict(rough=0.2, wash=0.95), armR=(-0.65, 0.5), foreR=(-1.2, 0.1), motion=dict(attack='slam', heavy=0.4, cadence=1.2))
    J, k, rnd = f.J, f.k, f.rnd
    violet, orange, gill, spot = paint('#6a2a8a', 'skin', rough=0.22), paint('#d8701c', 'skin', rough=0.22), paint('#e8d8b8', 'skin', rough=0.4), paint('#f4e8d0', 'skin', rough=0.3)
    caps = {'v': [], 'o': [], 'g': [], 's': []}

    def mushroom(p, n, r, key):
        d = kit.norm(add(n, (0, 0.55, 0)))
        e = add(p, mul(d, r * 1.15))
        o = lathe([(0, 0.62), (0.45, 0.52), (0.82, 0.24), (1.0, -0.12), (0.93, -0.2), (0.7, -0.08), (0.2, 0.0), (0, 0.0)], seg=20)
        kit.transform(o, scale=r)
        caps[key].append(kit.aim(o, d, e))
        caps['g'].append(limb(add(p, mul(n, -0.01)), e, r * 0.32, r * 0.24, seg=9))
        for i in range(5):
            a = i * 2.4
            q = kit.aim(ball((math.sin(a) * r * 0.55, r * 0.42, math.cos(a) * r * 0.55), r * 0.13, sq=(1, 0.4, 1), sub=1), d, e)
            caps['s'].append(q)

    def grow(o, tree):
        kit.noise_displace(o, 0.012, 0.045, seed=3)
        lines = []
        for p, n in surface.spread(o, 0.07, rnd):
            lines.append([surface.nearest(tree, add(p, (0.012 * math.sin(i * 2), -0.022 * i, 0.012 * math.cos(i * 1.7))))[0] for i in range(4)])
        f.fig.add(kit.join([tube(l, [0.001, 0.0055, 0.0045, 0.001], seg=5, samples=2) for l in lines], 'threads'), spot, 'root', detail=0)
        for i, (p, n) in enumerate(surface.spread(o, 0.072 * k, rnd, lambda p, n: n[2] < -0.1 and p[1] > J['hip'][1] and abs(p[0]) < f.sw * 1.3)):
            mushroom(p, n, rnd.choice((0.032, 0.045, 0.062, 0.075)) * k, 'v' if i % 5 < 3 else 'o')
        for key, m, d in (('v', violet, 1.6), ('o', orange, 1.0), ('g', gill, 0.7), ('s', spot, 0)):
            if caps[key]:
                f.fig.add(kit.join(caps[key], 'caps'), m, 'torso', detail=d)
    f.body(arm=1.2, leg=1.25, belly=1.25, gut=0.55, muscle=0.3, neck=2.0, hands=('fist', 'open'), feet='web', dress=grow)
    f.head(r=0.085, age=0.9, jaw=1.2, chin=0.6, nose=0.1, nose_w=1.0, brow=1.4, cheek=1.2, ears=None, mouth=1.0, eyes='#ff9a3a', eye_glow=2.4, eye_r=0.9)
    P, r = f.P, f.r
    f.fig.add(ball(P(0, -0.55, 0.85), r * 0.3, sq=(1.3, 0.8, 0.5)), paint('#3a2030', 'skin'), 'head', detail=0.3)
    cap = lathe([(0, 1.5), (0.6, 1.4), (1.25, 0.95), (1.65, 0.35), (1.55, 0.25), (0.9, 0.45), (0, 0.5)], seg=30)
    kit.transform(cap, scale=r, at=P(0, 0.05, -0.12), rot=(-0.12, 0, 0.1))
    f.fig.add(cap, violet, 'head', detail=1.2)
    f.fig.add(kit.join([ball(P(math.sin(a) * R, y, math.cos(a) * R - 0.12), r * s, sq=(1, 0.45, 1), sub=2) for a, R, y, s in ((0.3, 0.75, 1.4, 0.2), (1.6, 0.9, 1.3, 0.15), (2.9, 0.7, 1.4, 0.2), (4.2, 1.0, 1.2, 0.17), (5.3, 0.95, 1.25, 0.13), (0.9, 1.35, 0.85, 0.14), (5.9, 1.35, 0.85, 0.17))], 'spots'), orange, 'head', detail=0.6)
    rust = paint('#7a4a2c', 'metal', rough=0.65, edge=0.8, vary=0.28)
    gear = [limb((0, -0.12, 0), (0, 0.2, 0), 0.0135, 0.0125, seg=10), kit.transform(ring((0, 0, 0), 0.055, 0.015, seg=26, flat=1.3), rot=(HALF, 0, 0), at=(0, 0.25, 0))] + [box((math.sin(a) * 0.073, 0.25 + math.cos(a) * 0.073, 0), (0.024, 0.024, 0.024), rot=(0, 0, -a), bevel=0.003) for a in [i / 9 * 6.283 for i in range(9)]] + [limb((0, 0.2, 0), (0, 0.3, 0), 0.008, 0.008, seg=6), limb((-0.05, 0.25, 0), (0.05, 0.25, 0), 0.008, 0.008, seg=6)]
    f.hold('R', [(kit.join(gear, 'scrap'), rust, 1.4)], (0.3, 0, 0))
    f.done()


@recipe('ventneck_wurm')
def ventneck_wurm():
    b = Beast('ventneck_wurm', '#7a742c', k=1.38, height=0.82, base=0.45, tris=8300, kind='scale', claw='#1c1810', hip=(0.125, -0.12), withers=(0.17, 0.09), chest=0.1, loin=0.096, rump=0.088, wide=1.08, deep=0.95, x=0.085, sprawl=0.075, fore='lizard', hind='lizard', leg=0.035, shin=0.028, ankle=0.023, feet='claw', foot=0.026, flare='#a8ff3a', hide_kw=dict(rough=0.35), motion=dict(cadence=1.6, heavy=0.4))
    k, fig = b.k, b.fig
    ochre, dark, belly = paint('#b08a2e', 'scale', rough=0.35, edge=0.6), paint('#3a3818', 'scale', rough=0.35, edge=0.6), paint('#c8b478', 'scale', wash=0.85)
    b.body(neck=((0.26, 0.15, 0.085), (0.37, 0.14, 0.074), (0.45, 0.17, 0.064)), tail=((0.12, -0.2, 0.084), (0.085, -0.28, 0.076), (0.07, -0.24, 0.064), (0.06, -0.1, 0.05), (0.045, 0.03, 0.034), (0.03, 0.12, 0.006)), tail_x=(0, 0.05, 0.19, 0.27, 0.285, 0.23), dress=[b.scales([b.hide, ochre, dark], 0.022, pattern=lambda p, n: 2 if math.sin(p[2] * 24 + p[1] * 16) > 0.6 else 1 if n[2] > 0.35 or n[1] < -0.2 else 0, lift=0.16), b.crest(dark, 0.12, -0.18, 9, long=0.045, r=0.015, back=0.7)])
    seg = b.tail_run(lambda p, d, r, t: kit.aim(ring((0, 0, 0), r * 1.0, r * 0.14, seg=20, rseg=6), d, p), 13, 0.02, 0.9)
    fig.add(seg, ochre, weights=b.near, detail=1.0)
    neck = [b.S(0, 0.2, 0.135), b.S(0, 0.26, 0.152), b.S(0, 0.32, 0.147), b.S(0, 0.375, 0.142), b.S(0, 0.42, 0.155)]
    hot, char = paint('#ff7a1e', 'glow', emit=2.4), paint('#1a1410', 'stone', rough=0.7, edge=0.7)
    for i, p in enumerate(neck):  # segments of the throat, and the vents between them
        R = (0.1 - 0.008 * i) * k
        fig.add(kit.join([tube([add(p, (math.sin(a) * R * 0.98, -0.006, math.cos(a) * R * 0.9)) for a in [(j / 8 - 0.5) * 2.2 for j in range(9)]], [0.004] + [0.014 * k] * 7 + [0.004], seg=8, samples=2)], 'throat'), belly, weights=b.near, detail=0.7)
        if i < 4:
            q = lerp(p, neck[i + 1], 0.5)
            for s in (-1, 1):
                v = add(q, (s * R * 0.83, 0, R * 0.12))
                fig.add(kit.transform(ring((0, 0, 0), 0.017 * k, 0.0075 * k, seg=14), rot=(0, 0, HALF), at=v), char, weights=b.near, detail=0.4)
                fig.add(ball(v, 0.0145 * k, sq=(0.7, 1, 1), sub=2), hot, weights=b.near, detail=0.3)
    b.head(0.062, 0.12, long=1.6, wide=0.8, tip=0.54, deep=0.7, drop=0.1, ear=None, skull=(0.95, 0.75, 1.15), eye='#ffc83a', glow=2.6, slit=True, eye_r=0.15, nose=None, teeth=8, fang=0.5, gape=0.6, brow=1.7, horn='nub', horn_mat='#5a5024', thick=0.32)
    P, r = b.P, b.r
    venom = paint('#a8ff2a', 'glow', emit=1.7)
    fig.add(kit.join([tube([P(x, -0.55, z), P(x, -0.75 - L * 0.5, z + 0.03), P(x, -0.8 - L, z)], [r * 0.045, r * 0.035, r * 0.085], seg=7) for x, z, L in ((0.4, 1.85, 0.55), (-0.32, 1.95, 0.85), (0.5, 1.2, 0.4))], 'venom'), venom, 'jaw', detail=0.7)
    fig.add(kit.join([tube([P(0.35, 0.8, 0.5), P(0.62, 0.45, 0.95), P(0.6, 0.0, 1.3)], [r * 0.01, r * 0.06, r * 0.01], seg=6), tube([P(0.55, 0.75, 0.35), P(0.78, 0.3, 0.7)], [r * 0.01, r * 0.05], seg=6)], 'scars'), paint('#e0c8a0', 'skin'), 'head', detail=0)
    b.done()


@recipe('barbel_mudwalker')
def barbel_mudwalker():
    b = Beast('barbel_mudwalker', '#59603f', k=1.38, height=0.5, base=0.45, tris=8300, kind='skin', claw='#d8c898', hip=(0.105, -0.13), withers=(0.14, 0.06), chest=0.108, loin=0.1, rump=0.075, wide=1.45, deep=0.78, x=0.115, sprawl=0.07, fore='lizard', hind='lizard', leg=0.045, shin=0.034, ankle=0.028, feet='web', foot=0.034, toe=1.1, flare='#d8e07a', hide_kw=dict(rough=0.1, wash=0.95, vary=0.18), motion=dict(cadence=1.4, heavy=0.4))
    k, fig = b.k, b.fig
    dark, slate = paint('#2f3626', 'skin', rough=0.1), paint('#6a7478', 'skin', rough=0.1)
    b.body(neck=((0.15, 0.13, 0.1), (0.155, 0.175, 0.095)), tail=((0.115, -0.2, 0.06), (0.11, -0.29, 0.038), (0.12, -0.37, 0.022)), dress=[b.warts(dark, 0.024, 0.055, sq=0.12), b.warts(slate, 0.015, 0.05, lambda p, n: n[1] > 0, sq=0.13)])
    h = fig.skin('head', b.hide, voxel=0.0055, relax=3, detail=2.2, weight_passes=0)
    c = add(b.at, b.S(0, 0.01, 0.05))
    r = 0.1 * k
    P = b.P = lambda x, y, z: add(c, (x * r, y * r, z * r))
    h.add(ball(P(0, 0.1, 0.0), r, sq=(1.35, 0.66, 1.15)), 'head')
    h.add(ball(P(0, 0.0, 0.55), r * 0.85, sq=(1.45, 0.5, 0.75)), 'head')
    yellow, black = paint('#f0d83a', 'glow', emit=1.5), paint('#0a0806', 'gem', rough=0.05)
    for q in (-1, 1):
        h.add(ball(P(q * 0.75, 0.58, 0.3), r * 0.33), 'head')
        fig.add(ball(P(q * 0.84, 0.66, 0.42), r * 0.27, sub=3), yellow, 'head', detail=1.0)
        fig.add(ball(P(q * 0.93, 0.7, 0.6), r * 0.13, sub=2), black, 'head', detail=0.5)
    jaw = kit.fuse([ball(P(0, -0.52, 0.42), r * 0.95, sq=(1.3, 0.34, 0.95)), ball(P(0, -0.42, -0.1), r * 0.85, sq=(1.3, 0.4, 0.9))], 0.0055, 3)
    fig.add(jaw, paint('#b0a878', 'skin', rough=0.12), 'jaw', detail=1.5)
    fig.add(ball(P(0, -0.24, 0.45), r * 0.9, sq=(1.25, 0.26, 0.85)), paint('#5a1f24', 'skin', rough=0.12), 'head', detail=0.5)
    lip = lambda y, R: [P(math.sin(a) * 1.22 * R, y, 0.42 + math.cos(a) * 0.82 * R) for a in [(i / 14 - 0.5) * 3.3 for i in range(15)]]
    fig.add(tube(lip(-0.08, 1.0), r * 0.09, seg=8, samples=2), b.hide, 'head', detail=0.7)
    fig.add(tube(lip(-0.42, 1.0), r * 0.09, seg=8, samples=2), b.hide, 'jaw', detail=0.7)
    ivory = paint('#e8dcb0', 'bone')
    fig.add(kit.join([spike(p, (0, -1, 0.1), r * (0.26 if i % 2 else 0.17), r * 0.05, 5) for i, p in enumerate(lip(-0.1, 0.98)[1:-1])], 'teeth'), ivory, 'head', detail=0.9)
    fig.add(kit.join([spike(p, (0, 1, 0.1), r * (0.17 if i % 2 else 0.24), r * 0.05, 5) for i, p in enumerate(lip(-0.4, 0.97)[1:-1])], 'teeth'), ivory, 'jaw', detail=0.9)
    fig.add(kit.join([tube([P(q * 1.05, -0.05 - 0.05 * i, 0.85 - 0.2 * i), P(q * (1.6 + 0.2 * i), 0.15 - 0.25 * i, 1.15 - 0.3 * i), P(q * (2.05 + 0.2 * i), -0.35 - 0.2 * i, 1.0 - 0.4 * i), P(q * (2.3 + 0.1 * i), -0.75, 0.9 - 0.5 * i)], [r * 0.1, r * 0.07, r * 0.05, r * 0.008], seg=8, samples=4) for q in (-1, 1) for i in range(2)] + [tube([P(q * 0.4, -0.72, 1.05), P(q * 0.55, -1.0, 1.45), P(q * 0.4, -1.15, 1.75)], [r * 0.07, r * 0.05, r * 0.008], seg=7) for q in (-1, 1)], 'barbels'), dark, 'head', detail=1.0)
    fin = paint('#7a7a4a', 'skin', rough=0.15)
    ray = lambda fn, us: kit.join([tube([fn(u, v) for v in (0, 0.5, 1)], [0.007, 0.005, 0.001], seg=6) for u in us], 'rays')
    back = lambda u, v: b.S(0, 0.2 - 0.06 * u + 0.12 * v * math.sin(0.35 + u * 2.5) * (1 - 0.18 * abs(math.sin(u * 20))), 0.09 - 0.3 * u - 0.05 * v)
    tl = lambda u, v: b.S(0.012 * math.sin(v * 3), 0.12 + (u - 0.5) * (0.04 + 0.24 * v) * (1 - 0.12 * abs(math.sin(u * 14))), -0.34 - 0.15 * v)
    fig.add(sheet(back, 22, 6, 0.006), fin, weights=b.near, detail=0.9)
    fig.add(ray(back, [i / 9 for i in range(10)]), dark, weights=b.near, detail=0.6)
    fig.add(sheet(tl, 14, 7, 0.006), fin, 'tail2', detail=0.8)
    fig.add(ray(tl, [i / 7 for i in range(8)]), dark, 'tail2', detail=0.5)
    b.done()


@recipe('gaugeeye_inspector')
def gaugeeye_inspector():
    f = Folk('gaugeeye_inspector', 0.88, 0.37, '#8a4a22', 'metal', pose='claws', broad=1.4, legs=0.82, tall=1.02, tris=8300, flare='#ffe08a', headY=0.78, neckY=0.73, stance=0.045, armR=(-0.5, 0.65), foreR=(-1.35, 0.2), armL=(-0.25, 0.75), foreL=(-0.95, 0.3), motion=dict(attack='claw', heavy=0.4, cadence=1.4, twitch=0.3))
    fig, J, k, sw, rnd = f.fig, f.J, f.k, f.sw, f.rnd
    rust, dark, brass = paint('#9a5228', 'metal', rough=0.7, edge=0.8, vary=0.3, wash=1.0), paint('#4a2c1c', 'metal', rough=0.7, edge=0.8, vary=0.25), paint('#c0903a', 'metal', rough=0.3, edge=0.8)
    c, h = J['chest'], J['hip']
    R = 0.145 * k
    drum = lathe([(0, 0.2), (0.8, 0.19), (0.98, 0.15), (1.0, -0.16), (0.9, -0.2), (0, -0.2)], c=(0, 0, 0), seg=40)
    kit.transform(drum, scale=(R, k, R), at=add(c, (0, -0.045 * k, 0)))
    kit.noise_displace(drum, 0.004, 0.05, seed=4)
    fig.add(drum, rust, 'torso', detail=1.8)
    y0 = c[1] - 0.045 * k
    fig.add(kit.join([ring((0, y0 + y * k, c[2]), R * 1.01, 0.0095, seg=40, flat=1.9) for y in (0.14, 0.0, -0.15)], 'hoops'), dark, 'torso', detail=0.9)
    fig.add(rivets([(math.sin(a) * R * 1.05, y0 + y * k, c[2] + math.cos(a) * R * 1.05) for y in (0.14, 0.0, -0.15) for a in [i / 16 * 6.283 for i in range(16)]], 0.0062), brass, 'torso', detail=0.4)
    face, glow, ink = paint('#e8dcb8', 'paint'), paint('#ffd86a', 'glow', emit=2.2), paint('#1a120c', 'paint')

    def dial(p, r, bone, needle=0.6, lit=False):
        z = lambda o, dz=0.0: kit.transform(o, rot=(HALF, 0, 0), at=add(p, (0, 0, dz)))
        fig.add(z(lathe([(r * 0.85, 0.008), (r, 0.02), (r * 1.12, 0.008), (r * 1.12, -0.03), (0, -0.03)], seg=28)), brass, bone, detail=0.8)
        fig.add(z(lathe([(0, 0.006), (r * 0.9, 0.006), (r * 0.9, -0.01), (0, -0.01)], seg=26)), glow if lit else face, bone, detail=0.5)
        fig.add(kit.join([limb(add(p, (0, 0, 0.011)), add(p, (math.sin(needle) * r * 0.7, math.cos(needle) * r * 0.7, 0.011)), r * 0.07, r * 0.02, seg=5)] + [limb(add(p, (math.sin(a) * r * 0.68, math.cos(a) * r * 0.68, 0.009)), add(p, (math.sin(a) * r * 0.82, math.cos(a) * r * 0.82, 0.009)), r * 0.035, r * 0.035, seg=4) for a in (-1.8, -1.2, -0.6, 0, 0.6, 1.2, 1.8)], 'needle'), ink, bone, detail=0.4)
    dial((0.05 * k, y0 + 0.07 * k, c[2] + R * 0.95), 0.032 * k, 'torso', -0.8)
    fig.add(box((-0.045 * k, y0 + 0.065 * k, c[2] + R * 0.97), (0.07 * k, 0.045 * k, 0.02), bevel=0.004), dark, 'torso', detail=0.4)
    fig.add(kit.join([box((-0.045 * k + x * k, y0 + 0.065 * k, c[2] + R * 0.97 + 0.012), (0.008, 0.03 * k, 0.004), bevel=0.001) for x in (-0.02, 0, 0.02)], 'grille'), glow, 'torso', detail=0.3)
    fig.add(kit.join([tube([(0.09 * k, y0 + 0.17 * k, c[2] - R * 0.75), (0.09 * k, y0 + 0.29 * k, c[2] - R * 0.85), (0.115 * k, y0 + 0.32 * k, c[2] - R * 0.9)], 0.02 * k, seg=12), ring((0.118 * k, y0 + 0.325 * k, c[2] - R * 0.91), 0.021 * k, 0.006, rot=(0.3, 0, -0.9), seg=14), tube([(-0.08 * k, y0 + 0.1 * k, c[2] - R * 0.85), (-0.1 * k, y0 + 0.0, c[2] - R * 1.2), (-0.05 * k, y0 - 0.12 * k, c[2] - R * 1.0)], 0.014 * k, seg=9)], 'pipes'), dark, 'torso', detail=1.0)
    fig.add(lathe([(0, 0.03), (0.085 * k, 0.028), (0.1 * k, -0.01), (0.075 * k, -0.045), (0, -0.045)], c=h, seg=26), dark, 'hips', detail=0.7)
    for s, q in (('L', 1), ('R', -1)):
        sh, el, ha, hp, kn, an = (J[n + s] for n in ('shoulder', 'elbow', 'hand', 'hip', 'knee', 'ankle'))
        joint = lambda p, r: kit.aim(lathe([(0, r * 0.8), (r * 0.9, r * 0.75), (r, 0), (r * 0.9, -r * 0.75), (0, -r * 0.8)], seg=16), (1, 0, 0), p)
        fig.add(joint(sh, 0.044 * k), brass, 'arm' + s, detail=0.7)
        fig.add(kit.join([limb(add(sh, (0, 0, z)), add(el, (0, 0, z)), 0.0125 * k, 0.0125 * k, seg=9) for z in (-0.018, 0.018)], 'struts'), rust, 'arm' + s, detail=0.7)
        fig.add(joint(el, 0.032 * k), brass, 'fore' + s, detail=0.6)
        d = kit.norm(kit.sub(ha, el))
        fig.add(kit.join([limb(el, lerp(el, ha, 0.95), 0.021 * k, 0.026 * k, seg=14), kit.aim(ring((0, 0, 0), 0.027 * k, 0.007, seg=16), d, lerp(el, ha, 0.7))], 'fore'), rust, 'fore' + s, detail=0.8)
        fig.add(kit.aim(lathe([(0, 0.02), (0.037 * k, 0.016), (0.037 * k, -0.016), (0, -0.02)], seg=18), d, ha), dark, 'item' + s, detail=0.5)
        for t in (-1, 1):  # crane pincers
            fig.add(tube([add(ha, (t * 0.022 * k, 0, 0)), add(ha, add(mul(d, 0.05 * k), (t * 0.062 * k, 0, 0))), add(ha, add(mul(d, 0.11 * k), (t * 0.055 * k, 0, 0))), add(ha, add(mul(d, 0.155 * k), (t * 0.01 * k, 0, 0)))], [0.0165 * k, 0.018 * k, 0.0145 * k, 0.002], seg=8, sq=0.7), rust, 'item' + s, detail=0.8)
        fig.add(joint(hp, 0.043 * k), brass, 'leg' + s, detail=0.6)
        fig.add(limb(hp, kn, 0.03 * k, 0.034 * k, seg=14), dark, 'leg' + s, detail=0.6)
        fig.add(joint(kn, 0.044 * k), rust, 'shin' + s, detail=0.7)
        fig.add(lathe([(0, 0.13 * k), (0.045 * k, 0.12 * k), (0.066 * k, 0.03 * k), (0.07 * k, 0.0), (0, 0.0)], c=(an[0], 0.045 * k, an[2]), seg=20), rust, 'shin' + s, detail=0.9)
        fig.add(box((an[0], 0.024 * k, an[2] + 0.024 * k), (0.12 * k, 0.045 * k, 0.17 * k), bevel=0.012), dark, 'shin' + s, detail=0.6)
        fig.add(rivets([(an[0] + x * k, 0.049 * k, an[2] + 0.09 * k) for x in (-0.035, 0, 0.035)], 0.007), brass, 'shin' + s, detail=0.3)
    H, r = add(J['head'], (0, -0.005, 0.01)), 0.078 * k
    fig.add(limb(add(J['neck'], (0, -0.045, 0)), H, 0.026 * k, 0.026 * k), dark, 'torso', detail=0.4)
    fig.add(lathe([(0, 1.1 * r), (0.5 * r, 1.0 * r), (0.95 * r, 0.6 * r), (1.05 * r, 0.1 * r), (1.0 * r, -0.65 * r), (0, -0.7 * r)], c=H, seg=30), rust, 'head', detail=1.2)
    fig.add(ring(add(H, (0, r * 0.45, 0)), r * 1.02, r * 0.09, seg=32, flat=1.7), brass, 'head', detail=0.5)
    dial(add(H, (0.042 * k, 0.0, r * 0.95)), 0.034 * k, 'head', 0.7, True)
    dial(add(H, (-0.042 * k, 0.004, r * 0.95)), 0.027 * k, 'head', -0.5, True)
    fig.add(kit.join([box(add(H, (x * k, -0.045 * k, r * 0.95)), (0.006, 0.02 * k, 0.012), bevel=0.001) for x in (-0.024, -0.012, 0, 0.012, 0.024)], 'mouth'), ink, 'head', detail=0.2)
    fig.add(kit.join([limb(add(H, (0, r, 0)), add(H, (0.012, r * 1.9, -0.01)), 0.005, 0.004, seg=6), ball(add(H, (0.012, r * 1.95, -0.01)), 0.014 * k, sub=2)], 'aerial'), brass, 'head', detail=0.4)
    f.done()


@recipe('scrapshell_gnasher')
def scrapshell_gnasher():
    b = Beast('scrapshell_gnasher', '#565c3c', k=1.42, height=0.66, base=0.45, tris=8400, kind='scale', claw='#c8b890', hip=(0.15, -0.14), withers=(0.155, 0.08), chest=0.1, loin=0.11, rump=0.092, wide=1.25, deep=0.75, x=0.11, sprawl=0.06, fore='lizard', hind='lizard', leg=0.045, shin=0.034, ankle=0.026, feet='claw', foot=0.03, flare='#ffb060', hide_kw=dict(rough=0.4), motion=dict(cadence=1.3, heavy=0.6))
    k, fig, rnd = b.k, b.fig, b.rnd
    dark = paint('#34381f', 'scale', rough=0.4, edge=0.6)
    b.body(neck=((0.165, 0.16, 0.08), (0.175, 0.215, 0.066)), tail=((0.14, -0.21, 0.058), (0.09, -0.29, 0.045), (0.055, -0.29, 0.034), (0.042, -0.17, 0.024), (0.034, -0.04, 0.005)), tail_x=(0, 0.04, 0.15, 0.25, 0.28), dress=[b.scales([b.hide, dark], 0.021, lift=0.14, long=1.0)])
    fig.add(b.tail_run(lambda p, d, r, t: spike(add(p, (0, r * 0.75, 0)), add((0, 1, 0), mul(d, 0.7)), 0.042 * k * (1.2 - 0.7 * t), 0.014 * k, 4), 11, 0.05, 0.92), dark, weights=b.near, detail=0.8)
    rust, iron, brass = paint('#8a4a24', 'metal', rough=0.7, edge=0.8, vary=0.3, wash=1.0), paint('#5a5650', 'metal', rough=0.55, edge=0.85, vary=0.2), paint('#b08a3c', 'metal', rough=0.4, edge=0.8)
    S, tree = shell(fig, iron, c=b.S(0, 0.16, -0.025), size=tuple(x * k for x in (0.17, 0.155, 0.195)), rim=rust, noise=0.004)
    plates = [[], []]
    studs = []
    for i in range(38):  # bent sheets of scrap lapped over each other
        a, t = i * 2.39996, 0.1 + 0.8 * ((i * 0.618) % 1)
        p, n = surface.nearest(tree, S(a, t))
        s = kit.norm(kit.F(kit.V(n).cross(kit.V((math.sin(i), 0.3, math.cos(i))))))
        d = kit.F(kit.V(s).cross(kit.V(n)))
        w, h = rnd.uniform(0.045, 0.075), rnd.uniform(0.04, 0.065)
        fn = lambda u, v, p=p, n=n, s=s, d=d, w=w, h=h, i=i: add(p, add(add(mul(s, (u - 0.5) * 2 * w), mul(d, (v - 0.5) * 2 * h)), mul(n, 0.016 + 0.004 * (i % 3) - 2.6 * ((u - 0.5) ** 2 * w * w * 4 + (v - 0.5) ** 2 * h * h * 4) + (0.02 if (i % 4 == 0 and u > 0.75 and v > 0.75) else 0))))
        plates[i % 2].append(sheet(fn, 5, 5, 0.0075))
        studs += [add(fn(u, v), mul(n, 0.004)) for u in (0.12, 0.88) for v in (0.12, 0.88)]
    fig.add(kit.join(plates[0], 'scrap'), rust, 'torso', detail=1.7)
    fig.add(kit.join(plates[1], 'scrap'), iron, 'torso', detail=1.6)
    fig.add(rivets(studs, 0.0062), brass, 'torso', detail=0)
    gears = []
    for a, t, R in ((0.7, 0.45, 0.062), (-1.0, 0.55, 0.05), (2.6, 0.4, 0.056), (-2.4, 0.62, 0.042), (0.0, 0.78, 0.036)):
        p, n = surface.nearest(tree, S(a, t))
        o = kit.join([ring((0, 0, 0), R, R * 0.22, seg=24, flat=1.2)] + [box((math.sin(x) * R * 1.28, 0, math.cos(x) * R * 1.28), (R * 0.32, R * 0.4, R * 0.32), rot=(0, x, 0), bevel=0.002) for x in [i / 10 * 6.283 for i in range(10)]] + [limb((math.sin(x) * R, 0, math.cos(x) * R), (-math.sin(x) * R, 0, -math.cos(x) * R), R * 0.12, R * 0.12, seg=6) for x in (0, 1.05, 2.1)], 'gear')
        gears.append(kit.aim(o, n, add(p, mul(n, 0.028))))
    fig.add(kit.join(gears, 'gears'), brass, 'torso', detail=1.6)
    pipes = []
    for a, t, L in ((1.9, 0.35, 0.13), (-1.8, 0.4, 0.1), (3.1, 0.3, 0.14)):
        p, n = surface.nearest(tree, S(a, t))
        d = kit.norm(add(n, (0, 0.8, -0.2)))
        e = add(p, mul(d, L * k))
        pipes += [limb(p, e, 0.019, 0.019, seg=12), kit.aim(ring((0, 0, 0), 0.02, 0.0065, seg=14), d, e)]
    fig.add(kit.join(pipes, 'pipes'), rust, 'torso', detail=0.9)
    for s, q in (('L', 1), ('R', -1)):  # crab legs under the rim
        for i, z in enumerate((-0.09, -0.015, 0.06)):
            a, m, e = b.S(q * 0.11, 0.12, z), b.S(q * 0.235, 0.2, z * 1.35), b.S(q * 0.29, 0.008, z * 1.7)
            fig.add(kit.join([limb(a, m, 0.022, 0.019, seg=10), ball(m, 0.022, sub=2), tube([m, lerp(m, e, 0.5), e], [0.018, 0.014, 0.001], seg=9), spike(m, (q * 0.5, 1, 0), 0.035, 0.01, 5)], 'crableg'), dark, 'torso', detail=0.6)
    b.head(0.056, 0.02, (0, 0.0, 0.03), long=2.1, wide=0.8, tip=0.58, deep=0.45, drop=0.1, ear=None, eye='#ffc83a', glow=2.4, slit=True, eye_at=(0.5, 0.55, 0.55), eye_r=0.17, nose=None, teeth=9, fang=0.36, gape=0.5, skull=(1.1, 0.6, 1.0), brow=1.4, tooth='#e8dcb4')
    b.done()


@recipe('mirebristle_sovereign')
def mirebristle_sovereign():
    b = Beast('mirebristle_sovereign', '#a89c90', k=1.55, height=0.94, base=0.45, tris=12000, boss=True, kind='skin', claw='#2a2018', hip=(0.27, -0.14), withers=(0.3, 0.08), chest=0.145, loin=0.14, rump=0.128, wide=1.05, deep=1.0, hump=0.03, sag=0.03, x=0.082, fore='post', hind='dog', leg=0.055, shin=0.038, ankle=0.032, feet='claw', foot=0.03, toe=0.6, flare='#ffb84a', hide_kw=dict(rough=0.35, wash=1.0, vary=0.2), motion=dict(heavy=0.75, cadence=1.2))
    k, fig, rnd = b.k, b.fig, b.rnd
    bristle, mud = paint('#3a2f28', 'fur', edge=0.6), paint('#4a3a26', 'skin', rough=0.15, wash=1.0)
    purple, amber = paint('#8a34d0', 'glow', emit=0.45), paint('#e88a1a', 'glow', emit=0.5)

    def fungi(o, tree):
        caps = [[], []]
        for i, (p, n) in enumerate(surface.spread(o, 0.075, rnd, lambda p, n: n[1] > 0.15 and p[2] < 0.13 * k and p[1] > 0.3 * k and math.sin(p[2] * 20 + p[0] * 25) > -0.2)):
            out = kit.norm((n[0] + rnd.uniform(-0.2, 0.2), 0.05, n[2] + rnd.uniform(-0.2, 0.2) - 0.05))
            s = kit.norm(kit.F(kit.V(out).cross(kit.V((0, 1, 0)))))
            for j in range(3):
                R = (0.062 - 0.013 * j) * rnd.uniform(0.8, 1.2)
                base = add(p, (0, 0.028 * j - 0.005, 0))
                caps[(i + j) % 2].append(sheet(lambda u, v, base=base, R=R, out=out, s=s: add(base, add(mul(out, math.sin(u * math.pi) * R * v * 1.15 - 0.012), add(mul(s, math.cos(u * math.pi) * R * v), (0, 0.02 * (1 - v ** 2) + 0.004 * math.sin(v * 12), 0)))), 10, 5, 0.009))
        fig.add(kit.join(caps[0], 'shelves'), purple, weights=b.near, detail=1.4)
        fig.add(kit.join(caps[1], 'shelves'), amber, weights=b.near, detail=1.4)

    def muck(o, tree):
        fig.add(kit.join([kit.aim(ball((0, 0, 0), rnd.uniform(0.02, 0.055), sq=(1, 0.13, 1.3), sub=2), n, p) for p, n in surface.spread(o, 0.06, rnd, lambda p, n: p[1] < 0.24 * k or rnd.random() < 0.15)], 'mud'), mud, 'root', detail=0)
    b.body(neck=((0.32, 0.185, 0.125), (0.325, 0.235, 0.108)), tail=((0.33, -0.23, 0.022), (0.33, -0.28, 0.014), (0.37, -0.29, 0.01), (0.35, -0.26, 0.008), (0.31, -0.29, 0.004)), dress=[muck, b.fur(bristle, long=0.02, gap=0.024), fungi, b.locks([bristle], lambda p, n: n[1] > 0.35 and p[2] > 0.02 * k and abs(p[0]) < 0.07 * k, long=0.09, gap=0.03, lean=0.6, r=0.009)])
    b.head(0.082, 0.24, (0, -0.01, 0.045), long=1.3, wide=0.74, tip=0.44, deep=0.95, drop=0.28, ear='point', ear_size=1.0, ear_at=(0.7, 0.65, -0.3), eye='#ff8a2a', glow=2.8, eye_r=0.13, eye_at=(0.62, 0.36, 0.68), nose='#7a5a54', nostrils=True, teeth=4, fang=0, gape=0.35, brow=1.7, cheek=1.3)
    P, r = b.P, b.r
    ivory = paint('#d8c07a', 'bone', wash=1.0, edge=0.7)
    fig.add(kit.join([tube([P(q * 0.45, -0.55, 1.15), P(q * 0.95, -0.45, 1.5), P(q * 1.25, 0.15, 1.6), P(q * 1.05, 0.75, 1.35), P(q * 0.8, 0.95, 1.05)], [r * 0.18, r * 0.2, r * 0.16, r * 0.1, 0.001], seg=12, samples=6) for q in (-1, 1)] + [tube([P(q * 0.4, -0.3, 1.35), P(q * 0.75, -0.15, 1.65), P(q * 0.8, 0.3, 1.75)], [r * 0.12, r * 0.11, 0.001], seg=9) for q in (-1, 1)], 'tusks'), ivory, 'head', detail=1.6)
    fig.add(lathe([(0, 0.0), (0.36 * r, 0.0), (0.44 * r, 0.05 * r), (0.42 * r, 0.16 * r), (0.32 * r, 0.12 * r), (0, 0.1 * r)], seg=24), paint('#8a6660', 'skin', rough=0.15), 'head', detail=0.8)
    kit.transform(fig.parts[-1]['obj'], rot=(HALF + 0.24, 0, 0), at=P(0, -0.24, 1.72))
    b.done()


@recipe('hoopwired_cerebrum')
def hoopwired_cerebrum():
    fig, c = orb('hoopwired_cerebrum', y=0.54, r=0.2, height=0.98, base=0.34, flare='#8ad8ff', cadence=1.0)
    rnd = random.Random(12)
    pink = paint('#d89ab8', 'skin', rough=0.16, wash=0.95, edge=0.45, vary=0.14)
    R = 0.175
    b = fig.skin('brain', pink, voxel=0.0058, relax=2, detail=2.6)
    for q in (-1, 1):
        b.add(ball(add(c, (q * R * 0.44, 0.012, 0)), R * 0.84, sq=(0.82, 0.9, 1.22)), 'head')
        b.add(ball(add(c, (q * R * 0.42, -R * 0.5, -R * 0.62)), R * 0.42, sq=(1, 0.75, 1)), 'head')
    b.add(limb(add(c, (0, -R * 0.35, -R * 0.2)), add(c, (0, -R * 1.25, -R * 0.35)), R * 0.27, R * 0.17), 'torso')

    def folds(o):
        tree = surface.bvh(o)
        surface.groove(o, [surface.nearest(tree, add(c, (0, math.sin(a) * R * 1.4, math.cos(a) * R * 1.6)))[0] for a in [i / 16 * 3.7 - 0.3 for i in range(17)]], 0.017, 0.026)
        for p, n in surface.spread(o, 0.036, rnd, lambda p, n: p[1] > c[1] - R * 0.7 and abs(p[0]) > 0.012):
            line, d = [p], surface.along((rnd.uniform(-1, 1), rnd.uniform(-1, 1), rnd.uniform(-1, 1)), n)
            for i in range(7):
                d = kit.norm(add(d, kit.F(kit.V(d).cross(kit.V(n)) * 0.75 * math.sin(i * 1.8 + p[2] * 40))))
                line.append(surface.nearest(tree, add(line[-1], mul(d, 0.0115)))[0])
            surface.groove(o, line, 0.0078, 0.0085)
        lines = [[surface.nearest(tree, add(p, (0.02 * i * math.sin(p[2] * 60), -0.016 * i, 0.02 * i * math.cos(p[0] * 60))))[0] for i in range(4)] for p, n in surface.spread(o, 0.085, rnd)]
        fig.add(kit.join([tube(l, [0.001, 0.0032, 0.0028, 0.001], seg=5, samples=2) for l in lines], 'veins'), paint('#a83a5a', 'skin', rough=0.15), 'head', detail=0)
    b.then(folds)
    brass = paint('#8a6a34', 'metal', rough=0.5, edge=0.85, vary=0.25, wash=1.0)
    volt, arcs = paint('#8ae0ff', 'glow', emit=2.6), []
    for i, (y, RR, tilt) in enumerate(((0.05, 0.27, (0.18, 0, 0.1)), (-0.06, 0.255, (-0.15, 0, -0.12)))):
        bone = 'tail%d' % (i + 1)
        fig.bone(bone, 'hips', c, add(c, (0, 0.1, 0)))
        parts, tips = [ring((0, 0, 0), RR, 0.0135, seg=52, flat=2.3)], []
        for j in range(6):
            a = j / 6 * 6.283 + i * 0.5
            d = (math.sin(a), 0, math.cos(a))
            parts += [limb(mul(d, RR + 0.026), mul(d, RR - 0.035), 0.0145, 0.0085, seg=10), ball(mul(d, RR + 0.03), 0.019, sub=2)]
            tips.append(kit.F(kit.rot_f(tilt) @ kit.V(mul(d, RR - 0.045))))
        fig.add(kit.transform(kit.join(parts, 'hoop'), rot=tilt, at=add(c, (0, y, 0))), brass, bone, detail=1.4)
        for t in tips:
            p = add(add(c, (0, y, 0)), t)
            fig.add(ball(p, 0.0115, sub=2), volt, bone, detail=0.3)
            arcs.append(bolt(p, lerp(p, add(c, (0, y * 0.6, 0)), 0.45), rnd, 0.0045, 4, 0.014))
        for j in range(6):
            if j % 2 == i:
                a, b2 = add(add(c, (0, y, 0)), tips[j]), add(add(c, (0, y, 0)), tips[(j + 1) % 6])
                arcs.append(bolt(a, b2, rnd, 0.0042, 6, 0.022))
    fig.add(kit.join(arcs, 'arcs'), volt, 'head', detail=1.4)
    nerve = paint('#c87a9a', 'skin', rough=0.2)
    for i in range(5):
        a = i / 5 * 6.283
        p = add(c, (math.sin(a) * 0.02, -R * 1.18, -R * 0.35 + math.cos(a) * 0.02))
        bone = 'tail%d' % (i + 3)
        fig.bone(bone, 'torso', p, add(p, (0, -0.12, 0)))
        fig.add(tube([p, add(p, (math.sin(a) * 0.03, -0.06, math.cos(a) * 0.03)), add(p, (math.sin(a + 0.8) * 0.035, -0.12, math.cos(a + 0.8) * 0.035)), add(p, (math.sin(a + 1.6) * 0.05, -0.18 - 0.015 * i, math.cos(a + 1.6) * 0.05))], [0.012, 0.0085, 0.006, 0.001], seg=7), nerve, bone, detail=0.5)
    fig.finish()
