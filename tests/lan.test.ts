// A player's own device at a table of several (src/ui/lan/session.ts), without its screens: what it shows
// must end up being what the table holds, whatever the pace and however often the line is cut.
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { playStory, sitDown, together, type Wire } from '../bot/botTable';
import { startHost, type Host } from '../server/host';
import { chaptersOf } from '../src/content/world/regions';
import { createGame, freshParty } from '../src/engine/state';
import { heroesOf } from '../src/table/seats';
import { Feed, upFor } from '../src/table/feed';
import type { Room } from '../src/table/types';
import { en } from '../src/i18n/en';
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
  const files = ['src/ui/lan', 'src/ui/screens', 'src/table', 'server'].flatMap((d) => readdirSync(d).map((f) => join(d, f))).filter((f) => /\.tsx?$/.test(f));
  const code = files.map((f) => readFileSync(f, 'utf8')).join('\n');
  const used = new Set([...code.matchAll(/'(lan\.[\w.]+)'/g)].map((m) => m[1]));
  expect(used.size).toBeGreaterThan(50);
  expect([...used].filter((k) => !(k in en))).toEqual([]);
  // (and nothing is kept that no screen says)
  const made = [...code.matchAll(/`(lan\.[\w.]+)\$\{/g)].map((m) => m[1]);
  expect(Object.keys(en).filter((k) => k.startsWith('lan.') && !used.has(k) && !made.some((m) => k.startsWith(m)))).toEqual([]);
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
  const sit = async (name: string) => {
    const s = new LanSession({ url: `ws://localhost:${host.port}/table`, code: host.code, keep: () => {} });
    open.push(s);
    await soon(() => s.view.link.line === 'open', 'the line');
    s.link.say({ m: 'enter', name });
    await soon(() => s.view.link.you, 'a seat');
    return s;
  };

  it('shows two players the same story to its end, and finds it again after a line that was cut', async () => {
    dir = mkdtempSync(join(tmpdir(), 'ashen-lan-'));
    mkdirSync(join(dir, 'game'));
    writeFileSync(join(dir, 'game', 'index.html'), '<title>game</title>');
    host = await startHost({ game: join(dir, 'game'), data: join(dir, 'data'), port: 0, tell: () => {} });
    await fetch(`http://localhost:${host.port}/desk/new`, { method: 'POST', body: 'Coast', headers: { 'x-desk': '1' } });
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
          if (step.state.phase === 'won' || step.state.phase === 'lost') s.ended(questEnd(step.state, screen.quest.startGold, room.over!.tally));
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
});
