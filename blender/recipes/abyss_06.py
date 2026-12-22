"""json/items_06.json, first part: what drifts in the abyss."""

import math
import random

from families import hafted, humanoid as hu, magic
from families.creepers import scuttler, scuttler_leg
from families.folk import Folk
from families.gear import halo
from families.shapes import crystal, hull, spike
from lib import kit, surface
from lib.kit import add, ball, lathe, lerp, limb, mul, ring, sheet, tube
from lib.mats import paint
from recipes import recipe
from recipes.coiled_04 import neck_up
from recipes.crypt_05 import drift, wisps
from recipes.folk_04 import wings
from recipes.scaled_05 import orb, ringbone

HALF = math.pi / 2


@recipe('withered_starling')
def withered_starling():
    fig, c = orb('withered_starling', y=0.5, r=0.2, height=0.96, base=0.33, flare='#ff4ad0', attack='slam')
    rnd = random.Random(3)
    flesh = paint('#b8a8a0', 'skin', wash=1.0, edge=0.45, rough=0.3, vary=0.2)
    t = fig.skin('star', flesh, voxel=0.0066, relax=3, detail=2.4)
    t.add(ball(c, 0.12, sq=(1.05, 0.95, 0.8)), 'head')
    t.add(ball(add(c, (0.05, -0.04, 0.03)), 0.085), 'head')
    tips, pores, arms = [], [], []
    for i, (a, L, curl) in enumerate(((0.1, 0.36, 0.5), (1.05, 0.27, -0.7), (1.95, 0.33, 0.6), (2.75, 0.22, -0.4), (3.55, 0.31, 0.8), (4.45, 0.26, -0.6), (5.4, 0.35, -0.5))):
        d, s = (math.sin(a), math.cos(a), 0.0), (math.cos(a), -math.sin(a), 0.0)
        z = 0.08 * math.sin(i * 2.4)
        pts = [add(c, add(mul(d, L * v), add(mul(s, curl * L * v * v * 1.15), (0, 0, z * v + 0.06 * v * v)))) for v in (0.12, 0.4, 0.68, 0.9, 1.0)]
        rad = [0.075, 0.056, 0.04, 0.03, 0.033]
        bone = 'tail%d' % (i + 1)
        fig.bone(bone, 'head', pts[0], pts[2])
        for p, q, r0, r1 in zip(pts, pts[1:], rad, rad[1:]):
            t.add(limb(p, q, r0, r1), bone)
        for j in (1, 2):  # swollen knuckles
            t.add(ball(add(pts[j], mul(s, 0.02)), rad[j] * 1.18), bone)
        arms.append((bone, [kit.F(p) for p in kit._spline([kit.V(p) for p in pts], 5)]))
        tips.append((bone, ball(pts[-1], 0.0245, sub=3)))
        pores += [(bone, ball(add(pts[j], add(mul(s, w * rad[j] * 0.5), (0, 0, rad[j] * 0.92))), 0.0085, sub=2)) for j in (1, 2, 3) for w in (-1, 1)]
    hot = paint('#ff3ac0', 'glow', emit=1.8)
    for b, o in tips + pores:
        fig.add(o, hot, b, detail=0.5)
    for (b0, p0), (b1, p1) in zip(arms, arms[1:] + arms[:1]):  # skin stretched between the arms
        n = min(len(p0), len(p1)) - 1
        fig.ghost(sheet(lambda u, v: lerp(lerp(p0[int(v * n * 0.8)], p1[int(v * n * 0.8)], u), c, 0.42 * math.sin(u * math.pi) * v), 10, 10, 0.004), '#2a1030', b0, top='#8a3a7a', alpha=0.6, glow=0.08)

    def dress(o):
        tree = surface.bvh(o)
        lines = [[surface.nearest(tree, add(c, mul((math.sin(a + 0.12 * math.sin(j * 2)), math.cos(a + 0.12 * math.sin(j * 2)), 0.5), 0.04 + 0.03 * j)))[0] for j in range(6)] for a in [i / 11 * 6.283 for i in range(11)]]
        fig.add(surface.veins(o, lines, 0.005, 0.004), paint('#6a2a5a', 'skin'), 'head', detail=0)
    t.then(dress)
    fig.add(tube([add(c, (math.sin(a) * 0.045, math.cos(a) * 0.045, 0.108)) for a in [i / 12 * 6.283 for i in range(13)]], 0.013, seg=8, samples=1), paint('#7a4a5a', 'skin', rough=0.2), 'head', detail=0.5)
    fig.add(ball(add(c, (0, 0, 0.098)), 0.04, sq=(1, 1, 0.4)), paint('#180610', 'skin'), 'head', detail=0.4)
    fig.add(kit.join([spike(add(c, (math.sin(a) * 0.043, math.cos(a) * 0.043, 0.112)), (-math.sin(a), -math.cos(a), 0.3), 0.034, 0.007, 5) for a in [i / 9 * 6.283 for i in range(9)]], 'teeth'), paint('#d8c8a8', 'bone'), 'head', detail=0.6)
    fig.finish()


