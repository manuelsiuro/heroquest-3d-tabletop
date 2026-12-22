"""json/items_06.json, second part: the hells and the lords who hold them."""

import math

from families import hafted, heads, humanoid as hu, weapons
from families.beast import Beast
from families.folk import Folk
from families.shapes import chain, crystal, cut_gem, hull, rivets, spike
from families.wings import feather
from lib import kit, surface
from lib.kit import add, ball, box, lathe, lerp, limb, mul, ring, sheet, tube
from lib.mats import paint
from recipes import recipe
from recipes.abyss_06 import floating
from recipes.coiled_04 import neck_up, pole
from recipes.crypt_05 import bones, skull_face, wisps
from recipes.elves_04 import collar as high_collar
from recipes.folk_04 import grin, spade_tail, tail, wings

HALF = math.pi / 2


def cracked(f, color, crust=None, gap=0.075, width=0.0075, emit=2.0, dense=1.0):
    """For body(dress=...): plates of crust with light in the seams between them."""
    def dress(o, tree):
        J, k = f.J, f.k
        lines = []
        for p, n in surface.spread(o, gap * k, f.rnd, lambda p, n: p[1] > 0.05 * k and min(kit.dist(p, J['handL']), kit.dist(p, J['handR'])) > 0.05 * k):
            if f.rnd.random() > dense:
                continue
            d = surface.along((f.rnd.uniform(-1, 1), f.rnd.uniform(-1, 1), f.rnd.uniform(-1, 1)), n)
            line = [p]
            for _ in range(4):
                d = kit.norm(add(d, (f.rnd.uniform(-0.6, 0.6), f.rnd.uniform(-0.6, 0.6), f.rnd.uniform(-0.6, 0.6))))
                line.append(surface.nearest(tree, add(line[-1], mul(d, 0.024 * k)))[0])
            lines.append(line)
        f.fig.add(surface.veins(o, lines, width * k, width * 0.8 * k), paint(color, 'glow', emit=emit), 'root', detail=0)
        if crust:
            out = [kit.aim(ball((0, 0, 0), f.rnd.uniform(0.018, 0.034) * k, sq=(1, 0.2, 1.2), sub=1), n, p) for p, n in surface.spread(o, 0.05 * k, f.rnd, lambda p, n: p[1] > 0.06 * k and n[2] < 0.75 and min(kit.dist(p, J['handL']), kit.dist(p, J['handR'])) > 0.06 * k)]
            for x in out:
                kit.shade_flat(x)
            f.fig.add(kit.join(out, 'crust'), crust, 'root', detail=0)
    return dress


def fiend_face(f, eyes, horn, style, thick=0.34, r=None, **o):
    """The heavy-jawed face of an arch-fiend."""
    f.head(r=r or 0.078 * f.k ** 0.7, **{**dict(age=1.1, jaw=1.3, chin=1.35, nose=0.5, nose_w=1.5, brow=2.0, cheek=1.35, ears='point', ear=0.8, mouth=0.9, eyes=eyes, eye_glow=3.0, eye_r=1.1), **o})
    f.horns(style, horn, thick, ridges=8)


def archfiend(name, size, skin, **kw):
    return Folk(name, size, 0.45, skin, **{**dict(broad=1.62, hunch=0.03, stance=0.05, tris=12000, boss=True, tall=size * 1.22, upper=0.2, fore=0.2, legs=0.95), **neck_up(size), **kw})


@recipe('slagwing_archfiend')
def slagwing_archfiend():
    f = archfiend('slagwing_archfiend', 1.1, '#3a2420', kind='stone', pose='claws', flare='#ff8a1e', skin_kw=dict(rough=0.55, edge=0.7), motion=dict(heavy=0.7, cadence=1.0, attack='claw'), armR=(-0.35, 0.72), foreR=(-1.15, 0.35), armL=(-0.2, 0.75), foreL=(-0.8, 0.4))
    f.claw = '#100c0a'
    red = paint('#7a1c14', 'stone', rough=0.5, edge=0.8)
    f.body(arm=1.6, leg=1.35, muscle=1.35, chest=1.05, neck=1.9, hands=('claw', 'claw'), feet='claw', hand=1.2, dress=cracked(f, '#ff7a14', red))
    fiend_face(f, '#ffb02a', '#1a1210', 'ram', 0.42)
    grin(f, '#e8d8b0', 0.42, 9)
    J, black = f.J, paint('#1a1210', 'bone', edge=0.7)
    for s, q in (('L', 1), ('R', -1)):
        f.fig.add(kit.join([spike(add(J['shoulder' + s], (q * (0.01 + 0.03 * i), 0.055 - 0.012 * i, 0.03 - 0.03 * i)), (q * (0.4 + 0.3 * i), 1, -0.3), 0.105 - 0.015 * i, 0.021, 6) for i in range(3)], 'spurs'), black, 'arm' + s, detail=0.6)
    f.loincloth('#2a1512', 'leather', long=0.2, tatter=0.9, belt='#1a0f0c')
    wings(f, '#6a1c14', '#2a1a18', 1.0, 'raised', tatter=0.3, scallop=0.34, thick=0.025, veins=paint('#ff7a1e', 'glow', emit=1.0))
    spade_tail(f, '#1a1210', thick=1.6)
    f.done()


@recipe('glacierhide_archfiend')
def glacierhide_archfiend():
    f = archfiend('glacierhide_archfiend', 1.1, '#8ab0cc', kind='gem', pose='claws', broad=1.45, legs=1.02, flare='#b8f4ff', skin_kw=dict(rough=0.14, edge=0.7, wash=0.85), motion=dict(heavy=0.55, cadence=1.1, attack='slam'), armR=(-0.15, 0.85), foreR=(-0.65, 0.5), armL=(-0.15, 0.85), foreL=(-0.65, 0.5))
    f.claw = '#e8f8ff'
    white, ice = paint('#dcecf4', 'gem', rough=0.12, edge=0.8, wash=0.6), paint('#b0ecff', 'gem', rough=0.05, emit=0.25)

    def carapace(o, tree):
        J, k = f.J, f.k
        out = [[], []]
        for i, (p, n) in enumerate(surface.spread(o, 0.05 * k, f.rnd, lambda p, n: p[1] > 0.07 * k and min(kit.dist(p, J['handL']), kit.dist(p, J['handR'])) > 0.06 * k)):
            r = f.rnd.uniform(0.028, 0.045) * k
            h = hull([add(p, add(mul(kit.norm((f.rnd.gauss(0, 1), f.rnd.gauss(0, 1), f.rnd.gauss(0, 1))), r), mul(n, -r * 0.55))) for _ in range(9)])
            out[i % 2].append(h)
        f.fig.add(kit.join(out[0], 'plates'), white, 'root', detail=0)
        f.fig.add(kit.join(out[1], 'plates'), f.skin, 'root', detail=0)
        back = []
        for i in range(6):
            hit = surface.cast(tree, (0, lerp(J['hip'], J['neck'], 0.2 + 0.15 * i)[1], -1), (0, 0, 1))
            if hit:
                back.append(crystal(hit[0], (0, 0.7, -1), 0.13 * k, 0.021 * k, 5))
        f.fig.add(kit.join(back, 'spine'), ice, 'torso', detail=0.8)
    f.body(arm=1.4, leg=1.2, muscle=1.2, neck=1.7, hands=('claw', 'claw'), feet='claw', hand=1.2, dress=carapace)
    f.head(r=0.08, age=1.0, jaw=1.15, chin=1.5, nose=0.6, nose_w=1.1, brow=2.0, cheek=1.5, ears=None, eyes='#5af0ff', eye_glow=3.0, eye_r=1.1)
    P, r, J = f.P, f.r, f.J
    f.fig.add(kit.join([crystal(P(x * 0.78, 0.55 + 0.25 * (1 - abs(x)), 0.45 - 0.75 * abs(x)), kit.norm((x * 0.9, 1, -0.55 - 0.4 * abs(x))), r * (2.0 - 0.3 * abs(x) + 0.35 * (i % 2)), r * 0.24, 6, twist=0.2) for i, x in enumerate((-1, -0.66, -0.33, 0, 0.33, 0.66, 1))], 'crown'), ice, 'head', detail=1.5)
    f.fig.add(kit.join([crystal(P(x, -0.8 - 0.05 * (1 - abs(x)), 0.75 - 0.4 * abs(x)), (x * 0.3, -1, 0.15), r * (1.1 - 0.7 * abs(x)), r * 0.13, 5) for x in (-0.6, -0.3, 0, 0.3, 0.6)], 'beard'), ice, 'head', detail=0.8)
    for s, q in (('L', 1), ('R', -1)):
        f.fig.add(kit.join([crystal(add(J['shoulder' + s], (q * (0.0 + 0.035 * i), 0.04, 0.04 - 0.04 * i)), (q * (0.35 + 0.35 * i), 1, -0.15 * i), 0.16 - 0.02 * i, 0.026, 6) for i in range(3)], 'crags'), ice, 'arm' + s, detail=0.9)
        f.fig.add(kit.join([crystal(lerp(J['elbow' + s], J['hand' + s], 0.1 + 0.3 * i), (q * 0.6, 0.6, -0.8), 0.1 - 0.02 * i, 0.018, 5) for i in range(3)], 'spurs'), ice, 'fore' + s, detail=0.5)
    f.loincloth('#4a6478', 'leather', long=0.2, tatter=0.7, belt='#2c3a48')
    wings(f, '#6a90b0', '#c8e4f4', 1.0, 'raised', tatter=0.12, scallop=0.4, thick=0.024, veins=paint('#e8fbff', 'gem', rough=0.1))
    f.done()


