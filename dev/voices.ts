// Audition page for the spoken lines' voices (voice/generate.py); dashboard: /dev/#/voices.
import './kit/page';
import { audio } from '../src/game/audio';

/** An entry of samples.json (voice/generate.py audition). */
interface Sample {
  voice: string;
  role: string;
  name: string;
  instruct: string;
  lang: string;
  key: string;
  text: string;
  seconds: number;
  heard: string;
  lufs: number;
  longest: number;
  wpm: number;
  pitch: number;
  ok: boolean;
  faults: string[];
  near: string;
  alike: number;
}

const $ = (id: string) => document.getElementById(id)!;
const TAKES = '/voice/takes/';
/** Not in git: made here, or absent. */
async function read<T>(file: string): Promise<Record<string, T>> {
  const res = await fetch(TAKES + file, { cache: 'no-store' });
  return res.headers.get('content-type')?.includes('json') ? res.json() : {};
}
const samples = await read<Sample>('samples.json');

const ROLES: Record<string, string> = {
  narrator: 'Narrator: briefings, victories, places, the road',
  sellsword: 'Hero: Kaela, the sellsword',
  runesmith: 'Hero: Brannoc, the runesmith',
  ranger: 'Hero: Sylwen, the ranger',
  arcanist: 'Hero: Maelis, the arcanist',
  reeve: 'Alderwick: Aldith Crane, reeve',
  innkeeper: 'Alderwick: Tam Oakes, innkeeper',
  priest: 'Alderwick: Brother Sorley, priest',
  shepherd: 'Alderwick: Old Cobb, shepherd',
  burner: 'Alderwick: Wat Ashdown, charcoal burner',
  keeper: 'Lastlight: Hanne Stave, keeper of the fire',
  pell: 'Lastlight: Pell Oversleeve, apprentice',
  wendle: 'Lastlight: Old Wendle, sexton',
  odo: 'Lastlight: Odo Wren, mapmaker',
  archivist: 'Lastlight: Quill Ashby, last scholar',
  villain: 'Master: the Hollow King',
  matron: 'Master: the Ghoul Matron',
  orc: 'Masters: the orcs Dorgan and Gorgath',
  stone: 'Master: the Stone Seneschal',
  dead: 'Masters: the Drowned Reeve and the thane of the barrow',
  ogre: 'Master: the ogre of the pass',
  warlord: 'Master: the Mantle',
  hunter: 'Master: Corwen Oilcoat, bounty hunter',
};
const PICKS = 'dev-voice-picks';
const picks: Record<string, string> = (() => {
  try {
    return JSON.parse(localStorage.getItem(PICKS) ?? '{}') as Record<string, string>;
  } catch {
    return {};
  }
})();

let lang = 'en';
let bed = false;
const player = new Audio();

function show(name: string | null) {
  $('now').textContent = name ? `${samples[name].name} · ${samples[name].key} · ${samples[name].seconds} s` : '';
  document.querySelectorAll<HTMLElement>('.voice').forEach((v) => v.classList.toggle('is-on', !!name && v.dataset.voice === samples[name].voice));
}

const el = (tag: string, cls: string, text = '') => Object.assign(document.createElement(tag), { className: cls, textContent: text });

function render() {
  $('roles').replaceChildren();
  const has = new Set(Object.values(samples).map((s) => s.role));
  const roles = Object.keys(ROLES).filter((r) => has.has(r));
  if (!roles.length) $('roles').append(el('p', '', 'No samples here yet: run voice/generate.py (its first lines say how).'));
  for (const role of roles) {
    const card = el('section', 'dk-card');
    card.append(el('h3', '', ROLES[role]));
    const mine = Object.entries(samples).filter(([, s]) => s.role === role && s.lang === lang);
    for (const voice of new Set(mine.map(([, s]) => s.voice))) {
      const box = el('div', 'voice');
      box.dataset.voice = voice;
      const lines = mine.filter(([, s]) => s.voice === voice);
      box.append(el('h4', '', `${voice.split('-')[1].toUpperCase()} · ${lines[0][1].name}`), el('div', 'prompt', lines[0][1].instruct));
      for (const [name, s] of lines) {
        const play = el('button', 'btn', `Play · ${s.seconds.toFixed(1)} s`) as HTMLButtonElement;
        play.onclick = () => {
          player.onended = () => show(null);
          player.src = `${TAKES}${name}.ogg`;
          void player.play();
          show(name);
        };
        box.append(play, el('p', 'said', s.text));
        const f = document.createElement('details');
        f.className = 'facts';
        f.append(
          el('summary', '', s.faults.length ? `Measured: ${s.faults.join('; ')}` : 'Measured: every word understood'),
          `${s.wpm} words/min · pitch ${s.pitch} Hz · ${s.lufs} LUFS · longest gap ${s.longest.toFixed(1)} s · nearest other character: ${s.near} (${s.alike}; 1 is the same voice)`,
          document.createElement('br'),
          `recogniser heard: ${s.heard}`,
        );
        box.append(f);
      }
      const pick = `${role}.${lang}`;
      const use = el('button', `btn use${picks[pick] === voice ? ' chosen' : ''}`, picks[pick] === voice ? '✓ Chosen' : 'Use this one') as HTMLButtonElement;
      use.onclick = () => {
        if (picks[pick] === voice) delete picks[pick];
        else picks[pick] = voice;
        localStorage.setItem(PICKS, JSON.stringify(picks));
        render();
      };
      box.append(use);
      card.append(box);
    }
    $('roles').append(card);
  }
  const all = ['en', 'fr'].map((l) => `${l.toUpperCase()}: ${roles.map((r) => `${r} ${picks[`${r}.${l}`]?.split('-')[1].toUpperCase() ?? 'none'}`).join(', ')}`);
  $('picksText').textContent = `Voices: ${all.join('; ')}.`;
}

document.querySelectorAll<HTMLButtonElement>('[data-lang]').forEach((b) => {
  b.onclick = () => {
    lang = b.dataset.lang!;
    document.querySelectorAll<HTMLElement>('[data-lang]').forEach((x) => x.classList.toggle('is-on', x === b));
    player.pause();
    show(null);
    render();
  };
});
/** One line of each character after another (the chosen voice, else the first), to tell them apart. */
$('all').onclick = () => {
  const queue = Object.keys(ROLES).flatMap((role) => {
    const mine = Object.entries(samples).filter(([, s]) => s.role === role && s.lang === lang);
    const one = mine.find(([, s]) => s.voice === picks[`${role}.${lang}`]) ?? mine[0];
    return one ? [one[0]] : [];
  });
  const next = () => {
    const name = queue.shift();
    show(name ?? null);
    if (!name) return;
    player.src = `${TAKES}${name}.ogg`;
    void player.play();
    player.onended = next;
  };
  next();
};
$('stop').onclick = () => {
  player.pause();
  show(null);
};
$('bed').onclick = () => {
  bed = !bed;
  $('bed').classList.toggle('is-on', bed);
  if (!bed) return audio.stopMusic();
  audio.unlock();
  // as low as the game puts it under a voice
  audio.setVolumes(0.5 * 0.35, 0.8, false);
  audio.startMusic('gate');
};
$('copy').onclick = async () => {
  try {
    await navigator.clipboard.writeText($('picksText').textContent ?? '');
    $('copy').textContent = 'Copied';
  } catch {
    getSelection()?.selectAllChildren($('picksText'));
    $('copy').textContent = 'Selected: press Ctrl/Cmd+C';
  }
  setTimeout(() => ($('copy').textContent = 'Copy'), 2000);
};
render();
