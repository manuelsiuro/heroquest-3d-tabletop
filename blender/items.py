"""Armory item pictures: Blender --background --python blender/items.py -- [<id> …]

Each of the twelve Armory items is modelled here with the figure kit (the same shapes and
painted-miniature materials as the heroes' own gear), then rendered by Cycles on a transparent
background to public/items/<id>.webp. All items are kept side by side in src/items.blend.

Coordinates are the figures': x left, y up, z forward, in board tiles (a hero is about 0.8 tall).
Items are modelled upright along y; `SHOW` turns each one for its picture.
"""

import math
import os
import sys

import bpy
from mathutils import Euler, Vector

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)

from lib import kit, mats  # noqa: E402
from lib.bake import _cycles  # noqa: E402
from lib.kit import add, ball, blade, box, lathe, limb, mul, plate, ring, sheet, tube  # noqa: E402
from lib.mats import paint  # noqa: E402

ROOT = os.path.dirname(HERE)
OUT = os.path.join(ROOT, 'public', 'items')
SIZE = 384

ITEMS = ['short_sword', 'staff', 'broadsword', 'war_axe', 'crossbow', 'helm', 'buckler', 'chain_mail', 'plate', 'draught', 'holy_water', 'trap_kit']


# ---------------------------------------------------------------- materials

def M():
    """The palette, built after the scene is reset (materials are cached per scene)."""
    return dict(
        steel=paint('steel', 'metal', rough=0.28, grain=0.3),
        iron=paint('iron', 'metal', rough=0.45),
        dark=paint('blackiron', 'metal', rough=0.5),
        brass=paint('#b07a3a', 'metal'),
        gold=paint('gold', 'metal', rough=0.3),
        silver=paint('silver', 'metal', rough=0.25),
        leather=paint('#5a3a24', 'leather', edge=0.5),
        dark_leather=paint('#2e1f15', 'leather'),
        red_leather=paint('#6e2a1e', 'leather', edge=0.5),
        wood=paint('#6a4a2c', 'wood'),
        dark_wood=paint('#43301f', 'wood'),
        mail=paint('#8a8e95', 'mail', scale=0.8),
        cloth=paint('#5c2a24', 'cloth'),
        cork=paint('#9a7650', 'wood', grain=0.6),
        string=paint('#c9b28a', 'cloth'),
        ember=paint('#ff8a3a', 'glow', emit=3.0),
    )


def glass(tint=(0.92, 0.95, 1.0)):
    m = bpy.data.materials.new('glass')
    try:
        m.use_nodes = True
    except Exception:
        pass
    b = mats.principled(m)
    b.inputs['Base Color'].default_value = (*tint, 1)
    b.inputs['Roughness'].default_value = 0.04
    b.inputs['IOR'].default_value = 1.45
    for name in ('Transmission Weight', 'Transmission'):
        if name in b.inputs:
            b.inputs[name].default_value = 1.0
            break
    return m


def liquid(color, glow):
    m = bpy.data.materials.new('liquid')
    try:
        m.use_nodes = True
    except Exception:
        pass
    b = mats.principled(m)
    b.inputs['Base Color'].default_value = (*color, 1)
    b.inputs['Roughness'].default_value = 0.15
    for name in ('Emission Color', 'Emission'):
        if name in b.inputs:
            b.inputs[name].default_value = (*color, 1)
            break
    b.inputs['Emission Strength'].default_value = glow
    return m


# ---------------------------------------------------------------- building

class Item:
    def __init__(self, name):
        self.name = name
        self.parts = []

    def add(self, o, mat, sub=0):
        if sub:
            kit.subdiv(o, sub)
        kit.curvature(o)
        o.data.materials.clear()
        o.data.materials.append(mat)
        self.parts.append(o)
        return o

    def join(self):
        o = kit.join(self.parts, self.name)
        return o


def grip(it, m, a, b, r, wraps=7):
    """A leather grip from a to b with raised wire wraps."""
    it.add(limb(a, b, r, r, seg=12), m['dark_leather'])
    for i in range(wraps):
        p = kit.lerp(a, b, (i + 0.5) / wraps)
        it.add(ring(p, r + 0.0006, 0.0018, seg=14, rseg=6), m['brass'])


