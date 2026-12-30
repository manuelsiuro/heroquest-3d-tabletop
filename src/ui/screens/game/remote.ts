// A quest played at a table of several (src/table/): what the quest's screen needs of it. Alone, there is none.
import type { GameState, HeroClass } from '../../../engine/types';
import type { Tally } from '../../../engine/tally';
import type { Feed } from '../../../table/feed';
import type { Talk } from '../../../table/protocol';
import type { Order, PlayerId } from '../../../table/types';

export interface RemoteQuest {
  you: PlayerId | null;
  /** The heroes in this player's hands. */
  mine: readonly HeroClass[];
  feed: Feed;
  tally: Tally;
  startGold: number;
  /** This player's last walk can be taken back. */
  mayUndo: boolean;
  /** The company walks together. */
  travelling: boolean;
  /** Has the companions take their turns now; null: they have, or are about to. */
  ahead(s: GameState): (() => void) | null;
  /** Asks the host: why not (an i18n key), or null once it is done. */
  send(order: Order): Promise<string | null>;
  /** Until this turn may be shown here: beside a shared screen, not before that one has (null: now). */
  ready(rev: number): Promise<void> | null;
  /** Everything up to this turn has been shown. */
  shown(rev: number): void;
  /** Whose a hero is, by name and colour (null: this player's own). */
  owner(id: HeroClass): { name: string; colour: string } | null;
  /** The next tap on the board shows the others that place. */
  marking: boolean;
  onMark(x: number, y: number): void;
  /** The last place somebody showed. */
  mark: { id: number; x: number; y: number; name: string; colour: string } | null;
  /** This player opened a talk, went on in it, or left it (null). */
  onTalk(talk: Talk | null): void;
  /** On a shared screen: the talk that somebody has open. */
  talk: Talk | null;
  /** Nobody of this player's can act: a word on whom the table waits for. */
  waitsFor(s: GameState): string;
}
