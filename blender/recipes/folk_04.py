"""Goblins, orcs, ogres and giants."""

import math

from families import hafted, humanoid as hu, magic, ranged, weapons
from families.folk import Folk
from families.shapes import crystal, cut_gem, spike
from lib import kit, surface
from lib.kit import add, ball, mul, ring, tube
from lib.mats import paint
from recipes import recipe

HALF = math.pi / 2
UP = (0.35, -HALF, 0)


def spotted(f, dark, r=0.016, gap=0.05, keep=None):
    """Hide markings, for body(dress=...)."""
    def dress(o, tree):
        spots = [kit.aim(ball((0, 0, 0), r * f.k * f.rnd.uniform(0.6, 1.25), sq=(1, 0.22, 1.25), sub=2), n, p) for p, n in surface.spread(o, gap * f.k, f.rnd, keep)]
        f.fig.add(kit.join(spots, 'spots'), dark, 'root', detail=0)
    return dress


def furry(f, mat, long=0.03, spots=None):
    from families.heads import short_coat

    def dress(o, tree):
        short_coat(f.fig, o, mat, f.rnd, long * f.k, lambda p, n: (0, -1, -0.15), spots=spots, gap=long * f.k * 0.6)
    return dress


def patches(f, scale=30, cut=0.62):
    """A test for irregular spots all over."""
    k = scale / f.k
    return lambda p: math.sin(p[0] * k + math.sin(p[1] * k * 0.8)) * math.sin(p[1] * k * 1.1 + 1.3 * math.sin(p[2] * k)) * math.cos(p[2] * k * 0.9) > cut * 0.35


@recipe('mudcreek_goblin')
def mudcreek_goblin():
    f = Folk('mudcreek_goblin', 0.56, 0.27, '#707a40', pose='guard', broad=0.95, legs=0.82, hunch=0.035, crouch=0.02, stance=0.02, headY=0.5, flare='#b8d04a', motion=dict(attack='overhead', twitch=0.5))
    f.body(arm=0.78, leg=0.8, belly=0.8, gut=0.25, feet='claw', hands=('fist', 'claw'), hand=1.25)
    f.head(r=0.072, ears='bat', ear=1.0, nose=2.0, nose_w=1.3, chin=1.3, jaw=1.05, brow=1.4, mouth=1.0, cheek=1.3, eyes='#ffd02a', eye_glow=2.0, eye_r=1.25, age=0.8)
    P, r = f.P, f.r
    teeth = [spike(P(x * 0.095, -0.5 - 0.02 * x * x * 0.3, 0.93 - 0.02 * x * x), (0, -1 if i % 2 else 1, 0.1), r * 0.16, r * 0.05, 5) for i, x in enumerate(range(-3, 4))]
    f.fig.add(kit.join(teeth, 'teeth'), paint('#e6dcae', 'bone'), 'head', detail=0.8)
    f.loincloth('#5d432a', long=0.21, tatter=0.8, belt='#3a2a1a')
    f.bracers('#4a3220', 'leather')
    f.hold('R', hafted.club(0.34, 0.013, 0.03, knots=5), (0.5, -HALF, 0))
    f.done()


@recipe('ochre_kobold')
def ochre_kobold():
    f = Folk('ochre_kobold', 0.52, 0.25, '#a8702e', 'scale', pose='guard', broad=0.86, legs=0.95, hunch=0.03, crouch=0.025, flare='#ffc04a', motion=dict(attack='thrust', twitch=0.6))
    f.body(arm=0.72, leg=0.74, belly=0.75, feet='claw', hands=('fist', 'claw'), hand=1.15, muscle=0.5)
    f.muzzle(0.058, long=1.15, wide=0.6, tip=0.42, ear='point', ear_size=1.25, eye='#ffe03a', glow=2.2, teeth=4, fang=0.3, gape=0.18, nose='#2a1710')
    f.horns('nub', '#3a2a1c', 0.16, ridges=2)
    f.vest('#7a5634', long=0.45, trim=None, laces='#d0b080', tatter=0.05)
    front = f.belt('#3e2817', 'iron', y=-0.01)
    f.fig.add(kit.fuse([ball(add(front, (0.075, -0.03, -0.035)), 0.026, sq=(1, 1.1, 0.8)), ball(add(front, (0.075, -0.008, -0.037)), 0.02, sq=(1.1, 0.5, 0.9))], 0.004), f.leather('#6b4526'), 'hips', detail=0.7)
    f.fig.add(kit.join([ball(add(f.on_chest(a, y), (0, 0, 0.001)), 0.02, sq=(1.2, 1, 0.3)) for a, y in ((0.45, 0.32), (-0.5, 0.285))], 'patch'), f.leather('#9a7044'), 'torso', detail=0)
    tail(f, [(0, -0.02, -0.05), (0, -0.12, -0.12), (0.02, -0.18, -0.19), (0.05, -0.16, -0.27)], [0.028, 0.02, 0.012, 0.002])
    f.hold('R', weapons.sword(0.17, 0.034, 0.011, 'ridge', guard='bar', guard_w=0.075, pommel='ball', grip=0.075, metal=paint('#8d9299', 'metal', rough=0.4)), (0.75, -HALF, 0), scale=1.15)
    f.done()


def tail(f, pts, rad, mat=None, detail=0.9):
    """A tail hung from the hips: points relative to the pelvis, in tail1..3."""
    h = f.J['hip']
    p = [add(h, mul(q, f.k)) for q in pts]
    for i in range(3):
        f.fig.bone('tail%d' % (i + 1), 'tail%d' % i if i else 'hips', p[min(i, len(p) - 2)], p[min(i + 1, len(p) - 1)])
    from families import serpent
    path = serpent.smooth_path(p, 6)
    w = serpent.along(path, [(0, 'hips'), (0.12, 'tail1'), (0.33, 'tail1'), (0.45, 'tail2'), (0.7, 'tail2'), (0.82, 'tail3'), (1, 'tail3')])
    f.fig.add(tube(p, [r * f.k for r in rad], seg=12, samples=6), mat or f.skin, weights=w, detail=detail)
    return p


