"""Body plans beyond the biped, the quadruped and the spider: each gives its one-shot clips, its idle and its walk
(anim.py plays them the same way). Poses are written as in anim.py: figure-space Euler angles by bone, x > 0 leans
forward, z > 0 raises what stands on the figure's left; '$pos' and '$rot' move the whole figure. A bone a figure does
not have is ignored, so one plan serves figures with or without a jaw, wings or a tail.

  legless   an upright body on a tail, a robe or a swirl: arms, torso and head as a biped's; tail1.. trail
  centaur   four legs under 'hips', a biped's arms and torso above
  dragon    a quadruped with neck1, wingL/R (tipL/R) and tail1..4
  serpent   a coiled body ('hips') with a raised neck: torso, neck1, head, jaw
  scorpion  a spider whose claws are clawL/R (pinchL/R) and whose tail is tail1..5
  floater   hangs in the air: hips, head (the whole body), lidT/lidB, tail1.. hanging
  blob      a mound in three layers: hips, torso, head, and lobes lobe1..4
  flyer     hangs on beating wings: hips, torso, head, wingL/R (tipL/R), legL/R, shinL/R, tail1..3, arms if any
  kraken    a body ('hips', 'head') on eight arms spread over the ground: tent1..8 and their tips curl1..8

Any figure may also have more heads (headB, headC on necks neckB, neckC…) or folded wings: the extras below move them.
"""

import math

SIDES = (('L', 1), ('R', -1))


def _pos(H, ref):
    k = H / ref
    return lambda x, y, z: (x * k, y * k, z * k)


def _keep(pose, *gone):
    return {b: v for b, v in pose.items() if not b.startswith(gone)}


def _with(clip, extra):
    """Adds bones to a clip's keys: extra(i, t) -> pose, for every key but the first and the last."""
    out = []
    for i, key in enumerate(clip):
        add = extra(i, key[0]) if 0 < i < len(clip) - 1 else {}
        out.append((key[0], {**key[1], **add}, *key[2:]))
    return out


def _wings(z, tip=0.6, back=0.0):
    p = {}
    for s, k in SIDES:
        p['wing' + s] = (0, k * back, k * z)
        p['tip' + s] = (0, 0, k * z * tip)
    return p


# ---------------------------------------------------------------- legless


def legless_clips(m, H, biped):
    P = _pos(H, 0.8)
    clips = {n: [(k[0], _keep(k[1], 'leg', 'shin'), *k[2:]) for k in c] for n, c in biped.items()}
    sway = lambda a: {'tail1': (0, a, 0), 'tail2': (0, -a, 0), 'tail3': (0, a * 1.4, 0)}
    clips['attack'] = _with(clips['attack'], lambda i, t: sway(0.12 if i == 1 else -0.12))
    fallen = {'torso': (0.75, 0.15, 0.3), 'head': (0.5, 0.3, 0), 'armL': (0.3, 0, 0.6), 'armR': (0.4, 0, -0.5), 'tail1': (0.1, 0.2, 0), 'tail2': (0, 0.3, 0)}
    clips['death'] = [
        (0, {}),
        (0.2, {'torso': (-0.35, 0, 0), 'head': (-0.4, 0, 0), 'armR': (0.4, 0, -0.4), 'armL': (0.4, 0, 0.4), '$rot': (-0.08, 0, 0)}, 'out'),
        (0.6, {'torso': (0.45, 0.1, 0.15), 'head': (0.4, 0.2, 0), '$pos': P(0, -0.05, 0.02)}, 'io'),
        (1, {**fallen, '$rot': (0.25, 0, 0.3), '$pos': P(0, -0.09, 0)}, 'in'),
    ]
    return clips


def legless_idle(A, m, H, w, br, look):
    A('torso', br * 0.025, 0, math.sin(w) * 0.03)
    A('head', -br * 0.015, look * 0.12, -math.sin(w) * 0.02)
    A('armL', br * 0.03, 0, br * 0.03)
    A('armR', br * 0.03, 0, -br * 0.03)
    for i in range(1, 5):
        A('tail%d' % i, 0, math.sin(w * 2 - i * 0.9) * 0.05 * i * 0.6, 0)
    A('$pos', 0, (0.5 + 0.5 * math.sin(w)) * m.get('hover', 0.004) * H)
    for i, s in enumerate(('A', 'B', 'C', 'D')):  # loose strips of cloth or water
        A('wisp' + s, math.sin(w * 2 + i * 1.7) * 0.09, 0, math.sin(w + i) * 0.07)


def legless_walk(A, m, H, ph):
    s, c = math.sin(ph), math.cos(ph)
    A('torso', 0.08, s * 0.1, -c * 0.05)
    A('hips', 0, -s * 0.12, c * 0.04)
    A('head', -0.05, -s * 0.06)
    A('armL', s * 0.15)
    A('armR', -s * 0.12)
    for i in range(1, 5):
        A('tail%d' % i, 0, math.sin(ph - i * 1.1) * 0.22, 0)
    for i, n in enumerate(('A', 'B', 'C', 'D')):
        A('wisp' + n, 0.3 + math.sin(ph * 2 + i) * 0.1)
    A('$pos', s * 0.012 * H, (0.5 + 0.5 * math.sin(ph * 2)) * 0.01 * H)
    A('$rot', m['lean'], 0, 0)


