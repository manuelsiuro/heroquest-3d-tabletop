// Engine events → chronicle lines (translated on display).

import { SPELL_NUMBERS } from '../content/spells';
import { BELT_ITEMS, type BeltItem, type ConsumableId, type GameEvent, type GameState } from '../engine/types';
import { TextRef, actorName, heroName, monsterName, ref } from './text';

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
function lootList(gold: number, items: ConsumableId[], relic?: string): TextRef {
  const parts: TextRef[] = [];
  if (gold) parts.push(ref('log.gold', { n: gold }));
  for (const it of items) parts.push(ref(`item.${it}.name`));
  if (relic) parts.push(ref('log.relic', { relic: ref(`relic.${relic}`) }));
  return parts.length ? parts.reduce((acc, p, i) => (i === 0 ? p : ref('{a}{sep}{b}', { a: acc, sep: ', ', b: p }))) : ref('misc.none');
}

/** Gold gathered from the fallen, read back from a saved chronicle (gather lines keep it as a parameter). */
export function lootGoldOf(lines: LogLine[]): number {
  let n = 0;
  for (const l of lines) if (l.text.k === 'log.gather' || l.text.k === 'log.gatherEnd') n += Number(l.text.p?.gold) || 0;
  return n;
}

/** `round` is the round the events belong to (the state may already be in the next one). */
export function linesFor(events: GameEvent[], s: GameState, round = s.round): LogLine[] {
  const out: LogLine[] = [];
  const push = (text: TextRef, tone: Tone = 'info') => out.push({ id: nextId++, round, text, tone });
  const mon = (id: string) => {
    const m = s.monsters.find((mm) => mm.id === id);
    return m ? monsterName(m) : ref('misc.none');
  };
  for (const e of events) {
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
        break;
      case 'heal':
        push(ref('log.heal', { hero: heroName(e.to), n: e.amount }), 'treasure');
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
        const key = { kindle: 'log.kindle', ward: 'log.ward', veil: 'log.veil', haste: 'log.haste' }[e.buff];
        push(ref(key, { hero: heroName(e.to), n: e.amount ?? 0 }), 'magic');
        break;
      }
      case 'trap':
        push(ref(e.trap === 'spear' && !e.damage ? 'log.trap.spearMiss' : `log.trap.${e.trap}`, { hero: heroName(e.hero), n: e.damage }), 'danger');
        break;
      case 'found':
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
      case 'chest':
        push(ref('log.chest', { hero: heroName(e.hero), loot: lootList(e.gold, e.items, e.relic) }), 'treasure');
        break;
      case 'card': {
        const hero = heroName(e.hero);
        const card = ref(`card.${e.card}`, { n: e.gold ?? e.damage ?? 0 });
        // a cache of gear: what the hero now wears, or its gold when nothing in it was better
        if (e.gear) push(ref('log.cardGear', { hero, card, item: ref(`item.${e.gear}.name`) }), 'treasure');
        else if (e.card === 'cache') push(ref('log.cardCacheGold', { hero, card, n: e.gold ?? 0 }), 'treasure');
        else if (BELT_ITEMS.includes(e.card as BeltItem)) push(ref('log.cardItem', { hero, card, item: ref(`item.${e.card}.name`) }), 'treasure');
        else push(ref('log.card', { hero, card }), e.damage || e.card === 'wanderer' ? 'danger' : 'treasure');
        break;
      }
      case 'use':
        push(
          ref(`log.use.${e.item}`, { hero: heroName(e.hero), monster: e.target ? mon(e.target) : ref('misc.none') }),
          e.item === 'ember_scroll' ? 'magic' : e.item === 'fire_flask' ? 'combat' : 'info'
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
        const loot = lootList(e.gold, e.items);
        push(m ? ref('log.loot', { monster: monsterName(m), loot }) : ref('log.lootFound', { loot }), 'treasure');
        break;
      }
      case 'gather':
        push(ref(e.end ? 'log.gatherEnd' : 'log.gather', { hero: heroName(e.hero), loot: lootList(e.gold, e.items), gold: e.gold }), 'treasure');
        break;
      case 'empty':
        push(ref('log.empty', { hero: heroName(e.hero) }));
        break;
      case 'spawn':
        push(ref('log.spawn', { monster: mon(e.id) }), 'danger');
        break;
      case 'message':
        push(ref(e.key), 'danger');
        break;
      case 'free':
        push(ref('log.free', { hero: heroName(e.hero) }), 'victory');
        break;
      case 'lead':
        push(ref('log.lead', { hero: heroName(e.hero) }), 'info');
        break;
      case 'seal':
        push(ref('log.seal', { hero: heroName(e.hero), n: e.sealed, total: e.total }), 'victory');
        break;
      case 'escape':
        push(ref('log.escape', { who: actorName(s, e.who) }), 'victory');
        break;
      case 'cleave':
        push(ref('log.cleave', { hero: heroName(e.hero) }), 'combat');
        break;
      case 'bossPhase':
        push(ref('log.bossPhase', { monster: mon(e.id) }), 'danger');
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
      case 'phase':
        // a new round shows as a heading in the chronicle, not as a line
        if (e.phase === 'enemies') push(ref('log.enemies'), 'danger');
        break;
      case 'won':
        push(ref('log.won'), 'victory');
        break;
      case 'lost':
        push(ref('log.lost'), 'danger');
        break;
      default:
        break;
    }
  }
  void SPELL_NUMBERS;
  return out;
}
