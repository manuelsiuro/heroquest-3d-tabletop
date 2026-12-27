// The scenarios kept in this browser.

import { useState } from 'react';
import type { ScenarioPack } from '../../src/scenario/pack';
import { Dialog } from './Dialog';
import { EdIcon } from './icons';

export function LibraryModal({
  library,
  activeId,
  onSaveCurrent,
  onOpen,
  onDelete,
  onNew,
  onRestoreBundled,
  onClose,
}: {
  library: ScenarioPack[];
  activeId: string;
  onSaveCurrent(): void;
  onOpen(pack: ScenarioPack): void;
  onDelete(id: string): void;
  onNew(): void;
  onRestoreBundled(): void;
  onClose(): void;
}) {
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const q = search.trim().toLowerCase();
  const filtered = library.filter((p) => {
    const first = p.chapters[0]?.quest;
    return [p.title.en, p.title.fr, p.id, first?.biome, first?.objective.kind].some((s) => s?.toLowerCase().includes(q));
  });
  return (
    <Dialog
      title={`Scenario Library (${library.length})`}
      wide
      onClose={onClose}
      footer={
        <>
          <button type="button" className="ed-btn" onClick={onRestoreBundled} style={{ marginRight: 'auto' }}>
            <EdIcon name="refresh" size={13} /> Restore Starter Packs
          </button>
          <button type="button" className="ed-btn" onClick={onNew}>
            <EdIcon name="plus" size={13} /> New Pack
          </button>
          <button type="button" className="ed-btn ed-btn-primary" onClick={onSaveCurrent}>
            Save Active Pack
          </button>
        </>
      }
    >
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap' }}>
        <div style={{ fontSize: '0.75rem', color: 'var(--ed-text-2)' }}>
          Stored safely under <code>asheneditor.*</code> in your browser — never touches game saves.
        </div>
        <input
          type="search"
          className="ed-input"
          placeholder="Filter scenarios, biome, objective…"
          aria-label="Filter library scenarios"
          style={{ width: '15rem', minHeight: '1.75rem', fontSize: '0.71875rem' }}
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
      </div>
      {filtered.length === 0 ? (
        <div className="ed-card" style={{ color: 'var(--ed-text-3)', textAlign: 'center', padding: 24 }}>
          {library.length === 0
            ? 'No saved scenario packs yet. Click “Restore Starter Packs” or “Save Active Pack”.'
            : 'No scenarios match your filter.'}
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 6, maxHeight: '26.25rem', overflowY: 'auto', paddingRight: 2 }}>
          {filtered.map((p) => {
            const ch0 = p.chapters[0]?.quest;
            return (
              <div key={p.id} className="ed-card" style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10, borderColor: p.id === activeId ? 'var(--ed-accent)' : undefined }}>
                <div style={{ minWidth: 0, flex: 1 }}>
                  <div style={{ fontWeight: 700, fontSize: '0.8125rem', display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                    {ch0 && <span className="ed-badge ed-badge-brass">#{ch0.order}</span>}
                    <span>{p.title.en || p.id}</span>
                    {ch0 && <span className="ed-badge ed-badge-info">{ch0.biome}</span>}
                    {ch0 && <span className="ed-badge">{ch0.objective.kind}</span>}
                    {p.id === activeId && <span className="ed-badge ed-badge-ok">Active</span>}
                  </div>
                  {p.description.en && (
                    <div style={{ fontSize: '0.71875rem', color: 'var(--ed-text-2)', marginTop: 2, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                      {p.description.en}
                    </div>
                  )}
                  <div className="ed-mono" style={{ fontSize: '0.625rem', color: 'var(--ed-text-3)', marginTop: 2 }}>
                    {p.id} · {p.chapters.length} ch · {p.partyPreset} kit
                  </div>
                </div>
                <div style={{ display: 'flex', gap: 4, flexShrink: 0 }}>
                  {confirmDeleteId === p.id ? (
                    <>
                      <button type="button" className="ed-btn ed-btn-sm ed-btn-danger" onClick={() => { onDelete(p.id); setConfirmDeleteId(null); }}>
                        Confirm
                      </button>
                      <button type="button" className="ed-btn ed-btn-sm" onClick={() => setConfirmDeleteId(null)}>
                        Cancel
                      </button>
                    </>
                  ) : (
                    <>
                      <button type="button" className="ed-btn ed-btn-sm" onClick={() => { onOpen(p); onClose(); }}>
                        Open
                      </button>
                      <button type="button" className="ed-btn ed-btn-sm ed-btn-danger" aria-label={`Delete ${p.title.en || p.id}`} onClick={() => setConfirmDeleteId(p.id)}>
                        <EdIcon name="trash" size={12} />
                      </button>
                    </>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </Dialog>
  );
}
