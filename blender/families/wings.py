"""Wings for anything: skins stretched between fingers, and feathers."""

import math

from lib import kit
from lib.kit import add, lerp, limb, mul, sheet, tube
from lib.mats import paint


def _at(path, t):
    x = t * (len(path) - 1)
    i = min(int(x), len(path) - 2)
    return lerp(path[i], path[i + 1], x - i)


# elbow, wrist, then finger tips from the leading edge inwards, and where the skin meets the back (x outwards)
SHAPES = dict(
    folded=((0.13, 0.1, -0.09), (0.17, 0.33, -0.04), [(0.3, 0.44, -0.16), (0.33, 0.24, -0.24), (0.3, 0.06, -0.26), (0.2, -0.05, -0.22)], (0.02, -0.08, -0.03)),
    spread=((0.2, 0.12, -0.04), (0.36, 0.2, -0.02), [(0.66, 0.24, -0.12), (0.62, 0.02, -0.14), (0.47, -0.12, -0.13), (0.3, -0.17, -0.1)], (0.03, -0.17, -0.02)),
    raised=((0.17, 0.16, -0.06), (0.28, 0.36, -0.03), [(0.5, 0.52, -0.13), (0.52, 0.28, -0.18), (0.42, 0.08, -0.18), (0.27, -0.04, -0.14)], (0.03, -0.12, -0.03)),
)


def bones(fig, side, root, shape, k, parent):
    q = 1 if side == 'L' else -1
    A = lambda p: add(root, (q * p[0] * k, p[1] * k, p[2] * k))
    el, wr = A(shape[0]), A(shape[1])
    fig.bone('wing' + side, parent, root, el)
    fig.bone('tip' + side, 'wing' + side, wr, A(shape[2][0]))
    return A, el, wr


def membrane(fig, side, root, k, skin, bone_mat, shape='folded', parent='torso', arm=0.014, scallop=0.2, tatter=0.0, claw='#15110f', detail=1.0, veins=None):
    """A bat's or demon's wing."""
    shape = SHAPES[shape] if isinstance(shape, str) else shape
    A, el, wr = bones(fig, side, root, shape, k, parent)
    q = 1 if side == 'L' else -1
    a = arm * k ** 0.5
    fig.add(kit.fuse([limb(root, el, a * 1.35, a), limb(el, wr, a, a * 0.8), kit.ball(el, a * 1.1), kit.ball(wr, a * 1.05)], voxel=max(0.0025, a * 0.3), relax=1), bone_mat, 'wing' + side, detail=0.9 * detail)
    if claw:
        fig.add(tube([wr, add(wr, (0, 0.03 * k, 0.012 * k)), add(wr, (-q * 0.008 * k, 0.05 * k, 0.036 * k))], [a * 0.75, a * 0.5, 0.0007], seg=6), paint(claw, 'bone'), 'wing' + side, detail=0.4)
    fingers = []
    for i, t in enumerate(shape[2]):
        e = A(t)
        mid = add(lerp(wr, e, 0.5), (q * 0.02 * k, (0.022 - i * 0.008) * k, 0))
        fine = [kit.F(p) for p in kit._spline([kit.V(p) for p in (wr, mid, e)], 8)]
        fingers.append(fine)
        fig.add(tube([wr, mid, e], [a * 0.72, a * 0.5, 0.0008], seg=7, samples=6), bone_mat, 'tip' + side, detail=0.6 * detail)
    body = A(shape[3])
    lead = [lerp(wr, el, i / 8) for i in range(9)] + [lerp(el, root, (i + 1) / 8) for i in range(8)]
    inner = [lerp(wr, body, i / 16) for i in range(17)]
    fingers.append(inner)
    for i in range(len(fingers) - 1):
        f, g = fingers[i], fingers[i + 1]

        def web(u, v, f=f, g=g, i=i):
            s = math.sin(u * math.pi)
            torn = tatter * (0.35 * abs(math.sin(u * 9 + i * 2)) + 0.3 * abs(math.sin(u * 23 + i))) * s
            p = lerp(_at(f, v * (1 - scallop * s - torn)), _at(g, v * (1 - scallop * s - torn)), u)
            sag = s * v * 0.022 * k + 0.003 * k * math.sin(u * math.pi * 5) * v
            return add(p, (-q * sag * 0.4, 0, -sag))
        fig.add(sheet(web, 12, 12, 0.0042), skin, 'tip' + side if i < len(fingers) - 2 else 'wing' + side, detail=detail)
    fig.add(sheet(lambda u, v: lerp(_at(lead, u), _at(inner, u), v), 14, 5, 0.0042), skin, 'wing' + side, detail=0.7 * detail)
    if veins:
        lines = [tube([add(lerp(_at(f, t), _at(g, t), s), (0, 0, 0.004)) for t, s in ((0.15, 0.5), (0.4, 0.42), (0.6, 0.56), (0.75, 0.48))], [0.003, 0.0026, 0.002, 0.0008], seg=5, samples=3) for f, g in zip(fingers, fingers[1:])]
        fig.add(kit.join(lines, 'veins'), veins, 'tip' + side, detail=0)


