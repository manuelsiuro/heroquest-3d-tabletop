"""The people of the Amber Waste (src/content/world/regions/dunes): sun-bleached linen in loose layers, stiff-brimmed
sun hats with a cloth down the neck, and glass, blown there and worn, carried and drunk from. A copper band on the base.
"""

import functools
import math

from families import hafted
from families.shapes import band, chain
from figures.traders import apron, face, greet, strap
from figures.villagers import villager
from figures.wares import TAU, glass, jar, linen, pendants, reed_hat, round_waist, scarf, shingle, soft_face, stole, sun_hat, tail_braid
from lib import kit
from lib.kit import add, ball, box, lathe, lerp, limb, mul, norm, ring, sheet, tube
from lib.mats import paint
from recipes.rogues_06 import patchwork

HALF = math.pi / 2
COPPER = '#c0683a'
FLAX = '#e2d3ae'
RUST = '#b5562c'
TURQUOISE = '#2f9aa0'
AMBER = '#d8952e'
waster = functools.partial(villager, band=COPPER)


def waterseller():
    """A yoke of glass jars across her shoulders, the water in them blue, and a cup held out: it is sold by the cup."""
    f = waster('waterseller', 0.79, 0.37, skin='#8c5a3c', broad=0.98, portrait=(0.79, 0.78, -10), armR=(-0.75, 0.36), foreR=(-1.6, 0.1), armL=(-0.35, 0.75), foreL=(-2.5, 0.35), greeting=greet('R', 0.2, 0.25))
    J, k = f.J, f.k
    f.hands('fist', 'fist', 0.95)
    soft_face(f, '#3a2414', nose_w=1.0, brows='#1c1410', lips='#8a3a30')
    f.hair('#1c1614', 'short', 1.0)
    sun_hat(f, FLAX, brim=2.0, fall=1.45, band_=TURQUOISE, fall_color='#3f8f98')
    f.robe(linen(FLAX), trim=TURQUOISE, trim_kind='cloth', flare=0.85, folds=9, sleeves=False, hem=0.03 * k, width=1.0)
    f.sleeves(linen(FLAX), to=0.5, r=1.05, puff=0.3)
    stole(f, TURQUOISE, long=0.5, trim=AMBER)
    f.belt('#7a4a28', COPPER)
    f.beads('#e0a03a', n=11, r=0.0105, drop=0.05, kind='gem')
    # the yoke
    y, z = J['shoulderL'][1] + 0.062 * k, J['chest'][2] - 0.036 * k
    X = 0.3 * k
    path = [(-X, y - 0.012 * k, z), (-X * 0.5, y + 0.012 * k, z), (0, y + 0.004 * k, z - 0.014 * k), (X * 0.5, y + 0.012 * k, z), (X, y - 0.012 * k, z)]
    f.fig.add(tube(path, [0.0105 * k, 0.016 * k, 0.02 * k, 0.016 * k, 0.0105 * k], seg=10), paint('#8a5a34', 'wood', edge=0.7), 'torso', detail=1.2)
    f.fig.add(kit.join([band((q * X * 0.9, y - 0.02 * k, z), (q * X * 1.0, y - 0.02 * k, z), 0, 1, 0.016 * k, 0.016 * k) for q in (-1, 1)], 'ends'), paint(COPPER, 'metal'), 'torso', detail=0.4)
    water, cord = glass('#4ab4cc', 0.22), f.leather('#4a2e1c')
    for q in (-1, 1):
        for x, h, r, drop in ((0.96, 0.15, 0.056, 0.13), (0.66, 0.115, 0.043, 0.1)):
            top = (q * X * x, y - 0.012 * k, z)
            c = add(top, (0, -(drop + h) * k, 0))
            jar(f, c, h * k, r * k, 'torso', water, detail=1.1)
            hoop = add(c, (0, h * 0.6 * k, 0))
            f.fig.add(kit.join([ring(hoop, r * 0.98 * k, 0.0045 * k, seg=20, rseg=5)] + [tube([add(hoop, (math.sin(a) * r * k, 0, math.cos(a) * r * k)), top], 0.0032 * k, seg=5, samples=1) for a in (0.5, 2.6, 4.7)], 'cords'), cord, 'torso', detail=0.6)
    # the cup held out, and the measure's chain to her belt
    c = add(J['handR'], (0, 0.02 * k, 0.012 * k))
    f.fig.add(lathe([(0, -0.012 * k), (0.016 * k, -0.012 * k), (0.02 * k, 0.0), (0.03 * k, 0.05 * k), (0.026 * k, 0.05 * k), (0.022 * k, 0.034 * k), (0, 0.034 * k)], c=c, seg=20), water, 'itemR', detail=1.2)
    f.fig.add(ring(add(c, (0, 0.049 * k, 0)), 0.028 * k, 0.0035 * k, seg=22, rseg=6), paint(COPPER, 'metal', rough=0.3), 'itemR', detail=0.7)
    pendants(f, [round_waist(f, a, -0.02, 1.06) for a in (-0.95, -0.7, -0.45)], lambda p: lathe([(0, -0.03 * k), (0.012 * k, -0.03 * k), (0.017 * k, 0.0), (0.014 * k, 0.0), (0, -0.02 * k)], c=p, seg=12), paint(COPPER, 'metal', rough=0.32), long=0.03)
    f.done()


