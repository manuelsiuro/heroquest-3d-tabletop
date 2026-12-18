// The developer drawer's side quests: the floor's side quests with where they stand (look at one,
// move the selected hero next to it, end it done or failed), and new delve floors made with the
// side quests asked for.
import { useState } from 'react';
import { forceSidequests } from '../content/delve/sidequests';
import { delveId, type DelveSize } from '../content/delve/spec';
import { questById } from '../content/quests';
import * as dev from '../engine/devOps';
import { sidequestSpot } from '../engine/sidequest';
import { SIDEQUEST_KINDS, type SidequestKind } from '../engine/types';
import { sidequestLines } from '../ui/sidequests';
import { Btn, Row, Section, selectCls } from './controls';
import type { QuestDrawer } from './sections';

const SIZES: DelveSize[] = ['long', 'vast', 'huge'];

export function SidequestSection({ d, start }: { d: QuestDrawer | null; start(id: string): void }) {
  const [size, setSize] = useState<DelveSize>('long');
  const lines = d ? sidequestLines(d.s) : [];
  const q = d ? questById(d.s.questId) : null;
  /** A new floor (the first of three, so it has a stair) carrying exactly `kinds`. */
  const newFloor = (kinds: SidequestKind[]) => {
    const id = delveId({ size, floors: 3, floor: 0, seed: 1 + (Date.now() % 1_000_000) });
    forceSidequests(id, kinds);
    start(id);
  };
  return (
    <Section title="Side quests" open={lines.length > 0}>
      {d && q && (
        <>
          {!lines.length && <p className="text-[0.78rem] text-[#8f8068] italic">No side quest on this floor (only delve floors have them).</p>}
          <ul className="flex flex-col gap-1.5 text-[0.78rem]">
            {lines.map((l) => {
              const def = q.sidequests!.find((x) => x.id === l.id)!;
              const [x, y] = sidequestSpot(d.s, q, def);
              return (
                <li key={l.id} className={`flex flex-col gap-1 ${l.status === 'open' ? '' : 'opacity-60'}`}>
                  <span>
                    <b className="font-display">
                      {l.id} · {l.kind}
                    </b>{' '}
                    {l.title} ({x},{y}){l.progress && ` · ${l.progress}`}
                  </span>
                  <Row>
                    <Btn onClick={() => d.look(x, y)}>Look</Btn>
                    <Btn disabled={d.busy} onClick={() => void d.cheat(dev.toSidequest(d.sel, l.id))} title="Move the selected hero next to it">
                      Go
                    </Btn>
                    {l.status === 'open' && (
                      <>
                        <Btn disabled={d.busy} onClick={() => void d.cheat(dev.settleSidequest(l.id, 'done'))}>
                          Complete
                        </Btn>
                        <Btn danger disabled={d.busy} onClick={() => void d.cheat(dev.settleSidequest(l.id, 'failed'))}>
                          Fail
                        </Btn>
                      </>
                    )}
                  </Row>
                </li>
              );
            })}
          </ul>
        </>
      )}
      <p className="f-kicker !text-[0.62rem]">New delve floor with</p>
      <Row>
        <select className={`${selectCls} !flex-none`} value={size} onChange={(e) => setSize(e.target.value as DelveSize)} aria-label="Floor size">
          {SIZES.map((z) => (
            <option key={z} value={z}>
              {z}
            </option>
          ))}
        </select>
        {SIDEQUEST_KINDS.map((k) => (
          <Btn key={k} onClick={() => newFloor([k])}>
            {k}
          </Btn>
        ))}
        <Btn onClick={() => newFloor([...SIDEQUEST_KINDS])}>all four</Btn>
      </Row>
    </Section>
  );
}
