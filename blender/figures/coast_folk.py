"""The people of the Wrack Coast (src/content/world/regions/coast): oilskins tarred and ochre, sea wool, net and cork, and
in nearly every hand something to do with a light. The band of the base is sea-green.
"""

import functools
import math

from families import gear, hafted
from families.shapes import band
from figures.traders import apron, face, greet, lantern, on_robe
from figures.villagers import villager
from figures.wares import TAU, backpack_straps, buttons, coat, glass, kerchief, knit_cap, oilskin, round_waist, scarf, slung, soft_face, souwester, wool
from lib import kit
from lib.kit import add, ball, box, lathe, lerp, limb, mul, norm, ring, sheet, sub, tube
from lib.mats import paint
from scenery.works import netting

HALF = math.pi / 2
SEA = '#4f8f86'
BRASS = '#c98f3c'
OCHRE = '#c08a2a'
TAR = '#2f2a28'
SLATE = '#3f5a70'
CORK = '#b8703c'
coaster = functools.partial(villager, band=SEA)


def lampwright():
    """She made the seven lights: a tall lean woman under a great ground lens that she carries on her back like a sun, an
    oil can in one hand, the lighting pole with its wick in the other."""
    f = coaster('lampwright', 0.83, 0.33, skin='#c58e6a', broad=0.94, portrait=(0.83, 0.66, -14), armR=(-0.62, 0.42), foreR=(-1.25, 0.16), armL=(-0.2, 0.36), foreL=(-1.05, -0.05), greeting=greet('L', 0.18, 0.3))
    J, k = f.J, f.k
    f.hands('fist', 'fist', 0.98)
    soft_face(f, '#3a6a72', age=0.3, nose=1.05, brows='#3a261a')
    f.hair('#4a3020', 'tied', 0.55)
    kerchief(f, '#2f7a78')
    f.trousers('#3a3836')
    f.boots(TAR, high=0.8, fold='#5a4a3a')
    blue = wool(SLATE)
    coat(f, blue, skirt=0.15, sleeve=0.72, collar=False)
    apron(f, '#8a6238', J['kneeL'][1] + 0.0, wide=0.82, bib=0.44, out=1.14, straps='#4a2e1c')
    backpack_straps(f, '#4a2e1c')
    # the lens: rings of ground glass stepped round a bull's eye, in a brass frame
    c = (0, J['shoulderL'][1] + 0.055 * k, J['chest'][2] - f.sw * 1.02 - 0.035 * k)
    R = 0.2 * k
    steps = [(0, 0.03), (0.16, 0.026), (0.26, 0.012)]
    for a in (0.27, 0.42, 0.57, 0.72, 0.87):
        steps += [(a, 0.034), (a + 0.13, 0.002)]
    prof = [(r * R, y * k) for r, y in steps] + [(R * 0.99, -0.008 * k), (0, -0.008 * k)]
    f.fig.add(lathe(prof, c=c, rot=(HALF, 0, 0), seg=48), glass('#7fb8a4', 0.12), 'torso', detail=1.6)
    brass = paint(BRASS, 'metal', rough=0.3)
    f.fig.add(ring(c, R * 1.03, 0.0135 * k, rot=(HALF, 0, 0), seg=48, flat=1.5), brass, 'torso', detail=1.3)
    f.fig.add(kit.join([box(add(c, (math.cos(a) * R * 1.05, math.sin(a) * R * 1.05, 0)), (0.03 * k, 0.03 * k, 0.036 * k), (0, 0, a), bevel=0.004 * k) for a in [i / 8 * TAU for i in range(8)]], 'lugs'), brass, 'torso', detail=0.7)
    f.fig.add(kit.join([limb(add(c, (q * 0.05 * k, -R * 0.2, -0.018 * k)), (q * 0.05 * k, J['waist'][1] - 0.02 * k, c[2] - 0.012 * k), 0.011 * k, 0.011 * k, seg=8) for q in (-1, 1)] + [limb((-0.075 * k, J['waist'][1] + y * k, c[2] - 0.012 * k), (0.075 * k, J['waist'][1] + y * k, c[2] - 0.012 * k), 0.0095 * k, 0.0095 * k, seg=8) for y in (0.0, 0.08)], 'frame'), paint('#7a5a38', 'wood', edge=0.6), 'torso', detail=0.8)
    # the oil can, its long spout forward
    h = add(J['handL'], (0, -0.01 * k, 0))
    b = add(h, (0, -0.1 * k, 0.012 * k))
    tin = paint('#8a8f8c', 'metal', rough=0.36)
    f.fig.add(lathe([(0, 0), (0.042 * k, 0), (0.044 * k, 0.012 * k), (0.036 * k, 0.045 * k), (0.014 * k, 0.062 * k), (0.012 * k, 0.074 * k), (0, 0.076 * k)], c=b, seg=22), tin, 'itemL', detail=1.2)
    f.fig.add(kit.join([tube([add(b, (0, 0.022 * k, 0.034 * k)), add(b, (0, 0.05 * k, 0.085 * k)), add(b, (0, 0.105 * k, 0.12 * k))], [0.011 * k, 0.008 * k, 0.005 * k], seg=8), tube([add(b, (0, 0.03 * k, -0.04 * k)), add(b, (0, 0.085 * k, -0.045 * k)), add(h, (0, 0.004 * k, 0)), add(b, (0, 0.085 * k, 0.03 * k)), add(b, (0, 0.045 * k, 0.034 * k))], 0.0062 * k, seg=7)], 'spout'), tin, 'itemL', detail=1.2)
    # the pole: a hook for the shutters, a wick alight beside it
    L = 1.0 * k
    top = L * (1 - f.grip_at(L))
    f.staff(hafted.shaft(-f.grip_at(L) * L, top, 0.0105 * k, '#8a6a42', wrap='#3a2416', collars=(0.32 * k,)), tilt=(0.0, 0, 0))
    e = add(J['handR'], (0, top, 0))
    f.fig.add(kit.join([limb(add(e, (0, -0.03 * k, 0)), add(e, (0, 0.012 * k, 0)), 0.0145 * k, 0.0145 * k, seg=10), tube([e, add(e, (-0.004 * k, 0.03 * k, -0.012 * k)), add(e, (0, 0.05 * k, -0.045 * k)), add(e, (0, 0.02 * k, -0.062 * k))], [0.009 * k, 0.008 * k, 0.007 * k, 0.002 * k], seg=8), tube([e, add(e, (0, 0.025 * k, 0.025 * k)), add(e, (0, 0.045 * k, 0.03 * k))], [0.009 * k, 0.007 * k, 0.0085 * k], seg=8)], 'hook'), brass, 'itemR', detail=1.0)
    f.fig.add(tube([add(e, (0, 0.045 * k, 0.03 * k)), add(e, (0, 0.066 * k, 0.03 * k)), add(e, (0.004 * k, 0.105 * k, 0.028 * k))], [0.009 * k, 0.017 * k, 0.001 * k], seg=9), paint('#ffb042', 'glow', emit=2.8), 'itemR', detail=0.9)
    f.done()


