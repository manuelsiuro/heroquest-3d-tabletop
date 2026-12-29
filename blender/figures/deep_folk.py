"""The people of the Greendeep (src/content/world/regions/deep): beaten bark cloth and moss, leaves worn like slates, honey,
resin like drops of amber, and fungi that shine. A band of mossy bronze on the base.
"""

import functools
import math

from families import gear
from families.shapes import band
from figures.traders import apron, face, greet, on_robe, strap
from figures.villagers import villager
from figures.wares import TAU, backpack_straps, bark, basket, glass, jar, linen, oilskin, pendants, reed_hat, round_waist, scarf, shingle, slung, soft_face, stole, tail_braid, toadstools, wool
from lib import kit
from lib.anatomy import boot, skirt_weights
from lib.kit import add, ball, box, lathe, lerp, limb, mul, norm, ring, sheet, tube
from lib.mats import paint
from recipes.wild_04 import leaf
from scenery.works import netting

HALF = math.pi / 2
MOSSY = '#8a9440'
MOSS = '#64803a'
HONEY = '#e0962a'
GLOW = '#4ad0e8'
delver = functools.partial(villager, band=MOSSY)
resin = functools.partial(glass, HONEY, 0.7)


def grafter():
    """A slight young man with a whole small tree in the pot on his back, and one twig, bound with resin and bast, that
    has taken in his own left arm. The hooked grafting knife in his hand; a cutting, its bud alight, in the other."""
    f = delver('grafter', 0.78, 0.33, skin='#b98058', broad=0.92, portrait=(0.7, 0.6, -16), tall=1.12, armR=(-0.45, 0.4), foreR=(-1.35, 0.2), armL=(-0.6, 0.42), foreL=(-1.7, 0.05), greeting=greet('L', 0.16, 0.2))
    J, k = f.J, f.k
    f.body(arm=0.88, leg=0.9, belly=0.8, muscle=0.55, legs=False, hands=('fist', 'fist'))
    face(f, '#4f7a3c', eye=1.18, lid=0.045, age=0.08, jaw=0.88, chin=0.9, nose=0.95, nose_w=0.95, brow=0.65, cheek=0.75, jowl=0.75, mouth=0.6, brows='#3a2416')
    f.hair('#5a3a20', 'wild', 0.55)
    P, r = f.P, f.r
    f.trousers('#5a4a34')
    f.boots('#4a3a26', high=0.6, fold=MOSS)
    cloth = bark('#a5784a')
    f.vest(cloth, long=0.35, w=1.05, laces='#3a2618')
    f.loincloth(cloth, long=0.17, tatter=0.35, w=1.08, belt=None, y=0.01)
    stole(f, wool(MOSS), long=0.42, w=0.05)
    f.belt('#3a2618', None)
    backpack_straps(f, '#4a3420')
    # the pot and the tree in it
    zc = J['chest'][2] - f.sw * 0.95 - 0.062 * k
    y0 = J['waist'][1] + 0.02 * k
    clay = paint('#a85a38', 'stone', edge=0.6, wash=0.9)
    f.fig.add(lathe([(0, 0), (0.05, 0), (0.074, 0.13), (0.084, 0.132), (0.084, 0.155), (0.07, 0.156), (0.066, 0.13), (0, 0.13)], seg=26), clay, 'torso', detail=1.1)
    kit.transform(f.fig.parts[-1]['obj'], scale=k, at=(0, y0, zc))
    f.fig.add(ball((0, y0 + 0.14 * k, zc), 0.066 * k, sq=(1, 0.35, 1), sub=3), paint(MOSS, 'fur', edge=0.6), 'torso', detail=0.6)
    root = (0, y0 + 0.14 * k, zc)
    trunk = [root, add(root, (0.018 * k, 0.09 * k, -0.012 * k)), add(root, (-0.014 * k, 0.19 * k, -0.014 * k)), add(root, (0.01 * k, 0.29 * k, 0.0))]
    boughs = [tube(trunk, [0.018 * k, 0.014 * k, 0.011 * k, 0.006 * k], seg=9)]
    tips = [trunk[-1]]
    for i, (t, a, L) in enumerate(((1, 0.2, 0.15), (1, 3.3, 0.14), (2, 1.6, 0.12), (2, 4.4, 0.13), (2, 2.9, 0.15), (3, 0.3, 0.1), (3, 2.5, 0.1), (3, 5.0, 0.09))):
        d = (math.cos(a), 0.55, math.sin(a) * 0.75)
        e = add(trunk[t], mul(d, L * k))
        boughs.append(tube([trunk[t], add(trunk[t], add(mul(d, L * 0.5 * k), (0, 0.014 * k, 0))), e], [0.0085 * k, 0.006 * k, 0.002 * k], seg=7))
        tips += [e, lerp(trunk[t], e, 0.65)]
    f.fig.add(kit.join(boughs, 'boughs'), paint('#6a4a30', 'wood', edge=0.7), 'torso', detail=1.1)
    lv = {c: [] for c in ('#6a9a3a', '#4f8232', '#9ab03e')}
    for i, p in enumerate(tips):
        for j in range(6):
            a = j * 1.05 + i
            d = norm((math.cos(a), f.rnd.uniform(-0.25, 0.75), math.sin(a)))
            lv[f.rnd.choice(list(lv))].append(leaf(p, d, f.rnd.uniform(0.06, 0.085) * k, 0.021 * k, (0, 1, 0.2)))
    for c, o in lv.items():
        f.fig.add(kit.join(o, 'leaves'), paint(c, 'cloth', edge=0.7, wash=0.8), 'torso', detail=1.1)
    f.fig.add(kit.join([ball(add(p, (0, -0.016 * k, 0.01 * k)), 0.013 * k, sub=2) for p in tips[1:12:3]], 'fruit'), resin(), 'torso', detail=0.5)
    # the graft in his arm
    e, h = J['elbowL'], J['handL']
    f.fig.add(kit.join([band(e, h, t, t + 0.12, 0.031 * k, 0.03 * k) for t in (0.18, 0.36, 0.54)], 'bast'), linen('#d8c89a'), 'foreL', detail=0.8)
    g = add(lerp(e, h, 0.4), (0.026 * k, 0, 0))
    twigs = [tube([g, add(g, (0.04 * k, 0.035 * k, 0)), add(g, (0.055 * k, 0.1 * k, -0.008 * k))], [0.008 * k, 0.006 * k, 0.002 * k], seg=7), tube([add(g, (0.03 * k, 0.026 * k, 0)), add(g, (0.075 * k, 0.05 * k, 0.02 * k))], [0.005 * k, 0.002 * k], seg=6)]
    f.fig.add(kit.join(twigs, 'graft'), paint('#6a4a30', 'wood', edge=0.7), 'foreL', detail=0.7)
    f.fig.add(kit.join([leaf(add(g, p), norm(d), 0.055 * k, 0.017 * k, (0, 0.3, 1)) for p, d in (((0.055 * k, 0.1 * k, -0.008 * k), (0.3, 1, 0)), ((0.05 * k, 0.075 * k, 0), (1, 0.4, 0.2)), ((0.075 * k, 0.05 * k, 0.02 * k), (1, 0.2, 0.5)), ((0.045 * k, 0.05 * k, 0), (-0.4, 1, 0.5)))], 'leaves'), paint('#8ab83e', 'cloth', edge=0.7), 'foreL', detail=0.8)
    f.fig.add(ball(g, 0.0135 * k, sub=2), resin(), 'foreL', detail=0.4)
    # the cutting
    c = J['handL']
    f.fig.add(tube([add(c, (0, -0.05 * k, 0)), add(c, (0, 0.03 * k, 0)), add(c, (0.008 * k, 0.1 * k, 0.01 * k))], [0.0065 * k, 0.006 * k, 0.004 * k], seg=7), paint('#7a8a3a', 'wood'), 'itemL', detail=0.6)
    f.fig.add(tube([add(c, (0.008 * k, 0.095 * k, 0.01 * k)), add(c, (0.009 * k, 0.12 * k, 0.012 * k)), add(c, (0.01 * k, 0.15 * k, 0.012 * k))], [0.006 * k, 0.0155 * k, 0.001 * k], seg=8), paint('#ffcf5a', 'glow', emit=2.2), 'itemL', detail=0.7)
    # the knife, its blade hooked forward
    steel = paint('#a8aeb0', 'metal', rough=0.3)
    f.hold('R', [(limb((0, -0.04, 0), (0, 0.04, 0), 0.0125, 0.0105, seg=10), paint('#8a5a30', 'wood', edge=0.7), 0.7), (tube([(0, 0.04, 0), (0, 0.09, 0.004), (0, 0.13, 0.02), (0, 0.145, 0.055), (0, 0.13, 0.075)], [0.009, 0.014, 0.015, 0.011, 0.001], seg=8, sq=0.3, hint=(1, 0, 0)), steel, 1.2)], (0.5, 0, 0))
    pendants(f, [round_waist(f, a, -0.02, 1.08) for a in (-1.2, -0.85, 0.75, 1.1)], lambda p: tube([p, add(p, (0, -0.02 * k, 0)), add(p, (0, -0.045 * k, 0))], [0.007 * k, 0.012 * k, 0.001 * k], seg=8), resin(), long=0.025)
    f.done()


