"""Hats, halos and other finishing touches that several figures share."""

import math

from lib import kit
from lib.kit import add, ball, lathe, limb, mul, ring, sheet, tube
from lib.mats import paint

from .shapes import spike
from .wings import feather


def hat(f, cloth, brim=2.0, crown=1.0, peak=0.0, sag=0.0, curl=0.0, band='#2a1c14', kind='cloth', lean=0.0, seed=1, y=0.55, wave=0.0):
    """A wide-brimmed hat. peak: 0 a round crown .. 1 a wizard's cone. curl: the brim's sides turn up. sag, wave: age."""
    P, r = f.P, f.r
    m = paint(cloth, kind, wash=0.95, edge=0.55, vary=0.12) if isinstance(cloth, str) else cloth

    def edge(u, v):
        a = u * 2 * math.pi
        R = 0.98 + (brim - 0.98) * v
        lift = curl * abs(math.sin(a)) ** 1.5 * v * v - sag * v * v * (0.6 + 0.4 * math.cos(a)) + wave * math.sin(a * 5 + seed) * v * v
        return P(math.sin(a) * R, y + lift, math.cos(a) * R * 1.04 - 0.08)
    f.fig.add(sheet(edge, 44, 7, r * 0.08), m, f.hb, detail=1.3)
    H = crown * (0.85 + 1.3 * peak)
    out = []
    n = 6
    pts = [P(lean * (i / n) ** 2, y + H * i / n, -0.08 - (0.5 * peak + abs(lean) * 0.4) * (i / n) ** 2) for i in range(n + 1)]
    rad = [r * (1.03 - (0.98 * peak + 0.2 * (1 - peak)) * (i / n) ** (1.0 if peak else 2.0)) for i in range(n + 1)]
    out.append(tube(pts, rad, seg=26, samples=4))
    if not peak:
        out.append(ball(pts[-1], rad[-1] * 1.0, sq=(1, 0.3, 1)))
    o = kit.join(out, 'crown')
    if wave:
        kit.noise_displace(o, r * 0.1 * min(1, wave * 5), r * 0.5, seed=seed)
    f.fig.add(o, m, f.hb, detail=1.3)
    if band:
        f.fig.add(ring(P(0, y + 0.14, -0.09), r * 1.05, r * 0.1, seg=34, flat=2.0), band if not isinstance(band, str) else paint(band, 'leather'), f.hb, detail=0.6)


def plume(f, at, color, long=2.2, wide=0.4, d=(0.5, 0.7, -0.9), droop=0.6, tip=None):
    """One great curling feather; at in head radii."""
    P, r = f.P, f.r
    d = kit.norm(d)
    side = kit.norm((d[2], 0.0, -d[0]))
    spine = lambda v: add(at, add(mul(d, long * v), (0, -droop * long * v ** 2.4, 0)))
    fn = lambda u, v: P(*add(spine(v), add(mul(side, (u - 0.5) * 2 * wide * math.sin(min(1.0, 0.12 + v) * 2.75) ** 0.7 * (1 + 0.12 * math.sin(v * 40))), (0, 0.1 * (2 * u - 1) ** 2, 0))))
    m = paint(color, 'fur', grain=0.7, edge=0.6)
    f.fig.add(sheet(fn, 8, 26, r * 0.07), m, f.hb, detail=1.0)
    f.fig.add(tube([P(*add(spine(i / 5), (0, 0.05, 0))) for i in range(6)], [r * 0.06, r * 0.055, r * 0.05, r * 0.04, r * 0.03, r * 0.01], seg=6), paint(tip or '#efe6d0', 'bone'), f.hb, detail=0.4)


def halo(f, mat, R=1.8, r=0.1, rays=0, long=0.8, at=(0, 0.35, -0.8), gaps=(), ray_r=0.12):
    """A ring behind the head, whole or broken (gaps: pairs of angles in turns), with rays."""
    P, q = f.P, f.r
    c = P(*at)
    p = lambda a, k=1.0: add(c, (math.sin(a) * R * q * k, math.cos(a) * R * q * k, 0))
    if gaps:
        arcs = []
        for a0, a1, off in gaps:
            pts = [add(p((a0 + (a1 - a0) * i / 8) * 6.283), mul(kit.norm((math.sin((a0 + a1) * 3.1416), math.cos((a0 + a1) * 3.1416), 0)), off * q)) for i in range(9)]
            arcs.append(tube(pts, [r * q * 0.3] + [r * q] * 7 + [r * q * 0.3], seg=8, samples=2))
        f.fig.add(kit.join(arcs, 'halo'), mat, f.hb, detail=1.0)
    else:
        f.fig.add(ring(c, R * q, r * q, rot=(math.pi / 2, 0, 0), seg=44), mat, f.hb, detail=1.0)
    if rays:
        f.fig.add(kit.join([spike(p(a), (math.sin(a), math.cos(a), 0), q * long * (1 if i % 2 == 0 else 0.6), q * ray_r, 6) for i, a in enumerate([j / rays * 6.283 for j in range(rays)]) if math.cos(a) > -0.8], 'rays'), mat, f.hb, detail=1.0)


