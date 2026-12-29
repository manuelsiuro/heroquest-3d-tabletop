// The layout sweep's looks at what a company far into the story sees: its levels, relics, sets and orders,
// the logbook, the fire, the end and the Reckonings, a boss's announced move. Each sets up the company it
// needs through the developer bridge, starts at the title and comes back to it.
import type { FindId } from '../src/content/finds/finds';
import { gradeOf } from '../src/content/finds/grades';
import { RELICS } from '../src/content/finds/legends';
import { OATH_IDS } from '../src/content/reckoning';
import { REGION_IDS, type RegionId } from '../src/content/world/region';
import { chaptersOf, REGIONS } from '../src/content/world/regions';
import { endingKey } from '../src/content/world/regions/keys';
import { fittingsOf } from '../src/content/trophies';
import { devBridge } from '../src/dev/bridge';
import { atChapter } from '../src/dev/lands';
import { boardOfState } from '../src/engine/queries';
import { newCampaign, risen, type Campaign } from '../src/engine/campaign';
import type { Ctx } from '../src/engine/ctx';
import { settleLedger } from '../src/engine/ending';
import { campaignBonds, campaignParts, wakeRelic, winQuest } from '../src/engine/devOps';
import { beginAgain } from '../src/engine/reckoning';
import { lineOfSight } from '../src/engine/los';
import { plotOmen } from '../src/engine/traits/omens';
import type { HeroClass } from '../src/engine/types';
import { newWorld } from '../src/engine/vale';
import { t } from '../src/i18n';
import { reckoningName } from '../src/ui/text';
import { type Audit, button, closeDialog, dialog, find, type Look, press, readDown, tabs, wait } from './uiSteps';

/** What each hero has here: relics asleep and awake, sets whole and in part, the longest names. */
const FINDS: Record<HeroClass, FindId[]> = {
  sellsword: ['oathblade', 'duellists_targe', 'coiled_centipede', 'gatebreaker'],
  runesmith: ['watchmans_helm', 'sentrys_bill', 'ringsewn_coat', 'rampart_shield'],
  ranger: ['yewsong', 'shepherds_cast', 'rough_pelt', 'moonhowl_medal'],
  arcanist: ['worldheart_orb', 'acolytes_robe', 'scholars_ring', 'scribes_well', 'twin_tide_staff'],
};

const VALE_CHAPTERS = REGIONS.vale.chapters;

/** A company of Harrow Vale with `won` chapters behind it, much told and much carried. */
export function company(won: number): Campaign {
  const c = newCampaign();
  return risen(
    campaignParts(
      campaignBonds(
        {
          ...c,
          completed: VALE_CHAPTERS.slice(0, won).map((q) => q.id),
          world: { ...newWorld(), day: 47, facts: ['met:reeve', 'met:keeper', 'met:innkeeper', 'won:wolves', 'won:crown', 'stone:given', 'aldith:truth', 'wendle:told', 'built:palisade', 'built:roof'] },
          party: c.party.map((h, i) => ({ ...h, gold: 900 + i, finds: { ...h.finds, spare: FINDS[h.cls], deeds: i % 2 ? {} : { yewsong: RELICS.yewsong.n } } })),
        },
        2,
      ),
      9,
    ),
  );
}

export async function camp(c: Campaign) {
  devBridge.app!.setCampaign(c);
  await wait(400);
  await press(t('menu.campaign'), 2500);
}
/** The choices of the company's levels, put off. */
const later = async () => {
  const put = dialog() && find(t('grow.later'), dialog()!);
  if (put) put.click();
  await wait(500);
};
const toTitle = () => press(t('menu.back'), 2000);

/** The levels' choices, for the company at once or a hero after another, then what was gained. */
async function levels(audit: Audit) {
  await camp(company(4));
  await readDown(audit, 'levels: the choices');
  if (tabs().length) for (let i = 1; i < 4; i++) {
    tabs()[i].click();
    await wait(300);
    await readDown(audit, `levels: hero ${i}`);
  }
  // what is suggested, level after level
  for (let i = 0; i < 12 && dialog(); i++) {
    await press(t('rise.advice'), 400, dialog()!);
    [...dialog()!.querySelectorAll<HTMLElement>('.f-btn-ember')].pop()!.click();
    await wait(1200);
    if (i < 2) await audit(`levels: gained, ${i}`);
    await press(t('menu.continue'), 800, dialog()!);
    if (!i && dialog()) await readDown(audit, 'levels: the next choices');
  }
  await audit('camp: chapter five');
  await toTitle();
}

/** The logbook's three pages, begun and full. */
async function logbook(audit: Audit) {
  for (const [name, c] of [['new', risen({ ...newCampaign(), completed: [VALE_CHAPTERS[0].id] })], ['full', company(8)]] as const) {
    await camp(c);
    await later();
    await press(t('logbook.title'), 700);
    for (const [i] of tabs().entries()) {
      tabs()[i].click();
      await wait(300);
      await readDown(audit, `logbook, ${name}: page ${i}`);
    }
    await closeDialog();
    await toTitle();
  }
}

