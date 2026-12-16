"""Builds figures: Blender --background --python blender/build.py -- <id> [<id>…] | all"""

import importlib
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)

FIGURES = ['sellsword', 'runesmith', 'ranger', 'arcanist', 'companion', 'goblin', 'orc', 'skeleton', 'ghoul', 'hound', 'cultist', 'revenant', 'sentinel', 'hollow_king']

args = sys.argv[sys.argv.index('--') + 1 :] if '--' in sys.argv else []
ids = FIGURES if (not args or args == ['all']) else args
for fid in ids:
    path = os.path.join(HERE, 'figures', fid + '.py')
    if not os.path.exists(path):
        print(f'[build] no script for {fid}, skipped')
        continue
    print(f'[build] {fid}')
    mod = importlib.import_module('figures.' + fid)
    mod.build()
