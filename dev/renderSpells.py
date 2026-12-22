"""Spell icon renderer: Blender --background --factory-startup --python-exit-code 1 --python dev/renderSpells.py -- [<key> …]

Renders the Ashen Vaults spells (the first 12 sculpted too) in two native Blender Cycles styles matching public/items/*.webp:
  - sigil:    forged blackened-iron circular medallion inlaid with glowing elemental runes
  - sculpted: 3D tabletop arcane relic / spell manifestation with metal, crystal & glow

Outputs 512x512 transparent RGBA WebP files to dev/spells/<spell_id>-<style>.webp (dev-only, never
bundled into dist/). The game shows the sigils, at 384 px:
public/spells/<spell_id>.webp.
"""

import math
import os
import sys

import bmesh
import bpy
from mathutils import Euler, Vector

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
sys.path.insert(0, os.path.join(ROOT, 'blender'))

from lib import kit, mats  # noqa: E402
from lib.bake import cycles_scene  # noqa: E402
from lib.kit import V, add, ball, blade, box, lathe, limb, obj_from_bm, plate, ring, tube  # noqa: E402
from lib.mats import paint  # noqa: E402

OUT = os.path.join(HERE, 'spells')
SIZE = 512
SAMPLES = 48


# ---------------------------------------------------------------- materials

def hex_rgb(h):
    h = h.lstrip('#')
    return tuple(int(h[i:i + 2], 16) / 255.0 for i in (0, 2, 4))


def srgb_to_lin(c):
    return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4


def glow_mat(name, hex_col, strength=3.0, rough=0.2):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    b = mats.principled(m)
    lin = tuple(srgb_to_lin(x) for x in hex_rgb(hex_col))
    b.inputs['Base Color'].default_value = (*lin, 1.0)
    b.inputs['Roughness'].default_value = rough
    for key in ('Emission Color', 'Emission'):
        if key in b.inputs:
            b.inputs[key].default_value = (*lin, 1.0)
            break
    b.inputs['Emission Strength'].default_value = strength
    return m


def crystal_mat(name, hex_col, emit_hex=None, emit_strength=0.45, rough=0.08, trans=0.72):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    b = mats.principled(m)
    lin = tuple(srgb_to_lin(x) for x in hex_rgb(hex_col))
    b.inputs['Base Color'].default_value = (*lin, 1.0)
    b.inputs['Roughness'].default_value = rough
    b.inputs['IOR'].default_value = 1.54
    for key in ('Transmission Weight', 'Transmission'):
        if key in b.inputs:
            b.inputs[key].default_value = trans
            break
    if emit_hex:
        elin = tuple(srgb_to_lin(x) for x in hex_rgb(emit_hex))
        for key in ('Emission Color', 'Emission'):
            if key in b.inputs:
                b.inputs[key].default_value = (*elin, 1.0)
                break
        b.inputs['Emission Strength'].default_value = emit_strength
    return m


def build_materials():
    return dict(
        blackiron=paint('blackiron', 'metal', rough=0.44),
        iron=paint('iron', 'metal', rough=0.38),
        steel=paint('steel', 'metal', rough=0.26, grain=0.28),
        silver=paint('silver', 'metal', rough=0.22),
        bronze=paint('bronze', 'metal', rough=0.36),
        gold=paint('gold', 'metal', rough=0.26),
        cinder=paint('#261812', 'stone', edge=0.35),
        dark_wood=paint('#3b2819', 'wood', grain=0.65),
        dark_stone=paint('#2a2a30', 'stone', edge=0.4),
        dark_leather=paint('#2e1f15', 'leather'),
        leaf=paint('#4a9e58', 'cloth', edge=0.45, grain=0.25),
        petal=paint('#86d97e', 'cloth', edge=0.5, grain=0.2),
        # Ember
        ember_glow=glow_mat('ember_glow', '#ff6d1f', 1.8),
        ember_amber=glow_mat('ember_amber', '#ffa233', 2.0),
        ember_core=glow_mat('ember_core', '#ffe29a', 2.4),
        ember_deep=glow_mat('ember_deep', '#c9320a', 1.3),
        ember_gem=crystal_mat('ember_gem', '#ff8c3a', '#ff6418', 1.1, rough=0.14, trans=0.55),
        # Frost
        frost_glow=glow_mat('frost_glow', '#74b4ff', 1.75),
        frost_core=glow_mat('frost_core', '#cde8ff', 2.3),
        frost_deep=glow_mat('frost_deep', '#2f63cc', 1.3),
        ice_gem=crystal_mat('ice_gem', '#9ed0ff', '#5fa4ff', 0.65, rough=0.07, trans=0.76),
        # Storm
        storm_glow=glow_mat('storm_glow', '#b494ff', 1.85),
        storm_core=glow_mat('storm_core', '#e2d8ff', 2.4),
        storm_blue=glow_mat('storm_blue', '#7692ff', 1.65),
        storm_gem=crystal_mat('storm_gem', '#ab8eff', '#7f62ff', 0.85, rough=0.09, trans=0.72),
        # Grove
        grove_glow=glow_mat('grove_glow', '#62c474', 1.7),
        grove_leaf=glow_mat('grove_leaf', '#8ad95a', 1.55),
        grove_gold=glow_mat('grove_gold', '#ffd666', 2.2),
        grove_deep=glow_mat('grove_deep', '#358e40', 1.25),
        grove_gem=crystal_mat('grove_gem', '#79d68a', '#52c468', 0.65, rough=0.1, trans=0.68),
    )


# ---------------------------------------------------------------- mesh container

class SpellArt:
    def __init__(self, name):
        self.name = name
        self.parts = []

    def add(self, o, mat, sub=0):
        if sub:
            kit.subdiv(o, sub)
        try:
            kit.curvature(o)
        except Exception:
            pass
        o.data.materials.clear()
        o.data.materials.append(mat)
        self.parts.append(o)
        return o

    def join(self):
        return kit.join(self.parts, self.name)


# ---------------------------------------------------------------- shared medallion base (sigil style)

def medallion(it, m, trim_mat, glow_ring_mat=None, seed=11, R=0.105):
    disc = lathe(
        [(0.0, 0.008), (R - 0.005, 0.008), (R, 0.004), (R, -0.004), (R - 0.005, -0.008), (0.0, -0.008)],
        c=(0, 0, 0),
        rot=(math.pi / 2, 0, 0),
        seg=64,
    )
    kit.noise_displace(disc, 0.0009, 0.014, seed=seed)
    it.add(disc, m['blackiron'])
    # outer hammered rim
    it.add(ring((0, 0, 0.006), R - 0.007, 0.0062, rot=(math.pi / 2, 0, 0), seg=64, rseg=8), trim_mat)
    # back bevel rim for 3/4 depth
    it.add(ring((0, 0, -0.006), R - 0.007, 0.0045, rot=(math.pi / 2, 0, 0), seg=64, rseg=6), m['blackiron'])
    # hanging bail loop at top
    it.add(ring((0, R + 0.014, 0), 0.015, 0.0052, rot=(math.pi / 2, 0, 0), seg=24, rseg=8), trim_mat)
    it.add(ball((0, R - 0.001, 0), 0.0115, sq=(1.25, 1.0, 0.85)), trim_mat)
    # subtle decorative rivets around outer rim
    for i in range(6):
        a = i / 6 * math.pi * 2 + math.pi / 6
        it.add(ball((math.cos(a) * (R - 0.007), math.sin(a) * (R - 0.007), 0.011), 0.0038, sq=(1, 1, 0.65)), trim_mat)
    # optional thin glowing inner rune circle
    if glow_ring_mat is not None:
        it.add(ring((0, 0, 0.0085), R - 0.022, 0.0024, rot=(math.pi / 2, 0, 0), seg=56, rseg=6), glow_ring_mat)


# ---------------------------------------------------------------- 12 SIGIL builders

