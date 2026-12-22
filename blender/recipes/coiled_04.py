"""json/items_04.json: people of scale and water. Salamanders, nagas and merfolk."""

import math

from families import hafted, humanoid as hu, magic, ranged, weapons
from families.folk import Folk
from families.shapes import spike
from lib import kit, surface
from lib.kit import add, ball, limb, lerp, mul, ring, sheet, tube
from lib.mats import paint
from recipes import recipe

HALF = math.pi / 2


def scl(c, **kw):
    return paint(c, 'scale', **{**dict(wash=0.7, edge=0.45), **kw})


def neck_up(size):
    s = hu.stand(size)
    return dict(neckY=s['neckY'] + 0.012, headY=s['headY'] + 0.024)


def pole(f, head, length, *a, **kw):
    """A polearm whose butt rests on the floor."""
    f.staff(hafted.polearm(head, length, *a, grip_at=f.grip_at(length), **kw))


def coiled(name, size, skin, pose='guard', kind='scale', broad=1.05, base=0.38, tall=None, **kw):
    """A torso that rises out of a snake's coils."""
    kw = {**neck_up(size), **kw}
    return Folk(name, size, base, skin, kind, pose=pose, lower='none', broad=broad, tall=tall or size * 1.12, motion={**dict(heavy=0.25), **kw.pop('motion', {})}, **kw)


def sash(f, color, metal='bronze', flap='#8a5a2a', long=0.17):
    y, m = f.J['hip'][1] + 0.015, paint(metal, 'metal', rough=0.34)
    R = f.sw * 0.84
    f.fig.add(ring((0, y, 0), R, 0.017, sq=0.92, seg=36, flat=1.7), color if not isinstance(color, str) else paint(color, 'cloth', edge=0.5), 'hips', detail=0.9)
    f.fig.add(ball((0, y, R * 0.98), 0.026, sq=(1, 1, 0.4)), m, 'hips', detail=0.7)
    if flap:
        f.fig.add(sheet(lambda u, v: ((u - 0.5) * (0.09 - 0.02 * v), y - 0.01 - long * v, R * 1.02 + 0.006 * math.sin(u * 9) + 0.018 * math.sin(v * 2.4)), 8, 12, 0.007), paint(flap, 'cloth', edge=0.6), 'hips', detail=0.7)


def lizard_face(f, eyes='#ffc21a', r=None, **o):
    f.head(r=r or 0.07 * f.k ** 0.75, **{**dict(age=0.4, jaw=1.1, chin=0.8, nose=0.25, nose_w=1.3, brow=1.35, cheek=1.05, ears=None, mouth=1.0, snout=0.62, eyes=eyes, eye_glow=1.5, eye_r=0.9, skull=(0.95, 0.8, 1.1)), **o})


def frill(f, skin, ribs, size=1.0, marks=None):
    """The hood behind the head; marks: stripes of gold down it."""
    P, r = f.P, f.r

    def fn(u, v, off=0.0):
        a = (u - 0.5) * 2
        x = a * (1.0 + 1.35 * size * v * (1 - 0.2 * abs(math.sin(u * math.pi * 7))))
        return P(x, 0.75 * (1 - abs(a) ** 2.4) * (0.7 + 0.75 * v * size) - 1.0 * abs(a) ** 2 * (1 + 0.6 * (size - 1)) - 0.05, -0.3 - 0.45 * v + 0.35 * abs(a) * v + off)
    f.fig.add(sheet(fn, 42, 8, 0.006), skin, 'head', detail=1.4)
    f.fig.add(kit.join([tube([fn(u, 0.0, 0.05), fn(u, 0.5, 0.05), fn(u, 1.0, 0.05)], [r * 0.09, r * 0.075, r * 0.03], seg=6, samples=3) for u in [(i + 0.5) / 7 for i in range(7)]], 'ribs'), ribs, 'head', detail=0.8)
    if marks:
        f.fig.add(kit.join([tube([fn(i / 24, v, 0.09) for i in range(1, 24)], r * 0.055, seg=5, samples=1) for v in (0.45, 0.72, 0.96)], 'marks'), marks, 'head', detail=0.5)


def ember_rings(f, path, radius, w, color='#ffb02a', step=9, r=0.011):
    """Warm spots in rings round the tail."""
    out = []
    for i in range(14, len(path) - 12, step):
        d = kit.norm((path[i][0], 0.7, path[i][2]))
        for t in (-0.6, 0.0, 0.6):
            n = kit.norm(add(d, (0, t, 0)))
            out.append(kit.aim(ball((0, 0, 0), r * (1 - 0.4 * i / len(path)), sq=(1, 0.3, 1), sub=2), n, add(path[i], mul(n, radius(i) * 1.02))))
    f.fig.add(kit.join(out, 'embers'), paint(color, 'glow', emit=2.2), weights=w, detail=0.4)


