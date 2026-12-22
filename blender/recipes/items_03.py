"""Potions, scrolls, talismans, runes and gems."""

import math
import random

from families import magic, trinkets as tk
from families.shapes import band, blade, coil, crystal, cut_gem, hull, rivets, slab, spike
from families.signs import SIGNS, draw
from families.stones import BRILLIANT, FLATSTONE, STEP, along_edge, cut, drop, gem, glyph, lens, ngon, on_stone, rim, rounded, shard, specks, tablet
from families.trinkets import gold, silver
from lib import kit, surface
from lib.kit import add, ball, box, lathe, lerp, limb, mul, ring, sheet, tube
from lib.mats import paint
from lib.prop import Prop
from recipes import item, made, recipe


@recipe('menders_flask')
def menders_flask():
    it = Prop('menders_flask', size=0.24, turn=(0, 0, 0.3), fill=0.86, ghost_share=0.42)
    body = [(0, 0), (0.018, 0.001), (0.045, 0.02), (0.078, 0.058), (0.098, 0.1), (0.1, 0.135), (0.082, 0.165), (0.05, 0.18), (0.03, 0.195), (0.027, 0.24), (0.032, 0.25)]
    bronze = paint('bronze', 'metal', rough=0.34, edge=0.8)
    magic.flask(it, body, '#1fd9a0', glow=0.3, level=0.66, neck_r=0.028, collar=bronze, wide=1.12, deep=0.78, cork='#3c2717')

    def heart(p):  # two lobes at the shoulders
        x, y, z = p
        k = kit.smoothstep(0.08, 0.15, y) * kit.smoothstep(0.2, 0.165, y)
        return (x * (1 + 0.08 * k), y - 0.016 * k * math.exp(-(x / 0.04) ** 2) + 0.018 * k * min(1, abs(x) / 0.07), z)
    for o, *_ in it.parts[:1]:
        kit.deform(o, heart)
    kit.deform(it.ghosts[0]['obj'], heart)
    # the shoulder collar: a leafed bronze mantle with a stone
    for i in range(8):
        a = i / 8 * 2 * math.pi
        ca, sa = math.cos(a), math.sin(a)
        it.add(tube([(ca * 0.03, 0.2, sa * 0.03), (ca * 0.055, 0.187, sa * 0.047), (ca * 0.083, 0.168, sa * 0.062)], [0.012, 0.0095, 0.001], seg=8, sq=0.45, hint=(0, 1, 0), samples=4), bronze, 0.8)
    it.add(ring((0, 0.2, 0), 0.032, 0.0075, seg=32, flat=1.3), bronze, 0.8)
    it.finish()


@recipe('kindling_scroll')
def kindling_scroll():
    it = Prop('kindling_scroll', size=0.3, turn=(0.35, 0.0, 0.45), fill=0.92)
    magic.scroll(it, paper='#c9a86c', burnt=True, cord='#2e1c12', seal='#ff6a1a', seal_glow=1.3, emblem='flame')
    it.finish()


@recipe('hooded_charm')
def hooded_charm():
    it = Prop('hooded_charm', size=0.2, turn=(0.05, 0, 0.4), tris=2500)
    green = paint('#1f7a4a', 'scale', wash=0.95, edge=0.8, rough=0.35, scale=1.2)
    bronze = paint('#8a6a3a', 'metal', rough=0.42, wash_color='#1d3a2c', wash=0.9)
    # two and a half coils, then the raised neck
    pts, rad = [], []
    for i in range(44):
        t = i / 43
        a = t * 2.35 * 2 * math.pi + 1.2
        R = 0.088 - 0.034 * t
        pts.append((math.cos(a) * R, 0.018 + 0.058 * t, math.sin(a) * R))
        rad.append(0.004 + 0.018 * min(1, t * 3.2))
    e = pts[-1]
    pts += [(e[0] * 0.55, 0.105, 0.012), (0, 0.145, -0.022), (0, 0.19, -0.014), (0, 0.225, 0.012)]
    rad += [0.022, 0.021, 0.018, 0.016]
    body = tube(pts, rad, seg=16, samples=3)
    it.add(body, green, 2.2)
    belly = []
    for i in range(9):
        y = 0.128 + i * 0.0105
        belly.append(limb((-0.012, y, 0.0), (0.012, y, 0.0), 0.005, 0.005, sq=0.8))
        kit.transform(belly[-1], at=(0, 0, 0.0 if i < 2 else 0.004))

    def hood(u, v):
        s = (u - 0.5) * 2
        y = 0.128 + 0.105 * v
        w = 0.058 * math.sin(min(1, v * 1.08 + 0.05) * math.pi) ** 0.75 + 0.006
        return (s * w, y, -0.016 + 0.022 * s * s + 0.022 * v * v)
    h = sheet(hood, 24, 20, 0.007)
    kit.subdiv(h, 1)
    it.add(h, green, 1.8)
    ribs = []
    for i in range(8):  # raised belly scales across the hood
        v = 0.12 + i * 0.098
        ribs.append(tube([add(hood(0.5 + s * 0.26, v), (0, 0, 0.0055)) for s in (-1, -0.5, 0, 0.5, 1)], [0.001, 0.0036, 0.0046, 0.0036, 0.001], seg=6, samples=3))
    it.add(kit.join(ribs, 'ribs'), bronze, 0.9)
    marks = []
    tree = surface.bvh(h)
    for r in range(6):
        for k in (-1, 1):
            for j in range(3):
                v = 0.16 + r * 0.13
                p = hood(0.5 + k * (0.3 + j * 0.075), v)
                at, n = surface.nearest(tree, add(p, (0, 0, 0.02)))
                marks.append(surface.scale_plate(at, n, (k * 0.3, -1, 0), 0.0125, 0.016, 0.12))
    it.add(kit.join(marks, 'scales'), paint('#2f9a5e', 'scale', edge=0.9), 0)
    rim = [hood(0, 0.06 + 0.9 * i / 14) for i in range(15)]
    for k in (1, -1):
        it.add(tube([(k * -x, y, z) for x, y, z in rim], 0.0042, seg=6, samples=2), bronze, 0.6)
    head = kit.fuse([ball((0, 0.236, 0.016), 0.021, sq=(1, 0.72, 1.15)), ball((0, 0.23, 0.04), 0.0145, sq=(1.05, 0.62, 1.1)), ball((0.012, 0.243, 0.022), 0.008), ball((-0.012, 0.243, 0.022), 0.008)], voxel=0.0018, relax=2)
    kit.crease(head, (-0.018, 0.227, 0.05), (0.018, 0.227, 0.05), 0.004, 0.003)
    it.add(head, green, 1.4)
    amber = paint('#ffb020', 'glow', emit=1.8)
    copper = paint('copper', 'metal', rough=0.35)
    for k in (-1, 1):
        it.add(ball((k * 0.0145, 0.242, 0.031), 0.0052, sub=2), amber, 0.7)
        it.add(tube([(0, 0.226, 0.072), (k * 0.004, 0.223, 0.08), (k * 0.0075, 0.224, 0.089)], [0.0016, 0.0014, 0.0004], seg=6), copper, 0.4)
    it.add(tube([(0, 0.227, 0.05), (0, 0.226, 0.073)], 0.0018, seg=6), copper, 0.4)
    it.add(lathe([(0, 0.004), (0.103, 0.004), (0.11, 0.0), (0.108, -0.009), (0, -0.009)], seg=48), bronze, 1.0)
    it.add(ring((0, 0.258, -0.004), 0.0105, 0.0032, rot=(math.pi / 2, 0, 0), seg=18), bronze, 0.5)
    it.finish()


def metal(color, rough=0.32, **kw):
    return paint(color, 'metal', rough=rough, **kw)


def glow(color, emit=2.0):
    return paint(color, 'glow', emit=emit)


# ---------------------------------------------------------------- potions

POT = dict(turn=(0, 0, 0.3), fill=0.88, ghost_share=0.36)
SLIM = [(0, 0), (0.034, 0.002), (0.04, 0.03), (0.036, 0.13), (0.024, 0.19), (0.019, 0.215), (0.02, 0.25)]
PLUMP = [(0, 0), (0.05, 0.002), (0.088, 0.035), (0.096, 0.08), (0.076, 0.125), (0.036, 0.155), (0.027, 0.17), (0.027, 0.215), (0.031, 0.222)]
GLOBE = [(0, 0), (0.035, 0.002), (0.075, 0.03), (0.092, 0.08), (0.075, 0.13), (0.036, 0.158), (0.026, 0.17), (0.026, 0.22)]
TEAR = [(0, 0), (0.03, 0.004), (0.062, 0.035), (0.068, 0.075), (0.045, 0.14), (0.024, 0.195), (0.019, 0.225), (0.02, 0.25)]


@made('quickstep_vial', 0.24, **POT)
def quickstep_vial(it):
    top = magic.flask(it, SLIM, '#8cf01c', glow=0.9, level=0.74, neck_r=0.02, cork='#d8ccb0')
    pw = metal('#8d9096', 0.42)
    it.add(band((0, 0.192, 0), (0, 0.214, 0), 0, 1, 0.0255, 0.0235, seg=24), pw, 0.7)
    for k in (-1, 1):
        for i in range(3):
            it.add(tk.leaf((k * 0.016, 0.202, 0.0165), (k * 0.8, 0.9 - 0.7 * i, 0), 0.032, 0.0055, 0.003, 0.1 * k), pw, 0.3)
    it.add(ball((0, top + 0.026, 0), 0.0215, sq=(1, 0.6, 1), sub=2), paint('#efe4c8', 'paint', rough=0.35), 0.4)
    it.add(tube([(0.018, top + 0.014, 0.006), (0.022, top - 0.006, 0.008), (0.021, top - 0.018, 0.008)], [0.005, 0.0045, 0.0052], seg=7), paint('#efe4c8', 'paint', rough=0.35), 0.2)


@made('honeydew_amphora', 0.26, **POT)
def honeydew_amphora(it):
    br = metal('#c99a40', 0.3)
    magic.flask(it, [(0, 0), (0.022, 0.0), (0.026, 0.012), (0.06, 0.055), (0.08, 0.11), (0.07, 0.155), (0.034, 0.182), (0.026, 0.2), (0.028, 0.24), (0.034, 0.246)], '#ffb41e', glow=0.9, level=0.68, neck_r=0.03, collar=br, glass='#ffe9a8', alpha=0.28, spark='#fff2c0')
    for k in (-1, 1):
        it.add(tube([(k * 0.03, 0.225, 0), (k * 0.075, 0.23, 0), (k * 0.1, 0.19, 0), (k * 0.09, 0.145, 0), (k * 0.074, 0.13, 0)], [0.0075, 0.0072, 0.0078, 0.0072, 0.0095], seg=9, samples=6), br, 0.9)
        it.add(ball((k * 0.075, 0.232, 0), 0.009, sub=2), br, 0.2)
    it.add(lathe([(0, 0.0), (0.042, 0.0), (0.04, 0.008), (0.026, 0.014), (0, 0.014)], c=(0, -0.006, 0), seg=28), br, 0.6)


@made('lodestone_bottle', 0.24, **POT)
def lodestone_bottle(it):
    magic.flask(it, GLOBE, '#c81fc0', glow=0.55, level=0.7, neck_r=0.026, vary=0.2)
    cu = metal('copper', 0.32)
    pts = []
    for i in range(60):
        t = i / 59
        y = 0.012 + 0.15 * t
        r = 0.098 * math.sqrt(max(0.05, 1 - ((y - 0.08) / 0.092) ** 2))
        pts.append((math.cos(t * 26) * r, y, math.sin(t * 26) * r))
    it.add(tube(pts, 0.0038, seg=6, samples=2), cu, 1.4)
    for i in range(4):
        a = i * 1.571
        it.add(tube([(math.cos(a) * 0.045, 0.006, math.sin(a) * 0.045), (math.cos(a) * 0.099, 0.08, math.sin(a) * 0.099), (math.cos(a) * 0.045, 0.152, math.sin(a) * 0.045), (math.cos(a) * 0.03, 0.185, math.sin(a) * 0.03)], 0.0034, seg=6, samples=5), cu, 0.5)
    it.add(ring((0, 0.186, 0), 0.03, 0.0058, seg=26), cu, 0.5)


@made('redmist_flask', 0.24, **POT)
def redmist_flask(it):
    magic.flask(it, [(0, 0), (0.088, 0.0), (0.094, 0.01), (0.094, 0.12), (0.082, 0.138), (0.034, 0.15), (0.032, 0.2)], '#b0060e', glow=0.45, level=0.72, neck_r=0.031, sides=4, smooth=False, deep=0.72, bubbles=14, spark='#ff5a4a')
    hide, iron = paint('#4a2c1a', 'leather', edge=0.6), metal('#6a6c73', 0.42)
    w, d = 0.0685, 0.05
    for y in (0.035, 0.105):
        it.add(tube([(-w, y, d), (w, y, d), (w, y, -d), (-w, y, -d), (-w, y, d)], 0.0085, seg=6, sq=0.6, samples=1), hide, 0.8)
        it.add(rivets([(x, y, k * (d + 0.0065)) for x in (-0.05, -0.017, 0.017, 0.05) for k in (-1, 1)], 0.0058), iron, 0.4)
    for x in (-0.034, 0.034):
        it.add(tube([(x, 0.0, d), (x, 0.128, d), (x * 0.7, 0.152, 0.02)], 0.0085, seg=6, sq=0.6, samples=2), hide, 0.5)
    it.add(ring((0, 0.165, 0), 0.036, 0.0075, seg=24), hide, 0.5)


@made('clearmind_decanter', 0.26, **POT)
def clearmind_decanter(it):
    top = magic.flask(it, [(0, 0), (0.03, 0.0), (0.082, 0.07), (0.082, 0.085), (0.04, 0.15), (0.022, 0.17), (0.022, 0.21)], '#1a5cff', glow=1.0, level=0.8, neck_r=0.022, cork=None, sides=8, smooth=False, bubbles=0, glass='#e8f2ff', alpha=0.3)
    g = gold()
    it.add(ring((0, 0.172, 0), 0.027, 0.0062, seg=26), g, 0.6)
    for i in range(8):
        a = i / 8 * 6.283
        it.add(tube([(math.cos(a) * 0.026, 0.172, math.sin(a) * 0.026), (math.cos(a) * 0.044, 0.158, math.sin(a) * 0.044), (math.cos(a) * 0.05, 0.142, math.sin(a) * 0.05), (math.cos(a) * 0.043, 0.138, math.sin(a) * 0.043)], [0.0042, 0.0036, 0.0032, 0.0022], seg=6, samples=4), g, 0.35)
    it.add(kit.transform(cut(0.03, [(0.5, 0.9), (0.85, 0.6), (1, 0.1), (0.6, -0.5), (0.5, -0.9)], 8), at=(0, top + 0.026, 0)), paint('#b9d6ff', 'gem', emit=0.35, rough=0.05), 0.8)


@made('nullwater_phial', 0.23, **POT)
def nullwater_phial(it):
    top = magic.flask(it, [(0, 0), (0.056, 0.0), (0.06, 0.005), (0.06, 0.15), (0.05, 0.166), (0.036, 0.172), (0.036, 0.19)], '#c9c5b8', glow=0.06, level=0.82, neck_r=0.036, cork=None, smooth=False, bubbles=0, vary=0.02, glass='#eef4f4', alpha=0.4)
    st = metal('#a7acb3', 0.4)
    it.add(lathe([(0, 0.022), (0.042, 0.022), (0.046, 0.018), (0.046, -0.012), (0, -0.012)], c=(0, top, 0), seg=36), st, 0.9)
    it.add(kit.join([limb((math.cos(a) * 0.0462, top - 0.01, math.sin(a) * 0.0462), (math.cos(a) * 0.0462, top + 0.017, math.sin(a) * 0.0462), 0.0018, 0.0018, seg=5) for a in [i / 30 * 6.283 for i in range(30)]], 'knurl'), st, 0)


item('travellers_tonic', 0.23, lambda it: (magic.flask(it, PLUMP, '#3aa8f5', glow=0.5, level=0.66, neck_r=0.028, cork='#8a6440'), [it.add(ring((0, 0.176 + d, 0), 0.0305, 0.0036, seg=26), paint('#c2a268', 'cloth', edge=0.7), 0.4) for d in (0, 0.007)], it.add(tube([(0.006, 0.18, 0.032), (0.03, 0.165, 0.045), (0.035, 0.13, 0.078)], [0.0036, 0.0036, 0.0026], seg=6), paint('#c2a268', 'cloth'), 0.3)) and None, **POT)


@made('moonveil_vial', 0.27, **POT)
def moonveil_vial(it):
    magic.flask(it, [(r, y) for r, y in TEAR], '#ffe8c2', glow=0.8, level=0.76, neck_r=0.02, glass='#fff6ea', alpha=0.3, spark='#e8d0ff')
    sv = metal('#b5b5ac', 0.34)
    n = 26
    pts = [(math.cos(a) * 0.118, 0.115 + math.sin(a) * 0.118, 0) for a in [1.95 + i / n * 5.2 for i in range(n + 1)]]
    it.add(tube(pts, [0.0008 + 0.0105 * math.sin(i / n * math.pi) ** 0.7 for i in range(n + 1)], seg=9, sq=0.8, samples=2), sv, 1.2)
    it.add(ring((0, 0.2, 0), 0.0255, 0.0052, seg=22), sv, 0.4)
    for k in (-1, 1):
        it.add(tube([(k * 0.024, 0.2, 0), (k * 0.05, 0.208, 0), (k * 0.078, 0.2, 0)], [0.004, 0.0032, 0.004], seg=6), sv, 0.3)
    it.add(lathe([(0, 0.0), (0.03, 0.0), (0.024, 0.012), (0, 0.012)], c=(0, -0.012, 0), seg=20), sv, 0.4)


