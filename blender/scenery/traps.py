"""The new looks of the pit, the spears and the fire glyph."""

import math
import random

from families import furnish as f
from families.furnish import BONE, DARK, OLD, STONE, stone
from families.shapes import blade, rivets
from lib import kit
from lib.kit import add, ball, box, lathe, limb, ring, tube
from lib.mats import paint
from lib.piece import Piece
from recipes import recipe

TAU = 2 * math.pi


def iron(**kw):
    return paint('blackiron', 'metal', rough=0.5, **kw)


def rust():
    return paint('#5a4236', 'metal', rough=0.62, metal=0.7, wash=1.0, vary=0.14)


def shaft(it, mat, deep=0.6, inside=0.76, rim=0.94, courses=3, seed=1):
    """A square stone shaft going down from the floor: kerb stones round it, coursed walls inside."""
    walls = []
    t = 0.05
    for side in range(4):
        a = side * TAU / 4
        for row in range(courses):
            h = deep / courses
            n = 2 + (row + side) % 2
            for i in range(n):
                w = inside / n
                b = stone((-inside / 2 + w * (i + 0.5), -h * (row + 0.5), -(inside + t) / 2 + 0.006), (w - 0.008, h - 0.008, t), seed=seed + side * 20 + row * 5 + i, voxel=0.02)
                walls.append(kit.transform(b, rot=(0, a, 0)))
        for i in range(3):
            w = rim / 3
            k = (rim - inside) / 2 + 0.02
            walls.append(kit.transform(stone((-rim / 2 + w * (i + 0.5) - (0.02 if i == 1 else 0), -0.008, -(rim - k) / 2), (w - 0.01, 0.05, k), seed=seed + 90 + side * 4 + i, voxel=0.018), rot=(0, a, 0)))
    it.add(kit.join(walls, 'walls'), mat, 1.0)


