"""See-through mounds, floating eyes and bodies of water."""

import math
import random

from lib import kit, surface
from lib.kit import add, ball, lathe, lerp, limb, tube
from lib.mats import paint


def jelly(fig, r=0.3, h=0.36, low='#0f7f9c', high='#7fe9f2', alpha=(0.85, 0.68), bubble='#e9fdff', skirt=9, seed=4, core='#1a5f78'):
    """A quivering dome with a wavy skirt, bubbles trapped inside and a darker nucleus."""
    rnd = random.Random(seed)
    fig.bone('hips', None, (0, 0.02, 0), (0, h * 0.35, 0))
    fig.bone('torso', 'hips', (0, h * 0.35, 0), (0, h * 0.7, 0))
    fig.bone('head', 'torso', (0, h * 0.7, 0), (0, h, 0))
    fig.bone('core', 'torso', (0, h * 0.42, 0), (0, h * 0.55, 0))
    for i, (x, z) in enumerate(((0, 1), (0, -1), (1, 0), (-1, 0))):
        fig.bone('lobe%d' % (i + 1), 'hips', (x * r * 0.5, 0.02, z * r * 0.5), (x * r, 0.03, z * r))
    fig.socket('head', (0, h * 0.8, r * 0.7))
    dome = lathe([(0, h), (r * 0.3, h * 0.965), (r * 0.56, h * 0.85), (r * 0.76, h * 0.64), (r * 0.86, h * 0.4), (r * 0.95, h * 0.18), (r * 1.12, h * 0.05), (r * 1.14, 0.006), (r * 0.9, 0.0), (0, 0.0)], seg=72)
    kit.subdiv(dome, 1)

    def wave(p):
        a = math.atan2(p[0], p[2])
        f = kit.smoothstep(h * 0.42, 0.0, p[1])
        g = 1 + f * 0.085 * math.sin(a * skirt) + f * 0.05 * math.sin(a * 4 + 1) + 0.035 * math.sin(a * 3 + p[1] * 14)
        return (p[0] * g + 0.02 * p[1] / h, p[1] * (1 + 0.025 * math.sin(a * 2 + 0.6)), p[2] * g)
    kit.deform(dome, wave)

    def w(p):
        t = kit.smoothstep(h * 0.12, h * 0.5, p[1])
        u = kit.smoothstep(h * 0.55, h * 0.95, p[1])
        d = math.hypot(p[0], p[2]) / r
        e = kit.smoothstep(0.75, 1.1, d) * (1 - t)
        out = {'hips': (1 - t) * (1 - e), 'torso': t * (1 - u), 'head': t * u}
        if e > 0:
            q = (max(0, p[2]), max(0, -p[2]), max(0, p[0]), max(0, -p[0]))
            for i in range(4):
                out['lobe%d' % (i + 1)] = e * q[i] / (sum(q) or 1)
        return out

    fig.ghost(dome, low, weights=w, top=high, alpha=alpha, glow=0.16, rough=0.04)
    glint = paint(bubble, 'glow', emit=0.85)
    bub = [[], []]
    for i in range(34):
        a, y = rnd.uniform(0, 6.283), rnd.uniform(0.1, 0.84) * h
        lim = r * 0.8 * math.sqrt(max(0, 1 - (y / h) ** 2.4))
        d = lim * rnd.uniform(0.3, 0.98)
        bub[y > h * 0.55].append(ball((math.sin(a) * d, y, math.cos(a) * d), rnd.choice((0.0045, 0.006, 0.0085, 0.013)), sub=2))
    fig.add(kit.join(bub[0], 'bubbles'), glint, 'hips', detail=2.2)
    fig.add(kit.join(bub[1], 'bubbles'), glint, 'head', detail=2.0)
    n = ball((0, h * 0.42, -0.01), r * 0.34, sq=(1, 0.8, 0.95), sub=4)
    kit.noise_displace(n, 0.035, 0.08, seed=seed)
    fig.add(n, paint(core, 'glow', emit=0.35, vary=0.2), 'core', detail=1.2)
    # wet slime on the flagstones
    pool = lathe([(0, 0.006), (r * 1.1, 0.006), (r * 1.22, 0.001)], seg=60)
    kit.deform(pool, lambda p: (p[0] * (1 + 0.06 * math.sin(math.atan2(p[0], p[2]) * 5 + 2)), p[1], p[2] * (1 + 0.06 * math.sin(math.atan2(p[0], p[2]) * 5 + 2))))
    fig.add(pool, paint(low, 'gem', rough=0.12), 'base', detail=0.6)


