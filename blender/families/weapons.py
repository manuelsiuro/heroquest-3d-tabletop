"""Weapons and shields as parts [(obj, material, detail), ...]: upright along y, flat side forward, the grip at the
origin. An item takes them as they are (Prop.extend); a creature holds the same ones (shapes.hold)."""

import math

from lib import kit
from lib.kit import ball, box, lathe, lerp, limb, ring, tube
from lib.mats import paint

from . import hilts
from .shapes import band, blade, chain, coil, rivets, slab, spike


def steel(tone='steel', rough=0.28):
    return paint(tone, 'metal', rough=rough, grain=0.35)


def sword(length=0.42, width=0.05, thick=0.013, section='fuller', profile=None, curve=0.0, guard='flared', guard_w=0.15, pommel='wheel', grip=0.1,
          metal=None, fit=None, wrap='#4a2c1a', cord=None, wrap_kind='leather', side_by_side=(0,)):
    """guard: flared (a cross whose arms widen), bar, disc, or one of hilts.GUARDS. pommel: wheel, ball, or one of
    hilts.POMMELS. side_by_side: where each blade stands across the guard."""
    metal = metal or steel()
    fit = fit or paint('iron', 'metal', rough=0.4)
    leather = paint(wrap, wrap_kind, edge=0.5)
    out = []
    g = grip / 2
    for x in side_by_side:
        out.append((blade((x, g + 0.012, 0), (x, g + 0.012 + length * (1 if x == 0 else 0.93), 0), width, thick, section, profile, curve), metal, 1.7))
    out.append((limb((0, -g, 0), (0, g, 0), 0.0105, 0.0125, bulge=0.002, at=0.5, sq=0.8, name='grip'), leather, 0.8))
    out.append((coil((0, -g + 0.006, 0), (0, g - 0.004, 0), 0.0125, 7, 0.0022), paint(cord or wrap, 'leather', edge=0.8), 0))
    if guard in hilts.GUARDS:
        out += hilts.GUARDS[guard](g, guard_w, fit)
    elif guard == 'flared':
        def arm(u, v):
            x = (u - 0.5) * guard_w
            a = abs(u - 0.5) * 2
            h = 0.017 - 0.006 * math.sin(a * math.pi) + 0.012 * a ** 3
            return (x, g + 0.008 + (v - 0.5) * h + 0.012 * a ** 2)
        o = slab(arm, lambda u, v: 0.02 - 0.006 * abs(u - 0.5) * 2, nu=28, nv=4)
        kit.bevel(o, 0.0025, 2)
        out.append((o, fit, 1.2))
        out.append((box((0, g + 0.009, 0), (0.034, 0.024, 0.026), bevel=0.005), fit, 0.8))
    elif guard == 'bar':
        out.append((box((0, g + 0.008, 0), (guard_w, 0.017, 0.022), bevel=0.005), fit, 1.0))
        for k in (-1, 1):
            out.append((ball((k * guard_w / 2, g + 0.008, 0), 0.013), fit, 0.7))
    else:
        out.append((lathe([(0, 0.004), (guard_w / 2, 0.003), (guard_w / 2, -0.004), (0, -0.004)], c=(0, g + 0.006, 0), seg=32), fit, 1.0))
    if pommel in hilts.POMMELS:
        out += hilts.POMMELS[pommel](-g, fit)
    elif pommel == 'wheel':
        o = lathe([(0, 0.015), (0.011, 0.015), (0.014, 0.0115), (0.021, 0.0105), (0.026, 0.005), (0.026, -0.005), (0.021, -0.0105), (0.014, -0.0115), (0.011, -0.015), (0, -0.015)], c=(0, -g - 0.022, 0), rot=(math.pi / 2, 0, 0), seg=12)
        out.append((kit.shade_flat(o), fit, 1.0))
        out.append((ball((0, -g - 0.05, 0), 0.0055), fit, 0.4))
    else:
        out.append((ball((0, -g - 0.012, 0), 0.02, sq=(1, 0.9, 1)), fit, 1.0))
    return out


def axehead(k, hy, reach, height, neck, metal, edge, fit, beard=0.0):
    """One crescent blade beside a haft at height hy, towards k (-1 or 1). beard: how far its foot hangs."""
    out = []
    def crescent(u, v, lo=0.0, hi=1.0):
        uu = lo + (hi - lo) * u
        s = (v - 0.5) * 2
        horn = 1.0
        hh = neck / 2 + (height / 2 - neck / 2) * uu ** 1.7
        x = 0.008 + reach * uu * (1 - 0.34 * abs(s) ** 2.2 * uu)
        return (k * x, hy + s * hh * horn * (1 + beard * uu ** 2 if s < 0 else 1))
    th = lambda u, v: 0.026 * (1 - u) ** 0.8 + 0.0075 * (1 - max(0, (u - 0.75) / 0.25)) + 0.0008
    out.append((slab(crescent, th, nu=20, nv=28, name='axehead'), metal, 1.7))
    lip = lambda u, v, c=crescent: c(u, v, lo=0.83, hi=1.004)
    out.append((slab(lip, lambda u, v: 0.0105 * (1 - u) + 0.0008, nu=4, nv=28, name='edge'), edge, 1.2))
    for s in (-1, 1):  # an engraved line following the edge
        pts = [crescent(0.68, 0.12 + 0.76 * i / 10) for i in range(11)]
        out.append((tube([(p[0], p[1], s * 0.0085) for p in pts], 0.0016, seg=5, samples=1), fit, 0))
    return out


