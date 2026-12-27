// The story of a scenario, on the whole screen: who says what, and every text in both languages.

import { useEffect, useRef, useState } from 'react';
import type { StoryPlace } from '../../core/types';
import type { ScenarioChapter, ScenarioPack } from '../../../src/scenario/pack';
import { EdIcon } from '../icons';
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
  onClose(): void;
}

export function StoryWorkspace({ pack, chapterIndex, at, onUndo, onRedo, onClose, ...p }: StoryWorkspaceProps) {
  const [tab, setTab] = useState(at.tab);
  /** The place asked for is in the chapter that was open then. */
  const [there] = useState(chapterIndex);
  const root = useRef<HTMLDivElement>(null);
  useEffect(() => root.current?.focus(), []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const field = (e.target as HTMLElement).closest?.<HTMLElement>('input, textarea, select');
      if (e.key === 'Escape') {
        // out of the field first, then out of the workspace
        if (field) field.blur();
        else onClose();
      } else if ((e.metaKey || e.ctrlKey) && !field && (e.code === 'KeyZ' || e.code === 'KeyY')) {
        e.preventDefault();
        if (e.code === 'KeyY' || e.shiftKey) onRedo();
        else onUndo();
      }
    };
    addEventListener('keydown', onKey);
    return () => removeEventListener('keydown', onKey);
  }, [onClose, onUndo, onRedo]);

  return (
    <div ref={root} className="ed-story" role="dialog" aria-modal="true" aria-label="Story" tabIndex={-1}>
      <header className="ed-story-bar">
        <h2 className="ed-modal-title">Story</h2>
        <div className="ed-segmented" role="group" aria-label="Part of the story">
          <button type="button" className={tab === 'talks' ? 'is-active' : ''} aria-pressed={tab === 'talks'} onClick={() => setTab('talks')}>Conversations</button>
          <button type="button" className={tab === 'texts' ? 'is-active' : ''} aria-pressed={tab === 'texts'} onClick={() => setTab('texts')}>All texts</button>
        </div>
        {tab === 'talks' && (
          <select className="ed-select ed-story-chapter" aria-label="Chapter" value={chapterIndex} onChange={(e) => p.onChapter(Number(e.target.value))}>
            {pack.chapters.map((c, i) => <option key={i} value={i}>#{i + 1} {c.i18n.title.en || c.quest.id}</option>)}
          </select>
        )}
        <span style={{ flex: 1 }} />
        <button type="button" className="ed-btn ed-btn-sm ed-btn-icon" aria-label="Undo" title="Undo (Ctrl/Cmd+Z)" disabled={!p.canUndo} onClick={onUndo}><EdIcon name="undo" size={13} /></button>
        <button type="button" className="ed-btn ed-btn-sm ed-btn-icon" aria-label="Redo" title="Redo (Ctrl/Cmd+Shift+Z)" disabled={!p.canRedo} onClick={onRedo}><EdIcon name="redo" size={13} /></button>
        <button type="button" className="ed-btn ed-btn-sm" onClick={onClose}><EdIcon name="close" size={13} /> Done</button>
      </header>
      {tab === 'talks' ? (
        <TalkEditor key={chapterIndex} pack={pack} chapterIndex={chapterIndex} {...(at.tab === 'talks' && chapterIndex === there && { folk: at.folk, node: at.node })} editChapter={p.editChapter} onToast={p.onToast} />
      ) : (
        <TextTable pack={pack} find={at.tab === 'texts' ? at.find : undefined} editPack={p.editPack} onToast={p.onToast} />
      )}
    </div>
  );
}
