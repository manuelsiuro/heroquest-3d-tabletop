"""Plain item and trinket pictures: Blender --background --python blender/items.py -- [<id> …]

Each plain item (ITEMS), each trinket (TRINKETS), each rarer find (DELVE: belt items,
trinkets and valuables) and each trophy (TROPHIES) is modelled here with the figure kit (the
same shapes and painted-miniature materials as the heroes' own gear), then rendered by Cycles on a
transparent background to public/items/<id>.webp. All are kept side by side in src/items.blend.
Arguments: item ids, or `items` / `trinkets` / `delve` / `trophies` for one list; none renders everything.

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
from lib.bake import cycles_scene  # noqa: E402
from lib.kit import add, ball, blade, box, lathe, limb, plate, ring, sheet, tube  # noqa: E402
from lib.mats import paint  # noqa: E402

ROOT = os.path.dirname(HERE)
OUT = os.path.join(ROOT, 'public', 'items')
SIZE = 384

ITEMS = ['short_sword', 'staff', 'broadsword', 'war_axe', 'crossbow', 'helm', 'buckler', 'chain_mail', 'plate', 'draught', 'holy_water', 'trap_kit',
         'fire_flask', 'smoke_bomb', 'ember_scroll', 'lantern_oil']
# small magical keepsakes, rendered the same way to the same folder
TRINKETS = ['wayfarer_buckle', 'bloodstone', 'owl_lens', 'iron_knot', 'cinder_ring', 'gamblers_coin', 'ward_sigil', 'hunters_fang', 'lantern_shard', 'quickdraw_glove']
# first made for the Deep Vaults: the rarer belt items, four trinkets and the valuables (sold for gold at the end of a floor)
DELVE = ['poultice', 'glare_powder', 'warding_salt', 'cave_flare', 'snare_net', 'bull_tonic', 'mana_vial', 'mana_elixir', 'magpie_charm', 'picklock_ring', 'herb_pouch', 'thorn_band',
         'garnet', 'moonstone', 'coin_purse', 'jade_idol', 'gilt_chalice', 'star_sapphire']
# what slain foes leave for the traders' orders, and the fittings a find is broken down into (src/content/trophies.ts)
TROPHIES = ['trophy_scale', 'trophy_bone', 'trophy_ember', 'trophy_claw', 'trophy_glass', 'trophy_token', 'trophy_fitting']
ALL = ITEMS + TRINKETS + DELVE + TROPHIES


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
        # consumables and trinkets
        rag=paint('#b5a07a', 'cloth', dirt=0.0),
        char=paint('#241a14', 'stone', edge=0.2),
        clay=paint('#4d3b2f', 'skin', edge=0.5, wash=0.8),
        parchment=paint('#d9c49a', 'cloth', grain=0.4, wash=0.6),
        parchment_dark=paint('#9c8258', 'cloth', grain=0.3),
        ribbon=paint('#8a1f1a', 'cloth'),
        wax=paint('#a3221c', 'paint', edge=0.6),
        tin=paint('#a9a59b', 'metal', rough=0.38),
        bronze=paint('bronze', 'metal', rough=0.4),
        bronze_dark=paint('#5e4026', 'metal', rough=0.55),
        emblem=paint('#d4a253', 'metal', rough=0.3),
        bone=paint('#e0d0aa', 'bone'),
        feather=paint('#c9a878', 'fur', grain=0.6),
        feather_dark=paint('#3e2a1c', 'fur', grain=0.6),
        glove=paint('#7a4f2e', 'leather', edge=0.55, grain=0.5),
        shadow=paint('#140e0a', 'cloth', wash=0.0, edge=0.0, grain=0.0),
        cinder=paint('#2a1a14', 'stone', edge=0.3),
        blood_glow=paint('#ff2a1a', 'glow', emit=0.7),
        smoulder=paint('#ff5a14', 'glow', emit=2.2),
        glint=paint('#eef4ff', 'glow', emit=0.9),
        ward=paint('#5fb4ff', 'glow', emit=1.4),
        flame=paint('#ff7a1a', 'glow', emit=2.4),
        flame_core=paint('#ffd36a', 'glow', emit=3.5),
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


def gem(color, transmission=0.7):
    """A polished translucent stone."""
    m = glass(color)
    b = mats.principled(m)
    b.inputs['Roughness'].default_value = 0.08
    b.inputs['IOR'].default_value = 1.55
    b.inputs['Transmission Weight'].default_value = transmission
    return m


def shard_glass():
    """Lantern glass, amber, lit a little from the flame inside."""
    m = glass((1.0, 0.86, 0.62))
    b = mats.principled(m)
    b.inputs['Emission Color'].default_value = (1.0, 0.55, 0.18, 1)
    b.inputs['Emission Strength'].default_value = 0.05
    return m


def smoke():
    """Soft grey smoke: half see-through."""
    m = bpy.data.materials.new('smoke')
    try:
        m.use_nodes = True
    except Exception:
        pass
    b = mats.principled(m)
    b.inputs['Base Color'].default_value = (0.36, 0.35, 0.34, 1)
    b.inputs['Roughness'].default_value = 1.0
    b.inputs['Alpha'].default_value = 0.35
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


def fire_flask(m):
    it = Item('fire_flask')
    # a squat flask of liquid fire, stoppered, a rag fuse knotted round the neck and stuffed in the mouth
    flask = [(0.0, 0.0), (0.07, 0.003), (0.096, 0.028), (0.103, 0.06), (0.094, 0.09), (0.064, 0.112), (0.03, 0.122), (0.025, 0.15), (0.03, 0.16), (0.022, 0.163)]
    o = lathe(flask, c=(0, 0, 0), seg=40)
    kit.solidify(o, 0.003)
    it.add(o, glass((1.0, 0.93, 0.82)))
    it.add(lathe([(0.0, 0.006), (0.067, 0.009), (0.092, 0.031), (0.098, 0.06), (0.092, 0.086), (0.0, 0.086)], c=(0, 0, 0), seg=40), liquid((1.0, 0.26, 0.02), 1.3))
    it.add(lathe([(0.0, 0.14), (0.022, 0.14), (0.024, 0.18), (0.02, 0.186), (0, 0.186)], c=(0, 0, 0), seg=20), m['cork'])
    # the rag: a band round the neck, a knot and two tails, and a twist rising out of the cork
    it.add(ring((0, 0.135, 0), 0.03, 0.007, seg=24, rseg=8, flat=1.6), m['rag'])
    it.add(ball((0.03, 0.132, 0.012), 0.011, sq=(0.8, 1, 1)), m['rag'], 1)
    for k, s in enumerate((-1, 1)):
        it.add(tube([(0.033, 0.13, 0.014), (0.046 + 0.01 * k, 0.1, 0.02 + 0.006 * s), (0.05 + 0.016 * k, 0.07 - 0.012 * k, 0.026 + 0.01 * s)], [0.008, 0.007, 0.005], seg=8, sq=0.4, hint=(1, 0, 0)), m['rag'])
    it.add(tube([(0, 0.18, 0), (0.004, 0.215, 0), (0.016, 0.245, 0.004), (0.036, 0.262, 0.008)], [0.011, 0.01, 0.008, 0.006], seg=10, sq=0.6), m['rag'])
    it.add(ball((0.04, 0.264, 0.009), 0.0075), m['char'])
    it.add(ball((0.044, 0.266, 0.01), 0.005), m['ember'])
    return it


def smoke_bomb(m):
    it = Item('smoke_bomb')
    # a round clay pot bound in twine, a stub of wick and a curl of grey smoke
    pot = ball((0, 0.08, 0), 0.08, sub=4)
    kit.noise_displace(pot, 0.0016, 0.02, seed=3)
    it.add(pot, m['clay'])
    it.add(lathe([(0.026, 0.145), (0.03, 0.162), (0.024, 0.168), (0.016, 0.168), (0.016, 0.155)], c=(0, 0, 0), seg=24), m['clay'])
    for a in (0.0, 1.05, 2.1):
        it.add(ring((0, 0.08, 0), 0.0802, 0.0028, rot=(0, a, math.pi / 2), seg=48, rseg=6), m['string'])
    it.add(ring((0, 0.08, 0), 0.0802, 0.003, seg=48, rseg=6), m['string'])
    it.add(ring((0, 0.152, 0), 0.03, 0.0035, seg=24, rseg=6), m['string'])
    it.add(tube([(0, 0.16, 0), (0.004, 0.185, 0.002), (0.014, 0.2, 0.004)], [0.0045, 0.0042, 0.004], seg=8), m['string'])
    it.add(ball((0.015, 0.2, 0.004), 0.0062), m['char'])
    it.add(ball((0.017, 0.203, 0.006), 0.0045), m['ember'])
    plume = [(0.017, 0.205, 0.005), (0.022, 0.23, 0.004), (0.012, 0.255, 0.0), (0.02, 0.28, -0.004), (0.045, 0.3, -0.008), (0.07, 0.31, -0.01)]
    sm = smoke()
    it.add(tube(plume, [0.003, 0.006, 0.009, 0.012, 0.014, 0.0], seg=12, samples=6), sm)
    for x, y, z, r in ((0.026, 0.236, 0.006, 0.009), (0.01, 0.262, 0.0, 0.012), (0.03, 0.29, -0.006, 0.014), (0.06, 0.305, -0.01, 0.012)):
        it.add(ball((x, y, z), r, sq=(1.3, 0.8, 1)), sm)
    return it


def ember_scroll(m):
    it = Item('ember_scroll')
    # a parchment roll lying along x, its loose end hanging down the front, burnt along the bottom edge
    L, r = 0.15, 0.034
    it.add(limb((-L, 0, 0), (L, 0, 0), r, r, seg=28, hint=(0, 1, 0)), m['parchment'])
    for s in (-1, 1):
        sp = [(s * (L + 0.031), 0.025 * math.sin(t * 0.4) * (0.25 + 0.75 * t / 40), 0.025 * math.cos(t * 0.4) * (0.25 + 0.75 * t / 40)) for t in range(41)]
        it.add(tube(sp, 0.0022, seg=6, samples=1, hint=(1, 0, 0)), m['parchment_dark'])

    def edge(u):
        return -0.15 + 0.012 * math.sin(u * 17 + 1) + 0.006 * math.sin(u * 43)

    def tongue(u, v, lift=0.0):
        x = (u - 0.5) * 2 * (L - 0.02)
        y = v * edge(u) + lift * (1 - v)
        return (x, y, r + 0.003 + 0.02 * v * v + 0.004 * math.sin(u * 9))

    it.add(sheet(lambda u, v: tongue(u, v), nu=40, nv=10, thick=0.004), m['parchment'])
    # scorched margin and the smouldering edge
    it.add(sheet(lambda u, v: add(tongue(u, 1.0), (0, 0.03 * (1 - v) * (0.6 + 0.4 * math.sin(u * 23) * math.sin(u * 7 + 2)), 0.0032)), nu=40, nv=2, thick=0.0015), m['char'])
    glow = [add(tongue(i / 60, 1.0), (0, -0.001, 0.003)) for i in range(61)]
    it.add(tube(glow, 0.0026, seg=6, samples=1), m['smoulder'])
    for u, v in ((0.2, 0.82), (0.55, 0.86), (0.8, 0.8)):
        it.add(ball(add(tongue(u, v), (0, 0, 0.003)), 0.0035, sq=(1.4, 1, 0.5)), m['smoulder'])
    # a red ribbon round the roll with a wax seal on the front
    it.add(ring((0.04, 0, 0), r + 0.002, 0.004, rot=(0, 0, math.pi / 2), seg=28, rseg=6, flat=2.4), m['ribbon'])
    for k in (-1, 1):
        it.add(plate([(-0.006, 0.0), (0.006, 0.0), (0.008 + 0.003 * k, -0.075), (0.0, -0.064), (-0.006 + 0.003 * k, -0.077)], 0.002, at=(0.04 + 0.009 * k, -0.02, r + 0.03), rot=(0.25, 0, k * 0.18)), m['ribbon'])
    seal = lathe([(0.0, 0.009), (0.018, 0.008), (0.025, 0.004), (0.027, 0.0), (0.0, 0.0)], c=(0, 0, 0), seg=32)
    kit.deform(seal, lambda p: (p[0] * (1 + 0.08 * math.sin(math.atan2(p[2], p[0]) * 7)), p[1], p[2] * (1 + 0.08 * math.sin(math.atan2(p[2], p[0]) * 7))))
    kit.transform(seal, at=(0.04, -0.018, r + 0.024), rot=(math.pi / 2 - 0.3, 0, 0))
    it.add(seal, m['wax'])
    it.add(ring((0.04, -0.018, r + 0.024), 0.011, 0.0022, rot=(math.pi / 2 - 0.3, 0, 0), seg=20, rseg=6), m['wax'])
    it.add(ball((0.04, -0.016, r + 0.033), 0.0045), m['wax'])
    return it


def lantern_oil(m):
    it = Item('lantern_oil')
    # a small tin oil can: a sight window of amber oil, a brass spout, a carrying loop
    body = [(0.0, 0.0), (0.068, 0.0), (0.074, 0.006), (0.074, 0.11), (0.068, 0.118), (0.034, 0.142), (0.02, 0.146), (0.0, 0.146)]
    it.add(lathe(body, c=(0, 0, 0), seg=40), m['tin'])
    for y in (0.008, 0.112):
        it.add(ring((0, y, 0), 0.073, 0.004, seg=40, rseg=6), m['brass'])
    it.add(lathe([(0.0, 0.17), (0.016, 0.168), (0.02, 0.158), (0.02, 0.14), (0.0, 0.14)], c=(0, 0, 0), seg=20), m['brass'], 1)
    # spout from the shoulder, rising forward and to the right
    it.add(tube([(0.04, 0.125, 0.012), (0.08, 0.16, 0.02), (0.13, 0.215, 0.028), (0.155, 0.245, 0.03)], [0.016, 0.01, 0.006, 0.0045], seg=14), m['brass'])
    it.add(ring((0.155, 0.245, 0.03), 0.006, 0.0022, rot=(0, 0, -0.75), seg=14, rseg=6), m['brass'])
    it.add(ball((0.159, 0.231, 0.03), 0.0065, sq=(0.9, 1.3, 0.9)), liquid((0.95, 0.45, 0.06), 0.45))
    # handle on the back
    it.add(tube([(-0.055, 0.118, 0), (-0.11, 0.135, 0), (-0.12, 0.08, 0), (-0.076, 0.035, 0)], 0.007, seg=10, sq=0.6, hint=(1, 0, 0)), m['tin'])
    # sight window
    win = lathe([(0.0, 0.004), (0.024, 0.0025), (0.026, 0.0), (0.0, 0.0)], c=(0, 0, 0), seg=28)
    kit.transform(win, at=(0, 0.06, 0.072), rot=(math.pi / 2, 0, 0))
    it.add(win, liquid((0.95, 0.45, 0.06), 0.45))
    it.add(ring((0, 0.06, 0.074), 0.027, 0.0045, rot=(math.pi / 2, 0, 0), seg=28, rseg=6), m['brass'])
    for a in range(4):
        q = a * math.pi / 2 + math.pi / 4
        it.add(ball((math.cos(q) * 0.027, 0.06 + math.sin(q) * 0.027, 0.078), 0.0035), m['brass'])
    return it


def feather(it, m, top, length, width, tilt=0.0):
    """An owl feather hanging from `top`: a quill and a soft vane in light and dark bands."""
    bands = 7

    def vane(u, v, k):
        t = (k + v) / bands
        w = width * (math.sin(math.pi * min(1, t * 1.05)) ** 0.6) * (1 - 0.25 * t)
        s = u * 2 - 1
        x = s * w * (0.8 if s < 0 else 1.0)
        y = -length * t - 0.022 * abs(s)
        z = 0.008 * (1 - s * s) - 0.012 * t * t
        c, sn = math.cos(tilt), math.sin(tilt)
        return (top[0] + x * c - y * sn, top[1] + x * sn + y * c, top[2] + z)

    for k in range(bands):
        it.add(sheet(lambda u, v, k=k: vane(u, v, k), nu=10, nv=3, thick=0.002), m['feather_dark'] if k % 2 else m['feather'])
    c, sn = math.cos(tilt), math.sin(tilt)
    q = [(top[0] - y * sn, top[1] + y * c, top[2] + 0.009 - 0.012 * (y / length) ** 2) for y in (0.02, 0.0, -length * 0.5, -length)]
    it.add(tube(q, [0.0028, 0.0026, 0.002, 0.0008], seg=6), m['string'])


def wayfarer_buckle(m):
    it = Item('wayfarer_buckle')
    # a belt plate buckle in worn bronze: a raised rim, a winged boot, the strap behind and the prong
    w, h = 0.11, 0.08
    oval = [(math.cos(a) * w * (1 - 0.06 * math.cos(a) ** 2), math.sin(a) * h) for a in (i / 40 * math.pi * 2 for i in range(40))]
    it.add(plate(oval, 0.014, bevel=0.004, bseg=2), m['bronze_dark'])
    it.add(tube([(x, y, 0.004) for x, y in oval + oval[:2]], 0.006, seg=8, samples=2), m['bronze'])
    # the emblem: a boot in profile, toe to the right, two wings swept back from the heel of the shaft
    bx = 0.014
    boot = [(-0.015, 0.048), (0.015, 0.048), (0.013, 0.004), (0.028, -0.008), (0.046, -0.014), (0.056, -0.024), (0.055, -0.036), (-0.002, -0.036), (-0.004, -0.044), (-0.019, -0.044), (-0.019, -0.01)]
    it.add(plate([(x + bx, y) for x, y in boot], 0.008, at=(0, 0, 0.009), bevel=0.0025), m['emblem'])
    it.add(box((bx, 0.045, 0.0135), (0.036, 0.009, 0.004), bevel=0.0015), m['emblem'])
    # one swept wing with three feather tips, its root at the back of the shaft
    wing = [(0.0, 0.014), (-0.02, 0.032), (-0.044, 0.046), (-0.07, 0.052), (-0.058, 0.036), (-0.068, 0.028), (-0.052, 0.018), (-0.058, 0.006), (-0.04, 0.002), (-0.038, -0.008), (-0.02, -0.006), (0.0, -0.004)]
    root = (bx - 0.016, 0.012)
    it.add(plate([(root[0] + x, root[1] + y) for x, y in wing], 0.007, at=(0, 0, 0.0105), bevel=0.0022), m['emblem'])
    for a, b in (((-0.006, 0.01), (-0.056, 0.032)), ((-0.006, 0.003), (-0.046, 0.012))):
        it.add(tube([(root[0] + a[0], root[1] + a[1], 0.0142), (root[0] + b[0], root[1] + b[1], 0.0142)], 0.0014, seg=6, samples=2), m['bronze_dark'])
    # strap behind and the prong at the left edge
    it.add(box((0.0, 0.0, -0.014), (0.36, 0.062, 0.008), bevel=0.003), m['leather'])
    it.add(tube([(-0.105, 0.0, 0.002), (-0.13, 0.0, 0.006), (-0.15, 0.0, 0.002)], [0.0055, 0.005, 0.003], seg=8), m['bronze'])
    for x in (-0.15, 0.15):
        it.add(ball((x, 0.0, -0.009), 0.005), m['bronze'])
    return it


def bloodstone(m):
    it = Item('bloodstone')
    # a polished drop of dark red stone in a silver cap, a faint ember inside, on a leather cord
    stone = lathe([(0.0, -0.085), (0.022, -0.075), (0.042, -0.045), (0.05, -0.015), (0.046, 0.012), (0.03, 0.032), (0.0, 0.04)], c=(0, 0, 0), seg=32, sq=0.72)
    kit.subdiv(stone, 1)
    it.add(stone, gem((0.16, 0.006, 0.012), 0.3))
    it.add(ball((0, -0.03, 0), 0.026, sq=(1, 1.3, 0.6)), m['blood_glow'])
    it.add(lathe([(0.0, 0.052), (0.014, 0.05), (0.026, 0.04), (0.032, 0.026), (0.03, 0.022), (0.0, 0.03)], c=(0, 0, 0), seg=24, sq=0.8), m['silver'], 1)
    for a in (0.5, math.pi - 0.5, math.pi + 0.9, -0.9):
        x, z = math.cos(a) * 0.03, math.sin(a) * 0.024
        it.add(tube([(x, 0.026, z), (x * 1.45, 0.0, z * 1.4), (x * 1.35, -0.02, z * 1.25)], [0.003, 0.0026, 0.0018], seg=6), m['silver'])
    it.add(ring((0, 0.063, 0), 0.012, 0.0035, rot=(math.pi / 2, 0, 0), seg=18, rseg=6), m['silver'])
    cord = [(-0.002, 0.07, -0.002), (-0.03, 0.1, 0.0), (-0.06, 0.16, 0.0), (-0.055, 0.22, 0.0), (0.0, 0.25, 0.0), (0.055, 0.22, 0.0), (0.06, 0.16, 0.0), (0.03, 0.1, 0.0), (0.002, 0.07, 0.002)]
    it.add(tube(cord, 0.0045, seg=8, samples=6), m['leather'])
    return it


def owl_lens(m):
    it = Item('owl_lens')
    # a round brass-rimmed monocle with a loop at the side, an owl feather hung from it
    lens = lathe([(0.0, 0.006), (0.04, 0.0045), (0.064, 0.002), (0.066, 0.0), (0.064, -0.002), (0.04, -0.0045), (0.0, -0.006)], c=(0, 0, 0), rot=(math.pi / 2, 0, 0), seg=48)
    it.add(lens, glass((0.8, 0.9, 1.0)))
    # the painter's glint on the glass
    glint = [(math.cos(a) * 0.045, math.sin(a) * 0.045, 0.0055) for a in (1.75 + 0.12 * i for i in range(9))]
    it.add(tube(glint, [0.002, 0.004, 0.005, 0.005, 0.005, 0.005, 0.004, 0.003, 0.0015], seg=6, samples=2), m['glint'])
    it.add(ball((math.cos(1.25) * 0.045, math.sin(1.25) * 0.045, 0.0055), 0.004, sq=(1, 1, 0.3)), m['glint'])
    it.add(ring((0, 0, 0), 0.068, 0.0075, rot=(math.pi / 2, 0, 0), seg=48, rseg=8, flat=1.4), m['brass'])
    it.add(ring((0, 0, 0.004), 0.062, 0.0025, rot=(math.pi / 2, 0, 0), seg=48, rseg=6), m['brass'])
    a = -0.85
    lp = (math.cos(a) * 0.082, math.sin(a) * 0.082, 0)
    it.add(ring(lp, 0.011, 0.003, rot=(math.pi / 2, 0, a), seg=16, rseg=6), m['brass'])
    it.add(ring(lp, 0.011, 0.003, rot=(0, 0, a), seg=16, rseg=6), m['brass'])
    tie = add(lp, (0.008, -0.014, 0))
    it.add(tube([tie, add(tie, (0.012, -0.02, 0.004)), add(tie, (0.018, -0.04, 0.006))], 0.0025, seg=6), m['string'])
    it.add(ring(add(tie, (0.018, -0.042, 0.006)), 0.0055, 0.0028, seg=12, rseg=6), m['string'])
    feather(it, m, add(tie, (0.018, -0.044, 0.002)), 0.19, 0.038, tilt=0.22)
    return it


def iron_knot(m):
    it = Item('iron_knot')
    # an iron ring knotted on itself like rope (a trefoil), its three strands twisted along it
    s, n, twists = 0.034, 240, 21

    def at(t):
        return Vector((s * (math.sin(t) + 2 * math.sin(2 * t)), s * (math.cos(t) - 2 * math.cos(2 * t)), -1.35 * s * math.sin(3 * t)))

    path = [at(2 * math.pi * i / n) for i in range(n + 1)]
    for k in range(3):
        pts = []
        for i in range(n + 1):
            t = 2 * math.pi * i / n
            T = (at(t + 1e-3) - at(t - 1e-3)).normalized()
            N = T.cross(Vector((0, 0, 1))).normalized()
            B = T.cross(N)
            ph = t * twists + k * 2 * math.pi / 3
            pts.append(tuple(path[i] + (N * math.cos(ph) + B * math.sin(ph)) * 0.0085))
        it.add(tube(pts, 0.0092, seg=8, samples=1), m['iron'])
    return it


def cinder_ring(m):
    it = Item('cinder_ring')
    # a heavy black-iron ring, a claw setting on top holding a glowing ember stone
    band = ring((0, 0, 0), 0.068, 0.011, rot=(0, 0, math.pi / 2), seg=48, rseg=10, flat=1.7)
    kit.noise_displace(band, 0.0012, 0.012, seed=5)
    it.add(band, m['dark'])
    for s in (-1, 1):
        it.add(ball((s * 0.012, 0.066, 0), 0.012, sq=(0.9, 1, 1.2)), m['dark'], 1)
    it.add(lathe([(0.0, 0.07), (0.036, 0.07), (0.042, 0.08), (0.04, 0.092), (0.035, 0.094), (0.0, 0.086)], c=(0, 0, 0), seg=28), m['dark'], 1)
    # the ember: a glowing core showing through the cracks of a dark crust
    crust = ball((0, 0.106, 0), 0.041, sq=(1, 0.75, 1), sub=5)
    kit.noise_displace(crust, 0.01, 0.01, seed=2)
    it.add(crust, m['cinder'])
    it.add(ball((0, 0.106, 0), 0.0385, sq=(1, 0.72, 1), sub=4), m['ember'])
    for a in range(6):
        q = a / 6 * math.pi * 2 + 0.3
        x, z = math.cos(q), math.sin(q)
        it.add(tube([(x * 0.041, 0.086, z * 0.041), (x * 0.044, 0.106, z * 0.044), (x * 0.034, 0.125, z * 0.034)], [0.005, 0.0042, 0.0024], seg=6), m['dark'])
    return it


def gamblers_coin(m):
    it = Item('gamblers_coin')
    # a big old gold coin: a laughing sun on this face, a sorrowing moon on the other, bent a little
    R = 0.1
    it.add(lathe([(0.0, 0.004), (R - 0.004, 0.004), (R, 0.0015), (R, -0.0015), (R - 0.004, -0.004), (0.0, -0.004)], c=(0, 0, 0), rot=(math.pi / 2, 0, 0), seg=64), m['gold'])
    for z in (1, -1):
        it.add(ring((0, 0, z * 0.004), R - 0.006, 0.0035, rot=(math.pi / 2, 0, 0), seg=64, rseg=6), m['gold'])
        for i in range(40):
            a = i / 40 * math.pi * 2
            it.add(ball((math.cos(a) * (R - 0.016), math.sin(a) * (R - 0.016), z * 0.004), 0.0028), m['gold'])
    # sun: a domed face with rays, eyes and a grin
    it.add(lathe([(0.0, 0.009), (0.025, 0.007), (0.04, 0.003), (0.043, 0.0), (0.0, 0.0)], c=(0, 0, 0.003), rot=(math.pi / 2, 0, 0), seg=40), m['gold'])
    for i in range(12):
        a = i / 12 * math.pi * 2
        ray = plate([(-0.008, 0.0), (0.008, 0.0), (0.0, 0.026)], 0.004, at=(math.cos(a) * 0.042, math.sin(a) * 0.042, 0.005), rot=(0, 0, a - math.pi / 2), bevel=0.0012)
        it.add(ray, m['gold'])
    for s in (-1, 1):
        it.add(ball((s * 0.015, 0.01, 0.011), 0.0055, sq=(1, 0.75, 0.6)), m['gold'])
        it.add(tube([(s * 0.023, 0.02, 0.012), (s * 0.015, 0.024, 0.0125), (s * 0.007, 0.021, 0.012)], 0.0018, seg=6), m['gold'])
    it.add(tube([(-0.02, -0.008, 0.011), (-0.01, -0.02, 0.012), (0.0, -0.023, 0.012), (0.01, -0.02, 0.012), (0.02, -0.008, 0.011)], 0.0026, seg=6), m['gold'])
    it.add(ball((0, -0.002, 0.012), 0.0045, sq=(0.8, 1.2, 0.6)), m['gold'])
    # moon on the back: a crescent with a downturned mouth
    moon = [(math.cos(a) * 0.045, math.sin(a) * 0.045) for a in (i / 24 * math.pi * 2 for i in range(13))]
    moon = [(-y, x) for x, y in moon] + [(-y * 0.75 + 0.012, x * 0.8) for x, y in reversed(moon)]
    it.add(plate([(x, y) for x, y in moon], 0.004, at=(0, 0, -0.006), bevel=0.0012), m['gold'])
    it.add(tube([(-0.01, -0.014, -0.008), (-0.004, -0.008, -0.009), (0.004, -0.014, -0.008)], 0.0018, seg=6), m['gold'])

    def bend(p):
        return (p[0], p[1], p[2] - 0.6 * (p[0] * 0.75 + p[1] * 0.35) ** 2)

    for o in it.parts:
        kit.deform(o, bend)
    return it


def ward_sigil(m):
    it = Item('ward_sigil')
    # a silver disc with a raised rim and a hanging loop, a warding rune cut into it, glowing pale blue
    R = 0.095
    it.add(lathe([(0.0, 0.006), (R - 0.004, 0.006), (R, 0.003), (R, -0.003), (R - 0.004, -0.006), (0.0, -0.006)], c=(0, 0, 0), rot=(math.pi / 2, 0, 0), seg=64), m['silver'])
    it.add(ring((0, 0, 0.005), R - 0.007, 0.0045, rot=(math.pi / 2, 0, 0), seg=64, rseg=6), m['silver'])
    it.add(ring((0, R + 0.012, 0), 0.014, 0.0045, rot=(math.pi / 2, 0, 0), seg=20, rseg=6), m['silver'])
    it.add(ball((0, R - 0.002, 0), 0.01, sq=(1.2, 1, 0.8)), m['silver'])
    z = 0.006
    g = m['ward']
    it.add(ring((0, 0, z), 0.064, 0.0028, rot=(math.pi / 2, 0, 0), seg=56, rseg=6), g)
    it.add(tube([(0, -0.06, z), (0, 0.06, z)], 0.0032, seg=6, samples=2), g)
    for y in (0.034, -0.002):
        it.add(tube([(-0.032, y - 0.022, z), (0, y, z), (0.032, y - 0.022, z)], 0.003, seg=6, samples=2), g)
    it.add(tube([(-0.026, -0.04, z), (0.026, -0.04, z)], 0.003, seg=6, samples=2), g)
    for a in (0.0, 2.1, 4.2):
        it.add(ball((math.sin(a + 0.5) * 0.078, math.cos(a + 0.5) * 0.078, z), 0.0045, sq=(1, 1, 0.5)), g)
    return it


def hunters_fang(m):
    it = Item('hunters_fang')
    # a long curved beast fang, its root capped in banded silver, hung on a leather thong
    fang = tube([(0, 0.0, 0), (0.006, -0.06, 0), (0.026, -0.13, 0), (0.06, -0.195, 0), (0.105, -0.235, 0)], [0.026, 0.025, 0.019, 0.01, 0.0], seg=18, samples=8, sq=0.78, hint=(1, 0, 0))
    it.add(fang, m['bone'])
    it.add(lathe([(0.0, 0.04), (0.012, 0.039), (0.022, 0.033), (0.027, 0.02), (0.027, -0.008), (0.024, -0.014), (0.0, -0.01)], c=(0, 0, 0), seg=32, sq=0.85), m['silver'], 1)
    for y in (0.0, 0.016):
        it.add(ring((0, y, 0), 0.0275, 0.0026, sq=0.85, seg=32, rseg=6), m['silver'])
    it.add(ring((0, 0.05, 0), 0.011, 0.0036, rot=(math.pi / 2, 0, 0), seg=18, rseg=6), m['silver'])
    thong = [(-0.002, 0.058, -0.002), (-0.025, 0.085, 0.0), (-0.045, 0.13, 0.0), (-0.035, 0.17, 0.0), (0.0, 0.183, 0.0), (0.035, 0.17, 0.0), (0.045, 0.13, 0.0), (0.025, 0.085, 0.0), (0.002, 0.058, 0.002)]
    it.add(tube(thong, 0.0045, seg=8, samples=6), m['leather'])
    it.add(ball((0, 0.075, 0.004), 0.008, sq=(1.3, 1, 0.9)), m['leather'], 1)
    return it


def lantern_shard(m):
    it = Item('lantern_shard')
    # a thick broken pane of lantern glass, a strip of its brass frame still on, a tiny flame alive inside
    outline = [(-0.056, -0.085), (0.05, -0.1), (0.066, -0.04), (0.052, 0.0), (0.07, 0.04), (0.024, 0.14), (0.008, 0.085), (-0.022, 0.1), (-0.064, 0.02), (-0.048, -0.025)]
    pane = plate(outline, 0.03, bevel=0.002, bseg=1)
    kit.shade_flat(pane)
    it.add(pane, shard_glass())
    flame = lathe([(0.0, -0.04), (0.014, -0.032), (0.018, -0.014), (0.013, 0.01), (0.005, 0.032), (0.0, 0.05)], c=(0, 0, 0), seg=20, sq=0.55)
    kit.deform(flame, lambda p: (p[0] + 0.012 * kit.smoothstep(0.0, 0.05, p[1]) ** 2, p[1], p[2]))
    it.add(flame, m['flame'])
    it.add(ball((0, -0.022, 0), 0.0085, sq=(1, 1.4, 0.7)), m['flame_core'])
    a, b = Vector(outline[0]), Vector(outline[1])
    mid = (a + b) / 2
    ang = math.atan2(b[1] - a[1], b[0] - a[0])
    it.add(box((mid[0], mid[1] - 0.004, 0), ((b - a).length * 0.92, 0.014, 0.05), rot=(0, 0, ang), bevel=0.003), m['brass'])
    for t in (0.2, 0.8):
        p = a.lerp(b, t)
        it.add(ball((p[0], p[1] - 0.002, 0.026), 0.0045), m['brass'])
    return it


def quickdraw_glove(m):
    it = Item('quickdraw_glove')
    # a leather archer's half-glove, back of the hand towards us: open finger stubs, a wrist strap, brass rivets
    parts = [ball((0, 0.1, 0), 0.062, sq=(1, 1.15, 0.42), sub=3)]
    fingers = [(-0.042, 0.166, 0.05), (-0.014, 0.176, 0.058), (0.014, 0.173, 0.056), (0.04, 0.158, 0.044)]
    for x, y, ln in fingers:
        parts.append(limb((x * 0.85, y - 0.04, 0.002), (x * 1.08, y + ln * 0.5, 0.004), 0.0145, 0.0132, seg=12))
    parts.append(limb((0.05, 0.075, 0.006), (0.092, 0.13, 0.016), 0.019, 0.0155, seg=12))
    parts.append(lathe([(0.0, -0.07), (0.052, -0.07), (0.056, -0.02), (0.056, 0.03), (0.0, 0.05)], c=(0, 0, 0), seg=24, sq=0.55))
    glove = kit.fuse(parts, 0.0035, 1, 'glove')
    it.add(glove, m['glove'])
    for x, y, ln in fingers:
        end = (x * 1.08, y + ln * 0.5 + 0.006, 0.004)
        it.add(ring(end, 0.0142, 0.003, rot=(0, 0, -x * 1.2), sq=0.95, seg=18, rseg=6), m['dark_leather'])
        it.add(ball(end, 0.0115, sq=(1, 0.2, 0.9), rot=(0, 0, -x * 1.2)), m['shadow'])
    it.add(ring((0.092, 0.133, 0.016), 0.0158, 0.003, rot=(0, 0, -0.75), seg=18, rseg=6), m['dark_leather'])
    it.add(ball((0.092, 0.133, 0.016), 0.0128, sq=(1, 0.2, 0.9), rot=(0, 0, -0.75)), m['shadow'])
    # wrist strap with a buckle, a cuff hem, rivets across the knuckles and down the back
    it.add(ring((0, 0.0, 0), 0.059, 0.007, sq=0.58, seg=40, rseg=8, flat=1.8), m['dark_leather'])
    it.add(box((0.0, 0.0, 0.036), (0.03, 0.026, 0.008), bevel=0.003), m['brass'])
    it.add(box((0.0, 0.0, 0.038), (0.018, 0.014, 0.006), bevel=0.002), m['dark_leather'])
    it.add(ring((0, -0.07, 0), 0.054, 0.0045, sq=0.56, seg=40, rseg=6), m['dark_leather'])
    for x in (-0.036, -0.012, 0.012, 0.036):
        it.add(ball((x, 0.148, 0.029), 0.0055, sq=(1, 1, 0.6)), m['brass'])
    for y in (0.05, 0.08, 0.11):
        it.add(ball((-0.03, y, 0.029), 0.0048, sq=(1, 1, 0.6)), m['brass'])
        it.add(ball((0.03, y, 0.029), 0.0048, sq=(1, 1, 0.6)), m['brass'])
    return it


# ---------------------------------------------------------------- the Deep Vaults' finds

def poultice(m):
    it = Item('poultice')
    # a fat bundle of linen tied with twine, sprigs of green herbs bursting from the top
    bundle = ball((0, 0.07, 0), 0.075, sq=(1.15, 0.95, 1), sub=4)
    kit.noise_displace(bundle, 0.004, 0.03, seed=4)
    it.add(bundle, paint('#d8caa6', 'cloth', grain=0.5))
    it.add(ring((0, 0.11, 0), 0.05, 0.004, seg=32, rseg=6), m['string'])
    it.add(ring((0, 0.07, 0), 0.086, 0.0035, rot=(math.pi / 2, 0, 0), sq=0.9, seg=40, rseg=6), m['string'])
    leaf = paint('#4f6b2e', 'cloth', grain=0.3)
    for i in range(7):
        a = i / 7 * math.pi * 2
        base = (math.cos(a) * 0.012, 0.13, math.sin(a) * 0.012)
        tip = (math.cos(a) * 0.05, 0.2 + 0.015 * math.sin(a * 3), math.sin(a) * 0.05)
        it.add(tube([base, kit.lerp(base, tip, 0.5), tip], [0.003, 0.0025, 0.001], seg=6), paint('#3e5222', 'wood'))
        it.add(ball(tip, 0.016, sq=(1, 0.25, 0.55), rot=(0, -a, 0.6)), leaf)
    return it


def glare_powder(m):
    it = Item('glare_powder')
    # a round leather pouch, its neck drawn with a cord, spilling a little heap of bright white powder
    pouch = lathe([(0.0, 0.0), (0.05, 0.006), (0.075, 0.045), (0.07, 0.09), (0.04, 0.12), (0.03, 0.13), (0.038, 0.15), (0.0, 0.15)], c=(0, 0, 0), seg=36)
    kit.noise_displace(pouch, 0.003, 0.02, seed=7)
    it.add(pouch, m['leather'])
    it.add(ring((0, 0.128, 0), 0.032, 0.004, seg=24, rseg=6), m['string'])
    it.add(tube([(0.03, 0.128, 0.01), (0.06, 0.1, 0.03), (0.07, 0.06, 0.04)], 0.003, seg=6), m['string'])
    glow = paint('#f6f2dc', 'glow', emit=1.2)
    it.add(ball((0, 0.152, 0), 0.03, sq=(1, 0.35, 1)), glow)
    it.add(ball((0.09, 0.008, 0.02), 0.04, sq=(1, 0.25, 0.8)), glow)
    return it


def warding_salt(m):
    it = Item('warding_salt')
    # a squat clay jar of grey salt with a wooden stopper, a ring of salt poured round it
    jar = lathe([(0.0, 0.0), (0.055, 0.004), (0.07, 0.05), (0.06, 0.1), (0.035, 0.118), (0.036, 0.13), (0.0, 0.13)], c=(0, 0, 0), seg=36)
    it.add(jar, m['clay'])
    it.add(lathe([(0.0, 0.16), (0.03, 0.158), (0.033, 0.12), (0.0, 0.12)], c=(0, 0, 0), seg=24), m['cork'])
    it.add(ring((0, 0.07, 0), 0.068, 0.003, seg=40, rseg=6), paint('#d8d4c8', 'paint'))
    salt = paint('#c9c6bc', 'stone', edge=0.1)
    it.add(ring((0, 0.004, 0), 0.13, 0.008, seg=48, rseg=6, flat=0.5), salt)
    for i in range(8):
        a = i / 8 * math.pi * 2 + 0.2
        it.add(ball((math.cos(a) * 0.13, 0.005, math.sin(a) * 0.13), 0.012, sq=(1.4, 0.4, 1)), salt)
    return it


def cave_flare(m):
    it = Item('cave_flare')
    # a stick wrapped in pitch-soaked cloth, its head bound in brass and burning white
    it.add(limb((0, 0.0, 0), (0, 0.24, 0), 0.012, 0.011, seg=12), m['dark_wood'])
    it.add(limb((0, 0.2, 0), (0, 0.3, 0), 0.024, 0.022, seg=16), paint('#231c16', 'cloth'))
    for y in (0.2, 0.3):
        it.add(ring((0, y, 0), 0.025, 0.004, seg=24, rseg=6), m['brass'])
    it.add(ball((0, 0.33, 0), 0.03, sq=(1, 1.4, 1)), paint('#fff6dc', 'glow', emit=4.0))
    it.add(ball((0, 0.36, 0), 0.018, sq=(0.8, 1.8, 0.8)), m['flame'])
    grip(it, m, (0, 0.02, 0), (0, 0.1, 0), 0.0125, 4)
    return it


def snare_net(m):
    it = Item('snare_net')
    # a folded net of tarred cord, a lead weight at each corner
    cord = paint('#4a3a28', 'cloth')
    def drape(u, v):
        x = (u - 0.5) * 0.3
        z = (v - 0.5) * 0.24
        return (x, 0.04 + 0.05 * math.sin(u * math.pi) * math.sin(v * math.pi) + 0.01 * math.sin(u * 13), z)
    for i in range(9):
        u = i / 8
        it.add(tube([drape(u, v / 10) for v in range(11)], 0.0028, seg=6, samples=2), cord)
        it.add(tube([drape(v / 10, u) for v in range(11)], 0.0028, seg=6, samples=2), cord)
    for u, v in ((0, 0), (1, 0), (0, 1), (1, 1)):
        it.add(ball(add(drape(u, v), (0, -0.012, 0)), 0.016), m['iron'])
    return it


def bull_tonic(m):
    it = Item('bull_tonic')
    # a stoneware bottle with a horned bull stamped on it, sealed with red wax
    body = lathe([(0.0, 0.0), (0.05, 0.004), (0.062, 0.05), (0.06, 0.12), (0.04, 0.16), (0.02, 0.18), (0.022, 0.21), (0.0, 0.21)], c=(0, 0, 0), seg=40)
    it.add(body, paint('#5b3b29', 'skin', edge=0.5, wash=0.8))
    it.add(lathe([(0.0, 0.23), (0.026, 0.228), (0.028, 0.2), (0.0, 0.2)], c=(0, 0, 0), seg=24), m['wax'], 1)
    it.add(ring((0, 0.19, 0), 0.025, 0.004, seg=24, rseg=6), m['string'])
    it.add(ball((0, 0.08, 0.06), 0.022, sq=(1, 1, 0.3)), m['bone'])
    for s in (-1, 1):
        it.add(tube([(s * 0.012, 0.095, 0.064), (s * 0.03, 0.11, 0.062), (s * 0.034, 0.125, 0.06)], [0.005, 0.004, 0.0015], seg=6), m['bone'])
    return it


def mana_vial(m):
    it = Item('mana_vial')
    # a slim tube of glowing blue water, corked, bound with a silver collar and a twist of cord
    tube_ = [(0.0, 0.0), (0.022, 0.003), (0.034, 0.02), (0.036, 0.06), (0.034, 0.15), (0.022, 0.172), (0.02, 0.2), (0.026, 0.208), (0.02, 0.21)]
    o = lathe(tube_, c=(0, 0, 0), seg=40)
    kit.solidify(o, 0.003)
    it.add(o, glass((0.9, 0.95, 1.0)))
    it.add(lathe([(0.0, 0.006), (0.018, 0.008), (0.03, 0.022), (0.032, 0.06), (0.03, 0.135), (0.0, 0.135)], c=(0, 0, 0), seg=40), liquid((0.03, 0.2, 0.95), 1.6))
    it.add(lathe([(0.0, 0.19), (0.018, 0.19), (0.02, 0.235), (0.016, 0.243), (0.0, 0.243)], c=(0, 0, 0), seg=20), m['cork'])
    it.add(ring((0, 0.176, 0), 0.025, 0.004, seg=24, rseg=6), m['silver'])
    it.add(ring((0, 0.05, 0), 0.037, 0.003, seg=32, rseg=6), m['silver'])
    it.add(tube([(0.024, 0.176, 0.0), (0.042, 0.14, 0.014), (0.044, 0.1, 0.024)], 0.002, seg=6), m['string'])
    return it


def mana_elixir(m):
    it = Item('mana_elixir')
    # a wide round flask full of blue light, in a gilt cage, stoppered with a cut crystal
    flask = [(0.0, 0.0), (0.05, 0.004), (0.088, 0.036), (0.1, 0.085), (0.088, 0.132), (0.05, 0.165), (0.028, 0.18), (0.025, 0.215), (0.033, 0.226), (0.026, 0.23)]
    o = lathe(flask, c=(0, 0, 0), seg=48)
    kit.solidify(o, 0.003)
    it.add(o, glass((0.9, 0.95, 1.0)))
    it.add(lathe([(0.0, 0.006), (0.047, 0.01), (0.083, 0.04), (0.095, 0.085), (0.084, 0.128), (0.0, 0.128)], c=(0, 0, 0), seg=48), liquid((0.05, 0.16, 1.0), 2.2))
    it.add(ring((0, 0.085, 0), 0.103, 0.005, seg=48, rseg=8), m['gold'])
    it.add(ring((0, 0.185, 0), 0.031, 0.005, seg=28, rseg=8), m['gold'])
    it.add(ring((0, 0.008, 0), 0.056, 0.007, seg=36, rseg=8), m['gold'])
    for i in range(4):
        q = i / 4 * math.pi * 2 + math.pi / 4
        c, s = math.cos(q), math.sin(q)
        it.add(tube([(c * 0.055, 0.01, s * 0.055), (c * 0.1, 0.06, s * 0.1), (c * 0.095, 0.125, s * 0.095), (c * 0.031, 0.184, s * 0.031)], 0.0035, seg=8), m['gold'])
    gem = lathe([(0.0, 0.222), (0.018, 0.236), (0.03, 0.262), (0.018, 0.29), (0.0, 0.305)], c=(0, 0, 0), seg=6)
    kit.shade_flat(gem)
    it.add(gem, liquid((0.3, 0.55, 1.0), 1.4))
    return it


def magpie_charm(m):
    it = Item('magpie_charm')
    # a black-and-white feather and a bright coin bound together on a silver wire loop
    it.add(ring((0, 0.11, 0), 0.016, 0.0035, rot=(math.pi / 2, 0, 0), seg=18, rseg=6), m['silver'])
    feather(it, m, (0.0, 0.09, 0.0), 0.2, 0.04, tilt=-0.25)
    it.add(lathe([(0.0, 0.004), (0.04, 0.004), (0.042, 0.0), (0.04, -0.004), (0.0, -0.004)], c=(0.04, 0.02, 0.01), rot=(math.pi / 2, 0, 0), seg=40), m['gold'])
    it.add(ring((0.04, 0.02, 0.015), 0.03, 0.0025, rot=(math.pi / 2, 0, 0), seg=32, rseg=6), m['gold'])
    it.add(tube([(0.0, 0.1, 0.0), (0.02, 0.07, 0.008), (0.04, 0.06, 0.01)], 0.0022, seg=6), m['silver'])
    return it


def picklock_ring(m):
    it = Item('picklock_ring')
    # a plain iron ring with a slender hooked pick folded along its band
    it.add(ring((0, 0, 0), 0.06, 0.009, rot=(0, 0, math.pi / 2), seg=48, rseg=10, flat=1.6), m['iron'])
    it.add(box((0, 0.064, 0), (0.03, 0.012, 0.03), bevel=0.003), m['dark'])
    it.add(tube([(0.0, 0.07, 0.0), (0.0, 0.08, 0.04), (0.0, 0.074, 0.09), (0.0, 0.085, 0.1)], [0.004, 0.0035, 0.003, 0.002], seg=8), m['steel'])
    it.add(ball((0, 0.07, 0), 0.008), m['brass'])
    return it


def herb_pouch(m):
    it = Item('herb_pouch')
    # a small green-dyed pouch on a cord, a sprig of herbs tucked in its flap
    pouch = ball((0, 0.06, 0), 0.06, sq=(1.1, 0.95, 0.55), sub=4)
    it.add(pouch, paint('#3f5a2e', 'leather', edge=0.5))
    it.add(plate([(-0.05, 0.0), (0.05, 0.0), (0.035, -0.05), (0.0, -0.06), (-0.035, -0.05)], 0.006, at=(0, 0.1, 0.035), rot=(0.2, 0, 0), bevel=0.002), paint('#2e4422', 'leather'))
    it.add(ball((0, 0.06, 0.042), 0.008), m['brass'])
    it.add(tube([(-0.05, 0.08, 0), (-0.07, 0.16, 0), (0.0, 0.2, 0), (0.07, 0.16, 0), (0.05, 0.08, 0)], 0.003, seg=6, samples=4), m['string'])
    for i in range(3):
        it.add(ball((0.03 + i * 0.012, 0.13 + i * 0.012, 0.03), 0.014, sq=(1, 0.3, 0.6), rot=(0, 0, 0.6 + i * 0.2)), paint('#6b8a3a', 'cloth'))
    return it


def thorn_band(m):
    it = Item('thorn_band')
    # a bracelet of twisted dark briar wood, thorns standing out all round it
    s = 0.065
    pts = [(math.cos(a) * s, 0.0, math.sin(a) * s) for a in (i / 48 * math.pi * 2 for i in range(49))]
    for k in range(2):
        tw = [(x + math.cos(i * 0.9 + k * math.pi) * 0.006, y + math.sin(i * 0.9 + k * math.pi) * 0.006, z) for i, (x, y, z) in enumerate(pts)]
        it.add(tube(tw, 0.0065, seg=8, samples=2), paint('#3a2a1c', 'wood'))
    for i in range(12):
        a = i / 12 * math.pi * 2
        base = (math.cos(a) * s, 0.0, math.sin(a) * s)
        tip = (math.cos(a) * (s + 0.03), 0.012 * (1 if i % 2 else -1), math.sin(a) * (s + 0.03))
        it.add(tube([base, tip], [0.0055, 0.0], seg=6, samples=1), m['bone'])
    return it


def garnet(m):
    it = Item('garnet')
    # a cut red stone: an eight-sided crown over a pointed pavilion
    g = lathe([(0.0, 0.0), (0.06, 0.05), (0.064, 0.056), (0.042, 0.08), (0.0, 0.08)], c=(0, 0, 0), seg=8)
    kit.shade_flat(g)
    it.add(g, gem((0.5, 0.02, 0.06), 0.6))
    return it


def moonstone(m):
    it = Item('moonstone')
    # a milky blue cabochon in a silver claw setting
    it.add(ball((0, 0.035, 0), 0.05, sq=(1, 0.6, 0.8), sub=4), gem((0.78, 0.86, 1.0), 0.4))
    it.add(ring((0, 0.02, 0), 0.05, 0.005, sq=0.8, seg=32, rseg=6), m['silver'])
    for a in (0.4, 2.0, 3.6, 5.2):
        it.add(tube([(math.cos(a) * 0.05, 0.015, math.sin(a) * 0.04), (math.cos(a) * 0.045, 0.05, math.sin(a) * 0.036)], [0.004, 0.002], seg=6, samples=1), m['silver'])
    return it


def coin_purse(m):
    it = Item('coin_purse')
    # a fat leather purse tied at the neck, a few coins spilt beside it
    p = lathe([(0.0, 0.0), (0.06, 0.008), (0.08, 0.05), (0.07, 0.095), (0.03, 0.12), (0.025, 0.13), (0.04, 0.15), (0.0, 0.15)], c=(0, 0, 0), seg=36)
    kit.noise_displace(p, 0.003, 0.02, seed=9)
    it.add(p, m['leather'])
    it.add(ring((0, 0.122, 0), 0.028, 0.004, seg=24, rseg=6), m['string'])
    for x, z, t in ((0.1, 0.03, 0.0), (0.085, -0.04, 0.3), (0.12, -0.01, 0.15)):
        it.add(lathe([(0.0, 0.004), (0.022, 0.004), (0.024, 0.0), (0.0, 0.0)], c=(x, 0.002 + t * 0.01, z), seg=24), m['gold'])
    return it


def jade_idol(m):
    it = Item('jade_idol')
    # a squat seated figure carved from green stone, hands on its belly, on a round plinth
    jade = gem((0.22, 0.55, 0.32), 0.15)
    it.add(lathe([(0.0, 0.0), (0.06, 0.0), (0.062, 0.02), (0.0, 0.02)], c=(0, 0, 0), seg=32), jade)
    it.add(ball((0, 0.07, 0), 0.055, sq=(1, 1, 0.85), sub=4), jade)
    it.add(ball((0, 0.145, 0.004), 0.038, sub=4), jade)
    for s in (-1, 1):
        it.add(limb((s * 0.045, 0.09, 0.02), (s * 0.012, 0.06, 0.05), 0.014, 0.012, seg=10), jade)
        it.add(ball((s * 0.014, 0.155, 0.034), 0.006), m['gold'])
    return it


def gilt_chalice(m):
    it = Item('gilt_chalice')
    # a gold cup on a knopped stem, a red stone set in its bowl
    it.add(lathe([(0.0, 0.0), (0.06, 0.004), (0.05, 0.016), (0.014, 0.03), (0.012, 0.09), (0.022, 0.1), (0.012, 0.11), (0.03, 0.13), (0.065, 0.2), (0.06, 0.2), (0.025, 0.14), (0.0, 0.135)], c=(0, 0, 0), seg=40), m['gold'], 1)
    it.add(ring((0, 0.2, 0), 0.063, 0.004, seg=40, rseg=6), m['gold'])
    it.add(ball((0, 0.165, 0.052), 0.011, sq=(1, 1, 0.5)), gem((0.6, 0.03, 0.08), 0.5))
    return it


def star_sapphire(m):
    it = Item('star_sapphire')
    # a deep blue domed stone with a pale six-rayed star in it, set in a gold ring
    it.add(ball((0, 0.04, 0), 0.06, sq=(1, 0.65, 1), sub=4), gem((0.08, 0.18, 0.75), 0.5))
    it.add(ring((0, 0.025, 0), 0.06, 0.007, seg=40, rseg=6), m['gold'])
    for a in range(3):
        q = a / 3 * math.pi
        it.add(tube([(math.cos(q) * -0.045, 0.072, math.sin(q) * -0.045), (0, 0.08, 0), (math.cos(q) * 0.045, 0.072, math.sin(q) * 0.045)], 0.0018, seg=6, samples=2), m['glint'])
    return it


# ---------------------------------------------------------------- trophies

def trophy_scale(m):
    it = Item('trophy_scale')
    # three scales off a drake's flank, one lapping the next: flat pointed plates, a keel down the middle, gilt at the rim
    outline = [(0.0, 0.0), (0.045, 0.02), (0.078, 0.075), (0.084, 0.125), (0.066, 0.17), (0.03, 0.19), (-0.03, 0.19), (-0.066, 0.17), (-0.084, 0.125), (-0.078, 0.075), (-0.045, 0.02)]
    green = paint('#4aa886', 'metal', rough=0.34)
    deep = paint('#2f7a66', 'metal', rough=0.4)
    rim = paint('#8f9a52', 'metal', rough=0.36)
    for dx, dy, dz, s, turn, mat in ((-0.052, 0.082, 0.0, 0.8, 0.34, deep), (0.054, 0.078, 0.014, 0.8, -0.34, deep), (0.0, 0.0, 0.034, 1.0, 0.0, green)):
        back = plate([(x * s, y * s) for x, y in outline], 0.01, bevel=0.003)
        face = plate([(x * s * 0.88, 0.012 * s + y * s * 0.9) for x, y in outline], 0.01, at=(0, 0, 0.006), bevel=0.004)
        keel = tube([(0, 0.02 * s, 0.01), (0, 0.09 * s, 0.017), (0, 0.17 * s, 0.01)], [0.003, 0.009 * s, 0.004], seg=10)
        for o, paint_ in ((back, rim), (face, mat), (keel, mat)):
            kit.transform(o, at=(dx, dy, dz), rot=(0, 0, turn))
            it.add(o, paint_)
    return it


def trophy_bone(m):
    it = Item('trophy_bone')
    # a finger-long bone out of a grave, five notches cut in it, a corroded bronze ring rusted on
    parts = [limb((0, 0.04, 0), (0, 0.22, 0), 0.02, 0.019, seg=20)]
    for y, s in ((0.03, -1), (0.232, 1)):
        parts += [ball((-0.02, y, 0), 0.026, sq=(1, 0.9, 0.9)), ball((0.02, y + s * 0.004, 0), 0.027, sq=(1, 0.9, 0.9))]
    bone = kit.fuse(parts, 0.0035, 1, 'bone')
    kit.noise_displace(bone, 0.0025, 0.03, seed=3)
    it.add(bone, m['bone'])
    it.add(ring((0, 0.085, 0), 0.0235, 0.0055, seg=32, rseg=8, flat=1.8), m['bronze'])
    for i in range(5):
        it.add(box((0.0, 0.12 + i * 0.016, 0.0195), (0.03, 0.004, 0.006), bevel=0.001), m['shadow'])
    return it


def trophy_ember(m):
    it = Item('trophy_ember')
    # a coal the size of a heart, burnt black outside and still beating: the fire shows wherever the crust has split
    heart = [ball((-0.034, 0.12, 0), 0.05), ball((0.034, 0.12, 0), 0.05), limb((0, 0.11, 0), (0, 0.03, 0), 0.06, 0.018, seg=20)]
    core = kit.fuse(heart, 0.005, 2, 'core')
    it.add(core, paint('#ff6a1c', 'glow', emit=4.0))
    crust = [((-0.045, 0.135, 0.026), 0.038, 1), ((0.036, 0.14, 0.03), 0.042, 2), ((-0.026, 0.085, 0.038), 0.031, 3), ((0.03, 0.082, 0.036), 0.032, 4),
             ((0.0, 0.043, 0.012), 0.029, 5), ((-0.066, 0.098, 0.0), 0.03, 6), ((0.068, 0.1, 0.0), 0.03, 7), ((0.0, 0.112, 0.052), 0.018, 8)]
    for c, r, seed in crust:
        lump = ball(c, r, sq=(1, 1, 0.62), sub=3)
        kit.noise_displace(lump, 0.009, 0.024, seed=seed)
        kit.shade_flat(lump)
        it.add(lump, m['char'])
    return it


def trophy_claw(m):
    it = Item('trophy_claw')
    # a hooked black claw as long as a hand, a tuft of hide still round its root, on a twist of cord
    path = [(-0.05, 0.02, 0), (-0.045, 0.09, 0), (-0.012, 0.16, 0), (0.05, 0.19, 0), (0.105, 0.165, 0)]
    it.add(tube(path, [0.034, 0.032, 0.025, 0.014, 0.0], seg=22, sq=0.75, samples=8), paint('#4a3b30', 'bone'))
    it.add(tube([(x + 0.004, y + 0.006, 0.018) for x, y, _ in path[:4]], [0.008, 0.008, 0.006, 0.002], seg=10, samples=8), m['bone'])
    hide = ball((-0.05, 0.015, 0), 0.042, sq=(1.05, 0.9, 0.9), sub=4)
    kit.noise_displace(hide, 0.01, 0.014, seed=9)
    it.add(hide, m['feather_dark'])
    for i in range(12):
        q = i / 12 * math.pi * 2
        a = (-0.05 + math.cos(q) * 0.034, 0.03, math.sin(q) * 0.03)
        it.add(tube([a, (a[0] * 1.02 + math.cos(q) * 0.01, 0.062, a[2] + math.sin(q) * 0.008)], [0.008, 0.0], seg=6, samples=2), m['feather'])
    it.add(ring((-0.047, 0.055, 0), 0.036, 0.0045, sq=0.8, seg=32, rseg=6), m['red_leather'])
    return it


def trophy_glass(m):
    it = Item('trophy_glass')
    # a fist of glass that grew: five cut spikes lit from within, on the grey stone they came out of
    for (x, z, h, r, lean, turn), glow in zip(
        ((0.0, 0.0, 0.22, 0.034, 0.05, 0.2), (0.045, 0.012, 0.15, 0.025, -0.42, 0.7), (-0.046, 0.01, 0.165, 0.027, 0.4, 0.1), (0.018, 0.04, 0.1, 0.019, -0.15, 0.5), (-0.02, 0.042, 0.085, 0.017, 0.24, 0.9)),
        (1.3, 0.8, 0.9, 1.6, 1.4),
    ):
        spike = lathe([(0.0, 0.0), (r * 0.8, 0.0), (r, h * 0.62), (0.0, h)], c=(0, 0, 0), seg=6)
        kit.shade_flat(spike)
        kit.transform(spike, at=(x, 0.02, z), rot=(0.0, turn, lean))
        it.add(spike, liquid((0.22, 0.78, 0.72), glow * 0.55))
    rock = ball((0, 0.012, 0.01), 0.07, sq=(1.15, 0.42, 0.95), sub=4)
    kit.noise_displace(rock, 0.012, 0.03, seed=5)
    kit.shade_flat(rock)
    it.add(rock, paint('#5b5a58', 'stone', edge=0.4))
    return it


def trophy_token(m):
    it = Item('trophy_token')
    # a warband's iron badge: a notched disc with two crossed blades beaten into it, a torn red ribbon behind
    up = (math.pi / 2, 0, 0)
    for s in (-1, 1):
        it.add(plate([(s * 0.012, 0.0), (s * 0.052, 0.0), (s * 0.066, -0.11), (s * 0.046, -0.094), (s * 0.028, -0.115)], 0.006, at=(0, 0.03, -0.014), bevel=0.001), m['ribbon'])
    it.add(lathe([(0.0, 0.007), (0.064, 0.007), (0.07, 0.0), (0.064, -0.007), (0.0, -0.007)], c=(0, 0.1, 0), rot=up, seg=48), m['iron'])
    it.add(ring((0, 0.1, 0.007), 0.06, 0.006, rot=up, seg=48, rseg=8), m['bronze'])
    for i in range(8):
        q = i / 8 * math.pi * 2 + math.pi / 8
        it.add(ball((math.cos(q) * 0.06, 0.1 + math.sin(q) * 0.06, 0.012), 0.006), m['brass'])
    for s in (-1, 1):
        it.add(blade((-s * 0.032, 0.066, 0.015), (s * 0.036, 0.14, 0.015), 0.016, 0.007), m['steel'])
        it.add(box((-s * 0.024, 0.075, 0.016), (0.03, 0.006, 0.01), rot=(0, 0, -s * 0.75), bevel=0.002), m['brass'])
    return it


def trophy_fitting(m):
    it = Item('trophy_fitting')
    # what is left of a fine thing taken apart: a buckle, a hinge plate, two rivets and a curl of chain
    it.add(box((-0.05, 0.1, 0), (0.09, 0.014, 0.014), bevel=0.004), m['brass'])
    it.add(box((-0.05, 0.03, 0), (0.09, 0.014, 0.014), bevel=0.004), m['brass'])
    for x in (-0.09, -0.01):
        it.add(box((x, 0.065, 0), (0.014, 0.084, 0.014), bevel=0.004), m['brass'])
    it.add(limb((-0.09, 0.065, 0.012), (0.004, 0.068, 0.014), 0.005, 0.004, seg=12), m['steel'])
    leaf = plate([(0.02, 0.09), (0.05, 0.085), (0.1, 0.13), (0.075, 0.17), (0.03, 0.16)], 0.009, bevel=0.002)
    it.add(leaf, m['iron'])
    for x, y in ((0.042, 0.108), (0.074, 0.138)):
        it.add(ball((x, y, 0.007), 0.008, sq=(1, 1, 0.6)), m['steel'])
    for i in range(5):
        q = -0.5 + i * 0.52
        it.add(ring((0.052 + math.cos(q) * 0.038, 0.04 + math.sin(q) * 0.034, 0.004 * (i % 2)), 0.014, 0.004, rot=(math.pi / 2 if i % 2 else 0.5, 0, q), seg=20, rseg=8), m['silver'])
    for x in (0.025, -0.02):
        it.add(limb((x, 0.0, 0.02), (x + 0.012, 0.026, 0.02), 0.005, 0.005, seg=12), m['steel'])
        it.add(ball((x + 0.013, 0.028, 0.02), 0.011, sq=(1, 0.7, 1)), m['gold'])
    return it


BUILD = dict(short_sword=short_sword, staff=staff, broadsword=broadsword, war_axe=war_axe, crossbow=crossbow, helm=helm, buckler=buckler,
             chain_mail=chain_mail, plate=plate_armour, draught=draught, holy_water=holy_water, trap_kit=trap_kit,
             fire_flask=fire_flask, smoke_bomb=smoke_bomb, ember_scroll=ember_scroll, lantern_oil=lantern_oil,
             wayfarer_buckle=wayfarer_buckle, bloodstone=bloodstone, owl_lens=owl_lens, iron_knot=iron_knot, cinder_ring=cinder_ring,
             gamblers_coin=gamblers_coin, ward_sigil=ward_sigil, hunters_fang=hunters_fang, lantern_shard=lantern_shard,
             quickdraw_glove=quickdraw_glove,
             poultice=poultice, glare_powder=glare_powder, warding_salt=warding_salt, cave_flare=cave_flare, snare_net=snare_net, bull_tonic=bull_tonic,
             mana_vial=mana_vial, mana_elixir=mana_elixir,
             magpie_charm=magpie_charm, picklock_ring=picklock_ring, herb_pouch=herb_pouch, thorn_band=thorn_band,
             garnet=garnet, moonstone=moonstone, coin_purse=coin_purse, jade_idol=jade_idol, gilt_chalice=gilt_chalice, star_sapphire=star_sapphire,
             trophy_scale=trophy_scale, trophy_bone=trophy_bone, trophy_ember=trophy_ember, trophy_claw=trophy_claw, trophy_glass=trophy_glass,
             trophy_token=trophy_token, trophy_fitting=trophy_fitting)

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
    fire_flask=((0.0, 0.0, 0.3), 0.82),
    smoke_bomb=((0.0, 0.0, 0.3), 0.84),
    ember_scroll=((0.15, 0.0, 0.45), 0.9),
    lantern_oil=((0.0, 0.0, -0.35), 0.84),
    wayfarer_buckle=((0.25, 0.0, 0.3), 0.9),
    bloodstone=((0.0, 0.0, 0.25), 0.84),
    owl_lens=((0.0, 0.0, 0.45), 0.88),
    iron_knot=((0.35, 0.0, 0.2), 0.86),
    cinder_ring=((0.5, 0.0, 0.6), 0.84),
    gamblers_coin=((0.15, 0.0, 0.45), 0.86),
    ward_sigil=((0.1, 0.0, 0.3), 0.84),
    hunters_fang=((0.0, 0.0, 0.5), 0.88),
    lantern_shard=((0.0, 0.0, 0.35), 0.82),
    quickdraw_glove=((-0.25, -0.2, 0.3), 0.86),
    poultice=((0.0, 0.0, 0.3), 0.84),
    glare_powder=((0.0, 0.0, 0.3), 0.84),
    warding_salt=((0.35, 0.0, 0.3), 0.86),
    cave_flare=((0.0, -0.6, 0.35), 0.9),
    snare_net=((0.5, 0.0, 0.3), 0.88),
    bull_tonic=((0.0, 0.0, 0.3), 0.82),
    mana_vial=((0.0, -0.22, 0.3), 0.84),
    mana_elixir=((0.0, 0.0, 0.3), 0.86),
    magpie_charm=((0.1, 0.0, 0.3), 0.86),
    picklock_ring=((0.4, 0.0, 0.5), 0.84),
    herb_pouch=((0.0, 0.0, 0.3), 0.84),
    thorn_band=((0.6, 0.0, 0.3), 0.86),
    garnet=((0.5, 0.0, 0.3), 0.78),
    moonstone=((0.45, 0.0, 0.3), 0.8),
    coin_purse=((0.2, 0.0, 0.3), 0.84),
    jade_idol=((0.0, 0.0, 0.3), 0.84),
    gilt_chalice=((0.0, 0.0, 0.3), 0.84),
    star_sapphire=((0.5, 0.0, 0.3), 0.8),
    trophy_scale=((0.0, 0.0, 0.3), 0.86),
    trophy_bone=((0.0, -0.6, 0.35), 0.92),
    trophy_ember=((0.0, 0.0, 0.3), 0.8),
    trophy_claw=((0.0, 0.0, 0.3), 0.86),
    trophy_glass=((0.1, 0.0, 0.3), 0.86),
    trophy_token=((0.0, 0.0, 0.3), 0.88),
    trophy_fitting=((0.0, 0.0, 0.3), 0.84),
)


# ---------------------------------------------------------------- render

def stage():
    scene = cycles_scene(96)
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
    ids = ALL if not args or args == ['all'] else ITEMS if args == ['items'] else TRINKETS if args == ['trinkets'] else DELVE if args == ['delve'] else TROPHIES if args == ['trophies'] else args
    unknown = [a for a in ids if a not in BUILD]
    if unknown:
        raise SystemExit(f'[items] unknown item: {", ".join(unknown)} (known: {", ".join(ALL)})')
    kit.reset_scene()
    mats.clear_cache()
    m = M()
    built = {}
    for i, iid in enumerate(ALL):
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
    for i, iid in enumerate(TRINKETS):
        built[iid].hide_render = False
        built[iid].location = ((i % 6) * 0.4, -0.6 - (i // 6) * 0.4, 0)
    for i, iid in enumerate(DELVE):
        built[iid].hide_render = False
        built[iid].location = ((i % 6) * 0.4, -1.6 - (i // 6) * 0.4, 0)
    for i, iid in enumerate(TROPHIES):
        built[iid].hide_render = False
        built[iid].location = (i * 0.4, -3.0, 0)
    bpy.ops.wm.save_as_mainfile(filepath=os.path.join(HERE, 'src', 'items.blend'), compress=True)


main()