# ---------------------------------------------------------------- centaur


def centaur_clips(m, H, biped):
    P = _pos(H, 0.9)
    clips = {n: [(k[0], {b: v for b, v in _keep(k[1], 'leg', 'shin').items() if b not in ('$rot', '$pos', 'hips')}, *k[2:]) for k in c] for n, c in biped.items()}
    rear = {'hips': (-0.22, 0, 0), 'legFL': (-0.9, 0, 0), 'legFR': (-0.6, 0, 0), 'shinFL': (1.3, 0, 0), 'shinFR': (1.0, 0, 0), 'legBL': (0.22, 0, 0), 'legBR': (0.22, 0, 0), 'tail1': (0.2, 0, 0), '$pos': P(0, 0.045, 0)}
    land = {'hips': (0.05, 0, 0), 'legFL': (-0.3, 0, 0), 'legFR': (-0.1, 0, 0), 'legBL': (0.15, 0, 0), 'legBR': (0.15, 0, 0), '$pos': P(0, -0.01, 0.06)}
    clips['attack'] = _with(clips['attack'], lambda i, t: rear if i == 1 else land)
    clips['cheer'] = _with(clips['cheer'], lambda i, t: rear if i % 2 else {})
    clips['hit'] = _with(clips['hit'], lambda i, t: {'hips': (-0.06, 0, 0.04), '$pos': P(0, 0, -0.05)})
    fold = {'legFL': (-1.2, 0, 0.1), 'legFR': (-1.0, 0, -0.1), 'shinFL': (2.1, 0, 0), 'shinFR': (1.9, 0, 0), 'legBL': (-0.9, 0, 0.15), 'legBR': (-0.8, 0, -0.15), 'shinBL': (1.5, 0, 0), 'shinBR': (1.4, 0, 0)}
    clips['death'] = [
        (0, {}),
        (0.2, {**rear, 'torso': (-0.3, 0, 0), 'head': (-0.4, 0, 0)}, 'out'),
        (0.6, {**fold, 'hips': (0.1, 0, 0), 'torso': (0.3, 0, 0), '$pos': P(0, -0.17, 0)}, 'io'),
        (1, {**fold, 'torso': (0.8, 0.1, 0.3), 'head': (0.5, 0.3, 0), 'armL': (0.3, 0, 0.5), 'armR': (0.4, 0, -0.5), '$rot': (0, 0, 0.35), '$pos': P(0, -0.2, 0)}, 'in'),
    ]
    return clips


def centaur_idle(A, m, H, w, br, look):
    A('torso', br * 0.022)
    A('head', -br * 0.015, look * 0.12)
    A('armL', br * 0.02, 0, br * 0.02)
    A('armR', br * 0.02, 0, -br * 0.02)
    A('hips', br * 0.008)
    for i in (1, 2, 3):
        A('tail%d' % i, 0, math.sin(w * 2 - i * 0.7) * 0.12)
    paw = max(0.0, math.sin(w + 0.6)) ** 10  # a hoof lifted now and then
    A('legFR', -0.35 * paw)
    A('shinFR', 0.8 * paw)


def quad_legs(A, st, s, c):
    A('legFL', -s * st)
    A('legBR', -s * st)
    A('legFR', s * st)
    A('legBL', s * st)
    A('shinFL', max(0, c) * st * 1.4)
    A('shinFR', max(0, -c) * st * 1.4)
    A('shinBR', max(0, c) * st * 1.0)
    A('shinBL', max(0, -c) * st * 1.0)


def centaur_walk(A, m, H, ph):
    s, c = math.sin(ph), math.cos(ph)
    quad_legs(A, m['stride'], s, c)
    A('hips', math.sin(ph * 2) * 0.03)
    A('torso', 0.05 - math.sin(ph * 2) * 0.03, s * 0.05)
    A('head', -0.03)
    A('armL', s * 0.15)
    A('armR', -s * 0.12)
    A('tail1', 0.35, math.sin(ph) * 0.15)
    A('tail2', 0.15, math.sin(ph + 0.6) * 0.2)
    A('$pos', 0, (abs(math.sin(ph * 2)) - 0.5) * 0.02 * H)


# ---------------------------------------------------------------- dragon


