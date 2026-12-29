// The ready conversations (./talkTemplates.ts) as the people of each land would hold them: what they say in place
// of the plain words, line by line. What the company answers is the same everywhere.

import type { RegionId } from '../../src/content/world/region';
import type { LocaleText } from '../../src/scenario/pack';

/** By template, then by line. Harrow Vale's are the templates' own words. */
type Voice = Record<'greeting' | 'quest' | 'rumours' | 'choice', Record<string, LocaleText>>;

const w = (en: string, fr: string): LocaleText => ({ en, fr });

export const VOICES: Record<Exclude<RegionId, 'vale'>, Voice> = {
  coast: {
    greeting: {
      hello: w('You came by the road. Most who come here come over a rail, and wet.', 'Vous êtes arrivés par la route. La plupart des gens d’ici arrivent par-dessus bord, et trempés.'),
      who: w('I mend what the sea sends back. It sends back less every year.', 'Je répare ce que la mer nous rend. Elle en rend un peu moins chaque année.'),
      again: w('Dry boots again? You have the luck of the land.', 'Encore les bottes sèches\u202f? Vous avez la chance des terriens.'),
    },
    quest: {
      ask: w('The tide went out further than it should, and somebody walked in over the sand and robbed us. Will you follow the tracks before the water does?', 'La mer s’est retirée plus loin qu’elle n’aurait dû, et quelqu’un est venu par le sable nous voler. Suivrez-vous les traces avant que l’eau ne le fasse\u202f?'),
      told: w('Here is something for the road. Mind the ebb: it is polite, and then it is not.', 'Voici pour la route. Méfiez-vous du jusant\u202f: il est poli, et puis il ne l’est plus.'),
      why: w('The lamp oil. All of it. You do not steal lamp oil to drink it.', 'L’huile des lampes. Toute l’huile. On ne vole pas l’huile des lampes pour la boire.'),
      wait: w('No oil yet. I can tell by how dark it is in here.', 'Toujours pas d’huile. Je le vois au noir qu’il fait ici.'),
    },
    rumours: {
      offer: w('Nets catch more than fish. Fifteen gold for what was in mine this morning.', 'Un filet n’attrape pas que du poisson. Quinze pièces d’or pour ce que j’ai trouvé dans le mien ce matin.'),
      knows: w('You paid for that catch already. I do not sell a fish twice.', 'Cette prise-là, vous l’avez déjà payée. Je ne vends pas deux fois le même poisson.'),
      rumour: w('A door, painted green, with its lock turned from the inside. There is no wreck out there with a green door. Not yet.', 'Une porte peinte en vert, fermée à clef de l’intérieur. Il n’y a pas d’épave à porte verte par ici. Pas encore.'),
    },
    choice: {
      plea: w('They have my brother in the customs cells for a barrel that floated in by itself. Ten gold, and they will agree that it floated.', 'Mon frère est au cachot de la douane, pour un tonneau qui a flotté tout seul jusqu’à nous. Avec dix pièces d’or, ils voudront bien croire qu’il a flotté.'),
      thanks: w('There is a lamp in our window from tonight. You will know the house by it.', 'Dès ce soir, il y aura une lampe à notre fenêtre. Vous reconnaîtrez la maison.'),
      bitter: w('Then walk on. The sea never stopped for us either.', 'Alors passez votre chemin. La mer non plus ne s’est jamais arrêtée pour nous.'),
      friend: w('He is out with the boat, and he has named it after you. All four of you. It is a small boat.', 'Il est en mer avec la barque, et il lui a donné votre nom. À tous les quatre. C’est une petite barque.'),
      stranger: w('The tide is turning. You should be somewhere else when it does.', 'La marée tourne. Vous feriez mieux d’être ailleurs à ce moment-là.'),
    },
  },
  dunes: {
    greeting: {
      hello: w('Stand in the shade and speak from there. The sun hears enough as it is.', 'Mettez-vous à l’ombre, et parlez de là. Le soleil en entend bien assez.'),
      who: w('I count the jars. Somebody must, and it used to take longer.', 'Je compte les jarres. Il faut bien que quelqu’un le fasse, et cela prenait plus de temps autrefois.'),
      again: w('You sweat like people who have water. Good for you.', 'Vous transpirez comme des gens qui ont de l’eau. Tant mieux pour vous.'),
    },
    quest: {
      ask: w('In the night the sand moved, and in the morning our store was empty. Sand does not open doors. Will you go and see who does?', 'Le sable a bougé cette nuit, et ce matin la réserve était vide. Le sable n’ouvre pas les portes. Irez-vous voir qui les ouvre\u202f?'),
      told: w('This is half. The other half is in a jar, and it keeps me honest to say so.', 'Voici la moitié. L’autre est dans une jarre, et je vous le dis pour rester honnête.'),
      why: w('Rope and buckets. Without them a well is only a hole that remembers.', 'La corde et les seaux. Sans eux, un puits n’est plus qu’un trou qui a des souvenirs.'),
      wait: w('No rope, no buckets, no water. I will sit down again.', 'Ni corde, ni seaux, ni eau. Je vais me rasseoir.'),
    },
    rumours: {
      offer: w('A cup of water costs three here. What I know costs fifteen, and it lasts longer.', 'Ici, une tasse d’eau coûte trois pièces. Ce que je sais en coûte quinze, et dure plus longtemps.'),
      knows: w('You have drunk from that cup. I will not fill it with the same thing and call it new.', 'Vous avez déjà bu cette tasse. Je ne vais pas la remplir de la même chose et la dire nouvelle.'),
      rumour: w('Where three stones stand in a row, dig behind the one that throws no shadow. I dug before the other two. That is how I know.', 'Là où trois pierres sont alignées, creusez derrière celle qui n’a pas d’ombre. J’ai creusé devant les deux autres. C’est comme cela que je le sais.'),
    },
    choice: {
      plea: w('My brother drank on credit, and now he carries jars until it is paid. Ten gold is all that is left of it. It has been all that is left for a year.', 'Mon frère a bu à crédit, et il porte des jarres jusqu’à ce que ce soit payé. Il ne reste que dix pièces d’or. Il ne reste que dix pièces d’or depuis un an.'),
      thanks: w('He will sleep until the evening, and then he will ask who you are. I will tell him.', 'Il dormira jusqu’au soir, et puis il demandera qui vous êtes. Je le lui dirai.'),
      bitter: w('I see. The cup is always full for the one who holds it.', 'Je vois. La tasse est toujours pleine pour celui qui la tient.'),
      friend: w('He is home. He puts down everything he picks up, very gently. Come in, there is shade.', 'Il est rentré. Tout ce qu’il prend, il le repose, très doucement. Entrez, il y a de l’ombre.'),
      stranger: w('The shade is taken.', 'L’ombre est prise.'),
    },
  },
  rime: {
    greeting: {
      hello: w('In or out, but shut the door. We heat this house with a chair a week.', 'Entrez ou sortez, mais fermez la porte. Nous chauffons cette maison à raison d’une chaise par semaine.'),
      who: w('The one who gets up at night to look at the fire. It is a better trade than it sounds.', 'Quelqu’un qui se lève la nuit pour regarder le feu. C’est un meilleur métier qu’il n’y paraît.'),
      again: w('You still have all your fingers. Then you may hold a cup.', 'Vous avez encore tous vos doigts. Alors vous pouvez tenir une tasse.'),
    },
    quest: {
      ask: w('Something came down with the snow, and it knew where we keep things. We are too few to go after it. You are four, and strangers. Will you?', 'Quelque chose est descendu avec la neige, et savait où nous rangeons les choses. Nous sommes trop peu pour aller le chercher. Vous êtes quatre, et étrangers. Irez-vous\u202f?'),
      told: w('Take this now. Gold does not burn, so we can spare it.', 'Prenez cela maintenant. L’or ne brûle pas, nous pouvons nous en passer.'),
      why: w('The seed corn. We have not sown for years, but as long as it was there it was only a late spring.', 'Le grain à semer. Nous n’avons pas semé depuis des années, mais tant qu’il était là, ce n’était qu’un printemps en retard.'),
      wait: w('Not yet? Then warm yourselves and go again.', 'Pas encore\u202f? Alors réchauffez-vous, et repartez.'),
    },
    rumours: {
      offer: w('There is little to do here but look out. Fifteen gold for what I saw doing it.', 'Il n’y a guère à faire ici que regarder dehors. Quinze pièces d’or pour ce que j’y ai vu.'),
      knows: w('I told you. It has not melted since.', 'Je vous l’ai dit. Cela n’a pas fondu depuis.'),
      rumour: w('Tracks that stop in the middle of a white field. Not one step back, no bird, no hole. I went and stood where they stop. It was warm there.', 'Des traces qui s’arrêtent au milieu d’un champ tout blanc. Pas un pas en arrière, pas d’oiseau, pas de trou. J’ai marché jusque là où elles s’arrêtent. Il y faisait chaud.'),
    },
    choice: {
      plea: w('My brother went to cut wood and was found on somebody’s land. He sits in their cold house until it is paid for. Ten gold, for four branches.', 'Mon frère est parti couper du bois, et on l’a trouvé sur les terres d’un autre. Il est enfermé chez eux, sans feu, tant qu’il n’a pas payé. Dix pièces d’or, pour quatre branches.'),
      thanks: w('We will keep a place for you by the fire. There are few here, and they are not given away.', 'Nous vous garderons une place près du feu. Il n’y en a pas beaucoup, et on ne les donne pas.'),
      bitter: w('No. Well. The snow says that too.', 'Non. Bon. La neige dit cela aussi.'),
      friend: w('He is back, and he will not go near a tree. Sit. That one is your place.', 'Il est revenu, et il ne s’approche plus d’un arbre. Asseyez-vous. Votre place, c’est celle-là.'),
      stranger: w('The door is behind you. You know what to do with it.', 'La porte est derrière vous. Vous savez quoi en faire.'),
    },
  },
  deep: {
    greeting: {
      hello: w('Have we met? Do not be polite about it. I ask everyone.', 'Nous connaissons-nous\u202f? Dites-le sans politesse. Je le demande à tout le monde.'),
      who: w('It is written over the door. I read it every morning, and so far I agree with it.', 'C’est écrit au-dessus de la porte. Je le lis chaque matin, et jusqu’ici je suis d’accord.'),
      again: w('There you are. I had a knot in my sleeve for you, and I knew what it was for.', 'Vous voilà. J’avais fait un nœud à ma manche pour vous, et je savais encore pourquoi.'),
    },
    quest: {
      ask: w('We have lost something, and all of us remember putting it back. Somebody was in here between two of our memories. Will you look for it?', 'Nous avons perdu quelque chose, et chacun de nous se souvient de l’avoir remis à sa place. Quelqu’un est entré entre deux de nos souvenirs. Voulez-vous chercher\u202f?'),
      told: w('Take this. I have written down that I gave it, and that there is more to come.', 'Prenez ceci. J’ai noté que je vous l’ai donné, et qu’il y en aura d’autre.'),
      why: w('A book of who is married to whom. You smile. It was read aloud here every week.', 'Un livre qui dit qui est marié avec qui. Vous souriez. On le lisait ici à voix haute chaque semaine.'),
      wait: w('You were to bring something. You see, that much I kept.', 'Vous deviez rapporter quelque chose. Vous voyez, cela, je l’ai gardé.'),
    },
    rumours: {
      offer: w('I tie a knot for each thing worth knowing. Fifteen gold, and I undo one for you.', 'Je fais un nœud pour chaque chose bonne à savoir. Pour quinze pièces d’or, j’en défais un pour vous.'),
      knows: w('That knot is undone, and it was yours. The string says so.', 'Ce nœud-là est défait, et c’était le vôtre. La ficelle le dit.'),
      rumour: w('When the mushrooms go dark all at once, something large is walking between them and you. When they light up again, it has stopped.', 'Quand les champignons s’éteignent tous ensemble, c’est qu’une grosse bête marche entre eux et vous. Quand ils se rallument, c’est qu’elle s’est arrêtée.'),
    },
    choice: {
      plea: w('My brother forgot the way home, and an inn down the river feeds him and writes it down. Ten gold, it says now. He thinks he works there.', 'Mon frère a oublié le chemin de la maison, et une auberge en aval le nourrit et note tout. Il y en a pour dix pièces d’or. Lui croit qu’il y travaille.'),
      thanks: w('I will carve this somewhere it cannot be lost. On the table, I think.', 'Je vais graver cela là où on ne peut pas le perdre. Sur la table, je crois.'),
      bitter: w('Then I hope that I forget you first.', 'Alors j’espère que c’est vous que j’oublierai d’abord.'),
      friend: w('He is home. He asked my name, and he liked it. Look, here you are, on the table.', 'Il est rentré. Il m’a demandé mon nom, et il lui a plu. Regardez, vous êtes là, sur la table.'),
      stranger: w('I do not know you. I have a note that says I do not want to.', 'Je ne vous connais pas. J’ai une note qui dit que je n’y tiens pas.'),
    },
  },
};
