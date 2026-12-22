"""json/items_04.json: bark and moss, the bog's dead, goat-legged folk, giants, and things without a shape."""

import math
import random

from families import humanoid as hu, magic, ranged, weapons
from families.folk import Folk
from families.heads import short_coat
from families.shapes import spike
from lib import kit, surface
from lib.anatomy import plinth
from lib.figure import Figure
from lib.kit import add, ball, lerp, limb, mul, sheet, tube
from lib.mats import paint
from recipes import recipe

HALF = math.pi / 2


def leaf(at, d, long, wide, face=(0, 0, 1)):
    side = kit.norm(kit.F(kit.V(d).cross(kit.V(face))))
    return sheet(lambda u, v: add(at, add(mul(d, v * long), add(mul(side, (u - 0.5) * 2 * wide * math.sin(min(1, v * 0.92 + 0.08) * math.pi) ** 0.8), mul(face, 0.18 * long * math.sin(v * 2.6) + wide * 0.4 * abs(u - 0.5))))), 5, 7, 0.0045)


def bark(f, mat, moss=None, gap=0.036):
    """Ridges of bark down trunk and limbs."""
    def dress(o, tree):
        out = []
        for p, n in surface.spread(o, gap * f.k, f.rnd, lambda p, n: p[1] > 0.04):
            line = [p]
            for _ in range(3):
                q = add(line[-1], (f.rnd.uniform(-0.01, 0.01), -0.028 * f.k, f.rnd.uniform(-0.01, 0.01)))
                line.append(surface.nearest(tree, q)[0])
            out.append(tube(line, [0.003, 0.0085 * f.k, 0.0075 * f.k, 0.001], seg=6, samples=2))
        f.fig.add(kit.join(out, 'bark'), mat, 'root', detail=0)
        if moss:
            pad = [kit.aim(ball((0, 0, 0), f.k * f.rnd.uniform(0.01, 0.022), sq=(1, 0.5, 1), sub=2), n, p) for p, n in surface.spread(o, 0.04 * f.k, f.rnd, lambda p, n: n[1] > 0.35)]
            f.fig.add(kit.join(pad, 'moss'), moss, 'root', detail=0)
    return dress


def antlers(f, mat, plan, r=0.12, leaves=None):
    """plan: for each side a list of tines, each a list of points in head radii."""
    P, R = f.P, f.r
    out, lv = [], []
    for q, tines in plan:
        for t in tines:
            pts = [P(q * x, y, z) for x, y, z in t]
            out.append(tube(pts, [R * r] + [R * r * 0.75] * (len(pts) - 2) + [R * 0.015], seg=7))
            if leaves:
                for p in pts[1:]:
                    for _ in range(2):
                        lv.append(leaf(p, kit.norm((f.rnd.uniform(-1, 1), f.rnd.uniform(-0.1, 1), f.rnd.uniform(-0.6, 0.6))), R * 0.65, R * 0.17))
    f.fig.add(kit.join(out, 'antlers'), mat, 'head', detail=1.2)
    if lv:
        f.fig.add(kit.join(lv, 'leaves'), leaves, 'head', detail=1.2)


# ---------------------------------------------------------------- without a shape


@recipe('patchflesh_horror')
def patchflesh_horror():
    fig = Figure('patchflesh_horror', height=0.68, base_r=0.42, tris=8200, motion=dict(plan='blob', flare='#d8a8e0', cadence=1.4))
    plinth(fig, 'monster')
    rnd = random.Random(11)
    fig.bone('hips', None, (0, 0.05, 0), (0, 0.2, 0))
    fig.bone('torso', 'hips', (0, 0.2, 0), (0, 0.36, 0))
    fig.bone('head', 'torso', (0, 0.36, 0.02), (0, 0.55, 0.04))
    lobes = [((0.05, 0.13, 0.12), (0.12, 0.03, 0.32), 0.075), ((-0.04, 0.12, -0.12), (-0.1, 0.03, -0.31), 0.085), ((0.16, 0.24, 0), (0.33, 0.06, 0.06), 0.08), ((-0.18, 0.28, 0.02), (-0.33, 0.32, 0.17), 0.06)]
    for i, (a, b, r) in enumerate(lobes):
        fig.bone('lobe%d' % (i + 1), 'hips' if i < 3 else 'torso', a, b)
    fig.socket('head', (0, 0.4, 0.26))
    hide = paint('#a87f98', 'skin', rough=0.28, wash=0.95, edge=0.35, vary=0.2)
    b = fig.skin('body', hide, voxel=0.0065, relax=3, detail=2.2)
    for c, r, bone in (((0, 0.17, 0), 0.2, 'hips'), ((0.05, 0.31, -0.01), 0.19, 'torso'), ((-0.09, 0.4, 0.02), 0.145, 'head'), ((0.1, 0.46, -0.03), 0.12, 'head'), ((-0.14, 0.24, -0.06), 0.13, 'torso'), ((0.02, 0.36, 0.1), 0.13, 'head')):
        b.add(ball(c, r, sq=(1, 0.95, 0.95)), bone)
    for i, (a, e, r) in enumerate(lobes):
        m = add(lerp(a, e, 0.55), (0, 0.035, 0))
        b.add(tube([a, m, e], [r * 1.15, r, r * 0.8], seg=16, samples=5), 'lobe%d' % (i + 1))
        b.add(ball(e, r * 0.95, sq=(1.1, 0.7 if i < 3 else 1, 1.1)), 'lobe%d' % (i + 1))
    amber, green = paint('#c08a3a', 'skin', rough=0.26, vary=0.15), paint('#8a9a50', 'skin', rough=0.26, vary=0.15)
    eyes = []

    def dress(o):
        kit.deform(o, lambda p: (p[0], max(0.006, p[1]), p[2]))
        kit.inflate(o, (0.02, 0.33, 0.27), 0.12, -0.075)  # the maw
        kit.noise_displace(o, 0.012, 0.07, seed=5)
        tree = surface.bvh(o)
        for mat, sd in ((amber, 3), (green, 8)):  # patches of other flesh
            spots = [kit.aim(ball((0, 0, 0), rnd.uniform(0.025, 0.055), sq=(1, 0.11, rnd.uniform(0.7, 1.4)), sub=3), n, add(p, mul(n, -0.003))) for p, n in surface.spread(o, 0.115, random.Random(sd))]
            fig.add(kit.join(spots, 'patch'), mat, 'root', detail=0)
        for p, n in surface.spread(o, 0.05, rnd, lambda p, n: math.sin(p[0] * 14 + 1) * math.sin(p[1] * 15) > 0.25 and p[1] > 0.12 and kit.dist(p, (0.02, 0.33, 0.24)) > 0.12):
            r = rnd.choice((0.014, 0.019, 0.027))
            bone = 'head' if p[1] > 0.34 else 'torso' if p[1] > 0.2 else 'hips'
            c = add(p, mul(n, r * 0.35))
            eyes.append((c, n, r, bone))
        warts = [ball(add(p, mul(n, 0.002)), rnd.uniform(0.008, 0.02), sub=2) for p, n in surface.spread(o, 0.06, rnd)]
        fig.add(kit.join(warts, 'warts'), hide, 'root', detail=0)
        gum, tooth = paint('#7a2430', 'skin', rough=0.2), paint('#e8dab0', 'bone')
        c = (0.02, 0.33, 0.0)
        lips, teeth = [], []
        for i in range(27):
            a = i / 26 * 6.283
            x, y = math.sin(a) * 0.122, math.cos(a) * 0.082
            hit = surface.cast(tree, (c[0] + x, c[1] + y, 0.6), (0, 0, -1))
            p = hit[0] if hit else (c[0] + x, c[1] + y, 0.2)
            lips.append(p)
            if i < 26:
                teeth.append(spike(add(p, (0, 0, 0.004)), kit.norm((-x, -y, 0.03)), rnd.uniform(0.045, 0.075), 0.0095, 6))
        fig.add(tube(lips, 0.0135, seg=8, samples=1), gum, 'head', detail=1.0)
        fig.add(kit.join(teeth, 'teeth'), tooth, 'head', detail=1.4)
        fig.add(ball((0.02, 0.33, 0.165), 0.085, sq=(1.25, 0.85, 0.35)), paint('#3a0c14', 'skin', rough=0.2), 'head', detail=0.5)
        fig.add(tube([(0.02, 0.3, 0.17), (0.05, 0.27, 0.26), (0.1, 0.22, 0.29), (0.13, 0.19, 0.27)], [0.032, 0.027, 0.018, 0.003], seg=10, sq=0.6), gum, 'head', detail=0.8)
    b.then(dress)

    def with_eyes():
        white, dot = paint('#f0e6c0', 'gem', rough=0.08), paint('#14060a', 'paint')
        for bone in ('hips', 'torso', 'head'):
            own = [e for e in eyes if e[3] == bone]
            if own:
                fig.add(kit.join([ball(c, r, sub=3) for c, n, r, _ in own], 'eyes'), white, bone, detail=1.5)
                fig.add(kit.join([kit.aim(ball((0, 0, 0), r * 0.5, sq=(1, 0.35, 1), sub=2), n, add(c, mul(n, r * 0.88))) for c, n, r, _ in own], 'pupils'), dot, bone, detail=0)
    b.then(lambda o: with_eyes())
    fig.finish()


