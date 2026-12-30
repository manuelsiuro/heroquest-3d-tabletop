// The plan of what the company has explored, drawn on a canvas: the level map (LevelMap.tsx), and the board of a
// phone beside a shared screen (ui/lan/pad/flatBoard.ts).
import { isDelve } from '../../content/delve/spec';
import { HEROES } from '../../content/heroes';
import { EDGE_OPEN, EDGE_WALL } from '../../engine/board';
import { boardOfState, folkOf, monsterVisible, questOf, visibleOf } from '../../engine/queries';
import { sidequestSpot } from '../../engine/sidequest';
import type { GameState } from '../../engine/types';

const ROOM = '#6e5c45';
const CORRIDOR = '#4b4034';
const WALL = '#e2cfa5';
const DOOR = '#ff9a4a';
const FOE = '#e0482c';
const EXIT = '#8fd0ff';
export const TRADER = '#f2e8cf';
export const FOLK = '#a9c4e0';
export const SIDE = '#ffd36a';
const BRAZIER_LIT = '#ff9a3a';
const BRAZIER_COLD = '#8a7a62';

/** The part of the board the map shows, in tiles. */
export interface PlanBox {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** The explored ground's bounds, two tiles around (a written quest's board is shown whole). */
export function exploredBox(s: GameState): PlanBox {
  const b = boardOfState(s);
  let x0 = b.w;
  let y0 = b.h;
  let x1 = -1;
  let y1 = -1;
  for (let y = 0; y < b.h; y++)
    for (let x = 0; x < b.w; x++)
      if (s.explored[y * b.w + x] === 1 && b.region[y * b.w + x] >= 0) {
        if (x < x0) x0 = x;
        if (x > x1) x1 = x;
        if (y < y0) y0 = y;
        if (y > y1) y1 = y;
      }
  if (x1 < 0 || Math.max(b.w, b.h) <= 32) return { x: 0, y: 0, w: b.w, h: b.h };
  x0 = Math.max(0, x0 - 2);
  y0 = Math.max(0, y0 - 2);
  x1 = Math.min(b.w - 1, x1 + 2);
  y1 = Math.min(b.h - 1, y1 + 2);
  return { x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1 };
}

const diamond = (r: number): Array<[number, number]> => [[0, -r], [r, 0], [0, r], [-r, 0]];

/** Rooms and corridors, the walls and doors the company knows, in the tiles of `box`; one tile is `cell` wide. */
export function drawGround(g: CanvasRenderingContext2D, s: GameState, cell: number, box: PlanBox) {
  const b = boardOfState(s);
  const seen = (i: number) => s.explored[i] === 1;
  const vis = visibleOf(s);
  const [x1, y1] = [Math.min(b.w, box.x + box.w), Math.min(b.h, box.y + box.h)];
  // ground
  for (let y = box.y; y < y1; y++)
    for (let x = box.x; x < x1; x++) {
      const i = y * b.w + x;
      if (!seen(i) || b.region[i] < 0) continue;
      g.fillStyle = b.region[i] > 0 ? ROOM : CORRIDOR;
      g.fillRect(x * cell, y * cell, cell, cell);
      if (!vis[i]) {
        g.fillStyle = 'rgba(8,6,5,0.38)';
        g.fillRect(x * cell, y * cell, cell, cell);
      }
    }
  // walls and doors, on the edges of explored ground (each edge once: north and west, and the
  // south and east of the last row and column, or where the far side is unexplored)
  const line = Math.max(1, cell / 6);
  const edgeLine = (x: number, y: number, d: number) => {
    const [ax, ay, bx, by] = d === 0 ? [x, y, x + 1, y] : d === 1 ? [x + 1, y, x + 1, y + 1] : d === 2 ? [x, y + 1, x + 1, y + 1] : [x, y, x, y + 1];
    g.beginPath();
    g.moveTo(ax * cell, ay * cell);
    g.lineTo(bx * cell, by * cell);
    g.stroke();
  };
  g.lineCap = 'square';
  for (let y = box.y; y < y1; y++)
    for (let x = box.x; x < x1; x++) {
      const i = y * b.w + x;
      if (!seen(i) || b.region[i] < 0) continue;
      for (let d = 0; d < 4; d++) {
        const e = b.edge[i * 4 + d];
        if (e === EDGE_OPEN) continue;
        if (e === EDGE_WALL) {
          g.strokeStyle = WALL;
          g.lineWidth = line;
          edgeLine(x, y, d);
          continue;
        }
        const door = s.doors[e];
        if (!door) continue;
        // a secret door not found yet is wall, as far as the company knows
        if (door.secret && !door.found) {
          g.strokeStyle = WALL;
          g.lineWidth = line;
        } else {
          g.strokeStyle = door.open ? 'rgba(255,154,74,0.45)' : DOOR;
          g.lineWidth = line * 2;
        }
        edgeLine(x, y, d);
      }
    }
}