def short_sword(m):
    it = Item('short_sword')
    grip(it, m, (0, 0.0, 0), (0, 0.075, 0), 0.0105, 6)
    it.add(ball((0, -0.012, 0), 0.017, sq=(1, 0.8, 0.7)), m['brass'], 1)
    it.add(limb((-0.052, 0.082, 0), (0.052, 0.082, 0), 0.0085, 0.0085, bulge=0.004, at=0.5, seg=12), m['brass'])
    it.add(ball((-0.055, 0.082, 0), 0.011), m['brass'])
    it.add(ball((0.055, 0.082, 0), 0.011), m['brass'])
    leaf = blade((0, 0.088, 0), (0, 0.33, 0), 0.05, 0.01, taper=0.9, point=0.3)

    def swell(p):
        t = (p[1] - 0.088) / 0.242
        k = 1 + 0.28 * math.sin(min(1, max(0, t / 0.75)) * math.pi)
        return (p[0] * k, p[1], p[2])

    kit.deform(leaf, swell)
    it.add(leaf, m['steel'])
    return it


def broadsword(m):
    it = Item('broadsword')
    grip(it, m, (0, 0.0, 0), (0, 0.11, 0), 0.0115, 8)
    it.add(lathe([(0, -0.012), (0.028, -0.01), (0.032, 0.0), (0.028, 0.01), (0, 0.012)], c=(0, -0.028, 0), rot=(math.pi / 2, 0, 0), seg=28), m['gold'], 1)
    # swept quillons
    it.add(tube([(-0.085, 0.14, 0), (-0.06, 0.12, 0), (0, 0.118, 0), (0.06, 0.12, 0), (0.085, 0.14, 0)], [0.006, 0.009, 0.011, 0.009, 0.006], seg=12), m['gold'])
    it.add(ball((-0.087, 0.143, 0), 0.01), m['gold'])
    it.add(ball((0.087, 0.143, 0), 0.01), m['gold'])
    it.add(ball((0, 0.122, 0), 0.016, sq=(1, 1, 0.8)), m['gold'])
    bl = blade((0, 0.128, 0), (0, 0.72, 0), 0.072, 0.012, taper=0.82, point=0.12)

    def fuller(p):
        t = (p[1] - 0.128) / 0.592
        if 0.04 < t < 0.7 and abs(p[0]) < 0.011:
            k = 0.45 + 0.55 * (abs(p[0]) / 0.011) ** 2
            return (p[0], p[1], p[2] * k)
        return p

    kit.deform(bl, fuller)
    it.add(bl, m['steel'])
    it.add(box((0, 0.145, 0), (0.05, 0.035, 0.018), bevel=0.006), m['gold'])
    return it


def staff(m):
    it = Item('staff')
    base, top = (0, 0, 0), (0.004, 0.86, 0)
    sh = tube([base, (0.006, 0.3, 0.004), (-0.004, 0.6, -0.002), top], [0.018, 0.019, 0.0185, 0.017], seg=14, samples=32)

    def knots(p):
        k = 1 + 0.12 * abs(math.sin(p[1] * 23 + 0.7)) ** 8
        return (p[0] * k, p[1], p[2] * k)

    kit.deform(sh, knots)
    it.add(sh, m['wood'])
    # iron shoe, cap and bands
    it.add(lathe([(0, -0.03), (0.011, -0.022), (0.021, 0.0), (0.021, 0.05), (0.019, 0.056), (0, 0.056)], c=base, seg=16), m['iron'])
    it.add(lathe([(0, 0.06), (0.012, 0.05), (0.021, 0.03), (0.021, -0.05), (0.019, -0.056), (0, -0.056)], c=top, seg=16), m['iron'])
    it.add(ball(add(top, (0, 0.066, 0)), 0.024), m['iron'], 1)
    for y in (0.28, 0.31, 0.56, 0.59):
        it.add(ring((0.003, y, 0), 0.0195, 0.0045, seg=16, rseg=6), m['iron'])
    grip(it, m, (0.002, 0.4, 0), (0.0, 0.5, 0), 0.0195, 5)
    return it


