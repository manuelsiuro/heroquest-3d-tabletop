"""Weapons on a haft or a lash: hatchets, maces, clubs, whips and polearms. Parts as in weapons.py: upright, flat side
forward, the grip at the origin."""

import math
import random

from lib import kit
from lib.kit import add, ball, lathe, limb, mul, ring, tube
from lib.mats import paint

from .shapes import band, blade, chain, coil, crystal, dim, rivets, slab, spike
from .weapons import axehead, steel


def shaft(y0, y1, r=0.012, wood='#6a4a2e', kind='wood', fit=None, collars=(), wrap=None, wrap_at=(-0.06, 0.06), cap=True, seg=14):
    """A straight haft. collars: heights of metal bands; wrap: the grip's colour."""
    fit = fit or paint('iron', 'metal', rough=0.45)
    out = [(limb((0, y0, 0), (0, y1, 0), r, r, seg=seg, name='haft'), paint(wood, kind), 1.0)]
    for y in collars:
        out.append((band((0, y - 0.008, 0), (0, y + 0.008, 0), 0, 1, r * 1.22, r * 1.22), fit, 0.4))
    if wrap:
        a, b = wrap_at
        out.append((limb((0, a, 0), (0, b, 0), r * 1.12, r * 1.12, seg=seg), paint(wrap, 'leather'), 0.6))
        out.append((coil((0, a + 0.003, 0), (0, b - 0.003, 0), r * 1.14, max(3, int((b - a) / 0.013)), 0.0025), paint(wrap, 'leather', edge=0.8), 0))
    if cap:
        out.append((lathe([(0, -0.018), (r, -0.016), (r * 1.45, -0.004), (r * 1.3, 0.016), (0, 0.016)], c=(0, y0, 0), seg=16), fit, 0.5))
    return out


def hatchet(length=0.34):
    w, iron = paint('#94754e', 'wood', edge=0.5), paint('#7a7e85', 'metal', rough=0.45)
    y0, y1 = -length * 0.4, length * 0.6
    hy = y1 - 0.045
    out = [(tube([(0.008, y0, 0), (-0.004, y0 * 0.4, 0), (0.004, y1 * 0.45, 0), (0, y1, 0)], [0.0155, 0.0118, 0.0112, 0.0125], seg=12, sq=0.8, samples=6), w, 1.0)]

    def head(u, v):
        s = (v - 0.5) * 2
        return (0.004 + 0.088 * u - 0.012 * s * s * u, hy + s * (0.019 + 0.021 * u ** 1.6) - 0.008 * u)
    out.append((slab(head, lambda u, v: 0.031 * (1 - u) ** 0.9 + 0.0012, nu=14, nv=14), iron, 1.7))
    out.append((slab(lambda u, v: add(head(0.84 + 0.166 * u, v) + (0,), (0, 0, 0)), lambda u, v: 0.0078 * (1 - u) + 0.001, nu=3, nv=14), steel('#c4cad2', 0.24), 0.9))
    out.append((slab(lambda u, v: (-0.03 + 0.04 * u, hy + (v - 0.5) * 0.034), lambda u, v: 0.03, nu=2, nv=2), iron, 0.6))
    out.append((band((0, hy - 0.027, 0), (0, hy + 0.024, 0), 0, 1, 0.0185, 0.0185), iron, 0.6))
    return out


def _dirs(n, squash=1.0):
    for i in range(n):
        y = 1 - 2 * (i + 0.5) / n
        a, r = i * 2.39996, math.sqrt(max(0, 1 - y * y))
        yield kit.norm((math.cos(a) * r, y * squash, math.sin(a) * r))