def dragon_clips(m, H, biped):
    P = _pos(H, 0.8)
    rear = {'hips': (-0.12, 0, 0), 'torso': (-0.12, 0, 0), 'neck1': (-0.35, 0, 0), 'head': (0.15, 0, 0), 'jaw': (0.2, 0, 0), 'legFL': (-0.3, 0, 0), 'legFR': (-0.3, 0, 0), 'tail1': (0.1, 0.2, 0), '$pos': P(0, 0.01, -0.05), **_wings(0.45, 0.3, 0.2)}
    bite = {'torso': (0.1, 0, 0), 'neck1': (0.6, 0, 0), 'head': (-0.35, 0, 0), 'jaw': (0.75, 0, 0), 'legFL': (-0.35, 0, 0), 'legFR': (0.1, 0, 0), 'legBL': (0.2, 0, 0), 'legBR': (0.2, 0, 0), 'tail1': (0, -0.3, 0), '$pos': P(0, -0.01, 0.1), **_wings(-0.3, 0.4, -0.2)}
    breath = {'torso': (0.05, 0, 0), 'neck1': (0.35, 0, 0), 'head': (-0.2, 0, 0), 'jaw': (0.8, 0, 0), '$pos': P(0, 0, 0.03), **_wings(0.6, 0.3)}
    roar = {'torso': (-0.1, 0, 0), 'neck1': (-0.45, 0, 0), 'head': (-0.35, 0, 0), 'jaw': (0.75, 0, 0), 'tail1': (0, 0.3, 0), '$pos': P(0, 0.01, 0), **_wings(0.75, 0.2)}
    flat = {'neck1': (1.0, 0.35, 0.1), 'head': (0.05, 0.3, 0.3), 'jaw': (0.3, 0, 0), 'tail1': (0.15, 0.3, 0), 'legFL': (-0.8, 0, 0.5), 'legFR': (-0.7, 0, -0.5), 'shinFL': (0.7, 0, 0), 'shinFR': (0.6, 0, 0), 'legBL': (0.3, 0, 0.7), 'legBR': (0.3, 0, -0.7), '$rot': (0, 0, 0.12), '$pos': P(0, -0.13, 0), **_wings(-0.55, 0.3, 0.3)}
    return dict(
        attack=[(0, {}), (0.42, rear, 'out'), (0.6, bite, 'in'), (0.75, {**bite, 'jaw': (0, 0, 0)}), (1, {})],
        shoot=[(0, {}), (0.4, rear, 'out'), (0.58, breath, 'in'), (0.82, {**breath, 'head': (-0.1, 0.15, 0)}), (1, {})],
        cast=[(0, {}), (0.35, roar, 'out'), (0.7, {**roar, 'head': (-0.4, 0.15, 0)}), (1, {})],
        cheer=[(0, {}), (0.25, roar, 'out'), (0.5, {**roar, **_wings(-0.1)}), (0.75, roar), (1, {})],
        hit=[(0, {}), (0.28, {'neck1': (-0.3, 0.25, 0), 'head': (-0.2, 0.2, 0.1), 'torso': (-0.05, 0, 0.06), '$pos': P(0, 0, -0.06), **_wings(0.35, 0.5)}, 'out'), (1, {})],
        death=[(0, {}), (0.22, {**roar, '$pos': P(0, 0.02, -0.03)}, 'out'), (1, flat, 'io')],
    )


def dragon_idle(A, m, H, w, br, look):
    A('torso', br * 0.02)
    A('neck1', br * 0.03, look * 0.08)
    A('head', -br * 0.03 + math.sin(w) * 0.03, look * 0.12)
    A('jaw', (math.sin(3 * w) * 0.5 + 0.5) * 0.08)
    for s, k in SIDES:
        A('wing' + s, 0, 0, k * (0.05 * br + 0.04 * math.sin(w)))
        A('tip' + s, 0, 0, k * 0.05 * math.sin(2 * w - 0.6))
    for i in range(1, 5):
        A('tail%d' % i, 0, math.sin(w * 2 - i * 0.8) * 0.09)


def dragon_walk(A, m, H, ph):
    s, c = math.sin(ph), math.cos(ph)
    quad_legs(A, m['stride'], s, c)
    A('torso', 0, s * 0.05, c * 0.02)
    A('neck1', math.sin(ph * 2) * 0.05, -s * 0.06)
    A('head', -math.sin(ph * 2) * 0.05)
    for sd, k in SIDES:
        A('wing' + sd, 0, 0, k * (0.1 + 0.1 * math.sin(ph * 2)))
    for i in range(1, 5):
        A('tail%d' % i, 0, math.sin(ph - i * 0.8) * 0.16)
    A('$pos', 0, (abs(math.sin(ph * 2)) - 0.5) * 0.015 * H)


# ---------------------------------------------------------------- serpent


