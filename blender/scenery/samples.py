"""The first 24 pieces of scenery, one or more from every part of docs/scenery.md."""

import math
import random

from families import furnish as f
from families import trinkets
from families.furnish import BLACKWOOD, BONE, DARK, OAK, OLD, PALE, STONE, stone
from families.shapes import blade, chain, crystal, rivets, spike
from lib import kit
from lib.kit import add, ball, box, lathe, lerp, limb, plate, ring, sheet, tube
from lib.mats import glow, paint
from lib.piece import Piece
from recipes import recipe

TAU = 2 * math.pi


def iron(**kw):
    return paint('blackiron', 'metal', rough=0.5, **kw)


@recipe('knight_tomb')
def knight_tomb():
    it = Piece('knight_tomb', tris=4200, turn=(0, 0, 0.35))
    rock, pale = paint(STONE, 'stone', dirt=0.4), paint(PALE, 'stone', wash=0.95, edge=0.8)
    it.add(stone((0, 0.045, 0), (1.76, 0.09, 0.8), seed=2), rock, 0.7)
    it.add(stone((0, 0.25, 0), (1.6, 0.34, 0.64), seed=3), rock)
    it.add(stone((0, 0.455, 0), (1.72, 0.08, 0.76), seed=4), rock, 0.8)
    posts, arches = [], []
    for i in range(8):
        x = -0.75 + i * 1.5 / 7
        for z in (-1, 1):
            posts.append(limb((x, 0.11, z * 0.325), (x, 0.36, z * 0.325), 0.022, 0.019, seg=8, rings=3))
            if i < 7:
                m = x + 0.75 / 7
                arches.append(tube([(x, 0.32, z * 0.325), (m - 0.06, 0.375, z * 0.33), (m, 0.4, z * 0.33), (m + 0.06, 0.375, z * 0.33), (x + 1.5 / 7, 0.32, z * 0.325)], 0.014, seg=6, samples=3))
    it.add(kit.join(posts, 'posts'), rock, 0.8)
    it.add(kit.join(arches, 'arches'), rock, 0.0)
    # the knight, on his back, his head on a cushion
    y = 0.57
    cushion = kit.subdiv(box((-0.66, 0.52, 0), (0.2, 0.07, 0.34), bevel=0.025), 1)
    it.add(cushion, pale, 0.7)
    body = [limb((-0.42, y + 0.015, 0), (-0.08, y, 0), 0.125, 0.1, sq=0.62, hint=(0, 1, 0)), limb((-0.12, y, 0), (0.06, y - 0.01, 0), 0.11, 0.115, sq=0.55, hint=(0, 1, 0))]
    for k in (-1, 1):
        body += [limb((0.02, y, k * 0.062), (0.32, y + 0.012, k * 0.066), 0.066, 0.05), limb((0.32, y + 0.012, k * 0.066), (0.6, y - 0.012, k * 0.06), 0.05, 0.036)]
        body += [limb((0.6, y - 0.01, k * 0.062), (0.64, y + 0.085, k * 0.08), 0.034, 0.024), ball((0.32, y + 0.035, k * 0.066), 0.045)]
        body += [ball((-0.42, y + 0.02, k * 0.15), 0.062), limb((-0.42, y + 0.01, k * 0.165), (-0.18, y + 0.015, k * 0.175), 0.045, 0.036), limb((-0.18, y + 0.02, k * 0.175), (-0.17, y + 0.1, k * 0.03), 0.034, 0.028)]
        body.append(ball((-0.165, y + 0.11, k * 0.018), 0.036))
    body += [limb((-0.5, y + 0.02, 0), (-0.56, y + 0.03, 0), 0.05, 0.05), ball((-0.63, y + 0.05, 0), 0.085, sq=(1.05, 0.95, 0.9)), ball((-0.61, y + 0.13, 0), 0.02)]
    knight = kit.fuse(body, 0.009, 2)
    kit.crease(knight, (-0.555, y + 0.13, -0.08), (-0.555, y + 0.13, 0.08), 0.014, 0.012)
    kit.crease(knight, (-0.1, y + 0.08, -0.13), (-0.1, y + 0.08, 0.13), 0.018, 0.012)
    kit.noise_displace(knight, 0.006, 0.05, 4)
    it.add(knight, pale, 1.8)
    for k in (-1, 1):  # the visor's slits
        it.add(limb((-0.655, y + 0.135, k * 0.05), (-0.655, y + 0.14, k * 0.012), 0.007, 0.007, seg=6), paint('#2a2622'), 0.2)
    sword = blade((-0.1, y + 0.125, 0), (0.46, y + 0.075, 0), 0.055, 0.02)
    it.add(sword, pale, 0.8)
    it.add(kit.join([limb((-0.11, y + 0.13, -0.1), (-0.11, y + 0.13, 0.1), 0.014, 0.014), limb((-0.11, y + 0.13, 0), (-0.27, y + 0.15, 0), 0.014, 0.013), ball((-0.285, y + 0.152, 0), 0.024)], 'hilt'), pale, 0.7)
    # the hound at his feet
    hound = kit.fuse([limb((0.76, 0.545, -0.12), (0.76, 0.55, 0.08), 0.052, 0.058), ball((0.745, 0.6, 0.15), 0.045), limb((0.735, 0.59, 0.17), (0.7, 0.575, 0.22), 0.03, 0.02), limb((0.74, 0.525, 0.1), (0.69, 0.515, 0.2), 0.022, 0.02), limb((0.78, 0.525, 0.1), (0.76, 0.515, 0.22), 0.022, 0.02), tube([(0.76, 0.54, -0.16), (0.7, 0.52, -0.2), (0.66, 0.515, -0.12)], [0.02, 0.016, 0.01])] + [limb((0.765, 0.63, 0.13 + k * 0.03), (0.785, 0.59, 0.12 + k * 0.045), 0.016, 0.01) for k in (-1, 1)], 0.008, 2)
    it.add(hound, pale, 1.0)
    it.finish()


@recipe('skull_pillar')
def skull_pillar():
    it = Piece('skull_pillar', tris=2700)
    rock = paint(DARK, 'stone')
    it.add(stone((0, 0.06, 0), (0.7, 0.12, 0.7), seed=2), rock, 0.7)
    it.add(stone((0, 1.1, 0), (0.62, 0.1, 0.62), seed=3), rock, 0.7)
    it.add(kit.noise_displace(kit.subdiv(lathe([(0, 0.1), (0.235, 0.1), (0.225, 0.6), (0.235, 1.08), (0, 1.08)], seg=24), 2), 0.03, 0.07, 1), paint('#6e6557', 'stone', wash=1.0), 0.8)
    rnd = random.Random(4)
    # one skull is sculpted; the others are its copies, in three tints
    first = trinkets.skull((0, 0, 0), 0.064, jaw=False)
    tints = [paint(c, 'bone', wash=1.0) for c in (BONE, '#c2b48f', '#d9ceb2')]
    heads = [[] for _ in first]
    for row in range(6):
        for i in range(8):
            a = (i + (row % 2) * 0.5) / 8 * TAU
            r = 0.225 + rnd.uniform(-0.01, 0.012)
            at = (math.sin(a) * r, 0.2 + row * 0.158 + rnd.uniform(-0.01, 0.01), math.cos(a) * r)
            rot = (rnd.uniform(-0.2, 0.15), a + rnd.uniform(-0.2, 0.2), rnd.uniform(-0.15, 0.15))
            for (o, _, _), copies in zip(first, heads):
                copies.append(kit.transform(kit.copy(o), rot=rot, scale=rnd.uniform(0.95, 1.05), at=at))
    for (o, m, d), copies in zip(first, heads):
        for k, tint in enumerate(tints):
            if copies is heads[1]:  # the sockets
                it.add(kit.join(copies, 'eyes'), m, d)
                break
            it.add(kit.join(copies[k::3], 'skulls'), tint, d if d > 1 else 0.0)  # (the teeth are only baked)
        kit.delete(o)
    for a in (0.0, 0.4, -0.45):
        f.candle(it, (math.sin(a) * 0.3, 0.12, math.cos(a) * 0.3), 0.06 + 0.03 * abs(a), 0.018)
    it.finish()


@recipe('feast_table')
def feast_table():
    it = Piece('feast_table', tris=5200, turn=(0, 0, 0.35))
    oak, pew, clay = paint(OAK, 'wood', dirt=0.3), paint('#8d8a86', 'metal', rough=0.42), paint('#7a4a34', 'stone')
    it.add(f.boards((0, 0.45, 0), (1.76, 0.05, 0.74), 5, seed=3), oak, 1.2)
    for s in (-1, 1):
        it.add(kit.join([box((s * 0.66, 0.22, k * 0.2), (0.08, 0.44, 0.08), rot=(k * -0.22, 0, 0), bevel=0.012) for k in (-1, 1)] + [box((s * 0.66, 0.04, 0), (0.1, 0.06, 0.66), bevel=0.014), box((s * 0.66, 0.4, 0), (0.1, 0.06, 0.62), bevel=0.014)], 'legs'), oak, 0.8)
    it.add(box((0, 0.2, 0), (1.3, 0.07, 0.05), bevel=0.012), oak, 0.5)
    runner = sheet(lambda u, v: ((u - 0.5) * 1.78 + 0, 0.481 - 0.16 * max(0, abs(u - 0.5) * 2 - 0.965) * 28 * 0.16 + 0.004 * math.sin(u * 40 + v * 9), (v - 0.5) * 0.3 + 0.02 * math.sin(u * 11)), 60, 10, 0.006)
    it.add(runner, paint('#6b1f24', 'cloth', wash=0.9, vary=0.12), 1.0)
    top = 0.486
    # the platter, and what is left of the boar
    it.add(lathe([(0, 0), (0.17, 0.004), (0.24, 0.024), (0.25, 0.03), (0.235, 0.032), (0.165, 0.014), (0, 0.01)], c=(0, top, 0), sq=0.66, seg=32), pew)
    boar = paint('#c9b78e', 'bone', wash=1.0)
    it.add(tube([(-0.2, top + 0.05, 0), (-0.08, top + 0.13, 0), (0.06, top + 0.13, 0), (0.16, top + 0.07, 0.01)], 0.014, seg=8), boar, 0.6)
    ribs = []
    for i in range(7):
        x = -0.12 + i * 0.036
        for k in (-1, 1):
            ribs.append(tube([(x, top + 0.13, 0), (x + 0.012, top + 0.115, k * 0.06), (x + 0.02, top + 0.05, k * 0.075), (x + 0.015, top + 0.022, k * 0.05)], 0.0065, seg=6))
    it.add(kit.join(ribs, 'ribs'), boar, 1.6)
    head = kit.fuse([ball((0.2, top + 0.08, 0.01), 0.052), limb((0.21, top + 0.075, 0.01), (0.31, top + 0.045, 0.02), 0.042, 0.022)], 0.006, 1)
    for k in (-1, 1):
        kit.inflate(head, (0.225, top + 0.1, 0.01 + k * 0.04), 0.022, -0.016)
    it.add(head, boar, 0.8)
    it.add(kit.join([tube([(0.29, top + 0.045, 0.02 + k * 0.02), (0.315, top + 0.06, 0.02 + k * 0.035), (0.31, top + 0.09, 0.02 + k * 0.035)], [0.008, 0.007, 0.001], seg=6) for k in (-1, 1)], 'tusks'), paint('#efe6cc', 'bone'), 0.4)

    def goblet(x, z, fallen=False, turn=0.0):
        g = lathe([(0, 0), (0.034, 0), (0.03, 0.008), (0.009, 0.016), (0.008, 0.05), (0.028, 0.062), (0.036, 0.09), (0.034, 0.118), (0.029, 0.116), (0.028, 0.085), (0, 0.07)], seg=16)
        kit.transform(g, rot=(1.45, turn, 0) if fallen else (0, 0, 0), at=(x, top + (0.034 if fallen else 0), z))
        it.add(g, paint('bronze', 'metal', rough=0.36), 0.6)

    def dish(x, z, r=0.085):
        it.add(lathe([(0, 0), (r * 0.7, 0.002), (r, 0.014), (r * 0.94, 0.017), (r * 0.62, 0.008), (0, 0.007)], c=(x, top, z), seg=20), clay if x < 0 else pew, 0.6)
    for x, z in ((-0.62, 0.22), (-0.3, -0.24), (0.38, 0.23), (0.66, -0.2)):
        dish(x, z)
    goblet(-0.45, 0.2)
    goblet(-0.16, 0.26, True, 0.7)
    goblet(0.52, 0.12)
    goblet(0.5, -0.24, True, -1.9)
    it.add(kit.noise_displace(ball((-0.62, top + 0.035, 0.22), 0.05, sq=(1.2, 0.7, 0.9)), 0.008, 0.03, 3), paint('#9a6a35', 'bone', vary=0.15), 0.5)
    it.add(kit.join([ball((0.36 + dx, top + 0.02 + dy, 0.23 + dz), 0.017, sub=2) for dx, dy, dz in ((0, 0, 0), (0.03, 0, 0.01), (0.012, 0, 0.03), (0.015, 0.024, 0.012), (-0.02, 0, 0.022))], 'grapes'), paint('#4a2350', 'gem'), 0.4)
    # a candlestick upright, another fallen
    it.add(kit.join([lathe([(0, 0), (0.05, 0), (0.044, 0.012), (0.012, 0.022), (0.011, 0.12), (0.03, 0.13), (0.03, 0.14), (0, 0.14)], c=(-0.7, top, -0.12), seg=16)], 'stick'), iron(), 0.6)
    f.candle(it, (-0.7, top + 0.135, -0.12), 0.08)
    s2 = lathe([(0, 0), (0.05, 0), (0.044, 0.012), (0.012, 0.022), (0.011, 0.12), (0.03, 0.13), (0.03, 0.14), (0, 0.14)], seg=16)
    it.add(kit.transform(s2, rot=(0, 0, 1.38), at=(0.3, top + 0.04, -0.2)), iron(), 0.6)
    it.add(limb((0.16, top + 0.028, -0.205), (0.09, top + 0.018, -0.21), 0.014, 0.013), paint('#e2d6b8', 'skin', rough=0.45), 0.3)
    it.add(ball((0.07, top + 0.002, -0.2), 0.06, sq=(1.3, 0.1, 0.8)), paint('#e2d6b8', 'skin', rough=0.4), 0.3)
    it.finish()


