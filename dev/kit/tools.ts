// Every dev tool the dashboard (/dev/) lists. A new tool page: add its .html and .ts to dev/,
// build its controls with kit/page.ts, and add it here.
import type { IconName } from './dom';

export interface Tool {
  id: string;
  title: string;
  group: 'Game' | '3D previews' | 'Art' | 'Audio' | 'Quality';
  /** Served path of the page. */
  path: string;
  icon: IconName;
  summary: string;
  /** What it hangs on `window` for the browser console. */
  handles?: string[];
  /** Size to open it at: the game is tried at phone sizes, the 3D pages fill the pane. */
  viewport?: Viewport;
  /** A document page: it always fills the pane (no size presets). */
  doc?: true;
}

export const VIEWPORTS = {
  fill: { label: 'Fill', w: 0, h: 0 },
  desktop: { label: '1280 × 800', w: 1280, h: 800 },
  phone: { label: '412 × 915', w: 412, h: 915 },
  landscape: { label: '915 × 412', w: 915, h: 412 },
} as const;
export type Viewport = keyof typeof VIEWPORTS;

export const TOOLS: Tool[] = [
  {
    id: 'game',
    title: 'The game',
    group: 'Game',
    path: '/',
    icon: 'game',
    summary: 'The game itself, at a phone or desktop size. Its in-game dev panel and console handles work here too.',
    handles: ['__world', '__state()', '__win()'],
    viewport: 'phone',
  },
  {
    id: 'table',
    title: 'Table of several',
    group: 'Game',
    path: '/dev/table.html',
    icon: 'game',
    summary: 'Play over the home network in one window: a shared screen, phones and whole games around a host of their own, with bots, cut lines and a host that is killed.',
    doc: true,
  },
  {
    id: 'characters',
    title: 'Characters',
    group: '3D previews',
    path: '/dev/characters.html',
    icon: 'figure',
    summary: 'Every hero, trader, villager, monster and boss figure side by side: play each animation, walk, highlight, turn, or look at one figure, or the villagers of one land, alone.',
    handles: ['__rigs', '__scrub(anim, t)', '__resume()'],
  },
  {
    id: 'catalogue',
    title: 'Catalogue',
    group: '3D previews',
    path: '/dev/catalogue.html',
    icon: 'book',
    summary: 'All 526 prompts of the json folder and the models made for them: filter and search, turn one, play its clips, compare it with a hero, and mark it good or to redo.',
    handles: ['__show(id)', '__scrub(anim, t)'],
  },
  {
    id: 'scenery',
    title: 'Scenery',
    group: '3D previews',
    path: '/dev/scenery.html',
    icon: 'chest',
    summary: 'The list of new furniture, decor, doors and traps, with the models made so far: filter and search, look at one in a room, beside a hero or in the dark, and mark it good or to redo.',
    handles: ['__show(id)'],
  },
  {
    id: 'props',
    title: 'Props',
    group: '3D previews',
    path: '/dev/props.html',
    icon: 'chest',
    summary: 'Doors, chests, altars, stairs, torches, traps, furniture, and floor and wall decor on a board, opened and sealed on demand.',
    handles: ['propsDebug'],
  },
  {
    id: 'setpieces',
    title: 'Set pieces',
    group: '3D previews',
    path: '/dev/setpieces.html',
    icon: 'piece',
    summary: 'Shrine, mine cart, vent, barrel, chandelier, lever, portcullis, statue, bridge, bones, ritual circle, elite auras and terrain, with their animations.',
    handles: ['spDebug'],
  },
  {
    id: 'environments',
    title: 'Environments',
    group: '3D previews',
    path: '/dev/environments.html',
    icon: 'map',
    summary: "The whole map of any chapter, village, side quest or ambush of the five lands revealed in its setting, from the game's three camera views, with cracks, falling masonry and floods on demand.",
    handles: ['__world', '__state()'],
  },
  {
    id: 'vale',
    title: 'World map',
    group: '3D previews',
    path: '/dev/vale.html',
    icon: 'map',
    summary: 'Each of the five lands on its map, without its clouds: every place and road with what it holds, at any point of the campaign, hour and weather.',
    handles: ['__vale'],
  },
  {
    id: 'fx',
    title: 'Effects',
    group: '3D previews',
    path: '/dev/fx.html',
    icon: 'sparkles',
    summary: 'Every spell, bolt, impact, trap and burst effect through the post pipeline, with the frame-rate governor running.',
    handles: ['fxDebug'],
  },
  {
    id: 'dice',
    title: 'Dice',
    group: '3D previews',
    path: '/dev/dice.html',
    icon: 'dice',
    summary: 'The dice tray at its two sizes: hero and foe rolls, plain dice, all eight shapes, fast and reduced-motion rolls.',
    handles: ['go(dice)', 'hero(n)', 'foe(n)', 'trays'],
  },
  {
    id: 'title',
    title: 'Title scene',
    group: '3D previews',
    path: '/dev/title.html',
    icon: 'image',
    summary: "The title screen's 3D scene behind a stand-in menu, at each quality, with or without motion.",
    handles: ['scene', 'recreate(q, rm)', 'camOverride'],
  },
  {
    id: 'portraits',
    title: 'Hero portraits',
    group: 'Art',
    path: '/dev/portraits.html',
    doc: true,
    icon: 'image',
    summary: "The heroes' faces of the menus and the board, rendered now from their models beside the pictures the game shows, ready to save.",
    handles: [],
  },
  {
    id: 'spells',
    title: 'Spell icons',
    group: 'Art',
    path: '/dev/spells.html',
    doc: true,
    icon: 'book',
    summary: 'All 20 spells with generated artwork options in 3 cohesive styles, live forged-iron Spellbook preview, and choice export.',
    handles: ['__spells'],
  },
  {
    id: 'audio',
    title: 'Soundscape',
    group: 'Audio',
    path: '/dev/audio.html',
    doc: true,
    icon: 'wave',
    summary: "Listen to each setting's background with or without the combat layer, and measure how low and how loud each one sits.",
    handles: ['__measure()', '__renderNew()', '__analyse()'],
  },
  {
    id: 'music',
    title: 'Music loops',
    group: 'Audio',
    path: '/dev/music.html',
    doc: true,
    icon: 'music',
    summary: 'The generated music loops: listen to each take, jump to the loop point, and choose the takes the game plays.',
    handles: ['__checkLoops()'],
  },
  {
    id: 'voices',
    title: 'Voices',
    group: 'Audio',
    path: '/dev/voices.html',
    doc: true,
    icon: 'wave',
    summary: 'The samples of the spoken lines, by character and language, with what was measured in each: choose the voices of the game.',
  },
  {
    id: 'checks',
    title: 'Checks',
    group: 'Quality',
    path: '/dev/checks.html',
    doc: true,
    icon: 'checks',
    summary: 'Tests, types, dead code, import cycles, rules and scene fingerprints, the delve bot floors and side quests, effects screenshots, music seams and the UI layout sweep, run from one page.',
  },
];

export const toolById = (id: string) => TOOLS.find((t) => t.id === id);
