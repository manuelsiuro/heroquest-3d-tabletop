"""The people of Harrow Vale and of Lastlight (src/content/world/folk.ts), with their work in their hands. Built with
the traders' helpers; a pewter band on the base tells them from the traders' brass. Two of Lastlight wear a figure
that was here before them: Odo Wren (figures/companion.py) and Quill Ashby (the scribe of traders.py).
"""

import math

from families import gear, hafted
from families.shapes import chain
from figures import traders
from figures.traders import apron, bag, face, greet, lantern, strap
from families.folk import Folk
from lib import kit
from lib.kit import add, ball, box, lathe, lerp, limb, ring, sheet, tube
from lib.mats import paint
from recipes.rogues_06 import patchwork

HALF = math.pi / 2
PEWTER = '#8d949c'

traders.PORTRAIT.update(reeve=(0.82, 0.7, -16), innkeeper=(0.8, 0.74, -18), priest=(0.82, 0.72, -14), shepherd=(0.78, 0.72, -20), burner=(0.8, 0.72, -16), keeper=(0.79, 0.72, -18), pell=(0.68, 0.58, -16), wendle=(0.73, 0.56, -16))


def villager(name, size, base=0.33, greeting=None, motion=None, band=PEWTER, portrait=None, **st):
    """One of a village: `band` is the metal of the base, a colour for each land. portrait: the frame of the bust, as in PORTRAIT."""
    m = dict(cast='hands', clips=dict(cheer=greeting or greet()), flare='#ffc46a', **(motion or {}))
    f = Folk(name, size, base, base_kind='hero', base_color=band, motion=m, **st)
    f.fig.portrait = portrait or traders.PORTRAIT[name]
    return f


def reeve():
    """A straight-backed woman past sixty: a long green coat, a silver chain of office, the village keys, a tall white rod."""
    f = villager('reeve', 0.82, 0.32, skin='#c99672', broad=0.92, armR=(-0.7, 0.4), foreR=(-1.3, 0.16), armL=(-0.3, 0.3), foreL=(-1.35, -0.3), greeting=greet('L', 0.2, 0.3))
    J, k = f.J, f.k
    f.hands('fist', 'fist', 0.95)
    face(f, '#4a5a6a', age=0.65, jaw=0.9, chin=1.0, nose=1.2, nose_w=0.85, cheek=1.05, mouth=0.85, brows='#8c8880')
    f.hair('#a9a49a', 'tied', 0.8)
    green = paint('#2f5440', 'cloth', edge=0.6, wash=0.9)
    f.trousers('#3a3430')
    f.boots('#2a1c14', high=0.6, fold='#5a3c26')
    f.robe(green, trim='#b9a15a', open_front=0.32, flare=0.7, folds=7, sleeves=False, width=1.02, hem=0.09 * k, under='#8a7a5c')
    f.sleeves(green, to=0.74, r=1.06, puff=0.15)
    f.mantle('#5a4a3c', r=0.11, drop=0.07, points=13, jag=0.014, fur='#7a6a58')
    f.belt('#3a2416', PEWTER)
    silver = paint('#c4ccd4', 'metal', rough=0.3)
    z = J['chest'][2]
    y = lerp(J['waist'], J['shoulderL'], 0.52)[1]
    f.fig.add(chain([(-f.sw * 0.72, J['shoulderL'][1] + 0.03 * k, z + f.sw * 0.5), (-f.sw * 0.34, y + 0.03 * k, z + f.sw * 1.02), (0, y, z + f.sw * 1.12), (f.sw * 0.34, y + 0.03 * k, z + f.sw * 1.02), (f.sw * 0.72, J['shoulderL'][1] + 0.03 * k, z + f.sw * 0.5)], 0.024 * k, 0.015 * k, 0.0042 * k), silver, 'torso', detail=1.1)
    f.fig.add(lathe([(0, 0.006), (0.024, 0.005), (0.026, 0), (0, -0.004)], c=(0, 0, 0), rot=(HALF, 0, 0), seg=20), silver, 'torso', detail=0.8)
    kit.transform(f.fig.parts[-1]['obj'], scale=k, at=(0, y - 0.03 * k, z + f.sw * 1.16))
    # the keys of the village, on a ring in her left hand
    h = J['handL']
    iron = paint('#6a655c', 'metal', rough=0.45)
    f.fig.add(ring(add(h, (0, -0.03 * k, 0.01 * k)), 0.032 * k, 0.0045 * k, rot=(HALF, 0, 0.3), seg=22, rseg=7), iron, 'itemL', detail=0.8)
    keys = []
    for i, x in enumerate((-0.022, 0.0, 0.022)):
        a = add(h, (x * k, -0.058 * k, 0.01 * k))
        b = add(a, (x * 0.5 * k, (-0.055 - 0.012 * (i % 2)) * k, 0.004 * k * i))
        keys += [limb(a, b, 0.0042 * k, 0.0042 * k, seg=7), box(add(b, (0.009 * k, 0.006 * k, 0)), (0.018 * k, 0.014 * k, 0.005 * k), bevel=0.001 * k), ring(a, 0.0085 * k, 0.0032 * k, rot=(HALF, 0, 0), seg=12, rseg=5)]
    f.fig.add(kit.join(keys, 'keys'), iron, 'itemL', detail=1.2)
    L = 0.92 * k
    f.staff(hafted.shaft(-f.grip_at(L) * L, L * (1 - f.grip_at(L)), 0.0105 * k, '#e4ddcc', wrap='#5a3820', collars=(0.3 * k,)), tilt=(0.0, 0, 0))
    f.done()


