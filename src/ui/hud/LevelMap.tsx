import { useEffect, useMemo, useRef } from 'react';
import { isDelve } from '../../content/delve/spec';
import { HEROES } from '../../content/heroes';
import { EDGE_OPEN, EDGE_WALL } from '../../engine/board';
import { boardOfState, folkOf, questOf, visibleOf } from '../../engine/queries';
import type { GameState } from '../../engine/types';
import { t, useLang } from '../../i18n';
import { Modal } from '../components/Modal';
import { questT } from '../text';
import { layNames } from '../vale/names';
import { FolkMark, neighbours, type Neighbour } from './FolkNames';
import { KEYS } from './keys';
import { sidequestSpot } from '../../engine/sidequest';

const ROOM = '#6e5c45';
const CORRIDOR = '#4b4034';
const WALL = '#e2cfa5';
const DOOR = '#ff9a4a';
const FOE = '#e0482c';
const EXIT = '#8fd0ff';
const TRADER = '#f2e8cf';
const FOLK = '#a9c4e0';
const SIDE = '#ffd36a';
const BRAZIER_LIT = '#ff9a3a';
const BRAZIER_COLD = '#8a7a62';

/** The part of the board the map shows, in tiles. */
interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** The explored ground's bounds, two tiles around (a written quest's board is shown whole). */
function exploredBox(s: GameState): Box {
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

/**
 * Draws what the company has explored, as a plan: rooms and corridors, the walls and doors they
 * know, the heroes, the foes in sight and the way out once seen. Pure: the state in, pixels out.
 */
function drawLevelMap(cv: HTMLCanvasElement, s: GameState, cell: number, box: Box) {
  const q = questOf(s);
  const b = boardOfState(s);
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  cv.width = Math.round(box.w * cell * dpr);
  cv.height = Math.round(box.h * cell * dpr);
  cv.style.width = `${box.w * cell}px`;
  cv.style.height = `${box.h * cell}px`;
  const g = cv.getContext('2d');
  if (!g) return;
  g.setTransform(dpr, 0, 0, dpr, -box.x * cell * dpr, -box.y * cell * dpr);
  const seen = (i: number) => s.explored[i] === 1;
  const vis = visibleOf(s);
  // ground
  for (let y = 0; y < b.h; y++)
    for (let x = 0; x < b.w; x++) {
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
    const [x0, y0, x1, y1] = d === 0 ? [x, y, x + 1, y] : d === 1 ? [x + 1, y, x + 1, y + 1] : d === 2 ? [x, y + 1, x + 1, y + 1] : [x, y, x, y + 1];
    g.beginPath();
    g.moveTo(x0 * cell, y0 * cell);
    g.lineTo(x1 * cell, y1 * cell);
    g.stroke();
  };
  g.lineCap = 'square';
  for (let y = 0; y < b.h; y++)
    for (let x = 0; x < b.w; x++) {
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
  // foes in sight now (triangles for colorblind clarity, larger diamonds for bosses)
  for (const m of s.monsters) {
    if (!m.alive || !vis[m.y * b.w + m.x]) continue;
    const r = cell * (m.boss ? 0.44 : 0.34);
    shape(m.x, m.y, m.boss ? diamond(r) : [[0, -r], [r * 0.9, r * 0.78], [-r * 0.9, r * 0.78]], FOE, '#1a0a06', cell / 10);
  }
  // the company
  for (const h of s.heroes) if (h.alive && h.x >= 0) dot(h.x, h.y, cell * 0.4, HEROES[h.cls].color, h.id === s.active ? '#fff3d6' : '#1a120c');
}

/** How high a name on the plan is. */
const LABEL_H = 16;

/** The villagers' names on the plan, where there is room for them (a small sign for those who have something to tell). */
function MapNames({ people, cell, box }: { people: Neighbour[]; cell: number; box: Box }) {
  const all = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const els = [...all.current!.children] as HTMLElement[];
    for (const el of els) el.dataset.show = 'full';
    const names = people.map((p, i) => ({ id: p.key, x: (p.x - box.x + 0.5) * cell, y: (p.y - box.y + 0.5) * cell, w: els[i].offsetWidth, rank: i }));
    const dots = names.map((n) => ({ x: n.x - cell / 2, y: n.y - cell / 2, w: cell, h: cell }));
    const laid = layNames(names, { x: 0, y: 0, w: box.w * cell, h: box.h * cell }, dots, { at: [cell / 2 + 1, -cell / 2 - 1 - LABEL_H], h: LABEL_H });
    people.forEach((p, i) => {
      const { show, x, y } = laid.get(p.key)!;
      els[i].dataset.show = show === 'sign' && !p.mark ? 'none' : show;
      els[i].style.transform = `translate(calc(${x}px - 50%), ${y}px)`;
    });
  }, [people, cell, box]);
  return (
    <div ref={all} className="pointer-events-none absolute inset-0 overflow-hidden">
      {people.map((p) => (
        <span
          key={p.key}
          className="group absolute top-0 left-0 flex items-center gap-1 rounded-sm bg-[#0f0b09]/90 px-1 font-display text-[0.62rem] font-bold whitespace-nowrap text-[#f0dcb4] data-[show=none]:invisible"
          style={{ height: LABEL_H }}
        >
          {p.mark && <FolkMark kind={p.mark} size={10} />}
          <span className="group-data-[show=sign]:hidden">{p.name}</span>
        </span>
      ))}
    </div>
  );
}