/** The fire's page and a talk to its end. */
async function fire(audit: Audit) {
  await camp(company(7));
  await later();
  await press(t('fire.open'));
  await readDown(audit, 'campfire');
  dialog()!.querySelector<HTMLElement>('.f-btn-ember')!.click();
  await wait(800);
  for (let i = 0; i < 30 && !find(t('fire.over'), dialog()!); i++) {
    if (i < 2) await audit(`fireside talk: line ${i}`);
    const next = find(t('fire.next'), dialog()!);
    if (!next) await audit('fireside talk: the words to choose');
    (next ?? [...dialog()!.querySelectorAll<HTMLElement>('.f-choice')][0]).click();
    await wait(350);
  }
  await audit('fireside talk: its end');
  await press(t('fire.over'), 600, dialog()!);
  await closeDialog();
  await toTitle();
}

/** Relics, sets, talents, orders and the smith's questions. */
async function belongings(audit: Audit) {
  await camp(company(9));
  await later();
  await press(t('campaign.market'), 2500);
  await press(t('market.pack'), 500);
  for (const [i] of tabs().entries()) {
    tabs()[i].click();
    await wait(250);
    await audit(`finds: hero ${i}`);
    for (const fold of dialog()!.querySelectorAll<HTMLElement>('.f-choice[aria-expanded=false]')) fold.click();
    await wait(300);
    await readDown(audit, `finds: hero ${i}, relics and sets unfolded`);
  }
  await press(t('talents.page'), 600, dialog()!);
  await readDown(audit, 'talents');
  dialog()!.querySelector<HTMLElement>('[aria-pressed]')?.click();
  await wait(300);
  await audit('talents: one read');
  await closeDialog();
  await closeDialog();
  await press(t('trader.smith.title'), 400);
  tabs()[0].click(); // (the finds were left on the last hero)
  // (the last of the smith's tabs breaks down what is sold)
  for (const tab of document.querySelectorAll<HTMLElement>(`[role=tablist][aria-label="${t('trader.smith.name')}"] [role=tab]`)) {
    tab.click();
    await wait(250);
    for (const [i, id] of FINDS.sellsword.entries()) {
      const b = find(t('salvage.for', { item: t(`item.${id}.name`), n: fittingsOf(gradeOf(id)) }));
      if (!b) break;
      b.click();
      await wait(400);
      await audit(`smith: breaking down, ${i}`);
      await press(t('menu.cancel'), 400, dialog()!);
    }
  }
  await toTitle();
  await toTitle();
}

async function journal(audit: Audit) {
  devBridge.app!.setCampaign(company(6));
  await wait(400);
  await press(t('journal.title'), 1500);
  for (const [i] of tabs().entries()) {
    tabs()[i].click();
    await wait(600);
    await audit(`journal: page ${i}`);
    if (find(t('journal.show.sets'))) for (const kind of ['sets', 'relics']) {
      await press(t(`journal.show.${kind}`));
      await audit(`journal: ${kind}`);
    }
  }
  await toTitle();
}

/** The last choice, the epilogue and the closing page, from the camp of a company that has won all. */
async function lastPages(audit: Audit, land: RegionId) {
  await audit(`camp, ${land}: the story won`);
  await press(t('ending.decideNow'), 2000);
  await audit(`last choice, ${land}: ${endingKey(REGIONS[land], 'open')}`);
  document.querySelectorAll<HTMLElement>('[role=radio]')[1].click();
  await wait(300);
  await audit(`last choice, ${land}: chosen`);
  await press(t('ending.decide'), 2500);
  for (let i = 0; i < 30 && !find(t('ending.on.camp')); i++) {
    await audit(`epilogue, ${land}: page ${i}`);
    await press(find(t('ending.next')) ? t('ending.next') : t('ending.toCredits'), 900);
  }
  await wait(1200);
  await audit(`closing page, ${land}`);
}

/** The end of Harrow Vale's story, and setting out again. */
async function ending(audit: Audit) {
  await camp(company(VALE_CHAPTERS.length));
  await later();
  await lastPages(audit, 'vale');
  await press(t('ending.on.again'), 1500);
  for (const oath of document.querySelectorAll<HTMLElement>('fieldset button')) oath.click();
  await wait(300);
  await audit('begin again');
  const box = document.querySelector<HTMLElement>('article .scroll-y')!;
  box.scrollTop = box.scrollHeight;
  await wait(300);
  await audit('begin again (end)');
  await press(t('reckoning.go'));
  await audit('begin again: last word');
  await press(t('menu.cancel'), 500, dialog()!);
  await toTitle();
  await toTitle();
}

/** The camp of a company that has begun again. */
async function reckoning(audit: Audit) {
  await camp(beginAgain(settleLedger(company(VALE_CHAPTERS.length), 'read'), OATH_IDS, 1766000000000));
  await audit('camp: a Reckoning');
  await press(reckoningName(2));
  await readDown(audit, 'reckoning: its oaths');
  await closeDialog();
  await toTitle();
}

