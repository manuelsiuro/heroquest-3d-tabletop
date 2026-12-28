// "Good" and "Redo" marks with a note, given to models on a gallery page and kept in this browser.
import { kept } from './browser';
import { h } from './dom';

export type Verdict = 'good' | 'redo';
type Mark = { verdict?: Verdict; note?: string };

/** The marks kept under `store`. `line`: how a marked id is written in the list to copy (null: not one of the page's). */
export function markBook(store: string, line: (id: string) => string | null) {
  const marks = kept<Mark>(store);
  const set = (id: string, m: Mark) => {
    marks[id] = { ...marks[id], ...m };
    if (!marks[id].verdict && !marks[id].note) delete marks[id];
    localStorage.setItem(store, JSON.stringify(marks));
  };
  const text = () => {
    const of = (v?: Verdict) => Object.keys(marks).filter((id) => line(id) && marks[id].verdict === v).map((id) => `- ${line(id)}${marks[id].note ? `: ${marks[id].note}` : ''}\n`);
    const part = (title: string, list: string[]) => (list.length ? `${title}:\n${list.join('')}` : '');
    return part('Redo', of('redo')) + part('Good', of('good')) + part('Notes only', of()) || 'No marks yet.';
  };
  return {
    of: (id: string): Verdict | undefined => marks[id]?.verdict,
    /** The two buttons and the note of a model's sheet. */
    controls(id: string): HTMLElement[] {
      const buttons = (['good', 'redo'] as const).map((v) => {
        const b = h('button', { class: 'btn', type: 'button' }, v === 'good' ? 'Good' : 'Redo');
        b.onclick = () => {
          set(id, { verdict: marks[id]?.verdict === v ? undefined : v });
          paint();
        };
        return { v, b };
      });
      const paint = () => buttons.forEach(({ v, b }) => b.classList.toggle('is-on', marks[id]?.verdict === v));
      paint();
      const note = h('textarea', { class: 'input', placeholder: 'What should change?', 'aria-label': 'Note' });
      note.value = marks[id]?.note ?? '';
      note.oninput = () => set(id, { note: note.value.trim() });
      return [h('div', { class: 'cat-marks' }, ...buttons.map(({ b }) => b)), note];
    },
    copyButton() {
      const copy = h('button', { class: 'btn', type: 'button' }, 'Copy my marks');
      copy.onclick = async () => {
        await navigator.clipboard.writeText(text());
        copy.textContent = 'Copied';
        setTimeout(() => (copy.textContent = 'Copy my marks'), 1500);
      };
      return copy;
    },
  };
}
