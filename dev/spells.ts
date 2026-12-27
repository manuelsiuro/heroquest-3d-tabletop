// Spell icon gallery & live forged-iron Spellbook preview; dashboard: /dev/#/spells.
import { query } from './kit/page';
import '@fontsource/cinzel/700.css';
import '@fontsource/alegreya/400.css';
import '@fontsource/alegreya/400-italic.css';
import './spells.css';
import { SCHOOLS, SPELLS, spellsOfSchool } from '../src/content/spells';
import type { School, SpellDef, SpellId } from '../src/engine/types';
import { getLang, setLang, t, type Lang } from '../src/i18n';
import { spellDesc } from '../src/ui/contentText';
import { installForge } from '../src/ui/forge/textures';
import { h } from './kit/dom';

// Install forged-iron CSS variables (--frame-panel, --frame-socket, --tex-iron) without importing game forge.css.
installForge();

type SpellArtStyle = 'painted' | 'painted_medallion' | 'sigil' | 'sculpted';
type SchoolFilter = 'all' | School;
type PreviewSize = '44' | '64' | '128';
type PresetId = 'arcanist_ef' | 'arcanist_sg' | 'ranger_g' | 'all';
type ArtMode = SpellArtStyle | 'chosen' | 'svg';
type SlotState = 'mixed' | 'castable' | 'dimmed';

const STYLES: readonly { id: SpellArtStyle; label: string; note: string }[] = [
  { id: 'painted', label: 'Painted', note: 'Dark oil painting · square socket' },
  { id: 'painted_medallion', label: 'Painted Medallion', note: 'Oil painting inlaid in forged iron medallion' },
  { id: 'sigil', label: 'Sigil', note: 'Forged iron medallion · 3D glowing runes' },
  { id: 'sculpted', label: 'Sculpted', note: '3D arcane relic · Blender Cycles' },
];

const AVAILABLE_PAINTED = new Set<SpellId>(['cinder_bolt', 'chain_lightning', 'mending_bloom']);
/** The spells that came later have their sigil only. */
const SIGIL_ONLY = new Set<SpellId>(['coalfield', 'rallying_blaze', 'frost_wave', 'brittle', 'tempest', 'stormstep', 'bramble_lash', 'purify']);
const hasArt = (id: SpellId, style: SpellArtStyle): boolean =>
  style === 'sigil' || (style === 'sculpted' ? !SIGIL_ONLY.has(id) : AVAILABLE_PAINTED.has(id));

const SCHOOL_COLORS: Record<School, string> = {
  ember: '#ff7a2a',
  frost: '#8fc2ff',
  storm: '#c9b6ff',
  grove: '#7ccf8a',
};

const SCHOOL_PATHS: Record<School, string> = {
  ember: 'M16 3 C20 10 26 12 24 20 C23 26 19 29 16 29 C11 29 7 25 8 19 C9 14 13 13 12 7 C15 9 15 12 16 3 Z',
  frost: 'M15 3 H17 V29 H15 Z M3 15 H29 V17 H3 Z M6.5 7.9 L7.9 6.5 L25.5 24.1 L24.1 25.5 Z M24.1 6.5 L25.5 7.9 L7.9 25.5 L6.5 24.1 Z',
  storm: 'M18 2 L7 18 H15 L12 30 L25 12 H17 Z',
  grove: 'M16 3 C26 8 28 20 16 29 C4 20 6 8 16 3 Z M15.2 8 H16.8 V28 H15.2 Z',
};

const SCHOOL_SWATCHES: Record<School, readonly string[]> = {
  ember: ['#fff1c4', '#ffb347', '#ff7a2a', '#d23a0c', '#1c1816'],
  frost: ['#eaf7ff', '#8fc2ff', '#3a6fd8', '#121822'],
  storm: ['#f4f2ff', '#c9b6ff', '#9db8ff', '#1b1626'],
  grove: ['#ffe08a', '#9be36b', '#7ccf8a', '#3f9e4a', '#101912'],
};

