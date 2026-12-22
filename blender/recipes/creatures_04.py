"""Dungeon, orcs, elves, beasts, swamp, snakes, shoals."""

import math
import random

from families import humanoid as hu, ooze, quadruped, serpent, weapons
from families.magic import shaft
from families.shapes import band, coil, cut_gem, hold
from lib import kit, surface
from lib.anatomy import biped, boot, fist, head, mannequin, open_hand, plinth, robe_weights, skirt_weights
from lib.figure import Figure
from lib.kit import add, ball, box, lathe, lerp, limb, mul, ring, sheet, tube
from lib.mats import paint
from recipes import recipe

HALF = math.pi / 2


@recipe('blackiron_orc')
def blackiron_orc():
    fig = Figure('blackiron_orc', height=0.98, base_r=0.4, tris=8000, motion=dict(attack='overhead', shoot='throw', cadence=1.35, stride=0.46, heavy=0.65, armSwing=0.2, lean=0.05, flare='#ff7a2a'))
    J = biped(fig, hu.stand(0.94, broad=1.42, legs=0.96, hunch=0.03, stance=0.03, crouch=0.012, armR=(-0.25, 0.42), foreR=(-1.0, 0.1), armL=(-0.35, 0.5), foreL=(-1.05, -0.1), upper=0.18, fore=0.165))
    fig.socket('itemL', J['handL'])
    plinth(fig, 'monster')
    skin = paint('#5f7a45', 'skin', wash=0.85, edge=0.4)
    iron = paint('#2c2d32', 'metal', rough=0.42, edge=0.95, vary=0.1)
    trim = paint('#7d6a4c', 'metal', rough=0.42)
    dark = paint('#1d1713', 'leather')
    body = fig.skin('body', dark, voxel=0.0065, detail=0.9)
    mannequin(body, J, dict(arm=0.05, leg=0.062, muscle=0.7, chest=0.98, belly=1.1, neck=0.056))
    hands = fig.skin('hands', dark, voxel=0.004, detail=1.0)
    fist(hands, J, 'R', 0.042)
    fist(hands, J, 'L', 0.04)
    hu.plate_torso(fig, J, iron, trim, w=1.05)
    hu.plate_limbs(fig, J, iron, trim, arm=0.05, leg=0.06)
    for s in 'LR':
        hu.pauldron(fig, J, s, iron, trim, 0.098, lames=3, spikes=3)
        fig.add(boot(J, s, length=0.082, w=0.052, h=0.04, cuff=0.02), iron, 'shin' + s)
    r = 0.084
    hs, c, _ = head(fig, J, skin, dict(r=r, age=0.8, jaw=1.4, chin=1.3, nose=0.55, nose_w=1.7, brow=1.7, cheek=1.2, ears=None, mouth=0.95, snout=0.12, eyes='#ffb02a', eye_glow=2.6, eye_r=0.85))
    P = hu.on_head(J, r)
    hs.add(ball(P(0, -0.66, 0.5), r * 0.5, sq=(1.35, 0.5, 1.05)), 'head')
    for k in (-1, 1):
        fig.add(tube([P(k * 0.36, -0.62, 0.88), P(k * 0.42, -0.36, 1.08), P(k * 0.47, -0.02, 1.05)], [r * 0.14, r * 0.11, r * 0.01], seg=8), paint('#e6dcb8', 'bone'), 'head', detail=1.0)
    hu.visor_helm(fig, J, r, iron, trim, plume='#a3161c')
    # a red cloth between the tassets
    sk = skirt_weights(J, 0.45)
    y0 = J['waist'][1] - 0.03

    def flap(u, v):
        a = (u - 0.5) * 0.9
        rr = 0.155 + 0.02 * v
        return (math.sin(a) * rr, y0 - v * (0.26 + 0.02 * math.sin(u * 23)), math.cos(a) * rr * 0.86 + 0.012 + 0.008 * math.sin(u * 15) * v)
    fig.add(sheet(flap, 16, 14, 0.008), paint('#7a1a1a', 'cloth', dirt=0.35), weights=sk, detail=0.9)
    steel = paint('#8d939b', 'metal', rough=0.34)
    hold(fig, weapons.sword(length=0.44, width=0.082, thick=0.02, section='fuller', guard='flared', guard_w=0.16, metal=steel, fit=iron, grip=0.12), 'itemR', J['handR'], (0.55, -HALF, 0))
    worn = weapons.kite(height=0.5, width=0.31, face='#3f3a35', charge='#7a1a1a', rim=iron, boss=trim, device='cross')
    hold(fig, worn, 'itemL', add(J['handL'], (0.035, 0.01, 0.055)), (0.05, 0.42, 0))
    fig.finish()


