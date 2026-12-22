"""Animation clips, written as Blender Actions.

Poses are dicts: bone name -> figure-space Euler (x, y, z) in radians, with
'$rot' and '$pos' moving the whole figure (the `root` bone). x < 0 on an arm
raises it forward; on a leg it swings it forward. Clips are lists of keys
(t in 0..1, pose, easing). Every one-shot starts and ends at the rest pose,
so the game can layer it over the idle and the walk.
"""

import math

import bpy

from . import plans

FPS = 20

DUR = {'attack': 0.55, 'shoot': 0.6, 'cast': 0.7, 'hit': 0.35, 'death': 0.6, 'cheer': 0.8}

MOTION = dict(
    plan='biped',  # biped quad spider, or one of plans.py
    attack='slash',  # slash thrust overhead great sweep claw slam hammer bite
    cast='hands',  # hands staff brazier blade howl
    shoot='throw',  # throw bow howl
    cadence=1.8,  # walk cycles a second
    stride=0.5,  # leg swing, radians
    heavy=0.2,  # 0 nimble .. 1 ponderous
    twitch=0.0,  # nervous head twitches
    armSwing=0.3,
    lean=0.06,  # forward lean while walking
    twoHanded=False,
    flare='#ffb347',  # colour of the casting flare
    clips={},  # per-figure replacements: name -> clip
)


def _ease(x, e):
    if e == 'in':
        return x * x * x
    if e == 'out':
        return 1 - (1 - x) ** 3
    return x * x * (3 - 2 * x)


def sample(clip, t):
    i = 0
    while i < len(clip) - 2 and t > clip[i + 1][0]:
        i += 1
    a = clip[i]
    b = clip[min(i + 1, len(clip) - 1)]
    span = b[0] - a[0]
    x = 1.0 if span <= 0 else _ease(max(0.0, min(1.0, (t - a[0]) / span)), b[2] if len(b) > 2 else None)
    out = {}
    for n in set(a[1]) | set(b[1]):
        va = a[1].get(n, (0, 0, 0))
        vb = b[1].get(n, (0, 0, 0))
        out[n] = tuple(va[k] + (vb[k] - va[k]) * x for k in range(3))
    return out


def _mirror_l(p):
    """Copies the right arm onto the left (mirrored) for two-handed swings."""
    out = dict(p)
    for r, l in (('armR', 'armL'), ('foreR', 'foreL')):
        if r in p and l not in p:
            v = p[r]
            out[l] = (v[0] * 0.95, -v[1], -v[2])
    return out