def netted(f, fn, color, weights=None, bone=None, nu=16, nv=9, r=0.0042):
    """A fishing net lying on a surface fn(u, v): only painted, for so many threads would eat the figure's triangles."""
    f.fig.add(netting(fn, nu, nv, r * f.k, 0.5), paint(color, 'cloth', wash=0.5, edge=0.7), bone, weights=weights, detail=0)


def corks(f, points, bone='torso', r=0.0165, color=CORK):
    f.fig.add(kit.join([ball(p, r * f.k, sq=(1.2, 0.85, 1.0), sub=2) for p in points], 'corks'), paint(color, 'wood', wash=0.8, edge=0.7), bone, detail=1.1)


def harbourmaster():
    """Heavy and upright, white whiskers down both cheeks and a bare chin: a long blue coat with two rows of buttons, a
    peaked cap, a spyglass, and the boathook he leans on more than he used to."""
    f = coaster('harbourmaster', 0.84, 0.37, skin='#d29a7c', broad=1.2, portrait=(0.82, 0.68, -16), stance=0.02, armR=(-0.6, 0.42), foreR=(-1.25, 0.18), armL=(-0.45, 0.4), foreL=(-1.75, -0.35), greeting=greet('L', 0.16, 0.2), motion=dict(heavy=0.5, attack='thrust'))
    J, k = f.J, f.k
    f.body(arm=1.05, leg=1.05, belly=1.12, muscle=0.35, neck=1.1, legs=False, hands=('fist', 'fist'))
    face(f, '#4a6a82', r=0.071, age=0.75, jaw=1.08, chin=1.1, nose=1.35, nose_w=1.15, cheek=1.15, mouth=1.0, brows='#e4e0d6')
    P, r = f.P, f.r
    f.hair('#e4e0d6', 'short', 0.9)
    f._hair(kit.fuse([tube([P(q * 0.88, 0.25, 0.25), P(q * 0.98, -0.2 - 0.06 * i, 0.42 - 0.12 * i), P(q * (0.95 - 0.06 * i), -0.62, 0.55 - 0.14 * i), P(q * (1.02 - 0.05 * i), -1.12 + 0.06 * i, 0.55 - 0.12 * i)], [r * 0.14, r * 0.2, r * 0.23, r * 0.015], seg=7) for q in (-1, 1) for i in range(4)], voxel=r * 0.05), '#e4e0d6', detail=1.2)
    navy = wool('#24384f')
    # the cap: a soft crown, a band, a tarred peak
    f.fig.add(lathe([(0, 0.62), (0.85, 0.58), (1.28, 0.4), (1.24, 0.24), (1.04, 0.08), (1.02, -0.06), (0, 0.1)], seg=36, sq=1.04), navy, 'head', detail=1.2)
    kit.transform(f.fig.parts[-1]['obj'], scale=r, at=P(0, 0.52, -0.06), rot=(-0.1, 0, 0))
    f.fig.add(ring(P(0, 0.55, -0.06), r * 1.06, r * 0.07, rot=(-0.1, 0, 0), sq=1.04, seg=34, flat=1.9), paint(BRASS, 'metal', rough=0.32), 'head', detail=0.7)
    f.fig.add(sheet(lambda u, v: P(math.sin((u - 0.5) * 2.3) * (1.03 + 0.42 * v * math.cos((u - 0.5) * 2.6)), 0.46 - 0.16 * v, math.cos((u - 0.5) * 2.3) * (1.05 + 0.5 * v * math.cos((u - 0.5) * 2.6)) - 0.06), 22, 6, r * 0.08, 'peak'), oilskin(TAR), 'head', detail=0.9)
    f.trousers('#38342f')
    f.boots(TAR, high=0.5, fold='#4a3a2c')
    at = coat(f, navy, skirt=0.29, sleeve=0.8, w=1.08, folds=5)
    buttons(f, at, BRASS, xs=(-0.36, 0.36), n=5, r=0.0105)
    f.mantle(navy, r=0.075, drop=0.02, points=1, jag=0, gap=0.5, trim=BRASS)
    for s in 'LR':
        f.fig.add(band(J['elbow' + s], J['hand' + s], 0.6, 0.78, 0.044 * k, 0.04 * k), paint(BRASS, 'metal', rough=0.35), 'fore' + s, detail=0.5)
    f.belt('#2a1c14', BRASS, w=1.18)
    # the spyglass, drawn out, across his chest
    h = J['handL']
    d = norm((0.45, 0.62, 0.62))
    brass, hide = paint(BRASS, 'metal', rough=0.28), f.leather('#4a2a1c')
    f.fig.add(band(add(h, mul(d, -0.06 * k)), add(h, mul(d, 0.05 * k)), 0, 1, 0.02 * k, 0.019 * k), hide, 'itemL', detail=0.8)
    f.fig.add(kit.join([band(add(h, mul(d, a * k)), add(h, mul(d, b * k)), 0, 1, r0 * k, r0 * k) for a, b, r0 in ((0.045, 0.1, 0.0165), (0.095, 0.15, 0.0135), (0.145, 0.158, 0.0165), (-0.075, -0.05, 0.0225), (0.04, 0.05, 0.0205))], 'tubes'), brass, 'itemL', detail=1.2)
    # the boathook
    L = 1.04 * k
    top = L * (1 - f.grip_at(L))
    f.staff(hafted.shaft(-f.grip_at(L) * L, top, 0.0125 * k, '#8a6a42', wrap=TAR, collars=(0.3 * k,)), tilt=(0.0, 0, 0))
    e = add(J['handR'], (0, top, 0))
    f.fig.add(kit.join([limb(add(e, (0, -0.05 * k, 0)), e, 0.017 * k, 0.017 * k, seg=10), tube([e, add(e, (0, 0.05 * k, 0)), add(e, (0, 0.105 * k, 0))], [0.013 * k, 0.012 * k, 0.001 * k], seg=8), tube([add(e, (0, 0.0, 0)), add(e, (0, 0.025 * k, 0.04 * k)), add(e, (0, 0.0, 0.075 * k)), add(e, (0, -0.045 * k, 0.072 * k))], [0.012 * k, 0.012 * k, 0.01 * k, 0.001 * k], seg=8)], 'hook'), paint('#6c6e70', 'metal', rough=0.42, edge=0.9), 'itemR', detail=1.2)
    f.done()