def eyeball(fig, y=0.52, r=0.2, sclera='#e9dfc6', vein='#a3211f', iris=('#0c5a34', '#25c274', '#ffd24a'), pupil='#050403', nerve='#8f3a3a', tendrils=7, seed=6):
    """A huge floating eye looking straight ahead, a ragged nerve and tendrils trailing under it."""
    rnd = random.Random(seed)
    c = (0, y, 0)
    fig.bone('hips', None, (0, y - r * 0.4, 0), (0, y, 0))
    fig.bone('head', 'hips', c, (0, y + r * 0.6, 0))
    fig.bone('torso', 'hips', (0, y - r * 0.4, 0), (0, y - r * 0.2, 0))
    fig.socket('head', (0, y, r * 1.25))
    o = ball(c, r, sub=5)
    kit.inflate(o, (0, y, r), r * 0.62, r * 0.05)  # the cornea's swelling
    lines = []
    for i in range(30):
        a = i / 30 * 2 * math.pi + rnd.uniform(-0.1, 0.1)
        th = math.pi - rnd.uniform(0.2, 0.7)  # from the back towards the iris
        line, b, end = [], a, rnd.uniform(0.62, 1.1)
        n = 9
        for j in range(n):
            t = th + (end - th) * j / (n - 1)
            b += rnd.uniform(-0.12, 0.12)
            line.append(add(c, (math.cos(b) * math.sin(t) * r, math.sin(b) * math.sin(t) * r, math.cos(t) * r)))
        lines.append(line)
        if i % 2:
            t0 = line[5]
            d = kit.sub(t0, c)
            br = [t0]
            for j in range(3):
                br.append(add(br[-1], (rnd.uniform(-0.02, 0.02), rnd.uniform(-0.02, 0.02), 0.018)))
            lines.append(br)
    v = surface.veins(o, lines, r=0.0036, cut=False)
    fig.add(o, paint(sclera, 'skin', rough=0.16, wash=0.5, edge=0.0, grain=0.0, vary=0.03), 'head', detail=2.2)
    fig.add(v, paint(vein, 'skin', rough=0.2, edge=0), 'head', detail=0)

    def cap(r0, r1, lift, mat, detail=0.0, n=48, ridged=0.0):
        """A ring on the eye between two angles, just above its surface."""
        prof = []
        for i in range(7):
            t = r0 + (r1 - r0) * i / 6
            prof.append((math.sin(t) * r * (1.0 + lift), math.cos(t) * r * (1.036 + lift)))
        s = lathe(prof, c=c, seg=n, rot=(math.pi / 2, 0, 0))
        if ridged:
            kit.noise_displace(s, ridged, 0.012, seed=2)
        fig.add(s, mat, 'head', detail=detail)
    cap(0.0, 0.56, 0.006, paint(iris[0], 'glow', emit=0.7), 0.9)
    cap(0.0, 0.47, 0.009, paint(iris[1], 'glow', emit=1.7), 0)
    rays = []
    for i in range(40):
        a = i / 40 * 2 * math.pi
        t0, t1 = 0.13, 0.33 + 0.12 * rnd.random()
        pt = lambda t: add(c, (math.cos(a) * math.sin(t) * r * 1.011, math.sin(a) * math.sin(t) * r * 1.011, math.cos(t) * r * 1.047))
        rays.append(tube([pt(t0), pt((t0 + t1) / 2), pt(t1)], [0.0042, 0.0032, 0.0008], seg=5, samples=2))
    fig.add(kit.join(rays, 'rays'), paint(iris[2], 'glow', emit=2.4), 'head', detail=0)
    fig.add(ball((0, y, r * 1.052), r * 0.4, sq=(0.27, 1, 0.05), sub=4), paint(pupil, 'gem', rough=0.05), 'head', detail=0.7)
    # torn muscle and the nerve behind and below
    flesh = paint(nerve, 'skin', wash=0.95, rough=0.35)
    root = fig.skin('nerve', flesh, voxel=0.005, relax=2, detail=1.0)
    root.add(ball((0, y - r * 0.72, -r * 0.5), r * 0.5, sq=(1.15, 0.7, 1)), 'head')
    for i in range(6):
        a = i / 6 * 2 * math.pi
        root.add(tube([(0, y - r * 0.7, -r * 0.62), (math.cos(a) * r * 0.5, y - r * 0.6 + math.sin(a) * r * 0.42, -r * 0.62), (math.cos(a) * r * 0.86, y - r * 0.32 + math.sin(a) * r * 0.62, -r * 0.42)], [0.03, 0.02, 0.003], seg=8), 'head')
    for i in range(tendrils):
        a = i / tendrils * 2 * math.pi
        x, z = math.cos(a) * r * 0.34, -r * 0.45 + math.sin(a) * r * 0.3
        L = rnd.uniform(0.2, 0.32) if i else 0.36
        p = [(x * 0.7, y - r * 0.9, z)]
        for j in range(1, 6):
            p.append((x * (0.7 + j * 0.22) + 0.018 * math.sin(j * 1.8 + i), y - r * 0.9 - L * j / 5, z * (1 + j * 0.05) + 0.018 * math.cos(j * 1.6 + i * 2)))
        name = 'tail%d' % (i + 1)
        fig.bone(name, 'head', p[0], p[2])
        fig.add(tube(p, [0.019, 0.015, 0.0125, 0.0095, 0.006, 0.001], seg=8, samples=4), flesh, weights=lambda q, n=name, y0=p[0][1]: {'head': 1 - kit.smoothstep(y0, y0 - 0.06, q[1]), n: kit.smoothstep(y0, y0 - 0.06, q[1])}, detail=0.8)


