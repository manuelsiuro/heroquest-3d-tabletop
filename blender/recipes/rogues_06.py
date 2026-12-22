"""json/items_06.json, fourth part: rogues, sellswords and hedge-mages who go down alone."""

import math

from families import hafted, humanoid as hu, magic, weapons
from families.creepers import frog
from families.folk import Folk
from families.gear import cap, face_paint, hat, plume, quills, vials
from families.shapes import chain, crystal, cut_gem, rivets, spike
from families.tomb import collar as tomb_collar
from lib import kit
from lib.kit import add, ball, box, lathe, lerp, limb, mul, ring, sheet, tube
from lib.mats import paint
from recipes import recipe
from recipes.beasts_04 import above
from recipes.coiled_04 import SCIM, neck_up, pole
from recipes.crypt_05 import mummy, mummy_head
from recipes.folk_04 import bristle, furry, grin, patches, tail

HALF = math.pi / 2


def person(name, size=0.8, skin='#c89470', **kw):
    kw = {**dict(broad=1.0, tall=size * 1.26, base=0.32), **kw}
    return Folk(name, size, kw.pop('base'), skin, **kw)


def front(f, a, y, off=0.0):
    """A point on the breastplate: a = angle, y = height above the hips."""
    c, w = f.J['chest'], f.sw * 1.04
    return (math.sin(a) * w, f.J['hip'][1] + (y - 0.22) * 0.9 * f.k + 0.06 * f.k, c[2] + math.cos(a) * w * 0.92 + off)


def patchwork(f, colors, n=26, r=0.03):
    """Squares of other cloth sewn over a robe."""
    out = {}
    for i in range(n):
        u, v = f.rnd.uniform(0.04, 0.96), f.rnd.uniform(0.2, 0.92)
        p, a, b = f.robe_fn(u, v), f.robe_fn(min(1, u + 0.02), v), f.robe_fn(u, min(1, v + 0.02))
        s, d = kit.norm(kit.sub(a, p)), kit.norm(kit.sub(b, p))
        n_ = kit.norm((p[0], 0.05, p[2]))
        w, h = r * f.rnd.uniform(0.7, 1.2), r * f.rnd.uniform(0.7, 1.2)
        out.setdefault(colors[i % len(colors)], []).append(sheet(lambda x, y: add(p, add(add(mul(s, (x - 0.5) * 2 * w), mul(d, (y - 0.5) * 2 * h)), mul(n_, 0.006 - 3.0 * (x - 0.5) ** 2 * w * w * 4))), 4, 4, 0.005))
    for c, o in out.items():
        f.fig.add(kit.join(o, 'patches'), paint(c, 'cloth', edge=0.6), 'hips', detail=0.6)


def pouches(f, color, at=(-0.9, -0.45, 0.5, 0.95), r=0.024, metal='gold'):
    w, R = f.J['waist'], f.sw * 0.95
    out, clasps = [], []
    for i, a in enumerate(at):
        p = (math.sin(a) * R, w[1] - 0.05 * f.k, w[2] + math.cos(a) * R * 0.9)
        k = f.k * (1 + 0.2 * (i % 2))
        out.append(kit.fuse([ball(p, r * k, sq=(1.05, 1.1, 0.8)), ball(add(p, (0, r * 0.95 * k, 0)), r * 0.62 * k, sq=(1.1, 0.6, 0.9))], 0.0035, 1))
        clasps.append(ball(add(p, (math.sin(a) * r * 0.8 * k, r * 0.3 * k, math.cos(a) * r * 0.8 * k)), 0.0055 * k, sub=2))
    f.fig.add(kit.join(out, 'pouches'), f.leather(color), 'hips', detail=1.0)
    f.fig.add(kit.join(clasps, 'coins'), paint(metal, 'metal', rough=0.25), 'hips', detail=0.4)


def wand(length=0.24, wood='#5a3820', tip='#6affa0', r=0.0085, emit=2.4, gold=True):
    y = length * 0.7
    parts = [(tube([(0, -length * 0.3, 0), (0.002, 0, 0.002), (-0.003, y * 0.5, 0), (0, y, 0)], [r * 1.25, r * 1.1, r, r * 0.7], seg=9), paint(wood, 'wood'), 1.0), (crystal((0, y - 0.006, 0), (0, 1, 0), 0.05, 0.0125, 6), paint(tip, 'glow', emit=emit), 0.6)]
    if gold:
        parts.append((kit.join([ring((0, h, 0), r * 1.35, r * 0.4, seg=14) for h in (-length * 0.27, -0.045, y - 0.008)], 'bands'), paint('gold', 'metal', rough=0.28), 0.4))
    return parts


def moustache(f, color, long=1.0, curl=0.0, thick=1.0):
    P, r = f.P, f.r
    f.fig.add(kit.join([tube([P(q * 0.06, -0.36, 1.08), P(q * 0.35, -0.45, 1.05), P(q * 0.72 * long, -0.52 + 0.2 * curl, 0.9), P(q * 1.0 * long, -0.5 + 0.55 * curl, 0.8), P(q * (1.0 - 0.18 * curl) * long, -0.5 + 0.9 * curl, 0.82)], [r * 0.1 * thick, r * 0.14 * thick, r * 0.1 * thick, r * 0.06, r * 0.012], seg=8, samples=5) for q in (-1, 1)], 'moustache'), paint(color, 'fur', grain=0.8, edge=0.5), 'head', detail=0.8)


def scar(f, pts, w=0.045, color='#e0a890'):
    face_paint(f, color, [pts], w)


@recipe('brasshoop_minotaur')
def brasshoop_minotaur():
    f = Folk('brasshoop_minotaur', 1.0, 0.42, '#4a2e1e', 'fur', pose='guard', broad=1.62, legs=0.9, hunch=0.05, stance=0.045, headY=0.86, neckY=0.8, tall=1.18, tris=8400, flare='#ffc86a', skin_kw=dict(grain=0.6), motion=dict(heavy=0.6, attack='great', cadence=1.2))
    dark = paint('#24150e', 'fur', grain=0.7)
    f.body(arm=1.6, leg=1.4, muscle=1.35, chest=1.05, neck=1.9, hands=('fist', 'fist'), feet='hoof')
    f.muzzle(r=0.086, pitch=0.14, at=(0, 0, 0.02), long=0.95, wide=0.78, tip=0.66, deep=0.95, drop=0.14, ear='flop', ear_size=0.95, ear_at=(0.85, 0.3, -0.15), eye='#ffb03a', glow=1.6, eye_r=0.15, nose='#1c100c', teeth=3, fang=0.2, gape=0.12, brow=1.7, cheek=1.15)
    P, r = f.P, f.r
    pts = [(0.6, 0.55, 0.0), (1.35, 0.7, 0.0), (1.9, 1.15, 0.2), (1.8, 1.9, 0.5), (1.4, 2.35, 0.7)]
    f.horns(pts, '#e4d4ac', 0.42, ridges=3)
    brass = paint('#c08a3a', 'metal', rough=0.3)
    f.fig.add(kit.join([kit.aim(ring((0, 0, 0), r * R, r * 0.07, seg=18, flat=1.9), (q * d[0], d[1], d[2]), P(q * x, y, z)) for q in (-1, 1) for x, y, z, R, d in ((1.1, 0.65, 0.0, 0.38, (1, 0.25, 0)), (1.75, 1.0, 0.13, 0.31, (0.8, 0.7, 0.3)), (1.86, 1.6, 0.4, 0.22, (-0.1, 1, 0.35)))], 'hornrings'), brass, 'head', detail=0.8)
    f.fig.add(ring(P(0, -0.5, 1.45), r * 0.2, r * 0.045, rot=(HALF, 0, 0), seg=16), brass, 'head', detail=0.4)
    f.hair('#24150e', 'mohawk', 0.9)
    for s in 'LR':
        f.pauldron(s, f.leather('#5a3420'), 'bronze', r=0.088, lames=3, spikes=0)
    f.straps('#4a2a18', studs='bronze')
    f.belt('#4a2a18', 'bronze', h=2.6)
    f.loincloth('#6a4026', long=0.2, tatter=0.4, belt=None)
    f.bracers('#4a2a18', 'leather', trim='bronze')
    t = tail(f, [(0, 0.03, -0.06), (0.01, -0.14, -0.13), (0.04, -0.28, -0.13), (0.07, -0.34, -0.1)], [0.022, 0.016, 0.013, 0.01])
    f.fig.add(ball(t[-1], 0.034, sq=(0.9, 1.5, 0.9), sub=3), dark, 'tail3', detail=0.5)
    f.hold('R', weapons.axe(0.72, 2, reach=0.17, height=0.3, bands=(0.2, 0.45, 0.62)), (0.35, -HALF, -0.05), scale=1.1)
    f.done()


