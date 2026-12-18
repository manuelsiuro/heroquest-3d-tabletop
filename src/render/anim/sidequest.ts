// A delve floor's side quests: a brazier of the vault lit counts up over the hero; a side quest
// done or failed gets its banner (the prisoner slain leaves the board for good).

import { t } from '../../i18n';
import { captiveT, type Handlers, TEXT } from './context';

export const sidequest = {
  sidequest: async (e, cx) => {
    const { world, hooks, sh, pause, nameAt } = cx;
    const st = sh.sidequests?.find((x) => x.id === e.id);
    if (e.status === 'progress') {
      if (e.hero) world.floatText(nameAt(`hero:${e.hero}`, 1), `${e.n}/${e.total}`, TEXT.gold, true);
      await pause(0.4);
      return;
    }
    if (st) st.status = e.status;
    // the prisoner fell: the shadow state keeps them off the board for the rest of the batch
    if (e.kind === 'rescue' && e.status === 'failed' && sh.companion) sh.companion.escaped = true;
    hooks.sound(e.status === 'done' ? 'seal' : 'gloom');
    const name = e.kind === 'rescue' ? captiveT(sh.questId) : '';
    await hooks.banner(t(`side.banner.${e.status}.${e.kind}`, { name: name.charAt(0).toUpperCase() + name.slice(1) }), e.status === 'done' ? 'victory' : 'danger');
  },
} satisfies Partial<Handlers>;
