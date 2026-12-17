"""Iron Revenant: an empty suit of dark plate with a cold light in the visor, a torn cape and a greatsword."""

import math

from mathutils import Vector

from lib import kit
from lib.anatomy import arm_dir, biped, boot, cape_weights, fist, mannequin, plinth, skirt_weights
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


def curve(pts, y):
    """Reads a value off a list of (y, value) points."""
    if y <= pts[0][0]:
        return pts[0][1]
    for (y0, v0), (y1, v1) in zip(pts, pts[1:]):
        if y <= y1:
            return v0 + (v1 - v0) * (y - y0) / (y1 - y0)
    return pts[-1][1]


def reach(S, T, upper, fore, k, splay):
    """Arm angles (upper, fore) that put the hand of an arm hanging from shoulder S on the point T."""
    best, prev = None, None
    for i in range(330):
        p = 0.3 - i * 0.006
        E = add(S, mul(arm_dir(p, splay, k), upper))
        f = dist(E, T) - fore
        if prev is not None and (prev[1] > 0) != (f > 0):
            best = p
            break
        if best is None or abs(f) < abs(best[1]):
            best = (p, f)
        prev = (p, f)
    p = best if isinstance(best, float) else best[0]
    E = add(S, mul(arm_dir(p, splay, k), upper))
    d = norm(sub(T, E))
    return (p, splay), (math.atan2(-d[2], -d[1]), k * math.asin(max(-1.0, min(1.0, d[0]))))


def riveted(plate, points, r=0.0045):
    """Rivet heads joined into a plate, so that they are baked onto it."""
    return kit.join([plate] + [ball(p, r, sq=(1, 1, 1), sub=1) for p in points], plate.name)