def axe(length=0.62, blades=2, reach=0.125, height=0.21, neck=0.05, metal=None, edge=None, wood='#5a3c24', fit=None, top='spike', grip_at=0.35, bands=(0.2, 0.42, 0.62), beard=0.0, wrap='#3a2416'):
    """A crescent axe; the grip (origin) lies grip_at of the way up the haft."""
    metal = metal or paint('#8b9097', 'metal', rough=0.42)
    edge = edge or steel('#c4cad2', 0.24)
    fit = fit or paint('iron', 'metal', rough=0.45)
    w = paint(wood, 'wood')
    y0, y1 = -length * grip_at, length * (1 - grip_at)
    hy = y1 - height * 0.42
    out = [(limb((0, y0, 0), (0, y1, 0), 0.0125, 0.0125, seg=14, name='haft'), w, 0.9)]
    out.append((lathe([(0, -0.02), (0.012, -0.02), (0.018, -0.008), (0.0165, 0.02), (0, 0.02)], c=(0, y0, 0), seg=16), fit, 0.6))
    for t in bands:
        y = y0 + (hy - height * 0.3 - y0) * t / max(bands)
        out.append((band((0, y - 0.008, 0), (0, y + 0.008, 0), 0, 1, 0.0148, 0.0148), fit, 0.4))
    out.append((coil((0, -0.05, 0), (0, 0.05, 0), 0.0132, 8, 0.0024), paint(wrap, 'leather', edge=0.6), 0))
    for k in ((-1, 1) if blades == 2 else (1,)):
        out += axehead(k, hy, reach, height, neck, metal, edge, fit, beard)
    out.append((band((0, hy - neck * 0.62, 0), (0, hy + neck * 0.62, 0), 0, 1, 0.022, 0.022, seg=8), fit, 0.9))
    if blades == 1:
        out.append((spike((-0.015, hy, 0), (-1, 0, 0), 0.07, 0.013, 6), metal, 0.7))
    if top == 'spike':
        o = lathe([(0, 0.105), (0.02, 0.035), (0.0125, 0.0), (0, 0.0)], c=(0, y1 - 0.012, 0), seg=4)
        out.append((kit.shade_flat(o), edge, 0.8))
    return out


def flail(handle=0.3, links=0.15, ball_r=0.056, studs='blunt', wood='#4a3220', metal=None, fit=None, drop=None):
    """drop: the chain's path from the handle's top (default: up, over and down beside it)."""
    metal = metal or paint('#6d7177', 'metal', rough=0.42)
    fit = fit or paint('iron', 'metal', rough=0.45)
    y0, y1 = -handle * 0.35, handle * 0.65
    out = [(limb((0, y0, 0), (0, y1, 0), 0.0135, 0.0125, seg=14), paint(wood, 'wood'), 0.9)]
    out.append((limb((0, y0 + 0.012, 0), (0, y1 - 0.07, 0), 0.0155, 0.0148, seg=16), paint('#4d2d1b', 'leather'), 0.9))
    out.append((coil((0, y0 + 0.016, 0), (0, y1 - 0.074, 0), 0.0155, 13, 0.0026), paint('#5e3822', 'leather', edge=0.7), 0))
    out.append((lathe([(0, -0.018), (0.014, -0.016), (0.019, 0), (0.016, 0.012), (0, 0.012)], c=(0, y0, 0), seg=16), fit, 0.6))
    out.append((band((0, y1 - 0.045, 0), (0, y1, 0), 0, 1, 0.0165, 0.0175), fit, 0.6))
    out.append((ring((0, y1 + 0.016, 0), 0.0125, 0.0042, rot=(math.pi / 2, 0, 0), seg=18), fit, 0.6))
    drop = drop or [(0, y1 + 0.024, 0), (0.035, y1 + 0.05, 0), (0.085, y1 + 0.03, 0.0), (0.108, y1 - links * 0.35, 0), (0.112, y1 - links * 0.62, 0)]
    out.append((chain(drop, 0.036, 0.024, 0.0045), fit, 1.7))
    e = drop[-1]
    c = (e[0], e[1] - ball_r - 0.014, e[2])
    out.append((ring((c[0], c[1] + ball_r + 0.007, c[2]), 0.0105, 0.004, rot=(math.pi / 2, 0, 0), seg=16), fit, 0.5))
    head = ball(c, ball_r, sub=4)
    kit.noise_displace(head, 0.0012, 0.02, seed=5)
    out.append((head, metal, 1.4))
    out.append((ring(c, ball_r * 1.005, 0.0045, seg=32, flat=1.6), fit, 0.5))
    n = 26 if studs == 'blunt' else 20
    st = []
    for i in range(n):
        y = 1 - 2 * (i + 0.5) / n
        a = i * 2.39996
        r = math.sqrt(1 - y * y)
        d = (math.cos(a) * r, y, math.sin(a) * r)
        b0 = kit.add(c, kit.mul(d, ball_r * 0.96))
        st.append(tube([b0, kit.add(b0, kit.mul(d, 0.014))], [0.0088, 0.0058], seg=8, samples=2) if studs == 'blunt' else spike(b0, d, 0.034, 0.0095))
    out.append((kit.join(st, 'studs'), steel('#a7adb5', 0.32), 1.5))
    return out