def water_body(fig, J, low='#0b5f86', high='#5fd8dc', foam='#d3e6e8', seed=5):
    """A figure of water on a whirlpool: J from an upper body without legs."""
    rnd = random.Random(seed)
    sw = J['shoulderL'][0]
    hip, waist, y1 = J['hip'], J['waist'], J['shoulderL'][1]
    g = fig.ghost_skin('water', low, voxel=0.0075, relax=3, top=high, alpha=(0.86, 0.66), glow=0.1, rough=0.05, weight_passes=10)
    # the whirlpool: a twisted cone with spiral ridges, in three bones
    H = hip[1]
    n = 9
    for i in range(n):
        t0, t1 = i / n, (i + 1) / n
        R = lambda t: 0.055 + 0.2 * (1 - t) ** 1.9 + 0.045 * t
        cx = lambda t: 0.022 * math.sin(t * 5)
        g.add(limb((cx(t0), 0.012 + H * t0, 0.02 * math.cos(t0 * 5)), (cx(t1), 0.012 + H * t1, 0.02 * math.cos(t1 * 5)), R(t0), R(t1), seg=24), 'tail2' if t0 < 0.3 else 'tail1' if t0 < 0.65 else 'hips')
    crest = []
    for s in range(3):
        pts, rad = [], []
        for i in range(18):
            t = i / 17
            a = s * 2.094 + t * 5.6
            R = 0.075 + 0.205 * (1 - t) ** 1.9 + 0.045 * t
            pts.append((math.sin(a) * R, 0.02 + H * 1.05 * t, math.cos(a) * R))
            rad.append(0.036 * (1 - t) + 0.017)
        for i in range(0, 17, 3):
            t = i / 17
            g.add(tube(pts[i:i + 4], rad[i:i + 4], seg=10, samples=3), 'tail2' if t < 0.3 else 'tail1' if t < 0.65 else 'hips')
        crest.append((pts, rad))
    # trunk: broad and heavy
    g.add(limb(hip, waist, sw * 0.62, sw * 0.68), 'hips')
    g.add(ball(add(J['chest'], (0, 0.01, 0.01)), sw * 0.95, sq=(1.05, 0.95, 0.75)), 'torso')
    for k, side in ((1, 'L'), (-1, 'R')):
        sh, el, ha = J['shoulder' + side], J['elbow' + side], J['hand' + side]
        g.add(ball(add(sh, (0, 0.012, 0)), sw * 0.52, sq=(1.1, 0.95, 1.05)), 'arm' + side)
        g.add(limb(sh, el, sw * 0.36, sw * 0.32), 'arm' + side)
        g.add(limb(el, ha, sw * 0.34, sw * 0.44), 'fore' + side)
        g.add(ball(ha, sw * 0.46), 'item' + side)
        # the wave: a crest curling over from the forearm
        d = kit.norm(kit.sub(ha, el))
        curl = [lerp(el, ha, 0.2), add(lerp(el, ha, 0.8), (k * sw * 0.4, sw * 0.3, -0.01)), add(ha, (k * sw * 0.5, sw * 0.75, 0.05)), add(ha, (k * sw * 0.18, sw * 1.05, 0.12)), add(ha, (-k * sw * 0.02, sw * 0.8, 0.17)), add(ha, (0, sw * 0.5, 0.165))]
        g.add(tube(curl, [sw * 0.26, sw * 0.36, sw * 0.32, sw * 0.24, sw * 0.14, 0.004], seg=12, samples=5), 'item' + side)
        f = [add(p, (k * 0.012, sw * 0.24, 0.012)) for p in curl[1:5]]
        foam_line(fig, f, sw * 0.13, foam, 'item' + side, rnd)
        foam_line(fig, [add(sh, (k * sw * 0.55 * math.sin(a), sw * 0.5 * math.cos(a) + 0.004, z)) for a, z in ((-0.9, 0.05), (-0.2, 0.012), (0.5, -0.02), (1.2, -0.03))], sw * 0.19, foam, 'arm' + side, rnd)
    hd = J['head']
    g.add(limb(J['neck'], hd, sw * 0.34, sw * 0.3), 'torso')
    g.add(ball(hd, sw * 0.5, sq=(0.88, 1.1, 1.0)), 'head')
    # a breaking wave for hair: three crests thrown back from the brow
    for x, h, L in ((0.0, 0.62, 1.0), (0.3, 0.46, 0.8), (-0.3, 0.46, 0.8)):
        crown = [add(hd, (x * sw * 0.9, sw * 0.3, sw * 0.32)), add(hd, (x * sw * 1.2, sw * h, sw * 0.02)), add(hd, (x * sw * 1.5, sw * (h + 0.06), -sw * 0.5 * L)), add(hd, (x * sw * 1.7, sw * (h - 0.2), -sw * 0.95 * L)), add(hd, (x * sw * 1.8, sw * (h - 0.12), -sw * 1.2 * L))]
        g.add(tube(crown, [sw * 0.17, sw * 0.24, sw * 0.22, sw * 0.14, 0.003], seg=12, samples=5), 'head')
        foam_line(fig, [add(p, (0, sw * 0.17, -0.004)) for p in crown[1:5]], sw * 0.1, foam, 'head', rnd, 1.3)
    for k in (-1, 1):
        fig.add(ball(add(hd, (k * sw * 0.19, sw * 0.1, sw * 0.49)), sw * 0.115, sq=(1.35, 0.6, 0.6), rot=(0, 0, k * 0.35), sub=2), paint('#c9fbff', 'glow', emit=2.2), 'head', detail=1.0)
    for pts, rad in crest:
        for a, b, bone in ((0, 7, 'tail2'), (6, 12, 'tail1')):
            foam_line(fig, [(p[0] * 1.13, p[1] + rad[i + a] * 0.7, p[2] * 1.13) for i, p in enumerate(pts[a:b])], 0.013, foam, bone, rnd, 0.6)
    ringp = [(math.sin(a) * 0.29, 0.012, math.cos(a) * 0.29) for a in [i / 14 * 2 * math.pi for i in range(15)]]
    foam_line(fig, ringp, 0.017, foam, 'tail2', rnd, 0.9)
    fig.add(lathe([(0, 0.01), (0.27, 0.01), (0.33, 0.002)], seg=56), paint(low, 'gem', rough=0.08), 'base', detail=0.6)


def foam_line(fig, pts, r, color, bone, rnd, detail=1.0):
    """A ragged string of froth."""
    path = [kit.F(p) for p in kit._spline([kit.V(p) for p in pts], 4)]
    out = []
    for i, p in enumerate(path):
        f = 0.55 + 0.45 * math.sin(math.pi * (i + 0.5) / len(path))
        out.append(ball(add(p, tuple(rnd.uniform(-0.35, 0.35) * r for _ in range(3))), r * f * rnd.uniform(0.75, 1.2), sub=2))
        if rnd.random() < 0.6:
            out.append(ball(add(p, tuple(rnd.uniform(-1.3, 1.3) * r for _ in range(3))), r * 0.4 * rnd.uniform(0.6, 1.2), sub=2))
    o = kit.fuse(out, voxel=max(0.0032, r * 0.16), relax=1)
    fig.add(o, paint(color, 'cloth', rough=0.45, vary=0.05, wash=0.35, edge=0.3, grain=0.1), bone, detail=detail)