def sigil_cinder_bolt(m):
    it = SpellArt('cinder_bolt-sigil')
    medallion(it, m, m['bronze'], m['ember_deep'], seed=1)
    z = 0.011
    # diagonal flaming spearhead chevron
    head = plate([(0.056, 0.056), (0.006, 0.036), (0.022, 0.022), (0.036, 0.006)], 0.006, at=(0, 0, z), bevel=0.0018)
    it.add(head, m['ember_core'])
    # blazing core streaks
    it.add(tube([(-0.052, -0.048, z), (-0.018, -0.014, z + 0.002), (0.028, 0.028, z + 0.002)], [0.0028, 0.0062, 0.0082], seg=8), m['ember_glow'])
    it.add(tube([(-0.058, -0.022, z), (-0.022, 0.004, z + 0.001), (0.012, 0.024, z + 0.001)], [0.002, 0.004, 0.0045], seg=6), m['ember_amber'])
    it.add(tube([(-0.022, -0.058, z), (0.004, -0.022, z + 0.001), (0.024, 0.012, z + 0.001)], [0.002, 0.004, 0.0045], seg=6), m['ember_amber'])
    # trailing sparks
    for x, y, r in ((-0.046, 0.008, 0.0042), (0.008, -0.046, 0.0042), (-0.06, -0.052, 0.0038), (-0.034, -0.028, 0.0052)):
        it.add(ball((x, y, z + 0.001), r, sq=(1, 1, 0.65)), m['ember_core'])
    return it


def sigil_ember_burst(m):
    it = SpellArt('ember_burst-sigil')
    medallion(it, m, m['bronze'], m['ember_deep'], seed=2)
    z = 0.011
    it.add(ball((0, 0, z + 0.002), 0.018, sq=(1, 1, 0.55)), m['ember_core'])
    it.add(ring((0, 0, z), 0.042, 0.0038, rot=(math.pi / 2, 0, 0), seg=48, rseg=6), m['ember_glow'])
    for i in range(8):
        a = i / 8 * math.pi * 2
        long_r = 0.072 if i % 2 == 0 else 0.055
        w = 0.0075 if i % 2 == 0 else 0.0052
        ray = plate([(-w, 0.016), (w, 0.016), (0.0, long_r)], 0.005, at=(0, 0, z), rot=(0, 0, a), bevel=0.0014)
        it.add(ray, m['ember_amber'] if i % 2 == 0 else m['ember_glow'])
    return it


def sigil_kindle(m):
    it = SpellArt('kindle-sigil')
    medallion(it, m, m['gold'], m['ember_deep'], seed=3)
    z = 0.011
    # upright forged sword
    it.add(blade((0, -0.018, z + 0.001), (0, 0.068, z + 0.001), 0.016, 0.006, taper=0.82, point=0.22), m['steel'])
    it.add(limb((-0.032, -0.018, z + 0.002), (0.032, -0.018, z + 0.002), 0.005, 0.005, seg=10), m['gold'])
    it.add(limb((0, -0.064, z + 0.001), (0, -0.02, z + 0.001), 0.0046, 0.0046, seg=10), m['bronze'])
    it.add(ball((0, -0.066, z + 0.002), 0.0075), m['gold'])
    # flanking rising flames
    for s in (-1, 1):
        it.add(
            tube(
                [(s * 0.016, -0.01, z), (s * 0.036, 0.012, z + 0.002), (s * 0.022, 0.044, z + 0.003), (s * 0.004, 0.068, z + 0.002)],
                [0.0052, 0.0064, 0.0046, 0.002],
                seg=8,
            ),
            m['ember_glow'],
        )
        it.add(ball((s * 0.026, 0.056, z + 0.002), 0.0045, sq=(1, 1, 0.6)), m['ember_core'])
    it.add(ball((0, 0.072, z + 0.003), 0.007, sq=(1, 1.3, 0.6)), m['ember_core'])
    return it


def sigil_rime_lance(m):
    it = SpellArt('rime_lance-sigil')
    medallion(it, m, m['silver'], m['frost_deep'], seed=4)
    z = 0.011
    # diagonal sharp spear shaft + faceted crystal tip
    it.add(limb((-0.062, -0.062, z), (0.058, 0.058, z + 0.002), 0.004, 0.0048, seg=8), m['silver'])
    tip = plate([(0.072, 0.072), (0.01, 0.042), (0.024, 0.024), (0.042, 0.01)], 0.008, at=(0, 0, z + 0.001), bevel=0.0022)
    it.add(tip, m['frost_core'])
    # flanking frost barbs
    for s in (-1, 1):
        ox, oy = (-0.014, 0.014) if s < 0 else (0.014, -0.014)
        it.add(tube([(0.01 + ox * 0.4, 0.01 + oy * 0.4, z), (-0.02 + ox * 1.4, -0.02 + oy * 1.4, z + 0.001)], [0.0055, 0.0018], seg=6), m['frost_glow'])
        it.add(ball((ox * 2.8, oy * 2.8, z + 0.001), 0.0045, sq=(1, 1, 0.6)), m['frost_glow'])
    return it


def sigil_frostbind(m):
    it = SpellArt('frostbind-sigil')
    medallion(it, m, m['silver'], m['frost_deep'], seed=5)
    z = 0.011
    # frozen diamond core
    diamond = plate([(0, 0.032), (0.026, 0), (0, -0.032), (-0.026, 0)], 0.008, at=(0, 0, z), bevel=0.0025)
    it.add(diamond, m['frost_core'])
    # crossed iron binding bars across the diamond
    for rot_z in (math.pi / 4, -math.pi / 4):
        it.add(box((0, 0, z + 0.005), (0.128, 0.011, 0.006), rot=(0, 0, rot_z), bevel=0.0018), m['iron'])
    # 4 inward ice spikes
    for a in (0, math.pi / 2, math.pi, 3 * math.pi / 2):
        spike = plate([(-0.009, 0.072), (0.009, 0.072), (0.0, 0.03)], 0.006, at=(0, 0, z + 0.001), rot=(0, 0, a), bevel=0.0016)
        it.add(spike, m['frost_glow'])
    return it


def sigil_glacial_ward(m):
    it = SpellArt('glacial_ward-sigil')
    medallion(it, m, m['silver'], m['frost_deep'], seed=6)
    z = 0.011
    # hexagonal shield outline
    hex_pts = [(math.cos(i / 6 * math.pi * 2 + math.pi / 6) * 0.056, math.sin(i / 6 * math.pi * 2 + math.pi / 6) * 0.056) for i in range(6)]
    for i in range(6):
        a = hex_pts[i]
        b = hex_pts[(i + 1) % 6]
        it.add(limb((a[0], a[1], z), (b[0], b[1], z), 0.005, 0.005, seg=8), m['frost_glow'])
    # inner frost plate
    inner_pts = [(x * 0.72, y * 0.72) for x, y in hex_pts]
    it.add(plate(inner_pts, 0.005, at=(0, 0, z - 0.002), bevel=0.002), m['ice_gem'])
    # central snowflake star
    for i in range(3):
        a = i / 3 * math.pi
        it.add(limb((-math.cos(a) * 0.032, -math.sin(a) * 0.032, z + 0.003), (math.cos(a) * 0.032, math.sin(a) * 0.032, z + 0.003), 0.0035, 0.0035, seg=6), m['frost_core'])
    it.add(ball((0, 0, z + 0.004), 0.009, sq=(1, 1, 0.6)), m['frost_core'])
    return it