def biped_clips(m, H):
    k = H / 0.8

    def P(x, y, z):
        return (x * k, y * k, z * k)

    a = m['attack']
    if a == 'thrust':
        attack = [
            (0, {}),
            (0.4, {'armR': (0.75, 0, -0.25), 'foreR': (-1.0, 0, 0), 'torso': (-0.05, -0.4, 0), 'itemR': (0.3, 0, 0), '$rot': (-0.05, 0, 0), '$pos': P(0, 0, -0.03)}, 'out'),
            (0.6, {'armR': (-1.35, 0, 0.15), 'foreR': (0.2, 0, 0), 'torso': (0.15, 0.35, 0), 'itemR': (-0.4, 0, 0), 'armL': (0.4, 0, 0.2), '$rot': (0.16, 0, 0), '$pos': P(0, -0.01, 0.09)}, 'in'),
            (0.75, {'armR': (-1.2, 0, 0.1), 'foreR': (0.1, 0, 0), 'torso': (0.12, 0.3, 0), '$rot': (0.12, 0, 0), '$pos': P(0, 0, 0.07)}),
            (1, {}),
        ]
    elif a in ('overhead', 'hammer', 'great'):
        up = {'armR': (-2.7, 0, -0.35), 'foreR': (-0.5, 0, 0), 'itemR': (0.3, 0, 0), 'torso': (-0.22, -0.15, 0), 'head': (-0.1, 0, 0), '$rot': (-0.08, 0, 0), '$pos': P(0, 0.01, -0.02)}
        down = {'armR': (-0.75, 0, 0.2), 'foreR': (-0.1, 0, 0), 'itemR': (1.1, 0, 0), 'torso': (0.25, 0.12, 0), 'head': (-0.05, 0, 0), '$rot': (0.16, 0, 0), '$pos': P(0, -0.025, 0.08), 'legL': (-0.4, 0, 0), 'shinL': (0.5, 0, 0), 'legR': (0.25, 0, 0)}
        two = m['twoHanded']
        attack = [
            (0, {}),
            (0.45, _mirror_l(up) if two else {**up, 'armL': (-0.5, 0, 0.35)}, 'out'),
            (0.62, _mirror_l(down) if two else {**down, 'armL': (0.35, 0, 0.25)}, 'in'),
            (0.78, _mirror_l(down) if two else {**down, 'armL': (0.3, 0, 0.25)}),
            (1, {}),
        ]
    elif a == 'sweep':
        back = {'armR': (-1.5, 0, -1.1), 'foreR': (-0.3, 0, 0), 'torso': (-0.05, -0.75, 0), 'hips': (0, -0.25, 0), 'armL': (-1.3, 0, 0.6), 'itemR': (0, 0, 0.4), '$rot': (-0.04, 0, 0)}
        fwd = {'armR': (-1.3, 0, 0.8), 'foreR': (-0.1, 0, 0), 'torso': (0.15, 0.7, 0), 'hips': (0, 0.25, 0), 'armL': (-0.9, 0, -0.4), 'itemR': (0, 0, -0.3), '$rot': (0.12, 0, 0), '$pos': P(0, -0.01, 0.06)}
        attack = [(0, {}), (0.45, back, 'out'), (0.66, fwd, 'in'), (0.78, fwd), (1, {})]
    elif a == 'claw':
        attack = [
            (0, {}),
            (0.22, {'armR': (-2.2, 0, -0.5), 'foreR': (-0.6, 0, 0), 'torso': (-0.1, -0.3, 0), '$rot': (-0.04, 0, 0)}, 'out'),
            (0.38, {'armR': (-0.4, 0, 0.6), 'foreR': (-0.2, 0, 0), 'armL': (-2.1, 0, -0.4), 'foreL': (-0.6, 0, 0), 'torso': (0.25, 0.35, 0), '$rot': (0.15, 0, 0), '$pos': P(0, -0.01, 0.07)}, 'in'),
            (0.6, {'armR': (0.2, 0, 0.3), 'armL': (-0.4, 0, -0.6), 'foreL': (-0.2, 0, 0), 'torso': (0.3, -0.35, 0), '$rot': (0.18, 0, 0), '$pos': P(0, -0.015, 0.09)}, 'in'),
            (0.75, {'armL': (-0.3, 0, -0.5), 'torso': (0.25, -0.25, 0), '$rot': (0.14, 0, 0), '$pos': P(0, -0.01, 0.07)}),
            (1, {}),
        ]
    elif a == 'slam':
        up = {'armR': (-2.8, 0, 0.35), 'foreR': (-0.35, 0, 0), 'armL': (-2.8, 0, 0.35), 'foreL': (-0.35, 0, 0), 'torso': (-0.25, 0, 0), 'head': (-0.15, 0, 0), '$rot': (-0.06, 0, 0), '$pos': P(0, 0.02, -0.02)}
        down = {'armR': (-0.7, 0, 0.25), 'foreR': (-0.2, 0, 0), 'armL': (-0.7, 0, 0.25), 'foreL': (-0.2, 0, 0), 'torso': (0.42, 0, 0), 'head': (0.1, 0, 0), '$rot': (0.15, 0, 0), '$pos': P(0, -0.05, 0.07), 'legL': (-0.35, 0, 0), 'legR': (-0.35, 0, 0), 'shinL': (0.7, 0, 0), 'shinR': (0.7, 0, 0)}
        attack = [(0, {}), (0.48, up, 'out'), (0.64, down, 'in'), (0.8, down), (1, {})]
    else:  # slash
        attack = [
            (0, {}),
            (0.42, {'armR': (-2.35, 0, -0.55), 'foreR': (-0.55, 0, 0), 'itemR': (0.35, 0, 0), 'torso': (-0.05, -0.35, 0), 'armL': (-0.45, 0, 0.3), '$rot': (-0.05, 0, 0)}, 'out'),
            (0.62, {'armR': (-0.95, 0, 0.45), 'foreR': (0.2, 0, 0), 'itemR': (0.95, 0, 0), 'torso': (0.14, 0.35, 0), 'armL': (0.3, 0, 0.25), '$rot': (0.14, 0, 0), '$pos': P(0, -0.01, 0.075), 'legL': (-0.35, 0, 0), 'shinL': (0.35, 0, 0)}, 'in'),
            (0.76, {'armR': (-0.9, 0, 0.42), 'foreR': (0.2, 0, 0), 'itemR': (0.9, 0, 0), 'torso': (0.12, 0.3, 0), '$rot': (0.12, 0, 0), '$pos': P(0, -0.01, 0.065), 'legL': (-0.3, 0, 0), 'shinL': (0.3, 0, 0)}),
            (1, {}),
        ]

    c = m['cast']
    if c == 'staff':
        cast = [
            (0, {}),
            (0.35, {'armR': (-1.0, 0, 0.1), 'foreR': (-0.5, 0, 0), 'armL': (-1.6, 0, 0.35), 'foreL': (-0.6, 0, 0), 'torso': (-0.12, 0.15, 0), 'head': (-0.15, 0, 0), '$pos': P(0, 0.03, 0)}, 'out'),
            (0.62, {'armR': (-1.45, 0, 0.1), 'foreR': (-0.2, 0, 0), 'armL': (-1.5, 0, 0.1), 'foreL': (-0.1, 0, 0), 'torso': (0.12, -0.1, 0), 'head': (0.05, 0, 0), '$rot': (0.08, 0, 0), '$pos': P(0, 0.015, 0.04)}, 'in'),
            (1, {}),
        ]
    elif c == 'brazier':
        cast = [
            (0, {}),
            (0.4, {'armR': (-1.4, 0, 0.1), 'foreR': (-0.6, 0, 0), 'armL': (-1.8, 0, 0.4), 'torso': (-0.18, 0, 0), 'head': (-0.2, 0, 0), '$pos': P(0, 0.015, 0)}, 'out'),
            (0.65, {'armR': (-0.6, 0, 0.1), 'foreR': (-0.9, 0, 0), 'armL': (-1.2, 0, -0.1), 'torso': (0.25, 0, 0), 'head': (0.1, 0, 0), '$rot': (0.1, 0, 0), '$pos': P(0, 0, 0.05)}, 'in'),
            (1, {}),
        ]
    elif c == 'blade':
        cast = [
            (0, {}),
            (0.45, {'armR': (-2.9, 0, 0.1), 'foreR': (-0.2, 0, 0), 'itemR': (0.2, 0, 0), 'armL': (-1.4, 0, 0.6), 'torso': (-0.2, 0, 0), 'head': (-0.25, 0, 0), '$pos': P(0, 0.02, 0)}, 'out'),
            (0.7, {'armR': (-2.9, 0, 0.1), 'foreR': (-0.2, 0, 0), 'armL': (-1.6, 0, 0.9), 'torso': (-0.2, 0, 0), 'head': (-0.25, 0, 0), '$pos': P(0, 0.025, 0)}),
            (1, {}),
        ]
    else:  # hands
        cast = [
            (0, {}),
            (0.4, {'armR': (-1.9, 0, -0.35), 'foreR': (-0.5, 0, 0), 'armL': (-1.9, 0, 0.35), 'foreL': (-0.5, 0, 0), 'torso': (-0.15, 0, 0), 'head': (-0.2, 0, 0), '$pos': P(0, 0.02, 0)}, 'out'),
            (0.65, {'armR': (-1.4, 0, 0.15), 'foreR': (-0.1, 0, 0), 'armL': (-1.4, 0, -0.15), 'foreL': (-0.1, 0, 0), 'torso': (0.12, 0, 0), '$rot': (0.08, 0, 0), '$pos': P(0, 0, 0.04)}, 'in'),
            (1, {}),
        ]

    if m['shoot'] == 'bow':
        shoot = [
            (0, {}),
            (0.22, {'armL': (-1.45, 0.0, -0.05), 'foreL': (-0.15, 0, 0), 'itemL': (0, 0, -0.35), 'torso': (0, 0.55, 0), 'head': (0, -0.5, 0), 'armR': (-1.4, 0, 0.55), 'foreR': (-1.2, 0, 0)}, 'out'),
            (0.6, {'armL': (-1.5, 0.0, -0.05), 'foreL': (-0.1, 0, 0), 'itemL': (0, 0, -0.35), 'torso': (0, 0.6, 0), 'head': (0, -0.55, 0), 'armR': (-1.35, 0.0, -0.75), 'foreR': (-1.9, 0, 0)}),
            (0.68, {'armL': (-1.4, 0, -0.05), 'foreL': (-0.1, 0, 0), 'itemL': (0, 0, -0.35), 'torso': (-0.04, 0.6, 0), 'head': (0, -0.55, 0), 'armR': (-1.1, 0, -1.1), 'foreR': (-0.9, 0, 0), '$rot': (-0.03, 0, 0)}, 'in'),
            (1, {}),
        ]
    else:
        shoot = [
            (0, {}),
            (0.45, {'armR': (-2.5, 0, -0.5), 'foreR': (-1.0, 0, 0), 'torso': (-0.15, -0.45, 0), 'armL': (-0.8, 0, 0.4), '$rot': (-0.06, 0, 0)}, 'out'),
            (0.62, {'armR': (-1.0, 0, 0.3), 'foreR': (-0.1, 0, 0), 'torso': (0.2, 0.35, 0), 'armL': (0.2, 0, 0.3), '$rot': (0.12, 0, 0), '$pos': P(0, 0, 0.05)}, 'in'),
            (1, {}),
        ]

    hit = [
        (0, {}),
        (0.28, {'torso': (-0.32, 0.1, 0.06), 'head': (-0.4, 0, 0.1), 'armR': (0.35, 0, -0.25), 'armL': (0.35, 0, 0.25), '$rot': (-0.12, 0, 0.04), '$pos': P(0, 0, -0.06)}, 'out'),
        (1, {}),
    ]

    # the wrist turns with the arm, so a held weapon is raised point-up instead of hanging behind the hand
    up = {'armR': (-2.9, 0, -0.25), 'foreR': (-0.2, 0, 0), 'itemR': (2.5, 0, 0), 'armL': (-0.4, 0, 0.5), 'head': (-0.25, 0, 0), 'torso': (-0.1, 0, 0)}
    cheer = [
        (0, {}),
        (0.22, {**up, '$pos': P(0, 0.07, 0)}, 'out'),
        (0.42, {**up, '$pos': P(0, 0, 0)}, 'in'),
        (0.6, {**up, '$pos': P(0, 0.05, 0)}, 'out'),
        (0.78, {**up, '$pos': P(0, 0, 0)}, 'in'),
        (1, {}),
    ]

    kneel = {'legL': (-1.25, 0, 0.12), 'legR': (-0.95, 0, -0.12), 'shinL': (2.0, 0, 0), 'shinR': (1.8, 0, 0), 'torso': (0.45, 0, 0.1), 'head': (0.45, 0.2, 0), 'armL': (0.1, 0, 0.35), 'armR': (0.15, 0, -0.3), 'cape1': (0.2, 0, 0), '$pos': P(0, -0.2, 0.04)}
    death = [
        (0, {}),
        (0.18, {'torso': (-0.35, 0, 0), 'head': (-0.4, 0, 0), 'armR': (0.4, 0, -0.3), 'armL': (0.4, 0, 0.3), '$rot': (-0.1, 0, 0)}, 'out'),
        (0.55, kneel, 'io'),
        (1, {**kneel, 'torso': (0.85, 0.1, 0.25), 'head': (0.55, 0.35, 0), 'armL': (0.35, 0, 0.6), 'armR': (0.5, 0, -0.5), '$rot': (0.3, 0, 0.32), '$pos': P(0, -0.24, -0.05)}, 'in'),
    ]
    return dict(attack=attack, cast=cast, shoot=shoot, hit=hit, cheer=cheer, death=death)


