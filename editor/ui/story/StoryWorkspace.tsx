// The story of a scenario, on the whole screen: who says what, and every text in both languages.

import { useEffect, useRef, useState } from 'react';
import type { StoryPlace } from '../../core/types';
import type { ScenarioChapter, ScenarioPack } from '../../../src/scenario/pack';
import { EdIcon } from '../icons';
import { titleOf } from '../shortcuts';
import { useWorkspaceKeys } from '../useWorkspaceKeys';
import { WorkspaceBar, type Workspace } from '../WorkspaceBar';
import { TalkEditor } from './TalkEditor';
import { TextTable } from './TextTable';
import './story.css';

interface StoryWorkspaceProps {
  pack: ScenarioPack;
  chapterIndex: number;
  /** What to open on. */
  at: StoryPlace;
  canUndo: boolean;
  canRedo: boolean;
  editPack(change: (p: ScenarioPack) => ScenarioPack, coalesceKey?: string): boolean;
  editChapter(change: (c: ScenarioChapter) => ScenarioChapter, coalesceKey?: string): boolean;
  onUndo(): void;
  onRedo(): void;
  onChapter(index: number): void;
  onToast(msg: string): void;
  /** The part on show, for the next time. */
  onTab(tab: StoryPlace['tab']): void;
  onGo(to: Workspace): void;
}

export function StoryWorkspace({ pack, chapterIndex, at, onUndo, onRedo, onGo, ...p }: StoryWorkspaceProps) {
  const [tab, setTab] = useState(at.tab);
  const turnTo = (to: StoryPlace['tab']) => {
    setTab(to);
    p.onTab(to);
  };
  /** The place asked for is in the chapter that was open then. */
  const [there] = useState(chapterIndex);
  const root = useRef<HTMLDivElement>(null);
  useEffect(() => root.current?.focus(), []);
  useWorkspaceKeys({ onGo, onUndo, onRedo });

  return (
    <div ref={root} className="ed-story" role="dialog" aria-modal="true" aria-label="Story" tabIndex={-1}>
      <WorkspaceBar at="story" onGo={onGo}>
        <div className="ed-segmented" role="group" aria-label="Part of the story">
          <button type="button" className={tab === 'talks' ? 'is-active' : ''} aria-pressed={tab === 'talks'} onClick={() => turnTo('talks')}>Conversations</button>
          <button type="button" className={tab === 'texts' ? 'is-active' : ''} aria-pressed={tab === 'texts'} onClick={() => turnTo('texts')}>All texts</button>
        </div>
        {tab === 'talks' && (
          <select className="ed-select ed-story-chapter" aria-label="Chapter" value={chapterIndex} onChange={(e) => p.onChapter(Number(e.target.value))}>
            {pack.chapters.map((c, i) => <option key={i} value={i}>#{i + 1} {c.i18n.title.en || c.quest.id}</option>)}
          </select>
        )}
        <div className="ed-topbar-spacer" />
        <button type="button" className="ed-btn ed-btn-sm ed-btn-icon" aria-label="Undo" title={titleOf('undo')} disabled={!p.canUndo} onClick={onUndo}><EdIcon name="undo" size={13} /></button>
        <button type="button" className="ed-btn ed-btn-sm ed-btn-icon" aria-label="Redo" title={titleOf('redo')} disabled={!p.canRedo} onClick={onRedo}><EdIcon name="redo" size={13} /></button>
      </WorkspaceBar>
      {tab === 'talks' ? (
        <TalkEditor key={chapterIndex} pack={pack} chapterIndex={chapterIndex} {...(at.tab === 'talks' && chapterIndex === there && { folk: at.folk, node: at.node })} editChapter={p.editChapter} onToast={p.onToast} />
      ) : (
        <TextTable pack={pack} find={at.tab === 'texts' ? at.find : undefined} editPack={p.editPack} onToast={p.onToast} />
      )}
    </div>
  );
}