def toad(f, c, s, bone, turn=0.0, skin='#7a8a3a'):
    """A toad squatting at c, s across, turned about the upright."""
    at = lambda x, y, z: add(c, ((x * math.cos(turn) + z * math.sin(turn)) * s, y * s, (-x * math.sin(turn) + z * math.cos(turn)) * s))
    o = [ball(at(0, 0.36, -0.08), s * 0.5, sq=(1.0, 0.72, 1.05), rot=(-0.35, turn, 0), sub=3), ball(at(0, 0.52, 0.36), s * 0.36, sq=(1.15, 0.68, 0.95), rot=(0, turn, 0), sub=3)]
    for q in (-1, 1):
        o += [ball(at(q * 0.2, 0.78, 0.36), s * 0.13, sub=2), ball(at(q * 0.44, 0.24, -0.22), s * 0.27, sq=(0.8, 0.9, 1.3), rot=(0, turn, 0), sub=2), limb(at(q * 0.48, 0.1, 0.0), at(q * 0.6, 0.05, 0.3), s * 0.09, s * 0.07, seg=8), limb(at(q * 0.32, 0.32, 0.4), at(q * 0.42, 0.05, 0.62), s * 0.1, s * 0.06, seg=8)]
    o += [ball(at(x, y, z), s * 0.07, sub=2) for x, y, z in ((0.2, 0.68, -0.1), (-0.24, 0.66, -0.16), (0.02, 0.7, -0.28), (0.36, 0.5, -0.12), (-0.38, 0.46, 0.0), (0.14, 0.55, -0.45))]
    f.fig.add(kit.fuse(o, voxel=s * 0.035, relax=2), paint(skin, 'skin', rough=0.3, edge=0.55, wash=0.9), bone, detail=2.0)
    f.fig.add(kit.join([ball(at(q * 0.24, 0.8, 0.43), s * 0.085, sub=2) for q in (-1, 1)], 'eyes'), paint('#ffb52a', 'gem', emit=0.4), bone, detail=0.8)
    f.fig.add(kit.join([ball(at(q * 0.26, 0.8, 0.505), s * 0.04, sq=(1.5, 0.6, 1), sub=1) for q in (-1, 1)], 'slits'), paint('#120c08', 'paint'), bone, detail=0.4)


def bees(f, points, bone):
    """Bees, each sitting at a point."""
    k, body, dark, wing = f.k, [], [], []
    for p in points:
        a = f.rnd.uniform(0, TAU)
        d = (math.sin(a), 0.2, math.cos(a))
        body.append(kit.aim(ball((0, 0, 0), 0.0105 * k, sq=(1, 1.6, 1), sub=2), d, p))
        dark += [kit.aim(ring((0, y * k, 0), 0.0096 * k, 0.0032 * k, seg=10, rseg=5), d, p) for y in (-0.005, 0.005)] + [ball(add(p, mul(norm(d), 0.017 * k)), 0.0068 * k, sub=1)]
        wing += [leaf(add(p, (0, 0.006 * k, 0)), norm((q * 0.8, 0.7, -d[2] * 0.4)), 0.026 * k, 0.0075 * k, (0, 1, 0.1)) for q in (-1, 1)]
    f.fig.add(kit.join(body, 'bees'), paint('#f0b02e', 'fur', edge=0.5), bone, detail=0.7)
    f.fig.add(kit.join(dark, 'bands'), paint('#1c1410', 'fur'), bone, detail=0.3)
    f.fig.add(kit.join(wing, 'wings'), paint('#f0ead8', 'cloth', rough=0.3), bone, detail=0.5)


def leaf_one(f, long, wide):
    return lambda p, d, n: leaf(p, d, long * f.k * f.rnd.uniform(0.85, 1.15), wide * f.k, n)


