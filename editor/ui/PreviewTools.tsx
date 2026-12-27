// The buttons under the model preview: what the piece on show can do, and quick settings of its tool.

import type { ReactNode } from 'react';
import { ELITE_TRAITS, KEY_COLORS, type DoorState, type KeyColor } from '../../src/engine/types';
import type { RigAnim } from '../../src/render/types';
import type { ToolOptions } from '../core/types';
import { isOpenAir, type PreviewSpec } from '../runtime/previewCatalog';
import { EdIcon } from './icons';
import { turnFurniture } from './ObjectPalettes';
import type { ModelPreview } from './useModelPreview';

const RUNE_COLORS = ['#6fd3ff', '#c88cff', '#7dffb2', '#ffd36a'] as const;
const HINTS = ['none', 'cracks', 'draught'] as const;
const AURAS = [null, ...ELITE_TRAITS] as const;
/** Clips by the name on their button. */
const FIGHT_CLIPS: ReadonlyArray<[string, RigAnim]> = [['Atk', 'attack'], ['Shoot', 'shoot'], ['Cast', 'cast'], ['Hit', 'hit']];

const next = <T,>(list: readonly T[], now: T): T => list[(list.indexOf(now) + 1) % list.length];

/** The preview's rune door as a game would hold it: a door takes its colour with its state. */
const SEALED: DoorState = { id: 'preview', x: 0, y: 0, d: 2, secret: false, open: false, found: true, portcullis: false };

function Tool({ on, onClick, children }: { on?: boolean; onClick(): void; children: ReactNode }) {
  return (
    <button type="button" className={`ed-btn ed-btn-sm ${on ? 'is-on' : ''}`} onClick={onClick}>
      {children}
    </button>
  );
}

interface PreviewToolsProps {
  spec: PreviewSpec;
  opts: ToolOptions;
  onOpts(patch: Partial<ToolOptions>): void;
  model: ModelPreview;
}