def innkeeper():
    """As wide as his door: a barrel of a man in shirtsleeves and a linen apron, a foaming tankard held out."""
    f = villager('innkeeper', 0.8, 0.38, skin='#d49a78', broad=1.3, legs=0.95, stance=0.03, armR=(-0.6, 0.45), foreR=(-1.7, 0.12), armL=(-0.1, 0.5), foreL=(-1.5, -0.75), greeting=greet('R', 0.16, 0.5), motion=dict(heavy=0.5))
    J, k = f.J, f.k
    f.body(arm=1.15, leg=1.1, belly=1.12, muscle=0.35, neck=1.15, legs=False, hands=('fist', 'fist'), hand=1.05)
    face(f, '#5a3a20', r=0.074, age=0.35, jaw=1.1, chin=1.05, nose=1.45, nose_w=1.3, cheek=1.25, mouth=1.0, brows='#a4581e')
    f.beard('#b5642a', 0.7, width=1.1)
    f.hair('#b5642a', 'short', 0.7)
    shirt = paint('#e0d3b6', 'cloth', edge=0.5, wash=0.8)
    f.trousers('#5a4632')
    f.boots('#33231a', high=0.5, fold='#5e4028')
    f.vest('#8a3a2a', 'cloth', long=0.3, w=1.16, collar=False)
    f.sleeves(shirt, to=0.42, r=1.16, puff=0.35)
    apron(f, '#e6dcc4', J['kneeL'][1] + 0.01, 'cloth', wide=1.0, bib=0.42, out=1.24, straps='#c9b88f')
    # the tankard: staves, two hoops, a head of foam
    h = J['handR']
    c = add(h, (0.0, 0.01 * k, 0.045 * k))
    wood, hoop = paint('#8a5a30', 'wood', edge=0.7), paint('#7d8187', 'metal', rough=0.4)
    f.fig.add(lathe([(0, -0.05), (0.042, -0.05), (0.038, 0.05), (0.033, 0.05), (0.034, 0.03), (0, 0.03)], c=(0, 0, 0), seg=22), wood, 'itemR', detail=1.3)
    kit.transform(f.fig.parts[-1]['obj'], scale=k, at=c)
    f.fig.add(kit.join([ring(add(c, (0, y * k, 0)), r * k, 0.0045 * k, seg=24, rseg=6, flat=1.6) for y, r in ((-0.032, 0.0425), (0.03, 0.0395))], 'hoops'), hoop, 'itemR', detail=0.8)
    f.fig.add(kit.join([ball(add(c, (math.cos(a) * 0.02 * k, 0.053 * k, math.sin(a) * 0.02 * k)), 0.019 * k, sq=(1, 0.75, 1), sub=2) for a in (0, 1.26, 2.5, 3.8, 5.0)] + [ball(add(c, (0, 0.06 * k, 0)), 0.022 * k, sub=2), ball(add(c, (0.034 * k, 0.03 * k, 0.012 * k)), 0.011 * k, sq=(1, 1.8, 1), sub=2)], 'foam'), paint('#fff6e0', 'cloth', edge=0.2, wash=0.3), 'itemR', detail=1.0)
    # a towel over the left shoulder
    s = J['shoulderL']
    f.fig.add(sheet(lambda u, v: (s[0] * (0.62 + (u - 0.5) * 0.5), s[1] + 0.05 * k - abs(v - 0.45) ** 1.6 * 0.42 * k, J['chest'][2] + (v - 0.45) * 0.3 * k * (1.0 if v > 0.45 else 0.9) + 0.004 * math.sin(u * 14)), 10, 20, 0.009 * k, 'towel'), paint('#b8c4c2', 'cloth', edge=0.6), 'torso', detail=1.0)
    f.done()


