"""Weapons, armour, shields and clothing."""

import math
import random

from families import armour, hafted, ranged, weapons
from families.hafted import polearm
from families.shapes import coil, crystal, spike
from families.weapons import steel, sword
from lib import kit
from lib.kit import tube
from lib.mats import paint
from lib.prop import Prop
from recipes import TILT, item, recipe


@recipe('oathblade')
def oathblade():
    it = Prop('oathblade', size=0.62, turn=TILT, fill=0.97)
    it.extend(weapons.sword(length=0.44, width=0.056, section='fuller', guard='flared', guard_w=0.16, pommel='wheel'))
    it.finish()


@recipe('twinmoon_axe')
def twinmoon_axe():
    it = Prop('twinmoon_axe', size=0.72, turn=TILT, fill=0.95)
    it.extend(weapons.axe(length=0.6, blades=2, reach=0.135, height=0.25))
    it.finish()


@recipe('penitent_flail')
def penitent_flail():
    it = Prop('penitent_flail', size=0.42, turn=(0, -0.25, 0.3))
    it.extend(weapons.flail())
    it.finish()


@recipe('gatebreaker')
def gatebreaker():
    it = Prop('gatebreaker', size=0.5, turn=(0.45, -0.7, 0.25), fill=0.95)
    it.extend(weapons.crossbow())
    it.finish()


@recipe('cinderscale_cuirass')
def cinderscale_cuirass():
    it = Prop('cinderscale_cuirass', size=0.42, turn=(0, 0, 0.45))
    armour.scale_cuirass(it, ['#7d1410', '#64100f', '#a03c10'], rim='#1e1512', glow='#ff7a2a')
    it.finish()


@recipe('chevron_shield')
def chevron_shield():
    it = Prop('chevron_shield', size=0.48, turn=(0.05, 0, 0.4))
    it.extend(weapons.kite())
    it.finish()


def metal(color, rough=0.32, **kw):
    return paint(color, 'metal', rough=rough, **kw)


def traced(parts, lines, color, emit=0.0, r=0.0018):
    """Lines drawn on both faces of a blade: engravings, or glowing veins. lines: [[(x, y, z), ...], ...]"""
    m = paint(color, 'glow', emit=emit) if emit else paint(color, 'metal', rough=0.45)
    return parts + [(tube([(x, y, z * k) for x, y, z in p], r, seg=5, samples=2), m, 0) for p in lines for k in (-1, 1)]


# ---- blades

item('cellar_fang', 0.26, lambda it: sword(0.2, 0.036, 0.012, 'fuller', lambda t: 1 - 0.55 * t if t < 0.7 else 0.615 * (1 - (t - 0.7) / 0.3), guard='bar', guard_w=0.085, pommel='ball', grip=0.082, metal=metal('#a4a8ae', 0.4), fit=paint('bronze', 'metal'), wrap='#2e1d14'))
item('wallguard_sword', 0.4, lambda it: sword(0.28, 0.056, 0.014, 'ridge', lambda t: 1 - 0.38 * t if t < 0.62 else 0.764 * (1 - (t - 0.62) / 0.38), guard='bar', guard_w=0.12, pommel='disk', grip=0.09, wrap='#5b3821'))
item('needlethorn', 0.56, lambda it: sword(0.46, 0.017, 0.012, 'ridge', lambda t: 1 - 0.75 * t, guard='swept', pommel='tear', grip=0.092, fit=metal('#c8973f', 0.28), wrap='#26221f', cord='#9a9488'))


@recipe('swiftfeather')
def swiftfeather():
    it = Prop('swiftfeather', size=0.5, turn=TILT, fill=0.97)
    p = sword(0.42, 0.026, 0.007, 'ridge', lambda t: 1 - 0.3 * t if t < 0.6 else 0.82 * (1 - ((t - 0.6) / 0.4) ** 1.5), curve=0.035, guard='winged', guard_w=0.12, pommel='tear', grip=0.088, metal=metal('#eef2f6', 0.16), fit=metal('silver', 0.22), wrap='#e6dcc4', wrap_kind='bone', cord='#cbbd9c')
    it.extend(traced(p, [[(0.002 + 0.004 * (-1) ** i, 0.09 + 0.028 * i, 0.0032) for i in range(9)]], '#8fb6cc'))
    it.finish()


