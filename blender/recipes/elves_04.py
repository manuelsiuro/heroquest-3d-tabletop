"""json/items_04.json: the deep elves. Slender, ashen, sharp-eared; told apart by their outline and their gear."""

import math

from families import humanoid as hu, magic, weapons
from families.folk import Folk
from families.ranged import bow
from families.shapes import coil, crystal, cut_gem, spike
from families.trinkets import skull
from lib import kit
from lib.kit import add, ball, limb, mul, ring, sheet, tube
from lib.mats import paint
from recipes import recipe

HALF = math.pi / 2
SILVER = '#e2dfe6'


def elf(name, size=0.86, pose='staff', skin='#a9a3b4', broad=0.86, legs=1.06, flare='#b8a0ff', base=0.31, motion=None, **kw):
    s = hu.stand(size, legs=legs)
    kw = {**dict(neckY=s['neckY'] + 0.012, headY=s['headY'] + 0.026, cape=(size * 0.9, -0.09)), **kw}
    return Folk(name, size, base, skin, pose=pose, broad=broad, legs=legs, flare=flare, motion={**dict(cadence=1.7, stride=0.36, heavy=0.1, lean=0.04), **(motion or {})}, skin_kw=dict(wash=0.7, edge=0.3), **kw)


def elf_face(f, eyes='#e8e0ff', glow=1.5, ears='point', ear=1.15, **o):
    f.head(**{**dict(age=0.3, jaw=0.86, chin=0.9, nose=1.0, nose_w=0.72, brow=1.0, cheek=0.95, eye_r=0.82, ears=ears, ear=ear, mouth=0.5, eyes=eyes, eye_glow=glow, brows=SILVER, skull=(0.86, 1.02, 0.98)), **o})


def collar(f, color, high=0.1, wide=0.06, span=4.4, trim=None, points=0, kind='cloth'):
    """A stiff collar standing behind the head; points: how many peaks its rim has."""
    n, k = f.J['neck'], f.k

    def fn(u, v):
        a = (u - 0.5) * span + math.pi
        R = (0.05 + wide * v) * k
        peak = 0.35 * abs(math.cos(u * math.pi * points)) if points else 0
        return (math.sin(a) * R, n[1] - 0.03 * k + v * high * k * (1 + 0.35 * -math.cos(a) + peak), n[2] + math.cos(a) * R * 0.9)
    f.fig.add(sheet(fn, 48, 8, 0.0065), paint(color, kind, edge=0.6) if isinstance(color, str) else color, 'torso', detail=1.2)
    if trim:
        f.fig.add(tube([fn(i / 48, 1) for i in range(49)], 0.0048, seg=6, samples=1), paint(trim, 'metal', rough=0.3), 'torso', detail=0.6)
    return fn


def gems(f, at, colors, r=0.012, bone='torso'):
    for c, col in zip(at, colors):
        f.fig.add(ball(c, r, sub=2), paint(col, 'glow', emit=1.6), bone, detail=0.6)


@recipe('silverhair_adept')
def silverhair_adept():
    f = elf('silverhair_adept', 0.84, pose='guard', flare='#c8a8ff', motion=dict(cast='hands'))
    f.hands('fist', 'open')
    f.robe('#3f2560', trim='silver', under='#251638', open_front=0.35, belt='#1c1228', cuff=0.05, hang=0.06)
    f.belt('#1c1228', 'silver', gem='#c89aff')
    elf_face(f, '#d8b8ff')
    f.hair(SILVER, 'long', 1.5)
    f.circlet('silver', gem='#c89aff')
    L = 0.3
    parts = [(limb((0, -0.05, 0), (0, L * 0.6, 0), 0.008, 0.006, seg=10), paint('silver', 'metal', rough=0.25), 0.8), (crystal((0, L * 0.56, 0), (0, 1, 0), 0.12, 0.015), paint('#c8a0ff', 'glow', emit=2.0), 1.0)]
    f.hold('R', parts, (0.45, 0, 0))
    f.done()


