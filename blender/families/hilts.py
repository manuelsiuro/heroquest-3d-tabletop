"""Sword guards and pommels. A guard is fn(g, w, mat) for a grip whose top is at y = g; a pommel fn(y, mat) hangs from y."""

import math

from lib import kit
from lib.kit import ball, box, lathe, tube
from lib.mats import paint

from .shapes import cut_gem, slab, spike


def _block(g, fit, s=1.0):
    return (box((0, g + 0.009, 0), (0.036 * s, 0.024 * s, 0.028 * s), bevel=0.005), fit, 0.8)


def swept(g, w, fit):
    """A rapier's basket: two quillons, a knuckle bow and rings curling round the hand."""
    out = [_block(g, fit, 0.8), (lathe([(0, 0.0), (0.03, 0.004), (0.045, 0.016), (0.047, 0.016), (0.034, -0.002), (0, -0.006)], c=(0, g + 0.012, 0), seg=28), fit, 1.2)]
    bars = [
        [(0.01, g + 0.01, 0), (0.05, g + 0.004, 0), (0.06, g - 0.05, 0), (0.04, -g - 0.004, 0), (0.008, -g - 0.012, 0)],
        [(0.05, g + 0.004, 0), (0.06, g - 0.02, 0.03), (0.035, g - 0.055, 0.042), (0, g - 0.03, 0.045), (-0.04, g + 0.012, 0.012)],
        [(0.05, g + 0.004, 0), (0.06, g - 0.02, -0.03), (0.035, g - 0.055, -0.042), (0, g - 0.03, -0.045), (-0.04, g + 0.012, -0.012)],
        [(-0.008, g + 0.01, 0), (-0.05, g + 0.012, 0), (-0.075, g + 0.03, 0), (-0.07, g + 0.048, 0), (-0.056, g + 0.042, 0)],
    ]
    for b in bars:
        out.append((tube(b, 0.0042, seg=7, samples=5), fit, 0.9))
    out.append((ball((-0.056, g + 0.042, 0), 0.0065), fit, 0.4))
    return out


def scroll(g, w, fit):
    """An S: one arm curls up, the other down."""
    out = [_block(g, fit)]
    for k in (-1, 1):
        p = [(0, g + 0.009, 0), (k * w * 0.3, g + 0.009 + k * 0.004, 0), (k * w * 0.48, g + 0.009 + k * 0.024, 0), (k * w * 0.42, g + 0.009 + k * 0.042, 0), (k * w * 0.34, g + 0.009 + k * 0.034, 0)]
        out.append((tube(p, [0.01, 0.0085, 0.0075, 0.007, 0.006], seg=9, samples=5), fit, 1.0))
    return out


def angled(g, w, fit):
    """Arms sloping towards the blade, with trefoil ends."""
    out = [_block(g, fit, 1.25)]
    for k in (-1, 1):
        e = (k * w / 2, g + 0.045, 0)
        out.append((tube([(0, g + 0.008, 0), (k * w * 0.25, g + 0.02, 0), e], [0.0125, 0.0095, 0.0085], seg=8, samples=4), fit, 1.0))
        for d in ((k * 0.012, 0.004), (-k * 0.004, 0.013), (k * 0.004, -0.012)):
            out.append((ball((e[0] + d[0], e[1] + d[1], 0), 0.0085), fit, 0.4))
    return out


def horned(g, w, fit):
    """Two twisted horns reaching for the blade."""
    out = [(kit.shade_flat(ball((0, g + 0.01, 0), 0.026, sq=(1.1, 0.8, 0.8), sub=2)), fit, 0.9)]
    for k in (-1, 1):
        p = [(k * 0.01, g + 0.008, 0), (k * w * 0.34, g - 0.004, 0.004), (k * w * 0.54, g + 0.03, 0), (k * w * 0.46, g + 0.085, -0.004)]
        out.append((tube(p, [0.0145, 0.0125, 0.0085, 0.0008], seg=8, samples=6), fit, 1.2))
        out.append((spike((k * w * 0.36, g - 0.004, 0), (k * 0.5, -1, 0), 0.035, 0.007, 6), fit, 0.5))
    return out


def winged(g, w, fit, n=5):
    """A pair of feathered wings."""
    out = [_block(g, fit, 1.1)]
    for k in (-1, 1):
        for i in range(n):
            a = math.radians(4 + 62 * i / (n - 1))
            L = w / 2 * (1 - 0.13 * i)
            o = (k * 0.008, g + 0.008 + 0.003 * i)
            ca, sa = math.cos(a), math.sin(a)

            def quill(u, v, L=L, o=o, ca=ca, sa=sa, k=k):
                x, y = v * L, (u - 0.5) * 0.02 * (0.35 + math.sin(min(1, v * 1.12) * math.pi * 0.86)) + 0.016 * v * v
                return (o[0] + k * (x * ca - y * sa), o[1] + x * sa + y * ca)
            out.append((slab(quill, lambda u, v, i=i: 0.016 - 0.007 * abs(u - 0.5) * 2 - 0.0018 * i, nu=4, nv=12, name='quill'), fit, 0.7))
    return out


GUARDS = {'swept': swept, 'scroll': scroll, 'angled': angled, 'horned': horned, 'winged': winged}


def tear(y, fit):
    return [(lathe([(0, 0.0), (0.008, -0.002), (0.0165, -0.022), (0.0135, -0.036), (0, -0.044)], c=(0, y, 0), seg=18), fit, 0.8)]


def disk(y, fit):
    return [(lathe([(0, 0.002), (0.014, 0.0), (0.024, -0.006), (0.024, -0.013), (0.012, -0.019), (0, -0.02)], c=(0, y, 0), seg=24), fit, 0.8)]


def flare(y, fit):
    """A curved grip's beak."""
    return [(tube([(0, y + 0.006, 0), (-0.004, y - 0.014, 0), (-0.022, y - 0.026, 0)], [0.0125, 0.0175, 0.012], seg=12), fit, 0.9)]


def barbed(y, fit):
    out = [(kit.shade_flat(ball((0, y - 0.014, 0), 0.02, sub=2)), fit, 0.8)]
    for a in range(5):
        q = a * math.pi / 4 - math.pi
        out.append((spike((math.cos(q) * 0.014, y - 0.014 + math.sin(q) * 0.014, 0), (math.cos(q), math.sin(q) - 0.2, 0), 0.026, 0.0065, 6), fit, 0.4))
    return out


def heavy(y, fit):
    return [(kit.shade_flat(lathe([(0, 0.0), (0.015, -0.002), (0.03, -0.018), (0.03, -0.034), (0.016, -0.05), (0, -0.052)], c=(0, y, 0), seg=8)), fit, 1.0)]


def jewel(y, fit, color='#ffe08a', emit=2.2):
    return [(lathe([(0, 0.0), (0.012, -0.001), (0.018, -0.01), (0.014, -0.018), (0, -0.018)], c=(0, y, 0), seg=16), fit, 0.7),
            (cut_gem((0, y - 0.024, 0), 0.0165, 1.2), paint(color, 'gem', emit=emit), 0.6)]


POMMELS = {'tear': tear, 'disk': disk, 'flare': flare, 'barbed': barbed, 'heavy': heavy, 'jewel': jewel}