item('butcherbird', 0.44, lambda it: sword(0.32, 0.05, 0.011, 'single', lambda t: 0.74 + 0.62 * t ** 1.6 if t < 0.8 else 1.17 * (1 - ((t - 0.8) / 0.2) ** 1.6), curve=0.05, guard='scroll', guard_w=0.13, pommel='disk', grip=0.092))
item('dune_crescent', 0.5, lambda it: sword(0.38, 0.044, 0.01, 'single', lambda t: 0.72 + 0.6 * t if t < 0.68 else 1.13 * (1 - ((t - 0.68) / 0.32) ** 1.5), curve=-0.4, guard='scroll', guard_w=0.12, pommel='flare', grip=0.09, metal=metal('#cfd3d8', 0.22), fit=metal('#cf9a3c', 0.28), wrap='#5a3018', wrap_kind='wood'))


@recipe('hellvein_blade')
def hellvein_blade():
    it = Prop('hellvein_blade', size=0.6, turn=TILT, fill=0.95)
    jag = lambda t: (1.06 - 0.3 * t + 0.24 * ((t * 5.5) % 1)) if t < 0.86 else 0.95 * (1 - (t - 0.86) / 0.14)
    p = sword(0.42, 0.055, 0.015, 'ridge', jag, curve=0.03, guard='horned', guard_w=0.15, pommel='barbed', grip=0.105, metal=metal('#29262b', 0.4), fit=metal('#37323a', 0.42), wrap='#2a1416', wrap_kind='scale')
    vein = [(0.006 * (-1) ** i + 0.01 * (i / 11) ** 2, 0.07 + 0.033 * i, 0.0078 - 0.0003 * i) for i in range(12)]
    side = [[vein[i], (vein[i][0] + 0.013 * (-1) ** i, vein[i][1] + 0.02, vein[i][2] * 0.7)] for i in range(1, 11)]
    it.extend(traced(p, [vein] + side, '#ff2a1c', emit=2.8, r=0.0022))
    it.finish()


item('double_verdict', 0.68, lambda it: sword(0.46, 0.036, 0.013, 'ridge', side_by_side=(-0.026, 0.026), guard='flared', guard_w=0.19, pommel='heavy', grip=0.17) + [(coil((0, 0.108, 0), (0, 0.13, 0), 0.03, 2, 0.004), paint('iron', 'metal'), 0.5)])
item('towerfall', 0.78, lambda it: sword(0.52, 0.066, 0.015, 'fuller', guard='angled', guard_w=0.21, pommel='heavy', grip=0.19, wrap='#4a3a28', cord='#8f7a55') + [(coil((0, 0.122, 0), (0, 0.17, 0), 0.032, 5, 0.0045), paint('#4a2c1a', 'leather', edge=0.7), 1.2)])
item('threefold_doom', 0.8, lambda it: sword(0.5, 0.042, 0.014, 'fuller', side_by_side=(-0.05, 0, 0.05), guard='angled', guard_w=0.25, pommel='heavy', grip=0.19, metal=metal('#a9aeb6', 0.3), fit=metal('#8b8f96', 0.36), wrap='#33201a', cord='#6e4a2c') + [(tube([(-0.075, 0.125, 0), (0.075, 0.125, 0)], 0.016, seg=8, samples=2), metal('#8b8f96', 0.36), 1.0)])


@recipe('dawnwing_blade')
def dawnwing_blade():
    it = Prop('dawnwing_blade', size=0.6, turn=TILT, fill=0.97)
    p = sword(0.4, 0.062, 0.013, 'ridge', guard='winged', guard_w=0.27, pommel='jewel', grip=0.1, metal=metal('#f1ead6', 0.14), fit=metal('gold', 0.24), wrap='#f0e8d4', wrap_kind='bone', cord='#e0b04a')
    lines = [[(0, 0.09, 0.0068), (0, 0.36, 0.0052)]] + [[(0, 0.12 + 0.045 * i, 0.0066 - 0.0004 * i), (k * 0.012, 0.142 + 0.045 * i, 0.005)] for i in range(5) for k in (-1, 1)]
    it.extend(traced(p, lines, '#ffd878', emit=1.6, r=0.0017))
    it.finish()


# ---- axes

item('beardbiter', 0.56, lambda it: weapons.axe(0.46, 1, 0.105, 0.17, 0.05, beard=0.55, top=None, wood='#5f4028', bands=(0.3, 0.62), wrap='#4a2c1a'))
item('woodsmans_friend', 0.34, lambda it: hafted.hatchet())
item('oakhewer', 0.5, lambda it: weapons.axe(0.42, 1, 0.135, 0.235, 0.06, metal=metal('#7f858d', 0.4), top=None, wood='#3d2817', fit=metal('#b08a4a', 0.4), bands=(0.5,)))
item('headsmans_due', 0.82, lambda it: weapons.axe(0.64, 1, 0.175, 0.3, 0.075, metal=metal('#2f3036', 0.42), edge=metal('#9da3ab', 0.24), top=None, wood='#2c2019', fit=metal('#4a4b52', 0.42), bands=(0.15, 0.4, 0.62, 0.8), wrap='#7a1a1c', grip_at=0.4))