def priest():
    """A hedge priest: an undyed habit and a grey hood thrown back, a lantern staff, wooden beads, bare weathered feet."""
    f = villager('priest', 0.82, 0.32, skin='#8a5e42', broad=0.96, hunch=0.02, armR=(-0.75, 0.42), foreR=(-1.35, 0.15), armL=(-0.6, 0.32), foreL=(-1.75, -0.35), greeting=greet('L', 0.3, 0.1))
    J, k = f.J, f.k
    f.hands('fist', 'open', 1.0)
    face(f, '#2c1c10', age=0.5, jaw=0.9, chin=0.95, nose=1.15, nose_w=1.15, cheek=1.0, mouth=1.0, brows='#2a2320')
    f.beard('#4a423c', 0.45, width=0.85)
    cloth = paint('#a08f72', 'cloth', edge=0.6, dirt=0.35, wash=0.9)
    f.robe(cloth, trim='#6a5a44', flare=1.0, folds=9, cuff=0.06, hang=0.075, belt='#c9b48a')
    f.mantle('#6c6a66', r=0.13, drop=0.09, points=1, jag=0.0)
    # the hood lies back on his shoulders
    n = J['neck']
    f.fig.add(kit.join([ring(add(n, (0, 0.012 * k, -0.012 * k)), f.sw * 0.62, 0.021 * k, rot=(0.32, 0, 0), sq=0.95, seg=30), ball(add(n, (0, -0.006 * k, -0.075 * k)), 0.052 * k, sq=(1.15, 0.8, 0.8), sub=3)], 'cowl'), paint('#6c6a66', 'cloth', edge=0.6), 'torso', detail=1.2)
    f.beads('#7a5230', n=15, r=0.0095, drop=0.13, kind='wood')
    y = lerp(J['waist'], J['shoulderL'], 0.12)[1]
    z = J['chest'][2] + f.sw * 1.12
    f.fig.add(kit.join([ring((0, y, z), 0.021 * k, 0.005 * k, rot=(HALF, 0, 0), seg=18, rseg=6), limb((0, y - 0.03 * k, z), (0, y + 0.03 * k, z), 0.0045 * k, 0.0045 * k, seg=7)], 'sign'), paint('#c98f3c', 'metal'), 'torso', detail=0.8)
    L = 0.95 * k
    top = L * (1 - f.grip_at(L))
    f.staff(hafted.shaft(-f.grip_at(L) * L, top, 0.0125 * k, '#6e5234', wrap='#3a2416', collars=(0.2 * k,)), tilt=(0.0, 0, 0))
    h = J['handR']
    rod = [add(h, (0, top - 0.02 * k, 0)), add(h, (-0.01 * k, top + 0.02 * k, 0.03 * k)), add(h, (-0.012 * k, top + 0.012 * k, 0.07 * k))]
    f.fig.add(tube(rod, [0.009 * k, 0.007 * k, 0.005 * k], seg=8), paint('#5a4a34', 'metal'), 'itemR', detail=0.7)
    lantern(f, add(rod[-1], (0, -0.012 * k, 0)), 'itemR', 1.25)
    f.done()