def mace(length=0.46, head='ball', r=0.062, spikes=22, spike_len=0.042, spike_r=0.011, wood='#4a3220', kind='wood', wrap='#4d2d1b', collars=(), metal=None, fit=None, haft_r=0.0135):
    """head: ball (`spikes` on it), or flanges (`spikes` of them)."""
    metal = metal or paint('#747980', 'metal', rough=0.4)
    fit = fit or paint('iron', 'metal', rough=0.45)
    y0, y1 = -length * 0.32, length * 0.68
    c = (0, y1 - r * 0.6, 0)
    out = shaft(y0, c[1], haft_r, wood, kind, fit, collars, wrap, (y0 + 0.025, y0 + 0.15))
    out.append((lathe([(0, -0.03), (haft_r * 1.3, -0.028), (haft_r * 1.9, 0.0), (0, 0.004)], c=(0, c[1] - r * 0.92, 0), seg=16), fit, 0.6))
    st = steel('#b4bac2', 0.28)
    if head == 'ball':
        o = ball(c, r, sub=4)
        kit.noise_displace(o, 0.0012, 0.02, seed=3)
        out.append((o, metal, 1.4))
        out.append((kit.join([spike(add(c, mul(d, r * 0.94)), d, spike_len, spike_r) for d in _dirs(spikes) if d[1] > -0.86], 'spikes'), st, 1.7))
        out.append((ring(c, r * 1.004, 0.004, seg=32, flat=1.8), fit, 0.4))
    elif head == 'flanges':
        out.append((lathe([(0, -r * 1.2), (0.02, -r * 1.2), (0.026, 0), (0.02, r * 1.2), (0.01, r * 1.5), (0, r * 1.7)], c=c, seg=18), metal, 0.8))
        for i in range(spikes):
            a = i / spikes * 2 * math.pi

            def fl(u, v):
                s = (v - 0.5) * 2
                return (0.018 + (r * 1.15) * u * (1 - 0.62 * abs(s) ** 1.5) , c[1] + s * r * (1.2 - 0.1 * u))
            o = slab(fl, lambda u, v: 0.013 * (1 - u) + 0.0065 - 0.004 * u, nu=8, nv=12, name='flange')
            kit.transform(o, rot=(0, a, 0))
            out.append((o, st if i % 2 else metal, 0.9))
        for s in (-1.15, 1.15):
            out.append((ring((0, c[1] + s * r, 0), 0.024, 0.006, seg=20), paint('bronze', 'metal'), 0.5))
    return out


def dire_flail(handle=0.44):
    fit, metal = paint('iron', 'metal', rough=0.45), paint('#666a71', 'metal', rough=0.4)
    y0, y1 = -handle * 0.4, handle * 0.6
    out = shaft(y0, y1, 0.0145, '#4a3220', 'wood', fit, (y0 + 0.17, 0.08, y1 - 0.02), '#4d2d1b', (y0 + 0.02, y0 + 0.15))
    for k in (-1, 1):
        out.append((limb((k * 0.0135, 0.09, 0), (k * 0.0135, y1, 0), 0.0045, 0.0045, seg=6), fit, 0.4))
        out.append((chain([(k * 0.008, y1 + 0.012, 0), (0.04 + k * 0.012, y1 + 0.045, k * 0.012), (0.1 + k * 0.012, y1 + 0.02, k * 0.014), (0.125 + k * 0.012, y1 - 0.075, k * 0.012)], 0.038, 0.026, 0.0055), fit, 1.4))
    c, r, h = (0.125, y1 - 0.165, 0), 0.044, 0.062
    out.append((kit.shade_flat(lathe([(0, -h - 0.012), (r * 0.8, -h - 0.008), (r, -h + 0.006), (r, h - 0.006), (r * 0.8, h + 0.008), (0, h + 0.014)], c=c, seg=12)), metal, 1.3))
    for y in (-h + 0.01, h - 0.01):
        out.append((ring((c[0], c[1] + y, 0), r * 1.01, 0.0055, seg=28, flat=1.5), fit, 0.5))
    sp = [spike((c[0] + math.cos(a) * r * 0.95, c[1] + y, math.sin(a) * r * 0.95), (math.cos(a), 0, math.sin(a)), 0.036, 0.0105) for j, y in enumerate((-0.032, 0, 0.032)) for a in [(i + 0.5 * j) * math.pi / 3.5 for i in range(7)]]
    sp.append(spike((c[0], c[1] - h, 0), (0, -1, 0), 0.045, 0.013))
    out.append((kit.join(sp, 'spikes'), steel('#b4bac2', 0.28), 1.6))
    return out


