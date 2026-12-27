// The campaign in numbers: how hard, how rich and how long, chapter after chapter, and what stands out.

import { useMemo } from 'react';
import { BIOME_CATALOG, OBJECTIVE_CATALOG } from '../../core/catalog';
import { chapterTitle } from '../../core/conditions';
import { packStats } from '../../core/stats';
import type { ScenarioPack } from '../../../src/scenario/pack';
import { EdIcon } from '../icons';
import { ChapterChart } from './ChapterChart';

const whole = (n: number) => Math.round(n).toLocaleString('en');
const roomName = (r: string) => (r === '.' ? 'corridors' : `room ${r}`);

export function CurvesTab({ pack, onOpen }: { pack: ScenarioPack; onOpen(i: number): void }) {
  const s = useMemo(() => packStats(pack), [pack]);
  const names = pack.chapters.map((c, i) => `${i + 1}. ${chapterTitle(c)}`);
  const { total, variety } = s;
  const tiles: Array<[string, string]> = [
    ['Chapters', String(s.chapters.length)],
    ['Rounds, about', whole(total.rounds)],
    ['Gold', whole(total.gold)],
    ['Finds', whole(total.finds)],
    ['Consumables', whole(total.consumables)],
    ['Kinds of foes', String(variety.foes)],
    ['Settings', String(variety.settings)],
    ['Goals', String(variety.goals)],
    ['Reading', `${Math.max(1, Math.round(total.minutes))} min`],
  ];
  return (
    <>
      <dl className="ed-tiles">
        {tiles.map(([k, v]) => (
          <div key={k}><dt>{k}</dt><dd>{v}</dd></div>
        ))}
      </dl>
      <section aria-label="What stands out">
        <h3 className="ed-card-title">What stands out</h3>
        {s.warnings.length === 0 && <p className="ed-note is-ok"><EdIcon name="check" size={12} /> Nothing: no spike, no chapter without treasure, no goal or setting again and again.</p>}
        <ul className="ed-notes">
          {s.warnings.map((w) => (
            <li key={w.chapter + w.message} className="ed-note is-warning">
              <EdIcon name="warn" size={12} />
              <span><button type="button" className="ed-link" onClick={() => onOpen(w.chapter)}>{names[w.chapter]}</button> {w.message}</span>
            </li>
          ))}
        </ul>
      </section>
      <div className="ed-charts">
        <ChapterChart title="Threat" hint="how hard its foes are to beat, all rooms together" values={s.chapters.map((c) => c.threat)} names={names} />
        <ChapterChart title="Treasure" hint="gold in chests, valuables and the reward" values={s.chapters.map((c) => c.gold)} names={names} />
        <ChapterChart title="Length" hint="rounds, about, from the way to walk and the foes" values={s.chapters.map((c) => c.rounds)} names={names} />
      </div>
      <h3 className="ed-card-title">Chapter by chapter</h3>
      <div className="ed-table-wrap" tabIndex={0} role="region" aria-label="Chapter by chapter">
        <table className="ed-table">
          <thead>
            <tr>
              {['Chapter', 'Level', 'Setting', 'Goal', 'Rooms', 'Foes (kinds)', 'Threat', 'Hardest rooms', 'Gold', 'Finds', 'Consumables', 'Prize', 'Traders', 'Steps to the goal', 'Rounds', 'Reading'].map((h) => (
                <th key={h} scope="col">{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {s.chapters.map((c, i) => (
              <tr key={names[i]}>
                <th scope="row"><button type="button" className="ed-link" onClick={() => onOpen(i)}>{names[i]}</button></th>
                <td>{c.level}</td>
                <td>{BIOME_CATALOG[c.biome].label}</td>
                <td>{OBJECTIVE_CATALOG[c.goal].label}</td>
                <td>{c.rooms}</td>
                <td>{c.foes} ({c.kinds})</td>
                <td>{whole(c.threat)}</td>
                <td>{c.byRoom.slice(0, 3).map((r) => `${roomName(r.room)}: ${whole(r.threat)}`).join(', ') || 'none'}</td>
                <td>{whole(c.gold)}</td>
                <td>{c.finds.toFixed(1)}</td>
                <td>{c.consumables}</td>
                <td>{c.prize ? 'yes' : 'no'}</td>
                <td>{c.traders}</td>
                <td>{c.distance ?? 'no way'}</td>
                <td>{c.rounds}</td>
                <td>{c.minutes.toFixed(1)} min</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}