def serpent_clips(m, H, biped):
    P = _pos(H, 0.4)
    coil = {'torso': (-0.35, 0, 0), 'neck1': (-0.45, 0, 0), 'head': (0.55, 0, 0), 'jaw': (0.25, 0, 0), '$pos': P(0, 0, -0.04)}
    strike = {'torso': (0.5, 0, 0), 'neck1': (0.12, 0, 0), 'head': (-0.6, 0, 0), 'jaw': (0.9, 0, 0), '$pos': P(0, 0.02, 0.1)}
    spit = {'torso': (0.15, 0, 0), 'neck1': (0.2, 0, 0), 'head': (-0.3, 0, 0), 'jaw': (0.8, 0, 0)}
    hiss = {'torso': (-0.15, 0.15, 0), 'neck1': (-0.1, 0.15, 0), 'head': (-0.1, -0.1, 0), 'jaw': (0.6, 0, 0), '$pos': P(0, 0.01, 0)}
    limp = {'torso': (0.8, 0.3, 0.4), 'neck1': (0.7, 0.2, 0.2), 'head': (0.1, 0.2, 0.5), 'jaw': (0.35, 0, 0), '$pos': P(0, -0.02, 0)}
    return dict(
        attack=[(0, {}), (0.45, coil, 'out'), (0.6, strike, 'in'), (0.72, {**strike, 'jaw': (0.1, 0, 0)}), (1, {})],
        shoot=[(0, {}), (0.4, coil, 'out'), (0.56, spit, 'in'), (0.72, spit), (1, {})],
        cast=[(0, {}), (0.35, hiss, 'out'), (0.7, {**hiss, 'torso': (-0.15, -0.2, 0), 'neck1': (-0.1, -0.15, 0)}), (1, {})],
        cheer=[(0, {}), (0.25, hiss, 'out'), (0.5, {**hiss, 'torso': (-0.15, -0.25, 0)}), (0.75, hiss), (1, {})],
        hit=[(0, {}), (0.28, {'torso': (-0.3, 0.2, 0.15), 'neck1': (-0.3, 0.1, 0), 'head': (-0.2, 0, 0.1), '$pos': P(0, 0, -0.04)}, 'out'), (1, {})],
        death=[(0, {}), (0.2, {**coil, 'jaw': (0.7, 0, 0)}, 'out'), (0.65, {'torso': (0.5, 0.3, 0.2), 'neck1': (0.3, 0, 0.2), 'jaw': (0.4, 0, 0)}, 'io'), (1, limp, 'in')],
    )


def serpent_idle(A, m, H, w, br, look):
    A('torso', br * 0.02, math.sin(w) * 0.06, math.sin(w) * 0.06)
    A('neck1', math.sin(w * 2 + 0.5) * 0.04, math.sin(w + 0.6) * 0.06, -math.sin(w) * 0.05)
    A('head', -math.sin(w * 2 + 0.5) * 0.05, look * 0.12)
    A('jaw', max(0.0, math.sin(w * 3)) ** 6 * 0.15)
    A('tail1', max(0.0, math.sin(w)) * 0.1, math.sin(w * 6) * 0.06)


def serpent_walk(A, m, H, ph):
    A('hips', 0, math.sin(ph) * 0.18, 0)
    A('torso', 0.12, math.sin(ph - 0.8) * 0.2, math.sin(ph) * 0.08)
    A('neck1', 0, math.sin(ph - 1.5) * 0.2, 0)
    A('head', -0.1, -math.sin(ph - 1.2) * 0.25)
    A('tail1', 0, math.sin(ph - 2.4) * 0.3)
    A('$pos', math.sin(ph) * 0.02 * H, 0, 0)


# ---------------------------------------------------------------- scorpion (legs from the spider)


def _tail(a, n=5):
    return {'tail%d' % i: (a, 0, 0) for i in range(1, n + 1)}


def _claws(out, up, pinch):
    p = {}
    for s, k in SIDES:
        p['claw' + s] = (-up, k * out, 0)
        p['pinch' + s] = (0, k * pinch, 0)
    return p


def scorpion_clips(m, H, spider):
    P = _pos(H, 0.45)
    keep = {n: [(k[0], _keep(k[1], 'abdomen', 'head', 'leg1', 'shin1'), *k[2:]) for k in c] for n, c in spider.items()}
    wind = {**_tail(-0.14), **_claws(0.35, 0.3, 0.4), 'hips': (-0.1, 0, 0), '$pos': P(0, 0.01, -0.05)}
    sting = {**_tail(0.24), **_claws(-0.1, 0.1, -0.1), 'hips': (0.12, 0, 0), '$pos': P(0, -0.01, 0.07)}
    threat = {**_tail(-0.08), **_claws(0.4, 0.6, 0.5), 'hips': (-0.18, 0, 0), '$pos': P(0, 0.02, 0)}
    keep['attack'] = [(0, {}), (0.45, wind, 'out'), (0.6, sting, 'in'), (0.74, sting), (1, {})]
    keep['shoot'] = [(0, {}), (0.4, wind, 'out'), (0.55, {**sting, '$pos': P(0, 0, 0.02)}, 'in'), (1, {})]
    keep['cast'] = [(0, {}), (0.35, threat, 'out'), (0.7, {**threat, **_claws(0.5, 0.65, -0.1)}), (1, {})]
    keep['cheer'] = [(0, {}), (0.25, threat, 'out'), (0.5, {**threat, **_claws(0.2, 0.3, -0.1)}), (0.75, threat), (1, {})]
    keep['death'] = _with(keep['death'], lambda i, t: _tail(-0.2))
    last = keep['death'][-1]
    keep['death'][-1] = (last[0], {**{b: v for b, v in last[1].items() if b != '$rot'}, **_tail(0.12), **_claws(0.3, -0.1, 0.3), '$pos': P(0, -0.07, 0), '$rot': (0, 0, 0.18)}, *last[2:])
    return keep