@recipe('starbone_devourer')
def starbone_devourer():
    f = Folk('starbone_devourer', 1.0, 0.36, '#c8ac74', 'bone', pose='claws', broad=1.12, legs=1.08, tall=1.32, tris=8400, flare='#b85aff', cape=(0.93, -0.1), armR=(-0.5, 0.8), foreR=(-1.5, 0.4), armL=(-0.5, 0.8), foreL=(-1.5, 0.4), motion=dict(cadence=1.5, attack='claw'), **neck_up(1.0))
    bone = paint('#c8ac74', 'bone', wash=1.0, edge=0.65)
    bones(f, bone, thick=1.15)
    skull_face(f, bone, '#a84aff', 0.082, 0.3)
    P, r, J, sw = f.P, f.r, f.J, f.sw
    f.horns('up', '#2a1c24', 0.24, ridges=6)
    jet, red, white = paint('#15131c', 'gem', rough=0.06, edge=0.8), paint('#7a1c2a', 'cloth', edge=0.6), paint('#e8dcb8', 'bone', edge=0.5)
    fan = [feather(P(math.sin(a) * 0.72, 0.55 + 0.45 * math.cos(a), -0.45), (math.sin(a), math.cos(a) * 1.1 + 0.15, -0.35), r * (2.1 if i % 2 else 1.6), r * 0.3, (0, 0.2, 1)) for i, a in enumerate([j * 0.27 - 1.62 for j in range(13)])]
    f.fig.add(kit.join(fan[::2], 'fan'), jet, 'head', detail=1.0)
    f.fig.add(kit.join(fan[1::2], 'fan'), red, 'head', detail=0.8)
    # a collar of obsidian leaves, bones and stars
    n = J['neck']
    for ringi, (R, L, m, c) in enumerate(((0.085, 0.115, jet, 21), (0.07, 0.075, white, 17), (0.055, 0.05, jet, 13))):
        f.fig.add(kit.join([feather(add(n, (math.sin(a) * R, -0.018 + 0.012 * ringi, math.cos(a) * R * 0.85)), kit.norm((math.sin(a), -0.42, math.cos(a))), L, 0.018, (math.sin(a) * 0.4, 1, math.cos(a) * 0.4)) for a in [i / c * 6.283 for i in range(c)]], 'collar'), m, 'torso', detail=0.9)
    f.fig.add(ring(add(n, (0, 0.006, 0)), 0.056, 0.011, seg=26), paint('gold', 'metal', rough=0.3), 'torso', detail=0.4)
    f.cape('#241a30', long=0.98, tatter=1.0, w=1.05, clasp=None)
    f.loincloth('#241a30', 'cloth', long=0.34, tatter=1.0, belt='#7a1c2a')
    f.fig.add(kit.join([ball((x, J['hip'][1] + 0.005 - 0.012 * math.cos(x * 18), sw * 0.66 - x * x * 2.5), 0.02, sq=(0.9, 1.1, 0.8), sub=2) for x in (-0.075, -0.025, 0.025, 0.075)], 'skulls'), white, 'hips', detail=0.6)
    for s in 'LR':  # talons
        d = kit.norm(kit.sub(J['hand' + s], J['elbow' + s]))
        f.fig.add(kit.join([tube([add(J['hand' + s], add(mul(d, 0.05), (t * 0.022, 0, 0))), add(J['hand' + s], add(mul(d, 0.09), (t * 0.03, 0.0, 0.02))), add(J['hand' + s], add(mul(d, 0.105), (t * 0.03, -0.03, 0.04)))], [0.0085, 0.0068, 0.0006], seg=6) for t in (-1.2, -0.4, 0.4, 1.2)], 'talons'), jet, 'item' + s, detail=0.6)
    wisps(f, 6, 0.17, 0.2, 0.05, '#1a1026', '#a86aff', bone='hips', alpha=0.35)
    f.done()


@recipe('furnacegate_sentinel')
def furnacegate_sentinel():
    f = Folk('furnacegate_sentinel', 1.06, 0.42, '#2a1c1c', pose='staff', broad=1.5, stance=0.04, tall=1.34, tris=8400, flare='#ff8a1e', motion=dict(heavy=0.6, cadence=1.1), **neck_up(1.06))
    f.hands('fist', 'fist', r=1.25)
    f.trousers('#1c1a1c', 'mail', w=1.15)
    iron, fire = paint('#2c2a2e', 'metal', rough=0.45, edge=0.9, vary=0.14), paint('#ff7a14', 'glow', emit=2.4)
    trim = paint('#5a4a44', 'metal', rough=0.5)
    f.plate(iron, trim, w=1.08, shoulders=0.11, spikes=4, lames=3)
    J, sw = f.J, f.sw
    ch = J['chest']
    f.fig.add(kit.join([box((x, ch[1] - 0.012 - 0.026 * i, ch[2] + sw * (1.0 - 0.02 * i) - 2.0 * x * x), (0.064 - 0.006 * i, 0.011, 0.03), bevel=0.003) for i in range(4) for x in (-0.052, 0.052)], 'grate'), fire, 'torso', detail=0.8)
    for s, q in (('L', 1), ('R', -1)):
        f.fig.add(kit.join([box(add(lerp(J['knee' + s], J['ankle' + s], 0.3 + 0.17 * i), (0, 0, f.leg_r * 1.12)), (0.03, 0.008, 0.022), bevel=0.002) for i in range(3)], 'vents'), fire, 'shin' + s, detail=0.4)
        f.fig.add(kit.join([spike(add(lerp(J['elbow' + s], J['hand' + s], 0.15 + 0.28 * i), (q * f.arm_r, 0, -f.arm_r * 0.5)), (q, 0.3, -0.6), 0.06, 0.013, 6) for i in range(3)], 'spurs'), iron, 'fore' + s, detail=0.4)
    f.loincloth('#3a1512', 'cloth', long=0.27, tatter=0.7, belt='#1c1410')
    f.r, f.hb, f.P = 0.082, 'head', hu.on_head(J, 0.082)
    P, r = f.P, f.r
    f.fig.add(ball(P(0, 0.0, 0), r * 0.98), fire, 'head', detail=0.4)
    helm = lathe([(0, 1.9), (0.3, 1.75), (0.72, 1.15), (1.0, 0.5), (1.06, -0.2), (0.95, -0.95), (1.1, -1.1)], seg=36, sq=1.08)
    kit.solidify(helm, 0.1)
    kit.transform(helm, scale=r, at=P(0, 0, -0.03))
    for i, y in enumerate((0.18, -0.12, -0.36, -0.6)):
        for q in ((-1, 1) if i == 0 else (0,)):
            kit.cut(helm, box(P(q * 0.42, y, 1.1), (r * (0.62 if q else 0.75 - 0.1 * i), r * (0.17 if i == 0 else 0.09), r * 0.9), rot=(0, 0, q * 0.25)))
    f.fig.add(helm, iron, 'head', detail=1.5)
    f.horns('bull', '#1a1416', 0.34, ridges=5)
    f.fig.add(tube([P(0, 0.3, 1.2), P(0, 1.2, 0.85), P(0, 1.95, 0.0), P(0, 1.2, -0.85)], [r * 0.08, r * 0.13, r * 0.13, r * 0.05], seg=8), trim, 'head', detail=0.6)
    L = 1.08
    parts = hafted.polearm(hafted.halberd_head, L, 0.0155, '#1c1416', kind='metal', collars=(0.25, 0.5, 0.78), fit=iron, grip_at=f.grip_at(L))
    y = L * (1 - f.grip_at(L))
    parts += [(kit.join([tube([(q * x, y + a, 0.011 * z) for x, a in ((0.02, 0.03), (0.04, 0.05), (0.058, 0.025), (0.075, 0.045))], [0.001, 0.006, 0.0055, 0.001], seg=6) for q in (1, -1) for z in (1, -1)] + [tube([(0, y + 0.06, 0.012 * z), (0.006, y + 0.13, 0.009 * z), (-0.003, y + 0.2, 0.006 * z)], [0.005, 0.005, 0.001], seg=6) for z in (1, -1)], 'heat'), fire, 0.9), (ball((0, y - 0.03, 0), 0.026, sub=3), fire, 0.4)]
    f.staff(parts)
    f.done()


