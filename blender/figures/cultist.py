"""Ash Cultist: an ash-grey robe, a deep hood over a pale mask with ember slits, a brazier on a staff."""

import math

from mathutils import Vector

from lib import kit
from lib.anatomy import biped, boot, fist, mannequin, open_hand, plinth, robe_weights
from lib.figure import Figure
from lib.kit import add, ball, box, dist, lathe, lerp, limb, mul, norm, ring, sheet, smoothstep, sub, tube
from lib.mats import paint


def dot(a, b):
    return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]


def cross(a, b):
    return (a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0])


def aim(o, d, at=(0, 0, 0), x=None):
    """Turns a shape built along +y at the origin so that +y points along d, then moves it to `at`.
    `x` (optional) is where the shape's local x should point (made square to d)."""
    d = norm(d)
    if x is None:
        q = Vector((0, 1, 0)).rotation_difference(Vector(d))
        A = Vector(at)
        return kit.deform(o, lambda p: tuple(q @ Vector(p) + A))
    u = norm(sub(x, mul(d, dot(x, d))))
    w = cross(u, d)
    return kit.deform(o, lambda p: tuple(at[i] + u[i] * p[0] + d[i] * p[1] + w[i] * p[2] for i in range(3)))


def bell_sleeve(el, ha):
    """A wide sleeve, open at the wrist, that hangs lower underneath."""
    d = norm(sub(ha, el))
    L = dist(el, ha) * 0.84
    o = lathe([(0.024, -0.034), (0.036, -0.008), (0.04, L * 0.3), (0.05, L * 0.7), (0.062, L)], seg=24)
    kit.subdiv(o, 1)

    def sag(p):
        t = smoothstep(0.0, L, p[1])
        phi = math.atan2(p[2], p[0])  # 0 is underneath
        under = max(0.0, math.cos(phi))
        return (p[0] + under * 0.034 * t * t, p[1] + under * 0.022 * t * t + math.sin(phi * 5) * 0.005 * t, p[2])

    kit.deform(o, sag)
    kit.solidify(o, 0.006)
    return aim(o, d, lerp(el, ha, 0.1), x=(0, -1, 0))


