"""The five traders (src/content/traders.ts): people with goods, not weapons. Each has a brass band on the base
and a clear outline of its own: a broad smith, a bent herb-wife, a slim jeweller, a scribe with a fan of
scroll cases, a peddler under a pack bigger than himself.
"""

import math

from families import gear, hafted
from families.folk import Folk
from families.shapes import band, chain, cut_gem, rivets
from lib import kit
from lib.anatomy import robe_weights
from lib.kit import add, ball, box, lathe, lerp, limb, mul, norm, ring, sheet, sub, tube
from lib.mats import paint

HALF = math.pi / 2
BRASS = '#c98f3c'
WARM = '#ffc46a'  # lantern light


def greet(side='L', bow=0.24, item=0.0):
    """Welcomes a customer: a bow of the head and shoulders while one arm opens towards them."""
    k = 1 if side == 'L' else -1
    # `item` turns the wrist back so that what the hand holds stays upright
    out = {'arm' + side: (-0.55, 0, 0.4 * k), 'fore' + side: (-0.3, 0, 0.3 * k), 'item' + side: (item, 0, 0), 'torso': (bow, 0.12 * k, 0), 'head': (bow * 0.5, 0.1 * k, 0.06 * k)}
    up = {**out, 'torso': (bow * 0.25, 0.08 * k, 0), 'head': (-0.08, 0.06 * k, 0)}
    return [(0, {}), (0.34, out, 'out'), (0.55, out), (0.78, up), (1, {})]


# the portrait's frame: how high it looks and how much it shows, as shares of the figure's height, and from which side
PORTRAIT = dict(smith=(0.81, 0.72, -14), apothecary=(0.8, 0.72, -16), jeweller=(0.8, 0.68, -20), scribe=(0.85, 0.74, -18), peddler=(0.72, 0.64, -24))


def trader(name, size, base=0.33, greeting=None, motion=None, **st):
    m = dict(cast='hands', clips=dict(cheer=greeting or greet()), flare=WARM, **(motion or {}))
    f = Folk(name, size, base, base_kind='hero', base_color=BRASS, motion=m, **st)
    f.fig.portrait = PORTRAIT[name]
    return f


def face(f, iris='#3a2616', **o):
    """A head with whites to its eyes: a customer looks a trader in the face."""
    f.head(eyes='#e9e0cf', eye_r=1.05, **o)
    f.fig.add(kit.join([ball(f.P(q * 0.35, 0.04, 0.915), f.r * 0.078, sq=(1, 1, 0.5), sub=2) for q in (-1, 1)], 'pupils'), paint(iris, 'gem', edge=0.0, wash=0.0, vary=0.0), 'head', detail=0.8)
    f.fig.add(kit.join([ball(f.P(q * 0.36, 0.125, 0.8), f.r * 0.15, sq=(1.05, 0.8, 1), rot=(0.25, 0, -q * 0.12), sub=2) for q in (-1, 1)], 'lids'), f.skin, 'head', detail=0.9)


def body_width(f, y):
    """How far clothes stand out from the spine at a height, for an apron or a strap laid over them."""
    J, sw = f.J, f.sw
    w, sh = J['waist'][1], J['shoulderL'][1]
    if y > w:
        t = (y - w) / (sh - w)
        return sw * (0.86 + 0.24 * kit.smoothstep(0, 0.6, t) - 0.16 * kit.smoothstep(0.7, 1.0, t))
    return sw * (0.86 + 0.3 * kit.smoothstep(w, J['hip'][1] - 0.02, y) + 0.12 * kit.smoothstep(J['hip'][1], J['kneeL'][1], y))


def apron(f, color, bottom, kind='leather', wide=1.05, bib=0.5, out=1.07, top=0.86, straps='#3a2416', pocket=True, depth=0.86, over=None, string=0.97):
    """An apron: a bib on the chest, its strings round the neck, a wide skirt below the belt. over(a, y): the surface it lies on."""
    J, k = f.J, f.k
    w, y1 = J['waist'][1], lerp(J['waist'], J['shoulderL'], top)[1]
    m = paint(color, kind, edge=0.6, dirt=0.35, vary=0.1, **(dict(scale=2.0) if kind == 'leather' else {}))

    def at(a, y, o=1.0):
        if over:
            p = over(a, y)
            return (p[0] * o, y, p[2] * o + 0.022)
        r = body_width(f, y) * out * o
        return (math.sin(a) * r, y, math.cos(a) * r * depth + J['chest'][2] * kit.smoothstep(w, y1, y))

    def fn(u, v):
        y = y1 + (bottom - y1) * v
        half = bib + (wide - bib) * kit.smoothstep(w + 0.05 * k, w - 0.01 * k, y)
        a = (u - 0.5) * 2 * half
        p = at(a, y)
        fold = 0.008 * k * math.sin(a * 6) * kit.smoothstep(w, bottom, y)
        return (p[0] * (1 + fold), p[1] - 0.012 * k * math.cos(a) * v, p[2] + fold)
    wt = robe_weights(J, 0.5)
    f.fig.add(sheet(fn, 40, 34, 0.009 * k, 'apron'), m, weights=wt, detail=1.7)
    lace = f.leather(straps)
    for q in (-1, 1):
        a = at(q * bib, y1)
        f.fig.add(tube([add(a, (0, -0.006 * k, 0.004)), (q * f.sw * 0.56, J['shoulderL'][1] + 0.034 * k, J['neck'][2] + f.sw * 0.5), (q * f.sw * 0.42, J['neck'][1] + 0.012 * k, J['neck'][2] - 0.02 * k)], 0.0075 * k, seg=7, sq=0.6), lace, 'torso', detail=0.6)
    f.fig.add(tube([at(i / 24 * 2 * math.pi, w, string) for i in range(25)], 0.0095 * k, seg=8, samples=1), lace, 'torso', detail=0.9)
    if pocket:
        y = lerp(J['hip'], J['kneeL'], 0.25)[1]
        fp = lambda u, v: at((u - 0.5) * 0.85 * wide, y + (0.5 - v) * 0.075 * k, 1.045)
        f.fig.add(sheet(fp, 12, 8, 0.008 * k, 'pocket'), m, weights=wt, detail=0.6)
    return at


