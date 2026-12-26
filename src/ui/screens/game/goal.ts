// Where the company would look next: the goal once it can be reached for, else the nearest way on.
// Only what the player has seen counts: explored ground, and doors found on it.
import { EDGE_OPEN } from '../../../engine/board';
import { costed } from '../../../engine/path';
import { activeHero, boardOfState, doorBlock, foesInSight, moveCost, onBoard, questOf, standable } from '../../../engine/queries';
import { DX, DY, type GameState } from '../../../engine/types';

export interface NextSpot {
  x: number;
  y: number;
  /** The quest's own goal, or a door or passage not taken yet. */
  kind: 'goal' | 'way';
}

/** Null in a fight, in a peaceful place, and where nothing known is left to do. */
export function nextSpot(s: GameState): NextSpot | null {
  const q = questOf(s);
  const h = activeHero(s);
  if (s.phase !== 'heroes' || q.peaceful || !h || !onBoard(h)) return null;
  const b = boardOfState(s);
  const seen = (x: number, y: number) => x >= 0 && y >= 0 && x < b.w && y < b.h && s.explored[y * b.w + x] === 1;
  const goal = (x: number, y: number): NextSpot | null => (seen(x, y) ? { x, y, kind: 'goal' } : null);
  const exit = q.exit ? goal(q.exit[0], q.exit[1]) : null;
  // the way out matters most while the vault comes down, foes or not
  if (s.collapse) return exit;
  if (foesInSight(s)) return null;

  const reach = costed(b, s.doors, h.x, h.y, (i) => s.explored[i] === 1 && standable(s, b, i), (i) => moveCost(s, i)).dist;
  const near = <T extends { x: number; y: number }>(list: T[]): T | null => {
    let best: T | null = null;
    let at = Infinity;
    for (const p of list) {
      const d = reach[p.y * b.w + p.x];
      if (d >= 0 && d < at) [best, at] = [p, d];
    }
    return best;
  };

  const o = q.objective;
  let first: NextSpot | null = null;
  if (o.kind === 'escape') first = exit;
  else if (o.kind === 'retrieve') {
    const lies = s.dropped.find((d) => d.relic === o.relic);
    first = s.heroes.some((x) => onBoard(x) && x.relic === o.relic) ? exit : lies ? goal(lies.x, lies.y) : null;
  } else if (o.kind === 'rescue' && s.companion) first = s.companion.freed ? exit : goal(s.companion.x, s.companion.y);
  if (first) return first;

  // doors nobody has opened, from the side the company knows
  const doors = s.doors.flatMap((d) => {
    if (d.open || d.portcullis || (d.secret && !d.found) || doorBlock(d, h)) return [];
    const [fx, fy] = [d.x + DX[d.d], d.y + DY[d.d]];
    if (seen(d.x, d.y) === seen(fx, fy)) return [];
    return [seen(d.x, d.y) ? { x: d.x, y: d.y } : { x: fx, y: fy }];
  });
  const door = near(doors);
  if (door) return { ...door, kind: 'way' };
  // else known ground that goes on into the dark, with no wall or door between
  const edges: Array<{ x: number; y: number }> = [];
  for (let i = 0; i < reach.length; i++) {
    if (reach[i] < 0) continue;
    const x = i % b.w;
    const y = (i - x) / b.w;
    for (let d = 0; d < 4; d++) {
      const [fx, fy] = [x + DX[d], y + DY[d]];
      if (b.edge[i * 4 + d] !== EDGE_OPEN || fx < 0 || fy < 0 || fx >= b.w || fy >= b.h || seen(fx, fy)) continue;
      const j = fy * b.w + fx;
      if (b.region[j] >= 0 && !b.solid[j]) {
        edges.push({ x, y });
        break;
      }
    }
  }
  const edge = near(edges);
  return edge && { ...edge, kind: 'way' };
}

export interface Box {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

/** Where a pointer to `p` stands on the border of `box`, and its angle (0: to the right); null when `p` is inside. */
export function edgePoint(p: { x: number; y: number }, box: Box): { x: number; y: number; angle: number } | null {
  if (p.x >= box.left && p.x <= box.right && p.y >= box.top && p.y <= box.bottom) return null;
  const cx = (box.left + box.right) / 2;
  const cy = (box.top + box.bottom) / 2;
  const [dx, dy] = [p.x - cx, p.y - cy];
  const k = Math.min(dx ? (box.right - cx) / Math.abs(dx) : Infinity, dy ? (box.bottom - cy) / Math.abs(dy) : Infinity);
  return { x: cx + dx * k, y: cy + dy * k, angle: Math.atan2(dy, dx) };
}
