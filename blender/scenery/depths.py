"""The Deep Vaults' own traps and tools: ten plates that spring, thirteen things to work (the gong is in samples.py)."""

import math
import random

from families import furnish as f
from families.furnish import BONE, DARK, OAK, OLD, STONE, stone
from families.shapes import chain, crystal, rivets, spike
from lib import kit
from lib.kit import add, ball, box, lathe, limb, plate, ring, sheet, tube
from lib.mats import paint
from lib.piece import Piece
from recipes import recipe

TAU = 2 * math.pi


def iron(**kw):
    return paint('blackiron', 'metal', rough=0.5, **kw)


def rust():
    return paint('#5a4236', 'metal', rough=0.62, metal=0.7, wash=1.0, vary=0.14)


def polar(r, a, y=0.0):
    return (math.cos(a) * r, y, math.sin(a) * r)


def flag(it, mat, size=0.9, seed=1, y=0.0):
    """The flagstone a trap is set in."""
    it.add(stone((0, y, 0), (size, 0.03, size), seed=seed, rough=0.004), mat, 0.6)


def plinth(w, h, d, seed=1, steps=1):
    """A stone foot, a step narrower at a time."""
    return kit.join([stone((0, h * (i + 0.5) / steps, 0), (w - 0.08 * i, h / steps, d - 0.08 * i), seed=seed + i) for i in range(steps)], 'plinth')


# ---------------------------------------------------------------- traps


@recipe('trap_net')
def trap_net():
    it = Piece('trap_net', tris=2600)
    rope = paint('#8a7450', 'cloth', wash=1.0, vary=0.1)
    rnd = random.Random(4)
    # thrown over a hump: it fell on somebody
    up = lambda x, z: 0.02 + 0.13 * math.exp(-((x + 0.05) ** 2 + (z - 0.03) ** 2) / 0.035) + 0.012 * math.sin(x * 17 + z * 9)
    edge = lambda t: 0.43 + 0.03 * math.sin(t * 5)
    cords = []
    for i in range(5):
        k = (i - 2) * 0.165
        w = math.sqrt(max(0.02, 0.44 ** 2 - k * k))
        for turn in (0, 1):
            pts = []
            for j in range(8):
                u = -w + 2 * w * j / 7
                x, z = (u, k + 0.03 * math.sin(u * 7 + i)) if turn else (k + 0.03 * math.sin(u * 6 + i * 2), u)
                pts.append((x, up(x, z), z))
            cords.append(tube(pts, 0.011, seg=5, samples=1))
    cords.append(tube([add(polar(edge(i / 18 * TAU), i / 18 * TAU), (0, 0.022, 0)) for i in range(19)], 0.015, seg=6, samples=1))
    it.add(kit.join(cords, 'net'), rope, 1.3)
    it.add(kit.join([ball(polar(0.44, i / 9 * TAU + 0.2, 0.028), rnd.uniform(0.026, 0.036), sq=(1, 0.85, 1), sub=2) for i in range(9)], 'weights'), iron(), 0.6)
    it.finish()


@recipe('trap_gas')
def trap_gas():
    it = Piece('trap_gas', tris=2600)
    rock = paint(STONE, 'stone', dirt=0.5)
    it.add(kit.join([stone(polar(0.34, i / 8 * TAU, 0.012), (0.2, 0.05, 0.25), rot=(0, -i / 8 * TAU, 0), seed=i, voxel=0.018) for i in range(8)], 'kerb'), rock, 0.9)
    it.add(lathe([(0, -0.02), (0.24, -0.02), (0.25, 0.0), (0, 0.0)], seg=24), paint('#1a2a12', 'stone', wash=1.0), 0.3)
    # a face cast in bronze, puffing its cheeks: the gas comes from the mouth
    bronze = paint('#6f6a3a', 'metal', rough=0.45, wash=1.0, vary=0.12)
    face = kit.fuse([ball((0, 0.01, 0), 0.23, sq=(1, 0.34, 1.05))] + [ball((k * 0.12, 0.05, 0.06), 0.085, sq=(1, 0.7, 1)) for k in (-1, 1)] + [ball((k * 0.085, 0.075, -0.09), 0.055, sq=(1.3, 0.4, 0.5)) for k in (-1, 1)] + [limb((0, 0.08, -0.08), (0, 0.105, 0.02), 0.022, 0.036, seg=8)], 0.008, 2)
    kit.cut(face, lathe([(0, -0.1), (0.055, -0.1), (0.06, 0.2), (0, 0.2)], c=(0, 0, 0.12), seg=18))
    it.add(face, bronze, 1.6)
    it.add(ring((0, 0.075, 0.12), 0.062, 0.014, seg=22), bronze, 0.6)
    glow = paint('#7fd83a', 'glow', emit=0.9)
    it.add(kit.join([lathe([(0, 0.02), (0.055, 0.02), (0.05, 0.03), (0, 0.03)], c=(0, 0, 0.12), seg=16)] + [ball((k * 0.085, 0.088, -0.062), 0.017, sq=(1.3, 0.6, 1), sub=2) for k in (-1, 1)], 'fume'), glow, 0.3)
    it.add(kit.join([tube([polar(0.2, a, 0.03), polar(0.27, a + 0.12, 0.05), polar(0.33, a - 0.05, 0.045), polar(0.4, a + 0.08, 0.04)], [0.016, 0.013, 0.01, 0.002], seg=6) for a in [i / 9 * TAU + 0.2 for i in range(9)]], 'hair'), bronze, 0.8)
    it.finish()


@recipe('trap_alarm')
def trap_alarm():
    it = Piece('trap_alarm', tris=3000)
    wood, brass = paint(OLD, 'wood', wash=1.0), paint('gold', 'metal', rough=0.4, wash=1.0)
    ends = ((-0.4, 0.2), (0.4, -0.14))
    it.add(kit.join([limb((x, -0.02, z), (x * 1.04, 0.3, z), 0.024, 0.018, seg=8) for x, z in ends] + [box((x * 1.03, 0.25, z), (0.09, 0.022, 0.022), rot=(0, 0.5, 0.2), bevel=0.004) for x, z in ends], 'stakes'), wood, 1.0)
    # the wire sags between two stakes, with a row of bells on it
    at = lambda t: (-0.4 + 0.8 * t, 0.25 - 0.1 * math.sin(math.pi * t), 0.2 - 0.34 * t)
    it.add(tube([at(i / 10) for i in range(11)], 0.005, seg=5, samples=2), paint('#c9b48a', 'cloth'), 0.8)
    bells, tongues = [], []
    for i in range(6):
        c = at((i + 0.7) / 6.4)
        r = 0.036 + 0.01 * (i % 3)
        lean = (0.25 * (-1) ** i, 0, 0.2 * math.sin(i * 2))
        b = lathe([(0, 0), (r * 0.35, -0.004), (r * 0.62, -r * 0.5), (r * 0.72, -r * 1.2), (r * 1.1, -r * 1.75), (r * 0.98, -r * 1.75), (r * 0.6, -r * 1.2), (0, -r * 0.5)], seg=14)
        bells.append(kit.transform(kit.join([b, ring((0, 0.008, 0), 0.009, 0.004, rot=(math.pi / 2, 0, 0), seg=10, rseg=5)]), rot=lean, at=add(c, (0, -0.014, 0))))
        tongues.append(ball(add(c, (lean[2] * r * 1.6, -r * 1.85, -lean[0] * r * 1.6)), r * 0.24, sub=2))
    it.add(kit.join(bells, 'bells'), brass, 1.5)
    it.add(kit.join(tongues, 'tongues'), iron(), 0.2)
    # one fell off
    b = lathe([(0, 0), (0.016, -0.004), (0.028, -0.022), (0.032, -0.052), (0.05, -0.078), (0.044, -0.078), (0.027, -0.05), (0, -0.02)], seg=14)
    it.add(kit.transform(b, rot=(1.35, 0.6, 0), at=(0.12, 0.045, 0.25)), brass, 0.5)
    it.add(kit.join([f.boulder((x + dx, 0.012, z + dz), 0.035, seed=i, n=9) for i, (x, z, dx, dz) in enumerate([(*e, dx, dz) for e in ends for dx, dz in ((0.05, 0.02), (-0.03, 0.05), (0.0, -0.05))])], 'chocks'), paint(STONE, 'stone', dirt=0.4), 0.5)
    it.finish()