def quad_clips(H):
    k = H / 0.5

    def P(x, y, z):
        return (x * k, y * k, z * k)

    bite = [
        (0, {}),
        (0.4, {'hips': (0.12, 0, 0), 'torso': (0.08, 0, 0), 'head': (0.25, 0, 0), 'jaw': (0.1, 0, 0), 'legBL': (-0.35, 0, 0), 'legBR': (-0.35, 0, 0), 'legFL': (0.3, 0, 0), 'legFR': (0.3, 0, 0), '$pos': P(0, -0.03, -0.05), 'tail1': (-0.4, 0, 0)}, 'out'),
        (0.6, {'hips': (-0.1, 0, 0), 'torso': (-0.1, 0, 0), 'head': (-0.35, 0, 0), 'jaw': (0.75, 0, 0), 'legFL': (-0.9, 0, 0), 'legFR': (-0.7, 0, 0), 'legBL': (0.45, 0, 0), 'legBR': (0.45, 0, 0), '$pos': P(0, 0.03, 0.14), 'tail1': (0.3, 0, 0)}, 'in'),
        (0.72, {'head': (0.1, 0, 0), 'jaw': (0, 0, 0), 'legFL': (-0.4, 0, 0), 'legFR': (-0.3, 0, 0), '$pos': P(0, 0, 0.1)}),
        (1, {}),
    ]
    howl = [
        (0, {}),
        (0.35, {'torso': (-0.25, 0, 0), 'head': (-0.9, 0, 0), 'jaw': (0.55, 0, 0), 'legFL': (-0.2, 0, 0), 'legFR': (-0.2, 0, 0), 'tail1': (-0.3, 0, 0)}, 'out'),
        (0.75, {'torso': (-0.25, 0, 0), 'head': (-0.95, 0.1, 0), 'jaw': (0.6, 0, 0), 'legFL': (-0.2, 0, 0), 'legFR': (-0.2, 0, 0), 'tail1': (-0.3, 0, 0)}),
        (1, {}),
    ]
    hit = [
        (0, {}),
        (0.28, {'torso': (0.2, 0.2, 0.1), 'head': (-0.35, 0.3, 0), 'hips': (0, 0, -0.1), '$pos': P(0, 0.02, -0.06), '$rot': (-0.1, 0, 0.08)}, 'out'),
        (1, {}),
    ]
    cheer = [
        (0, {}),
        (0.25, {'torso': (-0.3, 0, 0), 'head': (-0.8, 0, 0), 'jaw': (0.5, 0, 0), 'legFL': (-0.6, 0, 0), 'legFR': (-0.6, 0, 0), '$pos': P(0, 0.05, 0), 'tail1': (-0.5, 0.4, 0)}, 'out'),
        (0.55, {'torso': (-0.2, 0, 0), 'head': (-0.7, 0, 0), 'jaw': (0.4, 0, 0), 'tail1': (-0.5, -0.4, 0)}),
        (1, {}),
    ]
    slump = {'legFL': (-0.9, 0, 0.5), 'legFR': (-0.7, 0, -0.3), 'legBL': (0.8, 0, 0.5), 'legBR': (0.7, 0, -0.2), 'shinFL': (1.2, 0, 0), 'shinBL': (-1.0, 0, 0), 'head': (0.6, 0.4, 0), 'tail1': (0.4, 0.3, 0), '$pos': P(0, -0.17, 0), '$rot': (0, 0, 1.15)}
    death = [(0, {}), (0.2, {'head': (-0.6, 0, 0), 'jaw': (0.5, 0, 0), 'torso': (-0.15, 0, 0), '$rot': (-0.1, 0, 0)}, 'out'), (1, slump, 'io')]
    return dict(attack=bite, cast=howl, shoot=howl, hit=hit, cheer=cheer, death=death)