@recipe('ridgebrow_hobgoblin')
def ridgebrow_hobgoblin():
    f = Folk('ridgebrow_hobgoblin', 0.76, 0.33, '#6d6f3c', pose='guard', broad=1.28, legs=0.88, hunch=0.03, stance=0.03, flare='#d0b04a', motion=dict(attack='overhead'))
    f.body(arm=1.25, leg=1.15, belly=1.0, muscle=1.0, neck=1.3, feet='bare', hands=('fist', 'fist'), hand=1.1)
    f.head(r=0.07, ears='point', ear=0.75, nose=0.8, nose_w=1.8, brow=2.3, jaw=1.4, chin=1.2, mouth=1.0, eyes='#ffb02a', eye_glow=1.6, age=0.9, skull=(0.95, 0.88, 1.0))
    f.tusks(0.55, r=0.8)
    f.hair('#1d1712', 'mohawk', 0.75, cap=False)
    f.straps('#4e321d', studs='iron')
    f.belt('#3a2416', 'iron', h=1.4)
    f.loincloth('#6a4e30', long=0.24, tatter=0.5, belt=None)
    f.pauldron('L', '#6a6d72', 'iron', 0.078, lames=2, spikes=2)
    f.bracers('#4e321d', 'leather', trim='iron')
    f.hold('R', hafted.club(0.42, 0.016, 0.042, '#4a3524', knots=4, spikes=10, bands=(0.62,)), UP)
    f.done()


@recipe('bristleback_gnoll')
def bristleback_gnoll():
    f = Folk('bristleback_gnoll', 0.92, 0.33, '#a8824e', 'fur', pose='staff', broad=1.05, legs=1.05, hunch=0.075, crouch=0.03, headY=0.83, flare='#ffc86a', motion=dict(attack='thrust'))
    dark = paint('#3a281a', 'fur', grain=0.6)
    f.body(arm=1.05, leg=1.0, belly=0.75, feet='claw', hands=('fist', 'claw'), dress=furry(f, f.skin, 0.03, (dark, patches(f))))
    f.muzzle(0.066, pitch=0.2, at=(0, 0, 0.02), long=1.5, wide=0.66, tip=0.5, ear='round', ear_size=1.15, eye='#ffb82a', teeth=5, fang=0.4, gape=0.3, brow=1.1, soft=0.6)
    bristle(f, '#2a1c12', 1.0)
    f.vest('#6b4c2e', long=0.5, tatter=0.08, collar=False, laces='#c0a070')
    f.loincloth('#5a3f26', long=0.2, tatter=0.8)
    f.bracers('#4a3220', 'leather')
    L = 1.02
    f.hold('R', hafted.polearm(hafted.spearhead(0.05, 0.15, paint('#777b80', 'metal', rough=0.5)), length=L, wood='#6a4a2c', collars=(0.9,), wrap='#a08050', grip_at=0.5), (0.1, -HALF, 0), scale=1 / f.k ** 0.6)
    f.done()


def bristle(f, color, size=1.0, down=0.55, detail=1.6, n=10):
    """A bristling mane from the brow over the nape and down the spine."""
    P, r, J, rnd = f.P, f.r, f.J, f.rnd
    m = paint(color, 'fur', grain=0.8, edge=0.6)
    hd = [tube([P(rnd.uniform(-0.12, 0.12), 0.85 - 0.05 * i, 0.35 - 0.24 * i), P(rnd.uniform(-0.15, 0.15), 1.25 * size, 0.2 - 0.32 * i), P(rnd.uniform(-0.15, 0.15), 1.45 * size - 0.05 * i, -0.15 - 0.42 * i)], [r * 0.2, r * 0.17, r * 0.012], seg=6) for i in range(5) for _ in range(2)]
    f.fig.add(kit.join(hd, 'mane'), m, 'head', detail=detail)
    a, b = add(J['neck'], (0, 0.02, -0.02)), add(J['waist'], (0, 0.02, -f.sw * 0.6))
    c = add(J['chest'], (0, 0.03, -f.sw * 0.78))
    path = [kit.F(p) for p in kit._spline([kit.V(q) for q in (a, c, b)], n)]
    back = []
    for i, p in enumerate(path[:int(len(path) * (0.45 + down))]):
        L = (0.095 - 0.045 * i / len(path)) * f.k * size
        for x in (-0.022, 0, 0.022):
            q = add(p, (x * f.k, 0, 0))
            back.append(tube([q, add(q, (x * 0.6, L * 0.45, -L * 0.65)), add(q, (x * 1.2 + rnd.uniform(-0.01, 0.01), L * 0.35, -L * 1.2))], [0.017 * f.k, 0.014 * f.k, 0.0007], seg=6))
    f.fig.add(kit.join(back, 'mane'), m, 'torso', detail=detail)


GREEN = '#637243'


def orc_face(f, r=0.076, skin=None, tusk=0.8, **o):
    f.head(r=r * f.k ** 0.6, mat=skin, **{**dict(age=0.8, jaw=1.4, chin=1.25, nose=0.6, nose_w=1.7, brow=1.7, cheek=1.2, ears='point', ear=0.6, mouth=0.95, snout=0.1, eyes='#ffb02a', eye_glow=1.8, eye_r=0.9), **o})
    f.tusks(tusk)


@recipe('hatchet_orc')
def hatchet_orc():
    f = Folk('hatchet_orc', 0.86, 0.34, GREEN, pose='guard', broad=1.3, legs=0.94, hunch=0.025, stance=0.025, flare='#ffb04a')
    f.body(arm=1.25, leg=1.1, belly=0.95, muscle=0.9, neck=1.35, legs=False, hands=('fist', 'fist'))
    orc_face(f)
    f.hair('#171210', 'topknot', 1.0)
    f.trousers('#4a3a2a')
    f.boots('#3a2618', high=0.6, fold='#6a4e30')
    f.vest('#6b4728', long=0.4, laces='#c9a878', tatter=0.05, studs='iron')
    f.belt('#2e1d12', 'iron', h=1.3)
    f.bracers('#4a3020', 'leather')
    f.hold('R', hafted.hatchet(0.36), UP, scale=1.15)
    f.hold('L', weapons_buckler(), (0.05, 0.45, 0), (0.03, 0.0, 0.05), scale=0.8)
    f.done()


def weapons_buckler():
    """A small round shield of iron over wood, face forward."""
    iron, wood = paint('#7d8086', 'metal', rough=0.45), paint('#5a3c24', 'wood')
    disc = kit.lathe([(0, 0.02), (0.07, 0.018), (0.115, 0.004), (0.12, -0.004), (0.115, -0.012), (0, -0.004)], rot=(HALF, 0, 0), seg=36)
    boss = kit.lathe([(0, 0.05), (0.02, 0.046), (0.036, 0.026), (0.046, 0.014), (0, 0.014)], rot=(HALF, 0, 0), seg=24)
    out = [(disc, wood, 1.2), (boss, iron, 0.9), (ring((0, 0, 0), 0.117, 0.0085, rot=(HALF, 0, 0), seg=40), iron, 0.8)]
    for i in range(8):
        a = i / 8 * 2 * math.pi
        out.append((ball((math.cos(a) * 0.088, math.sin(a) * 0.088, 0.0125), 0.007, sub=2), iron, 0))
    return out


