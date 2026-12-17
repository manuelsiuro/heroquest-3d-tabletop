"""Cinder Hound: a lean, charred hunting beast on four legs. Ember glows in the cracks of its hide,
along its mane, in its maw and at the tip of its raised tail."""

import random

import numpy as np
from mathutils.bvhtree import BVHTree

from lib import kit
from lib.anatomy import plinth
from lib.figure import Figure
from lib.kit import add, ball, lerp, limb, tube
from lib.mats import paint


# ---------------------------------------------------------------- helpers (figure coordinates)


def bvh(o):
    me = o.data
    return BVHTree.FromPolygons([v.co.copy() for v in me.vertices], [tuple(p.vertices) for p in me.polygons])


def cast(tree, origin, direction):
    """Where a ray meets the surface, or None."""
    hit = tree.ray_cast(kit.V(origin), kit.V(direction))
    return kit.F(hit[0]) if hit[0] is not None else None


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


def lay(tree, pts, step=0.01):
    """The polyline pressed onto the surface: [(point, normal), ...]."""
    dense = []
    for a, b in zip(pts, pts[1:]):
        n = max(1, int(kit.dist(a, b) / step))
        dense += [lerp(a, b, i / n) for i in range(n)]
    dense.append(pts[-1])
    out = []
    for p in dense:
        loc, nor, _, _ = tree.find_nearest(kit.V(p))
        out.append((kit.F(loc), kit.F(nor)))
    return out


def inlay(o, tree, lines, r, depth=0.0035, sink=0.4, wide=3.0):
    """Cuts the lines into `o` and returns the glowing veins that lie in the cuts."""
    laid = [lay(tree, pts) for pts in lines]
    for L in laid:
        groove(o, [p for p, _ in L], r * wide, depth)
    veins = []
    for L in laid:
        path = [add(p, kit.mul(n, -depth * sink)) for p, n in L]
        veins.append(tube(path, [r * 0.45] + [r] * max(1, len(path) - 2) + [r * 0.3], seg=4, samples=1, name='vein'))
    return veins


def spine_w(p):
    h = kit.smoothstep(0.19, 0.25, p[2])
    t = kit.smoothstep(-0.14, 0.04, p[2])
    return {'hips': 1 - t, 'torso': t * (1 - h), 'head': t * h}


