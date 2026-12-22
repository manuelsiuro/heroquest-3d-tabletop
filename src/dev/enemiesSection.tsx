// The drawer's monster spawner: any monster type, the Deep Vaults' own kinds and variants too,
// next to the selected hero, maybe an elite. A figure the quest did not load is fetched first.
import { useState } from 'react';
import { MONSTERS, figureKind } from '../content/monsters';
import * as dev from '../engine/devOps';
import { ELITE_TRAITS, type EliteTrait, type MonsterType } from '../engine/types';
import { loadFigures, monsterFigures } from '../render/models';
import { monsterName, tr } from '../ui/text';
import { Btn, heroName, Row, Section, selectCls } from './controls';
import type { QuestDrawer } from './sections';

const TYPES = Object.keys(MONSTERS) as MonsterType[];

/** A type's name, its figure when it is a variant, and whether it belongs to the Deep Vaults. */
const label = (type: MonsterType) => {
  const name = tr(monsterName({ type }));
  const kind = figureKind(type);
  return `${name}${kind !== type ? ` (${kind} variant)` : ''}${MONSTERS[type].deep ? ' · deep' : ''}`;
};

export function EnemiesSection({ d }: { d: QuestDrawer }) {
  const { sel, busy, cheat } = d;
  const [type, setType] = useState<MonsterType>('weaver');
  const [elite, setElite] = useState<EliteTrait | ''>('');
  const [loading, setLoading] = useState(false);
  const spawn = async () => {
    setLoading(true);
    try {
      // the World builds the figure as the spawn plays: it must be loaded by then
      await loadFigures(monsterFigures(type));
      await cheat(dev.spawnFoe(sel, type, elite || undefined));
    } finally {
      setLoading(false);
    }
  };
  return (
    <Section title="Spawn a monster" open={false}>
      <Row>
        <select className={selectCls} value={type} onChange={(e) => setType(e.target.value as MonsterType)} aria-label="Monster type">
          {TYPES.map((k) => (
            <option key={k} value={k}>
              {label(k)}
            </option>
          ))}
        </select>
        <select className={selectCls} value={elite} onChange={(e) => setElite(e.target.value as EliteTrait | '')} aria-label="Elite trait">
          <option value="">not elite</option>
          {ELITE_TRAITS.map((k) => (
            <option key={k} value={k}>
              {k}
            </option>
          ))}
        </select>
      </Row>
      <Row>
        <Btn disabled={busy || loading} onClick={() => void spawn()}>
          {loading ? 'Loading figure…' : `Spawn next to ${heroName(sel)}`}
        </Btn>
      </Row>
      <p className="text-[0.74rem] text-[#8f8068]">It wakes at once and acts on the next monster turn. Deep kinds and variants show their own looks.</p>
    </Section>
  );
}