def sawyer():
    """The strongest arms in Rootfast, gummed with resin to the elbow: he stands his two-man saw beside him, taller than he
    is, and nobody holds the other end now."""
    f = delver('sawyer', 0.84, 0.39, skin='#b9805a', broad=1.3, portrait=(0.82, 0.74, -16), stance=0.03, armR=(-0.5, 0.5), foreR=(-1.25, 0.25), armL=(-0.15, 0.48), foreL=(-0.9, -0.1), greeting=greet('L', 0.12, 0.2), motion=dict(heavy=0.6, attack='sweep'))
    J, k = f.J, f.k
    f.body(arm=1.28, leg=1.1, belly=0.98, muscle=0.9, neck=1.2, legs=False, hands=('fist', 'fist'), hand=1.12)
    face(f, '#4a5a2a', r=0.073, age=0.4, jaw=1.1, chin=1.1, nose=1.3, nose_w=1.3, brow=1.2, cheek=1.0, jowl=0.9, brows='#3a261a')
    f.beard('#4a3020', 0.95, width=1.1)
    f.hair('#4a3020', 'short', 0.8)
    P, r = f.P, f.r
    f.fig.add(ring(P(0, 0.46, -0.06), r * 1.05, r * 0.12, rot=(-0.12, 0, 0), sq=1.04, seg=36, flat=1.7), wool(MOSS), 'head', detail=0.8)
    f.trousers('#54462f')
    f.boots('#4a3420', high=0.7, fold=MOSS)
    cloth = bark('#8e6038')
    f.vest(cloth, long=0.4, w=1.07, collar=False, tatter=0.1)
    f.loincloth(cloth, long=0.16, tatter=0.4, w=1.1, belt=None, y=0.01)
    f.mantle(wool('#56703a'), r=0.12, drop=0.06, points=15, jag=0.02, gap=0.7)
    f.belt('#3a2618', MOSSY, w=1.1)
    f.bracers('#5a3c26', 'leather', t=(0.45, 0.92))
    slung(f, '#a8905a', side=1, turns=3, r=0.011, wide=1.1)
    # resin that will not wash off
    drops = [add(lerp(J['elbow' + s], J['hand' + s], t), (x * k, y * k, 0.036 * k)) for s, t, x, y in (('R', 0.2, 0.01, 0.0), ('R', 0.33, -0.014, 0.012), ('L', 0.12, 0.0, 0.01), ('L', 0.3, 0.014, -0.004))]
    for s in 'LR':
        f.fig.add(kit.join([ball(p, 0.0135 * k, sq=(1, 1.4, 0.7), sub=2) for p in drops[(0 if s == 'R' else 2):(2 if s == 'R' else 4)]], 'resin'), resin(), 'fore' + s, detail=0.5)
    # the saw: a long bellied blade, a peg handle at each end
    h = J['handR']
    foot, L = -h[1] + 0.05 * k, 1.0 * k
    steel, wood = paint('#a3a9a8', 'metal', rough=0.34, edge=0.9, vary=0.12), paint('#a07848', 'wood', edge=0.7)
    n, teeth = 24, []
    for i in range(n):
        t = i / (n - 1)
        x = 0.062 + 0.05 * math.sin(t * math.pi)
        teeth += [((x - 0.0) * k, foot + (0.06 + 0.86 * t) * L), ((x + 0.021) * k, foot + (0.06 + 0.86 * t + 0.018) * L)]
    outline = [(0.0, foot + 0.02 * L), (0.045 * k, foot + 0.02 * L)] + teeth + [(0.045 * k, foot + 0.97 * L), (0.0, foot + 0.97 * L), (-0.006 * k, foot + 0.5 * L)]
    grips = [limb((0.02 * k, foot + y0 * L, 0), (0.02 * k, foot + y1 * L, 0), 0.014 * k, 0.0165 * k, seg=11) for y0, y1 in ((0.03, -0.04), (0.96, 1.07))] + [box((0.02 * k, foot + y * L, 0), (0.05 * k, 0.026 * k, 0.022 * k), bevel=0.004 * k) for y in (0.035, 0.955)]
    f.staff([(kit.plate(outline, 0.0085 * k), steel, 2.3), (kit.join(grips, 'grips'), wood, 1.0)], tilt=(0.0, math.pi - 0.5, 0))
    f.done()


