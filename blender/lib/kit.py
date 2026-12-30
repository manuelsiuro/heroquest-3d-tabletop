"""Modelling kit for the Ashen Vaults miniatures.

Everything here takes and returns *figure coordinates*: x to the figure's
left, y up, z forward (the way the figure faces), in game units (one board
tile = 1.0). That is the frame the game uses, so numbers can be read off the
game directly. Blender is z-up and the figure faces -y; V() converts.

Shapes are plain mesh objects with their transforms applied.
"""

import math

import bmesh
import bpy
import numpy as np
from mathutils import Matrix, Vector

# figure (x, up, fwd) -> Blender (x, -fwd, up)
C3 = Matrix(((1, 0, 0), (0, 0, -1), (0, 1, 0)))


def V(p):
    return Vector((p[0], -p[2], p[1]))


def F(v):
    return (v[0], v[2], -v[1])


def rot_f(r):
    """Rotation given as figure-space Euler angles (x, y, z; applied X then Y then Z as three.js does)."""
    m = Matrix.Rotation(r[0], 3, 'X') @ Matrix.Rotation(r[1], 3, 'Y') @ Matrix.Rotation(r[2], 3, 'Z')
    return C3 @ m @ C3.transposed()


def add(a, b):
    return (a[0] + b[0], a[1] + b[1], a[2] + b[2])


def sub(a, b):
    return (a[0] - b[0], a[1] - b[1], a[2] - b[2])


def mul(a, k):
    return (a[0] * k, a[1] * k, a[2] * k)


def lerp(a, b, t):
    return (a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t)


def dist(a, b):
    return math.sqrt(sum((a[i] - b[i]) ** 2 for i in range(3)))


def norm(a):
    l = math.sqrt(sum(x * x for x in a)) or 1.0
    return (a[0] / l, a[1] / l, a[2] / l)


def dot(a, b):
    return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]


def cross(a, b):
    return (a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0])


def curve(pts, x):
    """Reads y(x) off a polyline: pts = [(x, y), ...] sorted by x, flat beyond its ends."""
    if x <= pts[0][0]:
        return pts[0][1]
    for (x0, y0), (x1, y1) in zip(pts, pts[1:]):
        if x <= x1:
            return y0 + (y1 - y0) * (x - x0) / (x1 - x0)
    return pts[-1][1]


def profile(pts, y):
    """Reads a value (a radius) at a height off pts = [(value, height), ...] listed from the top down."""
    if y >= pts[0][1]:
        return pts[0][0]
    for (r0, y0), (r1, y1) in zip(pts, pts[1:]):
        if y >= y1:
            return r0 + (r1 - r0) * (y0 - y) / (y0 - y1)
    return pts[-1][0]


def on_path(path, t):
    """The point at t (0..1) of a polyline, by its points and not by its length."""
    x = t * (len(path) - 1)
    i = min(int(x), len(path) - 2)
    return lerp(path[i], path[i + 1], x - i)


# ---------------------------------------------------------------- objects


_state = {}


def reset_scene():
    """An empty scene. One that has no object yet is kept, with the paints a recipe may already have made."""
    if _state.get('ready') and not bpy.data.objects:
        return bpy.context.scene
    _state['ready'] = True
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    scene.unit_settings.system = 'METRIC'
    scene.render.fps = 30
    return scene


def start():
    """A new scene, whatever is in this one."""
    _state.clear()
    return reset_scene()


def obj_from_bm(bm, name):
    me = bpy.data.meshes.new(name)
    bm.normal_update()
    bm.to_mesh(me)
    bm.free()
    o = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(o)
    for p in me.polygons:
        p.use_smooth = True
    return o


def activate(o):
    bpy.ops.object.select_all(action='DESELECT')
    o.select_set(True)
    bpy.context.view_layer.objects.active = o


def apply_mod(o, mod):
    activate(o)
    bpy.ops.object.modifier_apply(modifier=mod.name)


def join(objs, name=None):
    objs = [o for o in objs if o is not None]
    if len(objs) == 1:
        if name:
            objs[0].name = name
        return objs[0]
    bpy.ops.object.select_all(action='DESELECT')
    for o in objs:
        o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]
    bpy.ops.object.join()
    o = bpy.context.view_layer.objects.active
    if name:
        o.name = name
    return o


def copy(o, name=None):
    c = o.copy()
    c.data = o.data.copy()
    bpy.context.scene.collection.objects.link(c)
    if name:
        c.name = name
    return c


