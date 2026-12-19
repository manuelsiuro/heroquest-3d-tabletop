// The Deep Vaults' doors: keys picked up, carried, dropped and turned in their lock; doors broken
// down (loud: the tide rises, sleepers wake); rune seals opened by their switch; secret ways
// found by a search or a cave flare (an illusory wall then stands open, a hidden sconce can be
// used). A written quest has none of these, so none of this runs there, except the search's
// finding of ordinary traps and secret doors (revealHidden), which it shares.

import { DOORS } from '../content/doors';
import { XP } from '../content/growth';
import { cheb } from './board';
import type { Ctx } from './ctx';
import { countHits, rollRunes } from './dice';
import { heroAtk, standable } from './queries';
import { DoorState, DX, DY, HeroState, KeyColor, MonsterState, PieceState } from './types';
import { changeDread, updateVision } from './world';
import { gainXp } from './growth';

/** Keys lying on (x, y) go to the hero who steps there. */
export function pickUpKeys(ctx: Ctx, h: HeroState, x: number, y: number) {
  const s = ctx.s;
  if (!s.keys?.some((k) => k.x === x && k.y === y)) return;
  for (const k of s.keys.filter((kk) => kk.x === x && kk.y === y)) {
    h.keys = [...(h.keys ?? []), k.key];
    ctx.ev.push({ t: 'key', hero: h.id, key: k.key, x, y });
  }
  s.keys = s.keys.filter((k) => k.x !== x || k.y !== y);
}

/** A key falls near (x, y): there, or on the nearest tile a figure could stand on. */
function dropKey(ctx: Ctx, key: KeyColor, x: number, y: number) {
  const { s, b } = ctx;
  let at = y * b.w + x;
  // a monster pushed into a chasm: its key lands on the brink
  search: for (let r = 1; r <= 3 && !standable(s, b, at); r++)
    for (let dy = -r; dy <= r; dy++)
      for (let dx = -r; dx <= r; dx++) {
        const nx = x + dx;
        const ny = y + dy;
        if (Math.max(Math.abs(dx), Math.abs(dy)) !== r || nx < 0 || ny < 0 || nx >= b.w || ny >= b.h || !standable(s, b, ny * b.w + nx)) continue;
        at = ny * b.w + nx;
        break search;
      }
  const kx = at % b.w;
  const ky = Math.floor(at / b.w);
  (s.keys ??= []).push({ key, x: kx, y: ky });
  ctx.ev.push({ t: 'keyDrop', key, x: kx, y: ky });
}

/** A fallen hero's keys fall where they fell. */
export function dropHeroKeys(ctx: Ctx, h: HeroState) {
  for (const k of h.keys ?? []) dropKey(ctx, k, h.x, h.y);
  delete h.keys;
}

/** A monster that carried a key drops it where it fell. */
export function dropMonsterKey(ctx: Ctx, m: MonsterState) {
  if (!m.key) return;
  dropKey(ctx, m.key, m.x, m.y);
  delete m.key;
}

/** The hero who opened a chest takes the key it held. */
export function takeChestKey(ctx: Ctx, h: HeroState, chest: { id: string; x: number; y: number; key?: KeyColor }) {
  if (!chest.key) return;
  h.keys = [...(h.keys ?? []), chest.key];
  ctx.ev.push({ t: 'key', hero: h.id, key: chest.key, x: chest.x, y: chest.y, chest: chest.id });
  delete chest.key;
}

/** The hero turns the key in a locked door's lock: the key stays in it (the door then opens as any door). Nothing for a door with no lock. */
export function unlockDoor(ctx: Ctx, h: HeroState, d: DoorState) {
  if (d.lock === undefined) return;
  const i = h.keys?.indexOf(d.lock) ?? -1;
  if (i < 0) return;
  h.keys!.splice(i, 1);
  if (!h.keys!.length) delete h.keys;
  ctx.ev.push({ t: 'unlock', hero: h.id, id: d.id, key: d.lock });
}

