// Going back: the versions kept of the scenario, and the steps of this session that undo walks through.

import { useMemo, useState } from 'react';
import { describeStep } from '../core/describe';
import type { History } from '../core/history';
import { deleteSnapshot, listSnapshots, readSnapshot, SNAPSHOT_BUDGET, takeSnapshot, type Snapshot } from '../core/snapshots';
import type { ScenarioPack } from '../../src/scenario/pack';
import { EdIcon } from './icons';
import { Dialog } from './Dialog';

const when = (at: number) => {
  const d = new Date(at);
  const time = d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  return d.toDateString() === new Date().toDateString() ? time : `${d.toLocaleDateString()} ${time}`;
};

export function VersionsDialog({ hist, onJump, onRestore, onToast, onClose }: {
  hist: History<ScenarioPack>;
  onJump(steps: number): void;
  onRestore(pack: ScenarioPack, name: string): void;
  onToast(msg: string): void;
  onClose(): void;
}) {
  const [tab, setTab] = useState<'versions' | 'steps'>('versions');
  const [list, setList] = useState(listSnapshots);
  const [name, setName] = useState('');
  const [everything, setEverything] = useState(false);
  const pack = hist.present;
  const shown = list.filter((s) => everything || s.packId === pack.id);
  const used = Math.round((list.reduce((n, s) => n + s.size, 0) / SNAPSHOT_BUDGET) * 100);

  const restore = (s: Snapshot) => {
    const res = readSnapshot(s.id);
    if (!res.pack) return onToast(res.error ?? 'It cannot be read.');
    onRestore(res.pack, s.name);
  };

  // newest first, with how far each lies from where the work stands
  const steps = useMemo(() => {
    if (tab !== 'steps') return [];
    const states = [...hist.past, hist.present, ...hist.future];
    const here = hist.past.length;
    return states.map((s, i) => ({ key: i, by: i - here, name: i ? describeStep(states[i - 1], s) : 'Where this session starts' })).reverse();
  }, [tab, hist]);

  return (
    <Dialog title="Versions and History" onClose={onClose}>
      <div className="ed-segmented" role="tablist" style={{ width: '100%' }}>
        {([['versions', 'Versions'], ['steps', 'Undo steps']] as const).map(([id, label]) => (
          <button key={id} type="button" role="tab" aria-selected={tab === id} style={{ flex: 1 }} className={tab === id ? 'is-active' : ''} onClick={() => setTab(id)}>{label}</button>
        ))}
      </div>
      {tab === 'versions' ? (
        <>
          <form
            className="ed-row-form"
            onSubmit={(e) => {
              e.preventDefault();
              const res = takeSnapshot(pack, name, false);
              setList(listSnapshots());
              if (res.ok) setName('');
              onToast(res.ok ? 'Version kept' : `Not kept: ${res.reason}.`);
            }}
          >
            <input className="ed-input" aria-label="Name of this version" placeholder="Name of this version" maxLength={60} value={name} onChange={(e) => setName(e.target.value)} />
            <button type="submit" className="ed-btn ed-btn-primary">Keep It</button>
          </form>
          <label className="ed-check">
            <span>Show those of other scenarios</span>
            <input type="checkbox" checked={everything} onChange={(e) => setEverything(e.target.checked)} />
          </label>
          <ul className="ed-versions">
            {shown.map((s) => (
              <li key={s.id}>
                <span>
                  <b>{s.name}</b>
                  <small>{when(s.at)}{s.auto ? ' · automatic' : ''}{s.packId !== pack.id ? ` · ${s.title}` : ''} · {Math.max(1, Math.round(s.size / 1000))} kB</small>
                </span>
                <button type="button" className="ed-btn ed-btn-sm" onClick={() => restore(s)}>Restore</button>
                <button type="button" className="ed-btn ed-btn-sm ed-btn-icon" title="Delete" aria-label={`Delete the version ${s.name}`} onClick={() => setList(deleteSnapshot(s.id))}><EdIcon name="trash" size={12} /></button>
              </li>
            ))}
          </ul>
          {!shown.length && <div className="ed-hint">None yet. One is kept by itself every five minutes of work, and before an import, a replacement or a big deletion.</div>}
          <div className="ed-hint">{used}% of the room for versions is used. The oldest automatic ones make way; yours stay until you delete them. To restore is one step that undo takes back.</div>
        </>
      ) : (
        <ol className="ed-versions" reversed>
          {steps.map((s) => (
            <li key={s.key} className={s.by === 0 ? 'is-on' : s.by > 0 ? 'is-undone' : ''}>
              <button type="button" aria-current={s.by === 0 ? 'step' : undefined} onClick={() => s.by && onJump(s.by)}>{s.name}</button>
              {s.by === 0 && <small>now</small>}
            </li>
          ))}
        </ol>
      )}
    </Dialog>
  );
}