@made('veterans_reserve', 0.27, **POT)
def veterans_reserve(it):
    def star(p):
        a = math.atan2(p[0], p[2])
        k = 1 + 0.16 * math.cos(a * 6) * kit.smoothstep(0.17, 0.12, p[1])
        return (p[0] * k, p[1], p[2] * k)
    top = magic.flask(it, [(0, 0), (0.05, 0.0), (0.078, 0.02), (0.09, 0.07), (0.07, 0.13), (0.034, 0.16), (0.028, 0.2), (0.03, 0.21)], '#c2741c', glow=0.7, level=0.74, neck_r=0.03, cork=None, warp=star, bubbles=0, glass='#fff0d8', alpha=0.28)
    rnd = random.Random(4)
    dots = lambda n, r: kit.join([(lambda y, a: ball((math.sin(a) * 0.083 * (1 + 0.16 * math.cos(a * 6)) * math.sqrt(max(0.1, 1 - ((y - 0.068) / 0.1) ** 2)), y, math.cos(a) * 0.083 * (1 + 0.16 * math.cos(a * 6)) * math.sqrt(max(0.1, 1 - ((y - 0.068) / 0.1) ** 2))), r, sub=1))(rnd.uniform(0.02, 0.12), rnd.uniform(0, 6.28)) for _ in range(n)], 'dots')
    it.add(dots(34, 0.0034), glow('#fff4b0', 3), 0)
    it.add(dots(26, 0.007), glow('#8a3cff', 1.2), 0)
    g = gold(0.22)
    it.add(ring((0, 0.166, 0), 0.036, 0.0072, seg=26), g, 0.5)
    it.add(band((0, top - 0.004, 0), (0, top + 0.022, 0), 0, 1, 0.034, 0.04, seg=24), g, 0.8)
    for i in range(6):
        a = i / 6 * 6.283
        it.add(kit.shade_flat(spike((math.cos(a) * 0.036, top + 0.02, math.sin(a) * 0.036), (math.cos(a) * 0.35, 1, math.sin(a) * 0.35), 0.032, 0.0092, 4)), g, 0.3)
        it.add(ball((math.cos(a) * 0.047, top + 0.053, math.sin(a) * 0.047), 0.005, sub=1), g, 0.1)
    it.add(ball((0, top + 0.024, 0), 0.027, sq=(1, 0.8, 1), sub=2), paint('#6a1fb0', 'cloth'), 0.4)


@made('racing_draught', 0.26, **POT)
def racing_draught(it):
    lean = lambda p: (p[0] + 0.24 * p[1] - 0.02, p[1], p[2])
    magic.flask(it, TEAR, '#ffd80a', glow=1.2, level=0.8, neck_r=0.02, warp=lean, bubbles=16, cork=None, spark='#fffbd0', deep=0.75)
    top = 0.25
    it.add(kit.deform(limb((0, top - 0.03, 0), (0, top + 0.03, 0), 0.0165, 0.0195, seg=16), lean), paint('#7a5636', 'wood'), 0.5)
    sv = silver()
    c = lean((0, 0.196, 0))
    it.add(ring(c, 0.0265, 0.0062, rot=(0, 0, -0.24), seg=22), sv, 0.5)
    for k in (-1, 1):
        for i in range(4):
            it.add(tk.leaf(add(c, (k * 0.016, 0, 0.004)), (k, 0.75 - 0.42 * i, 0), 0.078 - 0.012 * i, 0.0085, 0.004, k * 0.16), sv, 0.45)


@made('nobodys_flask', 0.23, **POT)
def nobodys_flask(it):
    top = magic.flask(it, [(0, 0), (0.03, 0.002), (0.062, 0.035), (0.07, 0.085), (0.058, 0.135), (0.026, 0.165), (0.02, 0.185), (0.021, 0.215)], '#aab4c4', glow=0.03, level=0.55, neck_r=0.021, cork=None, glass='#f4f8ff', alpha=0.16, bubbles=0, deep=0.7)
    for i, col in enumerate(('#ffb0c8', '#ffe0a0', '#b0ffd0', '#a8d0ff', '#d8b0ff')):
        a = 0.35 + 0.05 * i
        it.add(tube([(math.sin(q) * (0.0665 - 0.0012 * i), 0.085 + math.cos(q) * (0.066 - 0.0016 * i), 0.012 * math.sin(q * 2)) for q in [a + j * 0.13 for j in range(12)]], [0.0004 + 0.0016 * math.sin(j / 11 * math.pi) for j in range(12)], seg=5, samples=1), glow(col, 0.8), 0.25)
    sv = metal('#cfd4da', 0.28)
    w = lathe([(0, 0.022), (0.0165, 0.02), (0.025, 0.008), (0.0255, -0.014), (0.023, -0.024), (0, -0.024)], c=(0, top, 0), seg=26)
    kit.noise_displace(w, 0.003, 0.014, seed=2)
    it.add(w, sv, 0.7)


@made('barkskin_brew', 0.25, **POT)
def barkskin_brew(it):
    magic.flask(it, [(0, 0), (0.06, 0.0), (0.075, 0.02), (0.076, 0.12), (0.055, 0.15), (0.031, 0.165), (0.03, 0.21)], '#5f5a1c', glow=0.25, level=0.72, neck_r=0.03, glass='#a8d088', alpha=0.34, spark='#a8b050')
    bark = paint('#4a3522', 'wood', wash=1.0, edge=0.6)
    rnd = random.Random(3)
    for i in range(9):
        a0, w = i / 9 * 6.283, rnd.choice((-1, 1)) * rnd.uniform(0.5, 1.5)
        L = rnd.uniform(0.75, 1.0)
        pts = [(math.cos(a0 + w * t) * r, y, math.sin(a0 + w * t) * r) for t, r, y in ((0, 0.075, -0.004), (0.25, 0.084, 0.035 * L), (0.5, 0.083, 0.075 * L), (0.75, 0.08, 0.115 * L), (1.0, 0.045, 0.165 * L))]
        o = tube(pts, [0.0125, 0.0105, 0.0085, 0.0065, 0.0012], seg=8, samples=5)
        kit.noise_displace(o, 0.002, 0.012, seed=i)
        it.add(o, bark, 0.8)
    for a in (0.8, 3.0, 4.9):
        it.add(tk.leaf((math.cos(a) * 0.07, 0.13, math.sin(a) * 0.07), (math.cos(a), 0.8, 0), 0.034, 0.0092, 0.003, 0.2), paint('#6fa03a', 'cloth', edge=0.6), 0.3)


@made('wellwater_mana', 0.25, **POT)
def wellwater_mana(it):
    top = magic.flask(it, GLOBE, '#1438ff', glow=1.0, level=0.78, neck_r=0.026, cork=None, spark='#b8d0ff')
    sv = silver()
    it.add(band((0, 0.172, 0), (0, 0.2, 0), 0, 1, 0.0315, 0.0315, seg=26), sv, 0.7)
    for i in range(6):
        a = i / 6 * 6.283
        it.add(draw(('star', 'spell', 'coil')[i % 3], lambda x, y, a=a: (math.sin(a + x * 0.34) * 0.033, 0.186 + y * 0.0105, math.cos(a + x * 0.34) * 0.033), 0.0012), metal('#3a4a70'), 0)
    it.add(ring((0, top, 0), 0.029, 0.0052, seg=24), sv, 0.4)
    it.add(kit.transform(cut(0.032, [(0.45, 1.1), (0.9, 0.6), (1, 0.1), (0.62, -0.5), (0.5, -0.9)], 6), at=(0, top + 0.022, 0)), paint('#2f66ff', 'gem', emit=0.6, rough=0.06), 0.8)


@made('ironblood_elixir', 0.23, **POT)
def ironblood_elixir(it):
    magic.flask(it, [(0, 0), (0.082, 0.0), (0.098, 0.018), (0.098, 0.085), (0.072, 0.118), (0.036, 0.13), (0.034, 0.165)], '#ff4a0c', glow=0.8, level=0.74, neck_r=0.034, sides=8, smooth=False, glass='#d8b8a8', alpha=0.3, spark='#ffd080', bubbles=8)
    br = metal('#9a6632', 0.42)
    for i in range(4):
        a = i * math.pi / 2 + math.pi / 4

        def pl(u, v, a=a):
            q = a + (u - 0.5) * 0.95
            r, y = (0.1, 0.075 + 0.02 * v * 2) if v < 0.5 else (0.1 - 0.054 * (v - 0.5) * 2, 0.095 + 0.034 * (v - 0.5) * 2)
            return (math.cos(q) * r, y, math.sin(q) * r)
        o = sheet(pl, 8, 8, 0.007, 'plate')
        kit.noise_displace(o, 0.0022, 0.012, seed=i)
        it.add(o, br, 0.7)
        it.add(rivets([mul(pl(u, 0.25), 1.0) for u in (0.15, 0.85)], 0.0062), metal('#6b6d74'), 0.2)
    it.add(ring((0, 0.13, 0), 0.041, 0.0082, seg=26), br, 0.6)
    it.add(ring((0, 0.006, 0), 0.088, 0.0082, seg=8), br, 0.5)


@made('changelings_cup', 0.26, **POT)
def changelings_cup(it):
    warp = lambda p: (p[0] * (1 + 0.16 * math.sin(p[1] * 34)) + 0.034 * math.sin(p[1] * 17), p[1] * (1 + 0.1 * math.sin(p[0] * 22)), p[2] * (1 + 0.14 * math.cos(p[1] * 29)))
    magic.flask(it, [(0, 0), (0.05, 0.0), (0.082, 0.04), (0.06, 0.095), (0.066, 0.135), (0.032, 0.17), (0.025, 0.2), (0.026, 0.215)], '#8a1fd0', glow=0.7, level=0.76, cork=None, warp=warp, spark='#ffb0f0', glass='#f0ffe0', alpha=0.24)
    for i in range(9):
        a0 = i / 9 * 6.283
        pts = [warp((math.cos(a0 + t * 2.4) * r, y, math.sin(a0 + t * 2.4) * r)) for t, r, y in ((0, 0.05, 0.008), (0.25, 0.073, 0.035), (0.5, 0.064, 0.075), (0.75, 0.054, 0.105), (1, 0.052, 0.14))]
        it.add(tube(pts, [0.001, 0.0092, 0.0068, 0.0085, 0.001], seg=7, samples=4), glow(('#a8ff1c', '#ff4ab0', '#a8ff1c')[i % 3], 0.8), 0)
    br = metal('#b98a3e', 0.36)
    it.add(tube([warp((0, 0.19, 0)), (0.004, 0.222, 0), (0.028, 0.245, 0), (0.056, 0.246, 0.0)], [0.028, 0.0235, 0.021, 0.026], seg=18, samples=6), br, 1.0)
    it.add(kit.aim(ring((0, 0, 0), 0.026, 0.0045, seg=20), (1, 0.05, 0), (0.0565, 0.246, 0)), br, 0.3)
    it.add(limb((0.056, 0.246, 0), (0.08, 0.248, 0), 0.0195, 0.0215, seg=14), paint('#5a3d26', 'wood'), 0.4)


@made('threefold_guard', 0.25, **POT)
def threefold_guard(it):
    top = magic.flask(it, [(0, 0), (0.07, 0.0), (0.076, 0.008), (0.076, 0.135), (0.034, 0.156), (0.03, 0.2)], '#1f9a94', glow=0.45, level=0.74, neck_r=0.03, sides=6, smooth=False, bubbles=0, vary=0.08)
    for y0, y1, col in ((0.004, 0.044, '#a81c1a'), (0.088, 0.131, '#c98a3a')):  # it settles in layers
        o = lathe([(0, y0), (0.0692, y0), (0.0692, y1), (0, y1)], seg=6)
        it.add(kit.shade_flat(kit.transform(o, rot=(0, math.pi / 6, 0))), glow(col, 0.5), 0.6)
    iron = metal('#5c5e66', 0.42)
    for i in range(6):
        a = i / 6 * 6.283 + math.pi / 6
        c, s = math.cos(a), math.sin(a)
        it.add(tube([(c * 0.079, -0.002, s * 0.079), (c * 0.079, 0.136, s * 0.079), (c * 0.036, 0.16, s * 0.036)], 0.0062, seg=6, samples=1), iron, 0.4)
        it.add(ball((c * 0.081, 0.136, s * 0.081), 0.0088, sub=1), iron, 0.15)
    for y in (0.0, 0.066):
        it.add(ring((0, y, 0), 0.0795, 0.0058, seg=6), iron, 0.4)
    it.add(ring((0, 0.166, 0), 0.036, 0.0065, seg=22), iron, 0.4)


# ---------------------------------------------------------------- scrolls

SCR = dict(turn=(0.35, 0.0, 0.45), fill=0.92, reach=0.3)


def bow(it, color, r=0.042, kind='cloth', size=1.0):
    """A ribbon's loops, above the seal."""
    m = paint(color, kind, edge=0.6)
    for k in (-1, 1):
        it.add(tube([(0, r * 1.1, 0.0), (k * 0.03 * size, r * 1.1 + 0.026 * size, 0.004), (k * 0.052 * size, r * 1.1 + 0.012 * size, 0.004), (k * 0.03 * size, r * 1.1 - 0.0, 0.004), (0, r * 1.1, 0.0)], [0.004, 0.0095, 0.0105, 0.0085, 0.004], seg=7, sq=0.45, samples=5), m, 0.6)
    it.add(ball((0, r * 1.14, 0.002), 0.0095, sub=2), m, 0.2)


@made('heirs_writ', 0.32, **SCR)
def heirs_writ(it):
    magic.scroll(it, '#f0e6cc', cord='#a3141c', seal='#d9a53a', seal_kind='metal', emblem='sun', mark='#fff0b8', caps=('spindle', gold()), band_w=0.024)
    bow(it, '#a3141c')


@made('blank_page', 0.29, **SCR)
def blank_page(it):
    magic.scroll(it, '#b9b2a4', cord='#7c8288', seal='#a4a8ae', caps=None, seed=7)
    rnd = random.Random(2)  # worn edges
    it.add(kit.join([tube([(k * 0.168, math.cos(a) * 0.043, math.sin(a) * 0.043), (k * (0.176 + rnd.uniform(0, 0.012)), math.cos(a + 0.1) * 0.044, math.sin(a + 0.1) * 0.044)], [0.0042, 0.0006], seg=4, samples=1) for k in (-1, 1) for a in [i / 13 * 6.283 for i in range(13)]], 'fray'), paint('#a29b8c', 'cloth'), 0.5)


@made('hopstep_scroll', 0.31, **SCR)
def hopstep_scroll(it):
    magic.scroll(it, '#f2e8cc', cord='#1fdcff', seal='#3aa0ff', seal_glow=0.6, emblem='chevrons', mark='#e0fbff')
    sv = silver()
    for k in (-1, 1):
        for i in range(2):
            x = k * (0.172 + 0.017 * i)
            it.add(kit.aim(kit.shade_flat(lathe([(0, 0.016), (0.044 - 0.012 * i, 0.0), (0.044 - 0.012 * i, -0.008), (0, 0.004)], seg=4)), (k, 0, 0), (x, 0, 0)), sv, 0.5)
    for x in (-0.012, 0, 0.012):
        it.add(ring((x, 0, 0), 0.0465, 0.0032, rot=(0, 0, math.pi / 2), seg=36), glow('#38e8ff', 2.4), 0.4)


@made('smiths_brand', 0.31, **SCR)
def smiths_brand(it):
    P = magic.scroll(it, '#c49a68', cord='#1c1412', seal='#b0521c', seal_kind='metal', emblem='anvil', mark='#ff8a30', seal_glow=0.0)
    rim_m, char = metal('#8a5a30', 0.45), paint('#2a1a12', 'stone')
    for u, m, r in ((0.012, rim_m, 0.0036), (0.988, rim_m, 0.0036), (0.05, char, 0.0055), (0.95, char, 0.0055)):
        it.add(tube([P(u, 0.68 + 0.32 * i / 36) for i in range(37)], r, seg=5, samples=1), m, 0.5 if m is rim_m else 0)
    for x in (-0.09, 0.09):
        it.add(ring((x, 0, 0), 0.0445, 0.0042, rot=(0, 0, math.pi / 2), seg=30), paint('#1c1412', 'leather'), 0.5)


@made('meadow_scroll', 0.31, **SCR)
def meadow_scroll(it):
    magic.scroll(it, '#f6e3b0', cord='#c2a0dc', seal='#f09a8c', emblem='butterfly', mark='#fff0e0', band_w=0.02)
    bow(it, '#c2a0dc')
    it.add(ring((0, 0, 0), 0.0468, 0.0026, rot=(0, 0, math.pi / 2), seg=36), gold(), 0.4)
    for k in (-1, 1):  # paper wings beside the seal
        for d, L, w in (((k, 0.75, 0), 0.046, 0.0165), ((k, -0.45, 0), 0.034, 0.0125)):
            o = tk.leaf((k * 0.03, 0, 0.043), d, L, w, 0.006, k * 0.12)
            it.add(o, paint('#f7b84a', 'cloth', edge=0.6), 0.6)
            it.add(ball(add((k * 0.03, 0, 0.052), mul(kit.norm(d), L * 0.62)), 0.0062, sq=(1, 1, 0.5), sub=1), paint('#8a5ad0', 'paint'), 0)


item('armourers_rite', 0.32, lambda it: magic.scroll(it, '#dccca8', cord='#1f3f9a', seal='#c3c8cf', seal_kind='metal', emblem='shield', mark='#6a7078', caps=('roller', metal('#a4a9b0', 0.28))) and None, **SCR)
item('duel_script', 0.34, lambda it: magic.scroll(it, '#e2d2a8', cord='#d01c1c', seal='#a86a2c', seal_kind='metal', emblem='swords', mark='#ffd8a0', caps=('spear', metal('bronze', 0.34))) and None, **SCR)


