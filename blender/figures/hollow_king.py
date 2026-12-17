"""The Hollow King: the boss. A tall dead king in blackened plate cracked through with ember, a ragged
robe and a torn cape, a fur mantle gone grey, a spiked crown on an open helm, a jagged black greatsword."""

import math

import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree

from lib import kit
from lib.anatomy import biped, boot, cape_weights, fist, head, mannequin, open_hand, plinth, skirt_weights
from lib.figure import Figure
from lib.kit import add, ball, blade, box, lathe, lerp, limb, mul, norm, plate, ring, sheet, smoothstep, sub, tube
from lib.mats import paint


# ---------------------------------------------------------------- helpers (figure coordinates)


def bvh(o):
    me = o.data
    return BVHTree.FromPolygons([v.co.copy() for v in me.vertices], [tuple(p.vertices) for p in me.polygons])


def groove(o, path, r, depth):
    """Cuts one groove along a polyline (the depth does not pile up where segments meet)."""
    a = kit.coords(o)
    n = kit.normals(o)
    dmin = np.full(len(a), 1e9)
    for p0, p1 in zip(path, path[1:]):
        A = np.array(kit.V(p0))
        B = np.array(kit.V(p1))
        ab = B - A
        t = np.clip(((a - A) @ ab) / max(1e-9, ab @ ab), 0, 1)
        dmin = np.minimum(dmin, np.linalg.norm(a - (A + t[:, None] * ab), axis=1))
    x = np.clip(1 - (dmin / r) ** 2, 0, 1) ** 2
    kit.set_coords(o, a - n * (x * depth)[:, None])


def lay(tree, pts, ray=None, step=0.01):
    """The polyline pressed onto the surface (along `ray`, or to the nearest point): [(point, normal), ...]."""
    dense = []
    for a, b in zip(pts, pts[1:]):
        n = max(1, int(kit.dist(a, b) / step))
        dense += [lerp(a, b, i / n) for i in range(n)]
    dense.append(pts[-1])
    out = []
    for p in dense:
        hit = tree.ray_cast(kit.V(p), kit.V(ray)) if ray else None
        if not hit or hit[0] is None:
            hit = tree.find_nearest(kit.V(p))
        out.append((kit.F(hit[0]), kit.F(hit[1])))
    return out


def inlay(o, lines, r, ray=None, depth=0.0035, sink=0.4, wide=3.0):
    """Cuts the lines into `o` and returns the glowing veins that lie in the cuts."""
    tree = bvh(o)
    laid = [lay(tree, pts, ray) for pts in lines]
    for L in laid:
        groove(o, [p for p, _ in L], r * wide, depth)
    out = []
    for L in laid:
        path = [add(p, mul(n, -depth * sink)) for p, n in L]
        out.append(tube(path, [r * 0.45] + [r] * max(1, len(path) - 2) + [r * 0.3], seg=4, samples=1, name='vein'))
    return out


def aim(o, at, up):
    """Turns a shape built upright at the origin so its up axis points along `up`, and moves it to `at`."""
    q = Vector(kit.V((0, 1, 0))).rotation_difference(Vector(kit.V(up)).normalized())
    M = np.array(q.to_matrix())
    kit.set_coords(o, kit.coords(o) @ M.T + np.array(kit.V(at)))
    return o