def sigil_chain_lightning(m):
    it = SpellArt('chain_lightning-sigil')
    medallion(it, m, m['silver'], m['storm_blue'], seed=7)
    z = 0.011
    nodes = [(-0.044, -0.034), (0.044, -0.022), (0.0, 0.05)]
    for nx, ny in nodes:
        it.add(ball((nx, ny, z + 0.002), 0.0115, sq=(1, 1, 0.65)), m['storm_core'])
        it.add(ring((nx, ny, z), 0.017, 0.0026, rot=(math.pi / 2, 0, 0), seg=24, rseg=6), m['storm_glow'])
    # jagged arcs linking all three nodes
    arcs = [
        [(-0.044, -0.034), (-0.018, -0.012), (-0.006, -0.036), (0.018, -0.016), (0.044, -0.022)],
        [(0.044, -0.022), (0.02, 0.006), (0.034, 0.022), (0.012, 0.034), (0.0, 0.05)],
        [(-0.044, -0.034), (-0.026, 0.002), (-0.034, 0.02), (-0.014, 0.032), (0.0, 0.05)],
    ]
    for arc in arcs:
        pts = [(x, y, z + 0.003) for x, y in arc]
        for i in range(len(pts) - 1):
            it.add(limb(pts[i], pts[i + 1], 0.0038, 0.0038, seg=6), m['storm_core'] if i % 2 == 0 else m['storm_glow'])
    return it


def sigil_gale(m):
    it = SpellArt('gale-sigil')
    medallion(it, m, m['silver'], m['storm_blue'], seed=8)
    z = 0.011
    # triple logarithmic spiral wind arms
    for arm in range(3):
        base_a = arm / 3 * math.pi * 2
        pts = []
        rads = []
        for i in range(16):
            t = i / 15.0
            a = base_a + t * 2.55
            r = 0.014 + t * 0.054
            pts.append((math.cos(a) * r, math.sin(a) * r, z + 0.002 * (1 - t)))
            rads.append(0.0052 * (1 - 0.55 * t) + 0.0014)
        it.add(tube(pts, rads, seg=8, samples=16), m['storm_glow'] if arm != 0 else m['storm_core'])
    it.add(ball((0, 0, z + 0.003), 0.011, sq=(1, 1, 0.6)), m['storm_core'])
    return it


def sigil_tailwind(m):
    it = SpellArt('tailwind-sigil')
    medallion(it, m, m['silver'], m['storm_blue'], seed=9)
    z = 0.011
    # swept triple wind chevrons / feathered wing arcs pointing right-up
    for row, (yo, span, thick, mat_key) in enumerate((
        (0.03, 0.058, 0.0058, 'storm_core'),
        (0.004, 0.068, 0.0052, 'storm_glow'),
        (-0.024, 0.054, 0.0046, 'storm_blue'),
    )):
        pts = [
            (-span * 0.9, yo - 0.018, z),
            (-span * 0.35, yo + 0.014, z + 0.002),
            (span * 0.25, yo + 0.01, z + 0.002),
            (span * 0.85, yo + 0.024 - row * 0.006, z),
        ]
        rads = [0.0022, thick, thick * 0.85, 0.002]
        it.add(tube(pts, rads, seg=8, samples=12), m[mat_key])
    # front directional crest arrow
    it.add(plate([(0.064, 0.018), (0.036, 0.044), (0.044, 0.018), (0.036, -0.008)], 0.005, at=(0, 0, z + 0.001), bevel=0.0015), m['storm_core'])
    return it


def sigil_mending_bloom(m):
    it = SpellArt('mending_bloom-sigil')
    medallion(it, m, m['gold'], m['grove_deep'], seed=10)
    z = 0.011
    # 6 sculpted glowing emerald petals
    for i in range(6):
        a = i / 6 * math.pi * 2
        petal = plate(
            [(0.0, 0.014), (0.018, 0.034), (0.014, 0.058), (0.0, 0.072), (-0.014, 0.058), (-0.018, 0.034)],
            0.005,
            at=(0, 0, z),
            rot=(0, 0, a),
            bevel=0.002,
        )
        it.add(petal, m['grove_glow'] if i % 2 == 0 else m['grove_leaf'])
    it.add(ball((0, 0, z + 0.004), 0.016, sq=(1, 1, 0.6)), m['grove_gold'])
    return it


def sigil_verdant_veil(m):
    it = SpellArt('verdant_veil-sigil')
    medallion(it, m, m['bronze'], m['grove_deep'], seed=11)
    z = 0.011
    # arched leaf-cloak shroud silhouette
    leaf_pts = [(0, 0.068), (0.038, 0.032), (0.048, -0.018), (0.022, -0.056), (0, -0.066), (-0.022, -0.056), (-0.048, -0.018), (-0.038, 0.032)]
    it.add(plate(leaf_pts, 0.0045, at=(0, 0, z - 0.002), bevel=0.002), m['grove_gem'])
    # central rib + curving protective vine arcs
    it.add(tube([(0, -0.06, z + 0.003), (0, 0.0, z + 0.004), (0, 0.06, z + 0.003)], [0.0035, 0.0048, 0.0025], seg=6), m['grove_gold'])
    for s in (-1, 1):
        it.add(
            tube(
                [(0, -0.054, z + 0.003), (s * 0.036, -0.02, z + 0.004), (s * 0.038, 0.026, z + 0.003), (0, 0.062, z + 0.003)],
                [0.003, 0.0045, 0.004, 0.0025],
                seg=6,
            ),
            m['grove_glow'],
        )
        for y in (-0.016, 0.016):
            it.add(limb((0, y - 0.01, z + 0.003), (s * 0.026, y + 0.014, z + 0.003), 0.0028, 0.0018, seg=6), m['grove_leaf'])
    return it


def sigil_renewal(m):
    it = SpellArt('renewal-sigil')
    medallion(it, m, m['gold'], m['grove_glow'], seed=12)
    z = 0.011
    # concentric golden halo ring framing the crown
    it.add(ring((0, 0.014, z), 0.052, 0.0034, rot=(math.pi / 2, 0, 0), seg=48, rseg=6), m['grove_gold'])
    # dark trunk & 3 sprouting branches
    it.add(tube([(0, -0.056, z + 0.001), (0, -0.016, z + 0.002), (0, 0.024, z + 0.002)], [0.009, 0.0065, 0.004], seg=8), m['dark_wood'])
    for s in (-1, 1):
        it.add(tube([(0, -0.014, z + 0.002), (s * 0.018, 0.006, z + 0.002), (s * 0.028, 0.024, z + 0.002)], [0.0045, 0.0032, 0.002], seg=6), m['dark_wood'])
        it.add(ball((s * 0.027, 0.026, z + 0.003), 0.012, sq=(1.1, 0.85, 0.6)), m['grove_glow'])
        it.add(ball((s * 0.018, -0.052, z + 0.002), 0.005, sq=(1.4, 0.6, 0.6)), m['grove_leaf'])
    it.add(ball((0, 0.036, z + 0.004), 0.016, sq=(1.15, 0.9, 0.65)), m['grove_leaf'])
    it.add(ball((0, 0.036, z + 0.006), 0.0085, sq=(1, 1, 0.6)), m['grove_gold'])
    return it


def sigil_coalfield(m):
    it = SpellArt('coalfield-sigil')
    medallion(it, m, m['bronze'], m['ember_deep'], seed=13)
    z = 0.011
    # a bed of split coals, the hottest in the middle
    for i, (x, y, r, k) in enumerate((
        (0.0, -0.022, 0.021, 'ember_core'), (-0.036, -0.03, 0.017, 'ember_glow'), (0.037, -0.028, 0.018, 'ember_glow'),
        (-0.018, -0.052, 0.014, 'ember_amber'), (0.02, -0.053, 0.014, 'ember_amber'), (-0.058, -0.01, 0.011, 'ember_deep'), (0.058, -0.008, 0.011, 'ember_deep'),
    )):
        n = 5 + i % 2
        pts = [(math.cos(a / n * math.tau + i) * r, math.sin(a / n * math.tau + i) * r * 0.8) for a in range(n)]
        it.add(plate(pts, 0.007, at=(x, y, z), bevel=0.0025), m[k])
    # three licks of flame over it
    for x, h, k in ((-0.03, 0.04, 'ember_glow'), (0.0, 0.066, 'ember_amber'), (0.031, 0.036, 'ember_glow')):
        it.add(tube([(x, 0.004, z), (x - 0.007, h * 0.45, z + 0.002), (x + 0.004, h, z + 0.001)], [0.0085, 0.0065, 0.0012], seg=8), m[k])
    return it


