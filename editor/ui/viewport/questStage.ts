// The game's own 3D world showing the quest being edited: built once, loaded again at each change of the map,
// with the camera where the author left it.

import * as THREE from 'three';
import { XRay } from '../../../src/dev/xray';
import { visibleOf } from '../../../src/engine/queries';
import { createGame, freshParty } from '../../../src/engine/state';
import type { GameState, QuestDef } from '../../../src/engine/types';
import { gameFigures, loadFigures } from '../../../src/render/models';
import { World, type CameraView } from '../../../src/render/scene/world';
import type { Quality } from '../../../src/render/types';
import type { ScenarioChapter } from '../../../src/scenario/pack';
import { asWritten } from '../../core/cast';
import { fillStarts, mapSize } from '../../core/grid';
import type { Tile } from '../../core/objects';
import { folkLabel } from '../../core/talks';
import type { Selection } from '../../core/types';
import { registerEditorQuest, type RegisteredQuest } from '../../runtime/questRegistry';
import { highlightsOf } from './highlights';
import { disposeLabels, nameLabels } from './nameLabels';
import { pickedIn } from './picked';

/** What the stage asks for the latest of, whenever it needs it. */
export interface StageHost {
  chapter: ScenarioChapter;
  /** The game to show, as its seed draws it; null for the foes as they were placed. */
  castSeed: number | null;
  selection: Selection;
  quality: Quality;
  workLight: boolean;
  showFog: boolean;
  onPickTile(sel: Selection, tile: Tile): void;
  /** What is under the pointer, in words. */
  onHover(says: string | null): void;
  onStats(stats: StageStats): void;
}

export interface StageStats {
  calls: number;
  tris: number;
  fps: number;
}

const WORK_LIGHT = 2.2;
/** The seed of the game shown when no cast is. */
const PLAIN_SEED = 7;

/** The quest as the engine takes it: four heroes, and every villager, those who only come later too. Throws when it cannot be. */
export function playable(q: QuestDef): QuestDef {
  if (!q.map[0]?.length) throw new Error('Map is empty.');
  const filled = fillStarts(q.folk?.some((f) => f.when) ? { ...q, folk: q.folk.map(({ when: _, ...f }) => f) } : q);
  if (filled.start.length < 4) throw new Error(`Place floor tiles or 4 hero start tiles to preview in 3D (${q.start.length}/4 placed).`);
  return filled;
}

export class QuestStage {
  private readonly world: World;
  private readonly workLight: THREE.HemisphereLight;
  private xray: XRay | null = null;
  private xrayOn = false;
  private labels: THREE.Group | null = null;
  private game: GameState | null = null;
  private registered: RegisteredQuest | null = null;
  /** The quest shown and its size, to keep the camera over the same place. */
  private shown: { id: string; w: number; h: number } | null = null;
  private hovered: number | null = null;
  /** Counts the loads: one that took its time gives way to the next. */
  private ticket = 0;
  private view: CameraView = 'iso';
  private frame = 0;

  constructor(canvas: HTMLCanvasElement, private host: () => StageHost) {
    const { quality, workLight } = host();
    this.world = new World(canvas, {
      quality,
      reducedMotion: false,
      shake: false,
      onPick: (p, kind) => {
        if (kind === 'hover') return this.hover(p.tile, p.door);
        const picked = pickedIn(host().chapter.quest, p, this.game);
        if (picked) host().onPickTile(picked.sel, picked.tile);
      },
    });
    this.world.controls.maxDistance = 85;
    this.workLight = new THREE.HemisphereLight('#fff1dc', '#3a3430', workLight ? WORK_LIGHT : 0);
    this.world.scene.add(this.workLight);
    this.countFrames();
  }

  dispose() {
    this.abandon();
    cancelAnimationFrame(this.frame);
    this.xray?.dispose();
    if (this.labels) disposeLabels(this.labels);
    this.registered?.dispose();
    this.world.dispose();
  }

  get loaded(): boolean {
    return this.shown !== null;
  }

  /** Says now and then how much is drawn, and how fast. */
  private countFrames() {
    const { info } = this.world.renderer;
    info.autoReset = false;
    let last = performance.now();
    let fps = 60;
    let tick = 0;
    let first = true;
    const loop = (now: number) => {
      this.frame = requestAnimationFrame(loop);
      if (document.hidden) return;
      fps += (1000 / Math.max(1, now - last) - fps) * 0.08;
      last = now;
      const { calls, triangles: tris } = info.render;
      info.reset();
      if ((calls > 0 && first) || ++tick % 20 === 0) {
        if (calls > 0) first = false;
        this.host().onStats({ calls, tris, fps: Math.round(fps) });
      }
    };
    this.frame = requestAnimationFrame(loop);
  }

