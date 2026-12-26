// Audition page for the spoken lines' voices (voice/generate.py, voice/measure.py); dashboard: /dev/#/voices.
import './kit/page';
import { audio } from '../src/game/audio';

interface Sample {
  voice: string;
  role: string;
  name: string;
  instruct: string;
  lang: string;
  key: string;
  text: string;
  seconds: number;
}
interface Measure {
  wer: number;
  heard: string;
  lufs: number;
  peak: number;
  clipped: number;
  longest: number;
  wpm: number;
  pitch: number;
  self: number;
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
const [samples, measures] = await Promise.all([read<Sample>('samples.json'), read<Measure>('measures.json')]);

const ROLES: Record<string, string> = {
  narrator: 'Narrator: briefings, places, the road',
  reeve: 'Villager: Aldith Crane, reeve of Alderwick',
  sellsword: 'Hero: Kaela, the sellsword',
  runesmith: 'Hero: Brannoc, the runesmith (one voice, to hear two heroes side by side)',
  villain: 'Villain: the Hollow King (a line written for this page: no foe speaks in the game yet)',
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
player.onended = () => show(null);

function show(name: string | null) {
  $('now').textContent = name ? `${samples[name].name} · ${samples[name].key} · ${samples[name].seconds} s` : '';
  document.querySelectorAll<HTMLElement>('.voice').forEach((v) => v.classList.toggle('is-on', !!name && v.dataset.voice === samples[name].voice));
}

const el = (tag: string, cls: string, text = '') => Object.assign(document.createElement(tag), { className: cls, textContent: text });

function render() {
  $('roles').replaceChildren();
  const roles = [...new Set(Object.values(samples).map((s) => s.role))];
  if (!roles.length) $('roles').append(el('p', '', 'No samples here yet: run voice/generate.py.'));
  for (const role of roles) {
    const card = el('section', 'dk-card');
    card.append(el('h3', '', ROLES[role] ?? role));
    const mine = Object.entries(samples).filter(([, s]) => s.role === role && s.lang === lang);
    for (const voice of new Set(mine.map(([, s]) => s.voice))) {
      const box = el('div', 'voice');
      box.dataset.voice = voice;
      const lines = mine.filter(([, s]) => s.voice === voice);
      box.append(el('h4', '', `${voice.split('-')[1].toUpperCase()} · ${lines[0][1].name}`), el('div', 'prompt', lines[0][1].instruct));
      for (const [name, s] of lines) {
        const play = el('button', 'btn', `Play · ${s.seconds.toFixed(1)} s`) as HTMLButtonElement;
        play.onclick = () => {
          player.src = `${TAKES}${name}.ogg`;
          void player.play();
          show(name);
        };
        box.append(play, el('p', 'said', s.text));
        const m = measures[name];
        if (m) {
          const f = document.createElement('details');
          f.className = 'facts';
          f.append(el('summary', '', `Measured: ${(m.wer * 100).toFixed(0)}% of words misheard`), `${m.wpm} words/min · pitch ${m.pitch} Hz · ${m.lufs} LUFS · longest gap ${m.longest.toFixed(1)} s · likeness to its own reference ${m.self}, to the closest other voice (${m.near}) ${m.alike}`);
          if (m.wer > 0) f.append(document.createElement('br'), `recogniser heard: ${m.heard}`);
          box.append(f);
        }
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
