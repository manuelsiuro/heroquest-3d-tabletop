"""Builds figures: Blender --background --python blender/build.py -- <id> [<id>…]

The figure list lives in src/render/models/figureList.ts (FIGURE_IDS): `npm run models` passes it.
"""

import importlib
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)

ids = sys.argv[sys.argv.index('--') + 1 :] if '--' in sys.argv else []
if not ids:
    raise SystemExit('[build] which figures? Pass their ids after --, or run `npm run models` for all of them')
from figures.traders import TRADERS  # noqa: E402
from figures.villagers import VILLAGERS  # noqa: E402
from lib.figure import OUTPUT  # noqa: E402

PEOPLE = {**TRADERS, **VILLAGERS}
for fid in ids:
    OUTPUT['blend'] = fid not in PEOPLE  # the traders' and villagers' source is their script
    if fid in PEOPLE:
        print(f'[build] {fid}')
        PEOPLE[fid]()
        continue
    path = os.path.join(HERE, 'figures', fid + '.py')
    if not os.path.exists(path):
        print(f'[build] no script for {fid}, skipped')
        continue
    print(f'[build] {fid}')
    mod = importlib.import_module('figures.' + fid)
    mod.build()
