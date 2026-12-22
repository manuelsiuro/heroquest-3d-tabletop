"""Shapes the families share, on top of lib/kit.py."""

import math

import bmesh

from lib import kit
from lib.kit import add, lerp, mul, norm, sub


def dim(color, k):
    """A darker (k < 1) or lighter '#rrggbb'."""
    return '#' + ''.join('%02x' % max(0, min(255, round(int(color[i:i + 2], 16) * k))) for i in (1, 3, 5))


def blade(base, tip, width, thick, section='ridge', profile=None, curve=0.0, steps=36, name='blade'):
    """A blade standing from base to tip, flat side forward. profile(t) -> width factor (default: a straight
    blade with a point). section: 'ridge' (a lozenge), 'fuller' (a groove down two thirds), 'single' (one edge)."""
    if profile is None:
        profile = lambda t: (1 - 0.22 * t) * (1 if t < 0.84 else math.sqrt(max(0, 1 - ((t - 0.84) / 0.16) ** 2)) * 0.9 + 0.1 * (1 - (t - 0.84) / 0.16))
    A, B = kit.V(base), kit.V(tip)
    axis = B - A
    L = axis.length
    axis.normalize()
    u, v = kit._frame(axis, (0, 0, 1))
    bm = bmesh.new()
    loops = []
    for i in range(steps + 1):
        t = i / steps
        w = max(0.0006, width * profile(t)) / 2
        th = thick * (1 - 0.45 * t) / 2 * min(1, w / (width * 0.2))
        c = A + axis * (L * t) + u * (curve * math.sin(t * math.pi / 2) ** 2 * L)
        if section == 'single':
            pts = [(1, 0), (0.45, 0.55), (-0.5, 1), (-0.92, 0.85), (-1, 0.5), (-1, -0.5), (-0.92, -0.85), (-0.5, -1), (0.45, -0.55)]
        else:
            f = kit.smoothstep(0.72, 0.6, t) if section == 'fuller' else 0
            mid = 1.0 - 0.62 * f
            half = [(1, 0), (0.62, 0.62), (0.32, 0.95), (0.2, mid), (-0.2, mid), (-0.32, 0.95), (-0.62, 0.62), (-1, 0)]
            pts = half + [(x, -z) for x, z in reversed(half[1:-1])]
        loops.append([bm.verts.new(c + u * (x * w) + v * (z * th)) for x, z in pts])
    for a, b in zip(loops, loops[1:]):
        for i in range(len(a)):
            j = (i + 1) % len(a)
            bm.faces.new((a[i], a[j], b[j], b[i]))
    bm.faces.new(list(reversed(loops[0])))
    bm.faces.new(loops[-1])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    o = kit.obj_from_bm(bm, name)
    return kit.shade_flat(o)


