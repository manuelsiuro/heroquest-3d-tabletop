"""Goblin Skulker: small, hunched, big-eared, in rags, with a jagged knife."""

from lib import kit
from lib.anatomy import biped, boot, fist, head, mannequin, open_hand, plinth, skirt_weights
from lib.figure import Figure
from lib.kit import add, ball, blade, box, lathe, limb, ring, tube
from lib.mats import paint


def build():
    fig = Figure('goblin', height=0.53, base_r=0.32, tris=8000, motion=dict(attack='thrust', cadence=2.5, stride=0.75, heavy=0, twitch=0.9, armSwing=0.45, lean=0.16, flare='#ffd23a'))
    J = biped(fig, dict(hipY=0.235, hipW=0.04, kneeY=0.13, ankleY=0.03, waistY=0.28, shoulderY=0.385, shoulderW=0.075, neckY=0.405, headY=0.455, upper=0.105, fore=0.1, armR=(-0.7, 0.3), foreR=(-0.9, 0.0), armL=(-0.3, 0.4), foreL=(-0.7, 0.25), hunch=0.075, crouch=0.035, stance=0.022))
    fig.socket('itemL', J['handL'])
    skin = paint('#66752e', 'skin', wash=0.8, edge=0.4)
    rag = paint('#5a4a38', 'cloth', dirt=0.4)
    rag2 = paint('#4a3e30', 'cloth', dirt=0.5)
    plinth(fig, 'monster')

    body = fig.skin('body', skin, voxel=0.0045)
    mannequin(body, J, dict(arm=0.02, leg=0.026, muscle=0.7, chest=0.95, belly=1.1, neck=0.022, depth=0.85))
    fist(body, J, 'R', 0.024)
    open_hand(body, J, 'L', 0.022)
    for side in ('L', 'R'):
        an = J['ankle' + side]
        # bare, long-toed feet
        body.add(limb((an[0], 0.014, an[2] - 0.012), (an[0], 0.011, an[2] + 0.05), 0.018, 0.02, sq=0.7, hint=(0, 1, 0)), 'shin' + side)
        body.add(limb(an, (an[0], 0.012, an[2]), 0.016, 0.017), 'shin' + side)
        fig.add(ring(add(an, (0, 0.022, 0)), 0.02, 0.007, flat=2.2, seg=14), rag2, 'shin' + side)

    # rag tunic and loincloth
    tunic = lathe([(0.03, 0.41), (0.056, 0.392), (0.074, 0.36), (0.078, 0.31), (0.07, 0.262), (0.064, 0.225)], seg=28, sq=0.86)
    kit.subdiv(tunic, 1)
    kit.deform(tunic, lambda p: (p[0], p[1], p[2] + max(0, p[1] - 0.28) * 0.62))
    kit.noise_displace(tunic, 0.006, 0.035, seed=1)
    kit.solidify(tunic, 0.006)
    fig.add(tunic, rag, weights=lambda p: {'torso': 1} if p[1] > 0.285 else {'torso': 0.4, 'hips': 0.6})
    loin = lathe([(0.062, 0.27), (0.07, 0.22), (0.078, 0.165)], seg=28, sq=0.86)
    kit.subdiv(loin, 1)
    import math

    def tatter(p):
        t = kit.smoothstep(0.225, 0.165, p[1])
        phi = math.atan2(p[0], p[2])
        return (p[0], p[1] + (math.sin(phi * 6) * 0.5 + math.sin(phi * 13) * 0.3) * 0.03 * t, p[2])

    kit.deform(loin, tatter)
    kit.solidify(loin, 0.005)
    fig.add(loin, rag2, weights=skirt_weights(J, 0.6, 0.25))
    fig.add(ring((0, 0.262, 0.004), 0.07, 0.007, sq=0.86, flat=1.5), paint('#2e2218', 'leather'), 'hips')
    fig.add(box((0.066, 0.24, 0.024), (0.03, 0.036, 0.024), rot=(0, 0.4, 0), bevel=0.006), paint('#3a2a1c', 'leather'), 'hips')

    # head: long nose, bat ears, yellow eyes, a ragged hood
    hs, c, r = head(fig, J, skin, dict(r=0.064, age=0.85, jaw=1.15, chin=0.8, nose=3.2, nose_w=0.9, brow=1.5, cheek=1.2, ears='bat', ear=1.0, mouth=1.0, eyes='#ffd23a', eye_glow=2.6, eye_r=1.2, skull=(0.98, 0.9, 1.0)))
    for k in (-1, 1):  # fangs
        fig.add(tube([(k * 0.018, c[1] - 0.04, c[2] + 0.052), (k * 0.019, c[1] - 0.026, c[2] + 0.06)], [0.0045, 0.0005], seg=6), paint('#e6dcb8', 'bone'), 'head')
    hood = ball((c[0], c[1] + 0.006, c[2] - 0.014), 0.073, sq=(1.0, 1.02, 1.08), name='hood')
    # open at the face and under the chin, pulled to a drooping point behind
    kit.cut(hood, ball((c[0], c[1] - 0.012, c[2] + 0.06), 0.066, sq=(0.9, 1.05, 1.0)))
    kit.cut(hood, box((0, c[1] - 0.1, c[2]), (0.3, 0.1, 0.3)))

    def point(p):
        back = max(0.0, c[2] - 0.01 - p[2]) / 0.07
        up = kit.smoothstep(c[1] - 0.02, c[1] + 0.06, p[1])
        k = back * back * up
        return (p[0] * (1 - 0.55 * k), p[1] + 0.012 * k - 0.05 * k * k, p[2] - 0.075 * k)

    kit.deform(hood, point)
    kit.solidify(hood, 0.006, 1)
    kit.subdiv(hood, 1)
    kit.noise_displace(hood, 0.003, 0.03, seed=5)
    fig.add(hood, rag, 'head')
    cowl = lathe([(0.03, 0.43), (0.07, 0.4), (0.096, 0.36), (0.1, 0.338)], seg=24, sq=0.9)
    kit.subdiv(cowl, 1)
    kit.deform(cowl, lambda p: (p[0], p[1] + math.sin(math.atan2(p[0], p[2]) * 5) * 0.012 * kit.smoothstep(0.37, 0.338, p[1]), p[2] + 0.05))
    kit.solidify(cowl, 0.005)
    fig.add(cowl, rag, 'torso')

    # jagged knife
    H = J['handR']
    D = kit.norm((0, 0.25, 1))
    fig.add(limb(add(H, (0, -0.008, -0.03)), add(H, (0, 0.008, 0.03)), 0.0085, 0.0085, seg=8), paint('#2a1d12', 'leather'), 'itemR')
    fig.add(box(add(H, (0, 0.008, 0.034)), (0.042, 0.009, 0.009), rot=(0.25, 0, 0), bevel=0.002), paint('iron', 'metal'), 'itemR')
    kn = blade(add(H, (0, 0.01, 0.036)), add(add(H, (0, 0.01, 0.036)), kit.mul(D, 0.15)), 0.03, 0.007, taper=0.8, point=0.3, single=True)
    fig.add(kn, paint('#9a8c7a', 'metal', rough=0.5), 'itemR')
    fig.finish()