def bag(f, at, color, w=0.075, h=0.075, d=0.04, flap=None, bone='hips'):
    """A satchel: a soft box, its flap and buckle, facing out along x."""
    k, q = f.k, 1 if at[0] > 0 else -1
    m = f.leather(color)
    rot = (0, q * HALF * 0.75, 0)
    o = box(at, (w * k, h * k, d * k), rot, bevel=0.012 * k, bseg=3)
    f.fig.add(o, m, bone, detail=0.9)
    n = (math.sin(rot[1]), 0, math.cos(rot[1]))
    f.fig.add(box(add(at, add(mul(n, d * 0.32 * k), (0, h * 0.2 * k, 0))), (w * 1.07 * k, h * 0.66 * k, d * 0.55 * k), rot, bevel=0.008 * k), f.leather(flap or color), bone, detail=0.7)
    f.fig.add(box(add(at, add(mul(n, d * 0.64 * k), (0, -0.06 * h * k, 0))), (0.018 * k, 0.02 * k, 0.008 * k), rot, bevel=0.003 * k), paint(BRASS, 'metal'), bone, detail=0.4)


def strap(f, color, side=1, end=None, r=0.0095):
    """One strap over a shoulder, across the chest to `end` at the other hip, and up the back."""
    J, k, sw = f.J, f.k, f.sw
    z, y1 = J['chest'][2], J['shoulderL'][1]
    end = end or (-side * sw * 1.12, J['hip'][1] + 0.01 * k, 0)
    mid = lerp(J['waist'], J['shoulderL'], 0.45)[1]
    top = (side * sw * 0.55, y1 + 0.04 * k, z - 0.004)
    front = [top, (side * sw * 0.42, y1 - 0.02 * k, z + sw * 0.86), (-side * sw * 0.2, mid, z + sw * 1.04), (-side * sw * 0.86, J['waist'][1] + 0.01, z * 0.4 + sw * 0.7), end]
    back = [top, (side * sw * 0.35, y1 - 0.03 * k, z - sw * 0.9), (-side * sw * 0.3, mid, z - sw * 1.0), (-side * sw * 0.9, J['waist'][1], -sw * 0.6), end]
    for pts in (front, back):
        f.fig.add(tube(pts, r * k, seg=8, sq=0.5), f.leather(color), 'torso', detail=0.8)


def lantern(f, c, bone, s=1.0):
    """A small caged lantern, lit; c is its ring."""
    k = f.k * s
    iron = paint('#5a4a34', 'metal', rough=0.45)
    q = add(c, (0, -0.062 * k, 0))
    f.fig.add(ring(add(c, (0, -0.004 * k, 0)), 0.011 * k, 0.0035 * k, rot=(HALF, 0, 0), seg=14, rseg=6), iron, bone, detail=0.5)
    f.fig.add(lathe([(0, 0.052 * k), (0.008 * k, 0.05 * k), (0.033 * k, 0.03 * k), (0.033 * k, 0.024 * k), (0, 0.024 * k)], c=q, seg=18), iron, bone, detail=0.7)
    f.fig.add(lathe([(0, -0.03 * k), (0.034 * k, -0.03 * k), (0.034 * k, -0.04 * k), (0, -0.04 * k)], c=q, seg=18), iron, bone, detail=0.6)
    f.fig.add(kit.join([limb(add(q, (math.cos(a) * 0.03 * k, -0.032 * k, math.sin(a) * 0.03 * k)), add(q, (math.cos(a) * 0.03 * k, 0.028 * k, math.sin(a) * 0.03 * k)), 0.0034 * k, 0.0034 * k, seg=6, rings=2) for a in (0.785, 2.356, 3.927, 5.498)], 'bars'), iron, bone, detail=0.8)
    f.fig.add(lathe([(0, 0.025 * k), (0.02 * k, 0.022 * k), (0.024 * k, 0), (0.02 * k, -0.027 * k), (0, -0.03 * k)], c=q, seg=16), paint(WARM, 'glow', emit=2.4), bone, detail=0.9)


# ---------------------------------------------------------------- the smith