@recipe('rivetgate_automaton')
def rivetgate_automaton():
    f = Folk('rivetgate_automaton', 1.0, 0.45, '#3c3e42', 'metal', pose='hang', broad=1.75, legs=0.86, tall=1.0, tris=8400, flare='#ffb060', headY=0.825, neckY=0.79, upper=0.19, fore=0.19, stance=0.055, motion=dict(attack='slam', heavy=0.75, cadence=0.95), armR=(-0.12, 0.4), foreR=(-0.45, 0.1), armL=(-0.12, 0.4), foreL=(-0.45, 0.1))
    fig, J, sw = f.fig, f.J, f.sw
    iron, dark, bolt = paint('#4a4c50', 'metal', rough=0.55, edge=0.9, vary=0.16), paint('#2a2b2e', 'metal', rough=0.5, edge=0.8), paint('#7a7c80', 'metal', rough=0.4)
    ch, hip = J['chest'], J['hip']

    def slab(c, size, bone, m=iron, b=0.016, d=1.0, studs=True, rot=(0, 0, 0)):
        fig.add(kit.transform(box((0, 0, 0), size, bevel=b, bseg=2), rot=rot, at=c), m, bone, detail=d)
        if studs:
            x, y, z = (s / 2 for s in size)
            pts = [(q * (x - 0.017), t * (y - 0.017), z) for q in (-1, 1) for t in (-1, 1)] + ([(0, t * (y - 0.017), z) for t in (-1, 1)] if x > 0.07 else [])
            pts += [(p[0], p[1], -p[2]) for p in pts]
            fig.add(kit.transform(rivets(pts, 0.0078), rot=rot, at=c), bolt, bone, detail=0.5)
    slab(add(ch, (0, 0.01, 0)), (sw * 2.0, 0.25, 0.25), 'torso', d=1.6, b=0.03)
    slab(add(ch, (0, 0.055, 0.118)), (sw * 1.45, 0.115, 0.05), 'torso', dark, 0.014)
    slab(add(ch, (0, 0.03, -0.12)), (sw * 1.35, 0.17, 0.07), 'torso', dark, 0.02)
    slab(add(J['waist'], (0, -0.025, 0)), (sw * 1.15, 0.09, 0.17), 'torso', dark, 0.02, studs=False)
    slab(add(hip, (0, -0.012, 0)), (sw * 1.5, 0.105, 0.21), 'hips', b=0.024)
    fig.add(kit.join([kit.aim(lathe([(0, 0.055), (0.034, 0.052), (0.034, -0.052), (0, -0.055)], seg=16), (1, 0, 0), add(ch, (q * sw * 0.98, 0.075, 0))) for q in (-1, 1)], 'axle'), bolt, 'torso', detail=0.5)
    fire = paint('#ffa03a', 'glow', emit=2.6)
    fig.add(kit.join([box(add(ch, (x, -0.055, 0.127)), (0.016, 0.05, 0.012), bevel=0.003) for x in (-0.06, -0.03, 0, 0.03, 0.06)], 'grille'), fire, 'torso', detail=0.4)
    for s, q in (('L', 1), ('R', -1)):
        sh, el, ha, hp, kn, an = (J[n + s] for n in ('shoulder', 'elbow', 'hand', 'hip', 'knee', 'ankle'))
        fig.add(kit.fuse([ball(add(sh, (q * 0.018, 0.012, 0)), 0.088, sq=(1, 0.95, 1.1))], 0.006, 1), iron, 'arm' + s, detail=0.9)
        fig.add(kit.join([kit.aim(ring((0, 0, 0), 0.087, 0.011, seg=26, flat=1.6), (q, 0.35, 0), add(sh, (q * 0.028, 0.014, 0)))], 'band'), bolt, 'arm' + s, detail=0.5)
        fig.add(limb(sh, el, 0.043, 0.04, seg=14), dark, 'arm' + s, detail=0.5)
        fig.add(kit.aim(lathe([(0, 0.052), (0.046, 0.05), (0.046, -0.05), (0, -0.052)], seg=18), (1, 0, 0), el), bolt, 'fore' + s, detail=0.6)
        d = kit.norm(kit.sub(ha, el))
        fig.add(kit.aim(lathe([(0, 0.11), (0.052, 0.105), (0.06, 0.05), (0.075, -0.075), (0.066, -0.095), (0, -0.095)], seg=18), mul(d, -1), lerp(el, ha, 0.55)), iron, 'fore' + s, detail=1.0)
        fig.add(kit.join([kit.aim(ring((0, 0, 0), R, 0.0095, seg=24, flat=1.7), d, lerp(el, ha, t)) for t, R in ((0.2, 0.06), (0.85, 0.075))], 'bands'), bolt, 'fore' + s, detail=0.5)
        g = add(ha, mul(d, 0.045))
        out = [box(g, (0.1, 0.075, 0.105), bevel=0.018)]
        for i in range(3):  # fingers like jaws of a press
            z = (i - 1) * 0.036
            out += [box(add(g, (q * 0.034, -0.052, z)), (0.03, 0.05, 0.03), bevel=0.007), box(add(g, (q * 0.018, -0.092, z)), (0.028, 0.045, 0.028), rot=(0, 0, -q * 0.45), bevel=0.007)]
        out.append(box(add(g, (-q * 0.045, -0.055, 0.02)), (0.03, 0.07, 0.034), rot=(0, 0, q * 0.35), bevel=0.007))
        fig.add(kit.join(out, 'gauntlet'), iron, 'item' + s, detail=1.4)
        fig.add(limb(hp, kn, 0.052, 0.05, seg=16), dark, 'leg' + s, detail=0.5)
        slab(add(lerp(hp, kn, 0.45), (q * 0.012, 0, 0.012)), (0.115, 0.12, 0.12), 'leg' + s, b=0.018)
        fig.add(kit.aim(lathe([(0, 0.058), (0.05, 0.055), (0.05, -0.055), (0, -0.058)], seg=18), (1, 0, 0), kn), bolt, 'shin' + s, detail=0.6)
        slab(add(lerp(kn, an, 0.58), (0, 0, 0.005)), (0.13, 0.145, 0.14), 'shin' + s, b=0.02)
        slab((an[0], 0.03, an[2] + 0.03), (0.145, 0.058, 0.2), 'shin' + s, dark, 0.014, studs=False)
    P, r = hu.on_head(J, 0.075), 0.075
    fig.add(lathe([(0, 0.05), (0.052, 0.05), (0.06, 0.0), (0.085, -0.03), (0.09, -0.07), (0, -0.07)], c=(0, J['head'][1] - 0.075, J['head'][2]), seg=24), dark, 'torso', detail=0.5)
    helm = lathe([(0, 1.12), (0.75, 1.06), (0.98, 0.85), (1.0, -0.55), (1.12, -0.75), (0, -0.75)], seg=28)
    kit.transform(helm, scale=r, at=P(0, 0.05, 0))
    kit.cut(helm, box(P(0, 0.22, 1.0), (r * 1.55, r * 0.2, r * 0.9)))
    fig.add(helm, iron, 'head', detail=1.3)
    fig.add(box(P(0, 0.22, 0.42), (r * 1.4, r * 0.24, r * 0.3), bevel=0.002), fire, 'head', detail=0.5)
    fig.add(kit.join([ring(P(0, 0.88, 0), r * 1.0, r * 0.08, seg=28, flat=1.6), box(P(0, -0.25, 1.0), (r * 0.16, r * 0.8, r * 0.14), bevel=0.003)], 'bands'), bolt, 'head', detail=0.6)
    fig.add(rivets([P(math.sin(a) * 1.02, -0.4, math.cos(a) * 1.02) for a in [i / 12 * 6.283 for i in range(12)]], 0.006), bolt, 'head', detail=0.4)
    f.done()


@recipe('kindling_hellion')
def kindling_hellion():
    f = Folk('kindling_hellion', 0.78, 0.33, '#d8481a', pose='claws', broad=1.0, hunch=0.075, crouch=0.05, stance=0.045, headY=0.68, neckY=0.655, tall=0.92, flare='#ffb02a', skin_kw=dict(rough=0.3), motion=dict(cadence=2.6, attack='claw', twitch=0.3))
    f.claw = '#15100e'
    soot, fire, yellow = paint('#1c1412', 'bone', edge=0.7), paint('#ff7a14', 'glow', emit=1.8), paint('#ffd84a', 'glow', emit=2.4)
    f.body(arm=0.8, leg=0.88, belly=0.66, muscle=1.2, hands=('claw', 'claw'), feet='claw', dress=cracked(f, '#ffc02a', gap=0.1, width=0.0055, emit=1.8, dense=0.8))
    f.head(age=0.8, jaw=1.05, chin=1.3, nose=0.8, brow=1.9, cheek=1.4, ears='point', ear=1.3, eyes='#ffe02a', eye_glow=3.4, eye_r=1.0)
    grin(f, '#f0e0b0', 0.4, 7)
    f.horns('swept', '#1c1412', 0.26, ridges=7)
    P, r, J, k = f.P, f.r, f.J, f.k
    f.fig.add(kit.join([spike(P(0, 0.98 - 0.12 * i, 0.35 - 0.42 * i), (0, 1, -0.7), r * (0.75 - 0.08 * i), r * 0.15, 5) for i in range(4)], 'ridge'), soot, 'head', detail=0.5)

    def lick(a, d, L, w=0.018):
        s = kit.norm(kit.F(kit.V(d).cross(kit.V((0.2, 0.1, 1)))))
        return tube([a, add(a, add(mul(d, L * 0.35), mul(s, L * 0.1))), add(a, add(mul(d, L * 0.7), mul(s, -L * 0.08))), add(a, add(mul(d, L), mul(s, L * 0.14)))], [w * 0.6, w, w * 0.6, 0.0006], seg=7, samples=3)
    for s, q in (('L', 1), ('R', -1)):
        a, b = J['elbow' + s], J['hand' + s]
        for m, off, L in ((fire, 0.0, 0.12), (yellow, 0.1, 0.075)):
            f.fig.add(kit.join([lick(add(lerp(a, b, off + 0.22 * i), (q * 0.012, 0.012, -0.012)), kit.norm((q * 0.45, 1, -0.75)), L * (1 - 0.13 * i)) for i in range(4)], 'flames'), m, 'fore' + s, detail=0.7)
    for m, L, off in ((fire, 0.17, 0), (yellow, 0.11, 0.02)):
        f.fig.add(kit.join([lick(add(lerp(J['hip'], J['neck'], 0.25 + 0.17 * i), (0.022 * (-1) ** i + off, 0, -f.sw * 0.72)), kit.norm((0.2 * (-1) ** i, 1, -0.9)), L * (0.75 + 0.1 * i), 0.024) for i in range(5)], 'backfire'), m, 'torso', detail=0.9)
    t = tail(f, [(0, 0.0, -0.05), (0.01, -0.11, -0.15), (0.06, -0.2, -0.22), (0.15, -0.16, -0.25), (0.18, -0.05, -0.23)], [0.028, 0.02, 0.015, 0.012, 0.009])
    f.fig.add(kit.join([lick(t[-1], kit.norm((x, 1, -0.1)), 0.13 - 0.05 * abs(x), 0.02) for x in (-0.5, 0, 0.5)], 'tailfire'), fire, 'tail3', detail=0.5)
    f.loincloth('#241412', 'leather', long=0.13, tatter=1.0, belt='#1a0f0c')
    f.done()