# the eight legs of a spider: legs 1 and 3 of one side step with legs 2 and 4 of the other
SPIDER_LEGS = [(i, side) for i in (1, 2, 3, 4) for side in ('L', 'R')]


def _spider_group(i, side):
    return (i % 2 == 1) == (side == 'L')


def _spider_leg(pose, i, side, fwd=0.0, lift=0.0, curl=0.0):
    """Adds a leg's swing: `fwd` > 0 moves its tip forward, `lift` > 0 raises it, `curl` > 0 folds the shin under."""
    k = 1 if side == 'L' else -1
    pose['leg%d%s' % (i, side)] = (0, -k * fwd, k * lift)
    if curl:
        pose['shin%d%s' % (i, side)] = (0, 0, -k * curl)
    return pose


def spider_clips(H):
    k = H / 0.45

    def P(x, y, z):
        return (x * k, y * k, z * k)

    def legs(**by):
        """by: leg number -> (fwd, lift, curl), both sides alike."""
        pose = {}
        for i, side in SPIDER_LEGS:
            f, l, c = by.get('l%d' % i, (0, 0, 0))
            _spider_leg(pose, i, side, f, l, c)
        return pose

    rear = {**legs(l1=(0.5, 0.9, -0.3), l2=(0.2, 0.25, 0), l4=(-0.1, -0.1, 0)), 'hips': (-0.3, 0, 0), 'head': (-0.1, 0, 0), 'abdomen': (0.25, 0, 0), '$pos': P(0, 0.02, -0.04)}
    strike = {**legs(l1=(0.7, 0.1, 0.4), l2=(0.1, 0, 0), l4=(-0.2, 0.05, 0)), 'hips': (0.18, 0, 0), 'head': (0.35, 0, 0), 'abdomen': (-0.1, 0, 0), '$pos': P(0, -0.02, 0.1)}
    attack = [(0, {}), (0.42, rear, 'out'), (0.6, strike, 'in'), (0.75, strike), (1, {})]
    spit = {**legs(l1=(0.3, 0.5, 0), l2=(0.1, 0.15, 0)), 'hips': (-0.22, 0, 0), 'head': (0.3, 0, 0), 'abdomen': (0.45, 0, 0), '$pos': P(0, 0.015, 0.02)}
    shoot = [(0, {}), (0.35, {**spit, 'head': (-0.15, 0, 0)}, 'out'), (0.55, spit, 'in'), (0.7, spit), (1, {})]
    raise_ = {**legs(l1=(0.4, 1.1, -0.5), l2=(0.3, 0.6, -0.2)), 'hips': (-0.4, 0, 0), 'head': (-0.2, 0, 0), 'abdomen': (0.3, 0, 0), '$pos': P(0, 0.03, -0.02)}
    cast = [(0, {}), (0.4, raise_, 'out'), (0.7, {**raise_, **legs(l1=(0.55, 1.2, -0.6), l2=(0.35, 0.7, -0.25))}), (1, {})]
    hit = [(0, {}), (0.28, {**legs(l1=(-0.2, 0.3, 0.3), l2=(-0.1, 0.15, 0.2), l3=(0, 0.1, 0.1), l4=(0.1, 0.1, 0.1)), 'hips': (-0.15, 0.1, 0.08), 'head': (-0.2, 0, 0), '$pos': P(0, 0.01, -0.06)}, 'out'), (1, {})]
    wave = {**legs(l1=(0.5, 1.0, -0.4), l2=(0.2, 0.4, 0)), 'hips': (-0.35, 0, 0), 'abdomen': (0.3, 0, 0), '$pos': P(0, 0.03, 0)}
    cheer = [(0, {}), (0.25, wave, 'out'), (0.5, {**wave, **legs(l1=(0.7, 0.7, -0.2), l2=(0.3, 0.5, 0))}), (0.75, wave), (1, {})]
    # it dies on its back, legs curled in over its body
    curled = {**legs(l1=(0.1, 0.9, 1.4), l2=(0.05, 1.0, 1.5), l3=(-0.05, 1.0, 1.5), l4=(-0.1, 0.9, 1.4)), 'abdomen': (-0.2, 0, 0), 'head': (0.3, 0, 0), '$pos': P(0, -0.08, 0), '$rot': (0, 0, 0.25)}
    death = [(0, {}), (0.2, {**legs(l1=(0.2, 0.6, 0), l2=(0.1, 0.4, 0)), 'hips': (-0.3, 0, 0), '$pos': P(0, 0.03, 0)}, 'out'), (1, curled, 'io')]
    return dict(attack=attack, cast=cast, shoot=shoot, hit=hit, cheer=cheer, death=death)