def netwife():
    """Short and square, past seventy: a net over her shoulders like a shawl, cork at its edge, glass floats at her hip,
    the netting needle never out of her hand."""
    f = coaster('netwife', 0.69, 0.36, skin='#d8a688', broad=1.16, hunch=0.035, portrait=(0.8, 0.76, -16), armR=(-0.75, 0.42), foreR=(-1.9, -0.1), armL=(-0.6, 0.4), foreL=(-1.55, -0.4), greeting=greet('R', 0.2, 0.2))
    J, k = f.J, f.k
    f.hands('fist', 'fist', 1.05)
    soft_face(f, '#4a6a5a', r=0.069, age=0.8, jaw=0.95, chin=1.1, nose=1.2, nose_w=1.1, cheek=0.95, mouth=0.8, lid=0.0, brows='#d8d2c6', lips='#b5705c')
    f.hair('#d8d2c6', 'tied', 0.25)
    kerchief(f, '#a83c2a')
    skirt = wool('#6a4a3a')
    f.robe(skirt, sleeves=False, flare=1.2, folds=9, width=1.06, hem=0.03 * k, detail=1.7)
    f.sleeves(wool('#7d8f86'), to=0.62, r=1.14, puff=0.3)
    apron(f, '#c9bb96', 0.13 * k, 'cloth', wide=0.8, bib=0.4, straps='#9a8a64', pocket=False, over=lambda a, y: on_robe(f, f.robe_fn, a, y))
    n, sw = J['neck'], f.sw

    def shawl(u, v):
        a = math.pi + (u - 0.5) * 2 * (math.pi - 0.5 - 0.12 * v)
        R = (0.055 + 0.16 * v ** 0.62) * k * (1 + 0.03 * math.sin(a * 9) * v)
        return (math.sin(a) * R * 1.12, n[1] + 0.012 * k - (0.2 - 0.05 * abs(math.sin(a)) ** 2) * k * v ** 1.5, n[2] * (1 - 0.4 * v) + math.cos(a) * R * 0.88)
    f.fig.add(sheet(shawl, 60, 14, 0.01 * k, 'shawl'), wool('#4e5f58'), 'torso', detail=1.6)
    over = lambda u, v: (lambda p: (p[0] * 1.035, p[1] + 0.003 * k, n[2] * 0.6 + (p[2] - n[2] * 0.6) * 1.035))(shawl(u, v))
    netted(f, over, '#d0bb84', bone='torso', nu=22, nv=9, r=0.0048)
    f.fig.add(tube([over(i / 60, 1.0) for i in range(61)], 0.0075 * k, seg=6, samples=1), paint('#d0bb84', 'cloth'), 'torso', detail=0.8)
    corks(f, [over((i + 0.5) / 13, 1.0) for i in range(13)])
    # the needle, wound with twine
    h, wood = J['handR'], paint('#c9a468', 'wood', edge=0.7)
    d = norm((-0.35, 0.9, 0.25))
    f.fig.add(kit.aim(sheet(lambda u, v: ((u - 0.5) * 0.034 * k * min(1, 6 * (1 - v)) ** 0.6, (-0.05 + 0.19 * v) * k, 0), 6, 12, 0.007 * k), d, h), wood, 'itemR', detail=1.0)
    f.fig.add(kit.aim(ball((0, 0.06 * k, 0), 0.017 * k, sq=(0.9, 2.0, 0.7), sub=2), d, h), paint('#e2d3a4', 'cloth', grain=1.6, scale=0.4), 'itemR', detail=0.6)
    # the net she is mending falls from her left hand
    g = J['handL']
    fall = lambda u, v: add(g, ((-0.03 + (u - 0.5) * (0.05 + 0.1 * v)) * k, (0.02 - 0.25 * v) * k, (0.012 + 0.03 * math.sin(v * 3) + 0.014 * math.sin(u * 15) * v) * k))
    f.fig.add(sheet(fall, 16, 14, 0.008 * k, 'net'), wool('#8a7a54'), 'itemL', detail=0.9)
    netted(f, lambda u, v: add(fall(u, v), (0, 0, 0.007 * k)), '#dcc890', bone='itemL', nu=8, nv=9)
    corks(f, [fall((i + 0.5) / 4, 1.0) for i in range(4)], 'itemL', 0.014)
    # three floats of green glass
    p = on_robe(f, f.robe_fn, -1.15, J['hip'][1] - 0.03 * k)
    floats = [add(p, (x * k, y * k, z * k)) for x, y, z in ((-0.03, 0, 0.0), (-0.026, -0.065, 0.03), (-0.035, -0.06, -0.035))]
    f.fig.add(kit.join([ball(q, 0.033 * k, sub=3) for q in floats], 'floats'), glass('#3f9a78', 0.25), 'hips', detail=1.0)
    f.fig.add(kit.join([ring(q, 0.034 * k, 0.003 * k, rot=(a, 0, b), seg=18, rseg=5) for q in floats for a, b in ((0, 0), (HALF, 0), (0, HALF))], 'cords'), paint('#d0bb84', 'cloth'), 'hips', detail=0.5)
    f.done()