@recipe('orc_hexer')
def orc_hexer():
    f = Folk('orc_hexer', 0.82, 0.32, GREEN, pose='staff', broad=1.1, legs=0.95, hunch=0.05, tall=0.95, flare='#8ad0ff', motion=dict(cadence=1.4))
    f.hands(neck=1.3, r=1.2)
    f.robe('#2c2f63', tatter=0.8, under='#1c1a2c', belt='#4a3220', hang=0.09, seed=7)
    orc_face(f, 0.072, ears=None, eyes='#9ad8ff', eye_glow=2.4)
    f.hood('#262a58', peak=0.25, tatter=0.6)
    front = f.belt('#4a3220', None)
    bones = [tube([add(front, (x, 0, -abs(x) * 0.35)), add(front, (x, -0.03, -abs(x) * 0.35 + 0.004)), add(front, (x, -0.065 - 0.012 * (i % 2), -abs(x) * 0.35 + 0.006))], [0.0085, 0.005, 0.0085], seg=7) for i, x in enumerate((-0.06, -0.03, 0.0, 0.03, 0.06))]
    f.fig.add(kit.join(bones, 'bones'), paint('#ddd0a8', 'bone'), 'hips', detail=0.9)
    L = 0.88
    parts, top, _ = magic.shaft(L, 0.0125, '#3a2a1e', 0.02, 5, f.grip_at(L))
    for a in (0.3, 2.4, 4.5):
        parts.append((tube([add(top, (0, -0.02, 0)), add(top, (math.cos(a) * 0.036, 0.02, math.sin(a) * 0.036)), add(top, (math.cos(a) * 0.02, 0.065, math.sin(a) * 0.02))], [0.0105, 0.009, 0.001], seg=7), paint('#3a2a1e', 'wood'), 0.6))
    parts.append((ball(add(top, (0, 0.03, 0)), 0.021, sq=(1.1, 0.9, 1)), paint('#9fd4ff', 'glow', emit=2.4), 0.9))
    f.staff(parts)
    f.done()


IRON = dict(rough=0.42, edge=0.9, vary=0.1)


@recipe('orc_zealot')
def orc_zealot():
    f = Folk('orc_zealot', 0.88, 0.34, GREEN, pose='guard', broad=1.32, legs=0.95, hunch=0.02, flare='#ff8a4a', motion=dict(cast='staff', attack='overhead'))
    f.hands(neck=1.5, r=1.35, right='fist', left='open')
    f.robe('#6e1b1c', trim='bronze', belt='#2e1d12', hang=0.05, cuff=0.062, tabard='#3a1012', flare=0.8)
    f.mantle('#4e1214', drop=0.085, points=8, jag=0.0, trim='bronze')
    orc_face(f, 0.076, eyes='#ffd06a', tusk=0.9)
    P, r = f.P, f.r
    f.fig.add(ring(P(0, 0.45, -0.05), r * 0.98, r * 0.07, sq=1.05, seg=36, flat=1.8), paint('bronze', 'metal'), 'head', detail=0.7)
    icon(f, (0, f.J['chest'][1] + 0.02, f.J['chest'][2] + f.sw * 1.12), 0.04)
    for x in (-0.055, 0.055):
        icon(f, (x, f.J['waist'][1] - 0.16, f.sw * 1.17), 0.022, bone='hips')
    f.hold('R', hafted.mace(0.44, 'flanges', 0.062, 6, wood='#3a2818', wrap='#5a1a1c', collars=(0.05, 0.12)), UP, scale=1.1)
    f.done()


def icon(f, at, r, color='bronze', bone='torso'):
    """A round iron or bronze badge with a sunken fist-like rune."""
    m = paint(color, 'metal', rough=0.36)
    f.fig.add(kit.lathe([(0, 0.18 * r), (r * 0.8, 0.16 * r), (r * 0.86, 0.3 * r), (r, 0.26 * r), (r, 0), (0, 0)], c=at, rot=(HALF, 0, 0), seg=28), m, bone, detail=0.8)
    p = lambda x, y: add(at, (x * r, y * r, r * 0.24))
    f.fig.add(kit.join([tube([p(0, -0.6), p(0, 0.6)], r * 0.1, seg=5), tube([p(-0.45, 0.35), p(0, 0.05), p(0.45, 0.35)], r * 0.1, seg=5), tube([p(-0.35, -0.35), p(0, -0.1), p(0.35, -0.35)], r * 0.1, seg=5)], 'rune'), paint('#2a1c12', 'metal'), bone, detail=0)


@recipe('scarhide_orc')
def scarhide_orc():
    f = Folk('scarhide_orc', 0.92, 0.36, '#6b703c', pose='guard', broad=1.42, legs=0.95, hunch=0.025, stance=0.03, flare='#ff9a3a', motion=dict(attack='overhead'))
    f.body(arm=1.35, leg=1.15, muscle=1.0, neck=1.4, legs=False, hands=('fist', 'fist'))
    orc_face(f, tusk=1.0)
    P, r = f.P, f.r
    iron = paint('#5c5f66', 'metal', **IRON)
    cap = kit.lathe([(0, 1.12 * r), (0.5 * r, 1.03 * r), (0.9 * r, 0.7 * r), (1.08 * r, 0.3 * r), (1.12 * r, 0.12 * r)], c=P(0, 0.06, -0.06), seg=40, sq=1.06)
    kit.solidify(cap, r * 0.1)
    f.fig.add(cap, iron, 'head', detail=1.2)
    f.fig.add(ring(P(0, 0.24, -0.06), r * 1.13, r * 0.08, sq=1.06, seg=36, flat=1.6), paint('#3b3d43', 'metal'), 'head', detail=0.7)
    f.horns('bull', '#cbbd95', 0.24)
    f.trousers('#3d3226')
    mail = [paint('#6a6d74', 'metal', **IRON), paint('#54575e', 'metal', **IRON), paint('#7d6f5c', 'metal', **IRON)]
    f.vest('#3a3530', 'leather', long=0.75, scales=mail, trim='#4a4c52', rows=13)
    f.belt('#3a2416', 'iron', h=1.5)
    for s in 'LR':
        f.pauldron(s, '#5c5f66', '#8a7a5c', 0.09, lames=2, spikes=3 if s == 'R' else 1)
    f.bracers('#54575e', trim='#3a3c42')
    f.boots('#2e2219', high=0.6, fold='#5a4a38')
    f.hold('R', weapons.axe(0.56, 1, 0.13, 0.24, 0.06, metal=paint('#6f737a', 'metal', **IRON), top=None, bands=(0.4, 0.8), beard=0.5), UP)
    f.done()


