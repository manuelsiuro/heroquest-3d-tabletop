// Right tabbed Inspector dock: Inspect | Outline | Quest | Events | Cast | Scenario.

import type { ReactNode } from 'react';
import { FOLK_IDS } from '../../src/content/world/folk';
import { FOLK_CATALOG } from '../core/catalog';
import { INSPECTOR_TABS, type InspectorTab } from '../core/lastPlace';
import { moveCompanion, moveExit, moveStart, setCompanionFigure } from '../core/ops';
import type { Selection } from '../core/types';
import { isOpenAir } from '../runtime/previewCatalog';
import { ChestCard } from './inspector/ChestCard';
import { DoorCard } from './inspector/DoorCard';
import { EventsTab } from './inspector/EventsTab';
import { type EditQuest, type InspectorTools, OptionalSelectField } from './inspector/fields';
import { NoneCard, RoomCard, TileCard } from './inspector/mapCards';
import { AreaCard, ManyCard, RoomTools, type RunCommand } from './inspector/ManyCard';
import { MonsterCard } from './inspector/MonsterCard';
import { DecorCard, FurnitureCard, KeyCard, MarkerCard, PieceCard, PropCard, TraderCard, TrapCard, TriggerCard } from './inspector/objectCards';
import { FolkCard, SceneryCard } from './inspector/placeCards';
import { QuestTab } from './inspector/QuestTab';
import { ScenarioTab, type ScenarioTabProps } from './inspector/ScenarioTab';
import { SidequestCard } from './inspector/SidequestCard';
import { titleOf, type CommandId } from './shortcuts';

const COMPANION_FIGURES = [['captive', 'A captive'], ['lad', 'A lad'], ...FOLK_IDS.map((id) => [id, FOLK_CATALOG[id].label] as const)] as const;

const TAB_KEYS: Record<InspectorTab, CommandId> = { inspect: 'inspector', outline: 'outline', quest: 'questTab', events: 'eventsTab', cast: 'castTab', scenario: 'scenarioTab' };

interface InspectorProps extends ScenarioTabProps {
  selection: Selection;
  tab: InspectorTab;
  castPanel: ReactNode;
  outliner: ReactNode;
  run: RunCommand;
  onJoinRooms(from: string, into: string): void;
  edit: EditQuest;
  tools: InspectorTools;
  onTab(t: InspectorTab): void;
}

const CARDS = {
  door: DoorCard,
  monster: MonsterCard,
  chest: ChestCard,
  trader: TraderCard,
  scenery: SceneryCard,
  furniture: FurnitureCard,
  decor: DecorCard,
  trap: TrapCard,
  prop: PropCard,
  piece: PieceCard,
  key: KeyCard,
  sidequest: SidequestCard,
  trigger: TriggerCard,
};

function InspectTab({ pack, chapterIndex, selection, edit, editChapter, onStory, tools, run, onJoinRooms }: InspectorProps) {
  const q = pack.chapters[chapterIndex].quest;
  switch (selection.kind) {
    case 'none':
      return <NoneCard q={q} tools={tools} />;
    case 'tile':
      return <TileCard q={q} x={selection.x} y={selection.y} tools={tools} />;
    case 'room':
      return (
        <>
          <RoomCard key={selection.letter} q={q} letter={selection.letter} edit={edit} tools={tools} />
          <RoomTools q={q} letter={selection.letter} run={run} onJoin={(into) => onJoinRooms(selection.letter, into)} />
        </>
      );
    case 'many':
      return <ManyCard q={q} selection={selection} run={run} onSelect={tools.onSelect} />;
    case 'area':
      return <AreaCard q={q} selection={selection} run={run} onSelect={tools.onSelect} />;
    case 'start':
      return <MarkerCard key={selection.index} title={`Hero Start #${selection.index + 1}`} q={q} at={q.start[selection.index]} onMove={(x, y) => edit((q) => moveStart(q, selection.index, x, y))} />;
    case 'folk':
      return <FolkCard key={selection.index} q={q} index={selection.index} edit={edit} tools={tools} pack={pack} chapterIndex={chapterIndex} editChapter={editChapter} onStory={onStory} />;
    case 'exit':
      return <MarkerCard title={isOpenAir(q.biome) ? 'Way Out' : 'Exit Stair'} q={q} at={q.exit} onMove={(x, y) => edit((q) => moveExit(q, x, y))} onDelete={tools.onDelete} />;
    case 'companion':
      return (
        <MarkerCard title="Companion / Prisoner" q={q} at={q.companion && [q.companion.x, q.companion.y]} onMove={(x, y) => edit((q) => moveCompanion(q, x, y))} onDelete={tools.onDelete}>
          <OptionalSelectField label="Who it is to look at" none="(the usual one)" value={q.companion?.figure} options={COMPANION_FIGURES} onChange={(figure) => edit((q) => setCompanionFigure(q, figure))} />
        </MarkerCard>
      );
    default: {
      const Card = CARDS[selection.kind];
      // The key: a field half typed in never passes to the next object
      return <Card key={selection.index} q={q} index={selection.index} edit={edit} tools={tools} />;
    }
  }
}

export function InspectorPanel(props: InspectorProps) {
  const { pack, chapterIndex, tab, edit, tools } = props;
  const q = pack.chapters[chapterIndex].quest;
  return (
    <aside className="ed-right" aria-label="Inspector">
      <div className="ed-tabs" role="tablist">
        {INSPECTOR_TABS.map((t) => (
          <button key={t} type="button" role="tab" aria-selected={tab === t} className={`ed-tab ${tab === t ? 'is-active' : ''}`} title={titleOf(TAB_KEYS[t])} onClick={() => props.onTab(t)}>
            {t}
            {/* something is selected, and its card is behind this tab */}
            {t === 'inspect' && tab !== t && props.selection.kind !== 'none' && <i aria-hidden="true" />}
          </button>
        ))}
      </div>
      <div className="ed-inspector-scroll" key={chapterIndex}>
        {tab === 'inspect' && <InspectTab {...props} />}
        {tab === 'outline' && props.outliner}
        {tab === 'quest' && <QuestTab pack={pack} chapterIndex={chapterIndex} editPack={props.editPack} edit={edit} />}
        {tab === 'events' && <EventsTab q={q} edit={edit} tools={tools} />}
        {tab === 'cast' && props.castPanel}
        {tab === 'scenario' && <ScenarioTab {...props} />}
      </div>
    </aside>
  );
}
