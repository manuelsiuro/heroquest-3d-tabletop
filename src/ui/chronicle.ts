// Engine events → chronicle lines (translated on display).

import { DREAD } from '../content/dread';
import type { FindId } from '../content/finds/finds';
import type { EventCardId } from '../content/events';
import { moveKey } from '../content/bosses';
import { questById } from '../content/quests';
import { LEVEL_BODY, TALENT } from '../content/growth';
import { TRINKET } from '../content/trinkets';
import type { TrophyId } from '../content/trophies';
import { foesAwake, monsterVisible, questOf, visibleOf } from '../engine/queries';
import { BELT_ITEMS, type BeltItem, type Biome, type ConsumableId, type GameEvent, type GameState, type HeroClass, type ItemId, type ValuableId } from '../engine/types';
import { BELT_UI, EVENT_TOLD_BY_DESC, eventDescParams, eventIsGood, eventIsQuiet, gainKey, roomIsGood } from './contentText';
import { TextRef, actorName, captiveName, folkName, heroName, monsterName, questText, ref } from './text';
import { goodsKey, gradedName } from './goodsText';
import { openAir } from '../content/world/openAir';
import { hasKey, messageKey, phaseKey } from '../i18n';
import { TIDE_EFFECTS } from './tide';
import { sidequestTitle } from './sidequests';

export type Tone = 'info' | 'combat' | 'danger' | 'treasure' | 'magic' | 'victory';

export interface LogLine {
  id: number;
  round: number;
  text: TextRef;
  tone: Tone;
}

// unique across reloads (saved logs keep their ids)
let nextId = Date.now() * 1000;

/** "a, b, c"; "nothing" for an empty list. */
const listed = (parts: TextRef[]): TextRef => (parts.length ? parts.reduce((acc, p) => ref('{a}{sep}{b}', { a: acc, sep: ', ', b: p })) : ref('misc.none'));

/** "25 gold, Fire Flask, the relic": what a chest, a drop or a gathered pile held. */
export function lootList({ gold, items, finds = [], trophies = [], valuables = [], gear, relic }: { gold: number; items: ConsumableId[]; finds?: FindId[]; trophies?: readonly TrophyId[]; valuables?: ValuableId[]; gear?: ItemId; relic?: string }): TextRef {
  const parts: TextRef[] = [];
  if (gold) parts.push(ref('log.gold', { n: gold }));
  if (gear) parts.push(ref(`item.${gear}.name`));
  for (const it of items) parts.push(ref(`item.${it}.name`));
  for (const id of finds) parts.push(gradedName(id));
  for (const id of trophies) parts.push(ref(`trophy.${id}`, { n: 1 }));
  for (const v of valuables) parts.push(ref(`valuable.${v}.name`));
  if (relic) parts.push(ref('log.relic', { relic: ref(`relic.${relic}`) }));
  return listed(parts);
}

/**
 * What the chronicle remembers between the events of one step (the game screen narrates them one
 * at a time): the dungeon event card being played, whether an unseen arrival was told already,
 * the hero who just took a step (traps found then are the owl lens's, not a search's), and the finds
 * a line has just named with whoever takes them (their own event then needs no line).
 */
export interface Narration {
  card: string | null;
  erupted: boolean;
  hiddenSpawn: boolean;
  stepped?: HeroClass | null;
  named?: { hero: HeroClass; finds: FindId[] };
}
export const newNarration = (): Narration => ({ card: null, erupted: false, hiddenSpawn: false, stepped: null });

/** What a line is written with. */
interface Scribe {
  s: GameState;
  nar: Narration;
  biome: Biome;
  /** The quest is out of doors. */
  open: boolean;
  push(text: TextRef, tone?: Tone): void;
  /** A monster's name, by its id. */
  mon(id: string): TextRef;
}

/** Told by other lines (a roll's move, the step's arrival, the attack's dice), or not worth a line. */
type Untold = 'select' | 'findStep' | 'findPower' | 'step' | 'travel' | 'monsterRoll' | 'lever' | 'xp';

