"""What the people of the four further lands wear and carry (figures/<land>_folk.py): the hats, coats, coils, jars, baskets
and furs that more than one of them has. Each takes the Folk first; places are in its own size (f.k) or head radii (f.P).
"""

import math

from families.quadruped import tufts
from families.shapes import band
from lib import kit
from lib.kit import add, ball, box, lathe, lerp, limb, mul, norm, ring, sheet, sub, tube
from lib.mats import paint

HALF = math.pi / 2
TAU = 2 * math.pi


# ---------------------------------------------------------------- stuffs


def oilskin(color, **kw):
    """Cloth dressed with oil: smooth, heavy, with a wet shine."""
    return paint(color, 'leather', **{**dict(rough=0.34, grain=0.1, edge=0.65, wash=0.85, vary=0.07, scale=2.5), **kw})


def linen(color, **kw):
    return paint(color, 'cloth', **{**dict(edge=0.45, wash=0.85, dirt=0.2), **kw})


def wool(color, **kw):
    return paint(color, 'cloth', **{**dict(edge=0.55, wash=0.8, dirt=0.2, scale=1.5), **kw})


def bark(color, **kw):
    """Beaten bark cloth: a long rough grain."""
    return paint(color, 'wood', **{**dict(edge=0.6, wash=0.95, vary=0.12, rough=0.88, scale=1.4), **kw})


def glass(color, emit=0.35):
    return paint(color, 'gem', rough=0.07, emit=emit, vary=0.08)


def fur_paint(color):
    return paint(color, 'fur', grain=0.8, edge=0.6, vary=0.14)


# ---------------------------------------------------------------- faces


def soft_face(f, iris, lips='#a8584a', **o):
    """traders.face for a woman or a child: a lighter brow and jaw, a smaller nose, some colour in the lips."""
    from figures.traders import face
    face(f, iris, **{**dict(age=0.12, brow=0.45, jaw=0.82, chin=0.82, nose=0.8, nose_w=0.85, cheek=0.68, jowl=0.72, mouth=0.35, eye=1.22, lid=0.055), **o})
    if lips:
        P, r = f.P, f.r
        f.fig.add(kit.join([tube([P(-0.2, -0.475, 0.8), P(-0.08, -0.45, 0.895), P(0, -0.462, 0.9), P(0.08, -0.45, 0.895), P(0.2, -0.475, 0.8)], [r * 0.015, r * 0.05, r * 0.045, r * 0.05, r * 0.015], seg=7, samples=3), tube([P(-0.17, -0.56, 0.78), P(0, -0.58, 0.88), P(0.17, -0.56, 0.78)], [r * 0.015, r * 0.06, r * 0.015], seg=7)], 'lips'), paint(lips, 'skin', edge=0.3), 'head', detail=0.6)


def tail_braid(f, color, path, r0=0.24, r1=0.12, n=9, tie=None, bone='torso'):
    """A braid along a path given in head radii."""
    pts = [kit.on_path(path, i / (n - 1)) for i in range(n)]
    o = [ball(f.P(p[0] + 0.05 * (-1) ** i, p[1], p[2]), f.r * (r0 + (r1 - r0) * i / (n - 1)), sq=(1.05, 1.25, 0.95), rot=(0, 0, 0.5 * (-1) ** i), sub=2) for i, p in enumerate(pts)]
    f.fig.add(kit.join(o, 'braid'), paint(color, 'fur', grain=0.7, edge=0.5, vary=0.08), bone, detail=1.0)
    if tie:
        f.fig.add(ring(f.P(*pts[-1]), f.r * r1 * 1.25, f.r * 0.06, seg=14, rseg=6), paint(tie, 'metal'), bone, detail=0.4)


# ---------------------------------------------------------------- hats


def kerchief(f, color):
    """A headscarf tied over one ear."""
    P, r = f.P, f.r
    m = paint(color, 'cloth', edge=0.6) if isinstance(color, str) else color
    f.fig.add(sheet(lambda u, v: P(math.sin((u - 0.5) * 2 * math.pi) * 1.06 * math.cos(v * HALF) ** 0.6, 0.36 + 0.86 * math.sin(v * HALF) - 0.14 * math.cos((u - 0.5) * 2 * math.pi + math.pi), -0.08 + 1.1 * math.cos((u - 0.5) * 2 * math.pi) * math.cos(v * HALF) ** 0.6), 40, 10, r * 0.07, 'scarf'), m, 'head', detail=1.4)
    f.fig.add(kit.join([ball(P(0.75, 0.5, 0.72), r * 0.2, sub=2), tube([P(0.75, 0.5, 0.75), P(1.05, 0.72, 0.85), P(1.25, 0.6, 0.8)], [r * 0.08, r * 0.15, r * 0.03], seg=8, sq=0.5), tube([P(0.75, 0.48, 0.75), P(1.0, 0.3, 0.9), P(1.1, 0.0, 0.85)], [r * 0.08, r * 0.15, r * 0.03], seg=8, sq=0.5)], 'knot'), m, 'head', detail=0.9)