@recipe('trap_frost')
def trap_frost():
    it = Piece('trap_frost', tris=2600)
    flag(it, paint('#5f6c78', 'stone', wash=0.8), 0.88, 7)
    light, ice = paint('#8fdcff', 'glow', emit=0.8), paint('#a9d8ee', 'gem', rough=0.12, edge=0.9, vary=0.12)
    # a six-armed star
    marks = [ring((0, 0.018, 0), 0.36, 0.007, seg=48, flat=0.6), ring((0, 0.018, 0), 0.1, 0.006, seg=24, flat=0.6)]
    for i in range(6):
        a = i / 6 * TAU + 0.1
        marks.append(tube([polar(0.1, a, 0.018), polar(0.34, a, 0.018)], 0.007, seg=5, samples=2))
        for r, l in ((0.19, 0.07), (0.27, 0.05)):
            for k in (-1, 1):
                marks.append(tube([polar(r, a, 0.018), polar(r + l, a + k * l * 3.2, 0.018)], 0.0055, seg=5, samples=2))
    it.add(kit.join(marks, 'star'), light, 0.7)
    rnd = random.Random(9)
    shards = []
    for i in range(16):
        a = i / 16 * TAU + rnd.uniform(-0.12, 0.12)
        r = rnd.uniform(0.33, 0.42)
        shards.append(crystal(polar(r, a, -0.01), (math.cos(a) * 0.5, 1, math.sin(a) * 0.5), rnd.uniform(0.07, 0.2), rnd.uniform(0.018, 0.034), sides=5))
    it.add(kit.join(shards, 'ice'), ice, 1.2)
    it.add(kit.noise_displace(kit.subdiv(lathe([(0, 0.012), (0.3, 0.014), (0.42, 0.012), (0.45, 0.0), (0, 0.0)], seg=30), 1), 0.006, 0.05, 3), paint('#c9e2ec', 'gem', rough=0.2, wash=0.6), 0.4)
    it.finish()


@recipe('trap_boulder')
def trap_boulder():
    it = Piece('trap_boulder', tris=2800)
    rock, pale = paint(STONE, 'stone', dirt=0.5), paint('#978c7a', 'stone', wash=1.0, dirt=0.3)
    # a worn channel, and the ball come to rest in it
    it.add(kit.join([stone((s * 0.36, 0.03, 0), (0.16, 0.08, 0.92), seed=3 + s, voxel=0.02) for s in (-1, 1)], 'kerbs'), rock, 0.9)
    it.add(stone((0, -0.005, 0), (0.58, 0.02, 0.92), seed=8, rough=0.006), paint(DARK, 'stone'), 0.4)
    b = kit.noise_displace(ball((0, 0.28, -0.08), 0.28, sub=5), 0.02, 0.12, 4)
    kit.noise_displace(b, 0.008, 0.035, 7)
    for i in range(5):
        a = i * 1.4
        kit.crease(b, (math.cos(a) * 0.27, 0.28 + 0.12 * math.sin(i * 3), -0.08 + math.sin(a) * 0.27), (math.cos(a + 0.7) * 0.27, 0.3 - 0.14 * math.sin(i * 2), -0.08 + math.sin(a + 0.7) * 0.27), 0.012, 0.012)
    it.add(b, pale, 1.8)
    it.add(kit.join([f.boulder((x, 0.03, z), r, seed=i, n=9) for i, (x, z, r) in enumerate(((0.2, 0.3, 0.05), (-0.16, 0.36, 0.036), (0.04, 0.26, 0.028), (-0.24, 0.2, 0.03), (0.12, 0.4, 0.024)))], 'chips'), rock, 0.7)
    # what it met before
    f.skull(it, (-0.07, 0.035, 0.29), 0.05, rot=(-0.5, 0.6, 1.2), jaw=False, detail=0.6)
    it.finish()


@recipe('trap_whirl')
def trap_whirl():
    it = Piece('trap_whirl', tris=2200)
    flag(it, paint('#3d3a4c', 'stone', wash=0.8), 0.88, 13)
    light, core = paint('#9a86ff', 'glow', emit=0.9), paint('#e2dcff', 'glow', emit=1.0)
    arms = []
    for i in range(5):
        a = i / 5 * TAU
        pts = [polar(0.05 + 0.32 * k / 9, a + 2.1 * (k / 9) ** 0.8, 0.02) for k in range(10)]
        arms.append(tube(pts, [0.007 + 0.008 * math.sin(math.pi * k / 9) for k in range(10)], seg=6, samples=2, sq=1.0))
    arms.append(ring((0, 0.018, 0), 0.4, 0.008, seg=52, flat=0.6))
    it.add(kit.join(arms, 'whirl'), light, 0.9)
    it.add(ball((0, 0.02, 0), 0.05, sq=(1, 0.45, 1)), core, 0.4)
    # chips of stone that turn in the air over it
    it.pivot('turn', (0, 0, 0))
    it.add(kit.join([f.boulder(polar(0.2 + 0.05 * (i % 3), i / 7 * TAU, 0.12 + 0.05 * (i % 4)), 0.022 + 0.006 * (i % 2), seed=i, n=9) for i in range(7)], 'chips'), paint('#6a6680', 'stone'), 0.8, move='turn')
    it.finish()


@recipe('trap_drain')
def trap_drain():
    it = Piece('trap_drain', tris=2600)
    flag(it, paint('#33262f', 'stone', wash=0.9), 0.88, 17)
    light, lip = paint('#d65cf0', 'glow', emit=0.8), paint('#5b3b52', 'stone', wash=1.0, edge=0.9)
    # a mouth in the stone, round, all teeth
    it.add(lathe([(0.12, 0.0), (0.15, 0.05), (0.21, 0.062), (0.27, 0.035), (0.3, 0.0)], seg=36), lip, 1.2)
    it.add(lathe([(0, 0.012), (0.13, 0.014), (0.13, 0.0), (0, 0.0)], seg=20), paint('#12060f', 'cloth', wash=0, edge=0), 0.0)
    it.add(kit.join([spike(polar(0.165, i / 13 * TAU, 0.045), (-math.cos(i / 13 * TAU), 0.45, -math.sin(i / 13 * TAU)), 0.085, 0.017, seg=6) for i in range(13)], 'teeth'), paint(BONE, 'bone', wash=0.8), 0.9)
    marks = [ring((0, 0.018, 0), 0.4, 0.007, seg=48, flat=0.6)]
    for i in range(8):
        a = i / 8 * TAU + 0.2
        marks.append(tube([polar(0.39, a, 0.018), polar(0.35, a + 0.1, 0.02), polar(0.31, a - 0.03, 0.022), polar(0.27, a + 0.04, 0.045), polar(0.22, a, 0.066)], [0.005, 0.008, 0.007, 0.006, 0.003], seg=5, samples=3))
    it.add(kit.join(marks, 'veins'), light, 0.8)
    it.add(ball((0, 0.012, 0), 0.055, sq=(1, 0.4, 1)), light, 0.2)
    it.finish()


