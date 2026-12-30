"""What the scenery recipes share: rough stone, planks, bones, books, candles, logs."""

import math
import random

from families import trinkets
from families.shapes import hull
from lib import kit
from lib.kit import add, ball, box, lathe, limb, mul, sub, tube
from lib.mats import paint

STONE, PALE, DARK = '#857d70', '#a39c8c', '#4f4a45'
OAK, OLD, BLACKWOOD = '#6b4a2e', '#5c4b3a', '#3a2a20'
BONE = '#cfc3a4'


def iron(**kw):
    return paint('blackiron', 'metal', rough=0.5, **kw)


def rusty(color='#5a4236'):
    return paint(color, 'metal', rough=0.62, metal=0.7, wash=1.0, vary=0.14)


def zoned(o, fn):
    """Picks each face's paint by its middle: fn(x, y, z) -> its place in the list, for add(o, [paint, paint…])."""
    for p in o.data.polygons:
        p.material_index = int(fn(*kit.F(p.center)))
    return o


def stone(c, size, rot=(0, 0, 0), seed=1, rough=0.008, bevel=0.018, voxel=None):
    """A dressed block with worn, uneven faces."""
    o = box((0, 0, 0), size, bevel=min(bevel, min(size) * 0.3))
    kit.remesh(o, voxel or max(0.012, max(size) / 60), 1)
    kit.noise_displace(o, rough, 0.09, seed)
    kit.noise_displace(o, rough * 0.6, 0.03, seed + 5)
    return kit.transform(o, at=c, rot=rot)


def boulder(c, r, sq=(1, 0.75, 1), seed=1, n=16):
    """A faceted rock."""
    rnd = random.Random(seed)
    pts = []
    for _ in range(n):
        v = kit.norm((rnd.gauss(0, 1), rnd.gauss(0, 1), rnd.gauss(0, 1)))
        k = r * rnd.uniform(0.8, 1.08)
        pts.append((c[0] + v[0] * k * sq[0], c[1] + v[1] * k * sq[1], c[2] + v[2] * k * sq[2]))
    return kit.bevel(hull(pts), r * 0.05, 1)


def boards(c, size, n, along='x', across='z', gap=0.006, seed=1, uneven=0.006, bevel=0.006):
    """A row of planks filling a box: `along` runs the grain, `across` counts them."""
    rnd = random.Random(seed)
    ax = {'x': 0, 'y': 1, 'z': 2}
    i, j = ax[along], ax[across]
    k = 3 - i - j
    w = size[j] / n
    out = []
    for q in range(n):
        s, at = [0, 0, 0], list(c)
        s[i] = size[i] - rnd.uniform(0, uneven * 4)
        s[j] = w - gap
        s[k] = size[k] + rnd.uniform(-uneven, uneven) * 0.5
        at[j] += -size[j] / 2 + w * (q + 0.5)
        at[i] += rnd.uniform(-uneven, uneven)
        r = [0, 0, 0]
        r[k] = rnd.uniform(-1, 1) * uneven * 0.8
        out.append(box(tuple(at), tuple(s), rot=tuple(r), bevel=bevel))
    return kit.join(out, 'boards')


def bone(a, b, r):
    """A long bone, knuckled at both ends."""
    d = kit.norm(sub(b, a))
    s = kit.norm(kit.cross(d, (0.31, 0.77, 0.55)))
    parts = [limb(a, b, r * 0.72, r * 0.62, bulge=-r * 0.12, at=0.5, seg=8, rings=4)]
    for p in (a, b):
        parts += [ball(add(p, mul(s, k * r * 0.62)), r * 0.8, sub=2) for k in (-1, 1)]
    return kit.join(parts, 'bone')


def skull(it, c, r, rot=(0, 0, 0), color=BONE, jaw=True, eyes=None, detail=1.0, move=None):
    """Adds a skull at `c`, facing z before `rot`."""
    for o, m, d in trinkets.skull((0, 0, 0), r, bone=color, eyes=eyes, jaw=jaw):
        kit.transform(o, rot=rot, at=c)
        it.add(o, m, d * detail, move=move)