/** The level plan, over the game. A tap on it moves the camera there and closes it. */
export function LevelMap({ state, onFocus, onClose }: { state: GameState; onFocus(x: number, y: number): void; onClose(): void }) {
  useLang();
  const ref = useRef<HTMLCanvasElement>(null);
  const b = boardOfState(state);
  const box = useMemo(() => exploredBox(state), [state]);
  // (a village names its people)
  const people = useMemo(() => (questOf(state).peaceful ? neighbours(state) : []), [state]);
  // the largest whole cell that fits the window (the modal's frame and title take about 200 px);
  // a vast explored part scrolls rather than shrinking below 5 px a tile
  const fit = Math.floor(Math.min((window.innerWidth - 80) / box.w, (window.innerHeight - 210) / box.h));
  const cell = Math.max(5, Math.min(26, fit));
  useEffect(() => {
    const cv = ref.current;
    if (!cv) return;
    drawLevelMap(cv, state, cell, box);
    // the active hero in the middle of the view when the plan scrolls
    const h = state.heroes.find((hh) => hh.id === state.active);
    const pane = cv.parentElement;
    if (h && pane) pane.scrollTo((h.x - box.x + 0.5) * cell - pane.clientWidth / 2, (h.y - box.y + 0.5) * cell - pane.clientHeight / 2);
  }, [state, cell, box]);
  let ground = 0;
  let explored = 0;
  for (let i = 0; i < b.region.length; i++)
    if (b.region[i] >= 0) {
      ground++;
      if (state.explored[i] === 1) explored++;
    }
  return (
    <Modal title={t('map.title')} kicker={questT(state.questId, 'title')} onClose={onClose} wide closeKey={KEYS.map[0]}>
      <div className="flex flex-col items-center gap-2">
        <div className="max-h-[calc(100dvh-210px)] max-w-full overflow-auto rounded-sm bg-[#0b0807] p-1 shadow-[inset_0_0_0_1px_rgba(200,160,110,0.25)]">
          <div className="relative">
          <canvas
            ref={ref}
            className="block cursor-crosshair touch-manipulation"
            role="img"
            aria-label={t('map.title')}
            onClick={(e) => {
              const r = e.currentTarget.getBoundingClientRect();
              const x = box.x + Math.floor((e.clientX - r.left) / cell);
              const y = box.y + Math.floor((e.clientY - r.top) / cell);
              if (x < 0 || y < 0 || x >= b.w || y >= b.h || state.explored[y * b.w + x] !== 1) return;
              onFocus(x, y);
            }}
          />
          {people.length > 0 && <MapNames people={people} cell={cell} box={box} />}
          </div>
        </div>
        <p className="text-[0.85rem] text-[#a8977a] italic">
          {t('map.hint', { n: Math.round((100 * explored) / Math.max(1, ground)) })}
          {state.sidequests?.length ? <span className="not-italic" style={{ color: SIDE }}> ◆ {t('side.map')}</span> : null}
          {state.traders.some((x) => state.explored[x.y * b.w + x.x] === 1) && <span className="not-italic" style={{ color: TRADER }}> ● {t('map.trader')}</span>}
          {folkOf(state).some((x) => state.explored[x.y * b.w + x.x] === 1) && <span className="not-italic" style={{ color: FOLK }}> ● {t('map.folk')}</span>}
        </p>
        {people.some((p) => p.mark) && (
          <ul className="flex w-full flex-col gap-1 text-[0.88rem] text-[#e3d3b4]">
            {people.map(
              (p) =>
                p.mark && (
                  <li key={p.key} className="flex items-center gap-2">
                    <FolkMark kind={p.mark} size={15} />
                    <span>
                      {p.name} {t(`folk.mark.${p.mark}`)}
                    </span>
                  </li>
                )
            )}
          </ul>
        )}
      </div>
    </Modal>
  );
}