@recipe('rustchain_tormentor')
def rustchain_tormentor():
    f = Folk('rustchain_tormentor', 1.04, 0.35, '#1c1a22', pose='claws', broad=1.02, legs=1.08, hunch=0.05, tall=1.26, flare='#ffe87a', upper=0.2, fore=0.215, skin_kw=dict(rough=0.2, edge=0.65), motion=dict(cadence=1.4, attack='claw'), armR=(-0.2, 0.5), foreR=(-0.9, 0.2), armL=(-0.2, 0.5), foreL=(-0.9, 0.2), **neck_up(1.04))
    f.claw = '#0c0a0e'
    f.body(arm=0.82, leg=0.85, belly=0.56, muscle=1.35, neck=1.1, hands=('claw', 'claw'), feet='claw', hand=1.7)
    f.head(age=1.4, jaw=0.85, chin=1.4, nose=0.9, nose_w=0.9, brow=1.7, cheek=1.7, ears='point', ear=0.7, eyes='#fff08a', eye_glow=2.6, skull=(0.88, 1.08, 0.98))
    f.horns([(0.42, 0.72, 0.15), (0.7, 1.3, -0.15), (0.75, 1.9, -0.9), (0.55, 2.0, -1.9), (0.5, 1.6, -2.6)], '#0e0c10', 0.25, ridges=9)
    grin(f, '#c8bc98', 0.36, 7)
    J, sw, k = f.J, f.sw, f.k
    rust, iron = paint('#8a4a24', 'metal', rough=0.65, edge=0.7, vary=0.25), paint('#3a3638', 'metal', rough=0.5, edge=0.8)
    w = J['waist']
    straps = []
    for q in (-1, 1):
        straps.append(tube([(q * sw * 0.62, J['shoulderL'][1] + 0.03, 0.0), (q * sw * 0.5, J['chest'][1] + 0.03, J['chest'][2] + sw * 0.8), (0, w[1] + 0.05, w[2] + sw * 0.76), (-q * sw * 0.55, w[1] - 0.02, w[2] + sw * 0.5)], 0.0125, seg=8, sq=0.6))
    f.fig.add(kit.join(straps, 'harness'), iron, 'torso', detail=0.8)
    f.fig.add(kit.join([spike(lerp((q * sw * 0.5, J['chest'][1] + 0.03, J['chest'][2] + sw * 0.84), (0, w[1] + 0.05, w[2] + sw * 0.8), t), (q * 0.3, 0.2, 1), 0.045, 0.0085, 5) for q in (-1, 1) for t in (0.0, 0.33, 0.66, 1.0)], 'barbs'), iron, 'torso', detail=0.7)
    loop = lambda y, R, z, sag: [(math.sin(a) * R, y - sag * (0.5 + 0.5 * math.cos(a)), z + math.cos(a) * R * 0.88) for a in [i / 26 * 6.283 for i in range(27)]]
    f.fig.add(kit.join([chain(loop(J['chest'][1] + 0.05, sw * 1.06, J['chest'][2], 0.09), 0.036, 0.025, 0.0052), chain(loop(w[1] + 0.01, sw * 0.86, w[2], 0.05), 0.036, 0.025, 0.0052)], 'chains'), rust, 'torso', detail=1.6)
    for s, q in (('L', 1), ('R', -1)):
        a, b = J['elbow' + s], J['hand' + s]
        d = kit.norm(kit.sub(b, a))
        c = lerp(a, b, 0.75)
        f.fig.add(kit.aim(ring((0, 0, 0), f.arm_r * 0.92, 0.0105, seg=20, flat=2.4), d, c), iron, 'fore' + s, detail=0.5)
        f.fig.add(chain([add(c, (q * 0.01, -0.03 - 0.033 * i, 0.008 * math.sin(i))) for i in range(7)], 0.034, 0.024, 0.005), rust, 'fore' + s, detail=0.8)
        f.fig.add(kit.join([kit.aim(spike((math.cos(t) * f.arm_r * 0.95, 0, math.sin(t) * f.arm_r * 0.95), (math.cos(t), 0, math.sin(t)), 0.03, 0.007, 5), d, c) for t in [i / 6 * 6.283 for i in range(6)]], 'barbs'), iron, 'fore' + s, detail=0.4)
    f.belt('#2a1c18', 'iron', h=1.3, skull=True)
    f.loincloth('#241a1c', 'leather', long=0.3, tatter=1.0, belt=None)
    f.done()


@recipe('hornvisor_hellknight')
def hornvisor_hellknight():
    f = Folk('hornvisor_hellknight', 0.96, 0.39, '#2a2020', pose='guard', broad=1.34, stance=0.03, tall=1.18, tris=8400, flare='#ff6a1e', cape=(0.88, -0.12), motion=dict(heavy=0.5, attack='great'), **neck_up(0.96))
    f.hands('fist', 'fist', r=1.15)
    f.trousers('#1c1a1c', 'mail', w=1.1)
    m, trim, fire = paint('#33302f', 'metal', rough=0.42, edge=0.9, vary=0.12), paint('#8a5a2c', 'metal', rough=0.42, edge=0.8), paint('#ff6a14', 'glow', emit=2.4)
    f.plate(m, trim, w=1.08, shoulders=0.1, spikes=4, lames=3)
    J, sw = f.J, f.sw
    for s in 'LR':
        f.fig.add(spike(add(J['knee' + s], (0, 0.01, f.leg_r)), (0, 0.4, 1), 0.06, 0.015, 6), trim, 'shin' + s, detail=0.4)
    f.cape('#8a1416', long=0.98, tatter=1.0, w=1.15, clasp='bronze')
    f.loincloth('#5a1012', 'cloth', long=0.26, tatter=0.9, belt='#1c1410')
    f.r, f.hb = 0.078, 'head'
    hu.visor_helm(f.fig, J, f.r, m, trim, open_face=False, slit=0.13)
    P = f.P = hu.on_head(J, f.r)
    r = f.r
    f.fig.add(kit.join([ball(P(q * 0.42, 0.1, 0.95), r * 0.13, sq=(1.6, 0.6, 0.5), sub=2) for q in (-1, 1)], 'eyes'), fire, 'head', detail=0.5)
    f.fig.add(kit.join([box(P(x, -0.42, 1.18 - 0.25 * abs(x)), (r * 0.06, r * 0.42, r * 0.06), bevel=0.001) for x in (-0.4, -0.2, 0, 0.2, 0.4)], 'breaths'), paint('#0c0808', 'paint'), 'head', detail=0.3)
    f.horns([(0.85, 0.5, 0.1), (1.45, 0.75, 0.05), (1.75, 1.35, 0.25), (1.55, 2.1, 0.55)], '#1c1614', 0.33, ridges=5)
    sw_ = weapons.sword(0.74, 0.07, thick=0.018, guard='flared', guard_w=0.2, pommel='wheel', grip=0.15, metal=paint('#2c2628', 'metal', rough=0.35), fit=trim)
    runes = []
    for i in range(6):
        y = 0.17 + 0.09 * i
        for z in (-1, 1):
            zz = z * 0.0115
            runes += [tube([(-0.012, y, zz), (0.0, y + 0.03, zz), (0.012, y + 0.002, zz)], 0.0032, seg=5, samples=1), tube([(0, y - 0.01, zz), (0, y + 0.045, zz)], 0.003, seg=5, samples=1)]
    lick = [tube([(q * 0.026, 0.16 + 0.095 * i, 0), (q * 0.04, 0.195 + 0.095 * i, 0.002), (q * 0.036, 0.225 + 0.095 * i, 0), (q * 0.054, 0.265 + 0.095 * i, 0)], [0.006, 0.0125, 0.008, 0.0006], seg=7) for q in (-1, 1) for i in range(5)]
    f.hold('R', list(sw_) + [(kit.join(runes, 'runes'), paint('#ffd05a', 'glow', emit=2.6), 0.8), (kit.join(lick, 'fire'), fire, 1.0)], (0.4, 0, 0))
    f.done()


