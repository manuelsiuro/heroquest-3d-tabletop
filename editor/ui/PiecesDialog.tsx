// The ready pieces: those that come with the editor and the author's own, to take in hand, name and share.

import { useEffect, useRef, useState } from 'react';
import type { Fragment } from '../core/fragment';
import { mapSize } from '../core/grid';
import { allPrefabs, deletePrefab, exportPrefabs, importPrefabs, ownPrefabs, renamePrefab, savePrefab } from '../core/prefabs';
import type { Prefab } from '../core/readyPieces';
import { pieceSummary } from '../core/fragment';
import { EdIcon } from './icons';
import { Dialog } from './Dialog';
import { drawPlan } from './plan';
import { downloadText } from './download';

const STORAGE_FULL = 'Not saved: the browser’s storage is full or blocked.';

/** A small plan of a piece. */
function PiecePicture({ fragment }: { fragment: Fragment }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const c = ref.current!;
    const { w, h } = mapSize(fragment.quest);
    const dpr = Math.min(devicePixelRatio || 1, 2);
    const [cw, ch] = [c.clientWidth, c.clientHeight];
    c.width = cw * dpr;
    c.height = ch * dpr;
    const ctx = c.getContext('2d')!;
    const z = Math.min(26, (cw - 12) / w, (ch - 12) / h);
    ctx.scale(dpr, dpr);
    ctx.translate((cw - w * z) / 2, (ch - h * z) / 2);
    drawPlan(ctx, fragment.quest, z);
  }, [fragment]);
  return <canvas ref={ref} className="ed-piece-picture" aria-hidden="true" />;
}

export function PiecesDialog({ saving, onTake, onToast, onClose }: {
  /** A selection to keep: the dialog opens by asking its name. */
  saving: Fragment | null;
  onTake(f: Fragment): void;
  onToast(msg: string): void;
  onClose(): void;
}) {
  const [list, setList] = useState(allPrefabs);
  const [name, setName] = useState('');
  const [fresh, setFresh] = useState(saving);
  const [renaming, setRenaming] = useState<string | null>(null);
  const [doomed, setDoomed] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const file = useRef<HTMLInputElement>(null);
  const change = (ok: boolean, said: string) => {
    setList(allPrefabs());
    onToast(ok ? said : STORAGE_FULL);
  };
  const isOwn = (p: Prefab) => !p.id.startsWith('ready:');
  const own = list.filter(isOwn);

  const card = (p: Prefab) => (
    <div key={p.id} className="ed-piece">
      <button type="button" title={p.hint || pieceSummary(p.fragment)} onClick={() => { onClose(); onTake(p.fragment); }}>
        <PiecePicture fragment={p.fragment} />
        <b>{p.name}</b>
        <small>{p.hint || pieceSummary(p.fragment)}</small>
      </button>
      {isOwn(p) && (
        <div className="ed-piece-tools">
          {renaming === p.id ? (
            <input
              className="ed-input"
              aria-label="New name"
              autoFocus
              defaultValue={p.name}
              onBlur={(e) => {
                setRenaming(null);
                if (e.target.value.trim() && e.target.value !== p.name) change(renamePrefab(p.id, e.target.value), 'Renamed');
              }}
              onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
            />
          ) : doomed === p.id ? (
            <>
              <button type="button" className="ed-btn ed-btn-sm ed-btn-danger" onClick={() => change(deletePrefab(p.id), `Deleted “${p.name}”`)}>Delete</button>
              <button type="button" className="ed-btn ed-btn-sm" onClick={() => setDoomed(null)}>Keep</button>
            </>
          ) : (
            <>
              <button type="button" className="ed-btn ed-btn-sm ed-btn-icon" title="Rename" aria-label={`Rename ${p.name}`} onClick={() => setRenaming(p.id)}><EdIcon name="edit" size={12} /></button>
              <button type="button" className="ed-btn ed-btn-sm ed-btn-icon" title="Export" aria-label={`Export ${p.name}`} onClick={() => downloadText('map-piece.json', exportPrefabs([p]), 'application/json;charset=utf-8')}><EdIcon name="download" size={12} /></button>
              <button type="button" className="ed-btn ed-btn-sm ed-btn-icon" title="Delete" aria-label={`Delete ${p.name}`} onClick={() => setDoomed(p.id)}><EdIcon name="trash" size={12} /></button>
            </>
          )}
        </div>
      )}
    </div>
  );

  return (
    <Dialog
      title="Ready Pieces"
      wide
      onClose={onClose}
      footer={
        <>
          <button type="button" className="ed-btn" onClick={() => file.current?.click()}>Import…</button>
          <input
            ref={file}
            type="file"
            accept=".json,application/json"
            hidden
            onChange={async (e) => {
              const f = e.target.files?.[0];
              e.target.value = '';
              if (!f) return;
              const res = importPrefabs(await f.text());
              setError(res.error ?? null);
              if (res.added) change(true, `Added ${res.added} piece${res.added > 1 ? 's' : ''}`);
            }}
          />
          <button type="button" className="ed-btn" disabled={!own.length} onClick={() => downloadText('map-pieces.json', exportPrefabs(ownPrefabs()), 'application/json;charset=utf-8')}>Export Mine</button>
          <button type="button" className="ed-btn" onClick={onClose}>Close</button>
        </>
      }
    >
      {fresh && (
        <form
          className="ed-card ed-piece-new"
          onSubmit={(e) => {
            e.preventDefault();
            const ok = savePrefab(name, fresh);
            if (ok) setFresh(null);
            change(ok, `Saved “${name.trim() || 'Unnamed piece'}”`);
          }}
        >
          <PiecePicture fragment={fresh} />
          <label className="ed-field">
            <span className="ed-label">Name of the new piece ({pieceSummary(fresh)})</span>
            <input className="ed-input" autoFocus maxLength={60} value={name} onChange={(e) => setName(e.target.value)} />
          </label>
          <button type="submit" className="ed-btn ed-btn-primary">Save</button>
        </form>
      )}
      {error && <div className="ed-hint" role="alert" style={{ color: 'var(--ed-fail)' }}>{error}</div>}
      {own.length > 0 && <div className="ed-section-label">Mine</div>}
      {own.length > 0 && <div className="ed-pieces">{own.map(card)}</div>}
      <div className="ed-section-label">Built In</div>
      <div className="ed-pieces">{list.filter((p) => !isOwn(p)).map(card)}</div>
      <div className="ed-hint">Take one, then put it on the map: it brings its rooms, doors and foes, and a corridor is dug to it. To make your own, select an area, a room or some objects and save it as a piece.</div>
    </Dialog>
  );
}
