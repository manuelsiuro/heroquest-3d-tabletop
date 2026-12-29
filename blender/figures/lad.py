"""The lad: whichever boy of about eleven a quest is out to free (three of the lands have one), so nothing on him belongs to
any of them. Small and thin with a head too big for him, a patched tunic, trousers he has grown out of, somebody's blanket
round his shoulders, and what is left of the rope still on one wrist."""

import math

from families.folk import Folk
from figures.captive import hang
from figures.traders import face
from figures.wares import HALF, TAU, linen, wool
from lib import kit
from lib.anatomy import boot
from lib.kit import add, ball, lerp, mul, norm, ring, sheet, sub, tube
from lib.mats import paint
from recipes.rogues_06 import patchwork


def build():
    f = Folk('lad', 0.6, 0.3, skin='#dcab8c', legs=0.84, broad=0.84, headY=0.55, neckY=0.475, tall=0.68, base_kind='hero', armR=(-0.12, 0.3), foreR=(-0.45, 0.08), armL=(-0.6, 0.3), foreL=(-1.95, -0.62), motion=dict(cadence=2.2, twitch=0.35, armSwing=0.1, cast='hands'))
    # a shove, and a wave with a hop once he is free; the left hand never lets go of the blanket
    back, out = {'armR': (-0.3, 0, -0.1), 'foreR': (-1.3, 0, 0), 'torso': (-0.12, -0.2, 0)}, {'armR': (-1.4, 0, 0.1), 'foreR': (0.3, 0, 0), 'torso': (0.2, 0.25, 0)}
    up = lambda y, side: {'armR': (-0.3, 0, -1.9), 'foreR': (0, 0, side), 'torso': (-0.08, 0, 0.05), 'head': (-0.2, 0, 0), '$pos': (0, y * 0.75, 0)}
    hang(f.fig, dict(attack=[(0, {}), (0.4, back, 'out'), (0.6, out, 'in'), (0.75, out), (1, {})], cheer=[(0, {}), (0.22, up(0.05, -0.5), 'out'), (0.42, up(0, 0.1), 'in'), (0.6, up(0.04, -0.5), 'out'), (0.78, up(0, 0.1), 'in'), (1, {})]), 'R')
    for clip in f.fig.motion['clips'].values():
        for _, pose in clip:
            pose.pop('armL', None)
            pose.pop('foreL', None)
    J, k = f.J, f.k
    f.body(arm=0.78, leg=0.74, belly=0.78, muscle=0.1, hands=('open', 'fist'), feet='bare', chest=0.8, neck=0.8)
    # a child: high round skull, everything else of the face small and low, the cheeks full, nothing carved
    face(f, '#5a4632', eye=1.4, lid=0.075, r=0.082, age=0.0, skull=(1.0, 1.06, 1.0), jaw=0.86, chin=0.5, jowl=0.7, cheek=0.62, brow=0.1, nose=0.25, nose_w=0.72, mouth=0.35, ear=1.15)
    P, r = f.P, f.r
    # brows that rise towards the middle, a small mouth shut tight
    f.fig.add(kit.join([tube([P(q * 0.17, 0.42, 0.92), P(q * 0.36, 0.4, 0.88), P(q * 0.56, 0.3, 0.74)], [r * 0.03, r * 0.042, r * 0.015], seg=6) for q in (-1, 1)], 'brows'), paint('#7a5636', 'fur', grain=0.6), 'head', detail=0.6)
    f.fig.add(tube([P(-0.17, -0.5, 0.815), P(0, -0.505, 0.9), P(0.17, -0.5, 0.815)], [r * 0.012, r * 0.045, r * 0.012], seg=7), paint('#b4685a', 'skin', edge=0.2), 'head', detail=0.5)
    brown = '#7a5636'
    f.hair(brown, 'short', 0.85, seed=5)
    f.hair(brown, 'wild', 0.55, seed=5)
    f.fig.add(kit.join([tube([P(x, 1.0, 0.42), P(x * 1.15 + 0.04, 0.86, 0.86), P(x * 1.3 + d, 0.5 + e, 1.0)], [r * 0.16, r * 0.17, r * 0.015], seg=7) for x, d, e in ((-0.62, -0.08, 0.02), (-0.36, 0.1, -0.05), (-0.1, -0.06, 0.06), (0.16, 0.14, -0.02), (0.42, 0.02, 0.08), (0.64, 0.1, -0.02))] + [tube([P(-0.1, 1.05, -0.2), P(-0.05, 1.4, -0.3), P(0.2, 1.55, -0.38)], [r * 0.16, r * 0.12, r * 0.01], seg=7)], 'fringe'), paint(brown, 'fur', grain=0.8, edge=0.5), 'head', detail=1.0)
    # trousers that stop short of the ankle, patched at the knee; old shoes
    f.trousers('#5e5548', w=0.92, to=0.3)
    for s, c in (('L', '#8a7a5e'), ('R', '#6e4a3a')):
        q = add(J['knee' + s], (0, 0.012 * k, f.leg_r * 0.95))
        f.fig.add(sheet(lambda u, v: add(q, ((u - 0.5) * 0.05 * k, (v - 0.5) * 0.055 * k, -0.5 * (u - 0.5) ** 2 * 0.06 * k)), 5, 5, 0.007 * k), linen(c), 'shin' + s, detail=0.6)
        f.fig.add(boot(J, s, length=0.074 * k, w=0.04 * k, h=0.04 * k, cuff=-0.014 * k), f.leather('#4e3a2a'), 'shin' + s, detail=0.9)
    # the tunic, its sleeves too short as well
    cloth = linen('#a2927a', scale=0.6, grain=0.5)
    f.robe(cloth, sleeves=False, flare=0.42, folds=5, width=1.02, hem=0.27 * k, tatter=0.08)
    f.sleeves(cloth, to=0.12, r=0.82, puff=0.0)
    patchwork(f, ('#8a7c62', '#96704f', '#94866a'), 6, 0.024)
    f.belt('#8f7c58', None)
    # the blanket: heavy wool, slipped behind the free arm, held with the other hand
    top, z = J['neck'][1] + 0.01 * k, J['neck'][2]

    def blanket(u, v):
        a = 0.42 + 3.75 * u
        t = kit.smoothstep(0.0, 0.3, v)
        R = f.sw * (0.62 + 0.86 * t + 0.16 * v) * (1 + 0.05 * math.sin(a * 7) * v)
        end = (0.27 + 0.02 * math.sin(a * 3 + 1) - 0.06 * math.sin(a / 2) ** 2) * k
        y = top - 0.035 * k * kit.smoothstep(2.4, 4.1, a) - (top - end) * v ** 1.2
        return (math.sin(a) * R, y, z + math.cos(a) * R * 0.94)
    grey = wool('#77716a')
    f.fig.add(sheet(blanket, 60, 16, 0.013 * k, 'blanket'), grey, 'torso', detail=2.0)
    for v in (0.8, 0.88):
        f.fig.add(tube([add(blanket(i / 60, v), mul(norm((blanket(i / 60, v)[0], 0, blanket(i / 60, v)[2])), 0.006 * k)) for i in range(61)], 0.0055 * k, seg=6, samples=1), wool('#b9ae98'), 'torso', detail=0)
    f.fig.add(tube([blanket(i / 40, 0.0) for i in range(41)], 0.014 * k, seg=9, samples=1), grey, 'torso', detail=0.9)
    # the rope: two turns, and two frayed ends on a bone of their own, which the clips keep hanging (figures/captive.py)
    rope = paint('#c0a46e', 'cloth', grain=1.4, scale=0.5, edge=0.6)
    el, h = J['elbowR'], J['handR']
    d = norm(sub(h, el))
    w = lerp(el, h, 0.84)
    knot = add(w, (-0.006 * k, 0, 0.026 * k))
    turns = [kit.aim(ring((0, y * k, 0), 0.0265 * k, 0.0075 * k, seg=18, rseg=7), d, w) for y in (-0.008, 0.007)] + [ball(knot, 0.0135 * k, sub=2)]
    f.fig.bone('chainR', 'foreR', knot, add(knot, (0, -0.05 * k, 0)))
    bits = []
    for x, L in ((-0.022, 0.095), (0.012, 0.06)):
        end = add(knot, (x * k, -L * k, 0.014 * k))
        bits.append(tube([knot, add(knot, (x * 0.7 * k, -L * 0.45 * k, 0.016 * k)), end], 0.0072 * k, seg=7))
        bits += [tube([end, add(end, (q * 0.009 * k, -0.02 * k, e * k))], [0.004 * k, 0.001 * k], seg=5) for q, e in ((-1, 0.0), (0, 0.006), (1, 0.0))]
    f.fig.add(kit.join(turns, 'rope'), rope, 'foreR', detail=1.2)
    f.fig.add(kit.join(bits, 'ends'), rope, 'chainR', detail=1.4)
    f.done()