const SCHOOL_NAMES: Record<School, { en: string; fr: string }> = {
  ember: { en: 'Ember', fr: 'Braise' },
  frost: { en: 'Frost', fr: 'Givre' },
  storm: { en: 'Storm', fr: 'Orage' },
  grove: { en: 'Grove', fr: 'Bosquet' },
};

const PROMPT_BASE =
  'Square 1:1 grimdark tabletop RPG oil-painted spell icon for Ashen Vaults, moody chiaroscuro brushwork, impasto texture, glowing volumetric magical core, centered single strong silhouette readable at 44x44px inside a dark hammered-iron UI socket (#121010), deep charcoal/obsidian vignette background (#0e0c0b to #171310) blending seamlessly to dark edges. No text, no letters, no numbers, no watermarks, no outer UI frame, no square border, no white background.';

const SCHOOL_PROMPT_PALETTE: Record<School, string> = {
  ember: 'Palette: molten orange (#ff7a2a), blazing amber (#ffb347), white-hot core (#fff1c4), furnace crimson (#d23a0c), dark ash (#1c1816).',
  frost: 'Palette: glacial ice blue (#8fc2ff), crystalline core (#eaf7ff), deep sapphire (#3a6fd8), cold obsidian (#121822).',
  storm: 'Palette: arcane violet (#c9b6ff), electric blue (#9db8ff), blinding white-violet core (#f4f2ff), storm slate (#1b1626).',
  grove: 'Palette: luminous emerald (#7ccf8a), vibrant leaf green (#9be36b), warm golden pollen (#ffe08a), deep moss (#3f9e4a), dark woodland (#101912).',
};

const SPELL_SUBJECTS: Record<SpellId, string> = {
  cinder_bolt: 'Focused streaking comet-bolt of molten fire and trailing ash smoke and cinders shooting diagonally upward-right.',
  ember_burst: 'Explosive radial blast nova of cracked magma, an expanding fiery shockwave ring, billowing dark ash smoke, and scattering white-hot sparks.',
  kindle: 'Forged dark-iron sword blade igniting in empowering warm amber-gold flames and rising embers.',
  rime_lance: 'Razor-sharp jagged crystalline ice spear piercing diagonally with trailing frost shards and freezing mist.',
  frostbind: 'Heavy forged dark-iron chains and jagged crystalline ice spikes locking and encasing a frozen core.',
  glacial_ward: 'Faceted hexagonal translucent glacial ice shield radiating protective pale-blue frost light.',
  chain_lightning: 'Forking jagged arcs of bright violet-blue lightning leaping across three crackling energy spheres.',
  gale: 'Violent spiraling cyclone vortex of silver-white storm winds, sweeping air ribbons, and crackling violet sparks.',
  tailwind: 'Sweeping stylized feathered wind-wing and streamlined zephyr ribbons glowing with swift silver-violet gusts.',
  mending_bloom: 'Radiant opening emerald-and-gold magical flower blossom over dark roots, releasing floating warm golden healing motes.',
  verdant_veil: 'Swirling spectral cloak and shroud of luminous emerald leaves, soft forest mist, and protective green aura.',
  renewal: 'Intertwined living ancient-wood ring and sprouting tree-crown radiating concentric golden-emerald waves of restorative light.',
  coalfield: 'A bed of split glowing coals under three low licks of flame.',
  rallying_blaze: 'War banner of living flame on a bronze pole, three sparks beneath it.',
  frost_wave: 'Expanding ring of frost bursting outward into a crown of ice shards.',
  brittle: 'Frozen shield split in two by a jagged glowing crack, chips of ice falling.',
  tempest: 'Low storm cloud letting three bolts of lightning fall at once.',
  stormstep: 'Jagged leap of lightning from a fading ring to a bright one.',
  bramble_lash: 'Thorned vine coiled and cracking like a whip.',
  purify: 'Clear golden drop between two leaves, rays of clean light above it.',
};

const SPELL_PROMPTS: Record<SpellId, string> = Object.fromEntries(
  (Object.keys(SPELLS) as SpellId[]).map((id) => [
    id,
    `${SPELL_SUBJECTS[id]} ${SCHOOL_PROMPT_PALETTE[SPELLS[id].school]} ${PROMPT_BASE}`,
  ]),
) as Record<SpellId, string>;