@recipe('glass_phantom')
def glass_phantom():
    fig = Figure('glass_phantom', height=1.0, base_r=0.32, tris=8000, motion=dict(plan='legless', hover=0.03, attack='claw', flare='#d0f0ff', cadence=1.4))
    plinth(fig, 'monster')
    J = hu.upper(fig, hu.stand(0.86, broad=1.0, hunch=0.07, armR=(-0.55, 0.55), foreR=(-1.25, 0.2), armL=(-0.35, 0.65), foreL=(-1.05, 0.25)))
    for i, (h, t) in enumerate((((0, 0.38, 0), (0, 0.26, -0.03)), ((0, 0.26, -0.03), (0.02, 0.15, -0.07)), ((0.02, 0.15, -0.07), (0.06, 0.07, -0.13)))):
        fig.bone('tail%d' % (i + 1), 'tail%d' % i if i else 'hips', h, t)
    fig.socket('itemL', J['handL'])
    g = fig.ghost_skin('glass', '#6f8fa0', voxel=0.006, relax=2, top='#d8eef8', alpha=(0.24, 0.45), glow=0.1, rough=0.04, weight_passes=6)
    sw = J['shoulderL'][0]
    g.add(limb(J['waist'], add(J['chest'], (0, 0.04, 0)), sw * 0.45, sw * 0.82), 'torso')
    g.add(limb(J['hip'], J['waist'], sw * 0.38, sw * 0.42), 'hips')
    for i, (a, b, r0, r1) in enumerate((((0, 0.4, 0), (0, 0.26, -0.03), 0.05, 0.06), ((0, 0.26, -0.03), (0.02, 0.15, -0.07), 0.06, 0.036), ((0.02, 0.15, -0.07), (0.07, 0.06, -0.14), 0.036, 0.004))):
        g.add(limb(a, b, r0, r1), 'tail%d' % (i + 1))
    r = 0.066
    P = hu.on_head(J, r)
    g.add(ball(J['head'], r, sq=(0.92, 1.05, 1.05)), 'head')
    g.add(ball(P(0, -0.65, 0.45), r * 0.55, sq=(0.95, 0.8, 1)), 'head')
    g.add(limb(J['neck'], J['head'], 0.024, 0.026), 'torso')
    bone = paint('#c8dce6', 'gem', rough=0.08, edge=0.5, emit=0.18)
    for s, q in (('L', 1), ('R', -1)):
        sh, el, ha = J['shoulder' + s], J['elbow' + s], J['hand' + s]
        g.add(limb(sh, el, 0.028, 0.02), 'arm' + s)
        g.add(limb(el, ha, 0.021, 0.015), 'fore' + s)
        d = kit.norm(kit.sub(ha, el))
        for t in (-0.6, -0.2, 0.2, 0.6):
            e = add(ha, add(mul(d, 0.05), (math.sin(t) * 0.05, 0.01, 0)))
            g.add(limb(ha, e, 0.011, 0.009), 'item' + s)
            fig.add(tube([e, add(e, add(mul(d, 0.03), (0, -0.012, 0))), add(e, add(mul(d, 0.05), (0, -0.045, 0)))], [0.0085, 0.006, 0.0006], seg=6), bone, 'item' + s, detail=0.7)
        fig.add(kit.join([ball(p, w, sub=2) for p, w in ((sh, 0.017), (el, 0.014), (ha, 0.011))] + [tube([sh, lerp(sh, el, 0.5), el], [0.0095, 0.006, 0.0085], seg=6)], 'bones'), bone, 'arm' + s, detail=0.6)
        fig.add(tube([el, lerp(el, ha, 0.5), ha], [0.0085, 0.0055, 0.0075], seg=6), bone, 'fore' + s, detail=0.5)
        # wings: bare struts with sheets of glass between
        root = (q * sw * 0.4, sh[1] - 0.01, J['chest'][2] - sw * 0.6)
        fig.bone('wisp' + s, 'torso', root, add(root, (q * 0.2, 0.2, -0.1)))
        el2 = add(root, (q * 0.13, 0.16, -0.06))
        tips = [add(root, (q * x, y, z)) for x, y, z in ((0.33, 0.2, -0.12), (0.34, 0.02, -0.16), (0.27, -0.14, -0.16), (0.15, -0.22, -0.13))]
        fig.add(kit.join([tube([root, add(lerp(root, el2, 0.5), (q * 0.02, 0.01, 0)), el2], [0.012, 0.01, 0.0095], seg=7)] + [tube([el2, add(lerp(el2, t, 0.5), (q * 0.02, 0.02, 0)), t], [0.0085, 0.006, 0.0008], seg=6) for t in tips], 'struts'), bone, 'wisp' + s, detail=1.0)
        for a, b in zip(tips, tips[1:] + [root]):
            fig.ghost(sheet(lambda u, v, a=a, b=b: lerp(el2, lerp(a, b, u), v * (1 - 0.28 * math.sin(u * math.pi) - 0.08 * abs(math.sin(u * 13)))), 8, 8, 0.004), '#8fb0c4', 'wisp' + s, top='#e8f8ff', alpha=0.36, glow=0.15)
    ribs = [tube([(q * sw * 0.08, y, J['chest'][2] - 0.055), (q * sw * w, y - 0.006, J['chest'][2]), (q * sw * 0.1, y - 0.03, J['chest'][2] + sw * 0.62)], 0.0062, seg=6) for q in (-1, 1) for y, w in zip([J['chest'][1] + 0.07 - 0.032 * i for i in range(5)], (0.62, 0.7, 0.7, 0.62, 0.5))]
    spine = [ball(lerp(add(J['hip'], (0, 0, -0.01)), add(J['neck'], (0, 0, -0.03)), i / 9), 0.0125, sub=2) for i in range(10)]
    fig.add(kit.join(ribs + spine, 'cage'), bone, 'torso', detail=1.0)
    hot = paint('#e8fbff', 'glow', emit=4.0)
    for q in (-1, 1):
        fig.add(ball(P(q * 0.36, 0.05, 0.82), r * 0.27, sq=(1, 0.9, 0.5), sub=2), paint('#10181e', 'paint'), 'head', detail=0.6)
        fig.add(ball(P(q * 0.36, 0.05, 0.98), r * 0.085, sub=2), hot, 'head', detail=0.5)
    fig.add(kit.join([spike(P(x, -0.5, 0.98 - 0.4 * abs(x)), (0, -1, 0), r * 0.24, r * 0.06, 5) for x in (-0.36, -0.18, 0, 0.18, 0.36)], 'teeth'), bone, 'head', detail=0.6)
    for i in range(6):  # mist about its foot
        a = i / 6 * 6.283
        c = lambda t, R, y: (math.sin(a + t) * R, y, math.cos(a + t) * R)
        fig.ghost(tube([c(0, 0.1, 0.05), c(0.5, 0.18, 0.035), c(1.0, 0.24, 0.05), c(1.4, 0.25, 0.1)], [0.012, 0.024, 0.018, 0.002], seg=8, samples=4), '#a8c0cc', 'tail3', top='#eefaff', alpha=0.3, glow=0.1)
    fig.finish()