def sigil_rallying_blaze(m):
    it = SpellArt('rallying_blaze-sigil')
    medallion(it, m, m['gold'], m['ember_deep'], seed=14)
    z = 0.011
    # a war banner of flame on its pole
    it.add(limb((-0.03, -0.068, z), (-0.03, 0.064, z), 0.0042, 0.0042, seg=8), m['bronze'])
    it.add(ball((-0.03, 0.068, z + 0.001), 0.0075), m['gold'])
    it.add(plate([(-0.026, 0.056), (0.012, 0.062), (0.056, 0.05), (0.036, 0.03), (0.058, 0.004), (0.014, 0.01), (-0.026, 0.0)], 0.005, at=(0, 0, z), bevel=0.0016), m['ember_glow'])
    it.add(plate([(-0.024, 0.043), (0.008, 0.047), (0.03, 0.03), (0.008, 0.02), (-0.024, 0.014)], 0.005, at=(0, 0, z + 0.004), bevel=0.0014), m['ember_core'])
    # the company's three sparks beneath
    for x, y in ((-0.002, -0.034), (0.026, -0.026), (0.05, -0.03)):
        it.add(ball((x, y, z + 0.001), 0.0068, sq=(1, 1, 0.65)), m['ember_amber'])
    return it


def sigil_frost_wave(m):
    it = SpellArt('frost_wave-sigil')
    medallion(it, m, m['silver'], m['frost_deep'], seed=15)
    z = 0.011
    it.add(ball((0, 0, z + 0.002), 0.012, sq=(1, 1, 0.6)), m['frost_core'])
    it.add(ring((0, 0, z), 0.028, 0.0034, rot=(math.pi / 2, 0, 0), seg=40, rseg=6), m['frost_core'])
    it.add(ring((0, 0, z), 0.048, 0.0028, rot=(math.pi / 2, 0, 0), seg=48, rseg=6), m['frost_glow'])
    # a crown of ice thrown outwards
    for i in range(10):
        r = 0.076 if i % 2 == 0 else 0.066
        it.add(plate([(-0.007, 0.05), (0.007, 0.05), (0.0, r)], 0.006, at=(0, 0, z + 0.001), rot=(0, 0, i / 10 * math.tau), bevel=0.0014), m['frost_glow'] if i % 2 else m['frost_core'])
    return it


def sigil_brittle(m):
    it = SpellArt('brittle-sigil')
    medallion(it, m, m['silver'], m['frost_deep'], seed=16)
    z = 0.011
    # a shield split in two by a jagged crack
    left = [(-0.006, 0.056), (-0.048, 0.046), (-0.046, -0.004), (-0.012, -0.056), (-0.018, -0.03), (-0.004, -0.012), (-0.016, 0.012), (-0.002, 0.03)]
    right = [(0.008, 0.052), (0.048, 0.042), (0.048, -0.008), (0.006, -0.062), (-0.004, -0.034), (0.012, -0.014), (0.0, 0.01), (0.014, 0.028)]
    it.add(plate(left[::-1], 0.006, at=(-0.006, 0.002, z), rot=(0, 0, 0.07), bevel=0.0018), m['frost_deep'])
    it.add(plate(right, 0.006, at=(0.006, -0.002, z), rot=(0, 0, -0.07), bevel=0.0018), m['frost_deep'])
    crack = [(0.003, 0.072), (0.007, 0.03), (-0.008, 0.011), (0.004, -0.013), (-0.01, -0.032), (-0.002, -0.07)]
    for a, b in zip(crack, crack[1:]):
        it.add(limb((*a, z + 0.004), (*b, z + 0.004), 0.0036, 0.0036, seg=6), m['frost_core'])
    for x, y in ((-0.062, 0.022), (0.064, 0.014), (0.036, -0.046)):
        it.add(plate([(-0.006, 0), (0.002, 0.009), (0.006, -0.005)], 0.004, at=(x, y, z), bevel=0.001), m['frost_glow'])
    return it


def sigil_tempest(m):
    it = SpellArt('tempest-sigil')
    medallion(it, m, m['silver'], m['storm_blue'], seed=17)
    z = 0.011
    # a low cloud and the three bolts it lets fall
    for x, y, r in ((-0.034, 0.034, 0.018), (-0.008, 0.044, 0.023), (0.022, 0.04, 0.02), (0.042, 0.03, 0.014)):
        it.add(ball((x, y, z), r, sq=(1.15, 0.85, 0.35)), m['storm_glow'])
    for x, l, k in ((-0.034, 0.05, 'storm_blue'), (0.002, 0.078, 'storm_core'), (0.036, 0.05, 'storm_blue')):
        pts = [(x + 0.006, 0.018), (x - 0.008, 0.018 - l * 0.42), (x + 0.006, 0.018 - l * 0.5), (x - 0.006, 0.018 - l)]
        for a, b in zip(pts, pts[1:]):
            it.add(limb((*a, z + 0.003), (*b, z + 0.003), 0.0042, 0.0034, seg=6), m[k])
    return it


def sigil_stormstep(m):
    it = SpellArt('stormstep-sigil')
    medallion(it, m, m['silver'], m['storm_blue'], seed=18)
    z = 0.011
    # from the ring left behind, one jagged leap to the ring ahead
    it.add(ring((-0.042, -0.036, z), 0.019, 0.0026, rot=(math.pi / 2, 0, 0), seg=28, rseg=6), m['storm_blue'])
    it.add(ring((0.04, 0.036, z), 0.025, 0.0036, rot=(math.pi / 2, 0, 0), seg=32, rseg=6), m['storm_glow'])
    it.add(ball((0.04, 0.036, z + 0.002), 0.0115, sq=(1, 1, 0.65)), m['storm_core'])
    leap = [(-0.042, -0.036), (-0.03, 0.012), (-0.008, -0.004), (0.004, 0.046), (0.04, 0.036)]
    for a, b in zip(leap, leap[1:]):
        it.add(limb((*a, z + 0.003), (*b, z + 0.003), 0.0044, 0.0044, seg=6), m['storm_core'])
    for x, y in ((0.012, -0.04), (0.034, -0.022), (-0.014, -0.058)):
        it.add(ball((x, y, z + 0.001), 0.004, sq=(1, 1, 0.6)), m['storm_glow'])
    return it


def sigil_bramble_lash(m):
    it = SpellArt('bramble_lash-sigil')
    medallion(it, m, m['bronze'], m['grove_deep'], seed=19)
    z = 0.011
    # a thorned vine curling round on itself like a cracked whip
    pts = [(-0.056, -0.052), (-0.012, -0.05), (0.038, -0.03), (0.05, 0.014), (0.022, 0.046), (-0.018, 0.04), (-0.028, 0.008), (-0.004, -0.008)]
    it.add(tube([(*p, z + 0.002) for p in pts], [0.0085, 0.0082, 0.0076, 0.0068, 0.006, 0.005, 0.004, 0.0015], seg=8, samples=30), m['grove_glow'])
    for x, y, a in ((-0.02, -0.056, 2.9), (0.02, -0.046, 3.5), (0.052, -0.012, 4.6), (0.044, 0.036, 5.4), (0.002, 0.052, 6.2), (-0.032, 0.028, 1.3), (0.028, -0.026, 0.4), (0.034, 0.014, 1.5)):
        it.add(plate([(-0.0055, 0), (0.0055, 0), (0.0, 0.0165)], 0.005, at=(x, y, z + 0.001), rot=(0, 0, a), bevel=0.001), m['grove_leaf'])
    it.add(ball((-0.056, -0.052, z + 0.002), 0.0105, sq=(1, 1, 0.65)), m['grove_gold'])
    return it


