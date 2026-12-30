// A player's own device at a table of several (src/ui/lan/session.ts), without its screens: what it shows
// must end up being what the table holds, whatever the pace and however often the line is cut.
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { playDay, playDelve, playStory, playTale, sitDown, together, type Wire } from '../bot/botTable';
import { startHost, type Host } from '../server/host';
import { chaptersOf } from '../src/content/world/regions';
import type { Campaign } from '../src/engine/campaign';
import { dayOf } from '../src/engine/daily';
import { hasKey } from '../src/i18n';
import { getBundledScenarios } from '../src/scenario/bundled';
import { createGame, freshParty } from '../src/engine/state';
import { heroesOf } from '../src/table/seats';
import { Feed, upFor } from '../src/table/feed';
import type { Room } from '../src/table/types';
import { en } from '../src/i18n/en';
import { onFingers } from '../src/ui/lan/pad/canvas';
import { inSight, letters } from '../src/ui/lan/pad/flatBoard';
import type { Role } from '../src/table/protocol';
import { LanSession } from '../src/ui/lan/session';
import { questEnd } from '../src/ui/screens/game/questEnd';

describe('the hero a device has up', () => {
  const s = createGame(chaptersOf({})[0], freshParty(), 1);
  const done = (...ids: string[]) => ({ ...s, heroes: s.heroes.map((h) => (ids.includes(h.id) ? { ...h, turn: { ...h.turn, done: true } } : h)) });
  const [a, b, c] = s.heroes.map((h) => h.id);

  it('is one of the player’s own, the chosen one while they can act', () => {
    expect(upFor(s, [b, c], c)).toBe(c);
    expect(upFor(s, [b, c], a)).toBe(b);
    expect(upFor(done(c), [b, c], c)).toBe(b);
    expect(upFor(done(b, c), [b, c], c)).toBe(c);
    // who only watches sees whoever the table has up
    expect(upFor(s, [], null)).toBe(s.active);
  });
});

describe('what waits to be shown', () => {
  it('comes in order, and jumps to how things are when it is too much', () => {
    const f = new Feed<{ n: number; so?: boolean }>((x) => ({ ...x, so: true }));
    let told = 0;
    f.push({ n: 1 });
    const off = f.listen(() => told++);
    expect(told).toBe(1);
    f.push({ n: 2 });
    expect([f.next(), f.next(), f.next()]).toEqual([{ n: 1 }, { n: 2 }, undefined]);
    for (let n = 0; n < 13; n++) f.push({ n });
    expect([f.next(), f.next()]).toEqual([{ n: 12, so: true }, undefined]);
    off();
    told = 0;
    f.push({ n: 3 });
    expect(told).toBe(0);
  });
});

