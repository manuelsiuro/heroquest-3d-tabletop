// A small drawing of a chapter's map: its rooms by theme, the start, the exit and the foes.

import { memo } from 'react';
import type { QuestDef, Theme } from '../../../src/engine/types';
import { THEME_CATALOG } from '../../core/catalog';
import { isFloorChar, isRoomChar, mapSize } from '../../core/grid';

const CORRIDOR = '#4a4138';

interface Drawing {
  w: number;
  h: number;
  /** One path for each colour. */
  floors: Array<[string, string]>;
}

const cache = new WeakMap<QuestDef, Drawing>();

function drawingOf(q: QuestDef): Drawing {
  const known = cache.get(q);
  if (known) return known;
  const paths = new Map<string, string>();
  q.map.forEach((row, y) => {
    for (let x = 0; x < row.length; ) {
      const ch = row[x];
      let end = x + 1;
      while (end < row.length && row[end] === ch) end++;
      if (isFloorChar(ch)) {
        const theme: Theme = q.themes[ch] ?? 'hall';
        const color = isRoomChar(ch) ? THEME_CATALOG[theme].stroke : CORRIDOR;
        paths.set(color, `${paths.get(color) ?? ''}M${x} ${y}h${end - x}v1h${x - end}z`);
      }
      x = end;
    }
  });
  const d = { ...mapSize(q), floors: [...paths] };
  cache.set(q, d);
  return d;
}

export const MiniMap = memo(function MiniMap({ quest: q }: { quest: QuestDef }) {
  const { w, h, floors } = drawingOf(q);
  const dot = Math.max(0.45, Math.max(w, h) / 60);
  return (
    <svg className="ed-minimap" viewBox={`-1 -1 ${w + 2} ${h + 2}`} preserveAspectRatio="xMidYMid meet" aria-hidden="true">
      {floors.map(([color, d]) => (
        <path key={color} d={d} fill={color} opacity={0.6} />
      ))}
      {q.monsters.map((m, i) => (
        <circle key={i} cx={m.x + 0.5} cy={m.y + 0.5} r={m.boss ? dot * 1.6 : dot} fill="#ff8a78" stroke="#120e0a" strokeWidth={dot / 3} />
      ))}
      {q.exit && <rect x={q.exit[0]} y={q.exit[1]} width={1} height={1} fill="#72c483" />}
      {q.start.map(([x, y], i) => (
        <circle key={i} cx={x + 0.5} cy={y + 0.5} r={dot} fill="#f0e8db" />
      ))}
    </svg>
  );
});
