// The keys and gestures, written from the table that drives them.

import { Dialog } from './Modals';
import { COMMAND_IDS, COMMANDS, GESTURES, keyLabel, type CommandMeta } from './shortcuts';

const GROUPS: ReadonlyArray<CommandMeta['group']> = ['Tools', 'Selection', 'Edit', 'View', 'Scenario'];

export function HelpDialog({ onClose }: { onClose(): void }) {
  return (
    <Dialog title="Keys and Gestures" wide onClose={onClose}>
      <div className="ed-help">
        {GROUPS.map((group) => (
          <section key={group}>
            <h3 className="ed-section-label">{group}</h3>
            <dl>
              {COMMAND_IDS.filter((id) => COMMANDS[id].group === group && COMMANDS[id].keys).map((id) => (
                <div key={id}>
                  <dt>{COMMANDS[id].label}</dt>
                  <dd>{COMMANDS[id].keys!.map((k) => <kbd key={k}>{keyLabel(k)}</kbd>)}</dd>
                </div>
              ))}
            </dl>
          </section>
        ))}
        <section>
          <h3 className="ed-section-label">On the Map</h3>
          <dl>
            {GESTURES.map(([how, what]) => (
              <div key={how}>
                <dt>{what}</dt>
                <dd><kbd>{how}</kbd></dd>
              </div>
            ))}
          </dl>
        </section>
      </div>
    </Dialog>
  );
}