def _acc():
    pose = {}

    def A(name, x, y=0.0, z=0.0):
        v = pose.get(name, (0, 0, 0))
        pose[name] = (v[0] + x, v[1] + y, v[2] + z)

    return pose, A


def idle_pose(m, H, u):
    """u in 0..1 over one loop (two breaths)."""
    pose, A = _acc()
    w = 2 * math.pi * u
    br = math.sin(2 * w)
    look = math.sin(w + 1.0) + 0.4 * math.sin(3 * w)
    if m['plan'] in plans.PLANS:
        plans.PLANS[m['plan']][1](A, m, H, w, br, look)
    elif m['plan'] == 'biped':
        A('torso', br * 0.022)
        A('head', -br * 0.015 + math.sin(w) * 0.03, look * 0.1)
        A('armL', br * 0.02, 0, br * 0.025)
        A('armR', br * 0.02, 0, -br * 0.025)
        A('hips', 0, math.sin(w + 0.5) * 0.03)
        A('$pos', 0, (br * 0.5 + 0.5) * 0.002 * H)
        A('cape1', 0.04 + math.sin(w) * 0.035, 0, math.sin(w + 2) * 0.03)
        A('cape2', math.sin(2 * w + 1) * 0.05)
        A('braid', math.sin(w) * 0.06, 0, math.sin(2 * w) * 0.05)
    elif m['plan'] in ('spider', 'scorpion'):
        A('hips', br * 0.025)
        A('abdomen', br * 0.05)
        A('head', math.sin(w) * 0.04, look * 0.12)
        A('$pos', 0, (br * 0.5 + 0.5) * 0.004 * H)
        # a leg now and then tests the ground
        for i, side in SPIDER_LEGS:
            ph = w * 2 + i * 1.3 + (0.7 if side == 'L' else 0)
            k = 1 if side == 'L' else -1
            A('leg%d%s' % (i, side), 0, 0, k * max(0.0, math.sin(ph)) ** 8 * 0.18)
        if m['plan'] == 'scorpion':
            plans.scorpion_extra_idle(A, w, br)
    else:
        A('torso', br * 0.03)
        A('hips', -br * 0.02)
        A('head', math.sin(w) * 0.06, look * 0.2)
        A('jaw', (math.sin(3 * w) * 0.5 + 0.5) * 0.12)
        wag = math.sin(4 * w)
        A('tail1', 0, wag * 0.25)
        A('tail2', 0, wag * 0.3)
        A('tail3', 0, wag * 0.35)
    plans.extras_idle(pose, A, w, br, m['plan'])
    if m['twitch'] > 0:
        tw = max(0.0, math.sin(w + 2.2)) ** 12
        A('head', 0, tw * 0.5 * m['twitch'], tw * 0.2 * m['twitch'])
    return pose