def build():
    fig = Figure('cultist', height=0.82, base_r=0.36, tris=10000, motion=dict(attack='thrust', cast='brazier', shoot='throw', cadence=1.5, stride=0.45, heavy=0.1, twitch=0.1, armSwing=0.15, lean=0.06, flare='#ff7a2a'))
    J = biped(fig, dict(hipY=0.42, hipW=0.05, kneeY=0.23, ankleY=0.045, waistY=0.5, shoulderY=0.65, shoulderW=0.1, neckY=0.68, headY=0.74, upper=0.14, fore=0.13, armR=(-0.25, 0.25), foreR=(-0.7, 0.1), armL=(-0.4, 0.28), foreL=(-1.05, 0.3), hunch=0.02))
    robe = paint('#77716b', 'cloth', dirt=0.55)
    cowl = paint('#514c49', 'cloth', edge=0.5)
    soot = paint('#2b2727', 'cloth', edge=0.5)
    dark = paint('#3c3836', 'cloth')
    flesh = paint('#b8b0a4', 'skin', wash=0.8)
    rope = paint('#8a7452', 'cloth', wash=0.9, grain=1.2)
    iron = paint('blackiron', 'metal', grain=0.8)
    ember = paint('#ff8a30', 'glow', emit=3.0)
    plinth(fig, 'monster')

    # ------------------------------------------------------------ body of the robe, sleeves, hands
    top = fig.skin('robe', robe, voxel=0.005)
    mannequin(top, J, dict(arm=0.03, muscle=0.2, chest=1.0, belly=1.06, hips=1.0, neck=0.03, parts=('torso', 'arms')))
    hands = fig.skin('hands', flesh, voxel=0.003, detail=1.5)
    fist(hands, J, 'R', 0.024)
    open_hand(hands, J, 'L', 0.023)
    for side in ('L', 'R'):
        fig.add(bell_sleeve(J['elbow' + side], J['hand' + side]), robe, 'fore' + side, detail=1.2)
        # what shows of the legs under the hem
        fig.add(boot(J, side, length=0.055, w=0.03, h=0.027, cuff=0.06), paint('#2a2420', 'leather'), 'shin' + side, detail=0.6)
        fig.add(limb(J['hip' + side], J['knee' + side], 0.04, 0.032, seg=10, rings=3), dark, 'leg' + side, detail=0.3)
        fig.add(limb(J['knee' + side], J['ankle' + side], 0.032, 0.027, seg=10, rings=3), dark, 'shin' + side, detail=0.3)

    # ------------------------------------------------------------ the skirt of the robe: deep folds, a ragged, sooty hem
    skirt = lathe([(0.076, 0.525), (0.082, 0.49), (0.096, 0.43), (0.112, 0.32), (0.132, 0.18), (0.152, 0.07), (0.16, 0.024)], seg=56, sq=0.86)
    kit.subdiv(skirt, 1)

    def folds(p):
        t = smoothstep(0.48, 0.06, p[1])
        phi = math.atan2(p[0], p[2])
        k = 1 + (math.sin(phi * 9 + 0.4) * 0.06 + math.sin(phi * 16 + 1.3) * 0.022) * t
        hem = smoothstep(0.12, 0.024, p[1])
        y = p[1] + ((0.5 + 0.5 * math.sin(phi * 11 + 0.7)) * 0.03 + (0.5 + 0.5 * math.sin(phi * 5)) * 0.018) * hem
        back = smoothstep(0.02, -0.1, p[2]) * t
        return (p[0] * k, y, p[2] * k - 0.025 * back)

    kit.deform(skirt, folds)
    kit.solidify(skirt, 0.008)
    fig.add(skirt, robe, weights=robe_weights(J, 0.45), detail=1.2)

    # ------------------------------------------------------------ soot-black tabard with an ember sigil
    def tab_z(y):
        pts = ((0.2, 0.134), (0.3, 0.118), (0.44, 0.094), (0.5, 0.07), (0.56, 0.094), (0.6, 0.098), (0.66, 0.07))
        for (y0, z0), (y1, z1) in zip(pts, pts[1:]):
            if y <= y1:
                return z0 + (z1 - z0) * max(0.0, (y - y0) / (y1 - y0))
        return pts[-1][1]

    def tab(u, v):
        y = 0.655 - v * 0.44
        half = 0.034 + 0.02 * v
        x = (u * 2 - 1) * half
        y -= (0.5 + 0.5 * math.sin(u * 17)) * 0.03 * smoothstep(0.8, 1.0, v)  # torn end
        return (x, y, tab_z(y) - x * x * 3.2)

    fig.add(sheet(tab, nu=10, nv=30, thick=0.006), soot, weights=robe_weights(J, 0.45))

    def back_z(y):
        pts = ((0.2, -0.166), (0.3, -0.14), (0.44, -0.1), (0.5, -0.076), (0.56, -0.07), (0.66, -0.06))
        for (y0, z0), (y1, z1) in zip(pts, pts[1:]):
            if y <= y1:
                return z0 + (z1 - z0) * max(0.0, (y - y0) / (y1 - y0))
        return pts[-1][1]

    def back_tab(u, v):
        y = 0.64 - v * 0.33
        x = (1 - u * 2) * (0.036 + 0.02 * v)
        y -= (0.5 + 0.5 * math.sin(u * 13 + 1)) * 0.035 * smoothstep(0.75, 1.0, v)
        return (x, y, back_z(y) + x * x * 3.2)

    fig.add(sheet(back_tab, nu=10, nv=24, thick=0.006), soot, weights=robe_weights(J, 0.45))
    def on_tab(x, y):
        return (x, y, tab_z(y) - x * x * 3.2 + 0.0045)

    # the sigil: an ember over three rising peaks of ash
    sig = []
    for y, w in ((0.582, 0.013), (0.562, 0.019), (0.542, 0.025)):
        for sd in (-1, 1):
            sig.append(limb(on_tab(sd * w, y - w * 0.85), on_tab(0, y), 0.003, 0.003, seg=6, rings=2))
    fig.add(kit.join(sig, 'sigil'), ember, 'torso', detail=1.6)

    # ------------------------------------------------------------ rope belt, its hanging ends, a ritual knife
    fig.add(ring((0, 0.5, 0.002), 0.086, 0.0085, sq=0.86, seg=36), rope, 'hips')
    fig.add(ring((0, 0.487, 0.002), 0.087, 0.007, sq=0.86, seg=36), rope, 'hips')
    fig.add(ball((0.05, 0.494, 0.066), 0.015, sq=(1, 0.9, 0.8)), rope, 'hips')
    for i, (dx, ln) in enumerate(((0.0, 0.15), (0.016, 0.115))):
        fig.add(tube([(0.05 + dx * 0.3, 0.49, 0.07), (0.058 + dx, 0.43, 0.094), (0.06 + dx, 0.49 - ln, 0.11 + ln * 0.08)], [0.006, 0.0055, 0.0075], seg=8), rope, weights=robe_weights(J, 0.45))
    kn = kit.blade((-0.05, 0.492, 0.082), (-0.022, 0.4, 0.108), 0.022, 0.005, taper=0.75, point=0.35, curve=0.14, single=True)
    fig.add(kn, paint('bronze', 'metal', rough=0.45), 'hips', detail=1.2)
    fig.add(limb((-0.062, 0.54, 0.074), (-0.051, 0.497, 0.082), 0.0065, 0.0075, seg=8), paint('#d8cfb4', 'bone'), 'hips')
    fig.add(ball((-0.064, 0.546, 0.073), 0.009), paint('bronze', 'metal'), 'hips')

    # ------------------------------------------------------------ mantle over the shoulders
    mantle = lathe([(0.04, 0.704), (0.085, 0.698), (0.128, 0.676), (0.15, 0.635), (0.157, 0.585)], seg=40, sq=0.7)
    kit.subdiv(mantle, 1)

    def drape(p):
        t = smoothstep(0.66, 0.585, p[1])
        phi = math.atan2(p[0], p[2])
        k = 1 + math.sin(phi * 10) * 0.03 * t
        y = p[1] + ((0.5 + 0.5 * math.sin(phi * 7 + 1.0)) * 0.03 - 0.02 * math.cos(phi) ** 2) * t
        return (p[0] * k, y, p[2] * k + 0.016)

    kit.deform(mantle, drape)
    kit.noise_displace(mantle, 0.003, 0.04, seed=3)
    kit.solidify(mantle, 0.007)

    def mantle_w(p):
        w = smoothstep(0.08, 0.14, abs(p[0])) * 0.5
        return {'torso': 1 - w, ('armL' if p[0] > 0 else 'armR'): w}

    fig.add(mantle, cowl, weights=mantle_w, detail=1.2)

    # ------------------------------------------------------------ hood, the dark inside it, the mask
    c = J['head']

    def P(x, y, z):
        return (c[0] + x, c[1] + y, c[2] + z)

    void = paint('#0c0a0a', 'paint', wash=0, edge=0, rough=1.0)
    fig.add(ball(P(0, 0.0, -0.014), 0.056, sq=(0.95, 1.1, 0.95)), void, 'head', detail=0.4)
    fig.add(limb((0, 0.66, 0.008), P(0, -0.04, -0.014), 0.024, 0.024, seg=10, rings=2), void, 'torso', detail=0.3)
    fig.add(ring((0, 0.692, 0.012), 0.068, 0.012, sq=1.0, flat=0.9, seg=28), cowl, 'torso')
    hood = ball(P(0, 0.008, -0.012), 0.087, sq=(0.97, 1.04, 1.1), name='hood')
    kit.cut(hood, ball(P(0, -0.016, 0.078), 0.068, sq=(0.8, 1.14, 1.0)))
    kit.cut(hood, box(P(0, -0.134, 0), (0.3, 0.1, 0.3)))

    def peak(p):
        back = max(0.0, c[2] - 0.012 - p[2]) / 0.085
        up = smoothstep(c[1] - 0.03, c[1] + 0.06, p[1])
        k = back * back * up
        brim = smoothstep(c[1] + 0.0, c[1] + 0.06, p[1]) * smoothstep(c[2] + 0.01, c[2] + 0.07, p[2])
        return (p[0] * (1 - 0.72 * k), p[1] + 0.03 * k - 0.1 * k * k + 0.006 * brim, p[2] - 0.135 * k + 0.022 * brim)

    kit.deform(hood, peak)
    kit.solidify(hood, 0.007, 1)
    kit.subdiv(hood, 1)
    kit.noise_displace(hood, 0.003, 0.035, seed=5)
    fig.add(hood, cowl, 'head', detail=1.5)

    # a long pale mask, narrowing to the chin
    mc, mr = (0.0, 0.004, 0.022), (0.04, 0.06, 0.042)

    def taper(y):
        return 0.62 + 0.38 * smoothstep(-0.05, 0.012, y)

    def M(x, y, lift=0.0):
        """A point on the face of the mask (x, y from the head's centre)."""
        k = 1 - (x / taper(y) / mr[0]) ** 2 - ((y - mc[1]) / mr[1]) ** 2
        return P(x, y, mc[2] + mr[2] * math.sqrt(max(0.0, k)) + lift)

    mask = ball(P(*mc), 0.05, sq=(mr[0] / 0.05, mr[1] / 0.05, mr[2] / 0.05), sub=4, name='mask')
    kit.cut(mask, box(P(0, 0, -0.068), (0.3, 0.3, 0.2)))  # only the front of it
    kit.deform(mask, lambda p: (c[0] + (p[0] - c[0]) * taper(p[1] - c[1]), p[1], p[2]))
    for sd in (-1, 1):
        kit.cut(mask, box(P(sd * 0.018, 0.012, 0.056), (0.025, 0.0062, 0.04), rot=(0, 0, sd * 0.26)))
    kit.solidify(mask, 0.005)
    fig.add(mask, paint('#efe9dc', 'paint', wash=0.4, edge=0.5), 'head', detail=2.4)
    sootp = paint('#2a2626', 'paint', wash=0, edge=0, rough=0.9)
    marks = []
    for sd in (-1, 1):
        e = M(sd * 0.018, 0.012, -0.0035)
        fig.add(ball(e, 0.0115, sq=(1, 0.22, 0.52), rot=(0, 0, sd * 0.26), sub=2, name='slit'), ember, 'head', detail=1.6)
        # soot run down from the eyes
        marks.append(tube([M(sd * 0.019, 0.004, 0.0012), M(sd * 0.0185, -0.014, 0.0012), M(sd * 0.015, -0.036, 0.0012)], [0.0034, 0.003, 0.0016], seg=6))
    marks.append(tube([M(0.008, 0.058, 0.001), M(0.002, 0.044, 0.001), M(0.007, 0.032, 0.001), M(0.001, 0.02, 0.001)], [0.0018, 0.0024, 0.0024, 0.0014], seg=6))  # a crack in the brow
    fig.add(kit.join(marks, 'marks'), sootp, 'head', detail=3.0)

    # ------------------------------------------------------------ staff and brazier
    H = J['handR']
    foot = (H[0] + 0.004, 0.012, H[2] + 0.03)
    T = (H[0] - 0.004, 0.84, H[2] - 0.004)
    wood = paint('#3d2c20', 'wood')
    fig.add(tube([foot, lerp(foot, T, 0.3), add(H, (0.002, 0, 0)), add(lerp(foot, T, 0.78), (-0.004, 0, 0.003)), T], [0.0125, 0.0115, 0.011, 0.011, 0.012], seg=10), wood, 'itemR', detail=1.2)
    fig.add(limb(add(foot, (0, -0.004, 0)), add(foot, (0, 0.03, 0)), 0.014, 0.014, seg=10, rings=2), iron, 'itemR')
    for dy in (0.045, -0.04):
        fig.add(ring(add(H, (0, dy, 0)), 0.0125, 0.004, seg=12, rseg=6, flat=1.5), rope, 'itemR')
    fig.add(limb(add(T, (0, -0.03, 0)), add(T, (0, 0.006, 0)), 0.015, 0.019, seg=12, rings=2), iron, 'itemR')
    bowl = lathe([(0, -0.002), (0.02, 0.002), (0.036, 0.022), (0.042, 0.046), (0.046, 0.049), (0.043, 0.055), (0.036, 0.049), (0, 0.043)], c=T, seg=20)
    kit.subdiv(bowl, 1)
    fig.add(bowl, iron, 'itemR', detail=1.4)
    prongs = []
    for i in range(4):
        a = i * math.pi / 2 + 0.4
        cx, cz = math.cos(a), math.sin(a)
        prongs.append(tube([add(T, (cx * 0.04, 0.046, cz * 0.04)), add(T, (cx * 0.056, 0.07, cz * 0.056)), add(T, (cx * 0.05, 0.1, cz * 0.05))], [0.006, 0.005, 0.0008], seg=6))
    fig.add(kit.join(prongs, 'prongs'), iron, 'itemR', detail=1.3)
    coals = ball(add(T, (0, 0.047, 0)), 0.034, sq=(1, 0.34, 1), name='coals')
    kit.noise_displace(coals, 0.004, 0.012, seed=7)
    fig.add(coals, paint('#ff6a1e', 'glow', emit=2.5), 'itemR')
    lumps = [ball(add(T, (math.cos(a) * 0.02, 0.055, math.sin(a) * 0.02)), 0.0085, sub=1) for a in (0.3, 2.2, 4.3)]
    fig.add(kit.join(lumps, 'lumps'), paint('#1c1412', 'stone'), 'itemR')
    fl = add(T, (0, 0.05, 0))
    fig.add(tube([fl, add(fl, (0.006, 0.035, 0.004)), add(fl, (-0.005, 0.07, -0.004)), add(fl, (0.004, 0.1, 0.0))], [0.022, 0.02, 0.011, 0.0006], seg=10, samples=5), paint('#ff8426', 'glow', emit=3.0), 'itemR', detail=1.3)
    fig.add(tube([add(fl, (-0.014, 0, 0.008)), add(fl, (-0.022, 0.03, 0.012)), add(fl, (-0.016, 0.058, 0.008))], [0.011, 0.009, 0.0006], seg=8), paint('#ff8426', 'glow', emit=3.0), 'itemR')
    fig.add(tube([add(fl, (0.012, 0, -0.01)), add(fl, (0.02, 0.026, -0.014)), add(fl, (0.014, 0.048, -0.012))], [0.01, 0.008, 0.0006], seg=8), paint('#ff8426', 'glow', emit=3.0), 'itemR')
    fig.add(tube([add(fl, (0, 0.004, 0.012)), add(fl, (0.003, 0.03, 0.016)), add(fl, (0, 0.058, 0.012))], [0.012, 0.01, 0.0006], seg=8), paint('#ffe08a', 'glow', emit=4.0), 'itemR')
    fig.socket('itemR', add(fl, (0, 0.05, 0)))
    fig.finish()
