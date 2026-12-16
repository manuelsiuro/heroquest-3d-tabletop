"""Armatures and skin weights.

Bones are given as joints in figure coordinates. Poses use the game's own
convention (see anim.py): a bone's rotation is a figure-space Euler angle
applied at its joint, as if every bone's rest orientation were the identity.
to_pose() converts that to Blender's bone-local rotation.
"""

import math

import bpy
import numpy as np
from mathutils import Matrix, Vector

from .kit import V, rot_f, activate, coords


class Rig:
    def __init__(self, name):
        self.name = name
        self.defs = []  # (name, parent, head, tail, deform)
        self.obj = None
        self.rest = {}

    def bone(self, name, parent, head, tail=None, deform=True):
        self.defs.append([name, parent, head, tail, deform])
        return head

    def has(self, name):
        return any(d[0] == name for d in self.defs)

    def head(self, name):
        return next(d[2] for d in self.defs if d[0] == name)

    def build(self):
        arm = bpy.data.armatures.new(self.name + '_rig')
        obj = bpy.data.objects.new(self.name + '_rig', arm)
        bpy.context.scene.collection.objects.link(obj)
        activate(obj)
        bpy.ops.object.mode_set(mode='EDIT')
        for name, parent, head, tail, deform in self.defs:
            if tail is None:
                kids = [d for d in self.defs if d[1] == name]
                # a bone points at its first child, or straight on from its parent
                if kids and sum((kids[0][2][i] - head[i]) ** 2 for i in range(3)) > 1e-6:
                    tail = kids[0][2]
                elif parent:
                    ph = self.head(parent)
                    d = Vector(head) - Vector(ph)
                    d = d.normalized() * 0.05 if d.length > 1e-5 else Vector((0, 0.05, 0))
                    tail = tuple(Vector(head) + d)
                else:
                    tail = (head[0], head[1] + 0.06, head[2])
            eb = arm.edit_bones.new(name)
            eb.head = V(head)
            eb.tail = V(tail)
            if (eb.tail - eb.head).length < 0.01:
                eb.tail = eb.head + Vector((0, 0, 0.02))
            eb.align_roll(V((0, 0, 1)))
            eb.use_deform = deform
            if parent:
                eb.parent = arm.edit_bones[parent]
                eb.use_connect = False
        bpy.ops.object.mode_set(mode='OBJECT')
        for b in arm.bones:
            self.rest[b.name] = b.matrix_local.to_3x3()
        for pb in obj.pose.bones:
            pb.rotation_mode = 'QUATERNION'
        arm.display_type = 'STICK'
        obj.show_in_front = True
        self.obj = obj
        return obj

    def segments(self):
        """name -> (head, tail) in Blender coords, for distance-based weights."""
        return {b.name: (np.array(b.head_local), np.array(b.tail_local)) for b in self.obj.data.bones}

    def set_pose(self, pose):
        """pose: bone -> figure Euler (x, y, z); '$rot' and '$pos' move the root."""
        for pb in self.obj.pose.bones:
            name = pb.name
            e = pose.get('$rot' if name == 'root' else name, (0, 0, 0))
            R = self.rest[name]
            pb.rotation_quaternion = (R.transposed() @ rot_f(e) @ R).to_quaternion()
            if name == 'root':
                pb.location = R.transposed() @ V(pose.get('$pos', (0, 0, 0)))
            else:
                pb.location = (0, 0, 0)


# ---------------------------------------------------------------- weights


def set_weights(o, W, names):
    """W: (n_verts, n_bones) array. Keeps the 4 strongest per vertex."""
    W = np.array(W, dtype=np.float64)
    if W.shape[1] > 4:
        idx = np.argsort(-W, axis=1)[:, 4:]
        np.put_along_axis(W, idx, 0.0, axis=1)
    s = W.sum(axis=1, keepdims=True)
    s[s < 1e-9] = 1.0
    W = W / s
    for g in list(o.vertex_groups):
        o.vertex_groups.remove(g)
    for j, name in enumerate(names):
        col = W[:, j]
        nz = np.nonzero(col > 0.004)[0]
        if len(nz) == 0:
            continue
        g = o.vertex_groups.new(name=name)
        # group by rounded weight to keep the number of calls down
        vals = np.round(col[nz], 3)
        for w in np.unique(vals):
            g.add([int(i) for i in nz[vals == w]], float(w), 'REPLACE')


def get_weights(o, names):
    W = np.zeros((len(o.data.vertices), len(names)))
    index = {o.vertex_groups[n].index: j for j, n in enumerate(names) if n in o.vertex_groups}
    for v in o.data.vertices:
        for g in v.groups:
            j = index.get(g.group)
            if j is not None:
                W[v.index, j] = g.weight
    return W


def rigid(o, bone):
    for g in list(o.vertex_groups):
        o.vertex_groups.remove(g)
    g = o.vertex_groups.new(name=bone)
    g.add(list(range(len(o.data.vertices))), 1.0, 'REPLACE')


def smooth_weights(o, W, passes=6):
    """Relaxes weights along the mesh so joints bend over a band, not a line."""
    n = len(o.data.vertices)
    e = np.empty(len(o.data.edges) * 2, dtype=np.int64)
    o.data.edges.foreach_get('vertices', e)
    e = e.reshape(-1, 2)
    deg = np.zeros(n)
    np.add.at(deg, e[:, 0], 1)
    np.add.at(deg, e[:, 1], 1)
    deg[deg == 0] = 1
    for _ in range(passes):
        acc = np.zeros_like(W)
        np.add.at(acc, e[:, 0], W[e[:, 1]])
        np.add.at(acc, e[:, 1], W[e[:, 0]])
        W = 0.5 * W + 0.5 * acc / deg[:, None]
    return W


def by_function(o, fn, names):
    """fn(point in figure coords) -> {bone: weight}."""
    a = coords(o)
    W = np.zeros((len(a), len(names)))
    col = {n: j for j, n in enumerate(names)}
    for i, p in enumerate(a):
        for b, w in fn((p[0], p[2], -p[1])).items():
            if b in col:
                W[i, col[b]] = w
    return W