def herbwife():
    """She wears one leaf for a hat, as wide as a table; everything that grows below it is in her baskets, some of it still
    shining."""
    f = delver('herbwife', 0.72, 0.35, skin='#9a6844', broad=1.1, portrait=(0.83, 0.82, -16), armR=(-0.5, 0.45), foreR=(-1.65, 0.15), armL=(-0.3, 0.5), foreL=(-1.3, -0.15), greeting=greet('R', 0.2, 0.3))
    J, k = f.J, f.k
    f.hands('fist', 'fist', 1.02)
    soft_face(f, '#4a6a2a', r=0.068, age=0.55, jaw=0.92, chin=1.0, nose=1.1, nose_w=1.1, cheek=0.9, lid=0.03, brows='#5a4a3a', lips='#9a4a3c')
    P, r = f.P, f.r
    f.hair('#6a5a4a', 'short', 1.0)
    for q in (-1, 1):
        tail_braid(f, '#6a5a4a', [(q * 0.85, -0.3, 0.3), (q * 1.02, -1.1, 0.75), (q * 0.9, -2.2, 1.0)], 0.22, 0.14, 8, HONEY)
    # the leaf: heart-shaped, its point hanging down behind, its veins raised
    veins = []

    def big(u, v, lift=0.0):
        a = (u - 0.5) * TAU
        R = v * (1.75 + 0.95 * abs(math.sin(a / 2)) ** 6 + 0.24 * abs(math.sin(a)) - 0.5 * math.exp(-(a / 0.3) ** 2))
        sag = 0.24 * R ** 1.7 * (0.5 + 0.5 * abs(math.sin(a / 2))) + 0.07 * math.sin(a * 9) * v ** 3
        return P(math.sin(a) * R * 1.05, 1.12 - sag * 0.62 + lift, math.cos(a) * R - 0.12)
    f.fig.add(sheet(lambda u, v: big(u, 0.02 + 0.98 * v), 64, 14, r * 0.07, 'leaf'), paint('#5f8f34', 'cloth', edge=0.7, wash=0.8, rough=0.5, vary=0.12), 'head', detail=2.2)
    for a in [i / 11 for i in range(11)]:
        veins.append(tube([big(a + 0.045, v, 0.03) for v in (0.04, 0.35, 0.66, 0.96)], [r * 0.09, r * 0.07, r * 0.05, r * 0.015], seg=6))
    f.fig.add(kit.join(veins, 'veins'), paint('#a8c060', 'cloth', edge=0.5), 'head', detail=1.0)
    f.fig.add(tube([P(0, 1.12, -0.12), P(0.05, 1.45, -0.2), P(0.25, 1.75, -0.1)], [r * 0.14, r * 0.1, r * 0.09], seg=8), paint('#7a9a3c', 'wood'), 'head', detail=0.6)
    f.fig.add(lathe([(0, 0.95), (0.7, 0.85), (1.05, 0.45), (1.08, 0.2), (0, 0.4)], c=(0, 0, 0), seg=30), linen('#c9b88a'), 'head', detail=0.8)
    kit.transform(f.fig.parts[-1]['obj'], scale=r, at=P(0, 0.22, -0.08))
    f.robe(bark('#7f6a3c'), sleeves=False, flare=1.1, folds=8, width=1.06, hem=0.03 * k, trim=MOSS, trim_kind='cloth')
    f.sleeves(linen('#a89a5c'), to=0.62, r=1.12, puff=0.3)
    m = f.mantle('#4a6a2e', r=0.12, drop=0.08, points=1, jag=0)
    shingle(f, m, leaf_one(f, 0.06, 0.016), ['#5a8234', '#7a9a3c', '#3f6a30'], rows=3, n=16, v0=0.2, v1=0.85, detail=2.0)
    f.belt('#4a3420', None)
    # her baskets: one on the arm, one at the hip
    b = add(J['handL'], (0.02 * k, -0.17 * k, 0.01 * k))
    basket(f, b, 0.066 * k, 0.085 * k, 'itemL', '#b08a4e', sq=0.85)
    f.fig.add(tube([add(b, (0, 0.08 * k, -0.06 * k)), add(b, (-0.004 * k, 0.15 * k, -0.045 * k)), J['handL'], add(b, (-0.004 * k, 0.15 * k, 0.045 * k)), add(b, (0, 0.08 * k, 0.06 * k))], 0.0062 * k, seg=7), paint('#b08a4e', 'wood'), 'itemL', detail=0.6)
    toadstools(f, [(add(b, (x * k, 0.065 * k, z * k)), (x * 6, 1, z * 6), h * k) for x, z, h in ((0.0, 0.03, 0.06), (0.035, -0.01, 0.05), (-0.03, 0.0, 0.055), (0.0, -0.035, 0.05))], GLOW, emit=1.3, bone='itemL')
    p = on_robe(f, f.robe_fn, -1.2, J['hip'][1] - 0.03 * k)
    p = add(p, (-0.03 * k, -0.04 * k, 0.015 * k))
    basket(f, p, 0.05 * k, 0.07 * k, 'hips', '#a07a48', sq=0.8)
    for col, L in (('#6a9a3a', 0.085), ('#b06a9a', 0.07), ('#d8b03a', 0.075)):
        f.fig.add(kit.join([leaf(add(p, (f.rnd.uniform(-0.02, 0.02) * k, 0.05 * k, f.rnd.uniform(-0.02, 0.02) * k)), norm((f.rnd.uniform(-0.8, 0.4), 1.1, f.rnd.uniform(-0.6, 0.8))), L * k, 0.013 * k) for _ in range(5)], 'herbs'), paint(col, 'cloth', edge=0.7), 'hips', detail=0.5)
    # the sickle
    steel = paint('#a8aeb0', 'metal', rough=0.3, edge=0.9)
    arc = [(0, 0.05 + 0.075 * math.sin(a) + 0.045, 0.075 - 0.09 * math.cos(a)) for a in [-0.55 + i * 0.36 for i in range(10)]]
    f.hold('R', [(limb((0, -0.06, 0), (0, 0.05, 0), 0.0135, 0.0115, seg=10), paint('#8a5a30', 'wood', edge=0.7), 0.7), (tube([(0, 0.045, 0)] + arc[1:], [0.009, 0.011, 0.014, 0.016, 0.0165, 0.016, 0.0145, 0.011, 0.007, 0.001], seg=8, sq=0.28, hint=(1, 0, 0)), steel, 1.6)], (0.15, 0.3, 0), scale=1.1)
    f.done()


def forgetter():
    """He writes everything down, and ties it on: his whole coat is notes. One boot, one bare foot, his hair not combed since
    he forgot why. He holds a very small shoe, and does not know whose."""
    f = delver('forgetter', 0.8, 0.33, skin='#d0a080', broad=0.9, hunch=0.03, portrait=(0.83, 0.7, -16), armR=(-0.6, 0.4), foreR=(-1.85, 0.0), armL=(-0.55, 0.36), foreL=(-1.6, -0.35), greeting=greet('L', 0.2, 0.1), motion=dict(cadence=1.5, twitch=0.35))
    J, k = f.J, f.k
    f.body(arm=0.82, leg=0.85, belly=0.8, muscle=0.4, hands=('fist', 'open'), feet='bare')
    face(f, '#7a9a9a', eye=1.3, lid=0.06, age=0.7, jaw=0.9, chin=0.95, nose=1.25, nose_w=0.95, brow=0.7, cheek=0.95, jowl=0.8, brows='#a89a86')
    f.hair('#a89a86', 'wild', 1.05, seed=9)
    f.beard('#a89a86', 0.3, width=0.9)
    f.trousers('#6a5c44')
    # the boot he remembered
    an = f.leg_r
    f.fig.add(boot(J, 'L', length=0.062 * k, w=max(0.034 * k, an * 0.95), h=0.036 * k, cuff=0.01), f.leather('#4a3420'), 'shinL', detail=0.9)
    f.fig.add(band(J['ankleL'], J['kneeL'], 0.0, 0.7, an * 0.95, an * 1.25), f.leather('#4a3420'), 'shinL', detail=0.8)
    cloth = bark('#8a6a48')
    fn = f.robe(cloth, sleeves=False, open_front=0.5, flare=0.7, folds=6, width=1.04, hem=0.24 * k, tatter=0.2, under=None)
    f.sleeves(cloth, to=0.7, r=1.05, puff=0.1)
    f.mantle(wool('#6a7a44'), r=0.09, drop=0.05, points=7, jag=0.02)

    def tag(p, d, n):
        d = norm(add(d, (f.rnd.uniform(-0.28, 0.28), 0, 0)))
        w, h = 0.014 * k * f.rnd.uniform(0.85, 1.2), 0.046 * k * f.rnd.uniform(0.85, 1.2)
        return kit.aim_flat(kit.plate([(-w, 0.01 * k), (-w * 0.5, 0), (w * 0.5, 0), (w, 0.01 * k), (w, h), (-w, h)], 0.0042 * k), d, p, kit.cross(d, n))
    papers = [paint(c, 'cloth', edge=0.45, wash=0.7) for c in ('#efe4c4', '#e0cfa0', '#d8c8b0')]
    shingle(f, lambda u, v: fn(0.04 + 0.92 * u, v), tag, papers, rows=6, n=19, v0=0.2, v1=0.9, weights=f.robe_w, detail=3.6)
    # words on them, too small to read: baked only
    ink = []
    for o in [p['obj'] for p in f.fig.parts if p['mat'] in papers][:3]:
        for q in o.data.polygons:
            if len(q.vertices) >= 3 and q.area > (0.012 * k) ** 2:
                c = kit.F(q.center)
                nn = kit.F(q.normal)
                if nn[0] * c[0] + nn[2] * c[2] < 0:
                    continue
                s = norm(kit.cross((0, 1, 0), nn))
                ink.append(limb(add(add(c, mul(nn, 0.0012 * k)), mul(s, -0.007 * k)), add(add(c, mul(nn, 0.0012 * k)), mul(s, 0.007 * k)), 0.0013 * k, 0.0013 * k, seg=4, rings=2))
    if ink:
        f.fig.add(kit.join(ink, 'ink'), paint('#3a2a20', 'paint'), weights=f.robe_w, detail=0)
    f.belt('#a8905a', None)
    # threads on his fingers, a label between them that he is reading
    h = J['handR']
    c = add(h, (0.0, 0.055 * k, 0.018 * k))
    f.fig.add(box(c, (0.05 * k, 0.085 * k, 0.005 * k), (-0.2, 0.3, 0.1), bevel=0.0015 * k), papers[0], 'itemR', detail=0.7)
    f.fig.add(kit.join([limb(add(c, (-0.017 * k, y * k, 0.006 * k)), add(c, ((0.016 - 0.008 * (i % 2)) * k, y * k, 0.001 * k)), 0.0017 * k, 0.0017 * k, seg=4, rings=2) for i, y in enumerate((0.028, 0.014, 0.0, -0.014, -0.026))], 'lines'), paint('#3a2a20', 'paint'), 'itemR', detail=0)
    f.fig.add(kit.join([ring(add(h, (0, y * k, 0.006 * k)), 0.0285 * k, 0.0032 * k, seg=16, rseg=5) for y in (-0.012, 0.002)], 'threads'), paint('#b8432c', 'cloth'), 'itemR', detail=0.5)
    # the shoe
    s = add(J['handL'], (-0.012 * k, 0.03 * k, 0.03 * k))
    shoe = kit.fuse([limb(add(s, (0, 0.006 * k, -0.018 * k)), add(s, (0, 0.002 * k, 0.034 * k)), 0.0175 * k, 0.0165 * k), ball(add(s, (0, 0.016 * k, -0.02 * k)), 0.021 * k, sub=3)], 0.0026 * k, 1)
    f.fig.add(shoe, f.leather('#b8432c'), 'itemL', detail=1.2)
    f.fig.add(kit.join([ring(add(s, (0, 0.033 * k, -0.02 * k)), 0.0165 * k, 0.0045 * k, seg=16, rseg=6), box(add(s, (0, 0.022 * k, 0.01 * k)), (0.022 * k, 0.006 * k, 0.01 * k), (-0.5, 0, 0), bevel=0.001 * k)], 'top'), paint('#efe4c4', 'cloth'), 'itemL', detail=0.6)
    f.done()