def scorpion_extra_idle(A, w, br):
    for i in range(1, 6):
        A('tail%d' % i, math.sin(w * 2 - i * 0.5) * 0.025, math.sin(w - i * 0.4) * 0.03)
    for s, k in SIDES:
        A('claw' + s, -br * 0.04, k * math.sin(w + (0 if k > 0 else 1.5)) * 0.08)
        A('pinch' + s, 0, k * max(0.0, math.sin(w * 2 + (0 if k > 0 else 2))) ** 4 * 0.3)


# ---------------------------------------------------------------- floater


def floater_clips(m, H, biped):
    P = _pos(H, 0.8)
    shut = {'lidT': (0.7, 0, 0), 'lidB': (-0.5, 0, 0)}
    wide = {'lidT': (-0.25, 0, 0), 'lidB': (0.2, 0, 0)}
    hang = lambda a: {'tail%d' % i: (a, 0, 0) for i in range(1, 9)}
    return dict(
        attack=[(0, {}), (0.42, {'head': (-0.35, 0, 0), '$pos': P(0, 0.05, -0.08), **shut, **hang(-0.2)}, 'out'), (0.6, {'head': (0.3, 0, 0), '$pos': P(0, -0.06, 0.16), **wide, **hang(0.5)}, 'in'), (0.74, {'head': (0.2, 0, 0), '$pos': P(0, -0.04, 0.13), **wide, **hang(0.3)}), (1, {})],
        shoot=[(0, {}), (0.42, {'head': (-0.15, 0, 0), '$pos': P(0, 0.03, -0.03), **shut}, 'out'), (0.55, {'head': (0.05, 0, 0), '$pos': P(0, 0.02, -0.05), **wide}, 'in'), (0.8, {**wide, '$pos': P(0, 0.02, -0.03)}), (1, {})],
        cast=[(0, {}), (0.4, {'head': (-0.2, 0, 0.12), '$pos': P(0, 0.07, 0), **wide, **hang(-0.3)}, 'out'), (0.7, {'head': (-0.1, 0, -0.12), '$pos': P(0, 0.07, 0), **wide, **hang(0.2)}), (1, {})],
        cheer=[(0, {}), (0.25, {'head': (-0.2, 0, 0.3), '$pos': P(0, 0.08, 0), **hang(0.3)}, 'out'), (0.5, {'head': (0, 0, -0.3), '$pos': P(0, 0.01, 0), **shut}), (0.75, {'head': (-0.2, 0, 0.2), '$pos': P(0, 0.07, 0), **hang(0.3)}), (1, {})],
        hit=[(0, {}), (0.28, {'head': (-0.45, 0.2, 0.15), '$pos': P(0, 0.02, -0.1), **shut, **hang(0.5)}, 'out'), (1, {})],
        death=[(0, {}), (0.2, {'head': (-0.4, 0, 0), '$pos': P(0, 0.06, -0.04), **wide}, 'out'), (0.7, {'head': (0.5, 0.2, 0.4), '$pos': P(0, -m.get('drop', 0.26), 0), 'lidT': (0.4, 0, 0), **hang(-0.7)}, 'in'), (1, {'head': (0.65, 0.3, 0.7), '$pos': P(0, -m.get('drop', 0.26) * 1.05, 0), 'lidT': (0.6, 0, 0), 'lidB': (-0.3, 0, 0), **hang(-0.8)})],
    )


def floater_idle(A, m, H, w, br, look):
    A('head', math.sin(w) * 0.05, look * 0.2, math.sin(w + 1) * 0.04)
    A('$pos', 0, math.sin(w * 2) * 0.022 * H)
    blink = max(0.0, math.sin(w * 2 + 0.8)) ** 24
    A('lidT', blink * 0.75)
    A('lidB', -blink * 0.5)
    for i in range(1, 9):
        A('tail%d' % i, math.sin(w * 2 + i * 1.3) * 0.12, 0, math.sin(w * 2 + i * 2.1) * 0.12)


def floater_walk(A, m, H, ph):
    A('head', 0.18, math.sin(ph) * 0.06, math.sin(ph) * 0.05)
    A('$pos', 0, math.sin(ph * 2) * 0.015 * H)
    for i in range(1, 9):
        A('tail%d' % i, 0.35 + math.sin(ph * 2 + i) * 0.1)


# ---------------------------------------------------------------- blob