@recipe('emberwright')
def emberwright():
    fig = Figure('emberwright', height=0.92, base_r=0.31, tris=8000, motion=dict(attack='thrust', cast='staff', shoot='throw', cadence=1.7, stride=0.36, heavy=0.1, armSwing=0.12, lean=0.04, flare='#ff7a1e'))
    J = biped(fig, hu.stand(0.86, broad=0.88, legs=1.06, armR=(-0.5, 0.42), foreR=(-1.0, 0.2), armL=(-0.35, 0.5), foreL=(-1.35, 0.2)))
    fig.socket('itemL', add(J['handL'], (0, 0.06, 0.02)))
    plinth(fig, 'monster')
    skin = paint('#b9a7b5', 'skin', wash=0.7, edge=0.3)
    red = paint('#6e1016', 'cloth', wash=0.95, edge=0.55)
    char = paint('#1c1719', 'cloth', edge=0.6)
    gold = paint('gold', 'metal', rough=0.32)
    weights = robe_weights(J)
    fn = hu.robe(fig, J, red, flare=0.95, folds=10, fold_depth=0.075)
    # a charred over-robe, open in front and cut to points
    pts = lambda u: 0.55 + 0.45 * abs(math.sin(u * math.pi * 7))

    def coat(u, v):
        a = (u - 0.5) * 2 * (math.pi - 0.62 - 0.35 * v)
        uu = (a + math.pi + math.pi) / (2 * math.pi) % 1.0
        p = fn(uu, 0.05 + v * (0.52 + 0.24 * pts(u)))
        return (p[0] * 1.09, p[1], p[2] * 1.09 - 0.004)
    fig.add(sheet(coat, 84, 26, 0.007), char, weights=weights, detail=1.9)
    fig.add(tube([add(coat(u / 84, 1.0), (0, 0, 0)) for u in range(0, 85)], 0.0042, seg=6, samples=1), gold, weights=weights, detail=1.1)
    for u in (0, 1):
        fig.add(tube([coat(u, v / 14) for v in range(15)], 0.0045, seg=6, samples=2), gold, weights=weights, detail=0.7)
    fig.add(hu.hem_flames(fn, n=20, h=0.13, r=0.0042), gold, weights=weights, detail=0)
    fig.add(ring((0, J['waist'][1] + 0.005, 0), 0.0865, 0.012, sq=0.86, seg=32, flat=1.9), char, 'torso', detail=0.7)
    fig.add(cut_gem((0, J['waist'][1] + 0.005, 0.087), 0.017, rot=(HALF, 0, 0)), paint('#ff5a1e', 'glow', emit=2.0), 'torso', detail=0.6)
    for s in 'LR':
        k = 1 if s == 'L' else -1
        cuff = hu.sleeve(fig, J, s, red, r0=0.028, r1=0.056, hang=0.075)
        fig.add(tube([cuff(i / 24, 1.0) for i in range(25)], 0.0042, seg=6, samples=1), gold, 'fore' + s, detail=0.6)
        # sharp shoulders
        sh = J['shoulder' + s]
        for i in range(3):
            a = add(sh, (k * 0.004, 0.02 - i * 0.012, 0))
            fig.add(sheet(lambda u, v, a=a, i=i: add(a, (k * (v * (0.085 - i * 0.012)), 0.018 - 0.01 * v + 0.03 * v * v * (2 - i) - 0.03 * (u - 0.5) ** 2 * 4 * (1 - v) - i * 0.02 * v, (u - 0.5) * 0.085 * (1 - v ** 1.5))), 8, 8, 0.006), char if i != 1 else gold, 'arm' + s, detail=0.6)
        fig.add(boot(J, s, length=0.052, w=0.026, h=0.024), char, 'shin' + s, detail=0.6)
    hands = fig.skin('hands', skin, voxel=0.0028, detail=1.1)
    fist(hands, J, 'R', 0.022)
    open_hand(hands, J, 'L', 0.022)
    # a high collar
    n = J['neck']

    def collar(u, v):
        a = (u - 0.5) * 4.4 + math.pi
        rr = 0.052 + 0.045 * v
        return (math.sin(a) * rr, n[1] - 0.03 + v * (0.075 + 0.03 * -math.cos(a)), n[2] + math.cos(a) * rr * 0.9)
    fig.add(sheet(collar, 24, 6, 0.006), char, 'torso', detail=1.0)
    fig.add(tube([collar(i / 24, 1) for i in range(25)], 0.0042, seg=6, samples=1), gold, 'torso', detail=0.5)
    r = 0.062
    head(fig, J, skin, dict(r=r, age=0.35, jaw=0.86, chin=0.9, nose=1.05, nose_w=0.75, brow=1.0, cheek=1.25, ears='point', ear=1.15, mouth=0.5, eyes='#ff9a2a', eye_glow=3.0, brows='#e8e2ea', skull=(0.86, 1.02, 0.98)))
    P = hu.on_head(J, r)
    hair = paint('#e4dde6', 'fur', grain=0.7, edge=0.5)
    locks = [ball(P(0, 0.42, -0.24), r * 0.96, sq=(0.98, 0.82, 0.98))]
    rnd = random.Random(3)
    for i in range(17):
        a = (i / 16 - 0.5) * 3.5
        x, z = math.sin(a), -math.cos(a)
        locks.append(tube([P(x * 0.72, 0.75, z * 0.62 - 0.1), P(x * 0.98, 0.1, z * 0.98 - 0.1), P(x * 0.95, -0.8, z * 1.1 - 0.12), P(x * 0.8, -1.9 - rnd.uniform(0, 0.5), z * 1.35 - 0.1)], [r * 0.2, r * 0.23, r * 0.18, r * 0.015], seg=7, samples=4))
    fig.add(kit.fuse(locks, voxel=0.0034, relax=1), hair, 'head', detail=1.6)
    silver = paint('silver', 'metal', rough=0.25)
    fig.add(ring(P(0, 0.44, -0.06), r * 1.03, r * 0.065, rot=(0.12, 0, 0), sq=1.04, seg=36, flat=1.7), silver, 'head', detail=0.8)
    fig.add(tube([P(-0.3, 0.36, 0.95), P(0, 0.95, 0.98), P(0.3, 0.36, 0.95)], r * 0.05, seg=6), silver, 'head', detail=0.4)
    fig.add(ball(P(0, 0.52, 1.0), r * 0.16, sq=(0.8, 1.2, 0.6), sub=2), paint('#ff5a1a', 'glow', emit=3.4), 'head', detail=0.7)
    # the scorched staff: a brass brazier head holding a ruby
    H = J['handR']
    parts, top, _ = shaft(length=0.86, r=0.0105, wood='#3a2a20', crook=0.005, seed=6, grip_at=H[1] / 0.86 / math.cos(0.08))
    brass = paint('#c08a3c', 'metal', rough=0.34)
    parts.append((lathe([(0, -0.03), (0.014, -0.028), (0.013, 0.0), (0.026, 0.012), (0.03, 0.024), (0, 0.024)], c=top, seg=20), brass, 0.9))
    for i in range(5):
        a = i / 5 * 2 * math.pi
        ca, sa = math.cos(a), math.sin(a)
        parts.append((tube([add(top, (ca * 0.024, 0.02, sa * 0.024)), add(top, (ca * 0.048, 0.055, sa * 0.048)), add(top, (ca * 0.034, 0.1, sa * 0.034)), add(top, (ca * 0.044 - sa * 0.012, 0.135, sa * 0.044 + ca * 0.012))], [0.009, 0.0085, 0.006, 0.0006], seg=7, samples=4), brass, 0.7))
    parts.append((cut_gem(add(top, (0, 0.066, 0)), 0.03, depth=1.1), paint('#ff2a14', 'glow', emit=2.6), 1.0))
    hold(fig, parts, 'itemR', H, (0.08, 0, 0.0))
    fig.finish()