def beekeeper():
    """Round and unhurried under a broad plaited hat, its net thrown back: a straw hive on her back with the bees still
    about it, the smoker in one hand and a pot of dark honey in the other."""
    f = delver('beekeeper', 0.75, 0.37, skin='#c08a5c', broad=1.18, portrait=(0.8, 0.8, -16), armR=(-0.5, 0.45), foreR=(-1.3, 0.12), armL=(-0.6, 0.42), foreL=(-1.6, -0.15), greeting=greet('L', 0.2, 0.1), motion=dict(heavy=0.35, cadence=1.4))
    J, k = f.J, f.k
    f.hands('fist', 'fist', 1.05)
    soft_face(f, '#5a3a1a', r=0.07, age=0.2, jaw=1.0, chin=0.85, nose=0.8, nose_w=1.1, cheek=0.95, jowl=0.95, brows='#5a3a1c', lips='#a84e40')
    P, r = f.P, f.r
    f.hair('#6a4422', 'tied', 0.5)
    reed_hat(f, '#d8b260', brim=2.0, crown=0.85, y=0.56, rim=HONEY)
    net = lambda u, v: (lambda a, R: P(math.sin(a) * R, 0.62 - 0.1 * v * abs(math.cos(a)) - 1.85 * v ** 1.15, math.cos(a) * R - 0.06))(math.pi + (u - 0.5) * 2 * 1.1, 1.97 - 0.2 * v + 0.08 * math.sin(u * 40) * v)
    f.fig.add(sheet(net, 44, 12, r * 0.05, 'net'), linen('#cfc6a2', dirt=0), 'head', detail=1.1)
    f.fig.add(netting(net, 22, 9, r * 0.032, 0.35), paint('#7a6a48', 'cloth'), 'head', detail=0)
    f.robe(linen('#d49a34'), sleeves=False, flare=1.15, folds=8, width=1.1, hem=0.03 * k, trim='#8a5a24', trim_kind='cloth')
    f.sleeves(linen('#d49a34'), to=0.66, r=1.18, puff=0.3)
    apron(f, '#8e6a42', 0.14 * k, 'cloth', wide=0.8, bib=0.42, straps='#5a4024', pocket=False, over=lambda a, y: on_robe(f, f.robe_fn, a, y))
    backpack_straps(f, '#5a4024')
    # the hive: coils of straw, a little door, honey run down from it
    zc = J['chest'][2] - f.sw * 0.98 - 0.09 * k
    y0 = J['waist'][1] - 0.03 * k
    dome = [(0.122, 0.0), (0.13, 0.06), (0.128, 0.13), (0.112, 0.195), (0.08, 0.245), (0.036, 0.272), (0.0, 0.278)]
    straw = paint('#d0a04e', 'wood', edge=0.7, wash=1.0, vary=0.12, scale=1.5)
    f.fig.add(lathe([(0, 0)] + dome, c=(0, 0, 0), seg=34), straw, 'torso', detail=1.3)
    kit.transform(f.fig.parts[-1]['obj'], scale=k, at=(0, y0, zc))
    R = lambda y: kit.curve([(h, q) for q, h in dome], y)
    f.fig.add(kit.join([ring((0, y0 + y * k, zc), R(y) * k, 0.0125 * k, seg=36, rseg=7) for y in [0.012 + 0.0225 * i for i in range(11)]] + [ball((0, y0 + 0.285 * k, zc), 0.018 * k, sub=2)], 'coils'), straw, 'torso', detail=2.0)
    door = (0, y0 + 0.07 * k, zc - 0.137 * k)
    f.fig.add(ball(door, 0.027 * k, sq=(1.1, 0.9, 0.3), sub=2), paint('#1c120a', 'paint'), 'torso', detail=0.4)
    f.fig.add(kit.join([tube([add(door, (x * k, -0.012 * k, -0.004 * k)), add(door, (x * 1.2 * k, -(0.03 + L * 0.4) * k, -0.006 * k)), add(door, (x * 1.2 * k, -(0.03 + L) * k, 0.002 * k))], [0.007 * k, 0.0085 * k, 0.011 * k], seg=8) for x, L in ((-0.014, 0.035), (0.002, 0.06), (0.016, 0.025))], 'honey'), resin(), 'torso', detail=0.6)
    f.fig.add(box((0, y0 - 0.012 * k, zc + 0.006 * k), (0.25 * k, 0.018 * k, 0.24 * k), bevel=0.005 * k), paint('#7a5638', 'wood'), 'torso', detail=0.7)
    bees(f, [(math.sin(a) * R(y) * 1.14 * k, y0 + y * k, zc + math.cos(a) * R(y) * 1.14 * k) for a, y in ((3.6, 0.13), (2.6, 0.2), (2.75, 0.06), (4.2, 0.21), (1.75, 0.12), (4.6, 0.09))], 'torso')
    bees(f, [P(1.3, 0.72, 1.0), P(-0.95, 1.2, 0.5)], 'head')
    # the smoker
    h = J['handR']
    c = add(h, (0, 0.0, 0.055 * k))
    tin = paint('#8a8478', 'metal', rough=0.4)
    f.fig.add(lathe([(0, -0.055 * k), (0.032 * k, -0.055 * k), (0.032 * k, 0.03 * k), (0.026 * k, 0.045 * k), (0.012 * k, 0.07 * k), (0.009 * k, 0.09 * k), (0, 0.09 * k)], c=c, rot=(0.25, 0, 0), seg=20), tin, 'itemR', detail=1.2)
    f.fig.add(kit.join([box(add(h, (0, y * k, 0.008 * k)), (0.05 * k, 0.011 * k, 0.03 * k), (0.25, 0, 0), bevel=0.003 * k) for y in (-0.05, -0.033, 0.035)], 'bellows'), f.leather('#5a3420'), 'itemR', detail=0.6)
    # the honey
    g = add(J['handL'], (-0.01 * k, 0.012 * k, 0.03 * k))
    jar(f, g, 0.1 * k, 0.046 * k, 'itemL', glass('#d8801e', 0.55), cork='#e8dcb8', neck=0.62, detail=1.2)
    f.done()