async function copyText(text: string, btn: HTMLButtonElement, targetEl: HTMLElement, idleLabel: string) {
  try {
    await navigator.clipboard.writeText(text);
    btn.textContent = 'Copied';
  } catch {
    getSelection()?.selectAllChildren(targetEl);
    btn.textContent = 'Selected: press Ctrl/Cmd+C';
  }
  setTimeout(() => (btn.textContent = idleLabel), 2000);
}

const PRESETS: Record<PresetId, () => SpellDef[]> = {
  arcanist_ef: () => [...spellsOfSchool('ember'), ...spellsOfSchool('frost')],
  arcanist_sg: () => [...spellsOfSchool('storm'), ...spellsOfSchool('grove')],
  ranger_g: () => spellsOfSchool('grove'),
  all: () => SCHOOLS.flatMap((s) => spellsOfSchool(s)),
};

const ALL_SPELLS: SpellDef[] = SCHOOLS.flatMap((s) => spellsOfSchool(s));
const PICKS_KEY = 'dev-spell-picks';
const VALID_STYLES = new Set<string>(STYLES.map((s) => s.id));

const artPath = (id: SpellId, style: SpellArtStyle) => `/dev/spells/${id}-${style}.webp`;

function schoolSvg(school: School, size = 20): SVGSVGElement {
  const NS = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('width', String(size));
  svg.setAttribute('height', String(size));
  svg.setAttribute('viewBox', '0 0 32 32');
  svg.setAttribute('aria-hidden', 'true');
  const p = document.createElementNS(NS, 'path');
  p.setAttribute('d', SCHOOL_PATHS[school]);
  p.setAttribute('fill', SCHOOL_COLORS[school]);
  svg.append(p);
  return svg;
}

function spellChips(sp: SpellDef): string[] {
  const chips: string[] = [sp.target];
  if (sp.dice) chips.push(`${sp.dice} dice`);
  if (sp.fire) chips.push('fire');
  if (sp.radius) chips.push(`radius ${sp.radius}`);
  if (sp.pierce) chips.push(`pierce ${sp.pierce}`);
  if (sp.mindSave) chips.push('mind save');
  if (sp.heal) chips.push(`heal ${sp.heal}`);
  if (sp.needsTurn) chips.push('needs turn');
  return chips;
}

// ---------------------------------------------------------------- state

const picks: Partial<Record<SpellId, SpellArtStyle>> = (() => {
  try {
    const raw = JSON.parse(localStorage.getItem(PICKS_KEY) ?? '{}') as Record<string, string>;
    const clean: Partial<Record<SpellId, SpellArtStyle>> = {};
    for (const [k, v] of Object.entries(raw)) {
      if (k in SPELLS && VALID_STYLES.has(v)) clean[k as SpellId] = v as SpellArtStyle;
    }
    return clean;
  } catch {
    return {};
  }
})();

const initSchool = query.get('school');
const initSize = query.get('size');
const initLang = query.get('lang');
const initPreset = query.get('preset');
const initMode = query.get('mode') ?? '';
const initState = query.get('state');

let schoolFilter: SchoolFilter = initSchool && (initSchool === 'all' || SCHOOLS.includes(initSchool as School)) ? (initSchool as SchoolFilter) : 'all';
let thumbSize: PreviewSize = initSize === '44' || initSize === '64' || initSize === '128' ? initSize : '128';
let lang: Lang = initLang === 'fr' || initLang === 'en' ? initLang : getLang();
let preset: PresetId = initPreset && initPreset in PRESETS ? (initPreset as PresetId) : 'arcanist_ef';
let artMode: ArtMode =
  VALID_STYLES.has(initMode) || initMode === 'chosen' || initMode === 'svg'
    ? (initMode as ArtMode)
    : Object.keys(picks).length > 0
      ? 'chosen'
      : 'sigil';
