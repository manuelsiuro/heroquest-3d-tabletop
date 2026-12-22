"""Bows, guns, slings and things to throw. Parts as in weapons.py."""

import math
import random

import numpy as np

from lib import kit, surface
from lib.kit import add, ball, box, lathe, lerp, limb, ring, sheet, tube
from lib.mats import paint

from .hafted import braid, shaft, socket
from .shapes import band, blade, coil, crystal, dim, rivets, slab, spike
from .weapons import steel


def bow(height=0.5, depth=0.09, recurve=0.0, r=0.0115, wood='#9a6f3c', kind='wood', nock='#2c2018', wrap='#4a2a18', string='#d8c8a0', string_r=0.0022, skew=0.0, gnarl=0.0):
    """Stands along y, belly towards +x; the string at x = 0. recurve bends the tips forward; skew makes the upper limb longer."""
    n = 17
    pts, rad = [], []
    for i in range(n):
        s = (i / (n - 1) - 0.5) * 2
        a = abs(s)
        x = depth * (1 - a ** 1.9) - recurve * kit.smoothstep(0.6, 1.0, a) * -0.05
        pts.append((x, s * height / 2 * (1 + skew * (s > 0)), 0))
        rad.append(r * (1 - 0.55 * a ** 1.5))
    o = tube(pts, rad, seg=12, sq=0.8, samples=4, name='stave')
    if gnarl:
        kit.noise_displace(o, gnarl, 0.03, seed=3)
    out = [(o, paint(wood, kind, edge=0.5), 1.8)]
    horn = paint(nock, 'bone', rough=0.4)
    for e, f in ((pts[0], pts[1]), (pts[-1], pts[-2])):
        out.append((tube([lerp(f, e, 0.5), e, add(e, (recurve * 0.02 + 0.006, (0.014 if e[1] > 0 else -0.014), 0))], [r * 0.62, r * 0.58, r * 0.25], seg=8), horn, 0.5))
    out.append((tube([pts[0], pts[-1]], string_r, seg=6, samples=2, name='string'), paint(string, 'cloth'), 0.6))
    m = pts[n // 2]
    out.append((limb((m[0], -0.045, 0), (m[0], 0.045, 0), r * 1.25, r * 1.25, bulge=0.002, seg=14), paint(wrap, 'leather'), 0.7))
    out.append((coil((m[0], -0.043, 0), (m[0], 0.043, 0), r * 1.27, 8, 0.0025), paint(wrap, 'leather', edge=0.8), 0))
    return out, pts, rad


def orc_bow():
    out, pts, rad = bow(0.54, 0.1, 1.0, 0.0175, '#3b2a1c', wrap='#6d553b', string='#b59a78', string_r=0.0036, skew=0.16, gnarl=0.004)
    iron, bone = paint('#5d5a5a', 'metal', rough=0.55, vary=0.1), paint('#d9cba8', 'bone')
    for i in (3, 5, 11, 13):
        p, q = pts[i], pts[i + 1]
        out.append((band(p, q, 0.1, 0.75, rad[i] * 1.45, rad[i] * 1.45, seg=8), iron, 0.6))
        d = (1, 0.45 if p[1] > 0 else -0.45, 0)
        out.append((spike(add(p, (0.012, 0, 0)), d, 0.045, 0.0105, 5), iron, 0.6))
    for i in (6, 9):
        o = slab(lambda u, v, p=pts[i], q=pts[i + 1]: add(lerp(p, q, v), ((u - 0.5) * 0.026 + 0.008, 0, 0.0)), lambda u, v: 0.042, nu=3, nv=4)
        out.append((o, bone, 0.6))
    return out


def sling():
    hide, cord = paint('#4a2c1a', 'leather', edge=0.6), paint('#8a6a44', 'leather', edge=0.7)
    out = []

    def pouch(u, v):
        a, b = (u - 0.5) * 2, (v - 0.5) * 2
        w = 0.082 * math.sqrt(max(0.02, 1 - 0.75 * a * a * a * a))
        return (a * 0.075, -0.1 - 0.036 * (1 - a * a) + 0.014 * b * b, b * w * 0.55 * (1 - 0.6 * a * a))
    out.append((sheet(pouch, 20, 14, 0.006, 'pouch'), hide, 1.6))
    paths = ([(-0.074, -0.098, 0), (-0.13, -0.02, 0.01), (-0.11, 0.09, 0), (-0.03, 0.14, -0.01), (0.012, 0.1, 0), (-0.012, 0.05, 0.012)],
             [(0.074, -0.098, 0), (0.115, 0.0, -0.01), (0.1, 0.1, 0.012), (0.055, 0.16, 0.01), (0.03, 0.2, 0)])
    for p in paths:
        out += braid(p, 0.0058, 0.005, cord, detail=0.6)
    out.append((ring((0.03, 0.222, 0), 0.02, 0.0052, rot=(math.pi / 2, 0, 0), seg=20), cord, 0.8))
    out.append((ball((-0.012, 0.045, 0.012), 0.011, sub=2), cord, 0.5))
    for x in (-0.076, 0.076):
        out.append((ball((x, -0.097, 0), 0.0095, sub=2), cord, 0.4))
    stone = ball((0, -0.112, 0), 0.03, sq=(1.1, 0.85, 0.95), sub=3)
    kit.noise_displace(stone, 0.003, 0.02, seed=2)
    out.append((stone, paint('#85817a', 'stone'), 0.9))
    return out


def hand_cannon():
    iron, brass, w = paint('#4e5057', 'metal', rough=0.42), paint('#c08a3c', 'metal', rough=0.32), paint('#5a3820', 'wood', edge=0.5)
    z = 0.0
    prof = [(0.0, 0.0), (0.034, 0.0), (0.036, 0.03), (0.03, 0.05), (0.029, 0.13), (0.032, 0.15), (0.043, 0.2), (0.046, 0.21), (0.046, 0.222), (0.026, 0.222), (0.024, 0.15), (0, 0.148)]
    out = [(kit.shade_flat(lathe(prof, c=(0, 0, z), seg=8)), iron, 1.9), (lathe([(0, 0.0), (0.0235, 0.0), (0.0235, 0.004), (0, 0.004)], c=(0, 0.15, z), seg=16), paint('#0d0c0c', 'stone'), 0.3)]
    for y in (0.012, 0.07, 0.125, 0.205):
        rr = 0.036 if y < 0.03 else 0.0325 if y < 0.15 else 0.047
        out.append((band((0, y - 0.008, z), (0, y + 0.008, z), 0, 1, rr * 1.06, rr * 1.06, seg=8), brass, 0.6))
        out.append((rivets([(math.cos(a) * rr, y, math.sin(a) * rr) for a in [i * math.pi / 4 + 0.39 for i in range(8)]], 0.0042), brass, 0))
    stock = tube([(0, 0.13, -0.034), (0, 0.04, -0.038), (0, -0.05, -0.03), (0, -0.14, -0.045), (0, -0.2, -0.062)], [0.015, 0.024, 0.025, 0.02, 0.03], seg=14, samples=6, sq=0.85)
    out.append((stock, w, 1.4))
    for y in (0.03, 0.1):
        out.append((ring((0, y, -0.014), 0.044, 0.0055, sq=1.2, seg=26, flat=1.8), iron, 0.5))
    out.append((ball((0, 0.022, 0.036), 0.0085, sq=(1, 1, 0.6)), brass, 0.3))
    out.append((ball((0, 0.022, 0.041), 0.004, sub=2), paint('#0d0c0c', 'stone'), 0))
    out.append((tube([(0.022, -0.03, -0.03), (0.034, -0.0, 0.0), (0.02, 0.026, 0.03)], [0.005, 0.0045, 0.0035], seg=7, samples=4), iron, 0.5))
    out.append((tube([(-0.012, -0.12, -0.02), (0.0, -0.09, -0.004), (0.012, -0.12, -0.02)], 0.003, seg=5), brass, 0))
    return out


def triple_crossbow():
    metal, brass, w = steel('#9ba1a9', 0.32), paint('#c08a3c', 'metal', rough=0.32), paint('#5a2418', 'wood', edge=0.5)
    y0, y1 = -0.2, 0.25
    o = slab(lambda u, v: ((u - 0.5) * (0.07 + 0.075 * kit.smoothstep(0.3, 0.6, v)), y0 + (y1 - y0) * v), lambda u, v: 0.058 - 0.01 * v, nu=8, nv=24)
    kit.bevel(o, 0.007, 2)
    out = [(o, w, 1.3)]
    string = paint('#d8c8a0', 'cloth')
    for i, (yp, span) in enumerate(((0.225, 0.4), (0.165, 0.46), (0.105, 0.52))):
        zz = 0.03 + 0.006 * i
        pts = [(s * span / 2, yp + 0.012 - 0.08 * abs(s) ** 1.9, zz) for s in [j / 4 - 1 for j in range(9)]]
        out.append((tube(pts, [0.0135 - 0.0065 * abs(j / 4 - 1) for j in range(9)], seg=8, sq=0.65, samples=4), metal, 1.2))
        for e in (pts[0], pts[-1]):
            out.append((ball(e, 0.0095, sub=2), brass, 0.3))
        out.append((tube([pts[0], (0, yp - 0.13, zz + 0.006), pts[-1]], 0.0026, seg=5, samples=1), string, 0.4))
    for x in (-0.042, 0, 0.042):
        out.append((box((x, 0.09, 0.03), (0.018, 0.33, 0.008), bevel=0.002), brass, 0.5))
        out.append((limb((x, -0.02, 0.048), (x, 0.27, 0.048), 0.0046, 0.0046, seg=6), paint('#8a6a42', 'wood'), 0.4))
        out.append((kit.shade_flat(lathe([(0, 0.045), (0.0115, 0.012), (0.005, 0), (0, 0)], c=(x, 0.265, 0.048), seg=4)), metal, 0.4))
    # the winch: a drum across the stock, a toothed wheel and a crank
    out.append((limb((-0.05, -0.09, 0.034), (0.062, -0.09, 0.034), 0.0165, 0.0165, seg=14), paint('#8a5a34', 'wood'), 0.6))
    out.append((coil((-0.04, -0.09, 0.034), (0.034, -0.09, 0.034), 0.0175, 8, 0.0038), string, 0.4))
    g = (0.064, -0.09, 0.034)
    out.append((lathe([(0, 0.005), (0.033, 0.005), (0.033, -0.005), (0, -0.005)], c=g, rot=(0, 0, math.pi / 2), seg=24), brass, 0.7))
    out.append((kit.join([box((g[0], g[1] + math.cos(a) * 0.036, g[2] + math.sin(a) * 0.036), (0.009, 0.011, 0.009), rot=(a, 0, 0)) for a in [i / 14 * 6.283 for i in range(14)]], 'teeth'), brass, 0.7))
    out.append((tube([(0.07, -0.09, 0.034), (0.09, -0.09, 0.034), (0.092, -0.135, 0.05), (0.122, -0.137, 0.05)], 0.0058, seg=7, samples=2), brass, 0.7))
    out.append((limb((0.104, -0.137, 0.05), (0.138, -0.137, 0.05), 0.0095, 0.0085, bulge=0.002, seg=10), w, 0.5))
    out.append((box((0, y0, 0), (0.078, 0.02, 0.066), bevel=0.005), paint('iron', 'metal'), 0.6))
    return out


def dart(tip='needle', wood='#a07c4e', feather='#8d8f92', venom=None, wraps=None, metal=None, glow=0.0):
    """tip: needle, barb, crystal or forked. venom: what coats it."""
    metal = metal or steel('#aeb4bc', 0.28)
    out = [(limb((0, -0.12, 0), (0, 0.06, 0), 0.0068, 0.0092, bulge=0.002, seg=12), paint(wood, 'metal' if wood.startswith('#5b6') else 'wood'), 1.0)]
    coat = paint(venom, 'gem', rough=0.12, emit=glow) if venom else None
    if tip == 'forked' or tip == 'crystal':
        out.append((lathe([(0, -0.022), (0.0115, -0.02), (0.0135, 0), (0.0095, 0.01), (0, 0.01)], c=(0, 0.06, 0), seg=12), metal, 0.5))
        if tip == 'crystal':
            out.append((crystal((0, 0.06, 0), (0, 1, 0), 0.105, 0.0165, 4, 0.75), coat, 1.1))
            out.append((tube([(math.cos(a) * (0.0155 - 0.0125 * t), 0.075 + 0.075 * t, math.sin(a) * (0.0155 - 0.0125 * t)) for t, a in [(i / 30, i / 30 * 14) for i in range(31)]], 0.0014, seg=4, samples=1), paint('#5f8fd0', 'glow', emit=1.8), 0))
        else:
            for d, L in (((0.42, 1, 0), 0.085), ((-0.42, 1, 0), 0.085), ((0, 1, 0.12), 0.05)):
                out.append((crystal((0, 0.06, 0), d, L, 0.0095, 4, 0.7), coat, 0.9))
    else:
        out.append((lathe([(0, -0.02), (0.0112, -0.018), (0.0105, 0.004), (0.0052, 0.016), (0, 0.016)], c=(0, 0.06, 0), seg=12), metal, 0.5))
        out.append((spike((0, 0.068, 0), (0, 1, 0), 0.085, 0.0062, 8), metal, 0.7))
        if tip == 'barb':
            for a in range(3):
                q = a * 2.094
                out.append((spike((0, 0.115, 0), (math.cos(q) * 0.7, -1, math.sin(q) * 0.7), 0.032, 0.0045, 5), metal, 0.4))
        if coat:
            c = tube([(0, 0.082, 0), (0, 0.1, 0), (0, 0.128, 0), (0, 0.146, 0)], [0.0062, 0.0088, 0.0066, 0.0022], seg=10, samples=4)
            kit.noise_displace(c, 0.0012, 0.008, seed=1)
            out.append((c, coat, 0.8))
            out.append((ball((0.0062, 0.086, 0.004), 0.0048, sq=(0.8, 1.7, 0.8), sub=2), coat, 0.4))
    f = paint(feather, 'cloth', edge=0.7, vary=0.09)
    for a in range(3):
        q = a * 2.094 + 0.5
        o = slab(lambda u, v: (0.004 + (0.032 * math.sin(min(1, 0.25 + v) * math.pi * 0.62) * u), -0.128 + 0.078 * v - 0.014 * u), lambda u, v: 0.0028, nu=4, nv=10)
        kit.transform(o, rot=(0, q, 0))
        out.append((o, f, 0.7))
    out.append((ball((0, -0.125, 0), 0.0075, sub=2), paint(dim(feather, 0.6), 'cloth'), 0.2))
    if wraps:
        for y in (-0.045, 0.0, 0.036):
            out.append((coil((0, y - 0.007, 0), (0, y + 0.007, 0), 0.0098, 4, 0.0018), paint(wraps, 'cloth', edge=0.7), 0.3))
    return out


def boomerang():
    w = paint('#7a4e2a', 'wood', edge=0.6)
    span = 2.1

    def arm(u, v, a=0.0, b=1.0, lift=0.0):
        t = a + (b - a) * v
        s = (t - 0.5) * 2
        q = s * span / 2
        R = 0.16 + 0.07 * abs(s) ** 1.5
        wide = 0.055 * (1 - 0.28 * abs(s)) * math.sqrt(max(0.0, 1 - abs(s) ** 9))
        r = R + (u - 0.5) * wide
        return (math.sin(q) * r, math.cos(q) * r, lift)
    th = lambda u, v: 0.017 * math.sqrt(max(0.004, 1 - ((u - 0.5) * 2) ** 2))
    out = [(slab(arm, th, nu=12, nv=54), w, 2.0)]
    for a, b, c in ((0.08, 0.13, '#8c2a1e'), (0.145, 0.165, '#e6dabb'), (0.18, 0.23, '#8c2a1e'), (0.46, 0.48, '#e6dabb'), (0.485, 0.515, '#8c2a1e'), (0.52, 0.54, '#e6dabb'), (0.77, 0.82, '#8c2a1e'), (0.835, 0.855, '#e6dabb'), (0.87, 0.92, '#8c2a1e')):
        out.append((slab(lambda u, v, a=a, b=b: arm(0.02 + 0.96 * u, v, a, b), lambda u, v: th(u, v) + 0.0016, nu=12, nv=3), paint(c, 'paint', edge=0.6, vary=0.1, rough=0.6), 0))
    return out


def rock():
    o = ball((0, 0, 0), 0.15, sq=(1.12, 0.86, 0.96), sub=4)
    rnd = random.Random(11)
    a = kit.coords(o)
    for _ in range(26):  # flat faces struck off
        d = np.array([rnd.gauss(0, 1) for _ in range(3)])
        d /= np.linalg.norm(d)
        h = (np.abs(a @ d).max()) * rnd.uniform(0.8, 0.93)
        over = np.maximum(0, a @ d - h)
        a = a - over[:, None] * d
    kit.set_coords(o, a)
    kit.noise_displace(o, 0.004, 0.03, seed=4)
    kit.noise_displace(o, 0.0014, 0.008, seed=9)
    out = [(kit.shade_flat(o), paint('#8a8783', 'stone', edge=0.7, vary=0.12), 2.0)]
    lines = [[(0.1 * math.cos(b) + 0.03 * j * math.cos(b + 1), 0.09 - 0.045 * j, 0.1 * math.sin(b) + 0.022 * (-1) ** j) for j in range(5)] for b in (0.6, 1.9, 3.7, 5.2)]
    out.append((surface.veins(o, lines, 0.0028, 0.006), paint('#3c3a38', 'stone'), 0))
    tree = surface.bvh(o)
    moss, specks = [], []
    for i in range(150):
        d = kit.norm((rnd.gauss(0, 1), rnd.gauss(0.5, 0.9), rnd.gauss(0, 1)))
        hit = surface.cast(tree, kit.mul(d, 0.5), kit.mul(d, -1))
        if not hit:
            continue
        p, nn = hit
        if nn[1] > 0.35 and math.sin(p[0] * 40) + math.cos(p[2] * 34) > 0.35:
            moss.append(ball(p, rnd.uniform(0.008, 0.015), sq=(1.2, 0.35, 1.2), sub=1))
        elif i % 2:
            specks.append(ball(p, 0.0026, sub=1))
    out.append((kit.join(moss, 'moss'), paint('#5d6b38', 'fur', edge=0.6), 0))
    out.append((kit.join(specks, 'specks'), paint('#d6d2c8', 'stone'), 0))
    return out


def net():
    """A cast net folded in a ring: draped cords with lead weights round the rim."""
    rope, lead = paint('#a78d5e', 'cloth', edge=0.7), paint('#5b5d63', 'metal', rough=0.5)
    rnd = random.Random(3)
    out = []
    n = 14

    def P(a, t):  # t 0 the inner fold .. 1 the rim
        r = 0.055 + 0.115 * t
        y = 0.075 * math.sin(min(1, t * 1.25) * math.pi * 0.86) + 0.006 + 0.01 * math.sin(a * 5 + t * 4)
        return (math.cos(a) * r * 1.1, y, math.sin(a) * r)
    for s in (-1, 1):
        for i in range(n):
            a0 = i / n * 2 * math.pi
            out.append((tube([P(a0 + s * t * 0.75, t) for t in (0, 0.25, 0.5, 0.75, 1)], 0.0036, seg=5, samples=2), rope, 0.6))
    for t, r in ((0.0, 0.0085), (1.0, 0.0062)):
        out.append((tube([P(i / 40 * 2 * math.pi, t) for i in range(41)], r, seg=6, samples=1), rope, 0.9))
    for k in range(3):  # the coil it was folded with
        a0 = k * 2.1
        out.append((tube([add(P(a0 + 0.2 * j, 0.3 + 0.08 * math.sin(j)), (0, 0.012 + 0.004 * k, 0)) for j in range(20)], 0.0058, seg=6, samples=2), rope, 0.7))
    for i in range(n):
        p = P(i / n * 2 * math.pi + 0.1, 1.06)
        out.append((ball((p[0], 0.0135, p[2]), 0.0145 * rnd.uniform(0.9, 1.1), sub=2), lead, 0.5))
    return out


def javelin(silver=False):
    if silver:
        s = paint('#e6e9ee', 'metal', rough=0.16)
        out = shaft(-0.36, 0.28, 0.0098, '#2c1b14', 'wood', s, (-0.3, -0.12, 0.12, 0.2), '#1e1a1c', (-0.05, 0.05))
        prof = lambda t: 0.3 + 0.7 * math.sin(min(1, t / 0.42) * math.pi / 2) if t < 0.42 else max(0.0, 1 - (t - 0.42) / 0.58) ** 0.85
        out += [socket(0.28, s, 0.0155, 0.06), (blade((0, 0.272, 0), (0, 0.45, 0), 0.052, 0.02, 'ridge', prof), s, 1.7)]
        for k in (-1, 1):
            out.append((tube([(k * 0.012, 0.3, 0), (k * 0.034, 0.284, 0), (k * 0.042, 0.255, 0)], [0.008, 0.006, 0.0006], seg=6, samples=4), s, 0.6))
            out.append((tube([(0, 0.3, k * 0.0105), (0.008, 0.33, k * 0.009), (-0.006, 0.36, k * 0.008), (0, 0.4, k * 0.006)], 0.0018, seg=4), paint('#8fa6c4', 'metal'), 0))
        return out
    out = shaft(-0.38, 0.28, 0.0095, '#ab8c5e', 'wood', wrap='#5c3a22', wrap_at=(-0.06, 0.05), cap=False)
    out.append((spike((0, -0.375, 0), (0, -1, 0), 0.03, 0.0095), paint('iron', 'metal'), 0.4))
    out += [socket(0.28, paint('iron', 'metal', rough=0.42), 0.014, 0.05), (blade((0, 0.275, 0), (0, 0.47, 0), 0.022, 0.017, 'ridge', lambda t: 1 - 0.6 * t if t < 0.75 else 0.55 * (1 - (t - 0.75) / 0.25)), steel(), 1.4)]
    return out
