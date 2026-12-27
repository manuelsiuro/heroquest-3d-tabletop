// Who and what stands on the floors: altars, chests, people, keys, the heroes' starts, foes, and the marks of
// side quests and triggers.

import { isStoryFoe } from '../../../src/engine/casting';
import type { ChestDef, MonsterPlacement } from '../../../src/engine/types';
import { castAt } from '../../core/cast';
import { FOLK_CATALOG, initials, KEY_CATALOG, MONSTER_CATALOG, PROP_CATALOG, TRADER_CATALOG } from '../../core/catalog';
import { circle, contrastText, dashedCircle, diamond, drawVillager, INK, isSelected, letters, MONO, PALE, pen, SANS, SELECTED } from './marks';
import type { BlueprintScene } from './scene';
import type { MapView } from './view';

/** What a game changes, and what it draws anew. */
const DRAWN = '#7fe0d0';
const GOLD = '#ffca4f';

export function drawProps(ctx: CanvasRenderingContext2D, { quest, selection }: BlueprintScene, { z, shows }: MapView) {
  quest.props?.forEach((p, i) => {
    if (!shows('prop', p.x, p.y)) return;
    const { color, short } = PROP_CATALOG[p.type];
    const cx = (p.x + 0.5) * z;
    const cy = (p.y + 0.5) * z;
    ctx.fillStyle = color + '33';
    pen(ctx, isSelected(selection, 'prop', i), color, 1.8, 2.6);
    diamond(ctx, cx, cy, z * 0.38);
    ctx.fill();
    ctx.stroke();
    letters(ctx, short, cx, cy + 0.5, PALE, `700 ${Math.max(10, z * 0.34)}px Georgia, serif`);
  });
}

export function drawChests(ctx: CanvasRenderingContext2D, scene: BlueprintScene, { z, shows }: MapView) {
  scene.quest.chests.forEach((c, i) => {
    if (!shows('chest', c.x, c.y)) return;
    const cx = (c.x + 0.5) * z;
    const cy = (c.y + 0.5) * z;
    const color = c.relic ? '#ffbf47' : c.key ? KEY_CATALOG[c.key].color : '#d49d46';
    ctx.fillStyle = color;
    pen(ctx, isSelected(scene.selection, 'chest', i), '#2b1b0a', 1.4, 2.6);
    ctx.beginPath();
    ctx.roundRect(cx - z * 0.3, cy - z * 0.24, z * 0.6, z * 0.48, 3);
    ctx.fill();
    ctx.stroke();
    letters(ctx, c.relic ? '★' : c.key ? 'K' : '¢', cx, cy + 0.5, contrastText(color), `700 ${Math.max(8, z * 0.28)}px ${MONO}`);
    drawFindMark(ctx, scene, c, i, cx + z * 0.28, cy - z * 0.24, Math.max(3.5, z * 0.13));
  });
}

/** A find inside: a full gem when it is known, a hollow one when it is drawn each game. */
function drawFindMark(ctx: CanvasRenderingContext2D, { cast }: BlueprintScene, chest: ChestDef, index: number, x: number, y: number, r: number) {
  const known = Boolean((cast ? cast.chests[index] : chest)?.finds?.length);
  if (!known && (cast || !chest.bounty)) return;
  ctx.fillStyle = known ? DRAWN : INK;
  ctx.strokeStyle = known ? INK : DRAWN;
  ctx.lineWidth = 1.4;
  diamond(ctx, x, y, r);
  ctx.fill();
  ctx.stroke();
}

export function drawFolk(ctx: CanvasRenderingContext2D, { quest, selection, who }: BlueprintScene, { z, shows }: MapView) {
  quest.folk?.forEach((f, i) => {
    if (!shows('folk', f.x, f.y)) return;
    const cx = (f.x + 0.5) * z;
    const cy = (f.y + 0.5) * z;
    drawVillager(ctx, cx, cy, z, FOLK_CATALOG[f.id].color, initials(who(f.id)), isSelected(selection, 'folk', i));
    if (!f.when) return;
    // a ring for one who is not always here
    ctx.strokeStyle = '#f5e4c3';
    dashedCircle(ctx, cx, cy, z * 0.47, [3, 3]);
  });
}

