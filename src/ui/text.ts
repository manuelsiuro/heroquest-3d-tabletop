import { hasKey, t } from '../i18n';
import type { Actor, GameState, MonsterState } from '../engine/types';
import { heroesOf, type PairId } from '../content/bonds';
import { parseDelveId } from '../content/delve/spec';
import { parseWorldId, wildKind } from '../content/world/ids';
import { questById } from '../content/quests';
import { RECKONING } from '../content/reckoning';
import { captiveKey } from '../content/sidequests';
import type { FolkId } from '../content/world/folk';
import { regionOfQuest } from '../content/world/regions';

/** A piece of text that is translated when shown, so a language switch re-translates history. */
export type TextRef = { k: string; p?: Record<string, TextParam> };
export type TextParam = string | number | TextRef;

export const ref = (k: string, p?: Record<string, TextParam>): TextRef => ({ k, p });

export function tr(r: TextRef): string {
  const p: Record<string, string | number> = {};
  for (const [name, v] of Object.entries(r.p ?? {})) p[name] = typeof v === 'object' ? tr(v) : v;
  return t(r.k, p);
}

/** A chapter's number in its land's story, from 1; 0: Harrow Vale's prologue. (The other lands' `order` tells how hard one is: they skip a number.) */
export function chapterNo(id: string): number {
  const land = regionOfQuest(id);
  const i = land?.chapters.findIndex((q) => q.id === id) ?? -1;
  return i < 0 ? questById(id).order : land?.id === 'vale' ? i : i + 1;
}
/** What it is called by its place in the story. */
export const chapterName = (id: string): string => {
  const n = chapterNo(id);
  return n ? t('campaign.chapter', { n }) : t('campaign.prologue');
};

/** A chapter by its number and one more name, its title or its place: only the number beside the same name (`shown`). */
export const chapterAnd = (id: string, name: string, shown: string): string => (name.toLowerCase() === shown.toLowerCase() ? chapterName(id) : `${chapterName(id)} · ${name}`);

/** What a Reckoning is called (content/reckoning.ts), and what the company that is in it is. */
export const reckoningName = (cycle: number): string => (cycle <= RECKONING.hardest ? t(`reckoning.name.${cycle}`) : t('reckoning.name.more', { n: cycle }));
export const companyTitle = (cycle: number): string | null => (cycle > 1 ? t(`reckoning.title.${Math.min(cycle, RECKONING.hardest)}`) : null);

/** A thing and what it is ("Gold: 40"), as the language writes its colon. */
export const pair = (a: string, b: string | number): string => t('label.pair', { a, b });

export const heroName = (id: string): TextRef => ref(`hero.${id}.name`);

/** Two heroes, by their names. */
export function pairName(p: PairId): string {
  const [a, b] = heroesOf(p);
  return t('fire.pair', { a: t(`hero.${a}.name`), b: t(`hero.${b}.name`) });
}

/** An ambush has the words of its kind, told for the land it happens on; one to break through, the land's own. */
function writtenText(id: string, part: 'title' | 'brief' | 'goal'): TextRef {
  const place = parseWorldId(id);
  const kind = place?.wild && wildKind(place.wild.seed);
  if (!kind || kind === 'break') return ref(`quest.${place?.base ?? id}.${part}`);
  if (part === 'brief') return ref(`quest.wild.${kind}.${place.wild!.land}`);
  const q = questById(id);
  const leader = q.monsters.find((m) => m.id === 'leader');
  return ref(`quest.wild.${kind}.${part}`, { ...(q.objective.kind === 'hold' ? { n: q.objective.rounds } : {}), ...(leader ? { leader: monsterName(leader) } : {}) });
}

/** A quest's title, briefing or goal: a written quest's own text, a place's of the vale (whatever its level), or a delve floor's, made from its id. */
export function questText(id: string, part: 'title' | 'brief' | 'goal'): TextRef {
  const d = parseDelveId(id);
  if (!d) return writtenText(id, part);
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

/** What winning a written quest leads to, told on the results screen; none on a return visit to a place of the vale, nor for an ambush or a floor of the Deep Vaults. */
export function aftermath(id: string): string | null {
  const place = parseWorldId(id);
  const key = `result.${place?.base ?? id}.spoken`;
  return hasKey(key) && !place?.again ? key : null;
}

/** What a quest's master says when the company first sees them, for those who speak; not on a return visit. */
export function masterLine(id: string): string | null {
  const place = parseWorldId(id);
  const key = `foe.${place?.base ?? id}.line`;
  return hasKey(key) && !place?.again ? key : null;
}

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

/** The quest's prisoner by name ("Corwen Hale"), or "the captive" in a scenario, which gives them none. */
export const captiveName = (s: Pick<GameState, 'questId'>): TextRef => ref(captiveKey(questById(s.questId)));

/** A villager's name on this quest: a scenario may give them one of its own. */
export const folkName = (questId: string, folk: FolkId): TextRef => ref(ownFolkName(questId, folk) ?? `folk.${folk}.name`);

/** What they are ("Reeve of Alderwick"); null for one the scenario has renamed, who is someone else. */
export const folkTitle = (questId: string, folk: FolkId): TextRef | null => {
  const own = ownFolkName(questId, folk);
  return own === undefined ? ref(`folk.${folk}.title`) : hasKey(`${own}.title`) ? ref(`${own}.title`) : null;
};

const ownFolkName = (questId: string, folk: FolkId) => questById(questId).folk?.find((f) => f.id === folk)?.name;

export function actorName(s: GameState, a: Actor): TextRef {
  if (a.kind === 'hero') return heroName(a.id);
  if (a.kind === 'companion') return captiveName(s);
  const m = s.monsters.find((mm) => mm.id === a.id);
  return m ? monsterName(m) : ref('misc.none');
}

/** Capitalises the first letter (French boss names start lower-case mid-sentence). */
export const cap = (s: string) => (s ? s[0].toUpperCase() + s.slice(1) : s);