# ---- maces, flails, clubs, whips

item('knotwood_cudgel', 0.44, lambda it: hafted.club())
item('drovers_lash', 0.36, lambda it: hafted.whip(), turn=(0, 0, 0.3))
item('thornhead_mace', 0.5, lambda it: hafted.mace(collars=(0.05, 0.13)))
item('emberbarb_lash', 0.38, lambda it: hafted.whip('infernal'), turn=(0, 0, 0.3), tex=416)
item('sunthorn_scourge', 0.38, lambda it: hafted.whip('sun'), turn=(0, 0, 0.3))
item('ruinchain', 0.66, lambda it: hafted.dire_flail(), turn=(0, -0.2, 0.3))
item('duskbloom_mace', 0.6, lambda it: hafted.mace(0.5, r=0.07, spikes=30, spike_len=0.05, spike_r=0.0135, wood='#3c3f47', kind='metal', wrap='#241c1c', collars=(0.1, 0.16, 0.22), metal=metal('#3f4149', 0.36), haft_r=0.0145))
item('bellbreaker', 0.74, lambda it: hafted.mace(0.62, 'flanges', 0.07, 6, wood='#6d7178', kind='metal', collars=(0.02, 0.12, 0.22), metal=metal('#8d929a', 0.36), fit=paint('bronze', 'metal'), haft_r=0.015))
item('uprooted_trunk', 0.84, lambda it: hafted.club(0.56, 0.026, 0.074, '#5a4630', knots=10, hide='#6d4e32', gnarl=0.007, seed=5))
item('spiked_trunk', 0.84, lambda it: hafted.club(0.56, 0.026, 0.072, '#4a3826', knots=6, hide='#4e3a2a', gnarl=0.006, seed=8, spikes=17, bands=(0.5, 0.92)))

# ---- polearms

item('levy_spear', 0.98, lambda it: polearm(hafted.spearhead(0.05, 0.15), wood='#a98a5c', collars=(0.93,)))
item('tidefork', 0.96, lambda it: polearm(hafted.fork(), length=0.74, wood='#4e3a28', collars=(0.3, 0.6), wrap='#3b2a1e'))
item('sentrys_bill', 1.0, lambda it: polearm(hafted.halberd_head, length=0.8, wood='#5c422b', collars=(0.35,)))
item('reedcutter', 1.0, lambda it: polearm(hafted.glaive_head, length=0.68, wood='#54301c', wrap='#2f2320', wrap_at=(-0.1, 0.16), collars=(0.12,)))
item('longmoon_axe', 0.92, lambda it: polearm(hafted.bardiche_head, length=0.78, r=0.0135, wood='#4a3322', collars=(0.25, 0.5)))
item('abyssal_fork', 0.96, lambda it: polearm(hafted.fork('infernal'), length=0.72, wood='#2b282d', kind='metal', fit=metal('#3a353c', 0.42), collars=(0.2, 0.4, 0.6, 0.8), r=0.0125) + [(spike((0.012 * k, -0.24 + 0.075 * i, 0), (k, 0.5, 0), 0.024, 0.006, 6), metal('#3a353c', 0.42), 0.4) for i in range(8) for k in ((-1) ** i,)])
item('lotus_trine', 0.96, lambda it: polearm(hafted.fork('flame'), length=0.72, r=0.0105, wood='#c9983f', kind='metal', fit=metal('gold', 0.26), collars=(0.16, 0.9), wrap='#8e1b20', wrap_at=(0.02, 0.16)) + [(coil((0, -0.2, 0), (0, -0.12, 0), 0.0122, 6, 0.0042), paint('#8e1b20', 'cloth'), 0.6)])
item('pilgrims_pole', 0.95, lambda it: hafted.shaft(-0.4, 0.4, 0.0135, '#8a6338', 'wood', steel(), (-0.36, -0.3, 0.3, 0.36), '#4a2e1c', (-0.075, 0.075), cap=False) + [(hafted.band((0, k * 0.36, 0), (0, k * 0.405, 0), 0, 1, 0.0158, 0.0158), steel(), 0.6) for k in (-1, 1)])
item('twin_tide_staff', 0.9, lambda it: hafted.moon_staff())


# ---- bows, guns, slings