@recipe('gravemane')
def gravemane():
    fig = Figure('gravemane', height=0.7, base_r=0.42, tris=8000, motion=dict(plan='quad', attack='bite', cast='howl', shoot='howl', cadence=2.0, stride=0.5, heavy=0.3, armSwing=0, lean=0, flare='#ffb020', clips=dict(death=quadruped.fall_clip(1.22))))
    plinth(fig, 'monster')
    quadruped.wolf(fig, k=1.22, coat=paint('#4a4a4e', 'fur', wash=0.95, edge=0.6, vary=0.1), ruff=paint('#1f1e21', 'fur', edge=0.7, vary=0.1), bulk=1.12)
    fig.finish()


@recipe('barrow_viper')
def barrow_viper():
    fig = Figure('barrow_viper', height=0.44, base_r=0.32, tris=8000, motion=dict(plan='serpent', cadence=1.4, heavy=0, flare='#c9e04a'))
    plinth(fig, 'monster')
    olive = paint('#7a7a42', 'scale', wash=0.7, edge=0.4)
    dark = paint('#2a2415', 'scale', wash=0.5, edge=0.35)
    tan = paint('#c2ab72', 'scale', wash=0.6, edge=0.4)
    coilp = serpent.spiral(0.235, 0.085, 2.35, 0.034, 0.1, start=2.5, n=46)
    e = coilp[-1]
    up = [(e[0] * 0.3, 0.14, e[2] * 0.6 - 0.02), (0.0, 0.2, -0.045), (0, 0.28, -0.05), (0, 0.345, -0.015), (0, 0.375, 0.045)]
    rad = [0.004] + [min(0.036, 0.006 + 0.0034 * i) for i in range(1, len(coilp))] + [0.035, 0.032, 0.029, 0.027, 0.028]
    o, path, radius = serpent.body_tube(coilp + up, rad, samples=5, seg=22)
    m = len(coilp) / (len(coilp) + len(up))
    fig.bone('hips', None, (0, 0.03, 0), (0, 0.1, 0))
    fig.bone('torso', 'hips', (0, 0.15, -0.03), (0, 0.24, -0.05))
    fig.bone('neck1', 'torso', (0, 0.26, -0.05), (0, 0.34, -0.02))
    fig.bone('head', 'neck1', (0, 0.37, 0.03), (0, 0.38, 0.1))
    fig.bone('jaw', 'head', (0, 0.365, 0.05), (0, 0.34, 0.12))
    fig.bone('tail1', 'hips', coilp[7], coilp[0])
    fig.socket('jaw', (0, 0.36, 0.14))
    w = serpent.along(path, [(0, 'tail1'), (0.09, 'tail1'), (0.15, 'hips'), (m, 'hips'), (m + 0.03, 'torso'), (m + 0.055, 'torso'), (m + 0.075, 'neck1'), (1.0, 'neck1')])
    for s, mat in serpent.scale_texture(o, path, radius, 0.0125, 0.0155, [olive, dark, tan], lift=0.1):
        fig.add(s, mat, weights=w, detail=0)
    fig.add(o, paint('#b7a878', 'scale', wash=0.7), weights=w, detail=3.0)
    serpent.snake_head(fig, (0, 0.378, 0.04), 0.036, olive, tan, '#ffae1a')
    P = lambda x, y, z: (x * 0.036, 0.378 + y * 0.036, 0.04 + z * 0.036)
    # the dark V on the crown
    for k in (-1, 1):
        fig.add(tube([P(k * 0.85, 0.42, -0.1), P(k * 0.45, 0.8, 0.7), P(k * 0.1, 0.62, 1.55)], [0.009, 0.0075, 0.003], seg=8, sq=0.5, hint=(0, 1, 0)), dark, 'head', detail=0)
    fig.finish()