@recipe('walking_slime')
def walking_slime():
    fig = Figure('walking_slime', height=1.0, base_r=0.4, tris=8200, motion=dict(plan='legless', attack='slam', cadence=1.1, heavy=0.6, flare='#c8ff5a'))
    plinth(fig, 'monster')
    J = hu.upper(fig, hu.stand(0.95, broad=1.45, hunch=0.05, armR=(-0.25, 0.5), foreR=(-0.75, 0.25), armL=(-0.1, 0.55), foreL=(-0.45, 0.3)))
    for i, (h, t) in enumerate((((0, 0.3, 0), (0, 0.18, 0)), ((0, 0.18, 0), (0, 0.06, 0)))):
        fig.bone('tail%d' % (i + 1), 'tail%d' % i if i else 'hips', h, t)
    fig.socket('itemL', J['handL'])
    low, high = '#1f8a3a', '#b8f04a'
    g = fig.ghost_skin('slime', low, voxel=0.0085, relax=3, top=high, alpha=(0.86, 0.72), glow=0.14, rough=0.04, weight_passes=10)
    sw = J['shoulderL'][0]
    g.add(limb((0, 0.05, 0), (0, 0.2, 0), 0.3, 0.19, seg=28), 'tail2')
    g.add(limb((0, 0.18, 0), J['hip'], 0.2, 0.155, seg=28), 'tail1')
    g.add(limb(J['hip'], J['waist'], 0.16, 0.165, seg=28), 'hips')
    g.add(ball(add(J['chest'], (0, 0.01, 0)), sw * 1.02, sq=(1.05, 0.9, 0.8)), 'torso')
    g.add(ball(add(J['head'], (0, -0.02, 0)), 0.095, sq=(1.05, 0.95, 1)), 'head')
    g.add(limb(J['neck'], J['head'], 0.1, 0.085), 'torso')
    rnd = random.Random(6)
    for i in range(11):
        a = i / 11 * 6.283
        R = rnd.uniform(0.3, 0.38)
        g.add(ball((math.sin(a) * R * 0.85, 0.03, math.cos(a) * R * 0.85), rnd.uniform(0.045, 0.075), sq=(1, 0.6, 1)), 'tail2')
    for s, q in (('L', 1), ('R', -1)):
        sh, el, ha = J['shoulder' + s], J['elbow' + s], J['hand' + s]
        g.add(ball(sh, 0.085), 'arm' + s)
        g.add(limb(sh, el, 0.075, 0.065), 'arm' + s)
        g.add(limb(el, ha, 0.066, 0.085), 'fore' + s)
        g.add(ball(ha, 0.092, sq=(1, 1.05, 1)), 'item' + s)
        for t, bone in ((0.35, 'arm'), (0.75, 'arm'), (1.2, 'fore'), (1.6, 'fore'), (1.95, 'item')):  # drips
            c = lerp(sh, el, t) if t < 1 else lerp(el, ha, t - 1)
            L = rnd.uniform(0.09, 0.17)
            g.add(tube([add(c, (0, -0.04, 0)), add(c, (0, -0.05 - L * 0.5, 0)), add(c, (0, -0.05 - L, 0))], [0.036, 0.015, 0.02], seg=10), bone + s)
    core = paint('#e8ff8a', 'glow', emit=1.4)
    H = J['head']
    for q in (-1, 1):
        fig.add(ball(add(H, (q * 0.036, 0.0, 0.082)), 0.021, sq=(1.15, 0.75, 0.6), sub=2), core, 'head', detail=0.7)
    fig.add(ball(add(H, (0, -0.052, 0.075)), 0.03, sq=(1.5, 0.55, 0.5)), paint('#0f3a18', 'gem', rough=0.05), 'head', detail=0.7)
    glint = paint('#f4ffd0', 'glow', emit=0.7)
    for bone, y0, y1, R in (('tail2', 0.06, 0.18, 0.2), ('hips', 0.3, 0.45, 0.13), ('torso', 0.5, 0.72, 0.15)):
        fig.add(kit.join([ball((rnd.uniform(-1, 1) * R, rnd.uniform(y0, y1), rnd.uniform(0.3, 1) * R), rnd.choice((0.006, 0.009, 0.014)), sub=2) for _ in range(12)], 'bubbles'), glint, bone, detail=0.9)
    debris = paint('#b8a878', 'bone')
    fig.add(kit.join([limb((0.05, 0.4, 0.09), (-0.05, 0.5, 0.07), 0.01, 0.01), ball((0.054, 0.394, 0.09), 0.016, sub=2), ball((-0.054, 0.506, 0.07), 0.016, sub=2)], 'bone'), debris, 'hips', detail=0.6)
    fig.add(kit.lathe([(0, 0.006), (0.34, 0.006), (0.385, 0.001)], seg=50), paint(low, 'gem', rough=0.08), 'base', detail=0.5)
    fig.finish()


