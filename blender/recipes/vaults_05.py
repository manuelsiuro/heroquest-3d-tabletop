"""json/items_05.json: the vault's soldiers, the yaktaurs and tengu, and what stands guard at the bottom."""

import math
import random

from families import hafted, heads, humanoid as hu, magic, quadruped, weapons, wings
from families.beast import Beast
from families.folk import POSES, Folk
from families.shapes import chain, hull, rivets, spike
from families.tomb import nemes
from families.wings import feather
from lib import kit, surface
from lib.anatomy import head as human_head, plinth
from lib.figure import Figure
from lib.kit import add, ball, lathe, lerp, limb, mul, ring, sheet, tube
from lib.mats import paint
from recipes import recipe
from recipes.coiled_04 import pole
from recipes.folk_04 import grin

HALF = math.pi / 2


def tower(color, rim, charge, w=0.27, h=0.46, device='key'):
    """A curved door of a shield, held by its middle."""
    face, m, c = paint(color, 'metal', rough=0.4, vary=0.08), paint(rim, 'metal', rough=0.34), paint(charge, 'metal', rough=0.3)

    def P(x, y, lift=0.0):
        a = x * 0.95
        return (math.sin(a) * w / 1.63, y * h / 2 + (0.016 * (1 - x * x) if y > 0 else 0), (math.cos(a) - 0.7) * 0.15 + lift)
    loop = [P(-1 + i / 6, 1) for i in range(12)] + [P(1, 1 - i / 6) for i in range(12)] + [P(1 - i / 6, -1) for i in range(12)] + [P(-1, -1 + i / 6) for i in range(13)]
    out = [(sheet(lambda u, v: P((u - 0.5) * 2, 1 - 2 * v), 22, 26, 0.013), face, 1.8), (tube(loop, 0.0095, seg=8, samples=1), m, 0.9)]
    if device == 'key':
        out += [(kit.join([ring(P(0, 0.35, 0.02), 0.032, 0.008, rot=(HALF, 0, 0), seg=20), tube([P(0, 0.22, 0.02), P(0, -0.55, 0.02)], 0.009, seg=7), tube([P(0, -0.5, 0.02), P(0.3, -0.5, 0.02)], 0.008, seg=6), tube([P(0, -0.32, 0.02), P(0.22, -0.32, 0.02)], 0.008, seg=6)], 'key'), c, 0.8)]
    else:
        out += [(sheet(lambda u, v, x=x: P(x + (u - 0.5) * 0.16, 0.94 - 1.88 * v, 0.012), 4, 18, 0.008), m, 0.6) for x in (-0.55, 0.55)]
        out += [(kit.aim(lathe([(0, 0.035), (0.035, 0.025), (0.055, 0.0), (0, 0)], seg=24), (0, 0, 1), P(0, 0.05, 0.005)), c, 0.8)]
    out.append((rivets([P(x, y, 0.012) for x in (-0.88, 0.88) for y in (-0.85, -0.5, -0.17, 0.17, 0.5, 0.85)], 0.0065), c, 0.2))
    return out


def helm_eyes(f, color, glow=2.0):
    f.fig.add(kit.join([ball(f.P(q * 0.4, 0.1, 0.93), f.r * 0.12, sq=(1.5, 0.6, 0.6), sub=2) for q in (-1, 1)], 'eyes'), paint(color, 'glow', emit=glow), 'head', detail=0.4)


def headless(f, r=0.066):
    """No face under the helm: only the points round it."""
    f.r = r * f.k ** 0.75
    f.P, f.hb = hu.on_head(f.J, f.r), 'head'
    f.fig.add(limb(add(f.J['neck'], (0, -0.04, 0)), f.J['head'], 0.034 * f.k, 0.034 * f.k), f.skin, 'torso', detail=0.4)


# ---------------------------------------------------------------- the strongroom's people


@recipe('strongroom_halberdier')
def strongroom_halberdier():
    f = Folk('strongroom_halberdier', 0.87, 0.33, '#c09070', pose='staff', broad=1.06, tall=1.12, flare='#a8c8ff', motion=dict(attack='thrust'), armL=(-0.45, 0.45), foreL=(-1.2, 0.0))
    f.body(arm=0.9, leg=0.92, hands=('fist', 'fist'), feet='none')
    f.trousers('#2a3040', 'mail')
    m, t = f.plate('#a8afb8', 'silver', w=1.0)
    f.loincloth('#1c2a5a', 'cloth', long=0.27, tatter=0.0, belt='#3a2416')
    navy, silver = paint('#1c2a5a', 'cloth', edge=0.5), paint('silver', 'metal', rough=0.24)
    ch, sw = f.J['chest'], f.sw
    front = lambda u, v: ((u - 0.5) * sw * (1.0 + 0.1 * v), ch[1] + 0.055 - 0.17 * v, ch[2] + sw * (1.05 - 0.1 * v - 0.3 * abs(u - 0.5)))
    f.fig.add(sheet(front, 14, 14, 0.008), navy, 'torso', detail=1.0)
    c = lambda x, y: add(front(0.5 + x, 0.5 - y), (0, 0, 0.007))
    f.fig.add(kit.join([tube([c(0, 0.3), c(0, -0.36)], 0.0065, seg=6), tube([c(0, -0.32), c(0.18, -0.32)], 0.0055, seg=6), tube([c(0, -0.18), c(0.13, -0.18)], 0.0055, seg=6), ring(c(0, 0.36), 0.017, 0.0055, rot=(HALF, 0, 0), seg=16)], 'key'), silver, 'torso', detail=0.6)
    headless(f)
    hu.visor_helm(f.fig, f.J, f.r, m, silver, open_face=False, slit=0.14, plume='#1c2a5a')
    pole(f, hafted.halberd_head, 0.92, 0.0125, '#5a3c24', collars=(0.75,))
    f.hold('L', tower('#8d949e', 'silver', 'silver'), (0, 0.4, 0), at=(0.03, -0.02, 0.055))
    f.done()


@recipe('bastion_keybearer')
def bastion_keybearer():
    f = Folk('bastion_keybearer', 0.95, 0.36, '#b98a63', pose='guard', broad=1.25, tall=1.06, tris=8300, flare='#ffd86a', cape=(0.87, -0.1), motion=dict(attack='slash', heavy=0.35))
    f.body(arm=1.05, leg=1.0, hands=('fist', 'fist'), feet='none')
    f.trousers('#2a3040', 'mail')
    m, gold = f.plate('#9aa2ae', 'gold', w=1.06, shoulders=0.092)
    J, sw = f.J, f.sw
    for s, q in (('L', 1), ('R', -1)):  # wings of gilt steel rise from the shoulders
        sh = J['shoulder' + s]
        for i in range(6):
            a = 0.15 + i * 0.24
            f.fig.add(feather(add(sh, (q * (0.055 - 0.008 * i), 0.03 + 0.01 * i, 0.03 - 0.022 * i)), (q * math.cos(a) * 0.9, math.sin(a) + 0.2, -0.42), 0.155 - 0.008 * abs(i - 3), 0.024, (0, 0.1, 1)), gold if i % 2 else m, 'arm' + s, detail=0.6)
    f.cape('#1f46a8', long=1.0, trim='gold')
    f.loincloth('#1f46a8', 'cloth', long=0.26, tatter=0.0, belt='#2a1c14')
    f.belt('#2a1c14', 'gold', h=1.3, gem='#4a9aff')
    headless(f)
    hu.visor_helm(f.fig, J, f.r, m, gold, open_face=False, slit=0.18, plume=None)
    f.fig.add(hu.circlet(f.P, f.r * 1.12, points=9, rise=0.42, y=0.55), gold, 'head', detail=0.8)
    f.hold('R', weapons.sword(0.6, 0.075, thick=0.017, guard='flared', guard_w=0.18, pommel='wheel', grip=0.13, fit=paint('gold', 'metal', rough=0.28)), (0.5, 0, 0))
    f.hold('L', weapons.kite(0.52, 0.34, face='#1f46a8', charge='#d8a83a', rim=paint('gold', 'metal', rough=0.3), boss=paint('gold', 'metal', rough=0.28), device='cross'), (0, 0.4, 0), at=(0.03, 0, 0.06))
    f.done()


