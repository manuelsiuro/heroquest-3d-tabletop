"""Gloom Weaver: a cave spider the size of a hound. A low, armoured fore-body on eight long banded
legs, a swollen abdomen marked with a sickly glowing pattern that lures prey through the dark, a
cluster of small pale eyes, black hooked fangs, and threads of web trailing to the ground."""

import math

from mathutils.bvhtree import BVHTree

from lib import kit
from lib.anatomy import plinth
from lib.figure import Figure
from lib.kit import add, ball, lerp, limb, mul, tube
from lib.mats import paint

# where each leg leaves the fore-body (z), and how far forward its knee and foot reach
LEGS = {1: (0.105, 0.1, 0.15), 2: (0.07, 0.04, 0.06), 3: (0.035, -0.04, -0.06), 4: (0.0, -0.09, -0.16)}


def bvh(o):
    me = o.data
    return BVHTree.FromPolygons([v.co.copy() for v in me.vertices], [tuple(p.vertices) for p in me.polygons])


def down_onto(tree, x, z, top=1.0):
    """Where a ray straight down at (x, z) meets the surface: (point, normal), or None."""
    hit = tree.ray_cast(kit.V((x, top, z)), kit.V((0, -1, 0)))
    return (kit.F(hit[0]), kit.F(hit[1])) if hit[0] is not None else None


def joints(i, k):
    """Hip, knee and foot of leg i on side k (1 left, -1 right)."""
    z0, zk, zf = LEGS[i]
    hip = (k * 0.055, 0.185, z0)
    knee = (k * 0.19, 0.33 - abs(i - 2.5) * 0.015, z0 + zk)
    foot = (k * 0.3, 0.012, z0 + zf)
    return hip, knee, foot