@recipe('gnoll_bonesinger')
def gnoll_bonesinger():
    f = Folk('gnoll_bonesinger', 0.88, 0.33, '#ab8a58', 'fur', pose='staff', broad=0.98, legs=1.04, hunch=0.09, crouch=0.03, headY=0.78, tall=1.0, flare='#7ae0c8', motion=dict(cadence=1.4))
    dark = paint('#3f2c1c', 'fur', grain=0.6)
    f.body(arm=0.92, leg=0.92, belly=0.7, feet='claw', hands=('fist', 'claw'), dress=furry(f, f.skin, 0.03, (dark, patches(f, 34))))
    f.muzzle(0.064, pitch=0.25, at=(0, 0, 0.02), long=1.45, wide=0.62, tip=0.46, ear='round', ear_size=1.2, eye='#7af0d0', glow=2.8, teeth=5, fang=0.4, gape=0.25, soft=0.6)
    bristle(f, '#2e2016', 0.8, down=0.2)
    f.loincloth('#6b4c2c', long=0.3, tatter=0.6)
    ochre, teal = paint('#b07a2a', 'cloth', wash=0.95, dirt=0.3), paint('#2a7a74', 'cloth', wash=0.95, dirt=0.3)
    f.mantle(ochre, r=0.15, drop=0.13, points=9, jag=0.05)
    f.mantle(teal, r=0.1, drop=0.075, points=9, jag=0.035, y=0.008)
    f.beads('#e0d4ae', 11, 0.0095, 0.105, big=True, teeth=True)
    plume = [feather_at(add(f.J['neck'], (x * f.k, -0.055 - 0.02 * (1 - abs(x) / 0.09), 0.105 - abs(x) * 0.35)), (x * 3, -1, 0.25), 0.075, 0.012) for x in (-0.085, -0.05, 0.05, 0.085)]
    f.fig.add(kit.join(plume, 'feathers'), paint('#c8502a', 'fur', grain=0.4), 'torso', detail=1.0)
    front = f.belt('#3a2618', None)
    mask(f, add(front, (0, -0.02, 0.012)), 0.042)
    L = 0.98
    parts, top, at = magic.shaft(L, 0.014, '#5a4028', 0.022, 9, f.grip_at(L), wrap='#a8432a')
    wood = paint('#5a4028', 'wood')
    parts.append((tube([add(top, (0, -0.04, 0)), add(top, (0.05, 0.02, 0)), add(top, (0.055, 0.08, 0.01)), add(top, (0.02, 0.11, 0.015))], [0.013, 0.011, 0.009, 0.001], seg=8), wood, 0.7))
    parts.append((tube([add(top, (0, -0.04, 0)), add(top, (-0.045, 0.03, 0)), add(top, (-0.04, 0.1, 0.01))], [0.013, 0.0105, 0.001], seg=8), wood, 0.7))
    from families.trinkets import skull
    parts += [(p[0], p[1], 0.7) for p in skull(add(top, (0.004, 0.035, 0.01)), 0.026)]
    for i in range(4):
        a = top if i % 2 else at(0.86)
        x = (-0.045, 0.05, 0.035, -0.03)[i]
        parts.append((feather_at(add(a, (x, 0.02 if i % 2 else 0, 0)), (x * 5, -1, 0.1), 0.085, 0.013), paint(('#2a7a74', '#c8502a')[i % 2], 'fur', grain=0.4), 0.6))
    parts.append((ball(at(0.72), 0.018, sq=(1, 0.8, 1)), paint('#5affd8', 'glow', emit=2.0), 0.4))
    f.staff(parts)
    f.done()


def feather_at(at, d, long, wide):
    from families.wings import feather
    return feather(at, d, long, wide, (0, 0, 1))


def mask(f, at, r, bone='hips'):
    """A carved wooden face with horns, worn on the belt."""
    m = paint('#8a5a30', 'wood', edge=0.7)
    p = lambda x, y, z=0.0: add(at, (x * r, y * r, z * r))
    o = kit.fuse([ball(p(0, 0, 0), r, sq=(0.75, 1.05, 0.35)), tube([p(-0.5, 0.32, 0.3), p(0, 0.2, 0.42), p(0.5, 0.32, 0.3)], r * 0.12, seg=6), tube([p(0, 0.2, 0.35), p(0, -0.15, 0.5)], r * 0.12, seg=6)], r * 0.07, 1)
    f.fig.add(o, m, bone, detail=0.9)
    f.fig.add(kit.join([ball(p(k * 0.3, 0.08, 0.32), r * 0.14, sq=(1.2, 0.7, 0.5), sub=2) for k in (-1, 1)] + [ball(p(0, -0.45, 0.3), r * 0.2, sq=(1.3, 0.5, 0.5), sub=2)], 'holes'), paint('#140c08', 'paint'), bone, detail=0)
    f.fig.add(kit.join([tube([p(k * 0.45, 0.75), p(k * 0.95, 1.15), p(k * 0.8, 1.7)], [r * 0.17, r * 0.12, r * 0.01], seg=7) for k in (-1, 1)], 'horns'), paint('#d8caa0', 'bone'), bone, detail=0.6)


@recipe('trunkbearer_ogre')
def trunkbearer_ogre():
    f = Folk('trunkbearer_ogre', 1.1, 0.44, '#a98a68', pose='guard', broad=1.55, legs=0.78, hunch=0.05, stance=0.04, headY=0.93, neckY=0.87, flare='#e0b070', motion=dict(attack='overhead'), upper=0.2, fore=0.2, armL=(-0.1, 0.45), foreL=(-0.45, 0.1))
    f.body(arm=1.7, leg=1.35, belly=1.15, muscle=0.9, neck=1.6, gut=1.0, feet='bare', hands=('fist', 'open'), hand=1.0, dress=scars(f))
    f.head(r=0.08, ears='round', ear=0.9, nose=0.5, nose_w=1.8, brow=1.9, jaw=1.45, chin=1.3, mouth=1.0, cheek=1.3, eyes='#f0d070', eye_glow=0.8, eye_r=0.8, skull=(0.92, 0.85, 0.95), age=0.7)
    f.tusks(0.35, r=0.9)
    f.hair('#3a2a1c', 'topknot', 0.4)
    f.loincloth('#5a4430', long=0.24, tatter=0.5, fur='#4a3626', belt=None)
    rope(f)
    f.hold('R', hafted.club(0.62, 0.026, 0.078, '#5a4630', knots=11, hide='#6d4e32', gnarl=0.007, seed=5), (0.5, -HALF, 0))
    f.done()


def scars(f, n=9, depth=0.005):
    def dress(o, tree):
        rnd, J, sw = f.rnd, f.J, f.sw
        for i in range(n):
            q = rnd.choice((-1, 1))
            c = rnd.choice((add(J['chest'], (q * sw * 0.5, rnd.uniform(-0.05, 0.05), sw)), add(lerp3(J['shoulderL' if q > 0 else 'shoulderR'], J['elbowL' if q > 0 else 'elbowR'], rnd.random()), (q * 0.08, 0, 0.05))))
            a = rnd.uniform(-0.6, 0.6)
            pts = [add(c, (math.sin(a) * t * 0.05 * f.k, math.cos(a) * t * 0.05 * f.k, 0)) for t in (-1, -0.3, 0.3, 1)]
            surface.groove(o, [p for p, _ in surface.lay(tree, pts)], 0.009 * f.k, depth * f.k)
    return dress


