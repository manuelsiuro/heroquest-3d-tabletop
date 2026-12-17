"""Vault Skeleton: bare bones, ember eyes, a notched rusty sword, a cracked shield and scraps of armour."""

import math

from mathutils import Vector

from lib import kit
from lib.anatomy import biped, plinth, skirt_weights
from lib.figure import Figure
from lib.kit import add, ball, box, lathe, lerp, limb, mul, norm, ring, smoothstep, sub, tube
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


def bony_hand(skin, bone, H, fore, grip, k):
    """Finger bones curled round a handle that runs through H along `grip`."""
    g = norm(grip)
    a = norm(sub(fore, mul(g, dot(fore, g))))  # from the wrist across the handle
    b = cross(g, a)
    if b[0] * k < 0:
        b = mul(b, -1)
    skin.add(ball(sub(H, mul(a, 0.015)), 0.0125, sq=(1, 1, 1), name='palm'), bone)

    def at(t, deg, ra=0.0135):
        r = math.radians(deg)
        return add(add(H, mul(g, t)), add(mul(a, math.cos(r) * ra), mul(b, math.sin(r) * ra)))

    for i in range(4):
        t = (i - 1.5) * 0.0088
        skin.add(tube([at(t, 165), at(t, 100), at(t, 25), at(t, -50), at(t, -115)], [0.0054, 0.0052, 0.005, 0.0046, 0.004], seg=8, name='finger'), bone)
    skin.add(tube([at(-0.021, 195), at(-0.021, 250), at(-0.019, 305)], [0.0056, 0.005, 0.0042], seg=8, name='thumb'), bone)