def club(length=0.42, r0=0.0165, r1=0.04, bark='#5d4026', wrap='#b39a68', seed=2, knots=7, spikes=0, bands=(), hide=None, gnarl=0.004):
    """A branch, or a whole trunk: spikes and bands arm it, hide wraps its handle."""
    rnd = random.Random(seed)
    y0, y1 = -length * 0.28, length * 0.72
    body = [limb((0, y0, 0), (0, -y0 * 0.75, 0), r0 * 1.12, r0, seg=16), tube([(0, -y0 * 0.55, 0), (r1 * 0.12, y1 * 0.45, 0), (-r1 * 0.1, y1 * 0.78, r1 * 0.08), (0, y1, 0)], [r0, r1 * 0.8, r1, r1 * 0.82], seg=18, samples=6)]
    for _ in range(knots):
        a, y = rnd.uniform(0, 6.28), rnd.uniform(y1 * 0.35, y1 * 0.95)
        body.append(ball((math.cos(a) * r1 * 0.82, y, math.sin(a) * r1 * 0.82), r1 * rnd.uniform(0.22, 0.4), sq=(1, 1.3, 1), sub=2))
    o = kit.fuse(body, 0.005, 1)
    kit.noise_displace(o, gnarl, r1 * 0.55, seed=seed)
    kit.noise_displace(o, gnarl * 0.4, r1 * 0.16, seed=seed + 1)
    out = [(o, paint(bark, 'wood', wash=1.0, edge=0.6, vary=0.1), 2.0)]
    for i in range(16):  # bark cracks
        a = i / 16 * 6.283 + rnd.uniform(-0.1, 0.1)
        ya = rnd.uniform(y1 * 0.3, y1 * 0.6)
        pts = [(math.cos(a + 0.1 * math.sin(q * 3)) * r1 * 0.985, ya + (y1 * 0.9 - ya) * q, math.sin(a + 0.1 * math.sin(q * 3)) * r1 * 0.985) for q in (0, 0.25, 0.5, 0.75, 1)]
        out.append((tube(pts, r1 * 0.05, seg=4, samples=3), paint(dim(bark, 0.45), 'wood'), 0))
    a, b = y0 + 0.02, -y0 * 0.55
    if hide:
        h = limb((0, a, 0), (0, b, 0), r0 * 1.35, r0 * 1.3, seg=16)
        kit.noise_displace(h, r0 * 0.16, r0, seed=4)
        out.append((h, paint(hide, 'fur', edge=0.7), 1.0))
        for i in range(3):
            y = a + (b - a) * (i + 0.5) / 3
            out.append((ring((0, y, 0), r0 * 1.42, r0 * 0.13, rot=(0.25 * (-1) ** i, 0, 0), seg=18), paint('#2c1c12', 'leather'), 0.4))
    else:
        out.append((coil((0, a, 0), (0, b, 0), r0 * 1.1, 11, r0 * 0.2), paint(wrap, 'cloth', edge=0.6), 0.9))
    rust = paint('#6b4634', 'metal', rough=0.62, vary=0.14)
    for t in bands:
        rr = r1 * (0.98 if t > 0.55 else 0.9)
        out.append((band((0, y1 * t - r1 * 0.2, 0), (0, y1 * t + r1 * 0.2, 0), 0, 1, rr * 1.1, rr * 1.12, seg=20), rust, 0.8))
    if spikes:
        sp = []
        for i in range(spikes):
            q = i * 2.39996
            y = y1 * (0.42 + 0.54 * (i + 0.5) / spikes)
            sp.append(spike((math.cos(q) * r1 * 0.8, y, math.sin(q) * r1 * 0.8), (math.cos(q), rnd.uniform(-0.15, 0.3), math.sin(q)), r1 * rnd.uniform(0.75, 1.0), r1 * 0.2, 6))
        out.append((kit.join(sp, 'spikes'), paint('#80756c', 'metal', rough=0.5, vary=0.1), 1.6))
    return out