# ---------------------------------------------------------------- salamanders


@recipe('cinderscale_salamander')
def cinderscale_salamander():
    f = coiled('cinderscale_salamander', 0.94, '#b0683c', kind='skin', flare='#ff8a2a')
    f.body(arm=1.05, muscle=1.0, hands=('fist', 'open'))
    ember_rings(f, *f.coils('#c8421a', '#7a1f12', '#e8a04a', stripes=lambda row, a: 1 if row % 9 < 3 else 0))
    sash(f, '#5a2a16', flap='#7a2a14')
    f.straps('#4a2414', cross=False, studs='bronze')
    f.bracers('bronze', upper=True)
    f.head(age=0.5, jaw=1.15, chin=1.1, nose=0.9, brow=1.5, cheek=1.1, ears='point', ear=0.7, eyes='#ffd23a', eye_glow=2.6)
    f.horns('swept', '#2a1712', 0.24)
    pole(f, hafted.spearhead(0.055, 0.17), 0.86, wood='#4a2a18', wrap='#7a2a14', fit=paint('bronze', 'metal', rough=0.35))
    f.done()


@recipe('embersilk_mystic')
def embersilk_mystic():
    f = coiled('embersilk_mystic', 0.92, '#c45a2e', kind='skin', pose='staff', broad=0.92, flare='#ffb03a', motion=dict(cadence=1.5))
    f.body(arm=0.8, muscle=0.6, belly=0.75, hands=('fist', 'open'))
    ember_rings(f, *f.coils('#e0702a', '#a8281a', '#f0c068', stripes=lambda row, a: 1 if abs(a) < 0.45 else 0, thick=0.92), color='#ffe06a', step=14, r=0.008)
    f.vest('#a8321c', 'cloth', long=0.12, trim='gold')
    f.mantle('#d8882a', r=0.13, drop=0.11, points=9, jag=0.03, trim='gold')
    red = paint('#c23a1c', 'cloth', edge=0.5)
    c = f.J['shoulderL']
    for q in (-1, 1):  # the silk's long ends
        f.fig.add(sheet(lambda u, v, q=q: (q * (0.07 + 0.13 * v + 0.02 * math.sin(v * 7)), c[1] - 0.02 - 0.42 * v + (u - 0.5) * 0.02, -0.07 - 0.1 * v + (u - 0.5) * 0.08), 5, 18, 0.006), red, 'torso', detail=1.0)
    sash(f, '#8a2a16', 'gold', '#e09a3a', 0.2)
    f.fig.add(ring(add(f.J['neck'], (0, 0.0, 0.004)), 0.054, 0.012, seg=30), paint('bronze', 'metal', rough=0.3), 'torso', detail=0.8)
    f.head(age=0.3, jaw=0.9, chin=0.9, nose=0.9, nose_w=0.8, brow=1.1, cheek=1.05, ears='point', ear=0.9, eyes='#ffe24a', eye_glow=2.4)
    f.horns('ram', '#a81e1a', 0.22)
    L = 0.92
    parts, top, _ = magic.shaft(L, 0.012, '#b98a3e', 0.004, 3, f.grip_at(L))
    brass = paint('#c89640', 'metal', rough=0.3)
    for i in range(5):
        a = i / 5 * 6.283
        parts.append((tube([add(top, (0, -0.02, 0)), add(top, (math.cos(a) * 0.045, 0.02, math.sin(a) * 0.045)), add(top, (math.cos(a) * 0.05, 0.065, math.sin(a) * 0.05)), add(top, (math.cos(a) * 0.02, 0.105, math.sin(a) * 0.02))], [0.009, 0.0085, 0.007, 0.0008], seg=6), brass, 0.5))
    parts.append((ball(add(top, (0, 0.045, 0)), 0.033, sub=3), paint('#ff6a1a', 'glow', emit=1.9), 0.9))
    f.staff(parts)
    f.done()


