"""The beasts of the dungeon, the lair, the swamp and the shoals."""

import math

from families import serpent, wings
from families.beast import Beast
from families.creepers import frog, kraken, scuttler, scuttler_leg, snake
from families.heads import place
from families.shapes import spike
from lib import kit, surface
from lib.anatomy import plinth
from lib.figure import Figure
from lib.kit import add, ball, lathe, lerp, limb, mul, ring, sheet, tube
from lib.mats import paint
from recipes import recipe

HALF = math.pi / 2


def above(k, h, zmin=-9, zmax=9):
    """Places on a hide higher than h that face up or out."""
    return lambda p, n: p[1] > h * k and zmin * k < p[2] < zmax * k and n[1] > -0.2


# ---------------------------------------------------------------- dogs and their like


@recipe('gutter_rat')
def gutter_rat():
    b = Beast('gutter_rat', '#75624f', k=0.8, height=0.36, base=0.36, kind='fur', claw='#b8a488', hip=(0.23, -0.15), withers=(0.2, 0.1), chest=0.082, loin=0.098, rump=0.104, wide=0.95, x=0.066, leg=0.042, shin=0.026, ankle=0.018, feet='claw', foot=0.022, motion=dict(twitch=0.7, cadence=2.8))
    grey = paint('#6e6154', 'fur', edge=0.7)
    dark = paint('#3a2e26', 'fur', edge=0.6)
    b.body(neck=((0.225, 0.18, 0.07), (0.225, 0.235, 0.056)), tail=((0.19, -0.24, 0.026), (0.075, -0.33, 0.017), (0.03, -0.42, 0.013), (0.03, -0.44, 0.011), (0.04, -0.36, 0.008), (0.05, -0.26, 0.002)), tail_x=(0, 0.02, 0.1, 0.2, 0.3, 0.34), dress=[b.fur(long=0.024, spots=(dark, lambda p: p[1] > 0.235)), b.locks([b.hide, grey, dark], lambda p, n: n[1] > 0.55 and p[1] > 0.2, long=0.04, gap=0.038, lean=0.3, r=0.008)])
    b.head(0.058, 0.18, (0, 0.005, 0.03), long=1.7, wide=0.58, tip=0.24, deep=0.9, drop=0.2, ear='round', ear_size=1.25, ear_at=(0.5, 0.55, -0.15), inner='#a8766a', eye='#0d0908', glow=0, eye_r=0.17, nose='#a8645a', whiskers='#1d1613', teeth=2, fang=0.55, gape=0.2, soft=1.0)
    pink = paint('#b07a6c', 'skin', wash=0.9)
    b.fig.add(b.tail_run(lambda p, d, r, t: kit.aim(ring((0, 0, 0), r * 0.98, 0.0022, seg=12, rseg=5), d, p), n=44, t0=0.12), paint('#8a564c', 'skin'), 'root', detail=0)
    b.fig.add(b.tail_run(lambda p, d, r, t: ball(p, r * 1.06, sub=2), n=60, t0=0.12), pink, 'root', detail=0)
    b.done()


@recipe('dusk_jackal')
def dusk_jackal():
    b = Beast('dusk_jackal', '#b8925c', k=0.98, height=0.52, base=0.38, kind='fur', chest=0.082, loin=0.054, rump=0.066, deep=1.2, wide=0.78, hip=(0.35, -0.18), withers=(0.36, 0.1), x=0.058, leg=0.036, shin=0.026, ankle=0.02, foot=0.024, motion=dict(cadence=2.4))
    dark, gold = paint('#4b3b2c', 'fur', edge=0.7), paint('#c9a468', 'fur', edge=0.6)
    b.body(neck=((0.42, 0.185, 0.056), (0.47, 0.235, 0.046)), tail=((0.34, -0.25, 0.022), (0.26, -0.33, 0.03), (0.16, -0.37, 0.028), (0.09, -0.4, 0.006)), dress=[b.fur(long=0.019, gap=0.0105, spots=(dark, lambda p: p[1] > 0.385 and p[2] < 0.2)), b.locks([dark, dark, gold], lambda p, n: n[1] > 0.55 and p[1] > 0.36, long=0.045, gap=0.03, lean=0.22, r=0.0085), b.locks([gold, b.hide], lambda p, n: p[1] > 0.36 and p[2] > 0.13, long=0.04, gap=0.036, lean=0.14, r=0.0085)])
    b.head(0.05, 0.1, long=1.75, wide=0.5, tip=0.3, deep=0.85, drop=0.14, ear_size=1.55, ear_at=(0.42, 0.6, -0.2), eye='#ffc83a', soft=1.0, gape=0.14, fang=0.35, inner='#7a5644')
    b.tail_hair([gold, dark, dark], n=9, long=0.8, r=0.016, w=0.034)
    b.done()


@recipe('brindle_hound')
def brindle_hound():
    b = Beast('brindle_hound', '#7a5436', k=1.08, height=0.56, base=0.4, kind='fur', chest=0.115, loin=0.066, rump=0.082, deep=1.15, wide=0.86, hip=(0.33, -0.18), withers=(0.36, 0.1), x=0.078, leg=0.054, shin=0.034, ankle=0.026, foot=0.031)
    stripe = paint('#1c130e', 'fur', edge=0.5)
    b.body(neck=((0.42, 0.19, 0.078), (0.46, 0.245, 0.062)), tail=((0.345, -0.255, 0.024), (0.4, -0.33, 0.02), (0.48, -0.33, 0.016), (0.5, -0.27, 0.01), (0.465, -0.25, 0.004)), dress=[b.fur(long=0.016, gap=0.0095, spots=(stripe, lambda p: math.sin(p[2] * 70 + 2.2 * math.sin(p[1] * 26)) > 0.3))])
    b.head(0.064, 0.06, long=1.35, wide=0.66, tip=0.5, deep=0.9, drop=0.1, ear='point', ear_size=0.95, eye='#ff8a1a', soft=0.9, gape=0.45, fang=0.62, brow=1.35, cheek=1.2)
    iron, lea = paint('iron', 'metal', rough=0.4), paint('#5a2418', 'leather')
    c, d = b.S(0, 0.435, 0.212), kit.norm((0, 0.62, 0.72))
    b.fig.add(kit.aim(ring((0, 0, 0), 0.077, 0.014, seg=28, flat=1.5), d, c), lea, 'torso', detail=0.9)
    sp = []
    for i in range(12):
        a = i / 12 * 6.283
        e = kit.aim(spike((math.cos(a) * 0.084, 0, math.sin(a) * 0.084), (math.cos(a), 0, math.sin(a)), 0.034, 0.009, 6), d, c)
        sp.append(e)
    b.fig.add(kit.join(sp, 'studs'), iron, 'torso', detail=0.7)
    b.done()


@recipe('ashcoat_wolf')
def ashcoat_wolf():
    b = Beast('ashcoat_wolf', '#8b8984', k=1.12, height=0.6, base=0.41, kind='fur', chest=0.1, loin=0.074, rump=0.082, deep=1.15, wide=0.84, hip=(0.335, -0.18), withers=(0.355, 0.1), x=0.07, leg=0.047, shin=0.033, ankle=0.025, foot=0.031)
    char, cream = paint('#3c3b3d', 'fur', edge=0.7), paint('#cfc4ac', 'fur', edge=0.5)
    low = lambda p, n: p[1] < 0.36 and p[1] > 0.2 and n[1] < -0.1
    b.body(neck=((0.4, 0.19, 0.078), (0.43, 0.25, 0.06)), tail=((0.33, -0.255, 0.03), (0.28, -0.34, 0.044), (0.19, -0.4, 0.04), (0.1, -0.43, 0.008)), dress=[b.fur(long=0.022, gap=0.012, spots=(char, lambda p: p[1] > 0.415 and p[2] < 0.24)), b.locks([char, char, b.hide], lambda p, n: n[1] > 0.45 and p[1] > 0.37, long=0.055, gap=0.036, lean=0.2, r=0.0105), b.locks([b.hide, cream], lambda p, n: p[2] > 0.16 and p[1] > 0.33 and n[1] < 0.5, long=0.065, gap=0.036, lean=0.14, r=0.011), b.locks(cream, low, long=0.04, gap=0.042, lean=0.1, r=0.01)])
    b.head(0.06, 0.1, long=1.5, wide=0.58, tip=0.4, deep=0.85, drop=0.14, ear_size=1.05, eye='#f4ee7a', soft=1.0, gape=0.16, fang=0.4, inner='#6a5a50')
    b.tail_hair([b.hide, char, cream], n=10, long=1.0, r=0.02, w=0.045)
    b.done()


# ---------------------------------------------------------------- heavy grazers


def shaggy(b, mats, y0=0.3, long=0.13, gap=0.034):
    """A coat that hangs to the hooves."""
    side = lambda p, n: 0.17 * b.k < p[1] < 0.36 * b.k and abs(n[0]) + abs(n[2]) > 0.55 and p[2] < 0.24 * b.k
    top = lambda p, n: p[1] >= 0.34 * b.k and n[1] > -0.1
    return [b.fur(long=0.04), b.locks(mats, side, long=long, gap=gap, lean=0.22, r=0.017, flow=lambda p, n: (0, -1, -0.15)), b.locks(mats, top, long=0.085, gap=gap, lean=0.4, r=0.016, flow=lambda p, n: (math.copysign(0.7, p[0]), -0.5, -0.5))]


