// The conversations of a chapter: its villagers, the talk of one of them, and the line in hand.

import { useMemo, useState } from 'react';
import { FOLK_IDS, type FolkId } from '../../../src/content/world/folk';
import { factChoices } from '../../core/conditions';
import { addNode, applyDraft, deleteTalk, diagnoseTalks, folkLabel, nodesOf, type TalkDraft } from '../../core/talks';
import type { ScenarioChapter, ScenarioPack } from '../../../src/scenario/pack';
import { EdIcon } from '../icons';
import { FolkColumn, WriteFor } from './FolkColumn';
import { NodeEditor } from './NodeEditor';
import { StartFrom } from './StartFrom';
import { TalkGraphView, TalkListView } from './TalkGraph';
import { TalkPreview } from './TalkPreview';

export interface TalkEditorProps {
  pack: ScenarioPack;
  chapterIndex: number;
  /** Who and which line to show first. */
  folk?: FolkId;
  node?: string;
  editChapter(change: (c: ScenarioChapter) => ScenarioChapter, coalesceKey?: string): boolean;
  onToast(msg: string): void;
}

type View = 'graph' | 'list';
type Side = 'line' | 'play' | 'start';
/** On a narrow screen, one of the three columns at a time. */
type Column = 'folk' | 'talk' | 'side';