item('shepherds_cast', 0.36, lambda it: ranged.sling(), turn=(0, 0, 0.3))
item('thicket_bow', 0.56, lambda it: ranged.bow(0.46, 0.105, 0.9)[0], turn=(0, -0.35, 0.3))
item('gnarlbow', 0.74, lambda it: ranged.orc_bow(), turn=(0, -0.35, 0.3))
item('thundermouth', 0.4, lambda it: ranged.hand_cannon(), turn=(0.15, -0.75, -0.6))
item('yewsong', 0.86, lambda it: ranged.bow(0.6, 0.085, 0.0, 0.0105, '#c79a4e', nock='#1f1712', wrap='#3a2115', string='#e6dcc2')[0], turn=(0, -0.4, 0.3))
item('threethroat', 0.62, lambda it: ranged.triple_crossbow(), turn=(0.4, -0.5, 0.25))

# ---- thrown

item('greyfletch_dart', 0.2, lambda it: ranged.dart())
item('mirefang_dart', 0.2, lambda it: ranged.dart('barb', '#3a2a1c', '#4c5a2c', '#6ee02a', glow=0.5))
item('stillheart_dart', 0.2, lambda it: ranged.dart('needle', '#2a201c', '#8a34b8', '#3a1048', wraps='#b89a6a', glow=0.15))
item('nightbell_dart', 0.2, lambda it: ranged.dart('needle', '#33241e', '#8f94d8', '#5a4cff', glow=1.4))
item('scatterwind_dart', 0.2, lambda it: ranged.dart('crystal', '#5b6b7c', '#a9c4de', '#a8dcff', glow=0.5))
item('forkspark_dart', 0.2, lambda it: ranged.dart('forked', '#5b626c', '#58d8d0', '#22e6ff', glow=2.4))
item('homewood', 0.38, lambda it: ranged.boomerang(), turn=(0, 0.5, 0.3))
item('skirmish_javelin', 0.8, lambda it: ranged.javelin())
item('moonpoint_javelin', 0.84, lambda it: ranged.javelin(True))
item('hurling_stone', 0.34, lambda it: ranged.rock())
item('trappers_net', 0.42, lambda it: ranged.net(), turn=(0.35, 0, 0.3))

# ---- armour

BODY = (0, 0, 0.45)


@recipe('acolytes_robe')
def acolytes_robe():
    it = Prop('acolytes_robe', size=0.62, turn=BODY)
    blue = paint('#4a5f73', 'cloth', vary=0.08, dirt=0.25)
    it.add(armour.torso_shell(), blue, 1.4)
    armour.skirt(it, blue, 0.16, -0.36, 0.15, 0.225, folds=11, depth=0.075, detail=2.0)
    armour.sleeves(it, blue, to=(0.27, 0.21, 0.02), r0=0.066, r1=0.082, detail=1.1)
    cord = paint('#b79a64', 'cloth', edge=0.7)
    for d in (0, 0.012):
        it.add(kit.ring((0, 0.165 + d, 0), 0.155, 0.0068, sq=0.68, seg=44), cord, 0.6)
    for x, y in ((0.02, -0.04), (0.045, -0.08)):
        it.add(tube([(0.015, 0.168, 0.112), (x, 0.08, 0.13), (x * 1.1, y, 0.142)], 0.0058, seg=6, samples=4), cord, 0.5)
        it.add(kit.ball((x * 1.1, y - 0.004, 0.142), 0.0115, sq=(0.9, 1.5, 0.9), sub=2), cord, 0.4)
    it.add(kit.ring((0, 0.515, 0), 0.094, 0.012, sq=0.74, seg=36), paint('#384a5b', 'cloth'), 0.7)
    it.finish()