def feather(at, d, long, wide, face, mat_curve=0.1):
    """One feather lying along d, its flat side towards `face`."""
    d, face = kit.norm(d), kit.norm(face)
    side = kit.norm(kit.F(kit.V(d).cross(kit.V(face))))

    def fn(u, v):
        w = wide * (0.35 + 0.65 * math.sin(min(1, v * 2.2) * math.pi / 2)) * (1 - max(0, (v - 0.6) / 0.4) ** 2.2)
        x = (u - 0.5) * 2
        return add(at, add(mul(d, v * long), add(mul(side, x * w), mul(face, long * mat_curve * v * v - abs(x) * w * 0.25))))
    return sheet(fn, 4, 8, wide * 0.09, 'feather')


def feathered(fig, side, root, k, mats, shape='spread', parent='torso', arm=0.02, n=(9, 9), long=0.34, detail=1.0, face=(0, 0, 1)):
    """A bird's wing: long quills behind the hand and forearm, two rows of coverts over them. mats: quills, coverts, down."""
    shape = SHAPES[shape] if isinstance(shape, str) else shape
    A, el, wr = bones(fig, side, root, shape, k, parent)
    q = 1 if side == 'L' else -1
    tip = A(shape[2][0])
    hand = lerp(wr, tip, 0.42)
    a = arm * k
    fig.add(kit.fuse([limb(root, el, a * 1.7, a * 1.25), limb(el, wr, a * 1.2, a)], voxel=0.004, relax=1), mats[2], 'wing' + side, detail=0.7 * detail)
    fig.add(limb(wr, hand, a, a * 0.5), mats[2], 'tip' + side, detail=0.4 * detail)
    out_d = kit.norm(kit.sub(tip, wr))
    back = kit.norm(kit.sub(A(shape[2][-1]), lerp(el, wr, 0.5)))
    for row, (m, L, w, lift) in enumerate(((mats[0], 1.0, 0.026, 0.0), (mats[1], 0.6, 0.026, 0.008), (mats[2], 0.34, 0.023, 0.015))):
        prim, sec = [], []
        for i in range(n[0]):  # primaries fan from the hand
            t = i / (n[0] - 1)
            d = kit.norm(add(mul(out_d, 1 - t), mul(back, t * 1.05)))
            prim.append(feather(add(lerp(hand, wr, t), mul(face, lift * k)), d, long * k * L * (1.12 - 0.3 * t), w * k, face, -0.08))
        for i in range(n[1]):
            t = (i + 0.5) / n[1]
            p = lerp(wr, el, t * 2) if t < 0.5 else lerp(el, root, t * 2 - 1)
            sec.append(feather(add(p, mul(face, lift * k)), kit.norm(add(back, (-q * 0.35 * t, -0.2 * t, 0))), long * k * L * (0.82 - 0.22 * t), w * k * 1.1, face, -0.08))
        fig.add(kit.join(prim, 'primaries'), m, 'tip' + side, detail=(1.5, 1.0, 0.7)[row] * detail)
        fig.add(kit.join(sec, 'secondaries'), m, 'wing' + side, detail=(1.4, 1.0, 0.7)[row] * detail)