lerp3 = kit.lerp


def rope(f, color='#a8884e', y=0.0, turns=3, r=0.012):
    """A heavy rope belt with a knot and two ends."""
    J, k = f.J, f.k
    m = paint(color, 'cloth', grain=0.8)
    yy = J['waist'][1] - 0.02 * k + y
    R = max(f.sw * 0.82, J['hipL'][0] + f.leg_r * 1.05) * 1.02
    for i in range(turns):
        f.fig.add(ring((0, yy + (i - turns / 2 + 0.5) * r * 1.8 * k, 0), R, r * k, sq=0.95, seg=40), m, 'hips', detail=0.6)
    c = (0, yy, R * 0.95 + r * k)
    f.fig.add(kit.fuse([ball(c, r * 2.4 * k)] + [tube([c, add(c, (x * k, -0.06 * k, 0.01)), add(c, (x * 1.5 * k, -0.15 * k, 0.005))], [r * 1.0 * k, r * 0.9 * k, r * 1.2 * k], seg=8) for x in (-0.02, 0.024)], 0.004), m, 'hips', detail=0.8)


@recipe('cinnabar_imp')
def cinnabar_imp():
    f = Folk('cinnabar_imp', 0.5, 0.25, '#b0281c', pose='claws', broad=0.85, legs=0.9, hunch=0.025, crouch=0.02, headY=0.45, tall=0.6, flare='#ff7a2a', motion=dict(twitch=0.6))
    f.claw = '#1a100e'
    f.body(arm=0.68, leg=0.7, belly=0.75, feet='claw', hands=('claw', 'claw'), hand=1.2, muscle=0.8, gut=0.15)
    f.head(r=0.064, ears='bat', ear=0.8, nose=1.5, nose_w=0.9, chin=1.7, jaw=0.95, brow=1.5, mouth=1.0, cheek=1.3, eyes='#ffd83a', eye_glow=3.0, eye_r=1.15, age=0.8)
    grin(f)
    f.horns('imp', '#17110f', 0.2, ridges=5)
    wings(f, '#7a1512', '#8a1c16', 0.46, 'raised')
    spade_tail(f, '#17110f')
    f.done()


def grin(f, color='#efe4c0', w=0.5, n=9, y=-0.5):
    P, r = f.P, f.r
    f.fig.add(tube([P(-w, y + 0.12, 0.68), P(-w * 0.5, y - 0.03, 0.88), P(0, y - 0.07, 0.94), P(w * 0.5, y - 0.03, 0.88), P(w, y + 0.12, 0.68)], [r * 0.03, r * 0.09, r * 0.1, r * 0.09, r * 0.03], seg=8), paint('#1c0808', 'skin'), 'head', detail=0.6)
    t = []
    for i in range(n):
        x = (i / (n - 1) - 0.5) * 2
        c = P(x * w * 0.85, y - 0.07 + 0.17 * x * x + (0.06 if i % 2 else -0.06), 1.05 - 0.26 * x * x)
        t.append(spike(c, (0, -1 if i % 2 else 1, 0.1), r * 0.17, r * 0.065, 5))
    f.fig.add(kit.join(t, 'teeth'), paint(color, 'bone'), 'head', detail=0.9)


def wings(f, skin, arm, size, shape='folded', z=None, thick=0.014, **kw):
    from families import wings as wg
    m, a = paint(skin, 'leather', wash=0.85, edge=0.45, vary=0.1, scale=2) if isinstance(skin, str) else skin, paint(arm, 'skin') if isinstance(arm, str) else arm
    for s, q in (('L', 1), ('R', -1)):
        root = (q * f.sw * 0.45, f.J['shoulderL'][1] - 0.02 * f.k, f.J['chest'][2] - f.sw * 0.75)
        wg.membrane(f.fig, s, root, size, m, a, shape, arm=thick, **kw)


def spade_tail(f, tip, curl=1.0, thick=1.0, mat=None):
    p = tail(f, [(0, -0.0, -0.06), (0.01, -0.12, -0.17), (0.08, -0.2, -0.26), (0.2, -0.13, -0.27), (0.25, 0.02, -0.22), (0.21, 0.1, -0.19)], [r * thick for r in (0.026, 0.018, 0.013, 0.011, 0.009, 0.008)], mat=mat)
    e, d = p[-1], kit.norm(kit.sub(p[-1], p[-2]))
    side = kit.norm(kit.F(kit.V(d).cross(kit.V((0, 0, 1)))))
    k = f.k * 0.062
    out = [add(e, add(mul(d, y * k), mul(side, x * k))) for x, y in ((0, 1.6), (0.8, 0.3), (0.95, -0.35), (0.25, 0.0), (0, -0.2), (-0.25, 0.0), (-0.95, -0.35), (-0.8, 0.3))]
    c = add(e, mul(d, 0.4 * k))
    f.fig.add(kit.join([kit.sheet(lambda u, v, a=a, b=b: kit.lerp(c, kit.lerp(a, b, u), v), 2, 3, 0.012 * f.k) for a, b in zip(out, out[1:] + out[:1])], 'spade'), paint(tip, 'bone', edge=0.7), 'tail3', detail=0.8)


@recipe('longarm_troll')
def longarm_troll():
    f = Folk('longarm_troll', 1.08, 0.4, '#83867a', 'skin', pose='hang', broad=1.15, legs=0.92, hunch=0.13, crouch=0.035, stance=0.03, headY=0.9, neckY=0.86, upper=0.27, fore=0.27, armR=(-0.2, 0.3), foreR=(-0.4, 0.06), armL=(-0.25, 0.3), foreL=(-0.5, 0.06), flare='#a8c08a', motion=dict(attack='claw', heavy=0.35))
    f.claw = '#5a564c'
    moss = paint('#4f5e2e', 'fur', grain=0.8, edge=0.5)

    def dress(o, tree):
        kit.noise_displace(o, 0.006, 0.05, seed=2)
        kit.noise_displace(o, 0.003, 0.016, seed=5)
        lumps, patch = [], []
        for p, n in surface.spread(o, 0.034, f.rnd, lambda p, n: p[1] > 0.12):
            if n[1] > 0.1 and math.sin(p[0] * 23) + math.cos(p[1] * 19 + p[2] * 12) > 0.35:
                patch += [kit.aim(ball((0, 0, 0), 0.0105, sq=(1.2, 0.5, 1.2), sub=1), n, add(p, tuple(f.rnd.uniform(-0.016, 0.016) for _ in range(3)))) for _ in range(8)]
            elif f.rnd.random() < 0.35:
                lumps.append(ball(p, f.rnd.uniform(0.005, 0.011), sub=2))
        f.fig.add(kit.join(lumps, 'warts'), f.skin, 'root', detail=0)
        f.fig.add(kit.join(patch, 'moss'), moss, 'root', detail=0)
    f.body(arm=1.2, leg=1.05, belly=0.8, muscle=1.0, neck=1.4, feet='claw', hands=('claw', 'claw'), hand=1.35, dress=dress)
    f.head(r=0.078, ears='point', ear=0.95, nose=2.6, nose_w=2.6, chin=1.5, jaw=1.15, brow=1.8, mouth=1.0, cheek=1.2, eyes='#e8d85a', eye_glow=1.6, eye_r=0.85, age=1.0, skull=(0.85, 0.95, 1.0))
    f.tusks(0.5, '#c9bd92', 0.9)
    f.hair('#2c3f22', 'wild', 1.1)
    f.loincloth('#5b4a36', long=0.24, tatter=0.9, belt='#3a2c1c')
    f.done()