@recipe('rough_pelt')
def rough_pelt():
    it = Prop('rough_pelt', size=0.42, turn=BODY)
    hide, fur = paint('#7d5a3a', 'leather', edge=0.5, vary=0.12), paint('#4d3423', 'fur', edge=0.7)
    shell = armour.torso_shell()
    kit.noise_displace(shell, 0.005, 0.05, seed=3)
    it.add(shell, hide, 1.8)
    armour.skirt(it, hide, 0.03, -0.1, 0.172, 0.2, folds=5, depth=0.04, tatter=0.45)
    rnd = random.Random(5)
    tufts = []
    for ring_y, r, n, d in ((0.51, 0.1, 26, (0, 0.6)), (0.44, 0.0, 0, (0, 0)), (0.02, 0.178, 34, (0, -1))):
        for i in range(n):
            a = i / n * 6.283
            p = armour.around(a, ring_y, r, 0.72)
            o = kit.norm((p[0] * 6, d[1] + rnd.uniform(-0.3, 0.3), p[2] * 6))
            tufts.append(spike(p, o, rnd.uniform(0.035, 0.06), 0.0135, 5))
    for k in (-1, 1):
        for i in range(20):
            a = i / 20 * 6.283
            tufts.append(spike((k * 0.168, 0.405 + math.cos(a) * 0.066, math.sin(a) * 0.066), kit.norm((k * 1.3, math.cos(a), math.sin(a))), rnd.uniform(0.035, 0.055), 0.0125, 5))
    it.add(kit.join(tufts, 'fur'), fur, 1.6)
    armour.laces(it, 0.24, 0.47, gap=0.03, n=6, shell=shell)
    it.add(tube([armour.on_shell(shell, 0, y, 0.001)[0] for y in (0.22, 0.3, 0.38, 0.48)], 0.0055, seg=5), paint('#22160e', 'leather'), 0)
    it.finish()


@recipe('scouts_jerkin')
def scouts_jerkin():
    it = Prop('scouts_jerkin', size=0.42, turn=BODY)
    a, b, dark = paint('#7a4a28', 'leather', edge=0.6), paint('#5f3820', 'leather', edge=0.6), paint('#2f1d13', 'leather')
    shell = armour.torso_shell()
    it.add(shell, b, 1.4)
    for y0, y1, r in ((0.34, 0.47, 0.187), (0.25, 0.37, 0.181), (0.16, 0.28, 0.166)):  # overlapping chest panels
        for k in (-1, 1):
            def panel(u, v, k=k, y0=y0, y1=y1, r=r):
                t = k * (0.03 + 1.2 * u)
                return (math.sin(t) * r, y1 + (y0 - y1) * v - 0.025 * math.sin(u * math.pi), math.cos(t) * r * 0.7 + 0.004 * v)
            it.add(kit.sheet(panel, 14, 8, 0.008, 'panel'), a, 1.0)
            it.add(tube([panel(0.04, 0.1), panel(0.04, 0.9), panel(0.5, 0.92), panel(0.95, 0.9)], 0.0022, seg=4, samples=5), paint('#d0a870', 'cloth'), 0)
    armour.pauldrons(it, a, dark, r=0.07, lames=2)
    armour.skirt(it, b, 0.12, -0.07, 0.155, 0.197, folds=6, depth=0.03)
    armour.side_buckles(it, shell, (0.2, 0.31), metal='#c08a3c')
    armour.belt(it, 0.12, r=0.156)
    it.add(kit.ring((0, 0.52, 0), 0.09, 0.013, sq=0.74, seg=36), dark, 0.7)
    it.finish()


def suit(it, base, hem, sleeve=True, belt_y=0.17, **belt):
    shell = armour.torso_shell()
    it.add(shell, base, 1.6)
    armour.skirt(it, base, 0.16, hem, 0.154, 0.205, folds=7, depth=0.045)
    if sleeve:
        armour.sleeves(it, base)
    if belt_y:
        armour.belt(it, belt_y, **belt)
    return shell


@recipe('ringsewn_coat')
def ringsewn_coat():
    it = Prop('ringsewn_coat', size=0.44, turn=BODY)
    shell = suit(it, paint('#4a2f1e', 'leather', edge=0.5), -0.11)
    iron = paint('#8b9098', 'metal', rough=0.38)
    rings, tree = [], armour.surface.bvh(shell)
    for r in range(15):
        y = 0.485 - r * 0.0325
        for i in range(27):
            a = (i + 0.5 * (r % 2)) / 27 * 6.283
            hit = armour.surface.cast(tree, armour.around(a, y, 0.5, 1), kit.mul(armour.around(a, 0, 1, 1), -1))
            if hit:
                rings.append(kit.aim(kit.ring((0, 0, 0), 0.0165, 0.0046, seg=12, rseg=6, flat=0.6), kit.norm(kit.add(hit[1], (0, 0.35, 0))), hit[0]))
    it.add(kit.join(rings, 'rings'), iron, 0)
    for k in (-1, 1):
        it.add(tube([armour.on_shell(shell, k * 0.55, 0.4, 0.006)[0], (k * 0.115, 0.505, 0.03), (k * 0.112, 0.505, -0.03), armour.on_shell(shell, k * 2.6, 0.4, 0.006)[0]], 0.0125, seg=6, sq=0.5, samples=5), paint('#2f1d13', 'leather'), 0.7)
        it.add(kit.aim(kit.ring((0, 0, 0), 0.0185, 0.004, seg=4), (k * 0.4, 0.3, 1), armour.on_shell(shell, k * 0.55, 0.415, 0.014)[0]), paint('#c08a3c', 'metal'), 0.5)
    it.finish()


