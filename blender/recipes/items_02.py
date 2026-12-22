"""Staves, orbs, rings, amulets, wands and evokers."""

import math
import random

from families import magic
from families.shapes import crystal, cut_gem, spike
from lib import kit, surface
from lib.kit import add, ball, mul, ring, tube
from lib.mats import paint
from lib.prop import Prop
from recipes import recipe

TILT = (0.0, -0.75, 0.35)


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