def face_brute(f, at, bone, r=0.074, **o):
    f.head(r=r, at=at, bone=bone, **{**dict(ears='round', ear=0.8, nose=0.6, nose_w=1.7, brow=1.9, jaw=1.4, chin=1.2, mouth=1.0, cheek=1.2, eyes='#f0c860', eye_glow=1.0, eye_r=0.85, age=0.85), **o})


@recipe('quarrelling_ogre')
def quarrelling_ogre():
    f = Folk('quarrelling_ogre', 1.12, 0.45, '#b08a62', pose='dual', broad=1.75, legs=0.76, hunch=0.045, stance=0.045, headY=0.965, neckY=0.88, upper=0.2, fore=0.18, flare='#e0b070', motion=dict(attack='sweep'))
    a, b = f.second_head(0.1)
    t = f.body(arm=1.65, leg=1.35, belly=1.15, muscle=1.0, neck=0.3, gut=0.75, hands=('fist', 'fist'), dress=scars(f))
    f.necks(t, (a, b), 0.042)
    face_brute(f, a, 'head', 0.086)
    grin(f, n=7)
    f.beard('#4a2c18', 0.7)
    f.hair('#4a2c18', 'short', 0.8)
    face_brute(f, b, 'headB', 0.083, nose=0.9, jaw=1.25, brow=2.2)
    f.beard('#1f1712', 1.2)
    f.tusks(0.6)
    f.loincloth('#5a4430', long=0.24, fur='#5b452f', belt='#3a2618')
    for s, sd in (('R', 6), ('L', 12)):
        f.hold(s, hafted.club(0.5, 0.022, 0.06, '#6a5236' if s == 'R' else '#54402c', knots=8, gnarl=0.006, seed=sd), (0.5, -HALF, 0.25 if s == 'L' else -0.25))
    f.done()


@recipe('one_eyed_shepherd')
def one_eyed_shepherd():
    f = Folk('one_eyed_shepherd', 1.12, 0.43, '#8d6a50', pose='hurl', broad=1.5, legs=0.92, hunch=0.02, stance=0.045, headY=1.03, neckY=0.93, tall=1.38, upper=0.2, fore=0.2, flare='#ffc04a', motion=dict(attack='overhead'))
    f.body(arm=1.55, leg=1.35, belly=0.95, muscle=1.15, neck=1.6, hands=('open', 'fist'))
    f.head(r=0.098, ears='round', nose=0.5, nose_w=1.8, brow=0.5, jaw=1.35, chin=1.3, mouth=0.9, cheek=1.1, eyes='#8d6a50', eye_r=0.3, age=0.6, skull=(0.95, 0.95, 0.95))
    P, r = f.P, f.r
    hide = f.skin
    f.fig.add(kit.fuse([tube([P(-0.62, 0.42, 0.62), P(-0.3, 0.62, 0.82), P(0, 0.66, 0.88), P(0.3, 0.62, 0.82), P(0.62, 0.42, 0.62)], [r * 0.13, r * 0.2, r * 0.22, r * 0.2, r * 0.13], seg=9), tube([P(-0.42, 0.18, 0.72), P(-0.2, -0.02, 0.84), P(0.2, -0.02, 0.84), P(0.42, 0.18, 0.72)], [r * 0.07, r * 0.1, r * 0.1, r * 0.07], seg=8)], r * 0.05, 2), hide, 'head', detail=1.0)
    f.fig.add(ball(P(0, 0.32, 0.76), r * 0.4, sub=4), paint('#efe2bd', 'skin', rough=0.15, wash=0.3, edge=0), 'head', detail=1.0)
    f.fig.add(ball(P(0, 0.32, 1.05), r * 0.235, sq=(1, 1, 0.55), sub=3), paint('#ff9a1a', 'glow', emit=1.2), 'head', detail=0.9)
    f.fig.add(ball(P(0, 0.32, 1.16), r * 0.105, sq=(1, 1, 0.4), sub=2), paint('#080504', 'paint', edge=0), 'head', detail=0.7)
    f.beard('#3a2618', 0.6)
    fleece(f)
    f.straps('#4e321d', cross=False)
    f.loincloth('#8a6e4c', long=0.27, tatter=0.4, belt='#3a2416')
    f.boots('#5a3c24', high=0.25)
    f.fig.add(boulder(add(f.J['handR'], (0.0, 0.115, 0.02)), 0.12, 3), paint('#807c76', 'stone', edge=0.7, vary=0.12), 'itemR', detail=1.4)
    f.done()


def fleece(f, color='#d8cba8', half=True):
    """A sheepskin over the shoulders, thick with curls."""
    J, sw, k = f.J, f.sw, f.k
    curls = []
    n = J['neck']
    for i in range(110):
        a, v = f.rnd.uniform(-2.7, 2.7) + math.pi, f.rnd.random() ** 0.7
        R = 0.055 * k + sw * 0.95 * v
        y = n[1] + 0.012 - 0.1 * k * v ** 1.7
        curls.append(ball((math.sin(a) * R * 1.05, y, n[2] * (1 - 0.3 * v) + math.cos(a) * R * 0.74), f.rnd.uniform(0.018, 0.029) * k, sub=2))
    o = kit.fuse(curls, 0.0065 * k, 1)
    kit.noise_displace(o, 0.004 * k, 0.014 * k, seed=4)
    f.fig.add(o, paint(color, 'fur', grain=0.8, wash=1.0, edge=0.5), 'torso', detail=2.0)


