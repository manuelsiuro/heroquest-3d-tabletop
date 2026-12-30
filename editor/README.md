# Ashen Vaults · Level Editor & Scenario Studio

A standalone level editor and multi-chapter scenario creator for **Ashen Vaults**, running directly on the existing Vite dev server (`npm run dev` → `http://localhost:5291/editor/`).

## Quick Start

```sh
npm run dev
# Open http://localhost:5291/editor/
```

The editor auto-saves your active scenario pack to `localStorage` under `asheneditor.*` (it never writes the game's `ashenvaults.*` saves). A saved scenario it cannot read is kept aside under `asheneditor.refused` and said, not lost. When the browser refuses to save, the bar says *Not saved* and closing the page asks first. When another tab of the editor saves over this one's work, this one stops saving and asks which of the two to keep.

## A campaign, step by step

1. **Templates**: replace the first chapter with a ready place, a copy of a quest or a blank dungeon, and *Add as New Chapter* for the next ones. Draw and furnish each map; the bar at the foot says what is wrong, with a quick fix where there is one.
2. **Quest tab**: the setting, the objective, the level, what each game draws. **Scenario tab**: title, briefing, goal and boss's line, in English and French.
3. **Story**: what the villagers say. An answer may make the company remember a *fact* (`take:reeve`).
4. **Campaign › Board**: the order, the levels, the camp, the prologue and the epilogue. Click *Always played* on a chapter to have it wait for a fact or a chapter won.
5. **Campaign › Simulation**: the bot plays it all; tick the answers it should give. *See on the map* shows where heroes lost Body. Then play it: *Play the whole campaign*, or *Play from…*.
6. **Campaign › Publish check**, then *Export the campaign*. In the game: title screen, *Custom scenarios*, *Import a scenario*. The file works on the live site too.

What a pack keeps in the game: a company of its own (the one of the pack's party preset or, if the player prefers, a copy of theirs), its gold, gear, levels and talents from chapter to chapter, and the facts. A pack of one chapter is played with a copy of the player's company, and nothing of it is kept.

## Features

- **2D Blueprint Canvas**: High-DPI architectural grid with smooth pan (`Space+Drag` or middle-drag) and zoom-to-cursor (`Scroll` / `+` / `-` / `0` Fit), themed room colors & letter watermarks, thick region walls, terrain overlays, furniture footprints with rotation indicator, distinct door glyphs, **curved wiring links** (lever→portcullis, runestone/sconce→rune door, key→locked door), **reachability heatmap**, drag-to-move entities, continuous brush strokes with undo coalescing, rectangle drag preview, and room shape stamps. Only what is in view is drawn, and far off the floors are one picture: 256 × 256 tiles pan and zoom smoothly.
- **Many things at once**: `Shift+Drag` selects all in a rectangle, `Shift+Click` adds one or takes it out (on a bare floor: its room), and there are commands for all alike, all in a room and everything. Move, nudge with the arrow keys, turn, mirror, duplicate and delete them as one undo step; levers, switches, vaults, braziers and side quests keep pointing at the right door, brazier or foe. A move that would put something in rock is refused, with the reason.
- **Areas and clipboard**: the Area tool takes floors, rooms, themes, terrain, doors and objects together. Copy, cut and paste work across chapters and scenarios; what is held shows over the map before it is put down, can be turned and mirrored, and says why it does not fit. Rooms, ids, key colours and texts take free names; villagers bring what they say. A corridor is dug to it if wished.
- **Ready pieces**: 28 built-in ones, those for under ground and then each land's (crypt, vault, forge, a cottage and its yard, a tide pool, a slot canyon ledge, a crevasse bridge, a root bridge...) and your own, saved from a selection, kept under `asheneditor.prefabs` and shared as JSON files.
- **Whole map**: turn, mirror, crop, drag an edge to make it larger or smaller; lines, corridors dug from room to room with their doors, an area walled off as a room, doors to every neighbour, rooms joined, and *Replace* (all goblins become skeletons, in the selection or everywhere).
- **Three workspaces**: *Map · Campaign · Story*, switched at the top left of each, or with `Shift+1`, `2`, `3`; `Esc` goes back to the map. On the map, *File* holds the library, templates, import, export and versions; the chapter's name opens the list of chapters, with the ones before and after beside it; and Balance, *Play from…* and Playtest stand together (in one menu on a small window).
- **The tools** are in groups (select, draw, objects, in and out, measure), with their names and keys or as icons alone (*Names*). What a tool places is chosen from the list at the top of its panel; its other settings are below. Placing something leaves the inspector on the tab it shows (a dot on *Inspect* says its card is there); a click with the Select tool opens the card.
- **Where one was**: the editor opens again on the same chapter, inspector tab and tool (never the eraser), and the campaign and the story on the part last looked at in the visit.
- **Finding one's way**: the *Outline* tab lists everything by kind, with its problems, a search, renaming of ids, and an eye and a lock for each kind (what is hidden or locked cannot be picked or erased). `Ctrl/Cmd+K` finds any command, chapter, room, object or monster. Right-click, or a finger held still, opens a menu. Rulers, a small map for big ones, distances straight and walked, and what is seen from a tile.
- **Versions**: named ones, and automatic ones before anything drastic and every five minutes, bounded in number and size; going back to one can be undone. The history names every step and jumps to any of them; undo and redo show the chapter they change.
- **Live 3D Tabletop Preview**: Embeds the game's real Three.js `World` renderer (`src/render/scene/world.ts`) with camera presets (`ISO` / `TABLE` / `TOP`), `Whole` map framing, `Start` room focus, toggleable `Light` (even work light), `Fog` preview, quality selector, click-to-select tile sync, and live FPS / draw-call / triangle readouts.
- **Full Entity & Scenario Editing**:
  - Doors (wooden, secret, illusory wall, portcullis, locked, stuck, rune-sealed, hidden passage).
  - All 300 monsters (17 base kinds, 283 catalogue creatures): search in English or French, filter by habitat, tier, named foes and lords, with picture, stats and strength. Custom stats, a boss’s second act, key carriers. A boss's **great move** in each act is picked from the game's list (`MOVES`), with its rule in words; left alone, it uses its own. Its **lair**, where the second act begins, is picked on the map and goes with the tiles when the map is moved, turned or cropped.
  - **Story foes**: a monster marked so is the same in every game, as are bosses, key carriers and monsters with an id. The others, when they stand in a room, are drawn anew each game from the quest's habitats.
  - Quest settings for what each game draws: habitats (with those that suit the setting and depth first), depth (0 to 2, or from the level), prize (none, random, or a chosen find or rune) and wanderer.
  - Chests of any kind on any quest: gold, consumables, valuables, relics, traps, keys, finds chosen by hand (search by name, set or "relic", category, grade, rule text; a company that already has a relic finds something else in its place) or a find always drawn (`bounty`).
  - **Traders** (smith, apothecary, jeweller, scribe, peddler) placed on the map like any other object, with what they deal in.
  - **The open air** (a village, and the eleven grounds of the five lands): trodden paths, foes in **bands** (what a room is under ground), scenery on the rock (houses, tents, stones: placed, turned, resized, dragged; it takes the free ground it is put on, and gives plain ground back), and **villagers**, with a name of their own if wanted and a condition for being there (facts of the chapters before: `won:<quest>` or something said).
  - **Peaceful places**: no foes, no events, all in sight; the chapter is done when the company leaves.
  - All 16 furniture types with rotatable footprints, 13 traps, ward altars, shrines, room pieces (barrels, chandeliers, levers, statues, multi-tile bridges, runestones, sconces, and the 14 tools: gong, ballista, mirror, spring…), 14 grounds, floor keys, starts, exit stair, companion (with whom they look like).
  - **Dungeon scenery** (`⇧F`): the 322 modelled pieces of `docs/scenery.md`, standing, on the floor, on a wall or overhead, by search, by place and by the room or setting they suit. Doors, traps and furniture have a *Look* of their own among those models; it never changes their rules.
  - Triggers (`round`, `sealed`, `every`, monster spawns, rising water floods) and side quests.
  - Another **quest id** takes effect when its field is left, and every `won:<id>` in the pack follows it (chapters, villagers, conversations).
  - Multi-chapter **Scenario Packs** with bilingual **EN / FR localization** and live French typography lint + 1-click Auto-Fix.
- **Story** (the *Story* workspace):
  - **Conversations** for each villager of a chapter, as a graph or a list of lines: what is said, the answers and where they lead, the one hero who can give an answer if it is not for all, their price, gold, items and the facts they make remembered, the conditions on facts, the villager's name. Four templates, each in the voice of any of the five lands (the villager's own to begin with), and the talks of every land's villagers to start from. The preview plays a talk with the facts one ticks, in English or French. A quest without `talks` leaves a villager their own words on a board of the game, and silence elsewhere.
  - **All texts** of the scenario in one table, English and French side by side: missing ones, French typography, those nothing uses, search, and a CSV for translators (columns `chapter,kind,key,en,fr`; an import says what it would change first).
  - The boss's line and the words of victory are in the Scenario tab.
- **Cast preview** (the Cast tab, or `L`): the foes, chest finds, prize, wanderer and traders' stock that the game of a seed draws, on the blueprint and in 3D. The playtest and the simulator meet the same for the same seed. A report over 50 games says what may turn up and how many catalogue models a game loads, with a warning above the limit for a phone (`HAUNT.figures`).
- **On a phone** (760px wide or less): one panel at a time, chosen at the foot of the screen (map, tools, inspector, 3D); *Use on the map* goes from a tool's settings to the map. One finger works the tool in hand, two pan and zoom. Sizes are in rem and grow with a large window, like the game's.
- **Templates & Procedural Generator**: Start from a blank dungeon (17×11), open a ready place under the open sky (12, at least one for each open setting, grouped by land), clone any chapter, village or side quest of the five lands (with their EN/FR texts), or generate a Deep Vaults floor (`long`, `vast`, `huge`, `shapes`).
- **Campaign studio** (the *Campaign* workspace): the whole pack on one screen, in four tabs.
  - *Board*: the chapters in order, each with a small drawing of its map, goal, foes, threat, treasure and faults. Drag them, or move them with the arrow keys on the handle. A chapter with a condition (`when`) stands on a branch; the board says when it is never or always played, or asks for something only a later chapter gives. The camp, prologue and epilogue are set beside it.
  - *Level*: a chapter's `order` is its level (0 to 9), the author's choice. It sets how deep chests, traders and drawn foes are, how much gold there is, and how foes harden. Moving a chapter does not change it; *Levels by position* numbers them again.
  - *Curves*: threat, treasure and length by chapter, with a table and plain warnings. Rounds are an estimate from the way to the goal and the threat.
  - *Simulation*: the bot plays the campaign with one company that keeps its gold and gear, trades at camp and tries again, from one or several starting companies, in background workers. A report by chapter, and what to tune.
  - *Publish check*: rules, conditions, texts in both languages, reach, balance, phone, size, and whether the file reads back whole; then the export for the game's Custom scenarios screen. Only errors stop the export.
- **Heatmap**: after a simulation, where the heroes walked, lost Body and fell, on the blueprint.
- **Play from…**: a playtest from any tile, with the company the chapters before would leave or a ready one, the answers it gave in conversations, and on through the next chapters to the end if wished.
- **Validation & Quick Fixes**: Runs the game's real `validateQuest` engine with clickable jump-to-tile diagnostics and 1-click quick fixes (prune unused themes, fix FR typography, sync strongbox locks, fill missing start tiles, link boss target id, move badly placed traders, drop habitats that draw nothing, move a villager nobody can reach, give scenery its rock, take the foes out of a peaceful place).
- **AI Balance Simulator**: Runs the official AI bot (`bot/bot.ts`) headlessly across 5, 10, or 20 seeds with configurable party kits, which may include finds.
- **Live Playtest Sandbox**: Mounts the real `<Game>` screen in sandbox mode (`setSandbox(true)`) with party kit selector, optional finds, seed control, restart, and victory/defeat results overlay.
- **Import / Export**: Generates idiomatic TypeScript quest files (`src/content/quests/*.ts`), EN/FR i18n snippets, full ScenarioPack JSON, ASCII overviews, and imports ScenarioPack v1 or standalone QuestDef JSON. An imported file is checked whole first (`src/scenario/questSchema.ts`: every name, number and tile, maps up to 256 × 256); one that is broken or names something the game does not know is refused, with the place of the fault. Fields nobody knows are left out, and the editor says which; so is `world`, which only the lands' own side quests and villages have. A delve floor's `rune` is kept, but has no control. The checks and the export (`FIELDS` in `codec.ts`) are typed over every key of `QuestDef`: a new field does not compile until both know it.

## Keyboard Shortcuts

`?` in the editor shows them all: it is written from the same table (`editor/ui/shortcuts.ts`) as the key handler, the menus and the tooltips. The main ones:

| Key | Tool / Action |
| --- | --- |
| `V` / `A` | Select / Move · Select Area |
| `B` / `,` / `Shift+B` | Paint Tiles · a Path · Line |
| `R` / `S` / `G` / `Shift+C` | Rectangle Fill · Stamp Room Shape · Flood Fill · Corridor |
| `E` / `I` | Erase · Eyedropper |
| `Shift+D` / `Shift+L` | Measure · Line of Sight |
| `D` `M` `C` `H` `J` `Y` | Door, Monster, Chest, Trader, Villager, Scenery |
| `F` `T` `P` `O` `W` `K` | Furniture, Trap, Altar / Shrine, Terrain, Room Piece, Floor Key |
| `1`–`4` `X` `N` `U` | Hero Starts, Exit Stair, Companion, Trigger Spawn |
| `Q` / `Shift+Q` | Rotate · Mirror (selection, or what is being placed) |
| Arrows / `Shift`+arrows | Move the selection by 1 · by 5 |
| `Ctrl/Cmd` + `X` `C` `V` `D` `A` | Cut, Copy, Paste, Duplicate, Select Every Object |
| `Shift` + `A` `S` `R` `P` | Select All Alike, Select What Is in the Room, Replace, Ready Pieces |
| `Ctrl/Cmd+K` | Find Anything |
| `Shift+1` `2` `3` | Map · Campaign · Story |
| `Shift+4` `5` `6` | Blueprint, both, 3D |
| `Shift` + `I` `O` `U` `E` `T` `N` | Inspect, Outline, Quest, Events, Cast, Scenario tab |
| `Page Up` / `Page Down` | Previous / next chapter |
| `Ctrl/Cmd+Enter` / `Ctrl/Cmd+Shift+Enter` | Playtest · Play from… |
| `0` / `Z` / `L` / `Shift+M` | Fit · Zoom to Selection · Cast preview · Small map |
| `Shift+H` | Versions and History |
| `Delete` / `Backspace` | Delete what is selected |
| `Ctrl/Cmd+Z` / `Ctrl/Cmd+Shift+Z` | Undo / Redo |

## Architecture

- `editor/core/` — Pure, deterministic data layer (no DOM, React, or Three.js): `types.ts`, `catalog.ts`, `objects.ts` (what lies on a map, one row a kind), `selecting.ts`, `fragment.ts` (pieces copied, turned and read), `laying.ts` (laying one down, with `freeNames.ts` and `joining.ts`), `tools.ts` (what a tool does to a tile), `prefabs.ts`, `readyPieces.ts`, `digging.ts`, `replace.ts`, `measuring.ts`, `outline.ts`, `snapshots.ts`, `describe.ts` (names of the undo steps), `toolGroups.ts` (the rail's groups), `lastPlace.ts` (where the author was), `grid.ts`, `terrain.ts`, `ops.ts`, `places.ts` (villagers, peace, scenery), `facts.ts` (every fact the chapters give, and what a company may know by then), `placeTemplates.ts` (with `landTemplates.ts` and `templateKit.ts`), `cast.ts` (what a seed draws, and the report), `validate.ts`, `history.ts`, `codec.ts`, `eyedropper.ts`, `gameText.ts` (the game's own texts by key), `french.ts` (its spaces before the marks), `locateError.ts` (where on the map a fault is), `talks.ts` (changing, checking and drawing conversations), `talkTemplates.ts` (with `talkVoices.ts`, the lands' ways of saying them), `lands.ts` (which land a thing belongs to, and lists grouped by land), `textTable.ts` (every text, and its CSV), `storage.ts`. For a whole campaign: `conditions.ts`, `chapters.ts`, `stats.ts`, `preflight.ts`. What the game reads too (the pack's shape, the checks on a file, the library, the bundled scenarios, the texts' keys, the next chapter) is in `src/scenario/`, which imports nothing of the editor.
- `editor/runtime/` — Ephemeral registration bridge (`questRegistry.ts`; a quest is registered under its own id, since a game's draw depends on the id and the seed) and async AI bot runner (`simulator.ts`). `campaignSimulator.ts` plays a whole pack, `campaignRunner.ts` and `campaignWorker.ts` share it among workers, `trace.ts` counts what a game did on each tile. Always restores the registered quests, `en` and `fr` on dispose.
- `editor/ui/` — Scoped studio React UI (`.ed-*` classes, isolated from `<Game>` styles; all its style sheets are loaded together, so a class name must be new in every one of them). `Pickers.tsx` holds the monster and find pickers, which build only the rows in view; `WorkspaceBar.tsx` the bar and switch the three workspaces share, `Menu.tsx` every menu, `CastPanel.tsx` the Cast tab, `story/` the story workspace, `EditorApp.tsx` puts the workspace together from `app/` (hooks for state and commands, the bars and panes), `BlueprintCanvas.tsx` the map from `blueprint/` (`draw*.ts`, one module a layer; camera, pointer, fingers and strokes), `viewport/` the 3D view's stage, `playtest/` the playtest's run and bars, `usePackHistory.ts` every edit and its undo step, `useAutosave.ts` the saving, `shortcuts.ts` every command and its keys, `useMapStudio.ts` and `mapGestures.ts` the work on many objects and areas, `inspector/` one file per card of the inspector, `previewModels.ts` the models of the 3D preview, `previewStage.ts` its scene and loop, `useModelPreview.ts` and `PreviewTools.tsx` its state and buttons. `ToolPalette.tsx` picks the palette of the tool in hand (`RoomPalettes.tsx`, `ObjectPalettes.tsx`, `PlacePalettes.tsx`, made of `paletteParts.tsx`); each dialog has a file of its own, in the shell of `Dialog.tsx`; `useWorkspaceKeys.ts` the keys of the story and the campaign.
- **A new kind of object** is one row in `KINDS` (`core/objects.ts`): moving, copying, turning, cropping, counting, the outline, hiding, locking and the small pictures read it. Besides: its `Selection` in `types.ts`, `entitiesAtTile` and `eraseAtTile` (`ops.ts`), the keys `parseFragment` reads (`fragment.ts`), its `tool.<id>` in `shortcuts.ts`, its place in `core/toolGroups.ts` and its settings in `ToolPalette.tsx`, its drawing in `blueprint/drawEntities.ts` or its neighbours (behind `vis`) and its inspector card.
- `tests/editor/` — Vitest unit test suites covering grid ops, entity CRUD, terrain compaction, undo/redo, codecs, validation, quick fixes, hostile files, storage, reachability, the cast preview, conversations, the text table and its CSV, the campaign's tools, and registry teardown.
