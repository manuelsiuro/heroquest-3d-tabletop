"""Painted-miniature materials.

Each material paints the way a miniature is painted: a base coat, a dark
wash that settles in the recesses, a dry-brushed highlight on the edges,
and a surface grain for its kind (cloth weave, leather, hammered metal…).
They are procedural and live on the high-detail model; bake.py bakes them
into the game textures.
"""

import colorsys

import bpy

_cache = {}


def srgb(h):
    """'#rrggbb' -> linear RGBA."""
    h = h.lstrip('#')
    out = []
    for i in (0, 2, 4):
        c = int(h[i : i + 2], 16) / 255
        out.append(c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4)
    return (*out, 1.0)


def _mixc(a, b, t):
    return tuple(a[i] + (b[i] - a[i]) * t for i in range(3)) + (1.0,)


def tone(h, value=1.0, sat=1.0, hue=0.0):
    """A lighter or darker shade of a colour that keeps its hue: '#rrggbb' -> linear RGBA."""
    h = h.lstrip('#')
    r, g, b = (int(h[i : i + 2], 16) / 255 for i in (0, 2, 4))
    hh, ss, vv = colorsys.rgb_to_hsv(r, g, b)
    r, g, b = colorsys.hsv_to_rgb((hh + hue) % 1.0, max(0.0, min(1.0, ss * sat)), max(0.0, min(1.0, vv * value)))
    return srgb('#%02x%02x%02x' % (round(r * 255), round(g * 255), round(b * 255)))


METAL = {
    'steel': '#b9bcc2',
    'iron': '#7d7f86',
    'blackiron': '#4a4b52',
    'bronze': '#b0793d',
    'gold': '#e0b04a',
    'copper': '#b86a45',
    'silver': '#d6d8dc',
}

# kind: (roughness, metallic, wash strength, edge strength, grain strength)
KIND = {
    'cloth': (0.85, 0.0, 0.8, 0.4, 1.0),
    'leather': (0.6, 0.0, 0.8, 0.45, 1.0),
    'skin': (0.55, 0.0, 0.65, 0.3, 0.5),
    'fur': (0.9, 0.0, 0.85, 0.5, 1.0),
    'metal': (0.36, 1.0, 0.9, 0.7, 0.6),
    'mail': (0.45, 1.0, 1.0, 0.6, 1.0),
    'bone': (0.6, 0.0, 0.85, 0.5, 0.8),
    'stone': (0.9, 0.0, 0.8, 0.55, 1.0),
    'wood': (0.7, 0.0, 0.8, 0.45, 1.0),
    'scale': (0.5, 0.0, 0.9, 0.6, 1.0),
    'paint': (0.5, 0.0, 0.6, 0.4, 0.2),
    'gem': (0.12, 0.0, 0.4, 0.6, 0.0),
    'glow': (0.5, 0.0, 0.2, 0.0, 0.0),
}


class _Tree:
    def __init__(self, mat):
        self.t = mat.node_tree
        self.t.nodes.clear()

    def node(self, kind, **props):
        n = self.t.nodes.new(kind)
        for k, v in props.items():
            setattr(n, k, v)
        return n

    def link(self, a, b):
        self.t.links.new(a, b)

    def value(self, v):
        n = self.node('ShaderNodeValue')
        n.outputs[0].default_value = v
        return n.outputs[0]

    def math(self, op, a, b=None, clamp=False):
        n = self.node('ShaderNodeMath', operation=op)
        n.use_clamp = clamp
        for i, x in enumerate((a, b)):
            if x is None:
                continue
            if isinstance(x, (int, float)):
                n.inputs[i].default_value = x
            else:
                self.link(x, n.inputs[i])
        return n.outputs[0]

    def remap(self, x, a, b, c=0.0, d=1.0):
        n = self.node('ShaderNodeMapRange')
        n.clamp = True
        self.link(x, n.inputs['Value'])
        n.inputs['From Min'].default_value = a
        n.inputs['From Max'].default_value = b
        n.inputs['To Min'].default_value = c
        n.inputs['To Max'].default_value = d
        return n.outputs['Result']

    def mix(self, fac, a, b, blend='MIX'):
        n = self.node('ShaderNodeMix', data_type='RGBA', blend_type=blend)
        n.clamp_factor = True
        sock = {s.identifier: s for s in n.inputs}
        for key, x in (('Factor_Float', fac), ('A_Color', a), ('B_Color', b)):
            if isinstance(x, (int, float)):
                sock[key].default_value = x
            elif isinstance(x, tuple):
                sock[key].default_value = x
            else:
                self.link(x, sock[key])
        return next(s for s in n.outputs if s.identifier == 'Result_Color')


