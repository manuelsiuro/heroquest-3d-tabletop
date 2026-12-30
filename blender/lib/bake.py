"""Baking the high-detail model onto the game mesh, the final material, export and previews."""

import math
import os

import bpy
import numpy as np
from mathutils import Vector

from . import kit, mats


def cycles_scene(samples):
    scene = bpy.context.scene
    scene.render.engine = 'CYCLES'
    # CPU by default: it gives the same result on every machine, and Cycles' first GPU use
    # compiles its kernels for minutes. ASHEN_GPU=1 switches to Metal.
    scene.cycles.device = 'CPU'
    if os.environ.get('ASHEN_GPU') == '1':
        try:
            prefs = bpy.context.preferences.addons['cycles'].preferences
            prefs.compute_device_type = 'METAL'
            prefs.refresh_devices()
            for d in prefs.devices:
                d.use = True
            scene.cycles.device = 'GPU'
        except Exception as e:
            print('[bake] GPU not set:', e)
    scene.cycles.samples = samples
    if scene.world is None:
        scene.world = bpy.data.worlds.new('world')
    return scene


def _image(name, size, srgb):
    im = bpy.data.images.new(name, size, size, alpha=False, float_buffer=False)
    im.colorspace_settings.name = 'sRGB' if srgb else 'Non-Color'
    return im


def _emit_swap(materials, socket, faint=False):
    """Routes what feeds `socket` of each material's Principled shader into an emission shader,
    so an EMIT bake captures that channel. Returns an undo function."""
    undo = []
    for m in materials:
        t = m.node_tree
        out = next(n for n in t.nodes if n.type == 'OUTPUT_MATERIAL')
        bsdf = mats.principled(m)
        em, extra = t.nodes.new('ShaderNodeEmission'), ()
        if socket == 'Open':  # white where the sculpt lies open; black where a ray began inside a scale or a tuft
            ao, geo = t.nodes.new('ShaderNodeAmbientOcclusion'), t.nodes.new('ShaderNodeNewGeometry')
            ao.samples = 8
            ao.inputs['Distance'].default_value = 0.02
            t.links.new(ao.outputs['AO'], em.inputs['Color'])
            back = t.nodes.new('ShaderNodeMath')
            back.operation = 'SUBTRACT'
            back.inputs[0].default_value = 1
            t.links.new(geo.outputs['Backfacing'], back.inputs[1])
            t.links.new(back.outputs[0], em.inputs['Strength'])
            extra = (ao, geo, back)
        elif socket == 'Emission':
            strength = bsdf.inputs['Emission Strength'].default_value
            weak = min(1.0, strength) if faint else float(strength > 0)  # a texture cannot be brighter than its colour, but a faint glow must stay faint
            em.inputs['Color'].default_value = tuple(c * weak for c in bsdf.inputs['Emission Color'].default_value[:3]) + (1,)
        else:
            s = bsdf.inputs[socket]
            if s.is_linked:
                t.links.new(s.links[0].from_socket, em.inputs['Color'])
            else:
                v = s.default_value
                em.inputs['Color'].default_value = (v, v, v, 1) if isinstance(v, float) else tuple(v)
        old = out.inputs['Surface'].links[0].from_socket
        t.links.new(em.outputs[0], out.inputs['Surface'])
        undo.append((t, out, old, (em,) + extra))

    def restore():
        for t, out, old, em in undo:
            t.links.new(old, out.inputs['Surface'])
            for n in em:
                t.nodes.remove(n)

    return restore


LIFT = 0.25


