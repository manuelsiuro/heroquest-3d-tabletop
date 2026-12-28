"""Builds catalogue models (recipes/): Blender --background --python blender/build_catalogue.py -- [--scenery] <id> [<id>...]

`npm run catalogue` calls it with the entries that have no model yet. No .blend is kept: the recipe is the source.
"""

import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)

import recipes  # noqa: E402
from lib import kit, mats  # noqa: E402
from lib.figure import OUTPUT  # noqa: E402

ids = sys.argv[sys.argv.index('--') + 1 :] if '--' in sys.argv else []
if ids[:1] == ['--scenery']:
    ids = ids[1:]
    OUTPUT.update(glb='out/scenery', previews='previews/scenery', pictures='out/pictures/scenery', blend=False)
    ALL = recipes.load('scenery')
else:
    OUTPUT.update(glb='out/catalogue', previews='previews/catalogue', pictures='out/pictures', blend=False)
    ALL = recipes.load()
if ids == ['--list']:
    print('RECIPES', ' '.join(ALL))
    raise SystemExit(0)
unknown = [i for i in ids if i not in ALL]
if unknown or not ids:
    raise SystemExit(f'[catalogue] unknown or missing ids: {" ".join(unknown)} (known: {" ".join(ALL)})')
for i in ids:
    print(f'[catalogue] {i}')
    kit.start()
    mats.clear_cache()
    ALL[i]()