@recipe('gloomwood_scout')
def gloomwood_scout():
    f = elf('gloomwood_scout', 0.82, pose='bow', flare='#b8d0a0')
    f.body(arm=0.78, leg=0.82, belly=0.7, muscle=0.6, hands=('fist', 'fist'), feet='none')
    f.trousers('#2a2433')
    f.boots('#241a22', high=0.75, fold='#3a2a38')
    f.vest('#4a3262', long=0.26, laces='#1a1220', trim=None)
    f.belt('#241a1c', 'silver')
    f.bracers('#2c2030', 'leather')
    elf_face(f, '#c8f0a8', ears=None)
    f.hood('#2f2440', peak=0.75, tatter=0.35)
    f.cape('#2f2440', long=0.78, tatter=0.4)
    f.quiver('#3a2638', fletch='#6a8a4a', n=7)
    f.hold('L', bow(0.46, 0.09, recurve=0.8, wood='#5a3f58', wrap='#241a1c')[0], (0, -HALF, 0), at=(0, 0, -0.09))
    f.done()


@recipe('leafplate_knight')
def leafplate_knight():
    f = elf('leafplate_knight', 0.9, pose='guard', broad=0.96, flare='#a8b8ff', base=0.32)
    m = paint('#4a5486', 'metal', rough=0.3, edge=0.8)
    f.body(arm=0.85, leg=0.88, belly=0.75, hands=('fist', 'fist'), feet='none')
    f.trousers('#23263a', 'mail')
    f.plate(m, 'silver', w=1.0)
    silver = paint('silver', 'metal', rough=0.24)
    for s, q in (('L', 1), ('R', -1)):  # leaves swept up off the shoulders
        sh = f.J['shoulder' + s]
        for i in range(3):
            L, y = 0.15 - 0.025 * i, 0.03 - 0.02 * i

            def fn(u, v, q=q, L=L, y=y, sh=sh):
                w = 0.052 * math.sin(min(1, 0.22 + v * 0.95) * math.pi) ** 0.8
                x = (u - 0.5) * 2
                return add(sh, (q * (-0.02 + v * L), y + 0.075 * v * v + 0.012 * (1 - x * x), x * w - 0.03 * v))
            f.fig.add(sheet(fn, 10, 12, 0.007), m if i % 2 else silver, 'arm' + s, detail=0.9)
    f.loincloth('#2c2a5a', 'cloth', long=0.24, tatter=0.0, belt='#1c1a30')
    elf_face(f, '#c0c8ff')
    P, r = f.P, f.r
    cap = kit.lathe([(0, 1.18), (0.55, 1.05), (0.98, 0.62), (1.1, 0.12), (1.02, 0.12), (0.9, 0.55), (0, 1.08)], seg=32)
    kit.transform(cap, scale=r, at=P(0, 0.12, -0.08))
    f.fig.add(cap, m, 'head', detail=1.2)
    f.fig.add(ring(P(0, 0.27, -0.08), r * 1.09, r * 0.07, seg=36, flat=1.6), silver, 'head', detail=0.7)
    f.fig.add(sheet(lambda u, v: P(0, 1.15 + 0.75 * v * math.sin(u * math.pi) ** 0.6 - 0.55 * u * u, 0.95 - 2.2 * u - 0.45 * v), 18, 6, r * 0.14), silver, 'head', detail=1.1)
    f.hair(SILVER, 'long', 0.9, cap=False)
    f.hold('R', weapons.sword(0.56, 0.038, guard_w=0.13, pommel='wheel'), (0.5, 0, 0))
    f.done()