def delete(o):
    me = o.data
    bpy.data.objects.remove(o, do_unlink=True)
    if me and me.users == 0:
        bpy.data.meshes.remove(me)


def clear_leftovers(keep):
    """Deletes the meshes a recipe made on the way and did not add (a trial shape, a tool): anything left
    in the scene would shade the bake and show in the pictures."""
    names = {o.name for o in keep}
    for o in [o for o in bpy.context.scene.objects if o.type == 'MESH' and o.name not in names]:
        delete(o)


def tri_count(o):
    return sum(len(p.vertices) - 2 for p in o.data.polygons)


def coords(o):
    """Vertex positions as an (n, 3) array in Blender coordinates."""
    a = np.empty(len(o.data.vertices) * 3, dtype=np.float64)
    o.data.vertices.foreach_get('co', a)
    return a.reshape(-1, 3)


def set_coords(o, a):
    o.data.vertices.foreach_set('co', np.asarray(a, dtype=np.float64).ravel())
    o.data.update()


def normals(o):
    a = np.empty(len(o.data.vertices) * 3, dtype=np.float64)
    o.data.vertex_normals.foreach_get('vector', a)
    return a.reshape(-1, 3)


def transform(o, at=(0, 0, 0), rot=(0, 0, 0), scale=1.0, pivot=(0, 0, 0)):
    """Rotates (figure Euler) and scales about `pivot`, then moves by `at`."""
    s = scale if isinstance(scale, (tuple, list)) else (scale, scale, scale)
    S = Matrix.Diagonal((s[0], s[2], s[1]))
    M = rot_f(rot) @ S
    a = coords(o) - np.array(V(pivot))
    a = a @ np.array(M).T + np.array(V(pivot)) + np.array(V(at))
    set_coords(o, a)
    return o


# ---------------------------------------------------------------- primitives


def _frame(axis, hint=(0, 0, 1)):
    """Two unit vectors across `axis` (Blender coords): u sideways, v towards the hint (figure forward by default)."""
    axis = axis.normalized()
    h = V(hint)
    v = h - axis * h.dot(axis)
    if v.length < 1e-4:
        h = V((1, 0, 0))
        v = h - axis * h.dot(axis)
    v.normalize()
    u = v.cross(axis).normalized()
    return u, v


