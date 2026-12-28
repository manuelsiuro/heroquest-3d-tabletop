"""An item from parts to game file: a static model (no skeleton) and its picture.

    it = Prop('oathblade', turn=(0, -0.7, 0.35))
    it.add(blade(...), paint('steel', 'metal'))
    it.ghost(ball(...), '#6ad0ff', alpha=0.4)      # glass, crystal
    it.finish()

Model at a comfortable size (0.2 to 0.6 tall) whatever the item: the bake's distances suit that size.
`size` is the item's real length in board tiles; finish() scales the exported model to it.
"""

import math
import os
import time

import bpy
import numpy as np
from mathutils import Euler, Matrix, Vector

from . import bake, gamemesh, kit, mats
from .figure import OUTPUT, ROOT, log

PICTURE = 256


class Prop:
    VIEW = (0.0, -1.0, 0.28)  # where its picture is taken from

    def __init__(self, name, size=None, tris=2400, tex=512, turn=(0, 0, 0.35), fill=0.88, ghost_share=0.25, reach=1.0):
        self.reach = reach  # see bake.bake_all
        self.name, self.size, self.tris, self.tex, self.turn, self.fill = name, size, tris, tex, turn, fill
        self.ghost_share = ghost_share  # the see-through layer's part of the triangles
        self.parts, self.ghosts = [], []
        kit.reset_scene()
        mats.clear_cache()

    def add(self, obj, mat, detail=1.0, uv=None):
        """mat: a paint, or a list of paints picked by each face's material index."""
        self.parts.append((obj, mat, detail, detail if uv is None else uv))
        return obj

    def extend(self, parts):
        """Parts as (obj, mat) or (obj, mat, detail), as the gear builders give them."""
        for p in parts:
            self.add(*p)

    def ghost(self, obj, color, top=None, alpha=0.4, glow=0.0, rough=0.08, detail=1.0, flat=False):
        self.ghosts.append(dict(obj=obj, color=color, top=top, alpha=alpha, glow=glow, rough=rough, detail=detail, flat=flat))
        return obj

    def finish(self):
        t0 = time.time()
        kit.clear_leftovers([p[0] for p in self.parts] + [g['obj'] for g in self.ghosts])
        high = []
        for o, mat, detail, uv in self.parts:
            faces = [p.material_index for p in o.data.polygons] if isinstance(mat, (list, tuple)) else None
            o.data.materials.clear()
            for m in mat if faces else [mat]:
                o.data.materials.append(m)
            if faces:
                o.data.polygons.foreach_set('material_index', faces)
            kit.curvature(o)
            high.append((o, detail, uv))
        low = self._low(high, self.tris if not self.ghosts else int(self.tris * (1 - self.ghost_share)))
        gamemesh.unwrap(low)
        images = bake.bake_all([o for o, _, _ in high], low, self.tex, self.name, reach=self.reach)
        bake.final_material(low, images, self.name)
        meshes = [low]
        if self.ghosts:
            meshes.append(gamemesh.ghost_layer(self.ghosts, self.name, int(self.tris * self.ghost_share)))
        for o, _, _ in high:
            kit.delete(o)
        for im in images.values():
            if im:
                im.pack()
        self._picture(meshes)
        meshes = self._place(meshes)
        bake.export_static(meshes, os.path.join(ROOT, OUTPUT['glb'], self.name + '.glb'))
        log(f'{self.name}: {sum(kit.tri_count(o) for o in meshes if o.type == "MESH")} tris, done in {time.time() - t0:.1f}s')

    def _low(self, high, tris):
        return gamemesh.lowpoly(high, tris, self.name)

    def _place(self, meshes):
        """To its real size, standing on y = 0, centred."""
        pts = np.concatenate([kit.coords(o) for o in meshes])
        lo, hi = pts.min(axis=0), pts.max(axis=0)
        k = self.size / float((hi - lo).max()) if self.size else 1.0
        for o in meshes:
            o.data.transform(Matrix.Scale(k, 4) @ Matrix.Translation((-(lo[0] + hi[0]) / 2, -(lo[1] + hi[1]) / 2, -lo[2])))
        return meshes

    def _picture(self, meshes):
        """The item's picture for the inventory, and a preview from the other side beside it."""
        scene = bake.cycles_scene(64)
        scene.cycles.use_denoising = True
        scene.render.film_transparent = True
        scene.view_settings.view_transform = 'Standard'
        scene.render.resolution_x = scene.render.resolution_y = PICTURE
        w = scene.world
        try:
            w.use_nodes = True
        except Exception:
            pass
        bg = next((n for n in w.node_tree.nodes if n.type == 'BACKGROUND'), None)
        if bg:
            bg.inputs[0].default_value = (0.2, 0.185, 0.17, 1)
        for loc, energy, color in (((1.5, -2.5, 3.5), 3.0, (1.0, 0.9, 0.78)), ((-2.5, -1.0, 1.5), 0.7, (0.6, 0.72, 1.0)), ((0.5, 3.0, 2.0), 2.0, (1.0, 0.6, 0.35))):
            d = bpy.data.lights.new('l', 'SUN')
            d.energy, d.color, d.angle = energy, color, 0.08
            o = bpy.data.objects.new('l', d)
            o.rotation_euler = Vector(loc).to_track_quat('Z', 'Y').to_euler()
            scene.collection.objects.link(o)
        cd = bpy.data.cameras.new('cam')
        cd.lens = 100
        cam = bpy.data.objects.new('cam', cd)
        scene.collection.objects.link(cam)
        scene.camera = cam
        x, y, z = self.turn
        shots = ((os.path.join(OUTPUT['pictures'], self.name + '.webp'), (x, y, z), 'WEBP'), (os.path.join(OUTPUT['previews'], self.name + '.png'), (x, y, z + 2.4), 'PNG'))
        pts = np.concatenate([kit.coords(o) for o in meshes])
        for path, turn, fmt in shots:
            R = Euler(turn, 'XYZ').to_matrix()
            for o in meshes:
                o.rotation_euler = Euler(turn, 'XYZ')
            P = pts @ np.array(R).T
            lo, hi = P.min(axis=0), P.max(axis=0)
            c = Vector((lo + hi) / 2)
            view = Vector(self.VIEW).normalized()
            fwd = -view
            right = fwd.cross(Vector((0, 0, 1))).normalized()
            up = right.cross(fwd).normalized()
            Q = P - np.array(c)
            half = max(np.abs(Q @ np.array(right)).max(), np.abs(Q @ np.array(up)).max())
            dist = half / math.tan(cd.angle / 2) / self.fill + np.abs(Q @ np.array(fwd)).max()
            cam.location = c + view * float(dist)
            cam.rotation_euler = fwd.to_track_quat('-Z', 'Y').to_euler()
            scene.render.image_settings.file_format = fmt
            scene.render.image_settings.color_mode = 'RGBA'
            if fmt == 'WEBP':
                scene.render.image_settings.quality = 82
            scene.render.filepath = os.path.join(ROOT, path)
            os.makedirs(os.path.dirname(scene.render.filepath), exist_ok=True)
            bpy.ops.render.render(write_still=True)
        for o in meshes:
            o.rotation_euler = (0, 0, 0)