def souwester(f, mat, y=0.42, front=1.5, back=2.5, crown=1.0, tilt=0.0, size=1.0):
    """An oilskin hat: a seamed dome, a short brim turned up in front, a long one down the back of the neck."""
    P, r = f.P, f.r
    turn = lambda x, yy, z: P(x * size, y + yy * math.cos(tilt) + (z + 0.08) * math.sin(tilt), -0.08 + ((z + 0.08) * math.cos(tilt) - yy * math.sin(tilt)) * size)

    def edge(u, v):
        a = u * TAU
        c = math.cos(a)  # 1 in front, -1 behind
        R = 1.0 + ((front if c > 0 else back) * abs(c) ** 1.4 + 1.35 * (1 - abs(c) ** 1.4) - 1.0) * v
        lift = v * v * (0.32 * max(0, c) ** 2 - 0.95 * max(0, -c) ** 1.6 - 0.16 * (1 - abs(c)))
        return turn(math.sin(a) * R, lift, c * R * 1.03 - 0.08)
    f.fig.add(sheet(edge, 48, 8, r * 0.085, 'brim'), mat, f.hb, detail=1.4)

    def dome(u, v):
        a, b = u * TAU, v * HALF
        R = 1.05 * math.cos(b) ** 0.75 * (1 - 0.035 * abs(math.cos(a * 3)) ** 8)
        return turn(math.sin(a) * R, crown * 0.98 * math.sin(b), math.cos(a) * R * 1.03 - 0.08)
    f.fig.add(sheet(dome, 48, 12, r * 0.07, 'dome'), mat, f.hb, detail=1.3)
    f.fig.add(ring(turn(0, 0.08, -0.08), r * 1.06 * size, r * 0.06, rot=(-tilt, 0, 0), sq=1.03, seg=34, flat=1.7), mat, f.hb, detail=0.6)


def knit_cap(f, color, roll=None, y=0.28, h=1.0, slouch=0.0, bobble=None):
    """A knitted cap, its edge rolled up."""
    P, r = f.P, f.r
    m = wool(color)

    def fn(u, v):
        a, b = u * TAU, v * HALF
        R = 1.07 * math.cos(b) ** 0.7 * (1 + 0.025 * math.cos(a * 16) * (1 - v))
        return P(math.sin(a) * R, y + h * math.sin(b) * (1 - 0.1 * slouch), math.cos(a) * R * 1.04 - 0.08 - slouch * v ** 2 * 0.7)
    f.fig.add(sheet(fn, 48, 12, r * 0.09, 'cap'), m, f.hb, detail=1.4)
    f.fig.add(ring(P(0, y + 0.04, -0.08), r * 1.09, r * 0.14, sq=1.04, seg=40, flat=1.4), wool(roll or color), f.hb, detail=0.9)
    if bobble:
        f.fig.add(ball(P(0, y + h, -0.1 - slouch * 0.7), r * 0.27, sub=2), fur_paint(bobble), f.hb, detail=0.6)