@recipe('ribbonwind_mage')
def ribbonwind_mage():
    f = elf('ribbonwind_mage', 0.85, pose='staff', skin='#c4c2cf', flare='#c8f0ff')
    f.hands()
    f.robe('#79aeda', trim='silver', under='#dfe6ee', open_front=0.5, belt='#c8d2dc', cuff=0.075, hang=0.1, flare=1.05)
    f.mantle('#dfe8f0', r=0.1, drop=0.05, points=7, trim='silver')
    silk = (paint('#a8d4f4', 'cloth', edge=0.5), paint('#eef2f6', 'cloth', edge=0.4))
    w = f.J['waist']
    for i, (a0, y0, L, s) in enumerate(((2.3, 0.1, 0.34, 1), (3.6, 0.13, 0.36, -1), (3.0, -0.02, 0.32, 1), (4.1, 0.02, 0.28, -1))):
        def fn(u, v, a0=a0, y0=y0, L=L, s=s):  # ribbons streaming out in the wind
            a = a0 + s * v * 0.9
            R = 0.08 + L * v
            return (math.sin(a) * R, w[1] + y0 + 0.07 * math.sin(v * 6 + a0) + (u - 0.5) * 0.042 * (1 - 0.6 * v) + 0.06 * v, w[2] + math.cos(a) * R)
        f.fig.add(sheet(fn, 3, 22, 0.005), silk[i % 2], 'torso', detail=0.9)
    elf_face(f, '#b8f0ff')
    f.hair('#f2f0f4', 'long', 1.25, wind=1.1)
    L = 0.92
    parts, top, _ = magic.shaft(L, 0.011, '#cfd4da', 0.008, 3, f.grip_at(L))
    down, vein = paint('#f2f6fa', 'fur', grain=0.4), paint('silver', 'metal', rough=0.25)
    for q in (-1, 1):
        for i in range(3):
            d = kit.norm((q * (0.5 + 0.35 * i), 1.1 - 0.35 * i, 0))
            n = (-d[1], d[0], 0)
            parts.append((sheet(lambda u, v, d=d, n=n, i=i: add(top, add(mul(d, v * (0.15 - 0.02 * i)), mul(n, (u - 0.5) * 0.045 * math.sin(min(1, v + 0.15) * math.pi) ** 0.7))), 6, 10, 0.005), down, 0.8))
            parts.append((tube([top, add(top, mul(d, 0.14 - 0.02 * i))], [0.005, 0.002], seg=5), vein, 0.3))
    parts.append((ball(top, 0.02, sub=3), paint('#a8e8ff', 'glow', emit=1.8), 0.7))
    f.staff(parts)
    f.done()


@recipe('stonering_magus')
def stonering_magus():
    f = elf('stonering_magus', 0.88, pose='staff', flare='#ffc070')
    f.hands()
    f.robe('#2f2f78', trim='bronze', under='#c07a1c', open_front=0.62, belt='#3a2416', cuff=0.066, hang=0.09, tabard='#8a1f28', tab_trim='bronze')
    f.mantle('#8a1f28', r=0.12, drop=0.08, points=8, jag=0.0, trim='bronze')
    f.mantle('#c07a1c', r=0.085, drop=0.03, points=8, jag=0.0, y=0.012)
    bronze = paint('bronze', 'metal', rough=0.32)
    c = add(f.J['waist'], (0, 0.005, 0.098))
    for i, t in enumerate(((HALF, 0, 0), (HALF, 0.6, 0), (HALF, -0.6, 0))):
        f.fig.add(ring(c, 0.03 - 0.004 * i, 0.0035, rot=t, seg=24), bronze, 'torso', detail=0.6)
    elf_face(f, '#ffd89a')
    f.hair(SILVER, 'tied', 1.1)
    f.circlet('bronze', points=5, rise=0.3)
    L = 0.94
    parts, top, _ = magic.shaft(L, 0.012, '#c8ccd4', 0.004, 3, f.grip_at(L))
    c = add(top, (0, 0.075, 0))
    parts.append((ring(c, 0.07, 0.008, rot=(HALF, 0, 0), seg=36), paint('silver', 'metal', rough=0.24), 1.0))
    for i, col in enumerate(('#ff4a2a', '#ffb02a', '#5ae06a', '#3ac8ff', '#5a6aff', '#c86aff')):
        a = i / 6 * 6.283
        parts.append((ball(add(c, (math.sin(a) * 0.07, math.cos(a) * 0.07, 0)), 0.0175, sub=2), paint(col, 'glow', emit=1.7), 0.7))
    parts.append((crystal(add(c, (0, -0.03, 0)), (0, 1, 0), 0.06, 0.013), paint('#f4f0ff', 'glow', emit=1.4), 0.6))
    f.staff(parts)
    f.done()