def wellwarden():
    """She sounds the wells: tall, dark, past sixty, under a wide plaited hat; the notched rod she measures the water with
    stands taller than she does, the well's great key on her breast, a bucket in her other hand."""
    f = waster('wellwarden', 0.85, 0.34, skin='#6a4632', broad=0.95, portrait=(0.84, 0.68, -14), armR=(-0.7, 0.42), foreR=(-1.3, 0.16), armL=(-0.15, 0.36), foreL=(-0.7, 0.0), greeting=greet('L', 0.2, 0.2))
    J, k = f.J, f.k
    f.hands('fist', 'fist', 0.98)
    soft_face(f, '#2a1a10', age=0.6, jaw=0.86, chin=1.0, nose=1.05, nose_w=1.05, cheek=0.85, lid=0.02, brows='#c9c4b8', lips='#7a3a30')
    f.hair('#c9c4b8', 'short', 0.8)
    reed_hat(f, '#d0a858', brim=2.3, crown=0.72, y=0.48, rim=RUST)
    teal = linen('#2f7078')
    f.robe(teal, trim=AMBER, trim_kind='cloth', flare=0.8, folds=8, sleeves=False, hem=0.03 * k, open_front=0.3, under=FLAX)
    f.sleeves(teal, to=0.6, r=1.08, puff=0.25)
    f.mantle(linen(FLAX), r=0.105, drop=0.07, points=9, jag=0.01)
    f.belt('#7a4a28', COPPER)
    # the key of the wells
    copper = paint(COPPER, 'metal', rough=0.32)
    y, z = lerp(J['waist'], J['shoulderL'], 0.62)[1], J['chest'][2] + f.sw * 1.14
    f.fig.add(chain([(-f.sw * 0.55, J['shoulderL'][1] + 0.03 * k, z - f.sw * 0.5), (-f.sw * 0.2, y + 0.05 * k, z), (0, y + 0.025 * k, z), (f.sw * 0.2, y + 0.05 * k, z), (f.sw * 0.55, J['shoulderL'][1] + 0.03 * k, z - f.sw * 0.5)], 0.02 * k, 0.012 * k, 0.0034 * k), copper, 'torso', detail=0.7)
    f.fig.add(kit.join([ring((0, y, z), 0.02 * k, 0.006 * k, rot=(HALF, 0, 0), seg=20, rseg=7), limb((0, y - 0.022 * k, z), (0, y - 0.105 * k, z + 0.004 * k), 0.0065 * k, 0.0065 * k, seg=8)] + [box((0.013 * k, y - yy * k, z + 0.004 * k), (0.026 * k, 0.013 * k, 0.009 * k), bevel=0.002 * k) for yy in (0.078, 0.1)], 'key'), copper, 'torso', detail=1.2)
    # the rod: a hand's breadth red, a hand's breadth white
    L = 1.16 * k
    foot = -f.grip_at(L) * L
    f.staff(hafted.shaft(foot, foot + L, 0.012 * k, '#e4d8b8', wrap='#7a4a28', collars=()), tilt=(0.0, 0, 0))
    h = J['handR']
    f.fig.add(kit.join([band(add(h, (0, foot + (0.07 + 0.13 * i) * k, 0)), add(h, (0, foot + (0.135 + 0.13 * i) * k, 0)), 0, 1, 0.0135 * k, 0.0135 * k, seg=14) for i in range(8) if not 2 < i < 5], 'marks'), paint(RUST, 'paint', edge=0.6, dirt=0.3), 'itemR', detail=0.9)
    e = add(h, (0, foot + L, 0))
    f.fig.add(kit.join([ring(add(e, (0, 0.02 * k, 0)), 0.021 * k, 0.0055 * k, rot=(HALF, 0, 0), seg=18, rseg=6), lathe([(0, -0.045 * k), (0.012 * k, -0.02 * k), (0.0135 * k, 0.0), (0, 0.01 * k)], c=add(e, (0.0, -0.05 * k, 0.032 * k)), seg=14), tube([add(e, (0, 0.004 * k, 0.004 * k)), add(e, (0, -0.01 * k, 0.03 * k)), add(e, (0, -0.045 * k, 0.032 * k))], 0.0035 * k, seg=5)], 'bob'), copper, 'itemR', detail=0.9)
    # the bucket, wet inside
    b = add(J['handL'], (0, -0.2 * k, 0.01 * k))
    f.fig.add(lathe([(0, 0), (0.05 * k, 0), (0.066 * k, 0.1 * k), (0.058 * k, 0.1 * k), (0.052 * k, 0.07 * k), (0, 0.07 * k)], c=b, seg=26), paint('#9a6a3e', 'wood', edge=0.7), 'itemL', detail=1.2)
    f.fig.add(kit.join([ring(add(b, (0, yy * k, 0)), r * k, 0.0048 * k, seg=26, rseg=6, flat=1.7) for yy, r in ((0.018, 0.0545), (0.08, 0.064))] + [tube([add(b, (q * 0.064 * k, 0.095 * k, 0)) if q else add(J['handL'], (0, 0.0, 0)) for q in (-1, 0, 1)], 0.005 * k, seg=7)], 'hoops'), copper, 'itemL', detail=0.9)
    f.fig.add(lathe([(0, 0.082 * k), (0.056 * k, 0.081 * k), (0, 0.074 * k)], c=b, seg=20), glass('#4ab4cc', 0.3), 'itemL', detail=0.4)
    f.done()


