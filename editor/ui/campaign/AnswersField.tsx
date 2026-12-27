// The answers a company gives in the conversations on its way: the bot does not talk.

import { knownFacts } from '../../core/facts';
import type { ScenarioPack } from '../../../src/scenario/pack';

/** `end`: only what is said before this chapter. */
export function AnswersField({ pack, end, said, onSaid }: { pack: ScenarioPack; end?: number; said: string[]; onSaid(said: string[]): void }) {
  const answers = knownFacts(pack.chapters.slice(0, end)).filter((f) => f.said);
  if (!answers.length) return null;
  return (
    <fieldset className="ed-answers">
      <legend className="ed-label">Answers the company gives in conversations</legend>
      {answers.map(({ fact }) => (
        <label key={fact} className="ed-pick">
          <input type="checkbox" checked={said.includes(fact)} onChange={() => onSaid(said.includes(fact) ? said.filter((f) => f !== fact) : [...said, fact])} /> <code>{fact}</code>
        </label>
      ))}
    </fieldset>
  );
}