def war_axe(m):
    it = Item('war_axe')
    it.add(tube([(0, 0, 0), (0, 0.25, 0.003), (0, 0.52, 0)], [0.015, 0.016, 0.017], seg=12, samples=24), m['dark_wood'])
    grip(it, m, (0, 0.02, 0), (0, 0.16, 0), 0.0145, 7)
    it.add(lathe([(0, -0.02), (0.016, -0.012), (0.017, 0.0), (0, 0.006)], c=(0, 0, 0), seg=14), m['iron'])
    # head: a broad bearded crescent, a back spike, a top spike, rivets on the socket
    y0 = 0.44
    edge = []
    for i in range(17):
        a = -1.25 + 2.3 * i / 16
        edge.append((0.06 + 0.15 * math.cos(a), y0 + 0.17 * math.sin(a) + 0.01))
    back = [(0.07, y0 - 0.12), (0.05, y0 - 0.05), (0.024, y0 - 0.03), (0.024, y0 + 0.04), (0.05, y0 + 0.06)]
    outline = edge + back
    head = plate(outline, 0.014, bevel=0.005, bseg=2)
    it.add(head, m['steel'])
    it.add(box((0, y0, 0), (0.05, 0.13, 0.04), bevel=0.008), m['iron'])
    it.add(tube([(-0.024, y0 + 0.01, 0), (-0.07, y0 + 0.0, 0), (-0.12, y0 - 0.03, 0)], [0.014, 0.009, 0.0], seg=10), m['dark'])
    it.add(tube([(0, y0 + 0.065, 0), (0, y0 + 0.12, 0), (0, y0 + 0.17, 0)], [0.015, 0.009, 0.0], seg=10), m['dark'])
    for y in (y0 - 0.03, y0 + 0.03):
        it.add(ball((0, y, 0.021), 0.007), m['brass'])
    return it


def crossbow(m):
    it = Item('crossbow')
    # stock along y, the prod across x at the front (top)
    stock = box((0, 0.17, 0), (0.06, 0.36, 0.045), bevel=0.014)
    kit.subdiv(stock, 1)

    def taper(p):
        t = min(1, max(0, (p[1] - 0.0) / 0.36))
        k = 0.75 + 0.35 * (1 - t)
        return (p[0] * k, p[1], p[2] * (0.9 + 0.3 * (1 - t)))

    kit.deform(stock, taper)
    it.add(stock, m['wood'])
    it.add(box((0, 0.2, 0.017), (0.008, 0.3, 0.006), bevel=0.002), m['dark'])  # rail
    prod = tube([(-0.2, 0.31, -0.04), (-0.1, 0.345, -0.006), (0, 0.352, 0.0), (0.1, 0.345, -0.006), (0.2, 0.31, -0.04)], [0.009, 0.013, 0.016, 0.013, 0.009], seg=12, sq=0.7)
    it.add(prod, m['steel'])
    it.add(tube([(-0.198, 0.31, -0.04), (0, 0.2, 0.03), (0.198, 0.31, -0.04)], 0.0026, seg=6, samples=2), m['string'])
    it.add(ring((0, 0.38, 0.0), 0.028, 0.0045, rot=(0, 0, math.pi / 2), seg=18), m['iron'])  # stirrup
    it.add(box((0, 0.345, 0.0), (0.07, 0.04, 0.05), bevel=0.008), m['iron'])
    # bolt
    it.add(limb((0, 0.2, 0.032), (0, 0.39, 0.032), 0.005, 0.005, seg=8), m['wood'])
    it.add(lathe([(0, 0.0), (0.009, 0.008), (0, 0.04)], c=(0, 0.39, 0.032), seg=8), m['iron'])
    for a in (0, 2.1, 4.2):
        it.add(plate([(0, 0), (0.016, 0.004), (0.016, 0.04), (0, 0.046)], 0.002, at=(0, 0.2, 0.032), rot=(0, a, 0)), m['red_leather'])
    # trigger and butt plate
    it.add(tube([(0, 0.1, -0.015), (0, 0.085, -0.04), (0, 0.06, -0.045)], 0.004, seg=8), m['iron'])
    it.add(box((0, 0.0, 0), (0.068, 0.02, 0.056), bevel=0.008), m['dark'])
    return it