@recipe('hearth_great')
def hearth_great():
    it = Piece('hearth_great', tris=4400, turn=(0, 0, 0.35))
    rock, soot = paint(STONE, 'stone'), paint('#1d1917', 'stone', wash=0.6, edge=0.2)
    it.add(stone((0, 0.03, 0.06), (1.86, 0.06, 0.8), seed=1), rock, 0.6)
    y, course = 0.06, [0.17, 0.15, 0.18, 0.15]
    for i, h in enumerate(course):
        for s in (-1, 1):
            w = 0.34 if i % 2 else 0.29
            it.add(stone((s * (0.9 - w / 2), y + h / 2, -0.14), (w, h - 0.008, 0.6 if i % 2 else 0.56), seed=i * 2 + s + 9), rock, 0.6)
        y += h
    it.add(box((0, 0.4, -0.4), (1.3, 0.72, 0.1)), soot, 0.5)
    it.add(stone((0, 0.78, -0.08), (1.86, 0.12, 0.76), seed=20), paint(PALE, 'stone'), 0.9)
    hood = stone((0, 0.995, -0.16), (1.6, 0.31, 0.6), seed=6, rough=0.01)
    kit.deform(hood, lambda p: (p[0] * (1 - 0.95 * (p[1] - 0.84)), p[1], -0.46 + (p[2] + 0.46) * (1 - 1.5 * (p[1] - 0.84))))
    it.add(hood, rock, 1.0)
    for s in (-1, 1):  # corbels, a lion's face on each
        it.add(stone((s * 0.72, 0.66, 0.2), (0.17, 0.14, 0.14), seed=30 + s), paint(PALE, 'stone'), 0.6)
        lion = kit.fuse([ball((s * 0.72, 0.65, 0.29), 0.062), ball((s * 0.72, 0.63, 0.34), 0.034), ball((s * 0.72 - 0.045, 0.69, 0.285), 0.02), ball((s * 0.72 + 0.045, 0.69, 0.285), 0.02)] + [ball((s * 0.72 + 0.078 * math.cos(a), 0.65 + 0.078 * math.sin(a), 0.262), 0.03) for a in [i / 9 * TAU for i in range(9)]], 0.006, 1)
        for k in (-1, 1):
            kit.inflate(lion, (s * 0.72 + k * 0.024, 0.665, 0.345), 0.016, -0.014)
        it.add(lion, paint(PALE, 'stone', wash=1.0), 0.9)
    shield = plate([(-0.12, 0.14), (0.12, 0.14), (0.12, 0.0), (0.07, -0.1), (0, -0.15), (-0.07, -0.1), (-0.12, 0.0)], 0.04, at=(0, 0.985, 0.03), rot=(-0.72, 0, 0), bevel=0.01)
    it.add(shield, paint(PALE, 'stone', wash=1.0), 0.6)
    # fire dogs, logs, coals
    for s in (-1, 1):
        it.add(kit.join([tube([(s * 0.34, 0.06, 0.2), (s * 0.34, 0.12, 0.17), (s * 0.34, 0.34, 0.18)], 0.017, seg=8), ball((s * 0.34, 0.37, 0.18), 0.034), tube([(s * 0.34, 0.13, 0.17), (s * 0.34, 0.13, -0.28)], 0.014, seg=6)] + [tube([(s * 0.34, 0.12, 0.17), (s * 0.34 + k * 0.07, 0.09, 0.2), (s * 0.34 + k * 0.09, 0.06, 0.22)], 0.014, seg=6) for k in (-1, 1)], 'dog'), iron(), 0.8)
    char = paint('#2e211b', 'wood', wash=1.0, edge=0.6)
    it.add(kit.join([f.log((-0.46, 0.18, 0.02), (0.44, 0.17, -0.06), 0.055, 1), f.log((-0.4, 0.18, -0.16), (0.46, 0.18, -0.14), 0.05, 2), f.log((-0.3, 0.27, -0.12), (0.36, 0.26, 0.0), 0.05, 3)], 'logs'), char, 0.9)
    rnd = random.Random(5)
    it.add(kit.noise_displace(ball((0, 0.05, -0.08), 0.42, sq=(1, 0.14, 0.52)), 0.03, 0.05, 2), paint('#34302e', 'stone', wash=1.0), 0.6)
    it.add(kit.join([f.boulder((rnd.uniform(-0.32, 0.32), 0.1 + rnd.uniform(0, 0.03), -0.08 + rnd.uniform(-0.13, 0.15)), rnd.uniform(0.02, 0.038), seed=i, n=8) for i in range(26)], 'coals'), paint('#ff5a14', 'glow', emit=1.6), 0.9)
    it.finish()


@recipe('bookcase_fallen')
def bookcase_fallen():
    it = Piece('bookcase_fallen', tris=3500, turn=(0, 0, 0.35))
    wood, desk = paint(BLACKWOOD, 'wood', edge=0.7), paint(OAK, 'wood', dirt=0.3)
    rnd = random.Random(8)
    colors = ['#6a2b26', '#2f4a3a', '#2c3a5c', '#5c4524', '#4a2c4a', '#7a5a34', '#39342f']
    before = len(it.parts)
    W, H, D = 0.86, 1.06, 0.27
    it.add(kit.join([box((s * W / 2, H / 2, 0), (0.05, H, D), bevel=0.01) for s in (-1, 1)] + [box((0, y, 0), (W, 0.04, D - 0.01), bevel=0.008) for y in (0.05, 0.36, 0.67)] + [box((0, H, 0), (W + 0.12, 0.06, D + 0.05), bevel=0.016), box((0, 0.205, 0), (0.03, 0.3, D - 0.02))], 'case'), wood, 1.3)
    it.add(f.boards((0, H / 2, -D / 2 + 0.01), (W, H - 0.04, 0.02), 8, along='y', across='x', seed=2), wood, 0.6)
    for y, fill in ((0.07, 0.9), (0.38, 0.75), (0.69, 0.5)):  # what stayed on the shelves
        # (heaped against the side that is now the lower one)
        x = W / 2 - 0.05 - W * 0.9 * fill
        while x < W / 2 - 0.09:
            t, h = rnd.uniform(0.03, 0.06), rnd.uniform(0.18, 0.25)
            if not abs(x) < 0.04:
                lean = rnd.uniform(-0.12, 0.05)
                f.book(it, (x + t / 2, y + h / 2, 0.0), (0.17, t, h), rot=(math.pi / 2, math.pi / 2 + 0, lean), color=rnd.choice(colors), detail=0.45)
            x += t + 0.004
    f.tilt([p[0] for p in it.parts[before:]], rot=(0, 0.06, -1.12), pivot=(W / 2, 0, 0), at=(-0.72, 0.02, -0.24))
    # the desk that caught it
    it.add(f.boards((0.52, 0.36, -0.16), (0.6, 0.04, 0.5), 3, seed=5), desk, 0.8)
    it.add(kit.join([box((0.52 + sx * 0.24, 0.17, -0.16 + sz * 0.19), (0.05, 0.34, 0.05), rot=(0, 0, sx * 0.05), bevel=0.01) for sx in (-1, 1) for sz in (-1, 1)] + [box((0.52, 0.3, 0.05), (0.5, 0.07, 0.025), bevel=0.006)], 'legs'), desk, 0.8)
    # and the slide of books at its foot
    for i in range(13):
        x, z = rnd.uniform(-0.7, 0.8), rnd.uniform(0.1, 0.4)
        y = 0.03 + (0.045 if i % 3 == 0 else 0)
        f.book(it, (x, y, z), (rnd.uniform(0.13, 0.17), rnd.uniform(0.035, 0.055), rnd.uniform(0.18, 0.23)), rot=(rnd.uniform(-0.15, 0.15), rnd.uniform(0, 6.28), rnd.uniform(-0.15, 0.15)), color=rnd.choice(colors), detail=0.6)
    # one open, face up
    for k in (-1, 1):
        it.add(sheet(lambda u, v: (-0.3 + k * 0.11 * u, 0.03 + 0.028 * math.sin(u * 2.6), 0.4 + (v - 0.5) * 0.17), 8, 3, 0.012), paint('#d3c39c', 'cloth', wash=0.8), 0.6)
    it.finish()


