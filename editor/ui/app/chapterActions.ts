// The chapters of the open scenario: added, copied, deleted, put in order, loaded from a template.

import type { ScenarioChapter, ScenarioPack } from '../../../src/scenario/pack';
import * as chaptersOf from '../../core/chapters';
import { chapterTitle } from '../../core/conditions';
import type { ChapterActions } from '../inspector/ScenarioTab';
import type { usePackHistory } from '../usePackHistory';

interface ChapterDeps {
  pack: ScenarioPack;
  chapterIndex: number;
  history: ReturnType<typeof usePackHistory>;
  show(chapter: number): void;
  keepVersion(name: string): void;
  onToast(msg: string): void;
}

export function chapterActions({ pack, chapterIndex, history, show, keepVersion, onToast }: ChapterDeps) {
  const { editPack, current } = history;
  const actions: ChapterActions = {
    onSelect: show,
    onAdd: () => {
      editPack(chaptersOf.addChapter);
      show(pack.chapters.length);
      onToast(`Added chapter ${pack.chapters.length + 1}`);
    },
    onDuplicate: (i) => {
      editPack((p) => chaptersOf.duplicateChapter(p, i));
      show(i + 1);
    },
    onDelete: (i) => {
      if (pack.chapters.length <= 1) return;
      keepVersion('Before deleting a chapter');
      if (!editPack((p) => chaptersOf.deleteChapter(p, i))) return;
      if (i <= chapterIndex) show(Math.max(0, chapterIndex - 1));
      onToast(`Deleted "${chapterTitle(pack.chapters[i])}": Undo brings it back`);
    },
    onMoveTo: (from, to) => {
      if (!editPack((p) => chaptersOf.moveChapter(p, from, to))) return;
      // the chapter on screen stays there, wherever it went
      const order = pack.chapters.map((_, i) => i).filter((i) => i !== from);
      order.splice(to, 0, from);
      show(order.indexOf(chapterIndex));
    },
  };
  const loadTemplate = (c: ScenarioChapter, mode: 'replace' | 'add') => {
    const adds = mode === 'add';
    const at = adds ? pack.chapters.length : chapterIndex;
    if (!adds) keepVersion('Before loading a template');
    editPack((p) => chaptersOf.loadChapter(p, c, adds ? undefined : at));
    show(at);
    onToast(`${adds ? 'Added' : 'Loaded'} "${current().chapters[at].quest.id}"`);
  };
  return { actions, loadTemplate };
}
