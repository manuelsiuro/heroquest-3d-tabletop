"""The captive of a Deep Vaults rescue: an old, thin prisoner, stooped and barefoot but for rag wrappings,
in a torn sackcloth tunic and ragged breeches tied with a rope, long straggly white hair and a thin beard,
iron shackles on both wrists with the broken ends of their chains hanging from them.
Built from the companion's script (same bones and clips); nothing in the hands."""

import math

from mathutils import Matrix

from lib import anim, kit
from lib.anatomy import biped, boot, head, mannequin, open_hand, plinth, robe_weights
from lib.figure import Figure
from lib.kit import add, ball, limb, lerp, mul, ring, sheet, smoothstep, tube
from lib.mats import paint


def interp(pts, x):
    """Piecewise-linear y(x) through pts = [(x, y), ...] sorted by x."""
    if x <= pts[0][0]:
        return pts[0][1]
    for (x0, y0), (x1, y1) in zip(pts, pts[1:]):
        if x <= x1:
            return y0 + (y1 - y0) * (x - x0) / (x1 - x0)
    return pts[-1][1]


def band(a, b, t, r, w=0.006):
    """A short flat-ended collar round the line a-b at t (0..1)."""
    d = kit.norm(kit.sub(b, a))
    p = kit.lerp(a, b, t)
    return tube([add(p, mul(d, -w)), add(p, mul(d, w))], r, seg=14, samples=1)


def rag(phi, seed, depth):
    """How far a torn hem hangs below its line at angle phi: ragged tongues, never above it."""
    v = math.sin(phi * 5 + seed) * 0.45 + math.sin(phi * 11 + seed * 2.3) * 0.35 + math.sin(phi * 23 + seed * 0.7) * 0.2
    return depth * max(0.0, v + 0.25) / 1.25


def cross(a, b):
    return (a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0])


def sleeve(a, b, r0, r1, seed, depth=0.016):
    """A torn sleeve round the line a-b, open at both ends, its end at b ragged."""
    d = kit.norm(kit.sub(b, a))
    u = kit.norm(cross(d, (0, 0, 1)) if abs(d[2]) < 0.9 else cross(d, (1, 0, 0)))
    w = cross(d, u)
    L = kit.dist(a, b)

    def fn(s, v):
        phi = s * 2 * math.pi
        t = v * (L + rag(phi, seed, depth)) / L
        r = r0 + (r1 - r0) * v
        p = add(a, mul(d, t * L))
        return add(p, add(mul(u, math.cos(phi) * r), mul(w, math.sin(phi) * r)))

    return sheet(fn, nu=18, nv=4, thick=0.004)


def link(c, R, r, across, sq=1.35, gap=0.0):
    """A chain link along +y at c, in the plane of y and `across` (x or z); `gap` > 0 leaves it split open at its +y end."""
    if gap <= 0:
        return ring(c, R, r, sq=sq, rot=(math.pi / 2, 0, 0 if across == 'x' else math.pi / 2), seg=10, rseg=5)
    n = 12
    pts = []
    for i in range(n + 1):
        a = gap * 0.5 + (2 * math.pi - gap) * i / n
        h = math.sin(a) * R
        pts.append(add(c, (h if across == 'x' else 0, math.cos(a) * R * sq, h if across == 'z' else 0)))
    return tube(pts, r, seg=6, samples=2)


def turn(e):
    """A pose's figure-space Euler (x, y, z) as a matrix, in the order the rig applies it (x, then y, then z)."""
    return Matrix.Rotation(e[0], 3, 'X') @ Matrix.Rotation(e[1], 3, 'Y') @ Matrix.Rotation(e[2], 3, 'Z')


def euler(M):
    """The Euler angles of turn(): M = X Y Z is the transpose of Blender's 'XYZ' order with the angles negated."""
    e = M.transposed().to_euler('XYZ')
    return (-e.x, -e.y, -e.z)


def plumb(clip, n):
    """The clip sampled at its n + 1 frames, each with the chain bones turned back against the arm and
    forearm: the broken chains keep hanging down (from the torso) however the arms move."""
    keys = []
    for i in range(n + 1):
        pose = anim.sample(clip, i / n)
        for side in ('L', 'R'):
            M = turn(pose.get('arm' + side, (0, 0, 0))) @ turn(pose.get('fore' + side, (0, 0, 0)))
            pose['chain' + side] = euler(M.transposed())
        keys.append((i / n, pose))
    return keys