def build():
    fig = Figure('revenant', height=0.97, base_r=0.4, tris=9600, motion=dict(attack='great', twoHanded=True, cast='hands', shoot='throw', cadence=1.4, stride=0.45, heavy=0.5, twitch=0, armSwing=0.08, lean=0.05, flare='#bfe0ff'))
    # both gauntlets on the grip of the sword, held across the body: the blade rises over the left shoulder
    D = norm((0.5, 0.82, 0.27))
    Hc = (-0.012, 0.585, 0.2)
    upper, fore = 0.175, 0.165
    SY, SW = 0.76, 0.15
    aR, fR = reach((-SW, SY, 0), add(Hc, mul(D, -0.055)), upper, fore, -1, 0.1)
    aL, fL = reach((SW, SY, 0), add(Hc, mul(D, 0.055)), upper, fore, 1, 0.1)
    J = biped(fig, dict(hipY=0.47, hipW=0.068, kneeY=0.265, ankleY=0.05, waistY=0.55, shoulderY=SY, shoulderW=SW, neckY=0.785, headY=0.85, upper=upper, fore=fore, armR=aR, foreR=fR, armL=aL, foreL=fL, stance=0.03, cape=(0.77, -0.1)))
    iron = paint('#565862', 'metal', rough=0.46, metal=0.7, grain=0.8, edge=0.9)
    steel = paint('#80838e', 'metal', rough=0.42, metal=0.75, grain=0.7, edge=0.85)
    brass = paint('#a8873f', 'metal', rough=0.45, metal=0.8, grain=0.6)
    void = paint('#070709', 'paint', wash=0, edge=0, rough=1.0)
    soul = paint('#9fd8ff', 'glow', emit=2.2)
    plinth(fig, 'monster')

    # ------------------------------------------------------------ the darkness inside
    body = fig.skin('void', paint('#121116', 'cloth', edge=0.2), voxel=0.008, detail=0.45)
    mannequin(body, J, dict(arm=0.03, leg=0.04, muscle=0.2, chest=0.82, belly=0.92, hips=0.95, neck=0.042))

    # ------------------------------------------------------------ legs: cuisses, knee cops, greaves, sabatons
    for side, k in (('L', 1), ('R', -1)):
        hp, kn, an = J['hip' + side], J['knee' + side], J['ankle' + side]
        leg, shin = 'leg' + side, 'shin' + side
        fig.add(limb(add(hp, (k * 0.004, -0.035, 0)), add(kn, (0, 0.022, 0)), 0.06, 0.047, bulge=0.004, at=0.3, seg=18, name='cuisse'), iron, leg)
        fig.add(ring(add(kn, (0, 0.03, 0)), 0.047, 0.006, flat=1.4, seg=20), steel, leg)
        cop = ball(add(kn, (0, 0.0, 0.016)), 0.05, sq=(1.0, 1.08, 0.85), name='kneecop')
        fig.add(riveted(cop, [add(kn, (k * 0.046, 0.0, 0.016))], 0.006), steel, leg, detail=1.2)
        fig.add(ball(add(kn, (k * 0.046, 0.0, 0.006)), 0.03, sq=(0.3, 1.1, 1.0), name='wing'), iron, leg)
        fig.add(tube([add(kn, (0, 0.03, 0.05)), add(kn, (0, 0.004, 0.062)), add(kn, (0, -0.03, 0.05))], [0.004, 0.008, 0.004], seg=8, name='ridge'), steel, leg)
        gr = limb(add(kn, (0, -0.028, 0)), add(an, (0, 0.022, 0)), 0.049, 0.04, bulge=0.006, at=0.3, hint=(0, 0, -1), seg=18, name='greave')
        kit.subdiv(gr, 1)
        kit.crease(gr, add(kn, (0, -0.03, 0.05)), add(an, (0, 0.03, 0.041)), 0.008, -0.005)  # a keel down the shin
        fig.add(gr, iron, shin, detail=1.1)
        fig.add(ring(add(an, (0, 0.03, 0)), 0.042, 0.006, flat=1.5, seg=20), brass, shin)
        fig.add(boot(J, side, length=0.092, w=0.046, h=0.044, cuff=0.02), iron, shin)
        for z in (0.022, 0.05):
            fig.add(ring((an[0], 0.02, an[2] + z), 0.046 - z * 0.12, 0.0045, sq=0.84, rot=(math.pi / 2, 0, 0), seg=18, rseg=6), steel, shin)
        # a tasset hanging over the thigh
        ts = box((0, 0, 0), (0.092, 0.115, 0.012), bevel=0.005, name='tasset')
        kit.subdiv(ts, 1)
        kit.deform(ts, lambda p: (p[0] * (1 - 0.35 * smoothstep(0.0, -0.06, p[1])), p[1], p[2] - p[0] * p[0] * 3.0 + 0.004 * math.exp(-((p[0] / 0.012) ** 2))))
        kit.transform(ts, at=(k * 0.082, 0.412, 0.068), rot=(-0.12, k * 0.5, 0))
        tp = (k * 0.082, 0.412, 0.068)
        fig.add(riveted(ts, [add(tp, (k * 0.02, 0.04, 0.008)), add(tp, (-k * 0.025, 0.04, 0.02))]), iron, leg, detail=1.1)

    # ------------------------------------------------------------ fauld: three lames below the waist
    for i in range(3):
        y = 0.548 - i * 0.03
        r = 0.117 + i * 0.009
        lame = lathe([(r - 0.004, y), (r, y - 0.012), (r + 0.007, y - 0.04)], seg=36, sq=0.86, name='lame')
        kit.solidify(lame, 0.006)
        fig.add(lame, steel if i == 1 else iron, weights=skirt_weights(J, 0.3 * (i / 2), 0.55))

    # ------------------------------------------------------------ cuirass
    prof = [(0.53, 0.104), (0.56, 0.108), (0.63, 0.134), (0.7, 0.152), (0.745, 0.146), (0.778, 0.1), (0.792, 0.06)]

    def keel(x, y):
        return max(0.0, 0.032 - abs(x) * 0.42) * smoothstep(0.52, 0.66, y) * smoothstep(0.79, 0.74, y)

    def chest(x, y, lift=0.0):
        """A point on the breastplate."""
        r = curve(prof, y)
        return (x, y, 0.82 * math.sqrt(max(0.0, r * r - x * x)) + keel(x, y) + lift)

    cuirass = lathe([(r, y) for y, r in prof], seg=44, sq=0.82, name='cuirass')
    kit.subdiv(cuirass, 2)
    kit.deform(cuirass, lambda p: (p[0], p[1], p[2] + (keel(p[0], p[1]) if p[2] > 0 else 0.0)))
    kit.noise_displace(cuirass, 0.0016, 0.028, seed=3)  # hammered, battered plate
    kit.solidify(cuirass, 0.006)
    fig.add(cuirass, iron, 'torso', detail=1.3)
    # the plackart: a second plate over the belly, rising to a point
    plack = lathe([(0.111, 0.532), (0.116, 0.565), (0.132, 0.612)], seg=44, sq=0.82, name='plackart')
    kit.subdiv(plack, 2)

    def point_up(p):
        phi = math.atan2(p[0], p[2])
        t = smoothstep(0.565, 0.612, p[1])
        y = p[1] + (0.05 * math.exp(-((phi / 0.42) ** 2)) - 0.018) * t
        r = curve(prof, y) + 0.006
        s = r / max(1e-6, math.hypot(p[0], p[2] / 0.82))
        x, z = p[0] * s, p[2] * s
        return (x, y, z + (keel(x, y) if z > 0 else 0.0))

    kit.deform(plack, point_up)
    kit.solidify(plack, 0.006)
    fig.add(riveted(plack, [chest(sd * x, 0.578 + 0.02 * math.exp(-((x / 0.05) ** 2)), 0.007) for sd in (-1, 1) for x in (0.03, 0.07)]), steel, 'torso', detail=1.2)
    fig.add(ring((0, 0.548, 0), 0.115, 0.0075, sq=0.84, flat=1.5, seg=40), brass, 'torso')
    fig.add(box((0, 0.548, 0.099), (0.034, 0.03, 0.012), bevel=0.004), brass, 'torso')
    gorget = lathe([(0.088, 0.772), (0.078, 0.79), (0.074, 0.806), (0.079, 0.814)], seg=32, sq=0.95, name='gorget')
    kit.solidify(gorget, 0.006)
    fig.add(gorget, steel, 'torso')
    # a rent in the breastplate: the cold light shows through
    rent = [(-0.026, 0.732), (-0.046, 0.71), (-0.037, 0.692), (-0.06, 0.668), (-0.05, 0.652), (-0.07, 0.63)]
    twig = [(-0.037, 0.692), (-0.022, 0.68), (-0.026, 0.664)]
    dark = [tube([chest(x, y, 0.0012) for x, y in rent], [0.003, 0.0075, 0.0085, 0.008, 0.006, 0.0025], seg=8, sq=0.4, samples=3), tube([chest(x, y, 0.0012) for x, y in twig], [0.006, 0.005, 0.002], seg=8, sq=0.4, samples=3)]
    fig.add(kit.join(dark, 'rent'), void, 'torso', detail=1.3)
    light = [tube([chest(x, y, 0.0036) for x, y in rent], [0.001, 0.003, 0.0036, 0.0032, 0.0024, 0.0008], seg=6, sq=0.6, samples=3), tube([chest(x, y, 0.0036) for x, y in twig], [0.0026, 0.002, 0.0008], seg=6, sq=0.6, samples=3)]
    fig.add(kit.join(light, 'rent_light'), soul, 'torso', detail=2.0)

    # ------------------------------------------------------------ pauldrons, arm plates, gauntlets
    gaunt = fig.skin('gauntlets', iron, voxel=0.004, detail=1.4)
    for side, k in (('L', 1), ('R', -1)):
        sh, el, ha = J['shoulder' + side], J['elbow' + side], J['hand' + side]
        arm, fo = 'arm' + side, 'fore' + side
        for i, (r, dy, share) in enumerate(((0.08, 0.02, 0.5), (0.071, -0.01, 0.75), (0.062, -0.04, 1.0))):
            ctr = add(sh, (k * (0.012 + i * 0.016), dy, 0))
            a = -k * 0.36
            nrm = (-math.sin(a), math.cos(a), 0)  # the cut runs through the shoulder, sloping down and out
            pl = ball(ctr, r, sq=(1.0, 0.74, 1.08), rot=(0, 0, a), name='pauldron')
            kit.cut(pl, box(add(add(ctr, (-k * 0.03, -0.006, 0)), mul(nrm, -0.15)), (0.5, 0.3, 0.5), rot=(0, 0, a)))
            kit.noise_displace(pl, 0.0016, 0.026, seed=5 + i)
            kit.solidify(pl, 0.006)
            w = (lambda s, b: lambda p: {'torso': 1 - s, b: s})(share, arm)
            if i == 0:
                rv = [add(ctr, (k * 0.058 * math.cos(t) - k * 0.004, 0.03 - 0.02 * math.cos(t), 0.07 * math.sin(t))) for t in (-1.1, -0.4, 0.4, 1.1)]
                pl = riveted(pl, rv, 0.0055)
                # a brass edge on the top plate
                tr = ball(ctr, r + 0.0035, sq=(1.0, 0.74, 1.08), rot=(0, 0, a), name='trim')
                kit.cut(tr, box(add(add(ctr, (-k * 0.03, -0.006, 0)), mul(nrm, -0.15)), (0.5, 0.3, 0.5), rot=(0, 0, a)))
                kit.cut(tr, box(add(add(ctr, (-k * 0.03, -0.006, 0)), mul(nrm, 0.15 + 0.011)), (0.5, 0.3, 0.5), rot=(0, 0, a)))
                kit.solidify(tr, 0.006)
                fig.add(tr, brass, weights=w)
            fig.add(pl, steel if i == 1 else iron, weights=w, detail=1.3)
        fig.add(limb(lerp(sh, el, 0.3), lerp(sh, el, 0.9), 0.045, 0.04, seg=16, name='rerebrace'), iron, arm)
        cou = ball(el, 0.043, name='couter')
        fig.add(cou, steel, fo)
        out = norm(cross(sub(el, sh), sub(ha, el)))
        out = out if out[0] * k > 0 else mul(out, -1)
        fig.add(aim(ball((0, 0, 0), 0.034, sq=(1.0, 0.28, 1.0), name='fan'), out, add(el, mul(out, 0.036))), iron, fo)
        vb = limb(lerp(el, ha, 0.14), lerp(el, ha, 0.8), 0.04, 0.046, bulge=0.003, at=0.3, seg=16, name='vambrace')
        fig.add(vb, iron, fo, detail=1.1)
        fig.add(aim(ring((0, 0, 0), 0.047, 0.006, flat=1.4, seg=20), sub(ha, el), lerp(el, ha, 0.8)), brass, fo)
        fist(gaunt, J, side, 0.035)
        gaunt.add(limb(lerp(el, ha, 0.78), ha, 0.036, 0.034, name='cuff'), 'item' + side)

    # ------------------------------------------------------------ torn cape
    top = 0.797

    def cape(u, v):
        hw = math.pi * (0.24 + 0.2 * smoothstep(0, 0.5, v))
        phi = math.pi + (u - 0.5) * 2 * hw
        bottom = 0.09 + 0.085 * (0.5 + 0.5 * math.sin(u * 23 + 1)) ** 2 + 0.07 * (0.5 + 0.5 * math.sin(u * 7 + 2))
        y = top - v * (top - bottom)
        drop = top - y
        r = 0.085 + 0.075 * smoothstep(0, 0.06, drop) + 0.055 * smoothstep(0.05, 0.6, drop)
        kf = 1 + math.sin(phi * 9) * 0.07 * v
        return (math.sin(phi) * r * kf, y, math.cos(phi) * r * kf * 0.9 - 0.03 * smoothstep(0, 0.3, drop))

    fig.add(sheet(cape, nu=44, nv=24, thick=0.008), paint('#40191f', 'cloth', wash=0.9, edge=0.45, dirt=0.5), weights=cape_weights(J), detail=1.1)

    # ------------------------------------------------------------ great helm
    c = J['head']
    hprof = [(-0.08, 0.058), (-0.07, 0.0645), (-0.02, 0.066), (0.04, 0.066), (0.06, 0.059), (0.073, 0.038), (0.08, 0.0)]

    def prow(x, y, z):
        """The front of the helm comes to a keel, like the bow of a boat."""
        if z <= 0:
            return z
        return z * 1.1 + 0.02 * max(0.0, 1 - abs(x) / 0.046) * smoothstep(0.079, 0.035, y)

    def helm(phi, y, lift=0.0):
        """A point on the helm: phi = 0 is the front."""
        r = curve(hprof, y) + lift
        x, z = math.sin(phi) * r, math.cos(phi) * r
        return (c[0] + x, c[1] + y, c[2] + prow(x, y, z))

    shell = lathe([(r, y) for y, r in hprof], c=c, seg=44, name='helm')
    kit.subdiv(shell, 1)
    kit.deform(shell, lambda p: (p[0], p[1], c[2] + prow(p[0] - c[0], p[1] - c[1], p[2] - c[2])))
    crown = [helm(i * math.pi / 4 + 0.39, 0.047, 0.003) for i in range(8)]
    fig.add(riveted(shell, crown, 0.0042), iron, 'head', detail=1.6)

    def band(phi0, phi1, y0, y1, lift, nu=24):
        return sheet(lambda u, v: helm(phi0 + (phi1 - phi0) * u, y0 + (y1 - y0) * v, lift), nu=nu, nv=2, thick=0.003)

    fig.add(band(-1.0, 1.0, 0.002, 0.023, 0.001, nu=14), void, 'head', detail=2.0)  # the eye slit
    fig.add(band(-0.88, 0.88, 0.008, 0.017, 0.003, nu=14), soul, 'head', detail=4.0)  # and the light in it
    fig.add(band(-0.085, 0.085, -0.078, 0.058, 0.0045, nu=4), brass, 'head', detail=1.2)  # the bar down the prow
    fig.add(band(0, math.pi * 2, 0.04, 0.054, 0.0016, nu=40), brass, 'head')
    holes = [ball(helm(-0.42 - 0.16 * i, -0.022 - 0.016 * j, 0.0), 0.0034, sub=1) for i in range(3) for j in range(2)]
    fig.add(kit.join(holes, 'breaths'), void, 'head', detail=1.5)
    fig.add(tube([add(c, (0, 0.066, 0.058)), add(c, (0, 0.082, 0.0)), add(c, (0, 0.066, -0.058))], [0.006, 0.02, 0.006], seg=8, sq=0.3, hint=(1, 0, 0), samples=5, name='crest'), steel, 'head')

    # ------------------------------------------------------------ greatsword
    HR, HL = J['handR'], J['handL']
    U = norm(cross((0, 0, 1), D))  # the flat of the blade faces forward
    fig.add(limb(add(HR, mul(D, -0.045)), add(HL, mul(D, 0.045)), 0.0115, 0.0115, seg=10, name='grip'), paint('#1e1a18', 'leather'), 'itemR')
    fig.add(ball(add(HR, mul(D, -0.062)), 0.02, sq=(1, 1, 1), name='pommel'), brass, 'itemR')
    g = add(HL, mul(D, 0.052))
    guard = box((0, 0, 0), (0.19, 0.02, 0.026), bevel=0.007, name='guard')
    kit.subdiv(guard, 1)
    kit.deform(guard, lambda p: (p[0], p[1] - abs(p[0]) * 0.12, p[2]))
    fig.add(aim(guard, D, g, U), iron, 'itemR', detail=1.2)
    fig.add(ball(g, 0.016, sq=(1, 1, 1)), brass, 'itemR')
    L = 0.5
    bl = kit.blade((0, 0, 0), (0, L, 0), 0.052, 0.011, taper=0.8, point=0.13, steps=12)
    fig.add(aim(bl, D, add(g, mul(D, 0.008)), U), paint('#8d919a', 'metal', rough=0.3, grain=0.4), 'itemR', detail=1.5)
    fuller = box((0, L * 0.36, 0), (0.011, L * 0.62, 0.0125), bevel=0.002, name='fuller')
    fig.add(aim(fuller, D, add(g, mul(D, 0.008)), U), paint('#4c4f58', 'metal', rough=0.45), 'itemR')
    fig.socket('itemR', add(g, mul(D, 0.2)))
    fig.finish()