def glasswright():
    """Bald, bare-armed and burnt brown by his own furnace: smoked goggles pushed up on his brow, a scorched apron, and a
    bubble of glass still glowing at the end of the pipe."""
    f = waster('glasswright', 0.82, 0.36, skin='#a86a44', broad=1.16, portrait=(0.83, 0.72, -18), stance=0.02, armR=(-0.55, 0.45), foreR=(-1.55, 0.1), armL=(-0.45, 0.5), foreL=(-1.3, -0.35), greeting=greet('L', 0.16, 0.3), motion=dict(heavy=0.3, attack='sweep'))
    J, k = f.J, f.k
    f.body(arm=1.14, leg=1.0, belly=0.88, muscle=0.95, neck=1.1, legs=False, hands=('fist', 'fist'))
    face(f, '#4a2e18', age=0.25, jaw=1.0, chin=1.05, nose=1.15, nose_w=1.1, brow=1.1, cheek=0.9, jowl=0.85, brows='#1c1410')
    P, r = f.P, f.r
    f.beard('#1c1614', 0.3, width=0.95)
    strap_, glassy = f.leather('#3a2416'), paint('#2a3a3c', 'gem', rough=0.06, emit=0.0)
    f.fig.add(ring(P(0, 0.52, -0.06), r * 1.0, r * 0.09, rot=(-0.12, 0, 0), sq=1.05, seg=34, flat=1.8), strap_, 'head', detail=0.8)
    f.fig.add(kit.join([ring(P(q * 0.36, 0.6, 0.86), r * 0.25, r * 0.085, rot=(HALF - 0.45, 0, -q * 0.3), seg=20, rseg=7) for q in (-1, 1)], 'rims'), paint(COPPER, 'metal', rough=0.32), 'head', detail=1.4)
    f.fig.add(kit.join([lathe([(0, 0.05 * r), (0.24 * r, 0), (0, -0.06 * r)], c=P(q * 0.36, 0.61, 0.88), rot=(HALF - 0.45, 0, -q * 0.3), seg=16) for q in (-1, 1)], 'lenses'), glassy, 'head', detail=0.8)
    f.trousers(linen(FLAX, dirt=0), w=1.12)
    f.boots('#5a3a24', high=0.35)
    f.belt('#3a2416', COPPER)
    apron(f, '#6a3e24', J['kneeL'][1] - 0.02, wide=0.9, bib=0.48, out=1.12)
    f.bracers('#4a2e1c', 'leather', t=(0.35, 0.92))
    scarf(f, TURQUOISE, tail=0.0, turns=1)
    # the pipe, up and across him, and what is at its end
    h = J['handR']
    d = norm((-0.42, 0.78, 0.46))
    a, b = add(h, mul(d, -0.28 * k)), add(h, mul(d, 0.24 * k))
    iron = paint('#6a665f', 'metal', rough=0.42, edge=0.9)
    f.fig.add(limb(a, b, 0.0095 * k, 0.0095 * k, seg=10), iron, 'itemR', detail=0.9)
    f.fig.add(band(a, b, 0.02, 0.24, 0.0135 * k, 0.0135 * k), paint('#8a5a34', 'wood'), 'itemR', detail=0.5)
    bubble = lathe([(0.0, -0.02), (0.014, -0.018), (0.022, 0.0), (0.05, 0.03), (0.066, 0.07), (0.06, 0.112), (0.034, 0.138), (0, 0.146)], seg=28)
    kit.transform(bubble, scale=k)
    f.fig.add(kit.aim(bubble, d, b), paint('#ff7a22', 'glow', emit=1.1), 'itemR', detail=1.4)
    # shears in his left hand, three finished drops of colour at the belt
    g = J['handL']
    e = norm((0.1, 0.5, 0.9))
    f.fig.add(kit.join([tube([add(g, (q * 0.014 * k, -0.02 * k, -0.02 * k)), g, add(add(g, mul(e, 0.06 * k)), (-q * 0.012 * k, 0, 0)), add(g, add(mul(e, 0.13 * k), (q * 0.004 * k, 0, 0)))], [0.007 * k, 0.007 * k, 0.0085 * k, 0.001 * k], seg=7, sq=0.7) for q in (-1, 1)], 'shears'), iron, 'itemL', detail=1.0)
    for i, c in enumerate(('#3fb0c0', '#e0a03a', '#58b070')):
        p = round_waist(f, -1.25 + 0.32 * i, -0.015, 1.18)
        pendants(f, [p], lambda q: lathe([(0, 0.012 * k), (0.008 * k, 0.004 * k), (0.018 * k, -0.02 * k), (0.012 * k, -0.034 * k), (0, -0.038 * k)], c=q, seg=14), glass(c, 0.35), long=0.02, detail=0.6)
    f.done()


