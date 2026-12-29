// The quest's board as a flat plan, for a phone beside a shared screen: what the company has explored, as large
// as a finger needs it, with the same lights on it as the 3D table's (render/scene/world.ts) and answering
// the same taps. A finger moves it, two make it larger or smaller.
import { HEROES } from '../../../content/heroes';
import { furnitureTiles } from '../../../engine/board';
import { boardOfState, folkOf, heroAt, monsterAt, questOf, visibleOf } from '../../../engine/queries';
import { TERRAINS, type GameState, type HeroClass, type MonsterState, type Terrain } from '../../../engine/types';
import { portraitUrl } from '../../../lib/portraitUrl';
import type { Highlights } from '../../../render/scene/overlay';
import type { OmenSign } from '../../../render/scene/omenSigns';
import type { CameraView, PickResult } from '../../../render/scene/world';
import { drawGround, drawMarks, exploredBox, signs } from '../../hud/levelPlan';
import type { Board } from '../../screens/game/board';
import { freeBox } from '../../hud/GoalPointer';
import { monsterName, tr } from '../../text';

/** Pixels a tile, at each step of the view's button. */
const CELL: Record<Exclude<CameraView, 'top'>, number> = { table: 46, iso: 34, hero: 64 };
const LEAST = 14;
const MOST = 90;
/** A finger that moved less than this has tapped. */
const STILL = 9;
/** So near a door's edge, in tiles, a tap means the door. */
const AT_DOOR = 0.27;

const GROUND: Record<Terrain, string> = {
  water: '#2b6480', rubble: '#7d7364', chasm: '#050304', embers: '#b0431a', dark: '#17131e', bridge: '#8a673b', mud: '#5d4526', ice: '#a5cbdc',
  brambles: '#48662f', web: '#a9a3b8', bones: '#b3a688', acid: '#779f2e', grass: '#567239', oil: '#1c1915',
};

const faces = new Map<HeroClass, HTMLImageElement>();
/** A hero's portrait, once it is there; `then` is told when it is. */
function face(id: HeroClass, then: () => void): HTMLImageElement | null {
  let img = faces.get(id);
  if (!img) {
    faces.set(id, (img = new Image()));
    img.src = portraitUrl(id);
  }
  if (img.complete) return img.naturalWidth ? img : null;
  img.addEventListener('load', then, { once: true });
  return null;
}