@recipe('scythe_wizard')
def scythe_wizard():
    f = person('scythe_wizard', 0.88, '#c8a084', pose='staff', broad=0.82, legs=1.1, tall=1.2, flare='#8a9aff', cape=(0.8, -0.09), motion=dict(attack='great', cast='staff', twitch=0.6, cadence=1.8))
    f.hands('fist', 'open')
    f.robe('#5a4a3a', under='#3a3026', open_front=0.4, cuff=0.07, hang=0.1, tatter=0.7, hem=0.05, belt='#3a2416')
    patchwork(f, ('#7a6a4a', '#3a4a6a', '#6a3a34'), 18, 0.028)
    f.cape('#2a2a5a', long=0.92, tatter=1.0, w=1.05)
    f.head(age=1.3, jaw=0.82, chin=1.1, nose=1.5, nose_w=0.9, brow=1.5, cheek=1.4, ears='round', eyes='#f4f0c0', eye_glow=1.2, eye_r=1.35)
    f.beard('#9a9890', 1.5, width=0.85)
    moustache(f, '#9a9890', 0.9, -0.3)
    f.hair('#9a9890', 'wild', 0.9)
    hat(f, '#26265a', brim=2.35, crown=1.1, peak=1.0, lean=0.9, sag=0.25, wave=0.1, band='#7a5a2a', seed=4)
    L = 1.08
    y = L * (1 - f.grip_at(L))
    metal = paint('#a8acb0', 'metal', rough=0.32, edge=0.8, vary=0.15)
    fn = lambda u, v: (-0.015 - 0.37 * math.sin(v * 1.6), y - 0.015 + 0.055 * math.sin(v * 2.6) - 0.15 * v * v + (0.5 - u) * 0.062 * (1 - v) ** 0.55, 0.0)
    parts = hafted.polearm(lambda y, fit: [], L, 0.0125, '#7a5a38', collars=(0.95,), grip_at=f.grip_at(L), wrap='#4a3220')
    f.staff(parts + [(sheet(fn, 6, 30, 0.009), metal, 1.4), (limb((0, 0.16, 0), (0.07, 0.165, 0.0), 0.009, 0.008, seg=8), paint('#7a5a38', 'wood'), 0.4)])
    f.done()


@recipe('meathook_imp')
def meathook_imp():
    f = Folk('meathook_imp', 0.6, 0.28, '#7aa0c8', pose='guard', broad=0.95, hunch=0.09, crouch=0.05, stance=0.03, headY=0.52, neckY=0.505, tall=0.74, flare='#ffe84a', motion=dict(cadence=2.6, twitch=0.8, attack='slash'))
    f.claw = '#22262e'
    f.body(arm=0.82, leg=0.85, belly=0.8, muscle=0.9, hands=('fist', 'claw'), feet='claw', hand=1.2)
    f.head(r=0.086, age=1.0, jaw=1.05, chin=1.3, nose=1.2, nose_w=1.0, brow=1.3, cheek=1.5, ears='bat', ear=1.15, eyes='#ffea3a', eye_glow=3.2, eye_r=1.7)
    grin(f, '#f0e8c8', 0.56, 11)
    f.horns([(0.4, 0.75, 0.15), (0.65, 1.1, 0.0), (0.5, 1.4, -0.2), (0.75, 1.75, -0.1)], '#2c3038', 0.24, ridges=6)
    f.loincloth('#26242c', 'cloth', long=0.17, tatter=1.0, belt='#3a2a20')
    f.straps('#2c2a34', cross=False)
    tail(f, [(0, -0.01, -0.05), (0.01, -0.12, -0.14), (0.08, -0.17, -0.2), (0.16, -0.1, -0.2), (0.17, -0.02, -0.16)], [0.02, 0.014, 0.01, 0.008, 0.001])
    rust = paint('#9a6a4a', 'metal', rough=0.5, edge=0.9, vary=0.3)
    hook = [(0, 0.05, 0), (0, 0.16, 0), (0.02, 0.24, 0), (0.09, 0.275, 0), (0.145, 0.22, 0), (0.12, 0.155, 0), (0.085, 0.165, 0)]
    f.hold('R', [(tube(hook, [0.0105, 0.0115, 0.013, 0.014, 0.012, 0.008, 0.0008], seg=9, samples=6), rust, 1.4), (limb((0, -0.055, 0), (0, 0.055, 0), 0.0145, 0.0135, seg=10), paint('#5a3a24', 'wood'), 0.6), (kit.join([ring((0, y, 0), 0.0155, 0.004, seg=12) for y in (-0.045, 0.05)], 'bands'), rust, 0.3)], (0.5, -HALF, 0), scale=1.25)
    f.done()


@recipe('motleycloak_gnoll')
def motleycloak_gnoll():
    f = Folk('motleycloak_gnoll', 0.92, 0.34, '#7a5230', 'fur', pose='staff', broad=1.0, hunch=0.09, crouch=0.03, headY=0.81, tall=1.1, flare='#ffd84a', cape=(0.83, -0.12), skin_kw=dict(grain=0.6), motion=dict(attack='thrust', twitch=0.9, cadence=2.0))
    dark = paint('#3a2616', 'fur', grain=0.6)
    f.body(arm=0.92, leg=0.92, belly=0.7, feet='claw', hands=('fist', 'claw'), dress=furry(f, f.skin, 0.032, (dark, patches(f))))
    f.muzzle(0.068, pitch=0.1, at=(0, 0, 0.02), long=1.4, wide=0.68, tip=0.5, ear='round', ear_size=1.3, eye='#ffe83a', glow=2.6, eye_r=0.2, teeth=8, fang=0.4, gape=0.55, brow=1.0, soft=0.6, tongue='#c84a5a')
    bristle(f, '#2c1c12', 1.2)
    f.cape('#c83a2a', long=0.85, tatter=0.8, w=1.25)
    cols = ('#e8b82a', '#2a8ac8', '#4aa84a', '#c84ab0', '#e87a2a', '#f0e4c0')
    J, sw, k = f.J, f.sw, f.k
    # squares of every colour, sewn over back and shoulders
    out = {}
    for i in range(54):
        a, v = f.rnd.uniform(1.35, 4.93), (i % 9) / 9 + f.rnd.uniform(0, 0.09)
        R = sw * (1.12 + 0.35 * v)
        p = (math.sin(a) * R, J['neck'][1] - 0.02 - 0.56 * k * v, J['chest'][2] - 0.035 + math.cos(a) * R * 0.8)
        w = f.rnd.uniform(0.026, 0.04)
        s = (math.cos(a), 0, -math.sin(a))
        nn = (math.sin(a), 0.12, math.cos(a))
        out.setdefault(cols[i % 6], []).append(sheet(lambda x, y, p=p, s=s, nn=nn, w=w, v=v: add(p, add(add(mul(s, (x - 0.5) * 2 * w), (0, -(y - 0.5) * 2 * w, 0)), mul(nn, 0.012 + 0.03 * v * (y - 0.5) - 5 * (x - 0.5) ** 2 * w * w * 4))), 4, 4, 0.006))
    for c, o in out.items():
        f.fig.add(kit.join(o, 'patches'), paint(c, 'cloth', edge=0.6), 'torso', detail=0.7)
    f.mantle('#e8b82a', r=0.135, drop=0.075, points=9, jag=0.05)
    f.mantle('#2a8ac8', r=0.11, drop=0.045, points=8, jag=0.04, y=0.01)
    f.loincloth('#4aa84a', 'cloth', long=0.22, tatter=1.0, belt='#5a3a20')
    quills(f, [paint(c, 'fur', edge=0.6) for c in ('#f0e4c0', '#c83a2a', '#2a8ac8')], 7, 0.13)
    f.beads('#e0d0a8', n=11, r=0.01, drop=0.1, teeth=True)
    L = 1.05
    parts, top, at = magic.shaft(L, 0.016, '#8a6a44', 0.03, 5, f.grip_at(L))
    glow = paint('#ffd84a', 'glow', emit=2.0)
    runes = []
    for y in (0.13, 0.22, 0.31):
        p = add(at(y) if callable(at) else (0, y, 0), (0, 0, 0.0165))
        runes += [tube([add(p, (-0.009, -0.014, 0)), add(p, (0.0, 0.012, 0.001)), add(p, (0.009, -0.014, 0))], 0.003, seg=5, samples=1), tube([add(p, (0, -0.02, 0)), add(p, (0, 0.022, 0))], 0.003, seg=5, samples=1)]
    parts += [(kit.join(runes, 'runes'), glow, 0.4), (kit.fuse([ball(top, 0.033), ball(add(top, (0.02, 0.025, 0.01)), 0.022), ball(add(top, (-0.022, 0.015, -0.008)), 0.024)], 0.004, 1), paint('#8a6a44', 'wood'), 0.8)]
    f.staff(parts)
    f.done()


