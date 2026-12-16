"""Shared anatomy: the biped skeleton, a fused body, heads, hands, boots and the miniature's base.

All sizes are in game units; a human hero is about 0.8 tall with feet at y = 0.
"""

import math

from . import kit
from .kit import add, ball, limb, lathe, tube, ring, lerp, mul, smoothstep
from .mats import paint


def arm_dir(pitch, splay, side):
    """Direction of a hanging arm: pitch < 0 swings it forward, splay lifts it out sideways."""
    return (math.sin(splay * side), -math.cos(splay) * math.cos(pitch), -math.cos(splay) * math.sin(pitch))


def biped(fig, s):
    """Creates the standard biped bones and returns the joints.

    s: hipY hipW kneeY ankleY waistY shoulderY shoulderW neckY headY upper fore
       armR armL foreR foreL = (pitch, splay) of each arm segment
       hunch (shoulders and head forward), stance (feet apart), crouch (knees forward), cape = (top, z)
    """
    h = s.get('hunch', 0)
    st = s.get('stance', 0)
    cr = s.get('crouch', 0)
    J = {}
    J['hip'] = (0, s['hipY'], 0)
    J['waist'] = (0, s['waistY'], h * 0.35)
    J['chest'] = (0, (s['waistY'] + s['shoulderY']) / 2, h * 0.65)
    J['neck'] = (0, s['neckY'], h)
    J['head'] = (0, s['headY'], h * 1.1)
    for side, k in (('L', 1), ('R', -1)):
        sh = (k * s['shoulderW'], s['shoulderY'], h * 0.85)
        el = add(sh, mul(arm_dir(*s['arm' + side], k), s['upper']))
        ha = add(el, mul(arm_dir(*s['fore' + side], k), s['fore']))
        J['shoulder' + side], J['elbow' + side], J['hand' + side] = sh, el, ha
        J['hip' + side] = (k * s['hipW'], s['hipY'] - 0.01, 0)
        J['knee' + side] = (k * (s['hipW'] + st * 0.5), s['kneeY'], 0.012 + cr)
        J['ankle' + side] = (k * (s['hipW'] + st), s['ankleY'], 0)
    fig.bone('hips', None, J['hip'], J['waist'])
    fig.bone('torso', 'hips', J['waist'], J['neck'])
    fig.bone('head', 'torso', J['neck'], add(J['head'], (0, 0.06, 0)))
    for side in ('L', 'R'):
        fig.bone('arm' + side, 'torso', J['shoulder' + side], J['elbow' + side])
        fig.bone('fore' + side, 'arm' + side, J['elbow' + side], J['hand' + side])
        d = kit.norm(kit.sub(J['hand' + side], J['elbow' + side]))
        fig.bone('item' + side, 'fore' + side, J['hand' + side], add(J['hand' + side], mul(d, 0.04)))
        fig.bone('leg' + side, 'hips', J['hip' + side], J['knee' + side])
        fig.bone('shin' + side, 'leg' + side, J['knee' + side], J['ankle' + side])
    if 'cape' in s:
        top, z = s['cape']
        J['capeTop'] = (0, top, z + h * 0.8)
        J['capeMid'] = (0, top * 0.55, z + h * 0.4 - 0.02)
        fig.bone('cape1', 'torso', J['capeTop'], J['capeMid'])
        fig.bone('cape2', 'cape1', J['capeMid'], add(J['capeMid'], (0, -0.12, 0)))
    return J


# ---------------------------------------------------------------- weights for cloth


def skirt_weights(J, leg_share=0.55, top=None):
    top = J['hip'][1] if top is None else top

    def fn(p):
        t = max(0.0, min(1.0, (top - p[1]) / max(0.05, top - J['ankleL'][1]))) * leg_share
        if t <= 0:
            return {'hips': 1}
        sl = smoothstep(-0.035, 0.035, p[0])
        return {'hips': 1 - t, 'legL': t * sl, 'legR': t * (1 - sl)}

    return fn