@recipe('trap_lodestone')
def trap_lodestone():
    it = Piece('trap_lodestone', tris=3000)
    it.add(kit.join([box((0, 0.012, 0), (0.86, 0.03, 0.86), bevel=0.01), ring((0, 0.03, 0), 0.3, 0.018, seg=36, flat=0.8)], 'plate'), iron(), 0.8)
    it.add(rivets([(sx * 0.37, 0.03, sz * 0.37) for sx in (-1, 1) for sz in (-1, 1)], 0.026, 3), iron(), 0.4)
    lode = kit.noise_displace(kit.remesh(f.boulder((0, 0.06, 0), 0.19, sq=(1, 0.5, 1), seed=5, n=22), 0.012, 1), 0.012, 0.05, 2)
    it.add(lode, paint('#33363f', 'metal', rough=0.38, wash=0.8, edge=0.9), 1.2)
    # iron filings stand up on it, and what it has caught lies across
    rnd = random.Random(6)
    hair = []
    for i in range(34):
        a, r = rnd.uniform(0, TAU), rnd.uniform(0.05, 0.2)
        d = (math.cos(a) * r * 5, 1, math.sin(a) * r * 5)
        hair.append(spike(polar(r, a, 0.14 - r * 0.42), d, rnd.uniform(0.04, 0.08), 0.007, seg=4))
    it.add(kit.join(hair, 'filings'), paint('#565b66', 'metal', rough=0.35), 0.7)
    steel = paint('steel', 'metal', rough=0.35, wash=1.0)
    it.add(kit.join([kit.transform(plate([(-0.016, 0), (0.016, 0), (0.014, 0.24), (0, 0.29), (-0.014, 0.24)], 0.008, bevel=0.002), rot=(-1.45, 0.7, 0), at=(0.12, 0.13, 0.16)), limb((0.09, 0.13, 0.13), (0.17, 0.125, 0.21), 0.007, 0.007, seg=6, rings=2)], 'dagger'), steel, 0.8)
    it.add(kit.join([kit.transform(ring((0, 0, 0), 0.05, 0.012, seg=18, flat=1.4), rot=(0.9, 0.2, 0.5), at=(-0.17, 0.12, 0.1)), box((-0.12, 0.13, -0.15), (0.13, 0.014, 0.03), rot=(0.3, 0.7, 0.4), bevel=0.003)], 'scraps'), rust(), 0.5)
    it.add(kit.join([ring((0, 0.03, 0), 0.24, 0.006, seg=36)], 'hum'), paint('#6fa0ff', 'glow', emit=0.7), 0.2)
    it.finish()


@recipe('trap_maw')
def trap_maw():
    it = Piece('trap_maw', tris=3000)
    rock, gum, tooth = paint(STONE, 'stone', dirt=0.4), paint('#7a2f34', 'skin', wash=1.0, rough=0.35), paint(BONE, 'bone', wash=0.9)
    # a flagstone split across, its two halves lifting like jaws
    for s, lift in ((-1, 0.55), (1, 0.22)):
        half = stone((0, 0, s * 0.21), (0.84, 0.05, 0.4), seed=5 + s, voxel=0.016)
        teeth = [spike((-0.35 + i * 0.1, 0.015, s * (0.03 + 0.012 * (i % 2))), (0.05 * math.sin(i * 3), 0.55, -s * 0.6), 0.1 + 0.035 * ((i * 5) % 3) / 2, 0.021, seg=6) for i in range(8)]
        gums = tube([(-0.39, 0.0, s * 0.05), (-0.2, 0.012, s * 0.035), (0, 0.004, s * 0.045), (0.2, 0.014, s * 0.035), (0.39, 0.0, s * 0.05)], 0.034, seg=8)
        objs = [half, kit.join(teeth, 'teeth'), gums]
        f.tilt(objs, (s * lift, 0, 0), pivot=(0, 0, s * 0.42))
        it.add(half, rock, 1.1)
        it.add(objs[1], tooth, 1.0)
        it.add(gums, gum, 0.7)
    it.add(box((0, -0.012, 0), (0.8, 0.014, 0.74)), paint('#1a0a0b', 'skin', wash=0.4), 0.3)
    tongue = tube([(0.08, 0.0, -0.2), (0.05, 0.05, -0.08), (0.0, 0.07, 0.06), (0.06, 0.06, 0.2), (0.1, 0.1, 0.27)], [0.05, 0.06, 0.055, 0.04, 0.008], seg=10, sq=0.45, hint=(0, 1, 0))
    it.add(tongue, paint('#a8434a', 'skin', wash=0.9, rough=0.3), 0.9)
    it.add(kit.join([f.boulder((x, 0.015, z), 0.032, seed=i, n=9) for i, (x, z) in enumerate(((0.42, 0.1), (-0.43, -0.05), (0.4, -0.22), (-0.41, 0.3)))], 'chips'), rock, 0.4)
    it.finish()


@recipe('trap_ash')
def trap_ash():
    it = Piece('trap_ash', tris=2600)
    rnd = random.Random(12)
    ash = paint('#77716b', 'stone', wash=0.8, vary=0.1)
    it.add(kit.noise_displace(kit.subdiv(lathe([(0, 0.09), (0.14, 0.085), (0.28, 0.035), (0.4, 0.02), (0.45, 0.012), (0.45, -0.05), (0, -0.05)], seg=30), 2), 0.012, 0.07, 3), ash, 0.9)
    # three clay throats, burnt black at the lip, embers down inside
    clay, burnt = paint('#6d4a3a', 'stone', wash=1.0), paint('#241c18', 'stone', wash=0.8)
    for x, z, h, r, lean in ((0.0, -0.07, 0.24, 0.085, (0.1, 0, -0.08)), (-0.18, 0.12, 0.15, 0.062, (0.25, 0, 0.3)), (0.19, 0.1, 0.17, 0.066, (0.3, 0, -0.28))):
        pipe = lathe([(r * 1.25, 0), (r * 1.05, h * 0.4), (r * 0.9, h * 0.85), (r * 1.1, h), (r * 0.8, h), (r * 0.62, h * 0.8), (r * 0.62, h * 0.3), (0, h * 0.3)], seg=18)
        lip = ring((0, h, 0), r * 0.95, r * 0.17, seg=18, rseg=6)
        ember = lathe([(0, h * 0.72), (r * 0.62, h * 0.7), (r * 0.6, h * 0.6), (0, h * 0.6)], seg=12)
        f.tilt([pipe, lip, ember], lean, at=(x, 0, z))
        it.add(kit.noise_displace(pipe, 0.004, 0.03, 2), clay, 1.1)
        it.add(lip, burnt, 0.6)
        it.add(ember, paint('#ff7a2a', 'glow', emit=0.9), 0.2)
    it.add(kit.join([f.boulder(polar(rnd.uniform(0.25, 0.42), rnd.uniform(0, TAU), 0.025), rnd.uniform(0.014, 0.032), seed=i, n=8) for i in range(12)], 'cinders'), burnt, 0.6)
    it.finish()


# ---------------------------------------------------------------- tools


@recipe('tool_oil_jar')
def tool_oil_jar():
    it = Piece('tool_oil_jar', tris=3000)
    clay = paint('#a5683f', 'stone', wash=1.0, dirt=0.4, vary=0.1)
    # it stands crooked in an iron ring on three legs, asking to be pushed
    lean = (0.07, 0, 0.1)
    jar = lathe([(0, 0.0), (0.1, 0.01), (0.17, 0.12), (0.265, 0.34), (0.28, 0.46), (0.23, 0.6), (0.13, 0.68), (0.115, 0.74), (0.16, 0.79), (0.15, 0.81), (0.1, 0.78), (0.085, 0.72), (0, 0.7)], seg=32)
    kit.noise_displace(jar, 0.005, 0.08, 3)
    handles = kit.join([tube([(k * 0.12, 0.735, 0), (k * 0.23, 0.74, 0), (k * 0.29, 0.66, 0), (k * 0.245, 0.55, 0)], 0.022, seg=8) for k in (-1, 1)], 'handles')
    bandp = kit.join([ring((0, 0.5, 0), 0.272, 0.01, seg=36, flat=1.8), ring((0, 0.3, 0), 0.25, 0.008, seg=36, flat=1.6)], 'bands')
    drips = kit.join([tube([(math.sin(a) * 0.155, 0.8, math.cos(a) * 0.155), (math.sin(a) * 0.145, 0.7, math.cos(a) * 0.145), (math.sin(a) * 0.24, 0.6, math.cos(a) * 0.24), (math.sin(a) * 0.284, 0.6 - l, math.cos(a) * 0.284)], [0.022, 0.016, 0.018, 0.012], seg=7, sq=0.6) for a, l in ((0.2, 0.22), (0.75, 0.1), (-0.5, 0.15))], 'drips')
    oil = lathe([(0, 0.775), (0.1, 0.775), (0.1, 0.76), (0, 0.76)], seg=18)
    f.tilt([jar, handles, bandp, drips, oil], lean, at=(0, 0.06, 0))
    black = paint('#17121c', 'gem', rough=0.1, edge=0.3)
    it.add(jar, clay, 1.5)
    it.add(handles, clay, 0.8)
    it.add(bandp, paint('#3a2418', 'stone'), 0.5)
    it.add(drips, black, 0.7)
    it.add(oil, black, 0.2)
    legs = [ring((0, 0.24, 0), 0.245, 0.014, seg=30)]
    for i in range(3):
        a = i / 3 * TAU + 0.5
        legs.append(tube([polar(0.245, a, 0.25), polar(0.3, a, 0.12), polar(0.32, a, 0.0), polar(0.36, a, 0.01)], 0.015, seg=6))
    it.add(kit.join(legs, 'stand'), iron(), 0.8)
    it.add(kit.noise_displace(kit.subdiv(lathe([(0, 0.008), (0.12, 0.007), (0.15, 0.0), (0, 0.0)], c=(0.1, 0, 0.26), seg=20), 1), 0.012, 0.09, 2), black, 0.3)
    it.finish()


