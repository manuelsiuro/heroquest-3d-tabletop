// High-DPI 2D Dungeon Blueprint Editor Canvas with pan/zoom, wiring links,
// reachability heatmap, drag painting, entity dragging, and live ghost previews.

import { useCallback, useEffect, useImperativeHandle, useRef, useState, type Ref } from 'react';
import { shapeMask } from '../../src/content/delve/roomShapes';
import { buildBoard, DIR_OF, EDGE_WALL } from '../../src/engine/board';
import { DX, DY, type QuestDef } from '../../src/engine/types';
import {
  FURNITURE_CATALOG,
  KEY_CATALOG,
  MONSTER_CATALOG,
  PIECE_CATALOG,
  PROP_CATALOG,
  TERRAIN_CATALOG,
  THEME_CATALOG,
  TRAP_CATALOG,
} from '../core/catalog';
import { isFloorChar, isRoomChar, mapSize, resolveChar } from '../core/grid';
import { doorAtEdge, entityAtTile } from '../core/ops';
import { terrainMapFromQuest } from '../core/terrain';
import type { DoorSide, LayerFlags, Selection, ToolId, ToolOptions } from '../core/types';
import type { ReachabilityMap } from '../core/validate';
import { EdIcon } from './icons';

export interface BlueprintHandle {
  fit(): void;
  focusTile(x: number, y: number): void;
}

interface BlueprintProps {
  quest: QuestDef;
  tool: ToolId;
  toolOpts: ToolOptions;
  selection: Selection;
  layers: LayerFlags;
  reachability: ReachabilityMap | null;
  ref?: Ref<BlueprintHandle>;
  onToggleLayer(k: keyof LayerFlags): void;
  onSelect(sel: Selection): void;
  onPickEdge(x: number, y: number, d: DoorSide): void;
  onTileDown(x: number, y: number, opts: { shift: boolean; rightClick: boolean; coalesceKey?: string }): void;
  onTileDrag(x: number, y: number, opts: { coalesceKey: string }): void;
  onRectCommit(x0: number, y0: number, x1: number, y1: number): void;
  onMoveEntity(sel: Selection, x: number, y: number): void;
  onStrokeEnd(): void;
  onEyedrop(x: number, y: number): void;
}

interface Cam {
  x: number; // world tile coord at screen center
  y: number;
  zoom: number; // px per tile
}

const MIN_ZOOM = 14;
const MAX_ZOOM = 96;

function screenToWorld(cx: number, cy: number, cam: Cam, vw: number, vh: number) {
  return {
    wx: (cx - vw / 2) / cam.zoom + cam.x,
    wy: (cy - vh / 2) / cam.zoom + cam.y,
  };
}

function closestEdge(wx: number, wy: number, w: number, h: number): { x: number; y: number; d: DoorSide } | null {
  const tx = Math.floor(wx);
  const ty = Math.floor(wy);
  if (tx < 0 || ty < 0 || tx >= w || ty >= h) return null;
  const fx = wx - tx;
  const fy = wy - ty;
  const dists: Array<[DoorSide, number]> = [
    ['N', fy],
    ['S', 1 - fy],
    ['W', fx],
    ['E', 1 - fx],
  ];
  dists.sort((a, b) => a[1] - b[1]);
  const [side] = dists[0];
  return { x: tx, y: ty, d: side };
}

function doorEdgeMid(x: number, y: number, d: DoorSide): [number, number] {
  if (d === 'N') return [x + 0.5, y];
  if (d === 'S') return [x + 0.5, y + 1];
  if (d === 'W') return [x, y + 0.5];
  return [x + 1, y + 0.5];
}

