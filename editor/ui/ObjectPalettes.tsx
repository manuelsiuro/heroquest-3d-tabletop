// The tool palettes for what stands in the rooms: doors, foes, chests, furniture and the rest.

import { TRADER_IDS } from '../../src/content/traders';
import { CHEST_KINDS, KEY_COLORS, PIECE_TYPES } from '../../src/engine/types';
import { ALL_FURNITURE, ALL_PROPS, ALL_TRAPS } from '../../src/scenario/pack';
import {
  CHEST_KIND_LABELS,
  DOOR_PRESET_CATALOG,
  FURNITURE_CATALOG,
  KEY_CATALOG,
  PIECE_CATALOG,
  PROP_CATALOG,
  TERRAIN_CATALOG,
  TRADER_CATALOG,
  traderDeals,
  TRAP_CATALOG,
} from '../core/catalog';
import { furnitureLooks, presetLooks, trapLooks } from '../core/looks';
import { PAINTABLE_TERRAINS, type DoorPreset, type ToolOptions } from '../core/types';
import { EdIcon } from './icons';
import { CheckField, DoorSelect, KeySelect, LookSelect, NumberField, OptionalSelectField, TextField } from './inspector/fields';
import { BrushSize, Fold, PaletteCard, PaletteList, ScrollList, type PaletteProps } from './paletteParts';
import { MonsterPicker } from './Pickers';

/** The tool's settings after a quarter turn of the furniture (Q), whose footprint turns with it. */
export const turnFurniture = (o: ToolOptions): Partial<ToolOptions> => ({
  furnitureW: o.furnitureH,
  furnitureH: o.furnitureW,
  furnitureRot: ((o.furnitureRot + 1) % 4) as ToolOptions['furnitureRot'],
});

export function DoorPalette({ opts, onOpts }: PaletteProps) {
  return (
    <>
      <PaletteList>
        {(Object.keys(DOOR_PRESET_CATALOG) as DoorPreset[]).map((id) => {
          const d = DOOR_PRESET_CATALOG[id];
          return <PaletteCard key={id} on={opts.doorPreset === id} onClick={() => onOpts({ doorPreset: id, doorLook: '' })} color={d.color} token="D" label={d.label} meta={d.desc} />;
        })}
      </PaletteList>
      <LookSelect looks={presetLooks(opts.doorPreset)} value={opts.doorLook} onChange={(look) => onOpts({ doorLook: look ?? '' })} />
      {opts.doorPreset === 'locked' && (
        <div>
          <div className="ed-section-label">Key Color</div>
          <div className="ed-chip-grid ed-chip-grid-3">
            {KEY_COLORS.map((kc) => (
              <button key={kc} type="button" className={`ed-chip ${opts.doorLock === kc ? 'is-on' : ''}`} onClick={() => onOpts({ doorLock: kc })}>
                <span className="ed-swatch" style={{ background: KEY_CATALOG[kc].color }} />
                {kc}
              </button>
            ))}
          </div>
        </div>
      )}
      <div style={{ fontSize: '0.6875rem', color: 'var(--ed-text-3)' }}>Click an edge between two different regions to place/toggle a door.</div>
    </>
  );
}

export function MonsterPalette({ quest, opts, onOpts }: PaletteProps) {
  const bands = [...new Set(quest.monsters.flatMap((m) => (m.band ? [m.band] : [])))];
  const set = [opts.monsterBoss && 'boss', opts.monsterFixed && 'story foe', opts.monsterKey && `${opts.monsterKey} key`, opts.monsterBand && `band ${opts.monsterBand}`].filter(Boolean).join(', ');
  return (
    <>
      <MonsterPicker value={opts.monsterType} onChange={(monsterType) => onOpts({ monsterType })} />
      <Fold label="Options" set={set}>
        <CheckField label="Boss flag" checked={opts.monsterBoss} onChange={(monsterBoss) => onOpts({ monsterBoss })} />
        <CheckField
          label="Story foe (never redrawn)"
          title="A story foe is the same in every game. The others are drawn anew from the quest's habitats."
          checked={opts.monsterFixed}
          onChange={(monsterFixed) => onOpts({ monsterFixed })}
        />
        <KeySelect label="Drops Key (optional)" none="None" value={opts.monsterKey} onChange={(monsterKey) => onOpts({ monsterKey })} />
        <TextField label="Band (open ground)" value={opts.monsterBand} placeholder="none" options={bands} onChange={(monsterBand) => onOpts({ monsterBand })} />
      </Fold>
    </>
  );
}

