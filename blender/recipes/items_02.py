"""Staves, orbs, rings, amulets, wands and evokers."""

import math
import random

from families import magic, trinkets as tk
from families.shapes import band, coil, crystal, cut_gem, rivets, slab, spike
from families.signs import draw
from families.trinkets import RR, gold, on_ring, silver
from lib import kit, surface
from lib.kit import add, ball, box, lathe, lerp, limb, mul, ring, sheet, tube
from lib.mats import paint
from lib.prop import Prop
from recipes import TILT, made, recipe


@recipe('rimewood_staff')
def rimewood_staff():
    it = Prop('rimewood_staff', size=0.8, turn=TILT, fill=0.97)
    parts, top, at = magic.shaft(length=0.62, wood='#d8cfb8', crook=0.008, seed=4, wrap='#6d7f8c')
    it.extend(parts)
    rnd = random.Random(9)
    frost = paint('#cfeaf6', 'paint', rough=0.25, edge=0.9, wash=0.5)
    core = paint('#8fe9ff', 'glow', emit=1.1)
    n = 26
    solid, clear = [], []
    for i in range(n):  # crystals spiralling up the upper half
        t = 0.55 + 0.44 * i / (n - 1)
        a = i * 1.15
        p = at(t)
        out = (math.cos(a), 0.9 + 0.5 * rnd.random(), math.sin(a))
        L = (0.035 + 0.045 * (i / n)) * rnd.uniform(0.8, 1.3)
        (clear if i % 3 == 0 else solid).append(crystal(add(p, (math.cos(a) * 0.006, 0, math.sin(a) * 0.006)), out, L * (1.3 if i % 3 == 0 else 1), 0.0115 + 0.006 * i / n))
    it.add(kit.join(solid, 'ice'), frost, 2.0)
    it.add(crystal(add(top, (0, -0.02, 0)), (0, 1, 0.02), 0.15, 0.017, tip=0.62), core, 1.0)
    clear += [crystal(add(top, (math.cos(a) * 0.014, -0.015, math.sin(a) * 0.014)), (math.cos(a) * 0.4, 1, math.sin(a) * 0.4), 0.085, 0.0135, tip=0.5) for a in (0.3, 1.8, 3.2, 4.8)]
    it.ghost(kit.join(clear, 'clear'), '#8fdcf5', top='#e8fbff', alpha=0.62, glow=0.12, rough=0.1, flat=True)
    it.finish()


@recipe('riot_orb')
def riot_orb():
    it = Prop('riot_orb', size=0.2, turn=(0.15, 0, 0.35))
    R = 0.13
    o = ball((0, 0, 0), R, sub=5)
    kit.noise_displace(o, 0.022, 0.05, seed=2)
    kit.noise_displace(o, 0.007, 0.014, seed=5)
    rnd = random.Random(12)
    lines = []
    for i in range(30):
        d = kit.norm((rnd.gauss(0, 1), rnd.gauss(0, 1), rnd.gauss(0, 1)))
        s = kit.norm((rnd.gauss(0, 1), rnd.gauss(0, 1), rnd.gauss(0, 1)))
        line = []
        for j in range(6):
            d = kit.norm(add(d, add(mul(s, 0.2), (rnd.uniform(-0.17, 0.17), rnd.uniform(-0.17, 0.17), rnd.uniform(-0.17, 0.17)))))
            line.append(mul(d, R))
        lines.append(line)
    hot = surface.veins(o, lines[:20], r=0.0062, depth=0.008)
    pink = surface.veins(o, lines[20:], r=0.005, depth=0.006)
    it.add(o, paint('#33090d', 'stone', wash=1.0, edge=0.7, rough=0.35, vary=0.15), 2.4)
    it.add(hot, paint('#ff7a24', 'glow', emit=3.6), 0)
    it.add(pink, paint('#ff3f8a', 'glow', emit=3.0), 0)
    iron = paint('blackiron', 'metal', rough=0.42, edge=0.8)
    spikes = []
    for rot in ((0, 0, 0.35), (math.pi / 2, 0, 0.5), (math.pi / 2, 0, -1.05)):
        b = ring((0, 0, 0), R + 0.013, 0.0085, rot=rot, seg=56, rseg=8, flat=1.7)
        kit.noise_displace(b, 0.002, 0.012, seed=3)
        it.add(b, iron, 1.3)
        M = kit.rot_f(rot)
        for i in range(8):
            a = i / 8 * 2 * math.pi + 0.2
            d = kit.F(M @ kit.V((math.cos(a), 0, math.sin(a))))
            spikes.append(spike(mul(d, R + 0.014), d, 0.036, 0.0095, 6))
    it.add(kit.join(spikes, 'spikes'), iron, 1.5)
    it.finish()


@recipe('pyre_band')
def pyre_band():
    it = Prop('pyre_band', size=0.16, turn=(0.25, 0, 0.5))
    metal = paint('#a5462c', 'metal', rough=0.32, edge=0.9)
    gold = paint('#d98f3c', 'metal', rough=0.28)
    R = 0.1
    magic.ring_band(it, metal, R=R, strands=2, wire=0.0115, twist=6)
    c = (0, R + 0.038, 0)
    for i in range(10):  # tongues of flame curling round the stone
        a = i / 10 * 2 * math.pi
        h = 0.062 + 0.024 * (i % 2)
        ca, sa = math.cos(a), math.sin(a)
        b0 = (ca * 0.026, R + 0.004, sa * 0.022)
        p1 = (ca * 0.049 - sa * 0.01, R + h * 0.42, sa * 0.044 + ca * 0.01)
        p2 = (ca * 0.043 - sa * 0.026, R + h * 0.8, sa * 0.04 + ca * 0.026)
        p3 = (ca * 0.05 - sa * 0.034, R + h * 1.12, sa * 0.046 + ca * 0.034)
        it.add(tube([b0, p1, p2, p3], [0.012, 0.0125, 0.007, 0.0006], seg=8, samples=5, name='flame'), metal if i % 2 else gold, 1.1)
    for k in (-1, 1):  # more of them licking down the shoulders
        for j, (a, L) in enumerate(((0.55, 0.05), (0.95, 0.042), (1.35, 0.034))):
            p = (k * math.sin(a) * (R + 0.008), math.cos(a) * (R + 0.008), 0)
            t = (k * math.cos(a), -math.sin(a), 0)
            o = (k * math.sin(a), math.cos(a), 0)
            it.add(tube([p, add(p, add(mul(t, L * 0.6), mul(o, 0.014))), add(p, add(mul(t, L), mul(o, 0.034)))], [0.011, 0.009, 0.0006], seg=8, samples=5), gold, 0.7)
    it.add(cut_gem(c, 0.037, depth=0.9, sides=10), paint('#ff1f22', 'glow', emit=1.15, vary=0.2), 1.3)
    it.ghost(cut_gem(add(c, (0, 0.001, 0)), 0.0395, depth=0.9, sides=10), '#ff5a48', top='#ffc0a0', alpha=0.35, rough=0.04, flat=True)
    it.finish()


def metal(color, rough=0.32, **kw):
    return paint(color, 'metal', rough=rough, **kw)


def glow(color, emit=2.0):
    return paint(color, 'glow', emit=emit)


# ---------------------------------------------------------------- staves

STAFF = dict(turn=TILT, fill=0.97)


@made('alembic_staff', 0.8, **STAFF)
def alembic_staff(it):
    parts, top, at = magic.shaft(0.56, 0.0135, '#4a3524', 0.017, seed=11)
    it.extend(parts)
    copper = metal('#5f9a82', 0.5, vary=0.14)
    it.add(coil(at(0.55), at(0.92), 0.0175, 7, 0.0036), copper, 1.0)
    brass = metal('#c08a3c')
    c = add(top, (0, 0.062, 0))
    for i in range(4):
        a = i * math.pi / 2 + 0.4
        d = (math.cos(a), 0, math.sin(a))
        it.add(tube([add(top, (0, -0.012, 0)), add(c, add(mul(d, 0.044), (0, -0.034, 0))), add(c, add(mul(d, 0.052), (0, 0.008, 0))), add(c, add(mul(d, 0.032), (0, 0.044, 0)))], [0.0085, 0.0075, 0.006, 0.0006], seg=8, samples=5), brass, 0.9)
    it.add(ball(add(c, (0, -0.004, 0)), 0.034, sub=3), paint('#1fcf6a', 'glow', emit=0.9, vary=0.2), 1.0)
    it.add(kit.join([ball(add(c, (math.sin(i * 2.4) * 0.03, -0.018 + 0.006 * i, math.cos(i * 2.4) * 0.03)), 0.0042, sub=1) for i in range(8)], 'bub'), glow('#d4ffe4', 2.2), 0.3)
    it.ghost(lathe([(0, -0.042), (0.03, -0.03), (0.042, 0), (0.03, 0.028), (0.013, 0.042), (0.012, 0.07), (0.016, 0.074)], c=c, seg=24), '#c8ffe2', alpha=0.3, rough=0.04)


@made('windvane_staff', 0.8, **STAFF)
def windvane_staff(it):
    parts, top, at = magic.shaft(0.56, 0.0105, '#d9ceb2', 0.004, seed=5)
    it.extend(parts)
    sv = silver()
    for t in (0.2, 0.55, 0.62, 0.95):
        p = at(t)
        it.add(band(add(p, (0, -0.008, 0)), add(p, (0, 0.008, 0)), 0, 1, 0.0145, 0.0145), sv, 0.4)
    c = add(top, (0, 0.075, 0))
    it.add(crystal(add(c, (0, -0.042, 0)), (0, 1, 0), 0.085, 0.018, 6, 0.4), paint('#8fd4ff', 'glow', emit=1.0), 0.9)
    it.ghost(crystal(add(c, (0, -0.048, 0)), (0, 1, 0), 0.1, 0.0225, 6, 0.4), '#bfe8ff', top='#ffffff', alpha=0.4, flat=True)
    for k in range(3):  # vanes blown round the stone
        pts, n = [], 16
        for i in range(n + 1):
            t = i / n
            a = k * 2.094 + t * 4.4
            r = 0.012 + 0.05 * math.sin(t * math.pi * 0.86)
            pts.append(add(top, (math.cos(a) * r, -0.012 + 0.155 * t, math.sin(a) * r)))
        it.add(tube(pts, [0.0055 + 0.0055 * math.sin(i / n * math.pi) for i in range(n)] + [0.0006], seg=8, sq=0.45, samples=2), sv, 1.2)


@made('prismcrown_staff', 0.82, **STAFF)
def prismcrown_staff(it):
    brass = metal('#d0a040', 0.28)
    it.extend([(limb((0, -0.26, 0), (0, 0.3, 0), 0.0115, 0.0125, seg=8), paint('#1d1719', 'wood', edge=0.6), 1.2)])
    for y in (-0.24, -0.1, 0.06, 0.09, 0.22, 0.28):
        it.add(band((0, y - 0.007, 0), (0, y + 0.007, 0), 0, 1, 0.0155, 0.0155, seg=8), brass, 0.4)
    it.add(tube([(math.cos(i * 0.785) * 0.0128, -0.08 + 0.0065 * i, math.sin(i * 0.785) * 0.0128) for i in range(20)], 0.0022, seg=4, samples=1), brass, 0)
    c = (0, 0.385, 0)
    for R, tilt in ((0.082, (math.pi / 2, 0, 0)), (0.066, (1.1, 0, 0.7)), (0.05, (0.5, 0, -0.6))):
        it.add(ring(c, R, 0.0055, rot=tilt, seg=40, flat=1.7), brass, 1.0)
    it.add(kit.shade_flat(ball(c, 0.03, sq=(0.85, 1.35, 0.85), sub=1)), glow('#d63cff', 1.5), 1.0)
    it.ghost(kit.shade_flat(ball(c, 0.036, sq=(0.85, 1.35, 0.85), sub=1)), '#f0a0ff', top='#ffffff', alpha=0.35, flat=True)
    it.add(lathe([(0, -0.03), (0.016, -0.028), (0.021, 0), (0.009, 0.014), (0, 0.014)], c=(0, 0.3, 0), seg=16), brass, 0.6)