def bellringer():
    """A great stooped man half deafened by his trade: ears bound in wool, a bronze bell hanging from one fist, the mallet
    in the other, the bell rope round him."""
    f = coaster('bellringer', 0.87, 0.39, skin='#b98468', broad=1.32, hunch=0.06, neckY=0.75, headY=0.83, portrait=(0.79, 0.72, -18), stance=0.03, armR=(-0.45, 0.5), foreR=(-1.95, 0.2), armL=(-0.2, 0.48), foreL=(-0.5, 0.02), greeting=greet('R', 0.14, 0.6), motion=dict(heavy=0.65, attack='overhead'))
    J, k = f.J, f.k
    f.body(arm=1.25, leg=1.12, belly=1.0, muscle=0.85, neck=1.25, legs=False, hands=('fist', 'fist'), hand=1.15)
    face(f, '#5a7a8a', r=0.075, age=0.5, jaw=1.15, chin=1.2, nose=1.5, nose_w=1.4, brow=1.3, cheek=1.15, mouth=0.9, brows='#4a3a30')
    P, r = f.P, f.r
    f.hair('#5a4a3e', 'short', 0.55)
    band_ = wool('#8a9aa0')
    f.fig.add(kit.join([ring(P(0, 0.0, z), r * 1.02, r * 0.16, rot=(HALF + t, 0, 0), sq=1.16, seg=40, flat=1.7) for z, t in ((-0.02, 0.08), (0.12, -0.14))] + [ball(P(q * 0.98, 0.02, 0.05), r * 0.36, sq=(0.55, 1, 1), sub=2) for q in (-1, 1)], 'muffler'), band_, 'head', detail=1.3)
    f.trousers('#4a443c')
    f.boots(TAR, high=0.6, fold='#5a4a3a')
    tar = oilskin('#40464a')
    f.vest(tar, 'leather', long=0.4, w=1.08, laces='#c9b48a')
    f.loincloth(tar, long=0.24, tatter=0.15, w=1.12, belt=None, y=0.01)
    f.bracers('#5a3c26', 'leather', t=(0.35, 0.9))
    slung(f, '#c4a970', side=1, turns=3, r=0.0125, wide=1.1)
    f.belt('#3a2416', BRASS, w=1.12)
    # the bell, green in its hollows, its crown in his fist
    h = J['handL']
    bronze = paint('#a87a3a', 'metal', rough=0.34, wash_color='#2f6a58', wash=1.0, edge=0.8)
    c = add(h, (0, -0.045 * k, 0))
    prof = [(0, 0.0), (0.028, -0.003), (0.043, -0.016), (0.05, -0.04), (0.054, -0.085), (0.066, -0.13), (0.087, -0.162), (0.09, -0.172), (0.08, -0.172), (0.05, -0.12), (0, -0.05)]
    f.fig.add(lathe([(a * k, b * k) for a, b in prof], c=c, seg=36), bronze, 'itemL', detail=1.7)
    f.fig.add(kit.join([ring(add(c, (0, y * k, 0)), R * k, 0.0045 * k, seg=34, rseg=6) for y, R in ((-0.03, 0.05), (-0.1, 0.059), (-0.112, 0.062), (-0.158, 0.086))], 'bands'), bronze, 'itemL', detail=0.7)
    f.fig.add(kit.join([tube([add(c, (q * 0.02 * k, -0.002 * k, 0)), add(c, (q * 0.025 * k, 0.03 * k, 0)), add(c, (0, 0.05 * k, 0))], 0.0095 * k, seg=8) for q in (-1, 1)] + [ball(add(c, (0, -0.175 * k, 0)), 0.024 * k, sub=2)], 'crown'), bronze, 'itemL', detail=0.8)
    # the mallet
    f.hold('R', [(limb((0, -0.09, 0), (0, 0.24, 0), 0.0125, 0.0115, seg=12), paint('#8a6238', 'wood', edge=0.7), 1.0), (limb((0, 0.25, -0.075), (0, 0.25, 0.075), 0.044, 0.044, seg=18, rings=3), paint('#7a5a3a', 'wood', edge=0.7), 1.5), (kit.join([band((0, 0.25, -0.1), (0, 0.25, 0.1), t, t + 0.08, 0.047, 0.047, seg=20) for t in (0.14, 0.78)], 'bands'), paint('#6c6e70', 'metal', rough=0.45), 0.7), (ring((0, 0.25, 0), 0.045, 0.007, rot=(HALF, 0, 0), seg=22, flat=3), paint('#c9b48a', 'cloth'), 0.5)], (0.15, 0, 0))
    f.done()


