"""A figure from parts to game file.

Usage (see figures/*.py):

    fig = Figure('goblin', height=0.56, base_r=0.3)
    J = biped(fig, {...})                       # bones
    body = fig.skin('body', paint('#6d8a45', 'skin'))
    body.add(limb(...), 'armR')                 # shapes that fuse into one skin
    fig.add(blade(...), paint('steel', 'metal'), 'itemR')   # a separate, rigid part
    fig.finish()

finish() fuses the skins, builds the low-poly game mesh, bakes the painted
materials and the fine detail into textures, rigs and animates it, saves the
.blend, renders a preview sheet and exports the .glb.
"""

import math
import os
import sys
import time

import bpy
import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree

from . import anim, kit, mats, rig as rigmod

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PLINTH = 0.06


def log(*a):
    print('[fig]', *a)
    sys.stdout.flush()


class Skin:
    """Shapes that are fused into one continuous surface (a body, a head of hair, a robe)."""

    def __init__(self, name, mat, voxel, relax, detail, weight_passes):
        self.name = name
        self.mat = mat
        self.voxel = voxel
        self.relax = relax
        self.detail = detail
        self.weight_passes = weight_passes
        self.members = []  # (obj, bone)
        self.sculpt = []  # callbacks run on the fused mesh

    def add(self, obj, bone):
        self.members.append((obj, bone))
        return obj

    def then(self, fn):
        """fn(obj) runs on the fused mesh: scripted sculpting (inflate, grab, crease…)."""
        self.sculpt.append(fn)