@recipe('strongroom_arbalester')
def strongroom_arbalester():
    f = Folk('strongroom_arbalester', 0.87, 0.33, '#c89a78', pose='bow', broad=0.98, flare='#a8f0ff')
    f.body(arm=0.85, leg=0.88, belly=0.75, hands=('fist', 'fist'), feet='none')
    f.trousers('#2a3036')
    f.vest('#1a6a6a', long=0.36, w=1.02, trim=None)
    silver = paint('#b8bfc6', 'metal', rough=0.24, edge=0.8)
    hu.plate_torso(f.fig, f.J, silver, paint('silver', 'metal', rough=0.24), w=1.1)
    for s in 'LR':
        f.pauldron(s, silver, 'silver', r=0.058, lames=3)
    f.bracers('silver')
    f.boots('#2c2620', high=0.9, fold='#4a3a2a')
    f.belt('#3a2416', 'gold')
    f.head(age=0.45, jaw=1.05, chin=1.0, nose=1.0, brow=1.1, ears=None, mouth=0.5, eyes='#2a5a6a')
    P, r = f.P, f.r
    sal = lathe([(0, 1.3), (0.55, 1.2), (0.98, 0.78), (1.16, 0.2), (1.24, -0.12)], seg=40)  # a sallet: long tail, no visor
    kit.solidify(sal, 0.1)
    kit.deform(sal, lambda p: (p[0] * (1 - 0.18 * max(0, -p[2])), p[1] - 0.55 * max(0, -p[2]) ** 2 * (p[1] < 0.6), p[2] * (1.5 if p[2] < 0 and p[1] < 0.6 else 1.08)))
    kit.transform(sal, scale=r * 0.94, at=P(0, 0.42, -0.08))
    f.fig.add(sal, silver, 'head', detail=1.4)
    f.fig.add(tube([P(0, 0.9, 0.98), P(0, 1.58, 0.42), P(0, 1.66, -0.3), P(0, 1.1, -1.12), P(0, 0.35, -1.55)], r * 0.07, seg=7, sq=1.5), paint('gold', 'metal', rough=0.3), 'head', detail=0.5)
    f.quiver('#4a3020', n=7, fletch='#1a6a6a', trim='gold', long=0.6)
    gold = paint('gold', 'metal', rough=0.3)
    f.hold('L', weapons.crossbow(0.46, 0.46, wood='#4a2c1a', metal=paint('steel', 'metal'), fit=gold, brass=gold), (HALF - 0.1, 0, 0), at=(0, 0.02, 0.05))
    f.done()


@recipe('brandmask_summoner')
def brandmask_summoner():
    f = Folk('brandmask_summoner', 0.9, 0.34, '#a87c62', pose='staff', broad=1.1, tall=1.12, flare='#ff5a1e', cape=(0.83, -0.1))
    f.hands('fist', 'open')
    f.robe('#6a1418', trim='iron', under='#2a1c1c', open_front=0.5, belt='#2a1c18', cuff=0.07, hang=0.09, folds=9, tabard='#3a3436', tab_trim='bronze')
    bronze, iron = paint('#7a5a34', 'metal', rough=0.42, edge=0.85), paint('#3c3a3e', 'metal', rough=0.4, edge=0.85)
    hu.plate_torso(f.fig, f.J, iron, bronze, w=1.06)
    fn = f.mantle(bronze, r=0.15, drop=0.045, points=1, jag=0.0, gap=0.35)
    f.fig.add(kit.join([spike(fn((i + 0.5) / 13, 0.8), kit.norm(add(kit.sub(fn((i + 0.5) / 13, 0.95), fn((i + 0.5) / 13, 0.4)), (0, 0.07, 0))), 0.075 if i % 2 else 0.055, 0.014, 6) for i in range(13)], 'spikes'), iron, 'torso', detail=1.1)
    headless(f)
    P, r = f.P, f.r
    f.hood('#6a1418', open_=0.95, size=1.08)
    mask = lathe([(0, 1.12), (0.5, 1.0), (0.88, 0.55), (1.02, 0.0), (0.92, -0.6), (0.55, -1.05), (0, -1.15)], seg=36)
    kit.transform(mask, scale=r, at=P(0, 0, 0.02))
    f.fig.add(mask, iron, 'head', detail=1.3)
    hot = paint('#ff6a1e', 'glow', emit=2.8)
    f.fig.add(kit.join([box_slit(P, r, q) for q in (-1, 1)] + [tube([P(0, 0.85, 0.72), P(0, 0.3, 1.04), P(0, -0.75, 0.88)], r * 0.06, seg=6), tube([P(-0.3, 0.62, 0.86), P(0, 0.45, 1.0), P(0.3, 0.62, 0.86)], r * 0.055, seg=6), tube([P(-0.35, -0.45, 0.85), P(0, -0.35, 1.02), P(0.35, -0.45, 0.85)], r * 0.055, seg=6)], 'brand'), hot, 'head', detail=0.8)
    L = 0.92
    parts, top, _ = magic.shaft(L, 0.0125, '#3c3a3e', 0.0, 3, f.grip_at(L))
    parts[0] = (parts[0][0], iron, 1.0)
    bowl = lathe([(0.0, 0.0), (0.03, 0.005), (0.062, 0.04), (0.07, 0.075)], c=top, seg=24)
    kit.solidify(bowl, 0.007)
    parts += [(bowl, iron, 1.0), (kit.join([tube([add(top, (math.cos(a) * 0.07, 0.07, math.sin(a) * 0.07)), add(top, (math.cos(a) * 0.09, 0.11, math.sin(a) * 0.09)), add(top, (math.cos(a) * 0.075, 0.155, math.sin(a) * 0.075))], [0.009, 0.0075, 0.001], seg=6) for a in [i / 6 * 6.283 for i in range(6)]], 'prongs'), iron, 0.7), (ball(add(top, (0, 0.06, 0)), 0.058, sq=(1, 0.45, 1), sub=3), paint('#ffb03a', 'glow', emit=2.6), 0.5)]
    for i in range(6):
        a = i * 1.047
        parts.append((tube([add(top, (math.cos(a) * 0.028, 0.06, math.sin(a) * 0.028)), add(top, (math.cos(a + 0.5) * 0.042, 0.11, math.sin(a + 0.5) * 0.042)), add(top, (math.cos(a + 1) * 0.014, 0.17 + 0.03 * (i % 2), math.sin(a + 1) * 0.014))], [0.018, 0.0165, 0.001], seg=7), hot, 0.5))
    f.staff(parts)
    f.done()


def box_slit(P, r, q):
    return tube([P(q * 0.16, 0.08, 1.03), P(q * 0.42, 0.14, 0.94), P(q * 0.64, 0.24, 0.8)], [r * 0.05, r * 0.1, r * 0.04], seg=7)


@recipe('furcloak_bulwark')
def furcloak_bulwark():
    f = Folk('furcloak_bulwark', 0.88, 0.37, '#b88a68', pose='guard', broad=1.45, legs=0.88, stance=0.03, tall=0.98, neckY=0.735, headY=0.805, tris=8300, flare='#c8d0d8', cape=(0.8, -0.13), motion=dict(attack='overhead', heavy=0.5))
    f.body(arm=1.25, leg=1.15, belly=1.05, neck=1.3, hands=('fist', 'fist'), feet='none')
    f.trousers('#33353a', 'mail', w=1.05)
    m, t = f.plate(paint('#565b63', 'metal', rough=0.48, edge=0.85, vary=0.1), 'iron', w=1.1, shoulders=0.088)
    J, sw = f.J, f.sw
    y = J['chest'][1]
    f.fig.add(rivets([(math.sin(a) * sw * 1.08, yy, J['chest'][2] * 0.8 + math.cos(a) * sw * 0.92) for yy in (y + 0.045, y - 0.02, y - 0.08) for a in (-0.95, -0.65, -0.35, 0.35, 0.65, 0.95)], 0.0095), paint('#a0a6ae', 'metal', rough=0.3), 'torso', detail=0.4)
    f.cape('#3e4650', long=0.95, w=1.05, fur='#8a8278')
    f.loincloth('#3e4650', 'cloth', long=0.2, tatter=0.1, belt='#2a1c14')
    f.belt('#2a1c14', 'iron', h=1.5)
    f.head(age=0.8, jaw=1.3, chin=1.1, nose=1.1, nose_w=1.4, brow=1.5, ears=None, eyes='#2a3a4a')
    f.beard('#6a4a30', 1.0, braids=2)
    P, r = f.P, f.r
    hat = lathe([(0, 1.18), (0.86, 1.16), (0.98, 1.05), (1.08, 0.5), (1.16, 0.42), (1.78, 0.12), (1.82, 0.05)], seg=44)
    kit.solidify(hat, 0.1)
    kit.transform(hat, scale=r, at=P(0, 0.2, -0.04))
    f.fig.add(hat, m, 'head', detail=1.4)
    f.fig.add(kit.join([ring(P(0, 0.72, -0.04), r * 1.1, r * 0.07, seg=36, flat=1.6)] + [ball(P(math.sin(a) * 1.13, 0.72, math.cos(a) * 1.13 - 0.04), r * 0.09, sub=2) for a in [i / 10 * 6.283 for i in range(10)]], 'band'), paint('#a0a6ae', 'metal', rough=0.3), 'head', detail=0.7)
    f.hold('R', hafted.mace(0.5, 'flanges', 0.06, 7, wood='#3c3a3e', kind='metal', wrap='#3a2416', collars=(0.05, 0.13)), (0.35, -HALF, 0), scale=1.1)
    f.hold('L', tower('#4c5158', 'iron', 'steel', 0.28, 0.42, 'bands'), (0, 0.45, 0), at=(0.03, -0.02, 0.06))
    f.done()