def build():
    fig = Figure('hound', height=0.53, base_r=0.36, tris=8000, motion=dict(plan='quad', attack='bite', cast='howl', shoot='howl', cadence=2.4, stride=0.55, heavy=0, twitch=0, armSwing=0, lean=0, flare='#ff8a2a'))
    coat = paint('#40362f', 'fur', wash=0.9, edge=0.7)
    ash = paint('#51423a', 'fur', wash=0.9, edge=0.65)
    dark = paint('#1c1715', 'fur', edge=0.5)
    ember = paint('#ff7a2a', 'glow')
    flame = paint('#ffc247', 'glow')
    tooth = paint('#e8dcc0', 'bone')
    claw = paint('#16110f', 'bone', edge=0.7)
    plinth(fig, 'monster')

    # ---- bones: the joints the quadruped clips turn
    fig.bone('hips', None, (0, 0.3, -0.17), (0, 0.31, -0.05))
    fig.bone('torso', 'hips', (0, 0.32, 0.08), (0, 0.36, 0.2))
    fig.bone('head', 'torso', (0, 0.38, 0.22), (0, 0.41, 0.36))
    fig.bone('jaw', 'head', (0, 0.392, 0.3), (0, 0.365, 0.42))
    TAIL = [(0, 0.335, -0.25), (0, 0.33, -0.34), (0, 0.345, -0.42), (0, 0.39, -0.475), (0, 0.45, -0.495)]
    fig.bone('tail1', 'hips', (0, 0.335, -0.27), TAIL[1])
    fig.bone('tail2', 'tail1', TAIL[1], TAIL[2])
    fig.bone('tail3', 'tail2', TAIL[2], TAIL[4])
    for s, k in (('L', 1), ('R', -1)):
        fig.bone('legF' + s, 'torso', (k * 0.06, 0.29, 0.14), (k * 0.064, 0.16, 0.15))
        fig.bone('shinF' + s, 'legF' + s, (k * 0.064, 0.16, 0.15), (k * 0.064, 0.02, 0.15))
        fig.bone('legB' + s, 'hips', (k * 0.062, 0.29, -0.2), (k * 0.068, 0.18, -0.14))
        fig.bone('shinB' + s, 'legB' + s, (k * 0.068, 0.18, -0.14), (k * 0.068, 0.09, -0.23))
    fig.socket('jaw', (0, 0.385, 0.41))

    # ---- body: deep chest, tucked waist, high withers, haunches
    body = fig.skin('body', coat, voxel=0.0045, relax=3)
    body.add(ball((0, 0.325, 0.075), 0.1, sq=(0.84, 1.1, 1.36), rot=(0.1, 0, 0), name='ribs'), 'torso')
    body.add(ball((0, 0.4, 0.095), 0.05, sq=(0.75, 0.8, 1.7), name='withers'), 'torso')
    body.add(ball((0, 0.265, 0.15), 0.055, sq=(1.0, 0.9, 1.0), name='breast'), 'torso')
    body.add(limb((0, 0.322, -0.08), (0, 0.328, 0.03), 0.066, 0.082, name='waist'), 'torso')
    body.add(limb((0, 0.316, -0.19), (0, 0.322, -0.07), 0.066, 0.066, name='loin'), 'hips')
    body.add(ball((0, 0.31, -0.19), 0.08, sq=(0.9, 0.95, 1.2), name='pelvis'), 'hips')
    body.add(limb((0, 0.345, 0.14), (0, 0.372, 0.2), 0.066, 0.056, name='neck'), 'torso')
    body.add(limb((0, 0.372, 0.2), (0, 0.398, 0.262), 0.056, 0.047, name='neck'), 'head')
    for s, k in (('L', 1), ('R', -1)):
        x = k * 0.066
        # fore leg: shoulder blade, upper leg, foreleg, paw
        body.add(ball((k * 0.074, 0.31, 0.125), 0.055, sq=(0.5, 1.25, 0.95), rot=(0.25, 0, 0), name='blade'), 'legF' + s)
        body.add(limb((x, 0.3, 0.13), (x, 0.165, 0.142), 0.046, 0.031, bulge=0.01, at=0.3, name='upper'), 'legF' + s)
        body.add(ball((x, 0.165, 0.132), 0.031, name='elbow'), 'shinF' + s)
        body.add(limb((x, 0.16, 0.142), (x, 0.05, 0.15), 0.03, 0.0215, bulge=0.006, at=0.2, name='fore'), 'shinF' + s)
        body.add(limb((x, 0.022, 0.142), (x, 0.018, 0.184), 0.025, 0.024, sq=0.72, hint=(0, 1, 0), name='paw'), 'shinF' + s)
        for i in range(3):
            body.add(ball((x + (i - 1) * 0.015, 0.014, 0.2 - abs(i - 1) * 0.006), 0.011, name='toe'), 'shinF' + s)
        # hind leg: haunch, thigh, shank, hock, paw
        xb = k * 0.07
        body.add(ball((k * 0.068, 0.268, -0.178), 0.072, sq=(0.6, 1.05, 0.98), rot=(0.5, 0, 0), name='haunch'), 'legB' + s)
        body.add(limb((xb, 0.26, -0.18), (xb, 0.18, -0.138), 0.046, 0.032, name='thigh'), 'legB' + s)
        body.add(limb((xb, 0.182, -0.14), (xb, 0.095, -0.232), 0.031, 0.021, bulge=0.005, at=0.25, name='shank'), 'shinB' + s)
        body.add(limb((xb, 0.095, -0.232), (xb, 0.035, -0.208), 0.021, 0.019, name='hock'), 'shinB' + s)
        body.add(limb((xb, 0.022, -0.215), (xb, 0.018, -0.17), 0.024, 0.024, sq=0.72, hint=(0, 1, 0), name='paw'), 'shinB' + s)
        for i in range(3):
            body.add(ball((xb + (i - 1) * 0.015, 0.014, -0.154 - abs(i - 1) * 0.006), 0.011, name='toe'), 'shinB' + s)
        for bone, cx, cz in (('shinF' + s, x, 0.206), ('shinB' + s, xb, -0.148)):
            claws = [tube([(cx + (i - 1) * 0.015, 0.015, cz - abs(i - 1) * 0.006), (cx + (i - 1) * 0.017, 0.005, cz + 0.022 - abs(i - 1) * 0.006)], [0.005, 0.0006], seg=5, name='claw') for i in range(3)]
            fig.add(kit.join(claws), claw, bone)
    # tail: carried high, three joints
    rad = [0.03, 0.024, 0.019, 0.014, 0.009]
    for i, bone in enumerate(('tail1', 'tail2', 'tail3', 'tail3')):
        body.add(limb(TAIL[i], TAIL[i + 1], rad[i], rad[i + 1], name='tail'), bone)

    def carve(o):
        tree = bvh(o)
        rnd = random.Random(11)
        parts = {}

        def put(key, objs):
            parts.setdefault(key, []).extend(objs)

        def top(x, z):
            return cast(tree, (x, 1.0, z), (0, -1, 0)) or (x, 0.4, z)

        # ribs showing through the hide
        for k in (-1, 1):
            for i in range(4):
                z = -0.012 + i * 0.036
                L = lay(tree, [(k * 0.1, 0.375, z - 0.012), (k * 0.1, 0.32, z), (k * 0.09, 0.255, z + 0.02)])
                groove(o, [p for p, _ in L], 0.011, 0.0035)

        # ember mane: flame blades down the neck and spine, dark tufts either side
        n = 13
        for i in range(n):
            t = i / (n - 1)
            z = 0.235 - t * 0.37
            bone = 'head' if z > 0.205 else 'torso' if z > -0.04 else 'hips'
            L = (0.07 + 0.03 * rnd.random()) * (1 - 0.5 * t)
            b0 = add(top(0, z), (0, -0.012, 0))
            tip = add(b0, (rnd.uniform(-0.012, 0.012), L, -0.045 - 0.03 * rnd.random()))
            put((bone, 'ember'), [tube([b0, add(lerp(b0, tip, 0.45), (0, 0.004, 0.014)), tip], [0.0065, 0.006, 0.0006], seg=6, sq=1.9, name='flame')])
            b1 = add(top(0, z - 0.015), (0, -0.01, 0))
            t1 = add(b1, (rnd.uniform(-0.008, 0.008), L * 0.55, -0.03))
            put((bone, 'flame'), [tube([b1, add(lerp(b1, t1, 0.5), (0, 0.002, 0.008)), t1], [0.0055, 0.005, 0.0005], seg=5, sq=1.8, name='flame')])
            for k in (-1, 1):
                b2 = add(top(k * 0.02, z + 0.012), (0, -0.012, 0))
                t2 = add(b2, (k * (0.014 + 0.014 * rnd.random()), L * 0.62, -0.04 - 0.02 * rnd.random()))
                put((bone, 'tuft'), [tube([b2, add(lerp(b2, t2, 0.5), (0, 0.004, 0.01)), t2], [0.012, 0.009, 0.0008], seg=6, name='tuft')])

        # ember cracks in the hide
        def j(p, a=0.007):
            return (p[0] + rnd.uniform(-a, a), p[1] + rnd.uniform(-a, a), p[2] + rnd.uniform(-a, a))

        for s, k in (('L', 1), ('R', -1)):
            trunk = [
                [(k * 0.09, 0.385, 0.15), (k * 0.1, 0.345, 0.095), (k * 0.1, 0.36, 0.045), (k * 0.1, 0.315, 0.0), (k * 0.09, 0.285, 0.03)],
                [(k * 0.1, 0.345, 0.095), (k * 0.1, 0.305, 0.085), (k * 0.09, 0.27, 0.06)],
                [(k * 0.05, 0.385, -0.07), (k * 0.065, 0.375, -0.12), (k * 0.045, 0.385, -0.17), (k * 0.055, 0.37, -0.225)],
                [(k * 0.065, 0.375, -0.12), (k * 0.08, 0.35, -0.1), (k * 0.08, 0.33, -0.065)],
                [(k * 0.07, 0.4, 0.21), (k * 0.075, 0.37, 0.175), (k * 0.07, 0.345, 0.2)],
                [(k * 0.1, 0.36, 0.045), (k * 0.09, 0.395, 0.02), (k * 0.07, 0.41, 0.04)],
                [(k * 0.1, 0.315, 0.0), (k * 0.09, 0.3, -0.045), (k * 0.08, 0.32, -0.085), (k * 0.075, 0.295, -0.11)],
                [(k * 0.09, 0.285, 0.03), (k * 0.07, 0.24, 0.045), (k * 0.045, 0.225, 0.02)],
                [(k * 0.075, 0.37, 0.175), (k * 0.085, 0.36, 0.15)],
            ]
            put(('trunk', 'ember'), inlay(o, tree, [[j(p) for p in line] for line in trunk], 0.003))
            thigh = [
                [(k * 0.13, 0.32, -0.165), (k * 0.13, 0.275, -0.195), (k * 0.13, 0.24, -0.165), (k * 0.12, 0.2, -0.15)],
                [(k * 0.13, 0.275, -0.195), (k * 0.13, 0.255, -0.225)],
            ]
            put(('legB' + s, 'ember'), inlay(o, tree, [[j(p, 0.005) for p in line] for line in thigh], 0.0028))
            shoulder = [
                [(k * 0.12, 0.275, 0.165), (k * 0.12, 0.245, 0.135), (k * 0.12, 0.21, 0.155), (k * 0.11, 0.185, 0.14)],
            ]
            put(('legF' + s, 'ember'), inlay(o, tree, [[j(p, 0.005) for p in line] for line in shoulder], 0.0028))

        # a tuft of flame at the tip of the tail
        tip = TAIL[4]
        for dx, dy, dz, r in ((0, 0.06, -0.012, 0.009), (0.012, 0.04, -0.02, 0.007), (-0.012, 0.045, 0.004, 0.007)):
            b0 = add(tip, (0, -0.012, 0.002))
            e = add(tip, (dx, dy, dz))
            put(('tail3', 'ember' if dx == 0 else 'flame'), [tube([b0, add(lerp(b0, e, 0.5), (dx * 0.6, 0, -0.008)), e], [r, r * 0.9, 0.0006], seg=6, name='flame')])
        put(('tail3', 'ember'), inlay(o, tree, [[(0.02, 0.36, -0.41), (0.02, 0.385, -0.45), (0.014, 0.42, -0.475)]], 0.0026))

        mats = dict(ember=ember, flame=flame, tuft=dark)
        for (bone, kind), objs in parts.items():
            o2 = kit.join(objs, kind)
            if bone == 'trunk':
                fig.add(o2, mats[kind], weights=spine_w)
            else:
                fig.add(o2, mats[kind], bone, detail=1.2 if kind != 'tuft' else 1.0)

    body.then(carve)

    # ---- head: a long wedge of a skull, swept-back ears
    head = fig.skin('head', coat, voxel=0.003, relax=2, detail=2.0, weight_passes=0)
    head.add(ball((0, 0.41, 0.288), 0.056, sq=(0.95, 0.9, 1.12), name='skull'), 'head')
    head.add(limb((0, 0.413, 0.32), (0, 0.4, 0.436), 0.035, 0.022, sq=0.85, hint=(0, 1, 0), name='muzzle'), 'head')
    head.add(ball((0, 0.404, 0.44), 0.019, sq=(1.15, 0.9, 0.9), name='nosepad'), 'head')
    for k in (-1, 1):
        head.add(tube([(k * 0.011, 0.44, 0.352), (k * 0.03, 0.447, 0.33), (k * 0.046, 0.438, 0.3)], [0.008, 0.011, 0.008], seg=8, name='brow'), 'head')
        head.add(ball((k * 0.038, 0.396, 0.3), 0.027, sq=(0.8, 1, 1.1), name='cheek'), 'head')
        head.add(limb((k * 0.02, 0.392, 0.34), (k * 0.014, 0.386, 0.425), 0.015, 0.01, name='lip'), 'head')
        head.add(tube([(k * 0.032, 0.44, 0.272), (k * 0.053, 0.484, 0.236), (k * 0.062, 0.508, 0.184)], [0.021, 0.016, 0.002], sq=0.45, seg=10, name='ear'), 'head')

    def face(o):
        tree = bvh(o)
        # snarl: wrinkles across the top of the muzzle
        for z in (0.352, 0.374, 0.396):
            L = lay(tree, [(-0.022, 0.45, z), (0, 0.46, z + 0.004), (0.022, 0.45, z)], 0.006)
            groove(o, [p for p, _ in L], 0.006, 0.003)
        for k in (-1, 1):
            hit = cast(tree, (k * 0.028, 0.427, 0.6), (0, 0, -1)) or (k * 0.028, 0.427, 0.335)
            kit.inflate(o, hit, 0.014, -0.0055)
            fig.add(ball(add(hit, (0, 0, -0.005)), 0.0078, sq=(1.25, 0.62, 0.8), rot=(0, k * 0.5, -k * 0.4), sub=2, name='eye'), flame, 'head', detail=1.5)
            put = inlay(o, tree, [[(k * 0.03, 0.47, 0.31), (k * 0.047, 0.45, 0.275), (k * 0.05, 0.425, 0.25)], [(k * 0.047, 0.45, 0.275), (k * 0.06, 0.42, 0.285)]], 0.0024, depth=0.003)
            fig.add(kit.join(put, 'vein'), ember, 'head')
            # upper teeth: a fang and a row behind it
            teeth = []
            for z, x, long in ((0.418, 0.014, 0.024), (0.4, 0.017, 0.011), (0.385, 0.018, 0.01), (0.37, 0.019, 0.009), (0.355, 0.02, 0.008)):
                b0 = cast(tree, (k * x, 0.3, z), (0, 1, 0)) or (k * x, 0.384, z)
                b0 = add(b0, (0, 0.004, 0))
                teeth.append(tube([b0, add(b0, (0, -long, 0.002))], [0.0052 if long > 0.02 else 0.004, 0.0005], seg=5, name='tooth'))
            fig.add(kit.join(teeth, 'teeth'), tooth, 'head', detail=1.4)

    head.then(face)
    fig.add(ball((0, 0.407, 0.452), 0.0125, sq=(1.2, 0.85, 0.8), name='nose'), paint('#0e0a08', 'paint', edge=0.5), 'head')
    for k in (-1, 1):  # the glow inside the ears
        fig.add(tube([(k * 0.034, 0.451, 0.2805), (k * 0.051, 0.48, 0.2475), (k * 0.0585, 0.496, 0.212)], [0.0045, 0.0042, 0.0008], sq=0.5, seg=5, name='earglow'), ember, 'head')
    fig.add(ball((0, 0.398, 0.318), 0.022, sq=(1, 0.8, 1.2), name='throat'), ember, 'head')
    ruff = []  # a ruff of dark fur behind the jaw
    for k in (-1, 1):
        for b0, t0, r in (((0.046, 0.405, 0.272), (0.08, 0.395, 0.222), 0.013), ((0.042, 0.383, 0.278), (0.068, 0.356, 0.236), 0.012), ((0.03, 0.366, 0.28), (0.044, 0.334, 0.25), 0.011)):
            b0, t0 = (k * b0[0], b0[1], b0[2]), (k * t0[0], t0[1], t0[2])
            ruff.append(tube([b0, add(lerp(b0, t0, 0.5), (k * 0.006, 0, 0.004)), t0], [r, r * 0.75, 0.0008], seg=6, name='ruff'))
    fig.add(kit.join(ruff, 'ruff'), dark, 'head')

    # ---- lower jaw, hanging open on the fire inside
    jaw = kit.fuse(
        [
            limb((0, 0.384, 0.3), (0, 0.36, 0.424), 0.022, 0.0135, sq=0.72, hint=(0, 1, 0), name='jaw'),
            ball((0, 0.357, 0.42), 0.0135, sq=(1.1, 0.8, 1.0), name='chin'),
            ball((0.02, 0.386, 0.305), 0.016, name='hinge'),
            ball((-0.02, 0.386, 0.305), 0.016, name='hinge'),
        ],
        voxel=0.003,
        relax=2,
        name='jaw',
    )
    tj = bvh(jaw)
    fig.add(jaw, ash, 'jaw', detail=1.5)
    low = []
    for k in (-1, 1):
        for z, x, long in ((0.406, 0.0095, 0.02), (0.388, 0.012, 0.009), (0.372, 0.014, 0.008), (0.356, 0.015, 0.008)):
            b0 = cast(tj, (k * x, 0.6, z), (0, -1, 0)) or (k * x, 0.37, z)
            b0 = add(b0, (0, -0.004, 0))
            low.append(tube([b0, add(b0, (0, long, 0.001))], [0.0048 if long > 0.015 else 0.0038, 0.0005], seg=5, name='tooth'))
    fig.add(kit.join(low, 'teeth'), tooth, 'jaw', detail=1.4)
    t0 = cast(tj, (0, 0.6, 0.33), (0, -1, 0)) or (0, 0.385, 0.33)
    t1 = cast(tj, (0, 0.6, 0.4), (0, -1, 0)) or (0, 0.372, 0.4)
    fig.add(limb(add(t0, (0, 0.001, 0)), add(t1, (0, 0.002, 0)), 0.013, 0.009, sq=0.4, hint=(0, 1, 0), name='tongue'), flame, 'jaw')
    fig.finish()