def porter():
    """The biggest man in Sunfold, sandy-haired and red from the sun, three great water jars roped to the frame on his back and a band across his
    brow to take their weight."""
    f = waster('porter', 0.88, 0.4, skin='#c98a64', broad=1.32, hunch=0.035, neckY=0.755, headY=0.835, tall=1.14, portrait=(0.77, 0.72, -20), stance=0.03, armR=(-0.2, 0.45), foreR=(-2.3, 0.05), armL=(-0.2, 0.45), foreL=(-1.0, -0.15), greeting=greet('L', 0.1, 0.2), motion=dict(heavy=0.7, attack='slam'))
    J, k = f.J, f.k
    f.body(arm=1.3, leg=1.15, belly=1.0, muscle=0.95, neck=1.3, legs=False, hands=('fist', 'fist'), hand=1.1)
    face(f, '#5a7a5a', r=0.073, age=0.25, jaw=1.12, chin=1.1, nose=1.1, nose_w=1.45, cheek=0.95, jowl=0.9, brows='#a8763a')
    f.beard('#b8803c', 0.35, width=1.0)
    f.hair('#b8803c', 'short', 0.7)
    P, r = f.P, f.r
    f.vest(linen(FLAX), long=0.2, w=1.04, collar=False, laces='#8a6238')
    f.trousers(linen(FLAX, dirt=0), w=1.15)
    f.boots('#6a4428', high=0.15)
    f.loincloth(linen(RUST), long=0.2, tatter=0.1, w=1.08, belt=None, y=0.01, folds=8)
    f.belt(linen(AMBER), None, h=2.2, w=1.06)
    f.bracers(COPPER, sides='LR', t=(0.62, 0.86))
    f.beads('#3fa8b0', n=9, r=0.012, drop=0.06, kind='gem')
    # the frame and its load
    zc = J['chest'][2] - f.sw * 0.95 - 0.055 * k
    y0 = J['hip'][1] + 0.02 * k
    wood, rope = paint('#8a6238', 'wood', edge=0.6), paint('#c9ae7a', 'cloth', grain=1.4, scale=0.5)
    zf = zc + 0.052 * k
    f.fig.add(kit.join([limb((q * 0.13 * k, y0 - 0.03 * k, zf), (q * 0.12 * k, J['head'][1] + 0.12 * k, zf - 0.02 * k), 0.0115 * k, 0.0115 * k, seg=9, rings=3) for q in (-1, 1)] + [limb((-0.17 * k, y, zf), (0.17 * k, y, zf), 0.0105 * k, 0.0105 * k, seg=9, rings=3) for y in (y0, J['shoulderL'][1] - 0.02 * k)] + [box((0, y0 + 0.004 * k, zc - 0.02 * k), (0.34 * k, 0.014 * k, 0.13 * k), bevel=0.004 * k), box((0, J['shoulderL'][1] + 0.005 * k, zc - 0.02 * k), (0.24 * k, 0.014 * k, 0.12 * k), bevel=0.004 * k)], 'frame'), wood, 'torso', detail=1.1)
    clay, glaze = paint('#b8663c', 'stone', edge=0.6, wash=0.9), paint(TURQUOISE, 'gem', rough=0.2, edge=0.6, vary=0.12)
    for c, h, R in (((-0.088 * k, y0 + 0.012 * k, zc - 0.03 * k), 0.25 * k, 0.087 * k), ((0.088 * k, y0 + 0.012 * k, zc - 0.03 * k), 0.25 * k, 0.087 * k), ((0, J['shoulderL'][1] + 0.013 * k, zc - 0.03 * k), 0.29 * k, 0.1 * k)):
        jar(f, c, h, R, 'torso', clay, cork=FLAX, neck=0.48, detail=1.3)
        f.fig.add(lathe([(R * 0.985, 0.36 * h), (R * 1.035, 0.44 * h), (R * 1.01, 0.56 * h), (R * 0.93, 0.6 * h)], c=c, seg=26), glaze, 'torso', detail=0.6)
    f.fig.add(ring((0, y0 + 0.13 * k, zc - 0.03 * k), 0.182 * k, 0.0085 * k, sq=0.5, seg=36), rope, 'torso', detail=0.7)
    # the brow band, its ropes back to the frame; shoulder ropes, one of them in his fist
    f.fig.add(ring(P(0, 0.56, -0.05), r * 0.96, r * 0.085, rot=(-0.05, 0, 0), sq=1.05, seg=36, flat=2.2), linen(RUST), 'head', detail=0.8)
    f.fig.add(kit.join([tube([P(q * 0.9, 0.56, -0.5), (q * 0.125 * k, J['head'][1] + 0.06 * k, zf)], 0.0075 * k, seg=6) for q in (-1, 1)], 'tumpline'), rope, 'torso', detail=0.5)
    f.fig.add(kit.join([tube([(q * 0.125 * k, J['shoulderL'][1] + 0.02 * k, zf), (q * f.sw * 0.62, J['shoulderL'][1] + 0.052 * k, J['chest'][2]), (q * f.sw * 0.66, J['shoulderL'][1] - 0.03 * k, J['chest'][2] + f.sw * 0.92), (q * f.sw * 0.95, J['waist'][1] + 0.05 * k, J['chest'][2] + f.sw * 0.5), (q * f.sw * 0.9, J['waist'][1] + 0.02 * k, zf)], 0.0125 * k, seg=8, sq=0.7) for q in (-1, 1)], 'ropes'), rope, 'torso', detail=0.9)
    f.done()