def ferryman():
    """Old, thin and dark, lost in an ochre oilskin with its hood up: his long oar stands blade upwards, and the lantern of
    the ferry hangs from his other hand."""
    f = coaster('ferryman', 0.8, 0.33, skin='#5e4030', broad=0.9, hunch=0.05, portrait=(0.83, 0.68, -16), armR=(-0.7, 0.4), foreR=(-1.3, 0.16), armL=(-0.55, 0.38), foreL=(-1.05, -0.05), greeting=greet('L', 0.26, 0.2), motion=dict(attack='thrust'))
    J, k = f.J, f.k
    f.hands('fist', 'fist', 1.0)
    face(f, '#2a1a10', age=1.0, jaw=0.9, chin=1.05, nose=1.3, nose_w=1.2, cheek=1.2, mouth=0.9, brows='#d9d6cc')
    f.beard('#d9d6cc', 0.7, width=0.8)
    skin_ = oilskin(OCHRE)
    f.robe(skin_, sleeves=False, flare=0.72, folds=6, width=1.04, hem=0.1 * k, open_front=0.3, under='#4a5a5e', detail=1.8)
    f.sleeves(skin_, to=0.78, r=1.14, puff=0.15)
    f.trousers('#3a3a3a')
    f.boots(TAR, high=0.4)
    f.mantle(skin_, r=0.135, drop=0.1, points=1, jag=0.0, gap=0.3)
    f.hood(skin_, peak=0.25, open_=1.1, size=1.1)
    f.belt('#c4a970', None)
    corks(f, [round_waist(f, a, -0.03, 1.12) for a in (-1.15, -0.85, -0.55)], 'hips', 0.02, '#a83c2a')
    L = 1.2 * k
    foot = -f.grip_at(L) * L
    wood = paint('#9a7a4e', 'wood', edge=0.7, wash=1.0)
    y0, y1 = foot + 0.86 * k, foot + L
    vane = sheet(lambda u, v: ((u - 0.5) * 0.115 * k * kit.smoothstep(-0.12, 0.4, v) * (1 - 0.25 * max(0, v - 0.85) / 0.15), y0 + (y1 - y0) * v, 0.006 * k * math.cos((u - 0.5) * math.pi)), 10, 16, 0.013 * k, 'vane')
    tip = sheet(lambda u, v: ((u - 0.5) * 0.118 * k * (1 - 0.12 * v), y1 - (0.075 - 0.076 * v) * k, 0.006 * k * math.cos((u - 0.5) * math.pi)), 10, 5, 0.0165 * k, 'tip')
    f.staff([(limb((0, foot, 0), (0, y0 + 0.2 * k, 0), 0.0135 * k, 0.0105 * k, seg=12), wood, 1.0), (vane, wood, 1.5), (tip, paint('#a83c2a', 'paint', edge=0.8, dirt=0.3), 0.8), (limb((0, -0.05 * k, 0), (0, 0.06 * k, 0), 0.0165 * k, 0.0165 * k, seg=12), f.leather('#4a2e1c'), 0.6)], tilt=(0.0, 0, 0))
    lantern(f, add(J['handL'], (0, -0.03 * k, 0.005 * k)), 'itemL', 1.55)
    f.done()