let slotState: SlotState = initState === 'castable' || initState === 'dimmed' ? initState : 'mixed';
let activeLightbox: { spell: SpellDef; style: SpellArtStyle } | null = null;

setLang(lang);

// ---------------------------------------------------------------- DOM refs

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const schoolFiltersEl = $('schoolFilters');
const sizeTogglesEl = $('sizeToggles');
const bulkActionsEl = $('bulkActions');
const langTogglesEl = $('langToggles');
const presetSelect = $<HTMLSelectElement>('presetSelect');
const modeSelect = $<HTMLSelectElement>('modeSelect');
const stateSelect = $<HTMLSelectElement>('stateSelect');
const spellbookEl = $('spellbook');
const spellsEl = $('spells');
const picksCountEl = $('picksCount');
const picksTextEl = $('picksText');
const copyPicksBtn = $<HTMLButtonElement>('copyPicks');
const clearPicksBtn = $<HTMLButtonElement>('clearPicksBtn');
const lightbox = $<HTMLDialogElement>('lightbox');

presetSelect.value = preset;
modeSelect.value = artMode;
stateSelect.value = slotState;

// ---------------------------------------------------------------- actions

function setArtMode(next: ArtMode) {
  artMode = next;
  modeSelect.value = next;
  query.set('mode', next === 'sigil' ? null : next);
}

function picksChanged() {
  localStorage.setItem(PICKS_KEY, JSON.stringify(picks));
  syncPicksUI();
  renderSpellbook();
  syncLightboxUse();
}

function choose(id: SpellId, style: SpellArtStyle | null) {
  if (style !== null && !hasArt(id, style)) return;
  if (style === null || picks[id] === style) delete picks[id];
  else {
    picks[id] = style;
    if (artMode !== 'chosen') setArtMode('chosen');
  }
  picksChanged();
}

function chooseAll(style: SpellArtStyle) {
  for (const sp of ALL_SPELLS) {
    if (hasArt(sp.id, style)) picks[sp.id] = style;
  }
  setArtMode('chosen');
  picksChanged();
}

function clearAll() {
  for (const sp of ALL_SPELLS) delete picks[sp.id];
  picksChanged();
}

// ---------------------------------------------------------------- toolbar

/** One choice of a toolbar group: pressed when it is the current one. */
const choice = (label: string, on: boolean, pick: () => void, dot?: string) =>
  h(
    'button',
    { class: `btn btn-sm${on ? ' is-on' : ''}`, type: 'button', 'aria-pressed': String(on), onclick: pick },
    dot ? h('span', { class: 'sp-dot', style: `background:${dot};color:${dot}` }) : null,
    label,
  );

function renderToolbar() {
  const filter = (id: SchoolFilter, label: string, color?: string) =>
    choice(
      label,
      schoolFilter === id,
      () => {
        schoolFilter = id;
        query.set('school', id === 'all' ? null : id);
        renderToolbar();
        renderGallery();
      },
      color,
    );
  schoolFiltersEl.replaceChildren(
    filter('all', `All (${ALL_SPELLS.length})`),
    ...SCHOOLS.map((s) => filter(s, `${SCHOOL_NAMES[s][lang]} (${spellsOfSchool(s).length})`, SCHOOL_COLORS[s])),
  );

  sizeTogglesEl.replaceChildren(
    ...(['44', '64', '128'] as PreviewSize[]).map((sz) => {
      const btn = choice(`${sz} px`, thumbSize === sz, () => {
        thumbSize = sz;
        query.set('size', sz === '128' ? null : sz);
        applyThumbSize();
        renderToolbar();
      });
      btn.title = sz === '44' ? 'In-game socket scale (44 px)' : `${sz} px preview`;
      return btn;
    }),
  );

  bulkActionsEl.replaceChildren(
    ...STYLES.map((st) => {
      const n = ALL_SPELLS.filter((sp) => hasArt(sp.id, st.id)).length;
      return h(
        'button',
        { class: 'btn btn-sm', type: 'button', title: `Select ${st.label} for the ${n} spells that have it`, onclick: () => chooseAll(st.id) },
        `${st.label} (${n})`,
      );
    }),
    h('button', { class: 'btn btn-sm btn-ghost', type: 'button', onclick: clearAll }, 'Clear'),
  );

  langTogglesEl.replaceChildren(
    ...(['en', 'fr'] as Lang[]).map((l) =>
      choice(l.toUpperCase(), lang === l, () => {
        lang = l;
        setLang(l);
        query.set('lang', l === 'en' ? null : l);
        renderToolbar();
        renderSpellbook();
        renderGallery();
      }),
    ),
  );
}