  // ---------------------------------------------------------------- the quest

  /** The load under way, if any, comes to nothing. */
  abandon() {
    this.ticket++;
  }

  /** Shows the chapter with its quest made playable. False when another load took this one's place; throws when it cannot be shown. */
  async load(quest: QuestDef, resetCamera = false): Promise<boolean> {
    const ticket = ++this.ticket;
    const { chapter, castSeed } = this.host();
    const registered = registerEditorQuest({ ...chapter, quest: castSeed === null ? asWritten(quest) : quest });
    let adopted = false;
    try {
      const game = createGame(registered.quest, freshParty(), castSeed ?? PLAIN_SEED);
      await loadFigures(gameFigures(game));
      if (ticket !== this.ticket) return false;
      const [position, target] = [this.world.camera.position.clone(), this.world.controls.target.clone()];
      this.world.load(game, visibleOf(game));
      this.registered?.dispose();
      this.registered = registered;
      adopted = true;
      this.game = game;
      this.refresh();
      this.placeCamera(quest, position, target, resetCamera);
      return true;
    } catch (err) {
      if (ticket !== this.ticket) return false;
      throw err;
    } finally {
      if (!adopted) registered.dispose();
    }
  }

  /** Lays over a world just loaded what does not come with it. */
  private refresh() {
    this.setFog(this.host().showFog);
    if (this.labels) disposeLabels(this.labels);
    this.labels = null;
    this.addLabels();
    this.setXray(this.xrayOn);
  }

  private placeCamera(quest: QuestDef, position: THREE.Vector3, target: THREE.Vector3, reset: boolean) {
    const { camera, controls } = this.world;
    const { w, h } = mapSize(quest);
    const was = this.shown;
    controls.maxDistance = Math.max(40, Math.max(w, h) * 2.2);
    this.shown = { id: quest.id, w, h };
    if (reset || was?.id !== quest.id) return this.world.setView(this.view);
    // the board is centred: when the map changes size, everything on it shifts
    const shift = new THREE.Vector3((was.w - w) / 2, 0, (was.h - h) / 2);
    camera.position.copy(position).add(shift);
    controls.target.copy(target).add(shift);
    controls.update();
  }

  private addLabels() {
    const { chapter } = this.host();
    this.labels = nameLabels(chapter.quest, (id) => folkLabel(chapter, id));
    this.world.scene.add(this.labels);
  }

  /** A villager goes by another name: only the names are drawn again. */
  rename() {
    if (!this.labels) return;
    disposeLabels(this.labels);
    this.addLabels();
  }

  // ---------------------------------------------------------------- how it is shown

  setQuality(q: Quality) {
    this.world.setQuality(q);
  }

  setWorkLight(on: boolean) {
    this.workLight.intensity = on ? WORK_LIGHT : 0;
  }

  setFog(on: boolean) {
    this.world.setReveal(!on);
  }

  setXray(on: boolean) {
    this.xrayOn = on;
    if (!on) {
      this.xray?.dispose();
      this.xray = null;
      return;
    }
    this.xray ??= new XRay(this.world);
    if (this.game) this.xray.update(this.game);
  }

  highlight() {
    const { chapter, selection } = this.host();
    if (this.loaded) this.world.setHighlights(highlightsOf(chapter.quest, selection, this.hovered));
  }

  private hover(tile: number | null, door: string | null) {
    const { w } = mapSize(this.host().chapter.quest);
    if (!w || tile === this.hovered) return;
    this.hovered = tile;
    this.host().onHover(tile === null ? null : `${door ? `${door} · ` : ''}${tile % w},${Math.floor(tile / w)}`);
    this.highlight();
  }

  // ---------------------------------------------------------------- the camera

  setView(v: CameraView) {
    this.view = v;
    this.world.setView(v);
  }

  focusTile(x: number, y: number) {
    this.world.focus(x, y, false);
  }

  focusStart() {
    const [start] = this.host().chapter.quest.start;
    if (!start) return;
    this.world.focus(...start, true);
    this.world.setView(this.view);
  }

  /** From above and far enough to see it all. */
  wholeMap() {
    const { w, h } = mapSize(this.host().chapter.quest);
    if (!w || !h) return;
    const { camera, controls } = this.world;
    this.world.focus((w - 1) / 2, (h - 1) / 2, true);
    const fit = Math.max(h, w / Math.max(0.5, camera.aspect)) / 2 / Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2);
    const distance = fit * 1.1;
    controls.maxDistance = Math.max(controls.maxDistance, distance + 6);
    camera.position.copy(controls.target).add(new THREE.Vector3().setFromSpherical(new THREE.Spherical(distance, 0.34, 0)));
    controls.update();
  }
}