@recipe('shagback_yak')
def shagback_yak():
    b = Beast('shagback_yak', '#3f2a1c', k=1.25, height=0.74, base=0.43, kind='fur', claw='#1d1713', hip=(0.32, -0.17), withers=(0.35, 0.1), chest=0.125, loin=0.112, rump=0.104, wide=0.9, deep=1.1, hump=0.085, x=0.075, leg=0.054, shin=0.042, ankle=0.032, feet='hoof', foot=0.034, hind='post', motion=dict(attack='bite', cadence=1.5, stride=0.34))
    mid, dark = paint('#5a3d28', 'fur', edge=0.6), paint('#27190f', 'fur', edge=0.6)
    b.body(neck=((0.37, 0.19, 0.095), (0.345, 0.25, 0.075)), tail=((0.36, -0.27, 0.02), (0.27, -0.33, 0.018), (0.17, -0.345, 0.016), (0.09, -0.35, 0.005)), dress=shaggy(b, [b.hide, mid, dark]))
    b.head(0.07, 0.42, long=1.1, wide=0.72, tip=0.56, deep=0.95, drop=0.1, ear='flop', ear_size=0.8, ear_at=(0.62, 0.25, -0.2), eye='#1a100a', glow=0, eye_r=0.13, teeth=0, gape=0.1, soft=1.0, nose='#1a1411', horn='yak', horn_mat='#d9cba6', thick=0.26, ridges=7)
    rnd, P = b.rnd, b.P
    fringe = [(P(x * 0.16, 0.85, 0.35), P(x * 0.2, 0.05 - 0.1 * (x % 2), 1.05)) for x in range(-4, 5)] + [(P(x * 0.18, -0.7, 0.4 + 0.12 * (x % 2)), P(x * 0.16, -1.7, 0.3)) for x in range(-3, 4)]
    from families.quadruped import tufts
    b.fig.add(tufts(rnd, fringe, 0.018), dark, 'head', detail=1.0)
    b.tail_hair([dark, dark], n=8, long=1.0, r=0.018, w=0.03, t0=0.35)
    b.done()


@recipe('dreadhorn_yak')
def dreadhorn_yak():
    b = Beast('dreadhorn_yak', '#1d1a1b', k=1.42, height=0.9, base=0.45, kind='fur', claw='#0d0b0b', hip=(0.31, -0.17), withers=(0.37, 0.08), chest=0.13, loin=0.105, rump=0.1, wide=0.88, deep=1.12, hump=0.12, x=0.076, leg=0.056, shin=0.042, ankle=0.032, feet='hoof', foot=0.034, hind='post', flare='#ff2a1a', motion=dict(cadence=1.4, stride=0.32))
    ash, bone = paint('#3a3536', 'fur', edge=0.7), paint('#d6cbb0', 'bone', wash=0.95)
    b.body(neck=((0.38, 0.17, 0.1), (0.35, 0.225, 0.074)), tail=((0.35, -0.26, 0.02), (0.25, -0.31, 0.018), (0.12, -0.32, 0.005)), dress=shaggy(b, [b.hide, b.hide, ash], long=0.15) + [b.crest(bone, 0.1, -0.24, 8, long=0.085, r=0.017, back=0.25)])
    b.head(0.066, 0.36, long=1.2, wide=0.7, tip=0.52, deep=0.95, drop=0.12, ear=None, mat=bone, eye='#ff1e14', glow=4.0, eye_r=0.17, brow=1.4, teeth=4, fang=0.4, gape=0.3, nose=None, horn=[(0.55, 0.6, -0.1), (1.5, 0.75, -0.2), (2.4, 0.6, 0.35), (2.7, 1.1, 1.15), (2.3, 1.75, 1.6)], horn_mat='#cfc3a4', thick=0.34, ridges=9)
    P, r = b.P, b.r
    sp = []
    for q in (-1, 1):
        for c, d in (((1.25, 0.95, -0.12), (0.2, 1, -0.3)), ((1.95, 0.9, 0.02), (0.4, 1, -0.3)), ((2.55, 0.95, 0.5), (1, 0.7, -0.2))):
            o = P(0, 0, 0)
            sp.append(spike(P(q * c[0], c[1] - 0.12, c[2]), kit.sub(P(q * d[0], d[1], d[2]), o), r * 0.75, r * 0.15, 6))
    b.fig.add(kit.join(sp, 'hornspikes'), bone, 'head', detail=0.9)
    from families.quadruped import tufts
    b.fig.add(tufts(b.rnd, [(P(x * 0.2, 0.75, 0.0), P(x * 0.3, 0.6, -1.2)) for x in range(-4, 5)] + [(P(x * 0.2, -0.7, 0.35), P(x * 0.18, -2.0, 0.2)) for x in range(-3, 4)], 0.02), b.hide, 'head', detail=1.0)
    b.tail_hair(b.hide, n=8, long=1.0, r=0.02, w=0.03, t0=0.3)
    b.done()


