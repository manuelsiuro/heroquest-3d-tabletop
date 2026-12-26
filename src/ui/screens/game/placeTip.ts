// Where a tip stands: beside what it tells of, never over it, and clear of the panels.
import type { Box } from './goal';

const overlap = (a: Box, b: Box) =>
  Math.max(0, Math.min(a.right, b.right) - Math.max(a.left, b.left)) * Math.max(0, Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top));

/** The top left corner for a tip of `size` about `about`, in a view of `view`; `keepOff` are the panels. */
export function placeTip(about: Box, size: { w: number; h: number }, view: { w: number; h: number }, keepOff: Box[], gap = 8): { left: number; top: number } {
  const x = (n: number) => Math.max(gap, Math.min(n, view.w - size.w - gap));
  const y = (n: number) => Math.max(gap, Math.min(n, view.h - size.h - gap));
  const midX = x((about.left + about.right - size.w) / 2);
  const midY = y((about.top + about.bottom - size.h) / 2);
  const spots = [
    { left: x(about.right + gap), top: midY },
    { left: x(about.left - gap - size.w), top: midY },
    { left: midX, top: y(about.bottom + gap) },
    { left: midX, top: y(about.top - gap - size.h) },
  ];
  // against each panel too: just under it, or just over it
  for (const k of keepOff) for (const { left } of spots.slice(0, 3)) spots.push({ left, top: y(k.bottom + gap) }, { left, top: y(k.top - gap - size.h) });
  const cost = (p: { left: number; top: number }) => {
    const box = { ...p, right: p.left + size.w, bottom: p.top + size.h };
    // what it tells of matters most
    return overlap(box, about) * 4 + keepOff.reduce((n, k) => n + overlap(box, k), 0);
  };
  return spots.reduce((best, p) => (cost(p) < cost(best) ? p : best));
}