def crossbow(span=0.42, stock=0.44, wood='#3d2817', metal=None, fit=None, brass=None):
    """Lies along z when held; built upright here: the butt at the foot, the stirrup on top, the groove forward."""
    metal = metal or steel('#9ba1a9', 0.32)
    fit = fit or paint('iron', 'metal', rough=0.42)
    brass = brass or paint('#c08a3c', 'metal', rough=0.35)
    w = paint(wood, 'wood', edge=0.5)
    y0, y1 = -stock * 0.42, stock * 0.58
    out = []

    def tiller(u, v):
        y = y0 + (y1 - y0) * v
        wide = 0.044 - 0.012 * kit.smoothstep(0.1, 0.42, v) + 0.01 * kit.smoothstep(0.7, 0.92, v)
        return ((u - 0.5) * wide, y, -0.012 * kit.smoothstep(0.3, 0.0, v))
    body = slab(tiller, lambda u, v: 0.05 + 0.022 * kit.smoothstep(0.3, 0.02, v) - 0.008 * math.sin(v * math.pi), nu=6, nv=40)
    kit.bevel(body, 0.006, 3)
    out.append((body, w, 1.4))
    for k in (-1, 1):  # carved panels
        for a, b in ((0.03, 0.2), (0.42, 0.6)):
            ya, yb = y0 + (y1 - y0) * a, y0 + (y1 - y0) * b
            out.append((tube([(k * 0.0185, ya, 0.012), (k * 0.0195, (ya + yb) / 2, -0.012), (k * 0.0175, yb, 0.012)], 0.0028, seg=6, samples=8), brass, 0))
    zf = 0.024
    out.append((box((0, (y1 + 0.02) / 2 + 0.01, zf), (0.02, y1 - 0.05, 0.007), bevel=0.002), brass, 0.7))
    out.append((box((0, (y1 + 0.02) / 2 + 0.01, zf + 0.0035), (0.008, y1 - 0.05, 0.004)), paint('#1a120c', 'wood'), 0))
    # the prod: thick in the middle, curved back at the tips
    yp = y1 - 0.035
    tips = {}
    n = 9
    pts, rad = [], []
    for i in range(n):
        s = (i / (n - 1) - 0.5) * 2
        pts.append((s * span / 2, yp + 0.012 - 0.085 * abs(s) ** 1.9, zf - 0.004))
        rad.append(0.0135 - 0.007 * abs(s))
    out.append((tube(pts, rad, seg=10, sq=0.62, samples=5, name='prod'), metal, 1.5))
    for k, p in ((-1, pts[0]), (1, pts[-1])):
        out.append((ball((p[0], p[1], p[2]), 0.0095), fit, 0.5))
        tips[k] = p
    for x in (-0.016, 0.016):  # bindings
        out.append((tube([(x - 0.012, yp - 0.03, zf + 0.012), (x, yp + 0.01, zf + 0.014), (x + 0.012, yp + 0.03, zf + 0.01)], 0.0045, seg=6), paint('#8a7350', 'cloth'), 0.5))
    nut = (0, 0.045, zf + 0.006)
    out.append((tube([tips[-1], nut, tips[1]], 0.0028, seg=6, samples=1, name='string'), paint('#d8c8a0', 'cloth'), 0.7))
    out.append((lathe([(0, 0.012), (0.012, 0.012), (0.012, -0.012), (0, -0.012)], c=(0, 0.042, zf), rot=(0, 0, math.pi / 2), seg=16), brass, 0.6))
    # stirrup
    s = [(-0.02, y1 - 0.004, 0), (-0.036, y1 + 0.03, 0), (-0.032, y1 + 0.07, 0), (0, y1 + 0.082, 0), (0.032, y1 + 0.07, 0), (0.036, y1 + 0.03, 0), (0.02, y1 - 0.004, 0)]
    out.append((tube(s, 0.0062, seg=8, samples=5, name='stirrup'), metal, 1.0))
    out.append((box((0, y1 - 0.006, 0), (0.05, 0.028, 0.056), bevel=0.006), fit, 0.8))
    # trigger lever under the stock
    out.append((tube([(0, 0.05, -0.022), (0, 0.02, -0.046), (0, -0.05, -0.052), (0, -0.09, -0.06)], [0.0055, 0.0055, 0.0048, 0.006], seg=8, name='lever'), brass, 0.8))
    out.append((box((0, y0 - 0.002, -0.012), (0.05, 0.016, 0.078), bevel=0.005), fit, 0.7))
    # a bolt in the groove
    out.append((limb((0, 0.05, zf + 0.009), (0, y1 + 0.015, zf + 0.009), 0.0045, 0.0045, seg=8), paint('#8a6a42', 'wood'), 0.5))
    out.append((kit.shade_flat(lathe([(0, 0.045), (0.0105, 0.012), (0.005, 0), (0, 0)], c=(0, y1 + 0.012, zf + 0.009), seg=4)), metal, 0.5))
    return out