@recipe('coilguard')
def coilguard():
    fig = Figure('coilguard', height=0.95, base_r=0.42, tris=8000, motion=dict(plan='legless', attack='thrust', shoot='throw', cadence=1.3, heavy=0.3, lean=0.05, flare='#6ae08a'))
    plinth(fig, 'monster')
    s = hu.stand(0.92, broad=1.22, armR=(-0.25, 0.42), foreR=(-0.95, 0.15), armL=(-0.1, 0.5), foreL=(-0.75, 0.25), hipY=0.42)
    J = hu.upper(fig, s)
    for i, (h, t) in enumerate((((0, 0.12, 0), (0, 0.2, 0)), ((0, 0.05, 0), (0, 0.12, 0)), ((0.22, 0.04, 0.2), (0.3, 0.04, 0.26)))):
        fig.bone('tail%d' % (i + 1), 'hips' if i == 0 else 'tail%d' % i, h, t)
    fig.socket('itemL', J['handL'])
    jade = paint('#3f8a5e', 'scale', wash=0.85, edge=0.5, rough=0.42, scale=2.2)
    deep = paint('#1c5236', 'scale', wash=0.6, edge=0.45)
    tan = paint('#c4aa6a', 'scale', wash=0.7, edge=0.4)
    bronze = paint('bronze', 'metal', rough=0.36)
    trunk = fig.skin('trunk', jade, voxel=0.0062, detail=1.7)
    hu.bare_torso(trunk, J, arm=0.037, chest=1.0, belly=0.8, neck=0.04)
    fist(trunk, J, 'R', 0.031)
    open_hand(trunk, J, 'L', 0.031)
    # shoulder and forearm scales
    def scales(o):
        tree = surface.bvh(o)
        for side, k in (('L', 1), ('R', -1)):
            plates = {'arm': [], 'fore': []}
            for part, a, b in (('arm', J['shoulder' + side], J['elbow' + side]), ('fore', J['elbow' + side], J['hand' + side])):
                d = kit.norm(kit.sub(b, a))
                for r in range(6):
                    for j in range(-2, 3):
                        out = kit.norm(add((k * math.cos(j * 0.45), 0.25, -0.35 + math.sin(j * 0.45) * 1.1), mul(d, 0)))
                        p, n = surface.nearest(tree, add(lerp(a, b, 0.02 + r * 0.15), mul(out, 0.05)))
                        plates[part].append(surface.scale_plate(p, n, d, 0.026, 0.034, 0.12))
                fig.add(kit.join(plates[part], 'scales'), deep, part + side, detail=0)
        back = []
        for r in range(9):
            for j in range(-4, 5):
                y = J['shoulderL'][1] - 0.01 - r * 0.026
                hit = surface.cast(tree, ((j + 0.5 * (r % 2)) * 0.027, y, -0.4), (0, 0, 1))
                if hit:
                    back.append(surface.scale_plate(hit[0], hit[1], (0, -1, 0), 0.028, 0.036, 0.12))
        fig.add(kit.join(back, 'back'), deep, 'torso', detail=0)
        belly = []
        for i in range(13):
            y = J['waist'][1] - 0.05 + i * 0.0185
            pts = []
            for x in (-1, -0.5, 0, 0.5, 1):
                hit = surface.cast(tree, (x * 0.056, y, 0.5), (0, 0, -1))
                if hit:
                    pts.append(add(hit[0], (0, 0, -0.002)))
            if len(pts) > 2:
                belly.append(tube(pts, [0.006] + [0.0125] * (len(pts) - 2) + [0.006], seg=8, samples=2))
        fig.add(kit.join(belly, 'belly'), tan, 'torso', detail=0)
    trunk.then(scales)
    # the tail: down from the waist, round the base one and three quarter times
    w0 = J['waist']
    down = [add(w0, (0, -0.02, 0)), (0, 0.36, -0.012), (0.0, 0.26, -0.05), (-0.03, 0.17, -0.1)]
    ringp = serpent.spiral(0.135, 0.3, 1.72, 0.12, 0.045, start=math.pi + 0.55, n=40)
    pts = down + ringp + [(ringp[-1][0] * 1.02, 0.05, ringp[-1][2] + 0.07), (ringp[-1][0] * 0.9, 0.075, ringp[-1][2] + 0.13)]
    n = len(pts)
    rad = [0.098, 0.097, 0.092, 0.086] + [0.084 - 0.062 * (i / 40) ** 1.25 for i in range(40)] + [0.013, 0.003]
    o, path, radius = serpent.body_tube(pts, rad, samples=4, seg=24)
    w = serpent.along(path, [(0, 'torso'), (0.02, 'hips'), (0.07, 'hips'), (0.12, 'tail1'), (0.4, 'tail1'), (0.5, 'tail2'), (0.9, 'tail2'), (0.97, 'tail3'), (1.0, 'tail3')])
    for sc, mat in serpent.scale_texture(o, list(reversed(path)), lambda i: radius(len(path) - 1 - i), 0.021, 0.027, [jade, deep, tan], lift=0.1):
        fig.add(sc, mat, weights=w, detail=0)
    fig.add(o, paint('#c4aa6a', 'scale', wash=0.75), weights=w, detail=2.7)
    # bronze sash with a hanging tail of cloth
    y = J['hip'][1] + 0.01
    fig.add(ring((0, y, 0), 0.105, 0.017, sq=0.92, seg=36, flat=1.7), bronze, 'hips', detail=1.0)
    fig.add(lathe([(0, 0.012), (0.024, 0.01), (0.032, 0.004), (0.032, 0), (0, 0)], c=(0, y, 0.112), rot=(HALF, 0, 0), seg=24), paint('gold', 'metal', rough=0.3), 'hips', detail=0.6)
    fig.add(sheet(lambda u, v: ((u - 0.5) * (0.085 - 0.02 * v), y - 0.01 - 0.17 * v, 0.115 + 0.006 * math.sin(u * 9) + 0.016 * math.sin(v * 2.4)), 8, 12, 0.007), paint('#8a5a2a', 'cloth', edge=0.6), 'hips', detail=0.7)
    for side in 'LR':
        fig.add(band(J['elbow' + side], J['hand' + side], 0.45, 0.86, 0.037, 0.033), bronze, 'fore' + side, detail=0.7)
        fig.add(band(J['shoulder' + side], J['elbow' + side], 0.52, 0.66, 0.044, 0.043), bronze, 'arm' + side, detail=0.5)
    r = 0.07
    hs, c, _ = head(fig, J, jade, dict(r=r, age=0.4, jaw=1.1, chin=0.8, nose=0.25, nose_w=1.3, brow=1.35, cheek=1.1, ears=None, mouth=1.0, snout=0.62, eyes='#ffc21a', eye_glow=2.6, skull=(0.95, 0.8, 1.1)))
    P = hu.on_head(J, r)
    # the hood frill behind the ears
    def frill(u, v):
        a = (u - 0.5) * 2
        x = a * (1.0 + 1.35 * v * (1 - 0.28 * abs(math.sin(u * math.pi * 7))))
        return P(x, 0.75 * (1 - abs(a) ** 2.4) * (0.7 + 0.75 * v) - 1.0 * abs(a) ** 2 - 0.05, -0.3 - 0.45 * v + 0.35 * abs(a) * v)
    fig.add(sheet(frill, 42, 8, 0.006), deep, 'head', detail=1.4)
    ribs = [tube([frill(u, 0.0), frill(u, 0.5), frill(u, 1.0)], [0.0065, 0.005, 0.002], seg=6, samples=3) for u in [(i + 0.5) / 7 for i in range(7)]]
    fig.add(kit.join(ribs, 'ribs'), tan, 'head', detail=0.8)
    # a leaf-bladed spear
    H = J['handR']
    L = 0.92
    parts = [(limb((0, -0.34, 0), (0, 0.5, 0), 0.0105, 0.0095, seg=12), paint('#4a3220', 'wood'), 0.9), (coil((0, -0.05, 0), (0, 0.05, 0), 0.0112, 8, 0.0024), paint('#2c4a38', 'leather'), 0)]
    from families.shapes import blade
    leaf = lambda t: (0.35 + 0.65 * math.sin(min(1, t * 1.6 + 0.12) * math.pi / 2) if t < 0.4 else 1.0 * (1 - ((t - 0.4) / 0.6) ** 1.6))
    parts.append((blade((0, 0.49, 0), (0, 0.67, 0), 0.056, 0.015, profile=leaf), paint('steel', 'metal', rough=0.3), 1.3))
    parts.append((lathe([(0, -0.03), (0.0135, -0.03), (0.017, 0), (0.012, 0.02), (0, 0.02)], c=(0, 0.49, 0), seg=16), bronze, 0.5))
    hold(fig, parts, 'itemR', H, (0.16, -HALF, 0))
    fig.finish()


