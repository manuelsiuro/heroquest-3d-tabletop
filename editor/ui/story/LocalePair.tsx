// One text in both languages.

import type { LocaleText } from '../../../src/scenario/pack';
import { frenchFixed, hasFrenchTypographyIssue } from '../../core/validate';
import { EdIcon } from '../icons';

interface LocalePairProps {
  label: string;
  /** A word beside the label ("unused"). */
  note?: string;
  value: LocaleText;
  /** What is shown when it is empty. */
  hints?: LocaleText;
  multiline?: boolean;
  onChange(v: LocaleText): void;
  onDelete?(): void;
}

export function LocalePair({ label, note, value, hints, multiline, onChange, onDelete }: LocalePairProps) {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 4 }}>
        <span className="ed-label" style={{ overflowWrap: 'anywhere' }}>
          {label}
          {note && <span className="ed-badge ed-badge-warn" style={{ marginLeft: 6 }}>{note}</span>}
        </span>
        <div style={{ display: 'flex', gap: 4 }}>
          {hasFrenchTypographyIssue(value.fr) && (
            <button type="button" className="ed-btn ed-btn-sm" onClick={() => onChange(frenchFixed(value))}>
              Fix FR
            </button>
          )}
          {onDelete && (
            <button type="button" className="ed-btn ed-btn-ghost ed-btn-sm ed-btn-icon" aria-label={`Delete key ${label}`} onClick={onDelete}>
              <EdIcon name="trash" size={11} />
            </button>
          )}
        </div>
      </div>
      {(['en', 'fr'] as const).map((lang) => {
        const placeholder = hints?.[lang] || (lang === 'en' ? 'English…' : 'Français…');
        const name = `${label} (${lang.toUpperCase()})`;
        return multiline ? (
          <textarea key={lang} className="ed-textarea" lang={lang} aria-label={name} placeholder={placeholder} value={value[lang]} onChange={(e) => onChange({ ...value, [lang]: e.target.value })} />
        ) : (
          <input key={lang} className="ed-input" lang={lang} aria-label={name} placeholder={placeholder} value={value[lang]} onChange={(e) => onChange({ ...value, [lang]: e.target.value })} />
        );
      })}
    </div>
  );
}