def smith():
    """Broad and bare-armed: a headscarf, a scorched apron, a sledge on her shoulder, hot iron in the tongs."""
    f = trader('smith', 0.8, 0.36, skin='#c08a62', broad=1.26, legs=0.95, stance=0.028, armR=(-0.15, 0.5), foreR=(-2.05, 0.18), armL=(-0.25, 0.42), foreL=(-1.25, 0.05), greeting=greet('L', 0.2, 0.5), motion=dict(attack='hammer', heavy=0.4))
    J, k = f.J, f.k
    f.body(arm=1.22, leg=1.1, belly=1.0, muscle=0.85, neck=1.1, chest=1.0, legs=False, hands=('fist', 'fist'), hand=1.12)
    face(f, '#3f5a3a', r=0.074, age=0.15, jaw=0.88, chin=0.9, nose=0.75, brow=0.6, cheek=0.9, mouth=0.7, brows='#5a2a16')
    P, r = f.P, f.r
    f.hair('#7a3318', 'tied', 0.75)
    scarf = paint('#b03a24', 'cloth', edge=0.6)
    f.fig.add(sheet(lambda u, v: P(math.sin((u - 0.5) * 2 * math.pi) * 1.06 * math.cos(v * HALF) ** 0.6, 0.36 + 0.86 * math.sin(v * HALF) - 0.14 * math.cos((u - 0.5) * 2 * math.pi + math.pi), -0.08 + 1.1 * math.cos((u - 0.5) * 2 * math.pi) * math.cos(v * HALF) ** 0.6), 40, 10, r * 0.07, 'scarf'), scarf, 'head', detail=1.4)
    f.fig.add(kit.join([ball(P(0.75, 0.5, 0.72), r * 0.2, sub=2), tube([P(0.75, 0.5, 0.75), P(1.05, 0.72, 0.85), P(1.25, 0.6, 0.8)], [r * 0.08, r * 0.15, r * 0.03], seg=8, sq=0.5), tube([P(0.75, 0.48, 0.75), P(1.0, 0.3, 0.9), P(1.1, 0.0, 0.85)], [r * 0.08, r * 0.15, r * 0.03], seg=8, sq=0.5)], 'knot'), scarf, 'head', detail=0.9)
    f.vest('#8a7a62', 'cloth', long=0.3, collar=False)
    f.trousers('#4b3c30')
    f.boots('#2e2018', high=0.6, fold='#5a3c26')
    apron(f, '#7a4a28', J['kneeL'][1] - 0.01, wide=0.92)
    f.bracers('#3a2618', 'leather', sides='L', t=(0.45, 0.92))
    f.bracers('#3a2618', 'leather', sides='R', t=(0.55, 0.92))
    # soot, where a hand wiped a brow and leant on an anvil
    gear.face_paint(f, '#3a2a22', [[(0.5, -0.12, 0.86), (0.62, -0.3, 0.7), (0.66, -0.44, 0.55)], [(-0.45, 0.42, 0.9), (-0.2, 0.5, 0.95), (0.05, 0.47, 0.98)]], 0.11)
    # a long sledge laid back on the right shoulder
    wood, iron = paint('#8a6238', 'wood', edge=0.6), paint('#6e737b', 'metal', rough=0.42, edge=0.9)
    h = J['handR']
    d = norm((-0.1, 0.62, -0.78))
    a, b = add(h, mul(d, -0.09 * k)), add(h, mul(d, 0.27 * k))
    f.fig.add(limb(a, b, 0.0125 * k, 0.014 * k, seg=12), wood, 'itemR', detail=1.0)
    f.fig.add(band(a, b, 0.02, 0.09, 0.0165 * k, 0.0165 * k), iron, 'itemR', detail=0.4)
    head = [box((0, 0, 0), (0.135 * k, 0.072 * k, 0.072 * k), bevel=0.012 * k, bseg=3)] + [box((q * 0.072 * k, 0, 0), (0.022 * k, 0.084 * k, 0.084 * k), bevel=0.008 * k) for q in (-1, 1)]
    f.fig.add(kit.aim(kit.join(head, 'sledge'), d, b), iron, 'itemR', detail=2.0)
    # tongs with a horseshoe fresh from the fire
    t = J['handL']
    e = add(t, (0.012, 0.03 * k, 0.15 * k))
    piv = lerp(t, e, 0.62)
    dark = paint('#4b4a4e', 'metal', rough=0.5)
    arms = [tube([add(t, (q * 0.017 * k, -0.03 * k, -0.07 * k)), add(t, (q * 0.012 * k, 0, 0)), piv, add(lerp(piv, e, 0.5), (-q * 0.017 * k, 0, 0)), add(e, (-q * 0.004 * k, 0, 0))], 0.0062 * k, seg=7) for q in (-1, 1)]
    f.fig.add(kit.join(arms + [ball(piv, 0.012 * k, sub=2)], 'tongs'), dark, 'itemL', detail=1.2)
    shoe = [add(e, (math.sin(a) * 0.04 * k, 0.034 * k + 0.0 * a, 0.032 * k - math.cos(a) * 0.04 * k)) for a in [(i / 12 - 0.5) * 4.9 for i in range(13)]]
    f.fig.add(tube(shoe, 0.0115 * k, seg=8, sq=0.8, samples=2), paint('#ff7a22', 'glow', emit=2.6), 'itemL', detail=1.3)
    f.done()


# ---------------------------------------------------------------- the apothecary