@recipe('carpscale_coat')
def carpscale_coat():
    it = Prop('carpscale_coat', size=0.44, tex=480, turn=BODY)
    shell = armour.scale_cuirass(it, ['#a4aab2', '#8d939b'], rim='#3a2a20', size=0.034, jag=0.3, kind='metal', rough=0.3, edge=0.6, vary=0.05, rim_kind='leather', pauldrons=False)
    m = paint('#3a2a20', 'leather')
    armour.sleeves(it, m)
    armour.pauldrons(it, paint('#9aa0a8', 'metal', rough=0.32), paint('#6d727a', 'metal'), r=0.074, lames=3)
    armour.belt(it, 0.17, r=0.162)
    it.finish()


item('linkweave_shirt', 0.44, lambda it: (suit(it, paint('#9a9fa7', 'mail', wash=1.0), -0.12), it.add(kit.ring((0, 0.515, 0), 0.093, 0.012, sq=0.74, seg=36), paint('#7d828a', 'mail'), 0.7)) and None, turn=BODY)


@recipe('bastion_plate')
def bastion_plate():
    it = Prop('bastion_plate', size=0.46, turn=BODY)
    st, trim = paint('#9da3ab', 'metal', rough=0.28), paint('#6f747c', 'metal', rough=0.36)
    armour.plate_suit(it, st, trim)
    armour.pauldrons(it, st, trim, r=0.086, lames=4, ridge=None)
    for k in (-1, 1):
        for y in (0.22, 0.32):
            it.add(tube([(k * 0.135, y, 0.085), (k * 0.176, y, 0.0), (k * 0.135, y, -0.085)], 0.01, seg=6, sq=0.5, samples=5), paint('#4a2c1a', 'leather'), 0.5)
            it.add(kit.aim(kit.ring((0, 0, 0), 0.0165, 0.004, seg=4), (k, 0, 0.6), (k * 0.17, y, 0.05)), paint('#c08a3c', 'metal'), 0.4)
    for y in (0.27, 0.33):
        it.add(tube([(-0.12, y + 0.03, 0.118), (0, y - 0.01, 0.152), (0.12, y + 0.03, 0.118)], 0.0028, seg=5, samples=6), trim, 0)
    it.finish()


@recipe('geode_plate')
def geode_plate():
    it = Prop('geode_plate', size=0.48, turn=BODY, tris=2600, ghost_share=0.3)
    silver, trim = paint('#aebccb', 'metal', rough=0.24), paint('#dfe6ee', 'metal', rough=0.16)
    armour.plate_suit(it, silver, trim, crystal=True)
    armour.pauldrons(it, silver, trim, r=0.076, lames=2)
    for y0, y1, r0, r1 in ((0.15, 0.3, 0.158, 0.194), (0.3, 0.46, 0.196, 0.166)):
        o = kit.lathe([(r0, y0 + 0.008), ((r0 + r1) / 2 + 0.016, (y0 + y1) / 2), (r1, y1 - 0.008)], seg=9, sq=0.74)
        kit.solidify(o, 0.01)
        it.ghost(kit.shade_flat(o), '#8fd0f2', top='#d8f4ff', alpha=0.55, glow=0.12, flat=True)
    for k in (-1, 1):
        for i, (d, L, r) in enumerate((((k, 1.1, 0), 0.13, 0.026), ((k * 1.3, 0.5, 0.5), 0.1, 0.021), ((k * 1.3, 0.5, -0.5), 0.1, 0.021), ((k * 0.3, 1.3, 0.25), 0.095, 0.02))):
            it.ghost(crystal((k * 0.165, 0.455, 0), d, L, r, 6, 0.45), '#8fd0f2', top='#e6faff', alpha=0.68, glow=0.2, flat=True)
    it.finish()


# ---- dragon scales: one torso, ten beasts. Each has its own scale shape, shoulders, hem and fastenings.

@recipe('mistscale_vest')
def mistscale_vest():
    it = Prop('mistscale_vest', size=0.4, turn=BODY)
    shell = armour.scale_cuirass(it, ['#cfd6da', '#bcc8d2', '#d8d3dc'], rim='#8f9aa2', size=0.042, jag=0.15, pauldrons=False, kind='gem', rough=0.24, wash=0.6, edge=0.4, long=1.0, rim_kind='cloth')
    for k in (-1, 1):
        it.add(kit.ring((k * 0.158, 0.41, 0), 0.066, 0.0135, rot=(0, 0, 1.45), sq=1.05, seg=28), paint('#f0f4f6', 'fur'), 0.8)
    it.add(kit.ring((0, 0.525, 0), 0.093, 0.0165, sq=0.75, seg=36), paint('#f0f4f6', 'fur'), 0.8)
    armour.side_buckles(it, shell, (0.15, 0.27), leather='#8a7d72', metal='#cfd4da')
    it.finish()