def bolt(a, b, rnd, r=0.006, n=6, jit=0.03):
    """A crooked thread of lightning."""
    pts = [a] + [add(lerp(a, b, i / n), (rnd.uniform(-jit, jit), rnd.uniform(-jit, jit), rnd.uniform(-jit, jit))) for i in range(1, n)] + [b]
    return tube(pts, [r * 0.3] + [r] * (n - 1) + [r * 0.2], seg=5, samples=1)


@recipe('coilshoulder_stormbrute')
def coilshoulder_stormbrute():
    f = Folk('coilshoulder_stormbrute', 1.12, 0.45, '#8a7466', pose='claws', broad=1.6, legs=0.94, stance=0.045, headY=1.045, neckY=0.945, tall=1.2, tris=8300, upper=0.2, fore=0.2, flare='#6af0ff', motion=dict(attack='slam', heavy=0.7))
    f.body(arm=1.4, leg=1.25, muscle=1.2, neck=1.5, hands=('fist', 'fist'), feet='none', hand=1.2)
    f.trousers('#2e3036', 'mail', w=1.05)
    m = paint('#454a52', 'metal', rough=0.45, edge=0.85, vary=0.1)
    f.plate(m, 'iron', w=1.06, arms=False)
    J, sw, rnd = f.J, f.sw, f.rnd
    brass, cy = paint('#c8923a', 'metal', rough=0.28, edge=0.8), paint('#5af0ff', 'glow', emit=2.6)
    for s, q in (('L', 1), ('R', -1)):
        c = add(J['shoulder' + s], (q * 0.02, 0.04, 0))
        d = kit.norm((q * 0.75, 0.75, 0))
        f.fig.add(kit.aim(lathe([(0.1, -0.05), (0.118, 0.0), (0.085, 0.055), (0.055, 0.13), (0.03, 0.14), (0, 0.14)], seg=26), d, c), m, 'arm' + s, detail=0.8)
        f.fig.add(kit.join([kit.aim(ring((0, 0, 0), 0.128 - 0.021 * i, 0.0145, seg=30), d, add(c, mul(d, -0.015 + 0.036 * i))) for i in range(4)], 'coils'), brass, 'arm' + s, detail=1.3)
        tip = add(c, mul(d, 0.165))
        f.fig.add(ball(tip, 0.031, sub=3), cy, 'arm' + s, detail=0.5)
        f.fig.add(kit.join([bolt(tip, add(tip, (math.sin(a) * 0.09, 0.03 + 0.03 * math.cos(a), math.cos(a) * 0.09)), rnd, 0.0055, 4, 0.018) for a in (0.3, 2.3, 4.2)], 'arcs'), cy, 'arm' + s, detail=0.4)
        a, b = J['elbow' + s], J['hand' + s]  # gauntlets
        f.bracers(m, sides=s, w=1.12)
        f.fig.add(kit.join([kit.aim(ring((0, 0, 0), f.arm_r * (1.42 - 0.1 * i), 0.0095, seg=20), kit.norm(kit.sub(b, a)), lerp(a, b, 0.35 + 0.2 * i)) for i in range(3)], 'rings'), brass, 'fore' + s, detail=0.6)
        f.fig.add(ball(b, f.arm_r * 1.32, sq=(1, 0.95, 1)), m, 'item' + s, detail=0.7)
        f.fig.add(kit.join([bolt(add(b, mul(kit.norm((math.sin(t), math.cos(t), 0.4)), f.arm_r * 1.3)), add(b, mul(kit.norm((math.sin(t + 0.8), math.cos(t + 0.8), 0.5)), f.arm_r * 2.7)), rnd, 0.0075, 4, 0.016) for t in [i * 1.05 for i in range(6)]] + [ball(add(b, (x, 0.0, f.arm_r * 1.22)), 0.012, sub=2) for x in (-0.024, 0, 0.024)], 'sparks'), cy, 'item' + s, detail=0.7)
    f.loincloth('#2c3648', 'leather', long=0.24, tatter=0.3, belt='#1c1a1e')
    f.belt('#1c1a1e', 'bronze', h=1.5, gem='#5af0ff')
    f.head(r=0.09, age=0.8, jaw=1.35, chin=1.1, nose=1.1, nose_w=1.5, brow=1.8, ears=None, eyes='#8af4ff', eye_glow=2.6)
    f.beard('#8a847a', 1.6, braids=2)
    hu.visor_helm(f.fig, J, f.r, m, brass, open_face=True)
    f.done()


# ---------------------------------------------------------------- half ox, half man


class Taur(Folk):
    """A person's trunk on a hoofed barrel."""

    def __init__(self, name, k, skin, coat, dark, hoof, size=0.84, pose='bow', broad=1.3, base=0.45, tall=1.05, **o):
        p = POSES[pose]
        self.fig = Figure(name, height=tall, base_r=base, tris=8300, motion={**dict(plan='centaur', attack='slam', cadence=1.4, stride=0.42, heavy=0.5, flare=o.pop('flare', '#ffd08a')), **{n: v for n, v in p.items() if isinstance(v, str) and n != 'attack'}, **o.pop('motion', {})})
        plinth(self.fig, 'monster')
        top, self.legs = quadruped.horse(self.fig, k, coat=coat, dark=dark, hoof=hoof)
        s = hu.stand(size, broad=broad, **{**{n: v for n, v in p.items() if not isinstance(v, str)}, **o})
        for n in ('hipY', 'waistY', 'shoulderY', 'neckY', 'headY'):
            s[n] += top[1] - 0.44 * size / 0.8
        self.k, self.st, self.J, self.lower = size / 0.8, s, hu.upper(self.fig, s, z=top[2] - 0.004, keep_hips=False), 'none'
        self.skin, self.rnd = paint(skin, 'skin', wash=0.8, edge=0.4), random.Random(sum(map(ord, name)))
        self.sw, self.arm_r, self.leg_r = self.J['shoulderL'][0], 0.034 * self.k, 0.046 * self.k
        self.fig.socket('itemR' if pose == 'bow' else 'itemL', self.J['handL'])


