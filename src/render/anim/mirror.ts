// What each engine event changes in the animator's copy of the state (the shadow state `sh`,
// see context.ts): the copy is advanced event by event as the batch plays, so the fog and the
// monsters in sight unfold with the animation. One entry per event type, `null` where the event
// changes nothing the copy tracks; a new event type fails to compile until someone decides.
// The handlers call their entry (`cx.mirror(e)`) at the moment the change should be seen: a walk
// once per step, a death when the figure falls; the animator applies any entry a handler left
// once it ends. Tracked: positions, who is alive, escaped or lurking, doors, keys, traps, chests
// opened, props, pieces, bones, the ground (terrain, cracks, masonry, vents), the tide, braziers,
// the collapse, side quests, the companion, the round, phase and active hero. Not tracked: what
// the animator never reads (monsters' awareness, Body, gear…); explored tiles only for a flare
// (the fog keeps its own record). tests/animMirror.test.ts checks the table against the rules:
// played through it, the copy matches the state each step leads to. Pure: no Three.js, no World.

import { TALENT } from '../../content/growth';
import { hasTalent } from '../../engine/growth';
import { heroById, monsterById, pieceById, terrainCode } from '../../engine/queries';
import type { Actor, GameEvent, GameState, HeroClass } from '../../engine/types';

/** What one event changes in the copy: `next` is the state after the whole batch (what a spawn, a shrine or a search takes from it). */
type Mirror<K extends GameEvent['t']> = ((sh: GameState, e: Extract<GameEvent, { t: K }>, next: GameState) => void) | null;

export const doorOf = (s: GameState, id: string) => s.doors.find((d) => d.id === id);
export const propOf = (s: GameState, id: string) => s.props.find((p) => p.id === id);
export const trapOf = (s: GameState, id: string) => s.traps.find((t) => t.id === id);
export const chestOf = (s: GameState, id: string) => s.chests.find((c) => c.id === id);

/** The shrine a room raised: the one in the new state the copy does not have yet. */
export const newShrine = (sh: GameState, next: GameState) => next.props.find((p) => p.type === 'shrine' && !sh.props.some((q) => q.id === p.id));

/** A figure moves (a step, a push, a tumble, a throw). */
function moveTo(sh: GameState, a: Actor, x: number, y: number) {
  const f = a.kind === 'hero' ? heroById(sh, a.id) : a.kind === 'monster' ? monsterById(sh, a.id) : sh.companion;
  if (f) {
    f.x = x;
    f.y = y;
  }
}

/** A hero falls: their keys drop (keyDrop events), and the prisoner they led stays put. */
function fallen(sh: GameState, id: HeroClass) {
  const h = heroById(sh, id);
  if (!h) return;
  h.alive = false;
  delete h.keys;
  if (sh.companion?.leader === h.id) sh.companion.leader = null;
}

/** The free and lead events: the companion follows the hero. */
const follow = (sh: GameState, e: { hero: GameState['active'] }) => {
  if (sh.companion) {
    sh.companion.freed = true;
    sh.companion.leader = e.hero;
  }
};

/** A piece blown up, fallen or cut: gone from the board. */
const pieceGone = (sh: GameState, e: { id: string }) => {
  const p = pieceById(sh, e.id);
  if (p) p.gone = true;
};

/** An altar sealed, a shrine prayed at. */
const propSealed = (sh: GameState, e: { id: string }) => {
  const p = propOf(sh, e.id);
  if (p) p.sealed = true;
};

/** A monster seen for what it is: no longer lurking. */
const unhide = (sh: GameState, id: string) => {
  const m = monsterById(sh, id);
  if (m) m.lurking = false;
};
/** Every foe that lurks no more after the batch, now (a noise or a light gave several away at once). */
const surface = (sh: GameState, next: GameState) => {
  for (const m of next.monsters) if (!m.lurking) unhide(sh, m.id);
};

/** Every hero's Mind as the step left it. */
function syncMind(sh: GameState, next: GameState) {
  for (const h of sh.heroes) h.mind = heroById(next, h.id).mind;
}

