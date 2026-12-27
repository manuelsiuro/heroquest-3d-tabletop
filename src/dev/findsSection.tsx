// The developer drawer's finds section: gives the selected hero any find or a whole set, and wakes a relic.
import { useState } from 'react';
import { FINDS, FIND_IDS, type FindId } from '../content/finds/finds';
import { isRelic } from '../content/finds/legends';
import { SET_IDS, setOf, type SetId } from '../content/finds/sets';
import * as dev from '../engine/devOps';
import { t } from '../i18n';
import { findText } from '../ui/findText';
import { Btn, heroName, Row, Section, selectCls } from './controls';
import type { QuestDrawer } from './sections';

const groupOf = (id: FindId) => {
  const r = FINDS[id];
  return r.kind === 'worn' ? r.slot : r.kind;
};
const GROUPS = [...new Set(FIND_IDS.map(groupOf))];

/** A find's name, with the marks of a relic and of its set. */
const nameOf = (id: FindId) => [t(`item.${id}.name`), isRelic(id) && 'relic', setOf(id) && t(`set.${setOf(id)}.name`)].filter(Boolean).join(' · ');

export function FindsSection({ d }: { d: QuestDrawer }) {
  const [id, setId] = useState<FindId>(FIND_IDS[0]);
  const [set, setSet] = useState<SetId>(SET_IDS[0]);
  return (
    <Section title={`Finds (${FIND_IDS.length} items)`} open={false}>
      <Row>
        <select className={selectCls} value={id} onChange={(e) => setId(e.target.value as FindId)} aria-label="Find">
          {GROUPS.map((g) => (
            <optgroup key={g} label={g}>
              {FIND_IDS.filter((k) => groupOf(k) === g).map((k) => (
                <option key={k} value={k}>
                  {nameOf(k)}
                </option>
              ))}
            </optgroup>
          ))}
        </select>
        <Btn disabled={d.busy} onClick={() => void d.cheat(dev.giveAnyFind(d.sel, id))}>{`Give to ${heroName(d.sel)}`}</Btn>
        <Btn disabled={d.busy || !isRelic(id)} onClick={() => void d.cheat(dev.wakeRelic(d.sel, id))}>Wake</Btn>
      </Row>
      <p className="text-[0.74rem] text-[#8f8068]">{findText(id)}</p>
      <Row>
        <select className={selectCls} value={set} onChange={(e) => setSet(e.target.value as SetId)} aria-label="Set">
          {SET_IDS.map((k) => (
            <option key={k} value={k}>
              {t(`set.${k}.name`)}
            </option>
          ))}
        </select>
        <Btn disabled={d.busy} onClick={() => void d.cheat(dev.giveSet(d.sel, set))}>Give the set</Btn>
      </Row>
    </Section>
  );
}
