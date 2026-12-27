// Find anything by name: commands, chapters, rooms, objects, monsters to place.

import { useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { MONSTER_CATALOG } from '../core/catalog';
import { folkLabel } from '../core/talks';
import { matches, outline } from '../core/outline';
import type { Selection } from '../core/types';
import type { ScenarioPack } from '../../src/scenario/pack';
import type { MonsterType } from '../../src/engine/types';
import { EdIcon, type EdIconName } from './icons';
import { Dialog } from './Modals';
import { COMMAND_IDS, COMMANDS, keyOf, type CommandId } from './shortcuts';

interface Entry {
  id: string;
  label: string;
  group: string;
  hint?: string;
  icon?: EdIconName;
  go(): void;
}
/** More answers than this and the search is too short to help. */
const SHOWN = 60;

export function CommandPalette({ pack, chapterIndex, run, onChapter, onGoTo, onMonster, onClose }: {
  pack: ScenarioPack;
  chapterIndex: number;
  run(id: CommandId): void;
  onChapter(i: number): void;
  onGoTo(sel: Selection, at?: [number, number]): void;
  onMonster(type: MonsterType): void;
  onClose(): void;
}) {
  const [text, setText] = useState('');
  const [at, setAt] = useState(0);
  const list = useRef<HTMLDivElement>(null);

  const entries = useMemo((): Entry[] => {
    const commands = COMMAND_IDS.filter((id) => id !== 'palette').map((id): Entry => ({ id, label: COMMANDS[id].label, group: COMMANDS[id].group, hint: keyOf(id), icon: COMMANDS[id].icon, go: () => run(id) }));
    const chapters = pack.chapters.map((c, i): Entry => ({ id: `chapter:${i}`, label: `Chapter ${i + 1}: ${c.i18n.title.en || c.quest.id}`, group: 'Chapters', icon: 'template', go: () => onChapter(i) }));
    const things = outline(pack.chapters[chapterIndex].quest, [], '', (id) => folkLabel(pack.chapters[chapterIndex], id)).flatMap((g) => g.rows.map((r): Entry => ({ id: r.key, label: r.id ? `${r.name} · ${r.id}` : r.name, group: g.label, hint: r.at?.join(','), icon: 'select', go: () => onGoTo(r.sel, r.at) })));
    const monsters = Object.values(MONSTER_CATALOG).map((m): Entry => ({ id: `place:${m.id}`, label: `Place ${m.label}`, group: 'Monsters', icon: 'monster', go: () => onMonster(m.id) }));
    return [...commands, ...chapters, ...things, ...monsters];
  }, [pack, chapterIndex, run, onChapter, onGoTo, onMonster]);

  const found = useMemo(() => {
    const words = text.trim();
    if (!words) return entries;
    const starts = (e: Entry) => (e.label.toLowerCase().startsWith(words.toLowerCase()) ? 0 : 1);
    return entries.filter((e) => matches(`${e.label} ${e.group}`, words)).sort((a, b) => starts(a) - starts(b));
  }, [entries, text]);
  const shown = found.slice(0, SHOWN);

  const choose = (e: Entry | undefined) => {
    if (!e) return;
    onClose();
    e.go();
  };
  const step = (to: number) => {
    const next = Math.max(0, Math.min(shown.length - 1, to));
    setAt(next);
    list.current?.children[next]?.scrollIntoView({ block: 'nearest' });
  };
  const onKey = (e: KeyboardEvent) => {
    if (e.key === 'ArrowDown') step(at + 1);
    else if (e.key === 'ArrowUp') step(at - 1);
    else if (e.key === 'Enter') choose(shown[at]);
    else return;
    e.preventDefault();
  };

  return (
    <Dialog title="Find Anything" onClose={onClose}>
      <input
        type="search"
        className="ed-input"
        autoFocus
        role="combobox"
        aria-expanded="true"
        aria-controls="ed-palette-list"
        aria-activedescendant={shown[at] && `ed-palette-${at}`}
        aria-label="Search commands, chapters, rooms, objects and monsters"
        placeholder="A command, a chapter, a room, an object, a monster…"
        value={text}
        onChange={(e) => {
          setText(e.target.value);
          setAt(0);
          list.current?.scrollTo(0, 0);
        }}
        onKeyDown={onKey}
      />
      <div ref={list} id="ed-palette-list" className="ed-palette-list" role="listbox">
        {shown.map((e, i) => (
          <button key={e.id} id={`ed-palette-${i}`} type="button" role="option" aria-selected={i === at} tabIndex={-1} onPointerMove={() => i !== at && setAt(i)} onClick={() => choose(e)}>
            {e.icon ? <EdIcon name={e.icon} size={14} /> : <span />}
            <span className="ed-ellipsis">{e.label}</span>
            <small>{e.group}</small>
            {e.hint && <kbd>{e.hint}</kbd>}
          </button>
        ))}
      </div>
      <div className="ed-hint" role="status">{found.length > SHOWN ? `${found.length} answers: type more to narrow them down.` : found.length ? `${found.length} answer${found.length > 1 ? 's' : ''}` : 'Nothing answers to that.'}</div>
    </Dialog>
  );
}