@recipe('moltencrown_tyrant')
def moltencrown_tyrant():
    f = coiled('moltencrown_tyrant', 1.08, '#8a1c18', broad=1.4, base=0.45, tall=1.22, tris=12000, boss=True, flare='#ff6a1a', motion=dict(attack='overhead', heavy=0.6))
    f.body(arm=1.45, muscle=1.2, neck=1.4, hands=('fist', 'claw'), dress=f.snake_scales('#6e1512', None))
    path, radius, w = f.coils('#2a1414', '#8a1c18', '#5a1a14', thick=1.35, turns=1.6, stripes=lambda row, a: 1 if row % 8 < 3 else 0, ridge='#17100e')
    crack = []
    for i in range(10, len(path) - 14, 3):  # fire in the seams of the hide
        d = kit.norm((path[i][0], 0.35 + 0.5 * math.sin(i * 1.7), path[i][2]))
        e = kit.norm((path[i + 3][0], 0.35 + 0.5 * math.sin((i + 3) * 1.7), path[i + 3][2]))
        crack.append(tube([add(path[i], mul(d, radius(i) * 1.02)), add(lerp(path[i], path[i + 3], 0.5), mul(kit.norm(add(d, (0, 0.3, 0))), radius(i) * 1.03)), add(path[i + 3], mul(e, radius(i + 3) * 1.02))], 0.0055, seg=5, samples=2))
    f.fig.add(kit.join(crack, 'cracks'), paint('#ff7a1e', 'glow', emit=3.0), weights=w, detail=0.6)
    black, gold = paint('#3a2a20', 'metal', rough=0.38, edge=0.9), paint('gold', 'metal', rough=0.3)
    f.vest(black, long=0.2, trim='gold', w=1.1)
    for s in 'LR':
        f.pauldron(s, black, 'gold', r=0.095, lames=3, spikes=3)
    f.bracers(black, trim='gold')
    sash(f, black, 'gold', '#6a1412', 0.2)
    f.head(r=0.085, age=0.8, jaw=1.4, chin=1.3, nose=0.8, nose_w=1.5, brow=2.0, cheek=1.2, ears=None, eyes='#ffd23a', eye_glow=3.4, mouth=1.1)
    f.circlet('gold', points=9, rise=0.6)
    f.horns('bull', '#17100e', 0.32, ridges=6)
    hot = paint('#ff8a2a', 'glow', emit=2.4)
    L = 0.98
    parts = hafted.polearm(hafted.halberd_head, L, 0.015, grip_at=f.grip_at(L), wood='#2a1a14', collars=(0.3, 0.6, 0.85), fit=gold)
    top = L * (1 - f.grip_at(L))
    parts += [(tube([(x, top - 0.05 + 0.03 * i, z * 0.012) for i, x in enumerate((0.03, 0.055, 0.035, 0.07, 0.05))], 0.004, seg=5), hot, 0.4) for z in (-1, 1)]
    f.staff(parts)
    f.done()


# ---------------------------------------------------------------- nagas

SCIM = lambda t: 0.72 + 0.7 * (t / 0.72) ** 1.6 if t < 0.72 else 1.42 * max(0.0, 1 - ((t - 0.72) / 0.28) ** 1.5)


@recipe('scimitar_naga')
def scimitar_naga():
    f = coiled('scimitar_naga', 0.95, '#3f8a4a', broad=1.2, flare='#e8d06a')
    f.body(arm=1.15, muscle=1.05, hands=('fist', 'fist'), dress=f.snake_scales('#2c6a38'))
    path, radius, w = f.coils('#357a42', '#1d4a2a', '#c8b06a', stripes=lambda row, a: 1 if row % 6 < 2 else 0)
    bronze, steel = paint('bronze', 'metal', rough=0.34), paint('steel', 'metal', rough=0.3)
    f.vest('#5a4022', long=0.3, scales=('#a8763a', '#a9b0b8'), trim='bronze')
    for s in 'LR':
        f.pauldron(s, bronze, 'steel', r=0.07, lames=3)
    f.bracers('bronze')
    hoops = [kit.aim(ring((0, 0, 0), radius(i) * 1.08, 0.009, seg=24, flat=2.4), kit.norm(kit.sub(path[i + 1], path[i - 1])), path[i]) for i in range(18, len(path) - 24, 13)]
    f.fig.add(kit.join(hoops, 'tail plates'), bronze, weights=w, detail=1.2)
    lizard_face(f)
    P, r = f.P, f.r
    cap = kit.lathe([(0, 1.12), (0.55, 1.0), (0.98, 0.58), (1.12, 0.1), (1.04, 0.1), (0.9, 0.52), (0, 1.02)], seg=30)
    kit.transform(cap, scale=r, at=P(0, 0.05, -0.1))
    f.fig.add(cap, steel, 'head', detail=1.2)
    f.fig.add(ring(P(0, 0.16, -0.1), r * 1.12, r * 0.08, seg=32, flat=1.6), bronze, 'head', detail=0.7)
    f.fig.add(sheet(lambda u, v: P(0, 1.0 + 0.95 * v * math.sin(0.25 + u * 2.6) - 0.6 * u * u, 0.8 - 1.95 * u - 0.35 * v), 18, 6, r * 0.14), paint('#a83020', 'fur', edge=0.6), 'head', detail=1.1)
    f.hold('R', weapons.sword(0.46, 0.05, curve=0.09, section='ridge', profile=SCIM, guard='disc', guard_w=0.09, pommel='ball', fit=bronze), (0.45, 0, 0))
    f.hold('L', weapons.kite(0.42, 0.26, face='#2c5a3a', charge='#c8a04a', device='chevron'), (0, 0.35, 0), at=(0.03, 0, 0.05))
    f.done()