@recipe('quickgrin_cutpurse')
def quickgrin_cutpurse():
    f = person('quickgrin_cutpurse', 0.68, '#c8906a', pose='dual', broad=0.8, legs=1.06, stance=0.05, crouch=0.045, tall=0.86, base=0.29, flare='#ff6a8a', motion=dict(cadence=2.3, attack='slash'))
    f.hands('fist', 'fist')
    f.sleeves('#2a1a1e', to=0.62)
    f.trousers('#2a1c20', 'leather', w=0.92)
    f.boots('#3a1a1c', high=0.75, fold='#5a2a28')
    f.vest('#9a1c2a', long=0.35, laces='#1c1418', trim='#1c1418', tatter=0.02)
    f.fig.add(kit.join([ball(f.on_chest(a, y), 0.022, sq=(1.2, 1, 0.3), sub=2) for a, y in ((0.55, 0.38), (-0.6, 0.33), (0.4, 0.29))], 'patches'), f.leather('#1c1418'), 'torso', detail=0.3)
    f.belt('#1c1418', 'gold', h=1.3)
    pouches(f, '#5a2a24', (-0.8, 0.85), 0.02)
    f.bracers('#1c1418', 'leather')
    f.head(age=0.0, jaw=0.86, chin=0.85, nose=0.55, nose_w=0.8, brow=0.5, cheek=1.05, ears='point', ear=0.75, mouth=0.8, eyes='#3a8a4a', eye_r=1.25)
    P, r = f.P, f.r
    f.fig.add(tube([P(-0.34, -0.42, 0.93), P(-0.05, -0.53, 1.02), P(0.24, -0.47, 0.98), P(0.42, -0.3, 0.88)], [r * 0.015, r * 0.05, r * 0.05, r * 0.015], seg=6), paint('#6a1c24', 'paint'), 'head', detail=0.3)
    f.hair('#1c1212', 'tied', 0.8)
    m = paint('#1c1212', 'fur', grain=0.7, edge=0.5)
    for q in (-1, 1):
        f.fig.add(kit.join([ball(P(q * (0.95 + 0.25 * math.sin(i / 8 * 2)), 0.0 - 0.27 * i, -0.25 + 0.06 * i), r * (0.2 - 0.008 * i), sq=(1, 0.95, 0.9), sub=2) for i in range(9)], 'braid'), m, 'head', detail=0.8)
        f.fig.add(ring(P(q * 1.18, -2.25, 0.25), r * 0.13, r * 0.06, seg=12), paint('gold', 'metal', rough=0.3), 'head', detail=0.2)
    f.fig.add(ring(P(0, 0.5, -0.05), r * 1.06, r * 0.13, sq=1.04, seg=34, flat=1.7), paint('#9a1c2a', 'cloth', edge=0.5), 'head', detail=0.6)
    # a tail and little horns of painted cloth: she dresses as a kobold
    f.horns('nub', '#c8502a', 0.24, ridges=2)
    tail(f, [(0, 0.0, -0.05), (0.0, -0.1, -0.13), (0.05, -0.18, -0.19), (0.13, -0.16, -0.21)], [0.022, 0.017, 0.012, 0.003], mat=f.leather('#9a1c2a'))
    f.hold('R', weapons.sword(0.24, 0.036, curve=0.09, profile=SCIM, guard='bar', guard_w=0.07, pommel='ball', grip=0.08, wrap='#1c1418'), (0.6, -HALF, 0), scale=1.1)
    f.hold('L', wand(0.2, '#2a1a24', '#ff5a8a'), (0.7, 0, 0))
    f.done()


@recipe('plumehat_chieftain')
def plumehat_chieftain():
    f = Folk('plumehat_chieftain', 0.62, 0.29, '#7a8a3a', pose='guard', broad=1.05, tall=0.86, flare='#ffd86a', cape=(0.575, -0.09), motion=dict(cadence=2.0, attack='slash'))
    f.hands('fist', 'fist', r=1.1)
    f.sleeves('#c8b48a', to=0.6, r=1.1, puff=0.3)
    f.trousers('#5a4026', 'leather')
    f.boots('#3a2616', high=0.7, fold='#6a4a2a')
    steel = paint('#a0a4a8', 'metal', rough=0.38, edge=0.9, vary=0.2, wash=1.0)
    hu.plate_torso(f.fig, f.J, steel, paint('#7a5a34', 'metal', rough=0.45), w=1.06)
    f.fig.add(rivets([front(f, a, y, 0.02) for a, y in ((0.7, 0.42), (-0.7, 0.42), (0.75, 0.3), (-0.75, 0.3))], 0.007), paint('#7a5a34', 'metal'), 'torso', detail=0.3)
    f.cape('#c82a1e', long=0.95, tatter=0.8, w=1.2, clasp='gold')
    f.belt('#3a2416', 'gold', h=1.6)
    f.loincloth('#6a4a2a', long=0.13, tatter=0.5, belt=None)
    f.head(r=0.08, age=0.4, jaw=1.1, chin=1.1, nose=1.7, nose_w=1.2, brow=1.0, cheek=1.2, ears='bat', ear=1.1, eyes='#ffd03a', eye_glow=1.6, eye_r=1.35)
    grin(f, '#efe4c0', 0.5, 9)
    hat(f, '#8a1f1c', brim=1.95, crown=0.8, curl=0.55, band='#d8a83a', kind='cloth', y=0.6)
    plume(f, (0.75, 1.0, 0.15), '#f4ecd8', 3.0, 0.5, (0.35, 0.75, -0.95), 0.55)
    plume(f, (0.8, 0.95, 0.0), '#e8b82a', 2.2, 0.36, (0.75, 0.6, -0.7), 0.6)
    s = weapons.sword(0.27, 0.05, thick=0.014, guard='bar', guard_w=0.1, pommel='ball', grip=0.08, metal=steel)
    f.hold('R', s, (0.15, -HALF, 0.1), scale=1.12)
    f.done()


@recipe('oversleeve_apprentice')
def oversleeve_apprentice():
    f = person('oversleeve_apprentice', 0.64, '#d8a482', pose='guard', broad=0.84, tall=0.82, base=0.28, flare='#8affa0', motion=dict(cadence=1.9, attack='slash', cast='hands'))
    f.hands('fist', 'open')
    f.robe('#2c5a34', under='#8a7a54', open_front=0.4, cuff=0.09, hang=0.12, folds=8, flare=1.12, width=1.1, hem=0.0, belt='#5a3a20', trim='#8a7a54', trim_kind='cloth')
    patchwork(f, ('#4a7a44', '#7a6a3a', '#3a4a5a'), 16, 0.026)
    f.head(age=0.0, jaw=0.86, chin=0.7, nose=0.5, nose_w=0.85, brow=0.4, cheek=1.0, ears='round', mouth=0.7, eyes='#4a3020', eye_r=1.35)
    f.hair('#7a4422', 'short', 1.0)
    P, r = f.P, f.r
    f.fig.add(kit.join([ball(P(q * 0.38 + dx, -0.02 + dy, 0.99), r * 0.035, sub=1) for q in (-1, 1) for dx, dy in ((-0.1, 0), (0.05, -0.08), (0.12, 0.03))], 'freckles'), paint('#a06a44', 'paint'), 'head', detail=0)
    f.fig.add(kit.join([tube([P(x, 0.92, 0.55), P(x * 1.2, 0.62, 1.0), P(x * 1.5 - 0.1, 0.3, 1.0)], [r * 0.12, r * 0.12, r * 0.01], seg=6) for x in (-0.45, -0.18, 0.12, 0.42)], 'fringe'), paint('#7a4422', 'fur', grain=0.8), 'head', detail=0.6)
    f.hood('#2c5a34', peak=0.5, open_=1.15, size=1.2)
    vials(f, ('#ff4a5a', '#4ab8ff', '#ffd84a', '#a85aff', '#5aff8a'), y=-0.05, r=0.02, out=1.22)
    f.straps('#5a3a20', cross=False)
    f.fig.add(box(add(f.J['hip'], (f.sw * 1.05, 0.0, -0.01)), (0.035, 0.07, 0.06), bevel=0.008), f.leather('#6a4426'), 'hips', detail=0.7)
    f.hold('R', wand(0.3, '#9a7448', '#8affa0', 0.008, gold=False), (0.35, 0, -0.15))
    f.done()