@made('dread_missive', 0.3, **SCR)
def dread_missive(it):
    P = magic.scroll(it, '#5a5048', cord='#4a1f66', seal='#3c1458', emblem='skull', mark='#a85aff', band_w=0.03, seed=9)
    ash = [tube([P(0.1 + 0.8 * ((i * 7) % 11) / 10, 0.7 + 0.022 * i), P(0.14 + 0.8 * ((i * 7) % 11) / 10, 0.715 + 0.022 * i), P(0.12 + 0.8 * ((i * 7) % 11) / 10, 0.735 + 0.02 * i)], 0.0026, seg=5, samples=3) for i in range(12)]
    it.add(kit.join(ash, 'ash'), paint('#1c1816', 'stone'), 0)
    rnd = random.Random(1)
    for k in (-1, 1):
        for i in range(4):
            x = k * 0.016 + rnd.uniform(-0.01, 0.01)
            it.add(tube([(x, -0.03, 0.035), (x + k * 0.008, -0.065, 0.045), (x + rnd.uniform(-0.01, 0.01), -0.09 - 0.015 * rnd.random(), 0.04)], [0.0042, 0.0036, 0.0006], seg=5, sq=0.5), paint('#4a1f66', 'cloth'), 0.25)


item('morning_mist', 0.31, lambda it: magic.scroll(it, '#eceff0', cord='#aeb2b0', seal='#9aa0a6', seal_kind='metal', emblem='cloud', mark='#e4e8ec', seed=5) and None, **SCR)
item('open_eye_scroll', 0.32, lambda it: magic.scroll(it, '#dfcca0', cord='#14646a', seal='#c79a40', seal_kind='metal', emblem='eye', mark='#fff0b0', caps=('dowel', paint('#6a4528', 'wood')), band_w=0.02) and None, **SCR)


@made('clamour_scroll', 0.32, **SCR)
def clamour_scroll(it):
    magic.scroll(it, '#d6bd88', r=0.05, cord='#c01c1c', seal='#c8703a', seal_kind='metal', emblem='rings', mark='#ffd0a0', seed=12)
    br = metal('#d0a040', 0.28)
    for x, y, z in ((-0.05, -0.085, 0.05), (0.046, -0.096, 0.052), (0.0, -0.105, 0.045), (-0.078, -0.05, 0.05), (0.08, -0.055, 0.048)):
        it.add(tube([(0, -0.02, 0.055), (x * 0.6, y * 0.6, z + 0.008), (x, y + 0.012, z)], 0.0028, seg=5), paint('#c01c1c', 'cloth'), 0.25)
        o = ball((x, y, z), 0.0145, sub=3)
        kit.crease(o, (x - 0.012, y - 0.006, z + 0.012), (x + 0.012, y - 0.006, z + 0.012), 0.004, 0.005)
        it.add(o, br, 0.5)


@made('blight_scroll', 0.31, **SCR)
def blight_scroll(it):
    P = magic.scroll(it, '#8e8c58', cord='#a08a58', seal='#1c9a3a', emblem='skull', mark='#0c4a1c', seed=6)
    rnd = random.Random(8)
    spots = [ball(P(rnd.choice((rnd.uniform(0.0, 0.18), rnd.uniform(0.82, 1.0))), rnd.uniform(0.68, 1.0)), rnd.uniform(0.004, 0.011), sq=(1, 1, 1), sub=1) for _ in range(46)]
    it.add(kit.join(spots, 'moss'), paint('#3c4a20', 'fur'), 0)
    wax = paint('#1c9a3a', 'paint', rough=0.2)
    for x, L in ((-0.018, 0.034), (0.006, 0.05), (0.024, 0.024)):
        it.add(tube([(x, -0.026, 0.048), (x, -0.036 - L * 0.5, 0.047), (x, -0.036 - L, 0.046)], [0.007, 0.0045, 0.0072], seg=8), wax, 0.3)


@made('surveyors_chart', 0.32, turn=(0.1, 0, 0.35), fill=0.92)
def surveyors_chart(it):
    paper = paint('#dcc794', 'cloth', grain=0.4, wash=0.5, vary=0.1)
    L = 0.3

    def P(x, y):  # x, y in 0..1: the open sheet between two rolls
        return ((x - 0.5) * L, 0.11 - 0.22 * y, 0.012 * math.sin(y * 6.283 + 0.4))
    it.add(sheet(lambda u, v: P(u, v), 24, 30, 0.003, 'sheet'), paper, 1.4)
    for y0, s in ((0.11, 1), (-0.11, -1)):
        def roll(u, v, y0=y0, s=s):
            q = v * 2.6 * 6.283
            r = 0.008 + 0.018 * v
            return ((u - 0.5) * L * 1.01, y0 + s * (0.004 + math.sin(q) * r), math.cos(q) * r - 0.012)
        it.add(sheet(roll, 14, 60, 0.0028, 'roll'), paper, 1.1)
    ink = glow('#3a7ad8', 0.7)
    lines = []
    seg = [((0.1, 0.2), (0.45, 0.2)), ((0.45, 0.2), (0.45, 0.45)), ((0.45, 0.45), (0.9, 0.45)), ((0.9, 0.45), (0.9, 0.15)), ((0.9, 0.15), (0.6, 0.15)), ((0.6, 0.15), (0.6, 0.45)), ((0.1, 0.2), (0.1, 0.7)), ((0.1, 0.7), (0.35, 0.7)), ((0.35, 0.7), (0.35, 0.45)), ((0.35, 0.45), (0.1, 0.45)), ((0.35, 0.6), (0.6, 0.6)), ((0.6, 0.6), (0.6, 0.85)), ((0.6, 0.85), (0.9, 0.85)), ((0.9, 0.85), (0.9, 0.62)), ((0.9, 0.62), (0.6, 0.62)), ((0.75, 0.45), (0.75, 0.62)), ((0.2, 0.7), (0.2, 0.88)), ((0.2, 0.88), (0.6, 0.88))]
    for a, b in seg:
        lines.append(tube([add(P(*(a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t)), (0, 0, 0.0022)) for t in (0, 0.25, 0.5, 0.75, 1)], 0.0017, seg=4, samples=1))
    it.add(kit.join(lines, 'plan'), ink, 0)
    s = lathe([(0, 0.008), (0.026, 0.008), (0.03, 0.01), (0.034, 0.005), (0.034, 0), (0, 0)], c=(0.095, -0.098, 0.022), rot=(math.pi / 2, 0, 0), seg=26)
    it.add(s, glow('#4ab4ff', 0.8), 0.8)
    it.add(draw('compass', lambda x, y: (0.095 + x * 0.022, -0.098 + y * 0.022, 0.032), 0.0022), glow('#eaf8ff', 2.4), 0)
    g = gold()
    for x in (-0.1, -0.09):
        it.add(ring((x, -0.114, -0.01), 0.0295, 0.0036, rot=(0, 0, math.pi / 2), seg=24), g, 0.4)
    it.add(tube([(-0.095, -0.12, 0.02), (-0.085, -0.15, 0.024), (-0.1, -0.175, 0.02)], [0.0036, 0.0036, 0.002], seg=5), g, 0.25)


item('hush_scroll', 0.3, lambda it: magic.scroll(it, '#4a5a70', cord='#17171b', seal='#8e939a', seal_kind='metal', emblem='line', mark='#dfe4ea', band_w=0.075, seed=4) and None, **SCR)


@made('beckoning_scroll', 0.33, **SCR)
def beckoning_scroll(it):
    magic.scroll(it, '#ddbd80', cord='#167a46', seal='#d98a1c', seal_glow=0.35, emblem='pentagram', mark='#fff0b0', caps=('rod', paint('#1c1a20', 'gem', rough=0.14)))
    for x in (-0.018, 0.018):
        it.add(ring((x, 0, 0), 0.0465, 0.0036, rot=(0, 0, math.pi / 2), seg=36), gold(), 0.4)


@made('elsewhere_scroll', 0.32, **SCR)
def elsewhere_scroll(it):
    magic.scroll(it, '#efe4c6', cord='#3a22c0', seal='#1c2470', seal_glow=0.7, emblem='swirl', mark='#8ab8ff', band_w=0.024)
    br = metal('#c9983f', 0.3)
    for k in (-1, 1):
        pts = [(k * (0.168 + 0.05 * t), math.cos(t * 17) * 0.044 * (1 - 0.8 * t), math.sin(t * 17) * 0.044 * (1 - 0.8 * t)) for t in [i / 40 for i in range(41)]]
        it.add(tube(pts, [0.0062 - 0.003 * i / 40 for i in range(41)], seg=7, samples=1), br, 1.0)
    it.add(ring((0, 0, 0), 0.0468, 0.0026, rot=(0, 0, math.pi / 2), seg=36), glow('#7a5cff', 2.4), 0.4)


@made('thorncurse_scroll', 0.31, tris=2000, **SCR)
def thorncurse_scroll(it):
    P = magic.scroll(it, '#8f7f64', cord='#2a2a30', seal='#5c0a10', emblem='skull', mark='#ff4a4a', seed=15)
    iron = metal('#4a4a50', 0.5)
    for ph in (0.0, 2.2):
        pts = [(-0.09 + 0.18 * t, math.cos(ph + t * 20) * 0.0475, math.sin(ph + t * 20) * 0.0475) for t in [i / 60 for i in range(61)]]
        it.add(tube(pts, 0.0028, seg=5, samples=1), iron, 0.9)
        for i in range(3, 60, 5):
            p = pts[i]
            for s in (-1, 1):
                it.add(tube([p, add(p, mul(kit.norm((s * 0.8, p[1] * 18, p[2] * 18)), 0.016))], [0.0028, 0.0002], seg=3, samples=1), iron, 0.12)
    tears = [tube([P(0.5 + k * (0.46 - 0.05 * i), 0.72 + 0.05 * i), P(0.5 + k * (0.4 - 0.05 * i), 0.735 + 0.05 * i), P(0.5 + k * (0.36 - 0.05 * i), 0.725 + 0.05 * i)], [0.0045, 0.003, 0.0005], seg=5) for i in range(5) for k in (-1, 1)]
    it.add(kit.join(tears, 'tears'), paint('#1a1411', 'stone'), 0)


@made('glasswing_scroll', 0.3, **SCR)
def glasswing_scroll(it):
    magic.scroll(it, '#ecc8c4', r=0.034, cord='#ecc8c4', seal='#8a3cc0', seal_kind='gem', emblem='crack', mark='#2c0c48', band_w=0.004, seed=10)
    sv = silver()
    for s in (-1, 1):
        for x0 in (-0.05, 0.05):
            pts = [(x0 + s * 0.055 * math.sin(a), math.cos(a) * 0.0385, math.sin(a) * 0.0385) for a in [i / 30 * 6.283 for i in range(31)]]
            it.add(tube(pts, 0.0021, seg=5, samples=1), sv, 0.5)


# ---------------------------------------------------------------- talismans

TAL = dict(turn=(0.05, 0, 0.35), fill=0.92)


def bail(it, mat, y, r=0.012, wire=0.0036):
    it.add(ring((0, y, 0), r, wire, rot=(math.pi / 2, 0, 0), seg=18), mat, 0.4)


@made('porcupine_charm', 0.2, **TAL)
def porcupine_charm(it):
    st, bone = paint('#7d7468', 'stone', edge=0.6), paint('#ece2c8', 'bone', edge=0.6)
    b = ball((0, 0, 0), 0.05, sq=(0.85, 1.1, 0.85), sub=3)
    kit.noise_displace(b, 0.004, 0.03, seed=2)
    it.add(b, st, 0.8)
    q, tips = [], []
    for i in range(54):
        y = 1 - 2 * (i + 0.5) / 54
        a, s = i * 2.39996, math.sqrt(1 - y * y)
        d = (math.cos(a) * s, y, math.sin(a) * s)
        if d[1] > 0.88:
            continue
        L = 0.052 + 0.024 * ((i * 7) % 5) / 4
        q.append(tube([mul(d, 0.04), mul(d, 0.05 + L * 0.5), mul(d, 0.05 + L)], [0.004, 0.0036, 0.0004], seg=5, samples=1))
        tips.append(tube([mul(d, 0.05 + L * 0.55), mul(d, 0.05 + L * 0.9)], [0.0037, 0.0015], seg=5, samples=1))
    it.add(kit.join(q, 'quills'), bone, 1.8)
    it.add(kit.join(tips, 'tips'), paint('#3c2a20', 'bone'), 0)
    tk.necklace(it, paint('#5a3820', 'leather', edge=0.6), 0.066, drop=0.16, wide=0.07, style='braid', r=0.0036)


@made('scribes_well', 0.19, **TAL)
def scribes_well(it):
    ob, br = paint('#17151d', 'gem', rough=0.1), metal('#c29540', 0.34)
    o = lathe([(0, 0), (0.052, 0.0), (0.07, 0.012), (0.072, 0.05), (0.052, 0.078), (0.03, 0.088), (0.03, 0.104)], seg=8)
    it.add(kit.shade_flat(o), ob, 1.4)
    it.add(band((0, 0.092, 0), (0, 0.116, 0), 0, 1, 0.036, 0.038, seg=28), br, 0.8)
    it.add(kit.join([tube([(math.cos(a) * 0.0385, 0.096, math.sin(a) * 0.0385), (math.cos(a + 0.12) * 0.0388, 0.112, math.sin(a + 0.12) * 0.0388)], 0.0012, seg=4, samples=1) for a in [i / 22 * 6.283 for i in range(22)]], 'eng'), metal('#5a4016'), 0)
    ink = paint('#1a1670', 'gem', rough=0.06, emit=0.15)
    it.add(lathe([(0, 0.003), (0.03, 0.003), (0.03, -0.004), (0, -0.004)], c=(0, 0.116, 0), seg=24), ink, 0.4)
    for a, L in ((1.2, 0.06), (1.75, 0.036), (4.0, 0.045)):  # it has run over
        c, s = math.cos(a), math.sin(a)
        it.add(tube([(c * 0.036, 0.118, s * 0.036), (c * 0.042, 0.105, s * 0.042), (c * 0.054, 0.085, s * 0.054), (c * 0.072, 0.084 - L, s * 0.072)], [0.006, 0.0058, 0.0048, 0.0068], seg=8, samples=4), ink, 0.35)
    tk.necklace(it, paint('#4a2c1a', 'leather', edge=0.6), 0.13, drop=0.12, wide=0.06, style='cord', r=0.0036)
    for k in (-1, 1):
        it.add(tube([(k * 0.036, 0.108, 0), (k * 0.03, 0.128, 0), (0, 0.134, 0)], 0.0036, seg=6), br, 0.3)


@made('wallwalker_charm', 0.18, reach=0.5, **TAL)
def wallwalker_charm(it):
    jade = paint('#2f9a68', 'gem', rough=0.12, wash=0.9, edge=0.6)
    body = kit.fuse([tube([(0.012, 0.075, 0.0), (-0.004, 0.04, 0.006), (-0.012, 0.0, 0.006), (0.0, -0.035, 0.002)], [0.015, 0.02, 0.023, 0.016], seg=14, samples=6), ball((0.018, 0.096, 0.004), 0.021, sq=(1.0, 1.2, 0.72)), ball((0.022, 0.114, 0.004), 0.013, sq=(1.1, 1, 0.7))]
                    + [tube([b, m, e], [0.009, 0.0072, 0.006], seg=8) for b, m, e in (((0.0, 0.06, 0.0), (0.04, 0.06, 0.006), (0.052, 0.086, 0.0)), ((0.0, 0.058, 0.0), (-0.036, 0.072, 0.006), (-0.05, 0.05, 0.0)), ((-0.006, -0.012, 0), (0.034, -0.012, 0.006), (0.046, -0.036, 0)), ((-0.01, -0.012, 0), (-0.044, -0.004, 0.006), (-0.056, -0.03, 0)))], 0.0022, 1)
    it.add(body, jade, 1.8)  # (the tail's root is part of it)
    for c, a0 in (((0.052, 0.086, 0), 1.2), ((-0.05, 0.05, 0), 3.6), ((0.046, -0.036, 0), -0.9), ((-0.056, -0.03, 0), 4.2)):
        for j in range(4):
            a = a0 + (j - 1.5) * 0.55
            e = add(c, (math.cos(a) * 0.017, math.sin(a) * 0.017, 0))
            it.add(tube([c, e], [0.004, 0.0032], seg=6, samples=1), jade, 0.12)
            it.add(ball(e, 0.0052, sq=(1, 1, 0.6), sub=1), jade, 0.1)
    n = 26  # the tail curls into another colour
    pts = [(0, -0.035, 0.002)] + [(0.012 + math.cos(2.7 - t * 9.5) * 0.042 * (1 - 0.78 * t), -0.078 + math.sin(2.7 - t * 9.5) * 0.042 * (1 - 0.78 * t), 0.002) for t in [i / n for i in range(n + 1)]]
    rad = [0.0145] + [0.013 - 0.0098 * i / n for i in range(n + 1)]
    it.add(tube(pts[2:12], rad[2:12], seg=10, samples=2), jade, 0.8)
    it.add(kit.fuse([tube([(0.0, -0.02, 0.002), (-0.012, -0.046, 0.002), pts[1], pts[3]], [0.017, 0.0155, 0.0135, 0.0125], seg=12)], 0.0016, 1), jade, 0.5)
    it.add(tube(pts[10:20], rad[10:20], seg=10, samples=2), paint('#e58ab8', 'gem', emit=0.3, rough=0.12), 0.6)
    it.add(tube(pts[18:], rad[18:], seg=9, samples=2), paint('#f0b850', 'gem', emit=0.4, rough=0.12), 0.5)
    for k in (-1, 1):
        it.add(ball((0.018 + k * 0.0155, 0.106, 0.0125), 0.0062, sub=2), paint('#ffd040', 'gem', emit=0.9), 0.15)
    bail(it, gold(), 0.13)