@recipe('cobrastaff_naga')
def cobrastaff_naga():
    f = coiled('cobrastaff_naga', 0.92, '#4f9a6a', pose='staff', broad=0.92, flare='#b88aff', motion=dict(cadence=1.5))
    f.body(arm=0.8, muscle=0.6, belly=0.72, hands=('fist', 'open'), dress=f.snake_scales('#357a50'))
    f.coils('#1f5236', '#0f2a1c', '#a8b878', stripes=lambda row, a: 1 if abs(abs(a) - 0.7) < 0.22 else 0, thick=0.92)
    f.vest('#4a2470', 'cloth', long=0.55, trim='gold', w=1.08)
    f.mantle('#6a3a96', r=0.11, drop=0.06, points=7, trim='gold')
    sash(f, '#c09a40', 'gold', '#4a2470', 0.24)
    f.bracers('gold')
    lizard_face(f, '#d8a0ff')
    frill(f, scl('#2c6a48'), scl('#c8b06a'), 1.0)
    f.circlet('gold', gem='#c07aff')
    L = 0.95
    parts, top, _ = magic.shaft(L, 0.012, '#5a3a22', 0.012, 4, f.grip_at(L))
    b = paint('bronze', 'metal', rough=0.32)
    parts.append((tube([add(top, (0, -0.06, 0)), add(top, (0, 0.0, -0.028)), add(top, (0, 0.07, -0.02)), add(top, (0, 0.105, 0.02))], [0.014, 0.016, 0.015, 0.014], seg=10), b, 0.9))
    parts.append((sheet(lambda u, v: add(top, ((u - 0.5) * 0.125 * math.sin(min(1, v * 0.9 + 0.12) * math.pi) ** 0.7, -0.025 + 0.13 * v, -0.022 + 0.045 * abs(u - 0.5))), 12, 10, 0.007), b, 1.0))
    parts.append((ball(add(top, (0, 0.108, 0.035)), 0.021, sq=(1, 0.72, 1.5)), b, 0.8))
    parts += [(ball(add(top, (q * 0.014, 0.116, 0.048)), 0.0055, sub=2), paint('#c07aff', 'glow', emit=2.6), 0.4) for q in (-1, 1)]
    f.staff(parts)
    f.done()


@recipe('arbalest_naga')
def arbalest_naga():
    f = coiled('arbalest_naga', 0.93, '#2f9a5c', pose='bow', broad=1.02, flare='#8af0b0')
    f.body(arm=0.98, muscle=0.85, hands=('fist', 'fist'), dress=f.snake_scales('#1f7a48'))
    diamond = lambda row, a: 1 if abs((row % 12) - 6) / 6 + abs(a) / 1.1 < 0.62 else 0
    f.coils('#2a8a52', '#123a26', '#b8c07a', stripes=diamond)
    f.vest('#6a4426', long=0.15, laces='#2a1810', studs='iron')
    f.straps('#3a2414', cross=True, studs='bronze')
    sash(f, '#3a2414', 'iron', None)
    f.quiver('#4a2e1a', n=7, shafts='#8a7a5a', heads='steel', trim='iron')
    f.bracers('#4a2e1a', 'leather', trim='iron')
    lizard_face(f, '#ffe04a')
    f.fins('#1f6a40', 0.7, crest=False)
    f.hold('L', weapons.crossbow(0.4, 0.42), (HALF - 0.1, 0, 0), at=(0, 0.02, 0.05))
    f.done()