@recipe('orrery')
def orrery():
    it = Piece('orrery', tris=6500, turn=(0, 0, 0.4))
    brass, dark = paint('#b98a3e', 'metal', rough=0.34), paint('#6a4a26', 'metal', rough=0.48)
    legs = []
    for i in range(3):
        a = i / 3 * TAU + 0.5
        c, s = math.cos(a), math.sin(a)
        legs.append(tube([(c * 0.06, 0.34, s * 0.06), (c * 0.2, 0.3, s * 0.2), (c * 0.3, 0.12, s * 0.3), (c * 0.42, 0.04, s * 0.42), (c * 0.46, 0.055, s * 0.46)], [0.034, 0.03, 0.024, 0.026, 0.03], seg=10))
        legs.append(ball((c * 0.44, 0.03, s * 0.44), 0.032))
    it.add(kit.join(legs, 'legs'), dark, 0.9)
    it.add(lathe([(0, 0.16), (0.02, 0.17), (0.05, 0.24), (0.075, 0.3), (0.05, 0.36), (0.03, 0.4), (0.028, 0.58), (0.045, 0.6), (0.045, 0.63), (0.022, 0.65), (0.02, 0.72), (0, 0.72)], seg=20), brass)
    # the sun, in its cage
    it.add(ball((0, 0.84, 0), 0.115), paint('#ffb52e', 'glow', emit=1.5), 0.9)
    it.add(kit.join([ring((0, 0.84, 0), 0.128, 0.007, rot=(math.pi / 2, a, 0), seg=30, rseg=6) for a in (0, TAU / 6, TAU / 3)] + [spike((0, 0.96, 0), (0, 1, 0), 0.1, 0.016)], 'cage'), brass, 0.9)
    # the fixed circle of the zodiac, on three struts
    it.add(ring((0, 0.5, 0), 0.86, 0.016, seg=72, flat=2.2), brass, 1.5)
    it.add(kit.join([box((math.cos(a) * 0.878, 0.5, math.sin(a) * 0.878), (0.012, 0.05, 0.02), rot=(0, -a, 0)) for a in [i / 36 * TAU for i in range(36)]], 'marks'), dark, 0.9)
    it.add(kit.join([tube([(math.cos(a) * 0.05, 0.33, math.sin(a) * 0.05), (math.cos(a) * 0.45, 0.36, math.sin(a) * 0.45), (math.cos(a) * 0.85, 0.49, math.sin(a) * 0.85)], 0.013, seg=7) for a in [i / 3 * TAU - 0.55 for i in range(3)]], 'struts'), dark, 0.7)
    planets = ((0.27, 0.66, 0.04, '#b8a48c', 0.3), (0.42, 0.62, 0.058, '#3f7a8c', 2.1), (0.58, 0.58, 0.05, '#a8452e', 3.9), (0.74, 0.54, 0.082, '#c9a368', 5.2))
    for i, (R, y, r, color, a) in enumerate(planets):
        m = f'arm{i + 1}'
        it.pivot(m, (0, 0, 0))
        c, s = math.cos(a), math.sin(a)
        top = y + 0.2
        bent = i == 2
        mid = (c * R * 0.55, y + (0.06 if bent else 0), s * R * 0.55)
        it.add(kit.join([ring((0, y, 0), 0.036, 0.013, seg=18, flat=1.2), tube([(c * 0.035, y, s * 0.035), mid, (c * R, y, s * R)], 0.0095, seg=7), limb((c * R, y - 0.005, s * R), (c * R, top - r * 0.8, s * R), 0.008, 0.007, seg=7, rings=2), tube([(-c * 0.03, y, -s * 0.03), (-c * 0.13, y, -s * 0.13)], [0.01, 0.01], seg=6), ball((-c * 0.14, y, -s * 0.14), 0.026)], 'arm'), brass, 0.9, move=m)
        p = ball((c * R, top, s * R), r, sub=4)
        it.add(p, paint(color, 'gem', vary=0.2, rough=0.3), 0.8, move=m)
        if i == 3:
            it.add(ring((c * R, top, s * R), r * 1.6, 0.007, rot=(0.35, 0, 0.2), seg=32, flat=0.6), brass, 0.7, move=m)
        if i == 1:
            it.add(ball((c * R + 0.085, top + 0.02, s * R), 0.016), paint('#d8d4c8', 'stone'), 0.4, move=m)
            it.add(tube([(c * R, top + 0.055, s * R), (c * R + 0.05, top + 0.075, s * R), (c * R + 0.085, top + 0.034, s * R)], 0.004, seg=5), brass, 0.3, move=m)
    it.finish()


@recipe('anvil_block')
def anvil_block():
    it = Piece('anvil_block', tris=2800)
    stump = lathe([(0, 0), (0.27, 0), (0.24, 0.05), (0.225, 0.18), (0.235, 0.32), (0.225, 0.335), (0, 0.335)], seg=40)
    kit.subdiv(stump, 1)
    kit.deform(stump, lambda p: (p[0] * (1 + 0.012 * math.sin(math.atan2(p[2], p[0]) * 9)), p[1], p[2] * (1 + 0.012 * math.sin(math.atan2(p[2], p[0]) * 9))))
    it.add(stump, paint(OLD, 'wood', wash=1.0, scale=0.8), 0.8)
    it.add(kit.join([ring((0, y, 0), 0.236, 0.012, seg=36, flat=2.2) for y in (0.09, 0.27)], 'hoops'), iron(), 0.7)
    dark = paint('#55565e', 'metal', rough=0.4, edge=0.9)
    body = kit.fuse([box((0, 0.365, 0), (0.36, 0.06, 0.24), bevel=0.018), box((0, 0.42, 0), (0.2, 0.1, 0.14), bevel=0.03), box((0.0, 0.52, 0), (0.42, 0.12, 0.16), bevel=0.014), box((0.0, 0.47, 0), (0.3, 0.06, 0.14), bevel=0.02), tube([(-0.18, 0.535, 0), (-0.28, 0.54, 0), (-0.42, 0.562, 0)], [0.066, 0.05, 0.007], seg=14)], 0.009, 1)
    kit.cut(body, box((0.17, 0.58, 0.03), (0.03, 0.12, 0.03)))
    it.add(body, dark, 1.4)
    # a hammer laid across, and a blade still hot at its end
    it.add(limb((-0.14, 0.6, 0.02), (0.02, 0.598, 0.32), 0.014, 0.017), paint(OAK, 'wood'), 0.5)
    it.add(kit.transform(box((0, 0, 0), (0.15, 0.062, 0.062), bevel=0.012), rot=(0, 0.49 + 0.0, 0), at=(-0.135, 0.612, 0.03)), dark, 0.7)
    it.add(blade((0.02, 0.592, -0.05), (0.36, 0.596, -0.09), 0.055, 0.016), dark, 0.7)
    it.add(blade((0.22, 0.593, -0.0735), (0.375, 0.597, -0.0918), 0.053, 0.019), paint('#ff6a1c', 'glow', emit=1.3), 0.6)
    # tongs against the stump
    it.add(kit.join([tube([(0.24, 0.0, 0.16 + k * 0.02), (0.235, 0.2, 0.13), (0.2, 0.33, 0.13 - k * 0.018), (0.19, 0.4, 0.125)], 0.009, seg=6) for k in (-1, 1)], 'tongs'), iron(), 0.6)
    it.finish()


def gear(R, n, thick, hole=0.06, spokes=5):
    """A cog standing in the x-y plane: pitch radius R, n teeth, one of them at angle 0."""
    m = 2 * R / n
    pts = []
    for i in range(n):
        for da, r in ((-0.27, R - 0.6 * m), (-0.16, R + 0.42 * m), (0.16, R + 0.42 * m), (0.27, R - 0.6 * m)):
            a = (i + da) / n * TAU
            pts.append((math.cos(a) * r, math.sin(a) * r))
    o = plate(pts, thick)
    inner = R - 1.6 * m
    for i in range(spokes):
        a0, a1 = (i + 0.12) / spokes * TAU, (i + 0.88) / spokes * TAU
        r0 = hole + 0.045
        ang = [a0 + (a1 - a0) * j / 8 for j in range(9)]
        mid = (a0 + a1) / 2
        k = 0.7
        kit.cut(o, plate([(math.cos(a) * inner, math.sin(a) * inner) for a in ang] + [(math.cos(mid + (a - mid) * k) * r0, math.sin(mid + (a - mid) * k) * r0) for a in reversed(ang)], thick * 3))
    hub = lathe([(0, -thick * 0.9), (hole, -thick * 0.9), (hole, thick * 0.9), (hole * 0.7, thick * 1.05), (0, thick * 1.05)], rot=(math.pi / 2, 0, 0), seg=20)
    return kit.join([o, hub], 'gear')


@recipe('gear_train')
def gear_train():
    it = Piece('gear_train', tris=5600, turn=(0, 0, 0.3))
    wood = paint(OLD, 'wood', dirt=0.4)
    it.add(kit.join([box((s * 0.84, 0.54, -0.26), (0.11, 1.08, 0.14), bevel=0.014) for s in (-1, 1)] + [box((0, y, -0.27), (1.8, 0.1, 0.1), bevel=0.014) for y in (0.07, 0.99)] + [box((0, 0.03, -0.1), (1.84, 0.06, 0.56), bevel=0.014)], 'frame'), wood, 1.0)
    it.add(kit.join([tube([(-0.8, 0.12, -0.3), (0.78, 0.95, -0.3)], 0.035, seg=6)], 'brace'), wood, 0.5)
    bolts = [(s * 0.84, y, -0.185) for s in (-1, 1) for y in (0.07, 0.99)]
    it.add(rivets(bolts, 0.022, 3), iron(), 0.5)
    spots = [((-0.4, 0.54), 0.4, 20, 'blackiron', 6), ((0.21, 0.29), 0.26, 13, 'bronze', 5), ((0.5, 0.65), 0.2, 10, 'blackiron', 4)]
    turn = [0.0]
    for (c1, R1, n1, *_), (c2, R2, n2, *_) in zip(spots, spots[1:]):
        # a tooth of one stands in a gap of the next
        al = math.atan2(c2[1] - c1[1], c2[0] - c1[0])
        f1 = (al - turn[-1]) * n1 / TAU % 1
        turn.append(al + math.pi - (0.5 - f1) * TAU / n2)
    for i, ((c, R, n, metal, spokes), t) in enumerate(zip(spots, turn)):
        m, z = f'gear{i + 1}', -0.06
        it.pivot(m, (c[0], c[1], z))
        it.add(limb((c[0], c[1], -0.27), (c[0], c[1], z + 0.07), 0.028, 0.028), iron(), 0.4)
        g = gear(R, n, 0.075, hole=0.05 + R * 0.06, spokes=spokes)
        it.add(kit.transform(g, rot=(0, 0, t), at=(c[0], c[1], z)), paint(metal, 'metal', rough=0.46, wash=1.0), 1.0, move=m)
    it.add(kit.join([ball((-0.6, 0.06, 0.2), 0.12, sq=(1.4, 0.06, 0.9))], 'oil'), paint('#17120f', 'gem'), 0.3)
    it.finish()