@made('third_eye_medal', 0.2, **TAL)
def third_eye_medal(it):
    br, sv = metal('#a5713a', 0.4), silver()
    for i in range(18):
        a = i / 18 * 6.283
        it.add(tube([(math.cos(a) * 0.058, math.sin(a) * 0.066, -0.002), (math.cos(a) * (0.09 if i % 2 else 0.104), math.sin(a) * (0.098 if i % 2 else 0.114), -0.002)], [0.0062, 0.0008], seg=5, samples=1), sv, 0.25)
    tk.disc(it, br, 0.064, 0.014, br, 44, 0.0062, sq=1.12)
    for s in (-1, 1):  # a slit eye, standing up
        it.add(tube([(s * 0.036 * (1 - y * y), y * 0.056, 0.009) for y in (-1, -0.6, -0.2, 0.2, 0.6, 1)], [0.003, 0.0085, 0.0095, 0.0095, 0.0085, 0.003], seg=8, samples=4), br, 0.7)
    tk.cabochon(it, '#36c8f8', (0, 0, 0.007), 0.027, (1, 1.45), 1.0, 0.22, 0.42)
    it.add(ball((0, 0, 0.0165), 0.024, sq=(0.2, 1.25, 0.16), sub=2), paint('#04202c', 'gem', rough=0.1), 0.3)
    bail(it, br, 0.122)


@made('tangleglow_bauble', 0.18, turn=(0.1, 0, 0.35), ghost_share=0.3)
def tangleglow_bauble(it):
    tk.orb(it, '#1c3f6a', 0.4, R=0.07, inner=0.8, glass='#c8f4ff', alpha=0.26, ribbons=[('#28f0e0', 2.8, 6, 0.0042), ('#ff3ac8', 2.6, 6, 0.004)])
    br = metal('#b98a3e', 0.34)
    for i in range(4):
        pts = [mul(p, 1.0) for p in tk.ribbon(0.079, 70 + i, 1.0, 40, 0.9)]
        it.add(tube(pts, 0.0036, seg=6, samples=1), br, 0.6)
    for tilt in ((math.pi / 2, 0, 0.3), (0.2, 0, 0.2)):
        it.add(ring((0, 0, 0), 0.078, 0.004, rot=tilt, seg=40), br, 0.6)
    it.add(tk.helix(0.074, 0.105, 0.0095, 2.5, 0.0032, 0.004), br, 0.4)
    bail(it, br, 0.115)


@made('coiled_centipede', 0.18, tris=1900, turn=(0.15, 0, 0.3))
def coiled_centipede(it):
    br, red, dark = metal('#a5713a', 0.36), paint('#7c1c12', 'gem', rough=0.18, wash=0.9), paint('#c86a28', 'gem', rough=0.2)
    it.add(ball((0, 0, -0.016), 0.078, sq=(1, 1, 0.36), sub=4), paint('#d98a1c', 'gem', emit=0.35, rough=0.08), 1.2)
    it.add(ring((0, 0, -0.012), 0.083, 0.0098, rot=(math.pi / 2, 0, 0), seg=48), br, 1.0)
    n = 30
    pts = []
    for i in range(n):
        t = i / (n - 1)
        a = 1.3 + t * 9.4
        r = 0.014 + 0.066 * t
        pts.append((math.cos(a) * r, math.sin(a) * r, 0.018 - 0.0085 * t))
    for i, p in enumerate(pts):
        q = pts[min(n - 1, i + 1)] if i < n - 1 else add(p, kit.sub(p, pts[i - 1]))
        d = kit.norm(kit.sub(q, p))
        s = 0.0062 + 0.0058 * i / n
        it.add(kit.aim(ball((0, 0, 0), s, sq=(1.15, 0.85, 0.8), sub=2), d, p), red, 0.3)
        nrm = (-d[1], d[0], 0)
        for k in (-1, 1):
            b = add(p, mul(nrm, k * s))
            it.add(tube([b, add(b, add(mul(nrm, k * 0.0125), (0, 0, -0.003)))], [0.0027, 0.0007], seg=3, samples=1), dark, 0.1)
    h, d = pts[-1], kit.norm(kit.sub(pts[-1], pts[-2]))
    it.add(ball(add(h, mul(d, 0.01)), 0.014, sq=(1, 1, 0.7), sub=2), red, 0.3)
    for k in (-1, 1):
        nrm = mul((-d[1], d[0], 0), k)
        it.add(tube([add(h, mul(d, 0.016)), add(h, add(mul(d, 0.03), mul(nrm, 0.012))), add(h, add(mul(d, 0.034), mul(nrm, 0.03)))], [0.0028, 0.002, 0.0006], seg=5), dark, 0.2)
        it.add(ball(add(h, add(mul(d, 0.014), add(mul(nrm, 0.006), (0, 0, 0.009)))), 0.003, sub=1), glow('#ffd040', 2), 0.05)
    bail(it, br, 0.1, 0.013, 0.004)


@made('stonejelly_charm', 0.2, **TAL)
def stonejelly_charm(it):
    st = paint('#b9b4a4', 'stone', edge=0.6, vary=0.08)
    def bell(u, v):
        a = u * 6.283
        r = 0.072 * math.sin(min(1, v * 1.02) * math.pi * 0.56) * (1 + 0.07 * v ** 5 * math.cos(a * 9))
        y = 0.075 * math.cos(v * math.pi * 0.56) + 0.008 * v ** 5 * math.cos(a * 9)
        return (math.cos(a) * r, y, math.sin(a) * r)
    o = sheet(bell, 72, 18, 0.009, 'bell')
    kit.noise_displace(o, 0.0014, 0.012, seed=3)
    it.add(o, st, 1.6)
    for i in range(10):
        a = i / 10 * 6.283 + 0.2
        r, L = (0.055 if i % 2 else 0.03), (0.1 if i % 2 else 0.125)
        c, s = math.cos(a), math.sin(a)
        it.add(tube([(c * r, 0.0, s * r), (c * r * 1.05 + 0.008 * math.sin(i), -L * 0.35, s * r * 1.05), (c * r * 0.8 - 0.01 * math.sin(i * 2), -L * 0.7, s * r * 0.9), (c * r + 0.012 * math.cos(i), -L, s * r)], [0.0075, 0.0068, 0.0052, 0.001], seg=7, samples=4), st, 0.4)
    teal = glow('#1c8a8c', 0.9)
    for i, sg in enumerate(('coil', 'chaos', 'marsh', 'spell', 'tide', 'fiend')):
        a = i / 6 * 6.283
        def pl(x, y, a=a):
            v = 0.62 - y * 0.2
            q = a + x * 0.3
            r = 0.0745 * math.sin(v * math.pi * 0.56)
            return (math.sin(q) * r, 0.078 * math.cos(v * math.pi * 0.56), math.cos(q) * r)
        it.add(draw(sg, pl, 0.0018), teal, 0)
    bail(it, metal('#8a8a84', 0.45), 0.09)


@made('yakfrost_horn', 0.2, turn=(0, 0, 0.3), ghost_share=0.14)
def yakfrost_horn(it):
    pts = [(0.045, 0.07, 0), (0.05, 0.02, 0.004), (0.028, -0.034, 0.008), (-0.018, -0.068, 0.006), (-0.07, -0.07, 0), (-0.1, -0.045, -0.006)]
    horn = tube(pts, [0.029, 0.027, 0.0235, 0.018, 0.011, 0.0008], seg=18, samples=8)
    it.add(horn, paint('#5aa8d0', 'gem', rough=0.2, wash=0.9), 1.4)
    dense = [kit.F(p) for p in kit._spline([kit.V(p) for p in pts], 5)]
    for i in range(4, 18, 2):
        it.add(kit.aim(ring((0, 0, 0), 0.0275 - 0.00095 * i, 0.0028, seg=18), kit.norm(kit.sub(dense[i + 1], dense[i])), dense[i]), paint('#3a7ca8', 'gem', rough=0.2), 0)
    rnd = random.Random(6)
    for i in range(15):
        p = dense[rnd.randrange(3, 20)]
        d = kit.norm((rnd.uniform(-1, 1), rnd.uniform(-0.4, 1), rnd.uniform(-0.2, 1)))
        o = crystal(add(p, mul(d, 0.012)), d, rnd.uniform(0.024, 0.04), 0.0062, 5, 0.5)
        if i % 3:
            it.add(o, paint('#d8f2ff', 'paint', rough=0.18, edge=0.8), 0.25)
        else:
            it.ghost(o, '#b0e8ff', top='#ffffff', alpha=0.6, flat=True)
    it.add(coil((0.044, 0.078, 0), (0.05, 0.036, 0.003), 0.0305, 5, 0.0036), silver(), 0.9)
    it.add(lathe([(0, 0.008), (0.026, 0.006), (0.032, 0), (0.031, -0.012), (0, -0.012)], c=(0.044, 0.078, 0), seg=20), silver(), 0.5)
    hide = paint('#5a3c26', 'leather', edge=0.6)
    it.add(tube([(0.044, 0.084, 0), (0.02, 0.12, 0), (-0.03, 0.135, 0), (-0.012, 0.16, 0), (0.05, 0.15, 0), (0.044, 0.084, 0)], 0.0052, seg=7, samples=6), hide, 0.6)


@made('sunbeetle_amulet', 0.24, turn=(0.05, 0, 0.3), fill=0.94)
def sunbeetle_amulet(it):
    g, tq, lp = metal('#c89a3c', 0.36), paint('#1fb0a8', 'gem', rough=0.18, wash=0.8), paint('#1c3a9a', 'gem', rough=0.2)
    for k in (-1, 1):
        for row, (L, y) in enumerate(((0.125, 0.012), (0.105, -0.004), (0.08, -0.018))):
            def w(u, v, L=L, y=y, k=k, row=row):
                x = 0.022 + L * v
                yy = y + (u - 0.5) * 0.03 * (1 - 0.55 * v ** 3) + 0.045 * v * v * (1.2 - row * 0.5)
                return (k * x, yy, 0.0)
            it.add(slab(w, lambda u, v, row=row: 0.012 - 0.0022 * row, nu=5, nv=16), g, 0.7)
            for q in range(6):
                v0 = 0.1 + 0.15 * q
                o = slab(lambda u, v, w=w, v0=v0: w(0.14 + 0.72 * u, v0 + 0.115 * v), lambda u, v, row=row: 0.0142 - 0.0022 * row, nu=2, nv=2)
                it.add(o, tq if (q + row) % 2 else lp, 0)
    it.add(ball((0, -0.012, 0.004), 0.034, sq=(0.86, 1.25, 0.55), sub=3), tq, 1.2)
    it.add(tube([(0, 0.02, 0.0225), (0, -0.015, 0.0245), (0, -0.053, 0.011)], 0.0024, seg=5), g, 0)
    for k in (-1, 1):
        it.add(tube([(k * 0.029, 0.018, 0.008), (0, 0.01, 0.022)], 0.003, seg=5, samples=2), g, 0.2)
        for y0, y1, x in ((0.02, 0.055, 0.045), (-0.03, -0.055, 0.048), (-0.045, -0.085, 0.032)):
            it.add(tube([(k * 0.024, y0, 0.004), (k * x, (y0 + y1) / 2, 0.008), (k * x * 0.85, y1, 0.004)], [0.005, 0.0045, 0.002], seg=6, samples=3), g, 0.3)
    it.add(ball((0, 0.036, 0.004), 0.021, sq=(1.15, 0.7, 0.62), sub=3), lp, 0.6)
    it.add(ball((0, 0.052, 0.004), 0.013, sq=(1.1, 0.7, 0.62), sub=2), g, 0.4)
    it.add(ball((0, 0.083, 0), 0.0235, sq=(1, 1, 0.5), sub=3), paint('#e0521c', 'gem', emit=0.5, rough=0.1), 0.7)
    it.add(ring((0, 0.083, 0), 0.0245, 0.0042, rot=(math.pi / 2, 0, 0), seg=24), g, 0.4)
    bail(it, g, 0.12)


@made('sporecluster_charm', 0.18, **TAL)
def sporecluster_charm(it):
    root = paint('#d9cdb0', 'bone', edge=0.6)
    rnd = random.Random(7)
    o = kit.fuse([ball((rnd.uniform(-0.03, 0.03), rnd.uniform(-0.03, 0.0), rnd.uniform(-0.014, 0.014)), 0.02) for _ in range(7)], 0.003, 1)
    it.add(o, root, 0.6)
    for i in range(12):
        a = -2.9 + 2.6 * i / 11
        x, y = math.cos(a), math.sin(a)
        it.add(tube([(x * 0.02, -0.015 + y * 0.012, 0), (x * 0.05, -0.02 + y * 0.036, 0.008 * math.sin(i)), (x * 0.06 + 0.008 * math.sin(i * 3), -0.022 + y * 0.066, 0)], [0.0055, 0.0036, 0.0006], seg=6, samples=3), root, 0.3)
    cols = ('#a03ae0', '#ff6a58', '#28d8e0')
    for i, (x, y, z, s) in enumerate(((0, 0.07, 0, 1.25), (-0.042, 0.045, 0.006, 0.95), (0.044, 0.05, -0.002, 1.0), (-0.02, 0.028, 0.03, 0.72), (0.026, 0.022, 0.028, 0.7), (-0.066, 0.012, 0, 0.66), (0.068, 0.016, 0.004, 0.62), (0.004, 0.04, -0.028, 0.8))):
        c = cols[i % 3]
        it.add(tube([(x * 0.3, -0.012, z * 0.4), (x * 0.75, y * 0.45, z), (x, y, z)], [0.0085 * s, 0.0068 * s, 0.0062 * s], seg=8, samples=3), root, 0.35)
        cap = lathe([(0, 0.019), (0.012, 0.017), (0.022, 0.008), (0.026, -0.003), (0.02, -0.004), (0, 0.001)], seg=18)
        it.add(kit.transform(cap, scale=s, rot=(0.15 * math.sin(i), 0, -x * 3), at=(x, y, z)), paint(c, 'glow', emit=0.8, vary=0.2), 0.6)
        it.add(kit.join([ball((x + math.cos(q) * 0.0135 * s, y + 0.0125 * s, z + math.sin(q) * 0.0135 * s), 0.0028 * s, sub=1) for q in [j * 1.05 for j in range(6)]], 'dots'), glow('#fff4e0', 1.8), 0)
    bail(it, metal('#8a7a5a', 0.4), 0.11)


@made('fogcage_pendant', 0.2, turn=(0, 0, 0.35), ghost_share=0.4)
def fogcage_pendant(it):
    sv = silver()
    prof = [(0.0, 0.092), (0.012, 0.07), (0.04, 0.02), (0.052, -0.02), (0.038, -0.058), (0.0, -0.076)]
    for i in range(7):
        a = i / 7 * 6.283
        it.add(tube([(math.cos(a + 0.6 * j / 5) * r, y, math.sin(a + 0.6 * j / 5) * r) for j, (r, y) in enumerate(prof)], 0.0036, seg=6, samples=6), sv, 0.6)
    it.add(ball((0, 0.092, 0), 0.0075, sub=2), sv, 0.2)
    it.add(ball((0, -0.078, 0), 0.0085, sub=2), sv, 0.2)
    for i in range(5):  # what is caught inside
        pts = [(math.cos(i * 1.26 + t * 4) * 0.03 * math.sin(t * math.pi * 0.9 + 0.2), -0.052 + 0.115 * t, math.sin(i * 1.26 + t * 4) * 0.03 * math.sin(t * math.pi * 0.9 + 0.2)) for t in [j / 10 for j in range(11)]]
        it.ghost(tube(pts, [0.002 + 0.0095 * math.sin(j / 10 * math.pi) for j in range(11)], seg=9, samples=2), '#d5dae0', top='#ffffff', alpha=0.5, rough=0.4)
    it.add(ball((0, -0.01, 0), 0.017, sub=3), paint('#efeaf2', 'gem', emit=0.5, rough=0.1), 0.5)
    bail(it, sv, 0.108)


@made('shardcrown_jade', 0.2, **TAL)
def shardcrown_jade(it):
    j1, j2, g = paint('#0f7a48', 'gem', rough=0.1, wash=0.9), paint('#1fa866', 'gem', rough=0.08, emit=0.12), gold()
    it.add(tablet(rounded(0.72, 1.0, 2.6), 0.056, 0.026, dish=0.006), j1, 1.4)
    it.add(draw('spell', lambda x, y: (x * 0.03, y * 0.036, 0.0125), 0.0032), j2, 0)
    for sx, sy in ((-1, 1), (1, 1), (-1, -1), (1, -1)):
        c = (sx * 0.068, sy * 0.046, 0)
        d = kit.norm((sx * 0.7, sy * 1, 0))
        pts = [add(c, mul(d, 0.042)), add(c, mul(d, -0.032))] + [add(c, p) for p in ((d[1] * 0.0155, -d[0] * 0.0155, 0), (-d[1] * 0.0155, d[0] * 0.0155, 0), (0, 0, 0.012), (0, 0, -0.012))]
        it.add(hull(pts), j2, 0.7)
        it.add(tube([(sx * 0.034, sy * 0.028, 0), c], 0.0019, seg=5, samples=1), g, 0.25)
    rim(it, rounded(0.72, 1.0, 2.6), 0.056, g, 0.0036)
    bail(it, g, 0.072)


