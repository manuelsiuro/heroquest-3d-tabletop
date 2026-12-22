"""From a high-detail model to one game mesh: each part reduced to its share of the triangle budget,
joined, and unwrapped. Used by figures (figure.py) and by props (prop.py); also the see-through layer both may have."""

import math

import bpy
import numpy as np

from . import kit
from .mats import srgb


def lowpoly(high, tris, name):
    """One game mesh: each part decimated to its share of the triangle budget, then joined.
    A part of detail 0 is baked only: scales, rivets, engravings lying close on another part's surface."""
    high = [h for h in high if h[1] > 0]
    areas = []
    for o, detail, _ in high:
        a = sum(p.area for p in o.data.polygons)
        areas.append(math.sqrt(max(a, 1e-8)) * detail)
    # each part gets at least a floor, never more than it has
    floor = 24
    counts = [kit.tri_count(o) for o, _, _ in high]
    share = [0.0] * len(high)
    left = tris
    free = set(range(len(high)))
    for _ in range(6):
        total = sum(areas[i] for i in free) or 1.0
        done = set()
        for i in free:
            want = max(floor, left * areas[i] / total)
            if want >= counts[i]:
                share[i] = counts[i]
                done.add(i)
        if not done:
            for i in free:
                share[i] = max(floor, left * areas[i] / total)
            break
        left -= sum(share[i] for i in done)
        free -= done
        if not free:
            break
    lows = []
    for (o, _, uvk), want, have in zip(high, share, counts):
        c = kit.copy(o, o.name + '_low')
        for attr in ('curv', 'form'):
            at = c.data.attributes.get(attr)
            if at:
                c.data.attributes.remove(at)
        # triangulate first so the ratio means triangles
        m = c.modifiers.new('tri', 'TRIANGULATE')
        kit.apply_mod(c, m)
        have = len(c.data.polygons)
        if want < have * 0.97:
            m = c.modifiers.new('dec', 'DECIMATE')
            m.ratio = max(0.002, want / have)
            m.use_collapse_triangulate = True
            kit.apply_mod(c, m)
        c.data.materials.clear()
        c.data.polygons.foreach_set('material_index', [0] * len(c.data.polygons))
        at = c.data.attributes.new('uvk', 'FLOAT', 'FACE')
        at.data.foreach_set('value', np.full(len(c.data.polygons), uvk, dtype=np.float32))
        lows.append(c)
    low = kit.join(lows, name)
    low.data.name = name
    low.data.validate()
    for p in low.data.polygons:
        p.use_smooth = True
    return low


def _overlap(me, uv, size=512):
    """The share of the used texture that more than one triangle claims."""
    me.calc_loop_triangles()
    tri = np.empty(len(me.loop_triangles) * 3, dtype=np.int32)
    me.loop_triangles.foreach_get('loops', tri)
    count = np.zeros((size, size), dtype=np.int32)
    for t in uv[tri].reshape(-1, 3, 2) * size:
        x0, y0 = np.clip(np.floor(t.min(axis=0)).astype(int), 0, size - 1)
        x1, y1 = np.clip(np.ceil(t.max(axis=0)).astype(int), 0, size - 1)
        x, y = np.meshgrid(np.arange(x0, x1 + 1) + 0.5, np.arange(y0, y1 + 1) + 0.5)
        e = [(t[(i + 1) % 3][0] - t[i][0]) * (y - t[i][1]) - (t[(i + 1) % 3][1] - t[i][1]) * (x - t[i][0]) for i in range(3)]
        inside = ((e[0] > 0) & (e[1] > 0) & (e[2] > 0)) | ((e[0] < 0) & (e[1] < 0) & (e[2] < 0))
        count[y0:y1 + 1, x0:x1 + 1] += inside
    return float((count > 1).sum()) / max(1, int((count > 0).sum()))


def _uv_area(me, uv):
    """The area each face takes in the texture."""
    out = np.zeros(len(me.polygons))
    for p in me.polygons:
        q = uv[list(p.loop_indices)].astype(np.float64)
        x, y = q[:, 0], q[:, 1]
        out[p.index] = abs(np.dot(x, np.roll(y, -1)) - np.dot(y, np.roll(x, -1))) / 2
    return out