def caravaner():
    """A house of the caravans, on two legs: amber silk over cream, a pointed beard, a fringed shade carried over his own
    head, and the little scales on which a cup of water is weighed against coin."""
    f = waster('caravaner', 0.8, 0.36, skin='#a87450', broad=1.12, tall=1.16, portrait=(0.68, 0.58, -16), armR=(-0.6, 0.5), foreR=(-1.75, 0.18), armL=(-0.7, 0.4), foreL=(-1.65, 0.05), greeting=greet('L', 0.24, 0.1))
    J, k = f.J, f.k
    f.hands('fist', 'fist', 0.98)
    face(f, '#3a2414', age=0.4, jaw=1.02, chin=1.0, nose=1.45, nose_w=1.0, cheek=1.05, brows='#2a2220')
    P, r = f.P, f.r
    f.beard('#2f2724', 0.95, width=0.6)
    f.hair('#2f2724', 'short', 0.8)
    silk = paint(AMBER, 'cloth', edge=0.7, wash=0.85, rough=0.55)
    sun_hat(f, '#e6b24a', brim=1.65, fall=1.5, band_='#8a3a2c', crown=0.95, fall_color=FLAX)
    f.circlet(COPPER, gem='#4ae0e8', y=0.72)
    f.robe(silk, trim=RUST, trim_kind='cloth', open_front=0.42, under='#eadfc2', flare=1.0, folds=9, cuff=0.07, hang=0.08, width=1.12, hem=0.02 * k)
    stole(f, '#8a3a2c', long=0.5, w=0.05, trim='#e8c25a', out=1.28)
    f.belt(linen('#2f7078'), COPPER, h=1.9, w=1.18)
    f.beads('#3fa8b0', n=9, r=0.011, drop=0.075, kind='gem', big=True)
    # the shade
    L = 1.24 * k
    foot = -f.grip_at(L) * L
    f.staff(hafted.shaft(foot, foot + L, 0.0115 * k, '#6a3e24', wrap=AMBER, collars=(0.24 * k,)), tilt=(0.0, 0, 0))
    e = add(J['handR'], (0.02 * k, foot + L, 0.0))
    R, n = 0.255 * k, 12

    def canopy(u, v):
        a = u * TAU
        q = 1 - 0.05 * v * (1 - abs(math.cos(a * n / 2)))
        return add(e, (math.sin(a) * R * v * q, (0.01 - 0.1 * v ** 1.8 - 0.012 * v * abs(math.sin(a * n / 2))) * k, math.cos(a) * R * v * q))
    f.fig.add(sheet(lambda u, v: canopy(u, 0.02 + 0.98 * v), 60, 9, 0.007 * k, 'canopy'), linen(FLAX, dirt=0), 'itemR', detail=1.9)
    f.fig.add(kit.join([sheet(lambda u, v, i=i: add(canopy((i + 0.5 + (u - 0.5) * 0.94) / n, 0.04 + 0.95 * v), (0, 0.0055 * k, 0)), 6, 8, 0.004 * k) for i in range(0, n, 2)], 'panels'), linen(RUST, dirt=0), 'itemR', detail=0)
    fr = [canopy((i + 0.5) / 36, 1.0) for i in range(36)]
    f.fig.add(kit.join([tube([p, add(p, (0, -0.038 * k, 0))], [0.0068 * k, 0.0048 * k], seg=5, samples=1) for p in fr], 'fringe'), linen(AMBER, dirt=0), 'itemR', detail=1.1)
    f.fig.add(lathe([(0, 0.055 * k), (0.008 * k, 0.03 * k), (0.018 * k, 0.012 * k), (0, 0)], c=e, seg=14), paint(COPPER, 'metal', rough=0.3), 'itemR', detail=0.5)
    # the scales
    h = add(J['handL'], (0, 0.0, 0.01 * k))
    beam = add(h, (0, -0.03 * k, 0))
    copper = paint(COPPER, 'metal', rough=0.3)
    pans = [add(beam, (q * 0.075 * k, -(0.1 + 0.014 * q) * k, 0)) for q in (-1, 1)]
    f.fig.add(kit.join([limb(h, beam, 0.004 * k, 0.004 * k, seg=6), limb(add(beam, (-0.078 * k, 0.007 * k, 0)), add(beam, (0.078 * k, -0.007 * k, 0)), 0.0055 * k, 0.0055 * k, seg=8)] + [lathe([(0, 0), (0.02 * k, 0.003 * k), (0.034 * k, 0.015 * k), (0.031 * k, 0.017 * k), (0, 0.008 * k)], c=p, seg=20) for p in pans], 'scales'), copper, 'itemL', detail=1.5)
    f.fig.add(kit.join([tube([add(p, (math.cos(a) * 0.032 * k, 0.015 * k, math.sin(a) * 0.032 * k)), add(beam, (q * 0.075 * k, -0.006 * q * k, 0))], 0.0024 * k, seg=5, samples=1) for p, q in zip(pans, (-1, 1)) for a in (0.5, 2.6, 4.7)], 'cords'), copper, 'itemL', detail=0.5)
    f.fig.add(ball(add(pans[0], (0, 0.02 * k, 0)), 0.016 * k, sub=2), glass('#4ab4cc', 0.4), 'itemL', detail=0.4)
    f.done()


