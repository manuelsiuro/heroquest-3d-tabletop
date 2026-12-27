// Engine events → chronicle lines (translated on display).

import { DREAD } from '../content/dread';
import type { FindId } from '../content/finds/finds';
import type { EventCardId } from '../content/events';
import { moveKey } from '../content/bosses';
import { questById } from '../content/quests';
import { TALENT } from '../content/growth';
import { TRINKET } from '../content/trinkets';
import { LEVEL_BODY } from '../content/growth';
import { foesAwake, monsterVisible, visibleOf } from '../engine/queries';
import { BELT_ITEMS, type BeltItem, type Biome, type ConsumableId, type GameEvent, type GameState, type HeroClass, type ItemId, OPEN_AIR, type ValuableId } from '../engine/types';
import { BELT_UI, EVENT_TOLD_BY_DESC, eventDescParams, eventIsGood, eventIsQuiet, gainKey, roomIsGood } from './contentText';
import { TextRef, actorName, captiveName, folkName, heroName, monsterName, ref } from './text';
import { goodsKey } from './goodsText';
import { messageKey, phaseKey } from '../i18n';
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

/** "25 gold, Fire Flask, the relic": what a chest, a drop or a gathered pile held. */
export function lootList({ gold, items, finds = [], valuables = [], gear, relic }: { gold: number; items: ConsumableId[]; finds?: FindId[]; valuables?: ValuableId[]; gear?: ItemId; relic?: string }): TextRef {
  const parts: TextRef[] = [];
  if (gold) parts.push(ref('log.gold', { n: gold }));
  if (gear) parts.push(ref(`item.${gear}.name`));
  for (const it of [...items, ...finds]) parts.push(ref(`item.${it}.name`));
  for (const v of valuables) parts.push(ref(`valuable.${v}.name`));
  if (relic) parts.push(ref('log.relic', { relic: ref(`relic.${relic}`) }));
  return parts.length ? parts.reduce((acc, p, i) => (i === 0 ? p : ref('{a}{sep}{b}', { a: acc, sep: ', ', b: p }))) : ref('misc.none');
}