def boughwarden():
    """Highbough keeps the old rules, and she keeps Highbough: tall, dark, a helmet of bark that
    still puts out leaves, more of them laid like scales down her coat, and a staff that has never quite stopped growing, with the blue light hung in it."""
    f = delver('boughwarden', 0.88, 0.34, skin='#5e4030', broad=0.98, cape=(0.8, -0.08), tall=1.06, portrait=(0.79, 0.7, -16), armR=(-0.7, 0.42), foreR=(-1.3, 0.16), armL=(-0.1, 0.36), foreL=(-0.7, -0.25), greeting=greet('L', 0.14, 0.2), motion=dict(attack='thrust', heavy=0.2))
    J, k = f.J, f.k
    f.body(arm=0.98, leg=0.95, belly=0.82, muscle=0.7, legs=False, hands=('fist', 'open'))
    soft_face(f, '#5a7a2a', age=0.5, jaw=0.88, chin=1.05, nose=1.0, nose_w=1.05, brow=0.7, cheek=0.9, lid=0.02, brows='#e6e2d8', lips='#7a3a30')
    P, r = f.P, f.r
    f.hair('#e6e2d8', 'short', 0.6)
    # the helmet: bark, a ridge of leaves over it, two twigs still growing
    twig = paint('#8a6a42', 'wood', edge=0.7)
    gear.cap(f, bark('#7a5a38'), rim=paint('#c08a4a', 'metal', rough=0.35, edge=0.9), y=0.42, h=1.2, w=1.12, nasal=True)
    f.fig.add(kit.join([leaf(P(q * 0.1, 0.98 + 0.62 * math.cos(a), 0.95 * math.sin(a) - 0.1), norm((q * 0.35, math.cos(a) * 0.9 + 0.25, math.sin(a) - 0.7)), r * 0.75, r * 0.2, (q, 0.2, 0)) for a in (0.75, 0.3, -0.15, -0.6, -1.05) for q in (-1, 1)], 'crest'), paint('#6a9038', 'cloth', edge=0.7, wash=0.85), 'head', detail=1.2)
    f.fig.add(kit.join([tube([P(q * 1.0, 0.75, 0.0), P(q * 1.4, 1.05, 0.0), P(q * 1.45, 1.6, -0.1), P(q * 1.25, 2.0, -0.1)], [r * 0.12, r * 0.1, r * 0.07, r * 0.012], seg=8) for q in (-1, 1)] + [tube([P(q * 1.42, 1.2, -0.02), P(q * 1.7, 1.45, 0.1), P(q * 1.75, 1.75, 0.1)], [r * 0.07, r * 0.055, r * 0.01], seg=7) for q in (-1, 1)], 'twigs'), twig, 'head', detail=1.0)
    f.trousers('#4a4a30')
    f.boots('#4a3420', high=0.9, fold='#8a6a42')
    f.vest(bark('#6a5a34'), long=0.4, w=1.02, collar=True)
    one = leaf_one(f, 0.072, 0.021)
    greens = ['#4f7a34', '#6a9038', '#3a6432', '#8a9a3c']
    y1, y0, z = J['shoulderL'][1] + 0.0 * k, J['waist'][1] - 0.02 * k, J['chest'][2]

    def chest(u, v):
        a = (u - 0.5) * TAU
        y = y1 + (y0 - y1) * v
        R = f.on_chest(a, y, 1.05)
        return R
    shingle(f, chest, one, greens, rows=6, n=20, v0=0.08, v1=0.98, detail=2.6)
    kilt = f.loincloth(bark('#5a5030'), long=0.2, tatter=0.2, w=1.12, belt=None, y=0.01)
    shingle(f, kilt, leaf_one(f, 0.08, 0.023), greens, rows=3, n=20, v0=0.1, v1=0.72, weights=skirt_weights(J, 0.6), detail=2.0)
    for s, q in (('L', 1), ('R', -1)):  # three great leaves on each shoulder
        c = J['shoulder' + s]
        f.fig.add(kit.join([leaf(add(c, (-q * 0.03 * k, (0.042 - 0.006 * i) * k, (0.03 - 0.03 * i) * k)), norm((q, -0.42 - 0.12 * i, 0.35 - 0.35 * i)), 0.125 * k, 0.034 * k, (0, 1, 0)) for i in range(3)], 'shoulder'), paint(greens[1], 'cloth', edge=0.7, wash=0.85), 'torso', detail=0.9)
    f.belt('#4a3420', MOSSY)
    f.cape(wool('#4e6034'), long=0.85, tatter=0.45, w=1.05, clasp='bronze')
    f.bracers('#6a4a30', 'leather', t=(0.35, 0.92))
    # the staff: alive at the top
    L = 1.12 * k
    top = L * (1 - f.grip_at(L))
    f.staff([(tube([(0, -f.grip_at(L) * L, 0), (0.008 * k, -0.2 * k, 0), (0, 0, 0), (-0.008 * k, 0.18 * k, 0), (0.0, top, 0)], [0.012 * k, 0.0145 * k, 0.0135 * k, 0.015 * k, 0.0125 * k], seg=11), twig, 1.2)], tilt=(0.0, 0, 0))
    e = add(J['handR'], (0, top - 0.01 * k, 0))
    boughs = [tube([e, add(e, (0.0, 0.06 * k, 0.02 * k)), add(e, (0, 0.085 * k, 0.075 * k)), add(e, (0, 0.06 * k, 0.12 * k))], [0.0125 * k, 0.011 * k, 0.008 * k, 0.003 * k], seg=8), tube([add(e, (0, 0.02 * k, 0)), add(e, (-0.04 * k, 0.07 * k, -0.01 * k)), add(e, (-0.05 * k, 0.14 * k, 0))], [0.009 * k, 0.007 * k, 0.001 * k], seg=7), tube([add(e, (0, 0.04 * k, 0.01 * k)), add(e, (0.03 * k, 0.1 * k, -0.02 * k)), add(e, (0.03 * k, 0.17 * k, -0.02 * k))], [0.009 * k, 0.006 * k, 0.001 * k], seg=7)]
    f.fig.add(kit.join(boughs, 'boughs'), twig, 'itemR', detail=1.1)
    f.fig.add(kit.join([leaf(add(e, (x * k, y * k, z * k)), norm(d), 0.062 * k, 0.018 * k) for x, y, z, d in ((-0.05, 0.13, 0, (-0.5, 1, 0.2)), (-0.045, 0.1, 0, (-1, 0.3, 0.4)), (0.03, 0.16, -0.02, (0.4, 1, 0.2)), (0.03, 0.12, -0.02, (1, 0.3, 0.3)), (0, 0.08, 0.06, (0.3, 1, 0.3)), (-0.03, 0.07, 0, (-0.8, 0.8, -0.3)))], 'leaves'), paint('#7a9a3c', 'cloth', edge=0.7), 'itemR', detail=1.0)
    lamp = add(e, (0, 0.05 * k, 0.118 * k))
    f.fig.add(kit.join([ring(add(lamp, (0, -0.035 * k, 0)), 0.024 * k, 0.0042 * k, seg=20, rseg=6), ring(add(lamp, (0, -0.105 * k, 0)), 0.024 * k, 0.0042 * k, seg=20, rseg=6)] + [tube([lamp, add(lamp, (math.cos(a) * 0.024 * k, -0.035 * k, math.sin(a) * 0.024 * k)), add(lamp, (math.cos(a) * 0.036 * k, -0.07 * k, math.sin(a) * 0.036 * k)), add(lamp, (math.cos(a) * 0.024 * k, -0.105 * k, math.sin(a) * 0.024 * k)), add(lamp, (0, -0.125 * k, 0))], 0.0038 * k, seg=5) for a in [i / 5 * TAU for i in range(5)]], 'cage'), twig, 'itemR', detail=1.3)
    f.fig.add(lathe([(0, -0.042 * k), (0.02 * k, -0.05 * k), (0.029 * k, -0.07 * k), (0.02 * k, -0.092 * k), (0, -0.1 * k)], c=lamp, seg=16), paint(GLOW, 'glow', emit=1.4), 'itemR', detail=0.8)
    f.done()