def astronomer():
    """Small, quick and seventy, in a robe the colour of the night she has not seen for years: stars sewn on it, brass rings
    turning in one hand, a long glass on her back."""
    f = waster('astronomer', 0.69, 0.33, skin='#c08e6a', broad=0.94, hunch=0.03, portrait=(0.82, 0.76, -18), armR=(-0.5, 0.38), foreR=(-1.5, -0.1), armL=(-0.65, 0.45), foreL=(-1.95, 0.15), greeting=greet('R', 0.24, 0.1), motion=dict(cadence=1.9))
    J, k = f.J, f.k
    f.hands('open', 'fist', 1.0)
    soft_face(f, '#2f4a7a', r=0.066, age=0.85, jaw=0.86, chin=0.95, nose=1.25, cheek=0.85, lid=0.03, brows='#efeae0')
    P, r = f.P, f.r
    f.hair('#efeae0', 'wild', 0.7)
    brass = paint('#d0a04a', 'metal', rough=0.28)
    # a brass band, the morning star standing on it
    f.fig.add(ring(P(0, 0.5, -0.08), r * 1.08, r * 0.075, rot=(-0.12, 0, 0), sq=1.04, seg=36, flat=1.7), brass, 'head', detail=0.8)
    star = P(0, 0.98, 1.0)
    f.fig.add(kit.join([kit.aim(tube([(0, 0, 0), (0, r * (0.42 if i % 2 else 0.62), 0)], [r * 0.12, r * 0.01], seg=6, samples=1), (math.sin(i / 8 * TAU), math.cos(i / 8 * TAU), 0.05), star) for i in range(8)] + [ball(star, r * 0.16, sub=2)], 'star'), brass, 'head', detail=1.2)
    f.fig.add(kit.join([ring(P(q * 0.34, 0.03, 1.02), r * 0.24, r * 0.04, rot=(HALF, 0, 0), seg=20, rseg=6) for q in (-1, 1)] + [tube([P(-0.12, 0.06, 1.05), P(0, 0.1, 1.09), P(0.12, 0.06, 1.05)], r * 0.035, seg=6)], 'specs'), brass, 'head', detail=2.8)
    night = paint('#2c3272', 'cloth', edge=0.6, wash=0.8)
    fn = f.robe(night, trim='#d0a04a', flare=1.05, folds=8, cuff=0.066, hang=0.09, width=1.06, belt=None)
    spots = [fn(f.rnd.uniform(0.02, 0.98), f.rnd.uniform(0.12, 0.93)) for _ in range(85)]
    f.fig.add(kit.join([ball(p, k * f.rnd.uniform(0.0045, 0.0085), sub=1) for p in spots], 'stars'), paint('#f2d98a', 'paint', wash=0.2), weights=f.robe_w, detail=0)
    f.mantle(linen(FLAX), r=0.115, drop=0.07, points=12, jag=0.012, trim='#d0a04a')
    f.belt(linen(RUST), None, h=1.6, w=1.06)
    # the rings of the sky
    c = add(J['handL'], (0, 0.13 * k, 0.012 * k))
    R = 0.092 * k
    hoops = [ring(c, R, 0.0052 * k, rot=rot, seg=36, rseg=6, flat=fl) for rot, fl in (((HALF, 0, 0), 2.0), ((0.4, 0, 0.35), 2.0), ((HALF, HALF, 0), 1.0), ((HALF, 0.8, 0.3), 1.0))]
    f.fig.add(kit.join(hoops + [limb(add(c, (0.03 * k, 1.12 * R, 0)), add(c, (-0.03 * k, -1.12 * R, 0)), 0.0035 * k, 0.0035 * k, seg=6), limb(add(J['handL'], (0, -0.03 * k, 0.004 * k)), add(c, (0, -R, 0)), 0.0085 * k, 0.0065 * k, seg=9)], 'rings'), brass, 'itemL', detail=2.0)
    f.fig.add(ball(c, 0.027 * k, sub=3), glass('#3f7ad0', 0.5), 'itemL', detail=0.7)
    f.fig.add(ball(add(c, (R * 0.72, R * 0.35, R * 0.55)), 0.0125 * k, sub=2), paint('#ffd05a', 'glow', emit=2.0), 'itemL', detail=0.4)
    # the long glass across her back
    z = J['chest'][2] - f.sw * 1.12
    a, b = (-0.15 * k, J['waist'][1] - 0.02 * k, z), (0.17 * k, J['shoulderL'][1] + 0.17 * k, z - 0.01 * k)
    f.fig.add(limb(a, b, 0.024 * k, 0.03 * k, seg=16, rings=3), f.leather('#5a3420'), 'torso', detail=1.0)
    f.fig.add(kit.join([band(a, b, t0, t1, R0 * k, R0 * k, seg=20) for t0, t1, R0 in ((-0.06, 0.02, 0.0275), (0.3, 0.35, 0.03), (0.62, 0.67, 0.0315), (0.97, 1.08, 0.036))], 'bands'), brass, 'torso', detail=1.0)
    strap(f, '#5a3420', 1, r=0.008)
    f.done()