@recipe('eyeless_thrasher')
def eyeless_thrasher():
    f = Folk('eyeless_thrasher', 0.86, 0.42, '#7a1f38', pose='claws', broad=1.4, hunch=0.13, crouch=0.06, stance=0.06, headY=0.7, neckY=0.69, tall=1.02, tris=8300, flare='#c85aff', upper=0.19, fore=0.2, armR=(-0.35, 0.95), foreR=(-1.25, 0.6), armL=(-0.8, 0.5), foreL=(-0.95, 0.05), skin_kw=dict(rough=0.25), motion=dict(attack='claw', cadence=2.3, twitch=0.5))
    f.claw = '#e0cda8'
    violet, bone, J, k, sw = paint('#4a2a7a', 'skin', rough=0.25, edge=0.5), paint('#e0cda8', 'bone', edge=0.7), f.J, f.k, f.sw

    def dress(o, tree):  # flayed muscle: ridges that follow the limbs
        out = [[], []]
        for i, (p, n) in enumerate(surface.spread(o, 0.026, f.rnd, lambda p, n: p[1] > 0.06)):
            d = surface.along((0.25 * math.sin(p[1] * 30), -1, 0.1), n)
            out[i % 2].append(tube([add(p, mul(d, -0.036)), add(p, mul(n, 0.004)), add(p, mul(d, 0.036))], [0.001, 0.0095, 0.001], seg=6, samples=2))
        f.fig.add(kit.join(out[0], 'muscle'), violet, 'root', detail=0)
        f.fig.add(kit.join(out[1], 'muscle'), f.skin, 'root', detail=0)
        spine = []
        for i in range(8):
            y = J['hip'][1] + 0.02 + i * (J['neck'][1] - J['hip'][1]) / 7
            hit = surface.cast(tree, (0.012 * math.sin(i * 2.2), y, -1), (0, 0, 1))
            if hit:
                spine.append((hit[0], 0.07 + 0.07 * math.sin(i / 7 * math.pi)))
        for i, (p, L) in enumerate(spine):
            f.fig.add(sheet(lambda u, v, p=p, L=L, i=i: add(p, (0.05 * math.sin(i * 1.7 + v * 2) * v, (u - 0.35) * 0.055 * (1 - v) + 0.5 * L * v, 0.01 - L * v)), 5, 8, 0.008), violet, 'torso', detail=0.5)
            f.fig.add(tube([add(p, (0, 0, 0.01)), add(p, (0.02 * math.sin(i * 1.7), 0.25 * L, -0.55 * L)), add(p, (0.05 * math.sin(i * 1.7 + 2), 0.55 * L, -L * 1.1))], [0.011, 0.008, 0.0008], seg=6), bone, 'torso', detail=0.4)
    f.body(arm=1.05, leg=1.05, belly=0.7, muscle=1.3, neck=1.6, hands=('claw', 'claw'), feet='claw', hand=1.35, dress=dress)
    extra = f.fig.skin('extra', f.skin, voxel=0.0052, detail=1.0)  # arms where no arms should be
    for a, b, c in (((0.09, 0.42, -0.02), (0.27, 0.37, 0.08), (0.24, 0.22, 0.2)), ((-0.09, 0.4, -0.04), (-0.24, 0.52, -0.1), (-0.37, 0.4, 0.02)), ((0.06, 0.52, -0.07), (0.2, 0.7, -0.12), (0.33, 0.68, 0.03))):
        a, b, c = (mul(p, k) for p in (a, b, c))
        extra.add(limb(a, b, 0.034, 0.024, bulge=0.007), 'torso')
        extra.add(limb(b, c, 0.024, 0.015), 'torso')
        d = kit.norm(kit.sub(c, b))
        f.fig.add(kit.join([tube([c, add(c, add(mul(d, 0.05), (t * 0.03, 0.012, 0))), add(c, add(mul(d, 0.105), (t * 0.045, -0.03, 0.02)))], [0.0125, 0.0095, 0.0008], seg=6) for t in (-1, 0, 1)], 'talons'), bone, 'torso', detail=0.7)
    f.muzzle(r=0.08, pitch=0.15, at=(0, 0, 0.03), long=1.25, wide=0.95, tip=0.72, deep=0.85, drop=0.05, ear=None, eye='#7a1f38', glow=0, eye_r=0.02, nose=None, nostrils=False, teeth=9, fang=0.55, gape=0.8, brow=0.4, skull=(1.0, 0.85, 1.2), tongue='#c84a7a', tooth='#e8dcc0')
    f.done()


@recipe('deepspawn_colossus')
def deepspawn_colossus():
    f = Folk('deepspawn_colossus', 1.08, 0.45, '#3a2a6e', pose='claws', broad=1.5, hunch=0.05, stance=0.045, tall=1.22, tris=12000, boss=True, flare='#a86aff', upper=0.2, fore=0.2, skin_kw=dict(rough=0.16), motion=dict(attack='claw', heavy=0.65, cadence=1.0), **neck_up(1.08))
    f.claw = '#1c1430'
    shell = paint('#5a3a9a', 'gem', rough=0.15, edge=0.8)
    f.body(arm=1.35, leg=1.25, muscle=1.1, neck=1.7, hands=('claw', 'claw'), feet='claw', hand=1.2)
    J, sw, k = f.J, f.sw, f.k
    for i in range(5):  # overlapping bands of carapace on breast and belly
        y = lerp(J['hip'], J['neck'], 0.12 + 0.17 * i)[1]
        w = sw * (0.84, 0.88, 0.92, 0.88, 0.7)[i]
        f.fig.add(sheet(lambda u, v, y=y, w=w: (math.sin((u - 0.5) * 2.5) * w * 1.03, y + 0.05 * k * (1 - v) - 0.035 * k * math.cos((u - 0.5) * 2.5) + 0.02, J['chest'][2] * 0.7 + math.cos((u - 0.5) * 2.5) * w * 0.9 + 0.016 * v), 20, 6, 0.011), shell, 'torso', detail=0.9)
    for s, q in (('L', 1), ('R', -1)):
        sh = J['shoulder' + s]
        for i in range(3):
            f.fig.add(sheet(lambda u, v, i=i: add(sh, (q * (-0.03 + 0.045 * i + 0.075 * v), 0.065 - 0.03 * i - 0.05 * v * v, (u - 0.5) * 0.17 * (1 - 0.25 * v))), 10, 8, 0.011), shell, 'arm' + s, detail=0.6)
        f.fig.add(kit.join([spike(add(lerp(J['elbow' + s], J['hand' + s], t), (q * 0.03, 0.01, -0.02)), (q, 0.35, -0.7), 0.075, 0.014, 6) for t in (0.1, 0.35, 0.6)], 'spurs'), shell, 'fore' + s, detail=0.4)
    c, r = add(J['head'], (0, 0.02, 0.0)), 0.095
    f.r, f.hb, f.P = r, 'head', lambda x, y, z: add(c, (x * r, y * r, z * r))
    P = f.P
    h = f.fig.skin('head', f.skin, voxel=0.0046, relax=3, detail=1.6)
    h.add(ball(P(0, 0.35, -0.25), r, sq=(0.98, 1.05, 1.3)), 'head')
    h.add(ball(P(0, 0.05, 0.3), r * 0.8), 'head')
    for q in (-1, 1):
        h.add(tube([P(q * 0.2, 0.35, 0.95), P(q * 0.6, 0.42, 0.75), P(q * 0.88, 0.25, 0.3)], [r * 0.14, r * 0.2, r * 0.1], seg=8), 'head')
        h.add(tube([P(q * 0.5, 1.0, 0.1), P(q * 0.45, 1.25, -0.5), P(q * 0.3, 0.95, -1.25)], [r * 0.1, r * 0.17, r * 0.06], seg=8), 'head')
    f.fig.add(kit.join([ball(P(q * x, y, z), r * e, sq=(1.25, 0.75, 0.6), sub=2) for q in (-1, 1) for x, y, z, e in ((0.45, 0.2, 0.93, 0.15), (0.72, 0.42, 0.72, 0.13))], 'eyes'), paint('#ffd24a', 'glow', emit=2.6), 'head', detail=0.5)
    f.fig.bone('jaw', 'head', P(0, -0.25, 0.6), P(0, -1.2, 0.95))
    rnd, light = f.rnd, paint('#8a6ac8', 'skin', rough=0.18)
    for i in range(13):  # the beard that is its mouth
        x = (i - 6) / 6
        L = 2.6 - 1.1 * abs(x) + rnd.uniform(-0.2, 0.3)
        z = 0.95 - 0.5 * x * x
        c2 = 0.45 * (-1) ** i
        pts = [P(x * 0.72, -0.12 - 0.1 * abs(x), z), P(x * 0.95, -0.55, z + 0.28), P(x * 1.05 + c2 * 0.3, -0.35 * L - 0.35, z + 0.32), P(x * 1.15 - c2 * 0.4, -0.75 * L - 0.2, z + 0.3), P(x * 1.1 + c2, -L, z + 0.5), P(x * 1.1 + c2 * 1.5, -L + 0.25, z + 0.62)]
        f.fig.add(tube(pts, [r * 0.24, r * 0.22, r * 0.18, r * 0.13, r * 0.08, r * 0.01], seg=9, samples=4), light if i % 2 else f.skin, 'jaw', detail=1.0)
    f.belt('#2a1c14', 'gold', h=1.3)
    f.loincloth('#2a1c3e', 'cloth', long=0.22, tatter=0.9, belt=None)
    wings(f, '#2a1a4a', '#4a3480', 0.92, 'folded', tatter=0.35, scallop=0.36, thick=0.022)
    f.done()