@recipe('etchscale_cuirass')
def etchscale_cuirass():
    it = Prop('etchscale_cuirass', size=0.42, tex=448, turn=BODY)
    shell = armour.scale_cuirass(it, ['#a8c41c', '#86a516', '#c6d334'], rim='#1c2408', size=0.038, jag=0.42, kind='gem', rough=0.16, wash=1.0, edge=0.3, long=1.15)
    armour.side_buckles(it, shell, (0.12, 0.22, 0.32), leather='#3a2a14', metal='bronze', a=0.95)
    pits = [armour.on_shell(shell, 0.4 * i + 0.2 * (i % 3), 0.08 + 0.029 * ((i * 5) % 13), 0.012)[0] for i in range(26)]
    it.add(kit.join([kit.ball(p, 0.0075, sub=1) for p in pits], 'pits'), paint('#232b08', 'stone'), 0)
    it.finish()


@recipe('fenscale_hauberk')
def fenscale_hauberk():
    it = Prop('fenscale_hauberk', size=0.48, turn=BODY)
    shell = armour.scale_cuirass(it, ['#4f5a28', '#5e4a2c', '#3c4a24'], rim='#241e12', size=0.044, jag=0.5, rough=0.32, long=1.35, vary=0.2)
    armour.skirt(it, paint('#3f3622', 'leather', edge=0.5), 0.01, -0.15, 0.165, 0.21, folds=6, depth=0.05, tatter=0.3)
    armour.laces(it, 0.12, 0.44, '#b79a68', 0.034, 7, 0.0, shell)
    it.finish()


@recipe('frostscale_cuirass')
def frostscale_cuirass():
    it = Prop('frostscale_cuirass', size=0.44, turn=BODY, ghost_share=0.16)
    shell = armour.scale_cuirass(it, ['#d9eef6', '#9fd3e8', '#bfe2ef'], rim='#f4fbff', size=0.038, jag=0.6, kind='gem', rough=0.2, wash=0.75, edge=0.6, long=1.4, rim_kind='bone')
    for k in (-1, 1):
        for d, L in (((k * 0.7, 1, 0.1), 0.115), ((k * 1.1, 0.7, 0.55), 0.09), ((k * 1.1, 0.7, -0.5), 0.09), ((k * 0.2, 1, -0.2), 0.08)):
            it.ghost(crystal((k * 0.165, 0.47, 0), d, L, 0.0165, 5, 0.6), '#a6e0f7', top='#ffffff', alpha=0.72, glow=0.12, flat=True)
    armour.side_buckles(it, shell, (0.14, 0.26), leather='#4d5c6b', metal='#dfe4ea')
    it.finish()


@recipe('nacrescale_cuirass')
def nacrescale_cuirass():
    it = Prop('nacrescale_cuirass', size=0.42, tex=480, turn=BODY)
    gold = paint('gold', 'metal', rough=0.24)
    shell = armour.scale_cuirass(it, ['#f6f0ea', '#f3e2ea', '#e2ecf4', '#ecf3e6'], rim='#dcae4c', size=0.04, jag=0.2, kind='gem', rough=0.12, wash=0.45, edge=0.4, long=1.05, vary=0.02, rim_kind='metal', pauldrons=False)
    armour.pauldrons(it, paint('#f4ede8', 'gem', rough=0.12, wash=0.4), gold, r=0.078, lames=3)
    it.add(kit.ring((0, 0.528, 0), 0.092, 0.0125, sq=0.75, seg=36), gold, 0.8)
    armour.belt(it, 0.17, leather='#d9b866', metal='gold', r=0.163, h=0.024)
    it.add(kit.shade_flat(kit.ball(armour.on_shell(shell, 0, 0.4, 0.02)[0], 0.02, sub=2)), paint('#ffd9ec', 'gem', emit=0.5), 0.5)
    it.finish()