def _heal(image, found, rounds=24):
    """Texels whose rays missed the sculpt, or began inside a scale or a tuft, come out black: they take the
    colour of their neighbours, ring by ring."""
    n = image.size[0]
    a = np.empty(n * n * 4, dtype=np.float32)
    image.pixels.foreach_get(a)
    a = a.reshape(n, n, 4)
    step = found.shape[0] // n
    ok = found.reshape(n, step, n, step).min(axis=(1, 3))
    print(f'[bake] {image.name}: {100 * (1 - ok.mean()):.1f}% of the texture filled in')
    for _ in range(rounds):
        if ok.all():
            break
        total, count = np.zeros_like(a), np.zeros((n, n, 1), dtype=np.float32)
        for dy, dx in ((0, 1), (0, -1), (1, 0), (-1, 0), (1, 1), (1, -1), (-1, 1), (-1, -1)):
            near = np.roll(ok, (dy, dx), (0, 1))[..., None]
            total += np.roll(a, (dy, dx), (0, 1)) * near
            count += near
        new = ~ok & (count[..., 0] > 0)
        a[new] = total[new] / count[new]
        ok = ok | new
    image.pixels.foreach_set(a.ravel())
    image.update()


def _lift(high, low, ground, dz):
    """Moves everything that is not the base up (or back down), in the sculpt and in the game mesh."""
    for o in high:
        if o in ground:
            continue
        a = kit.coords(o)
        a[:, 2] += dz
        kit.set_coords(o, a)
    vg = low.vertex_groups.get('base')
    gi = vg.index if vg else -1
    a = kit.coords(low)
    for v in low.data.vertices:
        if not any(g.group == gi and g.weight > 0.5 for g in v.groups):
            a[v.index, 2] += dz
    kit.set_coords(low, a)


def bake_all(high, low, size, name, ground=(), reach=1.0, careful=False):
    """Bakes the sculpt into the game mesh's textures. `ground` lists the sculpt parts of the
    base: the figure is lifted off it while baking, so feet, hems and staff ends do not print
    themselves (or their shadow) onto the flagstones they stand on. `reach` < 1 for thin layers lying
    close together (a rolled scroll): how far the sculpt is searched from the game mesh. `careful`: black
    spots under scales and tufts are filled in and faint glows stay faint (the catalogue's creatures; the first eighteen figures
    and the items were made and approved without)."""
    if ground:
        _lift(high, low, ground, LIFT)
    try:
        return _bake_all(high, low, size, name, reach, careful)
    finally:
        if ground:
            _lift(high, low, ground, -LIFT)


