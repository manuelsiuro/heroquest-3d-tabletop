// The doors on their walls, and the lines from what opens them: a lever, a rune stone, a key.

import type { DoorDef } from '../../../src/engine/types';
import { KEY_CATALOG } from '../../core/catalog';
import { circle, INK, isSelected, letters, MONO, PALE, SELECTED } from './marks';
import type { BlueprintScene } from './scene';
import { edgeMiddle, type MapView } from './view';

const RUNE = '#5dd8d8';

function doorColor(d: DoorDef): string {
  if (d.portcullis) return '#8ea2b8';
  if (d.lock) return KEY_CATALOG[d.lock].color;
  if (d.rune) return RUNE;
  if (d.illusory) return '#b48cff';
  if (d.stuck) return '#d16d47';
  return d.secret ? '#d9b56c' : '#c48f56';
}

export function drawDoors(ctx: CanvasRenderingContext2D, { quest, selection, layers, pickMode }: BlueprintScene, { z, shows }: MapView) {
  const picking = pickMode === 'door';
  const len = z * 0.68;
  const thick = Math.max(5, z * 0.18);
  quest.doors.forEach((d, i) => {
    if (!shows('door', d.x, d.y)) return;
    const [mx, my] = edgeMiddle(d.x, d.y, d.d);
    const lies = d.d === 'N' || d.d === 'S';
    const selected = isSelected(selection, 'door', i);
    const color = doorColor(d);

    ctx.save();
    ctx.translate(mx * z, my * z);
    if (!lies) ctx.rotate(Math.PI / 2);
    if (d.secret || d.illusory) ctx.setLineDash([4, 3]);
    ctx.fillStyle = picking ? '#ffd97a' : color;
    ctx.strokeStyle = selected || picking ? SELECTED : INK;
    ctx.lineWidth = selected ? 2.6 : picking ? 2.2 : 1.2;
    ctx.fillRect(-len / 2, -thick / 2, len, thick);
    ctx.strokeRect(-len / 2, -thick / 2, len, thick);
    ctx.setLineDash([]);
    if (d.portcullis) drawBars(ctx, len, thick);
    ctx.restore();

    // its number stands beside it, so that the colour of its lock is seen
    if (z >= 26 && (selected || layers.links || picking)) {
      const bx = mx * z + (lies ? 0 : z * 0.24);
      const by = my * z - (lies ? z * 0.24 : 0);
      ctx.fillStyle = INK;
      ctx.strokeStyle = selected ? SELECTED : color;
      ctx.lineWidth = 1.2;
      circle(ctx, bx, by, Math.max(6, z * 0.14));
      ctx.fill();
      ctx.stroke();
      letters(ctx, `d${i + 1}`, bx, by + 0.5, PALE, `700 ${Math.max(7, z * 0.17)}px ${MONO}`);
    }
  });
}

function drawBars(ctx: CanvasRenderingContext2D, len: number, thick: number) {
  ctx.strokeStyle = '#14191f';
  ctx.lineWidth = 1.4;
  for (let k = -2; k <= 2; k++) {
    ctx.beginPath();
    ctx.moveTo(k * (len / 6), -thick / 2);
    ctx.lineTo(k * (len / 6), thick / 2);
    ctx.stroke();
  }
}

/** The door's name, the piece or the key colour the selection is about: its lines stand out from the others. */
function focusOf({ quest, selection: sel }: BlueprintScene) {
  const key =
    sel.kind === 'key'
      ? quest.keys?.[sel.index]?.key
      : sel.kind === 'chest'
        ? quest.chests[sel.index]?.key
        : sel.kind === 'monster'
          ? quest.monsters[sel.index]?.key
          : sel.kind === 'door'
            ? quest.doors[sel.index]?.lock
            : undefined;
  return { door: sel.kind === 'door' ? `d${sel.index + 1}` : null, piece: sel.kind === 'piece' ? sel.index : -1, key };
}

export function drawLinks(ctx: CanvasRenderingContext2D, scene: BlueprintScene, { z, far }: MapView) {
  const { quest, hidden } = scene;
  if (far || hidden.has('door')) return;
  const focus = focusOf(scene);
  const focused = Boolean(focus.door || focus.piece >= 0 || focus.key);
  const link = (from: { x: number; y: number }, door: DoorDef, color: string, active: boolean) => {
    const [mx, my] = edgeMiddle(door.x, door.y, door.d);
    drawLink(ctx, (from.x + 0.5) * z, (from.y + 0.5) * z, mx * z, my * z, color, z, active, focused && !active);
  };

  quest.pieces?.forEach((p, i) => {
    const door = p.door && /^d\d+$/.test(p.door) ? quest.doors[Number(p.door.slice(1)) - 1] : undefined;
    if (door) link(p, door, p.type === 'lever' ? '#95b2cf' : RUNE, i === focus.piece || p.door === focus.door);
  });
  quest.doors.forEach((d, i) => {
    if (!d.lock) return;
    const { color } = KEY_CATALOG[d.lock];
    const active = focus.door === `d${i + 1}` || focus.key === d.lock;
    for (const holders of [quest.keys ?? [], quest.chests, quest.monsters]) for (const o of holders) if (o.key === d.lock) link(o, d, color, active);
  });
}

/** A dashed bow from a dot to an arrow's head at the door. */
function drawLink(ctx: CanvasRenderingContext2D, ax: number, ay: number, bx: number, by: number, color: string, z: number, active: boolean, dim: boolean) {
  const dx = bx - ax;
  const dy = by - ay;
  const len = Math.hypot(dx, dy) || 1;
  const bend = Math.min(2.2, len * 0.18);
  const cx = (ax + bx) / 2 + (-dy / len) * bend;
  const cy = (ay + by) / 2 + (dx / len) * bend;
  ctx.save();
  ctx.globalAlpha = dim ? 0.24 : active ? 1 : 0.72;
  ctx.strokeStyle = color;
  ctx.lineWidth = Math.max(active ? 2.4 : 1.4, z * (active ? 0.08 : 0.055));
  ctx.setLineDash([z * 0.18, z * 0.12]);
  ctx.beginPath();
  ctx.moveTo(ax, ay);
  ctx.quadraticCurveTo(cx, cy, bx, by);
  ctx.stroke();

  ctx.fillStyle = color;
  circle(ctx, ax, ay, Math.max(2.5, z * 0.09));
  ctx.fill();
  const angle = Math.atan2(by - cy, bx - cx);
  const head = Math.max(5, z * 0.2);
  ctx.beginPath();
  ctx.moveTo(bx, by);
  ctx.lineTo(bx - Math.cos(angle - 0.45) * head, by - Math.sin(angle - 0.45) * head);
  ctx.lineTo(bx - Math.cos(angle + 0.45) * head, by - Math.sin(angle + 0.45) * head);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}