@recipe('hushed_mortician')
def hushed_mortician():
    f = elf('hushed_mortician', 0.9, pose='staff', skin='#b8bab0', broad=0.8, hunch=0.03, flare='#c0e890', motion=dict(cadence=1.3))
    f.hands('fist', 'claw', arm=0.65)
    f.robe('#26272a', tatter=1.0, under='#4d5230', open_front=0.45, belt='#1a1714', cuff=0.075, hang=0.13, seed=9)
    f.mantle('#4d5230', r=0.11, drop=0.12, points=9, jag=0.05)
    elf_face(f, '#c8ff8a', 2.8, ears=None, cheek=1.6, age=0.9, jaw=0.78)
    f.hood('#1e1f22', peak=0.35, tatter=0.8, size=1.12)
    P, r = f.P, f.r  # the cowl's tall crown
    f.fig.add(tube([P(0, 0.95, -0.2), P(0, 1.75, -0.35), P(0, 2.45, -0.75), P(0, 2.6, -1.2)], [r * 1.05, r * 0.75, r * 0.38, r * 0.04], seg=18), paint('#1e1f22', 'cloth', wash=0.95, edge=0.5), 'head', detail=1.2)
    for s, q in (('L', 1), ('R', -1)):
        for p in skull(add(f.J['chest'], (q * f.sw * 0.62, 0.035, f.sw * 0.72)), 0.02, bone='#c8ccd2'):
            f.fig.add(p[0], p[1], 'torso', detail=0.6)
    L = 0.95
    parts, top, _ = magic.shaft(L, 0.011, '#d8d0b4', 0.02, 8, f.grip_at(L))
    bone = paint('#e4dcc0', 'bone', edge=0.6)
    parts += [(kit.fuse([ball(add(top, (q * 0.016, 0.0, 0)), 0.02) for q in (-1, 1)] + [limb(add(top, (0, -0.05, 0)), top, 0.012, 0.015)], 0.003, 1), bone, 0.8), (spike(add(top, (0, 0.01, 0)), (0.12, 1, 0), 0.13, 0.013, 8), bone, 0.8)]
    f.staff(parts)
    f.done()


@recipe('pactbinder')
def pactbinder():
    f = elf('pactbinder', 0.88, pose='staff', flare='#ff6a3a')
    f.hands('fist', 'claw')
    f.robe('#4a1d44', trim='bronze', under='#1f0f20', open_front=0.4, belt='#2a1418', cuff=0.06, hang=0.08, tabard='#6a2434', tab_trim='bronze')
    obsid, brass = paint('#17131b', 'stone', rough=0.18, edge=0.9), paint('#b98a3e', 'metal', rough=0.32)
    f.mantle('#211626', r=0.11, drop=0.05, points=9, jag=0.03, trim='bronze', kind='leather')
    for s, q in (('L', 1), ('R', -1)):  # great horns off the shoulders
        sh = f.J['shoulder' + s]
        f.fig.add(ball(add(sh, (q * 0.005, 0.02, 0)), 0.05, sq=(1.1, 0.75, 1.1)), obsid, 'arm' + s, detail=1.0)
        f.fig.add(tube([add(sh, (q * 0.03, 0.035, 0)), add(sh, (q * 0.115, 0.075, 0)), add(sh, (q * 0.15, 0.165, -0.01)), add(sh, (q * 0.115, 0.25, -0.02))], [0.032, 0.026, 0.016, 0.001], seg=10), obsid, 'arm' + s, detail=1.2)
        f.fig.add(tube([add(sh, (q * 0.03, 0.02, -0.03)), add(sh, (q * 0.1, 0.03, -0.075)), add(sh, (q * 0.13, 0.085, -0.11))], [0.02, 0.014, 0.001], seg=8), obsid, 'arm' + s, detail=0.7)
        f.fig.add(ring(add(sh, (q * 0.05, 0.045, 0)), 0.03, 0.006, rot=(0, 0, q * -1.1), seg=20), brass, 'arm' + s, detail=0.5)
    elf_face(f, '#ff8a3a', 2.6)
    f.hair('#2a2230', 'long', 0.9)
    f.circlet('bronze', points=3, rise=0.5)
    L = 0.92
    parts, top, _ = magic.shaft(L, 0.012, '#8a6528', 0.006, 4, f.grip_at(L))
    c = add(top, (0, 0.05, 0))
    for i in range(4):
        a = i * HALF + 0.4
        d = (math.sin(a), 0, math.cos(a))
        parts.append((tube([add(top, (0, -0.02, 0)), add(c, mul(d, 0.052)), add(c, add(mul(d, 0.04), (0, 0.055, 0))), add(c, add(mul(d, 0.062), (0, 0.1, 0)))], [0.011, 0.01, 0.007, 0.0008], seg=6), brass, 0.7))
    for i in range(5):
        parts.append((spike(add(top, (0, -0.05 - 0.035 * i, 0)), ((-1) ** i, 0.5, 0), 0.032, 0.007, 5), brass, 0.3))
    parts.append((ball(c, 0.036, sub=3), paint('#c83a18', 'glow', emit=1.7), 1.0))
    f.staff(parts)
    f.done()