def _grain(T, kind, coord, scale):
    """Height field (0..1) of the surface grain for a kind."""

    def noise(s, detail=2.0, rough=0.5, vec=coord):
        n = T.node('ShaderNodeTexNoise')
        n.inputs['Scale'].default_value = s * scale
        n.inputs['Detail'].default_value = detail
        n.inputs['Roughness'].default_value = rough
        T.link(vec, n.inputs['Vector'])
        return n.outputs[0]

    def voronoi(s, feature='F1', vec=coord):
        n = T.node('ShaderNodeTexVoronoi', feature=feature)
        n.inputs['Scale'].default_value = s * scale
        T.link(vec, n.inputs['Vector'])
        return n.outputs['Distance']

    def stretched(sx, sy, sz):
        m = T.node('ShaderNodeMapping')
        m.inputs['Scale'].default_value = (sx, sy, sz)
        T.link(coord, m.inputs['Vector'])
        return m.outputs[0]

    if kind == 'cloth':
        weave = T.math('ADD', T.math('MULTIPLY', voronoi(260), 0.6), T.math('MULTIPLY', noise(26, 3), 0.9))
        return weave
    if kind == 'leather':
        cells = T.remap(voronoi(120, 'DISTANCE_TO_EDGE'), 0.0, 0.12)
        return T.math('ADD', T.math('MULTIPLY', cells, 0.5), T.math('MULTIPLY', noise(40, 3), 0.7))
    if kind == 'skin':
        return T.math('ADD', T.math('MULTIPLY', noise(160, 2), 0.5), T.math('MULTIPLY', noise(30, 2), 0.5))
    if kind == 'fur':
        # strands running down the body
        return noise(1.0, 3, 0.6, stretched(220, 220, 26))
    if kind == 'metal':
        dents = noise(46, 2)
        scratch = noise(1.0, 2, 0.6, stretched(30, 300, 300))
        return T.math('ADD', T.math('MULTIPLY', dents, 0.7), T.math('MULTIPLY', scratch, 0.35))
    if kind == 'mail':
        return T.remap(voronoi(210), 0.0, 0.6)
    if kind == 'scale':
        return T.remap(voronoi(95), 0.0, 0.7)
    if kind == 'bone':
        cracks = T.remap(voronoi(60, 'DISTANCE_TO_EDGE'), 0.0, 0.05)
        return T.math('ADD', T.math('MULTIPLY', cracks, 0.5), T.math('MULTIPLY', noise(90, 3), 0.6))
    if kind == 'stone':
        return T.math('ADD', T.math('MULTIPLY', noise(34, 5, 0.65), 1.0), T.math('MULTIPLY', T.remap(voronoi(50, 'DISTANCE_TO_EDGE'), 0.0, 0.08), 0.4))
    if kind == 'wood':
        return noise(1.0, 3, 0.6, stretched(180, 14, 180))
    return noise(60, 2)


