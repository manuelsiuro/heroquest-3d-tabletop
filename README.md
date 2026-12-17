# Ashen Vaults

A 3D tabletop dungeon crawl beneath fallen Varnhold (in French: *Les Caveaux de Cendre*).
Four heroes, rune dice, twelve spells in four schools, an armory and a six-quest campaign,
in English and French. Nothing is downloaded from an asset store: the figures are built by
Blender scripts kept in this repo (eleven of the fourteen so far), and the dungeon, its
textures, the effects, the music and the sound are made by code at run time.

Play it at **https://manuelsiuro.github.io/heroquest-3d-tabletop/**. It installs as an app
(the Install button on the title screen) and works offline once loaded.

## Run

```sh
npm install        # .npmrc sets legacy-peer-deps
npm run dev        # http://localhost:5291
npm test           # Vitest: engine, content, campaign, balance bot, i18n, storage
npm run build      # type-check + production build (with the offline service worker)
npm run preview    # serve the production build at http://localhost:5292
npm run icons      # redraw the PNG icons from public/*.svg (needs rsvg-convert)
npm run models     # rebuild the figures with Blender, then pack them (see Figures)
```

## Layout

| Folder | What it holds |
| --- | --- |
| `src/engine` | The rules: a pure, deterministic reducer `step(state, action) → {state, events}`, seeded RNG, board, line of sight, paths, monster AI, campaign and quest validation. No React, Three.js or DOM. |
| `src/content` | Heroes, monsters, spells, items, treasure cards and the six quests (ASCII maps). |
| `src/i18n` | `en.ts` defines every key; `fr.ts` must cover all of them (tested). `t()`, plurals, keyboard labels. |
| `src/game` | Storage (versioned, never throws), settings, audio (`audio.ts` for effects, `soundscape.ts` for the background). |
| `src/render` | The 3D table: `scene/` (world, board, environment textures, air, fog of war), `biomes.ts` (the six quest settings), `models/` (figure loader, props, decor), `fx/` (particles, spells), `post.ts` (quality tiers), `dice3d.ts`, `title.ts`, `animator.ts` (plays engine events). |
| `blender` | The figure pipeline: `lib/` (helpers), `figures/<id>.py` (one script per figure), `src/*.blend` (editable scenes), `previews/*.jpg`. See `blender/README.md`. |
| `public/models` | The packed figures the game loads (`<id>.glb`). |
| `src/ui` | React screens and HUD; the chronicle stores translatable references, not strings. |
| `tests` | Vitest suites, including a greedy bot that plays every quest over many seeds. |
| `scripts` | `showquest.ts` (map overlay and validation), `winrates.ts` (balance report), `models.ts` and `pack-models.ts` (figure build), `glbinfo.ts` (what is inside a `.glb`). |
| `dev` | Preview pages, served by `npm run dev`: `/dev/characters.html` (figures, clips, turntable), `environments.html` (every quest with its map revealed), `audio.html` (listen to and measure each ambience), `props.html`, `fx.html`, `dice.html`, `title.html`. Not part of the build. |

## Figures

The heroes and the monsters are built in Blender 5.2 by Python scripts, so they can be
rebuilt from nothing or refined by hand. `MODELLED` in `src/render/models/figureList.ts`
lists the figures that have a model; the others (the companion, the orc and the ghoul for
now) still use the older rigs built in code (`heroes.ts`, `monsters.ts`, `rigkit.ts`).

- `npm run models` rebuilds all of them; `npm run models -- goblin orc` rebuilds some. It
  runs Blender without its window (`$BLENDER`, or the macOS app path by default), then packs
  the result (WebP textures, meshopt) into `public/models`. One figure takes about a minute.
- To refine one by hand, open `blender/src/<id>.blend`, edit, export a `.glb` to
  `blender/out/<id>.glb`, then run `npm run models:pack`. A later `npm run models` for that
  figure overwrites hand edits, so save hand-made scenes under another name.
- `tests/models.test.ts` checks each file: the eight clips (`idle`, `walk`, `attack`,
  `shoot`, `cast`, `hit`, `death`, `cheer`), the bones the game needs, one draw call, and the
  triangle and size budgets (`src/render/models/figureList.ts`).
- In the game, `src/render/models/gltfRig.ts` loads the files a quest needs before it
  starts, and adds the hit flash, the highlight ring and the ash dissolve.
- Each rebuild rewrites `blender/src/<id>.blend` (about 3 MB), so rebuild only the figures
  you changed before committing.

## Settings and rooms

Each quest has a `biome` (`src/engine/types.ts`), described in `src/render/biomes.ts`: its
stone and rock colours, fog, light colours, what drifts in the air, and how worn it is.
Each room theme has its own paving and wall style (`src/render/scene/environ.ts`); a wall
between two rooms shows each room its own side. Paving has four variants per pattern, and
floor marks (cracks, moss, soot, straw…) are scattered by the quest's seed, so a quest
always looks the same. The low quality tier leaves out marks, water and air.

## Sound

`src/game/soundscape.ts` builds the background from oscillators and noise: a low drone, an
ambience per biome, a sparse low motif, and drums and a heartbeat in combat. Open
`/dev/audio.html` to hear each ambience at both intensities and to measure it (spectral
centroid, energy below 250 Hz, peak).

## Content checks

`npx tsx scripts/showquest.ts [questId]` prints a quest map with its pieces and validation result.
`npx tsx scripts/winrates.ts [seeds] [questId]` reports bot win rates, rounds and deaths per quest.

In a dev build the game screen exposes `window.__world`, `window.__state()` and `window.__win()` for debugging in the console.

## Saves

All storage goes through `src/game/storage.ts`, which never throws. When a saved shape
changes, bump `SAVE_VERSION` and add a step to its migration (with a test in
`tests/storage.test.ts`). Settings only store the fields the player changed, so the rest
(reduced motion, language) keep following the system.

## Offline app (PWA)

- `vite-sw.ts` writes `sw.js` at build time. Its cache is named `ashen-<build hash>`, and
  older `ashen-` caches are deleted when a new version activates. A boot guard
  (`window.__ashenBooted`) reloads from the network if a cached copy fails to start.
- `public/manifest.webmanifest` sets `id` to `/heroquest-3d-tabletop/`. Keep it unique:
  other apps on `manuelsiuro.github.io` must not share it, or Chrome treats them as one app.
- Icons are drawn from `public/icon.svg` and `public/icon-maskable.svg` (`npm run icons`).

## Testing

- Layouts to check: desktop, 412×915 portrait, 915×412 landscape, and a phone's landscape
  browser view (about 780×330, where the title screen goes side by side). Narrow phones
  (under 640 px) get the one-row action bar with short labels and the tutorial tip at the top.
- On an Android phone over USB (developer options and USB debugging on):
  `adb reverse tcp:5291 tcp:5291`, then open `http://localhost:5291` in the phone's Chrome
  while `npm run dev` runs. `chrome://inspect` on the computer shows its console.
  Audio only starts after a tap, as browsers require.
- Not covered by tests: how the sound actually sounds, how the figures look (read
  `blender/previews/`), and playing quests 2–5 by hand (the bot wins them).

## Deploy

`.github/workflows/ci.yml` builds, tests and publishes `dist/` to GitHub Pages on every push
to `main`. In the repository settings, Pages must use **GitHub Actions** as its source.
Commits in this repo are authored as `msiuro`.