@recipe('runelance_evoker')
def runelance_evoker():
    f = elf('runelance_evoker', 0.92, pose='staff', broad=0.96, flare='#c070ff', base=0.33)
    f.hands()
    gold, night = paint('gold', 'metal', rough=0.26), paint('#1c2a6a', 'metal', rough=0.22, edge=0.8)
    f.robe('#18204e', trim='gold', under='#c09a40', open_front=0.4, belt='#c09a40', cuff=0.058, hang=0.06)
    f.vest(night, long=0.1, trim='gold', w=1.05)
    for s in 'LR':
        f.pauldron(s, night, 'gold', r=0.062, lames=3)
    f.bracers(night, trim='gold')
    collar(f, '#18204e', high=0.19, wide=0.13, trim='gold', points=5)
    elf_face(f, '#d8b0ff', 4.0, eye_r=1.25)
    f.hair(SILVER, 'short', 1.0)
    L = 1.0
    parts, top, _ = magic.shaft(L, 0.0135, '#26284a', 0.0, 3, f.grip_at(L))
    hot = paint('#b04aff', 'glow', emit=2.6)
    y0 = top[1]
    parts.append((coil((0, y0 - 0.36, 0), (0, y0 - 0.02, 0), 0.0145, 6, 0.0035), hot, 0.6))
    parts.append((crystal(add(top, (0, -0.02, 0)), (0, 1, 0), 0.19, 0.03), hot, 1.1))
    for q in (-1, 1):
        parts.append((tube([add(top, (0, -0.05, 0)), add(top, (q * 0.055, 0.0, 0)), add(top, (q * 0.06, 0.07, 0)), add(top, (q * 0.04, 0.13, 0))], [0.012, 0.011, 0.008, 0.0008], seg=7), gold, 0.7))
    f.staff(parts)
    f.done()


