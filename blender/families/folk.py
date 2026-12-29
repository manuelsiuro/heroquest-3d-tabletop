"""People of every kind, put together step by step: a body, a head, clothes, gear.

    f = Folk('mudcreek_goblin', 0.56, skin='#6d8a45', pose='guard', legs=0.85)
    f.body(arm=0.024, leg=0.03, feet='bare')
    f.head(ears='bat', nose=1.6, eyes='#ffd23a', eye_glow=2)
    f.loincloth('#5a3c24')
    f.hold('R', hafted.club())
    f.done()
"""

import math
import random

from lib import kit, surface
from lib.anatomy import biped, boot, cape_weights, fist, head as human_head, open_hand, plinth, robe_weights, skirt_weights
from lib.figure import Figure
from lib.kit import add, ball, box, lathe, lerp, limb, mul, ring, sheet, tube
from lib.mats import paint

from . import heads, humanoid as hu, serpent
from .quadruped import tufts
from .shapes import band, chain, cut_gem, dim, hold as put, rivets, spike

HALF = math.pi / 2

# (pitch, splay) of upper arm and forearm; attack, cast; the rotation of what each hand holds
POSES = dict(
    guard=dict(armR=(-0.25, 0.42), foreR=(-1.0, 0.15), armL=(-0.3, 0.5), foreL=(-1.0, -0.05), attack='slash'),
    staff=dict(armR=(-0.5, 0.42), foreR=(-1.0, 0.2), armL=(-0.35, 0.5), foreL=(-1.35, 0.2), attack='thrust', cast='staff'),
    hang=dict(armR=(-0.1, 0.32), foreR=(-0.35, 0.12), armL=(-0.1, 0.32), foreL=(-0.35, 0.12), attack='slam'),
    claws=dict(armR=(-0.35, 0.6), foreR=(-1.15, 0.25), armL=(-0.35, 0.6), foreL=(-1.15, 0.25), attack='claw'),
    reach=dict(armR=(-1.0, 0.35), foreR=(-1.35, 0.1), armL=(-0.8, 0.4), foreL=(-1.2, 0.1), attack='claw'),
    bow=dict(armL=(-1.05, 0.42), foreL=(-1.35, 0.12), armR=(-0.35, 0.45), foreR=(-1.25, 0.1), attack='slash', shoot='bow'),
    hurl=dict(armR=(-2.2, 0.5), foreR=(-2.75, 0.1), armL=(-0.3, 0.5), foreL=(-0.8, 0.2), attack='overhead'),
    lift=dict(armR=(-2.45, 0.45), foreR=(-2.75, -0.35), armL=(-2.45, 0.45), foreL=(-2.75, -0.35), attack='slam'),
    dual=dict(armR=(-0.3, 0.5), foreR=(-1.0, 0.3), armL=(-0.3, 0.5), foreL=(-1.0, 0.3), attack='sweep'),
    pray=dict(armR=(-0.6, 0.3), foreR=(-1.55, -0.45), armL=(-0.6, 0.3), foreL=(-1.55, -0.45), attack='slam'),
)