function applyThumbSize() {
  spellsEl.style.setProperty('--sp-thumb', `${thumbSize}px`);
}

// ---------------------------------------------------------------- live spellbook replica

/** The spells lit in the "mixed" state (one of each school); the rest are dimmed. */
const MIXED_CASTABLE = new Set<SpellId>(['kindle', 'glacial_ward', 'tailwind', 'renewal']);

/** The art the preview shows for a spell; undefined: the plain SVG sign. */
function previewArt(id: SpellId): SpellArtStyle | undefined {
  if (artMode === 'svg') return undefined;
  if (artMode === 'chosen') return picks[id];
  return hasArt(id, artMode) ? artMode : undefined;
}

function renderSpellbook() {
  const list = PRESETS[preset]();
  const grid = h(
    'div',
    { class: 'sb-grid', role: 'list' },
    ...list.map((sp) => {
      const castable = slotState === 'castable' ? true : slotState === 'dimmed' ? false : MIXED_CASTABLE.has(sp.id);
      const picked = previewArt(sp.id);
      const artEl = picked
        ? h(
            'span',
            { class: `sb-art-socket${castable ? '' : ' is-dimmed'}` },
            h('img', { src: artPath(sp.id, picked), alt: '', width: 44, height: 44, decoding: 'async' }),
          )
        : h(
            'span',
            {
              class: `sb-art-socket is-svg${castable ? '' : ' is-dimmed'}`,
              style: castable ? `filter: drop-shadow(0 0 6px ${SCHOOL_COLORS[sp.school]})` : 'filter: grayscale(1)',
            },
            schoolSvg(sp.school, 20),
          );

      return h(
        'div',
        {
          class: `sb-slot${castable ? ' is-castable' : ' is-dimmed'}`,
          role: 'listitem',
          title: picked ? `${t(`spell.${sp.id}.name`)} · ${picked}` : `${t(`spell.${sp.id}.name`)} · SVG`,
        },
        artEl,
        h(
          'span',
          { class: 'sb-copy' },
          h('span', { class: 'sb-name' }, t(`spell.${sp.id}.name`)),
          h('span', { class: 'sb-desc' }, spellDesc(sp.id)),
        ),
      );
    }),
  );

  spellbookEl.replaceChildren(grid, h('p', { class: 'sb-once' }, t('spell.once')));
}

// ---------------------------------------------------------------- gallery

function renderGallery() {
  const visible = schoolFilter === 'all' ? SCHOOLS : [schoolFilter];
  spellsEl.replaceChildren(
    ...visible.map((school) => {
      const list = spellsOfSchool(school);
      return h(
        'section',
        { class: 'sp-school-sec', dataset: { school } },
        h(
          'div',
          { class: 'sp-school-head' },
          h(
            'h2',
            { class: 'sp-school-title', style: `color:${SCHOOL_COLORS[school]}` },
            schoolSvg(school, 18),
            SCHOOL_NAMES[school][lang],
          ),
          h(
            'div',
            { class: 'sp-swatches' },
            ...SCHOOL_SWATCHES[school].map((hex) =>
              h('span', { class: 'sp-swatch' }, h('i', { style: `background:${hex}` }), hex),
            ),
          ),
        ),
        ...list.map((sp) => renderSpellCard(sp)),
      );
    }),
  );
  applyThumbSize();
  syncPicksUI();
}