def yak(name, coat, dark, skin, hoof='#241c18', k=1.06, horn_tip=None, **o):
    """A shaggy ox from the ribs down; b.S scales a point of the barrel."""
    wool = paint(coat, 'fur', edge=0.6, grain=0.7, vary=0.12)
    f = Taur(name, k, skin, wool, paint(dark, 'fur', edge=0.6, grain=0.7), paint(hoof, 'bone', edge=0.6), **o)
    rnd, S = f.rnd, lambda *p: tuple(x * k for x in p)
    rows = []
    for row, (y, w, L) in enumerate(((0.3, 0.1, 0.17), (0.36, 0.125, 0.14), (0.42, 0.125, 0.12), (0.48, 0.09, 0.1))):  # a skirt of curls, row on row
        for i in range(26):
            a = (i + 0.5 * (row % 2)) / 26 * 6.283
            x, z = math.sin(a) * w, -0.04 + math.cos(a) * (w + 0.17)
            if row == 3 and z > 0.08:
                continue
            p = S(x, y, z)
            q = S(x * 1.22 + rnd.uniform(-0.012, 0.012), y - L * rnd.uniform(0.8, 1.15), z * 1.06 + rnd.uniform(-0.015, 0.015))
            rows.append((p, q))
    f.fig.add(quadruped.tufts(rnd, rows, 0.026 * k), wool, 'hips', detail=3.0)
    f.fig.add(ball(S(0, 0.46, 0.02), 0.1 * k, sq=(0.95, 0.8, 1.25)), wool, 'hips', detail=0.8)  # the hump
    for (leg, s), bone in (((l, s), 'leg' + l + s) for l in 'FB' for s in 'LR'):
        a, b, c = f.legs[leg + s]
        f.fig.add(quadruped.tufts(rnd, [(add(lerp(a, b, t), (math.sin(t2) * 0.035 * k, 0, math.cos(t2) * 0.035 * k)), add(lerp(a, b, t + 0.75), (math.sin(t2) * 0.05 * k, 0, math.cos(t2) * 0.05 * k))) for t in (0.1, 0.5) for t2 in [i / 7 * 6.283 for i in range(7)]], 0.02 * k), wool, bone, detail=0.7)
    return f, wool


def bull_horns(f, color, thick=0.3, tip=None):
    f.horns('yak', color, thick, ridges=5)
    if tip:
        pts = heads.HORNS['yak']
        m = paint(tip, 'metal', rough=0.28)
        for q in (-1, 1):
            a, b, c = (f.P(q * p[0], p[1], p[2]) for p in pts[-3:])
            f.fig.add(tube([lerp(a, b, 0.55), b, lerp(b, c, 0.5), add(c, mul(kit.norm(kit.sub(c, b)), 0.014))], [f.r * 0.2, f.r * 0.165, f.r * 0.11, 0.0008], seg=10), m, 'head', detail=0.8)


@recipe('shagflank_bowman')
def shagflank_bowman():
    f, wool = yak('shagflank_bowman', '#4a2f1c', '#2a1a10', '#8a5f42', tall=1.1, flare='#ffd08a')
    f.body(arm=1.15, chest=1.1, belly=0.95, muscle=1.1, neck=1.4, hands=('fist', 'fist'), legs=False)
    f.mantle(wool, r=0.12, drop=0.03, points=9, jag=0.02, fur='#5a3a24')
    f.straps('#5a3620', cross=False, studs='iron')
    f.belt('#3a2416', 'iron', h=1.4)
    f.bracers('#5a3620', 'leather')
    f.head(age=0.8, jaw=1.3, chin=1.1, nose=1.1, nose_w=1.8, brow=1.7, cheek=1.2, ears='bat', ear=0.7, eyes='#d88a2a', eye_glow=0.8)
    f.hair('#3a2416', 'wild', 0.9)
    f.beard('#3a2416', 1.2)
    bull_horns(f, '#e4d8b4')
    f.quiver('#4a3020', n=7, fletch='#a8862a')
    f.hold('L', weapons.crossbow(0.42, 0.42), (HALF - 0.1, 0, 0), at=(0, 0.02, 0.05))
    f.done()


@recipe('brasshorn_captain')
def brasshorn_captain():
    f, wool = yak('brasshorn_captain', '#241b18', '#14100f', '#7a5540', k=1.1, size=0.9, broad=1.42, tall=1.2, flare='#ffb04a', motion=dict(heavy=0.65))
    f.body(arm=1.25, chest=1.1, belly=1.0, muscle=1.1, neck=1.5, hands=('fist', 'fist'), legs=False)
    m = paint('#4f5257', 'metal', rough=0.45, edge=0.9, vary=0.12)
    hu.plate_torso(f.fig, f.J, m, paint('bronze', 'metal', rough=0.36), w=1.08)
    for s in 'LR':
        f.pauldron(s, m, 'bronze', r=0.078, lames=3, spikes=2)
    J, sw, rnd = f.J, f.sw, f.rnd
    f.fig.add(kit.join([tube([(x, J['chest'][1] + y, J['chest'][2] + sw * 1.0 - abs(x) * 0.4), (x + dx, J['chest'][1] + y - 0.06, J['chest'][2] + sw * 0.97 - abs(x + dx) * 0.4)], [0.001, 0.005], seg=5) for x, y, dx in ((-0.05, 0.05, 0.04), (0.03, 0.03, 0.045), (0.06, -0.01, -0.03))], 'scars'), paint('#a8adb4', 'metal', rough=0.25), 'torso', detail=0)
    f.bracers(m, trim='bronze')
    S = lambda *p: tuple(x * 1.1 for x in p)
    scales = [[], []]
    for row in range(7):  # scale barding laid over the back and flanks
        for i in range(15):
            u = (i + 0.5 * (row % 2)) / 14.5
            a = (u - 0.5) * 3.3
            z = 0.07 - 0.052 * row
            R = 0.137 + 0.012 * math.sin(row * 0.5)
            p = S(math.sin(a) * R, 0.385 + math.cos(a) * (R + 0.012) - 0.02 * abs(math.sin(a)), z)
            scales[(row + i) % 2].append(feather(p, kit.norm((math.sin(a) * 0.16, 0.1, -1)), 0.085, 0.026, (math.sin(a), math.cos(a), 0.25)))
    f.fig.add(kit.join(scales[0], 'barding'), m, 'hips', detail=1.3)
    f.fig.add(kit.join(scales[1], 'barding'), paint('#3c3e44', 'metal', rough=0.45, edge=0.9), 'hips', detail=1.3)
    f.belt('#2a1c14', 'bronze', h=1.6)
    f.head(age=1.0, jaw=1.35, chin=1.1, nose=1.1, nose_w=1.9, brow=1.9, cheek=1.2, ears='bat', ear=0.7, eyes='#ff9a2a', eye_glow=1.4)
    f.hair('#14100f', 'wild', 0.9)
    f.beard('#14100f', 1.4, braids=3)
    bull_horns(f, '#5a4a3c', 0.36, tip='#d8a03a')
    gold = paint('bronze', 'metal', rough=0.32)
    f.hold('L', weapons.crossbow(0.56, 0.52, wood='#2c1c14', metal=paint('steel', 'metal'), fit=gold, brass=gold), (HALF - 0.1, 0, 0), at=(0, 0.02, 0.05))
    f.done()


# ---------------------------------------------------------------- crow people


def tengu(name, size, quill, covert, down, pose='staff', wing='folded', wk=0.8, **kw):
    f = Folk(name, size, 0.33, quill, 'cloth', pose=pose, broad=0.9, legs=1.05, tall=kw.pop('tall', size * 1.16), skin_kw=dict(edge=0.7), **kw)
    f.claw = '#d8a83a'
    f.mats = [paint(c, 'cloth', edge=0.75, rough=0.35) for c in (quill, covert, down)]
    return f


def bird_legs(f, gold='#d8a83a', thigh=None):
    """Feathered thighs, scaly shanks and talons."""
    k, g = f.k, paint(gold, 'scale', wash=0.9)
    for s in 'LR':
        hp, kn, an = f.J['hip' + s], f.J['knee' + s], f.J['ankle' + s]
        f.fig.add(limb(kn, an, 0.02 * k, 0.014 * k), g, 'shin' + s, detail=0.5)
        if thigh:
            f.fig.add(limb(hp, kn, 0.05 * k, 0.034 * k), thigh, 'leg' + s, detail=0.5)
            f.fig.add(kit.join([feather(add(lerp(hp, kn, r / 3.2), (math.sin(a) * 0.046 * k, 0, math.cos(a) * 0.046 * k)), kit.norm((math.sin(a) * 0.3, -1, math.cos(a) * 0.3)), 0.085 * k, 0.02 * k, (math.sin(a), 0, math.cos(a))) for r in range(4) for a in [(i + 0.5 * (r % 2)) / 9 * 6.283 for i in range(9)]], 'thigh'), thigh, 'leg' + s, detail=1.0)
        toes, nails = [ball((an[0], 0.03 * k, an[2]), 0.018 * k)], []
        for t, L in ((-0.5, 0.075), (0.0, 0.085), (0.5, 0.075), (math.pi, 0.05)):
            e = (an[0] + math.sin(t) * L * k, 0.012 * k, an[2] + math.cos(t) * L * k)
            toes.append(limb((an[0], 0.026 * k, an[2]), e, 0.015 * k, 0.011 * k))
            nails.append(tube([e, add(e, (math.sin(t) * 0.02 * k, 0.006, math.cos(t) * 0.02 * k)), add(e, (math.sin(t) * 0.034 * k, -0.009, math.cos(t) * 0.034 * k))], [0.011 * k, 0.008 * k, 0.0008], seg=6))
        f.fig.add(kit.fuse(toes, 0.0045, 1), g, 'shin' + s, detail=0.8)
        f.fig.add(kit.join(nails, 'talons'), paint('#1c1612', 'bone', edge=0.7), 'shin' + s, detail=0.6)