def boulder(c, r, seed=1, cuts=20, sq=(1.08, 0.92, 0.98)):
    import random
    rnd = random.Random(seed)
    pts = []
    for _ in range(cuts + 8):
        d = kit.norm((rnd.gauss(0, 1), rnd.gauss(0, 1), rnd.gauss(0, 1)))
        pts.append(add(c, (d[0] * r * sq[0], d[1] * r * sq[1], d[2] * r * sq[2])))
    from families.shapes import hull
    o = hull(pts)
    kit.bevel(o, r * 0.05, 2, 0.3)
    return o


@recipe('twinskull_ettin')
def twinskull_ettin():
    f = Folk('twinskull_ettin', 1.14, 0.45, '#8b7f70', pose='dual', broad=1.7, legs=0.84, hunch=0.09, stance=0.04, headY=0.975, neckY=0.9, upper=0.21, fore=0.2, flare='#d0c0a0', motion=dict(attack='sweep'))
    a, b = f.second_head(0.105)
    b = add(b, (0, 0.02, 0.01))
    t = f.body(arm=1.5, leg=1.3, belly=0.95, muscle=1.15, neck=0.3, hands=('fist', 'fist'), feet='bare', dress=spotted(f, paint('#5e564c', 'skin'), 0.022, 0.07))
    f.necks(t, (a, b), 0.036)
    face_brute(f, a, 'head', 0.088, jaw=1.6, nose_w=2.2, brow=2.3, skull=(0.95, 0.8, 0.95), ear=1.2)
    f.tusks(1.0, r=1.2)
    face_brute(f, b, 'headB', 0.073, jaw=0.9, nose=1.8, nose_w=1.0, chin=1.6, skull=(0.82, 1.1, 0.95), ears='point', ear=0.7, eyes='#d8e060')
    grin(f, n=7)
    f.hair('#5a5248', 'wild', 0.7)
    f.straps('#4a3020', studs='iron')
    f.belt('#3a2416', 'iron', h=1.6)
    f.loincloth('#5c4630', long=0.25, tatter=0.6, belt=None)
    f.bracers('#4a3020', 'leather', trim='iron')
    for s in 'RL':
        f.hold(s, hafted.mace(0.46, 'ball', 0.064, 18, 0.04, 0.012, wood='#4a4c52', kind='metal', wrap='#3a2418', collars=(0.06, 0.14), metal=paint('#55585f', 'metal', **IRON)), (0.5, -HALF, 0.25 if s == 'L' else -0.25), scale=1.05)
    f.done()


@recipe('wolfmantle_warlord')
def wolfmantle_warlord():
    f = Folk('wolfmantle_warlord', 1.0, 0.41, '#4d6238', pose='guard', broad=1.55, legs=0.98, hunch=0.025, stance=0.035, tall=1.15, boss=True, tris=12000, flare='#ff9a2a', cape=(0.86, -0.12), motion=dict(attack='overhead'))
    f.body(arm=1.4, leg=1.2, neck=1.5, legs=False, hands=('fist', 'fist'), detail=0.9)
    m, t = f.plate(paint('#34363c', 'metal', rough=0.4, edge=0.95, vary=0.1), paint('bronze', 'metal', rough=0.36), shoulders=0.085, spikes=4)
    orc_face(f, 0.078, eyes='#ff7a1e', eye_glow=2.6, tusk=1.2)
    hu.visor_helm(f.fig, f.J, f.r, m, t, horns='#d8cba4')
    P, r = f.P, f.r
    crest = [spike(P(0, 1.2 - 0.25 * abs(i - 1.5) * 0.6, 0.7 - 0.5 * i), (0, 1, -0.25), r * (0.75 - 0.1 * i), r * 0.13, 6) for i in range(4)]
    f.fig.add(kit.join(crest, 'crest'), m, 'head', detail=0.8)
    f.cape('#3b2c26', 0.95, tatter=0.6, fur='#6d6860')
    f.loincloth('#5a1a18', long=0.3, tatter=0.5, belt=None, wrap=False)
    edge = paint('#d08a3a', 'metal', rough=0.3, emit=0.0)
    blade = weapons.sword(0.6, 0.1, 0.024, 'fuller', guard='flared', guard_w=0.2, pommel='wheel', grip=0.16, metal=paint('#6d727a', 'metal', rough=0.34), fit=paint('bronze', 'metal', rough=0.34))
    glow = paint('#ff9a34', 'glow', emit=2.4)
    for k in (-1, 1):
        blade.append((tube([(k * 0.046, 0.12, 0), (k * 0.047, 0.4, 0), (k * 0.042, 0.58, 0), (0, 0.69, 0)], [0.004, 0.0065, 0.006, 0.002], seg=6), glow, 0.6))
    f.hold('R', blade, (0.5, -HALF, 0))
    f.done()


@recipe('skullmitre_patriarch')
def skullmitre_patriarch():
    f = Folk('skullmitre_patriarch', 0.94, 0.37, '#5f7048', pose='guard', broad=1.35, legs=1.0, hunch=0.03, tall=1.18, flare='#ffb84a', motion=dict(cast='staff', attack='overhead', cadence=1.2))
    f.hands(neck=1.5, r=1.3, left='open')
    gold = paint('gold', 'metal', rough=0.34)
    f.robe('#7a1420', trim='gold', under='#2a0f12', open_front=0.55, belt='#5a3a1c', sash='#ff5a2a', cuff=0.07, hang=0.09, tabard='#c08a3a')
    f.vest('#8a1a22', 'cloth', long=0.12, trim='gold', w=1.04)
    f.mantle('#5c0f18', r=0.125, drop=0.09, points=10, jag=0.02, trim='gold')
    orc_face(f, 0.076, eyes='#ffcf5a', tusk=1.0, age=1.0)
    f.beard('#b9b2a2', 1.0, braids=2)
    P, r = f.P, f.r
    # a tall mitre set with iron spikes

    def mitre(u, v):
        a = u * 2 * math.pi
        R = 1.1 + 0.12 * math.sin(v * 2.4) - 0.95 * v ** 3
        h = 0.3 + 1.75 * v * (0.72 + 0.28 * abs(math.cos(a)))
        return P(math.sin(a) * R * (1 - 0.1 * v), h, math.cos(a) * R * (1 - 0.55 * v) - 0.08)
    f.fig.add(kit.sheet(mitre, 44, 16, r * 0.08), paint('#7a1420', 'cloth', edge=0.6), 'head', detail=1.5)
    f.fig.add(tube([P(0, 0.35, 1.13), P(0, 1.0, 1.1), P(0, 1.65, 0.7), P(0, 2.05, 0.2)], r * 0.08, seg=6), gold, 'head', detail=0.7)
    f.fig.add(ring(P(0, 0.32, -0.08), r * 1.14, r * 0.09, seg=40, flat=1.7), gold, 'head', detail=0.8)
    f.fig.add(kit.join([spike(P(math.sin(a) * 1.15, 0.42, math.cos(a) * 1.15 - 0.08), (math.sin(a) * 0.4, 1, math.cos(a) * 0.4), r * 0.6, r * 0.09, 6) for a in [i / 9 * 6.283 for i in range(9)]], 'spikes'), paint('#4a4c52', 'metal'), 'head', detail=1.0)
    from families.trinkets import skull
    for s, k in (('L', 1), ('R', -1)):
        for p in skull(add(f.J['shoulder' + s], (k * 0.03, 0.05, 0.03)), 0.045, bone='#b5813f'):
            f.fig.add(p[0], p[1], 'arm' + s, detail=0.8)
    f.hold('R', weapons.flail(0.26, 0.13, 0.05, studs='sharp', wood='#5a1a1c', metal=gold, fit=gold), (0.3, 0.2, 0))
    f.done()


