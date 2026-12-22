"""Body armour on an unseen torso."""

import math
import random

from lib import kit, surface
from lib.kit import add, lathe, ring
from lib.mats import paint


def torso_shell(sq=0.66):
    prof = [(0.082, 0.52), (0.1, 0.505), (0.155, 0.47), (0.178, 0.4), (0.168, 0.31), (0.146, 0.215), (0.15, 0.13), (0.168, 0.04), (0.172, 0.0)]
    o = lathe(prof, seg=64, sq=sq, name='shell')
    kit.solidify(o, 0.012)
    kit.subdiv(o, 1)
    return o


def scale_cuirass(it, colors, rim='#1d1614', glow=None, size=0.036, jag=0.55, seed=5, pauldrons=True):
    """Overlapping scales over a leather shell. The large ones at the shoulders and hem are real triangles; the field
    is baked onto the shell. colors: one or more scale colours, mixed at random and darker towards the hem."""
    rnd = random.Random(seed)
    under = paint(rim, 'leather', edge=0.3)
    shell = torso_shell()
    it.add(shell, under, 2.2)
    mats = [paint(c, 'scale', wash=1.0, edge=0.25, vary=0.12) for c in colors]
    char = []  # every scale lies on a slightly longer charred one, which shows as its rim
    groups = [[] for _ in mats]
    tree = surface.bvh(shell)

    def lay(y, n, off, s, lift, out, under=0.0012):
        for i in range(n):
            a = (i + off) / n * 2 * math.pi
            hit = surface.cast(tree, (math.sin(a) * 0.5, y, math.cos(a) * 0.5), (-math.sin(a), 0, -math.cos(a)))
            if not hit:
                continue
            p, nn = hit
            w = s * rnd.uniform(0.92, 1.12)
            down = kit.norm(kit.sub((0, -1, 0), kit.mul(nn, -nn[1])))
            char.append(surface.scale_plate(add(p, kit.mul(nn, -under)), nn, down, w * 1.12, w * 1.42, lift))
            out[rnd.choices(range(len(mats)), weights=range(len(mats) + 1, 1, -1))[0]].append(surface.scale_plate(p, nn, down, w, w * 1.3, lift))

    rows = 13
    for r in range(rows):
        y = 0.485 - r * 0.037
        lay(y, 27 if r else 20, 0.5 * (r % 2), size, 0.12, groups)
    for g, m in zip(groups, mats):
        if g:
            it.add(kit.join(g, 'scales'), m, 0)
    it.add(kit.join(char, 'rims'), paint(rim, 'stone', edge=0.35), 0)
    char = []
    big = [[] for _ in mats]
    lay(0.035, 21, 0.25, size * 1.45, jag, big, 0.007)
    if pauldrons:
        for k in (-1, 1):
            for row in range(4):
                for j in range(5 - row // 2):
                    f = (j - (4 - row // 2) / 2) * 0.5
                    n = kit.norm((k * (0.55 + row * 0.22), 0.95 - row * 0.32, f * 0.9))
                    c = add((k * 0.145, 0.425, 0), (n[0] * 0.075, n[1] * 0.075, n[2] * 0.09))
                    d = kit.norm((k * 0.8, -0.75 - row * 0.15, f * 0.4))
                    w = 0.052 - row * 0.003
                    char.append(surface.scale_plate(add(c, kit.mul(n, -0.007)), n, d, w * 1.1, w * 1.5, jag))
                    big[rnd.randrange(len(mats))].append(surface.scale_plate(c, n, d, w, w * 1.35, jag))
            it.add(kit.ball((k * 0.15, 0.425, 0), 0.07, sq=(1.05, 0.95, 1.2), sub=3), under, 0.9)
    for g, m in zip(big, mats):
        if g:
            it.add(kit.join(g, 'bigscales'), m, 1.5)
    it.add(kit.join(char, 'bigrims'), paint(rim, 'stone', edge=0.35), 1.0)
    if glow:
        lines = []
        for i in range(16):
            a = rnd.uniform(0, 2 * math.pi)
            y = rnd.uniform(0.1, 0.44)
            line = []
            for j in range(4):
                aa, yy = a + j * 0.11, y + (0.018 if j % 2 else -0.018)
                line.append((math.sin(aa) * 0.19, yy, math.cos(aa) * 0.125))
            lines.append(line)
        it.add(surface.veins(shell, lines, r=0.006, cut=False), paint(glow, 'glow', emit=2.0), 0)
    it.add(ring((0, 0.522, 0), 0.09, 0.014, sq=0.72, seg=40, flat=1.3), under, 0.8)
    return shell
