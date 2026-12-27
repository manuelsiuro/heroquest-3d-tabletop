// One measure over the chapters, as a line: a value under the pointer or the keyboard's focus, and a table elsewhere.

import { useState } from 'react';

const W = 420;
const H = 150;
const PAD = { left: 46, right: 18, top: 18, bottom: 26 };

/** A round number of steps up to at least `max`. */
function ticksTo(max: number): number[] {
  const raw = Math.max(max, 1) / 3;
  const ten = 10 ** Math.floor(Math.log10(raw));
  const step = Math.max(1, [1, 2, 5, 10].map((k) => k * ten).find((s) => s >= raw)!);
  return Array.from({ length: Math.ceil(Math.max(max, 1) / step) + 1 }, (_, i) => i * step);
}

export function ChapterChart({ title, hint, values, names, labels, format = (n) => Math.round(n).toLocaleString('en') }: { title: string; hint: string; values: number[]; names: string[]; labels?: number[]; format?(n: number): string }) {
  const [at, setAt] = useState<number | null>(null);
  const ticks = ticksTo(Math.max(...values));
  const top = ticks[ticks.length - 1];
  const x = (i: number) => PAD.left + (values.length < 2 ? 0.5 : i / (values.length - 1)) * (W - PAD.left - PAD.right);
  const y = (v: number) => H - PAD.bottom - (v / top) * (H - PAD.top - PAD.bottom);
  const peak = values.indexOf(Math.max(...values));
  const shown = at ?? peak;
  return (
    <figure className="ed-chart">
      <figcaption>
        <b>{title}</b> <span>{hint}</span>
        <output>{names[shown]}: {format(values[shown])}</output>
      </figcaption>
      <svg viewBox={`0 0 ${W} ${H}`} role="group" aria-label={`${title} by chapter`} onPointerLeave={() => setAt(null)}>
        {ticks.map((t) => (
          <g key={t}>
            <line x1={PAD.left} x2={W - PAD.right} y1={y(t)} y2={y(t)} className="ed-chart-grid" />
            <text x={PAD.left - 8} y={y(t) + 4} textAnchor="end">{t.toLocaleString('en')}</text>
          </g>
        ))}
        {at !== null && <line x1={x(at)} x2={x(at)} y1={PAD.top} y2={H - PAD.bottom} className="ed-chart-hair" />}
        <polyline points={values.map((v, i) => `${x(i)},${y(v)}`).join(' ')} className="ed-chart-line" />
        {values.map((v, i) => (
          <g key={i} tabIndex={0} role="img" aria-label={`${names[i]}: ${format(v)}`} onFocus={() => setAt(i)} onBlur={() => setAt(null)} onPointerEnter={() => setAt(i)}>
            <rect x={x(i) - 16} y={0} width={32} height={H} fill="transparent" />
            <circle cx={x(i)} cy={y(v)} r={i === shown ? 6 : 4.5} className="ed-chart-dot" />
            <text x={x(i)} y={H - 8} textAnchor="middle">{labels?.[i] ?? i + 1}</text>
          </g>
        ))}
        <text className="ed-chart-value" x={Math.min(W - PAD.right - 14, Math.max(PAD.left + 14, x(shown)))} y={y(values[shown]) - 9} textAnchor="middle" aria-hidden="true">{format(values[shown])}</text>
      </svg>
    </figure>
  );
}