# ---------------------------------------------------------------- wood


@recipe('striding_mangrove')
def striding_mangrove():
    wet, moss = paint('#3a2f26', 'wood', rough=0.4, wash=1.0, edge=0.6), paint('#5f7a34', 'fur', edge=0.6)
    f = Folk('striding_mangrove', 1.12, 0.45, wet, pose='hang', broad=1.45, legs=0.9, hunch=0.04, stance=0.07, tall=1.24, tris=8300, flare='#a8d060', upper=0.2, fore=0.22, armR=(-0.3, 0.6), foreR=(-0.75, 0.25), armL=(-0.15, 0.7), foreL=(-0.5, 0.35), motion=dict(attack='slam', heavy=0.75, cadence=1.0))
    J, k = f.J, f.k
    t = f.body(arm=1.35, leg=1.0, belly=1.05, muscle=0.7, neck=2.2, hands=('none', 'none'), feet='none', dress=bark(f, wet, moss, 0.045))
    for s, q in (('L', 1), ('R', -1)):  # stilt roots arch out and down from each leg
        kn = J['knee' + s]
        for i, (x, z) in enumerate(((0.2, 0.12), (0.24, -0.1), (0.08, 0.27), (0.07, -0.24))):
            e = (q * (J['hipL'][0] + x), 0.012, z)
            m = (q * (J['hipL'][0] + x * 0.75), 0.23 + 0.03 * (i % 2), z * 0.7)
            t.add(tube([add(kn, (0, 0.07, 0)), m, (e[0], 0.1, e[2]), e], [0.048, 0.034, 0.026, 0.02], seg=9, samples=5), 'shin' + s)
        e, h = J['elbow' + s], J['hand' + s]  # club-like boughs
        d = kit.norm(kit.sub(h, e))
        t.add(limb(lerp(e, h, 0.4), add(h, mul(d, 0.06)), 0.055, 0.092), 'fore' + s)
        for i in range(6):
            a = i / 6 * 6.283
            o = kit.norm(add(d, (math.cos(a) * 0.9, math.sin(a) * 0.5, math.sin(a) * 0.8)))
            t.add(limb(h, add(h, mul(o, 0.13)), 0.05, 0.016), 'fore' + s)
        sh = J['shoulder' + s]
        for dx, dy, dz, L in ((0.5, 1, 0.1, 0.17), (1, 0.6, -0.3, 0.17), (0.1, 1, -0.5, 0.15)):
            t.add(limb(sh, add(sh, mul(kit.norm((q * dx, dy, dz)), L)), 0.045, 0.012), 'arm' + s)
    t.add(limb(J['chest'], add(J['head'], (0, 0.04, 0)), 0.13, 0.085), 'torso')
    dark, hot = paint('#120d0a', 'wood'), paint('#c8f05a', 'glow', emit=2.6)
    f.r, f.P, f.hb = 0.1, hu.on_head(J, 0.1), 'head'
    P = f.P
    for q in (-1, 1):
        f.fig.add(ball(P(q * 0.38, 0.08, 0.86), 0.031, sq=(1.3, 0.75, 0.5), rot=(0, 0, q * 0.35)), dark, 'head', detail=0.7)
        f.fig.add(ball(P(q * 0.38, 0.07, 1.0), 0.0125, sub=2), hot, 'head', detail=0.5)
        f.fig.add(tube([P(q * 0.12, 0.2, 1.0), P(q * 0.45, 0.42, 1.0), P(q * 0.85, 0.5, 0.65)], [0.016, 0.02, 0.006], seg=7), wet, 'head', detail=0.7)
    f.fig.add(sheet(lambda u, v: P((u - 0.5) * 1.1, -0.45 - 0.26 * v * math.sin(u * math.pi) - 0.06 * math.sin(u * 26), 0.93 - 0.5 * (u - 0.5) ** 2 * 2), 18, 4, 0.01), dark, 'head', detail=0.7)
    crown = [tube([P(0, 0.4, -0.1), P(x * 0.6, 1.2, z * 0.6), P(x, 1.9 - 0.3 * abs(x), z)], [0.034, 0.022, 0.003], seg=7) for x, z in ((0.9, 0.2), (-0.8, 0.3), (0.3, -0.7), (-0.4, -0.5), (0.1, 0.4))]
    f.fig.add(kit.join(crown, 'boughs'), wet, 'head', detail=1.0)
    lv = [leaf(P(f.rnd.uniform(-1.1, 1.1), f.rnd.uniform(1.0, 1.9), f.rnd.uniform(-0.8, 0.6)), kit.norm((f.rnd.uniform(-1, 1), f.rnd.uniform(-0.4, 0.8), f.rnd.uniform(-0.8, 0.8))), 0.075, 0.02) for _ in range(34)]
    f.fig.add(kit.join(lv, 'leaves'), paint('#4f7a30', 'cloth', edge=0.6), 'head', detail=1.4)
    for s, q in (('L', 1), ('R', -1)):  # curtains of moss
        for bone, a, b, n in (('arm', J['shoulder' + s], J['elbow' + s], 6), ('fore', J['elbow' + s], J['hand' + s], 6)):
            vines = []
            for i in range(n):
                c = lerp(a, b, (i + 0.5) / n)
                L = f.rnd.uniform(0.12, 0.26)
                vines.append(tube([add(c, (0, -0.03, 0.02 * (-1) ** i)), add(c, (0.008, -0.03 - L * 0.5, 0.03 * (-1) ** i)), add(c, (0, -0.03 - L, 0.026 * (-1) ** i))], [0.014, 0.0125, 0.001], seg=6, sq=0.6))
            f.fig.add(kit.join(vines, 'moss'), moss, bone + s, detail=0.9)
    f.done()


