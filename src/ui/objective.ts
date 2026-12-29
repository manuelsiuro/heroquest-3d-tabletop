// The quest's objective as the top bar tells it: how far along it is, whether it is urgent, and
// how far the exit is while the place falls.
import { questById } from '../content/quests';
import { exitSteps } from '../engine/collapse';
import { boardOfState, onBoard, sealProgress } from '../engine/queries';
import type { GameState, MonsterState } from '../engine/types';
import { messageKey, t } from '../i18n';
import { cap, captiveName, monsterName, tr } from './text';

/** "The Stone Seneschal · Body 5/8" */
const foeBodyLine = (m: MonsterState) => `${cap(tr(monsterName(m)))} · ${t('stat.bodyShort', { n: Math.max(0, m.body), max: m.maxBody })}`;

export function objectiveProgress(s: GameState): string | null {
  const q = questById(s.questId);
  const o = q.objective;
  if (o.kind === 'seal') {
    const { sealed, total } = sealProgress(s);
    // (a land's three are no altars: lanterns, mirrors...)
    return t(messageKey('objective.sealed', q.id), { n: sealed, total });
  }
  if (o.kind === 'retrieve') {
    const h = s.heroes.find((hh) => hh.relic === o.relic);
    if (!h) return null;
    const hero = t(`hero.${h.id}.name`);
    return o.relic === 'ember_crown' ? t('objective.crownCarried', { hero }) : t('objective.relicCarried', { hero, relic: t(`relic.${o.relic}`) });
  }
  // a warden to slay, then a run for the exit as the place falls
  if (o.kind === 'slayEscape') {
    if (s.collapse) return t(messageKey('objective.escapeNow', q.id), { n: s.heroes.filter(onBoard).length });
    const m = s.monsters.find((mm) => mm.id === o.target || mm.name === o.target);
    if (!m) return null;
    if (m.aware && m.alive) return foeBodyLine(m);
    return t('objective.slay', { monster: tr(monsterName(m)) });
  }
  if (o.kind === 'hold') return s.phase === 'won' ? null : t('objective.hold', { n: o.rounds - s.round + 1 });
  if (o.kind === 'rescue' && s.companion?.leader) return t('objective.ledBy', { hero: t(`hero.${s.companion.leader}.name`), name: tr(captiveName(s)) });
  if (o.kind === 'slay') {
    const m = s.monsters.find((mm) => mm.id === o.target || mm.name === o.target);
    if (m && m.aware) return foeBodyLine(m);
  }
  return null;
}

/** The objective line burns red: the place is falling and heroes are still inside. */
export const objectiveUrgent = (s: GameState) => questById(s.questId).objective.kind === 'slayEscape' && s.collapse !== null && s.phase !== 'won';

/** Squares from the active hero (else the one nearest the exit) to the exit, or null. */
export function exitDistance(s: GameState): number | null {
  const b = boardOfState(s);
  const dist = exitSteps(s, b);
  const at = (h: GameState['heroes'][number]) => dist[h.y * b.w + h.x];
  const active = s.heroes.find((h) => h.id === s.active && onBoard(h));
  if (active && at(active) >= 0) return at(active);
  const all = s.heroes.filter(onBoard).map(at).filter((d) => d >= 0);
  return all.length ? Math.min(...all) : null;
}