export function drawTraders(ctx: CanvasRenderingContext2D, { quest, selection }: BlueprintScene, { z, shows }: MapView) {
  quest.traders?.forEach((t, i) => {
    if (!shows('trader', t.x, t.y)) return;
    const { color, short } = TRADER_CATALOG[t.trader];
    const cx = (t.x + 0.5) * z;
    const cy = (t.y + 0.5) * z;
    const s = z * 0.36;
    ctx.fillStyle = color;
    pen(ctx, isSelected(selection, 'trader', i), INK, 1.6, 3);
    // a purse: narrow at the neck
    ctx.beginPath();
    ctx.moveTo(cx - s * 0.5, cy - s);
    ctx.lineTo(cx + s * 0.5, cy - s);
    ctx.lineTo(cx + s, cy + s * 0.5);
    ctx.quadraticCurveTo(cx + s, cy + s, cx + s * 0.6, cy + s);
    ctx.lineTo(cx - s * 0.6, cy + s);
    ctx.quadraticCurveTo(cx - s, cy + s, cx - s, cy + s * 0.5);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    letters(ctx, short, cx, cy + z * 0.06, contrastText(color), `800 ${Math.max(8, z * 0.27)}px ${SANS}`);
  });
}

export function drawKeys(ctx: CanvasRenderingContext2D, { quest, selection }: BlueprintScene, { z, shows }: MapView) {
  quest.keys?.forEach((k, i) => {
    if (!shows('key', k.x, k.y)) return;
    const { color } = KEY_CATALOG[k.key];
    const cx = (k.x + 0.5) * z;
    const cy = (k.y + 0.5) * z;
    ctx.fillStyle = color;
    pen(ctx, isSelected(selection, 'key', i), INK, 1.2, 2.6);
    circle(ctx, cx, cy, z * 0.24);
    ctx.fill();
    ctx.stroke();
    letters(ctx, 'K', cx, cy + 0.5, contrastText(color), `700 ${Math.max(8, z * 0.24)}px ${MONO}`);
  });
}