@made('bedrock_staff', 0.8, **STAFF)
def bedrock_staff(it):
    parts, top, at = magic.shaft(0.54, 0.0165, '#4b3a2c', 0.008, seed=8)
    it.extend(parts)
    bronze = metal('bronze', 0.42)
    for t in (0.1, 0.4, 0.7, 0.96):
        p = at(t)
        b = band(add(p, (0, -0.012, 0)), add(p, (0, 0.012, 0)), 0, 1, 0.0215, 0.0215, seg=20)
        kit.noise_displace(b, 0.0016, 0.012, seed=int(t * 10))
        it.add(b, bronze, 0.6)
    c = add(top, (0, 0.07, 0))
    it.add(crystal(add(c, (0, -0.05, 0)), (0, 1, 0), 0.11, 0.022, 6, 0.45), glow('#ffae3a', 1.2), 0.9)
    rnd = random.Random(4)
    for i in range(9):
        a, y = i * 2.4, -0.035 + 0.0105 * i
        d = (math.cos(a), 0, math.sin(a))
        o = ball(add(c, add(mul(d, 0.043), (0, y, 0))), rnd.uniform(0.018, 0.026), sq=(1, rnd.uniform(0.8, 1.3), 1), rot=(rnd.random() * 3, rnd.random() * 3, 0), sub=1)
        kit.noise_displace(o, 0.004, 0.02, seed=i)
        it.add(kit.shade_flat(o), paint(('#5d646c', '#b07a3e', '#6b6058')[i % 3], 'stone', edge=0.7), 0.7)
    for tilt in ((0.4, 0, 0.5), (-0.5, 0, -0.4)):
        it.add(ring(c, 0.057, 0.0036, rot=tilt, seg=30), bronze, 0.5)


@made('magmaclaw_staff', 0.8, **STAFF)
def magmaclaw_staff(it):
    parts, top, at = magic.shaft(0.56, 0.0135, '#2a1d18', 0.012, seed=6)
    it.extend(parts)
    rnd = random.Random(3)
    lines = []
    for k in range(7):
        a, t0 = rnd.uniform(0, 6.28), 0.35 + 0.085 * k
        lines.append([add(at(t0 + 0.022 * j), (math.cos(a + 0.35 * (-1) ** j) * 0.02, 0, math.sin(a + 0.35 * (-1) ** j) * 0.02)) for j in range(5)])
    it.add(surface.veins(parts[0][0], lines, 0.0026, 0.004), glow('#ff6a1a', 3.0), 0)
    iron = paint('blackiron', 'metal', rough=0.45)
    c = add(top, (0, 0.062, 0))
    for i in range(5):
        a = i / 5 * 6.283
        ca, sa = math.cos(a), math.sin(a)
        it.add(tube([add(top, (0, -0.016, 0)), add(c, (ca * 0.046, -0.028, sa * 0.046)), add(c, (ca * 0.042 - sa * 0.014, 0.02, sa * 0.042 + ca * 0.014)), add(c, (ca * 0.05, 0.058, sa * 0.05)), add(c, (ca * 0.03, 0.098, sa * 0.03))], [0.01, 0.0105, 0.0095, 0.0065, 0.0005], seg=8, sq=0.7, samples=5), iron, 1.0)
    it.add(cut_gem(c, 0.032, 1.1, 8), glow('#ff5a14', 1.8), 1.0)
    it.ghost(cut_gem(c, 0.0355, 1.1, 8), '#ffb060', top='#fff0a0', alpha=0.35, flat=True)


@made('gravebloom_staff', 0.8, tris=2600, **STAFF)
def gravebloom_staff(it):
    bone, ob = paint('#d8cdb0', 'bone', wash=1.0), paint('#1c1a22', 'gem', rough=0.2)
    for s, m in ((0, bone), (math.pi, ob)):
        it.add(tube([(math.cos(s + i * 0.6) * 0.0095, -0.27 + 0.0275 * i, math.sin(s + i * 0.6) * 0.0095) for i in range(21)], [0.0105 + 0.0015 * (i % 4 == 0) for i in range(21)], seg=9, samples=3), m, 1.4)
    linen = paint('#4b4550', 'cloth')
    it.add(coil((0, -0.08, 0), (0, 0.02, 0), 0.0195, 7, 0.0055), linen, 0.7)
    it.add(tube([(0.018, -0.07, 0.008), (0.035, -0.1, 0.012), (0.03, -0.15, 0.008)], [0.006, 0.007, 0.002], seg=6, sq=0.4), linen, 0.4)
    for o, m, d in tk.skull((0, 0.325, 0), 0.042, horns=True):
        it.add(o, m, d)
    c = (0, 0.405, 0)
    for k in (-1, 1):
        it.add(tube([(k * 0.02, 0.35, 0), (k * 0.042, 0.385, 0), (k * 0.032, 0.425, 0)], [0.008, 0.007, 0.001], seg=7), bone, 0.5)
    it.add(ball(c, 0.021, sub=3), paint('#7fae4a', 'glow', emit=0.9, vary=0.2), 0.8)
    it.ghost(ball(c, 0.0285, sub=3), '#b8f08a', top='#eaffd0', alpha=0.35, glow=0.2)


# ---------------------------------------------------------------- orbs

ORB = dict(turn=(0.15, 0, 0.35), ghost_share=0.32)


@made('harmonic_sphere', 0.2, **ORB)
def harmonic_sphere(it):
    tk.orb(it, '#0f5a66', 0.35, inner=0.8, glass='#7fe6e0', alpha=0.3, ribbons=[('#6ff5ea', 2.2, 5, 0.004)])
    brass = metal('#c99a44', 0.3)
    for tilt in ((0.5, 0, 0.35), (math.pi / 2 - 0.25, 0, -0.7)):
        tk.hoop(it, brass, 0.142, 0.0058, tilt)
        M = kit.rot_f(tilt)
        for i in range(24):
            d = kit.F(M @ kit.V((math.cos(i / 24 * 6.283), 0, math.sin(i / 24 * 6.283))))
            it.add(ball(mul(d, 0.149), 0.0024, sub=1), metal('#5d4318'), 0)


@made('plasma_heart', 0.2, **ORB)
def plasma_heart(it):
    tk.orb(it, '#10248c', 0.35, inner=0.82, glass='#3f6cff', alpha=0.34, ribbons=[('#38e8ff', 3.2, 8, 0.0048), ('#d6fbff', 4.0, 5, 0.0022)])
    sv = silver()
    tk.hoop(it, sv, 0.124, 0.0125, flat=2.0)
    it.add(kit.join([box((math.sin(a) * 0.135, 0, math.cos(a) * 0.135), (0.012, 0.03, 0.01), rot=(0, a, 0), bevel=0.002) for a in [i / 12 * 6.283 for i in range(12)]], 'notches'), sv, 0.8)


@made('hairline_globe', 0.2, turn=(0.15, 0, 0.35), ghost_share=0.45)
def hairline_globe(it):
    R = 0.12
    rnd = random.Random(6)
    for j, color in enumerate(('#ff8aa8', '#ffd98a', '#9af0b8', '#8ad0ff', '#c8a0ff', '#ffffff')):  # seams inside
        d = kit.norm((rnd.gauss(0, 1), rnd.gauss(0, 1), rnd.gauss(0, 1)))
        pts = [mul(d, -R * 0.8)]
        for i in range(1, 7):
            pts.append(add(mul(d, -R * 0.8 + R * 1.6 * i / 6), mul((rnd.uniform(-1, 1), rnd.uniform(-1, 1), rnd.uniform(-1, 1)), R * 0.22 * (i < 6))))
        it.add(kit.join([kit.shade_flat(tube([a, b], [0.0045, 0.0045], seg=3, samples=1)) for a, b in zip(pts, pts[1:])], 'seam'), paint(color, 'gem', emit=0.7), 0.6)
    it.ghost(kit.shade_flat(ball((0, 0, 0), R, sub=2)), '#e8f4ff', top='#ffffff', alpha=0.28, rough=0.02, flat=True)
    tk.hoop(it, silver(), R * 1.0, 0.0052, (0.25, 0, 0.1), 1.5)


@made('beguiling_orb', 0.21, **ORB)
def beguiling_orb(it):
    tk.orb(it, '#2c1466', 0.25, glass='#6a48d8', alpha=0.3, ribbons=[('#c9cce0', 1.1, 7, 0.0055)])
    tk.claws(it, metal('#4c4d58', 0.4), n=4, r=0.0125, reach=0.6, hook=1.3)


@made('dawnlit_sphere', 0.26, turn=(0, 0, 0.3), ghost_share=0.25)
def dawnlit_sphere(it):
    tk.orb(it, '#ffe2a4', 1.3, R=0.1, inner=0.9, glass='#fff4d8', alpha=0.3, ribbons=[('#fffaf0', 1.6, 4, 0.006)])
    g = metal('#d9a544', 0.28)
    it.add(ring((0, 0, 0), 0.112, 0.0065, rot=(math.pi / 2, 0, 0), seg=48, flat=1.4), g, 1.0)
    for i in range(16):
        a = i / 16 * 6.283
        d = (math.cos(a), math.sin(a), 0)
        L = 0.05 if i % 2 else 0.078
        if i % 2:
            n = (-d[1], d[0], 0)
            it.add(tube([mul(d, 0.114), add(mul(d, 0.114 + L * 0.5), mul(n, 0.01)), mul(d, 0.114 + L)], [0.0055, 0.0045, 0.0005], seg=6, samples=4), g, 0.5)
        else:
            it.add(tk.leaf(mul(d, 0.112), d, L, 0.0105, 0, 0), g, 0.6)
    it.add(ring((0, 0, 0), 0.148, 0.0032, rot=(math.pi / 2, 0, 0), seg=48), g, 0.5)


@made('lullaby_orb', 0.2, **ORB)
def lullaby_orb(it):
    tk.orb(it, '#d9e4e6', 0.25, glass='#f2f0ff', alpha=0.2, ribbons=[])
    r = 0.12 * 0.865
    for k, color in enumerate(('#28c8c0', '#ff7fb4', '#e8b84a')):  # one spiral, three colours, facing out
        pts = []
        for i in range(70):
            t = i / 69
            p, a = 0.08 + 2.2 * t, k * 2.094 + t * 13
            pts.append((math.sin(p) * math.cos(a) * r, math.sin(p) * math.sin(a) * r, math.cos(p) * r))
        it.add(tube(pts, [0.0022 + 0.0075 * i / 69 for i in range(70)], seg=6, samples=1), paint(color, 'glow', emit=0.7), 0)
    it.add(ring((0, 0, 0), 0.124, 0.0085, rot=(math.pi / 2, 0, 0), seg=48, flat=1.8), metal('#b8862f', 0.36), 1.0)


@made('emberheart_orb', 0.2, turn=(0.15, 0, 0.35))
def emberheart_orb(it):
    R = 0.12
    it.add(ball((0, 0, 0), R * 0.9, sub=4), paint('#ff9a1e', 'glow', emit=2.2, vary=0.2), 1.0)
    rnd = random.Random(7)
    basalt, brass = paint('#241d1c', 'stone', edge=0.6), metal('#6e4c22', 0.5)
    for i in range(30):  # plates of crust, the fire showing between them
        y = 1 - 2 * (i + 0.5) / 30
        a, s = i * 2.39996, math.sqrt(1 - y * y)
        d = (math.cos(a) * s, y, math.sin(a) * s)
        w = rnd.uniform(0.88, 1.14)  # uneven plates, almost touching
        o = lathe([(0, 0.012), (0.026 * w, 0.009), (0.0385 * w, -0.006), (0, -0.01)], seg=rnd.choice((4, 5, 6)))
        kit.noise_displace(o, 0.007, 0.03, seed=i)
        it.add(kit.aim(kit.shade_flat(o), d, mul(d, R * 0.93), roll=rnd.random() * 3), basalt, 0.9)
    for k in range(6):
        a = k / 6 * 6.283
        d = kit.norm((math.cos(a), 0.45 * (-1) ** k, math.sin(a)))
        it.add(kit.aim(ring((0, 0, 0), 0.0175, 0.0062, seg=6), d, mul(d, R * 1.06)), brass, 0.6)
        it.add(kit.join([spike(add(mul(d, R * 1.04), mul(kit.norm((math.cos(a + j * 2.1) * 1.0, math.sin(j * 2.1), math.sin(a + j * 2.1))), 0.012)), d, 0.035, 0.006, 5) for j in range(3)], 'teeth'), brass, 0.5)