def robe_weights(J, leg_share=0.45):
    sk = skirt_weights(J, leg_share)

    def fn(p):
        if p[1] >= J['waist'][1]:
            return {'torso': 1}
        if p[1] >= J['hip'][1]:
            a = smoothstep(J['hip'][1], J['waist'][1], p[1])
            return {'torso': a, 'hips': 1 - a}
        return sk(p)

    return fn


def cape_weights(J):
    top = J['capeTop'][1]
    mid = J['capeMid'][1]

    def fn(p):
        if p[1] > top - 0.02:
            return {'torso': 1}
        a = smoothstep(top - 0.02, top - 0.08, p[1])
        c = smoothstep(mid + 0.06, mid - 0.06, p[1])
        return {'torso': 1 - a, 'cape1': a * (1 - c), 'cape2': a * c}

    return fn


# ---------------------------------------------------------------- body


def mannequin(skin, J, o=None):
    """Adds a whole bare body to a Skin: pelvis, belly, chest, neck, arms, legs.
    Covers what clothes leave bare, and gives clothes something to sit on.

    o: chest, belly, hips = width factors; arm, leg = limb radius; muscle = 0..1; depth = front-to-back factor
    """
    o = {**dict(chest=1.0, belly=1.0, hips=1.0, arm=0.03, leg=0.044, muscle=0.5, depth=0.8, neck=0.03, parts=('torso', 'arms', 'legs')), **(o or {})}
    sw = J['shoulderL'][0]
    hw = J['hipL'][0]
    mz = o['muscle']
    if 'torso' in o['parts']:
        hip, waist, chest, neck = J['hip'], J['waist'], J['chest'], J['neck']
        skin.add(ball(add(hip, (0, -0.005, 0)), hw * 2.1 * o['hips'], sq=(1, 0.8, o['depth']), name='pelvis'), 'hips')
        skin.add(ball(lerp(hip, waist, 0.75), sw * 0.78 * o['belly'], sq=(1, 0.95, o['depth'] * (0.9 + 0.25 * (o['belly'] - 1))), name='belly'), 'torso')
        ch = (J['shoulderL'][1] - waist[1])
        skin.add(ball(add(chest, (0, ch * 0.12, 0.004)), sw * 0.98 * o['chest'], sq=(1, ch / (sw * 1.25), o['depth'] * 0.92), name='chest'), 'torso')
        # shoulders line and neck
        skin.add(limb(add(J['shoulderL'], (-0.01, 0.0, 0)), add(J['shoulderR'], (0.01, 0.0, 0)), o['arm'] * 1.15, o['arm'] * 1.15, bulge=o['arm'] * 0.5, at=0.5, name='yoke'), 'torso')
        skin.add(limb(add(neck, (0, -0.03, -0.005)), add(neck, (0, 0.03, 0.0)), o['neck'], o['neck'] * 0.9, name='neck'), 'torso')
    if 'arms' in o['parts']:
        for side in ('L', 'R'):
            sh, el, ha = J['shoulder' + side], J['elbow' + side], J['hand' + side]
            r = o['arm']
            skin.add(ball(sh, r * (1.25 + 0.3 * mz), name='deltoid'), 'arm' + side)
            skin.add(limb(sh, el, r * 1.05, r * 0.85, bulge=r * 0.35 * mz, at=0.45, name='upperarm'), 'arm' + side)
            skin.add(limb(el, ha, r * 0.9, r * 0.66, bulge=r * 0.3 * mz, at=0.3, name='forearm'), 'fore' + side)
    if 'legs' in o['parts']:
        for side in ('L', 'R'):
            hp, kn, an = J['hip' + side], J['knee' + side], J['ankle' + side]
            r = o['leg']
            skin.add(limb(add(hp, (0, 0.01, 0)), kn, r * 1.08, r * 0.78, bulge=r * 0.25 * mz, at=0.35, name='thigh'), 'leg' + side)
            skin.add(limb(kn, an, r * 0.8, r * 0.55, bulge=r * 0.3 * mz, at=0.3, hint=(0, 0, -1), name='calf'), 'shin' + side)