@made('gnasher_talisman', 0.19, turn=(0, 0, 0.3))
def gnasher_talisman(it):
    br, bone, gum = metal('#7c6236', 0.5, vary=0.12), paint('#efe6cc', 'bone', edge=0.6), paint('#6a1018', 'gem', rough=0.24)
    sq = 0.82
    it.add(ring((0, 0, 0), 0.074, 0.017, sq=1, rot=(math.pi / 2, 0, 0), seg=48), br, 1.2)
    it.add(kit.transform(ball((0, 0, -0.012), 0.068, sq=(1, 1, 0.24), sub=3), scale=(1, 1, 1)), paint('#1c0508', 'gem', rough=0.4), 0.6)
    it.add(ring((0, 0, 0.004), 0.058, 0.0092, rot=(math.pi / 2, 0, 0), seg=40), gum, 0.8)
    for i in range(20):
        a = i / 20 * 6.283 + 0.157
        L = 0.036 if i % 5 in (0, 4) else 0.023
        c, s = math.cos(a), math.sin(a)
        if abs(s) < 0.25:
            L *= 0.6
        it.add(tube([(c * 0.058, s * 0.058, 0.004), (c * (0.058 - L * 0.5), s * (0.058 - L * 0.5), 0.015), (c * (0.058 - L), s * (0.058 - L), 0.012)], [0.0075, 0.0058, 0.0004], seg=7, samples=3), bone, 0.35)
    for k in (-1, 1):
        it.add(tube([(k * 0.05, 0.062, 0.006), (k * 0.07, 0.092, 0.012), (k * 0.055, 0.118, 0.006)], [0.0125, 0.0095, 0.0006], seg=8), bone, 0.4)
        it.add(ball((k * 0.034, 0.083, 0.012), 0.0095, sub=2), glow('#ffb020', 1.6), 0.2)
        it.add(tube([(k * 0.012, 0.086, 0.014), (k * 0.034, 0.098, 0.018), (k * 0.056, 0.086, 0.01)], [0.005, 0.0075, 0.005], seg=7), br, 0.3)
    bail(it, br, 0.102)


@made('voltcoil_eel', 0.2, turn=(0, 0, 0.35), ghost_share=0.2)
def voltcoil_eel(it):
    n = 24
    S = lambda t: (0.052 * math.sin(t * 6.283 * 0.98 + 0.25) * (1 - 0.15 * t), 0.09 - 0.18 * t, 0.012 * math.cos(t * 7))
    pts = [S(i / n) for i in range(n + 1)]
    rad = [0.0165 + 0.004 * math.sin(i / n * math.pi) - 0.0175 * max(0, i / n - 0.45) / 0.55 for i in range(n + 1)]
    m = paint('#0f4a5c', 'metal', rough=0.24, edge=0.6)
    it.add(tube(pts, rad, seg=14, samples=2), m, 1.6)
    h, d = pts[0], kit.norm(kit.sub(pts[0], pts[1]))
    head = kit.fuse([ball(add(h, mul(d, 0.008)), 0.0205, sq=(1, 0.95, 0.9)), ball(add(h, mul(d, 0.026)), 0.0145, sq=(1.05, 0.9, 0.8))], 0.002, 1)
    it.add(head, m, 0.6)
    nrm = (-d[1], d[0], 0)
    for z in (-1, 1):
        it.add(ball(add(h, add(mul(d, 0.018), (0, 0.004, z * 0.0145))), 0.0052, sub=2), glow('#ffe040', 2.4), 0.12)
    def fin(u, v):
        t = 0.06 + 0.88 * u
        p, q = S(t), S(min(1, t + 0.01))
        dd = kit.norm(kit.sub(q, p))
        r = 0.012 + (0.027 * math.sin(min(1, u * 1.15 + 0.08) * math.pi * 0.86) * (1 + 0.22 * math.sin(u * 60))) * v
        return add(p, mul((dd[1], -dd[0], 0), r))
    it.ghost(sheet(fin, 60, 3, 0.002, 'fin'), '#38e8e0', top='#ffe060', alpha=0.6, glow=0.4)
    it.add(kit.join([tube([fin(u, 0.1), fin(u, 0.95)], [0.0018, 0.0008], seg=4, samples=1) for u in [i / 22 for i in range(23)]], 'rays'), glow('#ffd84a', 1.6), 0.4)
    for t, k in ((0.2, 1), (0.5, -1), (0.75, 1)):
        p = S(t)
        z = [add(p, (k * (0.016 + 0.012 * j), 0.008 * (-1) ** j, 0.006)) for j in range(4)]
        it.add(kit.join([tube([a, b], [0.0022, 0.0014], seg=4, samples=1) for a, b in zip(z, z[1:])], 'spark'), glow('#ffe860', 4), 0.15)
    bail(it, silver(), 0.13)


@made('keepstone_talisman', 0.19, turn=(0.1, 0, 0.55))
def keepstone_talisman(it):
    st, iron = paint('#7c8087', 'stone', edge=0.7, vary=0.09), metal('#4a4b52', 0.45)
    o = box((0, 0.055, 0), (0.1, 0.11, 0.1), bevel=0.003)
    it.add(o, st, 0.8)
    it.add(box((0, 0.118, 0), (0.118, 0.018, 0.118), bevel=0.003), st, 0.5)
    for i in range(-1, 2):
        for s in (-1, 1):
            it.add(box((i * 0.044, 0.138, s * 0.051), (0.025, 0.026, 0.016), bevel=0.002), st, 0.15)
            if i:
                continue
            it.add(box((s * 0.051, 0.138, 0), (0.016, 0.026, 0.025), bevel=0.002), st, 0.15)
    for sx in (-1, 1):
        for sz in (-1, 1):
            for y in (0.012, 0.096):
                it.add(box((sx * 0.047, y, sz * 0.047), (0.018, 0.02, 0.018), bevel=0.002), iron, 0.2)
            it.add(limb((sx * 0.051, 0.01, sz * 0.051), (sx * 0.051, 0.1, sz * 0.051), 0.0062, 0.0062, seg=6), iron, 0.2)
    mortar = []
    for r in range(5):
        y = 0.022 + 0.021 * r
        for s in (-1, 1):
            mortar.append(tube([(-0.045, y, s * 0.0502), (0.045, y, s * 0.0502)], 0.0013, seg=4, samples=1))
            mortar.append(tube([(s * 0.0502, y, -0.045), (s * 0.0502, y, 0.045)], 0.0013, seg=4, samples=1))
            for x in (-0.03, 0.0, 0.03):
                xx = x + 0.015 * (r % 2)
                mortar.append(tube([(xx, y, s * 0.0502), (xx, y - 0.021, s * 0.0502)], 0.0013, seg=4, samples=1))
    it.add(kit.join(mortar, 'mortar'), paint('#3a3c40', 'stone'), 0)
    arch = lambda k, z: [(-0.017 * k, 0.004, z), (-0.017 * k, 0.034, z), (-0.012 * k, 0.034 + 0.014 * k, z), (0, 0.034 + 0.02 * k, z), (0.012 * k, 0.034 + 0.014 * k, z), (0.017 * k, 0.034, z), (0.017 * k, 0.004, z)]
    it.add(tube(arch(1.25, 0.0515), 0.0052, seg=6, samples=3), st, 0.4)
    it.add(slab(lambda u, v: ((u - 0.5) * 0.036, 0.003 + v * (0.034 + 0.016 * math.sqrt(max(0, 1 - ((u - 0.5) * 2) ** 2))), 0.05), lambda u, v: 0.004, nu=10, nv=4), paint('#2c1c12', 'wood'), 0.3)
    for x in (-0.009, 0.0, 0.009):
        it.add(limb((x, 0.004, 0.054), (x, 0.048, 0.054), 0.0014, 0.0014, seg=5), iron, 0)
    it.add(ring((0, 0.148, 0), 0.0165, 0.0046, rot=(math.pi / 2, 0, 0), seg=20), iron, 0.4)


@made('moonhowl_medal', 0.2, turn=(0, 0, 0.4))
def moonhowl_medal(it):
    sv, bone, eye = metal('#7d8086', 0.46, vary=0.1), paint('#e0d4b8', 'bone', edge=0.6), glow('#f4ec7a', 2.6)
    tk.disc(it, sv, 0.078, 0.012, sv, 44, 0.0062)
    P = lambda x, y, z=0.0: (x * 0.05, 0.004 + y * 0.05, 0.012 + z * 0.05)
    head = kit.fuse([ball(P(0, 0.25, 0.1), 0.036, sq=(1, 0.95, 0.7)), tube([P(0, 0.12, 0.45), P(0, -0.22, 0.95), P(0, -0.4, 1.22)], [0.0225, 0.0165, 0.0115], seg=12), ball(P(0.42, -0.05, 0.25), 0.0165), ball(P(-0.42, -0.05, 0.25), 0.0165),
                     tube([P(0, -0.42, 0.45), P(0, -0.68, 0.82), P(0, -0.76, 1.02)], [0.0135, 0.0095, 0.007], seg=10)], 0.002, 1)
    for k in (-1, 1):
        kit.crease(head, P(k * 0.1, 0.2, 0.95), P(k * 0.45, 0.42, 0.62), 0.005, 0.004)
    it.add(head, bone, 1.6)
    for k in (-1, 1):
        it.add(kit.shade_flat(tube([P(k * 0.42, 0.75, 0), P(k * 0.62, 1.2, 0.12), P(k * 0.72, 1.58, 0.1)], [0.0135, 0.0095, 0.0006], seg=6, sq=0.6)), bone, 0.3)
        it.add(ball(P(k * 0.27, 0.25, 0.74), 0.0058, sq=(1.3, 0.7, 0.7), sub=2), eye, 0.15)
        for x, y, L in ((0.12, -0.52, 0.0125), (0.2, -0.42, 0.0085), (0.26, -0.32, 0.007)):
            it.add(spike(P(k * x, y + 0.06, 1.0 - x), (0, -1, 0.12), L, 0.0026, 5), paint('#ffffff', 'bone'), 0.08)
    it.add(ball(P(0, -0.34, 1.26), 0.0068, sq=(1.2, 0.8, 0.8), sub=2), paint('#1a1618', 'leather'), 0.12)
    for ringi, (r0, L, n) in enumerate(((0.052, 0.046, 17), (0.04, 0.038, 13))):
        for i in range(n):
            a = -0.95 + (math.pi + 1.9) * i / (n - 1)
            d = (math.cos(a), math.sin(a), 0.1)
            if abs(a - math.pi / 2) < 0.75 and ringi:
                continue
            it.add(kit.shade_flat(tube([(d[0] * r0 * 0.75, 0.004 + d[1] * r0 * 0.75, 0.012 + 0.006 * ringi), (d[0] * (r0 + L * 0.4), 0.004 + d[1] * (r0 + L * 0.4), 0.017 + 0.006 * ringi), (d[0] * (r0 + L) + 0.004 * (-1) ** i, d[1] * (r0 + L) - 0.006, 0.008)], [0.0095, 0.0085, 0.0005], seg=5, sq=0.6, samples=2)), sv, 0.22)
    bail(it, sv, 0.108)


@made('risingwater_pendant', 0.2, turn=(0, 0, 0.3), ghost_share=0.3)
def risingwater_pendant(it):
    dr = lambda k: lathe([(0, 0.082 * k), (0.012 * k, 0.05 * k), (0.038 * k, 0.0), (0.045 * k, -0.026 * k), (0.032 * k, -0.056 * k), (0, -0.068 * k)], seg=30)
    it.add(dr(0.86), paint('#1470c8', 'glow', emit=0.7, vary=0.2), 1.2)
    it.add(kit.join([tube([(math.sin(a + t) * 0.034, -0.03 + 0.05 * t, math.cos(a + t) * 0.034) for t in (0, 0.3, 0.6, 0.9)], [0.0008, 0.0036, 0.003, 0.0006], seg=5, samples=3) for a in (0, 1.6, 3.1, 4.7)], 'light'), glow('#a8f0ff', 2), 0)
    it.ghost(dr(1.0), '#58c8ff', top='#e8fbff', alpha=0.36)
    sv = silver()
    for i in range(6):
        a = i / 6 * 6.283 + 0.3
        c, s = math.cos(a), math.sin(a)
        it.add(tube([(c * 0.008, -0.078, s * 0.008), (c * 0.046, -0.066, s * 0.046), (c * 0.064, -0.02, s * 0.064), (c * 0.05, 0.014 + 0.012 * (i % 2), s * 0.05), (c * 0.066, 0.026 + 0.012 * (i % 2), s * 0.066), (c * 0.078, 0.012 + 0.012 * (i % 2), s * 0.078)], [0.0092, 0.0085, 0.0072, 0.0058, 0.0046, 0.0028], seg=8, samples=5), sv, 0.6)
        it.add(ball((c * 0.084, 0.034 + 0.01 * (i % 2), s * 0.084), 0.0052, sub=1), sv, 0.08)
    it.add(ball((0, -0.08, 0), 0.0115, sub=2), sv, 0.2)
    bail(it, sv, 0.092)


@made('widows_hoop', 0.2, turn=(0, 0, 0.3))
def widows_hoop(it):
    sv, blk, red = silver(), paint('#131116', 'gem', rough=0.1), glow('#f01c24', 1.4)
    for s in (0, 1, 2):
        it.add(tube([(math.cos(a) * (0.092 + 0.005 * math.cos(a * 11 + s * 2.09)), math.sin(a) * (0.092 + 0.005 * math.cos(a * 11 + s * 2.09)), 0.005 * math.sin(a * 11 + s * 2.09)) for a in [i / 72 * 6.283 for i in range(73)]], 0.0036, seg=6, samples=1), sv, 0.8)
    for i in range(8):
        a = i / 8 * 6.283 + 0.2
        it.add(tube([(math.cos(a) * 0.012, math.sin(a) * 0.012, -0.004), (math.cos(a) * 0.092, math.sin(a) * 0.092, 0)], 0.0013, seg=4, samples=1), sv, 0.2)
    for r in (0.034, 0.056, 0.076):
        pts = [(math.cos(a) * r * (1 - 0.1 * (i % 2)), math.sin(a) * r * (1 - 0.1 * (i % 2)), -0.003) for i, a in enumerate([0.2 + i / 16 * 6.283 for i in range(17)])]
        it.add(tube(pts, 0.0011, seg=4, samples=1), sv, 0.35)
    it.add(ball((0, -0.02, 0.014), 0.025, sq=(0.95, 1.15, 0.85), sub=3), blk, 0.8)
    it.add(ball((0, 0.013, 0.012), 0.0145, sq=(1, 1, 0.8), sub=3), blk, 0.4)
    for s in (-1, 1):
        it.add(hull([(0, -0.02, 0.0375), (-0.0085, -0.02 + s * 0.0145, 0.0345), (0.0085, -0.02 + s * 0.0145, 0.0345), (0, -0.02 + s * 0.008, 0.028)]), red, 0.2)
        for i in range(4):
            a = math.radians((58, 22, -18, -56)[i])
            c, q = math.cos(a) * s, math.sin(a)
            it.add(tube([(s * 0.01, 0.012 + 0.003 * (1.5 - i), 0.012), (c * 0.038, 0.012 + q * 0.036 + 0.006, 0.032), (c * 0.056, 0.012 + q * 0.062, 0.014), (c * 0.07, 0.008 + q * 0.082, 0.002)], [0.0046, 0.0038, 0.003, 0.0008], seg=6, samples=3), blk, 0.35)
        it.add(ball((s * 0.0052, 0.024, 0.021), 0.0024, sub=1), red, 0.05)
    bail(it, sv, 0.112)


@made('monolith_charm', 0.18, turn=(0.05, 0, 0.55))
def monolith_charm(it):
    b = tablet(rounded(0.68, 1.0, 9), 0.068, 0.054, dome=0.12, n=36)
    kit.noise_displace(b, 0.0032, 0.022, seed=5)
    kit.noise_displace(b, 0.0012, 0.006, seed=8)
    lines = [[(x0 * 0.034, y0 * 0.05, k * 0.028), (x1 * 0.034, y1 * 0.05, k * 0.028)] for k in (-1, 1) for x0, y0, x1, y1 in ((-0.8, 0.8, 0.8, 0.8), (0, 0.8, 0, -0.2), (-0.8, 0.2, 0, -0.2), (0.8, 0.2, 0, -0.2), (-0.8, -0.8, -0.8, -0.35), (0.8, -0.8, 0.8, -0.35), (-0.8, -0.8, 0.8, -0.8), (-0.35, 0.5, 0.35, 0.5))]
    v = surface.veins(b, lines, 0.0032, 0.0055)
    it.add(b, paint('#8a8b8d', 'stone', edge=0.7, vary=0.1), 2.0)
    it.add(v, glow('#ffbc58', 2.0), 0)
    it.add(ring((0, 0.076, 0), 0.0135, 0.0046, rot=(math.pi / 2, 0, 0), seg=18), metal('#5b5d64', 0.45), 0.4)


@made('razorhand_talisman', 0.21, turn=(0, 0, 0.3))
def razorhand_talisman(it):
    iron, st, sv = metal('#3f4047', 0.42), metal('#8b9098', 0.34), metal('#dfe3e8', 0.12)
    it.add(kit.shade_flat(lathe([(0, 0.016), (0.024, 0.014), (0.034, 0.004), (0.034, -0.008), (0, -0.01)], c=(0, -0.05, 0), rot=(math.pi / 2, 0, 0), seg=10)), iron, 0.9)
    it.add(rivets([(math.cos(a) * 0.022, -0.05 + math.sin(a) * 0.022, 0.0135) for a in [i / 5 * 6.283 + 0.3 for i in range(5)]], 0.0048), sv, 0.3)
    for i in range(5):
        a = math.radians(90 + (i - 2) * 27)
        d = (math.cos(a), math.sin(a), 0)
        c = (0, -0.05, 0)
        L = 0.118 + 0.022 * (2 - abs(i - 2))
        for j, (r0, r1, w) in enumerate(((0.026, 0.048, 0.0115), (0.046, 0.066, 0.0098))):  # knuckle plates
            it.add(kit.shade_flat(tube([add(c, mul(d, r0)), add(c, mul(d, r1))], [w, w * 0.92], seg=8, sq=0.7, samples=1)), st if j else iron, 0.3)
        it.add(blade(add(c, mul(d, 0.06)), add(c, mul(d, 0.06 + L)), 0.017, 0.0062, 'ridge', lambda t: 1 - 0.93 * t ** 1.4, 0.05 * (i - 2) / 2, steps=12), sv, 0.6)
    bail(it, iron, -0.096, 0.012, 0.0042)