def shepherd():
    """A lean old hillman: a fleece over his shoulders, a slouched felt hat, a long crook, a horn at his side."""
    f = villager('shepherd', 0.78, 0.33, skin='#b87e58', broad=0.94, hunch=0.05, armR=(-0.8, 0.4), foreR=(-1.25, 0.16), armL=(-0.15, 0.34), foreL=(-1.1, -0.35), greeting=greet('L', 0.2, 0.2))
    J, k = f.J, f.k
    f.body(arm=0.9, leg=0.92, belly=0.8, legs=False, hands=('fist', 'open'))
    face(f, '#4a6a7a', age=0.9, jaw=0.9, chin=1.2, nose=1.5, nose_w=0.95, cheek=1.1, brows='#d8d4ca')
    f.beard('#d8d4ca', 0.8, width=0.8)
    f.hair('#d8d4ca', 'short', 1.1)
    gear.hat(f, '#5a5f4a', brim=1.75, crown=0.62, sag=0.2, curl=0.18, wave=0.1, seed=7, y=0.5)
    f.trousers('#6a5a42')
    f.boots('#4a3222', high=0.8, fold='#8a6a48')
    coat = paint('#5f6a52', 'cloth', edge=0.6, dirt=0.35)
    f.vest(coat, 'cloth', long=0.45, w=1.04)
    f.sleeves(coat, to=0.8, r=1.04)
    f.loincloth(coat, 'cloth', long=0.2, tatter=0.35, w=1.1, belt=None, y=0.01)
    f.belt('#3a2416', PEWTER)
    f.mantle('#e6dcc6', r=0.155, drop=0.12, points=17, jag=0.022, gap=0.35, fur='#e6dcc6', kind='fur')
    # the horn on its strap
    p = (-f.sw * 1.12, J['hip'][1] + 0.0 * k, 0.03 * k)
    strap(f, '#5a3820', 1, p)
    f.fig.add(tube([add(p, (0, 0.03 * k, -0.045 * k)), add(p, (-0.02 * k, -0.02 * k, 0.0)), add(p, (-0.015 * k, 0.0, 0.055 * k))], [0.007 * k, 0.015 * k, 0.027 * k], seg=14), paint('#c9b690', 'bone', edge=0.7), 'hips', detail=1.0)
    # the crook
    L = 1.02 * k
    top = L * (1 - f.grip_at(L))
    f.staff(hafted.shaft(-f.grip_at(L) * L, top, 0.0115 * k, '#8a6a42', wrap='#5a3820', collars=()), tilt=(0.0, 0, 0))
    h = J['handR']
    hook = [add(h, (0, top - 0.01 * k + 0.055 * k * math.sin(a) + 0.03 * k, 0.05 * k - 0.05 * k * math.cos(a))) for a in [i / 10 * 4.1 for i in range(11)]]
    f.fig.add(tube([add(h, (0, top - 0.02 * k, 0))] + hook, [0.0115 * k] * 9 + [0.0095 * k, 0.008 * k, 0.006 * k], seg=9), paint('#8a6a42', 'wood', edge=0.7), 'itemR', detail=1.2)
    f.done()