@recipe('gilded_nagaraja')
def gilded_nagaraja():
    f = coiled('gilded_nagaraja', 1.1, '#8a9a3e', broad=1.3, base=0.45, tall=1.32, tris=12000, boss=True, flare='#ffd84a', motion=dict(attack='sweep', heavy=0.5))
    f.body(arm=1.25, muscle=1.15, neck=1.35, hands=('fist', 'open'), dress=f.snake_scales('#6a8a38', '#e0c060'))
    gold, jade = paint('gold', 'metal', rough=0.28), scl('#5a8238')
    f.coils('#5a8a3e', paint('#c89a3a', 'scale', metal=0.6, rough=0.35), '#e0c060', thick=1.32, turns=1.6, stripes=lambda row, a: 1 if row % 7 < 2 else 0)
    f.fig.add(sheet(lambda u, v: (math.sin((u - 0.5) * 5.4) * (f.sw * 0.86 + 0.035 * v), f.J['hip'][1] + 0.02 - (0.13 + 0.03 * math.cos(u * 40)) * v, math.cos((u - 0.5) * 5.4) * (f.sw * 0.82 + 0.035 * v)), 60, 7, 0.009), gold, 'hips', detail=1.4)
    sash(f, gold, 'gold', '#1f6a5a', 0.26)
    f.bracers('gold', upper=True)
    f.beads('gold', n=13, r=0.012, drop=0.08, kind='metal', big=True)
    f.pauldron('L', gold, 'gold', r=0.08, lames=3)
    f.pauldron('R', gold, 'gold', r=0.08, lames=3)
    lizard_face(f, '#ff9a2a', r=0.086)
    frill(f, jade, scl('#c8a848'), 1.85, marks=gold)
    f.circlet('gold', points=9, rise=0.75, gem='#3affb0')
    pole(f, hafted.glaive_head, 0.92, 0.014, wood='#6a4a1c', collars=(0.2, 0.5, 0.8), fit=gold)
    f.done()


# ---------------------------------------------------------------- merfolk


def mer(name, size, skin, pose='guard', tail=False, **kw):
    kw = {**neck_up(size), **kw}
    return Folk(name, size, kw.pop('base', 0.38 if tail else 0.32), skin, pose=pose, lower='none' if tail else 'legs', skin_kw=dict(rough=0.32, wash=0.75, edge=0.35), flare=kw.pop('flare', '#8af0e0'), **kw)


def mer_skin(f, mat, low=0.3, high=0.0):
    """Fish scales up the legs and over shoulders and forearms, for body(dress=...)."""
    def dress(o, tree):
        J, k = f.J, f.k
        keep = lambda p, n: (p[1] < J['waist'][1] - 0.02 or abs(p[0]) > f.sw * 1.25 or (n[2] < -0.2 and p[1] < J['neck'][1])) and p[1] > 0.05 and min(kit.dist(p, J['handL']), kit.dist(p, J['handR'])) > 0.045 * k
        f.fig.add(kit.join([surface.scale_plate(p, n, surface.along((0, -1, -0.1), n), 0.022 * k, 0.028 * k, 0.1) for p, n in surface.spread(o, 0.018 * k, f.rnd, keep)], 'scales'), mat, 'root', detail=0)
    return dress


def mer_face(f, eyes='#fff2a0', fins='#2a8a80', size=1.0, crest=True, **o):
    f.head(**{**dict(age=0.25, jaw=0.95, chin=0.9, nose=0.65, nose_w=0.9, brow=1.0, cheek=1.0, ears=None, mouth=0.8, eyes=eyes, eye_glow=0.7, eye_r=0.95), **o})
    f.fins(fins, size, crest)


def arm_fins(f, color, long=0.07):
    m = paint(color, 'skin', rough=0.3, edge=0.5)
    for s, q in (('L', 1), ('R', -1)):
        a, b = f.J['elbow' + s], f.J['hand' + s]
        d = kit.norm(kit.sub(b, a))
        out = kit.norm(kit.F(kit.V(d).cross(kit.V((0, 0, 1) if abs(d[2]) < 0.8 else (q, 0, 0)))))
        out = out if out[1] < 0 or out[0] * q > 0.5 else mul(out, -1)
        fn = lambda u, v: add(lerp(a, b, 0.05 + 0.75 * u), add(mul(out, 0.02 + long * v * math.sin(0.4 + u * 2.4) * (1 - 0.15 * abs(math.sin(u * 13)))), mul(d, -0.03 * v)))
        f.fig.add(sheet(fn, 14, 5, 0.0055), m, 'fore' + s, detail=0.8)


def scallop(c, r, tilt=(0, 0, 0)):
    """A ribbed shell, its hinge at the foot."""
    fn = lambda u, v: ((u - 0.5) * 2 * r * math.sin(min(1.0, v * 0.62 + 0.06) * math.pi) ** 0.8, r * (1.7 * v - 0.7) - r * 0.5 * (2 * u - 1) ** 2 * v, r * (0.42 * math.sin(v * math.pi * 0.8 + 0.3) * (1 - (2 * u - 1) ** 2 * 0.7) + 0.06 * abs(math.sin(u * math.pi * 6)) * v))
    o = sheet(fn, 30, 8, r * 0.12)
    kit.transform(o, rot=tilt, at=c)
    return o


