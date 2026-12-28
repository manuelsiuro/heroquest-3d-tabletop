// The model preview at the top of the left tool column: the game's own 3D asset for the tool in
// hand or the object selected, on a turntable, with buttons to work it.

import { useState } from 'react';
import type { Quality } from '../../src/render/types';
import type { ToolOptions } from '../core/types';
import type { PreviewSpec } from '../runtime/previewCatalog';
import { EdIcon, type EdIconName } from './icons';
import { PreviewTools } from './PreviewTools';
import { useModelPreview } from './useModelPreview';

interface ModelPreview3DProps {
  spec: PreviewSpec;
  opts: ToolOptions;
  quality: Quality;
  /** Incremented whenever Viewport3D or PlaytestModal disposes shared model/material caches. */
  cacheEpoch: number;
  onOpts(patch: Partial<ToolOptions>): void;
}

const Name = ({ spec }: { spec: PreviewSpec }) => (
  <>
    <span className="ed-preview-name">{spec.title}</span>
    <span className="ed-badge ed-badge-brass" style={{ height: '0.9375rem', fontSize: '0.5625rem', padding: '0 0.3125rem' }}>
      {spec.badge}
    </span>
  </>
);

const Control = ({ label, icon, size = 11, on, onClick }: { label: string; icon: EdIconName; size?: number; on?: boolean; onClick(): void }) => (
  <button type="button" className={`ed-preview-ctrl ${on ? 'is-on' : ''}`} title={label} aria-label={label} onClick={onClick}>
    <EdIcon name={icon} size={size} />
  </button>
);

export function ModelPreview3D({ spec, opts, quality, cacheEpoch, onOpts }: ModelPreview3DProps) {
  const [spin, setSpin] = useState(true);
  const [collapsed, setCollapsed] = useState(false);
  const [tools, setTools] = useState(false);
  const model = useModelPreview(spec, quality, cacheEpoch, { spin, paused: collapsed });

  return (
    <div className="ed-preview" aria-label={`${spec.title} 3D preview`}>
      {collapsed && (
        <div className="ed-preview-collapsed-bar">
          <Name spec={spec} />
          <span style={{ flex: 1 }} />
          <Control label="Expand 3D preview" icon="eye" onClick={() => setCollapsed(false)} />
        </div>
      )}
      <div style={{ display: collapsed ? 'none' : undefined }}>
        <div ref={model.boxRef} className="ed-preview-stage">
          <canvas ref={model.canvasRef} className="ed-preview-canvas" />
          <div className="ed-preview-hud-left">
            <Name spec={spec} />
          </div>
          <div className="ed-preview-hud-right">
            <Control label="Poses and quick settings" icon="play" on={tools} onClick={() => setTools((s) => !s)} />
            <Control label="Toggle turntable spin" icon="rotate" on={spin} onClick={() => setSpin((s) => !s)} />
            <Control label="Reset preview camera" icon="fit" onClick={() => model.frame()} />
            <Control label="Collapse 3D preview" icon="close" size={10} onClick={() => setCollapsed(true)} />
          </div>
          {model.notice && <div className="ed-preview-overlay">{model.notice}</div>}
        </div>
        {tools && (
          <div className="ed-preview-tools">
            <PreviewTools spec={spec} opts={opts} onOpts={onOpts} model={model} />
          </div>
        )}
      </div>
    </div>
  );
}