@made('nightfall_globe', 0.22, **ORB)
def nightfall_globe(it):
    tk.orb(it, '#0c1240', 0.25, glass='#3148a8', alpha=0.25, ribbons=[('#5d58c8', 0.8, 4, 0.012), ('#8f9cf0', 0.8, 3, 0.005)])
    rnd = random.Random(9)
    stars = []
    for i in range(110):
        d = kit.norm((rnd.gauss(0, 1), rnd.gauss(0, 1), rnd.gauss(0, 1)))
        stars.append(ball(mul(d, 0.1035), rnd.choice((0.0014, 0.0018, 0.0034)), sub=1))
    it.add(kit.join(stars[:60], 's'), glow('#ffe9a8', 4), 0)
    it.add(kit.join(stars[60:], 's'), glow('#ffffff', 4), 0)
    n = 24
    pts = [(math.cos(a) * 0.142 - 0.008, math.sin(a) * 0.142, 0) for a in [0.75 + i / n * (6.283 - 1.5) for i in range(n + 1)]]
    it.add(tube(pts, [0.0006 + 0.0125 * math.sin(i / n * math.pi) for i in range(n + 1)], seg=8, sq=0.7, samples=2), silver(), 1.2)


@made('grudge_orb', 0.21, turn=(0.15, 0, 0.35))
def grudge_orb(it):
    R = 0.12
    o = ball((0, 0, 0), R, sub=5)
    kit.noise_displace(o, 0.004, 0.04, seed=3)
    lines = [tk.ribbon(R, 40 + i, 0.55, 12, 1.0) for i in range(16)]
    hot = surface.veins(o, lines, 0.0042, 0.006)
    it.add(o, paint('#3a070c', 'gem', rough=0.18, wash=0.9), 2.0)
    it.add(hot, glow('#ff1a24', 3.2), 0)
    tk.claws(it, metal('#26262c', 0.42), n=5, r=0.0195, reach=0.85, hook=0.25)


# ---------------------------------------------------------------- finger rings

RING = dict(turn=(0.35, 0, 0.45), fill=0.9)


@made('stillwater_signet', 0.15, **RING)
def stillwater_signet(it):
    m = metal('#c59040', 0.4)
    tk.finger(it, m, 0.0115, 1.9, 0.7)
    tk.bezel(it, m, 0.038, sq=(1.15, 0.95))
    tk.stone(it, 'round', '#5cc4f0', 0.036, 0.5, sq=(1.15, 0.95), clear=0.25)
    for k in (-1, 1):
        for i in range(3):
            tk.engrave(it, metal('#6b4a18'), 'wave', k * (0.62 + 0.3 * i), 0.0135, 0.004)


@made('hearthstone_loop', 0.15, **RING)
def hearthstone_loop(it):
    m = metal('#d49078', 0.24)
    tk.finger(it, m, 0.0095, 1.9, 0.55)
    tk.prongs(it, m, 0.034, 4)
    tk.stone(it, 'brilliant', '#ff5a1c', 0.035, 1.0, sides=10)
    for k in (-1, 1):
        for i in range(3):
            tk.engrave(it, metal('#7a3826'), 'flame', k * (0.55 + 0.33 * i), 0.0145, 0.0)
            it.add(tk.leaf(on_ring(k * (0.42 + 0.26 * i), 0.006), (k * 0.35, 1, 0), 0.03 - 0.005 * i, 0.0055, 0, k * 0.25), m, 0.35)


@made('snowglint_ring', 0.15, **RING)
def snowglint_ring(it):
    m = metal('#e6edf4', 0.16)
    tk.finger(it, m, 0.0072, 1.7, 0.4)
    y = RR + 0.02
    for i in range(6):  # a snowflake opening round the stone
        a = i / 6 * 6.283
        d = (math.cos(a), 0.22, math.sin(a))
        it.add(kit.shade_flat(tube([(0, y - 0.012, 0), add((0, y - 0.012, 0), mul(d, 0.07))], [0.0058, 0.0012], seg=5, samples=2)), m, 0.5)
        for s in (-0.6, 0.6):
            e = (math.cos(a + s), 0.3, math.sin(a + s))
            b = add((0, y - 0.012, 0), mul(d, 0.042))
            it.add(tube([b, add(b, mul(e, 0.022))], [0.0036, 0.0008], seg=5, samples=2), m, 0.25)
    tk.stone(it, 'brilliant', '#9fe8ff', 0.029, 0.6, h=0.004, sides=8, clear=0.35)


@made('ivybound_ring', 0.15, **RING)
def ivybound_ring(it):
    m = metal('#a9aa9e', 0.42)
    magic.ring_band(it, m, RR, 2, 0.0078, 5)
    for k in (-1, 1):
        for i in range(4):
            a = k * (0.5 + 0.36 * i)
            it.add(tk.leaf(on_ring(a, 0.006, 0.006), (math.sin(a) + k * 0.5, math.cos(a), 0), 0.034, 0.0095, 0.003, k * 0.2), m, 0.5)
    for i in range(6):
        a = i / 6 * 6.283
        it.add(tube([(math.cos(a) * 0.03, RR + 0.008, math.sin(a) * 0.024), (math.cos(a) * 0.041, RR + 0.024, math.sin(a) * 0.032), (math.cos(a) * 0.03, RR + 0.04, math.sin(a) * 0.024)], [0.006, 0.0085, 0.0008], seg=7, sq=0.5), m, 0.45)
    tk.stone(it, 'round', '#17b04a', 0.036, 0.4, h=0.006, sq=(1.1, 0.82))


@made('gilt_seal_ring', 0.15, **RING)
def gilt_seal_ring(it):
    m = metal('#d5d9de', 0.14)
    tk.finger(it, m, 0.0125, 2.0, 0.35, facets=8)
    for z in (-0.019, 0.019):
        it.add(ring((0, 0, z), RR + 0.0085, 0.0034, rot=(math.pi / 2, 0, 0), seg=60), metal('#9aa0a8', 0.2), 0.7)
    o = lathe([(0, 0.012), (0.036, 0.012), (0.042, 0.006), (0.042, -0.006), (0, -0.006)], c=(0, RR + 0.018, 0), seg=8)
    it.add(kit.shade_flat(o), gold(0.18), 1.2)
    it.add(draw('drop', lambda x, y: (x * 0.024, RR + 0.031, -y * 0.024), 0.0024), metal('#7a5418'), 0)


@made('sunpearl_ring', 0.15, **RING)
def sunpearl_ring(it):
    g = gold()
    tk.finger(it, g, 0.0088, 1.6, 0.5)
    for i in range(14):
        a = i / 14 * 6.283
        L = 0.062 if i % 2 else 0.052
        it.add(tube([(math.cos(a) * 0.02, RR + 0.01, math.sin(a) * 0.02), (math.cos(a) * L, RR + 0.018, math.sin(a) * L)], [0.0068, 0.0008], seg=5, samples=2), g, 0.4)
    tk.bezel(it, g, 0.029, 0.004)
    tk.stone(it, 'round', '#fbf3ea', 0.031, 0.55, h=0.008, clear=0.2)


@made('ironwill_signet', 0.15, **RING)
def ironwill_signet(it):
    iron, g = metal('#6d7077', 0.42), gold()
    tk.finger(it, iron, 0.0125, 1.9, 0.6, facets=8)
    for z in (-0.02, 0.02):
        it.add(ring((0, 0, z), RR + 0.008, 0.003, rot=(math.pi / 2, 0, 0), seg=48), g, 0.5)
    y = RR + 0.02
    it.add(box((0, y - 0.006, 0), (0.078, 0.024, 0.07), bevel=0.005), iron, 0.9)
    for sx, sz, w, d in ((0, 0.034, 0.08, 0.011), (0, -0.034, 0.08, 0.011), (0.037, 0, 0.011, 0.07), (-0.037, 0, 0.011, 0.07)):
        it.add(box((sx, y + 0.014, sz), (w, 0.024, d), bevel=0.003), iron, 0.6)
    it.add(rivets([(x, y + 0.027, z) for x in (-0.037, 0.037) for z in (-0.034, 0.034)], 0.0052), g, 0.4)
    tk.stone(it, 'square', '#6a22c8', 0.037, 0.45, h=0.004, sides=4, turn=math.pi / 4, clear=0.2)


@made('unblinking_ring', 0.15, turn=(0, 0, 0.4), fill=0.9)
def unblinking_ring(it):
    m = metal('#a7a69c', 0.4)
    tk.finger(it, m, 0.0085, 1.5, 0.5)
    c = (0, RR + 0.03, 0.004)
    for s in (-1, 1):  # two lids round a stone that looks straight out
        for k, r in ((1.0, 0.0085), (1.34, 0.0045)):
            it.add(tube([(x * 0.068, c[1] + s * 0.036 * k * (1 - x * x), 0.006) for x in (-1, -0.6, -0.2, 0.2, 0.6, 1)], [0.0025, r, r * 1.1, r * 1.1, r, 0.0025], seg=8, samples=4), m, 0.8)
        for i in range(5):
            x = (i - 2) * 0.32
            b = (x * 0.068, c[1] + s * 0.045 * (1 - x * x), 0.004)
            it.add(spike(b, (x * 0.7, s, 0), 0.02, 0.0032, 5), m, 0.2)
    it.add(ball(c, 0.032, sq=(1.25, 0.9, 0.5), sub=3), paint('#2fc8a0', 'gem', emit=0.6, rough=0.06), 1.0)
    it.add(ball(add(c, (0, 0, 0.012)), 0.021, sq=(0.2, 1.05, 0.42), sub=2), paint('#06201a', 'gem', rough=0.1), 0.5)
    it.ghost(ball(c, 0.0345, sq=(1.25, 0.9, 0.56), sub=3), '#a0ffe4', top='#ffffff', alpha=0.22)


@made('featherlight_ring', 0.17, turn=(0.1, 0, 0.35), fill=0.92)
def featherlight_ring(it):
    m = metal('#efe6cf', 0.2)
    tk.finger(it, m, 0.0068, 1.6, 0.4)
    for k in (-1, 1):
        for i in range(6):
            a = math.radians(64 - 17 * i)
            it.add(tk.leaf((k * 0.018, RR + 0.02 - 0.003 * i, 0.002 * (i % 2)), (k * math.cos(a), math.sin(a), 0), 0.09 - 0.0075 * i, 0.0088, 0.003, -k * 0.16), m, 0.6)
    tk.stone(it, 'drop', '#a8dcf8', 0.024, 0.5, h=0.014, sides=8)
    tk.prongs(it, m, 0.02, 4, tall=0.024)


@made('hushband', 0.145, **RING)
def hushband(it):
    m = paint('#222228', 'metal', rough=0.62, edge=0.35)
    n = 22
    o = lathe([(RR - 0.004, -0.013), (RR + 0.009, -0.011), (RR + 0.012, 0), (RR + 0.009, 0.011), (RR - 0.004, 0.013), (RR - 0.007, 0), (RR - 0.004, -0.013)], rot=(math.pi / 2, 0, 0), seg=n)
    it.add(kit.shade_flat(o), m, 2.0)
    it.add(ball((0, RR + 0.0105, 0), 0.0135, sq=(0.45, 0.3, 0.95), sub=2), paint('#a9adb8', 'gem', emit=0.35, rough=0.1), 0.7)


