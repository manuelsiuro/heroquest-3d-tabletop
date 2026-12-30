# Figures, made in Blender

Every figure (the four heroes, the companion, the Deep Vaults' captive, the lad, the five traders, the villagers of the five lands and the monsters) is a
Blender model built by a Python script. Four things are kept for each:

| File | What it is |
|---|---|
| `figures/<id>.py` | the script that builds the figure |
| `src/<id>.blend` | the result, to open and refine by hand in Blender |
| `previews/<id>.jpg` | five renders: front, three-quarter, back, mid-attack, head |
| `../public/models/<id>.glb` | what the game loads |

The five traders share one script, `figures/traders.py`, eight villagers of Harrow Vale another,
`figures/villagers.py`, and the eight of each other land one more, `figures/<land>_folk.py` (what they wear
and carry in common: `figures/wares.py`). None of them keeps a `.blend` (Odo wears the companion's figure and
Quill the scribe's: `folkFigure` in `src/content/world/folk.ts`). They also have a
portrait, `../public/traders/<id>.webp`: rendered from the unreduced sculpt after the bake
(framed by `PORTRAIT` in the first two scripts, by `portrait=` in the lands') and set on a warm dark ground by the pack step.

## Building

```sh
npm run models              # every figure (about a minute each)
npm run models -- goblin    # only these
```

Needs Blender 5.x. Set `BLENDER` to its path if it is not the macOS app. The build bakes on the CPU,
which gives the same result on every machine; `ASHEN_GPU=1` tries the graphics card (Metal) instead.

Blender writes its export to `blender/out/<id>.glb` (not kept in git), and the pack step turns that
into `public/models/<id>.glb`. Each build also rewrites `src/<id>.blend` (about 3 MB), so rebuild
only the figures you changed before committing.

`npm run models:pack` only re-packs `blender/out/*.glb` (what Blender exported) into `public/models`.
Use it after exporting a hand-edited `.blend`: File → Export → glTF, to `blender/out/<id>.glb`, with
the armature and the mesh selected, animations as NLA tracks.

## How a figure is made

1. **High detail.** The script lays out the body as overlapping balls and limbs. Each `Skin` is fused
   into one surface (voxel remesh) and then carved. Armour, cloth and weapons are separate parts.
2. **Paint.** `paint(colour, kind)` gives each part a miniature painter's recipe: an uneven base coat,
   a dark wash in the recesses, a dry-brushed highlight on the edges, and a grain for the kind
   (cloth, leather, skin, fur, metal, mail, bone, stone, wood, scale).
3. **Game mesh.** Every part is reduced to its share of the triangle budget and joined.
4. **Bake.** Colour, normal, occlusion, roughness, metal and glow are baked from the high-detail
   model into one texture set. The figure is lifted off its base while baking, so feet and hems
   do not print themselves onto the flagstones.
5. **Rig and clips.** A skeleton with the game's bone names; eight clips (`idle`, `walk`, `attack`,
   `shoot`, `cast`, `hit`, `death`, `cheer`) made from the figure's `motion` settings.
6. **Export and pack.** glTF, then WebP textures and mesh compression (`scripts/pack-models.ts`).
   The pack step drops scale keys: the game plays turns and moves of bones only.

## Writing a figure

Coordinates are the game's: **x to the figure's left, y up, z forward**, in board tiles (a human is
about 0.8 tall), feet at y = 0. The base is added underneath.

```python
fig = Figure('goblin', height=0.53, base_r=0.32, tris=8000, motion=dict(attack='thrust', ...))
J = biped(fig, dict(hipY=..., shoulderY=..., armR=(pitch, splay), ...))   # bones + joint positions
plinth(fig, 'monster')                       # 'hero' takes the class colour

body = fig.skin('body', paint('#66752e', 'skin'))
mannequin(body, J, dict(muscle=0.7))         # a whole bare body
fist(body, J, 'R'); open_hand(body, J, 'L')
head(fig, J, skin_material, dict(nose=3.2, ears='bat', eyes='#ffd23a', eye_glow=2.6))

fig.add(blade(...), paint('iron', 'metal'), 'itemR')          # a rigid part on one bone
fig.add(cloak, paint('#5a4a38', 'cloth'), weights=fn)         # cloth: fn(point) -> {bone: weight}
fig.socket('itemL', J['handL'])              # where the casting glow appears
fig.finish()
```

- `lib/kit.py`: shapes (`ball`, `limb`, `tube`, `lathe`, `box`, `plate`, `blade`, `sheet`, `ring`)
  and tools (`subdiv`, `solidify`, `cut`, `keep`, `deform`, `noise_displace`, `inflate`, `crease`, `fuse`,
  `aim` to point a shape built along +y in a direction, `aim_flat` when its turn about it matters too),
  and `curve`, `profile` and `on_path` to read a value or a point off a few given ones.
- `lib/anatomy.py`: `biped`, `mannequin`, `head`, hands, `boot`, cloth weights, `plinth`.
- `lib/mats.py`: `paint`, with `metal` and `glow` for short. `lib/rig.py`: the skeleton and skin weights.
  `lib/anim.py`: the clips. `lib/gamemesh.py`: the reduced, joined and unwrapped game mesh.
  `lib/bake.py`: baking, export, previews.

`detail=` gives a part a bigger share of triangles; `uv=` a bigger share of the texture.

Things the figures taught us:

- **Glow is geometry.** The glow bake reads a part's one emission colour, so runes, veins and eye
  slits are separate thin parts laid on (or sunk into) the surface. Only the colour reaches the
  game, not the strength: choose bright colours.
- **Two skins for two colours.** `mannequin(skin, J, parts=('torso',))` and `parts=('arms',)` on
  two skins dress the trunk and the arms differently.
- **A people is told by three things**: the colour on the rim of their stand (`band`), what their clothes are
  made of (`oilskin`, `linen`, `wool`, `bark` in `wares.py`), and what hangs from them. One big shape each
  (a lens, a parasol, a sledge, a tree) tells them apart from across the table.
- **Keep 12 mm of air** between a moving part and its neighbour (a sleeve and a coat): closer than
  that, the neighbour's dark underside is baked onto it and shows when the part moves.
- **Tiny separate parts vanish** when the mesh is reduced. Join rivets and studs into the plate
  they sit on, or raise their `detail`.
- **Held items.** The stock `cast`, `cheer` and `thrust` clips turn the arm, not the wrist, so an
  upright staff or hammer ends up head-down. Override the clip in `motion['clips']` (see
  `runesmith.py`, `arcanist.py`) or counter-turn `itemR`.
- **A bow** needs its own `shoot` clip and bones for the limbs and string (`ranger.py`); a
  four-legged figure builds its own bones and uses `plan='quad'` (`hound.py`).
- Parts cannot be hidden or animated on their own (a nocked arrow, a flickering flame). A part
  that must keep hanging (the captive's broken chains) gets a bone of its own, which every
  one-shot clip turns back against the arm (`plumb` in `captive.py`).
- The preview frames an upright figure of the given `height`: long weapons and four-legged heads
  can fall outside it.

## Limits the game checks

`npm test` reads every `.glb` (`tests/models.test.ts`):

- the eight clips, the bones the game needs (`root`, `base`, `hips`, `torso`, `head`, `focus`), one
  skeleton and one draw call;
- at most 12,000 triangles and 600 KB (the boss: 15,000 and 800 KB), 17.9 MB for all figures (the
  sixty-four take about 17.7 MB);
- the traders, the villagers and the lad are lighter: 8,400 triangles, 320 KB, textures of 768 and 384 px (`LIGHT_FIGURES`);
- textures: 1024 px for the colour map, 512 px for the others;
- clips that only turn and move bones, with stepped or linear keys (no scale, no spline keys): the
  game plays each clip as an offset from the rest pose;
- no glTF extension beyond mesh compression, quantisation and WebP;
- exactly one file in `public/models` for each id in `FIGURE_IDS`
  (`src/render/models/figureList.ts`), and no other: every file there is downloaded for offline play.

## Adding a figure

1. Write `figures/<id>.py` with a `build()` function.
2. Add the id to `FIGURE_IDS` in `src/render/models/figureList.ts` (`npm run models` passes that
   list to `build.py`).
3. `npm run models -- <id>`, then read `previews/<id>.jpg`. Open
   `/dev/characters.html?only=<id>` (`npm run dev`; Characters in the dev dashboard at `/dev/`)
   to see the clips play (the page lists every hero and monster; the companion is `only=odo`, the
   captive `only=captive`, a trader `only=smith`).
4. Commit the script, the `.blend`, the preview and the packed `.glb` together.

## Item pictures

`items.py` models the plain gear, belt items, trinkets, valuables and trophies with the same kit (`lib/kit.py` shapes, `lib/mats.py`
paint) and renders each alone: Cycles, 96 samples with denoising, a warm key light, a cool fill
and an ember rim, transparent background, 384 px, saved as WebP to `public/items/<id>.webp`.
`SHOW` sets each item's turn and how much of the frame it fills. Run it with `npm run items`
(or `npm run items -- <id> …`); it also saves `src/items.blend` with every item side by side.

Gear and belt items are in `ITEMS` (weapons, armour, and consumables such as the fire flask,
smoke bomb, ember scroll and lantern oil); the rarer belt items, valuables and four trinkets in `DELVE`; `TRINKETS` holds ten small magical keepsakes (buckle,
bloodstone, owl lens, iron knot, cinder ring, gambler's coin, ward sigil, hunter's fang, lantern
shard, quickdraw glove), and `TROPHIES` what slain foes leave for the traders' orders, with the fitting a find is
broken down into, all rendered the same way to the same folder. Glowing parts (liquid fire,
embers, the ward rune) use low emission so they read as orange or blue rather than blowing out to
white. `npm run items -- trinkets` (or `items`, `delve`, `trophies`) renders one list only.

## Catalogue models

`recipes/<batch>.py` builds the catalogue of creatures and finds (see the main README) from shared parts:

| File | What it gives |
|---|---|
| `families/shapes.py` | blades, crystals, cut stones, chains, rivets; `hold()` puts an item's gear in a creature's hand |
| `families/weapons.py`, `hafted.py`, `ranged.py`, `hilts.py` | swords, axes, flails, crossbows and shields; hatchets, maces, clubs, whips and polearms; bows, guns, slings and things to throw; guards and pommels |
| `families/armour.py`, `magic.py`, `trinkets.py`, `stones.py`, `signs.py` | body armour; staves, flasks, scrolls and talismans; orbs, rings, pendants and wands; rune tablets and gems; the signs drawn on seals and runes |
| `families/humanoid.py`, `quadruped.py`, `serpent.py`, `scorpion.py`, `ooze.py`, `dragon.py` | creatures, by body |
| `families/folk.py` | `Folk`: a person put together step by step (body, head, clothes, plate, gear); most creatures start here |
| `families/beast.py`, `creepers.py`, `arachnid.py`, `wings.py` | beasts, frogs and snakes, spiders and insects, membrane and feathered wings |
| `families/heads.py`, `gear.py`, `tomb.py` | muzzles and horns; hats, halos, helmets, vials; bandages and burial gold |
| `lib/prop.py` | `Prop`: an item without a skeleton, and its picture |
| `lib/piece.py` | `Piece`: a piece of scenery at its real size, with parts that move (`pivot`, `move=`) |
| `families/furnish.py` | for `scenery/`: rough stone, planks, bones, skulls, books, candles, logs, moss, black and rusty iron, and `zoned` to paint a part in several colours |
| `lib/plans.py` | clips for the bodies that are not bipeds, quadrupeds or spiders |
| `lib/surface.py` | rays onto a sculpt, grooves, glowing lines laid in them (`inlay`, `veins`), scales |

- `DRAFT=1` in front of the Blender command renders the sculpt only (`out/draft/<id>.jpg`, about 20 s
  against two minutes for a bake). Parts with `detail=0` float off moving limbs there; the bake holds them.
- A paint belongs inside a recipe, never at module level: every recipe starts with an empty scene.
- Creature bakes (`careful` in `lib/bake.py`) fill in the dark spots under scales and tufts, and keep a
  faint glow faint.
- A part added with `detail=0` is only baked: scales, rivets and fur cost no triangles.
- `Folk(upper=…)` does nothing: the recipes that pass a longer upper arm were built and shipped without it, so
  making it work would change those models.
- `ghost()` and `ghost_skin()` make a see-through layer (slime, water, glass), drawn as a second mesh.