def toadcatcher():
    """Fourteen, wet to the thigh and never sorry: a long-handled net, a basket that croaks, and the best toad he ever
    caught sitting on his hat, because it likes it there."""
    f = delver('toadcatcher', 0.63, 0.3, skin='#c8946a', broad=0.88, portrait=(0.8, 0.74, -16), tall=0.76, armR=(-0.7, 0.42), foreR=(-1.3, 0.2), armL=(-0.2, 0.42), foreL=(-1.0, -0.2), greeting=greet('L', 0.12, 0.2), motion=dict(cadence=2.2, attack='sweep'))
    J, k = f.J, f.k
    f.body(arm=0.82, leg=0.85, belly=0.82, muscle=0.35, legs=False, hands=('fist', 'open'))
    soft_face(f, '#5a6a2a', r=0.064, age=0.0, jaw=0.92, chin=0.75, nose=0.65, brow=0.35, cheek=0.75, eye=1.3, lid=0.06, brows='#8a5a2a', lips=None)
    P, r = f.P, f.r
    f.hair('#a06a30', 'short', 1.15)
    f.fig.add(kit.join([ball(P(q * x, y, z), r * 0.03, sub=1) for q in (-1, 1) for x, y, z in ((0.34, -0.2, 0.93), (0.48, -0.26, 0.86), (0.58, -0.16, 0.8))], 'freckles'), paint('#a0643c', 'paint'), 'head', detail=0.4)
    gear.hat(f, '#6a6a38', brim=1.7, crown=0.55, sag=-0.1, wave=0.09, seed=5, y=0.55, band='#4a3420')
    toad(f, P(0.0, 1.05, -0.05), r * 1.55, 'head', 0.3)
    cloth = bark('#a08454')
    f.trousers('#5a5236')
    waders = oilskin('#4a4630')
    f.boots(waders, high=0.98)
    for s in 'LR':
        a, b = J['kneeL' if s == 'L' else 'kneeR'], J['hip' + s]
        f.fig.add(band(a, b, -0.12, 0.45, f.leg_r * 1.12, f.leg_r * 1.42), waders, 'leg' + s, detail=0.9)
    f.vest(cloth, long=0.4, w=1.06, laces='#4a3420', tatter=0.1)
    f.loincloth(cloth, long=0.11, tatter=0.4, w=1.06, belt=None, y=0.01)
    f.belt('#4a3420', None)
    scarf(f, MOSS, tail=0.1, turns=1)
    # the net, its bag blown back by the walking
    L = 1.06 * k
    top = L * (1 - f.grip_at(L))
    f.staff([(limb((0, -f.grip_at(L) * L, 0), (0, top, 0), 0.011 * k, 0.0105 * k, seg=11), paint('#a08050', 'wood', edge=0.7), 1.0)], tilt=(0.0, 0, 0))
    e = add(J['handR'], (0, top + 0.075 * k, 0.0))
    R = 0.086 * k
    f.fig.add(ring(e, R, 0.0075 * k, rot=(HALF, 0, 0), seg=30, rseg=7), paint('#a08050', 'wood', edge=0.7), 'itemR', detail=1.0)
    sock = lambda u, v: add(e, (math.sin(u * TAU) * R * (1 - v ** 2.4) ** 0.5, math.cos(u * TAU) * R * (1 - v ** 2.4) ** 0.5 - 0.085 * k * v ** 1.6, -0.15 * k * v))
    f.fig.add(sheet(lambda u, v: sock(u, v * 0.99), 30, 12, 0.005 * k, 'bag'), linen('#8a9060', dirt=0), 'itemR', detail=1.2)
    f.fig.add(netting(lambda u, v: add(e, mul(kit.sub(sock(u, v * 0.99), e), 1.03)), 16, 9, 0.0028 * k, 0.4), paint('#dcd8ac', 'cloth'), 'itemR', detail=0)
    # the basket at his hip, its lodgers looking out
    c = round_waist(f, 1.25, -0.115, 1.45)
    strap(f, '#4a3420', -1, add(c, (0, 0.07 * k, 0)))
    basket(f, c, 0.056 * k, 0.082 * k, 'hips', '#a8844a', sq=0.85)
    toad(f, add(c, (0.0, 0.055 * k, 0.008 * k)), 0.06 * k, 'hips', 0.9, '#5a8a4a')
    f.done()