def lash_path(y, R=0.095, turns=2.6, end=0.12):
    """From a handle's top (0, y): over, then round in flat loops beside it."""
    c = (R + 0.035, y - 0.06, 0)
    pts = [(0, y, 0), (0.012, y + 0.035, 0)]
    n = int(turns * 12)
    for i in range(n + 1):
        t = i / n
        a = 2.3 - t * turns * 2 * math.pi
        r = R * (1 - 0.3 * t)
        pts.append((c[0] + math.cos(a) * r, c[1] + math.sin(a) * r, 0.012 - 0.034 * t + 0.008 * math.sin(a * 2)))
    e = pts[-1]
    a = 2.3 - turns * 2 * math.pi
    pts.append((e[0] + math.sin(a) * end * 0.5 + 0.02, e[1] - math.cos(a) * end * 0.4 - 0.02, 0.0))
    return pts


def braid(path, r0, r1, mat, strands=3, detail=1.0):
    """A tapering cord with its plait baked on."""
    n = len(path)
    out = [(tube(path, [r0 + (r1 - r0) * i / (n - 1) for i in range(n)], seg=8, samples=2, name='lash'), mat, 2.0 * detail)]
    dense = [kit.F(p) for p in kit._spline([kit.V(p) for p in path], 5)]
    for s in range(strands):
        pts = []
        for i, p in enumerate(dense):
            t = i / (len(dense) - 1)
            q = dense[min(i + 1, len(dense) - 1)] if i < len(dense) - 1 else add(p, kit.sub(p, dense[i - 1]))
            u, v = kit._frame(kit.V(kit.sub(q, p)).normalized())
            a = i * 0.8 + s * 2 * math.pi / strands
            r = (r0 + (r1 - r0) * t) * 0.8
            pts.append(kit.F(kit.V(p) + u * (math.cos(a) * r) + v * (math.sin(a) * r)))
        out.append((tube(pts, [max(0.0012, (r0 + (r1 - r0) * i / (len(pts) - 1)) * 0.5) for i in range(len(pts))], seg=5, samples=1), mat, 0))
    return out


def whip(style='leather'):
    """leather, infernal (a barbed chain) or sun (braided gold with thorns)."""
    y0, y1 = -0.085, 0.085
    path = lash_path(y1 + 0.004)
    if style == 'leather':
        brass = paint('#b98a3e', 'metal', rough=0.35)
        out = shaft(y0, y1, 0.0125, '#4a2f1c', 'wood', brass, (y1 - 0.01, y0 + 0.03), '#3a2214', (-0.045, 0.06))
        return out + braid(path, 0.0092, 0.0024, paint('#4a2c19', 'leather', edge=0.7))
    if style == 'infernal':
        black = paint('#2c2a2e', 'metal', rough=0.45)
        out = shaft(y0, y1, 0.0135, '#1f1c1e', 'metal', black, (y1 - 0.012,), '#2a1512', (-0.05, 0.055))
        for k in (-1, 1):
            out.append((tube([(k * 0.01, y1 - 0.01, 0), (k * 0.04, y1 - 0.002, 0), (k * 0.05, y1 + 0.04, 0)], [0.009, 0.0065, 0.0006], seg=8, samples=5), black, 0.8))
        out.append((spike((0, y0 - 0.01, 0), (0, -1, 0), 0.035, 0.011, 6), black, 0.5))
        out.append((chain(path, 0.027, 0.02, 0.0042), black, 1.7))
        dense = [kit.F(p) for p in kit._spline([kit.V(p) for p in path], 3)][6:]
        c = (0.13, y1 - 0.056)
        barbs = []
        for i, p in enumerate(dense[::4]):
            d = kit.norm((p[0] - c[0], p[1] - c[1], 0.35 * (-1) ** i))
            barbs.append(crystal(p, d, 0.026, 0.0052, 4, 0.8))
        out.append((kit.join(barbs, 'barbs'), paint('#ff6a1c', 'glow', emit=2.4), 1.4))
        return out
    gold = paint('gold', 'metal', rough=0.28)
    deep = paint('#a8762c', 'metal', rough=0.4)
    out = shaft(y0, y1, 0.013, '#c08e36', 'metal', gold, (y1 - 0.01, 0.03, -0.03), None, cap=False)
    out.append((coil((0, -0.028, 0), (0, 0.028, 0), 0.0135, 6, 0.003), gold, 0))
    out.append((lathe([(0, 0.008), (0.018, 0.006), (0.02, 0), (0.018, -0.006), (0, -0.008)], c=(0, y0 - 0.014, 0), rot=(math.pi / 2, 0, 0), seg=20), deep, 0.8))
    for i in range(10):
        a = i / 10 * 2 * math.pi
        out.append((spike((math.cos(a) * 0.017, y0 - 0.014 + math.sin(a) * 0.017, 0), (math.cos(a), math.sin(a), 0), 0.02 if i % 2 else 0.013, 0.0055, 5), gold, 0.35))
    out += braid(path, 0.0085, 0.003, gold)
    e, f = path[-1], path[-2]
    d = kit.norm(kit.sub(e, f))
    out.append((kit.join([spike(e, kit.norm(add(d, w)), 0.03, 0.0055, 5) for w in ((0, 0, 0), (0.6, 0.3, 0), (-0.6, -0.3, 0), (0, 0, 0.6), (0, 0, -0.6))], 'thorns'), gold, 0.9))
    return out