def build():
    fig = Figure('weaver', height=0.45, base_r=0.44, tris=10000, motion=dict(plan='spider', stride=0.32, cadence=2.2, heavy=0, twitch=0.2, flare='#b6ff6a'))
    chitin = paint('#3a3532', 'scale', wash=0.9, edge=0.6)
    belly = paint('#4a423b', 'fur', wash=0.9, edge=0.5)
    band = paint('#c9bfa8', 'bone', wash=0.8)
    fang = paint('#121010', 'bone', edge=0.7)
    lure = paint('#b6ff6a', 'glow')
    eyes = paint('#e8fff0', 'glow')
    silk = paint('#d8d4cc', 'cloth', wash=0.4, edge=0.6)
    plinth(fig, 'monster')

    # ---- bones: the body, the abdomen, the head, eight legs of two joints each
    fig.bone('hips', None, (0, 0.2, -0.02), (0, 0.2, 0.03))
    fig.bone('torso', 'hips', (0, 0.2, 0.03), (0, 0.21, 0.12))
    fig.bone('head', 'torso', (0, 0.2, 0.12), (0, 0.2, 0.18))
    fig.bone('abdomen', 'hips', (0, 0.21, -0.04), (0, 0.27, -0.24))
    for i in LEGS:
        for side, k in (('L', 1), ('R', -1)):
            hip, knee, foot = joints(i, k)
            fig.bone('leg%d%s' % (i, side), 'torso', hip, knee)
            fig.bone('shin%d%s' % (i, side), 'leg%d%s' % (i, side), knee, foot)
    fig.socket('head', (0, 0.17, 0.2))

    # ---- the body: fore-body, waist, abdomen, and the legs fused on
    body = fig.skin('body', chitin, voxel=0.0042, relax=3, detail=1.2)
    body.add(ball((0, 0.2, 0.07), 0.075, sq=(1.0, 0.62, 1.2), name='forebody'), 'torso')
    body.add(ball((0, 0.19, 0.14), 0.045, sq=(1.0, 0.75, 0.9), name='face'), 'head')
    body.add(limb((0, 0.2, 0.0), (0, 0.205, -0.05), 0.025, 0.03, name='waist'), 'hips')
    for i in LEGS:
        for side, k in (('L', 1), ('R', -1)):
            hip, knee, foot = joints(i, k)
            leg, shin = 'leg%d%s' % (i, side), 'shin%d%s' % (i, side)
            body.add(ball(hip, 0.02, name='coxa'), leg)
            body.add(limb(hip, knee, 0.019, 0.015, bulge=0.004, at=0.35, name='femur'), leg)
            body.add(ball(knee, 0.016, name='knee'), shin)
            mid = lerp(knee, foot, 0.55)
            body.add(limb(knee, mid, 0.014, 0.011, name='tibia'), shin)
            body.add(limb(mid, foot, 0.011, 0.006, name='tarsus'), shin)

    def plates(o):
        # the fore-body's armour: a groove down the middle and grooves fanning out to the legs
        kit.crease(o, (0, 0.25, 0.02), (0, 0.25, 0.13), 0.006, 0.004)
        for k in (-1, 1):
            for a in (0.4, 1.0, 1.6):
                kit.crease(o, (0, 0.245, 0.07), (k * math.sin(a) * 0.07, 0.225, 0.07 + math.cos(a) * 0.075), 0.005, 0.003)

    body.then(plates)

    # pale bands at every leg joint, and bristles along the femurs
    for i in LEGS:
        for side, k in (('L', 1), ('R', -1)):
            hip, knee, foot = joints(i, k)
            mid = lerp(knee, foot, 0.55)
            d1 = kit.norm(kit.sub(knee, hip))
            d2 = kit.norm(kit.sub(foot, knee))
            fig.add(kit.join([tube([lerp(hip, knee, 0.84), lerp(hip, knee, 0.95)], [0.018, 0.017], seg=12, samples=2, name='band')], 'band'), band, 'leg%d%s' % (i, side))
            bands = [tube([lerp(knee, mid, 0.08), lerp(knee, mid, 0.2)], [0.0155, 0.015], seg=12, samples=2, name='band'), tube([lerp(mid, foot, 0.0), lerp(mid, foot, 0.1)], [0.0125, 0.012], seg=10, samples=2, name='band')]
            fig.add(kit.join(bands, 'bands'), band, 'shin%d%s' % (i, side))
            hairs = []
            for t in (0.3, 0.5, 0.7):
                p = lerp(hip, knee, t)
                hairs.append(tube([add(p, (0, 0.012, 0)), add(p, add(mul(d1, 0.012), (k * 0.004, 0.03, 0)))], [0.004, 0.0005], seg=5, samples=2, name='hair'))
            for t in (0.25, 0.55):
                p = lerp(knee, foot, t)
                hairs.append(tube([add(p, (k * 0.008, 0.004, 0)), add(p, add(mul(d2, -0.01), (k * 0.026, 0.01, 0)))], [0.0035, 0.0005], seg=5, samples=2, name='hair'))
            fig.add(kit.join(hairs, 'hairs'), belly, 'leg%d%s' % (i, side))

    # ---- the abdomen: swollen, furred underneath, the lure pattern on its back
    ab = fig.skin('abdomen', belly, voxel=0.0045, relax=3, detail=1.3, weight_passes=0)
    ab.add(ball((0, 0.26, -0.15), 0.12, sq=(1.0, 0.85, 1.2), name='abdomen'), 'abdomen')
    ab.add(ball((0, 0.24, -0.28), 0.035, sq=(1, 0.8, 1), name='tip'), 'abdomen')

    def lure_marks(o):
        tree = bvh(o)
        marks = []
        # a chevron of glowing scales down the back, and two rows of dots either side
        for n in range(5):
            z = -0.07 - n * 0.04
            w = 0.05 - n * 0.006
            for k in (-1, 1):
                for t in (0.0, 0.35, 0.7):
                    hit = down_onto(tree, k * w * (1 - t), z - 0.02 * (1 - t))
                    if hit:
                        marks.append(ball(add(hit[0], mul(hit[1], -0.002)), 0.008 - n * 0.0006, sq=(1, 0.5, 1), sub=1, name='lure'))
        for k in (-1, 1):
            for n in range(4):
                hit = down_onto(tree, k * 0.09, -0.1 - n * 0.045)
                if hit:
                    marks.append(ball(add(hit[0], mul(hit[1], -0.002)), 0.0075, sq=(1, 0.5, 1), sub=1, name='dot'))
        hit = down_onto(tree, 0, -0.04)
        if hit:
            marks.append(ball(hit[0], 0.016, sq=(1.2, 0.45, 1.6), sub=2, name='eye'))
        fig.add(kit.join(marks, 'lure'), lure, 'abdomen', detail=1.4)

    ab.then(lure_marks)
    # spinnerets, and threads of silk from them to the ground
    for k in (-1, 0, 1):
        fig.add(tube([(k * 0.012, 0.235, -0.3), (k * 0.016, 0.225, -0.325)], [0.007, 0.003], seg=6, samples=2, name='spinneret'), chitin, 'abdomen')
    threads = [tube([(0, 0.225, -0.32), (0.02, 0.12, -0.34), (0.05, 0.012, -0.36)], [0.0022, 0.0018, 0.0012], seg=5, name='thread'), tube([(0, 0.228, -0.31), (-0.04, 0.14, -0.33), (-0.09, 0.012, -0.33)], [0.002, 0.0016, 0.001], seg=5, name='thread')]
    fig.add(kit.join(threads, 'threads'), silk, 'abdomen')
    # a scrap of web on the base, among the feet
    web = []
    centre = (0.0, 0.004, -0.3)
    for a in range(7):
        phi = -1.2 + a * 0.4
        web.append(tube([centre, (math.sin(phi) * 0.14, 0.004, -0.3 + math.cos(phi) * -0.1 + 0.05)], 0.0014, seg=4, samples=2, name='spoke'))
    for r in (0.04, 0.075, 0.11):
        pts = [(math.sin(-1.2 + a * 0.4) * r * 1.27, 0.004, -0.3 + (math.cos(-1.2 + a * 0.4) * -0.1 + 0.05) * r / 0.11) for a in range(7)]
        web.append(tube(pts, 0.0012, seg=4, samples=2, name='ring'))
    fig.add(kit.join(web, 'web'), silk, 'base', detail=0.6)

    # ---- the head: eight eyes, fangs, two short palps
    eye_spots = [(0.016, 0.225, 0.172, 0.011), (-0.016, 0.225, 0.172, 0.011), (0.038, 0.222, 0.158, 0.008), (-0.038, 0.222, 0.158, 0.008), (0.008, 0.237, 0.158, 0.007), (-0.008, 0.237, 0.158, 0.007), (0.03, 0.235, 0.138, 0.006), (-0.03, 0.235, 0.138, 0.006)]
    fig.add(kit.join([ball((x, y, z), r, sub=2, name='eye') for x, y, z, r in eye_spots], 'eyes'), eyes, 'head', detail=1.6)
    for k in (-1, 1):
        base = (k * 0.018, 0.175, 0.17)
        fig.add(limb(base, (k * 0.016, 0.13, 0.19), 0.014, 0.011, name='chelicera'), chitin, 'head', detail=1.2)
        fig.add(tube([(k * 0.016, 0.135, 0.193), (k * 0.012, 0.105, 0.2), (k * 0.004, 0.098, 0.183)], [0.006, 0.004, 0.0008], seg=7, name='fang'), fang, 'head', detail=1.3)
        palp = [limb((k * 0.035, 0.18, 0.16), (k * 0.05, 0.16, 0.21), 0.008, 0.007, name='palp'), limb((k * 0.05, 0.16, 0.21), (k * 0.045, 0.125, 0.225), 0.007, 0.0055, name='palp')]
        fig.add(kit.join(palp, 'palp'), chitin, 'head')
    # a ridge of short spines along the fore-body's edge
    spines = []
    for n in range(9):
        a = -1.3 + n * (2.6 / 8)
        p = (math.sin(a) * 0.072, 0.225, 0.07 - math.cos(a) * 0.08 + 0.08)
        spines.append(tube([p, add(p, (math.sin(a) * 0.012, 0.016, 0))], [0.004, 0.0006], seg=5, samples=2, name='spine'))
    fig.add(kit.join(spines, 'spines'), band, 'torso')
    fig.finish()
