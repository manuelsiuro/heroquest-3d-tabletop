# Ashen Vaults

A 3D tabletop adventure (in French: *Les Caveaux de Cendre*).
Four heroes, rune dice, twenty spells in four schools (a hero carries three of each school they know) and five lands, each with
a campaign of its own on a map to travel: Harrow Vale and fallen Varnhold (ten chapters), the Wrack Coast, the Amber Waste, the White
Marches and the Greendeep (eight each), with their villages to talk in, side quests, meetings and ambushes. The rooms are
held by other creatures in each game: 283 to meet, and 255 finds to win, wear and trade with the traders. Beside the campaigns
lie the Deep Vaults: generated floors with their own rooms, locks, treasure, side quests and levels for the heroes. The company gains levels
and talents, grows close by the fire, has finds made to order and wakes relics; every story ends on a choice of the
player's, and can be begun again, harder, in the same land or another. The story is read aloud in every land,
in both languages. A level editor makes whole campaigns of one's own, which the game imports and plays. Two to four players can share a company at home, each on their own screen or
around a TV, and the game plays the heroes nobody takes (see Playing together). In English and French. Nothing is downloaded from an asset
store: the figures are built by Blender scripts kept in this repo, the music was generated with
Stable Audio 3 from prompts kept in this repo (`music/`), the voices with Qwen3-TTS from descriptions in words
(`voice/`), and the dungeon, its textures, the
effects and the sound are made by code at run time.

Play it at **https://manuelsiuro.github.io/heroquest-3d-tabletop/**. It installs as an app
(the Install button on the title screen) and plays offline (see Offline app).

## Run

```sh
npm install        # Node 22.12 or later (22, 24 and 26 are the versions Vitest supports); .npmrc sets legacy-peer-deps
npm run dev        # http://localhost:5291; the dev dashboard is at /dev/, the level editor at /editor/
npm test           # Vitest: engine, content, campaign, balance bot, i18n, storage, models, editor
npm run typecheck  # tsc over all the TypeScript: src, editor, bot, dev, tests, scripts and voice
npm run deadcode   # knip: unused files, exports and dependencies (should list none; its hint about .css is normal)
npm run cycles     # import cycles between modules, and what each folder may import (CI fails on any fault)
npm run fuzz       # a random player: any legal action, game after game (-- road: a random traveller over the lands' maps)
npm run rules:hash # fingerprint of the rules (the bot plays Harrow Vale's ten chapters; compare before and after)
npm run build      # type-check + production build (with the offline service worker)
npm run preview    # serve the production build at http://localhost:5292
npm run lan        # host a table for 2 to 4 players at http://localhost:5320, from the last build (see Playing together)
npm run program    # the same as a program to double-click, for this computer's system (-- windows-x64 …, --zip)
npm run program:check # play a chapter around that program, kill it, start it twice, stop it
npm run icons      # redraw the PNG icons from public/*.svg (needs rsvg-convert)
npm run catalogue  # build the catalogue's missing models with Blender (see Catalogue)
npm run models     # rebuild the figures with Blender, then pack them (see Figures)
npm run models:pack # only pack what Blender exported (see Figures)
npm run items      # re-render the plain items' pictures with Blender (see Figures)
npm run delve:wins # the bot's win rates on generated floors
```

## Layout

