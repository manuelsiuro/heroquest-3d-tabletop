"""Odo Wren, the chained cartographer: a stooped old scholar in a long travelling coat, bald with white
tufts and a moustache, spectacles, a satchel of maps, a map tube on his back, a walking stick, a lantern,
and the irons he was held in still on a wrist and an ankle."""

import math

from lib import kit
from lib.anatomy import biped, boot, fist, head, mannequin, plinth, robe_weights
from lib.figure import Figure
from lib.kit import add, ball, box, lathe, limb, mul, ring, sheet, smoothstep, tube
from lib.mats import paint


def interp(pts, x):
    """Piecewise-linear y(x) through pts = [(x, y), ...] sorted by x."""
    if x <= pts[0][0]:
        return pts[0][1]
    for (x0, y0), (x1, y1) in zip(pts, pts[1:]):
        if x <= x1:
            return y0 + (y1 - y0) * (x - x0) / (x1 - x0)
    return pts[-1][1]


def band(a, b, t, r, w=0.006):
    """A short flat-ended collar round the line a-b at t (0..1)."""
    d = kit.norm(kit.sub(b, a))
    p = kit.lerp(a, b, t)
    return tube([add(p, mul(d, -w)), add(p, mul(d, w))], r, seg=14, samples=1)


def build():
    fig = Figure('companion', height=0.72, base_r=0.36, tris=10000, motion=dict(attack='thrust', cast='hands', shoot='throw', cadence=1.4, stride=0.38, heavy=0.3, armSwing=0.12, lean=0.05, flare='#ffd08a'))
    fig.portrait = (0.84, 0.66, -18)
    J = biped(fig, dict(hipY=0.36, hipW=0.05, kneeY=0.2, ankleY=0.04, waistY=0.425, shoulderY=0.55, shoulderW=0.1, neckY=0.575, headY=0.632, upper=0.13, fore=0.12, armR=(-0.3, 0.16), foreR=(-0.85, 0.05), armL=(-0.5, 0.25), foreL=(-1.05, 0.12), hunch=0.06, crouch=0.02))
    HL, HR = J['handL'], J['handR']
    fig.socket('itemL', add(HL, (0, -0.085, 0)))  # the lantern
    flesh = paint('#e0b394', 'skin', wash=0.42, edge=0.25, grain=0.15)
    coat = paint('#7a5a36', 'cloth', edge=0.5)
    cuff = paint('#5e4428', 'cloth')
    vest = paint('#3e4a3a', 'cloth', edge=0.5)
    trouser = paint('#4a4038', 'cloth')
    leather = paint('#6a4a2a', 'leather')
    dark_leather = paint('#3a2618', 'leather')
    strap = paint('#56391e', 'leather')
    brass = paint('#c9a34a', 'metal')
    iron = paint('blackiron', 'metal', rough=0.55)
    white = paint('#e8e6e0', 'fur', grain=0.7, wash=0.55)
    wood = paint('#5a3c22', 'wood')
    plinth(fig, 'companion')

    # the spine leans forward: how far forward the body's middle is at each height
    spine = [(J['hip'][1], 0.0), (J['waist'][1], J['waist'][2]), (J['chest'][1], J['chest'][2]), (J['neck'][1], J['neck'][2])]

    # ---- body under the clothes: waistcoat, coat sleeves, trousers
    body = fig.skin('body', vest)
    mannequin(body, J, dict(chest=0.93, belly=1.12, hips=0.86, muscle=0.2, neck=0.027, parts=('torso',)))
    arms = fig.skin('arms', coat)
    mannequin(arms, J, dict(arm=0.031, muscle=0.15, parts=('arms',)))
    legs = fig.skin('legs', trouser)
    mannequin(legs, J, dict(leg=0.04, muscle=0.3, parts=('legs',)))
    hands = fig.skin('hands', flesh, voxel=0.003, detail=1.6)
    fist(hands, J, 'R', 0.023)
    fist(hands, J, 'L', 0.023)
    hands.add(limb(add(J['neck'], (0, -0.012, 0)), add(J['neck'], (0, 0.035, 0.004)), 0.028, 0.026, name='throat'), 'head')
    for side in ('L', 'R'):
        fig.add(boot(J, side, length=0.058, w=0.032, h=0.028, cuff=0.05), dark_leather, 'shin' + side)
        el, ha = J['elbow' + side], J['hand' + side]
        fig.add(limb(kit.lerp(el, ha, 0.66), kit.lerp(el, ha, 0.88), 0.034, 0.036, seg=14), cuff, 'fore' + side)

    # waistcoat buttons and a belt
    for i in range(4):
        y = 0.4 + i * 0.034
        fig.add(ball((0, y, interp(spine, y) + 0.066 + i * 0.003), 0.0065, sub=2), brass, 'torso')

    # ---- the long coat: open down the front, lapels apart at the chest, folds below the waist
    prof = [(0.12, 0.14), (0.3, 0.122), (0.43, 0.099), (0.5, 0.103), (0.555, 0.1), (0.578, 0.07)]
    top, bottom = 0.578, 0.12

    def coat_fn(u, v):
        y = top - v * (top - bottom)
        gap = 0.3 + 0.38 * smoothstep(0.47, 0.58, y) + 0.16 * smoothstep(0.4, 0.12, y)
        phi = gap + u * (2 * math.pi - 2 * gap)
        r = interp(prof, y)
        t = smoothstep(0.44, 0.2, y)
        r *= 1 + math.sin(phi * 7) * 0.06 * t
        # the front edges fall a little outwards
        edge = smoothstep(0.22, 0.0, min(u, 1 - u))
        r *= 1 + 0.05 * edge * t
        y += math.sin(phi * 4) * 0.01 * smoothstep(0.26, 0.12, y)
        return (math.sin(phi) * r, y, math.cos(phi) * r * 0.86 + interp(spine, y))

    fig.add(sheet(coat_fn, nu=52, nv=26, thick=0.008), coat, weights=robe_weights(J, 0.4), detail=1.2, name='coat')

    # turned-up collar behind the neck
    def collar_fn(u, v):
        phi = math.pi * (0.42 + 1.16 * u)
        y = 0.562 + v * 0.058 * (0.55 + 0.45 * math.sin(u * math.pi))
        r = 0.064 + v * 0.018
        return (math.sin(phi) * r, y, math.cos(phi) * r * 0.9 + J['neck'][2] - 0.004)

    fig.add(sheet(collar_fn, nu=20, nv=5, thick=0.007), coat, 'torso', name='collar')

    # ---- satchel of maps on the right hip, its strap over the left shoulder
    sat = (-0.137, 0.35, 0.012)
    fig.add(box(sat, (0.05, 0.088, 0.104), rot=(0, 0, 0.08), bevel=0.012), leather, 'hips', name='satchel')
    fig.add(box(add(sat, (-0.005, 0.03, 0)), (0.056, 0.036, 0.11), rot=(0, 0, 0.08), bevel=0.01), strap, 'hips', name='flap')
    fig.add(box(add(sat, (-0.032, 0.008, 0)), (0.006, 0.016, 0.02), rot=(0, 0, 0.08), bevel=0.002), brass, 'hips')
    fig.add(tube([(0.078, 0.562, 0.1), (0.03, 0.515, 0.138), (-0.06, 0.445, 0.115), (-0.118, 0.4, 0.03), (-0.1, 0.44, -0.07), (0.0, 0.52, -0.062), (0.07, 0.572, 0.0), (0.078, 0.562, 0.1)], 0.0075, seg=8, sq=0.6), strap, 'torso', name='strap')
    rolls = [((-0.128, 0.37, 0.04), (-0.15, 0.5, 0.075), '#e9dab6'), ((-0.14, 0.37, 0.005), (-0.185, 0.485, -0.005), '#dcc89c'), ((-0.13, 0.37, -0.025), (-0.132, 0.475, -0.07), '#efe2c2')]
    for a, e, col in rolls:
        fig.add(limb(a, e, 0.0125, 0.0125, seg=10, rings=3), paint(col, 'paint', wash=0.7), 'hips', name='map')
        fig.add(band(a, e, 0.78, 0.0138, 0.003), paint('#9e2b20', 'cloth'), 'hips')

    # ---- map tube slung on the back
    ta, tb = (0.1, 0.565, -0.062), (-0.085, 0.375, -0.125)
    fig.add(limb(ta, tb, 0.021, 0.021, seg=14, rings=3), dark_leather, 'torso', name='maptube')
    for t in (0.04, 0.3, 0.96):
        fig.add(band(ta, tb, t, 0.0235, 0.007), brass if t != 0.3 else strap, 'torso')

    # ---- head: bald, white tufts over the ears, a heavy moustache, spectacles
    hs, c, r = head(fig, J, flesh, dict(r=0.068, age=0.6, jaw=0.95, chin=0.9, nose=1.4, nose_w=1.05, brow=0.9, cheek=1.0, mouth=0.45, brows='#e8e6e0', eyes='#2a2a30', eye_r=0.8))

    def P(x, y, z):
        return (c[0] + x * r, c[1] + y * r, c[2] + z * r)

    hair = fig.skin('hair', white, voxel=0.0035, relax=2, detail=1.3, weight_passes=0)
    hair.add(tube([P(-0.9, 0.05, 0.12), P(-0.86, -0.05, -0.5), P(0, -0.14, -1.0), P(0.86, -0.05, -0.5), P(0.9, 0.05, 0.12)], [r * 0.2, r * 0.3, r * 0.3, r * 0.3, r * 0.2], seg=10, name='fringe'), 'head')
    for k in (-1, 1):
        hair.add(ball(P(k * 0.93, 0.2, -0.2), r * 0.3, sq=(0.7, 1.0, 1.25), name='tuft'), 'head')
        hair.add(ball(P(k * 1.0, 0.02, -0.42), r * 0.26, sq=(0.8, 1.0, 1.1), name='tuft'), 'head')
    hair.then(lambda o: kit.noise_displace(o, 0.004, 0.012, seed=4))
    for k in (-1, 1):
        fig.add(tube([P(k * 0.03, -0.36, 1.0), P(k * 0.24, -0.4, 0.93), P(k * 0.44, -0.62, 0.74)], [r * 0.1, r * 0.13, r * 0.03], seg=8, name='moustache'), white, 'head')
        lens = P(k * 0.36, 0.045, 0.99)
        fig.add(ring(lens, r * 0.25, r * 0.022, rot=(math.pi / 2, 0, 0), seg=16, rseg=6, name='rim'), brass, 'head')
        fig.add(limb(add(lens, (k * r * 0.25, 0, 0)), P(k * 0.93, 0.08, 0.1), r * 0.024, r * 0.024, seg=5, rings=2), brass, 'head')
    fig.add(limb(P(-0.11, 0.07, 1.0), P(0.11, 0.07, 1.0), r * 0.022, r * 0.026, seg=5, rings=2), brass, 'head')

    # ---- walking stick
    stick = tube([add(HR, (0.0, 0.075, -0.012)), add(HR, (0, -0.1, 0.0)), (HR[0] - 0.012, 0.004, HR[2] + 0.04)], [0.0095, 0.0095, 0.007], seg=8, samples=6)
    kit.noise_displace(stick, 0.0025, 0.03, seed=2)
    fig.add(stick, wood, 'itemR', name='stick')
    fig.add(ball(add(HR, (0.0, 0.082, -0.013)), 0.017, sq=(1, 0.85, 1)), wood, 'itemR')

    # ---- lantern in the left hand
    lan = add(HL, (0, -0.014, 0))
    cage = [ring(add(lan, (0, -0.004, 0)), 0.016, 0.0028, rot=(math.pi / 2, 0, 0), seg=12, rseg=6)]
    cage.append(lathe([(0, -0.02), (0.01, -0.024), (0.031, -0.044), (0.031, -0.048), (0, -0.048)], c=lan, seg=10))
    cage.append(lathe([(0, -0.106), (0.03, -0.106), (0.031, -0.112), (0.026, -0.118), (0, -0.118)], c=lan, seg=10))
    for i in range(4):
        a = i * math.pi / 2 + math.pi / 4
        p = add(lan, (math.cos(a) * 0.026, 0, math.sin(a) * 0.026))
        cage.append(limb(add(p, (0, -0.108, 0)), add(p, (0, -0.046, 0)), 0.003, 0.003, seg=5, rings=2))
    fig.add(kit.join(cage, 'lantern'), paint('#4a3e34', 'metal', rough=0.5), 'itemL', detail=1.4)
    fig.add(ball(add(lan, (0, -0.077, 0)), 0.021, sq=(1, 1.3, 1), sub=2, name='flame'), paint('#ffc070', 'glow', emit=3.0), 'itemL')

    # ---- the irons he was held in: a cuff and broken chain on the left wrist, a cuff on the right ankle
    el, ha = J['elbowL'], HL
    fig.add(band(el, ha, 0.5, 0.0365, 0.008), iron, 'foreL', name='manacle')
    w0 = add(kit.lerp(el, ha, 0.5), (0, -0.042, 0))
    links = [ring(add(w0, (0, -i * 0.019, 0)), 0.0085, 0.0028, sq=1.35, rot=(math.pi / 2, (i % 2) * math.pi / 2, 0), seg=10, rseg=5) for i in range(4)]
    fig.add(kit.join(links, 'chain'), iron, 'foreL', detail=1.3)
    an = J['ankleR']
    fig.add(ring(add(an, (0, 0.035, 0)), 0.033, 0.008, flat=1.5, seg=14, rseg=6, name='ankleiron'), iron, 'shinR')
    fig.finish()