def sun_hat(f, color, brim=1.75, fall=1.6, band_=None, y=0.56, crown=0.72, fall_color=None):
    """The waste's hat: a stiff linen brim over face and ears, open behind, where a cloth falls to the shoulders."""
    P, r = f.P, f.r
    m = linen(color)

    def edge(u, v):
        a = (u - 0.5) * 2 * 2.15
        R = 1.0 + (brim - 1.0) * v * (0.72 + 0.28 * math.cos(a * 0.8))
        return P(math.sin(a) * R, y - 0.05 + 0.08 * v * v * math.cos(a) - 0.16 * v * abs(math.sin(a)), math.cos(a) * R - 0.06)
    f.fig.add(sheet(edge, 44, 7, r * 0.085, 'brim'), m, f.hb, detail=1.3)

    def dome(u, v):
        a, b = u * TAU, v * HALF
        R = 1.06 * math.cos(b) ** 0.55
        return P(math.sin(a) * R, y - 0.06 + crown * math.sin(b), math.cos(a) * R * 1.03 - 0.08)
    f.fig.add(sheet(dome, 40, 10, r * 0.08, 'dome'), m, f.hb, detail=1.2)
    f.fig.add(ring(P(0, y + 0.1, -0.08), r * 1.08, r * 0.09, sq=1.03, seg=34, flat=2.0), paint(band_ or '#c46a34', 'cloth', edge=0.6), f.hb, detail=0.7)
    if fall:
        def cloth(u, v):
            a = math.pi + (u - 0.5) * 2 * 1.15
            R = 1.07 + 0.42 * v + 0.05 * math.sin(a * 9) * v
            return P(math.sin(a) * R, y - fall * v, math.cos(a) * R * 1.05 - 0.1)
        top = P(0, -0.75, 0)[1]
        f.fig.add(sheet(cloth, 30, 12, r * 0.07, 'fall'), linen(fall_color or color), weights=lambda p: {'head': 1} if p[1] > top else {'torso': 1}, detail=1.1)


def reed_hat(f, color, brim=2.4, crown=0.8, y=0.42, rows=9, rim=None, dip=0.0):
    """A broad flat hat of plaited reed with a round crown, every turn of the plait showing. dip: the brim hangs."""
    P, r = f.P, f.r
    m = paint(color, 'wood', edge=0.65, wash=1.0, vary=0.1, scale=1.6)
    path = [(0.05, crown), (0.5, crown * 0.97), (0.86, crown * 0.8), (1.04, crown * 0.42), (1.1, 0.06), (1.1 + (brim - 1.1) * 0.35, -0.02 - dip * 0.2), (1.1 + (brim - 1.1) * 0.7, -0.02 - dip * 0.6), (brim, 0.04 - dip)]
    path = [(p[0], p[1]) for p in (kit.F(q) for q in kit._spline([kit.V((x, h, 0)) for x, h in path], 4))]
    f.fig.add(lathe([(0, crown)] + path + [(x * 0.985, h - 0.09) for x, h in reversed(path[9:])] + [(0.96, 0.06), (0, crown * 0.6)], seg=44), m, f.hb, detail=1.5)
    kit.transform(f.fig.parts[-1]['obj'], scale=r, at=P(0, y, -0.06))
    out = [ring(P(0, y + h + 0.015, -0.06), r * x, r * 0.052, seg=44, rseg=6) for x, h in path[4::2]]
    f.fig.add(kit.join(out, 'plait'), m, f.hb, detail=0)
    f.fig.add(ring(P(0, y + 0.13, -0.06), r * 1.1, r * 0.09, seg=36, flat=1.9), paint(rim or color, 'cloth', edge=0.6), f.hb, detail=0.6)
    f.fig.add(ring(P(0, y - dip, -0.06), r * brim, r * 0.07, seg=44), paint(rim, 'cloth') if rim else m, f.hb, detail=0.8)


def ruff(f, color, hood, size=1.0, bone=None):
    """Fur round the opening of a hood (what Folk.hood returned)."""
    r = f.r
    spots = []
    for s in (0, 1):
        for i in range(15):
            for j in range(2):
                p, q = hood(s, 0.1 + 0.58 * (i + 0.5 * j) / 15), hood(0.12 if not s else 0.88, 0.1 + 0.58 * (i + 0.5 * j) / 15)
                d = norm(add(sub(p, q), (0, 0, r * (0.25 - 0.5 * j))))
                spots.append((add(p, mul(d, -0.1 * r)), add(p, mul(d, r * size * f.rnd.uniform(0.42, 0.62)))))
    f.fig.add(tufts(f.rnd, spots, r * 0.23), fur_paint(color), bone or f.hb, detail=2.2)


# ---------------------------------------------------------------- clothes


def coat(f, mat, skirt=0.2, sleeve=0.8, w=1.05, tatter=0.0, puff=0.08, collar=True, folds=7, long=0.35, r=1.06):
    """A coat of one stuff: body, sleeves and a skirt that moves with the legs. Gives the point of its chest at (angle, height)."""
    at = f.vest(mat, long=long, w=w, collar=collar)
    f.sleeves(mat, to=sleeve, r=r, puff=puff)
    f.loincloth(mat, long=skirt, tatter=tatter, w=w * 1.05, belt=None, y=0.01, folds=folds)
    return at