def crow_head(f, beak='#e0a82a', eye='#ffd03a', crest=1.0):
    """A crow's head, its feathers laid back in rows."""
    f.r = r = 0.06 * f.k ** 0.75
    f.P, f.hb = hu.on_head(f.J, r), 'head'
    P, (quill, covert, down) = f.P, f.mats
    f.fig.bone('jaw', 'head', P(0, -0.2, 0.4), P(0, -0.3, 1.4))
    f.fig.add(kit.fuse([ball(P(0, 0.05, 0), r * 1.02, sq=(0.92, 1, 1.12)), limb(add(f.J['neck'], (0, -0.04, -0.005)), P(0, -0.1, -0.1), 0.046 * f.k, 0.05 * f.k)], 0.004, 2), covert, 'head', detail=0.9)
    heads.beak(f.fig, P, r, paint(beak, 'bone', rough=0.25, edge=0.4), long=1.35, hook=0.42, thick=0.4, open_=0.22, jaw='jaw')
    lay = []
    for row in range(5):
        for i in range(11):
            a = ((i + 0.5 * (row % 2)) / 10.5 - 0.5) * 4.6 + math.pi
            e = 1.05 - 0.42 * row
            d = (math.sin(a) * math.cos(e), math.sin(e), math.cos(a) * math.cos(e))
            if d[2] > 0.55 and d[1] < 0.75:
                continue
            lay.append(feather(P(d[0] * 0.92, 0.05 + d[1] * 0.98, d[2] * 1.08), kit.norm((d[0] * 0.45, -0.55 - 0.2 * row, d[2] * 0.4 - 0.45)), r * (0.75 + 0.12 * row), r * 0.27, d))
    f.fig.add(kit.join(lay, 'plumage'), quill, 'head', detail=1.4)
    f.fig.add(kit.join([feather(P(x * 0.16, 0.95, 0.15 - 0.2 * i), kit.norm((x * 0.35, 0.5, -1)), r * (1.25 - 0.12 * i) * crest, r * 0.2, (0, 1, 0.5)) for i in range(3) for x in (-1, 0, 1)], 'crest'), quill, 'head', detail=0.8)
    for q in (-1, 1):
        f.fig.add(ball(P(q * 0.6, 0.24, 0.7), r * 0.19, sub=2), paint(eye, 'glow', emit=1.8), 'head', detail=0.5)
        f.fig.add(ball(P(q * 0.68, 0.24, 0.82), r * 0.09, sub=2), paint('#0a0808', 'paint'), 'head', detail=0.2)
        f.fig.add(tube([P(q * 0.25, 0.45, 0.92), P(q * 0.62, 0.52, 0.72), P(q * 0.85, 0.36, 0.35)], [r * 0.06, r * 0.13, r * 0.05], seg=6), quill, 'head', detail=0.4)


def ruff(f, rows=2, n=18, long=0.075):
    k, c = f.k, f.J['neck']
    f.fig.add(kit.join([feather(add(c, (math.sin(a) * (0.045 + 0.02 * r) * k, -0.005 - 0.02 * r, math.cos(a) * (0.042 + 0.02 * r) * k)), kit.norm((math.sin(a) * 0.8, -0.9, math.cos(a) * 0.75)), long * k, 0.018 * k, (math.sin(a) * 0.7, 0.7, math.cos(a) * 0.7)) for r in range(rows) for a in [(i + 0.5 * (r % 2)) / n * 6.283 for i in range(n)]], 'ruff'), f.mats[2], 'torso', detail=1.1)


@recipe('ravenrobe_conjurer')
def ravenrobe_conjurer():
    f = tengu('ravenrobe_conjurer', 0.86, '#1c1c28', '#26263a', '#32324a', flare='#b05aff', motion=dict(cadence=2.0))
    f.hands('fist', 'claw')
    f.robe('#8a1a24', trim='gold', under='#2c2a6a', open_front=0.7, cuff=0.075, hang=0.1, folds=9, belt='#2c2a6a', hem=0.05)
    f.mantle('#2c2a6a', r=0.12, drop=0.055, points=8, jag=0.03, trim='gold')
    bird_legs(f)
    ruff(f)
    crow_head(f)
    for s, q in (('L', 1), ('R', -1)):
        wings.feathered(f.fig, s, (q * f.sw * 0.5, f.J['shoulderL'][1] - 0.02, -f.sw * 0.7), 0.72, f.mats, 'raised', n=(7, 7), long=0.33)
    L = 0.92
    parts, top, _ = magic.shaft(L, 0.012, '#3a2a30', 0.01, 5, f.grip_at(L))
    gold, glow = paint('gold', 'metal', rough=0.3), paint('#a84aff', 'glow', emit=2.0)
    c = add(top, (0, 0.06, 0))
    parts += [(ball(c, 0.043, sub=4), glow, 0.8), (kit.join([tube([add(top, (0, -0.01, 0)), add(c, (math.cos(a) * 0.058, -0.02, math.sin(a) * 0.058)), add(c, (math.cos(a) * 0.045, 0.045, math.sin(a) * 0.045))], [0.01, 0.0085, 0.001], seg=7) for a in (0.3, 2.4, 4.5)], 'claws'), gold, 0.9)]
    parts.append((kit.join([feather(add(top, (0, -0.03, 0)), kit.norm((math.sin(a) * 0.5, -1, math.cos(a) * 0.5)), 0.12, 0.016, (math.sin(a), 0, math.cos(a))) for a in (0, 2.1, 4.2)], 'plumes'), f.mats[0], 0.6))
    f.staff(parts)
    f.done()


@recipe('blackwing_reaver')
def blackwing_reaver():
    f = tengu('blackwing_reaver', 0.88, '#22262c', '#2e343c', '#3c444e', pose='guard', flare='#ff6a4a', tall=0.98, stance=0.04, motion=dict(cadence=2.1, attack='slash'))
    f.body(arm=0.85, leg=0.7, belly=0.72, hands=('fist', 'claw'), feet='none')
    f.vest('#4a3020', long=0.18, trim='bronze', studs='bronze')
    f.pauldron('L', '#6a4a24', 'bronze', r=0.066, lames=3)
    f.pauldron('R', '#6a4a24', 'bronze', r=0.056, lames=2)
    f.bracers('#4a3020', 'leather', trim='bronze')
    f.loincloth('#4a3020', 'leather', long=0.17, tatter=0.0, belt=None)
    red, w = paint('#a01c28', 'cloth', edge=0.5), f.J['waist']
    f.fig.add(ring(add(w, (0, -0.012, 0)), f.sw * 0.9, 0.019, sq=0.84, seg=32, flat=1.9), red, 'torso', detail=0.8)
    for x, L in ((0.05, 0.24), (0.075, 0.19)):
        f.fig.add(sheet(lambda u, v, x=x, L=L: (x + (u - 0.5) * (0.032 + 0.02 * v) + 0.03 * v, w[1] - 0.02 - L * v, f.sw * 0.82 + 0.02 * math.sin(v * 5)), 5, 14, 0.006), red, 'hips', detail=0.6)
    bird_legs(f, '#a8842e', f.mats[1])
    ruff(f, 3)
    crow_head(f, '#b8892a', '#ff8a2a', 1.25)
    for s, q in (('L', 1), ('R', -1)):
        wings.feathered(f.fig, s, (q * f.sw * 0.5, f.J['shoulderL'][1] - 0.02, -f.sw * 0.7), 0.86, f.mats, 'folded', n=(8, 8), long=0.36)
    f.hold('R', weapons.sword(0.5, 0.048, curve=0.09, guard='disc', guard_w=0.07, pommel='ball', fit=paint('bronze', 'metal', rough=0.34), wrap='#7a1a22'), (0.45, 0, 0))
    f.done()