@made('stargazers_ring', 0.155, **RING)
def stargazers_ring(it):
    g, sv = gold(), silver()
    tk.finger(it, paint('#1c3fae', 'gem', rough=0.16), 0.0105, 2.0, 0.45)
    for z in (-0.0205, 0.0205):
        it.add(ring((0, 0, z), RR + 0.004, 0.0046, rot=(math.pi / 2, 0, 0), seg=56), g, 0.8)
    for i, s in enumerate(('star', 'marsh', 'spell', 'coil', 'star', 'web')):
        tk.engrave(it, sv, s, (0.55 + 0.42 * (i // 2)) * (-1) ** i, 0.014, 0.0045)
    tk.bezel(it, g, 0.031)
    for i in range(6):
        a = i / 6 * 6.283
        it.add(kit.shade_flat(tube([(0, RR + 0.024, 0), (math.cos(a) * 0.046, RR + 0.034, math.sin(a) * 0.046)], [0.0135, 0.0008], seg=4, samples=2)), paint('#2a6bff', 'gem', emit=1.0, rough=0.08), 0.6)
    tk.stone(it, 'brilliant', '#3a78ff', 0.024, 1.3, h=0.014, sides=6, clear=0.25)


@made('manawell_ring', 0.15, **RING)
def manawell_ring(it):
    sv = silver()
    n = 40
    for k in (-1, 1):  # the band parts in two round the stone
        pts = []
        for i in range(n + 1):
            a = i / n * 6.283
            up = max(0, math.cos(a)) ** 3
            pts.append((math.sin(a) * RR, math.cos(a) * (RR + 0.012 * up), k * (0.003 + 0.036 * up)))
        it.add(tube(pts, 0.0078, seg=10, samples=1), sv, 1.2)
    c = (0, RR + 0.018, 0)
    it.add(ball(c, 0.0315, sub=3), paint('#1f8cff', 'glow', emit=1.3, vary=0.2), 1.0)
    it.ghost(ball(c, 0.0345, sub=3), '#9fd4ff', top='#ffffff', alpha=0.28)


@made('bulwark_signet', 0.15, turn=(0.1, 0, 0.4), fill=0.9)
def bulwark_signet(it):
    st, br = metal('#8c929a', 0.34), metal('bronze', 0.36)
    tk.finger(it, st, 0.0125, 1.8, 0.4)
    def sh(u, v, k=1.0):
        s = (u - 0.5) * 2
        w = 0.05 * k * (1 if v < 0.45 else math.sqrt(max(0, 1 - ((v - 0.45) / 0.55) ** 2)))
        return (s * w, RR + 0.052 * k - 0.112 * k * v + 0.004 * (1 - abs(s)), 0.021 + 0.013 * (1 - s * s))
    it.add(slab(sh, lambda u, v: 0.014, nu=14, nv=18), st, 1.4)
    rim = [sh(0, i / 12 * 0.98) for i in range(13)] + [sh(1, 0.98 - i / 12 * 0.98) for i in range(13)]
    it.add(tube(rim + [rim[0]], 0.0052, seg=7, samples=1), br, 0.9)
    it.add(slab(lambda u, v: add(sh(0.5 + (u - 0.5) * 0.24, 0.06 + 0.84 * v), (0, 0, 0.008)), lambda u, v: 0.006, nu=3, nv=12), br, 0.6)
    it.add(slab(lambda u, v: add(sh(0.05 + 0.9 * u, 0.3 + 0.13 * v), (0, 0, 0.008)), lambda u, v: 0.006, nu=12, nv=3), br, 0.6)


@made('zephyr_loop', 0.15, **RING)
def zephyr_loop(it):
    m = metal('#d3d9da', 0.2)
    for s in (0, 1):  # two ribbons drifting apart and together
        pts = []
        for i in range(73):
            a = i / 72 * 6.283
            q = a * 3 + s * math.pi
            up = 1 + 0.9 * max(0, math.cos(a))
            pts.append((math.sin(a) * (RR + math.cos(q) * 0.008 * up), math.cos(a) * (RR + math.cos(q) * 0.008 * up), math.sin(q) * 0.013 * up))
        it.add(tube(pts, 0.0068, seg=8, sq=1.7, samples=1), m, 1.3)
    tk.stone(it, 'oval', '#9ff0c0', 0.027, 0.55, h=0.006, sq=(1.25, 0.9), sides=10)
    tk.prongs(it, m, 0.029, 4, 0.004, tall=0.026)


@made('cutthroat_ring', 0.15, **RING)
def cutthroat_ring(it):
    st, br = metal('#3b3c44', 0.38), metal('bronze', 0.32)
    tk.finger(it, st, 0.0115, 1.8, 0.6, facets=8)
    for k in (-1, 1):
        for i in range(5):
            a = k * (0.5 + 0.3 * i)
            it.add(spike(on_ring(a, 0.008), (math.sin(a) + k * 0.2, math.cos(a), 0), 0.034 - 0.004 * i, 0.0068, 5), br, 0.35)
    tk.bezel(it, st, 0.034, sides=8)
    for i in range(8):
        a = i / 8 * 6.283
        it.add(spike((math.cos(a) * 0.038, RR + 0.016, math.sin(a) * 0.038), (math.cos(a), 0.5, math.sin(a)), 0.022, 0.0055, 5), br, 0.3)
    tk.stone(it, 'round', '#8a0812', 0.033, 0.35, clear=0.2)


@made('oxblood_band', 0.15, **RING)
def oxblood_band(it):
    br, iron = metal('#a06a34', 0.42), metal('#56575e', 0.45)
    o = lathe([(RR - 0.008, -0.026), (RR + 0.013, -0.026), (RR + 0.016, -0.012), (RR + 0.016, 0.012), (RR + 0.013, 0.026), (RR - 0.008, 0.026), (RR - 0.008, -0.026)], rot=(math.pi / 2, 0, 0), seg=56)
    kit.noise_displace(o, 0.002, 0.014, seed=5)
    it.add(o, br, 2.0)
    for z in (-0.021, 0.021):
        it.add(ring((0, 0, z), RR + 0.014, 0.0046, rot=(math.pi / 2, 0, 0), seg=48, flat=1.5), iron, 0.7)
    for k in (-1, 1):
        it.add(box((k * 0.052, RR - 0.002, 0), (0.028, 0.034, 0.058), rot=(0, 0, -k * 0.5), bevel=0.004), iron, 0.6)
    it.add(box((0, RR + 0.018, 0), (0.082, 0.02, 0.062), bevel=0.005), iron, 0.8)
    it.add(box((0, RR + 0.028, 0), (0.066, 0.014, 0.047), bevel=0.004), paint('#7c1a18', 'gem', rough=0.24, vary=0.16), 0.9)


@made('quickfinger_ring', 0.15, **RING)
def quickfinger_ring(it):
    magic.ring_band(it, metal('#b98d3e', 0.36), RR, 2, 0.0062, 9)
    magic.ring_band(it, silver(), RR, 1, 0.0058, 9.0)
    for k in (-1, 1):
        for i in range(3):
            a = k * (0.42 + 0.3 * i)
            it.add(tk.leaf(on_ring(a, 0.004, 0.008), (k * 0.8, 0.8 - 0.3 * i, 0), 0.022, 0.0058, 0.002, 0.3 * k), metal('#8a9a52', 0.4), 0.3)
    m = metal('#b98d3e', 0.36)
    tk.bezel(it, m, 0.025, 0.002, (1.25, 0.95), height=0.014, wall=0.0036)
    tk.stone(it, 'oval', '#ffd21c', 0.0265, 0.7, h=0.004, sq=(1.25, 0.95), sides=12)


@made('scholars_ring', 0.15, **RING)
def scholars_ring(it):
    g = gold(0.2)
    tk.finger(it, g, 0.0072, 1.9, 0.55)
    for i in range(3):
        for k in (-1, 1):
            tk.engrave(it, metal('#7a5418'), 'swirl', k * (0.5 + 0.34 * i), 0.0135, -0.002)
    tk.bezel(it, g, 0.031, sides=8)
    it.add(kit.shade_flat(lathe([(0, 0.006), (0.034, 0.006), (0.034, -0.004), (0, -0.004)], c=(0, RR + 0.018, 0), seg=8)), paint('#1a2f78', 'stone', rough=0.3), 0.7)
    tk.stone(it, 'brilliant', '#2f62ff', 0.024, 0.9, h=0.012, sides=8)


# ---------------------------------------------------------------- amulets

AMU = dict(turn=(0, 0, 0.3), fill=0.92)


@made('tumblers_charm', 0.24, **AMU)
def tumblers_charm(it):
    sv = silver()
    tk.necklace(it, sv, 0.082, r=0.0028)
    for k in range(5):  # ribbons of wind making an open hoop
        a0 = k / 5 * 6.283
        pts = [(math.cos(a0 + t * 2.3) * (0.05 + 0.034 * t), math.sin(a0 + t * 2.3) * (0.05 + 0.034 * t), 0.01 * math.sin(t * 6 + k)) for t in [i / 10 for i in range(11)]]
        it.add(tube(pts, [0.0072 * (1 - (i / 10) ** 3) + 0.0008 for i in range(11)], seg=8, sq=0.6, samples=2), sv, 0.8)
    o = lathe([(0.012, 0.006), (0.036, 0.007), (0.042, 0), (0.036, -0.007), (0.012, -0.006), (0.012, 0.006)], rot=(math.pi / 2, 0, 0), seg=36)
    it.add(o, paint('#a9dcc0', 'gem', emit=0.2, rough=0.16), 1.0)


@made('tincture_locket', 0.24, ghost_share=0.2, **AMU)
def tincture_locket(it):
    br = metal('#b0803c', 0.36)
    tk.necklace(it, metal('#46423e', 0.45), 0.088, r=0.0042)
    for z in (-0.014, 0.014):
        it.add(ring((0, 0, z), 0.074, 0.0062, rot=(math.pi / 2, 0, 0), seg=6), br, 0.7)
    for i in range(6):
        a = i / 6 * 6.283
        it.add(limb((math.cos(a) * 0.074, math.sin(a) * 0.074, -0.016), (math.cos(a) * 0.074, math.sin(a) * 0.074, 0.016), 0.0085, 0.0085, seg=8), br, 0.4)
        it.add(tube([(math.cos(a) * 0.07, math.sin(a) * 0.07, 0), (math.cos(a) * 0.036, math.sin(a) * 0.036 - 0.005, 0)], 0.0032, seg=6, samples=1), br, 0.25)
    it.add(ball((0, -0.012, 0), 0.029, sq=(1, 0.92, 0.8), sub=3), paint('#7ff02a', 'glow', emit=1.0, vary=0.2), 0.9)
    it.add(kit.join([ball((math.sin(i * 2.1) * 0.02, -0.026 + 0.0055 * i, 0.0215 - 0.0006 * i), 0.0032, sub=1) for i in range(6)], 'b'), glow('#efffd0', 2.4), 0.2)
    it.ghost(lathe([(0, -0.046), (0.024, -0.038), (0.0345, -0.012), (0.022, 0.014), (0.011, 0.022), (0.011, 0.042)], seg=22), '#d8ffc0', alpha=0.3)
    it.add(limb((0, 0.034, 0), (0, 0.056, 0), 0.0105, 0.012, seg=12), paint('#7a5636', 'wood'), 0.4)


@made('fadestone_ward', 0.24, **AMU)
def fadestone_ward(it):
    sv = silver(0.3)
    tk.necklace(it, sv, 0.088, r=0.0028)
    tk.disc(it, paint('#4c525c', 'stone', edge=0.6), 0.078, 0.013, sv, 8, 0.0052)
    lines = []
    for i in range(16):
        a = i / 16 * 6.283
        for r0, r1 in ((0.034, 0.046), (0.05, 0.058), (0.0615, 0.066)):
            if i % 2 == 0 or r0 < 0.05:
                lines.append(tube([(math.cos(a) * r0, math.sin(a) * r0, 0.0072), (math.cos(a) * r1, math.sin(a) * r1, 0.0072)], 0.0018, seg=5, samples=1))
    it.add(kit.join(lines, 'rays'), sv, 0)
    tk.jewel(it, '#dfe4ea', (0, 0, 0.008), 0.026, 6, 0.4)
    it.add(ring((0, 0, 0.007), 0.0285, 0.0036, rot=(math.pi / 2, 0, 0), seg=6), sv, 0.4)


@made('vowkeeper_medal', 0.24, **AMU)
def vowkeeper_medal(it):
    g = gold()
    tk.necklace(it, g, 0.098, style='braid', r=0.0034)
    tk.disc(it, g, 0.062, 0.012)
    for i in range(12):
        a = i / 12 * 6.283
        it.add(ring((math.cos(a) * 0.072, math.sin(a) * 0.072, 0), 0.0155, 0.0048, rot=(math.pi / 2, 0, 0), seg=14), g, 0.4)
    ivory = paint('#f5ecd6', 'bone', edge=0.5)
    for i in range(16):
        a = i / 16 * 6.283
        L = 0.054 if i % 2 == 0 else 0.038
        it.add(kit.shade_flat(tube([(0, 0, 0.007), (math.cos(a) * L, math.sin(a) * L, 0.007)], [0.0105, 0.0006], seg=4, samples=1)), ivory, 0.35)
    it.add(ball((0, 0, 0.009), 0.0165, sq=(1, 1, 0.6), sub=2), ivory, 0.6)


@made('kindred_tear', 0.25, **AMU)
def kindred_tear(it):
    sv = silver()
    tk.necklace(it, sv, 0.105, style='beads', r=0.0026)
    for k in (-1, 1):
        for w, r in ((1.0, 0.0062), (0.74, 0.0036)):
            it.add(tube([(0, 0.098, 0), (k * 0.045 * w, 0.066, 0), (k * 0.064 * w, 0.0, 0), (k * 0.05 * w, -0.062, 0), (k * 0.018, -0.082, 0)], [r, r, r * 1.15, r, r * 0.6], seg=8, samples=6), sv, 0.8)
        it.add(tube([(k * 0.018, -0.082, 0), (k * 0.034, -0.1, 0), (k * 0.02, -0.108, 0)], [0.0045, 0.0045, 0.002], seg=7), sv, 0.3)
    it.add(ball((0, -0.09, 0), 0.0085, sub=2), sv, 0.3)
    drop = lambda k: kit.transform(lathe([(0, 0.058 * k), (0.008 * k, 0.034 * k), (0.026 * k, -0.004 * k), (0.03 * k, -0.02 * k), (0.02 * k, -0.04 * k), (0, -0.048 * k)], c=(0, 0.0, 0), seg=20), scale=(1, 1, 0.7))
    it.add(drop(0.9), paint('#8fd0ff', 'glow', emit=0.9, vary=0.16), 0.9)
    it.ghost(drop(1.08), '#d0ecff', top='#ffffff', alpha=0.35)


@made('tidecrescent_pendant', 0.24, **AMU)
def tidecrescent_pendant(it):
    pt = metal('#dfe3e8', 0.14)
    tk.necklace(it, pt, 0.086, r=0.0026)
    for k in (0, math.pi):
        n = 18
        pts = [(math.cos(k + a) * 0.068 + math.cos(k + 2.2) * 0.006, math.sin(k + a) * 0.068 + math.sin(k + 2.2) * 0.006, 0.006 * math.cos(a)) for a in [-0.3 + i / n * 4.0 for i in range(n + 1)]]
        it.add(tube(pts, [0.0008 + 0.0145 * math.sin((i / n) ** 0.8 * math.pi) for i in range(n + 1)], seg=9, sq=0.6, samples=2), pt, 1.1)
    drop = lambda k: kit.transform(lathe([(0, 0.044 * k), (0.012 * k, 0.018 * k), (0.026 * k, -0.01 * k), (0.018 * k, -0.03 * k), (0, -0.036 * k)], seg=8), scale=(1, 1, 0.75))
    it.add(kit.shade_flat(drop(0.95)), paint('#1470ff', 'glow', emit=1.4), 0.9)
    it.ghost(kit.shade_flat(drop(1.08)), '#80c0ff', top='#ffffff', alpha=0.3, flat=True)


@made('turnabout_mirror', 0.24, **AMU)
def turnabout_mirror(it):
    ch, br, st = paint('#c6d2de', 'metal', rough=0.14, grain=0, vary=0.12, wash=0.6), metal('bronze', 0.36), metal('#8c929a', 0.34)
    tk.necklace(it, st, 0.086, r=0.0042)
    def sh(u, v, k=1.0, z=0.0):
        s = (u - 0.5) * 2
        w = 0.066 * (1 if v < 0.4 else math.sqrt(max(0, 1 - ((v - 0.4) / 0.6) ** 2)))
        return (s * w * k, (0.07 - 0.155 * v) * k - 0.004 * (1 - k), 0.006 * (1 - s * s) + z)
    it.add(slab(lambda u, v: sh(u, v), lambda u, v: 0.012, nu=16, nv=20), br, 1.0)
    it.add(slab(lambda u, v: sh(u, v, 0.8, 0.006), lambda u, v: 0.009, nu=16, nv=20), ch, 1.2)
    rim = [sh(0, i / 14 * 0.99, 1.0, 0.002) for i in range(15)] + [sh(1, 0.99 - i / 14 * 0.99, 1.0, 0.002) for i in range(15)]
    it.add(tube(rim + [rim[0]], 0.0062, seg=7, samples=1), br, 1.0)
    for i in range(1, 29, 2):
        it.add(ball(add(lerp(rim[i], (0, 0, 0), 0.09), (0, 0, 0.0065)), 0.0032, sub=1), metal('#6b451c'), 0)


@made('oakheart_amulet', 0.24, **AMU)
def oakheart_amulet(it):
    g, br = metal('#c69a42', 0.4), metal('#8f6430', 0.42)
    tk.necklace(it, br, 0.09, r=0.0036)
    for s in (0, 1):
        it.add(tube([(math.cos(a) * (0.066 + 0.005 * math.cos(a * 7 + s * 3.14)), math.sin(a) * (0.066 + 0.005 * math.cos(a * 7 + s * 3.14)), 0.005 * math.sin(a * 7 + s * 3.14)) for a in [i / 56 * 6.283 for i in range(57)]], 0.0042, seg=7, samples=1), br, 0.7)
    for i in range(12):
        a = i / 12 * 6.283 + 0.13
        d = (math.cos(a) * 0.55 - math.sin(a), math.sin(a) * 0.55 + math.cos(a), 0) if i < 6 else (math.cos(a) * 0.55 + math.sin(a), math.sin(a) * 0.55 - math.cos(a), 0)
        b = (math.cos(a) * 0.062, math.sin(a) * 0.062, 0.004)
        it.add(tk.leaf(b, d, 0.036, 0.0092, 0.004, 0.12), g, 0.45)
        for s in (0.35, 0.65):
            p = add(b, mul(kit.norm(d), 0.036 * s))
            it.add(ball(add(p, (0, 0, 0.004)), 0.0068, sq=(1, 1, 0.45), sub=1), g, 0.15)
    it.add(tk.heart(0.044, 0.004, 0.42), paint('#e0101c', 'gem', emit=0.7, rough=0.08), 1.2)
    it.ghost(tk.heart(0.0465, 0.004, 0.44), '#ff8a8a', top='#ffffff', alpha=0.2, flat=True)


# ---------------------------------------------------------------- wands

WAND = dict(turn=TILT, fill=0.95)


@made('drippers_wand', 0.32, **WAND)
def drippers_wand(it):
    m = paint('#5a5638', 'metal', rough=0.55, vary=0.18)
    tk.wand(it, m, 0.24, 0.0115, 0.85, butt=metal('#7a6a3a', 0.5))
    rnd = random.Random(2)
    it.add(kit.join([ball((math.cos(a) * 0.0115, y, math.sin(a) * 0.0115), rnd.uniform(0.003, 0.0062), sub=1) for a, y in [(rnd.uniform(0, 6.28), rnd.uniform(0.03, 0.23)) for _ in range(44)]], 'pits'), paint('#8aa03a', 'metal', rough=0.5), 0)
    tk.bands(it, metal('#8f7a3c', 0.45), (0.05, 0.22), 0.0155)
    g = tube([(0, 0.235, 0), (0, 0.262, 0), (0, 0.29, 0), (0, 0.318, 0)], [0.0115, 0.021, 0.0165, 0.002], seg=14, samples=5)
    it.add(g, paint('#58ff1e', 'glow', emit=0.9, vary=0.2), 1.0)
    for x, y, r in ((0.019, 0.25, 0.0062), (0.023, 0.232, 0.0045), (-0.016, 0.244, 0.0052)):
        it.add(ball((x, y, 0.004), r, sq=(0.8, 1.5, 0.8), sub=2), glow('#7cff3a', 1.4), 0.3)
    it.ghost(tube([(0, 0.235, 0), (0, 0.262, 0), (0, 0.29, 0), (0, 0.322, 0)], [0.0135, 0.0245, 0.019, 0.0025], seg=14, samples=4), '#c0ff90', top='#ffffff', alpha=0.3)


@made('sweetheart_wand', 0.32, **WAND)
def sweetheart_wand(it):
    tk.wand(it, paint('#7c2f2a', 'wood', rough=0.3), 0.25, 0.0095, 0.7, butt=silver())
    for ph in (0, math.pi):
        it.add(tk.helix(0.04, 0.24, 0.0118, 3.2, 0.0026, 0.0095, ph), silver(), 0.9)
    for k in (-1, 1):
        it.add(tube([(0, 0.236, 0), (k * 0.026, 0.248, 0), (k * 0.034, 0.274, 0), (k * 0.02, 0.268, 0)], [0.0045, 0.004, 0.0032, 0.0022], seg=7, samples=4), silver(), 0.5)
    h = tk.heart(0.033, 0, 0.6)
    kit.transform(h, at=(0, 0.286, 0))
    it.add(h, paint('#ff2f92', 'gem', emit=0.9, rough=0.08), 1.2)


@made('borers_wand', 0.32, **WAND)
def borers_wand(it):
    tk.wand(it, paint('#85888c', 'stone', edge=0.6), 0.23, 0.0125, 1.0, butt=metal('#5b5d64', 0.45))
    it.add(tk.helix(0.09, 0.232, 0.0148, 4.5, 0.0052), metal('bronze', 0.38), 1.2)
    tk.bands(it, metal('#5b5d64', 0.45), (0.03, 0.078, 0.232), 0.0175, 0.0065)
    it.add(kit.shade_flat(lathe([(0, 0.0), (0.024, 0.0), (0.026, 0.012), (0.017, 0.038), (0.007, 0.062), (0, 0.066)], c=(0, 0.236, 0), seg=6)), metal('#a4a9b0', 0.3), 1.0)


@made('cinder_wand', 0.32, **WAND)
def cinder_wand(it):
    o_m = paint('#5a2418', 'wood', edge=0.4)
    path = [(0, 0, 0), (0.004, 0.08, 0), (-0.004, 0.16, 0), (0, 0.24, 0)]
    o = tube(path, [0.012, 0.0105, 0.0098, 0.0092], seg=12, samples=8)
    lines = [[(math.cos(a + 0.4 * (-1) ** j) * 0.02, 0.17 + 0.014 * j, math.sin(a + 0.4 * (-1) ** j) * 0.02) for j in range(5)] for a in (0.4, 1.9, 3.4, 5.0)]
    v = surface.veins(o, lines, 0.0018, 0.003)
    it.add(o, o_m, 1.4)
    it.add(v, glow('#ff6a1a', 3.2), 0)
    it.add(coil((0.003, 0.05, 0), (0, 0.13, 0), 0.0118, 6, 0.0022), metal('copper', 0.32), 0.7)
    for i in range(4):
        a = i * 1.571 + 0.5
        it.add(tube([(0, 0.232, 0), (math.cos(a) * 0.017, 0.25, math.sin(a) * 0.017), (math.cos(a) * 0.012, 0.272, math.sin(a) * 0.012)], [0.005, 0.0038, 0.0006], seg=6), metal('copper', 0.32), 0.35)
    it.add(tube([(0, 0.244, 0), (0.006, 0.268, 0), (-0.005, 0.296, 0.002), (0.004, 0.33, 0)], [0.008, 0.0165, 0.0105, 0.0005], seg=8, samples=4), glow('#ff9a20', 1.6), 1.0)
    it.add(lathe([(0, -0.012), (0.013, -0.01), (0.016, 0), (0.012, 0.01), (0, 0.01)], seg=14), metal('copper', 0.32), 0.5)


@made('snowstar_wand', 0.32, **WAND)
def snowstar_wand(it):
    tk.wand(it, metal('#c3d2de', 0.28), 0.25, 0.0095, 0.75, butt=metal('#e6eef5', 0.2))
    rnd = random.Random(8)
    it.add(kit.join([crystal((math.cos(a) * 0.007, y, math.sin(a) * 0.007), (math.cos(a), 0.9, math.sin(a)), rnd.uniform(0.014, 0.028), 0.0052, 5) for a, y in [(i * 2.4, 0.07 + 0.0085 * i) for i in range(19)]], 'rime'), paint('#bfe6f8', 'paint', rough=0.2, edge=0.8), 1.4)
    c = (0, 0.29, 0)
    m = glow('#9fe9ff', 1.1)
    for i in range(6):
        a = i / 6 * 6.283 + math.pi / 6
        d = (math.cos(a), math.sin(a), 0)
        it.add(crystal(c, d, 0.05, 0.0075, 4, 0.5), m, 0.5)
        for s in (-0.75, 0.75):
            it.add(crystal(add(c, mul(d, 0.026)), (math.cos(a + s), math.sin(a + s), 0), 0.02, 0.0042, 4, 0.5), m, 0.2)
    it.add(cut_gem(c, 0.0135, 1, 6, rot=(math.pi / 2, 0, 0)), glow('#ffffff', 1.2), 0.4)


@made('daybreak_wand', 0.32, **WAND)
def daybreak_wand(it):
    tk.wand(it, paint('#efe6cf', 'bone', edge=0.4), 0.245, 0.0098, 0.8, butt=gold())
    g = gold()
    tk.bands(it, g, (0.04, 0.09, 0.14, 0.19, 0.235), 0.0135, 0.004)
    for y, L in ((0.09, 0.011), (0.19, 0.011), (0.238, 0.022)):
        for i in range(10):
            a = i / 10 * 6.283
            it.add(spike((math.cos(a) * 0.012, y, math.sin(a) * 0.012), (math.cos(a), 0.35, math.sin(a)), L, 0.0032, 5), g, 0.18)
    c = (0, 0.283, 0)
    mk = lambda k: kit.shade_flat(lathe([(0, 0.038 * k), (0.021 * k, 0.012 * k), (0.021 * k, 0.004 * k), (0, -0.036 * k)], c=c, seg=6))
    it.add(mk(0.92), glow('#fff0c8', 2.0), 1.0)
    it.ghost(mk(1.08), '#fff8e6', top='#ffffff', alpha=0.35, flat=True)


@made('splinterthought_wand', 0.33, **WAND)
def splinterthought_wand(it):
    path = [(0, 0, 0), (0.012, 0.05, 0.004), (-0.011, 0.105, -0.006), (0.01, 0.16, 0.006), (0, 0.225, 0)]
    tk.wand(it, paint('#3b2519', 'wood', edge=0.6), path=path, r=0.0095, taper=0.8)
    it.add(tube([add(kit.F(p), (math.cos(i * 0.85) * 0.0105, 0, math.sin(i * 0.85) * 0.0105)) for i, p in enumerate(kit._spline([kit.V(q) for q in path], 8))], 0.0034, seg=6, samples=2), metal('#9aa0a8', 0.36), 0.9)
    c = (0, 0.285, 0)
    for k in (-1, 1):
        it.add(tube([(0, 0.222, 0), (k * 0.026, 0.238, 0), (k * 0.034, 0.262, 0)], [0.006, 0.0045, 0.001], seg=7), metal('#9aa0a8', 0.36), 0.4)
    it.add(ball(c, 0.0145, sub=3), glow('#ff3ae0', 2.0), 0.7)
    for R, tilt, col in ((0.026, (0.5, 0, 0.3), '#c86aff'), (0.037, (1.1, 0, -0.4), '#ff6ad0'), (0.047, (1.5, 0, 0.2), '#a24aff')):
        it.add(kit.shade_flat(ring(c, R, 0.0036, rot=tilt, seg=14, rseg=4)), paint(col, 'gem', emit=1.2, rough=0.1), 0.7)


@made('locksteel_wand', 0.31, **WAND)
def locksteel_wand(it):
    tk.wand(it, metal('#5c6068', 0.5), 0.24, 0.0125, 1.0, seg=6, facets=True)
    br = metal('#b99866', 0.36)
    for y in (0.012, 0.075, 0.14, 0.205):
        it.add(kit.shade_flat(lathe([(0, -0.009), (0.0185, -0.009), (0.0185, 0.009), (0, 0.009)], c=(0, y, 0), seg=6)), br, 0.5)
        it.add(box((0, y, 0.018), (0.012, 0.024, 0.008), bevel=0.0015), br, 0.3)
    for i in range(3):
        a = i * 2.094
        it.add(tube([(math.cos(a) * 0.012, 0.235, math.sin(a) * 0.012), (math.cos(a) * 0.0215, 0.252, math.sin(a) * 0.0215), (math.cos(a) * 0.0215, 0.28, math.sin(a) * 0.0215)], 0.0042, seg=4, samples=1), br, 0.4)
    it.add(crystal((0, 0.238, 0), (0, 1, 0), 0.072, 0.0175, 6, 0.25), paint('#b8862a', 'gem', emit=0.45, rough=0.2), 1.0)


@made('turncoat_wand', 0.32, **WAND)
def turncoat_wand(it):
    cols = ('#7a2ab8', '#1fa8a0', '#e0ac2c')
    for k in range(3):  # three woods grown together, each its own colour
        pts = [(math.cos(k * 2.094 + t * 9) * (0.0085 + 0.006 * math.sin(t * 7)) + 0.014 * math.sin(t * 6), 0.245 * t, math.sin(k * 2.094 + t * 9) * (0.0085 + 0.006 * math.sin(t * 7))) for t in [i / 24 for i in range(25)]]
        it.add(tube(pts, [0.0088 - 0.0025 * i / 24 for i in range(25)], seg=8, samples=2), paint(cols[k], 'paint', edge=0.6, vary=0.12), 1.0)
    e = (0.014 * math.sin(6), 0.245, 0)
    for i, (d, L, col) in enumerate((((0.2, 1, 0), 0.075, '#c48aff'), ((-0.7, 1, 0.3), 0.05, '#5ae0d8'), ((0.9, 0.8, -0.2), 0.045, '#ffd860'), ((0.1, 0.9, 0.8), 0.04, '#ff8ac8'))):
        it.add(crystal(add(e, (0, -0.008, 0)), d, L, 0.0125, 5, 0.4), paint(col, 'gem', emit=0.7, rough=0.08), 0.6)


@made('slipsilver_wand', 0.31, **WAND)
def slipsilver_wand(it):
    n = 26
    o = tube([(0.006 * math.sin(i * 0.5), 0.255 * i / n, 0) for i in range(n + 1)], [(0.0135 - 0.0065 * i / n) * (1 + 0.24 * math.sin(i * 1.15)) for i in range(n + 1)], seg=16, samples=4)
    chrome = paint('#b4bcc8', 'metal', rough=0.24, grain=0.1, vary=0.08, wash=1.0, edge=0.9, metal=0.55)
    it.add(o, chrome, 2.0)
    it.add(ball((0.006 * math.sin(13), 0.268, 0), 0.0185, sub=3), paint('#a9bcd4', 'gem', rough=0.12, emit=0.05), 1.0)
    it.add(ball((0, -0.004, 0), 0.0165, sq=(1, 0.8, 1), sub=3), chrome, 0.7)


@made('rootgrown_wand', 0.32, **WAND)
def rootgrown_wand(it):
    bark, moss, green = paint('#3d2c1e', 'wood', wash=1.0, edge=0.6), paint('#5f7a32', 'fur', edge=0.6), paint('#6fae3a', 'cloth', edge=0.6)
    for k in range(3):
        pts = [(math.cos(k * 2.094 + t * 7) * 0.0085 * (1 + 0.4 * t), 0.24 * t, math.sin(k * 2.094 + t * 7) * 0.0085 * (1 + 0.4 * t)) for t in [i / 18 for i in range(19)]]
        a = k * 2.094 + 7
        pts += [(math.cos(a) * 0.024, 0.258, math.sin(a) * 0.024), (math.cos(a + 0.5) * 0.024, 0.288, math.sin(a + 0.5) * 0.024), (math.cos(a + 0.9) * 0.012, 0.31, math.sin(a + 0.9) * 0.012)]
        o = tube(pts, [0.0085] * 16 + [0.0075, 0.0068, 0.006, 0.0052, 0.004, 0.0008], seg=8, samples=3)
        kit.noise_displace(o, 0.0018, 0.012, seed=k)
        it.add(o, bark, 1.1)
    rnd = random.Random(5)
    it.add(kit.join([ball((math.cos(a) * 0.0145, y, math.sin(a) * 0.0145), rnd.uniform(0.004, 0.007), sub=1) for a, y in [(rnd.uniform(0, 6.28), rnd.uniform(0.02, 0.2)) for _ in range(26)]], 'moss'), moss, 0)
    for i in range(8):
        a, y = i * 2.2, 0.05 + 0.024 * i
        it.add(spike((math.cos(a) * 0.014, y, math.sin(a) * 0.014), (math.cos(a), 0.7, math.sin(a)), 0.02, 0.0035, 5), green, 0.25)
    for a in (0.5, 3.2):
        it.add(tk.leaf((math.cos(a) * 0.015, 0.17, 0), (math.cos(a), 0.6, 0), 0.034, 0.0085, 0.003, 0.2), green, 0.35)
    it.add(ball((0, 0.278, 0), 0.0185, sq=(1, 1.2, 1), sub=3), paint('#4f9a78', 'gem', emit=0.3, rough=0.14), 0.8)


@made('riftseam_wand', 0.32, **WAND)
def riftseam_wand(it):
    m = paint('#2a2458', 'stone', rough=0.4, edge=0.6)
    for i, (y0, y1, x, tilt) in enumerate(((0.0, 0.07, 0.0, 0.0), (0.082, 0.13, 0.006, 0.1), (0.141, 0.182, -0.007, -0.12), (0.192, 0.222, 0.004, 0.14))):  # segments that do not touch
        o = kit.shade_flat(limb((x, y0, 0), (x + tilt * 0.05, y1, 0), 0.0125 - 0.0012 * i, 0.0115 - 0.0012 * i, seg=6, rings=3))
        it.add(o, m, 0.7)
        if i:
            it.add(ball((x * 0.5, y0 - 0.006, 0), 0.0042, sub=2), glow('#5ae8e0', 2.6), 0.25)
    c = (0, 0.272, 0)
    it.add(crystal(add(c, (0, -0.036, 0)), (0.08, 1, 0), 0.085, 0.0145, 5, 0.45), paint('#38c8c8', 'glow', emit=1.0), 0.8)
    it.ghost(crystal(add(c, (0, -0.042, 0)), (0.08, 1, 0), 0.098, 0.019, 5, 0.45), '#a06aff', top='#60fff0', alpha=0.4, glow=0.1, flat=True)
    for off, tilt in (((0.005, -0.012, 0), (0.35, 0, 0.4)), ((-0.006, 0.014, 0), (-0.4, 0, -0.3))):
        it.add(ring(add(c, off), 0.031, 0.0042, rot=tilt, seg=26, flat=1.8), metal('#7a7cb0', 0.3), 0.6)


# ---------------------------------------------------------------- oddities


@made('menagerie_box', 0.24, turn=(0.1, 0, 0.55))
def menagerie_box(it):
    w, w2, br = paint('#40281a', 'wood', edge=0.6), paint('#5d3a22', 'wood', edge=0.6), metal('#c08a3c', 0.34)
    it.add(box((0, 0.06, 0), (0.24, 0.12, 0.17), bevel=0.006), w, 1.0)
    lid = box((0, 0.15, 0.0), (0.246, 0.045, 0.176), bevel=0.008)
    kit.transform(lid, rot=(-0.09, 0, 0), pivot=(0, 0.128, -0.085))
    it.add(lid, w, 0.9)
    it.add(box((0, 0.123, 0.002), (0.225, 0.012, 0.155)), paint('#ff9a2a', 'glow', emit=1.2), 0.3)
    for x in (-1, 1):
        for z in (-1, 1):
            for y in (0.016, 0.104):
                it.add(box((x * 0.106, y, z * 0.074), (0.034, 0.034, 0.03), bevel=0.004), br, 0.35)
                it.add(ball((x * 0.106, y, z * 0.091), 0.0052, sub=1), metal('#8a5c22'), 0)
    for k in (-1, 0, 1):  # claw marks in relief
        it.add(tube([(k * 0.026 - 0.012, 0.094, 0.0865), (k * 0.026, 0.06, 0.0905), (k * 0.026 + 0.014, 0.024, 0.0865)], [0.0015, 0.0062, 0.0008], seg=6), br, 0.5)
    for x in (-0.074, 0.074):
        it.add(box((x, 0.06, 0.086), (0.036, 0.07, 0.006), bevel=0.002), w2, 0.4)
        it.add(draw('chevrons', lambda a, b, x=x: (x + a * 0.013, 0.06 + b * 0.028, 0.0895), 0.0018), br, 0)
    M = lambda x, z: (x, 0.172 + 0.09 * (z + 0.085) * 0.1, z)
    it.add(draw('swirl', lambda a, b: add(M(a * 0.06, -b * 0.05), (0, 0.003, 0)), 0.0032), br, 0)
    for k in (-1, 1):
        it.add(tube([(k * 0.12, 0.09, -0.03), (k * 0.145, 0.075, 0), (k * 0.12, 0.09, 0.03)], 0.0055, seg=7), br, 0.5)


@made('frostdial_vane', 0.26, turn=(0.2, 0, 0.5))
def frostdial_vane(it):
    br, cu = metal('#c69442', 0.32), metal('copper', 0.36)
    it.add(limb((0, 0, 0), (0, 0.12, 0), 0.042, 0.042, seg=28), cu, 1.2)
    for y in (0.004, 0.06, 0.116):
        it.add(band((0, y - 0.007, 0), (0, y + 0.007, 0), 0, 1, 0.047, 0.047, seg=28), br, 0.5)
        it.add(rivets([(math.cos(a) * 0.0475, y, math.sin(a) * 0.0475) for a in [i / 12 * 6.283 for i in range(12)]], 0.0036), metal('#8a5c22'), 0)
    it.add(ball((0, 0.13, 0), 0.036, sq=(1, 0.7, 1), sub=3), br, 0.7)
    for i in range(7):  # fan blades
        a = i / 7 * 6.283
        def fin(u, v, a=a):
            r = 0.014 + 0.088 * v
            t = a + 0.75 * v + (u - 0.5) * (0.5 + 0.35 * v)
            return (math.cos(t) * r, 0.172 + (u - 0.5) * 0.045 + 0.012 * v, math.sin(t) * r)
        it.add(sheet(fin, 6, 9, 0.0035, 'fin'), br if i % 2 else cu, 0.6)
    it.add(limb((0, 0.14, 0), (0, 0.205, 0), 0.0135, 0.0085, seg=14), br, 0.5)
    it.add(ball((0, 0.208, 0), 0.0125, sub=2), br, 0.3)
    c = (0, 0.074, 0.044)
    it.add(lathe([(0, 0.006), (0.026, 0.006), (0.026, -0.008), (0, -0.008)], c=c, rot=(math.pi / 2, 0, 0), seg=28), paint('#9fe0ff', 'glow', emit=0.7), 0.6)
    it.add(ring(c, 0.0275, 0.0052, rot=(math.pi / 2, 0, 0), seg=28), br, 0.6)
    it.add(tube([add(c, (0, 0, 0.0075)), add(c, (0.014, 0.012, 0.0075))], 0.0022, seg=5, samples=1), paint('#8a1f1a', 'paint'), 0.2)
    for i in range(9):
        t = math.radians(210 - 30 * i)
        it.add(ball(add(c, (math.cos(t) * 0.0205, math.sin(t) * 0.0205, 0.007)), 0.0018, sub=1), paint('#1c3a58', 'paint'), 0)
    for k in (-1, 1):
        it.add(tube([(k * 0.036, 0.02, 0.02), (k * 0.07, 0.03, 0.02), (k * 0.075, 0.1, 0.01), (k * 0.03, 0.136, 0.0)], 0.0062, seg=8, samples=5), cu, 0.6)


@made('squall_fan', 0.28, turn=(0.1, 0, 0.2))
def squall_fan(it):
    wood, silk = paint('#5a1d18', 'paint', rough=0.3, edge=0.5), paint('#dfeaf0', 'cloth', vary=0.04, grain=0.4)
    n, spread = 13, 1.28
    def leafp(u, v):
        a = (u - 0.5) * 2 * spread
        r = 0.105 + 0.125 * v
        z = 0.0055 * math.sin(u * (n - 1) * 2 * math.pi)
        return (math.sin(a) * r, math.cos(a) * r, z)
    it.add(sheet(leafp, 96, 12, 0.0025, 'silk'), silk, 1.8)
    for i in range(n):
        a = (i / (n - 1) - 0.5) * 2 * spread
        d = (math.sin(a), math.cos(a), 0)
        g = i in (0, n - 1)
        it.add(tube([mul(d, -0.018), mul(d, 0.11), mul(d, 0.225 if g else 0.2)], [0.0052, 0.0062, 0.0055 if g else 0.0022], seg=6, sq=0.5, samples=2), wood, 0.45 if g else 0.3)
    P = lambda x, y: add(leafp(0.5 + x * 0.5, 0.5 + y * 0.5), (0, 0, 0.0045))
    for cx, k, col in ((-0.62, 1, '#4f8fc0'), (0.0, -1, '#2f5f98'), (0.62, 1, '#4f8fc0')):
        for s in (0.5, 0.32):
            pts = [P(cx + 0.26 * k * (0.15 + 0.85 * t) * math.cos(t * 8 + cx) * s * 2, 1.7 * s * (0.15 + 0.85 * t) * math.sin(t * 8 + cx) * 0.9) for t in [i / 24 for i in range(25)]]
            it.add(tube(pts, [0.0012 + 0.0032 * i / 24 for i in range(25)], seg=5, samples=1), paint(col, 'paint'), 0)
    it.add(kit.join([tube([P(-0.95 + 0.19 * i, 0.8 + 0.12 * math.sin(i)), P(-0.86 + 0.19 * i, 0.92), P(-0.78 + 0.19 * i, 0.8)], 0.0022, seg=5) for i in range(10)], 'waves'), paint('#4f8fc0', 'paint'), 0)
    it.add(ball((0, 0, 0), 0.0095, sq=(1, 1, 1.4), sub=2), silver(), 0.4)
    it.add(tube([(0, -0.012, 0), (0.004, -0.05, 0), (0, -0.075, 0)], 0.0024, seg=6), paint('#c9d0d8', 'cloth'), 0.4)
    it.add(ball((0, -0.08, 0), 0.0095, sub=2), silver(), 0.4)
    it.add(kit.join([tube([(0, -0.084, 0), (math.cos(i * 0.9) * 0.0085, -0.11, math.sin(i * 0.9) * 0.0085), (math.cos(i * 0.9) * 0.0105, -0.145, math.sin(i * 0.9) * 0.0105)], 0.0032, seg=5) for i in range(7)], 'tassel'), paint('#d5dbe2', 'cloth', edge=0.7), 0.8)


@made('pocket_ziggurat', 0.2, turn=(0.15, 0, 0.6))
def pocket_ziggurat(it):
    st, g = paint('#a8804e', 'stone', edge=0.7, vary=0.1), gold(0.34)
    y = 0.0
    for i in range(5):
        w, h = 0.25 - 0.045 * i, 0.034
        o = box((0, y + h / 2, 0), (w, h, w), bevel=0.003)
        kit.noise_displace(o, 0.0012, 0.02, seed=i)
        it.add(o, st, 1.0)
        s = w / 2 + 0.001
        it.add(tube([(-s, y + h - 0.005, s), (s, y + h - 0.005, s), (s, y + h - 0.005, -s), (-s, y + h - 0.005, -s), (-s, y + h - 0.005, s)], 0.0032, seg=5, samples=1), g, 0.4)
        y += h
    it.add(box((0, y + 0.02, 0), (0.05, 0.04, 0.05), bevel=0.003), st, 0.6)
    it.add(kit.shade_flat(lathe([(0, 0.022), (0.036, 0.0), (0, 0.0)], c=(0, y + 0.04, 0), seg=4)), g, 0.5)
    it.add(box((0, y + 0.016, 0.0258), (0.022, 0.03, 0.004)), glow('#3cf0f0', 2.2), 0.4)
    for j in range(14):  # the stairway
        t = j / 13
        it.add(box((0, 0.006 + t * (y - 0.012), 0.137 - 0.098 * t), (0.05, 0.0135, 0.022)), st, 0.25)
    for k in (-1, 1):
        it.add(tube([(k * 0.03, 0.012, 0.142), (k * 0.03, y + 0.004, 0.04)], 0.0062, seg=4, samples=1), g, 0.4)


@made('wishless_lamp', 0.28, turn=(0.1, 0, 0.35))
def wishless_lamp(it):
    br = paint('#b08436', 'metal', rough=0.38, wash=1.0)
    body = lathe([(0, 0.0), (0.045, 0.0), (0.048, 0.008), (0.022, 0.022), (0.026, 0.03), (0.075, 0.052), (0.088, 0.078), (0.07, 0.102), (0.038, 0.114), (0.036, 0.12)], seg=40)
    kit.transform(body, scale=(1.18, 1, 0.92))
    it.add(body, br, 1.8)
    it.add(tube([(0.07, 0.066, 0), (0.115, 0.066, 0), (0.15, 0.092, 0), (0.185, 0.122, 0)], [0.036, 0.026, 0.0165, 0.0145], seg=16, samples=6, sq=0.85), br, 1.1)
    it.add(kit.aim(ring((0, 0, 0), 0.0155, 0.0042, seg=18), (0.7, 0.7, 0), (0.187, 0.124, 0)), br, 0.4)
    it.add(ball((0.186, 0.124, 0), 0.012, sub=2), glow('#ffb040', 2.6), 0.5)
    it.add(tube([(0.188, 0.125, 0), (0.196, 0.142, 0.002), (0.19, 0.156, -0.002), (0.197, 0.178, 0)], [0.007, 0.0098, 0.0062, 0.0004], seg=8), glow('#ff8a20', 2.8), 0.6)
    it.add(tube([(-0.085, 0.092, 0), (-0.13, 0.12, 0), (-0.155, 0.09, 0), (-0.135, 0.05, 0), (-0.1, 0.048, 0), (-0.108, 0.064, 0)], [0.0098, 0.0085, 0.0085, 0.0078, 0.0062, 0.005], seg=9, samples=6), br, 0.9)
    it.add(lathe([(0.042, 0.0), (0.04, 0.008), (0.026, 0.024), (0.008, 0.032), (0.0065, 0.038), (0.0125, 0.046), (0.008, 0.056), (0, 0.062)], c=(0, 0.118, 0), seg=28), br, 1.0)
    tree = surface.bvh(body)
    for i in range(10):
        a = i / 10 * 6.283
        c = (math.sin(a), 0, math.cos(a))
        place = lambda x, y, c=c, a=a: (lambda h: add(h[0], mul(h[1], 0.001)))(surface.nearest(tree, (math.sin(a + x * 0.26) * 0.11, 0.077 + y * 0.018, math.cos(a + x * 0.26) * 0.095)))
        it.add(draw('swirl' if i % 2 else 'star', place, 0.0018), metal('#5d4014'), 0)


@made('arcfork_rod', 0.3, **WAND)
def arcfork_rod(it):
    cu, br, st = metal('copper', 0.32), metal('#c69442', 0.32), metal('#a4abb4', 0.26)
    it.add(limb((0, 0, 0), (0, 0.105, 0), 0.0175, 0.0165, seg=20), paint('#1e1c1e', 'leather', rough=0.7), 1.0)
    for i in range(8):
        it.add(ring((0, 0.012 + i * 0.012, 0), 0.0178, 0.0036, seg=20), paint('#2b282b', 'leather', rough=0.7), 0.35)
    it.add(lathe([(0, 0.0), (0.024, 0.0), (0.024, 0.012), (0.018, 0.018), (0, 0.018)], c=(0, 0.105, 0), seg=20), br, 0.5)
    cer = paint('#e8e2d4', 'gem', rough=0.2)
    for i in range(6):
        y = 0.13 + 0.0165 * i
        r = 0.026 - 0.0025 * i
        it.add(ring((0, y, 0), r, 0.0062, seg=26), br if i % 2 else cu, 0.6)
        it.add(lathe([(0, -0.007), (r * 0.75, -0.007), (r * 0.62, 0.007), (0, 0.007)], c=(0, y + 0.004, 0), seg=16), cer, 0.35)
    it.add(limb((0, 0.21, 0), (0, 0.24, 0), 0.0078, 0.0068, seg=10), st, 0.4)
    for k in (-1, 1):
        it.add(tube([(0, 0.232, 0), (k * 0.024, 0.25, 0), (k * 0.026, 0.285, 0), (k * 0.016, 0.318, 0)], [0.0068, 0.0062, 0.0048, 0.0008], seg=8, samples=5), st, 0.7)
    zig = [(-0.022, 0.262, 0), (-0.01, 0.272, 0.004), (-0.003, 0.26, -0.003), (0.009, 0.274, 0.003), (0.022, 0.263, 0)]
    it.add(kit.join([tube([a, b], 0.0026, seg=5, samples=1) for a, b in zip(zig, zig[1:])] + [tube([(-0.02, 0.298, 0), (-0.004, 0.306, 0.003), (0.006, 0.296, 0), (0.02, 0.299, 0)], 0.002, seg=5, samples=1)], 'arc'), glow('#5ac8ff', 4.0), 0.7)


@made('haunted_glass', 0.32, turn=(0, 0, 0.25))
def haunted_glass(it):
    sv = metal('#a8a89c', 0.38, wash=1.0)
    sq = 1.28
    def ov(a, r, z=0.0):
        return (math.cos(a) * r, 0.1 + math.sin(a) * r * sq, z)
    b = ball((0, 0.1, -0.004), 0.088, sq=(1, sq, 0.12), sub=3)
    it.add(b, sv, 0.8)
    it.add(ball((0, 0.1, 0.004), 0.078, sq=(1, sq, 0.1), sub=4), paint('#b9aed0', 'metal', rough=0.08, grain=0, vary=0.12, emit=0.12), 1.4)
    for i in range(6):
        pts = [ov(i * 1.05 + t * 2.6, 0.012 + 0.054 * t, 0.0125 - 0.006 * t) for t in [j / 12 for j in range(13)]]
        it.add(tube(pts, [0.0006 + 0.0052 * math.sin(j / 12 * math.pi) for j in range(13)], seg=6, samples=1), paint('#e9e2ff' if i % 2 else '#7f6ab8', 'glow', emit=0.7), 0)
    it.add(tube([ov(i / 48 * 6.283, 0.084, 0.004) for i in range(49)], 0.0085, seg=8, samples=1), sv, 1.0)
    for i in range(16):
        a = i / 16 * 6.283
        d = (math.cos(a + 0.5), math.sin(a + 0.5), 0)
        it.add(tk.leaf(ov(a, 0.086, 0.004), d, 0.03 if i % 4 else 0.045, 0.0078, 0.003, 0.25), sv, 0.35)
    for s in (0, math.pi):
        it.add(tube([(math.cos(s + t * 12) * 0.0095, -0.02 - 0.14 * t, math.sin(s + t * 12) * 0.0095) for t in [i / 18 for i in range(19)]], 0.0078, seg=8, samples=2), sv, 0.8)
    it.add(ball((0, -0.168, 0), 0.017, sub=2), sv, 0.4)
    for k in (-1, 1):
        it.add(tk.leaf((0, -0.012, 0.004), (k, 0.35, 0), 0.05, 0.0095, 0.004, -0.2 * k), sv, 0.4)


@made('bottled_tempest', 0.24, turn=(0.05, 0, 0.3), ghost_share=0.3)
def bottled_tempest(it):
    R = 0.1
    sea = ball((0, 0.1, 0), R * 0.9, sub=4)
    def swell(p):
        lim = 0.128 + 0.011 * math.sin(p[0] * 60 + 1) + 0.008 * math.sin(p[2] * 70)
        return (p[0], min(p[1], lim), p[2])
    kit.deform(sea, swell)
    it.add(sea, paint('#0f3f7c', 'glow', emit=0.35, vary=0.2), 1.4)
    foam = [tube([(math.sin(a) * math.sqrt(max(0, (R * 0.905) ** 2 - (y - 0.1) ** 2)), y, math.cos(a) * math.sqrt(max(0, (R * 0.905) ** 2 - (y - 0.1) ** 2))) for a, y in [(a0 + t * 1.5, y0 + 0.014 * math.sin(t * 9 + a0)) for t in [i / 14 for i in range(15)]]], [0.0006 + 0.0036 * math.sin(i / 14 * math.pi) for i in range(15)], seg=5, samples=1) for a0, y0 in ((0, 0.06), (1.1, 0.085), (2.3, 0.055), (3.4, 0.08), (4.6, 0.062), (5.4, 0.1), (0.5, 0.11), (2.9, 0.108))]
    it.add(kit.join(foam, 'foam'), paint('#cfeeff', 'glow', emit=0.8), 0)
    it.ghost(lathe([(0, 0.0), (0.045, 0.008), (0.088, 0.05), (R, 0.1), (0.084, 0.155), (0.045, 0.19), (0.028, 0.2), (0.027, 0.235)], seg=30), '#9fe0cc', top='#e0fff6', alpha=0.28)
    rope = paint('#a88c5c', 'cloth', edge=0.7)
    for s in (-1, 1):
        for i in range(7):
            a0 = i / 7 * 6.283
            it.add(tube([(math.cos(a0 + s * t * 1.3) * (R * 1.03) * math.cos(-1.35 + 2.3 * t), 0.1 + math.sin(-1.35 + 2.3 * t) * R * 1.03, math.sin(a0 + s * t * 1.3) * R * 1.03 * math.cos(-1.35 + 2.3 * t)) for t in [j / 8 for j in range(9)]], 0.0038, seg=5, samples=2), rope, 0.4)
    it.add(ring((0, 0.186, 0), 0.054, 0.0062, seg=30), rope, 0.5)
    br = metal('bronze', 0.36)
    it.add(band((0, 0.2, 0), (0, 0.222, 0), 0, 1, 0.031, 0.031, seg=24), br, 0.6)
    it.add(limb((0, 0.222, 0), (0, 0.258, 0), 0.0235, 0.027, seg=18), paint('#8a6440', 'wood'), 0.6)


@made('crawling_sack', 0.24, turn=(0, 0, 0.3))
def crawling_sack(it):
    cl = paint('#4a3a2a', 'cloth', wash=1.0, vary=0.1)
    o = lathe([(0, 0.0), (0.075, 0.004), (0.108, 0.04), (0.11, 0.085), (0.082, 0.135), (0.036, 0.168), (0.03, 0.18), (0.05, 0.205), (0.066, 0.226)], seg=48)
    rnd = random.Random(3)
    lumps = [(rnd.uniform(0, 6.28), rnd.uniform(0.03, 0.11)) for _ in range(9)]
    for a, y in lumps:  # something moves in there
        kit.inflate(o, (math.sin(a) * 0.105, y, math.cos(a) * 0.105), 0.036, 0.012)
    def folds(p):
        a = math.atan2(p[0], p[2])
        k = kit.smoothstep(0.1, 0.17, p[1])
        s = 1 + 0.13 * k * math.sin(a * 11)
        return (p[0] * s, p[1], p[2] * s)
    kit.deform(o, folds)
    kit.solidify(o, 0.005)
    it.add(o, cl, 2.2)
    tw = paint('#b89a62', 'cloth', edge=0.7)
    for y in (0.171, 0.178, 0.185):
        it.add(ring((0, y, 0), 0.036, 0.0052, seg=28), tw, 0.5)
    for k in (-1, 1):
        it.add(tube([(k * 0.004, 0.178, 0.038), (k * 0.03, 0.16, 0.062), (k * 0.036, 0.12, 0.09)], [0.0046, 0.0044, 0.003], seg=6), tw, 0.4)
    tree = surface.bvh(o)
    P = lambda x, y: (lambda h: add(h[0], mul(h[1], 0.002)))(surface.cast(tree, (x, y, 0.4), (0, 0, -1)))
    ink = paint('#171214', 'cloth')
    legs = [tube([P(k * 0.006, 0.07 + 0.004 * i), P(k * (0.024 + 0.003 * i), 0.084 + 0.012 * (i - 1.5)), P(k * 0.042, 0.066 + 0.016 * (i - 1.5) * 1.3)], 0.0026, seg=5, samples=3) for i in range(4) for k in (-1, 1)]
    it.add(kit.join(legs, 'legs'), ink, 0.6)
    p = P(0, 0.068)
    it.add(ball(p, 0.0165, sq=(0.85, 1.1, 0.35), sub=2), ink, 0.4)
    it.add(ball(P(0, 0.09), 0.0105, sq=(0.9, 0.9, 0.35), sub=2), ink, 0.3)
    silk = paint('#eef0f2', 'cloth', edge=0.5)
    web = []
    for i in range(12):
        a, y = rnd.uniform(0, 6.28), rnd.uniform(0.09, 0.15)
        web.append(tube([surface.nearest(tree, (math.sin(a + t * 1.2) * 0.12, y - 0.05 * t + 0.018 * math.sin(t * 3.14), math.cos(a + t * 1.2) * 0.12))[0] for t in (0, 0.25, 0.5, 0.75, 1)], 0.0017, seg=4, samples=2))
    it.add(kit.join(web, 'web'), silk, 0)


@made('tremorstone_tin', 0.2, turn=(0.35, 0, 0.35))
def tremorstone_tin(it):
    pw, iron = metal('#8d9096', 0.46), metal('#55575e', 0.45)
    o = lathe([(0, 0.0), (0.09, 0.0), (0.093, 0.004), (0.093, 0.095), (0.086, 0.095), (0.086, 0.066), (0, 0.066)], seg=44)
    it.add(o, pw, 1.6)
    for y in (0.01, 0.086):
        it.add(band((0, y - 0.008, 0), (0, y + 0.008, 0), 0, 1, 0.0965, 0.0965, seg=44) if y < 0.05 else ring((0, y, 0), 0.0945, 0.0062, seg=44, flat=1.6), iron, 0.6)
    it.add(rivets([(math.sin(a) * 0.0985, y, math.cos(a) * 0.0985) for y in (0.01, 0.086) for a in [i / 18 * 6.283 for i in range(18)]], 0.0042), pw, 0)
    rnd = random.Random(4)
    st = paint('#3a3a40', 'stone', edge=0.6)
    for i in range(15):
        r = 0.066 * math.sqrt((i + 0.3) / 15)
        a = i * 2.4
        s = ball((math.cos(a) * r, 0.084 + rnd.uniform(-0.004, 0.012), math.sin(a) * r), rnd.uniform(0.02, 0.026), sq=(1, 0.8, 1), sub=2)
        kit.noise_displace(s, 0.004, 0.02, seed=i)
        c = (math.cos(a) * r, 0.09, math.sin(a) * r)
        v = surface.veins(s, [[add(c, (0.02 * math.cos(q), 0.022, 0.02 * math.sin(q))), add(c, (0.002, 0.03, 0.003)), add(c, (-0.018 * math.cos(q + 0.6), 0.02, -0.02 * math.sin(q + 0.6)))] for q in (i, i + 1.6)], 0.0026, 0.004)
        it.add(kit.shade_flat(s), st, 0.6)
        it.add(v, glow('#ff9a3a', 3.0), 0)
    lid = lathe([(0, 0.014), (0.06, 0.013), (0.094, 0.008), (0.098, 0.0), (0.098, -0.016), (0.093, -0.016), (0.093, 0.0), (0, 0.004)], seg=44)
    kit.transform(lid, rot=(-0.95, 0, 0.12), at=(0.012, 0.135, -0.085))
    it.add(lid, pw, 1.2)
    kn = lathe([(0, 0.014), (0.012, 0.012), (0.014, 0.006), (0.007, 0.0), (0, 0.0)], seg=16)
    kit.transform(kn, rot=(-0.95, 0, 0.12), at=(0.014, 0.143, -0.097))
    it.add(kn, iron, 0.3)