def burner():
    """A charcoal burner black to the elbows: a leather hood, a scorched jerkin, a long rake, a sack of coal on his back."""
    f = villager('burner', 0.8, 0.35, skin='#9a6a4c', broad=1.14, hunch=0.03, armR=(-0.7, 0.42), foreR=(-1.25, 0.18), armL=(-0.2, 0.4), foreL=(-2.1, -0.45), greeting=greet('R', 0.14, 0.7), motion=dict(heavy=0.4, attack='thrust'))
    J, k = f.J, f.k
    f.body(arm=1.08, leg=1.0, belly=0.95, muscle=0.75, legs=False, hands=('fist', 'fist'))
    face(f, '#5a7a8a', age=0.4, jaw=1.05, chin=1.0, nose=1.25, nose_w=1.1, cheek=1.0, brows='#1c1614')
    f.beard('#2a211c', 0.5, width=1.0)
    f.hood('#4a3222', peak=0.12, open_=0.95, kind='leather', size=1.03, shoulders=0.6)
    gear.face_paint(f, '#1e1815', [[(0.42, -0.1, 0.9), (0.6, -0.25, 0.72), (0.66, -0.45, 0.55)], [(-0.5, 0.3, 0.88), (-0.25, 0.42, 0.95)], [(-0.55, -0.15, 0.78), (-0.6, -0.4, 0.62)]], 0.14)
    f.trousers('#38302a')
    f.boots('#241a14', high=0.7, fold='#4a3222')
    f.vest('#5a3e28', 'leather', long=0.45, w=1.05, laces='#2a1a10')
    f.bracers('#2e2019', 'leather', t=(0.2, 0.95))
    f.belt('#241610', PEWTER)
    # the sack, coal showing at its mouth
    zc = J['chest'][2] - f.sw * 1.0 - 0.06 * k
    y0 = J['waist'][1] - 0.02 * k
    sack = lathe([(0, 0.0), (0.075, 0.0), (0.108, 0.05), (0.112, 0.14), (0.088, 0.22), (0.05, 0.25), (0.062, 0.28), (0.052, 0.282), (0, 0.26)], c=(0, 0, 0), seg=34, sq=0.8)
    kit.subdiv(sack, 1)
    kit.noise_displace(sack, 0.012, 0.07, seed=3)
    kit.transform(sack, scale=k * 1.05, at=(0.01 * k, y0, zc))
    f.fig.add(sack, paint('#6e5e46', 'cloth', edge=0.5, dirt=0.5), 'torso', detail=1.6)
    f.fig.add(kit.join([ball((0.01 * k + math.cos(a) * r * k, y0 + (0.285 + 0.014 * (i % 2)) * k, zc + math.sin(a) * r * k), 0.022 * k, sub=1) for i, (a, r) in enumerate(((0, 0.026), (1.3, 0.028), (2.6, 0.024), (3.9, 0.028), (5.1, 0.025), (0, 0.0)))], 'coal'), paint('#17161a', 'stone', edge=0.9), 'torso', detail=0.9)
    f.fig.add(tube([(0.03 * k, y0 + 0.24 * k, zc + 0.03 * k), (f.sw * 0.6, J['shoulderL'][1] + 0.045 * k, J['chest'][2]), J['handL']], 0.0105 * k, seg=8, sq=0.6), f.leather('#3a2618'), 'torso', detail=0.8)
    # the rake
    L = 0.98 * k
    top = L * (1 - f.grip_at(L))
    f.staff(hafted.shaft(-f.grip_at(L) * L, top, 0.012 * k, '#5a4028', wrap='#2a1a10', collars=(0.3 * k,)), tilt=(0.0, 0, 0))
    c = add(J['handR'], (0, top, 0))
    iron = paint('#4b4a4e', 'metal', rough=0.5)
    f.fig.add(kit.join([box(c, (0.15 * k, 0.018 * k, 0.018 * k), bevel=0.004 * k)] + [limb(add(c, (x * k, 0, 0.004 * k)), add(c, (x * k, -0.012 * k, 0.05 * k)), 0.006 * k, 0.003 * k, seg=7) for x in (-0.066, -0.033, 0, 0.033, 0.066)], 'rake'), iron, 'itemR', detail=1.2)
    f.done()


