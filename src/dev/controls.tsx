// The small controls of the developer drawer (English only: players never see it).
import type { ReactNode } from 'react';
import { ITEMS } from '../content/items';
import type { GearSlot } from '../engine/campaign';
import * as dev from '../engine/devOps';
import { GameState, HeroClass, ItemId, TRINKETS, TrinketId } from '../engine/types';
import { t } from '../i18n';

const SLOTS: Array<[GearSlot, string]> = [
  ['weapon', 'Weapon'],
  ['helm', 'Helm'],
  ['shield', 'Shield'],
  ['body', 'Body'],
];

export function Btn(props: { onClick(): void; children: ReactNode; on?: boolean; disabled?: boolean; danger?: boolean; title?: string }) {
  return (
    <button
      className={`f-btn !min-h-8 !px-2.5 !py-1 !text-[0.72rem] !tracking-[0.04em] ${props.danger ? '!text-[#ff9a8a]' : ''}`}
      aria-pressed={props.on === undefined ? undefined : props.on}
      disabled={props.disabled}
      title={props.title}
      onClick={props.onClick}
    >
      {props.children}
    </button>
  );
}

export function Section(props: { title: string; children: ReactNode; open?: boolean }) {
  return (
    <details open={props.open ?? true} className="border-t border-[#3a3029] py-2">
      <summary className="f-kicker cursor-pointer py-1 select-none">{props.title}</summary>
      <div className="flex flex-col gap-2 pt-1">{props.children}</div>
    </details>
  );
}

export const Row = (props: { label?: ReactNode; children: ReactNode }) => (
  <div className="flex flex-wrap items-center gap-1.5">
    {props.label != null && <span className="min-w-[5.5rem] text-[0.8rem] text-[#cdbb98]">{props.label}</span>}
    {props.children}
  </div>
);

export const heroName = (c: HeroClass) => t(`hero.${c}.name`);
export const selectCls = 'f-socket min-w-0 flex-1 bg-[#15110e] px-2 py-1 text-[0.82rem] text-[#f6e2bb]';

/** The trinket a hero wears: '' for none. */
export function TrinketSelect(props: { value?: TrinketId; onChange(id: TrinketId | null): void }) {
  return (
    <select className={selectCls} value={props.value ?? ''} onChange={(e) => props.onChange((e.target.value || null) as TrinketId | null)} aria-label="Trinket">
      <option value="">none</option>
      {TRINKETS.map((id) => (
        <option key={id} value={id}>
          {t(`item.${id}.name`)}
        </option>
      ))}
    </select>
  );
}
export const itemName = (id: ItemId) => t(`item.${id}.name`);
export const narrow = () => window.innerWidth < 760;

export function SeedInput(props: { value: string; onChange(v: string): void; label?: string; narrow?: boolean }) {
  return (
    <input
      className={`f-socket bg-transparent px-2 py-1 text-[0.85rem] text-[#f6e2bb] ${props.narrow ? 'w-12' : 'w-24'}`}
      inputMode="numeric"
      value={props.value}
      onChange={(e) => props.onChange(e.target.value.replace(/[^0-9]/g, ''))}
      aria-label={props.label ?? 'Seed'}
    />
  );
}

export function GearRows(props: { cls: HeroClass; worn: GameState['heroes'][number]['equipment']; onEquip(i: ItemId): void; onRemove(s: GearSlot): void }) {
  const allowed = dev.allowedGear(props.cls);
  const current = (slot: GearSlot): ItemId | '' => {
    const e = props.worn;
    if (slot === 'weapon') return e.weapon ?? '';
    // helm and shield are worn as flags, each slot has one item: a second shield needs equipment.shield to name it
    if (slot === 'helm') return e.helm ? 'helm' : '';
    if (slot === 'shield') return e.shield ? 'buckler' : '';
    return e.body ?? '';
  };
  return (
    <>
      {SLOTS.map(([slot, label]) => {
        const options = allowed.filter((id) => ITEMS[id].slot === slot);
        if (!options.length) return null;
        return (
          <Row key={slot} label={label}>
            <select
              className={selectCls}
              value={current(slot)}
              onChange={(e) => (e.target.value ? props.onEquip(e.target.value as ItemId) : props.onRemove(slot))}
              aria-label={label}
            >
              <option value="">none</option>
              {options.map((id) => (
                <option key={id} value={id}>
                  {itemName(id)}
                </option>
              ))}
            </select>
          </Row>
        );
      })}
    </>
  );
}