def fist(skin, J, side, r=0.026, bone=None):
    """A closed hand (holding something) on the item bone."""
    h = J['hand' + side]
    k = 1 if side == 'L' else -1
    bone = bone or 'item' + side
    skin.add(ball(h, r, sq=(0.92, 1.05, 1.1), name='fist'), bone)
    skin.add(ball(add(h, (-k * r * 0.5, r * 0.25, r * 0.55)), r * 0.42, name='thumb'), bone)
    for i in range(4):  # knuckles
        skin.add(ball(add(h, (k * r * 0.55, r * (0.55 - i * 0.36), r * 0.5)), r * 0.3, name='knuckle'), bone)


def open_hand(skin, J, side, r=0.024, bone=None):
    """A relaxed open hand: the fingers lie together, the thumb stands a little apart."""
    h = J['hand' + side]
    k = 1 if side == 'L' else -1
    bone = bone or 'item' + side
    d = kit.norm(kit.sub(h, J['elbow' + side]))
    skin.add(ball(add(h, mul(d, r * 0.3)), r, sq=(0.55, 1.1, 1.0), name='palm'), bone)
    for i in range(4):
        z = (i - 1.5) * r * 0.42
        a = add(h, add(mul(d, r * 0.8), (0, 0, z)))
        tip = add(a, add(mul(d, r * (0.95 - abs(i - 1.3) * 0.12)), (-k * r * 0.12, 0, 0)))
        skin.add(limb(a, tip, r * 0.27, r * 0.22, name='finger'), bone)
    skin.add(limb(add(h, (0, 0, r * 0.7)), add(h, add(mul(d, r * 0.75), (-k * r * 0.25, 0, r * 1.15))), r * 0.27, r * 0.2, name='thumb'), bone)


def boot(J, side, length=0.06, w=0.034, h=0.03, cuff=0.0):
    """A shoe or boot as one fused shape (add it to the figure with its own material, bone 'shin' + side)."""
    an = J['ankle' + side]
    y = h * 0.5
    parts = [
        limb((an[0], y, an[2] - length * 0.25), (an[0], y * 0.85, an[2] + length * 0.75), w * 0.95, w * 0.8, sq=h / w * 0.95, hint=(0, 1, 0), name='sole'),
        limb((an[0], y, an[2]), (an[0], an[1] + 0.02 + cuff, an[2]), w * 0.85, w * 0.9, name='ankle'),
    ]
    o = kit.fuse(parts, voxel=0.004, relax=2, name='boot' + side)
    kit.flatten(o, (an[0], 0, an[2]), 0.2, (0, 1, 0), 1.0) if False else None
    # keep the sole on the ground
    a = kit.coords(o)
    a[:, 2] = a[:, 2].clip(min=0.0)
    kit.set_coords(o, a)
    return o


# ---------------------------------------------------------------- head