export function ChestPalette({ opts, onOpts }: PaletteProps) {
  return (
    <>
      <NumberField label="Gold" min={0} step={10} value={opts.chestGold} onChange={(chestGold) => onOpts({ chestGold })} />
      <OptionalSelectField label="Kind" none="Plain Chest" value={opts.chestKind} options={CHEST_KINDS.map((k) => [k, CHEST_KIND_LABELS[k]])} onChange={(chestKind) => onOpts({ chestKind })} />
      <CheckField label="Always holds a find" checked={opts.chestBounty} onChange={(chestBounty) => onOpts({ chestBounty })} />
      <div className="ed-hint">Other chests may hold one, more often the richer their kind. Pick a find by hand in the inspector.</div>
    </>
  );
}

export function TraderPalette({ opts, onOpts }: PaletteProps) {
  return (
    <PaletteList>
      {TRADER_IDS.map((id) => {
        const t = TRADER_CATALOG[id];
        return <PaletteCard key={id} on={opts.traderType === id} onClick={() => onOpts({ traderType: id })} color={t.color} token={t.short} label={t.label} note={traderDeals(id)} />;
      })}
      <div className="ed-hint">The heroes walk up to a trader to buy and sell. Nobody can stand on their tile.</div>
    </PaletteList>
  );
}

export function FurniturePalette({ opts, onOpts, search, onSearch }: PaletteProps & { search: string; onSearch(text: string): void }) {
  const wanted = search.trim().toLowerCase();
  const shown = ALL_FURNITURE.filter((id) => id !== 'fixture' && (FURNITURE_CATALOG[id].label.toLowerCase().includes(wanted) || id.toLowerCase().includes(wanted)));
  return (
    <>
      <input
        type="search"
        className="ed-input"
        placeholder="Filter furniture…"
        aria-label="Filter furniture"
        value={search}
        onChange={(e) => onSearch(e.target.value)}
        style={{ minHeight: '1.625rem', fontSize: '0.6875rem' }}
      />
      <ScrollList>
        {shown.map((id) => {
          const f = FURNITURE_CATALOG[id];
          return (
            <PaletteCard
              key={id}
              on={opts.furnitureType === id}
              onClick={() => onOpts({ furnitureType: id, furnitureW: f.defaultW, furnitureH: f.defaultH, furnitureRot: 0, furnitureLook: '' })}
              color={f.color}
              token={f.short}
              label={f.label}
              meta={`${f.defaultW}×${f.defaultH}`}
            />
          );
        })}
      </ScrollList>
      <LookSelect looks={furnitureLooks({ type: opts.furnitureType, x: 0, y: 0, w: opts.furnitureW, h: opts.furnitureH, rot: opts.furnitureRot })} value={opts.furnitureLook} onChange={(look) => onOpts({ furnitureLook: look ?? '' })} />
      <div className="ed-field-row-3">
        <NumberField label="W" min={1} max={4} value={opts.furnitureW} onChange={(furnitureW) => onOpts({ furnitureW, furnitureLook: '' })} />
        <NumberField label="H" min={1} max={4} value={opts.furnitureH} onChange={(furnitureH) => onOpts({ furnitureH, furnitureLook: '' })} />
        <div className="ed-field">
          <span className="ed-label">Rot (Q)</span>
          <button type="button" className="ed-btn" style={{ height: '1.75rem' }} onClick={() => onOpts(turnFurniture(opts))}>
            <EdIcon name="rotate" size={12} /> {opts.furnitureRot * 90}°
          </button>
        </div>
      </div>
    </>
  );
}

export function TrapPalette({ opts, onOpts }: PaletteProps) {
  return (
    <>
      <PaletteList>
        {ALL_TRAPS.map((id) => {
          const t = TRAP_CATALOG[id];
          return <PaletteCard key={id} on={opts.trapType === id} onClick={() => onOpts({ trapType: id, trapLook: '' })} color={t.color} token={t.short} label={t.label} />;
        })}
      </PaletteList>
      <LookSelect looks={trapLooks(opts.trapType)} value={opts.trapLook} onChange={(look) => onOpts({ trapLook: look ?? '' })} />
    </>
  );
}