def paint(color, kind='cloth', wash=None, edge=None, rough=None, metal=None, grain=None, vary=0.05, emit=0.0, scale=1.0, wash_color=None, dirt=0.0):
    """A painted material.

    color   '#rrggbb' or a METAL name for kind 'metal'/'mail'
    kind    cloth, leather, skin, fur, metal, mail, bone, stone, wood, scale, paint, gem, glow
    wash    0..1 how dark the recesses get      edge   0..1 how bright the edges get
    grain   strength of the surface grain       vary   uneven colour, 0..0.2
    emit    glow strength (kind 'glow' defaults to 4)
    dirt    0..1 grime rising from the feet
    """
    if kind in ('metal', 'mail') and color in METAL:
        color = METAL[color]
    k_rough, k_metal, k_wash, k_edge, k_grain = KIND[kind]
    wash = k_wash if wash is None else wash
    edge = k_edge if edge is None else edge
    rough = k_rough if rough is None else rough
    metal = k_metal if metal is None else metal
    grain = k_grain if grain is None else grain
    if kind == 'glow' and emit == 0.0:
        emit = 4.0
    key = (color, kind, wash, edge, rough, metal, grain, vary, emit, scale, wash_color, dirt)
    if key in _cache:
        return _cache[key]

    mat = bpy.data.materials.new(f'{kind}_{color}_{len(_cache)}')
    if hasattr(mat, 'use_nodes'):
        try:
            mat.use_nodes = True
        except Exception:
            pass
    T = _Tree(mat)
    base = srgb(color)
    # shade: a deep, slightly cooler tone of the same colour; highlight: lighter and a touch warmer
    dark = srgb(wash_color) if wash_color else _mixc(tone(color, 0.24, 1.1, -0.02), (0.02, 0.015, 0.02, 1), 0.35)
    light = tone(color, 1.6, 0.7, 0.0) if metal < 0.5 else _mixc(tone(color, 1.8, 0.4), (1, 1, 1, 1), 0.35)

    tc = T.node('ShaderNodeTexCoord')
    coord = tc.outputs['Object']
    geo = T.node('ShaderNodeNewGeometry')

    # base coat, a little uneven
    n = T.node('ShaderNodeTexNoise')
    n.inputs['Scale'].default_value = 7 * scale
    n.inputs['Detail'].default_value = 2
    T.link(coord, n.inputs['Vector'])
    col = T.mix(T.remap(n.outputs[0], 0.3, 0.7), tone(color, 1 - vary * 2.4, 1.05), tone(color, 1 + vary * 1.6, 0.95))

    height = _grain(T, kind, coord, scale) if grain > 0 else None

    attr = T.node('ShaderNodeAttribute', attribute_name='curv')
    curv = attr.outputs['Fac']
    form = T.node('ShaderNodeAttribute', attribute_name='form').outputs['Fac']

    # volume: swells a shade lighter, hollows a shade darker (what a painter does with layers)
    col = T.mix(T.math('MULTIPLY', T.remap(form, 0.49, 0.36), 0.75 * wash), col, dark)
    col = T.mix(T.math('MULTIPLY', T.remap(form, 0.53, 0.7), 0.32 * (0.35 + edge)), col, light)
    # and light from above: undersides fall into shade
    nz = T.node('ShaderNodeSeparateXYZ')
    T.link(geo.outputs['Normal'], nz.inputs[0])
    col = T.mix(T.math('MULTIPLY', T.remap(nz.outputs['Z'], 0.15, -0.8), 0.45), col, dark)
    col = T.mix(T.math('MULTIPLY', T.remap(nz.outputs['Z'], 0.45, 1.0), 0.14), col, light)

    # wash: dark paint that settles in creases, where the surface is enclosed, and in the grain's pits
    ao = T.node('ShaderNodeAmbientOcclusion')
    ao.samples = 12
    ao.inputs['Distance'].default_value = 0.035
    recess = T.math('POWER', T.remap(ao.outputs['AO'], 0.3, 0.92, 1.0, 0.0), 1.2)
    recess = T.math('MAXIMUM', recess, T.remap(curv, 0.47, 0.34))
    # skin and gems take their grain as relief only: painted pores read as a rash
    tinted = height is not None and kind not in ('skin', 'gem', 'glow', 'paint')
    if tinted:
        pits = T.remap(height, 0.25, 0.6, 1.0, 0.0)
        recess = T.math('ADD', recess, T.math('MULTIPLY', pits, 0.35 * min(1.0, grain)), clamp=True)
    col = T.mix(T.math('MULTIPLY', recess, wash, clamp=True), col, dark)

    # dry brush: light paint that catches edges and the grain's peaks
    if edge > 0:
        e = T.remap(curv, 0.57, 0.74)
        if tinted:
            e = T.math('ADD', e, T.math('MULTIPLY', T.remap(height, 0.55, 0.85), 0.3 * min(1.0, grain)), clamp=True)
        col = T.mix(T.math('MULTIPLY', e, edge, clamp=True), col, light)

    if dirt > 0:
        sep = T.node('ShaderNodeSeparateXYZ')
        T.link(coord, sep.inputs[0])
        low = T.remap(sep.outputs['Z'], 0.02, 0.28, 1.0, 0.0)
        col = T.mix(T.math('MULTIPLY', low, dirt), col, srgb('#3a3027'))

    bsdf = T.node('ShaderNodeBsdfPrincipled')
    T.link(col, bsdf.inputs['Base Color'])
    bsdf.inputs['Metallic'].default_value = metal
    r = T.math('ADD', T.math('MULTIPLY', T.remap(n.outputs[0], 0.3, 0.7), 0.16), rough - 0.08, clamp=True)
    if metal > 0.5:
        # worn recesses of metal are dull
        r = T.math('ADD', r, T.math('MULTIPLY', recess, 0.35), clamp=True)
    T.link(r, bsdf.inputs['Roughness'])
    if height is not None:
        bump = T.node('ShaderNodeBump')
        bump.inputs['Strength'].default_value = min(1.0, 0.8 * grain)
        bump.inputs['Distance'].default_value = 0.0025
        T.link(height, bump.inputs['Height'])
        T.link(bump.outputs['Normal'], bsdf.inputs['Normal'])
    if emit > 0:
        bsdf.inputs['Emission Color'].default_value = base
        bsdf.inputs['Emission Strength'].default_value = emit
    out = T.node('ShaderNodeOutputMaterial')
    T.link(bsdf.outputs['BSDF'], out.inputs['Surface'])
    mat['kind'] = kind
    _cache[key] = mat
    return mat


def metal(color, rough=0.32, **kw):
    return paint(color, 'metal', rough=rough, **kw)


def glow(color, emit=2.0):
    return paint(color, 'glow', emit=emit)


def principled(mat):
    return next(n for n in mat.node_tree.nodes if n.type == 'BSDF_PRINCIPLED')


def clear_cache():
    _cache.clear()