/** Signs in the middle of a tile. */
export function signs(g: CanvasRenderingContext2D, cell: number) {
  const dot = (x: number, y: number, r: number, fill: string, ring?: string) => {
    g.beginPath();
    g.arc((x + 0.5) * cell, (y + 0.5) * cell, r, 0, Math.PI * 2);
    g.fillStyle = fill;
    g.fill();
    if (ring) {
      g.lineWidth = Math.max(1, cell / 8);
      g.strokeStyle = ring;
      g.stroke();
    }
  };
  /** A figure around the middle of a tile. */
  const shape = (x: number, y: number, points: Array<[number, number]>, fill: string, ring: string, width: number) => {
    g.beginPath();
    for (const [dx, dy] of points) g.lineTo((x + 0.5) * cell + dx, (y + 0.5) * cell + dy);
    g.closePath();
    g.fillStyle = fill;
    g.fill();
    g.lineWidth = Math.max(1, width);
    g.strokeStyle = ring;
    g.stroke();
  };
  return { dot, shape };
}

/** The way out, whoever deals or talks, and the side quests, once seen. */
export function drawMarks(g: CanvasRenderingContext2D, s: GameState, cell: number) {
  const q = questOf(s);
  const b = boardOfState(s);
  const seen = (i: number) => s.explored[i] === 1;
  const vis = visibleOf(s);
  const { dot, shape } = signs(g, cell);
  // the way out, once seen
  if (q.exit && seen(q.exit[1] * b.w + q.exit[0])) {
    const [ex, ey] = q.exit;
    g.fillStyle = EXIT;
    g.fillRect((ex + 0.18) * cell, (ey + 0.18) * cell, cell * 0.64, cell * 0.64);
  }
  // the traders, once seen
  for (const x of s.traders) if (seen(x.y * b.w + x.x)) dot(x.x, x.y, cell * 0.34, TRADER, '#1a120c');
  for (const x of folkOf(s)) if (seen(x.y * b.w + x.x)) dot(x.x, x.y, cell * 0.34, FOLK, '#1a120c');
  // a delve floor's side quests, once their place is seen: a gold mark on the prisoner, the relic,
  // the champion in sight and the vault; a small fire on each of the vault's braziers
  // (a chapter's are a riddle: only those lit)
  for (const def of q.sidequests ?? []) {
    const st = s.sidequests?.find((x) => x.id === def.id);
    if (!st) continue;
    for (const id of def.braziers ?? []) {
      const f = q.furniture[Number(id.slice(1))];
      if (f && (isDelve(q.id) || s.kindled.includes(id)) && seen(f.y * b.w + f.x)) dot(f.x, f.y, cell * 0.26, s.kindled.includes(id) ? BRAZIER_LIT : BRAZIER_COLD, '#1a120c');
    }
    if (st.status !== 'open') continue;
    const [x, y] = sidequestSpot(s, q, def);
    if (def.kind === 'champion' ? !vis[y * b.w + x] : !seen(y * b.w + x)) continue;
    shape(x, y, diamond(cell * 0.46), SIDE, '#1a120c', cell / 8);
  }
}

/**
 * All of it as a plan, with the heroes and the foes in sight. Pure: the state in, pixels out.
 */
export function drawLevelMap(cv: HTMLCanvasElement, s: GameState, cell: number, box: PlanBox) {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  cv.width = Math.round(box.w * cell * dpr);
  cv.height = Math.round(box.h * cell * dpr);
  cv.style.width = `${box.w * cell}px`;
  cv.style.height = `${box.h * cell}px`;
  const g = cv.getContext('2d');
  if (!g) return;
  g.setTransform(dpr, 0, 0, dpr, -box.x * cell * dpr, -box.y * cell * dpr);
  drawGround(g, s, cell, box);
  drawMarks(g, s, cell);
  const vis = visibleOf(s);
  const { dot, shape } = signs(g, cell);
  // foes the company sees now, not one that lurks or stands in the dark (triangles for colorblind clarity, larger diamonds for bosses)
  for (const m of s.monsters) {
    if (!monsterVisible(s, vis, m)) continue;
    const r = cell * (m.boss ? 0.44 : 0.34);
    shape(m.x, m.y, m.boss ? diamond(r) : [[0, -r], [r * 0.9, r * 0.78], [-r * 0.9, r * 0.78]], FOE, '#1a0a06', cell / 10);
  }
  // the company
  for (const h of s.heroes) if (h.alive && h.x >= 0) dot(h.x, h.y, cell * 0.4, HEROES[h.cls].color, h.id === s.active ? '#fff3d6' : '#1a120c');
}