def walk_pose(m, H, u):
    """u in 0..1 over one stride cycle."""
    pose, A = _acc()
    ph = 2 * math.pi * u
    s, c = math.sin(ph), math.cos(ph)
    st = m['stride']
    if m['plan'] in plans.PLANS:
        plans.PLANS[m['plan']][2](A, m, H, ph)
    elif m['plan'] == 'biped':
        A('legL', -s * st)
        A('legR', s * st)
        A('shinL', max(0, c) * st * 1.3)
        A('shinR', max(0, -c) * st * 1.3)
        A('armL', s * m['armSwing'])
        A('armR', -s * m['armSwing'] * 0.7)
        A('foreL', -max(0, s) * 0.2)
        A('foreR', -max(0, -s) * 0.2)
        A('torso', 0.03, s * 0.09)
        A('hips', 0, -s * 0.07, c * 0.03)
        A('head', -0.03, -s * 0.05)
        A('$pos', 0, (abs(c) - 0.6) * 0.025 * H * (1 + m['heavy']))
        A('$rot', m['lean'], 0, s * 0.03 * (1 + m['heavy']))
        A('cape1', 0.3)
        A('cape2', 0.2 + math.sin(ph * 2) * 0.1)
        A('braid', 0.35 + math.sin(ph * 2) * 0.1)
    elif m['plan'] in ('spider', 'scorpion'):
        for i, side in SPIDER_LEGS:
            a = _spider_group(i, side)
            f = (s if a else -s) * st
            lift = max(0.0, c if a else -c) * 0.35
            k = 1 if side == 'L' else -1
            A('leg%d%s' % (i, side), 0, -k * f, k * lift)
            A('shin%d%s' % (i, side), 0, 0, -k * lift * 0.4)
        A('hips', 0, math.sin(ph * 2) * 0.03)
        A('abdomen', math.sin(ph * 2 + 1) * 0.04, math.sin(ph) * 0.05)
        A('$pos', 0, (abs(math.sin(ph * 2)) - 0.5) * 0.012 * H)
    else:
        A('legFL', -s * st)
        A('legBR', -s * st)
        A('legFR', s * st)
        A('legBL', s * st)
        A('shinFL', max(0, c) * st * 1.1)
        A('shinBR', -max(0, c) * st * 1.0)
        A('shinFR', max(0, -c) * st * 1.1)
        A('shinBL', -max(0, -c) * st * 1.0)
        A('torso', math.sin(ph * 2) * 0.04)
        A('head', math.sin(ph * 2 + 1) * 0.06)
        A('tail1', -0.2, math.sin(ph) * 0.2)
        A('tail2', 0, math.sin(ph + 0.6) * 0.25)
        A('$pos', 0, (abs(math.sin(ph * 2)) - 0.5) * 0.02 * H)
    plans.extras_walk(pose, A, ph, m['plan'])
    return pose