def helm(m):
    it = Item('helm')
    dome = lathe([(0, 0.2), (0.05, 0.193), (0.085, 0.168), (0.105, 0.125), (0.112, 0.07), (0.112, 0.0), (0.106, 0.0), (0.106, 0.07), (0.099, 0.12), (0.08, 0.16), (0.046, 0.184), (0, 0.19)], c=(0, 0, 0), seg=40, sq=1.12)
    kit.subdiv(dome, 1)
    it.add(dome, m['steel'])
    it.add(ring((0, 0.012, 0), 0.113, 0.009, sq=1.12, seg=40, rseg=8, flat=1.8), m['brass'])
    it.add(ring((0, 0.07, 0), 0.113, 0.006, sq=1.12, seg=40, rseg=8, flat=1.5), m['brass'])
    # crest ridge front to back and a nasal guard
    crest = tube([(0, 0.16, -0.098), (0, 0.2, -0.04), (0, 0.208, 0.0), (0, 0.2, 0.05), (0, 0.15, 0.104)], [0.006, 0.009, 0.01, 0.009, 0.006], seg=10, samples=8, sq=0.5)
    it.add(crest, m['brass'])
    it.add(plate([(-0.016, 0.03), (0.016, 0.03), (0.012, -0.045), (0.0, -0.055), (-0.012, -0.045)], 0.007, at=(0, 0.0, 0.128), bevel=0.002), m['steel'])
    for i in range(14):
        a = i / 14 * math.pi * 2
        it.add(ball((math.sin(a) * 0.118, 0.012, math.cos(a) * 0.118 * 1.12), 0.0055), m['brass'])
    # a mail curtain (aventail) round the back and sides, open at the face
    av = lathe([(0.113, 0.004), (0.118, -0.04), (0.128, -0.085)], c=(0, 0, 0), seg=48, sq=1.12)
    kit.solidify(av, 0.006)

    def open_face(p):
        f = min(1.0, max(0.0, (p[2] - 0.02) / 0.06))
        return (p[0], p[1] * (1 - f), p[2])

    kit.deform(av, open_face)
    it.add(av, m['mail'])
    return it


def buckler(m):
    it = Item('buckler')
    r = 0.15
    face = lathe([(0, 0.03), (0.04, 0.027), (0.08, 0.018), (0.13, 0.008), (r, 0.006), (r + 0.004, 0.0), (r, -0.006), (0, -0.006)], c=(0, 0, 0), seg=48)
    kit.subdiv(face, 1)
    it.add(face, paint('#7a2a1e', 'leather', edge=0.5))
    it.add(ring((0, 0.001, 0), r + 0.002, 0.009, seg=48, rseg=8), m['iron'])
    it.add(lathe([(0, 0.07), (0.025, 0.06), (0.04, 0.04), (0.046, 0.03), (0.05, 0.03), (0.05, 0.022), (0, 0.022)], c=(0, 0, 0), seg=32), m['steel'], 1)
    for i in range(10):
        a = i / 10 * math.pi * 2
        it.add(ball((math.sin(a) * (r - 0.012), 0.012, math.cos(a) * (r - 0.012)), 0.0065), m['brass'])
    for a in (0.0, math.pi / 2):
        it.add(box((0, 0.021, 0), (0.024, 0.006, 2 * r - 0.06), rot=(0, a, 0), bevel=0.002), m['iron'])
    return it


def _torso(m, it, mat, hem=0.0, neck=0.07, sleeves=True):
    """A body garment standing as if on a stand: a flattened shell from hem to shoulders."""
    prof = [(0.0, 0.52), (neck, 0.52), (neck + 0.02, 0.505), (0.15, 0.47), (0.17, 0.4), (0.155, 0.3), (0.142, 0.2), (0.15, 0.1), (0.162, hem)]
    shell = lathe(prof[1:], c=(0, 0, 0), seg=48, sq=0.62)
    kit.solidify(shell, 0.008)
    it.add(shell, mat)
    if sleeves:
        for s in (-1, 1):
            sl = lathe([(0.062, 0.0), (0.06, 0.09), (0.056, 0.13)], c=(s * 0.165, 0.43, 0), rot=(0, 0, s * 2.0), seg=24)
            kit.solidify(sl, 0.007)
            it.add(sl, mat)
    return shell


def chain_mail(m):
    it = Item('chain_mail')
    _torso(m, it, m['mail'])
    it.add(ring((0, 0.0, 0), 0.165, 0.008, sq=0.62, seg=48, rseg=6), m['leather'])
    it.add(ring((0, 0.513, 0), 0.08, 0.012, sq=0.8, seg=32, rseg=8), m['leather'])
    it.add(ring((0, 0.19, 0), 0.146, 0.014, sq=0.62, seg=48, rseg=8, flat=1.6), m['dark_leather'])
    it.add(box((0, 0.19, 0.093), (0.04, 0.034, 0.012), bevel=0.004), m['brass'])
    return it