def polearm(head, length=0.86, r=0.0115, wood='#7a5a38', kind='wood', collars=(), wrap=None, wrap_at=(-0.05, 0.07), fit=None, grip_at=0.42, cap=True):
    """head(y, fit) -> parts standing on the shaft's top."""
    fit = fit or paint('iron', 'metal', rough=0.42)
    y0, y1 = -length * grip_at, length * (1 - grip_at)
    return shaft(y0, y1, r, wood, kind, fit, [y0 + (y1 - y0) * t for t in collars], wrap, wrap_at, cap) + head(y1, fit)


def socket(y, fit, r=0.0165, h=0.06):
    return (lathe([(0, -h), (r * 0.95, -h), (r, -h + 0.008), (r * 0.8, -h * 0.4), (r * 0.62, 0.01), (0, 0.01)], c=(0, y, 0), seg=16), fit, 0.7)


def spearhead(width=0.05, length=0.16, metal=None, barbs=False, leaf=True):
    def head(y, fit):
        m = metal or steel()
        prof = (lambda t: 0.36 + 0.64 * math.sin(min(1, t / 0.36) * math.pi / 2) if t < 0.36 else max(0.0, 1 - (t - 0.36) / 0.64) ** 0.8) if leaf else (lambda t: 1 - 0.94 * t)
        out = [socket(y, fit), (blade((0, y - 0.004, 0), (0, y + length, 0), width, 0.019, 'ridge', prof), m, 1.8)]
        if barbs:
            for k in (-1, 1):
                out.append((tube([(k * width * 0.36, y + length * 0.3, 0), (k * width * 0.72, y + length * 0.12, 0), (k * width * 0.8, y - length * 0.05, 0)], [0.008, 0.0065, 0.0006], seg=6, sq=0.7, samples=4), m, 0.7))
        return out
    return head