@recipe('manyeyed_dread')
def manyeyed_dread():
    fig, c = orb('manyeyed_dread', y=0.52, r=0.24, height=1.0, base=0.33, flare='#e8d8ff', attack='claw')
    rnd = random.Random(8)
    for i in range(6):
        a = i / 6 * 6.283
        p = add(c, (math.sin(a) * 0.12, -0.2, math.cos(a) * 0.1))
        fig.bone('tail%d' % (i + 1), 'hips', p, add(p, (0, -0.2, 0)))
    g = fig.ghost_skin('shroud', '#0c0618', voxel=0.0072, relax=3, top='#4a2f78', alpha=(0.6, 0.85), glow=0.05, rough=0.9)
    for p, r, sq, b in (((0, 0.17, 0.05), 0.125, (1, 0.95, 1.05), 'head'), ((0, 0.06, -0.03), 0.165, (1.15, 0.9, 0.95), 'hips'), ((0.02, -0.08, -0.03), 0.165, (1, 1, 0.9), 'hips'), ((0, -0.2, -0.02), 0.13, (1.1, 0.9, 0.95), 'torso')):
        g.add(ball(add(c, p), r, sq=sq), b)
    for q in (-1, 1):
        g.add(tube([add(c, (q * 0.1, 0.09, 0.02)), add(c, (q * 0.21, 0.06, 0.06)), add(c, (q * 0.25, -0.05, 0.13))], [0.07, 0.05, 0.026], seg=10), 'hips')
    for i in range(14):  # folds that hang from the shoulders
        a = i / 14 * 6.283
        g.add(tube([add(c, (math.sin(a) * 0.11, 0.1, math.cos(a) * 0.09 - 0.02)), add(c, (math.sin(a) * 0.185, -0.03, math.cos(a) * 0.155 - 0.02)), add(c, (math.sin(a + 0.15) * 0.17, -0.2, math.cos(a + 0.15) * 0.14 - 0.02))], [0.012, 0.022, 0.016], seg=8), 'hips')
    for i in range(12):  # rags of dark
        a = i / 12 * 6.283
        p = add(c, (math.sin(a) * 0.105, -0.2, math.cos(a) * 0.09))
        L = rnd.uniform(0.14, 0.23)
        g.add(tube([p, add(p, (math.sin(a) * 0.04, -L * 0.5, math.cos(a) * 0.04)), add(p, (math.sin(a + 0.7) * 0.05, -L, math.cos(a + 0.7) * 0.05))], [0.045, 0.028, 0.002], seg=8), 'tail%d' % (i // 2 + 1))
    bone = paint('#c8bcc0', 'bone', wash=0.95, edge=0.6)
    for s, q in (('L', 1), ('R', -1)):
        h = add(c, (q * 0.25, -0.05, 0.13))
        for j in range(4):
            t = (j - 1.5) / 1.5
            L = 0.17 - 0.03 * abs(t)
            fig.add(tube([h, add(h, (q * 0.02 + t * 0.03, 0.02, L * 0.45)), add(h, (t * 0.055, -0.03, L * 0.85)), add(h, (t * 0.05 - q * 0.02, -0.085, L * 0.8))], [0.0125, 0.009, 0.007, 0.0008], seg=7), bone, 'hips', detail=0.7)
    white, eyes = paint('#f4f0ff', 'glow', emit=2.6), []
    for x, y, z, r in ((0.045, 0.2, 0.165, 0.017), (-0.05, 0.185, 0.165, 0.021), (0.0, 0.255, 0.135, 0.012), (0.09, 0.12, 0.14, 0.013), (-0.105, 0.09, 0.13, 0.016), (0.03, 0.06, 0.135, 0.02), (-0.04, -0.03, 0.128, 0.014), (0.1, -0.03, 0.1, 0.018), (-0.12, -0.08, 0.075, 0.012), (0.02, -0.13, 0.115, 0.013), (0.13, 0.08, -0.05, 0.014), (-0.12, 0.05, -0.09, 0.013), (0.02, 0.1, -0.175, 0.016)):
        eyes.append(ball(add(c, (x, y, z)), r, sq=(1.35, 0.7, 0.6), rot=(0, 0, rnd.uniform(-0.5, 0.5)), sub=2))
    fig.add(kit.join(eyes, 'eyes'), white, 'hips', detail=1.0)
    fig.add(ball(add(c, (0, 0.02, -0.02)), 0.075, sq=(1, 1.7, 1), sub=3), paint('#0a0614', 'cloth', edge=0), 'hips', detail=0.5)
    fig.finish()


def floating(name, size, skin, **kw):
    """A robed thing whose hem never touches the floor."""
    kw = {**neck_up(size), **dict(lower='none', lift=0.09, base=0.35, tall=size * 1.28, pose='staff'), **kw}
    m = {**dict(hover=0.04, cadence=1.2), **kw.pop('motion', {})}
    f = Folk(name, size, kw.pop('base'), skin, kw.pop('kind', 'skin'), motion=m, **kw)
    f.w = drift(f, 0.26)
    return f


@recipe('starmask_binder')
def starmask_binder():
    f = floating('starmask_binder', 0.98, '#1a1426', flare='#b86aff', cape=(0.95, -0.1))
    gold, glow = paint('gold', 'metal', rough=0.3), paint('#b85aff', 'glow', emit=2.2)
    f.hands('fist', 'open', r=1.0)
    f.robe('#241f5e', trim='gold', under='#100c26', open_front=0.6, cuff=0.085, hang=0.17, folds=9, tatter=0.6, hem=0.04, weights=f.w, belt='#c89a3a', tabard=None)
    rnd, stars = f.rnd, []
    for i in range(34):  # the night is on its robe
        p = f.robe_fn(rnd.uniform(0.1, 0.9), rnd.uniform(0.3, 0.92))
        stars.append(ball(mul((p[0], p[1] / 1.02, p[2]), 1.02), rnd.uniform(0.003, 0.0065), sub=1))
    f.fig.add(kit.join(stars, 'stars'), paint('#ffe08a', 'glow', emit=1.6), weights=f.w, detail=0.4)
    f.mantle('#1a1648', r=0.135, drop=0.07, points=9, jag=0.055, trim='gold')
    f.cape('#1a1648', long=0.9, tatter=1.0, trim=None, clasp='gold')
    f.r, f.hb, f.P = 0.074, 'head', hu.on_head(f.J, 0.074)
    P, r = f.P, f.r
    f.fig.add(ball(P(0, 0.05, 0), r, sq=(0.92, 1.1, 1.0)), paint('#0c0a14', 'cloth'), 'head', detail=0.5)
    mask = lambda u, v, o=0.0: P(math.sin((u - 0.5) * 2.5) * (1.0 - 0.42 * max(0, v - 0.45) ** 1.2 * 1.6), 0.95 - 2.15 * v, 0.1 + math.cos((u - 0.5) * 2.5) * (0.98 + o) - 0.12 * (2 * v - 1) ** 2)
    f.fig.add(sheet(mask, 20, 20, r * 0.09), paint('#141020', 'gem', rough=0.06, edge=0.8), 'head', detail=1.2)
    cr = [((0.5, 0.18), (0.46, 0.4), (0.54, 0.6), (0.49, 0.85)), ((0.46, 0.4), (0.3, 0.34), (0.16, 0.42)), ((0.54, 0.6), (0.7, 0.52), (0.84, 0.62)), ((0.5, 0.3), (0.66, 0.2), (0.78, 0.24)), ((0.52, 0.72), (0.38, 0.72), (0.3, 0.84))]
    f.fig.add(kit.join([tube([mask(u, v, 0.06) for u, v in pts], [r * 0.012] + [r * 0.045] * (len(pts) - 2) + [r * 0.01], seg=5) for pts in cr], 'cracks'), glow, 'head', detail=0.7)
    f.hood('#241f5e', peak=0.55, open_=1.0, trim='gold', size=1.12)
    L = 0.92
    parts, top, at = magic.shaft(L, 0.0125, '#2a2230', 0.018, 6, f.grip_at(L))
    m = parts[0][1]
    hook = [top, add(top, (0.035, 0.06, 0)), add(top, (0.025, 0.14, 0)), add(top, (-0.045, 0.175, 0.01)), add(top, (-0.095, 0.13, 0.015)), add(top, (-0.075, 0.08, 0.01))]
    parts.append((tube(hook, [0.013, 0.0135, 0.0125, 0.011, 0.008, 0.001], seg=9, samples=5), m, 1.1))
    for i, (y, R) in enumerate(((-0.02, 0.05), (-0.11, 0.042), (-0.2, 0.034))):
        parts.append((kit.transform(ring((0, 0, 0), R, 0.0045, seg=30, rseg=6), rot=(0.35 * (-1) ** i, 0, 0.3), at=add(top, (0, y, 0))), glow, 0.8))
    parts.append((ball(add(top, (-0.03, 0.105, 0.01)), 0.02, sub=3), glow, 0.6))
    f.staff(parts)
    wisps(f, 6, 0.15, 0.22, 0.05, '#2a1a5a', '#b88aff', alpha=0.35)
    f.done()


@recipe('riftshell_crab')
def riftshell_crab():
    k = 0.96
    fig, S, J = scuttler('riftshell_crab', k, height=0.68, body_y=0.22, legs={1: (0.07, 0.14, 0.24, 0.25, 0.12, 0.32), 2: (0.03, 0.05, 0.08, 0.36, 0.14, 0.35), 3: (-0.03, -0.06, -0.09, 0.36, 0.14, 0.35), 4: (-0.08, -0.15, -0.24, 0.28, 0.12, 0.31)}, flare='#ff4ad0', tris=12000, plan='scorpion', motion=dict(heavy=0.65, cadence=1.3))
    fig.boss = True
    shell, violet, bone = paint('#5e1024', 'stone', wash=1.0, edge=0.8, vary=0.14), paint('#351650', 'stone', wash=1.0, edge=0.8, vary=0.14), paint('#e0c8b8', 'bone', edge=0.7)
    glow = paint('#ff4ad8', 'glow', emit=2.4)
    for i in range(1, 5):
        for s in 'LR':
            scuttler_leg(fig, J, i, s, violet if i % 2 else shell, r=0.026, tip=bone, spur=1.5)
    dome = lathe([(0, 0.16), (0.08, 0.15), (0.155, 0.1), (0.2, 0.025), (0.195, -0.02), (0.11, -0.065), (0, -0.08)], seg=48)
    kit.transform(dome, scale=(1.08 * k, k, 0.95 * k), at=S(0, 0.24, -0.01))
    kit.noise_displace(dome, 0.028, 0.09, seed=4)
    tree, rnd = surface.bvh(dome), random.Random(5)
    lines = []
    for i in range(9):  # the seams it came through by
        a = i / 9 * 6.283
        lines.append([surface.nearest(tree, S(math.sin(a + 0.25 * math.sin(j * 2.1 + i)) * 0.045 * (j + 0.4), 0.42 - 0.035 * j, -0.01 + math.cos(a + 0.25 * math.sin(j * 2.1 + i)) * 0.043 * (j + 0.4)))[0] for j in range(6)])
    fig.add(surface.veins(dome, lines, 0.0085, 0.007), glow, 'torso', detail=1.0)
    rocks = []
    for p, n in surface.spread(dome, 0.075, rnd, lambda p, n: n[1] > 0.1):
        L = rnd.uniform(0.035, 0.085)
        o = lathe([(0, L), (L * 0.2, L * 0.65), (L * 0.42, L * 0.15), (L * 0.5, -0.012), (0, -0.014)], seg=5)
        kit.shade_flat(o)
        rocks.append(kit.aim(o, kit.norm(add(n, (0, 0.2, -0.1))), p))
    fig.add(kit.join(rocks[::2], 'crags'), shell, 'torso', detail=1.4)
    fig.add(kit.join(rocks[1::2], 'crags'), violet, 'torso', detail=1.2)
    fig.add(dome, shell, 'torso', detail=1.8)
    fig.add(kit.join([spike(S(math.sin(a) * 0.205, 0.245, math.cos(a) * 0.18), (math.sin(a), 0.3, math.cos(a)), 0.085, 0.02, 6) for a in [i / 15 * 6.283 + 0.2 for i in range(15)]], 'thorns'), bone, 'torso', detail=0.9)
    for q in (-1, 1):
        t = S(q * 0.065, 0.36, 0.215)
        fig.add(tube([S(q * 0.045, 0.265, 0.165), S(q * 0.058, 0.32, 0.2), t], [0.017, 0.012, 0.011], seg=8), violet, 'head', detail=0.6)
        fig.add(ball(t, 0.023, sub=2), glow, 'head', detail=0.6)
        fig.add(kit.join([tube([S(q * x, 0.2, 0.165), S(q * (x + 0.012), 0.165, 0.2), S(q * x * 0.3, 0.135, 0.195)], [0.017, 0.013, 0.002], seg=7) for x in (0.03, 0.065)], 'mouth'), bone, 'head', detail=0.5)
    for s, q, c in (('L', 1, 1.25), ('R', -1, 2.15)):  # one claw a siege engine
        a, m, w = S(q * 0.13, 0.22, 0.1), S(q * 0.25, 0.27, 0.15), S(q * 0.235, 0.27, 0.215)
        fig.bone('claw' + s, 'torso', a, w)
        fig.add(kit.fuse([ball(a, 0.036), limb(a, m, 0.032, 0.036), ball(m, 0.04), limb(m, w, 0.034, 0.036)], 0.005, 1), violet, 'claw' + s, detail=0.8)
        H = lambda x, y, z: add(w, S(q * x * c, y * c, z * c * 0.86))
        o = kit.fuse([ball(H(0, 0.002, 0.045), 0.052 * c * k, sq=(1, 0.78, 1.15)), tube([H(0.022, 0, 0.07), H(0.038, 0, 0.12), H(0.01, 0, 0.18)], [0.029 * c * k, 0.022 * c * k, 0.002], seg=10, sq=0.85)], 0.005, 1)
        fig.add(o, shell, 'claw' + s, detail=1.6)
        fig.bone('pinch' + s, 'claw' + s, H(-0.02, 0, 0.075), H(-0.03, 0, 0.17))
        fig.add(tube([H(-0.018, 0, 0.065), H(-0.05, 0, 0.115), H(-0.014, 0, 0.176)], [0.026 * c * k, 0.019 * c * k, 0.002], seg=10, sq=0.85), shell, 'pinch' + s, detail=0.8)
        fig.add(kit.join([spike(H(0.022 - i * 0.003, 0.0, 0.09 + 0.02 * i), (-q, 0, 0), 0.017 * c, 0.009 * c, 5) for i in range(5)], 'teeth'), bone, 'claw' + s, detail=0.6)
        fig.add(kit.join([spike(H(x, 0.034, z), (q * x * 8, 1, -0.2), 0.036 * c, 0.011 * c, 6) for x, z in ((0.0, 0.01), (0.028, 0.045), (-0.015, 0.055), (0.03, 0.09))], 'spurs'), bone, 'claw' + s, detail=0.7)
        fig.add(tube([H(-0.01, 0.0415, 0.02), H(0.012, 0.0415, 0.045), H(0.004, 0.039, 0.07), H(0.024, 0.029, 0.1)], [0.001, 0.0045 * c, 0.004 * c, 0.001], seg=6), glow, 'claw' + s, detail=0.4)
    fig.finish()


def ribbon(fig, c, R, w, tilt, color, top, bone, a0=0.0, turns=0.85, alpha=0.5, glow=0.5, rise=0.0, twist=0.6, taper=True, solid=False):
    """A band of light bent round a centre."""
    def fn(u, v):
        a = a0 + u * turns * 6.283
        t = math.sin(u * math.pi) ** 0.55 if taper else 1.0
        h = (v - 0.5) * w * t
        b = twist * math.sin(a * 1.0 + a0)
        return ((R + h * math.sin(b)) * math.sin(a), h * math.cos(b) + rise * (u - 0.5), (R + h * math.sin(b)) * math.cos(a))
    o = kit.transform(sheet(fn, 46, 4, 0.006), rot=tilt, at=c)
    if solid:
        fig.add(o, paint(color, 'glow', emit=glow), bone, detail=0.9)
    else:
        fig.ghost(o, color, bone, top=top, alpha=alpha, glow=glow)


@recipe('riftwheel_maelstrom')
def riftwheel_maelstrom():
    fig, c = orb('riftwheel_maelstrom', y=0.53, r=0.22, height=1.02, base=0.36, flare='#5af0ff', cadence=1.8)
    rnd = random.Random(2)
    fig.add(ball(c, 0.075, sub=4), paint('#0a0616', 'gem', rough=0.05), 'head', detail=0.8)
    fig.add(ring(c, 0.088, 0.0065, rot=(1.2, 0, 0.2), seg=36), paint('#f4e8ff', 'glow', emit=2.6), 'head', detail=0.6)
    tilts = ((0.35, 0, 0.2), (0.5, 0, 0.05), (0.2, 0, 0.32), (0.42, 0, -0.08), (0.3, 0, 0.22))
    for i, (R, w, col, top, solid) in enumerate(((0.13, 0.055, '#e83ac8', '#ffb0f4', True), (0.18, 0.075, '#1fb8d8', '#b0fcff', False), (0.235, 0.06, '#e83ac8', '#ffa8f0', False), (0.29, 0.085, '#1a1048', '#6a4ae0', False), (0.345, 0.05, '#2ae0f0', '#c8ffff', True))):
        b = ringbone(fig, i + 1, c, R)
        for j in range(2):
            ribbon(fig, c, R, w, tilts[i], col, top, b, a0=i * 1.3 + j * 3.1416, turns=0.44, alpha=0.55, glow=0.9 if solid else 0.55, rise=0.03 * (-1) ** i, solid=solid)
    stone, out = paint('#5a5664', 'stone', wash=0.95, edge=0.85), []
    for i in range(15):  # what it has torn up, falling inward
        t = i / 15
        a, R = t * 3 * 6.283, 0.4 - 0.24 * t
        p = kit.F(kit.V((math.sin(a) * R, rnd.uniform(-0.05, 0.05), math.cos(a) * R)))
        o = hull([add(p, mul(kit.norm((rnd.gauss(0, 1), rnd.gauss(0, 1), rnd.gauss(0, 1))), (0.032 - 0.016 * t) * rnd.uniform(0.7, 1.15))) for _ in range(9)])
        kit.transform(o, rot=(0.35, 0, 0.15), at=c)
        out.append(o)
    for i in range(3):
        fig.add(kit.join(out[i::3], 'shards'), stone, 'tail%d' % (i + 2), detail=0.8)
    fig.finish()


@recipe('hollowcore_eddy')
def hollowcore_eddy():
    fig, c = orb('hollowcore_eddy', y=0.48, r=0.18, height=0.86, base=0.29, flare='#b8b0ff', cadence=2.2)
    fig.add(ball(add(c, (0, 0.09, 0)), 0.082, sq=(1, 1.15, 1), sub=4), paint('#06040c', 'gem', rough=0.03, edge=0.3), 'head', detail=1.0)
    fig.add(lathe([(0.03, 0.0), (0.012, -0.14), (0, -0.2)], c=add(c, (0, 0.02, 0)), seg=16), paint('#06040c', 'gem', rough=0.03, edge=0.3), 'hips', detail=0.5)
    b = [ringbone(fig, i + 1, add(c, (0, 0.12 - 0.11 * i, 0)), 0.12) for i in range(4)]
    for i in range(5):  # ribbons wound into a funnel
        a0 = i / 5 * 6.283
        col, top, solid = (('#8a6ae8', '#e0d0ff', False), ('#5ab8f0', '#d8f8ff', True), ('#b89aff', '#f4e8ff', False), ('#7ad8f8', '#e8ffff', False), ('#a87af0', '#f0dcff', True))[i]

        def fn(u, v):
            y = 0.23 - 0.6 * u
            R = 0.035 + 0.215 * (1 - u) ** 1.5 + 0.02 * math.sin(u * 9 + i)
            a = a0 + u * 1.45 * 6.283
            w = 0.075 * math.sin(min(1, u * 1.15 + 0.12) * math.pi) ** 0.6 * (1 - 0.5 * u)
            return add(c, (math.sin(a) * (R + (v - 0.5) * w * 0.35), y + (v - 0.5) * w, math.cos(a) * (R + (v - 0.5) * w * 0.35)))
        o = sheet(fn, 60, 4, 0.0055)
        w = lambda p: (lambda t: {b[min(3, int(t))]: 1 - (t - int(t)), b[min(3, int(t) + 1)]: t - int(t)} if t < 3 else {b[3]: 1})(max(0.0, min(3.0, (c[1] + 0.12 - p[1]) / 0.11)))
        if solid:
            fig.add(o, paint(col, 'glow', emit=1.0), weights=w, detail=1.1)
        else:
            fig.ghost(o, col, b[1], top=top, alpha=0.5, glow=0.5)
    spark = paint('#e8f4ff', 'glow', emit=2.4)
    fig.add(kit.join([ball(add(c, (math.sin(i * 2.4) * (0.27 - 0.03 * i), 0.24 - 0.075 * i, math.cos(i * 2.4) * (0.27 - 0.03 * i))), 0.011, sub=1) for i in range(8)], 'motes'), spark, b[1], detail=0.5)
    fig.finish()


@recipe('plumsmoke_stalker')
def plumsmoke_stalker():
    f = floating('plumsmoke_stalker', 0.86, '#2a1a30', pose='claws', broad=1.25, hunch=0.12, headY=0.74, neckY=0.72, tall=1.0, base=0.36, flare='#ffc84a', upper=0.2, fore=0.21, armR=(-0.75, 0.75), foreR=(-1.15, 0.3), armL=(-0.35, 0.85), foreL=(-0.85, 0.45), motion=dict(attack='claw', hover=0.05))
    fig, J, sw = f.fig, f.J, f.sw
    g = fig.ghost_skin('smoke', '#100c14', voxel=0.0066, relax=4, top='#54364f', alpha=(0.5, 0.8), glow=0.05, rough=0.85)
    ch = J['chest']
    g.add(ball(add(ch, (0, 0.03, -0.01)), sw * 0.95, sq=(1.15, 0.85, 0.85)), 'torso')
    g.add(limb(J['waist'], ch, sw * 0.42, sw * 0.8), 'torso')
    g.add(limb(J['hip'], J['waist'], sw * 0.4, sw * 0.42), 'hips')
    g.add(limb(J['hip'], (0.02, 0.24, -0.03), sw * 0.4, sw * 0.24), 'tail1')
    g.add(tube([(0.02, 0.26, -0.03), (-0.04, 0.17, -0.06), (0.05, 0.08, -0.1), (0.1, 0.05, -0.05)], [sw * 0.26, sw * 0.18, sw * 0.09, 0.002], seg=10), 'tail2')
    c, r = add(J['head'], (0, 0.0, 0.03)), 0.07
    P = f.P = lambda x, y, z: add(c, (x * r, y * r, z * r))
    f.r, f.hb = r, 'head'
    g.add(ball(c, r, sq=(0.9, 1.0, 1.1)), 'head')
    g.add(tube([P(0, -0.3, 0.6), P(0, -0.8, 0.85), P(0, -1.25, 0.7)], [r * 0.5, r * 0.32, r * 0.04], seg=9), 'head')
    g.add(limb(add(J['neck'], (0, -0.04, 0)), c, 0.05, 0.045), 'torso')
    for q in (-1, 1):
        g.add(tube([P(q * 0.5, 0.6, 0), P(q * 0.95, 1.1, -0.5), P(q * 1.0, 1.3, -1.4)], [r * 0.3, r * 0.2, r * 0.02], seg=8), 'head')
    claw = paint('#e0b0d0', 'bone', wash=0.8, edge=0.7)
    for s, q in (('L', 1), ('R', -1)):
        sh, el, ha = J['shoulder' + s], J['elbow' + s], J['hand' + s]
        g.add(limb(sh, el, 0.046, 0.026), 'arm' + s)
        g.add(limb(el, ha, 0.027, 0.02), 'fore' + s)
        g.add(tube([el, add(el, (q * 0.04, -0.03, -0.06)), add(el, (q * 0.05, -0.12, -0.08))], [0.026, 0.018, 0.001], seg=7), 'fore' + s)
        d = kit.norm(kit.sub(ha, el))
        fig.add(kit.join([tube([ha, add(ha, add(mul(d, 0.055), (t * 0.036, 0.014, 0.01))), add(ha, add(mul(d, 0.115), (t * 0.055, -0.03, 0.045))), add(ha, add(mul(d, 0.125), (t * 0.05, -0.075, 0.05)))], [0.0135, 0.0095, 0.006, 0.0006], seg=7) for t in (-1, -0.35, 0.35, 1)], 'claws'), claw, 'item' + s, detail=0.9)
        root = (q * sw * 0.45, J['shoulderL'][1], ch[2] - sw * 0.6)
        n = 5
        for i in range(n):  # wings that are only smoke
            a = 0.95 - 0.38 * i
            e = add(root, (q * math.cos(a) * 0.32, math.sin(a) * 0.32, -0.1))
            g.add(tube([root, lerp(root, add(e, (0, 0.05, 0)), 0.55), e], [0.034, 0.028 - 0.002 * i, 0.002], seg=8, sq=0.6), 'torso')
    fig.add(kit.join([ball(P(q * 0.4, 0.12, 0.98), r * 0.2, sq=(1.4, 0.55, 0.6), rot=(0, 0, q * 0.45), sub=2) for q in (-1, 1)], 'eyes'), paint('#ffd05a', 'glow', emit=3.2), 'head', detail=0.8)
    rib = [tube([add(ch, (0, 0.05 - 0.034 * i, sw * 0.62)), add(ch, (q * sw * 0.65, 0.062 - 0.034 * i, sw * 0.5)), add(ch, (q * sw * 0.85, 0.05 - 0.034 * i, 0))], [0.0055, 0.0065, 0.001], seg=6) for q in (-1, 1) for i in range(4)]
    fig.add(kit.join(rib, 'ribs'), paint('#8a6a90', 'bone', wash=0.9), 'torso', detail=0.7)
    wisps(f, 7, 0.13, 0.24, 0.05, '#1a1420', '#7a4a78', alpha=0.45, glow=0.06)
    f.done()


@recipe('fractured_acolyte')
def fractured_acolyte():
    f = floating('fractured_acolyte', 0.84, '#8a7a90', broad=0.88, flare='#4af0ff', tall=1.06, base=0.32, motion=dict(cadence=1.6))
    f.hands('fist', 'claw')
    f.robe('#7a1a5a', trim=None, under='#23252e', open_front=0.7, cuff=0.08, hang=0.15, folds=8, tatter=1.0, hem=0.11, weights=f.w, width=0.95, belt='#23252e')
    slate, silver = paint('#2c2f3a', 'cloth', edge=0.55), paint('#c8d0dc', 'metal', rough=0.22)
    J, sw = f.J, f.sw
    for q, L in ((1, 0.3), (-1, 0.2)):  # shards of cloth that float off the shoulders
        for i in range(3):
            a0 = q * (1.3 + 0.35 * i)
            f.fig.add(sheet(lambda u, v, i=i: ((math.sin(a0) * (sw * 0.8 + 0.05 * i + 0.09 * v)) + (u - 0.5) * 0.075 * (1 - v), J['shoulderL'][1] + 0.02 - L * (1 - 0.18 * i) * v, J['chest'][2] + math.cos(a0) * (sw * 0.8 + 0.12 * v) + 0.02 * math.sin(v * 5 + i)), 5, 10, 0.007), slate, 'torso', detail=0.6)
    f.mantle(slate, r=0.115, drop=0.05, points=7, jag=0.07)
    rnd, runes = f.rnd, []
    for i in range(9):  # broken silver runes round the skirts
        u, v = 0.14 + 0.72 * i / 8, rnd.uniform(0.62, 0.8)
        p, a, b = f.robe_fn(u, v), f.robe_fn(u + 0.022, v), f.robe_fn(u, v + 0.05)
        at = lambda x, y: mul3(add(p, add(mul(kit.sub(a, p), x), mul(kit.sub(b, p), y))), 1.03)
        runes += [tube([at(*q) for q in pts], 0.0032, seg=5, samples=1) for pts in ([(-1, -1), (0, 0), (-1, 1)], [(0.3, -1), (0.3, 1.1)], [(0.3, 0), (1.2, -0.7)])[i % 2:]]
    f.fig.add(kit.join(runes, 'runes'), silver, weights=f.w, detail=0.7)
    f.head(r=0.066, age=0.9, jaw=0.8, chin=0.9, nose=0.7, eyes='#4af0ff', eye_glow=2.6, brow=1.2, ears=None)
    f.hood('#7a1a5a', peak=0.9, open_=0.95, tatter=0.6, size=1.12)
    L = 0.8
    g = f.grip_at(L)
    y0, y1 = -L * g, L * (1 - g)
    wire = [tube([(math.sin(t * 9 + p) * 0.014, y0 + (y1 - y0) * t, math.cos(t * 9 + p) * 0.014) for t in [i / 22 for i in range(23)]], [0.004] + [0.0085] * 20 + [0.006, 0.001], seg=7, samples=2) for p in (0, 3.1416)]
    glow = paint('#3ae8ff', 'glow', emit=2.0)
    f.staff([(wire[0], paint('#3a3a4a', 'metal', rough=0.3), 1.0), (wire[1], glow, 1.0), (kit.join([crystal((0, y1 - 0.02, 0), kit.norm((x, 1, z)), 0.12 - 0.05 * abs(x + z), 0.015, 5) for x, z in ((0, 0), (0.7, 0.1), (-0.6, 0.3), (0.1, -0.7))], 'shards'), glow, 0.9)])
    wisps(f, 5, 0.12, 0.2, 0.05, '#3a1040', '#4af0ff', alpha=0.3)
    f.done()


def mul3(p, k):
    return (p[0] * k, p[1], p[2] * k)


@recipe('brokenhalo_herald')
def brokenhalo_herald():
    f = floating('brokenhalo_herald', 1.04, '#5a4a60', broad=1.25, tall=1.36, base=0.38, tris=8400, flare='#c86aff', cape=(1.0, -0.12), motion=dict(heavy=0.3, cadence=1.0))
    gold, glow = paint('gold', 'metal', rough=0.28), paint('#b85aff', 'glow', emit=2.2)
    f.hands('fist', 'claw', r=1.1)
    f.robe('#2a2466', trim='gold', under='#8a1a2e', open_front=0.55, cuff=0.09, hang=0.18, folds=10, tatter=0.9, hem=0.08, weights=f.w, belt='#c89a3a', tabard='#8a1a2e', tab_trim='gold')
    f.cape('#8a1a2e', long=0.92, tatter=1.0, trim=None, w=1.1, clasp='gold')
    m = paint('#3a346a', 'metal', rough=0.35, edge=0.85)
    for s in 'LR':
        f.pauldron(s, m, gold, r=0.092, lames=3, spikes=2)
    f.mantle('#2a2466', r=0.13, drop=0.05, points=9, jag=0.03, trim='gold')
    f.r, f.hb, f.P = 0.078, 'head', hu.on_head(f.J, 0.078)
    P, r = f.P, f.r
    f.fig.add(ball(P(0, 0.05, -0.02), r, sq=(0.95, 1.12, 1.02)), paint('#141020', 'cloth'), 'head', detail=0.5)
    face = lambda u, v: P(math.sin((u - 0.5) * 2.6) * (1.02 - 0.5 * max(0, v - 0.5) ** 1.1 * 1.7), 1.0 - 2.4 * v, 0.08 + math.cos((u - 0.5) * 2.6) * 1.0 + 0.2 * math.exp(-((u - 0.5) / 0.09) ** 2) * math.sin(v * 3.1) - 0.1 * (2 * v - 1) ** 2)
    f.fig.add(sheet(face, 26, 22, r * 0.1), gold, 'head', detail=1.4)
    f.fig.add(kit.join([tube([P(q * 0.2, 0.12, 1.1), P(q * 0.45, 0.22, 1.02), P(q * 0.72, 0.36, 0.82)], [r * 0.03, r * 0.1, r * 0.02], seg=7) for q in (-1, 1)], 'eyes'), glow, 'head', detail=0.6)
    f.horns('up', '#2a2030', 0.28, ridges=6)
    halo(f, gold, R=2.35, r=0.2, at=(0, 0.45, -0.9), gaps=((0.03, 0.13, 0.25), (0.16, 0.25, 0.0), (0.28, 0.35, 0.35), (0.66, 0.74, 0.3), (0.77, 0.86, 0.05), (0.88, 0.97, 0.4)))
    L = 1.0
    y = L * (1 - f.grip_at(L))
    parts = hafted.polearm(lambda y, fit: [], L, 0.0135, '#2a2030', kind='metal', fit=gold, collars=(0.25, 0.6, 0.9), grip_at=f.grip_at(L))
    c = (0, y + 0.1, 0)
    parts += [(ring(c, 0.1, 0.0125, rot=(HALF, 0, 0), seg=44), gold, 1.2), (kit.join([spike(add(c, (math.sin(a) * 0.108, math.cos(a) * 0.108, 0)), (math.sin(a), math.cos(a), 0), 0.05, 0.0105, 6) for a in (-2.0, -1.2, -0.4, 0.4, 1.2, 2.0)], 'thorns'), gold, 0.7), (lathe([(0, 0.004), (0.05, 0.006), (0.092, 0.0), (0.05, -0.006), (0, -0.004)], c=(0, 0, 0), seg=34), glow, 0.8), (ring(c, 0.066, 0.005, rot=(HALF, 0, 0), seg=34), paint('#f4e0ff', 'glow', emit=2.6), 0.5)]
    kit.transform(parts[-2][0], rot=(HALF, 0, 0), at=c)
    f.staff(parts)
    wisps(f, 6, 0.16, 0.22, 0.05, '#2a1a5a', '#c89aff', alpha=0.35)
    f.done()
