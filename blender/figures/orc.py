"""Orc Brute: a slab of green muscle with its head sunk between the shoulders, tusks, a topknot,
a spiked pauldron, a harness and loincloth, and a rusted cleaver as long as its arm."""

import math

from lib import kit
from lib.anatomy import biped, boot, fist, head, mannequin, plinth, skirt_weights
from lib.figure import Figure
from lib.kit import add, ball, box, limb, mul, plate, ring, sheet, smoothstep, tube
from lib.mats import paint


def band(a, b, t0, t1, r0, r1, seg=14):
    """A flat-ended sleeve round the line a-b from t0 to t1."""
    return tube([kit.lerp(a, b, t0), kit.lerp(a, b, t1)], [r0, r1], seg=seg, samples=2)


def spike(base, d, length, r):
    return tube([base, add(base, mul(kit.norm(d), length))], [r, r * 0.05], seg=6, samples=2)


def build():
    fig = Figure('orc', height=0.95, base_r=0.42, tris=11000, motion=dict(attack='overhead', cast='hands', shoot='throw', cadence=1.35, stride=0.5, heavy=0.6, twitch=0.1, armSwing=0.3, lean=0.06, flare='#ff7a2a'))
    J = biped(fig, dict(hipY=0.44, hipW=0.085, kneeY=0.245, ankleY=0.05, waistY=0.53, shoulderY=0.77, shoulderW=0.2, neckY=0.8, headY=0.866, upper=0.2, fore=0.19, armR=(-0.3, 0.38), foreR=(-0.95, 0.1), armL=(0.0, 0.42), foreL=(-0.45, 0.2), hunch=0.06, stance=0.03))
    fig.socket('itemL', J['handL'])
    skin = paint('#55684a', 'skin', wash=0.8, edge=0.4)
    hide = paint('#3a3028', 'leather')
    dark = paint('#2a2018', 'leather')
    strap = paint('#3a2a1c', 'leather')
    rag = paint('#4a3a2c', 'cloth', dirt=0.3)
    wrap = paint('#5a4a3a', 'cloth')
    iron = paint('#4a464c', 'metal', rough=0.5)
    spikes = paint('#6a666e', 'metal', rough=0.45)
    bone = paint('#e6dcb8', 'bone')
    plinth(fig, 'monster')

    # ---- the body: bare to the waist
    body = fig.skin('body', skin, voxel=0.0055, detail=1.3)
    mannequin(body, J, dict(arm=0.062, muscle=0.95, chest=1.04, belly=1.06, hips=0.95, neck=0.07, depth=0.85, parts=('torso', 'arms')))
    cz = J['chest'][2]
    for k in (-1, 1):
        body.add(ball((k * 0.088, 0.69, cz + 0.1), 0.078, sq=(1.15, 0.8, 0.6), rot=(0.15, 0, 0), name='pec'), 'torso')
        body.add(limb((k * 0.03, 0.8, J['neck'][2] - 0.01), (k * 0.17, 0.782, 0.045), 0.056, 0.045, name='trapezius'), 'torso')
        body.add(ball((k * 0.13, 0.66, cz - 0.08), 0.08, sq=(0.9, 1.3, 0.6), name='lat'), 'torso')
        for i, (y, z) in enumerate(((0.515, 0.118), (0.563, 0.136), (0.61, 0.15))):
            body.add(ball((k * 0.037, y, z), 0.036, sq=(1.0, 0.72, 0.55), name='abs'), 'torso')
        body.add(ball((k * 0.145, 0.545, 0.03), 0.05, sq=(0.6, 1.2, 1.3), name='oblique'), 'torso')
    fist(body, J, 'R', 0.05)
    fist(body, J, 'L', 0.05)

    def carve(o):
        kit.crease(o, (0, 0.56, cz - 0.13), (0, 0.76, cz - 0.1), 0.03, 0.012)  # the furrow of the spine
        kit.crease(o, (0, 0.5, 0.15), (0, 0.63, 0.19), 0.018, 0.006)  # down the belly
        kit.crease(o, (0, 0.65, 0.2), (0, 0.74, 0.19), 0.02, 0.008)  # between the pectorals
        kit.crease(o, (-0.16, 0.7, 0.14), (-0.05, 0.75, 0.2), 0.008, 0.005)  # an old scar

    body.then(carve)

    # ---- legs in hide breeches, wrapped shins, heavy boots, knee plates
    legs = fig.skin('legs', hide)
    mannequin(legs, J, dict(leg=0.078, muscle=0.9, parts=('legs',)))
    for side in ('L', 'R'):
        kn, an = J['knee' + side], J['ankle' + side]
        fig.add(boot(J, side, length=0.092, w=0.058, h=0.046, cuff=0.05), dark, 'shin' + side)
        for i in range(3):
            t = 0.38 + i * 0.17
            fig.add(band(kn, an, t - 0.05, t + 0.05, 0.063 - i * 0.006, 0.059 - i * 0.006), wrap, 'shin' + side)
        cap = ball(add(kn, (0, 0.005, 0.05)), 0.055, sq=(1, 1.15, 0.6), name='kneecap')
        fig.add(cap, iron, 'shin' + side)
        fig.add(spike(add(kn, (0, 0.01, 0.075)), (0, 0.2, 1), 0.04, 0.014), spikes, 'shin' + side)

    # ---- belt, buckle, loincloth front and back
    fig.add(ring((0, 0.472, 0.008), 0.172, 0.022, sq=0.84, flat=1.5, seg=32), dark, 'hips', name='belt')
    fig.add(box((0, 0.472, 0.168), (0.07, 0.06, 0.018), bevel=0.008), iron, 'hips', name='buckle')
    sk = skirt_weights(J, 0.45)

    def flap(front):
        def fn(u, v):
            phi = (u - 0.5) * (1.15 if front else 1.3) + (0 if front else math.pi)
            length = 0.21 if front else 0.18
            tat = (math.sin(u * 17) * 0.5 + math.sin(u * 41 + 1) * 0.3) * 0.025 * v
            y = 0.47 - v * (length + tat)
            r = 0.172 + 0.02 * v
            k = 1 + math.sin(u * 14) * 0.035 * v
            return (math.sin(phi) * r * k, y, math.cos(phi) * r * 0.84 * k + 0.012)

        return sheet(fn, nu=18, nv=10, thick=0.009)

    fig.add(flap(True), rag, weights=sk, name='flapF')
    fig.add(flap(False), rag, weights=sk, name='flapB')

    # a skull trophy at the left hip
    sc = (0.178, 0.395, 0.075)
    skull = kit.fuse([ball(sc, 0.036, sq=(0.92, 1, 1.05)), ball(add(sc, (0.012, -0.03, 0.018)), 0.021, sq=(1, 0.9, 1))], voxel=0.003, relax=2, name='skull')
    for dz in (-0.013, 0.02):
        kit.inflate(skull, add(sc, (0.032, -0.004, 0.012 + dz)), 0.012, -0.008)
    fig.add(skull, bone, 'hips', detail=1.4)
    fig.add(tube([add(sc, (-0.005, 0.03, 0)), (0.165, 0.47, 0.05)], 0.005, seg=6, samples=2), strap, 'hips')

    # ---- harness across the chest, with an iron ring
    fig.add(tube([(0.165, 0.795, 0.06), (0.09, 0.715, 0.2), (-0.06, 0.61, 0.185), (-0.17, 0.53, 0.05), (-0.13, 0.6, -0.085), (0.04, 0.72, -0.095), (0.15, 0.795, -0.02), (0.165, 0.795, 0.06)], 0.019, seg=8, sq=0.5), strap, 'torso', name='harness')
    fig.add(ring((0.015, 0.662, 0.208), 0.026, 0.008, rot=(math.pi / 2 - 0.15, 0, 0), seg=14, rseg=6), iron, 'torso')

    # ---- spiked pauldron on the left shoulder
    sh = J['shoulderL']
    for i, (r, dy) in enumerate(((0.1, 0.045), (0.096, 0.004))):
        p = ball(add(sh, (0.02 + i * 0.032, dy, 0)), r, sq=(1.05, 0.62, 1.1), rot=(0, 0, -0.5), name='pauldron')
        kit.cut(p, box(add(sh, (-0.03 + i * 0.032, dy - 0.093, 0)), (0.4, 0.15, 0.4), rot=(0, 0, -0.5)))
        kit.solidify(p, 0.008)
        fig.add(p, iron, 'armL', detail=1.3)
    for i in range(3):
        a = add(sh, (0.02 + i * 0.01, 0.092 - i * 0.012, -0.055 + i * 0.055))
        fig.add(spike(a, (0.35, 1, (i - 1) * 0.5), 0.075, 0.019), spikes, 'armL')

    # ---- bracers: spiked on the weapon arm
    for side in ('L', 'R'):
        el, ha = J['elbow' + side], J['hand' + side]
        fig.add(band(el, ha, 0.4, 0.84, 0.06, 0.05), strap, 'fore' + side, name='bracer')
        for t in (0.42, 0.82):
            fig.add(band(el, ha, t - 0.03, t + 0.03, 0.064 - t * 0.014, 0.063 - t * 0.014), dark, 'fore' + side)
    el, ha = J['elbowR'], J['handR']
    for i in range(3):
        p = add(kit.lerp(el, ha, 0.5 + i * 0.13), (-0.05, 0.012, 0))
        fig.add(spike(p, (-1, 0.25, 0), 0.05, 0.013), spikes, 'foreR')

    # ---- head: heavy underbite, tusks, pointed ears, topknot
    hs, c, r = head(fig, J, skin, dict(r=0.084, age=0.8, jaw=1.35, chin=1.25, nose=0.6, nose_w=1.6, brow=1.75, cheek=1.2, ears='point', ear=0.75, mouth=0.95, snout=0.12, eyes='#ff5a2a', eye_glow=2.6, eye_r=0.85, skull=(0.96, 0.9, 1.0)))

    def P(x, y, z):
        return (c[0] + x * r, c[1] + y * r, c[2] + z * r)

    hs.add(ball(P(0, -0.66, 0.5), r * 0.5, sq=(1.35, 0.5, 1.05), name='underjaw'), 'head')
    for k in (-1, 1):
        fig.add(tube([P(k * 0.36, -0.62, 0.86), P(k * 0.4, -0.38, 1.02), P(k * 0.46, -0.1, 1.0)], [r * 0.13, r * 0.1, r * 0.01], seg=8, name='tusk'), bone, 'head', detail=1.3)
    hair = paint('#1a1614', 'fur', grain=0.8, edge=0.6)
    knot = kit.fuse([ball(P(0, 1.0, -0.32), r * 0.3, sq=(1, 1.1, 1)), tube([P(0, 1.1, -0.36), P(0, 1.42, -0.75), P(0, 0.9, -1.3), P(0, -0.2, -1.5), P(0, -1.0, -1.42)], [r * 0.2, r * 0.26, r * 0.22, r * 0.16, r * 0.04], seg=10)], voxel=0.004, relax=2, name='topknot')
    kit.noise_displace(knot, 0.004, 0.015, seed=7)
    fig.add(knot, hair, 'head')
    fig.add(ring(P(0, 1.0, -0.33), r * 0.27, r * 0.07, rot=(-0.35, 0, 0), seg=14, rseg=6), paint('bronze', 'metal'), 'head')

    # ---- the rusted cleaver
    H = J['handR']
    tilt = 0.62
    D = (0, math.cos(tilt), math.sin(tilt))
    fig.add(limb(add(H, mul(D, -0.085)), add(H, mul(D, 0.09)), 0.016, 0.016, seg=10), paint('#4a3020', 'wood'), 'itemR', name='haft')
    fig.add(ball(add(H, mul(D, -0.09)), 0.022), iron, 'itemR')
    rust = paint('#6a6468', 'metal', rough=0.62, metal=0.7, grain=1.0, vary=0.14, wash_color='#6a3416', wash=0.85)
    outline = [(-0.035, 0.075), (0.02, 0.07), (0.045, 0.115), (0.12, 0.13), (0.142, 0.2), (0.15, 0.36), (0.118, 0.43), (0.04, 0.455), (-0.03, 0.44), (-0.04, 0.3), (-0.018, 0.27), (-0.04, 0.24)]
    fig.add(plate(outline, 0.016, at=H, rot=(tilt, -math.pi / 2, 0), bevel=0.004), rust, 'itemR', detail=1.5, name='cleaver')
    edge = [(0.045, 0.115), (0.12, 0.13), (0.142, 0.2), (0.15, 0.36), (0.118, 0.43), (0.04, 0.455), (0.095, 0.41), (0.12, 0.35), (0.113, 0.21), (0.1, 0.16)]
    fig.add(plate(edge, 0.019, at=H, rot=(tilt, -math.pi / 2, 0), bevel=0.007), paint('#9aa0a6', 'metal', rough=0.4), 'itemR', detail=1.3, name='edge')
    fig.finish()