@made('wyrmcoil_medal', 0.2, tris=2100, turn=(0, 0, 0.35), ghost_share=0.12)
def wyrmcoil_medal(it):
    g, red = metal('#cf9a34', 0.32), paint('#9a1c18', 'gem', rough=0.2, wash=0.9)
    n = 40
    C = lambda t: (math.cos(1.9 - t * 6.9) * (0.074 - 0.008 * t), math.sin(1.9 - t * 6.9) * (0.074 - 0.008 * t), 0.014 - 0.022 * t)
    pts = [C(i / n) for i in range(n + 1)]
    rad = [0.0125 + 0.0068 * math.sin(min(1, i / n * 1.5) * math.pi) * (1 if i < n * 0.66 else 0) - 0.0118 * max(0, i / n - 0.5) / 0.5 for i in range(n + 1)]
    it.add(tube(pts, [max(0.0008, r) for r in rad], seg=12, samples=2), g, 1.5)
    for i in range(1, n - 4):
        p = pts[i]
        o = kit.norm((p[0], p[1], 0))
        it.add(kit.shade_flat(spike(add(p, mul(o, rad[i] * 0.75)), add(o, mul(kit.norm(kit.sub(pts[i + 1], p)), 0.7)), 0.02 * (1 - 0.55 * i / n), 0.0055, 4)), red, 0.1)
        if i % 1 == 0:
            it.add(tube([add(p, add(mul(o, s * rad[i] * 0.6), (0, 0, rad[i] * 0.86 - abs(s) * 0.003))) for s in (-1, 0, 1)], 0.0014, seg=4, samples=2), red, 0)
    h, d = pts[0], kit.norm(kit.sub(pts[0], pts[1]))
    nr = (-d[1], d[0], 0)
    Q = lambda a, b, z=0.0: add(h, add(mul(d, a), add(mul(nr, b), (0, 0, z))))
    it.add(kit.fuse([ball(Q(0.008, 0), 0.0185, sq=(1, 1, 0.85)), tube([Q(0.014, 0.002), Q(0.036, 0.002), Q(0.05, -0.001)], [0.014, 0.0105, 0.0078], seg=10), tube([Q(0.012, -0.012), Q(0.03, -0.017), Q(0.042, -0.018)], [0.0085, 0.0065, 0.0045], seg=8)], 0.0019, 1), g, 0.9)
    for z in (-1, 1):
        it.add(tube([Q(0.0, 0.01, z * 0.01), Q(-0.02, 0.026, z * 0.016), Q(-0.044, 0.032, z * 0.014)], [0.0062, 0.0046, 0.0005], seg=7), red, 0.25)
        it.add(ball(Q(0.018, 0.008, z * 0.0115), 0.0038, sub=1), glow('#ffe060', 3), 0.08)
        for a in (0.024, 0.034, 0.044):
            it.add(spike(Q(a, -0.004, z * 0.005), mul(nr, -1), 0.0085, 0.0018, 4), paint('#fff4dc', 'bone'), 0.05)
    tk.jewel(it, '#ff7a1c', (0, 0, 0.0), 0.034, 10, 1.1, clear=0.25)
    it.add(ring((0, 0, -0.004), 0.036, 0.0046, rot=(math.pi / 2, 0, 0), seg=30), g, 0.4)
    bail(it, g, 0.106)


@made('honeycomb_pendant', 0.19, tex=480, turn=(0, 0, 0.35), ghost_share=0.22)
def honeycomb_pendant(it):
    wax, amber = paint('#d9a030', 'gem', rough=0.34, wash=0.8), '#ffa81c'
    H = 0.024
    cells = [(q, r) for q in range(-2, 3) for r in range(-2, 3) if abs(q + r) <= 2]
    for q, r in cells:
        x, y = (q + r / 2) * H * 1.75, r * H * 1.52
        it.add(ring((x, y, 0), H * 0.96, 0.0046, rot=(math.pi / 2, 0, 0), seg=6, flat=2.6), wax, 0.45)
        if (q * 3 + r) % 4 == 0:
            it.ghost(kit.transform(kit.shade_flat(lathe([(0, 0.007), (H * 0.86, 0.004), (H * 0.86, -0.006), (0, -0.006)], seg=6)), rot=(math.pi / 2, 0, 0), at=(x, y, 0)), amber, top='#ffe8a0', alpha=0.62, glow=0.4, flat=True)
        else:
            it.add(kit.shade_flat(lathe([(0, 0.003), (H * 0.9, 0.003), (H * 0.9, -0.005), (0, -0.005)], c=(x, y, 0), rot=(math.pi / 2, 0, 0), seg=6)), paint(amber if (q + r) % 2 else '#c07812', 'glow', emit=0.35), 0.15)
    br, blk = metal('#d0a040', 0.3), paint('#1c1614', 'fur', edge=0.4)
    for x, y, a in ((-0.03, 0.036, 0.6), (0.036, -0.022, -0.9)):
        d = (math.cos(a), math.sin(a), 0)
        P = lambda t, z=0.0, s=0.0: add((x, y, 0.017), (d[0] * t - d[1] * s, d[1] * t + d[0] * s, z))
        for j, (t, r) in enumerate(((-0.015, 0.0075), (-0.0085, 0.0102), (-0.001, 0.0102), (0.007, 0.0092), (0.017, 0.0088), (0.027, 0.0068))):
            it.add(ball(P(t), r, sub=2), blk if j % 2 == 0 else br, 0.25)
        for s in (-1, 1):
            it.add(tube([P(0.013, 0.006, s * 0.004), P(0.004, 0.012, s * 0.018), P(-0.012, 0.012, s * 0.024)], [0.002, 0.0066, 0.004], seg=7, sq=0.3, samples=3), silver(), 0.2)
            it.add(tube([P(0.03, 0.003, s * 0.002), P(0.037, 0.008, s * 0.007)], 0.0011, seg=4, samples=1), blk, 0.05)
    bail(it, br, 0.094)


@made('nightwing_ruby', 0.22, turn=(0, 0, 0.3), ghost_share=0.12)
def nightwing_ruby(it):
    sv = metal('#8d8d8a', 0.42, wash=1.0)
    for k in (-1, 1):
        def mem(u, v, k=k):
            a = math.radians(38 - 128 * u)
            R = 0.115 - 0.014 * abs(math.sin(u * 3 * math.pi)) - 0.03 * u
            r = 0.012 + (R - 0.012) * v
            return (k * (0.012 + math.cos(a) * r), 0.012 + math.sin(a) * r * 0.86, 0.007 * math.sin(v * 3.14))
        it.add(sheet(mem, 36, 12, 0.0042, 'wing'), paint('#6f6d70', 'leather', edge=0.6, rough=0.45), 1.2)
        for i in range(4):
            u = i / 3
            it.add(tube([mem(u, 0), add(mem(u, 0.5), (0, 0, 0.004)), mem(u, 1.06)], [0.0062, 0.0046, 0.0006], seg=7, samples=4), sv, 0.45)
        it.add(tube([(k * 0.014, 0.02, 0.002), (k * 0.055, 0.075, 0.004), (k * 0.105, 0.09, 0)], [0.0085, 0.0062, 0.0006], seg=8, samples=5), sv, 0.6)
        it.add(spike((k * 0.055, 0.076, 0.004), (k * 0.1, 1, 0), 0.022, 0.0042, 5), sv, 0.15)
    dr = lambda k: kit.shade_flat(kit.transform(lathe([(0, 0.05 * k), (0.012 * k, 0.02 * k), (0.026 * k, -0.018 * k), (0.018 * k, -0.04 * k), (0, -0.054 * k)], c=(0, -0.012, 0.012), seg=8), scale=(1, 1, 0.75), pivot=(0, -0.012, 0.012)))
    it.add(dr(0.94), paint('#a80a18', 'gem', emit=0.55, rough=0.06), 0.9)
    it.ghost(dr(1.05), '#ff4a58', top='#ffd0d0', alpha=0.28, flat=True)
    it.add(kit.fuse([ball((0, 0.045, 0.008), 0.0145, sq=(1, 0.95, 0.8)), ball((0, 0.038, 0.018), 0.0075)], 0.002, 1), sv, 0.5)
    for k in (-1, 1):
        it.add(tube([(k * 0.007, 0.055, 0.006), (k * 0.0125, 0.074, 0.006)], [0.0056, 0.0005], seg=5, samples=2), sv, 0.12)
        it.add(ball((k * 0.0056, 0.047, 0.0185), 0.0022, sub=1), glow('#ff2a30', 3), 0.05)
    bail(it, sv, 0.09)


@made('riddler_medal', 0.21, turn=(0, 0, 0.35))
def riddler_medal(it):
    sand, g, lap, br = paint('#c99d62', 'stone', edge=0.6), gold(0.34), paint('#1c3a9a', 'gem', rough=0.22), metal('#a5713a', 0.4)
    for k in (-1, 1):
        for i in range(7):
            a = math.radians(66 - 21 * i)
            it.add(tk.leaf((k * 0.02, -0.004, -0.008), (k * math.cos(a), math.sin(a), 0), 0.104 - 0.006 * abs(i - 2), 0.0112, 0.004, -k * 0.08), br if i % 2 else g, 0.35)
    def nemes(u, v):  # the striped headcloth
        a = (u - 0.5) * 3.4
        r = 0.036 + 0.02 * v
        return (math.sin(a) * r * (1.0 + 0.25 * v), 0.056 - 0.105 * v + 0.012 * math.cos(a), math.cos(a) * r * 0.62 - 0.004)
    for j in range(9):
        v0 = j / 9
        it.add(sheet(lambda u, v, v0=v0: nemes(u, v0 + v / 9), 20, 2, 0.006, 'cloth'), g if j % 2 else lap, 0.25)
    it.add(ball((0, 0.056, -0.004), 0.037, sq=(1, 0.62, 0.72), sub=3), g, 0.5)
    it.add(ball((0, 0.012, -0.006), 0.05, sq=(0.92, 1.05, 0.3), sub=3), g, 0.4)  # its closed back
    face = kit.fuse([ball((0, 0.026, 0.014), 0.0275, sq=(0.86, 1.16, 0.72)), ball((0, 0.004, 0.022), 0.0125, sq=(1.1, 0.8, 0.9)), tube([(0, 0.036, 0.034), (0, 0.022, 0.04)], [0.0036, 0.0058], seg=8), tube([(-0.0085, 0.0105, 0.031), (0, 0.0095, 0.0345), (0.0085, 0.0105, 0.031)], 0.0034, seg=7)], 0.0017, 1)
    for k in (-1, 1):
        kit.inflate(face, (k * 0.0105, 0.031, 0.034), 0.0075, -0.0028)
    it.add(face, sand, 1.1)
    for k in (-1, 1):
        it.add(ball((k * 0.0105, 0.031, 0.0305), 0.0044, sq=(1.4, 0.8, 0.7), sub=2), glow('#7ae0ff', 1.6), 0.1)
        it.add(tube([(k * 0.003, 0.038, 0.034), (k * 0.011, 0.041, 0.034), (k * 0.02, 0.036, 0.027)], [0.0014, 0.002, 0.0008], seg=5), lap, 0)
        it.add(tube([(k * 0.022, -0.045, 0.012), (k * 0.026, -0.066, 0.026), (k * 0.026, -0.072, 0.044)], [0.0125, 0.0105, 0.0095], seg=8), sand, 0.4)
    it.add(tube([(0, -0.004, 0.03), (0, -0.022, 0.034), (0, -0.034, 0.038)], [0.005, 0.0044, 0.0056], seg=7), lap, 0.2)
    it.add(ball((0, -0.038, 0.002), 0.031, sq=(1, 0.9, 0.7), sub=3), sand, 0.5)
    it.add(tube([(0, 0.062, 0.022), (0, 0.078, 0.03), (0.0, 0.088, 0.024)], [0.0048, 0.006, 0.002], seg=7), g, 0.2)
    bail(it, g, 0.098)


@made('last_breath_charm', 0.18, turn=(0, 0, 0.35), ghost_share=0.14)
def last_breath_charm(it):
    it.extend(tk.skull((0, 0, 0), 0.05, bone='#e6dcc2', eyes='#a888e0'))
    rust = metal('#6a4634', 0.62, vary=0.15)
    o = ring((0, 0.012, -0.022), 0.084, 0.0062, rot=(math.pi / 2, 0, 0), seg=44)
    kit.noise_displace(o, 0.0016, 0.012, seed=4)
    it.add(o, rust, 0.8)
    for i in range(8):
        a = i / 8 * 6.283 + 0.39
        it.add(spike((math.cos(a) * 0.084, 0.012 + math.sin(a) * 0.084, -0.022), (math.cos(a), math.sin(a), 0), 0.02, 0.0055, 5), rust, 0.15)
    for k in (-1, 1):
        it.add(limb((k * 0.036, 0.022, -0.02), (k * 0.082, 0.022, -0.022), 0.0036, 0.0036, seg=6), rust, 0.15)
        it.ghost(tube([(k * 0.018, 0.002, 0.044), (k * 0.026, 0.02, 0.062), (k * 0.034, 0.045, 0.06), (k * 0.026, 0.072, 0.05)], [0.005, 0.0085, 0.0068, 0.0008], seg=8, samples=4), '#b8a0f0', top='#efe8ff', alpha=0.45, glow=0.3)
    bail(it, rust, 0.106)


@made('thunderhead_pendant', 0.2, turn=(0, 0, 0.3))
def thunderhead_pendant(it):
    rnd = random.Random(5)
    cl = kit.fuse([ball((x, y, z), r) for x, y, z, r in ((0, 0.045, 0, 0.036), (-0.036, 0.036, 0.004, 0.028), (0.04, 0.034, 0, 0.03), (-0.068, 0.022, 0, 0.02), (0.07, 0.022, 0.002, 0.021), (-0.016, 0.022, 0.014, 0.026), (0.022, 0.018, 0.014, 0.025), (0.014, 0.068, 0, 0.024), (-0.022, 0.064, 0, 0.022))], 0.0032, 0)
    it.add(cl, paint('#2c3358', 'stone', rough=0.4, edge=0.7, wash=1.0), 1.8)
    swirls = [tube([(cx + math.cos(t * 6) * 0.02 * (1 - 0.7 * t), cy + math.sin(t * 6) * 0.02 * (1 - 0.7 * t), 0.034 + 0.006 * t) for t in [i / 12 for i in range(13)]], 0.002, seg=5, samples=1) for cx, cy in ((-0.03, 0.034), (0.034, 0.034), (0.002, 0.05))]
    it.add(kit.join(swirls, 'swirl'), paint('#6a78a8', 'stone'), 0)
    def bolt(x, top, L, lean, w):
        z = [(x, top), (x + lean * 0.35 - 0.012, top - L * 0.36), (x + lean * 0.4 + 0.014, top - L * 0.4), (x + lean, top - L)]
        out = [(z[0][0] - w, z[0][1]), (z[1][0] - w, z[1][1]), (z[2][0] - w * 0.9, z[2][1] - 0.004), z[3], (z[2][0] + w, z[2][1] + 0.004), (z[1][0] + w * 1.4, z[1][1] + 0.006), (z[0][0] + w, z[0][1])]
        return kit.plate(out, 0.009, bevel=0.001)
    it.add(bolt(0.0, 0.012, 0.125, 0.012, 0.0095), glow('#4ae8ff', 2.6), 0.6)
    it.add(bolt(-0.045, 0.012, 0.085, -0.026, 0.0068), glow('#ffd84a', 2.4), 0.45)
    it.add(bolt(0.05, 0.01, 0.09, 0.03, 0.0068), glow('#ffd84a', 2.4), 0.45)
    bail(it, silver(), 0.102)


@made('worldheart_orb', 0.24, turn=(0.1, 0, 0.35), ghost_share=0.3)
def worldheart_orb(it):
    tk.orb(it, '#c8b0ff', 1.4, R=0.115, inner=0.84, glass='#ffe8b0', top='#ffffff', alpha=0.3, ribbons=[('#ffb42a', 2.4, 4, 0.0062), ('#ff5a8a', 2.0, 3, 0.0045), ('#3ae0c0', 2.0, 3, 0.0045), ('#4a8aff', 2.2, 3, 0.0045), ('#ffffff', 3.5, 5, 0.0028)])
    g = gold(0.2)
    rnd = random.Random(3)
    for j, tilt in enumerate(((0.35, 0, 0.5), (math.pi / 2, 0, 0.9), (1.1, 0, -0.7))):  # arcs that touch nothing
        M = kit.rot_f(tilt)
        R = 0.142 + 0.008 * j
        for a0 in (0.2, 2.3, 4.4):
            pts = [kit.F(M @ kit.V((math.cos(a) * R, 0, math.sin(a) * R))) for a in [a0 + i / 14 * 1.55 for i in range(15)]]
            it.add(tube(pts, [0.0012 + 0.0062 * math.sin(i / 14 * math.pi) ** 0.5 for i in range(15)], seg=7, samples=1), g, 0.4)
            for q in (0.35, 0.78, 1.2):
                p = kit.F(M @ kit.V((math.cos(a0 + q) * R, 0, math.sin(a0 + q) * R)))
                it.add(kit.shade_flat(ball(p, 0.0105, sub=1)), g, 0.08)