@recipe('hoofbow')
def hoofbow():
    fig = Figure('hoofbow', height=0.98, base_r=0.42, tris=8000, motion=dict(plan='centaur', attack='slash', shoot='bow', cadence=1.7, stride=0.5, heavy=0.25, flare='#ffd08a'))
    plinth(fig, 'monster')
    bay = paint('#6e3a1e', 'fur', wash=0.75, edge=0.4, vary=0.1, grain=0.35)
    black = paint('#1d1512', 'fur', grain=0.7, edge=0.6)
    tan = paint('#b07a52', 'skin', wash=0.7, edge=0.35)
    leather = paint('#5a3620', 'leather', edge=0.55)
    k = 1.06
    top, _ = quadruped.horse(fig, k, coat=bay, dark=black, hoof=paint('#2a211b', 'bone', edge=0.6))
    lift = top[1] - 0.44
    s = hu.stand(0.8, broad=1.16)
    for n in ('hipY', 'waistY', 'shoulderY', 'neckY', 'headY'):
        s[n] += lift + 0.02
    s.update(armL=(-1.05, 0.42), foreL=(-1.35, 0.12), armR=(-0.35, 0.45), foreR=(-1.25, 0.1))
    J = hu.upper(fig, s, z=top[2] - 0.004, keep_hips=False)
    fig.socket('itemL', J['handL'])
    trunk = fig.skin('trunk', tan, voxel=0.0058, detail=1.7)
    hu.bare_torso(trunk, J, arm=0.035, chest=1.0, belly=0.8, neck=0.036)
    fist(trunk, J, 'L', 0.028)
    fist(trunk, J, 'R', 0.028)
    # where man meets horse: a ruff of coat and a hide belt
    rnd = random.Random(4)
    wy, wz = J['waist'][1], J['waist'][2]
    spots = [((math.sin(a) * 0.084, wy - 0.028, wz + math.cos(a) * 0.072), (math.sin(a) * 0.108, wy - 0.105, wz + math.cos(a) * 0.1)) for a in [i / 20 * 2 * math.pi for i in range(20)]]
    fig.add(quadruped.tufts(rnd, spots, 0.0165), bay, 'hips', detail=1.3)
    fig.add(ring((0, wy - 0.018, wz), 0.0885, 0.014, sq=0.84, seg=32, flat=1.6), leather, 'torso', detail=0.8)
    fig.add(box((0, wy - 0.018, wz + 0.082), (0.036, 0.034, 0.012), bevel=0.005), paint('bronze', 'metal'), 'torso', detail=0.4)
    # quiver on the back, its strap across the chest
    y1 = J['shoulderL'][1]
    strap = [(0.075, y1 + 0.02, wz + 0.015), (0.06, y1 - 0.035, wz + 0.09), (0.0, y1 - 0.095, wz + 0.108), (-0.07, wy + 0.05, wz + 0.072), (-0.098, wy + 0.03, wz - 0.01), (-0.04, wy + 0.08, wz - 0.085), (0.03, y1 - 0.04, wz - 0.085), (0.075, y1 + 0.02, wz + 0.015)]
    fig.add(tube(strap, 0.0135, seg=8, sq=0.42), leather, 'torso', detail=0.9)
    q0, q1 = (-0.055, wy + 0.03, wz - 0.12), (0.055, y1 + 0.05, wz - 0.115)
    fig.add(limb(q0, q1, 0.031, 0.037, seg=18), leather, 'torso', detail=0.9)
    d = kit.norm(kit.sub(q1, q0))
    for t in (0.1, 0.92):
        fig.add(band(q0, q1, t - 0.035, t + 0.035, 0.0375, 0.0395), paint('#3a2114', 'leather'), 'torso', detail=0.4)
    arrows, fletch = [], []
    for i in range(6):
        a = i * 1.05
        o0 = add(q1, (math.cos(a) * 0.018, 0, math.sin(a) * 0.018))
        e = add(o0, mul(d, 0.085 + 0.012 * (i % 3)))
        arrows.append(tube([o0, e], 0.0032, seg=6, samples=1))
        for b in (0, 2.1, 4.2):
            r2 = (math.cos(b) * 0.012, 0, math.sin(b) * 0.012)
            fletch.append(sheet(lambda u, v, e=e, r2=r2: add(add(e, mul(d, -0.036 * u)), mul(r2, v)), 2, 2, 0.0018))
    fig.add(kit.join(arrows, 'arrows'), paint('#a8875a', 'wood'), 'torso', detail=0.6)
    fig.add(kit.join(fletch, 'fletch'), paint('#a8302a', 'fur', grain=0.4), 'torso', detail=0.9)
    r = 0.067
    head(fig, J, tan, dict(r=r, age=0.6, jaw=1.1, chin=1.1, nose=1.0, brow=1.3, cheek=1.1, ears='point', ear=0.7, mouth=0.6, eyes='#3a2412', brows='#1d1512'))
    P = hu.on_head(J, r)
    locks = [ball(P(0, 0.4, -0.22), r * 0.98, sq=(1.0, 0.86, 1.0))]
    for i in range(15):
        a = (i / 14 - 0.5) * 3.7
        x, z = math.sin(a), -math.cos(a)
        locks.append(tube([P(x * 0.7, 0.8, z * 0.6 - 0.1), P(x * 1.04, 0.15, z * 1.0 - 0.1), P(x * 1.08, -0.65, z * 1.15 - 0.1), P(x * 0.95, -1.2 - rnd.uniform(0, 0.5), z * 1.45 - 0.1)], [r * 0.2, r * 0.25, r * 0.2, r * 0.02], seg=7, samples=4))
    for i in range(7):  # a short beard
        x = (i - 3) * 0.17
        locks.append(tube([P(x, -0.62, 0.84 - abs(x) * 0.5), P(x * 0.95, -0.95, 0.9 - abs(x) * 0.5), P(x * 0.7, -1.3 + abs(x) * 0.4, 0.8)], [r * 0.12, r * 0.13, r * 0.015], seg=6))
    fig.add(kit.fuse(locks, voxel=0.0036, relax=1), black, 'head', detail=1.6)
    fig.add(ring(P(0, 0.4, -0.06), r * 1.06, r * 0.06, rot=(0.1, 0, 0), sq=1.04, seg=32, flat=2.0), leather, 'head', detail=0.5)
    fig.add(band(J['elbowL'], J['handL'], 0.3, 0.85, 0.036, 0.031), leather, 'foreL', detail=0.7)
    # the shortbow: recurved, held upright in the left hand
    H = J['handL']
    bow = [add(H, (0, y, z)) for y, z in ((0.25, -0.02), (0.225, -0.045), (0.17, -0.02), (0.08, 0.012), (0, 0.018), (-0.08, 0.012), (-0.17, -0.02), (-0.225, -0.045), (-0.25, -0.02))]
    fig.add(tube(bow, [0.004, 0.0068, 0.009, 0.0115, 0.0115, 0.0115, 0.009, 0.0068, 0.004], seg=10, samples=5), paint('#7a5230', 'wood', edge=0.5), 'itemL', detail=1.2)
    fig.add(tube([bow[1], bow[-2]], 0.0021, seg=5, samples=2), paint('#e2d6b4', 'cloth'), 'itemL', detail=0.4)
    fig.finish()