def _bake_all(high, low, size, name, reach, careful):
    scene = cycles_scene(48)
    bake = scene.render.bake
    bake.use_selected_to_active = True
    bake.cage_extrusion = (0.018 if careful else 0.012) * reach  # from outside the scales and tufts
    bake.max_ray_distance = (0.038 if careful else 0.03) * reach
    bake.margin = 10
    bake.margin_type = 'EXTEND'
    bake.use_clear = True
    bake.target = 'IMAGE_TEXTURES'
    scene.world.light_settings.distance = 0.12

    # the game mesh needs a material with an image node to bake into
    bm = bpy.data.materials.new(name + '_bake')
    if hasattr(bm, 'use_nodes'):
        try:
            bm.use_nodes = True
        except Exception:
            pass
    tex = bm.node_tree.nodes.new('ShaderNodeTexImage')
    bm.node_tree.nodes.active = tex
    low.data.materials.clear()
    low.data.materials.append(bm)

    used = []
    for o in high:
        for m in o.data.materials:
            if m and m not in used:
                used.append(m)
    has_glow = any(mats.principled(m).inputs['Emission Strength'].default_value > 0 for m in used)

    def run(kind, image, **kw):
        tex.image = image
        bpy.ops.object.select_all(action='DESELECT')
        for o in high:
            o.select_set(True)
        low.select_set(True)
        bpy.context.view_layer.objects.active = low
        bpy.ops.object.bake(type=kind, **kw)

    small = max(256, size // 2)
    images = {}
    images['normal'] = _image(name + '_normal', small, False)
    run('NORMAL', images['normal'], normal_space='TANGENT')

    images['albedo'] = _image(name + '_albedo', size, True)
    scene.cycles.samples = 32 if careful else 64
    undo = _emit_swap(used, 'Base Color')
    run('EMIT', images['albedo'])
    undo()

    scene.cycles.samples = 40 if careful else 64
    ao = _image(name + '_ao', small, False)
    run('AO', ao)
    scene.cycles.samples = 8
    rough = _image(name + '_rough', small, False)
    undo = _emit_swap(used, 'Roughness')
    run('EMIT', rough)
    undo()
    metal = _image(name + '_metal', small, False)
    undo = _emit_swap(used, 'Metallic')
    run('EMIT', metal)
    undo()

    def px(im):
        a = np.empty(im.size[0] * im.size[1] * 4, dtype=np.float32)
        im.pixels.foreach_get(a)
        return a.reshape(-1, 4)

    orm = _image(name + '_orm', small, False)
    a = np.ones((small * small, 4), dtype=np.float32)
    a[:, 0] = np.clip(px(ao)[:, 0] * 1.15, 0, 1)
    a[:, 1] = px(rough)[:, 0]
    a[:, 2] = px(metal)[:, 0]
    orm.pixels.foreach_set(a.ravel())
    orm.update()
    images['orm'] = orm
    for im in (ao, rough, metal):
        bpy.data.images.remove(im)

    found = None
    if careful:
        seen = _image(name + '_seen', size, False)
        scene.cycles.samples = 8
        undo = _emit_swap(used, 'Open')
        run('EMIT', seen)
        undo()
        found = px(seen)[:, 0].reshape(size, size) > 0.16
        for axis in (0, 1):  # their rims are dirty too
            found &= np.roll(found, 1, axis) & np.roll(found, -1, axis)
        bpy.data.images.remove(seen)

    images['emit'] = None
    if has_glow:
        images['emit'] = _image(name + '_emit', small, True)
        undo = _emit_swap(used, 'Emission', careful)
        run('EMIT', images['emit'])
        undo()
    if found is not None:
        for im in images.values():
            if im:
                _heal(im, found)
    low.data.materials.clear()
    bpy.data.materials.remove(bm)
    return images


def _gltf_output_group():
    """The node group the glTF exporter reads the occlusion map from."""
    name = 'glTF Material Output'
    g = bpy.data.node_groups.get(name)
    if g is None:
        g = bpy.data.node_groups.new(name, 'ShaderNodeTree')
        g.interface.new_socket('Occlusion', in_out='INPUT', socket_type='NodeSocketFloat')
        g.nodes.new('NodeGroupInput')
    return g


def final_material(low, images, name):
    m = bpy.data.materials.new(name)
    if hasattr(m, 'use_nodes'):
        try:
            m.use_nodes = True
        except Exception:
            pass
    t = m.node_tree
    t.nodes.clear()
    out = t.nodes.new('ShaderNodeOutputMaterial')
    bsdf = t.nodes.new('ShaderNodeBsdfPrincipled')
    t.links.new(bsdf.outputs[0], out.inputs['Surface'])

    def tex(key):
        n = t.nodes.new('ShaderNodeTexImage')
        n.image = images[key]
        return n

    t.links.new(tex('albedo').outputs['Color'], bsdf.inputs['Base Color'])
    nm = t.nodes.new('ShaderNodeNormalMap')
    t.links.new(tex('normal').outputs['Color'], nm.inputs['Color'])
    t.links.new(nm.outputs[0], bsdf.inputs['Normal'])
    sep = t.nodes.new('ShaderNodeSeparateColor')
    t.links.new(tex('orm').outputs['Color'], sep.inputs[0])
    t.links.new(sep.outputs[1], bsdf.inputs['Roughness'])
    t.links.new(sep.outputs[2], bsdf.inputs['Metallic'])
    grp = t.nodes.new('ShaderNodeGroup')
    grp.node_tree = _gltf_output_group()
    t.links.new(sep.outputs[0], grp.inputs['Occlusion'])
    if images.get('emit'):
        t.links.new(tex('emit').outputs['Color'], bsdf.inputs['Emission Color'])
        bsdf.inputs['Emission Strength'].default_value = 1.0
    low.data.materials.clear()
    low.data.materials.append(m)
    return m


def export_glb(arm, meshes, path):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    bpy.ops.object.select_all(action='DESELECT')
    arm.select_set(True)
    for o in meshes:
        o.select_set(True)
    bpy.context.view_layer.objects.active = arm
    bpy.ops.export_scene.gltf(
        filepath=path,
        export_format='GLB',
        use_selection=True,
        export_yup=True,
        export_apply=False,
        export_tangents=False,
        export_image_format='AUTO',
        export_animations=True,
        export_animation_mode='NLA_TRACKS',
        export_force_sampling=True,
        export_optimize_animation_size=True,
        export_def_bones=False,
        export_skins=True,
        export_morph=False,
        export_extras=True,
        export_vertex_color='MATERIAL',
        export_cameras=False,
        export_lights=False,
    )
    print('[bake] exported', path, f'{os.path.getsize(path) / 1024:.0f} KB')


def export_static(meshes, path):
    """An item's file: its meshes, no skeleton, no clips."""
    os.makedirs(os.path.dirname(path), exist_ok=True)
    bpy.ops.object.select_all(action='DESELECT')
    for o in meshes:
        o.select_set(True)
    bpy.context.view_layer.objects.active = meshes[0]
    bpy.ops.export_scene.gltf(filepath=path, export_format='GLB', use_selection=True, export_yup=True, export_animations=False, export_vertex_color='MATERIAL', export_extras=False)


def preview(arm, path, height, samples=48, head=None):
    """A sheet of five views of the finished game model: front, three-quarter, back, mid-attack, and the head up close."""
    scene = cycles_scene(samples)
    scene.cycles.use_denoising = True
    scene.render.film_transparent = False
    w = scene.world
    w.use_nodes = True if hasattr(w, 'use_nodes') else None
    bg = next((n for n in w.node_tree.nodes if n.type == 'BACKGROUND'), None)
    if bg:
        bg.inputs[0].default_value = (0.03, 0.028, 0.03, 1)
        bg.inputs[1].default_value = 1.0
    for kind, loc, energy, color in (
        ('SUN', (1.5, -2.5, 3.5), 2.6, (1.0, 0.9, 0.78)),
        ('SUN', (-2.5, -1.0, 1.5), 0.45, (0.6, 0.72, 1.0)),
        ('SUN', (0.5, 3.0, 2.0), 1.3, (1.0, 0.62, 0.4)),
    ):
        d = bpy.data.lights.new('l', kind)
        d.energy = energy
        d.color = color
        o = bpy.data.objects.new('l', d)
        o.location = loc
        o.rotation_euler = Vector(loc).to_track_quat('Z', 'Y').to_euler()
        scene.collection.objects.link(o)
    ground = kit.box((0, -0.005, 0), (60, 0.01, 60))
    gm = bpy.data.materials.new('ground')
    try:
        gm.use_nodes = True
    except Exception:
        pass
    b = mats.principled(gm)
    b.inputs['Base Color'].default_value = (0.03, 0.028, 0.03, 1)
    b.inputs['Roughness'].default_value = 0.9
    ground.data.materials.append(gm)

    cam_d = bpy.data.cameras.new('cam')
    cam_d.lens = 85
    cam = bpy.data.objects.new('cam', cam_d)
    scene.collection.objects.link(cam)
    scene.camera = cam
    W, H = 400, 520
    scene.render.resolution_x = W
    scene.render.resolution_y = H
    scene.render.resolution_percentage = 100
    scene.view_settings.view_transform = 'Standard'
    shots = [(0, 0.2, None, 1.0), (-38, 0.3, None, 1.0), (180, 0.2, None, 1.0), (-25, 0.3, 'attack', 1.0), (-18, 0.12, None, 0.42)]
    tiles = []
    tmp = path + '.tmp.png'
    for yaw, pitch, clip, zoom in shots:
        a = math.radians(yaw)
        # the last shot is a close-up of the head and shoulders
        target = Vector((0, 0, height * 0.5 if zoom == 1.0 else (head or height) * 0.8))
        if zoom != 1.0:
            low_head = arm.data.bones.get('head')
            if low_head:
                target = arm.matrix_world @ low_head.head_local
        dist = max(1.0, height * 3.3) * zoom
        cam.location = target + Vector((math.sin(a) * dist * math.cos(pitch), -math.cos(a) * dist * math.cos(pitch), dist * math.sin(pitch)))
        cam.rotation_euler = (target - cam.location).to_track_quat('-Z', 'Y').to_euler()
        if clip:
            act = bpy.data.actions.get(clip)
            arm.animation_data.action = act
            # Blender 4.4+: an action needs its slot chosen
            try:
                if act.slots and arm.animation_data.action_slot is None:
                    arm.animation_data.action_slot = act.slots[0]
            except Exception:
                pass
            f0, f1 = act.frame_range
            scene.frame_set(int(f0 + (f1 - f0) * 0.62))
        else:
            arm.animation_data.action = None
            for pb in arm.pose.bones:
                pb.rotation_quaternion = (1, 0, 0, 0)
                pb.location = (0, 0, 0)
            scene.frame_set(0)
        scene.render.filepath = tmp
        bpy.ops.render.render(write_still=True)
        im = bpy.data.images.load(tmp)
        a = np.empty(W * H * 4, dtype=np.float32)
        im.pixels.foreach_get(a)
        tiles.append(a.reshape(H, W, 4))
        bpy.data.images.remove(im)
    sheet = np.concatenate(tiles, axis=1)
    out = bpy.data.images.new('sheet', W * len(tiles), H, alpha=False)
    out.pixels.foreach_set(sheet.ravel())
    out.filepath_raw = path
    out.file_format = 'JPEG'
    os.makedirs(os.path.dirname(path), exist_ok=True)
    out.save(quality=88)
    os.remove(tmp)
    arm.animation_data.action = None
    print('[bake] preview', path)


def portrait(arm, path, height, look, show, turn, samples=96):
    """A bust on a clear ground, lit like the game's hero portraits: a warm key, a cold rim, the glow of a lamp.
    look, show: the height of its middle and how much it shows, as shares of the figure's height; turn in degrees.
    Runs after preview(), whose lights, ground and pose it replaces."""
    scene = cycles_scene(samples)
    scene.cycles.use_denoising = True
    scene.render.film_transparent = True
    for o in [o for o in scene.collection.objects if o.type in ('LIGHT', 'CAMERA') or (o.type == 'MESH' and o.parent is not arm)]:
        bpy.data.objects.remove(o, do_unlink=True)
    mid = Vector((0, 0, height * look))
    for loc, energy, size, color in (
        ((-1.1, -1.9, 1.5), 62, 0.7, (1.0, 0.8, 0.58)),
        ((1.6, 1.3, 1.2), 70, 0.5, (0.5, 0.66, 1.0)),
        ((1.3, -1.4, 0.1), 16, 0.9, (1.0, 0.62, 0.34)),
    ):
        d = bpy.data.lights.new('l', 'AREA')
        d.energy, d.size, d.color = energy, size, color
        o = bpy.data.objects.new('l', d)
        o.location = mid + Vector(loc)
        o.rotation_euler = Vector(loc).to_track_quat('Z', 'Y').to_euler()
        scene.collection.objects.link(o)
    cam_d = bpy.data.cameras.new('cam')
    cam_d.angle = math.radians(24)
    cam = bpy.data.objects.new('cam', cam_d)
    scene.collection.objects.link(cam)
    scene.camera = cam
    dist, a = height * show / (2 * math.tan(math.radians(12))), math.radians(turn)
    cam.location = mid + Vector((math.sin(a) * dist, -math.cos(a) * dist, dist * 0.12))
    cam.rotation_euler = (mid - cam.location).to_track_quat('-Z', 'Y').to_euler()
    arm.animation_data.action = None
    for pb in arm.pose.bones:
        pb.rotation_quaternion, pb.location = (1, 0, 0, 0), (0, 0, 0)
    scene.render.resolution_x = scene.render.resolution_y = 512
    scene.render.image_settings.file_format = 'PNG'
    scene.render.image_settings.color_mode = 'RGBA'
    os.makedirs(os.path.dirname(path), exist_ok=True)
    scene.render.filepath = path
    bpy.ops.render.render(write_still=True)
    print('[bake] portrait', path)