@recipe('scowling_cudgeller')
def scowling_cudgeller():
    f = person('scowling_cudgeller', 0.92, '#c08a68', pose='guard', broad=1.5, legs=0.94, hunch=0.03, tall=1.05, base=0.38, tris=8300, flare='#ffb06a', headY=0.83, motion=dict(attack='overhead', heavy=0.5))
    f.body(arm=1.5, leg=1.2, belly=1.1, gut=0.35, muscle=1.0, neck=1.8, hands=('fist', 'fist'), feet='none')
    f.trousers('#4a4436', w=1.12)
    f.boots('#3a2818', high=0.5)
    f.straps('#5a3a24', studs='iron')
    f.belt('#3a2416', 'iron', h=2.0)
    f.loincloth('#5a4a34', 'cloth', long=0.1, tatter=1.0, belt=None)
    f.bracers('#3a2618', 'leather', trim='iron')
    J = f.J
    for s in 'LR':
        a, b = J['elbow' + s], J['hand' + s]
        d = kit.norm(kit.sub(b, a))
        f.fig.add(kit.join([kit.aim(spike((math.sin(t) * f.arm_r * 1.05, y, math.cos(t) * f.arm_r * 1.05), (math.sin(t), 0, math.cos(t)), 0.026, 0.009, 6), d, lerp(a, b, 0.55)) for y in (-0.03, 0.03) for t in [i / 7 * 6.283 for i in range(7)]], 'studs'), paint('iron', 'metal', rough=0.4), 'fore' + s, detail=0.5)
    f.head(age=0.8, jaw=1.4, chin=1.25, nose=1.0, nose_w=1.6, brow=2.0, cheek=1.0, ears='round', ear=0.8, mouth=0.9, eyes='#2a1a10')
    scar(f, [(0.62, 0.62, 0.72), (0.5, 0.2, 0.96), (0.42, -0.35, 0.98)], 0.06)
    scar(f, [(-0.3, 0.95, 0.5), (-0.05, 0.85, 0.7), (0.15, 0.95, 0.5)], 0.05)
    P, r = f.P, f.r
    f.fig.add(kit.join([tube([P(q * 0.12, 0.36, 1.05), P(q * 0.4, 0.4, 1.0), P(q * 0.68, 0.52, 0.76)], [r * 0.09, r * 0.09, r * 0.03], seg=6) for q in (-1, 1)], 'brows'), paint('#3a2618', 'fur'), 'head', detail=0.3)
    f.hold('R', hafted.club(0.5, 0.02, 0.055, '#6a4a2c', knots=9, spikes=0), (0.3, 0, 0), scale=1.15)
    f.done()


@recipe('dunesash_prince')
def dunesash_prince():
    f = mummy('dunesash_prince', 0.9, '#c0ae86', 'guard', arm=0.7, leg=0.72, loose=9, tight=0.9, hands=('fist', 'open'), broad=0.98, base=0.32, tall=1.1, dark='#6a5638', flare='#4ae0d0', motion=dict(attack='slash', cadence=1.2))
    mummy_head(f, '#5af0e0', 2.4)
    P, r, J, sw = f.P, f.r, f.J, f.sw
    turq, gold = paint('#3a9a96', 'cloth', wash=1.0, edge=0.6, vary=0.2), paint('#a07a34', 'metal', rough=0.42, edge=0.8, vary=0.2)
    f.fig.add(ring(P(0, 0.55, -0.02), r * 1.1, r * 0.17, sq=1.04, seg=36, flat=1.8), turq, 'head', detail=0.7)
    f.fig.add(kit.join([sheet(lambda u, v, q=q: P(q * (0.18 + 0.4 * v) + (u - 0.5) * 0.36, 0.5 - 2.3 * v, -1.12 - 0.35 * math.sin(v * 2.2)), 5, 12, r * 0.07) for q in (-1, 1)], 'tails'), turq, 'head', detail=0.6)
    f.fig.add(cut_gem(P(0, 0.56, 1.16), r * 0.2, rot=(HALF, 0, 0)), paint('#d84a2a', 'gem', rough=0.08), 'head', detail=0.3)
    tomb_collar(f, [('#a07a34', 'metal'), ('#3a9a96', 'gem'), ('#a07a34', 'metal'), ('#8a4a2a', 'gem'), ('#a07a34', 'metal')], r=0.13, drop=0.06)
    f.bracers(gold)
    f.loincloth('#b89a5a', 'cloth', long=0.26, tatter=1.0, belt='#3a9a96')
    f.fig.add(sheet(lambda u, v: (-sw * 0.55 + (u - 0.5) * 0.06 - 0.03 * v, J['hip'][1] + 0.02 - 0.34 * v - 0.02 * abs(math.sin(u * 9)) * v, sw * 0.7 + 0.03 * math.sin(v * 3)), 6, 14, 0.007), turq, 'hips', detail=0.7)
    br, edge = paint('#a8722c', 'metal', rough=0.34, edge=0.85, vary=0.2), []
    path = [(0, 0.04, 0), (0, 0.17, 0), (0.012, 0.22, 0), (0.065, 0.27, 0), (0.09, 0.35, 0), (0.075, 0.44, 0), (0.03, 0.51, 0)]
    pts = [kit.F(p) for p in kit._spline([kit.V(p) for p in path], 7)]
    m = len(pts) - 1
    fn = lambda u, v: (lambda i, t: add(lerp(pts[i], pts[min(m, i + 1)], t), mul(kit.norm(kit.F(kit.V(kit.sub(pts[min(m, i + 1)], pts[max(0, i - 1)])).cross(kit.V((0, 0, 1))))), (0.5 - u) * (0.024 + 0.034 * math.sin(max(0, v - 0.35) / 0.65 * 3.0) ** 1.0) * (1 - max(0, v - 0.9) * 9))))(min(m - 1, int(v * m)), v * m - min(m - 1, int(v * m)))
    f.hold('R', [(sheet(fn, 6, 42, 0.011), br, 1.6), (limb((0, -0.075, 0), (0, 0.055, 0), 0.0125, 0.0125, seg=10), paint('#3a9a96', 'gem', rough=0.2), 0.6), (kit.join([ball((0, -0.085, 0), 0.02, sub=2), ring((0, 0.05, 0), 0.016, 0.007, seg=14)], 'fit'), gold, 0.5)], (0.35, -HALF, 0))
    f.done()


@recipe('furshoulder_mercenary')
def furshoulder_mercenary():
    f = person('furshoulder_mercenary', 0.84, '#b8866a', pose='guard', broad=1.4, legs=0.9, tall=1.06, base=0.35, tris=8300, flare='#ffc88a', headY=0.75, armR=(-0.35, 0.45), foreR=(-1.7, 0.2), motion=dict(attack='overhead', heavy=0.4))
    f.hands('fist', 'fist', r=1.1)
    f.sleeves(paint('#8a8c90', 'mail', edge=0.8), to=0.5, r=1.2)
    f.trousers('#3a3028', w=1.1)
    f.boots('#2c1e14', high=0.7)
    f.vest(paint('#8a8c90', 'mail', edge=0.8), long=0.5, w=1.08, collar=True, tatter=0.03)
    f.bracers('#4a3424', 'leather', trim='iron')
    wool = paint('#2c2420', 'fur', grain=0.8, edge=0.6)
    f.mantle(wool, r=0.135, drop=0.06, points=13, jag=0.03, fur='#3a302a')
    f.straps('#4a3020', cross=False, studs='iron')
    f.belt('#3a2416', 'iron', h=1.8)
    f.head(age=1.0, jaw=1.25, chin=1.1, nose=1.1, nose_w=1.3, brow=1.8, cheek=1.0, ears='round', eyes='#3a4a5a')
    f.hair('#3a2a20', 'short', 0.9)
    f.beard('#3a2a20', 1.0, width=1.05)
    moustache(f, '#3a2a20', 0.8, -0.35, 1.2)
    scar(f, [(-0.6, 0.72, 0.65), (-0.42, 0.35, 0.95), (-0.38, 0.0, 1.0)], 0.06)
    f.hold('R', weapons.flail(0.34, 0.15, 0.062, studs='blunt'), (0.1, 0, 0.05), scale=1.1)
    f.done()