const SMALL = new Set(['the', 'of', 'a', 'and', 'le', 'la', 'les', 'l', 'de', 'du', 'des', 'd', 'aux', 'et']);
/** Two letters of a foe's name: their tip tells the rest. */
export function letters(name: string): string {
  const words = name.split(/[\s'’-]+/).filter((w) => w && !SMALL.has(w.toLowerCase()));
  const two = words.length > 1 ? words[0][0] + words[1][0] : (words[0] ?? name).slice(0, 2);
  return two[0].toUpperCase() + two.slice(1);
}

export class FlatBoard implements Board {
  alive = true;
  /** The middle of the view, in tiles, and a tile's size. */
  private at = { x: 0, y: 0 };
  private cell = CELL.table;
  private lights: Highlights = {};
  private aims = new Set<string>();
  private omens: readonly OmenSign[] = [];
  private frame = 0;
  private glide = 0;
  private fingers = new Map<number, { x: number; y: number }>();
  private moved = 0;
  private stop: () => void;

  constructor(
    private cv: HTMLCanvasElement,
    private s: GameState,
    private o: { still: boolean; onPick(p: PickResult, kind: 'hover' | 'click'): void }
  ) {
    const h = s.heroes.find((x) => x.id === s.active);
    if (h) this.at = { x: h.x + 0.5, y: h.y + 0.5 };
    const on = <K extends keyof HTMLElementEventMap>(k: K, f: (e: HTMLElementEventMap[K]) => void, more?: AddEventListenerOptions) => {
      cv.addEventListener(k, f, more);
      return () => cv.removeEventListener(k, f, more);
    };
    const offs = [
      on('pointerdown', this.down),
      on('pointermove', this.move),
      on('pointerup', this.up),
      on('pointercancel', (e) => void this.fingers.delete(e.pointerId)),
      on('wheel', (e) => {
        e.preventDefault();
        this.zoom(e.deltaY > 0 ? 1.12 : 0.9);
      }, { passive: false }),
    ];
    const ro = new ResizeObserver(() => this.draw());
    ro.observe(cv);
    this.stop = () => {
      ro.disconnect();
      for (const off of offs) off();
    };
    this.draw();
  }

  dispose() {
    this.alive = false;
    this.stop();
    cancelAnimationFrame(this.frame);
    cancelAnimationFrame(this.glide);
  }

  // ---------------------------------------------------------------- what the quest's screen asks

  sync(s: GameState) {
    const was = this.s.heroes.find((h) => h.id === s.active);
    this.s = s;
    this.draw();
    // the view follows a hero who walks near its edge
    const h = s.heroes.find((x) => x.id === s.active);
    if (!h || !was || (h.x === was.x && h.y === was.y)) return;
    const [p, f, near] = [this.tileOnScreen(h.x, h.y), this.free(), this.cell * 2];
    if (p.x < f.left + near || p.x > f.right - near || p.y < f.top + near || p.y > f.bottom - near) this.focus(h.x, h.y);
  }
  wait = (sec: number) => new Promise<void>((done) => setTimeout(done, sec * 1000));
  setHighlights(h: Highlights) {
    this.lights = { ...h, reach: [...(h.reach ?? [])] };
    this.draw();
  }
  setTargets(keys: readonly string[]) {
    this.aims = new Set(keys);
    this.draw();
  }
  /** (what the foes mean to do is on the heroes' cards) */
  setPlans() {}
  setOmens(omens: readonly OmenSign[]) {
    this.omens = omens;
    this.draw();
  }

  focus(x: number, y: number, instant = false) {
    cancelAnimationFrame(this.glide);
    const [from, to, start] = [this.at, { x: x + 0.5, y: y + 0.5 }, performance.now()];
    if (instant || this.o.still) return this.look(to);
    const step = (now: number) => {
      const k = Math.min(1, (now - start) / 240);
      const e = k * (2 - k);
      this.look({ x: from.x + (to.x - from.x) * e, y: from.y + (to.y - from.y) * e });
      if (k < 1) this.glide = requestAnimationFrame(step);
    };
    this.glide = requestAnimationFrame(step);
  }
  pan(right: number, forward: number) {
    this.look({ x: this.at.x + right, y: this.at.y - forward });
  }
  /** (north stays up) */
  rotate() {}
  zoom(far: number) {
    this.size(this.cell / far);
  }
  setView(v: CameraView) {
    if (v !== 'top') this.size(CELL[v]);
    else {
      const [box, free] = [exploredBox(this.s), this.free()];
      this.size(Math.min((free.right - free.left) / box.w, (free.bottom - free.top) / box.h));
      return this.look({ x: box.x + box.w / 2, y: box.y + box.h / 2 });
    }
    const h = this.s.heroes.find((x) => x.id === this.s.active);
    if (v === 'hero' && this.lights.selected != null) {
      const { w } = boardOfState(this.s);
      this.focus(this.lights.selected % w, Math.floor(this.lights.selected / w));
    } else if (v === 'hero' && h) this.focus(h.x, h.y);
  }

  tileOnScreen(x: number, y: number) {
    const { ox, oy } = this.origin();
    return { x: (x + 0.5) * this.cell + ox, y: (y + 0.5) * this.cell + oy };
  }
  screenOf(key: string) {
    const at = this.figure(key);
    if (!at) return null;
    const p = this.tileOnScreen(at.x, at.y);
    return p.x < 0 || p.y < 0 || p.x > this.cv.clientWidth || p.y > this.cv.clientHeight ? null : { x: p.x, y: p.y - this.cell * 0.33 };
  }
  speechOf(key: string) {
    const p = this.screenOf(key);
    return p && { ...p, under: p.y + this.cell };
  }

  private figure(key: string): { x: number; y: number } | undefined {
    const { s } = this;
    const [kind, id] = [key.slice(0, key.indexOf(':')), key.slice(key.indexOf(':') + 1)];
    if (kind === 'companion') return s.companion ?? undefined;
    const all = kind === 'hero' ? s.heroes : kind === 'monster' ? s.monsters : kind === 'folk' ? folkOf(s) : kind === 'trader' ? s.traders : [];
    return all.find((x) => x.id === id);
  }

  // ---------------------------------------------------------------- the view

  /** What the bars leave free. */
  private free() {
    const cards = this.cv.closest('[data-board]')?.querySelector<HTMLElement>('.hero-cards');
    const box = cards ? freeBox(cards, 6) : null;
    return box && box.right - box.left > 80 && box.bottom - box.top > 80 ? box : { left: 0, top: 0, right: this.cv.clientWidth, bottom: this.cv.clientHeight };
  }
  private origin() {
    const f = this.free();
    return { ox: (f.left + f.right) / 2 - this.at.x * this.cell, oy: (f.top + f.bottom) / 2 - this.at.y * this.cell };
  }
  private look(at: { x: number; y: number }) {
    const b = boardOfState(this.s);
    this.at = { x: Math.max(0, Math.min(b.w, at.x)), y: Math.max(0, Math.min(b.h, at.y)) };
    this.draw();
  }
  private size(cell: number) {
    this.cell = Math.max(LEAST, Math.min(MOST, cell));
    this.draw();
  }

  // ---------------------------------------------------------------- fingers

  private down = (e: PointerEvent) => {
    cancelAnimationFrame(this.glide);
    this.cv.setPointerCapture(e.pointerId);
    if (!this.fingers.size) this.moved = 0;
    this.fingers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    // (a second finger is no tap)
    if (this.fingers.size > 1) this.moved = Infinity;
  };
  private move = (e: PointerEvent) => {
    const was = this.fingers.get(e.pointerId);
    if (!was) {
      if (e.pointerType === 'mouse') this.o.onPick(this.pick(e.clientX, e.clientY), 'hover');
      return;
    }
    const now = { x: e.clientX, y: e.clientY };
    const [dx, dy] = [now.x - was.x, now.y - was.y];
    const others = [...this.fingers].filter(([id]) => id !== e.pointerId).map(([, p]) => p);
    this.fingers.set(e.pointerId, now);
    this.moved += Math.hypot(dx, dy);
    if (this.moved < STILL) return;
    if (others.length) {
      const [o] = others;
      this.size((this.cell * Math.hypot(now.x - o.x, now.y - o.y)) / Math.max(1, Math.hypot(was.x - o.x, was.y - o.y)));
    }
    const share = this.cell * this.fingers.size;
    this.look({ x: this.at.x - dx / share, y: this.at.y - dy / share });
  };
  private up = (e: PointerEvent) => {
    if (!this.fingers.delete(e.pointerId) || this.moved >= STILL) return;
    this.o.onPick(this.pick(e.clientX, e.clientY), 'click');
  };

  /** What a point of the page stands on. */
  pick(px: number, py: number): PickResult {
    const { s } = this;
    const b = boardOfState(s);
    const r = this.cv.getBoundingClientRect();
    const { ox, oy } = this.origin();
    const [fx, fy] = [(px - r.left - ox) / this.cell, (py - r.top - oy) / this.cell];
    const [x, y] = [Math.floor(fx), Math.floor(fy)];
    if (x < 0 || y < 0 || x >= b.w || y >= b.h) return { tile: null, figure: null, door: null };
    const tile = y * b.w + x;
    const foe = visibleOf(s)[tile] ? monsterAt(s, x, y) : undefined;
    const hero = heroAt(s, x, y);
    const figure = foe ? (`monster:${foe.id}` as const) : hero ? (`hero:${hero.id}` as const) : null;
    // its sides: north, east, south, west
    const sides = [fy - y, x + 1 - fx, y + 1 - fy, fx - x];
    const near = sides.indexOf(Math.min(...sides));
    const door = !figure && sides[near] < AT_DOOR && s.explored[tile] === 1 ? s.doors[b.edge[tile * 4 + near]] : undefined;
    return { tile, figure, door: door && !(door.secret && !door.found) ? door.id : null };
  }

  // ---------------------------------------------------------------- drawing

  private draw = () => {
    if (this.frame || !this.alive) return;
    this.frame = requestAnimationFrame(() => {
      this.frame = 0;
      if (this.alive) this.paint();
    });
  };

  private paint() {
    const { cv, s, cell } = this;
    const [w, h] = [cv.clientWidth, cv.clientHeight];
    const dpr = Math.min(2, devicePixelRatio || 1);
    if (cv.width !== Math.round(w * dpr) || cv.height !== Math.round(h * dpr)) {
      cv.width = Math.round(w * dpr);
      cv.height = Math.round(h * dpr);
    }
    const g = cv.getContext('2d');
    if (!g) return;
    const b = boardOfState(s);
    const { ox, oy } = this.origin();
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.fillStyle = '#0b0807';
    g.fillRect(0, 0, cv.width, cv.height);
    g.setTransform(dpr, 0, 0, dpr, ox * dpr, oy * dpr);
    const x0 = Math.max(0, Math.floor(-ox / cell));
    const y0 = Math.max(0, Math.floor(-oy / cell));
    const box = { x: x0, y: y0, w: Math.max(0, Math.min(b.w, Math.ceil((w - ox) / cell)) - x0), h: Math.max(0, Math.min(b.h, Math.ceil((h - oy) / cell)) - y0) };
    const inBox = (x: number, y: number) => x >= box.x && y >= box.y && x < box.x + box.w && y < box.y + box.h;
    const seen = (x: number, y: number) => inBox(x, y) && s.explored[y * b.w + x] === 1;
    const vis = visibleOf(s);
    const q = questOf(s);
    const { dot, shape } = signs(g, cell);

    /** Fills some tiles, a little inside their edges. */
    const tiles = (of: Iterable<number> | undefined, fill: string | null, ring?: string, inset = 0.05) => {
      for (const i of of ?? []) {
        const [x, y] = [i % b.w, Math.floor(i / b.w)];
        if (!seen(x, y)) continue;
        const r = [(x + inset) * cell, (y + inset) * cell, (1 - 2 * inset) * cell, (1 - 2 * inset) * cell] as const;
        if (fill) {
          g.fillStyle = fill;
          g.fillRect(...r);
        }
        if (ring) {
          g.strokeStyle = ring;
          g.lineWidth = Math.max(1.5, cell / 18);
          g.strokeRect(...r);
        }
      }
    };
    /** Slanted bars: what is about to fall there. */
    const hatched = (of: Iterable<number>, colour: string) => {
      for (const i of of) {
        const [x, y] = [i % b.w, Math.floor(i / b.w)];
        if (!seen(x, y)) continue;
        g.save();
        g.beginPath();
        g.rect(x * cell + 1, y * cell + 1, cell - 2, cell - 2);
        g.clip();
        g.strokeStyle = colour;
        g.lineWidth = cell / 11;
        g.beginPath();
        for (let k = -1; k < 2; k += 0.34) {
          g.moveTo((x + k) * cell, (y + 1) * cell);
          g.lineTo((x + k + 1) * cell, y * cell);
        }
        g.stroke();
        g.restore();
      }
    };

    drawGround(g, s, cell, box);
    // the ground's own kinds, then what stands on it
    for (let y = box.y; y < box.y + box.h; y++)
      for (let x = box.x; x < box.x + box.w; x++) {
        if (!seen(x, y)) continue;
        // (steps are counted by eye)
        g.strokeStyle = 'rgba(20,14,8,0.34)';
        g.lineWidth = 1;
        g.strokeRect(x * cell + 0.5, y * cell + 0.5, cell - 1, cell - 1);
        const kind = s.terrain[y * b.w + x];
        if (!kind) continue;
        g.globalAlpha = 0.7;
        g.fillStyle = GROUND[TERRAINS[kind - 1]];
        g.fillRect((x + 0.07) * cell, (y + 0.07) * cell, cell * 0.86, cell * 0.86);
        g.globalAlpha = 1;
      }
    for (const c of s.coals ?? []) tiles(c.tiles, 'rgba(224,84,24,0.55)');
    for (const [n, f] of q.furniture.entries()) {
      const at = furnitureTiles(f).filter(([x, y]) => seen(x, y));
      if (!at.length) continue;
      g.fillStyle = '#2a2019';
      g.strokeStyle = '#8d7657';
      g.lineWidth = Math.max(1, cell / 24);
      g.beginPath();
      g.roundRect((f.x + 0.1) * cell, (f.y + 0.1) * cell, ((f.w ?? 1) - 0.2) * cell, ((f.h ?? 1) - 0.2) * cell, cell * 0.14);
      g.fill();
      g.stroke();
      if (f.type === 'brazier') dot(f.x, f.y, cell * 0.2, s.kindled.includes(`f${n}`) ? '#ff9a3a' : '#6d6152');
    }

    // where the hero can go, and what can be picked
    const l = this.lights;
    tiles(l.guarded, 'rgba(120,190,255,0.2)', 'rgba(120,190,255,0.55)');
    tiles(l.reach, 'rgba(255,214,130,0.3)', 'rgba(255,214,130,0.42)');
    tiles(l.tiles, 'rgba(150,130,255,0.32)', 'rgba(190,175,255,0.75)');
    tiles(l.aoe, 'rgba(255,110,40,0.34)');
    tiles(l.path, 'rgba(255,230,160,0.45)');
    tiles(l.allies, null, '#7fe0a8');
    hatched([...s.vents, ...s.masonry, ...s.cracks], 'rgba(255,166,59,0.6)');
    for (const o of this.omens) {
      hatched(o.tiles, o.now ? 'rgba(255,59,82,0.75)' : 'rgba(255,166,59,0.7)');
      tiles(o.havens, null, '#9fe8d0', 0.12);
    }

    drawMarks(g, s, cell);
    for (const t of s.traps) {
      if (!t.found || t.spent || !seen(t.x, t.y)) continue;
      g.strokeStyle = '#ff6a4a';
      g.lineWidth = cell / 12;
      g.beginPath();
      g.moveTo((t.x + 0.28) * cell, (t.y + 0.28) * cell);
      g.lineTo((t.x + 0.72) * cell, (t.y + 0.72) * cell);
      g.moveTo((t.x + 0.72) * cell, (t.y + 0.28) * cell);
      g.lineTo((t.x + 0.28) * cell, (t.y + 0.72) * cell);
      g.stroke();
    }
    for (const c of s.chests) {
      if (!seen(c.x, c.y)) continue;
      g.globalAlpha = c.opened ? 0.45 : 1;
      g.fillStyle = '#7a4a1e';
      g.strokeStyle = '#ffcf7a';
      g.lineWidth = cell / 16;
      g.beginPath();
      g.roundRect((c.x + 0.2) * cell, (c.y + 0.28) * cell, cell * 0.6, cell * 0.46, cell * 0.07);
      g.fill();
      g.stroke();
      g.beginPath();
      g.moveTo((c.x + 0.2) * cell, (c.y + 0.46) * cell);
      g.lineTo((c.x + 0.8) * cell, (c.y + 0.46) * cell);
      g.stroke();
      g.globalAlpha = 1;
    }
    for (const p of s.props) if (seen(p.x, p.y)) shape(p.x, p.y, ring(6, cell * 0.36), p.sealed ? '#4d4438' : '#c9b6ff', '#1a120c', cell / 14);
    for (const p of s.pieces) {
      if (p.gone || p.hidden || p.type === 'bridge' || !seen(p.x, p.y)) continue;
      if (p.type === 'barrel') dot(p.x, p.y, cell * 0.3, '#8a4a22', '#ff9a4a');
      else shape(p.x, p.y, ring(4, cell * 0.32), p.on ? '#4d4438' : '#8fd0c0', '#1a120c', cell / 14);
    }
    for (const x of [...s.loot, ...s.dropped, ...(s.keys ?? [])]) if (seen(x.x, x.y)) shape(x.x, x.y, star(cell * 0.26), '#ffe08a', '#1a120c', cell / 20);
    for (const m of s.smoke) if (inBox(m.x, m.y)) {
      g.fillStyle = 'rgba(190,190,200,0.28)';
      g.beginPath();
      g.arc((m.x + 0.5) * cell, (m.y + 0.5) * cell, (m.r + 0.5) * cell, 0, Math.PI * 2);
      g.fill();
    }

    // who is there
    const { companion } = s;
    if (companion && !companion.escaped && seen(companion.x, companion.y)) dot(companion.x, companion.y, cell * 0.34, '#a9c4e0', '#fff3d6');
    for (const m of s.monsters) if (m.alive && inBox(m.x, m.y) && vis[m.y * b.w + m.x]) this.foe(g, m);
    for (const h of s.heroes) if (h.alive && !h.escaped && inBox(h.x, h.y)) this.hero(g, h.id, h.x, h.y, h.downed !== undefined, h.y * b.w + h.x === l.selected);
    tiles(l.targets, null, '#ff5a3a', 0.03);
  }

  private round(g: CanvasRenderingContext2D, x: number, y: number, r: number) {
    g.beginPath();
    g.arc((x + 0.5) * this.cell, (y + 0.5) * this.cell, r, 0, Math.PI * 2);
  }

  private hero(g: CanvasRenderingContext2D, id: HeroClass, x: number, y: number, down: boolean, up: boolean) {
    const { cell } = this;
    const r = cell * 0.4;
    const img = face(id, this.draw);
    g.save();
    this.round(g, x, y, r);
    g.fillStyle = HEROES[id].color;
    g.fill();
    g.clip();
    if (img) g.drawImage(img, (x + 0.5) * cell - r, (y + 0.5) * cell - r, 2 * r, 2 * r);
    if (down) {
      g.fillStyle = 'rgba(90,8,4,0.66)';
      g.fill();
    }
    g.restore();
    this.round(g, x, y, r);
    g.lineWidth = cell * (up ? 0.1 : 0.06);
    g.strokeStyle = up ? '#fff3d6' : HEROES[id].color;
    g.stroke();
    if (this.aims.has(`hero:${id}`)) this.aim(g, x, y, '#7fe0a8');
  }

  private foe(g: CanvasRenderingContext2D, m: MonsterState) {
    const { cell } = this;
    const [cx, cy] = [(m.x + 0.5) * cell, (m.y + 0.5) * cell];
    this.round(g, m.x, m.y, cell * (m.boss ? 0.46 : 0.4));
    g.fillStyle = '#4a120a';
    g.fill();
    g.lineWidth = cell * 0.06;
    g.strokeStyle = m.boss || m.name ? '#ffcf6a' : '#e0482c';
    g.stroke();
    g.fillStyle = '#ffe6d4';
    g.font = `700 ${cell * 0.36}px Georgia, serif`;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(letters(tr(monsterName(m))), cx, cy - cell * 0.04);
    // what Body it has left
    const w = cell * 0.56;
    g.fillStyle = '#140806';
    g.fillRect(cx - w / 2, cy + cell * 0.22, w, cell * 0.1);
    g.fillStyle = '#ff5a3a';
    g.fillRect(cx - w / 2, cy + cell * 0.22, (w * Math.max(0, m.body)) / m.maxBody, cell * 0.1);
    if (this.aims.has(`monster:${m.id}`)) this.aim(g, m.x, m.y, '#ffd25a');
  }

  private aim(g: CanvasRenderingContext2D, x: number, y: number, colour: string) {
    this.round(g, x, y, this.cell * 0.49);
    g.lineWidth = this.cell * 0.055;
    g.strokeStyle = colour;
    g.setLineDash([this.cell * 0.16, this.cell * 0.1]);
    g.stroke();
    g.setLineDash([]);
  }
}

/** The corners of a figure of `n` equal sides. */
const ring = (n: number, r: number): Array<[number, number]> => Array.from({ length: n }, (_, i) => [r * Math.sin((2 * Math.PI * i) / n), -r * Math.cos((2 * Math.PI * i) / n)]);
const star = (r: number): Array<[number, number]> => ring(8, r).map(([x, y], i) => (i % 2 ? [x * 0.42, y * 0.42] : [x, y]));