@recipe('reefguard_merfolk')
def reefguard_merfolk():
    f = mer('reefguard_merfolk', 0.84, '#8ac4b0', broad=1.08)
    f.body(arm=1.0, leg=1.05, muscle=1.0, feet='web', hands=('fist', 'open'), dress=mer_skin(f, scl('#4a9a88', rough=0.25)))
    f.straps('#c0563c', cross=True, studs='bronze')
    f.belt('#c0563c', 'bronze')
    f.loincloth('#2f6a5a', 'leather', long=0.17, tatter=0.7, belt=None)
    f.bracers('#c0563c', 'leather', trim='bronze')
    arm_fins(f, '#2a8a80')
    mer_face(f)
    pole(f, hafted.fork('barbed'), 0.78, wood='#8a6a3a', fit=paint('bronze', 'metal', rough=0.36), collars=(0.7,))
    f.done()


@recipe('foamhair_siren')
def foamhair_siren():
    f = mer('foamhair_siren', 0.88, '#3f9a9c', pose='pray', tail=True, broad=0.86, tall=0.98, flare='#c0fff4', motion=dict(cadence=1.5, cast='hands'))
    pearl = paint('#f2ead8', 'gem', rough=0.12, edge=0.2)
    f.body(arm=0.74, muscle=0.4, belly=0.72, neck=0.9, hands=('open', 'open'), dress=mer_skin(f, scl('#2c7a86', rough=0.2)))
    f.coils(scl('#3ab0a8', rough=0.18), scl('#1f6a8a', rough=0.18), '#a8e0cc', thick=0.86, turns=1.45, stripes=lambda row, a: 1 if abs(a) < 0.5 or row % 7 == 0 else 0, fluke='#5ad8c8')
    f.vest(scl('#1f7a7c', rough=0.22), long=0.3, w=0.99, depth=0.84, collar=False, trim='silver')
    shell_m = paint('#e8b8a8', 'bone', rough=0.3, wash=0.7)
    for s, q in (('L', 1), ('R', -1)):
        sh = f.J['shoulder' + s]
        f.fig.add(scallop(add(sh, (q * 0.012, 0.028, 0.012)), 0.046, (-0.3, q * 1.0, 0)), shell_m, 'arm' + s, detail=1.0)
        f.fig.add(kit.join([ball(add(sh, (q * (0.05 + 0.004 * i), -0.02 - 0.017 * i, 0.03)), 0.0075, sub=2) for i in range(4)], 'pearls'), pearl, 'arm' + s, detail=0.5)
    f.beads('#f2ead8', n=15, r=0.0085, drop=0.05, kind='gem', big=True)
    arm_fins(f, '#7ae8d8', 0.085)
    mer_face(f, '#e8fff0', '#7ae8d8', 0.95, crest=False, jaw=0.82, chin=0.8, brow=0.7, nose=0.7, nose_w=0.7)
    f.hair('#a8f0dc', 'long', 1.9, wind=0.7)
    f.done()