def _join_scraps(low, method, small=14):
    """Lays the texture out again in fewer pieces: a scrap of a few triangles joins the neighbour it shares the
    longest border with, if both face about the same way. Relief breaks wherever two pieces meet."""
    from bpy_extras import mesh_utils

    me = low.data
    n = len(me.polygons)
    face_n = np.empty(n * 3, dtype=np.float64)
    me.polygons.foreach_get('normal', face_n)
    face_n = face_n.reshape(-1, 3)
    area = np.empty(n, dtype=np.float64)
    me.polygons.foreach_get('area', area)
    piece = np.empty(n, dtype=int)
    faces = {}
    for i, isl in enumerate(mesh_utils.mesh_linked_uv_islands(me)):
        piece[list(isl)] = i
        faces[i] = list(isl)
    at = {}  # edge -> its faces
    for p in me.polygons:
        for k in p.edge_keys:
            at.setdefault(k, []).append(p.index)
    co = [v.co for v in me.vertices]
    near = [[] for _ in range(n)]
    for (a, b), fs in at.items():
        if len(fs) == 2:
            d = (co[a] - co[b]).length
            near[fs[0]].append((fs[1], d))
            near[fs[1]].append((fs[0], d))
    mean = {i: (face_n[f] * area[f][:, None]).sum(0) for i, f in faces.items()}
    unit = lambda v: v / (np.linalg.norm(v) or 1.0)
    for limit in (0.55, 0.3, 0.1):  # the best matches first
        moved = True
        while moved:
            moved = False
            for i in sorted(faces, key=lambda j: len(faces[j])):
                if i not in faces or len(faces[i]) > small:
                    continue
                border = {}
                for f in faces[i]:
                    for g, d in near[f]:
                        if piece[g] != i:
                            border[piece[g]] = border.get(piece[g], 0.0) + d
                for j in sorted(border, key=border.get, reverse=True):
                    if (face_n[faces[i]] @ unit(mean[i] + mean[j])).min() > limit:
                        piece[faces[i]] = j
                        faces[j] += faces.pop(i)
                        mean[j] = mean[j] + mean.pop(i)
                        moved = True
                        break
    kit.activate(low)
    for e in me.edges:
        fs = at.get(e.key, [])
        e.use_seam = len(fs) != 2 or bool(piece[fs[0]] != piece[fs[1]])
    uv = np.empty(len(me.loops) * 2, dtype=np.float32)
    me.uv_layers.active.data.foreach_get('uv', uv)
    was = uv.reshape(-1, 2).copy()
    bpy.ops.object.mode_set(mode='EDIT')
    bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.uv.unwrap(method=method, fill_holes=True, margin=0.003)
    bpy.ops.object.mode_set(mode='OBJECT')
    for e in me.edges:
        e.use_seam = False
    me.uv_layers.active.data.foreach_get('uv', uv)
    now = uv.reshape(-1, 2)
    # a piece Blender could not flatten (squashed to almost nothing) goes back to its first layout
    share = _uv_area(me, now) / np.maximum(area, 1e-12)
    usual = float(np.median(share))
    for f in faces.values():
        if (share[f] < usual * 0.04).mean() > 0.2:
            loops = [li for pi in f for li in me.polygons[pi].loop_indices]
            now[loops] = was[loops] * math.sqrt(usual / max(1e-12, float(np.median(_uv_area(me, was)[f] / np.maximum(area[f], 1e-12)))))
    me.uv_layers.active.data.foreach_set('uv', now.ravel())
    kit.activate(low)
    bpy.ops.object.mode_set(mode='EDIT')
    bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.uv.select_all(action='SELECT')
    bpy.ops.uv.pack_islands(margin=0.003)
    bpy.ops.object.mode_set(mode='OBJECT')
    return len(faces)


def unwrap(low, careful=False):
    """Lays the texture out. Joining scraps can blow one piece up and squeeze all the others to nothing
    (whole creatures came out in one flat colour): the result is measured, and laid out another way if so."""
    me = low.data
    k = np.empty(len(me.polygons), dtype=np.float32)
    me.attributes['uvk'].data.foreach_get('value', k)
    me.attributes.remove(me.attributes['uvk'])
    used = 0.0
    for method in ('ANGLE_BASED', 'CONFORMAL', None) if careful else (None,):
        _lay_out(low, k, method)
        uv = np.empty(len(me.loops) * 2, dtype=np.float32)
        me.uv_layers.active.data.foreach_get('uv', uv)
        used = float(_uv_area(me, uv.reshape(-1, 2)).sum())
        if used > 0.08:  # (false for a layout that is not a number, too)
            return
        print(f'  layout {method}: only {used:.4f} of the texture used')
    raise RuntimeError(f'{low.name}: no usable texture layout')