@recipe('tool_mirror')
def tool_mirror():
    it = Piece('tool_mirror', tris=3200)
    it.add(plinth(0.62, 0.14, 0.5, 21, 2), paint(STONE, 'stone', dirt=0.3), 0.8)
    brass = paint('gold', 'metal', rough=0.36, wash=1.0)
    # a fork of brass, the mirror hung between its arms
    arms = [limb((0, 0.13, 0), (0, 0.3, 0), 0.05, 0.035, seg=12)]
    for k in (-1, 1):
        arms.append(tube([(0, 0.27, 0), (k * 0.2, 0.32, 0), (k * 0.36, 0.48, 0), (k * 0.385, 0.68, 0)], [0.032, 0.028, 0.024, 0.02], seg=9))
        arms.append(ball((k * 0.385, 0.7, 0), 0.036, sub=3))
    it.add(kit.join(arms, 'fork'), brass, 1.2)
    it.pivot('glass', (0, 0.7, 0))
    lean = (-0.16, 0, 0)
    disc = lathe([(0, 0.012), (0.27, 0.03), (0.3, 0.03), (0.3, -0.02), (0, -0.03)], rot=(math.pi / 2, 0, 0), seg=40)
    rim = kit.join([ring((0, 0, 0.012), 0.305, 0.026, rot=(math.pi / 2, 0, 0), seg=44)] + [spike((math.cos(a) * 0.32, math.sin(a) * 0.32, 0.01), (math.cos(a), math.sin(a), 0), 0.07 if i % 2 else 0.045, 0.02, seg=6) for i, a in enumerate([j / 16 * TAU + 0.2 for j in range(16)]) if abs(math.sin(a)) > 0.2], 'rim')
    pins = kit.join([limb((k * 0.32, 0, 0), (k * 0.385, 0, 0), 0.014, 0.014, seg=7, rings=2) for k in (-1, 1)], 'pins')
    for o in (disc, rim, pins):
        kit.transform(o, rot=lean, at=(0, 0.7, 0))
    it.add(disc, paint('#cfe0e6', 'metal', rough=0.12, wash=0.3, edge=0.3), 1.0, move='glass')
    it.add(rim, brass, 1.2, move='glass')
    it.add(pins, brass, 0.2, move='glass')
    it.finish()


@recipe('tool_spring')
def tool_spring():
    it = Piece('tool_spring', tris=3400)
    rock = paint('#8b8779', 'stone', dirt=0.4, wash=0.9)
    # water out of a split rock into a shell-shaped basin
    back = kit.fuse([f.boulder((x, y, z), r, sq=(1, 1.15, 0.8), seed=i, n=18) for i, (x, y, z, r) in enumerate(((-0.16, 0.22, -0.26, 0.24), (0.17, 0.26, -0.27, 0.23), (0.0, 0.48, -0.28, 0.18), (-0.3, 0.08, -0.18, 0.16), (0.33, 0.08, -0.16, 0.15)))], 0.016, 1)
    it.add(kit.noise_displace(back, 0.015, 0.06, 2), rock, 1.5)
    basin = lathe([(0, 0.05), (0.2, 0.06), (0.3, 0.17), (0.37, 0.23), (0.39, 0.22), (0.34, 0.1), (0.24, 0.0), (0, 0.0)], c=(0, 0, 0.1), seg=30, sq=0.92)
    kit.deform(basin, lambda p: (p[0] * (1 + 0.035 * math.cos(math.atan2(p[2] - 0.1, p[0]) * 11)), p[1] + 0.018 * math.cos(math.atan2(p[2] - 0.1, p[0]) * 11) * min(1, p[1] * 5), p[2] if p[2] < 0.44 else 0.44 + (p[2] - 0.44) * 0.3))
    it.add(basin, paint('#a9a596', 'stone', wash=1.0), 1.2)
    water = paint('#2f7f96', 'gem', rough=0.06, edge=0.3)
    it.add(kit.noise_displace(kit.subdiv(lathe([(0, 0.185), (0.33, 0.185), (0.3, 0.17), (0, 0.17)], c=(0, 0, 0.1), seg=28, sq=0.92), 1), 0.006, 0.05, 4), water, 0.5)
    it.add(kit.join([tube([(0.0, 0.43, -0.16), (0.01, 0.42, -0.07), (0.015, 0.34, -0.01), (0.015, 0.18, 0.02)], [0.024, 0.032, 0.03, 0.04], seg=9), ring((0.015, 0.19, 0.03), 0.07, 0.007, seg=22, flat=0.6), ring((0.015, 0.188, 0.03), 0.12, 0.005, seg=26, flat=0.6)], 'fall'), paint('#a9d6e0', 'gem', rough=0.08), 0.6)
    f.moss(it, [((-0.24, 0.42, -0.2), 0.09), ((0.3, 0.4, -0.2), 0.07), ((0.04, 0.67, -0.24), 0.08), ((-0.36, 0.2, -0.06), 0.06)], color='#5f8a3a')
    # small white flowers
    spots = [(-0.26, 0.47, -0.16), (-0.19, 0.46, -0.13), (0.3, 0.44, -0.15), (0.08, 0.7, -0.2), (-0.38, 0.24, -0.02)]
    it.add(kit.join([ball(p, 0.018, sq=(1, 0.5, 1), sub=2) for p in spots], 'flowers'), paint('#f2eedd', 'cloth', wash=0.2), 0.3)
    # the cup on its chain
    it.add(kit.transform(lathe([(0, 0), (0.026, 0.002), (0.034, 0.05), (0.028, 0.05), (0, 0.008)], seg=14), rot=(0, 0, 0.35), at=(0.31, 0.235, 0.18)), paint('silver', 'metal', rough=0.35, wash=1.0), 0.6)
    it.add(chain([(0.32, 0.26, 0.17), (0.38, 0.2, 0.06), (0.36, 0.26, -0.04)], 0.03, 0.018, 0.004), iron(), 0.3)
    it.finish()