def build():
    fig = Figure('skeleton', height=0.78, base_r=0.36, tris=8600, motion=dict(attack='slash', cast='hands', shoot='throw', cadence=1.8, stride=0.55, heavy=0.1, twitch=0.25, armSwing=0.3, lean=0.06, flare='#ff7a2a'))
    J = biped(fig, dict(hipY=0.4, hipW=0.05, kneeY=0.22, ankleY=0.04, waistY=0.45, shoulderY=0.63, shoulderW=0.11, neckY=0.66, headY=0.715, upper=0.14, fore=0.13, armR=(-0.35, 0.22), foreR=(-1.15, 0.05), armL=(-0.25, 0.28), foreL=(-1.0, 0.35), hunch=0.02, stance=0.015))
    bone = paint('#d8cfb4', 'bone')
    bone_old = paint('#cdc1a0', 'bone', wash=0.95)
    bone_pale = paint('#e3dbc2', 'bone', wash=0.95, edge=0.55, grain=0.18, scale=0.5)
    rust = paint('#8a5c3c', 'metal', rough=0.66, metal=0.45, grain=1.3, vary=0.2, edge=0.85, wash_color='#3a1a0c')
    rusty_steel = paint('#aaa197', 'metal', rough=0.55, metal=0.6, grain=1.0, vary=0.14, wash_color='#6a3416', wash=0.8)
    leather = paint('#3a2a1c', 'leather')
    rag = paint('#4a3f36', 'cloth', dirt=0.4)
    plinth(fig, 'monster')

    # ------------------------------------------------------------ trunk: spine, ribcage, shoulder girdle, pelvis
    trunk = fig.skin('trunk', bone_old, voxel=0.0028, relax=2, detail=2.2, weight_passes=1)

    def spine_z(y):
        pts = ((0.4, -0.03), (0.47, -0.03), (0.54, -0.04), (0.6, -0.04), (0.64, -0.03), (0.69, -0.006))
        for (y0, z0), (y1, z1) in zip(pts, pts[1:]):
            if y <= y1:
                return z0 + (z1 - z0) * max(0.0, (y - y0) / (y1 - y0))
        return pts[-1][1]

    y = 0.43
    while y < 0.675:
        lumbar = y < 0.49
        r = 0.0135 if lumbar else 0.012 if y < 0.63 else 0.0105
        trunk.add(ball((0, y, spine_z(y)), r, sq=(1.2, 0.74, 1.0), name='vertebra'), 'hips' if y < 0.45 else 'torso' if y < 0.655 else 'head')
        # the spur at the back of each vertebra, and wings on the lumbar ones
        trunk.add(limb((0, y, spine_z(y) - 0.006), (0, y - 0.008, spine_z(y) - 0.02), 0.006, 0.0045, seg=8, name='spur'), 'hips' if y < 0.45 else 'torso')
        if lumbar:
            for sd in (-1, 1):
                trunk.add(ball((sd * 0.018, y, spine_z(y) - 0.003), 0.0065, sq=(1.5, 0.8, 1), name='wing'), 'hips' if y < 0.45 else 'torso')
        y += 0.0215

    widths = (0.05, 0.066, 0.077, 0.082, 0.08, 0.072)
    fronts = (0.058, 0.07, 0.078, 0.081, 0.077, 0.066)
    for i in range(6):
        y = 0.614 - i * 0.026
        w, zf, zs = widths[i], fronts[i], spine_z(y)
        for sd in (-1, 1):
            pts = [(0, y + 0.006, zs), (sd * w * 0.72, y + 0.004, zs - 0.012), (sd * w, y - 0.008, 0.008), (sd * w * 0.74, y - 0.02, zf * 0.84)]
            if i < 4:
                pts.append((sd * 0.012, y - 0.024, zf))  # true ribs reach the breastbone
            elif i == 4:
                pts.append((sd * 0.034, y - 0.012, zf * 0.98))  # the last one curls up towards it
            trunk.add(tube(pts, [0.0066, 0.0062, 0.006, 0.0058, 0.0054][: len(pts)], seg=8, sq=1.25, samples=5, hint=(0, 1, 0), name='rib'), 'torso')
    trunk.add(limb((0, 0.618, 0.054), (0, 0.512, 0.083), 0.014, 0.009, sq=0.5, name='breastbone'), 'torso')
    trunk.add(ball((0, 0.612, 0.056), 0.016, sq=(1.2, 0.9, 0.5), name='manubrium'), 'torso')
    for sd in (-1, 1):
        sh = J['shoulder' + ('L' if sd > 0 else 'R')]
        trunk.add(tube([(sd * 0.012, 0.618, 0.056), (sd * 0.06, 0.634, 0.05), add(sh, (-sd * 0.014, 0.012, 0.0))], [0.007, 0.006, 0.0075], seg=8, name='collarbone'), 'torso')
        trunk.add(ball((sd * 0.07, 0.585, -0.052), 0.042, sq=(0.8, 1.0, 0.16), rot=(0.1, sd * 0.4, sd * 0.25), name='shoulderblade'), 'torso')
        trunk.add(tube([(sd * 0.05, 0.612, -0.05), (sd * 0.09, 0.628, -0.03), add(sh, (-sd * 0.008, 0.016, -0.004))], [0.006, 0.007, 0.009], seg=8, name='spine_of_blade'), 'torso')
        # pelvis
        hp = J['hip' + ('L' if sd > 0 else 'R')]
        trunk.add(ball((sd * 0.05, 0.424, -0.006), 0.042, sq=(0.3, 0.72, 0.95), rot=(0, sd * 0.5, -sd * 0.35), name='ilium'), 'hips')
        trunk.add(tube([(sd * 0.018, 0.446, -0.04), (sd * 0.066, 0.456, -0.014), (sd * 0.074, 0.44, 0.022)], 0.0075, seg=8, name='crest'), 'hips')
        trunk.add(ball(add(hp, (sd * 0.004, 0, 0)), 0.021, name='socket'), 'hips')
        trunk.add(tube([add(hp, (0, 0, 0.008)), (sd * 0.036, 0.372, 0.03), (sd * 0.007, 0.362, 0.037)], 0.008, seg=8, name='pubis'), 'hips')
        trunk.add(tube([add(hp, (0, -0.006, -0.006)), (sd * 0.042, 0.35, -0.008), (sd * 0.022, 0.346, 0.018), (sd * 0.007, 0.358, 0.035)], 0.0072, seg=8, name='ischium'), 'hips')
    trunk.add(ball((0, 0.424, -0.03), 0.025, sq=(1.15, 1.1, 0.6), name='sacrum'), 'hips')
    trunk.add(limb((0, 0.408, -0.036), (0, 0.374, -0.03), 0.01, 0.005, name='tail'), 'hips')
    trunk.add(ball((0, 0.361, 0.037), 0.0105, name='symphysis'), 'hips')

    # ------------------------------------------------------------ long bones, hands and feet
    limbs = fig.skin('limbs', bone, voxel=0.0026, relax=2, detail=2.0, weight_passes=1)
    for side, k in (('L', 1), ('R', -1)):
        hp, kn, an = J['hip' + side], J['knee' + side], J['ankle' + side]
        leg, shin = 'leg' + side, 'shin' + side
        limbs.add(ball(hp, 0.0165, name='femur_head'), leg)
        troch = add(hp, (k * 0.026, -0.004, 0))
        limbs.add(limb(hp, troch, 0.01, 0.012, name='femur_neck'), leg)
        limbs.add(ball(add(troch, (k * 0.002, 0.004, 0)), 0.014, name='trochanter'), leg)
        limbs.add(limb(troch, add(kn, (0, 0.006, 0)), 0.0125, 0.011, bulge=-0.0015, at=0.5, name='femur'), leg)
        for s in (-1, 1):
            limbs.add(ball(add(kn, (s * 0.0105, 0.006, -0.003)), 0.0145, name='condyle'), leg)
        limbs.add(ball(add(kn, (0, 0.004, 0.017)), 0.0095, sq=(1, 1.25, 0.6), name='kneecap'), leg)
        limbs.add(ball(add(kn, (0, -0.014, 0)), 0.0165, sq=(1.2, 0.55, 1.0), name='tibia_top'), shin)
        limbs.add(limb(add(kn, (0, -0.016, 0.002)), an, 0.0125, 0.0088, bulge=0.001, at=0.15, name='tibia'), shin)
        limbs.add(limb(add(kn, (k * 0.015, -0.022, -0.009)), add(an, (k * 0.011, 0.004, -0.006)), 0.006, 0.0055, seg=8, name='fibula'), shin)
        for s in (-1, 1):
            limbs.add(ball(add(an, (s * 0.0105, 0.0, -0.002)), 0.0098, name='ankle_knob'), shin)
        ax, az = an[0], an[2]
        limbs.add(ball((ax, 0.021, az - 0.014), 0.0155, sq=(0.9, 0.95, 1.3), name='heel'), shin)
        limbs.add(limb((ax, 0.027, az - 0.002), (ax, 0.015, az + 0.036), 0.013, 0.0165, sq=0.62, hint=(0, 1, 0), name='instep'), shin)
        for t in range(4):
            x0 = ax + k * (t - 1.5) * 0.0088
            x1 = ax + k * (t - 1.5) * 0.0125
            limbs.add(limb((x0, 0.013, az + 0.034), (x1, 0.0075, az + 0.074 - abs(t - 1.0) * 0.006), 0.0062, 0.0048, seg=8, name='toe'), shin)

        sh, el, ha = J['shoulder' + side], J['elbow' + side], J['hand' + side]
        arm, fore = 'arm' + side, 'fore' + side
        up, fo = norm(sub(el, sh)), norm(sub(ha, el))
        n = norm(cross(up, fo))  # the elbow's hinge axis
        limbs.add(ball(sh, 0.0165, name='humerus_head'), arm)
        limbs.add(limb(sh, el, 0.011, 0.0095, bulge=-0.001, at=0.5, name='humerus'), arm)
        for s in (-1, 1):
            limbs.add(ball(add(el, mul(n, s * 0.0085)), 0.011, name='elbow_knob'), arm)
        for s in (-1, 1):
            a0, a1 = add(el, mul(n, s * 0.006)), add(sub(ha, mul(fo, 0.022)), mul(n, s * 0.008))
            mid = add(lerp(a0, a1, 0.45), mul(n, s * 0.0045))
            limbs.add(tube([a0, mid, a1], [0.0072, 0.0056, 0.0066], seg=8, name='forearm_bone'), fore)
        limbs.add(ball(sub(ha, mul(fo, 0.022)), 0.0115, sq=(1, 1, 1), name='wrist'), fore)

    # ------------------------------------------------------------ sword hand, shield hand
    HR, HL = J['handR'], J['handL']
    foR = norm(sub(HR, J['elbowR']))
    foL = norm(sub(HL, J['elbowL']))
    D = norm((-0.12, 0.85, 0.5))  # the sword
    N = norm((0.34, 0.08, 0.93))  # the way the shield faces
    gripL = norm(cross(N, foL))
    bony_hand(limbs, 'itemR', HR, foR, D, -1)
    bony_hand(limbs, 'itemL', HL, foL, gripL, 1)
    fig.socket('itemR', add(HR, mul(D, 0.14)))

    # ------------------------------------------------------------ skull
    c = J['head']
    skull = fig.skin('skull', bone_pale, voxel=0.002, relax=3, detail=2.8, weight_passes=0)

    def P(x, y, z):
        return (c[0] + x, c[1] + y, c[2] + z)

    skull.add(ball(P(0, 0.01, -0.008), 0.06, sq=(0.99, 0.93, 1.08), name='cranium'), 'head')
    skull.add(ball(P(0, -0.026, 0.028), 0.036, sq=(0.92, 0.85, 0.86), name='face'), 'head')
    skull.add(tube([P(-0.045, 0.008, 0.032), P(-0.024, 0.019, 0.054), P(0, 0.013, 0.058), P(0.024, 0.019, 0.054), P(0.045, 0.008, 0.032)], 0.0072, seg=8, name='brow'), 'head')
    skull.add(limb(P(0, 0.008, 0.058), P(0, -0.01, 0.066), 0.0065, 0.0055, name='nose_bridge'), 'head')
    skull.add(tube([P(-0.028, -0.043, 0.026), P(-0.019, -0.046, 0.048), P(0, -0.047, 0.057), P(0.019, -0.046, 0.048), P(0.028, -0.043, 0.026)], 0.0068, seg=8, name='upper_jaw'), 'head')
    for sd in (-1, 1):
        skull.add(ball(P(sd * 0.039, -0.016, 0.035), 0.0125, sq=(1, 0.85, 1), name='cheekbone'), 'head')
        skull.add(tube([P(sd * 0.041, -0.016, 0.035), P(sd * 0.055, -0.014, 0.012), P(sd * 0.054, -0.008, -0.012)], 0.0054, seg=8, name='cheek_arch'), 'head')
        # the jawbone: an upright plate that turns the corner and runs to the chin
        skull.add(tube([P(sd * 0.044, -0.016, -0.006), P(sd * 0.041, -0.058, -0.002), P(sd * 0.027, -0.071, 0.032), P(sd * 0.008, -0.074, 0.05)], [0.0052, 0.0064, 0.0056, 0.006], seg=10, sq=1.55, hint=(0, 0, 1), name='jawbone'), 'head')
    skull.add(ball(P(0, -0.076, 0.052), 0.0088, sq=(1.5, 1.0, 0.9), name='chin'), 'head')

    def carve(o):
        # the dome of the skull: ironed smooth, or the remesh's fine ripple is painted as a rash of dark dots
        g = o.vertex_groups.new(name='dome')
        for v in o.data.vertices:
            x, y, z = kit.F(v.co)
            w = max(smoothstep(c[1] + 0.022, c[1] + 0.036, y), smoothstep(c[2] + 0.004, c[2] - 0.012, z) * smoothstep(c[1] - 0.03, c[1] - 0.012, y))
            if w > 0:
                g.add([v.index], w, 'REPLACE')
        m = o.modifiers.new('iron', 'SMOOTH')
        m.factor = 0.5
        m.iterations = 40
        m.vertex_group = 'dome'
        kit.apply_mod(o, m)
        o.vertex_groups.remove(o.vertex_groups['dome'])
        for sd in (-1, 1):
            kit.cut(o, ball(P(sd * 0.0235, -0.002, 0.056), 0.0178, sq=(1.15, 1.0, 1.35), rot=(0, 0, sd * 0.22)))
            kit.inflate(o, P(sd * 0.058, 0.002, 0.014), 0.03, -0.007)  # temples
            kit.inflate(o, P(sd * 0.038, -0.038, 0.03), 0.018, -0.007)  # under the cheekbones
        kit.cut(o, ball(P(0, -0.026, 0.066), 0.0115, sq=(0.72, 1.25, 1.0)))

        def S(dx, dy, dz):  # a point on the cranium, looking from its centre along (dx, dy, dz)
            d = norm((dx, dy, dz))
            return P(d[0] * 0.0594, 0.01 + d[1] * 0.0558, -0.008 + d[2] * 0.0648)

        crack = [S(0.5, 0.85, 0.1), S(0.36, 0.8, 0.4), S(0.46, 0.62, 0.6), S(0.3, 0.5, 0.78), S(0.4, 0.36, 0.84)]
        for a, b in zip(crack, crack[1:]):
            kit.crease(o, a, b, 0.0032, 0.0022)
        kit.crease(o, crack[2], S(0.66, 0.6, 0.45), 0.003, 0.0018)
        for p in o.data.polygons:
            p.use_smooth = True

    skull.then(carve)
    ember = paint('#ff8a30', 'glow', emit=3.0)
    for sd in (-1, 1):
        fig.add(ball(P(sd * 0.0235, -0.002, 0.036), 0.0125, sq=(1.15, 1.0, 0.5), sub=2, name='socket'), paint('#0e0a08', 'paint', wash=0, edge=0), 'head')
        fig.add(ball(P(sd * 0.0225, -0.003, 0.0415), 0.0048, sub=2, name='ember'), ember, 'head', detail=1.4)

    # teeth: one scalloped band for each jaw
    def jaw_pt(a, yy):
        return P(0.0275 * math.sin(a), yy, 0.028 + 0.031 * math.cos(a))

    for yy, half, shrink in ((-0.0555, 0.0068, 1.0), (-0.0665, 0.0052, 0.93)):
        angles = [-1.2, -0.6, 0.0, 0.6, 1.2]
        band = tube([jaw_pt(a * shrink, yy) for a in angles], 0.0042, seg=10, sq=half / 0.0042, samples=12, hint=(0, 1, 0), name='teeth')

        def scallop(p, yy=yy, shrink=shrink):
            a = math.atan2((p[0] - c[0]) / 0.0275, (p[2] - c[2] - 0.028) / 0.031)
            ctr = jaw_pt(a, yy)
            k = 0.45 + 0.55 * abs(math.sin(a * 10.3 / shrink)) ** 0.45
            return (ctr[0] + (p[0] - ctr[0]) * k, ctr[1] + (p[1] - ctr[1]) * (0.8 + 0.2 * k), ctr[2] + (p[2] - ctr[2]) * k)

        kit.deform(band, scallop)
        fig.add(band, paint('#efe7cf', 'bone', wash=1.0, edge=0.5, grain=0.3), 'head', detail=2.0)

    # ------------------------------------------------------------ rags: a belt and a torn loincloth
    cloth = lathe([(0.08, 0.452), (0.086, 0.4), (0.09, 0.34), (0.093, 0.27)], seg=48, sq=0.72)
    kit.subdiv(cloth, 1)

    def tatter(p):
        t = smoothstep(0.445, 0.3, p[1])
        phi = math.atan2(p[0], p[2])
        back = abs(abs(phi) - math.pi)
        flap = max(math.exp(-(((phi - 0.25) / 0.62) ** 2)), 0.85 * math.exp(-((back / 0.8) ** 2)))
        rise = (1 - flap) * 0.175 + (0.5 + 0.5 * math.sin(phi * 9 + 2.0)) * 0.022 + (0.5 + 0.5 * math.sin(phi * 4 + 0.6)) * 0.03
        kx = 1 + math.sin(phi * 9) * 0.05 * t
        return (p[0] * kx, min(0.452, p[1] + rise * t), p[2] * kx)

    kit.deform(cloth, tatter)
    kit.noise_displace(cloth, 0.004, 0.03, seed=4)
    kit.solidify(cloth, 0.005)
    fig.add(cloth, rag, weights=skirt_weights(J, 0.5))
    fig.add(ring((0, 0.45, 0.0), 0.083, 0.008, sq=0.72, flat=1.5), leather, 'hips')
    fig.add(box((0.02, 0.45, 0.066), (0.026, 0.024, 0.01), bevel=0.003), rust, 'hips')

    # ------------------------------------------------------------ scraps of armour
    sh = J['shoulderR']
    for i, (r, dx, dy) in enumerate(((0.05, -0.008, 0.012), (0.045, -0.024, -0.012))):
        pl = ball(add(sh, (dx, dy, 0)), r, sq=(1.0, 0.72, 1.08), rot=(0, 0, 0.42), name='pauldron')
        kit.cut(pl, box(add(sh, (dx + 0.021, dy - 0.045, 0)), (0.2, 0.1, 0.2), rot=(0, 0, 0.42)))
        kit.noise_displace(pl, 0.002, 0.02, seed=2 + i)
        kit.solidify(pl, 0.005)
        fig.add(pl, rust if i else rusty_steel, 'armR', detail=1.4)
    rivets = [ball(add(sh, (-0.012 + 0.03 * math.cos(a) * 0.9, 0.038 + 0.004 * math.cos(a), 0.034 * math.sin(a))), 0.0048, sub=1) for a in (0.6, 1.9, 3.14, 4.4, 5.7)]
    fig.add(kit.join(rivets, 'rivets'), rusty_steel, 'armR')
    # the strap that holds it, across the ribs
    fig.add(tube([(-0.09, 0.63, 0.03), (-0.04, 0.598, 0.082), (0.04, 0.53, 0.09), (0.088, 0.49, 0.02), (0.06, 0.53, -0.062), (-0.05, 0.6, -0.066), (-0.09, 0.63, 0.03)], 0.0075, seg=8, sq=0.55), leather, 'torso')
    # a greave still strapped to the left shin
    kn, an = J['kneeL'], J['ankleL']
    gr = limb(add(kn, (0, -0.03, 0.004)), add(an, (0, 0.035, 0.004)), 0.024, 0.018, bulge=0.002, seg=16, name='greave')
    kit.subdiv(gr, 1)
    kit.crease(gr, add(kn, (0, -0.02, 0.03)), add(an, (0, 0.03, 0.024)), 0.006, -0.004)  # a ridge down the front
    kit.cut(gr, box((kn[0], (kn[1] + an[1]) / 2, kn[2] - 0.031), (0.1, 0.3, 0.05)))
    kit.solidify(gr, 0.004)
    fig.add(gr, rust, 'shinL', detail=1.3)
    fig.add(ball(add(kn, (0, 0.0, 0.02)), 0.024, sq=(1, 1.1, 0.55), name='kneecop'), rust, 'shinL')
    fig.add(ball(add(kn, (0, 0.0, 0.033)), 0.0055, sub=2), rusty_steel, 'shinL')
    for t in (0.3, 0.75):
        fig.add(ring(lerp(kn, an, t), 0.019 - t * 0.004, 0.0035, flat=1.6, seg=14), leather, 'shinL')

    # ------------------------------------------------------------ notched sword
    U = (0.75, 0, 0.66)
    fig.add(limb(add(HR, mul(D, -0.03)), add(HR, mul(D, 0.036)), 0.0078, 0.0078, seg=10), paint('#2a1d12', 'leather'), 'itemR')
    fig.add(ball(add(HR, mul(D, -0.042)), 0.0115, sq=(1, 0.85, 1)), rust, 'itemR')
    fig.add(aim(box((0, 0, 0), (0.078, 0.011, 0.015), bevel=0.003), D, add(HR, mul(D, 0.042)), U), rust, 'itemR')
    L = 0.36
    bl = kit.blade((0, 0, 0), (0, L, 0), 0.032, 0.008, taper=0.78, point=0.1, steps=14)
    for x, y, r in ((0.016, 0.085, 0.006), (-0.0155, 0.15, 0.0075), (0.0145, 0.21, 0.0045), (-0.014, 0.27, 0.005), (0.015, 0.125, 0.003)):
        kit.cut(bl, ball((x, y, 0), r, sq=(1, 1.3, 2.5), sub=2))
    kit.cut(bl, box((0.016, L + 0.004, 0), (0.05, 0.05, 0.05), rot=(0, 0, 0.75)))  # the point snapped off
    fig.add(aim(bl, D, add(HR, mul(D, 0.046)), U), rusty_steel, 'itemR', detail=1.5)

    # ------------------------------------------------------------ cracked round shield
    sc = add(lerp(J['elbowL'], HL, 0.72), mul(N, 0.03))
    X = cross((0, 1, 0), N)

    def bite():
        return box((0.085, 0, 0.03), (0.07, 0.1, 0.045), rot=(0, 0.45, 0))

    disc = lathe([(0, 0.012), (0.03, 0.011), (0.06, 0.008), (0.088, 0.003), (0.09, 0.0), (0.088, -0.005), (0, -0.005)], seg=32)
    kit.subdiv(disc, 2)
    for xk in (-0.052, -0.018, 0.016, 0.05):  # planks
        kit.crease(disc, (xk, 0.008, -0.1), (xk, 0.008, 0.1), 0.004, 0.0022)
    kit.crease(disc, (0.016, 0.006, 0.02), (0.085, 0.004, 0.012), 0.005, 0.004)  # a split running in from the bite
    kit.cut(disc, bite())
    fig.add(aim(disc, N, sc, X), paint('#5a4028', 'wood', wash=0.9), 'itemL', detail=1.4)
    rim = ring((0, 0.001, 0), 0.089, 0.0065, seg=36)
    kit.cut(rim, bite())
    fig.add(aim(rim, N, sc, X), rust, 'itemL', detail=1.2)
    boss = ball((0, 0.011, 0), 0.026, sq=(1, 0.62, 1), name='boss')
    fig.add(aim(boss, N, sc, X), rusty_steel, 'itemL')
    studs = [ball((math.cos(i * math.pi / 3 + 0.5) * 0.064, 0.009, math.sin(i * math.pi / 3 + 0.5) * 0.064), 0.0055, sub=1) for i in (0, 2, 3, 4, 5)]
    fig.add(aim(kit.join(studs, 'studs'), N, sc, X), rusty_steel, 'itemL')
    fig.finish()