/**
 * A blow at a locked or stuck door: the hero's attack dice, each hit wearing it down; at no
 * toughness left it gives way, open for good. Loud: the tide rises and sleepers nearby wake.
 * Like any blow it carries a kindled weapon's dice and a bull tonic's, and spends them.
 */
export function bashDoor(ctx: Ctx, h: HeroState, d: DoorState) {
  const { s } = ctx;
  h.turn.acted = true;
  const n = Math.max(1, heroAtk(h));
  h.kindled = false;
  if (h.might) delete h.might;
  const dice = rollRunes(s, n);
  const hits = countHits(dice);
  const left = Math.max(0, (d.toughness ?? (d.lock !== undefined ? DOORS.lockToughness : DOORS.stuckToughness)) - hits);
  d.toughness = left;
  const woke: string[] = [];
  for (const m of s.monsters) {
    if (!m.alive || m.aware || cheb(m.x, m.y, d.x, d.y) > DOORS.wakeRange) continue;
    m.aware = true;
    m.lurking = false;
    woke.push(m.id);
  }
  ctx.ev.push({ t: 'bash', hero: h.id, id: d.id, dice, hits, left, woke });
  changeDread(ctx, DOORS.bashTide, 'bash');
  if (left > 0) return;
  d.open = true;
  d.broken = true;
  ctx.ev.push({ t: 'break', hero: h.id, id: d.id });
  gainXp(ctx, h.id, XP.door, 'door');
  updateVision(ctx);
}

/** A rune stone or a found sconce is worked: its sealed door (or hidden passage) opens. */
export function workSwitch(ctx: Ctx, h: HeroState, p: PieceState) {
  const { s } = ctx;
  h.turn.acted = true;
  p.on = true;
  const d = s.doors.find((dd) => dd.id === p.door);
  ctx.ev.push({ t: 'switch', hero: h.id, id: p.id, door: p.door ?? '' });
  if (!d || d.open) return;
  d.open = true;
  d.found = true;
  ctx.ev.push({ t: 'unseal', id: d.id });
  gainXp(ctx, h.id, XP.seal, 'seal');
  // the seal's ward goes up as light, and pushes the tide back
  if (!d.secret) changeDread(ctx, DOORS.runeTide, 'rune');
  updateVision(ctx);
}

/**
 * A search (or a cave flare's light) of an area, `inArea`, finds what is hidden there: traps, a
 * kinded chest's trap (opening it is then safe), secret doors (an illusory wall, once seen through,
 * stands open) and hidden sconces. A hidden passage (a secret rune door) is never found this way,
 * only through its sconce. Returns how many traps and how many secrets were found. `withTraps`
 * false: the secrets only (the developer tool's "reveal secrets").
 */
export function revealHidden(ctx: Ctx, inArea: (x: number, y: number) => boolean, withTraps = true): { traps: number; secrets: number } {
  const { s } = ctx;
  let traps = 0;
  if (withTraps) for (const t of s.traps) {
    if (t.found || t.spent || !inArea(t.x, t.y)) continue;
    t.found = true;
    traps++;
  }
  if (withTraps) for (const c of s.chests) {
    if (!c.kind || !c.trap || c.opened || c.trapFound || !inArea(c.x, c.y)) continue;
    c.trapFound = true;
    traps++;
  }
  let secrets = 0;
  let opened = false;
  for (const d of s.doors) {
    if (!d.secret || d.found || d.rune) continue;
    if (!inArea(d.x, d.y) && !inArea(d.x + DX[d.d], d.y + DY[d.d])) continue;
    d.found = true;
    if (d.illusory) d.open = opened = true;
    secrets++;
  }
  secrets += findSwitches(ctx, inArea);
  if (opened) updateVision(ctx);
  return { traps, secrets };
}

/** Hidden sconces in `inArea` are found. Returns how many. */
function findSwitches(ctx: Ctx, inArea: (x: number, y: number) => boolean): number {
  let n = 0;
  for (const p of ctx.s.pieces) {
    if (!p.hidden || !inArea(p.x, p.y)) continue;
    delete p.hidden;
    n++;
  }
  return n;
}