@recipe('iron_crowned_sorcerer')
def iron_crowned_sorcerer():
    f = elf('iron_crowned_sorcerer', 0.9, pose='staff', skin='#9d95a8', flare='#ff5a6a')
    f.hands('fist', 'claw')
    f.robe('#1c1820', trim='iron', under='#7a1424', open_front=0.65, belt='#4a1a5a', cuff=0.075, hang=0.11, sash='#4a1a5a', folds=8)
    f.mantle('#4a1a5a', r=0.13, drop=0.05, points=7, jag=0.05)
    f.mantle('#1c1820', r=0.1, drop=0.02, points=7, jag=0.035, y=0.014)
    f.cape('#7a1424', long=1.0, tatter=0.5)
    elf_face(f, '#ff5a5a', 2.8, age=0.6)
    f.hair('#16131a', 'long', 1.3)
    iron = paint('#35343a', 'metal', rough=0.4, edge=0.9)
    P, r = f.P, f.r
    f.circlet('iron')
    for q in (-1, 1):
        f.fig.add(tube([P(q * 0.7, 0.45, 0.6), P(q * 1.15, 0.85, 0.45), P(q * 1.3, 1.65, 0.15), P(q * 0.95, 2.45, 0.1)], [r * 0.2, r * 0.19, r * 0.13, r * 0.01], seg=9), iron, 'head', detail=1.2)
        f.fig.add(tube([P(q * 0.95, 0.45, 0.1), P(q * 1.45, 0.75, -0.2), P(q * 1.65, 1.3, -0.4)], [r * 0.15, r * 0.11, r * 0.01], seg=8), iron, 'head', detail=0.8)
    f.fig.add(spike(P(0, 0.45, 0.98), (0, 1, 0.05), r * 0.75, r * 0.12, 6), iron, 'head', detail=0.6)
    L = 0.94
    parts, top, _ = magic.shaft(L, 0.014, '#2a2026', 0.034, 6, f.grip_at(L))
    bark = paint('#2a2026', 'wood', edge=0.6)
    for a in (0.2, 2.3, 4.4):
        parts.append((tube([add(top, (0, -0.05, 0)), add(top, (math.cos(a) * 0.045, -0.005, math.sin(a) * 0.045)), add(top, (math.cos(a) * 0.03, 0.055, math.sin(a) * 0.03))], [0.012, 0.0105, 0.001], seg=7), bark, 0.6))
    dark = paint('#7a1a4a', 'gem', rough=0.08, emit=0.5)
    for d, L2 in (((0, 1, 0), 0.13), ((0.45, 1, 0.1), 0.085), ((-0.4, 1, 0.2), 0.08)):
        parts.append((crystal(add(top, (0, -0.015, 0)), d, L2, 0.02), dark, 0.9))
    f.staff(parts)
    f.done()


@recipe('sunburst_hierarch')
def sunburst_hierarch():
    f = elf('sunburst_hierarch', 0.9, pose='staff', flare='#ffd870', motion=dict(cadence=1.3))
    f.hands()
    gold = paint('#c79a42', 'metal', rough=0.32)
    f.robe('#4a1c46', trim='gold', under='#2a1028', open_front=0.25, belt='#c79a42', cuff=0.08, hang=0.11, tabard='#b08a3a', tab_trim='gold', flare=1.08)
    f.mantle('#4a1c46', r=0.125, drop=0.1, points=14, jag=0.0, trim='gold')
    elf_face(f, '#ffe08a', 2.2, ears=None)
    f.hood('#381436', peak=0.1, trim='gold', size=1.06)
    P, r = f.P, f.r
    f.fig.add(sheet(lambda u, v: P((u - 0.5) * 1.75, -0.12 - 1.5 * v, 1.12 - 0.42 * ((u - 0.5) * 2) ** 2 + 0.06 * math.sin(u * 19) * v + 0.1 * v), 22, 12, r * 0.05), paint('#8a5a7e', 'cloth', edge=0.4), 'head', detail=0.9)
    n = add(f.J['neck'], (0, 0.06, -0.075))  # the sun behind the head
    rays = []
    for i in range(17):
        a = (i / 16 - 0.5) * 4.3
        d = (math.sin(a), math.cos(a), 0)
        L = 0.23 if i % 2 == 0 else 0.17
        rays.append(tube([add(n, mul(d, 0.09)), add(n, mul(d, 0.09 + (L - 0.09) * 0.5)), add(n, mul(d, L))], [0.013, 0.012, 0.0008], seg=6, sq=0.45, hint=(0, 0, 1)))
    arc = [add(n, (math.sin(a) * 0.105, math.cos(a) * 0.105, 0)) for a in [(i / 30 - 0.5) * 4.4 for i in range(31)]]
    f.fig.add(kit.join(rays, 'rays'), gold, 'torso', detail=1.4)
    f.fig.add(tube(arc, 0.011, seg=8, samples=1), gold, 'torso', detail=0.8)
    L = 0.98
    parts, top, _ = magic.shaft(L, 0.013, '#9a6a30', 0.0, 3, f.grip_at(L))
    c = add(top, (0, 0.045, 0))
    parts.append((kit.lathe([(0, 0.01), (0.036, 0.008), (0.042, 0), (0.036, -0.008), (0, -0.01)], c=c, rot=(HALF, 0, 0), seg=28), gold, 0.9))
    parts.append((ball(c, 0.018, sub=2), paint('#ffe08a', 'glow', emit=2.0), 0.6))
    parts.append((kit.join([spike(add(c, mul((math.sin(a), math.cos(a), 0), 0.038)), (math.sin(a), math.cos(a), 0), 0.036, 0.008, 5) for a in [i / 10 * 6.283 for i in range(10)]], 'rays'), gold, 0.7))
    f.staff(parts)
    f.done()