# ---------------------------------------------------------------- runes

RUN = dict(turn=(0.05, 0, 0.35), fill=0.92)


@made('peatbog_rune', 0.2, **RUN)
def peatbog_rune(it):
    ol = shard(3, 11, 0.16, 1.15)
    o = tablet(ol, 0.085, 0.034)
    kit.noise_displace(o, 0.005, 0.03, seed=3)
    it.add(o, paint('#565a52', 'stone', edge=0.6, vary=0.12), 1.8)
    bark, lich = paint('#3a2a1c', 'wood', wash=1.0), paint('#8a9a5a', 'fur', edge=0.6)
    for i, p in enumerate(along_edge(ol, 0.085, 17)):
        q = along_edge(ol, 0.085, 17)[(i + 1) % 17]
        b = tube([p, lerp(p, q, 0.5), q], [0.0125, 0.0155, 0.0115], seg=7, sq=1.3, samples=2)
        kit.noise_displace(b, 0.004, 0.012, seed=i)
        it.add(b, bark, 0.4)
    rnd = random.Random(2)
    it.add(kit.join([ball((rnd.uniform(-0.07, 0.07), rnd.uniform(-0.08, 0.08), k * 0.0165), rnd.uniform(0.005, 0.012), sq=(1, 1, 0.3), sub=1) for k in (-1, 1) for _ in range(16)], 'lichen'), lich, 0)
    glyph(it, 'marsh', '#a8b82a', 0.05, 0.0185, 0.0044, 1.8)


@made('venomcoil_rune', 0.2, **RUN)
def venomcoil_rune(it):
    jade, br = paint('#0f6a44', 'gem', rough=0.14, wash=0.9), metal('#a5713a', 0.38)
    it.add(tablet(ngon(24), 0.076, 0.03, dish=0.004), jade, 1.3)
    n = 60
    pts = [(math.cos(a) * (0.084 - 0.0 * i), math.sin(a) * 0.084, 0.012 * math.sin(a / 2 + 0.4)) for i, a in enumerate([1.2 + i / n * 6.9 for i in range(n + 1)])]
    it.add(tube(pts, [0.0155 * min(1, 0.05 + (n - i) / n * 2.2) for i in range(n + 1)], seg=9, samples=1), br, 1.2)
    for i in range(0, n - 6):
        p, q = pts[i], pts[i + 1]
        d, o = kit.norm(kit.sub(q, p)), kit.norm((p[0], p[1], 0))
        for s in (-0.5, 0.5):
            nn = kit.norm(add(mul(o, 0.6), (0, 0, s * 2)))
            it.add(surface.scale_plate(add(p, mul(nn, 0.0145 * min(1, 0.05 + (n - i) / n * 2.2))), nn, d, 0.0125, 0.0155, 0.12), br, 0)
    h = pts[0]
    d = kit.norm(kit.sub(pts[0], pts[1]))
    it.add(ball(add(h, mul(d, 0.012)), 0.021, sq=(1, 1, 0.75), sub=3), br, 0.4)
    for z in (-1, 1):
        it.add(ball(add(h, add(mul(d, 0.02), (0, 0.004, z * 0.0125))), 0.0042, sub=1), glow('#e8ff2a', 3), 0.08)
    glyph(it, 'coil', '#e0ff1c', 0.05, 0.0135, 0.0046, 2.6)


@made('driftreef_rune', 0.2, **RUN)
def driftreef_rune(it):
    ol = shard(8, 10, 0.1, 1.2)
    o = tablet(ol, 0.084, 0.034, dome=0.55)
    kit.noise_displace(o, 0.004, 0.02, seed=4)
    it.add(o, paint('#8fc4b8', 'stone', edge=0.6, vary=0.12), 1.8)
    rnd = random.Random(5)
    gray = paint('#a9a69c', 'bone', wash=1.0)
    for i in range(20):
        a = rnd.uniform(0, 6.28)
        R = ol(a) * 0.084 * rnd.uniform(0.82, 1.0)
        s = rnd.uniform(0.0085, 0.0145)
        k = 1 if i % 3 else -1
        c = (math.cos(a) * R, math.sin(a) * R, k * 0.011)
        b = lathe([(0, s * 0.45), (s * 0.4, s * 0.55), (s * 0.5, s * 0.85), (s * 0.62, s * 0.8), (s * 1.0, 0), (0, 0)], seg=8)
        it.add(kit.aim(b, kit.norm((math.cos(a) * 0.5, math.sin(a) * 0.5, k)), c), gray, 0.22)
        it.add(ball(add(c, mul(kit.norm((math.cos(a) * 0.5, math.sin(a) * 0.5, k)), s * 0.55)), s * 0.32, sub=1), paint('#2c2a28', 'stone'), 0)
    coral = paint('#f09a8a', 'stone', edge=0.6)
    for a0 in (0.6, 2.7, 4.6):
        b = (math.cos(a0) * ol(a0) * 0.078, math.sin(a0) * ol(a0) * 0.078, 0.004)
        for j in range(3):
            a = a0 + (j - 1) * 0.5
            it.add(tube([b, add(b, (math.cos(a) * 0.017, math.sin(a) * 0.017, 0.006)), add(b, (math.cos(a + 0.2) * 0.034, math.sin(a + 0.2) * 0.034, 0.002))], [0.0062, 0.005, 0.0046], seg=6), coral, 0.2)
    glyph(it, 'tide', '#28f0d8', 0.05, 0.019, 0.0044, 2.4)


@made('silkbound_rune', 0.2, **RUN)
def silkbound_rune(it):
    ol = ngon(8, math.pi / 8)
    it.add(kit.shade_flat(tablet(ol, 0.086, 0.028, n=16)), paint('#1c1a22', 'gem', rough=0.12), 1.2)
    silk = paint('#eceef2', 'cloth', edge=0.5)
    rnd = random.Random(6)
    for i in range(15):
        a = rnd.uniform(0, math.pi)
        off = rnd.uniform(-0.055, 0.055)
        d, n = (math.cos(a), math.sin(a)), (-math.sin(a), math.cos(a))
        L = math.sqrt(max(0.0004, 0.088 ** 2 - off ** 2))
        for k in (-1, 1):
            it.add(tube([(n[0] * off + d[0] * t * L, n[1] * off + d[1] * t * L, k * 0.0175 * (1 if abs(t) < 1 else 0)) for t in (-1, -0.94, 0, 0.94, 1)], 0.0011 + 0.0008 * rnd.random(), seg=4, samples=1), silk, 0.22)
    glyph(it, 'web', '#cdb8ff', 0.052, 0.0145, 0.0036, 1.8)


@made('dripstone_rune', 0.2, turn=(0.05, 0, 0.35), ghost_share=0.3)
def dripstone_rune(it):
    ol = rounded(0.9, 1.0, 3)
    o = tablet(ol, 0.08, 0.032, dome=0.5)
    kit.noise_displace(o, 0.0045, 0.018, seed=6)
    it.add(o, paint('#5f7058', 'stone', vary=0.14), 1.4)
    glyph(it, 'ooze', '#b8ff1c', 0.05, 0.0175, 0.0048, 2.8)
    sl = [tablet(ol, 0.0845, 0.04, dome=0.4)]
    for i, (x, L) in enumerate(((-0.058, 0.03), (-0.03, 0.055), (0.0, 0.034), (0.026, 0.066), (0.055, 0.026))):
        y = -0.078 * (1 - (abs(x) / 0.075) ** 3) ** (1 / 3)
        sl.append(tube([(x, y + 0.016, 0.006), (x, y - L * 0.5, 0.006), (x, y - L, 0.006)], [0.0135, 0.0072, 0.0092], seg=10, samples=4))
    it.ghost(kit.fuse(sl, 0.0045, 2), '#b4e02a', top='#f0ffa0', alpha=0.42, glow=0.08)


@made('strongbox_rune', 0.2, **RUN)
def strongbox_rune(it):
    ol = ngon(8, math.pi / 8)
    sv, dk = metal('#d3d7dd', 0.2), metal('#8c929b', 0.3)
    it.add(kit.shade_flat(tablet(ol, 0.088, 0.034, dish=0.012, n=20)), sv, 1.4)
    it.add(kit.shade_flat(ring((0, 0, 0), 0.0915, 0.0095, rot=(math.pi / 2, math.pi / 8, 0), seg=8, rseg=6, flat=1.7)), dk, 0.8)
    it.add(rivets([(math.cos(a) * 0.076, math.sin(a) * 0.076, k * 0.0165) for a in [i / 8 * 6.283 for i in range(8)] for k in (-1, 1)], 0.0072), dk, 0.6)
    it.add(ring((0, 0, 0), 0.062, 0.003, rot=(math.pi / 2, 0, 0), seg=40, flat=4.2), dk, 0.4)
    glyph(it, 'vault', '#d8f4ff', 0.05, 0.0125, 0.0042, 2.6)


@made('sunken_cartouche', 0.22, **RUN)
def sunken_cartouche(it):
    ol = rounded(0.62, 1.0, 3.2)
    g, lap = metal('#cf9a34', 0.34, wash=1.0), paint('#1c3a9a', 'gem', rough=0.2)
    it.add(tablet(ol, 0.1, 0.03, dish=0.008), g, 1.4)
    rim(it, ol, 0.1, g, 0.0092)
    it.add(limb((-0.062, -0.106, 0), (0.062, -0.106, 0), 0.0095, 0.0095, seg=12), g, 0.6)
    for i in range(20):
        a = i / 20 * 6.283
        p, q = [(math.cos(b) * ol(b) * 0.1, math.sin(b) * ol(b) * 0.1, 0) for b in (a, a + 0.14)]
        it.add(tube([p, q], 0.0097, seg=8, samples=1), lap, 0)
    for y in (0.066, -0.066):
        for d in (-0.006, 0.006):
            it.add(tube([(-0.036, y + d, 0.0115), (0.036, y + d, 0.0115)], 0.003, seg=5, samples=1), lap, 0)
    glyph(it, 'ankh', '#ffb82a', 0.046, 0.0125, 0.0046, 2.4)


@made('sidelong_rune', 0.2, **RUN)
def sidelong_rune(it):
    ol = shard(21, 8, 0.32, 1.25)
    m = paint('#4a1c66', 'gem', rough=0.14, edge=0.6)
    rnd = random.Random(4)
    for i, (y0, y1, dx, rot) in enumerate(((-1.3, -0.42, 0.012, 0.1), (-0.36, 0.18, -0.009, -0.07), (0.24, 0.62, 0.014, 0.09), (0.68, 1.3, -0.004, -0.14))):  # planes that slipped
        pts = []
        for a in [j / 40 * 6.283 for j in range(40)]:
            r = ol(a) * 0.082
            x, y = math.cos(a) * r, math.sin(a) * r
            if y0 * 0.082 <= y <= y1 * 0.082:
                pts.append((x, y))
        for yy in (y0, y1):
            xs = [math.cos(a) * ol(a) * 0.082 for a in [j / 200 * 6.283 for j in range(200)] if abs(math.sin(a) * ol(a) - yy) < 0.03]
            if xs:
                pts += [(min(xs), yy * 0.082), (max(xs), yy * 0.082)]
        if len(pts) < 3:
            continue
        o = hull([(x * k, y, z) for x, y in pts for k, z in ((1, 0.007), (0.9, 0.017), (1, -0.007), (0.9, -0.017))])
        kit.transform(o, rot=(0, rot * 2, rot), at=(dx, 0, 0.008 * (-1) ** i))
        it.add(o, m, 0.8)
        strokes = []
        for s in _dense('chaos'):  # only the runs that lie on this slice
            run = []
            for p in s + [(9, 9)]:
                if y0 * 0.082 - 0.004 <= p[1] * 0.052 <= y1 * 0.082 + 0.004:
                    run.append(p)
                else:
                    if len(run) > 2:
                        strokes.append(run)
                    run = []
        if strokes:
            it.add(kit.transform(draw(strokes, lambda x, y: (x * 0.052, y * 0.052, 0.0178), 0.0042), rot=(0, rot * 2, rot), at=(dx, 0, 0.008 * (-1) ** i)), glow('#ff2ab4', 3), 0)


def _dense(name):
    """A sign's strokes with points close enough to be cut in slices."""
    return [[(a[0] + (b[0] - a[0]) * t / 10, a[1] + (b[1] - a[1]) * t / 10) for a, b in zip(s, s[1:]) for t in range(11)] for s in SIGNS[name]]


@made('forgewall_rune', 0.2, **RUN)
def forgewall_rune(it):
    ol = ngon(6, 0)
    iron, st = paint('#35363c', 'metal', rough=0.5, edge=0.7), metal('#7d828a', 0.36)
    o = tablet(ol, 0.088, 0.036, dish=0.008, n=22)
    kit.noise_displace(o, 0.0016, 0.012, seed=5)
    it.add(o, iron, 1.4)
    for i in range(6):
        a = i / 6 * 6.283
        c, s = math.cos(a), math.sin(a)
        it.add(kit.shade_flat(lathe([(0, 0.011), (0.0095, 0.011), (0.0115, 0.006), (0.0115, -0.03), (0, -0.03)], c=(c * 0.074, s * 0.074, 0.018), rot=(math.pi / 2, 0, 0), seg=6)), st, 0.35)
        m = a + math.pi / 6
        it.add(box((math.cos(m) * 0.082, math.sin(m) * 0.082, 0), (0.016, 0.034, 0.05), rot=(0, 0, m), bevel=0.003), st, 0.35)
    rim(it, ol, 0.088, iron, 0.0088, n=60)
    glyph(it, 'hammer', '#a8d0ec', 0.046, 0.0155, 0.0046, 2.6)


@made('cindercrack_rune', 0.2, **RUN)
def cindercrack_rune(it):
    ol = shard(12, 9, 0.2, 1.2)
    pts = [(math.cos(a) * ol(a) * 0.086, math.sin(a) * ol(a) * 0.086) for a in [i / 9 * 6.283 for i in range(9)]]
    crack = [(-0.02, 0.1), (0.008, 0.045), (-0.012, 0.01), (0.012, -0.035), (-0.004, -0.11)]
    ob = paint('#141216', 'gem', rough=0.06, edge=0.8)
    for k in (-1, 1):  # two halves, the fire between them
        side = [p for p in pts if (p[0] - 0) * k > 0.01]
        out = side + [(x + k * 0.0042, y) for x, y in crack if abs(y) < 0.1]
        q = [(x, y, z) for x, y in out for z in (0.009, -0.009)] + [(x * 0.82 + k * 0.004, y * 0.82, z) for x, y in out for z in (0.0185, -0.0185)]
        it.add(hull(q), ob, 1.2)
    fire = glow('#ff5a14', 3.2)
    it.add(tube([(x, y * 0.9, 0) for x, y in crack], 0.0075, seg=6, sq=2.0, samples=1), fire, 0.4)
    glyph(it, 'brand', '#ff7a1c', 0.05, 0.019, 0.0042, 3)


@made('glacierheart_rune', 0.2, turn=(0.05, 0, 0.35), ghost_share=0.25)
def glacierheart_rune(it):
    ol = shard(17, 8, 0.22, 1.25)
    def body(k):
        return hull([(math.cos(a) * ol(a) * 0.082 * k * f, math.sin(a) * ol(a) * 0.082 * k * f, z * k) for a in [i / 8 * 6.283 for i in range(8)] for f, z in ((1, 0.007), (1, -0.007), (0.78, 0.0195), (0.78, -0.0195))])
    it.add(body(0.9), paint('#7fcfe8', 'gem', emit=0.25, rough=0.1), 1.2)
    glyph(it, 'frost', '#e0fbff', 0.05, 0.0182, 0.004, 2.8)
    it.ghost(body(1.0), '#b8ecfa', top='#ffffff', alpha=0.36, flat=True)
    fr = paint('#f2fbff', 'paint', rough=0.2, edge=0.8)
    for i, p in enumerate(along_edge(ol, 0.076, 14)):
        d = kit.norm((p[0], p[1], 0.03 * (-1) ** i))
        it.add(crystal(p, d, 0.032 + 0.014 * (i % 3), 0.0068, 5, 0.6), fr, 0.22)


@made('ossuary_rune', 0.2, **RUN)
def ossuary_rune(it):
    ivory, bone, rust = paint('#dccfa8', 'bone', wash=1.0, vary=0.1), paint('#c8b88c', 'bone', wash=1.0), metal('#6a4634', 0.62, vary=0.15)
    o = tablet(ngon(20), 0.064, 0.03, dome=0.5)
    kit.noise_displace(o, 0.002, 0.014, seed=2)
    it.add(o, ivory, 1.2)
    for i in range(12):  # finger bones stacked round it
        a = i / 12 * 6.283
        c, s = math.cos(a + 0.26), math.sin(a + 0.26)
        p, q = (math.cos(a) * 0.076, math.sin(a) * 0.076, 0.006 * (-1) ** i), (math.cos(a + 0.56) * 0.076, math.sin(a + 0.56) * 0.076, 0.006 * (-1) ** i)
        it.add(tube([p, lerp(p, q, 0.5), q], [0.0078, 0.0058, 0.0078], seg=8, samples=3), bone, 0.3)
        for e in (p, q):
            for w in (-1, 1):
                it.add(ball(add(e, (math.cos(a) * w * 0.0052, math.sin(a) * w * 0.0052, 0)), 0.0074, sub=1), bone, 0.08)
    for i in range(4):
        a = i / 4 * 6.283 + 0.6
        c, s = math.cos(a), math.sin(a)
        for k in (-1, 1):
            it.add(tube([(c * 0.05, s * 0.05, k * 0.012), (c * 0.052, s * 0.052, k * 0.021), (c * 0.086, s * 0.086, k * 0.018), (c * 0.092, s * 0.092, k * 0.006)], 0.0044, seg=6, samples=2), rust, 0.25)
    glyph(it, 'grave', '#58e0c8', 0.042, 0.016, 0.004, 2.2)