def plate_armour(m):
    it = Item('plate')
    # cuirass in two lames with a raised medial ridge, a gorget and two pauldrons
    prof = [(0.07, 0.52), (0.09, 0.5), (0.15, 0.47), (0.172, 0.4), (0.16, 0.3), (0.148, 0.22), (0.152, 0.16)]
    shell = lathe(prof, c=(0, 0, 0), seg=48, sq=0.66)
    kit.solidify(shell, 0.01)
    kit.subdiv(shell, 1)

    def ridge(p):
        if p[2] > 0:
            k = 1 + 0.06 * math.exp(-(p[0] / 0.03) ** 2)
            return (p[0], p[1], p[2] * k)
        return p

    kit.deform(shell, ridge)
    it.add(shell, m['steel'])
    for y in (0.12, 0.07):
        lame = lathe([(0.155, y + 0.04), (0.16, y), (0.158, y - 0.035)], c=(0, 0, 0), seg=48, sq=0.68)
        kit.solidify(lame, 0.008)
        it.add(lame, m['steel'])
        it.add(ring((0, y + 0.038, 0), 0.157, 0.004, sq=0.67, seg=48, rseg=6), m['brass'])
    it.add(ring((0, 0.515, 0), 0.085, 0.016, sq=0.85, seg=32, rseg=8, flat=1.3), m['steel'])
    it.add(ring((0, 0.168, 0), 0.153, 0.006, sq=0.66, seg=48, rseg=6), m['brass'])
    for s in (-1, 1):
        for k, (r, y) in enumerate(((0.095, 0.47), (0.085, 0.425), (0.075, 0.385))):
            p = lathe([(0, r), (r * 0.6, r * 0.8), (r, 0.0)], c=(s * (0.17 + k * 0.006), y - 0.02, 0), rot=(0, 0, -s * 0.5), seg=32, sq=0.9)
            kit.solidify(p, 0.007)
            it.add(p, m['steel'])
        it.add(ball((s * 0.17, 0.47, 0.0), 0.009), m['brass'])
    for i in range(-3, 4):
        it.add(ball((i * 0.035, 0.168, 0.1 + 0.002 * (9 - i * i)), 0.006), m['brass'])
    return it


def draught(m):
    it = Item('draught')
    flask = [(0.0, 0.0), (0.05, 0.004), (0.078, 0.03), (0.086, 0.07), (0.078, 0.11), (0.05, 0.14), (0.026, 0.158), (0.022, 0.2), (0.027, 0.212), (0.02, 0.215)]
    o = lathe(flask, c=(0, 0, 0), seg=40)
    kit.solidify(o, 0.003)
    it.add(o, glass((0.95, 0.97, 1.0)))
    it.add(lathe([(0.0, 0.006), (0.047, 0.01), (0.074, 0.034), (0.081, 0.07), (0.075, 0.1), (0.0, 0.1)], c=(0, 0, 0), seg=40), liquid((0.62, 0.04, 0.06), 0.6))
    it.add(lathe([(0.0, 0.19), (0.02, 0.19), (0.022, 0.24), (0.018, 0.248), (0, 0.248)], c=(0, 0, 0), seg=20), m['cork'])
    it.add(ring((0, 0.165, 0), 0.027, 0.003, seg=20, rseg=6), m['string'])
    it.add(tube([(0.024, 0.165, 0.0), (0.04, 0.13, 0.02), (0.05, 0.09, 0.03)], 0.0022, seg=6), m['string'])
    it.add(plate([(-0.018, 0.0), (0.018, 0.0), (0.018, -0.03), (-0.018, -0.03)], 0.002, at=(0.05, 0.09, 0.034), rot=(0, 0.3, 0.1)), m['cork'])
    return it


def holy_water(m):
    it = Item('holy_water')
    vial = [(0.0, 0.0), (0.03, 0.002), (0.042, 0.02), (0.045, 0.12), (0.04, 0.15), (0.02, 0.17), (0.017, 0.2), (0.0, 0.2)]
    o = lathe(vial, c=(0, 0, 0), seg=6, sq=1.0)
    kit.shade_flat(o)
    kit.solidify(o, 0.003)
    it.add(o, glass((0.9, 0.96, 1.0)))
    it.add(lathe([(0.0, 0.006), (0.036, 0.008), (0.04, 0.03), (0.04, 0.13), (0.0, 0.13)], c=(0, 0, 0), seg=6), liquid((0.35, 0.62, 1.0), 0.9))
    # silver cap with a sun, and a base collar
    it.add(lathe([(0.0, 0.25), (0.012, 0.245), (0.024, 0.215), (0.024, 0.19), (0.0, 0.19)], c=(0, 0, 0), seg=24), m['silver'], 1)
    it.add(ring((0, 0.25, 0), 0.016, 0.0035, rot=(math.pi / 2, 0, 0), seg=18), m['silver'])
    it.add(ring((0, 0.012, 0), 0.044, 0.006, seg=24, rseg=6), m['silver'])
    sun = [(0.0, 0.0)]
    for i in range(16):
        a = i / 16 * math.pi * 2
        r = 0.022 if i % 2 == 0 else 0.012
        sun.append((math.sin(a) * r, math.cos(a) * r))
    it.add(plate(sun[1:], 0.003, at=(0, 0.075, 0.046), bevel=0.001), m['gold'])
    return it