@recipe('rowboat')
def rowboat():
    it = Piece('rowboat', tris=4600, turn=(0, 0, 0.35))
    wet, inside = paint('#4a5148', 'wood', wash=1.0, dirt=0.5), paint('#6b5a45', 'wood')

    def hull(u, v, k=1.0):
        t = (u - 0.5) * 2
        w = 0.33 * (1 - abs(t) ** 2.6) ** 0.8 * k + 0.004
        a = (v - 0.5) * 2 * 1.45
        lift = 0.13 * abs(t) ** 2.5
        return (t * 0.88 * (1 + 0.04 * abs(math.sin(a))), 0.3 - 0.26 * math.cos(a) * (1 - 0.35 * abs(t) ** 3) + lift, math.sin(a) * w)
    shell = sheet(hull, 64, 32, 0.022)
    kit.cut(shell, kit.transform(box((0, 0, 0), (0.24, 0.13, 0.3), bevel=0.03), rot=(0.3, 0.2, 0.35), at=(0.34, 0.2, 0.32)))
    it.add(shell, [wet, inside], 1.6)
    seams = [tube([hull(0.04 + 0.92 * i / 18, v) for i in range(19)], 0.009, seg=5, samples=1) for v in (0.08, 0.2, 0.32, 0.43, 0.57, 0.68, 0.92)]
    it.add(kit.join(seams, 'seams'), wet, 0.0)
    it.add(kit.join([tube([add(hull(0.015 + 0.97 * i / 20, v), (0, 0.008, 0)) for i in range(21)], 0.02, seg=7, samples=1) for v in (0, 1)], 'rail'), inside, 1.0)
    it.add(kit.join([tube([hull(u, 0.02 + 0.96 * i / 14, 0.93) for i in range(15)], 0.014, seg=6, samples=1) for u in (0.18, 0.34, 0.5, 0.66, 0.82)], 'frames'), inside, 1.0)
    it.add(kit.join([box((x, 0.235, 0), (0.15, 0.024, 0.56 - abs(x) * 0.25), bevel=0.006) for x in (-0.42, 0.06)], 'thwarts'), inside, 0.7)
    it.add(kit.join([limb((-0.7, 0.33, 0.12), (0.42, 0.3, -0.16), 0.016, 0.018), box((0.55, 0.295, -0.195), (0.3, 0.018, 0.09), rot=(0, 0.25, 0.03), bevel=0.008)], 'oar'), paint(OAK, 'wood'), 0.7)
    boat = [p[0] for p in it.parts]
    f.tilt(boat, rot=(0.24, 0.0, 0.03), at=(0, -0.02, -0.04))
    # the plank that gave way, and a net over the side
    it.add(kit.join([box((0.4, 0.02, 0.4), (0.26, 0.02, 0.07), rot=(0, 0.5, 0.05), bevel=0.004), box((0.2, 0.02, 0.43), (0.14, 0.02, 0.05), rot=(0, -0.4, 0), bevel=0.004)], 'broken'), wet, 0.5)
    lines = []
    fall = lambda u, v: (-0.72 + 0.42 * u + 0.05 * math.sin(v * 5), max(0.012, 0.385 - 0.5 * max(0, v - 0.12) + 0.02 * math.sin(u * 9 + v * 6)), 0.26 + 0.16 * v ** 0.5)
    for i in range(9):
        lines.append(tube([fall(min(1, max(0, i / 8 + (j / 10 - 0.5) * 0.35)), j / 10) for j in range(11)], 0.006, seg=5, samples=1))
        lines.append(tube([fall(min(1, max(0, i / 8 - (j / 10 - 0.5) * 0.35)), j / 10) for j in range(11)], 0.006, seg=5, samples=1))
    it.add(kit.join(lines, 'net'), paint('#8a7a58', 'cloth'), 1.0)
    it.add(kit.join([ball(fall(u, 1.0), 0.026, sq=(1, 0.8, 1), sub=2) for u in (0.05, 0.4, 0.75)], 'corks'), paint('#a8683c', 'wood'), 0.4)
    it.finish()


@recipe('root_altar')
def root_altar():
    it = Piece('root_altar', tris=4600)
    bark = paint('#4d3a29', 'wood', wash=1.0, scale=0.8)
    it.add(f.boulder((0, 0.17, 0), 0.32, sq=(1.05, 0.7, 0.85), seed=4, n=26), paint(DARK, 'stone', dirt=0.5), 0.6)
    it.add(stone((0, 0.43, 0), (0.82, 0.1, 0.56), rot=(0.02, 0.05, -0.03), seed=7, rough=0.02, bevel=0.035), paint(STONE, 'stone', wash=0.95), 1.0)
    rnd = random.Random(12)
    roots = []
    for i in range(11):
        a = i / 11 * TAU + rnd.uniform(-0.15, 0.15)
        c, s = math.cos(a), math.sin(a)
        ex, ez = 0.42 * c, 0.29 * s
        r = rnd.uniform(0.022, 0.042)
        reach = rnd.uniform(0.55, 0.85)
        roots.append(tube([(ex * 1.12, 0.0, ez * 1.55), (ex * 1.18, 0.12, ez * 1.4), (ex * 1.04 + rnd.uniform(-0.04, 0.04), 0.3, ez * 1.12), (ex * 1.06, 0.45, ez * 1.1), (ex * reach, 0.5, ez * reach), (ex * reach * 0.6 + rnd.uniform(-0.08, 0.08), 0.49, ez * reach * 0.5 + rnd.uniform(-0.06, 0.06))], [r * 1.5, r * 1.2, r, r * 0.95, r * 0.6, r * 0.12], seg=10, samples=5))
        if i % 2:
            roots.append(tube([(ex * 1.06, 0.33, ez * 1.14), (ex * 0.95 + 0.09, 0.22, ez * 1.2), (ex + 0.13, 0.05, ez * 1.45), (ex + 0.17, 0.0, ez * 1.5)], [r * 0.7, r * 0.55, r * 0.4, r * 0.15], seg=8, samples=4))
    o = kit.join(roots, 'roots')
    it.add(kit.noise_displace(o, 0.012, 0.035, 3), bark, 1.8)
    # a crown of dead branches behind
    up = []
    for k, h in ((-0.3, 0.5), (-0.1, 0.62), (0.14, 0.56), (0.32, 0.44)):
        up.append(tube([(k, 0.42, -0.26), (k * 1.1, 0.42 + h * 0.4, -0.3), (k * 1.35 + 0.03, 0.42 + h * 0.75, -0.24), (k * 1.3, 0.42 + h, -0.18)], [0.032, 0.024, 0.015, 0.003], seg=8, samples=5))
        up.append(tube([(k * 1.12, 0.42 + h * 0.45, -0.3), (k * 1.2 - 0.09, 0.42 + h * 0.65, -0.28), (k * 1.2 - 0.12, 0.42 + h * 0.85, -0.22)], [0.014, 0.01, 0.002], seg=6))
    it.add(kit.noise_displace(kit.join(up, 'crown'), 0.008, 0.03, 5), bark, 1.0)
    # offerings
    it.add(lathe([(0, 0), (0.05, 0), (0.1, 0.03), (0.115, 0.05), (0.105, 0.052), (0.06, 0.018), (0, 0.014)], c=(0.0, 0.485, 0.03), seg=22), paint('#7a5a3a', 'wood'), 0.6)
    for x, z, r, col in ((-0.03, 0.04, 0.034, '#8c2f22'), (0.04, 0.02, 0.032, '#b06a22'), (0.0, 0.0, 0.03, '#7a8a2c'), (0.22, 0.12, 0.03, '#8c2f22')):
        it.add(ball((x, 0.525 if r > 0.03 and x < 0.1 else 0.51, z + 0.0), r), paint(col, 'gem', rough=0.35), 0.3)
    beetle = kit.join([ball((-0.22, 0.497, 0.13), 0.026, sq=(0.8, 0.6, 1.2)), ball((-0.22, 0.494, 0.165), 0.014)] + [tube([(-0.22, 0.495, 0.12 + j * 0.014), (-0.22 + k * 0.03, 0.502, 0.12 + j * 0.018), (-0.22 + k * 0.042, 0.484, 0.12 + j * 0.022)], 0.003, seg=5) for k in (-1, 1) for j in (-1, 0, 1)], 'beetle')
    it.add(beetle, paint('#1f5a4a', 'metal', rough=0.25), 0.5)
    f.moss(it, [((-0.3, 0.485, -0.12), 0.08), ((0.28, 0.485, -0.1), 0.07), ((0.1, 0.14, 0.26), 0.07), ((-0.2, 0.2, 0.22), 0.06)])
    f.candle(it, (0.3, 0.48, 0.02), 0.07)
    f.candle(it, (-0.33, 0.48, 0.04), 0.05)
    it.finish()


@recipe('cage_skeleton')
def cage_skeleton():
    it = Piece('cage_skeleton', tris=5000)
    rust = paint('#5a4236', 'metal', rough=0.62, metal=0.7, wash=1.0, vary=0.14)
    R = 0.37
    it.add(lathe([(0, 0.02), (R + 0.03, 0.02), (R + 0.035, 0.05), (R + 0.02, 0.075), (0, 0.07)], seg=36), rust, 0.8)
    bars = []
    for i in range(14):
        a = i / 14 * TAU
        c, s = math.cos(a), math.sin(a)
        if i == 3:
            continue
        bars.append(tube([(c * R, 0.05, s * R), (c * R, 0.4, s * R), (c * R, 0.78, s * R), (c * R * 0.8, 0.95, s * R * 0.8), (c * 0.05, 1.05, s * 0.05)], 0.0125, seg=6, samples=3))
    it.add(kit.join(bars, 'bars'), rust, 2.6)
    it.add(kit.join([ring((0, y, 0), R, 0.013, seg=40, flat=1.9) for y in (0.36, 0.76)] + [lathe([(0, 1.02), (0.07, 1.03), (0.06, 1.07), (0, 1.08)], seg=16), ring((0, 1.115, 0), 0.036, 0.01, rot=(math.pi / 2, 0, 0), seg=16)], 'rings'), rust, 1.2)
    # the tenant, sat against the bars with one arm out between them
    bone = paint(BONE, 'bone', wash=1.0, edge=0.5)
    it.add(f.ribcage((0.02, 0.13, -0.16), 0.105, 0.24, lean=(0.12, 0.2, 0.08)), bone, 1.5)
    f.skull(it, (0.055, 0.475, -0.09), 0.07, rot=(0.45, 0.35, 0.3))
    b = [((-0.05, 0.12, -0.16), (-0.12, 0.27, 0.06)), ((-0.12, 0.27, 0.06), (-0.16, 0.09, 0.2)), ((0.08, 0.12, -0.16), (0.16, 0.1, 0.08)), ((0.16, 0.1, 0.08), (0.02, 0.09, 0.22)), ((-0.1, 0.36, -0.17), (-0.2, 0.22, -0.05)), ((-0.2, 0.22, -0.05), (-0.07, 0.12, 0.04)), ((0.13, 0.36, -0.14), (0.24, 0.33, 0.06)), ((0.24, 0.33, 0.06), (0.24, 0.4, 0.3))]
    it.add(kit.join([f.bone(p, q, 0.017) for p, q in b], 'limbs'), bone, 1.6)
    h = (0.24, 0.41, 0.34)
    it.add(kit.join([tube([h, add(h, (dx * 0.5, 0.012, 0.025)), add(h, (dx, -0.022, 0.05))], [0.008, 0.006, 0.004], seg=5) for dx in (-0.03, -0.012, 0.008, 0.026)] + [ball(h, 0.016, sub=2)], 'hand'), bone, 0.6)
    it.add(sheet(lambda u, v: (-0.13 + 0.3 * u, 0.3 - 0.19 * v - 0.02 * math.sin(u * 17) * v, -0.05 + 0.03 * math.sin(u * 7) - 0.02 * v), 16, 8, 0.006), paint('#4b4236', 'cloth', wash=1.0), 0.6)
    rnd = random.Random(3)
    straw = []
    for _ in range(46):
        a, d = rnd.uniform(0, TAU), rnd.uniform(0, 0.33)
        x, z, t = math.cos(a) * d, math.sin(a) * d, rnd.uniform(0, TAU)
        straw.append(tube([(x - math.cos(t) * 0.05, 0.078, z - math.sin(t) * 0.05), (x, 0.09 + rnd.uniform(0, 0.012), z), (x + math.cos(t) * 0.05, 0.08, z + math.sin(t) * 0.05)], 0.004, seg=4, samples=1))
    it.add(kit.join(straw, 'straw'), paint('#a08a4e', 'cloth'), 0.8)
    # the door that never opened again
    it.add(kit.join([box((0.0, 0.5, R + 0.012), (0.09, 0.11, 0.035), bevel=0.01), tube([(-0.028, 0.555, R + 0.012), (-0.028, 0.6, R + 0.012), (0.028, 0.6, R + 0.012), (0.028, 0.555, R + 0.012)], 0.009, seg=6)], 'lock'), iron(), 0.6)
    it.finish()