def head(fig, J, mat, o=None, bone='head'):
    """A sculpted head as its own Skin. Returns (skin, centre, radius).

    o: r      head radius (0.07 for a human)
       jaw    jaw width      chin   chin size     nose  nose length    nose_w  nose width
       brow   brow ridge     cheek  cheekbones    ears  'round' | 'point' | 'bat' | None
       ear    ear size       mouth  0..1 depth of the mouth line      snout  pushes the lower face forward
       eyes   colour of the eyes ('#rrggbb'), eye_glow = emission strength, eye_r = size factor
       brows  eyebrow colour or None
       age    0 smooth and young … 1 gaunt and lined (how deep the sockets, cheek hollows and folds are carved)
    """
    o = {**dict(r=0.07, jaw=1.0, chin=1.0, nose=1.0, nose_w=1.0, brow=1.0, cheek=1.0, ears='round', ear=1.0, mouth=0.6, snout=0.0, eyes='#16110d', eye_glow=0.0, eye_r=1.0, brows=None, age=0.5, voxel=None, skull=(0.9, 1.0, 0.98)), **(o or {})}
    r = o['r']
    c = J['head']
    sn = o['snout'] * r

    def P(x, y, z):
        return (c[0] + x * r, c[1] + y * r, c[2] + z * r)

    s = fig.skin('head', mat, voxel=o['voxel'] or max(0.0022, r * 0.04), relax=3, detail=2.6, weight_passes=0)
    s.add(ball(P(0, 0.08, -0.05), r, sq=o['skull'], name='cranium'), bone)
    s.add(ball(P(0, -0.42, 0.2 + o['snout'] * 0.5), r, sq=(0.62 * o['jaw'], 0.52, 0.68), rot=(0.2, 0, 0), name='jaw'), bone)
    s.add(ball(P(0, -0.8, 0.5 + o['snout'] * 0.8), r * 0.22 * o['chin'], sq=(1.3, 0.9, 1), name='chin'), bone)
    for k in (-1, 1):
        s.add(ball(P(k * 0.5, -0.14, 0.6), r * 0.25 * o['cheek'], name='cheek'), bone)
        s.add(ball(P(k * 0.34, -0.55, 0.52 + o['snout'] * 0.6), r * 0.26 * o['jaw'], name='jowl'), bone)
    s.add(tube([P(-0.58, 0.2, 0.7), P(-0.3, 0.27, 0.88), P(0, 0.24, 0.93), P(0.3, 0.27, 0.88), P(0.58, 0.2, 0.7)], r * 0.12 * o['brow'], seg=8, name='brow'), bone)
    nl = o['nose']
    s.add(limb(P(0, 0.18, 0.9), P(0, -0.16, 0.98 + 0.16 * nl + o['snout'] * 0.4), r * 0.08 * o['nose_w'], r * 0.12 * o['nose_w'], name='nose'), bone)
    for k in (-1, 1):
        s.add(ball(P(k * 0.1 * o['nose_w'], -0.2, 0.92 + 0.08 * nl + o['snout'] * 0.4), r * 0.075 * o['nose_w'], name='nostril'), bone)
    # lips
    mz = 0.86 + o['snout'] * 0.9
    s.add(tube([P(-0.26, -0.47, mz - 0.1), P(0, -0.44, mz + 0.03), P(0.26, -0.47, mz - 0.1)], [r * 0.03, r * 0.065, r * 0.03], seg=8, name='lip'), bone)
    s.add(tube([P(-0.22, -0.57, mz - 0.12), P(0, -0.58, mz), P(0.22, -0.57, mz - 0.12)], [r * 0.03, r * 0.07, r * 0.03], seg=8, name='lip'), bone)
    if o['ears']:
        e = o['ear']
        for k in (-1, 1):
            if o['ears'] == 'round':
                s.add(ball(P(k * 0.9, -0.03, -0.05), r * 0.24 * e, sq=(0.4, 1.05, 0.7), rot=(0, k * 0.3, k * 0.12), name='ear'), bone)
            else:
                long = 1.5 if o['ears'] == 'bat' else 1.0
                tip = P(k * (1.15 + 0.75 * e * long), 0.25 + 0.3 * e, -0.35)
                s.add(tube([P(k * 0.82, -0.1, 0.0), P(k * (1.0 + 0.3 * e * long), 0.08, -0.12), tip], [r * 0.2 * e, r * 0.17 * e, r * 0.03], sq=0.32, seg=10, hint=(0, 1, 0), name='ear'), bone)

    age = o['age']

    def carve(obj):
        for k in (-1, 1):
            kit.inflate(obj, P(k * 0.36, 0.04, 0.84), r * 0.24, -r * (0.045 + 0.05 * age))  # eye sockets
            kit.inflate(obj, P(k * 0.62, -0.42, 0.5), r * 0.3, -r * 0.045 * age * (2 - o['cheek']))  # hollow of the cheek
            kit.crease(obj, P(k * 0.14, -0.26, 0.98 + 0.06 * nl + o['snout'] * 0.4), P(k * 0.36, -0.44, mz - 0.08), r * 0.07, r * 0.026 * age)  # nose-to-mouth fold
            if o['ears'] in ('point', 'bat'):
                pass
        kit.crease(obj, P(-0.3, -0.51, mz - 0.1), P(0.3, -0.51, mz - 0.1), r * 0.06, r * 0.05 * o['mouth'])  # mouth
        kit.crease(obj, P(-0.05, -0.3, mz + 0.06), P(0.05, -0.3, mz + 0.06), r * 0.05, r * 0.012)  # under the nose

    s.then(carve)
    eye = paint(o['eyes'], 'glow' if o['eye_glow'] else 'gem', emit=o['eye_glow'], edge=0.0, wash=0.0, vary=0.0)
    for k in (-1, 1):
        fig.add(ball(P(k * 0.36, 0.045, 0.8), r * 0.125 * o['eye_r'], sub=2, name='eye'), eye, bone, detail=1.5)
        if o['brows']:
            fig.add(tube([P(k * 0.16, 0.28, 0.93), P(k * 0.36, 0.34, 0.88), P(k * 0.58, 0.27, 0.72)], [r * 0.05, r * 0.06, r * 0.03], seg=6, name='eyebrow'), paint(o['brows'], 'fur', grain=0.6), bone)
    return s, c, r