def sigil_purify(m):
    it = SpellArt('purify-sigil')
    medallion(it, m, m['gold'], m['grove_deep'], seed=20)
    z = 0.011
    # a clear drop between two leaves, light above it
    drop = [(0, 0.05), (0.013, 0.022), (0.023, -0.002), (0.02, -0.022), (0, -0.032), (-0.02, -0.022), (-0.023, -0.002), (-0.013, 0.022)]
    it.add(plate(drop, 0.008, at=(0, 0.004, z), bevel=0.003), m['grove_gold'])
    for s in (-1, 1):
        leaf = [(s * 0.004, -0.058), (s * 0.034, -0.05), (s * 0.06, -0.016), (s * 0.056, 0.012), (s * 0.034, -0.014)]
        it.add(plate(leaf if s > 0 else leaf[::-1], 0.005, at=(0, 0, z), bevel=0.0018), m['grove_glow'])
        it.add(limb((s * 0.034, 0.05, z), (s * 0.046, 0.062, z), 0.003, 0.0016, seg=6), m['grove_leaf'])
        it.add(limb((s * 0.034, 0.034, z), (s * 0.052, 0.036, z), 0.003, 0.0016, seg=6), m['grove_leaf'])
    it.add(limb((0, 0.062, z), (0, 0.077, z), 0.003, 0.0016, seg=6), m['grove_leaf'])
    return it


# ---------------------------------------------------------------- 12 SCULPTED builders

def sculpted_cinder_bolt(m):
    it = SpellArt('cinder_bolt-sculpted')
    # Diagonal streaking meteor core with cracked cinder crust + rich molten flame tail
    core_pos = (0.048, 0.048, 0.0)
    crust = ball(core_pos, 0.056, sq=(1.1, 0.92, 0.92), sub=4)
    kit.noise_displace(crust, 0.017, 0.014, seed=21)
    it.add(crust, m['cinder'])
    it.add(ball(core_pos, 0.055, sq=(1.08, 0.9, 0.9), sub=3), m['ember_glow'])
    it.add(ball((0.056, 0.056, 0.018), 0.028, sq=(1.0, 0.9, 0.9), sub=2), m['ember_core'])
    # curving sculpted flame ribbons trailing down-left
    ribbons = [
        ([(-0.115, -0.11, 0.0), (-0.075, -0.042, 0.016), (-0.02, -0.028, 0.004), (0.028, 0.024, 0.01), (0.055, 0.052, 0.0)], [0.003, 0.016, 0.026, 0.032, 0.022], 'ember_glow'),
        ([(-0.095, -0.025, -0.008), (-0.055, 0.016, 0.02), (-0.012, 0.01, 0.018), (0.025, 0.038, 0.012), (0.05, 0.052, 0.006)], [0.0025, 0.011, 0.018, 0.02, 0.012], 'ember_amber'),
        ([(-0.022, -0.102, 0.012), (0.014, -0.055, -0.018), (0.012, -0.004, -0.012), (0.048, 0.038, -0.004)], [0.0025, 0.012, 0.019, 0.014], 'ember_deep'),
    ]
    for pts, rads, mk in ribbons:
        it.add(tube(pts, rads, seg=10, samples=18), m[mk])
    # orbiting cinder sparks
    for p, r, mk in (
        ((-0.078, 0.032, 0.026), 0.011, 'ember_amber'),
        ((0.03, -0.075, 0.028), 0.009, 'ember_glow'),
        ((-0.092, -0.072, -0.018), 0.012, 'ember_deep'),
        ((0.096, 0.088, 0.01), 0.008, 'ember_core'),
    ):
        it.add(ball(p, r), m[mk])
    return it


def sculpted_ember_burst(m):
    it = SpellArt('ember_burst-sculpted')
    # fractured volcanic sphere with lots of molten magma bursting through + shockwave ring
    crust = ball((0, 0, 0), 0.075, sub=4)
    kit.noise_displace(crust, 0.022, 0.016, seed=22)
    it.add(crust, m['cinder'])
    it.add(ball((0, 0, 0), 0.073, sub=3), m['ember_glow'])
    it.add(ball((0, 0, 0.022), 0.036, sub=2), m['ember_core'])
    it.add(ring((0, 0, 0), 0.118, 0.009, rot=(math.pi / 2.4, 0.25, 0.2), seg=56, rseg=10), m['ember_glow'])
    it.add(ring((0, 0, 0), 0.132, 0.0045, rot=(math.pi / 1.9, -0.35, -0.2), seg=56, rseg=8), m['ember_amber'])
    # radial flame spikes
    for i in range(10):
        a = i / 10 * math.pi * 2
        z_ang = math.sin(i * 1.7) * 0.45
        dx = math.cos(a) * math.cos(z_ang)
        dy = math.sin(a) * math.cos(z_ang)
        dz = math.sin(z_ang)
        it.add(
            tube(
                [(dx * 0.058, dy * 0.058, dz * 0.058), (dx * 0.096, dy * 0.096, dz * 0.096), (dx * 0.135, dy * 0.135, dz * 0.135)],
                [0.016, 0.01, 0.002],
                seg=8,
            ),
            m['ember_amber'] if i % 2 == 0 else m['ember_deep'],
        )
    return it


def sculpted_kindle(m):
    it = SpellArt('kindle-sculpted')
    # forged dark-iron sword igniting in helical amber flames
    it.add(limb((0, -0.135, 0), (0, -0.068, 0), 0.011, 0.011, seg=12), m['dark_leather'])
    for i in range(5):
        it.add(ring((0, -0.125 + i * 0.013, 0), 0.012, 0.0024, seg=14, rseg=6), m['gold'])
    it.add(ball((0, -0.145, 0), 0.017, sq=(1, 0.85, 0.8)), m['gold'], 1)
    it.add(tube([(-0.062, -0.052, 0), (-0.03, -0.062, 0), (0, -0.064, 0), (0.03, -0.062, 0), (0.062, -0.052, 0)], [0.006, 0.009, 0.011, 0.009, 0.006], seg=10), m['gold'])
    it.add(blade((0, -0.056, 0), (0, 0.145, 0), 0.038, 0.011, taper=0.82, point=0.2), m['steel'])
    # blazing edge halo + helical flame ribbon
    for s in (-1, 1):
        pts = []
        rads = []
        for i in range(18):
            t = i / 17.0
            a = t * math.pi * 2.4 + (0 if s > 0 else math.pi)
            r = 0.032 + 0.014 * math.sin(t * math.pi)
            pts.append((math.cos(a) * r, -0.04 + t * 0.19, math.sin(a) * r))
            rads.append(0.0095 * math.sin(t * math.pi) + 0.0025)
        it.add(tube(pts, rads, seg=8, samples=20), m['ember_glow'] if s > 0 else m['ember_amber'])
    it.add(ball((0, 0.142, 0), 0.018, sq=(0.9, 1.35, 0.9)), m['ember_core'])
    for p, r in (((-0.045, 0.09, 0.02), 0.009), ((0.048, 0.04, -0.02), 0.008), ((0.02, 0.17, 0.01), 0.007)):
        it.add(ball(p, r), m['ember_core'])
    return it


def sculpted_rime_lance(m):
    it = SpellArt('rime_lance-sculpted')
    # jagged translucent ice spear angled diagonally with orbiting crystal shards
    pts = [(-0.115, -0.115, 0), (-0.02, -0.02, 0), (0.04, 0.04, 0), (0.125, 0.125, 0)]
    it.add(tube(pts, [0.006, 0.016, 0.034, 0.001], seg=6), m['ice_gem'])
    it.add(tube([(-0.08, -0.08, 0), (0.035, 0.035, 0), (0.095, 0.095, 0)], [0.003, 0.012, 0.002], seg=6), m['frost_core'])
    # silver collar near midpoint
    it.add(ring((-0.01, -0.01, 0), 0.026, 0.005, rot=(math.pi / 4, math.pi / 4, 0), seg=18, rseg=8), m['silver'])
    # secondary jagged crystal fins
    fins = [
        ((0.025, 0.025, 0), (-0.015, 0.072, 0.018), 0.016),
        ((0.025, 0.025, 0), (0.072, -0.015, -0.018), 0.016),
        ((-0.03, -0.03, 0), (-0.075, 0.018, -0.016), 0.011),
        ((-0.03, -0.03, 0), (0.018, -0.075, 0.016), 0.011),
    ]
    for a, b, r in fins:
        it.add(tube([a, b], [r, 0.001], seg=5), m['ice_gem'])
    for p, r in (((-0.06, 0.055, 0.03), 0.01), ((0.06, -0.055, 0.025), 0.009), ((0.095, 0.05, -0.025), 0.008)):
        it.add(ball(p, r, sq=(0.7, 1.3, 0.7)), m['frost_glow'])
    return it


