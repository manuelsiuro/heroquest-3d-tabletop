"""One recipe per catalogue entry, a module per batch of the prompt files. A recipe is a function that builds its
model and calls finish(); @recipe gives it the entry's id (src/content/catalogue/)."""

import importlib
import os

from lib.prop import Prop

RECIPES = {}


def recipe(name):
    def deco(fn):
        assert name not in RECIPES, name
        RECIPES[name] = fn
        return fn

    return deco


TILT = (0.0, -0.75, 0.35)  # long things lie across their picture


def item(name, size, parts, turn=TILT, fill=0.95, **kw):
    """A recipe in one line. parts(it) returns gear parts, or adds to the Prop itself."""
    def build():
        it = Prop(name, size=size, turn=turn, fill=fill, **kw)
        it.extend(parts(it) or [])
        it.finish()

    recipe(name)(build)


def made(name, size, turn=(0, 0, 0.35), fill=0.92, **kw):
    """@made('id', size): the function fills the Prop it is given."""
    def deco(fn):
        item(name, size, lambda it: fn(it) and None, turn, fill, **kw)
        return fn
    return deco


def load():
    here = os.path.dirname(os.path.abspath(__file__))
    for f in sorted(os.listdir(here)):
        if f.endswith('.py') and f != '__init__.py':
            importlib.import_module('recipes.' + f[:-3])
    return RECIPES