def apothecary():
    """A small bent herb-wife: a white bonnet, green skirts, a mortar in her arm, bottles and dried bundles all round."""
    f = trader('apothecary', 0.7, 0.33, skin='#d8a585', broad=1.0, hunch=0.05, headY=0.628, armR=(-1.0, 0.3), foreR=(-2.6, -0.7), armL=(-0.45, 0.36), foreL=(-1.45, -0.7), greeting=greet('R', 0.22, 0.3))
    J, k = f.J, f.k
    f.hands('fist', 'fist', 1.05)
    face(f, '#35603a', r=0.069, age=0.8, nose=1.8, nose_w=1.1, chin=1.4, jaw=0.95, cheek=1.05, mouth=0.9, brows='#cfc8bc')
    P, r = f.P, f.r
    f._hair(kit.join([tube([P(q * 0.05, 0.78, 0.66), P(q * 0.5, 0.5, 0.86), P(q * 0.86, 0.02, 0.5)], [r * 0.12, r * 0.14, r * 0.02], seg=8) for q in (-1, 1)], 'parting'), '#d8d2c6', detail=0.8)
    linen = paint('#e8dcc2', 'cloth', edge=0.4, wash=0.8)

    # the bonnet: a puffed crown gathered behind a frill round the face
    def frill(u, v):
        a = (u - 0.5) * 2 * 2.35
        R = 1.02 + 0.38 * v
        return P(math.sin(a) * R * 0.98, 0.14 + math.cos(a) * R, 0.42 + 0.36 * v + 0.07 * math.sin(a * 11) * v)
    f.fig.add(sheet(frill, 66, 6, r * 0.075, 'frill'), linen, 'head', detail=1.5)
    puff = ball(P(0, 0.4, -0.3), r * 1.24, sq=(0.98, 0.98, 0.9), sub=4)
    kit.noise_displace(puff, r * 0.12, r * 0.4, seed=5)
    f.fig.add(puff, linen, 'head', detail=1.5)
    f.fig.add(tube([P(math.sin(a) * 1.05, 0.14 + math.cos(a) * 1.05, 0.4) for a in [(i / 20 - 0.5) * 4.7 for i in range(21)]], r * 0.085, seg=7, samples=1), paint('#5f8a4a', 'cloth'), 'head', detail=0.7)

    robe = f.robe('#4f6b38', sleeves=False, flare=1.15, folds=9, width=1.05, detail=1.7)
    f.sleeves('#4f6b38', to=0.62, r=1.12, puff=0.35)
    apron(f, '#d9c9a4', 0.09 * k, 'cloth', wide=0.85, bib=0.42, straps='#b8a57e', pocket=False, over=lambda a, y: _on_robe(f, robe, a, y))
    f.mantle('#8a5a34', r=0.12, drop=0.085, points=9, jag=0.016)
    # the mortar on her left palm, the pestle in it
    c = add(J['handL'], (-0.038 * k, 0.045 * k, 0.03 * k))
    stone = paint('#a9a49a', 'stone', edge=0.6)
    f.fig.add(lathe([(0, -0.045), (0.034, -0.045), (0.036, -0.037), (0.024, -0.028), (0.044, -0.008), (0.053, 0.022), (0.056, 0.04), (0.049, 0.042), (0.044, 0.024), (0.03, 0.005), (0, 0.002)], c=(0, 0, 0), seg=26), stone, 'itemL', detail=1.5)
    kit.transform(f.fig.parts[-1]['obj'], at=c, scale=k * 1.15)
    f.fig.add(ball(add(c, (0, 0.022 * k, 0)), 0.045 * k, sq=(1, 0.3, 1), sub=2), paint('#8fd04a', 'glow', emit=0.7), 'itemL', detail=0.7)
    f.fig.add(tube([add(c, (0.012 * k, 0.02 * k, 0.0)), J['handR'], add(J['handR'], mul(norm(sub(J['handR'], c)), 0.045 * k))], [0.015 * k, 0.0095 * k, 0.013 * k], seg=10), paint('#c9b48a', 'wood'), 'itemR', detail=0.8)
    # bottles on the belt, herbs drying at the hip, the satchel
    for i, (a, col) in enumerate(((-1.25, '#c8402e'), (-0.88, '#4a9ad0'), (0.9, '#e0a52e'))):
        p = add(_on_robe(f, robe, a, J['hip'][1] - 0.012 * k), mul((math.sin(a), 0, math.cos(a)), 0.02 * k))
        s = 1.55 * k
        f.fig.add(lathe([(0, -0.024 * s), (0.0135 * s, -0.022 * s), (0.017 * s, -0.008 * s), (0.0075 * s, 0.009 * s), (0.007 * s, 0.02 * s), (0, 0.02 * s)], c=p, seg=14), paint(col, 'gem', rough=0.08, emit=0.55), 'hips', detail=0.9)
        f.fig.add(limb(add(p, (0, 0.017 * s, 0)), add(p, (0, 0.03 * s, 0)), 0.008 * s, 0.0085 * s, seg=8), paint('#8a6238', 'wood'), 'hips', detail=0.5)
    a = 1.3
    p = _on_robe(f, robe, a, J['hip'][1] + 0.005 * k)
    p = add(p, (0.02 * k, 0, 0))
    for col, off, L in (('#8fae44', -0.025, 0.15), ('#c9a83a', 0.015, 0.125), ('#a06ab4', 0.055, 0.105)):
        q = add(p, (0, 0, off * k))
        leaves = [tube([q, add(q, (f.rnd.uniform(-0.3, 0.8) * 0.04 * k, -L * 0.5 * k, f.rnd.uniform(-1, 1) * 0.022 * k)), add(q, (f.rnd.uniform(-0.2, 1) * 0.045 * k, -L * k * f.rnd.uniform(0.8, 1.15), f.rnd.uniform(-1, 1) * 0.036 * k))], [0.004 * k, 0.014 * k, 0.003 * k], seg=6) for _ in range(9)]
        f.fig.add(kit.join(leaves, 'herbs'), paint(col, 'fur', edge=0.7), 'hips', detail=0.9)
    sat = add(_on_robe(f, robe, -1.75, J['hip'][1] - 0.035 * k), (-0.028 * k, 0, 0))
    strap(f, '#5a3820', 1, add(sat, (0.01 * k, 0.045 * k, 0)))
    bag(f, sat, '#7a4e2c', 0.105, 0.09, 0.055, '#5a3820')
    f.done()


def _on_robe(f, fn, a, y):
    """The point of a robe's surface at angle a (0 in front) and height y."""
    ys, hem = f.J['shoulderL'][1] + 0.03, 0.012
    return fn((0.5 + a / (2 * math.pi)) % 1.0, max(0.0, min(1.0, (ys - y) / (ys - hem))))


# ---------------------------------------------------------------- the jeweller