def buttons(f, at, color, xs=(0.0,), n=5, r=0.0085, top=0.86, low=0.05):
    """Buttons down a coat's front, `at` from coat()."""
    J = f.J
    o = [ball(at(x, lerp(J['waist'], J['shoulderL'], low + (top - low) * i / (n - 1))[1], 1.03), r * f.k, sq=(1, 1, 0.6), sub=2) for x in xs for i in range(n)]
    f.fig.add(kit.join(o, 'buttons'), paint(color, 'metal', rough=0.32), 'torso', detail=1.0)


def scarf(f, color, tail=0.15, turns=2, x=0.036, second=None, thick=1.0):
    """A scarf wound round the neck, one end down the chest."""
    k, n, z = f.k, f.J['neck'], f.J['chest'][2]
    m = wool(color)
    f.fig.add(kit.join([ring(add(n, (0, (0.002 + 0.02 * i) * k, 0.006 + 0.004 * i)), f.sw * (0.52 - 0.04 * i), 0.0175 * k * thick, rot=(0.22, 0, 0.08 * (-1) ** i), sq=0.95, seg=32) for i in range(turns)], 'scarf'), m, 'torso', detail=1.1)
    if tail:
        out = f.sw * 1.02
        f.fig.add(sheet(lambda u, v: (x * k + (u - 0.5) * 0.05 * k + 0.012 * k * v, n[1] - (0.0 + tail * v) * k, z + out * (0.62 + 0.42 * math.sin(min(1, v * 2.2) * HALF))), 6, 14, 0.012 * k, 'tail'), wool(second) if second else m, 'torso', detail=0.8)


def stole(f, color, long=0.42, w=0.062, x=0.055, trim=None, out=1.16, tail=0.0):
    """A long band of cloth round the neck, both ends down the front to a share of the way from shoulder to foot."""
    J, k, sw = f.J, f.k, f.sw
    y0, z = J['shoulderL'][1] + 0.035 * k, J['chest'][2]
    end = y0 * (1 - long)
    m = color if not isinstance(color, str) else linen(color)
    wt = lambda p: {'torso': 1} if p[1] > J['waist'][1] else {'hips': 1}

    def fn(q):
        def at(u, v):
            t = min(1.0, v / 0.2)
            X = q * (sw * 0.52 + (x * k - sw * 0.52) * kit.smoothstep(0, 1, t) + (u - 0.5) * w * k)
            zz = z * (1 - 0.7 * v) + sw * (-0.35 + (out + 0.35) * math.sin(t * HALF)) + sw * 0.34 * kit.smoothstep(0.55, 1.0, v)
            return (X, y0 - (y0 - end) * max(0, (v - 0.06) / 0.94), zz + 0.004 * math.sin(v * 18 + u * 3))
        return at
    for q in (-1, 1):
        a = fn(q)
        f.fig.add(sheet(a, 6, 30, 0.008 * k, 'stole'), m, weights=wt, detail=0.9)
        if trim:
            f.fig.add(kit.join([tube([add(a(u, v), (0, 0, 0.005 * k)) for u in (0, 0.5, 1)], 0.0045 * k, seg=6) for v in (0.8, 0.88, 0.96)], 'trim'), paint(trim, 'cloth', edge=0.7), weights=wt, detail=0.6)
    f.fig.add(tube([(sw * 0.52, y0, z - sw * 0.35), (sw * 0.36, J['neck'][1] + 0.012 * k, z - sw * 0.55), (0, J['neck'][1] + 0.012 * k, z - sw * 0.66), (-sw * 0.36, J['neck'][1] + 0.012 * k, z - sw * 0.55), (-sw * 0.52, y0, z - sw * 0.35)], w * 0.42 * k, seg=10, sq=0.35, hint=(0, 1, 0)), m, 'torso', detail=0.7)


def fringe(f, fn, color, v=1.0, n=34, long=0.05, r=0.0145, rows=1, step=0.1, weights=None, bone=None, out=0.35, detail=1.6):
    """Locks of fur along an edge fn(u, v): the hem of a coat, a cape, a cuff."""
    k, spots = f.k, []
    for row in range(rows):
        for i in range(n):
            p = fn((i + 0.5 * (row % 2) + 0.25) / (n + 0.5), v - row * step)
            d = norm((p[0], -abs(p[0]) - 0.12 - 0.5 * abs(p[2]), p[2]))
            spots.append((p, add(p, mul(norm(add(d, (0, -(1 - out), 0))), long * k * f.rnd.uniform(0.8, 1.2)))))
    f.fig.add(tufts(f.rnd, spots, r * k), fur_paint(color), bone, weights=weights, detail=detail)