@recipe('trembling_ooze')
def trembling_ooze():
    fig = Figure('trembling_ooze', height=0.4, base_r=0.38, tris=6000, tex=512, motion=dict(plan='blob', cadence=1.2, heavy=0.2, flare='#7fe9f2'))
    fig.ghost_share = 0.55
    plinth(fig, 'monster')
    ooze.jelly(fig, r=0.27, h=0.37)
    fig.finish()


@recipe('drifting_watcher')
def drifting_watcher():
    fig = Figure('drifting_watcher', height=0.8, base_r=0.28, tris=7000, motion=dict(plan='floater', cadence=1.2, heavy=0, drop=0.24, flare='#4ae08a'))
    plinth(fig, 'monster')
    ooze.eyeball(fig, y=0.58, r=0.19)
    fig.finish()


@recipe('riptide_spirit')
def riptide_spirit():
    fig = Figure('riptide_spirit', height=0.95, base_r=0.38, tris=8000, tex=512, motion=dict(plan='legless', attack='slam', shoot='throw', cadence=1.3, heavy=0.5, flare='#7fe9f2'))
    fig.ghost_share = 0.55
    plinth(fig, 'monster')
    s = hu.stand(0.9, broad=1.45, armR=(-0.3, 0.75), foreR=(-0.95, 0.55), armL=(-0.3, 0.75), foreL=(-0.95, 0.55), hipY=0.4)
    J = hu.upper(fig, s)
    fig.bone('tail1', 'hips', (0, 0.26, 0), (0, 0.34, 0))
    fig.bone('tail2', 'tail1', (0, 0.1, 0), (0, 0.2, 0))
    fig.socket('itemL', J['handL'])
    ooze.water_body(fig, J)
    fig.finish()
