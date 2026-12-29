"""The people of the White Marches (src/content/world/regions/rime): fur over thick dyed wool, bone for buttons, tools and
instruments, and faces the cold has reddened. A band of frosted silver on the base.
"""

import functools
import math

from families import gear, hafted
from families.furnish import bone
from families.shapes import band, chain
from families.folk import mul3
from families.quadruped import tufts
from figures.traders import apron, face, greet, on_robe
from figures.villagers import villager
from figures.wares import TAU, backpack_straps, coat, fringe, fur_paint, pendants, round_waist, ruff, scarf, soft_face, tail_braid, wool
from lib import kit
from lib.anatomy import skirt_weights
from lib.kit import add, ball, box, lathe, lerp, limb, mul, norm, ring, sheet, tube
from lib.mats import paint

HALF = math.pi / 2
FROST = '#b4cad8'
MADDER = '#8e3428'
FJORD = '#38546c'
IVORY = '#e2d8bf'
marcher = functools.partial(villager, band=FROST)


def fur_cap(f, color, ears=None, tail=None):
    """A cap of one fox's skin: its mask lies on the brow with the ears still up, its brush hangs down the back."""
    P, r, rnd = f.P, f.r, f.rnd
    m = fur_paint(color)
    white, dark = fur_paint('#efe6d2'), fur_paint(ears or '#3a2418')
    dome = kit.fuse([ball(P(0, 0.46, -0.12), r * 1.12, sq=(1, 0.86, 1.03), sub=4), ball(P(0, 0.72, 0.62), r * 0.5, sq=(1.15, 0.72, 1.1), sub=3), tube([P(0, 0.72, 0.8), P(0, 0.6, 1.3), P(0, 0.5, 1.62)], [r * 0.36, r * 0.24, r * 0.12], seg=10)] + [ball(P(q * 0.92, -0.12, 0.05), r * 0.42, sq=(0.5, 1.35, 0.95), sub=3) for q in (-1, 1)], voxel=r * 0.06, relax=2)
    f.fig.add(dome, m, 'head', detail=1.6)
    f.fig.add(kit.join([ball(P(0, 0.52, 1.66), r * 0.1, sub=2)] + [ball(P(q * 0.26, 0.86, 1.06), r * 0.07, sub=2) for q in (-1, 1)], 'nose'), paint('#120c0a', 'gem'), 'head', detail=0.6)
    f.fig.add(kit.join([tube([P(q * 0.08, 0.42, 1.5), P(q * 0.34, 0.46, 1.1), P(q * 0.62, 0.42, 0.8)], [r * 0.05, r * 0.14, r * 0.04], seg=8) for q in (-1, 1)], 'cheeks'), white, 'head', detail=0.6)
    for mat, w, dz in ((m, 1.0, 0.0), (dark, 0.62, 0.05)):
        f.fig.add(kit.join([sheet(lambda u, v, q=q: P(q * (0.56 + (u - 0.5) * 0.62 * w * (1 - v * w) ** 0.8 + 0.14 * v), 1.05 + 0.78 * v * (0.86 if w < 1 else 1), 0.3 + dz - 0.2 * (1 - (2 * u - 1) ** 2) * (1 - v) - 0.1 * v), 8, 8, r * 0.09) for q in (-1, 1)], 'ears'), mat, 'head', detail=0.8)
    spots = []
    for i in range(26):
        a = 1.0 + (TAU - 2.0) * i / 25
        for y, h in ((-0.1, 0.42), (0.28, 0.4)):
            p = (math.sin(a) * 1.08, y, math.cos(a) * 1.1 - 0.12)
            spots.append((P(*p), P(p[0] * 1.14, y - h, p[2] * 1.14)))
    f.fig.add(tufts(rnd, spots, r * 0.17), m, 'head', detail=1.0)
    if tail:
        t = [P(0.1, 0.1, -1.2), P(0.3, -0.7, -1.6), P(0.5, -1.7, -1.65), P(0.65, -2.7, -1.5), P(0.68, -3.5, -1.4)]
        f.fig.add(tube(t[:4], [r * 0.2, r * 0.45, r * 0.55, r * 0.4], seg=10), m, 'torso', detail=0.8)
        f.fig.add(tube(t[3:], [r * 0.4, r * 0.03], seg=10), fur_paint(tail), 'torso', detail=0.5)