def saber(length=0.44):
    return weapons.sword(length, 0.034, curve=0.075, section='ridge', guard='flared', guard_w=0.075)


@recipe('twinblade_dancer')
def twinblade_dancer():
    f = elf('twinblade_dancer', 0.85, pose='dual', flare='#d8e0ff', motion=dict(cadence=2.1, attack='sweep'), stance=0.05)
    f.body(arm=0.8, leg=0.85, belly=0.68, muscle=0.75, hands=('fist', 'fist'), feet='none')
    f.trousers('#1f2130')
    f.boots('#191a24', high=0.8)
    f.vest('#39405e', long=0.2, scales=('#4a5478', '#5f6a90'), trim='silver')
    f.bracers('silver')
    f.loincloth('#23253a', 'cloth', long=0.22, tatter=0.0, belt='#8a1f3a')
    red, w = paint('#8a1f3a', 'cloth', edge=0.5), f.J['waist']
    f.fig.add(ring(add(w, (0, -0.012, 0)), f.sw * 0.86, 0.018, sq=0.82, seg=32, flat=1.8), red, 'torso', detail=0.8)
    for a0, L in ((2.5, 0.36), (2.9, 0.28)):  # the scarf's loose ends fly behind
        f.fig.add(sheet(lambda u, v, a0=a0, L=L: (math.sin(a0) * (0.07 + L * v), w[1] - 0.015 - 0.1 * v + 0.05 * math.sin(v * 6) + (u - 0.5) * (0.03 + 0.03 * v), math.cos(a0) * (0.07 + L * v)), 4, 20, 0.006), red, 'torso', detail=1.0)
    elf_face(f, '#e8f0ff')
    f.hair('#f0eef4', 'tied', 1.4, wind=0.5)
    f.hold('R', saber(), (0.35, 0, 0))
    f.hold('L', saber(), (0.35, 0, 0))
    f.done()


@recipe('ivorybow_marksman')
def ivorybow_marksman():
    f = elf('ivorybow_marksman', 0.89, pose='bow', flare='#a8f0e0', broad=0.92, base=0.33)
    f.body(arm=0.82, leg=0.86, belly=0.72, muscle=0.7, hands=('fist', 'fist'), feet='none')
    f.trousers('#1c2c30')
    f.boots('#16242a', high=0.85, fold='#a8b4b8')
    f.vest('#1f5a5e', long=0.34, scales=('#1f5a5e', '#2c767a'), trim='silver')
    f.belt('#16242a', 'silver')
    f.bracers('silver')
    f.pauldron('L', paint('silver', 'metal', rough=0.24), 'silver', r=0.058, lames=3)
    elf_face(f, '#a8fff0')
    f.hair(SILVER, 'long', 1.1)
    f.circlet('silver', gem='#5af0d8')
    f.cape('#174448', long=0.62, trim='silver', half='R')
    f.quiver('#b8c0c8', n=8, fletch='#e8eef0', trim='silver', long=1.1)
    f.hold('L', bow(0.72, 0.11, recurve=1.3, r=0.0125, wood='#e8dcc0', kind='bone', nock='#b8c0c8', wrap='#174448')[0], (0, -HALF, 0), at=(0, 0, -0.11))
    f.done()