async function vale(audit: Audit) {
  const c = company(6);
  devBridge.app!.setCampaign(c);
  await wait(400);
  // (its save slot has the land's name too)
  await press(`${t('region.vale.name')}${t('vale.menuSub')}`, 5000);
  await later();
  if (dialog()) {
    await audit('vale: how the map works');
    await press(t('vale.hint.ok'), 800, dialog()!);
  }
  await audit('vale');
  await press(t('vale.company'));
  await readDown(audit, 'vale: the company');
  await closeDialog();
  await toTitle();
}

/** Every other land: its map at the first chapters, its camp, its logbook and the end of its story. */
async function otherLands(audit: Audit) {
  for (const land of REGION_IDS.filter((id) => id !== 'vale')) {
    for (const n of [0, 3]) {
      devBridge.app!.go('vale', atChapter(company(2), land, n));
      await wait(6000);
      await later();
      await audit(`${land}: its map, chapter ${n}`);
      for (const p of document.querySelectorAll<HTMLElement>('button[data-place]')) {
        p.click();
        await wait(350);
        await audit(`${land}: ${p.dataset.place}, chapter ${n}`);
      }
      await press(t('logbook.title'), 700);
      await audit(`${land}: logbook, chapter ${n}`);
      await closeDialog();
    }
    await toTitle();
    await audit(`title: a company of ${land}`);
    await camp(atChapter(company(2), land, 3));
    await later();
    for (const [i, q] of chaptersOf({ region: land }).entries()) {
      document.querySelectorAll<HTMLElement>('ol .f-menu-item, [role=tablist] [role=tab]')[i]?.click();
      await wait(300);
      await audit(`camp, ${land}: ${q.id}`);
    }
    await toTitle();
    await camp(atChapter(company(2), land, 99));
    await later();
    await lastPages(audit, land);
    await toTitle();
    await toTitle();
  }
}

/** The boss alone with the company, its next move announced and part of the floor marked. */
const announced = (ctx: Ctx) => {
  const { s } = ctx;
  const b = boardOfState(s);
  const m = s.monsters.find((x) => x.boss)!;
  for (const o of s.monsters) if (o !== m) Object.assign(o, { alive: false, body: 0 });
  Object.assign(m, { aware: true, lurking: false, frozen: false });
  const near: Array<[number, number]> = [];
  for (let i = 0; i < b.solid.length; i++) {
    const [x, y] = [i % b.w, Math.floor(i / b.w)];
    const far = Math.abs(x - m.x) + Math.abs(y - m.y);
    if (far > 1 && far < 5 && !b.solid[i] && b.region[i] === b.region[m.y * b.w + m.x] && lineOfSight(b, s.doors, m.x, m.y, x, y)) near.push([x, y]);
  }
  s.heroes.forEach((h, i) => ([h.x, h.y] = near[Math.floor((i * near.length) / 4)]));
  ctx.ev.push({ t: 'phase', phase: 'heroes', round: s.round });
  plotOmen(ctx, m, true);
};

/** A boss, a hero on guard, a relic that wakes, and the results of all that; one that answers an old deed. */
async function boss(audit: Audit) {
  devBridge.app!.setCampaign(company(4));
  await wait(400);
  devBridge.app!.startQuest('galleries', 5);
  for (let i = 0; i < 40 && !devBridge.game; i++) await wait(300);
  await wait(5000);
  dialog()?.querySelector<HTMLElement>('.f-btn-ember')?.click();
  await wait(1500);
  const { game } = devBridge;
  await game!.run(announced);
  await wait(700);
  await audit('boss: a move announced');
  document.querySelector<HTMLElement>('.omen-bar button')?.click();
  await wait(500);
  await audit('boss: what the move does');
  const guard = [...document.querySelectorAll<HTMLElement>('[role=toolbar] button')].find((b) => b.getAttribute('aria-label')?.startsWith(t('act.guard')));
  if (guard) {
    guard.click();
    await wait(1500);
    await audit('boss: where to stand guard');
    await press(t('act.guard'), 1500);
    await audit('boss: on guard');
  }
  // (looked at while they show: neither is waited for)
  void game!.run((ctx) => void ctx.ev.push({ t: 'echo', id: 'pip_trades' }));
  await wait(1200);
  await audit('an old deed answers');
  await wait(9000);
  void game!.run(wakeRelic('ranger', 'shepherds_cast'));
  await wait(1100);
  await audit('relic: it wakes');
  await wait(5000);
  await game!.run(winQuest());
  await wait(6000);
  await audit('results: relics and finds');
  const box = document.querySelector<HTMLElement>('section .scroll-y');
  if (box) box.scrollTop = box.scrollHeight;
  await wait(300);
  await audit('results: relics and finds (end)');
  button(t('result.toCampaign')).click();
  await wait(2500);
  await later();
  await toTitle();
}

export const STORY_LOOKS: Look[] = [
  ['levels', levels],
  ['logbook', logbook],
  ['campfire', fire],
  ['belongings', belongings],
  ['journal', journal],
  ['ending', ending],
  ['reckoning', reckoning],
  ['vale', vale],
  ['other lands', otherLands],
  ['boss', boss],
];