@recipe('briar_stalker')
def briar_stalker():
    wood = paint('#3b2a22', 'wood', wash=1.0, edge=0.65)
    f = Folk('briar_stalker', 1.02, 0.34, wood, pose='claws', broad=0.92, legs=1.12, hunch=0.05, tall=1.24, stance=0.03, upper=0.2, fore=0.2, flare='#ffc85a', motion=dict(cadence=1.8, attack='claw'))
    f.claw = '#5a1f1c'
    J, k = f.J, f.k
    f.body(arm=0.62, leg=0.62, belly=0.52, chest=0.85, muscle=0.6, neck=0.7, hands=('claw', 'claw'), hand=1.5, feet='claw')
    vine, thorn = paint('#4a5a2a', 'wood', edge=0.6), paint('#8a2f28', 'bone', wash=0.85, edge=0.8)
    for bone, a, b, r, turns in [('torso', J['hip'], J['neck'], f.sw * 0.62, 2.6)] + [x for s in 'LR' for x in (('arm' + s, J['shoulder' + s], J['elbow' + s], 0.027, 1.6), ('fore' + s, J['elbow' + s], J['hand' + s], 0.024, 1.8), ('leg' + s, J['hip' + s], J['knee' + s], 0.04, 1.6), ('shin' + s, J['knee' + s], J['ankle' + s], 0.03, 1.8))]:
        d = kit.norm(kit.sub(b, a))
        x = kit.norm(kit.F(kit.V(d).cross(kit.V((0.31, 0.2, 0.93)))))
        y = kit.F(kit.V(d).cross(kit.V(x)))
        strands, sp = [], []
        for ph in (0, 2.1, 4.2):
            pts = []
            for i in range(15):
                t = i / 14
                A = ph + t * turns * 6.283 * (1 if ph != 2.1 else -1)
                o = add(mul(x, math.cos(A)), mul(y, math.sin(A)))
                R = r * (1.0 + 0.45 * math.sin(t * math.pi)) if bone == 'torso' else r * (1.15 - 0.3 * t)
                pts.append(add(lerp(a, b, t), mul(o, R)))
                if i % 3 == (1 if ph else 2):
                    sp.append(spike(pts[-1], kit.norm(add(o, mul(d, 0.35))), 0.062 if bone == 'torso' else 0.046, 0.0085, 6))
            strands.append(tube(pts, 0.0095 if bone == 'torso' else 0.0075, seg=6, samples=2))
        f.fig.add(kit.join(strands, 'vines'), vine, bone, detail=0.9)
        f.fig.add(kit.join(sp, 'thorns'), thorn, bone, detail=1.0)
    f.head(age=1.0, jaw=0.75, chin=1.3, nose=0.5, brow=1.5, cheek=1.5, ears=None, mouth=0.9, eyes='#ffb83a', eye_glow=3.2, skull=(0.82, 1.1, 0.95))
    antlers(f, wood, ((1, ([(0.45, 0.7, 0), (0.9, 1.4, -0.1), (0.8, 2.3, -0.1), (1.2, 3.2, 0.1)], [(0.88, 1.5, -0.1), (1.6, 1.9, 0.1), (1.9, 2.6, 0.1)], [(0.84, 2.2, -0.1), (0.3, 2.7, 0.0), (0.2, 3.2, 0.1)])), (-1, ([(0.45, 0.7, 0), (1.0, 1.1, -0.1), (1.6, 1.3, 0.0), (1.9, 1.9, 0.1)], [(1.1, 1.15, -0.1), (1.1, 1.8, 0.1)]))), 0.13, paint('#6a8a30', 'cloth', edge=0.6))
    f.done()


@recipe('acorn_druid')
def acorn_druid():
    f = Folk('acorn_druid', 0.66, 0.29, '#9a7a4e', pose='staff', broad=0.88, legs=0.95, tall=0.94, flare='#7aff8a', skin_kw=dict(wash=0.9), motion=dict(cadence=1.9))
    f.body(arm=0.72, leg=0.76, belly=0.72, muscle=0.5, hands=('fist', 'open'), feet='claw', hand=1.2)
    f.vest('#5a4028', 'wood', long=0.3)
    greens = [paint(c, 'cloth', edge=0.6) for c in ('#5a7a2c', '#7a8a34', '#a8782c')]
    J, sw = f.J, f.sw
    for row in range(6):  # a tunic of leaves
        y = lerp(J['shoulderL'], J['hip'], row / 4.2)[1] - 0.005
        R = sw * (0.98 if row < 2 else 0.88 + 0.07 * (row - 2))
        for c in range(3):
            lv = []
            for i in range(c, 18, 3):
                a = (i + 0.5 * (row % 2)) / 18 * 6.283
                o = (math.sin(a), 0, math.cos(a))
                lv.append(leaf((o[0] * R, y, J['chest'][2] * 0.5 + o[2] * R * 0.84), kit.norm((o[0] * 0.35, -1, o[2] * 0.35)), 0.085, 0.022, o))
            f.fig.add(kit.join(lv, 'tunic'), greens[c], 'torso' if row < 4 else 'hips', detail=1.0)
    f.belt('#4a3220', None)
    f.head(r=0.068, age=0.35, jaw=0.85, chin=1.0, nose=1.1, nose_w=0.8, brow=1.0, cheek=1.2, ears='point', ear=1.35, eyes='#a8ff7a', eye_glow=1.4, mouth=0.7)
    f.hair('#5a4a26', 'wild', 0.7)
    antlers(f, paint('#6a4a2c', 'wood', edge=0.6), [(q, ([(0.55, 0.75, 0.1), (1.0, 1.3, 0.0), (1.15, 1.95, 0.1)], [(0.95, 1.25, 0.0), (1.55, 1.5, 0.1)], [(1.08, 1.7, 0.05), (0.7, 2.1, 0.1)])) for q in (-1, 1)], 0.12, greens[0])
    P, r = f.P, f.r
    ringp = [leaf(P(math.sin(a) * 0.98, 0.55, math.cos(a) * 0.98 - 0.05), kit.norm((math.sin(a) * 0.8 + 0.5 * math.cos(a), 0.55, math.cos(a) * 0.8 - 0.5 * math.sin(a))), r * 0.7, r * 0.2, (math.sin(a), 0.3, math.cos(a))) for a in [i / 16 * 6.283 for i in range(16)]]
    f.fig.add(kit.join(ringp, 'wreath'), paint('#6a8a3a', 'fur', edge=0.6), 'head', detail=1.1)
    L = 0.78
    parts, top, _ = magic.shaft(L, 0.012, '#6a4e2c', 0.035, 7, f.grip_at(L))
    vine = paint('#5a7a2c', 'wood', edge=0.6)
    parts.append((tube([add(top, (math.cos(i * 0.9) * 0.019, -0.36 + 0.03 * i, math.sin(i * 0.9) * 0.019)) for i in range(12)], 0.0048, seg=5), vine, 0.5))
    c = add(top, (0, 0.045, 0))
    parts.append((tube([add(top, (0, -0.02, 0)), add(top, (0.04, 0.0, 0)), add(top, (0.055, 0.06, 0)), add(top, (0.02, 0.11, 0)), add(top, (-0.012, 0.1, 0))], [0.012, 0.0105, 0.009, 0.007, 0.001], seg=7), paint('#6a4e2c', 'wood'), 0.7))
    parts.append((kit.lathe([(0, -0.042), (0.008, -0.036), (0.024, -0.016), (0.0265, 0.008), (0.02, 0.014), (0, 0.014)], c=c, seg=16), paint('#4aff7a', 'glow', emit=1.9), 0.8))
    parts.append((kit.lathe([(0, 0.036), (0.004, 0.034), (0.006, 0.026), (0.026, 0.016), (0.0305, 0.004), (0.022, 0.003), (0, 0.006)], c=c, seg=16), paint('#5a3a1c', 'wood', edge=0.7), 0.6))
    f.staff(parts)
    f.done()


# ---------------------------------------------------------------- the bog's dead


