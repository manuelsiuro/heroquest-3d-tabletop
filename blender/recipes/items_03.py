"""Potions, scrolls, talismans, runes and gems."""

import math

from families import magic
from lib import kit, surface
from lib.kit import add, ball, lathe, limb, ring, sheet, tube
from lib.mats import paint
from lib.prop import Prop
from recipes import recipe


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