# ---------------------------------------------------------------- base


def plinth(fig, kind='monster', color=None):
    """The miniature's base: flagstones in a metal rim. Heroes get their class colour as a band on the rim.
    Only the faces that can be seen are built."""
    import random

    R = fig.base_r
    H = 0.06
    rim_col = {'hero': 'bronze', 'companion': 'bronze', 'boss': 'blackiron', 'monster': 'blackiron'}[kind]
    rim = lathe([(R * 0.9, -0.006), (R * 0.905, -0.001), (R * 0.935, 0.001), (R * 0.965, -H * 0.2), (R * 0.99, -H * 0.55), (R, -H * 0.8), (R, -H)], seg=56, name='rim')
    kit.subdiv(rim, 1)
    fig.add(rim, paint(rim_col, 'metal', grain=0.5), 'base', detail=1.3, uv=0.5)
    if color:
        band = lathe([(R * 0.972, -H * 0.3), (R * 0.997, -H * 0.36), (R * 1.006, -H * 0.5), (R * 1.006, -H * 0.66), (R * 0.997, -H * 0.72)], seg=56, name='band')
        fig.add(band, paint(color, 'paint', edge=0.35, wash=0.5), 'base', detail=1.2, uv=0.5)
    top = lathe([(0, 0.0), (R * 0.3, 0.0), (R * 0.6, 0.0), (R * 0.905, -0.003)], seg=48, name='flags')
    kit.subdiv(top, 4)
    rnd = random.Random(sum(ord(ch) for ch in fig.name))
    for _ in range(6):
        a = rnd.uniform(0, math.pi * 2)
        d = rnd.uniform(-R * 0.6, R * 0.6)
        nx, nz = math.cos(a), math.sin(a)
        t0, t1 = sorted((rnd.uniform(-1, 1), rnd.uniform(-1, 1)))
        p0 = (nx * d - nz * R * t0, 0, nz * d + nx * R * t0)
        p1 = (nx * d - nz * R * t1, 0, nz * d + nx * R * t1)
        kit.crease(top, p0, p1, 0.006, 0.004)
    kit.noise_displace(top, 0.0015, 0.02, seed=3)
    fig.add(top, paint('#55504b' if kind != 'boss' else '#3f393d', 'stone', wash=0.9, edge=0.45), 'base', detail=0.5, uv=0.4)