@recipe('cinderflank_hound')
def cinderflank_hound():
    b = Beast('cinderflank_hound', '#1c1a1b', k=1.2, height=0.66, base=0.43, kind='stone', chest=0.12, loin=0.072, rump=0.088, deep=1.15, wide=0.92, hip=(0.33, -0.18), withers=(0.365, 0.1), hump=0.02, x=0.082, leg=0.058, shin=0.037, ankle=0.029, foot=0.034, claw='#4a3a34', flare='#ff8a1e', hide_kw=dict(rough=0.65, edge=0.7), motion=dict(cadence=2.4))
    fire, soot = paint('#ff6a14', 'glow', emit=2.2), paint('#2c2826', 'bone', edge=0.8)

    def cracks(o, tree):
        lines = []
        for p, n in surface.spread(o, 0.062, b.rnd, lambda p, n: p[2] > -0.1 * b.k and p[1] > 0.2 * b.k):
            d, line = surface.along((b.rnd.uniform(-1, 1), b.rnd.uniform(-1, 1), b.rnd.uniform(-0.4, 0.4)), n), [p]
            for _ in range(6):
                d = kit.norm(add(d, (b.rnd.uniform(-0.6, 0.6), b.rnd.uniform(-0.6, 0.6), b.rnd.uniform(-0.6, 0.6))))
                line.append(surface.nearest(tree, add(line[-1], mul(d, 0.021)))[0])
            lines.append(line)
        b.fig.add(surface.veins(o, lines, 0.0052, 0.005), fire, 'root', detail=0)
    b.body(neck=((0.43, 0.19, 0.085), (0.48, 0.245, 0.068)), tail=((0.345, -0.255, 0.026), (0.36, -0.35, 0.02), (0.43, -0.42, 0.015), (0.52, -0.43, 0.004)), dress=[cracks, b.crest(soot, 0.16, -0.24, 12, long=0.075, r=0.0165, back=0.8), b.crest(soot, 0.1, -0.16, 7, long=0.045, r=0.012, back=0.8, rows=(-0.035, 0.035))])
    b.head(0.068, 0.08, long=1.4, wide=0.68, tip=0.5, deep=0.9, drop=0.1, ear='point', ear_size=1.0, inner='#5a1a0c', eye='#ffa01e', glow=3.0, eye_r=0.19, gape=0.6, fang=0.7, teeth=6, brow=1.6, cheek=1.3, mouth='#ff5a14', tongue='#ff8a2a', nose='#0c0a0a')
    P, r = b.P, b.r
    b.fig.add(kit.join([tube([P(q * 0.7, 0.2 - 0.25 * i, 0.3), P(q * 0.85, 0.15 - 0.25 * i, 0.02), P(q * 0.8, 0.25 - 0.3 * i, -0.3)], [0.001, r * 0.06, 0.001], seg=6) for q in (-1, 1) for i in range(2)], 'glow'), fire, 'head', detail=0.4)
    b.done()


@recipe('serrated_hellrat')
def serrated_hellrat():
    b = Beast('serrated_hellrat', '#8a2a20', k=1.05, height=0.52, base=0.42, kind='skin', claw='#15100e', hip=(0.25, -0.15), withers=(0.215, 0.1), chest=0.085, loin=0.1, rump=0.106, wide=0.95, x=0.07, leg=0.045, shin=0.028, ankle=0.02, feet='claw', foot=0.025, toe=1.2, flare='#ff7a1e', hide_kw=dict(rough=0.38, wash=0.95, vary=0.2), motion=dict(twitch=0.6, cadence=2.7))
    black, jet = paint('#1a1412', 'fur', edge=0.7), paint('#15121a', 'gem', rough=0.08, edge=0.8)
    char = paint('#4a1c18', 'skin', rough=0.45)

    def burns(o, tree):
        b.fig.add(kit.join([kit.aim(ball((0, 0, 0), b.rnd.uniform(0.01, 0.026), sq=(1, 0.07, 1.8), sub=2), n, p) for p, n in surface.spread(o, 0.032, b.rnd, lambda p, n: n[1] > -0.2)], 'burns'), char, 'root', detail=0)
    b.body(neck=((0.24, 0.18, 0.072), (0.245, 0.24, 0.058)), tail=((0.21, -0.24, 0.028), (0.11, -0.33, 0.02), (0.06, -0.38, 0.016), (0.08, -0.3, 0.013), (0.16, -0.25, 0.01), (0.27, -0.24, 0.003)), tail_x=(0, 0.02, 0.1, 0.21, 0.27, 0.27), dress=[burns, b.locks([black], lambda p, n: (p[1] > 0.17 * b.k and p[2] > 0.07 * b.k) or abs(p[0]) > 0.075 * b.k and p[1] > 0.2 * b.k, long=0.05, gap=0.034, lean=0.5, r=0.008), b.warts(None, 0.006, 0.028)])
    b.fig.add(b.tail_run(lambda p, d, r, t: kit.join([spike(add(p, mul(e, r * 0.7)), add(e, mul(d, 0.8)), 0.042 * (1.15 - 0.55 * t), 0.0085, 4) for e in ((0, 1, 0), kit.norm((d[2], 0.25, -d[0])), kit.norm((-d[2], 0.25, d[0])))], 'thorn'), 15, 0.12, 0.97), jet, weights=b.near, detail=1.1)
    b.head(0.063, 0.15, (0, 0.005, 0.03), long=1.65, wide=0.6, tip=0.28, deep=0.92, drop=0.2, ear='round', ear_size=1.15, ear_at=(0.55, 0.5, -0.2), inner='#5a1a14', eye='#ff8a1a', glow=3.0, eye_r=0.19, nose='#1a0c0a', whiskers='#0c0a0a', teeth=3, fang=0.75, gape=0.45, brow=1.5, horn='nub', horn_mat='#15121a', thick=0.3)
    b.done()


@recipe('fossilwing_dragon')
def fossilwing_dragon():
    bone = paint('#cdb887', 'bone', wash=1.0, edge=0.65, vary=0.14)
    b = Beast('fossilwing_dragon', bone, k=1.42, height=1.08, base=0.45, tris=12000, boss=True, claw='#4a3c28', hip=(0.32, -0.16), withers=(0.345, 0.08), chest=0.034, loin=0.028, rump=0.046, x=0.085, sprawl=0.02, leg=0.03, shin=0.021, ankle=0.018, feet='claw', foot=0.03, toe=1.1, flare='#a8ffd0', motion=dict(cadence=1.2, stride=0.32, heavy=0.5))
    k, fig, S = b.k, b.fig, b.S
    b.body(neck=((0.385, 0.155, 0.03), (0.47, 0.215, 0.026), (0.54, 0.215, 0.024)), tail=((0.31, -0.24, 0.028), (0.2, -0.33, 0.023), (0.09, -0.33, 0.019), (0.055, -0.2, 0.014), (0.05, -0.05, 0.009), (0.07, 0.07, 0.003)), tail_x=(0, 0.04, 0.15, 0.26, 0.3, 0.27))
    spine = []
    for i in range(9):  # vertebrae with their long spines
        z = 0.13 - 0.04 * i
        y = 0.35 - 0.025 * (i / 8) + 0.012 * math.sin(i / 8 * math.pi)
        spine += [ball(S(0, y, z), 0.032 * k, sq=(1.1, 0.9, 0.55), sub=2), spike(S(0, y + 0.02, z), (0, 1, -0.45), (0.05 + 0.04 * math.sin((i + 1) / 10 * math.pi)) * k, 0.011 * k, 5)]
    fig.add(kit.join(spine, 'spine'), bone, weights=b.near, detail=1.8)
    fig.add(b.tail_run(lambda p, d, r, t: kit.join([kit.aim(ball((0, 0, 0), max(0.008, r * 1.45), sq=(1.1, 0.5, 1), sub=2), d, p), spike(add(p, (0, r, 0)), add((0, 1, 0), mul(d, 0.6)), 0.045 * k * (1.1 - 0.7 * t), 0.009 * k, 5)], 'v'), 15, 0.03, 0.96), bone, weights=b.near, detail=1.4)
    neck = [S(0, 0.385, 0.155), S(0, 0.43, 0.19), S(0, 0.475, 0.212), S(0, 0.51, 0.216), S(0, 0.54, 0.213)]
    fig.add(kit.join([ball(p, 0.034 * k, sq=(1.1, 0.6, 1), sub=2) for p in neck] + [spike(add(p, S(0, 0, -0.02)), (0, 0.5, -1), 0.055 * k, 0.01 * k, 5) for p in neck], 'neckbones'), bone, weights=b.near, detail=0.9)
    ribs = []
    for i in range(7):
        z = 0.125 - 0.036 * i
        w = 0.105 - 0.004 * abs(i - 2) ** 1.6
        low = 0.17 + 0.012 * max(0, i - 3)
        for q in (-1, 1):
            ribs.append(tube([S(q * 0.01, 0.35 - 0.003 * i, z), S(q * w * 0.8, 0.345 - 0.003 * i, z - 0.012), S(q * w, 0.27, z - 0.005), S(q * w * 0.72, low + 0.015, z + 0.012), S(q * 0.02, low - (0.0 if i < 5 else -0.03), z + 0.02)], [0.0125 * k, 0.013 * k, 0.012 * k, 0.0105 * k, (0.008 if i < 5 else 0.001) * k], seg=8, samples=4))
    ribs.append(tube([S(0, 0.165, 0.15), S(0, 0.158, 0.08), S(0, 0.17, -0.02)], [0.016 * k, 0.02 * k, 0.008 * k], seg=8, sq=0.6))
    fig.add(kit.join(ribs, 'ribs'), bone, 'torso', detail=2.6)
    r0 = 0.058
    b.head(r0, 0.12, long=1.85, wide=0.62, tip=0.4, deep=0.72, drop=0.12, ear=None, skull=(0.92, 0.72, 1.15), eye='#6affc0', glow=3.0, eye_r=0.2, nose=None, teeth=9, fang=0.36, gape=0.5, brow=1.5, cheek=0.7, tongue=None, mouth='#1a120a', tooth='#efe4c4', horn=[(0.5, 0.55, -0.1), (0.75, 0.95, -0.8), (0.95, 0.95, -1.7), (0.85, 1.45, -2.4)], horn_mat='#8a7650', thick=0.3, ridges=8)
    P, r = b.P, b.r
    dark = paint('#140e08', 'paint')
    fig.add(kit.join([ball(P(q * 0.6, 0.28, 0.68), r * 0.27, sq=(0.9, 0.85, 0.9), sub=3) for q in (-1, 1)] + [ball(P(q * 0.17, 0.12, 2.12), r * 0.14, sq=(0.7, 0.8, 1.5), sub=2) for q in (-1, 1)], 'sockets'), dark, 'head', detail=0.5)
    fig.add(kit.join([ball(P(q * 0.7, 0.28, 0.85), r * 0.15, sub=2) for q in (-1, 1)], 'embers'), paint('#6affc0', 'glow', emit=3.2), 'head', detail=0.4)
    from families import wings as wg
    skin = paint('#6a5238', 'leather', wash=1.0, edge=0.5)
    for s, q in (('L', 1), ('R', -1)):
        root, kk = S(q * 0.05, 0.36, 0.02), 1.3
        A, el, wr = wg.bones(fig, s, root, wg.SHAPES['raised'], kk, 'torso')
        shape = wg.SHAPES['raised']
        fig.add(kit.fuse([limb(root, el, 0.02, 0.0145), ball(root, 0.028), limb(el, wr, 0.0145, 0.0125), ball(el, 0.0235), ball(wr, 0.021)], 0.004, 1), bone, 'wing' + s, detail=1.0)
        fig.add(spike(wr, (0, 1, 0.4), 0.075, 0.012, 6), bone, 'wing' + s, detail=0.3)
        tips = [A(t) for t in shape[2]]
        for i, e in enumerate(tips):
            m = add(lerp(wr, e, 0.5), (q * 0.03, 0.03 - 0.01 * i, 0))
            fig.add(kit.join([tube([wr, m, e], [0.0125, 0.0095, 0.0012], seg=7), ball(m, 0.0145, sub=2)], 'finger'), bone, 'tip' + s, detail=0.7)
        for i, (a, c) in enumerate(zip([wr] * 3, zip(tips, tips[1:]))):  # what is left of the skin
            for t0, t1, long in ((0.12, 0.42, 0.13), (0.5, 0.68, 0.09), (0.76, 0.9, 0.06)):
                p0, p1 = lerp(a, c[0], t0), lerp(a, c[0], t1)
                fig.add(sheet(lambda u, v, p0=p0, p1=p1, long=long, i=i: add(lerp(p0, p1, u), (-q * 0.03 * v, -long * v * (0.5 + 0.5 * abs(math.sin(u * 7 + i * 2 + t0 * 9))) * (0.3 + math.sin(u * math.pi)), -0.012 * v)), 6, 6, 0.004), skin, 'tip' + s, detail=0.4)
    b.done()