@recipe('throne_bone')
def throne_bone():
    it = Piece('throne_bone', tris=3400, turn=(0, 0, 0.4))
    bone, old = paint(BONE, 'bone', wash=1.0), paint('#a8976e', 'bone', wash=1.0)
    it.add(stone((0, 0.05, 0.0), (0.9, 0.1, 0.86), seed=2), paint(DARK, 'stone'), 0.7)
    rnd = random.Random(9)
    # the seat: long bones laid like logs
    seat = []
    for j in range(4):
        for i in range(5):
            if j % 2:
                seat.append(f.bone((-0.27, 0.14 + j * 0.058, -0.22 + i * 0.105), (0.27, 0.14 + j * 0.058 + rnd.uniform(-0.006, 0.006), -0.22 + i * 0.105 + rnd.uniform(-0.02, 0.02)), 0.032))
            else:
                seat.append(f.bone((-0.24 + i * 0.12, 0.14 + j * 0.058, -0.27), (-0.24 + i * 0.12 + rnd.uniform(-0.02, 0.02), 0.14 + j * 0.058, 0.27), 0.032))
    it.add(kit.join(seat, 'seat'), old, 2.2)
    it.add(kit.subdiv(box((0, 0.375, 0.02), (0.44, 0.05, 0.44), bevel=0.02), 1), paint('#5a1a1e', 'cloth', wash=1.0, vary=0.12), 0.6)
    # the back: fused ribs, and spines fanned behind them
    back = []
    for i in range(7):
        y = 0.45 + i * 0.075
        w = 0.24 - 0.012 * i
        for k in (-1, 1):
            back.append(tube([(0, y, -0.27), (k * w * 0.6, y + 0.02, -0.29), (k * w, y - 0.01, -0.22), (k * w * 1.02, y - 0.05, -0.12)], [0.024, 0.022, 0.018, 0.006], seg=8, samples=4))
    back.append(tube([(0, 0.35, -0.27), (0, 0.65, -0.3), (0, 0.98, -0.27)], [0.036, 0.034, 0.026], seg=8))
    back += [ball((0, 0.42 + i * 0.062, -0.265), 0.034, sq=(1.15, 0.7, 1), sub=2) for i in range(9)]
    it.add(kit.join(back, 'back'), bone, 1.7)
    fan = []
    for i in range(9):
        t = (i - 4) / 4
        h = 0.62 - 0.26 * abs(t) ** 1.4
        a = t * 0.95
        o = (t * 0.17, 0.56, -0.31)
        fan.append(tube([o, add(o, (math.sin(a) * h * 0.55, math.cos(a) * h * 0.55, -0.035)), add(o, (math.sin(a) * h * 1.02 + t * 0.03, math.cos(a) * h, 0.0))], [0.03, 0.022, 0.002], seg=8, samples=5))
    it.add(kit.join(fan, 'fan'), old, 1.6)
    for k in (-1, 1):
        it.add(kit.join([f.bone((k * 0.31, 0.36, -0.24), (k * 0.33, 0.55, -0.2), 0.03), f.bone((k * 0.33, 0.56, -0.24), (k * 0.33, 0.55, 0.2), 0.034), f.bone((k * 0.33, 0.12, 0.23), (k * 0.33, 0.53, 0.2), 0.036)], 'arm'), old, 1.0)
        f.skull(it, (k * 0.33, 0.6, 0.22), 0.072, rot=(0.12, k * 0.1, 0), eyes='#ff6a22', detail=1.1)
    f.skull(it, (0, 1.02, -0.24), 0.085, rot=(0.25, 0, 0), detail=1.1)
    it.add(kit.join([tube([(k * 0.05, 1.07, -0.25), (k * 0.14, 1.12, -0.28), (k * 0.2, 1.2, -0.24), (k * 0.17, 1.29, -0.2)], [0.026, 0.022, 0.014, 0.002], seg=8, samples=5) for k in (-1, 1)], 'horns'), paint('#3a3029', 'bone', wash=1.0), 0.8)
    it.finish()


@recipe('ore_cart_full')
def ore_cart_full():
    it = Piece('ore_cart_full', tris=5000)
    wood, band_ = paint(OLD, 'wood', dirt=0.4), paint('#5c4a40', 'metal', rough=0.55, metal=0.8, wash=1.0)
    W, D = 0.62, 0.44
    side = lambda y: 1 + 0.2 * (y - 0.18) / 0.32
    for s in (-1, 1):
        o = f.boards((0, 0.34, s * D / 2), (W + 0.02, 0.32, 0.03), 4, along='x', across='y', seed=3 + s)
        it.add(o, wood, 0.9)
        o = f.boards((s * W / 2, 0.34, 0), (0.03, 0.32, D), 4, along='z', across='y', seed=7 + s)
        it.add(o, wood, 0.8)
    it.add(box((0, 0.19, 0), (W, 0.04, D), bevel=0.008), wood, 0.5)
    bands = [box((sx * W / 2, 0.34, sz * D / 2), (0.075, 0.35, 0.05), bevel=0.008) for sx in (-1, 1) for sz in (-1, 1)] + [box((sx * W / 2, 0.34, sz * (D / 2 - 0.012)), (0.05, 0.35, 0.075), bevel=0.008) for sx in (-1, 1) for sz in (-1, 1)] + [box((0, 0.34, s * D / 2), (0.05, 0.35, 0.05), bevel=0.006) for s in (-1, 1)] + [box((0, 0.5, s * D / 2), (W + 0.06, 0.035, 0.055), bevel=0.008) for s in (-1, 1)] + [box((s * W / 2, 0.5, 0), (0.055, 0.035, D), bevel=0.008) for s in (-1, 1)]
    o = kit.join(bands, 'bands')
    it.add(o, band_, 1.3)
    for p in it.parts:  # the sides lean out
        kit.deform(p[0], lambda q: (q[0] * side(q[1]), q[1], q[2] * side(q[1])))
    it.add(rivets([(sx * W / 2 * side(y) + sx * -0.01, y, sz * (D / 2 * side(y) + 0.028)) for sx in (-1, 1) for sz in (-1, 1) for y in (0.24, 0.34, 0.44)], 0.012, 2), band_, 0.0)
    it.add(kit.join([box((0, 0.14, s * 0.15), (0.64, 0.05, 0.05), bevel=0.01) for s in (-1, 1)] + [limb((x, 0.09, -0.24), (x, 0.09, 0.24), 0.017, 0.017) for x in (-0.19, 0.19)], 'chassis'), band_, 0.7)
    for x in (-0.19, 0.19):
        for s in (-1, 1):
            w = lathe([(0, -0.024), (0.03, -0.024), (0.03, -0.012), (0.066, -0.012), (0.07, -0.02), (0.098, -0.02), (0.112, -0.026), (0.112, -0.014), (0.092, 0.018), (0.07, 0.018), (0.064, 0.008), (0.032, 0.008), (0.03, 0.022), (0, 0.022)], seg=26, rot=(s * math.pi / 2, 0, 0))
            it.add(kit.transform(w, at=(x, 0.11, s * 0.215)), band_, 0.7)
    rnd = random.Random(6)
    ore, rich, gold = [], [], []
    it.add(ball((0, 0.42, 0), 0.3, sq=(1.05, 0.34, 0.75)), paint('#3b3632', 'stone'), 0.4)
    for i in range(58):
        a, d = i * 2.4, ((i + 0.5) / 58) ** 0.5
        x, z = math.cos(a) * d * 0.33, math.sin(a) * d * 0.22
        b = f.boulder((x, 0.51 + 0.11 * (1 - d * d) + rnd.uniform(-0.01, 0.015), z), rnd.uniform(0.045, 0.075), seed=i, n=11)
        (rich if i % 4 == 0 else gold if i % 9 == 1 else ore).append(b)
    it.add(kit.join(ore, 'ore'), paint('#57504a', 'stone', wash=0.95, edge=0.9), 1.5)
    it.add(kit.join(rich, 'rich'), paint('copper', 'metal', rough=0.4, vary=0.16), 0.9)
    it.add(kit.join(gold, 'gold'), paint('gold', 'metal', rough=0.34), 0.6)
    it.add(kit.join([f.boulder((x, 0.03, z), r, seed=60 + i, n=10) for i, (x, z, r) in enumerate(((0.38, 0.3, 0.05), (-0.3, 0.36, 0.04), (0.22, 0.38, 0.03)))], 'spilt'), paint('#57504a', 'stone'), 0.5)
    f.tilt([p[0] for p in it.parts[:-1]], rot=(0.05, 0.22, 0.03), at=(0, 0.004, 0))
    it.finish()


@recipe('crystal_giant')
def crystal_giant():
    it = Piece('crystal_giant', tris=3200, ghost_share=0.35)
    it.add(kit.join([f.boulder((0, 0.03, 0), 0.34, sq=(1, 0.4, 0.95), seed=3, n=24), f.boulder((0.28, 0.03, 0.2), 0.14, seed=5), f.boulder((-0.3, 0.02, 0.14), 0.12, seed=6), f.boulder((-0.15, 0.03, -0.27), 0.13, seed=8)], 'rock'), paint('#47505a', 'stone', wash=1.0), 0.8)
    big = (((0.02, 0.04, -0.02), (0.1, 1, 0.02), 1.12, 0.15), ((-0.14, 0.03, 0.02), (-0.42, 1, 0.12), 0.74, 0.1), ((0.17, 0.03, 0.03), (0.55, 1, 0.18), 0.6, 0.085), ((0.02, 0.03, 0.16), (0.05, 1, 0.6), 0.42, 0.072), ((-0.04, 0.03, -0.16), (-0.2, 1, -0.45), 0.55, 0.08))
    core = paint('#4fc4ff', 'glow', emit=0.9)
    body = paint('#2f86c8', 'gem', rough=0.14, edge=1.0, vary=0.16, emit=0.22)
    for i, (b, d, L, r) in enumerate(big):
        it.add(crystal(b, d, L * 0.8, r * 0.55, sides=6, tip=0.4, twist=0.2 * i), core if i == 0 else body, 0.6)
        it.ghost(crystal(b, d, L, r, sides=6, tip=0.26, twist=0.2 * i), '#2b7fd0', top='#c4f0ff', alpha=(0.72, 0.5), glow=0.18, flat=True)
    small = [crystal((math.cos(a) * d, 0.04, math.sin(a) * d), (math.cos(a) * 0.8, 1, math.sin(a) * 0.8), h, 0.03 + h * 0.06, sides=6, twist=a) for a, d, h in ((0.5, 0.3, 0.2), (1.3, 0.29, 0.16), (2.4, 0.31, 0.24), (3.5, 0.3, 0.17), (4.3, 0.27, 0.22), (5.5, 0.3, 0.26))]
    it.add(kit.join(small, 'small'), body, 1.0)
    it.finish()