@recipe('tool_mana_crystal')
def tool_mana_crystal():
    it = Piece('tool_mana_crystal', tris=2600)
    it.add(plinth(0.6, 0.2, 0.6, 31, 2), paint('#56525e', 'stone', wash=0.9), 0.8)
    silver = paint('silver', 'metal', rough=0.35, wash=1.0)
    it.add(kit.join([ring((0, 0.215, 0), 0.19, 0.02, seg=32)] + [tube([polar(0.19, a, 0.21), polar(0.27, a, 0.34), polar(0.22, a, 0.5), polar(0.16, a, 0.54)], [0.02, 0.017, 0.012, 0.002], seg=7) for a in [i / 4 * TAU + 0.78 for i in range(4)]], 'claws'), silver, 1.0)
    # one long stone afloat in the claws, and its splinters
    it.pivot('stone', (0, 0.62, 0))
    gem, hot = paint('#6a78ff', 'gem', rough=0.08, emit=0.55, vary=0.14), paint('#aab6ff', 'glow', emit=0.9)
    it.add(kit.join([crystal((0, 0.6, 0), (0.03, 1, 0), 0.4, 0.13, tip=0.55), crystal((0, 0.62, 0), (-0.03, -1, 0), 0.3, 0.13, tip=0.75)], 'stone'), gem, 1.5, move='stone')
    it.add(kit.join([crystal(polar(0.2, a, y), (0.2, 1, 0.1), 0.1, 0.022, sides=5, tip=0.5) for a, y in ((0.4, 0.62), (2.2, 0.74), (3.9, 0.56), (5.2, 0.8))], 'splinters'), hot, 0.6, move='stone')
    it.add(kit.join([box(polar(0.265, a, 0.12), (0.012, 0.07, 0.05), rot=(0, -a, 0), bevel=0.002) for a in (0, TAU / 4, TAU / 2, TAU * 0.75)], 'signs'), hot, 0.2)
    it.finish()


@recipe('tool_valve')
def tool_valve():
    it = Piece('tool_valve', tris=3400)
    copper, dark = paint('#9a5f3a', 'metal', rough=0.42, wash=1.0, vary=0.1), iron()
    # a fat pipe out of the floor and back, the wheel on its breast
    it.add(tube([(-0.26, 0.0, -0.12), (-0.26, 0.4, -0.12), (-0.18, 0.62, -0.12), (0.0, 0.68, -0.12), (0.18, 0.62, -0.12), (0.26, 0.4, -0.12), (0.26, 0.0, -0.12)], 0.095, seg=16, samples=6), copper, 1.4)
    fl = [lathe([(0.09, -0.025), (0.135, -0.025), (0.135, 0.025), (0.09, 0.025)], c=(x, y, -0.12), seg=20) for x in (-0.26, 0.26) for y in (0.03, 0.34)]
    it.add(kit.join(fl, 'flanges'), dark, 0.8)
    it.add(rivets([(x + math.cos(a) * 0.116, y + 0.025, -0.12 + math.sin(a) * 0.116) for x in (-0.26, 0.26) for y in (0.34,) for a in [i / 6 * TAU for i in range(6)]], 0.013, 2), dark, 0.2)
    it.add(limb((0, 0.66, -0.12), (0, 0.66, 0.12), 0.055, 0.04, seg=14, rings=3), dark, 0.7)
    it.pivot('wheel', (0, 0.66, 0.15))
    red = paint('#8a2419', 'metal', rough=0.5, wash=1.0)
    c = (0, 0.66, 0.15)
    it.add(kit.join([ring(c, 0.2, 0.024, rot=(math.pi / 2, 0, 0), seg=34)] + [limb(c, add(c, (math.cos(a) * 0.195, math.sin(a) * 0.195, 0)), 0.018, 0.015, seg=7, rings=2) for a in [i / 5 * TAU + 0.3 for i in range(5)]] + [ball(c, 0.045, sq=(1, 1, 0.8))], 'wheel'), red, 1.3, move='wheel')
    # the dial, its needle far in the red
    it.add(kit.transform(lathe([(0, 0.0), (0.075, 0.0), (0.085, 0.02), (0.085, 0.045), (0.07, 0.045), (0.066, 0.03), (0, 0.03)], seg=24), rot=(math.pi / 2, 0, 0), at=(0.2, 0.86, -0.12)), paint('gold', 'metal', rough=0.4, wash=1.0), 0.8)
    it.add(kit.transform(lathe([(0, 0.032), (0.064, 0.032), (0.064, 0.03), (0, 0.03)], seg=20), rot=(math.pi / 2, 0, 0), at=(0.2, 0.86, -0.12)), paint('#e2d9bd', 'cloth', wash=0.4), 0.3)
    it.add(box((0.218, 0.872, -0.084), (0.06, 0.008, 0.004), rot=(0, 0, 0.6)), red, 0.0)
    it.add(limb((0.16, 0.64, -0.12), (0.2, 0.8, -0.12), 0.02, 0.018, seg=8, rings=2), copper, 0.3)
    it.add(kit.transform(lathe([(0.05, 0), (0.05, 0.1), (0.085, 0.17), (0.075, 0.17), (0.04, 0.1), (0, 0.08)], seg=16), rot=(0, 0, 1.35), at=(-0.33, 0.44, -0.12)), copper, 0.6)
    it.finish()


@recipe('tool_bookstand')
def tool_bookstand():
    it = Piece('tool_bookstand', tris=3600)
    wood = paint('#3a2a24', 'wood', wash=1.0)
    # a claw-footed stand whose post is a twisted trunk
    it.add(kit.join([tube([(0, 0.12, 0), (math.cos(a) * 0.16, 0.09, math.sin(a) * 0.16), (math.cos(a) * 0.29, 0.02, math.sin(a) * 0.29), (math.cos(a) * 0.34, 0.03, math.sin(a) * 0.34)], [0.05, 0.036, 0.026, 0.008], seg=8) for a in (0.5, 2.1, 3.7, 5.3)] + [tube([(math.cos(t * 7 + p) * 0.03, 0.08 + 0.52 * t, math.sin(t * 7 + p) * 0.03) for t in [i / 8 for i in range(9)]], 0.032, seg=8, samples=3) for p in (0, TAU / 2)], 'stand'), wood, 1.3)
    lean = (0.5, 0, 0)
    top = (0, 0.64, 0)
    board = box((0, 0, 0), (0.6, 0.035, 0.42), bevel=0.01)
    ledge = box((0, 0.03, 0.2), (0.6, 0.05, 0.03), bevel=0.008)
    # the open book: two swelling halves
    page = lambda s: sheet(lambda u, v: (s * (0.008 + 0.25 * u), 0.045 + 0.05 * math.sin(math.pi * min(1, u * 1.15)) ** 0.7 * (1 - 0.35 * u), -0.17 + 0.33 * v), 12, 6, 0.012)
    pages = kit.join([page(-1), page(1), box((-0.13, 0.04, -0.005), (0.24, 0.035, 0.32)), box((0.13, 0.04, -0.005), (0.24, 0.035, 0.32))], 'pages')
    cover = box((0, 0.022, -0.005), (0.56, 0.014, 0.36), bevel=0.004)
    ink = [tube([(x + s * 0.02, 0.0, z), (x + s * 0.17, 0.0, z)], 0.0035, seg=4, samples=1) for s, x in ((-1, -0.03), (1, 0.03)) for z in (0.1, 0.06, 0.02) if not (s == 1 and z > 0.0)]
    # an eye drawn on the right page, and it is looking
    ink += [tube([(0.13 + 0.075 * math.cos(t), 0, 0.02 + k * 0.04 * math.sin(t)) for t in [i / 8 * math.pi for i in range(9)]], 0.005, seg=5, samples=1) for k in (-1, 1)]
    marks = kit.join(ink, 'ink')
    kit.transform(marks, at=(0, 0.097, 0))
    eye = ball((0.13, 0.098, 0.02), 0.024, sq=(1, 0.4, 1), sub=3)
    strap = kit.join([box((s * 0.265, 0.05, z), (0.05, 0.04, 0.06), bevel=0.006) for s in (-1, 1) for z in (-0.16, 0.15)], 'corners')
    objs = [board, ledge, pages, cover, marks, eye, strap]
    f.tilt(objs, lean, at=top)
    it.add(board, wood, 0.8)
    it.add(ledge, wood, 0.4)
    it.add(pages, paint('#d8c79c', 'cloth', wash=0.9), 1.2)
    it.add(cover, paint('#4a1720', 'leather'), 0.5)
    it.add(marks, paint('#8a1f3a', 'glow', emit=0.5), 0.3)
    it.add(eye, paint('#ff5a7a', 'glow', emit=1.0), 0.3)
    it.add(strap, iron(), 0.5)
    # chained to its stand
    it.add(chain([(0.27, 0.66, 0.05), (0.3, 0.42, 0.1), (0.12, 0.3, 0.06), (0.03, 0.36, 0.03)], 0.04, 0.025, 0.005), iron(), 0.5)
    f.candle(it, (-0.265, 0.735, -0.155), 0.07)
    it.finish()


