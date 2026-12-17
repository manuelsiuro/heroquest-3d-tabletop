"""Stone Sentinel: a temple guardian cut from grey stone blocks, woken by the runes carved into it.
Huge forearms and fists, a helm of a head sunk between its shoulders, moss in the corners."""

import math
import random

import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree

from lib import kit
from lib.anatomy import biped, plinth
from lib.figure import Figure
from lib.kit import add, ball, box, lerp, mul, norm, sub, tube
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


def lay(tree, pts, ray=None, step=0.012):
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


def inlay(o, lines, r, ray=None, depth=0.006, sink=0.45, wide=2.3):
    """Carves the lines into `o` and returns the glowing strips that lie in the cuts."""
    tree = bvh(o)
    laid = [lay(tree, pts, ray) for pts in lines]
    for L in laid:
        groove(o, [p for p, _ in L], r * wide, depth)
    out = []
    for L in laid:
        path = [add(p, mul(n, -depth * sink)) for p, n in L]
        out.append(tube(path, r, seg=4, samples=1, name='rune'))
    return out


def aim(o, at, up):
    """Turns a shape built upright at the origin so its up axis points along `up`, and moves it to `at`."""
    q = Vector(kit.V((0, 1, 0))).rotation_difference(Vector(kit.V(up)).normalized())
    M = np.array(q.to_matrix())
    kit.set_coords(o, kit.coords(o) @ M.T + np.array(kit.V(at)))
    return o


def block(size, seed, taper=(1.0, 1.0), bevel=0.009, voxel=0.0065, chips=4, cracks=2, rough=0.0026):
    """A worked stone block, upright at the origin: worn edges, knocked-off corners, cracks.
    taper = (factor at the top, factor at the bottom) on its width and depth."""
    rnd = random.Random(seed)
    sx, sy, sz = size
    o = box((0, 0, 0), size, bevel=min(bevel, min(size) * 0.3), name='block')
    kit.remesh(o, voxel, 1)
    half = (sx / 2, sy / 2, sz / 2)
    for _ in range(chips):
        ax = rnd.randrange(3)
        p = [rnd.choice((-1, 1)) * half[i] for i in range(3)]
        p[ax] = rnd.uniform(-0.9, 0.9) * half[ax]
        big = rnd.random() < 0.3
        f = min(1.0, min(size) / 0.12)  # thin slabs take smaller chips
        kit.inflate(o, tuple(p), (rnd.uniform(0.05, 0.075) if big else rnd.uniform(0.028, 0.05)) * max(f, 0.5), -(rnd.uniform(0.018, 0.026) if big else rnd.uniform(0.008, 0.015)) * f)
    kit.noise_displace(o, rough, 0.07, seed=seed)
    kit.noise_displace(o, rough * 0.5, 0.016, seed=seed + 5)
    tree = bvh(o)
    for _ in range(cracks):
        ax = rnd.randrange(3)
        sgn = rnd.choice((-1, 1))
        u, v = [i for i in range(3) if i != ax]
        p = [0.0, 0.0, 0.0]
        p[ax] = sgn * half[ax]
        p[u] = rnd.uniform(-1, 1) * half[u]
        p[v] = -half[v] if rnd.random() < 0.5 else half[v]
        pts = [tuple(p)]
        steps = rnd.randint(3, 5)
        dv = -p[v] * 2 * rnd.uniform(0.4, 0.8) / steps
        for _ in range(steps):
            p[u] = max(-half[u], min(half[u], p[u] + rnd.uniform(-0.03, 0.03)))
            p[v] += dv
            pts.append(tuple(p))
        L = lay(tree, pts)
        groove(o, [q for q, _ in L], 0.0075, 0.005)
    if taper != (1.0, 1.0):
        top, bot = taper

        def tp(p):
            k = bot + (top - bot) * (p[1] / sy + 0.5)
            return (p[0] * k, p[1], p[2] * k)

        kit.deform(o, tp)
    # no two blocks sit quite square
    kit.transform(o, rot=(rnd.uniform(-0.03, 0.03), rnd.uniform(-0.05, 0.05), rnd.uniform(-0.03, 0.03)))
    return o