def trap_kit(m):
    it = Item('trap_kit')
    # a rolled-open leather tool wrap with pockets, holding a pick, a file, pliers and a wire coil
    def wrap(u, v):
        x = (u - 0.5) * 0.34
        y = v * 0.2
        z = 0.012 * math.sin(u * math.pi * 3) - 0.03 * (u - 0.5) ** 2 * 8
        return (x, y, z)

    it.add(sheet(wrap, nu=32, nv=12, thick=0.006), m['leather'])
    roll = tube([(0.17, 0.0, -0.02), (0.17, 0.2, -0.02)], 0.026, seg=18, samples=2)
    it.add(roll, m['leather'])
    it.add(sheet(lambda u, v: ((u - 0.5) * 0.3, v * 0.09, 0.014 + 0.012 * math.sin(u * math.pi * 3)), nu=30, nv=6, thick=0.005), m['dark_leather'])
    for s in (-0.1, 0.1):
        it.add(ring((0.17, 0.1 + s * 0.6, -0.02), 0.028, 0.004, rot=(math.pi / 2, 0, 0), seg=20), m['dark_leather'])
    tools = [(-0.12, 'pick'), (-0.06, 'file'), (0.0, 'pliers'), (0.06, 'pick'), (0.11, 'hook')]
    for x, kind in tools:
        z = 0.022
        it.add(limb((x, 0.03, z), (x, 0.11, z), 0.008, 0.0075, seg=10), m['dark_wood'])
        it.add(ring((x, 0.11, z), 0.0085, 0.002, seg=12), m['brass'])
        if kind == 'file':
            it.add(box((x, 0.165, z), (0.012, 0.11, 0.004), bevel=0.001), m['iron'])
        elif kind == 'pliers':
            for s in (-1, 1):
                it.add(tube([(x + s * 0.004, 0.11, z), (x + s * 0.008, 0.15, z), (x + s * 0.002, 0.2, z)], [0.004, 0.0035, 0.002], seg=8), m['iron'])
        else:
            tip = (x + (0.012 if kind == 'hook' else 0.0), 0.22, z)
            it.add(tube([(x, 0.11, z), (x, 0.19, z), tip], [0.0028, 0.0024, 0.0012], seg=8), m['steel'])
    coil = tube([(0.13 + 0.03 * math.cos(t * 0.6), 0.05 + t * 0.004, 0.05 + 0.03 * math.sin(t * 0.6)) for t in range(0, 34)], 0.0022, seg=6, samples=2)
    it.add(coil, m['brass'])
    return it


BUILD = dict(short_sword=short_sword, staff=staff, broadsword=broadsword, war_axe=war_axe, crossbow=crossbow, helm=helm, buckler=buckler,
             chain_mail=chain_mail, plate=plate_armour, draught=draught, holy_water=holy_water, trap_kit=trap_kit)

# how each item is turned for its picture (Blender Euler, radians) and how much of the frame it fills
SHOW = dict(
    short_sword=((0.0, -0.75, 0.35), 0.98),
    broadsword=((0.0, -0.75, 0.35), 0.98),
    staff=((0.0, -0.75, 0.35), 0.98),
    war_axe=((0.0, -0.6, 0.3), 0.95),
    crossbow=((0.5, -0.7, 0.25), 0.95),
    helm=((0.1, 0.0, 0.4), 0.84),
    buckler=((1.25, 0.0, 0.3), 0.86),
    chain_mail=((0.0, 0.0, 0.45), 0.86),
    plate=((0.0, 0.0, 0.45), 0.86),
    draught=((0.0, 0.0, 0.3), 0.8),
    holy_water=((0.0, 0.0, 0.3), 0.8),
    trap_kit=((-0.9, 0.0, 0.25), 0.9),
)