def jeweller():
    """Tall and slim in a plum coat edged with gold: an eyeglass on a chain, a stone held to the light, an open case."""
    f = trader('jeweller', 0.86, 0.31, skin='#8a5a3c', broad=0.84, armR=(-0.7, 0.34), foreR=(-2.2, 0.1), armL=(-0.4, 0.34), foreL=(-1.42, 0.1), greeting=greet('R', 0.3, 0.2), motion=dict(heavy=0.0))
    J, k = f.J, f.k
    f.hands('fist', 'open', 0.95)
    face(f, '#3a2414', age=0.45, jaw=0.85, chin=1.0, nose=1.3, nose_w=0.85, cheek=1.0, brows='#15100e')
    P, r = f.P, f.r
    f.hair('#1c1614', 'short', 1.0)
    # a waxed moustache and a pointed tuft
    f._hair(kit.join([tube([P(q * 0.04, -0.34, 1.06), P(q * 0.3, -0.4, 1.0), P(q * 0.62, -0.22, 0.82)], [r * 0.07, r * 0.085, r * 0.01], seg=7) for q in (-1, 1)] + [tube([P(0, -0.68, 0.86), P(0, -0.98, 0.92), P(0, -1.3, 0.86)], [r * 0.13, r * 0.12, r * 0.01], seg=8)], 'tuft'), '#1c1614', detail=0.9)
    velvet = paint('#6a2450', 'cloth', edge=0.65, wash=0.85)
    gold = paint('gold', 'metal', rough=0.3)
    # a round cap with a gold rim, a feather and a stone
    f.fig.add(lathe([(0, 0.95), (0.6, 0.9), (1.08, 0.64), (1.16, 0.3), (1.02, 0.02), (0.96, 0.02), (0, 0.4)], c=(0, 0, 0), seg=32, sq=1.04), velvet, 'head', detail=1.2)
    kit.transform(f.fig.parts[-1]['obj'], at=P(0, 0.52, -0.1), scale=r, rot=(-0.1, 0, -0.1))
    f.fig.add(ring(P(0, 0.56, -0.1), r * 1.05, r * 0.08, rot=(-0.1, 0, -0.1), sq=1.04, seg=34, flat=1.8), gold, 'head', detail=0.8)
    gear.plume(f, (0.95, 0.75, 0.25), '#e8c25a', long=2.3, wide=0.34, d=(0.35, 0.95, -0.8), droop=0.55)
    f.trousers('#2c2632')
    f.boots('#1f1816', high=0.7, fold='#6a4630')
    f.vest('#c9a04e', 'cloth', w=0.96, long=0.35)
    f.robe(velvet, trim='gold', open_front=0.5, flare=0.48, folds=6, sleeves=False, width=1.05, hem=0.13 * k, detail=1.7)
    f.sleeves(velvet, to=0.7, r=1.02, puff=0.2)
    for s in 'LR':
        e, h = J['elbow' + s], J['hand' + s]
        f.fig.add(band(e, h, 0.6, 0.8, 0.037 * k, 0.041 * k), gold, 'fore' + s, detail=0.6)
        f.fig.add(band(e, h, 0.78, 0.9, 0.03 * k, 0.036 * k), paint('#efe6d2', 'cloth'), 'fore' + s, detail=0.5)
    f.mantle('#efe6d2', r=0.07, drop=0.04, points=16, jag=0.012, gap=0.3)
    f.belt('#2a1a16', BRASS)
    # the eyeglass in his right eye, its chain down to the coat
    e = P(-0.36, 0.045, 1.0)
    f.fig.add(ring(e, r * 0.25, r * 0.055, rot=(HALF, 0, 0), seg=22, rseg=7), gold, 'head', detail=2.6)
    f.fig.add(lathe([(0, 0.02 * r), (0.22 * r, 0.0), (0, -0.02 * r)], c=e, rot=(HALF, 0, 0), seg=18), paint('#bfe6ff', 'gem', rough=0.05, emit=0.6), 'head', detail=1.2)
    f.fig.add(chain([add(e, (-r * 0.25, 0, 0)), P(-0.75, -0.7, 0.8), P(-0.62, -1.35, 0.85)], 0.016 * k, 0.01 * k, 0.0024 * k), gold, 'head', detail=0.6)
    # a stone held up
    h = J['handR']
    f.fig.add(cut_gem(add(h, (0.004, 0.036 * k, 0.018 * k)), 0.022 * k, sides=8, rot=(0.5, 0, 0.2)), paint('#ff3a5a', 'glow', emit=1.6), 'itemR', detail=1.0)
    # the case on his left palm: velvet, gold corners, stones that glint
    c = add(J['handL'], (0.004, 0.032 * k, 0.03 * k))
    wood = paint('#5a2e1c', 'wood', edge=0.7)
    f.fig.add(box(c, (0.135 * k, 0.04 * k, 0.092 * k), bevel=0.006 * k), wood, 'itemL', detail=1.0)
    f.fig.add(box(add(c, (0, 0.0185 * k, 0)), (0.118 * k, 0.01 * k, 0.075 * k), bevel=0.003 * k), paint('#efe0c0', 'cloth'), 'itemL', detail=0.6)
    lid = (-0.3, 0, 0)
    f.fig.add(box(add(c, (0, 0.066 * k, 0.0)), (0.135 * k, 0.092 * k, 0.02 * k), (0, 0, 0), bevel=0.006 * k), wood, 'itemL', detail=0.8)
    f.fig.add(box(add(c, (0, 0.066 * k, 0.0)), (0.115 * k, 0.074 * k, 0.026 * k), bevel=0.003 * k), paint('#8a2a3a', 'cloth'), 'itemL', detail=0.6)
    for o in (f.fig.parts[-1]['obj'], f.fig.parts[-2]['obj']):  # the lid stands open at the back of the case, towards him
        kit.transform(o, rot=lid, pivot=add(c, (0, 0.02 * k, 0)))
        kit.transform(o, at=(0, 0, -0.05 * k))
    for i, col in enumerate(('#3fd07a', '#4aa8ff', '#ffb52e', '#ff4a6a', '#c07aff', '#e8f4ff')):
        p = add(c, (((i % 3) - 1) * 0.038 * k, 0.031 * k, (0.016 if i < 3 else -0.016) * k))
        f.fig.add(cut_gem(p, 0.0145 * k, sides=6), paint(col, 'glow', emit=1.5), 'itemL', detail=0.55)
    f.done()