@recipe('angel_statue')
def angel_statue():
    it = Piece('angel_statue', tris=4100, turn=(0, 0, 0.4))
    pale = paint('#9b978a', 'stone', wash=1.0, edge=0.7, dirt=0.35)
    it.add(stone((0, 0.07, 0), (0.62, 0.14, 0.62), seed=1), pale, 0.6)
    it.add(stone((0, 0.18, 0), (0.48, 0.1, 0.48), seed=2), pale, 0.6)
    y0 = 0.23

    def robe(u, v):
        a = u * TAU
        w = kit.curve([(0, 0.19), (0.25, 0.15), (0.6, 0.105), (0.8, 0.098), (1, 0.105)], v)
        fold = 1 + (0.13 * (1 - v) ** 0.8 + 0.02) * math.sin(a * 9 + v * 2.2 + math.sin(a * 2))
        return (math.cos(a) * w * fold * 1.05, y0 + 0.52 * v, math.sin(a) * w * fold * 0.88 + 0.02 * (1 - v))
    it.add(kit.join([sheet(robe, 90, 20, 0.02), limb((0, y0 + 0.05, 0), (0, y0 + 0.45, 0), 0.1, 0.075)], 'robe'), pale, 1.7)
    torso = [limb((0, y0 + 0.46, 0), (0, y0 + 0.62, 0.01), 0.095, 0.105, sq=0.72), limb((0, y0 + 0.64, 0.01), (0, y0 + 0.73, 0.045), 0.04, 0.036), ball((0, y0 + 0.77, 0.075), 0.068, sq=(0.9, 1.1, 1))]
    for k in (-1, 1):  # both hands before the face
        torso += [ball((k * 0.105, y0 + 0.64, 0.01), 0.05), limb((k * 0.115, y0 + 0.63, 0.015), (k * 0.13, y0 + 0.5, 0.12), 0.045, 0.038), limb((k * 0.13, y0 + 0.5, 0.12), (k * 0.045, y0 + 0.7, 0.165), 0.036, 0.022), limb((k * 0.045, y0 + 0.7, 0.16), (k * 0.026, y0 + 0.79, 0.142), 0.024, 0.014, sq=0.6)]
    hair = [ball((0, y0 + 0.8, 0.055), 0.074, sq=(0.98, 0.98, 1))] + [tube([(k * 0.04, y0 + 0.83, 0.04), (k * 0.078, y0 + 0.75, 0.04), (k * 0.07, y0 + 0.62, 0.03), (k * 0.085, y0 + 0.52, 0.05)], [0.026, 0.028, 0.024, 0.008], seg=8) for k in (-1, 1)] + [tube([(k * 0.02, y0 + 0.82, 0.0), (k * 0.03, y0 + 0.7, -0.045), (k * 0.035, y0 + 0.55, -0.075)], [0.035, 0.035, 0.014], seg=8) for k in (-1, 1)]
    it.add(kit.noise_displace(kit.fuse(torso + hair, 0.007, 2), 0.005, 0.03, 4), pale, 1.8)

    def wing(k, s=1.0):
        """Feathers fanned from the shoulder: three rows on an arm."""
        out = [tube([(0, 0, 0), (k * 0.1, 0.13, -0.05), (k * 0.17, 0.12, -0.07), (k * 0.2, 0.02, -0.07)], [0.03, 0.034, 0.03, 0.014], seg=9, samples=4)]
        for row, (n, L, off, z) in enumerate(((10, 0.5, 0.0, -0.075), (9, 0.33, 0.02, -0.055), (8, 0.18, 0.03, -0.038))):
            for i in range(n):
                t = i / (n - 1)
                b = (k * (0.03 + 0.16 * t), 0.06 + 0.08 * math.sin(t * 2.6) - off * 0.4, z)
                a = 0.1 + 0.28 * t
                l = L * (0.72 + 0.36 * t)
                out.append(limb(b, (b[0] + k * math.sin(a) * l, b[1] - math.cos(a) * l, z - 0.01 * t), 0.03, 0.017, sq=0.34, seg=8, rings=4))
        return kit.transform(kit.join(out, 'wing'), scale=s)
    it.add(kit.transform(wing(-1), at=(-0.04, y0 + 0.6, -0.055)), pale, 1.7)
    it.add(f.boulder((0.075, y0 + 0.62, -0.075), 0.045, seed=4), pale, 0.4)  # the stump
    it.add(kit.transform(wing(1), rot=(-0.32, -0.35, -0.12), at=(0.17, 0.52, 0.3)), pale, 1.7)
    f.moss(it, [((-0.22, 0.145, 0.22), 0.07), ((0.2, 0.235, -0.12), 0.06), ((-0.1, 0.235, 0.17), 0.05), ((-0.09, y0 + 0.68, -0.03), 0.035)])
    it.finish()


@recipe('giant_clam')
def giant_clam():
    it = Piece('giant_clam', tris=4400)
    out_, lip = paint('#8f8a7c', 'stone', wash=1.0, vary=0.12), paint('#d8cfc0', 'bone', rough=0.35)

    def valve(u, v, up, inset=0.0):
        a = (u - 0.5) * 2.5
        ridge = math.cos(a * 7.2)
        R = (0.42 + 0.035 * ridge * v) * v ** 0.75 - inset
        dome = 0.17 * math.sin(min(1, v * 1.02) * math.pi * 0.86) * (1 + 0.12 * ridge * v) * (1 - 0.3 * abs(a / 1.25) ** 3) - inset * 0.6
        wave = 0.035 * ridge * v ** 4
        return (math.sin(a) * R * 1.0, (dome if up else -dome) + wave, math.cos(a) * R)
    for up, rot, y in ((False, -0.1, 0.17), (True, -0.72, 0.19)):
        o = sheet(lambda u, v: valve(u, max(0.02, v), up), 72, 26, 0.022)
        kit.transform(o, rot=(rot, 0, 0), at=(0, y, -0.24))
        it.add(o, out_, 1.8)
        rim_ = tube([valve(0.02 + 0.96 * i / 60, 1.0, up) for i in range(61)], 0.014, seg=6, samples=1)
        it.add(kit.transform(rim_, rot=(rot, 0, 0), at=(0, y, -0.24)), lip, 0.9)
    flesh = sheet(lambda u, v: (lambda p: (p[0], p[1] * 0.25 + 0.03 + 0.02 * math.sin(u * 50) * v, p[2]))(valve(u, max(0.02, v), True, 0.05)), 60, 14, 0.03)
    it.add(kit.transform(flesh, rot=(-0.05, 0, 0), at=(0, 0.135, -0.23)), paint('#2f6f78', 'skin', rough=0.25, vary=0.18, emit=0.12), 1.0)
    it.add(ball((0, 0.235, 0.02), 0.082, sub=4), paint('#d8c4b4', 'glow', emit=0.45), 0.8)
    it.add(kit.noise_displace(ball((0, 0.0, 0.0), 0.44, sq=(1, 0.12, 0.92)), 0.03, 0.08, 3), paint('#9a8a68', 'stone', wash=0.6), 0.6)
    weed = []
    for x, z, a in ((-0.33, 0.12, 0.4), (-0.36, 0.05, 1.1), (0.34, -0.12, -0.5)):
        weed.append(sheet(lambda u, v: (x + 0.03 * (u - 0.5) * (1 - v * 0.7) + 0.05 * math.sin(v * 4 + a), 0.02 + 0.3 * v, z + 0.04 * math.sin(v * 5 + a * 2)), 3, 14, 0.006))
    it.add(kit.join(weed, 'weed'), paint('#4c6a2e', 'cloth', wash=0.9), 0.7)
    it.finish()


@recipe('colossus_hand')
def colossus_hand():
    it = Piece('colossus_hand', tris=3600, turn=(0, 0, 0.35))
    rock = paint('#8d8676', 'stone', wash=1.0, dirt=0.3)
    # lying on its back, the wrist to the left, the fingers bent up on the right as if to hold somebody
    parts = [limb((-0.74, 0.13, 0), (-0.45, 0.13, 0), 0.15, 0.15, sq=0.8, hint=(0, 1, 0)), kit.subdiv(box((-0.16, 0.12, -0.01), (0.56, 0.2, 0.6), bevel=0.08), 1)]
    lines = []
    for z, L, bend in ((-0.255, 0.8, (0.5, 1.15, 1.75)), (-0.085, 0.98, (0.3, 0.8, 1.3)), (0.085, 1.0, (0.25, 0.65, 1.05)), (0.245, 0.8, (0.45, 1.0, 1.5))):
        p, r = (0.08, 0.13, z), 0.078
        for l, a in zip((0.3, 0.22, 0.17), bend):
            q = add(p, (math.cos(a) * l * L, math.sin(a) * l * L, z * 0.06))
            parts.append(limb(p, q, r, r * 0.9, seg=14, sq=1.08))
            lines.append((q, r, a))
            p, r = q, r * 0.88
    parts += [limb((-0.34, 0.15, 0.2), (-0.12, 0.22, 0.38), 0.095, 0.078), limb((-0.12, 0.22, 0.38), (0.08, 0.36, 0.36), 0.076, 0.06)]
    hand = kit.fuse(parts, 0.013, 2)
    kit.inflate(hand, (-0.14, 0.25, -0.01), 0.2, -0.05)
    for (x, y, z), r, a in lines[::3] + lines[1::3]:  # the folds of the joints, on the palm's side
        n = (-math.sin(a) * r, math.cos(a) * r)
        kit.crease(hand, (x + n[0], y + n[1], z - 0.06), (x + n[0], y + n[1], z + 0.06), 0.012, 0.014)
    for p0, p1 in (((-0.3, 0.23, -0.2), (0.04, 0.22, 0.02)), ((-0.36, 0.23, 0.12), (-0.02, 0.21, 0.14))):
        kit.crease(hand, p0, p1, 0.018, 0.016)
    kit.noise_displace(hand, 0.006, 0.05, 3)
    kit.deform(hand, lambda p: (p[0], max(0.0, p[1]), p[2]))
    kit.cut(hand, f.boulder((-0.88, 0.16, 0), 0.22, sq=(0.7, 1.2, 1.3), seed=5, n=20))
    kit.cut(hand, f.boulder((0.5, 0.72, -0.27), 0.12, seed=9, n=16))  # a fingertip is gone
    it.add(hand, rock, 2.0)
    it.add(kit.join([f.boulder((x, r * 0.5, z), r, seed=i + 20, n=12) for i, (x, z, r) in enumerate(((-0.8, 0.2, 0.09), (-0.86, -0.12, 0.07), (-0.7, 0.3, 0.05), (0.3, 0.36, 0.05), (0.62, 0.33, 0.06), (0.55, -0.34, 0.07)))], 'rubble'), rock, 0.9)
    f.moss(it, [((-0.16, 0.2, 0.0), 0.08), ((-0.5, 0.25, 0.02), 0.07), ((-0.62, 0.22, -0.09), 0.05)])
    it.finish()


@recipe('ballista')
def ballista():
    it = Piece('ballista', tris=5000, turn=(0, 0, 0.35))
    wood, steel = paint(OLD, 'wood', wash=0.95, dirt=0.3), paint('#6a5a50', 'metal', rough=0.5, wash=1.0)
    it.add(kit.join([box((0, 0.05, s * 0.24), (1.0, 0.09, 0.09), bevel=0.014) for s in (-1, 1)] + [box((x, 0.06, 0), (0.09, 0.09, 0.58), bevel=0.014) for x in (-0.36, 0.36)], 'base'), wood, 0.9)
    it.add(kit.join([limb((x, 0.09, s * 0.22), (x * 0.25, 0.46, s * 0.05), 0.036, 0.032, seg=8) for x in (-0.34, 0.34) for s in (-1, 1)] + [box((0, 0.46, 0), (0.24, 0.07, 0.17), bevel=0.014)], 'stand'), wood, 0.9)
    k0 = len(it.parts)
    it.add(kit.join([box((0, 0.54, s * 0.045), (1.56, 0.085, 0.045), bevel=0.01) for s in (-1, 1)] + [box((-0.04, 0.515, 0), (1.44, 0.04, 0.07))], 'stock'), wood, 1.1)
    # the bow: two arms from twisted skeins, one cracked
    for s in (-1, 1):
        it.add(kit.join([box((0.56, 0.57, s * 0.13), (0.15, 0.24, 0.13), bevel=0.014)], 'frame'), wood, 0.7)
        it.add(kit.join([limb((0.56, 0.46, s * 0.13), (0.56, 0.7, s * 0.13), 0.042, 0.042)] + [ring((0.56, y, s * 0.13), 0.05, 0.012, seg=18, flat=1.4) for y in (0.455, 0.7)], 'skein'), paint('#9a8558', 'cloth', wash=1.0), 0.8)
        it.add(tube([(0.56, 0.57, s * 0.17), (0.5, 0.575, s * 0.28), (0.36, 0.58, s * 0.41), (0.27, 0.58, s * 0.455)], [0.036, 0.032, 0.024, 0.014], seg=9, samples=5), wood, 0.9)
        it.add(kit.join([box((0.56, y, s * 0.13), (0.17, 0.022, 0.15), bevel=0.005) for y in (0.475, 0.665)] + [ring((0.43, 0.578, s * 0.355), 0.03, 0.007, rot=(0.0, 0, math.pi / 2), seg=14, flat=2)], 'plates'), steel, 0.7)
    # its string: rotted through, one end hanging
    it.add(kit.join([tube([(0.27, 0.58, 0.45), (0.0, 0.585, 0.2), (-0.16, 0.59, 0.05), (-0.18, 0.53, 0.09), (-0.17, 0.4, 0.11)], 0.008, seg=6, samples=5), tube([(0.27, 0.58, -0.45), (0.27, 0.42, -0.455), (0.25, 0.28, -0.45), (0.27, 0.2, -0.44)], 0.008, seg=6, samples=5)], 'string'), paint('#a8946a', 'cloth'), 0.6)
    # the bolt, still in the groove
    it.add(limb((-0.28, 0.6, 0), (0.66, 0.6, 0), 0.016, 0.016), paint(OAK, 'wood'), 0.6)
    it.add(blade((0.66, 0.6, 0), (0.86, 0.6, 0), 0.075, 0.03), steel, 0.6)
    it.add(kit.join([plate([(0, 0), (0.18, 0), (0.15, 0.05), (0.02, 0.05)], 0.006, at=(-0.28, 0.612, 0), rot=(r, 0, 0)) for r in (0, 2.1, -2.1)], 'fletch'), paint('#7a2f28', 'cloth'), 0.4)
    # the windlass
    it.add(kit.join([limb((-0.66, 0.6, -0.12), (-0.66, 0.6, 0.12), 0.03, 0.03)] + [limb((-0.66 + math.cos(a) * 0.12, 0.6 + math.sin(a) * 0.12, s * 0.15), (-0.66 - math.cos(a) * 0.12, 0.6 - math.sin(a) * 0.12, s * 0.15), 0.012, 0.012, seg=7) for s in (-1, 1) for a in (0.5, 2.07)], 'winch'), wood, 0.8)
    it.add(chain([(-0.63, 0.625, 0), (-0.3, 0.6, 0.0)], 0.05, 0.034, 0.007), steel, 0.7)
    f.tilt([p[0] for p in it.parts[k0:]], rot=(0, 0, 0.09), pivot=(0, 0.5, 0))
    it.finish()