def sculpted_frostbind(m):
    it = SpellArt('frostbind-sculpted')
    # dark rune core bound in interlocking forged-iron chains and pierced by ice spikes
    core = ball((0, 0, 0), 0.062, sub=3)
    kit.noise_displace(core, 0.01, 0.01, seed=25)
    it.add(core, m['dark_stone'])
    it.add(ball((0, 0, 0), 0.048, sub=2), m['frost_core'])
    # interlocking iron chains wrapping the core
    it.add(ring((0, 0, 0), 0.072, 0.011, rot=(0.45, 0.2, 0.3), seg=32, rseg=8), m['iron'])
    it.add(ring((0, 0, 0), 0.074, 0.011, rot=(-0.6, 0.75, -0.25), seg=32, rseg=8), m['blackiron'])
    it.add(ring((0, 0, 0), 0.073, 0.01, rot=(1.35, -0.25, 0.65), seg=32, rseg=8), m['iron'])
    # outward jagged ice crystal spikes
    for i in range(8):
        a = i / 8 * math.pi * 2 + 0.2
        elev = 0.38 if i % 2 == 0 else -0.38
        dx = math.cos(a) * math.cos(elev)
        dy = math.sin(a) * math.cos(elev)
        dz = math.sin(elev)
        it.add(tube([(dx * 0.045, dy * 0.045, dz * 0.045), (dx * 0.125, dy * 0.125, dz * 0.125)], [0.017, 0.001], seg=5), m['ice_gem'])
    return it


def sculpted_glacial_ward(m):
    it = SpellArt('glacial_ward-sculpted')
    # faceted 3D hexagonal translucent glacial shield framed in silver-iron brackets
    hex_outer = [(math.cos(i / 6 * math.pi * 2 + math.pi / 6) * 0.112, math.sin(i / 6 * math.pi * 2 + math.pi / 6) * 0.118) for i in range(6)]
    it.add(plate(hex_outer, 0.022, bevel=0.007, bseg=2), m['ice_gem'])
    # silver-iron beveled rim segments & corner clasps
    for i in range(6):
        a = hex_outer[i]
        b = hex_outer[(i + 1) % 6]
        it.add(limb((a[0], a[1], 0), (b[0], b[1], 0), 0.0095, 0.0095, seg=8), m['silver'])
        it.add(ball((a[0], a[1], 0), 0.015), m['iron'])
    # glowing snowflake core embedded inside the front face
    for i in range(3):
        a = i / 3 * math.pi
        it.add(limb((-math.cos(a) * 0.058, -math.sin(a) * 0.058, 0.014), (math.cos(a) * 0.058, math.sin(a) * 0.058, 0.014), 0.006, 0.006, seg=6), m['frost_core'])
    it.add(ball((0, 0, 0.018), 0.022, sq=(1, 1, 0.6)), m['frost_core'])
    it.add(ring((0, 0, 0.015), 0.044, 0.004, rot=(math.pi / 2, 0, 0), seg=36, rseg=6), m['frost_glow'])
    return it


def sculpted_chain_lightning(m):
    it = SpellArt('chain_lightning-sculpted')
    # three floating blackened-iron & violet-crystal conduits linked by 3D jagged lightning arcs
    nodes = [(-0.088, -0.068, 0.015), (0.088, -0.042, -0.015), (0.0, 0.095, 0.0)]
    for nx, ny, nz in nodes:
        it.add(ball((nx, ny, nz), 0.028, sub=2), m['storm_gem'])
        it.add(ball((nx, ny, nz), 0.017, sub=2), m['storm_core'])
        it.add(ring((nx, ny, nz), 0.036, 0.0055, rot=(math.pi / 2.2, nx * 4, ny * 3), seg=24, rseg=6), m['blackiron'])
    arcs = [
        [(-0.088, -0.068, 0.015), (-0.04, -0.032, 0.03), (-0.01, -0.072, -0.01), (0.038, -0.03, 0.018), (0.088, -0.042, -0.015)],
        [(0.088, -0.042, -0.015), (0.04, 0.012, 0.026), (0.062, 0.046, -0.018), (0.022, 0.068, 0.016), (0.0, 0.095, 0.0)],
        [(-0.088, -0.068, 0.015), (-0.056, -0.002, -0.02), (-0.068, 0.038, 0.022), (-0.025, 0.062, -0.012), (0.0, 0.095, 0.0)],
    ]
    for arc in arcs:
        for i in range(len(arc) - 1):
            it.add(limb(arc[i], arc[i + 1], 0.0075, 0.0075, seg=6), m['storm_core'] if i % 2 == 0 else m['storm_glow'])
    return it


def sculpted_gale(m):
    it = SpellArt('gale-sculpted')
    # 3D spiraling cyclone funnel of sweeping wind ribbons + crackling violet sparks
    for arm in range(3):
        base_a = arm / 3 * math.pi * 2
        pts = []
        rads = []
        for i in range(24):
            t = i / 23.0
            a = base_a + t * 4.4
            r = 0.024 + t * 0.096
            y = -0.105 + t * 0.215
            pts.append((math.cos(a) * r, y, math.sin(a) * r))
            rads.append(0.005 + 0.011 * math.sin(t * math.pi))
        mk = 'storm_core' if arm == 0 else 'storm_glow' if arm == 1 else 'storm_gem'
        it.add(tube(pts, rads, seg=8, samples=26), m[mk])
    # inner swirling core & silver base
    it.add(tube([(0, -0.1, 0), (0.012, -0.02, -0.008), (-0.01, 0.06, 0.01), (0, 0.11, 0)], [0.004, 0.015, 0.026, 0.006], seg=10), m['storm_blue'])
    for p, r in (((-0.08, 0.06, 0.05), 0.009), ((0.09, 0.02, -0.04), 0.009), ((0.02, 0.1, 0.06), 0.008)):
        it.add(ball(p, r), m['storm_core'])
    return it


def sculpted_tailwind(m):
    it = SpellArt('tailwind-sculpted')
    # pair of swept sculpted silver-and-violet arcane wind wings with speed arcs
    for s in (-1, 1):
        # silver wing spine
        spine = [(0, -0.045, 0), (s * 0.048, -0.012, 0.008), (s * 0.096, 0.045, 0.005), (s * 0.125, 0.095, -0.006)]
        it.add(tube(spine, [0.012, 0.011, 0.008, 0.0025], seg=8), m['silver'])
        # 4 swept glowing wind feathers per wing
        for f in range(4):
            t = 0.25 + f * 0.22
            fx = s * (0.032 + f * 0.026)
            fy = -0.032 + f * 0.03
            flen = 0.065 + (3 - f) * 0.012
            it.add(
                tube(
                    [(fx, fy, 0.004), (fx + s * flen * 0.35, fy - 0.018, 0.002), (fx + s * flen * 0.18, fy - flen * 0.85, -0.008)],
                    [0.012, 0.014, 0.002],
                    seg=6,
                ),
                m['storm_glow'] if f % 2 == 0 else m['storm_gem'],
            )
    # central silver wind clasp + glowing gem
    it.add(ball((0, -0.04, 0.008), 0.024, sq=(0.9, 1.35, 0.8)), m['silver'])
    it.add(ball((0, -0.035, 0.02), 0.013, sq=(0.8, 1.2, 0.7)), m['storm_core'])
    # sweeping forward speed ring
    it.add(ring((0, 0.01, 0), 0.115, 0.004, rot=(math.pi / 2.6, 0, 0), seg=48, rseg=6), m['storm_core'])
    return it