def mirrorer():
    """Thin and young, her eyes behind a band of smoked glass: a coat sewn with slips of mirror, and the tall mirror she
    keeps bright standing at her side."""
    f = waster('mirrorer', 0.82, 0.35, skin='#9c6848', broad=0.88, portrait=(0.83, 0.68, -12), armR=(-0.65, 0.4), foreR=(-1.75, 0.05), armL=(-0.55, 0.6), foreL=(-1.35, 0.3), greeting=greet('R', 0.18, 0.2), motion=dict(attack='sweep'))
    J, k = f.J, f.k
    f.hands('fist', 'fist', 0.95)
    soft_face(f, '#2a1a10', nose=0.85, brows='#1c1410', lips='#8a3a30')
    P, r = f.P, f.r
    f.hair('#1c1614', 'short', 0.95)
    tail_braid(f, '#1c1614', [(0, 0.2, -1.15), (0.1, -0.8, -1.7), (0.25, -2.4, -1.95), (0.3, -4.0, -1.9)], 0.3, 0.16, 11, COPPER)
    f.fig.add(sheet(lambda u, v: (lambda a: P(math.sin(a) * 1.04, 0.2 - 0.36 * v + 0.02 * math.cos(a), math.cos(a) * 1.08 - 0.04))((u - 0.5) * 3.0), 30, 5, r * 0.09, 'visor'), paint('#1f2c30', 'gem', rough=0.05, emit=0.0), 'head', detail=1.2)
    f.fig.add(kit.join([tube([P(math.sin(a) * 1.05, y, math.cos(a) * 1.1 - 0.04) for a in [(i / 16 - 0.5) * 3.0 for i in range(17)]], r * 0.05, seg=6, samples=1) for y in (0.22, -0.16)], 'rim'), paint(COPPER, 'metal', rough=0.3), 'head', detail=0.9)
    f.fig.add(ring(P(0, 0.62, -0.1), r * 0.98, r * 0.12, rot=(-0.2, 0, 0), sq=1.05, seg=34, flat=1.9), linen(FLAX), 'head', detail=0.8)
    f.trousers(linen('#8a7a62'))
    f.boots('#6a4428', high=0.7, fold=FLAX)
    white = linen('#ece2c8')
    fn = f.robe(white, trim=RUST, trim_kind='cloth', sleeves=False, open_front=0.5, flare=0.6, folds=6, hem=0.13 * k)
    f.sleeves(white, to=0.8, r=1.02, puff=0.12)
    f.belt('#7a4a28', COPPER)
    silver = paint('#dfeaf0', 'metal', rough=0.1, wash=0.4, edge=0.5, vary=0.12)
    tile = lambda p, d, n: kit.aim_flat(box((0, 0.018 * k, 0), (0.026 * k, 0.034 * k, 0.005 * k), bevel=0.0015 * k), d, p, kit.cross(d, n))
    m = f.mantle(white, r=0.13, drop=0.1, points=1, jag=0.0)
    shingle(f, m, tile, [silver], rows=3, n=17, v0=0.3, v1=0.88, detail=1.6)
    shingle(f, lambda u, v: fn(0.03 + 0.94 * u, v), tile, [silver], rows=2, n=22, v0=0.86, v1=0.93, weights=f.robe_w, detail=0.9)
    # the tall mirror: its foot on the ground, her hand on its edge
    h = J['handL']
    W, H = 0.2 * k, 0.78 * k
    c = (h[0] + W * 0.5, H / 2 + 0.012 * k, h[2] + 0.01 * k)
    turn = (0, 0.32, 0)
    pv = (h[0], c[1], h[2])
    oval = lambda m: [(math.sin(a) * W * 0.5 * m, math.cos(a) * H * 0.5 * (1 - (1 - m) * W / H)) for a in [i / 40 * TAU for i in range(40)]]
    glassy = kit.plate(oval(0.97), 0.012 * k, at=c)
    edge = [add(c, (x, y, 0)) for x, y in oval(1.0)]
    frame = kit.join([tube(edge + [edge[0]], 0.0125 * k, seg=9, samples=1)] + [box((c[0] + q * 0.03 * k, 0.012 * k, c[2] + z * k), (0.014 * k, 0.024 * k, 0.05 * k), bevel=0.003 * k) for q, z in ((-1, 0.0), (1, 0.0))], 'frame')
    back = kit.plate(oval(0.97), 0.008 * k, at=add(c, (0, 0, -0.01 * k)))
    for o, mat, w in ((glassy, paint('#cfe4ec', 'metal', rough=0.05, wash=0.15, edge=0.3, grain=0.0, vary=0.02), 0.9), (frame, paint(COPPER, 'metal', rough=0.32), 1.3), (back, paint('#6a3e24', 'wood'), 0.4)):
        f.fig.add(kit.transform(o, rot=turn, pivot=pv), mat, 'itemL', detail=w)
    # a small one on a stick, for signals: it has caught the sun
    s = J['handR']
    f.fig.add(limb(add(s, (0, -0.06 * k, 0)), add(s, (0, 0.08 * k, 0.012 * k)), 0.0085 * k, 0.0075 * k, seg=9), paint('#8a5a34', 'wood'), 'itemR', detail=0.6)
    q = add(s, (0, 0.13 * k, 0.018 * k))
    f.fig.add(ring(q, 0.047 * k, 0.0085 * k, rot=(HALF - 0.1, 0, 0), seg=30, rseg=8), paint(COPPER, 'metal', rough=0.3), 'itemR', detail=1.8)
    f.fig.add(lathe([(0, 0.004 * k), (0.045 * k, 0.003 * k), (0.045 * k, -0.003 * k), (0, -0.004 * k)], c=q, rot=(HALF - 0.1, 0, 0), seg=24), paint('#ffd880', 'glow', emit=1.1), 'itemR', detail=0.6)
    f.done()