function drawCurvedLink(
  ctx: CanvasRenderingContext2D,
  ax: number,
  ay: number,
  bx: number,
  by: number,
  color: string,
  tilePx: number
) {
  const mx = (ax + bx) / 2;
  const my = (ay + by) / 2;
  const dx = bx - ax;
  const dy = by - ay;
  const len = Math.hypot(dx, dy) || 1;
  const bend = Math.min(2.2, len * 0.18);
  const cx = mx + (-dy / len) * bend;
  const cy = my + (dx / len) * bend;

  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = Math.max(1.5, tilePx * 0.06);
  ctx.setLineDash([tilePx * 0.18, tilePx * 0.12]);
  ctx.beginPath();
  ctx.moveTo(ax, ay);
  ctx.quadraticCurveTo(cx, cy, bx, by);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.arc(ax, ay, Math.max(2.5, tilePx * 0.1), 0, Math.PI * 2);
  ctx.arc(bx, by, Math.max(2.5, tilePx * 0.1), 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

export function BlueprintCanvas(props: BlueprintProps) {
  const { quest, tool, toolOpts, selection, layers, reachability } = props;
  const wrapRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const sizeRef = useRef({ w: 800, h: 600 });
  const { w: mapW, h: mapH } = mapSize(quest);
  const camRef = useRef<Cam>({ x: mapW / 2, y: mapH / 2, zoom: 38 });
  const [zoomPct, setZoomPct] = useState(100);
  const [hover, setHover] = useState<{ x: number; y: number; wx: number; wy: number } | null>(null);
  const [layersOpen, setLayersOpen] = useState(false);

  // Drag state
  const dragRef = useRef<
    | null
    | { kind: 'pan'; sx: number; sy: number; cx: number; cy: number }
    | { kind: 'paint'; coalesceKey: string; lastX: number; lastY: number }
    | { kind: 'rect'; x0: number; y0: number; x1: number; y1: number }
    | { kind: 'move'; sel: Selection; lastX: number; lastY: number }
  >(null);
  const spaceRef = useRef(false);
  const [rectPreview, setRectPreview] = useState<{ x0: number; y0: number; x1: number; y1: number } | null>(null);
  const drawRef = useRef<() => void>(() => {});

  const fit = useCallback(() => {
    const { w: vw, h: vh } = sizeRef.current;
    const { w, h } = mapSize(quest);
    if (!w || !h || !vw || !vh) return;
    const pad = 52;
    const zoom = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, Math.min((vw - pad * 2) / w, (vh - pad * 2) / h)));
    camRef.current = { x: w / 2, y: h / 2, zoom };
    setZoomPct(Math.round((zoom / 38) * 100));
    drawRef.current();
  }, [quest]);

  const focusTile = useCallback((x: number, y: number) => {
    camRef.current = { ...camRef.current, x: x + 0.5, y: y + 0.5, zoom: Math.max(camRef.current.zoom, 34) };
    setZoomPct(Math.round((camRef.current.zoom / 38) * 100));
    drawRef.current();
  }, []);

  useImperativeHandle(props.ref, () => ({ fit, focusTile }), [fit, focusTile]);

  // Fit on quest id or size change
  const questIdRef = useRef<string>('');
  useEffect(() => {
    const sig = `${quest.id}:${mapW}x${mapH}`;
    if (questIdRef.current !== sig) {
      questIdRef.current = sig;
      fit();
    }
  }, [quest.id, mapW, mapH, fit]);

  // Main render function
  const draw = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const { w: vw, h: vh } = sizeRef.current;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    if (canvas.width !== Math.round(vw * dpr) || canvas.height !== Math.round(vh * dpr)) {
      canvas.width = Math.round(vw * dpr);
      canvas.height = Math.round(vh * dpr);
    }

    ctx.save();
    ctx.scale(dpr, dpr);

    // Drafting surface backdrop
    const bg = ctx.createRadialGradient(vw / 2, vh / 2, 40, vw / 2, vh / 2, Math.max(vw, vh) * 0.72);
    bg.addColorStop(0, '#161310');
    bg.addColorStop(1, '#090807');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, vw, vh);

    const cam = camRef.current;
    const z = cam.zoom;
    const ox = vw / 2 - cam.x * z;
    const oy = vh / 2 - cam.y * z;
    ctx.translate(ox, oy);

    // Faint outer drafting paper border
    ctx.strokeStyle = 'rgba(201, 166, 107, 0.18)';
    ctx.lineWidth = 1;
    ctx.strokeRect(-0.5, -0.5, mapW * z + 1, mapH * z + 1);

    const b = buildBoard(quest);
    const terrainMap = terrainMapFromQuest(quest);

    // 1. Floor tiles (rock / corridor / themed rooms)
    for (let y = 0; y < mapH; y++) {
      for (let x = 0; x < mapW; x++) {
        const ch = quest.map[y][x] ?? '#';
        const px = x * z;
        const py = y * z;
        if (!isFloorChar(ch)) {
          // Subtle diagonal rock grain
          ctx.fillStyle = '#0e0c0b';
          ctx.fillRect(px, py, z, z);
          if (z >= 20) {
            ctx.fillStyle = 'rgba(255,255,255,0.018)';
            ctx.fillRect(px + 2, py + 2, z - 4, z - 4);
          }
          continue;
        }
        if (ch === '.') {
          ctx.fillStyle = (x + y) % 2 === 0 ? '#2b2622' : '#26221e';
          ctx.fillRect(px, py, z, z);
        } else {
          const theme = quest.themes[ch] ?? 'hall';
          const meta = THEME_CATALOG[theme];
          ctx.fillStyle = layers.rooms ? meta.fill : '#2f2924';
          ctx.fillRect(px, py, z, z);
          if ((x + y) % 2 === 0) {
            ctx.fillStyle = 'rgba(255,255,255,0.025)';
            ctx.fillRect(px, py, z, z);
          }
        }
      }
    }

    // 2. Reachability Heatmap overlay
    if (layers.reachability && reachability) {
      for (let y = 0; y < mapH; y++) {
        for (let x = 0; x < mapW; x++) {
          if (!isFloorChar(quest.map[y][x] ?? '#')) continue;
          const idx = y * reachability.w + x;
          if (reachability.strictReach[idx]) ctx.fillStyle = 'rgba(72, 196, 114, 0.24)';
          else if (reachability.allReach[idx]) ctx.fillStyle = 'rgba(227, 181, 82, 0.30)';
          else ctx.fillStyle = 'rgba(240, 96, 80, 0.34)';
          ctx.fillRect(x * z, y * z, z, z);
        }
      }
    }

    // 3. Terrain overlays
    if (layers.terrain) {
      for (const [key, type] of terrainMap) {
        const [x, y] = key.split(',').map(Number);
        if (x < 0 || y < 0 || x >= mapW || y >= mapH) continue;
        const meta = TERRAIN_CATALOG[type];
        const px = x * z;
        const py = y * z;
        ctx.fillStyle = meta.color;
        ctx.fillRect(px + 1, py + 1, z - 2, z - 2);
        if (type === 'chasm') {
          ctx.save();
          ctx.strokeStyle = 'rgba(130, 108, 138, 0.35)';
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.moveTo(px + 2, py + z - 2);
          ctx.lineTo(px + z - 2, py + 2);
          ctx.moveTo(px + z * 0.5, py + z - 2);
          ctx.lineTo(px + z - 2, py + z * 0.5);
          ctx.moveTo(px + 2, py + z * 0.5);
          ctx.lineTo(px + z * 0.5, py + 2);
          ctx.stroke();
          ctx.restore();
        } else if (type === 'water' && z >= 20) {
          ctx.strokeStyle = 'rgba(155, 224, 245, 0.45)';
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.moveTo(px + z * 0.18, py + z * 0.36);
          ctx.quadraticCurveTo(px + z * 0.5, py + z * 0.24, px + z * 0.82, py + z * 0.36);
          ctx.moveTo(px + z * 0.22, py + z * 0.68);
          ctx.quadraticCurveTo(px + z * 0.5, py + z * 0.56, px + z * 0.78, py + z * 0.68);
          ctx.stroke();
        } else if (type === 'embers' && z >= 20) {
          ctx.fillStyle = '#ffb347';
          ctx.beginPath();
          ctx.arc(px + z * 0.32, py + z * 0.4, 1.8, 0, Math.PI * 2);
          ctx.arc(px + z * 0.66, py + z * 0.62, 2.2, 0, Math.PI * 2);
          ctx.arc(px + z * 0.52, py + z * 0.28, 1.5, 0, Math.PI * 2);
          ctx.fill();
        } else if (type === 'rubble' && z >= 18) {
          ctx.fillStyle = 'rgba(205, 192, 174, 0.42)';
          ctx.fillRect(px + z * 0.2, py + z * 0.25, z * 0.18, z * 0.16);
          ctx.fillRect(px + z * 0.56, py + z * 0.55, z * 0.22, z * 0.18);
          ctx.fillRect(px + z * 0.32, py + z * 0.66, z * 0.14, z * 0.14);
        } else if (type === 'dark' && z >= 20) {
          ctx.fillStyle = 'rgba(180, 140, 255, 0.16)';
          ctx.beginPath();
          ctx.arc(px + z / 2, py + z / 2, z * 0.2, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }

    // 4. Grid lines
    if (layers.grid) {
      ctx.strokeStyle = 'rgba(255, 240, 220, 0.08)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      for (let x = 0; x <= mapW; x++) {
        ctx.moveTo(x * z, 0);
        ctx.lineTo(x * z, mapH * z);
      }
      for (let y = 0; y <= mapH; y++) {
        ctx.moveTo(0, y * z);
        ctx.lineTo(mapW * z, y * z);
      }
      ctx.stroke();
    }

    // 5. Room letter watermarks
    if (layers.rooms && z >= 18) {
      ctx.save();
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = `700 ${Math.max(11, Math.min(28, z * 0.58))}px Cinzel, Georgia, serif`;
      for (let r = 1; r < b.letters.length; r++) {
        const tiles = b.roomTiles[r];
        if (!tiles.length) continue;
        let sx = 0;
        let sy = 0;
        for (const t of tiles) {
          sx += (t % b.w) + 0.5;
          sy += Math.floor(t / b.w) + 0.5;
        }
        const cx = (sx / tiles.length) * z;
        const cy = (sy / tiles.length) * z;
        const letter = b.letters[r];
        const theme = quest.themes[letter] ?? 'hall';
        ctx.fillStyle = selection.kind === 'room' && selection.letter === letter ? 'rgba(245, 160, 92, 0.65)' : 'rgba(255, 244, 224, 0.14)';
        ctx.fillText(letter, cx, cy);
        if (z >= 30 && tiles.length >= 6) {
          ctx.font = `600 ${Math.max(9, z * 0.22)}px system-ui, sans-serif`;
          ctx.fillStyle = THEME_CATALOG[theme].stroke + '88';
          ctx.fillText(THEME_CATALOG[theme].label.toUpperCase(), cx, cy + z * 0.42);
          ctx.font = `700 ${Math.max(11, Math.min(28, z * 0.58))}px Cinzel, Georgia, serif`;
        }
      }
      ctx.restore();
    }

    // 6. Architectural walls (thick crisp strokes along region boundaries)
    const wallW = Math.max(2, z * 0.12);
    ctx.strokeStyle = '#c8b89f';
    ctx.lineWidth = wallW;
    ctx.lineCap = 'square';
    ctx.beginPath();
    for (let y = 0; y < mapH; y++) {
      for (let x = 0; x < mapW; x++) {
        const reg = b.region[y * b.w + x];
        if (reg < 0) continue;
        if (b.edge[(y * b.w + x) * 4 + 0] === EDGE_WALL) {
          ctx.moveTo(x * z, y * z);
          ctx.lineTo((x + 1) * z, y * z);
        }
        if (b.edge[(y * b.w + x) * 4 + 3] === EDGE_WALL) {
          ctx.moveTo(x * z, y * z);
          ctx.lineTo(x * z, (y + 1) * z);
        }
        const ex = x + 1;
        if (ex >= mapW || b.region[y * b.w + ex] < 0) {
          ctx.moveTo((x + 1) * z, y * z);
          ctx.lineTo((x + 1) * z, (y + 1) * z);
        }
        const sy = y + 1;
        if (sy >= mapH || b.region[sy * b.w + x] < 0) {
          ctx.moveTo(x * z, (y + 1) * z);
          ctx.lineTo((x + 1) * z, (y + 1) * z);
        }
      }
    }
    ctx.stroke();

    // 7. Bridges (under furniture/entities)
    if (layers.furniture) {
      (quest.pieces ?? []).forEach((p, idx) => {
        if (p.type !== 'bridge') return;
        const tiles = p.tiles ?? [[p.x, p.y]];
        const selected = selection.kind === 'piece' && selection.index === idx;
        for (const [tx, ty] of tiles) {
          ctx.fillStyle = '#8b6339';
          ctx.fillRect(tx * z + 2, ty * z + 2, z - 4, z - 4);
          ctx.strokeStyle = selected ? '#f5a05c' : '#d1ab73';
          ctx.lineWidth = selected ? 2.5 : 1.2;
          ctx.strokeRect(tx * z + 2, ty * z + 2, z - 4, z - 4);
          if (z >= 20) {
            ctx.strokeStyle = 'rgba(30,18,8,0.5)';
            ctx.lineWidth = 1;
            for (let k = 1; k < 4; k++) {
              const py = ty * z + (z / 4) * k;
              ctx.beginPath();
              ctx.moveTo(tx * z + 3, py);
              ctx.lineTo((tx + 1) * z - 3, py);
              ctx.stroke();
            }
          }
        }
      });
    }

    // 8. Furniture footprints
    if (layers.furniture) {
      quest.furniture.forEach((f, idx) => {
        const fw = (f.w ?? 1) * z;
        const fh = (f.h ?? 1) * z;
        const px = f.x * z;
        const py = f.y * z;
        const meta = FURNITURE_CATALOG[f.type];
        const selected = selection.kind === 'furniture' && selection.index === idx;
        const pad = Math.max(2, z * 0.08);
        ctx.fillStyle = meta.color + 'cc';
        ctx.beginPath();
        ctx.roundRect(px + pad, py + pad, fw - pad * 2, fh - pad * 2, Math.max(2, z * 0.1));
        ctx.fill();
        ctx.strokeStyle = selected ? '#f5a05c' : '#f0e2c8aa';
        ctx.lineWidth = selected ? 2.5 : 1;
        ctx.stroke();

        // Directional notch showing `rot`
        const rot = f.rot ?? 0;
        const cx = px + fw / 2;
        const cy = py + fh / 2;
        ctx.fillStyle = '#f5dfb8';
        ctx.beginPath();
        ctx.arc(cx + DX[rot] * (fw * 0.34), cy + DY[rot] * (fh * 0.34), Math.max(1.8, z * 0.06), 0, Math.PI * 2);
        ctx.fill();

        if (z >= 20) {
          ctx.fillStyle = '#120e0a';
          ctx.font = `700 ${Math.max(8, Math.min(12, z * 0.25))}px ui-monospace, monospace`;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(meta.short, cx, cy);
        }
      });
    }

    // 9. Traps
    if (layers.traps) {
      quest.traps.forEach((t, idx) => {
        const meta = TRAP_CATALOG[t.type];
        const cx = (t.x + 0.5) * z;
        const cy = (t.y + 0.5) * z;
        const r = z * 0.34;
        const selected = selection.kind === 'trap' && selection.index === idx;
        ctx.fillStyle = meta.color + '44';
        ctx.strokeStyle = selected ? '#ffffff' : meta.color;
        ctx.lineWidth = selected ? 2.2 : 1.4;
        ctx.beginPath();
        ctx.moveTo(cx, cy - r);
        ctx.lineTo(cx + r, cy + r * 0.78);
        ctx.lineTo(cx - r, cy + r * 0.78);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        if (z >= 24) {
          ctx.fillStyle = '#f5efe5';
          ctx.font = `700 ${Math.max(8, z * 0.22)}px ui-monospace, monospace`;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(t.type === 'pit' ? 'P' : t.type === 'spear' ? '!' : 'G', cx, cy + r * 0.22);
        }
      });
    }

    // 10. Non-bridge Pieces (barrel, chandelier, lever, statue, runestone, sconce)
    if (layers.furniture) {
      (quest.pieces ?? []).forEach((p, idx) => {
        if (p.type === 'bridge') return;
        const meta = PIECE_CATALOG[p.type];
        const cx = (p.x + 0.5) * z;
        const cy = (p.y + 0.5) * z;
        const selected = selection.kind === 'piece' && selection.index === idx;
        ctx.save();
        ctx.fillStyle = p.type === 'chandelier' ? 'rgba(240,196,100,0.22)' : meta.color + 'dd';
        ctx.strokeStyle = selected ? '#ffffff' : meta.color;
        ctx.lineWidth = selected ? 2.5 : 1.5;
        ctx.beginPath();
        if (p.type === 'chandelier') ctx.arc(cx, cy, z * 0.36, 0, Math.PI * 2);
        else ctx.roundRect(cx - z * 0.3, cy - z * 0.3, z * 0.6, z * 0.6, z * 0.14);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = p.type === 'chandelier' ? '#f5d27a' : '#120f0c';
        ctx.font = `700 ${Math.max(9, z * 0.32)}px ui-monospace, monospace`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(meta.short, cx, cy + 0.5);
        ctx.restore();
      });
    }

    // 11. Props (ward altars & shrines)
    if (layers.entities) {
      (quest.props ?? []).forEach((p, idx) => {
        const meta = PROP_CATALOG[p.type];
        const cx = (p.x + 0.5) * z;
        const cy = (p.y + 0.5) * z;
        const selected = selection.kind === 'prop' && selection.index === idx;
        ctx.fillStyle = meta.color + '33';
        ctx.strokeStyle = selected ? '#ffffff' : meta.color;
        ctx.lineWidth = selected ? 2.5 : 1.8;
        ctx.beginPath();
        ctx.moveTo(cx, cy - z * 0.38);
        ctx.lineTo(cx + z * 0.38, cy);
        ctx.lineTo(cx, cy + z * 0.38);
        ctx.lineTo(cx - z * 0.38, cy);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#f5efe5';
        ctx.font = `700 ${Math.max(10, z * 0.34)}px Georgia, serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(meta.short, cx, cy + 0.5);
      });
    }

    // 12. Chests & Floor keys
    if (layers.entities) {
      quest.chests.forEach((c, idx) => {
        const cx = (c.x + 0.5) * z;
        const cy = (c.y + 0.5) * z;
        const selected = selection.kind === 'chest' && selection.index === idx;
        const color = c.relic ? '#ffbf47' : c.key ? KEY_CATALOG[c.key].color : '#d49d46';
        ctx.fillStyle = color;
        ctx.strokeStyle = selected ? '#ffffff' : '#2b1b0a';
        ctx.lineWidth = selected ? 2.5 : 1.4;
        ctx.beginPath();
        ctx.roundRect(cx - z * 0.3, cy - z * 0.24, z * 0.6, z * 0.48, 3);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#1d1208';
        ctx.font = `700 ${Math.max(8, z * 0.28)}px ui-monospace, monospace`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(c.relic ? '★' : c.key ? 'K' : '¢', cx, cy + 0.5);
      });

      (quest.keys ?? []).forEach((k, idx) => {
        const meta = KEY_CATALOG[k.key];
        const cx = (k.x + 0.5) * z;
        const cy = (k.y + 0.5) * z;
        const selected = selection.kind === 'key' && selection.index === idx;
        ctx.fillStyle = meta.color;
        ctx.strokeStyle = selected ? '#ffffff' : '#120f0c';
        ctx.lineWidth = selected ? 2.4 : 1.2;
        ctx.beginPath();
        ctx.arc(cx, cy, z * 0.24, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#120f0c';
        ctx.font = `700 ${Math.max(8, z * 0.24)}px ui-monospace, monospace`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('K', cx, cy + 0.5);
      });
    }

    // 13. Start tiles, Exit, Companion
    if (layers.entities) {
      quest.start.forEach(([sx, sy], idx) => {
        const cx = (sx + 0.5) * z;
        const cy = (sy + 0.5) * z;
        const selected = selection.kind === 'start' && selection.index === idx;
        ctx.fillStyle = 'rgba(114, 196, 131, 0.28)';
        ctx.strokeStyle = selected ? '#ffffff' : '#72c483';
        ctx.lineWidth = selected ? 2.6 : 1.8;
        ctx.beginPath();
        ctx.arc(cx, cy, z * 0.36, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#d4f5db';
        ctx.font = `700 ${Math.max(10, z * 0.34)}px ui-monospace, monospace`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(String(idx + 1), cx, cy + 0.5);
      });

      if (quest.exit) {
        const [ex, ey] = quest.exit;
        const cx = (ex + 0.5) * z;
        const cy = (ey + 0.5) * z;
        const selected = selection.kind === 'exit';
        ctx.fillStyle = 'rgba(201, 166, 107, 0.3)';
        ctx.strokeStyle = selected ? '#ffffff' : '#e8cf9f';
        ctx.lineWidth = selected ? 2.6 : 1.8;
        ctx.beginPath();
        ctx.roundRect(cx - z * 0.36, cy - z * 0.36, z * 0.72, z * 0.72, 4);
        ctx.fill();
        ctx.stroke();
        // Stair steps icon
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

      if (quest.companion) {
        const cx = (quest.companion.x + 0.5) * z;
        const cy = (quest.companion.y + 0.5) * z;
        const selected = selection.kind === 'companion';
        ctx.fillStyle = 'rgba(127, 176, 234, 0.36)';
        ctx.strokeStyle = selected ? '#ffffff' : '#7fb0ea';
        ctx.lineWidth = selected ? 2.6 : 1.8;
        ctx.beginPath();
        ctx.arc(cx, cy, z * 0.34, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#e5f0ff';
        ctx.font = `700 ${Math.max(10, z * 0.32)}px ui-monospace, monospace`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('@', cx, cy + 0.5);
      }
    }

    // 14. Trigger spawn ghost markers
    if (layers.triggers && quest.triggers?.length) {
      quest.triggers.forEach((tr, ti) => {
        const active = selection.kind === 'trigger' && selection.index === ti;
        tr.spawn.forEach((sp) => {
          const cx = (sp.x + 0.5) * z;
          const cy = (sp.y + 0.5) * z;
          ctx.save();
          ctx.strokeStyle = active ? '#ffb347' : 'rgba(255, 130, 80, 0.7)';
          ctx.lineWidth = active ? 2 : 1.2;
          ctx.setLineDash([3, 3]);
          ctx.beginPath();
          ctx.arc(cx, cy, z * 0.34, 0, Math.PI * 2);
          ctx.stroke();
          ctx.setLineDash([]);
          if (z >= 24) {
            ctx.fillStyle = '#ffbf8a';
            ctx.font = `700 ${Math.max(8, z * 0.22)}px ui-monospace, monospace`;
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText(`+${MONSTER_CATALOG[sp.type].short}`, cx, cy);
          }
          ctx.restore();
        });
      });
    }

    // 15. Monsters
    if (layers.entities) {
      quest.monsters.forEach((m, idx) => {
        const meta = MONSTER_CATALOG[m.type];
        const cx = (m.x + 0.5) * z;
        const cy = (m.y + 0.5) * z;
        const r = z * (m.boss ? 0.42 : 0.34);
        const selected = selection.kind === 'monster' && selection.index === idx;

        ctx.fillStyle = meta.color;
        ctx.strokeStyle = selected ? '#ffffff' : m.boss ? '#ffca4f' : '#110f0d';
        ctx.lineWidth = selected ? 3 : m.boss ? 2.4 : 1.4;
        ctx.beginPath();
        ctx.arc(cx, cy, r, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = '#110e0b';
        ctx.font = `800 ${Math.max(8, z * (m.boss ? 0.3 : 0.27))}px system-ui, sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(meta.short, cx, cy + 0.5);

        if (m.boss && z >= 20) {
          ctx.fillStyle = '#ffca4f';
          ctx.font = `${Math.max(9, z * 0.26)}px sans-serif`;
          ctx.fillText('♛', cx, cy - r - z * 0.08);
        }
        if (m.key) {
          ctx.fillStyle = KEY_CATALOG[m.key].color;
          ctx.strokeStyle = '#120f0c';
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.arc(cx + r * 0.72, cy + r * 0.72, Math.max(3, z * 0.12), 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
        }
      });
    }

    // 16. Doors on edges
    if (layers.doors) {
      quest.doors.forEach((d, idx) => {
        const dir = DIR_OF[d.d];
        const horiz = d.d === 'N' || d.d === 'S';
        const [mx, my] = doorEdgeMid(d.x, d.y, d.d);
        const px = mx * z;
        const py = my * z;
        const selected = selection.kind === 'door' && selection.index === idx;
        const len = z * 0.68;
        const thick = Math.max(5, z * 0.18);

        let color = '#c48f56';
        if (d.portcullis) color = '#8ea2b8';
        else if (d.lock) color = KEY_CATALOG[d.lock].color;
        else if (d.rune) color = '#5dd8d8';
        else if (d.illusory) color = '#b48cff';
        else if (d.stuck) color = '#d16d47';
        else if (d.secret) color = '#d9b56c';

        ctx.save();
        ctx.translate(px, py);
        if (!horiz) ctx.rotate(Math.PI / 2);
        if (d.secret || d.illusory) ctx.setLineDash([4, 3]);
        ctx.fillStyle = selected ? '#ffffff' : color;
        ctx.strokeStyle = selected ? '#e8833a' : '#120f0c';
        ctx.lineWidth = selected ? 2.2 : 1.2;
        ctx.fillRect(-len / 2, -thick / 2, len, thick);
        ctx.strokeRect(-len / 2, -thick / 2, len, thick);
        ctx.setLineDash([]);

        if (d.portcullis) {
          ctx.strokeStyle = '#14191f';
          ctx.lineWidth = 1.4;
          for (let k = -2; k <= 2; k++) {
            ctx.beginPath();
            ctx.moveTo(k * (len / 6), -thick / 2);
            ctx.lineTo(k * (len / 6), thick / 2);
            ctx.stroke();
          }
        }
        ctx.restore();

        if (z >= 26 && (selected || layers.links)) {
          ctx.fillStyle = '#120f0c';
          ctx.strokeStyle = color;
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.arc(px + DX[dir] * 0, py + DY[dir] * 0, Math.max(6, z * 0.16), 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
          ctx.fillStyle = '#f5efe5';
          ctx.font = `700 ${Math.max(7, z * 0.19)}px ui-monospace, monospace`;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(`d${idx + 1}`, px, py + 0.5);
        }
      });
    }

    // 17. Curved wiring links (lever→portcullis, runestone/sconce→rune door, key→locked door)
    if (layers.links) {
      (quest.pieces ?? []).forEach((p) => {
        if (!p.door || !/^d\d+$/.test(p.door)) return;
        const di = Number(p.door.slice(1)) - 1;
        const door = quest.doors[di];
        if (!door) return;
        const [dmx, dmy] = doorEdgeMid(door.x, door.y, door.d);
        const col = p.type === 'lever' ? '#95b2cf' : '#5dd8d8';
        drawCurvedLink(ctx, (p.x + 0.5) * z, (p.y + 0.5) * z, dmx * z, dmy * z, col, z);
      });
      quest.doors.forEach((d) => {
        if (!d.lock) return;
        const [dmx, dmy] = doorEdgeMid(d.x, d.y, d.d);
        const col = KEY_CATALOG[d.lock].color;
        for (const k of quest.keys ?? []) {
          if (k.key === d.lock) drawCurvedLink(ctx, (k.x + 0.5) * z, (k.y + 0.5) * z, dmx * z, dmy * z, col, z);
        }
        for (const c of quest.chests) {
          if (c.key === d.lock) drawCurvedLink(ctx, (c.x + 0.5) * z, (c.y + 0.5) * z, dmx * z, dmy * z, col, z);
        }
        for (const m of quest.monsters) {
          if (m.key === d.lock) drawCurvedLink(ctx, (m.x + 0.5) * z, (m.y + 0.5) * z, dmx * z, dmy * z, col, z);
        }
      });
    }

    // 18. Rectangle drag preview
    if (rectPreview) {
      const minX = Math.min(rectPreview.x0, rectPreview.x1);
      const maxX = Math.max(rectPreview.x0, rectPreview.x1);
      const minY = Math.min(rectPreview.y0, rectPreview.y1);
      const maxY = Math.max(rectPreview.y0, rectPreview.y1);
      ctx.fillStyle = 'rgba(232, 131, 58, 0.24)';
      ctx.strokeStyle = '#f5a05c';
      ctx.lineWidth = 2;
      ctx.fillRect(minX * z, minY * z, (maxX - minX + 1) * z, (maxY - minY + 1) * z);
      ctx.strokeRect(minX * z, minY * z, (maxX - minX + 1) * z, (maxY - minY + 1) * z);
    }

    // 19. Hover ghost preview
    if (hover && !rectPreview) {
      if (tool === 'door') {
        const edge = closestEdge(hover.wx, hover.wy, mapW, mapH);
        if (edge) {
          const [emx, emy] = doorEdgeMid(edge.x, edge.y, edge.d);
          const horiz = edge.d === 'N' || edge.d === 'S';
          const dir = DIR_OF[edge.d];
          const nx = edge.x + DX[dir];
          const ny = edge.y + DY[dir];
          const valid =
            isFloorChar(quest.map[edge.y][edge.x] ?? '#') &&
            nx >= 0 &&
            ny >= 0 &&
            nx < mapW &&
            ny < mapH &&
            isFloorChar(quest.map[ny][nx] ?? '#') &&
            b.region[edge.y * b.w + edge.x] !== b.region[ny * b.w + nx];
          ctx.save();
          ctx.translate(emx * z, emy * z);
          if (!horiz) ctx.rotate(Math.PI / 2);
          ctx.fillStyle = valid ? 'rgba(114, 196, 131, 0.65)' : 'rgba(240, 112, 95, 0.65)';
          ctx.fillRect(-z * 0.36, -Math.max(4, z * 0.1), z * 0.72, Math.max(8, z * 0.2));
          ctx.restore();
        }
      } else if (tool === 'shape' && hover.x >= 0 && hover.y >= 0 && hover.x < mapW && hover.y < mapH) {
        const mask = shapeMask(toolOpts.shape, toolOpts.shapeW, toolOpts.shapeH, toolOpts.shapeVariant);
        const oxS = hover.x - Math.floor(toolOpts.shapeW / 2);
        const oyS = hover.y - Math.floor(toolOpts.shapeH / 2);
        ctx.fillStyle = 'rgba(232, 131, 58, 0.28)';
        ctx.strokeStyle = 'rgba(245, 160, 92, 0.75)';
        ctx.lineWidth = 1;
        for (let ly = 0; ly < toolOpts.shapeH; ly++) {
          for (let lx = 0; lx < toolOpts.shapeW; lx++) {
            if (!mask[ly * toolOpts.shapeW + lx]) continue;
            const tx = oxS + lx;
            const ty = oyS + ly;
            if (tx < 0 || ty < 0 || tx >= mapW || ty >= mapH) continue;
            ctx.fillRect(tx * z, ty * z, z, z);
            ctx.strokeRect(tx * z, ty * z, z, z);
          }
        }
      } else if (hover.x >= 0 && hover.y >= 0 && hover.x < mapW && hover.y < mapH) {
        const size = tool === 'paint' || tool === 'terrain' ? toolOpts.brushSize : 1;
        const off = -Math.floor((size - 1) / 2);
        const wTiles = tool === 'furniture' ? toolOpts.furnitureW : size;
        const hTiles = tool === 'furniture' ? toolOpts.furnitureH : size;
        const gx = tool === 'furniture' ? hover.x : hover.x + off;
        const gy = tool === 'furniture' ? hover.y : hover.y + off;
        const needsFloor =
          tool !== 'paint' &&
          tool !== 'rect' &&
          tool !== 'fill' &&
          tool !== 'select' &&
          tool !== 'erase' &&
          tool !== 'eyedropper';
        let ok = true;
        if (needsFloor) {
          for (let dy = 0; dy < hTiles; dy++) {
            for (let dx = 0; dx < wTiles; dx++) {
              const tx = gx + dx;
              const ty = gy + dy;
              if (tx < 0 || ty < 0 || tx >= mapW || ty >= mapH || !isFloorChar(quest.map[ty][tx] ?? '#')) {
                ok = false;
              }
            }
          }
        }
        ctx.strokeStyle = ok ? '#f5a05c' : '#f0705f';
        ctx.fillStyle = ok ? 'rgba(245, 160, 92, 0.14)' : 'rgba(240, 112, 95, 0.22)';
        ctx.lineWidth = 2;
        ctx.fillRect(gx * z, gy * z, wTiles * z, hTiles * z);
        ctx.strokeRect(gx * z, gy * z, wTiles * z, hTiles * z);
      }
    }

    // 20. Coordinate rulers along top/left edges
    if (layers.coords && z >= 18) {
      ctx.fillStyle = 'rgba(200, 184, 159, 0.5)';
      ctx.font = '600 9.5px ui-monospace, monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'bottom';
      for (let x = 0; x < mapW; x++) {
        ctx.fillText(String(x), (x + 0.5) * z, -5);
      }
      ctx.textAlign = 'right';
      ctx.textBaseline = 'middle';
      for (let y = 0; y < mapH; y++) {
        ctx.fillText(String(y), -6, (y + 0.5) * z);
      }
    }

    ctx.restore();
  }, [quest, layers, reachability, selection, hover, tool, toolOpts, rectPreview, mapW, mapH]);

  drawRef.current = draw;

  useEffect(() => {
    draw();
  }, [draw]);

  // Resize observer: auto-fit once we know the real container dimensions
  const hasFittedRef = useRef(false);
  useEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    const ro = new ResizeObserver((entries) => {
      const r = entries[0].contentRect;
      sizeRef.current = { w: Math.max(100, r.width), h: Math.max(100, r.height) };
      if (!hasFittedRef.current && r.width > 120 && r.height > 120) {
        hasFittedRef.current = true;
        fit();
      } else {
        drawRef.current();
      }
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, [fit]);

  // Spacebar pan
  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      if (e.code === 'Space' && !(e.target as HTMLElement)?.closest('input, textarea, select')) {
        spaceRef.current = true;
      }
    };
    const up = (e: KeyboardEvent) => {
      if (e.code === 'Space') spaceRef.current = false;
    };
    addEventListener('keydown', down);
    addEventListener('keyup', up);
    return () => {
      removeEventListener('keydown', down);
      removeEventListener('keyup', up);
    };
  }, []);

  const toTile = (clientX: number, clientY: number) => {
    const rect = canvasRef.current!.getBoundingClientRect();
    const cx = clientX - rect.left;
    const cy = clientY - rect.top;
    const { wx, wy } = screenToWorld(cx, cy, camRef.current, sizeRef.current.w, sizeRef.current.h);
    return { cx, cy, wx, wy, x: Math.floor(wx), y: Math.floor(wy) };
  };

  const onPointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    const { cx, cy, wx, wy, x, y } = toTile(e.clientX, e.clientY);

    // Middle-click or Space+click pans
    if (e.button === 1 || spaceRef.current) {
      dragRef.current = { kind: 'pan', sx: cx, sy: cy, cx: camRef.current.x, cy: camRef.current.y };
      return;
    }

    const inBounds = x >= 0 && y >= 0 && x < mapW && y < mapH;

    // Right-click erases entity/terrain at tile (or removes door on edge)
    if (e.button === 2) {
      if (tool === 'door') {
        const edge = closestEdge(wx, wy, mapW, mapH);
        if (edge && doorAtEdge(quest, edge.x, edge.y, edge.d) >= 0) {
          props.onPickEdge(edge.x, edge.y, edge.d);
          return;
        }
      }
      if (inBounds) props.onTileDown(x, y, { shift: e.shiftKey, rightClick: true });
      return;
    }

    if (tool === 'door') {
      const edge = closestEdge(wx, wy, mapW, mapH);
      if (edge) props.onPickEdge(edge.x, edge.y, edge.d);
      return;
    }

    if (!inBounds) {
      props.onSelect({ kind: 'none' });
      return;
    }

    if (tool === 'eyedropper') {
      props.onEyedrop(x, y);
      return;
    }

    if (tool === 'rect') {
      dragRef.current = { kind: 'rect', x0: x, y0: y, x1: x, y1: y };
      setRectPreview({ x0: x, y0: y, x1: x, y1: y });
      return;
    }

    if (tool === 'select') {
      // Check door click first if very close to edge
      const edge = closestEdge(wx, wy, mapW, mapH);
      if (edge) {
        const fx = wx - edge.x;
        const fy = wy - edge.y;
        const dist = edge.d === 'N' ? fy : edge.d === 'S' ? 1 - fy : edge.d === 'W' ? fx : 1 - fx;
        if (dist < 0.16) {
          const di = doorAtEdge(quest, edge.x, edge.y, edge.d);
          if (di >= 0) {
            props.onSelect({ kind: 'door', index: di });
            return;
          }
        }
      }
      const hit = entityAtTile(quest, x, y);
      if (hit.kind === 'tile' && e.shiftKey && isRoomChar(quest.map[y][x])) {
        props.onSelect({ kind: 'room', letter: quest.map[y][x] });
        return;
      }
      props.onSelect(hit);
      if (
        hit.kind === 'monster' ||
        hit.kind === 'chest' ||
        hit.kind === 'furniture' ||
        hit.kind === 'trap' ||
        hit.kind === 'prop' ||
        hit.kind === 'key' ||
        hit.kind === 'start' ||
        hit.kind === 'exit' ||
        hit.kind === 'companion'
      ) {
        dragRef.current = { kind: 'move', sel: hit, lastX: x, lastY: y };
      }
      return;
    }

    if (tool === 'paint' || tool === 'terrain' || tool === 'erase') {
      const ck = `${tool}:${Date.now()}`;
      dragRef.current = { kind: 'paint', coalesceKey: ck, lastX: x, lastY: y };
      props.onTileDown(x, y, { shift: e.shiftKey, rightClick: false, coalesceKey: ck });
      return;
    }

    props.onTileDown(x, y, { shift: e.shiftKey, rightClick: false });
  };

  const onPointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const { cx, cy, wx, wy, x, y } = toTile(e.clientX, e.clientY);
    setHover({ x, y, wx, wy });
    const d = dragRef.current;
    if (!d) return;
    if (d.kind === 'pan') {
      camRef.current = {
        ...camRef.current,
        x: d.cx - (cx - d.sx) / camRef.current.zoom,
        y: d.cy - (cy - d.sy) / camRef.current.zoom,
      };
      drawRef.current();
    } else if (d.kind === 'rect') {
      const rx = Math.max(0, Math.min(mapW - 1, x));
      const ry = Math.max(0, Math.min(mapH - 1, y));
      if (rx !== d.x1 || ry !== d.y1) {
        d.x1 = rx;
        d.y1 = ry;
        setRectPreview({ x0: d.x0, y0: d.y0, x1: rx, y1: ry });
      }
    } else if (d.kind === 'paint') {
      if (x >= 0 && y >= 0 && x < mapW && y < mapH && (x !== d.lastX || y !== d.lastY)) {
        d.lastX = x;
        d.lastY = y;
        props.onTileDrag(x, y, { coalesceKey: d.coalesceKey });
      }
    } else if (d.kind === 'move') {
      if (x >= 0 && y >= 0 && x < mapW && y < mapH && (x !== d.lastX || y !== d.lastY)) {
        d.lastX = x;
        d.lastY = y;
        props.onMoveEntity(d.sel, x, y);
      }
    }
  };

  const onPointerUp = () => {
    const d = dragRef.current;
    dragRef.current = null;
    if (d?.kind === 'rect') {
      setRectPreview(null);
      props.onRectCommit(d.x0, d.y0, d.x1, d.y1);
    } else if (d?.kind === 'paint' || d?.kind === 'move') {
      props.onStrokeEnd();
    }
  };

  const onWheel = (e: React.WheelEvent<HTMLCanvasElement>) => {
    e.preventDefault();
    const { cx, cy } = toTile(e.clientX, e.clientY);
    const cam = camRef.current;
    if (e.ctrlKey || e.metaKey || Math.abs(e.deltaX) < 1) {
      const factor = Math.exp(-e.deltaY * 0.0018);
      const nextZoom = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, cam.zoom * factor));
      const before = screenToWorld(cx, cy, cam, sizeRef.current.w, sizeRef.current.h);
      cam.zoom = nextZoom;
      cam.x = before.wx - (cx - sizeRef.current.w / 2) / nextZoom;
      cam.y = before.wy - (cy - sizeRef.current.h / 2) / nextZoom;
      setZoomPct(Math.round((nextZoom / 38) * 100));
    } else {
      cam.x += e.deltaX / cam.zoom;
      cam.y += e.deltaY / cam.zoom;
    }
    drawRef.current();
  };

  const zoomStep = (factor: number) => {
    const cam = camRef.current;
    cam.zoom = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, cam.zoom * factor));
    setZoomPct(Math.round((cam.zoom / 38) * 100));
    drawRef.current();
  };

  const hoverTileInfo =
    hover && hover.x >= 0 && hover.y >= 0 && hover.x < mapW && hover.y < mapH
      ? (() => {
          const ch = quest.map[hover.y][hover.x];
          const label =
            ch === '#' || ch === ' '
              ? 'Rock'
              : ch === '.'
                ? 'Corridor'
                : `Room ${ch} (${quest.themes[ch] ?? 'hall'})`;
          return `(${hover.x}, ${hover.y}) · ${label}`;
        })()
      : 'Space+Drag pan · Scroll zoom';

  const layerItems: Array<[keyof LayerFlags, string]> = [
    ['rooms', 'Rooms'],
    ['terrain', 'Terrain'],
    ['furniture', 'Furniture & Pieces'],
    ['doors', 'Doors'],
    ['links', 'Wiring Links'],
    ['entities', 'Entities'],
    ['traps', 'Traps'],
    ['triggers', 'Trigger Spawns'],
    ['reachability', 'Reachability Heatmap'],
    ['grid', 'Grid'],
    ['coords', 'Coords'],
  ];

  const paintPreview = resolveChar(toolOpts.paintTarget, toolOpts.roomLetter);

  return (
    <div ref={wrapRef} className="ed-pane">
      <canvas
        ref={canvasRef}
        className="ed-pane-canvas"
        style={{ cursor: spaceRef.current ? 'grab' : tool === 'select' ? 'default' : 'crosshair' }}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerLeave={() => setHover(null)}
        onWheel={onWheel}
        onContextMenu={(e) => e.preventDefault()}
      />

      {/* Top-left floating view/zoom bar */}
      <div className="ed-float-bar">
        <button type="button" className="ed-btn ed-btn-sm ed-btn-icon" title="Zoom out" onClick={() => zoomStep(0.82)}>
          <EdIcon name="zoomOut" size={13} />
        </button>
        <span className="ed-mono" style={{ padding: '0 4px', color: 'var(--ed-text-2)', minWidth: 40, textAlign: 'center' }}>
          {zoomPct}%
        </span>
        <button type="button" className="ed-btn ed-btn-sm ed-btn-icon" title="Zoom in" onClick={() => zoomStep(1.22)}>
          <EdIcon name="zoomIn" size={13} />
        </button>
        <button type="button" className="ed-btn ed-btn-sm" title="Fit map (0)" onClick={fit}>
          <EdIcon name="fit" size={13} /> Fit
        </button>
        <button
          type="button"
          className={`ed-btn ed-btn-sm ${layers.reachability ? 'is-on' : ''}`}
          title="Toggle reachability heatmap"
          onClick={() => props.onToggleLayer('reachability')}
        >
          Reach
        </button>
        <div style={{ position: 'relative' }}>
          <button
            type="button"
            className={`ed-btn ed-btn-sm ${layersOpen ? 'is-on' : ''}`}
            onClick={() => setLayersOpen((o) => !o)}
          >
            <EdIcon name="layers" size={13} /> Layers
          </button>
          {layersOpen && (
            <div
              className="ed-card"
              style={{ position: 'absolute', top: 30, left: 0, width: 196, zIndex: 40, boxShadow: '0 12px 32px rgba(0,0,0,0.6)' }}
            >
              {layerItems.map(([k, label]) => (
                <label key={k} className="ed-check" style={{ fontSize: 11.5 }}>
                  <span>{label}</span>
                  <input type="checkbox" checked={layers[k]} onChange={() => props.onToggleLayer(k)} />
                </label>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Bottom status pills */}
      <div className="ed-status-pill">
        <span>{tool === 'paint' || tool === 'rect' || tool === 'fill' ? `Brush: ${paintPreview}` : hoverTileInfo}</span>
        {(tool === 'paint' || tool === 'rect' || tool === 'fill') && hover && hover.x >= 0 && hover.y >= 0 && hover.x < mapW && hover.y < mapH ? (
          <span style={{ color: 'var(--ed-brass)' }}>{hoverTileInfo}</span>
        ) : null}
      </div>
      <div className="ed-status-pill ed-status-pill-right">
        <span>
          {mapW}×{mapH}
        </span>
        <span>·</span>
        <span>{quest.monsters.length} foes</span>
        <span>·</span>
        <span>{quest.doors.length} doors</span>
      </div>
    </div>
  );
}
