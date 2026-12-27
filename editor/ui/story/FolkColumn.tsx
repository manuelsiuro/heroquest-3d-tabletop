// The villagers of a chapter: whose talk is open, and what the chapter calls them.

import { FOLK_IDS, folkFigure, type FolkId } from '../../../src/content/world/folk';
import type { ScenarioChapter } from '../../../src/scenario/pack';
import { gameText } from '../../core/gameText';
import { BLANK, folkLabel, nodesOf, setFolkName, talkText, type diagnoseTalks } from '../../core/talks';
import { LocalePair } from './LocalePair';
import type { TalkEditorProps } from './TalkEditor';

interface FolkColumnProps extends Pick<TalkEditorProps, 'editChapter'> {
  chapter: ScenarioChapter;
  listed: readonly FolkId[];
  /** Whose talk is open. */
  folk: FolkId;
  faults: ReturnType<typeof diagnoseTalks>;
  onPick(f: FolkId): void;
}

export function FolkColumn({ chapter, listed, folk, faults, onPick, editChapter }: FolkColumnProps) {
  const isPlaced = (id: FolkId) => chapter.quest.folk?.some((f) => f.id === id) ?? false;
  return (
    <section className="ed-talks-folk" aria-label="Villagers">
      {listed.map((f) => {
        const wrong = faults.filter((x) => x.at.folk === f).length;
        const lines = nodesOf(chapter, f).length;
        return (
          <button key={f} type="button" className={`ed-folk ${f === folk ? 'is-active' : ''}`} aria-pressed={f === folk} onClick={() => onPick(f)}>
            <img src={`${import.meta.env.BASE_URL}traders/${folkFigure(f)}.webp`} alt="" width={36} height={36} />
            <span>
              <b>{folkLabel(chapter, f)}</b>
              <i>{lines ? `${lines} lines` : 'silent'}{isPlaced(f) ? '' : ', not on the map'}</i>
            </span>
            {wrong > 0 && <span className="ed-badge ed-badge-warn" title={`${wrong} thing${wrong > 1 ? 's' : ''} to look at`}>{wrong}</span>}
          </button>
        );
      })}
      <WriteFor taken={listed} onPick={onPick} />
      {isPlaced(folk) && <FolkNames key={folk} chapter={chapter} folk={folk} editChapter={editChapter} />}
    </section>
  );
}

export function WriteFor({ taken, onPick }: { taken: readonly FolkId[]; onPick(f: FolkId): void }) {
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
