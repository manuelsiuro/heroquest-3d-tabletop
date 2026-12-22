"""One recipe per catalogue entry, a module per batch of the prompt files. A recipe is a function that builds its
model and calls finish(); @recipe gives it the entry's id (src/content/catalogue/)."""

import importlib
import os

RECIPES = {}


def recipe(name):
    def deco(fn):
        assert name not in RECIPES, name
        RECIPES[name] = fn
        return fn

    return deco


def load():
    here = os.path.dirname(os.path.abspath(__file__))
    for f in sorted(os.listdir(here)):
        if f.endswith('.py') and f != '__init__.py':
            importlib.import_module('recipes.' + f[:-3])
    return RECIPES