def wrecker():
    """She lit the false lamps: a tarred black coat, red hair blown sideways, a scar through one brow; a green light hangs
    from her hooked pole, a grapnel from her fist."""
    f = coaster('wrecker', 0.83, 0.34, skin='#d2a083', broad=1.02, portrait=(0.83, 0.68, -20), armR=(-0.75, 0.42), foreR=(-1.3, 0.16), armL=(-0.1, 0.42), foreL=(-0.6, 0.05), greeting=greet('L', 0.12, 0.2), motion=dict(attack='sweep'))
    J, k = f.J, f.k
    f.hands('fist', 'fist', 1.0)
    soft_face(f, '#4a7a5a', age=0.2, jaw=0.86, chin=0.92, nose=0.9, brow=0.6, brows='#7a3018', lips='#9a4a40')
    gear.face_paint(f, '#eec0aa', [[(0.4, 0.5, 0.86), (0.46, 0.25, 0.9), (0.52, -0.05, 0.86), (0.6, -0.35, 0.72)]], 0.045)
    f.hair('#9a3a1c', 'long', 1.0, wind=0.6)
    black = oilskin('#34363a', edge=0.9)
    souwester(f, black, y=0.5, front=1.5, back=1.9, tilt=0.12)
    f.trousers('#3f3a36')
    f.boots(TAR, high=0.95, fold='#5a3c26')
    f.robe(black, sleeves=False, open_front=0.55, flare=0.66, folds=6, width=1.04, hem=0.1 * k, tatter=0.12, detail=1.8)
    f.sleeves(black, to=0.8, r=1.1, puff=0.08)
    # the collar stands up
    n = J['neck']
    f.fig.add(sheet(lambda u, v: (lambda a, R: (math.sin(a) * R, n[1] + (-0.02 + 0.075 * v) * k, n[2] + math.cos(a) * R * 0.95))(math.pi + (u - 0.5) * 2 * 2.45, f.sw * (0.58 + 0.2 * v)), 30, 6, 0.009 * k, 'collar'), black, 'torso', detail=1.0)
    scarf(f, '#b8432c', tail=0.17, turns=2)
    f.belt('#5a3c26', '#8d949c')
    # the pole and its lying lamp
    L = 1.0 * k
    top = L * (1 - f.grip_at(L))
    f.staff(hafted.shaft(-f.grip_at(L) * L, top, 0.0125 * k, '#54463a', wrap='#8a6a42', collars=(0.26 * k,)), tilt=(0.0, 0, 0))
    e = add(J['handR'], (0, top, 0))
    iron = paint('#55565c', 'metal', rough=0.5, edge=0.9)
    crook = [add(e, (0, -0.01 * k, 0)), add(e, (0, 0.045 * k, 0.01 * k)), add(e, (0, 0.07 * k, 0.045 * k)), add(e, (0, 0.045 * k, 0.085 * k)), add(e, (0, 0.022 * k, 0.082 * k))]
    f.fig.add(tube(crook, [0.013 * k, 0.012 * k, 0.0105 * k, 0.009 * k, 0.004 * k], seg=9), iron, 'itemR', detail=0.9)
    lantern(f, add(crook[3], (0, -0.012 * k, 0)), 'itemR', 1.6, '#54f08a', 2.6)
    # the grapnel, on its line
    g = add(J['handL'], (0, -0.02 * k, 0))
    b = add(g, (0, -0.15 * k, 0))
    arms = [tube([b, add(b, (math.cos(a) * 0.035 * k, -0.02 * k, math.sin(a) * 0.035 * k)), add(b, (math.cos(a) * 0.062 * k, 0.012 * k, math.sin(a) * 0.062 * k)), add(b, (math.cos(a) * 0.06 * k, 0.045 * k, math.sin(a) * 0.06 * k))], [0.0095 * k, 0.0095 * k, 0.008 * k, 0.0008 * k], seg=7) for a in (0.4, 1.97, 3.54, 5.11)]
    f.fig.add(kit.join([limb(b, add(b, (0, 0.1 * k, 0)), 0.0095 * k, 0.0085 * k, seg=8), ring(add(b, (0, 0.112 * k, 0)), 0.013 * k, 0.004 * k, rot=(HALF, 0, 0), seg=14, rseg=6)] + arms, 'grapnel'), iron, 'itemL', detail=1.4)
    f.fig.add(kit.join([tube([add(b, (0, 0.115 * k, 0)), g, add(g, (0.02 * k, 0.03 * k, -0.02 * k))], 0.0065 * k, seg=7)] + [ring(add(g, (0.0, (-0.012 - 0.008 * i) * k, 0)), (0.04 + 0.006 * (i % 2)) * k, 0.0062 * k, rot=(HALF, 0, 0.15 * i), sq=1.5, seg=24, rseg=6) for i in range(3)], 'line'), paint('#c4a970', 'cloth', grain=1.4, scale=0.5), 'itemL', detail=0.9)
    f.done()