def build():
    fig = Figure('hollow_king', height=1.18, base_r=0.42, tris=14000, boss=True, motion=dict(attack='sweep', cast='blade', shoot='throw', cadence=1.3, stride=0.45, heavy=0.4, twitch=0, armSwing=0.15, lean=0.05, flare='#ff7a2a'))
    J = biped(fig, dict(hipY=0.56, hipW=0.072, kneeY=0.31, ankleY=0.055, waistY=0.65, shoulderY=0.9, shoulderW=0.165, neckY=0.93, headY=1.0, upper=0.2, fore=0.19, armR=(-0.3, 0.32), foreR=(-0.75, 0.05), armL=(-0.1, 0.38), foreL=(-0.6, 0.25), stance=0.035, cape=(0.92, -0.11)))
    H = J['handR']
    D = norm((-0.22, 0.88, 0.42))  # the sword's line
    fig.socket('itemR', add(H, mul(D, 0.66)))

    iron = paint('#3d3b44', 'metal', rough=0.46, grain=0.8)
    black = paint('#1d1b21', 'metal', rough=0.5, edge=0.9)
    gold = paint('#b58d40', 'metal', rough=0.42, wash=1.0)
    mail = paint('#2a282d', 'mail')
    robe = paint('#4d1b22', 'cloth', wash=0.9, edge=0.45, dirt=0.35)
    cloak = paint('#5a1c22', 'cloth', wash=0.9, edge=0.5, dirt=0.3)
    fur = paint('#857a70', 'fur', wash=0.95, edge=0.6)
    dead = paint('#8f887b', 'skin', wash=1.0, edge=0.4)
    leather = paint('#1c1416', 'leather')
    ember = paint('#ff7a2a', 'glow')
    flame = paint('#ffc247', 'glow')
    plinth(fig, 'boss')

    veins = {}

    def crack(o, bone, lines, r=0.0032, ray=None):
        veins.setdefault(bone, []).extend(inlay(o, lines, r, ray))

    # ---- what shows between the plates: dark mail
    body = fig.skin('body', mail, voxel=0.006)
    mannequin(body, J, dict(arm=0.034, leg=0.048, muscle=0.3, chest=0.86, belly=0.78, hips=0.78, neck=0.036))
    hands = fig.skin('hands', iron, voxel=0.0035, detail=1.5)
    fist(hands, J, 'R', 0.037)
    open_hand(hands, J, 'L', 0.034)

    # ---- legs: cuisses, knee cops, cracked greaves, sabatons
    for s, k in (('L', 1), ('R', -1)):
        hp, kn, an = J['hip' + s], J['knee' + s], J['ankle' + s]
        fig.add(limb(add(hp, (0, -0.04, 0)), add(kn, (0, 0.03, 0)), 0.066, 0.056, name='cuisse'), iron, 'leg' + s, detail=0.6)
        fig.add(ball(add(kn, (0, 0.0, 0.028)), 0.05, sq=(1, 1.15, 0.75), name='knee'), gold, 'shin' + s)
        greave = limb(add(kn, (0, -0.03, 0)), add(an, (0, 0.03, 0)), 0.056, 0.045, bulge=0.007, at=0.3, hint=(0, 0, -1), seg=18, rings=14, name='greave')
        kit.subdiv(greave, 1)
        m = lerp(kn, an, 0.45)
        crack(greave, 'shin' + s, [[(kn[0] + k * 0.004, kn[1] - 0.06, 0.3), (m[0] + k * 0.016, m[1], 0.3), (m[0] - k * 0.006, m[1] - 0.05, 0.3), (m[0] + k * 0.01, m[1] - 0.085, 0.3)], [(m[0] + k * 0.016, m[1], 0.3), (m[0] + k * 0.036, m[1] - 0.022, 0.3)]], ray=(0, 0, -1))
        fig.add(greave, iron, 'shin' + s)
        fig.add(boot(J, s, length=0.088, w=0.047, h=0.044, cuff=0.02), iron, 'shin' + s)
        fig.add(tube([(an[0], 0.03, an[2] + 0.07), (an[0], 0.028, an[2] + 0.125)], [0.024, 0.004], seg=8, name='toe'), gold, 'shin' + s)

    # ---- robe: long, ragged at the hem, slit at the front
    top_y = 0.662

    def skirt(u, v):
        phi = math.pi + 2 * math.pi * u  # the seam is at the back
        front = math.exp(-((math.atan2(math.sin(phi), math.cos(phi)) / 0.3) ** 2))
        bottom = 0.19 + 0.07 * abs(math.sin(phi * 3.5 + 0.6)) + 0.05 * (0.5 + 0.5 * math.sin(phi * 11 + 1.1)) + 0.2 * front
        y = top_y - v * (top_y - bottom)
        r = (0.114 + (top_y - y) * 0.19) * (1 + math.sin(phi * 10) * 0.05 * smoothstep(0.62, 0.36, y))
        return (math.sin(phi) * r, y, math.cos(phi) * r * 0.84)

    sw = skirt_weights(J, 0.5, 0.62)
    fig.add(sheet(skirt, nu=72, nv=18, thick=0.008, name='robe'), robe, weights=sw, detail=1.1)
    # tassets over it
    for phi in (-1.75, -0.62, 0.62, 1.75):
        t = plate([(-0.05, 0.0), (0.05, 0.0), (0.056, -0.11), (0, -0.175), (-0.056, -0.11)], 0.01, bevel=0.003, name='tasset')
        kit.deform(t, lambda p: (p[0], p[1], p[2] - p[1] * 0.2 - p[0] * p[0] * 3.0))
        kit.transform(t, at=(math.sin(phi) * 0.132, 0.65, math.cos(phi) * 0.132 * 0.84), rot=(0, phi, 0))
        fig.add(t, iron, weights=sw)
        stud = ball((0, -0.125, 0.034), 0.012, sq=(1, 1, 0.6), name='stud')
        kit.transform(stud, at=(math.sin(phi) * 0.132, 0.65, math.cos(phi) * 0.132 * 0.84), rot=(0, phi, 0))
        fig.add(stud, gold, weights=sw)
    fig.add(ring((0, 0.654, 0), 0.121, 0.013, sq=0.84, flat=1.5, seg=36, name='belt'), gold, 'hips')
    fig.add(ball((0, 0.654, 0.11), 0.02, sq=(1.0, 1.0, 0.55), name='buckle'), flame, 'hips')
    fig.add(ring((0, 0.654, 0.109), 0.023, 0.006, rot=(math.pi / 2, 0, 0), seg=14, name='buckle'), gold, 'hips')

    # ---- cuirass: a ridge down the breast, a dent over the heart, ember in the cracks
    cuirass = lathe([(0.113, 0.636), (0.119, 0.672), (0.148, 0.76), (0.164, 0.83), (0.153, 0.885), (0.109, 0.92), (0.062, 0.934)], seg=40, sq=0.82, name='cuirass')
    kit.subdiv(cuirass, 2)
    kit.deform(cuirass, lambda p: (p[0], p[1], p[2] + (max(0.0, 0.03 - abs(p[0]) * 0.35) * smoothstep(0.64, 0.78, p[1]) * smoothstep(0.93, 0.86, p[1]) if p[2] > 0 else 0.0)))
    kit.inflate(cuirass, (0.012, 0.79, 0.165), 0.05, -0.012)
    R = (0, 0, -1)
    z = 0.4
    crack(
        cuirass,
        'torso',
        [
            [(0.004, 0.878, z), (0.026, 0.842, z), (0.012, 0.812, z)],
            [(0.014, 0.768, z), (-0.014, 0.738, z), (0.012, 0.708, z), (-0.002, 0.676, z)],
            [(0.034, 0.798, z), (0.066, 0.786, z), (0.088, 0.814, z), (0.118, 0.802, z)],
            [(-0.012, 0.786, z), (-0.05, 0.764, z), (-0.076, 0.782, z), (-0.108, 0.752, z)],
            [(0.066, 0.786, z), (0.078, 0.748, z), (0.064, 0.72, z)],
            [(-0.05, 0.764, z), (-0.056, 0.726, z)],
            [(0.026, 0.842, z), (0.058, 0.856, z)],
        ],
        r=0.0036,
        ray=R,
    )
    hit = bvh(cuirass).ray_cast(kit.V((0.012, 0.79, z)), kit.V(R))
    heart = kit.F(hit[0]) if hit[0] is not None else (0.012, 0.79, 0.15)
    kit.solidify(cuirass, 0.008, -1)
    fig.add(cuirass, iron, 'torso', detail=1.4)
    fig.add(ball(add(heart, (0, 0, -0.004)), 0.021, sq=(0.9, 1.25, 0.45), name='heart'), flame, 'torso')
    fig.add(ring((0, 0.67, 0), 0.12, 0.008, sq=0.82, seg=36, name='trim'), gold, 'torso')
    fig.add(ring((0, 0.918, 0), 0.088, 0.011, sq=0.84, flat=1.4, seg=28, name='gorget'), gold, 'torso')

    # ---- pauldrons: three lames, spikes with ember at the tips
    for s, k in (('L', 1), ('R', -1)):
        sh, el, ha = J['shoulder' + s], J['elbow' + s], J['hand' + s]
        for i, (r, dy) in enumerate(((0.083, 0.014), (0.071, -0.03))):
            p = ball(add(sh, (k * (0.014 + i * 0.03), dy, 0)), r, sq=(1.0, 0.7, 1.02), rot=(0, 0, -k * 0.4), name='pauldron')
            kit.cut(p, box(add(sh, (-k * (0.066 - i * 0.03), dy - 0.075, 0)), (0.32, 0.145, 0.32), rot=(0, 0, -k * 0.4)))
            kit.solidify(p, 0.006)
            fig.add(p, iron, 'arm' + s, detail=1.2)
        spikes, tips = [], []
        for i in range(3):
            a = add(sh, (k * (0.016 + i * 0.028), 0.058 - i * 0.016, -0.02 + i * 0.02))
            t = add(a, (k * (0.026 + i * 0.012), 0.082 - i * 0.018, -0.018))
            spikes.append(tube([a, t], [0.0125, 0.001], seg=6, name='spike'))
            tips.append(tube([lerp(a, t, 0.62), add(t, (0, 0.004, 0))], [0.0075, 0.0008], seg=5, name='tip'))
        fig.add(kit.join(spikes, 'spikes'), black, 'arm' + s)
        fig.add(kit.join(tips, 'tips'), ember, 'arm' + s)
        fig.add(ball(add(sh, (k * 0.045, 0.028, 0.066)), 0.01, name='rivet'), gold, 'arm' + s)
        # arm: rerebrace, elbow cop, flared vambrace with a gold cuff
        fig.add(limb(lerp(sh, el, 0.3), lerp(sh, el, 0.95), 0.047, 0.042, name='rerebrace'), iron, 'arm' + s)
        fig.add(ball(el, 0.046, name='couter'), gold, 'fore' + s)
        d = norm(sub(el, ha))
        vam = limb(lerp(el, ha, 0.12), lerp(el, ha, 0.8), 0.041, 0.051, seg=18, rings=12, name='vambrace')
        kit.subdiv(vam, 1)
        out = (k * 0.09, 0.02, 0.03)
        crack(vam, 'fore' + s, [[add(lerp(el, ha, 0.2), out), add(lerp(el, ha, 0.42), add(out, (0, 0, 0.03))), add(lerp(el, ha, 0.6), add(out, (0, 0, -0.01))), add(lerp(el, ha, 0.76), add(out, (0, 0, 0.02)))]], r=0.003)
        fig.add(vam, iron, 'fore' + s)
        fig.add(aim(ring((0, 0, 0), 0.052, 0.0065, seg=18, flat=1.4, name='cuff'), lerp(el, ha, 0.8), d), gold, 'fore' + s)

    # ---- cape: long, torn at the hem
    cape_top = 0.925

    def cape(u, v):
        w = 0.21 + 0.37 * smoothstep(0.0, 0.55, v)
        x = (u - 0.5) * w
        rip = max(0.0, 1 - abs(u - 0.22) / 0.05) * 0.26 + max(0.0, 1 - abs(u - 0.61) / 0.04) * 0.34 + max(0.0, 1 - abs(u - 0.86) / 0.05) * 0.18
        bottom = 0.07 + 0.07 * abs(math.sin(u * math.pi * 7.0 + 0.4)) ** 0.7 + 0.04 * (0.5 + 0.5 * math.sin(u * 31.0 + 1.0)) + rip
        y = cape_top - v * (cape_top - bottom)
        z = -0.105 - 0.052 * smoothstep(0.0, 0.12, v) - 0.085 * v
        z += (2 * abs(u - 0.5)) ** 2 * 0.1 * smoothstep(0.05, 0.6, v)  # the edges curl forward
        z += math.sin(u * math.pi * 9) * 0.02 * smoothstep(0.08, 0.6, v)  # folds
        return (x, y, z)

    fig.add(sheet(cape, nu=56, nv=26, thick=0.008, name='cape'), cloak, weights=cape_weights(J), detail=1.2)
    spine = [(-0.125, 0.912, -0.01), (-0.115, 0.928, -0.085), (0, 0.938, -0.128), (0.115, 0.928, -0.085), (0.125, 0.912, -0.01)]
    pelt = [tube(spine, [0.024, 0.034, 0.038, 0.034, 0.024], seg=12, samples=8, name='mantle')]
    path = kit._spline([kit.V(p) for p in spine], 9)
    for i, q in enumerate(path):  # tufts hanging off it, two rows
        q = kit.F(q)
        out = norm((q[0], 0, q[2] + 0.02))
        for row, (ln, drop) in enumerate(((0.05, 0.75), (0.07, 1.25))):
            if (i + row) % 2 and row == 0:
                continue
            w = math.sin(i * 2.3 + row) * 0.012
            b0 = add(q, mul(out, 0.012))
            t0 = add(b0, (out[0] * ln * 0.75 + w, -ln * drop, out[2] * ln * 0.75))
            pelt.append(tube([b0, add(lerp(b0, t0, 0.5), mul(out, 0.012)), t0], [0.019, 0.014, 0.001], seg=7, name='tuft'))
    mantle = kit.fuse(pelt, voxel=0.004, relax=1, name='mantle')
    kit.noise_displace(mantle, 0.003, 0.012, seed=4)
    fig.add(mantle, fur, 'torso', detail=1.3)
    for k in (-1, 1):
        fig.add(ball((k * 0.118, 0.902, 0.035), 0.02, sq=(1, 1, 0.55), rot=(0, k * 0.7, 0), name='clasp'), gold, 'torso')
    chain = lay(bvh(cuirass), [(-0.118, 0.9, 0.4), (-0.06, 0.868, 0.4), (0, 0.858, 0.4), (0.06, 0.868, 0.4), (0.118, 0.9, 0.4)], ray=R)
    fig.add(tube([add(p, mul(n, 0.004)) for p, n in chain], 0.0055, seg=6, samples=1, name='chain'), gold, 'torso')

    # ---- head: a gaunt dead face in an open helm, the crown on top
    hs, c, r = head(fig, J, dead, dict(r=0.078, age=1.0, jaw=0.8, chin=0.85, nose=0.7, nose_w=0.7, brow=1.4, cheek=1.25, mouth=1.0, ears=None, eyes='#ffa23a', eye_glow=4.0, eye_r=0.46, skull=(0.88, 1.0, 0.98)))

    def gaunt(o):
        for k in (-1, 1):
            kit.inflate(o, (c[0] + k * 0.36 * r, c[1] + 0.04 * r, c[2] + 0.84 * r), r * 0.3, -r * 0.07)
            kit.inflate(o, (c[0] + k * 0.6 * r, c[1] - 0.4 * r, c[2] + 0.5 * r), r * 0.34, -r * 0.08)

    hs.then(gaunt)
    hc = (c[0], c[1] + 0.012, c[2] - 0.012)
    helm = ball(hc, r * 1.14, sq=(1.0, 1.04, 1.08), name='helm')
    kit.cut(helm, ball((c[0], c[1] - 0.04, c[2] + 0.09), r * 1.02, sq=(0.8, 1.2, 1.0)))
    kit.cut(helm, box((0, c[1] - 0.118, c[2] + 0.03), (0.3, 0.1, 0.3), rot=(-0.3, 0, 0)))
    kit.solidify(helm, 0.008, 1)
    fig.add(helm, iron, 'head', detail=1.3)
    cy = c[1] + 0.05
    fig.add(ring((hc[0], cy, hc[2]), 0.081, 0.011, sq=1.07, flat=2.0, seg=32, name='crown'), gold, 'head', detail=1.2)
    spikes, tips, gems = [], [], []
    n = 9
    for i in range(n):
        a = i / n * math.pi * 2
        h = 0.06 + (0.036 if i % 2 == 0 else 0.0) + (0.03 if i == 0 else 0.0)
        b0 = (hc[0] + math.sin(a) * 0.081, cy + 0.004, hc[2] + math.cos(a) * 0.087)
        tip = add(b0, (math.sin(a) * 0.024, h, math.cos(a) * 0.024))
        mid = add(lerp(b0, tip, 0.5), (math.sin(a * 3 + 1) * 0.005, 0, math.cos(a * 2) * 0.004))
        spikes.append(tube([b0, mid, tip], [0.0135, 0.0095, 0.0008], seg=6, name='spike'))
        tips.append(tube([lerp(mid, tip, 0.35), add(tip, (0, 0.005, 0))], [0.0062, 0.0008], seg=5, name='tip'))
        g = a + math.pi / n
        if math.cos(g) > -0.2:
            gems.append(ball((hc[0] + math.sin(g) * 0.091, cy, hc[2] + math.cos(g) * 0.097), 0.0085, sub=2, name='gem'))
    fig.add(kit.join(spikes, 'spikes'), black, 'head', detail=1.3)
    fig.add(kit.join(tips, 'tips'), ember, 'head', detail=1.3)
    fig.add(kit.join(gems, 'gems'), flame, 'head')

    # ---- the greatsword: jagged, black, a seam of ember down the blade
    fig.add(aim(limb((0, -0.09, 0), (0, 0.056, 0), 0.012, 0.012, seg=10, name='grip'), H, D), leather, 'itemR')
    fig.add(aim(ball((0, -0.106, 0), 0.022, sq=(1, 0.85, 1), name='pommel'), H, D), gold, 'itemR')
    guard = plate([(-0.098, 0.0), (-0.078, 0.028), (-0.022, 0.014), (0, 0.022), (0.022, 0.014), (0.078, 0.028), (0.098, 0.0), (0.06, -0.014), (-0.06, -0.014)], 0.022, at=(0, 0.062, 0), bevel=0.004, name='guard')
    fig.add(aim(guard, H, D), gold, 'itemR', detail=1.2)
    steps = 28
    y0, y1 = 0.07, 0.71
    bl = blade((0, y0, 0), (0, y1, 0), 0.064, 0.012, taper=0.84, point=0.13, steps=steps, name='blade')

    def jag(p):
        i = round((p[1] - y0) / (y1 - y0) * steps)
        if abs(p[0]) < 0.008 or i <= 0 or i >= steps - 3:
            return p
        return (p[0] + math.copysign(0.011 if i % 2 else -0.008, p[0]), p[1] - (0.01 if i % 2 else 0.0), p[2])

    kit.deform(bl, jag)
    fig.add(aim(bl, H, D), black, 'itemR', detail=1.5)
    fig.add(aim(tube([(0, 0.085, 0), (0, 0.36, 0), (0, 0.62, 0)], [0.012, 0.0095, 0.003], seg=8, sq=0.78, name='seam'), H, D), ember, 'itemR', detail=1.2)

    for bone, objs in veins.items():
        fig.add(kit.join(objs, 'veins'), ember, bone, detail=1.2)
    fig.finish()
