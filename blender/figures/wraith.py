"""Murk Wraith: a tall, tattered shroud that drifts a hand's breadth above the ground. No legs, only
ragged strips and smoky tendrils trailing to the base; a deep hood over a bone face with two cold
eyes; long bony arms with hooked fingers reaching out of torn sleeves; a pale blue light caged
behind the ribs of its chest, and a broken chain round its waist."""

import math

from mathutils import Vector

from lib import kit
from lib.anatomy import biped, mannequin, open_hand, plinth, robe_weights
from lib.figure import Figure
from lib.kit import add, ball, dist, lathe, lerp, limb, mul, norm, ring, smoothstep, sub, tube
from lib.mats import paint


def aim(o, d, at):
    """Turns a shape built along +y at the origin so that +y points along d, then moves it to `at`."""
    q = Vector((0, 1, 0)).rotation_difference(Vector(norm(d)))
    A = Vector(at)
    return kit.deform(o, lambda p: tuple(q @ Vector(p) + A))


def torn_sleeve(el, ha, seed):
    """A wide sleeve torn into strips at the wrist, hanging lower underneath."""
    d = norm(sub(ha, el))
    L = dist(el, ha) * 0.8
    o = lathe([(0.026, -0.03), (0.04, 0.0), (0.046, L * 0.4), (0.06, L * 0.8), (0.07, L)], seg=24)
    kit.subdiv(o, 1)

    def rip(p):
        t = smoothstep(0.0, L, p[1])
        phi = math.atan2(p[2], p[0])
        under = max(0.0, math.cos(phi))
        tear = (0.5 + 0.5 * math.sin(phi * 7 + seed)) * 0.04 * t * t
        return (p[0] + under * 0.03 * t * t, p[1] + under * 0.03 * t * t + tear, p[2])

    kit.deform(o, rip)
    kit.solidify(o, 0.005)
    return aim(o, d, lerp(el, ha, 0.05))


