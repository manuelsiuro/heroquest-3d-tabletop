// A scenario of two chapters with people of its own to talk to: a ferryman who asks for a fare, and
// remembers in the second chapter whether he had it.
import { createBlankChapter, createBlankScenario } from '../../editor/core/grid';
import type { ScenarioPack } from '../../src/scenario/pack';

const both = (en: string, fr: string) => ({ en, fr });

export function storyPack(): ScenarioPack {
  const pack = createBlankScenario();
  const first = createBlankChapter('ferry', 0);
  const second = createBlankChapter('far_bank', 1);
  // next to where the company starts
  first.quest.folk = [{ id: 'shepherd', x: 4, y: 3, name: 'folk.ferry.shepherd' }];
  first.quest.monsters[0] = { ...first.quest.monsters[0], id: 'toll', boss: true, name: 'boss.ferry.toll' };
  first.quest.talks = {
    shepherd: [
      { id: 'fare', when: { not: ['fare:paid', 'fare:owed'] }, replies: [{ id: 'pay', cost: 5, facts: ['fare:paid'], items: ['draught'], to: 'aboard' }, { id: 'refuse', facts: ['fare:owed'] }, { id: 'think', bye: true }] },
      { id: 'aboard', sub: true, replies: [{ id: 'bye', bye: true }] },
      { id: 'debt', when: { has: ['fare:owed'], not: ['fare:paid'] }, replies: [{ id: 'work', facts: ['fare:paid'], gold: 20, bye: true }, { id: 'bye', bye: true }] },
      { id: 'again', replies: [{ id: 'bye', bye: true }] },
    ],
  };
  first.i18n = {
    ...first.i18n,
    bosses: { 'boss.ferry.toll': both('The Toll', 'Le Péage') },
    line: both('Everyone pays.', 'Tout le monde paie.'),
    spoken: both('The rope is cut. The river takes the toll house, and nobody asks for change.', 'La corde est coupée. Le fleuve emporte le péage, et personne ne réclame sa monnaie.'),
    talks: {
      'folk.ferry.shepherd': both('Marl the Ferryman', 'Marl le passeur'),
      'talk.shepherd.fare': both('Five gold for the four of you. The river does not give credit.', 'Cinq pièces d’or pour vous quatre. Le fleuve ne fait pas crédit.'),
      'talk.shepherd.fare.pay': both('Here is your gold.', 'Voici votre or.'),
      'talk.shepherd.fare.refuse': both('We will not pay.', 'Nous ne paierons pas.'),
      'talk.shepherd.fare.think': both('Let us talk it over.', 'Laissez-nous en parler.'),
      'talk.shepherd.aboard': both('Get in, and keep your hands out of the water.', 'Montez, et gardez les mains hors de l’eau.'),
      'talk.shepherd.debt': both('Then you row.', 'Alors vous ramerez.'),
      'talk.shepherd.debt.work': both('Give us the oars.', 'Donnez-nous les rames.'),
      'talk.shepherd.again': both('Mind the step.', 'Attention à la marche.'),
    },
  };
  second.quest.folk = [{ id: 'shepherd', x: 4, y: 3 }];
  second.quest.talks = {
    shepherd: [
      { id: 'thanks', when: { has: ['fare:paid', 'won:ferry'] }, replies: [{ id: 'bye', bye: true }] },
      { id: 'cold', replies: [{ id: 'bye', bye: true }] },
    ],
  };
  second.i18n.talks = {
    'talk.shepherd.thanks': both('You paid. I waited.', 'Vous avez payé. J’ai attendu.'),
    'talk.shepherd.cold': both('You again.', 'Encore vous.'),
  };
  return { ...pack, id: 'ferry_pack', chapters: [first, second] };
}