def sculpted_mending_bloom(m):
    it = SpellArt('mending_bloom-sculpted')
    # gnarled dark-wood base cradle + layered 3D emerald blossom + radiant golden core
    for i in range(4):
        a = i / 4 * math.pi * 2 + 0.4
        it.add(
            tube(
                [(0, -0.088, 0), (math.cos(a) * 0.038, -0.075, math.sin(a) * 0.038), (math.cos(a) * 0.076, -0.092, math.sin(a) * 0.076)],
                [0.012, 0.0085, 0.003],
                seg=7,
            ),
            m['dark_wood'],
        )
    # outer petals
    for i in range(6):
        a = i / 6 * math.pi * 2
        p = plate([(0, 0), (0.028, 0.038), (0.022, 0.088), (0, 0.112), (-0.022, 0.088), (-0.028, 0.038)], 0.009, bevel=0.003)
        p.rotation_euler = Euler((0.92, 0, a), 'XYZ')
        p.location = Vector((0, 0, -0.045))
        it.add(p, m['leaf'])
    # inner luminous petals
    for i in range(6):
        a = i / 6 * math.pi * 2 + math.pi / 6
        p = plate([(0, 0), (0.022, 0.03), (0.016, 0.068), (0, 0.086), (-0.016, 0.068), (-0.022, 0.03)], 0.007, bevel=0.0025)
        p.rotation_euler = Euler((0.55, 0, a), 'XYZ')
        p.location = Vector((0, 0, -0.035))
        it.add(p, m['petal'])
    # golden pollen heart + rising healing motes
    it.add(ball((0, 0.0, 0.0), 0.03, sub=2), m['grove_gold'])
    for p, r in (((-0.028, 0.068, 0.02), 0.0085), ((0.032, 0.082, -0.012), 0.0075), ((0.0, 0.105, 0.01), 0.009), ((0.052, 0.048, 0.03), 0.0065)):
        it.add(ball(p, r), m['grove_gold'])
    return it


def sculpted_verdant_veil(m):
    it = SpellArt('verdant_veil-sculpted')
    # translucent emerald leaf-cloak shroud wrapped with living spiraling vines
    cloak = lathe(
        [(0.0, -0.115), (0.058, -0.102), (0.082, -0.045), (0.068, 0.028), (0.044, 0.082), (0.018, 0.118), (0.0, 0.125)],
        c=(0, 0, 0),
        seg=28,
        sq=0.68,
    )
    kit.noise_displace(cloak, 0.008, 0.01, seed=31)
    it.add(cloak, m['grove_gem'])
    # inner radiant core glow
    it.add(ball((0, -0.005, 0), 0.042, sq=(0.8, 1.35, 0.65), sub=2), m['grove_glow'])
    # intertwined living dark-wood vines
    for s in (-1, 1):
        pts = []
        rads = []
        for i in range(20):
            t = i / 19.0
            a = t * math.pi * 2.2 + (0 if s > 0 else math.pi)
            r = 0.072 * math.sin(t * math.pi * 0.85 + 0.2) + 0.012
            pts.append((math.cos(a) * r, -0.1 + t * 0.21, math.sin(a) * r * 0.72))
            rads.append(0.008 * (1 - 0.5 * t) + 0.0025)
        it.add(tube(pts, rads, seg=7, samples=20), m['dark_wood'])
    # glowing leaf accents along the shroud
    for p, rot_e in (
        ((-0.075, 0.01, 0.03), (0.2, 0.3, 0.5)),
        ((0.078, -0.02, 0.025), (0.1, -0.3, -0.6)),
        ((-0.05, 0.072, 0.02), (0.3, 0.1, 0.8)),
        ((0.052, 0.068, 0.022), (0.3, -0.1, -0.8)),
    ):
        it.add(ball(p, 0.016, sq=(0.6, 1.45, 0.35)), m['grove_leaf'])
    return it


def sculpted_renewal(m):
    it = SpellArt('renewal-sculpted')
    # miniature ancient gnarled tree crown framed inside a radiant golden halo ring
    it.add(ring((0, 0.015, 0), 0.118, 0.0075, rot=(math.pi / 2, 0, 0), seg=56, rseg=8), m['grove_gold'])
    it.add(ring((0, 0.015, 0), 0.104, 0.0032, rot=(math.pi / 2, 0, 0), seg=56, rseg=6), m['grove_glow'])
    # gnarled trunk & roots
    it.add(tube([(0, -0.095, 0), (-0.006, -0.04, 0.004), (0.004, 0.02, 0)], [0.022, 0.016, 0.01], seg=10), m['dark_wood'])
    for i in range(4):
        a = i / 4 * math.pi * 2 + 0.35
        it.add(
            tube(
                [(0, -0.072, 0), (math.cos(a) * 0.045, -0.088, math.sin(a) * 0.045), (math.cos(a) * 0.078, -0.094, math.sin(a) * 0.078)],
                [0.011, 0.007, 0.0025],
                seg=7,
            ),
            m['dark_wood'],
        )
    # 3 spreading branches + luminous emerald canopy clusters
    clusters = [
        ((0, 0.056, 0.004), 0.046, 'leaf'),
        ((-0.052, 0.032, 0.006), 0.034, 'grove_glow'),
        ((0.052, 0.032, -0.004), 0.034, 'grove_leaf'),
        ((-0.028, 0.072, -0.018), 0.028, 'petal'),
        ((0.028, 0.072, 0.016), 0.028, 'petal'),
    ]
    for pos, r, mk in clusters:
        c = ball(pos, r, sq=(1.15, 0.82, 0.9), sub=3)
        kit.noise_displace(c, 0.008, 0.01, seed=32)
        it.add(c, m[mk])
    it.add(ball((0, 0.042, 0.028), 0.018), m['grove_gold'])
    return it


def painted_face_mat(name, img_path):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    b = mats.principled(m)
    uv = nt.nodes.new('ShaderNodeUVMap')
    uv.uv_map = 'SpellUV'
    tex = nt.nodes.new('ShaderNodeTexImage')
    img = bpy.data.images.load(img_path, check_existing=True)
    print(f'[spells] loaded {img_path}: {img.size[0]}x{img.size[1]}')
    tex.image = img
    tex.extension = 'EXTEND'
    nt.links.new(uv.outputs['UV'], tex.inputs['Vector'])
    nt.links.new(tex.outputs['Color'], b.inputs['Base Color'])
    for key in ('Emission Color', 'Emission'):
        if key in b.inputs:
            nt.links.new(tex.outputs['Color'], b.inputs[key])
            break
    b.inputs['Emission Strength'].default_value = 1.25
    b.inputs['Roughness'].default_value = 0.28
    if 'Coat Weight' in b.inputs:
        b.inputs['Coat Weight'].default_value = 0.35
    if 'Coat Roughness' in b.inputs:
        b.inputs['Coat Roughness'].default_value = 0.14
    return m


def painted_disc(name, R_face=0.089, z=0.0102, seg=64, zoom=0.92):
    bm = bmesh.new()
    uv_layer = bm.loops.layers.uv.new('SpellUV')
    centre = bm.verts.new(V((0.0, 0.0, z)))
    rim = [
        bm.verts.new(V((math.cos(i / seg * math.pi * 2) * R_face, math.sin(i / seg * math.pi * 2) * R_face, z)))
        for i in range(seg)
    ]
    for i in range(seg):
        v1 = rim[i]
        v2 = rim[(i + 1) % seg]
        f = bm.faces.new((centre, v1, v2))
        f.smooth = False
        for loop in f.loops:
            vx, _, vz = loop.vert.co
            u = 0.5 + (vx / (2.0 * R_face)) * zoom
            v = 0.5 + (vz / (2.0 * R_face)) * zoom
            loop[uv_layer].uv = (u, v)
    return obj_from_bm(bm, name)


