# Ashen Vaults

A 3D tabletop dungeon crawl beneath fallen Varnhold (in French: *Les Caveaux de Cendre*).
Four heroes, rune dice, twelve spells in four schools, an armory and a six-quest campaign,
in English and French. Everything you see and hear is made by code: procedural models,
textures, effects, music and sound.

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
```

## Layout

| Folder | What it holds |
| --- | --- |
| `src/engine` | The rules: a pure, deterministic reducer `step(state, action) → {state, events}`, seeded RNG, board, line of sight, paths, monster AI, campaign and quest validation. No React, Three.js or DOM. |
| `src/content` | Heroes, monsters, spells, items, treasure cards and the six quests (ASCII maps). |
| `src/i18n` | `en.ts` defines every key; `fr.ts` must cover all of them (tested). `t()`, plurals, keyboard labels. |
| `src/game` | Storage (versioned, never throws), settings, procedural audio. |
| `src/render` | The 3D table: `scene/` (world, board, fog of war), `models/` (rigs, props, decor), `fx/` (particles, spells), `post.ts` (quality tiers), `dice3d.ts`, `title.ts`, `animator.ts` (plays engine events). |
| `src/ui` | React screens and HUD; the chronicle stores translatable references, not strings. |
| `tests` | Vitest suites, including a greedy bot that plays every quest over many seeds. |
| `scripts` | `showquest.ts` (map overlay and validation), `winrates.ts` (balance report). |
| `dev` | Preview pages for the 3D assets, served by `npm run dev` (for example `/dev/characters.html`, `props.html`, `fx.html`, `dice.html`, `title.html`). Not part of the build. |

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
- Not covered by tests: how the sound actually sounds, and playing quests 2–5 by hand (the
  bot wins them).

## Deploy

`.github/workflows/ci.yml` builds, tests and publishes `dist/` to GitHub Pages on every push
to `main`. In the repository settings, Pages must use **GitHub Actions** as its source.
Commits in this repo are authored as `msiuro`.