def ribcage(c, r, h, n=6, lean=(0, 0, 0)):
    """Spine and ribs standing at `c`, open in front."""
    out = [tube([(0, 0, -r * 0.7), (0, h * 0.5, -r * 0.85), (0, h * 1.1, -r * 0.6)], r * 0.13, seg=7)]
    for i in range(n):
        y = h * (0.25 + 0.75 * i / (n - 1))
        w = r * (0.8 + 0.25 * math.sin(math.pi * i / (n - 1)))
        for k in (-1, 1):
            out.append(tube([(0, y, -r * 0.75), (k * w * 0.8, y - h * 0.02, -r * 0.45), (k * w, y - h * 0.08, r * 0.1), (k * w * 0.55, y - h * 0.14, r * 0.6), (k * w * 0.15, y - h * 0.12, r * 0.7)], r * 0.075, seg=6, samples=3))
    o = kit.join(out, 'ribs')
    return kit.transform(o, rot=lean, at=c)


def candle(it, c, h=0.09, r=0.017, color='#e2d6b8', move=None):
    """A candle with its drips. Its flame is the game's (render/models/scenery.ts)."""
    rnd = random.Random(int(c[0] * 971 + c[2] * 577 + h * 311))
    parts = [lathe([(0, 0), (r * 1.25, 0.001), (r * 1.05, h * 0.2), (r, h * 0.92), (r * 0.8, h), (0, h * 0.95)], c=c, seg=12)]
    for _ in range(3):
        a = rnd.uniform(0, 6.28)
        x, z = c[0] + math.cos(a) * r, c[2] + math.sin(a) * r
        parts.append(limb((x, c[1] + h * 0.93, z), (x, c[1] + h * rnd.uniform(0.3, 0.7), z), r * 0.24, r * 0.32, seg=6, rings=3))
    it.add(kit.join(parts, 'candle'), paint(color, 'skin', wash=0.4, edge=0.6, rough=0.45), 0.8, move=move)
    it.add(tube([add(c, (0, h * 0.95, 0)), add(c, (0, h + 0.012, 0))], r * 0.12, seg=5), paint('#1a1410'), 0.3, move=move)


def book(it, c, size, rot=(0, 0, 0), color='#6a2b26', detail=0.6):
    """A closed book lying flat: size (across, thickness, tall), its spine at -x."""
    w, t, h = size
    parts = [box((0, t / 2 - t * 0.07, 0), (w, t * 0.14, h), bevel=t * 0.05), box((0, -t / 2 + t * 0.07, 0), (w, t * 0.14, h), bevel=t * 0.05), limb((-w / 2, 0, -h / 2 + t * 0.3), (-w / 2, 0, h / 2 - t * 0.3), t * 0.5, t * 0.5, sq=0.5, seg=10, rings=3)]
    cover = kit.transform(kit.join(parts, 'cover'), rot=rot, at=c)
    it.add(cover, paint(color, 'leather', wash=0.8, edge=0.7), detail)
    it.add(kit.transform(box((w * 0.02, 0, 0), (w * 0.93, t * 0.76, h * 0.94)), rot=rot, at=c), paint('#cbb88e', 'cloth', wash=0.9), detail * 0.4)


def log(a, b, r, seed=1):
    o = limb(a, b, r, r * 0.88, seg=12, rings=10)
    return kit.noise_displace(o, r * 0.28, r * 1.1, seed)


def moss(it, spots, color='#5d7034', seed=1):
    """Flat cushions of moss: [(point, radius)]."""
    out = []
    for i, (p, r) in enumerate(spots):
        o = ball(p, r, sq=(1, 0.28, 0.9), sub=3)
        out.append(kit.noise_displace(o, r * 0.35, r * 0.5, seed + i))
    it.add(kit.join(out, 'moss'), paint(color, 'fur', wash=0.9, vary=0.14), 0.5)


def tilt(objs, rot, pivot=(0, 0, 0), at=(0, 0, 0)):
    for o in objs:
        kit.transform(o, rot=rot, pivot=pivot, at=at)