export function PropPalette({ opts, onOpts }: PaletteProps) {
  return (
    <PaletteList>
      {ALL_PROPS.map((id) => {
        const p = PROP_CATALOG[id];
        return <PaletteCard key={id} on={opts.propType === id} onClick={() => onOpts({ propType: id })} color={p.color} token={p.short} label={p.label} />;
      })}
    </PaletteList>
  );
}

export function TerrainPalette({ opts, onOpts }: PaletteProps) {
  return (
    <>
      <BrushSize opts={opts} onOpts={onOpts} />
      <PaletteList>
        {PAINTABLE_TERRAINS.map((id) => {
          const t = TERRAIN_CATALOG[id];
          return <PaletteCard key={id} on={opts.terrainType === id} onClick={() => onOpts({ terrainType: id })} color={t.stroke} token={t.short} label={t.label} meta={t.desc} />;
        })}
      </PaletteList>
      <div style={{ fontSize: '0.6875rem', color: 'var(--ed-text-3)' }}>Right-click to clear terrain on a tile.</div>
    </>
  );
}

export function PiecePalette({ quest, opts, onOpts, onNewBridge }: PaletteProps & { onNewBridge(): void }) {
  const { pieceType } = opts;
  return (
    <>
      <PaletteList>
        {PIECE_TYPES.map((id) => {
          const p = PIECE_CATALOG[id];
          return <PaletteCard key={id} on={pieceType === id} onClick={() => onOpts({ pieceType: id })} color={p.color} token={p.short} label={p.label} meta={p.desc} />;
        })}
      </PaletteList>
      {(pieceType === 'lever' || pieceType === 'runestone' || pieceType === 'sconce') && (
        <DoorSelect label="Link Door ID" none="(select door)" doors={quest.doors} value={opts.pieceDoor} onChange={(door) => onOpts({ pieceDoor: door ?? '' })} />
      )}
      {pieceType === 'sconce' && <CheckField label="Hidden sconce" checked={Boolean(opts.pieceHidden)} onChange={(pieceHidden) => onOpts({ pieceHidden })} />}
      {pieceType === 'bridge' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: '0.6875rem', color: 'var(--ed-text-3)' }}>
          <div>Select a bridge and click tiles to add/remove spans.</div>
          <button type="button" className="ed-btn ed-btn-sm" onClick={onNewBridge}>
            <EdIcon name="plus" size={11} /> Start New Bridge
          </button>
        </div>
      )}
    </>
  );
}

export function KeyPalette({ opts, onOpts }: PaletteProps) {
  return (
    <PaletteList>
      {KEY_COLORS.map((kc) => (
        <PaletteCard key={kc} on={opts.keyColor === kc} onClick={() => onOpts({ keyColor: kc })} color={KEY_CATALOG[kc].color} token="K" label={KEY_CATALOG[kc].label} />
      ))}
    </PaletteList>
  );
}

export function StartPalette({ opts, onOpts }: PaletteProps) {
  return (
    <div>
      <div className="ed-section-label">Hero Start Slot</div>
      <div className="ed-chip-grid">
        {['Sellsword (1)', 'Runesmith (2)', 'Ranger (3)', 'Arcanist (4)'].map((label, i) => (
          <button key={label} type="button" className={`ed-chip ${opts.startIndex === i ? 'is-on' : ''}`} onClick={() => onOpts({ startIndex: i as ToolOptions['startIndex'] })}>
            {label}
          </button>
        ))}
      </div>
    </div>
  );
}

export function TriggerSpawnPalette({ quest, opts, onOpts }: PaletteProps) {
  const triggers = quest.triggers ?? [];
  return (
    <>
      <OptionalSelectField
        label="Target Trigger"
        none="(choose trigger)"
        value={opts.activeTriggerId ?? undefined}
        options={triggers.map((tr) => [tr.id, tr.id])}
        onChange={(id) => onOpts({ activeTriggerId: id ?? null })}
      />
      <MonsterPicker value={opts.monsterType} onChange={(monsterType) => onOpts({ monsterType })} />
      {!triggers.length && <div style={{ fontSize: '0.6875rem', color: 'var(--ed-warn)' }}>Add a trigger in the Events tab first.</div>}
    </>
  );
}