def trapper():
    """Lean, grey-stubbled, a fox's head and tail for a cap; snowshoes crossed on his back, iron jaws at his belt."""
    f = marcher('trapper', 0.82, 0.34, skin='#c98a68', broad=0.98, portrait=(0.81, 0.7, -18), armR=(-0.7, 0.42), foreR=(-1.2, 0.18), armL=(-0.15, 0.36), foreL=(-0.95, -0.2), greeting=greet('L', 0.2, 0.3), motion=dict(attack='thrust'))
    J, k = f.J, f.k
    f.body(arm=0.95, leg=0.95, belly=0.8, legs=False, hands=('fist', 'fist'))
    face(f, '#5a8296', age=0.75, jaw=0.95, chin=1.1, nose=1.35, nose_w=0.95, cheek=1.1, brows='#8a5a34')
    f.beard('#9a7450', 0.45, width=0.9)
    f.hair('#9a7450', 'short', 0.9)
    fur_cap(f, '#c0692e', tail='#efe6d2')
    f.trousers('#4a4038')
    f.boots('#5a4230', high=0.9, fold='#d8ccb4')
    m = wool(FJORD)
    coat(f, m, skirt=0.2, sleeve=0.82)
    hem = f.vest('#8a7a66', 'fur', long=0.3, w=1.12, collar=False)
    J_ = lerp(J['waist'], J['shoulderL'], -0.28)[1]
    fringe(f, lambda u, v: hem((u - 0.5) * TAU, J_ + (1 - v) * 0.4 * k, 1.0), '#8a7a66', n=26, long=0.055, bone='hips')
    f.belt('#3a2416', None)
    scarf(f, MADDER, tail=0.0)
    # snowshoes, crossed
    z = J['chest'][2] - f.sw * 1.12
    wood, gut = paint('#a07848', 'wood', edge=0.7), paint(IVORY, 'cloth', edge=0.5)
    for q in (-1, 1):
        c = (q * 0.055 * k, J['shoulderL'][1] - 0.02 * k, z - (0.012 + 0.014 * (q > 0)) * k)
        lean = -q * 0.42
        A, B = 0.092 * k, 0.2 * k
        at = lambda x, y: add(c, (x * math.cos(lean) + y * math.sin(-lean), -x * math.sin(-lean) + y * math.cos(lean), 0))
        loop = [at(A * math.sin(a) * (1 - 0.18 * math.cos(a)) * (1 if abs(a - math.pi) > 0.25 else 0.35), B * math.cos(a) * (1.0 if math.cos(a) > -0.92 else 1.16)) for a in [i / 28 * TAU for i in range(29)]]
        f.fig.add(tube(loop, 0.0092 * k, seg=8, samples=2), wood, 'torso', detail=1.3)
        w = lambda y: A * math.sqrt(max(0.0, 1 - (y / B) ** 2)) * (1 - 0.18 * y / B)
        lines = [limb(at(-w(y * B), y * B), at(w(y * B), y * B), 0.0034 * k, 0.0034 * k, seg=5, rings=2) for y in (-0.7, -0.48, -0.26, -0.04, 0.18, 0.4, 0.62, 0.82)]
        lines += [limb(at(x * A, -B * 0.8), at(x * A * 0.9, B * 0.82), 0.0034 * k, 0.0034 * k, seg=5, rings=2) for x in (-0.45, 0, 0.45)]
        f.fig.add(kit.join(lines, 'gut'), gut, 'torso', detail=1.3)
    backpack_straps(f, '#3a2416')
    # an iron trap at his left hip, two white skins at his right
    iron = paint('#6c6a68', 'metal', rough=0.5, edge=0.9)
    p = add(round_waist(f, 1.15, -0.1, 1.25), (0.012 * k, 0, 0))
    R = 0.052 * k
    jaw = [ring(p, R, 0.0062 * k, rot=(HALF, 0.5, 0), seg=26, rseg=6)]
    jaw += [kit.aim(tube([(0, 0, 0), (0, 0.02 * k, 0)], [0.006 * k, 0.0005], seg=5, samples=1), norm((-math.cos(a) * math.cos(0.5), -math.sin(a), math.cos(a) * math.sin(0.5))), add(p, (math.cos(a) * R * math.cos(0.5), math.sin(a) * R, -math.cos(a) * R * math.sin(0.5)))) for a in [i / 12 * TAU for i in range(12)]]
    f.fig.add(kit.join(jaw, 'trap'), iron, 'hips', detail=1.3)
    f.fig.add(chain([round_waist(f, 1.15, -0.01, 1.08), add(p, (0, R, 0))], 0.018 * k, 0.012 * k, 0.003 * k), iron, 'hips', detail=0.5)
    for i, col in enumerate(('#e8e2d4', '#c9bfae')):
        a = round_waist(f, -1.0 - 0.35 * i, -0.01, 1.14)
        f.fig.add(tube([a, add(a, (-0.012 * k, -0.07 * k, 0.008 * k)), add(a, (-0.02 * k, -0.15 * k, 0.01 * k)), add(a, (-0.02 * k, -0.2 * k, 0.012 * k))], [0.008 * k, 0.026 * k, 0.02 * k, 0.003 * k], seg=10, sq=0.55), fur_paint(col), 'hips', detail=0.8)
    # a long stave, shod with bone
    L = 0.96 * k
    top = L * (1 - f.grip_at(L))
    f.staff(hafted.shaft(-f.grip_at(L) * L, top, 0.0115 * k, '#7a5a3a', wrap='#3a2416', collars=()), tilt=(0.0, 0, 0))
    e = add(J['handR'], (0, top, 0))
    f.fig.add(tube([add(e, (0, -0.02 * k, 0)), add(e, (0, 0.05 * k, 0)), add(e, (0, 0.13 * k, 0.004 * k))], [0.014 * k, 0.019 * k, 0.001 * k], seg=8, sq=0.5), paint(IVORY, 'bone', edge=0.7), 'itemR', detail=1.0)
    f.done()


