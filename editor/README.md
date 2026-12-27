# Ashen Vaults · Level Editor & Scenario Studio

A standalone level editor and multi-chapter scenario creator for **Ashen Vaults**, running directly on the existing Vite dev server (`npm run dev` → `http://localhost:5291/editor/`).

## Quick Start

```sh
npm run dev
# Open http://localhost:5291/editor/
```

The editor auto-saves your active scenario pack to `localStorage` under `asheneditor.*` (it never writes the game's `ashenvaults.*` saves). A saved scenario it cannot read is kept aside under `asheneditor.refused` and said, not lost.

## Features

- **2D Blueprint Canvas**: High-DPI architectural grid with smooth pan (`Space+Drag` or middle-drag) and zoom-to-cursor (`Scroll` / `+` / `-` / `0` Fit), themed room colors & letter watermarks, thick region walls, terrain overlays, furniture footprints with rotation indicator, distinct door glyphs, **curved wiring links** (lever→portcullis, runestone/sconce→rune door, key→locked door), **reachability heatmap**, drag-to-move entities, continuous brush strokes with undo coalescing, rectangle drag preview, and room shape stamps.
- **Live 3D Tabletop Preview**: Embeds the game's real Three.js `World` renderer (`src/render/scene/world.ts`) with camera presets (`ISO` / `TABLE` / `TOP`), `Whole` map framing, `Start` room focus, toggleable `Light` (even work light), `Fog` preview, quality selector, click-to-select tile sync, and live FPS / draw-call / triangle readouts.
- **Full Entity & Scenario Editing**:
  - Doors (wooden, secret, illusory wall, portcullis, locked, stuck, rune-sealed, hidden passage).
  - All 300 monsters (17 base kinds, 283 catalogue creatures): search in English or French, filter by habitat, tier, named foes and lords, with picture, stats and strength. Custom stats, boss phase 2, key carriers.
  - **Story foes**: a monster marked so is the same in every game, as are bosses, key carriers and monsters with an id. The others, when they stand in a room, are drawn anew each game from the quest's habitats.
  - Quest settings for what each game draws: habitats (with those that suit the setting and depth first), depth (0 to 2, or from the order), prize (none, random, or a chosen find or rune) and wanderer.
  - Chests of any kind on any quest: gold, consumables, valuables, relics, traps, keys, finds chosen by hand (search, category, tier, rule text) or a find always drawn (`bounty`).
  - **Traders** (smith, apothecary, jeweller, scribe, peddler) placed on the map like any other object, with what they deal in.
  - **The open air** (village, forest, peaks, streets): trodden paths, foes in **bands** (what a room is under ground), scenery on the rock (houses, tents, stones: placed, turned, resized, dragged; it takes the free ground it is put on), and **villagers**, with a name of their own if wanted and a condition for being there (facts of the chapters before: `won:<quest>` or something said).
  - **Peaceful places**: no foes, no events, all in sight; the chapter is done when the company leaves.
  - All 16 furniture types with rotatable footprints, traps, ward altars, shrines, room pieces (barrels, chandeliers, levers, statues, multi-tile bridges, runestones, sconces), floor keys, starts, exit stair, companion.
  - Triggers (`round`, `sealed`, `every`, monster spawns, rising water floods) and side quests.
  - Multi-chapter **Scenario Packs** with bilingual **EN / FR localization** and live French typography lint + 1-click Auto-Fix.
- **Story** (the Story button of the top bar):
  - **Conversations** for each villager of a chapter, as a graph or a list of lines: what is said, the answers and where they lead, their price, gold, items and the facts they make remembered, the conditions on facts, the villager's name. Four templates and the vale's own talks to start from. The preview plays a talk with the facts one ticks, in English or French. A quest without `talks` leaves a villager their words of the vale on a vale board, and silence elsewhere.
  - **All texts** of the scenario in one table, English and French side by side: missing ones, French typography, those nothing uses, search, and a CSV for translators (columns `chapter,kind,key,en,fr`; an import says what it would change first).
  - The boss's line and the words of victory are in the Scenario tab.
- **Cast preview** (the Cast tab, or `L`): the foes, chest finds, prize, wanderer and traders' stock that the game of a seed draws, on the blueprint and in 3D. The playtest and the simulator meet the same for the same seed. A report over 50 games says what may turn up and how many catalogue models a game loads, with a warning above the limit for a phone (`HAUNT.figures`).
- **On a phone** (760px wide or less): one panel at a time, chosen at the foot of the screen (map, tools, inspector, 3D). One finger works the tool in hand, two pan and zoom. Sizes are in rem and grow with a large window, like the game's.
- **Templates & Procedural Generator**: Start from a blank dungeon (17×11), open a ready place under the open sky (village, forest road, mountain pass, dead streets), clone any of the 10 campaign quests or the 8 places of Harrow Vale (with their EN/FR texts), or generate a Deep Vaults floor (`long`, `vast`, `huge`, `shapes`).
- **Campaign studio** (the *Campaign* button): the whole pack on one screen, in four tabs.
  - *Board*: the chapters in order, each with a small drawing of its map, goal, foes, threat, treasure and faults. Drag them, or move them with the arrow keys on the handle. A chapter with a condition (`when`) stands on a branch; the board says when it is never or always played, or asks for something only a later chapter gives. The camp, prologue and epilogue are set beside it.
  - *Level*: a chapter's `order` is its level (0 to 9), the author's choice. It sets how deep chests, traders and drawn foes are, how much gold there is, and how foes harden. Moving a chapter does not change it; *Levels by position* numbers them again.
  - *Curves*: threat, treasure and length by chapter, with a table and plain warnings. Rounds are an estimate from the way to the goal and the threat.
  - *Simulation*: the bot plays the campaign with one company that keeps its gold and gear, trades at camp and tries again, from one or several starting companies, in background workers. A report by chapter, and what to tune.
  - *Publish check*: rules, conditions, texts in both languages, reach, balance, phone, size, and whether the file reads back whole; then the export for the game's Custom scenarios screen. Only errors stop the export.
- **Heatmap**: after a simulation, where the heroes walked, lost Body and fell, on the blueprint.
- **Play from…**: a playtest from any tile, with the company the chapters before would leave, or on through the next chapters to the end.
- **Validation & Quick Fixes**: Runs the game's real `validateQuest` engine with clickable jump-to-tile diagnostics and 1-click quick fixes (prune unused themes, fix FR typography, sync strongbox locks, fill missing start tiles, link boss target id, move badly placed traders, drop habitats that draw nothing, move a villager nobody can reach, give scenery its rock, take the foes out of a peaceful place).
- **AI Balance Simulator**: Runs the official AI bot (`tests/bot.ts`) headlessly across 5, 10, or 20 seeds with configurable party kits, which may include finds.
- **Live Playtest Sandbox**: Mounts the real `<Game>` screen in sandbox mode (`setSandbox(true)`) with party kit selector, optional finds, seed control, restart, and victory/defeat results overlay.
- **Import / Export**: Generates idiomatic TypeScript quest files (`src/content/quests/*.ts`), EN/FR i18n snippets, full ScenarioPack JSON, ASCII overviews, and imports ScenarioPack v1 or standalone QuestDef JSON. An imported file is checked whole first (`core/questSchema.ts`: every name, number and tile, maps up to 256 × 256); one that is broken or names something the game does not know is refused, with the place of the fault. Fields nobody knows are left out, and the editor says which. The checks and the export (`FIELDS` in `codec.ts`) are typed over every key of `QuestDef`: a new field does not compile until both know it.

## Keyboard Shortcuts

| Key | Tool / Action |
| --- | --- |
| `V` | Select / Move |
| `B` | Paint Tiles |
| `R` | Rectangle Fill |
| `S` | Stamp Room Shape |
| `G` | Flood Fill |
| `E` | Erase |
| `I` | Eyedropper |
| `D` | Door |
| `M` | Monster |
| `C` | Chest |
| `H` | Trader |
| `J` | Villager |
| `Y` | Scenery |
| `F` | Furniture |
| `T` | Trap |
| `P` | Altar / Shrine |
| `O` | Terrain |
| `W` | Room Piece |
| `K` | Floor Key |
| `1`–`4` | Hero Start Slot |
| `X` | Exit Stair |
| `N` | Companion |
| `U` | Trigger Spawn |
| `Q` | Rotate furniture or scenery / placement |
| `L` | Show or hide the cast preview |
| `0` | Fit map to view |
| `Delete` / `Backspace` | Delete selected object |
| `Ctrl/Cmd+Z` / `Ctrl/Cmd+Shift+Z` | Undo / Redo |

## Architecture

- `editor/core/` — Pure, deterministic data layer (no DOM, React, or Three.js): `types.ts`, `catalog.ts`, `grid.ts`, `terrain.ts`, `ops.ts`, `places.ts` (villagers, peace, scenery), `facts.ts` (what a company may know by then), `placeTemplates.ts`, `cast.ts` (what a seed draws, and the report), `validate.ts`, `history.ts`, `codec.ts`, `eyedropper.ts`, `talks.ts` (changing, checking and drawing conversations), `talkTemplates.ts`, `textTable.ts` (every text, and its CSV), `chapterTexts.ts` (the keys a chapter's texts have in the game), `parseScenario.ts` and `questSchema.ts` (the checks on a file), `storage.ts`. For a whole campaign: `campaign.ts` (the next chapter), `conditions.ts`, `chapters.ts`, `stats.ts`, `preflight.ts`. The game imports `campaign`, `bundledScenarios`, `chapterTexts`, `parseScenario`, `questSchema`, `storage` and `types`: keep them light.
- `editor/runtime/` — Ephemeral registration bridge (`questRegistry.ts`; a quest is registered under its own id, since a game's draw depends on the id and the seed) and async AI bot runner (`simulator.ts`). `campaignSimulator.ts` plays a whole pack, `campaignRunner.ts` and `campaignWorker.ts` share it among workers, `trace.ts` counts what a game did on each tile. Always restores the registered quests, `en` and `fr` on dispose.
- `editor/ui/` — Scoped studio React UI (`.ed-*` classes, isolated from `<Game>` styles). `Pickers.tsx` holds the monster and find pickers, which build only the rows in view; `CastPanel.tsx` the Cast tab, `story/` the story workspace, `usePackHistory.ts` every edit and its undo step, `inspector/` one file per card of the inspector, `previewModels.ts` the models of the 3D preview.
- `tests/editor/` — Vitest unit test suites covering grid ops, entity CRUD, terrain compaction, undo/redo, codecs, validation, quick fixes, hostile files, storage, reachability, the cast preview, conversations, the text table and its CSV, the campaign's tools, and registry teardown.
