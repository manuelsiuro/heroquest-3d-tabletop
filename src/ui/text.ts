import { t } from '../i18n';
import type { Actor, GameState, MonsterState } from '../engine/types';
import { parseDelveId } from '../content/delve/spec';
import { questById } from '../content/quests';
import { captiveKey, companionFigure } from '../content/sidequests';

/** A piece of text that is translated when shown, so a language switch re-translates history. */
export type TextRef = { k: string; p?: Record<string, TextParam> };
export type TextParam = string | number | TextRef;

export const ref = (k: string, p?: Record<string, TextParam>): TextRef => ({ k, p });

export function tr(r: TextRef): string {
  const p: Record<string, string | number> = {};
  for (const [name, v] of Object.entries(r.p ?? {})) p[name] = typeof v === 'object' ? tr(v) : v;
  return t(r.k, p);
}

export const heroName = (id: string): TextRef => ref(`hero.${id}.name`);

/** A quest's title, briefing or goal: a written quest's own text, or a delve floor's, made from its id. */
export function questText(id: string, part: 'title' | 'brief' | 'goal'): TextRef {
  const d = parseDelveId(id);
  if (!d) return ref(`quest.${id}.${part}`);
  const last = d.floor === d.floors - 1;
  if (part === 'title') return d.floors === 1 ? ref('delve.quest.title1') : ref('delve.quest.title', { floor: d.floor + 1, floors: d.floors });
  if (part === 'goal') {
    const q = questById(id);
    const o = q.objective;
    if (o.kind === 'slay') {
      const boss = q.monsters.find((m) => m.boss);
      return ref('delve.quest.goalBoss', { boss: ref(boss?.name ?? 'boss.deepWarden') });
    }
    if (o.kind === 'seal') return ref('delve.quest.goalSeal');
    if (o.kind === 'retrieve') return ref('delve.quest.goalRetrieve');
    if (o.kind === 'rescue') return ref('delve.quest.goalRescue');
    return ref('delve.quest.goal');
  }
  return ref(last ? 'delve.quest.briefLast' : 'delve.quest.brief', { size: ref(`delve.size.${d.size}`), seed: d.seed });
}

/** The same, translated now. */
export const questT = (id: string, part: 'title' | 'brief' | 'goal') => tr(questText(id, part));
/**
 * A monster's name; an elite's carries its trait ("Burning Orc Brute", « Brute orque ardente »).
 * French adjectives agree with the name: `foe.feminine` lists the types whose French name is
 * feminine (English has one form, so the choice is made once, from the French table).
 */
export function monsterName(m: Pick<MonsterState, 'name' | 'type' | 'elite'>): TextRef {
  const base = ref(m.name ?? `monster.${m.type}`);
  // a side quest's champion goes by its own name ("Varnok the Unbowed"), as in its quest's title:
  // its trait's French form would agree with the monster type, not with the name
  if (!m.elite || m.name?.startsWith('champion.')) return base;
  const fem = t('foe.feminine', undefined, 'fr').split(' ').includes(m.type);
  return ref(`foe.elite.${m.elite}${fem ? '.f' : ''}`, { name: base });
}

/** A delve floor's captive by name ("Corwen Hale"), or "the captive" on a floor made before they had one. */
export const captiveName = (s: Pick<GameState, 'questId'>): TextRef => ref(captiveKey(questById(s.questId)));

export function actorName(s: GameState, a: Actor): TextRef {
  if (a.kind === 'hero') return heroName(a.id);
  // a delve floor's companion is the captive of a side quest
  if (a.kind === 'companion') return companionFigure(questById(s.questId)) === 'captive' ? captiveName(s) : ref('companion.name');
  const m = s.monsters.find((mm) => mm.id === a.id);
  return m ? monsterName(m) : ref('misc.none');
}

/** Capitalises the first letter (French boss names start lower-case mid-sentence). */
export const cap = (s: string) => (s ? s[0].toUpperCase() + s.slice(1) : s);