| Folder | What it holds |
| --- | --- |
| `src/engine` | The rules: a pure, deterministic reducer `step(state, action) → {state, events}` (`reducer.ts` dispatches; `ctx.ts` is what every rule gets; `combat`, `effects` (spells and belt items), `world` (sight, terrain, steps, Ash Tide changes), `doors` (opening, keys, bashing, seals, secrets, searching), `loot`, `chests` (opening a chest of any kind), `spawn`, `party`, `outcome` (winning, losing, `holdingWin`), `tide` (Ash Tide and event cards), `collapse`, and the Deep Vaults' `growth` (XP and levels), `sidequest`, `foeWays` (the later monsters' ways), `guard` (heroes on guard) hold the rules; their layer order is in `ctx.ts`'s first comment), `clone.ts` (the state copy), `casting.ts` (what each game of a quest draws), `camp/` (what a company does between two quests: `campStep(campaign, action)`, as `step` is for a quest), `gear` (plain gear), `market` and `trade` (buying and selling, at the camp and on the map), `finds/` (finds worn, used, handed over) and `traits/` (the creatures' ways), `devOps.ts` (the dev drawer's cheats, through the same reducer), `queries.ts` and `stats.ts` (read-only questions the UI asks too), `reach.ts` (where a company can walk), `rounds.ts` (the turns), `interact.ts` (the things of a room), seeded RNG, board, line of sight, paths, monster AI, campaign and quest validation. No React, Three.js or DOM. |
| `src/content` | Heroes, monsters (and their ways' numbers, `BEHAVIOUR`), spells, items, treasure cards, events, traps, terrain and Harrow Vale's ten chapters (`quests/<id>.ts`, ASCII maps), `world/` (the five lands: `region.ts` says what one is, `regions/<id>/` holds each, and the files beside them gather all of them; see The five lands), `depth` (how deep a quest plays), `traders`, `chests`, `finds/` and `bestiary/` (the rules of the 255 finds and 283 creatures), `catalogue/` (their names), `companies.json` (the companies a scenario sets out with); the Deep Vaults' numbers (`doors`, `growth`, `sidequests`) and their generator, `delve/` (`spec` sizes, ids, streams and the `DELVE` numbers, `generate`, `roomShapes`, `enemies`, `sidequests`, `loot`, `doors`, `grid` the helpers they share). Every rule number lives here. The texts take theirs from it; the few that say one outright are held to it by `tests/textNumbers.test.ts`. |
| `src/scenario` | Scenarios, what the level editor writes and the game plays: `pack.ts` (the shape of a pack), `parseScenario` and `questSchema` (the checks on a file), `library` (the packs kept in the browser), `bundled` (the fourteen that come with the game, the four other lands' in `bundledLands`), `chapterTexts`, `nextChapter`, `customScenarios` (registers a pack's quests and texts while it is played), `run` (its campaign: company, camp, facts). |
| `src/lib` | `math.ts`: small pure helpers shared by every layer (clamp, easing, seeded random, hashes, value noise); `draw.ts`: weighted picks and shuffles from a seeded stream; `catalogueUrl.ts`: the addresses of the catalogue's files; `words.ts`: a search that forgets accents and capitals. |
| `src/i18n` | `en.ts` defines every key; `fr.ts` must cover all of them (tested). The texts of the four other lands are in `regions/<id>.<en or fr>.ts`, merged into both. `t()`, plurals, keyboard labels. No React: a component follows the language with `useLang` (`src/ui/useLang.ts`). |
| `src/game` | Storage (versioned, never throws: `storage.ts` reads and writes, `saves.ts` the slots, quests, daily vault and scenarios, `tabs.ts` two tabs at once, `transfer.ts` export and import), settings, audio (`audio.ts` plays the effects of `sounds.ts`, one fanfare at a time (`fanfares.ts`), `soundscape.ts` with `ambience/` the synth background, `music.ts` for the generated music loops, `voice.ts` for the texts read aloud). |
| `src/render` | The 3D table: `scene/` (`world.ts` ties together `board` (`boardPlan`, then floor, walls, posts and pieces), `tiles`, `cutaway`, `lights`, `veil`, `camera`, `overlay`, `furnish` (furniture, doors, chests), `figures`, `pieces`, `terrain`, `hazards`, `loot`, environment textures (`environ*`), a setting's own things (`dressing/`), air, fog of war; on big boards `boardChunks` and `chunks` (the board built per chunk), `stream` (far things parked), `batch` (props instanced); the Deep Vaults' `delveDecor`, `keys`, `webs`; an open-air board's land in `outdoors`, `landForms` and `landDress`, and the great scenes of single boards in `setPieces/`), `vale/` (the lands' maps, a recipe each in `vale/lands/`), `biomes.ts` (the ten settings under ground, the twelve open-air ones, eight of them in `lands.ts`, and the room themes), `models/` (figures: `figureAssets.ts` loads and frees them, `gltfRig.ts` plays them, with `rigParts` and `rigShader`; `kit*.ts` and `pieceKit.ts` are the shared parts, materials and cache; `furniture` (with `furnitureMore`), `props` (doors, chests, traps, altars, stairs, torches; `propShell` what both share), `decor` (with `decorMore`), the room pieces, a file each (`barrel`, `chandelier`, `lever`, `statue`, `bridge`, `bonePile`, `ritualCircle`), `furnishPieces` (shrine, portcullis), `terrainPieces` (mine cart, rails, vents), `terrainTiles` the things built from them (`setpieceKit` the textures the set pieces share); `eliteAura` (the elite figures' auras); the Deep Vaults' `doorworks`, `column`, `variants` (monster variants' looks), `captive`), `fx/` (particles and the effect tables), `anim/` (one handler per engine event, `animator.ts` plays them; `mirror.ts` what each event changes in the copy of the state they draw the fog from), `post.ts` (quality tiers), `tasks.ts` (timed per-frame jobs), `canvas.ts`, `geometry.ts`, `glsl.ts` (shared canvas, mesh and shader helpers), `dice3d.ts`, `title.ts` (the menus' backdrop, its parts in `title*.ts`: `titleKit` the shared pieces, `titleVista` the view over the city, made of `titleSky`, `titleCity` and `titleLedge`, `titleHall` the hall of the other menus, `titleFires`…; the menus' own stages in `menu*.ts`). |
| `blender` | The figure pipeline: `lib/` (helpers), `figures/<id>.py` (one script per figure), `src/*.blend` (editable scenes), `previews/*.jpg`. See `blender/README.md`. |
| `public/models` | The packed figures the game loads (`<id>.glb`). |
| `public/bestiary`, `public/relics` | The catalogue's creatures, and its items with their pictures (see Catalogue). |
| `public/scenery` | The modelled furniture, decor, doors and traps (see Scenery). |
| `public/items`, `public/traders`, `public/portraits` | The plain items' pictures, the portraits of the traders and villagers, and the heroes' faces (saved from `/dev/portraits.html` when a hero's model changes). |
| `public/lands` | A picture of each land's map, for the choice of a land. |
| `json` | The 526 prompts the catalogue is modelled from. |
| `music` | The music pipeline: `prompts.json` (one prompt and the chosen seed per track), `generate.py` (runs them in ComfyUI), `loop.py` (makes a seamless loop), `analyze.py`. See `music/README.md`. |
| `public/music` | The loops the game plays (`<setting>.ogg`) and `loops.json` (loop points, take, prompt). |
| `voice` | The voices' pipeline (see Voices): `voices.json` (each voice in words, and who speaks with which), `lines.ts` (which texts are read), `generate.py` and `speech.py` (speak them and check them), `pack.ts` (ships them). |
| `public/voice` | The spoken lines (`<language>/<text key>.ogg`) and `manifest.json`, which names them. |
| `src/ui` | React screens and HUD (see Interface); the chronicle stores translatable references, not strings. `app/` holds what `App.tsx` keeps for the whole session, `screens/game/` the game screen's hooks and pure helpers (play, orders, picking, target modes), `market/` the camp's stalls, `hud/keys.ts` the one key table, `contentText.ts` every rule text built from content numbers. |
| `src/table` | A table of several players (see Playing together): pure rules, without network or clock. `types` (the room, orders, news), `room` (`roomStep`, `hostStep`), `seats`, `votes`, `plays` (which company the table is with), `orders` and `shape` (the checks on what a device sends), `protocol` (the messages, and their version), `desk` (what the host's page is told), `mend` (reads a kept table), `link` (a device's line to the host), `feed` (steps still to be shown). |
| `server` | The host: `host.ts` (HTTP, WebSocket, who sits where), `desk` (the host's page: tables, scenarios, saves in and out), `shelf` (tables on the disk), `people` (names, devices, numbers), `packs` (scenarios), `companions` (the heroes nobody plays), `web` (serves the game), `alone` (one host for a folder of saves), `desktop` (opens the browser, keeps a Mac awake), `main.ts` (the program). |
| `src/dev` | The developer drawer (see Developer tool). Dev server only: the production build drops it. |
| `editor` | The level editor (see Level editor and `editor/README.md`). Not part of the build: what it shares with the game is in `src/scenario`. |
| `bot` | The scripted players of the tests, the balance scripts and the editor's simulator: `bot.ts` plays a quest, `turn.ts` one hero's turn (`goals.ts` where to go, `actions.ts` what to do there, `doors.ts`, `sidequests.ts`), `companion.ts` the turn of a hero no player took at a table of several, `botCamp.ts` trades and dresses between two, `fuzz.ts` takes any legal action and `fuzzRoad.ts` travels a land at random; `kits.json` what companies hold as a campaign goes on. |
| `docs` | `story.md`: Harrow Vale's story, its facts that must not move, the voices, and the words of both languages to use for each thing. `worlds.md`: the four other lands, their stories, and why they are built as they are. `scenery.md`: the list of the scenery. |
| `tests` | Vitest suites; in some, the bot plays Harrow Vale's chapters over many seeds. `regions/`: a suite for each other land; `editor/`: the level editor's. |
| `scripts` | `showquest.ts` (map overlay and validation), `winrates.ts` (balance report), `models.ts` and `pack-models.ts` (figure build), `glbinfo.ts` (what is inside a `.glb`), `items.ts` (the plain items' pictures), `catalogue.ts` (the catalogue's models), `program.ts` and `programCheck.ts` (the program that hosts a table), `dev/cycles.ts` (import cycles, and the layers: its table `MAY` says what each folder may import), `dev/rulesHash.ts` (rules fingerprint, and the generated floors' `delve-gen-*` lines), `dev/delve.ts`, `delveRun.ts`, `delveWins.ts`, `delveBench.ts`, `dailyWins.ts` (generated floors: maps, a run, the bot's win rates, timings, the coming days' vaults), `dev/valeRun.ts` and `dev/valeGold.ts` (the lands: the bot's win rates in side quests and ambushes, a company's gold), `campaignRun.ts` (a land's campaign with one kept company), `dev/companionWins.ts` (quests won by four players, by two and by one with companions), `dev/lanBots.ts`, `lanRun.ts` and `lanSoak.ts` (a table of several: see Playing together), `dev/fuzz.ts` (the random player), `dev/scenerySheet.ts` (one picture of several scenery models), `dev/devServer.ts` (the dev dashboard's back end). |
| `dev` | The dev dashboard (`/dev/` on `npm run dev`, see Dev dashboard): `index.ts` (the dashboard), one page per tool (`characters`, `voices`, `catalogue`, `scenery`, `props`, `setpieces`, `environments`, `vale` (the lands' maps), `fx`, `dice`, `title`, `portraits`, `spells`, `audio`, `music`, `table` (a table of several), `checks`), `sceneHash.ts` (scene fingerprint), `uiSweep.ts` (layout check: `uiStory.ts` its looks at a company far into the story, `uiSteps.ts` how it walks, `uiAudit.ts` what it finds), `stage.ts` (the 3D stage the previews share) and `kit/` (the tool list, the look and controls, what the two galleries share, the checks). Not part of the build. |

The folders are layers, and each imports only from those it may (types too); `npm run cycles` fails on
any other import:

| Folder | May import |
| --- | --- |
| `src/lib` | nothing |
| `src/engine`, `src/content` | `lib` and each other: the rules and their numbers are one layer |
| `src/i18n` | `lib`, `content` |
| `src/scenario` | the rules, `i18n` |
| `src/game` | the rules, `i18n`, `scenario` |
| `src/table` | the rules, `i18n`, `scenario`, `game` (and the chronicle's words, `ui/chronicle.ts` and `ui/text.ts`) |
| `src/render` | the rules, `i18n` |
| `src/ui` | all of `src` |
| `src/dev` | all of `src` but `scenario` and `table` |
| `bot` | the rules, `table` |
| `server` | the rules, `scenario`, `game`, `table`, `bot` |
| `editor/core` | the rules, `i18n`, `scenario` (and `render/biomes.ts`, a table of colours) |
| `editor/runtime` | the rules, `i18n`, `scenario`, `bot`, `editor/core` |

`editor/ui` may import any of them. The game never imports from `editor` or `bot`. When two layers need the same thing, it goes in the lower
one. A new folder needs its row in `MAY` (`scripts/dev/cycles.ts`), or `npm run cycles` fails.
The same script holds the folders under the interface to their packages (`PACKAGES`: no React nor three.js in the rules) and sees
that the host, the bots and the tables load no component and no 3D, even through another module (`WITHOUT_PAGE`).

## Where to add things

Most features are a row in a table: TypeScript then lists every other table that needs a row
too (they are `Record`s keyed by the same id), and the tests check the texts and the quests.

| To add | Rules | 3D and text |
| --- | --- | --- |
| A spell | `SPELLS` (its mana cost too), `SPELL_NUMBERS` (`content/spells.ts`), its effect in `SPELL_EFFECTS` (`engine/effects.ts`), what it may be aimed at in `spellTargets` (`engine/spells.ts`) | `SPELL_FX` (`render/fx/spellTable.ts`), its picture `public/spells/<id>.webp` (`dev/renderSpells.py`), `spell.<id>.*` in `i18n/en.ts` and `fr.ts`, its number in `spellDesc` (`ui/contentText.ts`), its row in the drawer (`dev/spells.ts`) |
| A belt item | `ITEMS`, `BELT_NUMBERS` (`content/items.ts`), `BELT_EFFECTS` (`engine/effects.ts`) | `BELT_UI` (`ui/contentText.ts`), whose `numbers` fill the `{placeholders}` of its texts; `ITEM_MODELS` (`render/scene/loot.ts`), texts |
| A monster | `MONSTER_TYPES` (`engine/types.ts`), `MONSTERS` (`content/monsters.ts`); a way of its own is a flag there (`rises`, `lurks`, `pack`, `ritual`) read by the engine (`ai.ts`, `combat.ts`, `state.ts`), its numbers in `BEHAVIOUR` (`content/monsters.ts`) | a figure (see Figures), `monster.<id>.*` texts, a `MONSTER_SHOT` row (`render/anim/combat.ts`) if it shoots (else ash darts); Help shows the flags' rules |
| A dungeon event card | `EVENT_CARDS` (at the end: saves index it), its numbers in `EVENTS`, its play in `PLAY` (`engine/tide.ts`) | `event.<id>` and `.desc` texts with `{n}` placeholders, filled from `EVENT_NUMBERS` (`ui/contentText.ts`; a test fails on a missing one) |
| A usable find's look | `LOOKS` (`render/fx/findLooks.ts`: its tint, any step that shows something else) | a new kind of step: `STEP_LOOKS`, same file; a new effect: `ItemFx` (`render/types.ts`) and `ITEM_FX` (`render/fx/items.ts`), a new sound in `game/sounds.ts`; try it on `/dev/fx.html` (Items) |
| A trap | `TRAPS` (`content/traps.ts`), what is its own in `engine/trapWays.ts` | `TRAP_FX` (`render/fx/traps.ts`), its model in `createTrap` (`render/models/props.ts`), `TRAP_CATALOG` (`editor/core/catalog.ts`), texts |
| A terrain | `TERRAINS` (`engine/types.ts`), `TERRAIN_RULES` (`content/terrain.ts`) | `TERRAIN_LOOKS` (`render/scene/terrain.ts`) and `LAYERS` (`render/models/terrainTiles.ts`), the phone's flat board (`ui/lan/pad/flatBoard.ts`), the editor's `TERRAIN_CATALOG` and letter (`editor/core/catalog.ts`, `codec.ts`), its letter in `scripts/showquest.ts`, texts |
| A room piece (barrel, lever…) | `PIECE_TYPES`, `content/pieces.ts`, its use in `INTERACT` (`engine/interact.ts`) and `interactTargets` (`engine/queries.ts`, which gives its kind and tiles) | `PIECES` (`render/scene/pieces.ts`), its button in `USE_OF` and `USE_ICON` (`ui/hud/heroButtons.ts`), `act.<kind>` texts |
| Furniture or decor | the quest's `furniture` list | `FURNITURE` (`render/models/furniture.ts`), `DECOR` (`render/models/decor.ts`) |
| A quest setting | `BIOMES`, and `OPEN_AIR` for one under the sky (`engine/types.ts`), its event cards (`content/events.ts`) | `BIOME_DEFS`, `ROOM_THEMES`, `BUILDINGS` (`render/biomes.ts`; an open one of the four other lands in `render/lands.ts`), `OUTSIDES` (`render/scene/dressing.ts`), `GLYPHS` (`render/menuMapSheet.ts`), `PRESETS` (`game/ambience/presets.ts`), a music loop, `BIOME_CATALOG` (`editor/core/catalog.ts`) |
| A delve floor size or theme | `DELVE_SIZES` (`content/delve/spec.ts`), the biome, theme, furniture and monster tables in `content/delve/generate.ts`; `npx tsx scripts/dev/delve.ts <size> [floors] [seeds] --map` checks it, `scripts/dev/delveWins.ts` gives the bot's win rate | `delve.size.<id>` and `.desc` texts |
| A delve room shape | `ROOM_SHAPES` (`engine/types.ts`), its mask, size and weights in `content/delve/roomShapes.ts` (tested in `tests/roomShapes.test.ts`) | its colour in the drawer (`dev/roomsSection.tsx`) |
| Delve-only furniture or decor | `FurnitureType`, the theme rows of `FURNITURE_OF` (`content/delve/generate.ts`) | `models/furnitureMore.ts` or `models/decorMore.ts`, listed in `FURNITURE` or `DECOR`'s delve part, and `scene/delveDecor.ts` for decor by room theme |
| Delve doors (locks, seals, secrets) | how many a floor tries for in `DOOR_WORKS` (`content/delve/doors.ts`), rule numbers in `DOORS` (`content/doors.ts`), rules in `engine/doors.ts`; a key colour in `KEY_COLORS` (`engine/types.ts`) | `render/models/doorworks.ts`, `render/anim/doors.ts`, `key.<colour>` texts |
| A delve chest kind or a loot table | `CHEST_KINDS` (`engine/types.ts`), `CHEST_LOOT`, `CHEST_KINDS_OF` and the depth tables (`content/chests.ts`), its opening in `engine/chests.ts` | `render/models/treasure.ts`, `log.open.<kind>` texts |
| A rarer belt item or a valuable | as any belt item, and `RARE_BELT_ITEMS` (`content/items.ts`); `VALUABLE_GOLD` (`content/chests.ts`) | `RARE_ITEM_MODELS` (`render/models/treasure.ts`), a picture in `blender/items.py`'s `DELVE` list, texts |
| A depths monster or a variant | a `MONSTERS` row with `deep: true` (and `base` for a variant that wears another kind's figure), its rule in `engine/foeWays.ts` (and, if it moves someone, its landing in `eventful` there), its chances in `content/delve/upgrades.ts`; a champion kind in `championTypes` (`content/sidequests.ts`, never one that rises) | a figure, or a `VARIANT_LOOKS` row (`render/models/variants.ts`) for a variant; `monster.<id>.*` texts |
| A side quest kind | `SIDEQUEST_KINDS` (`engine/types.ts`), its placing in `PLACE` (`content/delve/sidequests.ts`), its numbers, reward and XP in `content/sidequests.ts`, its rules in `engine/sidequest.ts` (and its tile in `sidequestSpot`), its checks in `checkSidequests` (`engine/validate.ts`), the bot's way to it in `sideGoal` and `tour` (`bot/goals.ts`) | `ui/sidequests.ts`, `render/anim/sidequest.ts`, `side.<kind>.*` texts |
| Experience, a level or a talent | every number in `content/growth.ts` (`XP`, `XP_FOR_LEVEL`, `CAMPAIGN`, `TALENT_PATHS`, `TALENT`, `FOE_MATCH`); a new reason in `XpReason` (`engine/types.ts`) and a `gainXp` call where it happens | `talent.<id>.*` and `path.<id>.*` texts, `TALENT_ICON` (`ui/camp/Talents.tsx`), `ui/camp/LevelUp.tsx`, `ui/hud/Growth.tsx`; what the level-up screen suggests, and the bot takes, in `ADVICE` (`content/growth.ts`) |
| A chapter | Harrow Vale's: `content/quests/<id>.ts`, listed in `chapters` (`content/world/regions/vale/index.ts`); another land's: `chapters.ts` of its folder. `habitats`: whose creatures its rooms draw each game; `fixed: true` on a monster keeps it; `lair` on a named boss is where its second act begins (it goes to ground and comes up there; text `<name>.lair`). `prize`: a find, a rune or `'random'`. `traders`: who stands on the map, and where. `depth` only if its order does not give the right one (`content/depth.ts`). `npx tsx scripts/showquest.ts <id>` checks it | a spot on the war table (`SITES` in `render/menuStages.ts` for Harrow Vale, tested; the other lands' is the place on their map), `quest.<id>.*` texts, `result.<id>.spoken` (what the victory leads to, on the results screen) and, if its boss speaks, `foe.<id>.line`; its place in the story: `docs/story.md` |
| A land | see A new land, step by step | |
| A place in a land | its id in the land's `ids.ts`, `PLACES` (`story` for a chapter of the campaign), what it offers once won (`deed`, `again`) and its roads in `TRACKS` (`places.ts` of the land; the numbers of all the lands: `VALE` in `content/world/places.ts`); its quest in the land's `quests.ts` | its small model on the map (`furnish` in the land's recipe, `render/vale/lands/`), `place.<id>.*` and `quest.<land>.<id>.*` texts |
| A card or a line of the epilogue | `EPILOGUE` (`content/ending.ts`; the other lands': `ending.ts` of theirs): its place and hour, whose face, and its lines with the facts they need (the first match is told; the last of a card's first list needs none) | `epilogue.<card>` and `epilogue.<card>.<line>` texts |
| A kind of ambush, or a ground for one | `WILD_KINDS` (`content/world/ids.ts`: a new one changes what every seed asks), its entry in `STAGE` and its numbers (`content/world/wild.ts`); a ground in `LAYOUTS` (`content/world/wildGround.ts`); a board that changes needs `WILD_GEN` raised (`ids.ts`) | `quest.wild.<kind>.*` texts (`writtenText`, `ui/text.ts`) |
| An objective | `Objective`, `OBJECTIVE_NEEDS_EXIT` (`engine/types.ts`), how it is won (`engine/outcome.ts`), who may leave by the exit (`mayLeave`, `engine/queries.ts`), its checks (`engine/validate.ts`), the bot's way (`mainGoal`, `bot/goals.ts`), the editor's `OBJECTIVES` (`questSchema.ts`) and `OBJECTIVE_CATALOG` (`catalog.ts`) | `objectiveProgress` (`ui/objective.ts`), `objective.<kind>` texts |
| A villager, or something they say | the land's `ids.ts` and `TALKS` (`talks.ts` of the land, with the helpers of `content/world/talkKit.ts`: lines, answers, the facts they need and give, and `hero` for an answer only one hero can give), or a quest's own `talks`, which stand in for them there (`talksOf`, `engine/talk.ts`), where they stand in the quest's `folk` (with `when`, only once those quests are won; in a scenario, any fact of the chapters before), their village in `folkHome`; an errand of words alone, its steps in `ERRANDS` | a figure (`blender/figures/villagers.py` or `<land>_folk.py`, `LIGHT_FIGURES`; or one already met, `folkFigure`) and its portrait in `public/traders`, `folk.<id>.*` and `talk.<id>.*` texts (an answer given in many places: `talk.any.*`), `errand.<id>`; `tests/story.test.ts` plays Harrow Vale's whole story, `tests/regions/<land>.test.ts` the others' |
| Something done in a land that is felt in a chapter, or a chapter's small puzzle | a row in `ECHOES` (`echoes.ts` of the land; once shipped, only add to the end of its lists), and in `TALES` | `echo.<id>`, `tale.echo.<id>`; `tests/echoes.test.ts` and the lands' suites check every mix of them |
| A line of the logbook | for a fact, a row in `TALES`; for something told that points to a place, one in `LEADS` (both in the land's `log.ts`); a promise needs none | `tale.<fact>`, `lead.<id>`, and `todo.<fact>` for a step of `ERRANDS`; `tests/logbook.test.ts` fails for a fact with no line |
| A talk by the campfire | `FIRESIDE` (`content/fireside.ts`): its lines, the facts some need, the player's choice; what brings two heroes closer and what a rank gives, in `BOND` (`content/bonds.ts`) | `fire.<pair>.<rank>.*` texts in both languages; `tests/bonds.test.ts` walks every way through every talk |
| A scene on the road | `ROAD` (`content/road.ts`): two options, their price, odds and effects | its picture in `SCENES` (`ui/camp/RoadArt.tsx`), `road.<id>.*` texts |
| A boss's great move | `MOVES`, and the boss's two acts in `BOSS_ACTS` (`content/bosses.ts`); tiles of a new shape, a `Mark` (`content/bestiary/traits.ts`) and its row in `engine/traits/omens.ts` | an `omen.mark.<kind>` text for a new shape; its name in both languages is in its `MOVES` row (read as `sig.<id>`); the boss's `<name>.phase` line; the level editor lists it by itself |
| An oath | `OATH_IDS`, `OATHS` (`content/reckoning.ts`), its effect where the rule lives | `oath.<id>` and `.desc` texts |
| A blessing | `BLESSING_IDS`, `BLESSING`, `BLESSING_N` (`content/blessings.ts`), its effect where the rule lives | `blessing.<id>` and `.desc` texts |
| A deed | `DEEDS` (`content/deeds.ts`): a test on what the quest and the book hold | `DEED_ICON` (`ui/camp/deedIcons.ts`), `deed.<id>` and `.desc` texts |
| A moment heroes speak at | | `BARKS` and `barkMoment` (`ui/barks.ts`), `bark.<moment>.<class>.<n>` texts |
| A trader | `TRADER_IDS`, `TRADERS` (`content/traders.ts`): the goods they deal in, what they always sell, how many finds, services at the camp | `trader.<id>.*` texts, a figure (see Figures; `blender/figures/traders.py`, `LIGHT_FIGURES`) and its portrait in `public/traders` |
| A trophy | `TROPHY_IDS`, `trophyOf` (`content/trophies.ts`): which foes leave it | its picture (`TROPHIES` in `blender/items.py`, `npm run items -- trophies`), `trophy.<id>*` texts |
| An order | `ORDERS` (`content/orders.ts`): a worn find, its trader, the chapter that opens it and its trophies; a better grade opens later (tested) | nothing: it reads the find's own texts |
| A find | `FINDS` (`content/finds/finds.ts`): worn, used, gem or rune; no two alike (tested). What powers there are: `content/finds/powers.ts` | its row in `content/catalogue` and its recipe (see Catalogue); its rule text is made from its numbers. Its tier is the grade the player sees (`content/finds/grades.ts`) |
| A relic | `RELICS` (`content/finds/legends.ts`), in its land's list: its quest, who tells of it, its deed, what it wakes | the find in a chest or as the prize of that quest; `legend.`, `tale.woke.`, `lead.relic.`, `talk.<teller>.relic.` texts; a new kind of deed: `DEED_KINDS`, `engine/finds/deeds.ts`, `relic.deed.*` |
| A set | `SETS` (`content/finds/sets.ts`): two or three finds, each in one set only; `shared`: worn between the company | `set.<id>.name` |
| A catalogue creature | its numbers and traits in `content/bestiary/creatures.ts`, and one home in `habitats.ts`: a habitat, `NAMED` or `LORDS` | its row in `content/catalogue` and its recipe (see Catalogue) |
| An engine event's animation | the event in `engine/types.ts` | a handler in `render/anim/*.ts` (gathered by `render/animator.ts`); what it changes in the animator's copy of the state (fog, sightings) in `MIRROR` (`render/anim/mirror.ts`, `null` for nothing; `tests/animMirror.test.ts` checks it against the rules), applied by `cx.mirror(e)` where the change shows |
| A key or a target mode | | `ui/hud/keys.ts`, `MODES` (`ui/screens/game/modes.ts`) |
| A dev tool page or a check | | a page in `dev/` built with `dev/kit/page.ts`, listed in `TOOLS` (`dev/kit/tools.ts`); a check in `CHECKS` (`dev/kit/checks.ts`), and an npm script one also in `SERVER_CHECKS` (`scripts/dev/devServer.ts`) |

Shared helpers come first: `lib/math.ts` for numbers and noise, `render/canvas.ts`,
`render/geometry.ts` and `render/glsl.ts` for textures, meshes and shader chunks,
`render/models/kit*.ts` for model parts. Before merging, `npm run typecheck`, `npm test`,
`npm run deadcode` and `npm run cycles` should all be clean: the dev dashboard's Checks page
runs them all, with the fingerprints that prove a clean-up changed nothing.

## Figures

The sixty-four figures (four heroes, the companion, the captive, the lad, twelve monsters, the five
traders and forty villagers) are built in Blender 5.2
by Python scripts, so they can be rebuilt from nothing or refined by hand.
`src/render/models/figureList.ts` lists them, and a test checks that `public/models` holds
exactly one model for each.

- `npm run models` rebuilds all of them; `npm run models -- goblin orc` rebuilds some. It
  runs Blender without its window (`$BLENDER`, or the macOS app path by default), then packs
  the result (WebP textures, meshopt) into `public/models`. One figure takes about a minute.
- To refine one by hand, open `blender/src/<id>.blend`, edit, export a `.glb` to
  `blender/out/<id>.glb`, then run `npm run models:pack`. A later `npm run models` for that
  figure overwrites hand edits, so save hand-made scenes under another name.
- `tests/models.test.ts` checks each file: the eight clips (`idle`, `walk`, `attack`,
  `shoot`, `cast`, `hit`, `death`, `cheer`), the bones the game needs, one draw call, the
  triangle and size budgets (`src/render/models/figureList.ts`), texture sizes, and that
  the file only needs what the loader can decode. `blender/README.md` lists the limits.
- In the game, a quest's figures are loaded before it starts
  (`src/ui/components/FigureGate.tsx`). If a download fails, or takes more than 30 seconds,
  the player gets a panel with Back and Try again.
- `src/render/models/gltfRig.ts` turns a loaded model into a figure on the board: it plays
  the clips and adds the hit flash, the highlight ring, the contact shadow, the boss aura
  and the ash dissolve; the setting's stage light, the rim of the base (the hero's colour; red
  and notched for a foe), and the drive and knock-back of a blow. Each model's
  blow, shot and cast land when its own clip's fastest stroke arrives (`beatOf` in `models/motion.ts`,
  measured as it loads; handlers wait for it with `cx.strike`). Figures off screen are not drawn.
- A new figure needs its id in `FIGURE_IDS` (`src/render/models/figureList.ts`, which
  `npm run models` passes to Blender), a script in `blender/figures/`, and its place in the
  rules (`HeroClass` or `MonsterType` in `src/engine/types.ts`, then `src/content`).
- Each rebuild rewrites `blender/src/<id>.blend` (about 3 MB), so rebuild only the figures
  you changed before committing.

The plain gear, belt items, trinkets, valuables and trophies have pictures too (51), rendered by `blender/items.py`: each item is
modelled with the figure kit, painted with the same materials, and rendered with Cycles to a
384 px WebP with a transparent background (`public/items/<id>.webp`, about 440 KB for all).
`npm run items` renders all of them in a few seconds, `npm run items -- helm buckler` some, `-- trophies` the trophies and the fitting;
`blender/src/items.blend` keeps every item side by side for hand edits. A test checks that
each of them has its picture.

## Catalogue

The 255 finds and 283 creatures of the lands and the Deep Vaults, in 526 models. `json/` holds 526
prompts, whose list of names comes from Dungeon Crawl Stone Soup 0.35 (crawl.develz.org); the
models, and the names players will see, are original.

- `src/content/catalogue/` has one row per find and creature (id, family, tier, EN and FR names) and the size
  limits. The twelve relics of the four other lands have no model of their own: `as` names the find they look like. `dev/catalogueSource.ts` says which prompt each one answers: it stays out of the build.
- `blender/recipes/` has one short recipe per model, made from the builders in `blender/families/`.
- `npm run catalogue` builds the entries that have no model yet, `npm run catalogue -- <id>` some
  of them, `-- --all` every one. An item takes a few seconds, a creature one to two minutes; three
  run at once. No `.blend` is kept: to change a model, change its recipe.
- The dev dashboard's Catalogue page shows all 526, plays the clips, and keeps Good / Redo marks.
- `tests/catalogue.test.ts` checks the links, the names and every file.
- `catalogueUrl` (`src/lib/catalogueUrl.ts`) gives a file's address, with a hash of its content in
  a build, so a rebuilt model is fetched again. A game loads only the creatures it has (`gameFigures`), and those the
  next one does not use are freed (`forgetCreatures`, `models/figureAssets.ts`, from `FigureGate`).

## Scenery

Modelled things to furnish the dungeon with: 380 models, and 8 grounds drawn in code. `docs/scenery.md` lists them all
(name, size, where it belongs, description); the table is `src/content/scenery/`, the files are in `public/scenery/`.
Every campaign and the Deep Vaults have them, and the level editor can place them.

- **Looks.** `src/content/delve/looks.ts` dresses a floor once it is laid out: furniture, doors and traps get a look, rooms get a few
  more pieces, and the floor, the walls and the ceiling some decor. A look never changes a rule. A piece seen on the floor is
  drawn again far less often, and a floor uses 50 different models at most, 68 on a large one (about 2 MB of graphics memory each).
- **The other lands' boards** have theirs in `decor.ts` of each land: things for the eye alone, laid into the quests when the tables are made
  (`content/world/decor.ts`).
- **Harrow Vale's ten chapters** have looks as content too, in `src/content/quests/looks.ts` (laid over each quest by `dressing.ts`): change them by hand,
  or draw a quest again with `npx tsx scripts/dev/dressQuests.ts <quest>=<draw>`. The script keeps clear what the vale's
  echoes (`regions/vale/echoes.ts`) may put on the board.
- **A written quest whose board changes** needs `QUEST_GEN` raised (`src/content/quests/index.ts`): a quest under way on the old
  board is dropped, its campaign is kept. `npx tsx scripts/winrates.ts` says what the change did to the balance.
- **Traps, tools and grounds with rules** (10, 14 and 8) are written into the quests' files; on generated floors `src/content/delve/hazards.ts` places them. Their rules are in
  `src/engine/trapWays.ts` and `tools.ts`; their numbers and texts are on the game's Help page.
- Only the models a floor needs are loaded; a model that does not come leaves the plain look in its place.

- `blender/scenery/` has one recipe per piece, on `Piece` (`blender/lib/piece.py`): real size, in tiles.
- `npm run catalogue -- --scenery` builds the ones in `SCENERY_MODELS` that have no model, `-- --scenery <id>` some.
- `createScenery` (`src/render/models/scenery.ts`) loads one; its table `LIVELY` (`models/sceneryLife/`) says what moves, burns and shines; a test holds it to the `move_…` parts of the models.
  A door's light shines on the board as a torch's does; a secret door's only once it is found.
- The dev dashboard's Scenery page shows the whole list, a piece in a room, beside a hero or in the dark, and keeps
  Good / Redo marks. `tests/scenery.test.ts` checks the list and every file.

## Settings and rooms

Each quest has a `biome` (`src/engine/types.ts`), described in `src/render/biomes.ts`: its
stone and rock colours, fog, light colours, what drifts in the air, and how worn it is.
Each room theme has its own paving and wall style (`environFloors.ts` and `environWalls.ts` in `src/render/scene`); a wall
between two rooms shows each room its own side. Paving has four variants per pattern, and
floor marks (cracks, moss, soot, straw…) are scattered by the quest's seed, so a quest
always looks the same. The low quality tier leaves out marks, water and air.

On Automatic quality, a frame-rate governor (`FpsGovernor`, `src/render/post.ts`) steps the
tier down when the game runs slow and back up when it has room. A change mid-quest reaches
every part that has a tier: board, terrain, room pieces, effects, smoke and the belt items
lying on the board (`setQuality` on each). Reduce motion stills the air and the ash, makes
camera moves instant without shake or slow motion, and halves every particle effect: one
density in `src/render/fx/fx.ts` (the tier's share, halved) counts every burst, stream and
trail.

What is not explored lies under a veil (`src/render/scene/veil.ts`): dim rock or ruin and drifting mist
in the setting's colours, a picture made from the view ray alone, so nothing of the layout shows in it.
The fog of war paints it over hidden tiles and a backdrop fills the rest of the screen; in the open air
unexplored land lies under haze instead.

Walls between the camera and the party sink to a knee-high stub (the cutaway shader in
`src/render/scene/cutaway.ts`; `cutFactor()` there gives the same factor on the CPU), and as far back as the acting hero stands (`behindTarget`), so a corridor's near wall never hides them; a Deep Vaults carved
column in that band fades to see-through instead of sinking (`columnFade` in
`src/render/scene/cutaway.ts`, see below). What stands in or on
a wall follows it in `Furnishings.updateWallHung()` (`scene/furnish.ts`, called each frame by World): torches and wall decor shrink away, and doors
are cut a little above the stub (a secret one level with it); steles, dead trees and other tall things beyond the floor shrink (`bow`, `scene/cutaway.ts`), and tall furniture in front of the party fades above its foot (`tallFade`). A doorway's stone frame is the end of its walls, so no wall post
is built at its sides (it would poke through the frame's head), and an open door stops at 85°
so its leaf stays clear of a side wall that starts at the jamb.

## Interface

The interface is forged iron and embers, drawn without image files.
`src/ui/forge/textures.ts` paints the iron, parchment and ember-crack tiles on canvases at
start-up, and `frames.ts` draws the riveted frames as nine-slice SVGs; both are handed to
CSS as custom properties. `forge.css` holds the classes (`f-panel`, `f-btn`, `f-socket`,
`f-choice`, `f-sheet` for parchment, `f-menu-item`…) and `icons.tsx` the icons. Headings are
in Cinzel and text in Alegreya (both OFL, bundled).

The menus are staged in one 3D scene (`src/render/title.ts` with `menuStages.ts`), kept alive
between the title, company, campaign, camp and results screens. It has two places:

- the view over dead Varnhold for the title and the screens opened from it (`titleVista.ts`): the
  city on its crag under the moon (`titleSky`, `titleCity`), the company at its campfire in front
  (`titleLedge`);
- the hall (`titleHall.ts`), built the first time it is needed: the four heroes on plinths for the
  company and the camp's traders (the chosen hero steps into the light; they cheer a victory), and
  a candlelit war table for the campaign, with a map of the descent under Varnhold, or of the other land.

Between the two the picture fades through dark; inside the hall the camera glides from stage to
stage. Screens ask for a stage through `src/ui/stage/menuStage.ts`; on phones held upright the
scene sits above the panels.

The title menu (`ui/screens/Title.tsx`, the `title-*` classes of `forge.css`) has one main button:
begin, the campaign, or the quest under way. Over it stand the saved companies, up to six (`SaveSlots`), each with its land and how
far it is; the map entry and the line under the title go by the land of the chosen one. Without a campaign the map, the Deep Vaults and
Today's vault are greyed with a lock; a press points at the button that begins one.

A new campaign begins with its land (`ui/screens/Lands.tsx`): five pictures, the chosen one open with its story and its travel
rule, and under them the slot the company is kept in. It goes to a free one by itself (`freeSlot`, `ui/slots.ts`), and over another
company only if the player says so. Then come the company (`PartySetup.tsx`) and the opening's pages; Harrow Vale's
campaign starts at the camp, the others on their map. The emblem, colour and picture of each land are in `ui/lands.ts`; a text that says something else
outside Harrow Vale has a second key ending in `.away` (`landKey`, `i18n/index.ts`).

In a quest, the HUD pieces publish their measured heights as CSS variables so the others can
stay clear of them: `--topbar-h` (the top bar, whose title and objective may take two lines),
`--actionbar-h` (the whole action bar, spell list included) and `--toolbar-h` (the row of
actions alone). The hero cards, chronicle and tutorial tip sit below `--topbar-h`; the dice
tray and messages sit above `--actionbar-h`; the spell list and the tip measure against
`--toolbar-h`, as a height that includes themselves would loop.
On a phone held sideways (a short screen, 520px or less) the hero cards shrink to the portrait,
a Body bar (and a delve hero's XP bar), the level and the keys or boons the hero carries; in
their column the portrait size comes from the height left under `--topbar-h`, so the four
cards always fit (780×360 and 740×360, with a two-line title or side quest marks).
Buttons wrap a label that does not fit rather than letting it spill out of the frame.
There the actions stand in one row and the tutorial tip moves up under the title. Hover looks
apply only where a pointer can hover (`data-hover` on the page, set in `textures.ts`).

An action that cannot be done now is greyed but still takes a press, and a message says why. One button is lit, the
next step (`nextStep`, `ui/hud/heroButtons.ts`).
Undo stands in the place of Roll, so the other actions never move. While the foes play, the
bar says so. A question over the bar (`ConfirmBar.tsx`, marked `data-ask`) leaves the board its
keys (`inFieldOrModal`, `ui/components/hooks.ts`): Enter takes the answer in focus, Escape says no. Every other screen
leaves all its keys to whatever dialog is open (`inFieldOrDialog`). The chronicle is as tall as what it holds.
It starts open only from 1536px wide: on narrower windows it would cover the board. A tap the board
has no answer for says why (`whyNothing` in `screens/game/pick.ts`: no foe in reach, too far). A
found trap between the hero and the tile tapped is named, with who can disarm it (`trapInWay`, `engine/travel.ts`). A
dialog opened by a key closes on the same key (`closeKey` of `Modal`: M the map, I the bag).

A tap on the exit (`exitPick`, same file) sends out the hero whose leaving ends the quest: the one who carries the
relic or leads the captive, whoever has the turn. With foes in sight only the acting hero can go. When nobody
can end the quest there, a message says what is missing (`hud.exit.*`).

A finger has no hover, so its first tap on a foe opens the odds with a Strike button, and a second tap strikes
(`strike` in `screens/game/usePicking.ts`, switch `strikeConfirm`). A mouse strikes at once; spells keep their own two steps.

A tip opened by a finger stands beside what it tells of, clear of the panels (`placeTip.ts`), and says why
the tap did nothing; on a phone on its side the tutorial tip makes room for it.

The view keeps the acting hero in sight, clear of the panels (`useFollowHero`). When the next thing
to do is off screen, a small pointer at the edge shows where (`src/ui/hud/GoalPointer.tsx`); a tap moves
the view there. `nextSpot` in `screens/game/goal.ts` chooses it, only from what the company has found:
the goal once seen, else the nearest closed door, else the edge of the explored ground. There is none in
a fight, in a village or during a question.

In a village every person has a name plate (`src/ui/hud/FolkNames.tsx`), with a mark (shape and colour) while they hold
something not yet heard: a reward, work or news (`unheardFrom`, `engine/talk.ts`). The level map shows the same names and marks.

The root font size grows with the window from about 1536×864, up to 26px (`src/index.css`), and the
whole interface with it. So sizes in `src/ui` are in rem: `rem(px)` in `src/ui/forge/rem.ts` for a
size drawn at 16px, `uiScale()` where code measures in pixels. The Text size setting multiplies it (`--text-scale`).
A framed box under about 40px takes `is-small` (a picture's socket, `frameOf`): the usual frame would cover what it holds.

Stats have one engraved glyph and one colour each (`src/ui/forge/stats.tsx`: Body a heart,
Mind a rune, Attack crossed swords, Defence a shield, Speed boots, Ranged a bow, Gold a
coin), used on the company screen, at the traders, in How to play and in the inventory.
Tapping the selected hero's card again (or the bag in the top bar, or the I key) opens that
hero's inventory (`src/ui/hud/Inventory.tsx`): the hero's gold at the top, Body and Mind,
each fighting stat with where its dice come from (`heroStatParts` in
`src/engine/queries.ts`, tested to add up to the rules' own numbers), the gear worn, the
finds in their places (weapon, armour, off hand, garb, ring, amulet, talisman, gem, rune), the
trinket, the belt, the bags, spells, relic and active effects. A trinket bonus that only counts in some
fights (against a foe at full Body, against arrows) is listed under its stat but left out of
the total. On a hero's turn, belt
items and finds are used from there, finds put on or taken off, and handed to another
hero (`src/ui/hud/Finds.tsx`). On a phone all that is worn and carried stands in one grid of pictures, and
a tap tells of one, with its buttons, at the foot of the dialog (`src/ui/hud/PackGrid.tsx`). Plain gear is bought and sold with the traders.

The top bar also carries the Ash Tide gauge (`src/ui/hud/TideGauge.tsx`; the round medal
shows from 640 px up), and while a hall collapses a red strip under it gives the distance to
the exit. The round's event card shows in `EventCard.tsx`. On desktop, hovering a tile tells
its terrain, a seen foe (Body, elite trait, its ways) or a thing to use. Phones have no hover,
so every danger that matters (cracks, falling stones, terrain) is also drawn on the board.

How to play (`ui/screens/Help.tsx`) is short pages, listed in `ui/screens/help/pages.tsx`, with the long lists folded and a
search over all of it, in either language, accents or not. A new rule goes on the page it belongs to; `tests/help.test.ts`
keeps the pages short.

## Loot, the belt and finds

Slain monsters drop loot on their tile (`src/content/loot.ts`: a chance per monster, gold
by its Body, sometimes a consumable; after a few empty kills the next one always drops).
A hero gathers a pile by walking over it; whatever is still on the floor at victory goes to
the nearest hero. The treasure deck (`src/content/treasure.ts`) has few blank cards and
holds gear caches (a free upgrade the hero may wear) and belt items. Belt items
(`BELT_NUMBERS` in `src/content/items.ts`) are any hero's action: the fire flask burns every
foe in a 3×3 square, the smoke bomb hides the heroes near it until the next round, the ember
scroll fires a cinder bolt. An attack whose every die hits is a critical (one more damage),
and a hero who fells two foes in one turn starts a streak. In the 3D scene, `scene/loot.ts`
draws the piles and `scene/smoke.ts` the clouds. Each belt item has its own small model there
(`ITEM_MODELS`; lantern oil is the tin oil can of its picture). An opened chest glows
from inside: its light joins the scene's pool of point lights, which goes to the lit sources
nearest the view (`src/render/scene/lights.ts`).

### Grades, relics and sets

A find's **grade** (Humble, Honest, Fine, Renowned, Peerless: its catalogue tier) shows wherever the find does: `FindArt`
(`ui/forge/itemArt.tsx`) frames the picture in its colour with one pip a grade, `GradeTag` (`ui/forge/grade.tsx`) writes it
out. A great find (grade 4 or 5) stands in a column of light when its chest opens or it drops; a shut chest shows nothing.

What an **item card** says is one component, `ui/finds/FindLines.tsx`: the grade, the rule, what the hero gains and loses
against what they wear there (`wornChange`, `engine/finds/compare.ts`), and who would gain more (`betterFor`,
`engine/finds/worth.ts`, the bot's own measure). A find just gained is marked new until it is looked at (`HeroFinds.fresh`).

Twenty-four finds are **relics**, twelve of Harrow Vale's and three of each other land's (`LAND_RELICS`): a deed done while wearing one wakes a second power (`countDeeds`, after each step). The count
(`HeroFinds.deeds`) goes with the find from hand to hand, and a company never draws a second one. No draw gives a relic of the
four other lands (`NEVER_DRAWN`): each lies in its one quest. Nor do those lands' chests and stalls hold Harrow Vale's (`strangeFinds`). **Sets** of two or three
give a bonus to who wears them; what companions wear of a shared set is noted in `HeroFinds.kin` (`linkSets`), and draws
lean to the missing pieces of a set begun (`FIND_LOOT.set`). Both go through `activePowers` (`content/finds/sum.ts`), so the
dice, the comparison and the bot all count them.

## Terrain, the Ash Tide and dungeon events

Tiles can carry terrain (`src/content/terrain.ts`, set per quest): water and rubble cost two
steps, a chasm can't be crossed but doesn't block sight, embers burn whoever walks in, and a
monster on a dark tile is seen only from next to it. The Ash Tide (`src/content/dread.ts`)
rises every round and with searches and traps; kindling a brazier, sealing an altar, a shrine
or lantern oil push it back. Each level makes monsters faster, then brings wanderers, then
stronger blows. From round 3 a dungeon event card is drawn each round (`src/content/events.ts`:
shared cards plus two for each setting under ground), and the first step into a room may bring an ambush, an
omen, a shrine or a hidden purse. The rules are in `src/engine/tide.ts`; the 3D side is
`scene/terrain.ts` (terrain layers from `models/terrainTiles.ts`), `scene/mood.ts` (fog,
light and ash follow the tide) and the set pieces: `models/terrainPieces.ts` (the mine cart,
rails and vents), `models/furnishPieces.ts` (shrines, portcullises) and
a file for each room piece (`models/barrel.ts`…), previewed in the dev dashboard's Set pieces.

## Places beyond the dungeon

Four chapters of Harrow Vale's campaign leave the halls behind. The Bellfield is a churchyard under the night sky, with
low broken walls and ghouls waiting in open graves. The Rope Galleries cross deep chasms on
rope bridges and narrow ledges. In the Sunken Quarter the water rises every few rounds (a
repeating quest trigger with `flood`). In the Falling Hall, slaying the warden starts the
collapse (objective `slayEscape`): each round a band of floor cracks and falls the next, and
the party must reach the exit (`src/engine/collapse.ts`, numbers in `src/content/collapse.ts`).
Each place has its own event cards, look (`biomes.ts`, `scene/environFloors.ts` and `environWalls.ts`, `scene/dressing/`) and soundscape.
The campaign unlocks every completed quest plus the next one.

## Trinkets, elites, things to use and monster ways

A hero wears one trinket (`src/content/trinkets.ts`): a fallen boss or a reliquary room
offers three to choose from, or none. From the second quest on, a few monsters come as elites
(`src/content/elites.ts`: burning, armoured, swift or vampiric). Rooms hold things to use
(`src/content/pieces.ts`): powder barrels to blow up, chandeliers to bring down, levers that
raise portcullises, statues to shove (into a chasm, to fill it) and rope bridges to cut.
Monsters have ways of their own: skeletons rise again unless burnt or blessed, ghouls lie in
wait by sarcophagi, hounds hunt in packs and cultists perform rituals. The rules sit in the
engine; the 3D side is `scene/pieces.ts` with a model file each in `models/`, and the
choice of trinket is `ui/hud/TrinketOffer.tsx`.

## In play: down, together, foreseen, out loud

- **Down, not dead** (`engine/downed.ts`, numbers in `content/downed.ts`, and `downRounds` in
  `content/difficulty.ts`): a hero at 0 Body can be helped
  up by an ally beside them for a few rounds, fewer after each fall.
- **Hard lessons** (`LESSONS`, `content/difficulty.ts`; `Campaign.lessons`): each defeat in a chapter not won yet takes a share
  off what foes gain as the campaign goes on (`sharpness`, `content/elites.ts`), up to three, none on Grimdark nor under an oath. Story takes a
  larger share off from the start (`foeShare`).
- **Difficulty can change at the camp** (`setDifficulty`, `engine/campaign.ts`), from the next quest on. The campaign remembers
  the easiest one it won on (`easiest`): the Grimdark deed asks for every quest on Grimdark.
- **The company walks together** (`engine/travel.ts`) when no foe is in sight and the place is far.
- **The way out is never blocked by a friend** (`wayOut`, `engine/queries.ts`): the hero who may end the quest
  steps onto the exit even when an ally or the captive stands there.
- **Guard** (`GUARD`, `TOGETHER` in `content/guard.ts`, rules in `engine/guard.ts`) spends the action and ends the turn: the
  first foe to step beside the hero is stopped and struck, or shot as it comes into view if their weapon is ranged. On a
  boss the stop is a hold. Guarded tiles show corners and a small shield, never the hatching of a boss's move. The button
  comes with the first foe of the first quest. A melee blow at a foe that another standing hero touches has a die more.
- **Bosses fight in two acts** (`content/bosses.ts`): `MOVES` is the library of their great moves, `BOSS_ACTS` gives each named
  boss one for each act (a `move` / `move2` on its placement comes first: the level editor offers them), `LORD_SECOND` those of the
  Deep Vaults' lords. No blow carries a boss past `phase2At`. A move with a `mark` is announced at the end of the boss's turn
  (`engine/traits/omens.ts`: who and which tiles, how many wounds break it, when it falls) and hatched on the board
  (`render/scene/omenMarks.ts`); one without comes at once. A few marks follow the heroes instead of standing on tiles (`follows`:
  who stands apart, who stands together), and `still` strikes whoever moved. The masters of the four other lands have moves of their own, with shapes
  such as rings going out from the boss (`waves`), eight straight lines (`star`) or the side it does not look away from (`side`). A hold never costs a boss its turn (`engine/hold.ts`, the one door for
  every hold): it takes the announced move, or its walk, and then nothing holds it for `BOSS.steadyRounds` rounds. A new move
  needs a name (in its row) and a different answer from the others; a named boss, its `<name>.phase` line. A boss with a `lair`
  on its placement goes to ground at `phase2At` and comes up there (`<name>.lair` line).
- **Foes show their plans** (`setPlans` in `render/scene/world.ts`) and **heroes speak** at the big
  moments (`ui/barks.ts`, `bark.*` texts); each has a switch in the settings.

## Camp, traders and what each game draws

Between quests the company is at its camp (`ui/screens/Campaign.tsx`); **the traders** there
(`ui/screens/Market.tsx`, `content/traders.ts`) replace a single shop:

| Trader | Deals in | Also |
| --- | --- | --- |
| Smith | arms and armour | forges a rune on a weapon or body armour, up to three on a find worn there (the third, for trophies too) |
| Apothecary | remedies and throws | treats wounds, sells blessings |
| Jeweller | jewels, gems, valuables | |
| Scribe | staves, wands, scrolls, evokers | forges the arcanist's focus (three times, the last for trophies too), changes schools of magic |
| Peddler | a little of everything | the one met at a Deep Vaults stair |

The smith, the jeweller and the scribe also make **finds to order** (`content/orders.ts`, `engine/orders.ts`,
`ui/orders/`), for trophies, fittings and gold. A trophy (`content/trophies.ts`) is left by a boss, an elite or a
named foe always, by another now and then, with its loot; its dice are its own, so a quest's stay the same.
They all go to one pouch of the company's (`Campaign.pouch`, `engine/pouch.ts`), only for a quest won the first
time, and up to a limit by quest, by delve and on the road (`TROPHY`). The smith breaks a spare find down into
fittings. One order can be the company's goal, whose progress is told wherever a trophy counts.

Before anything is won the camp shows only the way in, the settings and Help (`untried`, `ui/camp/untried.ts`): the
stalls, spells, fire, map and logbook come with the first victory, and the road's scenes with the second.

They restock after each quest won, deeper as the campaign goes on (`campDepth`). After the first victory the apothecary has
one bargain within reach of a first purse (`BARGAIN`, `content/traders.ts`). A trader on a quest's
map trades with a hero standing beside them, without using an action (`engine/trade.ts`). One
inventory serves the campaign and the Deep Vaults: a fallen hero keeps gear and finds, and loses the
gold and valuables carried. Gems and runes are worn in slots of their own; a rune is learned by the
whole company and never sold.

**Every game of a quest is cast anew** from its seed (`castQuest`, `engine/casting.ts`, called by
`createGame`). The map, the story foes (`fixed`, bosses, key carriers, those with an id or a name) and
what the author put in the chests stay; the other rooms are handed to creatures of the quest's
habitats, together about as hard to beat, and the lone foes of the corridors and the wanderer follow.
Chests may hold a find (a `bounty` chest always does), an open prize and the traders' stock are drawn.
The first quest's chests and a relic's chest never surprise. The same seed gives the same game.

## The company between two quests

- **Levels** (`CAMPAIGN`, `content/growth.ts`; `companyLevel`, `risen`, `choose` in `engine/campaign.ts`): one for
  each chapter won for the first time and one for two of the land's side quests, from 1 to 10. Each asks every hero for
  one choice (`nextChoice`), kept for good in `PartyHero.rises` and `talents`: +1 Body, Mind or movement (each up to
  a cap), or a talent at levels 3, 5, 7 and 9. One screen asks the four at once (`ui/camp/LevelUp.tsx`), with the numbers
  before and after and a suggestion (`advised`, `engine/growth.ts`); a choice put off waits at the camp, up to `CAMPAIGN.waits`
  of them: past that a victory has the hero take the suggestion for the oldest (`settled`, `Campaign.ownWay`). The scribe gives a
  hero every choice back for gold (`retrain`). An old save gets the levels its victories earned (`game/saveCheck.ts`).
- **Talents** (`TALENT_PATHS`): each class has two paths of four; the last of a path changes a rule and asks for two
  others of it. `npx tsx scripts/dev/pathWins.ts [seeds] [quest orders] [class]` plays the late quests along each path.
- **The road** (`content/road.ts`, `engine/road.ts`, `ui/camp/Road.tsx`): a scene after each victory,
  with two choices whose price and odds are shown, or none. Its luck comes from the campaign's own
  seed, so loading a save again changes nothing.
- **Bonds** (`content/bonds.ts`, `engine/bonds.ts`): each pair of heroes earns points in a quest won for a friend
  raised, one tended, and foes felled side by side, each once a quest. A rank opens a talk by the fire
  (`content/fireside.ts`, `engine/fireside.ts`, `ui/camp/Campfire.tsx`), at the camp or on the land's map, and the
  last two give a small perk. A quest keeps the ranks it began with (`GameState.bonds`); without them it counts nothing.
- **Blessings** (`content/blessings.ts`): one at a time rests on the company until its next victory.

## Sound

The music is dark medieval folk: 29 loops, one for the title screen, for each land's map (`vale`, `coastmap`, `dunesmap`, `rimemap`,
`deepmap`) and for each of the 22 settings, and a percussion loop for combat, generated with Stable Audio 3 in ComfyUI Desktop
(`music/README.md` has the prompts, and how to make or replace a track). All were
chosen by ear (`/dev/music.html` plays them). `src/game/music.ts`
plays them: it cross-fades between settings, loops only the seamless inner part of each file,
and brings the war drums in when foes are in sight and out slowly after the fight. A loop is
kept on the device once it has played, or all of them with the offline download in Settings.

`src/game/soundscape.ts` (its layers and each place's settings in `ambience/`) builds a synth background from oscillators and noise: a low drone, an
ambience per biome, a sparse low motif, and drums and a heartbeat in combat. Under the music it
plays quietly (its motif and drums give way to the loops); if a setting has no loop, or the file
cannot be loaded or decoded, it plays at full level instead. A second drone swells with each level
of the Ash Tide (`audio.setDread`), and a tense layer holds while a hall collapses
(`audio.setCollapse`), with or without the music. The dev dashboard's Soundscape page
(`/dev/audio.html`) plays each synth ambience at both intensities and measures it (spectral
centroid, energy below 250 Hz, peak), and its Music loops page (`/dev/music.html`) the loops.

A moment with a tune of its own (a victory, a level, a great find, a relic that wakes, a boss's second act) is a
fanfare (`FANFARES`, `src/game/fanfares.ts`): one plays at a time, the next waits for it, and all of them give way to a voice.

### Voices

Texts can be read aloud: briefings, talks, places, the road and whom one meets there, the heroes' lines, what a quest's
trigger tells (`msg.*`), a victory. The words are always on screen; the voice only comes with them.
`src/game/voice.ts` plays one line at a time, with the music lowered under it, and stops when the text
goes, the screen changes or the page is hidden. `useVoice(key)` reads the text a component shows.

- **Made**: all of it, 2,327 lines in each language: Harrow Vale, the four other lands, and what every land shares (the
  heroes, the talks by the fire, the road). `npx tsx voice/lines.ts --count` counts what there is to say.
- `public/voice/manifest.json` lists the lines that exist, each with a hash of the text it was made
  from: **a text that is edited falls silent** until its line is made again. A missing file does nothing.
  With an empty manifest there are no voices, and Settings does not show their volume.
- Read: texts that always say the same. Never: a text with a `{number}`, a plural or a key label, the
  answers the player picks, names, goals, rules and help (`roleOf` in `voice/lines.ts`).
- A quest may have words of its own: `foe.<quest>.line`, said by its master when the company first
  sees them (a bubble over the figure), and `result.<quest>.spoken`, told of its
  victory (`masterLine` and `aftermath` in `ui/text.ts`). A quest without them is simply quiet.

The voices are invented. Qwen3-TTS (Apache-2.0) makes a short reference clip from a description in
words, and speaks the role's lines with it; no recording of a person is used. It runs on this machine
(Apple Silicon, `mlx-audio`), and Whisper (MIT) writes down what it hears in each clip: one that does
not come back as written is made again with another seed.

```bash
uv venv --python 3.12 venv && uv pip install --python venv/bin/python mlx-audio soundfile numpy
venv/bin/hf download Qwen/Qwen3-TTS-12Hz-1.7B-VoiceDesign --local-dir models/VoiceDesign
venv/bin/hf download Qwen/Qwen3-TTS-12Hz-1.7B-Base --local-dir models/Base
venv/bin/hf download openai/whisper-large-v3-turbo --local-dir models/whisper
npx tsx voice/lines.ts > voice/takes/lines.json      # --count: how much there is to say
venv/bin/python voice/generate.py models audition    # samples of every voice: /dev/voices.html
venv/bin/python voice/generate.py models lines       # every line; stop and start again at will
venv/bin/python voice/generate.py models check       # all of them together: words, pace, voice, names
venv/bin/python voice/generate.py models retake en/daily.won   # made again by the next `lines`
npx tsx voice/pack.ts                                # the good ones into public/voice (--clear: none)
```

After an edit to a text, run the last lines again: only what changed is made. `generate.py` lists the
lines that still fail; they are not shipped.
The lines, in both languages, are about 13 h 50 of speech and 202 MB. None is fetched before it is
played. A word the model reads wrongly whatever the seed is respelt for it in `SPELT` (`voice/speech.py`).

## The five lands (the open air)

| Land (`id`) | Campaign | Its two kinds of open ground | Its travel rule |
| --- | --- | --- | --- |
| Harrow Vale (`vale`) | The Debt of Varnhold, 10 chapters | `forest`, `peaks`, and the city's `streets` | none of its own: roads are more dangerous at night |
| The Wrack Coast (`coast`) | The Bell Below, 8 | `shore`, `skerries` | the tide: a causeway is dry in the morning and at dusk only |
| The Amber Waste (`dunes`) | The Longest Noon, 8 | `dunes`, `canyon` | the heat: a road set out on at noon costs a meal more, and the nights are the safer |
| The White Marches (`rime`) | The Winter That Was Kept, 8 | `tundra`, `glacier` | the cold: a night in the open costs a meal more, and on days of snow each road over the ice a watch more |
| The Greendeep (`deep`) | What the Trees Keep, 8 | `greendeep`, `mire` | the glow: a fungus path can be followed at dusk and by night only |

A campaign is played in one land, and leaves it only with the next Reckoning (`Campaign.region`; none is Harrow Vale, as in old saves). Harrow Vale has 24 places, each
other land 21: two villages, eight chapters, four side quests, four places by the way and three secret ones, with eight people to talk to. `docs/worlds.md` has
their stories. The company travels its land on a 3D map (`render/vale`, below; `ui/screens/Vale.tsx` the screen), from the title menu and the camp.
What it knows of the land is `Campaign.world` (`engine/vale.ts`): the place, the day and its
four watches, meals, what each place's deed gave, and *facts*: short strings the talks and quests
add (`take:wolves`, `won:wolves`, `paid:wolves`) and everything else reads. `engine/journey.ts` is
what the company does there: walk, camp, sleep, eat, do what a place offers, and what it had better do
next (`nextErrand`: its chapter, or a promise that is nearer; the screen's pointer).

**What a land is** (`RegionDef`, `content/world/region.ts`) is data, one folder a land, `content/world/regions/<id>/`:

| File | What it holds |
| --- | --- |
| `ids.ts` | the ids of its places, chapters, people, grounds and meetings; it imports nothing |
| `index.ts` | the land itself: its sheet, where one starts, its `rules`, and all that the other files hold |
| `places.ts` | `PLACES`, `TRACKS`, `BEDS`, `WORKS` |
| `chapters.ts`, `quests.ts` | the boards of its campaign; its villages and side quests |
| `talks.ts`, `meetings.ts` | what its people say, with `ERRANDS`; whom one meets on its roads |
| `echoes.ts`, `log.ts` | what is felt later in a chapter; the logbook's lines |
| `ending.ts` | the last choice and the epilogue's cards |
| `decor.ts` | things for the eye on its boards |

Harrow Vale came first: its chapters are `content/quests/`, its ending `content/ending.ts`, and its texts are in `en.ts` and `fr.ts`. The files beside
`regions/` (`places.ts`, `talks.ts`…) are the types and one table of all the lands. So **ids are unique across the lands** (tested): a place says which land it is of
(`regionOf`), and so does a quest (`regionOfQuest`). `chaptersOf(campaign)` is the campaign's chapters; `QUESTS` is Harrow Vale's alone, `CHAPTERS` every land's.

**Its travel rule** is numbers, not code: `RegionRules` (`nightRisk`, `noonMeals`, `campMeals`, `slow`, and `risks`, the facts
that make roads safer or not) and `open` on a road, the watches at which one can set out on it. At another hour the company waits for the next of them.
`legOf` (`engine/vale.ts`) reads them all, and the screen tells each part of the price (`ui/vale/TripCost.tsx`).

**What a place offers** is data in `PLACES`. A `deed` is done every so many days or once, takes watches
and sometimes gold, and `gives` food, gold, a belt item, a find, a blessing, a rune, a fact, or knowledge
of who waits on the roads (`scout`). Where there is a quest or a chapter, it waits until that is won. A
place with `again` fills with new foes some days after each victory: `<land>.<quest>@<level>+`, a board
some levels above the company, with a find for a prize. The luck is the company's own and the place's, so loading a save again
changes nothing. Work that brings gold or goods again and again is paid once between two victories. A `village` has a board to walk through, a bed (`BEDS`: the inn sleeps off an ill omen,
the other village's is cheaper and does not), a price for meals, and the camp's traders: on the map
there is no other place to buy. A village also has `WORKS`: in Harrow Vale a palisade, the inn's new roof, houses at
Lastlight, the stone of names; three or four in every land. Each is paid for once and stands on the map for good (fact `built:<id>`);
they are what late gold is for. `npx tsx scripts/dev/valeGold.ts` plays the campaign and Harrow Vale's quests (`--region=<land>`:
another land's) with one kept party and prints what it holds, earns and spends at each step, and when it can pay for each work.
*Company* opens everywhere: talents, spells, finds and gold to share.

**What a road costs** (`tripOf`) is shown before setting out: watches, meals, and the chance of an
ambush. It is higher at night (lower in the Amber Waste), lower on the first day, along roads whose every place is won, and with what the
company did for the land (`risks`: a beacon lit, a lifeboat built); a company that scouted the roads knows for certain. Food that will not last is told too.

**Whom one meets.** A road without an ambush may bring somebody (`MEETINGS`, `meetings.ts` of the land; the odds, `MEET`,
in `content/world/meetings.ts`): when and where they stand, two things to do about them, what each costs, its
odds and what it brings. `engine/meeting.ts` settles it; the luck is the campaign's own. A `mark` leaves a
`road:<mark>` fact, and some come back because of it (`when`); each is met once. `held`: they are not to be
walked away from. Those of `SERIES` come back `MEET.days` later, each time with something else, so that a
long campaign never runs out. The villagers have heard of the marks (`heardOf` in `talkKit.ts`). One with an `at` waits at that place on the first visit. The screen is `ui/vale/Meeting.tsx`, over the map.

**Secret places** (`secret`: in Harrow Vale the eel weir, the hermit's rock, the wyrm's bones) lie at the end of
footpaths (`path` in `TRACKS`). They are on the map once somebody has told of them (`know:<place>`), or, in a land with a
`lookout`, once that is won (Harrow Vale's Crown).

The screen is `ui/screens/Vale.tsx` with its parts in `ui/vale/`. `names.ts` finds room for the names: those
that matter most in full, the next as a small sign, none under a panel. The arrow keys go from place to place,
Enter does the first thing offered, Escape goes back to the company. The camp's *Travel there* opens the
map on the chapter's place.

The lands' boards are ordinary quests, most of them under the open sky (twelve settings: `village`, and the kinds of ground in the table above;
`OPEN_AIR` in `engine/types.ts`), with ids that say all of it (`content/world/ids.ts`):
a chapter has a plain one (`lampfall`), `<land>.<quest>@<level>` is for a place's own, `wild.<ground>@<level>.<seed>` for an ambush, made from its
id like a delve floor. A `peaceful` board (a village) has no turns to fear and is left with `depart`.

An ambush is a short, hard fight, not a quest. Its seed says what it asks (`wildKind`, `ids.ts`):

| Kind | The company must | |
| --- | --- | --- |
| `break` | get one hero past the barricade to the far end | the rest of them close the road behind |
| `hold` | last 7 rounds (8 from level 7), objective `hold` | three waves, from both ends of the road |
| `slay` | kill the leader in his camp | his guards sleep until they see somebody |
| `rescue` | free a carter and lead him to the far end | the best pay |
| `toll` | carry the toll chest to the far end | always a find in it |

The ground is `content/world/wildGround.ts`, three layouts for each of the eleven kinds (`LAYOUTS`): a ford, a clearing or a thicket in the
forest; tide pools, a wreck or the surf on the shore; a slot, vents or a dry river in the canyon… Everything else is `wild.ts`: who
lies in wait (`RAIDERS`: habitats, and for the four other lands `COUNTRIES`, `content/bestiary/habitats.ts`), how many (`FOES`), the attack dice they get on top of the level's (`EDGE`),
and what it pays. Most foes are `awake`: they come at once. The numbers are tuned so that the test bot wins
85 to 100% at nearly every level and usually sees a hero or two go down; `npx tsx scripts/dev/valeRun.ts [seeds] [land]
[level…] [--only=<part of an id or kind>]` measures it by ground, kind and level, and the side quests with it (no land: all five).

**The map** (`render/vale/`) knows no land by name: it draws a **recipe** (`LandRecipe`, `recipe.ts`), one a land in `lands/<id>.ts`, with the models only that
land has beside it (`<id>Models.ts`; Harrow Vale's in `valeLand`, `valeThings`, `valePlants` and `landmarks.ts`). Places and roads come from the land's own data. A recipe gives

- the lie of the land, as functions of a point of the sheet: `floor` (level ground, where roads run), `relief` (the same with its rocks), `mountain`; `crests` for ground in
  smooth drifts with sharp crests (sand, snow); `streams`, `pools`, `clefts`, a `sea` with a height for each watch; `sculpt` has the last word;
- its roads: `via` leads one by points of its own, `spans` hangs a bridge (`rope`, `stone` or `root`) from brink to brink, `bridge` says what carries a road
  wherever it would go through water (nothing: people take a boat);
- its colours: `tones`, `roads`, `paintUnder` and `paintOver`, `skin` (GLSL for the ground), `mood` (two numbers the facts give it: a thaw, a sun put out);
- what stands, grows, lives and falls there: `furnish`, `grow`, `raise` (a wonder with a shader: beams of light, northern lights, a second sun), `life`, `falling`;
- its light: `hours` and `skies`, the `wool` of its clouds, `sight` and `beacon` (what else the company sees, and when);
- `told`: the facts its looks go by, besides quests won, works built and places told of. The World map page makes its buttons from it.

What stands there may wait for a fact or go with one (`when`, a `Phase` in `scenery.ts`: `+won:wolves`, `-won:wolves`; `done:<deed>` for a deed done at a place).

`land.ts` surveys a recipe: heights, roads, waters and bridges on a grid; `ground.ts` the skins of land and water; `sea.ts` the sea; `paint.ts` the painted ground, `table.ts` its carved sheet;
`build.ts` raises what stands, one mesh a material, made again when a fact changes something; `woods.ts` and `flora.ts` what grows; `puffs.ts` a tuft of cotton wool, `clouds.ts` the
bank over the unknown, mist and smoke made of it; `fires.ts` flames and the glow of lamps and windows; `wonders.ts` what `raise` may use;
`life.ts` and `creatures.ts` birds, travellers, animals; `falling.ts` leaves, snow, sand, spores; `hours.ts` and `sun.ts` the light of
each watch and weather, as uniforms they all share. `valeMap.ts` ties them to the view, the company and
the frame loop. Nearly all that moves is moved by its shader; shadows are drawn again only when the view, the light or
the company change, so whatever lives there has a soft patch under it instead. In Harrow Vale a normal view is some 50 draw
calls and 0.15 to 0.3 M triangles on high (0.5 M while it moves and the shadows are drawn again); trees under thick cloud are left out.
`woods.ts` keeps that cheap: only the squares of
the sheet in view are drawn, plainer shapes stand for trees further off and cast all their shadows; the land is
cut in eight and a recipe's `seams` part what stands on it. While nothing but water and smoke moves the map draws
fewer pictures a second (`CALM`), and none under a dialog. `tests/landMaps.test.ts` checks every recipe: dry places, dry-shod roads, bridges
that reach their banks, looks that go by facts the story can give.

**The weather** (`content/world/weather.ts`) goes by the day alone, and changes no rule but the Marches' (`slow`): `weatherOf(day)` for the
map, `weatherOn(day, ground)` for a board (`MET`: rain is snow in the peaks and the Marches, where one clear day in five is too (`FROST`), blown sand in the waste, a warm drizzle in the Greendeep), given to the `World` as its `weather`
option (`underWeather` in `biomes.ts`). See any: `/dev/environments.html?quest=wild.streets@4.77&hour=2&weather=rain`.

**An open-air board** stands in its setting's land (`open` in its `BiomeDef`): the shape round it (`scene/landForms.ts`, `outdoors.ts`), what stands and
grows there (`landDress.ts`, `models/landHouses.ts`, `landPlants.ts`), a light for each watch. Some boards of the four other lands have a great scene of their own, for the eye only (`scene/setPieces/`: a ship in a whirlpool, a field of mirrors).

The `streets` setting is the dead city: `scene/deadStreets.ts` turns the rock's edge into broken house fronts
(`models/deadHouses.ts`, the same houses as the map's) with burnt rooms behind, and more ruins beyond the board.

A chapter starts at a place of the map (its `story`); in Harrow Vale those are the ruins of Varnhold, east of the vale.
A chapter won, wherever it was played, is a `won:<chapter>` fact (`recall`) that opens the next place, and
changes its own on the map. A chapter begun on the
map comes back to it (`World.chapter`, `setOutOn`, `fromMap`); from the camp's war table it is the same quest
and counts the same.

The people of the villages follow the story (`talks.ts` of the land). In Harrow Vale, Lastlight begins with Hanne
alone at her fire; the others come out of the city as chapters are won (`when` on the quest's `folk`,
read by `folkHere` in `engine/folk.ts`: in the lands it may only name `won:` facts, which cannot change while
the company stands there; a scenario's may name any fact not given on the same board). A villager's `news` is said once, an `errand` or a `favour` is something they
ask for, and `ERRANDS` gives the steps of those that need only words. Four choices of Harrow Vale's are remembered by
others: the shrine's stone (`stone:`), what Wendle is told (`wendle:`), Pell's book (`book:`) and what
the reeve learns of her brother (`aldith:`). Each other land has its own, told at the top of its `talks.ts`.

**The chapters answer to it too** (`echoes.ts` of the land): a fact, the chapter it reaches, and what is
otherwise on that chapter's board (a corner lit, a gate open, a chest left, a trader come, a trigger that
brings others or nobody). `createGame` settles which are felt (`GameState.echoes`, kept in the save;
`questOf` is the quest with them) and `engine/echoes.ts` tells of each once, as it is seen or as its trigger
fires. A company that did nothing there has the board as written. Rows without a `when` are the small
puzzles of a few chapters, on every board. The dev drawer's Campaign section sets a past in Harrow Vale.

### A new land, step by step

1. Its id in `REGION_IDS`, its texts `region.<id>.*` (name, campaign, story, travel rule) in both languages, its look in `LAND_LOOK` (`ui/lands.ts`) and its picture `public/lands/<id>.webp`.
   From here the compiler asks for the tables that need a row.
2. Its folder in `content/world/regions/`: `ids.ts` first, then `places.ts` with roads that lead everywhere, and the other files of the table above; the land itself listed in `REGIONS`
   (`regions/index.ts`), its ids in the shared files (`ids.ts`, `places.ts`, `folk.ts`, `meetings.ts` in `content/world/`). A copy of the smallest land is a good start.
3. Its texts, `src/i18n/regions/<id>.en.ts` and `.fr.ts`, merged in `en.ts` and `fr.ts`.
4. Its kinds of ground: new settings (the row A quest setting above), their `RAIDERS` (`wild.ts`), three `LAYOUTS` (`wildGround.ts`) and weather (`MET`, `weather.ts`).
5. Its map: a recipe in `render/vale/lands/`, listed in `LANDS`; look at it on the World map page, at every hour and with every button.
6. Its people's figures (`blender/figures/<land>_folk.py`), voices (`voice/voices.json`) and music (`<id>map` and a loop for each ground); a text without a recording is silent.
7. What it may add: relics (`LAND_RELICS`), a boss's moves (`content/bosses.ts`), looks for its boards (`decor.ts`, `setPieces/`).
8. `tests/regions.test.ts` holds for every land (ids, roads, boards, every line of talk, texts, the end, relics) and `tests/landMaps.test.ts` for every map; what only this
   land does goes in `tests/regions/<id>.test.ts`. Then the bot: `npm run fuzz -- road 200 1 600 <id>` travels it, `winrates.ts`, `valeRun.ts` and `campaignRun.ts` (Content checks) measure its fights.

## The end, and the next Reckoning

Once its last chapter is won, the campaign asks one last thing, in three ways (`ending` of the land, `engine/ending.ts`): in Harrow Vale what becomes of the king's ledger
(`ledger:burned`, `read` or `kept`, with a deed for each), and elsewhere of the bell, the noon, the winter or the grove. It is asked once for a campaign.
The villagers have their `word` about it. Then the epilogue, eight to eleven cards told over the land's own map:
`cards` (`EPILOGUE` in `content/ending.ts` for Harrow Vale) says which line each card takes for which facts, and has one for a
company that did nothing about it. The closing page gives the campaign's figures (foes and falls from the
company's book, for all campaigns together). The camp shows it all again, and offers the last choice to campaigns won before it existed. A new campaign opens on three pages (`opening`).

### Beginning again, harder

The next Reckoning (`content/reckoning.ts` has every number, `engine/reckoning.ts` the
way there): once the last choice is made, the closing page and the camp offer the company the first chapter again, in the same land or another (`ui/reckoning/LandChoice.tsx`).
What goes along and what starts afresh is classed field by field (`CAMPAIGN_FATE`, `HERO_FATE`): a new field of
`Campaign` or `PartyHero` does not compile before it has its line there. The story it ended is kept
(`Campaign.stories`), its epilogue to be read again. `castQuest` answers `Campaign.cycle` with `ANSWERS`: harder
foes, more of them, named ones and strangers from other habitats, up to the fourth Reckoning and steady after it.
Finds are the deepest from the first chest on, a chapter won again leaves its trophies again (`TROPHY`) and every order
not yet made stays open, and levels go on to 16. Eight **oaths** (`OATHS`) are sworn on
setting out and may only be laid down later; three are the Deep Vaults' own conditions. Neither the cycle nor an
oath reaches the Deep Vaults.

## The logbook

What one company did, promised and was told of, over the camp, the map or a quest (the quill, or J).

- `engine/logbook.ts` reads all of it from what the campaign remembers, by the rows of
  its land's `log.ts`, so a campaign from before it has its past too. In a quest the facts said there count already.
- Only the day of each line and how far the player has read are saved (`Campaign.log`).
- `ui/log/` shows it. It is not the collection (`ui/screens/Journal.tsx`, below), which is for all companies.

## The company's book, deeds and today's vault

- `engine/play.ts` holds what playing a quest means beside its rules, for a game alone and a table alike:
  which walk can be taken back, the gold brought home, the finds looked at.
- `engine/tally.ts` counts what each hero does in a quest from its events; the results tell each hero's
  best moment (`bestMoments`).
- The results give the notable finds (`notable`) a card each with the camp's own actions, and the others a chip
  that opens one (`ui/screens/results/FindsGained.tsx`); new creatures link to the collection, which comes back to the results.
- `game/book.ts` keeps the book for all the save slots: creatures met and felled, finds brought home,
  the best rounds and falls of every quest, deeds (`content/deeds.ts`) and days. Scenarios of the
  library are not written in it. `ui/screens/Journal.tsx` shows it, each creature live on a stand
  (`render/figureStand.ts`).
- **Today's vault** (`engine/daily.ts`, `ui/screens/Daily.tsx`): one long floor made from the date, with
  a fixed company and one mutator, played for a score. It has a save of its own and never touches the
  campaign. `npx tsx scripts/dev/dailyWins.ts 24` plays the coming days with the bot.

## The Deep Vaults (generated floors) and big boards

The title menu's **The Deep Vaults** opens generated floors beside the campaign, played by the
campaign's company: a size (long, about 16 rooms; vast, about 40; huge, about 90; the 128×128
stress map and the 256×256 colossal one on the dev server only), one to three floors and a seed. A floor's id says all of it
(`delve-<size>-<floors>-<floor>-<seed>`, `content/delve/spec.ts`), and `questById` makes the
floor from it (`content/delve/generate.ts`, checked by `validateQuest`, kept once made), so a
saved game resumes without storing the map. The first floor of a longer delve asks only for the stair; a middle one may ask
instead to seal its altars, or to bring out a relic or a captive (`delveObjective`). But for the last floor and one of altars (won with the last seal), a floor has a stair down (in the
farthest room, or on the biggest floors about 110 steps from the start, `exitWalk`, so the Ash
Tide leaves time to reach it; the rest of the floor is there for its treasure); a
win shows Results with **Descend**, a short stair screen, then the next floor with the company
as it is. The last floor (a one-floor delve's only floor too, `isLastFloor`) holds one of
`DELVE_BOSSES`, and no lock or seal stands across the way to it; its numbers, and a floor's reward, are
in `DELVE` (`content/delve/spec.ts`). On a delve floor the master's win waits for the end of the
blast, spell or item that felled it (`holdingWin`, `engine/outcome.ts`), so a champion felled by
the same effect still counts. A floor pays its reward like a quest but leaves
the campaign's chapters alone (`finishQuest`). Quest titles, briefings and goals go through
`questText` (`ui/text.ts`), which builds a floor's texts from its id. The level map (map button,
`M`, `ui/hud/LevelMap.tsx`) shows the explored plan; a tap moves the camera there.

Rooms come in shapes (`content/delve/roomShapes.ts`): rectangles, circles, ovals, hexagons, triangles,
crosses, L-shapes, octagons, diamonds, rings around a rock core, and pillared halls. A shape is a mask
of whole tiles in the room's box; the rest stays rock, so walls step along tile edges and a pillar is
a 1-tile rock column that blocks the way and sight. On a floor such a pillar (a rock tile with
its room all round it; a ring's core stays walls) is drawn as a carved stone column instead of a
wall block (`models/column.ts`: plinth, fluted shaft with two bands, capital; `columnRoom` in
`scene/boardPlan.ts`, built by `buildBoardMeshes` in `scene/board.ts`): it stands on its room's paving, belongs to the chunk of its
tile, casts a shadow and, where the wall cutaway would lower it, fades to a quarter instead (`columnFade` in `scene/cutaway.ts`: its base stays solid, it still casts its whole shadow); the tile is still rock to the rules. Doors, furniture, the start, the stair, chests,
monsters and terrain keep to the mask. Shapes are weighted by setting and theme (`SHAPES_OF`,
`THEME_BIAS`: about two rooms in five are rectangles on a long or vast floor, and a vast floor holds
eight or nine of the eleven shapes), the first room stays plain or round with room for four, and `QuestDef.roomShapes` names each room's shape (written quests
have none). Generated rooms are also dressed with their own furniture (fountain, broken statue,
candelabrum, crate stack) and decor (rugs, mushrooms, bone heaps, fallen columns, sacks, chalk circles;
shields, sconces, skull shelves and roots on the walls), by theme (`scene/delveDecor.ts`); the written
quests keep their old mix. The dev-only size **shapes** (`delve-shapes-1-0-1`) shows every shape in turn:
`npx tsx scripts/showquest.ts delve-shapes-1-0-1` prints it, the Environments page lists it (its
*Room shape* menu looks at a room of a shape, *Next column* past a pillared hall's column), and the drawer's *Room shapes* section shows the shape
of the selected hero's room, tints every room by its shape, and starts the gallery.

A floor's doors (`content/delve/doors.ts`, rules in `engine/doors.ts`, numbers in
`content/doors.ts`): **locked doors** of three key colours (iron, brass, bone), their key lying on
the floor, in a chest or carried by a foe, always on the side the company comes from
(`validateQuest` walks the floor as the company would, keys found, switches worked, and refuses
a key behind its own door); **stuck doors** and locked ones can be broken down (`X`, the hero's
attack dice against the door's toughness; each blow raises the Ash Tide and wakes sleepers
nearby); **rune-sealed doors** open only from their rune stone elsewhere (both glow in the same
colour once seen; breaking the seal pushes the tide back); **secret rooms** off a room, behind a
secret door, an **illusory wall** (found by a search, then walked through) or a hidden passage
opened by a **sconce** a search finds; some secret doors show cracks or a draught. The bot
(`bot/doors.ts`) fetches keys, works switches and breaks doors down. Models in
`render/models/doorworks.ts` (on the Set pieces page); the developer drawer's doors section gives
keys, opens every door, reveals every secret and lists which switch opens which door.

### Creatures, finds and traders

The catalogue's rules live in `content/bestiary/` (creatures: stats, traits, signature moves) and
`content/finds/`; a test fails if two entries share a rule. Where they turn up:

- **Habitats** (`content/bestiary/habitats.ts`): 21 groups. A written quest names its own and draws
  its foes from them each game, all but its story foes (`engine/casting.ts`). A delve floor draws one or two by setting and
  depth, and `hauntFloor` (`content/bestiary/haunting.ts`, numbers in `HAUNT`) gives them some of its
  rooms at about the strength the room had (`threatOf`, `bestiary/threat.ts`), with a limit on the
  figures a floor loads. **Named foes** are rare and always leave a find; the **lords** take turns
  with the four older masters on the last floor, eased to a like strength (`LORD`, `delve/spec.ts`).
- **Finds** (`content/finds/placing.ts`, numbers in `FIND_LOOT`) lie in chests, drop from named foes
  and some elites, and are sold by the traders. They are kept from quest to quest and from delve to
  delve (`HeroFinds` in `content/finds/sum.ts`, moved about by `engine/finds/carry.ts`), a fallen hero's too. One that gives Body or Mind takes
  as much away when it comes off, and stays on a hero it alone keeps standing.
- **Traders** (`content/traders.ts`, `engine/market.ts`, `engine/trade.ts`) wait at the camp and stand
  on some quests' maps. They pay 40% of a price for the goods they deal in, a forged rune counted
  with its gear, and about a third for other goods; gems and valuables fetch their gold from the
  jeweller and the peddler, a fifth less elsewhere. Gear taken in part payment fetches half.
- **Runes**: a written quest's prize, for most; in the Deep Vaults one on every floor but the last, in the farthest chest when the goal is the stair, else
  won with the goal. The briefing names it, and the habitats.
- A creature needs exactly one place: a habitat, `NAMED` or `LORDS` (`tests/habitats.test.ts`).

### Treasure of the Deep Vaults

`content/chests.ts` holds every number; `content/delve/loot.ts` dresses a floor with its own seeded
stream, called once from `build()`. A written quest places the same kinds of chests by hand.

- **Chest kinds** (`ChestDef.kind`): a small chest, an ornate one (gilt, often valuables, now
  and then a trinket offer from the whole pool), a locked **strongbox** (a d6 against 5: +1 for the
  ranger, +2 with the picklock ring, +1 for each try already made; a hero carrying any of the floor's door
  keys turns its lock without a roll and keeps the key, `strongboxKey` in `engine/chests.ts`), a **trapped** chest that looks plain (its trap
  is found by searching for traps, and the picklock ring opens it safely), a **loot heap** and a
  **weapon rack** (gear the hero may wear, or gold). The kinds a room gets follow its theme and the
  depth (`CHEST_KINDS_OF`); a room may get a heap or a rack beside its chest, and a floor may hold a
  **treasure vault**: a dead-end room of three to five chests, whose one door is the first the
  doors try a lock on (its key then lies on the company's side). A key the doors put in a chest
  is handed over when the chest opens, whatever its kind; a secret room's cache is an ornate chest.
- **Loot by depth**: depth is the floor's number plus its size's bonus; chests pay more gold
  deeper down. Slain foes drop from the
  same consumable table.
- **Valuables** (garnet, coin purse, moonstone, jade idol, gilt chalice, star sapphire) are
  carried in the inventory until a trader buys them; a hero who fell loses theirs, and their gold.
- **Mana** (`engine/mana.ts`): what spells cost (`mana` in `SPELLS`, 2 to 4). A caster's pool is their Mind with what levels
  and finds add (`maxMana`), full as a quest or a floor starts; `MANA.perRound` comes back every round, more from a shrine
  (`ROOM.shrineMana`). The **mana vial** and **mana elixir** are belt items that spend no action (`FREE_BELT`): a caster drinks
  one, or any hero hands it to a caster beside them. Echo and the `recall` powers make a quest's first spells free. The interface
  always says why a spell cannot be cast and in how many rounds it can (`ui/hud/Mana.tsx`); a tap in the spellbook only picks a
  spell, a second one casts it.
- **Rarer belt items**, found there or bought from the traders: healing poultice (heals the hero and allies beside them),
  glare powder (dazzles the foes next to the hero), warding salt (defence dice for the hero and
  allies beside them), cave flare (lights the room, finds hidden traps and doors), snare net (pins
  a foe up to 3 tiles away), bull tonic (+2 dice on the next attack).
- **Trinkets** of the depths: magpie charm (valuables sell for half again), picklock ring,
  herb pouch (+1 to every healing item), thorn band (a foe whose blow wounds the wearer takes 1).

The developer tool's **Treasure** section gives any item, valuable or trinket, puts a chest of
each kind by the hero, opens every chest, and rolls a loot table many times at a depth. The props
page shows each chest kind, the valuables and the new belt items; `npm run items -- delve` renders
their inventory pictures.

The depths have monsters of their own (placed by `content/delve/enemies.ts` with the chances in
`content/delve/upgrades.ts`, with dice of its own, so the
rest of a floor comes out the same): a gloom weaver webs a hero in sight (no movement on their
next turn), a murk wraith drifts through closed doors and its touch takes Mind, a stonehide hulk
throws a wounded hero back (or slams them into what is behind, or short of a tile where a step
would set something off: `eventful` in `engine/foeWays.ts` lists what a step does, beside
`doMove`). Some ordinary monsters come as
variants: a goblin hexer and a bone archer shoot, an orc crusher's blow lands heavier, a bone
knight wears more iron, a cinder alpha makes the hounds near it bite harder. A variant wears its
kind's figure with a look of its own (tint, size, gear on its bones: `render/models/variants.ts`);
the rules are in `engine/foeWays.ts`. The chance grows with depth, and is halved on the last floor. The dev
drawer's **Spawn a monster** puts any monster type next to the selected hero.

A floor may also carry side quests (none to two, more on deeper and bigger floors), never in the
way of its stair: free a captive (the floor's companion, guarded in a far room; foes left next to the
freed captive strike them) and lead them next to the stair (each floor's captive has a name, chosen
from the floor's id, and a figure of its own: an old, thin prisoner in a torn tunic, rag-wrapped
feet, iron shackles on his wrists with the chains snapped; `blender/figures/captive.py`, a faint
rim in `render/models/captive.ts`, shown on the characters page); carry a named relic off the floor; slay a
named champion (an elite a little tougher than its kind); or light three or four braziers spread over
the floor to raise the portcullis of a dead-end vault holding a chest. Each one done pays a pile of loot
(the vault's chest is its treasure); one still open when the floor is left fails. On a floor whose
stair is a set walk away (huge), the side quests and braziers keep within 0.9 of that walk from the
start (`SIDEQUEST.exitWalkReach`), not in its farthest rooms hundreds of steps off. Placing them is
`content/delve/sidequests.ts` (its own random stream, so the rest of the floor is unchanged; checked
by `validateQuest`), numbers and names `content/sidequests.ts`, rules `engine/sidequest.ts` (only when
the state has `sidequests`, which written quests never have). The top bar lists them with their
progress (`ui/hud/Sidequests.tsx`), the level map marks them once seen, the briefing, the chronicle
and Results tell them, and the developer drawer's *Side quests* section completes or fails one, moves
a hero next to it, or starts a new floor carrying the kinds asked for.

The bot (`bot/goals.ts`, `sideGoal`) plans the open side quests as one route on to the main goal
(the stair, or the last floor's master): every place to go (the captive, the relic's chest or the
secret door to search by, each brazier still dark, the vault's chest, the champion) is ordered by
walking distance (`tour`: planning costs from each place, kept a few rounds while no door changes),
and a side quest is taken by how many steps it adds to the way. While the company is fit and the Ash
Tide below level 3 it takes them all; at level 3 (until it falls back below level 2) only those
adding 80 steps or less (braziers half as much again, the vault's chest once they are lit half as
much); with the company under half its Body (the fallen's counted as lost) 24. A side quest it set
out for keeps a little more room, and each hero keeps to the place they set out for unless another
order is clearly shorter, so the company does not turn back and forth. The captive is freed last
and led straight to the stair (the last floor's: the one the company came by), the others with the
leader, so nobody leaves the floor first; the relic room's secret door is searched by; the champion
is hunted when the company has three quarters of its Body. On the last floor, while side quests are
to do and the company is fit, the warden is left alone: not hunted, nor struck from afar (only next to
a hero), its room walked round, and the relic's carrier keeps out of its reach once it hunts. While a
side quest is open the bot never steps on the stair down on its way elsewhere.

A floor is made in this order (`build()` in `content/delve/generate.ts`; the ground plan in `layout.ts`, the digging in `dig.ts`), each step from its
own random stream so the steps before it come out the same: rooms and their shapes, corridors,
furniture, chests, terrain, monsters (the depths' kinds and variants mixed in by
`deepenFoes`), then on the finished floor the side quests (`addSidequests`), the treasure
(`dressLoot`, which keeps a relic and a side quest's vault reward) and last the doors and secrets
(`withDoorWorks`), which see every chest, monster and room the others placed: a lock is never put
on a portcullis or a secret door, and every key is checked reachable by `validateQuest`. Later
steps only append to the lists the side quests refer to (`f<index>`, `d<n>`), so their references
hold. A champion may be any kind that does not rise again, the depths' own among them, by depth.

A board wider or deeper than 32 tiles (`isBig`, `render/scene/chunks.ts`) is drawn differently,
so the written quests are untouched (their scene fingerprints are the same):

- walls, floors and rock are built in 16×16-tile chunks (`boardChunks.ts`), only near the view: a
  few milliseconds of building a frame, nearest first, and freed again 16 tiles past the view's
  reach. Furniture, torches and decor come and go with their chunk (`Furnishings.buildChunk`;
  a chunk's decor depends only on what the quest places, so it comes back the same);
  doors, chests, altars, shrines and stairs are built at load. A chunk is shown once a tile near
  it is explored (the fog lists the tiles it newly explored, `fog.fresh`);
- objects far from the view leave the scene graph (`stream.ts`: past 30 tiles, up to 36 when the
  view reaches farther) and figures far away stop animating; a parked figure that walks into view
  comes back at once;
- props are drawn as instances of their shared kit parts (`batch.ts`): the camera's copy is culled
  part by part to the view's frustum, a shadow-only copy to the shadow box. Figures are never
  batched (`userData.noBatch`), and each rescan lets go of parts that left the level;
- the key light's shadow box follows and fits the visible ground, small parts cast no shadow,
  and the air's motes follow the view.

The engine scales too: sight casts rays only to the tiles a hero's patch of open edges reaches
(`computeVisible`), and an action copies the state by hand rather than with `structuredClone`.

`npx tsx scripts/dev/delveBench.ts [size] [seed] [rounds]` times line of sight and the bot's
turns on a floor; `npx tsx scripts/dev/delveWins.ts [size] [floors] [seeds] [rounds]` gives the
bot's win rate per floor (floors lost and run out of rounds apart) and the side quests the floors
offered, the bot did and failed, in all and by kind (`npm run delve:wins` and the Checks page: long
floors, 10 seeds). How many foes a room's band holds is `foes` per size in `DELVE_SIZES` (a vast
floor's stair is a long walk away: 0.95; a huge floor's is near: 1.5, also in its corridors) and
0.85 of that on the last floor beside the master (`LAST_FLOOR_BANDS`, `generate.ts`). With the bot
after side quests, a floor alone is won about 85-95% on long floors and 75-90% on vast and
huge ones, the last floor the hardest, and it does about 70% of the side quests on long floors and
about half on vast and huge ones (most of the failures on the last floor, where the captive is led
all the way back to the stair up; `delveWins` over 40 to 80 seeds). The Environments page lists delve floors (the stress maps among them), and its
readout gives draw calls, triangles, CPU time per frame, fps and the chunks built.

### Experience and levels (Deep Vaults only)

In a delve the heroes gain experience (`engine/growth.ts`, every number in `content/growth.ts`):
a foe felled is worth `2 × Body + attack + defence` (its own numbers, so a new monster or a
variant is worth its due; a boss three times that) to its slayer and half to each other living
hero; a secret door, an illusory wall or a hidden sconce found (by a search or a cave flare) 4, a
chest of any kind opened 3, a door broken down 2, a rune seal or hidden passage opened by its switch
3, and a side quest done its `SIDEQUEST_XP` (rescue 30, relic 25, champion 35, braziers 25: all of
it to the hero who did it and half to each other living hero; a relic carried off at the win goes
to every living hero alike). Any rule may call `gainXp(ctx, hero | 'party',
amount, reason)`: it does nothing to a hero without growth, so outside the Deep Vaults it is
always safe. Levels 1 to 10 (40, 100, 180, 290 … 1140 XP): each gives +1 Body at once and a
choice (the `grow` action, no action spent): +1 attack die (melee and ranged), +1 defence die,
+1 Mind or +1 movement (each up to a cap), and at levels 3, 6 and 9 the class's talents (the same two
paths as the campaign's, `TALENT_PATHS`). All of it comes on top of the campaign's levels: what a veteran
has learnt is not offered again, and Mind and movement have a limit for both together (`STAT_CAP_IN_ALL`).
The choice opens at a calm moment in the quest (after the step, with no trinket offer waiting);
*Later* puts it off for the round, and the inventory opens it again. Hero cards show the level
(a + while a choice waits) and an XP bar.

The growth (`PartyHero.growth`: run, xp, level, picks) belongs to the run: `finishQuest` carries
it down the stair, `createGame` applies it on the next floor of the same delve and starts every
hero at level 1 on a first floor; the last floor, a written quest or the campaign drop it, so the
written quests never see it (the rules fingerprint is unchanged). The depths answer the
company's strength (`matchFoes`, at the start of every round, `FOE_MATCH`): a foe not met yet
(unaware, on ground nobody has seen) gains 1 Body for each level of the living heroes' mean level
above 1, at most 2; a foe already met never changes. The bot takes a talent when one
is offered, else its class's stats in turn (`botGain`, `bot/turn.ts`).
The depths also answer the finds a company brings (`DELVE_ANSWER`, `content/elites.ts`, applied by
`castQuest`): the more slots its heroes can fill, worn or carried, the more foes and the harder.
`npx tsx scripts/dev/delveRun.ts [size] [floors] [seeds] [quests won] [rounds]` plays whole runs with
the kit of a company that has won so many quests, carried from floor to floor, and prints wins,
deaths and the levels reached.

## Content checks

`npx tsx scripts/showquest.ts [what] [past]` prints a quest map with its pieces, terrain (`~` water,
`:` rubble, `_` chasm, `░` dark), room pieces, keys, traders, portcullises, triggers, habitats,
objective, reward and validation result: every chapter (`all`), a land's boards (`dunes`), or one board (`lampfall`, `coast.sealskin@5+`, `wild.shore@3.7`, a delve floor).
`npx tsx scripts/winrates.ts [seeds] [land|chapter|all] [none|good|other] [--bonds]` reports bot win rates, rounds and
deaths per chapter (Harrow Vale's if none is named). The past, for either script, is what the company did in Harrow Vale before (`PASTS`; `showquest` also takes facts with commas between them);
`--bonds`: with every bond at its last rank.
`tests/balance.test.ts` has the bot win Harrow Vale's chapters often enough (90% of the time or more; the final one
56 to 78%, neither harder nor easier) and checks that difficulty rises across the ten. The other lands aim at the same, and are measured by the scripts alone. The heroes' kits (`kitFor` in
`bot/bot.ts`) are what companies hold in played campaigns: `npx tsx scripts/campaignRun.ts
[campaigns] [--region=coast] [--jobs=8] [--kits]` plays a whole campaign (Harrow Vale's by default) with one kept company, finds and trade included,
prints a table per quest, and with `--kits` (Harrow Vale only) writes `bot/kits.json` and `src/content/companies.json` anew (do so after changing
rewards, prices or foes). `--cycles=3` has each company play three Reckonings (aim: 85 to 95% of the chapters at the
first try, 45 to 65% of the finale), `--oaths=lamp,cup` under oaths, `--plain` by a player who
makes little of what they have (`plainCamp`, `bot/botCamp.ts`), `--difficulty=story`. The ordinary foes harden with the quest's order (`HARDENED`,
`content/elites.ts`).
The level editor's simulation plays a scenario's chapters the same way (`editor/runtime/campaignSimulator.ts`),
by the rules of `src/scenario/run.ts` between them.

In a dev build the game screen exposes `window.__world`, `window.__state()` and `window.__win()` for debugging in the console.

## Saves

All storage goes through `src/game/storage.ts`, which never throws (what is kept: `saves.ts`). Progress is
saved in six slots (`SAVE_SLOTS`), a campaign in one land and a quest under way in each; the book, today's vault and the scenarios'
progress are shared by all six (*Reset progress* erases the scenarios' for every slot). When a saved shape changes, bump
`SAVE_VERSION`: progress saved by another version is dropped at the start (`dropOldSaves`), settings
stay. A quest under way stores its whole state, so it comes back with the foes, finds and stock it
drew. Settings only store the fields the player changed, so the rest (reduced motion, language)
keep following the system, and can export and import the saves as a JSON file.

A Deep Vaults floor is not saved: it is made again from its id (`questById`), so a save stores
`DELVE_GEN` (`content/delve/spec.ts`) beside the state, and a delve save made by another
version of the generator is dropped as it loads (its doors, chests and monsters would no longer
fit the floor). Bump `DELVE_GEN` whenever a floor's output changes: `npm run rules:hash`
prints the generated floors' fingerprints (`delve-gen-*`, outside ALL) to show it, and the
dashboard's Rules check asks for the bump.

## Playing together (LAN)

Two to four players at home, around one campaign. One computer runs the **host**, which serves the whole
game and keeps the tables; the others open its address in a browser, on the same Wi-Fi. The website plays
no part in it: a page from HTTPS may not reach a computer of the house. Its title only explains it and
offers the program (`ui/screens/Together.tsx`, `lib/programs.ts`: the releases beside the site).

- **Roles.** Each device chooses one (`&as=` in the address): `classic`, the whole game on its own screen;
  `display`, a shared screen that nobody touches and whose pages turn by themselves (`useGoesOn`); `pad`, a
  phone that is a controller, without three.js (a test guards it). A table may mix them. Phones wait until
  the shared screen has shown a throw before they tell it (`seen`).
- **The host decides everything.** A device sends an *order*; `roomStep` checks whose it is and plays it with the
  game's own rules (`step`, `campStep`); the host writes the outcome to the disk, then tells every device. An
  order sent again after a cut line is played once. A device that comes back gets the whole table in one message.
  A player comes back by their device, by the number they chose (when sitting down or later, on the table's page:
  `ui/lan/Number.tsx`), or by the leader's yes.
- **The company.** The four heroes always play, and only a hero's player acts, buys or chooses for them. Players take
  as many as they like; whoever has none gets a free one as a quest begins. What concerns everybody is put to a
  vote (`votes.ts`); the leader breaks a tie.
- **Companions** (`table/seats.ts`, `bot/companion.ts`, `server/companions.ts`). The host plays the heroes nobody
  took, and those of a player gone for a minute (`LEND_AFTER`) until they are back. They act once the players have
  had their turns, or before if somebody sends them ahead (*Companions first*, in a fight). They follow the nearest
  player's hero, fight what is awake, heal and raise the fallen; doors, chests, searches and tools stay with the
  players. At the camp the leader looks after them (`keeperOf`). `scripts/dev/companionWins.ts [seeds] [region]`
  compares the wins of four players, two and one.
- **What can be played**: the five lands, the Deep Vaults, today's vault and custom scenarios (a table is `at` its
  land's story or `at` a scenario, and can go from one to the other). Scenario files are added on the host's page.
- **The host's page** (`ui/lan/Desk.tsx`) answers only to its own computer: tables, code, saves in and out, stop.
- **Safety**: a table's word in the address, host and origin checks, sizes and rates limited, no file outside the
  game. Nothing is sent to the internet.

**Saves** are in the user's own folder (macOS `~/Library/Application Support/Ashen Vaults`, Windows
`%APPDATA%\Ashen Vaults`, Linux `~/.local/share/ashen-vaults`; another with `--data=`): `players.json`,
`tables/<id>/` (`table.json`, `quest.json` after every action, the last ten `backups/`), `scenarios/`, `open.json`
(the table to open at the next start), `host.json` (the host that runs, so that a second start leads to it) and
`host.log`. Each file is written beside its place, then put in it. When a message changes, bump `PROTOCOL`
(`table/protocol.ts`): pages of another version are told to load again.

**The program** (`scripts/program.ts`) is Node.js with the host inside (`node --build-sea`) and the built game in a
folder beside it. Node.js is fetched from nodejs.org and checked against its published sums. Any system's can be
made anywhere, but a Mac's needs a Mac to sign it. They are not signed by a known developer, so Mac and Windows
ask the first time; the READ ME in the folder says what to press.

To work on it: the dashboard's **Table of several** page, or `npm run lan` and `npx tsx scripts/dev/lanBots.ts`
(bots that sit down beside you and take a hero each; `--lead --play=delve|daily|<scenario>` to play alone, with a shared screen to
watch). `scripts/dev/lanRun.ts` plays whole campaigns through sockets and measures the host.
`scripts/dev/lanSoak.ts` is a long evening on a bad network (lines that lag, stand still and break, a host that is
killed), table after table, for as many minutes as asked.

## Developer tool

`npm run dev` adds a **DEV** tab on the right edge of every screen (the `` ` `` key, `²` on a
French keyboard, opens it too). The live site has none of it: `src/dev/` is loaded only when
`import.meta.env.DEV` is true, and `tests/prodBuild.test.ts` fails CI if any of it reaches
`dist/`. On the phone, open the dev server over USB as described in Testing.

- **Map** (viewing only, changes nothing): no fog (the whole map lit and every monster
  shown), x-ray (markers through walls for secret doors not found, hidden traps and closed
  chests), whole map (looks down on the board), the monster list with Body, attack, defence
  and state, and the chests with what they hold. Look moves the camera there.
- **Hero** (the hero picked at the top): gold, Body (Full also revives a fallen hero), belt
  items, any gear the class may wear (the shop's rules, free), fill mana, and
  invulnerable heroes (attacks and traps do no damage).
- **Turn and quest**: +6 movement, a fresh action, move a hero to any free tile (tap it),
  kill a monster or all of them (a boss through its second phase, so slay quests are won),
  skip the enemies' turn, win or lose at once, and restart the quest with a seed (the seed
  sets the dice, the treasure deck and what the quest draws; the maps are fixed per quest).
- **Dungeon** (in a quest): the Ash Tide (−3, +3, 0, max), draw a chosen event card, paint
  terrain on a tile (at the hero, or tap one), and for the new places begin the collapse
  (in the Falling Hall) or raise the water by a number of tiles with a chill.
- **Trinkets and elites**: give a hero any trinket, offer three to choose from, and make any
  monster an elite of a chosen trait (the Map's monster list also shows lurking ghouls,
  rituals and risen skeletons, and *Things to use* lists the room pieces with Look).
- **Experience** (a Deep Vaults floor): the selected hero's level, XP and gains; give XP
  (+10, +50, to the next level, all +50), set a level (up or down, one hero or all), open the
  level-up choice (a level first when none waits), and the thresholds and what each foe is worth.
- **Room shapes**: the shape, theme and size of the selected hero's room, a tint by shape on
  every room, how many of each shape the floor holds (Look steps through them), and the shape
  gallery floor (`delve-shapes-1-0-1`).
- **Doors** (a Deep Vaults floor): give an iron, brass or bone key, open every locked, stuck,
  sealed or secret door, reveal every secret (doors and switches, not traps), and the list of locks with where each key is,
  seals with their switch, stuck doors and illusory walls (Door, Key and Switch look there).
- **Treasure** (Deep Vaults loot): give any delve belt item, valuable or trinket, put a chest of
  each kind by the hero (never on the stair, a key, the relic, in a corridor or where it would
  shut the hero in), open every chest at once (an ornate chest stays shut while a trinket offer
  waits: pick, then open again), list the unopened kinded chests, drop a trophy, and roll a
  chest kind's or a foe's loot table N times at a depth.
- **Finds**: give the selected hero any of the 255 (relics and pieces of a set are marked) or a whole set, and wake a relic.
- **Spawn a monster**: any monster type (the depths' kinds and variants marked), elite or not,
  next to the selected hero; its figure loads first.
- **Side quests**: the floor's side quests with their state; Look, Go (the hero to it), Complete
  and Fail; outside a quest, a new delve floor (long, vast or huge) carrying the kinds asked for.
- **Campaign** (outside a quest): party gold, trophies in the pouch, the rank of every bond, belt items, gear and
  trinkets, the company's level (1 to 16), what it did in Harrow Vale (`PASTS`), unlock every quest, end the story, go on
  to the next Reckoning, go to the camp, the map or the last choice, stand before any chapter or start it with a seed, take this company to
  another land's map, a new campaign in any land.

The first cheat turns the session into a **sandbox**: the tab reads *DEV · NOT SAVED*, and the
campaign and quest are no longer written (`setSandbox` in `storage.ts`; settings still save).
*Reload the real save* in the drawer, or any reload, brings back the save as it was before.
Cheats are pure functions in `src/engine/devOps.ts` (tested in `tests/devOps.test.ts`) and run
like an action, through the same animation, chronicle and end-of-quest path as play.

## Dev dashboard

`npm run dev` prints its address: `http://localhost:5291/dev/`. It gathers every dev tool,
each in its own frame (one WebGL and audio state at a time), with a search (`/`), Alt+↑/↓ to
step through the tools, and links that keep a tool's settings (`#/fx?q=low&rm=1`).

- **The game** at 412×915, 915×412, 1280×800 or the whole pane (the frame has that real size,
  shown scaled down).
- **Table of several**: a shared screen, phones and whole games, each in a frame of its own around one host, which the
  dev server starts on port 5391 with its tables in `.devdata/lan`. Buttons bring bots, take a device away, and kill
  the host or start it again.
- **3D previews**: characters, props, set pieces, environments, effects, dice and the title
  scene, each with a control panel (quality, reduced motion, and its own buttons) and a line of
  figures (draw calls, triangles, frame rate). Errors in a tool show as a red count in the
  dashboard's bar. Each still opens alone (`/dev/fx.html`), and keeps its console handle
  (`fxDebug`, `spDebug`…), listed on the overview.
- **World map** (`/dev/#/vale`): one of the five lands whole (*Land*, or `?region=coast`), on the game's own map without its
  clouds. Every place has a pin (the chapters by number); a click tells what it holds, what opens it, its roads
  and their ambush risk, and the way there from where the company stands, with a link to its board. The
  controls set the chapters and quests won, what was built, what the land's looks go by (`told`), the hour, the weather and the language; *Clouds, as the
  company sees it* gives back what a company knows at that point.
- **The Deep Vaults in the previews**: the props page's front rows hold the delve furniture and
  decor (its front wall the delve wall decor) and the treasure (each chest kind, the valuables, the
  delve belt items); set pieces show the locked, stuck, rune-sealed and illusory doors, the keys,
  rune stone, sconce and secret-door signs with buttons for each state; characters list the weaver,
  wraith and hulk and every variant (`?only=weaver,wraith,hulk`) and the rescue's captive
  (`?only=captive`), and the villagers of one land alone; environments list every land's chapters, the villages and side quests of all
  the lands, an ambush of each kind on each ground, and the delve
  floors and the shape gallery with its *Room shape* menu and *Next column* (looks past the next
  carved column, so it fades).
- **Audio**: the soundscape, the music loops and the voices pages.
- **Checks**: run one, the quick ones, or all; results stay in the browser, a failed one opens
  with its details and output, and the sidebar counts the failures.
  - On the dev server: unit tests, type check, dead code, import cycles and layers, the rules
    fingerprint, the delve bot's floors and side quests (`delve:wins`, a table per floor) and the
    production build: the npm scripts, run as from a terminal.
  - In the browser: each 3D preview draws (its picture fills its frame and is not black),
    the scene fingerprint (every quest's world, the title scene and the menus' hall, hashed),
    the music loop points, the effects screenshots (every effect, compared pixel by pixel, with
    baseline, now and a difference map for each that differs) and the UI layout sweep, at the
    sizes and languages ticked on its row. The sweep plays the campaign forward: it copies the
    game's save first and puts it back afterwards.
  - The fingerprints compare with a baseline: the first run offers to keep it, and a later
    difference offers to accept it when the change was meant. A scene that differs is built
    a second time: a difference that does not repeat is reported as unstable, not as a change
    (`/dev/sceneHash.html?detail=high:ashgate` lists that scene's objects one by one).
    Baselines and shots live in `.devdata/` (not committed).

The dashboard's back end (`scripts/dev/devServer.ts`) exists only in the dev server. It runs
nothing but the npm scripts in its list, and answers only to this computer: the dev server
also listens on the network for phones, and those requests are refused.

## Level editor

`npm run dev`, then `http://localhost:5291/editor/` (dev server only). It draws maps, places
everything a quest can hold (28 ready pieces, 12 ready places, those of every land among them), shows them in the game's own 3D, previews what a seed draws, checks with
the game's `validateQuest`, lets the bot or you play them, and imports and exports. Its campaign board
orders the chapters, says when each is played (what the company won or answered), has the bot play the
whole of it with one company, and checks it before it is shared; its story workspace writes the
villagers' conversations and every text in both languages. The fourteen bundled
scenarios (one for each of the four other lands) and any playable one saved in the editor are on the title screen under Custom scenarios,
apart from the campaign's save. A scenario of several chapters is played as a campaign with a company of
its own (`src/scenario/run.ts` on top of `finishQuest`; the next chapter: `src/scenario/nextChapter.ts`;
the screens: `src/ui/screens/ScenarioPlay.tsx` and `src/ui/scenario/`), saved for each pack under
`ashenvaults.scenario.<pack id>` and `ashenvaults.scenarioQuest.<pack id>`. The same screen imports a
scenario's `.json` (`src/ui/scenario/ImportPack.tsx`, at most 2 MB), so the live site plays what the editor
makes: the file is checked whole and shown before it is kept. `editor/README.md` has the rest, a campaign
step by step among it.

## Offline app (PWA)

- `vite-sw.ts` writes `sw.js` at build time. Its cache is named `ashen-<build hash>`, and
  older `ashen-` caches are deleted when a new version activates. A boot guard
  (`window.__ashenBooted`) reloads from the network if a cached copy fails to start (never while its
  files are still loading, nor without a server; the models and music kept stay).
- The build's own files, without the models and the music, are stored when the app installs. The
  figures and the music (`ashen-media-v1`) are kept the first time they are loaded, or all together
  with the catalogue from Settings (one button, its size on it): do that to start any quest offline. A new version is downloaded in the background: if it is
  ready when the game starts, it takes over at once; if it arrives while the game is open, a
  banner offers to reload when the player chooses (`src/ui/pwa.ts`); once tapped it shows the
  update under way until the page reloads, and reloads at once when another tab has already
  switched to the new version.
- A spoken line is kept once it has been read, and is not in that download; its address carries a hash
  of the file, so a new take replaces the old one.
- The catalogue's creatures and finds work the same way.
- Every model, find's picture and loop is kept under its address with a hash of its content (`?v=`), so a
  rebuilt file is fetched again and the older one dropped; offline, an older one still serves
  (`tests/serviceWorker.test.ts` runs the worker against caches in memory).
- `public/manifest.webmanifest` sets `id` to `/heroquest-3d-tabletop/`. Keep it unique:
  other apps on `manuelsiuro.github.io` must not share it, or Chrome treats them as one app.
- Icons are drawn from `public/icon.svg` and `public/icon-maskable.svg` (`npm run icons`).

## Testing

- Layouts to check, in English and in French (French runs about a third longer): desktop,
  360×641 (a small phone such as a Galaxy S24), 412×915 portrait, 915×412 landscape, and a
  phone's landscape browser view (about 780×330, where the title's menu goes beside its name).
  The UI layout sweep (Checks page of the dev dashboard, or `dev/uiSweep.ts` in the game's
  console) walks every screen, dialog and HUD state, the story's end and a boss's room included, and lists text that is cut off, off
  screen or spilling out of its frame; an empty result means nothing was found. It cannot
  judge looks: still read screenshots.
- Narrow phones (under 640 px) get short action labels in a grid (one row up to six actions,
  two rows past that) and the tutorial tip at the top, under the hero row.
- On an Android phone over USB (developer options and USB debugging on):
  `adb reverse tcp:5291 tcp:5291`, then open `http://localhost:5291` in the phone's Chrome
  while `npm run dev` runs. `chrome://inspect` on the computer shows its console.
  Audio only starts after a tap, as browsers require.
- What the suites guard (`tests/`, `npm test`):
  - the rules: `engine`, `combat`, `foes`, `skills`, `downed`, `difficulty`, `rules-regressions` (each case a bug once reproduced), and one suite per part (`loot`, `tide`, `trinketsElitesPieces`, `places`, `chests`, `finds`, `bestiary`…);
  - what an item card says of a find (grade, comparison, who gains more, new marks): `findCards`;
  - what each game draws and the traders: `casting`, `habitats`, `trade`, `market`, `keptGoods`;
  - the balance: the bot plays Harrow Vale's chapters over many seeds (`balance`), the Deep Vaults' floors and their side quests too (`delve`; the side quests' own rules in `sidequests`);
  - the company between quests: `campaignLevels` (levels, talents, choices taken back), `bonds` (and every talk by the fire), `orders` (trophies, the pouch, finds broken down), `relics` (and the sets);
  - fights: `bosses` (two acts, announced moves, holds), `guard` (and the die of two heroes on one foe), `mana`;
  - what the story remembers: `echoes` (Harrow Vale's choices in its chapters) and `logbook` (nothing that can happen goes unwritten);
  - the end of the campaign: `ending` (every combination of facts gives a whole epilogue, no line is out of reach) and `reckoning` (beginning again: what is kept, the foes' answer, every oath);
  - old saves: `oldSaves` (campaigns really written by 0.19.0 open and are kept whole; a quest under way plays to its end, or is dropped if its board has changed);
  - Harrow Vale and its people: `vale`, `travel`, `ambush` (every land's), `meetings`, and `story` (every line can be reached, every promise kept, every choice remembered);
  - the five lands: `regions` (what holds for each), `regions/<land>` (its own story and choices), `lands` (the settings), `landMaps` (the maps), `landsUi` (the choice of a land, the slots);
  - anything at all: `fuzz` (a short run of the random player and the random traveller);
  - walking and leaving: `walkEnds` (nobody ends where nobody can stand) and `exit` (in every campaign quest that brings something or someone out, a friend on the stairs blocks nobody);
  - the editor: `tests/editor` (map work and ready pieces, open-air places, conversations and texts, the campaign's tools, quick fixes, hostile files, storage, the bundled scenarios);
  - playing together: `table` (seats, rights, votes, random orders from four players), `companions` (who they are, when they act, what they leave to the players, quests seen through beside them), `host` (real sockets, cut lines, a host that is killed, its saves), `lan` (the devices' screens, the phone without 3D) and `sameRules` (a quest comes out the same alone and at a table). The test host's dice are the same at each run (`seed` of `startHost`);
  - scenarios in the game: `customScenarios`, `scenarioCampaign` (company, camp, conditions, saves, import) and `scenarioTalks`;
  - the generator: `delveGen` and `roomShapes` (its floors pass `validateQuest`; past bugs stay fixed);
  - the animator: `animMirror` replays quests and floors and checks the animator's copy of the state against the rules after every step;
  - the title menu: `title` (every way to play is shown, locked until there is a campaign);
  - content and texts: `content`, `i18n` (French covers every key), `ruleTexts` and `textNumbers` (texts quote the content's numbers);
  - the board's pictures, without a browser: `sceneRender`, `landForms`, `pieces`, `doorLights`, and `levelPlan` (the map gives no hidden foe away);
  - saves (`storage`, with `DELVE_GEN`), the dev cheats (`devOps`), the figure models (`models`), and the production build holding no dev code (`prodBuild`).
  Two fingerprints prove a clean-up changed nothing: `npm run rules:hash` (the rules, and the generated floors) and
  the scene fingerprint (`/dev/sceneHash.html`, every quest's world, the title scene and the menus' hall); the dashboard's Checks page runs both.
- Not covered by tests: how the sound and the music actually sound, how the figures look (read
  `blender/previews/`), and playing the chapters by hand (the bot wins them).
- The music is Ogg Opus, checked in Chrome. Browsers that cannot decode it (some Safari and iOS
  versions) fall back to the synth background at full level; check on an iPhone before relying
  on it there.
- Room pieces, terrain and the settings can be previewed alone in the dev dashboard's Set
  pieces and Environments (with buttons for the collapse, cracks, falling stones and floods;
  Environments also frames the whole map, adds an even work light, and moves with the game's
  camera keys).

## Deploy

`.github/workflows/ci.yml` builds, runs the tests and `npm run cycles` (import cycles and layers), and publishes
`dist/` to GitHub Pages on every push to `main`. In the repository settings, Pages must use **GitHub Actions** as its source.
Commits in this repo are authored as `msiuro`.

The title screen shows the version from `package.json`. To release, set it with
`npm version <x.y.z> --no-git-tag-version`, commit and push.

The program that hosts a table is made by `.github/workflows/program.yml`, started by a push to `lan` or by hand (Actions > Program): it
builds and tries it on macOS, Windows and Linux. With *release* ticked, on `main`, it publishes the four archives as
the release `v<x.y.z>`, which is where the website's *Play together* fetches them: a version whose LAN play changed needs one.
