// The developer drawer's room shapes (dev server only): the shape of the room the selected hero
// stands in, how many rooms of each shape the floor has (Look steps through them), a tint over
// every room by its shape, and the shape gallery floor (every shape in turn) to start.
import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { delveId } from '../content/delve/spec';
import { boardOfState, heroById, questOf } from '../engine/queries';
import { ROOM_SHAPES, type GameState, type RoomShape } from '../engine/types';
import { tileToWorld } from '../render/scene/tiles';
import type { World } from '../render/scene/world';
import { Btn, Row, Section } from './controls';
import type { QuestDrawer } from './sections';

/** One colour per shape, for the tint and the list. */
const SHAPE_COLORS: Record<RoomShape, string> = {
  rect: '#9a8f80',
  circle: '#4dc3ff',
  oval: '#4d8bff',
  hex: '#c77dff',
  triangle: '#ff6b6b',
  cross: '#ffc94d',
  ell: '#ff9a3d',
  ring: '#4dffb0',
  pillared: '#e8e8e8',
  octagon: '#ff6bd5',
  diamond: '#b7ff4d',
};

/** Coloured tiles over every room, by its shape (one instanced mesh per shape). */
class ShapeTint {
  private group = new THREE.Group();
  private geo = new THREE.PlaneGeometry(0.92, 0.92).rotateX(-Math.PI / 2);
  private mats: THREE.Material[] = [];

  constructor(
    private world: World,
    s: GameState,
  ) {
    this.group.name = 'dev-room-shapes';
    const q = questOf(s);
    const b = boardOfState(s);
    const byShape = new Map<RoomShape, number[]>();
    for (let r = 1; r < b.letters.length; r++) {
      const shape = q.roomShapes?.[b.letters[r]];
      if (!shape) continue;
      if (!byShape.has(shape)) byShape.set(shape, []);
      byShape.get(shape)!.push(...b.roomTiles[r]);
    }
    const m = new THREE.Matrix4();
    byShape.forEach((tiles, shape) => {
      const mat = new THREE.MeshBasicMaterial({ color: SHAPE_COLORS[shape], transparent: true, opacity: 0.35, depthWrite: false, toneMapped: false });
      this.mats.push(mat);
      const mesh = new THREE.InstancedMesh(this.geo, mat, tiles.length);
      tiles.forEach((i, n) => mesh.setMatrixAt(n, m.makeTranslation(tileToWorld(b, i % b.w, Math.floor(i / b.w)).setY(0.03))));
      mesh.frustumCulled = false;
      mesh.renderOrder = 5;
      this.group.add(mesh);
    });
    world.scene.add(this.group);
  }

  dispose() {
    this.world.scene.remove(this.group);
    this.geo.dispose();
    this.mats.forEach((mt) => mt.dispose());
  }
}

/** `d`: the quest's drawer (none between quests: only the gallery can be started). */
export function RoomsSection({ d, start }: { d: QuestDrawer | null; start(id: string): void }) {
  const [tint, setTint] = useState(false);
  const next = useRef<Partial<Record<RoomShape, number>>>({});
  const gallery = delveId({ size: 'shapes', floors: 1, floor: 0, seed: 1 });
  const world = d?.world ?? null;
  const questId = d?.s.questId;
  useEffect(() => {
    if (!world || !tint || !d) return;
    const t = new ShapeTint(world, d.s);
    return () => t.dispose();
    // the tint follows the floor, not every move
  }, [world, tint, questId]);

  const startGallery = <Btn onClick={() => start(gallery)}>Start the shape gallery</Btn>;
  if (!d)
    return (
      <Section title="Room shapes" open={false}>
        {startGallery}
      </Section>
    );
  const q = questOf(d.s);
  const shapes = q.roomShapes;
  if (!shapes)
    return (
      <Section title="Room shapes" open={false}>
        <p className="text-[0.78rem] text-[#8f8068]">A written quest: plain rooms, drawn by hand.</p>
        {startGallery}
      </Section>
    );
  const b = boardOfState(d.s);
  const h = heroById(d.s, d.sel);
  const here = h ? b.region[h.y * b.w + h.x] : -1;
  const letter = here > 0 ? b.letters[here] : '';
  const count = (sh: RoomShape) => Object.values(shapes).filter((x) => x === sh).length;
  /** The next room of a shape (each Look goes on to the next one). */
  const lookAt = (sh: RoomShape) => {
    const rooms = Object.keys(shapes).filter((ch) => shapes[ch] === sh);
    if (!rooms.length) return;
    const n = (next.current[sh] ?? 0) % rooms.length;
    next.current[sh] = n + 1;
    const r = b.letters.indexOf(rooms[n]);
    const i = b.roomTiles[r][Math.floor(b.roomTiles[r].length / 2)];
    d.look(i % b.w, Math.floor(i / b.w));
  };
  return (
    <Section title="Room shapes">
      <p className="text-[0.8rem]">
        {here > 0 ? (
          <>
            Room {letter}: <b style={{ color: SHAPE_COLORS[shapes[letter]] }}>{shapes[letter]}</b> · {q.themes[letter]} · {b.roomTiles[here].length} tiles
          </>
        ) : (
          'In a corridor'
        )}
      </p>
      <Row>
        <Btn on={tint} onClick={() => setTint((v) => !v)}>
          Tint by shape
        </Btn>
        {startGallery}
      </Row>
      <ul className="grid grid-cols-2 gap-1 text-[0.76rem]">
        {ROOM_SHAPES.map((sh) => (
          <li key={sh} className={`flex items-center gap-1.5 ${count(sh) ? '' : 'opacity-40'}`}>
            <span className="min-w-0 flex-1 truncate">
              <span style={{ color: SHAPE_COLORS[sh] }}>■</span> {sh} {count(sh)}
            </span>
            <Btn disabled={!count(sh)} onClick={() => lookAt(sh)}>
              Look
            </Btn>
          </li>
        ))}
      </ul>
    </Section>
  );
}