@recipe('pearlharp_enchantress')
def pearlharp_enchantress():
    f = mer('pearlharp_enchantress', 0.98, '#6ab8b4', pose='staff', tail=True, broad=0.9, base=0.42, tall=1.12, flare='#fff0c8', motion=dict(cadence=1.3))
    pearl, gold = paint('#f6eee0', 'gem', rough=0.1, edge=0.2, emit=0.12), paint('gold', 'metal', rough=0.26)
    f.body(arm=0.76, muscle=0.4, belly=0.72, neck=0.92, hands=('fist', 'open'), dress=mer_skin(f, scl('#3a96a0', rough=0.2)))
    f.coils(scl('#e8dcc8', rough=0.15), scl('#2fa8b0', rough=0.18), '#d8f0e8', turns=1.5, stripes=lambda row, a: 1 if (row + int(abs(a) * 3)) % 6 < 3 else 0, fluke='#e8c8d8')
    f.vest('#2f8a7a', 'cloth', long=0.45, w=0.9, trim='gold')
    f.mantle('#48a890', r=0.11, drop=0.1, points=13, jag=0.03, trim='gold')
    w = f.J['waist']
    for i in range(7):  # veils of kelp from the waist, thin as water
        a0 = 0.9 + i * 0.75
        fn = lambda u, v, a0=a0: (math.sin(a0 + (u - 0.5) * 0.7) * (f.sw * 0.8 + 0.1 * v), w[1] - 0.02 - (0.27 + 0.03 * math.sin(a0 * 5)) * v, math.cos(a0 + (u - 0.5) * 0.7) * (f.sw * 0.74 + 0.1 * v) + 0.008 * math.sin(u * 9))
        f.fig.ghost(sheet(fn, 6, 10, 0.004), '#3aa890', 'hips', top='#d8fff0', alpha=0.5, glow=0.12)
    sash(f, gold, 'gold', None)
    arm_fins(f, '#e8c8d8', 0.075)
    mer_face(f, '#fff6d8', '#e8c8d8', 0.9, crest=False, jaw=0.84, chin=0.85, brow=0.8, nose=0.75, nose_w=0.75)
    f.hair('#f0e4d8', 'long', 1.4)
    P, r = f.P, f.r
    coral, rnd = [], f.rnd
    for i in range(9):  # a tiara of branching coral
        a = (i / 8 - 0.5) * 2.7
        b0 = P(math.sin(a) * 1.02, 0.42, math.cos(a) * 1.02 - 0.05)
        t = P(math.sin(a) * 1.22, 1.35 - 0.55 * abs(a), math.cos(a) * 1.05)
        m = lerp(b0, t, 0.55)
        coral += [tube([b0, m, t], [r * 0.11, r * 0.085, r * 0.03], seg=6), tube([m, add(m, (rnd.choice((-1, 1)) * r * 0.24, r * 0.25, 0))], [r * 0.07, r * 0.025], seg=5)]
    f.fig.add(kit.join(coral, 'coral'), paint('#f07a6a', 'bone', wash=0.7), 'head', detail=1.2)
    f.fig.add(ring(P(0, 0.4, -0.05), r * 1.06, r * 0.08, seg=36, flat=1.6), gold, 'head', detail=0.7)
    f.fig.add(ball(P(0, 0.55, 1.06), r * 0.17, sub=2), pearl, 'head', detail=0.6)
    L = 0.98
    parts, top, _ = magic.shaft(L, 0.012, '#d8a840', 0.0, 3, f.grip_at(L))
    H = lambda x, y: add(top, (x, y, 0))
    parts.append((tube([H(0, -0.03), H(-0.055, 0.02), H(-0.07, 0.1), H(-0.03, 0.18), H(-0.05, 0.215)], [0.013, 0.0125, 0.011, 0.0095, 0.006], seg=8), gold, 0.9))
    parts.append((tube([H(0, -0.03), H(0.055, 0.01), H(0.075, 0.08), H(0.055, 0.14), H(-0.03, 0.18)], [0.013, 0.012, 0.01, 0.009, 0.009], seg=8), gold, 0.9))
    parts.append((kit.join([tube([H(x, y0), H(x, y1)], 0.0022, seg=5, samples=1) for x, y0, y1 in ((-0.035, 0.012, 0.165), (-0.012, 0.0, 0.165), (0.012, 0.0, 0.155), (0.036, 0.01, 0.145))], 'strings'), pearl, 0.6))
    parts.append((ball(H(-0.05, 0.235), 0.023, sub=3), pearl, 0.8))
    f.staff(parts)
    f.done()


@recipe('driftwood_tidecaller')
def driftwood_tidecaller():
    f = mer('driftwood_tidecaller', 0.86, '#5a96b8', pose='staff', broad=0.96, flare='#6af0ff', motion=dict(cadence=1.4))
    f.hands('fist', 'open')
    f.robe('#1c3258', tatter=0.35, under='#3a7a96', open_front=0.4, belt='#8a7a5a', cuff=0.07, hang=0.1, trim='#8a94a0', trim_kind='stone')
    shell_m = paint('#ded2bc', 'bone', rough=0.35, wash=0.8)
    for s, q in (('L', 1), ('R', -1)):
        sh = f.J['shoulder' + s]
        for i in range(2):
            f.fig.add(scallop(add(sh, (q * (0.0 + 0.026 * i), 0.034 - 0.028 * i, 0.0)), 0.062 - 0.01 * i, (-HALF + 0.75, 0, q * -1.35)), shell_m, 'arm' + s, detail=1.0)
    barn = paint('#c8c4b0', 'stone', edge=0.7)
    f.fig.add(kit.join([kit.lathe([(0, 0.004), (0.004, 0.012), (0.007, 0.012), (0.011, 0), (0, 0)], c=(math.sin(a) * R, 0.035 + 0.02 * (i % 3), math.cos(a) * R * 0.95), rot=(HALF * math.cos(a), 0, -HALF * math.sin(a)), seg=8) for i, (a, R) in enumerate((j / 26 * 6.283, 0.195 + 0.008 * (j % 2)) for j in range(26))], 'barnacles'), barn, 'hips', detail=0.6)
    mer_face(f, '#b8f8ff', '#2f6aa8', 1.15, age=0.6)
    f.beard('#a8c8c0', 0.8)
    L = 0.95
    parts, top, _ = magic.shaft(L, 0.0145, '#9a8a72', 0.04, 9, f.grip_at(L))
    wood = paint('#9a8a72', 'wood', edge=0.6)
    c = add(top, (0, 0.05, 0))
    for a, h in ((0.3, 0.1), (2.2, 0.08), (4.2, 0.115)):
        parts.append((tube([add(top, (0, -0.03, 0)), add(c, (math.cos(a) * 0.052, -0.01, math.sin(a) * 0.052)), add(c, (math.cos(a + 0.5) * 0.045, h * 0.5, math.sin(a + 0.5) * 0.045)), add(c, (math.cos(a + 0.9) * 0.02, h, math.sin(a + 0.9) * 0.02))], [0.015, 0.012, 0.009, 0.001], seg=7), wood, 0.7))
    parts.append((ball(c, 0.038, sub=3), paint('#2ae0e8', 'glow', emit=1.4, vary=0.2), 0.9))
    f.staff(parts)
    f.done()