@recipe('stormscale_cuirass')
def stormscale_cuirass():
    it = Prop('stormscale_cuirass', size=0.44, turn=BODY)
    armour.scale_cuirass(it, ['#3a4468', '#2c3452', '#4a5578'], rim='#141827', glow='#56c4ff', size=0.038, jag=0.7, kind='metal', rough=0.38, wash=0.9, edge=0.5, long=1.45, pauldrons=False)
    armour.pauldrons(it, paint('#39436a', 'metal', rough=0.36), paint('#1c2138', 'metal'), r=0.082, lames=3, ridge=paint('#aab6d8', 'bone'))
    it.finish()


@recipe('duskscale_armour')
def duskscale_armour():
    it = Prop('duskscale_armour', size=0.44, turn=BODY)
    shell = armour.scale_cuirass(it, ['#17151b', '#2c1f3a', '#1d1a24'], rim='#0b0a0e', size=0.034, jag=0.75, rough=0.8, wash=0.8, edge=0.5, long=2.0, vary=0.05)
    iron = paint('#33323a', 'metal', rough=0.45)
    for a in (-0.5, 0.5):
        it.add(tube([armour.on_shell(shell, a * (1 - 2 * t), 0.44 - 0.3 * t, 0.012)[0] for t in (0, 0.25, 0.5, 0.75, 1)], 0.0105, seg=6, sq=0.5, samples=4), iron, 0.6)
    it.add(kit.shade_flat(kit.ball(armour.on_shell(shell, 0, 0.29, 0.014)[0], 0.0215, sub=1)), paint('#5a4a78', 'metal'), 0.5)
    it.finish()


@recipe('mirrorscale_armour')
def mirrorscale_armour():
    it = Prop('mirrorscale_armour', size=0.42, turn=BODY)
    chrome = paint('#e8ebf0', 'metal', rough=0.1, grain=0, edge=0.3)
    shell = armour.scale_cuirass(it, ['#e4e8ee', '#d3d8e0'], rim='#8a919c', size=0.05, jag=0.12, kind='metal', rough=0.12, wash=0.7, edge=0.3, long=0.95, vary=0.02, rim_kind='metal', pauldrons=False)
    armour.pauldrons(it, chrome, None, r=0.08, lames=3)
    it.add(kit.ring((0, 0.525, 0), 0.093, 0.0145, sq=0.75, seg=36), chrome, 0.8)
    drips = [(armour.on_shell(shell, i / 9 * 6.283, 0.012, 0.012)[0], 0.02 + 0.017 * ((i * 4) % 5) / 4) for i in range(9)]  # it runs like liquid
    for p, L in drips:
        it.add(tube([kit.add(p, (0, 0.02, 0)), kit.add(p, (0, -L, 0)), kit.add(p, (0, -L * 2, 0))], [0.0115, 0.0085, 0.0125], seg=8, samples=4), chrome, 0.35)
    it.finish()


@recipe('sunscale_armour')
def sunscale_armour():
    it = Prop('sunscale_armour', size=0.5, tex=448, turn=BODY)
    gold = paint('#d9a53a', 'metal', rough=0.28)
    shell = armour.scale_cuirass(it, ['#d8a33a', '#c08a2c', '#e6b850'], rim='#4a1216', size=0.05, jag=0.5, kind='metal', rough=0.3, wash=1.0, edge=0.6, long=1.25, rim_kind='leather', pauldrons=False)
    armour.pauldrons(it, gold, paint('#f2cf74', 'metal', rough=0.2), r=0.088, lames=3, flare=0.6)
    armour.side_buckles(it, shell, (0.12, 0.3), leather='#6a1519', metal='gold')
    armour.belt(it, 0.17, leather='#6a1519', metal='gold', r=0.166, plate=0.052)
    it.finish()


# ---- shields and clothing

item('duellists_targe', 0.32, lambda it: armour.buckler(it), turn=(0.1, 0, 0.45))
item('rampart_shield', 0.6, lambda it: armour.tower_shield(it), turn=(0.05, 0, 0.45))
item('crooked_hat', 0.3, lambda it: armour.wizard_hat(it), turn=(0.12, 0, 0.35))
item('watchmans_helm', 0.26, lambda it: armour.kettle_helm(it), turn=(0.05, 0, 0.55))
item('wayfarers_cloak', 0.62, lambda it: armour.cloak(it), turn=(0, 0, 0.35))
item('indigo_scarf', 0.32, lambda it: armour.scarf(it), turn=(0.25, 0, 0.3))
item('delvers_gloves', 0.26, lambda it: armour.gloves(it), turn=(0, 0, 0.3))
item('roadworn_boots', 0.3, lambda it: armour.boots(it), turn=(0, 0, 0.6))
item('coil_barding', 0.52, lambda it: armour.barding(it), turn=(0, 0, 0.7))