@recipe('tool_grindstone')
def tool_grindstone():
    it = Piece('tool_grindstone', tris=3400)
    wood = paint(OAK, 'wood', wash=1.0, dirt=0.3)
    # a treadle frame, a trough under the wheel
    parts = []
    for z in (-0.13, 0.13):
        for s in (-1, 1):
            parts.append(kit.transform(box((0, 0.27, 0), (0.06, 0.58, 0.05), bevel=0.008), rot=(0, 0, s * 0.26), at=(s * 0.26, 0, z)))
        parts.append(box((0, 0.46, z), (0.46, 0.055, 0.05), bevel=0.008))
    parts += [box((s * 0.29, 0.16, 0), (0.045, 0.045, 0.3), bevel=0.006) for s in (-1, 1)]
    it.add(kit.join(parts, 'frame'), wood, 1.3)
    it.add(kit.join([box((0, 0.24, z), (0.4, 0.11, 0.02), bevel=0.004) for z in (-0.09, 0.09)] + [box((s * 0.2, 0.24, 0), (0.02, 0.11, 0.2), bevel=0.004) for s in (-1, 1)] + [box((0, 0.195, 0), (0.4, 0.02, 0.2))], 'trough'), wood, 0.7)
    it.add(box((0, 0.265, 0), (0.37, 0.01, 0.17)), paint('#2c4a52', 'gem', rough=0.08), 0.2)
    it.pivot('wheel', (0, 0.52, 0))
    whl = lathe([(0, -0.045), (0.24, -0.05), (0.262, -0.035), (0.262, 0.035), (0.24, 0.05), (0, 0.045)], rot=(math.pi / 2, 0, 0), seg=40)
    kit.transform(whl, at=(0, 0.52, 0))
    it.add(kit.noise_displace(whl, 0.005, 0.05, 3), paint('#a39a88', 'stone', wash=0.9, dirt=0.2), 1.3, move='wheel')
    it.add(kit.join([limb((0, 0.52, -0.22), (0, 0.52, 0.2), 0.02, 0.02, seg=9, rings=2), limb((0, 0.52, 0.2), (0.1, 0.52, 0.2), 0.015, 0.015, seg=7, rings=2), limb((0.1, 0.52, 0.19), (0.1, 0.52, 0.3), 0.018, 0.02, seg=8, rings=2)], 'crank'), iron(), 0.6, move='wheel')
    # a sword left leaning on it
    steel = paint('steel', 'metal', rough=0.28, wash=0.7)
    blade_ = plate([(-0.028, 0), (0.028, 0), (0.024, 0.5), (0, 0.6), (-0.024, 0.5)], 0.014, bevel=0.005)
    hilt = kit.join([box((0, 0, 0), (0.17, 0.024, 0.03), bevel=0.006), limb((0, 0, 0), (0, -0.13, 0), 0.015, 0.014, seg=8, rings=2), ball((0, -0.145, 0), 0.024, sub=2)], 'hilt')
    f.tilt([blade_, hilt], (0, 0.4, 2.72), at=(-0.17, 0.66, 0.24))
    it.add(blade_, steel, 0.8)
    it.add(hilt, paint('gold', 'metal', rough=0.45, wash=1.0), 0.5)
    it.finish()


@recipe('tool_beast_pen')
def tool_beast_pen():
    it = Piece('tool_beast_pen', tris=4000)
    wood, metal = paint(OLD, 'wood', wash=1.0, dirt=0.4), rust()
    # a low crate of beams and bars, too small for what is in it
    fr = [box((sx * 0.42, 0.36, sz * 0.4), (0.08, 0.72, 0.08), bevel=0.01) for sx in (-1, 1) for sz in (-1, 1)]
    fr += [box((0, y, sz * 0.4), (0.8, 0.07, 0.07), bevel=0.01) for y in (0.05, 0.69) for sz in (-1, 1)]
    fr += [box((sx * 0.42, y, 0), (0.07, 0.07, 0.76), bevel=0.01) for y in (0.05, 0.69) for sx in (-1, 1)]
    fr.append(f.boards((0, 0.74, 0), (0.92, 0.04, 0.88), 5, seed=4))
    it.add(kit.join(fr, 'frame'), wood, 1.3)
    bars = [limb((sx * 0.42, 0.06, z), (sx * 0.42, 0.68, z), 0.014, 0.014, seg=6, rings=2) for sx in (-1, 1) for z in (-0.24, -0.08, 0.08, 0.24)]
    bars += [limb((x, 0.06, -0.4), (x, 0.68, -0.4), 0.014, 0.014, seg=6, rings=2) for x in (-0.28, -0.14, 0, 0.14, 0.28)]
    it.add(kit.join(bars, 'bars'), metal, 0.8)
    # the front lifts; one of its bars is bent outward
    it.pivot('gate', (0, 0.36, 0.4))
    front = [tube([(x, 0.08, 0.4), (x + b * 0.4, 0.3, 0.4 + abs(b)), (x + b * 0.3, 0.45, 0.4 + abs(b) * 0.8), (x, 0.66, 0.4)], 0.016, seg=7) for x, b in ((-0.29, 0), (-0.15, -0.05), (0.0, 0.09), (0.15, 0.02), (0.29, 0))]
    front += [box((0, y, 0.4), (0.7, 0.03, 0.03), bevel=0.005) for y in (0.1, 0.64)]
    it.add(kit.join(front, 'gate'), metal, 1.0, move='gate')
    # eyes in the dark, straw, a gnawed bone
    it.add(kit.noise_displace(ball((0.05, 0.2, -0.14), 0.24, sq=(1, 0.85, 0.9), sub=4), 0.04, 0.1, 3), paint('#17110f', 'fur', wash=0.4), 0.5)
    it.add(kit.join([ball((0.05 + k * 0.07, 0.3, 0.06), 0.022, sq=(1.2, 0.7, 0.8), sub=2) for k in (-1, 1)], 'eyes'), paint('#ffb52a', 'glow', emit=1.4), 0.4)
    rnd = random.Random(8)
    it.add(kit.join([limb((x, 0.03, z), (x + math.cos(a) * 0.14, 0.045, z + math.sin(a) * 0.14), 0.006, 0.004, seg=4, rings=1) for x, z, a in [(rnd.uniform(-0.35, 0.35), rnd.uniform(-0.3, 0.44), rnd.uniform(0, TAU)) for _ in range(22)]], 'straw'), paint('#a58c4a', 'cloth'), 0.2)
    it.add(f.bone((-0.32, 0.03, 0.42), (-0.12, 0.035, 0.45), 0.02), paint(BONE, 'bone', wash=1.0), 0.4)
    it.finish()


