// A floor's side quests (a chapter's: its puzzle) as the interface tells them: a title, a short label, how far along
// each one is, and where it is (the level map's marker, the developer tool's teleport).

import { isDelve } from '../content/delve/spec';
import { questById } from '../content/quests';
import { SIDEQUEST } from '../content/sidequests';
import { questOf } from '../engine/queries';
import type { GameState, SidequestDef, SidequestKind, SidequestState } from '../engine/types';
import { t } from '../i18n';
import type { IconName } from './forge/icons';
import { captiveName, ref, tr, type TextRef } from './text';

export interface SidequestLine {
  id: string;
  kind: SidequestKind;
  status: SidequestState['status'];
  /** "Slay Varnok the Unbowed" */
  title: string;
  /** "Champion" */
  short: string;
  /** "2/4 lit", "carried by the Ranger", or null. */
  progress: string | null;
  icon: IconName;
}

const SIDEQUEST_ICON: Record<SidequestKind, IconName> = { rescue: 'lock', relic: 'crown', champion: 'skull', braziers: 'flame' };

/** A side quest's title, translated when shown ("Slay Varnok the Unbowed": the champion's own name, without its trait). */
export function sidequestTitle(s: GameState, def: SidequestDef): TextRef {
  switch (def.kind) {
    case 'rescue':
      return ref(questById(s.questId).exit ? 'side.rescue.title' : 'side.rescue.titleLast', { name: captiveName(s) });
    case 'relic':
      return ref('side.relic.title', { relic: ref(`relic.${def.relic}`) });
    case 'champion':
      return ref('side.champion.title', { name: ref(s.monsters.find((m) => m.id === def.target)?.name ?? 'side.champion.short') });
    case 'braziers':
      // (which ones is a chapter's riddle)
      return ref(isDelve(s.questId) ? 'side.braziers.title' : 'side.braziers.titleSome', { n: def.braziers?.length ?? 0, total: questOf(s).furniture.filter((f) => f.type === 'brazier').length });
  }
}

/** Braziers of a side quest lit so far. */
const litCount = (s: GameState, def: SidequestDef) => (def.braziers ?? []).filter((f) => s.kindled.includes(f)).length;

function progress(s: GameState, def: SidequestDef, st: SidequestState): string | null {
  if (st.status !== 'open') return t(`side.status.${st.status}`);
  const hero = (id: string) => t(`hero.${id}.name`);
  switch (def.kind) {
    case 'rescue': {
      const c = s.companion;
      if (!c || !c.freed) return t('side.progress.caged');
      const body = { n: st.body ?? SIDEQUEST.prisonerBody, max: SIDEQUEST.prisonerBody };
      return c.leader ? t('side.progress.led', { ...body, hero: hero(c.leader) }) : t('side.progress.waiting', body);
    }
    case 'relic': {
      const carrier = s.heroes.find((h) => h.alive && h.relic === def.relic);
      if (carrier) return t('side.progress.carried', { hero: hero(carrier.id) });
      return s.dropped.some((d) => d.relic === def.relic) ? t('side.progress.dropped') : null;
    }
    case 'champion': {
      const m = s.monsters.find((mm) => mm.id === def.target);
      return m && m.alive && m.aware ? t('stat.bodyShort', { n: m.body, max: m.maxBody }) : null;
    }
    case 'braziers':
      return t('side.progress.lit', { n: litCount(s, def), total: def.braziers?.length ?? 0 });
  }
}

/** The floor's side quests, in order (on a chapter, its puzzle's vault). */
export function sidequestLines(s: GameState): SidequestLine[] {
  const defs = questOf(s).sidequests ?? [];
  const out: SidequestLine[] = [];
  for (const st of s.sidequests ?? []) {
    const def = defs.find((d) => d.id === st.id);
    if (!def) continue;
    out.push({
      id: st.id,
      kind: def.kind,
      status: st.status,
      title: tr(sidequestTitle(s, def)),
      short: t(`side.${def.kind}.short`),
      progress: progress(s, def, st),
      icon: SIDEQUEST_ICON[def.kind],
    });
  }
  return out;
}
