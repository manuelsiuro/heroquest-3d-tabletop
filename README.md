# Ashen Vaults

A 3D tabletop dungeon crawl beneath fallen Varnhold (in French: *Les Caveaux de Cendre*).
Four heroes, rune dice, twelve spells in four schools, an armory and a six-quest campaign,
in English and French. Everything you see and hear is made by code: procedural models,
textures, effects, music and sound.

## Run

```sh
npm install        # .npmrc sets legacy-peer-deps
npm run dev        # http://localhost:5291
npm test           # Vitest: engine, content, campaign, balance bot, i18n, storage
npm run build      # type-check + production build (with the offline service worker)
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

## Deploy

`.github/workflows/ci.yml` builds, tests and publishes `dist/` to GitHub Pages on `main`.