def keeper():
    """The keeper of Lastlight's fire: a short, square old sergeant with one eye, her dented breastplate over a quilted
    coat, a patched blanket for a cloak, a soup ladle carried like a mace and the camp's lantern in the other hand."""
    f = villager('keeper', 0.74, 0.35, skin='#b9805e', broad=1.26, legs=0.94, stance=0.03, armR=(-0.35, 0.5), foreR=(-1.9, 0.2), armL=(-0.35, 0.42), foreL=(-0.75, 0.05), greeting=greet('R', 0.12, 0.5), motion=dict(heavy=0.45, attack='overhead'))
    J, k = f.J, f.k
    f.body(arm=1.12, leg=1.08, belly=1.05, muscle=0.6, neck=1.1, legs=False, hands=('fist', 'fist'), hand=1.05)
    face(f, '#4a6a5a', r=0.072, age=0.85, jaw=0.98, chin=0.95, nose=0.95, nose_w=1.15, cheek=1.15, mouth=0.9, brows='#8f9294')
    P, r = f.P, f.r
    f.hair('#9a9d9e', 'short', 0.95)
    # the eye she left at the gate: a leather patch and its cord
    dark = f.leather('#1e1512')
    f.fig.add(ball(P(0.36, 0.05, 0.93), r * 0.27, sq=(1.0, 0.9, 0.42), rot=(0, 0.3, 0), sub=3), dark, 'head', detail=0.9)
    f.fig.add(kit.join([tube([P(0.5, 0.18, 0.9), P(0.1, 0.52, 0.98), P(-0.6, 0.62, 0.72), P(-1.02, 0.45, 0.05)], r * 0.045, seg=6), tube([P(0.55, 0.02, 0.86), P(0.95, -0.02, 0.4), P(1.04, 0.0, -0.1)], r * 0.045, seg=6)], 'cord'), dark, 'head', detail=0.6)
    gear.face_paint(f, '#e2ab90', [[(-0.62, 0.02, 0.82), (-0.6, -0.3, 0.8), (-0.42, -0.56, 0.86)]], 0.05)
    quilt = paint('#7c3a2c', 'cloth', edge=0.6, dirt=0.3)
    f.trousers('#453a30')
    f.boots('#2c1e16', high=0.75, fold='#5a4028')
    f.loincloth(quilt, 'cloth', long=0.2, tatter=0.15, w=1.12, belt=None, y=0.01)
    f.sleeves(quilt, to=0.86, r=1.1, puff=0.1)
    for q in 'LR':
        f.fig.add(ball(add(J['shoulder' + q], (0, 0.004 * k, 0)), 0.054 * k, sq=(1.05, 1.0, 1.05), sub=3), quilt, 'arm' + q, detail=0.9)
    f.plate('#7f8488', '#5b4a34', w=1.08, arms=False, legs=False)
    f.belt('#3a2416', PEWTER)
    f.mantle('#5d6a58', r=0.135, drop=0.13, points=9, jag=0.012, gap=0.3, trim='#b09a6a')
    # a square of somebody else's blanket, sewn on at the shoulder
    s = J['shoulderL']
    f.fig.add(box(add(s, (-0.03 * k, -0.02 * k, 0.092 * k)), (0.05 * k, 0.05 * k, 0.012 * k), (-0.5, 0.35, 0.12), bevel=0.003 * k), paint('#b0742c', 'cloth', edge=0.7), 'torso', detail=0.8)
    # the ladle, bowl up
    steel = paint('#8d8f90', 'metal', rough=0.38)
    bowl = lathe([(0, -0.036), (0.026, -0.03), (0.043, -0.01), (0.047, 0.012), (0.042, 0.012), (0.037, -0.006), (0.02, -0.022), (0, -0.026)], c=(0, 0.3, 0.046), rot=(0.5, 0, 0), seg=22)
    f.hold('R', [(kit.join([tube([(0, -0.09, 0), (0, 0.1, 0), (0, 0.245, 0.004), (0, 0.285, 0.014)], [0.0085, 0.0075, 0.007, 0.008], seg=9), bowl], 'ladle'), steel, 1.6), (limb((0, -0.1, 0), (0, 0.03, 0), 0.0125, 0.011, seg=10), paint('#6a4426', 'wood'), 0.6)], (0.12, -HALF, 0), scale=0.95)
    lantern(f, add(J['handL'], (0, -0.03 * k, 0.005 * k)), 'itemL', 1.5)
    f.done()


