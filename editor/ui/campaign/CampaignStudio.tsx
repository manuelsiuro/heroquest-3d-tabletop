// The campaign as a whole, over the map editor: its chapters, its curves, its simulation and the check before it is published.

import { useEffect, useMemo, useRef } from 'react';
import type { EditorIssue } from '../../core/types';
import type { ScenarioChapter, ScenarioPack } from '../../../src/scenario/pack';
import { diagnoseChapter } from '../../core/validate';
import { EdIcon, type EdIconName } from '../icons';
import type { ChapterActions } from '../inspector/ScenarioTab';
import { titleOf } from '../shortcuts';
import { useWorkspaceKeys } from '../useWorkspaceKeys';
import { WorkspaceBar, type Workspace } from '../WorkspaceBar';
import { BoardTab } from './BoardTab';
import './campaign.css';
import { CurvesTab } from './CurvesTab';
import { PublishTab } from './PublishTab';
import { SimTab } from './SimTab';
import type { CampaignSim } from './useCampaignSim';

export type StudioTab = 'board' | 'curves' | 'simulation' | 'publish';
const TABS: Array<[StudioTab, string, EdIconName]> = [
  ['board', 'Board', 'campaign'],
  ['curves', 'Curves', 'layers'],
  ['simulation', 'Simulation', 'bot'],
  ['publish', 'Publish check', 'check'],
];

export interface StudioProps {
  pack: ScenarioPack;
  current: number;
  tab: StudioTab;
  sim: CampaignSim;
  said: string[];
  chapters: ChapterActions;
  history: { canUndo: boolean; canRedo: boolean; undo(): void; redo(): void };
  editPack(change: (p: ScenarioPack) => ScenarioPack, coalesceKey?: string): boolean;
  editChapter(i: number, change: (c: ScenarioChapter) => ScenarioChapter): boolean;
  onTab(t: StudioTab): void;
  onSaid(said: string[]): void;
  /** Back to the map, on this chapter (and at the place of an issue). */
  onOpen(i: number, issue?: EditorIssue): void;
  onHeat(i: number): void;
  onPlay(i: number): void;
  /** Where the pack's own texts are written. */
  onPackTexts(): void;
  onToast(m: string): void;
  onGo(to: Workspace): void;
}

export function CampaignStudio(props: StudioProps) {
  const { pack, tab, history, onGo, onTab } = props;
  const headRef = useRef<HTMLHeadingElement>(null);
  const broken = useMemo(() => (tab === 'simulation' ? pack.chapters.flatMap((c, i) => (diagnoseChapter(c, pack).some((x) => x.severity === 'error') ? [i] : [])) : []), [pack, tab]);

  useEffect(() => headRef.current?.focus(), []);
  useWorkspaceKeys({ onGo, onUndo: history.undo, onRedo: history.redo });

  return (
    <div className="ed-studio" role="dialog" aria-modal="true" aria-label="Campaign">
      <WorkspaceBar at="campaign" onGo={onGo}>
        <h2 ref={headRef} tabIndex={-1} className="ed-modal-title ed-bar-title">{pack.title.en || pack.id}</h2>
        <button type="button" className="ed-btn ed-btn-sm ed-btn-icon" disabled={!history.canUndo} aria-label="Undo" title={titleOf('undo')} onClick={history.undo}>
          <EdIcon name="undo" size={13} />
        </button>
        <button type="button" className="ed-btn ed-btn-sm ed-btn-icon" disabled={!history.canRedo} aria-label="Redo" title={titleOf('redo')} onClick={history.redo}>
          <EdIcon name="redo" size={13} />
        </button>
      </WorkspaceBar>
      <div className="ed-studio-tabs" role="tablist" aria-label="Campaign">
        {TABS.map(([id, label, icon]) => (
          <button key={id} type="button" role="tab" id={`studio-${id}`} aria-selected={tab === id} aria-controls="studio-panel" className={`ed-tab ${tab === id ? 'is-active' : ''}`} onClick={() => onTab(id)}>
            <EdIcon name={icon} size={13} /> {label}
          </button>
        ))}
      </div>
      <div className="ed-studio-body" role="tabpanel" id="studio-panel" aria-labelledby={`studio-${tab}`} key={tab}>
        {tab === 'board' && <BoardTab pack={pack} current={props.current} chapters={props.chapters} editPack={props.editPack} onOpen={props.onOpen} onPlay={props.onPlay} />}
        {tab === 'curves' && <CurvesTab pack={pack} onOpen={props.onOpen} />}
        {tab === 'simulation' && (
          <SimTab pack={pack} sim={props.sim} broken={broken} said={props.said} onSaid={props.onSaid} onEditChapter={(i, change) => props.editChapter(i, change)} onOpen={props.onOpen} onHeat={props.onHeat} />
        )}
        {tab === 'publish' && <PublishTab pack={pack} report={props.sim.reports[0]} onOpen={props.onOpen} onSimulate={() => onTab('simulation')} onSettings={() => onTab('board')} onPackTexts={props.onPackTexts} onToast={props.onToast} />}
      </div>
    </div>
  );
}
