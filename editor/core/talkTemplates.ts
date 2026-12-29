// Conversations to start from. Each comes with its words in both languages, and without a fault of its
// own (tests/editor/talks.test.ts): the author changes the words, not the wiring. The people of each land have
// words of their own for it (./talkVoices.ts).

import type { FolkId } from '../../src/content/world/folk';
import type { RegionId } from '../../src/content/world/region';
import type { TalkDraft } from './talks';
import { VOICES } from './talkVoices';

export interface TalkTemplate {
  id: string;
  label: string;
  hint: string;
  /** The facts are named after the villager, so that two of them may use the same template. `voice`: the land whose way of speaking it takes. */
  make(folk: FolkId, voice?: RegionId): TalkDraft;
}

const PLAIN: ReadonlyArray<Omit<TalkTemplate, 'id' | 'make'> & { id: keyof (typeof VOICES)['coast']; make(folk: FolkId): TalkDraft }> = [
  {
    id: 'greeting',
    label: 'Greeting',
    hint: 'A first meeting, then a shorter welcome each time after.',
    make: (folk) => ({
      nodes: [
        { id: 'hello', when: { not: [`met:${folk}`] }, replies: [{ id: 'who', facts: [`met:${folk}`], to: 'who' }, { id: 'pass', facts: [`met:${folk}`], bye: true }] },
        { id: 'who', sub: true, replies: [{ id: 'bye', bye: true }] },
        { id: 'again', replies: [{ id: 'bye', bye: true }] },
      ],
      texts: {
        hello: { en: 'Strangers, and armed. State your business.', fr: 'Des étrangers, et armés. Que venez-vous faire ici\u202f?' },
        'hello.who': { en: 'Who are you?', fr: 'Qui êtes-vous\u202f?' },
        'hello.pass': { en: 'Only passing through.', fr: 'Nous ne faisons que passer.' },
        who: { en: 'Someone who stayed when the others left. That is all you need to know.', fr: 'Quelqu’un qui est resté quand les autres sont partis. Vous n’avez pas besoin d’en savoir plus.' },
        again: { en: 'Still alive, I see. Good.', fr: 'Toujours en vie, à ce que je vois. Tant mieux.' },
      },
    }),
  },
  {
    id: 'quest',
    label: 'Quest giver',
    hint: 'Asks for help and pays a part ahead. Set what they say once it is done with a line that asks for a chapter won.',
    make: (folk) => ({
      nodes: [
        { id: 'ask', when: { not: [`take:${folk}`] }, replies: [{ id: 'yes', facts: [`take:${folk}`], gold: 20, to: 'told' }, { id: 'why', to: 'why' }, { id: 'later', bye: true }] },
        { id: 'told', sub: true, replies: [{ id: 'bye', bye: true }] },
        { id: 'why', sub: true, replies: [{ id: 'back' }, { id: 'bye', bye: true }] },
        { id: 'wait', replies: [{ id: 'bye', bye: true }] },
      ],
      texts: {
        ask: { en: 'Something came up from below and took what is ours. Will you go down for us?', fr: 'Quelque chose est monté d’en bas et a pris ce qui est à nous. Descendrez-vous pour nous\u202f?' },
        'ask.yes': { en: 'We will go.', fr: 'Nous irons.' },
        'ask.why': { en: 'What was taken?', fr: 'Qu’a-t-on pris\u202f?' },
        'ask.later': { en: 'Not today.', fr: 'Pas aujourd’hui.' },
        told: { en: 'Then take this for the road. The rest when you are back.', fr: 'Alors prenez ceci pour la route. Le reste à votre retour.' },
        why: { en: 'The names of our dead, cut in stone. Without them we do not know whom to mourn.', fr: 'Les noms de nos morts, gravés dans la pierre. Sans eux, nous ne savons plus qui pleurer.' },
        wait: { en: 'Is it done? No. I can see that it is not.', fr: 'Est-ce fait\u202f? Non. Je vois bien que non.' },
      },
    }),
  },
  {
    id: 'rumours',
    label: 'Merchant of rumours',
    hint: 'Sells what they know: one rumour for gold, told again for nothing.',
    make: (folk) => ({
      nodes: [
        { id: 'knows', when: { has: [`heard:${folk}`] }, replies: [{ id: 'again', to: 'rumour' }, { id: 'bye', bye: true }] },
        { id: 'offer', replies: [{ id: 'pay', cost: 15, facts: [`heard:${folk}`], to: 'rumour' }, { id: 'bye', bye: true }] },
        { id: 'rumour', sub: true, replies: [{ id: 'bye', bye: true }] },
      ],
      texts: {
        offer: { en: 'I hear things. Fifteen gold, and you hear them too.', fr: 'J’entends des choses. Quinze pièces d’or, et vous les entendrez aussi.' },
        'offer.pay': { en: 'Tell us.', fr: 'Dites toujours.' },
        knows: { en: 'You have paid once. That is enough.', fr: 'Vous avez déjà payé. Cela suffit.' },
        'knows.again': { en: 'Tell us once more.', fr: 'Répétez-nous cela.' },
        rumour: { en: 'There is a wall below that no torch warms. Lean on it.', fr: 'Il y a en bas un mur qu’aucune torche ne réchauffe. Appuyez-vous dessus.' },
      },
    }),
  },
  {
    id: 'choice',
    label: 'Choice with a consequence',
    hint: 'Two answers that are remembered, and a different welcome for each.',
    make: (folk) => ({
      nodes: [
        { id: 'plea', when: { not: [`${folk}:helped`, `${folk}:refused`] }, replies: [{ id: 'help', cost: 10, facts: [`${folk}:helped`], to: 'thanks' }, { id: 'refuse', facts: [`${folk}:refused`], to: 'bitter' }, { id: 'think', bye: true }] },
        { id: 'thanks', sub: true, replies: [{ id: 'bye', bye: true }] },
        { id: 'bitter', sub: true, replies: [{ id: 'bye', bye: true }] },
        { id: 'friend', when: { has: [`${folk}:helped`] }, replies: [{ id: 'bye', bye: true }] },
        { id: 'stranger', replies: [{ id: 'bye', bye: true }] },
      ],
      texts: {
        plea: { en: 'My brother is down there with nothing to eat. Ten gold would buy his way out.', fr: 'Mon frère est en bas, sans rien à manger. Dix pièces d’or paieraient sa sortie.' },
        'plea.help': { en: 'Take it, and bring him home.', fr: 'Prenez, et ramenez-le.' },
        'plea.refuse': { en: 'We have nothing to spare.', fr: 'Nous n’avons rien à donner.' },
        'plea.think': { en: 'Let us think about it.', fr: 'Laissez-nous y réfléchir.' },
        thanks: { en: 'I will not forget it. Nor will he.', fr: 'Je ne l’oublierai pas. Lui non plus.' },
        bitter: { en: 'No. People like you never have.', fr: 'Non. Les gens comme vous n’ont jamais rien.' },
        friend: { en: 'He is home, and he eats for three. Sit down with us.', fr: 'Il est rentré, et il mange comme trois. Asseyez-vous avec nous.' },
        stranger: { en: 'I have nothing to say to you.', fr: 'Je n’ai rien à vous dire.' },
      },
    }),
  },
];

export const TALK_TEMPLATES: readonly TalkTemplate[] = PLAIN.map((t) => ({
  ...t,
  make: (folk, voice = 'vale') => {
    const { nodes, texts } = t.make(folk);
    return { nodes, texts: voice === 'vale' ? texts : { ...texts, ...VOICES[voice][t.id] } };
  },
}));