def shingle(f, fn, one, colors, rows=4, n=20, v0=0.12, v1=0.92, kind='cloth', weights=None, bone='torso', detail=1.8, **kw):
    """Leaves, tags or tiles laid over a surface fn(u, v) in rows like slates: one(point, down, out) makes each."""
    groups = [[] for _ in colors]
    for row in range(rows):
        v = v0 + (v1 - v0) * row / max(1, rows - 1)
        for i in range(n):
            u = min(0.995, max(0.005, (i + 0.5 * (row % 2) + 0.25) / (n + 0.25)))
            p, q = fn(u, v), fn(u, min(1.3, v + 0.08))
            e = fn(min(1, u + 0.01), v)
            down = norm(sub(q, p))
            face = norm(kit.cross(sub(e, p), down))
            if face[0] * p[0] + face[2] * (p[2] - f.J['chest'][2]) < 0:
                face = mul(face, -1)
            groups[f.rnd.randrange(len(colors))].append(one(add(p, mul(face, 0.006 * f.k)), norm(add(down, mul(face, 0.16))), face))
    for g, c in zip(groups, colors):
        if g:
            f.fig.add(kit.join(g, 'shingle'), paint(c, kind, **{**dict(edge=0.65, wash=0.9), **kw}) if isinstance(c, str) else c, None if weights else bone, weights=weights, detail=detail / len(colors))


# ---------------------------------------------------------------- things carried


def slung(f, color, side=1, turns=4, r=0.0095, kind='cloth', low=0.0, wide=1.0):
    """A coil of rope over one shoulder and under the other arm. Gives the lowest point at the hip."""
    J, k, sw = f.J, f.k, f.sw
    y0, y1, z = J['waist'][1] - low * k, J['shoulderL'][1], J['chest'][2]
    out = []
    for i in range(turns):
        o = (i - (turns - 1) / 2) * r * 1.75
        g = (1.0 + 0.045 * (i % 2)) * wide
        loop = [(side * (sw * 0.6 + o * k), y1 + 0.038 * k, z), (side * (sw * 0.42 + o * k), y1 - 0.02 * k, z + sw * 0.84 * g), (-side * (sw * 0.12 - o * k), (y0 + y1) / 2 + o * k * 0.8, z + sw * 1.08 * g), (-side * sw * 0.8 * g, y0 + (0.03 + o) * k, z + sw * 0.76 * g), (-side * sw * 1.12 * g, y0 + (-0.005 + o * 1.3) * k, z), (-side * sw * 0.7 * g, y0 + (0.05 + o) * k, z - sw * 0.85 * g), (side * (sw * 0.2 + o * k), y1 - 0.07 * k, z - sw * 0.98 * g), (side * (sw * 0.52 + o * k), y1 + 0.0 * k, z - sw * 0.7)]
        out.append(tube(loop + [loop[0]], r * k, seg=7, samples=4))
    f.fig.add(kit.join(out, 'coil'), paint(color, kind, grain=1.4, scale=0.5, edge=0.7, wash=1.0), 'torso', detail=1.7)
    return (-side * sw * 1.15 * wide, y0 - 0.01 * k, z)


def jar(f, c, h, r, bone, mat, cork='#8a6238', neck=0.42, lip=True, detail=1.0, water=None):
    """A round-shouldered jar standing at c (its foot)."""
    o = lathe([(0, 0), (0.55 * r, 0), (0.8 * r, 0.08 * h), (r, 0.36 * h), (0.93 * r, 0.6 * h), (neck * r, 0.8 * h), (neck * 0.9 * r, 0.93 * h)] + ([(neck * 1.25 * r, 0.97 * h), (neck * 1.2 * r, h)] if lip else [(neck * 0.9 * r, h)]) + [(0, h)], c=c, seg=22)
    f.fig.add(o, mat, bone, detail=detail)
    if water:
        f.fig.add(ring(add(c, (0, 0.62 * h, 0)), r * 0.94, r * 0.05, seg=22, rseg=5), water, bone, detail=0.2)
    if cork:
        f.fig.add(limb(add(c, (0, 0.96 * h, 0)), add(c, (0, 1.06 * h, 0)), neck * 0.85 * r, neck * 0.95 * r, seg=10, rings=2), paint(cork, 'wood'), bone, detail=0.4)