def pell():
    """The runaway apprentice, the reading knocked out of him: the green robe he wore in the crypts (recipes/rogues_06.py),
    sleeves a hand too long, both hands held together so that they touch nothing, freckles, round worried eyes."""
    f = villager('pell', 0.64, 0.29, skin='#e0ac8a', pose='pray', broad=0.84, tall=0.8, armR=(-0.5, 0.36), foreR=(-1.45, -0.3), armL=(-0.5, 0.36), foreL=(-1.45, -0.3), greeting=greet('L', 0.3, 0.0), motion=dict(cadence=2.1, twitch=0.5, attack='slam'))
    f.hands('open', 'open')
    f.robe('#2c5a34', under='#8a7a54', open_front=0.4, cuff=0.085, hang=0.15, folds=8, flare=1.12, width=1.1, hem=0.0, belt='#5a3a20', trim='#8a7a54', trim_kind='cloth')
    patchwork(f, ('#4a7a44', '#7a6a3a', '#3a4a5a'), 16, 0.026)
    face(f, '#4f7a3c', age=0.0, jaw=0.88, chin=0.72, nose=0.6, nose_w=0.85, brow=0.4, cheek=0.95, mouth=0.8, brows='#7a4422')
    P, r = f.P, f.r
    f.hair('#8a4a22', 'short', 1.0)
    f.fig.add(kit.join([ball(P(q * x, y, z), r * 0.028, sub=1) for q in (-1, 1) for x, y, z in ((0.34, -0.2, 0.98), (0.48, -0.26, 0.92), (0.58, -0.17, 0.86), (0.44, -0.36, 0.92))] + [ball(P(0.02, -0.02, 1.13), r * 0.026, sub=1)], 'freckles'), paint('#b06a40', 'paint'), 'head', detail=0.4)
    f.fig.add(kit.join([tube([P(x, 0.95, 0.5), P(x * 1.25, 0.72, 0.98), P(x * 1.6 - 0.12, 0.44, 1.0)], [r * 0.13, r * 0.13, r * 0.01], seg=6) for x in (-0.5, -0.2, 0.12, 0.44)], 'fringe'), paint('#8a4a22', 'fur', grain=0.8), 'head', detail=0.6)
    f.hood('#2c5a34', peak=0.3, open_=1.2, size=1.18)
    gear.vials(f, ('#4ab8ff', '#ffd84a', '#a85aff'), y=-0.05, r=0.018, out=1.22)
    strap(f, '#5a3a20', 1)
    bag(f, (-f.sw * 1.25, f.J['hip'][1] - 0.02 * f.k, 0.01), '#6a4426', w=0.09, h=0.08)
    f.done()