function renderSpellCard(sp: SpellDef) {
  const promptTextEl = h('p', { class: 'sp-prompt-text' }, SPELL_PROMPTS[sp.id]);
  const copyPromptBtn = h(
    'button',
    {
      class: 'btn btn-sm btn-ghost',
      type: 'button',
      onclick: () => copyText(SPELL_PROMPTS[sp.id], copyPromptBtn, promptTextEl, 'Copy prompt'),
    },
    'Copy prompt',
  );

  return h(
    'article',
    { class: 'dk-card sp-card', dataset: { spell: sp.id } },
    h(
      'div',
      { class: 'sp-card-head' },
      h(
        'div',
        { class: 'sp-card-title' },
        h('span', { class: 'sb-art-socket is-svg-ref' }, schoolSvg(sp.school, 22)),
        h(
          'div',
          null,
          h('h3', null, t(`spell.${sp.id}.name`)),
          h('p', { class: 'sp-card-sub' }, spellDesc(sp.id)),
        ),
      ),
      h(
        'div',
        { class: 'sp-chips' },
        h('span', { class: 'sp-chip' }, sp.id),
        ...spellChips(sp).map((c) => h('span', { class: 'sp-chip' }, c)),
      ),
    ),
    h(
      'div',
      { class: 'sp-options' },
      ...STYLES.map((st) => {
        const available = hasArt(sp.id, st.id);
        return h(
          'div',
          { class: `sp-opt${available ? '' : ' is-pending'}`, dataset: { spell: sp.id, style: st.id } },
          h(
            'div',
            { class: 'sp-opt-stage' },
            available
              ? h(
                  'button',
                  {
                    class: 'sp-thumb-btn',
                    type: 'button',
                    title: `Inspect ${t(`spell.${sp.id}.name`)} (${st.label}) at full size`,
                    onclick: () => openLightbox(sp, st.id),
                  },
                  h('img', {
                    src: artPath(sp.id, st.id),
                    alt: `${t(`spell.${sp.id}.name`)} — ${st.label}`,
                    width: 512,
                    height: 512,
                    loading: 'lazy',
                    decoding: 'async',
                  }),
                )
              : h(
                  'div',
                  { class: 'sp-pending', role: 'note' },
                  schoolSvg(sp.school, 28),
                  h('span', { class: 'sp-pending-label' }, 'Sample pending (image quota)'),
                ),
          ),
          h(
            'div',
            { class: 'sp-opt-meta' },
            h('span', { class: 'sp-opt-name' }, st.label),
            h('span', { class: 'mono sp-muted' }, available ? `${st.id}.webp${st.id === 'sigil' ? ' · in game' : ''}` : 'pending'),
          ),
          h('p', { class: 'sp-opt-note' }, available ? st.note : 'Awaiting image-generator quota reset (~4h41m).'),
          h(
            'button',
            {
              class: 'btn sp-use',
              type: 'button',
              disabled: !available,
              title: available ? undefined : 'Image generation quota resets in ~4h41m',
              dataset: { useSpell: sp.id, useStyle: st.id },
              onclick: () => choose(sp.id, st.id),
            },
            available ? 'Use this one' : 'Pending',
          ),
        );
      }),
    ),
    h(
      'div',
      { class: 'sp-prompt' },
      h('div', { class: 'sp-prompt-head' }, h('span', null, 'Image prompt'), copyPromptBtn),
      promptTextEl,
    ),
  );
}

// ---------------------------------------------------------------- picks summary

function syncPicksUI() {
  document.querySelectorAll<HTMLElement>('.sp-opt').forEach((card) => {
    const id = card.dataset.spell as SpellId;
    const style = card.dataset.style as SpellArtStyle;
    card.classList.toggle('is-chosen', picks[id] === style);
  });
  document.querySelectorAll<HTMLButtonElement>('button.sp-use').forEach((btn) => {
    const id = btn.dataset.useSpell as SpellId;
    const style = btn.dataset.useStyle as SpellArtStyle;
    if (!hasArt(id, style)) {
      btn.classList.remove('chosen');
      btn.setAttribute('aria-pressed', 'false');
      btn.textContent = 'Pending';
      return;
    }
    const on = picks[id] === style;
    btn.classList.toggle('chosen', on);
    btn.setAttribute('aria-pressed', String(on));
    btn.textContent = on ? '✓ Chosen' : 'Use this one';
  });

  const chosen = ALL_SPELLS.filter((sp) => picks[sp.id]);
  const left = ALL_SPELLS.filter((sp) => !picks[sp.id]);
  picksCountEl.textContent = `${chosen.length} of ${ALL_SPELLS.length} chosen`;
  picksTextEl.textContent =
    (chosen.length ? `Use in game: ${chosen.map((sp) => `${sp.id} ${picks[sp.id]}`).join(', ')}.` : 'Nothing chosen yet.') +
    (left.length && chosen.length ? ` Keep current SVG for: ${left.map((sp) => sp.id).join(', ')}.` : '');
}