# ---------------------------------------------------------------- render

def stage():
    scene = _cycles(96)
    scene.cycles.use_denoising = True
    scene.render.film_transparent = True
    scene.view_settings.view_transform = 'Standard'
    scene.render.resolution_x = scene.render.resolution_y = SIZE
    scene.render.resolution_percentage = 100
    w = scene.world
    try:
        w.use_nodes = True
    except Exception:
        pass
    bg = next((n for n in w.node_tree.nodes if n.type == 'BACKGROUND'), None)
    if bg:
        # brighter than the figures' dark backdrop: polished steel shows what it reflects
        bg.inputs[0].default_value = (0.16, 0.145, 0.13, 1)
        bg.inputs[1].default_value = 1.0
    # the figures' preview lights: warm key, cool fill, ember rim
    for loc, energy, color in (((1.5, -2.5, 3.5), 3.0, (1.0, 0.9, 0.78)), ((-2.5, -1.0, 1.5), 0.6, (0.6, 0.72, 1.0)), ((0.5, 3.0, 2.0), 2.0, (1.0, 0.6, 0.35))):
        d = bpy.data.lights.new('l', 'SUN')
        d.energy = energy
        d.color = color
        d.angle = 0.08
        o = bpy.data.objects.new('l', d)
        o.location = loc
        o.rotation_euler = Vector(loc).to_track_quat('Z', 'Y').to_euler()
        scene.collection.objects.link(o)
    cd = bpy.data.cameras.new('cam')
    cd.lens = 100
    cam = bpy.data.objects.new('cam', cd)
    scene.collection.objects.link(cam)
    scene.camera = cam
    return scene, cam


def frame(cam, o, fill):
    """Point the camera at the object from the front, slightly above, so it fills `fill` of the frame."""
    bpy.context.view_layer.update()
    pts = [o.matrix_world @ Vector(c) for c in o.bound_box]
    lo = Vector([min(p[i] for p in pts) for i in range(3)])
    hi = Vector([max(p[i] for p in pts) for i in range(3)])
    centre = (lo + hi) / 2
    view = Vector((0.0, -1.0, 0.28)).normalized()
    # fit the projected box: measure it in the camera's own axes
    fwd = -view
    right = fwd.cross(Vector((0, 0, 1))).normalized()
    up = right.cross(fwd).normalized()
    half = max(max(abs((p - centre).dot(right)), abs((p - centre).dot(up))) for p in pts)
    fov = cam.data.angle
    dist = half / math.tan(fov / 2) / fill + max(abs((p - centre).dot(fwd)) for p in pts)
    cam.location = centre + view * dist
    cam.rotation_euler = (-view).to_track_quat('-Z', 'Y').to_euler()


def main():
    args = sys.argv[sys.argv.index('--') + 1 :] if '--' in sys.argv else []
    ids = ITEMS if not args or args == ['all'] else args
    unknown = [a for a in ids if a not in BUILD]
    if unknown:
        raise SystemExit(f'[items] unknown item: {", ".join(unknown)} (known: {", ".join(ITEMS)})')
    kit.reset_scene()
    mats.clear_cache()
    m = M()
    built = {}
    for i, iid in enumerate(ITEMS):
        print(f'[items] {iid}')
        o = BUILD[iid](m).join()
        o.rotation_euler = Euler(SHOW[iid][0], 'XYZ')
        built[iid] = o
    scene, cam = stage()
    os.makedirs(OUT, exist_ok=True)
    scene.render.image_settings.file_format = 'WEBP'
    scene.render.image_settings.color_mode = 'RGBA'
    scene.render.image_settings.quality = 88
    for iid in ids:
        for k, o in built.items():
            o.hide_render = k != iid
            o.location = (0, 0, 0)
        frame(cam, built[iid], SHOW[iid][1])
        scene.render.filepath = os.path.join(OUT, iid + '.webp')
        bpy.ops.render.render(write_still=True)
        print(f'[items] rendered {iid}')
    # keep every item side by side in one file for hand edits
    for i, iid in enumerate(ITEMS):
        built[iid].hide_render = False
        built[iid].location = ((i % 6) * 0.7, (i // 6) * 0.9, 0)
    bpy.ops.wm.save_as_mainfile(filepath=os.path.join(HERE, 'src', 'items.blend'), compress=True)


main()
