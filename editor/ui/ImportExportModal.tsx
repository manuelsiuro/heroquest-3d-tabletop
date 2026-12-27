// The scenario or the chapter as files (JSON, TypeScript, texts, a drawn map), and a scenario read back.

import { useRef, useState } from 'react';
import type { ScenarioChapter, ScenarioPack } from '../../src/scenario/pack';
import { parseScenario } from '../../src/scenario/parseScenario';
import { exportAsciiOverview, exportI18nSnippets, exportQuestTs, serializeScenario } from '../core/codec';
import { Dialog } from './Dialog';
import { downloadText } from './download';
import { EdIcon } from './icons';

type Tab = 'ts' | 'i18n' | 'json' | 'ascii' | 'import';
const TABS: ReadonlyArray<[Tab, string]> = [
  ['ts', 'Quest .ts'],
  ['i18n', 'i18n EN / FR'],
  ['json', 'Scenario JSON'],
  ['ascii', 'ASCII Map'],
  ['import', 'Import JSON'],
];

function exported(tab: Tab, pack: ScenarioPack, chapter: ScenarioChapter): string {
  switch (tab) {
    case 'ts':
      return exportQuestTs(chapter);
    case 'i18n': {
      const { en, fr } = exportI18nSnippets(chapter);
      return `${en}\n${fr}`;
    }
    case 'json':
      return serializeScenario(pack);
    case 'ascii':
      return exportAsciiOverview(chapter.quest);
    case 'import':
      return '';
  }
}

export function ImportExportModal({
  pack,
  chapter,
  onImportPack,
  onToast,
  onClose,
}: {
  pack: ScenarioPack;
  chapter: ScenarioChapter;
  onImportPack(next: ScenarioPack): void;
  onToast(msg: string): void;
  onClose(): void;
}) {
  const [tab, setTab] = useState<Tab>('json');
  const [importText, setImportText] = useState('');
  const [importErr, setImportErr] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const content = exported(tab, pack, chapter);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(content);
      onToast('Copied to clipboard');
    } catch {
      onToast('Clipboard unavailable — select text manually');
    }
  };

  const download = () => {
    const ext = tab === 'ts' ? 'ts' : tab === 'json' ? 'json' : 'txt';
    const name = tab === 'json' ? `${pack.id}.scenario.json` : `${chapter.quest.id}.${ext}`;
    downloadText(name, content);
    onToast(`Downloaded ${name}`);
  };

  const doImport = (raw: string) => {
    const res = parseScenario(raw);
    if (res.error || !res.pack) {
      setImportErr(res.error ?? 'Failed to import.');
      return;
    }
    onImportPack(res.pack);
    const left = res.ignored ?? [];
    onToast(left.length ? `Imported "${res.pack.title.en}" without what the editor does not know: ${left.slice(0, 3).join('; ')}${left.length > 3 ? ` and ${left.length - 3} more` : ''}` : `Imported "${res.pack.title.en}"`);
    onClose();
  };

  return (
    <Dialog
      title="Import / Export"
      wide
      onClose={onClose}
      footer={
        tab === 'import' ? (
          <>
            <button type="button" className="ed-btn" onClick={() => fileRef.current?.click()}>
              Load JSON File…
            </button>
            <input
              ref={fileRef}
              type="file"
              accept=".json,application/json"
              hidden
              onChange={(e) => {
                const f = e.target.files?.[0];
                e.target.value = '';
                if (!f) return;
                setImportErr(null);
                void f.text().then(setImportText);
              }}
            />
            <button type="button" className="ed-btn ed-btn-primary" disabled={!importText.trim()} onClick={() => doImport(importText)}>
              Import Scenario
            </button>
          </>
        ) : (
          <>
            <button type="button" className="ed-btn" onClick={() => void copy()}>
              <EdIcon name="copy" size={13} /> Copy
            </button>
            <button type="button" className="ed-btn ed-btn-primary" onClick={download}>
              <EdIcon name="download" size={13} /> Download File
            </button>
          </>
        )
      }
    >
      <div className="ed-segmented" style={{ alignSelf: 'flex-start' }}>
        {TABS.map(([k, label]) => (
          <button key={k} type="button" className={tab === k ? 'is-active' : ''} onClick={() => setTab(k)}>
            {label}
          </button>
        ))}
      </div>

      {tab !== 'import' ? (
        <pre className="ed-code">{content}</pre>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          <div style={{ fontSize: '0.75rem', color: 'var(--ed-text-2)' }}>
            Paste a ScenarioPack (v1) JSON or a standalone QuestDef JSON to load it into the editor.
          </div>
          <textarea
            className="ed-textarea ed-mono"
            style={{ minHeight: '17.5rem' }}
            placeholder='{ "version": 1, "id": "my_pack", ... }'
            value={importText}
            onChange={(e) => {
              setImportText(e.target.value);
              setImportErr(null);
            }}
          />
          {importErr && <div className="ed-badge ed-badge-fail">{importErr}</div>}
        </div>
      )}
    </Dialog>
  );
}