def exile():
    """He stood at the Regent's right hand once: what is left of a court robe, half a gilded mask over the burnt side of his
    face, a crutch, a sundial with no pointer on a cord round his neck."""
    f = waster('exile', 0.83, 0.33, skin='#b07a58', broad=0.94, hunch=0.05, cape=(0.77, -0.08), portrait=(0.82, 0.7, 16), armR=(-0.3, 0.46), foreR=(-0.95, 0.14), armL=(-0.5, 0.36), foreL=(-1.7, -0.3), greeting=greet('L', 0.34, 0.1), motion=dict(cadence=1.25))
    J, k = f.J, f.k
    f.hands('fist', 'open', 1.0, arm=0.72)
    face(f, '#5a7a4a', age=1.0, jaw=0.92, chin=1.05, nose=1.35, nose_w=0.9, cheek=1.1, brows='#4a4038')
    P, r = f.P, f.r
    f.hair('#5a4e44', 'locks', 0.85, seed=6)
    f.beard('#5a4e44', 0.55, width=0.85)
    gold = paint('#d8a83e', 'metal', rough=0.28, dirt=0.0)
    # half a face of gilt: brow, cheek and the side of the nose, with a slot for the eye
    def mask(u, v):
        a, y = 0.02 + 1.32 * u, 0.62 - (1.25 - 0.7 * u ** 2) * v
        bulge = 1.1 + 0.1 * math.exp(-((a - 0.62) / 0.3) ** 2 - ((y + 0.16) / 0.25) ** 2) + 0.16 * math.exp(-(a / 0.16) ** 2 - ((y + 0.12) / 0.3) ** 2) - 0.1 * kit.smoothstep(-0.2, -0.6, y)
        return P(-math.sin(a) * bulge * 0.97, y, math.cos(a) * bulge * 0.98 - 0.06)
    f.fig.add(sheet(mask, 22, 22, r * 0.07, 'mask'), gold, 'head', detail=1.8)
    f.fig.add(ball(P(-0.37, 0.05, 1.03), r * 0.17, sq=(1.25, 0.6, 0.35), rot=(0, -0.35, 0), sub=2), paint('#120c08', 'paint', wash=0, edge=0), 'head', detail=0.6)
    purple = paint('#6a3a66', 'cloth', edge=0.55, dirt=0.5, vary=0.14)
    f.robe(purple, under='#b8a888', open_front=0.4, flare=0.75, folds=8, tatter=0.6, cuff=0.062, hang=0.09, belt='#c9ae7a', hem=0.03 * k)
    patchwork(f, ('#b5562c', '#8a7a5a', '#4a6a72'), 9, 0.024)
    f.cape('#8a6a52', long=0.8, tatter=0.8, w=1.0, clasp=None)
    f.mantle(purple, r=0.12, drop=0.075, points=7, jag=0.03, trim=None)
    # what remains of the gold: one end of a collar
    f.fig.add(tube([(math.sin(a) * f.sw * 0.6, J['neck'][1] + 0.004 * k, J['chest'][2] + math.cos(a) * f.sw * 0.6) for a in [-0.9 + 0.2 * i for i in range(8)]], 0.0085 * k, seg=7, samples=2), gold, 'torso', detail=0.6)
    # the dial
    c = (0, lerp(J['waist'], J['shoulderL'], 0.5)[1], J['chest'][2] + f.sw * 1.12)
    f.fig.add(tube([(-f.sw * 0.5, J['shoulderL'][1] + 0.02 * k, J['chest'][2] + f.sw * 0.55), add(c, (0, 0.036 * k, 0)), (f.sw * 0.5, J['shoulderL'][1] + 0.02 * k, J['chest'][2] + f.sw * 0.55)], 0.0042 * k, seg=6), f.leather('#3a2416'), 'torso', detail=0.4)
    f.fig.add(kit.join([lathe([(0, 0.006 * k), (0.038 * k, 0.005 * k), (0.041 * k, 0), (0, -0.006 * k)], c=c, rot=(HALF, 0, 0), seg=26)] + [limb(add(c, (math.cos(a) * 0.025 * k, math.sin(a) * 0.025 * k, 0.007 * k)), add(c, (math.cos(a) * 0.036 * k, math.sin(a) * 0.036 * k, 0.007 * k)), 0.0024 * k, 0.0024 * k, seg=5, rings=2) for a in [i / 12 * TAU for i in range(12)]], 'dial'), gold, 'torso', detail=1.1)
    # the crutch
    h = J['handR']
    top = J['shoulderR'][1] - 0.055 * k - h[1]
    wood = paint('#9a7a52', 'wood', edge=0.7, wash=1.0)
    f.staff([(limb((0, -h[1], 0), (0, top, 0), 0.0125 * k, 0.0125 * k, seg=10), wood, 1.0), (limb((0, top, -0.055 * k), (0, top, 0.055 * k), 0.0165 * k, 0.0165 * k, seg=10), linen('#b8a888'), 0.7), (limb((0, 0, 0), (0, 0, 0.05 * k), 0.0105 * k, 0.0105 * k, seg=8), wood, 0.3)], tilt=(0.0, 0, 0))
    f.done()


DUNES = dict(wellwarden=wellwarden, glasswright=glasswright, waterseller=waterseller, porter=porter, caravaner=caravaner, astronomer=astronomer, mirrorer=mirrorer, exile=exile)