/** What each event writes; a new event type must be told here or listed above. */
const LINES: { [T in Exclude<GameEvent['t'], Untold>]: (e: Extract<GameEvent, { t: T }>, c: Scribe) => void } = {
  roll: (e, { push }) => push(ref('log.roll', { hero: heroName(e.hero), die: e.die, total: e.total })),
  door: (e, { push }) => push(ref('log.door', { hero: heroName(e.hero) })),
  spotted: (e, { push, mon }) => push(ref('log.spotted', { list: listed(e.ids.map(mon)) }), 'danger'),
  ambush: (e, { push, mon }) => push(ref('log.ambush', { monster: mon(e.id), hero: heroName(e.hero) }), 'danger'),
  attack(e, { push, s }) {
    const from = actorName(s, e.from);
    const to = actorName(s, e.to);
    const tone: Tone = e.to.kind === 'hero' ? (e.damage ? 'danger' : 'info') : e.damage ? 'combat' : 'info';
    // a critical blow: every die a hit, it cannot be blocked away
    const line = (r: TextRef, tn: Tone) => (e.crit ? push(ref('log.crit', { line: r }), 'combat') : push(r, tn));
    if (e.spell) {
      const spell = ref(`spell.${e.spell}.name`);
      line(ref(e.damage ? 'log.spellHit' : 'log.spellMiss', { spell, to, damage: e.damage }), e.damage ? 'magic' : 'info');
    } else if (e.ranged) line(ref(e.damage ? 'log.shoot' : 'log.shootMiss', { from, to, damage: e.damage }), tone);
    else line(ref(e.damage ? 'log.hit' : 'log.miss', { from, to, damage: e.damage }), tone);
  },
  guard: (e, { push }) => push(ref('log.guard', { hero: heroName(e.hero) })),
  guardMeets: (e, { push, mon }) => push(ref(e.ranged ? 'log.guard.shoots' : e.stops ? 'log.guard.stopped' : 'log.guard.meets', { hero: heroName(e.hero), monster: mon(e.id) }), 'combat'),
  damage(e, { push, s }) {
    if (e.cause === 'chest' && e.to.kind === 'hero') push(ref('log.chestTrap', { hero: heroName(e.to.id), n: e.amount }), 'danger');
    else if (e.cause === 'poison' && e.to.kind === 'hero') push(ref('log.poison', { hero: heroName(e.to.id), n: e.amount }), 'danger');
    // a hazard: a runaway cart, an erupting vent, the whispers, the cold water; a card's damage is already in the card's own line
    else if (e.cause === 'fire' || e.cause === 'hazard' || (e.cause === 'spell' && e.to.kind === 'monster')) push(ref('log.damage', { who: actorName(s, e.to), n: e.amount }), e.to.kind === 'hero' ? 'danger' : 'combat');
  },
  heal: (e, { push }) => push(ref(e.cause === 'trinket' ? 'log.healTrinket' : e.cause === 'item' ? 'log.healPoultice' : e.cause === 'talent' ? 'log.healTalent' : 'log.heal', { hero: heroName(e.to), n: e.amount }), 'treasure'),
  mana: (e, { push }) => push(ref('log.mana', { hero: heroName(e.to), n: e.amount }), 'magic'),
  death(e, { push, s }) {
    // (a boss who does not simply fall has words of its own)
    const name = e.who.kind === 'monster' ? s.monsters.find((m) => m.id === (e.who as { id: string }).id)?.name : undefined;
    if (name && hasKey(`${name}.falls`)) push(ref(`${name}.falls`), 'combat');
    else if (e.who.kind === 'monster' && e.by) push(ref('log.deathBy', { hero: heroName(e.by), who: actorName(s, e.who) }), 'combat');
    else push(ref(e.who.kind === 'hero' ? 'log.heroDeath' : 'log.death', { who: actorName(s, e.who) }), e.who.kind === 'hero' ? 'danger' : 'combat');
    if (e.by && e.streak) push(ref('log.streak', { hero: heroName(e.by), n: e.streak }), 'combat');
  },
  cast: (e, { push }) => push(ref('log.cast', { hero: heroName(e.hero), spell: ref(`spell.${e.spell}.name`) }), 'magic'),
  resist: (e, { push, mon }) => push(ref('log.resist', { monster: mon(e.id), spell: ref(`spell.${e.spell}.name`) })),
  frozen: (e, { push, mon }) => push(ref('log.frozen', { monster: mon(e.id) }), 'magic'),
  thaw: (e, { push, mon }) => push(ref('log.thaw', { monster: mon(e.id) })),
  pushed: (e, { push, mon }) => push(ref('log.pushed', { monster: mon(e.id) }), 'magic'),
  buff(e, { push }) {
    const key = { kindle: 'log.kindle', ward: 'log.ward', veil: 'log.veil', haste: 'log.haste', might: 'log.might' }[e.buff];
    push(ref(key, { hero: heroName(e.to), n: e.amount ?? 0 }), 'magic');
  },
  trap: (e, { push }) => push(ref(e.trap === 'spear' && !e.damage ? 'log.trap.spearMiss' : `log.trap.${e.trap}`, { hero: heroName(e.hero), n: e.damage }), 'danger'),
  found(e, { push, nar }) {
    // the owl lens spots traps as its wearer walks
    if (nar.stepped === e.hero && !e.secrets && e.traps) {
      push(ref('log.owl', { hero: heroName(e.hero), n: e.traps }), 'treasure');
      return;
    }
    push(
      e.traps || e.secrets
        ? ref('log.found', { hero: heroName(e.hero), traps: e.traps, secrets: e.secrets })
        : ref('log.foundNothing', { hero: heroName(e.hero) }),
      e.traps || e.secrets ? 'treasure' : 'info'
    );
  },
  disarm: (e, { push }) => push(ref('log.disarm', { hero: heroName(e.hero) }), 'treasure'),
  chest(e, { push, s, nar }) {
    // a chest says what kind it was (a heap is searched, a strongbox opened)
    const { kind, finds } = s.chests.find((c) => c.id === e.id) ?? {};
    push(ref(kind ? `log.open.${kind}` : 'log.chest', { hero: heroName(e.hero), loot: lootList({ ...e, finds }) }), 'treasure');
    nar.named = { hero: e.hero, finds: finds?.slice() ?? [] };
  },
  lockpick(e, { push }) {
    if (e.key) push(ref('log.lockpickKey', { hero: heroName(e.hero), key: ref(`key.${e.key}`) }), 'treasure');
    else push(ref(e.ok ? 'log.lockpick' : 'log.lockpickFail', { hero: heroName(e.hero), die: e.die, bonus: e.bonus, need: e.need }), e.ok ? 'treasure' : 'info');
  },
  trade(e, { push, nar }) {
    push(ref(e.sold ? 'log.sell' : e.gold < 0 ? 'log.swap' : 'log.buy', { hero: heroName(e.hero), what: 'find' in e.goods ? gradedName(e.goods.find) : ref(goodsKey(e.goods)), gold: Math.abs(e.gold) }), 'treasure');
    if (!e.sold && 'find' in e.goods) nar.named = { hero: e.hero, finds: [e.goods.find] };
  },
  talk(e, { push, s }) {
    // only what changed hands: the words were on screen
    if (e.gold) push(ref(e.gold > 0 ? 'log.talkGold' : 'log.talkPaid', { hero: heroName(e.hero), folk: folkName(s.questId, e.folk), gold: Math.abs(e.gold) }), 'treasure');
    for (const item of e.items ?? []) push(ref('log.talkItem', { hero: heroName(e.hero), folk: folkName(s.questId, e.folk), item: ref(`item.${item}.name`) }), 'treasure');
  },
  flare: (e, { push }) => push(ref('log.flare', { hero: heroName(e.hero) }), 'info'),
  card(e, { push }) {
    const hero = heroName(e.hero);
    const card = ref(`card.${e.card}`, { n: e.gold ?? e.damage ?? 0 });
    // a cache of gear: what the hero now wears, or its gold when nothing in it was better
    if (e.gear) push(ref(e.gold ? 'log.cardGearGold' : 'log.cardGear', { hero, card, item: ref(`item.${e.gear}.name`), ...(e.gold ? { gold: e.gold } : {}) }), 'treasure');
    else if (e.card === 'cache') push(ref('log.cardCacheGold', { hero, card, n: e.gold ?? 0 }), 'treasure');
    else if (BELT_ITEMS.includes(e.card as BeltItem)) push(ref('log.cardItem', { hero, card, item: ref(`item.${e.card}.name`) }), 'treasure');
    else push(ref('log.card', { hero, card }), e.damage || e.card === 'wanderer' ? 'danger' : 'treasure');
  },
  use(e, { push, mon }) {
    push(
      ref(`log.use.${e.item}`, { hero: heroName(e.hero), monster: e.target ? mon(e.target) : ref('misc.none') }),
      BELT_UI[e.item].tone
    );
  },
  smoke: (e, { push }) => push(ref('log.smoke', { n: e.r }), 'magic'),
  smokeFade: (_, { push }) => push(ref('log.smokeFade')),
  loot(e, { push, s }) {
    // `from` is the slain monster (a developer cheat drops loot from nobody)
    const m = s.monsters.find((mm) => mm.id === e.from);
    const loot = lootList(e);
    push(m ? ref('log.loot', { monster: monsterName(m), loot }) : ref('log.lootFound', { loot }), 'treasure');
  },
  gather(e, { push, nar }) {
    push(ref(e.end ? 'log.gatherEnd' : 'log.gather', { hero: heroName(e.hero), loot: lootList(e), gold: e.gold }), 'treasure');
    nar.named = { hero: e.hero, finds: e.finds?.slice() ?? [] };
  },
  empty: (e, { push }) => push(ref('log.empty', { hero: heroName(e.hero) })),
  spawn(e, { push, mon, s, nar }) {
    // the tide's wanderers and an event's arrivals come out of sight: say only that something stirs
    const m = s.monsters.find((mm) => mm.id === e.id);
    const unseen = (e.cause === 'tide' || e.cause === 'event') && !(m && monsterVisible(s, visibleOf(s), m));
    if (!unseen) push(ref(e.elite || m?.elite ? 'log.spawnElite' : 'log.spawn', { monster: mon(e.id) }), 'danger');
    else if (!nar.hiddenSpawn) {
      nar.hiddenSpawn = true;
      push(ref(e.cause === 'tide' ? 'log.spawnTide' : 'log.spawnHidden'), 'danger');
    }
  },
  message: (e, { push, s }) => push(ref(messageKey(e.key, s.questId)), 'danger'),
  echo: (e, { push }) => push(ref(`echo.${e.id}`), 'magic'),
  free: (e, { push, s, open }) => push(ref(open ? 'log.free.road' : 'log.free', { hero: heroName(e.hero), name: captiveName(s) }), 'victory'),
  lead: (e, { push, s }) => push(ref('log.lead', { hero: heroName(e.hero), name: captiveName(s) }), 'info'),
  seal: (e, { push, s }) => push(ref(messageKey('log.seal', s.questId), { hero: heroName(e.hero), n: e.sealed, total: e.total }), 'victory'),
  escape(e, { push, s, biome, open }) {
    // out of a falling hall; by the gate of a graveyard, onto the quay of a drowned quarter
    push(
      ref(s.collapse ? messageKey('log.escapeCollapse', s.questId) : biome === 'graveyard' || biome === 'sunken' ? `log.escape.${biome}` : open ? 'log.escape.road' : 'log.escape', { who: actorName(s, e.who) }),
      'victory'
    );
  },
  cleave: (e, { push }) => push(ref('log.cleave', { hero: heroName(e.hero) }), 'combat'),
  bossPhase: (e, { push, mon, s }) => push(ref(phaseKey(s.monsters.find((m) => m.id === e.id)?.name, 'log.bossPhase'), { monster: mon(e.id) }), 'danger'),
  holyWater: (e, { push, mon }) => push(ref('log.holyWater', { hero: heroName(e.hero), monster: mon(e.target) }), 'magic'),
  pickup: (e, { push }) => push(ref('log.pickup', { hero: heroName(e.hero), relic: ref(`relic.${e.relic}`) }), 'treasure'),
  drop: (e, { push }) => push(ref('log.drop', { hero: heroName(e.hero), relic: ref(`relic.${e.relic}`) }), 'danger'),
  dread(e, { push }) {
    // the round's slow rise, searches and traps stay quiet; light pushing it back is told,
    // and an event's big move
    if (['kindle', 'shrine', 'oil', 'seal', 'rune', 'bash'].includes(e.cause) || (e.cause === 'event' && Math.abs(e.delta) >= 2)) {
      push(ref(e.delta < 0 ? 'log.tideFalls' : 'log.tideRises', { n: Math.abs(e.delta), value: e.value, max: DREAD.max }), e.delta < 0 ? 'magic' : 'danger');
    }
  },
  dreadLevel(e, { push }) {
    const level = ref(`dread.level${e.level}`);
    const effect = TIDE_EFFECTS.find((x) => x.level === e.level);
    if (e.rising) push(effect ? ref('log.tideUp', { level, effect: effect.text }) : ref('log.tideUpPlain', { level }), 'danger');
    else push(ref('log.tideDown', { level }), 'magic');
  },
  dungeon(e, { push, nar, open }) {
    nar.card = e.card;
    const card = e.card as EventCardId;
    push(
      EVENT_TOLD_BY_DESC.has(card)
        ? ref(open ? 'log.eventDesc.open' : 'log.eventDesc', { card: ref(`event.${e.card}`), desc: ref(`event.${card}.desc`, eventDescParams(card)) })
        : ref(open ? 'log.event.open' : 'log.event', { card: ref(`event.${e.card}`) }),
      eventIsQuiet(card) ? 'info' : eventIsGood(card) ? 'treasure' : 'danger'
    );
  },
  terrain(e, { push, s, nar }) {
    // ground an event changes (a kindled brazier's light and vents turning to embers have their own lines)
    // in a collapse, the cracked floor falling into the dark
    if (!nar.card && s.collapse && e.terrain === 'chasm') push(ref('log.terrain.chasm', { n: e.tiles.length }), 'danger');
    else if (nar.card && !nar.erupted && e.terrain) push(ref(`log.terrain.${e.terrain}`, { n: e.tiles.length }), e.terrain === 'dark' || e.terrain === 'embers' ? 'danger' : 'info');
  },
  cart: (_, { push }) => push(ref('log.cart'), 'danger'),
  vents: (e, { push }) => push(ref('log.vents', { n: e.tiles.length }), 'danger'),
  erupt(_, { push, nar }) {
    nar.erupted = true;
    push(ref('log.erupt'), 'danger');
  },
  masonry: (e, { push }) => push(ref('log.masonry', { n: e.tiles.length }), 'danger'),
  // the damage lines follow, one per figure struck
  masonryFall: (_, { push }) => push(ref('log.masonryFall'), 'danger'),
  collapse: (_, { push, s }) => push(ref(messageKey('log.collapse', s.questId)), 'danger'),
  // one line per band, whatever its size
  cracks: (_, { push }) => push(ref('log.cracks'), 'danger'),
  // the damage line follows
  tumble: (e, { push }) => push(ref('log.tumble', { hero: heroName(e.hero) }), 'danger'),
  room: (e, { push }) => push(ref(`room.${e.kind}`), roomIsGood(e.kind) ? 'treasure' : 'danger'),
  pray(e, { push }) {
    push(e.heal ? ref('log.pray', { hero: heroName(e.hero), n: e.heal }) : ref('log.prayNoHeal', { hero: heroName(e.hero) }), 'magic');
    if (e.restored === 'skill') push(ref('log.prayRestoredSkill', { hero: heroName(e.hero) }), 'magic');
    if (e.mana) push(ref('log.mana', { hero: heroName(e.hero), n: e.mana }), 'magic');
  },
  kindle: (e, { push }) => push(ref('log.kindleBrazier', { hero: heroName(e.hero) }), 'magic'),
  fall: (e, { push, mon }) => push(ref('log.fall', { monster: mon(e.id) }), 'combat'),
  offer: (e, { push }) => push(ref(`log.offer.${e.source}`, { hero: heroName(e.hero), n: e.options.length }), 'treasure'),
  pick: (e, { push }) => push(e.trinket ? ref('log.pick', { hero: heroName(e.hero), item: ref(`item.${e.trinket}.name`) }) : ref('log.pickNone', { hero: heroName(e.hero) }), e.trinket ? 'treasure' : 'info'),
  skillBack: (e, { push }) => push(ref('log.prayRestoredSkill', { hero: heroName(e.hero) }), 'magic'),
  lastStand: (e, { push }) => push(ref('log.lastStand', { hero: heroName(e.hero), n: TALENT.standBody }), 'magic'),
  sigil: (e, { push }) => push(ref('log.sigil', { hero: heroName(e.hero), n: TRINKET.sigilBody }), 'magic'),
  drain: (e, { push, mon }) => push(ref('log.drain', { monster: mon(e.id), n: e.amount }), 'danger'),
  // a blast's and a fall's damage lines follow, one per figure caught
  explode: (_, { push }) => push(ref('log.explode'), 'combat'),
  chandelier: (_, { push }) => push(ref('log.chandelier'), 'combat'),
  tool: (e, { push }) => push(ref(e.tool === 'coffin' && !e.n ? 'log.tool.coffinFoe' : `log.tool.${e.tool}`, { hero: heroName(e.hero), n: e.n ?? 0 }), e.tool === 'valve' || e.tool === 'ballista' ? 'combat' : e.tool === 'offering' || e.tool === 'spring' || e.tool === 'mana_crystal' ? 'treasure' : 'magic'),
  shift: (e, { push }) => push(ref(`log.shift.${e.how}`, { hero: heroName(e.hero) }), e.how === 'climb' ? 'info' : 'danger'),
  crack: (e, { push }) => push(ref('log.crack', { hero: heroName(e.hero), n: e.woke.length }), 'danger'),
  maul: (e, { push, mon }) => push(ref(e.damage ? 'log.maul' : 'log.maulMiss', { beast: mon(e.id), monster: mon(e.target), n: e.damage }), 'combat'),
  // the lever's portcullis tells it
  gate: (e, { push }) => push(ref(e.open ? 'log.gate.open' : 'log.gate.shut'), 'info'),
  sidequest(e, { push, s }) {
    // a delve floor's side quest: a brazier of the vault lit, done or failed
    const def = questOf(s).sidequests?.find((d) => d.id === e.id);
    if (!def) return;
    if (e.status === 'progress') push(ref('log.side.lit', { hero: heroName(e.hero ?? s.active), n: e.n ?? 0, total: e.total ?? 0 }), 'magic');
    else push(ref(e.status === 'done' ? 'log.side.done' : 'log.side.failed', { quest: sidequestTitle(s, def) }), e.status === 'done' ? 'victory' : 'danger');
  },
  shove: (e, { push }) => push(ref(e.filled ? 'log.shoveFill' : 'log.shove'), e.filled ? 'treasure' : 'info'),
  // keys on the floor, and worked doors: keys, locks, blows, rune seals
  key: (e, { push }) => push(ref(e.chest ? 'log.keyChest' : 'log.key', { hero: heroName(e.hero), key: ref(`key.${e.key}`) }), 'treasure'),
  keyDrop: (e, { push }) => push(ref('log.keyDrop', { key: ref(`key.${e.key}`) }), 'info'),
  unlock: (e, { push }) => push(ref('log.unlock', { hero: heroName(e.hero), key: ref(`key.${e.key}`) }), 'info'),
  bash(e, { push }) {
    push(ref(e.left > 0 ? 'log.bash' : 'log.bashLast', { hero: heroName(e.hero), n: e.hits }), 'combat');
    if (e.woke.length) push(ref('log.bashWoke'), 'danger');
  },
  break: (e, { push }) => push(ref('log.break', { hero: heroName(e.hero) }), 'combat'),
  switch: (e, { push, s }) => push(ref(s.pieces.find((p) => p.id === e.id)?.type === 'sconce' ? 'log.sconce' : 'log.runestone', { hero: heroName(e.hero) }), 'info'),
  unseal: (e, { push, s }) => push(ref(s.doors.find((d) => d.id === e.id)?.secret ? 'log.passage' : 'log.unseal'), 'treasure'),
  cut: (_, { push }) => push(ref('log.cut'), 'combat'),
  bones: (e, { push, mon }) => push(ref('log.bones', { monster: mon(e.id) }), 'danger'),
  rise: (e, { push, mon }) => push(ref('log.rise', { monster: mon(e.id) }), 'danger'),
  crush: (e, { push, mon }) => push(ref('log.crush', { hero: heroName(e.hero), monster: mon(e.id) }), 'victory'),
  lurk: (e, { push, mon, biome }) => push(ref(biome === 'graveyard' ? 'log.lurk.grave' : 'log.lurk', { monster: mon(e.id), hero: heroName(e.hero) }), 'danger'),
  ritual: (e, { push, mon }) => push(ref(`log.ritual.${e.stage}`, { monster: mon(e.id) }), e.stage === 'broken' ? 'combat' : 'danger'),
  omen(e, { push, mon }) {
    if (e.stage === 'begin') push(ref('log.omen.begin', { monster: mon(e.id), move: ref(e.move) }), 'danger');
    else push(ref(e.stage === 'broken' && e.held ? 'log.omen.held' : `log.omen.${e.stage}`, { monster: mon(e.id) }), 'combat');
  },
  steady: (e, { push, mon }) => push(ref('log.steady', { monster: mon(e.id) }), 'danger'),
  // the later monsters' ways
  web: (e, { push, mon }) => push(ref('log.web', { monster: mon(e.id), hero: heroName(e.hero) }), 'danger'),
  stuck: (e, { push }) => push(ref('log.stuck', { hero: heroName(e.hero) }), 'danger'),
  knock: (e, { push, mon }) => push(ref(e.slam ? 'log.slam' : 'log.knock', { monster: mon(e.id), hero: heroName(e.hero) }), 'danger'),
  chill: (e, { push, mon }) => push(ref('log.chill', { monster: mon(e.id), hero: heroName(e.hero), n: e.amount }), 'danger'),
  findGain(e, { push, nar }) {
    const at = nar.named?.hero === e.hero ? nar.named.finds.indexOf(e.id) : -1;
    if (at >= 0) nar.named!.finds.splice(at, 1);
    else push(ref('log.find.gain', { hero: heroName(e.hero), item: gradedName(e.id) }), 'treasure');
  },
  findWear(e, { push }) {
    if (e.id) push(ref('log.find.wear', { hero: heroName(e.hero), item: ref(`item.${e.id}.name`) }), 'treasure');
  },
  findGive: (e, { push }) => push(ref('log.find.give', { hero: heroName(e.hero), to: heroName(e.to), item: ref(`item.${e.id}.name`) }), 'treasure'),
  findUse: (e, { push }) => push(ref('log.find.use', { hero: heroName(e.hero), item: ref(`item.${e.id}.name`) }), 'magic'),
  findFoe: (e, { push, mon }) => push(ref(`log.find.${e.stat}`, { monster: mon(e.id), n: e.n }), 'magic'),
  findSave: (e, { push }) => push(e.id ? ref('log.find.save', { hero: heroName(e.hero), item: ref(`item.${e.id}.name`) }) : ref('log.find.slip', { hero: heroName(e.hero) }), 'magic'),
  relicWake(e, { push }) {
    push(ref('log.relic.wake', { hero: heroName(e.hero), item: ref(`item.${e.id}.name`) }), 'victory');
    push(ref(`tale.woke.${e.id}`), 'victory');
  },
  warp: (e, { push }) => push(ref('log.find.warp', { hero: heroName(e.hero) }), 'magic'),
  ail: (e, { push }) => push(ref(`log.ail.${e.ail}`, { hero: heroName(e.hero) }), 'danger'),
  trait: (e, { push, mon }) => push(ref(`log.trait.${e.trait}`, { monster: mon(e.id), n: e.n ?? 1, ...(e.hero ? { hero: heroName(e.hero) } : {}) }), e.trait === 'dodge' || e.trait === 'split' ? 'combat' : 'danger'),
  signature(e, { push, mon, s }) {
    const m = s.monsters.find((mm) => mm.id === e.id);
    const move = m && moveKey(m);
    // the move's name is the creature's own: read in both languages when shown
    if (move) push(ref('log.signature', { monster: mon(e.id), move: ref(move) }), 'danger');
  },
  blink: (e, { push, mon }) => push(ref('log.blink', { monster: mon(e.id) }), 'danger'),
  drag: (e, { push, mon }) => push(ref('log.drag', { monster: mon(e.id), hero: heroName(e.hero) }), 'danger'),
  root: (e, { push, mon }) => push(ref('log.root', { monster: mon(e.id), hero: heroName(e.hero) }), 'danger'),
  mindSave: (e, { push }) => push(ref('log.mindSave', { hero: heroName(e.hero) }), 'magic'),
  skill: (e, { push }) => push(ref('log.skill', { hero: heroName(e.hero), skill: ref(`skill.${e.skill}.name`) }), 'magic'),
  down: (e, { push }) => push(ref('log.down', { hero: heroName(e.hero), n: e.rounds }), 'danger'),
  raise: (e, { push }) => push(e.by ? ref('log.raise', { hero: heroName(e.hero), by: heroName(e.by) }) : ref('log.carried', { hero: heroName(e.hero) }), 'victory'),
  bond: (e, { push }) => push(ref(`log.bond.${e.how}`, { hero: heroName(e.hero), friend: heroName(e.friend), n: e.n }), 'magic'),
  pinned: (e, { push, mon }) => push(ref('log.pinned', { monster: mon(e.id) }), 'combat'),
  phase(e, { push, s }) {
    // a new round shows as a heading in the chronicle, not as a line
    if (e.phase === 'enemies' && foesAwake(s)) push(ref('log.enemies'), 'danger');
  },
  // a delve hero's experience: the points only float over the board, a new level and a gain are told
  levelUp: (e, { push }) => push(ref('log.levelUp', { hero: heroName(e.hero), n: e.level, body: LEVEL_BODY }), 'victory'),
  grow: (e, { push }) => push(ref('log.grow', { hero: heroName(e.hero), gain: ref(gainKey(e.gain)) }), 'magic'),
  won: (_, { push }) => push(ref('log.won'), 'victory'),
  lost: (_, { push }) => push(ref('log.lost'), 'danger'),
};