def hearthkeeper():
    """The last great fire is hers: stout, red-cheeked, a crown of greying braids, an ember in her tongs and the pot she
    carries it in from house to house."""
    f = marcher('hearthkeeper', 0.77, 0.36, skin='#dba088', broad=1.18, portrait=(0.82, 0.74, -16), armR=(-0.6, 0.45), foreR=(-1.6, 0.1), armL=(-0.25, 0.42), foreL=(-0.7, 0.02), greeting=greet('R', 0.18, 0.3), motion=dict(heavy=0.35))
    J, k = f.J, f.k
    f.hands('fist', 'fist', 1.05)
    soft_face(f, '#4a6a7a', r=0.07, age=0.45, jaw=0.95, chin=0.95, nose=0.95, nose_w=1.05, cheek=0.95, jowl=0.9, lid=0.03, brows='#a88a62', lips='#b0564a')
    P, r = f.P, f.r
    f.hair('#b79a70', 'short', 0.55)
    crown = [(math.sin(a) * 0.98, 0.56 + 0.28 * math.cos(a), math.cos(a) * 0.86 - 0.12) for a in [i / 20 * TAU for i in range(21)]]
    tail_braid(f, '#c4a678', crown, 0.15, 0.15, 34, bone='head')
    red = wool(MADDER)
    f.robe(red, sleeves=False, flare=1.1, folds=8, width=1.1, hem=0.02 * k, trim=IVORY, trim_kind='cloth')
    f.sleeves(red, to=0.6, r=1.14, puff=0.25)
    apron(f, '#8a98a0', 0.12 * k, 'cloth', wide=0.8, bib=0.42, straps='#5a6a74', pocket=False, over=lambda a, y: on_robe(f, f.robe_fn, a, y))
    f.mantle('#c9bda8', r=0.125, drop=0.08, points=15, jag=0.01, gap=0.5, fur='#d8ccb6')
    bones = [round_waist(f, a, -0.02, 1.2) for a in (-1.1, -0.85, 0.9, 1.15)]
    pendants(f, bones, lambda p: bone(p, add(p, (0, -0.05 * k, 0)), 0.0075 * k), paint(IVORY, 'bone', edge=0.7), long=0.02)
    # the tongs, and the ember they hold
    h = J['handR']
    iron = paint('#4b4a4e', 'metal', rough=0.5, edge=0.9)
    d = norm((-0.1, 0.8, 0.55))
    tip = add(h, mul(d, 0.21 * k))
    f.fig.add(kit.join([tube([add(h, (q * 0.012 * k, -0.07 * k, -0.045 * k)), add(h, (q * 0.014 * k, 0, 0)), add(lerp(h, tip, 0.5), (q * 0.006 * k, 0, 0)), add(lerp(h, tip, 0.8), (q * 0.03 * k, 0, 0)), add(tip, (q * 0.014 * k, 0, 0))], 0.0066 * k, seg=7) for q in (-1, 1)] + [ball(lerp(h, tip, 0.52), 0.011 * k, sub=2)], 'tongs'), iron, 'itemR', detail=1.2)
    f.fig.add(kit.shade_flat(ball(add(tip, (0, 0.004 * k, 0)), 0.026 * k, sq=(0.9, 1.1, 0.9), sub=1)), paint('#ff7a22', 'glow', emit=1.6), 'itemR', detail=0.8)
    # the fire pot
    b = add(J['handL'], (0, -0.19 * k, 0.012 * k))
    f.fig.add(lathe([(0, 0), (0.035 * k, 0.0), (0.064 * k, 0.03 * k), (0.07 * k, 0.062 * k), (0.058 * k, 0.09 * k), (0.064 * k, 0.1 * k), (0.054 * k, 0.1 * k), (0.05 * k, 0.082 * k), (0, 0.078 * k)], c=b, seg=26), iron, 'itemL', detail=1.2)
    f.fig.add(kit.join([kit.shade_flat(ball(add(b, (math.cos(a) * R * k, (0.09 + 0.012 * (i % 2)) * k, math.sin(a) * R * k)), 0.02 * k, sub=1)) for i, (a, R) in enumerate(((0, 0), (0.6, 0.032), (1.9, 0.031), (3.1, 0.033), (4.3, 0.03), (5.4, 0.032)))], 'embers'), paint('#ff7a22', 'glow', emit=1.5), 'itemL', detail=0.9)
    f.fig.add(kit.join([tube([add(b, (-0.062 * k, 0.092 * k, 0)), add(b, (-0.05 * k, 0.15 * k, 0)), J['handL'], add(b, (0.05 * k, 0.15 * k, 0)), add(b, (0.062 * k, 0.092 * k, 0))], 0.0055 * k, seg=7)] + [limb(add(b, (math.cos(a) * 0.045 * k, 0.012 * k, math.sin(a) * 0.045 * k)), add(b, (math.cos(a) * 0.055 * k, -0.018 * k, math.sin(a) * 0.055 * k)), 0.007 * k, 0.005 * k, seg=6) for a in (0.5, 2.6, 4.7)], 'bail'), iron, 'itemL', detail=0.8)
    f.done()


