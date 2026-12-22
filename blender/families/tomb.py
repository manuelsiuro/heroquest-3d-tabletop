"""What the tomb recipes share: linen, headcloths, collars and glyphs."""

import math

from lib import kit
from lib.kit import add, ball, lerp, mul, ring, sheet, tube
from lib.mats import paint

HALF = math.pi / 2


def nemes(fig, P, r, cloth='#1f46b0', stripe='#d8a83a', bone='head', chest=1.0, snake='gold', stripes=15, kind='cloth', crown=True):
    """The striped headcloth: a cap, two wings flaring behind the jaw, two lappets on the breast."""
    c, g = paint(cloth, kind, edge=0.5, rough=0.35), paint(stripe, 'metal', rough=0.3)

    def fn(u, v):
        a = (u - 0.5) * 2 * 2.2 + math.pi
        if v < 0.45:
            e = HALF * (1 - v / 0.45)
            R, y = 1.16 * math.cos(e), 0.28 + 1.0 * math.sin(e)
        else:
            t = (v - 0.45) / 0.55
            R, y = 1.16 + 0.62 * t * abs(math.sin(a)) ** 0.7 + 0.12 * t, 0.28 - 1.5 * t
        return P(math.sin(a) * R, y, math.cos(a) * R * 1.02 - 0.05)
    fig.add(sheet(fn, 44, 26, r * 0.09), c, bone, detail=1.7)
    fig.add(ball(P(0, 0.66, -0.06), r * 1.1, sq=(1, 0.62, 1.0)), c, bone, detail=0.7)
    out = lambda p: add(p, mul(kit.norm(kit.sub(p, P(0, p_y(P, p), 0))), r * 0.045))

    def p_y(P, p):
        o = P(0, 0, 0)
        return (p[1] - o[1]) / r
    lines = [tube([out(fn(i / 30, v)) for i in range(31)], r * 0.055, seg=6, samples=1) for v in [0.12 + 0.86 * (j + 0.5) / stripes for j in range(stripes)]]
    lap = lambda u, v, q: P(q * (0.78 - 0.1 * v) + (u - 0.5) * 0.62, -0.55 - 1.9 * chest * v, 0.45 + 0.75 * math.sin(min(1, v * 1.6) * HALF))
    for q in (-1, 1):
        fig.add(sheet(lambda u, v: lap(u, v, q), 6, 16, r * 0.1), c, bone, detail=0.8)
        lines += [tube([add(lap(u, v, q), (0, 0, r * 0.06)) for u in (0, 0.5, 1)], r * 0.05, seg=6, samples=2) for v in [(j + 0.5) / 7 for j in range(7)]]
    fig.add(kit.join(lines, 'stripes'), g, bone, detail=1.3)
    if crown:
        fig.add(ring(P(0, 0.64, -0.03), r * 1.09, r * 0.095, seg=40, flat=1.7), g, bone, detail=0.7)
    if snake:
        fig.add(tube([P(0, 0.6, 1.08), P(0, 0.95, 1.22), P(0, 1.2, 1.12), P(0, 1.45, 1.25), P(0, 1.5, 1.42)], [r * 0.1, r * 0.12, r * 0.2, r * 0.12, r * 0.05], seg=9, samples=4), paint(snake, 'metal', rough=0.28), bone, detail=0.7)


def collar(f, colors, r=0.13, drop=0.1, y=0.0, trim=None):
    """A broad collar of beads: rings of colour laid one on another, widest first."""
    n = len(colors)
    for i, (c, kind) in enumerate(colors):
        t = 1 - i / (n + 0.6)
        f.mantle(paint(c, kind, rough=0.26, edge=0.5), r=r * t, drop=drop * t ** 2, points=1, jag=0.0, gap=0.0, y=y + 0.0055 * i, trim=trim if i == 0 else None, detail=0.9)


