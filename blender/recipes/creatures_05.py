"""Spiders, slimes, vaults, crypt, the last realm."""

import math

from families import dragon as dr, humanoid as hu, scorpion as sc
from families.magic import shaft
from families.shapes import cut_gem, hold
from lib import kit
from lib.anatomy import plinth
from lib.figure import Figure
from lib.kit import add, ball, limb, ring, sheet, tube
from lib.mats import paint
from recipes import recipe

HALF = math.pi / 2


@recipe('obsidian_scorpion')
def obsidian_scorpion():
    fig = Figure('obsidian_scorpion', height=0.62, base_r=0.44, tris=8000, motion=dict(plan='scorpion', stride=0.3, cadence=2.0, heavy=0.3, flare='#ff5a1e'))
    plinth(fig, 'monster')
    sc.scorpion(fig, k=1.08, shell=paint('#1a191f', 'gem', rough=0.2, edge=0.55, wash=0.6, vary=0.08), edge=paint('#4a2a22', 'bone', rough=0.35, edge=0.8), claw=1.12)
    fig.finish()


@recipe('bonecaller')
def bonecaller():
    fig = Figure('bonecaller', height=0.98, base_r=0.33, tris=8000, motion=dict(plan='legless', attack='thrust', cast='staff', shoot='throw', cadence=1.2, heavy=0.2, hover=0.02, lean=0.05, flare='#5af0ff'))
    plinth(fig, 'monster')
    s = hu.stand(0.86, broad=1.0, armR=(-0.45, 0.45), foreR=(-0.95, 0.25), armL=(-0.5, 0.55), foreL=(-1.45, 0.15), hunch=0.022)
    for n in ('hipY', 'waistY', 'shoulderY', 'neckY', 'headY'):
        s[n] += 0.055
    J = hu.upper(fig, s)
    fig.bone('tail1', 'hips', (0, 0.36, 0), (0, 0.25, 0))
    fig.bone('tail2', 'tail1', (0, 0.22, 0), (0, 0.12, 0))
    fig.socket('itemL', add(J['handL'], (0, 0.07, 0.02)))
    bone = paint('#dfd3b0', 'bone', wash=0.95)
    purple = paint('#43215e', 'cloth', wash=0.95, edge=0.55, dirt=0.2)
    under = paint('#241430', 'cloth', edge=0.4)
    gold = paint('#b08a3e', 'metal', rough=0.42, wash=0.9)
    waist, hip = J['waist'][1], J['hip'][1]

    def w(p):
        if p[1] >= waist:
            return {'torso': 1}
        if p[1] >= hip:
            a = kit.smoothstep(hip, waist, p[1])
            return {'torso': a, 'hips': 1 - a}
        a = kit.smoothstep(hip, 0.24, p[1])
        b = kit.smoothstep(0.26, 0.1, p[1])
        return {'hips': 1 - a, 'tail1': a * (1 - b), 'tail2': a * b}

    hu.robe(fig, J, under, hem=0.1, flare=0.62, folds=8, tatter=0.7, seed=8, weights=w, detail=1.3, width=0.93)
    fn = hu.robe(fig, J, purple, hem=0.055, flare=0.85, folds=11, tatter=1.0, seed=3, open_front=0.75, weights=w, detail=2.2)
    for u in (0, 1):
        fig.add(tube([add(fn(u, v / 16 * 0.93), (0, 0, 0.006)) for v in range(17)], 0.0052, seg=6, samples=2), gold, weights=w, detail=0.7)
    # bare ribs in the open collar, a mantle of old gold over the shoulders
    n, ch = J['neck'], J['chest']
    ribs = [tube([(k * 0.008, n[1] - 0.045 - i * 0.021, ch[2] + 0.077), (k * 0.045, n[1] - 0.04 - i * 0.021, ch[2] + 0.068), (k * 0.07, n[1] - 0.05 - i * 0.021, ch[2] + 0.03)], 0.0058, seg=6) for k in (-1, 1) for i in range(4)]
    fig.add(kit.join(ribs + [limb((0, n[1] - 0.03, ch[2] + 0.076), (0, n[1] - 0.125, ch[2] + 0.082), 0.0085, 0.0065)], 'ribs'), bone, 'torso', detail=0.8)
    fig.add(limb(add(n, (0, -0.05, 0)), add(J['head'], (0, -0.02, -0.005)), 0.0175, 0.0155, seg=10), bone, 'torso', detail=0.5)

    def mantle(u, v):
        a = (u - 0.5) * 2 * (math.pi - 0.45) + math.pi
        r = 0.055 + 0.1 * v ** 0.8
        jag = 0.022 * abs(math.sin(u * math.pi * 11)) * v ** 3
        return (math.sin(a) * r * 1.02, n[1] + 0.005 - 0.075 * v ** 1.6 - jag, n[2] * (1 - 0.4 * v) + math.cos(a) * r * 0.74)
    fig.add(sheet(mantle, 66, 10, 0.009), purple, 'torso', detail=1.2)
    fig.add(tube([mantle(i / 66, 1.0) for i in range(67)], 0.0052, seg=6, samples=1), gold, 'torso', detail=0.9)
    fig.add(tube([mantle(i / 30, 0.5) for i in range(31)], 0.0042, seg=6, samples=2), gold, 'torso', detail=0)
    fig.add(ring((0, waist, ch[2] * 0.3), 0.088, 0.012, sq=0.84, seg=32, flat=1.8), gold, 'torso', detail=0.7)
    fig.add(cut_gem((0, waist, 0.086), 0.0165, rot=(HALF, 0, 0)), paint('#5af0ff', 'glow', emit=1.8), 'torso', detail=0.5)
    for side in 'LR':
        cuff = hu.sleeve(fig, J, side, purple, r0=0.03, r1=0.06, hang=0.11, to=0.84, tatter=0.9, seed=3 if side == 'L' else 5)
        fig.add(tube([cuff(i / 30, 0.86) for i in range(31)], 0.0045, seg=6, samples=1), gold, 'fore' + side, detail=0.5)
        hu.bone_hand(fig, J, side, bone, 0.025)
    r = 0.066
    P = hu.skull_head(fig, J, r, bone, socket_glow='#5af0ff')
    fig.add(hu.circlet(P, r, points=8, rise=0.52, R=0.97, y=0.46, tilt=0.1, broken=2), paint('#b8903c', 'metal', rough=0.45, vary=0.12), 'head', detail=1.4)
    # soul-fire over the open hand
    c = add(J['handL'], (0, 0.055, 0.015))
    for i in range(5):
        a = i * 1.257
        q = add(c, (math.cos(a) * 0.012, -0.012, math.sin(a) * 0.012))
        fig.ghost(tube([q, add(q, (math.cos(a) * 0.016, 0.03, math.sin(a) * 0.016)), add(q, (math.cos(a + 1) * 0.01, 0.075 + 0.02 * (i % 2), math.sin(a + 1) * 0.01))], [0.011, 0.015, 0.0008], seg=8), '#2ad8ff', 'itemL', top='#c8fbff', alpha=0.6, glow=0.9)
    fig.ghost_share = 0.06
    # the crooked staff: knuckled bone, a small skull caged in its crook
    H = J['handR']
    parts, top, at = shaft(length=0.82, r=0.0105, wood='#d8caa4', crook=0.012, seed=11, grip_at=(H[1] - 0.03) / 0.82)
    parts[0] = (parts[0][0], bone, 1.3)
    for i in range(6):
        p = at((i + 0.6) / 6.6)
        parts.append((ball(p, 0.0165, sq=(1, 0.7, 1), sub=2), bone, 0.4))
    hook = [top, add(top, (0.008, 0.05, 0.01)), add(top, (-0.018, 0.105, 0.02)), add(top, (-0.012, 0.15, 0.05)), add(top, (0.0, 0.135, 0.095)), add(top, (0.004, 0.09, 0.1))]
    parts.append((tube(hook, [0.0125, 0.0135, 0.013, 0.011, 0.0085, 0.001], seg=10, samples=5), bone, 1.0))
    g = add(top, (0.0, 0.078, 0.052))
    parts.append((cut_gem(g, 0.024, depth=1.2), paint('#3ae6ff', 'glow', emit=2.4), 0.8))
    hold(fig, parts, 'itemR', H, (0.1, 0, 0))
    fig.finish()


@recipe('thunderwing')
def thunderwing():
    fig = Figure('thunderwing', height=1.08, base_r=0.45, tris=12000, boss=True, motion=dict(plan='dragon', cadence=1.2, stride=0.36, heavy=0.6, flare='#7ad4ff'))
    plinth(fig, 'monster')
    slate = paint('#30384f', 'scale', wash=0.95, edge=0.6, rough=0.36, metal=0.35)
    dr.dragon(
        fig,
        k=1.0,
        hide=slate,
        plates=paint('#3d4765', 'scale', wash=0.9, edge=0.8, rough=0.3, metal=0.45),
        belly=paint('#7d8798', 'scale', wash=0.85, edge=0.5),
        wing=paint('#39335c', 'leather', wash=0.85, edge=0.45, vary=0.12),
        horn=paint('#aab6c4', 'bone', wash=0.9, edge=0.6),
        claw=paint('#14151c', 'bone', edge=0.8),
        glow='#58c8ff',
    )
    fig.finish()
