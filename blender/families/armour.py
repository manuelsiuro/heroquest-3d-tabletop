"""Body armour on an unseen torso."""

import math
import random

from lib import kit, surface
from lib.kit import add, ball, box, lathe, lerp, limb, ring, sheet, tube
from lib.mats import paint

from .shapes import rivets


def torso_shell(sq=0.66):
    prof = [(0.082, 0.52), (0.1, 0.505), (0.155, 0.47), (0.178, 0.4), (0.168, 0.31), (0.146, 0.215), (0.15, 0.13), (0.168, 0.04), (0.172, 0.0)]
    o = lathe(prof, seg=64, sq=sq, name='shell')
    kit.solidify(o, 0.012)
    kit.subdiv(o, 1)
    return o


def scale_cuirass(it, colors, rim='#1d1614', glow=None, size=0.036, jag=0.55, seed=5, pauldrons=True, kind='scale', rough=None, long=1.3, wash=1.0, edge=0.25, vary=0.12, emit=0.0, rim_kind='stone'):
    """Overlapping scales over a leather shell. The large ones at the shoulders and hem are real triangles; the field
    is baked onto the shell. colors: one or more scale colours, mixed at random and darker towards the hem."""
    rnd = random.Random(seed)
    under = paint(rim, 'leather', edge=0.3)
    shell = torso_shell()
    it.add(shell, under, 2.2)
    mats = [paint(c, kind, wash=wash, edge=edge, vary=vary, rough=rough, emit=emit) for c in colors]
    char = []  # every scale lies on a slightly longer charred one, which shows as its rim
    groups = [[] for _ in mats]
    tree = surface.bvh(shell)

    def lay(y, n, off, s, lift, out, under=0.0012):
        for i in range(n):
            a = (i + off) / n * 2 * math.pi
            hit = surface.cast(tree, (math.sin(a) * 0.5, y, math.cos(a) * 0.5), (-math.sin(a), 0, -math.cos(a)))
            if not hit:
                continue
            p, nn = hit
            w = s * rnd.uniform(0.92, 1.12)
            down = kit.norm(kit.sub((0, -1, 0), kit.mul(nn, -nn[1])))
            char.append(surface.scale_plate(add(p, kit.mul(nn, -under)), nn, down, w * 1.12, w * (long + 0.12), lift))
            out[rnd.choices(range(len(mats)), weights=range(len(mats) + 1, 1, -1))[0]].append(surface.scale_plate(p, nn, down, w, w * long, lift))

    rows = 13
    for r in range(rows):
        y = 0.485 - r * 0.037
        lay(y, 27 if r else 20, 0.5 * (r % 2), size, 0.12, groups)
    for g, m in zip(groups, mats):
        if g:
            it.add(kit.join(g, 'scales'), m, 0)
    it.add(kit.join(char, 'rims'), paint(rim, rim_kind, edge=0.35), 0)
    char = []
    big = [[] for _ in mats]
    lay(0.035, 21, 0.25, size * 1.45, jag, big, 0.007)
    if pauldrons:
        for k in (-1, 1):
            for row in range(4):
                for j in range(5 - row // 2):
                    f = (j - (4 - row // 2) / 2) * 0.5
                    n = kit.norm((k * (0.55 + row * 0.22), 0.95 - row * 0.32, f * 0.9))
                    c = add((k * 0.145, 0.425, 0), (n[0] * 0.075, n[1] * 0.075, n[2] * 0.09))
                    d = kit.norm((k * 0.8, -0.75 - row * 0.15, f * 0.4))
                    w = 0.052 - row * 0.003
                    char.append(surface.scale_plate(add(c, kit.mul(n, -0.007)), n, d, w * 1.1, w * 1.5, jag))
                    big[rnd.randrange(len(mats))].append(surface.scale_plate(c, n, d, w, w * 1.35, jag))
            it.add(kit.ball((k * 0.15, 0.425, 0), 0.07, sq=(1.05, 0.95, 1.2), sub=3), under, 0.9)
    for g, m in zip(big, mats):
        if g:
            it.add(kit.join(g, 'bigscales'), m, 1.5)
    it.add(kit.join(char, 'bigrims'), paint(rim, rim_kind, edge=0.35), 1.0)
    if glow:
        lines = []
        for i in range(16):
            a = rnd.uniform(0, 2 * math.pi)
            y = rnd.uniform(0.1, 0.44)
            line = []
            for j in range(4):
                aa, yy = a + j * 0.11, y + (0.018 if j % 2 else -0.018)
                line.append((math.sin(aa) * 0.19, yy, math.cos(aa) * 0.125))
            lines.append(line)
        it.add(surface.veins(shell, lines, r=0.006, cut=False), paint(glow, 'glow', emit=2.0), 0)
    it.add(ring((0, 0.522, 0), 0.09, 0.014, sq=0.72, seg=40, flat=1.3), under, 0.8)
    return shell


# ---------------------------------------------------------------- pieces for the same torso


def around(a, y, r=0.17, sq=0.66):
    """A point beside the torso: a = 0 in front, going to the wearer's left."""
    return (math.sin(a) * r, y, math.cos(a) * r * sq)


def on_shell(shell, a, y, off=0.0):
    p, n = surface.cast(surface.bvh(shell), around(a, y, 0.5, 1), kit.mul(around(a, 0, 1, 1), -1))
    return add(p, kit.mul(n, off)), n


def belt(it, y=0.17, leather='#3a2416', metal='#b98a3e', r=0.157, h=0.034, plate=0.044):
    m = paint(leather, 'leather', edge=0.6)
    it.add(ring((0, y, 0), r, h / 4.2, sq=0.68, seg=44, flat=2.1), m, 1.0)
    z = r * 0.68 + 0.009
    buckle = paint(metal, 'metal', rough=0.36)
    p = plate / 2
    it.add(tube([(-p, y - p, z), (p, y - p, z), (p, y + p, z), (-p, y + p, z), (-p, y - p, z)], 0.0042, seg=6, samples=1), buckle, 0.6)
    it.add(tube([(-p, y, z + 0.003), (p * 0.8, y, z + 0.004)], 0.0032, seg=6, samples=1), buckle, 0.3)
    it.add(box((0.062, y - 0.004, z - 0.012), (0.05, h * 0.8, 0.006), rot=(0, 0.42, 0), bevel=0.002), m, 0.4)


def skirt(it, mat, y0=0.16, y1=-0.13, r0=0.153, r1=0.215, folds=9, depth=0.05, slit=0.0, tatter=0.0, thick=0.008, detail=1.4, sq=0.68, seed=2):
    """What hangs below the waist: a hauberk's or a robe's hem."""
    rnd = random.Random(seed)
    tears = [rnd.random() for _ in range(80)]

    def fn(u, v):
        a = math.pi + (u - 0.5) * 2 * (math.pi - slit * v)
        r = (r0 + (r1 - r0) * v) * (1 + depth * v * math.sin(a * folds + 0.7))
        y = y0 + (y1 - y0) * v * (1 - tatter * tears[int(u * 79)])
        return (math.sin(a + math.pi) * r * -1, y, math.cos(a + math.pi) * r * sq * -1)
    return it.add(sheet(fn, 96, 18, thick, 'skirt'), mat, detail)


def sleeves(it, mat, to=(0.235, 0.33, 0.01), r0=0.066, r1=0.056, start=(0.128, 0.445, 0), detail=0.9, inside='#120d0b'):
    for k in (-1, 1):
        a, b = (k * start[0], start[1], start[2]), (k * to[0], to[1], to[2])
        d, L = kit.norm(kit.sub(b, a)), kit.dist(a, b) + r1 * 0.8
        o = lathe([(r0 * 0.5, -r0 * 0.75), (r0 * 0.88, -r0 * 0.4), (r0, 0), ((r0 + r1) / 2, L / 2), (r1, L)], seg=26)
        kit.solidify(o, 0.007)
        it.add(kit.aim(o, d, a), mat, detail)
        it.add(kit.aim(lathe([(0, L * 0.72), (r1 * 0.97, L * 0.72), (r1 * 0.97, L * 0.7), (0, L * 0.7)], seg=20), d, a), paint(inside, 'cloth'), 0.2)
        it.add(kit.aim(ring((0, L, 0), r1 * 1.0, 0.0062, seg=24), d, a), mat, 0.5)


def laces(it, y0=0.2, y1=0.46, color='#c9ab7c', gap=0.026, n=7, a=0.0, shell=None):
    m = paint(color, 'leather', edge=0.7)

    def P(x, y):
        aa = a + x / 0.17
        return on_shell(shell, aa, y, 0.004)[0]
    for i in range(n - 1):
        ya, yb = y0 + (y1 - y0) * i / (n - 1), y0 + (y1 - y0) * (i + 1) / (n - 1)
        for k in (-1, 1):
            it.add(tube([P(-k * gap, ya), P(0, (ya + yb) / 2), P(k * gap, yb)], 0.0034, seg=5, samples=3), m, 0.25)


def side_buckles(it, shell, ys=(0.16, 0.26), leather='#4a2c1a', metal='#b98a3e', a=1.15):
    m, b = paint(leather, 'leather', edge=0.6), paint(metal, 'metal', rough=0.35)
    for y in ys:
        for k in (-1, 1):
            pts = [on_shell(shell, k * (a + d), y, 0.008)[0] for d in (-0.62, -0.3, 0, 0.35, 0.7)]
            it.add(tube(pts, 0.0095, seg=6, sq=0.5, samples=3), m, 0.5)
            p, n = on_shell(shell, k * (a - 0.45), y, 0.015)
            it.add(kit.aim(ring((0, 0, 0), 0.0165, 0.0036, seg=4), n, p), b, 0.4)


def dome(c, r, tilt, open_=1.3, sq=(1, 1), thick=0.008, seg=26, start=0.0, flat=False):
    """A cap of a sphere, its pole tilted sideways: pauldrons and helmets."""
    prof = [(max(0.0008, math.sin(start + (open_ - start) * i / 9)) * r, math.cos(start + (open_ - start) * i / 9) * r * sq[1]) for i in range(10)]
    o = lathe(prof, seg=seg, sq=sq[0], c=c, rot=(0, 0, -tilt))
    kit.solidify(o, thick)
    return kit.shade_flat(o) if flat else o


def pauldrons(it, metal, trim=None, r=0.078, lames=3, flare=0.0, ridge=None, x=0.138, y=0.425, detail=1.0):
    """Stacked shoulder lames; `flare` lifts their edge outward, `ridge` a comb's material."""
    for k in (-1, 1):
        for i in range(lames):
            rr = r * (1 - 0.06 * i)
            c = (k * (x + 0.011 * i), y - 0.02 * i, 0)
            it.add(dome(c, rr, k * (0.5 + 0.13 * i), 1.22, (1.12, 0.9)), metal, detail)
            if trim:
                t = 0.5 + 0.13 * i
                q = (k * math.sin(t), math.cos(t), 0)
                it.add(kit.aim(ring((0, 0, 0), rr * 0.93, 0.0052, sq=1.12, seg=26), q, add(c, kit.mul(q, rr * 0.9 * math.cos(1.22)))), trim, 0.5)
        if flare:
            def wing(u, v, k=k):
                a = (u - 0.5) * 2.3
                rr = r * (1.0 + flare * v)
                return (k * (x + 0.012 + math.cos(a) * rr * 0.62 + 0.045 * v), y + 0.032 + 0.085 * flare * v * v * math.cos(a), math.sin(a) * rr * 1.1)
            it.add(sheet(wing, 16, 8, 0.008, 'flare'), metal, 0.9)
            it.add(tube([add(wing(i / 14, 1.0), (0, 0, 0)) for i in range(15)], 0.0058, seg=6, samples=1), trim or metal, 0.5)
        if ridge:
            for i in range(4):
                t = 0.1 + 0.36 * i
                q = (k * math.sin(t), math.cos(t), 0)
                it.add(tube([add((k * x, y, 0), kit.mul(q, r * 0.92)), add((k * x, y, 0), kit.mul(q, r * (1.62 - 0.13 * i)))], [0.0145, 0.0008], seg=6, samples=2), ridge, 0.4)


def plate_suit(it, metal, trim, crystal=None, tassets=4):
    """A breastplate with a keel, a gorget, a fauld and tassets. crystal: see-through plates over it instead."""
    sq = 0.72
    prof = [(0.142, 0.13), (0.15, 0.2), (0.175, 0.29), (0.19, 0.37), (0.187, 0.43), (0.155, 0.475), (0.09, 0.505)]
    o = lathe(prof, seg=10 if crystal else 56, sq=sq)
    kit.solidify(o, 0.012)

    def keel(p):
        return (p[0], p[1], p[2] * (1 + 0.13 * math.exp(-(p[0] / 0.045) ** 2))) if p[2] > 0 else p
    if crystal:
        kit.shade_flat(o)
    else:
        kit.subdiv(o, 1)
        kit.deform(o, keel)
    it.add(o, metal, 2.0)
    it.add(lathe([(0.084, 0.485), (0.1, 0.5), (0.088, 0.53), (0.096, 0.556)], seg=36, sq=0.8), metal, 0.6)
    it.add(ring((0, 0.556, 0), 0.096, 0.0062, sq=0.8, seg=36), trim, 0.6)
    for y, r in ((0.142, 0.15), (0.47, 0.148)):
        it.add(ring((0, y, 0), r, 0.0062, sq=sq, seg=44, flat=1.5), trim, 0.5)
    for i in range(3):
        rr = 0.156 + 0.013 * i
        y = 0.122 - 0.034 * i
        o = lathe([(rr, y + 0.02), (rr + 0.012, y - 0.02)], seg=10 if crystal else 48, sq=sq)
        kit.solidify(o, 0.007)
        it.add(o, metal, 0.8)
        it.add(ring((0, y - 0.02, 0), rr + 0.0125, 0.0036, sq=sq, seg=40), trim, 0.35)
    for i in range(tassets):
        a = (i + 0.5) / tassets * 2 * math.pi

        def leaf(u, v, a=a):
            s = (u - 0.5) * 2
            w = 0.62 * (1 - 0.35 * v ** 3)
            r = 0.19 + 0.026 * v
            return (math.sin(a + s * w) * r, 0.045 - 0.125 * v * (1 - 0.18 * s * s), math.cos(a + s * w) * r * sq)
        it.add(sheet(leaf, 14, 10, 0.009, 'tasset'), metal, 0.8)
        it.add(tube([leaf(0, 0), leaf(0, 0.6), leaf(0.04, 1), leaf(0.5, 1), leaf(0.96, 1), leaf(1, 0.6), leaf(1, 0)], 0.0042, seg=5, samples=4), trim, 0.35)
    return keel


# ---------------------------------------------------------------- the rest of a wardrobe


def buckler(it):
    face, iron = paint('#8f959d', 'metal', rough=0.36), paint('#6c7077', 'metal', rough=0.42)
    o = lathe([(0, 0.05), (0.06, 0.044), (0.12, 0.024), (0.162, 0.0), (0.168, -0.004)], c=(0, 0, 0), rot=(math.pi / 2, 0, 0), seg=56)
    kit.solidify(o, 0.008)
    kit.noise_displace(o, 0.0028, 0.022, seed=6)
    it.add(o, face, 2.0)
    R = (math.pi / 2, 0, 0)
    it.add(ring((0, 0, -0.002), 0.167, 0.0085, rot=R, seg=48), iron, 1.0)
    it.add(lathe([(0, 0.05), (0.02, 0.047), (0.042, 0.03), (0.05, 0.008), (0.066, 0.002), (0.066, -0.006), (0, -0.006)], c=(0, 0, 0.044), rot=R, seg=32), iron, 1.0)
    it.add(ring((0, 0, 0.034), 0.1, 0.0036, rot=R, seg=48), iron, 0)
    pts = [(math.cos(a) * 0.145, math.sin(a) * 0.145, 0.014) for a in [i / 12 * 6.283 for i in range(12)]] + [(math.cos(a) * 0.058, math.sin(a) * 0.058, 0.048) for a in [i / 6 * 6.283 for i in range(6)]]
    it.add(rivets(pts, 0.0062), paint('#c08a3c', 'metal'), 0)
    it.add(tube([(-0.07, 0, 0.0), (-0.05, 0, -0.03), (0.05, 0, -0.03), (0.07, 0, 0.0)], 0.0085, seg=8), paint('#4a2c1a', 'leather'), 0.6)


def tower_shield(it):
    face, iron, bright = paint('#6f747b', 'metal', rough=0.45, vary=0.09), paint('#4c4f56', 'metal', rough=0.42), paint('#b0b5bc', 'metal', rough=0.3)
    W, H = 0.3, 0.52

    def P(x, y, lift=0.0):  # x, y in -1..1
        a = x * 0.95
        return (math.sin(a) * W / 1.7, y * H / 2 + (0.014 * (1 - x * x) if y > 0 else 0), (math.cos(a) - 0.7) * 0.17 + lift)
    it.add(sheet(lambda u, v: P((u - 0.5) * 2, 1 - 2 * v), 30, 36, 0.013, 'face'), face, 2.0)
    loop = [P(-1 + i / 6, 1) for i in range(12)] + [P(1, 1 - i / 6) for i in range(12)] + [P(1 - i / 6, -1) for i in range(12)] + [P(-1, -1 + i / 6) for i in range(13)]
    it.add(tube(loop, 0.0092, seg=8, samples=1), iron, 1.0)
    for y in (0.86, -0.86):
        it.add(sheet(lambda u, v, y=y: P((u - 0.5) * 1.94, y + (v - 0.5) * 0.2, 0.009), 26, 4, 0.006), iron, 0.8)
    for x in (-0.62, 0, 0.62):
        it.add(sheet(lambda u, v, x=x: P(x + (u - 0.5) * 0.15, 0.94 - 1.88 * v, 0.011 + 0.006 * math.sin(u * math.pi)), 6, 26, 0.007), iron, 0.9)
        it.add(rivets([P(x, y, 0.022) for y in (-0.86, -0.6, -0.3, 0, 0.3, 0.6, 0.86)], 0.0068), bright, 0)
    rnd = random.Random(4)
    for _ in range(14):  # scratches
        x, y, d = rnd.uniform(-0.9, 0.9), rnd.uniform(-0.75, 0.75), rnd.uniform(-0.25, 0.25)
        it.add(tube([P(x, y, 0.0075), P(x + d, y + rnd.uniform(-0.16, 0.16), 0.0075)], 0.0014, seg=4, samples=3), bright, 0)
    it.add(tube([P(-0.3, 0, -0.01), (0, 0, -0.02), P(0.3, 0, -0.01)], 0.0095, seg=8), paint('#3a2416', 'leather'), 0.4)


def wizard_hat(it, cloth='#2c2f4a', leather='#5a371f'):
    m = paint(cloth, 'cloth', vary=0.09, edge=0.55)

    def brim(u, v):
        a = u * 2 * math.pi
        r = 0.082 + 0.13 * v
        return (math.sin(a) * r, 0.0 - 0.018 * v + 0.022 * v * math.sin(a * 2 + 0.6) + 0.01 * v * math.sin(a * 5), math.cos(a) * r * 0.96)
    it.add(sheet(brim, 72, 10, 0.008, 'brim'), m, 1.6)
    spine = [(0, 0, 0), (0.004, 0.1, 0), (0.014, 0.19, -0.004), (0.045, 0.27, -0.01), (0.095, 0.315, -0.012), (0.142, 0.3, -0.008)]
    o = tube(spine, [0.094, 0.078, 0.054, 0.034, 0.019, 0.004], seg=28, samples=8)

    def crumple(p):
        s = 0.006 * math.sin(p[1] * 70 + p[0] * 14) * kit.smoothstep(0.06, 0.16, p[1])
        d = kit.norm((p[0] - 0.3 * p[1] ** 2, 0, p[2]) if abs(p[2]) + abs(p[0]) > 1e-5 else (0, 0, 1))
        return add(p, kit.mul(d, s))
    kit.deform(o, crumple)
    it.add(o, m, 2.0)
    it.add(ring((0, 0.028, 0), 0.0935, 0.009, seg=40, flat=1.8), paint(leather, 'leather', edge=0.7), 0.9)
    b = paint('#c08a3c', 'metal', rough=0.34)
    q = 0.0165
    it.add(tube([(-q, 0.028 - q, 0.103), (q, 0.028 - q, 0.103), (q, 0.028 + q, 0.103), (-q, 0.028 + q, 0.103), (-q, 0.028 - q, 0.103)], 0.0042, seg=6, samples=1), b, 0.6)
    for i in range(20):  # stitches
        a = i / 20 * 6.283
        it.add(ball((math.sin(a) * 0.101, 0.038, math.cos(a) * 0.101), 0.003, sq=(1.6, 0.6, 1), sub=1), paint('#caa777', 'cloth'), 0)


def kettle_helm(it):
    m, trim = paint('#a2a8b0', 'metal', rough=0.3), paint('#7c8088', 'metal', rough=0.36)
    prof = [(0.0008, 0.15), (0.04, 0.143), (0.078, 0.115), (0.1, 0.065), (0.106, 0.01), (0.107, -0.002)]
    o = lathe(prof, seg=48, sq=1.12)
    kit.solidify(o, 0.007)
    it.add(o, m, 1.6)
    brim = lathe([(0.104, 0.004), (0.13, -0.006), (0.152, -0.02)], seg=48, sq=1.1)
    kit.solidify(brim, 0.007)
    it.add(brim, m, 0.9)
    it.add(ring((0, -0.02, 0), 0.152, 0.0048, sq=1.1, seg=44), trim, 0.6)
    it.add(ring((0, 0.012, 0), 0.107, 0.0065, sq=1.12, seg=44, flat=1.6), trim, 0.6)
    it.add(tube([(0, 0.01, -0.124), (0, 0.095, -0.1), (0, 0.153, 0), (0, 0.095, 0.1), (0, 0.01, 0.124)], 0.008, seg=8, sq=0.7, samples=6), trim, 0.7)
    for k in (-1, 1):
        def cheek(u, v, k=k):
            a = k * (0.62 + 1.05 * u)
            r = 0.106 - 0.012 * v
            return (math.sin(a) * r, 0.0 - (0.15 - 0.05 * u) * v, math.cos(a) * r * 1.12)
        it.add(sheet(cheek, 14, 16, 0.0075, 'cheek'), m, 1.0)
        it.add(tube([cheek(0, 0), cheek(0, 0.5), cheek(0.03, 1), cheek(0.5, 1), cheek(1, 1), cheek(1, 0.4)], 0.0045, seg=5, samples=3), trim, 0.4)
        it.add(rivets([add(cheek(0.2 + 0.3 * i, 0.12), (k * 0.004, 0, 0.003)) for i in range(3)], 0.0052), trim, 0)
    it.add(tube([(0, 0.03, 0.125), (0, -0.02, 0.134), (0, -0.075, 0.132)], [0.012, 0.0105, 0.013], seg=8, sq=0.5, samples=4), trim, 0.7)
    it.add(rivets([(math.sin(a) * 0.112, 0.012, math.cos(a) * 0.125) for a in [i / 14 * 6.283 for i in range(14)]], 0.0052), paint('#c9ced5', 'metal'), 0)


def cloak(it, cloth='#4d5a3c', clasp='#b0793d'):
    m = paint(cloth, 'cloth', vary=0.08, dirt=0.3)

    def fn(u, v):
        a = math.pi + (u - 0.5) * 2 * (math.pi - 0.18 - 0.42 * v)
        t = v
        r = 0.07 + 0.125 * math.sin(min(1, t * 4.2) * math.pi / 2) + 0.085 * t
        f = kit.smoothstep(0.2, 0.7, t)
        r *= 1 + 0.085 * f * (math.sin(a * 9) + 0.4 * math.sin(a * 17 + 1))
        y = 0.52 - 0.055 * math.sin(min(1, t * 4.2) * math.pi / 2) - 0.5 * max(0, t - 0.1)
        return (math.sin(a) * r, y, math.cos(a) * r * 0.72)
    it.add(sheet(fn, 130, 44, 0.009, 'cloak'), m, 2.4)

    def collar(u, v):
        a = math.pi + (u - 0.5) * 2 * (math.pi - 0.3)
        r = 0.073 + 0.03 * v
        return (math.sin(a) * r, 0.518 + 0.055 * v - 0.03 * v * v, math.cos(a) * r * 0.8)
    it.add(sheet(collar, 44, 8, 0.01, 'collar'), m, 0.9)
    c = (0.022, 0.478, 0.105)
    b = paint(clasp, 'metal', rough=0.36)
    it.add(lathe([(0, 0.01), (0.012, 0.0095), (0.02, 0.005), (0.03, 0.005), (0.031, -0.002), (0, -0.002)], c=c, rot=(math.pi / 2 - 0.2, 0, 0), seg=28), b, 1.0)
    it.add(ring(add(c, (0, 0, 0.004)), 0.024, 0.003, rot=(math.pi / 2 - 0.2, 0, 0), seg=26), paint('#d29a52', 'metal'), 0)
    it.add(tube([(-0.06, 0.49, 0.095), (-0.02, 0.478, 0.106), (0.05, 0.482, 0.1)], 0.0075, seg=6, samples=3), m, 0.4)


def scarf(it, dye='#34397a'):
    m, dark = paint(dye, 'cloth', edge=0.7, vary=0.08), paint('#23265a', 'cloth')
    n = 40
    loop = [(math.sin(a) * 0.115, 0.012 * math.sin(a * 2 + 0.6) + 0.02 * math.cos(a) * -1, math.cos(a) * 0.095) for a in [i / n * 2 * math.pi for i in range(n + 1)]]
    paths = [(loop, 0.036), ([(x * 0.86, y + 0.045, z * 0.86) for x, y, z in loop], 0.03)]
    paths.append(([(0.03, 0.0, 0.1), (0.038, -0.05, 0.13), (0.045, -0.13, 0.125), (0.055, -0.23, 0.11)], 0.034))
    paths.append(([(-0.012, 0.0, 0.1), (-0.03, -0.045, 0.142), (-0.05, -0.11, 0.135), (-0.062, -0.18, 0.12)], 0.034))
    for k, (p, r) in enumerate(paths):
        it.add(tube(p, r, seg=16, sq=0.72 if k < 2 else 0.4, samples=2 if k < 2 else 8, name='wrap'), m, 1.8 if k < 2 else 1.0)
        dense = p if k < 2 else [kit.F(x) for x in kit._spline([kit.V(q) for q in p], 14)]
        ribs = []
        for i in range(0, len(dense) - 1):  # the knit's ribs
            d = kit.norm(kit.sub(dense[i + 1], dense[i]))
            for h in ((0.0,) if k > 1 else (0.0, 0.5)):
                ribs.append(kit.aim(ring((0, 0, 0), r * 1.0, 0.0042, sq=0.74 if k < 2 else 0.44, seg=16, rseg=5), d, lerp(dense[i], dense[i + 1], h)))
        if k < 2:
            it.add(kit.join(ribs, 'ribs'), m, 0)
        else:
            for o in ribs:
                kit.delete(o)
            e = p[-1]
            for j in range(6):
                x = e[0] + (j - 2.5) * 0.0115
                it.add(tube([(x, e[1] + 0.004, e[2]), (x + 0.002, e[1] - 0.025, e[2]), (x, e[1] - 0.052, e[2] - 0.004)], [0.0055, 0.0048, 0.0058], seg=6, samples=3), m, 0.35)
                it.add(ball((x + 0.001, e[1] - 0.014, e[2]), 0.0066, sub=1), dark, 0)


def gloves(it):
    hide, pad, brass = paint('#4a2e1c', 'leather', edge=0.65), paint('#2f1d13', 'leather', edge=0.6), paint('#c08a3c', 'metal', rough=0.35)
    for k in (-1, 1):
        x = k * 0.085
        parts = [ball((x, 0.0, 0), 0.043, sq=(1, 1.1, 0.5)), limb((x, -0.03, 0), (x, -0.1, 0), 0.031, 0.034, sq=0.8, seg=18)]
        for i in range(4):
            fx = x + (i - 1.5) * 0.0205
            top = 0.1 + (0.016 if i in (1, 2) else 0) - (0.014 if (i == 3) == (k > 0) and i in (0, 3) else 0)
            parts.append(tube([(fx, 0.022, 0), (fx + (i - 1.5) * 0.003, 0.065, 0.004), (fx + (i - 1.5) * 0.0045, top, 0.012)], [0.0115, 0.0108, 0.0088], seg=10, samples=4))
        parts.append(tube([(x - k * 0.03, -0.018, 0.004), (x - k * 0.056, 0.014, 0.014), (x - k * 0.06, 0.045, 0.022)], [0.0145, 0.0125, 0.0095], seg=10, samples=4))
        it.add(kit.fuse(parts, 0.0035, 1), hide, 1.8)
        cuff = lathe([(0.035, 0.0), (0.041, -0.035), (0.056, -0.082)], c=(x, -0.075, 0), seg=30, sq=0.8)
        kit.solidify(cuff, 0.007)
        it.add(cuff, hide, 0.9)
        it.add(ring((x, -0.157, 0), 0.056, 0.0048, sq=0.8, seg=30), pad, 0.5)
        it.add(ring((x, -0.09, 0), 0.0395, 0.0062, sq=0.82, seg=28, flat=1.7), pad, 0.5)
        it.add(kit.aim(ring((0, 0, 0), 0.0105, 0.003, seg=4), (0, 0, 1), (x + k * 0.012, -0.09, 0.0385)), brass, 0.4)
        for i in range(4):
            fx = x + (i - 1.5) * 0.0205
            it.add(ball((fx, 0.024, -0.012), 0.0125, sq=(0.85, 1, 0.75), sub=2), pad, 0.35)
            it.add(ball((fx, 0.026, 0.014), 0.0105, sq=(0.85, 1, 0.5), sub=2), pad, 0.3)
        it.add(tube([(x - 0.03, 0.0, 0.0205), (x, -0.012, 0.0235), (x + 0.03, 0.0, 0.0205)], 0.0018, seg=4, samples=5), paint('#b08a5a', 'cloth'), 0)


def boots(it):
    hide, dark, brass = paint('#6a4226', 'leather', edge=0.6, dirt=0.4), paint('#241812', 'leather', edge=0.5), paint('#c08a3c', 'metal', rough=0.35)
    for k in (-1, 1):
        x = k * 0.082
        turn = k * 0.14
        body = kit.fuse([limb((x, 0.05, -0.03), (x, 0.24, -0.035), 0.042, 0.05, seg=20), ball((x, 0.04, -0.03), 0.045, sq=(0.95, 0.9, 1.1)),
                         tube([(x, 0.045, -0.02), (x, 0.038, 0.04), (x, 0.03, 0.1)], [0.042, 0.039, 0.033], seg=16, samples=5), ball((x, 0.026, 0.108), 0.034, sq=(1.05, 0.72, 1.05))], 0.005, 2)
        kit.noise_displace(body, 0.0022, 0.03, seed=4 + k)
        cuff = lathe([(0.052, 0.258), (0.064, 0.25), (0.066, 0.205)], c=(x, 0, -0.035), seg=30)
        kit.solidify(cuff, 0.008)
        sole = kit.sheet(lambda u, v: (x + (u - 0.5) * 2 * (0.036 + 0.007 * math.sin(v * 5.4 - 0.6)) * math.sqrt(max(0, 1 - (2 * v - 1) ** 6)), 0.004, -0.075 + 0.22 * v), 12, 24, 0.014, 'sole')
        parts = [(body, hide, 2.0), (cuff, hide, 0.9), (sole, dark, 0.6), (box((x, 0.0, -0.046), (0.062, 0.022, 0.05), bevel=0.004), dark, 0.4)]
        parts.append((lathe([(0, 0.0), (0.046, 0.0), (0.046, -0.004), (0, -0.004)], c=(x, 0.25, -0.035), seg=24), paint('#120c09', 'cloth'), 0.3))
        for y in (0.105, 0.165):
            parts.append((ring((x, y, -0.032), 0.0475, 0.0062, seg=28, flat=1.8), dark, 0.5))
            parts.append((kit.aim(ring((0, 0, 0), 0.0135, 0.0034, seg=4), (k, 0, 0.35), (x + k * 0.05, y, -0.016)), brass, 0.4))
        for i in range(10):
            parts.append((ball((x + k * 0.034 * math.cos(i * 0.1), 0.028 + 0.002 * i, -0.02 + 0.012 * i), 0.0024, sq=(1, 0.6, 1.6), sub=1), paint('#caa777', 'cloth'), 0))
        for o, m, d in parts:
            kit.transform(o, rot=(0, turn, 0), pivot=(x, 0, 0))
            it.add(o, m, d)


def barding(it):
    """Plates over a long back: an arch that curves along its length, with cinch straps under it."""
    iron, trim, hide = paint('#7c828a', 'metal', rough=0.38), paint('#b58a45', 'metal', rough=0.38), paint('#4a2c1a', 'leather', edge=0.6)

    def P(s, a, r=0.12):  # s along the spine, a across
        c = 1.5 * (s - 0.5)
        R = 0.26
        out = R + math.sin(a) * r
        return (math.sin(c) * out, math.cos(a) * r * 1.05, R - math.cos(c) * out)
    it.add(sheet(lambda u, v: P(v, (u - 0.5) * 3.5, 0.11), 26, 40, 0.008, 'under'), hide, 1.2)
    n = 9
    for i in range(n):
        s = (i + 0.35) / n

        def lame(u, v, s=s):
            a = (u - 0.5) * 3.2
            return P(s + (0.155 + 0.03 * math.cos(a)) * (v - 0.4), a, 0.121 + 0.0105 * v)
        it.add(sheet(lame, 24, 6, 0.0065, 'lame'), iron, 0.9)
        it.add(tube([lame(j / 16, 1.0) for j in range(17)], 0.0034, seg=5, samples=1), trim, 0.35)
        it.add(rivets([add(lame(u, 0.72), (0, 0.004, 0)) for u in (0.08, 0.3, 0.5, 0.7, 0.92)], 0.0055), trim, 0)
        p = lame(0.5, 0.55)
        q = lame(0.5, 1.02)
        it.add(tube([p, add(lerp(p, q, 0.8), (0, 0.024, 0))], [0.012, 0.001], seg=5, samples=2), iron, 0.35)
    for s in (0.16, 0.5, 0.84):
        pts = [P(s, 1.75 + (2 * math.pi - 3.5) * i / 12, 0.124) for i in range(13)]
        it.add(tube(pts, 0.0085, seg=6, sq=0.6, samples=2), hide, 0.6)
        it.add(kit.aim(ring((0, 0, 0), 0.0165, 0.004, seg=4), kit.norm(kit.sub(P(s, 2.0, 0.2), P(s, 2.0, 0.1))), P(s, 2.0, 0.134)), trim, 0.4)
