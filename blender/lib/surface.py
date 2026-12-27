"""Working on a finished surface: rays onto it, grooves along a line, and thin glowing veins laid in the grooves."""

import numpy as np
from mathutils.bvhtree import BVHTree

from . import kit
from .kit import add, lerp, tube


def bvh(o):
    me = o.data
    return BVHTree.FromPolygons([v.co.copy() for v in me.vertices], [tuple(p.vertices) for p in me.polygons])


def cast(tree, origin, direction):
    """Where a ray meets the surface: (point, normal), or None."""
    hit = tree.ray_cast(kit.V(origin), kit.V(direction))
    return (kit.F(hit[0]), kit.F(hit[1])) if hit[0] is not None else None


def nearest(tree, p):
    """The surface point nearest p: (point, normal)."""
    loc, nor, _, _ = tree.find_nearest(kit.V(p))
    return kit.F(loc), kit.F(nor)


def spread(o, gap, rnd, keep=None):
    """Points scattered over a surface, no two nearer than `gap`: [(point, normal), ...]. keep(p, n) filters."""
    a, n = kit.coords(o), kit.normals(o)
    order = list(range(len(a)))
    rnd.shuffle(order)
    grid, out = {}, []
    for i in order:
        c = tuple(int(x // gap) for x in a[i])
        near = (q for dx in (-1, 0, 1) for dy in (-1, 0, 1) for dz in (-1, 0, 1) for q in grid.get((c[0] + dx, c[1] + dy, c[2] + dz), ()))
        if any(((a[i] - q) ** 2).sum() < gap * gap for q in near):
            continue
        p, nn = kit.F(a[i]), kit.F(n[i])
        if keep and not keep(p, nn):
            continue
        grid.setdefault(c, []).append(a[i])
        out.append((p, nn))
    return out


def along(d, n):
    """Direction d laid flat on a surface with normal n."""
    k = sum(d[i] * n[i] for i in range(3))
    return kit.norm(kit.sub(d, kit.mul(n, k)))


def groove(o, path, r, depth):
    """Cuts one groove along a polyline (its depth does not pile up where segments meet)."""
    a = kit.coords(o)
    n = kit.normals(o)
    dmin = np.full(len(a), 1e9)
    for p0, p1 in zip(path, path[1:]):
        A, B = np.array(kit.V(p0)), np.array(kit.V(p1))
        ab = B - A
        t = np.clip(((a - A) @ ab) / max(1e-9, ab @ ab), 0, 1)
        dmin = np.minimum(dmin, np.linalg.norm(a - (A + t[:, None] * ab), axis=1))
    x = np.clip(1 - (dmin / r) ** 2, 0, 1) ** 2
    kit.set_coords(o, a - n * (x * depth)[:, None])


def lay(tree, pts, step=0.01, ray=None):
    """The polyline pressed onto the surface (along `ray`, or to the nearest point): [(point, normal), ...]."""
    dense = []
    for a, b in zip(pts, pts[1:]):
        n = max(1, int(kit.dist(a, b) / step))
        dense += [lerp(a, b, i / n) for i in range(n)]
    dense.append(pts[-1])
    return [ray and cast(tree, p, ray) or nearest(tree, p) for p in dense]


def inlay(o, lines, r=0.003, depth=0.0035, ray=None, tree=None, sink=0.4, wide=3.0, cut=True):
    """Cuts the lines into `o`; returns thin tubes lying in the cuts, for a glow material. tree: the surface as it was
    before other cuts, if there were any."""
    tree = tree or bvh(o)
    laid = [lay(tree, pts, ray=ray) for pts in lines]
    if cut:
        for L in laid:
            groove(o, [p for p, _ in L], r * wide, depth)
    out = []
    for L in laid:
        path = [add(p, kit.mul(n, -depth * sink if cut else r * 0.3)) for p, n in L]
        if len(path) > 1:
            out.append(tube(path, [r * 0.45] + [r] * max(1, len(path) - 2) + [r * 0.3], seg=4, samples=1, name='vein'))
    return out


def veins(o, lines, r=0.003, depth=0.0035, **kw):
    """inlay() as one joined object."""
    return kit.join(inlay(o, lines, r, depth, **kw), 'veins')


def scales(o, rows, size, lift=0.4, aspect=1.25, rnd=None):
    """Overlapping scale plates laid on `o`. rows: [[(point, down-direction), ...], ...], each pressed onto the
    surface. Returns the joined object."""
    import random

    rnd = rnd or random.Random(4)
    tree = bvh(o)
    out = []
    for row in rows:
        for p, down in row:
            at, n = nearest(tree, p)
            s = size * rnd.uniform(0.9, 1.1)
            d = kit.norm(kit.sub(down, kit.mul(n, sum(down[i] * n[i] for i in range(3)))))
            out.append(scale_plate(at, n, d, s, s * aspect, lift))
    return kit.join(out, 'scales')


def scale_plate(at, n, d, w, h, lift=0.4):
    """One pointed scale: root at `at`, hanging along `d`, standing off the surface along `n` at its tip."""
    import bmesh

    side = kit.norm(kit.F(kit.V(n).cross(kit.V(d))))
    bm = bmesh.new()

    def P(x, y, z):
        return bm.verts.new(kit.V(add(at, add(kit.mul(side, x * w), add(kit.mul(d, y * h), kit.mul(n, z * w))))))

    rim = [P(-0.3, -0.25, 0.0), P(-0.52, 0.2, 0.05 + lift * 0.2), P(-0.36, 0.62, 0.05 + lift * 0.45), P(0, 1.0, lift * 0.6), P(0.36, 0.62, 0.05 + lift * 0.45), P(0.52, 0.2, 0.05 + lift * 0.2), P(0.3, -0.25, 0.0)]
    ridge = [P(0, -0.2, 0.1), P(0, 0.35, 0.2 + lift * 0.35)]
    a, b, c, e, f, g, h_ = rim
    r0, r1 = ridge
    for face in ((a, b, r0), (b, r1, r0), (b, c, r1), (c, e, r1), (e, f, r1), (f, g, r1), (g, r0, r1), (g, h_, r0), (h_, a, r0)):
        bm.faces.new(face)
    under = bm.verts.new(kit.V(add(at, kit.mul(n, -0.12 * w))))
    for i in range(7):
        bm.faces.new((rim[(i + 1) % 7], rim[i], under))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    return kit.obj_from_bm(bm, 'scale')