# ---------------------------------------------------------------- the lords


@recipe('ironspire_archduke')
def ironspire_archduke():
    f = Folk('ironspire_archduke', 1.12, 0.43, '#b8aca4', pose='staff', broad=1.4, legs=1.04, tall=1.42, tris=12000, boss=True, flare='#ff9a4a', cape=(1.03, -0.13), motion=dict(heavy=0.55, cadence=1.0), **neck_up(1.12))
    f.hands('fist', 'fist', r=1.2)
    f.trousers('#1c1c20', 'mail', w=1.1)
    grey, black = paint('#9a9ea8', 'metal', rough=0.42, edge=0.8, vary=0.1), paint('#26272c', 'metal', rough=0.36, edge=0.9)
    f.plate(grey, black, w=1.06, shoulders=0.105, spikes=0, lames=4)
    J, sw = f.J, f.sw
    ch = J['chest']
    for s, q in (('L', 1), ('R', -1)):  # towers on his shoulders
        sh = add(J['shoulder' + s], (q * 0.03, 0.085, 0))
        f.fig.add(kit.join([lathe([(0, 0.16 - 0.035 * abs(i)), (0.011, 0.1 - 0.03 * abs(i)), (0.017, 0.0), (0, 0)], c=add(sh, (q * 0.012 * abs(i), -0.01 * abs(i), i * 0.045)), seg=6) for i in (-1, 0, 1)], 'spires'), black, 'arm' + s, detail=0.8)
    arch = []
    for x, h in ((-0.052, 0.075), (0, 0.105), (0.052, 0.075)):  # window tracery on the breastplate
        z = lambda xx: ch[2] + sw * 1.02 - 2.0 * xx * xx
        y = ch[1] - 0.05
        arch.append(tube([(x - 0.02, y, z(x - 0.02)), (x - 0.02, y + h * 0.6, z(x - 0.02)), (x, y + h, z(x)), (x + 0.02, y + h * 0.6, z(x + 0.02)), (x + 0.02, y, z(x + 0.02))], 0.0062, seg=6, samples=2))
    f.fig.add(kit.join(arch, 'tracery'), black, 'torso', detail=0.7)
    f.cape('#1e1e24', long=0.99, trim='iron', w=1.15, clasp='iron')
    f.loincloth('#23232a', 'cloth', long=0.36, tatter=0.0, belt='#15151a')
    f.belt('#15151a', 'steel', h=1.4, gem='#ff8a3a')
    f.head(r=0.08, age=1.1, jaw=1.05, chin=1.35, nose=1.1, nose_w=0.85, brow=1.5, cheek=1.4, ears='point', ear=0.8, eyes='#ff9a4a', eye_glow=2.4)
    P, r = f.P, f.r
    f.hair('#1c1a1e', 'long', 0.75)
    f.fig.add(ring(P(0, 0.5, -0.06), r * 1.1, r * 0.13, sq=1.04, seg=36, flat=1.9), black, 'head', detail=0.8)
    crown = []
    for i in range(11):
        a = i / 11 * 6.283
        H = (1.55 if i % 2 == 0 else 0.85) * (1.15 if math.cos(a) > 0.5 else 0.9)
        crown.append(lathe([(0, H * r), (0.05 * r, H * r * 0.6), (0.14 * r, 0), (0, 0)], c=P(math.sin(a) * 1.05, 0.55, math.cos(a) * 1.07 - 0.06), seg=6))
    f.fig.add(kit.join(crown, 'spires'), black, 'head', detail=1.4)
    f.horns([(0.8, 0.45, 0.2), (1.35, 0.35, 0.3), (1.6, -0.1, 0.65), (1.35, -0.4, 1.05)], '#4a4446', 0.28, ridges=6)
    L = 1.12
    hot = paint('#ff8a3a', 'glow', emit=2.4)
    parts = hafted.polearm(lambda y, fit: [], L, 0.0165, '#26272c', kind='metal', fit=grey, collars=(0.15, 0.35, 0.55, 0.75, 0.93), grip_at=f.grip_at(L))
    y = L * (1 - f.grip_at(L))
    parts += [(ball((0, y + 0.055, 0), 0.036, sub=4), hot, 0.8), (kit.join([tube([(math.sin(a) * 0.015, y - 0.02, math.cos(a) * 0.015), (math.sin(a) * 0.06, y + 0.03, math.cos(a) * 0.06), (math.sin(a) * 0.056, y + 0.09, math.cos(a) * 0.056), (math.sin(a) * 0.02, y + 0.14, math.cos(a) * 0.02), (0, y + 0.23, 0)], [0.012, 0.011, 0.01, 0.0085, 0.001], seg=7) for a in [i / 6 * 6.283 for i in range(6)]], 'cage'), black, 1.4), (kit.join([spike((math.sin(a) * 0.058, y + 0.055, math.cos(a) * 0.058), (math.sin(a), 0.25, math.cos(a)), 0.05, 0.01, 5) for a in [i / 6 * 6.283 for i in range(6)]], 'thorns'), grey, 0.6)]
    f.staff(parts)
    f.done()