@recipe('peatbound_dead')
def peatbound_dead():
    f = Folk('peatbound_dead', 0.84, 0.31, '#5a2c1a', 'leather', pose='reach', broad=0.98, hunch=0.08, crouch=0.025, legs=0.98, headY=0.72, neckY=0.665, flare='#b0f0a0', skin_kw=dict(wash=1.0, edge=0.5, rough=0.35, vary=0.14), motion=dict(cadence=1.2, heavy=0.3))
    J, sw = f.J, f.sw

    def dress(o, tree):
        for i in range(6):  # ribs under the hide, hollows between
            y = J['chest'][1] + 0.05 - 0.024 * i
            for q in (-1, 1):
                hits = [surface.cast(tree, (q * sw * x, y - 0.02 * x, 0.6), (0, 0, -1)) for x in (0.12, 0.35, 0.58, 0.78)]
                pts = [h[0] for h in hits if h]
                if len(pts) > 2:
                    f.fig.add(tube(pts, [0.004] + [0.0085] * (len(pts) - 2) + [0.004], seg=6), f.skin, 'torso', detail=0)
        peat = [kit.aim(ball((0, 0, 0), f.rnd.uniform(0.01, 0.024), sq=(1, 0.35, 1.3), sub=2), n, p) for p, n in surface.spread(o, 0.05, f.rnd, lambda p, n: f.rnd.random() < 0.6)]
        f.fig.add(kit.join(peat, 'peat'), paint('#241812', 'skin', rough=0.5), 'root', detail=0)
    f.body(arm=0.62, leg=0.66, belly=0.5, chest=0.9, muscle=0.5, neck=0.75, hands=('claw', 'claw'), feet='bare', dress=dress)
    f.loincloth('#4a4a2c', 'cloth', long=0.26, tatter=1.0, belt='#3a2c1c', w=1.02)
    rag, moss = paint('#5a5634', 'cloth', wash=1.0, edge=0.5, dirt=0.5), paint('#6a7f34', 'fur', edge=0.6)
    for a0, y0, y1, w in ((0.6, 0.03, -0.17, 0.05), (2.8, 0.03, -0.24, 0.06), (3.6, 0.02, -0.2, 0.05)):
        c = J['shoulderL'][1]
        f.fig.add(sheet(lambda u, v: (math.sin(a0 + (u - 0.5) * 0.55 + v * 0.5) * sw * (0.62 + 0.36 * math.sin(min(1, v * 2) * HALF)), c + y0 + (y1 - y0) * v - 0.03 * math.sin(u * 17) * v, J['chest'][2] + math.cos(a0 + (u - 0.5) * 0.55 + v * 0.5) * sw * (0.6 + 0.3 * math.sin(min(1, v * 2) * HALF)) + 0.012 * math.cos(a0)), 9, 14, 0.007), rag, 'torso', detail=0.8)
    f.fig.add(tube([(math.sin(a) * 0.05, J['neck'][1] - 0.006 - 0.012 * math.cos(a), J['neck'][2] + math.cos(a) * 0.048) for a in [i / 20 * 6.283 for i in range(21)]], 0.009, seg=7, samples=1), paint('#8a7448', 'leather'), 'torso', detail=0.6)  # the noose it was drowned with
    f.fig.add(tube([(0.02, J['neck'][1] - 0.02, J['neck'][2] + 0.05), (0.035, J['neck'][1] - 0.1, J['neck'][2] + 0.085), (0.03, J['neck'][1] - 0.2, J['neck'][2] + 0.075)], [0.009, 0.0085, 0.006], seg=7), paint('#8a7448', 'leather'), 'torso', detail=0.5)
    f.head(age=1.4, jaw=0.85, chin=1.0, nose=0.7, nose_w=1.0, brow=1.4, cheek=1.7, ears='round', mouth=1.1, eyes='#b8ffb0', eye_glow=1.6, eye_r=0.85, skull=(0.88, 1.0, 1.0))
    f.hair('#6a2f14', 'short', 1.5, n=11, cap=False)
    pads = [ball(add(J['shoulder' + s], (q * x, 0.028, z)), 0.02, sq=(1.2, 0.6, 1.1), sub=2) for s, q in (('L', 1), ('R', -1)) for x, z in ((0.0, 0.01), (0.02, -0.02), (-0.03, -0.015))]
    f.fig.add(kit.join(pads, 'moss'), moss, 'torso', detail=0.7)
    f.done()


@recipe('swollen_husk')
def swollen_husk():
    f = Folk('swollen_husk', 0.84, 0.34, '#93a088', pose='hang', lower='none', broad=1.0, lift=0.08, hunch=-0.02, headY=0.862, neckY=0.8, tall=1.0, flare='#c8ff5a', skin_kw=dict(wash=0.95, rough=0.3, vary=0.18), armR=(0.15, 0.55), foreR=(-0.2, 0.2), armL=(0.15, 0.6), foreL=(-0.15, 0.25), motion=dict(hover=0.03, attack='claw', cadence=1.2))
    J, k, fig = f.J, f.k, f.fig
    belly = add(J['waist'], (0, 0.0, 0.055))

    def dress(o, tree):
        lines = []
        for i in range(10):
            a, e = f.rnd.uniform(-1.5, 1.5), f.rnd.uniform(-0.9, 0.8)
            d = (math.sin(a) * math.cos(e), math.sin(e), math.cos(a) * math.cos(e))
            hit = surface.cast(tree, add(belly, mul(d, 0.6)), mul(d, -1))
            if not hit:
                continue
            line = [hit[0]]
            for j in range(5):
                line.append(surface.nearest(tree, add(line[-1], (f.rnd.uniform(-0.035, 0.035), f.rnd.uniform(-0.035, 0.035), 0)))[0])
            lines.append(line)
        fig.add(surface.veins(o, lines, 0.0055, 0.004), paint('#c8f04a', 'glow', emit=2.2), 'root', detail=0)
        blot = [kit.aim(ball((0, 0, 0), f.rnd.uniform(0.012, 0.034), sq=(1, 0.16, 1.2), sub=2), n, p) for p, n in surface.spread(o, 0.062, f.rnd)]
        fig.add(kit.join(blot[::2], 'bruise'), paint('#6a6f74', 'skin', rough=0.3), 'root', detail=0)
        fig.add(kit.join(blot[1::2], 'rot'), paint('#77824f', 'skin', rough=0.3), 'root', detail=0)
        pus = [ball(p, f.rnd.uniform(0.007, 0.014), sub=2) for p, n in surface.spread(o, 0.09, f.rnd, lambda p, n: kit.dist(p, belly) < 0.24)]
        fig.add(kit.join(pus, 'pus'), paint('#d8e86a', 'glow', emit=0.9), 'root', detail=0.4)
    t = f.body(arm=0.55, belly=0.9, muscle=0.35, neck=1.35, hands=('claw', 'claw'), hand=1.2, dress=dress)
    t.add(ball(belly, 0.205 * k, sq=(1.05, 0.98, 0.98)), 'torso')
    t.add(ball(add(belly, (0, -0.09 * k, 0.0)), 0.165 * k, sq=(1.05, 0.9, 0.95)), 'hips')
    for i, (a, b) in enumerate((((0.06, 0.32, 0.03), (0.09, 0.1, 0.0)), ((-0.06, 0.32, 0.03), (-0.1, 0.14, -0.03)), ((0.0, 0.33, -0.05), (0.02, 0.18, -0.07)))):  # what is left of its legs
        fig.bone('tail%d' % (i + 1), 'hips', a, b)
        t.add(tube([a, add(lerp(a, b, 0.5), (0, 0, 0.02)), b], [0.042, 0.026, 0.012], seg=9), 'tail%d' % (i + 1))
    f.loincloth('#5a5a40', 'cloth', long=0.2, tatter=1.0, belt=None, w=1.5, y=-0.1)
    f.head(age=1.3, jaw=0.9, chin=0.9, nose=0.6, brow=1.1, cheek=1.6, ears='round', mouth=0.2, eyes='#d8ff7a', eye_glow=1.2, eye_r=0.85)
    P, r = f.P, f.r  # its jaw hangs open
    fig.add(ball(P(0, -0.72, 0.62), r * 0.42, sq=(0.95, 1.35, 0.6)), paint('#2a0f10', 'skin', rough=0.25), 'head', detail=0.7)
    fig.add(tube([P(-0.5, -0.45, 0.5), P(-0.45, -1.15, 0.72), P(0, -1.42, 0.85), P(0.45, -1.15, 0.72), P(0.5, -0.45, 0.5)], [r * 0.14, r * 0.17, r * 0.2, r * 0.17, r * 0.14], seg=8), f.skin, 'head', detail=0.9)
    fig.add(kit.join([spike(P(x, -1.22 + 0.1 * abs(x) * 3, 0.88 - 0.2 * abs(x)), (0, 1, 0), r * 0.16, r * 0.06, 5) for x in (-0.3, -0.12, 0.1, 0.28)], 'teeth'), paint('#c8b880', 'bone'), 'head', detail=0.5)
    f.hair('#4a4a3a', 'locks', 0.7, n=7, cap=False)
    f.done()