def runecarver():
    """Broad and slow, a red-grey beard in two plaits, stone dust to the elbows: hammer, chisel, and on his back the slab
    he has not finished, its first signs already awake."""
    f = marcher('runecarver', 0.78, 0.38, skin='#c98c70', broad=1.3, legs=0.94, portrait=(0.72, 0.62, -18), tall=0.98, stance=0.025, armR=(-0.5, 0.48), foreR=(-1.9, 0.12), armL=(-0.55, 0.42), foreL=(-1.55, -0.3), greeting=greet('L', 0.12, 0.3), motion=dict(heavy=0.6, attack='hammer'))
    J, k = f.J, f.k
    f.body(arm=1.25, leg=1.1, belly=1.08, muscle=0.8, neck=1.2, legs=False, hands=('fist', 'fist'), hand=1.12)
    face(f, '#5a7a8a', r=0.073, age=0.65, jaw=1.08, chin=1.0, nose=1.4, nose_w=1.35, brow=1.25, cheek=1.05, brows='#a05a34')
    P, r = f.P, f.r
    f.beard('#a86440', 0.7, braids=2, width=1.05)
    f.hair('#a86440', 'short', 0.9)
    f.fig.add(ring(P(0, 0.44, -0.06), r * 1.05, r * 0.12, rot=(-0.12, 0, 0), sq=1.04, seg=36, flat=1.8), f.leather('#4a3020'), 'head', detail=0.8)
    f.trousers('#4a4640')
    f.boots('#4a3628', high=0.85, fold='#c9bda8')
    grey = wool('#6e7f8a')
    at = f.vest(grey, long=0.35, w=1.1, collar=False)
    f.sleeves(grey, to=0.12, r=1.24, puff=0.1)
    f.loincloth(grey, long=0.17, tatter=0.0, w=1.14, belt=None, y=0.01)
    apron(f, '#6a4a32', J['kneeL'][1] + 0.0, wide=0.9, bib=0.5, out=1.2)
    f.bracers('#c9bda8', 'fur', t=(0.62, 0.95))
    backpack_straps(f, '#3a2416', 0.015)
    # the slab: rough at its edges, dressed on its face, which looks back the way he came
    zc = J['chest'][2] - f.sw * 1.0 - 0.055 * k
    y0, y1 = J['waist'][1] - 0.03 * k, J['head'][1] + 0.13 * k
    H, W = y1 - y0, 0.3 * k
    slab = box((0, 0, 0), (W, H, 0.07 * k), bevel=0.012 * k, bseg=3)
    kit.subdiv(slab, 3)
    kit.deform(slab, lambda p: (p[0] * (1 - 0.22 * kit.smoothstep(0.1 * H, 0.5 * H, p[1])) + 0.012 * k * math.sin(p[1] * 40 / k), p[1] + 0.03 * k * kit.smoothstep(0.2 * H, 0.5 * H, p[1]) * math.cos(p[0] * 9 / k), p[2]))
    kit.noise_displace(slab, 0.008 * k, 0.05 * k, seed=5)
    kit.transform(slab, at=(0, (y0 + y1) / 2, zc))
    f.fig.add(slab, paint('#7c8890', 'stone', edge=0.75, wash=1.0), 'torso', detail=2.0)
    marks = (((0, -1), (0, 1)), ((0, 0.9), (0.6, 0.35)), ((0, 0.2), (0.6, -0.35))), (((-0.5, -1), (0, 1)), ((0, 1), (0.5, -1))), (((0, -1), (0, 1)), ((-0.55, 0.45), (0.55, 0.9)), ((-0.55, -0.1), (0.55, 0.35))), (((-0.5, 0.9), (0.5, -0.9)), ((0.5, 0.9), (-0.5, -0.9))), (((-0.4, -1), (-0.4, 1)), ((0.4, -1), (0.4, 1)), ((-0.4, 0.3), (0.4, -0.3)))
    lit, cut_ = [], []
    for i in range(10):
        x, y = (-0.055 + 0.11 * (i % 2)) * k, y1 - (0.05 + 0.075 * (i // 2)) * k
        for a, b in marks[(i * 2 + i // 2) % 5]:
            q = [(x * (0.8 if i < 2 else 1) + p[0] * 0.026 * k, y + p[1] * 0.026 * k, zc - 0.0365 * k) for p in (a, b)]
            (lit if i < 5 else cut_).append(limb(q[0], q[1], 0.0052 * k, 0.0052 * k, seg=6, rings=2))
    f.fig.add(kit.join(lit, 'awake'), paint('#7ad8ff', 'glow', emit=1.8), 'torso', detail=0.9)
    f.fig.add(kit.join(cut_, 'asleep'), paint('#2c343a', 'stone'), 'torso', detail=0)
    f.fig.add(kit.join([tube([(-W * 0.56, y, zc), (0, y, zc - 0.046 * k), (W * 0.56, y, zc), (f.sw * 0.6, y + 0.01 * k, J['chest'][2] - f.sw * 0.7)], 0.0095 * k, seg=7) for y in (J['waist'][1] + 0.04 * k,)], 'rope'), paint('#b79a6a', 'cloth', grain=1.4, scale=0.5), 'torso', detail=0.6)
    # hammer and chisel
    steel = paint('#8a9096', 'metal', rough=0.38, edge=0.9)
    f.hold('R', [(limb((0, -0.09, 0), (0, 0.16, 0), 0.013, 0.012, seg=12), paint('#8a6238', 'wood', edge=0.7), 1.0), (box((0, 0.175, 0), (0.06, 0.06, 0.13), bevel=0.012, bseg=3), steel, 1.4), (band((0, 0.14, 0), (0, 0.205, 0), 0, 1, 0.02, 0.02), steel, 0.4)], (0.2, 0, 0))
    h = J['handL']
    d = norm((0.05, -0.45, 0.9))
    f.fig.add(kit.join([limb(add(h, mul(d, -0.06 * k)), add(h, mul(d, 0.08 * k)), 0.0105 * k, 0.0095 * k, seg=10), ball(add(h, mul(d, -0.065 * k)), 0.0165 * k, sq=(1, 0.8, 1), sub=2), limb(add(h, mul(d, 0.08 * k)), add(h, mul(d, 0.13 * k)), 0.011 * k, 0.012 * k, sq=0.3, seg=10, hint=(0, 1, 0))], 'chisel'), steel, 'itemL', detail=1.0)
    f.done()


def skald():
    """Young, fair, and warmer dressed than he can afford: a red cloak with a white collar, a harp made of one great rib."""
    f = marcher('skald', 0.84, 0.33, skin='#e0ad92', broad=0.9, cape=(0.79, -0.08), portrait=(0.82, 0.7, -22), armR=(-0.65, 0.36), foreR=(-1.7, -0.45), armL=(-0.65, 0.42), foreL=(-1.75, 0.05), greeting=greet('R', 0.34, 0.0), motion=dict(cadence=1.7))
    J, k = f.J, f.k
    f.body(arm=0.9, leg=0.92, belly=0.78, muscle=0.5, legs=False, hands=('open', 'fist'))
    face(f, '#4a86a8', eye=1.15, lid=0.04, age=0.05, jaw=0.88, chin=0.95, nose=0.95, nose_w=0.85, brow=0.7, cheek=0.75, jowl=0.75, mouth=0.6, brows='#b08a4a')
    P, r = f.P, f.r
    f.hair('#dcb868', 'long', 1.05)
    f._hair(kit.join([tube([P(q * 0.1, 0.98, 0.55), P(q * 0.55, 0.62, 0.86), P(q * 0.92, 0.0, 0.55), P(q * 0.95, -0.8, 0.45)], [r * 0.12, r * 0.19, r * 0.18, r * 0.02], seg=8) for q in (-1, 1)], 'parting'), '#dcb868', detail=0.8)
    f.circlet(paint(IVORY, 'bone', edge=0.7), y=0.52)
    f.trousers('#5a5248')
    f.boots('#5a4230', high=0.8, fold='#e8e0d0')
    blue = wool(FJORD)
    at = coat(f, blue, skirt=0.21, sleeve=0.8, folds=6)
    # two woven bands at the hem and one down the chest
    f.fig.add(kit.join([sheet(lambda u, v: at((u - 0.5) * 0.24, lerp(J['waist'], J['shoulderL'], 0.02 + 0.95 * v)[1], 1.035), 4, 12, 0.006 * k)], 'band'), paint(IVORY, 'cloth', edge=0.6), 'torso', detail=0.7)
    f.fig.add(kit.join([box(at(0, lerp(J['waist'], J['shoulderL'], t)[1], 1.05), (0.016 * k, 0.016 * k, 0.005 * k), (0, 0, HALF / 2)) for t in (0.1, 0.27, 0.44, 0.61, 0.78, 0.93)], 'lozenges'), paint(MADDER, 'cloth'), 'torso', detail=0)
    f.belt('#3a2416', None)
    f.cape(wool('#a8322a'), long=0.92, w=1.12, fur='#f0e9dc', clasp=None, folds=4)
    # the harp: a rib for its neck, strings down to a box of pine
    h = J['handL']
    o = add(h, (0.105 * k, -0.045 * k, 0.02 * k))
    foot, top = add(o, (0, -0.09 * k, 0)), add(o, (0, 0.23 * k, 0))
    ivory = paint(IVORY, 'bone', edge=0.75, wash=0.8)
    X = lambda x, y: add(o, (x * k, y * k, 0.0))
    f.fig.add(tube([X(0.0, -0.1), X(0.028, 0.02), X(0.02, 0.14), X(-0.04, 0.225), X(-0.13, 0.235), X(-0.175, 0.2)], [0.011 * k, 0.0145 * k, 0.015 * k, 0.014 * k, 0.012 * k, 0.005 * k], seg=11), ivory, 'itemL', detail=1.4)
    f.fig.add(limb(X(0.004, -0.1), X(-0.165, 0.045), 0.024 * k, 0.014 * k, sq=0.8, seg=12), paint('#9a6a3e', 'wood', edge=0.7), 'itemL', detail=1.0)
    f.fig.add(limb(X(-0.165, 0.045), X(-0.165, 0.2), 0.008 * k, 0.008 * k, seg=9), ivory, 'itemL', detail=0.6)
    neck = [X(0.02, 0.16), X(-0.005, 0.195), X(-0.035, 0.218), X(-0.07, 0.228), X(-0.105, 0.23), X(-0.135, 0.226)]
    f.fig.add(kit.join([limb(p, X(-0.012 - 0.026 * i, -0.082 + 0.0225 * i), 0.0024 * k, 0.0024 * k, seg=5, rings=2) for i, p in enumerate(neck)], 'strings'), paint('#f2e2a8', 'metal', rough=0.3), 'itemL', detail=1.1)
    f.fig.add(kit.join([ball(p, 0.0062 * k, sub=1) for p in neck], 'pegs'), paint('bronze', 'metal'), 'itemL', detail=0.3)
    f.done()


def sledder():
    """Twenty, short, and mostly hood: a quilted coat, white fur at every edge, a string of sled bells across it, the
    long driving whip, and a runner-sled on her back."""
    f = marcher('sledder', 0.7, 0.34, skin='#cf9070', broad=1.06, portrait=(0.8, 0.76, -16), tall=0.88, armR=(-0.65, 0.45), foreR=(-1.55, 0.2), armL=(-0.35, 0.45), foreL=(-1.2, -0.2), greeting=greet('L', 0.14, 0.3), motion=dict(cadence=2.1, attack='sweep'))
    J, k = f.J, f.k
    soft_face(f, '#4a3220', r=0.067, age=0.0, jaw=0.9, chin=0.72, nose=0.62, cheek=0.85, brows='#3a2418', lips='#b8564a')
    P, r = f.P, f.r
    f.fig.add(kit.join([ball(P(q * 0.5, -0.2, 0.74), r * 0.2, sq=(1, 0.8, 0.5), rot=(0, q * 0.6, 0), sub=2) for q in (-1, 1)], 'blush'), paint('#d8695a', 'skin', edge=0.2, wash=0.3), 'head', detail=0.5)
    f._hair(kit.join([tube([P(x, 0.95, 0.5), P(x * 1.2, 0.7, 0.95), P(x * 1.4 + 0.1, 0.4, 0.99)], [r * 0.14, r * 0.14, r * 0.01], seg=6) for x in (-0.5, -0.22, 0.08, 0.38)], 'fringe'), '#3a2418', detail=0.7)
    quilt = wool('#2f6a78')
    hood = f.hood(quilt, peak=0.1, open_=0.95, size=1.14, shoulders=0.5)
    ruff(f, '#efe8da', hood, 1.15)
    f.trousers('#4a4038')
    f.boots('#8a6a4c', high=0.95, fold='#f0e9dc')
    at = f.vest(quilt, long=0.35, w=1.16, collar=False)
    f.sleeves(quilt, to=0.86, r=1.22, puff=0.12)
    f.hands('fist', 'fist', 1.12)
    mitt = fur_paint('#efe8da')
    for s in 'LR':
        f.fig.add(ring(lerp(J['elbow' + s], J['hand' + s], 0.86), 0.04 * k, 0.014 * k, seg=20), mitt, 'fore' + s, detail=0.7)
    kilt = f.loincloth(quilt, long=0.19, tatter=0.0, w=1.2, belt=None, y=0.01, folds=5)
    sk = skirt_weights(J, 0.6)
    # quilting: lines of stitches round the coat and down its skirt
    for t in (0.05, 0.3, 0.55, 0.8):
        y = lerp(J['waist'], J['shoulderL'], t)[1]
        f.fig.add(tube([at(i / 50 * TAU, y, 1.012) for i in range(51)], 0.0034 * k, seg=5, samples=1), wool('#1d4450'), 'torso', detail=0)
    f.fig.add(kit.join([tube([mul3(kilt((i + 0.5) / 16, v), 1.012) for v in (0.02, 0.35, 0.7, 0.96)], 0.0034 * k, seg=5) for i in range(16)], 'stitches'), wool('#1d4450'), weights=sk, detail=0)
    scarf(f, '#c0402e', tail=0.0, turns=1)
    fringe(f, lambda u, v: kilt(u, v), '#efe8da', n=30, long=0.045, r=0.013, weights=sk, detail=1.1)
    # the bells
    pts = [(f.sw * 0.55, J['shoulderL'][1] + 0.03 * k, J['chest'][2] + f.sw * 0.45)] + [at(a, lerp(J['waist'], J['shoulderL'], t)[1], 1.06) for a, t in ((0.4, 0.72), (0.1, 0.5), (-0.25, 0.28), (-0.7, 0.08))]
    f.fig.add(tube(pts, 0.012 * k, seg=8, sq=0.5), f.leather('#4a2a1c'), 'torso', detail=0.6)
    f.fig.add(kit.join([ball(add(kit.on_path(pts, 0.1 + 0.2 * i), (0, 0, 0.018 * k)), 0.0175 * k, sub=2) for i in range(5)], 'bells'), paint('#d8a83e', 'metal', rough=0.25), 'torso', detail=1.1)
    # the whip: a short stock, its lash coiled back into her hand
    h = J['handR']
    f.fig.add(limb(add(h, (0, -0.07 * k, -0.01 * k)), add(h, (0, 0.17 * k, 0.03 * k)), 0.0115 * k, 0.008 * k, seg=10), paint('#8a5a34', 'wood', edge=0.7), 'itemR', detail=0.8)
    e = add(h, (0, 0.17 * k, 0.03 * k))
    lash = [e, add(e, (-0.03 * k, 0.06 * k, 0.02 * k)), add(e, (-0.1 * k, 0.05 * k, 0.03 * k)), add(e, (-0.12 * k, -0.06 * k, 0.03 * k)), add(e, (-0.07 * k, -0.17 * k, 0.03 * k)), add(e, (-0.09 * k, -0.28 * k, 0.03 * k)), add(e, (-0.14 * k, -0.35 * k, 0.03 * k)), add(e, (-0.11 * k, -0.4 * k, 0.03 * k))]
    f.fig.add(tube(lash, [0.0085 * k, 0.0085 * k, 0.0078 * k, 0.007 * k, 0.006 * k, 0.005 * k, 0.004 * k, 0.001 * k], seg=8, samples=5), f.leather('#3a2416'), 'itemR', detail=1.4)
    # the sled, runners up, strapped to her back
    zc = J['chest'][2] - f.sw * 1.12 - 0.03 * k
    wood = paint('#a8743c', 'wood', edge=0.7)
    y0, y1 = 0.2 * k, J['head'][1] + 0.12 * k
    run = [tube([(q * 0.085 * k, y0, zc - 0.03 * k), (q * 0.085 * k, (y0 + y1) / 2, zc - 0.034 * k), (q * 0.085 * k, y1 - 0.05 * k, zc - 0.03 * k), (q * 0.085 * k, y1 + 0.03 * k, zc + 0.015 * k), (q * 0.085 * k, y1 + 0.01 * k, zc + 0.065 * k)], 0.0115 * k, seg=8, sq=0.8) for q in (-1, 1)]
    slats = [box((0, y0 + (0.05 + 0.095 * i) * k, zc - 0.006 * k), (0.2 * k, 0.03 * k, 0.01 * k), bevel=0.003 * k) for i in range(6)]
    f.fig.add(kit.join(run + [limb((-0.085 * k, y1 + 0.012 * k, zc + 0.062 * k), (0.085 * k, y1 + 0.012 * k, zc + 0.062 * k), 0.009 * k, 0.009 * k, seg=8)], 'runners'), wood, 'torso', detail=1.3)
    f.fig.add(kit.join(slats, 'slats'), paint('#8e3428', 'wood', edge=0.7), 'torso', detail=1.1)
    f.done()


def icefisher():
    """A heap of old fur with a beard in it: the long-toothed saw he opens the ice with, and the morning's three fish."""
    f = marcher('icefisher', 0.74, 0.39, skin='#c98a72', broad=1.2, hunch=0.05, portrait=(0.82, 0.76, -16), armR=(-0.6, 0.5), foreR=(-1.2, 0.2), armL=(-0.35, 0.55), foreL=(-0.95, 0.15), greeting=greet('L', 0.2, 0.2), motion=dict(heavy=0.5, cadence=1.3, attack='thrust'))
    J, k = f.J, f.k
    face(f, '#6a92a8', r=0.071, age=1.0, jaw=1.0, chin=1.0, nose=1.55, nose_w=1.35, cheek=1.2, brows='#eeeae0')
    P, r = f.P, f.r
    f.beard('#eeeae0', 1.35, width=1.05)
    f.hair('#eeeae0', 'short', 0.9)
    f.fig.add(lathe([(0, 0.8), (0.6, 0.74), (1.0, 0.45), (1.12, 0.1), (1.0, 0.0), (0, 0.3)], seg=34, sq=1.04), wool(FJORD), 'head', detail=1.0)
    kit.transform(f.fig.parts[-1]['obj'], scale=r, at=P(0, 0.52, -0.08))
    f.fig.add(tufts(f.rnd, [(P(math.sin(a) * 1.02, 0.5 + 0.1 * (i % 2), math.cos(a) * 1.06 - 0.08), P(math.sin(a) * 1.3, 0.62 + 0.14 * (i % 2), math.cos(a) * 1.34 - 0.08)) for i, a in enumerate([j / 34 * TAU for j in range(34)])], r * 0.2), fur_paint('#b8aa94'), 'head', detail=1.4)
    shag = fur_paint('#5e5048')
    f.sleeves(shag, to=0.72, r=1.3, puff=0.1)
    f.hands('fist', 'fist', 1.1)
    f.boots('#5a4230', high=0.5)
    fn = f.robe(shag, sleeves=False, flare=0.95, width=1.22, folds=5, hem=0.07 * k, detail=1.4)
    for v, c, long in ((1.0, '#5e5048', 0.075), (0.8, '#6e5e52', 0.085), (0.6, '#5e5048', 0.085), (0.4, '#7a6a5c', 0.08)):
        fringe(f, fn, c, v=v, n=30, long=long, r=0.0185, weights=f.robe_w, out=0.3, detail=1.0)
    f.mantle('#7a6a5c', r=0.16, drop=0.12, points=13, jag=0.012, gap=0.45, fur='#8c7c6c')
    # the saw
    h = J['handR']
    foot = -h[1] + 0.02 * k
    top = 0.24 * k
    steel, wood = paint('#a4b0b8', 'metal', rough=0.32, edge=0.9), paint('#8a6238', 'wood', edge=0.7)
    teeth = []
    n = 13
    for i in range(n):
        y = foot + (0.03 + 0.036 * i) * k
        teeth += [(0.034 * k, y), (0.06 * k, y + 0.02 * k)]
    outline = [(-0.024 * k, foot)] + [(0.02 * k, foot)] + teeth + [(0.03 * k, -0.045 * k), (-0.014 * k, -0.035 * k)]
    f.staff([(kit.plate(outline, 0.0085 * k), steel, 1.8), (limb((0, -0.06 * k, 0), (0, top, 0), 0.0125 * k, 0.0125 * k, seg=11), wood, 0.9), (limb((-0.065 * k, top, 0), (0.065 * k, top, 0), 0.0135 * k, 0.0135 * k, seg=11), wood, 0.8)], tilt=(0.0, 0.5, 0))
    # the catch
    g = add(J['handL'], (0, -0.015 * k, 0.005 * k))
    f.fig.add(kit.join([ring(g, 0.024 * k, 0.0045 * k, rot=(HALF, 0, 0), seg=18, rseg=6)], 'line'), f.leather('#c9b48a'), 'itemL', detail=0.4)
    for i, (x, z, L, c) in enumerate(((-0.036, 0.0, 0.2, '#9fb6c0'), (0.0, 0.022, 0.235, '#c08a70'), (0.036, -0.002, 0.185, '#9fb6c0'))):
        a = add(g, (x * 0.5 * k, -0.022 * k, z * 0.5 * k))
        d = norm((x * 1.2, -1, z))
        p = lambda t: add(a, mul(d, t * L * k))
        f.fig.add(tube([p(0), p(0.15), p(0.42), p(0.7), p(0.86)], [0.008 * k, 0.02 * k, 0.0275 * k, 0.016 * k, 0.0075 * k], seg=12, sq=0.55), paint(c, 'scale', rough=0.25, edge=0.7, scale=1.6), 'itemL', detail=0.9)
        f.fig.add(kit.join([sheet(lambda u, v: add(p(0.84 + 0.2 * v * (1 - 0.35 * (1 - abs(2 * u - 1)))), ((u - 0.5) * 0.07 * k * v ** 0.7, 0, 0)), 8, 4, 0.005 * k), sheet(lambda u, v: add(p(0.35 + 0.22 * u), ((0.022 + 0.016 * v * math.sin(u * math.pi)) * k, 0, 0)), 6, 3, 0.004 * k)], 'fins'), paint(c, 'scale', edge=0.8), 'itemL', detail=0.5)
        f.fig.add(kit.join([ball(add(p(0.12), (0, 0.0, q * 0.0105 * k)), 0.0052 * k, sub=1) for q in (-1, 1)], 'eyes'), paint('#14100e', 'gem'), 'itemL', detail=0.2)
    f.done()


def mourner():
    """Tall, thin and grey as ash. She sweeps the field; the cord over her shoulder has a knot for each of the four hundred,
    and her cape is ribbons, one from every house that lost somebody."""
    f = marcher('mourner', 0.87, 0.32, skin='#d8b8a8', broad=0.86, portrait=(0.84, 0.66, -14), armR=(-0.7, 0.4), foreR=(-1.3, 0.16), armL=(-0.45, 0.36), foreL=(-1.2, -0.15), greeting=greet('L', 0.34, 0.1), motion=dict(cadence=1.1, heavy=0.1))
    J, k = f.J, f.k
    f.hands('fist', 'fist', 0.95)
    soft_face(f, '#5a7a8c', age=0.55, chin=0.92, nose=1.05, cheek=0.85, lid=0.01, brows='#c4bfb6', lips='#a87468')
    P, r = f.P, f.r
    f.hair('#cfcac0', 'long', 1.15)
    ash = wool('#6d757c')
    f.robe(ash, flare=0.62, folds=9, cuff=0.06, hang=0.11, width=1.04, hem=0.008, trim=IVORY, trim_kind='cloth')
    f.belt('#3a3230', None)
    # the ribbons, open in front, under a collar of fur
    groups, y = [[], [], []], J['shoulderL'][1] + 0.035 * k
    for i in range(23):
        a = 0.75 + (TAU - 1.5) * i / 22
        end = (0.3 + 0.06 * math.sin(i * 2.1)) * k - 0.1 * k * math.sin(a / 2)

        def strip(u, v, a=a, end=end):
            b, t = a + (u - 0.5) * 0.24, kit.smoothstep(0.0, 0.3, v)
            Q = f.sw * (0.75 + 0.8 * t + 0.12 * v) + 0.01 * k * math.sin(v * 9 + a * 5) * v
            return (math.sin(b) * Q, y - (y - end) * v ** 1.25, J['neck'][2] + math.cos(b) * Q * 0.9)
        groups[i % 3].append(sheet(strip, 3, 18, 0.0055 * k))
    for g, c in zip(groups, ('#c9ced2', '#9aa4ab', '#a8483a')):
        f.fig.add(kit.join(g, 'ribbons'), wool(c), 'torso', detail=1.3)
    scarf(f, '#4d555c', tail=0.0, turns=2)
    # the cord: over one shoulder, through her hand, and down
    h, z, sw = J['handL'], J['chest'][2], f.sw
    path = [(sw * 0.66, J['waist'][1] + 0.05 * k, z - sw * 0.85), (sw * 0.6, J['shoulderL'][1] + 0.045 * k, z - 0.01), (sw * 0.45, J['shoulderL'][1] - 0.04 * k, z + sw * 0.95), (sw * 0.75, J['waist'][1] + 0.06 * k, z + sw * 1.15), h, add(h, (0.012 * k, -0.1 * k, 0.012 * k)), add(h, (0.0, -0.2 * k, 0.016 * k)), add(h, (0.014 * k, -0.29 * k, 0.012 * k))]
    f.fig.add(tube(path, 0.007 * k, seg=7), wool('#cdbd9c'), 'torso', detail=0.8)
    smooth = [kit.F(q) for q in kit._spline([kit.V(p) for p in path], 6)]
    f.fig.add(kit.join([ball(p, 0.0135 * k, sq=(1, 0.8, 1), sub=1) for p in smooth[1::2]], 'knots'), wool('#dccdac'), 'torso', detail=1.0)
    # the broom: birch twigs, worn down on one side
    L = 1.12 * k
    foot = -f.grip_at(L) * L
    twigs = [tube([(math.sin(a) * q * 0.012 * k, foot + 0.2 * k, math.cos(a) * q * 0.012 * k), (math.sin(a) * q * 0.03 * k, foot + 0.12 * k, math.cos(a) * q * 0.03 * k), (math.sin(a) * q * 0.055 * k, foot + (0.02 + 0.03 * (math.sin(a) > 0.3)) * k, math.cos(a) * q * 0.05 * k)], [0.007 * k, 0.0075 * k, 0.002 * k], seg=5) for q, n in ((1.0, 13), (0.5, 7)) for a in [i / n * TAU for i in range(n)]]
    f.staff([(limb((0, foot + 0.12 * k, 0), (0, foot + L, 0), 0.0115 * k, 0.0105 * k, seg=11), paint('#9a8a72', 'wood', edge=0.7), 1.0), (kit.join(twigs, 'twigs'), paint('#6a5240', 'wood', edge=0.8), 1.8), (kit.join([ring((0, foot + y * k, 0), 0.021 * k, 0.0055 * k, seg=20) for y in (0.17, 0.185, 0.2)], 'tie'), paint(MADDER, 'cloth'), 0.5)], tilt=(0.0, 0, 0))
    f.done()


def housecarl():
    """The last of the jarl's household still on guard: a big woman in mail and a white bearskin, two fair braids out of her
    helm, a round shield in blue and white, a bearded axe."""
    f = marcher('housecarl', 0.88, 0.39, skin='#dca68c', broad=1.2, portrait=(0.83, 0.72, -16), stance=0.03, armR=(-0.35, 0.45), foreR=(-1.55, 0.18), armL=(-0.4, 0.5), foreL=(-1.3, 0.2), greeting=greet('R', 0.1, 0.3), motion=dict(heavy=0.55, attack='overhead'))
    J, k = f.J, f.k
    f.body(arm=1.1, leg=1.08, belly=0.95, muscle=0.7, neck=1.05, legs=False, hands=('fist', 'fist'), hand=1.05)
    soft_face(f, '#4a86a8', r=0.07, age=0.2, jaw=0.94, chin=1.0, nose=0.95, brow=0.7, brows='#b08a4a', lips='#a85a4a')
    P, r = f.P, f.r
    f.hair('#d0a65a', 'short', 0.8)
    for q in (-1, 1):
        tail_braid(f, '#d0a65a', [(q * 0.86, -0.35, 0.35), (q * 1.05, -1.1, 0.75), (q * 0.95, -2.0, 1.1), (q * 0.88, -2.9, 1.2)], 0.24, 0.15, 10, '#b0793d')
    steel, bronze = paint('#8f9aa4', 'metal', rough=0.34, edge=0.9), paint('bronze', 'metal', rough=0.34)
    gear.cap(f, steel, bronze, y=0.16, h=1.18, nasal=True, ridge=True)
    mail = paint('#7e868e', 'mail', edge=0.85, wash=1.0)
    f.trousers('#4a4a50')
    f.boots('#4a3628', high=0.9, fold='#e8e0d0')
    f.vest(mail, long=0.4, w=1.08)
    f.sleeves(mail, 'mail', to=0.15, r=1.22)
    f.loincloth(mail, long=0.2, tatter=0.12, w=1.12, belt=None, y=0.01, folds=5)
    f.sleeves(wool(MADDER), to=0.82, r=1.02)
    f.bracers('#5a3c26', 'leather', t=(0.4, 0.9))
    f.belt('#3a2416', 'bronze', w=1.1)
    f.mantle('#eee8dc', r=0.15, drop=0.1, points=13, jag=0.012, gap=0.55, fur='#f2ece0')
    # the shield: planks, rim and boss
    h = J['handL']
    c = add(h, (0.03 * k, 0.0, 0.04 * k))
    R = 0.19 * k
    turn = (0, 0.42, 0)
    n = 36
    disc = lambda sel: [sheet(lambda u, v, i=i: add(c, (math.sin((i + u) / n * TAU) * R * (0.05 + 0.93 * v), math.cos((i + u) / n * TAU) * R * (0.05 + 0.93 * v), 0.022 * k * (1 - v * v))), 1, 6, 0.012 * k) for i in range(n) if (i // 9) % 2 == sel]
    parts = [(kit.join(disc(0), 'blue'), paint('#2f5a86', 'wood', edge=0.75, vary=0.1), 1.0), (kit.join(disc(1), 'white'), paint('#dfd8c6', 'wood', edge=0.6, vary=0.1), 1.0),
             (ring(c, R, 0.0095 * k, rot=(HALF, 0, 0), seg=44, flat=1.5), steel, 1.0), (lathe([(0, 0.05 * k), (0.022 * k, 0.044 * k), (0.038 * k, 0.026 * k), (0.052 * k, 0.018 * k), (0.052 * k, 0.012 * k), (0, 0.01 * k)], c=c, rot=(HALF, 0, 0), seg=26), steel, 1.0),
             (kit.join([ball(add(c, (math.sin(i / 12 * TAU) * R * 0.94, math.cos(i / 12 * TAU) * R * 0.94, 0.008 * k)), 0.0065 * k, sub=1) for i in range(12)], 'nails'), bronze, 0.4)]
    for o, m, w in parts:
        f.fig.add(kit.transform(o, rot=turn, pivot=h), m, 'itemL', detail=w)
    # the axe
    f.hold('R', [(limb((0, -0.2, 0), (0, 0.32, 0), 0.0125, 0.0115, seg=12), paint('#8a6238', 'wood', edge=0.7), 1.0), (kit.plate([(-0.022, 0.03), (0.022, 0.03), (0.075, 0.055), (0.118, 0.075), (0.128, 0.02), (0.118, -0.05), (0.088, -0.085), (0.07, -0.045), (0.025, -0.022), (-0.022, -0.022)], 0.017, at=(0, 0.27, 0), rot=(0, -HALF, 0), bevel=0.0045), steel, 1.4), (band((0, 0.24, 0), (0, 0.305, 0), 0, 1, 0.019, 0.019), bronze, 0.4)], (0.1, 0.2, 0))
    f.done()


RIME = dict(hearthkeeper=hearthkeeper, trapper=trapper, runecarver=runecarver, skald=skald, sledder=sledder, icefisher=icefisher, mourner=mourner, housecarl=housecarl)
