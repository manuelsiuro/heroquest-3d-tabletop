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

import os
import sys
import time

import bpy
import numpy as np
from mathutils.bvhtree import BVHTree

from . import anim, gamemesh, kit, mats, rig as rigmod

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PLINTH = 0.06
# what a catalogue creature may measure (tests/catalogue.test.ts): height with its stand, triangles, a boss's triangles
TALLEST, TRIS, BOSS_TRIS = 1.24, 8400, 12400

# where finish() writes: the catalogue build (build_catalogue.py) sends its models elsewhere and keeps no .blend
OUTPUT = dict(glb='out', previews='previews', pictures='../public/items', blend=True)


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
        self.ghost = None  # see-through: the options of Figure.ghost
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
        self.portrait = None  # (look at, show, turn): a draft also renders a bust of the sculpt for the menus (bake.portrait)
        self.ghost_share = 1 / 3  # the see-through layer's part of the triangles
        self.ghosts = []  # the see-through layer: dict(obj, bone, weights, color, top, alpha, glow, rough, detail)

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

    def ghost(self, obj, color, bone=None, weights=None, top=None, alpha=0.5, glow=0.0, rough=0.12, detail=1.0, flat=False):
        """A see-through part (slime, spirit, ice): plain colour, drawn as the figure's second mesh.
        All of a figure's ghosts share the first one's glow and roughness."""
        self.ghosts.append(dict(obj=obj, bone=bone, weights=weights, color=color, top=top, alpha=alpha, glow=glow, rough=rough, detail=detail, flat=flat))
        return obj

    def ghost_skin(self, name, color, voxel=0.006, relax=4, weight_passes=8, top=None, alpha=0.5, glow=0.0, rough=0.12, detail=1.0):
        """A skin (shapes fused into one surface) that is see-through."""
        s = self.skin(name, None, voxel, relax, detail, weight_passes)
        s.ghost = dict(color=color, top=top, alpha=alpha, glow=glow, rough=rough, detail=detail, weights=None, bone=None)
        return s

    # ---- build

    def finish(self, preview=True, export=True):
        t0 = time.time()
        rig = self.rig
        rig.build()
        names = [b.name for b in rig.obj.data.bones if b.use_deform]
        high = []

        for s in self.skins:
            o = self._fuse(s, names)
            if s.ghost:
                self.ghosts.append(dict(obj=o, ready=True, **s.ghost))
            else:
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
        kit.clear_leftovers([o for o, _, _ in high] + [g['obj'] for g in self.ghosts])
        for o, _, _ in high:
            kit.curvature(o)
        log(f'high detail: {len(high)} objects, {sum(kit.tri_count(o) for o, _, _ in high)} tris ({time.time() - t0:.1f}s)')

        for g in self.ghosts:
            o = g['obj']
            if g['weights']:
                rigmod.set_weights(o, rigmod.by_function(o, g['weights'], names), names)
            elif not g.get('ready'):
                rigmod.rigid(o, g['bone'] or 'root')
            a = kit.coords(o)
            a[:, 2] += PLINTH
            kit.set_coords(o, a)

        # stand everything on the ground: the plinth's foot at height 0
        for o, _, _ in high:
            a = kit.coords(o)
            a[:, 2] += PLINTH
            kit.set_coords(o, a)
        rig.obj.location.z = PLINTH
        kit.activate(rig.obj)
        bpy.ops.object.transform_apply(location=True, rotation=False, scale=False)
        if not OUTPUT['blend'] and self.height + PLINTH > TALLEST:
            self._shrink(TALLEST / (self.height + PLINTH), [o for o, _, _ in high] + [g['obj'] for g in self.ghosts])
        for b in rig.obj.data.bones:
            rig.rest[b.name] = b.matrix_local.to_3x3()

        if os.environ.get('DRAFT'):  # a quick look at the sculpt: no game mesh, no bake, no export
            return self._draft([o for o, _, _ in high])

        want = int(self.tris * (1 - self.ghost_share)) if self.ghosts else self.tris
        low = gamemesh.lowpoly(high, want, self.name)
        most = (BOSS_TRIS if self.boss else TRIS) - (int(self.tris * self.ghost_share) if self.ghosts else 0)
        while not OUTPUT['blend'] and kit.tri_count(low) > most and want > most / 2:  # many small parts: each keeps a minimum
            want = int(want * 0.99 * most / kit.tri_count(low))
            kit.delete(low)
            low = gamemesh.lowpoly(high, want, self.name)
        log(f'game mesh: {kit.tri_count(low)} tris, {len(low.data.vertices)} verts')
        gamemesh.unwrap(low, careful=not OUTPUT['blend'])
        from . import bake

        ground = [p['obj'] for p in self.parts if p['bone'] == 'base' and not p['weights']]
        images = bake.bake_all([o for o, _, _ in high], low, self.tex, self.name, ground, careful=not OUTPUT['blend'])
        bake.final_material(low, images, self.name)
        log(f'baked ({time.time() - t0:.1f}s)')

        # bind
        low.parent = rig.obj
        m = low.modifiers.new('rig', 'ARMATURE')
        m.object = rig.obj
        meshes = [low]
        if self.ghosts:
            veil = gamemesh.ghost_layer(self.ghosts, self.name, int(self.tris * self.ghost_share))
            veil.parent = rig.obj
            m = veil.modifiers.new('rig', 'ARMATURE')
            m.object = rig.obj
            meshes.append(veil)
        anim.build_actions(rig, self.motion, self.height)
        arm = rig.obj
        arm['height'] = float(self.height + PLINTH)
        arm['baseR'] = float(self.base_r)
        arm['flare'] = {**anim.MOTION, **self.motion}['flare']
        arm['heavy'] = float({**anim.MOTION, **self.motion}['heavy'])
        arm['plan'] = {**anim.MOTION, **self.motion}['plan']

        for o, _, _ in high:
            kit.delete(o)
        for im in images.values():
            if im:
                im.pack()
        if OUTPUT['blend']:
            os.makedirs(os.path.join(ROOT, 'src'), exist_ok=True)
            bpy.ops.file.pack_all()
            bpy.ops.wm.save_as_mainfile(filepath=os.path.join(ROOT, 'src', self.name + '.blend'), compress=True)
        if export:
            bake.export_glb(arm, meshes, os.path.join(ROOT, OUTPUT['glb'], self.name + '.glb'))
        if preview:
            bake.preview(arm, low, os.path.join(ROOT, OUTPUT['previews'], self.name + '.jpg'), max(self.height + PLINTH, 1.75 * self.base_r), head=self.height)
        log(f'done in {time.time() - t0:.1f}s')

    def _shrink(self, k, objs):
        """The whole figure, k times its size: a giant's crown or staff must fit the height limit too."""
        for o in objs:
            kit.set_coords(o, kit.coords(o) * k)
        self.rig.obj.scale = (k, k, k)
        kit.activate(self.rig.obj)
        bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
        self.height = (self.height + PLINTH) * k - PLINTH
        self.base_r *= k
        log(f'shrunk to {k:.2f}')

    def _draft(self, objs):
        from . import bake, gamemesh

        arm = self.rig.obj
        if self.ghosts:
            objs.append(gamemesh.ghost_layer(self.ghosts, self.name, int(self.tris * self.ghost_share)))
        for o in objs:
            o.parent = arm
            o.modifiers.new('rig', 'ARMATURE').object = arm
        anim.build_actions(self.rig, self.motion, self.height)
        bake.preview(arm, objs[0], os.path.join(ROOT, 'out/draft', self.name + '.jpg'), max(self.height + PLINTH, 1.75 * self.base_r), samples=10, head=self.height)
        if self.portrait:
            bake.portrait(arm, os.path.join(ROOT, 'out/portraits', self.name + '.png'), self.height, *self.portrait)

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
        if s.mat:
            o.data.materials.append(s.mat)
        W = np.zeros((len(o.data.vertices), len(names)))
        for v in o.data.vertices:
            hit = tree.find_nearest(v.co)
            W[v.index, face_bone[hit[2]] if hit[2] is not None else 0] = 1.0
        W = rigmod.smooth_weights(o, W, s.weight_passes)
        rigmod.set_weights(o, W, names)
        return o