# ---------------------------------------------------------------- goat legs and deer legs


def goatish(f, mat, long=0.034, spots=None):
    def dress(o, tree):
        short_coat(f.fig, o, mat, f.rnd, long * f.k, lambda p, n: (0, -1, 0), spots=spots, gap=long * f.k * 0.42, keep=lambda p, n: 0.07 < p[1] < f.J['waist'][1] - 0.015 and abs(p[0]) < f.sw * 1.25)
    return dress


@recipe('reedpipe_satyr')
def reedpipe_satyr():
    f = Folk('reedpipe_satyr', 0.86, 0.32, '#a8744a', pose='guard', broad=1.18, legs=1.0, flare='#ffd88a', motion=dict(attack='slam', cadence=1.9), armR=(-0.55, 0.35), foreR=(-1.7, -0.45), armL=(-0.2, 0.45), foreL=(-0.7, 0.1))
    fur = paint('#3f2a1c', 'fur', edge=0.65)
    f.hoof = paint('#1f1712', 'bone', edge=0.7)
    f.body(arm=1.05, leg=1.25, muscle=1.1, neck=1.15, hands=('fist', 'open'), feet='hoof', dress=goatish(f, fur, 0.05))
    J = f.J
    hip = [tube([(math.sin(a) * f.sw * 0.7, J['waist'][1] - 0.0, math.cos(a) * f.sw * 0.58), (math.sin(a) * f.sw * 0.84, J['waist'][1] - 0.05, math.cos(a) * f.sw * 0.72), (math.sin(a) * f.sw * 0.86, J['waist'][1] - 0.12, math.cos(a) * f.sw * 0.74)], [0.016, 0.018, 0.001], seg=6) for a in [i / 20 * 6.283 for i in range(20)]]
    f.fig.add(kit.join(hip, 'pelt'), fur, 'hips', detail=1.3)
    f.straps('#5a3620', cross=False, studs='bronze')
    f.bracers('#5a3620', 'leather')
    f.head(age=0.6, jaw=1.05, chin=1.1, nose=1.2, nose_w=1.3, brow=1.4, cheek=1.1, ears='point', ear=0.9, eyes='#ffcf5a', eye_glow=1.0)
    f.hair('#3a2418', 'wild', 0.55)
    f.beard('#3a2418', 0.75, width=0.7)
    f.horns('ram', '#6a5a42', 0.3, ridges=7)
    reed, cord = paint('#c8a45a', 'wood', edge=0.6), paint('#7a2a1c', 'leather')
    pipes = [(kit.join([limb((x * 0.0165, -0.055 - 0.011 * (x + 3), 0), (x * 0.0165, 0.045, 0), 0.0085, 0.0085, seg=10) for x in range(-3, 4)], 'pipes'), reed, 1.4), (kit.box((0, 0.012, 0), (0.122, 0.014, 0.022), bevel=0.004), cord, 0.5), (kit.box((0, -0.03, 0), (0.122, 0.01, 0.021), bevel=0.004), cord, 0.4)]
    f.hold('R', pipes, (0.2, 0, 0), at=(0.015, 0.05, 0.02))
    f.done()


@recipe('dapplehide_faun')
def dapplehide_faun():
    f = Folk('dapplehide_faun', 0.78, 0.3, '#b07848', pose='bow', broad=0.88, legs=1.1, flare='#c8f08a', motion=dict(cadence=2.2))
    fur, pale = paint('#8a4a26', 'fur', edge=0.6), paint('#ecd8b0', 'fur', edge=0.4)
    f.hoof = paint('#2a1d16', 'bone', edge=0.7)
    kk = 34 / f.k
    f.body(arm=0.75, leg=0.86, belly=0.7, muscle=0.6, hands=('fist', 'fist'), feet='hoof', dress=goatish(f, fur, 0.026, spots=(pale, lambda p: math.sin(p[0] * kk * 2) * math.sin(p[1] * kk * 1.6) * math.sin(p[2] * kk * 2 + 1) > 0.42)))
    J = f.J
    f.vest('#5f7434', 'fur', long=0.42, w=1.03)
    f.fig.add(kit.join([tube([(math.sin(a) * f.sw * 0.94, J['waist'][1] - 0.055, math.cos(a) * f.sw * 0.78), (math.sin(a + 0.12) * f.sw * 1.02, J['waist'][1] - 0.1, math.cos(a + 0.12) * f.sw * 0.86), (math.sin(a) * f.sw * 1.0, J['waist'][1] - 0.13 - 0.02 * math.sin(a * 7), math.cos(a) * f.sw * 0.86)], [0.012, 0.013, 0.001], seg=5) for a in [i / 26 * 6.283 for i in range(26)]], 'fringe'), paint('#6f8440', 'fur', edge=0.6), 'hips', detail=1.0)
    f.belt('#5a3a22', 'bronze')
    f.fig.add(ball((0, J['hip'][1] + 0.01, -f.sw * 0.95), 0.03, sq=(0.8, 1.2, 1)), pale, 'hips', detail=0.6)
    f.quiver('#6a4526', n=5, fletch='#d8c8a0')
    f.head(age=0.2, jaw=0.88, chin=0.95, nose=0.9, nose_w=1.0, brow=0.9, cheek=1.0, ears='point', ear=1.15, eyes='#3a2210', mouth=0.8)
    P, r = f.P, f.r
    curls = [ball(P(math.sin(a) * math.cos(e) * 0.98, math.sin(e) * 0.95 + 0.12, math.cos(a) * math.cos(e) * 0.98 - 0.12), r * 0.25, sub=2) for e, n in ((0.45, 13), (0.85, 9), (1.25, 5), (0.05, 8)) for a in ([i / n * 6.283 for i in range(n)] if e > 0.1 else [math.pi + (i / 7 - 0.5) * 2.6 for i in range(8)])]
    f._hair(kit.fuse(curls, voxel=0.0036, relax=1), '#6a3418')
    antlers(f, paint('#c8a878', 'bone', edge=0.6), [(q, ([(0.42, 0.9, 0.1), (0.62, 1.4, 0.05), (0.72, 1.85, 0.12)], [(0.6, 1.35, 0.05), (0.98, 1.6, 0.15)])) for q in (-1, 1)], 0.14)
    f.hold('L', ranged.bow(0.44, 0.09, recurve=0.4, wood='#8a6234', wrap='#5f7434')[0], (0, -HALF, 0), at=(0, 0, -0.09))
    f.done()