@recipe('tool_offering')
def tool_offering():
    it = Piece('tool_offering', tris=3600)
    rock, gold = paint('#9b9484', 'stone', wash=0.9), paint('gold', 'metal', rough=0.32, wash=0.8)
    it.add(plinth(0.56, 0.12, 0.56, 41, 2), rock, 0.7)
    # two stone hands hold up the bowl
    it.add(stone((0, 0.26, 0), (0.24, 0.3, 0.24), seed=44), rock, 0.7)
    hands = []
    for k in (-1, 1):
        hands.append(limb((k * 0.09, 0.36, 0), (k * 0.17, 0.52, 0), 0.075, 0.07, seg=10, sq=0.8))
        for i in range(4):
            z = -0.09 + i * 0.06
            hands.append(tube([(k * 0.17, 0.5, z), (k * 0.27, 0.56, z * 1.2), (k * 0.315, 0.66, z * 1.3)], [0.034, 0.029, 0.02], seg=7))
        hands.append(tube([(k * 0.12, 0.46, 0.07), (k * 0.14, 0.53, 0.17), (k * 0.15, 0.6, 0.22)], [0.036, 0.03, 0.022], seg=7))
    it.add(kit.join(hands, 'hands'), rock, 1.5)
    it.add(lathe([(0, 0.52), (0.12, 0.53), (0.24, 0.6), (0.29, 0.67), (0.275, 0.675), (0.22, 0.625), (0, 0.59)], seg=32), paint('#6d5a34', 'metal', rough=0.4, wash=1.0), 1.0)
    rnd = random.Random(3)
    coins = []
    for i in range(26):
        a, r = rnd.uniform(0, TAU), 0.2 * math.sqrt(rnd.random())
        coins.append(kit.transform(lathe([(0, 0.004), (0.027, 0.004), (0.027, -0.004), (0, -0.004)], seg=10), rot=(rnd.uniform(-0.4, 0.4), 0, rnd.uniform(-0.4, 0.4)), at=(math.cos(a) * r, 0.625 + 0.035 * (1 - r / 0.2) + 0.012 * (i % 3), math.sin(a) * r)))
    it.add(kit.join(coins, 'coins'), gold, 0.9)
    it.add(kit.join([kit.transform(lathe([(0, 0.004), (0.027, 0.004), (0.027, -0.004), (0, -0.004)], seg=10), at=p) for p in ((0.2, 0.126, 0.17), (-0.16, 0.126, 0.2), (0.24, 0.066, 0.24))], 'spilled'), gold, 0.2)
    f.candle(it, (-0.2, 0.12, -0.17), 0.13, 0.024)
    f.candle(it, (0.2, 0.12, -0.18), 0.08, 0.022)
    it.finish()


@recipe('tool_ballista')
def tool_ballista():
    it = Piece('tool_ballista', tris=4000)
    wood, dark = paint(OAK, 'wood', wash=1.0, dirt=0.3), iron()
    # three stout legs, the stock on a swivel, bow drawn
    it.add(kit.join([limb((0, 0.4, 0), (math.sin(a) * 0.34, 0.02, math.cos(a) * 0.34), 0.05, 0.04, seg=8) for a in (0.7, -0.7, math.pi)] + [limb((0, 0.3, 0), (0, 0.5, 0), 0.07, 0.07, seg=12)], 'legs'), wood, 1.1)
    it.add(kit.join([ring((0, 0.42, 0), 0.08, 0.018, seg=22, flat=1.4)] + [ball((math.sin(a) * 0.34, 0.03, math.cos(a) * 0.34), 0.045, sq=(1, 0.8, 1), sub=2) for a in (0.7, -0.7, math.pi)], 'irons'), dark, 0.6)
    up = -0.07
    stock = kit.join([box((0, 0, 0), (0.13, 0.09, 0.88), bevel=0.012), box((0, 0.05, 0.02), (0.05, 0.03, 0.8), bevel=0.005)], 'stock')
    cheeks = kit.join([box((s * 0.12, 0.03, 0.28), (0.1, 0.16, 0.14), bevel=0.01) for s in (-1, 1)], 'cheeks')
    bow = kit.join([tube([(s * 0.12, 0.03, 0.3), (s * 0.27, 0.035, 0.27), (s * 0.39, 0.04, 0.17), (s * 0.45, 0.04, 0.06)], [0.036, 0.03, 0.022, 0.014], seg=8, sq=0.6) for s in (-1, 1)], 'bow')
    skein = kit.join([lathe([(0, -0.1), (0.035, -0.1), (0.03, 0), (0.035, 0.1), (0, 0.1)], c=(s * 0.12, 0.03, 0.29), seg=12) for s in (-1, 1)], 'skeins')
    cord = tube([(-0.45, 0.04, 0.06), (0, 0.075, -0.24), (0.45, 0.04, 0.06)], 0.008, seg=5, samples=1)
    bolt = limb((0, 0.09, -0.24), (0, 0.09, 0.38), 0.018, 0.016, seg=8, rings=2)
    head = kit.aim(kit.join([lathe([(0, 0.13), (0.036, 0.0), (0.014, -0.02), (0, -0.02)], seg=4)], 'head'), (0, 0, 1), at=(0, 0.09, 0.37))
    vanes = kit.join([box((0, 0.115, -0.18), (0.004, 0.05, 0.1)), box((0.024, 0.09, -0.18), (0.05, 0.004, 0.1)), box((-0.024, 0.09, -0.18), (0.05, 0.004, 0.1))], 'vanes')
    winch = kit.join([limb((-0.13, 0.02, -0.38), (0.13, 0.02, -0.38), 0.03, 0.03, seg=10, rings=2)] + [limb((s * 0.13, 0.02 - k * 0.1, -0.38 - j * 0.1), (s * 0.13, 0.02 + k * 0.1, -0.38 + j * 0.1), 0.012, 0.012, seg=6, rings=2) for s in (-1, 1) for k, j in ((1, 0), (0, 1))], 'winch')
    objs = [stock, cheeks, bow, skein, cord, bolt, head, vanes, winch]
    f.tilt(objs, (up, 0, 0), at=(0, 0.56, 0))
    it.pivot('bolt', (0, 0.6, 0))
    steel = paint('steel', 'metal', rough=0.35, wash=1.0)
    for o, m, d in ((stock, wood, 1.0), (cheeks, wood, 0.7), (bow, paint('#4a3324', 'wood', wash=1.0), 1.0), (skein, paint('#c0a777', 'cloth', wash=1.0), 0.6), (cord, paint('#c0a777', 'cloth', wash=1.0), 0.6), (winch, dark, 0.7)):
        it.add(o, m, d)
    it.add(bolt, paint(OLD, 'wood'), 0.6, move='bolt')
    it.add(head, steel, 0.7, move='bolt')
    it.add(vanes, paint('#8a2a22', 'cloth'), 0.3, move='bolt')
    it.finish()


@recipe('tool_coffin')
def tool_coffin():
    it = Piece('tool_coffin', tris=3400)
    wood, dark = paint('#59422f', 'wood', wash=1.0, dirt=0.4), iron()
    # it stands on end, leaning back on a stone, chained shut
    out = [(-0.17, 0.0), (0.17, 0.0), (0.27, 0.66), (0.16, 0.96), (-0.16, 0.96), (-0.27, 0.66)]
    inn = [(-0.13, 0.05), (0.13, 0.05), (0.225, 0.655), (0.135, 0.915), (-0.135, 0.915), (-0.225, 0.655)]
    lean = (-0.12, 0, 0.0)
    case = plate(out, 0.26, bevel=0.01)
    kit.cut(case, plate(inn, 0.24, at=(0, 0, 0.05)))
    dead = box((0, 0.48, -0.09), (0.3, 0.8, 0.02))
    it.pivot('lid', (-0.24, 0.5, 0.04))
    lid = kit.join([plate(out, 0.035, at=(0, 0, 0.152), bevel=0.008), plate([(x * 0.72, 0.13 + y * 0.74) for x, y in out], 0.02, at=(0, 0, 0.176), bevel=0.006)], 'lid')
    # an iron cross, bent by a blow from inside
    cross = kit.join([tube([(0, 0.3, 0.19), (0.004, 0.5, 0.215), (0, 0.8, 0.19)], 0.016, seg=6), tube([(-0.12, 0.66, 0.19), (0, 0.655, 0.212), (0.12, 0.67, 0.19)], 0.016, seg=6)], 'cross')
    nails = rivets([(x * 0.88, 0.04 + y * 0.92, 0.174) for x, y in out], 0.014, 2)
    links = kit.join([chain([(-0.25, 0.42, 0.1), (-0.12, 0.38, 0.2), (0.1, 0.34, 0.2), (0.22, 0.36, 0.1)], 0.055, 0.034, 0.008), chain([(-0.26, 0.6, -0.05), (-0.25, 0.42, 0.1)], 0.055, 0.034, 0.008)], 'chain')
    lock = kit.join([box((0.02, 0.29, 0.21), (0.085, 0.08, 0.035), bevel=0.008), ring((0.02, 0.335, 0.21), 0.026, 0.008, rot=(math.pi / 2, 0, 0), seg=14)], 'lock')
    # finger bones through a split in the lid
    split = plate([(0.05, 0.5), (0.1, 0.52), (0.14, 0.74), (0.11, 0.8), (0.07, 0.7)], 0.012, at=(0, 0, 0.187))
    fing = kit.join([tube([(0.09 + i * 0.016, 0.6 + i * 0.035, 0.18), (0.08 + i * 0.016, 0.605 + i * 0.035, 0.225), (0.06 + i * 0.016, 0.59 + i * 0.035, 0.235)], [0.011, 0.01, 0.005], seg=6) for i in range(4)], 'fingers')
    f.tilt([case, dead, lid, cross, nails, links, lock, split, fing], lean, at=(0, 0.035, 0.0))
    black = paint('#0c0a09', 'cloth', wash=0, edge=0)
    it.add(case, wood, 1.1)
    it.add(dead, black, 0.1)
    it.add(lid, wood, 1.2, move='lid')
    for o, m, d in ((cross, dark, 0.6), (nails, dark, 0.2), (links, dark, 0.8), (lock, rust(), 0.5), (split, black, 0.3), (fing, paint(BONE, 'bone', wash=1.0), 0.6)):
        it.add(o, m, d, move='lid')
    rock = paint(STONE, 'stone', dirt=0.4)
    it.add(kit.join([stone((0, 0.03, 0.02), (0.62, 0.06, 0.56), seed=51), stone((0.02, 0.24, -0.3), (0.5, 0.48, 0.2), rot=(-0.06, 0.1, 0.03), seed=53)], 'stones'), rock, 0.8)
    it.add(kit.join([f.boulder((x, 0.06, z), 0.05, seed=i, n=10) for i, (x, z) in enumerate(((0.33, 0.2), (-0.34, 0.16), (0.27, 0.33)))], 'earth'), paint('#4a3a2a', 'stone'), 0.4)
    it.finish()


