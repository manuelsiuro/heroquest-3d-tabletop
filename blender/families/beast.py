"""Four-legged animals of any build, from rats to elephants: a trunk, legs, a neck and a tail by numbers, then a coat."""

import math
import random

from lib import kit, surface
from lib.anatomy import plinth
from lib.figure import Figure
from lib.kit import add, ball, lathe, lerp, limb, mul, sheet, tube
from lib.mats import paint

from . import wings
from .heads import HORNS, beast_head, horns
from .quadruped import fall_clip, tufts
from .shapes import spike

SIDES = (('L', 1), ('R', -1))

BUILD = dict(
    hip=(0.31, -0.19), withers=(0.335, 0.1),  # (height, z) of the spine's two ends
    chest=0.1, loin=0.074, rump=0.084,  # radii
    wide=0.86, deep=1.1,  # the trunk's proportions
    hump=0.0, sag=0.0,  # a rise over the shoulders, a belly that hangs
    x=0.075, sprawl=0.0,  # stance: legs under the body, or out to the sides
    fore='dog', hind='dog',  # dog lizard post hop
    leg=0.05, shin=0.035, ankle=0.026,  # radii
    feet='paw', foot=0.03, toe=1.0,
)


class Beast:
    """k scales the whole animal (withers about 0.42 high at k = 1). Everything below is in those units."""

    def __init__(self, name, hide, k=1.0, height=None, base=0.4, tris=8000, tex=1024, boss=False, motion=None, flare='#ffb020', kind='skin', claw='#15110f', plan='quad', seed=None, hide_kw=None, base_kind='monster', **b):
        self.b = b = {**BUILD, **b}
        self.k = k
        self.rnd = random.Random(sum(map(ord, name)) if seed is None else seed)
        h = height or 0.5 * k
        big = max(0.0, min(0.75, (k - 0.9) * 0.9))
        death = dict(clips=dict(death=fall_clip(k))) if plan == 'quad' and k > 1.05 and not b['sprawl'] else {}
        self.fig = Figure(name, height=h, base_r=base, tris=tris, tex=tex, boss=boss, motion={**dict(plan=plan, attack='bite', cast='howl', shoot='howl', cadence=2.4 - 0.5 * k, stride=0.5 if k < 1.2 else 0.38, heavy=big, armSwing=0, lean=0, flare=flare), **death, **(motion or {})})
        self.hide = paint(hide, kind, **{**dict(wash=0.85, edge=0.5, vary=0.09), **(hide_kw or {})}) if isinstance(hide, str) else hide
        self.claw = paint(claw, 'bone', edge=0.7) if isinstance(claw, str) else claw
        self.segs = []  # (bone, a, b): which bone a place on the body belongs to
        plinth(self.fig, base_kind)

    def S(self, *p):
        return tuple(c * self.k for c in p)

    def done(self):
        self.fig.finish()

    def bone(self, name, parent, a, b):
        self.fig.bone(name, parent, a, b)
        self.segs.append((name, a, b))

    def near(self, p):
        """Rigid weights for tufts, spikes and plates: the nearest bone."""
        best, d0 = 'torso', 1e9
        for n, a, b in self.segs:
            ab, ap = kit.sub(b, a), kit.sub(p, a)
            t = max(0.0, min(1.0, sum(x * y for x, y in zip(ab, ap)) / max(1e-9, sum(x * x for x in ab))))
            d = kit.dist(p, lerp(a, b, t))
            if d < d0:
                best, d0 = n, d
        return {best: 1}

    # ---------------------------------------------------------------- the body

    def body(self, neck=((0.375, 0.2, 0.07), (0.4, 0.265, 0.055)), tail=((0.34, -0.26, 0.03), (0.31, -0.35, 0.036), (0.24, -0.42, 0.03), (0.17, -0.46, 0.006)), dress=None, detail=1.7, relax=3, extra=None, noise=0.0, tail_x=(0, 0, 0, 0), voxel=0.0055):
        """neck, tail: (height, z, radius) from the trunk outwards. dress(o, tree) decorates the finished hide."""
        S, k, b, fig = self.S, self.k, self.b, self.fig
        (hy, hz), (wy, wz) = b['hip'], b['withers']
        w, d = b['wide'], b['deep']
        self.bone('hips', None, S(0, hy, hz), S(0, (hy + wy) / 2, (hz + wz) / 2))
        self.bone('torso', 'hips', S(0, (hy + wy) / 2 + 0.01, (hz + wz) / 2), S(0, wy + 0.02, wz + 0.06))
        N = [S(0, y, z) for y, z, _ in neck]
        long = kit.dist(N[0], N[-1]) > 0.16 * k
        dragonish = fig.motion.get('plan') == 'dragon'
        if long or dragonish:
            self.bone('neck1', 'torso', N[0], lerp(N[0], N[-1], 0.7))
        up = 'neck1' if long or dragonish else 'torso'
        self.at = N[-1]
        self.bone('head', up, N[-1], add(N[-1], S(0, 0.01, 0.1)))
        self.bone('jaw', 'head', add(N[-1], S(0, -0.015, 0.03)), add(N[-1], S(0, -0.03, 0.12)))
        fig.socket('jaw', add(N[-1], S(0, 0, 0.12)))
        t = fig.skin('body', self.hide, voxel=voxel * k ** 0.7, relax=relax, detail=detail)
        chest, loin, rump = b['chest'], b['loin'], b['rump']
        L = wz - hz
        t.add(ball(S(0, wy - 0.03, wz), chest * k, sq=(w, d, 1.15), rot=(0.1, 0, 0)), 'torso')
        t.add(ball(S(0, wy - 0.05, wz + 0.055), chest * 0.72 * k, sq=(w, d, 1)), 'torso')
        my = (hy + wy) / 2
        t.add(ball(S(0, my - 0.02 - b['sag'] * 0.5, wz - L * 0.52), (chest * 0.45 + loin * 0.55) * k, sq=(w * (1 + b['sag'] * 2), d * (1 + b['sag'] * 3), L * 0.55 / (chest * 0.45 + loin * 0.55))), 'torso')
        t.add(ball(S(0, hy - 0.01, hz + 0.02), rump * k, sq=(w, d * 0.95, 1.2)), 'hips')
        if b['hump']:
            t.add(ball(S(0, wy + b['hump'] * 0.45, wz - 0.02), chest * 0.75 * k, sq=(w * 0.8, 0.6 + b['hump'] * 5, 1.25)), 'torso')
        prev, r0 = S(0, wy, wz + 0.02), chest * 0.78
        for i, (p, (_, _, r)) in enumerate(zip(N, neck)):
            t.add(limb(prev, p, r0 * k, r * k), 'torso' if i == 0 else 'head' if i == len(N) - 1 and not long else up)
            prev, r0 = p, r
        T = [S(x, y, z) for (y, z, _), x in zip(tail, tuple(tail_x) + (tail_x[-1],) * 9)]
        self.tail_pts, self.tail_r = T, [r * k for _, _, r in tail]
        nb = 4 if dragonish else 3
        if len(T) > 1:
            m = len(T) - 1
            cut = [round(i * m / nb) for i in range(nb + 1)] if m >= nb else None
            for i in range(nb):
                a, e = (T[cut[i]], T[cut[i + 1]]) if cut else (lerp(T[0], T[-1], i / nb), lerp(T[0], T[-1], (i + 1) / nb))
                self.bone('tail%d' % (i + 1), 'tail%d' % i if i else 'hips', a, e)
            fine = [kit.F(p) for p in kit._spline([kit.V(p) for p in T], 5)] if m > 1 else [lerp(T[0], T[1], i / 6) for i in range(7)]
            q = len(fine) - 1
            rad = lambda i: (lambda x, j: self.tail_r[j] + (self.tail_r[j + 1] - self.tail_r[j]) * (x - j))(i / q * m, min(int(i / q * m), m - 1))
            for i in range(0, q):
                t.add(limb(fine[i], fine[i + 1], max(0.003, rad(i)), max(0.003, rad(i + 1)), rings=5), 'tail%d' % min(nb, int(i / q * nb) + 1))
            t.add(limb(S(0, hy, hz - 0.02), T[0], rump * 0.6 * k, self.tail_r[0]), 'hips')
        self.legs(t)
        if extra:
            extra(t)

        def finish(o):
            if noise:
                kit.noise_displace(o, noise * k, 0.022 * k, seed=3)
            self.o, self.tree = o, surface.bvh(o)
            for fn in dress if isinstance(dress, (list, tuple)) else [dress] if dress else []:
                fn(o, self.tree)
        t.then(finish)
        return t

    def legs(self, t):
        S, b, k = self.S, self.b, self.k
        x, sp, fh = b['x'], b['sprawl'], b['foot'] * 0.8
        (hy, hz), (wy, wz) = b['hip'], b['withers']
        self.feet = []
        for s, q in SIDES:
            kind = b['fore']
            if kind == 'lizard':
                J = [(x, wy - 0.02, wz), (x + sp, wy * 0.68 + 0.02, wz - 0.03), (x + sp * 1.1, fh, wz + 0.04)]
            elif kind == 'hop':
                J = [(x, wy - 0.05, wz + 0.02), (x + sp * 0.9, wy * 0.52, wz + 0.0), (x + sp * 0.8, fh, wz + 0.06)]
            else:
                J = [(x, wy - 0.045, wz + 0.02), (x + sp, wy * 0.5, wz + (0.025 if kind == 'dog' else 0.02)), (x + sp, fh, wz + 0.035)]
            J = [S(q * a, y, z) for a, y, z in J]
            self.bone('legF' + s, 'torso', J[0], J[1])
            self.bone('shinF' + s, 'legF' + s, J[1], J[2])
            t.add(ball(add(J[0], S(0, 0.005, 0)), b['leg'] * 1.22 * k, sq=(0.66, 1.25, 1)), 'legF' + s)
            t.add(limb(J[0], J[1], b['leg'] * k, b['shin'] * 1.08 * k, bulge=b['leg'] * 0.16 * k, at=0.3), 'legF' + s)
            t.add(ball(J[1], b['shin'] * 1.08 * k), 'shinF' + s)
            t.add(limb(J[1], J[2], b['shin'] * k, b['ankle'] * k, bulge=b['shin'] * 0.12 * k, at=0.2), 'shinF' + s)
            self._foot(t, 'shinF' + s, J[2], q, kind)
            kind = b['hind']
            if kind == 'lizard':
                J = [(x, hy - 0.02, hz), (x + sp, hy * 0.78 + 0.02, hz + 0.05), (x + sp * 1.15, hy * 0.32, hz - 0.03), (x + sp * 1.2, fh, hz + 0.02)]
            elif kind == 'hop':
                J = [(x * 0.9, hy - 0.01, hz), (x + sp, hy * 0.95, hz + 0.13), (x + sp * 0.8, 0.045, hz - 0.03), (x + sp * 1.15, fh, hz + 0.1)]
            elif kind == 'post':
                J = [(x, hy - 0.04, hz + 0.01), (x, hy * 0.5, hz + 0.02), (x, hy * 0.24, hz), (x, fh, hz + 0.005)]
            else:
                J = [(x * 0.95, hy - 0.04, hz + 0.01), (x + sp * 0.8, hy * 0.6, hz + 0.055), (x + sp, hy * 0.32, hz - 0.045), (x + sp, fh, hz - 0.015)]
            J = [S(q * a, y, z) for a, y, z in J]
            self.bone('legB' + s, 'hips', J[0], J[1])
            self.bone('shinB' + s, 'legB' + s, J[1], J[2])
            self.segs.append(('shinB' + s, J[2], J[3]))
            t.add(ball(add(J[0], S(0, -0.01, 0.005)), b['leg'] * 1.6 * k, sq=(0.62, 1.12, 1), rot=(0.4, 0, 0)), 'legB' + s)
            t.add(limb(J[0], J[1], b['leg'] * 1.22 * k, b['shin'] * 1.12 * k, bulge=b['leg'] * 0.12 * k), 'legB' + s)
            t.add(ball(J[1], b['shin'] * 1.1 * k), 'shinB' + s)
            t.add(limb(J[1], J[2], b['shin'] * 1.05 * k, b['ankle'] * k, bulge=b['shin'] * 0.12 * k, at=0.25), 'shinB' + s)
            t.add(limb(J[2], J[3], b['ankle'] * k, b['ankle'] * 0.98 * k), 'shinB' + s)
            self._foot(t, 'shinB' + s, J[3], q, kind)

    def _foot(self, t, bone, a, q, leg):
        fig, k, b = self.fig, self.k, self.b
        r, kind, tl = b['foot'] * k, b['feet'], b['toe']
        self.feet.append((bone, a))
        out = q * (0.5 if leg in ('lizard', 'hop') else 0.08)
        if kind == 'hoof':
            t.add(ball(add(a, (0, r * 0.7, 0)), r * 0.85), bone)
            fig.add(lathe([(0, r * 1.25), (r * 0.8, r * 1.2), (r * 0.98, r * 0.7), (r * 1.25, 0), (0, 0)], c=(a[0], 0, a[2] + r * 0.2), seg=20, sq=1.15), self.claw, bone, detail=0.8)
            fig.add(limb((a[0], r * 1.15, a[2] + r * 1.12), (a[0], 0.004, a[2] + r * 1.7), r * 0.09, r * 0.12), paint('#080605', 'paint'), bone, detail=0)
            return
        if kind == 'pad':
            t.add(lathe([(0, r * 1.6), (r * 0.9, r * 1.5), (r * 1.0, r * 0.7), (r * 1.18, r * 0.15), (r * 1.1, 0), (0, 0)], c=(a[0], 0, a[2]), seg=22), bone)
            fig.add(kit.join([ball((a[0] + math.sin(u) * r * 1.1, r * 0.3, a[2] + math.cos(u) * r * 1.1), r * 0.3, sq=(1, 1.1, 0.6), rot=(0, u, 0), sub=2) for u in (-0.75, 0.0, 0.75)], 'nails'), self.claw, bone, detail=0.6)
            return
        n = 4 if kind == 'web' else 3
        reach = r * {'paw': 1.35, 'claw': 1.9, 'web': 2.5}[kind] * tl
        thick = r * {'paw': 0.52, 'claw': 0.42, 'web': 0.3}[kind]
        t.add(ball((a[0], r * 0.72, a[2] + r * 0.25), r * (1.0 if kind == 'paw' else 0.85), sq=(1, 0.72, 1.15)), bone)
        nails, tips = [], []
        for i in range(n):
            u = (i / (n - 1) - 0.5) * {'paw': 0.95, 'claw': 1.5, 'web': 1.6}[kind] + out
            d = (math.sin(u), 0, math.cos(u))
            e = (a[0] + d[0] * reach, thick * 1.0, a[2] + d[2] * reach)
            tips.append(e)
            t.add(limb((a[0], r * 0.6, a[2]), e, thick * 1.05, thick), bone)
            if kind != 'web':
                L = r * (0.95 if kind == 'claw' else 0.75)
                nails.append(tube([add(e, mul(d, thick * 0.3)), add(e, add(mul(d, thick + L * 0.5), (0, thick * 0.45, 0))), (e[0] + d[0] * (thick + L), 0.002, e[2] + d[2] * (thick + L))], [thick * 0.62, thick * 0.42, 0.0006], seg=6))
            else:
                t.add(ball(e, thick * 1.35), bone)
        if nails:
            fig.add(kit.join(nails, 'claws'), self.claw, bone, detail=0.7)
        if kind == 'web':
            for e, g in zip(tips, tips[1:]):
                t.add(sheet(lambda u, v, e=e, g=g: lerp((a[0], r * 0.45, a[2]), lerp(e, g, u), v * (1 - 0.22 * math.sin(u * math.pi))), 6, 6, thick * 0.9), bone)

    # ---------------------------------------------------------------- the head

    def head(self, r=0.06, pitch=0.0, at=(0, 0.01, 0.03), mat=None, horn=None, horn_mat='#d8cba4', thick=0.24, ridges=6, **o):
        P = beast_head(self.fig, add(self.at, self.S(*at)), r * self.k, mat or self.hide, pitch=pitch, **o)
        self.P, self.r = P, r * self.k
        if horn:
            self.horns(horn, horn_mat, thick, ridges)
        return P

    def horns(self, style, mat='#d8cba4', thick=0.24, ridges=6, detail=1.0):
        horns(self.fig, self.P, self.r, HORNS[style] if isinstance(style, str) else style, thick, paint(mat, 'bone', edge=0.6) if isinstance(mat, str) else mat, ridges=ridges, detail=detail)

    # ---------------------------------------------------------------- coats, given to body(dress=[...])

    def flow(self, p, n=None):
        """The way hair and scales lie: back along the body, down the legs."""
        y = p[1] / self.k
        top = self.b['withers'][0]
        return (0, -1, -0.25) if y < top * 0.55 else (0, -0.45, -1)

    def fur(self, mat=None, long=0.03, gap=None, spots=None, keep=None, noise=0.0025):
        from .heads import short_coat

        def dress(o, tree):
            kit.noise_displace(o, noise * self.k, 0.02 * self.k, seed=2)
            short_coat(self.fig, o, mat or self.hide, self.rnd, long * self.k, self.flow, spots=spots, gap=(gap or long * 0.6) * self.k, keep=keep or (lambda p, n: p[1] > 0.05 * self.k))
        return dress

    def locks(self, mats, where, long=0.08, gap=0.03, lean=0.35, r=0.013, flow=None, detail=1.3, hang=0.0):
        """Modelled locks: where(p, n) picks the places; lean 0 = lying flat, 1 = standing up; hang: drawn to the ground."""
        mats = mats if isinstance(mats, (list, tuple)) else [mats]

        def dress(o, tree):
            spots = [[] for _ in mats]
            for p, n in surface.spread(o, gap * self.k, self.rnd, where):
                d = surface.along((flow or self.flow)(p, n), n)
                L = long * self.k * self.rnd.uniform(0.75, 1.25)
                tip = add(p, add(mul(d, L * (1 - lean * 0.5)), add(mul(n, L * lean), (0, -L * hang, 0))))
                if tip[1] < 0.012 * self.k:
                    tip = (tip[0], 0.012 * self.k, tip[2])
                spots[self.rnd.randrange(len(mats))].append((add(p, mul(n, -r * 0.6 * self.k)), tip))
            for m, sp in zip(mats, spots):
                if sp:
                    self.fig.add(tufts(self.rnd, sp, r * self.k), m, weights=self.near, detail=detail)
        return dress

    def scales(self, mats, size=0.018, pattern=None, lift=0.12, keep=None, long=1.35):
        """Overlapping scales, baked. pattern(p, n) -> which of the paints."""
        mats = mats if isinstance(mats, (list, tuple)) else [mats]
        s = size * self.k

        def dress(o, tree):
            groups = [[] for _ in mats]
            for p, n in surface.spread(o, s * 0.62, self.rnd, keep):
                d = surface.along(self.flow(p, n), n)
                groups[pattern(p, n) if pattern else self.rnd.randrange(len(mats))].append(surface.scale_plate(p, n, d, s, s * long, lift))
            for g, m in zip(groups, mats):
                if g:
                    self.fig.add(kit.join(g, 'scales'), m, 'root', detail=0)
        return dress

    def warts(self, mat, r=0.006, gap=0.024, keep=None, sq=0.6, detail=0):
        def dress(o, tree):
            out = [kit.aim(ball((0, 0, 0), r * self.k * self.rnd.uniform(0.5, 1.3), sq=(1, sq, 1), sub=2), n, p) for p, n in surface.spread(o, gap * self.k, self.rnd, keep)]
            if out:
                self.fig.add(kit.join(out, 'warts'), mat or self.hide, **(dict(weights=self.near) if detail else dict(bone='root')), detail=detail)
        return dress

    def spines(self, mat, where, long=0.05, r=0.008, gap=0.03, lean=0.6, seg=5, detail=1.0, flat=False):
        """Spikes, quills, shards of ice."""
        def dress(o, tree):
            out = []
            for p, n in surface.spread(o, gap * self.k, self.rnd, where):
                L = (long(p) if callable(long) else long) * self.k * self.rnd.uniform(0.75, 1.2)
                d = kit.norm(add(mul(n, lean), mul(surface.along(self.flow(p, n), n), 1 - lean)))
                s = spike(add(p, mul(n, -r * self.k * 0.5)), d, L, r * self.k, seg)
                out.append(kit.shade_flat(s) if flat else s)
            if out:
                self.fig.add(kit.join(out, 'spines'), mat, weights=self.near, detail=detail)
        return dress

    def crest(self, mat, z0, z1, n=9, long=0.05, r=0.013, back=0.6, rows=(0,), detail=1.0, shape=None):
        """A row of blades along the spine from z0 (front) to z1; the tail's go on along its path."""
        def dress(o, tree):
            out = []
            for x in rows:
                for i in range(n):
                    t = i / max(1, n - 1)
                    hit = surface.cast(tree, self.S(x, 2, z0 + (z1 - z0) * t), (0, -1, 0))
                    if not hit:
                        continue
                    L = long * self.k * (shape(t) if shape else 0.55 + 0.6 * math.sin(math.pi * min(1, t * 0.9 + 0.1)))
                    p = add(hit[0], (0, -r * self.k * 0.6, 0))
                    out.append(tube([p, add(p, (x * L * 2, L * 0.6, -L * back * 0.25)), add(p, (x * L * 4, L, -L * back))], [r * self.k, r * self.k * 0.7, 0.0008], seg=6, sq=0.5, hint=(1, 0, 0), samples=2))
            if out:
                self.fig.add(kit.join(out, 'crest'), mat, weights=self.near, detail=detail)
        return dress

    def tail_run(self, fn, n=10, t0=0.05, t1=0.95):
        """fn(point, direction, radius, t) -> a mesh, along the tail."""
        fine = [kit.F(p) for p in kit._spline([kit.V(p) for p in self.tail_pts], 12)]
        out = []
        for i in range(n):
            t = t0 + (t1 - t0) * i / max(1, n - 1)
            j = min(len(fine) - 2, int(t * (len(fine) - 1)))
            x = t * (len(self.tail_r) - 1)
            a = min(int(x), len(self.tail_r) - 2)
            r = self.tail_r[a] + (self.tail_r[a + 1] - self.tail_r[a]) * (x - a)
            out.append(fn(fine[j], kit.norm(kit.sub(fine[j + 1], fine[j])), r, t))
        return kit.join(out, 'tailrun')

    def tail_hair(self, mats, n=9, long=1.0, r=0.017, w=0.03, t0=0.0):
        """A bushy tail, or a tuft at its end (t0 near 1)."""
        mats = mats if isinstance(mats, (list, tuple)) else [mats]
        T = [kit.F(p) for p in kit._spline([kit.V(p) for p in self.tail_pts], 8)]
        at = lambda t: T[max(0, min(len(T) - 1, int(t * (len(T) - 1))))]
        end = kit.norm(kit.sub(T[-1], T[-4]))
        for ring in range(3):
            a0 = t0 + (1 - t0) * ring / 3
            sp = []
            for j in range(n):
                a = j / n * 6.283 + ring
                o = (math.cos(a), math.sin(a), 0)
                e = add(at(min(1.0, a0 + 0.42)), mul(end, 0.05 * self.k * long if ring == 2 else 0))
                sp.append((add(at(a0), mul(o, w * 0.5 * self.k)), add(e, mul(o, w * (0.4 if ring == 2 else 1.1) * self.k))))
            self.fig.add(tufts(self.rnd, sp, r * self.k), mats[ring % len(mats)], weights=self.near, detail=0.9)

    def wings(self, skin, bone, shape='raised', k=1.0, at=(0.05, 0.05), **kw):
        x, y = at
        for s, q in SIDES:
            wings.membrane(self.fig, s, self.S(q * x, self.b['withers'][0] + y, self.b['withers'][1] - 0.06), self.k * k, skin, bone, shape, **kw)