def wendle():
    """The sexton in his right mind: the hat, coat and ragged cape he mowed the dead in (recipes/rogues_06.py), mild tired
    eyes under the brim, a spade in place of the scythe, a hand bell at his belt and earth on his knees."""
    f = villager('wendle', 0.86, 0.32, skin='#c8a084', broad=0.86, legs=1.08, hunch=0.035, tall=1.12, cape=(0.8, -0.09), armR=(-0.55, 0.42), foreR=(-1.1, 0.18), armL=(-0.25, 0.36), foreL=(-1.0, -0.2), greeting=greet('L', 0.26, 0.1), motion=dict(cadence=1.2, attack='thrust'))
    J, k = f.J, f.k
    f.hands('fist', 'open')
    f.robe('#5a4a3a', under='#3a3026', open_front=0.4, cuff=0.062, hang=0.075, tatter=0.45, hem=0.05, belt='#3a2416')
    f.cape('#2a2a5a', long=0.86, tatter=0.7, w=1.05)
    face(f, '#4a6a86', age=1.2, jaw=0.84, chin=1.05, nose=1.4, nose_w=0.95, brow=0.7, cheek=1.2, mouth=0.9, brows='#b9b6ac')
    f.beard('#b4b1a7', 1.5, width=0.85)
    f.hair('#b4b1a7', 'long', 0.5)
    gear.hat(f, '#26265a', brim=1.95, crown=0.95, peak=0.75, lean=1.3, sag=0.12, wave=0.12, band='#7a5a2a', seed=4, y=0.78)
    # earth on the knees of the coat
    mud = paint('#33261a', 'cloth', edge=0.3, dirt=0.6)
    f.fig.add(kit.join([ball(add(f.robe_fn(u, 0.62), (0, 0, -0.004 * k)), 0.034 * k, sq=(1.1, 1.3, 0.35), sub=2) for u in (0.12, 0.88)], 'mud'), mud, 'hips', detail=0.5)
    # the hand bell
    brass = paint('#b98a3c', 'metal', rough=0.32)
    b = (f.sw * 1.1, J['waist'][1] - 0.055 * k, f.sw * 0.5)
    f.fig.add(lathe([(0, 0.026 * k), (0.012 * k, 0.024 * k), (0.017 * k, 0.004 * k), (0.028 * k, -0.018 * k), (0.03 * k, -0.024 * k), (0, -0.02 * k)], c=b, seg=18), brass, 'hips', detail=1.0)
    f.fig.add(limb(add(b, (0, 0.022 * k, 0)), add(b, (0, 0.058 * k, 0)), 0.0065 * k, 0.0085 * k, seg=8), paint('#4a3220', 'wood'), 'hips', detail=0.5)
    # the spade: its blade in the ground, a cross grip on top
    L = 0.8 * k
    foot = -f.grip_at(L) * L
    top = foot + L
    wood = paint('#8a6a44', 'wood', edge=0.7)
    iron = paint('#6c6e70', 'metal', rough=0.42, edge=0.9)
    blade = sheet(lambda u, v: ((u - 0.5) * (0.125 - 0.03 * v ** 3) * k, foot + (0.17 - 0.17 * v) * k, (0.012 * math.cos((u - 0.5) * math.pi) - 0.006) * k), 10, 10, 0.009 * k, 'spade')
    f.staff(
        [
            (limb((0, foot + 0.14 * k, 0), (0, top, 0), 0.0135 * k, 0.012 * k, seg=12), wood, 1.0),
            (limb((-0.045 * k, top, 0), (0.045 * k, top, 0), 0.0125 * k, 0.0125 * k, seg=10), wood, 0.6),
            (blade, iron, 1.6),
            (limb((0, foot + 0.12 * k, 0.004 * k), (0, foot + 0.24 * k, 0), 0.02 * k, 0.016 * k, seg=12), iron, 0.7),
        ],
        tilt=(0.0, 0, 0),
    )
    f.done()


VILLAGERS = dict(reeve=reeve, innkeeper=innkeeper, priest=priest, shepherd=shepherd, burner=burner, keeper=keeper, pell=pell, wendle=wendle)