def fork(style='barbed'):
    """Three prongs: barbed (bronze and steel), infernal, or flame (gilded, on a lotus)."""
    def head(y, fit):
        if style == 'flame':
            gold, deep = paint('gold', 'metal', rough=0.26), paint('#b07c2e', 'metal', rough=0.4)
            out = [(lathe([(0, -0.05), (0.015, -0.05), (0.02, -0.02), (0.013, 0), (0.02, 0.018), (0, 0.022)], c=(0, y, 0), seg=18), deep, 0.8)]
            for i in range(8):
                a = i / 8 * 2 * math.pi
                out.append((tube([(math.cos(a) * 0.01, y - 0.006, math.sin(a) * 0.01), (math.cos(a) * 0.032, y + 0.002, math.sin(a) * 0.032), (math.cos(a) * 0.036, y + 0.026, math.sin(a) * 0.036)], [0.006, 0.0095, 0.001], seg=6, samples=4), gold, 0.5))
            flame = lambda t: 0.45 + 0.55 * math.sin(min(1, t / 0.4) * math.pi / 2) if t < 0.4 else max(0.0, 1 - (t - 0.4) / 0.6) ** 0.9
            out.append((blade((0, y + 0.01, 0), (0, y + 0.2, 0), 0.038, 0.015, 'ridge', flame), gold, 1.3))
            for k in (-1, 1):
                out.append((tube([(0, y + 0.014, 0), (k * 0.05, y + 0.024, 0), (k * 0.07, y + 0.07, 0), (k * 0.05, y + 0.115, 0), (k * 0.068, y + 0.165, 0)], [0.009, 0.0095, 0.0125, 0.0095, 0.0006], seg=8, sq=0.6, samples=6), gold, 1.3))
            return out
        dark = style == 'infernal'
        m = paint('#2f2c31', 'metal', rough=0.42) if dark else steel('#b9bfc6', 0.3)
        base = m if dark else paint('bronze', 'metal', rough=0.38)
        out = [socket(y, base, 0.019, 0.075), (ball((0, y + 0.004, 0), 0.02, sq=(1.3, 0.9, 0.9)), base, 0.7)]
        for k in (-1, 0, 1):
            top = y + (0.2 if k == 0 else 0.165)
            bow = 0.02 if dark else 0
            pts = [(0, y, 0), (0, y + 0.08, 0), (0, top, 0)] if k == 0 else [(0, y + 0.004, 0), (k * 0.05, y + 0.016, 0), (k * (0.062 + bow), y + 0.075, 0), (k * (0.06 - bow), top, 0)]
            out.append((tube(pts, [0.011, 0.0095, 0.0075] if k == 0 else [0.012, 0.0105, 0.0095, 0.007], seg=8, samples=6), m if k == 0 or dark else base, 1.0))
            e = pts[-1]
            tip = lambda t: max(0.02, 1 - t)
            out.append((blade((e[0], e[1] - 0.012, 0), (e[0] - (k * 0.012 if dark else 0), e[1] + 0.06, 0), 0.038, 0.013, 'ridge', tip), m, 0.8))
            if dark:
                for q in (0.045, 0.1):
                    out.append((spike((pts[-1][0] * 0.95 + k * 0.012 * (q < 0.08), y + q, 0), (k or (-1 if q < 0.08 else 1), 0.5, 0), 0.03, 0.007, 6), m, 0.4))
                line = [(p[0], p[1], 0.0098) for p in ([kit.lerp(pts[0], pts[-1], t) for t in (0.2, 0.45, 0.7, 1)] if k == 0 else [kit.F(x) for x in kit._spline([kit.V(p) for p in pts], 4)][3:])]
                line = [(p[0] + 0.002 * (-1) ** i, p[1], p[2]) for i, p in enumerate(line)]
                for z in (1, -1):
                    out.append((tube([(p[0], p[1], p[2] * z) for p in line], 0.0026, seg=5, samples=2), paint('#ff7a26', 'glow', emit=2.6), 0))
        return out
    return head


def halberd_head(y, fit):
    m, e = paint('#8b9097', 'metal', rough=0.4), steel('#c4cad2', 0.24)
    hy = y - 0.05
    out = axehead(1, hy, 0.115, 0.17, 0.06, m, e, fit)
    out.append((tube([(0, hy, 0), (-0.05, hy + 0.012, 0), (-0.095, hy - 0.004, 0), (-0.115, hy - 0.04, 0)], [0.02, 0.0165, 0.011, 0.0008], seg=8, sq=0.5, samples=5), m, 1.0))
    out.append((band((0, hy - 0.045, 0), (0, hy + 0.045, 0), 0, 1, 0.019, 0.019, seg=8), fit, 0.8))
    out.append((blade((0, y - 0.01, 0), (0, y + 0.18, 0), 0.03, 0.018, 'ridge', lambda t: 1 - 0.95 * t), e, 1.2))
    for k in (-1, 1):
        out.append((limb((0, hy - 0.04, k * 0.0125), (0, hy - 0.17, k * 0.0125), 0.0045, 0.0035, seg=6), fit, 0.4))
    out.append((rivets([(0, hy - q, k * 0.0165) for k in (-1, 1) for q in (0.07, 0.11, 0.15)], 0.004), e, 0))
    return out