@recipe('leatherapron_slaver')
def leatherapron_slaver():
    f = person('leatherapron_slaver', 0.92, '#b07a5a', pose='dual', broad=1.55, legs=0.9, tall=1.06, base=0.4, tris=8300, flare='#ffb07a', headY=0.83, motion=dict(attack='sweep', heavy=0.5))
    f.body(arm=1.45, leg=1.15, belly=1.2, gut=0.55, muscle=0.8, neck=1.8, hands=('fist', 'fist'), feet='none')
    J, sw, k = f.J, f.sw, f.k
    f.trousers('#3a2e24', w=1.15)
    f.boots('#241812', high=0.7)
    f.vest(paint('#7a5a44', 'mail', edge=0.7, vary=0.25), long=0.45, w=1.1, tatter=0.04)
    hide = f.leather('#4a2c1c')
    y0, y1, z0 = J['chest'][1] + 0.045, J['hip'][1] - 0.19, J['chest'][2]
    fn = lambda u, v: ((u - 0.5) * 2 * sw * (0.62 + 0.3 * min(1, v * 2.2)), y0 + (y1 - y0) * v, z0 + sw * (1.12 + 0.28 * math.sin(min(1, v * 1.35) * math.pi)) * math.cos((u - 0.5) * 1.5) + 0.02)
    f.fig.add(sheet(fn, 14, 22, 0.01), hide, weights=lambda p: {'torso': 1} if p[1] > J['waist'][1] else {'hips': 1}, detail=1.4)
    f.fig.add(kit.join([tube([fn(u, i / 14) for i in range(15)], 0.004, seg=5, samples=1) for u in (0.06, 0.94)] + [tube([fn(0.3, 0.55), fn(0.5, 0.58), fn(0.7, 0.55)], 0.004, seg=5)], 'stitches'), paint('#c8a878', 'cloth'), weights=lambda p: {'torso': 1} if p[1] > J['waist'][1] else {'hips': 1}, detail=0.3)
    f.belt('#241812', 'iron', h=1.6, w=1.32)
    iron = paint('#5a5a5e', 'metal', rough=0.45, edge=0.9, vary=0.2)
    for s in 'LR':
        f.pauldron(s, iron, 'iron', r=0.092, lames=2, spikes=2)
    f.bracers('#3a2418', 'leather', trim='iron')
    f.head(age=1.0, jaw=1.45, chin=1.0, nose=0.8, nose_w=1.7, brow=1.8, cheek=1.1, ears='round', eyes='#2a1810')
    f.hair('#1c1410', 'topknot', 0.8)
    f.beard('#1c1410', 0.45, width=0.6)
    scar(f, [(0.7, 0.45, 0.72), (0.45, 0.0, 0.98), (0.2, -0.6, 0.98)], 0.07)
    scar(f, [(-0.75, 0.1, 0.65), (-0.5, -0.2, 0.92)], 0.05)
    w = hafted.whip('leather')
    f.hold('R', w, (0.5, 0, 0), scale=1.1)
    f.hold('L', hafted.club(0.44, 0.019, 0.048, '#5a4028', knots=5, bands=(0.5, 0.8)), (0.35, 0, 0), scale=1.1)
    f.fig.add(chain([(sw * 0.95 + 0.004 * math.sin(i), J['hip'][1] + 0.01 - 0.028 * i, 0.02) for i in range(7)], 0.034, 0.024, 0.005), iron, 'hips', detail=0.6)
    f.done()


@recipe('oilcoat_bountyhunter')
def oilcoat_bountyhunter():
    f = person('oilcoat_bountyhunter', 0.88, '#b88a6c', pose='staff', broad=1.12, legs=1.04, tall=1.16, base=0.34, tris=8300, flare='#ffd89a', motion=dict(attack='thrust', cadence=1.2))
    f.hands('fist', 'fist')
    f.trousers('#3a3228', w=1.0)
    f.boots('#2a1c12', high=0.8, fold='#4a3220')
    steel = paint('#8a8e94', 'metal', rough=0.4, edge=0.9, vary=0.15)
    f.robe('#5a4630', under=None, open_front=1.25, cuff=0.052, hang=0.03, folds=7, flare=0.82, tatter=0.25, hem=0.09, belt=None, kind='leather')
    patchwork(f, ('#4a3826', '#6a5840'), 10, 0.03)
    J, sw = f.J, f.sw
    hu.plate_torso(f.fig, J, steel, paint('#5a4a34', 'metal'), w=1.12)
    for q in (-1, 1):  # turned-up lapels
        f.fig.add(sheet(lambda u, v: (q * (0.035 + sw * 0.75 * u), J['neck'][1] + 0.05 - 0.06 * u - 0.13 * v, J['chest'][2] + sw * (1.18 - 0.75 * u * u) * (0.55 + 0.6 * v) + 0.01), 6, 10, 0.009), f.leather('#4a3826'), 'torso', detail=0.7)
    f.belt('#2a1c12', 'iron', h=1.4, w=1.1)
    pouches(f, '#4a3220', (-0.7, 0.75), 0.022, 'iron')
    f.head(age=1.4, jaw=1.1, chin=1.15, nose=1.2, nose_w=1.0, brow=1.6, cheek=1.3, ears='round', eyes='#4a5a5a')
    f.hair('#8a8478', 'short', 0.9)
    f.beard('#8a8478', 0.35, width=0.95)
    moustache(f, '#8a8478', 0.9, -0.4, 1.2)
    hat(f, '#4a3220', brim=2.1, crown=0.75, curl=0.25, sag=0.15, wave=0.05, band='#241810', kind='leather')
    back = (0.0, J['chest'][1], J['chest'][2] - sw * 1.45)  # net and rope across the back
    rope = paint('#b09a68', 'cloth', edge=0.7)
    f.fig.add(kit.join([kit.transform(ring((0, 0, 0), 0.075 - 0.004 * i, 0.0095, seg=30), rot=(HALF + 0.1 * (i % 2), 0, 0), at=add(back, (0.05 + 0.004 * i, 0.03 - 0.006 * i, -0.012 * i))) for i in range(4)], 'rope'), rope, 'torso', detail=0.9)
    f.fig.add(kit.join([tube([add(back, (-0.09 + 0.026 * i + 0.012 * math.sin(j + i), 0.06 - 0.045 * j, -0.012 - 0.012 * math.sin(j * 1.3 + i))) for j in range(6)], 0.0042, seg=5, samples=2) for i in range(6)] + [tube([add(back, (-0.095 + 0.026 * i, 0.05 - 0.045 * j + 0.008 * math.sin(i * 2), -0.014)) for i in range(6)], 0.0042, seg=5, samples=2) for j in range(5)], 'net'), paint('#8a7a54', 'cloth', edge=0.7), 'torso', detail=1.0)
    f.straps('#2a1c12', cross=False)
    pole(f, hafted.halberd_head, 1.06, 0.0125, '#6a4a2c', collars=(0.88,))
    f.done()


@recipe('crownlet_bullfrog')
def crownlet_bullfrog():
    jade = paint('#1f7a34', 'skin', rough=0.15)
    b = frog('crownlet_bullfrog', '#34b04a', k=1.55, pupil='round', fat=1.15, sac=0.5, eye='#ffce3a', glow=1.3, eye_r=0.36, belly='#e8e4a8', dress=lambda b: [b.warts(jade, 0.016, 0.05, above(b.k, 0.09), sq=0.14)], flare='#ffe07a', motion=dict(cadence=1.0))
    P, r = b.P, b.r
    gold = paint('gold', 'metal', rough=0.22)
    tilt, at = (-0.1, 0, 0.24), P(0.05, 0.86, -0.12)
    R = r * 0.48
    wall = lambda u, v: (math.sin(u * 6.283) * R * (1 + 0.14 * v), r * 0.52 * v * (0.52 + 0.48 * abs(math.cos(u * 6.283 * 3))), math.cos(u * 6.283) * R * (1 + 0.14 * v))
    tips = [wall(i / 6, 1.0) for i in range(6)]
    b.fig.add(kit.transform(kit.join([sheet(wall, 60, 5, r * 0.06), ring((0, r * 0.03, 0), R * 1.02, r * 0.065, seg=32, flat=1.4)], 'crown'), rot=tilt, at=at), gold, 'head', detail=1.5)
    b.fig.add(kit.transform(kit.join([ball(p, r * 0.085, sub=2) for p in tips], 'pearls'), rot=tilt, at=at), paint('#f4f0e4', 'gem', rough=0.1), 'head', detail=0.4)
    b.fig.add(kit.transform(kit.join([ball((math.sin(a) * R * 1.05, r * 0.13, math.cos(a) * R * 1.05), r * 0.07, sub=2) for a in [i / 6 * 6.283 for i in range(6)]], 'rubies'), rot=tilt, at=at), paint('#e02a4a', 'gem', rough=0.06, emit=0.3), 'head', detail=0.3)
    b.done()