def slab(fn, thick, nu=16, nv=24, name='slab'):
    """A closed solid over fn(u, v) -> (x, y) or (x, y, z), `thick(u, v)` deep: axe heads, shaped plates."""
    bm = bmesh.new()

    def P(i, j, k):
        u, v = i / nu, j / nv
        p = fn(u, v)
        z = p[2] if len(p) > 2 else 0
        return bm.verts.new(kit.V((p[0], p[1], z + k * thick(u, v) / 2)))

    F = [[P(i, j, 1) for j in range(nv + 1)] for i in range(nu + 1)]
    B = [[P(i, j, -1) for j in range(nv + 1)] for i in range(nu + 1)]
    for i in range(nu):
        for j in range(nv):
            bm.faces.new((F[i][j], F[i + 1][j], F[i + 1][j + 1], F[i][j + 1]))
            bm.faces.new((B[i][j], B[i][j + 1], B[i + 1][j + 1], B[i + 1][j]))
    for i in range(nu):
        for j in (0, nv):
            bm.faces.new((F[i][j], F[i + 1][j], B[i + 1][j], B[i][j]))
    for j in range(nv):
        for i in (0, nu):
            bm.faces.new((F[i][j], F[i][j + 1], B[i][j + 1], B[i][j]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    return kit.obj_from_bm(bm, name)


def crystal(base, d, length, r, sides=6, tip=0.35, twist=0.0, name='crystal'):
    """A pointed, faceted crystal growing from base along d."""
    A, D = kit.V(base), kit.V(norm(d))
    u, v = kit._frame(D, (0.13, 0.2, 1))
    bm = bmesh.new()
    loops = []
    for t, k in ((0, 0.72), (0.12, 0.95), (1 - tip, 1.0)):
        loops.append([bm.verts.new(A + D * (t * length) + u * (math.cos(2 * math.pi * i / sides + twist) * r * k) + v * (math.sin(2 * math.pi * i / sides + twist) * r * k)) for i in range(sides)])
    top = bm.verts.new(A + D * length + u * (r * 0.2))
    for a, b in zip(loops, loops[1:]):
        for i in range(sides):
            j = (i + 1) % sides
            bm.faces.new((a[i], a[j], b[j], b[i]))
    for i in range(sides):
        bm.faces.new((loops[-1][i], loops[-1][(i + 1) % sides], top))
    bm.faces.new(list(reversed(loops[0])))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    return kit.shade_flat(kit.obj_from_bm(bm, name))


def cut_gem(c, r, depth=0.75, sides=8, rot=(0, 0, 0), name='gem'):
    """A brilliant-cut stone: flat table up, pointed below."""
    o = kit.lathe([(0, 0.42 * r), (0.55 * r, 0.42 * r), (0.98 * r, 0.12 * r), (r, 0.02 * r), (0.55 * r, -0.4 * depth * r), (0, -depth * r)], c=c, seg=sides, rot=rot, name=name)
    return kit.shade_flat(o)


def hull(points, name='stone'):
    """The convex, faceted solid round some points."""
    bm = bmesh.new()
    vs = [bm.verts.new(kit.V(p)) for p in points]
    r = bmesh.ops.convex_hull(bm, input=vs)
    bmesh.ops.delete(bm, geom=[g for g in set(r['geom_interior'] + r['geom_unused']) if isinstance(g, bmesh.types.BMVert)], context='VERTS')
    bmesh.ops.dissolve_limit(bm, angle_limit=0.02, verts=bm.verts, edges=bm.edges)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    return kit.shade_flat(kit.obj_from_bm(bm, name))


def spike(base, d, length, r, seg=8):
    return kit.tube([base, add(base, mul(norm(d), length))], [r, r * 0.04], seg=seg, samples=3, name='spike')


def band(a, b, t0, t1, r0, r1, seg=16):
    """A flat-ended sleeve round the line a-b from t0 to t1."""
    return kit.tube([lerp(a, b, t0), lerp(a, b, t1)], [r0, r1], seg=seg, samples=2, name='band')


def coil(a, b, r, turns, wire, seg=6, per=14):
    """A cord wound round the line a-b (a grip's wrapping)."""
    A, B = kit.V(a), kit.V(b)
    u, v = kit._frame(B - A)
    n = int(turns * per)
    pts = []
    for i in range(n + 1):
        t = i / n
        q = t * turns * 2 * math.pi
        pts.append(kit.F(A.lerp(B, t) + u * (math.cos(q) * r) + v * (math.sin(q) * r)))
    return kit.tube(pts, wire, seg=seg, samples=1, name='coil')


def link(c, d, long, wide, wire, turn=0.0):
    """One chain link along d."""
    D = kit.V(norm(d))
    u, v = kit._frame(D)
    s = u * math.cos(turn) + v * math.sin(turn)
    C = kit.V(c)
    pts = [kit.F(C + D * (math.cos(q) * long / 2) + s * (math.sin(q) * wide / 2)) for q in [i / 14 * 2 * math.pi for i in range(15)]]
    return kit.tube(pts, wire, seg=8, samples=1, name='link')


def chain(points, long=0.034, wide=0.022, wire=0.004):
    """Links along a polyline of figure points."""
    import numpy as np

    P = [kit.F(p) for p in kit._spline([kit.V(p) for p in points], 12)] if len(points) > 2 else [lerp(points[0], points[1], i / 24) for i in range(25)]
    seg = [0]
    for a, b in zip(P, P[1:]):
        seg.append(seg[-1] + kit.dist(a, b))
    n = max(2, round(seg[-1] / (long - 2 * wire)))
    out = []
    for i in range(n):
        s = seg[-1] * (i + 0.5) / n
        k = min(len(P) - 2, max(0, int(np.searchsorted(seg, s)) - 1))
        t = (s - seg[k]) / max(1e-9, seg[k + 1] - seg[k])
        out.append(link(lerp(P[k], P[k + 1], t), sub(P[k + 1], P[k]), long, wide, wire, (i % 2) * math.pi / 2))
    return kit.join(out, 'chain')


def rivets(points, r=0.005, sub=2):
    return kit.join([kit.ball(p, r, sub=sub, name='rivet') for p in points], 'rivets')


def place(parts, at=(0, 0, 0), rot=(0, 0, 0), scale=1.0):
    """Moves gear parts [(obj, mat, detail), ...] into a hand or onto a back."""
    for p in parts:
        kit.transform(p[0], at=at, rot=rot, scale=scale)
    return parts


def hold(fig, parts, bone, at=(0, 0, 0), rot=(0, 0, 0), scale=1.0, weight=1.0):
    """Puts gear into a creature's hand: the same builders as the items'."""
    for p in place(parts, at, rot, scale):
        fig.add(p[0], p[1], bone, detail=(p[2] if len(p) > 2 else 1.0) * weight)