/**
 * `round` is the round the events belong to (the state may already be in the next one); `nar`
 * carries the context of the step when the events come one by one.
 */
export function linesFor(events: GameEvent[], s: GameState, round = s.round, nar: Narration = newNarration()): LogLine[] {
  const out: LogLine[] = [];
  // a place of its own words: the gate of a graveyard, the quay of a drowned quarter
  const { biome } = questById(s.questId);
  const scribe: Scribe = {
    s,
    nar,
    biome,
    open: openAir(biome),
    push: (text, tone = 'info') => out.push({ id: nextId++, round, text, tone }),
    mon: (id) => {
      const m = s.monsters.find((mm) => mm.id === id);
      return m ? monsterName(m) : ref('misc.none');
    },
  };
  for (const e of events) {
    // a search finds traps in an action of its own; traps found in a walk are the owl lens's
    if (e.t === 'step' && e.who.kind === 'hero') nar.stepped = e.who.id;
    // an event card's effects follow it until a turn or a phase begins
    if (e.t === 'select' || e.t === 'phase') {
      nar.card = null;
      nar.erupted = false;
      nar.stepped = null;
    }
    const write = (LINES as Partial<Record<GameEvent['t'], (e: GameEvent, c: Scribe) => void>>)[e.t];
    write?.(e, scribe);
  }
  return out;
}

/** The chronicle keeps this many lines. */
const LOG_LINES = 200;
export const withLines = (log: readonly LogLine[], lines: readonly LogLine[]): LogLine[] => [...log, ...lines].slice(-LOG_LINES);

/** The line every quest's chronicle opens with. */
export const firstLine = (questId: string): LogLine => ({ id: 0, round: 1, tone: 'info', text: ref('log.start', { quest: questText(questId, 'title'), goal: questText(questId, 'goal') }) });

/** Tells a step one event after the other: `round` is the one it began in, `s` how it left things. */
export function telling(round: number, s: GameState): (e: GameEvent) => LogLine[] {
  const nar = newNarration();
  return (e) => {
    if (e.t === 'phase' && e.phase === 'heroes') round = e.round;
    return linesFor([e], s, round, nar);
  };
}