def kite(height=0.5, width=0.3, face='#6b4a2c', charge='#a02a20', rim=None, boss=None, device='chevron', bulge=0.06):
    """A teardrop shield, its face forward, centred on the grip."""
    rim = rim or paint('iron', 'metal', rough=0.42)
    boss = boss or steel('#a7adb5', 0.32)

    def half(v):  # half width at v (0 top .. 1 point)
        return width / 2 * (math.sqrt(max(0, 1 - ((0.3 - v) / 0.3) ** 2)) if v < 0.3 else math.cos((v - 0.3) / 0.7 * math.pi / 2) ** 0.8)

    def P(s, v, lift=0.0):
        x = s * half(v)
        return (x, height * (0.42 - v), bulge * (1 - (x / (width / 2)) ** 2) - bulge * 0.35 * ((v - 0.4) / 0.6) ** 2 + lift)

    e = 0.004
    out = [(kit.sheet(lambda u, v: P((u - 0.5) * 2, e + (1 - 2 * e) * v), 24, 40, 0.012, 'board'), paint(face, 'leather', edge=0.5, vary=0.09, dirt=0.25, grain=0.25), 2.0)]
    edge = [P(1, v) for v in [e + (1 - 2 * e) * (0.5 - 0.5 * math.cos(math.pi * i / 22)) for i in range(23)]]
    loop = edge + [(-x, y, z) for x, y, z in reversed(edge)]
    out.append((tube(loop + [loop[0]], 0.0088, seg=8, sq=1.0, samples=1, name='rim'), rim, 1.6))
    red = paint(charge, 'paint', edge=0.45, wash=0.5, vary=0.09, rough=0.6)
    if device == 'chevron':
        def stripe(u, v):
            s = (u - 0.5) * 2 * 0.95
            vv = 0.2 + 0.26 * abs(s) + 0.17 * v
            return P(s, vv, 0.0075)
        o = kit.sheet(stripe, 24, 4, 0.004, 'chevron')
        out.append((o, red, 0))
    elif device == 'cross':
        out.append((kit.sheet(lambda u, v: P((u - 0.5) * 0.28, 0.02 + 0.95 * v, 0.0075), 4, 30, 0.004), red, 0))
        out.append((kit.sheet(lambda u, v: P((u - 0.5) * 1.92, 0.26 + 0.09 * v, 0.0075), 24, 4, 0.004), red, 0))
    c = P(0, 0.42)
    out.append((lathe([(0, 0.036), (0.016, 0.033), (0.03, 0.022), (0.036, 0.008), (0.05, 0.005), (0.05, -0.002), (0, -0.002)], c=(0, c[1], c[2] + 0.004), rot=(math.pi / 2, 0, 0), seg=28), boss, 1.1))
    pts = [kit.add(lerp(p, (0, p[1], p[2]), 0.075), (0, 0, 0.009)) for p in loop[1::3]]
    pts += [(math.cos(a) * 0.043, c[1] + math.sin(a) * 0.043, c[2] + 0.011) for a in [i * math.pi / 3 for i in range(6)]]
    out.append((rivets(pts, 0.0058), boss, 0))
    out.append((tube([(-0.05, c[1], c[2] - 0.012), (0, c[1], c[2] - 0.045), (0.05, c[1], c[2] - 0.012)], 0.008, seg=8), paint('#3a2416', 'leather'), 0.5))
    return out
