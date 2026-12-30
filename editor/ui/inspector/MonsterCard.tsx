// The Inspector's card for a monster.

import { MOVE_IDS, moveOf, MOVES, secondOf } from '../../../src/content/bosses';
import { bandOf, isStoryFoe } from '../../../src/engine/casting';
import { HABITAT_LABELS, MONSTER_CATALOG } from '../../core/catalog';
import { moveMonster, updateMonster } from '../../core/ops';
import { signatureText } from '../../../src/ui/creatureText';
import { MonsterSelect } from '../Pickers';
import { EdIcon } from '../icons';
import { type CardProps, CheckField, CoordRow, KeySelect, ObjectHead, OptionalNumberField, OptionalSelectField, TextField } from './fields';

/** The announced moves a boss may be given, by name. */
const MOVE_NAMES = MOVE_IDS.map((id) => [id, MOVES[id].name.en] as const);

export function MonsterCard({ q, index, edit, tools }: CardProps) {
  const m = q.monsters[index];
  if (!m) return null;
  const meta = MONSTER_CATALOG[m.type];
  const summons = m.phase2Summon ?? [];
  const own = moveOf({ ...m, move: undefined });
  const ownSecond = secondOf({ ...m, move2: undefined });
  const firstMove = moveOf(m);
  const secondMove = moveOf({ ...m, phase: 2 });
  return (
    <div className="ed-card">
      <ObjectHead title={meta.label} onDuplicate={tools.onDuplicate} onDelete={tools.onDelete} />
      <CoordRow q={q} x={m.x} y={m.y} onMove={(nx, ny) => edit((q) => moveMonster(q, index, nx, ny))} />
      <MonsterSelect
        label="Monster kind"
        value={m.type}
        onChange={(type) => edit((q) => updateMonster(q, index, { type }))}
      />
      {meta.habitat && <div className="ed-hint">Lives in: {HABITAT_LABELS[meta.habitat]}</div>}
      <CheckField label="Story foe" checked={isStoryFoe(m)} disabled={isStoryFoe(m) && !m.fixed} onChange={(on) => edit((q) => updateMonster(q, index, { fixed: on || undefined }))} />
      <div className="ed-hint">
        {isStoryFoe(m) && !m.fixed
          ? 'Always kept: a boss, a key carrier, or a foe with an ID or a name.'
          : m.fixed
            ? 'The same in every game.'
            : !q.habitats?.length
              ? 'The quest has no habitats, so every foe stays as placed. Set them in the Quest tab to redraw the others each game.'
              : bandOf(q, m) === '.'
                ? 'Alone in a corridor or on open ground (give it a band there): a game may put one of the creatures met in the rooms here instead, if it is not much harder. Tick this to keep it.'
                : m.band
                  ? 'Redrawn each game with the others of its band: creatures of the quest’s habitats may take its place, together about as hard to beat. Tick this to keep it.'
                  : 'Redrawn each game: its room may be held by creatures of the quest’s habitats, together about as hard to beat. Tick this to keep it.'}
      </div>
      <TextField
        label="Band"
        value={m.band}
        placeholder="on open ground"
        options={[...new Set(q.monsters.flatMap((o) => (o.band ? [o.band] : [])))]}
        onChange={(text) => edit((q) => updateMonster(q, index, { band: text || undefined }), `mon:${index}:band`)}
      />
      <CheckField label="Lies in wait" checked={Boolean(m.awake)} onChange={(on) => edit((q) => updateMonster(q, index, { awake: on || undefined }))} />
      <div className="ed-field-row">
        <TextField label="Unique ID" value={m.id} placeholder="auto" onChange={(text) => edit((q) => updateMonster(q, index, { id: text || undefined }), `mon:${index}:id`)} />
        <TextField label="Name Key" value={m.name} placeholder="boss.foo" options={[`boss.${q.id}.${m.id ?? m.type}`, ...new Set(q.monsters.flatMap((x) => x.name ?? []))]} onChange={(text) => edit((q) => updateMonster(q, index, { name: text || undefined }), `mon:${index}:name`)} />
      </div>
      <div className="ed-field-row-3">
        <OptionalNumberField label={`Body (${meta.stats.body})`} min={1} placeholder="def" value={m.body} onChange={(n) => edit((q) => updateMonster(q, index, { body: n }), `mon:${index}:body`)} />
        <OptionalNumberField label={`Atk (${meta.stats.atk})`} min={0} placeholder="def" value={m.atk} onChange={(n) => edit((q) => updateMonster(q, index, { atk: n }), `mon:${index}:atk`)} />
        <OptionalNumberField label={`Def (${meta.stats.def})`} min={0} placeholder="def" value={m.def} onChange={(n) => edit((q) => updateMonster(q, index, { def: n }), `mon:${index}:def`)} />
      </div>
      <CheckField label="Boss monster" checked={Boolean(m.boss)} onChange={(on) => edit((q) => updateMonster(q, index, { boss: on || undefined }))} />
      {m.boss && (
        <>
          <OptionalSelectField label="Great move" none={own ? `${own.name.en} (its own)` : '(none)'} value={m.move} options={MOVE_NAMES} onChange={(move) => edit((q) => updateMonster(q, index, { move }))} />
          <div className="ed-hint">{firstMove ? signatureText(firstMove) : 'It only walks and strikes.'}</div>
          <OptionalNumberField label="Second act at Body" min={1} placeholder="e.g. 3" value={m.phase2At} onChange={(n) => edit((q) => updateMonster(q, index, { phase2At: n }), `mon:${index}:p2`)} />
          {m.phase2At !== undefined && (
            <>
              <OptionalSelectField label="Second act’s great move" none={ownSecond ? `${MOVES[ownSecond].name.en} (its own)` : '(the same)'} value={m.move2} options={MOVE_NAMES} onChange={(move2) => edit((q) => updateMonster(q, index, { move2 }))} />
              {secondMove && <div className="ed-hint">{signatureText(secondMove)}</div>}
            </>
          )}
          {(m.phase2At !== undefined || m.lair) && (
            <>
              <div className="ed-field-row" style={{ alignItems: 'center' }}>
                <span className="ed-label">{m.lair ? `Lair: (${m.lair.join(', ')})` : 'No lair'}</span>
                <button type="button" className="ed-btn ed-btn-sm" onClick={() => tools.onPickTile((x, y) => edit((q) => updateMonster(q, index, { lair: [x, y] })))}>Pick Tile</button>
                {m.lair && <button type="button" className="ed-btn ed-btn-sm" onClick={() => edit((q) => updateMonster(q, index, { lair: undefined }))}>No Lair</button>}
              </div>
              <div className="ed-hint">Where it goes to begin its second act. {m.name ? `The text “${m.name}.lair” says so.` : 'Without a name key, nothing is said of it.'}</div>
            </>
          )}
          <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <span className="ed-label">Second act’s foes</span>
              <button
                type="button"
                className="ed-btn ed-btn-sm"
                onClick={() => edit((q) => updateMonster(q, index, { phase2Summon: [...summons, 'skeleton'] }))}
              >
                + Add
              </button>
            </div>
            {summons.map((st, si) => (
              <div key={si} style={{ display: 'flex', gap: 4, alignItems: 'center' }}>
                <MonsterSelect
                  label={`Summon ${si + 1}`}
                  value={st}
                  onChange={(type) => {
                    const next = summons.slice();
                    next[si] = type;
                    edit((q) => updateMonster(q, index, { phase2Summon: next }));
                  }}
                />
                <button
                  type="button"
                  className="ed-btn ed-btn-ghost ed-btn-sm ed-btn-icon"
                  aria-label={`Remove summon ${si + 1}`}
                  onClick={() => {
                    const next = summons.filter((_, i) => i !== si);
                    edit((q) => updateMonster(q, index, { phase2Summon: next }));
                  }}
                >
                  <EdIcon name="close" size={11} />
                </button>
              </div>
            ))}
          </div>
        </>
      )}
      <KeySelect label="Carries Key" none="(none)" value={m.key} onChange={(key) => edit((q) => updateMonster(q, index, { key }))} />
    </div>
  );
}