def chandler():
    """Round, pink and pleased with his prices: a striped jersey, a red cap, a rod of new-dipped candles in one hand and one
    of them lit in the other, a coil of his best rope over the shoulder."""
    f = coaster('chandler', 0.75, 0.38, skin='#e0a68a', broad=1.24, legs=0.94, stance=0.03, portrait=(0.8, 0.76, -16), armR=(-0.6, 0.45), foreR=(-1.65, 0.05), armL=(-0.6, 0.5), foreL=(-1.75, 0.25), greeting=greet('R', 0.16, 0.4), motion=dict(heavy=0.45))
    J, k = f.J, f.k
    f.body(arm=1.08, leg=1.08, belly=1.2, muscle=0.25, neck=1.15, legs=False, hands=('fist', 'fist'))
    face(f, '#3a5a6a', r=0.073, age=0.2, jaw=1.14, chin=1.0, nose=1.05, nose_w=1.35, cheek=1.35, mouth=0.9, brows='#8a5a2c')
    P, r = f.P, f.r
    f.hair('#8a5a2c', 'short', 0.6)
    f._hair(kit.fuse([tube([P(q * 0.03, -0.32, 1.08), P(q * 0.32, -0.42, 1.04), P(q * 0.62, -0.36, 0.86), P(q * 0.86, -0.12, 0.72)], [r * 0.12, r * 0.16, r * 0.11, r * 0.01], seg=8) for q in (-1, 1)], voxel=r * 0.05), '#8a5a2c', detail=1.0)
    knit_cap(f, '#b53c2a', y=0.36, h=0.98, slouch=0.6, bobble='#e6dcc6')
    f.trousers('#4a4a48')
    f.boots(TAR, high=0.45, fold='#5a4a3a')
    cream = wool('#ddd2b4')
    at = f.vest(cream, long=0.35, w=1.16, collar=True)
    f.sleeves(cream, to=0.78, r=1.16, puff=0.15)
    y0, y1 = J['waist'][1], J['shoulderL'][1]
    stripe = wool('#33536e')
    f.fig.add(kit.join([sheet(lambda u, v, y=y: at(u * TAU, y + (v - 0.5) * 0.019 * k, 1.05), 44, 2, 0.006 * k) for y in [y0 + (y1 - y0) * t for t in (-0.2, 0.03, 0.26, 0.49, 0.72, 0.94)]], 'stripes'), stripe, 'torso', detail=0)
    for s in 'LR':
        for a, b, bone, r0, ts in ((J['shoulder' + s], J['elbow' + s], 'arm' + s, 0.0535, (0.2, 0.45, 0.7)), (J['elbow' + s], J['hand' + s], 'fore' + s, 0.0455, (0.12, 0.38, 0.62))):
            f.fig.add(kit.join([band(a, b, t, t + 0.11, r0 * k, r0 * k * 0.97, seg=22) for t in ts], 'stripes'), stripe, bone, detail=0)
    apron(f, '#8f7a56', J['kneeL'][1] + 0.01, 'cloth', wide=0.95, bib=0.4, out=1.3, straps='#5a4a34')
    slung(f, '#c4a970', side=1, turns=3, r=0.011, wide=1.24)
    # the rod, the candles hanging from it by their wicks
    h = J['handL']
    A, B = add(h, (-0.06 * k, 0, 0.012 * k)), add(h, (0.19 * k, 0.012 * k, 0.012 * k))
    f.fig.add(limb(A, B, 0.0085 * k, 0.0085 * k, seg=10), paint('#8a6238', 'wood', edge=0.7), 'itemL', detail=0.7)
    pts = [lerp(A, B, t) for t in (0.4, 0.52, 0.64, 0.76, 0.88, 0.97)]
    tallow = paint('#efe0b0', 'cloth', edge=0.4, wash=0.5, grain=0.2)
    f.fig.add(kit.join([lathe([(0, 0), (0.0125 * k, 0.003 * k), (0.0135 * k, 0.012 * k), (0.0095 * k, 0.1 * k), (0.004 * k, 0.112 * k), (0, 0.113 * k)], c=add(p, (0, -(0.14 + 0.012 * (i % 2)) * k, 0)), seg=12) for i, p in enumerate(pts)], 'candles'), tallow, 'itemL', detail=1.5)
    f.fig.add(kit.join([tube([p, add(p, (0, -0.036 * k, 0))], 0.0028 * k, seg=5, samples=1) for p in pts], 'wicks'), paint('#6a5a40', 'cloth'), 'itemL', detail=0.4)
    # the lit one, in its dish
    c = add(J['handR'], (0, 0.024 * k, 0.014 * k))
    f.fig.add(lathe([(0, 0), (0.03 * k, 0), (0.044 * k, 0.012 * k), (0.04 * k, 0.013 * k), (0.016 * k, 0.006 * k), (0.016 * k, 0.022 * k), (0, 0.022 * k)], c=c, seg=22), paint(BRASS, 'metal', rough=0.3), 'itemR', detail=0.9)
    f.fig.add(limb(add(c, (0, 0.01 * k, 0)), add(c, (0, 0.085 * k, 0)), 0.0135 * k, 0.012 * k, seg=12), tallow, 'itemR', detail=0.7)
    f.fig.add(tube([add(c, (0, 0.092 * k, 0)), add(c, (0, 0.108 * k, 0)), add(c, (0.003 * k, 0.142 * k, 0))], [0.006 * k, 0.0115 * k, 0.0008 * k], seg=9), paint('#ffb042', 'glow', emit=2.8), 'itemR', detail=0.7)
    f.done()