@recipe('spinehook_impaler')
def spinehook_impaler():
    f = mer('spinehook_impaler', 0.93, '#1f5a62', broad=1.4, base=0.36, tall=1.05, flare='#ffb87a', motion=dict(attack='thrust', heavy=0.45))
    f.body(arm=1.35, leg=1.3, muscle=1.1, neck=1.3, feet='web', hands=('fist', 'claw'), dress=mer_skin(f, scl('#174448', rough=0.25)))
    f.vest('#4a3a22', long=0.32, scales=('#8a6a38', '#6a7a5a'), trim='bronze', w=1.06)
    f.belt('#3a2a1c', 'bronze', h=1.5)
    f.loincloth('#3a4a3a', 'leather', long=0.2, tatter=0.6, belt=None)
    crab = paint('#b0432c', 'bone', rough=0.3, wash=0.9, edge=0.7)
    for s, q in (('L', 1), ('R', -1)):
        sh = f.J['shoulder' + s]
        for i in range(3):
            f.fig.add(ball(add(sh, (q * (0.012 + 0.028 * i), 0.034 - 0.03 * i, 0)), 0.068 - 0.007 * i, sq=(0.9, 0.62, 1.1), rot=(0, 0, q * (-0.35 - 0.35 * i))), crab, 'arm' + s, detail=0.8)
        f.fig.add(kit.join([spike(add(sh, (q * (0.02 + 0.03 * i), 0.066 - 0.028 * i, z)), (q * (0.35 + 0.35 * i), 1 - 0.25 * i, z * 5), 0.075 - 0.01 * i, 0.014, 6) for i in range(3) for z in (-0.035, 0.035)], 'spines'), crab, 'arm' + s, detail=0.9)
    f.bracers('bronze')
    mer_face(f, '#ffc86a', '#b0432c', 1.0, jaw=1.4, brow=1.7, age=0.5, nose_w=1.3, chin=1.2)
    pole(f, hafted.fork('barbed'), 0.88, 0.015, wood='#3a3f46', kind='metal', collars=(0.3, 0.5, 0.75), fit=paint('bronze', 'metal', rough=0.36))
    f.done()


@recipe('surfcast_javelineer')
def surfcast_javelineer():
    f = mer('surfcast_javelineer', 0.8, '#6ac09a', pose='hurl', broad=0.96, tall=1.12, flare='#c8fff0', motion=dict(cadence=2.1), stance=0.055)
    f.body(arm=0.85, leg=0.9, muscle=0.85, belly=0.74, feet='web', hands=('fist', 'open'), dress=mer_skin(f, scl('#3a9a78', rough=0.25)))
    f.straps('#6a4a30', cross=True)
    c = f.J['chest']
    f.fig.add(scallop(add(c, (0, 0.012, f.sw * 0.8)), 0.052, (-0.1, 0, 0)), paint('#e8c8a8', 'bone', rough=0.3, wash=0.8), 'torso', detail=1.1)
    f.belt('#6a4a30', 'bronze')
    f.loincloth('#4a7a5a', 'leather', long=0.14, tatter=0.8, belt=None)
    f.quiver('#5a6a4a', n=5, shafts='#a8906a', long=2.6, heads='steel', trim='bronze')
    arm_fins(f, '#f0b04a')
    mer_face(f, '#fff2a0', '#f0b04a', 1.1)
    f.hold('R', ranged.javelin(), (HALF - 0.15, 0, 0))
    f.done()