def build_actions(rig, motion, H):
    """Creates one Action per clip on the armature and stashes each on its own NLA track."""
    m = {**MOTION, **motion}
    arm = rig.obj
    scene = bpy.context.scene
    scene.render.fps = FPS
    plan = m['plan']
    if plan in plans.PLANS:
        clips = plans.PLANS[plan][0](m, H, biped_clips(m, H))
    elif plan == 'scorpion':
        clips = plans.scorpion_clips(m, H, spider_clips(H))
    else:
        clips = quad_clips(H) if plan == 'quad' else spider_clips(H) if plan == 'spider' else biped_clips(m, H)
    clips.update(m.get('clips') or {})
    clips = plans.extras_clips(clips, plan)
    sp = 1 - m['heavy'] * 0.45
    todo = [('idle', 2 * (2 * math.pi) / (1.7 * sp), lambda u: idle_pose(m, H, u)), ('walk', 1 / m['cadence'], lambda u: walk_pose(m, H, u))]
    for name in ('attack', 'shoot', 'cast', 'hit', 'death', 'cheer'):
        d = DUR[name] * (1 + m['heavy'] * 0.25 if name == 'attack' else 1)
        todo.append((name, d, (lambda clip: lambda u: sample(clip, u))(clips[name])))

    arm.animation_data_create()
    out = {}
    for name, dur, fn in todo:
        act = bpy.data.actions.new(name)
        arm.animation_data.action = act
        n = max(2, round(dur * FPS))
        for i in range(n + 1):
            rig.set_pose(fn(i / n))
            for pb in arm.pose.bones:
                pb.keyframe_insert('rotation_quaternion', frame=i)
                if pb.name == 'root':
                    pb.keyframe_insert('location', frame=i)
        act.use_fake_user = True
        out[name] = (act, n)
    # stash on NLA tracks: one clip per track, named after it
    arm.animation_data.action = None
    for name, (act, n) in out.items():
        tr = arm.animation_data.nla_tracks.new()
        tr.name = name
        st = tr.strips.new(name, 0, act)
        st.name = name
        tr.mute = True
    rig.set_pose({})
    return out