@recipe('plumhood_thief')
def plumhood_thief():
    f = person('plumhood_thief', 0.84, '#c89a78', pose='guard', broad=0.88, legs=1.08, stance=0.055, crouch=0.045, tall=1.02, base=0.32, flare='#c88aff', cape=(0.76, -0.1), motion=dict(attack='thrust', cadence=1.8))
    f.hands('fist', 'open')
    f.sleeves('#2c2834', to=0.6)
    f.trousers('#26232c', w=0.92)
    f.boots('#1c181e', high=0.85, fold='#3a2c40')
    f.vest('#2c2834', long=0.35, laces='#8a5aa0', w=1.0, trim='#4a2a54')
    f.cape('#4a2450', long=0.85, w=1.05, tatter=0.15, clasp='silver')
    f.belt('#5a3a24', 'gold', h=1.5)
    pouches(f, '#7a4e2c', (-1.15, -0.65, 0.5, 0.95, 1.4), 0.026)
    w, R = f.J['waist'], f.sw
    f.fig.add(kit.join([kit.transform(lathe([(0, 0.003), (0.0105, 0.0025), (0.0105, -0.0025), (0, -0.003)], seg=12), rot=(f.rnd.uniform(-1, 1), 0, f.rnd.uniform(-1, 1)), at=(math.sin(a) * R * 1.02 + f.rnd.uniform(-0.012, 0.012), w[1] - 0.022 + f.rnd.uniform(-0.004, 0.01), w[2] + math.cos(a) * R * 0.98 + f.rnd.uniform(-0.008, 0.012))) for a in (-0.65, 0.95) for _ in range(6)], 'coins'), paint('gold', 'metal', rough=0.25), 'hips', detail=0.4)
    f.bracers('#1c181e', 'leather')
    f.head(age=0.6, jaw=0.88, chin=1.2, nose=1.2, nose_w=0.8, brow=1.1, cheek=1.4, ears='round', eyes='#3a6a4a', eye_r=0.95)
    grin(f, '#f0e8d4', 0.36, 8)
    P, r = f.P, f.r
    moustache(f, '#2a1c18', 0.65, 0.2, 0.6)
    f.fig.add(tube([P(0, -0.78, 0.95), P(0, -1.1, 1.0), P(0, -1.3, 0.95)], [r * 0.12, r * 0.1, r * 0.01], seg=7), paint('#2a1c18', 'fur'), 'head', detail=0.3)
    f.hair('#2a1c18', 'short', 0.8)
    f.hood('#3a2440', peak=0.6, open_=1.05, size=1.1, tatter=0.1)
    s = weapons.sword(0.52, 0.02, thick=0.011, section='ridge', guard='disc', guard_w=0.075, pommel='ball', grip=0.09, wrap='#1c181e')
    basket = [tube([(0.002, 0.045, 0.0), (q * 0.04, 0.02, 0.014 * (1 - abs(q))), (q * 0.036, -0.035, 0.01), (0, -0.065, 0)], 0.0042, seg=6) for q in (-1, 1)]
    f.hold('R', list(s) + [(kit.join(basket, 'basket'), paint('silver', 'metal', rough=0.25), 0.6)], (0.75, 0, -0.05), scale=1.05)
    f.done()


@recipe('waxmoustache_conjurer')
def waxmoustache_conjurer():
    f = person('waxmoustache_conjurer', 0.84, '#d8a888', pose='guard', broad=1.05, legs=1.02, tall=1.14, base=0.33, flare='#ffd86a', cape=(0.78, -0.09), motion=dict(attack='slash', cast='hands', cadence=1.7))
    red, gold = paint('#b01c2a', 'cloth', edge=0.5), paint('gold', 'metal', rough=0.28)
    f.hands('fist', 'open')
    f.trousers('#5a1420', w=0.9)
    f.boots('#2a1a14', high=0.9, fold='#6a4a2a')
    f.vest('#b01c2a', 'cloth', long=0.32, trim='gold', w=1.05)
    J, sw, k = f.J, f.sw, f.k
    for s, q in (('L', 1), ('R', -1)):  # slashed, puffed sleeves and breeches
        a, b = J['shoulder' + s], J['elbow' + s]
        c = lerp(a, b, 0.42)
        d = kit.norm(kit.sub(b, a))
        o = ball((0, 0, 0), 0.064 * k, sq=(1, 1.25, 1), sub=4)
        f.fig.add(kit.aim(o, d, c), red, 'arm' + s, detail=0.8)
        f.fig.add(kit.join([kit.aim(tube([(math.sin(t) * 0.02 * k, 0.078 * k, math.cos(t) * 0.02 * k), (math.sin(t) * 0.066 * k, 0, math.cos(t) * 0.066 * k), (math.sin(t) * 0.02 * k, -0.078 * k, math.cos(t) * 0.02 * k)], [0.003, 0.011 * k, 0.003], seg=6, samples=5), d, c) for t in [i / 7 * 6.283 for i in range(7)]], 'slashes'), paint('#e8b83a', 'cloth', edge=0.5), 'arm' + s, detail=0.6)
        f.fig.add(limb(b, lerp(b, J['hand' + s], 0.9), 0.033 * k, 0.027 * k), red, 'fore' + s, detail=0.5)
        f.fig.add(kit.aim(lathe([(0.03 * k, 0.022), (0.05 * k, 0.012), (0.052 * k, 0.0), (0.03 * k, -0.01)], seg=20), kit.norm(kit.sub(J['hand' + s], b)), lerp(b, J['hand' + s], 0.85)), paint('#f0e8dc', 'cloth', edge=0.4), 'fore' + s, detail=0.6)
        t = lerp(J['hip' + s], J['knee' + s], 0.4)
        f.fig.add(ball(t, 0.073 * k, sq=(1, 1.15, 1.05), sub=4), red, 'leg' + s, detail=0.8)
        f.fig.add(kit.join([tube([add(t, (math.sin(e) * 0.03 * k, 0.075 * k, math.cos(e) * 0.03 * k)), add(t, (math.sin(e) * 0.076 * k, 0, math.cos(e) * 0.078 * k)), add(t, (math.sin(e) * 0.03 * k, -0.078 * k, math.cos(e) * 0.03 * k))], [0.003, 0.011 * k, 0.003], seg=6, samples=5) for e in [i / 7 * 6.283 for i in range(7)]], 'slashes'), paint('#e8b83a', 'cloth', edge=0.5), 'leg' + s, detail=0.6)
    f.belt('#2a1a14', 'gold', h=1.5, gem='#4ad0ff')
    f.fig.add(kit.join([kit.transform(ring((0, 0, 0), 0.05 * k + 0.006 * (i % 2), 0.0085, seg=34, flat=0.7), at=add(J['neck'], (0, 0.012 - 0.007 * i, 0.006))) for i in range(3)], 'ruff'), paint('#f0e8dc', 'cloth', edge=0.4), 'torso', detail=0.9)
    f.cape('#8a1420', long=0.72, trim='gold', w=0.9, half='L', clasp='gold')
    f.head(age=0.5, jaw=1.0, chin=1.05, nose=1.3, nose_w=0.95, brow=1.3, cheek=1.1, ears='round', eyes='#3a2a1a', eye_r=1.05)
    f.hair('#2a1a14', 'long', 0.6)
    moustache(f, '#1c100c', 1.7, 1.0, 1.35)
    P, r = f.P, f.r
    f.fig.add(tube([P(0, -0.75, 0.98), P(0, -1.15, 1.08), P(0, -1.4, 1.05)], [r * 0.13, r * 0.09, r * 0.01], seg=7), paint('#1c100c', 'fur'), 'head', detail=0.3)
    hat(f, '#a01826', brim=2.15, crown=0.75, curl=0.75, band='#e8b83a')
    f.fig.add(kit.join([ball(P(math.sin(a) * 2.1, 0.55 + 0.75 * abs(math.sin(a)) ** 1.5, math.cos(a) * 2.18 - 0.08), r * 0.06, sub=2) for a in [i / 30 * 6.283 for i in range(30)]], 'braid'), gold, 'head', detail=0.5)
    plume(f, (0.8, 1.0, 0.1), '#f0e4d0', 3.2, 0.55, (0.3, 0.8, -1.0), 0.6)
    plume(f, (0.85, 0.95, -0.1), '#e8b83a', 2.5, 0.4, (0.7, 0.6, -0.9), 0.65)
    f.hold('R', wand(0.28, '#1c1420', '#ffe06a', 0.009, 2.8) + [(kit.join([crystal((math.sin(a) * 0.035, 0.24 + 0.012 * i, math.cos(a) * 0.035), (math.sin(a), 0.5, math.cos(a)), 0.022, 0.005, 4) for i, a in enumerate((0, 1.3, 2.6, 3.9, 5.2))], 'sparks'), paint('#fff0a0', 'glow', emit=2.8), 0.4)], (0.3, 0, -0.2))
    f.done()


