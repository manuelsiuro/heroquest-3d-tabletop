// Collapsible bottom validation diagnostics drawer with jump-to-tile & Quick Fixes.

import type { EditorIssue, QuickFixId } from '../core/types';
import { EdIcon } from './icons';

interface ValidationDrawerProps {
  issues: EditorIssue[];
  open: boolean;
  onToggle(): void;
  onJump(issue: EditorIssue): void;
  onFix(fixId: QuickFixId): void;
}

export function ValidationDrawer({ issues, open, onToggle, onJump, onFix }: ValidationDrawerProps) {
  const errors = issues.filter((i) => i.severity === 'error');
  const warnings = issues.filter((i) => i.severity === 'warning');

  return (
    <section className="ed-drawer" aria-label="Validation diagnostics">
      <div className="ed-drawer-bar" onClick={onToggle} role="button" tabIndex={0} onKeyDown={(e) => e.key === 'Enter' && onToggle()}>
        <EdIcon name={open ? 'down' : 'up'} size={13} />
        <span style={{ fontWeight: 600, fontSize: 11.5, color: 'var(--ed-text-2)' }}>Validation</span>
        {errors.length === 0 ? (
          <span className="ed-badge ed-badge-ok">
            <EdIcon name="check" size={11} /> Valid Quest
          </span>
        ) : (
          <span className="ed-badge ed-badge-fail">
            <EdIcon name="error" size={11} /> {errors.length} error{errors.length === 1 ? '' : 's'}
          </span>
        )}
        {warnings.length > 0 && (
          <span className="ed-badge ed-badge-warn">
            <EdIcon name="warn" size={11} /> {warnings.length} warning{warnings.length === 1 ? '' : 's'}
          </span>
        )}
        <span style={{ flex: 1 }} />
        {!open && issues.length > 0 && (
          <span style={{ color: 'var(--ed-text-3)', fontSize: 11, maxWidth: 420, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
            {issues[0].message}
          </span>
        )}
      </div>

      {open && (
        <div className="ed-drawer-list">
          {issues.length === 0 ? (
            <div style={{ padding: '10px 8px', color: 'var(--ed-ok)', fontSize: 12 }}>
              All engine validation checks, design lint, and EN/FR typography checks passed.
            </div>
          ) : (
            issues.map((issue) => (
              <div
                key={issue.id}
                className={`ed-issue ${issue.tile || issue.selection ? 'is-clickable' : ''}`}
                onClick={() => (issue.tile || issue.selection) && onJump(issue)}
              >
                <span className={`ed-badge ${issue.severity === 'error' ? 'ed-badge-fail' : 'ed-badge-warn'}`}>
                  {issue.source}
                </span>
                <span className="ed-issue-msg">{issue.message}</span>
                {issue.tile && (
                  <span className="ed-mono" style={{ color: 'var(--ed-text-3)', fontSize: 10.5 }}>
                    ({issue.tile[0]},{issue.tile[1]})
                  </span>
                )}
                {issue.fixId && (
                  <button
                    type="button"
                    className="ed-btn ed-btn-sm"
                    onClick={(e) => {
                      e.stopPropagation();
                      onFix(issue.fixId!);
                    }}
                  >
                    {issue.fixLabel ?? 'Quick fix'}
                  </button>
                )}
              </div>
            ))
          )}
        </div>
      )}
    </section>
  );
}
