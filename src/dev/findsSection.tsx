// The developer drawer's finds section: gives the selected hero any find of the Deep Vaults.
import { useState } from 'react';
import { FINDS, FIND_IDS, type FindId } from '../content/finds/finds';
import * as dev from '../engine/devOps';
import { parseDelveId } from '../content/delve/spec';
import { t } from '../i18n';
import { findText } from '../ui/findText';
import { Btn, heroName, Row, Section, selectCls } from './controls';
import type { QuestDrawer } from './sections';

const groupOf = (id: FindId) => {
  const r = FINDS[id];
  return r.kind === 'worn' ? r.slot : r.kind;
};
const GROUPS = [...new Set(FIND_IDS.map(groupOf))];

export function FindsSection({ d }: { d: QuestDrawer }) {
  const [id, setId] = useState<FindId>(FIND_IDS[0]);
  if (!parseDelveId(d.s.questId)) return null;
  return (
    <Section title="Finds (243 items)" open={false}>
      <Row>
        <select className={selectCls} value={id} onChange={(e) => setId(e.target.value as FindId)} aria-label="Find">
          {GROUPS.map((g) => (
            <optgroup key={g} label={g}>
              {FIND_IDS.filter((k) => groupOf(k) === g).map((k) => (
                <option key={k} value={k}>
                  {t(`item.${k}.name`)}
                </option>
              ))}
            </optgroup>
          ))}
        </select>
        <Btn disabled={d.busy} onClick={() => void d.cheat(dev.giveAnyFind(d.sel, id))}>{`Give to ${heroName(d.sel)}`}</Btn>
      </Row>
      <p className="text-[0.74rem] text-[#8f8068]">{findText(id)}</p>
    </Section>
  );
}
