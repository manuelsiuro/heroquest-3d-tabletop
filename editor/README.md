# Ashen Vaults · Level Editor & Scenario Studio

A standalone level editor and multi-chapter scenario creator for **Ashen Vaults**, running directly on the existing Vite dev server (`npm run dev` → `http://localhost:5291/editor/`) with zero modifications to game code or configuration.

## Quick Start

```sh
npm run dev
# Open http://localhost:5291/editor/
```

The editor auto-saves your active scenario pack to `localStorage` under `asheneditor.*` (it never reads or writes `ashenvaults.*` game saves).

## Features

- **2D Blueprint Canvas**: High-DPI architectural grid with smooth pan (`Space+Drag` or middle-drag) and zoom-to-cursor (`Scroll` / `+` / `-` / `0` Fit), themed room colors & letter watermarks, thick region walls, terrain overlays, furniture footprints with rotation indicator, distinct door glyphs, **curved wiring links** (lever→portcullis, runestone/sconce→rune door, key→locked door), **reachability heatmap**, drag-to-move entities, continuous brush strokes with undo coalescing, rectangle drag preview, and room shape stamps.
- **Live 3D Tabletop Preview**: Embeds the game's real Three.js `World` renderer (`src/render/scene/world.ts`) with camera presets (`ISO` / `TABLE` / `TOP`), `Whole` map framing, `Start` room focus, toggleable `Light` (even work light), `Fog` preview, quality selector, click-to-select tile sync, and live FPS / draw-call / triangle readouts.
- **Full Entity & Scenario Editing**:
  - Doors (wooden, secret, illusory wall, portcullis, locked, stuck, rune-sealed, hidden passage).
  - All 17 monsters (written campaign + Deep Vaults), custom stats, boss phase 2, key carriers.
  - Chests (gold, consumables with Blender item art, relics, traps, keys, Deep Vaults kinds & valuables).
  - All 16 furniture types with rotatable footprints, traps, ward altars, shrines, room pieces (barrels, chandeliers, levers, statues, multi-tile bridges, runestones, sconces), floor keys, starts, exit stair, companion.
  - Triggers (`round`, `sealed`, `every`, monster spawns, rising water floods) and Deep Vaults side quests.
  - Multi-chapter **Scenario Packs** with bilingual **EN / FR localization** and live French typography lint + 1-click Auto-Fix.
- **Templates & Procedural Generator**: Start from a blank dungeon (17×11), clone any of the 10 official campaign quests (with their EN/FR texts), or generate a Deep Vaults floor (`long`, `vast`, `huge`, `shapes`).
- **Validation & Quick Fixes**: Runs the game's real `validateQuest` engine with clickable jump-to-tile diagnostics and 1-click quick fixes (prune unused themes, fix FR typography, sync strongbox locks, fill missing start tiles, link boss target id).
- **AI Balance Simulator**: Runs the official AI bot (`tests/bot.ts`) headlessly across 5, 10, or 20 seeds with configurable party kits.
- **Live Playtest Sandbox**: Mounts the real `<Game>` screen in sandbox mode (`setSandbox(true)`) with party kit selector, seed control, restart, and victory/defeat results overlay.
- **Import / Export**: Generates idiomatic TypeScript quest files (`src/content/quests/*.ts`), EN/FR i18n snippets, full ScenarioPack JSON, ASCII overviews, and imports ScenarioPack v1 or standalone QuestDef JSON.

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
| `Q` | Rotate furniture / placement |
| `0` | Fit map to view |
| `Delete` / `Backspace` | Delete selected object |
| `Ctrl/Cmd+Z` / `Ctrl/Cmd+Shift+Z` | Undo / Redo |

## Architecture

- `editor/core/` — Pure, deterministic data layer (no DOM, React, or Three.js): `types.ts`, `catalog.ts`, `grid.ts`, `terrain.ts`, `ops.ts`, `validate.ts`, `history.ts`, `codec.ts`, `storage.ts`.
- `editor/runtime/` — Ephemeral registration bridge (`questRegistry.ts`) and async AI bot runner (`simulator.ts`). Always restores `QUESTS`, `en`, and `fr` on dispose.
- `editor/ui/` — Scoped studio React UI (`.ed-*` classes, isolated from `<Game>` styles).
- `tests/editor/` — Vitest unit test suites covering grid ops, entity CRUD, terrain compaction, undo/redo, codecs, validation, quick fixes, reachability, and registry teardown.