@made('hornbrand_rune', 0.21, **RUN)
def hornbrand_rune(it):
    ol = rounded(0.82, 1.0, 5)
    br = paint('#5a1c1a', 'metal', rough=0.42, wash=1.0, edge=0.8)
    o = tablet(ol, 0.078, 0.034, dome=0.4, n=34)
    kit.deform(o, lambda p: (p[0], p[1], p[2] * (1 + 0.16 * math.sin(p[0] * 90 + 12 * math.sin(p[1] * 30)))))
    it.add(o, br, 1.6)
    blk = paint('#221518', 'bone', rough=0.4, edge=0.6)
    for k in (-1, 1):
        it.add(tube([(k * 0.045, 0.068, 0), (k * 0.085, 0.085, 0.004), (k * 0.096, 0.125, 0.008), (k * 0.07, 0.15, 0.006)], [0.0155, 0.0125, 0.0085, 0.0006], seg=9, samples=6), blk, 0.6)
        for y, L in ((0.03, 0.032), (-0.01, 0.028), (-0.05, 0.034)):
            it.add(tube([(k * 0.06, y, 0), (k * (0.06 + L * 0.6), y - 0.004, 0), (k * (0.06 + L), y + 0.012, 0)], [0.0095, 0.0068, 0.0005], seg=6), blk, 0.25)
        it.add(tube([(k * 0.052, 0.07, 0.014), (k * 0.06, 0.02, 0.02), (k * 0.048, -0.03, 0.02), (k * 0.056, -0.074, 0.012)], 0.0058, seg=7, samples=5), br, 0.5)
    it.add(spike((0, -0.072, 0), (0, -1, 0), 0.034, 0.012, 6), blk, 0.25)
    glyph(it, 'fiend', '#ff1c24', 0.046, 0.0205, 0.0046, 3)


@made('afterglow_rune', 0.21, turn=(0.15, 0, 0.35), ghost_share=0.12)
def afterglow_rune(it):
    it.add(ball((0, 0, 0), 0.066, sq=(1, 1, 0.3), sub=4), paint('#9fb0a2', 'gem', rough=0.25, emit=0.05), 1.4)
    glyph(it, 'halo', '#9affb0', 0.046, 0.0172, 0.0036, 3)
    it.add(ring((0, 0, 0), 0.084, 0.0042, rot=(math.pi / 2, 0, 0), seg=44, flat=1.6), glow('#a8ffb8', 2.4), 0.7)
    it.add(ring((0, 0, 0), 0.1, 0.0032, rot=(math.pi / 2 - 0.35, 0, 0.2), seg=8), glow('#ffe07a', 2.4), 0.5)
    it.add(ring((0, 0, 0), 0.108, 0.0028, rot=(math.pi / 2 + 0.4, 0, -0.25), seg=6), glow('#a8ffb8', 2.4), 0.5)
    it.ghost(ball((0, 0, 0), 0.075, sq=(1, 1, 0.36), sub=3), '#c8ffd0', top='#ffffff', alpha=0.18, glow=0.4)


@made('orrery_rune', 0.21, turn=(0.1, 0, 0.35))
def orrery_rune(it):
    it.add(tablet(rounded(0.8, 1.0, 5), 0.064, 0.026, dish=0.004), paint('#143a9c', 'gem', rough=0.1, emit=0.1), 1.3)
    br = metal('#c9983f', 0.3)
    rim(it, rounded(0.8, 1.0, 5), 0.064, br, 0.0042)
    for tilt, R in (((math.pi / 2 - 0.3, 0, 0.25), 0.09), ((math.pi / 2 + 0.35, 0, -0.35), 0.102)):
        it.add(ring((0, 0, 0), R, 0.0034, rot=tilt, seg=48), br, 0.6)
        M = kit.rot_f(tilt)
        for a, r in ((0.8, 0.0095), (3.4, 0.0068)):
            it.add(ball(kit.F(M @ kit.V((math.cos(a) * R, 0, math.sin(a) * R))), r, sub=2), br, 0.12)
    glyph(it, 'spell', '#2ae8ff', 0.042, 0.0132, 0.0042, 3)


@made('wickfire_rune', 0.21, **RUN)
def wickfire_rune(it):
    ol = shard(30, 9, 0.18, 1.1)
    o = tablet(ol, 0.07, 0.034)
    kit.noise_displace(o, 0.004, 0.02, seed=7)
    it.add(o, paint('#4a2c1c', 'stone', edge=0.6, vary=0.18), 1.4)
    m, m2 = metal('#c9762c', 0.32), metal('#e0a040', 0.3)
    for i in range(13):
        a = math.radians(-120 + 420 * i / 13 * 0.86)
        c, s = math.cos(a), math.sin(a)
        L = 0.04 + 0.032 * max(0, s) + 0.01 * (i % 2)
        b = (c * 0.062, s * 0.066, 0)
        it.add(tube([b, add(b, (c * L * 0.5 + 0.006 * (-1) ** i, s * L * 0.4 + L * 0.2, 0.004)), add(b, (c * L * 0.55, s * L * 0.6 + L * 0.65, 0))], [0.0125, 0.0105, 0.0006], seg=8, sq=0.7, samples=5), m if i % 2 else m2, 0.45)
    glyph(it, 'flame', '#ffb01c', 0.046, 0.0188, 0.0046, 3.4)


@made('voidglass_rune', 0.2, turn=(0.05, 0, 0.35), ghost_share=0.2)
def voidglass_rune(it):
    dia = lambda k, z: [(0, 0.098 * k, 0), (0.07 * k, 0, 0), (0, -0.098 * k, 0), (-0.07 * k, 0, 0)] + [(x * 0.62 * k, y * 0.62 * k, s * z) for x, y in ((0, 0.098), (0.07, 0), (0, -0.098), (-0.07, 0)) for s in (-1, 1)]
    it.add(hull(dia(1, 0.016)), paint('#08070b', 'stone', rough=0.95, edge=0.05, wash=0.1, grain=0), 1.2)
    e = [(0, 0.1, 0), (0.072, 0, 0), (0, -0.1, 0), (-0.072, 0, 0), (0, 0.1, 0)]
    it.add(tube(e, 0.0022, seg=4, samples=1), glow('#7a3ac8', 1.8), 0.4)
    it.ghost(hull(dia(1.16, 0.02)), '#3a1a5c', top='#8a5ad0', alpha=0.3, flat=True)
    glyph(it, 'star', '#e8ecf8', 0.034, 0.0165, 0.0026, 3)


# ---------------------------------------------------------------- gems

GEM = dict(turn=(0.65, 0, 0.4), fill=0.84, ghost_share=0.45)
G = 0.1


def wisps(R, n, seed, reach=0.7, curl=1.5):
    rnd = random.Random(seed)
    out = []
    for _ in range(n):
        a, r, h = rnd.uniform(0, 6.28), rnd.uniform(0.1, reach) * R, rnd.uniform(0, 6.28)
        x, z = math.cos(a) * r, math.sin(a) * r
        L = []
        for _j in range(9):
            L.append((x, z))
            h += rnd.uniform(-0.2, 1.0) * curl * 0.4
            x, z = x + math.cos(h) * R * 0.09, z + math.sin(h) * R * 0.09
        out.append([(x, z) for x, z in L if math.hypot(x, z) < R * 0.85])
    return out


@made('hearthsmoke_quartz', 0.12, **GEM)
def hearthsmoke_quartz(it):
    mk = lambda k: kit.transform(cut(G * k, BRILLIANT, 10), scale=(1.2, 1, 0.86))
    gem(it, mk, '#4a4038', '#8f8478', 0.12, 0.4, [(on_stone(mk(0.88), wisps(G, 11, 3), 0.0048), '#a59a8e', 0.35)])


@made('claybed_stone', 0.12, **GEM)
def claybed_stone(it):
    mk = lambda k: cut(G * k, FLATSTONE, 16, rounded(1, 0.86, 5), offset=False)
    core = mk(0.92)
    bands = [on_stone(core, [[(-0.095 + 0.01 * i, z + 0.006 * math.sin(i * 0.7 + z * 50)) for i in range(20)]], 0.0045) for z in (-0.06, -0.034, -0.012, 0.016, 0.04, 0.062)]
    gem(it, mk, '#b8702c', '#e8a850', 0.2, 0.24, [(b, c, 0.25) for b, c in zip(bands, ('#7a3a1c', '#e8b468', '#8a4420', '#d99a48', '#6a3018', '#e8b468'))], 0.92, '#ffe0a0', 0.2)
    kit.delete(core)


@made('ferncaught_agate', 0.12, **GEM)
def ferncaught_agate(it):
    def mk(k):
        o = cut(G * k, FLATSTONE, 9, shard(5, 9, 0.18, 1.0), offset=True)
        return o
    ferns = []
    for a0, x, z in ((0.4, -0.04, -0.03), (2.2, 0.03, -0.04), (3.9, 0.02, 0.04), (5.3, -0.04, 0.03), (1.2, 0.0, 0.0)):
        stem = [(x + math.cos(a0) * 0.009 * i, z + math.sin(a0) * 0.009 * i) for i in range(7)]
        ferns.append(stem)
        for i in range(1, 6):
            for s in (-1, 1):
                ferns.append([stem[i], (stem[i][0] + math.cos(a0 + s * 0.9) * 0.014 * (1 - i / 8), stem[i][1] + math.sin(a0 + s * 0.9) * 0.014 * (1 - i / 8))])
    gem(it, mk, '#3f8a54', '#8fd8a0', 0.22, 0.34, [(on_stone(mk(0.9), ferns, 0.0022), '#0c2c16', 0.05)], 0.9)


@made('lagoon_stone', 0.12, **GEM)
def lagoon_stone(it):
    mk = lambda k: cut(G * k, BRILLIANT, 8)
    lines = [[(-0.085 + 0.0095 * i, z + 0.008 * math.sin(i * 1.1 + z * 80)) for i in range(19)] for z in (-0.05, -0.022, 0.006, 0.034, 0.058)]
    gem(it, mk, '#0f7ad0', '#6ac8ff', 0.45, 0.34, [(on_stone(mk(0.88), lines, 0.0034), '#c0f4ff', 1.0)])


@made('silkvein_jade', 0.12, **GEM)
def silkvein_jade(it):
    mk = lambda k: cut(G * k, STEP, 6, offset=False)
    gem(it, mk, '#128a52', '#5ad89a', 0.16, 0.24, [(on_stone(mk(0.92), wisps(G, 9, 8, 0.8, 0.5), 0.003), '#b8f0cc', 0.4)], 0.92, '#e0ffe8', 0.14)


@made('websilk_moonstone', 0.12, **GEM)
def websilk_moonstone(it):
    mk = lambda k: cut(G * k, BRILLIANT, 14, lambda a: drop(a - 0.0), offset=True)
    web = [[(math.cos(a) * r, math.sin(a) * r) for r in (0.004, 0.03, 0.07)] for a in [i / 8 * 6.283 for i in range(8)]] + [[(math.cos(a) * r, math.sin(a) * r) for a in [i / 16 * 6.283 for i in range(17)]] for r in (0.02, 0.038, 0.056)]
    gem(it, mk, '#b4b6cc', '#dcdcf4', 0.2, 0.3, [(on_stone(mk(0.9), web, 0.0018), '#b0a0e0', 0.8)], 0.9)


@made('kingsglint_diamond', 0.12, **GEM)
def kingsglint_diamond(it):
    mk = lambda k: cut(G * k, [(0.5, 0.38), (0.76, 0.27), (0.94, 0.12), (1.0, 0.02), (1.0, -0.03), (0.6, -0.46), (0, -0.88)], 12)
    sp = [[(math.cos(a) * 0.012, math.sin(a) * 0.012), (math.cos(a) * 0.06, math.sin(a) * 0.06)] for a in [i / 8 * 6.283 for i in range(8)]]
    gem(it, mk, '#d9c27a', '#fff0c0', 0.5, 0.32, [(on_stone(mk(0.88), sp, 0.0034), '#ffffff', 2.5)])


@made('elderleaf_opal', 0.12, **GEM)
def elderleaf_opal(it):
    mk = lambda k: cut(G * 1.1 * k, BRILLIANT, 14, lambda a: lens(a), offset=False)
    cols = ('#b8a0f0', '#4ad8d0', '#b8f0d0', '#e0e4f0')
    ins = []
    for j, c in enumerate(cols):
        L = [[((j - 1.5) * 0.02 + 0.006 * math.sin(i * 0.8 + j), -0.085 + 0.0095 * i) for i in range(19)]]
        ins.append((on_stone(mk(0.9), L, 0.0085), c, 0.6))
    ins.append((on_stone(mk(0.9), [[(0, -0.09), (0, 0.09)]] + [[(0, z), (s * 0.03, z + 0.022)] for z in (-0.05, -0.02, 0.01, 0.04) for s in (-1, 1)], 0.0018), '#ffffff', 1.2))
    gem(it, mk, '#a4aecb', '#d8e2ff', 0.2, 0.26, ins, 0.9)


@made('pallid_alabaster', 0.12, **GEM)
def pallid_alabaster(it):
    mk = lambda k: cut(G * k, STEP, 8, offset=False, turn=math.pi / 8)
    rings = [[(math.cos(a) * r, math.sin(a) * r) for a in [i / 24 * 6.283 for i in range(25)]] for r in (0.016, 0.03, 0.044, 0.058)]
    gem(it, mk, '#c4b087', '#ece0c0', 0.05, 0.16, [(on_stone(mk(0.94), rings, 0.0036), '#fff8e4', 0.35)], 0.94, '#e4eaf4', 0.22)


@made('sixfold_star', 0.12, turn=(0.65, 0, 0.4), fill=0.84, ghost_share=0.4)
def sixfold_star(it):
    def dome(k):
        o = lathe([(0, 0.62 * G * k), (0.4 * G * k, 0.56 * G * k), (0.75 * G * k, 0.36 * G * k), (0.96 * G * k, 0.1 * G * k), (G * k, 0), (0.9 * G * k, -0.14 * G * k), (0, -0.18 * G * k)], seg=40)
        kit.subdiv(o, 1)
        return o
    rays = [[(math.cos(a) * r, math.sin(a) * r) for r in [0.0005 + 0.078 * j / 12 for j in range(13)]] for a in [i / 6 * 6.283 + 0.2 for i in range(6)]]
    core = dome(0.92)
    tree = surface.bvh(core)
    st = []
    for L in rays:
        pts = [surface.cast(tree, (x, 1, z), (0, -1, 0))[0] for x, z in L]
        st.append(tube(pts, [0.0072 * (1 - j / 12) + 0.0004 for j in range(13)], seg=5, samples=1))
    it.add(core, paint('#0c4a5c', 'gem', emit=0.16, rough=0.06, wash=0.5), 1.4)
    it.add(kit.join(st, 'star'), glow('#e8f6ff', 2.4), 0)
    it.ghost(dome(1.0), '#3aa0b8', top='#e8fbff', alpha=0.24, rough=0.02)


@made('lastlight_tanzanite', 0.12, **GEM)
def lastlight_tanzanite(it):
    mk = lambda k: cut(G * k, [(0.5, 0.42), (1.0, 0.05), (1.0, -0.05), (0.5, -0.6), (0, -0.95)], 7)
    gem(it, mk, '#1c1250', '#5a3ac8', 0.3, 0.42, [(on_stone(mk(0.88), wisps(G, 5, 2, 0.5, 0.6), 0.003), '#8a4aff', 1.4)], 0.88, '#c0a0ff')


@made('sevenlight_prism', 0.12, turn=(0.35, 0, 0.45), fill=0.86, ghost_share=0.4)
def sevenlight_prism(it):
    y = -0.09
    tiers = ((0.075, 0.05), (0.06, 0.05), (0.045, 0.045), (0.03, 0.05))
    cols = ('#ff4a4a', '#ff9a2a', '#ffe84a', '#4aff7a', '#3ac8ff', '#5a5aff', '#c04aff')
    j = 0
    for i, (r, h) in enumerate(tiers):
        top = 0.0 if i == 3 else r * 0.86
        body = lambda k, r=r, h=h, y=y, top=top: kit.shade_flat(lathe([(0, y), (r * k, y), (r * 0.94 * k, y + h * 0.7), (top * k, y + h), (0, y + h)], seg=6))
        it.add(body(0.86), paint('#a9b6cc', 'gem', emit=0.05, rough=0.08), 0.8)
        for q in range(2 if i < 3 else 1):
            yy = y + h * (0.22 + 0.36 * q)
            it.add(kit.shade_flat(ring((0, yy, 0), r * 0.85, 0.0066, seg=6, flat=1.0)), glow(cols[j % 7], 1.1), 0)
            j += 1
        it.ghost(body(1.0), '#eaf4ff', top='#ffffff', alpha=0.3, flat=True)
        y += h * 0.98


@made('heartsblood_ruby', 0.12, **GEM)
def heartsblood_ruby(it):
    ol = lambda a: 1 / max(abs(math.cos(a)), abs(math.sin(a)) / 0.72, (abs(math.cos(a)) + abs(math.sin(a))) / 1.42)
    mk = lambda k: cut(G * k, STEP, 16, ol, offset=False, turn=math.pi / 16)
    lines = [[(-0.05 + 0.0125 * i, z) for i in range(9)] for z in (-0.03, 0.0, 0.03)]
    gem(it, mk, '#8a0612', '#ff3a4a', 0.4, 0.32, [(on_stone(mk(0.9), lines, 0.0036), '#ff5a3a', 1.6)], 0.9, '#ffd0d0')