# ---------------------------------------------------------------- giants


@recipe('rimebeard_giant')
def rimebeard_giant():
    f = Folk('rimebeard_giant', 1.12, 0.44, '#a8c8dc', pose='guard', broad=1.55, legs=0.92, hunch=0.02, stance=0.045, headY=1.045, neckY=0.945, tall=1.24, upper=0.2, fore=0.2, flare='#b8ecff', cape=(0.93, -0.13), motion=dict(attack='overhead', heavy=0.6))
    f.body(arm=1.45, leg=1.3, muscle=1.15, neck=1.5, hands=('fist', 'fist'), feet='none', legs=False)
    f.trousers('#4a4f58', 'fur')
    f.boots('#3a2c24', high=0.8, fold='#d8dce0')
    f.belt('#3a2a20', 'iron', h=1.7)
    f.loincloth('#6a5a4a', 'fur', long=0.22, tatter=0.5, belt=None)
    f.cape('#c8d0d6', long=0.85, w=1.1, kind='fur', fur='#eef2f4', clasp='iron')
    f.straps('#3a2a20', cross=False, studs='iron')
    f.bracers('iron')
    f.head(r=0.096, age=0.8, jaw=1.35, chin=1.1, nose=1.2, nose_w=1.5, brow=1.9, cheek=1.15, ears='round', eyes='#b8f4ff', eye_glow=1.8, brows='#eef4f8')
    f.beard('#e8f0f4', 1.35, braids=3)
    f.hair('#e8f0f4', 'long', 1.0)
    ice = paint('#d8f4ff', 'gem', rough=0.08, emit=0.15)
    P, r = f.P, f.r
    f.fig.add(kit.join([spike(P(x, -1.1 - 0.4 * (1 - abs(x)), 0.98 - 0.3 * abs(x)), (0, -1, 0.05), r * 0.5, r * 0.07, 6) for x in (-0.7, -0.35, 0.35, 0.7)], 'icicles'), ice, 'head', detail=0.7)
    iron = paint('#6a7680', 'metal', rough=0.42, edge=0.9)
    parts = weapons.axe(0.78, blades=2, reach=0.165, height=0.27, metal=iron, edge=ice, wood='#4a3a30', wrap='#2a2422')
    top = 0.78 * 0.65
    parts.append((kit.join([spike((q * (0.07 + 0.045 * i), top - 0.12 - 0.02 * i, 0), (q * 0.15, -1, 0), 0.06 + 0.02 * (i % 2), 0.01, 5) for q in (-1, 1) for i in range(3)], 'icicles'), ice, 0.6))
    f.hold('R', parts, (0.35, -HALF, 0), scale=1.08)
    f.done()


@recipe('forgebeard_giant')
def forgebeard_giant():
    f = Folk('forgebeard_giant', 1.14, 0.45, '#37312f', pose='guard', broad=1.65, legs=0.92, hunch=0.02, stance=0.045, headY=1.06, neckY=0.96, tall=1.26, tris=8300, upper=0.2, fore=0.2, flare='#ff8a2a', motion=dict(attack='great', heavy=0.7))
    f.body(arm=1.5, leg=1.35, muscle=1.2, neck=1.6, hands=('fist', 'fist'), feet='none')
    f.plate(paint('#4a3a2c', 'metal', rough=0.42, edge=0.85, vary=0.1), paint('bronze', 'metal', rough=0.36), w=1.06, shoulders=0.115, spikes=2)
    hot = paint('#ff7a1e', 'glow', emit=2.8)
    J, rnd = f.J, f.rnd
    cracks = {}
    for bone, c, R, n in [('torso', J['chest'], f.sw * 1.04, 10)] + [x for s in 'LR' for x in (('arm' + s, add(J['shoulder' + s], (0, 0.01, 0)), 0.128, 4), ('shin' + s, lerp(J['knee' + s], J['ankle' + s], 0.45), 0.092, 3))]:
        for i in range(n):  # molten seams over the plates
            a, y = rnd.uniform(-1.3, 1.3) + (math.pi if bone == 'torso' and i % 3 == 0 else 0), rnd.uniform(-0.05, 0.06)
            pts = []
            for j in range(5):
                a += rnd.uniform(-0.22, 0.22)
                y += rnd.uniform(0.008, 0.026) * (1 if i % 2 else -1)
                pts.append((c[0] + math.sin(a) * R, c[1] + y, c[2] + math.cos(a) * R * (0.86 if bone == 'torso' else 1)))
            cracks.setdefault(bone, []).append(pts)
    for bone, lines in cracks.items():
        f.fig.add(kit.join([tube(p, [0.001, 0.006, 0.0065, 0.005, 0.001], seg=5, samples=2) for p in lines], 'cracks'), hot, bone, detail=0.6)
    f.loincloth('#3a1f16', 'leather', long=0.24, tatter=0.4, belt='#1c1412')
    f.belt('#2a1c16', 'bronze', h=1.6, gem='#ff8a2a')
    f.head(r=0.098, age=0.8, jaw=1.4, chin=1.1, nose=1.1, nose_w=1.6, brow=2.0, cheek=1.2, ears='round', eyes='#ffb02a', eye_glow=3.0, brows='#ff8a3a')
    fire = paint('#f0641e', 'fur', grain=0.6, edge=0.8, emit=0.35)
    f.beard(fire, 1.45, width=1.05)
    f.hair(fire, 'mohawk', 0.85)
    blade_m = paint('#5a4038', 'metal', rough=0.4, edge=0.8)
    parts = weapons.sword(0.72, 0.088, thick=0.02, section='ridge', guard='bar', guard_w=0.2, pommel='ball', grip=0.16, metal=blade_m, fit=paint('bronze', 'metal', rough=0.36))
    parts += [(tube([(0.012 * (-1) ** i, 0.1 + 0.062 * i, z * 0.0125) for i in range(10)], [0.004] + [0.0085] * 8 + [0.002], seg=5), hot, 0.6) for z in (-1, 1)]
    parts += [(tube([(q * 0.041, 0.12 + 0.05 * i, 0.0) for i in range(11)], [0.003] + [0.0065] * 9 + [0.001], seg=5), hot, 0.5) for q in (-1, 1)]
    f.hold('R', parts, (0.45, 0, 0))
    f.done()