@recipe('fallen_adventurer')
def fallen_adventurer():
    it = Piece('fallen_adventurer', tris=3800, turn=(0.0, 0, 0.3))
    bone, hide, cloak = paint(BONE, 'bone', wash=1.0), paint('#6a4526', 'leather', wash=1.0), paint('#54302c', 'cloth', wash=1.0, vary=0.12)
    # flat on the back along x, the head at the left, on a cloak spread under it
    it.add(sheet(lambda u, v: (-0.32 + 0.62 * u, 0.012 + 0.01 * math.sin(u * 13 + v * 7) * math.sin(v * 9), (v - 0.5) * (0.36 + 0.34 * u) + 0.03 * math.sin(u * 8)), 30, 20, 0.01), cloak, 0.9)
    f.skull(it, (-0.36, 0.075, 0.02), 0.08, rot=(-1.15, 0, 0.45))
    chest = f.ribcage((0, 0, 0), 0.115, 0.24, n=6)
    kit.transform(chest, rot=(-math.pi / 2, 0, 0))
    kit.transform(chest, rot=(0, math.pi / 2, 0), at=(-0.02, 0.1, 0))
    it.add(chest, bone, 1.3)
    vest = [sheet(lambda u, v: (-0.24 + 0.27 * u, 0.055 + 0.1 * math.sin(v * 1.9) , k * (0.17 - 0.12 * v ** 2 + 0.012 * math.sin(u * 9))), 14, 10, 0.014) for k in (-1, 1)]
    it.add(kit.join(vest, 'vest'), hide, 1.0)
    it.add(kit.join([ball((0.1, 0.06, k * 0.06), 0.055, sq=(0.8, 0.7, 1)) for k in (-1, 1)] + [limb((0.02, 0.05, 0), (0.12, 0.05, 0), 0.022, 0.026)], 'hips'), bone, 0.6)
    it.add(limb((0.06, 0.1, -0.13), (0.06, 0.1, 0.13), 0.018, 0.018, sq=0.5), hide, 0.4)
    limbs = [((-0.22, 0.07, 0.16), (-0.08, 0.05, 0.28)), ((-0.08, 0.05, 0.28), (0.0, 0.13, 0.12)), ((-0.22, 0.07, -0.16), (-0.3, 0.04, -0.3)), ((-0.3, 0.04, -0.3), (-0.42, 0.03, -0.4)), ((0.13, 0.05, 0.07), (0.27, 0.17, 0.12)), ((0.27, 0.17, 0.12), (0.37, 0.05, 0.13)), ((0.13, 0.05, -0.07), (0.27, 0.04, -0.12)), ((0.27, 0.04, -0.12), (0.4, 0.04, -0.13))]
    it.add(kit.join([f.bone(a, b, 0.018) for a, b in limbs], 'limbs'), bone, 1.6)
    for x, z in ((0.39, 0.13), (0.42, -0.14)):  # boots, toes up
        it.add(kit.fuse([limb((x - 0.07, 0.045, z), (x, 0.042, z), 0.036, 0.04), limb((x, 0.045, z), (x + 0.02, 0.125, z), 0.036, 0.028)], 0.008, 1), hide, 0.7)
    # a hand still on the hilt at the chest, the blade down along the leg
    steel = paint('#8a7f76', 'metal', rough=0.45, wash=1.0)
    it.add(kit.join([blade((0.02, 0.15, 0.1), (0.36, 0.03, 0.3), 0.045, 0.014), limb((-0.02, 0.165, 0.05), (0.05, 0.15, 0.145), 0.011, 0.011, seg=7), limb((0.02, 0.155, 0.1), (-0.06, 0.185, 0.055), 0.012, 0.011, seg=7), ball((-0.068, 0.188, 0.05), 0.019)], 'sword'), steel, 0.9)
    # the lamp that went out, and the pack
    it.add(kit.join([box((-0.36, 0.055, 0.34), (0.1, 0.1, 0.13), rot=(0.1, 0.5, 0), bevel=0.03), limb((-0.4, 0.12, 0.29), (-0.31, 0.12, 0.38), 0.03, 0.03)], 'pack'), paint('#77623c', 'cloth', wash=1.0), 0.7)
    it.add(lathe([(0, 0), (0.035, 0), (0.03, 0.012), (0.026, 0.06), (0.036, 0.07), (0.012, 0.09), (0, 0.092)], c=(-0.44, 0.0, -0.26), seg=10), iron(), 0.5)
    it.finish()


@recipe('mounted_stag')
def mounted_stag():
    it = Piece('mounted_stag', tris=4200, turn=(0, 0, 0.45))
    it.VIEW = (0.0, -1.0, 0.2)
    board = plate([(-0.17, 0.2), (0, 0.24), (0.17, 0.2), (0.19, 0.05), (0.13, -0.13), (0, -0.23), (-0.13, -0.13), (-0.19, 0.05)], 0.035, at=(0, 0.66, 0.018), bevel=0.01)
    it.add(board, paint(BLACKWOOD, 'wood', edge=0.8), 0.7)
    fur = paint('#6f4a2c', 'fur', wash=0.95, vary=0.1)
    neck = [limb((0, 0.62, 0.03), (0, 0.76, 0.16), 0.115, 0.075), ball((0, 0.8, 0.2), 0.076, sq=(0.86, 0.95, 1.05)), limb((0, 0.79, 0.23), (0, 0.72, 0.36), 0.056, 0.036), ball((0, 0.715, 0.365), 0.038)]
    head = kit.fuse(neck, 0.008, 2)
    for k in (-1, 1):
        kit.inflate(head, (k * 0.055, 0.81, 0.255), 0.026, -0.014)
    it.add(head, fur, 1.8)
    ruff = [limb((math.cos(a) * r, 0.665 + math.sin(a) * r * 1.1, 0.05 + d), (math.cos(a) * r * 1.12, 0.625 + math.sin(a) * r * 1.12, 0.055 + d * 0.6), 0.024, 0.006, seg=6, rings=3) for d, r in ((0.0, 0.112), (0.035, 0.098)) for a in [i / 16 * TAU + d * 9 for i in range(16)]]
    it.add(kit.join(ruff, 'ruff'), paint('#8a6a48', 'fur', wash=0.9), 1.0)
    for k in (-1, 1):
        ear = limb((k * 0.06, 0.845, 0.17), (k * 0.17, 0.88, 0.15), 0.026, 0.008, bulge=0.012, sq=0.45, hint=(0, 0, 1))
        it.add(ear, fur, 0.7)
        it.add(ball((k * 0.057, 0.812, 0.25), 0.0155), paint('#15100c', 'gem'), 0.3)
    it.add(ball((0, 0.725, 0.392), 0.021, sq=(1.1, 0.8, 0.8)), paint('#1a1310', 'gem'), 0.4)
    horn = []
    for k in (-1, 1):
        main = [(k * 0.035, 0.87, 0.18), (k * 0.1, 0.95, 0.13), (k * 0.24, 1.0, 0.11), (k * 0.35, 1.08, 0.14), (k * 0.38, 1.2, 0.2)]
        horn.append(tube(main, [0.022, 0.02, 0.018, 0.013, 0.003], seg=8, samples=5))
        for p, q, r in (((k * 0.06, 0.905, 0.16), (k * 0.09, 0.97, 0.28), 0.012), ((k * 0.17, 0.98, 0.115), (k * 0.17, 1.12, 0.2), 0.013), ((k * 0.27, 1.02, 0.115), (k * 0.27, 1.17, 0.19), 0.012), ((k * 0.35, 1.08, 0.14), (k * 0.45, 1.13, 0.17), 0.01)):
            m = add(lerp(p, q, 0.5), (0, -0.02, 0.02))
            horn.append(tube([p, m, q], [r * 1.1, r * 0.85, r * 0.15], seg=7, samples=4))
    it.add(kit.join(horn, 'antlers'), paint('#a58a5e', 'bone', wash=1.0), 1.8)
    # a cobweb slung between them
    web = [tube([(-0.2 + 0.4 * t, 1.06 - 0.05 * j - 0.05 * math.sin(t * math.pi), 0.13 + 0.01 * j) for t in [i / 8 for i in range(9)]], 0.0022, seg=4, samples=1) for j in range(3)] + [tube([(x, 1.03, 0.13), (x * 0.4, 0.93, 0.15)], 0.0022, seg=4) for x in (-0.15, -0.06, 0.05, 0.14)]
    it.add(kit.join(web, 'web'), paint('#d8d4c8', 'cloth', wash=0), 0.6)
    it.finish()


@recipe('hanging_lantern')
def hanging_lantern():
    it = Piece('hanging_lantern', tris=3000, ghost_share=0.12)
    it.VIEW = (0.0, -1.0, 0.2)
    m, top = 'swing', 2.35
    it.pivot(m, (0, top, 0))
    dark = iron()
    y = 1.45
    it.add(chain([(0, y + 0.42, 0), (0, top, 0)], 0.07, 0.044, 0.008), dark, 1.6, move=m)
    it.add(ring((0, y + 0.39, 0), 0.034, 0.009, rot=(math.pi / 2, 0, 0), seg=16), dark, 0.4, move=m)
    it.add(lathe([(0, y + 0.36), (0.02, y + 0.355), (0.03, y + 0.33), (0.07, y + 0.3), (0.15, y + 0.255), (0.155, y + 0.24), (0.13, y + 0.236), (0, y + 0.24)], seg=6), dark, 1.0, move=m)
    it.add(lathe([(0, y - 0.05), (0.02, y - 0.045), (0.035, y - 0.02), (0.12, y), (0.13, y + 0.014), (0.115, y + 0.026), (0, y + 0.024)], seg=6), dark, 0.9, move=m)
    posts = []
    for i in range(6):
        a = i / 6 * TAU
        c, s = math.cos(a), math.sin(a)
        posts += [limb((c * 0.115, y + 0.02, s * 0.115), (c * 0.13, y + 0.245, s * 0.13), 0.0085, 0.0085, seg=6, rings=2), spike((c * 0.15, y + 0.25, s * 0.15), (c * 0.6, 1, s * 0.6), 0.055, 0.011, 6)]
        b = (i + 1) / 6 * TAU
        for h, r in ((0.09, 0.119), (0.17, 0.125)):
            posts.append(tube([(c * r, y + h, s * r), (math.cos(b) * r, y + h, math.sin(b) * r)], 0.0045, seg=5))
    it.add(kit.join(posts, 'posts'), dark, 1.6, move=m)
    it.add(lathe([(0, 0), (0.034, 0), (0.03, 0.06), (0.024, 0.075), (0, 0.075)], c=(0, y + 0.022, 0), seg=12), paint('#e8d9b0', 'glow', emit=0.7), 0.5, move=m)
    it.add(lathe([(0, 0.0), (0.02, 0.014), (0.026, 0.036), (0.012, 0.075), (0, 0.1)], c=(0, y + 0.092, 0), seg=10), paint('#ffb347', 'glow', emit=2.4), 0.6, move=m)
    it.finish()