@recipe('rustmane_elephant')
def rustmane_elephant():
    b = Beast('rustmane_elephant', '#565a60', k=1.6, height=0.98, base=0.45, tris=8200, claw='#a89a7c', hide_kw=dict(wash=0.95, edge=0.4, rough=0.75), hip=(0.36, -0.13), withers=(0.4, 0.07), chest=0.125, loin=0.13, rump=0.115, wide=0.86, deep=1.05, x=0.072, leg=0.056, shin=0.05, ankle=0.044, feet='pad', foot=0.046, fore='post', hind='post', flare='#e8b060', motion=dict(cadence=1.1, stride=0.26))
    rust = paint('#8a4a26', 'fur', edge=0.7)
    k = b.k

    def wrinkles(o, tree):
        for z in [i * 0.034 - 0.2 for i in range(12)]:
            pts = [b.S(math.sin(a) * 0.2, 0.33 + math.cos(a) * 0.2, z + 0.012 * math.sin(a * 5 + z * 40)) for a in [j / 14 * 4.4 - 2.2 for j in range(15)]]
            surface.groove(o, [surface.nearest(tree, p)[0] for p in pts], 0.012, 0.0045)
        for bone, c in b.feet:
            for y in (0.1, 0.13, 0.16):
                surface.groove(o, [surface.nearest(tree, (c[0] + math.cos(a) * 0.1, y * k, c[2] + math.sin(a) * 0.1))[0] for a in [j / 10 * 6.283 for j in range(11)]], 0.01, 0.004)
        kit.noise_displace(o, 0.003, 0.03, seed=4)
    b.body(neck=((0.42, 0.15, 0.09), (0.44, 0.2, 0.08)), tail=((0.38, -0.235, 0.014), (0.28, -0.275, 0.01), (0.17, -0.28, 0.008), (0.12, -0.28, 0.004)), dress=[wrinkles, b.locks(rust, lambda p, n: n[1] > 0.5 and p[1] > 0.45 * k, long=0.06, gap=0.028, lean=0.55, r=0.011), b.locks(rust, lambda p, n: n[1] < -0.35 and 0.2 * k < p[1] < 0.36 * k, long=0.05, gap=0.034, lean=0.1, r=0.011, flow=lambda p, n: (0, -1, -0.1), hang=0.6)])
    fig = b.fig
    at = add(b.at, b.S(0, 0.03, 0.035))
    r = 0.088 * k
    P = place(at, r, 0.1)
    h = fig.skin('head', b.hide, voxel=0.0055, relax=2, detail=2.0, weight_passes=0)
    h.add(ball(P(0, 0.1, 0), r, sq=(0.9, 1.1, 0.95)), 'head')
    for q in (-1, 1):
        h.add(ball(P(q * 0.32, 0.72, -0.05), r * 0.5), 'head')
        h.add(ball(P(q * 0.5, -0.25, 0.4), r * 0.42), 'head')
        h.add(limb(P(q * 0.42, -0.35, 0.6), P(q * 0.5, -0.62, 1.05), r * 0.27, r * 0.21), 'head')
        fig.add(tube([P(q * 0.48, -0.55, 0.9), P(q * 0.72, -1.15, 1.5), P(q * 0.7, -1.2, 2.3), P(q * 0.4, -0.6, 2.85)], [r * 0.19, r * 0.18, r * 0.13, r * 0.02], seg=12, samples=6), paint('#d6bf86', 'bone', wash=0.9), 'head', detail=1.4)

        def ear(u, v, q=q):
            a = -1.15 + 2.5 * u
            w = (1.25 - 0.3 * abs(math.sin(a * 1.4)) + 0.05 * math.sin(u * 40)) * v
            return P(q * (0.72 + math.cos(a) * w * 0.95), 0.3 + math.sin(a) * w * 1.05, -0.15 - 0.55 * v * (1 - 0.3 * v) + 0.12 * math.sin(u * 9) * v)
        fig.add(sheet(ear, 18, 9, r * 0.09), b.hide, 'head', detail=1.0)
        fig.add(ball(P(q * 0.66, 0.2, 0.62), r * 0.1, sub=2), paint('#ffb02a', 'glow', emit=0.9), 'head', detail=0.8)
    trunk = [P(0, -0.05, 0.75), P(0, -0.6, 1.25), P(0, -1.45, 1.45), P(0, -2.2, 1.5), P(0, -2.65, 1.85), P(0, -2.45, 2.25)]
    tr = [r * x for x in (0.46, 0.4, 0.31, 0.25, 0.2, 0.16)]
    fig.add(tube(trunk, tr, seg=16, samples=8), b.hide, 'jaw', detail=1.6)
    fine = [kit.F(p) for p in kit._spline([kit.V(p) for p in trunk], 6)]
    fig.add(kit.join([kit.aim(ring((0, 0, 0), tr[min(5, i // 6)] * (1 - 0.0), 0.006, seg=16, rseg=5), kit.norm(kit.sub(fine[i + 1], fine[i])), fine[i]) for i in range(1, len(fine) - 1)], 'ridges'), b.hide, 'jaw', detail=0)
    fig.add(limb(P(0, -0.5, 0.35), P(0, -0.95, 0.75), r * 0.34, r * 0.16), b.hide, 'head', detail=0.6)

    def brow(o):
        t = surface.bvh(o)
        from families.quadruped import tufts
        sp = []
        for x in range(-3, 4):
            for z in (0.35, -0.1, -0.5):
                hit = surface.cast(t, P(x * 0.17, 3, z), (0, -1, 0))
                if hit:
                    sp.append((add(hit[0], (0, -0.01, 0)), add(add(hit[0], mul(hit[1], 0.05)), (0, 0, -0.045))))
        fig.add(tufts(b.rnd, sp, 0.0095), paint('#6a3a20', 'fur', edge=0.6), 'head', detail=0.9)
    h.then(brow)
    b.tail_hair(rust, n=7, long=1.0, r=0.012, w=0.014, t0=0.7)
    b.done()


@recipe('downcast_catoblepas')
def downcast_catoblepas():
    b = Beast('downcast_catoblepas', '#4b3a2c', k=1.42, height=0.76, base=0.45, tris=8200, claw='#1a1512', hip=(0.31, -0.18), withers=(0.38, 0.06), chest=0.13, loin=0.115, rump=0.108, wide=0.92, deep=1.05, hump=0.07, x=0.08, leg=0.058, shin=0.046, ankle=0.036, feet='hoof', foot=0.038, hind='post', flare='#a8e060', motion=dict(cadence=1.2, stride=0.28))
    k = b.k
    plate, mott = paint('#6a5640', 'bone', wash=0.95, edge=0.7), paint('#33261c', 'scale', edge=0.5)

    def bands(o, tree):  # overlapping plates over the back, from the rump to the neck
        for i in range(10):
            z = -0.24 + i * 0.044

            def fn(u, v, z=z, i=i):
                a = (u - 0.5) * 3.0
                hit = surface.cast(tree, b.S(math.sin(a) * 0.4, 0.3 + math.cos(a) * 0.4, z - 0.05 * v), (-math.sin(a), -math.cos(a), 0))
                q, n = hit or (b.S(math.sin(a) * 0.12, 0.3 + math.cos(a) * 0.12, z - 0.05 * v), (math.sin(a), math.cos(a), 0))
                return add(q, mul(n, (0.006 + 0.014 * v) * k))
            b.fig.add(sheet(fn, 18, 3, 0.011), plate, 'hips' if i < 4 else 'torso', detail=0.9)
    b.body(neck=((0.38, 0.17, 0.105), (0.33, 0.235, 0.085), (0.235, 0.27, 0.066), (0.17, 0.28, 0.052)), tail=((0.33, -0.27, 0.03), (0.22, -0.33, 0.022), (0.12, -0.36, 0.014), (0.07, -0.38, 0.004)), dress=[b.scales([paint('#5a4735', 'scale', edge=0.5), mott], 0.017, pattern=lambda p, n: int(math.sin(p[2] * 21) * math.sin(p[1] * 26 + p[0] * 20) > 0.15)), bands])
    b.head(0.062, 0.6, (0, 0.0, 0.0), long=1.15, wide=0.8, tip=0.66, deep=0.8, drop=0.05, ear='flop', ear_size=0.7, eye='#b8ff5a', glow=2.6, eye_r=0.14, brow=1.5, teeth=3, fang=0.3, gape=0.25, nose='#15100d', horn=[(0.7, 0.5, 0.1), (1.35, 0.35, 0.3), (1.6, -0.35, 0.85), (1.35, -0.7, 1.35)], horn_mat='#8c7a5c', thick=0.36, ridges=7)
    P = b.P
    b.fig.add(tube([P(0, 0.35, 1.0), P(0, 0.85, 1.25), P(0, 1.1, 1.2)], [b.r * 0.3, b.r * 0.2, b.r * 0.02], seg=9), paint('#8c7a5c', 'bone'), 'head', detail=0.8)
    c = P(0, -0.2, 1.8)
    for i in range(5):  # its breath, a poison that creeps over the floor
        a = i * 1.35
        b.fig.ghost(tube([c, add(c, (math.sin(a) * 0.05, -0.03, 0.03)), add(c, (math.sin(a) * 0.1, 0.0, 0.06 + 0.012 * i)), add(c, (math.sin(a + 0.6) * 0.13, 0.05, 0.05 + 0.012 * i))], [0.008, 0.015, 0.013, 0.002], seg=8, samples=5), '#5f8f48', 'head', top='#a8d880', alpha=0.3, glow=0.05)
    from families.quadruped import tufts
    b.fig.add(tufts(b.rnd, [(b.S(x * 0.022, 0.36 - 0.035 * j, 0.265 + 0.012 * j), b.S(x * 0.05, 0.3 - 0.04 * j, 0.315 + 0.01 * j)) for x in (-2, -1, 0, 1, 2) for j in range(3)], 0.018), paint('#2a1d14', 'fur', edge=0.6), 'neck1', detail=1.0)
    b.done()


# ---------------------------------------------------------------- rodents, otters, ice


@recipe('needleback')
def needleback():
    b = Beast('needleback', '#33251b', k=0.98, height=0.5, base=0.4, kind='fur', claw='#c8b48c', hip=(0.235, -0.13), withers=(0.225, 0.1), chest=0.108, loin=0.115, rump=0.12, wide=1.0, deep=1.0, x=0.078, leg=0.046, shin=0.034, ankle=0.028, feet='claw', foot=0.027, motion=dict(cadence=1.9))
    ivory, black = paint('#e4d8b8', 'bone', wash=0.6), paint('#15110f', 'bone', edge=0.3, wash=0.3)
    k = b.k

    def quills(o, tree):
        body, bands = [], []
        for p, n in surface.spread(o, 0.026 * k, b.rnd, lambda p, n: p[1] > 0.2 * k and p[2] < 0.14 * k and n[1] > -0.15):
            t = kit.smoothstep(0.14 * k, -0.1 * k, p[2])
            L = (0.09 + 0.12 * t) * k * b.rnd.uniform(0.8, 1.15)
            d = kit.norm(add(mul(n, 0.75), (0, 0.12, -0.62)))
            body.append(tube([add(p, mul(d, -0.008)), add(p, mul(d, L * 0.55)), add(p, mul(d, L))], [0.0052, 0.005, 0.0006], seg=5, samples=1))
            for a, e in ((0.18, 0.36), (0.55, 0.74)):
                bands.append(tube([add(p, mul(d, L * a)), add(p, mul(d, L * e))], [0.0058, 0.0055 - 0.002 * e], seg=5, samples=1))
        b.fig.add(kit.join(body, 'quills'), ivory, weights=b.near, detail=2.4)
        b.fig.add(kit.join(bands, 'bands'), black, 'root', detail=0)
    b.body(neck=((0.24, 0.17, 0.09), (0.225, 0.215, 0.07)), tail=((0.21, -0.23, 0.05), (0.17, -0.3, 0.036), (0.14, -0.36, 0.01)), dress=[b.fur(long=0.03), quills])
    b.head(0.066, 0.2, long=1.15, wide=0.7, tip=0.46, deep=0.95, drop=0.2, ear='round', ear_size=0.65, eye='#0c0807', glow=0, eye_r=0.16, nose='#17100d', whiskers='#0d0a09', teeth=2, fang=0.45, gape=0.15, soft=1.0)
    b.done()


@recipe('billabong_bunyip')
def billabong_bunyip():
    b = Beast('billabong_bunyip', '#4a3426', k=1.25, height=0.66, base=0.45, kind='fur', claw='#c8b890', hide_kw=dict(rough=0.4, wash=0.95), hip=(0.26, -0.15), withers=(0.33, 0.1), chest=0.128, loin=0.118, rump=0.112, wide=0.95, x=0.092, sprawl=0.02, leg=0.06, shin=0.046, ankle=0.038, feet='web', foot=0.04, toe=1.1, flare='#7ac0a0', motion=dict(cadence=1.6, stride=0.36))
    wet = paint('#2e1f16', 'fur', edge=0.7, rough=0.35)
    k = b.k
    b.body(neck=((0.4, 0.18, 0.1), (0.44, 0.235, 0.078)), tail=((0.24, -0.25, 0.06), (0.13, -0.33, 0.045), (0.06, -0.4, 0.03)), dress=[b.fur(long=0.026, gap=0.014), b.locks([b.hide, wet], lambda p, n: p[1] > 0.16 * k and n[1] > -0.5, long=0.07, gap=0.04, lean=0.06, r=0.011, flow=lambda p, n: (0, -0.9, -0.6))])
    rud = lambda u, v: b.S((u - 0.5) * (0.06 + 0.17 * math.sin(min(1, v * 1.1) * 2.6)), 0.125 - 0.085 * v ** 0.6, -0.31 - 0.13 * v)
    b.fig.add(sheet(rud, 10, 10, 0.02), paint('#3a2b22', 'leather', rough=0.4, scale=2.5), 'tail3', detail=1.0)
    b.head(0.078, 0.12, long=0.85, wide=0.78, tip=0.62, deep=0.8, drop=0.18, ear='round', ear_size=0.5, eye='#d8f05a', glow=2.2, eye_r=0.14, teeth=0, gape=0.28, nose='#0b0807', whiskers='#c8bca0', soft=1.0)
    P, r = b.P, b.r
    for q in (-1, 1):
        b.fig.add(tube([P(q * 0.42, -0.75, 0.95), P(q * 0.62, -0.45, 1.45), P(q * 0.62, 0.35, 1.6), P(q * 0.5, 0.95, 1.35)], [r * 0.2, r * 0.19, r * 0.13, r * 0.015], seg=10, samples=5), paint('#e2d5ae', 'bone', wash=0.8), 'jaw', detail=1.2)
    b.done()


@recipe('glacier_beast')
def glacier_beast():
    b = Beast('glacier_beast', '#7fbbe0', k=1.3, height=0.78, base=0.44, tris=8200, kind='gem', claw='#e8f8ff', hide_kw=dict(rough=0.2, wash=0.8, edge=0.8), hip=(0.27, -0.17), withers=(0.36, 0.08), chest=0.11, loin=0.09, rump=0.09, x=0.09, leg=0.05, shin=0.046, ankle=0.04, feet='pad', foot=0.045, hind='post', fore='post', flare='#7ff0ff', motion=dict(cadence=1.3, stride=0.3))
    k, rnd = b.k, b.rnd
    ice, pale, deep = b.hide, paint('#cfeeff', 'gem', rough=0.12, edge=0.9, wash=0.6), paint('#3f86ba', 'gem', rough=0.16, edge=0.8)
    from families.shapes import hull

    def block(c, r, sq=(1, 1, 1), seed=0):
        import random
        q = random.Random(seed)
        pts = []
        for _ in range(16):
            d = kit.norm((q.gauss(0, 1), q.gauss(0, 1), q.gauss(0, 1)))
            pts.append(add(c, tuple(d[i] * r * sq[i] * q.uniform(0.88, 1.08) for i in range(3))))
        return hull(pts)

    def cover(o, tree):
        big = [[], [], []]
        for i, (p, n) in enumerate(surface.spread(o, 0.058 * k, rnd, lambda p, n: p[1] > 0.03 and not (p[2] > 0.17 * k and p[1] > 0.3 * k))):
            big[i % 3].append(block(add(p, mul(n, -0.012)), 0.046 * k * rnd.uniform(0.75, 1.15), (1, 1.05, 1), i))
        for g, m in zip(big, (ice, pale, deep)):
            b.fig.add(kit.join(g, 'blocks'), m, weights=b.near, detail=1.6)
    b.body(neck=((0.4, 0.17, 0.085), (0.4, 0.225, 0.07)), tail=((0.26, -0.24, 0.05), (0.2, -0.29, 0.03), (0.17, -0.32, 0.02)), detail=0.5, dress=[cover, b.spines(pale, lambda p, n: n[1] > 0.55 and p[1] > 0.3 * k and p[2] < 0.13 * k, long=lambda p: 0.13 + 0.05 * math.sin(p[2] * 50), r=0.022, gap=0.062, lean=0.85, seg=5, flat=True, detail=1.4)])
    at = add(b.at, b.S(0, 0.02, 0.06))
    r = 0.084 * k
    P = place(at, r, 0.2)
    fig = b.fig
    fig.add(kit.join([block(P(0, 0.15, 0), r, (1, 0.8, 1.05), 90), block(P(0, -0.1, 0.95), r * 0.72, (0.95, 0.7, 1.1), 91)], 'skull'), ice, 'head', detail=1.4)
    fig.add(kit.join([block(P(q * 0.42, 0.55, 0.62), r * 0.36, (1.2, 0.55, 0.8), 92 + q) for q in (-1, 1)], 'brow'), pale, 'head', detail=0.9)
    fig.add(block(P(0, -0.85, 0.75), r * 0.6, (0.95, 0.4, 1.3), 95), deep, 'jaw', detail=1.0)
    fig.add(kit.join([kit.shade_flat(spike(P(x * 0.2, -0.3, 1.25 - 0.1 * abs(x)), (0, -1, 0.05), r * 0.45, r * 0.12, 5)) for x in (-2, -1, 1, 2)] , 'teeth'), pale, 'head', detail=0.7)
    fig.add(kit.join([kit.shade_flat(spike(P(q * 0.7, 0.55, -0.2), (q * 0.6, 0.8, -0.5), r * 1.5, r * 0.26, 5)) for q in (-1, 1)], 'horns'), pale, 'head', detail=0.8)
    fig.add(kit.join([ball(P(q * 0.44, 0.27, 0.92), r * 0.17, sub=2) for q in (-1, 1)], 'eyes'), paint('#5af4ff', 'glow', emit=4.0), 'head', detail=0.9)
    for i in range(7):  # cold rolling off its shoulders
        a = i / 7 * 6.283
        c = b.S(math.sin(a) * 0.12, 0.43 + 0.02 * (i % 2), 0.05 + math.cos(a) * 0.08)
        fig.ghost(tube([c, add(c, (math.sin(a) * 0.05, 0.05, -0.02)), add(c, (math.sin(a) * 0.09, 0.07, -0.07)), add(c, (math.sin(a) * 0.1, 0.12, -0.11))], [0.012, 0.028, 0.02, 0.002], seg=8, samples=4), '#cfefff', 'torso', top='#ffffff', alpha=0.28, glow=0.15)
    b.done()


# ---------------------------------------------------------------- frogs and toads


@recipe('mossback_bullfrog')
def mossback_bullfrog():
    spot, moss = paint('#2f3a18', 'skin', rough=0.3), paint('#6f8a34', 'fur', edge=0.6)
    b = frog('mossback_bullfrog', '#66763a', k=1.45, fat=1.08, sac=1.0, eye='#ffb82a', belly='#cfc48c', dress=lambda b: [b.warts(spot, 0.014, 0.05, above(b.k, 0.09), sq=0.14), b.warts(None, 0.005, 0.02), b.warts(moss, 0.012, 0.022, lambda p, n: n[1] > 0.72 and p[1] > 0.17 * b.k and p[2] < 0.02, sq=0.7, detail=0.8)], flare='#c8d84a')
    for q in (-1, 1):
        c = b.P(q * 1.08, 0.12, -0.28)
        b.fig.add(ball(c, b.r * 0.28, sq=(0.3, 1, 1), sub=2), paint('#4d5a28', 'skin', rough=0.3), 'head', detail=0.5)
    b.done()


@recipe('flicker_frog')
def flicker_frog():
    indigo, cy = paint('#241a6e', 'gem', rough=0.12), paint('#59f4ff', 'glow', emit=1.6)
    b = frog('flicker_frog', '#a08ae0', k=1.35, fat=0.78, r=0.085, slim=0.78, eye='#4cf6ff', glow=2.6, pupil='tall', eye_r=0.38, belly='#d8cff4', rough=0.12, rear=0.14, web=1.25, kind='gem', flare='#59f4ff', height=0.46, motion=dict(cadence=2.6, twitch=0.4),
             dress=lambda b: [b.warts(indigo, 0.02, 0.046, lambda p, n: p[1] > 0.05, sq=0.12), b.warts(cy, 0.0042, 0.06, above(b.k, 0.1), sq=0.4)])
    P = b.P
    b.fig.add(kit.join([kit.aim(ball((0, 0, 0), b.r * s, sq=(1, 0.14, 1.3), sub=2), kit.norm((x, 1, z * 0.3)), P(x, 0.63 - abs(x) * 0.18, z)) for x, z, s in ((0, 0.1, 0.22), (0.3, -0.35, 0.16), (-0.3, -0.35, 0.16), (0.0, 0.72, 0.12))], 'marks'), indigo, 'head', detail=0)
    for i in range(6):  # it is already half elsewhere
        a = i / 6 * 6.283 + 0.4
        c = (math.sin(a) * 0.27, 0.07 + 0.05 * (i % 3), math.cos(a) * 0.27)
        b.fig.ghost(ball(c, 0.017 + 0.006 * (i % 2), sq=(1, 1.3, 1), sub=2), '#7a5cf0', 'base', top='#a8f8ff', alpha=0.45, glow=0.5)
    b.done()


@recipe('thornbrow_frog')
def thornbrow_frog():
    amber, bone = paint('#c0701a', 'skin', rough=0.22), paint('#e8dab4', 'bone', wash=0.8)
    b = frog('thornbrow_frog', '#b01c18', k=1.4, fat=1.05, r=0.112, eye='#ffd23a', pupil='tall', belly='#d89a4a', dress=lambda b: [b.warts(amber, 0.015, 0.042, sq=0.13), b.crest(bone, 0.04, -0.2, 7, long=0.085, r=0.014, back=0.5, rows=(-0.045, 0.0, 0.045)), b.spines(bone, lambda p, n: abs(n[0]) > 0.5 and p[1] > 0.1 * b.k and p[2] < 0.02, long=0.045, r=0.009, gap=0.055, lean=0.8)], flare='#ff6a2a')
    P, r = b.P, b.r
    sp = [spike(P(q * x, y, z), (q * dx, 1, -0.25), r * L, r * 0.13, 6) for q in (-1, 1) for x, y, z, dx, L in ((0.62, 0.86, 0.3, 0.35, 0.95), (0.88, 0.78, 0.08, 0.7, 0.6), (0.4, 0.62, 0.55, 0.1, 0.45), (1.0, 0.1, -0.15, 1.6, 0.5), (1.02, -0.08, 0.15, 1.8, 0.4))]
    b.fig.add(kit.join(sp, 'brows'), bone, 'head', detail=1.0)
    b.done()


@recipe('wartmound_toad')
def wartmound_toad():
    dark, cream = paint('#4a3d22', 'skin', rough=0.4), paint('#d6c294', 'skin', rough=0.3, wash=0.9)
    b = frog('wartmound_toad', '#7a6b40', k=1.55, fat=1.18, r=0.108, eye='#e08a1a', pupil='flat', eye_r=0.26, belly='#c8b888', rough=0.4, slim=1.1, web=0.8, sac=0.3, glow=1.0, dress=lambda b: [b.warts(dark, 0.012, 0.045, sq=0.2), b.warts(None, 0.0125, 0.03, above(b.k, 0.06), sq=0.75, detail=0.9), b.warts(cream, 0.0045, 0.04, above(b.k, 0.08), sq=0.8)], flare='#e8dca0', motion=dict(cadence=1.6))
    P, r = b.P, b.r
    for q in (-1, 1):  # the poison glands
        g = kit.fuse([ball(P(q * 0.88, 0.42, -0.45), r * 0.42, sq=(0.85, 0.7, 1.3)), ball(P(q * 1.0, 0.3, -0.95), r * 0.36, sq=(0.85, 0.7, 1.1))], 0.005, 2)
        b.fig.add(g, cream, 'head', detail=1.0)
        b.fig.add(kit.join([ball(P(q * (0.82 + 0.12 * (i % 3)), 0.66 - 0.05 * (i % 3) - 0.03 * i, -0.2 - 0.14 * i), r * 0.05, sub=2) for i in range(7)], 'pores'), dark, 'head', detail=0)
    b.done()


# ---------------------------------------------------------------- lizards, crocodiles, turtles


def lizard(name, hide, k, **kw):
    return Beast(name, hide, k=k, kind='scale', **{**dict(hip=(0.15, -0.16), withers=(0.155, 0.1), chest=0.078, loin=0.082, rump=0.07, wide=1.15, deep=0.85, x=0.07, sprawl=0.085, fore='lizard', hind='lizard', leg=0.04, shin=0.031, ankle=0.024, feet='claw', foot=0.024), **kw})


@recipe('cragback_monitor')
def cragback_monitor():
    b = lizard('cragback_monitor', '#7a6240', 1.4, height=0.42, base=0.45, chest=0.085, loin=0.092, claw='#1a1410', motion=dict(cadence=1.7, stride=0.45), flare='#e8c070')
    ochre, dark = paint('#b08a4a', 'scale', edge=0.6), paint('#463723', 'scale', edge=0.5)
    b.body(neck=((0.18, 0.17, 0.062), (0.215, 0.24, 0.05)), tail=((0.15, -0.21, 0.056), (0.09, -0.28, 0.046), (0.045, -0.24, 0.036), (0.034, -0.13, 0.026), (0.028, -0.03, 0.017), (0.024, 0.05, 0.004)), tail_x=(0, 0.06, 0.15, 0.22, 0.255, 0.26), dress=[b.scales([b.hide, ochre, dark], 0.0135, pattern=lambda p, n: 2 if math.sin(p[2] * 26 + 2 * math.sin(p[0] * 18)) > 0.55 else 1 if math.sin(p[2] * 60 + p[0] * 45) > 0.4 else 0, lift=0.2, long=1.05), b.warts(None, 0.0075, 0.026, above(b.k, 0.14), sq=0.7)])
    b.head(0.05, 0.02, (0, 0.0, 0.035), long=1.75, wide=0.72, tip=0.5, deep=0.62, drop=0.08, ear=None, eye='#ffb52a', glow=1.8, slit=True, eye_r=0.14, nose=None, teeth=6, fang=0, gape=0.28, tongue='forked', skull=(1.02, 0.72, 1.1))
    b.done()


@recipe('blackwater_alligator')
def blackwater_alligator():
    b = lizard('blackwater_alligator', '#3b3f30', 1.45, height=0.34, base=0.45, hip=(0.12, -0.15), withers=(0.12, 0.09), chest=0.088, loin=0.095, rump=0.08, wide=1.3, deep=0.72, claw='#c8b890', hide_kw=dict(rough=0.35, wash=0.95), motion=dict(cadence=1.5, stride=0.4), flare='#b8c860')
    dark, k = paint('#22251c', 'scale', rough=0.35, edge=0.7), b.k
    scute = paint('#4a4d3a', 'bone', edge=0.7, wash=0.95)
    b.body(neck=((0.115, 0.15, 0.078), (0.112, 0.2, 0.064)), tail=((0.12, -0.2, 0.06), (0.09, -0.27, 0.05), (0.06, -0.27, 0.042), (0.05, -0.17, 0.032), (0.04, -0.06, 0.02), (0.034, 0.03, 0.005)), tail_x=(0, 0.04, 0.14, 0.235, 0.27, 0.27), dress=[b.scales([b.hide, dark], 0.018, lift=0.12, long=1.0)] + [b.crest(scute, 0.13, -0.2, 11, long=0.036, r=0.018, back=0.5, rows=(x,), shape=lambda t: 0.8) for x in (-0.055, -0.02, 0.02, 0.055)])

    def fin(p, d, r, t):
        side = kit.norm((d[2], 0, -d[0]))
        return kit.join([spike(add(p, add(mul(side, e * r * 0.45), (0, r * 0.7, 0))), add((0, 1, 0), mul(d, 0.7)), 0.034 * k * (1.2 - 0.6 * t), 0.012 * k * (1.2 - 0.6 * t), 4) for e in (-1, 1)], 'fin')
    b.fig.add(b.tail_run(fin, 15, 0.05, 0.93), scute, weights=b.near, detail=1.0)
    b.head(0.054, 0.0, (0, 0.0, 0.03), long=2.15, wide=0.8, tip=0.6, deep=0.42, drop=0.1, ear=None, eye='#e8d84a', glow=2.0, slit=True, eye_at=(0.5, 0.55, 0.55), eye_r=0.16, nose=None, teeth=9, fang=0.34, gape=0.34, skull=(1.1, 0.6, 1.0), brow=1.3, tooth='#e8dcb4')
    P, r = b.P, b.r
    b.fig.add(kit.join([ball(P(q * 0.2, 0.18, 2.35), r * 0.17, sub=2) for q in (-1, 1)], 'nostrils'), b.hide, 'head', detail=0.5)
    b.done()


def turtle(name, hide, k, shell_mat, size, rim=None, peaks=None, head_r=0.07, head_kw=None, spikes=None, **kw):
    b = Beast(name, hide, k=k, kind='scale', **{**dict(hip=(0.135, -0.13), withers=(0.14, 0.09), chest=0.09, loin=0.1, rump=0.085, wide=1.2, deep=0.7, x=0.1, sprawl=0.05, fore='lizard', hind='lizard', leg=0.05, shin=0.042, ankle=0.036, feet='claw', foot=0.034, toe=0.8, claw='#1c1712'), **kw})
    grain = paint('#2c2f22', 'scale', edge=0.5)
    b.body(neck=((0.15, 0.17, 0.07), (0.17, 0.235, 0.055)), tail=((0.13, -0.22, 0.04), (0.08, -0.3, 0.028), (0.04, -0.33, 0.014), (0.03, -0.36, 0.003)), dress=[b.scales([b.hide, grain], 0.02, lift=0.18, long=1.0)])
    from families.creepers import shell
    S, tree = shell(b.fig, shell_mat, c=b.S(0, 0.155, -0.03), size=tuple(x * k for x in size), rim=rim, peaks=peaks, noise=0.005)
    b.fig.add(b.tail_run(lambda p, d, r, t: spike(add(p, (0, r * 0.8, 0)), add((0, 1, 0), mul(d, 0.7)), 0.035 * k * (1.1 - 0.6 * t), 0.011 * k, 5), 6, 0.05, 0.85), rim or shell_mat, weights=b.near, detail=0.8)
    fig, r = b.fig, head_r * k
    P = place(add(b.at, b.S(0, 0.008, 0.035)), r, 0.06)
    b.P, b.r = P, r
    h = fig.skin('head', b.hide, voxel=0.0045, relax=2, detail=2.0, weight_passes=0)
    h.add(ball(P(0, 0.05, 0), r, sq=(1.05, 0.78, 1.15)), 'head')
    h.add(ball(P(0, -0.05, 0.62), r * 0.72, sq=(1.05, 0.82, 1.0)), 'head')
    for q in (-1, 1):
        h.add(ball(P(q * 0.6, -0.1, 0.05), r * 0.5), 'head')
        h.add(tube([P(q * 0.5, 0.42, 0.95), P(q * 0.68, 0.52, 0.55), P(q * 0.7, 0.4, 0.1)], [r * 0.12, r * 0.18, r * 0.1], seg=8), 'head')
        fig.add(ball(P(q * 0.62, 0.24, 0.72), r * 0.17, sub=2), paint((head_kw or {}).get('eye', '#ffc23a'), 'glow', emit=2.0), 'head', detail=0.9)
        fig.add(ball(P(q * 0.735, 0.26, 0.78), r * 0.085, sq=(0.5, 1.2, 0.5), sub=2), paint('#070505', 'paint'), 'head', detail=0.4)
    horn = paint((head_kw or {}).get('beak', '#8a7a52'), 'bone', wash=0.95)
    fig.add(tube([P(0, 0.12, 0.85), P(0, 0.1, 1.3), P(0, -0.22, 1.58), P(0, -0.62, 1.5)], [r * 0.58, r * 0.44, r * 0.25, r * 0.02], seg=14, samples=5), horn, 'head', detail=1.3)
    jaw = kit.fuse([limb(P(0, -0.5, 0.05), P(0, -0.78, 0.85), r * 0.55, r * 0.42, sq=0.5, hint=(0, 1, 0))], 0.0045, 1)
    fig.add(jaw, b.hide, 'jaw', detail=1.1)
    fig.add(tube([P(0, -0.72, 0.62), P(0, -0.78, 1.1), P(0, -0.55, 1.36)], [r * 0.42, r * 0.33, r * 0.03], seg=12, sq=0.6, samples=4, hint=(0, 1, 0)), horn, 'jaw', detail=0.9)
    fig.add(ball(P(0, -0.38, 0.55), r * 0.5, sq=(1, 0.5, 1.4)), paint('#7a3038', 'skin'), 'head', detail=0.4)
    return b, S, tree


@recipe('mossjaw_turtle')
def mossjaw_turtle():
    sh, moss = paint('#4c4a32', 'stone', wash=1.0, edge=0.6), paint('#6a7d34', 'fur', edge=0.6)
    b, S, tree = turtle('mossjaw_turtle', '#5d6248', 1.4, sh, (0.17, 0.115, 0.195), height=0.42, base=0.43, motion=dict(cadence=1.2, stride=0.32, heavy=0.5), flare='#b8c860')
    out = []
    for i in range(46):
        a, t = b.rnd.uniform(0, 6.283), b.rnd.uniform(0.05, 0.95)
        hit = surface.nearest(tree, S(a, t))
        if math.sin(a * 2 + t * 5) > -0.2:
            out.append(kit.aim(ball((0, 0, 0), b.rnd.uniform(0.012, 0.024), sq=(1, 0.45, 1), sub=2), hit[1], add(hit[0], mul(hit[1], 0.006))))
    b.fig.add(kit.join(out, 'moss'), moss, 'torso', detail=1.0)
    b.done()


@recipe('cragshell_colossus')
def cragshell_colossus():
    sh = paint('#45413c', 'stone', wash=1.0, edge=0.8)
    b, S, tree = turtle('cragshell_colossus', '#4a4c42', 1.72, sh, (0.165, 0.135, 0.185), height=0.62, base=0.45, tris=8300, peaks=0.03, head_r=0.078, head_kw=dict(eye='#ff9a2a', beak='#6a5c40'), leg=0.056, shin=0.048, motion=dict(cadence=1.0, stride=0.28, heavy=0.7), flare='#ffb060')
    k, out = b.k, []
    for x, n, hi in ((0, 6, 0.1), (-0.085, 5, 0.075), (0.085, 5, 0.075)):  # three ranges of crags
        for i in range(n):
            z = -0.03 + 0.15 - 0.3 * i / (n - 1)
            hit = surface.cast(tree, b.S(x, 1, z), (0, -1, 0))
            if hit:
                L = hi * k * (0.7 + 0.45 * math.sin((i + 0.6) / n * math.pi))
                o = lathe([(0, L), (L * 0.16, L * 0.72), (L * 0.48, L * 0.2), (L * 0.6, -0.012), (0, -0.014)], seg=5)
                kit.shade_flat(o)
                out.append(kit.aim(o, kit.norm(add(hit[1], (0, 0.5, -0.5))), hit[0]))
    b.fig.add(kit.join(out, 'crags'), sh, 'torso', detail=1.6)
    b.done()


# ---------------------------------------------------------------- slugs and snails


def slug_bones(fig, y, L):
    fig.bone('hips', None, (0, 0.03, -0.05), (0, 0.07, 0.02))
    fig.bone('torso', 'hips', (0, 0.07, 0.06), (0, y * 0.5, L * 0.55))
    fig.bone('neck1', 'torso', (0, y * 0.5, L * 0.55), (0, y * 0.85, L * 0.75))
    fig.bone('head', 'neck1', (0, y * 0.85, L * 0.75), (0, y, L))
    fig.bone('jaw', 'head', (0, y * 0.8, L * 0.85), (0, y * 0.75, L * 1.05))
    fig.bone('tail1', 'hips', (0, 0.03, -L * 0.5), (0, 0.02, -L * 1.1))
    fig.socket('jaw', (0, y * 0.85, L * 1.12))


def slug(name, hide, spots, frill, k=1.0, height=0.4, base=0.42, eye='#1a120c', stalk=0.1, back=None, flare='#c8f060', glow=0.0, y=0.21, wide=1.0, wet=0.12, coil=1.0):
    """A slug's body, its head raised, eyes on stalks. back(fig, tree) dresses the back."""
    fig = Figure(name, height=height, base_r=base, tris=8000, motion=dict(plan='serpent', cadence=1.0, heavy=0.4, flare=flare))
    plinth(fig, 'monster')
    L = 0.25 * k
    slug_bones(fig, y * k, L)
    S = lambda *p: tuple(c * k for c in p)
    m = paint(hide, 'skin', rough=wet, wash=0.8, edge=0.4, vary=0.14)
    pts = [S(0.05, 0.012, -0.37), S(0.02, 0.05, -0.27), S(0, 0.085, -0.13), S(0, 0.095, 0.0), S(0, 0.105, 0.1), S(0, 0.15, 0.17), S(0, y, 0.225), S(0, y + 0.002, 0.275)]
    rad = [0.006 * k] + [c * k * wide for c in (0.055, 0.088, 0.096, 0.088, 0.07, 0.06, 0.04)]
    o, path, radius = serpent.body_tube(pts, rad, samples=8, seg=30)
    kit.deform(o, lambda p: (p[0], max(0.004, p[1]), p[2]))
    w = serpent.along(path, [(0, 'tail1'), (0.12, 'tail1'), (0.3, 'hips'), (0.5, 'hips'), (0.62, 'torso'), (0.72, 'torso'), (0.82, 'neck1'), (0.92, 'head'), (1.0, 'head')])
    kit.noise_displace(o, 0.004 * k, 0.03 * k, seed=2)
    tree = surface.bvh(o)
    import random
    rnd = random.Random(4)
    sp = [kit.aim(ball((0, 0, 0), k * rnd.uniform(0.006, 0.018), sq=(1, 0.14, rnd.uniform(0.8, 1.6)), sub=2), n, p) for p, n in surface.spread(o, 0.03 * k, rnd, lambda p, n: n[1] > -0.3)]
    fig.add(kit.join(sp, 'spots'), paint(spots, 'skin', rough=wet), weights=w, detail=0)
    fig.add(o, m, weights=w, detail=2.4)
    foot = []
    for q in (-1, 1):  # the ruffled edge of its foot
        fn = lambda u, v, q=q: (lambda c, r: (c[0] + q * (r * 0.75 + v * 0.036 * k), 0.006 + (0.014 + 0.012 * math.sin(u * 60)) * k * v + 0.02 * k * (1 - v), c[2]))(path[int(4 + u * (len(path) * 0.66))], radius(int(4 + u * (len(path) * 0.66))))
        foot.append(sheet(fn, 60, 4, 0.006 * k))
    fig.add(kit.join(foot, 'foot'), paint(frill, 'skin', rough=wet), weights=w, detail=1.0)
    hd = S(0, y, 0.275)
    for q in (-1, 1):
        for x, dy, dz, r0, e in ((0.03, stalk, 0.03, 0.013, True), (0.022, -0.012, 0.055, 0.009, False)):
            a = add(hd, S(q * x, 0.012 if e else -0.02, 0))
            t = add(a, S(q * 0.028, dy, dz))
            fig.add(tube([a, add(lerp(a, t, 0.55), S(q * -0.004, 0, 0.008)), t], [r0 * 1.5 * k, r0 * k, r0 * 0.85 * k], seg=10), m, 'head', detail=0.8)
            fig.add(ball(t, r0 * 1.45 * k, sub=2), paint(eye, 'glow' if glow else 'gem', rough=0.05, emit=glow) if e else m, 'head', detail=0.6)
    fig.add(ball(add(hd, S(0, -0.018, 0.02)), 0.024 * k, sq=(1.2, 0.7, 0.8)), paint('#5a2a24', 'skin', rough=0.2), 'jaw', detail=0.6)
    if back:
        back(fig, tree, path, radius, w, S)
    pool = lathe([(0, 0.005), (0.3, 0.005), (0.36, 0.001)], seg=50)
    kit.deform(pool, lambda p: (p[0] * 0.62 * (1 + 0.12 * math.sin(math.atan2(p[0], p[2]) * 5)), p[1], p[2]))
    fig.add(pool, paint('#8f9a6a', 'gem', rough=0.08), 'base', detail=0.5)
    return fig


@recipe('spitgland_slug')
def spitgland_slug():
    def sacs(fig, tree, path, radius, w, S):
        green, tip = paint('#c8dc4a', 'gem', rough=0.1, emit=0.25), paint('#eef8a0', 'glow', emit=1.0)
        g, t = [], []
        for i in range(6):
            for q in ((0,) if i % 2 else (-1, 1)):
                z = 0.12 - i * 0.055
                hit = surface.cast(tree, S(q * 0.042, 1, z), (0, -1, 0))
                if hit:
                    r = 0.034 - 0.003 * abs(i - 2)
                    g.append(ball(hit[0], S(r)[0], sq=(1, 0.95, 1.1)))
                    t.append(ball(add(hit[0], S(0, r * 0.92, 0)), S(0.0075)[0], sub=2))
        fig.add(kit.join(g, 'sacs'), green, weights=w, detail=1.5)
        fig.add(kit.join(t, 'pores'), tip, weights=w, detail=0.4)
    slug('spitgland_slug', '#a8b86a', '#5f7a2c', '#d8d068', 1.15, height=0.38, back=sacs).finish()


@recipe('drowsy_snail')
def drowsy_snail():
    def house(fig, tree, path, radius, w, S):
        slate, brown = paint('#6a6d72', 'stone', wash=1.0, edge=0.7), paint('#7a5a3a', 'stone', wash=0.95, edge=0.5)
        n = 150
        whorl, rad = [], []
        for i in range(n):
            t = i / (n - 1)
            a = 1.0 + t * 2.85 * 2 * math.pi
            R = 0.018 + 0.142 * t ** 1.35
            whorl.append(S(-0.16 * (1 - t) + 0.012, 0.262 + math.sin(-a) * R, -0.05 + math.cos(a) * R))
            rad.append(S(0.016 + 0.082 * t ** 1.25)[0])
        fig.add(tube(whorl, rad, seg=18, samples=1), slate, 'hips', detail=2.4)
        ribs = []
        for i in range(8, n - 2, 3):
            d = kit.norm(kit.sub(whorl[i + 1], whorl[i - 1]))
            ribs.append(kit.aim(ring((0, 0, 0), rad[i] * 0.985, rad[i] * 0.055, seg=18, rseg=5), d, whorl[i]))
        fig.add(kit.join(ribs[::2], 'ribs'), slate, 'hips', detail=0)
        fig.add(kit.join(ribs[1::2], 'bands'), brown, 'hips', detail=0)
        d = kit.norm(kit.sub(whorl[-1], whorl[-3]))
        fig.add(kit.aim(ring((0, 0, 0), rad[-1] * 1.02, 0.013, seg=26), d, whorl[-1]), brown, 'hips', detail=0.8)
        fig.add(kit.join([kit.shade_flat(spike(add(whorl[i], mul(kit.norm(kit.sub(whorl[i], S(0, 0.262, -0.05))), rad[i] * 0.9)), kit.sub(whorl[i], S(0, 0.262, -0.05)), rad[i] * 0.42, rad[i] * 0.2, 5)) for i in range(n - 48, n - 6, 7)], 'knobs'), slate, 'hips', detail=0.7)
    slug('drowsy_snail', '#8b9aa6', '#5c6a78', '#a8b4bc', 1.18, height=0.6, base=0.43, stalk=0.12, back=house, y=0.2, flare='#b8c8e8').finish()


# ---------------------------------------------------------------- snakes


def scl(c, **kw):
    return paint(c, 'scale', **{**dict(wash=0.65, edge=0.45), **kw})


@recipe('cottonjaw_viper')
def cottonjaw_viper():
    band = lambda row, a: 1 if row % 16 < 5 else (2 if row % 16 in (5, 15) else 0)
    f = snake('cottonjaw_viper', [scl('#4a4530', rough=0.22), scl('#2a2a26', rough=0.22), scl('#73746a', rough=0.25)], band, belly='#a89c7c', eye='#e8c83a', thick=1.35, rise=0.3, head=0.047, base=0.37, open_=0.95, inside='#f0d8d2', R0=0.25, brow=1.1, flare='#f4e0dc')
    f.finish()


@recipe('coffinhead_mamba')
def coffinhead_mamba():
    f = snake('coffinhead_mamba', [scl('#3b3f36', rough=0.2), scl('#2a2d27', rough=0.2)], lambda row, a: 1 if abs(a) < 0.5 else 0, belly='#7a7c6c', eye='#d8d8c8', thick=0.72, rise=0.6, head=0.041, height=0.68, base=0.3, turns=2.6, R0=0.2, open_=0.85, inside='#0a090c', flat=0.86, lean=0.03, flare='#a8b0a0', motion=dict(cadence=1.9))
    P, r = f.P, f.r
    f.add(kit.shade_flat(kit.fuse([ball(P(0, 0.42, 0.75), r * 0.85, sq=(0.95, 0.35, 1.3)), ball(P(0, 0.34, 1.7), r * 0.55, sq=(0.95, 0.35, 1.2))], 0.003, 1)), scl('#33372f', rough=0.2), 'head', detail=1.0)
    f.finish()


@recipe('ringspot_anaconda')
def ringspot_anaconda():
    def spots(row, a):
        c = (row % 9) - 4
        for m in (-0.72, 0.72):
            d = ((a - m) / 0.46) ** 2 + (c / 3.2) ** 2
            if d < 0.45:
                return 1
            if d < 1.0:
                return 2
        return 0
    f = snake('ringspot_anaconda', [scl('#5a6a2c', rough=0.24), scl('#14160e', rough=0.24), scl('#a08a3a', rough=0.3)], spots, belly='#c2ae68', eye='#e8a02a', thick=1.85, rise=0.36, head=0.066, height=0.5, base=0.45, turns=2.0, R0=0.32, scale=0.018, open_=0.3, flat=0.62, flare='#b8c84a', tris=8300)
    f.finish()


@recipe('bandtail_sea_snake')
def bandtail_sea_snake():
    f = snake('bandtail_sea_snake', [scl('#1f74c8', rough=0.15), scl('#ece4cc', rough=0.18)], lambda row, a: (row // 5) % 2, belly='#e6dcc0', eye='#ffd23a', thick=0.95, rise=0.4, head=0.036, base=0.38, open_=0.18, brow=0.7, R0=0.23, flare='#6ac8ff')
    e, c = f.path[0], f.path[24]
    d = kit.norm(kit.sub(e, c))
    m, m2 = scl('#1f74c8', rough=0.15), scl('#ece4cc', rough=0.18)
    for i in range(4):  # the oar at the end of its tail
        fn = lambda u, v, i=i: add(add(c, mul(d, 0.02 + (i + u) * 0.042)), (0, 0.045 + (v - 0.5) * 0.15 * math.sin(((i + u) / 4 * 0.86 + 0.14) * math.pi) ** 0.6, 0))
        f.add(sheet(fn, 5, 9, 0.009), m2 if i % 2 else m, 'tail1', detail=1.0)
    f.finish()


@recipe('sapphire_warden')
def sapphire_warden():
    gold = paint('gold', 'metal', rough=0.26)
    chev = lambda row, a: 1 if (row + int(abs(a) * 5)) % 13 < 3 else 0
    f = snake('sapphire_warden', [scl('#1a48b8', rough=0.16, edge=0.7), paint('#e0ac40', 'metal', rough=0.28)], chev, belly='#d8b862', eye='#a8f4ff', thick=1.15, rise=0.52, head=0.045, height=0.84, base=0.4, turns=2.1, R0=0.25, open_=0.2, scale=0.016, flare='#7ac8ff', tris=8300, brow=1.3)
    P, r = f.P, f.r
    for s, q in (('L', 1), ('R', -1)):
        wings.feathered(f, s, add(f.up[2], (q * 0.02, 0.02, -0.015)), 0.82, (paint('#1c3f9c', 'cloth', edge=0.7), gold, paint('#3a78e0', 'cloth', edge=0.7)), 'raised', parent='torso', arm=0.02, n=(7, 7), long=0.3)
    crest = [tube([P(x * 0.5, 0.5, 0.6 - 0.2 * abs(x)), P(x * 1.0, 1.3, -0.1), P(x * 1.25, 2.1 - 0.35 * abs(x), -0.9)], [r * 0.18, r * 0.22, r * 0.02], seg=7, sq=0.4) for x in (-1.6, -0.8, 0, 0.8, 1.6)]
    f.add(kit.join(crest, 'crest'), gold, 'head', detail=1.4)
    f.add(kit.join([kit.aim(ring((0, 0, 0), f.radius(i) * 1.07, 0.007, seg=20, flat=2.0), kit.norm(kit.sub(f.path[i + 1], f.path[i - 1])), f.path[i]) for i in (len(f.path) - 8, len(f.path) - 14)], 'collars'), gold, 'neck1', detail=0.8)
    f.finish()


@recipe('sparkfin_serpent')
def sparkfin_serpent():
    def bolt(row, a):
        z = abs((row % 10) - 5) / 5 * 1.1 - 0.55
        return 1 if abs(a - z) < 0.2 else 2 if abs(a) > 1.3 else 0
    f = snake('sparkfin_serpent', [scl('#0f4a5e', rough=0.16), paint('#9af8ff', 'glow', emit=1.8), scl('#1c86c8', rough=0.18)], bolt, belly='#6fb8c0', eye='#fff27a', thick=0.95, rise=0.46, head=0.04, height=0.6, base=0.36, open_=0.4, brow=1.3, flare='#7af4ff', motion=dict(cadence=1.8))
    P, r = f.P, f.r
    fin, ray = paint('#2ab0e8', 'gem', rough=0.15, emit=0.25), paint('#e8f27a', 'glow', emit=1.6)
    for q in (-1, 1):
        for y0, y1, L in ((0.3, 1.0, 1.0), (0.0, 0.1, 1.15), (-0.2, -0.7, 0.85)):
            fn = lambda u, v, q=q, y0=y0, y1=y1, L=L: P(q * (0.75 + 1.25 * u * L), y0 + (y1 - y0) * u + (v - 0.5) * 0.55 * (1 - u), 0.35 - 1.9 * u * L - 0.25 * v)
            f.add(sheet(fn, 8, 4, r * 0.08), fin, 'head', detail=0.8)
            f.add(tube([fn(0, 0.5), fn(0.5, 0.4), fn(1, 0.5)], [r * 0.09, r * 0.07, r * 0.01], seg=5), ray, 'head', detail=0.4)
    n = len(f.path)
    sail = []
    for i in range(int(n * f.m) + 3, n - 6, 3):
        p, d = f.path[i], kit.norm(kit.sub(f.path[i + 1], f.path[i - 1]))
        back = kit.norm(kit.sub((0, 0.25, -1), mul(d, d[1] * 0.25 - d[2])))
        sail.append(tube([add(p, mul(back, f.radius(i) * 0.8)), add(add(p, mul(back, f.radius(i) + 0.034)), mul(d, -0.014))], [0.012, 0.001], seg=5, sq=0.3))
    f.add(kit.join(sail, 'sail'), fin, weights=f.w, detail=1.2)
    f.finish()


# ---------------------------------------------------------------- crab, beetle, kraken


@recipe('phantom_crab')
def phantom_crab():
    fig, S, J = scuttler('phantom_crab', 1.02, height=0.44, body_y=0.19, legs={1: (0.07, 0.15, 0.25, 0.25, 0.1, 0.29), 2: (0.03, 0.06, 0.09, 0.35, 0.12, 0.32), 3: (-0.02, -0.05, -0.08, 0.36, 0.12, 0.32), 4: (-0.07, -0.15, -0.24, 0.28, 0.1, 0.29)}, flare='#a8ecff', plan='scorpion')
    ice, bone = paint('#9fd0e0', 'gem', rough=0.2, edge=0.8, wash=0.8, emit=0.12), paint('#dceef0', 'bone', wash=0.8, edge=0.7)
    core = paint('#7af0ff', 'glow', emit=2.2)
    for i in range(1, 5):
        for s in 'LR':
            scuttler_leg(fig, J, i, s, ice, r=0.0165, tip=bone, spur=1.4)
    dome = lathe([(0, 0.105), (0.07, 0.095), (0.13, 0.058), (0.158, 0.008), (0.15, -0.02), (0.08, -0.05), (0, -0.06)], seg=11)
    kit.shade_flat(dome)
    kit.transform(dome, scale=(1.08, 1, 0.92), at=S(0, 0.195, 0.0))
    fig.ghost(dome, '#7fb8d0', 'torso', top='#e4faff', alpha=0.55, glow=0.18, flat=True)
    fig.add(ball(S(0, 0.2, 0.0), 0.075, sq=(1.3, 0.6, 1)), core, 'torso', detail=0.8)
    ribs = [tube([S(q * 0.02, 0.29, z), S(q * 0.1, 0.262, z * 1.1), S(q * 0.158, 0.2, z * 1.2)], [0.006, 0.0075, 0.003], seg=6) for q in (-1, 1) for z in (-0.08, -0.04, 0.0, 0.04, 0.08)]
    fig.add(kit.join(ribs + [tube([S(0, 0.262, 0.12), S(0, 0.304, 0.0), S(0, 0.262, -0.12)], [0.004, 0.009, 0.004], seg=6)], 'ribs'), bone, 'torso', detail=1.0)
    fig.add(kit.join([spike(S(math.sin(a) * 0.165, 0.2, math.cos(a) * 0.14), (math.sin(a), 0.25, math.cos(a)), 0.045, 0.012, 5) for a in [i / 14 * 6.283 + 0.2 for i in range(14)]], 'thorns'), bone, 'torso', detail=0.9)
    for q in (-1, 1):
        t = S(q * 0.05, 0.29, 0.165)
        fig.add(tube([S(q * 0.035, 0.215, 0.13), S(q * 0.045, 0.255, 0.155), t], [0.011, 0.008, 0.008], seg=8), ice, 'head', detail=0.6)
        fig.add(ball(t, 0.0165, sub=2), core, 'head', detail=0.6)
        fig.add(tube([S(q * 0.02, 0.165, 0.14), S(q * 0.03, 0.14, 0.165), S(q * 0.012, 0.118, 0.165)], [0.012, 0.01, 0.002], seg=7), bone, 'head', detail=0.5)
    for s, q, c in (('L', 1, 1.5), ('R', -1, 0.9)):  # one claw far larger than the other
        a, m, w = S(q * 0.1, 0.18, 0.1), S(q * 0.2, 0.2, 0.16), S(q * 0.19, 0.2, 0.225)
        fig.bone('claw' + s, 'torso', a, w)
        fig.add(kit.fuse([ball(a, 0.024), limb(a, m, 0.022, 0.026), ball(m, 0.028), limb(m, w, 0.024, 0.024)], 0.0045, 1), ice, 'claw' + s, detail=0.8)
        H = lambda x, y, z: add(w, S(q * x * c, y * c, z * c))
        fig.add(kit.fuse([ball(H(0, 0.002, 0.045), 0.05 * c, sq=(1, 0.7, 1.15)), tube([H(0.022, 0, 0.07), H(0.036, 0, 0.12), H(0.012, 0, 0.175)], [0.027 * c, 0.02 * c, 0.002], seg=10, sq=0.8)], 0.0045, 1), ice, 'claw' + s, detail=1.4)
        fig.bone('pinch' + s, 'claw' + s, H(-0.02, 0, 0.075), H(-0.03, 0, 0.17))
        fig.add(tube([H(-0.018, 0, 0.065), H(-0.046, 0, 0.115), H(-0.014, 0, 0.172)], [0.024 * c, 0.017 * c, 0.002], seg=10, sq=0.8), ice, 'pinch' + s, detail=0.8)
        fig.add(kit.join([spike(H(0.02 - i * 0.002, 0.0, 0.095 + 0.022 * i), (-q, 0, 0), 0.014 * c, 0.007 * c, 5) for i in range(4)], 'teeth'), bone, 'claw' + s, detail=0.5)
        fig.add(kit.join([spike(H(x, 0.028, z), (q * x * 5, 1, -0.2), 0.026 * c, 0.008 * c, 5) for x, z in ((0.0, 0.02), (0.022, 0.05), (-0.01, 0.06))], 'spurs'), bone, 'claw' + s, detail=0.5)
        fig.ghost(tube([H(0, 0.02, 0.02), H(0.03, 0.06, -0.03), H(0.0, 0.1, -0.08), H(0.04, 0.12, -0.13)], [0.012, 0.022 * c, 0.016 * c, 0.002], seg=8, samples=5), '#bfeaf4', 'claw' + s, top='#f0ffff', alpha=0.3, glow=0.2)
    fig.finish()


@recipe('cairn_beetle')
def cairn_beetle():
    from families.creepers import shell
    fig, S, J = scuttler('cairn_beetle', 1.05, height=0.5, body_y=0.13, legs={1: (0.09, 0.17, 0.25, 0.25, 0.1, 0.19), 2: (0.03, 0.04, 0.06, 0.34, 0.13, 0.2), 3: (-0.04, -0.06, -0.09, 0.34, 0.13, 0.2), 4: (-0.1, -0.18, -0.26, 0.27, 0.11, 0.19)}, motion=dict(cadence=1.4, heavy=0.6), flare='#e0c080')
    bronze, rock = paint('#6a4a26', 'metal', rough=0.36, wash=0.95), paint('#75736c', 'stone', wash=1.0, edge=0.8, vary=0.12)
    moss = paint('#6b8036', 'fur', edge=0.6)
    for i in range(1, 5):
        for s in 'LR':
            scuttler_leg(fig, J, i, s, bronze, r=0.027, spur=1.1)
    fig.add(ball(S(0, 0.12, -0.02), 0.15, sq=(1.0, 0.45, 1.3)), paint('#2a2018', 'leather'), 'torso', detail=0.6)
    dome = ball(S(0, 0.17, -0.05), 0.2, sq=(1.0, 1.08, 1.18), sub=5)
    kit.deform(dome, lambda p: (p[0], max(p[1], 0.125 + 0.02 * math.sin(p[2] * 30)), p[2]))
    kit.noise_displace(dome, 0.026, 0.12, seed=8)
    kit.noise_displace(dome, 0.008, 0.03, seed=3)
    tree = surface.bvh(dome)
    surface.groove(dome, [surface.nearest(tree, S(0.006 * math.sin(i), 0.5, 0.15 - i * 0.03))[0] for i in range(14)], 0.012, 0.012)
    for q in (-1, 1):
        for z0 in (0.05, -0.09):
            surface.groove(dome, [surface.nearest(tree, S(q * (0.02 + i * 0.03), 0.42 - i * 0.03, z0 + 0.02 * math.sin(i * 1.7)))[0] for i in range(8)], 0.009, 0.008)
    import random
    rnd = random.Random(3)
    fig.add(dome, rock, 'torso', detail=2.6)
    fig.add(kit.join([kit.aim(ball((0, 0, 0), rnd.uniform(0.01, 0.026), sq=(1, 0.45, 1), sub=2), n, add(p, mul(n, 0.004))) for p, n in surface.spread(dome, 0.034, rnd, lambda p, n: n[1] > 0.45 and math.sin(p[0] * 22 + 1) * math.sin(p[2] * 17) > 0.1)], 'moss'), moss, 'torso', detail=1.0)
    fig.add(kit.join([kit.shade_flat(ball(add(p, mul(n, 0.002)), rnd.uniform(0.014, 0.03), sq=(1, 0.8, 1.2), sub=1)) for p, n in surface.spread(dome, 0.1, rnd, lambda p, n: n[1] > 0.2)], 'stones'), rock, 'torso', detail=0.9)
    head = kit.fuse([ball(S(0, 0.135, 0.19), 0.082, sq=(1.15, 0.72, 0.8)), ball(S(0, 0.13, 0.245), 0.055, sq=(1.2, 0.65, 0.9))], 0.005, 2)
    fig.add(head, bronze, 'head', detail=1.4)
    for q in (-1, 1):
        fig.add(tube([S(q * 0.045, 0.115, 0.265), S(q * 0.092, 0.115, 0.32), S(q * 0.075, 0.12, 0.375), S(q * 0.022, 0.125, 0.395)], [0.026, 0.025, 0.018, 0.002], seg=10, sq=0.75), bronze, 'head', detail=1.1)
        fig.add(kit.join([spike(S(q * (0.07 - 0.004 * i), 0.118, 0.315 + 0.026 * i), (-q, 0, 0.1), 0.02, 0.009, 5) for i in range(3)], 'teeth'), bronze, 'head', detail=0.5)
        fig.add(ball(S(q * 0.066, 0.165, 0.245), 0.0125, sub=2), paint('#ffb52a', 'glow', emit=2.2), 'head', detail=0.6)
        fig.add(tube([S(q * 0.03, 0.17, 0.26), S(q * 0.07, 0.235, 0.32), S(q * 0.12, 0.24, 0.36)], [0.006, 0.005, 0.007], seg=6), bronze, 'head', detail=0.5)
    fig.add(tube([S(0, 0.17, 0.235), S(0, 0.225, 0.275), S(0, 0.275, 0.262)], [0.02, 0.013, 0.001], seg=8), bronze, 'head', detail=0.7)
    fig.finish()


@recipe('redmantle_kraken')
def redmantle_kraken():
    kraken('redmantle_kraken', 1.02).finish()