/** Bones crushed or risen: no longer lying there. */
const bonesGone = (sh: GameState, e: { id: string }) => {
  sh.bones = sh.bones.filter((bn) => bn.id !== e.id);
};

export const MIRROR: { [K in GameEvent['t']]: Mirror<K> } = {
  select: (sh, e) => {
    sh.active = e.hero;
  },
  roll: null,
  step: (sh, e) => moveTo(sh, e.who, e.x, e.y),
  monsterRoll: null,
  door: (sh, e) => {
    const d = doorOf(sh, e.id);
    if (d) d.open = true;
  },
  spotted: null,
  // a hidden foe the walk ran into, a lurker struck: in the open
  ambush: (sh, e) => unhide(sh, e.id),
  attack: (sh, e) => {
    if (e.to.kind === 'monster' && e.damage > 0) unhide(sh, e.to.id);
  },
  guard: null,
  guardMeets: null,
  damage: (sh, e) => {
    if (e.to.kind === 'monster') unhide(sh, e.to.id);
  },
  heal: null,
  mana: null,
  // a monster's ritual ends; the slain prisoner leaves the board
  death: (sh, e) => {
    const who = e.who;
    if (who.kind === 'hero') fallen(sh, who.id);
    else if (who.kind === 'monster') {
      const m = monsterById(sh, who.id);
      if (!m) return;
      m.alive = false;
      m.ritual = undefined;
    } else if (sh.companion) {
      sh.companion.escaped = true;
      sh.companion.leader = null;
    }
  },
  down: (sh, e) => fallen(sh, e.hero),
  raise: (sh, e) => {
    const h = heroById(sh, e.hero);
    if (!h) return;
    h.alive = true;
    delete h.webbed;
    moveTo(sh, { kind: 'hero', id: e.hero }, e.x, e.y);
  },
  cast: null,
  resist: null,
  mindSave: null,
  skill: (sh, e) => {
    if (e.skill !== 'rune_aegis') return;
    const h = heroById(sh, e.hero);
    if (!h) return;
    const reach = hasTalent(h, 'wide_aegis') ? TALENT.aegisReach : 1;
    for (const o of sh.heroes) {
      if (o.alive && !o.escaped && Math.max(Math.abs(o.x - h.x), Math.abs(o.y - h.y)) <= reach) delete o.webbed;
    }
  },
  pinned: null,
  travel: null,
  frozen: null,
  thaw: null,
  pushed: (sh, e) => moveTo(sh, { kind: 'monster', id: e.id }, e.x, e.y),
  buff: null,
  // sprung where the hero stepped
  trap: (sh, e, next) => {
    if (e.trap === 'alarm') surface(sh, next);
    const h = heroById(sh, e.hero);
    const tr = h && sh.traps.find((t) => t.x === h.x && t.y === h.y && !t.spent);
    if (!tr) return;
    tr.found = true;
    tr.spent = true;
  },
  // the traps, secret doors and hidden switches the search turned up (an illusory wall found stands open)
  found: (sh, _e, next) => {
    for (const tr of next.traps) {
      if (!tr.found || tr.spent) continue;
      const st = trapOf(sh, tr.id);
      if (st) st.found = true;
    }
    for (const d of next.doors) {
      if (!d.secret || !d.found) continue;
      const sd = doorOf(sh, d.id);
      if (!sd || sd.found) continue;
      sd.found = true;
      if (d.open) sd.open = true;
    }
    for (const p of next.pieces) {
      const sp = p.hidden ? undefined : pieceById(sh, p.id);
      if (sp?.hidden) delete sp.hidden;
    }
  },
  disarm: (sh, e) => {
    const tr = trapOf(sh, e.trap);
    if (tr) tr.spent = true;
  },
  chest: (sh, e) => {
    const c = chestOf(sh, e.id);
    if (c) c.opened = true;
  },
  lockpick: null,
  trade: null,
  talk: null,
  // the lit tiles were explored by the flare
  flare: (sh, _e, next) => {
    for (let i = 0; i < next.explored.length; i++) if (next.explored[i]) sh.explored[i] = 1;
  },
  card: null,
  pickup: null,
  drop: null,
  lead: follow,
  empty: null,
  spawn: (sh, e, next) => {
    const m = monsterById(next, e.id);
    if (m) sh.monsters.push(structuredClone(m));
  },
  message: null,
  echo: null,
  free: follow,
  seal: propSealed,
  escape: (sh, e) => {
    const who = e.who;
    if (who.kind === 'hero') {
      const h = heroById(sh, who.id);
      if (h) h.escaped = true;
    } else if (sh.companion) sh.companion.escaped = true;
  },
  cleave: null,
  bossPhase: (sh, e) => {
    const m = monsterById(sh, e.id);
    if (m) m.phase = 2;
  },
  holyWater: null,
  use: null,
  loot: null,
  gather: null,
  smoke: null,
  smokeFade: null,
  terrain: (sh, e) => {
    const code = terrainCode(e.terrain);
    for (const i of e.tiles) sh.terrain[i] = code;
  },
  fall: null,
  kindle: (sh, e) => {
    if (!sh.kindled.includes(e.id)) sh.kindled.push(e.id);
  },
  dread: (sh, e) => {
    sh.dread = e.value;
  },
  dreadLevel: null,
  dungeon: null,
  cart: null,
  vents: (sh, e) => {
    sh.vents = e.tiles.slice();
  },
  erupt: (sh) => {
    sh.vents = [];
  },
  masonry: (sh, e) => {
    sh.masonry = e.tiles.slice();
  },
  masonryFall: (sh) => {
    sh.masonry = [];
  },
  room: (sh, e, next) => {
    if (e.kind !== 'shrine') return;
    const p = newShrine(sh, next);
    if (p) sh.props.push({ ...p, sealed: false });
  },
  pray: propSealed,
  offer: null,
  pick: null,
  sigil: null,
  lastStand: null,
  bond: null,
  drain: null,
  explode: pieceGone,
  chandelier: pieceGone,
  lever: (sh, e) => {
    const p = pieceById(sh, e.id);
    if (p) p.on = e.on;
  },
  gate: (sh, e) => {
    const d = doorOf(sh, e.id);
    if (d) d.open = e.open;
  },
  shove: (sh, e) => {
    const p = pieceById(sh, e.id);
    if (!p) return;
    p.x = e.x;
    p.y = e.y;
    if (e.filled) p.gone = true;
  },
  cut: pieceGone,
  bones: (sh, e) => {
    if (!sh.bones.some((bn) => bn.id === e.id)) sh.bones.push({ id: e.id, x: e.x, y: e.y });
  },
  rise: (sh, e) => {
    bonesGone(sh, e);
    const m = monsterById(sh, e.id);
    if (m) {
      m.alive = true;
      m.x = e.x;
      m.y = e.y;
    }
  },
  crush: bonesGone,
  lurk: (sh, e) => unhide(sh, e.id),
  ritual: (sh, e) => {
    const m = monsterById(sh, e.id);
    if (m) m.ritual = e.stage === 'begin' ? sh.round : undefined;
  },
  web: (sh, e) => {
    const h = heroById(sh, e.hero);
    if (h) h.webbed = sh.round + 1;
  },
  stuck: null,
  knock: (sh, e) => {
    if (!e.slam) moveTo(sh, { kind: 'hero', id: e.hero }, e.x, e.y);
  },
  chill: (sh, e) => {
    const h = heroById(sh, e.hero);
    if (h) h.mind -= e.amount;
  },
  collapse: (sh) => {
    sh.collapse = { from: sh.round };
  },
  cracks: (sh, e) => {
    sh.cracks = e.tiles.slice();
  },
  tumble: (sh, e) => moveTo(sh, { kind: 'hero', id: e.hero }, e.x, e.y),
  unlock: (sh, e) => {
    const h = heroById(sh, e.hero);
    const i = h?.keys?.indexOf(e.key) ?? -1;
    if (h?.keys && i >= 0) h.keys.splice(i, 1);
  },
  // the blow, and the monsters its noise woke
  bash: (sh, e) => {
    const d = doorOf(sh, e.id);
    if (d) d.toughness = e.left;
    for (const id of e.woke) unhide(sh, id);
  },
  break: (sh, e) => {
    const d = doorOf(sh, e.id);
    if (!d) return;
    d.open = true;
    d.broken = true;
  },
  key: (sh, e) => {
    const h = heroById(sh, e.hero);
    if (h) h.keys = [...(h.keys ?? []), e.key];
    if (sh.keys) sh.keys = sh.keys.filter((k) => !(k.key === e.key && k.x === e.x && k.y === e.y));
  },
  keyDrop: (sh, e) => {
    sh.keys = [...(sh.keys ?? []), { key: e.key, x: e.x, y: e.y }];
  },
  switch: (sh, e) => {
    const p = pieceById(sh, e.id);
    if (p) p.on = true;
  },
  unseal: (sh, e) => {
    const d = doorOf(sh, e.id);
    if (!d) return;
    d.open = true;
    d.found = true;
  },
  // a find worn, taken off or drunk changes Mind at once
  findGain: (sh, _e, next) => syncMind(sh, next),
  findWear: (sh, _e, next) => syncMind(sh, next),
  findUse: (sh, _e, next) => syncMind(sh, next),
  findGive: null,
  findStep: null,
  findPower: null,
  findFoe: null,
  findSave: null,
  relicWake: null,
  // (what held the hero stays behind)
  warp: (sh, e) => {
    moveTo(sh, { kind: 'hero', id: e.hero }, e.x, e.y);
    const h = heroById(sh, e.hero);
    if (h) delete h.webbed;
  },
  ail: null,
  trait: null,
  signature: null,
  // (the marks are the world's own layer: anim/creatures.ts)
  omen: null,
  steady: null,
  blink: (sh, e) => moveTo(sh, { kind: 'monster', id: e.id }, e.x, e.y),
  shift: (sh, e) => moveTo(sh, { kind: 'hero', id: e.hero }, e.x, e.y),
  maul: (sh, e) => unhide(sh, e.target),
  crack: null,
  // a tool worked: spent (an oil jar is gone, a ladder stays), and what it shows is explored
  tool: (sh, e, next) => {
    const p = pieceById(sh, e.id);
    const is = pieceById(next, e.id);
    if (p && is) Object.assign(p, { on: is.on, gone: is.gone });
    if (e.tool === 'mirror' || e.tool === 'bookstand') for (const i of e.tiles ?? []) sh.explored[i] = 1;
    if (e.tool === 'mirror' || e.tool === 'bookstand' || e.tool === 'gong') surface(sh, next);
  },
  drag: (sh, e) => moveTo(sh, { kind: 'hero', id: e.hero }, e.x, e.y),
  root: (sh, e) => {
    const h = heroById(sh, e.hero);
    if (h) h.webbed = sh.round + 1;
  },
  xp: null,
  levelUp: null,
  skillBack: (sh, e) => {
    const h = heroById(sh, e.hero);
    if (h) h.usedSkill = false;
  },
  grow: null,
  // a side quest done or failed (a prisoner slain left with their death; one left behind at the
  // floor's end stays where they are)
  sidequest: (sh, e) => {
    if (e.status === 'progress') return;
    const st = sh.sidequests?.find((x) => x.id === e.id);
    if (st) st.status = e.status;
  },
  phase: (sh, e) => {
    sh.phase = e.phase;
    if (e.phase === 'heroes') sh.round = e.round;
  },
  won: (sh) => {
    sh.phase = 'won';
  },
  lost: (sh) => {
    sh.phase = 'lost';
  },
};

/** Advances the copy by one event. */
export function mirrorEvent(sh: GameState, e: GameEvent, next: GameState) {
  (MIRROR[e.t] as ((sh: GameState, e: GameEvent, next: GameState) => void) | null)?.(sh, e, next);
}