@recipe('redstripe_berserker')
def redstripe_berserker():
    f = person('redstripe_berserker', 0.98, '#b87f60', pose='guard', broad=1.5, legs=0.98, hunch=0.03, stance=0.05, tall=1.16, base=0.4, tris=8400, flare='#ff6a4a', headY=0.89, cape=(0.87, -0.12), motion=dict(attack='great', cadence=2.0, heavy=0.4, twitch=0.3))
    f.body(arm=1.45, leg=1.2, belly=0.88, muscle=1.35, neck=1.6, hands=('fist', 'fist'), feet='none')
    f.trousers('#4a3a2c', w=1.08)
    f.boots('#3a2616', high=0.75, fold='#6a5a48')
    iron = paint('#6a6c70', 'metal', rough=0.45, edge=0.95, vary=0.25, wash=1.0)
    f.pauldron('R', iron, 'iron', r=0.095, lames=3, spikes=1)
    f.bracers(iron, trim='iron')
    f.straps('#4a2e1c', studs='iron')
    J, sw = f.J, f.sw
    f.fig.add(sheet(lambda u, v: (math.sin((u - 0.5) * 1.9) * sw * 0.98, J['waist'][1] + 0.05 - 0.09 * v - 0.02 * abs(u - 0.5), J['waist'][2] + math.cos((u - 0.5) * 1.9) * sw * 0.98 + 0.012), 14, 7, 0.012), iron, 'torso', detail=0.9)
    f.belt('#3a2416', 'iron', h=1.8, skull=True)
    f.loincloth('#6a5a48', 'fur', long=0.2, tatter=0.8, belt=None)
    f.cape(paint('#6a645e', 'fur', grain=0.9, edge=0.5), long=0.8, tatter=0.7, w=1.1, clasp=None)
    f.mantle('#7a736c', r=0.16, drop=0.08, points=13, jag=0.04, fur='#8a837a', kind='fur')
    f.head(age=0.9, jaw=1.3, chin=1.2, nose=1.0, nose_w=1.3, brow=2.0, cheek=1.2, ears='round', mouth=1.0, eyes='#fff4e0', eye_glow=1.4, eye_r=1.35)
    grin(f, '#e8dcc0', 0.4, 9)
    f.hair('#7a3a1c', 'wild', 1.3)
    f.beard('#7a3a1c', 1.3, braids=2)
    face_paint(f, '#d01c1c', [[(-0.75, 0.62 + 0.2 * i, 0.62 - 0.12 * i), (0, 0.55 + 0.2 * i, 1.03 - 0.12 * i), (0.75, 0.62 + 0.2 * i, 0.62 - 0.12 * i)] for i in range(2)] + [[(q * 0.45, 0.02, 0.98), (q * 0.5, -0.3, 0.95)] for q in (-1, 1)], 0.1)
    s = weapons.sword(0.84, 0.088, thick=0.02, guard='flared', guard_w=0.23, pommel='wheel', grip=0.19, wrap='#5a2418')
    f.hold('R', s, (0.25, 0, -0.1), scale=1.0)
    f.done()


@recipe('bonefetish_ogress')
def bonefetish_ogress():
    f = Folk('bonefetish_ogress', 1.08, 0.43, '#c8a07a', pose='staff', broad=1.5, legs=0.9, stance=0.03, headY=0.99, neckY=0.9, tall=1.32, tris=8400, flare='#c86aff', upper=0.2, fore=0.2, motion=dict(attack='slam', heavy=0.6, cadence=1.0))
    f.hands('fist', 'open', r=1.35, neck=1.4, arm=1.3)
    f.robe('#4a2468', under='#2c1a3e', open_front=0.55, cuff=0.09, hang=0.12, folds=9, tatter=0.8, hem=0.05, belt=None, width=1.05)
    f.mantle('#6a3a8a', r=0.17, drop=0.12, points=9, jag=0.05)
    f.mantle('#3a1c54', r=0.135, drop=0.07, points=9, jag=0.05, y=0.01)
    f.belt('#5a3a24', 'bronze', h=1.8, skull=True)
    bone, J, sw = paint('#e0d4b4', 'bone', edge=0.6), f.J, f.sw
    out = []
    for i in range(9):
        a = -1.5 + 3.0 * i / 8
        p = (math.sin(a) * sw * 1.02, J['waist'][1] - 0.035, J['waist'][2] + math.cos(a) * sw * 0.98)
        L = 0.06 + 0.03 * (i % 2)
        q = add(p, (math.sin(a) * 0.012, -L, math.cos(a) * 0.012))
        out += [limb(p, q, 0.006, 0.006, seg=7), ball(q, 0.011, sub=2), ball(add(q, (0.008, -0.002, 0)), 0.0085, sub=2)]
    f.fig.add(kit.join(out, 'fetishes'), bone, 'hips', detail=1.0)
    f.beads('#e0d4b4', n=11, r=0.013, drop=0.12, teeth=True)
    f.head(r=0.092, age=0.7, jaw=1.3, chin=1.05, nose=0.8, nose_w=1.5, brow=1.2, cheek=1.35, ears='point', ear=0.8, mouth=1.0, eyes='#c87aff', eye_glow=1.6)
    f.tusks(0.6)
    f.hair('#2a1c1c', 'long', 1.1)
    P, r = f.P, f.r
    scar(f, [(-0.55, 0.65, 0.72), (-0.4, 0.15, 0.96), (-0.45, -0.3, 0.92)], 0.06, '#e8c8a8')
    silver = paint('silver', 'metal', rough=0.22)
    f.fig.add(kit.join([ring(P(q * 1.12, -0.42, 0.1), r * 0.24, r * 0.06, rot=(0, 0, HALF), seg=18) for q in (-1, 1)] + [ball(P(q * 1.12, -0.75, 0.1), r * 0.12, sub=2) for q in (-1, 1)], 'earrings'), silver, 'head', detail=0.7)
    L = 1.1
    parts, top, at = magic.shaft(L, 0.02, '#6a4a2c', 0.03, 8, f.grip_at(L))
    brass = paint('#c8963a', 'metal', rough=0.28, edge=0.8)
    y0, y1 = 0.12, top[1] - 0.04
    twist = tube([(math.sin(t * 11) * 0.024, y0 + (y1 - y0) * t, math.cos(t * 11) * 0.024) for t in [i / 18 for i in range(19)]], [0.004] + [0.011] * 17 + [0.004], seg=7, samples=2)
    parts += [(twist, paint('#5a3c22', 'wood'), 0.9), (kit.join([lathe([(0, 0.11), (0.018, 0.085), (0.038, 0.03), (0.034, -0.02), (0.026, -0.045), (0, -0.045)], c=top, seg=20), ring(add(top, (0, -0.035, 0)), 0.029, 0.007, seg=20)] + [spike(add(top, (math.sin(a) * 0.03, 0.02, math.cos(a) * 0.03)), (math.sin(a), 0.5, math.cos(a)), 0.045, 0.011, 6) for a in [i / 5 * 6.283 for i in range(5)]], 'tip'), brass, 1.2)]
    f.staff(parts)
    f.done()


@recipe('scorchsilk_battlewitch')
def scorchsilk_battlewitch():
    f = person('scorchsilk_battlewitch', 0.86, '#d8a488', pose='guard', broad=0.94, legs=1.06, tall=1.08, base=0.33, tris=8300, flare='#ff7a2a', armL=(-0.5, 0.6), foreL=(-1.3, 0.2), motion=dict(attack='slash', cast='hands', cadence=1.8))
    f.hands('fist', 'open', arm=0.72, neck=0.85)
    f.robe('#a81c1c', trim='#1c1214', trim_kind='leather', under='#1c1214', open_front=0.9, cuff=0.07, hang=0.09, folds=9, flare=0.95, tatter=0.55, hem=0.06, belt=None, flames=True, width=0.95)
    f.vest('#1c1214', long=0.12, laces='#c84a1c', w=1.0, trim='#a81c1c')
    f.belt('#1c1214', 'bronze', h=1.5)
    brass = paint('#a8762e', 'metal', rough=0.38, edge=0.9, vary=0.25, wash=1.0)
    for s in 'LR':
        f.pauldron(s, brass, 'bronze', r=0.072, lames=3, spikes=1)
    f.bracers(brass)
    f.head(age=0.05, jaw=0.86, chin=0.9, nose=0.7, nose_w=0.8, brow=0.9, cheek=1.2, ears='round', mouth=0.7, eyes='#ff9a3a', eye_glow=1.2, eye_r=1.15)
    f.hair('#d8401a', 'long', 1.3, wind=0.5)
    f.circlet(brass, points=3, rise=0.3, gem='#ff7a1a')
    s = weapons.sword(0.5, 0.05, curve=0.12, profile=SCIM, guard='disc', guard_w=0.08, pommel='ball', metal=paint('#d0d2d6', 'metal', rough=0.2), fit=brass, wrap='#5a1418')
    etch = [tube([(-0.12 * 0.5 * math.sin((0.02 + t0 + dt) * 0.76 * HALF) ** 2 + (0.007 if j % 2 else -0.007), 0.13 + 0.38 * (t0 + dt), z) for j, dt in enumerate((0, 0.05, 0.1, 0.15))], [0.001, 0.0045, 0.0045, 0.001], seg=5, samples=3) for t0 in (0.0, 0.2, 0.4, 0.6) for z in (-0.008, 0.008)]
    f.hold('R', list(s) + [(kit.join(etch, 'etching'), paint('#ff8a2a', 'glow', emit=2.4), 0.6)], (0.4, 0, 0), scale=1.05)
    f.done()