def _rings(rings, name, seg):
    """rings: list of (centre, u, v, ru, rv). Builds a closed skin over them."""
    bm = bmesh.new()
    loops = []
    for c, u, v, ru, rv in rings:
        loop = []
        for i in range(seg):
            a = 2 * math.pi * i / seg
            loop.append(bm.verts.new(c + u * (math.cos(a) * ru) + v * (math.sin(a) * rv)))
        loops.append(loop)
    for a, b in zip(loops, loops[1:]):
        for i in range(seg):
            j = (i + 1) % seg
            bm.faces.new((a[i], a[j], b[j], b[i]))
    c = bm.verts.new(rings[0][0])
    for i in range(seg):
        bm.faces.new((c, loops[0][(i + 1) % seg], loops[0][i]))
    c = bm.verts.new(rings[-1][0])
    for i in range(seg):
        bm.faces.new((c, loops[-1][i], loops[-1][(i + 1) % seg]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    return obj_from_bm(bm, name)


def ball(c, r, sq=(1, 1, 1), rot=(0, 0, 0), sub=3, name='ball'):
    """An ellipsoid: radius r, stretched by sq along the figure's x, y (up) and z (forward)."""
    bm = bmesh.new()
    bmesh.ops.create_icosphere(bm, subdivisions=sub, radius=1.0)
    M = Matrix.Translation(V(c)) @ rot_f(rot).to_4x4() @ Matrix.Diagonal((r * sq[0], r * sq[2], r * sq[1], 1))
    bmesh.ops.transform(bm, matrix=M, verts=bm.verts)
    return obj_from_bm(bm, name)


def limb(a, b, r0, r1, bulge=0.0, at=0.4, sq=1.0, seg=14, rings=8, hint=(0, 0, 1), name='limb'):
    """A tapered capsule from a to b. `bulge` swells it (a muscle belly) around `at` (0..1);
    `sq` flattens it front to back (or along `hint`)."""
    A, B = V(a), V(b)
    axis = B - A
    L = axis.length
    axis.normalize()
    u, v = _frame(axis, hint)
    out = []
    cap = 4
    for i in range(1, cap + 1):  # rounded start
        ph = (math.pi / 2) * (1 - i / cap)
        out.append((A - axis * (r0 * math.sin(ph) * 0.9), u, v, r0 * math.cos(ph), r0 * math.cos(ph) * sq))
    for i in range(1, rings):
        t = i / rings
        r = r0 + (r1 - r0) * t
        w = math.exp(-((t - at) / 0.28) ** 2)
        r += bulge * w
        out.append((A + axis * (L * t), u, v, r, r * sq))
    for i in range(cap + 1):  # rounded end
        ph = (math.pi / 2) * (i / cap)
        if i == cap:
            break
        out.append((B + axis * (r1 * math.sin(ph) * 0.9), u, v, r1 * math.cos(ph), r1 * math.cos(ph) * sq))
    return _rings(out, name, seg)


def _spline(points, samples):
    """Catmull-Rom through the points (Blender vectors)."""
    P = [points[0]] + list(points) + [points[-1]]
    out = []
    for i in range(1, len(P) - 2):
        p0, p1, p2, p3 = P[i - 1], P[i], P[i + 1], P[i + 2]
        for s in range(samples):
            t = s / samples
            out.append(
                0.5
                * (
                    (2 * p1)
                    + (-p0 + p2) * t
                    + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t * t
                    + (-p0 + 3 * p1 - 3 * p2 + p3) * t * t * t
                )
            )
    out.append(points[-1])
    return out


def tube(points, radii, seg=10, sq=1.0, samples=4, hint=(0, 0, 1), name='tube'):
    """A smooth tube through `points` (figure coords). `radii` is one radius or one per point
    (0 at an end makes a spike). Tails, horns, staffs, hair locks, straps."""
    pts = [V(p) for p in points]
    if not isinstance(radii, (list, tuple)):
        radii = [radii] * len(pts)
    path = _spline(pts, samples) if len(pts) > 2 else [pts[0].lerp(pts[1], i / samples) for i in range(samples + 1)]
    n = len(path)
    rr = []
    for i in range(n):
        x = i / (n - 1) * (len(radii) - 1)
        k = min(int(x), len(radii) - 2)
        rr.append(radii[k] + (radii[k + 1] - radii[k]) * (x - k))
    # parallel transport
    tan = (path[1] - path[0]).normalized()
    u, v = _frame(tan, hint)
    out = []
    for i in range(n):
        t = (path[min(i + 1, n - 1)] - path[max(i - 1, 0)]).normalized()
        axis = tan.cross(t)
        if axis.length > 1e-6:
            q = Matrix.Rotation(math.asin(min(1.0, axis.length)), 3, axis.normalized())
            u = (q @ u).normalized()
            v = (q @ v).normalized()
        tan = t
        out.append((path[i], u, v, max(rr[i], 1e-4), max(rr[i] * sq, 1e-4)))
    return _rings(out, name, seg)


def lathe(profile, c=(0, 0, 0), seg=28, sq=1.0, rot=(0, 0, 0), name='lathe'):
    """Spins a profile [(radius, height), ...] round the up axis at `c`. `sq` flattens it front to back.
    A radius of 0 at an end closes it to a point."""
    bm = bmesh.new()
    R = rot_f(rot)
    C = V(c)
    loops = []
    for r, y in profile:
        if r <= 1e-6:
            loops.append([bm.verts.new(C + R @ V((0, y, 0)))])
        else:
            loops.append([bm.verts.new(C + R @ V((math.cos(2 * math.pi * i / seg) * r, y, math.sin(2 * math.pi * i / seg) * r * sq))) for i in range(seg)])
    for a, b in zip(loops, loops[1:]):
        for i in range(seg):
            j = (i + 1) % seg
            if len(a) == 1 and len(b) == 1:
                continue
            if len(a) == 1:
                bm.faces.new((a[0], b[i], b[j]))
            elif len(b) == 1:
                bm.faces.new((a[i], b[0], a[j]))
            else:
                bm.faces.new((a[i], b[i], b[j], a[j]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    return obj_from_bm(bm, name)


def box(c, size, rot=(0, 0, 0), bevel=0.0, bseg=2, name='box'):
    """A box of size (x, y up, z forward) centred at c, with rounded edges."""
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    bmesh.ops.transform(bm, matrix=Matrix.Diagonal((size[0], size[2], size[1], 1)), verts=bm.verts)
    if bevel > 0:
        bmesh.ops.bevel(bm, geom=bm.edges[:], offset=bevel, segments=bseg, affect='EDGES', profile=0.5)
    bmesh.ops.transform(bm, matrix=Matrix.Translation(V(c)) @ rot_f(rot).to_4x4(), verts=bm.verts)
    return obj_from_bm(bm, name)


def plate(outline, thick, at=(0, 0, 0), rot=(0, 0, 0), bevel=0.0, bseg=2, name='plate'):
    """A flat shape cut from an outline [(x, y), ...] (x sideways, y up), `thick` deep, standing in the
    figure's x-y plane at `at` until rotated. Shields, axe heads, buckles, plates."""
    bm = bmesh.new()
    front = [bm.verts.new(V((x, y, thick / 2))) for x, y in outline]
    back = [bm.verts.new(V((x, y, -thick / 2))) for x, y in outline]
    n = len(outline)
    bm.faces.new(front)
    bm.faces.new(list(reversed(back)))
    for i in range(n):
        j = (i + 1) % n
        bm.faces.new((front[i], back[i], back[j], front[j]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    if bevel > 0:
        bmesh.ops.bevel(bm, geom=bm.edges[:], offset=bevel, segments=bseg, affect='EDGES', profile=0.5)
    bmesh.ops.triangulate(bm, faces=[f for f in bm.faces if len(f.verts) > 4])
    bmesh.ops.transform(bm, matrix=Matrix.Translation(V(at)) @ rot_f(rot).to_4x4(), verts=bm.verts)
    return obj_from_bm(bm, name)


def blade(base, tip, width, thick, taper=0.72, point=0.16, curve=0.0, single=False, steps=10, name='blade'):
    """A blade from base to tip with a ridge down the middle. `taper` is the width left near the tip,
    `point` the share of the length that narrows to the point, `curve` bends it (sabres),
    `single` gives one cutting edge (a flat back)."""
    A, B = V(base), V(tip)
    axis = B - A
    L = axis.length
    axis.normalize()
    u, v = _frame(axis, (0, 0, 1))  # u = across the flat, v = through the thickness
    bm = bmesh.new()
    loops = []
    for i in range(steps + 1):
        t = i / steps
        w = width * (1 - (1 - taper) * t)
        if t > 1 - point:
            w *= max(0.0, (1 - t) / point)
        th = thick * (1 - 0.5 * t)
        c = A + axis * (L * t) + u * (curve * math.sin(t * math.pi * 0.5) ** 2 * L)
        if i == steps:
            loops.append([bm.verts.new(c)])
            continue
        e0 = c + u * (w / 2)
        e1 = c - u * (w / 2)
        if single:
            loops.append([bm.verts.new(e0), bm.verts.new(c + v * (th / 2) - u * (w * 0.35)), bm.verts.new(e1 + v * (th * 0.35)), bm.verts.new(e1 - v * (th * 0.35)), bm.verts.new(c - v * (th / 2) - u * (w * 0.35))])
        else:
            loops.append([bm.verts.new(e0), bm.verts.new(c + v * (th / 2)), bm.verts.new(e1), bm.verts.new(c - v * (th / 2))])
    for a, b in zip(loops, loops[1:]):
        n = len(a)
        for i in range(n):
            j = (i + 1) % n
            if len(b) == 1:
                bm.faces.new((a[i], a[j], b[0]))
            else:
                bm.faces.new((a[i], a[j], b[j], b[i]))
    bm.faces.new(list(reversed(loops[0])))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    o = obj_from_bm(bm, name)
    for p in o.data.polygons:
        p.use_smooth = False
    return o


def sheet(fn, nu=12, nv=12, thick=0.008, name='sheet'):
    """A surface fn(u, v) -> point (u, v in 0..1), given thickness. Capes, tabards, banners, wings."""
    bm = bmesh.new()
    grid = [[bm.verts.new(V(fn(i / nu, j / nv))) for j in range(nv + 1)] for i in range(nu + 1)]
    for i in range(nu):
        for j in range(nv):
            bm.faces.new((grid[i][j], grid[i + 1][j], grid[i + 1][j + 1], grid[i][j + 1]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    o = obj_from_bm(bm, name)
    if thick > 0:
        m = o.modifiers.new('solid', 'SOLIDIFY')
        m.thickness = thick
        m.offset = 0
        apply_mod(o, m)
    return o


def ring(c, R, r, sq=1.0, rot=(0, 0, 0), seg=28, rseg=8, flat=1.0, name='ring'):
    """A band round the up axis at c: major radius R (×sq front to back), thickness r (×flat in height).
    Belts, collars, crown bands, bracers."""
    bm = bmesh.new()
    M = rot_f(rot)
    C = V(c)
    loops = []
    for i in range(seg):
        a = 2 * math.pi * i / seg
        loop = []
        for k in range(rseg):
            b = 2 * math.pi * k / rseg
            rad = 1 + (r / R) * math.cos(b)
            p = (math.cos(a) * R * rad, math.sin(b) * r * flat, math.sin(a) * R * sq * rad)
            loop.append(bm.verts.new(C + M @ V(p)))
        loops.append(loop)
    for i in range(seg):
        a, b = loops[i], loops[(i + 1) % seg]
        for k in range(rseg):
            j = (k + 1) % rseg
            bm.faces.new((a[k], b[k], b[j], a[j]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    return obj_from_bm(bm, name)


# ---------------------------------------------------------------- modifiers


def subdiv(o, levels=1):
    m = o.modifiers.new('sub', 'SUBSURF')
    m.levels = levels
    m.render_levels = levels
    apply_mod(o, m)
    return o


def bevel(o, width, seg=2, angle=0.6):
    m = o.modifiers.new('bev', 'BEVEL')
    m.width = width
    m.segments = seg
    m.limit_method = 'ANGLE'
    m.angle_limit = angle
    apply_mod(o, m)
    return o


def solidify(o, thick, offset=0.0):
    m = o.modifiers.new('solid', 'SOLIDIFY')
    m.thickness = thick
    m.offset = offset
    apply_mod(o, m)
    return o


def smooth(o, factor=0.5, repeat=2):
    m = o.modifiers.new('smooth', 'SMOOTH')
    m.factor = factor
    m.iterations = repeat
    apply_mod(o, m)
    return o


def remesh(o, voxel=0.006, smooth_passes=2):
    """Fuses overlapping shapes into one skin (voxel remesh), then relaxes it."""
    m = o.modifiers.new('remesh', 'REMESH')
    m.mode = 'VOXEL'
    m.voxel_size = voxel
    m.use_smooth_shade = True
    apply_mod(o, m)
    if smooth_passes:
        smooth(o, 0.6, smooth_passes)
    for p in o.data.polygons:
        p.use_smooth = True
    return o


def cut(o, cutter, keep_cutter=False):
    """Carves `cutter` out of `o`."""
    m = o.modifiers.new('cut', 'BOOLEAN')
    m.operation = 'DIFFERENCE'
    m.object = cutter
    m.solver = 'EXACT'
    apply_mod(o, m)
    if not keep_cutter:
        delete(cutter)
    # a cutter face exactly tangent to the target can leave nothing, without an error
    if len(o.data.polygons) == 0:
        raise RuntimeError(f'cut() left nothing of {o.name}: move the cutter a little')
    return o


def keep(o, shape):
    """What of `o` lies inside `shape`."""
    m = o.modifiers.new('keep', 'BOOLEAN')
    m.operation, m.object, m.solver = 'INTERSECT', shape, 'EXACT'
    apply_mod(o, m)
    delete(shape)
    return o


def noise_displace(o, strength, scale, seed=0):
    """Organic unevenness: moves each vertex by smooth noise (rock, flesh, hammered plate, worn cloth)."""
    from mathutils import noise as mnoise

    a = coords(o)
    n = normals(o)
    off = Vector((seed * 13.1, seed * 7.7, seed * 3.3))
    for i in range(len(a)):
        p = Vector(a[i]) / scale + off
        a[i] += n[i] * (mnoise.noise(p) * strength)
    set_coords(o, a)
    return o


def shade_flat(o):
    for p in o.data.polygons:
        p.use_smooth = False
    return o


# ---------------------------------------------------------------- sculpting by script


def _falloff(d, r):
    x = np.clip(1 - (d / r) ** 2, 0, 1)
    return x * x


def inflate(o, c, r, amount):
    """Pushes the surface out (or in, with a negative amount) around point c, like the Inflate brush."""
    a = coords(o)
    n = normals(o)
    d = np.linalg.norm(a - np.array(V(c)), axis=1)
    a += n * (_falloff(d, r) * amount)[:, None]
    set_coords(o, a)
    return o


def crease(o, p0, p1, r, depth):
    """Cuts a groove (or raises a ridge with a negative depth) along the line p0-p1."""
    a = coords(o)
    n = normals(o)
    A = np.array(V(p0))
    B = np.array(V(p1))
    ab = B - A
    t = np.clip(((a - A) @ ab) / max(1e-9, ab @ ab), 0, 1)
    d = np.linalg.norm(a - (A + t[:, None] * ab), axis=1)
    a -= n * (_falloff(d, r) * depth)[:, None]
    set_coords(o, a)
    return o


def fuse(objs, voxel=0.004, relax=1, name='fused'):
    """Joins shapes and fuses them into one skin: an ad-hoc sculpted lump (a boot, a skull, a bundle)."""
    o = join(objs, name)
    return remesh(o, voxel, relax)


def smoothstep(a, b, x):
    if a == b:
        return 0.0 if x < a else 1.0
    t = max(0.0, min(1.0, (x - a) / (b - a)))
    return t * t * (3 - 2 * t)


def deform(o, fn):
    """Moves every vertex: fn((x, y, z) in figure coords) -> (x, y, z)."""
    a = coords(o)
    for i in range(len(a)):
        x, y, z = fn((a[i][0], a[i][2], -a[i][1]))
        a[i] = (x, -z, y)
    set_coords(o, a)
    return o


def aim(o, direction, at=(0, 0, 0), roll=0.0):
    """Points a shape built along +y (a spike, a tube, a blade) along `direction`, turned by
    `roll` about that direction, and moves it to `at`. Figure coordinates."""
    d = V(direction).normalized()
    q = V((0, 1, 0)).rotation_difference(d)
    m = Matrix.Translation(V(at)) @ (Matrix.Rotation(roll, 4, d) @ q.to_matrix().to_4x4())
    o.data.transform(m)
    o.data.update()
    return o


def aim_flat(o, d, at, x):
    """As aim(), for a shape whose turn about `d` matters: its local x points along `x` (made square to d)."""
    d = norm(d)
    u = norm(sub(x, mul(d, dot(x, d))))
    w = cross(u, d)
    return deform(o, lambda p: tuple(at[i] + u[i] * p[0] + d[i] * p[1] + w[i] * p[2] for i in range(3)))


def curvature(o):
    """Stores two float attributes on the mesh for the painted materials: 'curv' (fine: edges and
    creases) and 'form' (broad: swells and hollows). 0.5 is flat, above is convex, below concave."""
    me = o.data
    n = len(me.vertices)
    if n == 0 or len(me.edges) == 0:
        return
    co = coords(o)
    nor = normals(o)
    e = np.empty(len(me.edges) * 2, dtype=np.int64)
    me.edges.foreach_get('vertices', e)
    e = e.reshape(-1, 2)
    deg = np.zeros(n)
    np.add.at(deg, e[:, 0], 1)
    np.add.at(deg, e[:, 1], 1)
    deg[deg == 0] = 1
    acc = np.zeros((n, 3))
    np.add.at(acc, e[:, 0], co[e[:, 1]])
    np.add.at(acc, e[:, 1], co[e[:, 0]])
    el = np.linalg.norm(co[e[:, 0]] - co[e[:, 1]], axis=1)
    L = np.zeros(n)
    np.add.at(L, e[:, 0], el)
    np.add.at(L, e[:, 1], el)
    L = np.maximum(L / deg, 1e-6)
    d = ((co - acc / deg[:, None]) * nor).sum(axis=1) / L

    def relax(v, passes):
        for _ in range(passes):
            a = np.bincount(e[:, 0], weights=v[e[:, 1]], minlength=n) + np.bincount(e[:, 1], weights=v[e[:, 0]], minlength=n)
            v = 0.5 * v + 0.5 * a / deg
        return v

    fine = relax(d, 3)
    # form: how much a spot bulges or sinks compared with its surroundings (curvature in
    # world units, a narrow blur minus a wide one), so a thin limb does not count as a bulge.
    # The blur is counted in edges, so a finer mesh (a head) needs more passes to cover the
    # same distance; without that, remesh ripple on a smooth dome is painted as a rash of dots.
    # (a few very short edges must not outweigh all others and whiten everything near them)
    k = d * 0.02 / np.maximum(L, 0.35 * np.median(L))
    fine_mesh = float(np.clip(0.0055 / max(np.median(L), 1e-6), 1.0, 3.0))
    near = relax(k, int(round(5 * fine_mesh ** 2)))
    far = relax(near, int(round(36 * fine_mesh ** 2)))
    for name, v in (('curv', 0.5 + fine * 0.5), ('form', 0.5 + (near - far) * 1.6)):
        at = me.attributes.get(name) or me.attributes.new(name, 'FLOAT', 'POINT')
        at.data.foreach_set('value', np.clip(v, 0, 1).astype(np.float32))