def saltchild():
    """Ten or so, barefoot, in a hat and an oilskin that somebody bigger has left her: she holds out a green bottle with a
    paper rolled in it."""
    f = coaster('saltchild', 0.56, 0.28, skin='#dba684', pose='pray', broad=0.88, portrait=(0.8, 0.78, -14), armR=(-0.65, 0.34), foreR=(-1.45, -0.35), armL=(-0.65, 0.34), foreL=(-1.45, -0.35), greeting=greet('L', 0.2, 0.0), motion=dict(cadence=2.2, twitch=0.3))
    J, k = f.J, f.k
    f.body(arm=0.9, leg=0.85, belly=0.9, muscle=0.2, hands=('open', 'open'), feet='bare', chest=0.8)
    soft_face(f, '#3a7a86', r=0.061, age=0.0, jaw=0.98, chin=0.6, nose=0.45, brow=0.2, cheek=0.8, eye=1.4, lid=0.08, skull=(0.96, 1.0, 1.0), brows='#b0884e', lips='#c0705c')
    P, r = f.P, f.r
    f.hair('#d9b870', 'long', 0.75, seed=8)
    f.fig.add(kit.join([ball(P(q * x, y, z), r * 0.03, sub=1) for q in (-1, 1) for x, y, z in ((0.34, -0.2, 0.93), (0.48, -0.26, 0.86), (0.58, -0.16, 0.8), (0.44, -0.35, 0.85))], 'freckles'), paint('#b06a40', 'paint'), 'head', detail=0.4)
    yellow = oilskin('#d8a02e')
    souwester(f, yellow, y=0.42, front=1.5, back=2.6, size=1.12, tilt=0.1)
    f.robe(yellow, sleeves=False, flare=0.95, folds=6, width=1.2, hem=0.12 * k, detail=1.6)
    f.sleeves(yellow, to=0.86, r=1.35, puff=0.1)
    for s in 'LR':  # the cuffs, turned back twice
        f.fig.add(band(J['elbow' + s], J['hand' + s], 0.62, 0.92, 0.05 * k, 0.054 * k, seg=20), oilskin('#8a6a34'), 'fore' + s, detail=0.7)
    f.belt('#c4a970', None, w=1.24)
    f.beads('#efe2cc', n=9, r=0.013, drop=0.06, kind='bone')
    # the bottle, between both hands
    c = add(mul(add(J['handL'], J['handR']), 0.5), (0, -0.045 * k, 0.026 * k))
    f.fig.add(lathe([(0, 0), (0.034 * k, 0.0), (0.038 * k, 0.008 * k), (0.038 * k, 0.085 * k), (0.028 * k, 0.108 * k), (0.0135 * k, 0.125 * k), (0.0125 * k, 0.16 * k), (0.016 * k, 0.163 * k), (0.0155 * k, 0.172 * k), (0, 0.172 * k)], c=c, seg=22), glass('#3f9a78', 0.3), 'itemR', detail=1.4)
    f.fig.add(box(add(c, (0, 0.05 * k, 0.034 * k)), (0.036 * k, 0.06 * k, 0.01 * k), bevel=0.003 * k), paint('#efe2c0', 'cloth', wash=0.5), 'itemR', detail=0.4)
    f.fig.add(limb(add(c, (0, 0.168 * k, 0)), add(c, (0, 0.188 * k, 0)), 0.0125 * k, 0.0145 * k, seg=10, rings=2), paint(CORK, 'wood'), 'itemR', detail=0.4)
    f.done()


COAST = dict(harbourmaster=harbourmaster, lampwright=lampwright, netwife=netwife, bellringer=bellringer, ferryman=ferryman, wrecker=wrecker, chandler=chandler, saltchild=saltchild)