export function PreviewTools({ spec, opts, onOpts, model }: PreviewToolsProps) {
  const { look, setLook, handled } = model;

  /** A button for the model's two-state part; `work` moves the part. */
  const toggle = (label: ReactNode, work: (on: boolean) => void) => (
    <Tool
      on={handled.on}
      onClick={() => {
        model.handle({ on: !handled.on });
        work(!handled.on);
      }}
    >
      {label}
    </Tool>
  );
  const openClose = (part: 'door' | 'chest', close = 'Close', open = 'Open') => toggle(handled.on ? close : open, (on) => model.built()?.[part]?.setOpen(on));
  const reset = <Tool onClick={model.rebuild}>Reset</Tool>;

  const walk = (
    <Tool
      on={handled.walking}
      onClick={() => {
        model.handle({ walking: !handled.walking });
        model.built()?.rig?.setMoving(!handled.walking);
      }}
    >
      Walk
    </Tool>
  );
  const clip = (label: string, anim: RigAnim) => (
    <Tool key={anim} onClick={() => model.built()?.rig?.play(anim)}>
      {label}
    </Tool>
  );
  const ring = (strength: 1 | 2) => (
    <Tool
      on={handled.ring}
      onClick={() => {
        model.handle({ ring: !handled.ring });
        model.built()?.rig?.setHighlight(handled.ring ? 0 : strength);
      }}
    >
      Ring
    </Tool>
  );

  const views = (
    <>
      <Tool onClick={() => model.frame('iso')}>Iso</Tool>
      <Tool onClick={() => model.frame('top')}>Top</Tool>
    </>
  );
  const walls = (
    <Tool on={look.walls} onClick={() => setLook((l) => ({ ...l, walls: !l.walls }))}>
      Walls
    </Tool>
  );
  const variant = <Tool onClick={() => setLook((l) => ({ ...l, variant: (l.variant % 5) + 1 }))}>Var #{look.variant}</Tool>;
  const keyColors = (value: KeyColor, onPick: (key: KeyColor) => void) =>
    KEY_COLORS.map((kc) => (
      <Tool key={kc} on={value === kc} onClick={() => onPick(kc)}>
        {kc}
      </Tool>
    ));
  const nextRune = (paint: (color: string) => void) => () => {
    const rune = (handled.rune + 1) % RUNE_COLORS.length;
    model.handle({ rune });
    paint(RUNE_COLORS[rune]);
  };

  switch (spec.kind) {
    case 'surface':
      return (
        <>
          {spec.target !== 'rock' && !isOpenAir(spec.biome) && walls}
          {views}
        </>
      );

    case 'shape':
      return (
        <>
          {walls}
          <Tool onClick={() => onOpts({ shapeVariant: (opts.shapeVariant + 1) % 4 })}>Var {opts.shapeVariant + 1}</Tool>
          {views}
        </>
      );

    case 'door':
      switch (spec.preset) {
        case 'wood':
        case 'runeSecret':
          return openClose('door');
        case 'secret':
          return (
            <>
              {openClose('door')}
              <Tool onClick={() => setLook((l) => ({ ...l, secretHint: next(HINTS, l.secretHint) }))}>Hint: {look.secretHint}</Tool>
            </>
          );
        case 'portcullis':
          return (
            <>
              <Tool onClick={() => void model.built()?.portcullis?.raise()}>Raise</Tool>
              <Tool onClick={() => void model.built()?.portcullis?.lower()}>Lower</Tool>
            </>
          );
        case 'locked':
          return (
            <>
              <Tool onClick={() => void model.built()?.workedDoor?.unlock?.()}>Unlock</Tool>
              {openClose('door')}
              <Tool onClick={() => void model.built()?.workedDoor?.bash?.()}>Bash</Tool>
              <Tool onClick={() => void model.built()?.workedDoor?.smash?.()}>Break</Tool>
              {reset}
              {keyColors(opts.doorLock, (doorLock) => onOpts({ doorLock }))}
            </>
          );
        case 'stuck':
          return (
            <>
              <Tool onClick={() => void model.built()?.workedDoor?.bash?.()}>Bash</Tool>
              <Tool onClick={() => void model.built()?.workedDoor?.smash?.()}>Break</Tool>
              {reset}
            </>
          );
        case 'rune':
          return (
            <>
              <Tool onClick={() => void model.built()?.workedDoor?.unseal?.()}>Unseal</Tool>
              <Tool onClick={nextRune((color) => model.built()?.workedDoor?.sync(SEALED, color))}>Pair Color</Tool>
              {reset}
            </>
          );
        case 'illusory':
          return openClose('door', 'Hide', 'Reveal');
      }
      break;

    case 'monster':
      return (
        <>
          {walk}
          {FIGHT_CLIPS.map(([label, anim]) => clip(label, anim))}
          {clip('Death', 'death')}
          {reset}
          <Tool on={opts.monsterBoss} onClick={() => onOpts({ monsterBoss: !opts.monsterBoss })}>
            Boss
          </Tool>
          {ring(2)}
          <Tool on={model.aura !== null} onClick={() => model.setAura(next(AURAS, model.aura))}>
            Aura: {model.aura ?? 'none'}
          </Tool>
        </>
      );

    case 'start':
      return (
        <>
          {walk}
          {FIGHT_CLIPS.map(([label, anim]) => clip(label, anim))}
          {clip('Cheer', 'cheer')}
          {ring(1)}
          {reset}
        </>
      );

    case 'companion':
      return (
        <>
          <Tool on={look.npc === 'companion'} onClick={() => setLook((l) => ({ ...l, npc: 'companion' }))}>
            Odo
          </Tool>
          <Tool on={look.npc === 'captive'} onClick={() => setLook((l) => ({ ...l, npc: 'captive' }))}>
            Captive
          </Tool>
          {walk}
          {clip('Cheer', 'cheer')}
        </>
      );

    case 'folk':
      return (
        <>
          {walk}
          {clip('Cheer', 'cheer')}
        </>
      );

    case 'scenery':
      return variant;

    case 'chest':
      return (
        <>
          {openClose('chest')}
          {!spec.chestKind && (
            <Tool on={look.relicGlow} onClick={() => setLook((l) => ({ ...l, relicGlow: !l.relicGlow }))}>
              Relic Glow
            </Tool>
          )}
        </>
      );

    case 'furniture':
      return (
        <>
          <Tool onClick={() => onOpts(turnFurniture(opts))}>
            <EdIcon name="rotate" size={11} /> {opts.furnitureRot * 90}°
          </Tool>
          {variant}
          {([[1, 1], [2, 1], [2, 2]] as const).map(([w, h]) => (
            <Tool key={`${w}x${h}`} on={opts.furnitureW === w && opts.furnitureH === h} onClick={() => onOpts({ furnitureW: w, furnitureH: h })}>
              {w}×{h}
            </Tool>
          ))}
        </>
      );

    case 'prop':
      return spec.type === 'ward_altar' ? (
        toggle(handled.on ? 'Unseal' : 'Seal Altar', (on) => model.built()?.altar?.setSealed(on))
      ) : (
        <>
          <Tool onClick={() => void model.built()?.shrine?.pray()}>Pray</Tool>
          {reset}
        </>
      );

    case 'piece':
      switch (spec.type) {
        case 'barrel':
          return (
            <>
              {toggle('Fuse', (on) => model.built()?.barrel?.setLit(on))}
              <Tool onClick={() => void model.built()?.barrel?.explode()}>Explode</Tool>
              <Tool
                onClick={() => {
                  model.handle({ on: false });
                  model.built()?.barrel?.reset();
                }}
              >
                Reset
              </Tool>
            </>
          );
        case 'chandelier':
          return (
            <>
              <Tool onClick={() => void model.built()?.chandelier?.fall()}>Fall</Tool>
              <Tool onClick={() => model.built()?.chandelier?.reset()}>Reset</Tool>
            </>
          );
        case 'lever':
          return toggle(handled.on ? 'Push Back' : 'Pull Lever', (on) => void model.built()?.lever?.pull(on));
        case 'statue':
          // To one side, then back
          return (
            <Tool
              onClick={() => {
                model.handle({ on: !handled.on });
                void model.built()?.statue?.slide(handled.on ? -0.45 : 0.45, 0);
              }}
            >
              Slide
            </Tool>
          );
        case 'bridge':
          return (
            <>
              <Tool onClick={() => void model.built()?.bridge?.cut()}>Cut Rope</Tool>
              <Tool onClick={() => model.built()?.bridge?.reset()}>Reset</Tool>
            </>
          );
        case 'runestone':
          return (
            <>
              <Tool onClick={() => void model.built()?.sw?.work()}>Touch</Tool>
              <Tool onClick={nextRune((color) => model.built()?.sw?.setColor(color))}>Color</Tool>
            </>
          );
        case 'sconce':
          return (
            <>
              {toggle('Found', (on) => model.built()?.sw?.setColor(on ? 'found' : ''))}
              <Tool onClick={() => void model.built()?.sw?.work()}>Pull</Tool>
            </>
          );
      }
      break;

    case 'terrain':
      return ([1, 2, 3] as const).map((sz) => (
        <Tool key={sz} on={opts.brushSize === sz} onClick={() => onOpts({ brushSize: sz })}>
          {sz}×{sz}
        </Tool>
      ));

    case 'key':
      return keyColors(opts.keyColor, (keyColor) => onOpts({ keyColor }));

    case 'exit':
      return views;

    case 'trap':
      return <Tool onClick={model.rebuild}>Reset View</Tool>;

    case 'trader':
      return null;
  }
}
