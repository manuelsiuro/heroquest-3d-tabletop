// The developer drawer's treasure section: give any item, valuable or trinket,
// spawn a chest of each kind next to the hero, open every chest, and roll a loot table many times.
import { useEffect, useState } from 'react';
import { CONSUMABLES } from '../content/items';
import { VALUABLE_GOLD } from '../content/chests';
import { questDepth } from '../content/depth';
import { questById } from '../content/quests';
import { TROPHY_IDS } from '../content/trophies';
import { rollLootTable } from '../content/delve/loot';
import * as dev from '../engine/devOps';
import { CHEST_KINDS, ChestKind, ConsumableId, ItemId, TRINKETS, TrinketId, VALUABLES, ValuableId } from '../engine/types';
import { t } from '../i18n';
import { partName } from '../ui/orders/parts';
import { Btn, heroName, itemName, Row, Section, SeedInput, selectCls } from './controls';
import type { QuestDrawer } from './sections';

type Gift = `item:${ConsumableId}` | `valuable:${ValuableId}` | `trinket:${TrinketId}`;

/** The developer tool's names for the chest kinds (it speaks English only). */
const KIND_LABEL: Record<ChestKind, string> = {
  small: 'small chest',
  ornate: 'ornate chest',
  strongbox: 'strongbox',
  trapped: 'trapped chest',
  pile: 'loot heap',
  rack: 'weapon rack',
};

export function LootSection({ d }: { d: QuestDrawer }) {
  const { s, sel, busy, cheat, look } = d;
  const [gift, setGift] = useState<Gift>('item:poultice');
  const [kind, setKind] = useState<ChestKind | 'drop'>('ornate');
  const [depth, setDepth] = useState(String(questDepth(questById(s.questId))));
  // the depth field starts at the floor's own, again on each new floor (Descend)
  useEffect(() => setDepth(String(questDepth(questById(s.questId)))), [s.questId]);
  const [times, setTimes] = useState('100');
  const [roll, setRoll] = useState<string[] | null>(null);
  const h = s.heroes.find((x) => x.id === sel);

  const give = () => {
    const [what, id] = gift.split(':') as ['item' | 'valuable' | 'trinket', string];
    if (what === 'item') void cheat(dev.giveConsumable(sel, id as ConsumableId, 1));
    else if (what === 'valuable') void cheat(dev.giveValuable(sel, id as ValuableId));
    else void cheat(dev.giveTrinket(sel, id as TrinketId));
  };
  const rollTable = () => {
    const n = Math.max(1, Math.min(10000, Number(times) || 1));
    const r = rollLootTable(kind, Math.max(0, Number(depth) || 0), n);
    const list = (o: Partial<Record<string, number>>, name: (id: string) => string) =>
      Object.entries(o)
        .sort((a, b) => (b[1] ?? 0) - (a[1] ?? 0))
        .map(([id, c]) => `${name(id)} ×${c}`)
        .join(', ') || 'none';
    setRoll([
      `${n} × ${kind} at depth ${depth}`,
      ...(kind === 'drop' ? [] : [`gold ${r.gold} (${Math.round(r.gold / n)} each) · traps ${r.traps} · trinket offers ${r.trinkets}`]),
      `items: ${list(r.items, (id) => itemName(id as ItemId))}`,
      ...(kind === 'drop' ? [] : [`valuables: ${list(r.valuables, (id) => t(`valuable.${id}.name`))}`]),
    ]);
  };

  return (
    <Section title="Treasure" open={false}>
      <Row label="Give">
        <select className={selectCls} value={gift} onChange={(e) => setGift(e.target.value as Gift)} aria-label="What to give">
          <optgroup label="Belt items">
            {CONSUMABLES.map((id) => (
              <option key={id} value={`item:${id}`}>
                {itemName(id)}
              </option>
            ))}
          </optgroup>
          <optgroup label="Valuables">
            {VALUABLES.map((id) => (
              <option key={id} value={`valuable:${id}`}>
                {t(`valuable.${id}.name`)} ({VALUABLE_GOLD[id]} gold)
              </option>
            ))}
          </optgroup>
          <optgroup label="Trinkets (worn)">
            {TRINKETS.map((id) => (
              <option key={id} value={`trinket:${id}`}>
                {t(`item.${id}.name`)}
              </option>
            ))}
          </optgroup>
        </select>
        <Btn disabled={busy} onClick={give}>
          To {heroName(sel)}
        </Btn>
      </Row>
      {h?.valuables && h.valuables.length > 0 && <p className="text-[0.74rem] text-[#a8977a]">Carrying: {h.valuables.map((v) => t(`valuable.${v}.name`)).join(', ')}</p>}
      <Row>
        <Btn
          disabled={busy || s.phase !== 'heroes'}
          onClick={() => void cheat(dev.spawnChests(sel))}
          title="Small, ornate, strongbox, trapped, heap, rack: on free tiles near the hero"
        >
          A chest of each kind by {heroName(sel)}
        </Btn>
        <Btn disabled={busy || s.phase !== 'heroes'} onClick={() => void cheat(dev.openAllChests(sel))}>
          Open all chests
        </Btn>
      </Row>
      <Row label="Trophy">
        {TROPHY_IDS.map((id) => (
          <Btn key={id} disabled={busy} onClick={() => void cheat(dev.dropTrophy(sel, id))}>
            {partName(id)}
          </Btn>
        ))}
      </Row>
      <ul className="flex flex-col gap-1 text-[0.76rem]">
        {s.chests
          .filter((c) => c.kind && !c.opened)
          .map((c) => (
            <li key={c.id} className="flex items-center gap-1.5">
              <span className="min-w-0 flex-1">
                {KIND_LABEL[c.kind!]} ({c.x},{c.y}) · {c.gold} gold
                {c.valuables?.length ? ` · ${c.valuables.map((v) => t(`valuable.${v}.name`)).join(', ')}` : ''}
                {c.items.length > 0 && ` · ${c.items.map((i) => itemName(i)).join(', ')}`}
                {c.locked && ` · locked (${c.picks ?? 0} tries)`}
                {c.trap > 0 && ` · trap ${c.trap}${c.trapFound ? ' found' : ''}`}
                {c.gear && ' · gear'}
                {c.trinket && ' · trinket'}
              </span>
              <Btn onClick={() => look(c.x, c.y)}>Look</Btn>
            </li>
          ))}
      </ul>
      <p className="f-kicker !text-[0.62rem]">Roll a loot table</p>
      <Row>
        <select className={selectCls} value={kind} onChange={(e) => setKind(e.target.value as ChestKind | 'drop')} aria-label="Table">
          {CHEST_KINDS.map((k) => (
            <option key={k} value={k}>
              {KIND_LABEL[k]}
            </option>
          ))}
          <option value="drop">a foe's drop</option>
        </select>
        depth <SeedInput value={depth} onChange={setDepth} label="Depth" narrow />× <SeedInput value={times} onChange={setTimes} label="Times" narrow />
        <Btn onClick={rollTable}>Roll</Btn>
      </Row>
      {roll && (
        <ul className="text-[0.74rem] text-[#cdbb98]">
          {roll.map((line) => (
            <li key={line}>{line}</li>
          ))}
        </ul>
      )}
    </Section>
  );
}