# ---------------------------------------------------------------- the scribe


def scribe():
    """A long ink-blue robe, a fan of scroll cases on the back, a great white quill, an open book."""
    f = trader('scribe', 0.8, 0.33, skin='#e0b48e', broad=0.98, hunch=0.015, armR=(-0.6, 0.42), foreR=(-1.95, 0.12), armL=(-0.45, 0.3), foreL=(-1.45, -0.18), greeting=greet('R', 0.26, 0.4), motion=dict(heavy=0.1))
    J, k = f.J, f.k
    f.hands('fist', 'open', 1.0)
    face(f, '#2a4a72', age=0.7, jaw=0.9, nose=1.5, chin=0.9, cheek=1.0, brows='#e2ddd2')
    P, r = f.P, f.r
    f.beard('#e2ddd2', 1.25, width=0.75)
    f.hair('#e2ddd2', 'short', 1.1)
    blue = paint('#2f4a78', 'cloth', edge=0.6, wash=0.9)
    # a soft four-cornered cap
    f.fig.add(lathe([(0, 0.92), (0.65, 0.84), (1.18, 0.58), (1.24, 0.36), (1.04, 0.0), (0.98, 0.0), (0, 0.2)], c=(0, 0, 0), seg=4 * 8, sq=1.0), blue, 'head', detail=1.2)
    cap = f.fig.parts[-1]['obj']
    kit.deform(cap, lambda p: (p[0] * (1 + 0.24 * abs(math.sin(2 * math.atan2(p[0], p[2]))) * kit.smoothstep(0.05, 0.3, p[1])), p[1], p[2] * (1 + 0.24 * abs(math.sin(2 * math.atan2(p[0], p[2]))) * kit.smoothstep(0.05, 0.3, p[1]))))
    kit.transform(cap, at=P(0, 0.5, -0.08), scale=r, rot=(-0.14, 0, 0))
    f.fig.add(ball(P(0, 1.62, -0.2), r * 0.13, sub=2), paint(BRASS, 'metal'), 'head', detail=0.4)
    # spectacles
    wire = paint(BRASS, 'metal', rough=0.3)
    f.fig.add(kit.join([ring(P(q * 0.34, 0.03, 1.0), r * 0.2, r * 0.04, rot=(HALF, 0, 0), seg=18, rseg=6) for q in (-1, 1)] + [tube([P(-0.14, 0.06, 1.03), P(0, 0.1, 1.09), P(0.14, 0.06, 1.03)], r * 0.035, seg=6)] + [tube([P(q * 0.54, 0.05, 0.98), P(q * 0.85, 0.06, 0.4), P(q * 0.92, 0.05, 0.0)], r * 0.03, seg=5) for q in (-1, 1)], 'specs'), wire, 'head', detail=3.2)
    f.robe(blue, trim='#c98f3c', flare=0.95, folds=9, cuff=0.058, hang=0.075, belt='#5a3820', tabard='#d9cba8', tab_trim=BRASS)
    f.mantle('#22365a', r=0.12, drop=0.075, points=1, jag=0.0, trim=BRASS)
    # scroll cases fanned on the back
    z = J['chest'][2] - f.sw * 1.12
    base = (0, J['waist'][1] + 0.01 * k, z)
    for i, (lean, L, col) in enumerate(((-0.62, 0.36, '#7a3020'), (-0.22, 0.43, '#8a6238'), (0.2, 0.4, '#3f5a3a'), (0.6, 0.35, '#8a6238'))):
        d = norm((math.sin(lean), math.cos(lean), -0.06))
        o0 = add(base, (math.sin(lean) * 0.05 * k, 0, -0.01 * k * (i % 2) * 2))
        o1 = add(o0, mul(d, L * k))
        f.fig.add(limb(o0, o1, 0.029 * k, 0.029 * k, seg=16, rings=3), f.leather(col), 'torso', detail=1.0)
        f.fig.add(kit.join([band(o0, o1, t - 0.03, t + 0.03, 0.0325 * k, 0.0325 * k) for t in (0.12, 0.9)], 'bands'), wire, 'torso', detail=0.6)
        if i % 2:  # an open case, its scroll standing out
            f.fig.add(limb(o1, add(o1, mul(d, 0.055 * k)), 0.019 * k, 0.019 * k, seg=12, rings=3), paint('#efe2c0', 'cloth'), 'torso', detail=0.7)
        else:
            f.fig.add(ball(add(o1, mul(d, 0.025 * k)), 0.014 * k, sub=2), wire, 'torso', detail=0.4)
    f.fig.add(limb(add(base, (-0.095 * k, 0.09 * k, -0.012 * k)), add(base, (0.095 * k, 0.09 * k, -0.012 * k)), 0.04 * k, 0.04 * k, sq=0.95, seg=14), f.leather('#4a2e1c'), 'torso', detail=0.7)
    # the quill
    h = J['handR']
    d = norm((-0.28, 1, -0.32))
    side = norm((0.6, 0.1, 0.8))
    tip = lambda t: add(add(h, mul(d, (-0.07 + 0.36 * t) * k)), (-0.03 * k * t * t, 0, -0.05 * k * t * t))
    vane = lambda u, v: add(tip(0.26 + 0.74 * v), mul(side, (u - 0.5) * 0.085 * k * math.sin(min(1.0, 0.16 + v * 0.95) * 2.8) ** 0.7 * (1 + 0.1 * math.sin(v * 34))))
    f.fig.add(sheet(vane, 8, 26, 0.006 * k, 'vane'), paint('#f2ead8', 'fur', grain=0.5, edge=0.5), 'itemR', detail=1.5)
    f.fig.add(tube([tip(i / 6) for i in range(7)], [0.003 * k, 0.006 * k, 0.0062 * k, 0.0058 * k, 0.005 * k, 0.004 * k, 0.002 * k], seg=7), paint('#c9a86a', 'bone'), 'itemR', detail=0.7)
    # the book, open on his left hand
    c = add(J['handL'], (-0.012 * k, 0.03 * k, 0.025 * k))
    tilt = (0.42, 0, 0)
    page = lambda u, v: ((u - 0.5) * 0.17 * k, 0.012 * k * abs(math.sin((u - 0.5) * 2 * math.pi)) ** 0.7, (v - 0.5) * 0.112 * k)
    parts = [(sheet(page, 24, 4, 0.012 * k, 'pages'), paint('#efe2c0', 'cloth', wash=0.6), 1.2), (box((0, -0.011 * k, 0), (0.186 * k, 0.01 * k, 0.126 * k), bevel=0.004 * k), f.leather('#7a3020'), 0.9)]
    ink = [tube([(q * (0.018 + 0.0) * k, 0.0205 * k, (-0.035 + 0.014 * j) * k), (q * 0.042 * k, 0.0215 * k, (-0.035 + 0.014 * j) * k), (q * (0.066 - 0.012 * (j % 3 == 2)) * k, 0.0195 * k, (-0.035 + 0.014 * j) * k)], 0.0021 * k, seg=5) for q in (-1, 1) for j in range(6)]
    parts.append((kit.join(ink, 'ink'), paint('#33291f', 'paint'), 0))
    for o, m, w in parts:
        kit.transform(o, rot=tilt, at=c)
        f.fig.add(o, m, 'itemL', detail=w)
    # an ink bottle and a small lantern at the belt
    lantern(f, (0.118 * k, J['hip'][1] + 0.035 * k, 0.06 * k), 'hips', 0.95)
    f.done()