class Folk:
    def __init__(self, name, size=0.8, base=0.3, skin='#b98a63', kind='skin', pose='guard', lower='legs', tall=None, tris=8000, boss=False, motion=None, flare='#ffb347', skin_kw=None, upper=None, base_kind='monster', base_color=None, lift=0.0, tex=1024, **st):
        """size: height to the crown. lower: legs, or none (a tail, a robe that ends in air). tall: the figure's height
        with hat and staff. st: anatomy.biped's joints and humanoid.stand's factors. upper: not used; the recipes that
        pass a longer upper arm were built and shipped without it."""
        p = POSES[pose]
        anims = {n: v for n, v in p.items() if isinstance(v, str)}
        if lower != 'legs':
            anims['plan'] = 'legless'
        self.fig = Figure(name, height=tall or size * 1.05, base_r=base, tris=tris, tex=tex, boss=boss, motion={**dict(cadence=1.9 - size * 0.5, stride=0.42, heavy=max(0.0, min(0.7, (size - 0.75) * 1.6)), armSwing=0.18, lean=0.05, flare=flare), **anims, **(motion or {})})
        s = hu.stand(size, **{**{n: v for n, v in p.items() if not isinstance(v, str)}, **st})
        for n in ('hipY', 'waistY', 'shoulderY', 'neckY', 'headY'):
            s[n] += lift
        if 'cape' in st:
            s['cape'] = st['cape']
        self.k = size / 0.8
        self.st = s
        self.J = biped(self.fig, s) if lower == 'legs' else hu.upper(self.fig, s)
        if 'ankleL' not in self.J:  # cloth weights ask for them
            for q, side in ((1, 'L'), (-1, 'R')):
                self.J['knee' + side], self.J['ankle' + side] = (q * 0.05, 0.2, 0), (q * 0.05, 0.03, 0)
        self.lower = lower
        self.skin = paint(skin, kind, **{**dict(wash=0.8, edge=0.4), **(skin_kw or {})}) if isinstance(skin, str) else skin
        self.rnd = random.Random(sum(map(ord, name)))
        self.sw = self.J['shoulderL'][0]
        self.arm_r = 0.034 * self.k
        self.leg_r = 0.046 * self.k
        self.fig.socket('itemL' if pose != 'bow' else 'itemR', add(self.J['handL'], (0, 0.05 * self.k, 0.02)))
        plinth(self.fig, base_kind, base_color)

    def done(self):
        self.fig.finish()

    # ---------------------------------------------------------------- flesh

    def body(self, arm=1.0, leg=1.0, chest=1.0, belly=0.85, muscle=0.8, neck=1.0, depth=0.8, hands=('fist', 'open'), feet='bare', hand=1.0, gut=0.0, mat=None, dress=None, detail=1.8, hips=1.0, toes=None, legs=True):
        """The bare body as one skin. arm, leg: thickness factors. gut: a pot belly. feet: bare, claw, hoof, none.
        dress(o, tree): sculpts or strews things on the finished hide. legs=False: trousers or plate cover them."""
        fig, J, k = self.fig, self.J, self.k
        ar = self.arm_r = 0.034 * k * arm
        lr = self.leg_r = 0.046 * k * leg
        mat = mat or self.skin
        t = fig.skin('trunk', mat, voxel=0.0058 * k ** 0.7, detail=detail)
        hu.bare_torso(t, J, arm=ar, chest=chest, belly=belly, muscle=muscle, neck=0.034 * k * neck, depth=depth)
        sw = self.sw
        if gut:
            w = J['waist']
            t.add(ball(add(w, (0, sw * 0.12, sw * 0.38 * gut)), sw * (0.8 + 0.25 * gut), sq=(1.05, 0.9, 0.9)), 'torso')
            t.add(ball(add(w, (0, -sw * 0.35, sw * 0.3 * gut)), sw * (0.75 + 0.2 * gut), sq=(1.05, 0.7, 0.85)), 'hips')
            navel = add(w, (0, sw * 0.05, sw * (0.38 * gut + (0.8 + 0.25 * gut) * 0.9)))
            t.then(lambda o: kit.inflate(o, navel, sw * 0.12, -sw * 0.09))
        if self.lower == 'legs' and legs:
            for s, q in (('L', 1), ('R', -1)):
                hp, kn, an = J['hip' + s], J['knee' + s], J['ankle' + s]
                t.add(ball(add(hp, (-q * lr * 0.1, lr * 0.2, -lr * 0.25)), lr * 1.15 * hips), 'hips')
                if feet == 'hoof':  # a goat's leg: thigh forward, hock back
                    hk = lerp(kn, an, 0.55)
                    kn2, hk = add(kn, (0, 0.02 * k, 0.02 * k)), (hk[0], hk[1], hk[2] - 0.045 * k)
                    t.add(limb(add(hp, (0, 0.01, 0)), kn2, lr * 1.3, lr * 0.8, bulge=lr * 0.25), 'leg' + s)
                    t.add(limb(kn2, hk, lr * 0.75, lr * 0.45), 'shin' + s)
                    t.add(limb(hk, (an[0], 0.035 * k, an[2] - 0.005), lr * 0.45, lr * 0.42), 'shin' + s)
                    fig.add(lathe([(0, 0.045), (0.021, 0.042), (0.026, 0.022), (0.033, 0.0), (0, 0)], c=(0, 0, 0), seg=18, sq=1.2), self.hoof if hasattr(self, 'hoof') else paint('#2a1f18', 'bone', edge=0.6), 'shin' + s, detail=0.8)
                    kit.transform(fig.parts[-1]['obj'], at=(an[0], 0, an[2]), scale=k * leg ** 0.3)
                    continue
                t.add(limb(add(hp, (0, 0.01, 0)), kn, lr * 1.12, lr * 0.8, bulge=lr * 0.25 * muscle, at=0.35), 'leg' + s)
                t.add(ball(add(kn, (0, 0, lr * 0.12)), lr * 0.8), 'shin' + s)
                t.add(limb(kn, an, lr * 0.8, lr * 0.52, bulge=lr * 0.32 * muscle, at=0.3, hint=(0, 0, -1)), 'shin' + s)
                if feet in ('bare', 'claw', 'web'):
                    self._foot(t, s, q, an, lr, feet, toes or (3 if feet != 'bare' else 4))
        for side, h in zip('RL', hands):
            r = ar * 0.92 * hand
            if h == 'fist':
                fist(t, J, side, r)
            elif h == 'open':
                open_hand(t, J, side, r)
            elif h == 'claw':
                self._claw_hand(t, side, r * 1.05)
        if dress:
            t.then(lambda o: dress(o, surface.bvh(o)))
        return t

    def hands(self, right='fist', left='open', r=1.0, neck=1.0, arm=0.8):
        """What a robe leaves bare: hands, wrists and neck."""
        J, k = self.J, self.k
        self.arm_r = 0.034 * k * arm
        t = self.fig.skin('hands', self.skin, voxel=0.0032 * k ** 0.5, detail=1.1)
        n = J['neck']
        t.add(limb(add(n, (0, -0.05 * k, -0.004)), add(J['head'], (0, -0.02 * k, -0.006)), 0.034 * k * neck, 0.03 * k * neck), 'torso')
        for side, h in (('R', right), ('L', left)):
            t.add(limb(lerp(J['elbow' + side], J['hand' + side], 0.45), J['hand' + side], self.arm_r * 0.85, self.arm_r * 0.62), 'fore' + side)
            q = 0.027 * k * r
            if h == 'claw':
                self._claw_hand(t, side, q)
            elif h:
                (fist if h == 'fist' else open_hand)(t, J, side, q)

    def sleeves(self, color, kind='cloth', to=0.6, r=1.0, puff=0.0):
        """Close sleeves over arms that hands() left out: from the shoulder to a share of the forearm."""
        J, a = self.J, 0.04 * self.k * r
        t = self.fig.skin('sleeves', paint(color, kind, wash=0.95, edge=0.5) if isinstance(color, str) else color, voxel=0.005 * self.k ** 0.5, detail=1.1)
        for side in 'LR':
            sh, el, ha = J['shoulder' + side], J['elbow' + side], J['hand' + side]
            cuff = lerp(el, ha, to)
            t.add(ball(sh, a * 1.2), 'arm' + side)
            t.add(limb(sh, el, a * 1.12, a * 0.95, bulge=a * puff), 'arm' + side)
            t.add(ball(el, a * 0.97), 'fore' + side)
            t.add(limb(el, cuff, a * 0.95, a * 0.8), 'fore' + side)
            t.add(kit.aim(ring((0, 0, 0), a * 0.8, a * 0.16, seg=20), kit.norm(kit.sub(ha, el)), cuff), 'fore' + side)

    def _foot(self, t, s, q, an, lr, feet, toes):
        L, w = lr * (1.7 if feet != 'web' else 2.2), lr * (0.75 if feet != 'web' else 1.0)
        y = lr * 0.36
        t.add(limb((an[0], y, an[2] - lr * 0.35), (an[0] + q * lr * 0.12, y * 0.9, an[2] + L * 0.75), w * 0.85, w * 0.85, sq=0.55, hint=(0, 1, 0)), 'shin' + s)
        nails = []
        for i in range(toes):
            f = i / (toes - 1) - 0.5
            c = (an[0] + q * lr * 0.14 + f * w * (1.8 if feet != 'web' else 2.6), y * 0.75, an[2] + L * (1.0 - 0.35 * f * f))
            r = w * (0.3 if feet == 'bare' else 0.36) * (1.25 if (f * q < -0.4 and feet == 'bare') else 1)
            t.add(limb((c[0] * 0.5 + an[0] * 0.5, y * 0.8, an[2] + L * 0.5), c, r, r * 0.95), 'shin' + s)
            if feet != 'bare':
                nails.append(tube([add(c, (0, r * 0.3, r * 0.4)), add(c, (f * r, r * 0.35, r * 1.6)), add(c, (f * r * 1.6, -r * 0.55, r * 2.6))], [r * 0.6, r * 0.45, 0.0006], seg=6))
        if feet == 'web':
            t.add(limb((an[0], y * 0.5, an[2] + L * 0.6), (an[0] + q * lr * 0.12, y * 0.45, an[2] + L * 0.95), w * 0.9, w * 1.35, sq=0.2, hint=(0, 1, 0)), 'shin' + s)
        if nails:
            self.fig.add(kit.join(nails, 'claws'), paint(getattr(self, 'claw', '#1a1512'), 'bone', edge=0.7), 'shin' + s, detail=0.8)

    def _claw_hand(self, t, side, r):
        """Spread fingers ending in claws."""
        J = self.J
        h, q = J['hand' + side], 1 if side == 'L' else -1
        d = kit.norm(kit.sub(h, J['elbow' + side]))
        palm = add(h, mul(d, r * 0.4))
        t.add(ball(palm, r * 0.95, sq=(0.7, 1.05, 1.0)), 'item' + side)
        tips = []
        v = kit.norm(kit.F(kit.V(d).cross(kit.V((1, 0, 0)))))
        for i in range(4):
            f = i / 3 - 0.5 if i < 3 else 0
            root = add(palm, add(mul(d, r * 0.5), mul(v, f * r * 1.7))) if i < 3 else add(palm, mul(v, -r * 0.7 if q else r))
            dd = kit.norm(add(d, add(mul(v, f * 1.1), (-q * 0.15, 0, 0)))) if i < 3 else kit.norm(add(mul(d, 0.5), add(mul(v, -0.8), (-q * 0.7, 0, 0))))
            m, e = add(root, mul(dd, r * 1.0)), add(root, add(mul(dd, r * 1.8), (-q * r * 0.35, -r * 0.25, 0)))
            t.add(tube([root, m, e], [r * 0.36, r * 0.31, r * 0.25], seg=8), 'item' + side)
            c = kit.norm(kit.sub(e, m))
            tips.append(tube([e, add(e, mul(c, r * 0.75)), add(e, add(mul(c, r * 1.35), (-q * r * 0.35, -r * 0.3, 0)))], [r * 0.27, r * 0.19, 0.0006], seg=6))
        self.fig.add(kit.join(tips, 'claws'), paint(getattr(self, 'claw', '#1a1512'), 'bone', edge=0.7), 'item' + side, detail=0.9)

    # ---------------------------------------------------------------- heads and hair

    def head(self, r=None, bone='head', at=None, mat=None, **o):
        """A person's face (anatomy.head); afterwards self.P(x, y, z) gives points round it in head radii."""
        r = r or 0.066 * self.k ** 0.75
        J = {**self.J, 'head': at} if at else self.J
        o = {**dict(r=r, age=0.5, eyes='#16110d', ears='round'), **o}
        self.r, self.P, self.hb = r, hu.on_head(J, r), bone
        if o['ears'] in ('point', 'bat'):
            self.ears(mat or self.skin, o.get('ear', 1.0), droop=0.35 if o['ears'] == 'bat' else 0.0, big=1.5 if o['ears'] == 'bat' else 1.0)
            o['ears'] = None
        human_head(self.fig, J, mat or self.skin, o, bone=bone)
        return self.P

    def ears(self, mat, size=1.0, droop=0.0, big=1.0):
        """Pointed, cupped ears that stand out and back."""
        P, s = self.P, size * big
        for k in (-1, 1):
            tip = (0.86 + 1.0 * s, 0.35 + (0.55 - droop) * s, -0.35 - 0.35 * s)

            def fn(u, v, k=k):
                w = (0.3 + 0.06 * big) * s ** 0.6 * (math.sin(min(1, 0.32 + v * 1.1) * math.pi) ** 0.75 if v < 0.98 else 0.02) + 0.01
                x = (u - 0.5) * 2
                c = lerp((0.82, -0.02, 0.0), tip, v)
                return P(k * (c[0] - 0.12 * (1 - x * x) * (1 - v)), c[1] + x * w + 0.1 * math.sin(v * math.pi) * s * (1 - 2 * droop), c[2] - 0.16 * (1 - x * x) * s ** 0.5 * (1 - v * 0.6))
            self.fig.add(sheet(fn, 12, 14, self.r * 0.075), mat, self.hb, detail=1.3)

    def muzzle(self, r=None, pitch=0.12, at=(0, 0, 0), mat=None, **o):
        """A beast's head on a person's neck."""
        r = r or 0.058 * self.k ** 0.75
        c = add(self.J['head'], at)
        self.fig.bone('jaw', 'head', add(c, (0, -r * 0.4, r * 0.2)), add(c, (0, -r * 0.8, r * 1.6)))
        self.r, self.hb = r, 'head'
        self.P = heads.beast_head(self.fig, c, r, mat or self.skin, pitch=pitch, **o)
        return self.P

    def second_head(self, dx=0.1):
        """Two necks for two heads: moves the first head aside and makes headB. Returns both centres."""
        J, k = self.J, self.k
        n, h = J['neck'], J['head']
        a, b = add(h, (dx * k, 0, 0)), add(h, (-dx * k, -0.012 * k, 0.01 * k))
        d = next(x for x in self.fig.rig.defs if x[0] == 'head')
        d[2], d[3] = add(n, (dx * 0.6 * k, 0, 0)), add(a, (0, 0.06, 0))
        self.fig.bone('headB', 'torso', add(n, (-dx * 0.6 * k, 0, 0)), add(b, (0, 0.06, 0)))
        return a, b

    def necks(self, t, centres, r=0.034):
        for c, bone in zip(centres, ('head', 'headB')):
            t.add(limb(add(self.J['neck'], (c[0] * 0.55, -0.045 * self.k, -0.008)), add(c, (0, -0.02, -0.01)), r * self.k * 1.25, r * self.k), 'torso')

    def _hair(self, o, color, detail=1.5, grain=0.7, bone=None):
        self.fig.add(o, paint(color, 'fur', grain=grain, edge=0.5, vary=0.08) if isinstance(color, str) else color, bone or self.hb, detail=detail)

    def hair(self, color, style='long', length=1.0, wind=0.0, cap=True, n=17, seed=3):
        """long, short, tied, topknot, mohawk, wild, locks (matted, down the back)."""
        P, r, rnd = self.P, self.r, random.Random(seed)
        out = [ball(P(0, 0.4, -0.24), r * 0.97, sq=(0.98, 0.84, 0.98))] if cap and style not in ('topknot', 'mohawk') else []
        if style in ('long', 'short', 'locks'):
            for i in range(n):
                a = (i / (n - 1) - 0.5) * 3.6
                x, z = math.sin(a), -math.cos(a)
                L = length * (1.0 if style != 'short' else 0.42)
                e = rnd.uniform(0, 0.5) * L
                w = wind * (0.5 + 0.5 * rnd.random())
                out.append(tube([P(x * 0.72, 0.78, z * 0.62 - 0.1), P(x * 1.0, 0.1, z - 0.1 - w * 0.15), P(x * 0.97 + w * 0.5, 0.1 - 0.95 * L, z * 1.12 - 0.12 - w * 0.5), P(x * 0.82 + w * 1.5, 0.1 - 1.95 * L - e + w * 1.1, z * 1.35 - 0.1 - w * 0.9)], [r * 0.2, r * 0.24, r * (0.19 if style != 'locks' else 0.24), r * 0.015], seg=7, samples=4))
        elif style == 'tied':
            for i in range(9):
                a = (i / 8 - 0.5) * 2.6
                out.append(tube([P(math.sin(a) * 0.72, 0.62, 0.6 * math.cos(a) + 0.1), P(math.sin(a) * 0.6, 1.0, -0.4), P(0, 0.72, -1.12)], r * 0.16, seg=7))
            out.append(ball(P(0, 0.7, -1.2), r * 0.27))
            for i in range(5):
                f = (i - 2) * 0.12
                out.append(tube([P(0, 0.72, -1.2), P(f + wind * 0.4, 0.5, -1.75), P(f * 1.8 + wind, -0.5 * length, -1.85), P(f * 2 + wind * 1.4, -1.6 * length - rnd.uniform(0, 0.4), -1.6)], [r * 0.16, r * 0.24, r * 0.2, r * 0.012], seg=7))
        elif style == 'topknot':
            out = [ball(P(0, 0.92, -0.25), r * 0.36, sq=(1.2, 0.7, 1.2)), ball(P(0, 1.22, -0.35), r * 0.2)]
            for i in range(7):
                a = i / 7 * 6.28
                out.append(tube([P(0, 1.2, -0.35), P(math.cos(a) * 0.18, 1.75, -0.6 + math.sin(a) * 0.18), P(math.cos(a) * 0.35, 1.3 - 0.4 * length, -1.25 + math.sin(a) * 0.2), P(math.cos(a) * 0.3, 0.5 - 1.0 * length, -1.45)], [r * 0.14, r * 0.17, r * 0.13, r * 0.01], seg=6))
        elif style == 'mohawk':
            out = [tube([P(rnd.uniform(-0.1, 0.1), 0.6 - 0.75 * max(0, i - 4) * 0.22, 0.62 - i * 0.2), P(0, 1.35 - 0.12 * abs(i - 3), 0.62 - i * 0.24), P(rnd.uniform(-0.1, 0.1), 1.75 * length - 0.22 * abs(i - 3), 0.35 - i * 0.33)], [r * 0.2, r * 0.16, r * 0.01], seg=7) for i in range(9)]
        elif style == 'wild':
            for i in range(30):
                a, b = rnd.uniform(-2.2, 2.2), rnd.uniform(0.1, 1.2)
                d = (math.sin(a) * math.cos(b), math.sin(b), -math.cos(a) * math.cos(b) - 0.1)
                L = length * rnd.uniform(0.5, 1.0)
                out.append(tube([P(*mul(d, 0.8)), P(*add(mul(d, 1.1 + 0.3 * L), (0, 0.05, 0))), P(*add(mul(d, 1.2 + 0.75 * L), (0, -0.35 * L, -0.1)))], [r * 0.2, r * 0.16, r * 0.012], seg=6))
        self._hair(kit.fuse(out, voxel=max(0.0032, r * 0.052), relax=1), color)

    def beard(self, color, length=1.0, braids=0, width=1.0, seed=4):
        P, r, rnd = self.P, self.r, random.Random(seed)
        out = []
        for i in range(13):
            x = (i - 6) / 6 * 0.82 * width
            z = 0.92 - 0.55 * x * x
            L = length * (1 - 0.4 * abs(x)) * rnd.uniform(0.85, 1.15)
            out.append(tube([P(x, -0.38 - 0.15 * (1 - abs(x)), z), P(x * 1.02, -0.75, z + 0.12), P(x * 0.85, -0.8 - 0.7 * L, z + 0.1), P(x * 0.55, -0.8 - 1.4 * L, z - 0.05)], [r * 0.15, r * 0.2, r * 0.16, r * 0.012], seg=7))
        for k in (-1, 1):
            out.append(tube([P(0, -0.33, 1.06), P(k * 0.3, -0.42, 1.02), P(k * 0.55, -0.75, 0.85), P(k * 0.6, -1.0 - 0.3 * length, 0.75)], [r * 0.09, r * 0.13, r * 0.1, r * 0.01], seg=7))
        self._hair(kit.fuse(out, voxel=max(0.0032, r * 0.052), relax=1), color)
        for i in range(braids):
            x = (i - (braids - 1) / 2) * 0.5
            y = -0.9 - 0.9 * length
            self._hair(kit.join([ball(P(x, y - j * 0.24, 0.85 - 0.02 * j), r * (0.2 - 0.018 * j), sq=(1, 0.8, 0.9), sub=2) for j in range(5)], 'braid'), color, detail=0.7)
            self.fig.add(ring(P(x, y - 1.15, 0.76), r * 0.13, r * 0.05, seg=12, rseg=6), paint('bronze', 'metal'), self.hb, detail=0.3)

    def tusks(self, up=1.0, color='#e6dcb8', r=1.0, x=0.36):
        P, h = self.P, self.r
        for k in (-1, 1):
            self.fig.add(tube([P(k * x, -0.6, 0.86), P(k * (x + 0.07), -0.6 + 0.3 * up, 1.06), P(k * (x + 0.1), -0.6 + 0.62 * up, 1.0)], [h * 0.13 * r, h * 0.1 * r, h * 0.01], seg=8), paint(color, 'bone'), self.hb, detail=1.0)

    def horns(self, style='imp', color='#2a2320', thick=0.2, **kw):
        heads.horns(self.fig, self.P, self.r, heads.HORNS[style] if isinstance(style, str) else style, thick, paint(color, 'bone', wash=0.9, edge=0.6) if isinstance(color, str) else color, bone=self.hb, **kw)

    def fins(self, color, size=1.0, crest=True):
        """Ribbed fins for ears, and one along the skull."""
        P, m = self.P, paint(color, 'skin', rough=0.35, edge=0.5)
        ribs = []
        for k in (-1, 1):
            fn = lambda u, v, k=k: P(k * (0.86 + v * size * (0.95 - 0.45 * abs(u - 0.45) - 0.12 * abs(math.sin(u * math.pi * 4)))), -0.35 + 0.75 * u + v * size * (u - 0.2) * 1.2, -0.05 - 0.55 * v * size)
            self.fig.add(sheet(fn, 16, 6, self.r * 0.06), m, self.hb, detail=0.9)
            ribs += [tube([fn(u, 0), fn(u, 0.5), fn(u, 1)], [self.r * 0.07, self.r * 0.05, self.r * 0.02], seg=5) for u in (0.0, 0.25, 0.5, 0.75, 1.0)]
        if crest:
            fn = lambda u, v: P(0, 0.05 + 0.95 * math.sin(0.35 + u * 2.3) + v * size * 0.55 * math.sin(u * math.pi) * (1 - 0.2 * abs(math.sin(u * 15))), 0.95 * math.cos(0.35 + u * 2.3) - v * 0.25)
            self.fig.add(sheet(fn, 20, 4, self.r * 0.07), m, self.hb, detail=0.8)
            ribs += [tube([fn(u, 0), fn(u, 1)], [self.r * 0.06, self.r * 0.02], seg=5) for u in (0.2, 0.35, 0.5, 0.65, 0.8)]
        self.fig.add(kit.join(ribs, 'ribs'), paint(dim(color, 0.6), 'skin'), self.hb, detail=0.5)

    def circlet(self, color='gold', points=0, rise=0.35, gem=None, y=0.42):
        P, r = self.P, self.r
        m = paint(color, 'metal', rough=0.3) if isinstance(color, str) else color
        self.fig.add(hu.circlet(P, r * 1.03, points=points, rise=rise, y=y) if points else ring(P(0, y, -0.06), r * 1.05, r * 0.06, sq=1.04, seg=36, flat=1.8), m, self.hb, detail=1.0)
        if gem:
            self.fig.add(ball(P(0, y + 0.08, 1.06), r * 0.16, sq=(0.8, 1.2, 0.6), sub=2), paint(gem, 'glow', emit=2.6), self.hb, detail=0.6)

    def hood(self, color, peak=0.0, open_=0.85, kind='cloth', trim=None, tatter=0.0, size=1.0, shoulders=0.5):
        """A hood round the head, open at the face, falling to the shoulders."""
        P, r, m = self.P, self.r, paint(color, kind, wash=0.95, edge=0.5) if isinstance(color, str) else color
        tears = [self.rnd.random() for _ in range(40)]

        def fn(u, v):
            op = open_ * kit.smoothstep(0.02, 0.32, v) * (1 - 0.35 * kit.smoothstep(0.65, 1.0, v))
            a = math.pi + (u - 0.5) * 2 * (math.pi - op)
            R = 1.26 * size * math.sin(min(1.0, v * 2.0 + 0.1) * HALF) * (1 - 0.1 * math.sin(kit.smoothstep(0.5, 0.85, v) * math.pi)) + shoulders * kit.smoothstep(0.72, 1.0, v)
            y = 1.36 * size - 2.55 * v - tatter * 0.5 * tears[int(u * 37)] * kit.smoothstep(0.85, 1.0, v)
            back = peak * kit.smoothstep(0.4, 0.0, v)
            return P(math.sin(a) * R, y + back * 0.35, math.cos(a) * R * 1.08 - 0.1 - back)
        self.fig.add(sheet(fn, 56, 26, r * 0.09, 'hood'), m, weights=lambda p, y=P(0, -0.75, 0)[1]: {self.hb: 1} if p[1] > y + 0.01 else {'torso': 1}, detail=1.6)
        if trim:
            for s in (0, 1):
                self.fig.add(tube([fn(s, i / 16) for i in range(17)], r * 0.06, seg=6, samples=2), paint(trim, 'metal', rough=0.35), self.hb, detail=0.6)
        return fn

    # ---------------------------------------------------------------- clothes

    def leather(self, color, **kw):
        return paint(color, 'leather', **{**dict(edge=0.5, vary=0.08, scale=2.2), **kw})

    def vest(self, color, kind='leather', w=1.0, long=0.25, trim=None, laces=None, scales=None, depth=0.82, collar=True, tatter=0.0, detail=1.6, studs=None, rows=9):
        """A sleeveless jerkin or cuirass over the chest. scales: colours of scales laid over it (baked)."""
        fig, J = self.fig, self.J
        sw = self.sw * w
        y0, y1, z = J['waist'][1], J['shoulderL'][1], J['chest'][2]
        h = y1 - y0
        prof = [(sw * 0.86, y0 - h * long), (sw * 0.8, y0), (sw * 0.95, y0 + h * 0.35), (sw * 1.03, y0 + h * 0.65), (sw * 0.95, y0 + h * 0.93), (sw * 0.6, y1 + h * 0.17)] + ([(sw * 0.44, y1 + h * 0.22)] if collar else [])
        prof = [(p[0], p[1]) for p in (kit.F(q) for q in kit._spline([kit.V((r, y, 0)) for r, y in prof], 4))]
        o = lathe(prof, c=(0, 0, z), seg=64, sq=depth)
        if tatter:
            tears = [self.rnd.random() for _ in range(50)]
            kit.deform(o, lambda p: (p[0], p[1] + tatter * tears[int((math.atan2(p[0], p[2]) / 6.284 + 0.5) * 48)] * kit.smoothstep(y0, y0 - h * long, p[1]), p[2]))
        kit.solidify(o, 0.009)
        m = paint(color, kind, **(dict(edge=0.55, vary=0.08, scale=2.2 if kind == 'leather' else 1.0) if kind != 'metal' else dict(rough=0.38))) if isinstance(color, str) else color
        w_ = lambda p: {'torso': 1} if p[1] > y0 - 0.01 else {'torso': 0.4, 'hips': 0.6}
        if scales:
            tree = surface.bvh(o)
            groups = [[] for _ in scales]
            n = int(20 * w)
            for row in range(rows):
                y = y1 + h * 0.08 - row * (h * (1.05 + long)) / rows
                for j in range(n):
                    a = (j + 0.5 * (row % 2)) / n * 2 * math.pi
                    hit = surface.cast(tree, (math.sin(a) * 0.6, y, z + math.cos(a) * 0.6), (-math.sin(a), 0, -math.cos(a)))
                    if hit:
                        groups[(row + j) % len(scales) if len(scales) < 3 else self.rnd.randrange(len(scales))].append(surface.scale_plate(hit[0], hit[1], (0, -1, 0), 6.6 * sw / n * 1.12, h * (1.05 + long) / rows * 1.5, 0.16))
            for g, c in zip(groups, scales):
                if g:
                    fig.add(kit.join(g, 'scales'), c if not isinstance(c, str) else paint(c, 'metal', rough=0.36), 'torso', detail=0)
        fig.add(o, m, weights=w_, detail=detail)
        at = lambda a, y, off=1.02: (math.sin(a) * _width(prof, y) * off, y, z + math.cos(a) * _width(prof, y) * off * depth)
        if trim:
            t = paint(trim, 'metal', rough=0.36) if isinstance(trim, str) else trim
            for y in (prof[0][1] + 0.004, prof[-1][1]):
                fig.add(tube([at(i / 40 * 2 * math.pi, y) for i in range(41)], 0.0055 * self.k, seg=6, samples=1), t, weights=w_, detail=0.7)
        if laces:
            out = []
            for i in range(5):
                y = y0 + h * (0.15 + 0.15 * i)
                out += [tube([at(-0.2, y), at(0, y + h * 0.06, 1.05), at(0.2, y + h * 0.13)], 0.0032, seg=5), tube([at(0.2, y), at(0, y + h * 0.06, 1.05), at(-0.2, y + h * 0.13)], 0.0032, seg=5)]
            fig.add(kit.join(out, 'laces'), self.leather(laces), 'torso', detail=0)
        if studs:
            fig.add(rivets([at(a / 14 * 2 * math.pi + (i % 2) * 0.22, y0 + h * (0.12 + 0.24 * i)) for a in range(14) for i in range(4)], 0.0062 * self.k), paint(studs, 'metal', rough=0.36), 'torso', detail=0)
        self.on_chest = at
        return at

    def belt(self, color='#3a2416', buckle='bronze', y=0.0, w=1.0, h=1.0, gem=None, bone='torso'):
        J, sw = self.J, self.sw * w
        yy, z = J['waist'][1] + y, J['chest'][2] * 0.4
        self.fig.add(ring((0, yy, z), sw * 0.84, 0.013 * self.k, sq=0.84, seg=36, flat=1.7 * h), self.leather(color) if isinstance(color, str) else color, bone, detail=0.9)
        front = (0, yy, z + sw * 0.84 * 0.84 + 0.011 * self.k)
        if buckle:
            self.fig.add(box(front, (0.045 * self.k, 0.04 * self.k * h, 0.012), bevel=0.006), paint(buckle, 'metal', rough=0.36) if isinstance(buckle, str) else buckle, bone, detail=0.6)
        if gem:
            self.fig.add(cut_gem(add(front, (0, 0, 0.007)), 0.017 * self.k, rot=(HALF, 0, 0)), paint(gem, 'glow', emit=1.8), bone, detail=0.5)
        return front

    def loincloth(self, color, kind='leather', long=0.2, tatter=0.5, w=1.0, folds=7, belt='#4a3220', wrap=True, detail=1.4, fur=None, y=0.0):
        """A ragged kilt round the hips (wrap), or only two flaps."""
        J, k = self.J, self.k
        y0, long = J['waist'][1] - 0.02 * k + y, long * k
        R = max(self.sw * 0.82, J['hipL'][0] + self.leg_r * 1.05) * w
        tears = [self.rnd.random() for _ in range(60)]
        m = paint(color, kind, **(dict(grain=0.8, edge=0.6, vary=0.1) if kind == 'fur' else dict(wash=0.95, edge=0.5, dirt=0.35, vary=0.08))) if isinstance(color, str) else color
        sk = skirt_weights(J, 0.6)

        def fn(u, v, a0=0.0, half=math.pi):
            a = a0 + (u - 0.5) * 2 * half
            t = v * (1 - tatter * tears[int((a / 6.284 % 1.0) * 53)] * 0.6)
            r = R * (0.95 + 0.32 * t) * (1 + 0.05 * v * math.sin(a * folds))
            return (math.sin(a) * r, y0 - t * long, math.cos(a) * r * 0.92 + J['chest'][2] * 0.2)
        if wrap:
            self.fig.add(sheet(fn, 72, 14, 0.008 * k), m, weights=sk, detail=detail)
        else:
            for a0 in (0, math.pi):
                self.fig.add(sheet(lambda u, v, a0=a0: fn(u, v, a0, 0.5), 18, 14, 0.008 * k), m, weights=sk, detail=0.8 * detail)
        if fur:  # locks hanging over the edge
            spots = []
            for row in range(3):
                for i in range(26):
                    a = (i + 0.5 * (row % 2)) / 26 * 2 * math.pi
                    r = R * (1.0 + 0.1 * row)
                    p = (math.sin(a) * r, y0 - long * (0.05 + 0.3 * row), math.cos(a) * r * 0.92)
                    spots.append((p, add(p, (math.sin(a) * 0.022 * k, -long * self.rnd.uniform(0.35, 0.55), math.cos(a) * 0.022 * k))))
            self.fig.add(tufts(self.rnd, spots, 0.0165 * k), paint(fur, 'fur', grain=0.8, edge=0.6, vary=0.12), weights=sk, detail=1.5)
        if belt:
            self.fig.add(ring((0, y0 + 0.004, J['chest'][2] * 0.2), R * 0.97, 0.012 * k, sq=0.92, seg=36, flat=1.5), self.leather(belt) if isinstance(belt, str) else belt, 'hips', detail=0.7)
        return fn

    def robe(self, color, trim=None, under=None, open_front=0.0, sleeves=True, cuff=0.056, hang=0.07, flare=0.95, folds=10, tatter=0.0, hem=0.012, belt=None, sash=None, tabard=None, tab_trim=None, trim_kind='metal', width=1.0, weights=None, detail=2.1, seed=3, kind='cloth', flames=False, to=0.9):
        fig, J = self.fig, self.J
        m = paint(color, kind, wash=0.95, edge=0.5, dirt=0.15 + 0.2 * (tatter > 0)) if isinstance(color, str) else color
        t = None if not trim else paint(trim, trim_kind, **(dict(rough=0.34) if trim_kind == 'metal' else {})) if isinstance(trim, str) else trim
        w = weights or robe_weights(J)
        if under:
            hu.robe(fig, J, paint(under, 'cloth', edge=0.4) if isinstance(under, str) else under, hem=hem + 0.004, flare=flare * 0.85, folds=folds - 2, width=width * 0.94, weights=w, detail=1.2, seed=seed + 5, tatter=tatter * 0.6)
        fn = hu.robe(fig, J, m, hem=hem, flare=flare, folds=folds, fold_depth=0.075, tatter=tatter, seed=seed, open_front=open_front, weights=w, detail=detail, width=width)
        self.robe_fn, self.robe_w = fn, w
        if t:
            if not tatter:
                fig.add(tube([mul3(fn(i / 90, 0.985), 1.012) for i in range(91)], 0.0055 * self.k, seg=6, samples=1), t, weights=w, detail=1.1)
            if open_front:
                for u in (0, 1):
                    fig.add(tube([add(fn(u, v / 16 * (0.93 if tatter else 0.985)), (0, 0, 0.005)) for v in range(17)], 0.0052 * self.k, seg=6, samples=2), t, weights=w, detail=0.7)
            if flames:
                fig.add(hu.hem_flames(fn, n=20, h=0.13, r=0.0042), t, weights=w, detail=0)
        if tabard:
            hu.tabard(fig, J, paint(tabard, 'cloth', edge=0.55), w=0.13, trim=paint(tab_trim or trim or 'gold', 'metal', rough=0.34), base_fn=(lambda u, v: fn((u + 0.5) % 1.0, v)) if open_front else fn, weights=w)
        if sleeves:
            for s in 'LR':
                c = hu.sleeve(fig, J, s, m, r0=0.03 * self.k, r1=cuff * self.k, hang=hang * self.k, tatter=tatter, to=to, seed=seed + (s == 'L'))
                if t and not tatter:
                    fig.add(tube([c(i / 24, 1.0) for i in range(25)], 0.0045 * self.k, seg=6, samples=1), t, 'fore' + s, detail=0.6)
        if belt:
            self.belt(belt, gem=sash)
        return fn

    def mantle(self, color, r=0.115, drop=0.075, points=11, jag=0.022, trim=None, kind='cloth', gap=0.45, y=0.0, detail=1.2, fur=None):
        """A short cape over the shoulders, its edge cut to points."""
        J, k = self.J, self.k
        n = add(J['neck'], (0, y, 0))
        r *= self.sw / 0.115

        def fn(u, v):
            a = (u - 0.5) * 2 * (math.pi - gap) + math.pi
            R = 0.05 * k + r * v ** 0.8
            j = jag * k * abs(math.sin(u * math.pi * points)) * v ** 3
            return (math.sin(a) * R * 1.04, n[1] + 0.006 - drop * k * v ** 1.6 - j, n[2] * (1 - 0.3 * v) + math.cos(a) * R * 0.76)
        self.fig.add(sheet(fn, 66, 10, 0.009 * k), paint(color, kind, wash=0.95, edge=0.55) if isinstance(color, str) else color, 'torso', detail=detail)
        if trim:
            t = paint(trim, 'metal', rough=0.35) if isinstance(trim, str) else trim
            self.fig.add(tube([fn(i / 66, 1.0) for i in range(67)], 0.005 * k, seg=6, samples=1), t, 'torso', detail=0.8)
        if fur:
            spots = []
            for row in range(3):
                for i in range(24):
                    u = (i + 0.5 * (row % 2) + 0.25) / 24.5
                    p, q = fn(u, 0.25 + 0.28 * row), fn(u, min(1.4, 0.75 + 0.3 * row))
                    d = kit.norm((p[0], 0.25, p[2] - n[2]))
                    spots.append((p, add(q, mul(d, 0.02 * k))))
            self.fig.add(tufts(self.rnd, spots, 0.021 * k), paint(fur, 'fur', grain=0.8, edge=0.6, vary=0.14), 'torso', detail=2.0)
        return fn

    def cape(self, color, long=1.0, w=1.0, trim=None, tatter=0.0, kind='cloth', half=None, folds=5, fur=None, detail=1.5, clasp='bronze'):
        """Needs cape=(top, z) in the constructor. half: 'L' or 'R' drapes one shoulder only."""
        J, k, sw = self.J, self.k, self.sw * w
        top = J['neck'][1] + 0.012 * k
        end = top - (top - 0.045 * k) * long
        tears = [self.rnd.random() for _ in range(50)]

        def fn(u, v):
            x = (u - 0.5) * 2
            if half:
                x = (x * 0.5 + 0.5) * (1 if half == 'L' else -1)
            y = top - (top - end) * v * (1 - tatter * 0.35 * tears[int(u * 47)])
            sp = 0.75 + 0.45 * v
            wrap = (1 - kit.smoothstep(0.0, 0.35, v)) * abs(x) ** 2 * 0.085 * k
            fold = 0.014 * k * math.sin(x * folds * 2.2) * (0.25 + v)
            return (x * sw * 1.12 * sp, y - 0.03 * k * abs(x) ** 2 * (1 - v), J['chest'][2] - sw * 0.86 - 0.075 * k * v ** 1.2 + wrap + fold + 0.02 * k * (1 - v) * (v < 0.1))
        self.fig.add(sheet(fn, 40, 28, 0.008 * k, 'cape'), paint(color, kind, wash=0.95, edge=0.5, dirt=0.25) if isinstance(color, str) else color, weights=cape_weights(J), detail=detail)
        if trim:
            t = paint(trim, 'metal', rough=0.35) if isinstance(trim, str) else trim
            for pts in ([fn(i / 40, 0.995) for i in range(41)], [fn(0, i / 20) for i in range(21)], [fn(1, i / 20) for i in range(21)]):
                self.fig.add(tube(pts, 0.0045 * k, seg=6, samples=1), t, weights=cape_weights(J), detail=0.5)
        if fur:
            spots = []
            for i in range(30):
                a = (i / 29 - 0.5) * 5.0 + math.pi
                p = (math.sin(a) * sw * 0.66, top - 0.012 * k, J['neck'][2] * 0.8 + math.cos(a) * sw * 0.56)
                for row in range(2):
                    spots.append((add(p, (0, -0.012 * row * k, 0)), add(p, (math.sin(a) * 0.05 * k * (1 + row * 0.6), -(0.035 + 0.04 * row) * k, math.cos(a) * 0.05 * k * (1 + row * 0.6)))))
            self.fig.add(tufts(self.rnd, spots, 0.022 * k), paint(fur, 'fur', grain=0.8, edge=0.6, vary=0.14), 'torso', detail=2.0)
        if clasp:
            z = J['chest'][2] + sw * 0.72
            for q in (-1, 1):
                self.fig.add(ball((q * sw * 0.55, top - 0.035 * k, z * 0.92), 0.0155 * k, sq=(1, 1, 0.5)), paint(clasp, 'metal'), 'torso', detail=0.5)
            self.fig.add(chain([(-sw * 0.55, top - 0.035 * k, z * 0.92), (0, top - 0.055 * k, z * 1.08), (sw * 0.55, top - 0.035 * k, z * 0.92)], 0.02 * k, 0.013 * k, 0.0026 * k), paint(clasp, 'metal'), 'torso', detail=0.4)
        return fn

    def straps(self, color, cross=True, w=0.0135, studs=None):
        """Straps over the shoulders and across the chest, pressed onto a chest of the usual shape."""
        J, sw, k = self.J, self.sw, self.k
        y0, y1, z = J['waist'][1], J['shoulderL'][1], J['chest'][2]
        for q in ((-1, 1) if cross else (1,)):
            p = [(q * sw * 0.62, y1 + 0.028 * k, z), (q * sw * 0.55, y1 - 0.02 * k, z + sw * 0.72), (0, (y0 + y1) / 2 + 0.01 * k, z + sw * 0.96), (-q * sw * 0.62, y0 + 0.03 * k, z + sw * 0.62), (-q * sw * 0.86, y0 + 0.02 * k, z), (-q * sw * 0.4, y0 + 0.07 * k, z - sw * 0.76), (q * sw * 0.3, y1 - 0.04 * k, z - sw * 0.82), (q * sw * 0.62, y1 + 0.028 * k, z)]
            self.fig.add(tube(p, w * k, seg=8, sq=0.42), self.leather(color) if isinstance(color, str) else color, 'torso', detail=0.9)
        if studs:
            self.fig.add(lathe([(0, 0.011), (0.022, 0.008), (0.028, 0), (0, 0)], c=(0, 0, 0), rot=(HALF, 0, 0), seg=20), paint(studs, 'metal'), 'torso', detail=0.6)
            kit.transform(self.fig.parts[-1]['obj'], at=(0, (y0 + y1) / 2 + 0.01 * k, z + sw * 1.0), scale=k)

    def bracers(self, color, kind='metal', sides='LR', t=(0.3, 0.88), upper=False, trim=None, w=1.0):
        m = (paint(color, 'metal', rough=0.38) if kind == 'metal' else self.leather(color)) if isinstance(color, str) else color
        r = self.arm_r * w
        for s in sides:
            a, b = self.J['elbow' + s], self.J['hand' + s]
            self.fig.add(band(a, b, *t, r * 1.18, r * 0.95), m, 'fore' + s, detail=0.8)
            if trim:
                for q in t:
                    self.fig.add(band(a, b, q - 0.03, q + 0.03, r * 1.24, r * 1.08), paint(trim, 'metal', rough=0.36), 'fore' + s, detail=0.35)
            if upper:
                self.fig.add(band(self.J['shoulder' + s], a, 0.52, 0.66, r * 1.36, r * 1.3), m, 'arm' + s, detail=0.5)

    def boots(self, color='#3a2618', kind='leather', high=0.55, fold=None):
        """Boots to `high` of the shin (0: shoes)."""
        k, lr = self.k, self.leg_r
        m = (paint(color, 'metal', rough=0.42) if kind == 'metal' else self.leather(color)) if isinstance(color, str) else color
        for s in 'LR':
            self.fig.add(boot(self.J, s, length=0.062 * k, w=max(0.032 * k, lr * 0.85), h=0.034 * k, cuff=0.01), m, 'shin' + s, detail=0.9)
            if high:
                a, b = self.J['ankle' + s], self.J['knee' + s]
                self.fig.add(band(a, b, 0.0, high, lr * 0.8, lr * 1.05), m, 'shin' + s, detail=0.8)
                if fold:
                    self.fig.add(band(a, b, high - 0.1, high + 0.04, lr * 1.12, lr * 1.18), self.leather(fold), 'shin' + s, detail=0.4)

    def trousers(self, color, kind='cloth', w=1.0, to=0.9):
        """to: how far down the shin they reach."""
        J, lr = self.J, self.leg_r * w
        m = paint(color, kind, wash=0.9, dirt=0.3) if isinstance(color, str) else color
        t = self.fig.skin('trousers', m, voxel=0.006 * self.k ** 0.5, detail=1.2)
        t.add(limb(J['hip'], add(J['waist'], (0, -0.005, 0)), self.sw * 0.78, self.sw * 0.76, sq=0.84), 'hips')
        for s in 'LR':
            t.add(ball(J['hip' + s], lr * 1.3), 'hips')
            t.add(limb(J['hip' + s], J['knee' + s], lr * 1.3, lr * 1.05, bulge=lr * 0.12), 'leg' + s)
            t.add(limb(J['knee' + s], lerp(J['knee' + s], J['ankle' + s], to), lr * 1.05, lr * 0.8), 'shin' + s)
        t.then(lambda o: kit.noise_displace(o, 0.004 * self.k, 0.035 * self.k, seed=3))

    def plate(self, metal, trim, w=1.05, arms=True, legs=True, shoulders=None, spikes=0, lames=3):
        fig, J = self.fig, self.J
        m = paint(metal, 'metal', rough=0.36, edge=0.85, vary=0.08) if isinstance(metal, str) else metal
        t = paint(trim, 'metal', rough=0.36) if isinstance(trim, str) else trim
        hu.plate_torso(fig, J, m, t, w=w)
        if arms:
            for s in 'LR':
                hu.pauldron(fig, J, s, m, t, shoulders or 0.075 * self.k, lames=lames, spikes=spikes)
        if legs:
            hu.plate_limbs(fig, J, m, t, arm=self.arm_r, leg=self.leg_r)
            for s in 'LR':
                fig.add(boot(J, s, length=0.068 * self.k, w=0.042 * self.k, h=0.036 * self.k, cuff=0.01), m, 'shin' + s)
        return m, t

    def pauldron(self, side, metal, trim='iron', r=0.07, lames=2, spikes=0):
        m = paint(metal, 'metal', rough=0.4) if isinstance(metal, str) else metal
        hu.pauldron(self.fig, self.J, side, m, paint(trim, 'metal') if isinstance(trim, str) else trim, r * self.k, lames, spikes)

    def quiver(self, color='#5a3620', n=6, fletch='#a8302a', x=0.055, trim=None, shafts='#a8875a', long=1.0, heads=None):
        """Arrows on the back, their strap across the chest."""
        J, k = self.J, self.k
        y0, y1, z = J['waist'][1], J['shoulderL'][1], J['chest'][2]
        m = self.leather(color) if isinstance(color, str) else color
        q0, q1 = (-x * k, y0 + 0.02 * k, z - self.sw * 1.12), (x * k, y1 + 0.05 * k, z - self.sw * 1.08)
        self.fig.add(limb(q0, q1, 0.028 * k, 0.034 * k, seg=16), m, 'torso', detail=0.9)
        d = kit.norm(kit.sub(q1, q0))
        for t in (0.1, 0.92):
            self.fig.add(band(q0, q1, t - 0.035, t + 0.035, 0.0345 * k, 0.0365 * k), paint(trim, 'metal', rough=0.35) if trim else self.leather('#2e1c12'), 'torso', detail=0.4)
        rods, vanes, tips = [], [], []
        for i in range(n):
            a = i * 6.28 / n
            o0 = add(q1, (math.cos(a) * 0.017 * k, 0, math.sin(a) * 0.017 * k))
            e = add(o0, mul(d, (0.08 + 0.014 * (i % 3)) * k * long))
            rods.append(tube([o0, e], 0.0034 * k, seg=6, samples=1))
            if heads:
                tips.append(tube([e, add(e, mul(d, 0.022 * k)), add(e, mul(d, 0.06 * k))], [0.006 * k, 0.009 * k, 0.0006], seg=6, sq=0.5, samples=2))
            else:
                for b in (0, 2.1, 4.2):
                    r2 = (math.cos(b) * 0.012 * k, 0, math.sin(b) * 0.012 * k)
                    vanes.append(sheet(lambda u, v, e=e, r2=r2: add(add(e, mul(d, -0.036 * k * u)), mul(r2, v)), 2, 2, 0.0018))
        self.fig.add(kit.join(rods, 'arrows'), paint(shafts, 'wood'), 'torso', detail=0.6)
        if vanes:
            self.fig.add(kit.join(vanes, 'fletch'), paint(fletch, 'fur', grain=0.4), 'torso', detail=0.9)
        if tips:
            self.fig.add(kit.join(tips, 'tips'), paint(heads, 'metal', rough=0.3), 'torso', detail=0.8)

    def beads(self, color='#d9cba8', n=11, r=0.009, drop=0.09, kind='bone', teeth=False, big=None):
        """A string of beads, bones or teeth round the neck."""
        J, k, sw = self.J, self.k, self.sw
        c, z = J['neck'], J['chest'][2]
        pts = [(math.sin(a) * sw * 0.55, c[1] - 0.012 * k - drop * k * max(0, math.cos(a)) ** 1.5, z + math.cos(a) * sw * (0.62 + 0.36 * max(0, math.cos(a)))) for a in [i / 24 * 2 * math.pi for i in range(25)]]
        self.fig.add(tube(pts, 0.003 * k, seg=5, samples=1), self.leather('#2e1f14'), 'torso', detail=0.4)
        out = []
        for i in range(n):
            a = (i / (n - 1) - 0.5) * 2.6
            p = (math.sin(a) * sw * 0.55, c[1] - 0.012 * k - drop * k * max(0, math.cos(a)) ** 1.5, z + math.cos(a) * sw * (0.62 + 0.36 * max(0, math.cos(a))) + 0.004)
            s = 1.6 if big and i == n // 2 else 1
            out.append(tube([p, add(p, (0, -r * 2.2 * k * s, r * 0.5 * k)), add(p, (0, -r * 4.2 * k * s, 0))], [r * 0.7 * k * s, r * 0.6 * k * s, 0.0006], seg=6, samples=2) if teeth else ball(p, r * k * s, sub=2))
        self.fig.add(kit.join(out, 'beads'), paint(color, kind), 'torso', detail=0.9)

    # ---------------------------------------------------------------- gear

    def hold(self, side, parts, rot=(0.55, -HALF, 0), at=(0, 0, 0), scale=1.0, weight=1.0):
        """Puts a weapon's grip into a hand; it stands upright, tilted by rot."""
        put(self.fig, parts, 'item' + side, add(self.J['hand' + side], at), rot, scale * self.k ** 0.6, weight)

    def staff(self, parts, tilt=(0.06, 0, 0), side='R'):
        put(self.fig, parts, 'item' + side, self.J['hand' + side], tilt)

    def grip_at(self, length, side='R', foot=0.0):
        """Where along a staff of this length the hand holds it when its foot touches the ground."""
        return (self.J['hand' + side][1] - foot) / length

    # ---------------------------------------------------------------- a tail below

    def coils(self, back, dark, belly, thick=1.0, turns=1.72, stripes=None, scale=1.0, fluke=None, ridge=None):
        """A snake's tail from the waist, wound round the base."""
        fig, J, k = self.fig, self.J, thick
        for i, (h, t) in enumerate((((0, 0.12, 0), (0, 0.2, 0)), ((0, 0.05, 0), (0, 0.12, 0)), ((0.22, 0.04, 0.2), (0.3, 0.04, 0.26)))):
            fig.bone('tail%d' % (i + 1), 'hips' if i == 0 else 'tail%d' % i, h, t)
        P = lambda c: paint(c, 'scale', wash=0.75, edge=0.45, rough=0.42) if isinstance(c, str) else c
        w0 = J['waist']
        g = min(1.0, w0[1] / 0.5)
        pts = [add(w0, (0, -0.02, 0)), (0, w0[1] * 0.75, -0.012), (0, w0[1] * 0.54, -0.05), (-0.03, w0[1] * 0.35, -0.1)]
        r0 = self.sw * 0.7
        ringp = serpent.spiral(0.135, 0.3, turns, 0.115 * g, 0.045 * k, start=math.pi + 0.55, n=40)
        e = ringp[-1]
        out = kit.norm((e[0], 0, e[2]))
        side = (out[2], 0, -out[0])
        pts += ringp + [(e[0] + side[0] * 0.06, 0.05, e[2] + side[2] * 0.06), (e[0] * 0.92 + side[0] * 0.12, 0.08, e[2] * 0.92 + side[2] * 0.12)]
        rad = [r0, r0 * 0.99, r0 * 0.95, 0.088 * k] + [(0.084 - 0.062 * (i / 40) ** 1.25) * k for i in range(40)] + [0.013, 0.003]
        o, path, radius = serpent.body_tube(pts, rad, samples=4, seg=24)
        w = serpent.along(path, [(0, 'torso'), (0.02, 'hips'), (0.07, 'hips'), (0.12, 'tail1'), (0.4, 'tail1'), (0.5, 'tail2'), (0.9, 'tail2'), (0.97, 'tail3'), (1.0, 'tail3')])
        for sc, mat in serpent.scale_texture(o, list(reversed(path)), lambda i: radius(len(path) - 1 - i), 0.021 * scale, 0.027 * scale, [P(back), P(dark), P(belly)] if stripes is None else [P(back), P(dark)], lift=0.1, pattern=stripes):
            fig.add(sc, mat, weights=w, detail=0)
        fig.add(o, P(belly), weights=w, detail=2.6)
        if ridge:  # spines along the outside
            sp = []
            for i in range(14, len(path) - 14, 5):
                p = path[i]
                d = kit.norm((p[0] * 0.6, 0.12, p[2] * 0.6 if p[1] < 0.2 else -0.3))
                sp.append(spike(add(p, mul(d, radius(i) * 0.9)), add(d, (0, 0.3, 0)), radius(i) * 0.65, radius(i) * 0.2, 5))
            fig.add(kit.join(sp, 'spines'), P(ridge), weights=w, detail=1.2)
        if fluke:
            end, d = pts[-1], kit.norm(add(side, (0, 0.55, 0)))
            m = paint(fluke, 'skin', rough=0.3, edge=0.5)
            for q in (-1, 1):
                up = kit.norm(add((0, 1, 0), mul(out, 0.35)))
                fn = lambda u, v, q=q: add(end, add(mul(d, v * 0.17 * (1 - 0.35 * u) - 0.02), mul(up, q * (u * 0.15 * v ** 0.7 * (1 - 0.08 * abs(math.sin(u * 14)))))))
                fig.add(sheet(fn, 12, 8, 0.005), m, 'tail3', detail=1.0)
                fig.add(kit.join([tube([fn(u, 0), fn(u, 0.5), fn(u, 1)], [0.006, 0.0045, 0.001], seg=5) for u in (0.0, 0.3, 0.6, 0.95)], 'ribs'), paint(dim(fluke, 0.6), 'skin'), 'tail3', detail=0.4)
        return path, radius, w

    def snake_scales(self, tree_color, plates='#c4aa6a', size=1.0):
        """For body(dress=...): scales on arms and back, belly plates down the front."""
        J, fig, k = self.J, self.fig, self.k * size
        deep = paint(tree_color, 'scale', wash=0.6, edge=0.45) if isinstance(tree_color, str) else tree_color

        def dress(o, tree):
            rnd = self.rnd
            plate = []
            for p, n in surface.spread(o, 0.019 * k, rnd, lambda p, n: p[1] > J['waist'][1] - 0.03 and (n[2] < 0.25 or abs(p[0]) > self.sw * 1.02) and kit.dist(p, J['handL']) > 0.04 * k and kit.dist(p, J['handR']) > 0.04 * k):
                plate.append(surface.scale_plate(p, n, surface.along((0.0, -1, -0.15), n), 0.023 * k, 0.031 * k, 0.1))
            fig.add(kit.join(plate, 'scales'), deep, 'torso', detail=0)
            if plates:
                bars = []
                for i in range(13):
                    y = J['waist'][1] - 0.05 * self.k + i * 0.0185 * self.k
                    pts = [h[0] for h in (surface.cast(tree, (x * 0.056 * self.k, y, 0.6), (0, 0, -1)) for x in (-1, -0.5, 0, 0.5, 1)) if h]
                    if len(pts) > 2:
                        bars.append(tube([add(p, (0, 0, -0.002)) for p in pts], [0.006 * self.k] + [0.0125 * self.k] * (len(pts) - 2) + [0.006 * self.k], seg=8, samples=2))
                fig.add(kit.join(bars, 'belly'), paint(plates, 'scale', wash=0.7), 'torso', detail=0)
        return dress


def mul3(p, k):
    return (p[0] * k, p[1], p[2] * k)


def _width(prof, y):
    pts = sorted((q, r) for r, q in prof)
    for (a, r0), (b, r1) in zip(pts, pts[1:]):
        if a <= y <= b:
            return r0 + (r1 - r0) * (y - a) / max(1e-6, b - a)
    return pts[0][1] if y < pts[0][0] else pts[-1][1]