/** Gold gathered from the fallen, read back from a saved chronicle (gather lines keep it as a parameter). */
export function lootGoldOf(lines: LogLine[]): number {
  let n = 0;
  for (const l of lines) if (l.text.k === 'log.gather' || l.text.k === 'log.gatherEnd') n += Number(l.text.p?.gold) || 0;
  return n;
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

/**
 * `round` is the round the events belong to (the state may already be in the next one); `nar`
 * carries the context of the step when the events come one by one.
 */
export function linesFor(events: GameEvent[], s: GameState, round = s.round, nar: Narration = newNarration()): LogLine[] {
  const out: LogLine[] = [];
  const push = (text: TextRef, tone: Tone = 'info') => out.push({ id: nextId++, round, text, tone });
  const mon = (id: string) => {
    const m = s.monsters.find((mm) => mm.id === id);
    return m ? monsterName(m) : ref('misc.none');
  };
  // a place of its own words: the gate of a graveyard, the quay of a drowned quarter
  const biome = questById(s.questId).biome;
  const open = (OPEN_AIR as readonly Biome[]).includes(biome);
  for (const e of events) {
    // a search finds traps in an action of its own; traps found in a walk are the owl lens's
    if (e.t === 'step' && e.who.kind === 'hero') nar.stepped = e.who.id;
    // an event card's effects follow it until a turn or a phase begins
    if (e.t === 'select' || e.t === 'phase') {
      nar.card = null;
      nar.erupted = false;
      nar.stepped = null;
    }
    switch (e.t) {
      case 'roll':
        push(ref('log.roll', { hero: heroName(e.hero), die: e.die, total: e.total }));
        break;
      case 'door':
        push(ref('log.door', { hero: heroName(e.hero) }));
        break;
      case 'spotted': {
        const names = e.ids.map(mon);
        const list: TextRef = names.reduce<TextRef>(
          (acc, n, i) => (i === 0 ? n : ref('{a}{sep}{b}', { a: acc, sep: ', ', b: n })),
          ref('misc.none')
        );
        push(ref('log.spotted', { list }), 'danger');
        break;
      }
      case 'ambush':
        push(ref('log.ambush', { monster: mon(e.id), hero: heroName(e.hero) }), 'danger');
        break;
      case 'attack': {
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
        break;
      }
      case 'damage':
        if (e.cause === 'chest' && e.to.kind === 'hero') push(ref('log.chestTrap', { hero: heroName(e.to.id), n: e.amount }), 'danger');
        // card damage is already in the card's own line
        else if (e.cause === 'fire') push(ref('log.damage', { who: actorName(s, e.to), n: e.amount }), e.to.kind === 'hero' ? 'danger' : 'combat');
        else if (e.cause === 'spell' && e.to.kind === 'monster') push(ref('log.damage', { who: actorName(s, e.to), n: e.amount }), 'combat');
        // a runaway cart, an erupting vent, the whispers, the cold water
        else if (e.cause === 'poison' && e.to.kind === 'hero') push(ref('log.poison', { hero: heroName(e.to.id), n: e.amount }), 'danger');
        else if (e.cause === 'hazard') push(ref('log.damage', { who: actorName(s, e.to), n: e.amount }), e.to.kind === 'hero' ? 'danger' : 'combat');
        break;
      case 'heal':
        push(ref(e.cause === 'trinket' ? 'log.healTrinket' : e.cause === 'item' ? 'log.healPoultice' : e.cause === 'talent' ? 'log.healTalent' : 'log.heal', { hero: heroName(e.to), n: e.amount }), 'treasure');
        break;
      case 'death':
        if (e.who.kind === 'monster' && e.by) push(ref('log.deathBy', { hero: heroName(e.by), who: actorName(s, e.who) }), 'combat');
        else push(ref(e.who.kind === 'hero' ? 'log.heroDeath' : 'log.death', { who: actorName(s, e.who) }), e.who.kind === 'hero' ? 'danger' : 'combat');
        if (e.by && e.streak) push(ref('log.streak', { hero: heroName(e.by), n: e.streak }), 'combat');
        break;
      case 'cast':
        push(ref('log.cast', { hero: heroName(e.hero), spell: ref(`spell.${e.spell}.name`) }), 'magic');
        break;
      case 'resist':
        push(ref('log.resist', { monster: mon(e.id), spell: ref(`spell.${e.spell}.name`) }));
        break;
      case 'frozen':
        push(ref('log.frozen', { monster: mon(e.id) }), 'magic');
        break;
      case 'thaw':
        push(ref('log.thaw', { monster: mon(e.id) }));
        break;
      case 'pushed':
        push(ref('log.pushed', { monster: mon(e.id) }), 'magic');
        break;
      case 'buff': {
        const key = { kindle: 'log.kindle', ward: 'log.ward', veil: 'log.veil', haste: 'log.haste', might: 'log.might' }[e.buff];
        push(ref(key, { hero: heroName(e.to), n: e.amount ?? 0 }), 'magic');
        break;
      }
      case 'trap':
        push(ref(e.trap === 'spear' && !e.damage ? 'log.trap.spearMiss' : `log.trap.${e.trap}`, { hero: heroName(e.hero), n: e.damage }), 'danger');
        break;
      case 'found':
        // the owl lens spots traps as its wearer walks
        if (nar.stepped === e.hero && !e.secrets && e.traps) {
          push(ref('log.owl', { hero: heroName(e.hero), n: e.traps }), 'treasure');
          break;
        }
        push(
          e.traps || e.secrets
            ? ref('log.found', { hero: heroName(e.hero), traps: e.traps, secrets: e.secrets })
            : ref('log.foundNothing', { hero: heroName(e.hero) }),
          e.traps || e.secrets ? 'treasure' : 'info'
        );
        break;
      case 'disarm':
        push(ref('log.disarm', { hero: heroName(e.hero) }), 'treasure');
        break;
      case 'chest': {
        // a chest says what kind it was (a heap is searched, a strongbox opened)
        const { kind, finds } = s.chests.find((c) => c.id === e.id) ?? {};
        push(ref(kind ? `log.open.${kind}` : 'log.chest', { hero: heroName(e.hero), loot: lootList({ ...e, finds }) }), 'treasure');
        nar.named = { hero: e.hero, finds: finds?.slice() ?? [] };
        break;
      }
      case 'lockpick':
        if (e.key) push(ref('log.lockpickKey', { hero: heroName(e.hero), key: ref(`key.${e.key}`) }), 'treasure');
        else push(ref(e.ok ? 'log.lockpick' : 'log.lockpickFail', { hero: heroName(e.hero), die: e.die, bonus: e.bonus, need: e.need }), e.ok ? 'treasure' : 'info');
        break;
      case 'trade':
        push(ref(e.sold ? 'log.sell' : e.gold < 0 ? 'log.swap' : 'log.buy', { hero: heroName(e.hero), what: ref(goodsKey(e.goods)), gold: Math.abs(e.gold) }), 'treasure');
        if (!e.sold && 'find' in e.goods) nar.named = { hero: e.hero, finds: [e.goods.find] };
        break;
      case 'talk':
        // only what changed hands: the words were on screen
        if (e.gold) push(ref(e.gold > 0 ? 'log.talkGold' : 'log.talkPaid', { hero: heroName(e.hero), folk: folkName(s.questId, e.folk), gold: Math.abs(e.gold) }), 'treasure');
        for (const item of e.items ?? []) push(ref('log.talkItem', { hero: heroName(e.hero), folk: folkName(s.questId, e.folk), item: ref(`item.${item}.name`) }), 'treasure');
        break;
      case 'flare':
        push(ref('log.flare', { hero: heroName(e.hero) }), 'info');
        break;
      case 'card': {
        const hero = heroName(e.hero);
        const card = ref(`card.${e.card}`, { n: e.gold ?? e.damage ?? 0 });
        // a cache of gear: what the hero now wears, or its gold when nothing in it was better
        if (e.gear) push(ref(e.gold ? 'log.cardGearGold' : 'log.cardGear', { hero, card, item: ref(`item.${e.gear}.name`), ...(e.gold ? { gold: e.gold } : {}) }), 'treasure');
        else if (e.card === 'cache') push(ref('log.cardCacheGold', { hero, card, n: e.gold ?? 0 }), 'treasure');
        else if (BELT_ITEMS.includes(e.card as BeltItem)) push(ref('log.cardItem', { hero, card, item: ref(`item.${e.card}.name`) }), 'treasure');
        else push(ref('log.card', { hero, card }), e.damage || e.card === 'wanderer' ? 'danger' : 'treasure');
        break;
      }
      case 'use':
        push(
          ref(`log.use.${e.item}`, { hero: heroName(e.hero), monster: e.target ? mon(e.target) : ref('misc.none') }),
          BELT_UI[e.item].tone
        );
        break;
      case 'smoke':
        push(ref('log.smoke', { n: e.r }), 'magic');
        break;
      case 'smokeFade':
        push(ref('log.smokeFade'));
        break;
      case 'loot': {
        // `from` is the slain monster (a developer cheat drops loot from nobody)
        const m = s.monsters.find((mm) => mm.id === e.from);
        const loot = lootList(e);
        push(m ? ref('log.loot', { monster: monsterName(m), loot }) : ref('log.lootFound', { loot }), 'treasure');
        break;
      }
      case 'gather':
        push(ref(e.end ? 'log.gatherEnd' : 'log.gather', { hero: heroName(e.hero), loot: lootList(e), gold: e.gold }), 'treasure');
        nar.named = { hero: e.hero, finds: e.finds?.slice() ?? [] };
        break;
      case 'empty':
        push(ref('log.empty', { hero: heroName(e.hero) }));
        break;
      case 'spawn': {
        // the tide's wanderers and an event's arrivals come out of sight: say only that something stirs
        const m = s.monsters.find((mm) => mm.id === e.id);
        const unseen = (e.cause === 'tide' || e.cause === 'event') && !(m && monsterVisible(s, visibleOf(s), m));
        if (!unseen) push(ref(e.elite || m?.elite ? 'log.spawnElite' : 'log.spawn', { monster: mon(e.id) }), 'danger');
        else if (!nar.hiddenSpawn) {
          nar.hiddenSpawn = true;
          push(ref(e.cause === 'tide' ? 'log.spawnTide' : 'log.spawnHidden'), 'danger');
        }
        break;
      }
      case 'message':
        push(ref(messageKey(e.key, s.questId)), 'danger');
        break;
      case 'free':
        push(ref(open ? 'log.free.road' : 'log.free', { hero: heroName(e.hero), name: captiveName(s) }), 'victory');
        break;
      case 'lead':
        push(ref('log.lead', { hero: heroName(e.hero), name: captiveName(s) }), 'info');
        break;
      case 'seal':
        push(ref('log.seal', { hero: heroName(e.hero), n: e.sealed, total: e.total }), 'victory');
        break;
      case 'escape':
        // out of a falling hall; by the gate of a graveyard, onto the quay of a drowned quarter
        push(
          ref(s.collapse ? 'log.escapeCollapse' : biome === 'graveyard' || biome === 'sunken' ? `log.escape.${biome}` : open ? 'log.escape.road' : 'log.escape', { who: actorName(s, e.who) }),
          'victory'
        );
        break;
      case 'cleave':
        push(ref('log.cleave', { hero: heroName(e.hero) }), 'combat');
        break;
      case 'bossPhase':
        push(ref(phaseKey(s.monsters.find((m) => m.id === e.id)?.name, 'log.bossPhase'), { monster: mon(e.id) }), 'danger');
        break;
      case 'holyWater':
        push(ref('log.holyWater', { hero: heroName(e.hero), monster: mon(e.target) }), 'magic');
        break;
      case 'pickup':
        push(ref('log.pickup', { hero: heroName(e.hero), relic: ref(`relic.${e.relic}`) }), 'treasure');
        break;
      case 'drop':
        push(ref('log.drop', { hero: heroName(e.hero), relic: ref(`relic.${e.relic}`) }), 'danger');
        break;
      case 'dread':
        // the round's slow rise, searches and traps stay quiet; light pushing it back is told,
        // and an event's big move
        if (['kindle', 'shrine', 'oil', 'seal', 'rune', 'bash'].includes(e.cause) || (e.cause === 'event' && Math.abs(e.delta) >= 2)) {
          push(ref(e.delta < 0 ? 'log.tideFalls' : 'log.tideRises', { n: Math.abs(e.delta), value: e.value, max: DREAD.max }), e.delta < 0 ? 'magic' : 'danger');
        }
        break;
      case 'dreadLevel': {
        const level = ref(`dread.level${e.level}`);
        const effect = TIDE_EFFECTS.find((x) => x.level === e.level);
        if (e.rising) push(effect ? ref('log.tideUp', { level, effect: effect.text }) : ref('log.tideUpPlain', { level }), 'danger');
        else push(ref('log.tideDown', { level }), 'magic');
        break;
      }
      case 'dungeon': {
        nar.card = e.card;
        const card = e.card as EventCardId;
        push(
          EVENT_TOLD_BY_DESC.has(card)
            ? ref('log.eventDesc', { card: ref(`event.${e.card}`), desc: ref(`event.${card}.desc`, eventDescParams(card)) })
            : ref('log.event', { card: ref(`event.${e.card}`) }),
          eventIsQuiet(card) ? 'info' : eventIsGood(card) ? 'treasure' : 'danger'
        );
        break;
      }
      case 'terrain':
        // ground an event changes (a kindled brazier's light and vents turning to embers have their own lines)
        // in a collapse, the cracked floor falling into the dark
        if (!nar.card && s.collapse && e.terrain === 'chasm') push(ref('log.terrain.chasm', { n: e.tiles.length }), 'danger');
        else if (nar.card && !nar.erupted && e.terrain) push(ref(`log.terrain.${e.terrain}`, { n: e.tiles.length }), e.terrain === 'dark' || e.terrain === 'embers' ? 'danger' : 'info');
        break;
      case 'cart':
        push(ref('log.cart'), 'danger');
        break;
      case 'vents':
        push(ref('log.vents', { n: e.tiles.length }), 'danger');
        break;
      case 'erupt':
        nar.erupted = true;
        push(ref('log.erupt'), 'danger');
        break;
      case 'masonry':
        push(ref('log.masonry', { n: e.tiles.length }), 'danger');
        break;
      // the damage lines follow, one per figure struck
      case 'masonryFall':
        push(ref('log.masonryFall'), 'danger');
        break;
      case 'collapse':
        push(ref('log.collapse'), 'danger');
        break;
      // one line per band, whatever its size
      case 'cracks':
        push(ref('log.cracks'), 'danger');
        break;
      // the damage line follows
      case 'tumble':
        push(ref('log.tumble', { hero: heroName(e.hero) }), 'danger');
        break;
      case 'room':
        push(ref(`room.${e.kind}`), roomIsGood(e.kind) ? 'treasure' : 'danger');
        break;
      case 'pray':
        push(e.heal ? ref('log.pray', { hero: heroName(e.hero), n: e.heal }) : ref('log.prayNoHeal', { hero: heroName(e.hero) }), 'magic');
        if (e.restored === 'skill') push(ref('log.prayRestoredSkill', { hero: heroName(e.hero) }), 'magic');
        else if (e.restored) push(ref('log.prayRestored', { hero: heroName(e.hero), spell: ref(`spell.${e.restored}.name`) }), 'magic');
        break;
      case 'kindle':
        push(ref('log.kindleBrazier', { hero: heroName(e.hero) }), 'magic');
        break;
      case 'fall':
        push(ref('log.fall', { monster: mon(e.id) }), 'combat');
        break;
      case 'offer':
        push(ref(`log.offer.${e.source}`, { hero: heroName(e.hero), n: e.options.length }), 'treasure');
        break;
      case 'pick':
        push(e.trinket ? ref('log.pick', { hero: heroName(e.hero), item: ref(`item.${e.trinket}.name`) }) : ref('log.pickNone', { hero: heroName(e.hero) }), e.trinket ? 'treasure' : 'info');
        break;
      case 'lastStand':
        push(ref('log.lastStand', { hero: heroName(e.hero), n: TALENT.standBody }), 'magic');
        break;
      case 'sigil':
        push(ref('log.sigil', { hero: heroName(e.hero), n: TRINKET.sigilBody }), 'magic');
        break;
      case 'drain':
        push(ref('log.drain', { monster: mon(e.id), n: e.amount }), 'danger');
        break;
      // a blast's and a fall's damage lines follow, one per figure caught
      case 'explode':
        push(ref('log.explode'), 'combat');
        break;
      case 'chandelier':
        push(ref('log.chandelier'), 'combat');
        break;
      // the lever's portcullis tells it
      case 'gate':
        push(ref(e.open ? 'log.gate.open' : 'log.gate.shut'), 'info');
        break;
      case 'sidequest': {
        // a delve floor's side quest: a brazier of the vault lit, done or failed
        const def = questById(s.questId).sidequests?.find((d) => d.id === e.id);
        if (!def) break;
        if (e.status === 'progress') push(ref('log.side.lit', { hero: heroName(e.hero ?? s.active), n: e.n ?? 0, total: e.total ?? 0 }), 'magic');
        else push(ref(e.status === 'done' ? 'log.side.done' : 'log.side.failed', { quest: sidequestTitle(s, def) }), e.status === 'done' ? 'victory' : 'danger');
        break;
      }
      case 'shove':
        push(ref(e.filled ? 'log.shoveFill' : 'log.shove'), e.filled ? 'treasure' : 'info');
        break;
      // keys on the floor, and worked doors: keys, locks, blows, rune seals
      case 'key':
        push(ref(e.chest ? 'log.keyChest' : 'log.key', { hero: heroName(e.hero), key: ref(`key.${e.key}`) }), 'treasure');
        break;
      case 'keyDrop':
        push(ref('log.keyDrop', { key: ref(`key.${e.key}`) }), 'info');
        break;
      case 'unlock':
        push(ref('log.unlock', { hero: heroName(e.hero), key: ref(`key.${e.key}`) }), 'info');
        break;
      case 'bash':
        push(ref(e.left > 0 ? 'log.bash' : 'log.bashLast', { hero: heroName(e.hero), n: e.hits }), 'combat');
        if (e.woke.length) push(ref('log.bashWoke'), 'danger');
        break;
      case 'break':
        push(ref('log.break', { hero: heroName(e.hero) }), 'combat');
        break;
      case 'switch':
        push(ref(s.pieces.find((p) => p.id === e.id)?.type === 'sconce' ? 'log.sconce' : 'log.runestone', { hero: heroName(e.hero) }), 'info');
        break;
      case 'unseal':
        push(ref(s.doors.find((d) => d.id === e.id)?.secret ? 'log.passage' : 'log.unseal'), 'treasure');
        break;
      case 'cut':
        push(ref('log.cut'), 'combat');
        break;
      case 'bones':
        push(ref('log.bones', { monster: mon(e.id) }), 'danger');
        break;
      case 'rise':
        push(ref('log.rise', { monster: mon(e.id) }), 'danger');
        break;
      case 'crush':
        push(ref('log.crush', { hero: heroName(e.hero), monster: mon(e.id) }), 'victory');
        break;
      case 'lurk':
        push(ref(biome === 'graveyard' ? 'log.lurk.grave' : 'log.lurk', { monster: mon(e.id), hero: heroName(e.hero) }), 'danger');
        break;
      case 'ritual':
        push(ref(`log.ritual.${e.stage}`, { monster: mon(e.id) }), e.stage === 'broken' ? 'combat' : 'danger');
        break;
      // the later monsters' ways
      case 'web':
        push(ref('log.web', { monster: mon(e.id), hero: heroName(e.hero) }), 'danger');
        break;
      case 'stuck':
        push(ref('log.stuck', { hero: heroName(e.hero) }), 'danger');
        break;
      case 'knock':
        push(ref(e.slam ? 'log.slam' : 'log.knock', { monster: mon(e.id), hero: heroName(e.hero) }), 'danger');
        break;
      case 'chill':
        push(ref('log.chill', { monster: mon(e.id), hero: heroName(e.hero), n: e.amount }), 'danger');
        break;
      case 'findGain': {
        const at = nar.named?.hero === e.hero ? nar.named.finds.indexOf(e.id) : -1;
        if (at >= 0) nar.named!.finds.splice(at, 1);
        else push(ref('log.find.gain', { hero: heroName(e.hero), item: ref(`item.${e.id}.name`) }), 'treasure');
        break;
      }
      case 'findWear':
        if (e.id) push(ref('log.find.wear', { hero: heroName(e.hero), item: ref(`item.${e.id}.name`) }), 'treasure');
        break;
      case 'findGive':
        push(ref('log.find.give', { hero: heroName(e.hero), to: heroName(e.to), item: ref(`item.${e.id}.name`) }), 'treasure');
        break;
      case 'findUse':
        push(ref('log.find.use', { hero: heroName(e.hero), item: ref(`item.${e.id}.name`) }), 'magic');
        break;
      case 'findFoe':
        push(ref(`log.find.${e.stat}`, { monster: mon(e.id), n: e.n }), 'magic');
        break;
      case 'findSave':
        push(e.id ? ref('log.find.save', { hero: heroName(e.hero), item: ref(`item.${e.id}.name`) }) : ref('log.find.slip', { hero: heroName(e.hero) }), 'magic');
        break;
      case 'warp':
        push(ref('log.find.warp', { hero: heroName(e.hero) }), 'magic');
        break;
      case 'ail':
        push(ref(`log.ail.${e.ail}`, { hero: heroName(e.hero) }), 'danger');
        break;
      case 'trait':
        push(ref(`log.trait.${e.trait}`, { monster: mon(e.id), n: e.n ?? 1, ...(e.hero ? { hero: heroName(e.hero) } : {}) }), e.trait === 'dodge' || e.trait === 'split' ? 'combat' : 'danger');
        break;
      case 'signature': {
        const m = s.monsters.find((mm) => mm.id === e.id);
        const move = m && moveKey(m);
        // the move's name is the creature's own: read in both languages when shown
        if (move) push(ref('log.signature', { monster: mon(e.id), move: ref(move) }), 'danger');
        break;
      }
      case 'blink':
        push(ref('log.blink', { monster: mon(e.id) }), 'danger');
        break;
      case 'drag':
        push(ref('log.drag', { monster: mon(e.id), hero: heroName(e.hero) }), 'danger');
        break;
      case 'root':
        push(ref('log.root', { monster: mon(e.id), hero: heroName(e.hero) }), 'danger');
        break;
      case 'mindSave':
        push(ref('log.mindSave', { hero: heroName(e.hero) }), 'magic');
        break;
      case 'skill':
        push(ref('log.skill', { hero: heroName(e.hero), skill: ref(`skill.${e.skill}.name`) }), 'magic');
        break;
      case 'down':
        push(ref('log.down', { hero: heroName(e.hero), n: e.rounds }), 'danger');
        break;
      case 'raise':
        push(e.by ? ref('log.raise', { hero: heroName(e.hero), by: heroName(e.by) }) : ref('log.carried', { hero: heroName(e.hero) }), 'victory');
        break;
      case 'pinned':
        push(ref('log.pinned', { monster: mon(e.id) }), 'combat');
        break;
      case 'phase':
        // a new round shows as a heading in the chronicle, not as a line
        if (e.phase === 'enemies' && foesAwake(s)) push(ref('log.enemies'), 'danger');
        break;
      // a delve hero's experience: the points only float over the board, a new level and a gain are told
      case 'levelUp':
        push(ref('log.levelUp', { hero: heroName(e.hero), n: e.level, body: LEVEL_BODY }), 'victory');
        break;
      case 'grow':
        push(ref('log.grow', { hero: heroName(e.hero), gain: ref(gainKey(e.gain)) }), 'magic');
        break;
      case 'won':
        push(ref('log.won'), 'victory');
        break;
      case 'lost':
        push(ref('log.lost'), 'danger');
        break;
      // told by other lines (a roll's move, the step's arrival, the attack's dice), or not worth a line
      case 'select':
      case 'findStep':
      case 'findPower':
      case 'step':
      case 'travel':
      case 'monsterRoll':
      case 'lever':
      case 'xp':
        break;
      default: {
        // a new event type must be told or listed above
        const untold: never = e;
        void untold;
      }
    }
  }
  return out;
}
