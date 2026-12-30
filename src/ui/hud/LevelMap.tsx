import { useEffect, useMemo, useRef } from 'react';
import { boardOfState, folkOf, questOf } from '../../engine/queries';
import type { GameState } from '../../engine/types';
import { t } from '../../i18n';
import { useLang } from '../useLang';
import { Modal } from '../components/Modal';
import { questT } from '../text';
import { layNames } from '../vale/names';
import { FolkMark, neighbours, type Neighbour } from './FolkNames';
import { KEYS } from './keys';
import { drawLevelMap, exploredBox, FOLK, SIDE, TRADER, type PlanBox } from './levelPlan';

/** How high a name on the plan is. */
const LABEL_H = 16;

/** The villagers' names on the plan, where there is room for them (a small sign for those who have something to tell). */
function MapNames({ people, cell, box }: { people: Neighbour[]; cell: number; box: PlanBox }) {
  const all = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const els = [...all.current!.children] as HTMLElement[];
    for (const el of els) el.dataset.show = 'full';
    const names = people.map((p, i) => ({ id: p.key, x: (p.x - box.x + 0.5) * cell, y: (p.y - box.y + 0.5) * cell, w: els[i].offsetWidth, rank: i }));
    const dots = names.map((n) => ({ x: n.x - cell / 2, y: n.y - cell / 2, w: cell, h: cell }));
    const laid = layNames(names, { x: 0, y: 0, w: box.w * cell, h: box.h * cell }, dots, { at: [cell / 2 + 1, -cell / 2 - 1 - LABEL_H], h: LABEL_H });
    people.forEach((p, i) => {
      const { show, x, y } = laid.get(p.key)!;
      els[i].dataset.show = show === 'sign' && !p.mark ? 'none' : show;
      els[i].style.transform = `translate(calc(${x}px - 50%), ${y}px)`;
    });
  }, [people, cell, box]);
  return (
    <div ref={all} className="pointer-events-none absolute inset-0 overflow-hidden">
      {people.map((p) => (
        <span
          key={p.key}
          className="group absolute top-0 left-0 flex items-center gap-1 rounded-sm bg-[#0f0b09]/90 px-1 font-display text-[0.62rem] font-bold whitespace-nowrap text-[#f0dcb4] data-[show=none]:invisible"
          style={{ height: LABEL_H }}
        >
          {p.mark && <FolkMark kind={p.mark} size={10} />}
          <span className="group-data-[show=sign]:hidden">{p.name}</span>
        </span>
      ))}
    </div>
  );
}

/** The level plan, over the game. A tap on it moves the camera there and closes it. */
export function LevelMap({ state, onFocus, onClose }: { state: GameState; onFocus(x: number, y: number): void; onClose(): void }) {
  useLang();
  const ref = useRef<HTMLCanvasElement>(null);
  const b = boardOfState(state);
  const box = useMemo(() => exploredBox(state), [state]);
  // (a village names its people)
  const people = useMemo(() => (questOf(state).peaceful ? neighbours(state) : []), [state]);
  // the largest whole cell that fits the window (the modal's frame and title take about 200 px);
  // a vast explored part scrolls rather than shrinking below 5 px a tile
  const fit = Math.floor(Math.min((window.innerWidth - 80) / box.w, (window.innerHeight - 210) / box.h));
  const cell = Math.max(5, Math.min(26, fit));
  useEffect(() => {
    const cv = ref.current;
    if (!cv) return;
    drawLevelMap(cv, state, cell, box);
    // the active hero in the middle of the view when the plan scrolls
    const h = state.heroes.find((hh) => hh.id === state.active);
    const pane = cv.parentElement;
    if (h && pane) pane.scrollTo((h.x - box.x + 0.5) * cell - pane.clientWidth / 2, (h.y - box.y + 0.5) * cell - pane.clientHeight / 2);
  }, [state, cell, box]);
  let ground = 0;
  let explored = 0;
  for (let i = 0; i < b.region.length; i++)
    if (b.region[i] >= 0) {
      ground++;
      if (state.explored[i] === 1) explored++;
    }
  return (
    <Modal title={t('map.title')} kicker={questT(state.questId, 'title')} onClose={onClose} wide closeKey={KEYS.map[0]}>
      <div className="flex flex-col items-center gap-2">
        <div className="max-h-[calc(100dvh-210px)] max-w-full overflow-auto rounded-sm bg-[#0b0807] p-1 shadow-[inset_0_0_0_1px_rgba(200,160,110,0.25)]">
          <div className="relative">
          <canvas
            ref={ref}
            className="block cursor-crosshair touch-manipulation"
            role="img"
            aria-label={t('map.title')}
            onClick={(e) => {
              const r = e.currentTarget.getBoundingClientRect();
              const x = box.x + Math.floor((e.clientX - r.left) / cell);
              const y = box.y + Math.floor((e.clientY - r.top) / cell);
              if (x < 0 || y < 0 || x >= b.w || y >= b.h || state.explored[y * b.w + x] !== 1) return;
              onFocus(x, y);
            }}
          />
          {people.length > 0 && <MapNames people={people} cell={cell} box={box} />}
          </div>
        </div>
        <p className="text-[0.85rem] text-[#a8977a] italic">
          {t('map.hint', { n: Math.round((100 * explored) / Math.max(1, ground)) })}
          {state.sidequests?.length ? <span className="not-italic" style={{ color: SIDE }}> ◆ {t('side.map')}</span> : null}
          {state.traders.some((x) => state.explored[x.y * b.w + x.x] === 1) && <span className="not-italic" style={{ color: TRADER }}> ● {t('map.trader')}</span>}
          {folkOf(state).some((x) => state.explored[x.y * b.w + x.x] === 1) && <span className="not-italic" style={{ color: FOLK }}> ● {t('map.folk')}</span>}
        </p>
        {people.some((p) => p.mark) && (
          <ul className="flex w-full flex-col gap-1 text-[0.88rem] text-[#e3d3b4]">
            {people.map(
              (p) =>
                p.mark && (
                  <li key={p.key} className="flex items-center gap-2">
                    <FolkMark kind={p.mark} size={15} />
                    <span>
                      {p.name} {t(`folk.mark.${p.mark}`)}
                    </span>
                  </li>
                )
            )}
          </ul>
        )}
      </div>
    </Modal>
  );
}