# rune strokes in a square of -1..1
G_DIAMOND = [[(0, 1), (0.62, 0.3), (0, -0.4), (-0.62, 0.3), (0, 1)], [(0, -0.4), (0, -1)]]
G_ARROW = [[(0, -1), (0, 1)], [(-0.6, 0.25), (0, 0.9), (0.6, 0.25)]]
G_ZIG = [[(-0.5, 1), (0.5, 0.42), (-0.5, -0.2), (0.5, -1)]]
G_FORK = [[(0, -1), (0, 0.15)], [(-0.6, 1), (0, 0.15), (0.6, 1)]]
G_GATE = [[(-0.55, -1), (-0.55, 1)], [(0.55, -1), (0.55, 1)], [(-0.55, 0.45), (0.55, -0.45)]]
G_HOOK = [[(-0.5, 1), (0.5, 1), (0.5, -0.1), (-0.5, -0.1)], [(0, -0.1), (0, -1)]]


def glyph(strokes, origin, ux, uy, sx, sy=None):
    sy = sx if sy is None else sy
    return [[add(origin, add(mul(ux, x * sx), mul(uy, y * sy))) for x, y in s] for s in strokes]


def build():
    fig = Figure('sentinel', height=0.99, base_r=0.44, tris=11000, motion=dict(attack='slam', cast='hands', shoot='throw', cadence=1.0, stride=0.33, heavy=1, twitch=0, armSwing=0.18, lean=0.03, flare='#7fb8ff'))
    J = biped(fig, dict(hipY=0.42, hipW=0.1, kneeY=0.23, ankleY=0.05, waistY=0.5, shoulderY=0.8, shoulderW=0.235, neckY=0.82, headY=0.86, upper=0.21, fore=0.23, armR=(-0.12, 0.3), foreR=(-0.45, 0.06), armL=(-0.12, 0.3), foreL=(-0.45, 0.06), hunch=0.07, stance=0.04))
    fig.socket('itemR', add(J['handR'], (0, -0.04, 0.06)))
    stone = paint('#8a857c', 'stone', edge=0.6)
    dark = paint('#6a655e', 'stone', edge=0.6)
    rune = paint('#7fc8ff', 'glow')
    moss = paint('#50632f', 'cloth', vary=0.14, edge=0.55, wash=0.9)
    plinth(fig, 'monster')

    runes = {}

    def carve(o, bone, lines, ray, r=0.0055):
        runes.setdefault(bone, []).extend(inlay(o, lines, r, ray))

    def mossy(o, bone, spots, seed):
        """Cushions of moss on the upward faces of a block."""
        tree = bvh(o)
        for i, (x, z, r) in enumerate(spots):
            hit = tree.ray_cast(kit.V((x, 2.0, z)), kit.V((0, -1, 0)))
            if hit[0] is None:
                continue
            m = ball(add(kit.F(hit[0]), (0, -r * 0.1, 0)), r, sq=(1, 0.42, 1), name='moss')
            kit.noise_displace(m, r * 0.3, r * 0.5, seed=seed + i)
            fig.add(m, moss, bone, detail=0.8)

    X, Y, Z = (1, 0, 0), (0, 1, 0), (0, 0, 1)

    # ---- legs: columns on slab feet
    for s, k in (('L', 1), ('R', -1)):
        hp, kn, an = J['hip' + s], J['knee' + s], J['ankle' + s]
        thigh = aim(block((0.135, 0.21, 0.145), 10 + k, taper=(1.1, 0.9)), lerp(hp, kn, 0.5), sub(hp, kn))
        fig.add(thigh, stone, 'leg' + s)
        shin = aim(block((0.14, 0.2, 0.15), 20 + k, taper=(0.9, 1.14)), lerp(kn, an, 0.52), sub(kn, an))
        carve(shin, 'shin' + s, glyph(G_ARROW if k > 0 else G_FORK, (kn[0] + k * 0.006, 0.132, 0.4), X, Y, 0.026, 0.042), (0, 0, -1))
        fig.add(shin, dark, 'shin' + s)
        fig.add(kit.transform(block((0.105, 0.085, 0.06), 30 + k, chips=2, cracks=0, bevel=0.016), at=add(kn, (0, 0.005, 0.07)), rot=(-0.15, 0, 0)), stone, 'shin' + s)
        foot = kit.transform(block((0.175, 0.085, 0.25), 40 + k, taper=(0.82, 1.0)), at=(an[0], 0.0425, an[2] + 0.04))
        mossy(foot, 'shin' + s, [(an[0] + 0.045, 0.125, 0.034)] if k > 0 else [(an[0] - 0.05, -0.04, 0.03), (an[0] - 0.02, 0.13, 0.022)], 3)
        fig.add(foot, stone, 'shin' + s)
        fig.add(ball(hp, 0.07, name='hipjoint'), dark, 'leg' + s, detail=0.6)

    # ---- pelvis, belt, the slab that hangs in front, belly, chest
    fig.add(kit.transform(block((0.31, 0.13, 0.21), 50, taper=(1.0, 0.86)), at=(0, 0.44, 0.0)), stone, 'hips')
    fig.add(kit.transform(block((0.335, 0.045, 0.235), 51, chips=3, cracks=0), at=(0, 0.497, 0.005)), dark, 'hips')
    tab = kit.transform(block((0.094, 0.21, 0.036), 52, taper=(1.0, 0.72), chips=2, cracks=1, bevel=0.008, voxel=0.005), at=(0, 0.385, 0.122), rot=(-0.06, 0, 0))
    for i, g in enumerate((G_FORK, G_GATE, G_HOOK)):
        carve(tab, 'hips', glyph(g, (0, 0.455 - i * 0.058, 0.4), X, Y, 0.017, 0.02), (0, 0, -1), r=0.0042)
    fig.add(tab, dark, 'hips')
    fig.add(kit.transform(block((0.25, 0.15, 0.2), 53, taper=(1.12, 0.9)), at=(0, 0.562, 0.03), rot=(0.1, 0, 0)), dark, 'torso')
    chest = kit.transform(block((0.44, 0.235, 0.285), 54, taper=(1.0, 0.8), chips=6, cracks=3), at=(0, 0.715, 0.055), rot=(0.15, 0, 0))
    ring = [(math.sin(a) * 0.072, 0.722 + math.cos(a) * 0.072, 0.5) for a in [i * math.pi * 2 / 18 for i in range(19)]]
    carve(chest, 'torso', [ring] + glyph(G_DIAMOND, (0, 0.722, 0.5), X, Y, 0.042), (0, 0, -1), r=0.006)
    for k in (-1, 1):
        carve(chest, 'torso', [[(k * 0.072, 0.722, 0.5), (k * 0.125, 0.722, 0.5), (k * 0.165, 0.765, 0.5)], [(k * 0.125, 0.722, 0.5), (k * 0.16, 0.685, 0.5)]], (0, 0, -1), r=0.005)
    carve(chest, 'torso', glyph(G_GATE, (0, 0.72, -0.5), X, Y, 0.06, 0.065), (0, 0, 1), r=0.006)
    tc = bvh(chest)
    L = lay(tc, [(-0.175, 0.805, 0.5), (0.175, 0.805, 0.5), (0.142, 0.64, 0.5), (-0.142, 0.64, 0.5), (-0.175, 0.805, 0.5)], ray=(0, 0, -1))
    groove(chest, [q for q, _ in L], 0.006, 0.004)
    carve(chest, 'torso', glyph(G_FORK, (-0.135, 0.735, -0.5), X, Y, 0.022, 0.03) + glyph(G_ARROW, (0.135, 0.735, -0.5), X, Y, 0.022, 0.03), (0, 0, 1), r=0.0045)
    mossy(chest, 'torso', [(-0.185, -0.04, 0.036), (0.19, 0.0, 0.026)], 7)
    fig.add(chest, stone, 'torso', detail=1.2)
    collar = kit.transform(block((0.3, 0.07, 0.2), 55, chips=3, cracks=1), at=(0, 0.835, 0.03), rot=(0.12, 0, 0))
    mossy(collar, 'torso', [(0.09, -0.03, 0.034), (-0.11, -0.045, 0.024)], 21)
    fig.add(collar, dark, 'torso')

    # ---- arms: slab shoulders, column upper arms, heavy flared forearms, block fists
    for s, k in (('L', 1), ('R', -1)):
        sh, el, ha = J['shoulder' + s], J['elbow' + s], J['hand' + s]
        pad = kit.transform(block((0.21, 0.165, 0.22), 60 + k, taper=(0.86, 1.0), chips=6), at=add(sh, (k * 0.03, 0.03, 0)), rot=(0, 0, -k * 0.25))
        carve(pad, 'arm' + s, glyph(G_HOOK if k > 0 else G_ZIG, add(sh, (k * 0.035, 0.035, 0.4)), X, Y, 0.03, 0.036), (0, 0, -1), r=0.005)
        tier = kit.transform(block((0.15, 0.05, 0.17), 65 + k, taper=(0.85, 1.0), chips=3, cracks=0), at=add(sh, (k * 0.012, 0.128, 0)), rot=(0, 0, -k * 0.25))
        mossy(tier, 'arm' + s, [(sh[0] + k * 0.02, sh[2] - 0.03, 0.04), (sh[0] - k * 0.03, sh[2] + 0.05, 0.026)] if k > 0 else [(sh[0] - 0.02, sh[2] - 0.05, 0.03)], 11 + k)
        fig.add(tier, dark, 'arm' + s)
        mossy(pad, 'arm' + s, [(sh[0] + k * 0.11, sh[2] + 0.03, 0.03)] if k < 0 else [], 15)
        fig.add(pad, stone, 'arm' + s, detail=1.1)
        fig.add(aim(block((0.13, 0.17, 0.13), 70 + k, taper=(1.0, 0.9)), lerp(sh, el, 0.56), sub(sh, el)), dark, 'arm' + s)
        e = ball(el, 0.068, name='elbow')
        kit.noise_displace(e, 0.004, 0.04, seed=3)
        fig.add(e, dark, 'fore' + s, detail=0.6)
        d = norm(sub(el, ha))  # up the forearm
        fwd = norm((0, -d[2], d[1]))  # across it, towards the front
        fore = aim(block((0.155, 0.21, 0.155), 80 + k, taper=(0.82, 1.15)), lerp(el, ha, 0.5), d)
        o0 = add(lerp(el, ha, 0.5), (k * 0.4, 0, 0))
        carve(fore, 'fore' + s, glyph(G_ZIG, o0, fwd, d, 0.03, 0.07), (-k, 0, 0))
        fig.add(fore, stone, 'fore' + s, detail=1.1)
        fig.add(aim(block((0.188, 0.04, 0.188), 85 + k, chips=2, cracks=0), lerp(el, ha, 0.9), d), dark, 'fore' + s)
        fc = add(ha, mul(d, -0.07))
        fist = aim(block((0.19, 0.16, 0.2), 90 + k, taper=(0.94, 1.0), chips=3, cracks=1, bevel=0.022), fc, d)
        # fingers: grooves across the knuckles
        tf = bvh(fist)
        for i in (-1, 0, 1):
            a = add(fc, add(mul(fwd, 0.4), (i * 0.047, 0, 0)))
            L = lay(tf, [add(a, mul(d, 0.02)), add(a, mul(d, -0.3))], ray=mul(fwd, -1))
            groove(fist, [q for q, _ in L], 0.008, 0.007)
        carve(fist, 'item' + s, glyph(G_ARROW, add(fc, (k * 0.4, 0, 0)), fwd, d, 0.036, 0.042), (-k, 0, 0), r=0.005)
        fig.add(fist, stone, 'item' + s, detail=1.1)
        thumb = aim(block((0.055, 0.09, 0.065), 95 + k, chips=1, cracks=0, bevel=0.014), add(fc, add(mul(fwd, 0.09), (-k * 0.078, 0, 0))), d)
        fig.add(thumb, dark, 'item' + s, detail=0.7)

    # ---- head: a helm of stone with a brow, a slit of light for eyes, a crest
    c = J['head']
    hc = (0, c[1] + 0.012, c[2] + 0.005)
    skull = kit.transform(block((0.18, 0.15, 0.175), 100, taper=(0.84, 1.0), chips=3, cracks=1, voxel=0.005), at=hc, rot=(0.08, 0, 0))
    for k in (-1, 1):
        carve(skull, 'head', [[(k * 0.014, hc[1] + 0.006, 0.5), (k * 0.06, hc[1] + 0.02, 0.5)]], (0, 0, -1), r=0.008)
    tk = bvh(skull)
    for i in (-1, 0, 1):  # a grille where a mouth would be
        L = lay(tk, [(i * 0.028, hc[1] - 0.024, 0.5), (i * 0.028, hc[1] - 0.066, 0.5)], ray=(0, 0, -1))
        groove(skull, [q for q, _ in L], 0.007, 0.006)
    fig.add(skull, dark, 'head', detail=1.6)
    fig.add(kit.transform(block((0.2, 0.042, 0.09), 101, chips=2, cracks=0, voxel=0.005), at=(0, hc[1] + 0.05, hc[2] + 0.058), rot=(0.24, 0, 0)), stone, 'head', detail=1.2)
    crest = kit.transform(block((0.046, 0.055, 0.21), 102, taper=(0.7, 1.0), chips=2, cracks=0, voxel=0.005), at=(0, hc[1] + 0.092, hc[2] - 0.012), rot=(0.12, 0, 0))
    fig.add(crest, stone, 'head')
    for k in (-1, 1):
        fig.add(kit.transform(block((0.034, 0.11, 0.115), 103 + k, taper=(1.0, 0.8), chips=1, cracks=0, voxel=0.005), at=(k * 0.103, hc[1] - 0.014, hc[2] + 0.014)), stone, 'head')

    for bone, objs in runes.items():
        fig.add(kit.join(objs, 'runes'), rune, bone, detail=1.3)
    fig.finish()
