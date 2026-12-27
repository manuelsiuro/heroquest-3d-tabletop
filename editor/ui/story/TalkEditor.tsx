// The conversations of a chapter: its villagers, the talk of one of them, and the line in hand.

import { useMemo, useState } from 'react';
import { FOLK_IDS, folkFigure, type FolkId } from '../../../src/content/world/folk';
import { factChoices } from '../../core/conditions';
import { gameText } from '../../core/gameText';
import { addNode, applyDraft, BLANK, deleteTalk, diagnoseTalks, folkLabel, nodesOf, setFolkName, type TalkDraft, talkText, valeDraft, withoutUnmet } from '../../core/talks';
import { TALK_TEMPLATES } from '../../core/talkTemplates';
import type { ScenarioChapter, ScenarioPack } from '../../../src/scenario/pack';
import { EdIcon } from '../icons';
import { CheckField } from '../inspector/fields';
import { LocalePair } from './LocalePair';
import { NodeEditor } from './NodeEditor';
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
  const [view, setView] = useState<'graph' | 'list'>('graph');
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

  const View = view === 'graph' ? TalkGraphView : TalkListView;
  return (
    <div className="ed-talks" data-column={column}>
      <nav className="ed-talks-columns ed-segmented" aria-label="Parts of the conversation editor">
        {([['folk', 'Villagers'], ['talk', 'Talk'], ['side', 'Line']] as const).map(([id, label]) => (
          <button key={id} type="button" className={column === id ? 'is-active' : ''} aria-pressed={column === id} onClick={() => setColumn(id)}>{label}</button>
        ))}
      </nav>

      <section className="ed-talks-folk" aria-label="Villagers">
        {listed.map((f) => {
          const wrong = faults.filter((x) => x.at.folk === f).length;
          return (
            <button key={f} type="button" className={`ed-folk ${f === folk ? 'is-active' : ''}`} aria-pressed={f === folk} onClick={() => choose(f)}>
              <img src={`${import.meta.env.BASE_URL}traders/${folkFigure(f)}.webp`} alt="" width={36} height={36} />
              <span>
                <b>{folkLabel(chapter, f)}</b>
                <i>{nodesOf(chapter, f).length ? `${nodesOf(chapter, f).length} lines` : 'silent'}{placed.includes(f) ? '' : ', not on the map'}</i>
              </span>
              {wrong > 0 && <span className="ed-badge ed-badge-warn" title={`${wrong} thing${wrong > 1 ? 's' : ''} to look at`}>{wrong}</span>}
            </button>
          );
        })}
        <WriteFor taken={listed} onPick={choose} />
        {placed.includes(folk) && <FolkNames key={folk} chapter={chapter} folk={folk} editChapter={editChapter} />}
      </section>

      <section className="ed-talks-main" aria-label={`What ${folkLabel(chapter, folk)} says`}>
        <div className="ed-talks-bar">
          <div className="ed-segmented" role="group" aria-label="Show the talk as">
            <button type="button" className={view === 'graph' ? 'is-active' : ''} aria-pressed={view === 'graph'} onClick={() => setView('graph')}>Graph</button>
            <button type="button" className={view === 'list' ? 'is-active' : ''} aria-pressed={view === 'list'} onClick={() => setView('list')}>List</button>
          </div>
          <button
            type="button"
            className="ed-btn ed-btn-sm"
            onClick={() => {
              let id = '';
              editChapter((c) => {
                const made = addNode(c, folk);
                id = made.id;
                return made.chapter;
              });
              select(id);
            }}
          >
            <EdIcon name="plus" size={12} /> Add line
          </button>
          <button type="button" className="ed-btn ed-btn-sm" onClick={() => { setSide('start'); setColumn('side'); }}>
            <EdIcon name="template" size={12} /> Start from…
          </button>
          <button type="button" className="ed-btn ed-btn-sm" disabled={!nodes.length} onClick={() => playFrom(null)}>
            <EdIcon name="play" size={11} /> Preview
          </button>
          <span style={{ flex: 1 }} />
          {nodes.length > 0 && (
            <button
              type="button"
              className="ed-btn ed-btn-sm ed-btn-danger"
              onClick={() => {
                editChapter((c) => deleteTalk(c, folk));
                select(null);
                onToast('Deleted the whole talk (Undo brings it back)');
              }}
            >
              <EdIcon name="trash" size={12} /> Delete talk
            </button>
          )}
        </div>
        <div className="ed-talks-canvas">
          {nodes.length ? (
            <View chapter={chapter} folk={folk} selected={line} faulty={new Set(mine.flatMap((f) => f.at.node ?? []))} onSelect={select} />
          ) : (
            <StartFrom chapter={chapter} folk={folk} known={known.filter((k) => !k.later).map((k) => k.fact)} onStart={start} />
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
        {side === 'start' && <StartFrom chapter={chapter} folk={folk} known={known.filter((k) => !k.later).map((k) => k.fact)} onStart={start} />}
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

function WriteFor({ taken, onPick }: { taken: readonly FolkId[]; onPick(f: FolkId): void }) {
  const left = FOLK_IDS.filter((f) => !taken.includes(f));
  if (!left.length) return null;
  return (
    <select className="ed-select" aria-label="Write for someone not on the map" value="" onChange={(e) => e.target.value && onPick(e.target.value as FolkId)}>
      <option value="">Write for someone else…</option>
      {left.map((f) => <option key={f} value={f}>{gameText(`folk.${f}.name`)!.en}</option>)}
    </select>
  );
}

/** Who they are here: a scenario borrows a figure of the vale, and may give it another name. */
function FolkNames({ chapter, folk, editChapter }: Pick<TalkEditorProps, 'editChapter'> & { chapter: ScenarioChapter; folk: FolkId }) {
  const name = chapter.quest.folk?.find((f) => f.id === folk)?.name;
  return (
    <div className="ed-card">
      <div className="ed-card-title">Who they are here</div>
      <LocalePair label="Name" value={name ? talkText(chapter, name) : BLANK} hints={gameText(`folk.${folk}.name`)} onChange={(v) => editChapter((c) => setFolkName(c, folk, 'name', v), `folk:${folk}:name`)} />
      <LocalePair label="What they are" value={name ? talkText(chapter, `${name}.title`) : BLANK} hints={gameText(`folk.${folk}.title`)} onChange={(v) => editChapter((c) => setFolkName(c, folk, 'title', v), `folk:${folk}:title`)} />
    </div>
  );
}

function StartFrom({ chapter, folk, known, onStart }: { chapter: ScenarioChapter; folk: FolkId; known: string[]; onStart(draft: TalkDraft, mode: 'replace' | 'add'): void }) {
  const [source, setSource] = useState<FolkId>(folk);
  const [trim, setTrim] = useState(true);
  const written = nodesOf(chapter, folk).length > 0;
  const buttons = (make: () => TalkDraft, what: string) => (
    <div style={{ display: 'flex', gap: 4, flex: 'none' }}>
      {written && <button type="button" className="ed-btn ed-btn-sm" aria-label={`Add: ${what}`} onClick={() => onStart(make(), 'add')}>Add</button>}
      <button type="button" className="ed-btn ed-btn-sm" aria-label={`${written ? 'Replace the talk with' : 'Use'}: ${what}`} onClick={() => onStart(make(), 'replace')}>{written ? 'Replace' : 'Use'}</button>
    </div>
  );
  return (
    <div className="ed-card">
      <div className="ed-card-title">Start from a template</div>
      {TALK_TEMPLATES.map((x) => (
        <div key={x.id} className="ed-talk-template">
          <span>
            <b>{x.label}</b>
            <i>{x.hint}</i>
          </span>
          {buttons(() => x.make(folk), x.label)}
        </div>
      ))}
      <div className="ed-card-title">Or from the vale</div>
      <div className="ed-hint">What someone of Alderwick or Lastlight says in the game, in both languages, for you to adapt.</div>
      <div className="ed-talk-template">
        <select className="ed-select" aria-label="Whose talk" value={source} onChange={(e) => setSource(e.target.value as FolkId)}>
          {FOLK_IDS.map((f) => <option key={f} value={f}>{gameText(`folk.${f}.name`)!.en}</option>)}
        </select>
        {buttons(() => (trim ? withoutUnmet(valeDraft(source), known) : valeDraft(source)), `the talk of ${gameText(`folk.${source}.name`)!.en}`)}
      </div>
      <CheckField label="Leave out what hangs on the vale’s own story" checked={trim} onChange={setTrim} />
    </div>
  );
}