def _lay_out(low, k, method):
    from bpy_extras import mesh_utils

    # big islands bake best, but a curled part (a rolled scroll, a tail) can fold over itself: its two
    # layers would share texels. Then flatter, smaller islands are used.
    best = None
    for angle in (84, 70, 55, 40):
        kit.activate(low)
        bpy.ops.object.mode_set(mode='EDIT')
        bpy.ops.mesh.select_all(action='SELECT')
        bpy.ops.uv.smart_project(angle_limit=math.radians(angle), island_margin=0.003, area_weight=0.0, correct_aspect=True, scale_to_bounds=False)
        bpy.ops.object.mode_set(mode='OBJECT')
        uv = np.empty(len(low.data.loops) * 2, dtype=np.float32)
        low.data.uv_layers.active.data.foreach_get('uv', uv)
        share = _overlap(low.data, uv.reshape(-1, 2))
        if best is None or share < best[0] * 0.5:
            best = (share, uv)
        if best[0] < 0.001:
            break
    low.data.uv_layers.active.data.foreach_set('uv', best[1])
    if method:
        _join_scraps(low, method)
        uv = np.empty(len(low.data.loops) * 2, dtype=np.float32)
        low.data.uv_layers.active.data.foreach_get('uv', uv)
        if _overlap(low.data, uv.reshape(-1, 2)) > max(0.004, best[0]):  # a joined piece folds over itself
            low.data.uv_layers.active.data.foreach_set('uv', best[1])
    kit.activate(low)
    bpy.ops.object.mode_set(mode='EDIT')
    bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.uv.select_all(action='SELECT')
    bpy.ops.uv.average_islands_scale()
    bpy.ops.object.mode_set(mode='OBJECT')
    # more texture for the parts that deserve it (faces), less for the base
    me = low.data
    uv = np.empty(len(me.loops) * 2, dtype=np.float32)
    me.uv_layers.active.data.foreach_get('uv', uv)
    uv = uv.reshape(-1, 2)
    for island in mesh_utils.mesh_linked_uv_islands(me):
        f = math.sqrt(float(np.mean(k[island])))
        if abs(f - 1) < 0.02:
            continue
        loops = [li for pi in island for li in me.polygons[pi].loop_indices]
        c = uv[loops].mean(axis=0)
        uv[loops] = c + (uv[loops] - c) * f
    me.uv_layers.active.data.foreach_set('uv', uv.ravel())
    kit.activate(low)
    bpy.ops.object.mode_set(mode='EDIT')
    bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.uv.select_all(action='SELECT')
    bpy.ops.uv.pack_islands(margin=0.003)
    bpy.ops.object.mode_set(mode='OBJECT')


def ghost_layer(ghosts, name, tris):
    """The see-through part of a model (slime, ghosts, crystal, glass): its parts reduced and joined into one
    mesh with one plain material, coloured per vertex. ghosts: [dict(obj, color, top, alpha, glow, rough, detail)];
    `top` is the colour at the part's highest point (default: the same), alpha a number or (bottom, top)."""
    lows = []
    areas = [math.sqrt(sum(p.area for p in g['obj'].data.polygons)) * g['detail'] for g in ghosts]
    for g, area in zip(ghosts, areas):
        o = g['obj']
        m = o.modifiers.new('tri', 'TRIANGULATE')
        kit.apply_mod(o, m)
        have = len(o.data.polygons)
        want = max(24, tris * area / sum(areas))
        if want < have * 0.97:
            m = o.modifiers.new('dec', 'DECIMATE')
            m.ratio = want / have
            m.use_collapse_triangulate = True
            kit.apply_mod(o, m)
        a = kit.coords(o)
        z0, z1 = a[:, 2].min(), a[:, 2].max()
        t = ((a[:, 2] - z0) / max(1e-6, z1 - z0))[:, None]
        c0, c1 = np.array(srgb(g['color'])[:3]), np.array(srgb(g['top'] or g['color'])[:3])
        a0, a1 = g['alpha'] if isinstance(g['alpha'], tuple) else (g['alpha'], g['alpha'])
        rgba = np.concatenate([c0 + (c1 - c0) * t, a0 + (a1 - a0) * t], axis=1).astype(np.float32)
        for at in ('curv', 'form'):
            if o.data.attributes.get(at):
                o.data.attributes.remove(o.data.attributes[at])
        col = o.data.color_attributes.new('Color', 'FLOAT_COLOR', 'POINT')
        col.data.foreach_set('color', rgba.ravel())
        o.data.materials.clear()
        for p in o.data.polygons:
            p.use_smooth = not g.get('flat')
        lows.append(o)
    low = kit.join(lows, name + '_ghost')
    low.data.name = name + '_ghost'
    first = ghosts[0]
    mat = bpy.data.materials.new(name + '_ghost')
    try:
        mat.use_nodes = True
    except Exception:
        pass
    t = mat.node_tree
    b = next(n for n in t.nodes if n.type == 'BSDF_PRINCIPLED')
    vc = t.nodes.new('ShaderNodeVertexColor')
    vc.layer_name = 'Color'
    t.links.new(vc.outputs['Color'], b.inputs['Base Color'])
    t.links.new(vc.outputs['Alpha'], b.inputs['Alpha'])
    b.inputs['Roughness'].default_value = first['rough']
    if first['glow'] > 0:
        b.inputs['Emission Color'].default_value = srgb(first['color'])
        b.inputs['Emission Strength'].default_value = first['glow']
    mat.use_backface_culling = True
    if hasattr(mat, 'surface_render_method'):
        mat.surface_render_method = 'BLENDED'
    low.data.materials.append(mat)
    return low