def glaive_head(y, fit):
    brass = paint('#c08a3c', 'metal', rough=0.32)
    prof = lambda t: 0.62 + 0.5 * t if t < 0.66 else 0.95 * math.sqrt(max(0, 1 - ((t - 0.66) / 0.34) ** 1.8))
    out = [(blade((0, y - 0.005, 0), (0, y + 0.3, 0), 0.06, 0.013, 'single', prof, -0.13), steel('#c0c6ce', 0.26), 2.0), socket(y - 0.005, brass, 0.018, 0.05)]
    out.append((tube([(-0.05, y + 0.012, 0), (-0.02, y, 0), (0.02, y, 0), (0.05, y + 0.012, 0)], [0.006, 0.0095, 0.0095, 0.006], seg=8, samples=4), brass, 0.8))
    for k in (-1, 1):
        out.append((ball((k * 0.053, y + 0.013, 0), 0.0095), brass, 0.4))
    return out


def bardiche_head(y, fit):
    m, e = paint('#868b93', 'metal', rough=0.38), steel('#c8ced6', 0.22)
    lo, hi = y - 0.2, y + 0.13

    def cres(u, v, a=0.0, b=1.0):
        uu, s = a + (b - a) * u, (v - 0.5) * 2
        back = 0.022 + 0.022 * (1 - s * s)
        front = 0.028 + 0.092 * math.sqrt(max(0, 1 - (abs(s) ** 2.1)))
        return (back + (front - back) * uu, (lo + hi) / 2 + s * (hi - lo) / 2 + 0.02 * uu * s)
    out = [(slab(cres, lambda u, v: 0.0135 * (1 - u) ** 0.7 + 0.001, nu=14, nv=36), m, 2.0), (slab(lambda u, v: cres(u, v, 0.8, 1.01), lambda u, v: 0.0085 * (1 - u) + 0.001, nu=4, nv=36), e, 1.3)]
    for yy in (y - 0.03, lo + 0.03):
        out.append((band((0, yy - 0.018, 0), (0, yy + 0.018, 0), 0, 1, 0.0175, 0.0175), fit, 0.7))
        out.append((kit.box((0.022, yy, 0), (0.036, 0.024, 0.016), bevel=0.003), fit, 0.6))
    out.append((rivets([(0.032, yy, k * 0.009) for yy in (y - 0.03, lo + 0.03) for k in (-1, 1)], 0.0045), e, 0))
    return out


def moon_staff(length=0.72):
    """A lacquered staff with an outward crescent at each end."""
    fit, m, e = paint('bronze', 'metal', rough=0.38), paint('#969ca4', 'metal', rough=0.34), steel('#ccd2da', 0.22)
    h = length / 2
    out = shaft(-h, h, 0.0125, '#3a1512', 'paint', fit, (-h * 0.55, h * 0.55), '#1f1512', (-0.07, 0.07), cap=False)
    for k in (-1, 1):
        def moon(u, v, a=0.0, b=1.0, k=k):
            uu = a + (b - a) * u
            q = (v - 0.5) * 2 * 1.75
            r0, r1 = 0.066, 0.092
            w = 1 - (abs(v - 0.5) * 2) ** 2.2
            r = r1 - (r1 - r0) * uu * w * 1.25
            return (math.sin(q) * r, k * (h + 0.088 - math.cos(q) * r))
        # the edge runs along the outside of the horns
        out.append((slab(moon, lambda u, v: 0.004 + 0.009 * min(1, u * 2.5), nu=8, nv=40), m, 1.7))
        out.append((slab(lambda u, v, f=moon: f(u, v, -0.05, 0.25), lambda u, v: 0.001 + 0.0085 * u, nu=3, nv=40), e, 1.0))
        out.append((band((0, k * (h - 0.05), 0), (0, k * (h + 0.012), 0), 0, 1, 0.0155, 0.018), fit, 0.7))
    return out
