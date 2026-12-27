// Every text worth a voice, as JSON: `npx tsx voice/lines.ts` (all of them), `--count` (how much there is).
import { FIRE_IDS, FIRESIDE } from '../src/content/fireside';
import { TALKS } from '../src/content/world/talks';
import { fixedText, textHash } from '../src/game/voice';
import { ensureLang } from '../src/i18n';
import { en } from '../src/i18n/en';
import { fr } from '../src/i18n/fr';

// (the words as the game shows them, thin spaces and all: a voice is known by their hash)
await ensureLang('fr');

export interface Line {
  key: string;
  lang: 'en' | 'fr';
  /** Who speaks: a role of voices.json. */
  role: string;
  text: string;
  hash: string;
}

const HEROES = 'sellsword|runesmith|ranger|arcanist';
const nodes = new Map<string, string>(Object.entries(TALKS).flatMap(([folk, list]) => list.map((n) => [`talk.${folk}.${n.id}`, folk] as [string, string])));
/** The talks by the fire, and who says each line of them. */
const fireside = new Map<string, string>(
  FIRE_IDS.flatMap((id) => {
    const { lines, ask, end = [] } = FIRESIDE[id];
    const own = ask ? [[ask.who, 'a'] as const, [ask.who, 'b'] as const, ...ask.a, ...ask.b] : [];
    return [...lines, ...own, ...end].map(([who, line]): [string, string] => [`fire.${id}.${line}`, who]);
  }),
);

/** Who says a text, or null when nobody should: labels, rules, answers the player picks. */
export function roleOf(key: string): string | null {
  const folk = nodes.get(key);
  if (folk) return folk;
  const fire = fireside.get(key);
  if (fire) return fire;
  const bark = key.match(new RegExp(`^bark\\.\\w+\\.(${HEROES})\\.\\d$`));
  if (bark) return bark[1];
  // a master's words when the company first sees them: a role each, so that each may have a voice
  const foe = key.match(/^(foe\.[\w.]+)\.line$/);
  if (foe) return foe[1];
  if (/^quest\.[\w.]+\.brief$|^quest\.wild\.(hold|slay|rescue|toll)\.(forest|peaks|streets)$/.test(key)) return 'narrator';
  if (/^place\.\w+\.(text|after)$|^vale\.again\.(?!desc$|wait$)\w+$|^vale\.built\.|^msg\.|^boss\.\w+\.phase$/.test(key)) return 'narrator';
  if (/^epilogue\.\w+\.\w+$|^opening\.\w+\.text$|^ending\.text$/.test(key)) return 'narrator';
  if (/^(road|meet)\.\w+\.(text|[ab]\.(ok|bad))$/.test(key) || /^(result\.(lostText|customWon|delveDone)|result\.[\w.]+\.spoken|daily\.(won|lost))$/.test(key)) return 'narrator';
  return null;
}

export const LINES: Line[] = Object.entries({ en, fr }).flatMap(([lang, table]) =>
  Object.entries(table).flatMap(([key, text]) => {
    const role = roleOf(key);
    return role && fixedText(text) ? [{ key, lang: lang as Line['lang'], role, text, hash: textHash(text) }] : [];
  }),
);

if (process.argv[1]?.endsWith('lines.ts')) {
  if (!process.argv.includes('--count')) console.log(JSON.stringify(LINES, null, 1));
  else {
    const sum: Record<string, { lines: number; en: number; fr: number }> = {};
    for (const l of LINES) for (const k of [l.key.split('.')[0], `  ${l.role}`, 'all']) {
      const s = (sum[k] ??= { lines: 0, en: 0, fr: 0 });
      if (l.lang === 'en') s.lines++;
      s[l.lang] += l.text.length;
    }
    console.table(sum);
  }
}