@recipe('crimsonrobe_hellmonarch')
def crimsonrobe_hellmonarch():
    f = Folk('crimsonrobe_hellmonarch', 1.12, 0.44, '#a83a28', pose='staff', broad=1.3, tall=1.45, tris=12000, boss=True, flare='#ffb02a', cape=(1.03, -0.13), motion=dict(heavy=0.4, cadence=1.0), **neck_up(1.12))
    f.claw = '#15100e'
    gold, fire = paint('gold', 'metal', rough=0.26), paint('#ff8a1e', 'glow', emit=2.2)
    f.hands('fist', 'claw', r=1.15, neck=1.3)
    f.robe('#a0161a', trim='gold', under='#2a0f12', open_front=0.5, cuff=0.095, hang=0.17, folds=10, flare=1.05, belt='#2a0f12', tabard='#4a0c14', tab_trim='gold', flames=True)
    f.mantle('#a0161a', r=0.15, drop=0.08, points=9, jag=0.03, trim='gold')
    f.mantle('#2a0f12', r=0.115, drop=0.045, points=11, jag=0.02, trim='gold', y=0.012)
    high_collar(f, '#7a0f16', high=0.14, wide=0.1, span=3.9, trim='gold', points=3)
    f.head(r=0.082, age=0.9, jaw=1.1, chin=1.35, nose=1.0, nose_w=0.95, brow=1.7, cheek=1.35, ears='point', ear=1.1, eyes='#ffc83a', eye_glow=3.0)
    f.hair('#15100e', 'long', 0.8)
    P, r = f.P, f.r
    f.fig.add(kit.fuse([tube([P(0, -0.8, 0.8), P(0, -1.3, 0.95), P(0, -1.75, 0.8)], [r * 0.2, r * 0.17, r * 0.01], seg=8)] + [tube([P(q * 0.1, -0.38, 1.02), P(q * 0.4, -0.5, 0.95), P(q * 0.55, -0.85, 0.8)], [r * 0.06, r * 0.08, r * 0.01], seg=6) for q in (-1, 1)], 0.004, 1), paint('#15100e', 'fur', grain=0.7), 'head', detail=0.7)
    f.horns([(0.55, 0.65, 0.05), (1.15, 1.1, -0.2), (1.75, 1.45, -0.75), (2.1, 2.2, -0.7), (1.85, 2.9, -0.25)], '#2a1c18', 0.42, ridges=10)
    for q in (-1, 1):
        f.fig.add(kit.join([kit.aim(ring((0, 0, 0), r * (0.4 - 0.06 * i), r * 0.055, seg=16, flat=1.6), d, P(q * x, y, z)) for i, (x, y, z, d) in enumerate(((0.85, 0.88, -0.07, (q, 0.7, -0.3)), (1.45, 1.27, -0.48, (q, 0.6, -0.7))))], 'hornrings'), gold, 'head', detail=0.4)
    f.circlet('gold', points=9, rise=0.5, gem='#ff5a1e')
    f.fig.add(cut_gem(add(f.J['chest'], (0, 0.03, f.sw * 1.0)), 0.026, rot=(HALF, 0, 0)), fire, 'torso', detail=0.4)
    wings(f, '#2a1518', '#1a1214', 1.12, 'folded', scallop=0.26, thick=0.026)
    L = 1.1
    parts = hafted.polearm(lambda y, fit: [], L, 0.0155, '#15121a', kind='gem', fit=gold, collars=(0.2, 0.55, 0.9), grip_at=f.grip_at(L))
    y = L * (1 - f.grip_at(L))
    jet = paint('#15121a', 'gem', rough=0.06, edge=0.8)
    parts.append((kit.join([tube([(math.sin(a) * 0.012, y - 0.02, math.cos(a) * 0.012), (math.sin(a) * 0.055, y + 0.03, math.cos(a) * 0.055), (math.sin(a + 0.5) * 0.04, y + 0.1, math.cos(a + 0.5) * 0.04), (math.sin(a + 0.8) * 0.055, y + 0.17, math.cos(a + 0.8) * 0.055)], [0.012, 0.014, 0.01, 0.0008], seg=7) for a in [i / 5 * 6.283 for i in range(5)]], 'tongues'), jet, 1.2))
    for m, s in ((fire, 1.0), (paint('#ffe07a', 'glow', emit=2.8), 0.62)):
        parts.append((kit.join([tube([(0, y, 0), (x * 0.028 * s, y + 0.07 * s, z * 0.028 * s), (x * -0.01, y + 0.14 * s, z * -0.01), (x * 0.02, y + (0.2 + 0.045 * i) * s, z * 0.02)], [0.018 * s, 0.026 * s, 0.018 * s, 0.0008], seg=8) for i, (x, z) in enumerate(((1, 0), (-0.6, 0.8), (-0.5, -0.8), (0, 0)))], 'fire'), m, 0.9))
    f.staff(parts)
    f.done()


@recipe('rimecrown_colossus')
def rimecrown_colossus():
    f = Folk('rimecrown_colossus', 1.18, 0.45, '#7f97ae', pose='hang', broad=1.7, legs=0.95, hunch=0.05, stance=0.05, tall=1.35, tris=12000, boss=True, flare='#c8f4ff', upper=0.215, fore=0.2, armR=(0.1, 0.45), foreR=(-0.35, 0.2), armL=(-0.35, 0.7), foreL=(-1.2, 0.3), motion=dict(attack='slam', heavy=0.8, cadence=0.9), **neck_up(1.18))
    ice, pale = paint('#c0ecfc', 'gem', rough=0.06, emit=0.18), paint('#a8c4d8', 'gem', rough=0.16, edge=0.7)

    def plates(o, tree):
        J, k = f.J, f.k
        out = []
        for p, n in surface.spread(o, 0.062, f.rnd, lambda p, n: J['waist'][1] < p[1] < J['neck'][1] and abs(p[0]) < f.sw * 1.6 and (n[2] < 0.3 or p[1] > J['chest'][1] - 0.02)):
            r = f.rnd.uniform(0.035, 0.055)
            out.append(hull([add(p, add(mul(kit.norm((f.rnd.gauss(0, 1), f.rnd.gauss(0, 1), f.rnd.gauss(0, 1))), r), mul(n, -r * 0.6))) for _ in range(9)]))
        f.fig.add(kit.join(out, 'plates'), pale, 'root', detail=0)
        lines = []
        for p, n in surface.spread(o, 0.11, f.rnd):
            d, line = surface.along((f.rnd.uniform(-1, 1), f.rnd.uniform(-1, 1), 0), n), [p]
            for _ in range(4):
                d = kit.norm(add(d, (f.rnd.uniform(-0.6, 0.6), f.rnd.uniform(-0.6, 0.6), f.rnd.uniform(-0.6, 0.6))))
                line.append(surface.nearest(tree, add(line[-1], mul(d, 0.028)))[0])
            lines.append(line)
        f.fig.add(surface.veins(o, lines, 0.0065, 0.006), paint('#d8f4ff', 'gem', rough=0.1), 'root', detail=0)
    f.body(arm=1.8, leg=1.5, muscle=1.4, belly=1.0, neck=2.0, hands=('fist', 'open'), hand=1.1, dress=plates)
    f.head(r=0.096, age=1.0, jaw=1.4, chin=1.2, nose=0.9, nose_w=1.6, brow=2.0, cheek=1.2, ears='round', eyes='#7af0ff', eye_glow=2.6)
    f.hair('#dce8f0', 'locks', 0.9)
    f.beard('#e4eef4', 1.7, width=1.05)
    P, r, J = f.P, f.r, f.J
    f.fig.add(kit.join([crystal(P(x * 0.45, -1.35 - 0.35 * (1 - abs(x)), 1.0 - 0.2 * abs(x)), (x * 0.25, -1, 0.05), r * (1.25 - 0.5 * abs(x)), r * 0.12, 5) for x in (-1.3, -0.65, 0, 0.65, 1.3)], 'icicles'), ice, 'head', detail=0.8)
    f.fig.add(kit.join([crystal(P(math.sin(a) * 0.85, 0.55, math.cos(a) * 0.85 - 0.1), kit.norm((math.sin(a) * 0.55, 1, math.cos(a) * 0.4 - 0.15)), r * (1.55 if i % 2 == 0 else 1.0), r * 0.23, 6) for i, a in enumerate([j / 11 * 6.283 for j in range(11)])], 'crown'), ice, 'head', detail=1.4)
    f.horns('bull', '#a8d0e4', 0.36, ridges=5)
    for s, q in (('L', 1), ('R', -1)):
        f.fig.add(kit.join([crystal(add(J['shoulder' + s], (q * (0.01 + 0.035 * i), 0.07 - 0.01 * i, 0.03 - 0.045 * i)), (q * (0.3 + 0.35 * i), 1, -0.3), 0.15 - 0.02 * i, 0.028, 6) for i in range(3)], 'crags'), ice, 'arm' + s, detail=0.8)
    f.bracers('iron', upper=False, trim=None)
    f.loincloth('#5a6470', 'fur', long=0.27, tatter=0.6, belt='#2c2a30')
    iron = paint('#4a5058', 'metal', rough=0.5, edge=0.9, vary=0.15)
    head = lathe([(0, 0.42), (0.05, 0.415), (0.078, 0.37), (0.082, 0.25), (0.06, 0.1), (0.026, 0.0), (0.022, -0.16), (0, -0.16)], seg=12)
    kit.shade_flat(head)
    club = [(head, iron, 1.4), (kit.join([spike((math.sin(a) * 0.07, y, math.cos(a) * 0.07), (math.sin(a), 0.1, math.cos(a)), 0.062, 0.0145, 6) for y, o in ((0.17, 0), (0.25, 0.45), (0.33, 0)) for a in [o + i / 7 * 6.283 for i in range(7)]], 'spikes'), iron, 1.2), (kit.join([crystal((math.sin(i * 2.4) * 0.075, 0.13 + 0.026 * i, math.cos(i * 2.4) * 0.075), kit.norm((math.sin(i * 2.4), 0.5, math.cos(i * 2.4))), 0.06, 0.02, 5) for i in range(10)] + [ball((0, 0.42, 0), 0.045, sq=(1.1, 0.5, 1.1), sub=2)], 'frost'), ice, 1.0)]
    f.hold('R', club, (HALF + 0.75, 0, -0.25), scale=1.12)
    f.done()