class Figure:
    def __init__(self, name, height, base_r=0.3, tris=9000, tex=1024, motion=None, boss=False):
        self.name = name
        self.height = height
        self.base_r = base_r
        self.tris = tris
        self.tex = tex
        self.motion = motion or {}
        self.boss = boss
        kit.reset_scene()
        mats.clear_cache()
        self.rig = rigmod.Rig(name)
        self.rig.bone('root', None, (0, 0, 0), (0, 0.08, 0), deform=False)
        self.rig.bone('base', None, (0, -PLINTH, 0), (0, -0.01, 0))
        self.parts = []  # dict(obj, mat, bone, weights, detail)
        self.skins = []
        self.focus = None

    # ---- authoring

    def bone(self, name, parent, head, tail=None, deform=True):
        return self.rig.bone(name, parent or 'root', head, tail, deform)

    def socket(self, bone, at):
        """Where the casting flare appears."""
        self.rig.bone('focus', bone, at, kit.add(at, (0, 0.02, 0)), deform=False)

    def skin(self, name, mat, voxel=0.006, relax=4, detail=1.0, weight_passes=8):
        s = Skin(name, mat, voxel, relax, detail, weight_passes)
        self.skins.append(s)
        return s

    def add(self, obj, mat, bone=None, weights=None, detail=1.0, name=None, uv=None):
        """A separate part. `bone` makes it rigid; `weights` is fn(point) -> {bone: w} for cloth and the like.
        `detail` scales its share of triangles; `uv` its share of the texture (defaults to detail)."""
        if name:
            obj.name = name
        self.parts.append(dict(obj=obj, mat=mat, bone=bone, weights=weights, detail=detail, uv=detail if uv is None else uv))
        return obj

    # ---- build

    def finish(self, preview=True, export=True):
        t0 = time.time()
        rig = self.rig
        rig.build()
        names = [b.name for b in rig.obj.data.bones if b.use_deform]
        high = []

        for s in self.skins:
            o = self._fuse(s, names)
            high.append((o, s.detail, s.detail))
        for p in self.parts:
            o = p['obj']
            o.data.materials.clear()
            o.data.materials.append(p['mat'])
            if p['weights']:
                rigmod.set_weights(o, rigmod.by_function(o, p['weights'], names), names)
            else:
                rigmod.rigid(o, p['bone'] or 'root')
            high.append((o, p['detail'], p['uv']))
        for o, _, _ in high:
            kit.curvature(o)
        log(f'high detail: {len(high)} objects, {sum(kit.tri_count(o) for o, _, _ in high)} tris ({time.time() - t0:.1f}s)')

        # stand everything on the ground: the plinth's foot at height 0
        for o, _, _ in high:
            a = kit.coords(o)
            a[:, 2] += PLINTH
            kit.set_coords(o, a)
        rig.obj.location.z = PLINTH
        kit.activate(rig.obj)
        bpy.ops.object.transform_apply(location=True, rotation=False, scale=False)
        for b in rig.obj.data.bones:
            rig.rest[b.name] = b.matrix_local.to_3x3()

        low = self._lowpoly(high)
        log(f'game mesh: {kit.tri_count(low)} tris, {len(low.data.vertices)} verts')
        self._unwrap(low)
        from . import bake

        ground = [p['obj'] for p in self.parts if p['bone'] == 'base' and not p['weights']]
        images = bake.bake_all([o for o, _, _ in high], low, self.tex, self.name, ground)
        bake.final_material(low, images, self.name)
        log(f'baked ({time.time() - t0:.1f}s)')

        # bind
        low.parent = rig.obj
        m = low.modifiers.new('rig', 'ARMATURE')
        m.object = rig.obj
        anim.build_actions(rig, self.motion, self.height)
        arm = rig.obj
        arm['height'] = float(self.height + PLINTH)
        arm['baseR'] = float(self.base_r)
        arm['flare'] = {**anim.MOTION, **self.motion}['flare']
        arm['heavy'] = float({**anim.MOTION, **self.motion}['heavy'])
        arm['plan'] = {**anim.MOTION, **self.motion}['plan']

        for o, _, _ in high:
            kit.delete(o)
        os.makedirs(os.path.join(ROOT, 'src'), exist_ok=True)
        for im in images.values():
            if im:
                im.pack()
        bpy.ops.file.pack_all()
        bpy.ops.wm.save_as_mainfile(filepath=os.path.join(ROOT, 'src', self.name + '.blend'), compress=True)
        if export:
            bake.export_glb(arm, low, os.path.join(ROOT, 'out', self.name + '.glb'))
        if preview:
            bake.preview(arm, low, os.path.join(ROOT, 'previews', self.name + '.jpg'), self.height + PLINTH)
        log(f'done in {time.time() - t0:.1f}s')

    def _fuse(self, s, names):
        objs = [o for o, _ in s.members]
        # remember which bone each shape belongs to, by face
        verts, polys, face_bone = [], [], []
        for o, bone in s.members:
            base = len(verts)
            verts.extend([v.co.copy() for v in o.data.vertices])
            for p in o.data.polygons:
                polys.append([base + i for i in p.vertices])
                face_bone.append(names.index(bone))
        tree = BVHTree.FromPolygons(verts, polys)
        o = kit.join(objs, self.name + '_' + s.name)
        kit.remesh(o, s.voxel, s.relax)
        for fn in s.sculpt:
            fn(o)
        o.data.materials.clear()
        o.data.materials.append(s.mat)
        W = np.zeros((len(o.data.vertices), len(names)))
        for v in o.data.vertices:
            hit = tree.find_nearest(v.co)
            W[v.index, face_bone[hit[2]] if hit[2] is not None else 0] = 1.0
        W = rigmod.smooth_weights(o, W, s.weight_passes)
        rigmod.set_weights(o, W, names)
        return o

    def _lowpoly(self, high):
        """One game mesh: each part decimated to its share of the triangle budget, then joined."""
        areas = []
        for o, detail, _ in high:
            a = sum(p.area for p in o.data.polygons)
            areas.append(math.sqrt(max(a, 1e-8)) * detail)
        # each part gets at least a floor, never more than it has
        floor = 24
        counts = [kit.tri_count(o) for o, _, _ in high]
        share = [0.0] * len(high)
        left = self.tris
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
            for name in ('curv', 'form'):
                at = c.data.attributes.get(name)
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
            at = c.data.attributes.new('uvk', 'FLOAT', 'FACE')
            at.data.foreach_set('value', np.full(len(c.data.polygons), uvk, dtype=np.float32))
            lows.append(c)
        low = kit.join(lows, self.name)
        low.data.name = self.name
        low.data.validate()
        for p in low.data.polygons:
            p.use_smooth = True
        return low

    def _unwrap(self, low):
        from bpy_extras import mesh_utils

        kit.activate(low)
        bpy.ops.object.mode_set(mode='EDIT')
        bpy.ops.mesh.select_all(action='SELECT')
        bpy.ops.uv.smart_project(angle_limit=math.radians(84), island_margin=0.0, area_weight=0.0, correct_aspect=True, scale_to_bounds=False)
        bpy.ops.uv.average_islands_scale()
        bpy.ops.object.mode_set(mode='OBJECT')
        # more texture for the parts that deserve it (faces), less for the base
        me = low.data
        k = np.empty(len(me.polygons), dtype=np.float32)
        me.attributes['uvk'].data.foreach_get('value', k)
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
        me.attributes.remove(me.attributes['uvk'])
        kit.activate(low)
        bpy.ops.object.mode_set(mode='EDIT')
        bpy.ops.mesh.select_all(action='SELECT')
        bpy.ops.uv.select_all(action='SELECT')
        bpy.ops.uv.pack_islands(margin=0.003)
        bpy.ops.object.mode_set(mode='OBJECT')