PAINTED_TRIM = {
    'cinder_bolt': ('bronze', 'ember_deep', 41),
    'ember_burst': ('bronze', 'ember_deep', 42),
    'kindle': ('gold', 'ember_deep', 43),
    'rime_lance': ('silver', 'frost_deep', 44),
    'frostbind': ('silver', 'frost_deep', 45),
    'glacial_ward': ('silver', 'frost_deep', 46),
    'chain_lightning': ('silver', 'storm_blue', 47),
    'gale': ('silver', 'storm_blue', 48),
    'tailwind': ('silver', 'storm_blue', 49),
    'mending_bloom': ('gold', 'grove_deep', 50),
    'verdant_veil': ('bronze', 'grove_deep', 51),
    'renewal': ('gold', 'grove_glow', 52),
}


def build_painted_medallion(spell_id, m):
    trim_key, ring_key, seed = PAINTED_TRIM[spell_id]
    img_path = os.path.join(OUT, f'{spell_id}-painted.webp')
    it = SpellArt(f'{spell_id}-painted_medallion')
    medallion(it, m, m[trim_key], glow_ring_mat=None, seed=seed)
    disc = painted_disc(f'{spell_id}-paint-disc', R_face=0.089, z=0.0102, seg=64, zoom=0.92)
    disc.data.materials.clear()
    disc.data.materials.append(painted_face_mat(f'{spell_id}_paint_mat', img_path))
    it.parts.append(disc)
    # recessed fillet ring framing the inset painting inside the hammered rim
    it.add(ring((0, 0, 0.0106), 0.089, 0.0022, rot=(math.pi / 2, 0, 0), seg=64, rseg=8), m[ring_key])
    return it


# ---------------------------------------------------------------- registry

BUILD = {
    'cinder_bolt-sigil': (sigil_cinder_bolt, (0.08, -0.28, 0.0), 0.85),
    'ember_burst-sigil': (sigil_ember_burst, (0.08, -0.28, 0.0), 0.85),
    'kindle-sigil': (sigil_kindle, (0.08, -0.28, 0.0), 0.85),
    'rime_lance-sigil': (sigil_rime_lance, (0.08, -0.28, 0.0), 0.85),
    'frostbind-sigil': (sigil_frostbind, (0.08, -0.28, 0.0), 0.85),
    'glacial_ward-sigil': (sigil_glacial_ward, (0.08, -0.28, 0.0), 0.85),
    'chain_lightning-sigil': (sigil_chain_lightning, (0.08, -0.28, 0.0), 0.85),
    'gale-sigil': (sigil_gale, (0.08, -0.28, 0.0), 0.85),
    'tailwind-sigil': (sigil_tailwind, (0.08, -0.28, 0.0), 0.85),
    'mending_bloom-sigil': (sigil_mending_bloom, (0.08, -0.28, 0.0), 0.85),
    'verdant_veil-sigil': (sigil_verdant_veil, (0.08, -0.28, 0.0), 0.85),
    'renewal-sigil': (sigil_renewal, (0.08, -0.28, 0.0), 0.85),
    'coalfield-sigil': (sigil_coalfield, (0.08, -0.28, 0.0), 0.85),
    'rallying_blaze-sigil': (sigil_rallying_blaze, (0.08, -0.28, 0.0), 0.85),
    'frost_wave-sigil': (sigil_frost_wave, (0.08, -0.28, 0.0), 0.85),
    'brittle-sigil': (sigil_brittle, (0.08, -0.28, 0.0), 0.85),
    'tempest-sigil': (sigil_tempest, (0.08, -0.28, 0.0), 0.85),
    'stormstep-sigil': (sigil_stormstep, (0.08, -0.28, 0.0), 0.85),
    'bramble_lash-sigil': (sigil_bramble_lash, (0.08, -0.28, 0.0), 0.85),
    'purify-sigil': (sigil_purify, (0.08, -0.28, 0.0), 0.85),
    'cinder_bolt-sculpted': (sculpted_cinder_bolt, (0.12, -0.22, 0.0), 0.82),
    'ember_burst-sculpted': (sculpted_ember_burst, (0.14, 0.2, 0.0), 0.84),
    'kindle-sculpted': (sculpted_kindle, (0.08, 0.28, -0.32), 0.86),
    'rime_lance-sculpted': (sculpted_rime_lance, (0.12, -0.2, 0.0), 0.84),
    'frostbind-sculpted': (sculpted_frostbind, (0.18, 0.24, 0.0), 0.84),
    'glacial_ward-sculpted': (sculpted_glacial_ward, (0.08, -0.32, 0.0), 0.84),
    'chain_lightning-sculpted': (sculpted_chain_lightning, (0.08, -0.18, 0.0), 0.84),
    'gale-sculpted': (sculpted_gale, (0.12, 0.2, 0.0), 0.84),
    'tailwind-sculpted': (sculpted_tailwind, (0.04, -0.18, 0.0), 0.88),
    'mending_bloom-sculpted': (sculpted_mending_bloom, (0.38, 0.22, 0.0), 0.84),
    'verdant_veil-sculpted': (sculpted_verdant_veil, (0.08, -0.24, 0.0), 0.86),
    'renewal-sculpted': (sculpted_renewal, (0.08, -0.22, 0.0), 0.84),
}


# ---------------------------------------------------------------- render stage

def stage():
    scene = cycles_scene(SAMPLES)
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
        bg.inputs[0].default_value = (0.14, 0.13, 0.12, 1)
        bg.inputs[1].default_value = 1.0
    # warm key, cool fill, ember rim matching blender/items.py
    for loc, energy, color in (
        ((1.5, -2.5, 3.5), 3.1, (1.0, 0.9, 0.78)),
        ((-2.5, -1.0, 1.5), 0.7, (0.62, 0.74, 1.0)),
        ((0.5, 3.0, 2.0), 2.1, (1.0, 0.62, 0.36)),
    ):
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
    bpy.context.view_layer.update()
    pts = [o.matrix_world @ Vector(c) for c in o.bound_box]
    lo = Vector([min(p[i] for p in pts) for i in range(3)])
    hi = Vector([max(p[i] for p in pts) for i in range(3)])
    centre = (lo + hi) / 2
    view = Vector((0.0, -1.0, 0.24)).normalized()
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
    painted_keys = [
        f'{sid}-painted_medallion'
        for sid in PAINTED_TRIM
        if os.path.exists(os.path.join(OUT, f'{sid}-painted.webp'))
    ]
    for sid in PAINTED_TRIM:
        p = os.path.join(OUT, f'{sid}-painted.webp')
        if os.path.exists(p):
            BUILD[f'{sid}-painted_medallion'] = ((lambda _sid=sid: (lambda mat_map: build_painted_medallion(_sid, mat_map)))(), (0.08, -0.28, 0.0), 0.85)

    if args == ['painted_medallions']:
        keys = painted_keys
    elif not args:
        keys = list(BUILD.keys())
    else:
        keys = args
    unknown = [k for k in keys if k not in BUILD]
    if unknown:
        raise SystemExit(f'[spells] unknown key(s): {", ".join(unknown)}')

    kit.reset_scene()
    mats.clear_cache()
    m = build_materials()

    scene, cam = stage()
    os.makedirs(OUT, exist_ok=True)
    scene.render.image_settings.file_format = 'WEBP'
    scene.render.image_settings.color_mode = 'RGBA'
    scene.render.image_settings.quality = 90

    for key in keys:
        fn, rot, fill = BUILD[key]
        print(f'[spells] building {key}')
        o = fn(m).join()
        o.rotation_euler = Euler(rot, 'XYZ')
        o.location = (0, 0, 0)
        # hide all other mesh objects while rendering this one
        for other in scene.collection.objects:
            if other.type == 'MESH':
                other.hide_render = other != o
        frame(cam, o, fill)
        scene.render.filepath = os.path.join(OUT, f'{key}.webp')
        bpy.ops.render.render(write_still=True)
        bpy.data.objects.remove(o, do_unlink=True)
        print(f'[spells] rendered {key}.webp')


main()