@recipe('tool_bell_rope')
def tool_bell_rope():
    it = Piece('tool_bell_rope', tris=3400)
    wood, bronze = paint(OLD, 'wood', wash=1.0, dirt=0.3), paint('#8a6a34', 'metal', rough=0.4, wash=1.0, vary=0.1)
    # a gallows of beams with the bell under it, the rope to the side
    it.add(kit.join([box((-0.36, 0.56, 0), (0.09, 1.12, 0.09), bevel=0.01), box((0.0, 1.1, 0), (0.86, 0.08, 0.09), bevel=0.01), limb((-0.34, 0.8, 0), (-0.1, 1.07, 0), 0.03, 0.03, seg=6, rings=2), box((-0.36, 0.04, 0), (0.12, 0.08, 0.62), bevel=0.01), box((-0.2, 0.035, 0), (0.42, 0.07, 0.1), bevel=0.01)] + [limb((-0.36, 0.42, 0), (-0.36, 0.07, s * 0.27), 0.028, 0.028, seg=6, rings=2) for s in (-1, 1)], 'gallows'), wood, 1.3)
    it.add(kit.join([box((0.06, 1.1, 0), (0.05, 0.1, 0.11), bevel=0.004), box((-0.36, 1.05, 0), (0.105, 0.05, 0.105), bevel=0.004)], 'irons'), iron(), 0.5)
    it.pivot('bell', (0.06, 1.05, 0))
    r = 0.2
    bell = lathe([(0, 0), (r * 0.42, -0.01), (r * 0.58, -0.07), (r * 0.66, -0.2), (r * 0.82, -0.29), (r * 1.1, -0.36), (r * 1.08, -0.38), (r * 0.92, -0.36), (r * 0.6, -0.25), (0, -0.08)], c=(0.06, 1.0, 0), seg=34)
    trim = kit.join([ring((0.06, 1.0 - y, 0), rr, 0.008, seg=34) for y, rr in ((0.09, r * 0.6), (0.27, r * 0.78), (0.33, r * 0.98))] + [ring((0.06, 1.025, 0), 0.03, 0.012, rot=(math.pi / 2, 0, 0), seg=14)], 'trim')
    it.add(bell, bronze, 1.4, move='bell')
    it.add(trim, bronze, 0.5, move='bell')
    it.add(kit.join([limb((0.06, 0.92, 0), (0.06, 0.62, 0), 0.01, 0.012, seg=6, rings=2), ball((0.06, 0.6, 0), 0.04, sub=3)], 'clapper'), iron(), 0.5, move='bell')
    rope = paint('#a58b5c', 'cloth', wash=1.0)
    it.add(kit.join([tube([(0.06, 0.57, 0), (0.06, 0.4, 0.01), (0.08, 0.2, 0.02)], 0.014, seg=7, samples=4), ball((0.078, 0.24, 0.02), 0.034, sq=(1, 1.2, 1), sub=2), lathe([(0.012, 0), (0.03, -0.1), (0, -0.09)], c=(0.08, 0.21, 0.02), seg=10)], 'rope'), rope, 0.9, move='bell')
    it.add(stone((0.1, 0.02, 0.02), (0.36, 0.04, 0.36), seed=61), paint(STONE, 'stone', dirt=0.4), 0.4)
    it.finish()


@recipe('tool_ladder')
def tool_ladder():
    it = Piece('tool_ladder', tris=3200)
    wood, rope = paint(OLD, 'wood', wash=1.0, dirt=0.4), paint('#a08656', 'cloth', wash=1.0)
    # a trapdoor kerb round a black hole, and the ladder out of it over a tripod of poles
    it.add(kit.join([stone((s * 0.36, 0.05, 0), (0.16, 0.11, 0.84), seed=71 + s, voxel=0.02) for s in (-1, 1)] + [stone((0, 0.05, s * 0.36), (0.58, 0.1, 0.15), seed=75 + s, voxel=0.02) for s in (-1, 1)], 'kerb'), paint(STONE, 'stone', dirt=0.5), 1.0)
    it.add(box((0, 0.02, 0), (0.6, 0.03, 0.6)), paint('#070605', 'cloth', wash=0, edge=0), 0.6)
    top = (0.0, 1.08, -0.06)
    poles = [limb(p, add(top, d), 0.032, 0.026, seg=8, rings=4) for p, d in (((-0.4, 0.05, -0.36), (0.07, 0.06, 0.03)), ((0.4, 0.05, -0.36), (-0.07, 0.07, 0.02)), ((0.02, 0.05, 0.42), (0.0, 0.05, -0.08)))]
    it.add(kit.join(poles, 'poles'), wood, 1.0)
    it.add(kit.join([ring(add(top, (0, dy, 0)), 0.055, 0.014, rot=(0.2 * k, 0, 0.3 * k), seg=14) for dy, k in ((-0.02, 1), (0.01, -1), (0.035, 0.4))], 'lashing'), rope, 0.6)
    it.pivot('ladder', top)
    side = lambda s: tube([add(top, (s * 0.02, -0.02, 0.0)), (s * 0.11, 0.86, -0.05), (s * 0.13, 0.55, -0.03 + s * 0.015), (s * 0.13, 0.25, -0.04), (s * 0.13, 0.03, -0.04)], 0.013, seg=6, samples=5)
    it.add(kit.join([side(-1), side(1)] + [ring((s * 0.13, y, -0.04), 0.02, 0.008, rot=(0, 0, 0), seg=9, rseg=5) for s in (-1, 1) for y in (0.2, 0.36, 0.52, 0.68, 0.84)], 'ropes'), rope, 1.0, move='ladder')
    it.add(kit.join([limb((-0.17, y + dy, -0.04), (0.17, y - dy, -0.035), 0.017, 0.016, seg=7, rings=2) for y, dy in ((0.2, 0.0), (0.36, 0.012), (0.52, -0.01), (0.68, 0.03), (0.84, 0.0))], 'rungs'), wood, 0.9, move='ladder')
    it.finish()