# ---------------------------------------------------------------- mythic things


@recipe('riddling_sphinx')
def riddling_sphinx():
    b = Beast('riddling_sphinx', '#c8923e', k=1.3, height=0.98, base=0.45, tris=8300, kind='fur', claw='#3a2a1c', hip=(0.17, -0.2), withers=(0.37, 0.09), chest=0.11, loin=0.105, rump=0.115, leg=0.06, shin=0.045, ankle=0.034, feet='paw', foot=0.044, flare='#ffe08a', motion=dict(cadence=1.3, heavy=0.4, attack='claw'))
    k, fig = b.k, b.fig
    b.body(neck=((0.44, 0.13, 0.085), (0.5, 0.15, 0.062)), tail=((0.15, -0.3, 0.026), (0.1, -0.38, 0.021), (0.12, -0.42, 0.018), (0.24, -0.43, 0.016)), dress=[b.fur(long=0.018, gap=0.011)])
    fig.add(ball(b.tail_pts[-1], 0.034 * k, sq=(1, 1.4, 1)), paint('#6a3a1c', 'fur', grain=0.8), 'tail3', detail=0.5)
    J = dict(head=add(b.at, b.S(0, 0.07, 0.05)))
    r = 0.066 * k
    human_head(fig, J, paint('#d8a24a', 'metal', rough=0.36, wash=0.6, edge=0.4), dict(r=r, age=0.15, jaw=0.95, chin=0.95, nose=0.9, nose_w=0.9, brow=0.9, cheek=1.0, mouth=0.4, ears='round', eyes='#2ad0e0', eye_glow=1.2), bone='head')
    P = hu.on_head(J, r)
    nemes(fig, P, r, chest=0.6)
    for i, (c, R) in enumerate((('#1f46b0', 0.105), ('gold', 0.085))):  # a collar over the breast
        fig.add(ring(b.S(0, 0.425 + 0.02 * i, 0.125 + 0.006 * i), R * k, 0.011 * k, rot=(0.5, 0, 0), seg=36, flat=2.4), paint(c, 'metal' if c == 'gold' else 'gem', rough=0.25), 'torso', detail=0.9)
    gold = paint('#d8a23a', 'cloth', edge=0.6)
    for s, q in (('L', 1), ('R', -1)):
        wings.feathered(fig, s, b.S(q * 0.07, 0.42, 0.02), 0.92, (paint('#8a5a2a', 'cloth', edge=0.7), gold, paint('#ecd08a', 'cloth', edge=0.6)), 'folded', n=(9, 9), long=0.36)
    b.done()


@recipe('stormspear_titan')
def stormspear_titan():
    f = Folk('stormspear_titan', 1.16, 0.45, '#d8bfa6', pose='staff', broad=1.55, legs=1.0, stance=0.04, headY=1.075, neckY=0.985, tall=1.25, tris=12000, boss=True, upper=0.2, fore=0.19, flare='#8ae8ff', motion=dict(attack='thrust', heavy=0.6, cadence=1.3), skin_kw=dict(wash=0.75, edge=0.45, rough=0.4))
    f.body(arm=1.35, leg=1.25, muscle=1.45, neck=1.4, belly=0.78, hands=('fist', 'open'), feet='bare')
    bronze, azure = paint('bronze', 'metal', rough=0.3, edge=0.85), paint('#1f6ad0', 'cloth', edge=0.6)
    J, sw, k = f.J, f.sw, f.k
    f.loincloth(azure, 'cloth', long=0.27, tatter=0.0, belt=None)
    y = J['hip'][1] + 0.035
    for row, (n, L, m) in enumerate(((15, 0.2, bronze), (13, 0.13, paint('#2f80e0', 'gem', rough=0.2)))):  # plated straps of a war skirt
        for i in range(n):
            a = (i + 0.5 * row) / n * 6.283
            fn = lambda u, v, a=a, L=L, row=row: (math.sin(a + (u - 0.5) * 0.34) * sw * (0.84 + 0.03 * row + 0.25 * v), y - L * v - 0.018 * (1 - (2 * u - 1) ** 2) * (v > 0.9), math.cos(a + (u - 0.5) * 0.34) * sw * (0.8 + 0.03 * row + 0.25 * v))
            f.fig.add(sheet(fn, 5, 6, 0.009), m, weights=lambda p: {'hips': 0.6, 'legL' if p[0] > 0 else 'legR': 0.4}, detail=0.42)
    f.belt('#5a3a1c', 'gold', h=1.7, gem='#6af0ff')
    f.bracers(bronze, trim='gold', w=1.05)
    f.pauldron('L', bronze, 'gold', r=0.082, lames=3)
    f.straps('#6a4424', cross=False, studs='gold')
    for s in 'LR':  # greaves
        a, b = J['ankle' + s], J['knee' + s]
        f.fig.add(limb(lerp(a, b, 0.1), lerp(a, b, 0.92), f.leg_r * 0.78, f.leg_r * 1.04), bronze, 'shin' + s, detail=0.8)
    f.head(r=0.092, age=0.7, jaw=1.2, chin=1.1, nose=1.2, nose_w=1.0, brow=1.5, cheek=1.1, ears='round', eyes='#9af4ff', eye_glow=3.0, brows='#e8eef4')
    f.hair('#e4eaf0', 'long', 1.5, wind=0.75, n=21)
    f.beard('#e4eaf0', 1.6)
    f.circlet('gold', points=5, rise=0.35)
    # the spear is a thunderbolt
    H, hot = J['handR'], paint('#aef6ff', 'glow', emit=2.6)
    L = 1.15
    g = f.grip_at(L)
    pts, y0 = [], -g * L
    for i in range(12):
        t = i / 11
        off = 0.0 if abs(y0 + t * L) < 0.06 else 0.03 * (-1) ** i
        pts.append((off * 0.4, y0 + t * (L - 0.14), off))
    parts = [(tube(pts, [0.008] + [0.015] * 10 + [0.013], seg=6, samples=1), hot, 1.0), (limb((0, -0.075, 0), (0, 0.075, 0), 0.0175, 0.0175, seg=12), bronze, 0.5)]
    e = pts[-1]
    parts.append((kit.shade_flat(kit.fuse([limb(add(e, (0, -0.03, 0)), add(e, (0, 0.17, 0)), 0.036, 0.002, seg=6)], 0.004, 0)), hot, 0.9))
    for a in (0.6, 2.7, 4.8):
        parts.append((kit.join([bolt(add(e, (0, 0.04, 0)), add(e, (math.sin(a) * 0.11, 0.09, math.cos(a) * 0.11)), f.rnd, 0.006, 4, 0.018), bolt(pts[2], add(pts[2], (math.sin(a) * 0.08, -0.03, math.cos(a) * 0.08)), f.rnd, 0.005, 4, 0.016)], 'arcs'), hot, 0.4))
    f.staff(parts)
    f.done()


