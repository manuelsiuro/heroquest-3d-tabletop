"""Scenery from parts to game file: furniture, things on the floor, the walls or overhead, doors and traps.

    it = Piece('anvil_block', tris=2200)
    it.add(box(...), paint('blackiron', 'metal'))
    it.pivot('leaf', (-0.45, 0, 0))
    it.add(slab, stone, move='leaf')       # a part of its own in the file: the game turns it about its pivot
    it.finish()

Modelled at its real size, in board tiles, where it stands: x to its left as seen from the wall behind it, y up from
the floor, z out into the room. The origin is the middle of its tiles; for a wall piece, the wall's face is z = 0.
"""

import bpy
import numpy as np
from mathutils import Matrix

from . import gamemesh, kit
from .prop import Prop

BAKE = 0.5  # the bake's distances suit things half this size


class Piece(Prop):
    VIEW = (0.0, -1.0, 0.62)

    def __init__(self, name, tris=2400, tex=512, turn=(0, 0, 0.5), fill=0.92, **kw):
        super().__init__(name, tris=tris, tex=tex, turn=turn, fill=fill, **kw)
        self.moves, self.pivots = {}, {}

    def pivot(self, move, at):
        self.pivots[move] = at

    def add(self, obj, mat, detail=1.0, uv=None, move=None):
        if move:
            assert move in self.pivots, move
            self.moves[obj.name] = move
        return super().add(obj, mat, detail, uv)

    def finish(self):
        for o in [p[0] for p in self.parts] + [g['obj'] for g in self.ghosts]:
            o.data.transform(Matrix.Scale(BAKE, 4))
        super().finish()

    def _low(self, high, tris):
        """One mesh to bake, whose faces remember which moving part they belong to."""
        names = list(self.pivots)
        groups = [[h for h in high if self.moves.get(h[0].name) == m] for m in [None, *names]]
        weigh = lambda g: sum(sum(p.area for p in o.data.polygons) ** 0.5 * d for o, d, _ in g)
        total = sum(weigh(g) for g in groups)
        lows = []
        for i, g in enumerate(groups):
            if not g:
                continue
            low = gamemesh.lowpoly(g, int(tris * weigh(g) / total), self.name)
            at = low.data.attributes.new('move', 'INT', 'FACE')
            at.data.foreach_set('value', np.full(len(low.data.polygons), i, dtype=np.int32))
            lows.append(low)
        low = kit.join(lows, self.name)
        low.data.name = self.name
        return low

    def _place(self, meshes):
        low, *ghosts = meshes
        of = np.empty(len(low.data.polygons), dtype=np.int32)
        low.data.attributes['move'].data.foreach_get('value', of)
        low.data.attributes.remove(low.data.attributes['move'])
        out = []
        for i, move in enumerate([None, *self.pivots]):
            if not (of == i).any():
                continue
            part = kit.copy(low, move or self.name)
            part.data.name = part.name
            kit.activate(part)
            part.data.polygons.foreach_set('select', of != i)
            part.data.update()
            bpy.ops.object.mode_set(mode='EDIT')
            bpy.ops.mesh.select_mode(type='FACE')
            bpy.ops.object.mode_set(mode='OBJECT')
            part.data.polygons.foreach_set('select', of != i)
            bpy.ops.object.mode_set(mode='EDIT')
            bpy.ops.mesh.delete(type='FACE')
            bpy.ops.object.mode_set(mode='OBJECT')
            out.append((move, part))
        kit.delete(low)
        for o in [p for _, p in out] + ghosts:
            o.data.transform(Matrix.Scale(1 / BAKE, 4))
        # a moving part hangs under an empty at its pivot: packing moves the mesh's own origin
        nodes = []
        for move, part in out:
            if move is None:
                continue
            at = self.pivots[move]
            e = bpy.data.objects.new('move_' + move, None)
            bpy.context.scene.collection.objects.link(e)
            e.location = kit.V(at)
            part.data.transform(Matrix.Translation(-kit.V(at)))
            part.parent = e
            nodes.append(e)
        return [p for _, p in out] + ghosts + nodes