@recipe('bonecrown_queen')
def bonecrown_queen():
    f = floating('bonecrown_queen', 1.06, '#b0aca4', pose='pray', broad=1.0, tall=1.46, base=0.38, tris=12000, boss=True, flare='#7affa8', cape=(1.0, -0.1), armR=(-0.35, 0.75), foreR=(-1.2, 0.45), armL=(-0.35, 0.75), foreL=(-1.2, 0.45), motion=dict(cadence=1.0, attack='claw', cast='hands', hover=0.03), skin_kw=dict(wash=1.0))
    f.claw = '#1c1a1e'
    gold, bone = paint('#b88a3a', 'metal', rough=0.35, edge=0.85), paint('#ddd0b0', 'bone', wash=0.95, edge=0.6)
    f.hands('claw', 'claw', r=1.1, neck=0.85, arm=0.7)
    f.robe('#17151c', trim=None, under='#2a2830', open_front=0.4, cuff=0.09, hang=0.24, folds=11, tatter=1.0, hem=0.14, weights=f.w, width=0.92, belt='#b88a3a')
    f.cape('#17151c', long=0.95, tatter=1.0, w=1.1, clasp=None)
    J, sw = f.J, f.sw
    for i, y in enumerate((0.05, 0.02, -0.012)):  # ribs laced over the bodice
        f.fig.add(kit.join([tube([(q * 0.008, J['chest'][1] + y, J['chest'][2] + sw * 0.98), (q * sw * 0.62, J['chest'][1] + y + 0.018, J['chest'][2] + sw * 0.78), (q * sw * 0.98, J['chest'][1] + y + 0.005, J['chest'][2] + sw * 0.1)], [0.0065, 0.008, 0.001], seg=7) for q in (-1, 1)], 'ribs'), bone, 'torso', detail=0.6)
    f.beads('#ddd0b0', n=15, r=0.01, drop=0.12, teeth=True)
    rnd = f.rnd
    for i in range(5):  # strings of bone down the skirts
        u = 0.18 + 0.16 * i
        f.fig.add(kit.join([ball(mul3(f.robe_fn(u, 0.3 + 0.05 * j), 1.04), 0.008 if j % 3 else 0.0125, sq=(1, 1.35, 1), sub=2) for j in range(11)], 'strings'), bone, weights=f.w, detail=0.7)
    f.head(r=0.072, age=1.25, jaw=0.82, chin=1.05, nose=0.9, nose_w=0.75, brow=0.9, cheek=1.6, ears='round', ear=0.7, eyes='#7affa8', eye_glow=3.0, skull=(0.88, 1.03, 0.98))
    f.hair('#1c1a20', 'long', 1.5)
    P, r = f.P, f.r
    f.fig.add(kit.join([ring(P(0, 0.42, -0.05), r * 1.08, r * 0.13, sq=1.05, seg=36, flat=2.0), lathe([(1.0 * r, 0.45 * r), (1.12 * r, 1.0 * r), (0.95 * r, 1.15 * r), (0.85 * r, 0.6 * r)], c=P(0, 0, -0.08), seg=36)], 'headdress'), gold, 'head', detail=1.2)
    f.horns([(0.75, 0.75, 0.1), (1.35, 1.2, 0.1), (1.55, 2.0, 0.1), (1.1, 2.75, 0.15)], '#b88a3a', 0.3, ridges=5)
    f.fig.add(kit.join([spike(P(math.sin(a) * 0.95, 1.1, math.cos(a) * 0.95 - 0.08), (math.sin(a) * 0.3, 1, math.cos(a) * 0.25), r * (1.35 if i % 2 else 0.85), r * 0.13, 5) for i, a in enumerate([j / 13 * 6.283 for j in range(13)])], 'boneposts'), bone, 'head', detail=1.1)
    f.fig.add(kit.fuse([ball(P(0, 0.95, 1.0), r * 0.33, sq=(0.95, 1, 0.9)), ball(P(0, 0.68, 1.08), r * 0.19, sq=(1, 0.8, 0.8))], 0.003, 1), bone, 'head', detail=0.6)
    f.fig.add(kit.join([ball(P(q * 0.13, 0.95, 1.29), r * 0.085, sub=2) for q in (-1, 1)], 'skulleyes'), paint('#7affa8', 'glow', emit=2.6), 'head', detail=0.4)
    f.fig.add(kit.join([tube([P(q * 1.05, 0.3, 0.35), P(q * 1.12, -0.5, 0.42), P(q * 1.05, -1.25, 0.5)], [r * 0.05, r * 0.07, r * 0.09], seg=6) for q in (-1, 1)], 'drops'), gold, 'head', detail=0.5)
    wisps(f, 9, 0.17, 0.3, 0.05, '#0f3a24', '#8affb8', alpha=0.4, glow=0.3, r=0.024)
    wisps(f, 5, 0.2, 0.62, 0.4, '#0f3a24', '#8affb8', bone='hips', alpha=0.25, glow=0.3, r=0.018, seed=9)
    f.done()


def mul3(p, k):
    return (p[0] * k, p[1], p[2] * k)


@recipe('threebrow_warlord')
def threebrow_warlord():
    f = Folk('threebrow_warlord', 1.12, 0.45, '#8a3a26', pose='staff', broad=1.85, legs=0.92, stance=0.055, hunch=0.03, tall=1.3, tris=12000, boss=True, flare='#ffb04a', upper=0.205, fore=0.2, motion=dict(heavy=0.75, cadence=0.95), headY=0.985, neckY=0.905)
    J, k, sw = f.J, f.k, f.sw
    a = add(J['head'], (0, 0.085, 0.02))
    n = J['neck']
    d = next(x for x in f.fig.rig.defs if x[0] == 'head')
    d[2], d[3] = n, add(a, (0, 0.06, 0))
    side = {}
    for name, q in (('headB', 1), ('headC', -1)):
        side[name] = add(J['head'], (q * 0.155 * k, 0.03 * k, 0.05))
        f.fig.bone(name, 'torso', add(n, (q * 0.075 * k, 0, 0)), add(side[name], (0, 0.06, 0)))
    J['head'] = a
    t = f.body(arm=1.75, leg=1.5, muscle=1.4, belly=1.05, neck=1.9, gut=0.35, hands=('fist', 'fist'), feet='hoof')
    for name, q in (('headB', 1), ('headC', -1)):
        t.add(limb(add(n, (q * 0.06 * k, -0.06 * k, -0.01)), add(side[name], (0, -0.02, -0.015)), 0.07 * k, 0.05 * k), 'torso')
    t.add(limb(add(n, (0, -0.02, 0)), add(a, (0, -0.02, -0.01)), 0.075 * k, 0.055 * k), 'torso')
    brass = paint('#c08a3a', 'metal', rough=0.32, edge=0.8)
    look = dict(long=0.95, wide=0.72, tip=0.6, deep=0.92, drop=0.14, ear='flop', ear_size=0.9, ear_at=(0.85, 0.35, -0.1), eye='#ffb82a', glow=2.6, eye_r=0.16, nose='#2a120e', teeth=4, fang=0.4, gape=0.28, brow=1.7, cheek=1.15)
    horn = [(0.6, 0.6, 0.0), (1.25, 0.75, 0.0), (1.65, 1.3, 0.2), (1.35, 2.0, 0.5)]
    f.muzzle(r=0.07, pitch=0.1, **look)
    f.horns(horn, brass, 0.38, ridges=5)
    ringm = paint('gold', 'metal', rough=0.28)
    nose = lambda P, r: ring(P(0, -0.42, 1.42), r * 0.2, r * 0.045, rot=(HALF, 0, 0), seg=16)
    f.fig.add(nose(f.P, f.r), ringm, 'head', detail=0.4)
    f.hair('#2a120e', 'mohawk', 0.8)
    P0, r0 = f.P, f.r
    for i, (name, q) in enumerate((('headB', 1), ('headC', -1))):
        c = side[name]
        jaw = 'jaw' + name[-1]
        f.fig.bone(jaw, name, add(c, (0, -0.03, 0.015)), add(c, (q * 0.05, -0.05, 0.1)))
        P = heads.beast_head(f.fig, c, 0.062, f.skin, name, jaw, pitch=0.14, yaw=q * 0.55, detail=0.75, seed=i + 2, **{**look, 'gape': (0.5, 0.2)[i]})
        heads.horns(f.fig, P, 0.062, horn, 0.36, brass, bone=name, ridges=4, detail=0.7)
        f.fig.add(nose(P, 0.062), ringm, name, detail=0.3)
    f.P, f.r = P0, r0
    m = paint('#a8542c', 'metal', rough=0.36, edge=0.85)
    for s in 'LR':
        f.pauldron(s, m, brass, r=0.08, lames=3, spikes=2)
    f.bracers(m, trim='bronze')
    w = J['waist']
    f.fig.add(lathe([(0, 0.02), (0.045, 0.016), (0.07, 0.004), (0.074, -0.006), (0, -0.006)], seg=26), brass, 'torso', detail=0.6)
    kit.transform(f.fig.parts[-1]['obj'], rot=(HALF, 0, 0), at=(0, w[1] - 0.005, w[2] + sw * 1.22))
    f.belt('#3a1c14', 'bronze', h=1.8)
    f.straps('#3a1c14', studs='bronze')
    f.loincloth('#6a1a16', 'cloth', long=0.2, tatter=0.3, belt=None, w=1.2)
    hn = [(0, -0.05, 0), (0.0, 0.04, 0.0), (0.02, 0.12, 0.01), (0.075, 0.175, 0.02), (0.15, 0.17, 0.03)]
    f.hold('L', [(tube(hn, [0.012, 0.018, 0.027, 0.04, 0.062], seg=16, samples=5), brass, 1.4), (kit.join([ring((0, 0.03, 0), 0.02, 0.006, seg=16), ring((0.0, -0.045, 0), 0.017, 0.0065, seg=16)], 'bands'), m, 0.5), (kit.aim(ring((0, 0, 0), 0.063, 0.009, seg=26), (1, -0.05, 0.13), (0.152, 0.17, 0.03)), m, 0.7)], (0.5, 0, 0.1), scale=1.15)
    pole(f, hafted.bardiche_head, 1.12, 0.017, '#2a1c18', kind='metal', collars=(0.3, 0.6, 0.85), fit=brass)
    t = tail(f, [(0, 0.03, -0.06), (0.01, -0.12, -0.13), (0.03, -0.26, -0.15), (0.06, -0.34, -0.13)], [0.025, 0.017, 0.014, 0.011])
    f.fig.add(ball(t[-1], 0.035 * k, sq=(0.9, 1.5, 0.9), sub=3), paint('#2a120e', 'fur', grain=0.8), 'tail3', detail=0.5)
    f.done()