@recipe('ramhorn_custodian')
def ramhorn_custodian():
    f = Folk('ramhorn_custodian', 1.02, 0.43, '#c09a62', pose='claws', broad=1.75, legs=0.8, hunch=0.075, stance=0.05, crouch=0.04, headY=0.85, neckY=0.83, tall=1.05, tris=8300, upper=0.215, fore=0.215, flare='#ff9a2a', skin_kw=dict(wash=0.95, edge=0.55, vary=0.12, rough=0.5), motion=dict(attack='slam', heavy=0.6))
    f.claw = '#1c1614'

    def dress(o, tree):
        kit.noise_displace(o, 0.006, 0.05, seed=4)
        for i in range(5):  # stony ridges down the back
            p = surface.cast(tree, (0, f.J['chest'][1] + 0.09 - 0.055 * i, -0.8), (0, 0, 1))
            if p:
                f.fig.add(spike(add(p[0], (0, 0, 0.012)), (0, 0.45, -1), 0.075 - 0.008 * i, 0.024, 6), paint('#8a6a3e', 'stone', edge=0.7), 'torso', detail=0.5)
    f.body(arm=1.65, leg=1.35, chest=1.1, muscle=1.35, belly=0.95, neck=2.0, hands=('fist', 'fist'), feet='claw', hand=1.2, dress=dress)
    f.loincloth('#4a2c1c', 'leather', long=0.2, tatter=0.6, belt='#2a1a12')
    bz = paint('#8a5a2a', 'metal', rough=0.42, edge=0.9, vary=0.12)
    for s, q in (('L', 1), ('R', -1)):  # broken shackles
        a, b = f.J['elbow' + s], f.J['hand' + s]
        d = kit.norm(kit.sub(b, a))
        f.fig.add(kit.aim(lathe([(f.arm_r * 1.05, -0.04), (f.arm_r * 1.32, -0.036), (f.arm_r * 1.32, 0.036), (f.arm_r * 0.95, 0.04)], seg=24), d, lerp(a, b, 0.72)), bz, 'fore' + s, detail=0.7)
        u = kit.norm(kit.F(kit.V(d).cross(kit.V((0.1, 0.2, 1)))))
        v = kit.F(kit.V(d).cross(kit.V(u)))
        f.fig.add(kit.join([spike(add(lerp(a, b, 0.72), mul(add(mul(u, math.cos(t)), mul(v, math.sin(t))), f.arm_r * 1.25)), add(mul(u, math.cos(t)), mul(v, math.sin(t))), 0.05, 0.015, 5) for t in [i / 7 * 6.283 for i in range(7)]], 'teeth'), bz, 'fore' + s, detail=0.7)
        f.fig.add(kit.join([spike(add(b, add(mul(d, f.arm_r * 0.75), mul(u, x * 0.021))), add(d, mul(v, -0.45)), 0.05, 0.0125, 6) for x in (-1.5, -0.5, 0.5, 1.5)], 'claws'), paint('#1c1614', 'bone', edge=0.7), 'item' + s, detail=0.6)
        c = add(lerp(a, b, 0.72), (q * f.arm_r * 1.3, -0.02, 0))
        f.fig.add(chain([c, add(c, (q * 0.012, -0.07, 0.005)), add(c, (q * 0.006, -0.15, 0.01))], 0.036, 0.024, 0.0052), bz, 'fore' + s, detail=0.6)
    f.muzzle(r=0.082, pitch=0.18, long=0.85, wide=0.72, tip=0.6, deep=0.95, ear='bat', ear_size=0.7, brow=1.7, cheek=1.2, eye='#ff8a1a', glow=3.4, fang=0.5, teeth=4, gape=0.28)
    f.horns('ram', '#15131a', 0.42, ridges=9)
    f.done()


@recipe('arcgap_golem')
def arcgap_golem():
    f = Folk('arcgap_golem', 1.08, 0.4, '#8a6238', 'metal', pose='claws', broad=1.35, legs=1.02, stance=0.035, headY=1.0, neckY=0.935, tall=1.14, upper=0.19, fore=0.19, flare='#4af0ff', motion=dict(attack='slam', heavy=0.45, lean=0.0))
    J, k, sw, fig, rnd = f.J, f.k, f.sw, f.fig, f.rnd
    bronze, cobalt, cy = paint('#a8743a', 'metal', rough=0.32, edge=0.8), paint('#1f3f9a', 'metal', rough=0.28, edge=0.8), paint('#6af4ff', 'glow', emit=2.8)
    ch, wa, hp = J['chest'], J['waist'], J['hip']
    # shells that never touch: the current holds them
    fig.add(lathe([(0, 0.13), (sw * 0.55, 0.125), (sw * 1.0, 0.08), (sw * 1.02, 0.02), (sw * 0.72, -0.075), (sw * 0.5, -0.09)], c=ch, seg=40, sq=0.8), bronze, 'torso', detail=1.4)
    fig.add(kit.join([sheet(lambda u, v, q=q: add(ch, (q * sw * (0.18 + 0.72 * u) * (1 - 0.25 * v), 0.075 - 0.13 * v, sw * (0.86 - 0.42 * u * u - 0.12 * v))), 8, 8, 0.014) for q in (-1, 1)], 'breast'), cobalt, 'torso', detail=0.9)
    fig.add(ball(add(ch, (0, 0.012, sw * 0.8)), 0.037, sq=(1, 1, 0.6), sub=3), cy, 'torso', detail=0.7)
    fig.add(ring(add(ch, (0, 0.012, sw * 0.82)), 0.042, 0.01, rot=(HALF, 0, 0), seg=28), bronze, 'torso', detail=0.7)
    fig.add(ball(lerp(wa, ch, 0.12), 0.046, sub=3), cy, 'torso', detail=0.6)
    fig.add(lathe([(0, 0.045), (sw * 0.55, 0.04), (sw * 0.78, 0.0), (sw * 0.6, -0.045), (0, -0.06)], c=add(hp, (0, 0.0, 0)), seg=32, sq=0.85), cobalt, 'hips', detail=0.9)
    fig.add(ring(add(hp, (0, 0.012, 0)), sw * 0.75, 0.013, sq=0.85, seg=32), bronze, 'hips', detail=0.5)
    fig.add(kit.join([bolt(add(hp, (math.sin(a) * sw * 0.4, 0.04, math.cos(a) * sw * 0.35)), add(ch, (math.sin(a + 0.5) * sw * 0.45, -0.08, math.cos(a + 0.5) * sw * 0.4)), rnd, 0.0075, 5, 0.018) for a in [i / 6 * 6.283 for i in range(6)]], 'arcs'), cy, 'torso', detail=0.8)
    for s, q in (('L', 1), ('R', -1)):
        for a, b, bone, r0, r1, m1, m2 in ((J['shoulder' + s], J['elbow' + s], 'arm' + s, 0.052, 0.042, cobalt, bronze), (J['elbow' + s], J['hand' + s], 'fore' + s, 0.042, 0.054, bronze, cobalt), (J['hip' + s], J['knee' + s], 'leg' + s, 0.064, 0.05, bronze, cobalt), (J['knee' + s], J['ankle' + s], 'shin' + s, 0.05, 0.066, cobalt, bronze)):
            d, L = kit.norm(kit.sub(b, a)), kit.dist(a, b)
            shell = lathe([(0, 0.2 * L), (r0 * 0.7, 0.19 * L), (r0, 0.28 * L), ((r0 + r1) * 0.52, 0.55 * L), (r1, 0.78 * L), (r1 * 0.6, 0.86 * L), (0, 0.86 * L)], seg=22)
            fig.add(kit.aim(shell, d, a), m1, bone, detail=0.9)
            fig.add(kit.join([kit.aim(ring((0, 0, 0), r * 1.03, 0.0085, seg=22), d, lerp(a, b, t)) for r, t in ((r0, 0.28), (r1, 0.76))], 'trim'), m2, bone, detail=0.6)
            fig.add(ball(a, r0 * 0.62, sub=3), cy, bone, detail=0.4)
            fig.add(kit.join([bolt(add(a, (math.sin(t) * r0 * 0.5, 0, math.cos(t) * r0 * 0.5)), add(lerp(a, b, 0.24), (math.sin(t) * r0 * 0.9, 0, math.cos(t) * r0 * 0.9)), rnd, 0.0055, 3, 0.012) for t in (0.4, 2.5, 4.6)], 'arcs'), cy, bone, detail=0.4)
        fig.add(kit.aim(lathe([(0, 0.075), (0.05, 0.07), (0.085, 0.03), (0.08, -0.02), (0, -0.03)], seg=26), kit.norm((q * 0.8, 0.6, 0)), add(J['shoulder' + s], (q * 0.028, 0.03, 0))), bronze, 'arm' + s, detail=0.9)
        h = J['hand' + s]
        d = kit.norm(kit.sub(h, J['elbow' + s]))
        fig.add(ball(add(h, mul(d, 0.02)), 0.038, sq=(0.9, 1, 1)), cobalt, 'item' + s, detail=0.6)
        fig.add(kit.join([tube([add(h, add(mul(d, 0.045), (0.0, 0.004, (i - 1) * 0.028))), add(h, add(mul(d, 0.09), (0, 0, (i - 1) * 0.034))), add(h, add(mul(d, 0.115), (-q * 0.03, 0, (i - 1) * 0.03)))], [0.014, 0.0125, 0.006], seg=8) for i in range(3)], 'fingers'), bronze, 'item' + s, detail=0.8)
        an = J['ankle' + s]
        fig.add(kit.box((an[0], 0.026, an[2] + 0.025), (0.09, 0.05, 0.15), bevel=0.016), cobalt, 'shin' + s, detail=0.6)
    f.r = r = 0.074
    f.P, f.hb = hu.on_head(J, r), 'head'
    P = f.P
    fig.add(lathe([(0, 1.15 * r), (0.5 * r, 1.05 * r), (0.85 * r, 0.6 * r), (0.95 * r, 0), (0.8 * r, -0.7 * r), (0.5 * r, -0.95 * r), (0, -0.98 * r)], c=P(0, 0, 0), seg=32, sq=1.1), bronze, 'head', detail=1.0)
    fig.add(tube([P(-0.75, 0.15, 0.72), P(-0.35, 0.1, 1.04), P(0, 0.07, 1.12), P(0.35, 0.1, 1.04), P(0.75, 0.15, 0.72)], [r * 0.05, r * 0.14, r * 0.15, r * 0.14, r * 0.05], seg=8), cy, 'head', detail=0.6)
    fig.add(sheet(lambda u, v: P(0, 1.1 + 0.65 * v * math.sin(u * math.pi) - 0.8 * u * u, 1.0 - 2.1 * u), 14, 4, r * 0.16), cobalt, 'head', detail=0.6)
    fig.add(ball(J['neck'], 0.034, sub=3), cy, 'torso', detail=0.4)
    f.done()