@recipe('pit_spiked')
def pit_spiked():
    it = Piece('pit_spiked', tris=3200)
    shaft(it, paint(STONE, 'stone', dirt=0.5), seed=3)
    it.add(box((0, -0.61, 0), (0.8, 0.03, 0.8)), paint('#2a2420', 'stone'), 0.3)
    rnd = random.Random(2)
    wood, tips = [], []
    for i in range(9):
        x, z = (i % 3 - 1) * 0.23 + rnd.uniform(-0.03, 0.03), (i // 3 - 1) * 0.23 + rnd.uniform(-0.03, 0.03)
        lean = (rnd.uniform(-0.06, 0.06), rnd.uniform(-0.06, 0.06))
        top = rnd.uniform(-0.2, -0.1) if i != 4 else -0.38
        wood.append(limb((x, -0.6, z), (x + lean[0] * 0.6, top - 0.1, z + lean[1] * 0.6), 0.026, 0.02, seg=8, rings=3))
        if i != 4:  # (one is broken off)
            tips.append(limb((x + lean[0] * 0.55, top - 0.13, z + lean[1] * 0.55), (x + lean[0], top, z + lean[1]), 0.026, 0.002, seg=8, rings=3))
    it.add(kit.join(wood, 'stakes'), paint(OLD, 'wood', wash=1.0), 0.9)
    it.add(kit.join(tips, 'tips'), rust(), 0.9)
    it.add(f.ribcage((0.04, -0.52, 0.03), 0.1, 0.2, n=5, lean=(-1.1, 0.5, 0.2)), paint(BONE, 'bone', wash=1.0), 0.9)
    f.skull(it, (0.05, -0.42, -0.13), 0.07, rot=(-0.6, 0.4, 0.3), detail=0.8)
    it.finish()


@recipe('pit_water')
def pit_water():
    it = Piece('pit_water', tris=2400)
    wet = paint('#5b665c', 'stone', dirt=0.6, wash=1.0)
    shaft(it, wet, deep=0.45, seed=11)
    water = kit.noise_displace(kit.subdiv(box((0, -0.25, 0), (0.79, 0.02, 0.79)), 4), 0.008, 0.09, 2)
    it.add(water, paint('#0f2a2c', 'gem', rough=0.08, edge=0.2), 0.8)
    # the slab that tipped, one corner still out
    it.add(stone((-0.06, -0.27, 0.04), (0.54, 0.06, 0.58), rot=(0.36, 0.25, 0.4), seed=5), paint(STONE, 'stone', dirt=0.5), 0.9)
    it.add(kit.join([ring((0.17, -0.238, -0.17), r, 0.004, seg=26, flat=0.5) for r in (0.05, 0.1)], 'rings'), paint('#5d8a88', 'gem', rough=0.1), 0.0)
    f.moss(it, [((0.4, 0.02, 0.3), 0.06), ((-0.41, 0.02, -0.2), 0.07), ((-0.3, 0.02, 0.42), 0.05)], color='#4a6a38')
    it.finish()


@recipe('pit_grave')
def pit_grave():
    it = Piece('pit_grave', tris=3000)
    earth, dark = paint('#4a3a2a', 'stone', wash=1.0, vary=0.12), paint('#2c221a', 'stone', wash=0.8)
    rnd = random.Random(5)
    # ragged walls of earth, a lip of clods
    walls = []
    for i in range(16):
        a = i / 16 * TAU
        r = 0.42 + 0.03 * math.sin(i * 2.3)
        walls.append(f.boulder((math.cos(a) * r, -0.1, math.sin(a) * r), 0.13, sq=(0.9, 1.0, 0.9), seed=i, n=14))
        walls.append(f.boulder((math.cos(a + 0.2) * r * 0.98, -0.34, math.sin(a + 0.2) * r * 0.98), 0.15, sq=(0.9, 1.1, 0.9), seed=i + 40, n=14))
    o = kit.join(walls, 'earth')
    kit.deform(o, lambda p: (p[0], min(p[1], 0.03 + 0.4 * max(0, p[1]) * 0.3), p[2]))
    it.add(kit.noise_displace(kit.remesh(o, 0.018, 1), 0.02, 0.06, 3), earth, 1.2)
    it.add(kit.noise_displace(kit.subdiv(box((0, -0.47, 0), (0.86, 0.04, 0.86)), 4), 0.02, 0.1, 2), dark, 0.4)
    # the coffin under it, its lid stove in
    wood = paint('#5a4030', 'wood', wash=1.0)
    lid = kit.plate([(-0.13, -0.36), (0.13, -0.36), (0.17, 0.12), (0.1, 0.34), (-0.1, 0.34), (-0.17, 0.12)], 0.09, bevel=0.01)
    kit.transform(lid, rot=(-math.pi / 2 + 0.12, 0, 0))
    kit.transform(lid, rot=(0, 0.55, 0), at=(0, -0.36, 0))
    kit.cut(lid, box((0.05, -0.32, 0.06), (0.15, 0.3, 0.17), rot=(0, 0.3, 0)))
    it.add(lid, wood, 1.0)
    f.skull(it, (0.05, -0.36, 0.06), 0.06, rot=(-1.1, 0.5, 0), jaw=False, detail=0.7)
    it.add(kit.join([box((0.0, -0.3, -0.02), (0.2, 0.012, 0.04), rot=(0.1, 0.9, 0.3), bevel=0.003), box((0.1, -0.28, 0.12), (0.14, 0.012, 0.035), rot=(0.5, 0.2, -0.4), bevel=0.003)], 'splinters'), wood, 0.4)
    it.add(kit.join([f.boulder((rnd.uniform(-0.42, 0.42), 0.02, s * rnd.uniform(0.38, 0.45)), rnd.uniform(0.02, 0.045), seed=70 + i, n=9) for i, s in enumerate((1, -1, 1, 1, -1, -1, 1))], 'clods'), earth, 0.5)
    # a root across the edge
    it.add(tube([(-0.46, 0.02, -0.12), (-0.34, 0.03, -0.08), (-0.26, -0.06, -0.05), (-0.24, -0.2, -0.02), (-0.2, -0.27, 0.02)], [0.02, 0.018, 0.014, 0.01, 0.003], seg=7), paint('#5b4630', 'wood', wash=1.0), 0.6)
    it.finish()


@recipe('pit_plank')
def pit_plank():
    it = Piece('pit_plank', tris=2800)
    rock, wood = paint('#4d463f', 'stone', dirt=0.4), paint('#6a563e', 'wood', wash=1.0, dirt=0.3)
    # a rough shaft, timbered at the top
    walls = [kit.transform(stone((0, -0.32, -0.42), (0.86, 0.62, 0.08), seed=s, rough=0.03, voxel=0.024), rot=(0, s * TAU / 4, 0)) for s in range(4)]
    it.add(kit.join(walls, 'shaft'), rock, 0.9)
    it.add(box((0, -0.62, 0), (0.8, 0.02, 0.8)), paint('#0c0a09', 'cloth', wash=0, edge=0), 0.2)
    it.add(kit.join([box((s * 0.425, 0.0, 0), (0.09, 0.06, 0.94), bevel=0.01) for s in (-1, 1)], 'beams'), wood, 0.7)
    rnd = random.Random(4)

    def plank(x0, x1, z, w, ragged, dip):
        """A board from x0 to a broken end x1, sagging by `dip` there."""
        pts = [(0, -w / 2), (1, -w / 2 + 0.01)]
        n = 5
        for i in range(n):
            pts.append((1 + (0.12 if i % 2 else -0.1) * ragged, -w / 2 + w * (i + 0.5) / n))
        pts += [(1, w / 2 - 0.01), (0, w / 2)]
        L = x1 - x0
        o = kit.plate([(p[0] * L, p[1]) if L > 0 else (p[0] * L, -p[1]) for p in pts], 0.024)
        kit.transform(o, rot=(math.pi / 2, 0, 0))
        kit.transform(o, rot=(0, 0, math.atan2(-dip, abs(L)) * (1 if L > 0 else -1)))
        return kit.transform(o, at=(x0, 0.035, z))
    out = []
    for i in range(6):
        z = -0.39 + i * 0.156
        if i in (0, 5):
            out.append(box((0, 0.036, z), (0.94, 0.024, 0.14), rot=(0, rnd.uniform(-0.02, 0.02), 0), bevel=0.004))
            continue
        a, b = rnd.uniform(0.16, 0.3), rnd.uniform(0.14, 0.28)
        out.append(plank(-0.47, -0.47 + a + 0.06, z, 0.14, 1, rnd.uniform(0.02, 0.09)))
        if i != 3:
            out.append(plank(0.47, 0.47 - b - 0.05, z, 0.14, 1, rnd.uniform(0.02, 0.1)))
    out.append(box((0.08, -0.3, 0.06), (0.5, 0.024, 0.13), rot=(0.3, 0.6, 0.9), bevel=0.004))
    it.add(kit.join(out, 'planks'), wood, 1.3)
    it.add(rivets([(s * 0.43, 0.05, -0.39 + i * 0.156) for s in (-1, 1) for i in range(6)], 0.008, 2), rust(), 0.0)
    it.finish()


@recipe('spear_wall')
def spear_wall():
    it = Piece('spear_wall', tris=2400)
    rock = paint(STONE, 'stone', dirt=0.3)
    # the plate that was stepped on, sunk in its frame
    it.add(kit.join([box((s * 0.3, 0.012, 0.06), (0.05, 0.03, 0.6), bevel=0.006) for s in (-1, 1)] + [box((0, 0.012, 0.06 + s * 0.3), (0.65, 0.03, 0.05), bevel=0.006) for s in (-1, 1)], 'frame'), rock, 0.6)
    it.add(stone((0, -0.004, 0.06), (0.53, 0.03, 0.53), seed=3, rough=0.004), paint(DARK, 'stone'), 0.6)
    # the foot of the wall, with its three mouths
    foot = stone((0, 0.13, -0.42), (0.9, 0.28, 0.1), seed=6)
    xs = ((-0.27, 0.17), (0.0, 0.1), (0.28, 0.19))
    for x, y in xs:
        kit.cut(foot, box((x, y, -0.38), (0.085, 0.085, 0.12)))
    it.add(foot, rock, 1.0)
    it.add(kit.join([box((x, y, -0.43), (0.09, 0.09, 0.06)) for x, y in xs], 'holes'), paint('#0c0a09', 'cloth', wash=0, edge=0), 0.0)
    shafts, heads = [], []
    for (x, y), L in zip(xs, (0.52, 0.68, 0.4)):
        shafts.append(limb((x, y, -0.42), (x, y - 0.01, -0.42 + L), 0.014, 0.013, seg=8, rings=3))
        heads.append(blade((x, y - 0.01, -0.44 + L), (x, y - 0.012, -0.24 + L), 0.07, 0.022))
        heads.append(ring((x, y - 0.01, -0.45 + L), 0.016, 0.007, rot=(math.pi / 2, 0, 0), seg=12))
    it.add(kit.join(shafts, 'shafts'), paint(OLD, 'wood'), 0.9)
    it.add(kit.join(heads, 'heads'), rust(), 1.1)
    it.finish()


@recipe('spear_bone')
def spear_bone():
    it = Piece('spear_bone', tris=3000)
    rock = paint(STONE, 'stone', dirt=0.4)
    rnd = random.Random(8)
    # the floor heaved up in broken flags
    flags = []
    for i in range(9):
        a = i / 9 * TAU + rnd.uniform(-0.1, 0.1)
        r = rnd.uniform(0.3, 0.36)
        flags.append(stone((math.cos(a) * r, 0.022, math.sin(a) * r), (rnd.uniform(0.16, 0.22), 0.035, rnd.uniform(0.13, 0.18)), rot=(math.sin(a) * -0.3, -a, math.cos(a) * 0.3), seed=i, voxel=0.014))
    it.add(kit.join(flags, 'flags'), rock, 1.0)
    it.add(kit.noise_displace(ball((0, -0.03, 0), 0.32, sq=(1, 0.2, 1)), 0.03, 0.08, 2), paint('#2e2620', 'stone', wash=1.0), 0.5)
    bone = paint(BONE, 'bone', wash=1.0, edge=0.7)
    ribs = []
    for i in range(9):
        a = i / 9 * TAU + 0.3
        r = 0.05 if i % 3 == 0 else rnd.uniform(0.16, 0.24)
        h = rnd.uniform(0.24, 0.36)
        c, s = math.cos(a), math.sin(a)
        ribs.append(tube([(c * r, -0.03, s * r), (c * (r + 0.05), h * 0.45, s * (r + 0.05)), (c * (r + 0.03), h * 0.8, s * (r + 0.03)), (c * (r - 0.03), h, s * (r - 0.03))], [0.026, 0.022, 0.014, 0.001], seg=8, sq=0.75, samples=4))
    it.add(kit.join(ribs, 'ribs'), bone, 1.7)
    it.add(kit.join([f.bone((0.28, 0.05, 0.2), (0.4, 0.04, 0.02), 0.016), f.bone((-0.38, 0.04, 0.1), (-0.3, 0.05, 0.28), 0.014)], 'loose'), bone, 0.5)
    it.finish()


@recipe('spear_stalactite')
def spear_stalactite():
    it = Piece('spear_stalactite', tris=2600)
    rock, wet = paint('#6c675c', 'stone', dirt=0.4), paint('#8b8474', 'stone', wash=1.0, edge=0.8, rough=0.5)
    rnd = random.Random(3)
    teeth = []
    for x, z, h, r, lx, lz in ((0.02, -0.04, 0.4, 0.1, 0.05, -0.04), (-0.25, 0.14, 0.27, 0.075, -0.1, 0.05), (0.27, 0.16, 0.3, 0.07, 0.12, 0.06), (0.2, -0.28, 0.22, 0.06, 0.04, -0.1), (-0.24, -0.24, 0.24, 0.065, -0.08, -0.06)):
        # stuck point down, the broken root in the air
        o = tube([(x, -0.03, z), (x + lx * 0.3, h * 0.35, z + lz * 0.3), (x + lx * 0.7, h * 0.75, z + lz * 0.7), (x + lx, h, z + lz)], [r * 0.12, r * 0.5, r * 0.82, r], seg=12, samples=6)
        teeth.append(kit.noise_displace(o, r * 0.18, r * 0.7, int(h * 100)))
    it.add(kit.join(teeth, 'teeth'), wet, 1.6)
    # one that shattered lies on its side
    o = kit.noise_displace(limb((-0.05, 0.05, 0.36), (0.22, 0.035, 0.4), 0.05, 0.006, seg=10), 0.008, 0.04, 2)
    it.add(o, wet, 0.7)
    chips = [f.boulder((x + rnd.uniform(-0.1, 0.1), 0.012, z + rnd.uniform(-0.1, 0.1)), rnd.uniform(0.018, 0.04), seed=i, n=9) for i, (x, z) in enumerate(((0.02, -0.04), (-0.25, 0.14), (0.27, 0.16), (0.2, -0.28), (-0.24, -0.24)) * 3)]
    it.add(kit.join(chips, 'chips'), rock, 0.9)
    it.add(kit.join([kit.noise_displace(ball((x, 0.0, z), 0.13, sq=(1, 0.14, 1)), 0.02, 0.05, i) for i, (x, z) in enumerate(((0.02, -0.04), (-0.25, 0.14), (0.27, 0.16)))], 'craters'), rock, 0.5)
    it.finish()


@recipe('glyph_steam')
def glyph_steam():
    it = Piece('glyph_steam', tris=2600)
    copper = paint('#9a5f3a', 'metal', rough=0.42, wash=1.0, vary=0.1)
    it.add(lathe([(0, 0.0), (0.4, 0.0), (0.42, 0.012), (0.4, 0.03), (0.33, 0.034), (0.31, 0.02), (0, 0.016)], seg=36), iron(), 0.9)
    it.add(rivets([(math.cos(i / 12 * TAU) * 0.365, 0.032, math.sin(i / 12 * TAU) * 0.365) for i in range(12)], 0.018, 3), iron(), 0.6)
    # bars of the grating, three of them burst upward
    bars = []
    for i in range(7):
        z = (i - 3) * 0.085
        w = math.sqrt(0.31 ** 2 - z * z)
        if i in (2, 3, 4):
            for s in (-1, 1):
                bars.append(tube([(s * w, 0.026, z), (s * (0.17 + 0.02 * i % 3), 0.035, z), (s * 0.1, 0.12 + 0.03 * (i % 2), z * 1.4)], 0.013, seg=6))
        else:
            bars.append(tube([(-w, 0.026, z), (w, 0.026, z)], 0.013, seg=6))
    it.add(kit.join(bars, 'bars'), iron(), 1.2)
    # the split pipe under it, and the wheel that nobody turned
    it.add(kit.join([lathe([(0.0, 0.0), (0.085, 0.0), (0.085, 0.05), (0.1, 0.06), (0.1, 0.075), (0.06, 0.075), (0.055, 0.03), (0, 0.02)], seg=20)], 'mouth'), copper, 0.8)
    it.add(kit.join([kit.plate([(-0.03, 0), (0.035, 0), (0.02, 0.09), (-0.01, 0.12)], 0.008, at=(math.cos(a) * 0.085, 0.07, math.sin(a) * 0.085), rot=(0.5, math.pi / 2 - a, 0)) for a in (0.3, 1.5, 2.8, 4.0, 5.2)], 'petals'), copper, 0.9)
    it.add(tube([(0.42, 0.02, 0.0), (0.45, 0.05, 0.1), (0.42, 0.05, 0.24), (0.32, 0.04, 0.34)], 0.028, seg=10), copper, 0.6)
    it.add(kit.join([ring((0.37, 0.12, 0.3), 0.058, 0.009, seg=22)] + [limb((0.37, 0.12, 0.3), add((0.37, 0.12, 0.3), (math.cos(a) * 0.055, 0, math.sin(a) * 0.055)), 0.006, 0.006, seg=5, rings=2) for a in (0, TAU / 4, TAU / 2, TAU * 0.75)] + [limb((0.37, 0.04, 0.3), (0.37, 0.13, 0.3), 0.01, 0.01, seg=7, rings=2)], 'wheel'), paint('#7a2018', 'metal', rough=0.5), 0.7)
    it.finish()


@recipe('glyph_skull')
def glyph_skull():
    it = Piece('glyph_skull', tris=1600)
    it.add(kit.noise_displace(kit.subdiv(lathe([(0, 0.0), (0.44, 0.0), (0.445, 0.01), (0.43, 0.018), (0, 0.018)], seg=40), 2), 0.006, 0.06, 2), paint('#2c2a2b', 'stone', wash=0.9), 0.6)
    bone, light = paint('#d9d0b4', 'bone', edge=0.6), paint('#4dff8c', 'glow', emit=0.9)
    it.add(kit.join([ring((0, 0.02, 0), 0.4, 0.008, seg=56, flat=0.6), ring((0, 0.02, 0), 0.31, 0.005, seg=48, flat=0.6)], 'rings'), light, 0.6)
    # finger bones laid as runes between the rings
    marks = []
    for i in range(12):
        a = i / 12 * TAU
        p = lambda r, t: (math.cos(a + t) * r, 0.023, math.sin(a + t) * r)
        marks.append(f.bone(p(0.33, 0.0), p(0.385, 0.06 if i % 2 else -0.05), 0.0085))
        if i % 3 == 0:
            marks.append(f.bone(p(0.34, 0.1), p(0.38, 0.13), 0.007))
    it.add(kit.join(marks, 'runes'), bone, 0.7)
    # the skull, in low relief, face up, teeth to the door
    head = kit.fuse([ball((0, 0.012, -0.05), 0.17, sq=(1, 0.24, 0.95)), ball((0, 0.012, 0.09), 0.1, sq=(0.95, 0.3, 0.9))] + [ball((k * 0.11, 0.014, 0.045), 0.05, sq=(1, 0.5, 0.7)) for k in (-1, 1)], 0.008, 1)
    for k in (-1, 1):
        kit.inflate(head, (k * 0.066, 0.05, -0.0), 0.05, -0.034)
    kit.inflate(head, (0, 0.05, 0.075), 0.026, -0.022)
    for i in range(5):
        x = (i - 2) * 0.028
        kit.crease(head, (x, 0.045, 0.125), (x, 0.03, 0.19), 0.006, 0.01)
    it.add(head, bone, 1.4)
    it.add(kit.join([ball((k * 0.066, 0.026, 0.0), 0.028, sq=(1, 0.4, 1)) for k in (-1, 1)], 'eyes'), light, 0.5)
    it.add(kit.join([tube([(k * 0.05, 0.022, -0.21), (k * 0.09, 0.022, -0.26), (k * 0.16, 0.022, -0.24)], [0.006, 0.006, 0.002], seg=5) for k in (-1, 1)] + [tube([(0, 0.022, -0.215), (0, 0.022, -0.29)], [0.006, 0.003], seg=5)], 'flame'), light, 0.5)
    it.finish()