def cap(f, mat, rim=None, y=0.1, h=1.2, w=1.1, nasal=False, ridge=False, brim=0.0):
    """An open helm: the face stays bare."""
    P, r = f.P, f.r
    prof = [(0, h), (0.5 * w, h * 0.92), (0.88 * w, h * 0.55), (w, y + 0.12)] + ([(w + brim, y)] if brim else []) + [(w * 0.94, y + 0.1), (0.8 * w, h * 0.5), (0, h * 0.9)]
    o = lathe(prof, seg=34, sq=1.06)
    kit.transform(o, scale=r, at=P(0, 0.12, -0.1))
    f.fig.add(o, mat, f.hb, detail=1.2)
    t = rim or mat
    f.fig.add(ring(P(0, y + 0.24, -0.1), r * w * 1.02, r * 0.07, sq=1.06, seg=34, flat=1.6), t, f.hb, detail=0.6)
    if ridge:
        f.fig.add(tube([P(0, 0.4, 1.02 * w), P(0, h + 0.1, 0.45), P(0, h + 0.2, -0.3), P(0, 0.5, -1.2 * w)], [r * 0.07, r * 0.12, r * 0.12, r * 0.06], seg=8), t, f.hb, detail=0.6)
    if nasal:
        f.fig.add(tube([P(0, 0.45, 1.06 * w), P(0, 0.1, 1.2), P(0, -0.2, 1.22)], [r * 0.09, r * 0.12, r * 0.06], seg=7), t, f.hb, detail=0.5)


def cheeks(f, color, n=4):
    """Fur or feather tufts that sweep back from the jaw."""
    P, r = f.P, f.r
    f.fig.add(kit.join([tube([P(q * (0.72 + 0.05 * i), -0.05 - 0.22 * i, 0.15), P(q * (1.12 + 0.03 * i), -0.25 - 0.3 * i, 0.0), P(q * (1.15 - 0.1 * i), -0.75 - 0.32 * i, 0.05)], [r * 0.17, r * 0.18, r * 0.01], seg=6) for q in (-1, 1) for i in range(n)], 'cheeks'), paint(color, 'fur', grain=0.6, edge=0.3), f.hb, detail=0.9)


def vials(f, colors, y=-0.035, r=0.0125, out=0.94):
    """Corked glass on the belt."""
    w, R = f.J['waist'], f.sw * out
    glass, corks = {}, []
    for i, c in enumerate(colors):
        a = -1.1 + 2.2 * i / max(1, len(colors) - 1)
        p = (math.sin(a) * R, w[1] + y * f.k, w[2] + math.cos(a) * R * 0.88)
        k = f.k * r / 0.0125
        o = lathe([(0, -0.022 * k), (0.011 * k, -0.02 * k), (0.0135 * k, -0.006 * k), (0.006 * k, 0.008 * k), (0.0055 * k, 0.018 * k), (0, 0.018 * k)], c=p, seg=12)
        glass.setdefault(c, []).append(o)
        corks.append(limb(add(p, (0, 0.016 * k, 0)), add(p, (0, 0.026 * k, 0)), 0.006 * k, 0.0065 * k, seg=8))
    for c, o in glass.items():
        f.fig.add(kit.join(o, 'vials'), paint(c, 'gem', rough=0.05, emit=0.5), 'torso', detail=0.7)
    f.fig.add(kit.join(corks, 'corks'), paint('#8a6238', 'wood'), 'torso', detail=0.4)


def face_paint(f, color, lines, w=0.07):
    """Stripes on the face; lines of points in head radii."""
    P, r = f.P, f.r
    f.fig.add(kit.join([tube([P(*p) for p in pts], [r * w * 0.5] + [r * w] * (len(pts) - 2) + [r * w * 0.4], seg=6, sq=0.6) for pts in lines], 'paint'), paint(color, 'paint'), f.hb, detail=0)


def quills(f, mats, n=5, long=0.12, at=(0.0, 0.0), bone='torso'):
    """A few feathers tied to the belt."""
    w = f.J['waist']
    for i in range(n):
        a = at[0] + (i - (n - 1) / 2) * 0.28
        p = (math.sin(a) * f.sw * 0.92, w[1] + at[1] - 0.012, w[2] + math.cos(a) * f.sw * 0.8)
        f.fig.add(feather(p, kit.norm((math.sin(a) * 0.35, -1, math.cos(a) * 0.3)), long * f.k, 0.018 * f.k, (math.sin(a), 0, math.cos(a))), mats[i % len(mats)], bone, detail=0.4)
