// The last look before the campaign goes to its players, then the file for the game's Custom scenarios screen.

import { useMemo, useState } from 'react';
import { serializeScenario } from '../../core/codec';
import { chapterTitle } from '../../core/conditions';
import { preflight, type CheckItem } from '../../core/preflight';
import type { EditorIssue } from '../../core/types';
import type { ScenarioPack } from '../../../src/scenario/pack';
import { playsTheSame, type CampaignReport } from '../../runtime/campaignSimulator';
import { downloadText } from '../download';
import { EdIcon } from '../icons';

/** Lines shown of one check before the rest is folded away. */
const SHOWN = 6;

export function PublishTab({ pack, report, onOpen, onSimulate, onSettings, onPackTexts, onToast }: { pack: ScenarioPack; report: CampaignReport | undefined; onOpen(i: number, issue?: EditorIssue): void; onSimulate(): void; onSettings(): void; onPackTexts(): void; onToast(m: string): void }) {
  const checks = useMemo(() => {
    const measured = report && playsTheSame(report.pack, pack) ? report.chapters.map((c) => ({ tries: c.reached, winRate: c.winRate })) : null;
    return preflight(pack, measured);
  }, [pack, report]);
  const [open, setOpen] = useState<string[]>([]);
  const errors = checks.flatMap((c) => c.items).filter((i) => i.severity === 'error').length;
  const warnings = checks.flatMap((c) => c.items).length - errors;
  const file = `${pack.id}.scenario.json`;
  return (
    <>
      <div className="ed-publish-head">
        <p role="status">
          {errors ? <><b>{errors} {errors === 1 ? 'error' : 'errors'}</b> to mend before it can be played.</> : warnings ? <><b>Ready to play</b>, with {warnings} {warnings === 1 ? 'thing' : 'things'} to look at.</> : <b>Ready to play: nothing to mend.</b>}
        </p>
        <button
          type="button"
          className="ed-btn ed-btn-primary"
          disabled={errors > 0}
          onClick={() => {
            downloadText(file, serializeScenario(pack), 'application/json');
            onToast(`Downloaded ${file}`);
          }}
        >
          <EdIcon name="download" size={13} /> Export the campaign
        </button>
      </div>
      <p className="ed-hint">The file <code>{file}</code> holds every chapter with its texts. In the game, open Custom scenarios and import it.</p>
      <ul className="ed-checks">
        {checks.map((c) => {
          const bad = c.items.some((i) => i.severity === 'error');
          const state = bad ? 'error' : c.items.length || c.pending ? 'warning' : 'ok';
          const all = open.includes(c.id);
          return (
            <li key={c.id} className="ed-check-row">
              <h3 className={`ed-note is-${state}`}>
                <EdIcon name={state === 'ok' ? 'check' : state === 'error' ? 'error' : 'warn'} size={14} /> {c.title}
                <span className="ed-sr">{state === 'ok' ? 'passed' : state}</span>
              </h3>
              {c.pending && (
                <p className="ed-check-item">
                  {c.pending} <button type="button" className="ed-link" onClick={onSimulate}>Go to the simulation</button>
                </p>
              )}
              {(all ? c.items : c.items.slice(0, SHOWN)).map((item, i) => <Item key={i} pack={pack} item={item} onOpen={onOpen} onPack={item.settings ? onSettings : onPackTexts} />)}
              {c.items.length > SHOWN && (
                <button type="button" className="ed-link ed-check-item" aria-expanded={all} onClick={() => setOpen(all ? open.filter((x) => x !== c.id) : [...open, c.id])}>
                  {all ? 'Show fewer' : `Show ${c.items.length - SHOWN} more`}
                </button>
              )}
            </li>
          );
        })}
      </ul>
    </>
  );
}

function Item({ pack, item, onOpen, onPack }: { pack: ScenarioPack; item: CheckItem; onOpen(i: number, issue?: EditorIssue): void; onPack(): void }) {
  const { chapter } = item;
  const jump = () => (chapter === undefined ? onPack() : onOpen(chapter, item.issue));
  return (
    <p className={`ed-check-item is-${item.severity}`}>
      <span className="ed-sr">{item.severity}: </span>
      <button type="button" className="ed-link" onClick={jump}>{chapter === undefined ? 'The scenario' : `${chapter + 1}. ${chapterTitle(pack.chapters[chapter])}`}</button> {item.message}
    </p>
  );
}