export function drawSidequests(ctx: CanvasRenderingContext2D, { quest, selection }: BlueprintScene, { z, shows }: MapView) {
  quest.sidequests?.forEach((sq, i) => {
    if (!shows('sidequest', sq.x, sq.y)) return;
    const cx = (sq.x + 0.5) * z;
    const cy = (sq.y + 0.5) * z;
    const selected = isSelected(selection, 'sidequest', i);
    const r = z * 0.42;
    ctx.strokeStyle = selected ? '#ffffff' : '#ffcf56';
    ctx.lineWidth = selected ? 2.4 : 1.6;
    ctx.setLineDash([4, 2]);
    diamond(ctx, cx, cy, r);
    ctx.stroke();
    ctx.setLineDash([]);
    if (z < 22) return;
    ctx.fillStyle = '#ffcf56';
    ctx.font = `700 ${Math.max(7, z * 0.2)}px ${MONO}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'bottom';
    ctx.fillText(`★${sq.id}`, cx, cy - r - 1);
  });
}

export function drawStarts(ctx: CanvasRenderingContext2D, { quest, selection }: BlueprintScene, { z, shows }: MapView) {
  quest.start.forEach(([x, y], i) => {
    if (!shows('start', x, y)) return;
    const cx = (x + 0.5) * z;
    const cy = (y + 0.5) * z;
    ctx.fillStyle = 'rgba(114, 196, 131, 0.28)';
    pen(ctx, isSelected(selection, 'start', i), '#72c483', 1.8, 2.8);
    circle(ctx, cx, cy, z * 0.36);
    ctx.fill();
    ctx.stroke();
    letters(ctx, String(i + 1), cx, cy + 0.5, '#d4f5db', `700 ${Math.max(10, z * 0.34)}px ${MONO}`);
  });
}

export function drawExit(ctx: CanvasRenderingContext2D, { quest, selection }: BlueprintScene, { z, shows }: MapView) {
  if (!quest.exit || !shows('exit', ...quest.exit)) return;
  const [x, y] = quest.exit;
  const cx = (x + 0.5) * z;
  const cy = (y + 0.5) * z;
  ctx.fillStyle = 'rgba(201, 166, 107, 0.3)';
  pen(ctx, selection.kind === 'exit', '#e8cf9f', 1.8, 2.8);
  ctx.beginPath();
  ctx.roundRect(cx - z * 0.36, cy - z * 0.36, z * 0.72, z * 0.72, 4);
  ctx.fill();
  ctx.stroke();
  // its steps
  ctx.strokeStyle = '#f5e4c3';
  ctx.lineWidth = Math.max(1.5, z * 0.06);
  ctx.beginPath();
  ctx.moveTo(cx - z * 0.2, cy + z * 0.2);
  ctx.lineTo(cx - z * 0.2, cy + z * 0.05);
  ctx.lineTo(cx, cy + z * 0.05);
  ctx.lineTo(cx, cy - z * 0.1);
  ctx.lineTo(cx + z * 0.2, cy - z * 0.1);
  ctx.lineTo(cx + z * 0.2, cy - z * 0.22);
  ctx.stroke();
}

export function drawCompanion(ctx: CanvasRenderingContext2D, { quest: { companion }, selection }: BlueprintScene, { z, shows }: MapView) {
  if (!companion || !shows('companion', companion.x, companion.y)) return;
  const cx = (companion.x + 0.5) * z;
  const cy = (companion.y + 0.5) * z;
  ctx.fillStyle = 'rgba(127, 176, 234, 0.36)';
  pen(ctx, selection.kind === 'companion', '#7fb0ea', 1.8, 2.8);
  circle(ctx, cx, cy, z * 0.34);
  ctx.fill();
  ctx.stroke();
  letters(ctx, '@', cx, cy + 0.5, '#e5f0ff', `700 ${Math.max(10, z * 0.32)}px ${MONO}`);
}

/** Where the foes of the triggers will come. */
export function drawSpawns(ctx: CanvasRenderingContext2D, { quest, selection }: BlueprintScene, { z, shows }: MapView) {
  quest.triggers?.forEach((tr, i) => {
    const active = isSelected(selection, 'trigger', i);
    for (const sp of tr.spawn) {
      if (!shows('trigger', sp.x, sp.y)) continue;
      const cx = (sp.x + 0.5) * z;
      const cy = (sp.y + 0.5) * z;
      ctx.strokeStyle = active ? '#ffb347' : 'rgba(255, 130, 80, 0.72)';
      ctx.lineWidth = active ? 2.2 : 1.2;
      dashedCircle(ctx, cx, cy, z * 0.34, [3, 3]);
      if (z >= 24) letters(ctx, `+${MONSTER_CATALOG[sp.type].short}`, cx, cy, '#ffbf8a', `700 ${Math.max(8, z * 0.22)}px ${MONO}`);
    }
  });
}

export function drawMonsters(ctx: CanvasRenderingContext2D, { quest, selection, cast }: BlueprintScene, { z, shows }: MapView) {
  quest.monsters.forEach((m, i) => {
    if (!shows('monster', m.x, m.y)) return;
    const drawn = cast ? castAt(cast, m) : m;
    const cx = (m.x + 0.5) * z;
    const cy = (m.y + 0.5) * z;
    const r = z * (m.boss ? 0.42 : 0.34);
    const selected = isSelected(selection, 'monster', i);
    if (!drawn) {
      // the band that took the room is smaller: nobody stands here in this game
      ctx.strokeStyle = selected ? SELECTED : 'rgba(245, 239, 229, 0.4)';
      ctx.lineWidth = 1.6;
      dashedCircle(ctx, cx, cy, r * 0.8, [3, 3]);
      return;
    }
    const { color, short } = MONSTER_CATALOG[drawn.type];
    ctx.fillStyle = color;
    pen(ctx, selected, m.boss ? GOLD : '#110f0d', m.boss ? 2.4 : 1.4, 3);
    circle(ctx, cx, cy, r);
    ctx.fill();
    ctx.stroke();
    letters(ctx, short, cx, cy + 0.5, contrastText(color), `800 ${Math.max(8, z * (m.boss ? 0.3 : 0.27))}px ${SANS}`);
    if (m.boss && z >= 20) letters(ctx, '♛', cx, cy - r - z * 0.08, GOLD, `${Math.max(9, z * 0.26)}px sans-serif`);
    if (drawn.type !== m.type) {
      ctx.strokeStyle = DRAWN;
      ctx.lineWidth = 1.8;
      dashedCircle(ctx, cx, cy, r + 2.5, [4, 3]);
    }
    drawMonsterPins(ctx, m, cx, cy, r, z);
  });
}

/** Small dots at a foe's shoulders: the same in every game, and the key it carries. */
function drawMonsterPins(ctx: CanvasRenderingContext2D, m: MonsterPlacement, cx: number, cy: number, r: number, z: number) {
  const pin = (x: number, y: number, size: number, color: string) => {
    ctx.fillStyle = color;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1;
    circle(ctx, x, y, size);
    ctx.fill();
    ctx.stroke();
  };
  if (isStoryFoe(m) && !m.boss) pin(cx - r * 0.72, cy - r * 0.72, Math.max(3, z * 0.1), GOLD);
  if (m.key) pin(cx + r * 0.72, cy + r * 0.72, Math.max(3, z * 0.12), KEY_CATALOG[m.key].color);
}