def blob_clips(m, H, biped):
    P = _pos(H, 0.4)
    lobes = lambda a, b=0.0: {'lobe1': (a, 0, 0), 'lobe2': (-a, 0, 0), 'lobe3': (0, 0, -a), 'lobe4': (0, 0, a), 'core': (b, 0, 0)}
    return dict(
        attack=[(0, {}), (0.42, {'torso': (-0.3, 0, 0), 'head': (-0.35, 0, 0), '$pos': P(0, 0, -0.05), **lobes(-0.1)}, 'out'), (0.6, {'torso': (0.45, 0, 0), 'head': (0.6, 0, 0), '$pos': P(0, 0, 0.09), **lobes(0.2)}, 'in'), (0.76, {'torso': (0.35, 0, 0), 'head': (0.4, 0, 0), '$pos': P(0, 0, 0.07)}), (1, {})],
        shoot=[(0, {}), (0.4, {'torso': (-0.25, 0, 0), 'head': (-0.4, 0, 0)}, 'out'), (0.56, {'torso': (0.2, 0, 0), 'head': (0.45, 0, 0), '$pos': P(0, 0, 0.03)}, 'in'), (1, {})],
        cast=[(0, {}), (0.3, {'torso': (0, 0.3, 0.12), 'head': (0, 0.3, 0.15), **lobes(0.15)}, 'out'), (0.65, {'torso': (0, -0.3, -0.12), 'head': (0, -0.3, -0.15), **lobes(-0.1)}), (1, {})],
        cheer=[(0, {}), (0.2, {'torso': (0, 0, 0.18), 'head': (0, 0, 0.2), '$pos': P(0, 0.05, 0)}, 'out'), (0.4, {**lobes(0.15)}, 'in'), (0.6, {'torso': (0, 0, -0.18), 'head': (0, 0, -0.2), '$pos': P(0, 0.05, 0)}, 'out'), (0.8, {**lobes(0.15)}, 'in'), (1, {})],
        hit=[(0, {}), (0.25, {'torso': (-0.3, 0.1, 0.1), 'head': (-0.45, 0, 0.1), '$pos': P(0, 0, -0.04)}, 'out'), (0.6, {'torso': (0.12, 0, 0), 'head': (0.18, 0, 0)}), (1, {})],
        death=[(0, {}), (0.2, {'torso': (-0.2, 0, 0.1), 'head': (-0.35, 0, 0.1), '$pos': P(0, 0.03, 0)}, 'out'), (1, {'torso': (0.4, 0.2, 0.3), 'head': (0.7, 0, 0.4), '$pos': P(0, -0.16, 0), **lobes(0.35)}, 'io')],
    )


def blob_idle(A, m, H, w, br, look):
    for i, b in enumerate(('torso', 'head')):
        A(b, math.sin(w * 3 - i * 0.8) * 0.035, look * 0.05, math.sin(w * 2 - i * 0.8) * 0.045)
    for i in range(1, 5):
        a = math.sin(w * 2 + i * 1.5) * 0.05
        A('lobe%d' % i, a if i < 3 else 0, 0, a if i > 2 else 0)
    A('core', 0, math.sin(w) * 0.25, 0)


def blob_walk(A, m, H, ph):
    A('torso', 0.12 + math.sin(ph) * 0.14, 0, math.sin(ph) * 0.03)
    A('head', 0.1 + math.sin(ph - 0.9) * 0.18)
    for i in range(1, 5):
        a = math.sin(ph + i) * 0.1
        A('lobe%d' % i, a if i < 3 else 0, 0, a if i > 2 else 0)
    A('$pos', 0, max(0.0, math.sin(ph)) * 0.02 * H, math.sin(ph) * 0.02 * H)


# ---------------------------------------------------------------- flyer


def _beat(a):
    p = {}
    for s, k in SIDES:
        p['wing' + s] = (0, 0, k * a)
        p['tip' + s] = (0, 0, k * a * 0.7)
    return p