def build():
    k = 0.7 / 0.8

    def P(x, y, z):
        return (x * k, y * k, z * k)

    # his own clips: a feeble two-handed shove, a cowering flinch, both arms up when freed
    shove_back = {'armR': (-0.2, 0, -0.1), 'foreR': (-1.4, 0, 0), 'armL': (-0.2, 0, 0.1), 'foreL': (-1.4, 0, 0), 'torso': (-0.1, 0, 0), '$pos': P(0, 0, -0.02)}
    shove = {'armR': (-1.35, 0, 0.1), 'foreR': (-0.1, 0, 0), 'armL': (-1.35, 0, -0.1), 'foreL': (-0.1, 0, 0), 'torso': (0.18, 0, 0), 'head': (0.05, 0, 0), '$rot': (0.08, 0, 0), '$pos': P(0, -0.005, 0.06), 'legL': (-0.3, 0, 0), 'shinL': (0.3, 0, 0)}
    cower = {
        'armR': (-2.0, 0, -0.15),
        'foreR': (-1.5, 0, 0),
        'armL': (-2.0, 0, 0.15),
        'foreL': (-1.5, 0, 0),
        'torso': (0.3, 0.15, 0),
        'head': (0.4, 0.1, 0),
        'legL': (-0.45, 0, 0),
        'shinL': (0.8, 0, 0),
        'legR': (-0.4, 0, 0),
        'shinR': (0.75, 0, 0),
        '$rot': (-0.04, 0, 0),
        '$pos': P(0, -0.035, -0.04),
    }
    up = {'armR': (-2.7, 0, -0.45), 'foreR': (-0.35, 0, 0), 'armL': (-2.7, 0, 0.45), 'foreL': (-0.35, 0, 0), 'torso': (-0.12, 0, 0), 'head': (-0.3, 0, 0)}
    clips = {
        'attack': [(0, {}), (0.4, shove_back, 'out'), (0.6, shove, 'in'), (0.75, shove), (1, {})],
        'hit': [(0, {}), (0.25, cower, 'out'), (0.7, cower), (1, {})],
        'cheer': [(0, {}), (0.22, {**up, '$pos': P(0, 0.04, 0)}, 'out'), (0.42, {**up, '$pos': P(0, 0, 0)}, 'in'), (0.6, {**up, '$pos': P(0, 0.03, 0)}, 'out'), (0.78, {**up, '$pos': P(0, 0, 0)}, 'in'), (1, {})],
    }
    # a slow shuffle: short steps, arms held in front, bent forward
    motion = dict(attack='thrust', cast='hands', shoot='throw', cadence=1.5, stride=0.22, heavy=0.4, armSwing=0.05, lean=0.1, flare='#c8d4ff')
    fig = Figure('captive', height=0.7, base_r=0.36, tris=9500, motion=motion)
    # every one-shot clip (his own and the kit's) with the chains kept hanging, key for key with the frames
    m = {**anim.MOTION, **motion}
    every = {**anim.biped_clips(m, fig.height), **clips}
    fig.motion['clips'] = {}
    for name, dur in anim.DUR.items():
        d = dur * (1 + m['heavy'] * 0.25 if name == 'attack' else 1)
        fig.motion['clips'][name] = plumb(every[name], max(2, round(d * anim.FPS)))
    J = biped(fig, dict(hipY=0.35, hipW=0.045, kneeY=0.195, ankleY=0.04, waistY=0.415, shoulderY=0.535, shoulderW=0.092, neckY=0.56, headY=0.613, upper=0.125, fore=0.115, armR=(-0.22, 0.12), foreR=(-1.1, -0.45), armL=(-0.26, 0.12), foreL=(-1.05, -0.5), hunch=0.075, crouch=0.03))
    fig.socket('itemL', J['handL'])
    flesh = paint('#d2b29c', 'skin', wash=0.55, edge=0.25, grain=0.2, dirt=0.35)
    tunic = paint('#6c6250', 'cloth', edge=0.45, dirt=0.4)
    breeches = paint('#4b443a', 'cloth', dirt=0.5)
    wraps = paint('#8a7f6a', 'cloth', grain=0.9, dirt=0.6)
    rope = paint('#7a6440', 'cloth', grain=1.0)
    iron = paint('blackiron', 'metal', rough=0.6)
    white = paint('#dcdad2', 'fur', grain=0.7, wash=0.55)
    plinth(fig, 'companion')

    # the spine bends forward: how far forward the body's middle is at each height
    spine = [(J['hip'][1], 0.0), (J['waist'][1], J['waist'][2]), (J['chest'][1], J['chest'][2]), (J['neck'][1], J['neck'][2])]

    # ---- a thin body: the trunk under the tunic, bare forearms and hands, bare shins
    body = fig.skin('body', tunic)
    mannequin(body, J, dict(chest=0.84, belly=0.78, hips=0.8, muscle=0.05, neck=0.024, depth=0.78, parts=('torso',)))
    arms = fig.skin('arms', flesh, voxel=0.003, detail=1.5)
    mannequin(arms, J, dict(arm=0.024, muscle=0.05, parts=('arms',)))
    for side in ('L', 'R'):
        open_hand(arms, J, side, 0.02)
        el = J['elbow' + side]
        arms.add(ball(add(el, (0, 0, -0.004)), 0.015, name='elbow'), 'arm' + side)
    arms.add(limb(add(J['neck'], (0, -0.012, 0)), add(J['neck'], (0, 0.035, 0.004)), 0.024, 0.022, name='throat'), 'head')
    legs = fig.skin('legs', breeches, voxel=0.004)
    shins = fig.skin('shins', flesh, voxel=0.0035)
    for side in ('L', 'R'):
        hp, kn, an = J['hip' + side], J['knee' + side], J['ankle' + side]
        legs.add(limb(add(hp, (0, 0.01, 0)), kn, 0.037, 0.03, name='thigh'), 'leg' + side)
        legs.add(limb(kn, lerp(kn, an, 0.3), 0.031, 0.029, name='knee'), 'shin' + side)
        shins.add(limb(kn, an, 0.024, 0.016, bulge=0.004, at=0.3, hint=(0, 0, -1), name='calf'), 'shin' + side)
        shins.add(ball(add(kn, (0, 0, 0.01)), 0.02, name='kneecap'), 'leg' + side)
    legs.then(lambda o: kit.noise_displace(o, 0.003, 0.012, seed=7))

    # ---- feet wrapped in rags, bound round the ankle and the instep
    for side in ('L', 'R'):
        an = J['ankle' + side]
        fig.add(boot(J, side, length=0.054, w=0.028, h=0.024, cuff=0.02), wraps, 'shin' + side, name='footwrap')
        for i, (y, tilt) in enumerate(((0.045, 0.25), (0.03, -0.3), (0.016, 0.5))):
            fig.add(ring(add(an, (0, y - an[1], 0.012 * i)), 0.026 - 0.002 * i, 0.0045, flat=1.3, rot=(tilt, 0, 0.1), seg=16, rseg=5, name='binding'), paint('#6a604e', 'cloth', grain=0.9), 'shin' + side)

    # ---- the tunic: sackcloth from the neck to above the knee, its hem in tatters
    prof = [(0.22, 0.118), (0.3, 0.112), (0.4, 0.092), (0.47, 0.096), (0.53, 0.094), (0.565, 0.058)]
    top, bottom = 0.565, 0.27

    def tunic_fn(u, v):
        phi = u * 2 * math.pi
        lo = bottom - rag(phi, 1.3, 0.055)
        y = top - v * (top - lo)
        r = interp(prof, y)
        t = smoothstep(0.42, 0.22, y)
        r *= 1 + math.sin(phi * 6) * 0.05 * t
        return (math.sin(phi) * r, y, math.cos(phi) * r * 0.86 + interp(spine, y))

    tun = sheet(tunic_fn, nu=56, nv=26, thick=0.007)
    kit.noise_displace(tun, 0.003, 0.02, seed=5)
    fig.add(tun, tunic, weights=robe_weights(J, 0.4), detail=1.2, name='tunic')

    # torn sleeves over the shoulders, ending above the elbow
    for i, side in enumerate(('L', 'R')):
        sh, el = J['shoulder' + side], J['elbow' + side]
        fig.add(sleeve(lerp(sh, el, 0.08), lerp(sh, el, 0.62), 0.033, 0.031, seed=2.1 + i), tunic, 'arm' + side, name='sleeve')

    # a rope tied round the waist, one end hanging
    wy = 0.395
    fig.add(ring((0, wy, interp(spine, wy)), 0.093, 0.0055, sq=0.86, flat=1.0, seg=30, rseg=6, name='rope'), rope, 'hips')
    kz = interp(spine, wy) + 0.093 * 0.86
    fig.add(tube([(0.03, wy, kz), (0.036, wy - 0.03, kz + 0.008), (0.03, wy - 0.07, kz + 0.006)], [0.0055, 0.005, 0.004], seg=6, name='ropeend'), rope, 'hips')
    fig.add(ball((0.03, wy, kz), 0.009, name='knot'), rope, 'hips')

    # ---- head: old and gaunt, bald on top, long straggly white hair, a thin beard
    hs, c, r = head(fig, J, flesh, dict(r=0.064, age=0.7, jaw=0.9, chin=0.85, nose=1.6, nose_w=0.95, brow=1.0, cheek=1.1, mouth=0.5, brows='#e0ded6', eyes='#2a2a30', eye_r=0.7))

    def Q(x, y, z):
        return (c[0] + x * r, c[1] + y * r, c[2] + z * r)

    hair = fig.skin('hair', white, voxel=0.0032, relax=2, detail=1.2, weight_passes=0)
    hair.add(tube([Q(-0.92, 0.05, 0.15), Q(-0.88, -0.05, -0.5), Q(0, -0.1, -1.0), Q(0.88, -0.05, -0.5), Q(0.92, 0.05, 0.15)], [r * 0.18, r * 0.26, r * 0.28, r * 0.26, r * 0.18], seg=10, name='fringe'), 'head')
    strands = []
    # the locks fall over the stooped back (longest behind), the side ones onto the shoulders
    for i, a in enumerate([-1.8 + 0.3 * j for j in range(13)]):
        x, z = math.sin(a), -math.cos(a)
        back = max(0.0, -z)
        drop = (0.95 + 0.9 * back) * (1 + ((i * 37) % 10) * 0.03)
        wave = ((i % 3) - 1) * 0.005
        p0 = Q(x * 0.97, 0.0, z * 0.97 - 0.05)
        mid = add(p0, (x * r * 0.14 + wave, -r * drop * 0.5, -r * (0.15 + 0.55 * back)))
        end = add(p0, (x * r * 0.25 - wave, -r * drop, -r * (0.3 + 1.1 * back)))
        pts = [Q(x * 0.9, 0.3, z * 0.9 - 0.05), p0, mid, end]
        hair.add(tube(pts, [r * 0.12, r * 0.13, r * 0.1, r * 0.045], seg=8, sq=0.65, samples=4, name='strand'), 'head')
    hair.then(lambda o: kit.noise_displace(o, 0.0025, 0.008, seed=8))
    for i, x in enumerate((-0.32, -0.16, 0.0, 0.16, 0.32)):
        drop = 0.85 + (2 - abs(i - 2)) * 0.22
        pts = [Q(x, -0.55, 0.78 - abs(x) * 0.3), Q(x * 1.05, -0.85, 0.82 - abs(x) * 0.3), Q(x * 0.8, -0.85 - drop * 0.5, 0.72), Q(x * 0.5, -0.85 - drop, 0.62)]
        strands.append(tube(pts, [r * 0.12, r * 0.12, r * 0.08, r * 0.015], seg=6, sq=0.6, samples=4, name='beard'))
    for kk in (-1, 1):
        strands.append(tube([Q(kk * 0.04, -0.36, 1.0), Q(kk * 0.26, -0.42, 0.92), Q(kk * 0.4, -0.66, 0.78)], [r * 0.07, r * 0.09, r * 0.02], seg=6, name='moustache'))
    fig.add(kit.join(strands, 'locks'), white, 'head', detail=1.3)

    # ---- the irons: a heavy cuff on each wrist, the chain snapped a few links down
    for side, n in (('L', 3), ('R', 2)):
        el, ha = J['elbow' + side], J['hand' + side]
        bone = 'fore' + side
        fig.add(band(el, ha, 0.8, 0.026, 0.011), iron, bone, name='shackle')
        fig.add(band(el, ha, 0.8, 0.0275, 0.003), paint('#5a5650', 'metal', rough=0.6), bone)
        # the broken chain hangs from a bone of its own at the cuff, which the clips keep plumb
        w0 = lerp(el, ha, 0.8)
        fig.bone('chain' + side, bone, w0, add(w0, (0, -0.05, 0)))
        parts = [link((0, 0.006 + i * 0.017, 0), 0.0085, 0.0027, 'x' if i % 2 else 'z', gap=1.4 if i == n else 0.0) for i in range(n + 1)]
        chain = kit.aim(kit.join(parts, 'chain'), (0, -1, 0), at=add(w0, (0, -0.03, 0)))
        fig.add(kit.join([chain, ball(add(w0, (0, -0.024, 0)), 0.007, sq=(1.3, 1, 1.3), name='lug')], 'chain'), iron, 'chain' + side, detail=1.4)
    fig.finish()