@recipe('hellspark_orc')
def hellspark_orc():
    f = Folk('hellspark_orc', 0.9, 0.34, '#566b45', pose='staff', broad=1.12, legs=1.02, hunch=0.03, tall=1.08, flare='#ff6a1a', motion=dict(cadence=1.4))
    f.hands(neck=1.3, r=1.2, left='claw')
    f.robe('#2a2527', under='#7a1218', open_front=0.7, tatter=0.5, trim='#8a1c1c', trim_kind='cloth', cuff=0.07, hang=0.12, belt='#1c1614', sash='#ff6a1e')
    fn = f.robe_fn
    runes = [tube([mul_xz(fn(u + dx, v), 1.02) for dx, v in ((0, 0.72), (0.012, 0.77), (-0.01, 0.8), (0.006, 0.87))], 0.0034, seg=5) for u in [i / 12 + 0.04 for i in range(12)] for v in (0,)]
    f.fig.add(kit.join(runes, 'runes'), paint('#ff5a1e', 'glow', emit=2.4), weights=f.robe_w, detail=0)
    f.mantle('#1f1b1d', r=0.14, drop=0.05, points=7, jag=0.06)
    bone = paint('#d9cba4', 'bone')
    J, r_ = f.J, []
    for i in range(9):
        a = (i / 8 - 0.5) * 4.4 + math.pi
        c = (math.sin(a) * 0.062, J['neck'][1] - 0.005, J['neck'][2] + math.cos(a) * 0.055)
        r_.append(tube([c, add(c, (math.sin(a) * 0.045, 0.05, math.cos(a) * 0.045)), add(c, (math.sin(a) * 0.05, 0.12 + 0.02 * -math.cos(a), math.cos(a) * 0.05))], [0.012, 0.0095, 0.001], seg=7))
    f.fig.add(kit.join(r_, 'collar'), bone, 'torso', detail=1.3)
    f.beads('#d9cba4', 9, 0.008, 0.075, teeth=True)
    orc_face(f, 0.07, ear=1.0, eyes='#ffc01e', eye_glow=3.2, tusk=0.7, age=1.0)
    f.hair('#1a1414', 'topknot', 1.3)
    L = 0.92
    parts, top, at = magic.shaft(L, 0.0125, '#1c1a20', 0.01, 3, f.grip_at(L))
    parts[0] = (parts[0][0], paint('#1c1a20', 'gem', rough=0.25), 1.4)
    shard = paint('#17151b', 'gem', rough=0.15)
    for i in range(6):
        a = i / 6 * 6.283
        parts.append((crystal(add(top, (math.cos(a) * 0.014, -0.02, math.sin(a) * 0.014)), (math.cos(a) * 0.7, 1, math.sin(a) * 0.7), 0.075 + 0.03 * (i % 2), 0.0125, 5), shard, 0.6))
    parts.append((ball(add(top, (0, 0.045, 0)), 0.026), paint('#ff7a1e', 'glow', emit=3.0), 0.8))
    parts.append((kit.join([ball(add(top, (f.rnd.uniform(-0.05, 0.05), f.rnd.uniform(0.05, 0.15), f.rnd.uniform(-0.05, 0.05))), 0.0045, sub=1) for _ in range(12)], 'sparks'), paint('#ffb04a', 'glow', emit=4.0), 0.9))
    f.staff(parts)
    f.done()


def mul_xz(p, k):
    return (p[0] * k, p[1], p[2] * k)


@recipe('quarry_giant')
def quarry_giant():
    f = Folk('quarry_giant', 1.14, 0.45, '#7c7f83', 'stone', pose='lift', broad=1.6, legs=0.9, hunch=0.02, stance=0.045, headY=1.045, neckY=0.95, tall=1.46, upper=0.2, fore=0.19, flare='#c8c4b8', motion=dict(attack='slam', heavy=0.7), skin_kw=dict(edge=0.75, wash=1.0, vary=0.1))

    def dress(o, tree):
        # chiselled faces and cracks at the joints
        import numpy as np
        a = kit.coords(o)
        rnd = f.rnd
        c = a.copy()
        for _ in range(230):
            i = rnd.randrange(len(a))
            n = kit.normals(o)[i] if _ % 40 == 0 else None
            d = np.array([rnd.gauss(0, 1) for _ in range(3)])
            d /= np.linalg.norm(d)
            near = np.linalg.norm(a - a[i], axis=1) < 0.075
            h = (c[near] @ d).max() - rnd.uniform(0.006, 0.014)
            over = np.maximum(0, c @ d - h) * near
            c -= over[:, None] * d
        kit.set_coords(o, c)
        kit.noise_displace(o, 0.0022, 0.012, seed=3)
        lines = []
        for p, n in surface.spread(o, 0.11, rnd):
            line = [p]
            for _ in range(4):
                line.append(add(line[-1], (rnd.uniform(-0.035, 0.035), rnd.uniform(-0.035, 0.035), rnd.uniform(-0.02, 0.02))))
            lines.append(line)
        f.fig.add(surface.veins(o, lines, 0.0032, 0.007), paint('#2c2c2e', 'stone'), 'root', detail=0)
    f.body(arm=1.65, leg=1.45, belly=1.0, muscle=0.9, neck=1.7, hands=('open', 'open'), dress=dress, detail=2.0)
    f.head(r=0.1, ears=None, nose=0.6, nose_w=2.0, brow=1.5, jaw=1.55, chin=1.7, mouth=0.9, cheek=1.2, eyes='#ffb84a', eye_glow=2.6, eye_r=1.4, age=0.9, skull=(0.95, 1.0, 0.95))
    f.loincloth('#5a4028', long=0.3, tatter=0.3, belt='#33231a')
    m = kit.lerp(f.J['handL'], f.J['handR'], 0.5)
    f.fig.add(boulder(add(m, (0, 0.185, -0.05)), 0.24, 7, 26), paint('#6b665f', 'stone', edge=0.7, vary=0.14), 'itemR', detail=1.6)
    f.done()