def flyer_clips(m, H, biped):
    P = _pos(H, 0.8)
    legs = lambda a, b=0.4: {'legL': (a, 0, 0), 'legR': (a, 0, 0), 'shinL': (b, 0, 0), 'shinR': (b, 0, 0)}
    rear = {**_beat(0.7), **legs(-0.2), 'hips': (-0.35, 0, 0), 'head': (0.2, 0, 0), '$pos': P(0, 0.08, -0.08)}
    dive = {**_beat(-0.5), **legs(-1.1, 0.2), 'hips': (0.25, 0, 0), 'head': (-0.3, 0, 0), 'jaw': (0.6, 0, 0), '$pos': P(0, -0.06, 0.14)}
    call = {**_beat(0.5), 'hips': (-0.15, 0, 0), 'head': (-0.35, 0, 0), 'jaw': (0.7, 0, 0), '$pos': P(0, 0.05, 0)}
    if m.get('rider'):  # someone in the saddle: the lance goes back, then in
        rear.update({'torso': (0.05, -0.35, 0), 'armR': (0.5, 0, 0), 'foreR': (-0.3, 0, 0)})
        dive.update({'torso': (0.3, 0.3, 0), 'armR': (-0.45, 0, 0), 'foreR': (0.45, 0, 0)})
        call.update({'armR': (-1.1, 0, 0)})
    fall = {**_beat(-0.7), **legs(0.5, 0.8), 'hips': (0.9, 0.2, 0.3), 'head': (0.4, 0.3, 0), 'jaw': (0.3, 0, 0), 'armL': (0.3, 0, 0.4), 'armR': (0.3, 0, -0.4), '$pos': P(0, -m.get('drop', 0.2), 0)}
    return dict(
        attack=[(0, {}), (0.42, rear, 'out'), (0.6, dive, 'in'), (0.74, dive), (1, {})],
        shoot=[(0, {}), (0.4, rear, 'out'), (0.56, {**dive, '$pos': P(0, 0.02, 0.04)}, 'in'), (0.75, dive), (1, {})],
        cast=[(0, {}), (0.35, call, 'out'), (0.55, {**call, **_beat(-0.3)}), (0.75, call), (1, {})],
        cheer=[(0, {}), (0.2, call, 'out'), (0.4, {**call, **_beat(-0.5), '$pos': P(0, 0, 0)}), (0.6, call), (0.8, {**call, **_beat(-0.5)}), (1, {})],
        hit=[(0, {}), (0.28, {**_beat(0.5), 'hips': (-0.4, 0.2, 0.15), 'head': (-0.3, 0, 0), '$pos': P(0, 0.02, -0.1)}, 'out'), (1, {})],
        death=[(0, {}), (0.2, {**call, 'hips': (-0.4, 0, 0)}, 'out'), (0.7, {**fall, **_beat(0.4)}, 'in'), (1, fall, 'io')],
    )


def flyer_idle(A, m, H, w, br, look):
    f = 4 if m.get('flutter') else 2  # wing beats in a loop: small wings beat faster
    for s, k in SIDES:
        A('wing' + s, 0, 0, k * math.sin(w * f) * 0.42)
        A('tip' + s, 0, 0, k * math.sin(w * f - 0.9) * 0.35)
        A('leg' + s, math.sin(w * 2 + k) * 0.08)
        A('arm' + s, br * 0.05, 0, k * br * 0.04)
    A('head', math.sin(w) * 0.05, look * 0.15)
    A('jaw', (0.5 + 0.5 * math.sin(3 * w)) * 0.1)
    for i in (1, 2, 3):
        A('tail%d' % i, math.sin(w * 2 - i) * 0.08, math.sin(w - i) * 0.08)
    A('$pos', 0, -math.sin(w * f - 0.6) * 0.022 * H)


def flyer_walk(A, m, H, ph):
    for s, k in SIDES:
        A('wing' + s, 0, 0, k * math.sin(ph * 2) * 0.5)
        A('tip' + s, 0, 0, k * math.sin(ph * 2 - 0.9) * 0.4)
        A('leg' + s, 0.35)
    A('hips', 0.2)
    A('head', -0.15)
    for i in (1, 2, 3):
        A('tail%d' % i, 0.1, math.sin(ph - i) * 0.12)
    A('$pos', 0, -math.sin(ph * 2 - 0.6) * 0.03 * H)


# ---------------------------------------------------------------- kraken


def _arms(root, tip, side=0.0):
    """Each arm turns up (root) and curls (tip) about its own axis, away from the body."""
    p = {}
    for i in range(8):
        a = (i + 0.5) / 8 * 2 * math.pi
        x, z = -math.cos(a), math.sin(a)  # the axis that lifts an arm lying along (sin a, cos a)
        f = 1.0 if math.cos(a) > 0 else 0.45
        p['tent%d' % (i + 1)] = (x * root * f, side, z * root * f)
        p['curl%d' % (i + 1)] = (x * tip * f, side, z * tip * f)
    return p


def kraken_clips(m, H, biped):
    P = _pos(H, 0.8)
    up = {**_arms(0.75, 0.6), 'head': (-0.25, 0, 0), '$pos': P(0, 0.03, -0.05)}
    slam = {**_arms(-0.08, -0.2), 'head': (0.35, 0, 0), '$pos': P(0, -0.02, 0.08)}
    return dict(
        attack=[(0, {}), (0.45, up, 'out'), (0.62, slam, 'in'), (0.78, slam), (1, {})],
        shoot=[(0, {}), (0.4, {**_arms(0.2, 0.4), 'head': (-0.3, 0, 0)}, 'out'), (0.56, {**_arms(0.05, 0), 'head': (0.3, 0, 0), '$pos': P(0, 0, 0.04)}, 'in'), (1, {})],
        cast=[(0, {}), (0.35, {**_arms(0.6, 0.7, 0.15), 'head': (-0.15, 0.2, 0)}, 'out'), (0.7, {**_arms(0.65, 0.4, -0.15), 'head': (-0.15, -0.2, 0)}), (1, {})],
        cheer=[(0, {}), (0.25, up, 'out'), (0.5, {**_arms(0.3, 0.1, 0.2)}), (0.75, up), (1, {})],
        hit=[(0, {}), (0.28, {**_arms(0.25, 0.4), 'head': (-0.3, 0.15, 0.1), '$pos': P(0, 0, -0.06)}, 'out'), (1, {})],
        death=[(0, {}), (0.2, up, 'out'), (1, {**_arms(-0.03, 0.1, 0.12), 'head': (0.95, 0.2, 0.35), '$pos': P(0, -0.05, 0)}, 'io')],
    )