def rootsinger():
    """The oldest person in the Greendeep, no taller than a child, and blind: hair like roots down to the ground, fungi on
    her shoulders that nobody planted, and the long horn she sings to the trees with."""
    f = delver('rootsinger', 0.6, 0.36, skin='#a87a58', broad=0.98, hunch=0.075, headY=0.545, portrait=(0.77, 0.86, 16), armR=(-0.75, 0.4), foreR=(-1.65, 0.0), armL=(-0.55, 0.42), foreL=(-1.35, -0.3), greeting=greet('L', 0.16, 0.0), motion=dict(cadence=1.1))
    J, k = f.J, f.k
    f.hands('fist', 'open', 1.05)
    soft_face(f, '#cfdcd8', r=0.066, age=1.2, jaw=0.92, chin=1.15, nose=1.35, nose_w=1.05, cheek=1.05, jowl=0.85, mouth=0.8, lid=-0.01, brows='#dcd8c6', lips='#9a6a58')
    P, r = f.P, f.r
    white = '#d8d4bc'
    f.hair(white, 'short', 0.7)
    n, y0 = J['neck'], 0.012 * k
    locks = []
    for i in range(19):
        a = 1.0 + (TAU - 2.0) * i / 18
        e = f.rnd.uniform(-0.1, 0.1)
        s0, s1 = f.sw * 1.05, f.sw * 1.35
        end = 0.02 * k + 0.16 * k * max(0, math.cos(a)) + f.rnd.uniform(0, 0.03) * k
        locks.append(tube([P(math.sin(a) * 0.9, 0.35, math.cos(a) * 0.92 - 0.12), P(math.sin(a) * 1.12, -0.45, math.cos(a) * 1.15 - 0.2), (math.sin(a) * s0, J['shoulderL'][1] - 0.02 * k, n[2] * 0.8 + math.cos(a) * s0), (math.sin(a + e) * s1, J['hip'][1], math.cos(a + e) * s1), (math.sin(a - e) * s1 * 1.25, 0.12 * k, math.cos(a - e) * s1 * 1.25), (math.sin(a) * s1 * 1.45, end, math.cos(a) * s1 * 1.5)], [r * 0.2, r * 0.26, r * 0.25, r * 0.22, r * 0.17, r * 0.03], seg=7, samples=4))
    top = P(0, -0.6, 0)[1]
    f.fig.add(kit.join(locks, 'locks'), paint(white, 'fur', grain=0.8, edge=0.5, vary=0.1), weights=lambda p: {'head': 1} if p[1] > top else {'torso': 1} if p[1] > J['hip'][1] else {'hips': 1}, detail=3.0)
    f.robe(bark('#6e5236'), flare=1.05, folds=7, cuff=0.062, hang=0.07, width=1.04, tatter=0.25, hem=0.015 * k)
    f.mantle(paint(MOSS, 'fur', edge=0.6, grain=1.0), r=0.12, drop=0.075, points=9, jag=0.02, gap=0.5)
    toadstools(f, [((x * k, J['shoulderL'][1] + y * k, J['chest'][2] + z * k), d, h * k) for x, y, z, d, h in ((0.085, 0.02, 0.03, (0.4, 1, 0.3), 0.065), (0.115, 0.0, 0.0, (0.8, 1, 0), 0.05), (0.07, 0.022, -0.03, (0.2, 1, -0.3), 0.055), (-0.095, 0.015, 0.01, (-0.5, 1, 0.1), 0.06), (-0.12, -0.012, 0.035, (-0.9, 0.9, 0.3), 0.045))], GLOW, emit=1.2)
    f.beads('#e0962a', n=9, r=0.0135, drop=0.075, kind='gem', big=True)
    # the horn: a hollow root, from her lips to the ground before her and up again
    h = J['handR']
    lip = P(-0.1, -0.52, 1.5)
    mouth = (-0.3 * k, 0.17 * k, 0.33 * k)
    path = [lip, lerp(lip, h, 0.55), h, add(h, (-0.03 * k, -0.12 * k, 0.045 * k)), (h[0] - 0.05 * k, 0.075 * k, h[2] + 0.075 * k), (h[0] - 0.1 * k, 0.045 * k, h[2] + 0.12 * k), (-0.26 * k, 0.085 * k, 0.29 * k), mouth]
    wood = paint('#8a6440', 'wood', edge=0.75, wash=1.0)
    f.fig.add(tube(path, [0.009 * k, 0.012 * k, 0.016 * k, 0.021 * k, 0.027 * k, 0.034 * k, 0.046 * k, 0.066 * k], seg=16, samples=6), wood, 'itemR', detail=2.2)
    d = norm(kit.sub(path[-1], path[-2]))
    f.fig.add(kit.aim(ring((0, 0, 0), 0.066 * k, 0.0095 * k, seg=24), d, mouth), wood, 'itemR', detail=0.7)
    f.fig.add(kit.aim(lathe([(0, 0.002 * k), (0.06 * k, 0.004 * k), (0, -0.004 * k)], seg=20), d, add(mouth, mul(d, 0.012 * k))), paint('#1c120a', 'paint'), 'itemR', detail=0.4)
    f.fig.add(kit.join([tube([path[i], add(path[i], (x * k, y * k, z * k)), add(path[i], (x * 1.8 * k, y * 0.4 * k, z * 1.8 * k))], [0.009 * k, 0.006 * k, 0.001 * k], seg=6) for i, x, y, z in ((3, 0.03, 0.02, 0.01), (4, -0.035, 0.03, 0.0), (5, 0.03, 0.03, 0.03), (3, -0.03, 0.03, -0.01))], 'rootlets'), wood, 'itemR', detail=0.7)
    f.fig.add(kit.join([band(path[1], path[2], t, t + 0.18, 0.0175 * k, 0.0185 * k) for t in (0.1, 0.5)], 'rings'), resin(), 'itemR', detail=0.4)
    f.done()


DEEP = dict(sawyer=sawyer, herbwife=herbwife, forgetter=forgetter, beekeeper=beekeeper, boughwarden=boughwarden, grafter=grafter, toadcatcher=toadcatcher, rootsinger=rootsinger)
