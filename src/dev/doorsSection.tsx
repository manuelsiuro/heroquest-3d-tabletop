// The developer drawer's doors section (Deep Vaults floors only): give keys, open every locked,
// stuck or sealed door, reveal every secret, and list the locks with where their keys are and the
// sealed doors with the switch that opens each.
import { isDelve } from '../content/delve/spec';
import * as dev from '../engine/devOps';
import { KEY_COLORS, type DoorState, type GameState } from '../engine/types';
import { t } from '../i18n';
import { monsterName, tr } from '../ui/text';
import { Btn, heroName, Row, Section } from './controls';
import type { QuestDrawer } from './sections';

/** Where a key of a colour is now: lying, in a chest, carried by a foe or a hero, or used. */
function keyWhere(s: GameState, d: DoorState): { text: string; at?: [number, number] } {
  const k = d.lock!;
  const lying = s.keys?.find((kk) => kk.key === k);
  if (lying) return { text: `on the floor (${lying.x},${lying.y})`, at: [lying.x, lying.y] };
  const chest = s.chests.find((c) => c.key === k);
  if (chest) return { text: `in chest ${chest.id} (${chest.x},${chest.y})`, at: [chest.x, chest.y] };
  const foe = s.monsters.find((m) => m.alive && m.key === k);
  if (foe) return { text: `carried by ${tr(monsterName(foe))} (${foe.x},${foe.y})`, at: [foe.x, foe.y] };
  const hero = s.heroes.find((h) => h.keys?.includes(k));
  if (hero) return { text: `carried by ${heroName(hero.id)}` };
  return { text: d.open ? 'used' : 'gone' };
}

const state = (d: DoorState) => (d.broken ? 'broken' : d.open ? 'open' : d.toughness !== undefined ? `closed, toughness ${d.toughness}` : 'closed');

export function DoorsSection({ d }: { d: QuestDrawer }) {
  const { s, sel, busy, cheat, look } = d;
  if (!isDelve(s.questId)) return null;
  const locks = s.doors.filter((dd) => dd.lock !== undefined);
  const seals = s.doors.filter((dd) => dd.rune);
  const stuck = s.doors.filter((dd) => dd.stuck);
  const secrets = s.doors.filter((dd) => dd.secret && !dd.rune);
  const hidden = s.pieces.filter((p) => p.hidden).length + secrets.filter((dd) => !dd.found).length;
  return (
    <Section title="Doors, keys and secrets">
      <Row label="Give key">
        {KEY_COLORS.map((k) => (
          <Btn key={k} disabled={busy} onClick={() => void cheat(dev.giveKey(sel, k))}>
            {t(`key.${k}`)}
          </Btn>
        ))}
      </Row>
      <Row>
        <Btn disabled={busy} onClick={() => void cheat(dev.openWorkedDoors())}>
          Open all doors
        </Btn>
        <Btn disabled={busy || !hidden} onClick={() => void cheat(dev.revealSecrets())}>
          Reveal secrets ({hidden})
        </Btn>
      </Row>
      <ul className="flex flex-col gap-1 text-[0.78rem]">
        {locks.map((dd) => {
          const w = keyWhere(s, dd);
          return (
            <li key={dd.id} className="flex items-center gap-1.5">
              <span className="min-w-0 flex-1">
                <b className="font-display">{dd.id}</b> locked ({t(`key.${dd.lock!}`)}), {state(dd)} · key {w.text}
              </span>
              <Btn onClick={() => look(dd.x, dd.y)}>Door</Btn>
              {w.at && <Btn onClick={() => look(w.at![0], w.at![1])}>Key</Btn>}
            </li>
          );
        })}
        {seals.map((dd) => {
          const sw = s.pieces.find((p) => p.door === dd.id);
          return (
            <li key={dd.id} className="flex items-center gap-1.5">
              <span className="min-w-0 flex-1">
                <b className="font-display">{dd.id}</b> {dd.secret ? 'hidden passage' : 'rune seal'}, {state(dd)} · opened by{' '}
                {sw ? `${sw.type} ${sw.id} (${sw.x},${sw.y})${sw.hidden ? ', hidden' : ''}` : 'nothing'}
              </span>
              <Btn onClick={() => look(dd.x, dd.y)}>Door</Btn>
              {sw && <Btn onClick={() => look(sw.x, sw.y)}>Switch</Btn>}
            </li>
          );
        })}
        {stuck.map((dd) => (
          <li key={dd.id} className="flex items-center gap-1.5">
            <span className="min-w-0 flex-1">
              <b className="font-display">{dd.id}</b> stuck, {state(dd)}
            </span>
            <Btn onClick={() => look(dd.x, dd.y)}>Door</Btn>
          </li>
        ))}
        {secrets.map((dd) => (
          <li key={dd.id} className="flex items-center gap-1.5">
            <span className="min-w-0 flex-1">
              <b className="font-display">{dd.id}</b> {dd.illusory ? 'illusory wall' : 'secret door'}, {dd.found ? 'found' : 'hidden'}
            </span>
            <Btn onClick={() => look(dd.x, dd.y)}>Door</Btn>
          </li>
        ))}
      </ul>
    </Section>
  );
}