def kraken_idle(A, m, H, w, br, look):
    A('head', br * 0.03, look * 0.08, math.sin(w) * 0.04)
    for i in range(8):
        a = (i + 0.5) / 8 * 2 * math.pi
        t = 0.07 + 0.09 * math.sin(w * 2 + i * 1.7)
        c = 0.16 * math.sin(w * 2 + i * 1.7 - 1)
        A('tent%d' % (i + 1), -math.cos(a) * max(0, t), math.sin(w + i) * 0.05, math.sin(a) * max(0, t))
        A('curl%d' % (i + 1), -math.cos(a) * c, math.sin(w + i * 1.3) * 0.1, math.sin(a) * c)


def kraken_walk(A, m, H, ph):
    A('head', 0.1, 0, math.sin(ph) * 0.05)
    for i in range(8):
        a = (i + 0.5) / 8 * 2 * math.pi
        t = max(0.0, math.sin(ph + i * math.pi)) * 0.3
        A('tent%d' % (i + 1), -math.cos(a) * t, math.cos(ph + i * math.pi) * 0.12, math.sin(a) * t)
        A('curl%d' % (i + 1), -math.cos(a) * t, 0, math.sin(a) * t)
    A('$pos', 0, math.sin(ph * 2) * 0.01 * H)


# ---------------------------------------------------------------- extra heads, folded wings, a tail on two legs

NECKS = ('B', 'C', 'D', 'E', 'F', 'G')


def extras_clips(clips, plan):
    """More heads follow the first a little out of step."""
    out = {}
    for name, keys in clips.items():
        new = []
        for k in keys:
            pose, more = k[1], {}
            for i, n in enumerate(NECKS):
                f = (0.75, 1.15, 0.9, 1.05, 0.7, 1.1)[i]
                for src, dst in (('head', 'head' + n), ('neck1', 'neck' + n), ('jaw', 'jaw' + n)):
                    if src in pose:
                        v = pose[src]
                        more[dst] = (v[0] * f, v[1] + (0.12 if i % 2 else -0.12), v[2])
            if plan == 'biped' and name in ('attack', 'cast', 'cheer') and pose:
                for s, q in SIDES:
                    more['wing' + s] = (0, 0, q * 0.4)
                more['jaw'] = (0.4, 0, 0)
            new.append((k[0], {**more, **pose}, *k[2:]))
        out[name] = new
    return out


def extras_idle(pose, A, w, br, plan):
    for i, n in enumerate(NECKS):
        ph = 1.3 * (i + 1)
        A('neck' + n, math.sin(w * 2 + ph) * 0.05, math.sin(w + ph) * 0.09, math.sin(w + ph * 2) * 0.05)
        A('head' + n, math.sin(w + ph) * 0.06, math.sin(w + ph + 1) * 0.15)
        A('jaw' + n, max(0.0, math.sin(w * 2 + ph)) ** 4 * 0.3)
    if plan == 'biped':
        for s, k in SIDES:
            A('wing' + s, 0, 0, k * (0.05 * br + 0.05 * math.sin(w)))
            A('tip' + s, 0, 0, k * 0.06 * math.sin(2 * w - 0.6))
        for i in (1, 2, 3):
            A('tail%d' % i, 0, math.sin(w * 2 - i * 0.8) * 0.13)
        A('jaw', max(0.0, math.sin(w * 2)) ** 4 * 0.1)


def extras_walk(pose, A, ph, plan):
    for i, n in enumerate(NECKS):
        A('neck' + n, math.sin(ph * 2 + i) * 0.05, math.sin(ph + i) * 0.08)
        A('head' + n, -math.sin(ph * 2 + i) * 0.05)
    if plan == 'biped':
        for s, k in SIDES:
            A('wing' + s, 0, 0, k * (0.08 + 0.08 * math.sin(ph * 2)))
        for i in (1, 2, 3):
            A('tail%d' % i, 0, math.sin(ph - i * 0.8) * 0.16)


PLANS = {
    'legless': (legless_clips, legless_idle, legless_walk),
    'centaur': (centaur_clips, centaur_idle, centaur_walk),
    'dragon': (dragon_clips, dragon_idle, dragon_walk),
    'serpent': (serpent_clips, serpent_idle, serpent_walk),
    'floater': (floater_clips, floater_idle, floater_walk),
    'blob': (blob_clips, blob_idle, blob_walk),
    'flyer': (flyer_clips, flyer_idle, flyer_walk),
    'kraken': (kraken_clips, kraken_idle, kraken_walk),
}