def basket(f, c, r, h, bone, color='#a07a48', sq=0.8, flare=1.15, rows=6, detail=1.1, weights=None):
    """A woven basket standing at c: rows of withy in and out of its ribs."""
    m = paint(color, 'wood', edge=0.7, wash=1.0, vary=0.12)
    n = 14
    skin = lathe([(0, 0), (r * 0.92, 0), (r * flare * 0.95, h), (r * flare * 0.86, h), (r * 0.8, h * 0.6), (0, h * 0.55)], c=c, seg=28, sq=sq)
    f.fig.add(skin, m, bone, weights=weights, detail=detail)
    rows_ = []
    for i in range(rows):
        t = (i + 0.5) / rows
        R = r * (1 + (flare - 1) * t)
        rows_.append(tube([add(c, (math.sin(a) * R * (1 + 0.035 * math.cos(a * n / 2 + i * math.pi)), h * t, math.cos(a) * R * sq * (1 + 0.035 * math.cos(a * n / 2 + i * math.pi)))) for a in [j / 56 * TAU for j in range(57)]], h / rows * 0.48, seg=5, samples=1))
    f.fig.add(kit.join(rows_, 'weave'), m, bone, weights=weights, detail=0)
    f.fig.add(ring(add(c, (0, h, 0)), r * flare * 0.96, h * 0.075, sq=sq, seg=30), m, bone, weights=weights, detail=0.5)


def pendants(f, points, one, mat, bone='hips', detail=0.8, cord='#3a2416', long=0.04):
    """Things on short cords: one(point) makes what hangs `long` under each point."""
    k = f.k
    f.fig.add(kit.join([tube([p, add(p, (0, -long * k, 0))], 0.0028 * k, seg=5, samples=1) for p in points], 'cords'), f.leather(cord), bone, detail=0.3)
    f.fig.add(kit.join([one(add(p, (0, -long * k, 0))) for p in points], 'hung'), mat, bone, detail=detail)


def round_waist(f, a, y=0.0, out=1.0):
    """A point on the belt at angle a (0 in front, positive to the left)."""
    J, k = f.J, f.k
    R = f.sw * out
    return (math.sin(a) * R, J['waist'][1] + y * k, J['chest'][2] * 0.4 + math.cos(a) * R * 0.86)


def backpack_straps(f, color, w=0.0125):
    """Two straps, over the shoulders and under the arms, for whatever is borne on the back."""
    J, k, sw = f.J, f.k, f.sw
    y1, z = J['shoulderL'][1], J['chest'][2]
    for q in (-1, 1):
        f.fig.add(tube([(q * sw * 0.55, y1 - 0.02 * k, z - sw * 0.85), (q * sw * 0.6, y1 + 0.036 * k, z), (q * sw * 0.64, y1 - 0.02 * k, z + sw * 0.82), (q * sw * 0.76, lerp(J['waist'], J['shoulderL'], 0.45)[1], z + sw * 0.84), (q * sw * 1.0, J['waist'][1] + 0.05 * k, z + sw * 0.1), (q * sw * 0.7, J['waist'][1] + 0.05 * k, z - sw * 0.8)], w * k, seg=8, sq=0.5), f.leather(color), 'torso', detail=0.8)


def toadstools(f, spots, cap='#4ad0ff', stalk='#e8dcc0', emit=1.6, bone='torso'):
    """Fungi that shine: [(root, direction, height)]."""
    caps, stalks = [], []
    for p, d, h in spots:
        d = norm(d)
        stalks.append(tube([p, add(p, mul(d, h * 0.8))], [h * 0.14, h * 0.1], seg=7, samples=2))
        caps.append(kit.aim(lathe([(0, h * 0.42), (h * 0.26, h * 0.34), (h * 0.44, h * 0.1), (h * 0.4, 0), (0, h * 0.1)], seg=14), d, add(p, mul(d, h * 0.66))))
    f.fig.add(kit.join(stalks, 'stalks'), paint(stalk, 'cloth'), bone, detail=0.5)
    f.fig.add(kit.join(caps, 'caps'), paint(cap, 'glow', emit=emit), bone, detail=0.9)