# ---------------------------------------------------------------- the peddler


def peddler():
    """Bent under a pack taller than himself: rolled cloth on top, pans and a lantern swinging from it, a road staff."""
    f = trader('peddler', 0.74, 0.4, skin='#b67c58', broad=1.06, hunch=0.13, shoulderY=0.545, neckY=0.575, headY=0.625, stance=0.022, crouch=0.02, armR=(-0.75, 0.42), foreR=(-1.2, 0.18), armL=(-0.15, 0.36), foreL=(-2.2, -0.5), greeting=greet('R', 0.12, 0.85), tall=1.0, motion=dict(heavy=0.5, attack='thrust', lean=0.03))
    J, k = f.J, f.k
    f.body(arm=0.95, leg=0.95, belly=0.95, legs=False, hands=('fist', 'fist'))
    face(f, '#3a2a1a', age=0.6, jaw=1.05, nose=1.55, nose_w=1.35, cheek=1.15, chin=1.0, brows='#8a7a66')
    P, r = f.P, f.r
    f.beard('#9a8468', 0.6, width=0.95)
    f.hair('#9a8468', 'short', 1.0)
    gear.hat(f, '#6a5236', brim=1.9, crown=0.72, sag=0.12, curl=0.25, wave=0.07, seed=4, y=0.5)
    f.trousers('#5a4a3a')
    f.boots('#4a3020', high=0.75, fold='#7a5636')
    coat = paint('#a8622c', 'cloth', edge=0.6, dirt=0.3)
    f.vest(coat, 'cloth', long=0.42, w=1.06)
    f.sleeves(coat, to=0.75, r=1.08)
    f.loincloth(coat, 'cloth', long=0.2, tatter=0.25, w=1.12, belt=None, y=0.01)
    f.belt('#3a2416', BRASS)
    # a scarf, wound twice
    n = J['neck']
    wool = paint('#2f7a78', 'cloth', edge=0.6)
    f.fig.add(kit.join([ring(add(n, (0, 0.004 * k, 0.006)), f.sw * 0.5, 0.017 * k, rot=(0.25, 0, 0.08), sq=0.95, seg=30), ring(add(n, (0, 0.024 * k, 0.01)), f.sw * 0.46, 0.016 * k, rot=(0.2, 0, -0.1), sq=0.95, seg=30)], 'scarf'), wool, 'torso', detail=1.0)
    f.fig.add(sheet(lambda u, v: add(n, ((0.036 + (u - 0.5) * 0.045 + 0.012 * v) * k, (0.0 - 0.15 * v) * k, (0.068 + 0.028 * math.sin(v * 2.2)) * k)), 6, 12, 0.01 * k, 'tail'), wool, 'torso', detail=0.7)

    # ---- the pack: a tall canvas sack on a wooden frame, everything tied to it
    zc = J['chest'][2] - f.sw * 0.86 - 0.112 * k
    y0, y1 = J['hip'][1] + 0.0 * k, J['head'][1] + 0.17 * k
    canvas = paint('#94794e', 'cloth', edge=0.55, dirt=0.25, vary=0.1)
    sack = lathe([(0, 0.0), (0.09, 0.0), (0.125, 0.03), (0.138, 0.14), (0.142, 0.27), (0.13, 0.37), (0.09, 0.42), (0, 0.43)], c=(0, 0, 0), seg=40, sq=0.76)
    kit.subdiv(sack, 1)
    kit.noise_displace(sack, 0.012, 0.09, seed=9)
    H = (y1 - y0) / 0.43
    kit.transform(sack, scale=(k * 1.08, H, k), at=(0, y0, zc))
    f.fig.add(sack, canvas, 'torso', detail=1.8)
    rope, wood = f.leather('#4a2e1c'), paint('#7a5a38', 'wood', edge=0.6)
    X = 0.15 * k
    zf = zc + 0.085 * k
    # frame poles
    f.fig.add(kit.join([limb((q * X, y0 - 0.03 * k, zf), (q * X * 0.96, y1 + 0.07 * k, zf - 0.02 * k), 0.0105 * k, 0.0105 * k, seg=10, rings=3) for q in (-1, 1)] + [limb((-X * 1.12, y, zf - 0.004), (X * 1.12, y, zf - 0.004), 0.0095 * k, 0.0095 * k, seg=10, rings=3) for y in (y0 + 0.01 * k, y1 - 0.0 * k)], 'frame'), wood, 'torso', detail=1.2)
    for y in (0.3, 0.68):
        yy = y0 + (y1 - y0) * y
        f.fig.add(ring((0, yy, zc), 0.151 * k, 0.0085 * k, sq=0.77, seg=36, flat=1.4), rope, 'torso', detail=0.7)
    f.fig.add(box((0, y0 + (y1 - y0) * 0.44, zc - 0.115 * k), (0.12 * k, 0.12 * k, 0.05 * k), bevel=0.014 * k), f.leather('#7a4a2a'), 'torso', detail=0.8)
    f.fig.add(box((0, y0 + (y1 - y0) * 0.5, zc - 0.128 * k), (0.13 * k, 0.07 * k, 0.045 * k), bevel=0.01 * k), f.leather('#5a3620'), 'torso', detail=0.6)
    # shoulder straps, one held in his left hand
    for q in (-1, 1):
        f.fig.add(tube([(q * f.sw * 0.62, y1 - 0.16 * k, zf), (q * f.sw * 0.6, J['shoulderL'][1] + 0.04 * k, J['chest'][2] + 0.03 * k), J['handL'] if q > 0 else (q * f.sw * 0.66, J['shoulderL'][1] - 0.03 * k, J['chest'][2] + f.sw * 0.92), (q * f.sw * 0.8, J['waist'][1] + 0.04 * k, J['chest'][2] * 0.6 + f.sw * 0.62), (q * f.sw * 0.95, J['waist'][1], zf)], 0.0125 * k, seg=8, sq=0.5), rope, 'torso', detail=0.9)
    # rolls of cloth and a rug across the top
    for col, y, z, rr, L in (('#a83a2c', 0.045, 0.012, 0.047, 0.38), ('#3a6a8a', 0.04, -0.082, 0.04, 0.33), ('#d0a24a', 0.115, -0.034, 0.037, 0.3)):
        c = (0, y1 + y * k, zc + z * k)
        a, b = add(c, (-L / 2 * k, 0, 0)), add(c, (L / 2 * k, 0, 0))
        m = paint(col, 'cloth', edge=0.6)
        f.fig.add(kit.join([band(a, b, 0, 1, rr * k, rr * k, seg=20)] + [tube([add(e, (q * 0.002, math.sin(t) * rr * k * (1 - t / 15), math.cos(t) * rr * k * (1 - t / 15))) for t in [i * 0.6 for i in range(22)]], 0.0045 * k, seg=5, samples=1) for e, q in ((a, -1), (b, 1))], 'roll'), m, 'torso', detail=1.0)
        f.fig.add(kit.join([band(a, b, t - 0.02, t + 0.02, rr * 1.08 * k, rr * 1.08 * k, seg=20) for t in (0.22, 0.78)], 'ties'), rope, 'torso', detail=0.5)
    # pans and a kettle on the left, tin cups below
    copper, iron = paint('#b8683a', 'metal', rough=0.34), paint('#55565c', 'metal', rough=0.5)
    def pan(at, rr, m, long, turn):
        o = kit.join([lathe([(0, -0.012), (0.8 * rr, -0.012), (rr, 0.014), (0.93 * rr, 0.014), (0.75 * rr, -0.005), (0, -0.005)], seg=26, rot=(HALF, 0, 0)), box((0, rr + long / 2, 0.004), (0.016, long, 0.007), bevel=0.002)], 'pan')
        kit.transform(o, rot=(0, turn, 0), scale=k, at=at)
        f.fig.add(o, m, 'torso', detail=1.0)
    ym = y0 + (y1 - y0) * 0.68
    pan((X * 1.22, ym - 0.1 * k, zc + 0.02 * k), 0.062, copper, 0.06, HALF)
    pan((X * 1.2, ym - 0.2 * k, zc - 0.045 * k), 0.046, iron, 0.055, HALF * 0.8)
    pan((-X * 1.22, ym - 0.16 * k, zc - 0.03 * k), 0.055, iron, 0.07, -HALF)
    # the lantern on a rod that leans out over his shoulder
    rod = [(-X, y1 - 0.05 * k, zf), (-X * 1.02, y1 + 0.09 * k, zf + 0.03 * k), (-X * 1.05, y1 + 0.125 * k, zf + 0.12 * k), (-X * 1.05, y1 + 0.1 * k, zf + 0.19 * k)]
    f.fig.add(tube(rod, [0.0085 * k, 0.008 * k, 0.007 * k, 0.005 * k], seg=8), wood, 'torso', detail=0.9)
    lantern(f, add(rod[-1], (0, -0.012 * k, 0)), 'torso', 1.35)
    # the staff, planted beside him
    L = 0.8 * k
    f.staff(hafted.shaft(-f.grip_at(L) * L, L * (1 - f.grip_at(L)), 0.0125 * k, '#8a6a42', wrap='#4a2e1c', collars=(0.16 * k,)), tilt=(0.0, 0, 0))
    f.done()


TRADERS = dict(smith=smith, apothecary=apothecary, jeweller=jeweller, scribe=scribe, peddler=peddler)