@recipe('dentplate_grumbler')
def dentplate_grumbler():
    f = person('dentplate_grumbler', 0.86, '#c0907a', pose='guard', broad=1.42, legs=0.9, tall=1.05, base=0.38, tris=8400, flare='#ffd89a', headY=0.77, motion=dict(attack='slash', heavy=0.5, cadence=1.2))
    f.hands('fist', 'fist', r=1.15)
    a, b, c = paint('#9a9ea4', 'metal', rough=0.42, edge=0.95, vary=0.2, wash=1.0), paint('#8a6a44', 'metal', rough=0.5, edge=0.9, vary=0.25, wash=1.0), paint('#6a7480', 'metal', rough=0.45, edge=0.9, vary=0.2)
    f.trousers('#4a4238', 'mail', w=1.12)
    f.plate(a, b, w=1.08, shoulders=None)
    f.pauldron('R', c, b, r=0.1, lames=4)
    f.pauldron('L', b, a, r=0.085, lames=2, spikes=1)
    J, sw = f.J, f.sw
    f.fig.add(kit.join([ball(front(f, x, y, 0.012), 0.03, sq=(1.1, 0.9, 0.3), sub=3) for x, y in ((0.4, 0.36), (-0.35, 0.3))], 'patches'), c, 'torso', detail=0.4)
    f.fig.add(rivets([add(front(f, x, y, 0.017), (math.sin(t) * 0.022, math.cos(t) * 0.018, 0.004)) for x, y in ((0.4, 0.36), (-0.35, 0.3)) for t in (0.8, 2.4, 3.9, 5.5)], 0.005), b, 'torso', detail=0.2)
    f.belt('#3a2416', 'iron', h=1.6)
    f.loincloth('#5a3a2c', 'cloth', long=0.15, tatter=0.6, belt=None)
    f.head(age=1.1, jaw=1.3, chin=1.1, nose=1.3, nose_w=1.6, brow=1.9, cheek=1.1, ears='round', mouth=0.9, eyes='#4a5a6a', eye_r=0.85)
    f.hair('#8a7a68', 'short', 0.9)
    f.beard('#8a7a68', 0.5, width=0.8)
    cap(f, a, rim=b, y=0.32, h=1.22, w=1.12, brim=0.22)
    f.hold('R', weapons.axe(0.52, 1, reach=0.13, height=0.2, metal=paint('#7a7e84', 'metal', rough=0.35), wood='#6a4a2c'), (0.4, -HALF, 0), scale=1.15)
    f.hold('L', weapons.kite(0.52, 0.33, face='#6a4a34', charge='#a8a08a', device='chevron', rim=a), (0, 0.3, 0), at=(0.04, 0, 0.055), scale=1.05)
    f.done()


@recipe('alabaster_oracle')
def alabaster_oracle():
    f = Folk('alabaster_oracle', 0.98, 0.37, '#dcd0bc', 'stone', pose='staff', broad=0.98, tall=1.3, tris=8400, flare='#ffb84a', skin_kw=dict(rough=0.4, wash=0.7, vary=0.1), motion=dict(attack='slam', cast='staff', heavy=0.6, cadence=0.8), **neck_up(0.98))
    granite = paint('#7a7c80', 'stone', rough=0.25, edge=0.7, vary=0.2)
    pale = paint('#d0c4b0', 'stone', rough=0.45, wash=0.95, edge=0.6)
    f.hands('fist', 'open', r=1.05, neck=0.95)
    f.robe(pale, under=granite, open_front=0.4, cuff=0.075, hang=0.13, folds=13, flare=1.02, belt=None)
    J, sw, k = f.J, f.sw, f.k
    folds = []
    for i in range(7):  # a carved shawl across the breast
        t = i / 6
        folds.append(tube([(-sw * 1.02, J['shoulderR'][1] + 0.025 - 0.05 * t, J['chest'][2] - 0.01), (-sw * 0.3, J['chest'][1] + 0.05 - 0.12 * t, J['chest'][2] + sw * 0.98), (sw * 0.5, J['chest'][1] - 0.02 - 0.14 * t, J['chest'][2] + sw * 0.88), (sw * 0.95, J['waist'][1] + 0.03 - 0.07 * t, J['chest'][2])], 0.0145, seg=8, samples=5))
    f.fig.add(kit.join(folds, 'shawl'), granite, 'torso', detail=1.5)
    f.mantle(granite, r=0.12, drop=0.05, points=10, jag=0.008)
    f.belt(granite, paint('#ffb03a', 'gem', rough=0.1, emit=0.4), h=1.2)
    f.head(age=0.05, jaw=0.92, chin=0.95, nose=0.95, nose_w=0.75, brow=1.1, cheek=1.1, ears='round', mouth=0.6, eyes='#ffb84a', eye_glow=1.8)
    P, r = f.P, f.r
    f.fig.add(kit.fuse([ball(P(0, 0.35, -0.2), r * 1.04, sq=(1.02, 0.9, 1.05)), ball(P(0, 0.35, -1.3), r * 0.5, sq=(1.1, 0.9, 0.9))] + [tube([P(q * 0.1, 0.95, 0.75), P(q * 0.75, 0.65, 0.6), P(q * 1.02, 0.1, 0.0), P(q * 0.7, 0.15, -0.8)], [r * 0.16, r * 0.24, r * 0.22, r * 0.16], seg=9) for q in (-1, 1)], 0.004, 1), granite, 'head', detail=1.2)
    f.fig.add(kit.join([crystal(P(x * 0.8, 0.9 - 0.15 * abs(x), 0.55 - 0.55 * abs(x)), (x * 0.35, 1, -0.05), r * (1.15 - 0.45 * abs(x)), r * 0.15, 5) for x in (-1, -0.5, 0, 0.5, 1)] + [ring(P(0, 0.72, -0.05), r * 1.02, r * 0.09, rot=(-0.12, 0, 0), seg=30, flat=1.5)], 'crown'), pale, 'head', detail=1.0)
    amber = paint('#ff9a1e', 'glow', emit=1.0)
    cr = []
    for u0 in (0.18, 0.36, 0.62, 0.82):
        pts = [f.robe_fn(u0 + 0.02 * math.sin(i * 2.1 + u0 * 9), 0.45 + 0.09 * i) for i in range(6)]
        cr.append(tube([(p[0] * 1.02, p[1], p[2] * 1.02) for p in pts], [0.001, 0.0045, 0.004, 0.0045, 0.003, 0.001], seg=5, samples=1))
    f.fig.add(kit.join(cr, 'amber veins'), amber, 'hips', detail=0.5)
    L = 1.08
    parts, top, _ = magic.shaft(L, 0.0165, '#7a7c80', 0.004, 3, f.grip_at(L))
    parts = [(parts[0][0], granite, 1.0)]
    parts += [(kit.join([crystal(add(top, (0, 0.0, 0)), kit.norm((x, 1, z)), L2, R2, 6) for x, z, L2, R2 in ((0, 0, 0.17, 0.034), (0.45, 0.15, 0.11, 0.022), (-0.45, 0.1, 0.12, 0.022), (0.05, -0.5, 0.1, 0.02), (0.0, 0.5, 0.09, 0.018))], 'crystal'), paint('#ffa52a', 'glow', emit=1.5), 1.2), (kit.join([tube([add(top, (0, -0.05, 0)), add(top, (math.sin(a) * 0.045, -0.02, math.cos(a) * 0.045)), add(top, (math.sin(a) * 0.055, 0.045, math.cos(a) * 0.055))], [0.016, 0.0145, 0.004], seg=8) for a in (0.5, 2.6, 4.7)], 'fingers'), pale, 0.7)]
    f.staff(parts)
    f.done()