def build():
    fig = Figure('wraith', height=0.86, base_r=0.36, tris=9500, motion=dict(attack='claw', cast='hands', shoot='throw', cadence=1.0, stride=0.15, heavy=0, twitch=0.3, armSwing=0.12, lean=0.1, flare='#8fe3ff'))
    J = biped(fig, dict(hipY=0.5, hipW=0.05, kneeY=0.33, ankleY=0.16, waistY=0.56, shoulderY=0.72, shoulderW=0.1, neckY=0.745, headY=0.8, upper=0.15, fore=0.15, armR=(-0.95, 0.35), foreR=(-0.55, 0.1), armL=(-0.75, 0.42), foreL=(-0.45, 0.2), hunch=0.07))
    fig.socket('itemL', J['handL'])
    shroud = paint('#3b4246', 'cloth', wash=0.9, edge=0.55, dirt=0.2)
    shroud2 = paint('#2a2f33', 'cloth', wash=0.9, edge=0.5)
    void = paint('#08090a', 'paint', wash=0.0, edge=0.0)
    bone = paint('#cbc4b0', 'bone')
    cold = paint('#8fe3ff', 'glow')
    pale = paint('#d6f6ff', 'glow')
    iron = paint('#4a4b52', 'metal', rough=0.6, grain=1.0, wash_color='#3a2418', wash=0.8)
    plinth(fig, 'monster')

    # ---- the upper body: a shroud over a narrow trunk
    top = fig.skin('shroud', shroud, voxel=0.0045)
    mannequin(top, J, dict(arm=0.026, muscle=0.1, chest=0.9, belly=0.8, hips=0.8, neck=0.026, depth=0.8, parts=('torso',)))
    # long bony arms and hooked hands
    arms = fig.skin('arms', bone, voxel=0.003, detail=1.3)
    for side in ('L', 'R'):
        sh, el, ha = J['shoulder' + side], J['elbow' + side], J['hand' + side]
        arms.add(limb(sh, el, 0.016, 0.013, name='humerus'), 'arm' + side)
        arms.add(ball(el, 0.016, name='elbow'), 'fore' + side)
        arms.add(limb(el, ha, 0.013, 0.011, name='forearm'), 'fore' + side)
        open_hand(arms, J, side, 0.032)
        fig.add(torn_sleeve(sh, el, 1.3 if side == 'L' else 2.1), shroud, 'arm' + side, detail=1.1)

    # ---- the skirt: from the waist to ragged strips well above the base
    skirt = lathe([(0.07, 0.6), (0.08, 0.55), (0.1, 0.46), (0.125, 0.34), (0.15, 0.24), (0.165, 0.17)], seg=56, sq=0.88)
    kit.subdiv(skirt, 1)

    def tatter(p):
        t = smoothstep(0.52, 0.17, p[1])
        phi = math.atan2(p[0], p[2])
        k = 1 + (math.sin(phi * 8 + 0.4) * 0.07 + math.sin(phi * 15 + 1.3) * 0.03) * t
        hem = smoothstep(0.3, 0.17, p[1])
        # long strips torn upwards, the back trailing behind as it drifts
        y = p[1] + (0.5 + 0.5 * math.sin(phi * 9 + 0.7)) ** 3 * 0.12 * hem - (0.5 + 0.5 * math.sin(phi * 4 + 2.0)) * 0.05 * hem
        back = smoothstep(0.02, -0.12, p[2]) * t
        return (p[0] * k, y, p[2] * k - 0.06 * back)

    kit.deform(skirt, tatter)
    kit.solidify(skirt, 0.007)
    fig.add(skirt, shroud, weights=robe_weights(J, 0.25), detail=1.3)
    # a darker under-layer, shorter, so the inside of the skirt is not empty
    under = lathe([(0.06, 0.58), (0.085, 0.45), (0.11, 0.33), (0.13, 0.25)], seg=40, sq=0.88)
    kit.subdiv(under, 1)
    kit.deform(under, lambda p: (p[0], p[1] + (0.5 + 0.5 * math.sin(math.atan2(p[0], p[2]) * 11)) * 0.03 * smoothstep(0.32, 0.25, p[1]), p[2]))
    kit.solidify(under, 0.006)
    fig.add(under, shroud2, weights=robe_weights(J, 0.2))

    # smoke trailing from the hem to the base: thin tendrils that thin to nothing
    wisps = []
    for i, (a, reach) in enumerate(((0.3, 0.0), (2.4, 0.02), (4.1, 0.0), (5.3, 0.035))):
        r0 = (math.sin(a) * 0.12, 0.2, math.cos(a) * 0.105)
        r1 = (math.sin(a + 0.3) * 0.15, 0.1, math.cos(a + 0.3) * 0.13 - 0.02)
        r2 = (math.sin(a + 0.6) * 0.17, reach + 0.012, math.cos(a + 0.6) * 0.15 - 0.05)
        wisps.append(tube([r0, r1, r2], [0.018, 0.012, 0.002], seg=8, name='wisp'))
    fig.add(kit.join(wisps, 'wisps'), shroud2, 'hips', detail=0.8)

    # ---- a broken chain slung round the waist
    links = []
    for i in range(9):
        phi = -1.9 + i * 0.42
        p = (math.sin(phi) * 0.1, 0.55 - 0.03 * math.sin(i * 0.9), math.cos(phi) * 0.088 + 0.004)
        links.append(ring(p, 0.016, 0.005, rot=(0, phi + (math.pi / 2 if i % 2 else 0), math.pi / 2 * (i % 2)), seg=10, rseg=5, name='link'))
    for i in range(3):  # its torn end hangs down the hip
        links.append(ring((0.1 + 0.004 * i, 0.52 - i * 0.03, 0.02), 0.016, 0.005, rot=(0, i * math.pi / 2, math.pi / 2), seg=10, rseg=5, name='link'))
    fig.add(kit.join(links, 'chain'), iron, 'hips', detail=1.1)

    # ---- the light caged in its chest: a cold orb behind four bone ribs
    cz = J['chest'][2]
    core = (0, 0.645, cz + 0.06)
    fig.add(ball(core, 0.034, sq=(1, 1.15, 0.8), sub=3, name='heart'), cold, 'torso', detail=1.3)
    ribs = []
    for i, y in enumerate((0.69, 0.665, 0.64, 0.615)):
        w = 0.06 - abs(i - 1.5) * 0.006
        ribs.append(tube([(-w, y - 0.012, cz + 0.035), (-w * 0.5, y, cz + 0.085), (0, y + 0.004, cz + 0.098), (w * 0.5, y, cz + 0.085), (w, y - 0.012, cz + 0.035)], 0.0055, seg=7, name='rib'))
    ribs.append(limb((0, 0.71, cz + 0.085), (0, 0.6, cz + 0.085), 0.008, 0.006, name='sternum'))
    fig.add(kit.join(ribs, 'ribs'), bone, 'torso', detail=1.3)

    # ---- the hood, the dark inside it, the face of bone and its eyes
    c = add(J['head'], (0, 0.0, 0.02))
    hood = ball(add(c, (0, 0.012, -0.01)), 0.082, sq=(1.0, 1.08, 1.12), name='hood')
    kit.cut(hood, ball(add(c, (0, -0.01, 0.075)), 0.07, sq=(0.85, 1.05, 1.0)))
    kit.cut(hood, kit.box(add(c, (0, -0.12, 0)), (0.3, 0.1, 0.3)))

    def peak(p):
        back = max(0.0, c[2] - 0.02 - p[2]) / 0.08
        up = smoothstep(c[1] - 0.02, c[1] + 0.07, p[1])
        k = back * back * up
        # a drooping point behind, and a brim pulled forward over the face
        brim = smoothstep(c[2] + 0.02, c[2] + 0.08, p[2]) * smoothstep(c[1], c[1] + 0.07, p[1])
        return (p[0] * (1 - 0.5 * k), p[1] + 0.02 * k - 0.07 * k * k - 0.012 * brim, p[2] - 0.09 * k + 0.018 * brim)

    kit.deform(hood, peak)
    kit.solidify(hood, 0.007, 1)
    kit.subdiv(hood, 1)
    kit.noise_displace(hood, 0.003, 0.03, seed=9)
    fig.add(hood, shroud, 'head', detail=1.4)
    # the mantle the hood falls into
    mantle = lathe([(0.03, 0.79), (0.08, 0.76), (0.13, 0.71), (0.145, 0.67)], seg=32, sq=0.92)
    kit.subdiv(mantle, 1)
    kit.deform(mantle, lambda p: (p[0], p[1] + math.sin(math.atan2(p[0], p[2]) * 6) * 0.014 * smoothstep(0.7, 0.67, p[1]), p[2] + 0.02))
    kit.solidify(mantle, 0.006)
    fig.add(mantle, shroud, 'torso')
    fig.add(ball(add(c, (0, -0.005, 0.0)), 0.062, sq=(0.95, 1.05, 0.95), name='void'), void, 'head', detail=0.6)
    face = kit.fuse(
        [
            ball(add(c, (0, 0.0, 0.035)), 0.04, sq=(0.9, 1.0, 0.8), name='skull'),
            ball(add(c, (0, -0.035, 0.05)), 0.024, sq=(1.1, 0.7, 0.8), name='jaw'),
        ],
        voxel=0.0025,
        relax=2,
        name='face',
    )
    for k in (-1, 1):
        kit.inflate(face, add(c, (k * 0.016, 0.004, 0.07)), 0.014, -0.01)
    fig.add(face, bone, 'head', detail=1.6)
    for k in (-1, 1):
        fig.add(ball(add(c, (k * 0.016, 0.004, 0.064)), 0.0075, sq=(1.2, 0.8, 0.8), sub=2, name='eye'), pale, 'head', detail=1.5)
    teeth = [tube([add(c, (x, -0.03, 0.07)), add(c, (x, -0.042, 0.068))], [0.003, 0.0008], seg=5, samples=2, name='tooth') for x in (-0.012, -0.004, 0.004, 0.012)]
    fig.add(kit.join(teeth, 'teeth'), bone, 'head', detail=1.2)
    fig.finish()