it('has words for everything a table says', () => {
  const files = ['src/ui/lan', 'src/ui/lan/pad', 'src/ui/screens', 'src/table', 'server'].flatMap((d) => readdirSync(d).map((f) => join(d, f))).filter((f) => /\.tsx?$/.test(f));
  const code = files.map((f) => readFileSync(f, 'utf8')).join('\n');
  const used = new Set([...code.matchAll(/'(lan\.[\w.]+)'/g)].map((m) => m[1]));
  expect(used.size).toBeGreaterThan(50);
  expect([...used].filter((k) => !(k in en))).toEqual([]);
  // (and nothing is kept that no screen says)
  const made = [...code.matchAll(/`(lan\.[\w.]+)\$\{/g)].map((m) => m[1]);
  expect(Object.keys(en).filter((k) => k.startsWith('lan.') && !used.has(k) && !made.some((m) => k.startsWith(m)))).toEqual([]);
});

it('a phone beside a shared screen loads no 3D', () => {
  const file = (from: string, spec: string) => ['', '.ts', '.tsx', '/index.ts', '/index.tsx'].map((e) => resolve(dirname(from), spec) + e).find((f) => existsSync(f) && statSync(f).isFile());
  // (what a page loads at once: its imports, but for those of types alone)
  const seen = new Map<string, string>();
  const todo = ['src/ui/lan/LanApp.tsx', 'src/ui/lan/pad/Pad.tsx', 'src/ui/screens/Campaign.tsx', 'src/ui/screens/Market.tsx', 'src/ui/screens/Results.tsx', 'src/ui/screens/Ending.tsx', 'src/ui/screens/Opening.tsx'].map((f) => resolve(f));
  const three: string[] = [];
  for (let f = todo.pop(); f; f = todo.pop()) {
    if (!/\.tsx?$/.test(f)) continue;
    for (const [, spec] of readFileSync(f, 'utf8').matchAll(/^(?:import|export)\s+(?!type\b)(?:[^'"]*?from\s+)?['"]([^'"]+)['"]/gm)) {
      if (spec.startsWith('three')) three.push(`${f} < ${seen.get(f)}`);
      const to = spec.startsWith('.') ? file(f, spec) : undefined;
      if (!to || seen.has(to)) continue;
      seen.set(to, f);
      todo.push(to);
    }
  }
  expect(seen.size).toBeGreaterThan(200);
  expect(three).toEqual([]);
});

it('marks a foe on a phone’s plan with two letters', () => {
  expect(['Mudcreek Goblin', 'the Ropewife', 'Orc', 'Crâne d’os', 'Écumeur'].map(letters)).toEqual(['MG', 'Ro', 'Or', 'Co', 'Éc']);
});

it('gives no foe away on a phone’s plan that the 3D table hides', () => {
  const s = createGame(chaptersOf({})[0], freshParty(), 1);
  const [h] = s.heroes;
  const [m] = s.monsters;
  const beside = { ...m, x: h.x, y: h.y, alive: true };
  expect(inSight({ ...s, monsters: [beside] })).toEqual([beside]);
  expect(inSight({ ...s, monsters: [{ ...beside, lurking: true }] })).toEqual([]);
});

it('knows a tap from a drag and a pinch', () => {
  const cv = Object.assign(new EventTarget(), { setPointerCapture: () => {} }) as unknown as HTMLCanvasElement;
  const did: unknown[] = [];
  const stop = onFingers(cv, { down: () => {}, drag: (x, y) => did.push(['drag', x, y]), grow: (n) => did.push(['grow', n]), tap: () => did.push('tap'), hover: () => did.push('hover') });
  const say = (k: string, pointerId: number, x = 0, y = 0) => cv.dispatchEvent(Object.assign(new Event(`pointer${k}`), { pointerId, clientX: x, clientY: y, pointerType: 'mouse' }));
  say('move', 1);
  say('down', 1);
  say('move', 1, 3, 3);
  say('up', 1);
  expect(did.splice(0)).toEqual(['hover', 'tap']);
  say('down', 1);
  say('move', 1, 20, 0);
  say('up', 1);
  expect(did.splice(0)).toEqual([['drag', 20, 0]]);
  say('down', 1);
  say('down', 2, 10, 0);
  say('move', 2, 20, 0);
  say('up', 2);
  say('up', 1);
  expect(did.splice(0)).toEqual([['grow', 2], ['drag', 5, 0]]);
  stop();
  say('move', 1);
  expect(did).toEqual([]);
});

describe('a device at the table', () => {
  let dir = '';
  let host: Host;
  const open: LanSession[] = [];
  afterEach(async () => {
    for (const s of open.splice(0)) s.close();
    await host.close();
    rmSync(dir, { recursive: true, force: true });
  });
  const soon = async (what: () => unknown, said: string) => {
    for (const end = Date.now() + 8000; Date.now() < end; await new Promise((ok) => setTimeout(ok, 3))) if (what()) return;
    throw new Error(`not in time: ${said}`);
  };
  const start = async () => {
    dir = mkdtempSync(join(tmpdir(), 'ashen-lan-'));
    mkdirSync(join(dir, 'game'));
    writeFileSync(join(dir, 'game', 'index.html'), '<title>game</title>');
    // (the same dice each time: with some, the bots give a floor up)
    // (and no line cut because bots play faster than people: when that falls, it changes what a device shows)
    let seed = 0;
    host = await startHost({ game: join(dir, 'game'), data: join(dir, 'data'), port: 0, tell: () => {}, seed: () => ++seed, limits: { rate: 1e6, burst: 1e6 } });
    await fetch(`http://localhost:${host.port}/desk/new`, { method: 'POST', body: 'Coast', headers: { 'x-desk': '1' } });
  };
  const joins = async (role: Role) => {
    const s = new LanSession({ url: `ws://localhost:${host.port}/table`, code: host.code, role, keep: () => {} });
    open.push(s);
    await soon(() => s.view.link.line === 'open', 'the line');
    return s;
  };
  const sit = async (name: string, role: Role = 'classic') => {
    const s = await joins(role);
    s.link.say({ m: 'enter', name });
    await soon(() => s.view.link.you, 'a seat');
    return s;
  };

  it('shows two players the same story to its end, and finds it again after a line that was cut', async () => {
    await start();
    const [ana, ben] = [await sit('Ana'), await sit('Ben')];
    await soon(() => open.every((s) => s.view.link.room?.here.length === 2), 'both here');
    const seen = new Set<string>();
    const wrong: string[] = [];
    /** What a screen would do: the quest's steps one by one, then its results, then home. */
    const show = (s: LanSession) => {
      const { screen } = s.view;
      seen.add(screen.id);
      if (screen.id === 'quest') {
        const room = s.view.link.room!;
        for (let step = screen.quest.feed.next(); step; step = screen.quest.feed.next()) {
          s.shown(step.rev);
          if (step.state.phase === 'won' || step.state.phase === 'lost') s.ended(questEnd(step.state, screen.quest.startGold, step.tally));
          else if (step.rev === room.rev && step.state !== room.quest?.state) wrong.push(`step ${step.rev}`);
        }
      } else if (screen.id === 'results') s.after(screen.before, screen.end.state.questId);
      else if (screen.id === 'opening') s.goOn();
    };
    let cuts = 0;
    const wire: Wire = {
      room: () => (ana.view.link.room!.rev >= ben.view.link.room!.rev ? ana : ben).view.link.room as unknown as Room,
      async send(by, order) {
        const s = open.find((x) => x.view.link.you === by)!;
        const why = await s.link.send(order);
        // Ana's screen keeps up; Ben's looks up now and then, and his line is bad
        show(ana);
        if (cuts++ % 5 === 0) show(ben);
        if (cuts % 90 === 0) {
          ben.link.cut();
          await soon(() => ben.view.link.line === 'open' && ben.view.link.room?.rev === ana.view.link.room?.rev, 'back');
        }
        return why;
      },
    };
    await sitDown(wire);
    await together(wire, wire.room().here[0], { o: 'begin', region: 'coast', difficulty: 'standard' });
    expect(await playStory(wire, 2)).toBe(2);
    await soon(() => ana.view.link.room!.rev === ben.view.link.room!.rev, 'level');
    for (let i = 0; i < 4; i++) for (const s of open) show(s);
    for (const s of open) {
      expect(s.mine).toEqual(heroesOf(s.view.link.room!, s.view.link.you!));
      // (set out on from the camp, not from the map)
      expect(s.view.screen.id).toBe('camp');
      expect(s.view.campaign).toEqual(s.view.link.room!.campaign);
    }
    expect([...seen].sort()).toEqual(expect.arrayContaining(['quest', 'results', 'camp']));
    expect(wrong).toEqual([]);
  }, 60_000);

  it('goes through a delve’s floor, today’s vault and a scenario, and back to its story', async () => {
    await start();
    const [ana, wall] = [await sit('Ana'), await joins('display')];
    const wire: Wire = { room: () => ana.view.link.room as unknown as Room, send: (_, order) => ana.link.send(order) };
    /** Both screens show all there is to its end, and stand on the results. */
    const show = async () => {
      await soon(() => !ana.view.link.room!.quest && wall.view.link.room!.rev === ana.view.link.room!.rev, 'the end');
      for (const s of [ana, wall]) {
        const { screen } = s.view;
        // (its line was cut near the end: it came back to the results)
        if (screen.id === 'results') continue;
        if (screen.id !== 'quest') throw new Error(screen.id);
        for (let step = screen.quest.feed.next(); step; step = screen.quest.feed.next()) if (step.state.phase === 'won' || step.state.phase === 'lost') s.ended(questEnd(step.state, screen.quest.startGold, step.tally));
        expect(s.view.screen.id).toBe('results');
      }
    };
    await sitDown(wire);
    // without a story of its own
    // (the wall's line is cut now and then)
    let sent = 0;
    const day = dayOf(new Date());
    await playDay({ ...wire, send: (by, order) => (++sent % 5 || wall.link.cut(), wire.send(by, order)) }, day);
    await show();
    expect(ana.view.screen).toMatchObject({ of: { day } });
    const [pack] = getBundledScenarios();
    const title = `quest.${pack.chapters[0].quest.id}.title`;
    expect(await playTale(wire, pack.id, 1)).toBe(true);
    await show();
    expect(ana.view.screen).toMatchObject({ of: { tale: true } });
    // the scenario's words are there while it is told, no longer
    expect(hasKey(title)).toBe(true);
    ana.afterTale();
    expect(ana.view.screen.id).toBe('tales');
    expect(hasKey(title)).toBe(false);
    // the company sets out, and goes down
    await together(wire, ana.view.link.you!, { o: 'begin', region: 'coast', difficulty: 'story' });
    await soon(() => ana.view.screen.id === 'opening' && wall.view.screen.id === 'opening', 'the story');
    await playDelve(wire, 'delve-long-2-0-7', () => null);
    await show();
    wall.after((wall.view.screen as { before: Campaign }).before, 'delve-long-2-0-7');
    expect(wall.view.screen.id).toBe(ana.view.link.room!.over!.won ? 'descend' : 'camp');
    ana.goOn();
    expect(ana.view.screen.id).toBe('vale');
  }, 60_000);

  it('that slept is brought up to date: the stairs that are gone, and the chronicle', async () => {
    await start();
    const [ana, ben] = [await sit('Ana'), await sit('Ben')];
    await soon(() => open.every((s) => s.view.link.room?.here.length === 2), 'both here');
    const wire: Wire = { room: () => ana.view.link.room as unknown as Room, send: (by, order) => open.find((x) => x.view.link.you === by)!.link.send(order) };
    await sitDown(wire);
    await together(wire, ana.view.link.you!, { o: 'begin', region: 'coast', difficulty: 'story' });
    // (a page of the way down, and no stairs)
    await soon(() => ben.view.screen.id === 'opening', 'the story');
    ben.go({ id: 'descend' });
    ben.link.cut();
    await soon(() => ben.view.link.line === 'open', 'back');
    expect(ben.view.screen.id).toBe('vale');

    await together(wire, ana.view.link.you!, { o: 'setOut', quest: chaptersOf(ana.view.campaign!)[0].id });
    await soon(() => ben.view.screen.id === 'quest', 'the quest');
    ben.link.cut();
    const hero = heroesOf(ana.view.link.room!, ana.view.link.you!)[0];
    expect(await ana.link.send({ o: 'act', hero, a: { a: 'roll' } })).toBeNull();
    await soon(() => ben.view.link.line === 'open' && ben.view.link.room!.rev === ana.view.link.room!.rev, 'back again');
    const { screen } = ben.view;
    if (screen.id !== 'quest') throw new Error(screen.id);
    let last;
    for (let step = screen.quest.feed.next(); step; step = screen.quest.feed.next()) last = step;
    expect(last?.log).toEqual(ana.view.link.room!.quest!.log);
    expect(last?.tally).toEqual(ana.view.link.room!.quest!.tally);
  }, 30_000);

  it('on a phone tells how things went only after the shared screen has shown it', async () => {
    await start();
    const wall = await joins('display');
    const ana = await sit('Ana', 'pad');
    const wire: Wire = { room: () => ana.view.link.room as unknown as Room, send: (_, order) => ana.link.send(order) };
    await sitDown(wire);
    expect(wall.view.screen.id).toBe('table');
    await together(wire, ana.view.link.you!, { o: 'begin', region: 'coast', difficulty: 'standard' });
    await soon(() => wall.view.screen.id === 'opening' && ana.view.screen.id === 'opening', 'the story');
    ana.goOn();
    const chapter = ana.view.campaign!;
    expect(chapter.region).toBe('coast');
    await together(wire, ana.view.link.you!, { o: 'setOut', quest: chaptersOf(chapter)[0].id });
    await soon(() => wall.view.screen.id === 'quest' && ana.view.screen.id === 'quest', 'the quest');
    await soon(() => ana.view.link.seen === ana.view.link.room!.rev, 'the wall is up to date');

    const { you } = ana.view.link;
    const hero = heroesOf(ana.view.link.room!, you!)[0];
    expect(await ana.link.send({ o: 'act', hero, a: { a: 'roll' } })).toBeNull();
    const { rev } = ana.view.link.room!;
    const wait = ana.ready(rev);
    expect(wait).not.toBeNull();
    let shown = false;
    void wait!.then(() => (shown = true));
    await new Promise((ok) => setTimeout(ok, 60));
    expect(shown).toBe(false);
    wall.shown(rev);
    await soon(() => shown, 'the wall has shown it');
    expect(ana.ready(rev)).toBeNull();

    // a talk is shown on the wall, until it is over or its phone is gone
    const talk = { hero, folk: 'chandler', node: 'hello' } as const;
    ana.link.say({ m: 'talk', talk });
    await soon(() => wall.view.link.talk, 'the talk');
    expect(wall.view.link.talk).toEqual(talk);
    ana.link.cut();
    await soon(() => wall.view.link.talk === null, 'the end of the talk');

    // no shared screen any more: nobody to wait for
    await soon(() => ana.view.link.line === 'open', 'back');
    expect(await ana.link.send({ o: 'mark', at: { x: 1, y: 1 } })).toBeNull();
    wall.close();
    await soon(() => ana.view.link.seen === null, 'the wall is gone');
    expect(ana.ready(ana.view.link.room!.rev)).toBeNull();
  }, 30_000);

  it('on a phone is not held up by what a shared screen has nothing to show of', async () => {
    await start();
    const wall = await joins('display');
    const ana = await sit('Ana', 'pad');
    const wire: Wire = { room: () => ana.view.link.room as unknown as Room, send: (_, order) => ana.link.send(order) };
    await sitDown(wire);
    await together(wire, ana.view.link.you!, { o: 'begin', region: 'coast', difficulty: 'story' });
    expect(await playStory(wire, 1)).toBe(1);
    const quest = chaptersOf({ region: 'coast' })[1].id;
    await together(wire, ana.view.link.you!, { o: 'setOut', quest });
    const { rev } = ana.view.link.room!;
    await soon(() => wall.view.screen.id === 'quest' && wall.view.link.room!.rev === rev, 'the second quest on the wall');
    wall.shown(rev);
    const feed = () => (ana.view.screen.id === 'quest' && ana.view.screen.quest.start.questId === quest ? ana.view.screen.quest.feed : null);
    await soon(feed, 'and on the phone');
    // the logbook is read in the middle of it; then a step, which waits on the phone's own board
    expect(await ana.link.send({ o: 'camp', a: { t: 'read' } })).toBeNull();
    expect(await ana.link.send({ o: 'act', hero: heroesOf(ana.view.link.room!, ana.view.link.you!)[0], a: { a: 'roll' } })).toBeNull();
    expect(feed()!.next()?.rev).toBe(rev + 2);
  }, 30_000);

  it('on a phone stays on the page its player turned to, when the shared screen comes to the end later', async () => {
    await start();
    const wall = await joins('display');
    const ana = await sit('Ana', 'pad');
    const wire: Wire = { room: () => ana.view.link.room as unknown as Room, send: (_, order) => ana.link.send(order) };
    await sitDown(wire);
    await together(wire, ana.view.link.you!, { o: 'begin', region: 'coast', difficulty: 'story' });
    await soon(() => wall.view.screen.id === 'opening' && ana.view.screen.id === 'opening', 'the story');
    ana.putOff(true);
    ana.go({ id: 'market' });
    ana.go({ id: 'camp' });
    expect(ana.view.later).toBe(true);
    await playDelve(wire, 'delve-long-2-0-7', () => null, 1);
    await soon(() => !wall.view.link.room!.quest && wall.view.screen.id === 'quest', 'the end');
    // (its last step has been shown on the wall, not yet its results)
    const { over, rev } = wall.view.link.room!;
    const { screen } = ana.view;
    if (screen.id !== 'quest' || !over) throw new Error(screen.id);
    expect(ana.view.later).toBe(false);
    wall.shown(rev - 1);
    ana.ended(questEnd(over.state, screen.quest.startGold, over.tally));
    expect(ana.view.screen.id).toBe('results');
    ana.go({ id: 'camp' });
    wall.shown(rev);
    await soon(() => ana.view.link.seen === rev, 'the wall has shown it');
    await new Promise((ok) => setTimeout(ok, 30));
    expect(ana.view.screen.id).toBe('camp');
  }, 30_000);

  it('keeps nobody waiting for a page that nobody sees', async () => {
    await start();
    const ana = await sit('Ana');
    const wire: Wire = { room: () => ana.view.link.room as unknown as Room, send: (_, order) => ana.link.send(order) };
    await sitDown(wire);
    await together(wire, ana.view.link.you!, { o: 'begin', region: 'coast', difficulty: 'story' });
    await together(wire, ana.view.link.you!, { o: 'setOut', quest: chaptersOf({ region: 'coast' })[0].id });
    await soon(() => ana.view.screen.id === 'quest', 'the quest');
    const shown = vi.spyOn(ana, 'shown');
    const roll = (hero = heroesOf(ana.view.link.room!, ana.view.link.you!)[0]) => ana.link.send({ o: 'act', hero, a: { a: 'roll' } });
    vi.stubGlobal('document', { hidden: true });
    expect(await roll()).toBeNull();
    vi.unstubAllGlobals();
    expect(shown).toHaveBeenCalledWith(ana.view.link.room!.rev);
  }, 30_000);
});