copyPicksBtn.onclick = () => copyText(picksTextEl.textContent ?? '', copyPicksBtn, picksTextEl, 'Copy');

clearPicksBtn.onclick = clearAll;

// ---------------------------------------------------------------- lightbox

function openLightbox(spell: SpellDef, style: SpellArtStyle) {
  activeLightbox = { spell, style };
  const st = STYLES.find((x) => x.id === style)!;
  const src = artPath(spell.id, style);
  $('lbKicker').textContent = `${SCHOOL_NAMES[spell.school][lang]} · ${st.label}`;
  $('lbTitle').textContent = t(`spell.${spell.id}.name`);
  const img = $<HTMLImageElement>('lbImg');
  img.src = src;
  img.alt = `${t(`spell.${spell.id}.name`)} — ${st.label}`;
  $('lbDesc').textContent = spellDesc(spell.id);
  $('lbStyleNote').textContent = st.note;
  $('lbFile').textContent = src;
  $('lbCastable').replaceChildren(h('img', { src, alt: '', width: 44, height: 44 }));
  $('lbDimmed').replaceChildren(h('img', { src, alt: '', width: 44, height: 44 }));
  $('lbSvg').replaceChildren(schoolSvg(spell.school, 24));
  $('lbPrompt').textContent = SPELL_PROMPTS[spell.id];
  syncLightboxUse();
  lightbox.showModal();
}

$('lbCopyPrompt').onclick = () => {
  if (!activeLightbox) return;
  copyText(SPELL_PROMPTS[activeLightbox.spell.id], $<HTMLButtonElement>('lbCopyPrompt'), $('lbPrompt'), 'Copy prompt');
};

function syncLightboxUse() {
  if (!activeLightbox) return;
  const { spell, style } = activeLightbox;
  const on = picks[spell.id] === style;
  const btn = $<HTMLButtonElement>('lbUse');
  btn.textContent = on ? '✓ Chosen (click to clear)' : 'Use this one';
  btn.classList.toggle('btn-primary', !on);
}

$('lbUse').onclick = () => {
  if (!activeLightbox) return;
  choose(activeLightbox.spell.id, activeLightbox.style);
};

$('lbClose').onclick = () => lightbox.close();
lightbox.addEventListener('click', (e) => {
  if (e.target === lightbox) lightbox.close();
});

// ---------------------------------------------------------------- preview controls

presetSelect.onchange = () => {
  preset = presetSelect.value as PresetId;
  query.set('preset', preset === 'arcanist_ef' ? null : preset);
  renderSpellbook();
};

modeSelect.onchange = () => {
  setArtMode(modeSelect.value as ArtMode);
  renderSpellbook();
};

stateSelect.onchange = () => {
  slotState = stateSelect.value as SlotState;
  query.set('state', slotState === 'mixed' ? null : slotState);
  renderSpellbook();
};

// ---------------------------------------------------------------- boot & handle

renderToolbar();
renderSpellbook();
renderGallery();

Object.assign(window, {
  __spells: {
    spells: ALL_SPELLS.map((s) => s.id),
    styles: STYLES.map((s) => s.id),
    availablePainted: [...AVAILABLE_PAINTED],
    prompts: SPELL_PROMPTS,
    picks,
    choose,
    chooseAll,
    clear: clearAll,
  },
});