export function TalkEditor({ pack, chapterIndex, editChapter, onToast, ...first }: TalkEditorProps) {
  const chapter = pack.chapters[chapterIndex];
  const placed = [...new Set((chapter.quest.folk ?? []).map((f) => f.id))];
  const others = FOLK_IDS.filter((f) => !placed.includes(f) && nodesOf(chapter, f).length > 0);
  const [picked, setPicked] = useState<FolkId | undefined>(first.folk);
  const folk = picked ?? placed[0] ?? others[0];
  const [line, setLine] = useState<string | null>(first.node ?? null);
  const [view, setView] = useState<View>('graph');
  const [side, setSide] = useState<Side>('line');
  const [column, setColumn] = useState<Column>(first.node === undefined ? 'talk' : 'side');
  /** Each run of the preview from somewhere is a new one. */
  const [run, setRun] = useState<{ n: number; from: string | null }>({ n: 0, from: null });

  const known = useMemo(() => factChoices(pack, chapterIndex, true), [pack, chapterIndex]);
  const faults = useMemo(() => diagnoseTalks(chapter, pack), [chapter, pack]);
  const mine = faults.filter((f) => f.at.folk === folk);
  const nodes = folk ? nodesOf(chapter, folk) : [];
  const node = nodes.find((n) => n.id === line);
  const listed = [...new Set([...placed, ...others, ...(folk ? [folk] : [])])];

  const choose = (f: FolkId) => {
    setPicked(f);
    setLine(null);
    setSide('line');
    setRun((r) => ({ n: r.n + 1, from: null }));
    setColumn('talk');
  };
  const select = (id: string | null) => {
    setLine(id);
    setSide('line');
    if (id !== null) setColumn('side');
  };
  const playFrom = (from: string | null) => {
    setRun((r) => ({ n: r.n + 1, from }));
    setSide('play');
    setColumn('side');
  };
  const start = (draft: TalkDraft, mode: 'replace' | 'add') => {
    if (!folk) return;
    editChapter((c) => applyDraft(c, folk, draft, mode));
    setLine(null);
    setSide('line');
    setColumn('talk');
    onToast(mode === 'add' ? 'Added to the talk' : 'Talk ready: change its words');
  };

  if (!folk)
    return (
      <div className="ed-talks-none">
        <p>Nobody to talk to stands on this chapter’s map yet. Place a villager on it, or write for one now and place them later.</p>
        <WriteFor taken={listed} onPick={choose} />
      </div>
    );

  const addLine = () => {
    let id = '';
    editChapter((c) => {
      const made = addNode(c, folk);
      id = made.id;
      return made.chapter;
    });
    select(id);
  };
  const facts = known.filter((k) => !k.later).map((k) => k.fact);
  const TalkView = view === 'graph' ? TalkGraphView : TalkListView;
  return (
    <div className="ed-talks" data-column={column}>
      <nav className="ed-talks-columns ed-segmented" aria-label="Parts of the conversation editor">
        {([['folk', 'Villagers'], ['talk', 'Talk'], ['side', 'Line']] as const).map(([id, label]) => (
          <button key={id} type="button" className={column === id ? 'is-active' : ''} aria-pressed={column === id} onClick={() => setColumn(id)}>{label}</button>
        ))}
      </nav>

      <FolkColumn chapter={chapter} listed={listed} folk={folk} faults={faults} onPick={choose} editChapter={editChapter} />

      <section className="ed-talks-main" aria-label={`What ${folkLabel(chapter, folk)} says`}>
        <TalkBar
          view={view}
          silent={!nodes.length}
          onView={setView}
          onAdd={addLine}
          onStart={() => {
            setSide('start');
            setColumn('side');
          }}
          onPlay={() => playFrom(null)}
          onDelete={() => {
            editChapter((c) => deleteTalk(c, folk));
            select(null);
            onToast('Deleted the whole talk (Undo brings it back)');
          }}
        />
        <div className="ed-talks-canvas">
          {nodes.length ? (
            <TalkView chapter={chapter} folk={folk} selected={line} faulty={new Set(mine.flatMap((f) => f.at.node ?? []))} onSelect={select} />
          ) : (
            <StartFrom key={folk} chapter={chapter} folk={folk} known={facts} onStart={start} />
          )}
        </div>
        {mine.length > 0 && (
          <ul className="ed-talks-faults" aria-label="Things to look at">
            {mine.map((f, i) => (
              <li key={i}>
                <button type="button" disabled={f.at.node === undefined} onClick={() => select(f.at.node ?? null)}>
                  <EdIcon name="warn" size={12} /> {f.message}
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="ed-talks-side" aria-label="Line, preview or start">
        <div className="ed-segmented" role="group" aria-label="Side panel">
          {([['line', 'Line'], ['play', 'Preview'], ['start', 'Start from…']] as const).map(([id, label]) => (
            <button key={id} type="button" style={{ flex: 1 }} className={side === id ? 'is-active' : ''} aria-pressed={side === id} onClick={() => setSide(id)}>{label}</button>
          ))}
        </div>
        {side === 'play' && <TalkPreview key={`${folk}:${run.n}`} chapter={chapter} folk={folk} known={known} from={run.from} onLine={select} />}
        {side === 'start' && <StartFrom key={folk} chapter={chapter} folk={folk} known={facts} onStart={start} />}
        {side === 'line' &&
          (node ? (
            <NodeEditor key={`${folk}:${nodes.indexOf(node)}`} chapter={chapter} folk={folk} node={node} known={known} editChapter={editChapter} onSelect={select} onPlay={() => playFrom(node.id)} onToast={onToast} />
          ) : (
            <div className="ed-hint">{nodes.length ? 'Choose a line to write it.' : 'Start from a template, or add a line.'}</div>
          ))}
      </section>
    </div>
  );
}

/** `silent`: there is no talk yet, so nothing to play or delete. */
function TalkBar({ view, silent, onView, onAdd, onStart, onPlay, onDelete }: { view: View; silent: boolean; onView(v: View): void; onAdd(): void; onStart(): void; onPlay(): void; onDelete(): void }) {
  return (
    <div className="ed-talks-bar">
      <div className="ed-segmented" role="group" aria-label="Show the talk as">
        <button type="button" className={view === 'graph' ? 'is-active' : ''} aria-pressed={view === 'graph'} onClick={() => onView('graph')}>Graph</button>
        <button type="button" className={view === 'list' ? 'is-active' : ''} aria-pressed={view === 'list'} onClick={() => onView('list')}>List</button>
      </div>
      <button type="button" className="ed-btn ed-btn-sm" onClick={onAdd}>
        <EdIcon name="plus" size={12} /> Add line
      </button>
      <button type="button" className="ed-btn ed-btn-sm" onClick={onStart}>
        <EdIcon name="template" size={12} /> Start from…
      </button>
      <button type="button" className="ed-btn ed-btn-sm" disabled={silent} onClick={onPlay}>
        <EdIcon name="play" size={11} /> Preview
      </button>
      <span style={{ flex: 1 }} />
      {!silent && (
        <button type="button" className="ed-btn ed-btn-sm ed-btn-danger" onClick={onDelete}>
          <EdIcon name="trash" size={12} /> Delete talk
        </button>
      )}
    </div>
  );
}