def wrap(f, mat, loose=5, tight=1.0, arms=True, legs=True, torso=True, head=True, seed=2):
    """Linen strips wound round a body; their relief is baked, only a few loose ends are modelled."""
    J, k, rnd = f.J, f.k, f.rnd

    def wound(a, b, r0, r1, n, bone, detail=0.0):
        d = kit.norm(kit.sub(b, a))
        out = []
        for i in range(n):
            t = (i + 0.5) / n
            tilt = kit.norm(add(d, (rnd.uniform(-0.34, 0.34), rnd.uniform(-0.1, 0.1), rnd.uniform(-0.34, 0.34))))
            out.append(kit.aim(ring((0, 0, 0), (r0 + (r1 - r0) * t) * 1.02, 0.0062 * k, seg=26, rseg=6, flat=2.4), tilt, lerp(a, b, t)))
        f.fig.add(kit.join(out, 'wraps'), mat, bone, detail=detail)
    ar, lr, sw = f.arm_r, f.leg_r, f.sw
    for s in 'LR':
        if arms:
            wound(J['shoulder' + s], J['elbow' + s], ar * 1.16, ar * 0.95, int(8 * tight), 'arm' + s, 0.5)
            wound(J['elbow' + s], J['hand' + s], ar * 0.98, ar * 0.72, int(8 * tight), 'fore' + s, 0.5)
        if legs and f.lower == 'legs':
            wound(J['hip' + s], J['knee' + s], lr * 1.2, lr * 0.92, int(8 * tight), 'leg' + s, 0.5)
            wound(J['knee' + s], J['ankle' + s], lr * 0.98, lr * 0.62, int(9 * tight), 'shin' + s, 0.5)
    if torso:
        rows = []
        for i in range(int(13 * tight)):
            t = i / int(13 * tight)
            c = lerp(add(J['hip'], (0, -0.01 * k, 0)), add(J['chest'], (0, 0.07 * k, 0)), t)
            R = sw * (0.84 - 0.05 * math.sin(t * math.pi) + 0.34 * max(0, t - 0.4))
            rows.append(ring(c, R, 0.0068 * k, rot=(rnd.uniform(-0.22, 0.22), 0, rnd.uniform(-0.3, 0.3)), sq=0.87, seg=34, rseg=6, flat=2.4))
        f.fig.add(kit.join(rows, 'wraps'), mat, 'torso', detail=1.1)
    if head:
        P, r = f.P, f.r
        rows = [ring(P(0, y, 0.0), r * math.sqrt(max(0.1, 1 - (y / 1.15) ** 2)) * 1.05, r * 0.085, rot=(rnd.uniform(-0.25, 0.25), 0, rnd.uniform(-0.35, 0.35)), sq=1.05, seg=26, rseg=6, flat=2.2) for y in (-0.85, -0.65, -0.45, -0.28, 0.38, 0.5, 0.65, 0.8, 0.95)]
        f.fig.add(kit.join(rows, 'headwraps'), mat, 'head', detail=1.0)
    for i in range(loose):  # ends that came undone
        s = 'LR'[i % 2]
        q = 1 if s == 'L' else -1
        at, bone = ((lerp(J['elbow' + s], J['hand' + s], 0.6), 'fore' + s), (J['waist'], 'torso'), (lerp(J['hip' + s], J['knee' + s], 0.6) if f.lower == 'legs' else J['hip'], ('leg' + s) if f.lower == 'legs' else 'hips'))[i % 3]
        if bone == 'torso':
            at = add(at, (q * sw * 0.5, 0, sw * 0.6))
        L, w = rnd.uniform(0.1, 0.2) * k, 0.017 * k
        x0, z0 = q * rnd.uniform(0.01, 0.03), rnd.uniform(0.01, 0.03)
        f.fig.add(sheet(lambda u, v: add(at, (x0 + q * 0.03 * v + 0.012 * math.sin(v * 7) + 0.004 * u, -L * v, z0 + (u - 0.5) * 2 * w * (1 - 0.4 * v) + 0.02 * v)), 3, 12, 0.004), mat, bone, detail=0.4)


def glyphs(fig, at, mat, n, rnd, bone='torso', size=0.012, r=0.0018, weights=None):
    """Little signs drawn round points: at(i) -> (point, right, up)."""
    out = []
    for i in range(n):
        p, x, y = at(i)
        G = lambda a, b: add(p, add(mul(x, a * size), mul(y, b * size)))
        k = i % 6
        if k == 0:
            out += [ring(p, size * 0.5, r, rot=(HALF, 0, 0), seg=12, rseg=4)]
        elif k == 1:
            out += [tube([G(-0.7, 0), G(-0.35, 0.5), G(0, 0), G(0.35, 0.5), G(0.7, 0)], r, seg=4, samples=1)]
        elif k == 2:
            out += [tube([G(0, -0.9), G(0, 0.9)], r, seg=4, samples=1), tube([G(-0.5, 0.35), G(0.5, 0.35)], r, seg=4, samples=1)]
        elif k == 3:
            out += [tube([G(-0.7, -0.5), G(-0.2, 0.6), G(0.6, 0.7), G(0.3, 0.1), G(0.7, -0.7)], r, seg=4, samples=2)]
        elif k == 4:
            out += [tube([G(-0.6, 0), G(0, 0.45), G(0.6, 0), G(0, -0.35), G(-0.6, 0)], r, seg=4, samples=2), ball(p, r * 1.6, sub=1)]
        else:
            out += [tube([G(-0.6, 0.6), G(-0.6, -0.6), G(0.6, -0.6), G(0.6, 0.6)], r, seg=4, samples=1)]
    fig.add(kit.join(out, 'glyphs'), mat, bone, weights=weights, detail=0)