@recipe('door_crypt')
def door_crypt():
    it = Piece('door_crypt', tris=5200, turn=(0, 0, 0.35))
    it.VIEW = (0.0, -1.0, 0.2)
    rock, pale = paint('#5f5a55', 'stone', wash=0.95), paint('#8d877a', 'stone', wash=1.0, edge=0.8)
    depth = 0.24
    for s in (-1, 1):
        y = 0.0
        for i, h in enumerate((0.23, 0.21, 0.22)):
            w = 0.17 if (i + (s > 0)) % 2 else 0.14
            it.add(stone((s * (0.45 + w / 2), y + h / 2, 0), (w, h - 0.008, depth), seed=i + s * 3 + 5), rock, 0.7)
            y += h
    lintel = stone((0, 0.9, 0), (1.24, 0.49, depth), seed=9)
    kit.cut(lintel, kit.transform(lathe([(0, -0.3), (0.55, -0.3), (0.55, 0.3), (0, 0.3)], seg=64, rot=(math.pi / 2, 0, 0)), at=(0, 0.355, 0)))
    it.add(lintel, rock, 1.0)
    for z in (-1, 1):  # a winged skull over the arch, on both sides
        for o, mat, d in trinkets.skull((0, 0, 0), 0.05, bone='#8d877a', jaw=False):
            it.add(kit.transform(o, rot=(0, 0 if z > 0 else math.pi, 0), at=(0, 1.02, z * 0.125)), pale if d > 0.4 else mat, d * 0.7)
        feathers = [limb((k * 0.05, 1.03 - j * 0.022, z * 0.124), (k * (0.3 - j * 0.055), 1.07 - j * 0.045, z * 0.124), 0.016, 0.007, sq=0.6, seg=7, rings=3) for k in (-1, 1) for j in range(4)]
        it.add(kit.join(feathers, 'wings'), pale, 0.8)
    it.add(stone((0, 0.012, 0), (1.0, 0.024, depth), seed=12, rough=0.004), rock, 0.4)
    m = 'leaf'
    it.pivot(m, (-0.45, 0, 0.0))
    slab_ = stone((0, 0.46, 0), (0.88, 0.88, 0.085), seed=14, rough=0.006)
    keep = lathe([(0, -0.3), (0.55, -0.3), (0.55, 0.3), (0, 0.3)], seg=64, rot=(math.pi / 2, 0, 0))
    kit.transform(keep, at=(0, 0.345, 0))
    im = slab_.modifiers.new('keep', 'BOOLEAN')
    im.operation, im.object, im.solver = 'INTERSECT', keep, 'EXACT'
    kit.apply_mod(slab_, im)
    kit.delete(keep)
    it.add(slab_, rock, 1.2, move=m)
    for z in (-1, 1):
        back = 0 if z > 0 else math.pi
        turned = lambda o: kit.transform(o, rot=(0, back, 0))
        # the sleeper: a long calm face under a hood
        face = kit.fuse([ball((0, 0.56, 0.045), 0.12, sq=(0.86, 1.2, 0.5)), limb((0, 0.6, 0.1), (0, 0.52, 0.118), 0.014, 0.022), ball((0, 0.455, 0.075), 0.034, sq=(1.1, 0.8, 0.7))] + [limb((k * 0.022, 0.485, 0.098), (0, 0.488, 0.104), 0.01, 0.011) for k in (-1, 1)] + [limb((k * 0.075, 0.625, 0.082), (k * 0.02, 0.625, 0.1), 0.013, 0.012) for k in (-1, 1)] + [ball((k * 0.045, 0.592, 0.086), 0.021, sq=(1.25, 0.7, 0.7)) for k in (-1, 1)], 0.005, 1)
        for k in (-1, 1):
            kit.crease(face, (k * 0.024, 0.586, 0.105), (k * 0.068, 0.586, 0.098), 0.007, 0.007)
        kit.crease(face, (-0.024, 0.481, 0.112), (0.024, 0.481, 0.112), 0.006, 0.006)
        it.add(turned(face), pale, 1.5, move=m)
        hood = [tube([(k * 0.03, 0.75, 0.055), (k * 0.115, 0.7, 0.06), (k * 0.145, 0.57, 0.06), (k * 0.125, 0.4, 0.055), (k * 0.17, 0.22, 0.05), (k * 0.19, 0.08, 0.05)], [0.022, 0.028, 0.03, 0.03, 0.03, 0.02], seg=8, samples=4) for k in (-1, 1)]
        hood += [tube([(x, 0.4, 0.045), (x * 1.3, 0.24, 0.05), (x * 1.6, 0.07, 0.048)], [0.012, 0.018, 0.014], seg=7) for x in (-0.075, -0.035, 0.0, 0.035, 0.075)]
        hood += [limb((k * 0.09, 0.33, 0.07), (k * 0.01, 0.4, 0.085), 0.024, 0.018, sq=0.7) for k in (-1, 1)]
        it.add(turned(kit.join(hood, 'hood')), pale, 1.1, move=m)
        it.add(kit.join([ball((0.34, 0.45, z * 0.046), 0.028, sq=(1, 1, 0.5)), ring((0.34, 0.4, z * 0.066), 0.045, 0.0095, rot=(math.pi / 2, 0, 0), seg=20)], 'pull'), iron(), 0.6, move=m)
    it.finish()


@recipe('spear_saw')
def spear_saw():
    it = Piece('spear_saw', tris=3000, turn=(0, 0, 0.4))
    rock, black = paint(STONE, 'stone', dirt=0.2), paint('#120f0d', 'cloth', wash=0, edge=0)
    for s in (-1, 1):
        it.add(stone((0, 0.0, s * 0.265), (0.94, 0.05, 0.4), seed=4 + s, rough=0.005), rock, 0.8)
        it.add(kit.join([box((0, 0.024, s * 0.052), (0.9, 0.014, 0.034), bevel=0.003)] + [ball((x, 0.032, s * 0.054), 0.009, sub=2) for x in (-0.4, -0.2, 0, 0.2, 0.4)], 'rail'), iron(), 0.7)
        it.add(box((s * 0.455, 0.024, 0), (0.03, 0.016, 0.14), bevel=0.003), iron(), 0.3)
    it.add(box((0, -0.012, 0), (0.9, 0.02, 0.12)), black, 0.3)
    it.pivot('saw', (0, 0, 0))
    R, n = 0.235, 18
    pts = []
    for i in range(n):  # raked teeth
        for da, r in ((0.0, R * 0.86), (0.62, R), (0.72, R * 0.985)):
            a = (i + da) / n * TAU
            pts.append((math.cos(a) * r, math.sin(a) * r))
    steel = paint('#8b8d94', 'metal', rough=0.36, wash=0.9)
    disc = plate(pts, 0.016)
    for i in range(5):
        a = i / 5 * TAU
        kit.cut(disc, kit.transform(lathe([(0, -0.1), (0.027, -0.1), (0.027, 0.1), (0, 0.1)], rot=(math.pi / 2, 0, 0), seg=16), at=(math.cos(a) * 0.12, math.sin(a) * 0.12, 0)))
    it.add(disc, steel, 1.8, move='saw')
    it.add(lathe([(0, -0.024), (0.05, -0.022), (0.055, 0), (0.05, 0.022), (0, 0.024)], rot=(math.pi / 2, 0, 0), seg=20), iron(), 0.6, move='saw')
    it.add(kit.join([kit.noise_displace(ball((x, 0.026, z), r, sq=(1.4, 0.06, 1)), 0.01, 0.03, i) for i, (x, z, r) in enumerate(((0.2, 0.2, 0.07), (0.32, 0.12, 0.04), (-0.18, -0.17, 0.05)))], 'stain'), paint('#3a1614', 'cloth', wash=0.5, edge=0), 0.4)
    it.finish()


@recipe('tool_gong')
def tool_gong():
    it = Piece('tool_gong', tris=3600, turn=(0, 0, 0.4))
    red = paint('#5a2a22', 'wood', wash=0.9, edge=0.8)
    for s in (-1, 1):
        it.add(kit.join([limb((s * 0.4, 0.05, 0), (s * 0.37, 0.98, 0), 0.036, 0.032, seg=10), box((s * 0.4, 0.035, 0), (0.1, 0.07, 0.5), bevel=0.018), limb((s * 0.4, 0.07, 0.19), (s * 0.39, 0.3, 0.02), 0.02, 0.02, seg=8), limb((s * 0.4, 0.07, -0.19), (s * 0.39, 0.3, -0.02), 0.02, 0.02, seg=8)], 'post'), red, 0.9)
        it.add(kit.join([ring((s * 0.395, 0.32, 0), 0.04, 0.009, seg=18, flat=2), ring((s * 0.372, 0.9, 0), 0.037, 0.009, seg=18, flat=2)], 'bands'), paint('bronze', 'metal'), 0.5)
    beam = tube([(-0.52, 1.05, 0), (-0.42, 1.0, 0), (0, 1.0, 0), (0.42, 1.0, 0), (0.52, 1.05, 0)], [0.018, 0.036, 0.038, 0.036, 0.018], seg=10, samples=5)
    it.add(beam, red, 0.9)
    m = 'swing'
    it.pivot(m, (0, 1.0, 0))
    bronze = paint('#a8742f', 'metal', rough=0.38, wash=1.0, vary=0.1)
    R = 0.31
    o = lathe([(0, 0.045), (0.05, 0.042), (0.07, 0.024), (0.17, 0.018), (0.19, 0.026), (0.21, 0.018), (0.27, 0.012), (0.3, -0.002), (R, -0.035), (0.298, -0.04), (0.285, -0.014), (0.2, 0.0), (0.06, 0.004), (0, 0.022)], seg=56, rot=(math.pi / 2, 0, 0))
    kit.subdiv(o, 1)
    kit.noise_displace(o, 0.006, 0.04, 3)
    it.add(kit.transform(o, at=(0, 0.53, 0)), bronze, 1.6, move=m)
    # twelve dragons' heads would be too many: a ring of studs
    it.add(kit.join([ball((math.cos(a) * 0.24, 0.53 + math.sin(a) * 0.24, 0.017), 0.013, sub=2) for a in [i / 16 * TAU for i in range(16)]], 'studs'), bronze, 0.0, move=m)
    it.add(kit.join([tube([(s * 0.13, 0.975, 0), (s * 0.14, 0.88, 0), (s * 0.15, 0.79, 0)], 0.009, seg=6) for s in (-1, 1)] + [ring((s * 0.13, 1.0, 0), 0.042, 0.009, rot=(0, 0, math.pi / 2), seg=16) for s in (-1, 1)], 'cords'), paint('#8a1f22', 'cloth'), 0.6, move=m)
    # the beater, hung on its post
    it.add(limb((0.47, 0.72, 0.05), (0.45, 0.33, 0.07), 0.012, 0.013, seg=8), red, 0.4)
    it.add(ball((0.448, 0.3, 0.072), 0.05, sq=(1, 0.95, 1)), paint('#c9b78e', 'cloth', wash=1.0), 0.5)
    it.finish()
