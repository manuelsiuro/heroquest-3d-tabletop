// The level editor and scenario studio: its bars, panels and dialogs, all drawn from one state (app/useEditor.ts).

import { AppDialogs, MapMenu } from './app/AppDialogs';
import { MapPanes } from './app/MapPanes';
import { PaneBar } from './app/PaneBar';
import { InspectorSide, ToolSide } from './app/SidePanels';
import { ElsewhereNotice, TopBar } from './app/TopBar';
import { useEditor } from './app/useEditor';

export function EditorApp() {
  const ed = useEditor();
  return (
    // typing in a field again, later, is another undo step
    <div className="ed-shell" data-pane={ed.view.pane} onFocus={ed.history.endStroke}>
      <TopBar ed={ed} />
      <ElsewhereNotice ed={ed} />
      <div className="ed-workspace">
        <ToolSide ed={ed} />
        <MapPanes ed={ed} />
        <InspectorSide ed={ed} />
      </div>
      <PaneBar ed={ed} />
      <AppDialogs ed={ed} />
      <MapMenu ed={ed} />
      {ed.toast && <div className="ed-toast" role="status">{ed.toast}</div>}
    </div>
  );
}