@recipe('bloodnose_harlequin')
def bloodnose_harlequin():
    f = Folk('bloodnose_harlequin', 0.86, 0.32, '#8a1620', 'cloth', pose='claws', broad=0.92, legs=1.08, stance=0.035, hunch=0.02, tall=1.06, flare='#ffd03a', skin_kw=dict(edge=0.4, wash=0.7), motion=dict(cadence=2.4, attack='slash', twitch=0.8))
    gold, purple, white = paint('#d8a22a', 'cloth', edge=0.5), paint('#4a1f7a', 'cloth', edge=0.5), paint('#ece6dc', 'skin', wash=0.8, edge=0.2)

    def dress(o, tree):
        cut = []
        for p, n in surface.spread(o, 0.052, f.rnd, lambda p, n: p[1] > 0.06):  # a coat of diamonds
            up = kit.norm(add((0, 1, 0), mul(n, -n[1])))
            side = kit.F(kit.V(up).cross(kit.V(n)))
            pts = [add(add(p, mul(n, 0.0022)), add(mul(up, y * 0.031), mul(side, x * 0.018))) for x, y in ((0, 1), (1, 0), (0, -1), (-1, 0))]
            cut.append(hull(pts + [add(x, mul(n, -0.012)) for x in pts]))
        for i, m in enumerate((gold, purple)):
            f.fig.add(kit.join(cut[i::2], 'diamonds'), m, 'root', detail=0)
    f.body(arm=0.95, leg=1.0, belly=0.75, hands=('fist', 'claw'), feet='none', dress=dress)
    J, k, sw = f.J, f.k, f.sw
    for c, R, m, n in ((J['neck'], 0.115, white, 12), (add(J['neck'], (0, 0.012, 0)), 0.085, gold, 10)):  # ruffs
        f.fig.add(sheet(lambda u, v, c=c, R=R, n=n: add(c, (math.sin(u * 6.283) * (0.035 + R * v), 0.004 - 0.02 * v + 0.017 * v * math.sin(u * 6.283 * n), math.cos(u * 6.283) * (0.035 + R * 0.88 * v))), 96, 5, 0.006), m, 'torso', detail=1.1)
    for s, q in (('L', 1), ('R', -1)):
        a, b = J['shoulder' + s], J['elbow' + s]
        f.fig.add(ball(lerp(a, b, 0.25), 0.062 * k, sq=(1, 1.1, 1)), (purple, gold)[q > 0], 'arm' + s, detail=0.7)
        w = lerp(J['elbow' + s], J['hand' + s], 0.86)
        d = kit.norm(kit.sub(J['hand' + s], J['elbow' + s]))
        cuff = sheet(lambda u, v: (math.sin(u * 6.283) * (0.022 + 0.032 * v), 0.008 * v * math.sin(u * 50), math.cos(u * 6.283) * (0.022 + 0.032 * v)), 50, 3, 0.005)
        f.fig.add(kit.aim(cuff, d, w), white, 'fore' + s, detail=0.5)
        f.fig.add(ball(lerp(J['hip' + s], J['knee' + s], 0.38), 0.074 * k, sq=(1, 1.25, 1)), (gold, purple)[q > 0], 'leg' + s, detail=0.8)
        an = J['ankle' + s]
        f.fig.add(kit.fuse([limb((an[0], 0.03, an[2] - 0.02), (an[0], 0.026, an[2] + 0.06), 0.032, 0.03, sq=0.8), tube([(an[0], 0.028, an[2] + 0.05), (an[0], 0.03, an[2] + 0.115), (an[0], 0.075, an[2] + 0.135), (an[0], 0.09, an[2] + 0.11)], [0.028, 0.02, 0.012, 0.009], seg=9)], 0.004, 1), (purple, gold)[q > 0], 'shin' + s, detail=0.8)
        f.fig.add(ball((an[0], 0.093, an[2] + 0.105), 0.0155, sub=2), paint('#c81a24', 'gem', rough=0.15), 'shin' + s, detail=0.3)
    f.head(mat=white, age=1.0, jaw=0.85, chin=1.25, nose=0.6, nose_w=0.8, brow=1.5, cheek=1.7, ears='round', mouth=0.1, eyes='#ffd03a', eye_glow=2.0, eye_r=0.8)
    P, r = f.P, f.r
    f.fig.add(ball(P(0, -0.06, 1.12), r * 0.25, sub=3), paint('#d8121c', 'gem', rough=0.1), 'head', detail=0.6)
    grin(f, w=0.62, n=12, y=-0.42)
    f.fig.add(kit.join([tube([P(q * 0.4, 0.72, 0.82), P(q * 0.42, 0.18, 1.0), P(q * 0.44, -0.4, 0.86)], [0.0008, r * 0.075, 0.0008], seg=6, sq=0.5) for q in (-1, 1)] + [tube([P(-0.62, -0.28, 0.72), P(0, -0.68, 1.02), P(0.62, -0.28, 0.72)], [0.001, r * 0.06, 0.001], seg=6)], 'paint'), paint('#7a0c14', 'paint'), 'head', detail=0)
    f.fig.add(ball(P(0, 0.62, -0.1), r * 0.98, sq=(1.02, 0.6, 1.05)), purple, 'head', detail=0.6)
    f.fig.add(ring(P(0, 0.52, -0.05), r * 1.0, r * 0.13, sq=1.05, seg=30), gold, 'head', detail=0.5)
    for (dx, dz), m in zip(((1.0, 0.15), (-1.0, 0.15), (0.0, -1.0)), (paint('#8a1620', 'cloth', edge=0.5), gold, purple)):  # three floppy horns, a spiked ball on each
        pts = [P(dx * 0.35, 0.8, dz * 0.4), P(dx * 0.95, 1.65, dz * 0.9), P(dx * 1.85, 1.75, dz * 1.7), P(dx * 2.25, 1.0, dz * 2.1)]
        f.fig.add(tube(pts, [r * 0.62, r * 0.47, r * 0.28, r * 0.09], seg=12, samples=5), m, 'head', detail=1.1)
        f.fig.add(ball(P(dx * 2.28, 0.82, dz * 2.12), r * 0.2, sub=2), paint('steel', 'metal'), 'head', detail=0.4)
        f.fig.add(kit.join([spike(P(dx * 2.28, 0.82, dz * 2.12), d, r * 0.42, r * 0.08, 5) for d in ((1, 0, 0), (-1, 0, 0), (0, -1, 0), (0, 0, 1), (0, 0, -1), (0, 1, 0))], 'spikes'), paint('steel', 'metal'), 'head', detail=0.5)
    f.hold('R', weapons.sword(0.24, 0.045, guard='bar', guard_w=0.06, pommel='ball', fit=paint('gold', 'metal', rough=0.3), wrap='#4a1f7a'), (0.6, 0, 0))
    f.done()
